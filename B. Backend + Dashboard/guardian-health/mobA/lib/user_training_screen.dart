import 'package:flutter/material.dart';
import 'localization.dart';

class UserTrainingScreen extends StatelessWidget {
  const UserTrainingScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(AppLocalizations.getString('user_training'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _trainingCard(
            context,
            "Officer Safety Protocols",
            "Learn about the standard operating procedures for using this device in the field.",
            Icons.shield,
          ),
          _trainingCard(
            context,
            "Data Privacy Guidelines",
            "Understand how personal health data is encrypted and securely transmitted.",
            Icons.lock_outline,
          ),
          _trainingCard(
            context,
            "Device Maintenance",
            "Best practices for charging and maintaining the BLE sensor battery life.",
            Icons.battery_charging_full,
          ),
          _trainingCard(
            context,
            "Emergency Procedures",
            "What to do if the device triggers a critical alert or fails during an operation.",
            Icons.warning_amber_rounded,
          ),
          const Divider(height: 30),
          const Text(
            "Video Tutorials",
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.indigo),
          ),
          const SizedBox(height: 10),
          _videoPlaceholder("How to Pair Sensor"),
          _videoPlaceholder("Dashboard Walkthrough"),
          _videoPlaceholder("Generating Reports"),
        ],
      ),
    );
  }

  Widget _trainingCard(BuildContext context, String title, String subtitle, IconData icon) {
    return Card(
      elevation: 2,
      margin: const EdgeInsets.only(bottom: 12),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: Colors.indigo.shade50,
          child: Icon(icon, color: Colors.indigo),
        ),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.bold)),
        subtitle: Text(subtitle),
        trailing: const Icon(Icons.arrow_forward_ios, size: 16),
        onTap: () {
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text("Module opening... (Content pending)")));
        },
      ),
    );
  }

  Widget _videoPlaceholder(String title) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      height: 80,
      decoration: BoxDecoration(
        color: Colors.black12,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: Colors.grey.shade300),
      ),
      child: Center(
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.play_circle_fill, color: Colors.indigo, size: 32),
            const SizedBox(width: 12),
            Text(title, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
          ],
        ),
      ),
    );
  }
}
