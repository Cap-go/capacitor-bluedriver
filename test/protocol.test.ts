import { describe, expect, test } from 'bun:test';

import type { BlueDriverNativePlugin, RawCommandOptions, RawCommandResult } from '../src/index';
import {
  buildCombinedMode01Command,
  buildFragmentAck,
  buildReadinessStatus,
  bytesToHex,
  classifyResponse,
  cleanResponse,
  createBlueDriverClient,
  decodeBlueDriverFragment,
  decodeDtcResponse,
  decodeFreezeFrameDtc,
  decodeFuelTypeName,
  decodeMode06Response,
  decodeMode09AsciiBlocks,
  decodeMode09Cvns,
  decodeObdStandardName,
  decodePidReading,
  decodeReadinessBitmap,
  decodeVinDetails,
  decodeVinResponse,
  encodeBlueDriverCommand,
  evaluateBatteryHealth,
  extractSinglePidHex,
  isBlueDriverName,
  lookupDtcInfo,
  parseCombinedMode01Response,
  parseOsapiVersion,
  parseProtocolResponse,
  parseSupportedPidBitmap,
  xorCodec,
} from '../src/index';

describe('BlueDriver wire protocol', () => {
  test('xorCodec is symmetric and preserves 0x0D and 0x3E', () => {
    const raw = new TextEncoder().encode('010C\r>');
    const encoded = xorCodec(raw);

    expect(encoded.length).toBe(raw.length);
    expect(encoded[4]).toBe(0x0d);
    expect(encoded[5]).toBe(0x3e);
    expect(encoded[0]).toBe('0'.charCodeAt(0) ^ 0x26);
    expect(Array.from(xorCodec(encoded))).toEqual(Array.from(raw));
  });

  test('encodeBlueDriverCommand appends CR and round-trips through decodeBlueDriverFragment', () => {
    const encoded = encodeBlueDriverCommand('LMI');
    expect(encoded[encoded.length - 1]).toBe(0x0d);
    expect(decodeBlueDriverFragment(encoded)).toBe('LMI\r');
  });

  test('buildFragmentAck builds 3-byte credit ACK and rejects invalid lengths', () => {
    expect(bytesToHex(buildFragmentAck(12))).toBe('010C00');
    expect(bytesToHex(buildFragmentAck(255))).toBe('01FF00');
    expect(() => buildFragmentAck(0)).toThrow();
    expect(() => buildFragmentAck(256)).toThrow();
  });

  test('isBlueDriverName matches BlueDriv* and LSB2-* case-insensitively', () => {
    expect(isBlueDriverName('BlueDriver 1234')).toBe(true);
    expect(isBlueDriverName('bluedriv')).toBe(true);
    expect(isBlueDriverName('LSB2-9A2B')).toBe(true);
    expect(isBlueDriverName('OBDII')).toBe(false);
    expect(isBlueDriverName(undefined)).toBe(false);
  });

  test('parseProtocolResponse and parseOsapiVersion parse LM responses', () => {
    const proto = parseProtocolResponse('6\rOK\r>');
    expect(proto.code).toBe('6');
    expect(proto.name).toBe('ISO 15765-4 / CAN 11-bit / 500 kbps');
    expect(proto.rawResponse).toBe('6 OK');

    expect(parseOsapiVersion('OSAPI v2.60\rOK\r>')).toBe('OSAPI v2.60');
    expect(parseOsapiVersion('?\r>')).toBeUndefined();
    expect(parseOsapiVersion('OK\r>')).toBeUndefined();
  });

  test('cleanResponse and classifyResponse classify transport outcomes', () => {
    expect(cleanResponse('0F 80 \r>')).toBe('0F 80');
    expect(classifyResponse('0F 80 \r>', true)).toBe('complete');
    expect(classifyResponse('NO DATA\r>', true)).toBe('no_data');
    expect(classifyResponse('?\r>', true)).toBe('error');
    expect(classifyResponse('0F', false)).toBe('timeout');
  });
});

