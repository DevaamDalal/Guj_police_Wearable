import 'package:shared_preferences/shared_preferences.dart';

class AppConfig {
  // Primary Server URL (Cloud Tunnel or Static Local IP)
  static const String DEFAULT_SERVER_URL = "https://shy-pianos-shop.loca.lt";
  
  // Security Protocols
  static const String SECURITY_TOKEN = "POLICE_SECRET_789";
  static const String BYPASS_HEADER_KEY = "ngrok-skip-browser-warning"; // Keep for legacy/proxies
  static const String BYPASS_HEADER_VALUE = "true";
  
  // Standard Headers for all API requests
  static Map<String, String> get headers => {
    "Content-Type": "application/json",
    "X-Security-Token": SECURITY_TOKEN,
    BYPASS_HEADER_KEY: BYPASS_HEADER_VALUE,
    "Bypass-Tunnel-Reminder": "true", // Added for LocalTunnel compatibility
  };

  // Authenticated Headers containing cookie and JWT token
  static Future<Map<String, String>> getAuthenticatedHeaders() async {
    final prefs = await SharedPreferences.getInstance();
    String? sessionId = prefs.getString('session_id');
    String? authToken = prefs.getString('auth_token');
    
    Map<String, String> authHeaders = {
      "Content-Type": "application/json",
      "X-Security-Token": SECURITY_TOKEN,
      BYPASS_HEADER_KEY: BYPASS_HEADER_VALUE,
      "Bypass-Tunnel-Reminder": "true",
    };
    
    if (sessionId != null && sessionId.isNotEmpty) {
      authHeaders["Cookie"] = "session_id=$sessionId";
    }
    if (authToken != null && authToken.isNotEmpty) {
      authHeaders["Authorization"] = "Bearer $authToken";
    }
    
    return authHeaders;
  }
}
