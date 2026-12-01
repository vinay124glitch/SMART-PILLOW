import numpy as np
from typing import Dict, Any, List


FORMULA_SPEC = {
    "title": "Experimental Sleep Restfulness Index (Wellness Model)",
    "disclaimer": "Academic & wellness prototype only. NOT a medical device. Does not diagnose sleep disorders or replace clinical polysomnography (PSG).",
    "equation": "Sleep Score = w_m * S_movement + w_p * S_position + w_s * S_pressure + w_t * S_temp + w_e * S_eeg",
    "weights_with_eeg": {
        "movement": 0.30,
        "position": 0.20,
        "pressure": 0.20,
        "temp": 0.15,
        "eeg": 0.15
    },
    "weights_without_eeg": {
        "movement": 0.35,
        "position": 0.25,
        "pressure": 0.25,
        "temp": 0.15,
        "eeg": 0.00
    },
    "descriptions": {
        "S_movement": "Stillness Index: Penalizes frequent restlessness and micro-movements detected by IMU and FSR.",
        "S_position": "Posture Stability Index: Evaluates tossing/turning rate per hour (optimal 2-5 changes/hr).",
        "S_pressure": "Pressure Equilibrium: Evaluates coefficient of variation of head contact pressure.",
        "S_temp": "Thermal Comfort Index: Evaluates temperature consistency and contact-to-ambient thermal gradient.",
        "S_eeg": "EEG Restfulness Index: Balance of restorative slow-wave Delta power relative to high-frequency Beta arousal."
    }
}


