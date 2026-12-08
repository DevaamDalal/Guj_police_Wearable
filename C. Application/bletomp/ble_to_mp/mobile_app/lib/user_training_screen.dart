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
            AppLocalizations.getString('train_card1_title'),
            AppLocalizations.getString('train_card1_sub'),
            AppLocalizations.getString('train_card1_content'),
            Icons.shield,
          ),
          _trainingCard(
            context,
            AppLocalizations.getString('train_card2_title'),
            AppLocalizations.getString('train_card2_sub'),
            AppLocalizations.getString('train_card2_content'),
            Icons.lock_outline,
          ),
          _trainingCard(
            context,
            AppLocalizations.getString('train_card3_title'),
            AppLocalizations.getString('train_card3_sub'),
            AppLocalizations.getString('train_card3_content'),
            Icons.battery_charging_full,
          ),
          _trainingCard(
            context,
            AppLocalizations.getString('train_card4_title'),
            AppLocalizations.getString('train_card4_sub'),
            AppLocalizations.getString('train_card4_content'),
            Icons.warning_amber_rounded,
          ),
          const Divider(height: 30),
          Text(
            AppLocalizations.getString('train_video_title'),
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.indigo),
          ),
          const SizedBox(height: 10),
          _videoPlaceholder(AppLocalizations.getString('train_vid1')),
          _videoPlaceholder(AppLocalizations.getString('train_vid2')),
          _videoPlaceholder(AppLocalizations.getString('train_vid3')),
        ],
      ),
    );
  }

  Widget _trainingCard(BuildContext context, String title, String subtitle, String content, IconData icon) {
    return Card(
      elevation: 2,
      margin: const EdgeInsets.only(bottom: 12),
      clipBehavior: Clip.antiAlias,
      child: ExpansionTile(
        leading: CircleAvatar(
          backgroundColor: Colors.indigo.shade50,
          child: Icon(icon, color: Colors.indigo),
        ),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.bold)),
        subtitle: Text(subtitle),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            color: Colors.indigo.shade50.withOpacity(0.5),
            width: double.infinity,
            child: Text(
              content,
              style: const TextStyle(fontSize: 14, height: 1.5, color: Colors.black87),
            ),
          )
        ],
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
