import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
import 'dart:math';
import 'dart:io';
import 'dart:async';
import 'main.dart'; 
import 'localization.dart';
import 'user_manual_screen.dart';
import 'user_training_screen.dart';
import 'app_config.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  int _selectedTab = 0; // 0: Special No, 1: Mobile, 2: Email
  
  final TextEditingController _idController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  final TextEditingController _serverController = TextEditingController(text: AppConfig.DEFAULT_SERVER_URL);
  bool _isValidServerFound = false;
  
  bool _obscurePassword = true;
  
  RawDatagramSocket? _udpSocket;
  String _discoveryStatus = "Searching for Server...";
  bool _isAutoFound = false;
  
  @override
  void initState() {
    super.initState();
    _loadServerUrl();
    _startServerDiscovery();
  }

  Future<void> _loadServerUrl() async {
    final prefs = await SharedPreferences.getInstance();
    String? savedUrl = prefs.getString('server_base_url');
    
    // Force transition to Global URL if old local IP is detected
    if (savedUrl != null && (savedUrl.contains("192.168") || savedUrl.contains("10.195") || savedUrl.contains("Searching"))) {
      savedUrl = AppConfig.DEFAULT_SERVER_URL;
    }

    setState(() {
      _serverController.text = (savedUrl != null && savedUrl.isNotEmpty) 
          ? savedUrl 
          : AppConfig.DEFAULT_SERVER_URL;
      _isValidServerFound = true;
    });
  }

  Future<void> _saveServerUrl(String url) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('server_base_url', url);
    
    // Update local state so login works immediately
    setState(() {
      _isValidServerFound = url.startsWith("http") && !url.contains("Searching");
      if (_isValidServerFound) _isAutoFound = false; // Manual entry takes over
    });

    // Also save to 'server_ip' for main.dart consistency
    try {
      Uri uri = Uri.parse(url);
      if (uri.hasAuthority) {
        await prefs.setString('server_ip', uri.host);
        await prefs.setInt('server_port', uri.port);
      }
    } catch (e) {}
  }

  void _startServerDiscovery() async {
    // Local UDP Discovery Disabled in Global Mode
    setState(() {
      _discoveryStatus = "Global Mode (Cloud Tunnel)";
      _isValidServerFound = true;
    });
  }

  Future<void> _probeTetheringGateways() async {
    if (_isAutoFound) return;
    
    // List of common subnets for USB Tethering across different OS/Devices
    List<String> commonSubnets = ["192.168.42", "192.168.43", "192.168.44", "192.168.45", "172.20.10", "10.0.0", "10.195.81"];
    
    try {
      // 1. First probe current interface subnets
      for (var interface in await NetworkInterface.list()) {
        for (var addr in interface.addresses) {
          if (addr.type == InternetAddressType.IPv4 && !addr.isLoopback) {
            String ip = addr.address;
            List<String> parts = ip.split('.');
            if (parts.length == 4) {
              String prefix = "${parts[0]}.${parts[1]}.${parts[2]}";
              if (!commonSubnets.contains(prefix)) commonSubnets.add(prefix);
            }
          }
        }
      }
      
      // 2. Scan all candidates
      for (String subnet in commonSubnets) {
        if (_isAutoFound) break;
        // Common gateway host offsets
        List<String> targets = ["$subnet.1", "$subnet.129", "$subnet.100", "$subnet.4"]; // .4 added specifically for user's laptop seen in logs
        for (String target in targets) {
          if (_isAutoFound) break;
          _tryProbe(target);
        }
      }
    } catch (e) {}
  }

  Future<void> _tryProbe(String ip) async {
    if (_isAutoFound) return;
    try {
      String url = "http://$ip:8080";
      // We don't use 'http.get' here to avoid 404/500 confusion, just try a head/ping
      final response = await http.get(
        Uri.parse(url),
        headers: AppConfig.headers
      ).timeout(const Duration(seconds: 2));
      
      if (response.statusCode >= 200 && response.statusCode < 500) {
        if (mounted && !_isAutoFound) {
          setState(() {
            _serverController.text = url;
            _discoveryStatus = "Found via Smart-Probe ($ip)";
            _isAutoFound = true;
            _isValidServerFound = true;
          });
          _saveServerUrl(url);
        }
      }
    } catch (e) {}
  }

  @override
  void dispose() {
    _udpSocket?.close();
    super.dispose();
  }

  void _showStatus(String message, Color color) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: color,
        duration: const Duration(seconds: 2),
      )
    );
  }

  Future<void> _bypassLoginForTesting() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('is_logged_in', true);
    await prefs.setString('login_id', _idController.text.trim().isNotEmpty ? _idController.text.trim() : 'EC_TEST');
    await prefs.setString('session_id', 'ec_test_session');
    await prefs.setString('auth_token', '14182800');
    await prefs.setInt('user_id', 9999);
    await prefs.setString('officer_name', 'EC Test Engineer');
    await prefs.setString('dept_id', 'EC-SVNIT');
    await prefs.setString('officer_phone', '9999999999');
    await prefs.setString('officer_email', 'ec@svnit.ac.in');
    await prefs.setString('user_role', 'tester');
    await prefs.setString('server_base_url', 'http://127.0.0.1:8080');
    await prefs.setString('server_ip', '127.0.0.1');
    await prefs.setInt('server_port', 8080);
    
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text("🛠️ Offline BLE Test Mode Activated (No Server Required)"),
          backgroundColor: Colors.green,
          duration: Duration(seconds: 2),
        ),
      );
      Navigator.of(context).pushReplacementNamed('/home');
    }
  }

  Future<void> _handleLogin() async {
    // Backdoor check for offline test credentials
    final idLower = _idController.text.trim().toLowerCase();
    final passLower = _passwordController.text.trim().toLowerCase();
    if (idLower == 'ec' || idLower == 'test' || idLower == 'admin' || idLower == 'crl' || 
        passLower == 'ec' || passLower == 'test' || passLower == '1234') {
      await _bypassLoginForTesting();
      return;
    }

    if (!_isValidServerFound || _serverController.text.contains("Searching")) {
      _showStatus("Server not found. Check network or use Offline BLE Test Mode below.", Colors.orange);
      return;
    }

    if (_formKey.currentState!.validate()) {
      String baseUrl = _serverController.text.trim();
      if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length - 1);
      String serverUrl = "$baseUrl/api/auth/login"; 
      
      try {
        final response = await http.post(
          Uri.parse(serverUrl),
          headers: AppConfig.headers,
          body: jsonEncode({ 
            "identifier": _idController.text.trim(), 
            "password": _passwordController.text
          })
        ).timeout(const Duration(seconds: 15));

        final data = jsonDecode(response.body);

        if (response.statusCode == 200) {
          final user = data['user'];
          final authToken = data['auth_token'];
          
          if (user != null) {
            final prefs = await SharedPreferences.getInstance();
            await prefs.setBool('is_logged_in', true);
            await prefs.setString('login_id', _idController.text.trim());

            // Extract and save Cookie
            String? rawCookie = response.headers['set-cookie'] ?? response.headers['Set-Cookie'];
            if (rawCookie != null) {
              final cookieParts = rawCookie.split(';');
              for (var part in cookieParts) {
                final trimmed = part.trim();
                if (trimmed.startsWith('session_id=')) {
                  String sessionId = trimmed.substring('session_id='.length);
                  await prefs.setString('session_id', sessionId);
                  break;
                }
              }
            }

            // Save JWT auth_token
            if (authToken != null) {
              await prefs.setString('auth_token', authToken);
            }

             //             // Save Profile Data from Server
            await prefs.setInt('user_id', int.tryParse(user['id']?.toString() ?? '') ?? 0);
            await prefs.setString('officer_name', user['name'] ?? "Officer");
            await prefs.setString('dept_id', user['deptId'] ?? "N/A");
            await prefs.setString('officer_phone', user['phone'] ?? "");
            await prefs.setString('officer_email', user['email'] ?? "");
            await prefs.setString('user_role', user['role'] ?? "user");
            
            // NOTE: Password is NOT cached locally for security.
            // Offline login fallback is disabled to prevent credential exposure.
            await prefs.setString('saved_login_id', _idController.text.trim());

            // Extract IP and Port for the rest of the app
            try {
              Uri uri = Uri.parse(baseUrl);
              await prefs.setString('server_ip', uri.host);
              await prefs.setInt('server_port', uri.port);
            } catch (e) {}

            if (mounted) {
              if (_passwordController.text == "Surat@123") {
                 _showFirstTimePasswordPrompt(context);
              } else {
                 Navigator.of(context).pushReplacementNamed('/home');
              }
            }
          } else {
            _showStatus("Login failed: User data not returned", Colors.red);
          }
        } else {
           _showStatus("${AppLocalizations.getString('login_btn')} Failed: ${data['error'] ?? 'Unknown error'}", Colors.red);
        }
      } catch (e) {
         debugPrint("Login Error: $e (Trying Offline Fallback)");
         _showStatus("Server Offline. Tap 'Offline BLE Test Mode' below to test the watch.", Colors.orange);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    Color primaryColor = const Color(0xFF2E235C); // Deep purple from image
    
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.offline_bolt, color: Colors.deepOrange, size: 28),
            tooltip: "Offline BLE Test Mode",
            onPressed: _bypassLoginForTesting,
          ),
          IconButton(
            icon: const Icon(Icons.settings, color: Colors.blueGrey),
            onPressed: () => _showServerSettings(context),
          )
        ],
      ),
      backgroundColor: const Color(0xFFE5E5E5), // Light gray background
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Column(
                children: [
                  Container(
                    width: double.infinity,
                    constraints: const BoxConstraints(maxWidth: 500),
                    padding: const EdgeInsets.all(24),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withOpacity(0.1),
                          blurRadius: 10,
                          offset: const Offset(0, 5),
                        ),
                      ],
                    ),
                    child: Form(
                      key: _formKey,
                      child: Column(
                        children: [
                          // Logo
                          Image(
                            image: const AssetImage('assets/emblem.png'), // Need to handle if missing
                            height: 80,
                            errorBuilder: (context, error, stackTrace) => const Icon(Icons.account_balance, size: 80, color: Colors.grey),
                          ),
                          const SizedBox(height: 20),

                          // Login Options (HRPN, Mobile, Email)
                          Row(
                            children: [
                              _buildTab(0, AppLocalizations.getString('special_no'), primaryColor),
                              _buildTab(1, AppLocalizations.getString('mobile_no'), primaryColor),
                              _buildTab(2, AppLocalizations.getString('email_id'), primaryColor),
                            ],
                          ),
                          const SizedBox(height: 20),

                          // Dynamic Input Field
                          TextFormField(
                            controller: _idController,
                            decoration: InputDecoration(
                              labelText: _selectedTab == 0 ? AppLocalizations.getString('special_no') : (_selectedTab == 1 ? AppLocalizations.getString('mobile_no') : AppLocalizations.getString('email_id')),
                              border: const OutlineInputBorder(),
                              contentPadding: const EdgeInsets.symmetric(horizontal: 12),
                            ),
                            validator: (v) => v!.isEmpty ? AppLocalizations.getString('required') : null,
                          ),
                          const SizedBox(height: 16),

                          // Password Field
                          TextFormField(
                            controller: _passwordController,
                            obscureText: _obscurePassword,
                            decoration: InputDecoration(
                              labelText: AppLocalizations.getString('password'),
                              border: const OutlineInputBorder(),
                              contentPadding: const EdgeInsets.symmetric(horizontal: 12),
                              suffixIcon: IconButton(
                                icon: Icon(_obscurePassword ? Icons.visibility_off : Icons.visibility),
                                onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                              ),
                            ),
                            validator: (v) => v!.isEmpty ? AppLocalizations.getString('required') : null,
                          ),
                          
                          const SizedBox(height: 12),



                          const SizedBox(height: 24),

                          // Login Button
                          SizedBox(
                            width: double.infinity,
                            child: ElevatedButton(
                              onPressed: _handleLogin,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: primaryColor,
                                foregroundColor: Colors.white,
                                padding: const EdgeInsets.symmetric(vertical: 16),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                              ),
                              child: Text(AppLocalizations.getString('login_btn'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                            ),
                          ),
                          const SizedBox(height: 12),
                          // EC Dept Offline Test Mode Button (Backdoor)
                          SizedBox(
                            width: double.infinity,
                            child: OutlinedButton.icon(
                              onPressed: _bypassLoginForTesting,
                              icon: const Icon(Icons.bolt, color: Colors.deepOrange, size: 22),
                              label: const Text(
                                "EC Dept Offline Test Mode (No Server)",
                                style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF2E235C)),
                              ),
                              style: OutlinedButton.styleFrom(
                                side: const BorderSide(color: Colors.deepOrange, width: 2),
                                padding: const EdgeInsets.symmetric(vertical: 14),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                              ),
                            ),
                          ),
                          const SizedBox(height: 10),
                          TextButton(
                            onPressed: _showForgotPasswordDialog,
                            child: Text(
                              AppLocalizations.getString('forgot_password'),
                              style: const TextStyle(color: Colors.blueGrey, fontWeight: FontWeight.bold),
                            ),
                          ),
                          const SizedBox(height: 10),
                          if (!_isValidServerFound)
                            TextButton.icon(
                              onPressed: () {
                                _isAutoFound = false;
                                _startServerDiscovery();
                                _showStatus("Restarting Discovery...", Colors.blueGrey);
                              },
                              icon: const Icon(Icons.sync, size: 16),
                              label: Text(_discoveryStatus.replaceAll("...", ""), style: const TextStyle(fontSize: 10, color: Colors.blueGrey)),
                            ),
                          const SizedBox(height: 10),

                          // Footer links
                          const SizedBox(height: 10),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              _footerLink(context, AppLocalizations.getString('user_manual'), const UserManualScreen()),
                              const SizedBox(width: 40),
                              _footerLink(context, AppLocalizations.getString('user_training'), const UserTrainingScreen()),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 20),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    child: Text(
                      AppLocalizations.getString('rights_reserved'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 11, color: Colors.blueGrey),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildTab(int index, String label, Color primaryColor) {
    bool isSelected = _selectedTab == index;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() {
          _selectedTab = index;
          _idController.clear();
        }),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(
            color: isSelected ? primaryColor : Colors.transparent,
            borderRadius: BorderRadius.circular(isSelected ? 4 : 0),
          ),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: isSelected ? Colors.white : Colors.grey,
              fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
            ),
          ),
        ),
      ),
    );
  }

  Widget _footerLink(BuildContext context, String label, Widget screen) {
    return InkWell(
      onTap: () {
        Navigator.push(context, MaterialPageRoute(builder: (context) => screen));
      },
      child: Text(
        label,
        style: const TextStyle(
          color: Colors.indigo,
          decoration: TextDecoration.underline,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }

  void _showServerSettings(BuildContext context) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(AppLocalizations.getString('server_settings')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(AppLocalizations.getString('enter_server_url'), style: const TextStyle(fontSize: 12)),
            const SizedBox(height: 8),
            Text(_discoveryStatus, style: TextStyle(fontSize: 10, color: _isAutoFound ? Colors.green : Colors.grey, fontStyle: FontStyle.italic)),
            const SizedBox(height: 12),
            TextField(
              controller: _serverController,
              decoration: const InputDecoration(
                hintText: "http://your-server.com:8080",
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 20),
            Text(AppLocalizations.getString('select_language'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              value: AppLocalizations.currentLanguage.value,
              decoration: const InputDecoration(border: OutlineInputBorder()),
              items: const [
                 DropdownMenuItem(value: 'en', child: Text("English")),
                 DropdownMenuItem(value: 'gu', child: Text("ગુજરાતી")),
              ],
              onChanged: (val) {
                 if (val != null) {
                   AppLocalizations.setLanguage(val);
                   setState(() {}); // Rebuild dialog
                 }
              },
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(AppLocalizations.getString('cancel'))),
          ElevatedButton(
            onPressed: () {
              _saveServerUrl(_serverController.text);
              Navigator.pop(context);
              _showStatus("Server URL updated", Colors.green);
            },
            child: Text(AppLocalizations.getString('save')),
          ),
        ],
      ),
    );
  }
  void _showForgotPasswordDialog({String? initialValue}) {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) {
        int step = (initialValue != null && initialValue.isNotEmpty) ? 0 : 0; 
        bool loading = false;
        final valueController = TextEditingController(text: initialValue);
        final otpController = TextEditingController();
        final passController = TextEditingController();
        String targetSummary = "";

        return StatefulBuilder(
          builder: (context, setDialogState) {
            
            Future<String> getSafeUrl(String path) async {
              String baseUrl = _serverController.text.trim();
              if (baseUrl.isEmpty) {
                 final prefs = await SharedPreferences.getInstance();
                 baseUrl = prefs.getString('server_ip') ?? AppConfig.DEFAULT_SERVER_URL;
              }
              // Robust cleanup for tunnels
              if (baseUrl.contains('ngrok') || baseUrl.contains('loca.lt') || baseUrl.contains('.lt')) {
                baseUrl = baseUrl.replaceAll(RegExp(r'http://'), 'https://');
                if (!baseUrl.startsWith('https')) baseUrl = 'https://$baseUrl';
                baseUrl = baseUrl.replaceAll(':8080', '').replaceAll(':443', '');
              } else if (!baseUrl.startsWith('http')) {
                 baseUrl = 'http://$baseUrl:8080';
              }
              if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length - 1);
              return "$baseUrl$path";
            }

            Future<void> requestOTP() async {
              if (valueController.text.isEmpty) return;
              setDialogState(() => loading = true);
              try {
                final url = await getSafeUrl("/api/send-otp");
                bool isEmail = valueController.text.contains('@');
                final res = await http.post(
                  Uri.parse(url),
                  headers: AppConfig.headers,
                  body: jsonEncode({
                    "type": isEmail ? "email" : "mobile",
                    "value": valueController.text
                  })
                ).timeout(const Duration(seconds: 15));

                if (res.statusCode == 200) {
                  final data = jsonDecode(res.body);
                  targetSummary = data['target'] ?? (isEmail ? "Email" : "Mobile");
                  setDialogState(() {
                    step = 1;
                    loading = false;
                  });
                  _showStatus("OTP Sent to $targetSummary", Colors.green);
                } else {
                  // Handle Error (Check if HTML)
                  if (res.body.trim().startsWith("<!DOCTYPE") || res.body.trim().startsWith("<html")) {
                     throw "Server returned HTML Error (${res.statusCode}). URL might be incorrect.";
                  }
                  final data = jsonDecode(res.body);
                  throw data['error'] ?? "Unknown Error";
                }
              } catch (e) {
                setDialogState(() => loading = false);
                _showStatus("Error: $e", Colors.red);
              }
            }

            Future<void> verifyOTP() async {
              if (otpController.text.isEmpty) return;
              setDialogState(() => loading = true);
              try {
                final url = await getSafeUrl("/api/verify-reset-otp");
                final res = await http.post(
                  Uri.parse(url),
                  headers: AppConfig.headers,
                  body: jsonEncode({
                    "value": valueController.text,
                    "otp": otpController.text
                  })
                ).timeout(const Duration(seconds: 15));

                if (res.statusCode == 200) {
                  setDialogState(() { 
                    step = 2;
                    loading = false; 
                  });
                } else {
                  if (res.body.trim().startsWith("<!DOCTYPE") || res.body.trim().startsWith("<html")) {
                     throw "Server returned HTML Error (${res.statusCode}).";
                  }
                  final data = jsonDecode(res.body);
                  throw data['error'] ?? "Invalid OTP";
                }
              } catch (e) {
                setDialogState(() => loading = false);
                _showStatus("Error: $e", Colors.red);
              }
            }

            Future<void> resetPassword() async {
              if (passController.text.isEmpty) return;
              setDialogState(() => loading = true);
              try {
                final url = await getSafeUrl("/api/reset-password");
                final res = await http.post(
                  Uri.parse(url),
                  headers: AppConfig.headers,
                  body: jsonEncode({
                    "value": valueController.text,
                    "otp": otpController.text,
                    "newPassword": passController.text
                  })
                ).timeout(const Duration(seconds: 15));

                if (res.statusCode == 200) {
                   Navigator.pop(context);
                   _showStatus("Password Reset Successful! Verify with 1111 or your new password.", Colors.green);
                } else {
                  if (res.body.trim().startsWith("<!DOCTYPE") || res.body.trim().startsWith("<html")) {
                     throw "Server returned HTML Error (${res.statusCode}).";
                  }
                  final data = jsonDecode(res.body);
                  throw data['error'] ?? "Reset Failed";
                }
              } catch (e) {
                setDialogState(() => loading = false);
                _showStatus("Error: $e", Colors.red);
              }
            }

            return AlertDialog(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              title: Text(AppLocalizations.getString('forgot_password')),
              content: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                   if (step == 0) ...[
                      const Text("Enter your Registered Mobile or Email to receive an OTP."),
                      const SizedBox(height: 16),
                      TextField(
                        controller: valueController,
                        decoration: const InputDecoration(labelText: "Mobile or Email", border: OutlineInputBorder(), prefixIcon: Icon(Icons.person_search)),
                      ),
                   ] else if (step == 1) ...[
                      Text("Enter OTP sent to $targetSummary", style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Colors.green)),
                      const SizedBox(height: 16),
                      TextField(
                        controller: otpController,
                        keyboardType: TextInputType.number,
                        obscureText: true,
                         decoration: InputDecoration(
                          labelText: AppLocalizations.getString('enter_otp'),
                          border: const OutlineInputBorder(),
                          prefixIcon: const Icon(Icons.lock_clock),
                         ),
                      ),
                   ] else if (step == 2) ...[
                      const Text("Set your new password.", style: TextStyle(color: Colors.green)),
                      const SizedBox(height: 16),
                      TextField(
                        controller: passController,
                        obscureText: true,
                        decoration: InputDecoration(labelText: AppLocalizations.getString('new_password'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.key)),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        obscureText: true,
                         decoration: InputDecoration(labelText: AppLocalizations.getString('confirm_password'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.check_circle)),
                      ),
                   ]
                ],
              ),
              actions: [
                TextButton(onPressed: () => Navigator.pop(context), child: Text(AppLocalizations.getString('cancel'))),
                if (step == 0)
                  ElevatedButton(onPressed: loading ? null : requestOTP, child: loading ? const SizedBox(height: 15, width: 15, child: CircularProgressIndicator()) : Text(AppLocalizations.getString('send_otp'))),
                if (step == 1)
                  ElevatedButton(onPressed: loading ? null : verifyOTP, child: loading ? const SizedBox(height: 15, width: 15, child: CircularProgressIndicator()) : const Text("Verify")),
                 if (step == 2)
                  ElevatedButton(
                    onPressed: loading ? null : resetPassword, 
                    style: ElevatedButton.styleFrom(backgroundColor: Colors.green, foregroundColor: Colors.white),
                    child: loading ? const SizedBox(height: 15, width: 15, child: CircularProgressIndicator(color: Colors.white)) : Text(AppLocalizations.getString('save'))
                  ),
              ],
            );
          }
        );
      }
    );
  }

  void _showFirstTimePasswordPrompt(BuildContext context) async {
    final prefs = await SharedPreferences.getInstance();
    String email = prefs.getString('officer_email') ?? "";

    if (!mounted) return;

    showDialog(
      context: context,
      barrierDismissible: false, // Force them to change it
      builder: (context) => AlertDialog(
        title: Text(AppLocalizations.getString('first_time_login')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(AppLocalizations.getString('first_time_msg')),
            if (email.isNotEmpty) ...[
              const SizedBox(height: 12),
              Text("Verification will be sent to: $email", style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.indigo, fontSize: 13)),
            ],
          ],
        ),
        actions: [
          ElevatedButton(
            onPressed: () {
              Navigator.pop(context); // Close dialog
              _showForgotPasswordDialog(initialValue: email); // Force the email reset flow
            },
            child: const Text("Set New Password via Email OTP"),
          )
        ],
      ),
    );
  }
}
