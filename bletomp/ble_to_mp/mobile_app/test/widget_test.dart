import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:ble_bridge_app/main.dart';
import 'package:ble_bridge_app/login_screen.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('App basic initialization and login screen smoke test', (WidgetTester tester) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(const MyApp(isLoggedIn: false, profileCompleted: false));

    // Verify that the login screen is displayed
    expect(find.byType(LoginScreen), findsOneWidget);
  });
}
