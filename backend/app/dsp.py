import numpy as np
from scipy import signal
from scipy.integrate import trapezoid
from typing import Dict, Any, List, Tuple
from .config import ADC_VREF_MV, ADC_MAX_VALUE, DEFAULT_SAMPLING_RATE


class EEGDSPPipeline:
    def __init__(self):
        self.prev_ts: float | None = None
        self.estimated_fs: float = DEFAULT_SAMPLING_RATE
        # Rolling buffer for multi-second FFT aggregation (keeps last ~1000 samples / 4-5 seconds)
        self.buffer_max_len: int = 1250  # ~5 seconds at 250 Hz
        self.raw_buffer: List[float] = []
        self.filtered_buffer: List[float] = []

    def estimate_sample_rate(self, num_samples: int, current_ts: float | None) -> float:
        """
        Estimate real sample rate from consecutive packet timestamps (in ms).
        Falls back to 250.0 Hz if delta is outside reasonable boundaries.
        """
        if current_ts is not None and self.prev_ts is not None:
            dt_sec = (current_ts - self.prev_ts) / 1000.0
            if 0.5 <= dt_sec <= 2.5 and num_samples > 10:
                calc_fs = float(num_samples) / dt_sec
                # Smooth estimation: 80% previous, 20% new
                self.estimated_fs = 0.8 * self.estimated_fs + 0.2 * calc_fs
                self.estimated_fs = max(100.0, min(500.0, self.estimated_fs))
        if current_ts is not None:
            self.prev_ts = current_ts
        return float(self.estimated_fs)

    def diagnose_raw_signal(self, raw_data: np.ndarray, fs: float) -> Dict[str, Any]:
        """
        Detect flat line, rail saturation (0 or 4095), mains 50 Hz noise,
        and electrode contact issues.
        """
        n = len(raw_data)
        if n == 0:
            return {
                "quality": "No Signal",
                "quality_score": 0,
                "is_flatline": True,
                "is_saturated": False,
                "saturation_pct": 0.0,
                "has_50hz_mains": False,
                "mains_ratio": 0.0,
                "electrode_contact_ok": False,
                "details": "No EEG samples received."
            }

        # 1. Flatline check
        raw_std = float(np.std(raw_data))
        raw_range = float(np.ptp(raw_data))
        is_flatline = (raw_std < 1.5) or (raw_range < 4.0)

        # 2. Rail saturation check (values at 0 or 4095)
        sat_zeros = np.sum(raw_data <= 5)
        sat_maxes = np.sum(raw_data >= 4090)
        saturation_count = int(sat_zeros + sat_maxes)
        saturation_pct = float((saturation_count / n) * 100.0)
        is_saturated = saturation_pct > 3.0

        # 3. 50 Hz mains noise detection on unfiltered zero-mean data
        zero_mean_raw = raw_data - np.mean(raw_data)
        has_50hz = False
        mains_ratio = 0.0
        nyquist = 0.5 * fs

        if n >= 64 and nyquist > 52.0:
            raw_fft = np.abs(np.fft.rfft(zero_mean_raw * np.hanning(n))) ** 2
            raw_freqs = np.fft.rfftfreq(n, d=1.0 / fs)
            total_pwr = np.sum(raw_fft) + 1e-12

            mains_mask = (raw_freqs >= 48.5) & (raw_freqs <= 51.5)
            mains_pwr = np.sum(raw_fft[mains_mask])
            mains_ratio = float(mains_pwr / total_pwr)
            has_50hz = mains_ratio > 0.25

        # 4. Electrode contact check (contact impedance failure causes rail sticking, massive noise or flatline)
        electrode_ok = (not is_flatline) and (saturation_pct < 8.0) and (raw_std < 1200.0)

        # Composite quality scoring (0 to 100)
        quality_score = 100
        issues: List[str] = []

        if is_flatline:
            quality_score = 10
            issues.append("Flatline detected (sensor disconnected or lead off)")
        elif is_saturated:
            quality_score -= min(60, int(saturation_pct * 3))
            issues.append(f"ADC rail saturation ({saturation_pct:.1f}%)")

        if has_50hz:
            quality_score -= 20
            issues.append(f"50 Hz mains interference detected ({mains_ratio * 100:.1f}%)")

        if not electrode_ok and not is_flatline:
            quality_score -= 25
            issues.append("Poor electrode-skin impedance/contact")

        quality_score = max(5, min(100, quality_score))

        if quality_score >= 80:
            status_text = "Good"
        elif quality_score >= 50:
            status_text = "Fair"
        elif quality_score >= 25:
            status_text = "Poor"
        else:
            status_text = "Disconnected / Rail"

        return {
            "quality": status_text,
            "quality_score": quality_score,
            "is_flatline": bool(is_flatline),
            "is_saturated": bool(is_saturated),
            "saturation_pct": round(saturation_pct, 1),
            "has_50hz_mains": bool(has_50hz),
            "mains_ratio": round(mains_ratio, 3),
            "electrode_contact_ok": bool(electrode_ok),
            "details": "; ".join(issues) if issues else "Normal sensor contact and signal characteristics."
        }

    def filter_signal(self, mv_data: np.ndarray, fs: float) -> np.ndarray:
        """
        1. Remove DC offset
        2. 0.5 - 100 Hz Butterworth 4th order bandpass filter (capped below Nyquist)
        3. 50 Hz IIR Notch filter
        """
        n = len(mv_data)
        if n < 16:
            return mv_data - np.mean(mv_data) if n > 0 else mv_data

        # 1. DC offset removal
        detrended = mv_data - np.mean(mv_data)

        nyq = 0.5 * fs
        if nyq <= 0.5:
            return detrended

        # 2. Bandpass filter 0.5 - 100 Hz (preserving Alpha, Beta, and Gamma up to ~100 Hz)
        low = max(0.5 / nyq, 0.001)
        high = min(100.0 / nyq, 0.95)

        if low < high:
            try:
                sos = signal.butter(4, [low, high], btype='bandpass', output='sos')
                filtered = signal.sosfiltfilt(sos, detrended)
            except Exception:
                filtered = detrended
        else:
            filtered = detrended

        # 3. 50 Hz Notch filter (if fs is high enough to capture 50 Hz, e.g. fs > 105)
        if nyq > 52.0:
            try:
                b_notch, a_notch = signal.iirnotch(w0=50.0, Q=30.0, fs=fs)
                filtered = signal.filtfilt(b_notch, a_notch, filtered)
            except Exception:
                pass

        return filtered

    def compute_fft_and_bands(self, clean_signal: np.ndarray, fs: float) -> Tuple[Dict[str, float], List[Dict[str, float]]]:
        """
        Compute Hann-windowed FFT and band powers:
        - Delta: 0.5 - 4 Hz
        - Theta: 4 - 8 Hz
        - Alpha: 8 - 13 Hz
        - Beta: 13 - 30 Hz
        Returns (band_powers_dict, spectrum_bins_for_chart)
        """
        n = len(clean_signal)
        empty_bands = {
            "delta": 0.0, "theta": 0.0, "alpha": 0.0, "beta": 0.0, "gamma": 0.0,
            "total": 0.0, "alpha_delta_ratio": 1.0,
            "delta_rel": 20.0, "theta_rel": 20.0, "alpha_rel": 20.0, "beta_rel": 20.0, "gamma_rel": 20.0
        }
        empty_spectrum: List[Dict[str, float]] = []

        if n < 16:
            return empty_bands, empty_spectrum

        window = np.hanning(n)
        windowed = clean_signal * window
        window_pow = np.sum(window ** 2) + 1e-12

        fft_res = np.fft.rfft(windowed)
        freqs = np.fft.rfftfreq(n, d=1.0 / fs)
        # Power Spectral Density (uV^2/Hz or mV^2/Hz)
        psd = (np.abs(fft_res) ** 2) / (window_pow * fs)

        # Helper to compute band power in [f_low, f_high]
        def band_power(f_low: float, f_high: float) -> float:
            idx = (freqs >= f_low) & (freqs < f_high)
            if not np.any(idx):
                return 0.0
            # Numerical integration using trapezoid
            return float(trapezoid(psd[idx], freqs[idx])) if np.sum(idx) > 1 else float(psd[idx][0])

        nyq = 0.5 * fs
        delta_p = band_power(0.5, 4.0)
        theta_p = band_power(4.0, 8.0)
        alpha_p = band_power(8.0, 13.0)
        beta_p = band_power(13.0, 30.0)
        gamma_p = band_power(30.0, min(100.0, nyq - 1.0))

        total_p = delta_p + theta_p + alpha_p + beta_p + gamma_p + 1e-12

        delta_rel = (delta_p / total_p) * 100.0
        theta_rel = (theta_p / total_p) * 100.0
        alpha_rel = (alpha_p / total_p) * 100.0
        beta_rel = (beta_p / total_p) * 100.0
        gamma_rel = (gamma_p / total_p) * 100.0

        ad_ratio = alpha_p / (delta_p + 1e-6)

        bands = {
            "delta": round(delta_p, 4),
            "theta": round(theta_p, 4),
            "alpha": round(alpha_p, 4),
            "beta": round(beta_p, 4),
            "gamma": round(gamma_p, 4),
            "total": round(total_p, 4),
            "alpha_delta_ratio": round(ad_ratio, 3),
            "delta_rel": round(delta_rel, 1),
            "theta_rel": round(theta_rel, 1),
            "alpha_rel": round(alpha_rel, 1),
            "beta_rel": round(beta_rel, 1),
            "gamma_rel": round(gamma_rel, 1),
        }

        # Build spectrum bins for UI bar chart (0 to 100 Hz, 1 Hz resolution)
        spectrum_chart: List[Dict[str, float]] = []
        max_chart_freq = min(100, int(fs / 2))
        for f in range(1, max_chart_freq + 1):
            f_bin = (freqs >= f - 0.5) & (freqs < f + 0.5)
            bin_power = float(np.mean(psd[f_bin])) if np.any(f_bin) else 0.0
            
            # Determine band category for color coding in UI
            if f < 4:
                band_cat = "Delta"
            elif f < 8:
                band_cat = "Theta"
            elif f < 13:
                band_cat = "Alpha"
            elif f < 30:
                band_cat = "Beta"
            else:
                band_cat = "Gamma"

            spectrum_chart.append({
                "frequency": f,
                "power": round(bin_power, 4),
                "band": band_cat
            })

        return bands, spectrum_chart

    def process_packet(
        self,
        raw_eeg_samples: List[int],
        current_ts: float | None = None
    ) -> Dict[str, Any]:
        """
        Full DSP pipeline for one packet of EEG samples (~250 points):
        1. Sample rate estimation
        2. Signal quality diagnosis on raw ADC values
        3. Conversion to millivolts (and centered microvolts for display)
        4. Bandpass and notch filtering
        5. FFT and band power calculation on sliding 4-second buffer
        """
        raw_np = np.array(raw_eeg_samples, dtype=np.float64)
        n = len(raw_np)

        fs = self.estimate_sample_rate(n, current_ts)
        diagnostics = self.diagnose_raw_signal(raw_np, fs)

        if n == 0:
            return {
                "fs": fs,
                "diagnostics": diagnostics,
                "clean_waveform_mv": [],
                "display_waveform_uv": [],
                "bands": {
                    "delta": 0, "theta": 0, "alpha": 0, "beta": 0, "gamma": 0,
                    "delta_rel": 20, "theta_rel": 20, "alpha_rel": 20, "beta_rel": 20, "gamma_rel": 20,
                    "alpha_delta_ratio": 1.0
                },
                "spectrum": []
            }

        # Convert ADC to mV: (adc / 4095.0) * 3300.0 mV
        mv_data = (raw_np / ADC_MAX_VALUE) * ADC_VREF_MV
        clean_filtered = self.filter_signal(mv_data, fs)

        # Maintain rolling buffer for 4-second continuous display and multi-second FFT
        self.raw_buffer.extend(raw_np.tolist())
        self.filtered_buffer.extend(clean_filtered.tolist())

        # Keep buffer length bounded (e.g. 1000 samples = 4 seconds at 250 Hz)
        if len(self.filtered_buffer) > self.buffer_max_len:
            self.filtered_buffer = self.filtered_buffer[-self.buffer_max_len:]
            self.raw_buffer = self.raw_buffer[-self.buffer_max_len:]

        # Compute FFT and bands on the last ~1000 samples (or current batch if buffer is still filling)
        fft_input = np.array(self.filtered_buffer, dtype=np.float64)
        bands, spectrum = self.compute_fft_and_bands(fft_input, fs)

        # Microvolts centered for crisp visual display
        display_uv = (clean_filtered * 1000.0).round(1).tolist()
        clean_mv = clean_filtered.round(3).tolist()

        return {
            "fs": round(fs, 1),
            "diagnostics": diagnostics,
            "clean_waveform_mv": clean_mv,
            "display_waveform_uv": display_uv,
            "bands": bands,
            "spectrum": spectrum
        }
