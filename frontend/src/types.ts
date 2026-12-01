// Core data types matching backend payload structure

export interface EEGDiagnostics {
  quality: 'Good' | 'Fair' | 'Poor' | 'Disconnected / Rail' | 'No Signal'
  quality_score: number
  is_flatline: boolean
  is_saturated: boolean
  saturation_pct: number
  has_50hz_mains: boolean
  mains_ratio: number
  electrode_contact_ok: boolean
  details: string
}

export interface EEGBands {
  delta: number
  theta: number
  alpha: number
  beta: number
  gamma: number
  total: number
  alpha_delta_ratio: number
  delta_rel: number
  theta_rel: number
  alpha_rel: number
  beta_rel: number
  gamma_rel?: number
}

export interface SpectrumBin {
  frequency: number
  power: number
  band: string
}

export interface PostureInfo {
  position: 'Left' | 'Right' | 'Back' | 'Empty'
  confidence: number
  model_type: string
  probabilities: Record<string, number>
}

export interface MovementInfo {
  movement_detected: boolean
  movement_index: number
  threshold: number
  intensity_pct: number
  accel_mag: number
  gyro_mag: number
  fsr_diff: number
}

export interface SensorData {
  fsr_raw: number[]
  fsr_grid: number[]
  total_pressure: number
  temp1: number
  temp2: number
  hum1: number
  hum2: number
  accel: number[]
  gyro: number[]
}

export interface SystemStatus {
  status: 'mock' | 'connected' | 'connecting' | 'reconnecting' | 'disconnected'
  status_detail: string
  mock_mode: boolean
  esp32_ip: string
  esp32_port: number
  tare_active: boolean
  grid_order: number[]
}

export interface SessionLive {
  active: boolean
  session_id?: string
  name?: string
  duration_seconds?: number
  movement_count?: number
  position_changes?: number
  position_durations?: Record<string, number>
  sample_count?: number
}

export interface CalibrationState {
  active: boolean
  label: string | null
  seconds_left: number
  sample_count: number
}

export interface PillowPayload {
  type: 'pillow_update' | 'status_update'
  timestamp: number
  system: SystemStatus
  sensors: SensorData
  posture: PostureInfo
  movement: MovementInfo
  eeg: {
    fs: number
    diagnostics: EEGDiagnostics
    waveform_uv: number[]
    bands: EEGBands
    spectrum: SpectrumBin[]
  }
  sleep_score: { running_score: number }
  session: SessionLive
  calibration: CalibrationState
}

export interface SessionRecord {
  id: string
  name: string
  start_time: string | null
  end_time: string | null
  duration_seconds: number
  sleep_score: number
  dominant_position: string
  movement_count: number
  position_changes: number
  pressure_stability: number
  temp_stability: number
  avg_temp1: number
  avg_temp2: number
  avg_hum1: number
  avg_hum2: number
}

export interface SessionSample {
  relative_seconds: number
  position: string
  total_pressure: number
  movement_detected: boolean
  temp1: number
  temp2: number
  hum1: number
  hum2: number
  delta_power: number
  theta_power: number
  alpha_power: number
  beta_power: number
  running_score: number
}

export interface SessionDetail {
  session: SessionRecord & {
    left_seconds: number
    right_seconds: number
    back_seconds: number
    empty_seconds: number
  }
  samples: SessionSample[]
}
