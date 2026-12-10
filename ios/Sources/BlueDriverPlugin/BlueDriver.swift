import CoreBluetooth
import Foundation

@objc public class BlueDriver: NSObject {
    static let maxResponseBytes = 16384

    public weak var delegate: BlueDriverDelegate?

    let queue = DispatchQueue(label: "app.capgo.bluedriver.ble")
    var centralManager: CBCentralManager?

    var connectionState: String = "disconnected"
    var sessionInfo: BlueDriverSessionInfo?
    var debugEnabled = false
    var connectionEpoch: UInt64 = 0

    var readyWaiters: [(CBManagerState) -> Void] = []

    // Scan state
    var discoveredPeripherals: [String: CBPeripheral] = [:]
    var discoveredSummaries: [String: BlueDriverDeviceSummary] = [:]
    var scanCompletion: ((Result<[BlueDriverDeviceSummary], Error>) -> Void)?
    var scanTimeoutWorkItem: DispatchWorkItem?
    var connectAutoScanActive = false

    // Active connection state
    var connectCompletion: ((Result<BlueDriverSessionInfo, Error>) -> Void)?
    var connectTimeoutWorkItem: DispatchWorkItem?
    var connectTargetTimingMode = "fast"

    var peripheral: CBPeripheral?
    var cmdCharacteristic: CBCharacteristic?
    var dataCharacteristic: CBCharacteristic?
    var statusCharacteristic: CBCharacteristic?
    var pairTriggerCharacteristic: CBCharacteristic?
    var modelCharacteristic: CBCharacteristic?
    var firmwareCharacteristic: CBCharacteristic?

    var pendingServiceDiscoveries = 0
    var pendingSubscriptions: Set<CBUUID> = []
    var awaitingPairRead = false
    var pairReadFallbackWorkItem: DispatchWorkItem?
    var pendingMetadataReads: Set<CBUUID> = []
    var deviceModel: String?
    var deviceFirmware: String?

    // Command execution state
    var commandQueue: [QueuedCommand] = []
    var activeCommand: QueuedCommand?
    var activeBuffer = ""
    var activeFragments = 0
    var activeStartTime: CFAbsoluteTime = 0
    var activeTimeoutWorkItem: DispatchWorkItem?

    override public init() {
        super.init()
    }

    @objc public func getPluginVersion() -> String {
        return BlueDriverProtocol.pluginVersion
    }

    public func checkPermissions() -> String {
        switch CBCentralManager.authorization {
        case .allowedAlways:
            return "granted"
        case .denied, .restricted:
            return "denied"
        case .notDetermined:
            return "prompt"
        @unknown default:
            return "prompt"
        }
    }

    public func requestPermissions(completion: @escaping (String) -> Void) {
        queue.async {
            let current = self.checkPermissions()
            if current != "prompt" {
                completion(current)
                return
            }
            self.ensureCentralManager()
            self.waitForBluetoothState(timeoutSeconds: 3.0) { _ in
                completion(self.checkPermissions())
            }
        }
    }

    public func isAvailable(completion: @escaping (Bool, Bool, String?) -> Void) {
        queue.async {
            self.ensureCentralManager()
            self.waitForBluetoothState(timeoutSeconds: 2.0) { state in
                switch state {
                case .poweredOn:
                    completion(true, true, nil)
                case .poweredOff:
                    completion(true, false, "Bluetooth is powered off.")
                case .unauthorized:
                    completion(true, false, "Bluetooth permission is not granted.")
                case .unsupported:
                    completion(false, false, "Bluetooth Low Energy is not supported on this device.")
                case .resetting:
                    completion(true, false, "Bluetooth is resetting.")
                case .unknown:
                    completion(true, false, "Bluetooth state is unknown.")
                @unknown default:
                    completion(false, false, "Unknown Bluetooth state.")
                }
            }
        }
    }

    public func getConnectionState(completion: @escaping (String, BlueDriverSessionInfo?) -> Void) {
        queue.async {
            completion(self.connectionState, self.sessionInfo)
        }
    }

    public func scan(
        timeoutMs: Int,
        includeBonded: Bool,
        completion: @escaping (Result<[BlueDriverDeviceSummary], Error>) -> Void
    ) {
        queue.async {
            self.ensureCentralManager()
            self.waitForBluetoothState(timeoutSeconds: 3.0) { state in
                guard state == .poweredOn else {
                    completion(.failure(BlueDriverError.bluetoothUnavailable(self.reasonForState(state))))
                    return
                }
                self.startScanSession(timeoutMs: timeoutMs, includeBonded: includeBonded, completion: completion)
            }
        }
    }

    public func stopScan(completion: @escaping () -> Void) {
        queue.async {
            self.finishActiveScan(emitStateRestore: true)
            completion()
        }
    }

    public func connect(
        deviceId: String?,
        timeoutMs: Int,
        timingMode: String,
        debug: Bool,
        completion: @escaping (Result<BlueDriverSessionInfo, Error>) -> Void
    ) {
        queue.async {
            self.debugEnabled = debug
            self.connectTargetTimingMode = timingMode == "exhaustive" ? "exhaustive" : "fast"
            self.ensureCentralManager()
            self.waitForBluetoothState(timeoutSeconds: 3.0) { state in
                guard state == .poweredOn, let manager = self.centralManager else {
                    completion(.failure(BlueDriverError.bluetoothUnavailable(self.reasonForState(state))))
                    return
                }
                self.startConnectSession(
                    manager: manager,
                    deviceId: deviceId,
                    timeoutMs: timeoutMs,
                    completion: completion
                )
            }
        }
    }

