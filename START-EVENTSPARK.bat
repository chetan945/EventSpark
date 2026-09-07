@echo off
setlocal
cd /d "%~dp0"
echo ========================================
echo EventSpark local server
echo ========================================
if not exist node_modules (
  echo Installing dependencies for first run...
  call npm install
  if errorlevel 1 (
    echo.
    echo npm install failed. Please make sure Node.js and npm are installed.
    pause
    exit /b 1
  )
)
start "EventSpark Server" cmd /k "npm start"
timeout /t 3 /nobreak >nul
start "" "http://localhost:4000"
