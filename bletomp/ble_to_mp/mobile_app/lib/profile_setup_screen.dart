import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';
import 'app_config.dart';
import 'localization.dart';
import 'package:intl/intl.dart';

class ProfileSetupScreen extends StatefulWidget {
  final bool isEditMode;
  const ProfileSetupScreen({super.key, this.isEditMode = false});

  @override
  State<ProfileSetupScreen> createState() => _ProfileSetupScreenState();
}

class _ProfileSetupScreenState extends State<ProfileSetupScreen> {
  final _formKey = GlobalKey<FormState>();
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _deptController = TextEditingController();
  final TextEditingController _addressController = TextEditingController();
  final TextEditingController _mobileController = TextEditingController();
  final TextEditingController _dobController = TextEditingController();
  final TextEditingController _heightController = TextEditingController();
  final TextEditingController _weightController = TextEditingController();
  final TextEditingController _otherDiseaseController = TextEditingController();
  final TextEditingController _emergencyContact1Controller = TextEditingController();
  final TextEditingController _emergencyContact2Controller = TextEditingController();

  String? _gender;
  String _disease = "None";
  bool _isSaving = false;

  final List<String> _genders = ["Male", "Female", "Other"];
  final List<String> _diseases = ["None", "High Blood Pressure (BP)", "Sugar", "Other"];

  @override
  void initState() {
    super.initState();
    _loadExistingData();
  }


  String _formatDobToShow(String? rawDob) {
    if (rawDob == null || rawDob.isEmpty || rawDob == "N/A") return "";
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
    if (dobStr.isEmpty) return 0;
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

  Future<void> _loadExistingData() async {
    final prefs = await SharedPreferences.getInstance();
    setState(() {
      _nameController.text = prefs.getString('officer_name') ?? "";
      _emailController.text = prefs.getString('officer_email') ?? "";
      _addressController.text = prefs.getString('officer_address') ?? "";
      _mobileController.text = prefs.getString('officer_phone') ?? "";
      _dobController.text = _formatDobToShow(prefs.getString('dob'));
      _heightController.text = prefs.getString('height') ?? "";
      _weightController.text = prefs.getString('weight') ?? "";
      
      String? savedDept = prefs.getString('dept_id');
      if (savedDept != null) {
        _deptController.text = savedDept;
      }

      String? savedGender = prefs.getString('gender');
      if (savedGender != null && _genders.contains(savedGender)) {
        _gender = savedGender;
      }
      
      String? savedDisease = prefs.getString('disease');
      if (savedDisease != null) {
        if (_diseases.contains(savedDisease)) {
          _disease = savedDisease;
        } else if (savedDisease != "None" && savedDisease.isNotEmpty) {
          _disease = "Other";
          _otherDiseaseController.text = savedDisease;
        }
      }

      _emergencyContact1Controller.text = prefs.getString('emergency_contact_1') ?? "";
      _emergencyContact2Controller.text = prefs.getString('emergency_contact_2') ?? "";
    });
  }

  Future<void> _selectDate(BuildContext context) async {
    DateTime? initialDate;
    if (_dobController.text.isNotEmpty) {
      try {
        initialDate = DateFormat('dd-MM-yyyy').parse(_dobController.text);
      } catch (e) {
        try {
          initialDate = DateFormat('yyyy-MM-dd').parse(_dobController.text);
        } catch (_) {}
      }
    }
    
    final DateTime now = DateTime.now();
    final DateTime firstDate = DateTime(1900);
    
    DateTime initial = initialDate ?? DateTime(2000, 1, 1);
    if (initial.isBefore(firstDate)) {
      initial = firstDate;
    }
    if (initial.isAfter(now)) {
      initial = now;
    }

    final DateTime? picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: firstDate,
      lastDate: now,
    );
    if (picked != null) {
      setState(() {
        _dobController.text = DateFormat('dd-MM-yyyy').format(picked);
      });
    }
  }

