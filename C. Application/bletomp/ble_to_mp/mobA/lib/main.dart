import 'dart:io';
import 'dart:ui' as ui;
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
import 'profile_screen.dart';
import 'login_screen.dart';
import 'threshold_service.dart';
import 'admin_settings_screen.dart';
import 'user_thresholds_screen.dart';
import 'package:vibration/vibration.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeService();
  await AppLocalizations.loadLanguage();
  await ThresholdService().init();
  
  final prefs = await SharedPreferences.getInstance();
  final bool isLoggedIn = prefs.getBool('is_logged_in') ?? false;
  
  // Load local history into BridgeManager before app starts
  await BridgeManager().loadLocalHistory();
  
  // Request Battery Optimization Exemption
  if (Platform.isAndroid) {
    await Permission.ignoreBatteryOptimizations.request();
  }

  runApp(MyApp(isLoggedIn: isLoggedIn));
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
      initialNotificationTitle: 'Police Data Hub',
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
  String? bgDeviceName;
  bool _isBgProcessing = false; // Re-entrancy guard

  // --- PERSISTENT OFFLINE QUEUE (Disk + RAM) ---
  List<Map<String, dynamic>> offlineQueue = [];
  
  final prefs = await SharedPreferences.getInstance();
  
  // --- PERSISTENT OFFLINE STORAGE (File-based for scalability) ---
  Future<File> _getOfflineFile() async {
    final directory = await getApplicationSupportDirectory();
    return File('${directory.path}/bg_data_queue.jsonl');
  }

  Future<void> _appendToOfflineFile(Map<String, dynamic> packet) async {
    try {
      final file = await _getOfflineFile();
      // Keep file size in check (approx last 2000 packets)
      if (await file.exists()) {
        final stat = await file.stat();
        if (stat.size > 10 * 1024 * 1024) { // 10MB limit
           final lines = await file.readAsLines();
           if (lines.length > 1000) {
             await file.writeAsString(lines.skip(500).join("\n") + "\n");
           }
        }
      }
      await file.writeAsString(jsonEncode(packet) + "\n", mode: FileMode.append);
    } catch (e) {
      debugPrint("[BG-BRIDGE] File Save Error: $e");
    }
  }

  Future<List<Map<String, dynamic>>> _loadQueueFromFile() async {
    try {
      final file = await _getOfflineFile();
      if (!await file.exists()) return [];
      final lines = await file.readAsLines();
      return lines
          .where((l) => l.trim().isNotEmpty)
          .map((l) => Map<String, dynamic>.from(jsonDecode(l)))
          .toList();
    } catch (e) {
      return [];
    }
  }

  Future<void> _saveQueueToFile(List<Map<String, dynamic>> queue) async {
    try {
      final file = await _getOfflineFile();
      if (queue.isEmpty) {
        if (await file.exists()) await file.delete();
      } else {
        final content = queue.map((e) => jsonEncode(e)).join("\n") + "\n";
        await file.writeAsString(content);
      }
    } catch (e) {}
  }


  // Load last known server details for immediate offline fallback
  bgServerIp = prefs.getString('server_ip');
  bgServerPort = prefs.getInt('server_port') ?? 8080;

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
      // Reload queue from file to ensure we have latest
      offlineQueue = await _loadQueueFromFile();
      
      // Sync status to UI
      service.invoke('queueStatus', {'length': offlineQueue.length});

      if (offlineQueue.isEmpty) { _isBgProcessing = false; return; }
      if (bgServerIp == null || bgServerIp!.isEmpty) { _isBgProcessing = false; return; }

      debugPrint("[BG-BRIDGE] Sync Attempt | Pending: ${offlineQueue.length}");

      final packet = offlineQueue.first;
      bool success = await _sendPacket(service, packet, bgServerIp!, bgServerPort);
      
      if (success) {
        offlineQueue.removeAt(0);
        await _saveQueueToFile(offlineQueue);
        
        // Update UI
        service.invoke('queueStatus', {'length': offlineQueue.length});

        if (offlineQueue.isNotEmpty) {
          Future.delayed(const Duration(milliseconds: 500), () => processQueue());
        } else {
             service.invoke('updateNotification', {
                'title': 'Police Protection Sync',
                'content': 'All Buffers Cleared ✅'
             });
        }
      } else {
        if (service is AndroidServiceInstance) {
          service.setForegroundNotificationInfo(
            title: "Offline Mode (Saving Local)",
            content: "Buffering... (${offlineQueue.length} packets on Disk)"
          );
        }
      }
    } catch (e) {
      debugPrint("[BG-BRIDGE] Queue Error: $e");
    } finally {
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
          service.setForegroundNotificationInfo(
            title: "Police Data Hub",
            content: "🛡️ Always-On Protection | ${DateFormat('HH:mm').format(DateTime.now())}",
          );
        }
      }
    });
  }
  startHeartbeat(60); // Initial Eco mode

  // Connectivity Watchdog: Periodically try to flush queue if it has data
  Timer.periodic(const Duration(seconds: 30), (timer) {
    if (offlineQueue.isNotEmpty && bgServerIp != null && bgServerIp!.isNotEmpty) {
      debugPrint("[BG-WATCHDOG] Attempting background sync for ${offlineQueue.length} items...");
      processQueue();
    }
  });

  // Listen for Start/Stop commands from UI
  service.on('startBridging').listen((event) {
    bgIsBridging = true;
    bgServerIp = event?['serverIp'];
    bgServerPort = event?['serverPort'] ?? 8080;
    bgSessionId = event?['sessionId'];
    String? deviceId = event?['deviceId']; // null means simulation
    bgDeviceName = event?['deviceName'];
    String role = event?['officerInfo']?['role'] ?? 'user';
    
    bgSampleBuffer.clear();
    bgDataTimer?.cancel();
    bgSendTimer?.cancel();
    bgBleSub?.cancel();
    bgDevice?.disconnect();
    bgDevice = null;

    startHeartbeat(10); // Performance mode

    int simIntervalSec = event?['interval'] ?? 1;
    if (simIntervalSec < 1) simIntervalSec = 1; 

    if (deviceId == null && role == 'admin') {
      // High-Fidelity Background Simulation Loop
      int bgSimCount = 0;
      int nextHrCrisis = 10;
      int nextSpo2Crisis = 25;
      int nextTempCrisis = 40;
      int hrCrisisRem = 0;
      int spo2CrisisRem = 0;
      int tempCrisisRem = 0;

      bgDataTimer = Timer.periodic(Duration(seconds: simIntervalSec), (timer) {
        if (!bgIsBridging) { timer.cancel(); return; }
        bgSimCount++;

        double hr = 72 + Random().nextDouble() * 8;
        double spo2 = 97 + Random().nextDouble() * 2;
        double temp = 36.6 + (Random().nextDouble() - 0.5) * 0.4;
        double batt = (100.0 - (bgSimCount % 20)).toDouble(); // Background sim battery

        // HR Crisis
        if (bgSimCount >= nextHrCrisis) {
          hrCrisisRem = 3 + Random().nextInt(5);
          nextHrCrisis = bgSimCount + 20 + Random().nextInt(20);
        }
        if (hrCrisisRem > 0) {
          hr = Random().nextBool() ? (135 + Random().nextDouble() * 25) : (40 + Random().nextDouble() * 10);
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
          temp = Random().nextBool() ? (39.2 + Random().nextDouble() * 2) : (34.0 + Random().nextDouble() * 1.5);
          tempCrisisRem--;
        }

        String ts = (DateTime.now().millisecondsSinceEpoch).toString();
        String sample = "$ts,${hr.toStringAsFixed(1)},${spo2.toStringAsFixed(1)},0,0,0,0,0,0,${temp.toStringAsFixed(1)}";
        bgSampleBuffer.add(sample);
        
        // HEARTBEAT LOG
        debugPrint("[BG-BRIDGE] Simulation Pulse -> Buffer: ${bgSampleBuffer.length}");
        
        service.invoke('vitalsUpdate', {
          'hr': hr, 'spo2': spo2, 'temp': temp, 'battery': batt, 'sample': sample, 
          'count': bgSampleBuffer.length,
          'status': 'Simulating Active...'
        });
      });
    } else if (deviceId != null) {
      // REAL BLE BACKGROUND CONNECTION
      debugPrint("[BG-BRIDGE] Initializing Background BLE for $deviceId");
      bgDevice = BluetoothDevice.fromId(deviceId);
      
      void maintainBle() async {
        if (!bgIsBridging || bgDevice == null) return;
        try {
           await bgDevice!.connect(timeout: const Duration(seconds: 10), autoConnect: false);
           final services = await bgDevice!.discoverServices();
           for (var s in services) {
             for (var c in s.characteristics) {
               if (c.uuid.toString().toLowerCase().contains("beb5483e-36e1-4688-b7f5-ea07361b26a8")) {
                 final canWrite = c.properties.write || c.properties.writeWithoutResponse;
                 if (canWrite) {
                   try {
                     bool noResp = !c.properties.write && c.properties.writeWithoutResponse;
                     String token = _getDailyToken();
                     await c.write(utf8.encode("AUTH:$token"), withoutResponse: noResp);
                     await Future.delayed(const Duration(milliseconds: 150));
                     final now = DateTime.now();
                     final epochSec = now.toUtc().millisecondsSinceEpoch ~/ 1000;
                     final offsetMin = now.timeZoneOffset.inMinutes;
                     await c.write(utf8.encode("TIME:$epochSec,$offsetMin"), withoutResponse: noResp);
                     debugPrint("[BG-BRIDGE] Time synced to watch: TIME:$epochSec,$offsetMin");
                   } catch (e) {
                     debugPrint("[BG-BRIDGE] Handshake/Time Sync Write Error: $e");
                   }
                 }
                 await c.setNotifyValue(true);
                 bgBleSub?.cancel();
                 bgBleSub = c.lastValueStream.listen((data) {
                    if (data.isNotEmpty) {
                      String raw = String.fromCharCodes(data);
                      for (var sub in raw.split(';')) {
                        if (sub.isEmpty) continue;
                        bgSampleBuffer.add(sub);
                        
                         // Robust Parse for notification/UI updates
                         double bHr = 0.0, bSpo2 = 0.0, bTemp = 0.0, bBatt = 0.0;
                         bool bParsed = false;
                         
                         if (sub.toLowerCase().contains("hr:") || sub.toLowerCase().contains("spo2:")) {
                           final kvPairs = sub.split(RegExp(r'[,;]'));
                           for (var kv in kvPairs) {
                             final s = kv.split(':');
                             if (s.length >= 2) {
                               final val = double.tryParse(s[s.length-1].replaceAll(RegExp(r'[^0-9.]'), '')) ?? 0.0;
                               if (s[0].toLowerCase().contains("hr")) bHr = val;
                               else if (s[0].toLowerCase().contains("spo2")) bSpo2 = val;
                               else if (s[0].toLowerCase().contains("batt") || s[0].toLowerCase().contains("battery")) bBatt = val;
                               else if (s[0].toLowerCase().contains("temp")) bTemp = val;
                             }
                           }
                           bParsed = bHr > 0 || bSpo2 > 0 || bTemp > 0;
                         } else {
                           final bParts = sub.split(',');
                           List<double> bVals = [];
                           for (var bp in bParts) {
                             double? bv = double.tryParse(bp.replaceAll(RegExp(r'[^0-9.]'), ''));
                             if (bv != null) bVals.add(bv);
                           }
                           if (bVals.length >= 11) { bHr = bVals[1]; bSpo2 = bVals[2]; bTemp = bVals[9]; bBatt = bVals[10]; bParsed = true; }
                           else if (bVals.length >= 10) { bHr = bVals[1]; bSpo2 = bVals[2]; bTemp = bVals[9]; bParsed = true; }
                           else if (bVals.length == 5) { bHr = bVals[3]; bSpo2 = bVals[4]; bParsed = true; }
                           else if (bVals.length == 4) { bHr = bVals[1]; bSpo2 = bVals[2]; bTemp = bVals[3]; bParsed = true; }
                           else if (bVals.length == 3) { bHr = bVals[0]; bSpo2 = bVals[1]; bTemp = bVals[2]; bParsed = true; }
                         }

                         bool bIsBuffered = sub.toUpperCase().contains("BUF=1") || sub.toUpperCase().contains("BUF:1");
                         if (bParsed && !bIsBuffered) {
                           service.invoke('vitalsUpdate', {
                             'hr': bHr, 'spo2': bSpo2, 'temp': bTemp, 'battery': bBatt,
                             'sample': sub, 'count': bgSampleBuffer.length,
                             'status': 'Connected (Background)'
                           });
                         }
                      }
                    }
                 });
               }
             }
           }
        } catch (e) {
          debugPrint("[BG-BRIDGE] BLE Connect Error: $e");
          if (bgIsBridging) Future.delayed(const Duration(seconds: 15), maintainBle);
        }
      }
      maintainBle();
    }

    // DYNAMIC TRANSMISSION TIMER based on user request
    int sendIntervalMs = 10500; // Default (for 5s or others)
    if (simIntervalSec == 5) {
      sendIntervalMs = 10500;
    } else if (simIntervalSec == 10 || simIntervalSec == 15) {
      sendIntervalMs = 30500;
    } else if (simIntervalSec == 30) {
      sendIntervalMs = 60500;
    }

    bgSendTimer = Timer.periodic(Duration(milliseconds: sendIntervalMs), (timer) {
      if (!bgIsBridging || bgSampleBuffer.isEmpty) return;
      
      List<String> batch = List.from(bgSampleBuffer);
      bgSampleBuffer.clear();
      
      // Notify UI that buffer is cleared/dispatched
      service.invoke('vitalsUpdate', {
        'count': 0
      });
      
      // Perform HTTP send from background
      // Build Packet (Timestamped NOW) & Add to Queue
      if (bgServerIp != null) {
         _buildBackgroundPacket(batch, bgSessionId!, event?['officerInfo'], deviceId, bgDeviceName).then((packet) async {
            // Live attempt
            bool success = await _sendPacket(service, packet, bgServerIp!, bgServerPort);
            if (!success) {
               await _appendToOfflineFile(packet);
            }
            processQueue(); 
         });
      } else {
         debugPrint("[BG-BRIDGE] Buffering Skipped: No Server Context");
      }
    });

    // Handle initial queue flush if we just started and have data
    if (offlineQueue.isNotEmpty) processQueue();
  });

  service.on('stopBridging').listen((event) {
    bgIsBridging = false;
    bgDataTimer?.cancel();
    bgSendTimer?.cancel();
    bgBleSub?.cancel();
    bgDevice?.disconnect();
    bgDevice = null;
    startHeartbeat(60); // Eco mode
  });

  service.on('logout').listen((event) {
    debugPrint("[BG-BRIDGE] SECURE LOGOUT TRIGGERED");
    bgIsBridging = false;
    bgDataTimer?.cancel();
    bgSendTimer?.cancel();
    bgBleSub?.cancel();
    bgDevice?.disconnect();
    bgDevice = null;
    
    // Clear Offline Queue
    offlineQueue.clear();
    _saveQueueToFile([]);
    
    // Clear Notification
    if (service is AndroidServiceInstance) {
      service.setForegroundNotificationInfo(
        title: "Police Data Hub",
        content: "Logged Out | Device Secure 🔒"
      );
    }
  });

  // Listener for live data from UI (if UI is alive, it feeds the background buffer)
  service.on('feedData').listen((event) {
    if (bgIsBridging && event != null) {
      bgSampleBuffer.add(event['sample']);
      // Sync count back to UI
      service.invoke('vitalsUpdate', {
        'count': bgSampleBuffer.length
      });
    }
  });

  service.on('updateNotification').listen((event) {
    if (service is AndroidServiceInstance) {
      service.setForegroundNotificationInfo(
        title: event?['title'] ?? "Police BLE Bridge",
        content: event?['content'] ?? "Active",
      );
    }
  });
  
  // Final initial check for background sync
  if (offlineQueue.isNotEmpty) processQueue();
  
  return true;
}

