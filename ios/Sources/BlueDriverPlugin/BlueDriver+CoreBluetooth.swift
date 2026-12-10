import CoreBluetooth
import Foundation

// MARK: - Session & LM Initialization Lifecycle

extension BlueDriver {
    func ensureCentralManager() {
        if centralManager == nil {
            centralManager = CBCentralManager(delegate: self, queue: queue)
        }
    }

    func waitForBluetoothState(timeoutSeconds: Double, completion: @escaping (CBManagerState) -> Void) {
        guard let manager = centralManager else {
            completion(.unknown)
            return
        }
        if manager.state != .unknown && manager.state != .resetting {
            completion(manager.state)
            return
        }
        var invoked = false
        let finish: (CBManagerState) -> Void = { state in
            guard !invoked else { return }
            invoked = true
            completion(state)
        }
        readyWaiters.append(finish)
        queue.asyncAfter(deadline: .now() + timeoutSeconds) { [weak self] in
            guard let self = self else { return }
            finish(self.centralManager?.state ?? .unknown)
        }
    }

    func reasonForState(_ state: CBManagerState) -> String {
        switch state {
        case .poweredOff:
            return "Bluetooth is powered off."
        case .unauthorized:
            return "Bluetooth permission is not granted."
        case .unsupported:
            return "Bluetooth Low Energy is not supported on this device."
        case .resetting:
            return "Bluetooth is resetting."
        default:
            return "Bluetooth is unavailable."
        }
    }

    func startScanSession(
        timeoutMs: Int,
        includeBonded: Bool,
        completion: @escaping (Result<[BlueDriverDeviceSummary], Error>) -> Void
    ) {
        finishActiveScan(emitStateRestore: false)
        discoveredSummaries.removeAll()
        scanCompletion = completion
        setState("scanning", device: sessionInfo, reason: nil)

        if includeBonded, let manager = centralManager {
            let connected = manager.retrieveConnectedPeripherals(withServices: [BlueDriverProtocol.serviceUUID])
            for candidate in connected {
                let id = candidate.identifier.uuidString
                discoveredPeripherals[id] = candidate
                let summary = BlueDriverDeviceSummary(
                    deviceId: id,
                    name: candidate.name ?? "BlueDriver",
                    rssi: nil,
                    bonded: true
                )
                discoveredSummaries[id] = summary
                delegate?.blueDriverDidFindDevice(summary)
            }
        }

        centralManager?.scanForPeripherals(
            withServices: nil,
            options: [CBCentralManagerScanOptionAllowDuplicatesKey: false]
        )

        let clampedMs = max(1000, min(60000, timeoutMs))
        let timeoutWork = DispatchWorkItem { [weak self] in
            self?.finishActiveScan(emitStateRestore: true)
        }
        scanTimeoutWorkItem = timeoutWork
        queue.asyncAfter(deadline: .now() + .milliseconds(clampedMs), execute: timeoutWork)
    }

    func finishActiveScan(emitStateRestore: Bool) {
        scanTimeoutWorkItem?.cancel()
        scanTimeoutWorkItem = nil
        if !connectAutoScanActive {
            centralManager?.stopScan()
        }
        if let completion = scanCompletion {
            scanCompletion = nil
            let devices = Array(discoveredSummaries.values)
            if emitStateRestore && connectionState == "scanning" {
                setState(sessionInfo != nil ? "ready" : "disconnected", device: sessionInfo, reason: nil)
            }
            completion(.success(devices))
        } else if emitStateRestore && connectionState == "scanning" {
            setState(sessionInfo != nil ? "ready" : "disconnected", device: sessionInfo, reason: nil)
        }
    }

    func startConnectSession(
        manager: CBCentralManager,
        deviceId: String?,
        timeoutMs: Int,
        completion: @escaping (Result<BlueDriverSessionInfo, Error>) -> Void
    ) {
        teardownConnection(reason: nil, emitState: false)
        finishActiveScan(emitStateRestore: false)
        connectionEpoch &+= 1
        let epoch = connectionEpoch

        connectCompletion = completion
        setState("connecting", device: nil, reason: nil)

        let clampedMs = max(3000, min(60000, timeoutMs))
        let connectTimeout = DispatchWorkItem { [weak self] in
            guard let self = self, self.connectionEpoch == epoch else { return }
            self.failPendingConnect(BlueDriverError.deviceNotFound)
        }
        connectTimeoutWorkItem = connectTimeout
        queue.asyncAfter(deadline: .now() + .milliseconds(clampedMs), execute: connectTimeout)

        if let existing = resolveKnownPeripheral(manager: manager, deviceId: deviceId) {
            beginPeripheralConnection(existing)
            return
        }

        connectAutoScanActive = true
        emitDebug("info", "Scanning for BlueDriver to connect...", wireHex: nil)
        manager.scanForPeripherals(
            withServices: nil,
            options: [CBCentralManagerScanOptionAllowDuplicatesKey: false]
        )
    }

