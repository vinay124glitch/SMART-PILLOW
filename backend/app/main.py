import csv
import io
import json
from contextlib import asynccontextmanager
from typing import Dict, Any, List, Optional
from pydantic import BaseModel

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from sqlalchemy.orm import Session as DBSession

from .config import (
    DEFAULT_ESP32_IP,
    DEFAULT_ESP32_PORT,
    DEFAULT_GRID_ORDER,
    DEFAULT_MOVEMENT_THRESHOLD,
    DEFAULT_EMPTY_THRESHOLD,
)
from .database import get_db, init_db
from .dataset_replay import get_dataset_replay, get_posture_classification
from .models import Session, SessionSample
from .esp32_client import esp32_manager
from .sleep_score import FORMULA_SPEC
from .pdf_generator import generate_session_pdf


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize SQLite database schema
    init_db()
    # Start ESP32 / Mock worker loop
    esp32_manager.start_worker()
    print("[Server] Smart Pillow backend initialized successfully.")
    yield
    # Shutdown worker loop
    await esp32_manager.stop_worker()
    print("[Server] Smart Pillow backend stopped.")


app = FastAPI(
    title="Smart Pillow: Sleep and Brainwave Monitor Backend",
    description="Academic and wellness prototype for AI-enabled textile pillow monitoring. NOT a medical device.",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for local React/Vite development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Pydantic Request Models
class SettingsUpdate(BaseModel):
    esp32_ip: Optional[str] = None
    esp32_port: Optional[int] = None
    mock_mode: Optional[bool] = None
    movement_threshold: Optional[float] = None
    empty_threshold: Optional[float] = None
    grid_order: Optional[List[int]] = None


class TareRequest(BaseModel):
    tare: bool = True  # True to tare current readings, False to reset


class StartCalibrationRequest(BaseModel):
    label: str  # Left, Right, Back, Empty
    duration_seconds: int = 30


class StartSessionRequest(BaseModel):
    name: Optional[str] = "Sleep Session"


# --- WEBSOCKET ROUTE ---
@app.websocket("/ws/live")
async def websocket_live_endpoint(websocket: WebSocket):
    await esp32_manager.register_client(websocket)
    try:
        while True:
            # Listen for client-side control commands over websocket
            msg_text = await websocket.receive_text()
            try:
                cmd = json.loads(msg_text)
                action = cmd.get("action")
                if action == "tare":
                    current_raw = esp32_manager.latest_payload["sensors"]["fsr_raw"] if esp32_manager.latest_payload else [0]*9
                    esp32_manager.tare_baseline_fsr(current_raw)
                elif action == "reset_tare":
                    esp32_manager.reset_tare()
                elif action == "toggle_mock":
                    esp32_manager.set_mock_mode(not esp32_manager.mock_mode)
            except Exception:
                pass
    except WebSocketDisconnect:
        esp32_manager.unregister_client(websocket)
    except Exception:
        esp32_manager.unregister_client(websocket)


# --- SYSTEM & SETTINGS ROUTES ---
@app.get("/api/dataset/posture-classification")
def posture_classification():
    try:
        return get_posture_classification()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="The synthetic posture dataset is unavailable.") from exc


@app.get("/api/dataset/replay")
def dataset_replay():
    try:
        return get_dataset_replay()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="No local replay dataset is configured.") from exc


@app.get("/api/status")
def get_system_status():
    return {
        "status": esp32_manager.status,
        "status_detail": esp32_manager.status_detail,
        "mock_mode": esp32_manager.mock_mode,
        "esp32_ip": esp32_manager.esp32_ip,
        "esp32_port": esp32_manager.esp32_port,
        "tare_baseline": esp32_manager.tare_baseline,
        "grid_order": esp32_manager.grid_order,
        "movement_threshold": esp32_manager.movement_threshold,
        "empty_threshold": esp32_manager.empty_threshold,
        "ai_model_trained": esp32_manager.classifier.is_rf_trained,
        "ai_metadata": esp32_manager.classifier.model_metadata
    }


@app.post("/api/settings")
def update_settings(settings: SettingsUpdate):
    if settings.mock_mode is not None:
        esp32_manager.set_mock_mode(settings.mock_mode)

    if settings.esp32_ip is not None or settings.esp32_port is not None:
        ip = settings.esp32_ip if settings.esp32_ip is not None else esp32_manager.esp32_ip
        port = settings.esp32_port if settings.esp32_port is not None else esp32_manager.esp32_port
        esp32_manager.set_hardware_config(ip, port)

    if settings.movement_threshold is not None:
        esp32_manager.movement_threshold = settings.movement_threshold
        esp32_manager.movement_det.set_threshold(settings.movement_threshold)

    if settings.empty_threshold is not None:
        esp32_manager.empty_threshold = settings.empty_threshold

    if settings.grid_order is not None and len(settings.grid_order) == 9:
        esp32_manager.grid_order = list(settings.grid_order)

    return {"success": True, "message": "Settings updated"}


