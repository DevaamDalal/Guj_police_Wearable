import 'package:flutter/material.dart';
import 'localization.dart';

class UserManualScreen extends StatelessWidget {
  const UserManualScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(AppLocalizations.getString('user_manual'))),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _sectionTitle("1. Getting Started"),
            _paragraph(
                "Welcome to the BLE Bridge application. This section guides you through the initial setup and login process."),
            _bulletPoint("Ensure your internet connection is active."),
            _bulletPoint("Keep GPS and Bluetooth enabled at all times."),
            const SizedBox(height: 16),
            _sectionTitle("2. Login Process"),
            _paragraph(
                "You can login using three methods: Special Number, Mobile Number, or Email ID. For first-time users, use the 'Send OTP' feature to verify your identity."),
            _bulletPoint("Enter your registered ID."),
            _bulletPoint("Solve the captcha challenge."),
            _bulletPoint("Select 'OTP' mode and tap 'Send OTP'."),
            _bulletPoint("Enter the 4-digit code received on your registered contact."),
            const SizedBox(height: 16),
            _sectionTitle("3. Scanning Devices"),
            _paragraph(
                "Once logged in, the app automatically scans for nearby BLE devices. "
                "The dashboard displays real-time health metrics including Heart Rate, SpO2, and Motion data."),
            const SizedBox(height: 16),
            _sectionTitle("4. Troubleshooting"),
            _paragraph("If you face connectivity issues:"),
            _bulletPoint("Restart Bluetooth and GPS."),
            _bulletPoint("Check your internet connection."),
            _bulletPoint("Contact the Admin if your login ID is not recognized."),
          ],
        ),
      ),
    );
  }

  Widget _sectionTitle(String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(text,
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.indigo)),
    );
  }

  Widget _paragraph(String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(text, style: const TextStyle(fontSize: 14, height: 1.5)),
    );
  }

  Widget _bulletPoint(String text) {
    return Padding(
      padding: const EdgeInsets.only(left: 16, bottom: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text("• ", style: TextStyle(fontWeight: FontWeight.bold)),
          Expanded(child: Text(text)),
        ],
      ),
    );
  }
}
