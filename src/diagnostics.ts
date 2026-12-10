import type {
  BatteryCheckResult,
  BatteryHealthStatus,
  DiagnosticTroubleCode,
  EngineFuelSystemType,
  OnBoardMonitorTest,
  ReadinessMonitor,
  ReadinessStatus,
  VinDetails,
} from './definitions';
import { lookupDtcInfo } from './dtc-catalog';
import { decodeDtcPair, hexToBytes } from './obd';
import { cleanResponse } from './protocol';

const NEGATIVE_KEYWORDS = ['NO DATA', 'UNABLE', 'ERROR', 'STOPPED', 'SEARCHING', 'CAN ERROR'];

/**
 * Human-readable SAE J1979 fuel type descriptions for PID `0151`.
 */
export const FUEL_TYPES: Readonly<Record<number, string>> = {
  0: 'Not available',
  1: 'Gasoline',
  2: 'Methanol',
  3: 'Ethanol',
  4: 'Diesel',
  5: 'LPG',
  6: 'CNG',
  7: 'Propane',
  8: 'Electric',
  9: 'Bifuel running Gasoline',
  10: 'Bifuel running Methanol',
  11: 'Bifuel running Ethanol',
  12: 'Bifuel running LPG',
  13: 'Bifuel running CNG',
  14: 'Bifuel running Propane',
  15: 'Bifuel running Electricity',
  16: 'Bifuel running Electric and Combustion',
  17: 'Hybrid Gasoline',
  18: 'Hybrid Ethanol',
  19: 'Hybrid Diesel',
  20: 'Hybrid Electric',
  21: 'Hybrid Running Electric and Combustion',
  22: 'Hybrid Regenerative',
  23: 'Bifuel running Diesel',
};

/**
 * Human-readable SAE J1979 OBD conformance standard names for PID `011C`.
 */
export const OBD_STANDARDS: Readonly<Record<number, string>> = {
  1: 'OBD-II (CARB)',
  2: 'OBD (EPA)',
  3: 'OBD and OBD-II',
  4: 'OBD-I',
  5: 'Not OBD compliant',
  6: 'EOBD (Europe)',
  7: 'EOBD and OBD-II',
  8: 'EOBD and OBD',
  9: 'EOBD, OBD and OBD-II',
  10: 'JOBD (Japan)',
  11: 'JOBD and OBD-II',
  12: 'JOBD and EOBD',
  13: 'JOBD, EOBD, and OBD-II',
  17: 'Engine Manufacturer Diagnostics (EMD)',
  20: 'Heavy Duty OBD-C (HD OBD-C)',
  21: 'Heavy Duty OBD (HD OBD)',
  22: 'WWH OBD',
  28: 'OBDBr-1 (Brazil)',
  29: 'OBDBr-2 (Brazil)',
  30: 'KOBD (Korea)',
  31: 'IOBD I (India)',
  32: 'IOBD II (India)',
  33: 'Heavy Duty EOBD (HD EOBD-VI)',
};

/**
 * Decode PID `0151` fuel type code to a human-readable string.
 */
export function decodeFuelTypeName(code: number): string {
  return FUEL_TYPES[code] ?? `Fuel type #${code}`;
}

/**
 * Decode PID `011C` OBD standard code to a human-readable string.
 */
export function decodeObdStandardName(code: number): string {
  return OBD_STANDARDS[code] ?? `OBD standard #${code}`;
}

interface MonitorBitSpec {
  id: string;
  name: string;
  bit: number;
}

const CONTINUOUS_MONITORS: readonly MonitorBitSpec[] = [
  { id: 'misfire', name: 'Misfire', bit: 0 },
  { id: 'fuel_system', name: 'Fuel System', bit: 1 },
  { id: 'components', name: 'Comprehensive Components', bit: 2 },
];

