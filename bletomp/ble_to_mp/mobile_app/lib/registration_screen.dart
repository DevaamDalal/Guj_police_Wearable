import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
import 'app_config.dart';
import 'localization.dart';

class RegistrationScreen extends StatefulWidget {
  const RegistrationScreen({super.key});

  @override
  State<RegistrationScreen> createState() => _RegistrationScreenState();
}

class _RegistrationScreenState extends State<RegistrationScreen> {
  final _formKey = GlobalKey<FormState>();
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _hrpnController = TextEditingController();
  final TextEditingController _mobileController = TextEditingController();
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _addressController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  final TextEditingController _deptController = TextEditingController();

  String? _selectedPosition;
  String? _selectedDept;
  List<dynamic> _positions = [];
  List<dynamic> _departments = [];
  bool _isLoading = false;

  @override
  void initState() {
    super.initState();
    _fetchMetaData();
  }

  Future<void> _fetchMetaData() async {
    setState(() => _isLoading = true);
    try {
      final posRes = await http.get(
        Uri.parse("${AppConfig.DEFAULT_SERVER_URL}/api/positions"),
        headers: AppConfig.headers,
      );
      final deptRes = await http.get(
        Uri.parse("${AppConfig.DEFAULT_SERVER_URL}/api/departments"),
        headers: AppConfig.headers,
      );

      if (posRes.statusCode == 200) {
        setState(() => _positions = jsonDecode(posRes.body));
      }
      if (deptRes.statusCode == 200) {
        setState(() => _departments = jsonDecode(deptRes.body));
      }
    } catch (e) {
      debugPrint("Metadata Fetch Error: $e");
    } finally {
      setState(() => _isLoading = false);
    }
  }