describe('OBD-II decoders', () => {
  test('extractSinglePidHex handles both BlueDriver stripped-header and standard ELM327 replies', () => {
    expect(extractSinglePidHex('010C', '0F 80 \r>')).toBe('0F80');
    expect(extractSinglePidHex('010C', '41 0C 0F 80 \r>')).toBe('0F80');
    expect(extractSinglePidHex('020C00', '42 0C 00 0F 80 \r>')).toBe('0F80');
    expect(extractSinglePidHex('010C', 'NO DATA\r>')).toBe('');
  });

  test('decodePidReading decodes Mode 01, Mode 02 freeze-frame, and 32-bit odometer PIDs', () => {
    const rpm = decodePidReading('010C', '0F80');
    expect(rpm.valid).toBe(true);
    expect(rpm.value).toBe(992);
    expect(rpm.formatted).toBe('992 RPM');

    const ffRpm = decodePidReading('020C00', '1F40');
    expect(ffRpm.value).toBe(2000);
    expect(ffRpm.formatted).toBe('2000 RPM');

    const speed = decodePidReading('010D', '64');
    expect(speed.value).toBe(100);
    expect(speed.formatted).toBe('100 km/h');

    const coolant = decodePidReading('0105', '82');
    expect(coolant.value).toBe(90);
    expect(coolant.formatted).toBe('90 °C');

    const voltage = decodePidReading('0142', '36B0');
    expect(voltage.value).toBe(14);
    expect(voltage.formatted).toBe('14.00 V');

    // Odometer: 0x00138800 = 1,280,000 => 128,000.0 km
    const odo = decodePidReading('01A6', '00138800');
    expect(odo.value).toBe(128000);
    expect(odo.formatted).toBe('128000.0 km');

    expect(decodeFuelTypeName(1)).toBe('Gasoline');
    expect(decodeObdStandardName(1)).toBe('OBD-II (CARB)');
  });

  test('buildCombinedMode01Command and parseCombinedMode01Response handle multi-PID CAN frames', () => {
    const pids = ['010C', '010D', '0105'];
    expect(buildCombinedMode01Command(pids)).toBe('010C0D05');
    expect(buildCombinedMode01Command(['010C'])).toBeNull();

    const parsedStripped = parseCombinedMode01Response(pids, '0C 0F 80 0D 3C 05 7D \r>');
    expect(parsedStripped).toEqual({
      '010C': '0F80',
      '010D': '3C',
      '0105': '7D',
    });

    const parsedIsoTp = parseCombinedMode01Response(pids, '008\r0: 41 0C 0F 80 0D 3C\r1: 05 7D\r>');
    expect(parsedIsoTp).toEqual({
      '010C': '0F80',
      '010D': '3C',
      '0105': '7D',
    });
  });

  test('parseSupportedPidBitmap decodes 32-bit PID support bitmasks', () => {
    const { supportedPids, hasNextBank } = parseSupportedPidBitmap('0100', '80100001');
    expect(supportedPids).toEqual(['0101', '010C', '0120']);
    expect(hasNextBank).toBe(true);
  });

  test('decodeDtcResponse decodes P, C, B, U codes with human-readable descriptions and severities', () => {
    const canDtcs = decodeDtcResponse('43 02 01 33 40 35 \r>', 'stored');
    expect(canDtcs.map((d) => `${d.code}:${d.system}:${d.severity}`)).toEqual([
      'P0133:powertrain:medium',
      'C0035:chassis:high',
    ]);
    expect(canDtcs[0].description).toContain('O2 Sensor');
    expect(canDtcs[1].description).toContain('Wheel Speed');

    const strippedDtcs = decodeDtcResponse('81 00 C1 00 00 00 \r>', 'pending');
    expect(strippedDtcs.map((d) => `${d.code}:${d.system}:${d.type}`)).toEqual([
      'B0100:body:pending',
      'U0100:network:pending',
    ]);

    expect(lookupDtcInfo('P0420').description).toContain('Catalyst System Efficiency');
    expect(lookupDtcInfo('P1999').description).toContain('Manufacturer-Specific');
    expect(decodeDtcResponse('NO DATA\r>', 'permanent')).toEqual([]);
  });

  test('decodeVinResponse and decodeVinDetails decode VIN + year + check digit', () => {
    const vinHex = '014\r0: 49 02 01 31 48 47\r1: 43 4D 38 32 36 33 33\r2: 41 30 30 34 33 35 32\r>';
    const vin = decodeVinResponse(vinHex);
    expect(vin).toBe('1HGCM82633A004352');

    const details = decodeVinDetails(vin!);
    expect(details.wmi).toBe('1HG');
    expect(details.region).toBe('United States');
    expect(details.modelYear).toBe(2003);
    expect(details.checkDigitValid).toBe(true);

    const strippedVin = '01 31 48 47 43 4D 38 32 36 33 33 41 30 30 34 33 35 32 \r>';
    expect(decodeVinResponse(strippedVin)).toBe('1HGCM82633A004352');
    expect(decodeVinResponse('NO DATA\r>')).toBeUndefined();
  });
});

