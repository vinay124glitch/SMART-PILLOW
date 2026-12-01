import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import type { PillowPayload } from '../types'

const WS_URL = new URL('/ws/live', window.location.origin)
WS_URL.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
const RECONNECT_DELAY_MS = 3000

interface WSContextValue {
  data: PillowPayload | null
  connected: boolean
  wsStatus: 'connecting' | 'open' | 'closed' | 'error'
  lastUpdated: Date | null
  localSampleActive: boolean
  startLocalSample: () => void
  stopLocalSample: () => void
  sendCommand: (cmd: object) => void
}

const WSContext = createContext<WSContextValue>({
  data: null,
  connected: false,
  wsStatus: 'connecting',
  lastUpdated: null,
  localSampleActive: false,
  startLocalSample: () => {},
  stopLocalSample: () => {},
  sendCommand: () => {},
})

function buildLocalSamplePayload(tick: number): PillowPayload {
  const alphaWave = (i: number) => Math.sin(2 * Math.PI * 10.2 * (tick + i / 250)) * (45 + 18 * Math.sin(tick * 0.4))
  const betaWave = (i: number) => Math.sin(2 * Math.PI * 18.5 * (tick + i / 250)) * (16 + 7 * Math.cos(tick * 0.3))
  const gammaWave = (i: number) => Math.sin(2 * Math.PI * 38.0 * (tick + i / 250)) * (8 + 4 * Math.sin(tick * 0.6))
  const deltaWave = (i: number) => Math.sin(2 * Math.PI * 1.8 * (tick + i / 250)) * 35

  const waveform_uv = Array.from({ length: 250 }, (_, i) =>
    Number((alphaWave(i) + betaWave(i) + gammaWave(i) + deltaWave(i)).toFixed(1))
  )

  const alphaPwr = Number((1180 + 420 * Math.sin(tick * 0.35) + Math.cos(tick * 0.9) * 110).toFixed(2))
  const betaPwr = Number((185 + 75 * Math.sin(tick * 0.48 + 1.1) + Math.sin(tick * 1.2) * 28).toFixed(2))
  const gammaPwr = Number((72 + 28 * Math.cos(tick * 0.62 + 0.4) + Math.sin(tick * 1.5) * 12).toFixed(2))
  const deltaPwr = Number((1320 + 260 * Math.cos(tick * 0.22)).toFixed(2))
  const thetaPwr = Number((340 + 90 * Math.sin(tick * 0.29)).toFixed(2))
  const totalPwr = alphaPwr + betaPwr + gammaPwr + deltaPwr + thetaPwr

  const spectrum = Array.from({ length: 100 }, (_, idx) => {
    const f = idx + 1
    let band = 'Gamma'
    let power = gammaPwr * Math.exp(-Math.pow((f - 38) / 6, 2)) * 0.45 + 2.5
    if (f < 4) {
      band = 'Delta'
      power = deltaPwr * Math.exp(-Math.pow((f - 2) / 1.4, 2)) * 0.6
    } else if (f < 8) {
      band = 'Theta'
      power = thetaPwr * Math.exp(-Math.pow((f - 6) / 1.4, 2)) * 0.55
    } else if (f < 13) {
      band = 'Alpha'
      power = alphaPwr * Math.exp(-Math.pow((f - 10.2) / 1.5, 2)) * 0.7
    } else if (f < 30) {
      band = 'Beta'
      power = betaPwr * Math.exp(-Math.pow((f - 18.5) / 3.5, 2)) * 0.45
    }
    return { frequency: f, power: Number(power.toFixed(3)), band }
  })

  return {
    type: 'pillow_update',
    timestamp: Date.now(),
    system: {
      status: 'mock',
      status_detail: 'Local sample preview active (simulated data)',
      mock_mode: true,
      esp32_ip: '—',
      esp32_port: 81,
      tare_active: false,
      grid_order: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    },
    sensors: {
      fsr_raw: [880, 2540, 910, 1790, 3550, 1820, 1080, 2860, 1120],
      fsr_grid: [880, 2540, 910, 1790, 3550, 1820, 1080, 2860, 1120],
      total_pressure: 16550,
      temp1: 28.4,
      temp2: 22.9,
      hum1: 55.2,
      hum2: 48.8,
      accel: [0.03, -0.04, 9.81],
      gyro: [0.001, -0.002, 0.001],
    },
    posture: {
      position: 'Back',
      confidence: 0.94,
      model_type: 'Sample Classifier',
      probabilities: { Back: 0.94, Left: 0.03, Right: 0.02, Empty: 0.01 },
    },
    movement: {
      movement_detected: false,
      movement_index: 0.14,
      threshold: 1.2,
      intensity_pct: 12,
      accel_mag: 0.05,
      gyro_mag: 0.003,
      fsr_diff: 24,
    },
    eeg: {
      fs: 250,
      diagnostics: {
        quality: 'Good',
        quality_score: 94,
        is_flatline: false,
        is_saturated: false,
        saturation_pct: 0,
        has_50hz_mains: false,
        mains_ratio: 0.02,
        electrode_contact_ok: true,
        details: 'Sample waveform (simulated 250 Hz EEG stream)',
      },
      waveform_uv,
      bands: {
        delta: deltaPwr,
        theta: thetaPwr,
        alpha: alphaPwr,
        beta: betaPwr,
        gamma: gammaPwr,
        total: totalPwr,
        alpha_delta_ratio: Number((alphaPwr / deltaPwr).toFixed(3)),
        delta_rel: Number(((deltaPwr / totalPwr) * 100).toFixed(1)),
        theta_rel: Number(((thetaPwr / totalPwr) * 100).toFixed(1)),
        alpha_rel: Number(((alphaPwr / totalPwr) * 100).toFixed(1)),
        beta_rel: Number(((betaPwr / totalPwr) * 100).toFixed(1)),
        gamma_rel: Number(((gammaPwr / totalPwr) * 100).toFixed(1)),
      },
      spectrum,
    },
    sleep_score: { running_score: 84 },
    session: { active: false },
    calibration: { active: false, label: null, seconds_left: 0, sample_count: 0 },
  }
}

