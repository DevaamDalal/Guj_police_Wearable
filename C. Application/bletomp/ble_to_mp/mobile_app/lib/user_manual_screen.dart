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
            _sectionTitle(AppLocalizations.getString('manual_sec1_title')),
            _paragraph(AppLocalizations.getString('manual_sec1_p1')),
            _bulletPoint(AppLocalizations.getString('manual_sec1_b1')),
            _bulletPoint(AppLocalizations.getString('manual_sec1_b2')),
            const SizedBox(height: 16),
            _sectionTitle(AppLocalizations.getString('manual_sec2_title')),
            _paragraph(AppLocalizations.getString('manual_sec2_p1')),
            _bulletPoint(AppLocalizations.getString('manual_sec2_b1')),
            _bulletPoint(AppLocalizations.getString('manual_sec2_b2')),
            _bulletPoint(AppLocalizations.getString('manual_sec2_b3')),
            _bulletPoint(AppLocalizations.getString('manual_sec2_b4')),
            const SizedBox(height: 16),
            _sectionTitle(AppLocalizations.getString('manual_sec3_title')),
            _paragraph(AppLocalizations.getString('manual_sec3_p1')),
            const SizedBox(height: 16),
            _sectionTitle(AppLocalizations.getString('manual_sec4_title')),
            _paragraph(AppLocalizations.getString('manual_sec4_p1')),
            _bulletPoint(AppLocalizations.getString('manual_sec4_b1')),
            _bulletPoint(AppLocalizations.getString('manual_sec4_b2')),
            _bulletPoint(AppLocalizations.getString('manual_sec4_b3')),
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
