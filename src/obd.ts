import type { DiagnosticTroubleCode, DtcType, PidReading } from './definitions';
import { lookupDtcInfo } from './dtc-catalog';
import { cleanResponse } from './protocol';

/**
 * Metadata and decoder definition for a standard SAE J1979 Mode 01 OBD-II PID.
 */
export interface ObdPidDefinition {
  /** 4-character uppercase hex Mode + PID identifier (e.g. `'010C'`). */
  pid: string;
  /** Human-readable parameter name. */
  name: string;
  /** Expected payload byte count returned by the ECU. */
  bytes: number;
  /** Engineering unit for decoded values. */
  unit: string;
  /** Decimal places for formatted display. */
  decimals: number;
  /** Pure formula converting raw ECU data bytes into the engineering value. */
  decode: (data: Uint8Array) => number;
}

const pct = (a: number): number => (a * 100) / 255;
const trimPct = (a: number): number => ((a - 128) * 100) / 128;
const tempC = (a: number): number => a - 40;
const u16 = (d: Uint8Array): number => (d[0] << 8) | d[1];
const u32 = (d: Uint8Array): number => d[0] * 16777216 + d[1] * 65536 + d[2] * 256 + d[3];

/**
 * Registry of common SAE J1979 Mode 01 OBD-II PIDs supported across OBD-II vehicles.
 */