    public func disconnect(completion: @escaping () -> Void) {
        queue.async {
            self.teardownConnection(reason: nil, emitState: true)
            completion()
        }
    }

    public func setTimingMode(mode: String, completion: @escaping (Result<Void, Error>) -> Void) {
        queue.async {
            guard self.connectionState == "ready" else {
                completion(.failure(BlueDriverError.notReady))
                return
            }
            let normalized = mode == "exhaustive" ? "exhaustive" : "fast"
            let command = normalized == "exhaustive" ? "LMX1" : "LMX0"
            self.enqueueCommand(command: command, timeoutMs: 4000) { result in
                switch result {
                case .success(let res) where res.complete:
                    self.sessionInfo?.timingMode = normalized
                    completion(.success(()))
                case .success:
                    completion(.failure(BlueDriverError.initializationFailed("Timed out switching timing mode with \(command).")))
                case .failure(let error):
                    completion(.failure(error))
                }
            }
        }
    }

    public func sendRawCommand(
        command: String,
        timeoutMs: Int,
        completion: @escaping (Result<BlueDriverCommandResult, Error>) -> Void
    ) {
        queue.async {
            guard self.peripheral?.state == .connected,
                  self.cmdCharacteristic != nil,
                  self.dataCharacteristic != nil else {
                completion(.failure(BlueDriverError.notConnected))
                return
            }
            let normalized = command.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
            guard !normalized.isEmpty else {
                completion(.failure(BlueDriverError.invalidCommand))
                return
            }
            self.enqueueCommand(command: normalized, timeoutMs: max(500, timeoutMs), completion: completion)
        }
    }

    // MARK: - Command Queue & Helpers

    func enqueueCommand(
        command: String,
        timeoutMs: Int,
        completion: @escaping (Result<BlueDriverCommandResult, Error>) -> Void
    ) {
        commandQueue.append(QueuedCommand(command: command, timeoutMs: timeoutMs, completion: completion))
        pumpCommandQueue()
    }

    func pumpCommandQueue() {
        guard activeCommand == nil, !commandQueue.isEmpty else {
            return
        }
        guard let target = peripheral,
              target.state == .connected,
              let cmdChar = cmdCharacteristic else {
            failAllQueuedCommands(BlueDriverError.notConnected)
            return
        }

        let next = commandQueue.removeFirst()
        activeCommand = next
        activeBuffer = ""
        activeFragments = 0
        activeStartTime = CFAbsoluteTimeGetCurrent()

        let encoded = BlueDriverProtocol.encodeCommand(next.command)
        emitDebug("tx", "CMD -> \(next.command)", wireHex: BlueDriverProtocol.hexString(encoded))

        let writeType: CBCharacteristicWriteType =
            cmdChar.properties.contains(.writeWithoutResponse) ? .withoutResponse : .withResponse
        target.writeValue(encoded, for: cmdChar, type: writeType)

        let timeoutWork = DispatchWorkItem { [weak self] in
            self?.finishActiveCommand(complete: false)
        }
        activeTimeoutWorkItem = timeoutWork
        queue.asyncAfter(deadline: .now() + .milliseconds(next.timeoutMs), execute: timeoutWork)
    }

    func finishActiveCommand(complete: Bool) {
        guard let cmd = activeCommand else { return }
        activeTimeoutWorkItem?.cancel()
        activeTimeoutWorkItem = nil

        let rawResponse = activeBuffer
        let fragments = activeFragments
        let elapsedMs = Int(((CFAbsoluteTimeGetCurrent() - activeStartTime) * 1000.0).rounded())

        activeCommand = nil
        activeBuffer = ""
        activeFragments = 0

        let result = BlueDriverCommandResult(
            command: cmd.command,
            rawResponse: rawResponse,
            cleanedResponse: BlueDriverProtocol.cleanResponse(rawResponse),
            complete: complete,
            classification: BlueDriverProtocol.classifyResponse(rawResponse, complete: complete),
            roundTripMs: max(0, elapsedMs),
            fragments: fragments
        )

        cmd.completion(.success(result))
        pumpCommandQueue()
    }

    func failAllQueuedCommands(_ error: Error) {
        activeTimeoutWorkItem?.cancel()
        activeTimeoutWorkItem = nil

        if let active = activeCommand {
            activeCommand = nil
            activeBuffer = ""
            activeFragments = 0
            active.completion(.failure(error))
        }
        let queued = commandQueue
        commandQueue.removeAll()
        for item in queued {
            item.completion(.failure(error))
        }
    }

    func setState(_ state: String, device: BlueDriverSessionInfo?, reason: String?) {
        connectionState = state
        delegate?.blueDriverDidChangeState(state, device: device, reason: reason)
    }

    func emitDebug(_ direction: String, _ message: String, wireHex: String?) {
        guard debugEnabled else { return }
        delegate?.blueDriverDidEmitDebug(direction: direction, message: message, wireHex: wireHex)
    }
}
