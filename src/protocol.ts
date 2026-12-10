import type { ProtocolInfo, ResponseClassification } from './definitions';

/**
 * Standard and proprietary GATT UUIDs exposed by the BlueDriver Pro OBD-II adapter
 * (Silicon Labs BGX13P Bluetooth Xpress module + ELM327 OBD-II bridge).
 */
export const BLUEDRIVER_UUIDS = {
  /** Silicon Labs BGX13P Xpress Streaming Service UUID. */
  service: '331a36f5-2459-45ea-9d95-6142f0c4b307',
  /** Command write & ACK notification characteristic. */
  cmd: 'a9da6040-0823-4995-94ec-9ce41ca28833',
  /** Flow-control credit write & response fragment notification characteristic. */
  data: 'a73e9a10-628f-4494-a099-12efaf72258f',
  /** Device status bursts characteristic. */
  status: '75a9f022-af03-4e41-b4bc-9de90a47d50b',
  /** Encryption-required characteristic; reading triggers BLE SMP Just Works bonding. */
  pairTrigger: '12e868e7-c926-4906-96c8-a7ee81d4b1b3',
  /** Standard Bluetooth SIG Device Information Service. */
  deviceInfoService: '0000180a-0000-1000-8000-00805f9b34fb',
  /** Standard Model Number String characteristic (0x2A24). */
  modelNumber: '00002a24-0000-1000-8000-00805f9b34fb',
  /** Standard Firmware Revision String characteristic (0x2A26). */
  firmwareRevision: '00002a26-0000-1000-8000-00805f9b34fb',
} as const;

/**
 * Known BLE advertised name prefixes for BlueDriver OBD-II adapters.
 */
export const BLUEDRIVER_NAME_PREFIXES = ['BlueDriv', 'LSB2-'] as const;

/**
 * Symmetric XOR wire cipher key used by BlueDriver CMD and DATA payloads.
 * Bytes `0x0D` (`\r`) and `0x3E` (`>`) pass through unchanged.
 */
export const BLUEDRIVER_XOR_KEY = 0x26;

/**
 * 3-byte packet written to the DATA characteristic to open a 255-byte receive credit window.
 */
export const BLUEDRIVER_CREDIT_OPEN = new Uint8Array([0x00, 0xff, 0x7f]);

/**
 * Required BlueDriver BGX13P firmware initialization commands, executed sequentially.
 * The trailing `LMX0` leaves the adapter in fast polling mode (~45 ms/query).
 */
export const BLUEDRIVER_LM_INIT_SEQUENCE = ['LMI', 'LMD', 'LML0', 'LMI', 'LMD', 'LMDP', 'LMI', 'LMX1', 'LMX0'] as const;

/**
 * Human-readable OBD-II protocol names mapped from `LMDP` protocol codes.
 */
export const OBD_PROTOCOLS: Readonly<Record<string, string>> = {
  '0': 'Auto',
  '1': 'SAE J1850 PWM',
  '2': 'SAE J1850 VPW',
  '3': 'ISO 9141-2',
  '4': 'ISO 14230-4 / KWP (5-baud init)',
  '5': 'ISO 14230-4 / KWP (fast init)',
  '6': 'ISO 15765-4 / CAN 11-bit / 500 kbps',
  '7': 'ISO 15765-4 / CAN 29-bit / 500 kbps',
  '8': 'ISO 15765-4 / CAN 11-bit / 250 kbps',
  '9': 'ISO 15765-4 / CAN 29-bit / 250 kbps',
  A: 'SAE J1939 CAN',
};

/**
 * Check whether a BLE peripheral name matches a known BlueDriver prefix (`BlueDriv*` or `LSB2-*`).
 */
export function isBlueDriverName(name: string | null | undefined): boolean {
  if (!name) {
    return false;
  }
  const upper = name.toUpperCase();
  return BLUEDRIVER_NAME_PREFIXES.some((prefix) => upper.startsWith(prefix.toUpperCase()));
}

