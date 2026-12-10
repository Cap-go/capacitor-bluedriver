import { describe, expect, test } from 'bun:test';

import {
  buildCombinedMode01Command,
  buildFragmentAck,
  bytesToHex,
  classifyResponse,
  cleanResponse,
  decodeBlueDriverFragment,
  decodeDtcResponse,
  decodePidReading,
  decodeVinResponse,
  encodeBlueDriverCommand,
  extractSinglePidHex,
  isBlueDriverName,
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
    expect(extractSinglePidHex('010C', 'NO DATA\r>')).toBe('');
  });

  test('decodePidReading decodes common Mode 01 PIDs accurately', () => {
    const rpm = decodePidReading('010C', '0F80');
    expect(rpm.valid).toBe(true);
    expect(rpm.value).toBe(992);
    expect(rpm.formatted).toBe('992 RPM');

    const speed = decodePidReading('010D', '64');
    expect(speed.value).toBe(100);
    expect(speed.formatted).toBe('100 km/h');

    const coolant = decodePidReading('0105', '82');
    expect(coolant.value).toBe(90);
    expect(coolant.formatted).toBe('90 °C');

    const voltage = decodePidReading('0142', '36B0');
    expect(voltage.value).toBe(14);
    expect(voltage.formatted).toBe('14.00 V');

    const load = decodePidReading('0104', 'FF');
    expect(load.value).toBe(100);
    expect(load.formatted).toBe('100.0 %');
  });

  test('buildCombinedMode01Command and parseCombinedMode01Response handle multi-PID CAN frames', () => {
    const pids = ['010C', '010D', '0105'];
    expect(buildCombinedMode01Command(pids)).toBe('010C0D05');
    expect(buildCombinedMode01Command(['010C'])).toBeNull();

    // BlueDriver stripped-mode combined response:
    const parsedStripped = parseCombinedMode01Response(pids, '0C 0F 80 0D 3C 05 7D \r>');
    expect(parsedStripped).toEqual({
      '010C': '0F80',
      '010D': '3C',
      '0105': '7D',
    });

    // Standard ISO-TP multi-frame CAN response with 0x41 mode byte & length header:
    const parsedIsoTp = parseCombinedMode01Response(pids, '008\r0: 41 0C 0F 80 0D 3C\r1: 05 7D\r>');
    expect(parsedIsoTp).toEqual({
      '010C': '0F80',
      '010D': '3C',
      '0105': '7D',
    });
  });

  test('parseSupportedPidBitmap decodes 32-bit PID support bitmasks', () => {
    // Bit 31 (PID 01), Bit 20 (PID 0C), Bit 0 (PID 20 -> hasNextBank)
    const { supportedPids, hasNextBank } = parseSupportedPidBitmap('0100', '80100001');
    expect(supportedPids).toEqual(['0101', '010C', '0120']);
    expect(hasNextBank).toBe(true);
  });

  test('decodeDtcResponse decodes P, C, B, U codes across CAN and legacy frames', () => {
    // CAN response: 43 <count=2> 01 33 (P0133) 40 35 (C0035)
    const canDtcs = decodeDtcResponse('43 02 01 33 40 35 \r>', 'stored');
    expect(canDtcs.map((d) => `${d.code}:${d.system}`)).toEqual(['P0133:powertrain', 'C0035:chassis']);

    // BlueDriver stripped-mode with B and U codes + 00 00 padding
    const strippedDtcs = decodeDtcResponse('81 00 C1 00 00 00 \r>', 'pending');
    expect(strippedDtcs.map((d) => `${d.code}:${d.system}:${d.type}`)).toEqual([
      'B0100:body:pending',
      'U0100:network:pending',
    ]);

    expect(decodeDtcResponse('NO DATA\r>', 'permanent')).toEqual([]);
  });

  test('decodeVinResponse decodes ISO-TP multi-frame Mode 0902 VIN', () => {
    // "1HGCM82633A004352" in ASCII hex with 014 length + 49 02 01 header
    const vinHex = '014\r0: 49 02 01 31 48 47\r1: 43 4D 38 32 36 33 33\r2: 41 30 30 34 33 35 32\r>';
    expect(decodeVinResponse(vinHex)).toBe('1HGCM82633A004352');

    // BlueDriver stripped header: 01 + 17 ASCII bytes
    const strippedVin = '01 31 48 47 43 4D 38 32 36 33 33 41 30 30 34 33 35 32 \r>';
    expect(decodeVinResponse(strippedVin)).toBe('1HGCM82633A004352');

    expect(decodeVinResponse('NO DATA\r>')).toBeUndefined();
  });
});
