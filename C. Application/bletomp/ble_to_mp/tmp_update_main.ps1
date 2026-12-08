$path = "E:\Project\snp\ble_to_mp\mobile_app\lib\main.dart"
$content = [IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)

# Restore _buildVitalCard with Expanded to prevent overflow
$oldBroken = "Widget _buildVitalCard(String label, String value, IconData icon, Color color) {`r`n      return Container(`r`n        padding: const EdgeInsets.all(16),`r`n        decoration: BoxDecoration(`r`n          color: Colors.white,`r`n          borderRadius: BorderRadius.circular(16),`r`n          boxShadow: [BoxShadow(color: Colors.black12, blurRadius: 4, offset: Offset(0, 2))],`r`n        ),`r`n        child: Row(`r`n          children: [`r`n`r`n   Widget _buildLegendItem"

$restored = "Widget _buildVitalCard(String label, String value, IconData icon, Color color) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [BoxShadow(color: Colors.black12, blurRadius: 4, offset: const Offset(0, 2))],
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: color.withOpacity(0.1), shape: BoxShape.circle),
            child: Icon(icon, color: color, size: 30),
          ),
          const SizedBox(width: 20),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: const TextStyle(fontSize: 14, color: Colors.blueGrey, fontWeight: FontWeight.w500)),
                Text(value, 
                  maxLines: 2, overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: color)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLegendItem"

$content = $content.Replace($oldBroken, $restored)

[IO.File]::WriteAllText($path, $content, [System.Text.Encoding]::UTF8)
