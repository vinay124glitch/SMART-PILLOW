import datetime
from sqlalchemy import (
    Column,
    Integer,
    Float,
    String,
    DateTime,
    Boolean,
    Text,
    ForeignKey,
)
from sqlalchemy.orm import relationship
from .database import Base


class AppSettings(Base):
    __tablename__ = "app_settings"

    key = Column(String(64), primary_key=True)
    value = Column(Text, nullable=False)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class Session(Base):
    __tablename__ = "sessions"

    id = Column(String(64), primary_key=True)  # e.g. "sess_20261121_161500"
    name = Column(String(128), default="Sleep Session")
    start_time = Column(DateTime, default=datetime.datetime.utcnow)
    end_time = Column(DateTime, nullable=True)
    duration_seconds = Column(Integer, default=0)
    sleep_score = Column(Float, default=0.0)
    dominant_position = Column(String(32), default="Empty")
    movement_count = Column(Integer, default=0)
    position_changes = Column(Integer, default=0)

    # Time in positions (seconds)
    left_seconds = Column(Integer, default=0)
    right_seconds = Column(Integer, default=0)
    back_seconds = Column(Integer, default=0)
    empty_seconds = Column(Integer, default=0)

    # Stability indices (0-100)
    pressure_stability = Column(Float, default=100.0)
    temp_stability = Column(Float, default=100.0)

    # Environmental averages
    avg_temp1 = Column(Float, default=0.0)
    avg_temp2 = Column(Float, default=0.0)
    avg_hum1 = Column(Float, default=0.0)
    avg_hum2 = Column(Float, default=0.0)

    # EEG average metrics
    avg_alpha_power = Column(Float, default=0.0)
    avg_delta_power = Column(Float, default=0.0)
    avg_theta_power = Column(Float, default=0.0)
    avg_beta_power = Column(Float, default=0.0)
    alpha_delta_ratio = Column(Float, default=1.0)

    notes = Column(Text, default="")

    samples = relationship("SessionSample", back_populates="session", cascade="all, delete-orphan")


class SessionSample(Base):
    __tablename__ = "session_samples"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String(64), ForeignKey("sessions.id"), index=True)
    timestamp_ms = Column(Integer, nullable=False)
    relative_seconds = Column(Integer, default=0)
    position = Column(String(32), default="Empty")
    total_pressure = Column(Float, default=0.0)
    movement_detected = Column(Boolean, default=False)
    temp1 = Column(Float, default=0.0)
    temp2 = Column(Float, default=0.0)
    hum1 = Column(Float, default=0.0)
    hum2 = Column(Float, default=0.0)
    delta_power = Column(Float, default=0.0)
    theta_power = Column(Float, default=0.0)
    alpha_power = Column(Float, default=0.0)
    beta_power = Column(Float, default=0.0)
    running_score = Column(Float, default=100.0)

    session = relationship("Session", back_populates="samples")


class CalibrationSample(Base):
    __tablename__ = "calibration_samples"

    id = Column(Integer, primary_key=True, autoincrement=True)
    label = Column(String(32), nullable=False)  # Left, Right, Back, Empty
    fsr_json = Column(Text, nullable=False)     # JSON array of 9 ints
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