    func resolveKnownPeripheral(manager: CBCentralManager, deviceId: String?) -> CBPeripheral? {
        if let targetId = deviceId, !targetId.isEmpty {
            if let cached = discoveredPeripherals[targetId] {
                return cached
            }
            if let uuid = UUID(uuidString: targetId),
               let retrieved = manager.retrievePeripherals(withIdentifiers: [uuid]).first {
                discoveredPeripherals[targetId] = retrieved
                return retrieved
            }
            return nil
        }

        let connected = manager.retrieveConnectedPeripherals(withServices: [BlueDriverProtocol.serviceUUID])
        if let existing = connected.first {
            discoveredPeripherals[existing.identifier.uuidString] = existing
            return existing
        }
        return nil
    }

    func beginPeripheralConnection(_ target: CBPeripheral) {
        connectAutoScanActive = false
        centralManager?.stopScan()

        peripheral = target
        target.delegate = self
        emitDebug("info", "Connecting to \(target.name ?? target.identifier.uuidString)", wireHex: nil)
        centralManager?.connect(target, options: nil)
    }

    func failPendingConnect(_ error: Error) {
        let completion = connectCompletion
        connectCompletion = nil
        teardownConnection(reason: error.localizedDescription, emitState: true)
        completion?(.failure(error))
    }

    func startSubscriptions() {
        guard let target = peripheral,
              let cmd = cmdCharacteristic,
              let data = dataCharacteristic else {
            failPendingConnect(BlueDriverError.serviceMissing)
            return
        }

        pendingSubscriptions = [cmd.uuid, data.uuid]
        if let status = statusCharacteristic {
            pendingSubscriptions.insert(status.uuid)
        }

        emitDebug("info", "Subscribing to CMD/DATA/STATUS notifications", wireHex: nil)
        target.setNotifyValue(true, for: cmd)
        target.setNotifyValue(true, for: data)
        if let status = statusCharacteristic {
            target.setNotifyValue(true, for: status)
        }
    }

    func startPairingOrMetadata() {
        guard let target = peripheral else { return }

        guard let pairChar = pairTriggerCharacteristic else {
            startMetadataReads()
            return
        }

        awaitingPairRead = true
        let epoch = connectionEpoch
        emitDebug("info", "Reading PAIR_TRIGGER characteristic to ensure SMP bonding", wireHex: nil)
        target.readValue(for: pairChar)

        let fallback = DispatchWorkItem { [weak self] in
            guard let self = self, self.connectionEpoch == epoch, self.awaitingPairRead else { return }
            self.awaitingPairRead = false
            self.emitDebug("warn", "Pair trigger read timed out; continuing initialization", wireHex: nil)
            self.startMetadataReads()
        }
        pairReadFallbackWorkItem = fallback
        queue.asyncAfter(deadline: .now() + 15.0, execute: fallback)
    }

    func startMetadataReads() {
        guard let target = peripheral else { return }
        pendingMetadataReads.removeAll()

        if let modelChar = modelCharacteristic {
            pendingMetadataReads.insert(modelChar.uuid)
            target.readValue(for: modelChar)
        }
        if let fwChar = firmwareCharacteristic {
            pendingMetadataReads.insert(fwChar.uuid)
            target.readValue(for: fwChar)
        }

        if pendingMetadataReads.isEmpty {
            startLmInitialization()
        }
    }

