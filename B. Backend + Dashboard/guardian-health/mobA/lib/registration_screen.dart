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

  String? _selectedGender;
  final TextEditingController _dobController = TextEditingController();
  final TextEditingController _emergencyContactController = TextEditingController();
  final TextEditingController _emergencyContact2Controller = TextEditingController();
  final TextEditingController _heightController = TextEditingController();
  final TextEditingController _weightController = TextEditingController();
  final TextEditingController _otherDiseaseController = TextEditingController();

  bool _hasHighBp = false;
  bool _hasDiabetes = false;
  bool _hasOtherDisease = false;

  @override
  void initState() {
    super.initState();
    _fetchMetaData();
  }

  Future<void> _fetchMetaData() async {
    setState(() => _isLoading = true);
    try {
      final posRes = await http.get(Uri.parse("${AppConfig.DEFAULT_SERVER_URL}/api/positions"));
      final deptRes = await http.get(Uri.parse("${AppConfig.DEFAULT_SERVER_URL}/api/departments"));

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
        Uri.parse("${AppConfig.DEFAULT_SERVER_URL}/api/auth/register"),
        headers: {"Content-Type": "application/json"},
        body: jsonEncode({
          "name": _nameController.text,
          "special_no": _hrpnController.text,
          "mobile": _mobileController.text,
          "email": _emailController.text,
          "dept_id": _selectedDept ?? _deptController.text,
          "position_id": _selectedPosition,
          "address": _addressController.text,
          "password": _passwordController.text,
          "gender": _selectedGender,
          "dob": _dobController.text,
          "emergencyContact": _emergencyContactController.text,
          "emergencyContact2": _emergencyContact2Controller.text,
          "height": int.tryParse(_heightController.text) ?? 0,
          "weight": int.tryParse(_weightController.text) ?? 0,
          "hasHighBp": _hasHighBp,
          "hasDiabetes": _hasDiabetes,
          "otherDisease": _hasOtherDisease ? _otherDiseaseController.text : ""
        }),
      );

      final data = jsonDecode(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(AppLocalizations.getString('register_success')), backgroundColor: Colors.green),
          );
          Navigator.pop(context); // Go back to login
        }
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(data['error'] ?? AppLocalizations.getString('register_fail')), backgroundColor: Colors.red),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text("Server Connection Error"), backgroundColor: Colors.red),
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
                    _buildField(_nameController, AppLocalizations.getString('full_name'), Icons.person),
                    _buildField(_hrpnController, AppLocalizations.getString('hrpn_no'), Icons.badge),
                    _buildField(_mobileController, AppLocalizations.getString('mobile_no'), Icons.phone, keyboardType: TextInputType.phone),
                    _buildField(_emailController, AppLocalizations.getString('email_id'), Icons.email, keyboardType: TextInputType.emailAddress),
                    
                    const SizedBox(height: 16),
                    DropdownButtonFormField<String>(
                      value: _selectedDept,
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
                        const DropdownMenuItem(value: "OTHER", child: Text("Other / New Unit")),
                      ],
                      onChanged: (v) => setState(() => _selectedDept = v),
                      validator: (v) => v == null ? AppLocalizations.getString('required') : null,
                    ),
                    
                    if (_selectedDept == "OTHER") ...[
                      const SizedBox(height: 16),
                      _buildField(_deptController, "Enter Unit Name", Icons.add_business),
                    ],

                    const SizedBox(height: 16),
                    DropdownButtonFormField<String>(
                      value: _selectedPosition,
                      decoration: InputDecoration(
                        labelText: AppLocalizations.getString('select_pos'),
                        border: const OutlineInputBorder(),
                        prefixIcon: const Icon(Icons.work),
                      ),
                      items: _positions.map((p) => DropdownMenuItem(
                            value: p['pos_id'].toString(),
                            child: Text(p['title']),
                          )).toList(),
                      onChanged: (v) => setState(() => _selectedPosition = v),
                      validator: (v) => v == null ? AppLocalizations.getString('required') : null,
                    ),

                    _buildField(_addressController, AppLocalizations.getString('address'), Icons.location_on),
                    _buildField(_passwordController, AppLocalizations.getString('password'), Icons.lock, obscureText: true),

                    // Gender Dropdown
                    const SizedBox(height: 16),
                    DropdownButtonFormField<String>(
                      value: _selectedGender,
                      decoration: const InputDecoration(
                        labelText: "Gender",
                        border: OutlineInputBorder(),
                        prefixIcon: Icon(Icons.transgender),
                      ),
                      items: const [
                        DropdownMenuItem(value: "male", child: Text("Male")),
                        DropdownMenuItem(value: "female", child: Text("Female")),
                        DropdownMenuItem(value: "other", child: Text("Other")),
                      ],
                      onChanged: (v) => setState(() => _selectedGender = v),
                      validator: (v) => v == null ? "Required" : null,
                    ),
                    const SizedBox(height: 16),

                    // DOB Field
                    _buildField(_dobController, "Date of Birth (DD-MM-YYYY)", Icons.calendar_today, keyboardType: TextInputType.datetime),

                    // Height & Weight Fields
                    Row(
                      children: [
                        Expanded(
                          child: _buildField(_heightController, "Height (cm)", Icons.height, keyboardType: TextInputType.number),
                        ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: _buildField(_weightController, "Weight (kg)", Icons.monitor_weight, keyboardType: TextInputType.number),
                        ),
                      ],
                    ),

                    // Emergency Contacts
                    _buildField(_emergencyContactController, "Emergency Contact 1 (Phone)", Icons.contact_phone, keyboardType: TextInputType.phone),
                    _buildField(_emergencyContact2Controller, "Emergency Contact 2 (Phone)", Icons.contact_phone, keyboardType: TextInputType.phone),

                    // Self Declare Diseases Checklist
                    const SizedBox(height: 16),
                    const Text(
                      "Self-Declared Diseases / Conditions",
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.blueGrey),
                    ),
                    CheckboxListTile(
                      title: const Text("High Blood Pressure"),
                      value: _hasHighBp,
                      onChanged: (v) => setState(() => _hasHighBp = v ?? false),
                      controlAffinity: ListTileControlAffinity.leading,
                      contentPadding: EdgeInsets.zero,
                    ),
                    CheckboxListTile(
                      title: const Text("Sugar or Diabetes"),
                      value: _hasDiabetes,
                      onChanged: (v) => setState(() => _hasDiabetes = v ?? false),
                      controlAffinity: ListTileControlAffinity.leading,
                      contentPadding: EdgeInsets.zero,
                    ),
                    CheckboxListTile(
                      title: const Text("Other Disease / Condition"),
                      value: _hasOtherDisease,
                      onChanged: (v) => setState(() => _hasOtherDisease = v ?? false),
                      controlAffinity: ListTileControlAffinity.leading,
                      contentPadding: EdgeInsets.zero,
                    ),

                    if (_hasOtherDisease) ...[
                      const SizedBox(height: 8),
                      _buildField(_otherDiseaseController, "Write Disease Name", Icons.medical_services),
                    ],

                    const SizedBox(height: 32),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: _isLoading ? null : _handleRegister,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: primaryColor,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 16),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                        child: _isLoading 
                          ? const CircularProgressIndicator(color: Colors.white)
                          : Text(AppLocalizations.getString('register_btn'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _buildField(TextEditingController controller, String label, IconData icon, {TextInputType keyboardType = TextInputType.text, bool obscureText = false}) {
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
        validator: (v) => v!.isEmpty ? AppLocalizations.getString('required') : null,
      ),
    );
  }
}