const SPARK_MONITORS: readonly MonitorBitSpec[] = [
  { id: 'catalyst', name: 'Catalyst', bit: 0 },
  { id: 'heated_catalyst', name: 'Heated Catalyst', bit: 1 },
  { id: 'evap', name: 'Evaporative System (EVAP)', bit: 2 },
  { id: 'secondary_air', name: 'Secondary Air System', bit: 3 },
  { id: 'o2_sensor', name: 'Oxygen Sensor', bit: 5 },
  { id: 'o2_heater', name: 'Oxygen Sensor Heater', bit: 6 },
  { id: 'egr_vvt', name: 'EGR / VVT System', bit: 7 },
];

const DIESEL_MONITORS: readonly MonitorBitSpec[] = [
  { id: 'nmhc_catalyst', name: 'NMHC Catalyst', bit: 0 },
  { id: 'nox_scr', name: 'NOx / SCR Aftertreatment', bit: 1 },
  { id: 'boost_pressure', name: 'Boost Pressure System', bit: 3 },
  { id: 'exhaust_gas_sensor', name: 'Exhaust Gas Sensor', bit: 5 },
  { id: 'pm_filter', name: 'PM Filter (DPF)', bit: 6 },
  { id: 'egr_vvt', name: 'EGR / VVT System', bit: 7 },
];

/**
 * Decode a 4-byte Mode `0101` (or `0141`) readiness status payload.
 */
export function decodeReadinessBitmap(hexPayload: string): {
  milOn: boolean;
  dtcCount: number;
  engineType: EngineFuelSystemType;
  monitors: ReadinessMonitor[];
} {
  const bytes = hexToBytes(hexPayload);
  if (bytes.length < 4) {
    return {
      milOn: false,
      dtcCount: 0,
      engineType: 'spark',
      monitors: [],
    };
  }

  const a = bytes[0];
  const b = bytes[1];
  const c = bytes[2];
  const d = bytes[3];

  const milOn = (a & 0x80) !== 0;
  const dtcCount = a & 0x7f;
  const engineType: EngineFuelSystemType = (b & 0x08) !== 0 ? 'diesel' : 'spark';

  const monitors: ReadinessMonitor[] = [];

  for (const spec of CONTINUOUS_MONITORS) {
    const supported = (b & (1 << spec.bit)) !== 0;
    const incomplete = (b & (1 << (spec.bit + 4))) !== 0;
    monitors.push({
      id: spec.id,
      name: spec.name,
      continuous: true,
      supported,
      ready: supported ? !incomplete : true,
    });
  }

  const nonContinuous = engineType === 'diesel' ? DIESEL_MONITORS : SPARK_MONITORS;
  for (const spec of nonContinuous) {
    const supported = (c & (1 << spec.bit)) !== 0;
    const incomplete = (d & (1 << spec.bit)) !== 0;
    monitors.push({
      id: spec.id,
      name: spec.name,
      continuous: false,
      supported,
      ready: supported ? !incomplete : true,
    });
  }

  return { milOn, dtcCount, engineType, monitors };
}

/**
 * Build a complete `ReadinessStatus` verdict including smog readiness and cleared-code suspicion.
 */
export function buildReadinessStatus(params: {
  mode0101Hex: string;
  mode0141Hex?: string;
  distanceWithMilKm?: number;
  warmUpsSinceCleared?: number;
  distanceSinceClearedKm?: number;
  timeWithMilMinutes?: number;
  timeSinceClearedMinutes?: number;
}): ReadinessStatus {
  const decoded = decodeReadinessBitmap(params.mode0101Hex);
  const driveCycle = params.mode0141Hex ? decodeReadinessBitmap(params.mode0141Hex).monitors : undefined;
  const incompleteMonitors = decoded.monitors.filter((m) => m.supported && !m.ready).map((m) => m.name);

  // Standard US smog check fails if MIL is illuminated or more than 1 non-continuous monitor is incomplete
  // (we report strict smogReady = !milOn && incompleteMonitors.length === 0).
  const smogReady = !decoded.milOn && decoded.monitors.length > 0 && incompleteMonitors.length === 0;

  const recentlyClearedSuspected =
    incompleteMonitors.length > 0 &&
    ((params.warmUpsSinceCleared !== undefined && params.warmUpsSinceCleared <= 3) ||
      (params.distanceSinceClearedKm !== undefined && params.distanceSinceClearedKm < 50));

  return {
    milOn: decoded.milOn,
    dtcCount: decoded.dtcCount,
    engineType: decoded.engineType,
    smogReady,
    incompleteMonitors,
    monitors: decoded.monitors,
    driveCycleMonitors: driveCycle,
    distanceWithMilKm: params.distanceWithMilKm,
    warmUpsSinceCleared: params.warmUpsSinceCleared,
    distanceSinceClearedKm: params.distanceSinceClearedKm,
    timeWithMilMinutes: params.timeWithMilMinutes,
    timeSinceClearedMinutes: params.timeSinceClearedMinutes,
    recentlyClearedSuspected,
  };
}

