# ----------------------------------------------------------------------
# SPANDAN SYNTHETIC INGEST PACKET TRANSMITTER (mobile-protocol-accurate)
#
# Replicates the Flutter app's BridgeManager send loop as it exists after
# migration 0007_link_health_data_to_watch:
#   - session_id minted ONCE per bridge start (BridgeManager.start,
#     mobA/lib/main.dart:783), namespaced by watch+officer so two bridges
#     never collide -- see docs/mobile-watch-linkage-migration.md sec 3.4.
#   - a fresh UTC ISO-8601 timestamp captured per packet, not local
#     wall-clock (mobA/lib/main.dart:1557; sec 3.3 -- an offset-less timestamp
#     is read in the server's own zone and lands 5h30m off in production).
#   - mac_address + device_name of the connected watch, OMITTED (not sent
#     as a placeholder) when no watch is paired (sec 3.2).
#   - vitals AND motion (accelX/Y/Z, gyroX/Y/Z, magX/Y/Z, batV) at the root
#     of the packet, the way the backend prefers and the foreground app path
#     must also do (sec 3.5) -- ble_samples is kept only as a matching audit
#     trail, not as the source of truth.
#   - the same request headers the real client sends
#     (X-Security-Token, ngrok-skip-browser-warning).
#
# Full contract: docs/mobile-watch-linkage-migration.md
# Endpoint reference: docs/health-ingest-api.md
# ----------------------------------------------------------------------

param(
    [string]$ApiBase = "http://localhost/api",
    [int]$IntervalSeconds = 3,

    # Auth: either supply a ready-made token, or sign in the way the app
    # does (POST /api/auth/login) so a server-issued token is used. A
    # self-signed token is NOT accepted as proof of anything by the server --
    # see the note on JWT verification in the migration guide, sec 3.6.
    [string]$AuthToken,
    [string]$LoginIdentifier,
    [string]$LoginPassword,

    [int]$UserId = 75,
    [string]$OfficerName = "ECE",
    [string]$OfficerBadge = "EC-0001",

    [string]$MacAddress = "AA:BB:CC:DD:EE:56",
    [string]$DeviceName = "SVNIT_CRL_01",

    # Simulates a watch that never paired / dropped its BLE link. Omits
    # mac_address and device_name entirely rather than sending a placeholder
    # like "SIMULATED" -- since migration 0007 that string would auto-register
    # a real (bogus) watch and steal the assignment on every packet. See sec 3.2.
    [switch]$NoDevice,

    # Hands the SAME watch to a second officer after N packets, to exercise
    # the per-officer segmentation this migration introduced. 0 disables it.
    # Requires -HandoverUserId and -HandoverAuthToken (or -HandoverLoginIdentifier
    # / -HandoverLoginPassword).
    [int]$HandoverAfter = 0,
    [int]$HandoverUserId = 0,
    [string]$HandoverOfficerName = "Second Officer",
    [string]$HandoverAuthToken,
    [string]$HandoverLoginIdentifier,
    [string]$HandoverLoginPassword
)

$ErrorActionPreference = "Stop"

$IngestUrl = "$ApiBase/health/ingest"
$LoginUrl = "$ApiBase/auth/login"
$SecurityToken = "POLICE_SECRET_789"

$Random = [System.Random]::new()

function Get-RandomFloat {
    param([double]$Min, [double]$Max)
    return [Math]::Round(($Min + ($Random.NextDouble() * ($Max - $Min))), 6)
}

function Get-RandomInt {
    param([int]$Min, [int]$Max)
    return $Random.Next($Min, $Max + 1)
}

# session_id: minted once per bridge start, exactly like BridgeManager.start
# (main.dart:783) -- but namespaced by watch + officer so that, unlike the
# app's current DateFormat('yyyy-MM-dd HH-mm-ss'), two sessions starting in
# the same second can never collide (sec 3.4).
function New-SessionId {
    param([string]$Mac, [int]$Uid)
    $stamp = (Get-Date).ToUniversalTime().ToString("yyyyMMddHHmmssfff")
    $device = if ([string]::IsNullOrWhiteSpace($Mac)) { "NODEV" } else { ($Mac -replace ':', '').ToUpper() }
    return "sess_${device}_${Uid}_$stamp"
}

function Invoke-Login {
    param([string]$Identifier, [string]$Password)
    Write-Host "Logging in as $Identifier via $LoginUrl ..."
    $body = @{ value = $Identifier; password = $Password } | ConvertTo-Json
    $resp = Invoke-RestMethod -Uri $LoginUrl -Method Post -ContentType "application/json" -Body $body
    if (-not $resp.auth_token) { throw "Login succeeded but no auth_token was returned." }
    return $resp
}

