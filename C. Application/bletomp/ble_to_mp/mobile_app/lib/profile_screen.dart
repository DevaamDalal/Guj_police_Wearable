import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'localization.dart';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'app_config.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'profile_setup_screen.dart';
import 'package:intl/intl.dart';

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
  final TextEditingController _genderController = TextEditingController();
  final TextEditingController _dobController = TextEditingController();
  final TextEditingController _heightController = TextEditingController();
  final TextEditingController _weightController = TextEditingController();
  final TextEditingController _diseaseController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController(text: "********");
  final TextEditingController _otpController = TextEditingController();
  final TextEditingController _newPasswordController = TextEditingController();
  final TextEditingController _emergencyContact1Controller = TextEditingController();
  final TextEditingController _emergencyContact2Controller = TextEditingController();
  
  String _selectedChannel = "email";
  String _targetSummary = "";
  String? _loginType;
  int _resetStep = 0; // 0: None, 1: Enter OTP, 2: Enter New Pass
  String? _verificationId;
  String? _firebaseToken;
  bool _isRequesting = false;
  bool _vibrationEnabled = true;

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  String _formatDobToShow(String? rawDob) {
    if (rawDob == null || rawDob.isEmpty || rawDob == "N/A") return "N/A";
    try {
      DateTime dt = DateFormat('dd-MM-yyyy').parse(rawDob);
      return DateFormat('dd-MM-yyyy').format(dt);
    } catch (_) {}
    try {
      DateTime dt = DateFormat('yyyy-MM-dd').parse(rawDob);
      return DateFormat('dd-MM-yyyy').format(dt);
    } catch (_) {}
    return rawDob;
  }

  int _calculateAge(String dobStr) {
    if (dobStr.isEmpty || dobStr == "N/A") return 0;
    try {
      DateTime dob = DateFormat('dd-MM-yyyy').parse(dobStr);
      DateTime now = DateTime.now();
      int age = now.year - dob.year;
      if (now.month < dob.month || (now.month == dob.month && now.day < dob.day)) {
        age--;
      }
      return age;
    } catch (_) {}
    try {
      DateTime dob = DateFormat('yyyy-MM-dd').parse(dobStr);
      DateTime now = DateTime.now();
      int age = now.year - dob.year;
      if (now.month < dob.month || (now.month == dob.month && now.day < dob.day)) {
        age--;
      }
      return age;
    } catch (_) {}
    return 0;
  }

  Future<void> _loadProfile() async {
    final prefs = await SharedPreferences.getInstance();
    setState(() {
      _nameController.text = prefs.getString('officer_name') ?? "N/A";
      _idController.text = prefs.getString('dept_id') ?? "N/A";
      _phoneController.text = prefs.getString('officer_phone') ?? "N/A";
      _emailController.text = prefs.getString('officer_email') ?? "N/A";
      _addressController.text = prefs.getString('officer_address') ?? "Home address not set";
      _genderController.text = prefs.getString('gender') ?? "N/A";
      _dobController.text = _formatDobToShow(prefs.getString('dob'));
      _heightController.text = prefs.getString('height') ?? "N/A";
      _weightController.text = prefs.getString('weight') ?? "N/A";
      _diseaseController.text = prefs.getString('disease') ?? "N/A";
      _loginIdController.text = prefs.getString('login_id') ?? "N/A";
      _loginType = prefs.getString('login_type');
      _emergencyContact1Controller.text = prefs.getString('emergency_contact_1') ?? "N/A";
      _emergencyContact2Controller.text = prefs.getString('emergency_contact_2') ?? "N/A";
      _vibrationEnabled = prefs.getBool('enable_vibration') ?? true;
    });
  }

  Widget _buildSectionCard(String title, IconData icon, List<Widget> children) {
    return Card(
      elevation: 2,
      margin: const EdgeInsets.only(bottom: 20),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon, color: Colors.indigo, size: 24),
                const SizedBox(width: 8),
                Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.indigo)),
              ],
            ),
            const Divider(height: 24),
            ...children,
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(AppLocalizations.getString('profile_title')),
        actions: [
          IconButton(
            icon: const Icon(Icons.edit),
            onPressed: () async {
              final result = await Navigator.push(
                context,
                MaterialPageRoute(builder: (context) => const ProfileSetupScreen(isEditMode: true)),
              );
              if (result == true) {
                _loadProfile();
              }
            },
          )
        ],
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const SizedBox(height: 16),
                Center(
                  child: Column(
                    children: [
                      const CircleAvatar(
                        radius: 48,
                        backgroundColor: Colors.indigo,
                        child: Icon(Icons.person, size: 48, color: Colors.white),
                      ),
                      const SizedBox(height: 16),
                      Text(_nameController.text.isNotEmpty ? _nameController.text : "N/A", style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: Colors.indigo)),
                      const SizedBox(height: 4),
                      Text(_idController.text.isNotEmpty ? _idController.text : "N/A", style: const TextStyle(fontSize: 16, color: Colors.blueGrey)),
                    ],
                  ),
                ),
                const SizedBox(height: 32),

                _buildSectionCard("Identity Details", Icons.badge, [
                  TextFormField(
                    controller: _loginIdController,
                    readOnly: true,
                    decoration: InputDecoration(
                      labelText: AppLocalizations.getString('verified_id'),
                      prefixIcon: const Icon(Icons.verified_user, color: Colors.green),
                      filled: true,
                      border: const OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(12))),
                      helperText: AppLocalizations.getString('otp_helper'),
                    ),
                  ),
                ]),
                
                _buildSectionCard("Contact Information", Icons.contact_phone, [
                  _buildReadOnlyField(_phoneController, AppLocalizations.getString('phone'), Icons.phone_android),
                  const SizedBox(height: 16),
                  _buildReadOnlyField(_emailController, AppLocalizations.getString('email'), Icons.email),
                  const SizedBox(height: 16),
                  _buildReadOnlyField(_addressController, AppLocalizations.getString('address'), Icons.location_on, maxLines: 2),
                ]),

                _buildSectionCard("Emergency Contacts", Icons.warning_amber_rounded, [
                  _buildReadOnlyField(_emergencyContact1Controller, AppLocalizations.getString('emergency_contact_1'), Icons.contact_phone),
                  const SizedBox(height: 16),
                  _buildReadOnlyField(_emergencyContact2Controller, AppLocalizations.getString('emergency_contact_2'), Icons.contact_phone),
                ]),

                _buildSectionCard("Physical & Health", Icons.health_and_safety, [
                  Row(
                    children: [
                      Expanded(child: _buildReadOnlyField(_genderController, AppLocalizations.getString('gender_label'), Icons.person)),
                      const SizedBox(width: 16),
                      Expanded(child: _buildReadOnlyField(
                        _dobController, 
                        _dobController.text.isNotEmpty && _dobController.text != "N/A" && _calculateAge(_dobController.text) > 0
                            ? "${AppLocalizations.getString('dob_label')} (${AppLocalizations.getString('age_label')}: ${_calculateAge(_dobController.text)})"
                            : AppLocalizations.getString('dob_label'), 
                        Icons.calendar_today,
                      )),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(child: _buildReadOnlyField(_heightController, AppLocalizations.getString('height_label'), Icons.height)),
                      const SizedBox(width: 16),
                      Expanded(child: _buildReadOnlyField(_weightController, AppLocalizations.getString('weight_label'), Icons.monitor_weight)),
                    ],
                  ),
                  const SizedBox(height: 16),
                  _buildReadOnlyField(_diseaseController, AppLocalizations.getString('disease_declaration'), Icons.medical_information),
                ]),
                const SizedBox(height: 16),

                _buildSectionCard("App Settings", Icons.settings, [
                  SwitchListTile(
                    title: const Text("Enable Vibration Alerts"),
                    subtitle: const Text("Vibrate phone for critical alerts and disconnects"),
                    value: _vibrationEnabled,
                    activeColor: Colors.indigo,
                    onChanged: (bool value) async {
                      final prefs = await SharedPreferences.getInstance();
                      await prefs.setBool('enable_vibration', value);
                      setState(() {
                        _vibrationEnabled = value;
                      });
                    },
                  ),
                ]),
                const SizedBox(height: 16),
                Text(AppLocalizations.getString('password'), style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.indigo)),
                const SizedBox(height: 16),
                _buildReadOnlyField(_passwordController, AppLocalizations.getString('password'), Icons.lock, obscure: true),
                
                const SizedBox(height: 16),
                if (_resetStep == 0) ...[
                  Text(AppLocalizations.getString('choice_otp_medium'), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          style: OutlinedButton.styleFrom(
                            backgroundColor: Colors.grey.shade100,
                            side: BorderSide(color: Colors.grey.shade300),
                          ),
                          onPressed: null,
                          child: Text(AppLocalizations.getString('mobile_no'), style: const TextStyle(color: Colors.grey)),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton(
                          style: OutlinedButton.styleFrom(
                            backgroundColor: _selectedChannel == "email" ? Colors.indigo.shade50 : null,
                            side: BorderSide(color: _selectedChannel == "email" ? Colors.indigo : Colors.grey),
                          ),
                          onPressed: () => setState(() => _selectedChannel = "email"),
                          child: Text(AppLocalizations.getString('email_id'), style: TextStyle(color: _selectedChannel == "email" ? Colors.indigo : Colors.grey)),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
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
                  ),
                ]
                else if (_resetStep == 1) ...[
                  // Step 1: Enter OTP
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(color: Colors.orange.shade50, borderRadius: BorderRadius.circular(12), border: Border.all(color: Colors.orange.shade200)),
                    child: Column(
                      children: [
                        Text("Verifying via ${_selectedChannel.toUpperCase()}", style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.indigo)),
                        Text(_targetSummary, style: const TextStyle(fontSize: 11, color: Colors.grey)),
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
      if (_selectedChannel == "mobile" && _verificationId != null) {
          PhoneAuthCredential credential = PhoneAuthProvider.credential(
            verificationId: _verificationId!, 
            smsCode: _otpController.text
          );
          UserCredential userCred = await FirebaseAuth.instance.signInWithCredential(credential);
          _firebaseToken = await userCred.user?.getIdToken();
      }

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
        headers: AppConfig.headers,
        body: jsonEncode({
          "value": _selectedChannel == "email" ? _emailController.text : _phoneController.text,
          "otp": _otpController.text,
          "token": _firebaseToken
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
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(data['error'] ?? "Verification Failed"), backgroundColor: Colors.red));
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
    if (_selectedChannel == "mobile") {
       String phone = _phoneController.text.trim();
       if (!phone.startsWith("+")) phone = "+91$phone";
       
       try {
         await FirebaseAuth.instance.verifyPhoneNumber(
           phoneNumber: phone,
           verificationCompleted: (PhoneAuthCredential credential) async {
             // Auto-verify if possible
           },
           verificationFailed: (FirebaseAuthException e) {
             ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text("Firebase Error: ${e.message}"), backgroundColor: Colors.red));
             setState(() => _isRequesting = false);
           },
           codeSent: (String vid, int? resendToken) {
             setState(() {
               _verificationId = vid;
               _isRequesting = false;
               _resetStep = 1;
             });
             ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text("SMS OTP Sent via Firebase"), backgroundColor: Colors.green));
           },
           codeAutoRetrievalTimeout: (String vid) {
             _verificationId = vid;
           },
         );
         return false; // Steps are handled by callback
       } catch (e) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text("Auth Error: $e"), backgroundColor: Colors.red));
       }
       return false;
    }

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
        headers: AppConfig.headers,
        body: jsonEncode({
          "type": _selectedChannel, 
          "value": _selectedChannel == "email" ? _emailController.text : _phoneController.text
        })
      ).timeout(const Duration(seconds: 15));

      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        _targetSummary = data['target'] ?? (_selectedChannel == "email" ? _emailController.text : _phoneController.text);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text("OTP Sent to $_targetSummary"), backgroundColor: Colors.green));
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
        headers: AppConfig.headers,
        body: jsonEncode({
          "value": _selectedChannel == "email" ? _emailController.text : _phoneController.text,
          "otp": otp,
          "token": _firebaseToken,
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

  Widget _buildReadOnlyField(TextEditingController controller, String label, IconData icon, {int maxLines = 1, bool obscure = false, String? suffixText}) {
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
        suffixText: suffixText,
        suffixStyle: const TextStyle(fontWeight: FontWeight.bold, color: Colors.blueGrey),
      ),
    );
  }
}
