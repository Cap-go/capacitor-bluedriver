# @capgo/capacitor-bluedriver

<a href="https://capgo.app/?ref=plugin_bluedriver"><img src="https://capgo.app/readme-banner.svg?repo=Cap-go/capacitor-bluedriver" alt="Capgo - Build Capacitor apps with AI, ship updates instantly" /></a>

<div align="center">
  <p><b>Capgo</b>: push fixes to your Capacitor users in minutes, build signed iOS and Android apps without a Mac, and roll back in one click.</p>
  <h2><a href="https://capgo.app/register/?ref=plugin_bluedriver">➡️ Get started for free</a></h2>
  <p>14-day unlimited free trial. No credit card required</p>
</div>

> 🤖 **Building with an AI coding agent?** Install [Capgo skills](https://capgo.app/skills/?ref=plugin_bluedriver) so Claude Code, Codex, Cursor, Copilot, or Gemini CLI know how to install and use `@capgo/capacitor-bluedriver` in your Capacitor app: `npx skills add Cap-go/capgo-skills`. Then ask your agent: *"Add @capgo/capacitor-bluedriver to my Capacitor app and wire it up."* [Agent setup guides](https://capgo.app/agents/?ref=plugin_bluedriver) · [Hosted MCP](https://capgo.app/docs/ai/mcp/?ref=plugin_bluedriver)

**Capacitor OBD-II Bluetooth Low Energy (BLE) plugin for the BlueDriver Pro Scan Tool** on **iOS**, **Android**, and **Web** (Web Bluetooth). Connect directly to BlueDriver OBD2 adapters from Ionic, React, Vue, Angular, or vanilla Capacitor apps to read and clear Check Engine Light trouble codes (DTCs), check smog / emissions readiness, detect recently cleared codes, pull freeze frame snapshots, run Mode 06 misfire diagnostics, decode VINs and ECU calibration verification numbers (CVN), test battery & alternator voltage, and stream real-time vehicle telemetry.

> **Independent Interoperability Notice:** Built from publicly documented BlueDriver BLE wire behavior (Silicon Labs BGX13P + ELM327) for open automotive diagnostics and interoperability. Not affiliated with or endorsed by Lemur Vehicle Monitors / BlueDriver.

## Why `@capgo/capacitor-bluedriver`?

Purpose-built for **automotive apps, repair shops, auto-parts diagnostic counters, fleet management, motorsport telemetry, and used-car pre-purchase inspections**:

- **Native CoreBluetooth (iOS), BluetoothGatt (Android), and Web Bluetooth (Chromium)** — Zero third-party native BLE dependencies; ships with Swift Package Manager (SPM) and CocoaPods support.
- **Complete BlueDriver Pro BLE wire stack** — Automatic `BlueDriv*` / `LSB2-*` adapter discovery, BLE SMP Just Works pairing trigger (`12e868e7-c926-4906-96c8-a7ee81d4b1b3`), symmetric XOR (`0x26`) framing, immediate native per-fragment flow-control ACKs (`01 <len> 00`), 9-step `LM` firmware initialization with cold-start retry, and strictly serialized command queueing so ELM327 queries never collide.
- **One-shot full vehicle health & inspection report (`runFullScan()`)** — Automatically switches to exhaustive `LMX1` timing, collects VIN + ISO 3779 decode, ECU calibration IDs & CVNs, odometer, smog readiness & tamper checks, stored/pending/permanent DTCs with descriptions, freeze frame snapshot, optional Mode `06` tests, and battery/alternator voltage check, then restores fast `LMX0` polling and outputs a 0–100 `healthScore` and customer-ready summary.
- **Smog check & cleared-code tamper detection (`readReadiness()`)** — Reads Check Engine Light (MIL) status, confirmed DTC count, all 11 Spark & Diesel I/M readiness monitors (`0101` / `0141`), plus distance, warm-up cycles, and minutes since codes were last cleared (`0121`, `0130`, `0131`, `014D`, `014E`) to catch recently reset check-engine lights before a trade-in or used-car purchase.
- **Check Engine Light & SAE J2012 DTC reader/clearer (`readDtcs()`, `clearDtcs()`)** — Reads stored (`03`), pending (`07`), and permanent (`0A`) powertrain (`P`), chassis (`C`), body (`B`), and network (`U`) codes enriched with 180+ built-in human-readable descriptions, severity ratings, and diagnostic categories, plus guarded Mode `04` clearing (`{ confirm: true }`).
- **Mode `02` freeze frame & Mode `06` on-board monitor diagnostics (`readFreezeFrame()`, `readOnBoardMonitors()`)** — Pull the triggering fault code (`020200`) and exact engine snapshot recorded when a DTC set, plus CAN Mode `06` pass/fail thresholds (including per-cylinder misfire counts, O2 sensors, catalyst efficiency, and EVAP leak tests) to spot failing components before the Check Engine Light illuminates.
- **VIN decoder, ECU anti-tamper & odometer (`readVehicleInfo()`, `readCalibrationInfo()`)** — Reads Mode `0902` VIN with built-in ISO 3779 decoding (WMI, region, model year, check digit verification), Mode `0904` CALID, Mode `0906` CVN checksums (tune/flash detection), Mode `090A` ECU Name, PID `01A6` ECU Odometer, PID `011C` OBD Standard, and PID `0151` Fuel Type.
- **Battery & alternator charging test (`runBatteryCheck()`)** — Samples ECU control module voltage (`0142`) and engine RPM (`010C`) over a configurable window to report min/avg/max voltage, voltage ripple, resting battery health, and alternator charging health.
- **High-speed live OBD-II telemetry streaming (`startPolling()`)** — 45+ Mode `01` PID decoders (RPM, vehicle speed, coolant temperature, intake air temp, engine load, throttle position, fuel level, MAP, MAF, short/long-term fuel trims, timing advance, oil temp, fuel rail pressure, torque, ECU voltage) with combined multi-PID CAN requests (up to 6 PIDs per round-trip), automatic sticky fallback to tight serial polling, and ~45 ms/query fast timing (`LMX0`).
- **Raw OBD-II & `LM*` command passthrough (`sendRawCommand()`)** — Send custom ASCII commands over the XOR-encoded credit-controlled BlueDriver transport.

## Supported OBD-II Diagnostic Capabilities

| Feature | OBD-II / BlueDriver Commands | Plugin Method | Typical Use Case |
| --- | --- | --- | --- |
| Full Vehicle Inspection Report | `LMX1`, `0101`, `03`/`07`/`0A`, `02`, `09`, `0142` | `runFullScan()` | Auto parts counter scan, service intake, pre-purchase inspection |
| Check Engine Light & DTCs | Mode `03`, `07`, `0A`, `04` | `readDtcs()`, `clearDtcs()` | Read stored/pending/permanent fault codes + descriptions; clear MIL |
| Smog Check & Cleared-Code Tamper Check | `0101`, `0141`, `0121`, `0130`, `0131`, `014D`, `014E` | `readReadiness()` | Emissions readiness monitors + recently-cleared DTC detection |
| Freeze Frame Engine Snapshot | Mode `02` (`020200` + engine PIDs) | `readFreezeFrame()` | Exact RPM, speed, temp, load & fuel trims when DTC triggered |
| On-Board Monitor & Misfire Tests | Mode `06` (`0600`–`06E0`, `06XX`) | `readOnBoardMonitors()` | Per-cylinder misfire counts, O2/catalyst/EVAP pass-fail thresholds |
| VIN, Odometer, Fuel & OBD Standard | `0902`, `01A6`, `011C`, `0151`, `0142`, `LMDP` | `readVehicleInfo()` | Auto-identify vehicle year/region/protocol & ECU odometer |
| ECU Calibration & Tune Verification | `0904` (CALID), `0906` (CVN), `090A` (ECU Name) | `readCalibrationInfo()` | Verify factory ECU software revision & detect aftermarket tunes |
| Battery & Alternator Health Check | `0142` + `010C` multi-sample | `runBatteryCheck()` | Resting battery voltage, charging output & voltage ripple check |
| Live Sensor Telemetry & Gauges | Mode `01` (45+ PIDs, multi-PID CAN) | `readPid()`, `readPids()`, `startPolling()` | Real-time RPM, speed, coolant, throttle, MAP, MAF, fuel trims |
| Supported PID Discovery | `0100`, `0120`, `0140`, `0160`, `0180`, `01A0`, `01C0` | `getSupportedPids()` | Dynamically adapt dashboard to vehicle-supported sensors |
| Adapter Timing & Raw Commands | `LMX0`, `LMX1`, `LMDP`, custom ASCII | `setTimingMode()`, `sendRawCommand()` | Switch fast (~45 ms) vs exhaustive (~200 ms) mode; custom queries |

## Built and maintained with AI

We build, improve and fix our plugins with heavy use of AI, so issues usually get fixed in under a day and pull requests get feedback the same day. A human still reviews, tests and merges 50+ pull requests daily.

- Most plugin issues get a fix pull request the same day, often within a couple of hours, and are usually resolved in one to two days.
- Every pull request goes through our AI review system, usually within minutes.
- Our AI pre-checks tests, code review, conventions and security, then a human reviews, tests and merges.
- A human, Martin, reviews, tests and merges 50+ pull requests every day.
- In the last 90 days, 95% of plugin issues were resolved.

[Learn more about how we build with AI](https://capgo.app/docs/plugins/ai-engineering/)

## Documentation

The most complete doc is available here: https://capgo.app/docs/plugins/bluedriver/

## Compatibility

| Plugin version | Capacitor compatibility | Maintained |
| -------------- | ----------------------- | ---------- |
| v9.\*.\*       | v9.\*.\*                | ✅         |
| v8.\*.\*       | v8.\*.\*                | On demand  |

> **Note:** The major version of this plugin follows the major version of Capacitor. New plugins target Capacitor 9 first (`9.0.0`).

## Install

You can use our AI-Assisted Setup to install the plugin. Add the Capgo skills to your AI tool using the following command:

```bash
npx skills add https://github.com/cap-go/capacitor-skills --skill capacitor-plugins
```

Then use the following prompt:

```text
Use the `capacitor-plugins` skill from `cap-go/capacitor-skills` to install the `@capgo/capacitor-bluedriver` plugin in my project.
```

If you prefer Manual Setup, install the plugin by running the following commands and follow the platform-specific instructions below:

```bash
npm install @capgo/capacitor-bluedriver
npx cap sync
```

## Platform Setup

### iOS

Add the Bluetooth usage description to `ios/App/App/Info.plist`:

```xml
<key>NSBluetoothAlwaysUsageDescription</key>
<string>This app uses Bluetooth to connect to your BlueDriver OBD-II vehicle scanner.</string>
```

### Android

The plugin manifest automatically declares Android 12+ (`BLUETOOTH_SCAN` with `neverForLocation`, `BLUETOOTH_CONNECT`) and Android 11 and below (`BLUETOOTH`, `BLUETOOTH_ADMIN`, `ACCESS_FINE_LOCATION`) permissions. Call `await BlueDriver.requestPermissions()` before scanning or connecting.

### Web

Works in Chromium-based browsers (Chrome, Edge, Opera) over HTTPS or `localhost` via the Web Bluetooth API. Trigger `scan()` or `connect()` from a user gesture (click handler).

## Hardware & Protocol Notes

- Plug the **BlueDriver Pro Scan Tool** into the vehicle's OBD-II port with **ignition / ACC ON**.
- Close the official BlueDriver app and any other BLE scanner — the adapter supports only one active BLE connection at a time.
- Avoid sending `ATZ` or `ATE0` via `sendRawCommand()` after connecting: the BGX13P firmware intercepts standard ELM reset commands and can cause subsequent queries to return `NO DATA` until reconnected.
- **Supported OBD-II vehicle protocols (`LMDP`):** SAE J1850 PWM, SAE J1850 VPW, ISO 9141-2, ISO 14230-4 KWP2000 (5-baud & fast init), ISO 15765-4 CAN (11-bit & 29-bit at 250/500 kbps), and SAE J1939 CAN.
- **Scope boundary:** Standard SAE J1979 OBD-II modes (`01`, `02`, `03`, `04`, `06`, `07`, `09`, `0A`) are mapped with structured decoders. OEM-proprietary enhanced modules (ABS, SRS/Airbag, TPMS, Transmission, Body/BCM) and bi-directional service resets vary by make/model/year and are not bundled; advanced callers can still transmit verified commands via `sendRawCommand()`.

## Usage

### 1. Connect & Run a One-Shot Full Customer Diagnostic Report

```typescript
import { BlueDriver } from '@capgo/capacitor-bluedriver';

const availability = await BlueDriver.isAvailable();
if (!availability.available || !availability.enabled) {
  throw new Error(availability.reason ?? 'Bluetooth unavailable');
}

await BlueDriver.requestPermissions();
const adapter = await BlueDriver.connect({ timingMode: 'fast' });
console.log(`Connected to ${adapter.name} — ${adapter.protocolName}`);

// Complete inspection report (VIN, calibration/CVN, smog readiness, DTCs, freeze frame, battery)
const report = await BlueDriver.runFullScan({
  freezeFrame: 'auto',
  includeMode06: false,
  includeBatteryCheck: true,
  includeCalibration: true,
});

console.log(`Health Score: ${report.healthScore}/100 — ${report.summary}`);
console.log('VIN:', report.vehicle.vin, 'Model Year:', report.vehicle.vinDetails?.modelYear);
console.log('Smog Ready:', report.readiness.smogReady, 'Recently Cleared?', report.readiness.recentlyClearedSuspected);
console.log(
  'DTCs:',
  report.dtcs.map((d) => `${d.code} (${d.type}): ${d.description}`),
);
console.log('Battery:', report.battery?.status, report.battery?.recommendation);
```

### 2. Smog Readiness, Freeze Frame & Mode 06 Misfire / Monitor Checks

```typescript
const readiness = await BlueDriver.readReadiness({ includeCounters: true });
if (!readiness.smogReady) {
  console.log('Incomplete monitors:', readiness.incompleteMonitors);
}

const freezeFrame = await BlueDriver.readFreezeFrame();
if (freezeFrame.available) {
  console.log('Fault DTC:', freezeFrame.triggeringDtc?.code, freezeFrame.readings['020C00']?.formatted);
}

const mode06 = await BlueDriver.readOnBoardMonitors();
console.log('Failed Mode 06 tests:', mode06.failedTests);
```

### 3. Live Real-Time Telemetry Polling

```typescript
const sub = await BlueDriver.addListener('telemetry', (event) => {
  console.log(
    `RPM ${event.readings['010C']?.formatted} | Speed ${event.readings['010D']?.formatted} | Coolant ${event.readings['0105']?.formatted} (${event.cycleMs} ms)`,
  );
});

await BlueDriver.startPolling({
  pids: ['010C', '010D', '0105', '0104', '0111', '010B'],
  intervalMs: 100,
  combined: true,
});

// Stop polling & disconnect when done
await BlueDriver.stopPolling();
await sub.remove();
await BlueDriver.disconnect();
```

## Example App

The `example-app/` directory links directly to the plugin via `file:..` and ships a ready-to-run diagnostic UI covering Full Scan, Smog Readiness, DTCs, Freeze Frame, Mode 06 Monitors, Battery/Alternator Test, ECU CALID/CVN, Live Telemetry, and Raw Commands.

<!-- capgo-related-plugins:start -->
## Related Capgo Plugins

### Need more features? Full-suite Capgo plugins

This plugin is a focused, lightweight package. If you need a broader native feature set in one plugin:

- [`@capgo/capacitor-bluetooth-low-energy`](https://github.com/Cap-go/capacitor-bluetooth-low-energy) ([docs](https://capgo.app/docs/plugins/bluetooth-low-energy/)) — Need more than Bluetooth Low Energy communication with BlueDriver Pro OBD-II automotive scan tools? `@capgo/capacitor-bluetooth-low-energy` includes this plus General-purpose BLE GATT access for any peripheral device.

<!-- capgo-related-plugins:end -->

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
* [`readCalibrationInfo()`](#readcalibrationinfo)
* [`readReadiness(...)`](#readreadiness)
* [`readFreezeFrame(...)`](#readfreezeframe)
* [`readOnBoardMonitors(...)`](#readonboardmonitors)
* [`runBatteryCheck(...)`](#runbatterycheck)
* [`runFullScan(...)`](#runfullscan)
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

Read vehicle identification metadata including VIN (`0902`), ISO 3779 VIN decode, ECU voltage (`0142`),
ECU odometer (`01A6`), OBD standard (`011C`), fuel type (`0151`), and detected OBD-II protocol (`LMDP`).

**Returns:** <code>Promise&lt;<a href="#vehicleinforesult">VehicleInfoResult</a>&gt;</code>

--------------------


### readCalibrationInfo()

```typescript
readCalibrationInfo() => Promise<CalibrationInfoResult>
```

Read Mode `09` ECU calibration IDs (`0904`), Calibration Verification Numbers (`0906`), and ECU name (`090A`).

**Returns:** <code>Promise&lt;<a href="#calibrationinforesult">CalibrationInfoResult</a>&gt;</code>

--------------------


### readReadiness(...)

```typescript
readReadiness(options?: ReadReadinessOptions | undefined) => Promise<ReadinessStatus>
```

Read Smog / I/M emissions readiness monitors (`0101`, `0141`), Check Engine Light (MIL) status,
and cleared-code tamper indicators (`0121`, `0130`, `0131`, `014D`, `014E`).

| Param         | Type                                                                  |
| ------------- | --------------------------------------------------------------------- |
| **`options`** | <code><a href="#readreadinessoptions">ReadReadinessOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#readinessstatus">ReadinessStatus</a>&gt;</code>

--------------------


### readFreezeFrame(...)

```typescript
readFreezeFrame(options?: ReadFreezeFrameOptions | undefined) => Promise<FreezeFrameResult>
```

Read Mode `02` freeze frame data: the triggering DTC (`020200`) and engine operating snapshot at the moment the fault was stored.

| Param         | Type                                                                      |
| ------------- | ------------------------------------------------------------------------- |
| **`options`** | <code><a href="#readfreezeframeoptions">ReadFreezeFrameOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#freezeframeresult">FreezeFrameResult</a>&gt;</code>

--------------------


### readOnBoardMonitors(...)

```typescript
readOnBoardMonitors(options?: ReadOnBoardMonitorsOptions | undefined) => Promise<OnBoardMonitorsResult>
```

Read Mode `06` on-board diagnostic monitoring test results (misfire counts, O2/catalyst/EVAP thresholds, pass/fail).

| Param         | Type                                                                              |
| ------------- | --------------------------------------------------------------------------------- |
| **`options`** | <code><a href="#readonboardmonitorsoptions">ReadOnBoardMonitorsOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#onboardmonitorsresult">OnBoardMonitorsResult</a>&gt;</code>

--------------------


### runBatteryCheck(...)

```typescript
runBatteryCheck(options?: BatteryCheckOptions | undefined) => Promise<BatteryCheckResult>
```

Sample ECU control module voltage (`0142`) and RPM (`010C`) over a short window to evaluate resting battery or alternator charging health.

| Param         | Type                                                                |
| ------------- | ------------------------------------------------------------------- |
| **`options`** | <code><a href="#batterycheckoptions">BatteryCheckOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#batterycheckresult">BatteryCheckResult</a>&gt;</code>

--------------------


### runFullScan(...)

```typescript
runFullScan(options?: FullScanOptions | undefined) => Promise<FullScanReport>
```

Run a one-shot comprehensive vehicle health and pre-inspection scan (automatically switching to exhaustive `LMX1` timing and restoring afterward).

| Param         | Type                                                        |
| ------------- | ----------------------------------------------------------- |
| **`options`** | <code><a href="#fullscanoptions">FullScanOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#fullscanreport">FullScanReport</a>&gt;</code>

--------------------


### readDtcs(...)

```typescript
readDtcs(options?: ReadDtcsOptions | undefined) => Promise<ReadDtcsResult>
```

Read stored (`03`), pending (`07`), and/or permanent (`0A`) Diagnostic Trouble Codes and decode them to standard SAE J2012 format with descriptions.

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

| Prop              | Type                                                                    | Description                                                                                                   |
| ----------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **`vin`**         | <code>string</code>                                                     | 17-character Vehicle Identification Number decoded from Mode `0902`, if supported by the vehicle.             |
| **`vinDetails`**  | <code><a href="#vindetails">VinDetails</a></code>                       | Decoded ISO 3779 VIN details (WMI, region, model year, check digit validity) when `vin` is available.         |
| **`voltage`**     | <code>number</code>                                                     | Control module / battery voltage in Volts from PID `0142`, if supported.                                      |
| **`odometerKm`**  | <code>number</code>                                                     | ECU odometer reading in kilometers from PID `01A6`, if supported by the vehicle.                              |
| **`obdStandard`** | <code>string</code>                                                     | Human-readable OBD conformance standard decoded from PID `011C` (for example `'OBD-II (CARB)'`).              |
| **`fuelType`**    | <code>string</code>                                                     | Human-readable fuel type decoded from PID `0151` (for example `'Gasoline'`, `'Diesel'`, `'Hybrid Gasoline'`). |
| **`calibration`** | <code><a href="#calibrationinforesult">CalibrationInfoResult</a></code> | Extended Mode `09` calibration IDs, CVNs, and ECU names when available.                                       |
| **`protocol`**    | <code><a href="#protocolinfo">ProtocolInfo</a></code>                   | Detected OBD-II protocol metadata from `LMDP`.                                                                |
| **`device`**      | <code><a href="#deviceinfo">DeviceInfo</a></code>                       | Connected BlueDriver adapter metadata.                                                                        |


#### VinDetails

Decoded ISO 3779 VIN metadata.

| Prop                  | Type                 | Description                                                                        |
| --------------------- | -------------------- | ---------------------------------------------------------------------------------- |
| **`vin`**             | <code>string</code>  | 17-character uppercase Vehicle Identification Number.                              |
| **`wmi`**             | <code>string</code>  | World Manufacturer Identifier (first 3 characters of the VIN).                     |
| **`region`**          | <code>string</code>  | Manufacturing country or region derived from the leading VIN character.            |
| **`modelYear`**       | <code>number</code>  | Decoded model year from position 10 (disambiguated via position 7 per 49 CFR 565). |
| **`checkDigitValid`** | <code>boolean</code> | Whether the ISO 3779 / North American check digit (position 9) is valid.           |


#### CalibrationInfoResult

Extended Mode `09` ECU calibration and anti-tamper metadata.

| Prop                                 | Type                  | Description                                                                                                              |
| ------------------------------------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **`calibrationIds`**                 | <code>string[]</code> | Calibration IDs (CALID) reported by Mode `0904`.                                                                         |
| **`calibrationVerificationNumbers`** | <code>string[]</code> | Calibration Verification Numbers (CVN) reported by Mode `0906` (4-byte hex checksums used to detect ECU flashing/tunes). |
| **`ecuNames`**                       | <code>string[]</code> | ECU module name(s) reported by Mode `090A`.                                                                              |


#### ReadinessStatus

Smog / emissions readiness status and cleared-code tamper indicators.

| Prop                           | Type                                                                  | Description                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **`milOn`**                    | <code>boolean</code>                                                  | Whether the Malfunction Indicator Lamp (Check Engine Light) is currently commanded ON.                                           |
| **`dtcCount`**                 | <code>number</code>                                                   | Number of confirmed emissions-related DTCs reported by the ECU in PID `0101`.                                                    |
| **`engineType`**               | <code><a href="#enginefuelsystemtype">EngineFuelSystemType</a></code> | Engine ignition type (`'spark'` for gasoline/hybrid or `'diesel'` for compression ignition).                                     |
| **`smogReady`**                | <code>boolean</code>                                                  | `true` when MIL is OFF and all supported readiness monitors have completed.                                                      |
| **`incompleteMonitors`**       | <code>string[]</code>                                                 | Human-readable names of supported monitors that are still incomplete.                                                            |
| **`monitors`**                 | <code>ReadinessMonitor[]</code>                                       | Full list of readiness monitors since DTCs were last cleared (Mode `0101`).                                                      |
| **`driveCycleMonitors`**       | <code>ReadinessMonitor[]</code>                                       | Optional current drive cycle monitor status (Mode `0141`), when supported.                                                       |
| **`distanceWithMilKm`**        | <code>number</code>                                                   | Distance traveled with MIL illuminated in kilometers (PID `0121`), when supported.                                               |
| **`warmUpsSinceCleared`**      | <code>number</code>                                                   | Number of engine warm-up cycles since codes were last cleared (PID `0130`), when supported.                                      |
| **`distanceSinceClearedKm`**   | <code>number</code>                                                   | Distance traveled since codes were last cleared in kilometers (PID `0131`), when supported.                                      |
| **`timeWithMilMinutes`**       | <code>number</code>                                                   | Time run with MIL illuminated in minutes (PID `014D`), when supported.                                                           |
| **`timeSinceClearedMinutes`**  | <code>number</code>                                                   | Time elapsed since trouble codes were cleared in minutes (PID `014E`), when supported.                                           |
| **`recentlyClearedSuspected`** | <code>boolean</code>                                                  | `true` when monitors are incomplete AND warm-ups (&lt;=3) or distance (&lt;50 km) since clear suggest codes were recently wiped. |


#### ReadinessMonitor

Individual I/M emissions readiness monitor status from PID `0101` or `0141`.

| Prop             | Type                 | Description                                                                                 |
| ---------------- | -------------------- | ------------------------------------------------------------------------------------------- |
| **`id`**         | <code>string</code>  | Stable monitor identifier (for example `'catalyst'`, `'evap'`, `'o2_sensor'`, `'misfire'`). |
| **`name`**       | <code>string</code>  | Human-readable monitor name.                                                                |
| **`continuous`** | <code>boolean</code> | Whether this monitor runs continuously (`true`) or once per drive cycle (`false`).          |
| **`supported`**  | <code>boolean</code> | Whether the vehicle's ECU supports this monitor.                                            |
| **`ready`**      | <code>boolean</code> | Whether the monitor test is complete (`true`) or still incomplete/not ready (`false`).      |


#### ReadReadinessOptions

Options for reading emissions readiness and tamper counters.

| Prop                  | Type                 | Description                                                                                                                           | Default           |
| --------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| **`includeCounters`** | <code>boolean</code> | Include current drive-cycle status (`0141`) and cleared-code distance/warm-up/time counters (`0121`, `0130`, `0131`, `014D`, `014E`). | <code>true</code> |
| **`timeoutMs`**       | <code>number</code>  | Per-query timeout in milliseconds.                                                                                                    | <code>3000</code> |


#### FreezeFrameResult

Decoded Mode `02` freeze frame snapshot captured when a fault code was recorded.

| Prop                | Type                                                                                          | Description                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **`available`**     | <code>boolean</code>                                                                          | Whether the ECU reported an active freeze frame DTC (`020200`).                                                   |
| **`frameNumber`**   | <code>number</code>                                                                           | Freeze frame index that was queried.                                                                              |
| **`triggeringDtc`** | <code><a href="#diagnostictroublecode">DiagnosticTroubleCode</a></code>                       | Diagnostic Trouble Code that triggered this freeze frame (`020200`), when available.                              |
| **`readings`**      | <code><a href="#record">Record</a>&lt;string, <a href="#pidreading">PidReading</a>&gt;</code> | Decoded freeze-frame engine parameters keyed by Mode `02` command (for example `'020C00'` for RPM at fault time). |


#### DiagnosticTroubleCode

Decoded SAE J2012 Diagnostic Trouble Code (DTC).

| Prop              | Type                                                          | Description                                                                                              |
| ----------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **`code`**        | <code>string</code>                                           | Standard 5-character SAE J2012 code (for example `'P0300'`, `'C0035'`, `'B0100'`, `'U0100'`).            |
| **`type`**        | <code><a href="#dtctype">DtcType</a></code>                   | DTC category (`'stored'`, `'pending'`, or `'permanent'`).                                                |
| **`system`**      | <code>'powertrain' \| 'chassis' \| 'body' \| 'network'</code> | Subsystem derived from the leading character (`'powertrain'`, `'chassis'`, `'body'`, or `'network'`).    |
| **`rawHex`**      | <code>string</code>                                           | Raw 4-character hex representation of the two DTC bytes.                                                 |
| **`description`** | <code>string</code>                                           | Human-readable description of the fault code from the built-in SAE J2012 catalog.                        |
| **`severity`**    | <code><a href="#dtcseverity">DtcSeverity</a></code>           | Relative severity rating (`'low'`, `'medium'`, or `'high'`).                                             |
| **`category`**    | <code>string</code>                                           | Diagnostic category (for example `'Ignition'`, `'Emissions'`, `'EVAP'`, `'Air/Fuel'`, `'Transmission'`). |


#### ReadFreezeFrameOptions

Options for reading Mode `02` freeze frame snapshot data.

| Prop              | Type                  | Description                                                                                                                                                                                                                                | Default           |
| ----------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| **`frameNumber`** | <code>number</code>   | Freeze frame number (`0` for the primary emissions freeze frame).                                                                                                                                                                          | <code>0</code>    |
| **`pids`**        | <code>string[]</code> | Optional list of Mode `01`-style 2-character PIDs (or 4-character `'01XX'`) to capture from the freeze frame. Defaults to engine load, coolant temp, fuel trims, MAP, RPM, speed, timing advance, intake temp, MAF, throttle, and voltage. |                   |
| **`timeoutMs`**   | <code>number</code>   | Per-query timeout in milliseconds.                                                                                                                                                                                                         | <code>3000</code> |


#### OnBoardMonitorsResult

Result of reading Mode `06` on-board monitoring test results.

| Prop                | Type                              | Description                                                           |
| ------------------- | --------------------------------- | --------------------------------------------------------------------- |
| **`supportedMids`** | <code>string[]</code>             | Supported 2-character hex Monitor IDs discovered from `0600`..`06E0`. |
| **`tests`**         | <code>OnBoardMonitorTest[]</code> | All decoded Mode `06` test results.                                   |
| **`failedTests`**   | <code>OnBoardMonitorTest[]</code> | Subset of `tests` where `passed === false`.                           |


#### OnBoardMonitorTest

Individual CAN Mode `06` on-board monitoring test record.

| Prop              | Type                 | Description                                                                                            |
| ----------------- | -------------------- | ------------------------------------------------------------------------------------------------------ |
| **`mid`**         | <code>string</code>  | 2-character hex Monitor ID (for example `'01'` for O2 Bank 1 Sensor 1, `'A2'` for Cylinder 1 Misfire). |
| **`monitorName`** | <code>string</code>  | Human-readable SAE J1979 monitor name.                                                                 |
| **`tid`**         | <code>string</code>  | 2-character hex Test ID (TID).                                                                         |
| **`uasId`**       | <code>string</code>  | 2-character hex Unit and Scaling ID (UASID).                                                           |
| **`value`**       | <code>number</code>  | Scaled measured test value.                                                                            |
| **`min`**         | <code>number</code>  | Scaled minimum passing threshold.                                                                      |
| **`max`**         | <code>number</code>  | Scaled maximum passing threshold.                                                                      |
| **`unit`**        | <code>string</code>  | Engineering unit decoded from `uasId`.                                                                 |
| **`passed`**      | <code>boolean</code> | Whether `value` is within `[min, max]`.                                                                |


#### ReadOnBoardMonitorsOptions

Options for reading Mode `06` on-board diagnostic monitoring test results.

| Prop            | Type                  | Description                                                                                                                                                                                              | Default           |
| --------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| **`mids`**      | <code>string[]</code> | Specific 2-character hex Monitor IDs to query (for example `['01', '21', 'A2', 'A3', 'A4', 'A5']`). When omitted, the plugin discovers supported MIDs via `0600`..`06E0` and queries them automatically. |                   |
| **`maxMids`**   | <code>number</code>   | Maximum number of supported MIDs to query when auto-discovering.                                                                                                                                         | <code>24</code>   |
| **`timeoutMs`** | <code>number</code>   | Per-query timeout in milliseconds.                                                                                                                                                                       | <code>5000</code> |


#### BatteryCheckResult

Result of analyzing ECU control module voltage (`0142`) and engine state (`010C`).

| Prop                 | Type                                                                | Description                                                       |
| -------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **`samples`**        | <code>number[]</code>                                               | Individual voltage readings in Volts collected during the check.  |
| **`sampleCount`**    | <code>number</code>                                                 | Number of valid voltage samples collected.                        |
| **`minVoltage`**     | <code>number</code>                                                 | Minimum voltage observed in Volts.                                |
| **`avgVoltage`**     | <code>number</code>                                                 | Average voltage observed in Volts.                                |
| **`maxVoltage`**     | <code>number</code>                                                 | Maximum voltage observed in Volts.                                |
| **`voltageRipple`**  | <code>number</code>                                                 | Peak-to-peak voltage spread (`maxVoltage - minVoltage`) in Volts. |
| **`engineRunning`**  | <code>boolean</code>                                                | Whether the engine was running (RPM &gt; 200) during the check.   |
| **`status`**         | <code><a href="#batteryhealthstatus">BatteryHealthStatus</a></code> | Overall battery / charging health verdict.                        |
| **`recommendation`** | <code>string</code>                                                 | Human-readable actionable recommendation.                         |


#### BatteryCheckOptions

Options for running a multi-sample battery and alternator voltage check via PID `0142`.

| Prop                   | Type                | Description                                    | Default           |
| ---------------------- | ------------------- | ---------------------------------------------- | ----------------- |
| **`durationMs`**       | <code>number</code> | Sampling duration in milliseconds.             | <code>3000</code> |
| **`sampleIntervalMs`** | <code>number</code> | Delay between voltage samples in milliseconds. | <code>250</code>  |


#### FullScanReport

Comprehensive customer-ready diagnostic inspection report returned by `runFullScan()`.

| Prop                  | Type                                                                    | Description                                                                                          |
| --------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **`timestamp`**       | <code>number</code>                                                     | Unix epoch timestamp in milliseconds when the scan finished.                                         |
| **`durationMs`**      | <code>number</code>                                                     | Total elapsed duration of the full scan in milliseconds.                                             |
| **`healthScore`**     | <code>number</code>                                                     | Overall 0–100 diagnostic health score summarizing MIL, DTCs, readiness, Mode 06, and battery status. |
| **`summary`**         | <code>string</code>                                                     | Concise human-readable summary of findings.                                                          |
| **`vehicle`**         | <code><a href="#vehicleinforesult">VehicleInfoResult</a></code>         | Vehicle identification, VIN decoding, odometer, protocol, and optional calibration info.             |
| **`readiness`**       | <code><a href="#readinessstatus">ReadinessStatus</a></code>             | Smog / emissions readiness status and recently-cleared tamper indicators.                            |
| **`dtcs`**            | <code>DiagnosticTroubleCode[]</code>                                    | All stored, pending, and permanent DTCs with human-readable descriptions.                            |
| **`freezeFrame`**     | <code><a href="#freezeframeresult">FreezeFrameResult</a></code>         | Mode `02` freeze frame snapshot when captured.                                                       |
| **`onBoardMonitors`** | <code><a href="#onboardmonitorsresult">OnBoardMonitorsResult</a></code> | Mode `06` on-board monitor test results when requested.                                              |
| **`battery`**         | <code><a href="#batterycheckresult">BatteryCheckResult</a></code>       | Battery / alternator health check results when requested.                                            |


#### FullScanOptions

Options for running a one-shot comprehensive vehicle health & inspection scan.

| Prop                         | Type                                       | Description                                                                                   | Default             |
| ---------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------- | ------------------- |
| **`freezeFrame`**            | <code>'auto' \| 'always' \| 'never'</code> | Include Mode `02` freeze frame snapshot when MIL is on, DTCs exist, or always if `'always'`.  | <code>'auto'</code> |
| **`includeMode06`**          | <code>boolean</code>                       | Include Mode `06` on-board monitoring tests (adds several seconds on multi-MID CAN vehicles). | <code>false</code>  |
| **`includeBatteryCheck`**    | <code>boolean</code>                       | Include a multi-sample battery / alternator voltage check (`0142`).                           | <code>true</code>   |
| **`includeCalibration`**     | <code>boolean</code>                       | Include extended Mode `09` calibration IDs, CVNs, and ECU name.                               | <code>true</code>   |
| **`batteryCheckDurationMs`** | <code>number</code>                        | Duration in milliseconds for the optional battery check.                                      | <code>2000</code>   |


#### ReadDtcsResult

Result of reading Diagnostic Trouble Codes.

| Prop               | Type                                                                                                                          | Description                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| **`dtcs`**         | <code>DiagnosticTroubleCode[]</code>                                                                                          | All decoded DTCs across the requested categories. |
| **`rawResponses`** | <code><a href="#partial">Partial</a>&lt;<a href="#record">Record</a>&lt;<a href="#dtctype">DtcType</a>, string&gt;&gt;</code> | Raw cleaned responses keyed by DTC category.      |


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


#### EngineFuelSystemType

Vehicle ignition / engine fuel system type reported in PID `0101`.

<code>'spark' | 'diesel'</code>


#### DtcType

OBD-II diagnostic trouble code (DTC) category.

<code>'stored' | 'pending' | 'permanent'</code>


#### DtcSeverity

Relative diagnostic severity for a trouble code.

<code>'low' | 'medium' | 'high'</code>


#### BatteryHealthStatus

Battery and alternator health classification produced by `runBatteryCheck()`.

<code>'healthy' | 'low' | 'weak_battery' | 'overcharging' | 'alternator_issue' | 'unknown'</code>


#### Partial

Make all properties in T optional

<code>{ [P in keyof T]?: T[P]; }</code>


#### ResponseClassification

Response classification produced by the BlueDriver transport parser.

<code>'complete' | 'no_data' | 'error' | 'timeout'</code>

</docgen-api>
