import type { PermissionState, PluginListenerHandle } from '@capacitor/core';

/**
 * Connection lifecycle state for the BlueDriver BLE session.
 */
export type BlueDriverConnectionState = 'disconnected' | 'scanning' | 'connecting' | 'initializing' | 'ready';

/**
 * Adapter-side OBD-II response timing mode supported by the BlueDriver BGX13P firmware.
 *
 * - `'fast'` (`LMX0`): Returns as soon as the ECU responds (~45 ms/query). Recommended for live telemetry polling.
 * - `'exhaustive'` (`LMX1`): Waits the full ~200 ms window per query for complete multi-ECU/monitor responses. Recommended for DTC and freeze-frame scans.
 */
export type BlueDriverTimingMode = 'fast' | 'exhaustive';

/**
 * OBD-II diagnostic trouble code (DTC) category.
 */
export type DtcType = 'stored' | 'pending' | 'permanent';

/**
 * Response classification produced by the BlueDriver transport parser.
 */
export type ResponseClassification = 'complete' | 'no_data' | 'error' | 'timeout';

/**
 * Permission status returned by `checkPermissions()` and `requestPermissions()`.
 */
export interface PermissionStatus {
  /**
   * Bluetooth permission state (`'granted'`, `'denied'`, `'prompt'`, or `'prompt-with-rationale'`).
   */
  bluetooth: PermissionState;
}

/**
 * Result of checking Bluetooth Low Energy availability on the current platform.
 */
export interface AvailabilityResult {
  /**
   * Whether BLE hardware and APIs are available on this device/browser.
   */
  available: boolean;

  /**
   * Whether Bluetooth is currently powered on (always `true` when `available` on Web unless unavailable).
   */
  enabled: boolean;

  /**
   * Optional human-readable reason when `available` or `enabled` is `false`.
   */
  reason?: string;
}

/**
 * Discovered or bonded BlueDriver OBD-II adapter.
 */
export interface BlueDriverDevice {
  /**
   * Platform-specific device identifier (CoreBluetooth UUID on iOS, MAC address on Android, Web Bluetooth device ID on Web).
   */
  deviceId: string;

  /**
   * Advertised BLE name (typically starts with `BlueDriv` or `LSB2-`).
   */
  name: string;

  /**
   * Received signal strength indicator in dBm, if available from an active BLE scan.
   */
  rssi?: number;

  /**
   * Whether the device was already bonded/paired with the host OS.
   */
  bonded?: boolean;
}

/**
 * Options for scanning for nearby BlueDriver adapters.
 */
export interface ScanOptions {
  /**
   * Maximum scan duration in milliseconds before automatically stopping.
   *
   * @default 8000
   */
  timeoutMs?: number;

  /**
   * Include previously bonded/connected BlueDriver adapters in the result.
   *
   * @default true
   */
  includeBonded?: boolean;
}

/**
 * Result returned when a BLE scan completes.
 */
export interface ScanResult {
  /**
   * Deduplicated list of discovered BlueDriver adapters.
   */
  devices: BlueDriverDevice[];
}

/**
 * Options for connecting to and initializing a BlueDriver adapter.
 */
export interface ConnectOptions {
  /**
   * Specific `deviceId` returned by `scan()`. When omitted, the plugin connects to the first bonded or discovered BlueDriver adapter (or opens the browser picker on Web).
   */
  deviceId?: string;

  /**
   * Connection and scan timeout in milliseconds.
   *
   * @default 15000
   */
  timeoutMs?: number;

  /**
   * Initial adapter timing mode applied at the end of initialization.
   *
   * @default 'fast'
   */
  timingMode?: BlueDriverTimingMode;

  /**
   * Emit verbose TX/RX wire diagnostics through the `debugLog` event listener.
   *
   * @default false
   */
  debug?: boolean;
}

/**
 * Metadata for an initialized BlueDriver session.
 */
export interface DeviceInfo {
  /**
   * Connected device identifier.
   */
  deviceId: string;

  /**
   * Advertised device name.
   */
  name: string;

  /**
   * Device Information Service model number string (GATT characteristic `0x2A24`), when available.
   */
  model?: string;

  /**
   * Device Information Service firmware revision string (GATT characteristic `0x2A26`), when available.
   */
  firmware?: string;

  /**
   * Firmware overlay identity reported by `LMI` (for example `OSAPI v2.60`), when available.
   */
  osapiVersion?: string;

  /**
   * Auto-detected OBD-II protocol code reported by `LMDP` (`'0'`–`'9'`, `'A'`).
   */
  protocolCode: string;

  /**
   * Human-readable OBD-II protocol description for `protocolCode`.
   */
  protocolName: string;

