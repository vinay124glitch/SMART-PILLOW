import React, { useEffect, useRef, useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from 'recharts'
import { useWS } from '../context/WSContext'
import { Card, PageHeader, Badge } from '../components/ui'
import { DisclaimerBanner } from '../components/Disclaimer'
import { BrainwaveGraphs, type BrainwavePoint } from '../components/BrainwaveGraphs'
import { Pause, Play, ZoomIn, ZoomOut, FlaskConical } from 'lucide-react'

const BAND_COLORS: Record<string, string> = {
  Delta: '#94a3b8',
  Theta: '#64748b',
  Alpha: '#0284c7',
  Beta: '#7c3aed',
  Gamma: '#0d9488',
}

// ---- Scrolling EEG Canvas ----
function EEGCanvas({
  waveform,
  paused,
  zoom,
}: {
  waveform: number[]
  paused: boolean
  zoom: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frozenRef = useRef<number[]>([])

  useEffect(() => {
    if (paused) {
      frozenRef.current = [...waveform]
    }
  }, [paused, waveform])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const displayData = paused ? frozenRef.current : waveform
    const W = canvas.width
    const H = canvas.height

    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, W, H)

    ctx.strokeStyle = '#334155'
    ctx.lineWidth = 0.6
    ctx.beginPath()
    ctx.moveTo(0, H / 2)
    ctx.lineTo(W, H / 2)
    ctx.stroke()

    if (!displayData || displayData.length < 2) {
      if (paused) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.12)'
        ctx.fillRect(0, 0, W, H)
        ctx.fillStyle = '#fbbf24'
        ctx.font = 'bold 13px sans-serif'
        ctx.fillText('Paused', 12, 22)
      }
      return
    }

    ctx.strokeStyle = '#1e293b'
    ctx.lineWidth = 1
    const gridInterval = Math.max(1, Math.round(125 / zoom))
    const samplesPerPixel = displayData.length / W
    const stepPx = Math.max(24, gridInterval / (samplesPerPixel || 1))
    for (let x = 0; x < W; x += stepPx) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
      ctx.stroke()
    }

    const windowSize = Math.min(displayData.length, Math.round(1000 / zoom))
    const slice = displayData.slice(-windowSize)
    const n = slice.length
    if (n < 2) return

    const mn = Math.min(...slice)
    const mx = Math.max(...slice)
    const range = Math.max(mx - mn, 1)
    const pad = 12

    ctx.beginPath()
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 1.6
    slice.forEach((v, i) => {
      const x = (i / (n - 1)) * W
      const y = H - ((v - mn) / range) * (H - pad * 2) - pad
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()

    if (paused) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.12)'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#fbbf24'
      ctx.font = 'bold 13px sans-serif'
      ctx.fillText('Paused', 12, 22)
    }
  }, [waveform, paused, zoom])

  return (
    <canvas
      ref={canvasRef}
      className="eeg-canvas"
      width={760}
      height={160}
      style={{ width: '100%', height: 160 }}
    />
  )
}

