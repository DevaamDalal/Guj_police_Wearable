import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'localization.dart';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'app_config.dart';

// ----------------------------------------------------------------------
// SCREEN 3: PROFILE SETTINGS
// ----------------------------------------------------------------------
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  final TextEditingController _loginIdController = TextEditingController();
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _idController = TextEditingController();
  final TextEditingController _phoneController = TextEditingController();
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _addressController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController(text: "********");
  final TextEditingController _otpController = TextEditingController();
  final TextEditingController _newPasswordController = TextEditingController();

  final TextEditingController _genderController = TextEditingController();
  final TextEditingController _dobController = TextEditingController();
  final TextEditingController _emergencyContact1Controller = TextEditingController();
  final TextEditingController _emergencyContact2Controller = TextEditingController();
  final TextEditingController _heightController = TextEditingController();
  final TextEditingController _weightController = TextEditingController();
  final TextEditingController _otherDiseaseController = TextEditingController();

  bool _hasHighBp = false;
  bool _hasDiabetes = false;
  bool _hasOtherDisease = false;
  
  String? _loginType;
  int _resetStep = 0; // 0: None, 1: Enter OTP, 2: Enter New Pass
  bool _isRequesting = false;

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  Future<void> _loadProfile() async {
    final prefs = await SharedPreferences.getInstance();
    setState(() {
      _nameController.text = prefs.getString('officer_name') ?? "";
      _idController.text = prefs.getString('officer_badge') ?? prefs.getString('dept_id') ?? "";
      _phoneController.text = prefs.getString('officer_phone') ?? "";
      _emailController.text = prefs.getString('officer_email') ?? "";
      _addressController.text = prefs.getString('officer_address') ?? "";
      _loginIdController.text = prefs.getString('login_id') ?? "";
      _loginType = prefs.getString('login_type');

      _genderController.text = prefs.getString('officer_gender') ?? "";
      _dobController.text = prefs.getString('officer_dob') ?? "";
      _emergencyContact1Controller.text = prefs.getString('officer_emergency_contact') ?? "";
      _emergencyContact2Controller.text = prefs.getString('officer_emergency_contact_2') ?? "";
      _heightController.text = prefs.getString('officer_height') ?? "";
      _weightController.text = prefs.getString('officer_weight') ?? "";

      _hasHighBp = prefs.getBool('officer_has_high_bp') ?? false;
      _hasDiabetes = prefs.getBool('officer_has_diabetes') ?? false;
      _hasOtherDisease = (prefs.getString('officer_other_disease') ?? "").isNotEmpty;
      _otherDiseaseController.text = prefs.getString('officer_other_disease') ?? "";
    });
  }

  Future<void> _saveProfile() async {
    setState(() => _isRequesting = true);
    try {
      final prefs = await SharedPreferences.getInstance();
      String? baseUrl = prefs.getString('server_base_url') ?? prefs.getString('server_ip');
      String? sessionCookie = prefs.getString('session_cookie');
      String? authToken = prefs.getString('auth_token');

      if (baseUrl == null || baseUrl.isEmpty || baseUrl.contains("192.168") || baseUrl.contains("10.195")) {
        baseUrl = AppConfig.DEFAULT_SERVER_URL;
      }

      // Ngrok Cleanup
      if (baseUrl.contains('ngrok')) {
        baseUrl = baseUrl.replaceAll(RegExp(r'http://'), 'https://');
        if (!baseUrl.startsWith('https')) baseUrl = 'https://$baseUrl';
        baseUrl = baseUrl.replaceAll(':8080', '').replaceAll(':443', '');
      } else if (!baseUrl.startsWith('http')) {
        baseUrl = 'http://$baseUrl:8080';
      }

      if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length - 1);
      final url = "$baseUrl/api/auth/update-profile";

      final Map<String, String> requestHeaders = {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "69420"
      };
      if (sessionCookie != null) {
        requestHeaders["cookie"] = sessionCookie;
      }
      if (authToken != null) {
        requestHeaders["Authorization"] = "Bearer $authToken";
      }

      final res = await http.post(
        Uri.parse(url),
        headers: requestHeaders,
        body: jsonEncode({
          "name": _nameController.text,
          "mobile": _phoneController.text,
          "email": _emailController.text,
          "address": _addressController.text,
          "gender": _genderController.text,
          "dob": _dobController.text,
          "emergencyContact": _emergencyContact1Controller.text,
          "emergencyContact2": _emergencyContact2Controller.text,
          "height": int.tryParse(_heightController.text) ?? 0,
          "weight": int.tryParse(_weightController.text) ?? 0,
          "hasHighBp": _hasHighBp,
          "hasDiabetes": _hasDiabetes,
          "otherDisease": _hasOtherDisease ? _otherDiseaseController.text : ""
        })
      ).timeout(const Duration(seconds: 15));

      final data = jsonDecode(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        // Update SharedPreferences
        final profile = data['profile'];
        if (profile != null) {
          await prefs.setString('officer_name', profile['name'] ?? "Unknown");
          await prefs.setString('officer_phone', profile['mobile'] ?? "");
          await prefs.setString('officer_email', profile['email'] ?? "");
          await prefs.setString('officer_address', profile['address'] ?? "");

          await prefs.setString('officer_gender', profile['gender'] ?? "");
          await prefs.setString('officer_dob', profile['dob'] ?? "");
          await prefs.setString('officer_emergency_contact', profile['emergencyContact'] ?? "");
          await prefs.setString('officer_emergency_contact_2', profile['emergencyContact2'] ?? "");
          await prefs.setString('officer_height', profile['height']?.toString() ?? "");
          await prefs.setString('officer_weight', profile['weight']?.toString() ?? "");
          await prefs.setBool('officer_has_high_bp', profile['hasHighBp'] ?? false);
          await prefs.setBool('officer_has_diabetes', profile['hasDiabetes'] ?? false);
          await prefs.setString('officer_other_disease', profile['otherDisease'] ?? "");
        }
        
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text("Profile updated successfully!"), backgroundColor: Colors.green));
          _loadProfile();
        }
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(data['error'] ?? "Failed to update profile"), backgroundColor: Colors.red));
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text("Error updating profile"), backgroundColor: Colors.red));
      }
    } finally {
      setState(() => _isRequesting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(AppLocalizations.getString('profile_title'))),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(AppLocalizations.getString('auth_identity'), style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.indigo)),
                const SizedBox(height: 8),
                TextFormField(
                  controller: _loginIdController,
                  readOnly: true,
                  decoration: InputDecoration(
                    labelText: AppLocalizations.getString('verified_id'),
                    prefixIcon: const Icon(Icons.verified_user, color: Colors.green),
                    filled: true,
                    border: const OutlineInputBorder(),
                    helperText: AppLocalizations.getString('otp_helper'),
                  ),
                ),
                const SizedBox(height: 24),
                const Divider(),
                const SizedBox(height: 16),
                Text(AppLocalizations.getString('profile_title'), style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.blueGrey)),
                const SizedBox(height: 16),
                _buildEditableField(_nameController, AppLocalizations.getString('name'), Icons.person),
                const SizedBox(height: 16),
                _buildEditableField(_idController, AppLocalizations.getString('dept_id'), Icons.badge, readOnly: true),
                const SizedBox(height: 16),
                _buildEditableField(_phoneController, AppLocalizations.getString('phone'), Icons.phone_android, keyboardType: TextInputType.phone),
                const SizedBox(height: 16),
                _buildEditableField(_emailController, AppLocalizations.getString('email'), Icons.email, keyboardType: TextInputType.emailAddress),
                const SizedBox(height: 16),
                _buildEditableField(_addressController, AppLocalizations.getString('address'), Icons.location_on, maxLines: 2),
                const SizedBox(height: 16),
                _buildEditableField(_genderController, "Gender", Icons.transgender),
                const SizedBox(height: 16),
                _buildEditableField(_dobController, "Date of Birth (DD-MM-YYYY)", Icons.calendar_today, keyboardType: TextInputType.datetime),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: _buildEditableField(_heightController, "Height (cm)", Icons.height, keyboardType: TextInputType.number),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: _buildEditableField(_weightController, "Weight (kg)", Icons.monitor_weight, keyboardType: TextInputType.number),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                _buildEditableField(_emergencyContact1Controller, "Emergency Contact 1 (Phone)", Icons.contact_phone, keyboardType: TextInputType.phone),
                const SizedBox(height: 16),
                _buildEditableField(_emergencyContact2Controller, "Emergency Contact 2 (Phone)", Icons.contact_phone, keyboardType: TextInputType.phone),
                const SizedBox(height: 24),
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
                  _buildEditableField(_otherDiseaseController, "Write Disease Name", Icons.medical_services),
                ],
                const SizedBox(height: 24),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: _isRequesting ? null : _saveProfile,
                    icon: const Icon(Icons.save),
                    label: _isRequesting 
                      ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Text("Save Profile Changes"),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.indigo,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                  ),
                ),
                
                const SizedBox(height: 24),
                const Divider(),
                const SizedBox(height: 16),
                Text(AppLocalizations.getString('password'), style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.indigo)),
                const SizedBox(height: 16),
                _buildReadOnlyField(_passwordController, AppLocalizations.getString('password'), Icons.lock, obscure: true),
                
                const SizedBox(height: 16),
                if (_resetStep == 0)
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      onPressed: _isRequesting ? null : _startResetFlow,
                      icon: const Icon(Icons.lock_reset),
                      label: _isRequesting 
                        ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : Text(AppLocalizations.getString('reset_password')),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.orange.shade700,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                      ),
                    ),
                  )
                else if (_resetStep == 1) ...[
                  // Step 1: Enter OTP
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(color: Colors.orange.shade50, borderRadius: BorderRadius.circular(12), border: Border.all(color: Colors.orange.shade200)),
                    child: Column(
                      children: [
                        Text("Verifying Phone: ${_phoneController.text}", style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _otpController,
                          obscureText: true,
                          decoration: InputDecoration(
                            labelText: AppLocalizations.getString('enter_otp'),
                            prefixIcon: const Icon(Icons.password),
                            border: const OutlineInputBorder(),
                            fillColor: Colors.white,
                            filled: true,
                          ),
                          keyboardType: TextInputType.number,
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            TextButton(onPressed: () => setState(() => _resetStep = 0), child: Text(AppLocalizations.getString('cancel'))),
                            const Spacer(),
                            ElevatedButton(
                              onPressed: _isRequesting ? null : _verifyOTP,
                              child: _isRequesting 
                                ? const SizedBox(height: 15, width: 15, child: CircularProgressIndicator(strokeWidth: 2))
                                : Text(AppLocalizations.getString('continue')),
                            ),
                          ],
                        )
                      ],
                    ),
                  ),
                ],

                const SizedBox(height: 48),
                Center(
                  child: Text(
                    AppLocalizations.getString('admin_contact'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.grey, fontSize: 12, fontStyle: FontStyle.italic),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _startResetFlow() async {
    setState(() => _isRequesting = true);
    bool ok = await _requestResetOTP();
    setState(() {
      _isRequesting = false;
      if (ok) {
        _resetStep = 1;
        _otpController.clear();
      }
    });
  }

  Future<void> _verifyOTP() async {
    if (_otpController.text.isEmpty) return;
    setState(() => _isRequesting = true);
    
    try {
      final prefs = await SharedPreferences.getInstance();
      String? baseUrl = prefs.getString('server_base_url') ?? prefs.getString('server_ip');
      
      if (baseUrl == null || baseUrl.isEmpty || baseUrl.contains("192.168") || baseUrl.contains("10.195")) {
        baseUrl = AppConfig.DEFAULT_SERVER_URL;
      }

      // Ngrok Cleanup
      if (baseUrl.contains('ngrok')) {
        baseUrl = baseUrl.replaceAll(RegExp(r'http://'), 'https://');
        if (!baseUrl.startsWith('https')) baseUrl = 'https://$baseUrl';
        baseUrl = baseUrl.replaceAll(':8080', '').replaceAll(':443', '');
      } else if (!baseUrl.startsWith('http')) {
        baseUrl = 'http://$baseUrl:8080';
      }

      if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length - 1);
      final url = "$baseUrl/api/verify-reset-otp";

      debugPrint("Verify OTP Request -> $url");

      final res = await http.post(
        Uri.parse(url),
        headers: {"Content-Type": "application/json", "ngrok-skip-browser-warning": "69420"},
        body: jsonEncode({
          "value": _phoneController.text,
          "otp": _otpController.text
        })
      ).timeout(const Duration(seconds: 15));

      if (res.statusCode == 200) {
        setState(() {
          _resetStep = 0;
          _isRequesting = false;
        });
        if (mounted) _showNewPasswordPopup();
        return;
      } else {
        if (res.body.trim().startsWith("<!DOCTYPE") || res.body.trim().startsWith("<html")) {
            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text("Server Error: HTML received (${res.statusCode})"), backgroundColor: Colors.red));
            return;
        }
        final data = jsonDecode(res.body);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(data['error'] ?? "Invalid OTP"), backgroundColor: Colors.red));
      }
    } catch (e) {
      debugPrint("Verify OTP Error: $e");
    }
    setState(() => _isRequesting = false);
  }

  void _showNewPasswordPopup() {
    _newPasswordController.clear();
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) {
          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Row(
              children: [
                const Icon(Icons.verified_user, color: Colors.green),
                const SizedBox(width: 8),
                Text(AppLocalizations.getString('new_password')),
              ],
            ),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text("Success! Your code is verified.", style: TextStyle(color: Colors.green, fontSize: 13, fontWeight: FontWeight.bold)),
                const SizedBox(height: 16),
                TextField(
                  controller: _newPasswordController,
                  obscureText: true,
                  decoration: InputDecoration(
                    labelText: AppLocalizations.getString('new_password'),
                    prefixIcon: const Icon(Icons.lock_reset),
                    border: const OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  obscureText: true,
                  decoration: InputDecoration(
                    labelText: AppLocalizations.getString('confirm_password'),
                    prefixIcon: const Icon(Icons.check_circle_outline),
                    border: const OutlineInputBorder(),
                  ),
                  onChanged: (val) {
                    // Internal check for match could be added here
                  },
                ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context), 
                child: Text(AppLocalizations.getString('cancel'))
              ),
              ElevatedButton(
                onPressed: _isRequesting ? null : () async {
                  setDialogState(() => _isRequesting = true);
                  bool ok = await _performReset(_otpController.text, _newPasswordController.text);
                  setDialogState(() => _isRequesting = false);
                  if (ok && mounted) {
                    Navigator.pop(context);
                    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text("Password updated successfully!"), backgroundColor: Colors.green));
                  }
                },
                style: ElevatedButton.styleFrom(backgroundColor: Colors.green, foregroundColor: Colors.white),
                child: _isRequesting 
                  ? const SizedBox(height: 15, width: 15, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : Text(AppLocalizations.getString('save')),
              ),
            ],
          );
        }
      ),
    );
  }

  Future<void> _saveNewPassword() async {
    if (_newPasswordController.text.isEmpty) return;
    setState(() => _isRequesting = true);
    
    bool ok = await _performReset(_otpController.text, _newPasswordController.text);
    setState(() {
      _isRequesting = false;
      if (ok) {
        _resetStep = 0;
      }
    });
  }

  Future<bool> _requestResetOTP() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      String? baseUrl = prefs.getString('server_base_url') ?? prefs.getString('server_ip');
      
      if (baseUrl == null || baseUrl.isEmpty || baseUrl.contains("192.168") || baseUrl.contains("10.195")) {
        baseUrl = AppConfig.DEFAULT_SERVER_URL;
      }

      // Ngrok Cleanup
      if (baseUrl.contains('ngrok')) {
        baseUrl = baseUrl.replaceAll(RegExp(r'http://'), 'https://');
        if (!baseUrl.startsWith('https')) baseUrl = 'https://$baseUrl';
        baseUrl = baseUrl.replaceAll(':8080', '').replaceAll(':443', '');
      } else if (!baseUrl.startsWith('http')) {
        baseUrl = 'http://$baseUrl:8080';
      }

      if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length - 1);
      final url = "$baseUrl/api/send-otp";

      debugPrint("OTP Request -> $url");

      final res = await http.post(
        Uri.parse(url),
        headers: {"Content-Type": "application/json", "ngrok-skip-browser-warning": "69420"},
        body: jsonEncode({"type": "mobile", "value": _phoneController.text})
      ).timeout(const Duration(seconds: 15));

      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text("OTP Sent to ${data['target'] ?? 'Mobile'}"), backgroundColor: Colors.green));
        return true;
      } else {
         if (res.body.trim().startsWith("<!DOCTYPE") || res.body.trim().startsWith("<html")) {
            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text("Server Error: HTML received (${res.statusCode})"), backgroundColor: Colors.red));
            return false;
         }
         final data = jsonDecode(res.body);
         ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(data['error'] ?? "Failed"), backgroundColor: Colors.red));
      }
    } catch (e) {
      debugPrint("OTP Request Fail: $e");
    }
    return false;
  }

  Future<bool> _performReset(String otp, String newPass) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      String? baseUrl = prefs.getString('server_base_url') ?? prefs.getString('server_ip');
      
      if (baseUrl == null || baseUrl.isEmpty || baseUrl.contains("192.168") || baseUrl.contains("10.195")) {
        baseUrl = AppConfig.DEFAULT_SERVER_URL;
      }

      // Ngrok Cleanup
      if (baseUrl.contains('ngrok')) {
        baseUrl = baseUrl.replaceAll(RegExp(r'http://'), 'https://');
        if (!baseUrl.startsWith('https')) baseUrl = 'https://$baseUrl';
        baseUrl = baseUrl.replaceAll(':8080', '').replaceAll(':443', '');
      } else if (!baseUrl.startsWith('http')) {
        baseUrl = 'http://$baseUrl:8080';
      }

      if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length - 1);
      final url = "$baseUrl/api/reset-password";

      final res = await http.post(
        Uri.parse(url),
        headers: {"Content-Type": "application/json", "ngrok-skip-browser-warning": "69420"},
        body: jsonEncode({
          "value": _phoneController.text,
          "otp": otp,
          "newPassword": newPass
        })
      ).timeout(const Duration(seconds: 10));

      if (res.statusCode == 200) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(AppLocalizations.getString('reset_success')), backgroundColor: Colors.green));
        return true;
      } else {
        if (res.body.trim().startsWith("<!DOCTYPE") || res.body.trim().startsWith("<html")) {
            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text("Server Error: HTML received (${res.statusCode})"), backgroundColor: Colors.red));
            return false;
        }
        final data = jsonDecode(res.body);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(data['error'] ?? "Failed"), backgroundColor: Colors.red));
      }
    } catch (e) {
      debugPrint("Reset Fail: $e");
    }
    return false;
  }

  Widget _buildEditableField(TextEditingController controller, String label, IconData icon, {int maxLines = 1, bool obscure = false, bool readOnly = false, TextInputType keyboardType = TextInputType.text}) {
    return TextFormField(
      controller: controller,
      readOnly: readOnly,
      maxLines: maxLines,
      obscureText: obscure,
      keyboardType: keyboardType,
      decoration: InputDecoration(
        labelText: label,
        prefixIcon: Icon(icon, size: 20),
        border: const OutlineInputBorder(),
        fillColor: readOnly ? Colors.grey.shade50 : Colors.white,
        filled: true,
      ),
    );
  }
}