@app.post("/api/tare")
def handle_tare(req: TareRequest):
    if req.tare:
        if esp32_manager.latest_payload:
            raw = esp32_manager.latest_payload["sensors"]["fsr_raw"]
            esp32_manager.tare_baseline_fsr(raw)
        else:
            esp32_manager.tare_baseline_fsr([0] * 9)
        return {"success": True, "tare_baseline": esp32_manager.tare_baseline}
    else:
        esp32_manager.reset_tare()
        return {"success": True, "tare_baseline": esp32_manager.tare_baseline}


# --- CALIBRATION & AI ROUTES ---
@app.post("/api/calibration/start")
def start_calibration(req: StartCalibrationRequest):
    if req.label not in ["Left", "Right", "Back", "Empty"]:
        raise HTTPException(status_code=400, detail="Invalid posture label. Must be Left, Right, Back, or Empty.")
    esp32_manager.start_calibration_phase(req.label, req.duration_seconds)
    return {
        "success": True,
        "label": req.label,
        "duration_seconds": req.duration_seconds,
        "message": f"Recording {req.label} posture samples for {req.duration_seconds}s..."
    }


@app.post("/api/calibration/stop")
def stop_calibration():
    esp32_manager.stop_calibration_phase()
    return {"success": True, "message": "Calibration phase stopped."}


@app.get("/api/calibration/status")
def get_calibration_status():
    counts = {"Left": 0, "Right": 0, "Back": 0, "Empty": 0}
    for label, _ in esp32_manager.calibration_samples:
        if label in counts:
            counts[label] += 1

    return {
        "is_calibrating": esp32_manager.is_calibrating,
        "current_label": esp32_manager.calibration_label,
        "seconds_left": esp32_manager.calibration_seconds_left,
        "collected_counts": counts,
        "total_samples": len(esp32_manager.calibration_samples),
        "is_model_trained": esp32_manager.classifier.is_rf_trained,
        "model_metadata": esp32_manager.classifier.model_metadata
    }


@app.post("/api/calibration/train")
def train_model():
    res = esp32_manager.classifier.train_from_dataset(esp32_manager.calibration_samples)
    return res


@app.post("/api/calibration/reset")
def reset_calibration():
    esp32_manager.calibration_samples.clear()
    esp32_manager.stop_calibration_phase()
    esp32_manager.classifier.rf_model = None
    esp32_manager.classifier.is_rf_trained = False
    esp32_manager.classifier.model_metadata = {}
    return {"success": True, "message": "Calibration dataset and model reset to rule-based fallback."}


# --- SESSION MANAGEMENT ROUTES ---
@app.post("/api/sessions/start")
def start_session(req: StartSessionRequest):
    if esp32_manager.session_mgr.is_active:
        raise HTTPException(status_code=400, detail="A session is already active.")
    info = esp32_manager.session_mgr.start_session(req.name or "Sleep Session")
    return info


@app.post("/api/sessions/stop")
def stop_session():
    if not esp32_manager.session_mgr.is_active:
        raise HTTPException(status_code=400, detail="No active session to stop.")
    summary = esp32_manager.session_mgr.stop_session()
    return summary


@app.get("/api/sessions/current")
def get_current_session():
    return esp32_manager.session_mgr.get_live_stats()


@app.get("/api/sessions")
def list_sessions(db: DBSession = Depends(get_db)):
    sessions = db.query(Session).order_by(Session.start_time.desc()).all()
    out = []
    for s in sessions:
        out.append({
            "id": s.id,
            "name": s.name,
            "start_time": s.start_time.isoformat() if s.start_time else None,
            "end_time": s.end_time.isoformat() if s.end_time else None,
            "duration_seconds": s.duration_seconds,
            "sleep_score": s.sleep_score,
            "dominant_position": s.dominant_position,
            "movement_count": s.movement_count,
            "position_changes": s.position_changes,
            "pressure_stability": s.pressure_stability,
            "temp_stability": s.temp_stability,
            "avg_temp1": s.avg_temp1,
            "avg_temp2": s.avg_temp2,
            "avg_hum1": s.avg_hum1,
            "avg_hum2": s.avg_hum2,
        })
    return out


