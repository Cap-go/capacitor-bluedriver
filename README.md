# @capgo/capacitor-bluedriver

<a href="https://capgo.app/?ref=plugin_bluedriver"><img src="https://capgo.app/readme-banner.svg?repo=Cap-go/capacitor-bluedriver" alt="Capgo - Build Capacitor apps with AI, ship updates instantly" /></a>

<div align="center">
  <p><b>Capgo</b>: push fixes to your Capacitor users in minutes, build signed iOS and Android apps without a Mac, and roll back in one click.</p>
  <h2><a href="https://capgo.app/register/?ref=plugin_bluedriver">➡️ Get started for free</a></h2>
  <p>14-day unlimited free trial. No credit card required</p>
</div>

> 🤖 **Building with an AI coding agent?** Install [Capgo skills](https://capgo.app/skills/?ref=plugin_bluedriver) so Claude Code, Codex, Cursor, Copilot, or Gemini CLI know how to install and use `@capgo/capacitor-bluedriver` in your Capacitor app: `npx skills add Cap-go/capgo-skills`. Then ask your agent: *"Add @capgo/capacitor-bluedriver to my Capacitor app and wire it up."* [Agent setup guides](https://capgo.app/agents/?ref=plugin_bluedriver) · [Hosted MCP](https://capgo.app/docs/ai/mcp/?ref=plugin_bluedriver)

Capacitor plugin for **BlueDriver Pro OBD-II** Bluetooth Low Energy scan tools on **iOS**, **Android**, and **Web** (Web Bluetooth).

> **Disclaimer:** Independent interoperability implementation based on publicly documented BlueDriver BLE wire behavior. Not affiliated with or endorsed by Lemur Vehicle Monitors / BlueDriver.

## Features

- Native CoreBluetooth (iOS), BluetoothGatt (Android), and Web Bluetooth (Chromium) transports — zero third-party native BLE dependencies.
- Implements the full BlueDriver Silicon Labs BGX13P + ELM327 wire protocol:
  - Discovery by advertised name prefix (`BlueDriv*`, `LSB2-*`) and BGX13P streaming service UUID (`331a36f5-2459-45ea-9d95-6142f0c4b307`).
  - Automatic SMP Just Works pairing trigger (`12e868e7-c926-4906-96c8-a7ee81d4b1b3`).
  - Symmetric XOR (`0x26`, preserving `0x0D` and `0x3E`) framing and immediate per-fragment credit ACKs (`01 <len> 00`) directly in the native BLE callback.
  - Full 9-step `LM` firmware initialization sequence (`LMI`, `LMD`, `LML0`, ..., `LMDP`, `LMX1`, `LMX0`) with automatic cold-start `LMI` retry.
  - Strictly serialized single-command-in-flight queue so ELM327 queries are never aborted by pipelining.
- High-level OBD-II diagnostics & telemetry:
  - 40+ built-in SAE J1979 Mode 01 PID decoders (RPM, speed, coolant temp, intake temp, engine load, throttle, fuel level, MAP, MAF, ECU voltage, fuel trims, oil temp, torque, and more).
  - Combined multi-PID Mode 01 requests (up to 6 PIDs in one CAN frame) with automatic fallback to tight serial polling.
  - Live continuous telemetry streaming (`startPolling` / `stopPolling` + `telemetry` event).
  - Supported PID discovery (`0100`, `0120`, ...), VIN decoding (`0902`), OBD-II protocol detection (`LMDP`), and ECU voltage (`0142`).
  - Stored (`03`), pending (`07`), and permanent (`0A`) SAE J2012 DTC reading (`P`/`C`/`B`/`U` codes) and guarded Mode `04` clearing (`{ confirm: true }`).
  - Fast (`LMX0`, ~45 ms/query) and exhaustive (`LMX1`, ~200 ms/query) adapter timing modes.
  - Raw ASCII command passthrough (`sendRawCommand`) for custom queries.

## Compatibility

| Plugin version | Capacitor compatibility | Maintained |
| -------------- | ----------------------- | ---------- |
| v9.\*.\*       | v9.\*.\*                | ✅         |
| v8.\*.\*       | v8.\*.\*                | On demand  |

## Install

```bash
npm install @capgo/capacitor-bluedriver
npx cap sync
```

## Platform Setup

### iOS

Add the Bluetooth usage description to your app's `ios/App/App/Info.plist`:

```xml
<key>NSBluetoothAlwaysUsageDescription</key>
<string>This app uses Bluetooth to connect to your BlueDriver OBD-II vehicle scanner.</string>
```

### Android

The plugin declares the required permissions in its manifest (`BLUETOOTH_SCAN` with `neverForLocation` and `BLUETOOTH_CONNECT` on Android 12+, plus legacy `BLUETOOTH`, `BLUETOOTH_ADMIN`, and `ACCESS_FINE_LOCATION` on Android 11 and below). Call `BlueDriver.requestPermissions()` before scanning or connecting.

### Web

Requires a Chromium-based browser (Chrome, Edge, Opera) with Web Bluetooth enabled over HTTPS or `localhost`. Because browsers require a user gesture to display the Bluetooth picker, call `scan()` or `connect()` from a click handler.

## Hardware Tips

- Plug the BlueDriver Pro Scan Tool into the vehicle's OBD-II port with the **ignition / ACC ON**.
- Make sure the official BlueDriver app (and any other BLE tool) is closed/disconnected — the adapter accepts only one active BLE connection at a time.
- Do not send `ATZ` or `ATE0` via `sendRawCommand()` after connecting; the BlueDriver BGX13P firmware intercepts standard ELM reset commands and may return `NO DATA` until reconnected.

## Usage

```typescript
import { BlueDriver } from '@capgo/capacitor-bluedriver';

// 1. Check availability & request Bluetooth permission
const availability = await BlueDriver.isAvailable();
if (!availability.available || !availability.enabled) {
  throw new Error(availability.reason ?? 'Bluetooth unavailable');
}
await BlueDriver.requestPermissions();

// 2. Scan or connect directly (auto-connects to bonded/nearby BlueDriver)
const device = await BlueDriver.connect({ timingMode: 'fast' });
console.log(`Connected to ${device.name} (${device.protocolName})`);

// 3. Read vehicle info (VIN, ECU voltage, OBD-II protocol)
const vehicle = await BlueDriver.readVehicleInfo();
console.log('VIN:', vehicle.vin, 'Voltage:', vehicle.voltage);

// 4. Read Diagnostic Trouble Codes (stored, pending, permanent)
const { dtcs } = await BlueDriver.readDtcs();
console.log('DTCs:', dtcs);

// 5. Stream live telemetry
const sub = await BlueDriver.addListener('telemetry', (event) => {
  console.log(
    `RPM: ${event.readings['010C']?.formatted} | Speed: ${event.readings['010D']?.formatted} (${event.cycleMs} ms)`,
  );
});

await BlueDriver.startPolling({
  pids: ['010C', '010D', '0105', '0104', '0111', '010B'],
  intervalMs: 100,
  combined: true,
});

// Later: stop polling & disconnect
await BlueDriver.stopPolling();
await sub.remove();
await BlueDriver.disconnect();
```

## Example App

The `example-app/` folder links directly to the plugin via `file:..` and provides an interactive dashboard to test scanning, connection, live telemetry, VIN/protocol info, DTCs, and raw commands.

## API

<docgen-index>

* [`isAvailable()`](#isavailable)
* [`checkPermissions()`](#checkpermissions)
* [`requestPermissions()`](#requestpermissions)
* [`scan(...)`](#scan)
* [`stopScan()`](#stopscan)
* [`connect(...)`](#connect)
* [`disconnect()`](#disconnect)
* [`getConnectionState()`](#getconnectionstate)
* [`setTimingMode(...)`](#settimingmode)
* [`getProtocol()`](#getprotocol)
* [`readPid(...)`](#readpid)
* [`readPids(...)`](#readpids)
* [`getSupportedPids()`](#getsupportedpids)
* [`readVehicleInfo()`](#readvehicleinfo)
* [`readDtcs(...)`](#readdtcs)
* [`clearDtcs(...)`](#cleardtcs)
* [`sendRawCommand(...)`](#sendrawcommand)
* [`startPolling(...)`](#startpolling)
* [`stopPolling()`](#stoppolling)
* [`addListener('deviceFound', ...)`](#addlistenerdevicefound-)
* [`addListener('connectionStateChanged', ...)`](#addlistenerconnectionstatechanged-)
* [`addListener('telemetry', ...)`](#addlistenertelemetry-)
* [`addListener('statusNotification', ...)`](#addlistenerstatusnotification-)
* [`addListener('debugLog', ...)`](#addlistenerdebuglog-)
* [`removeAllListeners()`](#removealllisteners)
* [`getPluginVersion()`](#getpluginversion)
* [Interfaces](#interfaces)
* [Type Aliases](#type-aliases)

</docgen-index>

<docgen-api>
<!--Update the source file JSDoc comments and rerun docgen to update the docs below-->

Capacitor plugin interface for interacting with BlueDriver Pro OBD-II Bluetooth Low Energy scan tools.

### isAvailable()

```typescript
isAvailable() => Promise<AvailabilityResult>
```

Check whether Bluetooth Low Energy is available and enabled on this device.

**Returns:** <code>Promise&lt;<a href="#availabilityresult">AvailabilityResult</a>&gt;</code>

--------------------


### checkPermissions()

```typescript
checkPermissions() => Promise<PermissionStatus>
```

Check Bluetooth permission status without prompting the user.

**Returns:** <code>Promise&lt;<a href="#permissionstatus">PermissionStatus</a>&gt;</code>

--------------------


### requestPermissions()

```typescript
requestPermissions() => Promise<PermissionStatus>
```

Request required Bluetooth runtime permissions (Android 12+ `BLUETOOTH_SCAN`/`BLUETOOTH_CONNECT`, Android &lt;=11 location, iOS CoreBluetooth).

**Returns:** <code>Promise&lt;<a href="#permissionstatus">PermissionStatus</a>&gt;</code>

--------------------


### scan(...)

```typescript
scan(options?: ScanOptions | undefined) => Promise<ScanResult>
```

Scan for nearby BlueDriver OBD-II adapters (`BlueDriv*` / `LSB2-*`).
Emits `deviceFound` events as adapters are discovered and resolves with the deduplicated list.

| Param         | Type                                                |
| ------------- | --------------------------------------------------- |
| **`options`** | <code><a href="#scanoptions">ScanOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#scanresult">ScanResult</a>&gt;</code>

--------------------


### stopScan()

```typescript
stopScan() => Promise<void>
```

Stop an active BLE scan immediately.

--------------------


### connect(...)

```typescript
connect(options?: ConnectOptions | undefined) => Promise<DeviceInfo>
```

Connect to a BlueDriver adapter, enable GATT notifications, trigger SMP Just Works pairing if needed,
open the receive credit window (`00 FF 7F`), and execute the full `LM` firmware initialization sequence.

| Param         | Type                                                      |
| ------------- | --------------------------------------------------------- |
| **`options`** | <code><a href="#connectoptions">ConnectOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#deviceinfo">DeviceInfo</a>&gt;</code>

--------------------


### disconnect()

```typescript
disconnect() => Promise<void>
```

Stop any active telemetry polling and disconnect from the BlueDriver adapter.

--------------------


### getConnectionState()

```typescript
getConnectionState() => Promise<ConnectionStateResult>
```

Return the current connection lifecycle state and active device metadata.

**Returns:** <code>Promise&lt;<a href="#connectionstateresult">ConnectionStateResult</a>&gt;</code>

--------------------


### setTimingMode(...)

```typescript
setTimingMode(options: TimingModeOptions) => Promise<void>
```

Switch the BlueDriver BGX13P response timing mode between `'fast'` (`LMX0`, ~45 ms/query) and `'exhaustive'` (`LMX1`, ~200 ms/query).

| Param         | Type                                                            |
| ------------- | --------------------------------------------------------------- |
| **`options`** | <code><a href="#timingmodeoptions">TimingModeOptions</a></code> |

--------------------


### getProtocol()

```typescript
getProtocol() => Promise<ProtocolInfo>
```

Query the active OBD-II vehicle protocol via `LMDP`.

**Returns:** <code>Promise&lt;<a href="#protocolinfo">ProtocolInfo</a>&gt;</code>

--------------------


### readPid(...)

```typescript
readPid(options: ReadPidOptions) => Promise<PidReading>
```

Read and decode a single OBD-II PID (for example `'010C'` for RPM or `'0142'` for ECU voltage).

| Param         | Type                                                      |
| ------------- | --------------------------------------------------------- |
| **`options`** | <code><a href="#readpidoptions">ReadPidOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#pidreading">PidReading</a>&gt;</code>

--------------------


### readPids(...)

```typescript
readPids(options: ReadPidsOptions) => Promise<ReadPidsResult>
```

Read and decode multiple Mode 01 PIDs, optionally using combined single-frame requests (up to 6 PIDs per request on CAN) with automatic fallback to serial polling.

| Param         | Type                                                        |
| ------------- | ----------------------------------------------------------- |
| **`options`** | <code><a href="#readpidsoptions">ReadPidsOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#readpidsresult">ReadPidsResult</a>&gt;</code>

--------------------


### getSupportedPids()

```typescript
getSupportedPids() => Promise<SupportedPidsResult>
```

Query the vehicle's Mode 01 supported PID bitmaps (`0100`, `0120`, `0140`, ...) and return all supported PIDs.

**Returns:** <code>Promise&lt;<a href="#supportedpidsresult">SupportedPidsResult</a>&gt;</code>

--------------------


### readVehicleInfo()

```typescript
readVehicleInfo() => Promise<VehicleInfoResult>
```

Read vehicle identification metadata including VIN (`0902`), ECU voltage (`0142`), and detected OBD-II protocol (`LMDP`).

**Returns:** <code>Promise&lt;<a href="#vehicleinforesult">VehicleInfoResult</a>&gt;</code>

--------------------


### readDtcs(...)

```typescript
readDtcs(options?: ReadDtcsOptions | undefined) => Promise<ReadDtcsResult>
```

Read stored (`03`), pending (`07`), and/or permanent (`0A`) Diagnostic Trouble Codes and decode them to standard SAE J2012 format.

| Param         | Type                                                        |
| ------------- | ----------------------------------------------------------- |
| **`options`** | <code><a href="#readdtcsoptions">ReadDtcsOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#readdtcsresult">ReadDtcsResult</a>&gt;</code>

--------------------


### clearDtcs(...)

```typescript
clearDtcs(options: ClearDtcsOptions) => Promise<ClearDtcsResult>
```

Clear Diagnostic Trouble Codes and reset emissions readiness monitors via OBD-II Mode `04`.
Requires `{ confirm: true }` to prevent accidental clearing.

| Param         | Type                                                          |
| ------------- | ------------------------------------------------------------- |
| **`options`** | <code><a href="#cleardtcsoptions">ClearDtcsOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#cleardtcsresult">ClearDtcsResult</a>&gt;</code>

--------------------


### sendRawCommand(...)

```typescript
sendRawCommand(options: RawCommandOptions) => Promise<RawCommandResult>
```

Send a raw ASCII command over the BlueDriver XOR-encoded credit-controlled BLE transport and await the `&gt;` prompt.

| Param         | Type                                                            |
| ------------- | --------------------------------------------------------------- |
| **`options`** | <code><a href="#rawcommandoptions">RawCommandOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#rawcommandresult">RawCommandResult</a>&gt;</code>

--------------------


### startPolling(...)

```typescript
startPolling(options: StartPollingOptions) => Promise<void>
```

Start a continuous live OBD-II telemetry polling loop that emits `telemetry` events.

| Param         | Type                                                                |
| ------------- | ------------------------------------------------------------------- |
| **`options`** | <code><a href="#startpollingoptions">StartPollingOptions</a></code> |

--------------------


### stopPolling()

```typescript
stopPolling() => Promise<void>
```

Stop the active live OBD-II telemetry polling loop.

--------------------


### addListener('deviceFound', ...)

```typescript
addListener(eventName: 'deviceFound', listenerFunc: (device: BlueDriverDevice) => void) => Promise<PluginListenerHandle>
```

Listen for newly discovered BlueDriver adapters during `scan()`.

| Param              | Type                                                                               |
| ------------------ | ---------------------------------------------------------------------------------- |
| **`eventName`**    | <code>'deviceFound'</code>                                                         |
| **`listenerFunc`** | <code>(device: <a href="#bluedriverdevice">BlueDriverDevice</a>) =&gt; void</code> |

**Returns:** <code>Promise&lt;<a href="#pluginlistenerhandle">PluginListenerHandle</a>&gt;</code>

--------------------


### addListener('connectionStateChanged', ...)

```typescript
addListener(eventName: 'connectionStateChanged', listenerFunc: (event: ConnectionStateEvent) => void) => Promise<PluginListenerHandle>
```

Listen for connection lifecycle transitions (`disconnected`, `scanning`, `connecting`, `initializing`, `ready`).

| Param              | Type                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------- |
| **`eventName`**    | <code>'connectionStateChanged'</code>                                                     |
| **`listenerFunc`** | <code>(event: <a href="#connectionstateevent">ConnectionStateEvent</a>) =&gt; void</code> |

**Returns:** <code>Promise&lt;<a href="#pluginlistenerhandle">PluginListenerHandle</a>&gt;</code>

--------------------


### addListener('telemetry', ...)

```typescript
addListener(eventName: 'telemetry', listenerFunc: (event: TelemetryEvent) => void) => Promise<PluginListenerHandle>
```

Listen for live OBD-II telemetry cycles emitted while polling is active.

| Param              | Type                                                                          |
| ------------------ | ----------------------------------------------------------------------------- |
| **`eventName`**    | <code>'telemetry'</code>                                                      |
| **`listenerFunc`** | <code>(event: <a href="#telemetryevent">TelemetryEvent</a>) =&gt; void</code> |

**Returns:** <code>Promise&lt;<a href="#pluginlistenerhandle">PluginListenerHandle</a>&gt;</code>

--------------------


### addListener('statusNotification', ...)

```typescript
addListener(eventName: 'statusNotification', listenerFunc: (event: StatusNotificationEvent) => void) => Promise<PluginListenerHandle>
```

Listen for raw bursts received on the BlueDriver `STATUS` GATT characteristic.

| Param              | Type                                                                                            |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| **`eventName`**    | <code>'statusNotification'</code>                                                               |
| **`listenerFunc`** | <code>(event: <a href="#statusnotificationevent">StatusNotificationEvent</a>) =&gt; void</code> |

**Returns:** <code>Promise&lt;<a href="#pluginlistenerhandle">PluginListenerHandle</a>&gt;</code>

--------------------


### addListener('debugLog', ...)

```typescript
addListener(eventName: 'debugLog', listenerFunc: (event: DebugLogEvent) => void) => Promise<PluginListenerHandle>
```

Listen for verbose TX/RX wire diagnostics when `debug: true` is passed to `connect()`.

| Param              | Type                                                                        |
| ------------------ | --------------------------------------------------------------------------- |
| **`eventName`**    | <code>'debugLog'</code>                                                     |
| **`listenerFunc`** | <code>(event: <a href="#debuglogevent">DebugLogEvent</a>) =&gt; void</code> |

**Returns:** <code>Promise&lt;<a href="#pluginlistenerhandle">PluginListenerHandle</a>&gt;</code>

--------------------


### removeAllListeners()

```typescript
removeAllListeners() => Promise<void>
```

Remove all registered listeners for this plugin.

--------------------


### getPluginVersion()

```typescript
getPluginVersion() => Promise<PluginVersionResult>
```

Return the native plugin version identifier.

**Returns:** <code>Promise&lt;<a href="#pluginversionresult">PluginVersionResult</a>&gt;</code>

--------------------


### Interfaces


#### AvailabilityResult

Result of checking Bluetooth Low Energy availability on the current platform.

| Prop            | Type                 | Description                                                                                           |
| --------------- | -------------------- | ----------------------------------------------------------------------------------------------------- |
| **`available`** | <code>boolean</code> | Whether BLE hardware and APIs are available on this device/browser.                                   |
| **`enabled`**   | <code>boolean</code> | Whether Bluetooth is currently powered on (always `true` when `available` on Web unless unavailable). |
| **`reason`**    | <code>string</code>  | Optional human-readable reason when `available` or `enabled` is `false`.                              |


#### PermissionStatus

Permission status returned by `checkPermissions()` and `requestPermissions()`.

| Prop            | Type                                                        | Description                                                                                     |
| --------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **`bluetooth`** | <code><a href="#permissionstate">PermissionState</a></code> | Bluetooth permission state (`'granted'`, `'denied'`, `'prompt'`, or `'prompt-with-rationale'`). |


#### ScanResult

Result returned when a BLE scan completes.

| Prop          | Type                            | Description                                          |
| ------------- | ------------------------------- | ---------------------------------------------------- |
| **`devices`** | <code>BlueDriverDevice[]</code> | Deduplicated list of discovered BlueDriver adapters. |


#### BlueDriverDevice

Discovered or bonded BlueDriver OBD-II adapter.

| Prop           | Type                 | Description                                                                                                              |
| -------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **`deviceId`** | <code>string</code>  | Platform-specific device identifier (CoreBluetooth UUID on iOS, MAC address on Android, Web Bluetooth device ID on Web). |
| **`name`**     | <code>string</code>  | Advertised BLE name (typically starts with `BlueDriv` or `LSB2-`).                                                       |
| **`rssi`**     | <code>number</code>  | Received signal strength indicator in dBm, if available from an active BLE scan.                                         |
| **`bonded`**   | <code>boolean</code> | Whether the device was already bonded/paired with the host OS.                                                           |


#### ScanOptions

Options for scanning for nearby BlueDriver adapters.

| Prop                | Type                 | Description                                                            | Default           |
| ------------------- | -------------------- | ---------------------------------------------------------------------- | ----------------- |
| **`timeoutMs`**     | <code>number</code>  | Maximum scan duration in milliseconds before automatically stopping.   | <code>8000</code> |
| **`includeBonded`** | <code>boolean</code> | Include previously bonded/connected BlueDriver adapters in the result. | <code>true</code> |


#### DeviceInfo

Metadata for an initialized BlueDriver session.

| Prop               | Type                                                                  | Description                                                                                         |
| ------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **`deviceId`**     | <code>string</code>                                                   | Connected device identifier.                                                                        |
| **`name`**         | <code>string</code>                                                   | Advertised device name.                                                                             |
| **`model`**        | <code>string</code>                                                   | Device Information Service model number string (GATT characteristic `0x2A24`), when available.      |
| **`firmware`**     | <code>string</code>                                                   | Device Information Service firmware revision string (GATT characteristic `0x2A26`), when available. |
| **`osapiVersion`** | <code>string</code>                                                   | Firmware overlay identity reported by `LMI` (for example `OSAPI v2.60`), when available.            |
| **`protocolCode`** | <code>string</code>                                                   | Auto-detected OBD-II protocol code reported by `LMDP` (`'0'`–`'9'`, `'A'`).                         |
| **`protocolName`** | <code>string</code>                                                   | Human-readable OBD-II protocol description for `protocolCode`.                                      |
| **`timingMode`**   | <code><a href="#bluedrivertimingmode">BlueDriverTimingMode</a></code> | Active adapter timing mode (`'fast'` or `'exhaustive'`).                                            |


#### ConnectOptions

Options for connecting to and initializing a BlueDriver adapter.

| Prop             | Type                                                                  | Description                                                                                                                                                            | Default             |
| ---------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| **`deviceId`**   | <code>string</code>                                                   | Specific `deviceId` returned by `scan()`. When omitted, the plugin connects to the first bonded or discovered BlueDriver adapter (or opens the browser picker on Web). |                     |
| **`timeoutMs`**  | <code>number</code>                                                   | Connection and scan timeout in milliseconds.                                                                                                                           | <code>15000</code>  |
| **`timingMode`** | <code><a href="#bluedrivertimingmode">BlueDriverTimingMode</a></code> | Initial adapter timing mode applied at the end of initialization.                                                                                                      | <code>'fast'</code> |
| **`debug`**      | <code>boolean</code>                                                  | Emit verbose TX/RX wire diagnostics through the `debugLog` event listener.                                                                                             | <code>false</code>  |


#### ConnectionStateResult

Current connection state payload.

| Prop         | Type                                                                            | Description                                            |
| ------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------ |
| **`state`**  | <code><a href="#bluedriverconnectionstate">BlueDriverConnectionState</a></code> | Current lifecycle state.                               |
| **`device`** | <code><a href="#deviceinfo">DeviceInfo</a></code>                               | Active device metadata when connected and initialized. |


#### TimingModeOptions

Options for switching BlueDriver response timing mode.

| Prop       | Type                                                                  | Description                                                       |
| ---------- | --------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **`mode`** | <code><a href="#bluedrivertimingmode">BlueDriverTimingMode</a></code> | Target timing mode: `'fast'` (`LMX0`) or `'exhaustive'` (`LMX1`). |


#### ProtocolInfo

Detected OBD-II vehicle protocol metadata from `LMDP`.

| Prop              | Type                | Description                                                                              |
| ----------------- | ------------------- | ---------------------------------------------------------------------------------------- |
| **`code`**        | <code>string</code> | Single-character OBD-II protocol identifier (`'0'`–`'9'`, `'A'`).                        |
| **`name`**        | <code>string</code> | Human-readable protocol description (for example `ISO 15765-4 / CAN 11-bit / 500 kbps`). |
| **`rawResponse`** | <code>string</code> | Raw cleaned response returned by `LMDP`.                                                 |


#### PidReading

Decoded OBD-II PID measurement.

| Prop              | Type                 | Description                                                                                  |
| ----------------- | -------------------- | -------------------------------------------------------------------------------------------- |
| **`pid`**         | <code>string</code>  | Normalized uppercase 4-character PID string (for example `'010C'`).                          |
| **`name`**        | <code>string</code>  | Human-readable PID name (for example `'Engine RPM'`).                                        |
| **`rawHex`**      | <code>string</code>  | Concatenated uppercase hex payload bytes for this PID (excluding echoed mode/PID prefix).    |
| **`value`**       | <code>number</code>  | Decoded numeric value when a formula is known for this PID and valid data was received.      |
| **`unit`**        | <code>string</code>  | Engineering unit for `value` (for example `'RPM'`, `'km/h'`, `'°C'`, `'%'`, `'kPa'`, `'V'`). |
| **`formatted`**   | <code>string</code>  | Formatted human-readable value (for example `'2450 RPM'`).                                   |
| **`valid`**       | <code>boolean</code> | Whether the ECU returned a valid data payload for this PID.                                  |
| **`roundTripMs`** | <code>number</code>  | Round-trip latency in milliseconds (for single-PID reads).                                   |
| **`timestamp`**   | <code>number</code>  | Unix epoch timestamp in milliseconds when the reading was decoded.                           |


#### ReadPidOptions

Options for reading a single OBD-II PID.

| Prop            | Type                | Description                                                                                                                    | Default           |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| **`pid`**       | <code>string</code> | 4-character hex OBD-II Mode + PID string (for example `'010C'` for RPM, `'010D'` for speed, `'0105'` for coolant temperature). |                   |
| **`timeoutMs`** | <code>number</code> | Maximum time in milliseconds to wait for the response.                                                                         | <code>2500</code> |


#### ReadPidsResult

Result of reading multiple Mode 01 PIDs.

| Prop                      | Type                                                                                          | Description                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **`readings`**            | <code><a href="#record">Record</a>&lt;string, <a href="#pidreading">PidReading</a>&gt;</code> | Decoded readings keyed by normalized uppercase PID (for example `'010C'`). |
| **`usedCombinedRequest`** | <code>boolean</code>                                                                          | Whether a combined multi-PID frame succeeded for this read.                |
| **`cycleMs`**             | <code>number</code>                                                                           | Total elapsed duration for the batch in milliseconds.                      |
| **`timestamp`**           | <code>number</code>                                                                           | Unix epoch timestamp in milliseconds when the batch finished.              |


#### ReadPidsOptions

Options for reading multiple Mode 01 PIDs.

| Prop            | Type                  | Description                                                                                                                                                               | Default           |
| --------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| **`pids`**      | <code>string[]</code> | Array of 4-character Mode 01 PID strings (for example `['010C', '010D', '0105']`).                                                                                        |                   |
| **`combined`**  | <code>boolean</code>  | Attempt combined multi-PID Mode 01 requests (up to 6 PIDs per OBD frame on CAN vehicles), automatically falling back to tight serial polling when unsupported by the ECU. | <code>true</code> |
| **`timeoutMs`** | <code>number</code>   | Per-request timeout in milliseconds.                                                                                                                                      | <code>2500</code> |


#### SupportedPidsResult

Result of querying the ECU's Mode 01 supported PID bitmaps (`0100`, `0120`, ...).

| Prop          | Type                                                            | Description                                                                                                        |
| ------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **`pids`**    | <code>string[]</code>                                           | Sorted list of supported 4-character uppercase Mode 01 PIDs (for example `['0101', '0104', '0105', '010C', ...]`). |
| **`bitmaps`** | <code><a href="#record">Record</a>&lt;string, string&gt;</code> | Raw bitmap responses keyed by query PID (`'0100'`, `'0120'`, etc.).                                                |


#### VehicleInfoResult

Vehicle identification and basic electrical/protocol metadata.

| Prop           | Type                                                  | Description                                                                                       |
| -------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **`vin`**      | <code>string</code>                                   | 17-character Vehicle Identification Number decoded from Mode `0902`, if supported by the vehicle. |
| **`voltage`**  | <code>number</code>                                   | Control module / battery voltage in Volts from PID `0142`, if supported.                          |
| **`protocol`** | <code><a href="#protocolinfo">ProtocolInfo</a></code> | Detected OBD-II protocol metadata from `LMDP`.                                                    |
| **`device`**   | <code><a href="#deviceinfo">DeviceInfo</a></code>     | Connected BlueDriver adapter metadata.                                                            |


#### ReadDtcsResult

Result of reading Diagnostic Trouble Codes.

| Prop               | Type                                                                                                                          | Description                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| **`dtcs`**         | <code>DiagnosticTroubleCode[]</code>                                                                                          | All decoded DTCs across the requested categories. |
| **`rawResponses`** | <code><a href="#partial">Partial</a>&lt;<a href="#record">Record</a>&lt;<a href="#dtctype">DtcType</a>, string&gt;&gt;</code> | Raw cleaned responses keyed by DTC category.      |


#### DiagnosticTroubleCode

Decoded SAE J2012 Diagnostic Trouble Code (DTC).

| Prop         | Type                                                          | Description                                                                                           |
| ------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **`code`**   | <code>string</code>                                           | Standard 5-character SAE J2012 code (for example `'P0300'`, `'C0035'`, `'B0100'`, `'U0100'`).         |
| **`type`**   | <code><a href="#dtctype">DtcType</a></code>                   | DTC category (`'stored'`, `'pending'`, or `'permanent'`).                                             |
| **`system`** | <code>'powertrain' \| 'chassis' \| 'body' \| 'network'</code> | Subsystem derived from the leading character (`'powertrain'`, `'chassis'`, `'body'`, or `'network'`). |
| **`rawHex`** | <code>string</code>                                           | Raw 4-character hex representation of the two DTC bytes.                                              |


#### ReadDtcsOptions

Options for reading Diagnostic Trouble Codes.

| Prop                      | Type                   | Description                                                                                                              | Default                                         |
| ------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| **`types`**               | <code>DtcType[]</code> | DTC categories to query.                                                                                                 | <code>['stored', 'pending', 'permanent']</code> |
| **`useExhaustiveTiming`** | <code>boolean</code>   | Temporarily switch to `'exhaustive'` (`LMX1`) timing while scanning DTCs and restore the previous timing mode afterward. | <code>true</code>                               |
| **`timeoutMs`**           | <code>number</code>    | Per-mode command timeout in milliseconds.                                                                                | <code>8000</code>                               |


#### ClearDtcsResult

Result of sending OBD-II Mode `04` clear diagnostic information.

| Prop              | Type                 | Description                                                   |
| ----------------- | -------------------- | ------------------------------------------------------------- |
| **`cleared`**     | <code>boolean</code> | Whether the ECU acknowledged the clear request without error. |
| **`rawResponse`** | <code>string</code>  | Raw cleaned response returned by Mode `04`.                   |


#### ClearDtcsOptions

Options for clearing stored and pending DTCs via OBD-II Mode `04`.

| Prop            | Type                | Description                                                                                                                                                 | Default           |
| --------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| **`confirm`**   | <code>true</code>   | Explicit safety confirmation required before sending Mode `04`, which clears MIL/check-engine light, DTCs, freeze frames, and emissions readiness monitors. |                   |
| **`timeoutMs`** | <code>number</code> | Command timeout in milliseconds.                                                                                                                            | <code>6000</code> |


#### RawCommandResult

Result of a raw BlueDriver transport command.

| Prop                  | Type                                                                      | Description                                                                                           |
| --------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **`command`**         | <code>string</code>                                                       | Normalized uppercase command that was transmitted.                                                    |
| **`rawResponse`**     | <code>string</code>                                                       | Raw XOR-decoded ASCII response including carriage returns and the trailing `&gt;` prompt if received. |
| **`cleanedResponse`** | <code>string</code>                                                       | Whitespace-normalized response with `&gt;` prompt stripped.                                           |
| **`complete`**        | <code>boolean</code>                                                      | Whether the ELM327 `&gt;` completion prompt was received before timeout.                              |
| **`classification`**  | <code><a href="#responseclassification">ResponseClassification</a></code> | High-level response classification.                                                                   |
| **`roundTripMs`**     | <code>number</code>                                                       | Command round-trip duration in milliseconds.                                                          |
| **`fragments`**       | <code>number</code>                                                       | Number of BLE DATA notification fragments received for this response.                                 |


#### RawCommandOptions

Options for sending a raw ASCII command over the BlueDriver XOR/credit transport.

| Prop            | Type                | Description                                                                                                                                                                                                                                                                                                         | Default           |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| **`command`**   | <code>string</code> | ASCII OBD-II or BlueDriver `LM*` command without trailing carriage return (for example `'010C'`, `'03'`, `'0902'`, `'LMDP'`). Note: Sending generic ELM327 reset commands such as `ATZ` or `ATE0` after `LM` initialization can disrupt the BGX13P firmware state and cause subsequent queries to return `NO DATA`. |                   |
| **`timeoutMs`** | <code>number</code> | Maximum time in milliseconds to wait for the `&gt;` prompt terminator.                                                                                                                                                                                                                                              | <code>4000</code> |


#### StartPollingOptions

Options for starting continuous live OBD-II telemetry polling.

| Prop             | Type                  | Description                                                                                                                                                                   | Default           |
| ---------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| **`pids`**       | <code>string[]</code> | Mode 01 PIDs to poll continuously (for example `['010C', '010D', '0105', '0104', '0111', '010B']`).                                                                           |                   |
| **`intervalMs`** | <code>number</code>   | Minimum delay in milliseconds between completed polling cycles. Set to `0` for maximum refresh rate.                                                                          | <code>100</code>  |
| **`combined`**   | <code>boolean</code>  | Attempt combined multi-PID Mode 01 requests (up to 6 PIDs per request on CAN) with automatic sticky fallback to serial polling if the ECU returns incomplete combined frames. | <code>true</code> |
| **`timeoutMs`**  | <code>number</code>   | Per-request timeout in milliseconds.                                                                                                                                          | <code>1500</code> |


#### PluginListenerHandle

| Prop         | Type                                      |
| ------------ | ----------------------------------------- |
| **`remove`** | <code>() =&gt; Promise&lt;void&gt;</code> |


#### ConnectionStateEvent

Event payload emitted when the connection lifecycle state changes.

| Prop         | Type                                                                            | Description                                                        |
| ------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **`state`**  | <code><a href="#bluedriverconnectionstate">BlueDriverConnectionState</a></code> | New connection state.                                              |
| **`device`** | <code><a href="#deviceinfo">DeviceInfo</a></code>                               | Connected device metadata when in `'ready'` state.                 |
| **`reason`** | <code>string</code>                                                             | Optional diagnostic reason (for example on unexpected disconnect). |


#### TelemetryEvent

Live telemetry event emitted during continuous polling.

| Prop                      | Type                                                                                          | Description                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **`readings`**            | <code><a href="#record">Record</a>&lt;string, <a href="#pidreading">PidReading</a>&gt;</code> | Latest decoded PID readings keyed by uppercase PID string.  |
| **`cycleMs`**             | <code>number</code>                                                                           | Elapsed time for this polling cycle in milliseconds.        |
| **`usedCombinedRequest`** | <code>boolean</code>                                                                          | Whether combined multi-PID framing was used for this cycle. |
| **`timestamp`**           | <code>number</code>                                                                           | Unix epoch timestamp in milliseconds.                       |


#### StatusNotificationEvent

Event payload emitted when the BlueDriver `STATUS` characteristic sends a burst.

| Prop            | Type                | Description                                                    |
| --------------- | ------------------- | -------------------------------------------------------------- |
| **`hex`**       | <code>string</code> | Uppercase hex string of the raw status characteristic payload. |
| **`timestamp`** | <code>number</code> | Unix epoch timestamp in milliseconds.                          |


#### DebugLogEvent

Event payload emitted when `debug: true` is enabled during `connect()`.

| Prop            | Type                                          | Description                                 |
| --------------- | --------------------------------------------- | ------------------------------------------- |
| **`direction`** | <code>'warn' \| 'info' \| 'tx' \| 'rx'</code> | Direction or source of the debug log entry. |
| **`message`**   | <code>string</code>                           | Human-readable debug message.               |
| **`wireHex`**   | <code>string</code>                           | Optional raw wire hex payload.              |
| **`timestamp`** | <code>number</code>                           | Unix epoch timestamp in milliseconds.       |


#### PluginVersionResult

Plugin version payload.

| Prop          | Type                | Description                                                 |
| ------------- | ------------------- | ----------------------------------------------------------- |
| **`version`** | <code>string</code> | Version identifier returned by the platform implementation. |


### Type Aliases


#### PermissionState

<code>'prompt' | 'prompt-with-rationale' | 'granted' | 'denied'</code>


#### BlueDriverTimingMode

Adapter-side OBD-II response timing mode supported by the BlueDriver BGX13P firmware.

- `'fast'` (`LMX0`): Returns as soon as the ECU responds (~45 ms/query). Recommended for live telemetry polling.
- `'exhaustive'` (`LMX1`): Waits the full ~200 ms window per query for complete multi-ECU/monitor responses. Recommended for DTC and freeze-frame scans.

<code>'fast' | 'exhaustive'</code>


#### BlueDriverConnectionState

Connection lifecycle state for the BlueDriver BLE session.

<code>'disconnected' | 'scanning' | 'connecting' | 'initializing' | 'ready'</code>


#### Record

Construct a type with a set of properties K of type T

<code>{ [P in K]: T; }</code>


#### DtcType

OBD-II diagnostic trouble code (DTC) category.

<code>'stored' | 'pending' | 'permanent'</code>


#### Partial

Make all properties in T optional

<code>{ [P in keyof T]?: T[P]; }</code>


#### ResponseClassification

Response classification produced by the BlueDriver transport parser.

<code>'complete' | 'no_data' | 'error' | 'timeout'</code>

</docgen-api>
