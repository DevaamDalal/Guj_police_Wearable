import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vibration/vibration.dart';
import 'app_config.dart';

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

  Map<String, double> get thresholds => _thresholds;

  Color getVitalColor(String type, double value, Color normalColor) {
    if (type == 'hr') {
      final critLow = _thresholds['hr_critical_low'] ?? 45.0;
      final critHigh = _thresholds['hr_critical_high'] ?? 125.0;
      final warnLow = _thresholds['hr_warning_low'] ?? 60.0;
      final warnHigh = _thresholds['hr_warning_high'] ?? 95.0;
      if (value < critLow || value > critHigh) {
        return Colors.red;
      } else if (value < warnLow || value > warnHigh) {
        return const Color(0xFFF1C40F); // Warning Yellow
      }
    } else if (type == 'spo2') {
      final crit = _thresholds['spo2_critical'] ?? 92.0;
      final warn = _thresholds['spo2_warning'] ?? 94.0;
      if (value <= crit) {
        return Colors.red;
      } else if (value < warn) {
        return const Color(0xFFF1C40F); // Warning Yellow
      }
    } else if (type == 'temp') {
      double valCelsius = value;
      if (value > 50.0) {
        valCelsius = (value - 32) * 5 / 9;
      }
      final critLow = _thresholds['temp_critical_low'] ?? 32.0;
      final critHigh = _thresholds['temp_critical_high'] ?? 40.0;
      final warnLow = _thresholds['temp_warning_low'] ?? 35.0;
      final warnHigh = _thresholds['temp_warning_high'] ?? 38.0;
      if (valCelsius < critLow || valCelsius > critHigh) {
        return Colors.red;
      } else if (valCelsius < warnLow || valCelsius > warnHigh) {
        return const Color(0xFFF1C40F); // Warning Yellow
      }
    }
    return normalColor;
  }


  Future<void> init() async {
    // 1. Load local cache first
    await _loadLocalThresholds();

    // 2. Init Notifications
    const AndroidInitializationSettings initializationSettingsAndroid =
        AndroidInitializationSettings('@mipmap/ic_launcher');
    const InitializationSettings initializationSettings =
        InitializationSettings(android: initializationSettingsAndroid);

    await _notificationsPlugin.initialize(initializationSettings);
    
    // 3. Try to sync with server
    await fetchThresholds();
  }

  Future<void> _loadLocalThresholds() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final String? cached = prefs.getString('thresholds_cache');
      if (cached != null) {
        final Map<String, dynamic> data = json.decode(cached);
        data.forEach((k, v) {
          if (_thresholds.containsKey(k)) {
            _thresholds[k] = double.tryParse(v.toString()) ?? _thresholds[k]!;
          }
        });
        debugPrint("[ThresholdService] Local cache loaded");
      }
    } catch (e) {
      debugPrint("[ThresholdService] Cache load error: $e");
    }
  }

  Future<void> _saveLocalThresholds() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('thresholds_cache', json.encode(_thresholds));
      debugPrint("[ThresholdService] Local cache saved");
    } catch (e) {
      debugPrint("[ThresholdService] Cache save error: $e");
    }
  }

  Future<void> fetchThresholds() async {
    final prefs = await SharedPreferences.getInstance();
    final role = prefs.getString('user_role') ?? 'user';
    if (role.contains('admin')) return; // Bypass for administrators

    String? url = prefs.getString('server_ip');
    if (url == null || url.isEmpty) return;

    // Safety: ensure no double-slash and protocol is present
    if (url.endsWith('/')) url = url.substring(0, url.length - 1);
    final endpoint = url.contains('/api') ? "$url/config" : "$url/api/config";

    try {
      final response = await http.get(
        Uri.parse(endpoint),
        headers: {'ngrok-skip-browser-warning': 'true'},
      ).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        final Map<String, dynamic> data = json.decode(response.body);
        data.forEach((k, v) {
          if (_thresholds.containsKey(k)) {
            _thresholds[k] = double.tryParse(v.toString()) ?? _thresholds[k]!;
          }
        });
        await _saveLocalThresholds();
      }
    } catch (e) {
      debugPrint("[ThresholdService] Fetch error: $e");
    }
  }

  Future<void> updateThresholds(Map<String, String> newSettings) async {
    final prefs = await SharedPreferences.getInstance();
    final url = prefs.getString('server_ip');
    if (url == null || url.isEmpty) return;

    try {
      // Update local memory first for instant feedback
      newSettings.forEach((k, v) {
        if (_thresholds.containsKey(k)) {
          _thresholds[k] = double.tryParse(v) ?? _thresholds[k]!;
        }
      });
      await _saveLocalThresholds();

      // Send to server
      final response = await http.post(
        Uri.parse('$url/api/config'),
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        body: json.encode(newSettings),
      );

      // Mirror to Spandan Server
      try {
        final spandanConfigUrl = '${AppConfig.SPANDAN_SERVER_URL}/api/config';
        if (!url.contains("spandan.app")) {
          http.post(
            Uri.parse(spandanConfigUrl),
            headers: {
              'Content-Type': 'application/json',
              'ngrok-skip-browser-warning': 'true'
            },
            body: json.encode(newSettings),
          );
        }
      } catch (e) {}

      if (response.statusCode == 200) {
        debugPrint("[ThresholdService] Server updated successfully");
      }
    } catch (e) {
      debugPrint("[ThresholdService] Update error: $e");
    }
  }

  void checkVitals(double hr, double spo2, double temp) {
    if (_lastAlertTime != null && 
        DateTime.now().difference(_lastAlertTime!) < _alertCooldown) {
      return;
    }

    String? alertMsg;
    bool isCritical = false;

    // 1. Heart Rate Check (Using visible tiers)
    if (hr < _thresholds['hr_critical_low']! || hr > _thresholds['hr_critical_high']!) {
      alertMsg = "CRITICAL Heart Rate: ${hr.toStringAsFixed(0)} BPM";
      isCritical = true;
    } else if (hr < _thresholds['hr_warning_low']! || hr > _thresholds['hr_warning_high']!) {
      alertMsg = "Warning Heart Rate: ${hr.toStringAsFixed(0)} BPM";
      isCritical = false;
    }

    // 2. SpO2 Check
    if (spo2 <= _thresholds['spo2_critical']!) {
      alertMsg = "CRITICAL Low Oxygen: ${spo2.toStringAsFixed(0)}%";
      isCritical = true;
    } else if (spo2 < _thresholds['spo2_warning']!) {
      alertMsg = "Warning Low Oxygen: ${spo2.toStringAsFixed(0)}%";
      isCritical = false;
    }

    // 3. Temp Check
    if (temp > _thresholds['temp_critical_high']! || temp < _thresholds['temp_critical_low']!) {
      alertMsg = "CRITICAL Temperature: ${temp.toStringAsFixed(1)}°C";
      isCritical = true;
    } else if (temp > _thresholds['temp_warning_high']! || temp < _thresholds['temp_warning_low']!) {
      alertMsg = "Warning Temperature: ${temp.toStringAsFixed(1)}°C";
      isCritical = false;
    }

    if (alertMsg != null) {
      _lastAlertTime = DateTime.now();
      _triggerAlert(alertMsg, isCritical);
    }
  }

  void _triggerAlert(String message, bool isCritical) async {
    // Vibrate
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();
    bool enableVib = prefs.getBool('enable_vibration') ?? true;
    
    if (enableVib && await Vibration.hasVibrator() ?? false) {
      if (isCritical) {
        Vibration.vibrate(pattern: [0, 500, 200, 500]); // Stronger double pulse
      } else {
        Vibration.vibrate(duration: 500);
      }
    }

    // Notify
    showSystemNotification(
      isCritical ? "🚨 CRITICAL ALERT" : "⚠️ Health Warning",
      message,
      isCritical: isCritical,
    );
  }

  Future<void> showSystemNotification(String title, String body, {bool isCritical = false}) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();
    bool enableVib = prefs.getBool('enable_vibration') ?? true;

    final AndroidNotificationDetails androidPlatformChannelSpecifics =
        AndroidNotificationDetails(
      isCritical ? 'critical_alerts' : 'vital_alerts',
      isCritical ? 'Critical Health Alerts' : 'Vital Sign Alerts',
      importance: isCritical ? Importance.max : Importance.high,
      priority: isCritical ? Priority.high : Priority.defaultPriority,
      showWhen: true,
      playSound: true,
      enableVibration: enableVib,
    );
    final NotificationDetails platformChannelSpecifics =
        NotificationDetails(android: androidPlatformChannelSpecifics);

    await _notificationsPlugin.show(
      DateTime.now().millisecond,
      title,
      body,
      platformChannelSpecifics,
    );
  }
}
