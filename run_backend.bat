@echo off
title Smart Pillow - Backend Server
echo ==========================================
echo  Smart Pillow Backend (FastAPI + Uvicorn)
echo ==========================================
echo.

cd /d %~dp0

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found. Install Python 3.11+ and add to PATH.
    pause
    exit /b 1
)

REM Install backend dependencies if not done
echo Installing Python dependencies...
python -m pip install -r backend\requirements.txt --quiet

echo.
echo Starting Smart Pillow backend at http://localhost:8000
echo WebSocket available at ws://localhost:8000/ws/live
echo API docs at http://localhost:8000/docs
echo.
echo Press Ctrl+C to stop.
echo.

python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload

pause
