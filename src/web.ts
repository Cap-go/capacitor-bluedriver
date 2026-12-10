import { WebPlugin } from '@capacitor/core';

import type {
  AvailabilityResult,
  BlueDriverConnectionState,
  BlueDriverDevice,
  BlueDriverNativePlugin,
  BlueDriverTimingMode,
  ConnectionStateResult,
  ConnectOptions,
  DeviceInfo,
  PermissionStatus,
  PluginVersionResult,
  RawCommandOptions,
  RawCommandResult,
  ScanResult,
  TimingModeOptions,
} from './definitions';
import {
  BLUEDRIVER_CREDIT_OPEN,
  BLUEDRIVER_LM_INIT_SEQUENCE,
  BLUEDRIVER_NAME_PREFIXES,
  BLUEDRIVER_UUIDS,
  buildFragmentAck,
  bytesToHex,
  classifyResponse,
  cleanResponse,
  decodeBlueDriverFragment,
  encodeBlueDriverCommand,
  parseOsapiVersion,
  parseProtocolResponse,
} from './protocol';

interface WebBluetoothCharacteristic extends EventTarget {
  value?: DataView;
  startNotifications(): Promise<WebBluetoothCharacteristic>;
  stopNotifications(): Promise<WebBluetoothCharacteristic>;
  readValue(): Promise<DataView>;
  writeValueWithoutResponse?(value: BufferSource): Promise<void>;
  writeValue(value: BufferSource): Promise<void>;
}

interface WebBluetoothService {
  getCharacteristic(uuid: string): Promise<WebBluetoothCharacteristic>;
}

interface WebBluetoothServer {
  connected: boolean;
  connect(): Promise<WebBluetoothServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<WebBluetoothService>;
}

interface WebBluetoothDevice extends EventTarget {
  id: string;
  name?: string;
  gatt?: WebBluetoothServer;
}

interface WebBluetoothNavigator {
  bluetooth?: {
    getAvailability?(): Promise<boolean>;
    requestDevice(options: {
      filters?: { namePrefix?: string; services?: string[] }[];
      optionalServices?: string[];
    }): Promise<WebBluetoothDevice>;
  };
}

interface PendingCommand {
  command: string;
  timeoutMs: number;
  resolve: (result: RawCommandResult) => void;
  reject: (error: Error) => void;
}

const MAX_RESPONSE_BYTES = 16384;
const PLUGIN_VERSION = '9.0.0';

