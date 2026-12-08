import re

path = r"E:\Project\snp\ble_to_mp\mobile_app\lib\main.dart"
with open(path, "r", encoding="utf-8") as f:
    content = f.read()

# Fix the broken _buildVitalCard
broken_pattern = r"Widget _buildVitalCard\(String label, String value, IconData icon, Color color\) \{\s+return Container\(\s+padding: const EdgeInsets\.all\(16\),\s+decoration: BoxDecoration\(\s+color: Colors\.white,\s+borderRadius: BorderRadius\.circular\(16\),\s+boxShadow: \[BoxShadow\(color: Colors\.black12, blurRadius: 4, offset: Offset\(0, 2\)\)\],\s+\),\s+child: Row\(\s+children: \[\s+Widget _buildLegendItem"
restored = """Widget _buildVitalCard(String label, String value, IconData icon, Color color) {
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

  Widget _buildLegendItem"""

content = re.sub(broken_pattern, restored, content)

with open(path, "w", encoding="utf-8") as f:
    f.write(content)
