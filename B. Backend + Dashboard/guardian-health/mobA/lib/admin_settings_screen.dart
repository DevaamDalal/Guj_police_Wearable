import 'package:flutter/material.dart';
import 'localization.dart';
import 'threshold_service.dart';
import 'main.dart'; // BridgeManager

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
        _isLoading = false;
      });
    }
  }

  Future<void> _saveSettings() async {
    setState(() => _isLoading = true);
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
}