    func startLmInitialization() {
        guard let target = peripheral, let dataChar = dataCharacteristic else {
            failPendingConnect(BlueDriverError.serviceMissing)
            return
        }

        let epoch = connectionEpoch
        setState("initializing", device: nil, reason: nil)
        emitDebug("tx", "DATA credit open 00FF7F", wireHex: "00FF7F")
        target.writeValue(BlueDriverProtocol.creditWindowOpen, for: dataChar, type: .withoutResponse)

        queue.asyncAfter(deadline: .now() + .milliseconds(150)) { [weak self] in
            guard let self = self, self.connectionEpoch == epoch else { return }
            self.runLmInitStep(LmInitState(epoch: epoch))
        }
    }

    func runLmInitStep(_ state: LmInitState) {
        guard connectionEpoch == state.epoch, peripheral != nil else { return }

        if state.index >= BlueDriverProtocol.lmInitSequence.count {
            finalizeLmInitTiming(state)
            return
        }

        let cmd = BlueDriverProtocol.lmInitSequence[state.index]
        let timeoutMs = cmd == "LMDP" ? 8000 : 4000

        enqueueCommand(command: cmd, timeoutMs: timeoutMs) { [weak self] result in
            guard let self = self, self.connectionEpoch == state.epoch else { return }
            self.handleLmStepResult(result, command: cmd, state: state)
        }
    }

    func handleLmStepResult(_ result: Result<BlueDriverCommandResult, Error>, command: String, state: LmInitState) {
        switch result {
        case .failure(let error):
            failPendingConnect(error)
        case .success(let res):
            guard res.complete else {
                retryOrFailLmStep(command: command, state: state)
                return
            }

            var next = state
            if command == "LMI", let parsed = BlueDriverProtocol.parseOsapiVersion(res.rawResponse) {
                next.osapiVersion = parsed
            } else if command == "LMDP" {
                let parsed = BlueDriverProtocol.parseProtocol(res.rawResponse)
                next.protocolCode = parsed.code
                next.protocolName = parsed.name
            }
            next.index += 1

            queue.asyncAfter(deadline: .now() + .milliseconds(50)) { [weak self] in
                self?.runLmInitStep(next)
            }
        }
    }

    func retryOrFailLmStep(command: String, state: LmInitState) {
        if state.index == 0 && !state.retriedFirstLmi,
           let target = peripheral,
           let dataChar = dataCharacteristic {
            var retryState = state
            retryState.retriedFirstLmi = true
            emitDebug("warn", "First LMI timed out — reopening DATA credits and retrying once", wireHex: "00FF7F")
            target.writeValue(BlueDriverProtocol.creditWindowOpen, for: dataChar, type: .withoutResponse)
            queue.asyncAfter(deadline: .now() + .milliseconds(500)) { [weak self] in
                self?.runLmInitStep(retryState)
            }
            return
        }
        failPendingConnect(
            BlueDriverError.initializationFailed("BlueDriver LM initialization timed out at step \(command).")
        )
    }

    func finalizeLmInitTiming(_ state: LmInitState) {
        guard connectTargetTimingMode == "exhaustive" else {
            completeInitialization(state: state, timingMode: "fast")
            return
        }
        enqueueCommand(command: "LMX1", timeoutMs: 4000) { [weak self] result in
            guard let self = self, self.connectionEpoch == state.epoch else { return }
            if case .success(let res) = result, res.complete {
                self.completeInitialization(state: state, timingMode: "exhaustive")
            } else {
                self.failPendingConnect(
                    BlueDriverError.initializationFailed("Failed to switch to exhaustive timing mode (LMX1).")
                )
            }
        }
    }

    func completeInitialization(state: LmInitState, timingMode: String) {
        connectTimeoutWorkItem?.cancel()
        connectTimeoutWorkItem = nil

        guard let target = peripheral else {
            failPendingConnect(BlueDriverError.notConnected)
            return
        }

        let info = BlueDriverSessionInfo(
            deviceId: target.identifier.uuidString,
            name: target.name ?? "BlueDriver",
            model: deviceModel,
            firmware: deviceFirmware,
            osapiVersion: state.osapiVersion,
            protocolCode: state.protocolCode,
            protocolName: state.protocolName,
            timingMode: timingMode
        )

        sessionInfo = info
        setState("ready", device: info, reason: nil)
        let completion = connectCompletion
        connectCompletion = nil
        completion?(.success(info))
    }

