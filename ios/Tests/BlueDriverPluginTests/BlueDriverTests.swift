import XCTest
@testable import BlueDriverPlugin

final class BlueDriverTests: XCTestCase {
    func testXorCodecPreservesCrAndPrompt() {
        let input = Data("010C\r>".utf8)
        let encoded = BlueDriverProtocol.xorCodec(input)

        XCTAssertEqual(encoded.count, input.count)
        XCTAssertEqual(encoded[4], 0x0D)
        XCTAssertEqual(encoded[5], 0x3E)
        XCTAssertNotEqual(encoded[0], input[0])

        let decoded = BlueDriverProtocol.xorCodec(encoded)
        XCTAssertEqual(decoded, input)
    }

    func testEncodeCommandAppendsCarriageReturn() {
        let encoded = BlueDriverProtocol.encodeCommand("LMI")
        XCTAssertEqual(encoded.last, 0x0D)
        XCTAssertEqual(BlueDriverProtocol.decodeFragment(encoded), "LMI\r")
    }

    func testFragmentAck() {
        XCTAssertEqual(BlueDriverProtocol.fragmentAck(length: 12), Data([0x01, 0x0C, 0x00]))
        XCTAssertEqual(BlueDriverProtocol.fragmentAck(length: 255), Data([0x01, 0xFF, 0x00]))
    }

    func testDeviceNameMatching() {
        XCTAssertTrue(BlueDriverProtocol.isBlueDriverName("BlueDriver 1234"))
        XCTAssertTrue(BlueDriverProtocol.isBlueDriverName("BlueDriv"))
        XCTAssertTrue(BlueDriverProtocol.isBlueDriverName("LSB2-9981"))
        XCTAssertFalse(BlueDriverProtocol.isBlueDriverName("OBDII"))
        XCTAssertFalse(BlueDriverProtocol.isBlueDriverName(nil))
    }

    func testParseProtocolAndOsapi() {
        let proto = BlueDriverProtocol.parseProtocol("6\rOK\r>")
        XCTAssertEqual(proto.code, "6")
        XCTAssertEqual(proto.name, "ISO 15765-4 / CAN 11-bit / 500 kbps")

        XCTAssertEqual(BlueDriverProtocol.parseOsapiVersion("OSAPI v2.60\rOK\r>"), "OSAPI v2.60")
        XCTAssertNil(BlueDriverProtocol.parseOsapiVersion("?\r>"))
    }

    func testClassifyResponse() {
        XCTAssertEqual(BlueDriverProtocol.classifyResponse("0F 80 \r>", complete: true), "complete")
        XCTAssertEqual(BlueDriverProtocol.classifyResponse("NO DATA\r>", complete: true), "no_data")
        XCTAssertEqual(BlueDriverProtocol.classifyResponse("?\r>", complete: true), "error")
        XCTAssertEqual(BlueDriverProtocol.classifyResponse("0F", complete: false), "timeout")
    }
}
