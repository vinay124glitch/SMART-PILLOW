# Smart Pillow: Sleep and Brainwave Monitor 🌙🧠

> **⚠️ ACADEMIC & WELLNESS PROTOTYPE DISCLAIMER**
> This application is strictly an academic research and wellness prototype. It is **NOT a medical device** and must **NOT** be used to diagnose, treat, or clinically stage sleep disorders (e.g. sleep apnea, insomnia) or neurological conditions. Always consult a licensed healthcare professional for medical concerns.

---

## Overview

The **Smart Pillow: Sleep and Brainwave Monitor** is an AI-enabled local web application designed for smart textile pillows. It ingests multi-sensor telemetry from an ESP32 hardware unit (or its built-in realistic mock simulator), runs digital signal processing (DSP) and machine learning (Random Forest posture classification), and provides a real-time reactive dashboard, sleep session recording, EEG spectral analysis, and downloadable PDF/CSV reports.

### System Architecture
```
Pillow Sensors -> ESP32 -> WiFi WebSocket (ws://<IP>:81) -> FastAPI Backend -> React Dashboard -> Sleep Report (PDF/CSV)
```

- **Sensors:** 9× FSRs (3×3 grid), 2× DHT11 (contact + ambient temperature/humidity), MPU6050 (6-DoF accelerometer & gyroscope), 1-channel EEG ADC (250 Hz).
- **Backend:** Python 3.11+, FastAPI, Uvicorn, WebSockets, NumPy, SciPy, Scikit-learn, SQLAlchemy (SQLite), ReportLab.
- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Recharts, Lucide Icons, PWA-enabled.
- **Zero Cloud Dependencies:** Runs 100% locally on Windows.

---

## Quick Start on Windows

### 1. Prerequisites
- **Python 3.11+** installed and added to `PATH`.
- **Node.js 18+** installed (with `npm`).

### 2. Option A — One-Click Start (Recommended)
Double-click `start_all.bat` or run in PowerShell:
```powershell
.\start_all.bat
```
This automatically launches both backend and frontend servers in separate terminal windows.

### 3. Option B — Run Backend & Frontend Manually