  /**
   * Active adapter timing mode (`'fast'` or `'exhaustive'`).
   */
  timingMode: BlueDriverTimingMode;
}

/**
 * Current connection state payload.
 */
export interface ConnectionStateResult {
  /**
   * Current lifecycle state.
   */
  state: BlueDriverConnectionState;

  /**
   * Active device metadata when connected and initialized.
   */
  device?: DeviceInfo;
}

/**
 * Options for switching BlueDriver response timing mode.
 */
export interface TimingModeOptions {
  /**
   * Target timing mode: `'fast'` (`LMX0`) or `'exhaustive'` (`LMX1`).
   */
  mode: BlueDriverTimingMode;
}

/**
 * Detected OBD-II vehicle protocol metadata from `LMDP`.
 */
export interface ProtocolInfo {
  /**
   * Single-character OBD-II protocol identifier (`'0'`–`'9'`, `'A'`).
   */
  code: string;

  /**
   * Human-readable protocol description (for example `ISO 15765-4 / CAN 11-bit / 500 kbps`).
   */
  name: string;

  /**
   * Raw cleaned response returned by `LMDP`.
   */
  rawResponse: string;
}

/**
 * Options for sending a raw ASCII command over the BlueDriver XOR/credit transport.
 */
export interface RawCommandOptions {
  /**
   * ASCII OBD-II or BlueDriver `LM*` command without trailing carriage return (for example `'010C'`, `'03'`, `'0902'`, `'LMDP'`).
   *
   * Note: Sending generic ELM327 reset commands such as `ATZ` or `ATE0` after `LM` initialization can disrupt the BGX13P firmware state and cause subsequent queries to return `NO DATA`.
   */
  command: string;

  /**
   * Maximum time in milliseconds to wait for the `>` prompt terminator.
   *
   * @default 4000
   */
  timeoutMs?: number;
}

/**
 * Result of a raw BlueDriver transport command.
 */
export interface RawCommandResult {
  /**
   * Normalized uppercase command that was transmitted.
   */
  command: string;

  /**
   * Raw XOR-decoded ASCII response including carriage returns and the trailing `>` prompt if received.
   */
  rawResponse: string;

  /**
   * Whitespace-normalized response with `>` prompt stripped.
   */
  cleanedResponse: string;

  /**
   * Whether the ELM327 `>` completion prompt was received before timeout.
   */
  complete: boolean;

  /**
   * High-level response classification.
   */
  classification: ResponseClassification;

  /**
   * Command round-trip duration in milliseconds.
   */
  roundTripMs: number;

  /**
   * Number of BLE DATA notification fragments received for this response.
   */
  fragments: number;
}

/**
 * Options for reading a single OBD-II PID.
 */
export interface ReadPidOptions {
  /**
   * 4-character hex OBD-II Mode + PID string (for example `'010C'` for RPM, `'010D'` for speed, `'0105'` for coolant temperature).
   */
  pid: string;

  /**
   * Maximum time in milliseconds to wait for the response.
   *
   * @default 2500
   */
  timeoutMs?: number;
}

/**
 * Decoded OBD-II PID measurement.
 */
export interface PidReading {
  /**
   * Normalized uppercase 4-character PID string (for example `'010C'`).
   */
  pid: string;

  /**
   * Human-readable PID name (for example `'Engine RPM'`).
   */
  name: string;

  /**
   * Concatenated uppercase hex payload bytes for this PID (excluding echoed mode/PID prefix).
   */
  rawHex: string;

  /**
   * Decoded numeric value when a formula is known for this PID and valid data was received.
   */
  value?: number;

  /**
   * Engineering unit for `value` (for example `'RPM'`, `'km/h'`, `'°C'`, `'%'`, `'kPa'`, `'V'`).
   */
  unit?: string;

  /**
   * Formatted human-readable value (for example `'2450 RPM'`).
   */
  formatted: string;

  /**
   * Whether the ECU returned a valid data payload for this PID.
   */
  valid: boolean;

  /**
   * Round-trip latency in milliseconds (for single-PID reads).
   */
  roundTripMs?: number;

  /**
   * Unix epoch timestamp in milliseconds when the reading was decoded.
   */
  timestamp: number;
}

/**
 * Options for reading multiple Mode 01 PIDs.
 */
export interface ReadPidsOptions {
  /**
   * Array of 4-character Mode 01 PID strings (for example `['010C', '010D', '0105']`).
   */
  pids: string[];

  /**
   * Attempt combined multi-PID Mode 01 requests (up to 6 PIDs per OBD frame on CAN vehicles), automatically falling back to tight serial polling when unsupported by the ECU.
   *
   * @default true
   */
  combined?: boolean;

