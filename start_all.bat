@echo off
title Smart Pillow - Full Stack
echo ==========================================
echo  Smart Pillow: Sleep and Brainwave Monitor
echo  Starting full stack (backend + frontend)
echo ==========================================
echo.

cd /d %~dp0

start "Smart Pillow Backend" cmd /k "python -m pip install -r backend\requirements.txt --quiet && python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload"

timeout /t 4 /nobreak >nul

start "Smart Pillow Frontend" cmd /k "cd frontend && npm install --legacy-peer-deps --if-present && npm run dev"

echo.
echo Both servers are starting in separate windows:
echo   Backend:  http://localhost:8000  (API + WebSocket)
echo   Frontend: http://localhost:5173  (React App)
echo.
echo Open http://localhost:5173 in your browser.
echo.
pause