    func teardownConnection(reason: String?, emitState: Bool) {
        connectionEpoch &+= 1
        connectTimeoutWorkItem?.cancel()
        connectTimeoutWorkItem = nil
        pairReadFallbackWorkItem?.cancel()
        pairReadFallbackWorkItem = nil
        connectAutoScanActive = false

        let error = BlueDriverError.disconnected(reason ?? "BlueDriver disconnected.")
        failAllQueuedCommands(error)

        if let pendingConnect = connectCompletion {
            connectCompletion = nil
            pendingConnect(.failure(error))
        }

        if let target = peripheral {
            target.delegate = nil
            centralManager?.cancelPeripheralConnection(target)
        }

        resetConnectionProperties()

        if emitState && connectionState != "disconnected" {
            setState("disconnected", device: nil, reason: reason)
        } else if !emitState {
            connectionState = "disconnected"
        }
    }

    func resetConnectionProperties() {
        peripheral = nil
        cmdCharacteristic = nil
        dataCharacteristic = nil
        statusCharacteristic = nil
        pairTriggerCharacteristic = nil
        modelCharacteristic = nil
        firmwareCharacteristic = nil
        pendingServiceDiscoveries = 0
        pendingSubscriptions.removeAll()
        awaitingPairRead = false
        pendingMetadataReads.removeAll()
        deviceModel = nil
        deviceFirmware = nil
        sessionInfo = nil
    }
}

// MARK: - CBCentralManagerDelegate

extension BlueDriver: CBCentralManagerDelegate {
    public func centralManagerDidUpdateState(_ central: CBCentralManager) {
        let waiters = readyWaiters
        readyWaiters.removeAll()
        for waiter in waiters {
            waiter(central.state)
        }

        if central.state != .poweredOn && connectionState != "disconnected" {
            teardownConnection(reason: reasonForState(central.state), emitState: true)
        }
    }

    public func centralManager(
        _ central: CBCentralManager,
        didDiscover peripheral: CBPeripheral,
        advertisementData: [String: Any],
        rssi RSSI: NSNumber
    ) {
        let localName = (advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? peripheral.name
        let advertisedServices = (advertisementData[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID]) ?? []
        let matches = BlueDriverProtocol.isBlueDriverName(localName)
            || advertisedServices.contains(BlueDriverProtocol.serviceUUID)

        guard matches else { return }

        let id = peripheral.identifier.uuidString
        discoveredPeripherals[id] = peripheral

        let summary = BlueDriverDeviceSummary(
            deviceId: id,
            name: localName ?? "BlueDriver",
            rssi: RSSI.intValue,
            bonded: false
        )

        if scanCompletion != nil {
            let isNew = discoveredSummaries[id] == nil
            discoveredSummaries[id] = summary
            if isNew {
                delegate?.blueDriverDidFindDevice(summary)
            }
        }

        if connectAutoScanActive && self.peripheral == nil {
            beginPeripheralConnection(peripheral)
        }
    }

    public func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        guard peripheral === self.peripheral else { return }
        emitDebug("info", "Connected to \(peripheral.name ?? peripheral.identifier.uuidString); discovering services", wireHex: nil)
        peripheral.discoverServices(nil)
    }

    public func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        guard peripheral === self.peripheral else { return }
        failPendingConnect(error ?? BlueDriverError.disconnected("Failed to connect to BlueDriver."))
    }

    public func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        guard peripheral === self.peripheral else { return }
        teardownConnection(reason: error?.localizedDescription ?? "BlueDriver disconnected.", emitState: true)
    }
}

// MARK: - CBPeripheralDelegate

