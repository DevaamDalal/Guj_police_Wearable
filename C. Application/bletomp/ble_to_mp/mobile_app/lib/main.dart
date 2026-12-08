import 'dart:io';
import 'dart:ui' as ui;
import 'package:firebase_core/firebase_core.dart';
import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import 'package:permission_handler/permission_handler.dart';
import 'dart:convert';
import 'package:geolocator/geolocator.dart';
import 'package:intl/intl.dart';
import 'package:flutter_background_service/flutter_background_service.dart';
import 'package:flutter_background_service_android/flutter_background_service_android.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import 'package:encrypt/encrypt.dart' as enc;
import 'app_config.dart';
import 'localization.dart';
import 'profile_screen.dart'; // Ensure profile screen is correctly imported
import 'profile_setup_screen.dart';
import 'package:dart_jsonwebtoken/dart_jsonwebtoken.dart';
import 'package:vibration/vibration.dart';
import 'login_screen.dart';
import 'threshold_service.dart';
import 'admin_settings_screen.dart';
import 'user_thresholds_screen.dart';
import 'user_manual_screen.dart';
import 'user_training_screen.dart';
import 'graph_painter.dart';
import 'package:vibration/vibration.dart';
import 'package:socket_io_client/socket_io_client.dart' as IO;
import 'package:web_socket_channel/web_socket_channel.dart';
import 'package:web_socket_channel/io.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    await Firebase.initializeApp();
  } catch (e) {
    print('Firebase Init Skip: $e');
  }
  await initializeService();
  await AppLocalizations.loadLanguage();
  await ThresholdService().init();

  final prefs = await SharedPreferences.getInstance();
  final bool isLoggedIn = prefs.getBool('is_logged_in') ?? false;
  final bool profileCompleted = prefs.getBool('profile_completed') ?? false;

  // Load local history into BridgeManager before app starts
  await BridgeManager().loadLocalHistory();

  // Request Battery Optimization Exemption
  if (Platform.isAndroid) {
    await Permission.ignoreBatteryOptimizations.request();
  }

  runApp(MyApp(isLoggedIn: isLoggedIn, profileCompleted: profileCompleted));
}

// Global Discovery State
String? globalServerIp;
int globalServerPort = 8080;

Future<void> initializeService() async {
  final service = FlutterBackgroundService();

  await service.configure(
    androidConfiguration: AndroidConfiguration(
      onStart: onStart,
      autoStart: true,
      isForegroundMode: true,
      autoStartOnBoot: true,
      notificationChannelId: 'foreground_service',
      initialNotificationTitle: 'Spandan',
      initialNotificationContent: 'System Protection Active',
      foregroundServiceTypes: [
        AndroidForegroundType.location,
        AndroidForegroundType.dataSync,
      ],
    ),
    iosConfiguration: IosConfiguration(
      autoStart: true,
      onForeground: onStart,
      onBackground: onIosBackground,
    ),
  );
}

@pragma('vm:entry-point')
Future<bool> onStart(ServiceInstance service) async {
  if (service is AndroidServiceInstance) {
    service.on('setAsForeground').listen((event) {
      service.setAsForegroundService();
    });
    service.on('setAsBackground').listen((event) {
      service.setAsBackgroundService();
    });
  }

  // Background Bridging State
  bool bgIsBridging = false;
  String? bgSessionId;
  String? bgServerIp;
  int bgServerPort = 8080;
  List<String> bgSampleBuffer = [];
  Timer? bgDataTimer;
  Timer? bgSendTimer;
  StreamSubscription? bgBleSub;
  BluetoothDevice? bgDevice;
  bool _isBgProcessing = false; // Re-entrancy guard
  IOWebSocketChannel? bgRawSocket;
  StreamSubscription? bgStateSub;
  bool _hasVibratedDataStop = false;
  bool _hasVibratedDisconnect = false;
  DateTime? _disconnectTime;

  // --- PERSISTENT OFFLINE QUEUE (Disk + RAM) ---
  List<Map<String, dynamic>> offlineQueue = [];

  final prefs = await SharedPreferences.getInstance();

  // CRITICAL: Initialize ThresholdService in the background isolate
  // so alerts and vibration logic match user settings correctly.
  await ThresholdService().init();

  // Load Dynamic Network Configuration
  String? customWsUrl = prefs.getString('websocket_url');
  String? appOwnUrl = prefs.getString('app_own_url');

  // --- PERSISTENT OFFLINE STORAGE (Date-wise File-based for scalability) ---
  Future<void> _appendToOfflineFile(Map<String, dynamic> packet) async {
    try {
      final directory = await getApplicationSupportDirectory();
      String dateStr = DateFormat('yyyy-MM-dd').format(DateTime.now());
      if (packet['timestamp'] != null && packet['timestamp'].toString().length >= 10) {
        dateStr = packet['timestamp'].toString().substring(0, 10);
      }
      final file = File('${directory.path}/offline_data_$dateStr.jsonl');
      
      // Keep file size in check (approx last 2000 packets per date file)
      if (await file.exists()) {
        final stat = await file.stat();
        if (stat.size > 10 * 1024 * 1024) { // 10MB limit
          final lines = await file.readAsLines();
          if (lines.length > 1000) {
            await file.writeAsString(lines.skip(500).join("\n") + "\n");
          }
        }
      }
      await file.writeAsString(jsonEncode(packet) + "\n",
          mode: FileMode.append);
    } catch (e) {
      debugPrint("[BG-BRIDGE] File Save Error: $e");
    }
  }

  Future<List<File>> _getOfflineFiles() async {
    try {
      final directory = await getApplicationSupportDirectory();
      final dir = Directory(directory.path);
      if (!await dir.exists()) return [];
      final List<FileSystemEntity> entities = await dir.list().toList();
      final List<File> files = entities
          .whereType<File>()
          .where((file) {
            final fileName = file.path.replaceAll('\\', '/').split('/').last;
            return fileName.startsWith('offline_data_') && fileName.endsWith('.jsonl');
          })
          .toList();
      // Sort to process older dates first
      files.sort((a, b) => a.path.compareTo(b.path));
      return files;
    } catch (e) {
      debugPrint("[BG-BRIDGE] Error listing offline files: $e");
      return [];
    }
  }

  Future<int> _countOfflinePackets() async {
    try {
      final files = await _getOfflineFiles();
      int totalCount = 0;
      for (var file in files) {
        if (await file.exists()) {
          final lines = await file.readAsLines();
          totalCount += lines.where((l) => l.trim().isNotEmpty).length;
        }
      }
      return totalCount;
    } catch (e) {
      debugPrint("[BG-BRIDGE] Error counting offline packets: $e");
      return 0;
    }
  }

  Future<void> _migrateLegacyQueue() async {
    try {
      final directory = await getApplicationSupportDirectory();
      final legacyFile = File('${directory.path}/bg_data_queue.jsonl');
      if (await legacyFile.exists()) {
        final lines = await legacyFile.readAsLines();
        for (var line in lines) {
          if (line.trim().isEmpty) continue;
          try {
            final packet = Map<String, dynamic>.from(jsonDecode(line));
            await _appendToOfflineFile(packet);
          } catch (e) {
            debugPrint("[BG-BRIDGE] Error migrating packet: $e");
          }
        }
        await legacyFile.delete();
        debugPrint("[BG-BRIDGE] Legacy queue migrated successfully.");
      }
    } catch (e) {
      debugPrint("[BG-BRIDGE] Legacy migration error: $e");
    }
  }

  void _connectSocket(String ip, int port, ServiceInstance service) {
    if (bgRawSocket != null) {
      bgRawSocket!.sink.close();
      bgRawSocket = null;
    }

    String wsUrl =
        (customWsUrl != null && customWsUrl!.isNotEmpty) ? customWsUrl! : ip;

    // Only derive if not a full websocket protocol string
    if (!wsUrl.startsWith('ws://') && !wsUrl.startsWith('wss://')) {
      if (wsUrl.contains('ngrok') ||
          wsUrl.contains('loca.lt') ||
          wsUrl.contains('.lt')) {
        wsUrl = wsUrl.replaceAll(RegExp(r'http://|https://'), 'wss://');
        if (!wsUrl.startsWith('wss://')) wsUrl = 'wss://$wsUrl';
        wsUrl = wsUrl.replaceAll(':8080', '');
        if (wsUrl.endsWith('/')) wsUrl = wsUrl.substring(0, wsUrl.length - 1);
        wsUrl = '$wsUrl:443/ws'; // Explicit HTTPS port for ngrok WS
      } else {
        if (!wsUrl.startsWith('http')) wsUrl = 'ws://$wsUrl:$port';
        wsUrl = wsUrl
            .replaceAll('http://', 'ws://')
            .replaceAll('https://', 'wss://');
        if (!wsUrl.endsWith('/'))
          wsUrl = '$wsUrl/ws';
        else
          wsUrl = '${wsUrl}ws';
      }
    }

    try {
      debugPrint("[BG-BRIDGE] Connecting RAW WS: $wsUrl");
      bgRawSocket = IOWebSocketChannel.connect(
        Uri.parse(wsUrl),
        headers: {
          'ngrok-skip-browser-warning': 'true',
          'User-Agent': 'Spandan-App'
        },
      );

      bgRawSocket!.stream.listen(
        (message) {
          try {
            final data = jsonDecode(message);
            if (data['type'] == 'welcome') {
              debugPrint("[BG-BRIDGE] RAW WS Connected ✅");
              service.invoke('updateNotification', {
                'title': 'Spandan',
                'content': 'RAW WS Sync Active ⚡'
              });
            } else if (data['event'] == 'ack') {
              // Extract AI Cond from result echo
              String? cond = data['app_message'] ?? data['ai_state'];
              if (cond != null && cond.isNotEmpty) {
                service.invoke('vitalsUpdate', {'ai_condition': cond});
              }
            }
          } catch (e) {}
        },
        onError: (e) => debugPrint("[BG-BRIDGE] RAW WS Error: $e"),
        onDone: () => debugPrint("[BG-BRIDGE] RAW WS Closed"),
      );
    } catch (e) {
      debugPrint("[BG-BRIDGE] RAW WS Init Error: $e");
    }
  }

  // Load last known server details for immediate offline fallback
  bgServerIp = prefs.getString('server_ip');
  bgServerPort = prefs.getInt('server_port') ?? 8080;

  // Trigger legacy queue migration
  await _migrateLegacyQueue();

  void _saveQueue() {
    // Save entire queue to disk for persistence across restarts
    // Limit to last 500 batches (~8 hours) to prevent overflow
    if (offlineQueue.length > 500) {
      offlineQueue.removeRange(0, offlineQueue.length - 500);
    }
    prefs.setString('bg_offline_queue', jsonEncode(offlineQueue));
  }

  Future<void> processQueue() async {
    if (_isBgProcessing) return;
    _isBgProcessing = true;

    try {
      if (bgServerIp == null || bgServerIp!.isEmpty) {
        _isBgProcessing = false;
        return;
      }

      final files = await _getOfflineFiles();
      if (files.isEmpty) {
        service.invoke('queueStatus', {'length': 0});
        _isBgProcessing = false;
        return;
      }

      final activeFile = files.first;
      final lines = await activeFile.readAsLines();
      final validLines = lines.where((l) => l.trim().isNotEmpty).toList();

      if (validLines.isEmpty) {
        // Delete empty file and proceed to next
        await activeFile.delete();
        _isBgProcessing = false;
        Future.delayed(const Duration(milliseconds: 100), () => processQueue());
        return;
      }

      final totalPendingBefore = await _countOfflinePackets();
      service.invoke('queueStatus', {'length': totalPendingBefore});

      debugPrint("[BG-BRIDGE] Sync Attempt | Pending: $totalPendingBefore");

      Map<String, dynamic> packet;
      try {
        packet = Map<String, dynamic>.from(jsonDecode(validLines.first));
      } catch (e) {
        // Corrupted line, remove it to prevent deadlock
        debugPrint("[BG-BRIDGE] Corrupt packet JSON, removing line: $e");
        validLines.removeAt(0);
        if (validLines.isEmpty) {
          await activeFile.delete();
        } else {
          await activeFile.writeAsString(validLines.join("\n") + "\n");
        }
        _isBgProcessing = false;
        Future.delayed(const Duration(milliseconds: 100), () => processQueue());
        return;
      }

      bool success = await _sendPacket(
          service, packet, bgServerIp!, bgServerPort,
          socket: bgRawSocket);

      if (success) {
        validLines.removeAt(0);
        if (validLines.isEmpty) {
          await activeFile.delete();
        } else {
          await activeFile.writeAsString(validLines.join("\n") + "\n");
        }

        final totalPendingAfter = await _countOfflinePackets();
        service.invoke('queueStatus', {'length': totalPendingAfter});

        _isBgProcessing = false; // Release lock before scheduling next
        if (totalPendingAfter > 0) {
          Future.delayed(
              const Duration(milliseconds: 500), () => processQueue());
        } else {
          service.invoke('updateNotification', {
            'title': 'Spandan Sync',
            'content': 'All Buffers Cleared ✅'
          });
        }
      } else {
        if (service is AndroidServiceInstance) {
          service.setForegroundNotificationInfo(
              title: "Offline Mode (Saving Local)",
              content: "Buffering... ($totalPendingBefore packets on Disk)");
        }
        _isBgProcessing = false;
      }
    } catch (e) {
      debugPrint("[BG-BRIDGE] Queue Error: $e");
      _isBgProcessing = false;
    }
  }

  service.on('stopService').listen((event) {
    service.stopSelf();
  });

  // Low-Power Heartbeat: Only update frequently if actively bridging
  Timer? heartbeatTimer;
  void startHeartbeat(int seconds) {
    heartbeatTimer?.cancel();
    heartbeatTimer = Timer.periodic(Duration(seconds: seconds), (timer) async {
      if (service is AndroidServiceInstance) {
        if (await service.isForegroundService()) {
          bool isLocOn = true;
          try {
            isLocOn = await Geolocator.isLocationServiceEnabled();
          } catch (_) {}
          bool isBleOn = true;
          if (bgDevice != null) {
            try {
              isBleOn = await FlutterBluePlus.isOn;
            } catch (_) {}
          }

          if (isLocOn && isBleOn) {
            service.setForegroundNotificationInfo(
              title: "Spandan",
              content:
                  "🛡️ Always-On Protection | ${DateFormat('HH:mm').format(DateTime.now())}",
            );
          }
        }
      }
    });
  }

  startHeartbeat(60); // Initial Eco mode

  // Hardware/Service Safety Watchdog (checks Location and Bluetooth when bridging)
  Timer.periodic(const Duration(seconds: 10), (timer) async {
    if (bgIsBridging) {
      bool isLocationEnabled = false;
      try {
        isLocationEnabled = await Geolocator.isLocationServiceEnabled();
      } catch (_) {}

      bool isBluetoothOn = true;
      if (bgDevice != null) {
        try {
          isBluetoothOn = await FlutterBluePlus.isOn;
        } catch (_) {}
      }

      if (!isLocationEnabled || !isBluetoothOn) {
        String errorTitle = "Action Required ⚠️";
        String errorMsg = "";
        if (!isLocationEnabled && !isBluetoothOn) {
          errorMsg = "Please enable GPS & Bluetooth to continue health tracking.";
        } else if (!isLocationEnabled) {
          errorMsg = "GPS is turned OFF. Please enable Location Services.";
        } else {
          errorMsg = "Bluetooth is turned OFF. Please enable Bluetooth.";
        }

        if (service is AndroidServiceInstance) {
          service.setForegroundNotificationInfo(
            title: errorTitle,
            content: errorMsg,
          );
        }

        // Trigger repeating vibration pattern: 1000ms vibration, 1000ms pause
        prefs.reload().then((_) {
          bool enableVib = prefs.getBool('enable_vibration') ?? true;
          if (enableVib) {
            Vibration.hasVibrator().then((has) {
              if (has == true) {
                Vibration.vibrate(pattern: [0, 1000, 1000, 1000]);
              }
            });
          }
        });

        service.invoke('vitalsUpdate', {
          'status': !isLocationEnabled ? 'GPS Disabled' : 'Bluetooth Off',
          'ai_condition': 'Check Settings'
        });
      }
    }
  });

  // Strict 1-Minute Connection & Data Flow Watchdog (User Request)
  DateTime? _lastDataReceivedAt;
  Timer.periodic(const Duration(minutes: 1), (timer) async {
    if (bgIsBridging && bgDevice != null) {
      bool isConnectionBroken = false;
      bool isDataFlowStopped = false;

      // 1. Check if the connection state is actually disconnected
      try {
        final state = await bgDevice!.connectionState.first;
        if (state != BluetoothConnectionState.connected) {
          isConnectionBroken = true;
        }
      } catch (e) {
        isConnectionBroken = true;
      }

      // 2. Check if data flow has stopped (no packet in > 60 seconds)
      if (_lastDataReceivedAt != null) {
        final silenceDuration = DateTime.now().difference(_lastDataReceivedAt!);
        if (silenceDuration.inSeconds > 60) {
          isDataFlowStopped = true;
        }
      } else {
        isDataFlowStopped = true;
      }

      // 3. Trigger vibration based on specific failure type
      if (isConnectionBroken || isDataFlowStopped) {
        debugPrint("[BG-WATCHDOG] Connection Break: $isConnectionBroken, Silence: $isDataFlowStopped");
        
        prefs.reload().then((_) {
          bool enableVib = prefs.getBool('enable_vibration') ?? true;
          if (enableVib) {
            Vibration.hasVibrator().then((has) {
              if (has == true) {
                if (isConnectionBroken && !_hasVibratedDisconnect) {
                  _hasVibratedDisconnect = true;
                  // Vibrate for 4 seconds on connection loss
                  Vibration.vibrate(duration: 4000);
                } else if (isDataFlowStopped && !isConnectionBroken && !_hasVibratedDataStop) {
                  _hasVibratedDataStop = true;
                  // Vibrate ONCE for data stop (4s pulse)
                  Vibration.vibrate(duration: 4000);
                }
              }
            });
          } else {
            if (isConnectionBroken && !_hasVibratedDisconnect) {
               _hasVibratedDisconnect = true;
            } else if (isDataFlowStopped && !isConnectionBroken && !_hasVibratedDataStop) {
               _hasVibratedDataStop = true;
            }
          }
        });

        service.invoke('updateNotification', {
          'title': isConnectionBroken ? 'Device Lost Connection ⚠️' : 'Data Flow Stopped ⚠️',
          'content': isConnectionBroken
              ? 'The sensor disconnected. Attempting strong reconnect...'
              : 'The sensor is connected but sending no data. Check range.'
        });

        _disconnectTime ??= DateTime.now();
        service.invoke('vitalsUpdate', {
          'status': isConnectionBroken ? 'Reconnecting...' : 'Data Stop Detected',
          'ai_condition': 'Link Issue.'
        });
      }
    }
  });

  // Connectivity Watchdog: Periodically try to flush queue if it has data
  Timer.periodic(const Duration(seconds: 30), (timer) async {
    if (bgServerIp != null && bgServerIp!.isNotEmpty) {
      final pendingCount = await _countOfflinePackets();
      if (pendingCount > 0) {
        debugPrint(
            "[BG-WATCHDOG] Attempting background sync for $pendingCount items...");
        processQueue();
      }
    }
  });

  // Event listeners for UI interaction
  service.on('triggerSync').listen((event) {
    debugPrint("[BG-BRIDGE] Manual Sync Triggered");
    processQueue();
  });

  service.on('setMode').listen((event) {
    bool highPerf = event?['high'] ?? false;
    debugPrint("[BG-BRIDGE] Performance Mode -> ${highPerf ? 'High' : 'Eco'}");
    startHeartbeat(highPerf ? 10 : 60);
  });

  // Listen for Start/Stop commands from UI
  service.on('startBridging').listen((event) {
    bgIsBridging = true;
    _hasVibratedDataStop = false;
    _hasVibratedDisconnect = false;
    _disconnectTime = null;
    bgServerIp = event?['serverIp'];
    bgServerPort = event?['serverPort'] ?? 8080;
    bgSessionId = event?['sessionId'];
    String? deviceId = event?['deviceId']; // null means simulation
    String roleStr =
        event?['officerInfo']?['role']?.toString().toLowerCase() ?? 'user';
    String verifiedId =
        event?['officerInfo']?['verified_login_id']?.toString() ?? "";

    debugPrint(
        "[BG-SERVICE] StartBridging Event Received. Role: $roleStr, ID: $verifiedId, Device: $deviceId");

    bgSampleBuffer.clear();
    _lastDataReceivedAt = DateTime.now();
    bgDataTimer?.cancel();
    bgSendTimer?.cancel();
    bgBleSub?.cancel();
    bgDevice?.disconnect();
    bgDevice = null;

    startHeartbeat(10); // Performance mode
    if (bgServerIp != null) {
      _connectSocket(bgServerIp!, bgServerPort, service);
    }

    service.on('sendEvent').listen((event) {
      if (bgRawSocket != null && event != null) {
        bgRawSocket!.sink.add(jsonEncode({
          "event": event['name'],
          "session_id": bgSessionId,
          "officer_name": event['officerInfo']?['name'] ?? "Unknown",
          "dept_id": event['officerInfo']?['dept_id'] ?? "Unknown",
          "mac_address": event['deviceId'] ?? "N/A",
          "device_name": event['deviceName'] ?? event['device_name'] ?? "Unknown",
          "verified_login_id":
              event['officerInfo']?['verified_login_id'] ?? "N/A",
          "timestamp": DateFormat('yyyy-MM-dd HH:mm:ss').format(DateTime.now()),
          "auth_token": event['officerInfo']?['auth_token'] ?? "",
        }));
      }
    });

    int genInterval = event?['genInterval'] ?? event?['interval'] ?? 1;
    int sendInterval = event?['sendInterval'] ?? event?['interval'] ?? 30;
    int abnormalCount = event?['abnormalCount'] ?? 0;
    int abnormalTime = event?['abnormalTime'] ?? 3;

    int simIntervalSec = genInterval;
    if (simIntervalSec < 1) simIntervalSec = 1;

    // Simulation Mode strictly allowed for Admin or Debug ID 1111 or RA-0001 or EC-0001 or KP-001
    if (deviceId == null && (roleStr == 'admin' || verifiedId == "1111" || verifiedId == "RA-0001" || verifiedId == "EC-0001" || verifiedId.toUpperCase() == "KP-001")) {
      debugPrint("[BG-SERVICE] Starting Admin Simulation Loop... (Abnormal Injector: $abnormalCount times in $abnormalTime min)");
      // High-Fidelity Background Simulation Loop
      int bgSimCount = 0;
      int nextHrCrisis = 10;
      int nextSpo2Crisis = 25;
      int nextTempCrisis = 40;
      int hrCrisisRem = 0;
      int spo2CrisisRem = 0;
      int tempCrisisRem = 0;

      int windowSec = abnormalTime * 60;
      int ticksPerWindow = (windowSec / simIntervalSec).round();
      if (ticksPerWindow < 1) ticksPerWindow = 1;

      List<int> abnormalStartTicks = [];

      void generateAbnormalTicks(int currentBaseTick) {
        abnormalStartTicks.clear();
        if (abnormalCount <= 0) return;
        
        int count = abnormalCount;
        int ticksPerSlot = (ticksPerWindow / count).floor();
        if (ticksPerSlot < 2) ticksPerSlot = 2; // Keep slot size reasonable

        final rand = Random();
        for (int i = 0; i < count; i++) {
          int slotStart = i * ticksPerSlot;
          int slotEnd = (i + 1) * ticksPerSlot;
          // An abnormal event lasts for 10 seconds (10 / simIntervalSec ticks)
          int durationTicks = (10 / simIntervalSec).round();
          if (durationTicks < 2) durationTicks = 2;
          
          if (slotEnd - slotStart > durationTicks) {
            int offset = rand.nextInt(slotEnd - slotStart - durationTicks);
            abnormalStartTicks.add(currentBaseTick + slotStart + offset);
          } else {
            abnormalStartTicks.add(currentBaseTick + slotStart);
          }
        }
        debugPrint("[BG-SERVICE] Generated Abnormal Start Ticks for window starting at $currentBaseTick: $abnormalStartTicks");
      }

      // Generate the first window's ticks starting at tick 0
      generateAbnormalTicks(0);

      bgDataTimer = Timer.periodic(Duration(seconds: simIntervalSec), (timer) {
        if (!bgIsBridging) {
          timer.cancel();
          return;
        }
        bgSimCount++;

        // If we reached the end of the current window, generate for the next window
        int tickInWindow = bgSimCount % ticksPerWindow;
        if (tickInWindow == 0) {
          generateAbnormalTicks(bgSimCount);
        }

        // Check if current tick is inside an abnormal event duration
        bool isAbnormalTick = false;
        int durationTicks = (10 / simIntervalSec).round();
        if (durationTicks < 2) durationTicks = 2;

        for (int startTick in abnormalStartTicks) {
          if (bgSimCount >= startTick && bgSimCount < startTick + durationTicks) {
            isAbnormalTick = true;
            break;
          }
        }

        double hr = 72 + Random().nextDouble() * 8;
        double spo2 = 97 + Random().nextDouble() * 2;
        double temp = 36.6 + (Random().nextDouble() - 0.5) * 0.4;
        double batt =
            (100.0 - (bgSimCount % 20)).toDouble(); // Background sim battery

        if (abnormalCount > 0) {
          if (isAbnormalTick) {
            // Force abnormal values
            hr = Random().nextBool()
                ? (135.0 + Random().nextDouble() * 25.0)
                : (40.0 + Random().nextDouble() * 10.0);
            spo2 = 82.0 + Random().nextDouble() * 8.0;
            temp = Random().nextBool()
                ? (39.2 + Random().nextDouble() * 2.0)
                : (34.0 + Random().nextDouble() * 1.5);
            debugPrint("[BG-SERVICE] Injecting abnormal vital signal! HR: ${hr.toStringAsFixed(1)}, SpO2: ${spo2.toStringAsFixed(1)}, Temp: ${temp.toStringAsFixed(1)}");
          }
        } else {
          // HR Crisis
          if (bgSimCount >= nextHrCrisis) {
            hrCrisisRem = 3 + Random().nextInt(5);
            nextHrCrisis = bgSimCount + 20 + Random().nextInt(20);
          }
          if (hrCrisisRem > 0) {
            hr = Random().nextBool()
                ? (135 + Random().nextDouble() * 25)
                : (40 + Random().nextDouble() * 10);
            hrCrisisRem--;
          }

          // SpO2 Crisis
          if (bgSimCount >= nextSpo2Crisis) {
            spo2CrisisRem = 4 + Random().nextInt(6);
            nextSpo2Crisis = bgSimCount + 30 + Random().nextInt(30);
          }
          if (spo2CrisisRem > 0) {
            spo2 = 82 + Random().nextDouble() * 8;
            spo2CrisisRem--;
          }

          // Temp Crisis
          if (bgSimCount >= nextTempCrisis) {
            tempCrisisRem = 10 + Random().nextInt(10);
            nextTempCrisis = bgSimCount + 50 + Random().nextInt(50);
          }
          if (tempCrisisRem > 0) {
            temp = Random().nextBool()
                ? (39.2 + Random().nextDouble() * 2)
                : (34.0 + Random().nextDouble() * 1.5);
            tempCrisisRem--;
          }
        }

        // Updated to high-fidelity Label-based format for 9-axis IMU + Battery
        String sample =
            "IR=120000,Red=105000,HR=${hr.toStringAsFixed(1)},SpO2=${spo2.toStringAsFixed(1)},Temp=${temp.toStringAsFixed(1)},BatPct=${batt.toInt()},BatV=4.20,accX=0.00,accY=0.00,accZ=9.81,gyroX=0.01,gyroY=0.01,gyroZ=0.01,magX=45.0,magY=10.0,magZ=-20.0";
        bgSampleBuffer.add(sample);

        // HEARTBEAT LOG
        debugPrint(
            "[BG-BRIDGE] Simulation Pulse -> Buffer: ${bgSampleBuffer.length}");

        service.invoke('vitalsUpdate', {
          'hr': hr,
          'spo2': spo2,
          'temp': temp,
          'battery': batt,
          'sample': sample,
          'count': bgSampleBuffer.length,
          'ir': 120000.0,
          'red': 105000.0,
          'status': 'Simulating Active...',
          'ai_condition': 'Healthy (Sim)',
          'batV': 4.20,
          'batAdc': 4095,
          'ax': 0.0,
          'ay': 0.0,
          'az': 9.81,
          'gx': 0.01,
          'gy': 0.01,
          'gz': 0.01,
          'mx': 45.0,
          'my': 10.0,
          'mz': -20.0,
          'ir': 120000.0,
          'red': 105000.0,
        });
      });
    } else if (deviceId != null) {
      // REAL BLE BACKGROUND CONNECTION
      debugPrint("[BG-BRIDGE] Initializing Background BLE for $deviceId");
      bgDevice = BluetoothDevice.fromId(deviceId);

      bool _isConnecting = false;

      void maintainBle() async {
        if (!bgIsBridging || bgDevice == null || _isConnecting) return;
        _isConnecting = true;

        // 1. Setup Connection State Watchdog
        bgStateSub?.cancel();
        bgStateSub = bgDevice!.connectionState.listen((state) async {
          debugPrint("[BG-BRIDGE] Device State: $state");
          if (state == BluetoothConnectionState.disconnected && bgIsBridging) {
            _disconnectTime ??= DateTime.now();
            final elapsedDuration = DateTime.now().difference(_disconnectTime!);

            // 15-minute persistent reconnect window (Strong logic)
            if (elapsedDuration.inMinutes >= 15) {
              debugPrint("[BG-BRIDGE] 15 min threshold reached. Retrying every 30 seconds to save power.");
              service.invoke('updateNotification', {
                'title': 'Sensor Offline (Eco mode) ⚠️',
                'content': 'Retrying connection every 30s...'
              });
              service.invoke('vitalsUpdate', {
                'status': 'Eco Reconnecting...',
                'ai_condition': 'Connection Lost.'
              });
              if (!_isConnecting) {
                Future.delayed(const Duration(seconds: 30), maintainBle);
              }
              return;
            }

            // Vibrate for 4 seconds on disconnect
            if (!_hasVibratedDisconnect) {
              _hasVibratedDisconnect = true;
              prefs.reload().then((_) {
                bool enableVib = prefs.getBool('enable_vibration') ?? true;
                if (enableVib) {
                  Vibration.hasVibrator().then((has) {
                    if (has == true) {
                      Vibration.vibrate(duration: 4000);
                    }
                  });
                }
              });
            }

            debugPrint("[BG-BRIDGE] Link Lost. Strong Retrying in 2s...");
            service.invoke('updateNotification', {
              'title': 'Device Lost Connection ⚠️',
              'content': 'Hardware disconnected. Retrying aggressively...'
            });
            
            service.invoke('vitalsUpdate', {
              'status': 'Reconnecting...',
              'ai_condition': 'Connection Lost.'
            });

            if (!_isConnecting) {
              Future.delayed(const Duration(seconds: 2), maintainBle);
            }
          } else if (state == BluetoothConnectionState.connected) {
            _disconnectTime = null;
            _hasVibratedDisconnect = false;
            _hasVibratedDataStop = false;
          }
        });

        try {
          debugPrint(
              "[BG-BRIDGE] Disconnecting stale connection first to avoid lock-ups...");
          await bgDevice!.disconnect().catchError((e) {});
          await Future.delayed(const Duration(milliseconds: 500));

          debugPrint(
              "[BG-BRIDGE] Attempting Immediate Connect to ${bgDevice!.remoteId}");
          // autoConnect: false is required for predictable sequential service discovery
          await bgDevice!
              .connect(
                timeout: const Duration(seconds: 15),
              )
              .catchError(
                  (e) => debugPrint("[BG-BRIDGE] Connect Error Catch: $e"));

          // Wait until connection is actually established before discovering
          await bgDevice!.connectionState
              .firstWhere((s) => s == BluetoothConnectionState.connected)
              .timeout(const Duration(seconds: 30),
                  onTimeout: () => BluetoothConnectionState.disconnected);

          if (await bgDevice!.connectionState.first !=
              BluetoothConnectionState.connected) {
            throw Exception("Connection Timeout");
          }

          // 2. Discover Services with retry logic
          debugPrint("[BG-BRIDGE] Discovering Services...");
          await bgDevice!.discoverServices();
          await Future.delayed(const Duration(milliseconds: 500));
          final services = await bgDevice!.servicesList;

          for (var s in services) {
            for (var c in s.characteristics) {
              // Target UUID for Police Data Hub (Health Data)
              if (c.uuid
                  .toString()
                  .toLowerCase()
                  .contains("beb5483e-36e1-4688-b7f5-ea07361b26a8")) {
                debugPrint(
                    "[BG-BRIDGE] Found Target Characteristic. Enabling Notify...");
                await c.setNotifyValue(true);

                // Initial handshake status
                service.invoke('vitalsUpdate', {
                  'status': 'Linked',
                  'ai_condition': 'Link Established.',
                });

                bgBleSub?.cancel();
                bgBleSub = c.lastValueStream.listen((data) {
                  if (data.isNotEmpty) {
                    String raw = String.fromCharCodes(data);
                    final rawSubPackets = raw.split(RegExp(r'[;\r\n]+'));
                    for (var sub in rawSubPackets) {
                      if (sub.trim().isEmpty) continue;
                      bgSampleBuffer.add(sub);

                      // Unified Robust Parser
                      final result = BridgeManager.unifiedParse(sub);
                      if (result['parsed']) {
                        final dynamicMap = result['dynamic_fields'] as Map<String, dynamic>? ?? {};
                        Map<String, dynamic> update = {
                          'sample': sub,
                          'count': bgSampleBuffer.length,
                          'status': 'Connected',
                        };
                        
                        if (dynamicMap.containsKey("ai_condition")) {
                          update['ai_condition'] = dynamicMap["ai_condition"];
                        }

                        // Only update fields with actual data (>0) to avoid zero-out flickers
                        // during partial labeled packet reception.
                        if (result['hr'] != null && result['hr'] > 0)
                          update['hr'] = result['hr'];
                        if (result['spo2'] != null && result['spo2'] > 0)
                          update['spo2'] = result['spo2'];
                        if (result['temp'] != null && result['temp'] > 0)
                          update['temp'] = result['temp'];
                        if (result['batt'] != null && result['batt'] > 0)
                          update['battery'] = result['batt'];
                        if (result['batV'] != null)
                          update['batV'] = result['batV'];
                        if (result['batAdc'] != null)
                          update['batAdc'] = result['batAdc'];
                        if (result['ax'] != null) update['ax'] = result['ax'];
                        if (result['ay'] != null) update['ay'] = result['ay'];
                        if (result['az'] != null) update['az'] = result['az'];
                        if (result['gx'] != null) update['gx'] = result['gx'];
                        if (result['gy'] != null) update['gy'] = result['gy'];
                        if (result['gz'] != null) update['gz'] = result['gz'];
                        if (result['mx'] != null) update['mx'] = result['mx'];
                        if (result['my'] != null) update['my'] = result['my'];
                        if (result['mz'] != null) update['mz'] = result['mz'];
                        if (result['ir'] != null) update['ir'] = result['ir'];
                        if (result['red'] != null)
                          update['red'] = result['red'];

                        service.invoke('vitalsUpdate', update);
                        _lastDataReceivedAt = DateTime.now(); // Track live data flow
                      }
                    }
                  }
                });
              }
            }
          }
        } catch (e) {
          debugPrint("[BG-BRIDGE] BLE Fatal Error: $e");
          if (bgIsBridging) {
            _disconnectTime ??= DateTime.now();
            final elapsedDuration = DateTime.now().difference(_disconnectTime!);

            // Force immediate 4-second vibration exactly once on connection error / timeout
            if (!_hasVibratedDisconnect) {
              _hasVibratedDisconnect = true;
              prefs.reload().then((_) {
                bool enableVib = prefs.getBool('enable_vibration') ?? true;
                if (enableVib) {
                  Vibration.hasVibrator().then((has) {
                    if (has == true) {
                      Vibration.vibrate(duration: 4000);
                    }
                  });
                }
              });
            }

            service.invoke(
                'vitalsUpdate', {
                  'status': 'Device Lost Connection',
                  'ai_condition': 'Connection Lost.'
                });

            if (elapsedDuration.inMinutes < 15) {
              Future.delayed(const Duration(seconds: 5), maintainBle);
            } else {
              debugPrint("[BG-BRIDGE] 15 min connection loop timeout. Retrying every 30 seconds to save power.");
              service.invoke('vitalsUpdate', {'status': 'Eco Reconnecting...'});
              Future.delayed(const Duration(seconds: 30), maintainBle);
            }
          }
        } finally {
          _isConnecting = false;
        }
      }

      maintainBle();
    }

    // DYNAMIC TRANSMISSION TIMER based on user request
    int sendIntervalMs = sendInterval * 1000;
    if (sendIntervalMs < 1000) sendIntervalMs = 1000;

    bgSendTimer =
        Timer.periodic(Duration(milliseconds: sendIntervalMs), (timer) {
      if (!bgIsBridging || bgSampleBuffer.isEmpty) return;

      List<String> batch = List.from(bgSampleBuffer);
      bgSampleBuffer.clear();

      // Notify UI that buffer is cleared/dispatched
      service.invoke('vitalsUpdate', {'count': 0});

      // Perform HTTP send from background
      // Build Packet (Timestamped NOW)
      if (bgServerIp != null) {
        _buildBackgroundPacket(
                batch, bgSessionId!, event?['officerInfo'], deviceId)
            .then((packet) async {
          
          // 1. Check for existing backlog to maintain FIFO order
          final pendingCount = await _countOfflinePackets();
          
          if (pendingCount > 0) {
            // Already in backlog mode. Append current data to end and try to flush.
            debugPrint("[BG-BRIDGE] Backlog detected ($pendingCount). Queuing current packet.");
            await _appendToOfflineFile(packet);
            processQueue();
          } else {
            // 2. No backlog. Attempt live send.
            bool success = await _sendPacket(
                service, packet, bgServerIp!, bgServerPort,
                socket: bgRawSocket);
            
            if (!success) {
              debugPrint("[BG-BRIDGE] Live send failed. Starting backlog queue.");
              await _appendToOfflineFile(packet);
              processQueue();
            } else {
              debugPrint("[BG-BRIDGE] Live send success ✅");
            }
          }
        });
      } else {
        debugPrint("[BG-BRIDGE] Buffering Skipped: No Server Context");
      }
    });

    // Handle initial queue flush if we just started and have data
    _countOfflinePackets().then((pendingCount) {
      if (pendingCount > 0) processQueue();
    });
  });

  service.on('stopBridging').listen((event) {
    bgIsBridging = false;
    _disconnectTime = null;
    bgDataTimer?.cancel();
    bgSendTimer?.cancel();
    bgBleSub?.cancel();
    bgStateSub?.cancel(); // Cancel Watchdog
    bgDevice?.disconnect();
    bgDevice = null;
    bgRawSocket?.sink.close();
    bgRawSocket = null;
    startHeartbeat(60); // Eco mode
  });

  service.on('clearOfflineQueue').listen((event) async {
    debugPrint("[BG-BRIDGE] CLEAR OFFLINE QUEUE TRIGGERED");
    try {
      final files = await _getOfflineFiles();
      for (var file in files) {
        if (await file.exists()) {
          await file.delete();
        }
      }
    } catch (e) {
      debugPrint("[BG-BRIDGE] Error clearing offline queue: $e");
    }
    service.invoke('queueStatus', {'length': 0});
  });

  service.on('logout').listen((event) async {
    debugPrint("[BG-BRIDGE] SECURE LOGOUT TRIGGERED");
    bgIsBridging = false;
    _disconnectTime = null;
    bgDataTimer?.cancel();
    bgSendTimer?.cancel();
    bgBleSub?.cancel();
    bgStateSub?.cancel(); // Cancel Watchdog
    bgDevice?.disconnect();
    bgDevice = null;
    bgRawSocket?.sink.close();
    bgRawSocket = null;

    // Clear Offline Queue
    try {
      final files = await _getOfflineFiles();
      for (var file in files) {
        if (await file.exists()) {
          await file.delete();
        }
      }
    } catch (e) {
      debugPrint("[BG-BRIDGE] Error clearing offline queue on logout: $e");
    }

    // Clear Notification
    if (service is AndroidServiceInstance) {
      service.setForegroundNotificationInfo(
          title: "Spandan", content: "Logged Out | Device Secure 🔒");
    }
  });

  // Listener for live data from UI (if UI is alive, it feeds the background buffer)
  service.on('feedData').listen((event) {
    if (bgIsBridging && event != null) {
      bgSampleBuffer.add(event['sample']);
      // Sync count back to UI
      service.invoke('vitalsUpdate', {'count': bgSampleBuffer.length});
    }
  });

  service.on('updateNotification').listen((event) {
    if (service is AndroidServiceInstance) {
      service.setForegroundNotificationInfo(
        title: event?['title'] ?? "Spandan Bridge",
        content: event?['content'] ?? "Active",
      );
    }
  });

  // Final initial check for background sync
  _countOfflinePackets().then((pendingCount) {
    if (pendingCount > 0) processQueue();
  });

  return true;
}