  Future<void> _handleRegister() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isLoading = true);
    try {
      final res = await http.post(
        Uri.parse("${AppConfig.DEFAULT_SERVER_URL}/api/add-member"),
        headers: AppConfig.headers,
        body: jsonEncode({
          "name": _nameController.text,
          "special_no": _hrpnController.text,
          "mobile": _mobileController.text,
          "email": _emailController.text,
          "dept_id": _selectedDept == "OTHER" ? _deptController.text.trim() : (_departments.firstWhere((d) => d['dept_id'].toString() == _selectedDept, orElse: () => null)?['dept_name'] ?? _selectedDept ?? _deptController.text.trim()),
          "position_id": _selectedPosition,
          "address": _addressController.text,
          "password": _passwordController.text,
          "role": "user"
        }),
      );
       
      // Parallel Mirror to Secondary Server (Parallel Ingestion Support)
      try {
        final secondaryRegUrl = "${AppConfig.SECONDARY_SERVER_URL}/api/add-member";
        // Resolve Textual Rank for strict schema matching
        String? selectedRank;
        try {
          selectedRank = _positions.firstWhere(
            (p) => p['pos_id'].toString() == _selectedPosition, 
            orElse: () => null
          )?['title'];
        } catch (e) {}

        http.post(
          Uri.parse(secondaryRegUrl),
          headers: AppConfig.headers,
          body: jsonEncode({
            "name": _nameController.text,
            "badgeId": _hrpnController.text, // Mapped Key
            "password": _passwordController.text,
            "role": "SUBDISTRICT_OFFICER", // Hardcoded fallback override
            "stationId": int.tryParse(_selectedDept ?? "") ?? 1, // STRICT INTEGER CAST
            "rank": selectedRank ?? _selectedPosition, // Preferred Human-Readable Text
            "phone": _mobileController.text, // Mapped Key
            "bloodGroup": "N/A", // Null Placeholder
            "email": _emailController.text
          }),
        ).timeout(const Duration(seconds: 10));
      } catch (e) {
        debugPrint("Secondary Registration Sync Error: $e");
      }

      // Parallel Mirror to Spandan Server
      try {
        final spandanRegUrl = "${AppConfig.SPANDAN_SERVER_URL}/api/add-member";
        if (AppConfig.DEFAULT_SERVER_URL != AppConfig.SPANDAN_SERVER_URL) {
          http.post(
            Uri.parse(spandanRegUrl),
            headers: AppConfig.headers,
            body: jsonEncode({
              "name": _nameController.text,
              "special_no": _hrpnController.text,
              "mobile": _mobileController.text,
              "email": _emailController.text,
              "dept_id": _selectedDept == "OTHER" ? _deptController.text.trim() : (_departments.firstWhere((d) => d['dept_id'].toString() == _selectedDept, orElse: () => null)?['dept_name'] ?? _selectedDept ?? _deptController.text.trim()),
              "position_id": _selectedPosition,
              "address": _addressController.text,
              "password": _passwordController.text,
              "role": "user"
            }),
          ).timeout(const Duration(seconds: 10));
          debugPrint("Spandan Registration Sync Dispatched -> $spandanRegUrl");
        } else {
          debugPrint("Spandan Registration Sync skipped (already primary)");
        }
      } catch (e) {
        debugPrint("Spandan Registration Sync Error: $e");
      }

      final data = jsonDecode(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
                content: Text(AppLocalizations.getString('register_success')),
                backgroundColor: Colors.green),
          );
          Navigator.pop(context); // Go back to login
        }
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
                content: Text(data['error'] ??
                    AppLocalizations.getString('register_fail')),
                backgroundColor: Colors.red),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
              content: Text("Server Connection Error"),
              backgroundColor: Colors.red),
        );
      }
    } finally {
      setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    Color primaryColor = const Color(0xFF2E235C);

    return Scaffold(
      appBar: AppBar(
        title: Text(AppLocalizations.getString('register_title')),
        backgroundColor: primaryColor,
        foregroundColor: Colors.white,
      ),
      body: _isLoading && _positions.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildField(_nameController,
                        AppLocalizations.getString('full_name'), Icons.person),
                    _buildField(_hrpnController,
                        AppLocalizations.getString('hrpn_no'), Icons.badge),
                    _buildField(_mobileController,
                        AppLocalizations.getString('mobile_no'), Icons.phone,
                        keyboardType: TextInputType.phone),
                    _buildField(_emailController,
                        AppLocalizations.getString('email_id'), Icons.email,
                        keyboardType: TextInputType.emailAddress),
                    const SizedBox(height: 16),
                    DropdownButtonFormField<String>(
                      initialValue: _selectedDept,
                      decoration: InputDecoration(
                        labelText: AppLocalizations.getString('select_dept'),
                        border: const OutlineInputBorder(),
                        prefixIcon: const Icon(Icons.business),
                      ),
                      items: [
                        ..._departments.map((d) => DropdownMenuItem(
                              value: d['dept_id'].toString(),
                              child: Text(d['dept_name']),
                            )),
                        const DropdownMenuItem(
                            value: "OTHER", child: Text("Other / New Unit")),
                      ],
                      onChanged: (v) => setState(() => _selectedDept = v),
                      validator: (v) => v == null
                          ? AppLocalizations.getString('required')
                          : null,
                    ),
                    if (_selectedDept == "OTHER") ...[
                      const SizedBox(height: 16),
                      _buildField(_deptController, "Enter Unit Name",
                          Icons.add_business),
                    ],
                    const SizedBox(height: 16),
                    DropdownButtonFormField<String>(
                      initialValue: _selectedPosition,
                      decoration: InputDecoration(
                        labelText: AppLocalizations.getString('select_pos'),
                        border: const OutlineInputBorder(),
                        prefixIcon: const Icon(Icons.work),
                      ),
                      items: _positions
                          .map((p) => DropdownMenuItem(
                                value: p['pos_id'].toString(),
                                child: Text(p['title']),
                              ))
                          .toList(),
                      onChanged: (v) => setState(() => _selectedPosition = v),
                      validator: (v) => v == null
                          ? AppLocalizations.getString('required')
                          : null,
                    ),
                    _buildField(
                        _addressController,
                        AppLocalizations.getString('address'),
                        Icons.location_on),
                    _buildField(_passwordController,
                        AppLocalizations.getString('password'), Icons.lock,
                        obscureText: true),
                    const SizedBox(height: 32),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: _isLoading ? null : _handleRegister,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: primaryColor,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 16),
                          shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(8)),
                        ),
                        child: _isLoading
                            ? const CircularProgressIndicator(
                                color: Colors.white)
                            : Text(AppLocalizations.getString('register_btn'),
                                style: const TextStyle(
                                    fontSize: 18, fontWeight: FontWeight.bold)),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _buildField(
      TextEditingController controller, String label, IconData icon,
      {TextInputType keyboardType = TextInputType.text,
      bool obscureText = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: TextFormField(
        controller: controller,
        decoration: InputDecoration(
          labelText: label,
          border: const OutlineInputBorder(),
          prefixIcon: Icon(icon),
        ),
        keyboardType: keyboardType,
        obscureText: obscureText,
        validator: (v) =>
            v!.isEmpty ? AppLocalizations.getString('required') : null,
      ),
    );
  }
}
