@echo off
setlocal
cd /d "%~dp0"

echo ============================================
echo  House3D - Development Server
echo ============================================
echo.

if not exist "node_modules\" (
    echo [1/2] node_modules not found. Installing dependencies...
    echo       First run may take a few minutes.
    call npm install
    if errorlevel 1 (
        echo.
        echo [ERROR] npm install failed.
        echo Try manually:
        echo     npm i three mitt
        echo     npm i -D vite typescript @types/three
        echo.
        pause
        exit /b 1
    )
) else (
    echo [1/2] node_modules found. Skip install.
)

echo.
echo [2/2] Starting dev server...
echo       URL: http://localhost:5173
echo       Close this window to stop the server.
echo.

call npm run dev

echo.
echo Dev server stopped.
pause
