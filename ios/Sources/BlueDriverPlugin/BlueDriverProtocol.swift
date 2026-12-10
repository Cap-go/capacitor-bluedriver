import CoreBluetooth
import Foundation

public enum BlueDriverProtocol {
    public static let pluginVersion = "9.0.0"

    public static let serviceUUID = CBUUID(string: "331A36F5-2459-45EA-9D95-6142F0C4B307")
    public static let cmdUUID = CBUUID(string: "A9DA6040-0823-4995-94EC-9CE41CA28833")
    public static let dataUUID = CBUUID(string: "A73E9A10-628F-4494-A099-12EFAF72258F")
    public static let statusUUID = CBUUID(string: "75A9F022-AF03-4E41-B4BC-9DE90A47D50B")
    public static let pairTriggerUUID = CBUUID(string: "12E868E7-C926-4906-96C8-A7EE81D4B1B3")
    public static let deviceInfoServiceUUID = CBUUID(string: "180A")
    public static let modelNumberUUID = CBUUID(string: "2A24")
    public static let firmwareRevisionUUID = CBUUID(string: "2A26")

    public static let xorKey: UInt8 = 0x26
    public static let creditWindowOpen = Data([0x00, 0xFF, 0x7F])
    public static let namePrefixes = ["BLUEDRIV", "LSB2-"]
    public static let lmInitSequence = [
        "LMI",
        "LMD",
        "LML0",
        "LMI",
        "LMD",
        "LMDP",
        "LMI",
        "LMX1",
        "LMX0"
    ]

    public static let protocolNames: [String: String] = [
        "0": "Auto",
        "1": "SAE J1850 PWM",
        "2": "SAE J1850 VPW",
        "3": "ISO 9141-2",
        "4": "ISO 14230-4 / KWP (5-baud init)",
        "5": "ISO 14230-4 / KWP (fast init)",
        "6": "ISO 15765-4 / CAN 11-bit / 500 kbps",
        "7": "ISO 15765-4 / CAN 29-bit / 500 kbps",
        "8": "ISO 15765-4 / CAN 11-bit / 250 kbps",
        "9": "ISO 15765-4 / CAN 29-bit / 250 kbps",
        "A": "SAE J1939 CAN"
    ]

    public static func isBlueDriverName(_ name: String?) -> Bool {
        guard let name = name, !name.isEmpty else {
            return false
        }
        let upper = name.uppercased()
        return namePrefixes.contains { upper.hasPrefix($0) }
    }

    public static func xorCodec(_ data: Data) -> Data {
        var output = Data(capacity: data.count)
        for byte in data {
            if byte == 0x0D || byte == 0x3E {
                output.append(byte)
            } else {
                output.append(byte ^ xorKey)
            }
        }
        return output
    }

    public static func encodeCommand(_ command: String) -> Data {
        let trimmed = command.trimmingCharacters(in: .whitespacesAndNewlines)
        let withCr = trimmed.hasSuffix("\r") ? trimmed : trimmed + "\r"
        let ascii = Data(withCr.utf8.map { $0 & 0x7F })
        return xorCodec(ascii)
    }

    public static func decodeFragment(_ fragment: Data) -> String {
        let decoded = xorCodec(fragment)
        return String(bytes: decoded, encoding: .ascii)
            ?? String(bytes: decoded, encoding: .utf8)
            ?? ""
    }

    public static func fragmentAck(length: Int) -> Data {
        let clamped = max(1, min(255, length))
        return Data([0x01, UInt8(clamped), 0x00])
    }

    public static func hexString(_ data: Data) -> String {
        return data.map { String(format: "%02X", $0) }.joined()
    }

    public static func cleanResponse(_ raw: String) -> String {
        let stripped = raw
            .replacingOccurrences(of: ">", with: " ")
            .replacingOccurrences(of: "\r", with: " ")
            .replacingOccurrences(of: "\n", with: " ")
        return stripped
            .split(whereSeparator: { $0.isWhitespace })
            .joined(separator: " ")
    }

    public static func classifyResponse(_ raw: String, complete: Bool) -> String {
        if !complete {
            return "timeout"
        }
        let cleaned = cleanResponse(raw)
        let upper = cleaned.uppercased()
        if upper.contains("NO DATA") {
            return "no_data"
        }
        if cleaned.isEmpty
            || upper == "?"
            || upper.contains("ERROR")
            || upper.contains("UNABLE TO CONNECT")
            || upper.contains("STOPPED")
            || upper.contains("CAN ERROR") {
            return "error"
        }
        return "complete"
    }

    public static func parseProtocol(_ raw: String) -> (code: String, name: String) {
        let cleaned = cleanResponse(raw)
        let firstToken = cleaned.split(separator: " ").first.map(String.init)?.uppercased() ?? "0"
        let name = protocolNames[firstToken] ?? "Unknown (\(cleaned.isEmpty ? "empty" : cleaned))"
        return (firstToken, name)
    }

    public static func parseOsapiVersion(_ raw: String) -> String? {
        let cleaned = cleanResponse(raw)
        if cleaned.isEmpty || cleaned == "?" || cleaned.uppercased() == "OK" {
            return nil
        }
        var tokens = cleaned.split(separator: " ").map(String.init)
        if let last = tokens.last, last.uppercased() == "OK" {
            tokens.removeLast()
        }
        let joined = tokens.joined(separator: " ").trimmingCharacters(in: .whitespacesAndNewlines)
        return joined.isEmpty ? nil : joined
    }
}
