  #!/bin/bash
  # ----------------------------------------------------------------------
  # SPANDAN SYNTHETIC INGEST PACKET TRANSMITTER
  # This script sends synthetic health packets to the Spandan API server
  # simulating the mobile app's background synchronization payload.
  # ----------------------------------------------------------------------

  # Configuration
  API_URL="https://spandan.app/api/health/ingest"
  # API_URL="http://localhost:8080/api/health/ingest"
  INTERVAL_SECONDS=3

  # Developer credentials & tokens matching application defaults
  AUTH_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoyNH0.6oJWsBIhrp69kkuuAIPjzgP4djLG1Cen41sMRYONy5c"
  USER_ID="24"
  OFFICER_NAME="Officer Demo"
  OFFICER_ID="EC-0001"
  MAC_ADDRESS="AA:BB:CC:DD:EE:56"
  SESSION_ID=$(date +"%Y-%m-%d %H-%M-%S")
  SECURITY_TOKEN="POLICE_SECRET_789"

  # Helper function to generate a random float between two values
  get_random_float() {
      local min=$1
      local max=$2
      awk -v min="$min" -v max="$max" -v seed="$RANDOM" 'BEGIN{srand(seed); print min + rand() * (max - min)}'
  }

  # Helper function to generate a random integer between two values
  get_random_int() {
      local min=$1
      local max=$2
      echo $(( min + RANDOM % (max - min + 1) ))
  }

  echo "============================================================"
  echo "  SPANDAN SYNTHETIC DATA INGESTION CLIENT  "
  echo "============================================================"
  echo "Target Endpoint : $API_URL"
  echo "Interval        : ${INTERVAL_SECONDS}s"
  echo "Officer         : $OFFICER_NAME ($OFFICER_ID)"
  echo "User ID         : $USER_ID"
  echo "Session ID      : $SESSION_ID"
  echo "MAC Address     : $MAC_ADDRESS"
  echo "Press [Ctrl+C] to stop."
  echo "============================================================"
  echo ""

  while true; do
      # Fetch UTC timestamp format "yyyy-MM-dd HH:mm:ss"
      timestamp=$(date -u +"%Y-%m-%d %H:%M:%S")

      pulse=$(get_random_int 72 108)
      spo2=$(get_random_int 93 100)
      temp_raw=$(get_random_int 362 382)
      temperature=$(awk -v t="$temp_raw" 'BEGIN {print t / 10}')
      battery=$(get_random_int 55 100)

      # GPS varying near Surat, Gujarat area
      lat=$(get_random_float 21.120000 21.280000)
      lng=$(get_random_float 72.760000 72.930000)
      alt=$(get_random_int 5 40)

      # Format the BLE raw sample string as simulated by the BLE peripheral
      ble_sample="IR=120000,Red=105000,HR=${pulse}.0,SpO2=${spo2}.0,Temp=${temperature},BatPct=${battery},BatV=4.20,accX=0.00,accY=0.00,accZ=9.81,gyroX=0.01,gyroY=0.01,gyroZ=0.01,magX=45.0,magY=10.0,magZ=-20.0"

      # Construct the JSON payload strictly matching the mobile app's schema
      payload=$(cat <<EOF
  {
    "session_id": "${SESSION_ID}",
    "officer_name": "${OFFICER_NAME}",
    "officer_id": "${OFFICER_ID}",
    "user_id": "${USER_ID}",
    "phone": "1234567890",
    "address": "N/A",
    "verified_login_id": "${OFFICER_ID}",
    "mac_address": "${MAC_ADDRESS}",
    "service_uuid": "4fafc201-1fb5-459e-8fcc-c5c9c331914b",
    "char_uuid": "beb5483e-36e1-4688-b7f5-ea07361b26a8",
    "timestamp": "${timestamp}",
    "location": {
      "lat": ${lat},
      "lng": ${lng},
      "alt": ${alt}
    },
    "ble_samples": [
      "${ble_sample}"
    ],
    "ir": 120000.0,
    "red": 105000.0,
    "auth_token": "${AUTH_TOKEN}",
    "background_mode": true,
    "app_origin_url": "https://spandan.app"
  }
  EOF
  )

      # Send POST request via curl
      response_body=$(curl -s -X POST \
        -H "Content-Type: application/json" \
        -H "X-Security-Token: ${SECURITY_TOKEN}" \
        -H "ngrok-skip-browser-warning: true" \
        -H "Bypass-Tunnel-Reminder: true" \
        -d "$payload" \
        "$API_URL")

      # Log results
      echo "[$(date +"%H:%M:%S")] Ingested packet -> pulse=$pulse spo2=$spo2 temp=$temperature battery=$battery"
      echo "Response: $response_body"
      echo ""

      sleep $INTERVAL_SECONDS
  done