// Helper for Background HTTP Send

// --- BACKGROUND QUEUE & SENDING LOGIC ---

Future<Map<String, dynamic>> _buildBackgroundPacket(
    List<String> samples, String sid, Map? info, String? deviceId) async {
  double lat = 0.0, lng = 0.0, alt = 0.0;
  try {
    // Use High Accuracy for precise GNSS Altitude
    Position? pos = await Geolocator.getCurrentPosition(
            desiredAccuracy: LocationAccuracy.high)
        .timeout(const Duration(seconds: 5),
            onTimeout: () => Geolocator.getLastKnownPosition().then((v) => v!));

    lat = pos.latitude;
    lng = pos.longitude;
    alt = 48.0 +
        pos.altitude; // Surat base (13m) + Geoid correction (~35m) + GNSS height
  } catch (e) {}

  // Load user-specific data from SharedPreferences for background processing
  final prefs = await SharedPreferences.getInstance();
  final String? appOwnUrl = prefs.getString('app_own_url');
  final dynamic rawId = info?['user_id'] ?? prefs.getString('user_id');

  // Parse into a clean integer for the JWT payload as required by the backend
  int userIdInt;
  if (rawId == null ||
      rawId == "N/A" ||
      rawId.toString().contains("loggedInUser")) {
    userIdInt = 1; // Default to 1 (Admin/Bypass)
  } else {
    userIdInt = int.tryParse(rawId.toString()) ?? 1;
  }

  // Generate JWT with an integer user_id
  String authToken = "N/A";
  try {
    final jwt = JWT({
      'user_id': userIdInt,
      'iat': DateTime.now().millisecondsSinceEpoch ~/ 1000,
      'exp': DateTime.now()
              .add(const Duration(hours: 24))
              .millisecondsSinceEpoch ~/
          1000,
      'issuer': 'SNP_POLICE_APP'
    });
    authToken = jwt.sign(SecretKey(AppConfig.JWT_SECRET));
  } catch (e) {
    debugPrint("[BG-BRIDGE] JWT Error: $e");
    authToken = "POLICE_SECRET_789"; // Fallback secret
  }

  final String userIdStr = userIdInt.toString();

  return {
    "session_id": sid,
    "officer_name": info?['name'] ?? "Unknown",
    "officer_id": info?['verified_login_id'] ?? "N/A", // REQUIRED BY SERVER
    "user_id": userIdStr,
    "phone": info?['phone'] ?? "N/A",
    "address": info?['address'] ?? "N/A",
    "verified_login_id": info?['verified_login_id'] ?? "N/A",
    "mac_address": deviceId ?? "SIMULATED",
    "device_name": info?['device_name'] ?? "Unknown",
    "service_uuid":
        info?['service_uuid'] ?? "4fafc201-1fb5-459e-8fcc-c5c9c331914b",
    "char_uuid": info?['char_uuid'] ?? "beb5483e-36e1-4688-b7f5-ea07361b26a8",
    "timestamp": DateFormat('yyyy-MM-dd HH:mm:ss').format(DateTime.now()),
    "location": {"lat": lat, "lng": lng, "alt": alt},
    "ble_samples": samples,
    "ir": samples.isNotEmpty ? (BridgeManager.unifiedParse(samples.last)['ir'] ?? 0.0) : 0.0,
    "red": samples.isNotEmpty ? (BridgeManager.unifiedParse(samples.last)['red'] ?? 0.0) : 0.0,
    "auth_token": authToken,
    "background_mode": true,
    "app_origin_url": appOwnUrl ?? "N/A"
  };
}