  Future<void> _saveProfile() async {
    if (!_formKey.currentState!.validate()) return;
    
    setState(() => _isSaving = true);
    
    try {
      final prefs = await SharedPreferences.getInstance();
      String? baseUrl = prefs.getString('server_base_url') ?? prefs.getString('server_ip');
      if (baseUrl == null || baseUrl.isEmpty) {
        baseUrl = AppConfig.DEFAULT_SERVER_URL;
      }
      
      // Cleanup ngrok/url
      if (baseUrl.contains('ngrok')) {
        baseUrl = baseUrl.replaceAll(RegExp(r'http://'), 'https://');
        if (!baseUrl.startsWith('https')) baseUrl = 'https://$baseUrl';
        baseUrl = baseUrl.replaceAll(':8080', '').replaceAll(':443', '');
      } else if (!baseUrl.startsWith('http')) {
        baseUrl = 'http://$baseUrl:8080';
      }
      if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length - 1);
      
      String finalDisease = _disease == "Other" ? _otherDiseaseController.text.trim() : _disease;
      String userId = prefs.getString('user_id') ?? prefs.getString('login_id') ?? "";
      String finalDept = _deptController.text.trim();

      final profileData = {
        "userId": userId,
        "name": _nameController.text.trim(),
        "dept_id": finalDept,
        "address": _addressController.text.trim(),
        "mobile": _mobileController.text.trim(),
        "gender": _gender ?? "",
        "dob": _dobController.text.trim(),
        "height": _heightController.text.trim(),
        "weight": _weightController.text.trim(),
        "disease": finalDisease,
        "emergency_contact_1": _emergencyContact1Controller.text.trim(),
        "emergency_contact_2": _emergencyContact2Controller.text.trim(),
      };

      // Attempt to save to backend (We allow it to fail silently if offline, but store locally)
      try {
        await http.post(
          Uri.parse("$baseUrl/api/profile/update"),
          headers: AppConfig.headers,
          body: jsonEncode(profileData)
        ).timeout(const Duration(seconds: 10));
      } catch (e) {
        debugPrint("Server sync failed, saving locally: $e");
      }

      // Save locally
      await prefs.setString('officer_name', _nameController.text.trim());
      await prefs.setString('dept_id', finalDept);
      await prefs.setString('officer_address', _addressController.text.trim());
      await prefs.setString('officer_phone', _mobileController.text.trim());
      await prefs.setString('gender', _gender ?? "");
      await prefs.setString('dob', _dobController.text.trim());
      await prefs.setString('height', _heightController.text.trim());
      await prefs.setString('weight', _weightController.text.trim());
      await prefs.setString('disease', finalDisease);
      await prefs.setString('emergency_contact_1', _emergencyContact1Controller.text.trim());
      await prefs.setString('emergency_contact_2', _emergencyContact2Controller.text.trim());
      await prefs.setBool('profile_completed', true);

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(widget.isEditMode ? "Profile Updated" : "Profile Setup Complete"), backgroundColor: Colors.green)
        );
        if (widget.isEditMode) {
          Navigator.pop(context, true);
        } else {
          Navigator.of(context).pushReplacementNamed('/home');
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text("Error: $e"), backgroundColor: Colors.red));
      }
    }
    
    if (mounted) {
      setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.isEditMode ? "Edit Profile" : "Complete Your Profile"),
        backgroundColor: Colors.indigo,
        foregroundColor: Colors.white,
        leading: widget.isEditMode
            ? null
            : IconButton(
                icon: const Icon(Icons.arrow_back),
                onPressed: () async {
                  final prefs = await SharedPreferences.getInstance();
                  await prefs.setBool('is_logged_in', false);
                  await prefs.remove('login_id');
                  if (mounted) {
                    Navigator.of(context).pushReplacementNamed('/login');
                  }
                },
              ),
      ),
      body: PopScope(
        canPop: widget.isEditMode,
        onPopInvoked: (didPop) async {
          if (didPop) return;
          final prefs = await SharedPreferences.getInstance();
          await prefs.setBool('is_logged_in', false);
          await prefs.remove('login_id');
          if (mounted) {
            Navigator.of(context).pushReplacementNamed('/login');
          }
        },
        child: SafeArea(
          child: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                if (!widget.isEditMode) ...[
                  Text(
                    AppLocalizations.getString('profile_setup_welcome'),
                    style: const TextStyle(fontSize: 16, color: Colors.blueGrey),
                  ),
                  const SizedBox(height: 20),
                ],
  
                TextFormField(
                  controller: _emailController,
                  readOnly: true,
                  enabled: false,
                  decoration: InputDecoration(labelText: AppLocalizations.getString('email_id'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.email), fillColor: Colors.black12, filled: true),
                ),
                const SizedBox(height: 16),

                TextFormField(
                  controller: _nameController,
                  decoration: InputDecoration(labelText: AppLocalizations.getString('full_name_label'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.person)),
                  validator: (v) => v!.isEmpty ? AppLocalizations.getString('required') : null,
                ),
                const SizedBox(height: 16),

                TextFormField(
                  controller: _deptController,
                  decoration: InputDecoration(labelText: AppLocalizations.getString('enter_police_station'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.business)),
                  validator: (v) => v!.isEmpty ? AppLocalizations.getString('required') : null,
                ),
                const SizedBox(height: 16),

                TextFormField(
                  controller: _mobileController,
                  maxLength: 10,
                  decoration: InputDecoration(labelText: AppLocalizations.getString('mobile_no'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.phone), counterText: ""),
                  keyboardType: TextInputType.phone,
                  validator: (v) => (v == null || v.length != 10) ? "10 digits required" : null,
                ),
                const SizedBox(height: 16),

                TextFormField(
                  controller: _emergencyContact1Controller,
                  maxLength: 10,
                  decoration: InputDecoration(labelText: AppLocalizations.getString('emergency_contact_1'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.contact_phone), counterText: ""),
                  keyboardType: TextInputType.phone,
                  validator: (v) => (v == null || v.length != 10) ? "10 digits required" : null,
                ),
                const SizedBox(height: 16),

                TextFormField(
                  controller: _emergencyContact2Controller,
                  maxLength: 10,
                  decoration: InputDecoration(labelText: AppLocalizations.getString('emergency_contact_2'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.contact_phone), counterText: ""),
                  keyboardType: TextInputType.phone,
                  validator: (v) => (v == null || v.length != 10) ? "10 digits required" : null,
                ),
                const SizedBox(height: 16),
  
                TextFormField(
                  controller: _addressController,
                  decoration: InputDecoration(labelText: AppLocalizations.getString('address'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.home)),
                  maxLines: 2,
                  validator: (v) => v!.isEmpty ? AppLocalizations.getString('required') : null,
                ),
                const SizedBox(height: 16),
  
                DropdownButtonFormField<String>(
                  decoration: InputDecoration(labelText: AppLocalizations.getString('gender_label'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.person)),
                  value: _gender,
                  items: _genders.map((g) => DropdownMenuItem(value: g, child: Text(g == "Male" ? AppLocalizations.getString('gender_male') : (g == "Female" ? AppLocalizations.getString('gender_female') : AppLocalizations.getString('gender_other'))))).toList(),
                  onChanged: (val) => setState(() => _gender = val),
                  validator: (v) => v == null ? AppLocalizations.getString('required') : null,
                ),
                const SizedBox(height: 16),
  
                TextFormField(
                  controller: _dobController,
                  readOnly: true,
                  onTap: () => _selectDate(context),
                  enableInteractiveSelection: false,
                  decoration: InputDecoration(
                    labelText: AppLocalizations.getString('dob_label'),
                    border: const OutlineInputBorder(),
                    prefixIcon: const Icon(Icons.calendar_today),
                    suffixText: _dobController.text.isNotEmpty ? "${AppLocalizations.getString('age_label')}: ${_calculateAge(_dobController.text)}" : "",
                    suffixStyle: const TextStyle(fontWeight: FontWeight.bold, color: Colors.blueGrey),
                    suffixIcon: IconButton(
                      icon: const Icon(Icons.edit_calendar),
                      onPressed: () => _selectDate(context),
                    ),
                  ),
                  validator: (v) => v!.isEmpty ? AppLocalizations.getString('required') : null,
                ),
                const SizedBox(height: 16),
  
                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _heightController,
                        decoration: InputDecoration(labelText: AppLocalizations.getString('height_label'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.height)),
                        keyboardType: TextInputType.number,
                        validator: (v) => v!.isEmpty ? AppLocalizations.getString('required') : null,
                      ),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: TextFormField(
                        controller: _weightController,
                        decoration: InputDecoration(labelText: AppLocalizations.getString('weight_label'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.monitor_weight)),
                        keyboardType: TextInputType.number,
                        validator: (v) => v!.isEmpty ? AppLocalizations.getString('required') : null,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
  
                DropdownButtonFormField<String>(
                  decoration: InputDecoration(labelText: AppLocalizations.getString('disease_declaration'), border: const OutlineInputBorder(), prefixIcon: const Icon(Icons.medical_information)),
                  value: _disease,
                  items: _diseases.map((d) {
                    String locD = d;
                    if (d == "None") locD = AppLocalizations.getString('disease_none');
                    if (d == "High Blood Pressure (BP)") locD = AppLocalizations.getString('disease_bp');
                    if (d == "Sugar") locD = AppLocalizations.getString('disease_sugar');
                    if (d == "Other") locD = AppLocalizations.getString('disease_other');
                    return DropdownMenuItem(value: d, child: Text(locD));
                  }).toList(),
                  onChanged: (val) {
                    setState(() {
                      _disease = val!;
                      if (_disease != "Other") _otherDiseaseController.clear();
                    });
                  },
                ),
                const SizedBox(height: 16),
  
                if (_disease == "Other") ...[
                  TextFormField(
                    controller: _otherDiseaseController,
                    decoration: InputDecoration(labelText: AppLocalizations.getString('specify_disease'), border: const OutlineInputBorder()),
                    validator: (v) => _disease == "Other" && v!.isEmpty ? AppLocalizations.getString('required') : null,
                  ),
                  const SizedBox(height: 16),
                ],
  
                const SizedBox(height: 24),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: _isSaving ? null : _saveProfile,
                    style: ElevatedButton.styleFrom(backgroundColor: Colors.indigo, foregroundColor: Colors.white, padding: const EdgeInsets.symmetric(vertical: 16)),
                    child: _isSaving
                        ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : Text(widget.isEditMode ? AppLocalizations.getString('save_changes') : AppLocalizations.getString('complete_setup')),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
