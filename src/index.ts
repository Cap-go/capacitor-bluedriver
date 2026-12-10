import type { PluginListenerHandle } from '@capacitor/core';
import { registerPlugin } from '@capacitor/core';

import type {
  AvailabilityResult,
  BatteryCheckOptions,
  BatteryCheckResult,
  BlueDriverDevice,
  BlueDriverNativePlugin,
  BlueDriverPlugin,
  CalibrationInfoResult,
  ClearDtcsOptions,
  ClearDtcsResult,
  ConnectionStateEvent,
  ConnectionStateResult,
  ConnectOptions,
  DebugLogEvent,
  DeviceInfo,
  DiagnosticTroubleCode,
  DtcType,
  FreezeFrameResult,
  FullScanOptions,
  FullScanReport,
  OnBoardMonitorsResult,
  OnBoardMonitorTest,
  PermissionStatus,
  PidReading,
  PluginVersionResult,
  ProtocolInfo,
  RawCommandOptions,
  RawCommandResult,
  ReadDtcsOptions,
  ReadDtcsResult,
  ReadFreezeFrameOptions,
  ReadinessStatus,
  ReadOnBoardMonitorsOptions,
  ReadPidOptions,
  ReadPidsOptions,
  ReadPidsResult,
  ReadReadinessOptions,
  ScanOptions,
  ScanResult,
  StartPollingOptions,
  StatusNotificationEvent,
  SupportedPidsResult,
  TelemetryEvent,
  TimingModeOptions,
  VehicleInfoResult,
} from './definitions';
import {
  buildReadinessStatus,
  computeFullScanSummary,
  decodeFreezeFrameDtc,
  decodeFuelTypeName,
  decodeMode06Response,
  decodeMode09AsciiBlocks,
  decodeMode09Cvns,
  decodeObdStandardName,
  decodeVinDetails,
  evaluateBatteryHealth,
} from './diagnostics';
import {
  buildCombinedMode01Command,
  decodeDtcResponse,
  decodePidReading,
  decodeVinResponse,
  DTC_REQUEST_MODE,
  extractSinglePidHex,
  normalizePid,
  parseCombinedMode01Response,
  parseSupportedPidBitmap,
} from './obd';
import { parseProtocolResponse } from './protocol';

const SUPPORTED_PID_BANKS = ['0100', '0120', '0140', '0160', '0180', '01A0', '01C0'] as const;
const SUPPORTED_MODE06_BANKS = ['0600', '0620', '0640', '0660', '0680', '06A0', '06C0', '06E0'] as const;
const DEFAULT_FREEZE_FRAME_PIDS = ['04', '05', '06', '07', '0B', '0C', '0D', '0E', '0F', '10', '11', '42'] as const;

