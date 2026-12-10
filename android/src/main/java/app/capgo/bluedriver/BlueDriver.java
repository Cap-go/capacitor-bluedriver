package app.capgo.bluedriver;

import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Native Android BluetoothGatt transport implementing the BlueDriver BLE protocol:
 * XOR 0x26 wire codec, immediate per-fragment DATA credit ACKs, SMP pairing trigger,
 * 9-step LM initialization with cold-LMI retry, and strictly serialized OBD-II commands.
 */
@SuppressLint("MissingPermission")
public class BlueDriver {

    private static final int MAX_RESPONSE_BYTES = 16384;

    public interface Delegate {
        void onDeviceFound(JSObject device);
        void onConnectionStateChanged(String state, JSObject deviceInfo, String reason);
        void onStatusNotification(String hex);
        void onDebugLog(String direction, String message, String wireHex);
    }

    public interface ScanCompletion {
        void onSuccess(List<JSObject> devices);
        void onError(String message);
    }

    public interface ConnectCompletion {
        void onSuccess(JSObject deviceInfo);
        void onError(String message);
    }

    public interface CommandCompletion {
        void onSuccess(JSObject result);
        void onError(String message);
    }

    public interface VoidCompletion {
        void onSuccess();
        void onError(String message);
    }

    private enum GattOpKind {
        WRITE_CHAR,
        WRITE_DESC,
        READ_CHAR
    }

    private static final class GattOp {

        final GattOpKind kind;
        final BluetoothGattCharacteristic characteristic;
        final BluetoothGattDescriptor descriptor;
        final byte[] bytes;
        final Runnable after;

        GattOp(GattOpKind kind, BluetoothGattCharacteristic ch, BluetoothGattDescriptor desc, byte[] bytes, Runnable after) {
            this.kind = kind;
            this.characteristic = ch;
            this.descriptor = desc;
            this.bytes = bytes;
            this.after = after;
        }
    }

    private static final class QueuedCommand {

        final String command;
        final int timeoutMs;
        final CommandCompletion completion;

        QueuedCommand(String command, int timeoutMs, CommandCompletion completion) {
            this.command = command;
            this.timeoutMs = timeoutMs;
            this.completion = completion;
        }
    }

    private final Context context;
    private final Delegate delegate;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private final Map<String, BluetoothDevice> discoveredDevices = new HashMap<>();
    private final Map<String, JSObject> scanResults = new HashMap<>();
    private final ArrayDeque<GattOp> gattQueue = new ArrayDeque<>();
    private final ArrayDeque<QueuedCommand> commandQueue = new ArrayDeque<>();

    private BluetoothAdapter bluetoothAdapter;
    private BluetoothLeScanner scanner;
    private ScanCallback scanCallback;
    private Runnable scanTimeoutRunnable;
    private ScanCompletion scanCompletion;
    private boolean connectAutoScanActive = false;

    private String connectionState = "disconnected";
    private JSObject sessionDeviceInfo;
    private boolean debugEnabled = false;
    private long connectionEpoch = 0;

    private ConnectCompletion connectCompletion;
    private Runnable connectTimeoutRunnable;
    private String connectTargetTimingMode = "fast";

    private BluetoothGatt gatt;
    private BluetoothDevice connectedDevice;
    private BluetoothGattCharacteristic cmdChar;
    private BluetoothGattCharacteristic dataChar;
    private BluetoothGattCharacteristic statusChar;
    private BluetoothGattCharacteristic pairTriggerChar;
    private BluetoothGattCharacteristic modelChar;
    private BluetoothGattCharacteristic firmwareChar;

    private GattOp currentGattOp;
    private Runnable gattOpFallbackRunnable;

    private String deviceModel;
    private String deviceFirmware;
    private String osapiVersion;
    private String protocolCode = "0";
    private String protocolName = "Auto";
    private int initIndex = 0;
    private boolean firstLmiRetryUsed = false;

    private QueuedCommand activeCommand;
    private final StringBuilder responseBuffer = new StringBuilder();
    private boolean promptSeen = false;
    private int activeFragments = 0;
    private long activeStartMs = 0;
    private Runnable commandTimeoutRunnable;

    public BlueDriver(Context context, Delegate delegate) {
        this.context = context.getApplicationContext();
        this.delegate = delegate;
        refreshAdapter();
    }

    public String getPluginVersion() {
        return BlueDriverProtocol.PLUGIN_VERSION;
    }

