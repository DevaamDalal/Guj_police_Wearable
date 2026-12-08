import re

path = r"E:\Project\snp\ble_to_mp\mobile_app\lib\main.dart"
with open(path, "r", encoding="utf-8") as f:
    content = f.read()

# Add Firebase Init to main
print("Attempting to add Firebase Init to main.dart")

# Find line 31: WidgetsFlutterBinding.ensureInitialized();
pattern = r"WidgetsFlutterBinding\.ensureInitialized\(\);"
replacement = "WidgetsFlutterBinding.ensureInitialized();\n  try { await Firebase.initializeApp(); } catch (e) { print('Firebase Init Skip: $e'); }"

if re.search(pattern, content):
    content = re.sub(pattern, replacement, content, count=1)
    print("Found and replaced WidgetsFlutterBinding.ensureInitialized()")
else:
    print("Could NOT find WidgetsFlutterBinding.ensureInitialized()")

with open(path, "w", encoding="utf-8") as f:
    f.write(content)
