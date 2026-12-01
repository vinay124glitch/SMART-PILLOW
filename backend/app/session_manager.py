import time
import datetime
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session as DBSession

from .models import Session, SessionSample
from .database import SessionLocal
from .sleep_score import SleepScoreEngine


class SessionManager:
    """
    Manages active sleep recording sessions, real-time accumulation,
    and SQLite persistence.
    """
    def __init__(self):
        self.active_session_id: Optional[str] = None
        self.session_name: str = "Sleep Session"
        self.start_epoch: float = 0.0
        self.sample_count: int = 0
        self.position_changes: int = 0
        self.last_position: Optional[str] = None
        self.movement_seconds: int = 0
        self.movement_events: int = 0
        self.was_moving: bool = False

        # Posture durations in seconds
        self.pos_durations: Dict[str, int] = {
            "Left": 0, "Right": 0, "Back": 0, "Empty": 0
        }

        # Rolling accumulators for averages and stability metrics
        self.pressures: List[float] = []
        self.temp1_readings: List[float] = []
        self.temp2_readings: List[float] = []
        self.hum1_readings: List[float] = []
        self.hum2_readings: List[float] = []
        self.delta_powers: List[float] = []
        self.beta_powers: List[float] = []

        # Buffer for periodic batch database write
        self.sample_buffer: List[Dict[str, Any]] = []

    @property
    def is_active(self) -> bool:
        return self.active_session_id is not None

    def start_session(self, name: str = "Sleep Session") -> Dict[str, Any]:
        """Start a new sleep tracking session."""
        session_id = f"sess_{datetime.datetime.utcnow().strftime('%Y%m%d_%H%M%S')}"
        self.active_session_id = session_id
        self.session_name = name or "Sleep Session"
        self.start_epoch = time.time()
        self.sample_count = 0
        self.position_changes = 0
        self.last_position = None
        self.movement_seconds = 0
        self.movement_events = 0
        self.was_moving = False
        self.pos_durations = {"Left": 0, "Right": 0, "Back": 0, "Empty": 0}
        self.pressures.clear()
        self.temp1_readings.clear()
        self.temp2_readings.clear()
        self.hum1_readings.clear()
        self.hum2_readings.clear()
        self.delta_powers.clear()
        self.beta_powers.clear()
        self.sample_buffer.clear()

        # Create record in DB
        db: DBSession = SessionLocal()
        try:
            sess_record = Session(
                id=session_id,
                name=self.session_name,
                start_time=datetime.datetime.utcnow(),
                dominant_position="Empty",
                sleep_score=100.0
            )
            db.add(sess_record)
            db.commit()
        finally:
            db.close()

        return {
            "session_id": session_id,
            "name": self.session_name,
            "status": "started",
            "start_time": datetime.datetime.utcnow().isoformat()
        }

    def record_sample(self, packet_data: Dict[str, Any], position_info: Dict[str, Any], movement_info: Dict[str, Any], eeg_info: Dict[str, Any], current_score: float):
        """Record one sample during an active session."""
        if not self.is_active:
            return

        self.sample_count += 1
        pos = position_info.get("position", "Empty")
        is_moving = movement_info.get("movement_detected", False)
        t_ms = packet_data.get("ts", int(time.time() * 1000))
        rel_sec = int(time.time() - self.start_epoch)

        # Track posture time
        if pos in self.pos_durations:
            self.pos_durations[pos] += 1
        else:
            self.pos_durations[pos] = 1

        # Track posture changes (excluding empty bed transitions)
        if self.last_position is not None and pos != self.last_position and pos != "Empty":
            self.position_changes += 1
        self.last_position = pos

        # Track movements
        if is_moving:
            self.movement_seconds += 1
            if not self.was_moving:
                self.movement_events += 1
        self.was_moving = is_moving

        # Accumulate metrics
        total_p = sum(packet_data.get("fsr", []))
        self.pressures.append(total_p)
        self.temp1_readings.append(packet_data.get("temp1", 0.0))
        self.temp2_readings.append(packet_data.get("temp2", 0.0))
        self.hum1_readings.append(packet_data.get("hum1", 0.0))
        self.hum2_readings.append(packet_data.get("hum2", 0.0))

        bands = eeg_info.get("bands", {})
        self.delta_powers.append(bands.get("delta", 0.0))
        self.beta_powers.append(bands.get("beta", 0.0))

        # Add to buffer
        sample_entry = {
            "session_id": self.active_session_id,
            "timestamp_ms": t_ms,
            "relative_seconds": rel_sec,
            "position": pos,
            "total_pressure": total_p,
            "movement_detected": is_moving,
            "temp1": packet_data.get("temp1", 0.0),
            "temp2": packet_data.get("temp2", 0.0),
            "hum1": packet_data.get("hum1", 0.0),
            "hum2": packet_data.get("hum2", 0.0),
            "delta_power": bands.get("delta", 0.0),
            "theta_power": bands.get("theta", 0.0),
            "alpha_power": bands.get("alpha", 0.0),
            "beta_power": bands.get("beta", 0.0),
            "running_score": current_score
        }
        self.sample_buffer.append(sample_entry)

        # Flush to SQLite every 10 samples to ensure persistence
        if len(self.sample_buffer) >= 10:
            self._flush_samples()

    def _flush_samples(self):
        if not self.sample_buffer:
            return
        db: DBSession = SessionLocal()
        try:
            db_objs = [SessionSample(**s) for s in self.sample_buffer]
            db.bulk_save_objects(db_objs)
            db.commit()
            self.sample_buffer.clear()
        except Exception as e:
            print(f"[Session] Error flushing samples: {e}")
            db.rollback()
        finally:
            db.close()

    def stop_session(self) -> Optional[Dict[str, Any]]:
        """Stop current session, calculate complete sleep score, and finalize DB record."""
        if not self.is_active:
            return None

        # Flush any remaining samples
        self._flush_samples()

        sess_id = self.active_session_id
        duration_sec = int(time.time() - self.start_epoch)

        # Calculate final comprehensive score
        score_calc = SleepScoreEngine.calculate_session_score(
            duration_seconds=duration_sec,
            movement_count=self.movement_events,
            movement_seconds=self.movement_seconds,
            position_changes=self.position_changes,
            pressures=self.pressures,
            temps=self.temp1_readings,
            delta_powers=self.delta_powers,
            beta_powers=self.beta_powers
        )

        final_score = score_calc["final_score"]

        # Determine dominant posture
        non_empty = {k: v for k, v in self.pos_durations.items() if k != "Empty"}
        dominant_pos = max(non_empty, key=non_empty.get) if non_empty and max(non_empty.values()) > 0 else "Empty"

        # Compute averages
        avg_t1 = round(sum(self.temp1_readings) / max(1, len(self.temp1_readings)), 2)
        avg_t2 = round(sum(self.temp2_readings) / max(1, len(self.temp2_readings)), 2)
        avg_h1 = round(sum(self.hum1_readings) / max(1, len(self.hum1_readings)), 1)
        avg_h2 = round(sum(self.hum2_readings) / max(1, len(self.hum2_readings)), 1)

        p_stability = score_calc["components"]["pressure_stability"]["score"]
        t_stability = score_calc["components"]["temp_stability"]["score"]

        # Update Session record in SQLite
        db: DBSession = SessionLocal()
        try:
            sess_record = db.query(Session).filter(Session.id == sess_id).first()
            if sess_record:
                sess_record.end_time = datetime.datetime.utcnow()
                sess_record.duration_seconds = duration_sec
                sess_record.sleep_score = final_score
                sess_record.dominant_position = dominant_pos
                sess_record.movement_count = self.movement_events
                sess_record.position_changes = self.position_changes
                sess_record.left_seconds = self.pos_durations.get("Left", 0)
                sess_record.right_seconds = self.pos_durations.get("Right", 0)
                sess_record.back_seconds = self.pos_durations.get("Back", 0)
                sess_record.empty_seconds = self.pos_durations.get("Empty", 0)
                sess_record.pressure_stability = p_stability
                sess_record.temp_stability = t_stability
                sess_record.avg_temp1 = avg_t1
                sess_record.avg_temp2 = avg_t2
                sess_record.avg_hum1 = avg_h1
                sess_record.avg_hum2 = avg_h2
                db.commit()
        finally:
            db.close()

        result = {
            "session_id": sess_id,
            "duration_seconds": duration_sec,
            "sleep_score": final_score,
            "dominant_position": dominant_pos,
            "movement_count": self.movement_events,
            "position_changes": self.position_changes,
            "position_breakdown": self.pos_durations,
            "score_breakdown": score_calc
        }

        # Reset active session state
        self.active_session_id = None
        return result

    def get_live_stats(self) -> Dict[str, Any]:
        """Returns live session progress if recording."""
        if not self.is_active:
            return {"active": False}

        duration_sec = int(time.time() - self.start_epoch)
        return {
            "active": True,
            "session_id": self.active_session_id,
            "name": self.session_name,
            "duration_seconds": duration_sec,
            "movement_count": self.movement_events,
            "position_changes": self.position_changes,
            "position_durations": self.pos_durations,
            "sample_count": self.sample_count
        }
