import 'dart:isolate';
import 'package:flutter_foreground_task/flutter_foreground_task.dart';
import 'data_bridge_service.dart'; // The service we built in the previous step

// This is the "Engine" that runs even if the UI is closed
class MyTaskHandler extends TaskHandler {
  final DataBridgeService _bridge = DataBridgeService();

  @override
  void onStart(DateTime timestamp, SendPort? sendPort) async {
    // Start the BLE Scan and GPS Logic
    _bridge.init(); 
  }

  @override
  void onRepeatEvent(DateTime timestamp, SendPort? sendPort) async {
    // Optional: Keep-alive logic
  }

  @override
  void onDestroy(DateTime timestamp, SendPort? sendPort) async {
    // Cleanup connections here
  }
}

// Global initialization function
void initForegroundTask() {
  FlutterForegroundTask.init(
    androidNotificationOptions: AndroidNotificationOptions(
      channelId: 'bridge_service',
      channelName: 'BLE Data Bridge',
      channelDescription: 'Maintains connection to BLE device and GPS',
      channelImportance: NotificationChannelImportance.LOW,
      priority: NotificationPriority.LOW,
      iconData: const NotificationIconData(
        resType: ResourceType.mipmap,
        resPrefix: ResourcePrefix.ic,
        name: 'launcher',
      ),
    ),
    iosNotificationOptions: const IOSNotificationOptions(
      showNotification: true,
      playSound: false,
    ),
    foregroundTaskOptions: const ForegroundTaskOptions(
      interval: 5000,
      isOnceEvent: false,
      autoRunOnBoot: true,
      allowWakeLock: true,
      allowWifiLock: true,
    ),
  );
}