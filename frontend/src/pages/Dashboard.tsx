import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWS } from '../context/WSContext'
import { Card, MetricChip, Badge } from '../components/ui'
import { DisclaimerBanner } from '../components/Disclaimer'
import { PillowHeroIllustration } from '../components/PillowIllustration'
import { BrainwaveGraphs, type BrainwavePoint } from '../components/BrainwaveGraphs'
import { DatasetCharts, pressureChannels, temperatureChannels, type ModelComparison } from '../components/DatasetCharts'
import {
  Wifi,
  WifiOff,
  Radio,
  Thermometer,
  Activity,
  Pause,
  Play,
  FlaskConical,
  Waves,
  Cpu,
  Sliders,
  ArrowRight,
} from 'lucide-react'

// ---- Pressure Heatmap ----
function PressureHeatmap({ grid }: { grid: number[] }) {
  const max = Math.max(...grid, 1)

  const heatColor = (val: number) => {
    const pct = val / max
    if (pct < 0.15) return '#eff6ff'
    if (pct < 0.35) return '#bfdbfe'
    if (pct < 0.55) return '#60a5fa'
    if (pct < 0.75) return '#3b82f6'
    return '#1d4ed8'
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      {grid.map((val, idx) => {
        const pct = Math.round((val / max) * 100)
        const bg = heatColor(val)
        const lightText = pct >= 35
        return (
          <div
            key={idx}
            className="aspect-square rounded-xl flex flex-col items-center justify-center transition-all duration-300 border border-slate-100"
            style={{ backgroundColor: bg }}
            title={`FSR ${idx}: ${val} (${pct}%)`}
          >
            <span className={`text-xs font-semibold ${lightText ? 'text-white' : 'text-slate-600'}`}>
              {pct > 5 ? `${pct}%` : '—'}
            </span>
            <span className={`text-[10px] ${lightText ? 'text-white/80' : 'text-slate-400'}`}>S{idx}</span>
          </div>
        )
      })}
    </div>
  )
}

// ---- Mini EEG Canvas ----
function MiniEEG({ waveform }: { waveform: number[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const W = canvas.width
    const H = canvas.height
    ctx.clearRect(0, 0, W, H)

    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, W, H)

    ctx.strokeStyle = '#1e293b'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, H / 2)
    ctx.lineTo(W, H / 2)
    ctx.stroke()

    if (!waveform || waveform.length < 2) return

    const displayData = waveform.slice(-250)
    const n = displayData.length
    const mn = Math.min(...displayData)
    const mx = Math.max(...displayData)
    const range = Math.max(mx - mn, 1)

    ctx.beginPath()
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 1.6

    displayData.forEach((v, i) => {
      const x = (i / (n - 1)) * W
      const y = H - ((v - mn) / range) * (H - 12) - 6
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()
  }, [waveform])

  return (
    <canvas
      ref={canvasRef}
      className="eeg-canvas"
      width={760}
      height={96}
      style={{ width: '100%', height: 96 }}
    />
  )
}