Future<bool> _sendPacket(
  ServiceInstance service,
  Map<String, dynamic> packet,
  String ip,
  int port, {
  IOWebSocketChannel? socket,
}) async {
  if (ip.trim().isEmpty) return false;

  var httpSuccess = false;
  var wsSuccess = false;

  // 1) WS path (best-effort)
  if (socket != null) {
    try {
      socket.sink.add(jsonEncode(packet));
      wsSuccess = true;
    } catch (e) {
      debugPrint('[BG-BRIDGE] RAW WS Send Error: $e');
    }
  }

  // 2) HTTP path
  try {
    final prefs = await SharedPreferences.getInstance();
    final role = prefs.getString('user_role') ?? 'user';

    final uri = _buildIngestUri(ip.trim(), port);
    debugPrint('[BG-SYNC] MULTI-SEND: Ingesting to all active endpoints...');
    debugPrint('[BG-SYNC] MULTI-SEND: PAYLOAD -> ${jsonEncode(packet)}');

    // Directly send to the configured primary server
    final primaryFuture = http
        .post(uri,
            body: jsonEncode(packet),
            headers: {...AppConfig.headers, 'Content-Type': 'application/json'})
        .timeout(const Duration(seconds: 10))
        .catchError((e) {
          debugPrint('[BG-SYNC] HTTP Exception: $e');
          return http.Response('Error: $e', 504);
        });
    debugPrint('[BG-SYNC] PRIMARY Sync Dispatched -> $uri');

    // Secondary (Local Bridge) Parallel Send
    Future<http.Response> secondaryFuture;
    try {
      final secondaryUri = Uri.parse(AppConfig.SECONDARY_INGEST_URL);
      final secondaryPacket = _buildSecondarySchemaPacket(packet);
      secondaryFuture = http
          .post(secondaryUri,
              body: jsonEncode(secondaryPacket), headers: AppConfig.headers)
          .timeout(const Duration(seconds: 10))
          .catchError((e) {
        debugPrint('[BG-SYNC] SECONDARY SYNC Exception: $e');
        return http.Response('Error: $e', 500);
      });
      debugPrint('[BG-SYNC] SECONDARY Sync Dispatched -> $secondaryUri');
    } catch (e) {
      secondaryFuture = Future.value(http.Response('Error: $e', 500));
    }

    // Spandan.app Parallel Send
    Future<http.Response> spandanFuture;
    try {
      final spandanUri = Uri.parse(AppConfig.SPANDAN_INGEST_URL);
      if (uri.host == spandanUri.host) {
        spandanFuture = Future.value(http.Response('Already sent via primary', 200));
        debugPrint('[BG-SYNC] SPANDAN Sync skipped (already primary)');
      } else {
        spandanFuture = http
            .post(spandanUri,
                body: jsonEncode(packet),
                headers: {...AppConfig.headers, 'Content-Type': 'application/json'})
            .timeout(const Duration(seconds: 10))
            .catchError((e) {
          debugPrint('[BG-SYNC] SPANDAN SYNC Exception: $e');
          return http.Response('Error: $e', 500);
        });
        debugPrint('[BG-SYNC] SPANDAN Sync Dispatched -> $spandanUri');
      }
    } catch (e) {
      spandanFuture = Future.value(http.Response('Error: $e', 500));
    }

    // Await all in parallel
    final results = await Future.wait([primaryFuture, secondaryFuture, spandanFuture]);
    final response = results[0];
    final secondaryResponse = results[1];
    final spandanResponse = results[2];

    final primarySuccess = (response.statusCode >= 200 && response.statusCode < 300);
    final secondarySuccess = (secondaryResponse.statusCode >= 200 && secondaryResponse.statusCode < 300);
    final spandanSuccess = (spandanResponse.statusCode >= 200 && spandanResponse.statusCode < 300);

    httpSuccess = (primarySuccess || secondarySuccess || spandanSuccess);

    // Notify UI of Server Status immediately based on latest HTTP attempt
    service.invoke('serverStatus', {'online': httpSuccess});

    if (httpSuccess) {
      try {
        if (response.body.isNotEmpty) {
          final dynamic decoded = jsonDecode(response.body);
          if (decoded is Map<String, dynamic>) {
            final cond =
                (decoded['app_message'] ?? decoded['ai_state'])?.toString();
            if (cond != null && cond.isNotEmpty) {
              service.invoke('vitalsUpdate', {'ai_condition': cond});
            }
          }
        }
      } catch (e) {
        debugPrint('[BG-SYNC] Response parse error: $e');
      }

      final samples = packet['ble_samples'];
      final count = samples is List ? samples.length : 0;

      service.invoke('updateNotification', {
        'title': 'Spandan Active',
        'content':
            'Sync: ${httpSuccess ? "HTTP" : ""}${wsSuccess ? " + WS" : ""} | $count samples',
      });
      service.invoke('batchSent', packet);
    } else {
      debugPrint('[BG-BRIDGE] Send HTTP Failed: ${response.statusCode}');
    }
  } catch (e) {
    debugPrint('[BG-BRIDGE] HTTP Send Error: $e');
  }

  // Bridged if either transport worked
  return httpSuccess || wsSuccess;
}

Map<String, dynamic> _buildSecondarySchemaPacket(Map<String, dynamic> p) {
  Map<String, dynamic> vitals = {};
  if (p['ble_samples'] is List && (p['ble_samples'] as List).isNotEmpty) {
    vitals =
        BridgeManager.unifiedParse((p['ble_samples'] as List).last.toString());
  }

  final tsStr = p['timestamp']?.toString() ?? "";
  final isoTs = DateTime.tryParse(tsStr)?.toIso8601String() ??
      DateTime.now().toIso8601String();

  return {
    "user_id": int.tryParse(p['user_id']?.toString() ?? "") ?? 0,
    "auth_token": p['auth_token'] ?? "",
    "mac_address": p['mac_address'] ?? "SIMULATED",
    "device_name": p['device_name'] ?? "Unknown",
    "pulse": (vitals['hr'] as num?)?.toDouble() ?? 0.0,
    "spo2": (vitals['spo2'] as num?)?.toDouble() ?? 0.0,
    "temperature": (vitals['temp'] as num?)?.toDouble() ?? 0.0,
    "battery": (vitals['batt'] as num?)?.toInt() ?? 0,
    "location": p['location'] ?? {"lat": 0.0, "lng": 0.0, "alt": 0.0},
    "timestamp": isoTs,
    "ai_state": "INGESTING",
    "app_message": "Synced from Mobile Bridge",
  };
}

Uri _buildIngestUri(String ip, int port) {
  // Check if it's a dashboard URL (User request)
  if (ip.contains('dashboard')) {
    // If it's a full URL provided by user, use it as is but ensure scheme
    if (!ip.startsWith('http')) {
      return Uri.parse('https://$ip');
    }
    return Uri.parse(ip);
  }

  // Use Hardcoded Ingest URL for Cloudflare specifically if provided
  if (ip.contains('cloudflare')) {
    return Uri.parse(AppConfig.INGEST_URL);
  }

  // If full URL is provided (http/https), ensure /health/ingest path.
  if (ip.startsWith('http://') || ip.startsWith('https://')) {
    final base = Uri.parse(ip);
    final hasPath = base.path.isNotEmpty && base.path != '/';
    return hasPath
        ? base
        : base.replace(path: '/api/health/ingest', queryParameters: null);
  }

  // Tunnels/domains => force https
  if (ip.contains('ngrok') ||
      ip.contains('loca.lt') ||
      ip.endsWith('.lt') ||
      ip.contains('cloudflare')) {
    final host = ip
        .replaceFirst(RegExp(r'^https?://'), '')
        .replaceAll(':8080', '')
        .replaceAll(':443', '')
        .split('/')[0];
    return Uri(
        scheme: 'https', host: host, path: '/api/health/ingest'); // Added /api
  }

  // LAN/local IP => http + port
  return Uri(
      scheme: 'http',
      host: ip,
      port: port,
      path: '/api/health/ingest'); // Added /api
}

@pragma('vm:entry-point')
bool onIosBackground(ServiceInstance service) {
  WidgetsFlutterBinding.ensureInitialized();
  return true;
}

final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

class MyApp extends StatelessWidget {
  final bool isLoggedIn;
  final bool profileCompleted;
  const MyApp({super.key, required this.isLoggedIn, required this.profileCompleted});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<String>(
      valueListenable: AppLocalizations.currentLanguage,
      builder: (context, lang, child) {
        return MaterialApp(
          navigatorKey: navigatorKey,
          title: AppLocalizations.getString('app_title'),
          debugShowCheckedModeBanner: false,
          theme: ThemeData(
            primarySwatch: Colors.indigo,
            useMaterial3: true,
          ),
          initialRoute: isLoggedIn ? (profileCompleted ? '/home' : '/setup') : '/login',
          routes: {
            '/login': (context) => const LoginScreen(),
            '/setup': (context) => const ProfileSetupScreen(),
            '/home': (context) => const ScanScreen(),
          },
        );
      },
    );
  }
}

// ----------------------------------------------------------------------
// PERSISTENT BRIDGE MANAGER (Singleton)
// ----------------------------------------------------------------------
class BridgeManager extends ChangeNotifier {
  String aiCondition = 'Normal Stress';
  static final BridgeManager _instance = BridgeManager._internal();
  factory BridgeManager() => _instance;
  BridgeManager._internal() {
    // Listen for background vitals to keep UI updated (especially for simulation)
    FlutterBackgroundService().on('vitalsUpdate').listen((event) {
      if (event != null) {
        // ALWAYS update vitals if ANY field is present (handles partial packets)
        updateLiveVitals(
          hr: (event['hr'] as num?)?.toDouble(),
          spo2: (event['spo2'] as num?)?.toDouble(),
          temp: (event['temp'] as num?)?.toDouble(),
          batt: (event['battery'] as num?)?.toDouble(),
          batV: (event['batV'] as num?)?.toDouble(),
          batAdc: (event['batAdc'] as num?)?.toDouble(),
          ax: (event['ax'] as num?)?.toDouble(),
          ay: (event['ay'] as num?)?.toDouble(),
          az: (event['az'] as num?)?.toDouble(),
          gx: (event['gx'] as num?)?.toDouble(),
          gy: (event['gy'] as num?)?.toDouble(),
          gz: (event['gz'] as num?)?.toDouble(),
          mx: (event['mx'] as num?)?.toDouble(),
          my: (event['my'] as num?)?.toDouble(),
          mz: (event['mz'] as num?)?.toDouble(),
          ir: (event['ir'] as num?)?.toDouble(),
          red: (event['red'] as num?)?.toDouble(),
        );
        if (event['ai_condition'] != null) {
          aiCondition = event['ai_condition'];
          notifyListeners();
        }
        if (event['status'] != null) {
          connectionStatus = event['status'];
          final lowerStatus = connectionStatus.toLowerCase();
          if (lowerStatus.contains("connected") ||
              lowerStatus.contains("simulating") ||
              lowerStatus.contains("linked")) {
            isBridging = true;
          } else if (lowerStatus.contains("stopped") ||
              lowerStatus.contains("timeout") ||
              lowerStatus.contains("removed") ||
              lowerStatus.contains("offline")) {
            isBridging = false;
          }
          notifyListeners();
        }
        if (event['count'] != null) {
          packetCount = event['count'];
          notifyListeners();
        }
      }
    });

    // Listen for successful background dispatches to update UI history
    FlutterBackgroundService().on('batchSent').listen((event) {
      if (event != null) {
        lastSyncTime = event['timestamp'] ?? "";
        sendHistory.insert(0, Map<String, dynamic>.from(event));
        if (sendHistory.length > 20) sendHistory.removeLast();
        _saveHistoryLocally();
        notifyListeners();
      }
    });

    // Listen for queue status from background
    FlutterBackgroundService().on('queueStatus').listen((event) {
      if (event != null && event['length'] != null) {
        offlinePacketCount = event['length'];
        notifyListeners();
      }
    });

    // Listen for server online/offline status from background
    FlutterBackgroundService().on('serverStatus').listen((event) {
      if (event != null && event['online'] != null) {
        isServerOnline = event['online'];
        notifyListeners();
      }
    });

    // NEW: Always start by loading locally saved session data for persistence
    loadLocalHistory();
  }

  bool isBridging = false;
  String connectionStatus = "Stopped";
  bool isServerOnline = false;
  bool isRefreshing = false;
  BluetoothDevice? activeDevice;
  String? sessionId;
  String lastSyncTime = "";
  int sendingInterval = 30;
  int simGenInterval = 1;
  String serverIp = AppConfig.DEFAULT_SERVER_URL;
  int serverPort = 8080;
  String tempUnit = "C"; // 'C' or 'F'
  String selectedTimeWindow = "10m"; // '10m', '30m', '1h', '24h'
  String? historicalDateLabel; // New: To show e.g. "Logs for 2024-03-18"

  // Officer Info (Actual data from Login)
  String officerName = "N/A";
  String deptID = "N/A";
  String userId = "N/A"; // NEW: Track unique ID for JWT and Packets
  String phoneNumber = "N/A";
  String officerAddress = "N/A";
  String verifiedLoginID = "N/A";
  String userRole = "user"; // To track admin vs user

  // E2EE Configuration (Shared with Dashboard)
  final _encryptionKey = enc.Key.fromUtf8('POLICE_DATA_HUB_SECURE_KEY_12345');
  final _encryptionIv = enc.IV.fromUtf8('PDH_SECURE_IV_12'); // 16 bytes IV
  // Data State
  double currentHr = 0.0,
      currentSpo2 = 0.0,
      currentTemp = 0.0,
      currentBattery = 0.0;
  double currentBatV = 0.0, currentBatAdc = 0.0;
  double currentAccX = 0.0, currentAccY = 0.0, currentAccZ = 0.0;
  double currentGyroX = 0.0, currentGyroY = 0.0, currentGyroZ = 0.0;
  double currentMagX = 0.0, currentMagY = 0.0, currentMagZ = 0.0;
  double currentIr = 0.0, currentRed = 0.0;
  double? startBattery;
  String healthStatus = "Healthy";
  Color healthColor = Colors.green;
  Color get batteryColor => currentBattery < 20 ? Colors.red : Colors.green;
  final List<double> hrHistory = [];
  final List<double> spo2History = [];
  final List<double> tempHistory = [];
  final List<double> battHistory = [];
  final List<DateTime> timeHistory = [];
  final List<String> sampleBuffer = [];
  final List<Map<String, dynamic>> sendHistory = [];

  // Getters for filtered history based on selectedTimeWindow
  Map<String, List> get filteredHistory {
    if (timeHistory.isEmpty)
      return {'hr': [], 'spo2': [], 'temp': [], 'batt': [], 'times': []};

    // REFERENCE POINT: If bridging, use current time. If static (not bridging), use the end of the history.
    DateTime refTime = (isBridging &&
            timeHistory.last
                .isAfter(DateTime.now().subtract(const Duration(minutes: 5))))
        ? DateTime.now()
        : timeHistory.last;
    DateTime cutoff;
    switch (selectedTimeWindow) {
      case '10m':
        cutoff = refTime.subtract(const Duration(minutes: 10));
        break;
      case '30m':
        cutoff = refTime.subtract(const Duration(minutes: 30));
        break;
      case '1h':
        cutoff = refTime.subtract(const Duration(hours: 1));
        break;
      case '24h':
        cutoff = refTime.subtract(const Duration(hours: 24));
        break;
      default:
        cutoff = refTime.subtract(const Duration(minutes: 30));
    }

    int? startIndex;
    for (int i = 0; i < timeHistory.length; i++) {
      if (timeHistory[i].isAfter(cutoff)) {
        startIndex = i;
        break;
      }
    }

    // NEW LOGIC: If the selected window is empty but we have history,
    // fallback to showing the last 50 points or full history if smaller.
    // This ensures that "Last Session" data is always visible regardless of exact time drift.
    if (startIndex == null || startIndex! >= timeHistory.length) {
      int startIdx = timeHistory.length > 50 ? timeHistory.length - 50 : 0;
      return {
        'hr': hrHistory.sublist(startIdx),
        'spo2': spo2History.sublist(startIdx),
        'temp': tempHistory.sublist(startIdx),
        'batt': battHistory.sublist(startIdx),
        'times': timeHistory.sublist(startIdx),
      };
    }

    return {
      'hr': hrHistory.sublist(startIndex!),
      'spo2': spo2History.sublist(startIndex!),
      'temp': tempHistory.sublist(startIndex!),
      'batt': battHistory.sublist(startIndex!),
      'times': timeHistory.sublist(startIndex!),
    };
  }

  int packetCount = 0;
  int offlinePacketCount = 0;

  // Resources
  Timer? simulationTimer;
  Timer? transmissionTimer;
  Timer? offlineSyncTimer;
  StreamSubscription? bleSubscription;
  StreamSubscription? connectionSubscription;
  bool isReconnecting = false;
  bool _isSyncingOffline = false;
  int _startMs = 0;
  int _simCount = 0;

  // Independent Crisis Triggers
  int _nextHrCrisisAt = 10;
  int _nextSpo2CrisisAt = 25;
  int _nextTempCrisisAt = 40;

  // Persistence counters (how many samples the crisis lasts)
  int _hrCrisisRemaining = 0;
  int _spo2CrisisRemaining = 0;
  int _tempCrisisRemaining = 0;

  // 24 Hours at 5s interval is ~17,280 points. 20k is a safe ceiling.
  static const int maxGraphPoints = 20000;

  // Touch Interaction State
  double? selectionX;
  double? selectionY;
  int? selectionIndex;

  void updateSelection(double localX, double localY, double widgetWidth) {
    final List times = filteredHistory['times']!;
    if (times.isEmpty) return;
    selectionX = localX;
    selectionY = localY;
    double ratio = localX / widgetWidth;
    selectionIndex =
        (ratio * (times.length - 1)).round().clamp(0, times.length - 1);
    notifyListeners();
  }

  void onGraphTap(double localX, double localY, double widgetWidth) {
    updateSelection(localX, localY, widgetWidth);
    if (selectionIndex != null) {
      final List times = filteredHistory['times']!;
      if (selectionIndex! >= 0 && selectionIndex! < times.length) {
        DateTime centerTime = times[selectionIndex!];
        // Fetch 10 min window around selection
        DateTime start = centerTime.subtract(const Duration(minutes: 5));
        DateTime end = centerTime.add(const Duration(minutes: 5));

        String startStr = DateFormat('yyyy-MM-dd HH:mm:ss').format(start);
        String endStr = DateFormat('yyyy-MM-dd HH:mm:ss').format(end);

        debugPrint(
            "[MANAGER] Requesting Detailed Frame for $startStr to $endStr");
        recoverServerData(startTime: startStr, endTime: endStr);
      }
    }
  }

  void clearSelection() {
    selectionX = null;
    selectionY = null;
    selectionIndex = null;
    notifyListeners();
  }

  void setTimeWindow(String window) {
    selectedTimeWindow = window;
    clearSelection();
    recoverServerData(
        window: window); // Fetch data for the new window from server
    notifyListeners();
  }

  // UUID CONSTANTS
  static const String SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
  static const String CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8";
  static const String _secretToken = "POLICE_SECRET_789";

  Future<void> start(
      BluetoothDevice? device, String ip, int port, int genInterval, {int? sendInterval, int abnormalCount = 0, int abnormalTime = 3}) async {
    if (isBridging && activeDevice?.remoteId == device?.remoteId) return;

    stop(); // Reset

    await refreshProfile();

    debugPrint(
        "BridgeManager -> Starting with ID: $verifiedLoginID, Phone: $phoneNumber");

    activeDevice = device;

    // Safety check for empty IP
    String targetIp = ip.trim();
    if (targetIp.isEmpty || targetIp == "Searching...") {
      targetIp = globalServerIp ?? AppConfig.DEFAULT_SERVER_URL;
    }

    serverIp = targetIp;
    serverPort = port;
    simGenInterval = genInterval;
    sendingInterval = sendInterval ?? genInterval;

    // Check if user is trying to simulate but role is not authorized (Allow Admin or Debug 1111/RA-0001/EC-0001/KP-001)
    if (device == null && userRole != 'admin' && verifiedLoginID != '1111' && verifiedLoginID != 'RA-0001' && verifiedLoginID != 'EC-0001' && verifiedLoginID.toUpperCase() != 'KP-001') {
      debugPrint(
          "Simulation blocked for unauthorized user: $verifiedLoginID ($userRole)");
      return;
    }

    isBridging = true;
    sessionId = DateFormat('yyyy-MM-dd HH-mm-ss').format(DateTime.now());

    // UI REFACTOR: We no longer start redundant foreground loops.
    // The Background Isolate is now the sole source of truth.
    if (device == null) {
      connectionStatus = "Simulating Active...";
    } else {
      connectionStatus = "Connecting via Background Service...";
    }
    notifyListeners();

    // Signal Background Service to take over data bridging
    FlutterBackgroundService().invoke("startBridging", {
      "serverIp": targetIp,
      "serverPort": port,
      "sessionId": sessionId,
      "deviceId": device?.remoteId.toString(),
      "genInterval": simGenInterval,
      "sendInterval": sendingInterval,
      "abnormalCount": abnormalCount,
      "abnormalTime": abnormalTime,
      "officerInfo": {
        "name": officerName,
        "phone": phoneNumber,
        "user_id": userId, // Ensure userId is passed explicitly
        "address": officerAddress,
        "verified_login_id": verifiedLoginID,
        "service_uuid": SERVICE_UUID,
        "char_uuid": CHAR_UUID,
        "auth_token": _getDailyToken(),
        "role": userRole,
      }
    });

    // Start a separate sync timer that runs even when not bridging to clear out backlogs
    // Battery Optimized: Check every 5 minutes
    offlineSyncTimer = Timer.periodic(const Duration(minutes: 5), (timer) {
      FlutterBackgroundService().invoke("triggerSync");
    });

    // Notify background service to enter High-Performance mode
    FlutterBackgroundService().invoke("setMode", {"high": true});

    // Attempt data recovery if first time starting
    if (hrHistory.isEmpty) {
      recoverServerData(window: '24h');
    }

    FlutterBackgroundService()
        .invoke("triggerSync"); // Immediate check on start
    _dailySummaryCheck(); // Check if we need to send yesterday's summary
    notifyListeners();
  }

