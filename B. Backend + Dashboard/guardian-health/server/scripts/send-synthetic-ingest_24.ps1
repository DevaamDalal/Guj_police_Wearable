$API_URL = "http://localhost/api/health/ingest"
# $API_URL = "https://spandan.app/api/health/ingest"

$INTERVAL_SECONDS = 5

$AUTH_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoyNH0.6oJWsBIhrp69kkuuAIPjzgP4djLG1Cen41sMRYONy5c"
$USER_ID = 24
$MAC_ADDRESS = "AA:BB:CC:DD:EE:56"
$DEVICE_NAME = "SVNIT_CRL_02"

# One session per run, matching BridgeManager.start (mobA/lib/main.dart:783).
# Namespaced by watch+user so it can never collide with another run --
# see docs/mobile-watch-linkage-migration.md #3.4.
$SESSION_ID = "sess_$($MAC_ADDRESS -replace ':','')_$($USER_ID)_$((Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmssfff'))"

$tests = @(
    @{
        Name = "NORMAL"
        Pulse = 82
        Spo2 = 98
        Temp = 36.8
        Battery = 90
        Stress = 3
    },
    @{
        Name = "HIGH_HEART_RATE"
        Pulse = 132
        Spo2 = 98
        Temp = 36.8
        Battery = 90
        Stress = 5
    },
    @{
        Name = "LOW_SPO2"
        Pulse = 84
        Spo2 = 85
        Temp = 36.8
        Battery = 90
        Stress = 5
    },
    @{
        Name = "HIGH_TEMPERATURE"
        Pulse = 88
        Spo2 = 97
        Temp = 39.6
        Battery = 90
        Stress = 5
    },
    @{
        Name = "LOW_TEMPERATURE"
        Pulse = 76
        Spo2 = 98
        Temp = 34.2
        Battery = 90
        Stress = 5
    },
    @{
        Name = "MULTIPLE_CRITICAL"
        Pulse = 145
        Spo2 = 82
        Temp = 40.1
        Battery = 90
        Stress = 9
    },
    @{
        Name = "LOW_BATTERY"
        Pulse = 82
        Spo2 = 98
        Temp = 36.8
        Battery = 8
        Stress = 3
    },
    @{
        Name = "HIGH_STRESS_ONLY"
        Pulse = 82
        Spo2 = 98
        Temp = 36.8
        Battery = 90
        Stress = 10
    }
)

$i = 0

Write-Host "Starting health ingest scenario tests..."
Write-Host "Press Ctrl+C to stop.`n"

while ($true) {

    $test = $tests[$i]
    $timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

    # Motion/orientation -- previously absent entirely from this script (the
    # ble_samples object below only ever carried hr/spo2/temp/battery), so
    # accel/gyro/mag/batV were always null for every reading this sent.
    $accelX = [math]::Round((Get-Random -Minimum -300 -Maximum 300) / 1000.0, 6)
    $accelY = [math]::Round((Get-Random -Minimum -300 -Maximum 300) / 1000.0, 6)
    $accelZ = [math]::Round((Get-Random -Minimum 9500 -Maximum 10100) / 1000.0, 6)
    $gyroX = [math]::Round((Get-Random -Minimum -50 -Maximum 50) / 1000.0, 6)
    $gyroY = [math]::Round((Get-Random -Minimum -50 -Maximum 50) / 1000.0, 6)
    $gyroZ = [math]::Round((Get-Random -Minimum -50 -Maximum 50) / 1000.0, 6)
    $magX = [math]::Round((Get-Random -Minimum 40000 -Maximum 50000) / 1000.0, 6)
    $magY = [math]::Round((Get-Random -Minimum 5000 -Maximum 15000) / 1000.0, 6)
    $magZ = [math]::Round((Get-Random -Minimum -25000 -Maximum -15000) / 1000.0, 6)
    $baro = [math]::Round((Get-Random -Minimum -0.5 -Maximum 1.5), 6)
    $batV = [math]::Round(3.5 + ($test.Battery / 100.0) * 0.7, 2)

    $CENTER_LAT = 21.20
    $CENTER_LNG = 72.85

    # Maximum random deviation in degrees
    $LAT_RANGE = 0.01
    $LNG_RANGE = 0.01

    # Random location around the configured center
    $lat = [math]::Round(
        $CENTER_LAT + ((Get-Random -Minimum -10000 -Maximum 10001) / 10000.0) * $LAT_RANGE,
        6
    )

    $lng = [math]::Round(
        $CENTER_LNG + ((Get-Random -Minimum -10000 -Maximum 10001) / 10000.0) * $LNG_RANGE,
        6
    )

    $payload = @{
        user_id = $USER_ID
        auth_token = $AUTH_TOKEN
        timestamp = $timestamp
        session_id = $SESSION_ID

        location = @{
            lat = $lat
            lng = $lng
            alt = 15
        }

        pulse = $test.Pulse
        spo2 = $test.Spo2
        temperature = $test.Temp
        battery = $test.Battery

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
        barometer = $baro

        mac_address = $MAC_ADDRESS
        device_name = $DEVICE_NAME

        ai_state = "normal"
        stress_index = $test.Stress

        app_message = $test.Name

        # Kept as a matching audit trail, not the source of truth.
        ble_samples = @(
            @{
                hr = $test.Pulse
                spo2 = $test.Spo2
                temp = $test.Temp
                battery = $test.Battery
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
                barometer = $baro
            }
        )
        ir = 120000.0
        red = 105000.0
    } | ConvertTo-Json -Depth 5

    try {
        $response = Invoke-RestMethod `
            -Uri $API_URL `
            -Method POST `
            -Body $payload `
            -ContentType "application/json"

        Write-Host "===================================="
        Write-Host "Scenario : $($test.Name)"
        Write-Host "Pulse    : $($test.Pulse)"
        Write-Host "SpO2     : $($test.Spo2)"
        Write-Host "Temp     : $($test.Temp)"
        Write-Host "Battery  : $($test.Battery)"
        Write-Host "Stress   : $($test.Stress)"
        Write-Host "Response : $(($response | ConvertTo-Json -Depth 5))"
    }
    catch {
        Write-Host "Scenario : $($test.Name)"
        Write-Host $_
    }

    $i = ($i + 1) % $tests.Count

    Start-Sleep $INTERVAL_SECONDS
}