function formatTime(date: Date) {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

interface ReplayData {
  comparison: ModelComparison
  evaluation: { accuracy: number; training_rows: number; test_rows: number; features: string[] }
  samples: {
    time: number
    pressure: (number | null)[]
    temperatures: (number | null)[]
    accel: number[]
    gyro: number[]
    eeg: number
    recorded_posture: string
    predicted_posture: string
    confidence: number
    held_out: boolean
  }[]
}

function DatasetReplay() {
  const [data, setData] = useState<ReplayData | null>(null)
  const [failed, setFailed] = useState(false)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const last = (data?.samples.length ?? 1) - 1

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/dataset/replay', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Replay request failed')
        return response.json()
      })
      .then(setData)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!playing) return
    if (index >= last) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setIndex(index + 1), 1000)
    return () => window.clearTimeout(timer)
  }, [playing, index, last])

  if (failed) return <p role="alert">Could not load the replay dataset.</p>
  if (!data) return <p role="status">Loading dataset and training posture model…</p>
  const sample = data.samples[index]
  const evaluation = data.evaluation

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Dataset replay" subtitle="One reading per second" className="md:col-span-2">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="rounded bg-sky-700 px-4 py-2 text-white"
            onClick={() => {
              if (index === last && !playing) setIndex(0)
              setPlaying(!playing)
            }}>
            {playing ? 'Pause' : index === last ? 'Replay' : 'Play'}
          </button>
          <input aria-label="Dataset reading" type="range" min={0} max={last}
            value={index} onChange={event => setIndex(Number(event.target.value))} className="flex-1" />
          <span>{index + 1} / {data.samples.length} · Time {sample.time}</span>
        </div>
      </Card>
      <Card title="Posture prediction" subtitle={`Random Forest using ${evaluation.features.join(', ')}`}>
        <p>Predicted {sample.predicted_posture} · {(sample.confidence * 100).toFixed(0)}% confidence</p>
        <p>Recorded {sample.recorded_posture} · {sample.held_out ? 'Held-out test reading' : 'Training reading'}</p>
        <p className="mt-2 text-sm text-slate-500">
          {(evaluation.accuracy * 100).toFixed(1)}% accuracy on {evaluation.test_rows} held-out
          readings after training on {evaluation.training_rows}.
        </p>
      </Card>
      <Card title="Pressure channels">
        <div className="flex flex-wrap gap-2">
          {pressureChannels.map((label, channel) => (
            <MetricChip key={label} label={label} value={sample.pressure[channel]?.toFixed(2) ?? 'Unavailable'} />
          ))}
        </div>
      </Card>
      <Card title="Temperature and EEG">
        <div className="flex flex-wrap gap-4">
          {temperatureChannels.map((label, channel) => (
            <MetricChip key={label} label={label} value={sample.temperatures[channel]?.toFixed(2) ?? 'Unavailable'} />
          ))}
          <MetricChip label="EEG reading" value={sample.eeg.toFixed(3)} />
        </div>
      </Card>
      <Card title="Recorded motion channels">
        <p>Acceleration (X, Y, Z) {sample.accel.join(', ')}</p>
        <p>Gyroscope (X, Y, Z) {sample.gyro.join(', ')}</p>
      </Card>
      <div className="md:col-span-2">
        <DatasetCharts samples={data.samples} comparison={data.comparison} />
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [replay, setReplay] = useState(false)
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Dashboard data source" className="flex gap-2">
        <button type="button" aria-pressed={!replay} onClick={() => setReplay(false)}
          className={`rounded border px-3 py-2 text-sm ${!replay ? 'bg-sky-700 text-white' : ''}`}>
          Live dashboard
        </button>
        <button type="button" aria-pressed={replay} onClick={() => setReplay(true)}
          className={`rounded border px-3 py-2 text-sm ${replay ? 'bg-sky-700 text-white' : ''}`}>
          Dataset replay
        </button>
      </div>
      {replay ? <DatasetReplay /> : <LiveDashboard />}
    </div>
  )
}

