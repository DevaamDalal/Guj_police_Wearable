import 'package:flutter/material.dart';
import 'dart:ui' as ui;
import 'package:intl/intl.dart';
import 'main.dart'; // BridgeManager
import 'localization.dart';
import 'threshold_service.dart';

class GraphSeries {
  final List<double> data;
  final Color color;
  final double min;
  final double max;
  final String type; // 'hr', 'spo2', 'temp'
  GraphSeries({required this.data, required this.color, required this.min, required this.max, required this.type});
}

class SparklinePainter extends CustomPainter {
  final List<GraphSeries> series;
  final List<DateTime> times;
  final List<double>? battHistory;
  final double? selectionX;
  final double? selectionY;
  final int? selectionIndex;

  SparklinePainter({
    required this.series, 
    required this.times, 
    this.battHistory,
    this.selectionX, 
    this.selectionY, 
    this.selectionIndex
  });

  @override
  void paint(Canvas canvas, Size size) {
    // Determine the max Y value for scaling
    // Standardized vertical range for all graphs as requested: 25 to 115
    const double fixedMin = 25.0;
    const double fixedMax = 115.0;
    final double range = fixedMax - fixedMin;

    final gridLevels = [25.0, 50.0, 75.0, 100.0];
    
    final gridPaint = Paint()
      ..color = Colors.grey.withOpacity(0.2)
      ..strokeWidth = 1.0;
    
    const double verticalPadding = 10.0;
    final double drawingAreaHeight = size.height - (verticalPadding * 2);
    
    for (var level in gridLevels) {
       double y = size.height - verticalPadding - ((level - fixedMin) / range * drawingAreaHeight);
       canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
       
       final textPainter = TextPainter(
         text: TextSpan(text: level.toInt().toString(), style: const TextStyle(color: Colors.grey, fontSize: 8)),
         textDirection: ui.TextDirection.ltr,
       )..layout();
       textPainter.paint(canvas, Offset(-textPainter.width - 4, y - (textPainter.height / 2)));
    }

    if (times.isEmpty) {
       // DRAW "Waiting for data" message
       final textPainter = TextPainter(
         text: TextSpan(text: AppLocalizations.getString('no_history_label'), style: TextStyle(color: Colors.grey.shade400, fontSize: 12)),
         textDirection: ui.TextDirection.ltr,
       )..layout();
       textPainter.paint(canvas, Offset((size.width - textPainter.width) / 2, (size.height - textPainter.height) / 2));
       return;
    }

    // Draw Vertical Grid Lines (based on time)
    int verticalLines = 5;
    for (int i = 0; i < verticalLines; i++) {
       double x = size.width * (i / (verticalLines - 1));
       canvas.drawLine(Offset(x, 0), Offset(x, size.height), gridPaint);
       
       if (times.isNotEmpty) {
         int idx = ((i / (verticalLines - 1)) * (times.length - 1)).toInt();
         String timeStr = DateFormat('hh:mm a').format(times[idx]);
         final textPainter = TextPainter(
           text: TextSpan(text: timeStr, style: const TextStyle(color: Colors.grey, fontSize: 8)),
           textDirection: ui.TextDirection.ltr,
         )..layout();
         textPainter.paint(canvas, Offset(x - (textPainter.width / 2), size.height + 4));
       }
    }

    for (var s in series) {
      if (s.data.isEmpty) continue;
      
      final paint = Paint()
        ..color = s.color
        ..strokeWidth = 2.0
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round;

      if (s.data.length == 1) {
        // Draw a single dot if only one sample exists
        final x = 0.0;
        final cappedValue = (s.data[0] < fixedMin) ? fixedMin : ((s.data[0] > fixedMax) ? fixedMax : s.data[0]);
        final y = size.height - verticalPadding - ((cappedValue - fixedMin) / range * drawingAreaHeight);
        canvas.drawCircle(Offset(x, y), 3, paint..color = s.color..style = PaintingStyle.fill);
        continue;
      }

      final double stepX = size.width / (s.data.length - 1);

      final linePaint = Paint()
        ..color = s.color
        ..strokeWidth = 2.0
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round;

      for (int i = 0; i < s.data.length - 1; i++) {
        final x1 = i * stepX;
        final cappedValue1 = (s.data[i] < fixedMin) ? fixedMin : ((s.data[i] > fixedMax) ? fixedMax : s.data[i]);
        final y1 = size.height - verticalPadding - ((cappedValue1 - fixedMin) / range * drawingAreaHeight);

        final x2 = (i + 1) * stepX;
        final cappedValue2 = (s.data[i + 1] < fixedMin) ? fixedMin : ((s.data[i + 1] > fixedMax) ? fixedMax : s.data[i + 1]);
        final y2 = size.height - verticalPadding - ((cappedValue2 - fixedMin) / range * drawingAreaHeight);

        canvas.drawLine(Offset(x1, y1), Offset(x2, y2), linePaint);
      }
    }

    // DRAW SELECTION INDICATOR
    if (selectionX != null && selectionIndex != null && times.isNotEmpty && selectionIndex! < times.length) {
      final idx = selectionIndex!;
      final double stepX = times.length > 1 ? size.width / (times.length - 1) : 0;
      final double x = times.length > 1 ? idx * stepX : size.width / 2;

      // Vertical Bar
      canvas.drawLine(
        Offset(x, -10), 
        Offset(x, size.height + 10), 
        Paint()..color = Colors.indigo.withOpacity(0.5)..strokeWidth = 2..style = PaintingStyle.stroke
      );

      // Value Circle Points
      for (var s in series) {
        if (idx < s.data.length) {
          final cappedValue = (s.data[idx] < fixedMin) ? fixedMin : ((s.data[idx] > fixedMax) ? fixedMax : s.data[idx]);
          final double y = size.height - verticalPadding - ((cappedValue - fixedMin) / range * drawingAreaHeight);
          canvas.drawCircle(Offset(x, y), 4, Paint()..color = s.color);
        }
      }
      String timeStr = DateFormat('MMM dd, hh:mm a').format(times[idx]);
      String hrVal = idx < series[0].data.length ? series[0].data[idx].toStringAsFixed(0) : "-";
      String spo2Val = idx < series[1].data.length ? series[1].data[idx].toStringAsFixed(0) : "-";
      String tempVal = idx < series[2].data.length ? BridgeManager().convertTemp(series[2].data[idx]).toStringAsFixed(1) : "-";
      String tempLabel = "°${BridgeManager().tempUnit}";
      double rawBatt = (battHistory != null && idx < battHistory!.length) ? battHistory![idx] : 0.0;
      String battVal = (battHistory != null && idx < battHistory!.length) ? rawBatt.toStringAsFixed(0) : "-";

      final hrColor = idx < series[0].data.length ? series[0].color : Colors.teal;
      final spo2Color = idx < series[1].data.length ? series[1].color : Colors.blue;
      final tempColor = idx < series[2].data.length ? series[2].color : Colors.purple;

      final tooltipPainter = TextPainter(
        text: TextSpan(
          children: [
            TextSpan(text: "$timeStr\n", style: const TextStyle(color: Colors.black, fontWeight: FontWeight.bold, fontSize: 13)),
            TextSpan(text: "${AppLocalizations.getString('hr_label')}: $hrVal\n", style: TextStyle(color: hrColor, fontWeight: FontWeight.bold, fontSize: 12)),
            TextSpan(text: "${AppLocalizations.getString('spo2_label')}: $spo2Val\n", style: TextStyle(color: spo2Color, fontWeight: FontWeight.bold, fontSize: 12)),
            TextSpan(text: "${AppLocalizations.getString('temp_label')}: $tempVal$tempLabel", style: TextStyle(color: tempColor, fontWeight: FontWeight.bold, fontSize: 12)),
          ]
        ),
        textDirection: ui.TextDirection.ltr,
      )..layout();

      double tooltipX = x + 10;
      if (tooltipX + tooltipPainter.width > size.width) tooltipX = x - tooltipPainter.width - 10;
      
      double tooltipY = -80; 
      
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromLTWH(tooltipX - 8, tooltipY - 6, tooltipPainter.width + 16, tooltipPainter.height + 12), const Radius.circular(8)),
        Paint()..color = Colors.white.withOpacity(0.98)..style = PaintingStyle.fill..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2)
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromLTWH(tooltipX - 8, tooltipY - 6, tooltipPainter.width + 16, tooltipPainter.height + 12), const Radius.circular(8)),
        Paint()..color = Colors.indigo.shade300..style = PaintingStyle.stroke..strokeWidth = 2
      );
      
      tooltipPainter.paint(canvas, Offset(tooltipX, tooltipY));

      if (selectionY != null) {
        canvas.drawCircle(Offset(x, selectionY!), 8, Paint()..color = Colors.indigo.withOpacity(0.3));
        canvas.drawCircle(Offset(x, selectionY!), 6, Paint()..color = Colors.indigo);
        canvas.drawCircle(Offset(x, selectionY!), 4, Paint()..color = Colors.white);
      }
    }
  }

  @override
  bool shouldRepaint(covariant SparklinePainter oldDelegate) => true;
}
