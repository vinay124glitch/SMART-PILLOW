import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

MODEL_DIR = BASE_DIR / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)
MODEL_PATH = MODEL_DIR / "rf_posture_model.joblib"

DATABASE_URL = f"sqlite:///{DATA_DIR / 'smart_pillow.db'}"

# Hardware defaults
DEFAULT_ESP32_IP = "10.144.203.62"
DEFAULT_ESP32_PORT = 81
DEFAULT_MOCK_MODE = True
MOCK_ONLY = os.getenv("SMART_PILLOW_MOCK_ONLY") == "1"

# FSR 3x3 Default grid mapping (row-major: 0=top-left, 8=bottom-right)
# [0, 1, 2]
# [3, 4, 5]
# [6, 7, 8]
DEFAULT_GRID_ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 8]

# Movement sensitivity threshold
DEFAULT_MOVEMENT_THRESHOLD = 1.2

# FSR empty threshold (sum of raw values)
DEFAULT_EMPTY_THRESHOLD = 400.0

# Vref for ADC conversion (millivolts)
ADC_VREF_MV = 3300.0
ADC_MAX_VALUE = 4095.0
DEFAULT_SAMPLING_RATE = 250.0  # Hz