function getWebBluetooth(): WebBluetoothNavigator['bluetooth'] {
  if (typeof navigator === 'undefined') {
    return undefined;
  }
  return (navigator as unknown as WebBluetoothNavigator).bluetooth;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Web Bluetooth implementation of the BlueDriver BLE transport.
 * Works in Chromium-based browsers (Chrome, Edge, Opera) over HTTPS or localhost.
 */
export class BlueDriverWeb extends WebPlugin implements BlueDriverNativePlugin {
  private connectionState: BlueDriverConnectionState = 'disconnected';
  private deviceInfo?: DeviceInfo;
  private debugEnabled = false;

  private readonly discoveredDevices = new Map<string, WebBluetoothDevice>();
  private device?: WebBluetoothDevice;
  private server?: WebBluetoothServer;
  private cmdChar?: WebBluetoothCharacteristic;
  private dataChar?: WebBluetoothCharacteristic;
  private statusChar?: WebBluetoothCharacteristic;

  private commandQueue: PendingCommand[] = [];
  private activeCommand: PendingCommand | null = null;
  private activeBuffer = '';
  private activeFragments = 0;
  private activeStartMs = 0;
  private activeTimer?: ReturnType<typeof setTimeout>;
  private writeChain: Promise<void> = Promise.resolve();

  private readonly onCmdNotify = (event: Event): void => {
    const target = event.target as WebBluetoothCharacteristic | null;
    if (!target?.value) {
      return;
    }
    const bytes = new Uint8Array(target.value.buffer, target.value.byteOffset, target.value.byteLength);
    this.emitDebug('rx', `CMD ACK (${bytes.length}B)`, bytesToHex(bytes));
  };

  private readonly onDataNotify = (event: Event): void => {
    const target = event.target as WebBluetoothCharacteristic | null;
    if (!target?.value || target.value.byteLength === 0) {
      return;
    }
    const bytes = new Uint8Array(target.value.buffer, target.value.byteOffset, target.value.byteLength);

    // Send mandatory per-fragment flow-control ACK immediately.
    const ack = buildFragmentAck(bytes.length);
    this.enqueueDataWrite(ack);

    const decoded = decodeBlueDriverFragment(bytes);
    this.emitDebug('rx', `DATA (${bytes.length}B): ${decoded.replace(/\r/g, '\\r')}`, bytesToHex(bytes));

    if (!this.activeCommand) {
      return;
    }

    this.activeFragments += 1;
    this.activeBuffer += decoded;

    if (this.activeBuffer.length > MAX_RESPONSE_BYTES) {
      this.finishActiveCommand(false);
      return;
    }

    if (this.activeBuffer.includes('>')) {
      this.finishActiveCommand(true);
    }
  };

  private readonly onStatusNotify = (event: Event): void => {
    const target = event.target as WebBluetoothCharacteristic | null;
    if (!target?.value) {
      return;
    }
    const bytes = new Uint8Array(target.value.buffer, target.value.byteOffset, target.value.byteLength);
    const hex = bytesToHex(bytes);
    this.emitDebug('rx', `STATUS (${bytes.length}B)`, hex);
    this.notifyListeners('statusNotification', {
      hex,
      timestamp: Date.now(),
    });
  };

  private readonly onGattDisconnected = (): void => {
    this.cleanupConnection('Remote BlueDriver device disconnected');
  };

  async isAvailable(): Promise<AvailabilityResult> {
    const bluetooth = getWebBluetooth();
    if (!bluetooth) {
      return {
        available: false,
        enabled: false,
        reason: 'Web Bluetooth API is not available in this browser or context (requires HTTPS/localhost).',
      };
    }

    try {
      const available = bluetooth.getAvailability ? await bluetooth.getAvailability() : true;
      return {
        available,
        enabled: available,
        reason: available ? undefined : 'No Bluetooth adapter is available on this device.',
      };
    } catch {
      return { available: true, enabled: true };
    }
  }

  async checkPermissions(): Promise<PermissionStatus> {
    const { available } = await this.isAvailable();
    return { bluetooth: available ? 'prompt' : 'denied' };
  }

  async requestPermissions(): Promise<PermissionStatus> {
    const { available } = await this.isAvailable();
    return { bluetooth: available ? 'granted' : 'denied' };
  }

  async scan(): Promise<ScanResult> {
    const bluetooth = getWebBluetooth();
    if (!bluetooth) {
      throw new Error('Web Bluetooth API is not available in this browser.');
    }

    this.setState('scanning');
    try {
      const device = await this.requestBlueDriverDevice(bluetooth);
      this.discoveredDevices.set(device.id, device);
      const summary: BlueDriverDevice = {
        deviceId: device.id,
        name: device.name ?? 'BlueDriver',
        bonded: false,
      };
      this.notifyListeners('deviceFound', summary);
      this.setState(this.deviceInfo ? 'ready' : 'disconnected');
      return { devices: [summary] };
    } catch (error) {
      this.setState(this.deviceInfo ? 'ready' : 'disconnected');
      throw error;
    }
  }

  async stopScan(): Promise<void> {
    if (this.connectionState === 'scanning') {
      this.setState(this.deviceInfo ? 'ready' : 'disconnected');
    }
  }

  async connect(options?: ConnectOptions): Promise<DeviceInfo> {
    const bluetooth = getWebBluetooth();
    if (!bluetooth) {
      throw new Error('Web Bluetooth API is not available in this browser.');
    }

    this.debugEnabled = options?.debug ?? false;
    const targetTiming: BlueDriverTimingMode = options?.timingMode ?? 'fast';

    await this.disconnect();
    this.setState('connecting');

    try {
      let selected: WebBluetoothDevice | undefined = options?.deviceId
        ? this.discoveredDevices.get(options.deviceId)
        : undefined;

      if (!selected) {
        selected = await this.requestBlueDriverDevice(bluetooth);
        this.discoveredDevices.set(selected.id, selected);
      }

      if (!selected.gatt) {
        throw new Error('Selected Web Bluetooth device does not expose a GATT server.');
      }

      this.device = selected;
      this.device.addEventListener('gattserverdisconnected', this.onGattDisconnected);

      this.emitDebug('info', `Connecting to ${selected.name ?? selected.id}`);
      const server = await selected.gatt.connect();
      this.server = server;

      const service = await server.getPrimaryService(BLUEDRIVER_UUIDS.service);
      this.cmdChar = await service.getCharacteristic(BLUEDRIVER_UUIDS.cmd);
      this.dataChar = await service.getCharacteristic(BLUEDRIVER_UUIDS.data);

      try {
        this.statusChar = await service.getCharacteristic(BLUEDRIVER_UUIDS.status);
      } catch {
        this.statusChar = undefined;
      }

      // Subscribe to notifications before opening the credit window.
      this.cmdChar.addEventListener('characteristicvaluechanged', this.onCmdNotify);
      await this.cmdChar.startNotifications();

      this.dataChar.addEventListener('characteristicvaluechanged', this.onDataNotify);
      await this.dataChar.startNotifications();

      if (this.statusChar) {
        try {
          this.statusChar.addEventListener('characteristicvaluechanged', this.onStatusNotify);
          await this.statusChar.startNotifications();
        } catch {
          this.statusChar = undefined;
        }
      }

      // Attempt pairing trigger read (optional; OS may already hold the bond).
      try {
        const pairChar = await service.getCharacteristic(BLUEDRIVER_UUIDS.pairTrigger);
        await pairChar.readValue();
      } catch {
        this.emitDebug('info', 'Pair trigger characteristic skipped or already bonded');
      }

      // Read standard Device Information Service metadata if available.
      const { model, firmware } = await this.readDeviceInformation(server);

      this.setState('initializing');
      const { osapiVersion, protocolCode, protocolName } = await this.runLmInit(targetTiming);

      const info: DeviceInfo = {
        deviceId: selected.id,
        name: selected.name ?? 'BlueDriver',
        model,
        firmware,
        osapiVersion,
        protocolCode,
        protocolName,
        timingMode: targetTiming,
      };
      this.deviceInfo = info;
      this.setState('ready', info);
      return info;
    } catch (error) {
      this.cleanupConnection(error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    this.cleanupConnection();
  }

  async getConnectionState(): Promise<ConnectionStateResult> {
    return {
      state: this.connectionState,
      device: this.deviceInfo,
    };
  }

  async setTimingMode(options: TimingModeOptions): Promise<void> {
    if (this.connectionState !== 'ready') {
      throw new Error('BlueDriver is not connected and ready.');
    }
    const cmd = options.mode === 'exhaustive' ? 'LMX1' : 'LMX0';
    const result = await this.sendRawCommand({ command: cmd, timeoutMs: 4000 });
    if (!result.complete) {
      throw new Error(`Timed out switching timing mode with ${cmd}.`);
    }
    if (this.deviceInfo) {
      this.deviceInfo = { ...this.deviceInfo, timingMode: options.mode };
    }
  }

  async sendRawCommand(options: RawCommandOptions): Promise<RawCommandResult> {
    if (!this.cmdChar || !this.dataChar || !this.server?.connected) {
      throw new Error('BlueDriver is not connected.');
    }
    const command = options.command.trim().toUpperCase();
    if (!command) {
      throw new Error('Command must not be empty.');
    }
    const timeoutMs = options.timeoutMs ?? 4000;

    return new Promise<RawCommandResult>((resolve, reject) => {
      this.commandQueue.push({ command, timeoutMs, resolve, reject });
      this.pumpCommandQueue();
    });
  }

  async getPluginVersion(): Promise<PluginVersionResult> {
    return { version: PLUGIN_VERSION };
  }

  private async requestBlueDriverDevice(
    bluetooth: NonNullable<WebBluetoothNavigator['bluetooth']>,
  ): Promise<WebBluetoothDevice> {
    const filters = [
      ...BLUEDRIVER_NAME_PREFIXES.map((namePrefix) => ({ namePrefix })),
      { services: [BLUEDRIVER_UUIDS.service] },
    ];
    return bluetooth.requestDevice({
      filters,
      optionalServices: [BLUEDRIVER_UUIDS.service, BLUEDRIVER_UUIDS.deviceInfoService],
    });
  }

  private async readDeviceInformation(server: WebBluetoothServer): Promise<{ model?: string; firmware?: string }> {
    try {
      const dis = await server.getPrimaryService(BLUEDRIVER_UUIDS.deviceInfoService);
      const decoder = new TextDecoder('ascii');
      let model: string | undefined;
      let firmware: string | undefined;

      try {
        const modelChar = await dis.getCharacteristic(BLUEDRIVER_UUIDS.modelNumber);
        const val = await modelChar.readValue();
        model = decoder.decode(val).replace(/\0/g, '').trim() || undefined;
      } catch {
        // Optional characteristic
      }

      try {
        const fwChar = await dis.getCharacteristic(BLUEDRIVER_UUIDS.firmwareRevision);
        const val = await fwChar.readValue();
        firmware = decoder.decode(val).replace(/\0/g, '').trim() || undefined;
      } catch {
        // Optional characteristic
      }

      return { model, firmware };
    } catch {
      return {};
    }
  }

  private async runLmInit(
    targetTiming: BlueDriverTimingMode,
  ): Promise<{ osapiVersion?: string; protocolCode: string; protocolName: string }> {
    // Open the 255-byte receive credit window on DATA.
    await this.writeCharacteristic(this.dataChar!, BLUEDRIVER_CREDIT_OPEN);
    await sleep(120);

    let osapiVersion: string | undefined;
    let protocolCode = '0';
    let protocolName = 'Auto';

    for (let i = 0; i < BLUEDRIVER_LM_INIT_SEQUENCE.length; i++) {
      const cmd = BLUEDRIVER_LM_INIT_SEQUENCE[i];
      const timeoutMs = cmd === 'LMDP' ? 8000 : 4000;
      let result = await this.sendRawCommand({ command: cmd, timeoutMs });

      // Cold BlueDriver units occasionally time out on the very first LMI; reopen credits and retry once.
      if (i === 0 && !result.complete) {
        this.emitDebug('warn', 'First LMI timed out — reopening DATA credits and retrying once');
        await this.writeCharacteristic(this.dataChar!, BLUEDRIVER_CREDIT_OPEN);
        await sleep(500);
        result = await this.sendRawCommand({ command: cmd, timeoutMs: 5000 });
      }

      if (!result.complete) {
        throw new Error(`BlueDriver LM initialization timed out at step ${cmd}.`);
      }

      if (cmd === 'LMI') {
        osapiVersion = parseOsapiVersion(result.rawResponse) ?? osapiVersion;
      } else if (cmd === 'LMDP') {
        const parsed = parseProtocolResponse(result.rawResponse);
        protocolCode = parsed.code;
        protocolName = parsed.name;
      }

      await sleep(50);
    }

    if (targetTiming === 'exhaustive') {
      const lmx1 = await this.sendRawCommand({ command: 'LMX1', timeoutMs: 4000 });
      if (!lmx1.complete) {
        throw new Error('BlueDriver failed to enter exhaustive timing mode (LMX1).');
      }
    }

    return { osapiVersion, protocolCode, protocolName };
  }

  private pumpCommandQueue(): void {
    if (this.activeCommand || this.commandQueue.length === 0) {
      return;
    }
    const next = this.commandQueue.shift()!;
    this.activeCommand = next;
    this.activeBuffer = '';
    this.activeFragments = 0;
    this.activeStartMs = Date.now();

    const encoded = encodeBlueDriverCommand(next.command);
    this.emitDebug('tx', `CMD -> ${next.command}`, bytesToHex(encoded));

    this.activeTimer = setTimeout(() => {
      if (this.activeCommand === next) {
        this.finishActiveCommand(false);
      }
    }, next.timeoutMs);

    void this.writeCharacteristic(this.cmdChar!, encoded).catch((error) => {
      if (this.activeCommand === next) {
        this.clearActiveTimer();
        this.activeCommand = null;
        next.reject(error instanceof Error ? error : new Error(String(error)));
        this.pumpCommandQueue();
      }
    });
  }

  private finishActiveCommand(complete: boolean): void {
    const cmd = this.activeCommand;
    if (!cmd) {
      return;
    }
    this.clearActiveTimer();
    const rawResponse = this.activeBuffer;
    const fragments = this.activeFragments;
    const roundTripMs = Date.now() - this.activeStartMs;

    this.activeCommand = null;
    this.activeBuffer = '';
    this.activeFragments = 0;

    cmd.resolve({
      command: cmd.command,
      rawResponse,
      cleanedResponse: cleanResponse(rawResponse),
      complete,
      classification: classifyResponse(rawResponse, complete),
      roundTripMs,
      fragments,
    });

    this.pumpCommandQueue();
  }

  private clearActiveTimer(): void {
    if (this.activeTimer !== undefined) {
      clearTimeout(this.activeTimer);
      this.activeTimer = undefined;
    }
  }

  private enqueueDataWrite(bytes: Uint8Array): void {
    const target = this.dataChar;
    if (!target) {
      return;
    }
    this.writeChain = this.writeChain
      .then(() => this.writeCharacteristic(target, bytes))
      .catch((error) => {
        this.emitDebug('warn', `DATA ACK write error: ${error instanceof Error ? error.message : String(error)}`);
      });
  }

  private async writeCharacteristic(char: WebBluetoothCharacteristic, bytes: Uint8Array): Promise<void> {
    const buffer = toArrayBuffer(bytes);
    if (typeof char.writeValueWithoutResponse === 'function') {
      await char.writeValueWithoutResponse(buffer);
    } else {
      await char.writeValue(buffer);
    }
  }

  private cleanupConnection(reason?: string): void {
    this.clearActiveTimer();
    const disconnectError = new Error(reason ?? 'BlueDriver disconnected.');

    if (this.activeCommand) {
      const active = this.activeCommand;
      this.activeCommand = null;
      active.reject(disconnectError);
    }
    while (this.commandQueue.length > 0) {
      this.commandQueue.shift()!.reject(disconnectError);
    }

    if (this.cmdChar) {
      this.cmdChar.removeEventListener('characteristicvaluechanged', this.onCmdNotify);
      this.cmdChar = undefined;
    }
    if (this.dataChar) {
      this.dataChar.removeEventListener('characteristicvaluechanged', this.onDataNotify);
      this.dataChar = undefined;
    }
    if (this.statusChar) {
      this.statusChar.removeEventListener('characteristicvaluechanged', this.onStatusNotify);
      this.statusChar = undefined;
    }
    if (this.device) {
      this.device.removeEventListener('gattserverdisconnected', this.onGattDisconnected);
    }
    if (this.server?.connected) {
      try {
        this.server.disconnect();
      } catch {
        // Ignore teardown errors
      }
    }
    this.server = undefined;
    this.device = undefined;
    this.deviceInfo = undefined;
    this.activeBuffer = '';
    this.activeFragments = 0;

    if (this.connectionState !== 'disconnected') {
      this.setState('disconnected', undefined, reason);
    }
  }

  private setState(state: BlueDriverConnectionState, device?: DeviceInfo, reason?: string): void {
    this.connectionState = state;
    this.notifyListeners('connectionStateChanged', {
      state,
      device,
      reason,
    });
  }

  private emitDebug(direction: 'tx' | 'rx' | 'info' | 'warn', message: string, wireHex?: string): void {
    if (!this.debugEnabled) {
      return;
    }
    this.notifyListeners('debugLog', {
      direction,
      message,
      wireHex,
      timestamp: Date.now(),
    });
  }
}