function LiveDashboard() {
  const {
    data,
    wsStatus,
    lastUpdated,
    localSampleActive,
    startLocalSample,
    stopLocalSample,
    sendCommand,
  } = useWS()

  const [paused, setPaused] = useState(false)
  const [brainwaveHistory, setBrainwaveHistory] = useState<BrainwavePoint[]>([])

  const isBackendOpen = wsStatus === 'open'
  const isStreamOpen = isBackendOpen || localSampleActive
  const isPillowPacket = Boolean(data && data.type === 'pillow_update' && isStreamOpen)
  const isSampleData = localSampleActive || (isBackendOpen && (data?.system?.mock_mode ?? false))
  const isHardwareConnected = isBackendOpen && data?.system?.status === 'connected' && !isSampleData

  const monitoringState: 'Monitoring' | 'Monitoring (Sample)' | 'Not connected' = isHardwareConnected
    ? 'Monitoring'
    : isSampleData && isPillowPacket
    ? 'Monitoring (Sample)'
    : 'Not connected'

  // Append real-time brainwave readings every packet unless paused
  useEffect(() => {
    if (paused || !data || data.type !== 'pillow_update' || !isStreamOpen) return
    const b = data.eeg?.bands
    if (!b) return

    const point: BrainwavePoint = {
      time: formatTime(new Date()),
      alpha: Number((b.alpha ?? 0).toFixed(2)),
      beta: Number((b.beta ?? 0).toFixed(2)),
      gamma: Number((b.gamma ?? 0).toFixed(2)),
      alphaRel: Number((b.alpha_rel ?? 0).toFixed(1)),
      betaRel: Number((b.beta_rel ?? 0).toFixed(1)),
      gammaRel: Number((b.gamma_rel ?? 0).toFixed(1)),
    }

    setBrainwaveHistory((prev) => [...prev, point].slice(-45))
  }, [data, paused, isStreamOpen])

  const bands = isPillowPacket ? data?.eeg?.bands : undefined
  const sensors = isPillowPacket ? data?.sensors : undefined
  const posture = isPillowPacket ? data?.posture : undefined
  const movement = isPillowPacket ? data?.movement : undefined
  const eeg = isPillowPacket ? data?.eeg : undefined

  const handleToggleSampleMode = () => {
    if (isBackendOpen) {
      sendCommand({ action: 'toggle_mock' })
    } else if (localSampleActive) {
      stopLocalSample()
    } else {
      startLocalSample()
    }
  }

  return (
    <div className="space-y-7">
      {/* 1. Calm Hero & Live Connection Status */}
      <section className="rounded-3xl bg-gradient-to-br from-white via-sky-50/40 to-violet-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_6px_30px_-10px_rgba(59,130,246,0.12)] p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-sky-100 dark:border-slate-700 text-xs font-semibold text-sky-700 dark:text-sky-300 shadow-sm">
              <Waves size={14} className="text-sky-500" />
              Smart Pillow EEG Wellness Monitor
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 tracking-tight leading-snug">
              Calm, Real-Time Brainwave Monitoring While You Rest
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Soft conductive electrodes woven into the Smart Pillow passively sense subtle electrical brainwave
              activity—separating it in real time into{' '}
              <strong className="font-semibold text-sky-700 dark:text-sky-300">Alpha (8–13 Hz)</strong>,{' '}
              <strong className="font-semibold text-violet-700 dark:text-violet-300">Beta (13–30 Hz)</strong>, and{' '}
              <strong className="font-semibold text-teal-700 dark:text-teal-300">Gamma (~30–100 Hz)</strong>{' '}
              brainwaves to help you understand your wind-down and rest patterns.
            </p>

            {/* Status Metrics Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {/* Monitoring Status */}
              <div className="rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-4 py-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Monitoring Status
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      monitoringState === 'Monitoring'
                        ? 'bg-emerald-500 animate-pulse'
                        : monitoringState === 'Monitoring (Sample)'
                        ? 'bg-sky-500 animate-pulse'
                        : 'bg-slate-400'
                    }`}
                  />
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {monitoringState}
                  </span>
                </div>
              </div>

              {/* Pillow Connection */}
              <div className="rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-4 py-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Pillow Connection
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {isHardwareConnected ? (
                    <>
                      <Wifi size={15} className="text-emerald-600" />
                      <span>Connected</span>
                    </>
                  ) : isSampleData ? (
                    <>
                      <FlaskConical size={15} className="text-amber-600" />
                      <span>Simulated Pillow</span>
                    </>
                  ) : (
                    <>
                      <WifiOff size={15} className="text-slate-400" />
                      <span>Not connected</span>
                    </>
                  )}
                </div>
              </div>

              {/* EEG Sensor Stream */}
              <div className="rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-4 py-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  EEG Sensor Data
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  <Radio size={15} className={isPillowPacket ? 'text-violet-500' : 'text-slate-400'} />
                  <span>
                    {isPillowPacket
                      ? isSampleData
                        ? 'Receiving Sample Data'
                        : `Receiving (${eeg?.fs?.toFixed(0) ?? 250} Hz)`
                      : 'No data'}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Controls */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={handleToggleSampleMode}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-sm ${
                  isSampleData
                    ? 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                    : 'bg-sky-600 hover:bg-sky-700 text-white'
                }`}
              >
                <FlaskConical size={14} />
                {isBackendOpen
                  ? isSampleData
                    ? 'Switch to Hardware ESP32 Mode'
                    : 'Switch to Sample / Simulated Mode'
                  : localSampleActive
                  ? 'Stop Sample Preview'
                  : 'Preview Sample Data'}
              </button>

              <Link
                to="/settings"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-sky-300 transition-colors"
              >
                Configure Pillow IP <ArrowRight size={13} />
              </Link>

              {lastUpdated && isPillowPacket && (
                <span className="text-xs text-slate-400">
                  Last packet: <strong className="text-slate-600 dark:text-slate-300">{formatTime(lastUpdated)}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Subtle Pillow Illustration */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <PillowHeroIllustration className="w-full max-w-[300px] h-auto" />
            <p className="text-[11px] text-slate-400 text-center mt-1">
              Textile EEG contact sensors · 250 Hz sampling · 50 Hz mains filtering
            </p>
          </div>
        </div>
      </section>

      {/* Explicit Sample / Simulated Data Banner (never present mock data as real EEG) */}
      {isSampleData && isPillowPacket && (
        <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start sm:items-center gap-2.5">
            <FlaskConical size={16} className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Sample / Simulated Data Mode:</strong> All brainwave curves and sensor values currently shown are
              synthesized sample data for demonstration—they are <strong>not</strong> live human EEG measurements.
            </span>
          </div>
          <Link to="/settings" className="font-semibold underline whitespace-nowrap hover:text-amber-950">
            Connect physical pillow →
          </Link>
        </div>
      )}

      {/* 2. Latest Readings Summary */}
      <section aria-label="Latest readings summary">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Latest Readings Summary</h2>
          <span className="text-xs text-slate-500">
            {isPillowPacket
              ? `Updated ${lastUpdated ? formatTime(lastUpdated) : 'live'}`
              : 'Not connected'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Alpha Summary */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-100 dark:border-slate-800 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">Alpha Brainwaves</span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-sky-50 text-sky-700">8–13 Hz</span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {bands ? bands.alpha.toFixed(1) : '—'}
              </span>
              <span className="text-xs text-slate-400">µV²/Hz</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {bands ? `${bands.alpha_rel.toFixed(1)}% share · Calm relaxation` : 'Waiting for signal'}
            </div>
          </div>

          {/* Beta Summary */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-violet-100 dark:border-slate-800 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">Beta Brainwaves</span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-violet-50 text-violet-700">13–30 Hz</span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {bands ? bands.beta.toFixed(1) : '—'}
              </span>
              <span className="text-xs text-slate-400">µV²/Hz</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {bands ? `${bands.beta_rel.toFixed(1)}% share · Active alertness` : 'Waiting for signal'}
            </div>
          </div>

          {/* Gamma Summary */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-teal-100 dark:border-slate-800 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">Gamma Brainwaves</span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-teal-50 text-teal-700">~30–100 Hz</span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {bands ? bands.gamma.toFixed(1) : '—'}
              </span>
              <span className="text-xs text-slate-400">µV²/Hz</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {bands ? `${(bands.gamma_rel ?? 0).toFixed(1)}% share · High-frequency focus` : 'Waiting for signal'}
            </div>
          </div>

          {/* Posture & Signal Quality */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Pillow &amp; Contact</span>
              <Badge
                variant={
                  !eeg
                    ? 'default'
                    : eeg.diagnostics.quality === 'Good'
                    ? 'success'
                    : eeg.diagnostics.quality === 'Fair'
                    ? 'warn'
                    : 'error'
                }
              >
                {eeg ? `EEG ${eeg.diagnostics.quality}` : 'Offline'}
              </Badge>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {posture ? posture.position : '—'}
              </span>
              {sensors && (
                <span className="text-xs text-slate-500">{sensors.temp1.toFixed(1)} °C</span>
              )}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {movement
                ? movement.movement_detected
                  ? 'Movement detected on pillow'
                  : 'Restful stillness detected'
                : 'Connect pillow for posture & temp'}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Three Separate Real-Time Brainwave Graphs (Main Focus) */}
      <section aria-label="Real-time brainwave graphs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Real-Time Brainwave Graphs
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Separate live frequency-band graphs updated every second from the Smart Pillow EEG sensor
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPaused((p) => !p)}
              disabled={!isPillowPacket}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 ${
                paused
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
              }`}
            >
              {paused ? <Play size={13} /> : <Pause size={13} />}
              {paused ? 'Resume Graphs' : 'Pause Graphs'}
            </button>
            <Link
              to="/eeg"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-semibold transition-colors"
            >
              Full Spectrum View
            </Link>
          </div>
        </div>

        <BrainwaveGraphs
          history={brainwaveHistory}
          hasStream={isPillowPacket}
          isSampleData={isSampleData}
          paused={paused}
        />
      </section>

      {/* 4. How the Smart Pillow Uses EEG Sensing */}
      <section aria-label="How the Smart Pillow measures brainwaves">
        <Card
          title="How the Smart Pillow Measures Brainwaves"
          subtitle="From gentle textile contact to clear Alpha, Beta, and Gamma graphs"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl bg-sky-50/60 dark:bg-slate-800/60 border border-sky-100 dark:border-slate-700 p-4">
              <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center mb-3">
                <Waves size={18} />
              </div>
              <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                1. Soft Textile EEG Contact
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                Breathable conductive electrodes built into the pillow cushion gently pick up microvolt (µV) brainwave
                activity while you rest—no rigid plastic headband required.
              </p>
            </div>

            <div className="rounded-2xl bg-violet-50/60 dark:bg-slate-800/60 border border-violet-100 dark:border-slate-700 p-4">
              <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center mb-3">
                <Sliders size={18} />
              </div>
              <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                2. 250 Hz Filtering &amp; Noise Removal
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                Raw signals are sampled 250 times per second, centered, passed through a 0.5–100 Hz bandpass filter, and
                cleaned with a 50 Hz notch filter to suppress household electrical hum.
              </p>
            </div>

            <div className="rounded-2xl bg-teal-50/60 dark:bg-slate-800/60 border border-teal-100 dark:border-slate-700 p-4">
              <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center mb-3">
                <Cpu size={18} />
              </div>
              <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                3. Frequency Band Separation
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                A rolling spectral FFT separates each packet into Alpha (8–13 Hz), Beta (13–30 Hz), and Gamma
                (~30–100 Hz) brainwaves in µV²/Hz for calm, glanceable graphs.
              </p>
            </div>
          </div>
        </Card>
      </section>

      {/* 5. Secondary Pillow Telemetry (Waveform, Pressure Grid & Comfort) */}
      {isPillowPacket && sensors && posture && movement && eeg && (
        <section aria-label="Pillow comfort and raw waveform" className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card title="Filtered EEG Waveform" subtitle="Live 1-second trace (µV)">
            <MiniEEG waveform={eeg.waveform_uv} />
            <div className="mt-3 flex justify-between text-xs text-slate-500">
              <span>Sampling: {eeg.fs.toFixed(0)} Hz</span>
              <span>{eeg.diagnostics.details}</span>
            </div>
          </Card>

          <Card title="Pillow Pressure & Posture" subtitle={`Detected posture: ${posture.position}`}>
            <PressureHeatmap grid={sensors.fsr_grid} />
            <div className="mt-3 flex justify-between text-xs text-slate-500">
              <span>Confidence: {(posture.confidence * 100).toFixed(0)}%</span>
              <span>Total load: {sensors.total_pressure.toFixed(0)}</span>
            </div>
          </Card>

          <Card title="Environment & Stillness" subtitle="Thermal & motion comfort">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <div className="flex items-center gap-1.5 text-xs text-sky-600 font-medium mb-1">
                  <Thermometer size={13} /> Contact
                </div>
                <MetricChip label="Temp" value={sensors.temp1.toFixed(1)} unit="°C" />
                <div className="text-xs text-slate-400 mt-1">Humidity {sensors.hum1.toFixed(0)}%</div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <div className="flex items-center gap-1.5 text-xs text-violet-600 font-medium mb-1">
                  <Thermometer size={13} /> Ambient
                </div>
                <MetricChip label="Temp" value={sensors.temp2.toFixed(1)} unit="°C" />
                <div className="text-xs text-slate-400 mt-1">Humidity {sensors.hum2.toFixed(0)}%</div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                <Activity size={14} className="text-teal-500" />
                Head Movement
              </span>
              <Badge variant={movement.movement_detected ? 'warn' : 'success'}>
                {movement.movement_detected ? 'Active movement' : 'Calm & still'}
              </Badge>
            </div>
          </Card>
        </section>
      )}

      {/* 6. Concise Informational Disclaimer */}
      <DisclaimerBanner />
    </div>
  )
}