/**
 * Decode Mode `020200` freeze-frame triggering DTC response.
 */
export function decodeFreezeFrameDtc(raw: string): DiagnosticTroubleCode | undefined {
  const cleaned = cleanResponse(raw);
  const upper = cleaned.toUpperCase();
  if (!upper || upper === '?' || NEGATIVE_KEYWORDS.some((kw) => upper.includes(kw))) {
    return undefined;
  }

  const tokens = upper.split(' ').filter((tok) => tok.length > 0 && !tok.endsWith(':'));
  let hex = tokens.join('').replace(/[^0-9A-F]/g, '');

  // Strip optional standard ELM327 echo: 42 02 00 <b1> <b2>
  if (hex.startsWith('420200')) {
    hex = hex.slice(6);
  } else if (hex.startsWith('4202')) {
    hex = hex.slice(4);
  }

  const bytes = hexToBytes(hex);
  if (bytes.length < 2) {
    return undefined;
  }
  const dtc = decodeDtcPair(bytes[0], bytes[1], 'stored');
  if (!dtc) {
    return undefined;
  }
  const info = lookupDtcInfo(dtc.code);
  return {
    ...dtc,
    description: info.description,
    severity: info.severity,
    category: info.category,
  };
}

const VIN_YEAR_CHARS = 'ABCDEFGHJKLMNPRSTVWXY123456789';
const VIN_TRANSLITERATION: Readonly<Record<string, number>> = {
  A: 1,
  B: 2,
  C: 3,
  D: 4,
  E: 5,
  F: 6,
  G: 7,
  H: 8,
  J: 1,
  K: 2,
  L: 3,
  M: 4,
  N: 5,
  P: 7,
  R: 9,
  S: 2,
  T: 3,
  U: 4,
  V: 5,
  W: 6,
  X: 7,
  Y: 8,
  Z: 9,
};
const VIN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

function vinRegion(firstChar: string): string {
  if ('145'.includes(firstChar)) return 'United States';
  if (firstChar === '2') return 'Canada';
  if (firstChar === '3') return 'Mexico';
  if (firstChar === 'J') return 'Japan';
  if (firstChar === 'K') return 'South Korea';
  if (firstChar === 'L') return 'China';
  if (firstChar === 'S') return 'United Kingdom';
  if (firstChar === 'W') return 'Germany';
  if (firstChar === 'V') return 'France / Spain';
  if (firstChar === 'Z') return 'Italy';
  if (firstChar === 'Y') return 'Sweden / Northern Europe';
  if (firstChar === '6') return 'Australia';
  if (firstChar === '9') return 'South America';
  return 'Other';
}

/**
 * Decode ISO 3779 VIN metadata (WMI, region, model year, and North American check digit validation).
 */
