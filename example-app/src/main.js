import { BlueDriver } from '@capgo/capacitor-bluedriver';

const LIVE_PIDS = ['010C', '010D', '0105', '0104', '0111', '010B'];

const output = document.getElementById('plugin-output');
const stateBadge = document.getElementById('state-badge');
const debugCheckbox = document.getElementById('chk-debug');
const rawCommandInput = document.getElementById('raw-command');

const logLines = [];

function log(title, payload) {
  const ts = new Date().toLocaleTimeString();
  const detail =
    payload === undefined ? '' : `\n${typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2)}`;
  logLines.unshift(`[${ts}] ${title}${detail}`);
  if (logLines.length > 40) {
    logLines.length = 40;
  }
  output.textContent = logLines.join('\n\n');
}

function setBadge(state) {
  stateBadge.textContent = state;
  stateBadge.dataset.state = state;
}

async function run(label, fn) {
  try {
    const result = await fn();
    log(label, result);
  } catch (error) {
    log(`${label} failed`, error instanceof Error ? error.message : String(error));
  }
}

void BlueDriver.addListener('connectionStateChanged', (event) => {
  setBadge(event.state);
  log('State changed', event);
});

void BlueDriver.addListener('deviceFound', (device) => {
  log('Device found', device);
});

void BlueDriver.addListener('telemetry', (event) => {
  for (const pid of LIVE_PIDS) {
    const el = document.getElementById(`pid-${pid}`);
    const reading = event.readings[pid];
    if (el) {
      el.textContent = reading?.valid ? reading.formatted : '—';
    }
  }
});

void BlueDriver.addListener('debugLog', (entry) => {
  log(`WIRE ${entry.direction.toUpperCase()}`, entry.wireHex ? `${entry.message} [${entry.wireHex}]` : entry.message);
});

document.getElementById('btn-available').addEventListener('click', () => {
  void run('isAvailable', () => BlueDriver.isAvailable());
});

document.getElementById('btn-permissions').addEventListener('click', () => {
  void run('requestPermissions', () => BlueDriver.requestPermissions());
});

document.getElementById('btn-scan').addEventListener('click', () => {
  void run('scan', () => BlueDriver.scan({ timeoutMs: 8000 }));
});

document.getElementById('btn-connect').addEventListener('click', () => {
  void run('connect', () =>
    BlueDriver.connect({
      timingMode: 'fast',
      debug: debugCheckbox.checked,
    }),
  );
});

document.getElementById('btn-disconnect').addEventListener('click', () => {
  void run('disconnect', () => BlueDriver.disconnect());
});

document.getElementById('btn-full-scan').addEventListener('click', () => {
  void run('runFullScan', () =>
    BlueDriver.runFullScan({
      freezeFrame: 'auto',
      includeMode06: false,
      includeBatteryCheck: true,
      includeCalibration: true,
    }),
  );
});

document.getElementById('btn-readiness').addEventListener('click', () => {
  void run('readReadiness', () => BlueDriver.readReadiness({ includeCounters: true }));
});

document.getElementById('btn-dtcs').addEventListener('click', () => {
  void run('readDtcs', () => BlueDriver.readDtcs());
});

document.getElementById('btn-freeze-frame').addEventListener('click', () => {
  void run('readFreezeFrame', () => BlueDriver.readFreezeFrame());
});

document.getElementById('btn-mode06').addEventListener('click', () => {
  void run('readOnBoardMonitors', () => BlueDriver.readOnBoardMonitors());
});

document.getElementById('btn-battery').addEventListener('click', () => {
  void run('runBatteryCheck', () => BlueDriver.runBatteryCheck({ durationMs: 2500 }));
});

document.getElementById('btn-vehicle-info').addEventListener('click', () => {
  void run('readVehicleInfo', () => BlueDriver.readVehicleInfo());
});

document.getElementById('btn-calibration').addEventListener('click', () => {
  void run('readCalibrationInfo', () => BlueDriver.readCalibrationInfo());
});

document.getElementById('btn-supported').addEventListener('click', () => {
  void run('getSupportedPids', () => BlueDriver.getSupportedPids());
});

document.getElementById('btn-clear-dtcs').addEventListener('click', () => {
  if (window.confirm('Clear all stored/pending DTCs and reset emissions readiness monitors (Mode 04)?')) {
    void run('clearDtcs', () => BlueDriver.clearDtcs({ confirm: true }));
  }
});

document.getElementById('btn-poll-start').addEventListener('click', () => {
  void run('startPolling', () =>
    BlueDriver.startPolling({
      pids: LIVE_PIDS,
      intervalMs: 100,
      combined: true,
    }),
  );
});

document.getElementById('btn-poll-stop').addEventListener('click', () => {
  void run('stopPolling', () => BlueDriver.stopPolling());
});

document.getElementById('btn-send-raw').addEventListener('click', () => {
  const command = rawCommandInput.value.trim();
  void run(`sendRawCommand(${command})`, () => BlueDriver.sendRawCommand({ command }));
});