  void _startSimulationLoop() {
    return; // NO-OP
  }

  void _startRealBleBridge() {
    return; // NO-OP
  }

  String _getDailyToken() {
    try {
      final int userIdInt = int.tryParse(userId) ?? 1;
      final jwt = JWT({
        'user_id': userIdInt,
        'iat': DateTime.now().millisecondsSinceEpoch ~/ 1000,
        'exp': DateTime.now()
                .add(const Duration(hours: 24))
                .millisecondsSinceEpoch ~/
            1000,
        'issuer': 'SNP_POLICE_APP'
      });
      return jwt.sign(SecretKey(AppConfig.JWT_SECRET));
    } catch (e) {
      debugPrint("JWT Generation Error: $e");
      return _secretToken; // Fallback
    }
  }

  void _handleDisconnection() {
    isReconnecting = true;
    connectionStatus = "Disconnected - Reconnecting...";
    notifyListeners();
    _sendEventNotification("SENSOR_DISCONNECTED");
    ThresholdService().showSystemNotification(
        AppLocalizations.getString('device_link_lost'),
        AppLocalizations.getString('link_interrupted'),
        isCritical: true);

    // Vibrate for 4 seconds on disconnect
    SharedPreferences.getInstance().then((prefs) {
      bool enableVib = prefs.getBool('enable_vibration') ?? true;
      if (enableVib) {
        Vibration.hasVibrator().then((has) {
          if (has ?? false) Vibration.vibrate(duration: 4000);
        });
      }
    });

    // HARD RECONNECT: Do not kick the user to home for temporary drops.
    // Allow the background service to re-establish the link quietly.
    // navigatorKey.currentState?.popUntil((route) => route.isFirst);

    // Show in-app alert (transient)
    ScaffoldMessenger.of(navigatorKey.currentContext!).showSnackBar(SnackBar(
      content: Text(AppLocalizations.getString('device_link_lost')),
      backgroundColor: Colors.orange.shade800,
      behavior: SnackBarBehavior.floating,
      duration: const Duration(seconds: 4),
    ));

    // Proactively start a scan so the user sees devices immediately on the home screen
    Future.delayed(const Duration(milliseconds: 1000), () async {
      try {
        if (FlutterBluePlus.isScanningNow) await FlutterBluePlus.stopScan();
        await FlutterBluePlus.startScan(timeout: const Duration(seconds: 4));
      } catch (e) {
        debugPrint("Auto-Scan on disconnect error: $e");
      }
    });

    final disconnectStartTime = DateTime.now();
    int attempts = 0;
    Timer.periodic(const Duration(seconds: 3), (timer) async {
      if (!isBridging) {
        timer.cancel();
        return;
      }
      attempts++;

      final elapsed = DateTime.now().difference(disconnectStartTime);
      if (elapsed.inSeconds > 30) {
        isReconnecting = false;
        connectionStatus = "Device Lost Connection";
        notifyListeners();
      } else {
        isReconnecting = true;
        connectionStatus = "Disconnected - Reconnecting...";
        notifyListeners();
      }

      if (attempts > 60) {
        // 60 attempts * 5s = 5 Minutes
        debugPrint("Auto-Reconnect Engine -> Timed out after 5 minutes.");
        timer.cancel();
        stop();
        connectionStatus = "Link Lost (Timed Out)";
        notifyListeners();
        return;
      }

      debugPrint("Auto-Reconnect Engine -> Attempt $attempts/60...");

      try {
        await activeDevice!
            .connect(timeout: const Duration(seconds: 4), autoConnect: false);
        isReconnecting = false;
        timer.cancel();
        // Characteristics will resume stream if setBusy/Notify persists or after discovery
        _startRealBleBridge();
      } catch (e) {
        debugPrint("Auto-Reconnect Attempt $attempts failed. Retrying in 5s.");
      }
    });
  }

  Future<void> checkLink() async {
    if (isBridging && activeDevice != null) {
      try {
        final state = await activeDevice!.connectionState.first;
        if (state != BluetoothConnectionState.connected) {
          debugPrint(
              "BridgeManager -> Refresh Check: Link Lost. Restarting Reconnect Engine.");
          _handleDisconnection();
        } else {
          debugPrint("BridgeManager -> Refresh Check: Link Active.");
        }
      } catch (e) {
        debugPrint("BridgeManager -> Link Check Error: $e");
      }
    }
  }

  void stop() {
    isBridging = false;
    historicalDateLabel = null;
    connectionStatus = "Stopped";
    simulationTimer?.cancel();
    transmissionTimer?.cancel();
    offlineSyncTimer?.cancel();
    bleSubscription?.cancel();
    connectionSubscription?.cancel();

    // Switch background service back to Battery-Saving mode
    FlutterBackgroundService().invoke("stopBridging");
    FlutterBackgroundService().invoke("updateNotification", {
      "title": "Spandan",
      "content": "🛡️ Always-On Protection Active"
    });
    activeDevice?.disconnect();
    activeDevice = null;

    // CRITICAL: Clear all physiological buffers to prevent stale/simulation data
    // from leaking into a real device session.
    sampleBuffer.clear();
    packetCount = 0;

    notifyListeners();
  }

  Future<void> clearOfflineCacheOnly() async {
    hrHistory.clear();
    spo2History.clear();
    tempHistory.clear();
    battHistory.clear();
    timeHistory.clear();
    sendHistory.clear();
    packetCount = 0;
    offlinePacketCount = 0;
    
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('local_history_v2');
    await prefs.remove('send_history_v2');

    try {
      final directory = await getApplicationDocumentsDirectory();
      final file = File('${directory.path}/offline_data.jsonl');
      if (await file.exists()) await file.delete();
    } catch (e) {}

    FlutterBackgroundService().invoke("clearOfflineQueue");
    notifyListeners();
  }

  Future<void> secureReset() async {
    // 1. First stop everything
    stop();

    // 2. Clear RAM Data (Physiological)
    currentHr = 0.0;
    currentSpo2 = 0.0;
    currentTemp = 0.0;
    healthStatus = "Healthy";
    healthColor = Colors.green;
    hrHistory.clear();
    spo2History.clear();
    tempHistory.clear();
    battHistory.clear();
    timeHistory.clear();
    sampleBuffer.clear();
    sendHistory.clear();
    packetCount = 0;
    lastSyncTime = "";
    sessionId = null;

    // 3. Clear Officer Info RAM
    officerName = "N/A";
    deptID = "N/A";
    phoneNumber = "N/A";
    officerAddress = "N/A";
    verifiedLoginID = "N/A";

    // 4. Wipe Disk SharedPreferences related to vitals and session
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('local_history_v2');
    await prefs.remove('send_history_v2');
    await prefs.remove('last_daily_sync');
    await prefs.remove('officer_name');
    await prefs.remove('dept_id');
    await prefs.remove('officer_phone');
    await prefs.remove('officer_address');
    await prefs.remove('login_id');
    await prefs.remove('login_type');
    await prefs.remove('user_role');
    await prefs.remove('officer_email');
    await prefs.remove('saved_password');
    await prefs.remove('saved_login_id');

    // 5. Delete the physical offline JSONL file (Store & Forward)
    try {
      final directory = await getApplicationDocumentsDirectory();
      final file = File('${directory.path}/offline_data.jsonl');
      if (await file.exists()) await file.delete();
    } catch (e) {}

    notifyListeners();
    debugPrint("[SECURE-RESET] All physiological and session data wiped.");
  }

  Future<void> refreshProfile() async {
    final prefs = await SharedPreferences.getInstance();
    officerName = prefs.getString('officer_name') ?? "N/A";
    deptID = prefs.getString('dept_id') ?? "N/A";
    phoneNumber = prefs.getString('officer_phone') ?? "N/A";
    officerAddress = prefs.getString('officer_address') ?? "N/A";
    verifiedLoginID = prefs.getString('login_id') ?? "N/A";
    tempUnit = prefs.getString('temp_unit') ?? "C";
    userRole = prefs.getString('user_role') ?? "user";
    userId = prefs.getString('user_id') ?? "N/A";

    // Auto-load IP if not set
    if (serverIp.isEmpty) {
      serverIp = prefs.getString('server_ip') ?? "";
      serverPort = prefs.getInt('server_port') ?? 8080;
    }

    notifyListeners();

    // TRIGGER RECOVERY: If we have ID and Server, pull history immediately
    if (verifiedLoginID != "N/A" && serverIp.isNotEmpty && hrHistory.isEmpty) {
      debugPrint(
          "[REFRESH] Profile found, triggering auto-recovery for $verifiedLoginID");
      // recoverServerData(window: '24h'); // Bypassed for new server instances
    }
  }

  // --- DAILY SUMMARY LOGIC ---
  void _dailySummaryCheck() async {
    Timer.periodic(const Duration(minutes: 60), (timer) {
      _processDailySummary();
    });
    _processDailySummary();
  }

  Future<void> _processDailySummary() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      String todayStr = DateFormat('yyyy-MM-dd').format(DateTime.now());
      String lastCheck = prefs.getString('last_daily_sync') ?? "";
      if (lastCheck == todayStr) return;

      final yesterday = DateTime.now().subtract(const Duration(days: 1));
      final dateKey = DateFormat('yyyy-MM-dd').format(yesterday);

      String? saved = prefs.getString('local_history_v2');
      if (saved == null) return;

      List rawData = jsonDecode(saved);
      List<Map<String, dynamic>> yesterdaySamples = [];

      for (var item in rawData) {
        DateTime? ts = DateTime.tryParse(item['time'] ?? "");
        if (ts != null && DateFormat('yyyy-MM-dd').format(ts) == dateKey) {
          yesterdaySamples.add(Map<String, dynamic>.from(item));
        }
      }

      if (yesterdaySamples.isEmpty) {
        await prefs.setString('last_daily_sync', todayStr);
        return;
      }

      double avgHr = _calcAvg(yesterdaySamples, 'hr');
      double avgSpo2 = _calcAvg(yesterdaySamples, 'spo2');
      double minTemp = _calcMin(yesterdaySamples, 'temp');
      double maxTemp = _calcMax(yesterdaySamples, 'temp');

      Map<String, dynamic> payload = {
        "member_id": verifiedLoginID,
        "date": dateKey,
        "total_points": yesterdaySamples.length,
        "summary_data": {
          "avg_hr": avgHr,
          "avg_spo2": avgSpo2,
          "min_temp": minTemp,
          "max_temp": maxTemp,
          "sample_count": yesterdaySamples.length
        }
      };

      if (serverIp.isEmpty) return;
      String url = serverIp;
      if (url.contains('ngrok') ||
          url.contains('loca.lt') ||
          url.contains('.lt')) {
        url = url.replaceAll(RegExp(r'http://'), 'https://');
        if (!url.startsWith('https')) url = 'https://$url';
        url = url.replaceAll(':8080', '').replaceAll(':443', '');
      } else {
        url = 'http://$url:$serverPort';
      }

      final response = await http
          .post(Uri.parse('$url/api/daily-summary'),
              body: jsonEncode(payload), headers: AppConfig.headers)
          .timeout(const Duration(seconds: 30));