@app.get("/api/sessions/{session_id}")
def get_session_detail(session_id: str, db: DBSession = Depends(get_db)):
    sess = db.query(Session).filter(Session.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found.")

    samples = db.query(SessionSample).filter(SessionSample.session_id == session_id).order_by(SessionSample.relative_seconds.asc()).all()

    sample_list = []
    for s in samples:
        sample_list.append({
            "relative_seconds": s.relative_seconds,
            "position": s.position,
            "total_pressure": s.total_pressure,
            "movement_detected": s.movement_detected,
            "temp1": s.temp1,
            "temp2": s.temp2,
            "hum1": s.hum1,
            "hum2": s.hum2,
            "delta_power": s.delta_power,
            "theta_power": s.theta_power,
            "alpha_power": s.alpha_power,
            "beta_power": s.beta_power,
            "running_score": s.running_score
        })

    return {
        "session": {
            "id": sess.id,
            "name": sess.name,
            "start_time": sess.start_time.isoformat() if sess.start_time else None,
            "end_time": sess.end_time.isoformat() if sess.end_time else None,
            "duration_seconds": sess.duration_seconds,
            "sleep_score": sess.sleep_score,
            "dominant_position": sess.dominant_position,
            "movement_count": sess.movement_count,
            "position_changes": sess.position_changes,
            "left_seconds": sess.left_seconds,
            "right_seconds": sess.right_seconds,
            "back_seconds": sess.back_seconds,
            "empty_seconds": sess.empty_seconds,
            "pressure_stability": sess.pressure_stability,
            "temp_stability": sess.temp_stability,
            "avg_temp1": sess.avg_temp1,
            "avg_temp2": sess.avg_temp2,
            "avg_hum1": sess.avg_hum1,
            "avg_hum2": sess.avg_hum2,
        },
        "samples": sample_list
    }


@app.delete("/api/sessions/{session_id}")
def delete_session(session_id: str, db: DBSession = Depends(get_db)):
    sess = db.query(Session).filter(Session.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found.")
    db.delete(sess)
    db.commit()
    return {"success": True, "message": f"Session {session_id} deleted"}


@app.get("/api/sessions/{session_id}/pdf")
def export_session_pdf(session_id: str, db: DBSession = Depends(get_db)):
    sess = db.query(Session).filter(Session.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found.")

    sess_dict = {
        "id": sess.id,
        "name": sess.name,
        "duration_seconds": sess.duration_seconds,
        "sleep_score": sess.sleep_score,
        "dominant_position": sess.dominant_position,
        "movement_count": sess.movement_count,
        "position_changes": sess.position_changes,
        "left_seconds": sess.left_seconds,
        "right_seconds": sess.right_seconds,
        "back_seconds": sess.back_seconds,
        "empty_seconds": sess.empty_seconds,
        "pressure_stability": sess.pressure_stability,
        "temp_stability": sess.temp_stability,
        "avg_temp1": sess.avg_temp1,
        "avg_temp2": sess.avg_temp2,
        "avg_hum1": sess.avg_hum1,
        "avg_hum2": sess.avg_hum2,
    }

    pdf_stream = generate_session_pdf(sess_dict)
    return StreamingResponse(
        pdf_stream,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=SmartPillow_Session_{session_id}.pdf"}
    )


@app.get("/api/sessions/{session_id}/csv")
def export_session_csv(session_id: str, db: DBSession = Depends(get_db)):
    sess = db.query(Session).filter(Session.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found.")

    samples = db.query(SessionSample).filter(SessionSample.session_id == session_id).order_by(SessionSample.relative_seconds.asc()).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "relative_seconds", "timestamp_ms", "position", "total_pressure",
        "movement_detected", "temp1_c", "temp2_c", "hum1_pct", "hum2_pct",
        "delta_power", "theta_power", "alpha_power", "beta_power", "running_score"
    ])

    for s in samples:
        writer.writerow([
            s.relative_seconds, s.timestamp_ms, s.position, round(s.total_pressure, 1),
            1 if s.movement_detected else 0, s.temp1, s.temp2, s.hum1, s.hum2,
            round(s.delta_power, 4), round(s.theta_power, 4), round(s.alpha_power, 4), round(s.beta_power, 4),
            round(s.running_score, 1)
        ])

    output.seek(0)
    return StreamingResponse(
        io.BytesIO(output.getvalue().encode("utf-8")),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=SmartPillow_{session_id}.csv"}
    )


@app.get("/api/sleep-score/formula")
def get_formula_specification():
    return FORMULA_SPEC


# Mount built frontend if available for single-server local deployment
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

DIST_DIR = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if DIST_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(DIST_DIR / "assets")), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        file_path = DIST_DIR / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(file_path)
        return FileResponse(DIST_DIR / "index.html")

