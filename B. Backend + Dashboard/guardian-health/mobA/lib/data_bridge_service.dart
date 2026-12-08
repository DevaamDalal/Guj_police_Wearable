import 'dart:convert';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;

class DataBridgeService {
  static const String SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
  static const String CHAR_UUID    = "beb5483e-36e1-4688-b7f5-ea07361b26a8";

  void init() async {
    // 1. Scan for the specific device
    FlutterBluePlus.startScan(withServices: [Guid(SERVICE_UUID)]);
    
    FlutterBluePlus.scanResults.listen((results) async {
      for (ScanResult r in results) {
        if (r.device.platformName == "MySensorDevice") {
          await r.device.connect();
          _setupNotifications(r.device);
          FlutterBluePlus.stopScan();
        }
      }
    });
  }

  void _setupNotifications(BluetoothDevice device) async {
    List<BluetoothService> services = await device.discoverServices();
    for (var service in services) {
      if (service.uuid.toString() == SERVICE_UUID) {
        for (var char in service.characteristics) {
          if (char.uuid.toString() == CHAR_UUID) {
            // 2. Subscribe to BLE data
            await char.setNotifyValue(true);
            char.lastValueStream.listen((rawBytes) {
              String bleValue = utf8.decode(rawBytes);
              _enrichAndSend(bleValue);
            });
          }
        }
      }
    }
  }

  void _enrichAndSend(List<int> rawBytes) async {
    // Convert bytes to readable numbers (logic depends on your sensor format)
    // For example, if byte[0] is Heartrate and byte[1] is Temp:
    int heartRate = rawBytes[0];
    int temperature = rawBytes[1];

    Position pos = await Geolocator.getCurrentPosition();

    final payload = {
      "heartrate": heartRate,
      "temperature": temperature,
      "gps": {"lat": pos.latitude, "lng": pos.longitude},
      "timestamp": DateTime.now().toIso8601String()
    };

    await http.post(
      Uri.parse('http://172.21.177.68:3000/upload'),
      body: jsonEncode(payload),
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "my_super_secret_key_123",
        "ngrok-skip-browser-warning": "true"
      },
    );
  }
}