/**
 * Apply the symmetric BlueDriver XOR wire codec (`0x26`, leaving `0x0D` and `0x3E` unchanged).
 */
export function xorCodec(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const b = data[i];
    out[i] = b === 0x0d || b === 0x3e ? b : b ^ BLUEDRIVER_XOR_KEY;
  }
  return out;
}

/**
 * Encode an ASCII command string for transmission on the BlueDriver CMD characteristic.
 * Automatically appends `\r` if not present and XOR-encodes the bytes.
 */
export function encodeBlueDriverCommand(command: string): Uint8Array {
  const trimmed = command.trim();
  const withCr = trimmed.endsWith('\r') ? trimmed : `${trimmed}\r`;
  const ascii = new Uint8Array(withCr.length);
  for (let i = 0; i < withCr.length; i++) {
    ascii[i] = withCr.charCodeAt(i) & 0x7f;
  }
  return xorCodec(ascii);
}

/**
 * Decode a raw XOR-encoded DATA notification fragment to ASCII text.
 */
export function decodeBlueDriverFragment(fragment: Uint8Array): string {
  const decoded = xorCodec(fragment);
  let text = '';
  for (const byte of decoded) {
    text += String.fromCharCode(byte);
  }
  return text;
}

/**
 * Build the 3-byte credit ACK written to DATA immediately after receiving a DATA fragment.
 */
export function buildFragmentAck(fragmentLength: number): Uint8Array {
  if (!Number.isInteger(fragmentLength) || fragmentLength < 1 || fragmentLength > 255) {
    throw new RangeError(`Invalid BlueDriver fragment length: ${fragmentLength}. Expected integer in 1..255.`);
  }
  return new Uint8Array([0x01, fragmentLength & 0xff, 0x00]);
}

/**
 * Strip ELM327 prompt (`>`), normalize line endings to single spaces, and trim whitespace.
 */
export function cleanResponse(raw: string): string {
  return raw
    .replace(/>/g, ' ')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Classify a decoded BlueDriver response string.
 */
export function classifyResponse(raw: string, complete: boolean): ResponseClassification {
  if (!complete) {
    return 'timeout';
  }
  const cleaned = cleanResponse(raw);
  const upper = cleaned.toUpperCase();
  if (upper.includes('NO DATA')) {
    return 'no_data';
  }
  if (
    !cleaned ||
    upper === '?' ||
    upper.includes('ERROR') ||
    upper.includes('UNABLE TO CONNECT') ||
    upper.includes('BUS INIT: ...ERROR') ||
    upper.includes('STOPPED') ||
    upper.includes('CAN ERROR')
  ) {
    return 'error';
  }
  return 'complete';
}

/**
 * Parse an `LMDP` response (e.g. `"6\rOK\r>"`) into structured protocol metadata.
 */
export function parseProtocolResponse(raw: string): ProtocolInfo {
  const cleaned = cleanResponse(raw);
  const tokens = cleaned.split(' ').filter(Boolean);
  const code = (tokens[0] ?? '0').toUpperCase();
  const name = OBD_PROTOCOLS[code] ?? `Unknown (${cleaned || 'empty'})`;
  return {
    code,
    name,
    rawResponse: cleaned,
  };
}

/**
 * Parse an `LMI` response (e.g. `"OSAPI v2.60\rOK\r>"`) to extract the firmware overlay version.
 */
export function parseOsapiVersion(raw: string): string | undefined {
  const cleaned = cleanResponse(raw);
  if (!cleaned || cleaned === '?' || cleaned.toUpperCase() === 'OK') {
    return undefined;
  }
  const withoutOk = cleaned.replace(/\bOK\b$/i, '').trim();
  return withoutOk || undefined;
}

/**
 * Convert bytes to an uppercase hex string.
 */
export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, '0').toUpperCase();
  }
  return out;
}
