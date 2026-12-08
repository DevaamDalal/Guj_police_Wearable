import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vibration/vibration.dart';
import 'dart:typed_data';

class ThresholdService {
  static final ThresholdService _instance = ThresholdService._internal();
  factory ThresholdService() => _instance;
  ThresholdService._internal();

  final FlutterLocalNotificationsPlugin _notificationsPlugin = FlutterLocalNotificationsPlugin();
  
  Map<String, double> _thresholds = {
    'hr_warning_low': 60.0,
    'hr_warning_high': 95.0,
    'hr_high_warning_low': 50.0,
    'hr_high_warning_high': 110.0,
    'hr_critical_low': 45.0,
    'hr_critical_high': 125.0,
    'spo2_warning': 94.0,
    'spo2_critical': 92.0,
    'temp_warning_low': 35.0,
    'temp_warning_high': 38.0,
    'temp_critical_low': 32.0,
    'temp_critical_high': 40.0,
  };

  DateTime? _lastAlertTime;
  final Duration _alertCooldown = const Duration(seconds: 10);

  Future<void> init() async {
    const AndroidInitializationSettings initializationSettingsAndroid = AndroidInitializationSettings('@mipmap/ic_launcher');
    const InitializationSettings initializationSettings = InitializationSettings(android: initializationSettingsAndroid);
    await _notificationsPlugin.initialize(initializationSettings);
    await fetchThresholds();
  }

  Future<void> fetchThresholds() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      String? serverIp = prefs.getString('server_ip');
      if (serverIp == null) return;

      String url = serverIp.startsWith('http') ? serverIp : 'http://$serverIp:8080';
      final response = await http.get(
        Uri.parse('$url/api/config'),
        headers: {"ngrok-skip-browser-warning": "true"}
      ).timeout(const Duration(seconds: 5));
      
      if (response.statusCode == 200) {
        final data = json.decode(response.body);
        data.forEach((k, v) {
          if (_thresholds.containsKey(k)) {
            _thresholds[k] = double.tryParse(v.toString()) ?? _thresholds[k]!;
          }
        });
      }
    } catch (e) {
      debugPrint("Failed to fetch thresholds: $e");
    }
  }

  Map<String, double> get thresholds => _thresholds;

  Future<void> updateThresholds(Map<String, String> newSettings) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      String? serverIp = prefs.getString('server_ip');
      if (serverIp == null) return;

      String url = serverIp.startsWith('http') ? serverIp : 'http://$serverIp:8080';
      final response = await http.post(
        Uri.parse('$url/api/config'),
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        body: json.encode(newSettings),
      );

      if (response.statusCode == 200) {
        await fetchThresholds();
      }
    } catch (e) {
      debugPrint("Failed to update thresholds: $e");
    }
  }

  void checkVitals(double hr, double spo2, double temp) {
    if (_lastAlertTime != null && DateTime.now().difference(_lastAlertTime!) < _alertCooldown) {
      return;
    }

    String? alertMsg;
    bool isCritical = false;

    // Check HR (Highest Priority first)
    if (hr < _thresholds['hr_critical_low']! || hr > _thresholds['hr_critical_high']!) {
      alertMsg = "CRITICAL Heart Rate: ${hr.toStringAsFixed(1)} BPM";
      isCritical = true;
    } else if (hr < _thresholds['hr_high_warning_low']! || hr > _thresholds['hr_high_warning_high']!) {
      alertMsg = "HIGH WARNING Heart Rate: ${hr.toStringAsFixed(1)} BPM";
      isCritical = true; // High warning treated as critical for stronger alert
    } else if (hr < _thresholds['hr_warning_low']! || hr > _thresholds['hr_warning_high']!) {
      alertMsg = "Warning Heart Rate: ${hr.toStringAsFixed(1)} BPM";
    }

    // Check SpO2
    if (alertMsg == null) {
      if (spo2 < _thresholds['spo2_critical']!) {
        alertMsg = "Critical Low SpO2: ${spo2.toStringAsFixed(1)}%";
        isCritical = true;
      } else if (spo2 < _thresholds['spo2_warning']!) {
        alertMsg = "Low SpO2 Warning: ${spo2.toStringAsFixed(1)}%";
      }
    }

    // Check Temp
    if (alertMsg == null) {
      if (temp < _thresholds['temp_critical_low']! || temp > _thresholds['temp_critical_high']!) {
        alertMsg = "CRITICAL Temperature: ${temp.toStringAsFixed(1)}°C";
        isCritical = true;
      } else if (temp < _thresholds['temp_warning_low']! || temp > _thresholds['temp_warning_high']!) {
        alertMsg = "Temperature Warning: ${temp.toStringAsFixed(1)}°C";
      }
    }

    if (alertMsg != null) {
      _triggerAlert(alertMsg, isCritical);
      _lastAlertTime = DateTime.now();
    }
  }

  void _triggerAlert(String message, bool isCritical) async {
    // Vibrate
    if (await Vibration.hasVibrator() ?? false) {
      if (isCritical) {
        Vibration.vibrate(pattern: [0, 400, 200, 400]); // Balanced double-pulse
      } else {
        Vibration.vibrate(duration: 500);
      }
    }

    // Notification
    const AndroidNotificationDetails androidPlatformChannelSpecifics = AndroidNotificationDetails(
      'police_alerts',
      'Police Officer Alerts',
      channelDescription: 'Alerts for abnormal vital signs',
      importance: Importance.max,
      priority: Priority.high,
      ticker: 'ticker',
      color: Colors.red,
      enableVibration: true,
      playSound: true,
    );
    const NotificationDetails platformChannelSpecifics = NotificationDetails(android: androidPlatformChannelSpecifics);
    
    await _notificationsPlugin.show(
      isCritical ? 1 : 0, 
      isCritical ? "CRITICAL ALERT" : "Vitals Warning", 
      message, 
      platformChannelSpecifics,
    );
  }

  DateTime? _lastSysNotifyTime;
  Future<void> showSystemNotification(String title, String message, {bool isCritical = false}) async {
    if (_lastSysNotifyTime != null && DateTime.now().difference(_lastSysNotifyTime!) < const Duration(seconds: 10)) {
       return; 
    }
    _lastSysNotifyTime = DateTime.now();

    final AndroidNotificationDetails androidPlatformChannelSpecifics = AndroidNotificationDetails(
      'police_system_alerts',
      'Police System Alerts',
      channelDescription: 'Alerts for system events like connection loss',
      importance: Importance.max,
      priority: Priority.high,
      color: Colors.indigo,
      enableVibration: true,
      vibrationPattern: Int64List.fromList([0, 400, 200, 400]),
    );
    final NotificationDetails platformChannelSpecifics = NotificationDetails(android: androidPlatformChannelSpecifics);
    await _notificationsPlugin.show(
      isCritical ? 10 : 11,
      title,
      message,
      platformChannelSpecifics,
    );
  }
}
