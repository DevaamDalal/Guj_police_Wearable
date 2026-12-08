# Apple iOS Deployment Guide for BLE Bridge App

To run and release this app on iOS, you must have a **macOS machine with Xcode installed**. Flutter cannot build for iOS directly from a Windows environment.

---

## 1. Prerequisites
- **Computer:** A Mac (MacBook, iMac, or Mac Mini).
- **Software:** 
  - [Xcode](https://developer.apple.com/xcode/) (latest stable version).
  - [Flutter SDK](https://docs.flutter.dev/get-started/install/macos) for macOS.
  - [CocoaPods](https://cocoapods.org/) (`sudo gem install cocoapods`).
- **Hardware:** A physical iPhone (BLE features do not work on simulators).

---

## 2. iOS Configuration (Runner Project)

### A. Info.plist Permissions
The app requires permissions for Bluetooth and Location to function in the background. Open `ios/Runner/Info.plist` and ensure these keys are present (currently they are partially configured):

```xml
<key>NSBluetoothAlwaysUsageDescription</key>
<string>This app needs always-on Bluetooth access to monitor heart rate and vitals from your sensor even when the app is in the background.</string>
<key>NSBluetoothPeripheralUsageDescription</key>
<string>Bluetooth is used to connect to your health sensor device.</string>
<key>NSLocationAlwaysAndWhenInUseUsageDescription</key>
<string>Location access is required to track officer safety and movement paths in real-time.</string>
<key>NSLocationWhenInUseUsageDescription</key>
<string>Location access is required to track officer safety.</string>
```

### B. Background Modes
1. Open the project in Xcode (`open ios/Runner.xcworkspace`).
2. Select the **Runner** target.
3. Go to **Signing & Capabilities**.
4. Click **+ Capability** and add **Background Modes**.
5. Check the following:
   - **Location updates** (Required for background GPS).
   - **Uses Bluetooth LE accessories** (Required for `flutter_blue_plus` in background).
   - **Background fetch** (Required for `flutter_background_service`).
   - **Background processing** (Required for background data sync).

---

## 3. Podfile Setup (Permission Handler)

Because this app uses `permission_handler`, you must tell the iOS build which permissions to "enable" in the underlying code. 

Create or Edit `ios/Podfile` on your Mac and add this `post_install` block:

```ruby
post_install do |installer|
  installer.pods_project.targets.each do |target|
    flutter_additional_ios_build_settings(target)
    
    target.build_configurations.each do |config|
      # Enable specific permissions for this app
      config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] ||= [
        '$(inherited)',
        'PERMISSION_LOCATION=1',
        'PERMISSION_BLUETOOTH=1',
        'PERMISSION_NOTIFICATIONS=1'
      ]
    end
  end
end
```

---

## 4. Building the App

Once on a Mac and the configuration is set:

1. **Get Dependencies:**
   ```bash
   flutter pub get
   ```
2. **Install Pods:**
   ```bash
   cd ios
   pod install
   cd ..
   ```
3. **Run on Device:**
   - Connect your iPhone.
   - Run: `flutter run`

---

## 5. App Store Release Checklist

1. **Apple Developer Account:** You need a paid account ($99/year) to publish to the App Store or TestFlight.
2. **App Icons:** Use [AppIcon.co](https://www.appicon.co/) to generate all required iOS icon sizes.
3. **App Store Connect:**
   - Create a new App record.
   - Set the Bundle ID.
4. **Archive & Upload:**
   - In Xcode, select **Product > Archive**.
   - click **Distribute App** to upload.
5. **TestFlight:** Use TestFlight to distribute the app to internal testers.

---

**Note on Background Permissions:** Apple is strict about background Bluetooth/Location. You must provide a clear explanation in the submission notes explaining the safety use-case for the police officers.