class SleepScoreEngine:
    def __init__(self):
        self.rolling_movements: List[bool] = []
        self.rolling_positions: List[str] = []
        self.rolling_pressures: List[float] = []
        self.rolling_temps: List[float] = []
        self.rolling_delta_ratios: List[float] = []
        self.max_rolling_window = 120  # Keep last 2 minutes for running score

    def update_running(
        self,
        movement: bool,
        position: str,
        total_pressure: float,
        temp1: float,
        delta_pwr: float = 0.0,
        beta_pwr: float = 0.0
    ) -> float:
        """
        Incrementally updates running sleep score over the last sliding window.
        Returns a smoothed running score between 0 and 100.
        """
        self.rolling_movements.append(movement)
        self.rolling_positions.append(position)
        self.rolling_pressures.append(total_pressure)
        self.rolling_temps.append(temp1)

        total_eeg = delta_pwr + beta_pwr
        if total_eeg > 1e-6:
            self.rolling_delta_ratios.append(delta_pwr / total_eeg)

        if len(self.rolling_movements) > self.max_rolling_window:
            self.rolling_movements.pop(0)
            self.rolling_positions.pop(0)
            self.rolling_pressures.pop(0)
            self.rolling_temps.pop(0)
            if self.rolling_delta_ratios:
                self.rolling_delta_ratios.pop(0)

        # 1. Movement Stillness (over rolling window)
        mv_ratio = sum(1 for m in self.rolling_movements if m) / max(1, len(self.rolling_movements))
        s_mov = max(0.0, min(100.0, 100.0 - (mv_ratio * 320.0)))

        # 2. Position Tosses
        pos_changes = sum(
            1 for i in range(1, len(self.rolling_positions))
            if self.rolling_positions[i] != self.rolling_positions[i - 1] and self.rolling_positions[i] != "Empty"
        )
        s_pos = max(20.0, min(100.0, 100.0 - (pos_changes * 15.0)))

        # 3. Pressure stability (CV)
        if len(self.rolling_pressures) > 5:
            p_mean = np.mean(self.rolling_pressures)
            p_std = np.std(self.rolling_pressures)
            cv = (p_std / (p_mean + 1e-6)) if p_mean > 50 else 0.1
            s_press = max(10.0, min(100.0, 100.0 - (cv * 200.0)))
        else:
            s_press = 95.0

        # 4. Thermal stability
        if len(self.rolling_temps) > 5:
            t_std = float(np.std(self.rolling_temps))
            s_temp = max(30.0, min(100.0, 100.0 - (t_std * 35.0)))
        else:
            s_temp = 92.0

        # 5. EEG Delta dominance
        if self.rolling_delta_ratios:
            avg_delta_ratio = float(np.mean(self.rolling_delta_ratios))
            s_eeg = max(20.0, min(100.0, 25.0 + (avg_delta_ratio * 75.0)))
            weights = FORMULA_SPEC["weights_with_eeg"]
            score = (
                weights["movement"] * s_mov +
                weights["position"] * s_pos +
                weights["pressure"] * s_press +
                weights["temp"] * s_temp +
                weights["eeg"] * s_eeg
            )
        else:
            weights = FORMULA_SPEC["weights_without_eeg"]
            score = (
                weights["movement"] * s_mov +
                weights["position"] * s_pos +
                weights["pressure"] * s_press +
                weights["temp"] * s_temp
            )

        return round(float(max(0.0, min(100.0, score))), 1)

    @staticmethod
    def calculate_session_score(
        duration_seconds: int,
        movement_count: int,
        movement_seconds: int,
        position_changes: int,
        pressures: List[float],
        temps: List[float],
        delta_powers: List[float],
        beta_powers: List[float]
    ) -> Dict[str, Any]:
        """
        Computes final retrospective sleep score for a full recorded session,
        breaking down every component and the exact mathematical formula.
        """
        dur_min = max(1.0, duration_seconds / 60.0)
        dur_hr = max(0.016, duration_seconds / 3600.0)

        # 1. Stillness score: movement duration ratio
        mv_ratio = min(1.0, movement_seconds / max(1, duration_seconds))
        # Optimal: < 3% movement. 15% movement drops score down significantly.
        s_mov = max(0.0, min(100.0, 100.0 - (mv_ratio * 380.0)))

        # 2. Position stability score: rate of turns per hour
        turns_per_hr = position_changes / dur_hr
        if turns_per_hr <= 4.0:
            s_pos = 100.0
        else:
            s_pos = max(10.0, 100.0 - 5.5 * (turns_per_hr - 4.0))

        # 3. Pressure stability (standard deviation / mean)
        if len(pressures) > 2:
            p_mean = float(np.mean(pressures))
            p_std = float(np.std(pressures))
            cv = (p_std / (p_mean + 1e-6)) if p_mean > 50 else 0.08
            s_press = max(15.0, min(100.0, 100.0 - (cv * 220.0)))
        else:
            s_press = 90.0

        # 4. Temperature stability (thermal constancy around comfort equilibrium)
        if len(temps) > 2:
            t_std = float(np.std(temps))
            s_temp = max(25.0, min(100.0, 100.0 - (t_std * 30.0)))
        else:
            s_temp = 92.0

        # 5. EEG slow-wave relaxation index
        has_eeg = len(delta_powers) > 0 and (sum(delta_powers) + sum(beta_powers)) > 1e-6
        if has_eeg:
            d_sum = sum(delta_powers)
            b_sum = sum(beta_powers)
            ratio = d_sum / (d_sum + b_sum + 1e-6)
            s_eeg = max(20.0, min(100.0, 25.0 + (ratio * 75.0)))
            weights = FORMULA_SPEC["weights_with_eeg"]
            final_score = (
                weights["movement"] * s_mov +
                weights["position"] * s_pos +
                weights["pressure"] * s_press +
                weights["temp"] * s_temp +
                weights["eeg"] * s_eeg
            )
        else:
            s_eeg = 0.0
            weights = FORMULA_SPEC["weights_without_eeg"]
            final_score = (
                weights["movement"] * s_mov +
                weights["position"] * s_pos +
                weights["pressure"] * s_press +
                weights["temp"] * s_temp
            )

        final_score = round(float(max(0.0, min(100.0, final_score))), 1)

        return {
            "final_score": final_score,
            "components": {
                "movement_stillness": {
                    "score": round(s_mov, 1),
                    "weight": weights["movement"],
                    "value_detail": f"{round(mv_ratio * 100, 1)}% time moving ({movement_seconds}s total)"
                },
                "position_stability": {
                    "score": round(s_pos, 1),
                    "weight": weights["position"],
                    "value_detail": f"{position_changes} turns ({round(turns_per_hr, 1)}/hour)"
                },
                "pressure_stability": {
                    "score": round(s_press, 1),
                    "weight": weights["pressure"],
                    "value_detail": f"Pressure variation index: {round(s_press, 1)}/100"
                },
                "temp_stability": {
                    "score": round(s_temp, 1),
                    "weight": weights["temp"],
                    "value_detail": f"Thermal equilibrium index: {round(s_temp, 1)}/100"
                },
                "eeg_restfulness": {
                    "score": round(s_eeg, 1) if has_eeg else None,
                    "weight": weights["eeg"],
                    "value_detail": "Delta slow-wave dominance" if has_eeg else "EEG omitted (re-weighted to physical sensors)"
                }
            },
            "formula_spec": FORMULA_SPEC
        }
