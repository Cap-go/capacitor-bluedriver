import Foundation

public struct BlueDriverDeviceSummary {
    public let deviceId: String
    public let name: String
    public let rssi: Int?
    public let bonded: Bool

    public func toDictionary() -> [String: Any] {
        var dict: [String: Any] = [
            "deviceId": deviceId,
            "name": name,
            "bonded": bonded
        ]
        if let rssi = rssi {
            dict["rssi"] = rssi
        }
        return dict
    }
}

public struct BlueDriverSessionInfo {
    public let deviceId: String
    public let name: String
    public let model: String?
    public let firmware: String?
    public let osapiVersion: String?
    public let protocolCode: String
    public let protocolName: String
    public var timingMode: String

    public func toDictionary() -> [String: Any] {
        var dict: [String: Any] = [
            "deviceId": deviceId,
            "name": name,
            "protocolCode": protocolCode,
            "protocolName": protocolName,
            "timingMode": timingMode
        ]
        if let model = model {
            dict["model"] = model
        }
        if let firmware = firmware {
            dict["firmware"] = firmware
        }
        if let osapiVersion = osapiVersion {
            dict["osapiVersion"] = osapiVersion
        }
        return dict
    }
}

public struct BlueDriverCommandResult {
    public let command: String
    public let rawResponse: String
    public let cleanedResponse: String
    public let complete: Bool
    public let classification: String
    public let roundTripMs: Int
    public let fragments: Int

    public func toDictionary() -> [String: Any] {
        return [
            "command": command,
            "rawResponse": rawResponse,
            "cleanedResponse": cleanedResponse,
            "complete": complete,
            "classification": classification,
            "roundTripMs": roundTripMs,
            "fragments": fragments
        ]
    }
}

public protocol BlueDriverDelegate: AnyObject {
    func blueDriverDidFindDevice(_ device: BlueDriverDeviceSummary)
    func blueDriverDidChangeState(_ state: String, device: BlueDriverSessionInfo?, reason: String?)
    func blueDriverDidReceiveStatus(_ hex: String)
    func blueDriverDidEmitDebug(direction: String, message: String, wireHex: String?)
}

struct QueuedCommand {
    let command: String
    let timeoutMs: Int
    let completion: (Result<BlueDriverCommandResult, Error>) -> Void
}

struct LmInitState {
    var index: Int = 0
    var retriedFirstLmi: Bool = false
    var osapiVersion: String?
    var protocolCode: String = "0"
    var protocolName: String = "Auto"
    let epoch: UInt64
}

enum BlueDriverError: LocalizedError {
    case bluetoothUnavailable(String)
    case notConnected
    case notReady
    case invalidCommand
    case deviceNotFound
    case serviceMissing
    case initializationFailed(String)
    case disconnected(String)

    var errorDescription: String? {
        switch self {
        case .bluetoothUnavailable(let reason):
            return reason
        case .notConnected:
            return "BlueDriver is not connected."
        case .notReady:
            return "BlueDriver is not connected and initialized."
        case .invalidCommand:
            return "Command must not be empty."
        case .deviceNotFound:
            return "No BlueDriver adapter found. Make sure it is plugged into the vehicle with ignition/ACC on and no other app is connected."
        case .serviceMissing:
            return "BlueDriver GATT streaming service or CMD/DATA characteristics were not found."
        case .initializationFailed(let detail):
            return detail
        case .disconnected(let reason):
            return reason
        }
    }
}