function SignalQualityBadge({
  diag,
}: {
  diag: { quality: string; quality_score: number; details: string }
}) {
  const variant =
    diag.quality === 'Good' ? 'success' : diag.quality === 'Fair' ? 'warn' : 'error'
  return (
    <div className="flex flex-col sm:items-end gap-1">
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500">Signal quality</span>
        <Badge variant={variant}>
          {diag.quality} ({diag.quality_score}/100)
        </Badge>
      </div>
      <span className="text-xs text-slate-400">{diag.details}</span>
    </div>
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

export default function EEGPage() {
  const { data, wsStatus, localSampleActive } = useWS()
  const [paused, setPaused] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [bandHistory, setBandHistory] = useState<BrainwavePoint[]>([])

  const isStreamOpen = wsStatus === 'open' || localSampleActive
  const isPillowPacket = Boolean(data && data.type === 'pillow_update' && isStreamOpen)
  const isSampleData = localSampleActive || (wsStatus === 'open' && (data?.system?.mock_mode ?? false))

  useEffect(() => {
    if (!data?.eeg?.bands || data.type !== 'pillow_update' || paused || !isStreamOpen) return
    const b = data.eeg.bands
    const point: BrainwavePoint = {
      time: formatTime(new Date()),
      alpha: Number((b.alpha ?? 0).toFixed(2)),
      beta: Number((b.beta ?? 0).toFixed(2)),
      gamma: Number((b.gamma ?? 0).toFixed(2)),
      alphaRel: Number((b.alpha_rel ?? 0).toFixed(1)),
      betaRel: Number((b.beta_rel ?? 0).toFixed(1)),
      gammaRel: Number((b.gamma_rel ?? 0).toFixed(1)),
    }
    setBandHistory((prev) => [...prev, point].slice(-60))
  }, [data, paused, isStreamOpen])

  const eeg = isPillowPacket ? data?.eeg : undefined
  const diag = eeg?.diagnostics

  return (
    <div className="space-y-6">
      <PageHeader
        title="EEG Brainwave Lab"
        subtitle="Filtered brainwave trace, real-time Alpha / Beta / Gamma graphs, and full 1–100 Hz spectral breakdown"
      >
        <div className="flex items-center gap-2">
          <button
            onClick={() => setZoom((z) => Math.max(0.5, z / 2))}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 transition-colors"
            title="Zoom out"
          >
            <ZoomOut size={15} />
          </button>
          <span className="text-xs font-mono text-slate-500 min-w-[2.5rem] text-center">{zoom}×</span>
          <button
            onClick={() => setZoom((z) => Math.min(8, z * 2))}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 transition-colors"
            title="Zoom in"
          >
            <ZoomIn size={15} />
          </button>
          <button
            onClick={() => setPaused((p) => !p)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
              paused
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
            }`}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </PageHeader>

      <DisclaimerBanner compact />

      {isSampleData && isPillowPacket && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
          <FlaskConical size={15} className="text-amber-600 flex-shrink-0" />
          <span>
            <strong>Sample / Simulated Data:</strong> These brainwave measurements are simulated example streams, not live human EEG data.
          </span>
        </div>
      )}

      {/* Live EEG Waveform */}
      <Card
        title="Live Filtered EEG Brainwave Trace"
        subtitle="Bandpass 0.5–100 Hz with 50 Hz notch filter — scrolling microvolt (µV) trace"
        headerRight={diag && <SignalQualityBadge diag={diag} />}
      >
        <EEGCanvas waveform={eeg?.waveform_uv ?? []} paused={paused} zoom={zoom} />
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
          <span>
            Sample rate: <strong>{eeg?.fs.toFixed(0) ?? '—'} Hz</strong>
          </span>
          <span>
            Zoom: <strong>{zoom}×</strong>
          </span>
          {diag?.has_50hz_mains && (
            <span className="text-amber-600 font-semibold">50 Hz mains interference detected</span>
          )}
          {diag?.is_flatline && (
            <span className="text-rose-600 font-semibold">Flatline — check pillow contact</span>
          )}
          {diag?.is_saturated && (
            <span className="text-rose-600 font-semibold">
              ADC saturation ({diag.saturation_pct}%)
            </span>
          )}
        </div>
      </Card>

      {/* Three Separate Real-Time Brainwave Graphs */}
      <BrainwaveGraphs
        history={bandHistory}
        hasStream={isPillowPacket}
        isSampleData={isSampleData}
        paused={paused}
      />

      {/* Full Frequency Spectrum (1–100 Hz) */}
      <Card
        title="Full Brainwave Frequency Spectrum"
        subtitle="Current FFT power spectral density across 1–100 Hz (µV²/Hz)"
      >
        {eeg?.spectrum && eeg.spectrum.length > 0 ? (
          <>
            <ResponsiveContainer width="100%" height={220} minWidth={0}>
              <BarChart data={eeg.spectrum} barSize={6} margin={{ top: 8, right: 12, left: 6, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="frequency"
                  tickFormatter={(v) => `${v} Hz`}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  interval={9}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  width={48}
                  label={{
                    value: 'µV²/Hz',
                    angle: -90,
                    position: 'insideLeft',
                    style: { textAnchor: 'middle', fontSize: 10, fill: '#64748b' },
                  }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#e2e8f0',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    color: '#0f172a',
                  }}
                  labelFormatter={(f) => `Frequency: ${f} Hz`}
                  formatter={(v: number, _n: string, props: { payload?: { band?: string } }) => [
                    `${v.toFixed(2)} µV²/Hz`,
                    `${props.payload?.band ?? ''} band`,
                  ]}
                />
                <Bar dataKey="power" radius={[2, 2, 0, 0]} isAnimationActive={false}>
                  {eeg.spectrum.map((entry, idx) => (
                    <Cell key={idx} fill={BAND_COLORS[entry.band] ?? '#94a3b8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="mt-3 flex flex-wrap gap-4 justify-center">
              {[
                { label: 'Alpha (8–13 Hz)', color: BAND_COLORS.Alpha },
                { label: 'Beta (13–30 Hz)', color: BAND_COLORS.Beta },
                { label: 'Gamma (~30–100 Hz)', color: BAND_COLORS.Gamma },
                { label: 'Delta (0.5–4 Hz)', color: BAND_COLORS.Delta },
                { label: 'Theta (4–8 Hz)', color: BAND_COLORS.Theta },
              ].map(({ label, color }) => (
                <span key={label} className="text-xs flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                  <span className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: color }} />
                  {label}
                </span>
              ))}
            </div>
          </>
        ) : (
          <div className="h-44 flex items-center justify-center text-xs text-slate-400">
            Not connected — waiting for FFT spectrum telemetry.
          </div>
        )}
      </Card>
    </div>
  )
}
