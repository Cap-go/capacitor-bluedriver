package app.capgo.bluedriver;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Pure wire-protocol constants and helpers for the BlueDriver Pro OBD-II BLE transport.
 */
public final class BlueDriverProtocol {

    private BlueDriverProtocol() {}

    public static final String PLUGIN_VERSION = "9.0.0";

    public static final UUID SERVICE_UUID = UUID.fromString("331a36f5-2459-45ea-9d95-6142f0c4b307");
    public static final UUID CMD_UUID = UUID.fromString("a9da6040-0823-4995-94ec-9ce41ca28833");
    public static final UUID DATA_UUID = UUID.fromString("a73e9a10-628f-4494-a099-12efaf72258f");
    public static final UUID STATUS_UUID = UUID.fromString("75a9f022-af03-4e41-b4bc-9de90a47d50b");
    public static final UUID PAIR_TRIGGER_UUID = UUID.fromString("12e868e7-c926-4906-96c8-a7ee81d4b1b3");
    public static final UUID DEVICE_INFO_SERVICE_UUID = UUID.fromString("0000180a-0000-1000-8000-00805f9b34fb");
    public static final UUID MODEL_NUMBER_UUID = UUID.fromString("00002a24-0000-1000-8000-00805f9b34fb");
    public static final UUID FIRMWARE_REVISION_UUID = UUID.fromString("00002a26-0000-1000-8000-00805f9b34fb");
    public static final UUID CCCD_UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    public static final int XOR_KEY = 0x26;
    public static final byte[] CREDIT_WINDOW_OPEN = new byte[] {0x00, (byte) 0xFF, 0x7F};
    public static final String[] LM_INIT_SEQUENCE = new String[] {"LMI", "LMD", "LML0", "LMI", "LMD", "LMDP", "LMI", "LMX1", "LMX0"};

    private static final Map<String, String> PROTOCOL_NAMES = new HashMap<>();

    static {
        PROTOCOL_NAMES.put("0", "Auto");
        PROTOCOL_NAMES.put("1", "SAE J1850 PWM");
        PROTOCOL_NAMES.put("2", "SAE J1850 VPW");
        PROTOCOL_NAMES.put("3", "ISO 9141-2");
        PROTOCOL_NAMES.put("4", "ISO 14230-4 / KWP (5-baud init)");
        PROTOCOL_NAMES.put("5", "ISO 14230-4 / KWP (fast init)");
        PROTOCOL_NAMES.put("6", "ISO 15765-4 / CAN 11-bit / 500 kbps");
        PROTOCOL_NAMES.put("7", "ISO 15765-4 / CAN 29-bit / 500 kbps");
        PROTOCOL_NAMES.put("8", "ISO 15765-4 / CAN 11-bit / 250 kbps");
        PROTOCOL_NAMES.put("9", "ISO 15765-4 / CAN 29-bit / 250 kbps");
        PROTOCOL_NAMES.put("A", "SAE J1939 CAN");
    }

    public static boolean isBlueDriverName(String name) {
        if (name == null || name.isEmpty()) {
            return false;
        }
        String upper = name.toUpperCase(Locale.US);
        return upper.startsWith("BLUEDRIV") || upper.startsWith("LSB2-");
    }

    public static byte[] xorCodec(byte[] source) {
        byte[] result = new byte[source.length];
        for (int i = 0; i < source.length; i++) {
            int b = source[i] & 0xFF;
            result[i] = (byte) ((b == 0x0D || b == 0x3E) ? b : (b ^ XOR_KEY));
        }
        return result;
    }

    public static byte[] encodeCommand(String command) {
        String trimmed = command == null ? "" : command.trim();
        String withCr = trimmed.endsWith("\r") ? trimmed : trimmed + "\r";
        return xorCodec(withCr.getBytes(StandardCharsets.US_ASCII));
    }

    public static String decodeFragment(byte[] fragment) {
        return new String(xorCodec(fragment), StandardCharsets.US_ASCII);
    }

    public static byte[] fragmentAck(int fragmentLength) {
        int clamped = Math.max(1, Math.min(255, fragmentLength));
        return new byte[] {0x01, (byte) clamped, 0x00};
    }

    public static String hexString(byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            return "";
        }
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02X", b & 0xFF));
        }
        return sb.toString();
    }

    public static String cleanResponse(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        String replaced = raw.replace('>', ' ').replace('\r', ' ').replace('\n', ' ').trim();
        return replaced.replaceAll("\\s+", " ");
    }

    public static String classifyResponse(String raw, boolean complete) {
        if (!complete) {
            return "timeout";
        }
        String cleaned = cleanResponse(raw);
        String upper = cleaned.toUpperCase(Locale.US);
        if (upper.contains("NO DATA")) {
            return "no_data";
        }
        if (
            cleaned.isEmpty() ||
            upper.equals("?") ||
            upper.contains("ERROR") ||
            upper.contains("UNABLE TO CONNECT") ||
            upper.contains("STOPPED") ||
            upper.contains("CAN ERROR")
        ) {
            return "error";
        }
        return "complete";
    }

    public static String parseProtocolCode(String raw) {
        String cleaned = cleanResponse(raw);
        if (cleaned.isEmpty()) {
            return "0";
        }
        String[] parts = cleaned.split(" ");
        return parts.length > 0 ? parts[0].toUpperCase(Locale.US) : "0";
    }

    public static String protocolNameForCode(String code, String raw) {
        String name = PROTOCOL_NAMES.get(code == null ? "" : code.toUpperCase(Locale.US));
        if (name != null) {
            return name;
        }
        String cleaned = cleanResponse(raw);
        return "Unknown (" + (cleaned.isEmpty() ? "empty" : cleaned) + ")";
    }

    public static String parseOsapiVersion(String raw) {
        String cleaned = cleanResponse(raw);
        if (cleaned.isEmpty() || cleaned.equals("?") || cleaned.equalsIgnoreCase("OK")) {
            return null;
        }
        String stripped = cleaned.replaceFirst("(?i)\\s*OK$", "").trim();
        return stripped.isEmpty() ? null : stripped;
    }
}
