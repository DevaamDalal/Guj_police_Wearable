import 'package:flutter/material.dart';
import 'localization.dart';
import 'threshold_service.dart';
import 'main.dart'; // BridgeManager
import 'graph_painter.dart';
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
import 'app_config.dart';

class AdminSettingsScreen extends StatefulWidget {
  const AdminSettingsScreen({super.key});

  @override
  State<AdminSettingsScreen> createState() => _AdminSettingsScreenState();
}

class _AdminSettingsScreenState extends State<AdminSettingsScreen> {
  final ThresholdService _service = ThresholdService();
  bool _isLoading = true;

  // Local state for sliders (Heart Rate)
  double _hrWarningLow = 60.0;
  double _hrWarningHigh = 95.0;
  double _hrHighWarningLow = 50.0;
  double _hrHighWarningHigh = 110.0;
  double _hrCriticalLow = 45.0;
  double _hrCriticalHigh = 125.0;
  
  // Others
  double _spo2Warning = 94.0;
  double _spo2Critical = 90.0;
  double _tempWarningLow = 35.0;
  double _tempWarningHigh = 38.0;
  double _tempCriticalLow = 32.0;
  double _tempCriticalHigh = 40.0;

  // Network Settings
  final TextEditingController _serverUrlController = TextEditingController();
  final TextEditingController _wsUrlController = TextEditingController();
  final TextEditingController _appUrlController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _loadCurrentSettings();
  }

  Future<void> _loadCurrentSettings() async {
    await _service.fetchThresholds();
    if (mounted) {
      setState(() {
        _hrWarningLow = _service.thresholds['hr_warning_low'] ?? 60.0;
        _hrWarningHigh = _service.thresholds['hr_warning_high'] ?? 95.0;
        _hrHighWarningLow = _service.thresholds['hr_high_warning_low'] ?? 50.0;
        _hrHighWarningHigh = _service.thresholds['hr_high_warning_high'] ?? 110.0;
        _hrCriticalLow = _service.thresholds['hr_critical_low'] ?? 45.0;
        _hrCriticalHigh = _service.thresholds['hr_critical_high'] ?? 125.0;
        
        _spo2Warning = _service.thresholds['spo2_warning'] ?? 94.0;
        _spo2Critical = _service.thresholds['spo2_critical'] ?? 90.0;
        _tempWarningLow = _service.thresholds['temp_warning_low'] ?? 35.0;
        _tempWarningHigh = _service.thresholds['temp_warning_high'] ?? 38.0;
        _tempCriticalLow = _service.thresholds['temp_critical_low'] ?? 32.0;
        _tempCriticalHigh = _service.thresholds['temp_critical_high'] ?? 40.0;
        
        // Load Network Settings
        _loadNetworkSettings();
        _isLoading = false;
      });
    }
  }

  Future<void> _loadNetworkSettings() async {
    final prefs = await SharedPreferences.getInstance();
    _serverUrlController.text = (prefs.getString('server_ip') ?? "").isEmpty 
        ? AppConfig.DEFAULT_SERVER_URL 
        : (prefs.getString('server_base_url') ?? prefs.getString('server_ip') ?? "");
    
    // Auto-derive if missing
    _wsUrlController.text = prefs.getString('websocket_url') ?? _deriveWSUrl(_serverUrlController.text);
    _appUrlController.text = prefs.getString('app_own_url') ?? "http://localhost:3000";
  }

  String _deriveWSUrl(String url) {
    if (url.isEmpty) return "";
    String ws = url;
    if (ws.contains('ngrok') || ws.contains('loca.lt') || ws.contains('cloudflare') || ws.contains('.lt')) {
       ws = ws.replaceAll(RegExp(r'http://|https://'), 'wss://');
       if (!ws.startsWith('wss://')) ws = 'wss://$ws';
       ws = ws.replaceAll(':8080', '');
       if (ws.endsWith('/')) ws = ws.substring(0, ws.length - 1);
       ws = '$ws:443/ws';
    } else {
       if (!ws.startsWith('http')) ws = 'ws://$ws:8080/ws';
       else ws = ws.replaceAll('http://', 'ws://').replaceAll('https://', 'wss://').split('/api')[0];
       if (!ws.endsWith('/ws')) ws = ws.endsWith('/') ? '${ws}ws' : '$ws/ws';
    }
    return ws;
  }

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

  Future<void> _testConnectivity() async {
    setState(() => _isLoading = true);
    final url = _normalizeUrl(_serverUrlController.text);
    _serverUrlController.text = url;
    String probeUrl = url;
    if (!probeUrl.endsWith('/api')) {
       probeUrl = probeUrl.endsWith('/') ? '${probeUrl}api/health/status' : '$probeUrl/api/health/status';
    } else {
       probeUrl = '$probeUrl/health/status';
    }

    try {
      final response = await http.get(Uri.parse(probeUrl), headers: AppConfig.headers).timeout(const Duration(seconds: 5));
      if (response.statusCode == 200) {
        _showSnackBar("Server Connectivity Verified ✅", Colors.green);
        // Sync these settings immediately to memory
        await _saveNetworkSettings();
      } else {
        _showSnackBar("Server reached but returned ${response.statusCode}", Colors.orange);
      }
    } catch (e) {
      _showSnackBar("Network Failure: $e", Colors.red);
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _showSnackBar(String msg, Color color) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg), backgroundColor: color));
  }

  Future<void> _saveNetworkSettings() async {
    final prefs = await SharedPreferences.getInstance();
    final url = _normalizeUrl(_serverUrlController.text);
    _serverUrlController.text = url;
    
    await prefs.setString('server_base_url', url);
    await prefs.setString('websocket_url', _wsUrlController.text.trim());
    await prefs.setString('app_own_url', _appUrlController.text.trim());
    
    // Also update server_ip/port for legacy compatibility
    try {
      Uri uri = Uri.parse(url);
      await prefs.setString('server_ip', uri.host);
      await prefs.setInt('server_port', uri.port > 0 ? uri.port : 8080);
    } catch (e) {}

    // Update BridgeManager singleton immediately
    BridgeManager().serverIp = url;
    BridgeManager().serverPort = 8080; // Default
  }

  Future<void> _saveSettings() async {
    setState(() => _isLoading = true);
    await _saveNetworkSettings();
    await _service.updateThresholds({
      'hr_warning_low': _hrWarningLow.toStringAsFixed(0),
      'hr_warning_high': _hrWarningHigh.toStringAsFixed(0),
      'hr_high_warning_low': _hrHighWarningLow.toStringAsFixed(0),
      'hr_high_warning_high': _hrHighWarningHigh.toStringAsFixed(0),
      'hr_critical_low': _hrCriticalLow.toStringAsFixed(0),
      'hr_critical_high': _hrCriticalHigh.toStringAsFixed(0),
      'spo2_warning': _spo2Warning.toStringAsFixed(0),
      'spo2_critical': _spo2Critical.toStringAsFixed(0),
      'temp_warning_low': _tempWarningLow.toStringAsFixed(1),
      'temp_warning_high': _tempWarningHigh.toStringAsFixed(1),
      'temp_critical_low': _tempCriticalLow.toStringAsFixed(1),
      'temp_critical_high': _tempCriticalHigh.toStringAsFixed(1),
    });
    if (mounted) {
      setState(() => _isLoading = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(AppLocalizations.getString('settings_saved'))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(AppLocalizations.getString('admin_config_title'))),
      body: _isLoading 
        ? const Center(child: CircularProgressIndicator())
        : SingleChildScrollView(
            padding: const EdgeInsets.all(16.0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _buildHeader(AppLocalizations.getString('threshold_settings')),
                const SizedBox(height: 20),

                // Historical Data Section for Admin
                _buildSection(
                  title: "Historical Data Audit",
                  icon: Icons.history,
                  color: Colors.indigo,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(BridgeManager().historicalDateLabel ?? "Review Past Vitals", style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.blueGrey)),
                        IconButton(
                          icon: const Icon(Icons.calendar_month, color: Colors.indigo),
                          onPressed: () async {
                            final picked = await showDatePicker(
                              context: context,
                              initialDate: DateTime.now(),
                              firstDate: DateTime(2025),
                              lastDate: DateTime.now(),
                            );
                            if (picked != null) {
                              await BridgeManager().recoverServerData(date: DateFormat('yyyy-MM-dd').format(picked));
                              setState(() {}); // Refresh this screen
                            }
                          },
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    ListenableBuilder(
                      listenable: BridgeManager(),
                      builder: (context, _) {
                        final manager = BridgeManager();
                        return Container(
                          height: 180,
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(color: Colors.grey.shade50, borderRadius: BorderRadius.circular(12), border: Border.all(color: Colors.grey.shade200)),
                          child: LayoutBuilder(builder: (context, constraints) {
                            return GestureDetector(
                              onPanUpdate: (details) => manager.updateSelection(details.localPosition.dx, details.localPosition.dy, constraints.maxWidth),
                              onPanEnd: (_) => manager.clearSelection(),
                              onTapDown: (details) => manager.onGraphTap(details.localPosition.dx, details.localPosition.dy, constraints.maxWidth),
                              onTapCancel: () => manager.clearSelection(),
                              child: CustomPaint(
                                size: Size.infinite,
                                painter: SparklinePainter(
                                  times: List<DateTime>.from(manager.filteredHistory['times']!),
                                  battHistory: List<double>.from(manager.filteredHistory['batt']!),
                                  selectionX: manager.selectionX,
                                  selectionY: manager.selectionY,
                                  selectionIndex: manager.selectionIndex,
                                  series: [
                                    GraphSeries(data: List<double>.from(manager.filteredHistory['hr']!), color: Colors.teal, min: 25, max: 115, type: 'hr'),
                                    GraphSeries(data: List<double>.from(manager.filteredHistory['spo2']!), color: Colors.blue, min: 25, max: 115, type: 'spo2'),
                                    GraphSeries(data: List<double>.from(manager.filteredHistory['temp']!).map((t) => manager.convertTemp(t)).toList(), color: Colors.purple, min: 25, max: 115, type: 'temp'),
                                  ],
                                ),
                              ),
                            );
                          }),
                        );
                      },
                    ),
                    const SizedBox(height: 12),
                    Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                      _buildLegendItem("HR", Colors.teal), const SizedBox(width: 8),
                      _buildLegendItem("SpO2", Colors.blue), const SizedBox(width: 8),
                      _buildLegendItem("Temp", Colors.purple),
                    ]),
                  ],
                ),
                const SizedBox(height: 10),
                
                // Heart Rate
                _buildSection(
                  title: AppLocalizations.getString('hr_thresholds'),
                  icon: Icons.favorite,
                  color: Colors.red,
                  children: [
                    Text("Warning (Zone 1)", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.indigo)),
                    _buildSliderRow(AppLocalizations.getString('low_warning'), _hrWarningLow, 30, 100, (v) => setState(() => _hrWarningLow = v), "BPM"),
                    _buildSliderRow(AppLocalizations.getString('high_warning'), _hrWarningHigh, 80, 180, (v) => setState(() => _hrWarningHigh = v), "BPM"),
                    const Divider(),
                    Text("High Warning (Zone 2)", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.orange)),
                    _buildSliderRow(AppLocalizations.getString('low_warning'), _hrHighWarningLow, 30, 100, (v) => setState(() => _hrHighWarningLow = v), "BPM"),
                    _buildSliderRow(AppLocalizations.getString('high_warning'), _hrHighWarningHigh, 80, 180, (v) => setState(() => _hrHighWarningHigh = v), "BPM"),
                    const Divider(),
                    Text("Critical (Zone 3)", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.red)),
                    _buildSliderRow(AppLocalizations.getString('low_warning'), _hrCriticalLow, 30, 100, (v) => setState(() => _hrCriticalLow = v), "BPM"),
                    _buildSliderRow(AppLocalizations.getString('high_warning'), _hrCriticalHigh, 80, 220, (v) => setState(() => _hrCriticalHigh = v), "BPM"),
                  ],
                ),

                // SpO2
                _buildSection(
                  title: AppLocalizations.getString('spo2_thresholds'),
                  icon: Icons.air,
                  color: Colors.blue,
                  children: [
                    _buildSliderRow(AppLocalizations.getString('low_warning'), _spo2Warning, 85, 98, (v) => setState(() => _spo2Warning = v), "%"),
                    _buildSliderRow(AppLocalizations.getString('critical_level'), _spo2Critical, 80, 95, (v) => setState(() => _spo2Critical = v), "%"),
                  ],
                ),

                // Temp
                _buildSection(
                  title: AppLocalizations.getString('temp_thresholds'),
                  icon: Icons.thermostat,
                  color: Colors.orange,
                  children: [
                    Text("Warning (Zone 1)", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.indigo)),
                    _buildSliderRow(AppLocalizations.getString('low_warning'), _tempWarningLow, 28.0, 36.0, (v) => setState(() => _tempWarningLow = v), "°C", isDecimal: true),
                    _buildSliderRow(AppLocalizations.getString('high_warning'), _tempWarningHigh, 37.0, 39.0, (v) => setState(() => _tempWarningHigh = v), "°C", isDecimal: true),
                    const Divider(),
                    Text("Critical (Zone 2)", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.red)),
                    _buildSliderRow(AppLocalizations.getString('low_warning'), _tempCriticalLow, 25.0, 33.0, (v) => setState(() => _tempCriticalLow = v), "°C", isDecimal: true),
                    _buildSliderRow(AppLocalizations.getString('high_warning'), _tempCriticalHigh, 39.0, 43.0, (v) => setState(() => _tempCriticalHigh = v), "°C", isDecimal: true),
                  ],
                ),

                // Unit Settings
                _buildSection(
                  title: "Display Settings",
                  icon: Icons.settings_display,
                  color: Colors.blueGrey,
                  children: [
                    ListTile(
                      title: const Text("Temperature Unit"),
                      trailing: SegmentedButton<String>(
                        segments: const [
                          ButtonSegment(value: 'C', label: Text("Celsius")),
                          ButtonSegment(value: 'F', label: Text("Fahrenheit")),
                        ],
                        selected: {BridgeManager().tempUnit},
                        onSelectionChanged: (Set<String> newSelection) {
                          setState(() {
                            BridgeManager().setTempUnit(newSelection.first);
                          });
                        },
                      ),
                    ),
                  ],
                ),

                // Network & Deployment Configuration
                _buildSection(
                  title: "Deployment & Server Configuration",
                  icon: Icons.cloud_sync,
                  color: Colors.teal,
                  children: [
                    TextField(
                      controller: _serverUrlController,
                      decoration: const InputDecoration(
                        labelText: "Server Primary URL",
                        hintText: "https://your-server.com",
                        prefixIcon: Icon(Icons.link, color: Colors.teal),
                        border: OutlineInputBorder(),
                        helperText: "Used for API and primary data ingestion",
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _wsUrlController,
                      decoration: const InputDecoration(
                        labelText: "WebSocket Gateway",
                        hintText: "wss://your-server.com/ws",
                        prefixIcon: Icon(Icons.swap_calls, color: Colors.teal),
                        border: OutlineInputBorder(),
                        helperText: "Real-time bi-directional data stream",
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _appUrlController,
                      decoration: const InputDecoration(
                        labelText: "App Ingress Identifier",
                        hintText: "http://client-endpoint",
                        prefixIcon: Icon(Icons.phone_android, color: Colors.teal),
                        border: OutlineInputBorder(),
                        helperText: "App's own internal visibility URL",
                      ),
                    ),
                    const SizedBox(height: 20),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        onPressed: _testConnectivity,
                        icon: const Icon(Icons.bolt),
                        label: const Text("Ping Server & Transmit Sync Data"),
                        style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          foregroundColor: Colors.teal,
                          side: const BorderSide(color: Colors.teal),
                        ),
                      ),
                    ),
                  ],
                ),

                const SizedBox(height: 32),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: _saveSettings,
                    icon: const Icon(Icons.save),
                    label: Text(AppLocalizations.getString('save_settings')),
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      backgroundColor: Colors.indigo,
                      foregroundColor: Colors.white,
                    ),
                  ),
                ),
                const SizedBox(height: 40),
              ],
            ),
          ),
    );
  }

  Widget _buildHeader(String title) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: Colors.indigo)),
        const SizedBox(height: 4),
        Container(width: 60, height: 4, decoration: BoxDecoration(color: Colors.indigo, borderRadius: BorderRadius.circular(2))),
      ],
    );
  }

  Widget _buildSection({required String title, required IconData icon, required Color color, required List<Widget> children}) {
    return Card(
      margin: const EdgeInsets.only(bottom: 24),
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: Colors.grey.shade200)),
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon, color: color, size: 20),
                const SizedBox(width: 8),
                Text(title, style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: color)),
              ],
            ),
            const Divider(height: 24),
            ...children,
          ],
        ),
      ),
    );
  }

  Widget _buildSliderRow(String label, double value, double min, double max, ValueChanged<double> onChanged, String unit, {bool isDecimal = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(label, style: TextStyle(fontSize: 14, color: Colors.grey.shade700)),
              Text("${value.toStringAsFixed(isDecimal ? 1 : 0)} $unit", style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.indigo)),
            ],
          ),
          Slider(
            value: value,
            min: min,
            max: max,
            activeColor: Colors.indigo,
            inactiveColor: Colors.indigo.withOpacity(0.1),
            onChanged: onChanged,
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