String _getDailyToken() {
  return "14182800";
}

// Helper for Background HTTP Send

// --- BACKGROUND QUEUE & SENDING LOGIC ---

Future<Map<String, dynamic>> _buildBackgroundPacket(List<String> samples, String sid, Map? info, String? deviceId, String? deviceName) async {
  double lat = 0.0, lng = 0.0, alt = 0.0;
  try {
    // Use High Accuracy for precise GNSS Altitude
    Position? pos = await Geolocator.getCurrentPosition(
      desiredAccuracy: LocationAccuracy.high
    ).timeout(const Duration(seconds: 5), onTimeout: () => Geolocator.getLastKnownPosition().then((v) => v!));
    
    lat = pos.latitude;
    lng = pos.longitude;
    alt = pos.altitude;
  } catch (e) {}

  int userId = info?['user_id'] ?? 0;
  if (userId == 0) {
    try {
      final prefs = await SharedPreferences.getInstance();
      userId = prefs.getInt('user_id') ?? 0;
    } catch (_) {}
  }

  String authToken = info?['auth_token'] ?? "";
  if (authToken.isEmpty) {
    try {
      final prefs = await SharedPreferences.getInstance();
      authToken = prefs.getString('auth_token') ?? "";
    } catch (_) {}
  }

  Map<String, dynamic> packet = {
    "user_id": userId,
    "session_id": sid,
    "officer_name": info?['name'] ?? "Unknown",
    "dept_id": info?['dept_id'] ?? "Unknown",
    "phone": info?['phone'] ?? "N/A",
    "address": info?['address'] ?? "N/A",
    "verified_login_id": info?['verified_login_id'] ?? "N/A",
    "service_uuid": info?['service_uuid'] ?? "4fafc201-1fb5-459e-8fcc-c5c9c331914b",
    "char_uuid": info?['char_uuid'] ?? "beb5483e-36e1-4688-b7f5-ea07361b26a8",
    "timestamp": DateTime.now().toUtc().toIso8601String(),
    "location": {"lat": lat, "lng": lng, "alt": alt},
    "ble_samples": samples,
    "auth_token": authToken,
    "background_mode": true
  };

  if (deviceId != null && deviceId.isNotEmpty) {
    packet["mac_address"] = deviceId;
    final devName = deviceName ?? info?['device_name'];
    if (devName != null && devName.toString().isNotEmpty && devName.toString() != "Unknown") {
      packet["device_name"] = devName;
    }
  }

  // Parse and add vitals to the root level
  if (samples.isNotEmpty) {
    try {
      final latest = BridgeManager.unifiedParse(samples.last);
      if (latest['hr'] != null && latest['hr'] != 0) packet['pulse'] = latest['hr']?.round();
      if (latest['spo2'] != null && latest['spo2'] != 0) packet['spo2'] = latest['spo2']?.round();
      if (latest['temp'] != null && latest['temp'] != 0) packet['temperature'] = latest['temp'];
      if (latest['batt'] != null && latest['batt'] != 0) packet['battery'] = latest['batt']?.round();
      if (latest['ir'] != null && latest['ir'] != 0) packet['ir'] = latest['ir'];
      if (latest['red'] != null && latest['red'] != 0) packet['red'] = latest['red'];
    } catch (e) {
      // Ignored
    }
  }

  return packet;
}

Future<bool> _sendPacket(ServiceInstance service, Map<String, dynamic> packet, String ip, int port) async {
  if (ip.isEmpty) return false;
  
  try {
    String url = ip;
    if (url.contains('ngrok') || url.contains('loca.lt') || url.contains('.lt')) {
      url = url.replaceAll(RegExp(r'http://'), 'https://');
      if (!url.startsWith('https')) url = 'https://$url';
      url = url.replaceAll(':8080', '').replaceAll(':443', '');
    } else if (!url.startsWith('http')) {
      url = 'http://$url:$port';
    }

    if (url.endsWith('/')) {
      url = url.substring(0, url.length - 1);
    }
    if (!url.endsWith('/api/health/ingest')) {
      url = "$url/api/health/ingest";
    }

    final authHeaders = await AppConfig.getAuthenticatedHeaders();
    final response = await http.post(
      Uri.parse(url), 
      body: jsonEncode(packet), 
      headers: authHeaders
    ).timeout(const Duration(seconds: 15));

    if (response.statusCode == 200) {
      List samples = packet['ble_samples'] ?? [];
      service.invoke('updateNotification', {
        'title': 'Police Protection Sync',
        'content': 'Data Sent | ${samples.length} samples'
      });
      service.invoke('batchSent', packet);
      return true;
    } else {
      debugPrint("[BG-BRIDGE] Send Failed: ${response.statusCode}");
      return false;
    }
  } catch (e) {
    debugPrint("[BG-BRIDGE] Network Error: $e");
    return false;
  }
}

@pragma('vm:entry-point')
bool onIosBackground(ServiceInstance service) {
  WidgetsFlutterBinding.ensureInitialized();
  return true;
}

final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

