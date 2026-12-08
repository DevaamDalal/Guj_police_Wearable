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
        Uri.parse("${AppConfig.DEFAULT_SERVER_URL}/api/add-member"),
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
          "role": "user"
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
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.admin_panel_settings, size: 80, color: Colors.grey),
              const SizedBox(height: 20),
              Text(
                "Public Registration Disabled",
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: primaryColor),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 12),
              const Text(
                "Officer accounts must be created by administrators via the web dashboard.",
                style: TextStyle(fontSize: 16, color: Colors.black54),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 32),
              SizedBox(
                width: 200,
                child: ElevatedButton(
                  onPressed: () => Navigator.pop(context),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: primaryColor,
                    foregroundColor: Colors.white,
                  ),
                  child: const Text("Go Back"),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
