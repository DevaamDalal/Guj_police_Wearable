class AppConfig {
  // Primary Server URL (Defaulted to Spandan Cloud)
  static const String DEFAULT_SERVER_URL = "https://spandan.app";
  static const String INGEST_URL = "$DEFAULT_SERVER_URL/api/health/ingest";

  // Secondary Endpoint (drew-womb)
  static const String SECONDARY_SERVER_URL = "https://drew-womb-consensus.ngrok-free.dev";
  static const String SECONDARY_INGEST_URL = "$SECONDARY_SERVER_URL/api/health/ingest";

  // Developer Endpoint (Room for developer)
  static const String DEVELOPER_SERVER_URL = "https://tautly-unsavable-shaunna.ngrok-free.dev";
  static const String DEVELOPER_INGEST_URL = "$DEVELOPER_SERVER_URL/api/health/ingest";

  // Spandan Cloud Endpoint
  static const String SPANDAN_SERVER_URL = "https://spandan.app";
  static const String SPANDAN_INGEST_URL = "$SPANDAN_SERVER_URL/api/health/ingest";

 
  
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

  // JWT Security Key (Used for Backend Authentication)
  static const String JWT_SECRET = "SURAT_POLICE_SECURE_TOKEN_2024_JWT";
}