  /**
   * Per-request timeout in milliseconds.
   *
   * @default 2500
   */
  timeoutMs?: number;
}

/**
 * Result of reading multiple Mode 01 PIDs.
 */
export interface ReadPidsResult {
  /**
   * Decoded readings keyed by normalized uppercase PID (for example `'010C'`).
   */
  readings: Record<string, PidReading>;

  /**
   * Whether a combined multi-PID frame succeeded for this read.
   */
  usedCombinedRequest: boolean;

  /**
   * Total elapsed duration for the batch in milliseconds.
   */
  cycleMs: number;

  /**
   * Unix epoch timestamp in milliseconds when the batch finished.
   */
  timestamp: number;
}

/**
 * Result of querying the ECU's Mode 01 supported PID bitmaps (`0100`, `0120`, ...).
 */
export interface SupportedPidsResult {
  /**
   * Sorted list of supported 4-character uppercase Mode 01 PIDs (for example `['0101', '0104', '0105', '010C', ...]`).
   */
  pids: string[];

  /**
   * Raw bitmap responses keyed by query PID (`'0100'`, `'0120'`, etc.).
   */
  bitmaps: Record<string, string>;
}

/**
 * Vehicle identification and basic electrical/protocol metadata.
 */
export interface VehicleInfoResult {
  /**
   * 17-character Vehicle Identification Number decoded from Mode `0902`, if supported by the vehicle.
   */
  vin?: string;

  /**
   * Control module / battery voltage in Volts from PID `0142`, if supported.
   */
  voltage?: number;

  /**
   * Detected OBD-II protocol metadata from `LMDP`.
   */
  protocol: ProtocolInfo;

  /**
   * Connected BlueDriver adapter metadata.
   */
  device?: DeviceInfo;
}

/**
 * Decoded SAE J2012 Diagnostic Trouble Code (DTC).
 */
export interface DiagnosticTroubleCode {
  /**
   * Standard 5-character SAE J2012 code (for example `'P0300'`, `'C0035'`, `'B0100'`, `'U0100'`).
   */
  code: string;

  /**
   * DTC category (`'stored'`, `'pending'`, or `'permanent'`).
   */
  type: DtcType;

  /**
   * Subsystem derived from the leading character (`'powertrain'`, `'chassis'`, `'body'`, or `'network'`).
   */
  system: 'powertrain' | 'chassis' | 'body' | 'network';

  /**
   * Raw 4-character hex representation of the two DTC bytes.
   */
  rawHex: string;
}

/**
 * Options for reading Diagnostic Trouble Codes.
 */
export interface ReadDtcsOptions {
  /**
   * DTC categories to query.
   *
   * @default ['stored', 'pending', 'permanent']
   */
  types?: DtcType[];

  /**
   * Temporarily switch to `'exhaustive'` (`LMX1`) timing while scanning DTCs and restore the previous timing mode afterward.
   *
   * @default true
   */
  useExhaustiveTiming?: boolean;

  /**
   * Per-mode command timeout in milliseconds.
   *
   * @default 8000
   */
  timeoutMs?: number;
}

/**
 * Result of reading Diagnostic Trouble Codes.
 */
export interface ReadDtcsResult {
  /**
   * All decoded DTCs across the requested categories.
   */
  dtcs: DiagnosticTroubleCode[];

  /**
   * Raw cleaned responses keyed by DTC category.
   */
  rawResponses: Partial<Record<DtcType, string>>;
}

/**
 * Options for clearing stored and pending DTCs via OBD-II Mode `04`.
 */
export interface ClearDtcsOptions {
  /**
   * Explicit safety confirmation required before sending Mode `04`, which clears MIL/check-engine light, DTCs, freeze frames, and emissions readiness monitors.
   */
  confirm: true;

  /**
   * Command timeout in milliseconds.
   *
   * @default 6000
   */
  timeoutMs?: number;
}

/**
 * Result of sending OBD-II Mode `04` clear diagnostic information.
 */
export interface ClearDtcsResult {
  /**
   * Whether the ECU acknowledged the clear request without error.
   */
  cleared: boolean;

  /**
   * Raw cleaned response returned by Mode `04`.
   */
  rawResponse: string;
}

/**
 * Options for starting continuous live OBD-II telemetry polling.
 */
export interface StartPollingOptions {
  /**
   * Mode 01 PIDs to poll continuously (for example `['010C', '010D', '0105', '0104', '0111', '010B']`).
   */
  pids: string[];