    public JSObject getAvailability() {
        JSObject result = new JSObject();
        boolean hasBle = context.getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE);
        refreshAdapter();
        if (!hasBle || bluetoothAdapter == null) {
            result.put("available", false);
            result.put("enabled", false);
            result.put("reason", "Bluetooth Low Energy is not supported on this device.");
            return result;
        }
        boolean enabled = bluetoothAdapter.isEnabled();
        result.put("available", true);
        result.put("enabled", enabled);
        if (!enabled) {
            result.put("reason", "Bluetooth is disabled.");
        }
        return result;
    }

    public JSObject getConnectionState() {
        JSObject result = new JSObject();
        result.put("state", connectionState);
        if (sessionDeviceInfo != null) {
            result.put("device", sessionDeviceInfo);
        }
        return result;
    }

    public void scan(int timeoutMs, boolean includeBonded, ScanCompletion completion) {
        handler.post(() -> {
            refreshAdapter();
            if (bluetoothAdapter == null || !bluetoothAdapter.isEnabled()) {
                completion.onError("Bluetooth is disabled or unavailable.");
                return;
            }
            scanner = bluetoothAdapter.getBluetoothLeScanner();
            if (scanner == null) {
                completion.onError("Bluetooth LE scanner is unavailable.");
                return;
            }

            finishActiveScan(false);
            scanResults.clear();
            scanCompletion = completion;
            setState("scanning", sessionDeviceInfo, null);

            if (includeBonded) {
                addBondedDevicesToScan();
            }

            startBleScan(false);

            int clampedMs = Math.max(1000, Math.min(60000, timeoutMs));
            scanTimeoutRunnable = () -> finishActiveScan(true);
            handler.postDelayed(scanTimeoutRunnable, clampedMs);
        });
    }

    public void stopScan(Runnable onStopped) {
        handler.post(() -> {
            finishActiveScan(true);
            if (onStopped != null) {
                onStopped.run();
            }
        });
    }

    public void connect(String deviceId, int timeoutMs, String timingMode, boolean debug, ConnectCompletion completion) {
        handler.post(() -> {
            refreshAdapter();
            if (bluetoothAdapter == null || !bluetoothAdapter.isEnabled()) {
                completion.onError("Bluetooth is disabled or unavailable.");
                return;
            }

            debugEnabled = debug;
            connectTargetTimingMode = "exhaustive".equals(timingMode) ? "exhaustive" : "fast";

            teardownConnection(null, false);
            finishActiveScan(false);

            connectionEpoch++;
            final long epoch = connectionEpoch;
            connectCompletion = completion;
            setState("connecting", null, null);

            int clampedMs = Math.max(3000, Math.min(60000, timeoutMs));
            connectTimeoutRunnable = () -> {
                if (epoch == connectionEpoch && connectCompletion != null) {
                    failPendingConnect(
                        "No BlueDriver adapter found or connection timed out. Make sure it is plugged in with ignition/ACC on."
                    );
                }
            };
            handler.postDelayed(connectTimeoutRunnable, clampedMs);

            if (deviceId != null && !deviceId.isEmpty()) {
                BluetoothDevice target = discoveredDevices.get(deviceId);
                if (target == null) {
                    try {
                        target = bluetoothAdapter.getRemoteDevice(deviceId);
                    } catch (IllegalArgumentException ignored) {
                        target = null;
                    }
                }
                if (target != null) {
                    connectToDevice(target);
                    return;
                }
            }

            // Prefer an already-bonded BlueDriver adapter when no explicit deviceId was passed.
            if (deviceId == null || deviceId.isEmpty()) {
                Set<BluetoothDevice> bonded = bluetoothAdapter.getBondedDevices();
                if (bonded != null) {
                    for (BluetoothDevice device : bonded) {
                        if (BlueDriverProtocol.isBlueDriverName(device.getName())) {
                            emitDebug("info", "Connecting to bonded BlueDriver " + device.getName(), null);
                            discoveredDevices.put(device.getAddress(), device);
                            connectToDevice(device);
                            return;
                        }
                    }
                }
            }

            scanner = bluetoothAdapter.getBluetoothLeScanner();
            if (scanner == null) {
                failPendingConnect("Bluetooth LE scanner is unavailable.");
                return;
            }
            connectAutoScanActive = true;
            emitDebug("info", "Scanning for BlueDriver to connect...", null);
            startBleScan(true);
        });
    }

    public void disconnect(Runnable onDisconnected) {
        handler.post(() -> {
            teardownConnection(null, true);
            if (onDisconnected != null) {
                onDisconnected.run();
            }
        });
    }

    public void setTimingMode(String mode, VoidCompletion completion) {
        handler.post(() -> {
            if (!"ready".equals(connectionState)) {
                completion.onError("BlueDriver is not connected and initialized.");
                return;
            }
            String normalized = "exhaustive".equals(mode) ? "exhaustive" : "fast";
            String cmd = "exhaustive".equals(normalized) ? "LMX1" : "LMX0";
            enqueueCommand(
                cmd,
                4000,
                new CommandCompletion() {
                    @Override
                    public void onSuccess(JSObject result) {
                        if (Boolean.TRUE.equals(result.getBoolean("complete", false))) {
                            if (sessionDeviceInfo != null) {
                                sessionDeviceInfo.put("timingMode", normalized);
                            }
                            completion.onSuccess();
                        } else {
                            completion.onError("Timed out switching timing mode with " + cmd + ".");
                        }
                    }

                    @Override
                    public void onError(String message) {
                        completion.onError(message);
                    }
                }
            );
        });
    }

    public void sendRawCommand(String command, int timeoutMs, CommandCompletion completion) {
        handler.post(() -> {
            if (gatt == null || cmdChar == null || dataChar == null) {
                completion.onError("BlueDriver is not connected.");
                return;
            }
            String normalized = command == null ? "" : command.trim().toUpperCase(Locale.US);
            if (normalized.isEmpty()) {
                completion.onError("Command must not be empty.");
                return;
            }
            enqueueCommand(normalized, Math.max(500, timeoutMs), completion);
        });
    }

    public void destroy() {
        handler.post(() -> {
            finishActiveScan(false);
            teardownConnection(null, false);
        });
    }

    // ---- Internal BLE scanning & connection ----

    private void refreshAdapter() {
        BluetoothManager manager = (BluetoothManager) context.getSystemService(Context.BLUETOOTH_SERVICE);
        bluetoothAdapter = manager == null ? null : manager.getAdapter();
    }

    private void addBondedDevicesToScan() {
        Set<BluetoothDevice> bonded = bluetoothAdapter.getBondedDevices();
        if (bonded == null) {
            return;
        }
        for (BluetoothDevice device : bonded) {
            String name = device.getName();
            if (BlueDriverProtocol.isBlueDriverName(name)) {
                String id = device.getAddress();
                discoveredDevices.put(id, device);
                JSObject summary = buildDeviceSummary(id, name, null, true);
                scanResults.put(id, summary);
                delegate.onDeviceFound(summary);
            }
        }
    }

    private void startBleScan(boolean forConnect) {
        stopBleScanOnly();
        scanCallback = new ScanCallback() {
            @Override
            public void onScanResult(int callbackType, ScanResult result) {
                BluetoothDevice device = result.getDevice();
                if (device == null) {
                    return;
                }
                ScanRecord record = result.getScanRecord();
                String name = record != null ? record.getDeviceName() : null;
                if (name == null || name.isEmpty()) {
                    name = device.getName();
                }

                boolean matchesName = BlueDriverProtocol.isBlueDriverName(name);
                boolean matchesService = false;
                if (record != null && record.getServiceUuids() != null) {
                    for (ParcelUuid pu : record.getServiceUuids()) {
                        if (BlueDriverProtocol.SERVICE_UUID.equals(pu.getUuid())) {
                            matchesService = true;
                            break;
                        }
                    }
                }
                if (!matchesName && !matchesService) {
                    return;
                }

                final String finalName = (name == null || name.isEmpty()) ? "BlueDriver" : name;
                final int rssi = result.getRssi();
                handler.post(() -> {
                    String id = device.getAddress();
                    discoveredDevices.put(id, device);
                    if (scanCompletion != null) {
                        boolean isNew = !scanResults.containsKey(id);
                        JSObject summary = buildDeviceSummary(id, finalName, rssi, device.getBondState() == BluetoothDevice.BOND_BONDED);
                        scanResults.put(id, summary);
                        if (isNew) {
                            delegate.onDeviceFound(summary);
                        }
                    }
                    if (forConnect && connectAutoScanActive && gatt == null) {
                        connectAutoScanActive = false;
                        stopBleScanOnly();
                        connectToDevice(device);
                    }
                });
            }

            @Override
            public void onScanFailed(int errorCode) {
                handler.post(() -> {
                    stopBleScanOnly();
                    if (forConnect && connectCompletion != null) {
                        failPendingConnect("BLE scan failed with error code " + errorCode + ".");
                    } else if (scanCompletion != null) {
                        ScanCompletion cb = scanCompletion;
                        scanCompletion = null;
                        if ("scanning".equals(connectionState)) {
                            setState(sessionDeviceInfo != null ? "ready" : "disconnected", sessionDeviceInfo, null);
                        }
                        cb.onError("BLE scan failed with error code " + errorCode + ".");
                    }
                });
            }
        };

        ScanSettings settings = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build();
        scanner.startScan(null, settings, scanCallback);
    }

    private void stopBleScanOnly() {
        if (scanner != null && scanCallback != null) {
            try {
                scanner.stopScan(scanCallback);
            } catch (Exception ignored) {}
        }
        scanCallback = null;
    }

    private void finishActiveScan(boolean restoreState) {
        if (scanTimeoutRunnable != null) {
            handler.removeCallbacks(scanTimeoutRunnable);
            scanTimeoutRunnable = null;
        }
        if (!connectAutoScanActive) {
            stopBleScanOnly();
        }
        if (scanCompletion != null) {
            ScanCompletion cb = scanCompletion;
            scanCompletion = null;
            List<JSObject> devices = new ArrayList<>(scanResults.values());
            if (restoreState && "scanning".equals(connectionState)) {
                setState(sessionDeviceInfo != null ? "ready" : "disconnected", sessionDeviceInfo, null);
            }
            cb.onSuccess(devices);
        } else if (restoreState && "scanning".equals(connectionState)) {
            setState(sessionDeviceInfo != null ? "ready" : "disconnected", sessionDeviceInfo, null);
        }
    }

    private void connectToDevice(BluetoothDevice device) {
        connectedDevice = device;
        emitDebug("info", "Connecting GATT to " + device.getAddress(), null);
        try {
            gatt = device.connectGatt(context, false, gattCallback, BluetoothDevice.TRANSPORT_LE);
        } catch (Exception e) {
            failPendingConnect("Failed to connect GATT: " + e.getMessage());
        }
    }

    private final BluetoothGattCallback gattCallback = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int newState) {
            handler.post(() -> {
                if (g != gatt) {
                    return;
                }
                if (status != BluetoothGatt.GATT_SUCCESS || newState == BluetoothProfile.STATE_DISCONNECTED) {
                    String reason = "Disconnected (GATT status " + status + ").";
                    if (connectCompletion != null) {
                        failPendingConnect(reason);
                    } else {
                        teardownConnection(reason, true);
                    }
                    return;
                }
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    emitDebug("info", "GATT connected; discovering services", null);
                    if (!g.discoverServices()) {
                        failPendingConnect("Unable to start BLE service discovery.");
                    }
                }
            });
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt g, int status) {
            handler.post(() -> {
                if (g != gatt) {
                    return;
                }
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    failPendingConnect("BLE service discovery failed (GATT " + status + ").");
                    return;
                }

                for (BluetoothGattService svc : g.getServices()) {
                    for (BluetoothGattCharacteristic ch : svc.getCharacteristics()) {
                        UUID u = ch.getUuid();
                        if (BlueDriverProtocol.CMD_UUID.equals(u)) {
                            cmdChar = ch;
                        } else if (BlueDriverProtocol.DATA_UUID.equals(u)) {
                            dataChar = ch;
                        } else if (BlueDriverProtocol.STATUS_UUID.equals(u)) {
                            statusChar = ch;
                        } else if (BlueDriverProtocol.PAIR_TRIGGER_UUID.equals(u)) {
                            pairTriggerChar = ch;
                        } else if (BlueDriverProtocol.MODEL_NUMBER_UUID.equals(u)) {
                            modelChar = ch;
                        } else if (BlueDriverProtocol.FIRMWARE_REVISION_UUID.equals(u)) {
                            firmwareChar = ch;
                        }
                    }
                }

                if (cmdChar == null || dataChar == null) {
                    failPendingConnect("BlueDriver CMD/DATA characteristics were not found.");
                    return;
                }

                final long epoch = connectionEpoch;
                subscribeCharacteristic(cmdChar, () ->
                    subscribeCharacteristic(dataChar, () -> {
                        if (statusChar != null) {
                            subscribeCharacteristic(statusChar, () -> afterSubscriptions(epoch));
                        } else {
                            afterSubscriptions(epoch);
                        }
                    })
                );
            });
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            byte[] raw = c.getValue();
            byte[] copy = raw == null ? new byte[0] : raw.clone();
            handler.post(() -> {
                if (g == gatt) {
                    handleNotification(c.getUuid(), copy);
                }
            });
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] value) {
            byte[] copy = value == null ? new byte[0] : value.clone();
            handler.post(() -> {
                if (g == gatt) {
                    handleNotification(c.getUuid(), copy);
                }
            });
        }

        @Override
        public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
            handler.post(() -> {
                if (
                    g != gatt ||
                    currentGattOp == null ||
                    currentGattOp.kind != GattOpKind.WRITE_CHAR ||
                    !currentGattOp.characteristic.getUuid().equals(c.getUuid())
                ) {
                    return;
                }
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    emitDebug("warn", "GATT write status " + status + " on " + c.getUuid(), null);
                }
                finishGattOp();
            });
        }

        @Override
        public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int status) {
            handler.post(() -> {
                if (g != gatt || currentGattOp == null || currentGattOp.kind != GattOpKind.WRITE_DESC) {
                    return;
                }
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    UUID chUuid = d.getCharacteristic().getUuid();
                    if (BlueDriverProtocol.CMD_UUID.equals(chUuid) || BlueDriverProtocol.DATA_UUID.equals(chUuid)) {
                        failPendingConnect("Failed to subscribe to notifications (GATT " + status + ").");
                        return;
                    }
                }
                finishGattOp();
            });
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
            byte[] raw = c.getValue();
            byte[] copy = raw == null ? new byte[0] : raw.clone();
            handler.post(() -> handleCharacteristicRead(g, c, copy, status));
        }

        @Override
        public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] value, int status) {
            byte[] copy = value == null ? new byte[0] : value.clone();
            handler.post(() -> handleCharacteristicRead(g, c, copy, status));
        }
    };

    private void handleCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] value, int status) {
        if (g != gatt || currentGattOp == null || currentGattOp.kind != GattOpKind.READ_CHAR) {
            return;
        }
        UUID uuid = c.getUuid();
        if (status == BluetoothGatt.GATT_SUCCESS && value.length > 0) {
            if (BlueDriverProtocol.MODEL_NUMBER_UUID.equals(uuid)) {
                String text = new String(value, StandardCharsets.US_ASCII).replace("\0", "").trim();
                if (!text.isEmpty()) {
                    deviceModel = text;
                }
            } else if (BlueDriverProtocol.FIRMWARE_REVISION_UUID.equals(uuid)) {
                String text = new String(value, StandardCharsets.US_ASCII).replace("\0", "").trim();
                if (!text.isEmpty()) {
                    deviceFirmware = text;
                }
            } else if (BlueDriverProtocol.PAIR_TRIGGER_UUID.equals(uuid)) {
                emitDebug("info", "SMP pair trigger read succeeded", BlueDriverProtocol.hexString(value));
            }
        } else if (BlueDriverProtocol.PAIR_TRIGGER_UUID.equals(uuid)) {
            emitDebug("warn", "Pair trigger read status " + status + " (continuing)", null);
        }
        finishGattOp();
    }

    private void subscribeCharacteristic(BluetoothGattCharacteristic ch, Runnable next) {
        if (gatt == null || !gatt.setCharacteristicNotification(ch, true)) {
            failPendingConnect("Unable to enable local notifications for " + ch.getUuid());
            return;
        }
        BluetoothGattDescriptor ccc = ch.getDescriptor(BlueDriverProtocol.CCCD_UUID);
        if (ccc == null) {
            next.run();
            return;
        }
        boolean useNotify = (ch.getProperties() & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0;
        byte[] value = useNotify ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE;
        enqueueGattOp(new GattOp(GattOpKind.WRITE_DESC, null, ccc, value, next), false);
    }

    private void afterSubscriptions(long epoch) {
        if (epoch != connectionEpoch || gatt == null) {
            return;
        }
        Runnable afterPair = () -> readMetadataThenInit(epoch);
        if (pairTriggerChar != null) {
            enqueueGattOp(new GattOp(GattOpKind.READ_CHAR, pairTriggerChar, null, null, afterPair), false);
        } else {
            afterPair.run();
        }
    }

    private void readMetadataThenInit(long epoch) {
        if (epoch != connectionEpoch || gatt == null) {
            return;
        }
        Runnable startInit = () -> startLmInitialization(epoch);
        if (modelChar != null && firmwareChar != null) {
            enqueueGattOp(
                new GattOp(GattOpKind.READ_CHAR, modelChar, null, null, () ->
                    enqueueGattOp(new GattOp(GattOpKind.READ_CHAR, firmwareChar, null, null, startInit), false)
                ),
                false
            );
        } else if (modelChar != null) {
            enqueueGattOp(new GattOp(GattOpKind.READ_CHAR, modelChar, null, null, startInit), false);
        } else if (firmwareChar != null) {
            enqueueGattOp(new GattOp(GattOpKind.READ_CHAR, firmwareChar, null, null, startInit), false);
        } else {
            startInit.run();
        }
    }

    private void startLmInitialization(long epoch) {
        if (epoch != connectionEpoch || gatt == null || dataChar == null) {
            return;
        }
        setState("initializing", null, null);
        firstLmiRetryUsed = false;
        initIndex = 0;
        osapiVersion = null;
        protocolCode = "0";
        protocolName = "Auto";

        emitDebug("tx", "DATA credit open 00FF7F", "00FF7F");
        enqueueGattOp(
            new GattOp(GattOpKind.WRITE_CHAR, dataChar, null, Arrays.copyOf(BlueDriverProtocol.CREDIT_WINDOW_OPEN, 3), () ->
                handler.postDelayed(() -> runLmInitStep(epoch), 250)
            ),
            false
        );
    }

    private void runLmInitStep(long epoch) {
        if (epoch != connectionEpoch || gatt == null) {
            return;
        }
        if (initIndex >= BlueDriverProtocol.LM_INIT_SEQUENCE.length) {
            if ("exhaustive".equals(connectTargetTimingMode)) {
                enqueueCommand(
                    "LMX1",
                    4000,
                    new CommandCompletion() {
                        @Override
                        public void onSuccess(JSObject result) {
                            if (epoch != connectionEpoch) {
                                return;
                            }
                            if (Boolean.TRUE.equals(result.getBoolean("complete", false))) {
                                completeInitialization("exhaustive");
                            } else {
                                failPendingConnect("Failed to switch to exhaustive timing mode (LMX1).");
                            }
                        }

                        @Override
                        public void onError(String message) {
                            if (epoch == connectionEpoch) {
                                failPendingConnect(message);
                            }
                        }
                    }
                );
            } else {
                completeInitialization("fast");
            }
            return;
        }

        final String step = BlueDriverProtocol.LM_INIT_SEQUENCE[initIndex];
        int timeoutMs = "LMDP".equals(step) ? 8500 : 4500;
        enqueueCommand(
            step,
            timeoutMs,
            new CommandCompletion() {
                @Override
                public void onSuccess(JSObject result) {
                    if (epoch != connectionEpoch || gatt == null) {
                        return;
                    }
                    boolean complete = Boolean.TRUE.equals(result.getBoolean("complete", false));
                    String rawResponse = result.getString("rawResponse", "");
                    if (!complete) {
                        if (initIndex == 0 && !firstLmiRetryUsed && dataChar != null) {
                            firstLmiRetryUsed = true;
                            emitDebug("warn", "First LMI timed out — reopening DATA credits and retrying once", "00FF7F");
                            enqueueGattOp(
                                new GattOp(
                                    GattOpKind.WRITE_CHAR,
                                    dataChar,
                                    null,
                                    Arrays.copyOf(BlueDriverProtocol.CREDIT_WINDOW_OPEN, 3),
                                    () -> handler.postDelayed(() -> runLmInitStep(epoch), 550)
                                ),
                                false
                            );
                            return;
                        }
                        failPendingConnect("BlueDriver LM initialization timed out at step " + step + ".");
                        return;
                    }

                    if ("LMI".equals(step)) {
                        String parsed = BlueDriverProtocol.parseOsapiVersion(rawResponse);
                        if (parsed != null) {
                            osapiVersion = parsed;
                        }
                    } else if ("LMDP".equals(step)) {
                        protocolCode = BlueDriverProtocol.parseProtocolCode(rawResponse);
                        protocolName = BlueDriverProtocol.protocolNameForCode(protocolCode, rawResponse);
                    }

                    initIndex++;
                    handler.postDelayed(() -> runLmInitStep(epoch), 60);
                }

                @Override
                public void onError(String message) {
                    if (epoch == connectionEpoch) {
                        failPendingConnect(message);
                    }
                }
            }
        );
    }

    private void completeInitialization(String timingMode) {
        if (connectTimeoutRunnable != null) {
            handler.removeCallbacks(connectTimeoutRunnable);
            connectTimeoutRunnable = null;
        }
        JSObject info = new JSObject();
        info.put("deviceId", connectedDevice != null ? connectedDevice.getAddress() : "");
        String name = connectedDevice != null ? connectedDevice.getName() : null;
        info.put("name", (name == null || name.isEmpty()) ? "BlueDriver" : name);
        if (deviceModel != null) {
            info.put("model", deviceModel);
        }
        if (deviceFirmware != null) {
            info.put("firmware", deviceFirmware);
        }
        if (osapiVersion != null) {
            info.put("osapiVersion", osapiVersion);
        }
        info.put("protocolCode", protocolCode);
        info.put("protocolName", protocolName);
        info.put("timingMode", timingMode);

        sessionDeviceInfo = info;
        setState("ready", info, null);
        ConnectCompletion cb = connectCompletion;
        connectCompletion = null;
        if (cb != null) {
            cb.onSuccess(info);
        }
    }

    // ---- Serialized GATT queue ----

    private void enqueueGattOp(GattOp op, boolean highPriority) {
        if (highPriority) {
            gattQueue.addFirst(op);
        } else {
            gattQueue.addLast(op);
        }
        pumpGattQueue();
    }

    @SuppressWarnings("deprecation")
    private void pumpGattQueue() {
        if (currentGattOp != null || gattQueue.isEmpty() || gatt == null) {
            if (currentGattOp == null && gattQueue.isEmpty()) {
                maybeCompleteActiveCommand();
            }
            return;
        }

        currentGattOp = gattQueue.removeFirst();
        boolean started = false;
        try {
            if (currentGattOp.kind == GattOpKind.WRITE_CHAR) {
                BluetoothGattCharacteristic ch = currentGattOp.characteristic;
                int writeType = BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    started = gatt.writeCharacteristic(ch, currentGattOp.bytes, writeType) == BluetoothGatt.GATT_SUCCESS;
                } else {
                    ch.setWriteType(writeType);
                    ch.setValue(currentGattOp.bytes);
                    started = gatt.writeCharacteristic(ch);
                }
            } else if (currentGattOp.kind == GattOpKind.WRITE_DESC) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    started = gatt.writeDescriptor(currentGattOp.descriptor, currentGattOp.bytes) == BluetoothGatt.GATT_SUCCESS;
                } else {
                    currentGattOp.descriptor.setValue(currentGattOp.bytes);
                    started = gatt.writeDescriptor(currentGattOp.descriptor);
                }
            } else if (currentGattOp.kind == GattOpKind.READ_CHAR) {
                started = gatt.readCharacteristic(currentGattOp.characteristic);
            }
        } catch (Exception e) {
            emitDebug("warn", "GATT op exception: " + e.getMessage(), null);
            started = false;
        }

        if (!started) {
            GattOp failed = currentGattOp;
            currentGattOp = null;
            if (failed.kind == GattOpKind.READ_CHAR) {
                if (failed.after != null) {
                    handler.post(failed.after);
                }
                handler.post(this::pumpGattQueue);
            } else {
                emitDebug("warn", "GATT operation failed to start", null);
                if (connectCompletion != null) {
                    failPendingConnect("Bluetooth GATT operation failed to start.");
                } else {
                    handler.post(this::pumpGattQueue);
                }
            }
            return;
        }

        final GattOp sent = currentGattOp;
        gattOpFallbackRunnable = () -> {
            if (currentGattOp != sent) {
                return;
            }
            if (sent.kind == GattOpKind.WRITE_DESC) {
                failPendingConnect("Bluetooth notification subscription timed out.");
                return;
            }
            // Some Android stacks omit callbacks for WRITE_TYPE_NO_RESPONSE or cached pair reads.
            finishGattOp();
        };
        int fallbackMs = sent.kind == GattOpKind.WRITE_DESC ? 4000 : (sent.kind == GattOpKind.READ_CHAR ? 6000 : 350);
        handler.postDelayed(gattOpFallbackRunnable, fallbackMs);
    }

    private void finishGattOp() {
        if (currentGattOp == null) {
            return;
        }
        if (gattOpFallbackRunnable != null) {
            handler.removeCallbacks(gattOpFallbackRunnable);
            gattOpFallbackRunnable = null;
        }
        Runnable after = currentGattOp.after;
        currentGattOp = null;
        if (after != null) {
            handler.post(after);
        }
        handler.post(this::pumpGattQueue);
    }

    // ---- Notifications & Command queue ----

    private void handleNotification(UUID uuid, byte[] value) {
        if (BlueDriverProtocol.CMD_UUID.equals(uuid)) {
            emitDebug("rx", "CMD ACK (" + value.length + "B)", BlueDriverProtocol.hexString(value));
            return;
        }
        if (BlueDriverProtocol.STATUS_UUID.equals(uuid)) {
            String hex = BlueDriverProtocol.hexString(value);
            emitDebug("rx", "STATUS (" + value.length + "B)", hex);
            delegate.onStatusNotification(hex);
            return;
        }
        if (!BlueDriverProtocol.DATA_UUID.equals(uuid) || value.length == 0) {
            return;
        }

        // Priority flow-control ACK: without this, BlueDriver stalls after the first fragment.
        if (dataChar != null) {
            enqueueGattOp(new GattOp(GattOpKind.WRITE_CHAR, dataChar, null, BlueDriverProtocol.fragmentAck(value.length), null), true);
        }

        String chunk = BlueDriverProtocol.decodeFragment(value);
        emitDebug("rx", "DATA (" + value.length + "B): " + chunk.replace("\r", "\\r"), BlueDriverProtocol.hexString(value));

        if (activeCommand != null) {
            activeFragments++;
            responseBuffer.append(chunk);
            if (responseBuffer.length() > MAX_RESPONSE_BYTES) {
                finishActiveCommand(false);
                return;
            }
            if (responseBuffer.indexOf(">") >= 0) {
                promptSeen = true;
                maybeCompleteActiveCommand();
            }
        }
    }

    private void enqueueCommand(String command, int timeoutMs, CommandCompletion completion) {
        commandQueue.addLast(new QueuedCommand(command, timeoutMs, completion));
        pumpCommandQueue();
    }

    private void pumpCommandQueue() {
        if (activeCommand != null || commandQueue.isEmpty()) {
            return;
        }
        if (gatt == null || cmdChar == null) {
            failAllQueuedCommands("BlueDriver is not connected.");
            return;
        }

        activeCommand = commandQueue.removeFirst();
        responseBuffer.setLength(0);
        promptSeen = false;
        activeFragments = 0;
        activeStartMs = SystemClock.elapsedRealtime();

        byte[] encoded = BlueDriverProtocol.encodeCommand(activeCommand.command);
        emitDebug("tx", "CMD -> " + activeCommand.command, BlueDriverProtocol.hexString(encoded));

        enqueueGattOp(new GattOp(GattOpKind.WRITE_CHAR, cmdChar, null, encoded, null), false);

        final QueuedCommand sent = activeCommand;
        commandTimeoutRunnable = () -> {
            if (activeCommand == sent) {
                finishActiveCommand(false);
            }
        };
        handler.postDelayed(commandTimeoutRunnable, activeCommand.timeoutMs);
    }

    private void maybeCompleteActiveCommand() {
        if (!promptSeen || activeCommand == null || currentGattOp != null || !gattQueue.isEmpty()) {
            return;
        }
        finishActiveCommand(true);
    }

    private void finishActiveCommand(boolean complete) {
        if (activeCommand == null) {
            return;
        }
        if (commandTimeoutRunnable != null) {
            handler.removeCallbacks(commandTimeoutRunnable);
            commandTimeoutRunnable = null;
        }

        QueuedCommand done = activeCommand;
        String rawResponse = responseBuffer.toString();
        int fragments = activeFragments;
        long roundTripMs = Math.max(0, SystemClock.elapsedRealtime() - activeStartMs);

        activeCommand = null;
        responseBuffer.setLength(0);
        promptSeen = false;
        activeFragments = 0;

        JSObject result = new JSObject();
        result.put("command", done.command);
        result.put("rawResponse", rawResponse);
        result.put("cleanedResponse", BlueDriverProtocol.cleanResponse(rawResponse));
        result.put("complete", complete);
        result.put("classification", BlueDriverProtocol.classifyResponse(rawResponse, complete));
        result.put("roundTripMs", roundTripMs);
        result.put("fragments", fragments);

        done.completion.onSuccess(result);
        handler.post(this::pumpCommandQueue);
    }

    private void failAllQueuedCommands(String reason) {
        if (commandTimeoutRunnable != null) {
            handler.removeCallbacks(commandTimeoutRunnable);
            commandTimeoutRunnable = null;
        }
        if (activeCommand != null) {
            QueuedCommand active = activeCommand;
            activeCommand = null;
            responseBuffer.setLength(0);
            promptSeen = false;
            activeFragments = 0;
            active.completion.onError(reason);
        }
        while (!commandQueue.isEmpty()) {
            commandQueue.removeFirst().completion.onError(reason);
        }
    }

    private void failPendingConnect(String reason) {
        ConnectCompletion cb = connectCompletion;
        connectCompletion = null;
        teardownConnection(reason, true);
        if (cb != null) {
            cb.onError(reason);
        }
    }

    private void teardownConnection(String reason, boolean emitState) {
        connectionEpoch++;
        connectAutoScanActive = false;
        stopBleScanOnly();

        if (connectTimeoutRunnable != null) {
            handler.removeCallbacks(connectTimeoutRunnable);
            connectTimeoutRunnable = null;
        }
        if (gattOpFallbackRunnable != null) {
            handler.removeCallbacks(gattOpFallbackRunnable);
            gattOpFallbackRunnable = null;
        }

        String disconnectReason = reason != null ? reason : "BlueDriver disconnected.";
        failAllQueuedCommands(disconnectReason);

        if (connectCompletion != null) {
            ConnectCompletion cb = connectCompletion;
            connectCompletion = null;
            cb.onError(disconnectReason);
        }

        currentGattOp = null;
        gattQueue.clear();
        initIndex = 0;
        firstLmiRetryUsed = false;
        deviceModel = null;
        deviceFirmware = null;
        osapiVersion = null;
        protocolCode = "0";
        protocolName = "Auto";
        sessionDeviceInfo = null;
        connectedDevice = null;
        cmdChar = null;
        dataChar = null;
        statusChar = null;
        pairTriggerChar = null;
        modelChar = null;
        firmwareChar = null;

        BluetoothGatt old = gatt;
        gatt = null;
        if (old != null) {
            try {
                old.disconnect();
            } catch (Exception ignored) {}
            try {
                old.close();
            } catch (Exception ignored) {}
        }

        if (emitState && !"disconnected".equals(connectionState)) {
            setState("disconnected", null, reason);
        } else if (!emitState) {
            connectionState = "disconnected";
        }
    }

    private JSObject buildDeviceSummary(String deviceId, String name, Integer rssi, boolean bonded) {
        JSObject obj = new JSObject();
        obj.put("deviceId", deviceId);
        obj.put("name", name);
        obj.put("bonded", bonded);
        if (rssi != null) {
            obj.put("rssi", rssi);
        }
        return obj;
    }

    private void setState(String state, JSObject deviceInfo, String reason) {
        connectionState = state;
        delegate.onConnectionStateChanged(state, deviceInfo, reason);
    }

    private void emitDebug(String direction, String message, String wireHex) {
        if (!debugEnabled) {
            return;
        }
        delegate.onDebugLog(direction, message, wireHex);
    }
}
