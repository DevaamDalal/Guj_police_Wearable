#!/usr/bin/env python3
"""
Spandan Health Ingestion Simulator
Generates high-fidelity synthetic vital telemetry matching the mobile application's
exact format, dynamically signs HS256 JWT auth tokens using AppConfig's JWT_SECRET,
and transmits packets to Spandan API server.
"""

import time
import random
import json
import hmac
import hashlib
import base64
import urllib.request
from datetime import datetime

# ======================================================================
# CONFIGURATION
# ======================================================================
API_URL = "https://spandan.app/api/health/ingest"
# API_URL = "http://localhost:8080/api/health/ingest"
INTERVAL_SECONDS = 3

# Identity credentials matching app developer rules
USER_ID = 24
OFFICER_NAME = "Officer Demo"
OFFICER_ID = "EC-0001"
MAC_ADDRESS = "AA:BB:CC:DD:EE:56"
SESSION_ID = datetime.now().strftime("%Y-%m-%d %H-%M-%S")

# Secrets matching AppConfig.dart
SECURITY_TOKEN = "POLICE_SECRET_789"
JWT_SECRET = "SURAT_POLICE_SECURE_TOKEN_2024_JWT"

# ======================================================================
# HELPER FUNCTIONS
# ======================================================================
def base64url_encode(payload_bytes):
    """Encodes bytes into base64url string without padding."""
    return base64.urlsafe_b64encode(payload_bytes).decode('utf-8').rstrip('=')

def generate_jwt(user_id, secret):
    """
    Generates a signed HS256 JSON Web Token (JWT) matching SNP specifications.
    Uses pure Python standard library to ensure cross-platform compatibility.
    """
    header = {"alg": "HS256", "typ": "JWT"}
    now = int(time.time())
    payload = {
        "user_id": int(user_id),
        "iat": now,
        "exp": now + 86400,  # Expires in 24 hours
        "issuer": "SNP_POLICE_APP"
    }

    # Encode header and payload to base64url
    header_json = json.dumps(header, separators=(',', ':')).encode('utf-8')
    payload_json = json.dumps(payload, separators=(',', ':')).encode('utf-8')
    
    header_b64 = base64url_encode(header_json)
    payload_b64 = base64url_encode(payload_json)

    # Signature payload
    sign_base = f"{header_b64}.{payload_b64}".encode('utf-8')
    
    # HMAC-SHA256 signature
    signature = hmac.new(
        secret.encode('utf-8'),
        sign_base,
        hashlib.sha256
    ).digest()
    
    signature_b64 = base64url_encode(signature)

    return f"{header_b64}.{payload_b64}.{signature_b64}"

def transmit_packet(url, payload):
    """Sends JSON POST request with required security headers using urllib."""
    headers = {
        "Content-Type": "application/json",
        "X-Security-Token": SECURITY_TOKEN,
        "ngrok-skip-browser-warning": "true",
        "Bypass-Tunnel-Reminder": "true"
    }
    
    data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(url, data=data, headers=headers, method='POST')
    
    try:
        with urllib.request.urlopen(req, timeout=8) as response:
            status_code = response.getcode()
            response_body = response.read().decode('utf-8')
            return status_code, response_body
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8')
    except Exception as e:
        return 0, str(e)

# ======================================================================
# SIMULATION LOOP
# ======================================================================
if __name__ == "__main__":
    print("============================================================")
    print("  SPANDAN SECURE SYNTHETIC DATA INGESTION CLIENT  ")
    print("============================================================")
    print(f"Target Endpoint : {API_URL}")
    print(f"Interval        : {INTERVAL_SECONDS}s")
    print(f"Officer         : {OFFICER_NAME} ({OFFICER_ID})")
    print(f"User ID         : {USER_ID}")
    print(f"Session ID      : {SESSION_ID}")
    print(f"JWT Secret Key  : {JWT_SECRET[:6]}... (Loaded)")
    print("Press [Ctrl+C] to stop.")
    print("============================================================")
    print("")

    try:
        while True:
            # Generate new authorization token for the user dynamically
            token = generate_jwt(USER_ID, JWT_SECRET)

            # Format UTC timestamp required by system
            timestamp = datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S")

            # Generate synthetic metrics
            pulse = random.randint(72, 108)
            spo2 = random.randint(93, 100)
            temperature = round(random.randint(362, 382) / 10.0, 1)
            battery = random.randint(55, 100)

            # GPS coordinates around Surat region
            lat = round(random.uniform(21.120000, 21.280000), 6)
            lng = round(random.uniform(72.760000, 72.930000), 6)
            alt = random.randint(5, 40)

            # Raw peripheral string
            ble_sample = (
                f"IR=120000,Red=105000,HR={pulse}.0,SpO2={spo2}.0,Temp={temperature},"
                f"BatPct={battery},BatV=4.20,accX=0.00,accY=0.00,accZ=9.81,"
                f"gyroX=0.01,gyroY=0.01,gyroZ=0.01,magX=45.0,magY=10.0,magZ=-20.0"
            )

            # Full payload matching Flutter app schema
            payload = {
                "session_id": SESSION_ID,
                "officer_name": OFFICER_NAME,
                "officer_id": OFFICER_ID,
                "user_id": str(USER_ID),
                "phone": "1234567890",
                "address": "N/A",
                "verified_login_id": OFFICER_ID,
                "mac_address": MAC_ADDRESS,
                "service_uuid": "4fafc201-1fb5-459e-8fcc-c5c9c331914b",
                "char_uuid": "beb5483e-36e1-4688-b7f5-ea07361b26a8",
                "timestamp": timestamp,
                "location": {
                    "lat": lat,
                    "lng": lng,
                    "alt": alt
                },
                "ble_samples": [
                    ble_sample
                ],
                "ir": 120000.0,
                "red": 105000.0,
                "auth_token": token,
                "background_mode": True,
                "app_origin_url": "https://spandan.app"
            }

            status, body = transmit_packet(API_URL, payload)

            print(f"[{datetime.now().strftime('%H:%M:%S')}] HTTPStatus: {status} | Pulse: {pulse} | SpO2: {spo2}% | Temp: {temperature}C")
            print(f"Server Response: {body}")
            print("-" * 60)

            time.sleep(INTERVAL_SECONDS)

    except KeyboardInterrupt:
        print("\nSimulation stopped by user.")