      if (response.statusCode == 200) {
        try {
          final resBody = jsonDecode(response.body);
          String? cond = resBody['app_message'] ?? resBody['ai_state'];
          if (cond != null && cond.isNotEmpty) {
            FlutterBackgroundService()
                .invoke('vitalsUpdate', {'ai_condition': cond});
          }
        } catch (e) {}
        try {
          final body = jsonDecode(response.body);
          if (body['success'] == true) {
            debugPrint("[DAILY-SYNC] Yesterday's Data Verified!");
            ThresholdService().showSystemNotification(
                "Data Sync Complete", "Daily summary verified by server.");
            await prefs.setString('last_daily_sync', todayStr);
          }
        } catch (e) {}
      } else {
        debugPrint("[DAILY-SYNC] Verification Failed: ${response.statusCode}");
      }
    } catch (e) {
      debugPrint("[DAILY-SYNC] Transmission Error: $e");
    }
  }

  double _calcAvg(List<Map<String, dynamic>> list, String key) {
    if (list.isEmpty) return 0.0;
    double sum =
        list.fold(0.0, (prev, elem) => prev + (elem[key] as num).toDouble());
    return double.parse((sum / list.length).toStringAsFixed(1));
  }

  double _calcMin(List<Map<String, dynamic>> list, String key) {
    if (list.isEmpty) return 0.0;
    return list.map((e) => (e[key] as num).toDouble()).reduce(min);
  }

  double _calcMax(List<Map<String, dynamic>> list, String key) {
    if (list.isEmpty) return 0.0;
    return list.map((e) => (e[key] as num).toDouble()).reduce(max);
  }

  void updateLiveVitals({
    double? hr,
    double? spo2,
    double? temp,
    double? batt,
    double? batV,
    double? batAdc,
    double? ax,
    double? ay,
    double? az,
    double? gx,
    double? gy,
    double? gz,
    double? mx,
    double? my,
    double? mz,
    double? ir,
    double? red,
  }) {
    // Only update if non-null to prevent flickering to zero
    if (hr != null && hr > 0) currentHr = hr;
    if (spo2 != null && spo2 > 0) currentSpo2 = spo2;
    if (temp != null && temp > 0) currentTemp = temp;
    if (batt != null && batt > 0) currentBattery = batt;
    if (batV != null && batV > 0) currentBatV = batV;
    if (batAdc != null && batAdc > 0) currentBatAdc = batAdc;
    if (ax != null) currentAccX = ax;
    if (ay != null) currentAccY = ay;
    if (az != null) currentAccZ = az;
    if (gx != null) currentGyroX = gx;
    if (gy != null) currentGyroY = gy;
    if (gz != null) currentGyroZ = gz;
    if (mx != null) currentMagX = mx;
    if (my != null) currentMagY = my;
    if (mz != null) currentMagZ = mz;
    if (ir != null) currentIr = ir;
    if (red != null) currentRed = red;

    // Add to history if we have core vital HR
    if (hr != null && hr > 0) {
      final now = DateTime.now();
      // Safety: Prevent out-of-order or "future" points from polluting the live graph
      if (timeHistory.isNotEmpty && now.isBefore(timeHistory.last)) {
        // Skip adding data if it's older than current last (stale server data?)
        return;
      }

      hrHistory.add(currentHr);
      spo2History.add(currentSpo2);
      tempHistory.add(currentTemp);
      battHistory.add(currentBattery);
      timeHistory.add(now);

      // Limit history to 500 points
      if (hrHistory.length > 500) {
        hrHistory.removeAt(0);
        spo2History.removeAt(0);
        tempHistory.removeAt(0);
        battHistory.removeAt(0);
        timeHistory.removeAt(0);
      }
    }
    _updateHealthStatus();
    notifyListeners();
  }

  Future<void> _saveHistoryLocally() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      List<Map<String, dynamic>> historyData = [];
      for (int i = 0; i < hrHistory.length; i++) {
        historyData.add({
          'hr': hrHistory[i],
          'spo2': spo2History[i],
          'temp': tempHistory[i],
          'batt': battHistory.length > i ? battHistory[i] : 0.0,
          'time': timeHistory[i].toIso8601String(),
        });
      }
      await prefs.setString('local_history_v2', jsonEncode(historyData));

      // Also persist sendHistory (last 10 packets)
      await prefs.setString('send_history_v2', jsonEncode(sendHistory));
    } catch (e) {
      debugPrint("Local Save Error: $e");
    }
  }

  Future<void> loadLocalHistory() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      tempUnit = prefs.getString('temp_unit') ?? "C";

      // Load sendHistory first
      String? savedSend = prefs.getString('send_history_v2');
      if (savedSend != null) {
        List data = jsonDecode(savedSend);
        sendHistory.clear();
        for (var item in data) {
          sendHistory.add(Map<String, dynamic>.from(item));
        }
      }

      String? saved = prefs.getString('local_history_v2');
      if (saved != null) {
        List data = jsonDecode(saved);
        hrHistory.clear();
        spo2History.clear();
        tempHistory.clear();
        battHistory.clear();
        timeHistory.clear();

        for (var item in data) {
          hrHistory.add((item['hr'] as num).toDouble());
          spo2History.add((item['spo2'] as num).toDouble());
          tempHistory.add((item['temp'] as num).toDouble());
          battHistory.add((item['batt'] as num?)?.toDouble() ?? 0.0);
          timeHistory
              .add(DateTime.tryParse(item['time'] ?? "") ?? DateTime.now());
        }

        if (hrHistory.isNotEmpty) {
          currentHr = hrHistory.last;
          currentSpo2 = spo2History.last;
          currentTemp = tempHistory.last;
          _updateHealthStatus();
        }
        notifyListeners();
        debugPrint("Local History -> Loaded ${hrHistory.length} points");
      }
    } catch (e) {
      debugPrint("Local Load Error: $e");
    }
  }

  void _sortHistory() {
    if (timeHistory.isEmpty) return;
    // Simple way to maintain synchronization across all lists during sort
    List<Map<String, dynamic>> combined = [];
    for (int i = 0; i < timeHistory.length; i++) {
      combined.add({
        't': timeHistory[i],
        'h': hrHistory[i],
        's': spo2History[i],
        'te': tempHistory[i],
        'b': battHistory.length > i ? battHistory[i] : 0.0,
      });
    }
    combined.sort((a, b) => (a['t'] as DateTime).compareTo(b['t'] as DateTime));

    hrHistory.clear();
    spo2History.clear();
    tempHistory.clear();
    battHistory.clear();
    timeHistory.clear();

    for (var item in combined) {
      timeHistory.add(item['t']);
      hrHistory.add(item['h']);
      spo2History.add(item['s']);
      tempHistory.add(item['te']);
      battHistory.add(item['b']);
    }
  }

  void _updateHealthStatus() {
    final t = ThresholdService().thresholds;

    // 1. CRITICAL Tier (Red)
    if (currentHr > (t['hr_critical_high'] ?? 125.0) ||
        currentHr < (t['hr_critical_low'] ?? 45.0) ||
        currentSpo2 <= (t['spo2_critical'] ?? 92.0) ||
        currentTemp > (t['temp_critical_high'] ?? 40.0) ||
        currentTemp < (t['temp_critical_low'] ?? 32.0)) {
      healthStatus = "Critical";
      healthColor = Colors.red;
    }
    // 2. WARNING Tier (Orange)
    else if (currentHr > (t['hr_warning_high'] ?? 95.0) ||
        currentHr < (t['hr_warning_low'] ?? 60.0) ||
        currentSpo2 < (t['spo2_warning'] ?? 94.0) ||
        (currentTemp > (t['temp_warning_high'] ?? 38.0)) ||
        (currentTemp < (t['temp_warning_low'] ?? 35.0))) {
      healthStatus = "Warning";
      healthColor = Colors.orange;
    }
    // 3. HEALTHY Tier (Green)
    else {
      healthStatus = "Healthy";
      healthColor = Colors.green;
    }
  }

  void collectSample(String sampleData) {
    // UI REFACTOR: We now use the unified parser to ensure consistency with the Background Isolate.
    try {
      final result = BridgeManager.unifiedParse(sampleData);
      if (result['parsed']) {
        final dynamicFields = result['dynamic_fields'] as Map<String, dynamic>? ?? {};
        if (dynamicFields.containsKey("ai_condition")) {
          aiCondition = dynamicFields["ai_condition"];
        }
        updateLiveVitals(
            hr: result['hr'],
            spo2: result['spo2'],
            temp: result['temp'] > 0 ? result['temp'] : currentTemp,
            batt: result['batt'] > 0 ? result['batt'] : currentBattery,
            batV: result['batV'],
            batAdc: result['batAdc'],
            ax: result['ax'],
            ay: result['ay'],
            az: result['az'],
            gx: result['gx'],
            gy: result['gy'],
            gz: result['gz'],
            mx: result['mx'],
            my: result['my'],
            mz: result['mz'],
            ir: result['ir'],
            red: result['red']);
      } else {
        debugPrint("Parser -> No valid data sequence in packet: $sampleData");
      }
    } catch (e) {
      debugPrint("Parser -> Critical Decode Error: $e");
    }

    sampleBuffer.add(sampleData);
    packetCount = sampleBuffer.length;

    // Feed the background service buffer so it can handle transmission
    FlutterBackgroundService().invoke("feedData", {"sample": sampleData});
    notifyListeners();
  }

  static double calculateBatteryPercentage(double voltage) {
    if (voltage >= 4.2) return 100;
    if (voltage >= 4.15) return 95;
    if (voltage >= 4.11) return 90;
    if (voltage >= 4.08) return 85;
    if (voltage >= 4.02) return 80;
    if (voltage >= 3.98) return 75;
    if (voltage >= 3.95) return 70;
    if (voltage >= 3.91) return 65;
    if (voltage >= 3.87) return 60;
    if (voltage >= 3.85) return 55;
    if (voltage >= 3.84) return 50;
    if (voltage >= 3.82) return 45;
    if (voltage >= 3.8) return 40;
    if (voltage >= 3.79) return 35;
    if (voltage >= 3.77) return 30;
    if (voltage >= 3.75) return 25;
    if (voltage >= 3.73) return 20;
    if (voltage >= 3.71) return 15;
    if (voltage >= 3.69) return 10;
    if (voltage >= 3.61) return 5;
    if (voltage >= 3.27) return 0;
    return 0;
  }

  /// UNIFIED STATIC PARSER: Ensures identical logic between UI and Background Isolates
  static Map<String, dynamic> unifiedParse(String sampleData) {
    double hr = 0.0, spo2 = 0.0, temp = 0.0, batt = 0.0;
    double batV = 0.0, batAdc = 0.0, ir = 0.0, red = 0.0;
    double ax = 0.0, ay = 0.0, az = 0.0;
    double gx = 0.0, gy = 0.0, gz = 0.0;
    double mx = 0.0, my = 0.0, mz = 0.0;
    bool parsed = false;
    Map<String, dynamic> dynamicFields = {};

    try {
      final cleanData = sampleData.trim();
      if (cleanData.isNotEmpty) {
        parsed = true;

        // 1. Special String Detection (e.g. explicit skin loss alert from sensor)
        if (cleanData.toLowerCase().contains("no skin detected")) {
          dynamicFields["ai_condition"] = "Device not touching skin";
        }

        // Safe numeric parsing helper
        double numP(String s) => double.tryParse(s.replaceAll(RegExp(r'[^0-9.-]'), '')) ?? 0.0;

        final pipeParts = cleanData.split('|').map((e) => e.trim()).toList();

        // 2. New Pipeline: High-Density Pipe-Separated Position Format
        if (pipeParts.length >= 10) {
          if (pipeParts.length > 2) ir = numP(pipeParts[2]);
          if (pipeParts.length > 3) red = numP(pipeParts[3]);

          // Positions defined per hardware log sample
          if (pipeParts.length > 9 && !pipeParts[9].contains("-") && !pipeParts[9].contains("=")) {
             // Take only the first numeric word to prevent spatial squishing
             double h = numP(pipeParts[9].split(RegExp(r'\s+'))[0]);
             if (h > 25 && h < 250) hr = h;
          }

          if (pipeParts.length > 10 && !pipeParts[10].contains("-") && !pipeParts[10].contains("=")) {
             double s = numP(pipeParts[10].split(RegExp(r'\s+'))[0]);
             if (s > 0 && s <= 100) spo2 = s;
          }

          if (pipeParts.length > 12 && !pipeParts[12].contains("=")) {
            double ot = numP(pipeParts[12].split(RegExp(r'\s+'))[0]);
            if (ot > 15 && ot < 60) temp = ot;
            dynamicFields["objt"] = ot;
          }
          if (pipeParts.length > 13 && !pipeParts[13].contains("=")) {
            double at = numP(pipeParts[13].split(RegExp(r'\s+'))[0]);
            if (temp == 0 && at > 15 && at < 60) temp = at;
            dynamicFields["ambt"] = at;
          }

          // Extract tail sub-segments containing space-separated K=V data (sm, env, roll, etc.)
          String subStr = "";
          if (pipeParts.length > 11) subStr += "${pipeParts[11]} ";
          if (pipeParts.length > 14) subStr += pipeParts.sublist(14).join(" ");

          final tks = subStr.split(RegExp(r'\s+'));
          for (var t in tks) {
            final skv = t.split(RegExp(r'[:=]'));
            if (skv.length >= 2) {
              final k = skv[0].trim().toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '');
              final v = numP(skv[skv.length-1]);
              dynamicFields[k] = v;
              if (k == "am" || k == "accmag") { ax = v; dynamicFields["accmag"] = v; }
              else if (k == "gm" || k == "gyromag") { gx = v; dynamicFields["gyromag"] = v; }
              else if (k == "roll") dynamicFields["roll"] = v;
              else if (k == "pitch") dynamicFields["pitch"] = v;
            }
          }
        } else {
          // 3. Legacy Parser: Key-Value separated by comma/semicolon/pipe
          final pairs = cleanData.split(RegExp(r'[,;|]'));
          for (var p in pairs) {
            final kv = p.split(RegExp(r'[:=]'));
            if (kv.length >= 2) {
              final key = kv[0].trim().toLowerCase();
              final rawVal = kv[kv.length - 1].trim();
              final val = numP(rawVal);

              dynamicFields[key] = val;

              if (key == "hr") {
                if (val > 25 && val < 250) hr = val;
              } else if (key == "spo2") {
                if (val > 0 && val <= 100) spo2 = val;
              } else if (key == "batpct" || key == "battery" || key == "bat") {
                batt = val;
              } else if (key == "batv") {
                batV = val;
              } else if (key == "batadc") {
                batAdc = val;
              } else if (key == "temp" || key == "objt" || key == "ambt" || key == "objecttemp" || key == "ambienttemp") {
                if (val > 15 && val < 60) { // Temperature Safety Boundary
                  if (key == "temp") {
                    temp = val;
                  } else if (key == "objt" || key == "objecttemp") {
                    if (temp == 0.0) temp = val;
                  } else if (key == "ambt" || key == "ambienttemp") {
                    if (temp == 0.0) temp = val;
                  }
                }
              } else if (key == "accx" || key == "ax") {
                ax = val;
              } else if (key == "accy" || key == "ay") {
                ay = val;
              } else if (key == "accz" || key == "az") {
                az = val;
              } else if (key == "gyrox" || key == "gx") {
                gx = val;
              } else if (key == "gyroy" || key == "gy") {
                gy = val;
              } else if (key == "gyroz" || key == "gz") {
                gz = val;
              } else if (key == "magx" || key == "mx") {
                mx = val;
              } else if (key == "magy" || key == "my") {
                my = val;
              } else if (key == "magz" || key == "mz") {
                mz = val;
              } else if (key == "ir") {
                ir = val;
              } else if (key == "red") {
                red = val;
              }
            }
          }
        }

        // Post-Parsing override: resume condition display ONLY if valid HR data is obtained
        if (hr > 0 || spo2 > 0) {
          dynamicFields["ai_condition"] = "Monitoring Live...";
        }

        // Positional fallback
        if (hr == 0.0 && spo2 == 0.0 && temp == 0.0 && batt == 0.0 && ax == 0.0) {
          String separator = cleanData.contains(';') ? ';' : ',';
          final parts = cleanData.split(separator);
          List<double> vals = [];
          for (var p in parts) {
            String numericOnly = p.replaceAll(RegExp(r'[^0-9.-]'), '');
            double? v = double.tryParse(numericOnly);
            if (v != null) vals.add(v);
          }

          if (vals.length >= 11) {
            hr = vals[1];
            spo2 = vals[2];
            temp = vals[9];
            batt = (vals[10] > 0 && vals[10] < 5.0)
                ? calculateBatteryPercentage(vals[10])
                : vals[10];
          } else if (vals.length >= 10) {
            hr = vals[1];
            spo2 = vals[2];
            temp = vals[9];
          } else if (vals.length == 5) {
            hr = vals[3];
            spo2 = vals[4];
          } else if (vals.length == 4) {
            hr = vals[1];
            spo2 = vals[2];
            temp = vals[3];
          } else if (vals.length == 3) {
            hr = vals[0];
            spo2 = vals[1];
            temp = vals[2];
          }
        }
      }
    } catch (e) {
      debugPrint("[UnifiedParser] Error: $e");
      parsed = true; // Set to true so we never throw away the data packet
    }

    return {
      'parsed': parsed,
      'hr': hr,
      'spo2': spo2,
      'temp': temp,
      'batt': batt,
      'batV': batV,
      'batAdc': batAdc,
      'ir': ir,
      'red': red,
      'ax': ax,
      'ay': ay,
      'az': az,
      'gx': gx,
      'gy': gy,
      'gz': gz,
      'mx': mx,
      'my': my,
      'mz': mz,
      'dynamic_fields': dynamicFields
    };
  }


  Future<void> recoverServerData(
      {String window = '24h',
      String? date,
      String? startTime,
      String? endTime}) async {
    // BYPASS RECOVERY FOR ADMINS (Temporary for new server instances)
    if (userRole.contains('admin')) {
      debugPrint(
          "[RECOVERY] Admin detected: Skipping recovery fetch for new database/server instance.");
      return;
    }

    isRefreshing = true;
    historicalDateLabel = date != null ? "Logs for $date" : null;
    notifyListeners();

    if (serverIp.isEmpty) {
      final prefs = await SharedPreferences.getInstance();
      serverIp = prefs.getString('server_ip') ?? "";
    }
    if (serverIp.isEmpty || serverIp == "Searching...") return;

    try {
      String url = serverIp;
      if (url.contains('ngrok') ||
          url.contains('loca.lt') ||
          url.contains('.lt')) {
        url = url.replaceAll(RegExp(r'http://'), 'https://');
        if (!url.startsWith('https')) url = 'https://$url';
        url = url.replaceAll(':8080', '').replaceAll(':443', '');
      } else if (!url.startsWith('http')) {
        url = 'http://$url:$serverPort';
      }

      if (url.endsWith('/')) url = url.substring(0, url.length - 1);
      final recoveryUrl =
          url.contains('/api') ? "$url/recovery" : "$url/api/recovery";

      debugPrint("Recovery -> Requesting ${date ?? window} from $recoveryUrl");

      final body = {
        "special_no": verifiedLoginID,
        "phone": phoneNumber,
        "window": window,
        "date": date,
        "start_time": startTime,
        "end_time": endTime,
      };

      debugPrint("[RECOVERY] POST -> $recoveryUrl");
      debugPrint("[RECOVERY] PAYLOAD -> ${jsonEncode(body)}");

      final response = await http
          .post(Uri.parse(recoveryUrl),
              body: jsonEncode(body), headers: AppConfig.headers)
          .timeout(const Duration(seconds: 15));

      debugPrint("[RECOVERY] RESPONSE -> ${response.statusCode}");
      if (response.statusCode != 200) {
        debugPrint("[RECOVERY] ERROR -> ${response.body}");
      }

      debugPrint("Recovery -> Server Response: ${response.statusCode}");
      if (response.statusCode == 200) {
        try {
          final resBody = jsonDecode(response.body);
          String? cond = resBody['app_message'] ?? resBody['ai_state'];
          if (cond != null && cond.isNotEmpty) {
            FlutterBackgroundService()
                .invoke('vitalsUpdate', {'ai_condition': cond});
          }
        } catch (e) {}
        final data = jsonDecode(response.body);
        if (data['success'] == true && data['readings'] != null) {
          List readings = data['readings'];
          if (readings.isEmpty) {
            debugPrint("Recovery -> Server has no data for this window.");
            return;
          }
          debugPrint(
              "Recovery -> Successfully restored ${readings.length} points from server");

          // Clear current RAM history only if we have server data to replace it with
          hrHistory.clear();
          spo2History.clear();
          tempHistory.clear();
          battHistory.clear();
          timeHistory.clear();

          for (var r in readings) {
            double hr = (r['heart_rate'] as num).toDouble();
            double spo2 = (r['spo2'] as num).toDouble();
            double temp = (r['temp_c'] as num).toDouble();
            // Server typically sends YYYY-MM-DD HH:mm:ss local time strings (from Node.js getLocalTimestamp).
            // DateTime.parse treats such strings as local time, so we should NOT append 'Z' or call toLocal().
            String ts = r['recorded_at'] ?? "";
            DateTime dt = DateTime.tryParse(ts) ?? DateTime.now();

            hrHistory.add(hr);
            spo2History.add(spo2);
            tempHistory.add(temp);
            battHistory.add(0.0); // No battery in recovery normally
            timeHistory.add(dt);

            currentHr = hr;
            currentSpo2 = spo2;
            currentTemp = temp;
          }

          // Ensure history is always chronological after a batch load
          _sortHistory();

          while (hrHistory.length > maxGraphPoints) {
            hrHistory.removeAt(0);
            spo2History.removeAt(0);
            tempHistory.removeAt(0);
            timeHistory.removeAt(0);
            battHistory.removeAt(0);
          }

          _updateHealthStatus();
          notifyListeners();
        }
      }
    } finally {
      isRefreshing = false;
      // Small delay to ensure all state transactions complete before final graph redraw
      Future.delayed(
          const Duration(milliseconds: 100), () => notifyListeners());
    }
  }

  Future<void> setTempUnit(String unit) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('temp_unit', unit);
    tempUnit = unit;
    notifyListeners();
  }

  double convertTemp(double celsius) {
    if (tempUnit == "F") {
      return (celsius * 9 / 5) + 32;
    }
    return celsius;
  }

  List<String> _encryptSamples(List<String> rawSamples) {
    try {
      final encrypter = enc.Encrypter(enc.AES(_encryptionKey));
      return rawSamples.map((s) {
        // Encrypt and tag with e2e: prefix
        final encrypted = encrypter.encrypt(s, iv: _encryptionIv);
        return "e2e:${encrypted.base64}";
      }).toList();
    } catch (e) {
      debugPrint("E2EE Encryption Failed: $e");
      return rawSamples; // Fallback to raw if encryption fails
    }
  }

  Future<void> _enrichAndSendBatch(List<String> samples) async {
    double lat = 0.0, lng = 0.0, alt = 0.0;
    String ts = DateFormat('yyyy-MM-dd HH:mm:ss').format(DateTime.now());

    try {
      // 1. Data Acquisition (GNSS)
      try {
        Position pos = await Geolocator.getCurrentPosition(
                desiredAccuracy: LocationAccuracy.high)
            .timeout(const Duration(seconds: 5),
                onTimeout: () =>
                    Geolocator.getLastKnownPosition().then((v) => v!));
        lat = pos.latitude;
        lng = pos.longitude;
        alt = 48.0 + pos.altitude;
      } catch (e) {
        debugPrint("Location Grab Error: $e");
      }

      // 2. Packet Construction
      Map<String, dynamic> vitals = {};
      if (samples.isNotEmpty) {
        vitals = BridgeManager.unifiedParse(samples.last);
      }

      Map<String, dynamic> packet = {
        "session_id": sessionId,
        "officer_name": officerName,
        "user_id": userId,
        "phone": phoneNumber,
        "address": officerAddress,
        "verified_login_id": verifiedLoginID,
        "mac_address": activeDevice?.remoteId.toString() ?? "SIMULATED",
        "device_name": activeDevice?.platformName ?? activeDevice?.advName ?? "Unknown",
        "service_uuid": SERVICE_UUID,
        "char_uuid": CHAR_UUID,
        "timestamp": ts,
        "location": {"lat": lat, "lng": lng, "alt": alt},
        "pulse": (vitals['hr'] as num?)?.toDouble() ?? 0.0,
        "spo2": (vitals['spo2'] as num?)?.toDouble() ?? 0.0,
        "temperature": (vitals['temp'] as num?)?.toDouble() ?? 0.0,
        "battery": (vitals['batt'] as num?)?.toInt() ?? 0,
        "batV": (vitals['batV'] as num?)?.toDouble() ?? 0.0,
        "accelX": (vitals['ax'] as num?)?.toDouble() ?? 0.0,
        "accelY": (vitals['ay'] as num?)?.toDouble() ?? 0.0,
        "accelZ": (vitals['az'] as num?)?.toDouble() ?? 0.0,
        "gyroX": (vitals['gx'] as num?)?.toDouble() ?? 0.0,
        "gyroY": (vitals['gy'] as num?)?.toDouble() ?? 0.0,
        "gyroZ": (vitals['gz'] as num?)?.toDouble() ?? 0.0,
        "magX": (vitals['mx'] as num?)?.toDouble() ?? 0.0,
        "magY": (vitals['my'] as num?)?.toDouble() ?? 0.0,
        "magZ": (vitals['mz'] as num?)?.toDouble() ?? 0.0,
        "ir": (vitals['ir'] as num?)?.toDouble() ?? currentIr,
        "red": (vitals['red'] as num?)?.toDouble() ?? currentRed,
        "ble_samples": _encryptSamples(samples),
        "auth_token": _getDailyToken(),
        "ai_state": vitals['ai_condition']?.toString() ?? "INGESTING",
        "app_message": "Synced from Mobile Bridge",
      };

      sendHistory.insert(0, packet);
      if (sendHistory.length > 10) sendHistory.removeLast();

      // 3. Parallel Ingestion Sync Transmission (Primary, Secondary, and Spandan)
      Future<http.Response> primaryFuture;
      try {
        final uri = _buildIngestUri(serverIp.trim(), serverPort);
        debugPrint("[BRIDGE-SYNC] POST -> $uri");
        primaryFuture = http.post(uri, body: jsonEncode(packet), headers: {
          ...AppConfig.headers,
          "Content-Type": "application/json",
          "Accept": "application/json",
        }).timeout(const Duration(seconds: 15)).catchError((e) {
          debugPrint('[BRIDGE-SYNC] PRIMARY HTTP Send Error: $e');
          return http.Response('Error: $e', 504);
        });
      } catch (e) {
        primaryFuture = Future.value(http.Response('Error: $e', 504));
      }

      Future<http.Response> secondaryFuture;
      try {
        final secondaryUri = Uri.parse(AppConfig.SECONDARY_INGEST_URL);
        final secondaryPacket = _buildSecondarySchemaPacket(packet);
        secondaryFuture = http.post(secondaryUri, body: jsonEncode(secondaryPacket), headers: {
          ...AppConfig.headers,
          "Content-Type": "application/json",
          "Accept": "application/json",
        }).timeout(const Duration(seconds: 15)).catchError((e) {
          debugPrint('[BRIDGE-SYNC] SECONDARY Sync Error: $e');
          return http.Response('Error: $e', 504);
        });
      } catch (e) {
        secondaryFuture = Future.value(http.Response('Error: $e', 504));
      }

      Future<http.Response> spandanFuture;
      try {
        final spandanUri = Uri.parse(AppConfig.SPANDAN_INGEST_URL);
        final primaryUri = _buildIngestUri(serverIp.trim(), serverPort);
        if (primaryUri.host == spandanUri.host) {
          spandanFuture = Future.value(http.Response('Already sent via primary', 200));
          debugPrint('[BRIDGE-SYNC] SPANDAN Sync skipped (already primary)');
        } else {
          spandanFuture = http.post(spandanUri, body: jsonEncode(packet), headers: {
            ...AppConfig.headers,
            "Content-Type": "application/json",
            "Accept": "application/json",
          }).timeout(const Duration(seconds: 15)).catchError((e) {
            debugPrint('[BRIDGE-SYNC] SPANDAN Sync Error: $e');
            return http.Response('Error: $e', 504);
          });
        }
      } catch (e) {
        spandanFuture = Future.value(http.Response('Error: $e', 504));
      }

      // Await all in parallel
      final results = await Future.wait([primaryFuture, secondaryFuture, spandanFuture]);
      final response = results[0];
      final secondaryResponse = results[1];
      final spandanResponse = results[2];

      final primarySuccess = (response.statusCode >= 200 && response.statusCode < 300);
      final secondarySuccess = (secondaryResponse.statusCode >= 200 && secondaryResponse.statusCode < 300);
      final spandanSuccess = (spandanResponse.statusCode >= 200 && spandanResponse.statusCode < 300);

      final anySuccess = (primarySuccess || secondarySuccess || spandanSuccess);

      if (anySuccess) {
        if (primarySuccess) {
          try {
            final resBody = jsonDecode(response.body);
            String? cond = resBody['app_message'] ?? resBody['ai_state'];
            if (cond != null && cond.isNotEmpty) {
              FlutterBackgroundService()
                  .invoke('vitalsUpdate', {'ai_condition': cond});
            }
          } catch (e) {}
        }
        connectionStatus = "Synced ($ts)";
      } else {
        debugPrint("[BRIDGE-SYNC] All endpoints failed. Primary: ${response.statusCode}, Secondary: ${secondaryResponse.statusCode}, Spandan: ${spandanResponse.statusCode}");
        connectionStatus = "Offline: Data Saved";
        _saveToOfflineFile(packet);
      }

      // 5. App Notification Update
      FlutterBackgroundService().invoke("updateNotification", {
        "title": "Spandan Active",
        "content": "Sync: $ts | Vitals: HR $currentHr"
      });
    } catch (e) {
      debugPrint("[BRIDGE-SYNC] Overall Error: $e");
    } finally {
      notifyListeners();
    }
  }

  Future<void> _sendEventNotification(String eventName) async {
    if (serverIp.isEmpty || serverIp == "Searching...") return;

    try {
      String url = serverIp;
      if (url.contains('ngrok')) {
        url = url.replaceAll(RegExp(r'http://'), 'https://');
        if (!url.startsWith('https')) url = 'https://$url';
      } else if (!url.startsWith('http')) {
        url = 'http://$url:$serverPort';
      }
      if (url.endsWith('/')) url = url.substring(0, url.length - 1);
      final finalUrl =
          url.contains('/api') ? url : "$url/api"; // Default root or /api base

      await http.post(Uri.parse(finalUrl),
          body: jsonEncode({
            "event": eventName,
            "session_id": sessionId,
            "officer_name": officerName,
            "dept_id": deptID,
            "mac_address": activeDevice?.remoteId.toString() ?? "N/A",
            "device_name": activeDevice?.platformName ?? activeDevice?.advName ?? "Unknown",
            "verified_login_id": verifiedLoginID,
            "timestamp":
                DateFormat('yyyy-MM-dd HH:mm:ss').format(DateTime.now()),
            "auth_token": _getDailyToken(),
          }),
          headers: {
            "Content-Type": "application/json",
            "X-Security-Token": _secretToken,
            "ngrok-skip-browser-warning": "true"
          }).timeout(const Duration(seconds: 15));
      debugPrint("Event notification sent via HTTP: $eventName");
    } catch (e) {
      debugPrint("Event Send Error: $e");
    }
  }

  Future<void> _saveToOfflineFile(Map<String, dynamic> packet) async {
    try {
      final directory = await getApplicationDocumentsDirectory();
      final file = File('${directory.path}/offline_data.jsonl');
      await file.writeAsString(jsonEncode(packet) + "\n",
          mode: FileMode.append);
    } catch (e) {}
  }

  Future<void> _syncOfflineData() async {
    // UI-side file check is now mostly educational as background service handles it
    // We just trigger the service to be sure
    FlutterBackgroundService().invoke("triggerSync");
  }

  Future<void> refreshConnection() async {
    if (isRefreshing || serverIp.isEmpty) return;
    isRefreshing = true;

    String url = serverIp;
    if (url.contains('ngrok')) {
      url = url.replaceAll(RegExp(r'http://'), 'https://');
      if (!url.startsWith('https')) url = 'https://$url';
      url = url.replaceAll(':8080', '').replaceAll(':443', '');
    } else if (!url.startsWith('http')) {
      url = 'http://$url:$serverPort';
    }

    debugPrint("[REFRESH] Pinging server: $url");
    try {
      final res = await http.get(Uri.parse(url), headers: {
        "ngrok-skip-browser-warning": "true"
      }).timeout(const Duration(seconds: 15));

      isServerOnline = res.statusCode == 200;
      if (isServerOnline) {
        connectionStatus = "Server Reconnected";
        _syncOfflineData();
      } else {
        connectionStatus = "Re-check: Fail (${res.statusCode})";
      }
    } catch (e) {
      isServerOnline = false;
      connectionStatus = "Connection Failure";
    } finally {
      isRefreshing = false;
      notifyListeners();
    }
  }
}

// ----------------------------------------------------------------------
// SCREEN 1: SCANNER
// ----------------------------------------------------------------------
class ScanScreen extends StatefulWidget {
  const ScanScreen({super.key});

  @override
  State<ScanScreen> createState() => _ScanScreenState();
}

