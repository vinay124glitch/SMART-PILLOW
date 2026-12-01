import math
from typing import List, Dict, Any
from collections import deque
from .config import DEFAULT_MOVEMENT_THRESHOLD


class MovementDetector:
    def __init__(self, history_size: int = 5, threshold: float = DEFAULT_MOVEMENT_THRESHOLD):
        self.threshold = threshold
        self.history_size = history_size
        self.prev_fsr: List[int] | None = None
        self.accel_history: deque[List[float]] = deque(maxlen=history_size)
        self.gyro_history: deque[List[float]] = deque(maxlen=history_size)

    def set_threshold(self, threshold: float):
        self.threshold = max(0.1, min(10.0, float(threshold)))

    def process(
        self,
        accel: List[float],
        gyro: List[float],
        fsr: List[int]
    ) -> Dict[str, Any]:
        """
        Calculates movement presence and intensity from:
        1. Accel variance and deviation from gravity (9.81 m/s^2)
        2. Gyro angular velocity magnitude
        3. FSR change rate
        """
        # Save to history
        self.accel_history.append(accel)
        self.gyro_history.append(gyro)

        # 1. Accel deviation from 1g
        ax, ay, az = accel[0], accel[1], accel[2]
        a_mag = math.sqrt(ax * ax + ay * ay + az * az)
        a_dev = abs(a_mag - 9.81)

        # Accel variance over recent window if history is available
        if len(self.accel_history) > 1:
            recent_mags = [
                math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2)
                for a in self.accel_history
            ]
            mean_mag = sum(recent_mags) / len(recent_mags)
            a_var = sum((m - mean_mag) ** 2 for m in recent_mags) / len(recent_mags)
        else:
            a_var = 0.0

        # 2. Gyro magnitude (angular rotation)
        gx, gy, gz = gyro[0], gyro[1], gyro[2]
        gyro_mag = math.sqrt(gx * gx + gy * gy + gz * gz)

        # 3. FSR differential (rate of pressure shift)
        if self.prev_fsr is not None and len(self.prev_fsr) == len(fsr):
            fsr_diff = sum(abs(curr - prev) for curr, prev in zip(fsr, self.prev_fsr)) / len(fsr)
        else:
            fsr_diff = 0.0
        self.prev_fsr = list(fsr)

        # Composite Movement Score
        # Weights: Accel deviation (0.35), Gyro magnitude (1.4), Accel variance (0.8), FSR diff (0.003)
        movement_index = (
            0.35 * a_dev +
            1.40 * gyro_mag +
            0.80 * math.sqrt(a_var) +
            0.003 * fsr_diff
        )

        is_moving = movement_index >= self.threshold

        # Normalized movement intensity (0 to 100%)
        intensity = min(100.0, (movement_index / (self.threshold * 2.5)) * 100.0)

        return {
            "movement_detected": bool(is_moving),
            "movement_index": round(float(movement_index), 3),
            "threshold": round(float(self.threshold), 2),
            "intensity_pct": round(float(intensity), 1),
            "accel_mag": round(float(a_mag), 2),
            "gyro_mag": round(float(gyro_mag), 3),
            "fsr_diff": round(float(fsr_diff), 1)
        }
