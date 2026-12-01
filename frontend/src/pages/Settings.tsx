import React, { useEffect, useState } from 'react'
import { Card, PageHeader, Badge } from '../components/ui'
import { useWS } from '../context/WSContext'
import { Save, RefreshCw, Zap, Grid } from 'lucide-react'

const API = 'http://localhost:8000/api'

const POSTURES = ['Back', 'Left', 'Right', 'Empty'] as const
type Posture = typeof POSTURES[number]

function GridMapper({
  gridOrder,
  onChange,
}: {
  gridOrder: number[]
  onChange: (order: number[]) => void
}) {
  const [selected, setSelected] = useState<number | null>(null)

  const handleClick = (idx: number) => {
    if (selected === null) {
      setSelected(idx)
    } else {
      const newOrder = [...gridOrder]
      ;[newOrder[selected], newOrder[idx]] = [newOrder[idx], newOrder[selected]]
      onChange(newOrder)
      setSelected(null)
    }
  }

  return (
    <div>
      <p className="text-xs text-slate-400 mb-2">
        Click two cells to swap their physical FSR index mapping.
        {selected !== null && <strong className="text-sky-500 ml-2"> Selected cell {selected} — click another to swap</strong>}
      </p>
      <div className="grid grid-cols-3 gap-2 max-w-xs">
        {gridOrder.map((physIdx, dispIdx) => (
          <button
            key={dispIdx}
            onClick={() => handleClick(dispIdx)}
            className={`aspect-square rounded-lg flex flex-col items-center justify-center border-2 text-xs font-semibold transition-colors
              ${selected === dispIdx
                ? 'border-sky-500 bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-300'}`}
          >
            <span className="text-[10px] text-slate-400">D{dispIdx}</span>
            <span>FSR {physIdx}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-400 mt-1">D# = display grid cell position, FSR# = physical sensor index (0–8)</p>
    </div>
  )
}

export default function SettingsPage() {
  const { data, sendCommand } = useWS()
  const [status, setStatus] = useState<Record<string, unknown> | null>(null)

  // Settings state
  const [ip, setIp] = useState('192.168.4.1')
  const [port, setPort] = useState(81)
  const [mockMode, setMockMode] = useState(true)
  const [movThreshold, setMovThreshold] = useState(1.2)
  const [emptyThreshold, setEmptyThreshold] = useState(400)
  const [gridOrder, setGridOrder] = useState<number[]>([0, 1, 2, 3, 4, 5, 6, 7, 8])
  const [saved, setSaved] = useState(false)

  // Calibration wizard
  const [calPhase, setCalPhase] = useState<Posture | null>(null)
  const [calStatus, setCalStatus] = useState<Record<string, unknown> | null>(null)
  const [training, setTraining] = useState(false)
  const [trainResult, setTrainResult] = useState<Record<string, unknown> | null>(null)
  const [calCounting, setCalCounting] = useState(false)
  const [countdown, setCountdown] = useState(30)

  // Load current status from API on mount
  useEffect(() => {
    fetch(`${API}/status`)
      .then(r => r.json())
      .then(d => {
        setStatus(d)
        setIp(d.esp32_ip)
        setPort(d.esp32_port)
        setMockMode(d.mock_mode)
        setMovThreshold(d.movement_threshold)
        setEmptyThreshold(d.empty_threshold)
        setGridOrder(d.grid_order)
      })
  }, [])

  // Poll calibration status every 1s when active
  useEffect(() => {
    if (!calCounting) return
    const interval = setInterval(async () => {
      const res = await fetch(`${API}/calibration/status`)
      const d = await res.json()
      setCalStatus(d)
      setCountdown(d.seconds_left ?? 0)
      if (!d.is_calibrating && d.seconds_left === 0) {
        setCalCounting(false)
        setCalPhase(null)
      }
    }, 1000)
    return () => clearInterval(interval)
  }, [calCounting])

  const saveSettings = async () => {
    await fetch(`${API}/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        esp32_ip: ip,
        esp32_port: port,
        mock_mode: mockMode,
        movement_threshold: movThreshold,
        empty_threshold: emptyThreshold,
        grid_order: gridOrder,
      })
    })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const tareFSR = async () => {
    await fetch(`${API}/tare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tare: true })
    })
    alert('Tare baseline recorded from current idle readings.')
  }

  const resetTare = async () => {
    await fetch(`${API}/tare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tare: false })
    })
    alert('Tare baseline reset to zero.')
  }

  const startCalPhase = async (label: Posture) => {
    setCalPhase(label)
    setCalCounting(true)
    setCountdown(30)
    await fetch(`${API}/calibration/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, duration_seconds: 30 })
    })
  }

  const trainModel = async () => {
    setTraining(true)
    const res = await fetch(`${API}/calibration/train`, { method: 'POST' })
    const d = await res.json()
    setTrainResult(d)
    setTraining(false)
  }

  const resetCalibration = async () => {
    if (!confirm('Reset calibration? This clears all recorded samples and the trained model.')) return
    await fetch(`${API}/calibration/reset`, { method: 'POST' })
    setCalStatus(null)
    setTrainResult(null)
    alert('Calibration reset. Rule-based classifier is now active.')
  }

  const counts = (calStatus as { collected_counts?: Record<string, number> } | null)?.collected_counts ?? {}

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" subtitle="Configure hardware, mock mode, calibration, and sensor mappings" />

      {/* Hardware / Mode */}
      <Card title="Connection and mode">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium text-sm text-slate-700 dark:text-slate-300">Mock mode</div>
              <div className="text-xs text-slate-400">When active, the app uses built-in simulated sensor data</div>
            </div>
            <button
              onClick={() => setMockMode(m => !m)}
              className={`relative w-11 h-6 rounded-full transition-colors ${mockMode ? 'bg-amber-400' : 'bg-slate-300 dark:bg-slate-600'}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${mockMode ? 'translate-x-5' : ''}`} />
            </button>
          </div>
          {!mockMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">ESP32 IP address</label>
                <input
                  type="text"
                  value={ip}
                  onChange={e => setIp(e.target.value)}
                  placeholder="192.168.4.1"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">WebSocket port</label>
                <input
                  type="number"
                  value={port}
                  onChange={e => setPort(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Detection thresholds */}
      <Card title="Detection thresholds">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Movement threshold (composite index)</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="10"
              value={movThreshold}
              onChange={e => setMovThreshold(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
            <span className="text-[11px] text-slate-400">Lower = more sensitive to small movements</span>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Empty pillow threshold (sum of FSRs)</label>
            <input
              type="number"
              step="10"
              min="0"
              max="2000"
              value={emptyThreshold}
              onChange={e => setEmptyThreshold(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
            <span className="text-[11px] text-slate-400">Below this sum, pillow is classified as empty</span>
          </div>
        </div>
      </Card>

      {/* FSR Tare */}
      <Card title="FSR pressure tare calibration" subtitle="Record a zero-load baseline to subtract sensor noise">
        <div className="flex gap-3">
          <button
            onClick={tareFSR}
            className="flex items-center gap-2 px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white text-sm font-semibold rounded-lg shadow transition-colors"
          >
            <Zap size={14} /> Tare now (record zero baseline)
          </button>
          <button
            onClick={resetTare}
            className="flex items-center gap-2 px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <RefreshCw size={14} /> Reset tare
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-2">Make sure the pillow is <strong>unloaded</strong> before clicking Tare.</p>
        {status && Array.isArray(status.tare_baseline) && (
          <div className="mt-3 font-mono text-xs text-slate-500 dark:text-slate-400">
            Current baseline: [{(status.tare_baseline as number[]).join(', ')}]
          </div>
        )}
      </Card>

      {/* ML Calibration Wizard */}
      <Card
        title="Position classifier — 30-second calibration wizard"
        subtitle="Lie in each posture for 30 s while the app records labeled samples, then train the Random Forest model"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {POSTURES.map(posture => {
              const count = counts[posture] ?? 0
              const isActive = calPhase === posture && calCounting
              return (
                <div key={posture} className="border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-center space-y-2">
                  <div className="font-semibold text-sm text-slate-700 dark:text-slate-200">{posture}</div>
                  <div className="text-xs text-slate-400">{count} samples</div>
                  {isActive ? (
                    <div className="text-lg font-bold text-sky-500 animate-pulse">{countdown}s</div>
                  ) : (
                    <button
                      disabled={calCounting}
                      onClick={() => startCalPhase(posture)}
                      className="w-full py-1.5 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-600 text-white disabled:opacity-40 transition-colors"
                    >
                      {count > 0 ? 'Re-record' : 'Record 30s'}
                    </button>
                  )}
                  {count > 5 && <Badge variant="success">✓ Ready</Badge>}
                </div>
              )
            })}
          </div>

          {/* Train button */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={trainModel}
              disabled={training || calCounting}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-semibold rounded-lg shadow transition-colors disabled:opacity-50"
            >
              {training ? <span className="animate-spin">⟳</span> : '🧠'} Train Random Forest model
            </button>
            <button
              onClick={resetCalibration}
              className="flex items-center gap-2 px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 text-sm rounded-lg hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 transition-colors"
            >
              <RefreshCw size={13} /> Reset calibration
            </button>
          </div>

          {/* Train result */}
          {trainResult && (
            <div className={`rounded-xl p-4 text-sm border ${(trainResult as { success?: boolean }).success ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800' : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800'}`}>
              {(trainResult as { success?: boolean }).success ? (
                <>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300 mb-2">
                    ✓ Model trained — Accuracy: {(trainResult as { accuracy?: number }).accuracy?.toFixed(1)}%
                  </div>
                  <div className="text-xs text-slate-500">
                    <strong>Confusion matrix</strong>
                    <div className="mt-1 overflow-x-auto">
                      <table className="text-xs border-collapse">
                        <tbody>
                          {Object.entries((trainResult as { confusion_matrix?: Record<string, Record<string, number>> }).confusion_matrix ?? {}).map(([actual, preds]) => (
                            <tr key={actual}>
                              <td className="pr-2 font-medium text-slate-600 dark:text-slate-400">{actual}</td>
                              {Object.values(preds).map((v, idx) => (
                                <td key={idx} className={`w-10 text-center py-0.5 px-1 ${v > 0 ? 'bg-sky-100 dark:bg-sky-900 text-sky-700 dark:text-sky-300' : 'text-slate-300 dark:text-slate-700'}`}>{v}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-red-700 dark:text-red-300">{(trainResult as { message?: string }).message}</div>
              )}
            </div>
          )}

          {/* Model status badge */}
          {status && (
            <div className="text-xs text-slate-400 flex items-center gap-2">
              Active classifier:
              <Badge variant={(status as { ai_model_trained?: boolean }).ai_model_trained ? 'success' : 'warn'}>
                {(status as { ai_model_trained?: boolean }).ai_model_trained ? '🤖 Random Forest' : '📐 Rule-based fallback'}
              </Badge>
            </div>
          )}
        </div>
      </Card>

      {/* Grid order mapper */}
      <Card title="FSR grid sensor mapping" headerRight={<Grid size={16} className="text-slate-400" />}
        subtitle="Configure the physical-to-display sensor index order for the 3×3 pressure heatmap">
        <GridMapper gridOrder={gridOrder} onChange={setGridOrder} />
      </Card>

      {/* Save button */}
      <div className="flex justify-end">
        <button
          onClick={saveSettings}
          className={`flex items-center gap-2 px-6 py-2.5 font-semibold text-sm rounded-xl shadow transition-all ${saved
            ? 'bg-emerald-500 text-white'
            : 'bg-sky-500 hover:bg-sky-600 text-white'}`}
        >
          <Save size={15} />
          {saved ? '✓ Saved!' : 'Save settings'}
        </button>
      </div>
    </div>
  )
}