class MyApp extends StatelessWidget {
  final bool isLoggedIn;
  const MyApp({super.key, required this.isLoggedIn});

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
          initialRoute: isLoggedIn ? '/home' : '/login',
          routes: {
            '/login': (context) => const LoginScreen(),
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
  static Map<String, dynamic> unifiedParse(String sample) {
    Map<String, dynamic> result = {};
    final clean = sample.trim();
    if (clean.isEmpty) return result;
    
    if (clean.toLowerCase().contains("hr:") || clean.toLowerCase().contains("spo2:") ||
        clean.toLowerCase().contains("hr=") || clean.toLowerCase().contains("spo2=")) {
      final pairs = clean.split(RegExp(r'[,;|]'));
      for (var p in pairs) {
        final kv = p.split(RegExp(r'[:=]'));
        if (kv.length >= 2) {
          final key = kv[0].trim().toLowerCase();
          final val = double.tryParse(kv[kv.length - 1].replaceAll(RegExp(r'[^0-9.]'), '')) ?? 0.0;
          if (key.contains("hr")) result['hr'] = val;
          else if (key.contains("spo2")) result['spo2'] = val;
          else if (key.contains("batt") || key.contains("battery")) result['batt'] = val;
          else if (key.contains("temp") || key.contains("objt")) result['temp'] = val;
          else if (key.contains("ir")) result['ir'] = val;
          else if (key.contains("red")) result['red'] = val;
        }
      }
    } else {
      final parts = clean.split(clean.contains(';') ? ';' : ',');
      List<double> vals = [];
      for (var p in parts) {
        double? v = double.tryParse(p.replaceAll(RegExp(r'[^0-9.]'), ''));
        if (v != null) vals.add(v);
      }
      if (vals.length >= 11) {
        result['hr'] = vals[1]; result['spo2'] = vals[2]; result['temp'] = vals[9]; result['batt'] = vals[10];
      } else if (vals.length >= 10) {
        result['hr'] = vals[1]; result['spo2'] = vals[2]; result['temp'] = vals[9];
      } else if (vals.length == 5) {
        result['ir'] = vals[1]; result['red'] = vals[2]; result['hr'] = vals[3]; result['spo2'] = vals[4];
      }
    }
    return result;
  }
  static final BridgeManager _instance = BridgeManager._internal();
  factory BridgeManager() => _instance;
  BridgeManager._internal() {
    // Listen for background vitals to keep UI updated (especially for simulation)
    FlutterBackgroundService().on('vitalsUpdate').listen((event) {
      if (event != null) {
        if (event['hr'] != null) {
          updateLiveVitals(
            (event['hr'] as num).toDouble(),
            (event['spo2'] as num).toDouble(),
            (event['temp'] as num).toDouble(),
            (event['battery'] as num?)?.toDouble() ?? 0.0
          );
        }
        if (event['status'] != null) {
           connectionStatus = event['status'];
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
  }

  bool isBridging = false;
  String connectionStatus = "Stopped";
  bool isServerOnline = false;
  bool _isRefreshing = false;
  BluetoothDevice? activeDevice;
  String? sessionId;
  String lastSyncTime = "";
  int sendingInterval = 30;
  String serverIp = AppConfig.DEFAULT_SERVER_URL;
  int serverPort = 8080;
  String tempUnit = "C"; // 'C' or 'F'

  // Officer Info (Actual data from Login)
  int userId = 0;
  String? authToken;
  String officerName = "N/A";
  String deptID = "N/A";
  String phoneNumber = "N/A";
  String officerAddress = "N/A";
  String verifiedLoginID = "N/A";

  // E2EE Configuration (Shared with Dashboard)
  final _encryptionKey = enc.Key.fromUtf8('POLICE_DATA_HUB_SECURE_KEY_12345');
  final _encryptionIv = enc.IV.fromUtf8('PDH_SECURE_IV_12'); // 16 bytes IV

  // Data State
  double currentHr = 0.0, currentSpo2 = 0.0, currentTemp = 0.0, currentBattery = 0.0;
  double? startBattery;
  bool isCharging = false;
  double batteryVoltage = 0.0;
  String healthStatus = "Healthy";
  Color healthColor = Colors.green;
  Color get batteryColor => isCharging ? Colors.teal : (currentBattery < 20 ? Colors.red : Colors.green);
  final List<double> hrHistory = [];
  final List<double> spo2History = [];
  final List<double> tempHistory = [];
  final List<double> battHistory = [];
  final List<DateTime> timeHistory = [];
  final List<String> sampleBuffer = [];
  final List<Map<String, dynamic>> sendHistory = [];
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

  static const int maxGraphPoints = 60;

  // Touch Interaction State
  double? selectionX;
  double? selectionY;
  int? selectionIndex;

  void updateSelection(double localX, double localY, double widgetWidth) {
    if (timeHistory.isEmpty) return;
    selectionX = localX;
    selectionY = localY;
    double ratio = localX / widgetWidth;
    selectionIndex = (ratio * (timeHistory.length - 1)).round().clamp(0, timeHistory.length - 1);
    notifyListeners();
  }

  void clearSelection() {
    selectionX = null;
    selectionY = null;
    selectionIndex = null;
    notifyListeners();
  }

  // UUID CONSTANTS
  static const String SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
  static const String CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8";
  static const String _secretToken = "POLICE_SECRET_789";

  Future<void> start(BluetoothDevice? device, String ip, int port, int interval) async {
    if (isBridging && activeDevice?.remoteId == device?.remoteId) return; 
    
    stop(); // Reset

    await refreshProfile();
    
    debugPrint("BridgeManager -> Starting with ID: $verifiedLoginID, Phone: $phoneNumber");
    
    activeDevice = device;
    
    // Safety check for empty IP
    String targetIp = ip.trim();
    if (targetIp.isEmpty || targetIp == "Searching...") {
      targetIp = globalServerIp ?? AppConfig.DEFAULT_SERVER_URL;
    }
    
    serverIp = targetIp;
    serverPort = port;
    sendingInterval = interval;
    
    // Check if user is trying to simulate but role is 'user'
    final prefs = await SharedPreferences.getInstance();
    final userRole = prefs.getString('user_role') ?? 'user';
    if (device == null && userRole == 'user') {
      debugPrint("Simulation blocked for real user.");
      return; 
    }

    isBridging = true;
    final stamp = DateTime.now().toUtc().toIso8601String().replaceAll(RegExp(r'[-:.TZ]'), '');
    final deviceMac = (device?.remoteId.toString() ?? 'nodev').replaceAll(':', '').toUpperCase();
    sessionId = 'sess_${deviceMac}_${userId}_$stamp';
    if (device == null) {
      connectionStatus = "Simulating Active...";
    } else {
      connectionStatus = "Connecting...";
      _startRealBleBridge();
    }
    notifyListeners();

    // Signal Background Service to take over persistence
    FlutterBackgroundService().invoke("startBridging", {
      "serverIp": targetIp,
      "serverPort": port,
      "sessionId": sessionId,
      "deviceId": device?.remoteId.toString(),
      "deviceName": (device?.platformName != null && device!.platformName.isNotEmpty) ? device.platformName : device?.advName,
      "interval": interval, // Pass simulation interval (usually in ms)
      "officerInfo": {
        "user_id": userId,
        "name": officerName,
        "phone": phoneNumber,
        "dept_id": deptID,
        "address": officerAddress,
        "verified_login_id": verifiedLoginID,
        "service_uuid": SERVICE_UUID,
        "char_uuid": CHAR_UUID,
        "auth_token": authToken ?? _getDailyToken(),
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
      recoverServerData();
    }

    FlutterBackgroundService().invoke("triggerSync"); // Immediate check on start
    _dailySummaryCheck(); // Check if we need to send yesterday's summary
    notifyListeners();
  }

  void _startSimulationLoop() {
    _simCount = 0;
    _nextHrCrisisAt = 5 + Random().nextInt(10);
    _nextSpo2CrisisAt = 15 + Random().nextInt(10);
    _nextTempCrisisAt = 30 + Random().nextInt(10);
    
    _hrCrisisRemaining = 0;
    _spo2CrisisRemaining = 0;
    _tempCrisisRemaining = 0;
    
    simulationTimer = Timer.periodic(Duration(seconds: sendingInterval), (timer) {
      if (!isBridging) { timer.cancel(); return; }
      _simCount++;
      
      int currentMs = DateTime.now().millisecondsSinceEpoch - _startMs;
      
      // Default Base Values (Healthy)
      double hr = 72 + Random().nextDouble() * 8;
      double spo2 = 97 + Random().nextDouble() * 2;
      double temp = 36.6 + (Random().nextDouble() - 0.5) * 0.4;
      double batt = (100.0 - (_simCount % 20)).toDouble(); 
      
      // --- INDEPENDENT CRISIS LOGIC ---

      // 1. Heart Rate Crisis
      if (_simCount >= _nextHrCrisisAt) {
        _hrCrisisRemaining = 3 + Random().nextInt(5); // Lasts 3-7 samples
        _nextHrCrisisAt = _simCount + 20 + Random().nextInt(20); // Next in 20-40 samples
        debugPrint("[SIM] HR Crisis Started for $_hrCrisisRemaining samples");
      }
      if (_hrCrisisRemaining > 0) {
        bool isHigh = Random().nextBool();
        hr = isHigh ? (135 + Random().nextDouble() * 25) : (40 + Random().nextDouble() * 10);
        _hrCrisisRemaining--;
      }

      // 2. SpO2 Crisis
      if (_simCount >= _nextSpo2CrisisAt) {
        _spo2CrisisRemaining = 4 + Random().nextInt(6); // Lasts 4-10 samples
        _nextSpo2CrisisAt = _simCount + 30 + Random().nextInt(30); 
        debugPrint("[SIM] SpO2 Drop Started for $_spo2CrisisRemaining samples");
      }
      if (_spo2CrisisRemaining > 0) {
        spo2 = 82 + Random().nextDouble() * 8; // Deep drop
        _spo2CrisisRemaining--;
      }

      // 3. Temp Crisis
      if (_simCount >= _nextTempCrisisAt) {
        _tempCrisisRemaining = 10 + Random().nextInt(10); // Fever lasts longer
        _nextTempCrisisAt = _simCount + 50 + Random().nextInt(50);
        debugPrint("[SIM] Temp Spike Started for $_tempCrisisRemaining samples");
      }
      if (_tempCrisisRemaining > 0) {
        bool isHigh = Random().nextBool();
        temp = isHigh ? (39.2 + Random().nextDouble() * 2) : (34.0 + Random().nextDouble() * 1.5);
        _tempCrisisRemaining--;
      }

      String sample = "${currentMs},${hr.toStringAsFixed(1)},${spo2.toStringAsFixed(1)},0,0,0,0,0,0,${temp.toStringAsFixed(1)},${batt.toStringAsFixed(0)}";
      updateLiveVitals(hr, spo2, temp, batt);
      collectSample(sample);
    });
  }

  Future<void> _startRealBleBridge() async {
    try {
      debugPrint("Real Bridge -> Connecting to ${activeDevice!.remoteId}");
      
      // Cleanup previous subscriptions to prevent memory leaks during reconnection loops
      bleSubscription?.cancel();
      connectionSubscription?.cancel();

      await activeDevice!.connect(timeout: const Duration(seconds: 10), autoConnect: false);
      
      // Request larger MTU for batch frames
      try {
        if (Platform.isAndroid) await activeDevice!.requestMtu(512);
      } catch (e) {
        debugPrint("MTU Request Error: $e");
      }

      connectionSubscription = activeDevice!.connectionState.listen((state) {
        if (state == BluetoothConnectionState.disconnected && isBridging && !isReconnecting) {
          _handleDisconnection();
        }
      });
      
      bool validServiceFound = false;
      List<BluetoothService> services = await activeDevice!.discoverServices();
      for (var s in services) {
        for (var c in s.characteristics) {
          // Only subscribe to the specific Data Characteristic
          if (c.uuid.toString().toLowerCase().contains(CHAR_UUID.toLowerCase())) {
            validServiceFound = true;
            debugPrint("Real Bridge -> Found Data Characteristic. Subscribing...");
            
            // Handshake & Clock Sync
            final canWrite = c.properties.write || c.properties.writeWithoutResponse;
            if (canWrite) {
              try {
                bool noResp = !c.properties.write && c.properties.writeWithoutResponse;
                String token = _getDailyToken();
                await c.write(utf8.encode("AUTH:$token"), withoutResponse: noResp);
                debugPrint("Real Bridge -> Sent Handshake: AUTH:$token");
                await Future.delayed(const Duration(milliseconds: 150));
                
                final now = DateTime.now();
                final epochSec = now.toUtc().millisecondsSinceEpoch ~/ 1000;
                final offsetMin = now.timeZoneOffset.inMinutes;
                await c.write(utf8.encode("TIME:$epochSec,$offsetMin"), withoutResponse: noResp);
                debugPrint("Real Bridge -> Sent Clock Sync: TIME:$epochSec,$offsetMin");
              } catch (e) {
                debugPrint("Handshake/Time Sync Write Error: $e");
              }
            }

            await c.setNotifyValue(true);
            bleSubscription = c.lastValueStream.listen((data) {
              if (data.isNotEmpty) {
                String raw = String.fromCharCodes(data);
                
                // --- INTENTIONAL DISCONNECT DETECTOR ---
                if (raw.toUpperCase().contains("DISCONNECT") || raw.toUpperCase().contains("SHUTDOWN")) {
                   debugPrint("Real Bridge -> Received Intentional Disconnect Command from Device.");
                   ThresholdService().showSystemNotification("Device Disconnected", "The sensor unit has deliberately closed the connection.", isCritical: false);
                   stop();
                   return;
                }

                if (raw.contains(';')) {
                   raw.split(';').forEach((s) { if(s.isNotEmpty) collectSample(s); });
                } else {
                  collectSample(raw);
                }
              }
            });
            break; // Characteristic found
          }
        }
        if (validServiceFound) break; // Service found
      }

      if (!validServiceFound) {
         debugPrint("Validation Failed: Device does not have required Service/Characteristic");
         stop();
         connectionStatus = "Invalid Device (Sensor Not Found)";
         ThresholdService().showSystemNotification("Connection Failed", "Device is not a valid sensor unit.", isCritical: true);
         notifyListeners();
         return;
      }
      connectionStatus = "Connected & Active";
      notifyListeners();
    } catch (e) { 
      debugPrint("Bridge Connection Critical Error: $e");
      stop(); 
    }
  }

  String _getDailyToken() {
    return "14182800";
  }

  void _handleDisconnection() {
    isReconnecting = true;
    connectionStatus = "Reconnecting...";
    notifyListeners();
    _sendEventNotification("SENSOR_DISCONNECTED");
    ThresholdService().showSystemNotification(
      AppLocalizations.getString('device_link_lost'), 
      AppLocalizations.getString('link_interrupted'), 
      isCritical: true
    );
    
    // Vibrate for 5 seconds as requested
    Vibration.hasVibrator().then((has) {
      if (has ?? false) Vibration.vibrate(duration: 5000);
    });

    // Return to main page if not already there
    navigatorKey.currentState?.popUntil((route) => route.isFirst);

    int attempts = 0;
    Timer.periodic(const Duration(seconds: 5), (timer) async {
       if (!isBridging) { timer.cancel(); return; }
       attempts++;
       
       debugPrint("Auto-Reconnect Engine -> Attempt $attempts...");
       
       try {
         await activeDevice!.connect(timeout: const Duration(seconds: 4), autoConnect: false);
         isReconnecting = false;
         timer.cancel();
         // Characteristics will resume stream if setBusy/Notify persists or after discovery
         _startRealBleBridge(); 
       } catch (e) {
          debugPrint("Auto-Reconnect Attempt $attempts failed. Retrying in 5s.");
       }
    });
  }

  void stop() {
    isBridging = false;
    connectionStatus = "Stopped";
    simulationTimer?.cancel();
    transmissionTimer?.cancel();
    offlineSyncTimer?.cancel();
    bleSubscription?.cancel();
    connectionSubscription?.cancel();
    
    // Switch background service back to Battery-Saving mode
    FlutterBackgroundService().invoke("stopBridging");
    FlutterBackgroundService().invoke("updateNotification", {
      "title": "Police Data Hub",
      "content": "🛡️ Always-On Protection Active"
    });
    activeDevice?.disconnect();
    activeDevice = null;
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
    userId = prefs.getInt('user_id') ?? 0;
    authToken = prefs.getString('auth_token');
    officerName = prefs.getString('officer_name') ?? "N/A";
    deptID = prefs.getString('dept_id') ?? "N/A";
    phoneNumber = prefs.getString('officer_phone') ?? "N/A";
    officerAddress = prefs.getString('officer_address') ?? "N/A";
    verifiedLoginID = prefs.getString('login_id') ?? "N/A";
    tempUnit = prefs.getString('temp_unit') ?? "C";
    
    // Auto-load IP if not set
    if (serverIp.isEmpty) {
      serverIp = prefs.getString('server_ip') ?? "";
      serverPort = prefs.getInt('server_port') ?? 8080;
    }
    
    notifyListeners();

    // TRIGGER RECOVERY: If we have ID and Server, pull history immediately
    if (verifiedLoginID != "N/A" && serverIp.isNotEmpty && hrHistory.isEmpty) {
       debugPrint("[REFRESH] Profile found, triggering auto-recovery for $verifiedLoginID");
       recoverServerData();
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
      if (url.contains('ngrok') || url.contains('loca.lt') || url.contains('.lt')) {
        url = url.replaceAll(RegExp(r'http://'), 'https://');
        if (!url.startsWith('https')) url = 'https://$url';
        url = url.replaceAll(':8080', '').replaceAll(':443', '');
      } else {
        url = 'http://$url:$serverPort';
      }

      final response = await http.post(
        Uri.parse('$url/api/daily-summary'),
        body: jsonEncode(payload),
        headers: AppConfig.headers
      ).timeout(const Duration(seconds: 30));

      if (response.statusCode == 200) {
          try {
             final body = jsonDecode(response.body);
             if (body['success'] == true) {
                 debugPrint("[DAILY-SYNC] Yesterday's Data Verified!");
                 ThresholdService().showSystemNotification("Data Sync Complete", "Daily summary verified by server.");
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
    double sum = list.fold(0.0, (prev, elem) => prev + (elem[key] as num).toDouble());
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

  void updateLiveVitals(double hr, double spo2, double temp, [double battery = 0.0]) {
    currentHr = hr;
    currentSpo2 = spo2;
    currentTemp = temp;
    if (battery > 0) {
      currentBattery = battery;
      if (startBattery == null) startBattery = battery;
    }
    _updateHealthStatus(hr, spo2, temp);

    hrHistory.add(hr);
    spo2History.add(spo2);
    tempHistory.add(temp);
    battHistory.add(battery > 0 ? battery : currentBattery);
    timeHistory.add(DateTime.now());

    if (hrHistory.length > maxGraphPoints) {
      hrHistory.removeAt(0);
      spo2History.removeAt(0);
      tempHistory.removeAt(0);
      battHistory.removeAt(0);
      timeHistory.removeAt(0);
    }
    notifyListeners();
    ThresholdService().checkVitals(hr, spo2, temp);
    _saveHistoryLocally();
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
          timeHistory.add(DateTime.tryParse(item['time'] ?? "") ?? DateTime.now());
        }
        
        if (hrHistory.isNotEmpty) {
          currentHr = hrHistory.last;
          currentSpo2 = spo2History.last;
          currentTemp = tempHistory.last;
          _updateHealthStatus(currentHr, currentSpo2, currentTemp);
        }
        notifyListeners();
        debugPrint("Local History -> Loaded ${hrHistory.length} points");
      }
    } catch (e) {
      debugPrint("Local Load Error: $e");
    }
  }

  void _updateHealthStatus(double hr, double spo2, double temp) {
    // 1. CRITICAL Tier (Red)
    if (hr > 125 || hr < 45 || spo2 <= 92 || temp > 40 || temp < 32) {
      healthStatus = "Critical";
      healthColor = Colors.red;
    } 
    // 2. HIGH WARNING Tier (Red for safety, but logic-wise separate)
    else if (hr > 110 || hr < 50) {
      healthStatus = "Critical"; // Display as Critical for high priority
      healthColor = Colors.red;
    }
    // 3. WARNING Tier (Orange)
    else if (hr > 95 || hr < 60 || spo2 < 95 || (temp > 38 && temp <= 40) || (temp >= 32 && temp < 35)) {
      healthStatus = "Warning";
      healthColor = Colors.orange;
    } 
    // 4. HEALTHY Tier (Green)
    else {
      healthStatus = "Healthy";
      healthColor = Colors.green;
    }
  }

  void collectSample(String sampleData) {
    // Aggressive Robust Parser: Supports Labeled (HR:, SpO2:) AND Positional formats
    try {
      final cleanData = sampleData.trim();
      if (cleanData.isEmpty) return;
      
      bool isBuffered = cleanData.toUpperCase().contains("BUF=1") || cleanData.toUpperCase().contains("BUF:1");

      bool isTsqZero = cleanData.toUpperCase().contains("TSQ=0") || cleanData.toUpperCase().contains("TSQ:0");

      if (isTsqZero) {

        debugPrint("Parser -> Sample recorded while watch RTC uncalibrated (TSQ=0)");

      }

      double hr = 0.0;
      double spo2 = 0.0; 
      double temp = 0.0;
      double batt = 0.0;
      bool parsed = false;

      // Extract charging state flag
      if (cleanData.toUpperCase().contains("CHG=1") || cleanData.toUpperCase().contains("CHG:1")) {
        isCharging = true;
      } else if (cleanData.toUpperCase().contains("CHG=0") || cleanData.toUpperCase().contains("CHG:0")) {
        isCharging = false;
      }

      // 1. ATTEMPT LABELED EXTRACTION (Keyword-based)
      // This handles: "TS:..., HR:72.0, SpO2:98.0", "949311,RED:...,HR:72.0,SpO2:98.0" or "HR=0.0 | SpO2=90.0 | Temp=36.8"
      if (cleanData.toLowerCase().contains("hr:") || cleanData.toLowerCase().contains("spo2:") ||
          cleanData.toLowerCase().contains("hr=") || cleanData.toLowerCase().contains("spo2=")) {
        final pairs = cleanData.split(RegExp(r'[,;|]'));
        for (var p in pairs) {
          final kv = p.split(RegExp(r'[:=]'));
          if (kv.length >= 2) {
            final key = kv[0].trim().toLowerCase();
            final val = double.tryParse(kv[kv.length - 1].replaceAll(RegExp(r'[^0-9.]'), '')) ?? 0.0;
            if (key.contains("hr")) hr = val;
            else if (key.contains("spo2")) spo2 = val;
            else if (key.contains("batt") || key.contains("battery")) batt = val;
            else if (key.contains("temp") || key.contains("objt")) temp = val;
            else if (key.contains("batv") || key.contains("volt")) {
              batteryVoltage = val;
              if (batt == 0.0 && val >= 3.0) {
                batt = ((val - 3.3) / (4.2 - 3.3) * 100).clamp(0.0, 100.0);
              }
            }
          }
        }
        if (hr > 0 || spo2 > 0 || batt > 0 || temp > 0) parsed = true;
      }

      // 2. ATTEMPT POSITIONAL EXTRACTION (Fallback)
      if (!parsed) {
        String separator = cleanData.contains(';') ? ';' : ',';
        final parts = cleanData.split(separator);
        List<double> vals = [];
        for (var p in parts) {
          String numericOnly = p.replaceAll(RegExp(r'[^0-9.]'), '');
          double? v = double.tryParse(numericOnly);
          if (v != null) vals.add(v);
        }

        if (vals.length >= 11) {
          // New Protocol: [TS, HR, SpO2, ACCx3, GYROx3, Temp, Battery]
          hr = vals[1]; spo2 = vals[2]; temp = vals[9]; batt = vals[10];
          parsed = true;
        } else if (vals.length >= 10) {
          // Standard Protocol: [TS, HR, SpO2, ACCx3, GYROx3, Temp]
          hr = vals[1]; spo2 = vals[2]; temp = vals[9];
          parsed = true;
        } else if (vals.length == 5) {
          // Specific New Format: [TS, RED, IR, HR, SpO2]
          hr = vals[3]; spo2 = vals[4]; // No temp in 5-val
          parsed = true;
        } else if (vals.length == 4) {
          // Advanced Fallback: [TS, HR, SpO2, Temp]
          hr = vals[1]; spo2 = vals[2]; temp = vals[3];
          parsed = true;
        } else if (vals.length == 3) {
          // Minimal Fallback: [HR, SpO2, Temp]
          hr = vals[0]; spo2 = vals[1]; temp = vals[2];
          parsed = true;
        }
      }

      if (parsed) {
        if (!isBuffered) {
          // Live packet: update on-screen dashboard and thresholds
          updateLiveVitals(hr, spo2, temp > 0 ? temp : currentTemp, batt > 0 ? batt : currentBattery);
        } else {
          // Offline buffered packet (BUF=1): historical log from SD card, do not overwrite live vitals
          debugPrint("Parser -> Offline buffered sample (BUF=1), skipping live screen update.");
        }
      } else {
        debugPrint("Parser -> No valid data sequence in packet: $cleanData");
      }
    } catch (e) {
      debugPrint("Parser -> Critical Decode Error: $e");
    }

    sampleBuffer.add(sampleData);
    packetCount = sampleBuffer.length;
    
    // Feed the background service buffer so it can send if UI is killed
    FlutterBackgroundService().invoke("feedData", {"sample": sampleData});
    
    notifyListeners();
    
    // Note: Auto-sending removed here. 
    // Data is now handled by the dynamic bgSendTimer in the Background Service.
  }

  Future<void> recoverServerData() async {
    if (serverIp.isEmpty) {
       final prefs = await SharedPreferences.getInstance();
       serverIp = prefs.getString('server_ip') ?? "";
    }
    if (serverIp.isEmpty || serverIp == "Searching...") return;

    try {
      String url = serverIp;
      if (url.contains('ngrok') || url.contains('loca.lt') || url.contains('.lt')) {
        url = url.replaceAll(RegExp(r'http://'), 'https://');
        if (!url.startsWith('https')) url = 'https://$url';
        url = url.replaceAll(':8080', '').replaceAll(':443', '');
      } else if (!url.startsWith('http')) {
        url = 'http://$url:$serverPort';
      }
      
      // Ensure no trailing slash issues and add endpoint
      if (url.endsWith('/')) url = url.substring(0, url.length - 1);
      String recoveryUrl = "$url/api/recovery";

      debugPrint("Recovery -> Requesting data from $recoveryUrl for ID: $verifiedLoginID, Phone: $phoneNumber");

      final response = await http.post(
        Uri.parse(recoveryUrl),
        body: jsonEncode({
          "special_no": verifiedLoginID,
          "phone": phoneNumber,
        }),
        headers: AppConfig.headers
      ).timeout(const Duration(seconds: 15));

      debugPrint("Recovery -> Server Response: ${response.statusCode}");
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data['success'] == true && data['readings'] != null) {
          List readings = data['readings'];
          debugPrint("Recovery -> Successfully restored ${readings.length} points from server");
          
          for (var r in readings) {
             double hr = (r['heart_rate'] as num).toDouble();
             double spo2 = (r['spo2'] as num).toDouble();
             double temp = (r['temp_c'] as num).toDouble();
             // Parse UTC from server
             DateTime dt = DateTime.tryParse(r['recorded_at'] ?? "") ?? DateTime.now();
             // Convert to local if needed, SQLite stores UTC
             dt = dt.toLocal();

             hrHistory.add(hr);
             spo2History.add(spo2);
             tempHistory.add(temp);
             battHistory.add(0.0); // No battery in recovery normally
             timeHistory.add(dt);
             
             currentHr = hr;
             currentSpo2 = spo2;
             currentTemp = temp;
          }

          while (hrHistory.length > maxGraphPoints) {
            hrHistory.removeAt(0);
            spo2History.removeAt(0);
            tempHistory.removeAt(0);
            timeHistory.removeAt(0);
          }
          
          _updateHealthStatus(currentHr, currentSpo2, currentTemp);
          notifyListeners();
        }
      }
    } catch (e) {
      debugPrint("Recovery Error: $e");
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
      try {
        // Force High-Precision GNSS fix for accurate altitude
        Position pos = await Geolocator.getCurrentPosition(
          desiredAccuracy: LocationAccuracy.high
        ).timeout(const Duration(seconds: 5), onTimeout: () => Geolocator.getLastKnownPosition().then((v) => v!));
        
        lat = pos.latitude;
        lng = pos.longitude;
        alt = pos.altitude;
      } catch (e) {
       debugPrint("Location Grab Error: $e");
     }

     String ts = DateTime.now().toUtc().toIso8601String();
     
     Map<String, dynamic> packet = {
       "session_id": sessionId,
       "officer_name": officerName,
       "dept_id": deptID,
       "phone": phoneNumber,
       "address": officerAddress,
       "verified_login_id": verifiedLoginID,
       "service_uuid": SERVICE_UUID,
       "char_uuid": CHAR_UUID,
       "timestamp": ts,
       "location": {"lat": lat, "lng": lng, "alt": alt},
       "ble_samples": _encryptSamples(samples),
       "auth_token": _getDailyToken(),
     };
     
     final mac = activeDevice?.remoteId.toString();
     if (mac != null && mac.isNotEmpty) {
       packet["mac_address"] = mac;
       final name = (activeDevice?.platformName != null && activeDevice!.platformName.isNotEmpty) ? activeDevice?.platformName : activeDevice?.advName;
       if (name != null && name.toString().isNotEmpty) packet["device_name"] = name;
     }

     if (currentHr > 0) packet["pulse"] = currentHr.round();
     if (currentSpo2 > 0) packet["spo2"] = currentSpo2.round();
     if (currentTemp > 0) packet["temperature"] = currentTemp;
     if (currentBattery > 0) packet["battery"] = currentBattery.round();
     if (batteryVoltage > 0) packet["batV"] = batteryVoltage;
     if (isCharging) packet["charging"] = true;

     sendHistory.insert(0, packet);
     if (sendHistory.length > 10) sendHistory.removeLast();
     
     try {
       String url = serverIp;
       if (url.contains('ngrok')) {
         url = url.replaceAll(RegExp(r'http://'), 'https://');
         if (!url.startsWith('https')) url = 'https://$url';
       } else if (!url.startsWith('http')) {
         url = 'http://$url:$serverPort';
       }

       final response = await http.post(
         Uri.parse(url), 
         body: jsonEncode(packet), 
         headers: {
           "Content-Type": "application/json", 
           "X-Security-Token": _secretToken,
           "ngrok-skip-browser-warning": "true"
         }
       ).timeout(const Duration(seconds: 30));
       
       if (response.statusCode == 200) {
         connectionStatus = "Synced ($ts)";
       } else {
         connectionStatus = "Server Error ${response.statusCode}";
         _saveToOfflineFile(packet);
         refreshConnection();
       }

       FlutterBackgroundService().invoke("updateNotification", {
         "title": "Police Bridge Active",
         "content": "Sync: $ts | Vitals: HR $currentHr"
       });
     } catch (e) {
       debugPrint("POST Error: $e");
       connectionStatus = "Offline: Data Saved";
       _saveToOfflineFile(packet);
       refreshConnection();
     }
     notifyListeners();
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

      Map<String, dynamic> body = {
        "event": eventName,
        "session_id": sessionId,
        "officer_name": officerName,
        "dept_id": deptID,
        "verified_login_id": verifiedLoginID,
        "timestamp": DateTime.now().toUtc().toIso8601String(),
      };

      final mac = activeDevice?.remoteId.toString();
      if (mac != null && mac.isNotEmpty) {
        body["mac_address"] = mac;
        final name = (activeDevice?.platformName != null && activeDevice!.platformName.isNotEmpty) ? activeDevice?.platformName : activeDevice?.advName;
        if (name != null && name.toString().isNotEmpty) body["device_name"] = name;
      }

      await http.post(
        Uri.parse(url),
        body: jsonEncode(body),
        headers: {
          "Content-Type": "application/json",
          "X-Security-Token": _secretToken,
          "ngrok-skip-browser-warning": "true"
        }
      ).timeout(const Duration(seconds: 5));
      debugPrint("Event Alert -> Sent $eventName to server");
    } catch (e) {
      debugPrint("Event Alert -> Failed to send $eventName: $e");
    }
  }

  Future<void> _saveToOfflineFile(Map<String, dynamic> packet) async {
    try {
      final directory = await getApplicationDocumentsDirectory();
      final file = File('${directory.path}/offline_data.jsonl');
      await file.writeAsString(jsonEncode(packet) + "\n", mode: FileMode.append);
    } catch (e) {}
  }

   Future<void> _syncOfflineData() async {
    // UI-side file check is now mostly educational as background service handles it
    // We just trigger the service to be sure
    FlutterBackgroundService().invoke("triggerSync");
  }


  Future<void> refreshConnection() async {
    if (_isRefreshing || serverIp.isEmpty) return;
    _isRefreshing = true;
    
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
      final res = await http.get(
        Uri.parse(url),
        headers: {"ngrok-skip-browser-warning": "true"}
      ).timeout(const Duration(seconds: 15));
      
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
      _isRefreshing = false;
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
  final TextEditingController _ipController = TextEditingController(text: "10.68.66.99");
  bool _isMacLockEnabled = true;
  int _selectedInterval = 30; // Default 30s
  String _userRole = 'user'; // 'admin' or 'user'
  bool _isServerOnline = false;

  @override
  void initState() {
    super.initState();
    BridgeManager().refreshProfile(); // Load profile immediately on start
    _checkPermissions();
    _loadSavedIp();
    _startServerDiscovery();
  }

  String? _lockedMac;
  String? _lockDate;

  Future<void> _loadSavedIp() async {
    final prefs = await SharedPreferences.getInstance();
    // Load base URL from SharedPreferences or use AppConfig default
    String? savedIp = prefs.getString('server_base_url');
    if (savedIp == null || savedIp.isEmpty) {
      savedIp = AppConfig.DEFAULT_SERVER_URL;
    }
    
    // Clean Ngrok URLs (Force HTTPS, remove port)
    if (savedIp != null && savedIp.contains("ngrok")) {
      savedIp = savedIp.replaceAll(RegExp(r'http://'), 'https://');
      savedIp = savedIp.split(':')[0] + (savedIp.contains('://') ? '://' + savedIp.split('://')[1].split(':')[0] : '');
      if (!savedIp.startsWith('https')) savedIp = 'https://$savedIp';
      // Extra cleanup to remove port if split logic was messy
      savedIp = savedIp.replaceAll(':8080', '').replaceAll(':443', '');
    }

    setState(() {
      _ipController.text = (savedIp != null && savedIp.isNotEmpty) 
          ? savedIp 
          : AppConfig.DEFAULT_SERVER_URL;
      globalServerIp = _ipController.text;
      _userRole = prefs.getString('user_role') ?? 'user';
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
      // Disable MAC Lock for users, keep for admins
      _isMacLockEnabled = (_userRole == 'admin') ? (prefs.getBool('mac_lock_enabled') ?? true) : false;
    });
    
    // FETCH LAST DATA FROM SERVER ON OPEN (Self-healing recovery)
    BridgeManager().serverIp = _ipController.text;
    await BridgeManager().refreshProfile();
    BridgeManager().recoverServerData();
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

  Future<void> _saveIp(String ip) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('server_ip', ip);
  }
  
  Future<void> _lockDevice(String mac) async {
    if (!_isMacLockEnabled) return;
    if (_lockedMac != null && _lockedMac != mac) return; // Already locked to another
    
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
    String url = _ipController.text.trim();
    
    // Smart URL Builder for Global Mode
    if (url.contains('ngrok') || url.contains('loca.lt') || url.contains('.lt')) {
      url = url.replaceAll(RegExp(r'http://'), 'https://');
      if (!url.startsWith('https')) url = 'https://$url';
      url = url.replaceAll(':8080', '').replaceAll(':443', '');
    } else if (!url.startsWith('http')) {
      url = 'http://$url:8080';
    }

    debugPrint("HEALTH CHECK -> Pinging: $url");

    try {
      final response = await http.get(
        Uri.parse(url),
        headers: AppConfig.headers
      ).timeout(const Duration(seconds: 30));
      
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
              List<String> targets = ["$prefix.1", "$prefix.129", "$prefix.100"];
              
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
      final response = await http.get(
        Uri.parse(url),
        headers: {"ngrok-skip-browser-warning": "true"}
      ).timeout(const Duration(seconds: 2));
      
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
    bool bleOn = await FlutterBluePlus.adapterState.first == BluetoothAdapterState.on;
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
        Permission.bluetoothScan,
        Permission.bluetoothConnect,
        Permission.notification,
      ].request();
    }
  }

  Future<void> _goToBridge(BluetoothDevice? device, {int? interval}) async {
    String input = _ipController.text.trim();
    if (input.isEmpty) return;

    // 1. Validation for Simulation
    if (device == null) {
      _saveIp(input);
      _performNavigation(null, input, interval);
      return;
    }

    // 2. Real Connectivity Check
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Row(
            children: [
              SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)),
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

      if (mounted) {
        ScaffoldMessenger.of(context).clearSnackBars();
        _performNavigation(device, input, interval);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).clearSnackBars();
        showDialog(
          context: context,
          builder: (c) => AlertDialog(
            title: const Text("Hardware Error"),
            content: Text("Could not establish a stable link with the sensor.\n\nError: $e"),
            actions: [TextButton(onPressed: () => Navigator.pop(c), child: const Text("OK"))],
          ),
        );
      }
    }
  }

  void _performNavigation(BluetoothDevice? device, String input, int? interval, {int initialIndex = 0}) {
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
        sendingInterval: interval ?? 30,
        initialTabIndex: initialIndex,
        userRole: _userRole,
      ),
    ));
  }

  Widget _buildCompactVital(double value, String label, Color color) {
    return Column(
      children: [
        Text(value.toStringAsFixed(1), style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: color)),
        Text(label, style: const TextStyle(fontSize: 10, color: Colors.grey, fontWeight: FontWeight.bold)),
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
        
        if (manager.isBridging && manager.activeDevice != null) {
          statusKey = 'device_connected';
          statusColor = Colors.green;
        } else if (manager.connectionStatus.toLowerCase().contains("lost") || 
                   manager.connectionStatus.toLowerCase().contains("disconnected") ||
                   manager.connectionStatus.toLowerCase().contains("timed out")) {
          statusKey = 'device_removed';
          statusColor = Colors.red;
        }

        return Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 16),
          decoration: BoxDecoration(
            color: statusColor.withOpacity(0.12),
            border: Border(bottom: BorderSide(color: statusColor.withOpacity(0.4), width: 1.5)),
          ),
          child: Row(
            children: [
              Container(
                width: 12, height: 12,
                decoration: BoxDecoration(shape: BoxShape.circle, color: statusColor),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  AppLocalizations.getString(statusKey),
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(color: statusColor.shade900, fontWeight: FontWeight.w900, fontSize: 13),
                ),
              ),
              if (manager.isBridging && manager.activeDevice != null) ...[
                Icon(Icons.battery_std, size: 18, color: manager.batteryColor),
                const SizedBox(width: 6),
                Text(
                  "${manager.currentBattery.toStringAsFixed(0)}%",
                  style: TextStyle(color: manager.batteryColor, fontWeight: FontWeight.w900, fontSize: 14),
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
          appBar: AppBar(title: Text(AppLocalizations.getString('scanner_title'))),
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
                          const Icon(Icons.account_circle, size: 60, color: Colors.white),
                          const SizedBox(height: 10),
                          Text(
                            manager.officerName != "N/A" ? manager.officerName : AppLocalizations.getString('login_title'),
                            style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold)
                          ),
                          if (manager.deptID != "N/A")
                            Text(manager.deptID, style: const TextStyle(color: Colors.white70, fontSize: 12)),
                        ],
                      ),
                    ),
                ListTile(
                  leading: const Icon(Icons.person),
                  title: Text(AppLocalizations.getString('menu_profile')),
                  onTap: () {
                    Navigator.pop(context); // Close drawer
                    Navigator.push(context, MaterialPageRoute(builder: (context) => const ProfileScreen()));
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.notifications_active, color: Colors.orange),
                  title: const Text("Personal Alerts Config"),
                  onTap: () {
                    Navigator.pop(context);
                    Navigator.push(context, MaterialPageRoute(builder: (context) => const UserThresholdsScreen()));
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.book),
                  title: Text(AppLocalizations.getString('menu_manual')),
                  onTap: () {
                    Navigator.pop(context); // Close drawer
                    // Assuming UserManualScreen exists, imported or lazy routing
                    // Navigator.push(context, MaterialPageRoute(builder: (context) => const UserManualScreen()));
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.school),
                  title: Text(AppLocalizations.getString('menu_training')),
                  onTap: () {
                    Navigator.pop(context); // Close drawer
                    // Navigator.push(context, MaterialPageRoute(builder: (context) => const UserTrainingScreen()));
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
                          DropdownMenuItem(value: 'en', child: Text("English")),
                          DropdownMenuItem(value: 'gu', child: Text("ગુજરાતી")),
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
                    leading: const Icon(Icons.admin_panel_settings, color: Colors.indigo),
                    title: Text(AppLocalizations.getString('admin_config_title')),
                    onTap: () {
                      Navigator.pop(context);
                      Navigator.push(context, MaterialPageRoute(builder: (context) => const AdminSettingsScreen()));
                    },
                  ),
                ListTile(
                  leading: const Icon(Icons.help),
                  title: Text(AppLocalizations.getString('menu_help')),
                  onTap: () {
                    Navigator.pop(context);
                    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(AppLocalizations.getString('help_support'))));
                  },
                ),
                const Divider(),
                ListTile(
                  leading: const Icon(Icons.logout, color: Colors.red),
                  title: Text(AppLocalizations.getString('menu_logout'), style: TextStyle(color: Colors.red)),
                  onTap: () async {
                    // 1. Securely Wipe BridgeManager RAM + Disk
                    await BridgeManager().secureReset();

                    // 2. Invoke Background Service Cleanup
                    FlutterBackgroundService().invoke("logout");

                    // 3. Clear Login Preferences
                    final prefs = await SharedPreferences.getInstance();
                    await prefs.remove('is_logged_in');
                    await prefs.remove('daily_summary_date'); // Reset Daily Check
                    await prefs.remove('yesterday_samples');  // Reset Offline Calc
                    
                    // Note: We keep 'server_ip' and 'server_port' for convenience
                    
                    if (mounted) {
                      Navigator.of(context).pushNamedAndRemoveUntil('/login', (route) => false);
                    }
                  },
                ),
              ],
            );
          },
        ),
      ),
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
                  padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 16),
                  decoration: BoxDecoration(
                    color: _isServerOnline ? Colors.green.shade50 : Colors.red.shade50,
                    border: Border(
                      bottom: BorderSide(
                        color: _isServerOnline ? Colors.green.shade200 : Colors.red.shade200,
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
                          color: _isServerOnline ? Colors.green : Colors.red,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Text(
                        _isServerOnline 
                          ? AppLocalizations.getString('status_connected_line')
                          : AppLocalizations.getString('status_disconnected_line'),
                        style: TextStyle(
                          color: _isServerOnline ? Colors.green.shade900 : Colors.red.shade900,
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
                            color: _isServerOnline ? Colors.blue.shade800 : Colors.red.shade800,
                            fontSize: 12,
                            fontStyle: FontStyle.italic,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                _buildDeviceStatusLine(),
                if (_userRole == 'admin')
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16),
                    color: Colors.orange.shade50,
                    child: Column(
                      children: [
                        Text(AppLocalizations.getString('sim_mode'),
                            style: const TextStyle(
                                fontWeight: FontWeight.bold, color: Colors.orange)),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text("${AppLocalizations.getString('select_interval')}: ", style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                            DropdownButton<int>(
                              value: _selectedInterval,
                              items: const [
                                DropdownMenuItem(value: 5, child: Text("5s")),
                                DropdownMenuItem(value: 10, child: Text("10s")),
                                DropdownMenuItem(value: 15, child: Text("15s")),
                                DropdownMenuItem(value: 30, child: Text("30s")),
                              ],
                              onChanged: (val) {
                                if (val != null) setState(() => _selectedInterval = val);
                              },
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Builder(builder: (context) {
                          bool simLocked = _isMacLockEnabled && _lockedMac != null && _lockedMac != "SIMULATED_PC_DEVICE";
                          return ElevatedButton.icon(
                            icon: const Icon(Icons.computer),
                            label: Text(simLocked ? AppLocalizations.getString('sim_locked') : AppLocalizations.getString('start_sim')),
                            style: ElevatedButton.styleFrom(
                                backgroundColor: simLocked ? Colors.grey : Colors.orange,
                                foregroundColor: Colors.white),
                            onPressed: simLocked ? null : () async {
                              if (await _checkServices()) {
                                globalServerIp = _ipController.text.trim();
                                _goToBridge(null, interval: _selectedInterval);
                              }
                            },
                          );
                        }),
                      ],
                    ),
                  ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Card(
                    elevation: 0,
                    color: Colors.blue.shade50,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: Colors.blue.shade100)),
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
                                  Text(AppLocalizations.getString('mac_lock_title'), style: const TextStyle(fontWeight: FontWeight.bold)),
                                  Text("${_userRole.toUpperCase()} MODE | ${_lockedMac == null ? AppLocalizations.getString('status_unlocked') : "${AppLocalizations.getString('locked_to_label')}$_lockedMac"}", style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                                ],
                            ),
                          ),
                          if (_userRole == 'admin')
                            Switch(
                              value: _isMacLockEnabled,
                              onChanged: _toggleMacLock,
                            ),
                          if (_lockedMac != null && (_isMacLockEnabled || _userRole == 'admin'))
                            IconButton(
                              icon: const Icon(Icons.lock_open, color: Colors.red),
                              onPressed: _clearLock,
                              tooltip: AppLocalizations.getString('clear_lock'),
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
                            labelText: AppLocalizations.getString('server_address'),
                            hintText: AppLocalizations.getString('server_hint'),
                            border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(8)),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 12),
                            suffixIcon: IconButton(
                              icon: const Icon(Icons.refresh, size: 18),
                              onPressed: () {
                                setState(() {
                                  globalServerIp = null;
                                  _discoveryStatus = AppLocalizations.getString('rescanning');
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
                      style: TextStyle(fontSize: 10, color: Colors.blueGrey.withOpacity(0.7), fontStyle: FontStyle.italic),
                      textAlign: TextAlign.center,
                    ),
                  ),
                const Divider(),
                // IMPROVED: Distinct Connected Devices HERO Section
                StreamBuilder<List<BluetoothDevice>>(
                  stream: Stream.periodic(const Duration(seconds: 2)).asyncMap((_) => FlutterBluePlus.connectedDevices),
                  builder: (context, snapshot) {
                    return ListenableBuilder(
                      listenable: BridgeManager(),
                      builder: (context, _) {
                        final manager = BridgeManager();
                        final devices = snapshot.data ?? [];
                    
                    // Show HERO if either system says connected OR manager is active
                    // Show HERO if either system says connected OR manager is active OR we have last session data
                    if (devices.isEmpty && !manager.isBridging && manager.hrHistory.isEmpty) return const SizedBox();
                    
                    final displayDevice = manager.activeDevice ?? (devices.isNotEmpty ? devices.first : null);
                    
                    // Specific labels for Simulation mode
                    String displayName = displayDevice?.platformName ?? (manager.isBridging ? AppLocalizations.getString('virtual_simulator') : (manager.hrHistory.isNotEmpty ? AppLocalizations.getString('last_session_log') : AppLocalizations.getString('unknown_device')));
                    if (displayName.isEmpty) displayName = AppLocalizations.getString('scanner_title');
                    String displayId = displayDevice?.remoteId.toString() ?? (manager.isBridging ? "SIM-ID-ACTIVE" : (manager.hrHistory.isNotEmpty ? AppLocalizations.getString('archived_data') : ""));

                    return Container(
                      margin: const EdgeInsets.all(16),
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: [BoxShadow(color: Colors.black.withOpacity(0.08), blurRadius: 10, offset: const Offset(0, 4))],
                        border: Border.all(color: manager.healthColor.withOpacity(0.3), width: 1.5),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(displayName, 
                                       style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
                                  if (displayId.isNotEmpty) Text(displayId, 
                                       style: const TextStyle(fontSize: 10, color: Colors.grey)),
                                ],
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                decoration: BoxDecoration(
                                  color: manager.healthColor.withOpacity(0.1),
                                  borderRadius: BorderRadius.circular(20),
                                  border: Border.all(color: manager.healthColor, width: 1.5),
                                ),
                                child: Text(
                                  AppLocalizations.getString('status_${manager.healthStatus.toLowerCase()}'),
                                  style: TextStyle(color: manager.healthColor, fontWeight: FontWeight.bold, fontSize: 13),
                                ),
                              ),
                            ],
                          ),
                          const Divider(height: 24),
                          // Live Graph in Home Page
                          SizedBox(
                            height: 140,
                            child: LayoutBuilder(
                              builder: (context, constraints) {
                                return GestureDetector(
                                  onPanUpdate: (details) => manager.updateSelection(details.localPosition.dx, details.localPosition.dy, constraints.maxWidth),
                                  onPanEnd: (_) => manager.clearSelection(),
                                  onTapDown: (details) => manager.updateSelection(details.localPosition.dx, details.localPosition.dy, constraints.maxWidth),
                                  onTapCancel: () => manager.clearSelection(),
                                  child: CustomPaint(
                                    size: Size.infinite,
                                    painter: SparklinePainter(
                                      times: manager.timeHistory,
                                      selectionX: manager.selectionX,
                                      selectionY: manager.selectionY,
                                      selectionIndex: manager.selectionIndex,
                                      series: [
                                        GraphSeries(data: manager.hrHistory, color: Colors.red, min: 40, max: 180),
                                        GraphSeries(data: manager.spo2History, color: Colors.blue, min: 80, max: 100),
                                        GraphSeries(data: manager.tempHistory, color: Colors.orange, min: 35, max: 42),
                                      ],
                                    ),
                                  ),
                                );
                              },
                            ),
                          ),
                          const SizedBox(height: 12),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceAround,
                            children: [
                              _buildCompactVital(manager.currentHr, AppLocalizations.getString('hr_label'), Colors.red),
                              _buildCompactVital(manager.currentSpo2, AppLocalizations.getString('spo2_label'), Colors.blue),
                              // _buildCompactVital(manager.currentTemp, AppLocalizations.getString('temp_label'), Colors.orange),
                            ],
                          ),
                          const SizedBox(height: 16),
                          Row(
                            children: [
                              Expanded(
                                child: OutlinedButton.icon(
                                  icon: const Icon(Icons.fullscreen, size: 18),
                                  label: Text(AppLocalizations.getString('btn_fullscreen')),
                                  style: OutlinedButton.styleFrom(
                                    foregroundColor: Colors.indigo,
                                    side: const BorderSide(color: Colors.indigo),
                                    padding: const EdgeInsets.symmetric(vertical: 12),
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                                  ),
                                  onPressed: () => _performNavigation(displayDevice, manager.serverIp, manager.sendingInterval, initialIndex: 1),
                                ),
                              ),
                              if (_userRole == 'admin') ...[
                                const SizedBox(width: 8),
                                Expanded(
                                  child: ElevatedButton.icon(
                                    icon: Icon(manager.isBridging ? Icons.stop_circle : Icons.play_circle_filled, size: 20),
                                    label: Text(manager.isBridging ? AppLocalizations.getString('btn_stop') : AppLocalizations.getString('btn_start')),
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: manager.isBridging ? Colors.red.shade600 : Colors.green.shade600,
                                      foregroundColor: Colors.white,
                                      padding: const EdgeInsets.symmetric(vertical: 12),
                                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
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

                Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: ElevatedButton(
                    onPressed: () async {
                      if (await _checkServices()) {
                        try {
                          if (FlutterBluePlus.isScanningNow) {
                            await FlutterBluePlus.stopScan();
                          }
                          await Future.delayed(const Duration(milliseconds: 500));
                          await FlutterBluePlus.startScan(timeout: const Duration(seconds: 4));
                        } catch (e) {
                          debugPrint("Scan Error: $e");
                        }
                      }
                    },
                    child: Text(AppLocalizations.getString('start_scan')),
                  ),
                ),
                StreamBuilder<List<ScanResult>>(
                  stream: FlutterBluePlus.scanResults,
                  builder: (context, snapshot) {
                    if (!snapshot.hasData) return const SizedBox();
                    final results = List<ScanResult>.from(snapshot.data!);
                    results.sort((a, b) => b.rssi.compareTo(a.rssi));
                    return Column(
                      children: results.map((r) {
                        String name = r.device.platformName;
                        if (name.isEmpty) name = r.advertisementData.localName;
                        if (name.isEmpty) name = "Unknown Device";
                        
                         bool isLocked = _isMacLockEnabled && _lockedMac != null && _lockedMac != r.device.remoteId.toString();
                        
                        return Card(
                          margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                          color: isLocked ? Colors.grey.shade200 : Colors.white,
                          child: ListTile(
                            leading: Icon(Icons.bluetooth, color: isLocked ? Colors.grey : Colors.blue),
                            title: Text(name),
                            subtitle: Text("${r.device.remoteId}\nRSSI: ${r.rssi}"),
                            trailing: ElevatedButton(
                              onPressed: isLocked ? null : () async {
                                if (await _checkServices()) {
                                  await FlutterBluePlus.stopScan();
                                  await _lockDevice(r.device.remoteId.toString());
                                  _goToBridge(r.device);
                                }
                              },
                              child: Text(isLocked ? AppLocalizations.getString('device_locked_btn') : AppLocalizations.getString('connect_btn')),
                            ),
                          ),
                        );
                      }).toList(),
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

// ----------------------------------------------------------------------
// SCREEN 2: DATA BRIDGE
// ----------------------------------------------------------------------
class DataBridgeScreen extends StatefulWidget {
  final BluetoothDevice? device;
  final String serverIp;
  final int serverPort;
  final int sendingInterval;
  final int initialTabIndex;
  final String userRole;
  const DataBridgeScreen({
    Key? key, 
    required this.device, 
    required this.serverIp, 
    required this.serverPort, 
    required this.sendingInterval,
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
      manager.start(widget.device, widget.serverIp, widget.serverPort, widget.sendingInterval);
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
            leading: IconButton(icon: const Icon(Icons.close), onPressed: () => Navigator.pop(context)),
            actions: [
              if (manager.isBridging) 
                Center(child: Padding(
                  padding: const EdgeInsets.only(right: 16.0),
                  child: Text("${manager.packetCount} samples", style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.white)),
                ))
            ],
          ),
          body: ListenableBuilder(
            listenable: manager,
            builder: (context, _) => Container(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 40),
              child: Column(
                children: [
                   Expanded(
                    child: LayoutBuilder(builder: (context, constraints) {
                       return CustomPaint(
                         size: Size.infinite,
                         painter: SparklinePainter(
                           times: manager.timeHistory,
                           series: [
                             GraphSeries(data: manager.hrHistory, color: Colors.red, min: 40, max: 180),
                             GraphSeries(data: manager.spo2History, color: Colors.blue, min: 80, max: 100),
                             GraphSeries(
                               data: manager.tempHistory.map((t) => manager.convertTemp(t)).toList(), 
                               color: Colors.orange, 
                               min: manager.tempUnit == 'C' ? 35 : 95, 
                               max: manager.tempUnit == 'C' ? 42 : 108
                             ),
                           ]
                         )
                       );
                    }),
                  ),
                  const SizedBox(height: 60),
                  Wrap(
                    alignment: WrapAlignment.spaceEvenly,
                    spacing: 20,
                    runSpacing: 20,
                    children: [
                      _buildCompactVital(manager.currentHr, AppLocalizations.getString('hr_label'), Colors.red),
                      _buildCompactVital(manager.currentSpo2, AppLocalizations.getString('spo2_label'), Colors.blue),
                      _buildCompactVital(manager.currentTemp, AppLocalizations.getString('temp_label'), Colors.orange),
                      _buildCompactVital(manager.currentBattery, AppLocalizations.getString('batt_label'), manager.batteryColor),
                    ],
                  )
                ],
              ),
            ),
          ),
        );
      }
    );
  }

  Widget _buildBatteryIndicator(BridgeManager manager) {
    bool low = manager.currentBattery < 20;
    double drop = (manager.startBattery != null) ? (manager.startBattery! - manager.currentBattery) : 0;
    bool showDiff = drop >= 10;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: low ? Colors.red.shade50 : Colors.green.shade50,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: low ? Colors.red.shade200 : Colors.green.shade200),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            manager.currentBattery > 80 ? Icons.battery_full : (manager.currentBattery > 20 ? Icons.battery_3_bar : Icons.battery_alert),
            size: 14,
            color: low ? Colors.red : Colors.green,
          ),
          const SizedBox(width: 4),
          Text(
            "${manager.currentBattery.toStringAsFixed(0)}%",
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: low ? Colors.red : Colors.green),
          ),
          if (showDiff) ...[
            const SizedBox(width: 4),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
              decoration: BoxDecoration(color: Colors.red, borderRadius: BorderRadius.circular(4)),
              child: Text(
                "-${drop.toStringAsFixed(0)}%",
                style: const TextStyle(color: Colors.white, fontSize: 9, fontWeight: FontWeight.bold),
              ),
            ),
          ]
        ],
      ),
    );
  }

  Widget _buildCompactVital(double value, String label, Color color) {
    return Column(
      children: [
        Text(value.toStringAsFixed(1), style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: color)),
        Text(label, style: const TextStyle(fontSize: 14, color: Colors.grey, fontWeight: FontWeight.bold)),
      ],
    );
  }

  void _onStopPressed() => BridgeManager().stop();
    



  @override
  void dispose() { super.dispose(); }

  Widget _buildDetailRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Colors.blueGrey)),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              value,
              textAlign: TextAlign.end,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12, fontFamily: 'monospace'),
            ),
          ),
        ],
      ),
    );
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
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(color: manager.healthColor.withOpacity(0.1), borderRadius: BorderRadius.circular(20), border: Border.all(color: manager.healthColor, width: 2)),
                  child: Column(children: [
                    Text(AppLocalizations.getString('status_${manager.healthStatus.toLowerCase()}'), style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: manager.healthColor)), 
                    Text(AppLocalizations.getString('health_status_label'), style: const TextStyle(fontSize: 14, color: Colors.blueGrey)),
                    if (manager.offlinePacketCount > 0) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(color: Colors.orange.shade100, borderRadius: BorderRadius.circular(12)),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.cloud_off, size: 16, color: Colors.orange),
                            const SizedBox(width: 8),
                            Text("${AppLocalizations.getString('offline_save_label')}: ${manager.offlinePacketCount} ${AppLocalizations.getString('pending_label')}", style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.orange)),
                          ],
                        ),
                      )
                    ]
                  ]),
                ),
              const SizedBox(height: 24),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), boxShadow: [BoxShadow(color: Colors.black12, blurRadius: 4)]),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(AppLocalizations.getString('vitals_view_label'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.blueGrey)),
                        // Temp Unit Toggle
                        Container(
                          height: 32,
                          child: SegmentedButton<String>(
                            style: SegmentedButton.styleFrom(
                              visualDensity: VisualDensity.compact,
                              selectedBackgroundColor: Colors.indigo,
                              selectedForegroundColor: Colors.white,
                              padding: EdgeInsets.zero,
                              textStyle: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold),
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
                    SizedBox(
                      height: 180,
                      child: LayoutBuilder(
                      builder: (context, constraints) {
                        return GestureDetector(
                          onPanUpdate: (details) {
                            manager.updateSelection(details.localPosition.dx, details.localPosition.dy, constraints.maxWidth);
                          },
                          onPanEnd: (_) => manager.clearSelection(),
                          onTapDown: (details) {
                            manager.updateSelection(details.localPosition.dx, details.localPosition.dy, constraints.maxWidth);
                          },
                          onTapCancel: () => manager.clearSelection(),
                          child: CustomPaint(
                            size: Size.infinite, 
                            painter: SparklinePainter(
                              times: manager.timeHistory, 
                              selectionX: manager.selectionX,
                              selectionY: manager.selectionY,
                              selectionIndex: manager.selectionIndex,
                              series: [
                                GraphSeries(data: manager.hrHistory, color: Colors.red, min: 40, max: 180),
                                GraphSeries(data: manager.spo2History, color: Colors.blue, min: 80, max: 100),
                                GraphSeries(
                                  data: manager.tempHistory.map((t) => manager.convertTemp(t)).toList(), 
                                  color: Colors.orange, 
                                  min: manager.tempUnit == 'C' ? 35 : 95, 
                                  max: manager.tempUnit == 'C' ? 42 : 108
                                ),
                              ]
                            )
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),
              const SizedBox(height: 12),
              Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                _buildLegendItem(AppLocalizations.getString('hr_label'), Colors.red), const SizedBox(width: 8),
                _buildLegendItem(AppLocalizations.getString('spo2_label'), Colors.blue), const SizedBox(width: 8),
                _buildLegendItem(AppLocalizations.getString('temp_label'), Colors.orange),
              ]),
              const SizedBox(height: 24),
              _buildVitalCard(AppLocalizations.getString('hr_label'), "${manager.currentHr.toStringAsFixed(1)} BPM", Icons.favorite, Colors.red),
              const SizedBox(height: 16),
              _buildVitalCard(AppLocalizations.getString('spo2_label'), "${manager.currentSpo2.toStringAsFixed(1)} %", Icons.shutter_speed, Colors.blue),
              const SizedBox(height: 16),
              _buildVitalCard(AppLocalizations.getString('temp_label'), "${manager.convertTemp(manager.currentTemp).toStringAsFixed(1)} °${manager.tempUnit}", Icons.thermostat, Colors.orange),
              const SizedBox(height: 16),
              _buildVitalCard(
                AppLocalizations.getString('batt_label'),
                manager.isCharging
                    ? "${manager.currentBattery.toStringAsFixed(0)} % ⚡ (Charging)"
                    : (manager.batteryVoltage > 0
                        ? "${manager.currentBattery.toStringAsFixed(0)} % (${manager.batteryVoltage.toStringAsFixed(2)}V)"
                        : "${manager.currentBattery.toStringAsFixed(0)} %"),
                manager.isCharging ? Icons.battery_charging_full : Icons.battery_std,
                manager.batteryColor,
              ),
              
              if (isUser) ...[
                const SizedBox(height: 24),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: () => _showFullScreen(context, manager),
                    icon: const Icon(Icons.fullscreen),
                    label: Text(AppLocalizations.getString('btn_fullscreen')),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.indigo,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
              ],
              
              if (!isUser) ...[
                const SizedBox(height: 32),
                Row(
                  children: [
                    const Icon(Icons.history, size: 20, color: Colors.blueGrey),
                    const SizedBox(width: 8),
                    Text(AppLocalizations.getString('tab_history'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.blueGrey)),
                  ],
                ),
                const Divider(),
                if (manager.sendHistory.isEmpty) 
                  Padding(padding: const EdgeInsets.all(20), child: Text(AppLocalizations.getString('no_history_label'), style: const TextStyle(color: Colors.grey)))
                else
                  ...manager.sendHistory.take(10).map((packet) => Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      dense: true,
                      title: Text(packet['timestamp'], style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                      trailing: Text("${packet['ble_samples'].length}${AppLocalizations.getString('samples_count')}", style: const TextStyle(color: Colors.blue, fontWeight: FontWeight.bold)),
                    ),
                  )).toList(),
              ]
            ],
          ),
        );

        if (isUser) {
           // VALIDATION CHECK
           if (!manager.isBridging && manager.connectionStatus.contains("Invalid Device")) {
            return Scaffold(
                appBar: AppBar(
                  title: Text(AppLocalizations.getString('vitals_view_label')),
                  actions: [
                    _buildBatteryIndicator(manager),
                    const SizedBox(width: 8),
                  ],
                ),
                body: Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(Icons.gpp_bad, size: 64, color: Colors.red),
                      SizedBox(height: 16),
                      Text(AppLocalizations.getString('invalid_device_title'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 8),
                        child: Text(AppLocalizations.getString('invalid_device_msg'), textAlign: TextAlign.center),
                      ),
                    ],
                  ),
                ),
              );
           }
           return Scaffold(
             appBar: AppBar(
               title: Text(AppLocalizations.getString('vitals_view_label')),
               actions: [
                 _buildBatteryIndicator(manager),
                 if (manager.isBridging) 
                   Center(child: Padding(
                     padding: const EdgeInsets.only(right: 16.0, left: 8.0),
                     child: Text("${manager.packetCount} samples", style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.blueGrey)),
                   ))
               ],
             ),
             body: SafeArea(child: monitorContent),
           );
        }

        return DefaultTabController(
          length: 3,
          initialIndex: widget.initialTabIndex,
          child: Scaffold(
            appBar: AppBar(
              title: Text(widget.device == null ? AppLocalizations.getString('simulator_title') : AppLocalizations.getString('bridge_title')),
              actions: [
                _buildBatteryIndicator(manager),
                if (manager.isBridging) 
                  Center(child: Padding(
                    padding: const EdgeInsets.only(right: 16.0, left: 8.0),
                    child: Text("${manager.packetCount} samples", style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.blueGrey)),
                  ))
              ],
              bottom: TabBar(tabs: [
                Tab(text: AppLocalizations.getString('tab_bridge')), 
                Tab(text: AppLocalizations.getString('tab_monitor')),
                Tab(text: AppLocalizations.getString('tab_history'))
              ])
            ),
            body: SafeArea(
              bottom: true,
              child: TabBarView(
                children: [
                  // BRIDGE TAB
                  Padding(
                    padding: const EdgeInsets.all(24.0),
                    child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                      Icon(Icons.sensors, size: 80, color: manager.isBridging ? Colors.green : Colors.grey),
                      const SizedBox(height: 16),
                      Text(manager.connectionStatus, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                      if (manager.isBridging) Text("${AppLocalizations.getString('batch_progress')}: ${manager.packetCount}${AppLocalizations.getString('samples_count')}"),
                      if (manager.lastSyncTime.isNotEmpty) 
                        Padding(
                          padding: const EdgeInsets.only(top: 8.0),
                          child: Text("${AppLocalizations.getString('last_sent_label')}: ${manager.lastSyncTime}", 
                            style: const TextStyle(fontSize: 14, color: Colors.indigo, fontWeight: FontWeight.bold)),
                        ),
                      const SizedBox(height: 24),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: Colors.blue.shade50, borderRadius: BorderRadius.circular(12), border: Border.all(color: Colors.blue.shade100)),
                        child: Column(
                          children: [
                            _buildDetailRow(AppLocalizations.getString('server_ip_label'), manager.serverIp),
                            _buildDetailRow(AppLocalizations.getString('device_id_label'), manager.activeDevice?.remoteId.toString() ?? "SIMULATED"),
                            _buildDetailRow(AppLocalizations.getString('session_label'), manager.sessionId ?? "N/A"),
                            const Divider(),
                            _buildDetailRow(AppLocalizations.getString('name'), manager.officerName),
                            _buildDetailRow(AppLocalizations.getString('dept_id'), manager.deptID),
                          ],
                        ),
                      ),
                      const SizedBox(height: 48),
                      SizedBox(width: double.infinity, child: ElevatedButton(
                        onPressed: manager.isBridging ? _onStopPressed : () => manager.start(widget.device, widget.serverIp, widget.serverPort, widget.sendingInterval), 
                        style: ElevatedButton.styleFrom(backgroundColor: manager.isBridging ? Colors.red : Colors.indigo, foregroundColor: Colors.white), 
                        child: Text(manager.isBridging ? AppLocalizations.getString('btn_stop') : AppLocalizations.getString('btn_start'))
                      )),
                    ]),
                  ),
                  // MONITOR TAB
                  (!manager.isBridging && manager.connectionStatus.contains("Invalid Device")) 
                    ? Center(child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                        const Icon(Icons.gpp_bad, size: 48, color: Colors.grey),
                        const SizedBox(height: 16),
                        Text(AppLocalizations.getString('monitor_disabled_invalid'), style: const TextStyle(fontWeight: FontWeight.bold))
                      ]))
                    : monitorContent,
                  // HISTORY TAB
                  manager.sendHistory.isEmpty 
                    ? Center(child: Text(AppLocalizations.getString('no_history_label'))) 
                    : ListView.builder(
                        padding: const EdgeInsets.all(16),
                        itemCount: manager.sendHistory.length, 
                        itemBuilder: (c, i) => Card(
                          child: ListTile(
                            leading: const CircleAvatar(child: Icon(Icons.cloud_upload, size: 20)),
                            title: Text(manager.sendHistory[i]['timestamp']), 
                            subtitle: Text("ID: ${manager.sendHistory[i]['session_id']}"),
                            trailing: Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(color: Colors.blue.shade50, borderRadius: BorderRadius.circular(8)),
                              child: Text("${manager.sendHistory[i]['ble_samples'].length}${AppLocalizations.getString('samples_count')}", style: const TextStyle(color: Colors.blue, fontWeight: FontWeight.bold))
                            ),
                          )
                        )
                      ),
                ],
              ),
            ),
          ),
        );
      }
    );
  }
  Widget _buildVitalCard(String label, String value, IconData icon, Color color) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [BoxShadow(color: Colors.black12, blurRadius: 4, offset: Offset(0, 2))],
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: color.withOpacity(0.1), shape: BoxShape.circle),
            child: Icon(icon, color: color, size: 30),
          ),
          const SizedBox(width: 20),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: const TextStyle(fontSize: 14, color: Colors.blueGrey, fontWeight: FontWeight.w500)),
              Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold)),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildLegendItem(String label, Color color) {
    return Row(children: [
      Container(width: 10, height: 10, color: color),
      const SizedBox(width: 4),
      Text(label, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
    ]);
  }
}