describe('Automotive inspection & readiness diagnostics', () => {
  test('decodeReadinessBitmap and buildReadinessStatus detect MIL, monitors, smog readiness, and recently cleared codes', () => {
    // Byte A: 0x82 => MIL ON, 2 DTCs
    // Byte B: 0x07 => spark engine, Misfire/Fuel/Components supported and ready
    // Byte C: 0xE5 => Catalyst(0), EVAP(2), O2(5), O2 Heater(6), EGR(7) supported
    // Byte D: 0x04 => EVAP incomplete
    const decoded = decodeReadinessBitmap('8207E504');
    expect(decoded.milOn).toBe(true);
    expect(decoded.dtcCount).toBe(2);
    expect(decoded.engineType).toBe('spark');

    const status = buildReadinessStatus({
      mode0101Hex: '8207E504',
      warmUpsSinceCleared: 1,
      distanceSinceClearedKm: 12,
    });
    expect(status.smogReady).toBe(false);
    expect(status.incompleteMonitors).toEqual(['Evaporative System (EVAP)']);
    expect(status.recentlyClearedSuspected).toBe(true);

    // Clean smog-ready vehicle: MIL OFF, 0 DTCs, all supported monitors ready
    const cleanStatus = buildReadinessStatus({
      mode0101Hex: '0007E500',
      warmUpsSinceCleared: 25,
      distanceSinceClearedKm: 1200,
    });
    expect(cleanStatus.smogReady).toBe(true);
    expect(cleanStatus.incompleteMonitors).toEqual([]);
    expect(cleanStatus.recentlyClearedSuspected).toBe(false);
  });

  test('decodeFreezeFrameDtc decodes Mode 020200 triggering fault code', () => {
    const dtc = decodeFreezeFrameDtc('42 02 00 03 01 \r>');
    expect(dtc?.code).toBe('P0301');
    expect(dtc?.description).toContain('Cylinder 1 Misfire');
    expect(decodeFreezeFrameDtc('00 00 \r>')).toBeUndefined();
  });

  test('decodeMode09AsciiBlocks and decodeMode09Cvns decode CALID, ECU name, and CVN', () => {
    // "CAL1234567890123" (16 ASCII bytes)
    const calHex = '49 04 01 43 41 4C 31 32 33 34 35 36 37 38 39 30 31 32 33 \r>';
    expect(decodeMode09AsciiBlocks(calHex, 0x04, 16)).toEqual(['CAL1234567890123']);

    // Two 4-byte CVNs: DE AD BE EF and 12 34 56 78
    const cvnHex = '49 06 02 DE AD BE EF 12 34 56 78 \r>';
    expect(decodeMode09Cvns(cvnHex)).toEqual(['DEADBEEF', '12345678']);
  });

  test('decodeMode06Response parses CAN Mode 06 test values, thresholds, and pass/fail', () => {
    // MID=0xA2 (Cylinder 1 Misfire), TID=0x0B, UASID=0x01 (count, scale 1)
    // Val = 0x0002 (2), Min = 0x0000 (0), Max = 0x000A (10) => PASS
    // MID=0xA2, TID=0x0C, UASID=0x01, Val = 0x0014 (20), Min = 0, Max = 10 => FAIL
    const raw = '46 A2 0B 01 00 02 00 00 00 0A A2 0C 01 00 14 00 00 00 0A \r>';
    const tests = decodeMode06Response(0xa2, raw);
    expect(tests.length).toBe(2);
    expect(tests[0].monitorName).toBe('Misfire Cylinder 1 Data');
    expect(tests[0].value).toBe(2);
    expect(tests[0].passed).toBe(true);
    expect(tests[1].value).toBe(20);
    expect(tests[1].passed).toBe(false);
  });

  test('evaluateBatteryHealth classifies resting battery and alternator charging states', () => {
    expect(evaluateBatteryHealth([12.6, 12.62, 12.58], false).status).toBe('healthy');
    expect(evaluateBatteryHealth([11.4, 11.5, 11.45], false).status).toBe('weak_battery');
    expect(evaluateBatteryHealth([14.2, 14.3, 14.25], true).status).toBe('healthy');
    expect(evaluateBatteryHealth([12.5, 12.4, 12.45], true).status).toBe('alternator_issue');
    expect(evaluateBatteryHealth([15.6, 15.8, 15.7], true).status).toBe('overcharging');
  });

  test('runFullScan orchestrates exhaustive timing, vehicle info, readiness, DTCs, freeze frame, and restores timing', async () => {
    const timingCalls: string[] = [];
    const responses: Record<string, string> = {
      LMDP: '6\rOK\r>',
      '0142': '37 14 \r>', // 14.10 V
      '010C': '0C 80 \r>', // 800 RPM (running)
      '0902': '014\r0: 49 02 01 31 48 47\r1: 43 4D 38 32 36 33 33\r2: 41 30 30 34 33 35 32\r>',
      '01A6': '00 07 A1 20 \r>', // 50,000.0 km
      '011C': '01 \r>',
      '0151': '01 \r>',
      '0904': '49 04 01 43 41 4C 31 32 33 34 35 36 37 38 39 30 31 32 33 \r>',
      '0906': '49 06 01 DE AD BE EF \r>',
      '090A': '49 0A 01 45 43 4D 2D 45 6E 67 69 6E 65 43 6F 6E 74 72 6F 6C 00 00 00 \r>',
      '0101': '81 07 E5 00 \r>', // MIL ON, 1 DTC, all monitors ready
      '0141': '00 07 E5 00 \r>',
      '0121': '00 0F \r>', // 15 km with MIL
      '0130': '0A \r>', // 10 warm-ups
      '0131': '01 F4 \r>', // 500 km
      '014D': '00 1E \r>', // 30 min
      '014E': '02 58 \r>', // 600 min
      '03': '43 01 03 01 \r>', // P0301 stored
      '07': 'NO DATA\r>',
      '0A': 'NO DATA\r>',
      '020200': '42 02 00 03 01 \r>',
      '020C00': '1F 40 \r>', // 2000 RPM at fault
      '020500': '82 \r>', // 90 °C at fault
    };

    const mockNative: BlueDriverNativePlugin = {
      isAvailable: async () => ({ available: true, enabled: true }),
      checkPermissions: async () => ({ bluetooth: 'granted' }),
      requestPermissions: async () => ({ bluetooth: 'granted' }),
      scan: async () => ({ devices: [] }),
      stopScan: async () => undefined,
      connect: async () => ({
        deviceId: 'mock',
        name: 'BlueDriver Mock',
        protocolCode: '6',
        protocolName: 'ISO 15765-4 / CAN 11-bit / 500 kbps',
        timingMode: 'fast',
      }),
      disconnect: async () => undefined,
      getConnectionState: async () => ({
        state: 'ready',
        device: {
          deviceId: 'mock',
          name: 'BlueDriver Mock',
          protocolCode: '6',
          protocolName: 'ISO 15765-4 / CAN 11-bit / 500 kbps',
          timingMode: 'fast',
        },
      }),
      setTimingMode: async ({ mode }) => {
        timingCalls.push(mode);
      },
      sendRawCommand: async (opts: RawCommandOptions): Promise<RawCommandResult> => {
        const raw = responses[opts.command] ?? 'NO DATA\r>';
        return {
          command: opts.command,
          rawResponse: raw,
          cleanedResponse: cleanResponse(raw),
          complete: true,
          classification: classifyResponse(raw, true),
          roundTripMs: 12,
          fragments: 1,
        };
      },
      getPluginVersion: async () => ({ version: '9.0.0' }),
      addListener: async () => ({ remove: async () => undefined }),
      removeAllListeners: async () => undefined,
    };

    const client = createBlueDriverClient(mockNative);
    const report = await client.runFullScan({
      freezeFrame: 'auto',
      includeMode06: false,
      includeBatteryCheck: true,
      batteryCheckDurationMs: 500,
    });

    expect(timingCalls).toEqual(['exhaustive', 'fast']);
    expect(report.vehicle.vin).toBe('1HGCM82633A004352');
    expect(report.vehicle.odometerKm).toBe(50000);
    expect(report.vehicle.calibration?.calibrationIds).toEqual(['CAL1234567890123']);
    expect(report.vehicle.calibration?.calibrationVerificationNumbers).toEqual(['DEADBEEF']);
    expect(report.readiness.milOn).toBe(true);
    expect(report.dtcs.length).toBe(1);
    expect(report.dtcs[0].code).toBe('P0301');
    expect(report.freezeFrame?.available).toBe(true);
    expect(report.freezeFrame?.readings['020C00']?.value).toBe(2000);
    expect(report.battery?.status).toBe('healthy');
    expect(report.battery?.engineRunning).toBe(true);
    expect(report.healthScore).toBeLessThan(100);
    expect(report.summary).toContain('Check Engine Light');
  });
});