export function WSProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<PillowPayload | null>(null)
  const [connected, setConnected] = useState(false)
  const [wsStatus, setWsStatus] = useState<'connecting' | 'open' | 'closed' | 'error'>('connecting')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [localSampleActive, setLocalSampleActive] = useState(false)

  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)
  const sampleTickRef = useRef(0)

  const connect = useCallback(() => {
    if (!mountedRef.current) return
    setWsStatus('connecting')

    const ws = new WebSocket(WS_URL)
    wsRef.current = ws

    ws.onopen = () => {
      if (!mountedRef.current) return
      setConnected(true)
      setWsStatus('open')
      setLocalSampleActive(false)
    }

    ws.onmessage = (evt) => {
      if (!mountedRef.current) return
      try {
        const payload = JSON.parse(evt.data)
        setLastUpdated(new Date())
        if (payload.type === 'status_update') {
          setData(prev => {
            if (!prev) return payload as PillowPayload
            return {
              ...prev,
              type: 'status_update',
              system: {
                ...prev.system,
                status: payload.status ?? prev.system.status,
                status_detail: payload.status_detail ?? prev.system.status_detail,
                mock_mode: payload.mock_mode ?? prev.system.mock_mode,
              },
            }
          })
        } else {
          setData(payload as PillowPayload)
        }
      } catch {
        // ignore malformed packet
      }
    }

    ws.onclose = () => {
      if (!mountedRef.current) return
      setConnected(false)
      setWsStatus('closed')
      reconnectTimer.current = setTimeout(() => {
        if (mountedRef.current) connect()
      }, RECONNECT_DELAY_MS)
    }

    ws.onerror = () => {
      if (!mountedRef.current) return
      setWsStatus('error')
      ws.close()
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    connect()
    return () => {
      mountedRef.current = false
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current)
      wsRef.current?.close()
    }
  }, [connect])

  // Optional browser-side sample preview when backend WebSocket is offline
  useEffect(() => {
    if (!localSampleActive || wsStatus === 'open') return
    const emit = () => {
      sampleTickRef.current += 1
      setData(buildLocalSamplePayload(sampleTickRef.current))
      setLastUpdated(new Date())
    }
    emit()
    const timer = setInterval(emit, 1000)
    return () => clearInterval(timer)
  }, [localSampleActive, wsStatus])

  const startLocalSample = useCallback(() => {
    setLocalSampleActive(true)
  }, [])

  const stopLocalSample = useCallback(() => {
    setLocalSampleActive(false)
    if (wsStatus !== 'open') {
      setData(null)
    }
  }, [wsStatus])

  const sendCommand = useCallback((cmd: object) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(cmd))
    }
  }, [])

  return (
    <WSContext.Provider
      value={{
        data,
        connected,
        wsStatus,
        lastUpdated,
        localSampleActive,
        startLocalSample,
        stopLocalSample,
        sendCommand,
      }}
    >
      {children}
    </WSContext.Provider>
  )
}

export function useWS() {
  return useContext(WSContext)
}