#### Terminal 1 — Backend (FastAPI + WebSocket Hub):
```powershell
# From the root project directory:
python -m pip install -r backend\requirements.txt
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```
- Backend REST API: [http://localhost:8000/docs](http://localhost:8000/docs)
- WebSocket Server: `ws://localhost:8000/ws/live`
- Production Web App: [http://localhost:8000](http://localhost:8000)

#### Terminal 2 — Frontend (Vite Dev Server with Hot Reload):
```powershell
cd frontend
npm install --legacy-peer-deps
npm run dev
```
Open **[http://localhost:5173](http://localhost:5173)** in your browser.

---

## Hardware Connection vs. Mock Mode

### Dataset Replay and Posture Model

Place your local replay CSV at `backend/data/smart_pillow_500_complete_dataset.csv`. Open **Dashboard → Dataset replay** and press **Play**, or use the slider to jump to a reading. Replay advances one reading per second. It supports pressure columns `P1` through `P9` and temperature columns `Temperature1` and `Temperature2`. The original `Temperature` column maps to Temperature 1. Missing readings appear as unavailable in the sensor cards and as gaps in the charts. The CSV also requires `Time`, `AccX`, `AccY`, `AccZ`, `GyroX`, `GyroY`, `GyroZ`, `EEG`, and `Posture`.

The backend trains a Random Forest on 400 stratified readings using the pressure channels that have a reading in every row and evaluates it on the other 100. The dashboard shows the recorded and predicted postures (Back, Left, Right, or Front), marks held-out readings, and displays the accuracy for this dataset split. The replay model is used only in replay.

The **Dataset graphs** section includes pressure trends and means by posture, temperature, acceleration magnitude, accelerometer and gyroscope axes, recorded EEG, and posture distribution and timeline. Use the range slider below a time-series chart to inspect part of the recording. **Model evaluation** compares Random Forest and linear SVM using the pressure and temperature channels that have a reading in every row on a shared stratified 75/25 split. It shows accuracy, macro precision, recall and F1, confusion matrices, and the Random Forest's feature importance.

### Mock Mode (Default)
When you first open the app, **Mock Mode** is active by default. The system generates realistic simulated telemetry once per second:
- Realistic posture switches (`Back` -> `Left` -> `Right` -> `Back`) with breathing micro-oscillations (~0.25 Hz).
- Thermal equilibrium drifts on DHT11 contact & ambient sensors.
- MPU6050 stillness baseline with spontaneous movement bursts.
- 250 Hz synthesized EEG with relaxed Alpha rhythms (8–13 Hz), restorative Delta waves (0.5–4 Hz), and 50 Hz powerline hum.
- A prominent **"🔶 Mock data"** badge is displayed whenever mock data is streaming.

### Connecting Physical ESP32 Hardware
The ESP32 runs a WebSocket server at `ws://<ESP32_IP>:81` and broadcasts 1 packet per second matching:
```json
{
  "fsr": [9 ints, 0-4095],
  "temp1": 25.4, "temp2": 23.1, "hum1": 53.0, "hum2": 49.2,
  "accel": [0.04, -0.06, 9.81], "gyro": [0.001, -0.002, 0.001],
  "eeg": [2048, 2060, ...], // ~250 ints, 12-bit ADC (0-4095) at 250 Hz
  "ts": 128450
}
```

1. Navigate to **Settings** in the web dashboard.
2. Toggle **Mock mode** to **OFF**.
3. Enter your ESP32 IP address (e.g. `192.168.1.100` or `192.168.4.1`) and Port (`81`).
4. Click **Save settings**.
5. The backend will automatically connect to the ESP32 WebSocket server with auto-reconnect logic if disconnected.

### Testing Hardware Connection with the Test Packet Sender
To test ESP32 network connectivity without physical hardware, run the included simulator:
```powershell
python backend\test_packet_sender.py
```
This runs an emulated ESP32 WebSocket server on `ws://localhost:81`. In **Settings**, set ESP32 IP to `127.0.0.1` and Port to `81` with Mock mode turned OFF.

---

## Calibration Guide

### 1. FSR Pressure Tare Calibration (Zero Load)
Textile pressure sensors often have idle residual resistance:
1. Ensure the pillow is completely **unloaded**.
2. Open **Settings** -> **FSR pressure tare calibration**.
3. Click **"Tare now"**.
4. The backend records the baseline noise array and subtracts it from all subsequent measurements.

### 2. 30-Second AI Posture Calibration Wizard
The system uses an ensemble architecture:
- **Default:** Rule-based centroid & left/right balance classifier (works immediately with zero calibration).
- **Personalized:** Scikit-learn **Random Forest Classifier** trained on your specific body dimensions and pillow firmness.

**To calibrate:**
1. Go to **Settings** -> **Position classifier — 30-second calibration wizard**.
2. Lie in the **Back** position and click **Record 30s**. A real-time countdown records labeled samples.
3. Repeat for **Left lateral**, **Right lateral**, and **Empty bed**.
4. Click **"Train Random Forest model"**.
5. The system trains the model, displays validation accuracy, and outputs the **Confusion Matrix**. The model is saved to `backend/models/rf_posture_model.joblib`.

### 3. FSR 3×3 Grid Order Mapper
If physical sensor wiring doesn't match standard row-major layout (`0`=TL, `8`=BR):
1. In **Settings** -> **FSR grid sensor mapping**, simply click any two cells to swap their physical indices.
2. Click **Save settings**.

---

## Experimental Sleep Score Formula

The Sleep Score (0–100) measures sleep restfulness through multi-modal sensor fusion:
$$\text{Sleep Score} = 0.30 \cdot S_{\text{movement}} + 0.20 \cdot S_{\text{position}} + 0.20 \cdot S_{\text{pressure}} + 0.15 \cdot S_{\text{temp}} + 0.15 \cdot S_{\text{eeg}}$$

- **$S_{\text{movement}}$ (Stillness Index):** Penalizes micro-movements and restlessness detected by the MPU6050 accelerometer and gyroscope variance.
- **$S_{\text{position}}$ (Posture Stability):** Evaluates tossing and turning rate per hour (optimal: 2–5 changes/hr).
- **$S_{\text{pressure}}$ (Pressure Equilibrium):** Evaluates coefficient of variation ($CV = \sigma / \mu$) of head contact pressure.
- **$S_{\text{temp}}$ (Thermal Comfort Index):** Measures temperature consistency and contact-to-ambient thermal gradient.
- **$S_{\text{eeg}}$ (EEG Restfulness Index):** Ratio of restorative slow-wave Delta power (0.5–4 Hz) relative to high-frequency Beta arousal (13–30 Hz).

*(If EEG lead is off, weights automatically re-normalize across the four physical sensors).*

---

## File Structure

```
smart_pillow/
├── backend/
│   ├── app/
│   │   ├── config.py              # Configuration & hardware defaults
│   │   ├── database.py            # SQLite database engine
│   │   ├── models.py              # SQLAlchemy ORM models
│   │   ├── dsp.py                 # EEG filtering (0.5-40Hz BP, 50Hz notch, FFT)
│   │   ├── mock_generator.py      # Realistic mock data synthesis
│   │   ├── ai_classifier.py       # Rule-based & Random Forest posture classifier
│   │   ├── movement.py            # MPU6050 & FSR movement detection
│   │   ├── sleep_score.py         # Multi-modal sleep restfulness scoring engine
│   │   ├── session_manager.py     # Recording session state & DB logger
│   │   ├── esp32_client.py        # ESP32 WebSocket client & auto-reconnect hub
│   │   ├── pdf_generator.py       # ReportLab PDF report exporter
│   │   └── main.py                # FastAPI routes & WebSocket endpoint
│   ├── tests/
│   │   └── test_backend.py        # Unit test suite
│   ├── test_packet_sender.py      # ESP32 WebSocket hardware emulator
│   ├── sample_sleep_session.csv   # Sample export dataset
│   └── requirements.txt           # Python package requirements
├── frontend/
│   ├── src/
│   │   ├── components/            # UI cards, navigation, status bar, disclaimers
│   │   ├── context/               # WebSocket & dark/light theme providers
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx      # 3x3 heatmap, posture, DHT11, mini EEG
│   │   │   ├── Session.tsx        # Live session recorder & timeline
│   │   │   ├── EEG.tsx            # 4s scrolling waveform, FFT, band powers
│   │   │   ├── Reports.tsx        # Session summary, formula, PDF download
│   │   │   ├── History.tsx        # Session history, trends, CSV export
│   │   │   └── Settings.tsx       # IP config, mock toggle, tare, ML wizard
│   │   ├── App.tsx                # App routing & layout
│   │   ├── types.ts               # TypeScript interfaces
│   │   └── main.tsx               # Entry point
│   ├── package.json               # Frontend dependencies
│   └── vite.config.ts             # Vite configuration with PWA support
├── run_backend.bat                # Windows launcher for FastAPI backend
├── run_frontend.bat               # Windows launcher for Vite frontend
├── start_all.bat                  # Windows all-in-one launcher
└── README.md                      # Documentation
```

---

## Running Unit Tests

To verify DSP filtering, AI classification, movement detection, and sleep scoring algorithms:
```powershell
python -m backend.tests.test_backend
```
Expected output:
```
Mock generator test PASSED
DSP pipeline test PASSED
AI classifier test PASSED
Movement detector test PASSED
Sleep score engine test PASSED
ALL BACKEND TESTS PASSED SUCCESSFULLY!
```