class _ScanScreenState extends State<ScanScreen> {
  RawDatagramSocket? _udpSocket;
  String _discoveryStatus = AppLocalizations.getString('status_checking');
  final TextEditingController _ipController =
      TextEditingController(text: "10.68.66.99");
  bool _isMacLockEnabled = true;
  int _simGenInterval = 1; // Default 1s generation
  int _simSendInterval = 30; // Default 30s transmission
  int _simAbnormalCount = 0; // Default: disabled (0 times)
  int _simAbnormalTime = 3;  // Default: 3 minutes
  String _userRole = 'user'; // 'admin' or 'user'
  String _loginId = "";
  bool _isServerOnline = false;
  bool _wasBridging = false;
  bool _isCheckingStatus = false;

  @override
  void initState() {
    super.initState();
    BridgeManager().refreshProfile(); // Load profile immediately on start
    _checkPermissions();
    _loadSavedIp();
    _startServerDiscovery();

    // Sync local Server Status with Global BridgeManager
    BridgeManager().addListener(() {
      if (mounted) {
        setState(() {
          _isServerOnline = BridgeManager().isServerOnline;
          _discoveryStatus = _isServerOnline
              ? AppLocalizations.getString('status_global_online')
              : AppLocalizations.getString('status_global_offline');
        });
      }
    });

    // 20-Second Startup Stability Check (User Request)
    // Pings server every 5 seconds for the first 20 seconds to ensure connection is steady
    int stabilityTicks = 0;
    Timer.periodic(const Duration(seconds: 5), (timer) {
      if (stabilityTicks >= 4 || !mounted) {
        timer.cancel();
        return;
      }
      _verifyServerStatus();
      stabilityTicks++;
    });
  }

  String? _lockedMac;
  String? _lockDate;

  String _normalizeUrl(String url) {
    String trimmed = url.trim();
    if (trimmed.isEmpty || trimmed.contains("Searching")) return trimmed;
    
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
      if (trimmed.startsWith("192.168.") ||
          trimmed.startsWith("10.") ||
          trimmed.startsWith("172.") ||
          trimmed.startsWith("localhost") ||
          trimmed.startsWith("127.0.0.1")) {
        trimmed = "http://$trimmed";
      } else {
        trimmed = "https://$trimmed";
      }
    }
    
    if (trimmed.contains("ngrok") || trimmed.contains("loca.lt") || trimmed.contains(".lt")) {
      trimmed = trimmed.replaceAll(RegExp(r'http://'), 'https://');
      if (!trimmed.startsWith('https')) trimmed = 'https://$trimmed';
      trimmed = trimmed.replaceAll(':8080', '').replaceAll(':443', '');
    }
    
