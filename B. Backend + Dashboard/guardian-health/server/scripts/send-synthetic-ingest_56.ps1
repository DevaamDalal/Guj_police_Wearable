# $API_URL = "http://localhost:3000/api/health/ingest"
$API_URL = "https://spandan.app/api/health/ingest"
$INTERVAL_SECONDS = 3
$AUTH_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoyNH0.6oJWsBIhrp69kkuuAIPjzgP4djLG1Cen41sMRYONy5c"
$USER_ID = 24
$MAC_ADDRESS = "AA:BB:CC:DD:EE:56"
$DEVICE_NAME = "SVNIT_CRL_03"

# One session per run, matching BridgeManager.start (mobA/lib/main.dart:783).
# Namespaced by watch+user -- see docs/mobile-watch-linkage-migration.md #3.4.
$SESSION_ID = "sess_$($MAC_ADDRESS -replace ':','')_$($USER_ID)_$((Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmssfff'))"

# [double] typing is required here, not cosmetic: an untyped $min binds a
# negative literal (e.g. -0.30) as a STRING when passed positionally, which
# turns "$min + ..." below into string concatenation instead of addition and
# throws inside [math]::Round on every call with a negative -Min.
function Get-RandomFloat([double]$min, [double]$max) {
    return [math]::Round(($min + (Get-Random -Minimum 0.0 -Maximum 1.0) * ($max - $min)), 6)
}

Write-Host "Sending synthetic ingest packets to $API_URL every $INTERVAL_SECONDS s (user_id=$USER_ID)"
Write-Host "Press Ctrl+C to stop.`n"

while ($true) {
    $timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

    $pulse = Get-Random -Minimum 72 -Maximum 108
    $spo2 = Get-Random -Minimum 93 -Maximum 100
    $temp_raw = Get-Random -Minimum 362 -Maximum 382
    $battery = Get-Random -Minimum 55 -Maximum 100

    $temperature = [math]::Round($temp_raw / 10, 1)
    $irValue = Get-RandomFloat 115000 125000
    $redValue = Get-RandomFloat 100000 110000
    $lat = Get-RandomFloat 21.120000 21.280000
    $lng = Get-RandomFloat 72.760000 72.930000
    $alt = Get-Random -Minimum 5 -Maximum 40

    # Motion/orientation -- previously absent entirely from this script (the
    # ble_samples object below only ever carried hr/spo2/temp/battery), so
    # accel/gyro/mag/batV were always null for every reading this sent.
    $accelX = Get-RandomFloat -0.30 0.30
    $accelY = Get-RandomFloat -0.30 0.30
    $accelZ = Get-RandomFloat 9.50 10.10
    $gyroX = Get-RandomFloat -0.05 0.05
    $gyroY = Get-RandomFloat -0.05 0.05
    $gyroZ = Get-RandomFloat -0.05 0.05
    $magX = Get-RandomFloat 40.0 50.0
    $magY = Get-RandomFloat 5.0 15.0
    $magZ = Get-RandomFloat -25.0 -15.0
    $batV = [math]::Round(3.5 + ($battery / 100.0) * 0.7, 2)

    $payload = @{
        user_id = $USER_ID
        auth_token = $AUTH_TOKEN
        timestamp = $timestamp
        session_id = $SESSION_ID
        location = @{
            lat = $lat
            lng = $lng
            alt = $alt
        }
        pulse = $pulse
        spo2 = $spo2
        temperature = $temperature
        battery = $battery

        # Root-level motion -- preferred by the backend over ble_samples (see
        # docs/mobile-watch-linkage-migration.md #3.5).
        accelX = $accelX
        accelY = $accelY
        accelZ = $accelZ
        gyroX = $gyroX
        gyroY = $gyroY
        gyroZ = $gyroZ
        magX = $magX
        magY = $magY
        magZ = $magZ
        batV = $batV

        mac_address = $MAC_ADDRESS
        device_name = $DEVICE_NAME
        ai_state = "normal"
        app_message = "synthetic-live-packet"
        # Kept as a matching audit trail, not the source of truth.
        ble_samples = @(
            @{
                hr = $pulse
                spo2 = $spo2
                temp = $temperature
                battery = $battery
                accelX = $accelX
                accelY = $accelY
                accelZ = $accelZ
                gyroX = $gyroX
                gyroY = $gyroY
                gyroZ = $gyroZ
                magX = $magX
                magY = $magY
                magZ = $magZ
                batV = $batV
            }
        )
        ir = $irValue
        red = $redValue
    } | ConvertTo-Json -Depth 5

    try {
        $response = Invoke-RestMethod -Uri $API_URL -Method POST -Body $payload -ContentType "application/json"
        $status = 200
        $body = $response | ConvertTo-Json -Depth 5
    } catch {
        $status = $_.Exception.Response.StatusCode.value__
        $body = $_.Exception.Message
    }

    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] status=$status pulse=$pulse spo2=$spo2 temp=$temperature battery=$battery"
    Write-Host $body
    Write-Host ""

    Start-Sleep -Seconds $INTERVAL_SECONDS
}