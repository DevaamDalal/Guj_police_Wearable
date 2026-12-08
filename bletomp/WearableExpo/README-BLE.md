BLE Dev Client instructions

This project uses `react-native-ble-plx`, which requires native modules not available in the managed Expo Go app. To run BLE you must create an Expo development client with EAS or prebuild the native project:

1) Dev client (recommended):

```bash
cd WearableExpo
# login to your Expo account (create one if needed)
npx eas-cli login
# build a development client for Android
npx eas build --platform android --profile development
# follow the EAS output to install the generated APK on your device
```

2) Or eject/prebuild to bare workflow:

```bash
cd WearableExpo
npx expo prebuild
npx react-native run-android
```

Notes:
- Building a dev client with EAS requires an Expo account and network access. The `eas.json` file is provided with a `development` profile.
- If you only want to test UI and sync features in Expo Go, remove or stub BLE calls; BLE functionality will not work in Expo Go.