  /**
   * Minimum delay in milliseconds between completed polling cycles. Set to `0` for maximum refresh rate.
   *
   * @default 100
   */
  intervalMs?: number;

  /**
   * Attempt combined multi-PID Mode 01 requests (up to 6 PIDs per request on CAN) with automatic sticky fallback to serial polling if the ECU returns incomplete combined frames.
   *
   * @default true
   */
  combined?: boolean;

  /**
   * Per-request timeout in milliseconds.
   *
   * @default 1500
   */
  timeoutMs?: number;
}

/**
 * Live telemetry event emitted during continuous polling.
 */
export interface TelemetryEvent {
  /**
   * Latest decoded PID readings keyed by uppercase PID string.
   */
  readings: Record<string, PidReading>;

  /**
   * Elapsed time for this polling cycle in milliseconds.
   */
  cycleMs: number;

  /**
   * Whether combined multi-PID framing was used for this cycle.
   */
  usedCombinedRequest: boolean;

  /**
   * Unix epoch timestamp in milliseconds.
   */
  timestamp: number;
}

/**
 * Event payload emitted when the connection lifecycle state changes.
 */
export interface ConnectionStateEvent {
  /**
   * New connection state.
   */
  state: BlueDriverConnectionState;

  /**
   * Connected device metadata when in `'ready'` state.
   */
  device?: DeviceInfo;

  /**
   * Optional diagnostic reason (for example on unexpected disconnect).
   */
  reason?: string;
}

/**
 * Event payload emitted when the BlueDriver `STATUS` characteristic sends a burst.
 */
export interface StatusNotificationEvent {
  /**
   * Uppercase hex string of the raw status characteristic payload.
   */
  hex: string;

  /**
   * Unix epoch timestamp in milliseconds.
   */
  timestamp: number;
}

/**
 * Event payload emitted when `debug: true` is enabled during `connect()`.
 */
export interface DebugLogEvent {
  /**
   * Direction or source of the debug log entry.
   */
  direction: 'tx' | 'rx' | 'info' | 'warn';

  /**
   * Human-readable debug message.
   */
  message: string;

  /**
   * Optional raw wire hex payload.
   */
  wireHex?: string;

  /**
   * Unix epoch timestamp in milliseconds.
   */
  timestamp: number;
}

/**
 * Plugin version payload.
 */
export interface PluginVersionResult {
  /**
   * Version identifier returned by the platform implementation.
   */
  version: string;
}

/**
 * Low-level native transport contract implemented directly on iOS (CoreBluetooth), Android (BluetoothGatt), and Web (Web Bluetooth).
 */
