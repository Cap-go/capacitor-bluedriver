import Capacitor
import Foundation

@objc(BlueDriverPlugin)
public class BlueDriverPlugin: CAPPlugin, CAPBridgedPlugin, BlueDriverDelegate {
    public let identifier = "BlueDriverPlugin"
    public let jsName = "BlueDriver"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopScan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disconnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getConnectionState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setTimingMode", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sendRawCommand", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPluginVersion", returnType: CAPPluginReturnPromise)
    ]

    private let implementation = BlueDriver()

    override public func load() {
        implementation.delegate = self
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        implementation.isAvailable { available, enabled, reason in
            var result: [String: Any] = [
                "available": available,
                "enabled": enabled
            ]
            if let reason = reason {
                result["reason"] = reason
            }
            call.resolve(result)
        }
    }

    @objc override public func checkPermissions(_ call: CAPPluginCall) {
        call.resolve([
            "bluetooth": implementation.checkPermissions()
        ])
    }

    @objc override public func requestPermissions(_ call: CAPPluginCall) {
        implementation.requestPermissions { state in
            call.resolve([
                "bluetooth": state
            ])
        }
    }

    @objc func scan(_ call: CAPPluginCall) {
        let timeoutMs = call.getInt("timeoutMs") ?? 8000
        let includeBonded = call.getBool("includeBonded") ?? true

        implementation.scan(timeoutMs: timeoutMs, includeBonded: includeBonded) { result in
            switch result {
            case .success(let devices):
                call.resolve([
                    "devices": devices.map { $0.toDictionary() }
                ])
            case .failure(let error):
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func stopScan(_ call: CAPPluginCall) {
        implementation.stopScan {
            call.resolve()
        }
    }

    @objc func connect(_ call: CAPPluginCall) {
        let deviceId = call.getString("deviceId")
        let timeoutMs = call.getInt("timeoutMs") ?? 15000
        let timingMode = call.getString("timingMode") ?? "fast"
        let debug = call.getBool("debug") ?? false

        implementation.connect(
            deviceId: deviceId,
            timeoutMs: timeoutMs,
            timingMode: timingMode,
            debug: debug
        ) { result in
            switch result {
            case .success(let info):
                call.resolve(info.toDictionary())
            case .failure(let error):
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func disconnect(_ call: CAPPluginCall) {
        implementation.disconnect {
            call.resolve()
        }
    }

    @objc func getConnectionState(_ call: CAPPluginCall) {
        implementation.getConnectionState { state, device in
            var payload: [String: Any] = ["state": state]
            if let device = device {
                payload["device"] = device.toDictionary()
            }
            call.resolve(payload)
        }
    }

    @objc func setTimingMode(_ call: CAPPluginCall) {
        guard let mode = call.getString("mode"), mode == "fast" || mode == "exhaustive" else {
            call.reject("Invalid timing mode. Expected 'fast' or 'exhaustive'.")
            return
        }
        implementation.setTimingMode(mode: mode) { result in
            switch result {
            case .success:
                call.resolve()
            case .failure(let error):
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func sendRawCommand(_ call: CAPPluginCall) {
        guard let command = call.getString("command"), !command.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            call.reject("command is required.")
            return
        }
        let timeoutMs = call.getInt("timeoutMs") ?? 4000
        implementation.sendRawCommand(command: command, timeoutMs: timeoutMs) { result in
            switch result {
            case .success(let commandResult):
                call.resolve(commandResult.toDictionary())
            case .failure(let error):
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func getPluginVersion(_ call: CAPPluginCall) {
        call.resolve([
            "version": implementation.getPluginVersion()
        ])
    }

    // MARK: - BlueDriverDelegate

    public func blueDriverDidFindDevice(_ device: BlueDriverDeviceSummary) {
        notifyListeners("deviceFound", data: device.toDictionary())
    }

    public func blueDriverDidChangeState(_ state: String, device: BlueDriverSessionInfo?, reason: String?) {
        var payload: [String: Any] = ["state": state]
        if let device = device {
            payload["device"] = device.toDictionary()
        }
        if let reason = reason {
            payload["reason"] = reason
        }
        notifyListeners("connectionStateChanged", data: payload)
    }

    public func blueDriverDidReceiveStatus(_ hex: String) {
        notifyListeners("statusNotification", data: [
            "hex": hex,
            "timestamp": Int(Date().timeIntervalSince1970 * 1000.0)
        ])
    }

    public func blueDriverDidEmitDebug(direction: String, message: String, wireHex: String?) {
        var payload: [String: Any] = [
            "direction": direction,
            "message": message,
            "timestamp": Int(Date().timeIntervalSince1970 * 1000.0)
        ]
        if let wireHex = wireHex {
            payload["wireHex"] = wireHex
        }
        notifyListeners("debugLog", data: payload)
    }
}