export function decodeVinDetails(vin: string): VinDetails {
  const clean = vin.trim().toUpperCase();
  const wmi = clean.slice(0, 3);
  const yearIdx = VIN_YEAR_CHARS.indexOf(clean[9] ?? '');
  let modelYear: number | undefined;
  if (yearIdx >= 0) {
    // Per 49 CFR 565: if position 7 (index 6) is alphabetic, model year is 2010-2039; if numeric, 1980-2009.
    const pos7IsAlpha = /[A-Z]/.test(clean[6] ?? '');
    modelYear = (pos7IsAlpha ? 2010 : 1980) + yearIdx;
  }

  let sum = 0;
  let validChars = clean.length === 17;
  for (let i = 0; i < 17 && validChars; i++) {
    const ch = clean[i];
    const digit = /[0-9]/.test(ch) ? parseInt(ch, 10) : VIN_TRANSLITERATION[ch];
    if (digit === undefined) {
      validChars = false;
      break;
    }
    sum += digit * VIN_WEIGHTS[i];
  }
  const remainder = sum % 11;
  const expectedCheck = remainder === 10 ? 'X' : String(remainder);
  const checkDigitValid = validChars && clean[8] === expectedCheck;

  return {
    vin: clean,
    wmi,
    region: vinRegion(clean[0] ?? ''),
    modelYear,
    checkDigitValid,
  };
}

