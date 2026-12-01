import asyncio
import json
import time
from typing import Dict, Any, List, Set, Optional
import websockets
from fastapi import WebSocket

from .config import (
    DEFAULT_ESP32_IP,
    DEFAULT_ESP32_PORT,
    DEFAULT_MOCK_MODE,
    DEFAULT_GRID_ORDER,
    DEFAULT_MOVEMENT_THRESHOLD,
    DEFAULT_EMPTY_THRESHOLD,
    MOCK_ONLY,
)
from .dsp import EEGDSPPipeline
from .mock_generator import MockDataGenerator
from .ai_classifier import PositionClassifier
from .movement import MovementDetector
from .sleep_score import SleepScoreEngine
from .session_manager import SessionManager


class ESP32Manager:
    def __init__(self):
        # Settings state
        self.esp32_ip: str = DEFAULT_ESP32_IP
        self.esp32_port: int = DEFAULT_ESP32_PORT
        self.mock_mode: bool = MOCK_ONLY or DEFAULT_MOCK_MODE
        self.tare_baseline: List[int] = [0] * 9
        self.grid_order: List[int] = list(DEFAULT_GRID_ORDER)
        self.movement_threshold: float = DEFAULT_MOVEMENT_THRESHOLD
        self.empty_threshold: float = DEFAULT_EMPTY_THRESHOLD

        # Connection status: "mock", "connected", "connecting", "reconnecting", "disconnected"
        self.status: str = "mock" if self.mock_mode else "connecting"
        self.status_detail: str = "Running built-in mock simulation" if self.mock_mode else "Initializing..."
        self.last_packet_time: float = 0.0

        # Processing sub-modules
        self.dsp = EEGDSPPipeline()
        self.mock_gen = MockDataGenerator()
        self.classifier = PositionClassifier()
        self.movement_det = MovementDetector(threshold=self.movement_threshold)
        self.sleep_engine = SleepScoreEngine()
        self.session_mgr = SessionManager()

        # Calibration state for 30s wizard
        self.is_calibrating: bool = False
        self.calibration_label: Optional[str] = None
        self.calibration_seconds_left: int = 0
        self.calibration_samples: List[tuple[str, List[int]]] = []

        # Connected browser clients
        self.connected_clients: Set[WebSocket] = set()

        # Background worker task reference
        self.worker_task: Optional[asyncio.Task] = None
        self.running: bool = True

        # Last processed packet cache for instant delivery to newly connected clients
        self.latest_payload: Optional[Dict[str, Any]] = None

    def start_worker(self):
        """Starts background packet loop."""
        if self.worker_task is None or self.worker_task.done():
            self.running = True
            self.worker_task = asyncio.create_task(self._main_loop())

    async def stop_worker(self):
        self.running = False
        if self.worker_task:
            self.worker_task.cancel()
            try:
                await self.worker_task
            except asyncio.CancelledError:
                pass

    async def register_client(self, websocket: WebSocket):
        await websocket.accept()
        self.connected_clients.add(websocket)
        # Send immediate cached packet if available
        if self.latest_payload:
            try:
                await websocket.send_json(self.latest_payload)
            except Exception:
                pass

    def unregister_client(self, websocket: WebSocket):
        self.connected_clients.discard(websocket)

    async def broadcast(self, data: Dict[str, Any]):
        """Broadcast payload to all connected frontend clients."""
        self.latest_payload = data
        if not self.connected_clients:
            return

        dead_clients = set()
        for client in self.connected_clients:
            try:
                await client.send_json(data)
            except Exception:
                dead_clients.add(client)

        for dead in dead_clients:
            self.connected_clients.discard(dead)

    def set_mock_mode(self, enabled: bool):
        """Toggle between hardware connection and mock simulation."""
        self.mock_mode = MOCK_ONLY or enabled
        if self.mock_mode:
            self.status = "mock"
            self.status_detail = "Simulating realistic pillow sensors & EEG"
        else:
            self.status = "connecting"
            self.status_detail = f"Connecting to ws://{self.esp32_ip}:{self.esp32_port}..."

    def set_hardware_config(self, ip: str, port: int):
        if MOCK_ONLY:
            return
        self.esp32_ip = ip
        self.esp32_port = port
        if not self.mock_mode:
            self.status = "connecting"
            self.status_detail = f"Reconnecting to ws://{self.esp32_ip}:{self.esp32_port}..."

    def tare_baseline_fsr(self, current_fsr: List[int]):
        """Record current unloaded baseline to subtract from future measurements."""
        if len(current_fsr) == 9:
            self.tare_baseline = [int(v) for v in current_fsr]

    def reset_tare(self):
        self.tare_baseline = [0] * 9

    def start_calibration_phase(self, label: str, duration_sec: int = 30):
        """Starts 30-second recording for specified posture."""
        self.is_calibrating = True
        self.calibration_label = label
        self.calibration_seconds_left = duration_sec

    def stop_calibration_phase(self):
        self.is_calibrating = False
        self.calibration_label = None
        self.calibration_seconds_left = 0

    def process_raw_packet(self, raw_pkt: Dict[str, Any]) -> Dict[str, Any]:
        """
        Process single hardware or mock packet through DSP, AI, and Sleep scoring.
        """
        self.last_packet_time = time.time()
        fsr_raw = raw_pkt.get("fsr", [0] * 9)
        if len(fsr_raw) < 9:
            fsr_raw = (fsr_raw + [0] * 9)[:9]

        # 1. Apply Tare subtraction
        fsr_tared = [
            max(0, raw - tare)
            for raw, tare in zip(fsr_raw, self.tare_baseline)
        ]

        # 2. Apply Grid re-mapping
        # Map indices according to configured order
        fsr_mapped = [0] * 9
        for target_idx, source_idx in enumerate(self.grid_order):
            if source_idx < len(fsr_tared):
                fsr_mapped[target_idx] = fsr_tared[source_idx]
            else:
                fsr_mapped[target_idx] = fsr_tared[target_idx]

        total_pressure = sum(fsr_mapped)

        # 3. Posture AI Classification
        pos_info = self.classifier.classify(fsr_mapped, self.empty_threshold)

        # 4. Movement Detection
        accel = raw_pkt.get("accel", [0.0, 0.0, 9.81])
        gyro = raw_pkt.get("gyro", [0.0, 0.0, 0.0])
        self.movement_det.set_threshold(self.movement_threshold)
        move_info = self.movement_det.process(accel, gyro, fsr_mapped)

        # 5. EEG DSP Pipeline
        eeg_raw = raw_pkt.get("eeg", [])
        ts = raw_pkt.get("ts", int(time.time() * 1000))
        eeg_info = self.dsp.process_packet(eeg_raw, ts)

        # 6. Sleep Score update
        temp1 = raw_pkt.get("temp1", 24.0)
        temp2 = raw_pkt.get("temp2", 23.0)
        hum1 = raw_pkt.get("hum1", 50.0)
        hum2 = raw_pkt.get("hum2", 50.0)

        delta_p = eeg_info["bands"]["delta"]
        beta_p = eeg_info["bands"]["beta"]
        running_score = self.sleep_engine.update_running(
            movement=move_info["movement_detected"],
            position=pos_info["position"],
            total_pressure=total_pressure,
            temp1=temp1,
            delta_pwr=delta_p,
            beta_pwr=beta_p
        )

        # 7. Calibration recording accumulator
        if self.is_calibrating and self.calibration_label:
            self.calibration_samples.append((self.calibration_label, list(fsr_mapped)))
            self.calibration_seconds_left = max(0, self.calibration_seconds_left - 1)
            if self.calibration_seconds_left <= 0:
                self.is_calibrating = False

        # 8. Record active sleep session
        if self.session_mgr.is_active:
            self.session_mgr.record_sample(
                packet_data=raw_pkt,
                position_info=pos_info,
                movement_info=move_info,
                eeg_info=eeg_info,
                current_score=running_score
            )

        # Formulate comprehensive response payload
        processed_payload = {
            "type": "pillow_update",
            "timestamp": ts,
            "system": {
                "status": self.status,
                "status_detail": self.status_detail,
                "mock_mode": self.mock_mode,
                "esp32_ip": self.esp32_ip,
                "esp32_port": self.esp32_port,
                "tare_active": any(t > 0 for t in self.tare_baseline),
                "grid_order": self.grid_order
            },
            "sensors": {
                "fsr_raw": fsr_raw,
                "fsr_grid": fsr_mapped,
                "total_pressure": total_pressure,
                "temp1": temp1,
                "temp2": temp2,
                "hum1": hum1,
                "hum2": hum2,
                "accel": accel,
                "gyro": gyro
            },
            "posture": pos_info,
            "movement": move_info,
            "eeg": {
                "fs": eeg_info["fs"],
                "diagnostics": eeg_info["diagnostics"],
                "waveform_uv": eeg_info["display_waveform_uv"],
                "bands": eeg_info["bands"],
                "spectrum": eeg_info["spectrum"]
            },
            "sleep_score": {
                "running_score": running_score
            },
            "session": self.session_mgr.get_live_stats(),
            "calibration": {
                "active": self.is_calibrating,
                "label": self.calibration_label,
                "seconds_left": self.calibration_seconds_left,
                "sample_count": len(self.calibration_samples)
            }
        }
        return processed_payload

    async def _main_loop(self):
        """Continuously manages mock data generation or physical ESP32 connection."""
        while self.running:
            if self.mock_mode:
                self.status = "mock"
                self.status_detail = "Mock simulation active (1 Hz)"
                try:
                    mock_pkt = self.mock_gen.get_next_packet()
                    payload = self.process_raw_packet(mock_pkt)
                    await self.broadcast(payload)
                except Exception as e:
                    print(f"[Worker] Error generating mock packet: {e}")
                await asyncio.sleep(1.0)
            else:
                # Real ESP32 WebSocket client mode
                ws_uri = f"ws://{self.esp32_ip}:{self.esp32_port}"
                self.status = "connecting"
                self.status_detail = f"Connecting to {ws_uri}..."
                await self.broadcast({
                    "type": "status_update",
                    "status": self.status,
                    "status_detail": self.status_detail,
                    "mock_mode": False
                })

                try:
                    async with websockets.connect(ws_uri, open_timeout=3.0, ping_interval=5.0) as ws:
                        self.status = "connected"
                        self.status_detail = f"Connected to ESP32 at {self.esp32_ip}:{self.esp32_port}"
                        print(f"[ESP32] {self.status_detail}")

                        while self.running and not self.mock_mode:
                            try:
                                msg = await asyncio.wait_for(ws.recv(), timeout=4.0)
                                raw_pkt = json.loads(msg)
                                payload = self.process_raw_packet(raw_pkt)
                                await self.broadcast(payload)
                            except asyncio.TimeoutError:
                                # Keepalive or dropped packet
                                pass
                except Exception as e:
                    self.status = "reconnecting"
                    self.status_detail = f"Connection failed ({e}). Retrying in 2s..."
                    print(f"[ESP32] {self.status_detail}")
                    await self.broadcast({
                        "type": "status_update",
                        "status": self.status,
                        "status_detail": self.status_detail,
                        "mock_mode": False
                    })
                    await asyncio.sleep(2.0)


# Global singleton instance
esp32_manager = ESP32Manager()
