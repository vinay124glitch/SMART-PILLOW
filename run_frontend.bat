@echo off
title Smart Pillow - Frontend (Vite Dev Server)
echo ==========================================
echo  Smart Pillow Frontend (React + Vite)
echo ==========================================
echo.

cd /d %~dp0\frontend

REM Check Node
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js not found. Install Node 18+ from https://nodejs.org
    pause
    exit /b 1
)

REM Install npm packages if node_modules missing
if not exist "node_modules" (
    echo Installing npm dependencies...
    npm install --legacy-peer-deps
)

echo.
echo Starting Smart Pillow frontend at http://localhost:5173
echo.
echo Press Ctrl+C to stop.
echo.

npm run dev

pause