extension BlueDriver: CBPeripheralDelegate {
    public func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard peripheral === self.peripheral else { return }
        if let error = error {
            failPendingConnect(error)
            return
        }
        guard let services = peripheral.services, !services.isEmpty else {
            failPendingConnect(BlueDriverError.serviceMissing)
            return
        }
        pendingServiceDiscoveries = services.count
        for service in services {
            peripheral.discoverCharacteristics(nil, for: service)
        }
    }

    public func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard peripheral === self.peripheral else { return }
        if error == nil, let characteristics = service.characteristics {
            registerDiscoveredCharacteristics(characteristics)
        }
        pendingServiceDiscoveries -= 1
        if pendingServiceDiscoveries <= 0 {
            startSubscriptions()
        }
    }

    private func registerDiscoveredCharacteristics(_ characteristics: [CBCharacteristic]) {
        for char in characteristics {
            switch char.uuid {
            case BlueDriverProtocol.cmdUUID:
                cmdCharacteristic = char
            case BlueDriverProtocol.dataUUID:
                dataCharacteristic = char
            case BlueDriverProtocol.statusUUID:
                statusCharacteristic = char
            case BlueDriverProtocol.pairTriggerUUID:
                pairTriggerCharacteristic = char
            case BlueDriverProtocol.modelNumberUUID:
                modelCharacteristic = char
            case BlueDriverProtocol.firmwareRevisionUUID:
                firmwareCharacteristic = char
            default:
                break
            }
        }
    }

    public func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
        guard peripheral === self.peripheral else { return }
        if let error = error,
           characteristic.uuid == BlueDriverProtocol.cmdUUID || characteristic.uuid == BlueDriverProtocol.dataUUID {
            failPendingConnect(error)
            return
        }
        pendingSubscriptions.remove(characteristic.uuid)
        if pendingSubscriptions.isEmpty && connectionState == "connecting" {
            startPairingOrMetadata()
        }
    }

    public func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard peripheral === self.peripheral else { return }

        if characteristic.uuid == BlueDriverProtocol.pairTriggerUUID && awaitingPairRead {
            handlePairTriggerRead(characteristic: characteristic, error: error)
            return
        }

        if pendingMetadataReads.contains(characteristic.uuid) {
            handleMetadataRead(characteristic: characteristic, error: error)
            return
        }

        guard error == nil, let value = characteristic.value, !value.isEmpty else {
            return
        }
        handleIncomingNotification(peripheral: peripheral, characteristic: characteristic, value: value)
    }

    private func handlePairTriggerRead(characteristic: CBCharacteristic, error: Error?) {
        awaitingPairRead = false
        pairReadFallbackWorkItem?.cancel()
        pairReadFallbackWorkItem = nil
        if let error = error {
            emitDebug("warn", "Pair trigger read returned: \(error.localizedDescription) (continuing)", wireHex: nil)
        } else {
            emitDebug("info", "SMP pairing verified", wireHex: characteristic.value.map(BlueDriverProtocol.hexString))
        }
        startMetadataReads()
    }

    private func handleMetadataRead(characteristic: CBCharacteristic, error: Error?) {
        pendingMetadataReads.remove(characteristic.uuid)
        if error == nil,
           let value = characteristic.value,
           let rawText = String(bytes: value, encoding: .utf8) ?? String(bytes: value, encoding: .ascii) {
            let text = rawText
                .replacingOccurrences(of: "\0", with: "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if !text.isEmpty {
                if characteristic.uuid == BlueDriverProtocol.modelNumberUUID {
                    deviceModel = text
                } else if characteristic.uuid == BlueDriverProtocol.firmwareRevisionUUID {
                    deviceFirmware = text
                }
            }
        }
        if pendingMetadataReads.isEmpty && connectionState == "connecting" {
            startLmInitialization()
        }
    }

    private func handleIncomingNotification(peripheral: CBPeripheral, characteristic: CBCharacteristic, value: Data) {
        switch characteristic.uuid {
        case BlueDriverProtocol.cmdUUID:
            emitDebug("rx", "CMD ACK (\(value.count)B)", wireHex: BlueDriverProtocol.hexString(value))

        case BlueDriverProtocol.statusUUID:
            let hex = BlueDriverProtocol.hexString(value)
            emitDebug("rx", "STATUS (\(value.count)B)", wireHex: hex)
            delegate?.blueDriverDidReceiveStatus(hex)

        case BlueDriverProtocol.dataUUID:
            let ack = BlueDriverProtocol.fragmentAck(length: value.count)
            peripheral.writeValue(ack, for: characteristic, type: .withoutResponse)

            let decoded = BlueDriverProtocol.decodeFragment(value)
            emitDebug(
                "rx",
                "DATA (\(value.count)B): \(decoded.replacingOccurrences(of: "\r", with: "\\r"))",
                wireHex: BlueDriverProtocol.hexString(value)
            )

            guard activeCommand != nil else { return }
            activeFragments += 1
            activeBuffer.append(decoded)

            if activeBuffer.utf8.count > Self.maxResponseBytes {
                finishActiveCommand(complete: false)
            } else if activeBuffer.contains(">") {
                finishActiveCommand(complete: true)
            }

        default:
            break
        }
    }
}
