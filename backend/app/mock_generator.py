import time
import math
import random
from typing import Dict, Any, List


class MockDataGenerator:
    """
    Simulates realistic 1-second ESP32 packets:
    - 9 FSR pressure values with breathing micro-oscillations and posture shifts
    - Temp1/Temp2 & Hum1/Hum2 with thermal accumulation
    - MPU6050 accelerometer & gyroscope with stillness vs movement bursts
    - 250 Hz EEG synthesis with Delta/Theta/Alpha/Beta rhythms, 50 Hz mains hum, and motion artifacts
    - Millisecond timestamp advancement
    """
    def __init__(self):
        self.boot_ts = int(time.time() * 1000)
        self.packet_count = 0
        self.current_posture = "Back"
        self.posture_timer = 0
        self.posture_duration = random.randint(25, 45)  # seconds before shift

        # Thermal state
        self.temp1 = 25.2  # Contact DHT11
        self.temp2 = 23.1  # Ambient DHT11
        self.hum1 = 52.4   # Contact humidity
        self.hum2 = 48.6   # Ambient humidity

        # Movement state
        self.in_movement_burst = False
        self.movement_burst_remaining = 0

        # Posture sequence cycle
        self.posture_cycle = ["Back", "Left", "Back", "Right", "Back"]
        self.posture_index = 0

    def _next_posture(self) -> str:
        self.posture_index = (self.posture_index + 1) % len(self.posture_cycle)
        return self.posture_cycle[self.posture_index]

    def _generate_fsr(self, posture: str, breathing_phase: float) -> List[int]:
        """
        Generate 9 FSR values in 3x3 row-major grid [0-8]:
        0: TL, 1: TC, 2: TR
        3: ML, 4: MC, 5: MR
        6: BL, 7: BC, 8: BR
        """
        # Micro-breathing oscillation (+/- 3-4%)
        breath_factor = 1.0 + 0.04 * math.sin(breathing_phase)

        if posture == "Empty":
            # Baseline unloaded noise (0-150)
            return [max(0, int(random.gauss(60, 20))) for _ in range(9)]

        elif posture == "Back":
            # Head centered, heavy on center and middle-bottom
            base = [
                900,  2600, 950,    # Row 0 (Top)
                1800, 3600, 1850,   # Row 1 (Center)
                1100, 2900, 1150    # Row 2 (Bottom/Neck)
            ]
        elif posture == "Left":
            # Head turned to left side of pillow, heavy on cols 0 & 1
            base = [
                2800, 1700, 250,
                3700, 2500, 320,
                2900, 1800, 280
            ]
        elif posture == "Right":
            # Head turned to right side of pillow, heavy on cols 1 & 2
            base = [
                260, 1750, 2850,
                310, 2550, 3750,
                290, 1850, 2950
            ]
        else:
            base = [1200] * 9

        # Apply breathing fluctuation + sensor noise
        fsr = []
        for val in base:
            noisy = val * breath_factor + random.gauss(0, 35)
            # Clip between 0 and 4095
            clipped = int(max(0, min(4095, noisy)))
            fsr.append(clipped)
        return fsr

    def _generate_imu(self, is_movement: bool) -> tuple[List[float], List[float]]:
        """
        Generate MPU6050 accel [m/s^2] and gyro [rad/s].
        Resting baseline: gravity along Z (+9.81 m/s^2), near-zero gyro.
        """
        if is_movement:
            # Active movement burst
            accel = [
                round(random.gauss(0.2, 2.8), 3),
                round(random.gauss(-0.3, 3.1), 3),
                round(9.81 + random.gauss(0.0, 3.5), 3)
            ]
            gyro = [
                round(random.gauss(0.0, 1.4), 3),
                round(random.gauss(0.0, 1.6), 3),
                round(random.gauss(0.0, 1.2), 3)
            ]
        else:
            # Restful stillness
            accel = [
                round(0.04 + random.gauss(0.0, 0.05), 3),
                round(-0.06 + random.gauss(0.0, 0.05), 3),
                round(9.81 + random.gauss(0.0, 0.06), 3)
            ]
            gyro = [
                round(random.gauss(0.0, 0.008), 4),
                round(random.gauss(0.0, 0.008), 4),
                round(random.gauss(0.0, 0.008), 4)
            ]
        return accel, gyro

    def _generate_eeg(self, is_movement: bool, num_samples: int = 250, fs: float = 250.0) -> List[int]:
        """
        Synthesize realistic 250 Hz 12-bit EEG stream (0-4095):
        - Center around 2048 (~1.65V)
        - Relaxed Alpha waves (9-11 Hz) with waxing/waning spindles
        - Slow Delta waves (1-3 Hz)
        - Theta waves (5-7 Hz)
        - 50 Hz mains pickup
        - Movement artifacts if is_movement is True
        """
        t_base = self.packet_count
        samples = []

        # Amplitude factors depending on state
        alpha_amp = 65.0 if not is_movement else 22.0
        delta_amp = 85.0 if not is_movement else 30.0
        theta_amp = 45.0
        beta_amp = 28.0 if not is_movement else 78.0
        gamma_amp = 16.0 if not is_movement else 38.0
        mains_amp = 18.0  # realistic 50 Hz hum

        for i in range(num_samples):
            t = t_base + (i / fs)

            # Spindle modulation for alpha (waxing/waning every 3-5 seconds)
            alpha_spindle = (1.0 + 0.6 * math.sin(2 * math.pi * 0.25 * t))
            alpha_wave = alpha_amp * alpha_spindle * math.sin(2 * math.pi * 10.2 * t)

            # Delta slow wave
            delta_wave = delta_amp * math.sin(2 * math.pi * 1.8 * t + 0.4)

            # Theta wave
            theta_wave = theta_amp * math.sin(2 * math.pi * 6.1 * t + 1.2)

            # Beta wave (13-30 Hz) with gentle modulation
            beta_mod = 1.0 + 0.35 * math.sin(2 * math.pi * 0.18 * t + 0.7)
            beta_wave = beta_amp * beta_mod * math.sin(2 * math.pi * 18.5 * t)

            # Gamma wave (~30-100 Hz) with subtle high-frequency bursts
            gamma_mod = 1.0 + 0.45 * math.sin(2 * math.pi * 0.32 * t + 1.9)
            gamma_wave = gamma_amp * gamma_mod * (
                0.65 * math.sin(2 * math.pi * 38.0 * t) +
                0.35 * math.sin(2 * math.pi * 66.0 * t + 0.5)
            )

            # 50 Hz mains powerline hum
            mains_50hz = mains_amp * math.sin(2 * math.pi * 50.0 * t)

            # 1/f background noise
            pink_noise = random.gauss(0, 15)

            # Sum physiological and electrical components
            eeg_val = 2048.0 + alpha_wave + delta_wave + theta_wave + beta_wave + gamma_wave + mains_50hz + pink_noise

            if is_movement:
                # Large motion artifact swing
                artifact = 600.0 * math.sin(2 * math.pi * 0.8 * t) + random.gauss(0, 120)
                eeg_val += artifact

            # Quantize to 12-bit ADC (0 to 4095)
            eeg_int = int(max(0, min(4095, round(eeg_val))))
            samples.append(eeg_int)

        return samples

    def get_next_packet(self) -> Dict[str, Any]:
        """
        Generate next 1-second packet matching ESP32 hardware schema.
        """
        self.packet_count += 1
        self.posture_timer += 1

        # Advance millisecond timestamp (~1000ms +/- 4ms jitter)
        ts = self.boot_ts + (self.packet_count * 1000) + random.randint(-4, 4)

        # Check posture duration
        if self.posture_timer >= self.posture_duration:
            self.current_posture = self._next_posture()
            self.posture_timer = 0
            self.posture_duration = random.randint(30, 60)
            # Trigger movement burst when shifting posture
            self.in_movement_burst = True
            self.movement_burst_remaining = random.randint(2, 4)

        # Manage movement burst timer
        if self.movement_burst_remaining > 0:
            self.movement_burst_remaining -= 1
            self.in_movement_burst = True
        else:
            self.in_movement_burst = False
            # Occasional spontaneous micro-movement
            if random.random() < 0.06:
                self.in_movement_burst = True
                self.movement_burst_remaining = random.randint(1, 2)

        # Thermal simulation
        if self.current_posture != "Empty":
            # Head warms sensor 1 towards 29.5°C
            self.temp1 = min(29.8, self.temp1 + 0.02 + random.gauss(0, 0.005))
            self.hum1 = min(63.0, self.hum1 + 0.05 + random.gauss(0, 0.02))
        else:
            # Pillow cools down towards ambient
            self.temp1 = max(23.5, self.temp1 - 0.03)
            self.hum1 = max(50.0, self.hum1 - 0.05)

        # Ambient sensor 2 fluctuates subtly
        self.temp2 = 23.0 + 0.3 * math.sin(self.packet_count / 120.0) + random.gauss(0, 0.02)
        self.hum2 = 49.0 + 1.2 * math.cos(self.packet_count / 150.0) + random.gauss(0, 0.03)

        # FSRs with breathing micro-modulation
        breathing_phase = (self.packet_count * 2.0 * math.pi) / 4.0  # 4 sec period = 15 breaths/min
        fsr = self._generate_fsr(self.current_posture, breathing_phase)

        # IMU
        accel, gyro = self._generate_imu(self.in_movement_burst)

        # EEG (250 samples at 250 Hz)
        eeg = self._generate_eeg(self.in_movement_burst, num_samples=250, fs=250.0)

        return {
            "fsr": fsr,
            "temp1": round(self.temp1, 2),
            "temp2": round(self.temp2, 2),
            "hum1": round(self.hum1, 1),
            "hum2": round(self.hum2, 1),
            "accel": accel,
            "gyro": gyro,
            "eeg": eeg,
            "ts": ts
        }
