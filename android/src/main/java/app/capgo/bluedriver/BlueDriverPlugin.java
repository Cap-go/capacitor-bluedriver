package app.capgo.bluedriver;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.List;

@CapacitorPlugin(
    name = "BlueDriver",
    permissions = {
        @Permission(alias = "bluetooth", strings = {Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT}),
        @Permission(alias = "location", strings = {Manifest.permission.ACCESS_FINE_LOCATION})
    }
)
public class BlueDriverPlugin extends Plugin implements BlueDriver.Delegate {

    private BlueDriver implementation;

    @Override
    public void load() {
        implementation = new BlueDriver(getContext(), this);
    }

    @Override
    protected void handleOnDestroy() {
        if (implementation != null) {
            implementation.destroy();
        }
        super.handleOnDestroy();
    }

    private String requiredPermissionAlias() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? "bluetooth" : "location";
    }

    private boolean hasRequiredBluetoothPermissions() {
        return getPermissionState(requiredPermissionAlias()) == PermissionState.GRANTED;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        call.resolve(implementation.getAvailability());
    }

    @PluginMethod
    @Override
    public void checkPermissions(PluginCall call) {
        PermissionState state = getPermissionState(requiredPermissionAlias());
        JSObject ret = new JSObject();
        ret.put("bluetooth", state.toString());
        call.resolve(ret);
    }

    @PluginMethod
    @Override
    public void requestPermissions(PluginCall call) {
        requestPermissionForAlias(requiredPermissionAlias(), call, "bluetoothPermissionsCallback");
    }

    @PermissionCallback
    private void bluetoothPermissionsCallback(PluginCall call) {
        PermissionState state = getPermissionState(requiredPermissionAlias());
        JSObject ret = new JSObject();
        ret.put("bluetooth", state.toString());
        call.resolve(ret);
    }

    @PluginMethod
    public void scan(PluginCall call) {
        if (!hasRequiredBluetoothPermissions()) {
            call.reject("Bluetooth permission is required. Call requestPermissions() first.");
            return;
        }
        int timeoutMs = call.getInt("timeoutMs", 8000);
        boolean includeBonded = Boolean.TRUE.equals(call.getBoolean("includeBonded", true));

        implementation.scan(
            timeoutMs,
            includeBonded,
            new BlueDriver.ScanCompletion() {
                @Override
                public void onSuccess(List<JSObject> devices) {
                    JSArray arr = new JSArray();
                    for (JSObject device : devices) {
                        arr.put(device);
                    }
                    JSObject ret = new JSObject();
                    ret.put("devices", arr);
                    call.resolve(ret);
                }

                @Override
                public void onError(String message) {
                    call.reject(message);
                }
            }
        );
    }

    @PluginMethod
    public void stopScan(PluginCall call) {
        implementation.stopScan(call::resolve);
    }

    @PluginMethod
    public void connect(PluginCall call) {
        if (!hasRequiredBluetoothPermissions()) {
            call.reject("Bluetooth permission is required. Call requestPermissions() first.");
            return;
        }
        String deviceId = call.getString("deviceId");
        int timeoutMs = call.getInt("timeoutMs", 15000);
        String timingMode = call.getString("timingMode", "fast");
        boolean debug = Boolean.TRUE.equals(call.getBoolean("debug", false));

        implementation.connect(
            deviceId,
            timeoutMs,
            timingMode,
            debug,
            new BlueDriver.ConnectCompletion() {
                @Override
                public void onSuccess(JSObject deviceInfo) {
                    call.resolve(deviceInfo);
                }

                @Override
                public void onError(String message) {
                    call.reject(message);
                }
            }
        );
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        implementation.disconnect(call::resolve);
    }

    @PluginMethod
    public void getConnectionState(PluginCall call) {
        call.resolve(implementation.getConnectionState());
    }

    @PluginMethod
    public void setTimingMode(PluginCall call) {
        String mode = call.getString("mode");
        if (!"fast".equals(mode) && !"exhaustive".equals(mode)) {
            call.reject("Invalid timing mode. Expected 'fast' or 'exhaustive'.");
            return;
        }
        implementation.setTimingMode(
            mode,
            new BlueDriver.VoidCompletion() {
                @Override
                public void onSuccess() {
                    call.resolve();
                }

                @Override
                public void onError(String message) {
                    call.reject(message);
                }
            }
        );
    }

    @PluginMethod
    public void sendRawCommand(PluginCall call) {
        String command = call.getString("command");
        if (command == null || command.trim().isEmpty()) {
            call.reject("command is required.");
            return;
        }
        int timeoutMs = call.getInt("timeoutMs", 4000);
        implementation.sendRawCommand(
            command,
            timeoutMs,
            new BlueDriver.CommandCompletion() {
                @Override
                public void onSuccess(JSObject result) {
                    call.resolve(result);
                }

                @Override
                public void onError(String message) {
                    call.reject(message);
                }
            }
        );
    }

    @PluginMethod
    public void getPluginVersion(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("version", implementation.getPluginVersion());
        call.resolve(ret);
    }

    // ---- BlueDriver.Delegate ----

    @Override
    public void onDeviceFound(JSObject device) {
        notifyListeners("deviceFound", device);
    }

    @Override
    public void onConnectionStateChanged(String state, JSObject deviceInfo, String reason) {
        JSObject payload = new JSObject();
        payload.put("state", state);
        if (deviceInfo != null) {
            payload.put("device", deviceInfo);
        }
        if (reason != null) {
            payload.put("reason", reason);
        }
        notifyListeners("connectionStateChanged", payload);
    }

    @Override
    public void onStatusNotification(String hex) {
        JSObject payload = new JSObject();
        payload.put("hex", hex);
        payload.put("timestamp", System.currentTimeMillis());
        notifyListeners("statusNotification", payload);
    }

    @Override
    public void onDebugLog(String direction, String message, String wireHex) {
        JSObject payload = new JSObject();
        payload.put("direction", direction);
        payload.put("message", message);
        if (wireHex != null) {
            payload.put("wireHex", wireHex);
        }
        payload.put("timestamp", System.currentTimeMillis());
        notifyListeners("debugLog", payload);
    }
}