# -- Step 1: obtain the primary officer's auth_token, the way the app does --
if (-not $AuthToken) {
    if (-not $LoginIdentifier -or -not $LoginPassword) {
        throw "Supply -AuthToken directly, or -LoginIdentifier/-LoginPassword to sign in like the app does."
    }
    $loginResponse = Invoke-Login -Identifier $LoginIdentifier -Password $LoginPassword
    $AuthToken = $loginResponse.auth_token
    # toAppUser() returns the numeric id as a string field named "id", not "userId" --
    # get this wrong and the packet's user_id silently stays at the -UserId default,
    # mismatching the id embedded in auth_token, and every packet 403s.
    if ($loginResponse.user.id) { $UserId = [int]$loginResponse.user.id }
    Write-Host "Signed in. user_id=$UserId"
}

# -- Step 2 (optional): pre-resolve the handover officer's token up front so
#    a failed login is caught before the stream starts, not mid-run. --
if ($HandoverAfter -gt 0 -and -not $HandoverAuthToken) {
    if ($HandoverLoginIdentifier -and $HandoverLoginPassword) {
        $handoverLogin = Invoke-Login -Identifier $HandoverLoginIdentifier -Password $HandoverLoginPassword
        $HandoverAuthToken = $handoverLogin.auth_token
        if (-not $HandoverUserId -and $handoverLogin.user.id) { $HandoverUserId = [int]$handoverLogin.user.id }
    }
}

# The mac used to NAME the session must match what actually goes on the
# wire: NoDevice sends no mac_address at all, so the session id should read
# NODEV too, not the (unused) -MacAddress default.
$EffectiveMac = if ($NoDevice) { "" } else { $MacAddress }
$SessionId = New-SessionId -Mac $EffectiveMac -Uid $UserId
$CurrentUserId = $UserId
$CurrentOfficerName = $OfficerName
$CurrentAuthToken = $AuthToken
$PacketCount = 0
$HandoverDone = $false

Write-Host "============================================================"
Write-Host "  SPANDAN SYNTHETIC DATA INGESTION CLIENT (protocol-accurate)"
Write-Host "============================================================"
Write-Host "Target Endpoint : $IngestUrl"
Write-Host "Interval        : ${IntervalSeconds}s"
Write-Host "Officer         : $OfficerName ($OfficerBadge) -> user_id=$UserId"
Write-Host "Session ID      : $SessionId"
if ($NoDevice) {
    Write-Host "Watch           : none (mac_address/device_name omitted -- sec 3.2)"
} else {
    Write-Host "Watch           : $DeviceName ($MacAddress)"
}
if ($HandoverAfter -gt 0 -and $HandoverUserId -and $HandoverAuthToken) {
    Write-Host "Handover        : after $HandoverAfter packets -> user_id=$HandoverUserId ($HandoverOfficerName)"
} elseif ($HandoverAfter -gt 0) {
    Write-Host "Handover        : requested but incomplete (need -HandoverUserId + -HandoverAuthToken or login) -- skipping"
}
Write-Host "Press Ctrl+C to stop."
Write-Host "============================================================"
Write-Host ""

