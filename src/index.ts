import type { PluginListenerHandle } from '@capacitor/core';
import { registerPlugin } from '@capacitor/core';

import type {
  AvailabilityResult,
  BlueDriverDevice,
  BlueDriverNativePlugin,
  BlueDriverPlugin,
  ClearDtcsOptions,
  ClearDtcsResult,
  ConnectionStateEvent,
  ConnectionStateResult,
  ConnectOptions,
  DebugLogEvent,
  DeviceInfo,
  DiagnosticTroubleCode,
  DtcType,
  PermissionStatus,
  PidReading,
  PluginVersionResult,
  ProtocolInfo,
  RawCommandOptions,
  RawCommandResult,
  ReadDtcsOptions,
  ReadDtcsResult,
  ReadPidOptions,
  ReadPidsOptions,
  ReadPidsResult,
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

const NativeBlueDriver = registerPlugin<BlueDriverNativePlugin>('BlueDriver', {
  web: () => import('./web').then((m) => new m.BlueDriverWeb()),
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createBlueDriverClient(nativePlugin: BlueDriverNativePlugin): BlueDriverPlugin {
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

  const readVehicleInfo = async (): Promise<VehicleInfoResult> => {
    const { device } = await nativePlugin.getConnectionState();
    const protocol = await getProtocol();
    const voltageReading = await readPid({ pid: '0142', timeoutMs: 3000 });
    const vinRaw = await nativePlugin.sendRawCommand({ command: '0902', timeoutMs: 8000 });

    return {
      vin: vinRaw.complete ? decodeVinResponse(vinRaw.rawResponse) : undefined,
      voltage: voltageReading.valid ? voltageReading.value : undefined,
      protocol,
      device,
    };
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
export * from './obd';
export * from './protocol';
export { BlueDriver };