function stripIsoTpHex(raw: string): Uint8Array {
  const cleaned = cleanResponse(raw);
  const upper = cleaned.toUpperCase();
  if (!upper || upper === '?' || NEGATIVE_KEYWORDS.some((kw) => upper.includes(kw))) {
    return new Uint8Array(0);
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
  return hexToBytes(tokens.join('').replace(/[^0-9A-F]/g, ''));
}

/**
 * Decode Mode `0904` (Calibration IDs — 16-byte ASCII blocks) or `090A` (ECU Name — 20-byte ASCII blocks).
 */
export function decodeMode09AsciiBlocks(raw: string, pidByte: number, blockLength: number): string[] {
  const bytes = stripIsoTpHex(raw);
  if (bytes.length === 0) {
    return [];
  }

  let start = 0;
  if (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === pidByte) {
    start = bytes[2] <= 0x10 ? 3 : 2;
  } else if (bytes.length >= blockLength + 1 && bytes[0] <= 0x10) {
    start = 1;
  }

  const out: string[] = [];
  for (let offset = start; offset < bytes.length; offset += blockLength) {
    const slice = bytes.slice(offset, Math.min(bytes.length, offset + blockLength));
    let text = '';
    for (const b of slice) {
      if (b >= 0x20 && b <= 0x7e) {
        text += String.fromCharCode(b);
      }
    }
    const trimmed = text.trim();
    if (trimmed) {
      out.push(trimmed);
    }
  }
  return out;
}

/**
 * Decode Mode `0906` Calibration Verification Numbers (4-byte hex checksums).
 */
export function decodeMode09Cvns(raw: string): string[] {
  const bytes = stripIsoTpHex(raw);
  if (bytes.length < 4) {
    return [];
  }

  let start = 0;
  if (bytes.length >= 6 && bytes[0] === 0x49 && bytes[1] === 0x06) {
    start = 3;
  } else if (bytes.length % 4 === 1 && bytes[0] <= 0x10) {
    start = 1;
  }

  const cvns: string[] = [];
  for (let i = start; i + 4 <= bytes.length; i += 4) {
    let hex = '';
    for (let j = 0; j < 4; j++) {
      hex += bytes[i + j].toString(16).padStart(2, '0').toUpperCase();
    }
    if (hex !== '00000000') {
      cvns.push(hex);
    }
  }
  return cvns;
}

/**
 * Human-readable SAE J1979 Mode 06 Monitor ID (MID) names.
 */
export const MODE06_MID_NAMES: Readonly<Record<number, string>> = {
  0x01: 'O2 Sensor Monitor — Bank 1, Sensor 1',
  0x02: 'O2 Sensor Monitor — Bank 1, Sensor 2',
  0x03: 'O2 Sensor Monitor — Bank 1, Sensor 3',
  0x05: 'O2 Sensor Monitor — Bank 2, Sensor 1',
  0x06: 'O2 Sensor Monitor — Bank 2, Sensor 2',
  0x21: 'Catalyst Monitor — Bank 1',
  0x22: 'Catalyst Monitor — Bank 2',
  0x31: 'EGR Monitor — Bank 1',
  0x32: 'EGR Monitor — Bank 2',
  0x35: 'VVT Monitor — Bank 1',
  0x36: 'VVT Monitor — Bank 2',
  0x3a: 'EVAP Monitor (Cap Off / 0.150")',
  0x3b: 'EVAP Monitor (0.090")',
  0x3c: 'EVAP Monitor (0.040")',
  0x3d: 'EVAP Monitor (0.020")',
  0x3e: 'Purge Flow Monitor',
  0x41: 'O2 Sensor Heater Monitor — Bank 1, Sensor 1',
  0x42: 'O2 Sensor Heater Monitor — Bank 1, Sensor 2',
  0x45: 'O2 Sensor Heater Monitor — Bank 2, Sensor 1',
  0x46: 'O2 Sensor Heater Monitor — Bank 2, Sensor 2',
  0x71: 'Secondary Air Monitor 1',
  0x81: 'Fuel System Monitor — Bank 1',
  0x82: 'Fuel System Monitor — Bank 2',
  0x90: 'NOx / SCR Catalyst Monitor — Bank 1',
  0x98: 'NOx Adsorber Monitor — Bank 1',
  0xa1: 'Misfire Monitor General Data',
  0xa2: 'Misfire Cylinder 1 Data',
  0xa3: 'Misfire Cylinder 2 Data',
  0xa4: 'Misfire Cylinder 3 Data',
  0xa5: 'Misfire Cylinder 4 Data',
  0xa6: 'Misfire Cylinder 5 Data',
  0xa7: 'Misfire Cylinder 6 Data',
  0xa8: 'Misfire Cylinder 7 Data',
  0xa9: 'Misfire Cylinder 8 Data',
  0xaa: 'Misfire Cylinder 9 Data',
  0xab: 'Misfire Cylinder 10 Data',
  0xac: 'Misfire Cylinder 11 Data',
  0xad: 'Misfire Cylinder 12 Data',
  0xb2: 'PM Filter Monitor — Bank 1',
};

interface UasScaling {
  unit: string;
  scale: number;
  offset?: number;
  signed: boolean;
}

const UAS_SCALING: Readonly<Record<number, UasScaling>> = {
  0x01: { unit: 'count', scale: 1, signed: false },
  0x02: { unit: 'count', scale: 0.1, signed: false },
  0x03: { unit: 'count', scale: 0.01, signed: false },
  0x04: { unit: 'count', scale: 0.001, signed: false },
  0x05: { unit: 'count', scale: 0.0000305, signed: false },
  0x06: { unit: 'count', scale: 0.000305, signed: false },
  0x07: { unit: 'RPM', scale: 0.25, signed: false },
  0x08: { unit: 'km/h', scale: 0.01, signed: false },
  0x09: { unit: 'km/h', scale: 1, signed: false },
  0x0a: { unit: 'mV', scale: 0.122, signed: false },
  0x0b: { unit: 'V', scale: 0.001, signed: false },
  0x0c: { unit: 'V', scale: 0.01, signed: false },
  0x0d: { unit: 'mA', scale: 0.00390625, signed: false },
  0x0e: { unit: 'A', scale: 0.001, signed: false },
  0x10: { unit: 'ms', scale: 1, signed: false },
  0x11: { unit: 'ms', scale: 100, signed: false },
  0x12: { unit: 's', scale: 1, signed: false },
  0x14: { unit: 'Ω', scale: 1, signed: false },
  0x16: { unit: '°C', scale: 0.1, offset: -40, signed: false },
  0x1e: { unit: 'mV/s', scale: 0.122, signed: false },
  0x20: { unit: 'ratio', scale: 0.00390625, signed: false },
  0x24: { unit: 'counts', scale: 1, signed: false },
  0x25: { unit: 'km', scale: 1, signed: false },
  0x27: { unit: 'g/s', scale: 0.01, signed: false },
  0x29: { unit: 'Pa', scale: 0.25, signed: false },
  0x2a: { unit: 'kPa', scale: 0.001, signed: false },
  0x2f: { unit: '%', scale: 0.01, signed: false },
  0x81: { unit: 'count', scale: 1, signed: true },
  0x82: { unit: 'count', scale: 0.1, signed: true },
  0x83: { unit: 'count', scale: 0.01, signed: true },
  0x84: { unit: 'count', scale: 0.001, signed: true },
  0x8a: { unit: 'mV', scale: 0.122, signed: true },
  0x8b: { unit: 'V', scale: 0.001, signed: true },
  0x8c: { unit: 'V', scale: 0.01, signed: true },
  0x90: { unit: 'ms', scale: 1, signed: true },
  0x96: { unit: '°C', scale: 0.1, signed: true },
  0x9c: { unit: '°', scale: 0.01, signed: true },
  0xa9: { unit: 'Pa', scale: 0.25, signed: true },
  0xb0: { unit: '%', scale: 0.01, signed: true },
};

function decodeU16OrS16(hi: number, lo: number, signed: boolean): number {
  const raw = (hi << 8) | lo;
  if (signed && raw >= 0x8000) {
    return raw - 0x10000;
  }
  return raw;
}

/**
 * Decode CAN Mode `06` on-board monitor test records (9-byte SAE J1979 CAN format).
 */
export function decodeMode06Response(expectedMid: number, raw: string): OnBoardMonitorTest[] {
  const bytes = stripIsoTpHex(raw);
  if (bytes.length < 9) {
    return [];
  }

  let start = 0;
  if (bytes[0] === 0x46) {
    start = 1;
  }

  const tests: OnBoardMonitorTest[] = [];
  for (let i = start; i + 9 <= bytes.length; i += 9) {
    const mid = bytes[i];
    if (expectedMid !== 0 && mid !== expectedMid) {
      // Handle occasional extra 0x46 mode byte repeated per CAN frame
      if (mid === 0x46 && i + 10 <= bytes.length) {
        i += 1;
        continue;
      }
      break;
    }
    const tid = bytes[i + 1];
    const uasId = bytes[i + 2];
    const spec = UAS_SCALING[uasId] ?? { unit: `raw(0x${uasId.toString(16).toUpperCase()})`, scale: 1, signed: false };
    const offset = spec.offset ?? 0;

    const rawVal = decodeU16OrS16(bytes[i + 3], bytes[i + 4], spec.signed);
    const rawMin = decodeU16OrS16(bytes[i + 5], bytes[i + 6], spec.signed);
    const rawMax = decodeU16OrS16(bytes[i + 7], bytes[i + 8], spec.signed);

    const value = Number((rawVal * spec.scale + offset).toFixed(4));
    const min = Number((rawMin * spec.scale + offset).toFixed(4));
    const max = Number((rawMax * spec.scale + offset).toFixed(4));
    const passed = value >= min && value <= max;

    const midHex = mid.toString(16).padStart(2, '0').toUpperCase();
    const tidHex = tid.toString(16).padStart(2, '0').toUpperCase();

    tests.push({
      mid: midHex,
      monitorName: MODE06_MID_NAMES[mid] ?? `Monitor 0x${midHex}`,
      tid: tidHex,
      uasId: uasId.toString(16).padStart(2, '0').toUpperCase(),
      value,
      min,
      max,
      unit: spec.unit,
      passed,
    });
  }

  return tests;
}

/**
 * Analyze ECU voltage samples (`0142`) and engine RPM (`010C`) to classify battery and alternator health.
 */
export function evaluateBatteryHealth(samples: number[], engineRunning: boolean): BatteryCheckResult {
  if (samples.length === 0) {
    return {
      samples: [],
      sampleCount: 0,
      minVoltage: 0,
      avgVoltage: 0,
      maxVoltage: 0,
      voltageRipple: 0,
      engineRunning,
      status: 'unknown',
      recommendation: 'ECU module voltage (PID 0142) was not reported by this vehicle.',
    };
  }

  let minVoltage = samples[0];
  let maxVoltage = samples[0];
  let sum = 0;
  for (const v of samples) {
    if (v < minVoltage) minVoltage = v;
    if (v > maxVoltage) maxVoltage = v;
    sum += v;
  }
  const avgVoltage = Number((sum / samples.length).toFixed(2));
  const voltageRipple = Number((maxVoltage - minVoltage).toFixed(2));
  minVoltage = Number(minVoltage.toFixed(2));
  maxVoltage = Number(maxVoltage.toFixed(2));

  let status: BatteryHealthStatus;
  let recommendation: string;

  if (engineRunning) {
    if (maxVoltage > 15.0) {
      status = 'overcharging';
      recommendation = `Alternator charging voltage is high (${maxVoltage} V > 15.0 V). Inspect voltage regulator and alternator.`;
    } else if (avgVoltage < 13.2) {
      status = 'alternator_issue';
      recommendation = `Charging voltage is below normal while engine is running (${avgVoltage} V). Test alternator and drive belt.`;
    } else {
      status = 'healthy';
      recommendation = `Charging system looks healthy (${avgVoltage} V average, ${voltageRipple} V ripple).`;
    }
  } else {
    if (minVoltage < 11.8) {
      status = 'weak_battery';
      recommendation = `Resting battery voltage is critically low (${minVoltage} V). Recharge or load-test battery.`;
    } else if (avgVoltage < 12.2) {
      status = 'low';
      recommendation = `Resting battery state of charge is low (${avgVoltage} V). Consider charging or testing battery health.`;
    } else if (maxVoltage > 13.5) {
      status = 'healthy';
      recommendation = `Voltage (${avgVoltage} V) indicates a surface charge or active maintainer.`;
    } else {
      status = 'healthy';
      recommendation = `Resting battery voltage looks healthy (${avgVoltage} V).`;
    }
  }

  return {
    samples: samples.map((s) => Number(s.toFixed(2))),
    sampleCount: samples.length,
    minVoltage,
    avgVoltage,
    maxVoltage,
    voltageRipple,
    engineRunning,
    status,
    recommendation,
  };
}

/**
 * Compute an overall 0-100 vehicle health score and customer-facing summary from a full scan.
 */
export function computeFullScanSummary(params: {
  readiness?: ReadinessStatus;
  dtcs: DiagnosticTroubleCode[];
  failedMode06Count: number;
  battery?: BatteryCheckResult;
}): { healthScore: number; summary: string } {
  let score = 100;
  const notes: string[] = [];

  if (params.readiness?.milOn) {
    score -= 25;
    notes.push('Check Engine Light (MIL) is ON');
  }

  const stored = params.dtcs.filter((d) => d.type === 'stored');
  const pending = params.dtcs.filter((d) => d.type === 'pending');
  const permanent = params.dtcs.filter((d) => d.type === 'permanent');
  const highSeverity = params.dtcs.filter((d) => d.severity === 'high');

  score -= stored.length * 10;
  score -= pending.length * 5;
  score -= permanent.length * 8;
  score -= highSeverity.length * 5;

  if (stored.length > 0) {
    notes.push(`${stored.length} stored DTC${stored.length === 1 ? '' : 's'}`);
  }
  if (pending.length > 0) {
    notes.push(`${pending.length} pending DTC${pending.length === 1 ? '' : 's'}`);
  }
  if (permanent.length > 0) {
    notes.push(`${permanent.length} permanent DTC${permanent.length === 1 ? '' : 's'}`);
  }

  if (params.readiness && !params.readiness.smogReady) {
    score -= 10;
    notes.push(`Not smog ready (${params.readiness.incompleteMonitors.length} incomplete monitor(s))`);
  }
  if (params.readiness?.recentlyClearedSuspected) {
    score -= 10;
    notes.push('Codes appear recently cleared');
  }
  if (params.failedMode06Count > 0) {
    score -= Math.min(15, params.failedMode06Count * 5);
    notes.push(`${params.failedMode06Count} failed Mode 06 test(s)`);
  }
  if (params.battery && params.battery.status !== 'healthy' && params.battery.status !== 'unknown') {
    score -= 10;
    notes.push(`Battery/charging status: ${params.battery.status}`);
  }

  const healthScore = Math.max(0, Math.min(100, score));
  const summary =
    notes.length === 0
      ? 'No fault codes detected; vehicle readiness and diagnostics look healthy.'
      : notes.join('; ') + '.';

  return { healthScore, summary };
}
