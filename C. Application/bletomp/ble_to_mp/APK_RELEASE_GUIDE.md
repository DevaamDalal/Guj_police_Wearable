# Flutter APK Versioning & Release Guide

This guide explains how to update the version and generate a production-ready APK for the **Police Data Hub** mobile application.

---

## 1. How to Change the App Version
The versioning and build information are managed in the `pubspec.yaml` file located in the `mobile_app` directory.

### Step 1: Locate `pubspec.yaml`
Open `e:\Project\snp\ble_to_mp\mobile_app\pubspec.yaml`.

### Step 2: Modify the `version` line
Find the line that starts with `version:`. It follows the format `x.y.z+n`:
- **x.y.z**: This is the **Version Name** (e.g., 1.0.1). This is what users see in the app settings or Play Store.
- **n**: This is the **Build Number** (e.g., 2). This must be an integer and **must increase** every time you make a new release.

**Example Change:**
```yaml
# From:
version: 1.0.1+2

# To (for next update):
version: 1.0.2+3
```

---

## 2. How to Generate a Release APK
Generating a release APK ensures the code is optimized, minified, and ready for real-world field use.

### Step 1: Open Terminal
Navigate to the `mobile_app` project directory:
```powershell
cd e:\Project\snp\ble_to_mp\mobile_app
```

### Step 2: Run the Build Command
Run the following command to create the release APK:
```powershell
flutter build apk --release
```

### Step 3: Locate the APK
Once the build is complete, Flutter will save the APK here:
`e:\Project\snp\ble_to_mp\mobile_app\build\app\outputs\flutter-apk\app-release.apk`

---

## 3. Best Practices for Release
1.  **Clean Before Build**: If you encounter strange build errors, run `flutter clean` then `flutter pub get` before building.
2.  **Check build.gradle.kts**: Ensure the `minSdk` and `targetSdk` are correct for your target devices.
3.  **Pro-Tip**: After building, rename your APK file with the version number (e.g., `ble_bridge_v1.0.2.apk`) so you can track which file is which.

---
*Created by: Antigravity AI*
*Date: March 16, 2026*
