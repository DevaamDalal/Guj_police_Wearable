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
      _nameController.text = prefs.getString('officer_name') ?? "N/A";
      _idController.text = prefs.getString('dept_id') ?? "N/A";
      _phoneController.text = prefs.getString('officer_phone') ?? "N/A";
      _emailController.text = prefs.getString('officer_email') ?? "N/A";
      _addressController.text = prefs.getString('officer_address') ?? "Station address not set";
      _loginIdController.text = prefs.getString('login_id') ?? "N/A";
      _loginType = prefs.getString('login_type');
    });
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
                _buildReadOnlyField(_nameController, AppLocalizations.getString('name'), Icons.person),
                const SizedBox(height: 16),
                _buildReadOnlyField(_idController, AppLocalizations.getString('dept_id'), Icons.badge),
                const SizedBox(height: 16),
                _buildReadOnlyField(_phoneController, AppLocalizations.getString('phone'), Icons.phone_android),
                const SizedBox(height: 16),
                _buildReadOnlyField(_emailController, AppLocalizations.getString('email'), Icons.email),
                const SizedBox(height: 16),
                _buildReadOnlyField(_addressController, AppLocalizations.getString('address'), Icons.location_on, maxLines: 2),
                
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

  Widget _buildReadOnlyField(TextEditingController controller, String label, IconData icon, {int maxLines = 1, bool obscure = false}) {
    return TextFormField(
      controller: controller,
      readOnly: true,
      maxLines: maxLines,
      obscureText: obscure,
      decoration: InputDecoration(
        labelText: label,
        prefixIcon: Icon(icon, size: 20),
        border: const OutlineInputBorder(),
        fillColor: Colors.grey.shade50,
        filled: true,
      ),
    );
  }
}