export interface BlueDriverNativePlugin {
  isAvailable(): Promise<AvailabilityResult>;
  checkPermissions(): Promise<PermissionStatus>;
  requestPermissions(): Promise<PermissionStatus>;
  scan(options?: ScanOptions): Promise<ScanResult>;
  stopScan(): Promise<void>;
  connect(options?: ConnectOptions): Promise<DeviceInfo>;
  disconnect(): Promise<void>;
  getConnectionState(): Promise<ConnectionStateResult>;
  setTimingMode(options: TimingModeOptions): Promise<void>;
  sendRawCommand(options: RawCommandOptions): Promise<RawCommandResult>;
  getPluginVersion(): Promise<PluginVersionResult>;
  addListener(
    eventName: 'deviceFound',
    listenerFunc: (device: BlueDriverDevice) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'connectionStateChanged',
    listenerFunc: (event: ConnectionStateEvent) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'statusNotification',
    listenerFunc: (event: StatusNotificationEvent) => void,
  ): Promise<PluginListenerHandle>;
  addListener(eventName: 'debugLog', listenerFunc: (event: DebugLogEvent) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

/**
 * Capacitor plugin interface for interacting with BlueDriver Pro OBD-II Bluetooth Low Energy scan tools.
 */
export interface BlueDriverPlugin {
  /**
   * Check whether Bluetooth Low Energy is available and enabled on this device.
   */
  isAvailable(): Promise<AvailabilityResult>;

  /**
   * Check Bluetooth permission status without prompting the user.
   */
  checkPermissions(): Promise<PermissionStatus>;

  /**
   * Request required Bluetooth runtime permissions (Android 12+ `BLUETOOTH_SCAN`/`BLUETOOTH_CONNECT`, Android <=11 location, iOS CoreBluetooth).
   */
  requestPermissions(): Promise<PermissionStatus>;

  /**
   * Scan for nearby BlueDriver OBD-II adapters (`BlueDriv*` / `LSB2-*`).
   * Emits `deviceFound` events as adapters are discovered and resolves with the deduplicated list.
   */
  scan(options?: ScanOptions): Promise<ScanResult>;

  /**
   * Stop an active BLE scan immediately.
   */
  stopScan(): Promise<void>;

  /**
   * Connect to a BlueDriver adapter, enable GATT notifications, trigger SMP Just Works pairing if needed,
   * open the receive credit window (`00 FF 7F`), and execute the full `LM` firmware initialization sequence.
   */
  connect(options?: ConnectOptions): Promise<DeviceInfo>;

  /**
   * Stop any active telemetry polling and disconnect from the BlueDriver adapter.
   */
  disconnect(): Promise<void>;

  /**
   * Return the current connection lifecycle state and active device metadata.
   */
  getConnectionState(): Promise<ConnectionStateResult>;

  /**
   * Switch the BlueDriver BGX13P response timing mode between `'fast'` (`LMX0`, ~45 ms/query) and `'exhaustive'` (`LMX1`, ~200 ms/query).
   */
  setTimingMode(options: TimingModeOptions): Promise<void>;

  /**
   * Query the active OBD-II vehicle protocol via `LMDP`.
   */
  getProtocol(): Promise<ProtocolInfo>;

  /**
   * Read and decode a single OBD-II PID (for example `'010C'` for RPM or `'0142'` for ECU voltage).
   */
  readPid(options: ReadPidOptions): Promise<PidReading>;

  /**
   * Read and decode multiple Mode 01 PIDs, optionally using combined single-frame requests (up to 6 PIDs per request on CAN) with automatic fallback to serial polling.
   */
  readPids(options: ReadPidsOptions): Promise<ReadPidsResult>;

  /**
   * Query the vehicle's Mode 01 supported PID bitmaps (`0100`, `0120`, `0140`, ...) and return all supported PIDs.
   */
  getSupportedPids(): Promise<SupportedPidsResult>;

  /**
   * Read vehicle identification metadata including VIN (`0902`), ECU voltage (`0142`), and detected OBD-II protocol (`LMDP`).
   */
  readVehicleInfo(): Promise<VehicleInfoResult>;

  /**
   * Read stored (`03`), pending (`07`), and/or permanent (`0A`) Diagnostic Trouble Codes and decode them to standard SAE J2012 format.
   */
  readDtcs(options?: ReadDtcsOptions): Promise<ReadDtcsResult>;

  /**
   * Clear Diagnostic Trouble Codes and reset emissions readiness monitors via OBD-II Mode `04`.
   * Requires `{ confirm: true }` to prevent accidental clearing.
   */
  clearDtcs(options: ClearDtcsOptions): Promise<ClearDtcsResult>;

  /**
   * Send a raw ASCII command over the BlueDriver XOR-encoded credit-controlled BLE transport and await the `>` prompt.
   */
  sendRawCommand(options: RawCommandOptions): Promise<RawCommandResult>;

  /**
   * Start a continuous live OBD-II telemetry polling loop that emits `telemetry` events.
   */
  startPolling(options: StartPollingOptions): Promise<void>;

  /**
   * Stop the active live OBD-II telemetry polling loop.
   */
  stopPolling(): Promise<void>;

  /**
   * Listen for newly discovered BlueDriver adapters during `scan()`.
   */
  addListener(
    eventName: 'deviceFound',
    listenerFunc: (device: BlueDriverDevice) => void,
  ): Promise<PluginListenerHandle>;

  /**
   * Listen for connection lifecycle transitions (`disconnected`, `scanning`, `connecting`, `initializing`, `ready`).
   */
  addListener(
    eventName: 'connectionStateChanged',
    listenerFunc: (event: ConnectionStateEvent) => void,
  ): Promise<PluginListenerHandle>;

  /**
   * Listen for live OBD-II telemetry cycles emitted while polling is active.
   */
  addListener(eventName: 'telemetry', listenerFunc: (event: TelemetryEvent) => void): Promise<PluginListenerHandle>;

  /**
   * Listen for raw bursts received on the BlueDriver `STATUS` GATT characteristic.
   */
  addListener(
    eventName: 'statusNotification',
    listenerFunc: (event: StatusNotificationEvent) => void,
  ): Promise<PluginListenerHandle>;

  /**
   * Listen for verbose TX/RX wire diagnostics when `debug: true` is passed to `connect()`.
   */
  addListener(eventName: 'debugLog', listenerFunc: (event: DebugLogEvent) => void): Promise<PluginListenerHandle>;

  /**
   * Remove all registered listeners for this plugin.
   */
  removeAllListeners(): Promise<void>;

  /**
   * Return the native plugin version identifier.
   */
  getPluginVersion(): Promise<PluginVersionResult>;
}