class GraphSeries {
  final List<double> data;
  final Color color;
  final double min;
  final double max;
  GraphSeries({required this.data, required this.color, required this.min, required this.max});
}

class SparklinePainter extends CustomPainter {
  final List<GraphSeries> series;
  final List<DateTime> times;
  final double? selectionX;
  final double? selectionY;
  final int? selectionIndex;

  SparklinePainter({required this.series, required this.times, this.selectionX, this.selectionY, this.selectionIndex});

  @override
  void paint(Canvas canvas, Size size) {
    if (times.isEmpty) return;

    final gridPaint = Paint()
      ..color = Colors.grey.withOpacity(0.2)
      ..strokeWidth = 1.0;

    // Draw Horizontal Grid Lines (every 25 units: 0, 25, 50, 75, 100, 125)
    final gridLevels = [0.0, 25.0, 50.0, 75.0, 100.0, 125.0];
    final double fixedMax = 130.0;
    
    for (var level in gridLevels) {
       double y = size.height - (level / fixedMax * size.height);
       canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
       
       final textPainter = TextPainter(
         text: TextSpan(text: level.toInt().toString(), style: const TextStyle(color: Colors.grey, fontSize: 8)),
         textDirection: ui.TextDirection.ltr,
       )..layout();
       textPainter.paint(canvas, Offset(-textPainter.width - 4, y - (textPainter.height / 2)));
    }

    // Draw Vertical Grid Lines (based on time)
    int verticalLines = 5;
    for (int i = 0; i < verticalLines; i++) {
       double x = size.width * (i / (verticalLines - 1));
       canvas.drawLine(Offset(x, 0), Offset(x, size.height), gridPaint);
       
       if (times.isNotEmpty) {
         int idx = ((i / (verticalLines - 1)) * (times.length - 1)).toInt();
         String timeStr = DateFormat('HH:mm:ss').format(times[idx]);
         final textPainter = TextPainter(
           text: TextSpan(text: timeStr, style: const TextStyle(color: Colors.grey, fontSize: 8)),
           textDirection: ui.TextDirection.ltr,
         )..layout();
         textPainter.paint(canvas, Offset(x - (textPainter.width / 2), size.height + 4));
       }
    }

    for (var s in series) {
      if (s.data.isEmpty) continue;
      
      final paint = Paint()
        ..color = s.color
        ..strokeWidth = 2.0
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round;

      final double range = fixedMax;
      
      if (s.data.length == 1) {
        // Draw a single dot if only one sample exists
        final x = 0.0;
        final y = size.height - (s.data[0] / range * size.height);
        canvas.drawCircle(Offset(x, y), 3, paint..style = PaintingStyle.fill);
        continue;
      }

      final path = Path();
      final double stepX = size.width / (s.data.length - 1);

      for (int i = 0; i < s.data.length; i++) {
        final x = i * stepX;
        final y = size.height - (s.data[i] / range * size.height);
        if (i == 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
      canvas.drawPath(path, paint);
    }

    // DRAW SELECTION INDICATOR
    if (selectionX != null && selectionIndex != null && selectionIndex! < times.length) {
      final idx = selectionIndex!;
      final double stepX = size.width / (times.length - 1);
      final double x = idx * stepX;

      // Vertical Bar
      canvas.drawLine(
        Offset(x, -10), 
        Offset(x, size.height + 10), 
        Paint()..color = Colors.indigo.withOpacity(0.5)..strokeWidth = 2..style = PaintingStyle.stroke
      );

      // Value Circle Points
      for (var s in series) {
        if (idx < s.data.length) {
          final double y = size.height - (s.data[idx] / fixedMax * size.height);
          canvas.drawCircle(Offset(x, y), 4, Paint()..color = s.color);
        }
      }
         String timeStr = DateFormat('HH:mm:ss').format(times[idx]);
      String hrVal = idx < series[0].data.length ? series[0].data[idx].toStringAsFixed(1) : "-";
      String spo2Val = idx < series[1].data.length ? series[1].data[idx].toStringAsFixed(1) : "-";
      String tempVal = idx < series[2].data.length ? BridgeManager().convertTemp(series[2].data[idx]).toStringAsFixed(1) : "-";
      String tempLabel = "°${BridgeManager().tempUnit}";
      double rawBatt = idx < BridgeManager().battHistory.length ? BridgeManager().battHistory[idx] : 0.0;
      String battVal = idx < BridgeManager().battHistory.length ? rawBatt.toStringAsFixed(0) : "-";

      final tooltipPainter = TextPainter(
        text: TextSpan(
          children: [
            TextSpan(text: "$timeStr\n", style: const TextStyle(color: Colors.black, fontWeight: FontWeight.bold, fontSize: 13)),
            TextSpan(text: "${AppLocalizations.getString('hr_label')}: $hrVal\n", style: const TextStyle(color: Colors.red, fontWeight: FontWeight.bold, fontSize: 12)),
            TextSpan(text: "${AppLocalizations.getString('spo2_label')}: $spo2Val\n", style: const TextStyle(color: Colors.blue, fontWeight: FontWeight.bold, fontSize: 12)),
            TextSpan(text: "${AppLocalizations.getString('temp_label')}: $tempVal$tempLabel\n", style: const TextStyle(color: Colors.orange, fontWeight: FontWeight.bold, fontSize: 12)),
            TextSpan(text: "${AppLocalizations.getString('batt_label')}: $battVal%", style: TextStyle(color: rawBatt < 20 ? Colors.red : Colors.green, fontWeight: FontWeight.bold, fontSize: 12)),
          ]
        ),
        textDirection: ui.TextDirection.ltr,
      )..layout();

      double tooltipX = x + 10;
      if (tooltipX + tooltipPainter.width > size.width) tooltipX = x - tooltipPainter.width - 10;
      
      // Adjusted tooltip height for multi-line vertical text
      double tooltipY = -80; 
      
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromLTWH(tooltipX - 8, tooltipY - 6, tooltipPainter.width + 16, tooltipPainter.height + 12), const Radius.circular(8)),
        Paint()..color = Colors.white.withOpacity(0.98)..style = PaintingStyle.fill..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2)
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromLTWH(tooltipX - 8, tooltipY - 6, tooltipPainter.width + 16, tooltipPainter.height + 12), const Radius.circular(8)),
        Paint()..color = Colors.indigo.shade300..style = PaintingStyle.stroke..strokeWidth = 2
      );
      
      tooltipPainter.paint(canvas, Offset(tooltipX, tooltipY));

      // ADD MOVE HANDLE: A target/handle at the EXACT touch location
      if (selectionY != null) {
        canvas.drawCircle(Offset(x, selectionY!), 8, Paint()..color = Colors.indigo.withOpacity(0.3));
        canvas.drawCircle(Offset(x, selectionY!), 6, Paint()..color = Colors.indigo);
        canvas.drawCircle(Offset(x, selectionY!), 4, Paint()..color = Colors.white);
      }
    }
  }

  @override
  bool shouldRepaint(covariant SparklinePainter oldDelegate) => true;
}