while ($true) {
    $PacketCount++

    if ($HandoverAfter -gt 0 -and -not $HandoverDone -and $PacketCount -gt $HandoverAfter -and $HandoverUserId -and $HandoverAuthToken) {
        $CurrentUserId = $HandoverUserId
        $CurrentOfficerName = $HandoverOfficerName
        $CurrentAuthToken = $HandoverAuthToken
        # A handover is a new wear session on the same watch -- mint a new
        # session_id rather than reusing the outgoing officer's.
        $SessionId = New-SessionId -Mac $EffectiveMac -Uid $CurrentUserId
        $HandoverDone = $true
        Write-Host ""
        Write-Host ">>> HANDOVER: watch now worn by $CurrentOfficerName (user_id=$CurrentUserId), new session=$SessionId"
        Write-Host ""
    }

    # Fresh UTC ISO-8601 timestamp per packet, captured at send time -- the
    # app must capture this at SAMPLE time, including for queued/offline
    # packets (sec 3.3). Never format local time without an offset.
    $timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")

    $pulse = Get-RandomInt 72 108
    $spo2 = Get-RandomInt 93 100
    $temperature = (Get-RandomInt 362 382) / 10.0
    $battery = Get-RandomInt 55 100
    $stress = Get-RandomInt 1 4
    $irValue = Get-RandomFloat 115000 125000
    $redValue = Get-RandomFloat 100000 110000

    # Motion/orientation, jittered around a stationary-wrist baseline (the
    # earlier hardcoded 0.00/9.81/0.01/45.0/10.0/-20.0 constants never varied
    # packet to packet, unlike every other vital here). accelZ centers on
    # gravity (m/s^2); gyro is near-zero angular velocity; mag follows a
    # steady local-field baseline. batV is loosely tied to $battery so a low
    # charge also reads as a low pack voltage.
    $accelX = Get-RandomFloat -0.30 0.30
    $accelY = Get-RandomFloat -0.30 0.30
    $accelZ = Get-RandomFloat 9.50 10.10
    $gyroX = Get-RandomFloat -0.05 0.05
    $gyroY = Get-RandomFloat -0.05 0.05
    $gyroZ = Get-RandomFloat -0.05 0.05
    $magX = Get-RandomFloat 40.0 50.0
    $magY = Get-RandomFloat 5.0 15.0
    $magZ = Get-RandomFloat -25.0 -15.0
    $batV = [Math]::Round(3.5 + ($battery / 100.0) * 0.7, 2)

    # GPS scatter around SVNIT campus, Surat.
    $lat = Get-RandomFloat 21.160000 21.180000
    $lng = Get-RandomFloat 72.780000 72.840000
    $alt = Get-RandomInt 5 40

    # Raw BLE text sample, kept only as an audit trail -- the backend does
    # not decrypt or rely on this when root-level vitals are present (sec
    # 3.5), so it mirrors the root-level values below rather than carrying
    # its own separate (and previously static) readings.
    $bleSample = "IR=$irValue,Red=$redValue,HR=$pulse,SpO2=$spo2,Temp=$temperature,BatPct=$battery,BatV=$batV," +
                 "accX=$accelX,accY=$accelY,accZ=$accelZ,gyroX=$gyroX,gyroY=$gyroY,gyroZ=$gyroZ,magX=$magX,magY=$magY,magZ=$magZ"

    $payload = [ordered]@{
        user_id            = $CurrentUserId
        auth_token         = $CurrentAuthToken
        timestamp          = $timestamp
        session_id         = $SessionId

        officer_name       = $CurrentOfficerName
        dept_id            = $OfficerBadge
        phone              = "9876543210"
        verified_login_id  = $OfficerBadge

        location           = @{ lat = $lat; lng = $lng; alt = $alt }

        # Root-level vitals -- preferred by the backend over ble_samples, and
        # the ONLY vitals source when ble_samples are encrypted (sec 3.5).
        # Real readings only: never send 0 to mean "no reading", an in-range
        # 0 is stored as a genuine 0 bpm / 0% SpO2 / 0% battery.
        pulse              = $pulse
        spo2               = $spo2
        temperature        = $temperature
        battery            = $battery
        stress             = $stress
        ir                 = $irValue
        red                = $redValue
        batV               = $batV
        accelX             = $accelX
        accelY             = $accelY
        accelZ             = $accelZ
        gyroX              = $gyroX
        gyroY              = $gyroY
        gyroZ              = $gyroZ
        magX               = $magX
        magY               = $magY
        magZ               = $magZ

        ble_samples        = @($bleSample)
        background_mode    = $true
    }

    if (-not $NoDevice) {
        $payload["mac_address"] = $MacAddress
        $payload["device_name"] = $DeviceName
    }

    $json = $payload | ConvertTo-Json -Depth 5

    try {
        $response = Invoke-RestMethod `
            -Uri $IngestUrl `
            -Method Post `
            -ContentType "application/json" `
            -Headers @{
                "X-Security-Token"           = $SecurityToken
                "ngrok-skip-browser-warning" = "true"
                "Bypass-Tunnel-Reminder"     = "true"
            } `
            -Body $json

        $deviceLabel = if ($response.device) { "$($response.device.name) [$($response.device.serial_no)]" } else { "(none)" }
        Write-Host "[$(Get-Date -Format 'HH:mm:ss')] #$PacketCount user=$CurrentUserId pulse=$pulse spo2=$spo2 temp=$temperature batt=$battery -> device=$deviceLabel session=$($response.session_id)"
    }
    catch {
        Write-Host "[$(Get-Date -Format 'HH:mm:ss')] #$PacketCount FAILED: $($_.Exception.Message)"
        if ($_.ErrorDetails.Message) {
            Write-Host $_.ErrorDetails.Message
        }
    }

    Start-Sleep -Seconds $IntervalSeconds
}
