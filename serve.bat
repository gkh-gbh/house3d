@echo off
setlocal
cd /d "%~dp0"

echo ============================================
echo  House3D - Production Build + Preview
echo ============================================
echo.

if not exist "node_modules\" (
    echo [0/2] node_modules not found. Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)

echo [1/2] Building production bundle...
call npm run build
if errorlevel 1 (
    echo.
    echo [ERROR] Build failed. Check the messages above.
    echo.
    pause
    exit /b 1
)

echo.
echo [2/2] Serving dist\ at http://localhost:8080
echo       Do NOT double-click dist\index.html - it will not work.
echo.
call npm run serve

echo.
echo Server stopped.
pause
