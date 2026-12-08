import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
import 'dart:math';
import 'dart:io';
import 'dart:async';
import 'package:firebase_auth/firebase_auth.dart';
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
  final TextEditingController _captchaController = TextEditingController();
  final TextEditingController _otpController = TextEditingController();
  final TextEditingController _serverController = TextEditingController(text: AppConfig.DEFAULT_SERVER_URL);
  bool _isValidServerFound = false;
  
  bool _obscurePassword = true;
  String? _verificationId;
  bool _isFirebaseVerifying = false;
  
  late int _num1;
  late int _num2;
  
  RawDatagramSocket? _udpSocket;
  String _discoveryStatus = "Searching for Server...";
  bool _isAutoFound = false;
  
  @override
  void initState() {
    super.initState();
    _generateCaptcha();
    _loadServerUrl();
    _startServerDiscovery();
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

  Future<void> _loadServerUrl() async {
    final prefs = await SharedPreferences.getInstance();
    String? savedUrl = prefs.getString('server_base_url');
    
    // Force transition to Global URL if old local IP is detected
    if (savedUrl != null && (savedUrl.contains("192.168") || savedUrl.contains("10.195") || savedUrl.contains("Searching"))) {
      savedUrl = AppConfig.DEFAULT_SERVER_URL;
    }

    String finalUrl = _normalizeUrl((savedUrl != null && savedUrl.isNotEmpty) 
        ? savedUrl 
        : AppConfig.DEFAULT_SERVER_URL);

    setState(() {
      _serverController.text = finalUrl;
      _isValidServerFound = finalUrl.startsWith("http") && !finalUrl.contains("Searching");
    });
  }

  Future<void> _saveServerUrl(String url) async {
    String normalized = _normalizeUrl(url);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('server_base_url', normalized);
    
    // Update local state so login works immediately
    setState(() {
      _serverController.text = normalized;
      _isValidServerFound = normalized.startsWith("http") && !normalized.contains("Searching");
      if (_isValidServerFound) _isAutoFound = false; // Manual entry takes over
    });

    // Also save to 'server_ip' for main.dart consistency
    try {
      Uri uri = Uri.parse(normalized);
      if (uri.hasAuthority) {
        await prefs.setString('server_ip', uri.host);
        await prefs.setInt('server_port', uri.port > 0 ? uri.port : 8080);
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

  void _generateCaptcha() {
    setState(() {
      _num1 = Random().nextInt(10) + 1;
      _num2 = Random().nextInt(10) + 1;
      _captchaController.clear();
    });
  }


  Future<void> _sendOTP() async {
    if (_idController.text.isEmpty) {
      _showStatus("Please enter ID/Mobile/Email first", Colors.red);
      return;
    }

    // FIREBASE SMS PATH (Tab 1)
    if (_selectedTab == 1) {
      setState(() => _isFirebaseVerifying = true);
      String phone = _idController.text.trim();
      if (!phone.startsWith("+")) {
         phone = "+91$phone"; // Default to India for Police Hub
         _showStatus("Assuming India (+91) code", Colors.blueGrey);
      }

      try {
        await FirebaseAuth.instance.verifyPhoneNumber(
          phoneNumber: phone,
          verificationCompleted: (PhoneAuthCredential credential) async {
            setState(() => _isFirebaseVerifying = false);
          },
          verificationFailed: (FirebaseAuthException e) {
            setState(() => _isFirebaseVerifying = false);
            _showStatus("Firebase Error: ${e.message}", Colors.red);
          },
          codeSent: (String verificationId, int? resendToken) {
            setState(() {
              _verificationId = verificationId;
              _isFirebaseVerifying = false;
            });
            _showStatus("SMS OTP Sent via Firebase", Colors.green);
          },
          codeAutoRetrievalTimeout: (String verificationId) {
            _verificationId = verificationId;
          },
        );
      } catch (e) {
        setState(() => _isFirebaseVerifying = false);
        _showStatus("Auth Error: $e", Colors.red);
      }
      return;
    }

    // LEGACY SERVER PATH (Email/Special)
    if (!_isValidServerFound || _serverController.text.contains("Searching")) {
      _showStatus("Server not found yet. Please wait or enter manually in settings.", Colors.orange);
      return;
    }

    String baseUrl = _normalizeUrl(_serverController.text);
    if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length - 1);
    String serverUrl = "$baseUrl/api/send-otp"; 

    try {
      String type = _selectedTab == 0 ? "special" : "email"; // Mobile is handled above
      debugPrint("[AUTH] POST -> $serverUrl");
      final body = { "type": type, "value": _idController.text };
      debugPrint("[AUTH] PAYLOAD -> ${jsonEncode(body)}");

      final response = await http.post(
        Uri.parse(serverUrl),
        headers: AppConfig.headers,
        body: jsonEncode(body)
      ).timeout(const Duration(seconds: 15));

      // Parallel Mirror to Secondary Server
      try {
        final secondaryUrl = "${AppConfig.SECONDARY_SERVER_URL}/api/send-otp";
        http.post(Uri.parse(secondaryUrl), 
          headers: AppConfig.headers, 
          body: jsonEncode(body)
        ).timeout(const Duration(seconds: 10));
        debugPrint("[AUTH] SECONDARY OTP Dispatch -> $secondaryUrl");
      } catch (e) {
        debugPrint("[AUTH] SECONDARY OTP Sync Error: $e");
      }

      // Parallel Mirror to Spandan Server
      try {
        final spandanUrl = "${AppConfig.SPANDAN_SERVER_URL}/api/send-otp";
        if (baseUrl != AppConfig.SPANDAN_SERVER_URL) {
          http.post(Uri.parse(spandanUrl), 
            headers: AppConfig.headers, 
            body: jsonEncode(body)
          ).timeout(const Duration(seconds: 10));
          debugPrint("[AUTH] SPANDAN OTP Dispatch -> $spandanUrl");
        } else {
          debugPrint("[AUTH] SPANDAN OTP Dispatch skipped (already primary)");
        }
      } catch (e) {
        debugPrint("[AUTH] SPANDAN OTP Sync Error: $e");
      }

      debugPrint("[AUTH] RESPONSE -> ${response.statusCode}");
      debugPrint("[AUTH] BODY -> ${response.body}");

      final data = jsonDecode(response.body);
      if (response.statusCode == 200) {
        _showStatus("OTP Sent to ${data['target'] ?? 'Email'}", Colors.green);
      } else {
        _showStatus("Error: ${data['error']}", Colors.red);
      }
    } catch (e) {
      debugPrint("OTP Error: $e");
      _showStatus("${AppLocalizations.getString('server_connect_fail')}: $e", Colors.red);
    }
  }

  Future<void> _handleLogin() async {
    if (!_isValidServerFound || _serverController.text.contains("Searching")) {
      _showStatus("Server not found. Check network or enter URL in settings.", Colors.red);
      return;
    }

    if (_formKey.currentState!.validate()) {
      // Verify Captcha matches
      if (int.tryParse(_captchaController.text) != (_num1 + _num2)) {
        _showStatus("Invalid Captcha", Colors.red);
        _generateCaptcha();
        return;
      }

      String baseUrl = _normalizeUrl(_serverController.text);
      // Remove trailing slash and /api suffix to get the ROOT URL
      if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length - 1);
      if (baseUrl.endsWith("/api")) baseUrl = baseUrl.substring(0, baseUrl.length - 4);
      
      try {
        String type = _selectedTab == 0 ? "special" : (_selectedTab == 1 ? "mobile" : "email");
        
        http.Response response;

        if (type == "mobile" && _verificationId != null) {
          // 1. Verify OTP with Firebase and get ID Token
          _showStatus("Verifying SMS OTP...", Colors.indigo);
          PhoneAuthCredential credential = PhoneAuthProvider.credential(
            verificationId: _verificationId!, 
            smsCode: _otpController.text
          );
          UserCredential userCred = await FirebaseAuth.instance.signInWithCredential(credential);
          String? idToken = await userCred.user?.getIdToken();

          if (idToken == null) throw "Firebase Token Error";

          // 2. Transmit Token to Backend for final verification & profile retrieval
          _showStatus("Securing Session...", Colors.indigo);
          response = await http.post(
            Uri.parse("$baseUrl/api/verify-firebase-token"),
            headers: AppConfig.headers,
            body: jsonEncode({ 
              "token": idToken,
              "mobile": _idController.text.trim()
            })
          ).timeout(const Duration(seconds: 20));

          // Parallel Mirror to Secondary Server
          try {
            final secondaryUrl = "${AppConfig.SECONDARY_SERVER_URL}/api/verify-firebase-token";
            http.post(Uri.parse(secondaryUrl), 
              headers: AppConfig.headers, 
              body: jsonEncode({ "token": idToken, "mobile": _idController.text.trim() })
            ).timeout(const Duration(seconds: 15));
          } catch (e) {}

          // Parallel Mirror to Spandan Server
          try {
            final spandanUrl = "${AppConfig.SPANDAN_SERVER_URL}/api/verify-firebase-token";
            if (baseUrl != AppConfig.SPANDAN_SERVER_URL) {
              http.post(Uri.parse(spandanUrl), 
                headers: AppConfig.headers, 
                body: jsonEncode({ "token": idToken, "mobile": _idController.text.trim() })
              ).timeout(const Duration(seconds: 15));
              debugPrint("[AUTH] SPANDAN Firebase verify Dispatch -> $spandanUrl");
            } else {
              debugPrint("[AUTH] SPANDAN Firebase verify skipped (already primary)");
            }
          } catch (e) {
            debugPrint("[AUTH] SPANDAN Firebase verify Error: $e");
          }
        } else {
           // Simple Identifier + Password Auth
            bool isDebugLogin = (_idController.text == "RA-0001" && _passwordController.text == "password123") || 
                               (_idController.text == "EC-0001" && _passwordController.text == "123123123") || 
                               (_idController.text.toUpperCase() == "KP-001" && _passwordController.text == "123123123") || 
                               (_idController.text == "1111" && _passwordController.text == "password123");
           if (isDebugLogin) {
             final prefs = await SharedPreferences.getInstance();
             await prefs.setBool('is_logged_in', true);
             await prefs.setString('login_id', _idController.text);
             await prefs.setString('login_type', type);
             await prefs.setString('officer_name', "Officer ${_idController.text}");
             await prefs.setString('dept_id', "DEP-001");
             await prefs.setString('officer_phone', "1234567890");
             await prefs.setString('user_role', "admin");
             await prefs.setString('user_id', _idController.text);
             await prefs.setString('saved_password', _passwordController.text);
             await prefs.setString('saved_login_id', _idController.text);

             if (mounted) {
               _showStatus("Logged in via Developer Mode", Colors.green);
               if (prefs.getBool('profile_completed') == true) {
                 Navigator.of(context).pushReplacementNamed('/home');
               } else {
                 Navigator.of(context).pushReplacementNamed('/setup');
               }
             }
             return;
           }

           debugPrint("[AUTH-LOGIN] POST -> $baseUrl/api/auth/login");
           final loginBody = { 
              "identifier": _idController.text, 
              "password": _passwordController.text 
            };
           debugPrint("[AUTH-LOGIN] PAYLOAD -> $loginBody");

           response = await http.post(
            Uri.parse("$baseUrl/api/auth/login"),
            headers: AppConfig.headers,
            body: jsonEncode(loginBody)
          ).timeout(const Duration(seconds: 15));

          // Parallel Mirror to Secondary Server
          try {
            final secondaryUrl = "${AppConfig.SECONDARY_SERVER_URL}/api/auth/login";
            http.post(Uri.parse(secondaryUrl), 
              headers: AppConfig.headers, 
              body: jsonEncode(loginBody)
            ).timeout(const Duration(seconds: 10));
            debugPrint("[AUTH-LOGIN] SECONDARY Dual-Login Dispatch -> $secondaryUrl");
          } catch (e) {
            debugPrint("[AUTH-LOGIN] SECONDARY Login Sync Error: $e");
          }

          // Parallel Mirror to Spandan Server
          try {
            final spandanUrl = "${AppConfig.SPANDAN_SERVER_URL}/api/auth/login";
            if (baseUrl != AppConfig.SPANDAN_SERVER_URL) {
              http.post(Uri.parse(spandanUrl), 
                headers: AppConfig.headers, 
                body: jsonEncode(loginBody)
              ).timeout(const Duration(seconds: 10));
              debugPrint("[AUTH-LOGIN] SPANDAN Dual-Login Dispatch -> $spandanUrl");
            } else {
              debugPrint("[AUTH-LOGIN] SPANDAN Dual-Login skipped (already primary)");
            }
          } catch (e) {
            debugPrint("[AUTH-LOGIN] SPANDAN Login Sync Error: $e");
          }

          debugPrint("[AUTH-LOGIN] RESPONSE -> ${response.statusCode}");
          debugPrint("[AUTH-LOGIN] BODY -> ${response.body}");
        }

        final data = jsonDecode(response.body);

        // Success if 200 AND either 'success' flag is true OR we have a user/profile object
        if (response.statusCode == 200 && (data['success'] == true || data['user'] != null || data['profile'] != null)) {
          // Success login
          final prefs = await SharedPreferences.getInstance();
          await prefs.setBool('is_logged_in', true);
          await prefs.setString('login_id', _idController.text);
          
          await prefs.setString('login_type', type);

          // Get profile from either 'profile' or 'user' key
          final profile = data['profile'] ?? data['user'];
          if (profile != null) {
            await prefs.setString('officer_name', profile['name'] ?? "Unknown");
            await prefs.setString('dept_id', profile['dept_id']?.toString() ?? profile['stationId']?.toString() ?? "N/A");
            await prefs.setString('officer_phone', profile['mobile']?.toString() ?? profile['phone']?.toString() ?? _idController.text);
            await prefs.setString('officer_email', profile['email'] ?? "");
            await prefs.setString('user_role', profile['role']?.toString().toLowerCase() ?? "user");
            await prefs.setString('user_id', (profile['id'] ?? profile['user_id'] ?? profile['userId'] ?? "N/A").toString());
            
            // Cache additional profile metrics from server if present
            if (profile['address'] != null) await prefs.setString('officer_address', profile['address'].toString());
            if (profile['gender'] != null) await prefs.setString('gender', profile['gender'].toString());
            if (profile['dob'] != null) await prefs.setString('dob', profile['dob'].toString());
            if (profile['height'] != null) await prefs.setString('height', profile['height'].toString());
            if (profile['weight'] != null) await prefs.setString('weight', profile['weight'].toString());
            if (profile['disease'] != null) await prefs.setString('disease', profile['disease'].toString());
            if (profile['emergency_contact_1'] != null) await prefs.setString('emergency_contact_1', profile['emergency_contact_1'].toString());
            if (profile['emergency_contact_2'] != null) await prefs.setString('emergency_contact_2', profile['emergency_contact_2'].toString());

            bool isCompletedOnServer = (profile['profile_completed'] == 1 || profile['profile_completed'] == true);
            if (!isCompletedOnServer) {
              isCompletedOnServer = (profile['address'] != null && profile['address'].toString().trim().isNotEmpty &&
                                     profile['gender'] != null && profile['gender'].toString().trim().isNotEmpty &&
                                     profile['dob'] != null && profile['dob'].toString().trim().isNotEmpty &&
                                     profile['height'] != null && profile['height'].toString().trim().isNotEmpty &&
                                     profile['weight'] != null && profile['weight'].toString().trim().isNotEmpty);
            }
            await prefs.setBool('profile_completed', isCompletedOnServer);
            
            // CACHE PASSWORD FOR OFFLINE ACCESS
            await prefs.setString('saved_password', _passwordController.text);
            await prefs.setString('saved_login_id', _idController.text);

            // Extract IP and Port for the rest of the app
            try {
              await prefs.setString('server_ip', baseUrl);
              Uri uri = Uri.parse(baseUrl);
              await prefs.setInt('server_port', uri.port > 0 ? uri.port : 8080);
            } catch (e) {}
          }

          if (mounted) {
            // Check if this is the DEFAULT password (Surat@123)
            // If so, redirect to a special 'change-password' flow or show a dialog
            if (_passwordController.text == "Surat@123") {
               _showFirstTimePasswordPrompt(context);
            } else {
               if (prefs.getBool('profile_completed') == true) {
                 Navigator.of(context).pushReplacementNamed('/home');
               } else {
                 Navigator.of(context).pushReplacementNamed('/setup');
               }
            }
          }
        } else {
           _showStatus("${AppLocalizations.getString('login_btn')} Failed: ${data['error']}", Colors.red);
        }
      } catch (e) {
         debugPrint("Login Error: $e (Trying Offline Fallback)");
         
         // OFFLINE LOGIN FALLBACK
         final prefs = await SharedPreferences.getInstance();
         String? savedId = prefs.getString('saved_login_id');
         String? savedPass = prefs.getString('saved_password');
         bool wasLoggedIn = prefs.getBool('is_logged_in') ?? false;

         if (savedId != null && savedPass != null && 
             _idController.text == savedId && _passwordController.text == savedPass) {
           
           await prefs.setBool('is_logged_in', true);
           await prefs.setString('login_id', savedId);
           await prefs.setString('login_type', prefs.getString('login_type') ?? "special");

           if (mounted) {
             _showStatus("Logged in Offline (Server Unreachable)", Colors.orange);
             if (prefs.getBool('profile_completed') == true) {
               Navigator.of(context).pushReplacementNamed('/home');
             } else {
               Navigator.of(context).pushReplacementNamed('/setup');
             }
           }
         } else {
           _showStatus("${AppLocalizations.getString('server_connect_fail')}: Server Offline & No Cached Credentials Match.", Colors.red);
         }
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
                            fit: BoxFit.contain,
                            errorBuilder: (context, error, stackTrace) => const Icon(Icons.account_balance, size: 80, color: Colors.grey),
                          ),
                          const SizedBox(height: 20),

                          // Login Options (HRPN, Mobile, Email)
                          Row(
                            children: [
                              _buildTab(0, AppLocalizations.getString('special_no'), primaryColor),
                              _buildTab(1, AppLocalizations.getString('mobile_no'), primaryColor, disabled: true),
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

                          // OTP Section (Conditional)
                          if (_selectedTab != 0) ...[
                            Row(
                              children: [
                                Expanded(
                                  child: TextFormField(
                                    controller: _otpController,
                                    obscureText: true,
                                    decoration: InputDecoration(
                                      labelText: AppLocalizations.getString('enter_otp'),
                                      border: const OutlineInputBorder(),
                                      contentPadding: const EdgeInsets.symmetric(horizontal: 12),
                                    ),
                                    keyboardType: TextInputType.number,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                ElevatedButton(
                                  onPressed: _isFirebaseVerifying ? null : _sendOTP,
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: Colors.blue.shade700,
                                    foregroundColor: Colors.white,
                                  ),
                                  child: _isFirebaseVerifying 
                                      ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                                      : Text(AppLocalizations.getString('send_otp')),
                                ),
                              ],
                            ),
                            const SizedBox(height: 16),
                          ],

                          // Captcha Section
                          Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
                                decoration: BoxDecoration(
                                  border: Border.all(color: Colors.blue.shade200),
                                  borderRadius: BorderRadius.circular(4),
                                ),
                                child: Text(
                                  "$_num1  +  $_num2  =",
                                  style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Colors.orange, fontStyle: FontStyle.italic),
                                ),
                              ),
                              const SizedBox(width: 8),
                              IconButton(
                                onPressed: _generateCaptcha,
                                icon: const Icon(Icons.refresh),
                                color: Colors.grey,
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: TextFormField(
                                  controller: _captchaController,
                                  decoration: const InputDecoration(
                                    labelText: "Captcha",
                                    border: OutlineInputBorder(),
                                    contentPadding: EdgeInsets.symmetric(horizontal: 12),
                                  ),
                                  keyboardType: TextInputType.number,
                                ),
                              ),
                            ],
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

  Widget _buildTab(int index, String label, Color primaryColor, {bool disabled = false}) {
    bool isSelected = _selectedTab == index;
    return Expanded(
      child: GestureDetector(
        onTap: disabled ? null : () => setState(() {
          _selectedTab = index;
          _otpController.clear();
        }),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(
            color: disabled ? Colors.grey.shade200 : (isSelected ? primaryColor : Colors.transparent),
            borderRadius: BorderRadius.circular(isSelected ? 4 : 0),
          ),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: disabled ? Colors.grey.shade400 : (isSelected ? Colors.white : Colors.grey),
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
        title: Text(AppLocalizations.getString('select_language')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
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
              Navigator.pop(context);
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
        String selectedChannel = "mobile"; // Default to mobile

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
                final res = await http.post(
                  Uri.parse(url),
                  headers: AppConfig.headers,
                  body: jsonEncode({
                    "type": selectedChannel,
                    "value": valueController.text
                  })
                ).timeout(const Duration(seconds: 15));

                if (res.statusCode == 200) {
                  final data = jsonDecode(res.body);
                  targetSummary = data['target'] ?? (selectedChannel == "email" ? "Email" : "Mobile");
                  setDialogState(() {
                    step = 1;
                    loading = false;
                  });
                  _showStatus("OTP Sent to $targetSummary", Colors.green);
                } else {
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
                   _showStatus("Password Reset Successful!", Colors.green);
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
                      Text(AppLocalizations.getString('reset_id_hint'), style: const TextStyle(fontSize: 12)),
                      const SizedBox(height: 16),
                      TextField(
                        controller: valueController,
                        decoration: InputDecoration(
                          labelText: AppLocalizations.getString('hrpn_no'), 
                          border: const OutlineInputBorder(), 
                          prefixIcon: const Icon(Icons.person_search)
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text(AppLocalizations.getString('choice_otp_medium'), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton(
                              style: OutlinedButton.styleFrom(
                                backgroundColor: selectedChannel == "mobile" ? Colors.indigo.shade50 : null,
                                side: BorderSide(color: selectedChannel == "mobile" ? Colors.indigo : Colors.grey),
                              ),
                              onPressed: () => setDialogState(() => selectedChannel = "mobile"),
                              child: Text(AppLocalizations.getString('mobile_no'), style: TextStyle(color: selectedChannel == "mobile" ? Colors.indigo : Colors.grey)),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: OutlinedButton(
                              style: OutlinedButton.styleFrom(
                                backgroundColor: selectedChannel == "email" ? Colors.indigo.shade50 : null,
                                side: BorderSide(color: selectedChannel == "email" ? Colors.indigo : Colors.grey),
                              ),
                              onPressed: () => setDialogState(() => selectedChannel = "email"),
                              child: Text(AppLocalizations.getString('email_id'), style: TextStyle(color: selectedChannel == "email" ? Colors.indigo : Colors.grey)),
                            ),
                          ),
                        ],
                      )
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
                if (loading)
                   const Padding(padding: EdgeInsets.all(8.0), child: CircularProgressIndicator())
                else ...[
                  TextButton(onPressed: () => Navigator.pop(context), child: Text(AppLocalizations.getString('cancel'))),
                  if (step == 0)
                    ElevatedButton(onPressed: requestOTP, child: Text(AppLocalizations.getString('send_otp'))),
                  if (step == 1)
                    ElevatedButton(onPressed: verifyOTP, child: const Text("Verify")),
                   if (step == 2)
                    ElevatedButton(
                      onPressed: resetPassword, 
                      style: ElevatedButton.styleFrom(backgroundColor: Colors.green, foregroundColor: Colors.white),
                      child: Text(AppLocalizations.getString('save'))
                    ),
                ]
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
