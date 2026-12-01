import React, { useState } from 'react'
import { useWS } from '../context/WSContext'
import { Card, PageHeader, Badge } from '../components/ui'
import { Play, Square, Clock, Activity, RotateCcw } from 'lucide-react'

const API = 'http://localhost:8000/api'

function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}h ${m}m ${s}s`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

const POSITION_COLORS: Record<string, string> = {
  Back: '#0ea5e9',
  Left: '#8b5cf6',
  Right: '#6366f1',
  Empty: '#94a3b8',
}

export default function SessionPage() {
  const { data } = useWS()
  const [loading, setLoading] = useState(false)
  const [sessionName, setSessionName] = useState('Sleep Session')
  const [result, setResult] = useState<Record<string, unknown> | null>(null)

  const session = data?.session
  const isActive = session?.active ?? false

  const startSession = async () => {
    setLoading(true)
    setResult(null)
    try {
      const res = await fetch(`${API}/sessions/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: sessionName })
      })
      await res.json()
    } catch (e) {
      console.error(e)
    }
    setLoading(false)
  }

  const stopSession = async () => {
    setLoading(true)
    try {
      const res = await fetch(`${API}/sessions/stop`, { method: 'POST' })
      const json = await res.json()
      setResult(json)
    } catch (e) {
      console.error(e)
    }
    setLoading(false)
  }

  const posDurations = session?.position_durations ?? {}
  const totalSecs = Object.values(posDurations).reduce((a, b) => a + b, 0)

  return (
    <div className="space-y-5">
      <PageHeader title="Sleep session" subtitle="Record and analyze a sleep session" />

      {/* Controls */}
      <Card title="Session control">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
          <div className="flex-1">
            <label className="block text-xs text-slate-500 mb-1">Session name</label>
            <input
              type="text"
              value={sessionName}
              onChange={e => setSessionName(e.target.value)}
              disabled={isActive}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-50"
            />
          </div>
          {!isActive ? (
            <button
              onClick={startSession}
              disabled={loading}
              className="flex items-center gap-2 px-5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold rounded-lg shadow transition-colors disabled:opacity-50"
            >
              <Play size={15} /> Start recording
            </button>
          ) : (
            <button
              onClick={stopSession}
              disabled={loading}
              className="flex items-center gap-2 px-5 py-2 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold rounded-lg shadow transition-colors disabled:opacity-50"
            >
              <Square size={15} /> Stop session
            </button>
          )}
        </div>

        {isActive && (
          <div className="mt-4 flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Recording: <strong>{sessionName}</strong>
          </div>
        )}
      </Card>

      {/* Live stats if active */}
      {isActive && session && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <div className="flex items-center gap-2 text-sky-500 mb-2"><Clock size={14} /><span className="text-xs text-slate-500">Duration</span></div>
            <span className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              {formatDuration(session.duration_seconds ?? 0)}
            </span>
          </Card>
          <Card>
            <div className="flex items-center gap-2 text-orange-500 mb-2"><Activity size={14} /><span className="text-xs text-slate-500">Movements</span></div>
            <span className="text-2xl font-bold text-slate-800 dark:text-slate-100">{session.movement_count ?? 0}</span>
          </Card>
          <Card>
            <div className="flex items-center gap-2 text-violet-500 mb-2"><RotateCcw size={14} /><span className="text-xs text-slate-500">Position changes</span></div>
            <span className="text-2xl font-bold text-slate-800 dark:text-slate-100">{session.position_changes ?? 0}</span>
          </Card>
          <Card>
            <div className="text-xs text-slate-500 mb-2">Current posture</div>
            <Badge variant="info">{data?.posture?.position ?? 'Unknown'}</Badge>
          </Card>
        </div>
      )}

      {/* Posture bar timeline */}
      {isActive && totalSecs > 0 && (
        <Card title="Posture timeline" subtitle="Distribution over session">
          <div className="flex h-10 rounded-lg overflow-hidden gap-0.5">
            {(['Back', 'Left', 'Right', 'Empty'] as const).map(pos => {
              const secs = posDurations[pos] ?? 0
              const pct = (secs / totalSecs) * 100
              if (pct < 1) return null
              return (
                <div
                  key={pos}
                  className="flex items-center justify-center transition-all duration-700"
                  style={{ width: `${pct}%`, backgroundColor: POSITION_COLORS[pos] }}
                  title={`${pos}: ${formatDuration(secs)} (${pct.toFixed(0)}%)`}
                >
                  <span className="text-white text-xs font-semibold truncate px-1">{pct > 10 ? pos : ''}</span>
                </div>
              )
            })}
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2 text-center">
            {(['Back', 'Left', 'Right', 'Empty'] as const).map(pos => (
              <div key={pos} className="text-xs">
                <div className="font-semibold" style={{ color: POSITION_COLORS[pos] }}>{pos}</div>
                <div className="text-slate-500">{formatDuration(posDurations[pos] ?? 0)}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Result after stop */}
      {result && (
        <Card title="Session complete" subtitle="Summary of recorded session">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            {[
              { label: 'Session ID', value: String(result.session_id ?? '') },
              { label: 'Duration', value: formatDuration(Number(result.duration_seconds ?? 0)) },
              { label: 'Sleep score', value: `${Number(result.sleep_score ?? 0).toFixed(1)} / 100` },
              { label: 'Dominant posture', value: String(result.dominant_position ?? '') },
              { label: 'Movement events', value: String(result.movement_count ?? 0) },
              { label: 'Position changes', value: String(result.position_changes ?? 0) },
            ].map(({ label, value }) => (
              <div key={label} className="flex flex-col gap-0.5">
                <span className="text-xs text-slate-400">{label}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{value}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 text-xs text-slate-400">
            Visit the <strong>History</strong> page to view full details and export PDF / CSV.
          </div>
        </Card>
      )}
    </div>
  )
}
