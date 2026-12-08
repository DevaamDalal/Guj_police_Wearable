@echo off
:: Police Data Hub - Server Auto-Start Script (Robus Fix)
:: This script checks if the server is already running, and if not, starts it.
:: It uses PM2 to manage the process for reliability.

echo ========================================================
echo POLICE DATA HUB SERVER AUTO-START
echo ========================================================

:: Check for Administrator Privileges
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [ERROR] This script must be run as Administrator.
    echo Please right-click and select "Run as Administrator".
    pause
    exit /b
)
echo [OK] Running with Administrator privileges.

:: Navigate to Server Directory (Robust detection)
set SCRIPT_DIR=%~dp0
cd /d "%SCRIPT_DIR%"
if %errorLevel% neq 0 (
    echo [FATAL ERROR] Could not navigate to: %SCRIPT_DIR%
    pause
    exit /b
)
echo [INFO] Working Directory: %cd%

:: Ensure PM2 is installed globally
call npm list -g pm2 >nul 2>&1
if %errorLevel% neq 0 (
    echo [INFO] Installing PM2 process manager...
    call npm install -g pm2
    if %errorLevel% neq 0 (
        echo [FATAL ERROR] Failed to install PM2. Check internet connection.
        pause
        exit /b
    )
)

:: Check if PM2 daemon is running (Force resurrect if needed)
call pm2 list >nul 2>&1
if %errorLevel% neq 0 (
    echo [INFO] Starting PM2 Daemon...
)

:: Check if process exists and start/restart
call pm2 describe "police-hub-server" >nul 2>&1
if %errorLevel% == 0 (
    echo [INFO] Server is already running. Restarting...
    call pm2 restart "police-hub-server"
) else (
    echo [INFO] Starting Server with PM2...
    call pm2 start "%cd%\tcp_server.js" --name "police-hub-server" --instances max
)

:: Ensure Parallel API Server is also running
call pm2 describe "police-public-api" >nul 2>&1
if %errorLevel% == 0 (
    echo [INFO] Public API Server is already running. Restarting...
    call pm2 restart "police-public-api"
) else (
    echo [INFO] Starting Public API Server with PM2...
    call pm2 start "%cd%\public_api_server.js" --name "police-public-api"
)

:: Configure PM2 to start on boot
echo.
echo [SETUP] Configuring PM2 to start on Windows Boot...
:: Install pm2-windows-startup if not present (Required for Windows)
call npm list -g pm2-windows-startup >nul 2>&1
if %errorLevel% neq 0 (
    echo [INFO] Installing Windows Startup Support package...
    call npm install -g pm2-windows-startup
    call pm2-startup install
) else (
    echo [INFO] Windows Startup Support already installed.
)

:: Ensure startup registry key is set
call pm2 save --force

:: Open Firewall Port 8080 & 8082
echo.
echo [SETUP] Checking Firewall Ports 8080 & 8082...
netsh advfirewall firewall show rule name="PoliceDataHub" >nul 2>&1
if %errorLevel% neq 0 (
    netsh advfirewall firewall add rule name="PoliceDataHub" dir=in action=allow protocol=TCP localport=8080,8082
    echo [SUCCESS] Firewall rule added for Ports 8080 & 8082.
) else (
    echo [INFO] Firewall rule for Ports 8080 & 8082 already exists.
)

echo.
echo ========================================================
echo SERVER DEPLOYMENT COMPLETE!
echo The server will now restart automatically if the machine reboots.
echo ========================================================
echo.
pause
