@echo off
setlocal
cd /d "%~dp0"
if exist "serve-dist.mjs" cd ..
if exist "runtime\node.exe" (
    "runtime\node.exe" "scripts\serve-dist.mjs" --open
) else (
    node "scripts\serve-dist.mjs" --open
)
if errorlevel 1 pause