    return trimmed;
  }

  Future<void> _loadSavedIp() async {
    final prefs = await SharedPreferences.getInstance();
    // Load base URL from SharedPreferences or use AppConfig default
    String? savedIp = prefs.getString('server_base_url');
    // Force transition to latest Global URL if old local IP or legacy tunnel is detected
    if (savedIp != null &&
        (savedIp.contains("192.168") ||
            savedIp.contains("10.195") ||
            savedIp.contains("Searching") ||
            savedIp.contains("caught-democracy") || // Old tunnel
            savedIp.contains("plumular-unwrathful") // Previous tunnel
        )) {
      savedIp = AppConfig.DEFAULT_SERVER_URL;
      debugPrint("[MAIN] Resetting to latest Cloudflare: $savedIp");
    }

    String finalIp = _normalizeUrl((savedIp == null || savedIp.isEmpty)
        ? AppConfig.DEFAULT_SERVER_URL
        : savedIp);

    setState(() {
      _ipController.text = finalIp;
      globalServerIp = finalIp;
      _userRole = prefs.getString('user_role') ?? 'user';
      _loginId = prefs.getString('login_id') ?? "";
    });
    // Check connection immediately (Wait for global mode resolution)
    await _verifyServerStatus();

    // Check MAC Lock
    String? storedMac = prefs.getString('locked_mac');
    String? storedDate = prefs.getString('locked_date');
    String today = DateFormat('yyyy-MM-dd').format(DateTime.now());

    if (storedDate == today && storedMac != null) {
      setState(() {
        _lockedMac = storedMac;
        _lockDate = storedDate;
      });
      print("DEVICE LOCKED TO: $_lockedMac for today ($today)");
    } else {
      // Lock expired or not set
      prefs.remove('locked_mac');
      prefs.remove('locked_date');
    }

    setState(() {
      _userRole = prefs.getString('user_role') ?? 'user';
      _loginId = prefs.getString('login_id') ?? "";
      // Disable MAC Lock for users, keep for admins
      _isMacLockEnabled = (_userRole == 'admin')
          ? (prefs.getBool('mac_lock_enabled') ?? true)
          : false;
    });

    // FETCH LAST DATA FROM SERVER ON OPEN (Self-healing recovery)
    BridgeManager().serverIp = _ipController.text;
    await BridgeManager().refreshProfile();
    BridgeManager().recoverServerData(window: '24h');
  }

  Future<void> _toggleMacLock(bool val) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('mac_lock_enabled', val);
    setState(() => _isMacLockEnabled = val);
  }

  Future<void> _clearLock() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('locked_mac');
    await prefs.remove('locked_date');
    setState(() {
      _lockedMac = null;
      _lockDate = null;
    });
  }

  void _showClearDataDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (BuildContext dialogContext) {
        if (!_isServerOnline) {
          return AlertDialog(
            title: Row(
              children: [
                const Icon(Icons.delete_sweep, color: Colors.orange),
                const SizedBox(width: 8),
                const Text("Clear Offline Cache"),
              ],
            ),
            content: const Text(
              "Are you sure you want to clear the offline cache?\n\n"
              "This will wipe all pending offline packets and local history. "
              "Your login session will remain active.",
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialogContext),
                child: const Text("Cancel"),
              ),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.orange.shade800,
                  foregroundColor: Colors.white,
                ),
                onPressed: () async {
                  Navigator.pop(dialogContext);
                  await BridgeManager().clearOfflineCacheOnly();
                  if (mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text("Offline cache cleared successfully."),
                        backgroundColor: Colors.green,
                      ),
                    );
                  }
                },
                child: const Text("Clear Cache"),
              ),
            ],
          );
        }

        return AlertDialog(
          title: Row(
            children: [
              const Icon(Icons.delete_forever, color: Colors.red),
              const SizedBox(width: 8),
              const Text("Data Management"),
            ],
          ),
          content: const Text(
            "Select how you want to manage your app data:\n\n"
            "• Clear Cache Only: Wipes pending offline packets & local history. Keeps login session.\n\n"
            "• Factory Reset: Wipes all cached files, credentials and logs you out.",
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text("Cancel"),
            ),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.orange.shade800,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  ),
                  onPressed: () async {
                    Navigator.pop(dialogContext);
                    await BridgeManager().clearOfflineCacheOnly();
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text("Offline cache cleared successfully."),
                          backgroundColor: Colors.green,
                        ),
                      );
                    }
                  },
                  child: const Text("Clear Cache"),
                ),
                const SizedBox(width: 8),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.red.shade800,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  ),
                  onPressed: () async {
                    Navigator.pop(dialogContext);
                    
                    await BridgeManager().secureReset();
                    FlutterBackgroundService().invoke("logout");

                    final prefs = await SharedPreferences.getInstance();
                    await prefs.remove('is_logged_in');
                    await prefs.remove('daily_summary_date');
                    await prefs.remove('yesterday_samples');

                    if (mounted) {
                      Navigator.of(context).pushNamedAndRemoveUntil(
                          '/login', (route) => false);
                    }
                  },
                  child: const Text("Full Reset"),
                ),
              ],
            ),
          ],
        );
      },
    );
  }

  Future<void> _saveIp(String ip) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('server_ip', ip);
  }

  Future<void> _lockDevice(String mac) async {
    if (!_isMacLockEnabled) return;
    if (_lockedMac != null && _lockedMac != mac)
      return; // Already locked to another

    final prefs = await SharedPreferences.getInstance();
    String today = DateFormat('yyyy-MM-dd').format(DateTime.now());
    await prefs.setString('locked_mac', mac);
    await prefs.setString('locked_date', today);
    setState(() {
      _lockedMac = mac;
      _lockDate = today;
    });
  }

  void _startServerDiscovery() async {
    // Local UDP Discovery Disabled in Global Mode
    _verifyServerStatus();
  }

  Future<void> _verifyServerStatus() async {
    if (_ipController.text.isEmpty) return;
    if (_isCheckingStatus) return;
    _isCheckingStatus = true;

    String url = _normalizeUrl(_ipController.text);

    debugPrint("HEALTH CHECK -> Pinging: $url");

    try {
      final response = await http
          .get(Uri.parse(url), headers: AppConfig.headers)
          .timeout(const Duration(seconds: 8));

      if (mounted) {
        setState(() {
          _isServerOnline = response.statusCode == 200;
          _discoveryStatus = _isServerOnline
              ? AppLocalizations.getString('status_global_online')
              : "${AppLocalizations.getString('status_global_error')} (${response.statusCode})";
        });
        debugPrint("HEALTH CHECK -> Result: ${response.statusCode}");
      }
    } catch (e) {
      debugPrint("HEALTH CHECK -> Failed: $e");
      if (mounted) {
        setState(() {
          _isServerOnline = false;
          _discoveryStatus = _userRole == 'admin'
              ? AppLocalizations.getString('status_global_offline')
              : AppLocalizations.getString('status_offline_user');
        });
      }
    } finally {
      _isCheckingStatus = false;
    }
  }

  Future<void> _probeTetheringGateways() async {
    try {
      // 1. Get current device network interfaces
      for (var interface in await NetworkInterface.list()) {
        for (var addr in interface.addresses) {
          if (addr.type == InternetAddressType.IPv4 && !addr.isLoopback) {
            String ip = addr.address;
            debugPrint("Probing subnet of: $ip");

            // 2. Identify subnet and try common host offsets
            // USB Tethering hosts are usually .1 or .129 or .100
            List<String> parts = ip.split('.');
            if (parts.length == 4) {
              String prefix = "${parts[0]}.${parts[1]}.${parts[2]}";
              List<String> targets = [
                "$prefix.1",
                "$prefix.129",
                "$prefix.100"
              ];

              for (String target in targets) {
                if (target == ip) continue; // Don't probe ourselves
                _tryConnectTo(target);
              }
            }
          }
        }
      }
    } catch (e) {
      debugPrint("Probe Error: $e");
    }
  }

  Future<void> _tryConnectTo(String ip) async {
    if (globalServerIp != null) return; // Already found

    try {
      String url = "http://$ip:8080";
      debugPrint("Smart Probe trying: $url");
      final response = await http.get(Uri.parse(url), headers: {
        "ngrok-skip-browser-warning": "true"
      }).timeout(const Duration(seconds: 2));

      if (response.statusCode >= 200 && response.statusCode < 500) {
        if (mounted && globalServerIp == null) {
          setState(() {
            globalServerIp = ip;
            globalServerPort = 8080;
            _ipController.text = globalServerIp!;
            _discoveryStatus = "Found via Smart-Probe";
          });
          _saveIp(globalServerIp!);
        }
      }
    } catch (e) {
      // Silent fail for probes
    }
  }

  @override
  void dispose() {
    _udpSocket?.close();
    super.dispose();
  }

  Future<void> _handleRefresh() async {
    setState(() {
      _discoveryStatus = AppLocalizations.getString('status_checking');
    });

    await _verifyServerStatus();

    // Explicitly Check Tunnel Status on Refresh (User Request)
    debugPrint(
        "REFRESH -> Pinging Tunnel Failover: ${AppConfig.DEFAULT_SERVER_URL}");
    try {
      await http
          .get(Uri.parse(AppConfig.DEFAULT_SERVER_URL),
              headers: AppConfig.headers)
          .timeout(const Duration(seconds: 10));
    } catch (e) {
      debugPrint("REFRESH -> Ngrok Failover Offline: $e");
    }

    // NEW: Check active device connection too
    await BridgeManager().checkLink();

    // Refresh BLE scan as well
    if (await _checkServices()) {
      try {
        if (FlutterBluePlus.isScanningNow) await FlutterBluePlus.stopScan();
        await FlutterBluePlus.startScan(timeout: const Duration(seconds: 3));
      } catch (e) {
        debugPrint("Refresh Scan Error: $e");
      }
    }
    await Future.delayed(const Duration(seconds: 1));
  }

  Future<bool> _checkServices() async {
    bool bleOn =
        await FlutterBluePlus.adapterState.first == BluetoothAdapterState.on;
    bool locOn = await Geolocator.isLocationServiceEnabled();

    if (!bleOn || !locOn) {
      if (mounted) _showServiceDialog(!bleOn, !locOn);
      return false;
    }
    return true;
  }

  void _showServiceDialog(bool bleOff, bool locOff) {
    showDialog(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(AppLocalizations.getString('services_off_title')),
        content: Text(AppLocalizations.getString('services_off_msg')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c),
            child: Text(AppLocalizations.getString('cancel')),
          ),
          if (bleOff)
            TextButton(
              onPressed: () async {
                Navigator.pop(c);
                try {
                  await FlutterBluePlus.turnOn();
                } catch (e) {
                  debugPrint("Could not turn on Bluetooth: $e");
                }
              },
              child: Text(AppLocalizations.getString('btn_enable_bt')),
            ),
          if (locOff)
            TextButton(
              onPressed: () {
                Navigator.pop(c);
                Geolocator.openLocationSettings();
              },
              child: Text(AppLocalizations.getString('btn_open_loc')),
            ),
        ],
      ),
    );
  }

  Future<void> _checkPermissions() async {
    if (Platform.isAndroid) {
      await [
        Permission.location,
        Permission.bluetooth,
        Permission.bluetoothScan,
        Permission.bluetoothConnect,
        Permission.notification,
      ].request();
    }
  }

  Future<void> _goToBridge(BluetoothDevice? device, {int? genInterval, int? sendInterval, int? abnormalCount, int? abnormalTime}) async {
    String input = _ipController.text.trim();
    if (input.isEmpty) return;

    // 1. Validation for Simulation
    if (device == null) {
      _saveIp(input);
      _performNavigation(null, input, genInterval: genInterval, sendInterval: sendInterval, abnormalCount: abnormalCount, abnormalTime: abnormalTime);
      return;
    }

    // 2. Proactive Server Health Check on Connect (User Request)
    await _verifyServerStatus();

    // 3. Real Connectivity Check
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Row(
            children: [
              SizedBox(
                  width: 20,
                  height: 20,
                  child: CircularProgressIndicator(
                      strokeWidth: 2, color: Colors.white)),
              SizedBox(width: 20),
              Text("Verifying Sensor Connection..."),
            ],
          ),
          duration: Duration(seconds: 10),
        ),
      );
    }

    try {
      // Attempt to connect with a strict timeout to verify hardware presence
      await device.connect(timeout: const Duration(seconds: 8)).catchError((e) {
        throw "Connection Timed Out. Is the sensor on?";
      });

      // Validating Service and Characteristic UUIDs to prevent unauthorized hardware
      List<BluetoothService> services = await device.discoverServices();
      bool isValidDevice = false;

      for (var s in services) {
        if (s.uuid.toString().toLowerCase() == BridgeManager.SERVICE_UUID.toLowerCase()) {
          for (var c in s.characteristics) {
            if (c.uuid.toString().toLowerCase() == BridgeManager.CHAR_UUID.toLowerCase()) {
              isValidDevice = true;
              break;
            }
          }
        }
        if (isValidDevice) break;
      }

      if (!isValidDevice) {
        await device.disconnect();
        throw "Wrong Device! The selected hardware does not match the authorized Spandan profile.";
      }

      if (mounted) {
        ScaffoldMessenger.of(context).clearSnackBars();
        _performNavigation(device, input, genInterval: genInterval, sendInterval: sendInterval, abnormalCount: abnormalCount, abnormalTime: abnormalTime);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).clearSnackBars();
        showDialog(
          context: context,
          builder: (c) => AlertDialog(
            title: const Text("Hardware Error"),
            content: Text(
                "Could not establish a stable link with the sensor.\n\nError: $e"),
            actions: [
              TextButton(
                  onPressed: () => Navigator.pop(c), child: const Text("OK"))
            ],
          ),
        );
      }
    }
  }

  void _performNavigation(BluetoothDevice? device, String input,
      {int? genInterval, int? sendInterval, int? abnormalCount, int? abnormalTime, int initialIndex = 0}) {
    String address = input;
    int port = 8080;

    if (input.contains(":") && !input.contains("://")) {
      final parts = input.split(":");
      address = parts[0];
      port = int.tryParse(parts[1]) ?? 8080;
    }

    _saveIp(input);

    Navigator.of(context).push(MaterialPageRoute(
      builder: (context) => DataBridgeScreen(
        device: device,
        serverIp: address,
        serverPort: port,
        sendingInterval: sendInterval ?? 30,
        simGenInterval: genInterval ?? 1,
        simAbnormalCount: abnormalCount ?? 0,
        simAbnormalTime: abnormalTime ?? 3,
        initialTabIndex: initialIndex,
        userRole: _userRole,
      ),
    ));
  }

  Widget _buildCompactVital(double value, String label, Color color, {int decimalPlaces = 1}) {
    return Column(
      children: [
        Text(value.toStringAsFixed(decimalPlaces),
            style: TextStyle(
                fontSize: 18, fontWeight: FontWeight.bold, color: color)),
        Text(label,
            style: const TextStyle(
                fontSize: 10, color: Colors.grey, fontWeight: FontWeight.bold)),
      ],
    );
  }

  Widget _buildSensorTriple(
      String label, double x, double y, double z, Color color) {
    return Column(
      children: [
        Text(label,
            style: const TextStyle(
                fontSize: 10,
                color: Colors.indigo,
                fontWeight: FontWeight.bold)),
        const SizedBox(height: 2),
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text("X:${x.toStringAsFixed(2)}",
                style: const TextStyle(fontSize: 10, color: Colors.black54)),
            const SizedBox(width: 4),
            Text("Y:${y.toStringAsFixed(2)}",
                style: const TextStyle(fontSize: 10, color: Colors.black54)),
            const SizedBox(width: 4),
            Text("Z:${z.toStringAsFixed(2)}",
                style: const TextStyle(fontSize: 10, color: Colors.black54)),
          ],
        )
      ],
    );
  }

  Widget _buildDetailValue(String label, String val) {
    return Column(
      children: [
        Text(val,
            style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.bold,
                color: Colors.blueGrey)),
        Text(label,
            style: const TextStyle(
                fontSize: 9, color: Colors.grey, fontWeight: FontWeight.bold)),
      ],
    );
  }

  Widget _buildDeviceStatusLine() {
    return ListenableBuilder(
      listenable: BridgeManager(),
      builder: (context, _) {
        final manager = BridgeManager();
        String statusKey = 'device_offline';
        MaterialColor statusColor = Colors.grey;

        if (manager.connectionStatus.toLowerCase().contains("reconnecting") ||
            manager.isReconnecting) {
          statusKey = 'device_reconnecting';
          statusColor = Colors.orange;
        } else if (manager.connectionStatus.toLowerCase().contains("lost") ||
            manager.connectionStatus.toLowerCase().contains("disconnected") ||
            manager.connectionStatus.toLowerCase().contains("timed out")) {
          statusKey = 'device_removed';
          statusColor = Colors.red;
        } else if (manager.connectionStatus.toLowerCase().contains("connected") ||
            manager.connectionStatus.toLowerCase().contains("linked") ||
            manager.connectionStatus.toLowerCase().contains("simulating") ||
            manager.isBridging) {
          statusKey = 'device_connected';
          statusColor = Colors.green;
        }

        return Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 16),
          decoration: BoxDecoration(
            color: statusColor.withValues(alpha: 0.12),
            border: Border(
                bottom: BorderSide(
                    color: statusColor.withValues(alpha: 0.4), width: 1.5)),
          ),
          child: Row(
            children: [
              Container(
                width: 12,
                height: 12,
                decoration:
                    BoxDecoration(shape: BoxShape.circle, color: statusColor),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  AppLocalizations.getString(statusKey),
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                      color: statusColor.shade900,
                      fontWeight: FontWeight.w900,
                      fontSize: 13),
                ),
              ),

              if (statusKey != 'device_connected') ...[
                const SizedBox(width: 10),
                TextButton.icon(
                  onPressed: _handleRefresh,
                  style: TextButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    backgroundColor: statusColor.shade900,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  icon: const Icon(Icons.refresh, size: 14),
                  label: const Text("Scan Now", style: TextStyle(fontSize: 11)),
                ),
              ],
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<String>(
      valueListenable: AppLocalizations.currentLanguage,
      builder: (context, lang, child) {
        return Scaffold(
          appBar: AppBar(
            title: Text(AppLocalizations.getString('scanner_title')),
            actions: [
              IconButton(
                icon: const Icon(Icons.sync),
                tooltip: "Scan for Sensors",
                onPressed: _handleRefresh,
              ),
              if (_userRole == 'admin')
                IconButton(
                  icon: const Icon(Icons.settings),
                  onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                          builder: (c) => const AdminSettingsScreen())),
                )
            ],
          ),
          drawer: Drawer(
            child: ListenableBuilder(
              listenable: BridgeManager(),
              builder: (context, child) {
                final manager = BridgeManager();
                return ListView(
                  padding: EdgeInsets.zero,
                  children: [
                    DrawerHeader(
                      decoration: const BoxDecoration(color: Colors.indigo),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          const Icon(Icons.account_circle,
                              size: 60, color: Colors.white),
                          const SizedBox(height: 10),
                          Text(
                              manager.officerName != "N/A"
                                  ? manager.officerName
                                  : AppLocalizations.getString('login_title'),
                              style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 18,
                                  fontWeight: FontWeight.bold)),
                          if (manager.deptID != "N/A")
                            Text(manager.deptID,
                                style: const TextStyle(
                                    color: Colors.white70, fontSize: 12)),
                        ],
                      ),
                    ),
                    ListTile(
                      leading: const Icon(Icons.person),
                      title: Text(AppLocalizations.getString('menu_profile')),
                      onTap: () {
                        Navigator.pop(context); // Close drawer
                        Navigator.push(
                            context,
                            MaterialPageRoute(
                                builder: (context) => const ProfileScreen()));
                      },
                    ),
                    ListTile(
                      leading: const Icon(Icons.notifications_active,
                          color: Colors.orange),
                      title: const Text("Personal Alerts Config"),
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(
                            context,
                            MaterialPageRoute(
                                builder: (context) =>
                                    const UserThresholdsScreen()));
                      },
                    ),
                    ListTile(
                      leading: const Icon(Icons.book),
                      title: Text(AppLocalizations.getString('menu_manual')),
                      onTap: () {
                        Navigator.pop(context); // Close drawer
                        Navigator.push(
                            context,
                            MaterialPageRoute(
                                builder: (context) =>
                                    const UserManualScreen()));
                      },
                    ),
                    ListTile(
                      leading: const Icon(Icons.school),
                      title: Text(AppLocalizations.getString('menu_training')),
                      onTap: () {
                        Navigator.pop(context); // Close drawer
                        Navigator.push(
                            context,
                            MaterialPageRoute(
                                builder: (context) =>
                                    const UserTrainingScreen()));
                      },
                    ),
                    ExpansionTile(
                      leading: const Icon(Icons.settings),
                      title: Text(AppLocalizations.getString('menu_settings')),
                      children: [
                        ListTile(
                          title: Text(AppLocalizations.getString('language')),
                          trailing: DropdownButton<String>(
                            value: lang,
                            underline: Container(),
                            items: const [
                              DropdownMenuItem(
                                  value: 'en', child: Text("English")),
                              DropdownMenuItem(
                                  value: 'gu', child: Text("ગુજરાતી")),
                            ],
                            onChanged: (val) async {
                              if (val != null) {
                                AppLocalizations.setLanguage(val);
                                // Refresh logic for language change
                                await _handleRefresh();
                              }
                            },
                          ),
                        )
                      ],
                    ),
                    if (_userRole == 'admin')
                      ListTile(
                        leading: const Icon(Icons.admin_panel_settings,
                            color: Colors.indigo),
                        title: Text(
                            AppLocalizations.getString('admin_config_title')),
                        onTap: () {
                          Navigator.pop(context);
                          Navigator.push(
                              context,
                              MaterialPageRoute(
                                  builder: (context) =>
                                      const AdminSettingsScreen()));
                        },
                      ),
                    ListTile(
                      leading: const Icon(Icons.help),
                      title: Text(AppLocalizations.getString('menu_help')),
                      onTap: () {
                        Navigator.pop(context);
                        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
                            content: Text(
                                AppLocalizations.getString('help_support'))));
                      },
                    ),
                    ListTile(
                      leading: const Icon(Icons.delete_sweep, color: Colors.orange),
                      title: const Text("Clear App Data / Cache"),
                      onTap: () {
                        Navigator.pop(context);
                        _showClearDataDialog(context);
                      },
                    ),
                    const Divider(),
                    ListTile(
                      leading: const Icon(Icons.logout, color: Colors.red),
                      title: Text(AppLocalizations.getString('menu_logout'),
                          style: TextStyle(color: Colors.red)),
                      onTap: () async {
                        // 1. Securely Wipe BridgeManager RAM + Disk
                        await BridgeManager().secureReset();

                        // 2. Invoke Background Service Cleanup
                        FlutterBackgroundService().invoke("logout");

                        // 3. Clear Login Preferences
                        final prefs = await SharedPreferences.getInstance();
                        await prefs.remove('is_logged_in');
                        await prefs
                            .remove('daily_summary_date'); // Reset Daily Check
                        await prefs
                            .remove('yesterday_samples'); // Reset Offline Calc

                        // Note: We keep 'server_ip' and 'server_port' for convenience

                        if (mounted) {
                          Navigator.of(context).pushNamedAndRemoveUntil(
                              '/login', (route) => false);
                        }
                      },
                    ),
                  ],
                ); // ListView
              }, // ListenableBuilder builder
            ), // ListenableBuilder
          ), // Drawer
          body: SafeArea(
            child: RefreshIndicator(
              onRefresh: _handleRefresh,
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                child: Column(
                  children: [
                    // Small Connection Status Line
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                          vertical: 8, horizontal: 16),
                      decoration: BoxDecoration(
                        color: _isServerOnline
                            ? Colors.green.shade50
                            : Colors.red.shade50,
                        border: Border(
                          bottom: BorderSide(
                            color: _isServerOnline
                                ? Colors.green.shade200
                                : Colors.red.shade200,
                            width: 1.5,
                          ),
                        ),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 12,
                            height: 12,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color:
                                  _isServerOnline ? Colors.green : Colors.red,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Text(
                            _isServerOnline
                                ? AppLocalizations.getString(
                                    'status_connected_line')
                                : AppLocalizations.getString(
                                    'status_disconnected_line'),
                            style: TextStyle(
                              color: _isServerOnline
                                  ? Colors.green.shade900
                                  : Colors.red.shade900,
                              fontWeight: FontWeight.w900,
                              fontSize: 13,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              _discoveryStatus,
                              textAlign: TextAlign.end,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: _isServerOnline
                                    ? Colors.blue.shade800
                                    : Colors.red.shade800,
                                fontSize: 12,
                                fontStyle: FontStyle.italic,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                          if (!_isServerOnline) ...[
                            const SizedBox(width: 8),
                            InkWell(
                              onTap: () => _showClearDataDialog(context),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  color: Colors.red.shade700,
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: const Text(
                                  "Clear Cache",
                                  style: TextStyle(
                                      color: Colors.white,
                                      fontSize: 10,
                                      fontWeight: FontWeight.bold),
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    _buildDeviceStatusLine(),
                    if (_userRole == 'admin')
                      Card(
                        elevation: 4,
                        margin: const EdgeInsets.symmetric(
                            horizontal: 16, vertical: 8),
                        shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(16)),
                        color: Colors.orange.shade50,
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            children: [
                              Text(AppLocalizations.getString('sim_mode'),
                                  style: const TextStyle(
                                      fontWeight: FontWeight.bold,
                                      color: Colors.orange)),
                              const SizedBox(height: 8),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.center,
                                      children: [
                                        const Text("Data Generation:", style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.orange)),
                                        DropdownButton<int>(
                                          value: _simGenInterval,
                                          items: List.generate(60, (index) {
                                            int sec = index + 1;
                                            return DropdownMenuItem(
                                              value: sec,
                                              child: Text("${sec}s"),
                                            );
                                          }),
                                          onChanged: (val) {
                                            if (val != null)
                                              setState(() => _simGenInterval = val);
                                          },
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.center,
                                      children: [
                                        const Text("Data Transmission:", style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.orange)),
                                        DropdownButton<int>(
                                          value: _simSendInterval,
                                          items: List.generate(60, (index) {
                                            int sec = index + 1;
                                            return DropdownMenuItem(
                                              value: sec,
                                              child: Text("${sec}s"),
                                            );
                                          }),
                                          onChanged: (val) {
                                            if (val != null)
                                              setState(() => _simSendInterval = val);
                                          },
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              const Divider(color: Colors.orangeAccent),
                              const SizedBox(height: 4),
                              const Text("Abnormal Events Injector:",
                                  style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.bold,
                                      color: Colors.deepOrange)),
                              const SizedBox(height: 4),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.center,
                                      children: [
                                        const Text("How Many Times:", style: TextStyle(fontSize: 10, color: Colors.deepOrange, fontWeight: FontWeight.bold)),
                                        DropdownButton<int>(
                                          value: _simAbnormalCount,
                                          items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((c) {
                                            return DropdownMenuItem(
                                              value: c,
                                              child: Text(c == 0 ? "Disabled" : "$c times"),
                                            );
                                          }).toList(),
                                          onChanged: (val) {
                                            if (val != null) {
                                              setState(() => _simAbnormalCount = val);
                                            }
                                          },
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.center,
                                      children: [
                                        const Text("In How Much Time:", style: TextStyle(fontSize: 10, color: Colors.deepOrange, fontWeight: FontWeight.bold)),
                                        DropdownButton<int>(
                                          value: _simAbnormalTime,
                                          items: [1, 2, 3, 4, 5, 10, 15, 20, 30].map((t) {
                                            return DropdownMenuItem(
                                              value: t,
                                              child: Text("$t min"),
                                            );
                                          }).toList(),
                                          onChanged: (val) {
                                            if (val != null) {
                                              setState(() => _simAbnormalTime = val);
                                            }
                                          },
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Builder(builder: (context) {
                                // Simulation strictly allowed for Admin 1111 or RA-0001 or EC-0001 or KP-001
                                bool isSimAuthorized = (_userRole == 'admin' &&
                                    (_loginId == "1111" || _loginId == "RA-0001" || _loginId == "EC-0001" || _loginId.toUpperCase() == "KP-001"));
                                bool simLocked = !isSimAuthorized ||
                                    (_isMacLockEnabled &&
                                        _lockedMac != null &&
                                        _lockedMac != "SIMULATED_PC_DEVICE");
                                return ElevatedButton.icon(
                                  icon: const Icon(Icons.computer),
                                  label: Text(simLocked
                                      ? AppLocalizations.getString('sim_locked')
                                      : AppLocalizations.getString(
                                          'start_sim')),
                                  style: ElevatedButton.styleFrom(
                                      backgroundColor: simLocked
                                          ? Colors.grey
                                          : Colors.orange,
                                      foregroundColor: Colors.white),
                                  onPressed: simLocked
                                      ? null
                                      : () async {
                                          if (await _checkServices()) {
                                            globalServerIp =
                                                _ipController.text.trim();
                                            _goToBridge(null,
                                                genInterval: _simGenInterval,
                                                sendInterval: _simSendInterval,
                                                abnormalCount: _simAbnormalCount,
                                                abnormalTime: _simAbnormalTime);
                                          }
                                        },
                                );
                              }),
                            ],
                          ),
                        ),
                      ),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      child: Card(
                        elevation: 0,
                        color: Colors.blue.shade50,
                        shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                            side: BorderSide(color: Colors.blue.shade100)),
                        child: Padding(
                          padding: const EdgeInsets.all(8.0),
                          child: Row(
                            children: [
                              const Icon(Icons.security, color: Colors.blue),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                        AppLocalizations.getString(
                                            'mac_lock_title'),
                                        style: const TextStyle(
                                            fontWeight: FontWeight.bold)),
                                    Text(
                                        "${_userRole.toUpperCase()} MODE | ${_lockedMac == null ? AppLocalizations.getString('status_unlocked') : "${AppLocalizations.getString('locked_to_label')}$_lockedMac"}",
                                        style: const TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.bold)),
                                  ],
                                ),
                              ),
                              if (_userRole == 'admin')
                                Switch(
                                  value: _isMacLockEnabled,
                                  onChanged: _toggleMacLock,
                                ),
                              if (_lockedMac != null &&
                                  (_isMacLockEnabled || _userRole == 'admin'))
                                IconButton(
                                  icon: const Icon(Icons.lock_open,
                                      color: Colors.red),
                                  onPressed: _clearLock,
                                  tooltip:
                                      AppLocalizations.getString('clear_lock'),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    if (_userRole == 'admin')
                      Padding(
                        padding: const EdgeInsets.all(12),
                        child: Card(
                          elevation: 0,
                          color: Colors.white,
                          shape: RoundedRectangleBorder(
                              side: BorderSide(color: Colors.grey.shade300),
                              borderRadius: BorderRadius.circular(12)),
                          child: Padding(
                            padding: const EdgeInsets.all(12),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                TextField(
                                  controller: _ipController,
                                  decoration: InputDecoration(
                                    prefixIcon: const Icon(Icons.cloud_sync),
                                    labelText: AppLocalizations.getString(
                                        'server_address'),
                                    hintText: AppLocalizations.getString(
                                        'server_hint'),
                                    border: OutlineInputBorder(
                                        borderRadius: BorderRadius.circular(8)),
                                    contentPadding: const EdgeInsets.symmetric(
                                        horizontal: 12),
                                    suffixIcon: IconButton(
                                      icon: const Icon(Icons.refresh, size: 18),
                                      onPressed: () {
                                        setState(() {
                                          globalServerIp = null;
                                          _discoveryStatus =
                                              AppLocalizations.getString(
                                                  'rescanning');
                                        });
                                        _udpSocket?.close();
                                        _startServerDiscovery();
                                      },
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    if (globalServerIp == null)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        child: Text(
                          "Global Mode: Ensure your phone has an active internet connection to reach the command center.",
                          style: TextStyle(
                              fontSize: 10,
                              color: Colors.blueGrey.withValues(alpha: 0.7),
                              fontStyle: FontStyle.italic),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    const Divider(),
                    // IMPROVED: Distinct Connected Devices HERO Section
                    StreamBuilder<List<BluetoothDevice>>(
                      stream: Stream.periodic(const Duration(seconds: 2))
                          .asyncMap((_) => FlutterBluePlus.connectedDevices),
                      builder: (context, snapshot) {
                        return ListenableBuilder(
                          listenable: BridgeManager(),
                          builder: (context, _) {
                            final manager = BridgeManager();
                            final devices = snapshot.data ?? [];

                            // Show HERO header if:
                            // 1. A real BLE device is actively connected
                            // 2. We are actively bridging/simulating (admins only)
                            // 3. We have recent history to show (admins only)
                            // 4. We are currently syncing profile
                            if (devices.isEmpty &&
                                !manager.isBridging &&
                                manager.hrHistory.isEmpty &&
                                !manager.isRefreshing &&
                                (_userRole != 'user' && _userRole != 'admin'))
                              return const SizedBox();

                            final displayDevice = manager.activeDevice ??
                                (devices.isNotEmpty ? devices.first : null);

                            // Specific labels for Simulation mode, Last Session, or Syncing
                            String displayName = manager.historicalDateLabel ??
                                displayDevice?.platformName ??
                                (manager.isBridging
                                    ? AppLocalizations.getString(
                                        'virtual_simulator')
                                    : (manager.isRefreshing
                                        ? AppLocalizations.getString(
                                            'syncing_label')
                                        : (manager.hrHistory.isNotEmpty
                                            ? AppLocalizations.getString(
                                                'last_session_log')
                                            : AppLocalizations.getString(
                                                'monitoring_dashboard'))));

                            if (displayName.isEmpty)
                              displayName =
                                  AppLocalizations.getString('scanner_title');

                            String displayId = displayDevice?.remoteId
                                    .toString() ??
                                (manager.isBridging
                                    ? "SIM-ID-ACTIVE"
                                    : (manager.isRefreshing
                                        ? AppLocalizations.getString(
                                            'fetching_from_server')
                                        : (manager.historicalDateLabel != null
                                            ? AppLocalizations.getString(
                                                'archived_data')
                                            : (manager.hrHistory.isNotEmpty
                                                ? AppLocalizations.getString(
                                                    'archived_data')
                                                : ""))));

                            return Container(
                              margin: const EdgeInsets.all(16),
                              padding: const EdgeInsets.all(16),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(20),
                                boxShadow: [
                                  BoxShadow(
                                      color: Colors.black.withValues(alpha: 0.08),
                                      blurRadius: 10,
                                      offset: const Offset(0, 4))
                                ],
                                border: Border.all(
                                    color: manager.healthColor.withValues(alpha: 0.3),
                                    width: 1.5),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Expanded(
                                                  child: Text(displayName,
                                                      maxLines: 1,
                                                      overflow:
                                                          TextOverflow.ellipsis,
                                                      style: const TextStyle(
                                                          fontWeight:
                                                              FontWeight.bold,
                                                          fontSize: 18)),
                                                ),
                                                if (manager.activeDevice !=
                                                        null ||
                                                    manager.isBridging) ...[
                                                  (() {
                                                    final isLost = manager.connectionStatus.toLowerCase().contains("lost") ||
                                                        manager.connectionStatus.toLowerCase().contains("disconnected") ||
                                                        manager.connectionStatus.toLowerCase().contains("timed out") ||
                                                        manager.isReconnecting;
                                                    return Container(
                                                      padding: const EdgeInsets
                                                          .symmetric(
                                                          horizontal: 8,
                                                          vertical: 2),
                                                      decoration: BoxDecoration(
                                                          color: isLost
                                                              ? Colors.red.shade600
                                                              : Colors.green.shade600,
                                                          borderRadius:
                                                              BorderRadius
                                                                  .circular(12)),
                                                      child: Text(
                                                          isLost ? "LINK LOST" : "ACTIVE LINK",
                                                          style: const TextStyle(
                                                              color: Colors.white,
                                                              fontSize: 9,
                                                              fontWeight:
                                                                  FontWeight
                                                                      .bold)),
                                                    );
                                                  })()
                                                ],
                                              ],
                                            ),
                                            if (manager.aiCondition.isNotEmpty)
                                              Text("AI: " + manager.aiCondition,
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  style: TextStyle(
                                                      fontSize: 12,
                                                      fontWeight:
                                                          FontWeight.bold,
                                                      color: Colors
                                                          .indigo.shade800)),
                                            if (displayId.isNotEmpty)
                                              Text(displayId,
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  style: const TextStyle(
                                                      fontSize: 10,
                                                      color: Colors.grey)),
                                          ],
                                        ),
                                      ),

                                    ],
                                  ),
                                  const Divider(height: 16),
                                  // Time Window Selector for Home Graph
                                  Row(
                                    children: [
                                      Expanded(
                                        child: SingleChildScrollView(
                                          scrollDirection: Axis.horizontal,
                                          child: Padding(
                                            padding: const EdgeInsets.only(
                                                bottom: 12),
                                            child: SegmentedButton<String>(
                                              showSelectedIcon: false,
                                              style: SegmentedButton.styleFrom(
                                                visualDensity:
                                                    VisualDensity.compact,
                                                selectedBackgroundColor:
                                                    Colors.indigo,
                                                selectedForegroundColor:
                                                    Colors.white,
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                        horizontal: 10),
                                                textStyle: const TextStyle(
                                                    fontSize: 9,
                                                    fontWeight:
                                                        FontWeight.bold),
                                              ),
                                              segments: [
                                                ButtonSegment(
                                                    value: '10m',
                                                    label: Text(AppLocalizations
                                                        .getString(
                                                            'scale_10m'))),
                                                ButtonSegment(
                                                    value: '30m',
                                                    label: Text(AppLocalizations
                                                        .getString(
                                                            'scale_30m'))),
                                                ButtonSegment(
                                                    value: '1h',
                                                    label: Text(AppLocalizations
                                                        .getString(
                                                            'scale_1h'))),
                                                ButtonSegment(
                                                    value: '24h',
                                                    label: Text(AppLocalizations
                                                        .getString(
                                                            'scale_1d'))),
                                              ],
                                              selected: {
                                                manager.selectedTimeWindow
                                              },
                                              onSelectionChanged:
                                                  (Set<String> newSelection) {
                                                manager.setTimeWindow(
                                                    newSelection.first);
                                              },
                                            ),
                                          ),
                                        ),
                                      ),
                                      IconButton(
                                        icon: const Icon(Icons.calendar_month,
                                            color: Colors.indigo),
                                        tooltip: "Select Historical Day",
                                        onPressed: () async {
                                          final DateTime? picked =
                                              await showDatePicker(
                                            context: context,
                                            initialDate: DateTime.now(),
                                            firstDate: DateTime(2025),
                                            lastDate: DateTime.now(),
                                          );
                                          if (picked != null) {
                                            String dateStr =
                                                DateFormat('yyyy-MM-dd')
                                                    .format(picked);
                                            manager.recoverServerData(
                                                date: dateStr);
                                          }
                                        },
                                      ),
                                    ],
                                  ),
                                  // Live Graph in Home Page
                                  Container(
                                    height: 140,
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 4, vertical: 8),
                                    decoration: BoxDecoration(
                                      color: Colors.grey.shade50,
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(
                                          color: Colors.grey.shade200),
                                    ),
                                    child: LayoutBuilder(
                                      builder: (context, constraints) {
                                        return GestureDetector(
                                          onPanUpdate: (details) =>
                                              manager.updateSelection(
                                                  details.localPosition.dx,
                                                  details.localPosition.dy,
                                                  constraints.maxWidth),
                                          onPanEnd: (_) =>
                                              manager.clearSelection(),
                                          onTapDown: (details) =>
                                              manager.onGraphTap(
                                                  details.localPosition.dx,
                                                  details.localPosition.dy,
                                                  constraints.maxWidth),
                                          onTapCancel: () =>
                                              manager.clearSelection(),
                                          child: CustomPaint(
                                            size: Size.infinite,
                                            painter: SparklinePainter(
                                              times: List<DateTime>.from(manager
                                                  .filteredHistory['times']!),
                                              battHistory: List<double>.from(
                                                  manager.filteredHistory[
                                                      'batt']!),
                                              selectionX: manager.selectionX,
                                              selectionY: manager.selectionY,
                                              selectionIndex:
                                                  manager.selectionIndex,
                                              series: [
                                                GraphSeries(
                                                    data: List<double>.from(
                                                        manager.filteredHistory[
                                                            'hr']!),
                                                    color: Colors.teal,
                                                    min: 25,
                                                    max: 115,
                                                    type: 'hr'),
                                                GraphSeries(
                                                    data: List<double>.from(
                                                        manager.filteredHistory[
                                                            'spo2']!),
                                                    color: Colors.blue,
                                                    min: 25,
                                                    max: 115, type: 'spo2'),
                                                GraphSeries(
                                                    data: List<
                                                            double>.from(manager
                                                                .filteredHistory[
                                                            'temp']!)
                                                        .map((t) => manager
                                                            .convertTemp(t))
                                                        .toList(),
                                                    color: Colors.purple,
                                                    min: 25,
                                                    max: 115, type: 'temp'),
                                              ],
                                            ),
                                          ),
                                        );
                                      },
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  SizedBox(
                                    width: double.infinity,
                                    child: Wrap(
                                      alignment: WrapAlignment.center,
                                      spacing: 16,
                                      runSpacing: 12,
                                      children: [
                                        _buildCompactVital(
                                            manager.currentHr,
                                            AppLocalizations.getString(
                                                'hr_label'),
                                            ThresholdService().getVitalColor('hr', manager.currentHr, Colors.teal),
                                            decimalPlaces: 0),
                                        _buildCompactVital(
                                            manager.currentSpo2,
                                            AppLocalizations.getString(
                                                'spo2_label'),
                                            ThresholdService().getVitalColor('spo2', manager.currentSpo2, Colors.blue),
                                            decimalPlaces: 0),
                                        _buildCompactVital(
                                            manager.convertTemp(
                                                manager.currentTemp),
                                            AppLocalizations.getString(
                                                'temp_label'),
                                            ThresholdService().getVitalColor('temp', manager.currentTemp, Colors.purple),
                                            decimalPlaces: 1),
                                      ],
                                    ),
                                  ),


                                  Row(
                                    children: [
                                      Expanded(
                                        child: OutlinedButton.icon(
                                          icon: const Icon(Icons.fullscreen,
                                              size: 18),
                                          label: Text(
                                              AppLocalizations.getString(
                                                  'btn_fullscreen')),
                                          style: OutlinedButton.styleFrom(
                                            foregroundColor: Colors.indigo,
                                            side: const BorderSide(
                                                color: Colors.indigo),
                                            padding: const EdgeInsets.symmetric(
                                                vertical: 12),
                                            shape: RoundedRectangleBorder(
                                                borderRadius:
                                                    BorderRadius.circular(12)),
                                          ),
                                          onPressed: () => _performNavigation(
                                              displayDevice,
                                              manager.serverIp,
                                              sendInterval: manager.sendingInterval,
                                              initialIndex: 1),
                                        ),
                                      ),
                                      if (_userRole == 'admin') ...[
                                        const SizedBox(width: 8),
                                        Expanded(
                                          child: ElevatedButton.icon(
                                            icon: Icon(
                                                manager.isBridging
                                                    ? Icons.stop_circle
                                                    : Icons.play_circle_filled,
                                                size: 20),
                                            label: Text(manager.isBridging
                                                ? AppLocalizations.getString(
                                                    'btn_stop')
                                                : AppLocalizations.getString(
                                                    'btn_start')),
                                            style: ElevatedButton.styleFrom(
                                              backgroundColor:
                                                  manager.isBridging
                                                      ? Colors.red.shade600
                                                      : Colors.green.shade600,
                                              foregroundColor: Colors.white,
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                      vertical: 12),
                                              shape: RoundedRectangleBorder(
                                                  borderRadius:
                                                      BorderRadius.circular(
                                                          12)),
                                              elevation: 2,
                                            ),
                                            onPressed: () {
                                              if (manager.isBridging) {
                                                manager.stop();
                                              } else {
                                                _goToBridge(displayDevice);
                                              }
                                            },
                                          ),
                                        ),
                                      ],
                                    ],
                                  ),
                                ],
                              ),
                            );
                          },
                        );
                      },
                    ),
                    const Divider(),
                    ListenableBuilder(
                      listenable: BridgeManager(),
                      builder: (context, _) {
                        final manager = BridgeManager();
                        final isConnectionLost = manager.connectionStatus.toLowerCase().contains("lost") ||
                            manager.connectionStatus.toLowerCase().contains("disconnected") ||
                            manager.connectionStatus.toLowerCase().contains("timed out") ||
                            manager.isReconnecting;

                        if ((manager.isBridging ||
                                manager.activeDevice != null) &&
                            !isConnectionLost) return const SizedBox();

                        return Column(
                          children: [
                            Padding(
                              padding: const EdgeInsets.all(16.0),
                              child: ElevatedButton(
                                onPressed: () async {
                                  if (await _checkServices()) {
                                    try {
                                      if (FlutterBluePlus.isScanningNow) {
                                        await FlutterBluePlus.stopScan();
                                      }
                                      await Future.delayed(
                                          const Duration(milliseconds: 500));
                                      await FlutterBluePlus.startScan(
                                          timeout: const Duration(seconds: 4));
                                    } catch (e) {
                                      debugPrint("Scan Error: $e");
                                    }
                                  }
                                },
                                child: Text(
                                    AppLocalizations.getString('start_scan')),
                              ),
                            ),
                            StreamBuilder<List<ScanResult>>(
                              stream: FlutterBluePlus.scanResults,
                              builder: (context, snapshot) {
                                if (!snapshot.hasData) return const SizedBox();
                                final results = snapshot.data!.where((r) {
                                  String name = r.device.platformName;
                                  if (name.isEmpty)
                                    name = r.advertisementData.localName;
                                  return name.isNotEmpty;
                                }).toList();
                                results
                                    .sort((a, b) => b.rssi.compareTo(a.rssi));
                                return Column(
                                  children: results.map((r) {
                                    String name = r.device.platformName;
                                    if (name.isEmpty)
                                      name = r.advertisementData.localName;
                                    if (name.isEmpty) name = "Unknown Device";

                                    bool isLocked = _isMacLockEnabled &&
                                        _lockedMac != null &&
                                        _lockedMac !=
                                            r.device.remoteId.toString();

                                    return Card(
                                      margin: const EdgeInsets.symmetric(
                                          horizontal: 12, vertical: 4),
                                      color: isLocked
                                          ? Colors.grey.shade200
                                          : Colors.white,
                                      child: ListTile(
                                        leading: Icon(Icons.bluetooth,
                                            color: isLocked
                                                ? Colors.grey
                                                : Colors.blue),
                                        title: Text(name),
                                        subtitle: Text(
                                            "${r.device.remoteId}\nRSSI: ${r.rssi}"),
                                        trailing: ElevatedButton(
                                          onPressed: isLocked
                                              ? null
                                              : () async {
                                                  if (await _checkServices()) {
                                                    await FlutterBluePlus
                                                        .stopScan();
                                                    await _lockDevice(r
                                                        .device.remoteId
                                                        .toString());
                                                    _goToBridge(r.device);
                                                  }
                                                },
                                          child: Text(isLocked
                                              ? AppLocalizations.getString(
                                                  'device_locked_btn')
                                              : AppLocalizations.getString(
                                                  'connect_btn')),
                                        ),
                                      ),
                                    );
                                  }).toList(),
                                );
                              },
                            ),
                          ],
                        );
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

// SCREEN 2: DATA BRIDGE
// ----------------------------------------------------------------------
class DataBridgeScreen extends StatefulWidget {
  final BluetoothDevice? device;
  final String serverIp;
  final int serverPort;
  final int sendingInterval;
  final int simGenInterval;
  final int simAbnormalCount;
  final int simAbnormalTime;
  final int initialTabIndex;
  final String userRole;
  const DataBridgeScreen({
    Key? key,
    required this.device,
    required this.serverIp,
    required this.serverPort,
    required this.sendingInterval,
    this.simGenInterval = 1,
    this.simAbnormalCount = 0,
    this.simAbnormalTime = 3,
    this.initialTabIndex = 0,
    this.userRole = 'user',
  }) : super(key: key);

  @override
  _DataBridgeScreenState createState() => _DataBridgeScreenState();
}

class _DataBridgeScreenState extends State<DataBridgeScreen> {
  @override
  void initState() {
    super.initState();
    _initBridge();
  }

  Future<void> _initBridge() async {
    await _loadProfileToManager();

    final manager = BridgeManager();
    if (!manager.isBridging) {
      manager.start(widget.device, widget.serverIp, widget.serverPort,
          widget.simGenInterval, sendInterval: widget.sendingInterval,
          abnormalCount: widget.simAbnormalCount, abnormalTime: widget.simAbnormalTime);
    }
  }

  Future<void> _loadProfileToManager() async {
    // Moved directly to BridgeManager.start() for safety.
  }

  void _showFullScreen(BuildContext context, BridgeManager manager) {
    showGeneralDialog(
      context: context,
      barrierColor: Colors.black,
      barrierDismissible: false,
      pageBuilder: (context, anim1, anim2) {
        return Scaffold(
          backgroundColor: Colors.black,
          appBar: AppBar(
            backgroundColor: Colors.black,
            foregroundColor: Colors.white,
            title: Text(AppLocalizations.getString('vitals_view_label')),
            leading: IconButton(
                icon: const Icon(Icons.close),
                onPressed: () => Navigator.pop(context)),
          ),
          body: ListenableBuilder(
            listenable: manager,
            builder: (context, _) => SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 40),
              child: Column(
                children: [
                  // Time Window Selector Row (Full Screen)
                  Row(
                    children: [
                      Expanded(
                        child: SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 24),
                            child: SegmentedButton<String>(
                              showSelectedIcon: false,
                              style: SegmentedButton.styleFrom(
                                visualDensity: VisualDensity.compact,
                                selectedBackgroundColor: Colors.indigo,
                                selectedForegroundColor: Colors.white,
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 8),
                                textStyle: const TextStyle(
                                    fontSize: 10, fontWeight: FontWeight.bold),
                              ),
                              segments: [
                                ButtonSegment(
                                    value: '10m',
                                    label: Text(AppLocalizations.getString(
                                        'scale_10m'))),
                                ButtonSegment(
                                    value: '30m',
                                    label: Text(AppLocalizations.getString(
                                        'scale_30m'))),
                                ButtonSegment(
                                    value: '1h',
                                    label: Text(AppLocalizations.getString(
                                        'scale_1h'))),
                                ButtonSegment(
                                    value: '24h',
                                    label: Text(AppLocalizations.getString(
                                        'scale_1d'))),
                              ],
                              selected: {manager.selectedTimeWindow},
                              onSelectionChanged: (Set<String> newSelection) {
                                manager.setTimeWindow(newSelection.first);
                              },
                            ),
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.only(bottom: 24),
                        child: IconButton(
                          icon: const Icon(Icons.calendar_month,
                              color: Colors.indigo),
                          onPressed: () async {
                            final picked = await showDatePicker(
                              context: context,
                              initialDate: DateTime.now(),
                              firstDate: DateTime(2025),
                              lastDate: DateTime.now(),
                            );
                            if (picked != null) {
                              manager.recoverServerData(
                                  date:
                                      DateFormat('yyyy-MM-dd').format(picked));
                            }
                          },
                        ),
                      ),
                    ],
                  ),
                  SizedBox(
                    height: 300,
                    child: LayoutBuilder(builder: (context, constraints) {
                      return GestureDetector(
                        onPanUpdate: (details) => manager.updateSelection(
                            details.localPosition.dx,
                            details.localPosition.dy,
                            constraints.maxWidth),
                        onPanEnd: (_) => manager.clearSelection(),
                        onTapDown: (details) => manager.onGraphTap(
                            details.localPosition.dx,
                            details.localPosition.dy,
                            constraints.maxWidth),
                        onTapCancel: () => manager.clearSelection(),
                        child: CustomPaint(
                          size: Size.infinite,
                          painter: SparklinePainter(
                            times: List<DateTime>.from(
                                manager.filteredHistory['times']!),
                            battHistory: List<double>.from(
                                manager.filteredHistory['batt']!),
                            selectionX: manager.selectionX,
                            selectionY: manager.selectionY,
                            selectionIndex: manager.selectionIndex,
                            series: [
                              GraphSeries(
                                  data: List<double>.from(
                                      manager.filteredHistory['hr']!),
                                  color: Colors.teal,
                                  min: 25,
                                  max: 115, type: 'hr'),
                              GraphSeries(
                                  data: List<double>.from(
                                      manager.filteredHistory['spo2']!),
                                  color: Colors.blue,
                                  min: 25,
                                  max: 115, type: 'spo2'),
                              GraphSeries(
                                  data: List<double>.from(
                                          manager.filteredHistory['temp']!)
                                      .map((t) => manager.convertTemp(t))
                                      .toList(),
                                  color: Colors.purple,
                                  min: 25,
                                  max: 115, type: 'temp'),
                            ],
                          ),
                        ),
                      );
                    }),
                  ),
                  const SizedBox(height: 60),
                  Wrap(
                    alignment: WrapAlignment.spaceEvenly,
                    spacing: 20,
                    runSpacing: 20,
                    children: [
                      _buildCompactVital(manager.currentHr,
                          AppLocalizations.getString('hr_label'), ThresholdService().getVitalColor('hr', manager.currentHr, Colors.teal), decimalPlaces: 0),
                      _buildCompactVital(
                          manager.currentSpo2,
                          AppLocalizations.getString('spo2_label'),
                          ThresholdService().getVitalColor('spo2', manager.currentSpo2, Colors.blue),
                          decimalPlaces: 0),
                      _buildCompactVital(
                          manager.convertTemp(manager.currentTemp),
                          AppLocalizations.getString('temp_label'),
                          ThresholdService().getVitalColor('temp', manager.currentTemp, Colors.purple),
                          decimalPlaces: 1),
                    ],
                  ),

                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: [
                      _buildDetailValue("Voltage",
                          "${manager.currentBatV.toStringAsFixed(2)}V"),
                      _buildDetailValue(
                          "ADC Raw", manager.currentBatAdc.toStringAsFixed(0)),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildLargeSensorTriple(
      String label, double x, double y, double z, Color color) {
    return Column(
      children: [
        Text(label,
            style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.bold,
                color: color,
                letterSpacing: 1.2)),
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceAround,
          children: [
            _buildAxisVal("X", x, color),
            _buildAxisVal("Y", y, color),
            _buildAxisVal("Z", z, color),
          ],
        ),
      ],
    );
  }

  Widget _buildAxisVal(String axis, double val, Color color) {
    return Column(
      children: [
        Text(axis, style: const TextStyle(fontSize: 10, color: Colors.grey)),
        Text(val.toStringAsFixed(3),
            style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: color.withValues(alpha: 0.8))),
      ],
    );
  }

  Widget _buildDetailValue(String label, String val) {
    return Column(
      children: [
        Text(label, style: const TextStyle(fontSize: 10, color: Colors.grey)),
        Text(val,
            style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: Colors.blueGrey)),
      ],
    );
  }



  Widget _buildCompactVital(double value, String label, Color color, {int decimalPlaces = 1}) {
    return Column(
      children: [
        Text(value.toStringAsFixed(decimalPlaces),
            style: TextStyle(
                fontSize: 28, fontWeight: FontWeight.bold, color: color)),
        Text(label,
            style: const TextStyle(
                fontSize: 14, color: Colors.grey, fontWeight: FontWeight.bold)),
      ],
    );
  }

  @override
  void dispose() {
    super.dispose();
  }



  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
        listenable: BridgeManager(),
        builder: (context, _) {
          final manager = BridgeManager();
          bool isUser = widget.userRole == 'user';

          // Simplified content for normal users (Only Graph + Vitals)
          Widget monitorContent = SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              children: [
                if (manager.offlinePacketCount > 0) ...[
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(
                        horizontal: 12, vertical: 12),
                    margin: const EdgeInsets.only(bottom: 24),
                    decoration: BoxDecoration(
                        color: Colors.orange.shade100,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: Colors.orange.shade300)),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.cloud_off,
                            size: 18, color: Colors.orange),
                        const SizedBox(width: 8),
                        Text(
                            "${AppLocalizations.getString('offline_save_label')}: ${manager.offlinePacketCount} ${AppLocalizations.getString('pending_label')}",
                            style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.bold,
                                color: Colors.orange)),
                      ],
                    ),
                  ),
                ],
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      boxShadow: [
                        BoxShadow(color: Colors.black12, blurRadius: 4)
                      ]),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(AppLocalizations.getString('vitals_view_label'),
                              style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.bold,
                                  color: Colors.blueGrey)),
                          // Temp Unit Toggle
                          Container(
                            height: 32,
                            child: SegmentedButton<String>(
                              showSelectedIcon: false,
                              style: SegmentedButton.styleFrom(
                                visualDensity: VisualDensity.compact,
                                selectedBackgroundColor: Colors.indigo,
                                selectedForegroundColor: Colors.white,
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 12),
                                textStyle: const TextStyle(
                                    fontSize: 10, fontWeight: FontWeight.bold),
                              ),
                              segments: const [
                                ButtonSegment(value: 'C', label: Text("°C")),
                                ButtonSegment(value: 'F', label: Text("°F")),
                              ],
                              selected: {manager.tempUnit},
                              onSelectionChanged: (Set<String> newSelection) {
                                manager.setTempUnit(newSelection.first);
                              },
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      // Time Window Selector Row
                      Row(
                        children: [
                          Expanded(
                            child: SingleChildScrollView(
                              scrollDirection: Axis.horizontal,
                              child: SegmentedButton<String>(
                                showSelectedIcon:
                                    false, // Prevents text shifting
                                style: SegmentedButton.styleFrom(
                                  visualDensity: VisualDensity.compact,
                                  selectedBackgroundColor: Colors.indigo,
                                  selectedForegroundColor: Colors.white,
                                  padding:
                                      const EdgeInsets.symmetric(horizontal: 8),
                                  textStyle: const TextStyle(
                                      fontSize: 10,
                                      fontWeight: FontWeight.bold),
                                ),
                                segments: [
                                  ButtonSegment(
                                      value: '10m',
                                      label: Text(AppLocalizations.getString(
                                          'scale_10m'))),
                                  ButtonSegment(
                                      value: '30m',
                                      label: Text(AppLocalizations.getString(
                                          'scale_30m'))),
                                  ButtonSegment(
                                      value: '1h',
                                      label: Text(AppLocalizations.getString(
                                          'scale_1h'))),
                                  ButtonSegment(
                                      value: '24h',
                                      label: Text(AppLocalizations.getString(
                                          'scale_1d'))),
                                ],
                                selected: {manager.selectedTimeWindow},
                                onSelectionChanged: (Set<String> newSelection) {
                                  manager.setTimeWindow(newSelection.first);
                                },
                              ),
                            ),
                          ),
                          IconButton(
                            icon: const Icon(Icons.calendar_month,
                                color: Colors.indigo),
                            onPressed: () async {
                              final picked = await showDatePicker(
                                context: context,
                                initialDate: DateTime.now(),
                                firstDate: DateTime(2025),
                                lastDate: DateTime.now(),
                              );
                              if (picked != null) {
                                manager.recoverServerData(
                                    date: DateFormat('yyyy-MM-dd')
                                        .format(picked));
                              }
                            },
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      SizedBox(
                        height: 180,
                        child: LayoutBuilder(
                          builder: (context, constraints) {
                            final filtered = manager.filteredHistory;
                            final fTimes =
                                List<DateTime>.from(filtered['times']!);
                            final fBatt = List<double>.from(filtered['batt']!);
                            final fHr = List<double>.from(filtered['hr']!);
                            final fSpo2 = List<double>.from(filtered['spo2']!);
                            final fTemp = List<double>.from(filtered['temp']!);

                            return GestureDetector(
                              onPanUpdate: (details) {
                                manager.updateSelection(
                                    details.localPosition.dx,
                                    details.localPosition.dy,
                                    constraints.maxWidth);
                              },
                              onPanEnd: (_) => manager.clearSelection(),
                              onTapDown: (details) {
                                manager.onGraphTap(
                                    details.localPosition.dx,
                                    details.localPosition.dy,
                                    constraints.maxWidth);
                              },
                              onTapCancel: () => manager.clearSelection(),
                              child: CustomPaint(
                                  size: Size.infinite,
                                  painter: SparklinePainter(
                                      times: fTimes,
                                      battHistory: fBatt,
                                      selectionX: manager.selectionX,
                                      selectionY: manager.selectionY,
                                      selectionIndex: manager.selectionIndex,
                                      series: [
                                        GraphSeries(
                                            data: fHr,
                                            color: Colors.teal,
                                            min: 25,
                                            max: 115, type: 'hr'),
                                        GraphSeries(
                                            data: fSpo2,
                                            color: Colors.blue,
                                            min: 25,
                                            max: 115, type: 'spo2'),
                                        GraphSeries(
                                          data: fTemp
                                              .map(
                                                  (t) => manager.convertTemp(t))
                                              .toList(),
                                          color: Colors.purple,
                                          min: 25,
                                          max: 115, type: 'temp',
                                        ),
                                      ])),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  _buildLegendItem(
                      AppLocalizations.getString('hr_label'), Colors.teal),
                  const SizedBox(width: 8),
                  _buildLegendItem(
                      AppLocalizations.getString('spo2_label'), Colors.blue),
                  const SizedBox(width: 8),
                  _buildLegendItem(
                      AppLocalizations.getString('temp_label'), Colors.purple),
                ]),
                const SizedBox(height: 24),
                _buildVitalCard(
                    AppLocalizations.getString('hr_label'),
                    "${manager.currentHr.toStringAsFixed(0)} BPM",
                    Icons.favorite,
                    ThresholdService().getVitalColor('hr', manager.currentHr, Colors.teal)),
                const SizedBox(height: 16),
                _buildVitalCard(
                    AppLocalizations.getString('spo2_label'),
                    "${manager.currentSpo2.toStringAsFixed(0)} %",
                    Icons.shutter_speed,
                    ThresholdService().getVitalColor('spo2', manager.currentSpo2, Colors.blue)),
                const SizedBox(height: 16),
                _buildVitalCard(
                    AppLocalizations.getString('temp_label'),
                    "${manager.convertTemp(manager.currentTemp).toStringAsFixed(1)} °${manager.tempUnit}",
                    Icons.thermostat,
                    ThresholdService().getVitalColor('temp', manager.currentTemp, Colors.purple)),
                const SizedBox(height: 16),
                if (manager.aiCondition.isNotEmpty)
                  _buildVitalCard(
                      AppLocalizations.getString('ai_analysis_label'),
                      manager.aiCondition,
                      Icons.psychology,
                      Colors.purple),


              ],
            ),
          );

          return Scaffold(
            appBar: AppBar(
              title: Text(AppLocalizations.getString('vitals_view_label')),
            ),
            body: SafeArea(
              bottom: true,
              child: (!manager.isBridging && manager.connectionStatus.contains("Invalid Device"))
                  ? Center(
                      child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                          const Icon(Icons.gpp_bad,
                              size: 48, color: Colors.grey),
                          const SizedBox(height: 16),
                          Text(
                              AppLocalizations.getString(
                                  'monitor_disabled_invalid'),
                              style: const TextStyle(
                                  fontWeight: FontWeight.bold))
                        ]))
                  : monitorContent,
            ),
          );
        });
  }

  Widget _buildVitalCard(
      String label, String value, IconData icon, Color color) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(
              color: Colors.black12, blurRadius: 4, offset: const Offset(0, 2))
        ],
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
                color: color.withValues(alpha: 0.1), shape: BoxShape.circle),
            child: Icon(icon, color: color, size: 30),
          ),
          const SizedBox(width: 20),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label,
                    style: const TextStyle(
                        fontSize: 14,
                        color: Colors.blueGrey,
                        fontWeight: FontWeight.w500)),
                Text(value,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: color)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLegendItem(String label, Color color) {
    return Row(children: [
      Container(width: 10, height: 10, color: color),
      const SizedBox(width: 4),
      Text(label,
          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
    ]);
  }
}
