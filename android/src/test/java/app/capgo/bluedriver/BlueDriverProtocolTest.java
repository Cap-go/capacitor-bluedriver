package app.capgo.bluedriver;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.nio.charset.StandardCharsets;
import org.junit.Test;

public class BlueDriverProtocolTest {

    @Test
    public void xorCodecPreservesCrAndPrompt() {
        byte[] input = "010C\r>".getBytes(StandardCharsets.US_ASCII);
        byte[] encoded = BlueDriverProtocol.xorCodec(input);

        assertEquals(input.length, encoded.length);
        assertEquals(0x0D, encoded[4] & 0xFF);
        assertEquals(0x3E, encoded[5] & 0xFF);
        assertArrayEquals(input, BlueDriverProtocol.xorCodec(encoded));
    }

    @Test
    public void encodeCommandAppendsCarriageReturn() {
        byte[] encoded = BlueDriverProtocol.encodeCommand("LMI");
        assertEquals(0x0D, encoded[encoded.length - 1] & 0xFF);
        assertEquals("LMI\r", BlueDriverProtocol.decodeFragment(encoded));
    }

    @Test
    public void fragmentAckBuildsThreeBytePacket() {
        assertArrayEquals(new byte[] {0x01, 0x0C, 0x00}, BlueDriverProtocol.fragmentAck(12));
        assertArrayEquals(new byte[] {0x01, (byte) 0xFF, 0x00}, BlueDriverProtocol.fragmentAck(255));
    }

    @Test
    public void deviceNameMatching() {
        assertTrue(BlueDriverProtocol.isBlueDriverName("BlueDriver 42"));
        assertTrue(BlueDriverProtocol.isBlueDriverName("BlueDriv"));
        assertTrue(BlueDriverProtocol.isBlueDriverName("LSB2-1234"));
        assertFalse(BlueDriverProtocol.isBlueDriverName("ELM327"));
        assertFalse(BlueDriverProtocol.isBlueDriverName(null));
    }

    @Test
    public void parseProtocolAndOsapi() {
        String code = BlueDriverProtocol.parseProtocolCode("6\rOK\r>");
        assertEquals("6", code);
        assertEquals("ISO 15765-4 / CAN 11-bit / 500 kbps", BlueDriverProtocol.protocolNameForCode(code, "6\rOK\r>"));
        assertEquals("OSAPI v2.60", BlueDriverProtocol.parseOsapiVersion("OSAPI v2.60\rOK\r>"));
        assertNull(BlueDriverProtocol.parseOsapiVersion("?\r>"));
    }

    @Test
    public void classifyResponse() {
        assertEquals("complete", BlueDriverProtocol.classifyResponse("0F 80 \r>", true));
        assertEquals("no_data", BlueDriverProtocol.classifyResponse("NO DATA\r>", true));
        assertEquals("error", BlueDriverProtocol.classifyResponse("?\r>", true));
        assertEquals("timeout", BlueDriverProtocol.classifyResponse("0F", false));
    }
}
