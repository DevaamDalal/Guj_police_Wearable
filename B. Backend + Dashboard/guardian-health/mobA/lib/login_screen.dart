import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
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

  Future<void> _handleLogin() async {
    if (!_isValidServerFound || _serverController.text.contains("Searching")) {
      _showStatus("Server not found. Check network or enter URL in settings.", Colors.red);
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
            "identifier": _idController.text,
            "password": _passwordController.text
          })
        ).timeout(const Duration(seconds: 15));

        final data = jsonDecode(response.body);

        if (response.statusCode == 200 && data['user'] != null) {
          // Success login
          final prefs = await SharedPreferences.getInstance();
          await prefs.setBool('is_logged_in', true);
          await prefs.setString('login_id', _idController.text);
          
          // Determine type based on input (just for legacy UI logic)
          String type = _idController.text.contains("@") ? "email" : "special";
          await prefs.setString('login_type', type);

          // Extract session cookie
          String? rawCookie = response.headers['set-cookie'];
          if (rawCookie != null) {
             // Basic parsing (might contain multiple cookies separated by comma, but usually we just want session_id)
             await prefs.setString('session_cookie', rawCookie);
          }

          if (data['auth_token'] != null) {
             await prefs.setString('auth_token', data['auth_token']);
          }

          // Save Profile Data from Server
          final profile = data['profile'];
          if (profile != null) {
            await prefs.setString('user_id', profile['id']?.toString() ?? "");
            await prefs.setString('officer_name', profile['name'] ?? "Unknown");
            await prefs.setString('dept_id', profile['dept_id'] ?? "");
            await prefs.setString('officer_phone', profile['mobile'] ?? "");
            await prefs.setString('officer_email', profile['email'] ?? "");
            await prefs.setString('officer_address', profile['address'] ?? "");
            await prefs.setString('user_role', profile['role'] ?? "user");
            await prefs.setString('officer_badge', profile['special_no'] ?? "");

            await prefs.setString('officer_gender', profile['gender'] ?? "");
            await prefs.setString('officer_dob', profile['dob'] ?? "");
            await prefs.setString('officer_emergency_contact', profile['emergencyContact'] ?? "");
            await prefs.setString('officer_emergency_contact_2', profile['emergencyContact2'] ?? "");
            await prefs.setString('officer_height', profile['height']?.toString() ?? "");
            await prefs.setString('officer_weight', profile['weight']?.toString() ?? "");
            await prefs.setBool('officer_has_high_bp', profile['hasHighBp'] ?? false);
            await prefs.setBool('officer_has_diabetes', profile['hasDiabetes'] ?? false);
            await prefs.setString('officer_other_disease', profile['otherDisease'] ?? "");
            
            // CACHE PASSWORD FOR OFFLINE ACCESS
            await prefs.setString('saved_password', _passwordController.text);
            await prefs.setString('saved_login_id', _idController.text);

            // Extract IP and Port for the rest of the app
            try {
              Uri uri = Uri.parse(baseUrl);
              await prefs.setString('server_ip', uri.host);
              await prefs.setInt('server_port', uri.port);
            } catch (e) {}
          }

          if (mounted) {
            // Check if this is the DEFAULT password
            if (_passwordController.text == "Surat@123" || _passwordController.text == "password123") {
               _showFirstTimePasswordPrompt(context);
            } else {
               Navigator.of(context).pushReplacementNamed('/home');
            }
          }
        } else {
           _showStatus("${AppLocalizations.getString('login_btn')} Failed: ${data['error'] ?? 'Invalid credentials'}", Colors.red);
        }
      } catch (e) {
         debugPrint("Login Error: $e (Trying Offline Fallback)");
         
         // OFFLINE LOGIN FALLBACK
         final prefs = await SharedPreferences.getInstance();
         String? savedId = prefs.getString('saved_login_id');
         String? savedPass = prefs.getString('saved_password');

         if (savedId != null && savedPass != null && 
             _idController.text == savedId && _passwordController.text == savedPass) {
           
           await prefs.setBool('is_logged_in', true);
           await prefs.setString('login_id', savedId);

           if (mounted) {
             _showStatus("Logged in Offline (Server Unreachable)", Colors.orange);
             Navigator.of(context).pushReplacementNamed('/home');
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
                            errorBuilder: (context, error, stackTrace) => const Icon(Icons.account_balance, size: 80, color: Colors.grey),
                          ),
                          const SizedBox(height: 20),

                          const Text("Police Data Hub Login", style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Colors.black87)),
                          const SizedBox(height: 20),

                          // Dynamic Input Field
                          TextFormField(
                            controller: _idController,
                            decoration: InputDecoration(
                              labelText: "Email, Badge ID or Phone",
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
                            onPressed: () => _showForgotPasswordDialog(),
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
      barrierDismissible: true,
      builder: (context) {
        bool loading = false;
        final valueController = TextEditingController(text: initialValue);

        return StatefulBuilder(
          builder: (context, setDialogState) {
            
            Future<String> getSafeUrl(String path) async {
              String baseUrl = _serverController.text.trim();
              if (baseUrl.isEmpty) {
                 final prefs = await SharedPreferences.getInstance();
                 baseUrl = prefs.getString('server_ip') ?? AppConfig.DEFAULT_SERVER_URL;
              }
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

            Future<void> requestReset() async {
              if (valueController.text.isEmpty) return;
              setDialogState(() => loading = true);
              try {
                final url = await getSafeUrl("/api/auth/forgot-password");
                final res = await http.post(
                  Uri.parse(url),
                  headers: AppConfig.headers,
                  body: jsonEncode({
                    "emailOrBadgeId": valueController.text
                  })
                ).timeout(const Duration(seconds: 15));

                if (res.statusCode == 200) {
                  final data = jsonDecode(res.body);
                  Navigator.pop(context);
                  _showStatus(data['message'] ?? "Reset link sent.", Colors.green);
                } else {
                  final data = jsonDecode(res.body);
                  throw data['error'] ?? "Unknown Error";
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
                  const Text("Enter your Registered Mobile, Email, or Badge ID. A reset link will be sent if it exists in the system."),
                  const SizedBox(height: 16),
                  TextField(
                    controller: valueController,
                    decoration: const InputDecoration(labelText: "Email or Badge ID", border: OutlineInputBorder(), prefixIcon: Icon(Icons.person_search)),
                  ),
                ],
              ),
              actions: [
                TextButton(onPressed: () => Navigator.pop(context), child: Text(AppLocalizations.getString('cancel'))),
                ElevatedButton(
                  onPressed: loading ? null : requestReset, 
                  child: loading ? const SizedBox(height: 15, width: 15, child: CircularProgressIndicator()) : const Text("Send Reset Link")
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
            child: const Text("Set New Password via Email"),
          )
        ],
      ),
    );
  }
}