const NativeBlueDriver = registerPlugin<BlueDriverNativePlugin>('BlueDriver', {
  web: () => import('./web').then((m) => new m.BlueDriverWeb()),
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Create a high-level `BlueDriverPlugin` instance backed by any `BlueDriverNativePlugin` transport.
 * Useful for unit/integration testing with a mocked BLE transport.
 */
export function createBlueDriverClient(nativePlugin: BlueDriverNativePlugin): BlueDriverPlugin {
  const telemetryListeners = new Set<(event: TelemetryEvent) => void>();
  let pollingRunId = 0;
  let isPolling = false;
  let pollingCombinedAllowed = true;

  const stopPolling = async (): Promise<void> => {
    pollingRunId += 1;
    isPolling = false;
  };

  const readPid = async (options: ReadPidOptions): Promise<PidReading> => {
    const pid = normalizePid(options.pid);
    const result = await nativePlugin.sendRawCommand({
      command: pid,
      timeoutMs: options.timeoutMs ?? 2500,
    });
    const hex = result.complete ? extractSinglePidHex(pid, result.rawResponse) : '';
    return decodePidReading(pid, hex, Date.now(), result.roundTripMs);
  };

  const readPids = async (options: ReadPidsOptions): Promise<ReadPidsResult> => {
    const normalizedPids = options.pids.map(normalizePid);
    const timeoutMs = options.timeoutMs ?? 2500;
    const allowCombined = options.combined ?? true;
    const startedAt = Date.now();
    const readings: Record<string, PidReading> = {};
    let usedCombinedRequest = false;

    if (normalizedPids.length === 0) {
      return {
        readings,
        usedCombinedRequest: false,
        cycleMs: 0,
        timestamp: Date.now(),
      };
    }

    if (allowCombined && normalizedPids.length >= 2 && normalizedPids.length <= 6) {
      const combinedCmd = buildCombinedMode01Command(normalizedPids);
      if (combinedCmd) {
        const raw = await nativePlugin.sendRawCommand({
          command: combinedCmd,
          timeoutMs,
        });
        if (raw.complete) {
          const parsed = parseCombinedMode01Response(normalizedPids, raw.rawResponse);
          const now = Date.now();
          if (Object.keys(parsed).length === normalizedPids.length) {
            for (const pid of normalizedPids) {
              readings[pid] = decodePidReading(pid, parsed[pid], now);
            }
            usedCombinedRequest = true;
            return {
              readings,
              usedCombinedRequest,
              cycleMs: now - startedAt,
              timestamp: now,
            };
          }
        }
      }
    }

    // Strict serial fallback: wait for each '>' prompt before transmitting the next PID.
    for (const pid of normalizedPids) {
      readings[pid] = await readPid({ pid, timeoutMs });
    }

    const finishedAt = Date.now();
    return {
      readings,
      usedCombinedRequest,
      cycleMs: finishedAt - startedAt,
      timestamp: finishedAt,
    };
  };

  const getProtocol = async (): Promise<ProtocolInfo> => {
    const raw = await nativePlugin.sendRawCommand({ command: 'LMDP', timeoutMs: 3000 });
    return parseProtocolResponse(raw.rawResponse);
  };

  const getSupportedPids = async (): Promise<SupportedPidsResult> => {
    const supported = new Set<string>();
    const bitmaps: Record<string, string> = {};

    for (const bank of SUPPORTED_PID_BANKS) {
      const res = await nativePlugin.sendRawCommand({ command: bank, timeoutMs: 3000 });
      if (!res.complete) {
        break;
      }
      const hex = extractSinglePidHex(bank, res.rawResponse);
      if (!hex) {
        break;
      }
      bitmaps[bank] = hex;
      const { supportedPids, hasNextBank } = parseSupportedPidBitmap(bank, hex);
      for (const pid of supportedPids) {
        supported.add(pid);
      }
      if (!hasNextBank) {
        break;
      }
    }

    return {
      pids: Array.from(supported).sort(),
      bitmaps,
    };
  };

  const readCalibrationInfo = async (): Promise<CalibrationInfoResult> => {
    const calIdRaw = await nativePlugin.sendRawCommand({ command: '0904', timeoutMs: 8000 });
    const cvnRaw = await nativePlugin.sendRawCommand({ command: '0906', timeoutMs: 8000 });
    const ecuRaw = await nativePlugin.sendRawCommand({ command: '090A', timeoutMs: 8000 });

    return {
      calibrationIds: calIdRaw.complete ? decodeMode09AsciiBlocks(calIdRaw.rawResponse, 0x04, 16) : [],
      calibrationVerificationNumbers: cvnRaw.complete ? decodeMode09Cvns(cvnRaw.rawResponse) : [],
      ecuNames: ecuRaw.complete ? decodeMode09AsciiBlocks(ecuRaw.rawResponse, 0x0a, 20) : [],
    };
  };

  const readVehicleInfo = async (): Promise<VehicleInfoResult> => {
    const { device } = await nativePlugin.getConnectionState();
    const protocol = await getProtocol();
    const voltageReading = await readPid({ pid: '0142', timeoutMs: 3000 });
    const vinRaw = await nativePlugin.sendRawCommand({ command: '0902', timeoutMs: 8000 });
    const odometerReading = await readPid({ pid: '01A6', timeoutMs: 2500 });
    const obdStdReading = await readPid({ pid: '011C', timeoutMs: 2500 });
    const fuelTypeReading = await readPid({ pid: '0151', timeoutMs: 2500 });

    const vin = vinRaw.complete ? decodeVinResponse(vinRaw.rawResponse) : undefined;
    const vinDetails = vin ? decodeVinDetails(vin) : undefined;

    return {
      vin,
      vinDetails,
      voltage: voltageReading.valid ? voltageReading.value : undefined,
      odometerKm: odometerReading.valid ? odometerReading.value : undefined,
      obdStandard:
        obdStdReading.valid && obdStdReading.value !== undefined
          ? decodeObdStandardName(Math.round(obdStdReading.value))
          : undefined,
      fuelType:
        fuelTypeReading.valid && fuelTypeReading.value !== undefined
          ? decodeFuelTypeName(Math.round(fuelTypeReading.value))
          : undefined,
      protocol,
      device,
    };
  };

  const readReadiness = async (options?: ReadReadinessOptions): Promise<ReadinessStatus> => {
    const timeoutMs = options?.timeoutMs ?? 3000;
    const includeCounters = options?.includeCounters ?? true;

    const raw0101 = await nativePlugin.sendRawCommand({ command: '0101', timeoutMs });
    const mode0101Hex = raw0101.complete ? extractSinglePidHex('0101', raw0101.rawResponse) : '';

    let mode0141Hex: string | undefined;
    let distanceWithMilKm: number | undefined;
    let warmUpsSinceCleared: number | undefined;
    let distanceSinceClearedKm: number | undefined;
    let timeWithMilMinutes: number | undefined;
    let timeSinceClearedMinutes: number | undefined;

    if (includeCounters) {
      const raw0141 = await nativePlugin.sendRawCommand({ command: '0141', timeoutMs });
      if (raw0141.complete) {
        const hex = extractSinglePidHex('0141', raw0141.rawResponse);
        if (hex) {
          mode0141Hex = hex;
        }
      }

      const distMil = await readPid({ pid: '0121', timeoutMs });
      if (distMil.valid) distanceWithMilKm = distMil.value;

      const warmUps = await readPid({ pid: '0130', timeoutMs });
      if (warmUps.valid) warmUpsSinceCleared = warmUps.value;

      const distCleared = await readPid({ pid: '0131', timeoutMs });
      if (distCleared.valid) distanceSinceClearedKm = distCleared.value;

      const timeMil = await readPid({ pid: '014D', timeoutMs });
      if (timeMil.valid) timeWithMilMinutes = timeMil.value;

      const timeCleared = await readPid({ pid: '014E', timeoutMs });
      if (timeCleared.valid) timeSinceClearedMinutes = timeCleared.value;
    }

    return buildReadinessStatus({
      mode0101Hex,
      mode0141Hex,
      distanceWithMilKm,
      warmUpsSinceCleared,
      distanceSinceClearedKm,
      timeWithMilMinutes,
      timeSinceClearedMinutes,
    });
  };

  const readFreezeFrame = async (options?: ReadFreezeFrameOptions): Promise<FreezeFrameResult> => {
    const frameNumber = Math.max(0, Math.min(255, options?.frameNumber ?? 0));
    const frameHex = frameNumber.toString(16).padStart(2, '0').toUpperCase();
    const timeoutMs = options?.timeoutMs ?? 3000;

    const dtcCmd = `0202${frameHex}`;
    const dtcRaw = await nativePlugin.sendRawCommand({ command: dtcCmd, timeoutMs });
    const triggeringDtc = dtcRaw.complete ? decodeFreezeFrameDtc(dtcRaw.rawResponse) : undefined;

    if (!triggeringDtc) {
      return {
        available: false,
        frameNumber,
        readings: {},
      };
    }

    const pidSuffixes = (options?.pids?.length ? options.pids : Array.from(DEFAULT_FREEZE_FRAME_PIDS)).map((rawPid) => {
      const clean = rawPid.replace(/\s+/g, '').toUpperCase();
      if (clean.length === 4 && (clean.startsWith('01') || clean.startsWith('02'))) {
        return clean.slice(2);
      }
      if (clean.length === 2) {
        return clean;
      }
      throw new Error(`Invalid freeze frame PID "${rawPid}". Expected 2-char hex (e.g. "0C") or "010C".`);
    });

    const readings: Record<string, PidReading> = {};
    for (const suffix of pidSuffixes) {
      const cmd = `02${suffix}${frameHex}`;
      const reading = await readPid({ pid: cmd, timeoutMs });
      if (reading.valid) {
        readings[cmd] = reading;
      }
    }

    return {
      available: true,
      frameNumber,
      triggeringDtc,
      readings,
    };
  };

  const readOnBoardMonitors = async (options?: ReadOnBoardMonitorsOptions): Promise<OnBoardMonitorsResult> => {
    const timeoutMs = options?.timeoutMs ?? 5000;
    const maxMids = Math.max(1, options?.maxMids ?? 24);
    const supportedMids: string[] = [];

    if (options?.mids?.length) {
      for (const rawMid of options.mids) {
        const clean = rawMid.replace(/\s+/g, '').toUpperCase();
        const midHex = clean.length === 4 && clean.startsWith('06') ? clean.slice(2) : clean;
        if (/^[0-9A-F]{2}$/.test(midHex)) {
          supportedMids.push(midHex);
        }
      }
    } else {
      const discovered = new Set<string>();
      for (const bank of SUPPORTED_MODE06_BANKS) {
        const res = await nativePlugin.sendRawCommand({ command: bank, timeoutMs });
        if (!res.complete) {
          break;
        }
        const hex = extractSinglePidHex(bank, res.rawResponse);
        if (!hex) {
          break;
        }
        const { supportedPids, hasNextBank } = parseSupportedPidBitmap(bank, hex);
        for (const fullPid of supportedPids) {
          const midHex = fullPid.slice(2);
          // Skip bitmap-support query MIDs (0x20, 0x40, ..., 0xE0)
          if (parseInt(midHex, 16) % 0x20 !== 0) {
            discovered.add(midHex);
          }
        }
        if (!hasNextBank) {
          break;
        }
      }
      for (const mid of Array.from(discovered).sort()) {
        supportedMids.push(mid);
      }
    }

    const tests: OnBoardMonitorTest[] = [];
    const targetMids = supportedMids.slice(0, maxMids);
    for (const midHex of targetMids) {
      const res = await nativePlugin.sendRawCommand({ command: `06${midHex}`, timeoutMs });
      if (res.complete) {
        const decoded = decodeMode06Response(parseInt(midHex, 16), res.rawResponse);
        for (const item of decoded) {
          tests.push(item);
        }
      }
    }

    return {
      supportedMids,
      tests,
      failedTests: tests.filter((t) => !t.passed),
    };
  };

  const runBatteryCheck = async (options?: BatteryCheckOptions): Promise<BatteryCheckResult> => {
    const durationMs = Math.max(500, Math.min(15000, options?.durationMs ?? 3000));
    const sampleIntervalMs = Math.max(50, options?.sampleIntervalMs ?? 250);

    const rpmReading = await readPid({ pid: '010C', timeoutMs: 2000 });
    const engineRunning = rpmReading.valid && (rpmReading.value ?? 0) > 200;

    const samples: number[] = [];
    const endAt = Date.now() + durationMs;

    do {
      const reading = await readPid({ pid: '0142', timeoutMs: 2000 });
      if (reading.valid && reading.value !== undefined) {
        samples.push(reading.value);
      }
      const remaining = endAt - Date.now();
      if (remaining > 0) {
        await sleep(Math.min(sampleIntervalMs, remaining));
      }
    } while (Date.now() < endAt);

    return evaluateBatteryHealth(samples, engineRunning);
  };

  const readDtcs = async (options?: ReadDtcsOptions): Promise<ReadDtcsResult> => {
    const types: DtcType[] = options?.types?.length ? options.types : ['stored', 'pending', 'permanent'];
    const useExhaustiveTiming = options?.useExhaustiveTiming ?? true;
    const timeoutMs = options?.timeoutMs ?? 8000;

    const state = await nativePlugin.getConnectionState();
    const previousTiming = state.device?.timingMode ?? 'fast';
    const shouldSwitchTiming = useExhaustiveTiming && previousTiming !== 'exhaustive';

    if (shouldSwitchTiming) {
      await nativePlugin.setTimingMode({ mode: 'exhaustive' });
    }

    const dtcs: DiagnosticTroubleCode[] = [];
    const rawResponses: Partial<Record<DtcType, string>> = {};

    try {
      for (const type of types) {
        const mode = DTC_REQUEST_MODE[type];
        const res = await nativePlugin.sendRawCommand({ command: mode, timeoutMs });
        rawResponses[type] = res.cleanedResponse;
        if (res.complete) {
          const decoded = decodeDtcResponse(res.rawResponse, type);
          for (const dtc of decoded) {
            dtcs.push(dtc);
          }
        }
      }
    } finally {
      if (shouldSwitchTiming) {
        try {
          await nativePlugin.setTimingMode({ mode: previousTiming });
        } catch {
          // Best-effort restore of previous timing mode.
        }
      }
    }

    return { dtcs, rawResponses };
  };

  const runFullScan = async (options?: FullScanOptions): Promise<FullScanReport> => {
    const startedAt = Date.now();
    const freezeFrameMode = options?.freezeFrame ?? 'auto';
    const includeMode06 = options?.includeMode06 ?? false;
    const includeBatteryCheck = options?.includeBatteryCheck ?? true;
    const includeCalibration = options?.includeCalibration ?? true;

    const state = await nativePlugin.getConnectionState();
    const previousTiming = state.device?.timingMode ?? 'fast';
    const shouldSwitchTiming = previousTiming !== 'exhaustive';

    if (shouldSwitchTiming) {
      await nativePlugin.setTimingMode({ mode: 'exhaustive' });
    }

    try {
      const vehicle = await readVehicleInfo();
      if (includeCalibration) {
        vehicle.calibration = await readCalibrationInfo();
      }

      const readiness = await readReadiness({ includeCounters: true });
      const { dtcs } = await readDtcs({ useExhaustiveTiming: false });

      let freezeFrame: FreezeFrameResult | undefined;
      if (freezeFrameMode === 'always' || (freezeFrameMode === 'auto' && (readiness.milOn || dtcs.length > 0))) {
        freezeFrame = await readFreezeFrame();
      }

      let onBoardMonitors: OnBoardMonitorsResult | undefined;
      if (includeMode06) {
        onBoardMonitors = await readOnBoardMonitors();
      }

      let battery: BatteryCheckResult | undefined;
      if (includeBatteryCheck) {
        battery = await runBatteryCheck({ durationMs: options?.batteryCheckDurationMs ?? 2000 });
      }

      const { healthScore, summary } = computeFullScanSummary({
        readiness,
        dtcs,
        failedMode06Count: onBoardMonitors?.failedTests.length ?? 0,
        battery,
      });

      const finishedAt = Date.now();
      return {
        timestamp: finishedAt,
        durationMs: finishedAt - startedAt,
        healthScore,
        summary,
        vehicle,
        readiness,
        dtcs,
        freezeFrame,
        onBoardMonitors,
        battery,
      };
    } finally {
      if (shouldSwitchTiming) {
        try {
          await nativePlugin.setTimingMode({ mode: previousTiming });
        } catch {
          // Best-effort restore of previous timing mode.
        }
      }
    }
  };

  const clearDtcs = async (options: ClearDtcsOptions): Promise<ClearDtcsResult> => {
    if (!options?.confirm) {
      throw new Error('clearDtcs requires { confirm: true } because Mode 04 resets DTCs and readiness monitors.');
    }
    const res = await nativePlugin.sendRawCommand({
      command: '04',
      timeoutMs: options.timeoutMs ?? 6000,
    });
    const cleared = res.complete && res.classification !== 'error';
    return {
      cleared,
      rawResponse: res.cleanedResponse,
    };
  };

  const startPolling = async (options: StartPollingOptions): Promise<void> => {
    if (!options.pids || options.pids.length === 0) {
      throw new Error('startPolling requires at least one OBD-II PID.');
    }
    const pids = options.pids.map(normalizePid);
    const intervalMs = Math.max(0, options.intervalMs ?? 100);
    const timeoutMs = options.timeoutMs ?? 1500;

    await stopPolling();
    const runId = pollingRunId;
    isPolling = true;
    pollingCombinedAllowed = options.combined ?? true;

    const loop = async (): Promise<void> => {
      while (isPolling && pollingRunId === runId) {
        try {
          const batch = await readPids({
            pids,
            combined: pollingCombinedAllowed,
            timeoutMs,
          });
          if (!isPolling || pollingRunId !== runId) {
            break;
          }
          if (pollingCombinedAllowed && pids.length >= 2 && pids.length <= 6 && !batch.usedCombinedRequest) {
            // Sticky fallback to tight serial polling on non-CAN or single-PID-only ECUs.
            pollingCombinedAllowed = false;
          }
          const event: TelemetryEvent = {
            readings: batch.readings,
            cycleMs: batch.cycleMs,
            usedCombinedRequest: batch.usedCombinedRequest,
            timestamp: batch.timestamp,
          };
          for (const listener of telemetryListeners) {
            try {
              listener(event);
            } catch {
              // Isolate listener errors from polling loop
            }
          }
          if (intervalMs > 0) {
            await sleep(intervalMs);
          }
        } catch {
          // Stop polling if the adapter disconnects or errors out.
          if (pollingRunId === runId) {
            isPolling = false;
          }
          break;
        }
      }
    };

    void loop();
  };

  function addListener(
    eventName: 'deviceFound',
    listenerFunc: (device: BlueDriverDevice) => void,
  ): Promise<PluginListenerHandle>;
  function addListener(
    eventName: 'connectionStateChanged',
    listenerFunc: (event: ConnectionStateEvent) => void,
  ): Promise<PluginListenerHandle>;
  function addListener(
    eventName: 'telemetry',
    listenerFunc: (event: TelemetryEvent) => void,
  ): Promise<PluginListenerHandle>;
  function addListener(
    eventName: 'statusNotification',
    listenerFunc: (event: StatusNotificationEvent) => void,
  ): Promise<PluginListenerHandle>;
  function addListener(
    eventName: 'debugLog',
    listenerFunc: (event: DebugLogEvent) => void,
  ): Promise<PluginListenerHandle>;
  async function addListener(eventName: string, listenerFunc: (event: any) => void): Promise<PluginListenerHandle> {
    if (eventName === 'telemetry') {
      telemetryListeners.add(listenerFunc);
      return {
        remove: async () => {
          telemetryListeners.delete(listenerFunc);
        },
      };
    }
    return nativePlugin.addListener(eventName as any, listenerFunc);
  }

  return {
    isAvailable: (): Promise<AvailabilityResult> => nativePlugin.isAvailable(),
    checkPermissions: (): Promise<PermissionStatus> => nativePlugin.checkPermissions(),
    requestPermissions: (): Promise<PermissionStatus> => nativePlugin.requestPermissions(),
    scan: (options?: ScanOptions): Promise<ScanResult> => nativePlugin.scan(options),
    stopScan: (): Promise<void> => nativePlugin.stopScan(),
    connect: async (options?: ConnectOptions): Promise<DeviceInfo> => {
      await stopPolling();
      return nativePlugin.connect(options);
    },
    disconnect: async (): Promise<void> => {
      await stopPolling();
      return nativePlugin.disconnect();
    },
    getConnectionState: (): Promise<ConnectionStateResult> => nativePlugin.getConnectionState(),
    setTimingMode: (options: TimingModeOptions): Promise<void> => nativePlugin.setTimingMode(options),
    getProtocol,
    readPid,
    readPids,
    getSupportedPids,
    readVehicleInfo,
    readCalibrationInfo,
    readReadiness,
    readFreezeFrame,
    readOnBoardMonitors,
    runBatteryCheck,
    runFullScan,
    readDtcs,
    clearDtcs,
    sendRawCommand: (options: RawCommandOptions): Promise<RawCommandResult> => nativePlugin.sendRawCommand(options),
    startPolling,
    stopPolling,
    addListener,
    removeAllListeners: async (): Promise<void> => {
      telemetryListeners.clear();
      await nativePlugin.removeAllListeners();
    },
    getPluginVersion: (): Promise<PluginVersionResult> => nativePlugin.getPluginVersion(),
  };
}

const BlueDriver: BlueDriverPlugin = createBlueDriverClient(NativeBlueDriver);

export * from './definitions';
export * from './diagnostics';
export * from './dtc-catalog';
export * from './obd';
export * from './protocol';
export { BlueDriver };