export const OBD_PIDS: Readonly<Record<string, ObdPidDefinition>> = {
  '0104': {
    pid: '0104',
    name: 'Calculated Engine Load',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '0105': {
    pid: '0105',
    name: 'Engine Coolant Temperature',
    bytes: 1,
    unit: '°C',
    decimals: 0,
    decode: (d) => tempC(d[0]),
  },
  '0106': {
    pid: '0106',
    name: 'Short Term Fuel Trim — Bank 1',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => trimPct(d[0]),
  },
  '0107': {
    pid: '0107',
    name: 'Long Term Fuel Trim — Bank 1',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => trimPct(d[0]),
  },
  '0108': {
    pid: '0108',
    name: 'Short Term Fuel Trim — Bank 2',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => trimPct(d[0]),
  },
  '0109': {
    pid: '0109',
    name: 'Long Term Fuel Trim — Bank 2',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => trimPct(d[0]),
  },
  '010A': {
    pid: '010A',
    name: 'Fuel Pressure',
    bytes: 1,
    unit: 'kPa',
    decimals: 0,
    decode: (d) => d[0] * 3,
  },
  '010B': {
    pid: '010B',
    name: 'Intake Manifold Absolute Pressure',
    bytes: 1,
    unit: 'kPa',
    decimals: 0,
    decode: (d) => d[0],
  },
  '010C': {
    pid: '010C',
    name: 'Engine RPM',
    bytes: 2,
    unit: 'RPM',
    decimals: 0,
    decode: (d) => u16(d) / 4,
  },
  '010D': {
    pid: '010D',
    name: 'Vehicle Speed',
    bytes: 1,
    unit: 'km/h',
    decimals: 0,
    decode: (d) => d[0],
  },
  '010E': {
    pid: '010E',
    name: 'Timing Advance',
    bytes: 1,
    unit: '°',
    decimals: 1,
    decode: (d) => d[0] / 2 - 64,
  },
  '010F': {
    pid: '010F',
    name: 'Intake Air Temperature',
    bytes: 1,
    unit: '°C',
    decimals: 0,
    decode: (d) => tempC(d[0]),
  },
  '0110': {
    pid: '0110',
    name: 'Mass Air Flow Rate',
    bytes: 2,
    unit: 'g/s',
    decimals: 2,
    decode: (d) => u16(d) / 100,
  },
  '0111': {
    pid: '0111',
    name: 'Throttle Position',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '011C': {
    pid: '011C',
    name: 'OBD Conformance Standard',
    bytes: 1,
    unit: '',
    decimals: 0,
    decode: (d) => d[0],
  },
  '011F': {
    pid: '011F',
    name: 'Run Time Since Engine Start',
    bytes: 2,
    unit: 's',
    decimals: 0,
    decode: (d) => u16(d),
  },
  '0121': {
    pid: '0121',
    name: 'Distance Traveled with MIL On',
    bytes: 2,
    unit: 'km',
    decimals: 0,
    decode: (d) => u16(d),
  },
  '0122': {
    pid: '0122',
    name: 'Fuel Rail Pressure (Vacuum Relative)',
    bytes: 2,
    unit: 'kPa',
    decimals: 1,
    decode: (d) => u16(d) * 0.079,
  },
  '0123': {
    pid: '0123',
    name: 'Fuel Rail Gauge Pressure',
    bytes: 2,
    unit: 'kPa',
    decimals: 0,
    decode: (d) => u16(d) * 10,
  },
  '012C': {
    pid: '012C',
    name: 'Commanded EGR',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '012E': {
    pid: '012E',
    name: 'Commanded Evaporative Purge',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '012F': {
    pid: '012F',
    name: 'Fuel Tank Level Input',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '0130': {
    pid: '0130',
    name: 'Warm-Ups Since Codes Cleared',
    bytes: 1,
    unit: '',
    decimals: 0,
    decode: (d) => d[0],
  },
  '0131': {
    pid: '0131',
    name: 'Distance Traveled Since Codes Cleared',
    bytes: 2,
    unit: 'km',
    decimals: 0,
    decode: (d) => u16(d),
  },
  '0133': {
    pid: '0133',
    name: 'Absolute Barometric Pressure',
    bytes: 1,
    unit: 'kPa',
    decimals: 0,
    decode: (d) => d[0],
  },
  '013C': {
    pid: '013C',
    name: 'Catalyst Temperature — Bank 1, Sensor 1',
    bytes: 2,
    unit: '°C',
    decimals: 1,
    decode: (d) => u16(d) / 10 - 40,
  },
  '0142': {
    pid: '0142',
    name: 'Control Module Voltage',
    bytes: 2,
    unit: 'V',
    decimals: 2,
    decode: (d) => u16(d) / 1000,
  },
  '0143': {
    pid: '0143',
    name: 'Absolute Load Value',
    bytes: 2,
    unit: '%',
    decimals: 1,
    decode: (d) => (u16(d) * 100) / 255,
  },
  '0144': {
    pid: '0144',
    name: 'Commanded Air-Fuel Equivalence Ratio',
    bytes: 2,
    unit: 'λ',
    decimals: 3,
    decode: (d) => (u16(d) * 2) / 65536,
  },
  '0145': {
    pid: '0145',
    name: 'Relative Throttle Position',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '0146': {
    pid: '0146',
    name: 'Ambient Air Temperature',
    bytes: 1,
    unit: '°C',
    decimals: 0,
    decode: (d) => tempC(d[0]),
  },
  '0147': {
    pid: '0147',
    name: 'Absolute Throttle Position B',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '0149': {
    pid: '0149',
    name: 'Accelerator Pedal Position D',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '014A': {
    pid: '014A',
    name: 'Accelerator Pedal Position E',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '014C': {
    pid: '014C',
    name: 'Commanded Throttle Actuator',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '014D': {
    pid: '014D',
    name: 'Time Run With MIL On',
    bytes: 2,
    unit: 'min',
    decimals: 0,
    decode: (d) => u16(d),
  },
  '014E': {
    pid: '014E',
    name: 'Time Since Trouble Codes Cleared',
    bytes: 2,
    unit: 'min',
    decimals: 0,
    decode: (d) => u16(d),
  },
  '0151': {
    pid: '0151',
    name: 'Fuel Type',
    bytes: 1,
    unit: '',
    decimals: 0,
    decode: (d) => d[0],
  },
  '0152': {
    pid: '0152',
    name: 'Ethanol Fuel Percentage',
    bytes: 1,
    unit: '%',
    decimals: 1,
    decode: (d) => pct(d[0]),
  },
  '015C': {
    pid: '015C',
    name: 'Engine Oil Temperature',
    bytes: 1,
    unit: '°C',
    decimals: 0,
    decode: (d) => tempC(d[0]),
  },
  '015E': {
    pid: '015E',
    name: 'Engine Fuel Rate',
    bytes: 2,
    unit: 'L/h',
    decimals: 2,
    decode: (d) => u16(d) / 20,
  },
  '0161': {
    pid: '0161',
    name: 'Driver Demand Engine Torque',
    bytes: 1,
    unit: '%',
    decimals: 0,
    decode: (d) => d[0] - 125,
  },
  '0162': {
    pid: '0162',
    name: 'Actual Engine Torque',
    bytes: 1,
    unit: '%',
    decimals: 0,
    decode: (d) => d[0] - 125,
  },
  '01A6': {
    pid: '01A6',
    name: 'ECU Odometer',
    bytes: 4,
    unit: 'km',
    decimals: 1,
    decode: (d) => u32(d) / 10,
  },
};

const NEGATIVE_KEYWORDS = ['NO DATA', 'UNABLE', 'ERROR', 'STOPPED', 'SEARCHING', 'CAN ERROR'];

/**
 * Normalize and validate a hex OBD-II PID string (e.g. `'010c'` -> `'010C'`).
 */
export function normalizePid(pid: string): string {
  const normalized = pid.replace(/\s+/g, '').toUpperCase();
  if (!/^[0-9A-F]{4,6}$/.test(normalized) || normalized.length % 2 !== 0) {
    throw new Error(`Invalid OBD-II PID "${pid}". Expected 4-character hex string such as "010C".`);
  }
  return normalized;
}

/**
 * Convert an even-length hex string into a `Uint8Array`.
 */
export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const evenLen = clean.length - (clean.length % 2);
  const out = new Uint8Array(evenLen / 2);
  for (let i = 0; i < evenLen; i += 2) {
    out[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return out;
}

/**
 * Extract pure hex payload bytes from a single-PID BlueDriver or standard ELM327 response.
 * BlueDriver omits the echoed mode/PID prefix (`"0F 80 \r>"`), while standard ELM327 replies
 * include it (`"41 0C 0F 80 \r>"`); both formats are handled.
 */
export function extractSinglePidHex(pid: string, raw: string): string {
  const cleaned = cleanResponse(raw);
  const upper = cleaned.toUpperCase();
  if (!upper || upper === '?' || NEGATIVE_KEYWORDS.some((kw) => upper.includes(kw))) {
    return '';
  }

  // Remove ISO-TP frame markers ("0:", "1:") and keep hex digits only.
  const tokens = upper.split(' ').filter((tok) => tok.length > 0 && !tok.endsWith(':'));
  let hex = tokens.join('').replace(/[^0-9A-F]/g, '');

  const normalized = normalizePid(pid);
  if ((normalized.length === 4 || normalized.length === 6) && hex.length >= normalized.length) {
    const mode = parseInt(normalized.slice(0, 2), 16);
    const expectedEcho = `${(mode | 0x40).toString(16).padStart(2, '0').toUpperCase()}${normalized.slice(2)}`;
    if (hex.startsWith(expectedEcho)) {
      hex = hex.slice(normalized.length);
    }
  }

  if (hex.length % 2 === 1) {
    hex = hex.slice(0, -1);
  }
  return hex;
}

/**
 * Decode a single PID's hex payload bytes into a structured `PidReading`.
 */
export function decodePidReading(
  pid: string,
  hexPayload: string,
  timestamp = Date.now(),
  roundTripMs?: number,
): PidReading {
  const normalized = normalizePid(pid);
  const lookupKey = normalized.length === 6 && normalized.startsWith('02') ? `01${normalized.slice(2, 4)}` : normalized;
  const def = OBD_PIDS[lookupKey];
  const name = def?.name ?? `OBD-II PID ${normalized}`;
  const cleanHex = hexPayload.replace(/[^0-9a-fA-F]/g, '').toUpperCase();

  if (!cleanHex) {
    return {
      pid: normalized,
      name,
      rawHex: '',
      unit: def?.unit,
      formatted: '—',
      valid: false,
      roundTripMs,
      timestamp,
    };
  }

  const bytes = hexToBytes(cleanHex);
  if (def && bytes.length >= def.bytes) {
    const value = def.decode(bytes);
    const rounded = Number(value.toFixed(def.decimals));
    const unitSuffix = def.unit ? ` ${def.unit}` : '';
    return {
      pid: normalized,
      name,
      rawHex: cleanHex,
      value: rounded,
      unit: def.unit,
      formatted: `${value.toFixed(def.decimals)}${unitSuffix}`,
      valid: true,
      roundTripMs,
      timestamp,
    };
  }

  return {
    pid: normalized,
    name,
    rawHex: cleanHex,
    unit: def?.unit,
    formatted: cleanHex,
    valid: true,
    roundTripMs,
    timestamp,
  };
}

/**
 * Build a combined Mode 01 multi-PID request string (up to 6 PIDs per OBD-II frame on CAN),
 * e.g. `['010C', '010D', '0105']` -> `'010C0D05'`.
 */
export function buildCombinedMode01Command(pids: string[]): string | null {
  if (pids.length < 2 || pids.length > 6) {
    return null;
  }
  const normalized = pids.map(normalizePid);
  if (!normalized.every((p) => p.length === 4 && p.startsWith('01') && OBD_PIDS[p] !== undefined)) {
    return null;
  }
  return `01${normalized.map((p) => p.slice(2)).join('')}`;
}

/**
 * Parse a combined Mode 01 multi-PID response into per-PID hex payloads.
 * Handles optional leading `0x41` mode byte, ISO-TP length headers (`00A`), and frame indices (`0:`, `1:`).
 */
export function parseCombinedMode01Response(pids: string[], raw: string): Record<string, string> {
  const cleaned = cleanResponse(raw);
  const upper = cleaned.toUpperCase();
  if (!upper || upper === '?' || NEGATIVE_KEYWORDS.some((kw) => upper.includes(kw))) {
    return {};
  }

  // Filter out ISO-TP frame indices ("0:", "1:") and standalone 3-hex-digit CAN length headers ("00C", "014").
  const tokens = upper.split(' ').filter((tok) => {
    if (!tok || tok.endsWith(':')) {
      return false;
    }
    if (/^[0-9A-F]{3}$/.test(tok)) {
      return false;
    }
    return true;
  });

  const hex = tokens.join('').replace(/[^0-9A-F]/g, '');
  const data = hexToBytes(hex);
  if (data.length === 0) {
    return {};
  }

  let pos = data[0] === 0x41 ? 1 : 0;
  const out: Record<string, string> = {};

  for (const rawPid of pids) {
    const pid = normalizePid(rawPid);
    const def = OBD_PIDS[pid];
    if (!def) {
      break;
    }
    const expectedPidByte = parseInt(pid.slice(2), 16);
    if (pos >= data.length || data[pos] !== expectedPidByte) {
      break;
    }
    if (pos + 1 + def.bytes > data.length) {
      break;
    }
    let sliceHex = '';
    for (let i = 0; i < def.bytes; i++) {
      sliceHex += data[pos + 1 + i].toString(16).padStart(2, '0').toUpperCase();
    }
    out[pid] = sliceHex;
    pos += 1 + def.bytes;
  }

  return out;
}

/**
 * Decode a 4-byte OBD-II supported-PIDs bitmap response (e.g. from `0100`, `0120`, `0140`).
 */
export function parseSupportedPidBitmap(
  basePid: string,
  hexPayload: string,
): {
  supportedPids: string[];
  hasNextBank: boolean;
} {
  const normalized = normalizePid(basePid);
  const modePrefix = normalized.slice(0, 2);
  const baseOffset = parseInt(normalized.slice(2), 16);
  const bytes = hexToBytes(hexPayload);
  if (bytes.length < 4) {
    return { supportedPids: [], hasNextBank: false };
  }

  const supportedPids: string[] = [];
  for (let bitIndex = 0; bitIndex < 32; bitIndex++) {
    const byteIndex = Math.floor(bitIndex / 8);
    const bitMask = 1 << (7 - (bitIndex % 8));
    if ((bytes[byteIndex] & bitMask) !== 0) {
      const pidNum = baseOffset + bitIndex + 1;
      supportedPids.push(`${modePrefix}${pidNum.toString(16).padStart(2, '0').toUpperCase()}`);
    }
  }

  const nextBankPid = `${modePrefix}${(baseOffset + 0x20).toString(16).padStart(2, '0').toUpperCase()}`;
  const hasNextBank = supportedPids.includes(nextBankPid);
  return { supportedPids, hasNextBank };
}

const DTC_PREFIX_BY_CODE = ['P', 'C', 'B', 'U'] as const;
const DTC_SYSTEM_BY_CODE = ['powertrain', 'chassis', 'body', 'network'] as const;

const DTC_RESPONSE_MODE: Readonly<Record<DtcType, number>> = {
  stored: 0x43,
  pending: 0x47,
  permanent: 0x4a,
};

/**
 * Map a DTC category to its OBD-II request mode (`'03'`, `'07'`, `'0A'`).
 */
export const DTC_REQUEST_MODE: Readonly<Record<DtcType, string>> = {
  stored: '03',
  pending: '07',
  permanent: '0A',
};

/**
 * Decode a 2-byte SAE J2012 DTC pair (`[b1, b2]`) into a 5-character fault code (e.g. `P0300`).
 * Returns `null` for `00 00` padding pairs.
 */
export function decodeDtcPair(b1: number, b2: number, type: DtcType): DiagnosticTroubleCode | null {
  if (b1 === 0x00 && b2 === 0x00) {
    return null;
  }
  const sysIndex = (b1 >> 6) & 0x03;
  const secondDigit = (b1 >> 4) & 0x03;
  const thirdDigit = (b1 & 0x0f).toString(16).toUpperCase();
  const fourthDigit = ((b2 >> 4) & 0x0f).toString(16).toUpperCase();
  const fifthDigit = (b2 & 0x0f).toString(16).toUpperCase();

  const code = `${DTC_PREFIX_BY_CODE[sysIndex]}${secondDigit}${thirdDigit}${fourthDigit}${fifthDigit}`;
  const rawHex = `${b1.toString(16).padStart(2, '0').toUpperCase()}${b2.toString(16).padStart(2, '0').toUpperCase()}`;
  const catalog = lookupDtcInfo(code);

  return {
    code,
    type,
    system: DTC_SYSTEM_BY_CODE[sysIndex],
    rawHex,
    description: catalog.description,
    severity: catalog.severity,
    category: catalog.category,
  };
}

/**
 * Decode OBD-II Mode 03 (stored), 07 (pending), or 0A (permanent) DTC responses.
 * Handles both BlueDriver stripped-mode responses and standard CAN/non-CAN ELM327 frames.
 */
export function decodeDtcResponse(raw: string, type: DtcType): DiagnosticTroubleCode[] {
  const cleaned = cleanResponse(raw);
  const upper = cleaned.toUpperCase();
  if (!upper || upper === '?' || NEGATIVE_KEYWORDS.some((kw) => upper.includes(kw))) {
    return [];
  }

  const tokens = upper.split(' ').filter((tok) => {
    if (!tok || tok.endsWith(':')) {
      return false;
    }
    if (/^[0-9A-F]{3}$/.test(tok)) {
      return false;
    }
    return true;
  });

  const bytes = hexToBytes(tokens.join('').replace(/[^0-9A-F]/g, ''));
  if (bytes.length < 2) {
    return [];
  }

  const expectedModeByte = DTC_RESPONSE_MODE[type];
  let start = 0;

  if (bytes[0] === expectedModeByte) {
    start = 1;
    // CAN (ISO 15765-4) responses include a 1-byte DTC count right after 0x43/0x47/0x4A.
    if ((bytes.length - start) % 2 === 1) {
      start += 1;
    }
  } else if (bytes.length % 2 === 1) {
    // BlueDriver stripped the mode byte, leaving [count, dtc1_hi, dtc1_lo, ...].
    start = 1;
  }

  const seen = new Set<string>();
  const dtcs: DiagnosticTroubleCode[] = [];

  for (let i = start; i + 1 < bytes.length; i += 2) {
    const dtc = decodeDtcPair(bytes[i], bytes[i + 1], type);
    if (dtc && !seen.has(dtc.code)) {
      seen.add(dtc.code);
      dtcs.push(dtc);
    }
  }

  return dtcs;
}

/**
 * Decode an OBD-II Mode `0902` VIN response (single or ISO-TP multi-frame).
 * Returns the 17-character VIN string if valid, or `undefined` when unavailable.
 */
export function decodeVinResponse(raw: string): string | undefined {
  const cleaned = cleanResponse(raw);
  const upper = cleaned.toUpperCase();
  if (!upper || upper === '?' || NEGATIVE_KEYWORDS.some((kw) => upper.includes(kw))) {
    return undefined;
  }

  const tokens = upper.split(' ').filter((tok) => {
    if (!tok || tok.endsWith(':')) {
      return false;
    }
    if (/^[0-9A-F]{3}$/.test(tok)) {
      return false;
    }
    return true;
  });

  const bytes = hexToBytes(tokens.join('').replace(/[^0-9A-F]/g, ''));
  if (bytes.length === 0) {
    return undefined;
  }

  let start = 0;
  // Standard CAN/ELM prefix: 49 02 01 <17 ASCII bytes>
  if (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x02) {
    start = bytes[2] <= 0x05 ? 3 : 2;
  } else if (bytes[0] === 0x01 && bytes.length >= 18) {
    // BlueDriver stripped 49 02, leaving message count 01 + 17 VIN bytes.
    start = 1;
  }

  let ascii = '';
  for (let i = start; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 0x30 && b <= 0x5a) {
      ascii += String.fromCharCode(b);
    }
  }

  // Standard ISO 3779 VINs are 17 characters from [A-HJ-NPR-Z0-9].
  const match = /[A-HJ-NPR-Z0-9]{17}/.exec(ascii);
  return match ? match[0] : undefined;
}
