import React, { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts'
import { Card, PageHeader, Badge } from '../components/ui'
import { DisclaimerBanner } from '../components/Disclaimer'
import { Download, ArrowLeft } from 'lucide-react'
import type { SessionDetail } from '../types'

const API = 'http://localhost:8000/api'

const POSITION_COLORS: Record<string, string> = {
  Back: '#0ea5e9', Left: '#8b5cf6', Right: '#6366f1', Empty: '#94a3b8'
}

function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

export default function ReportsPage() {
  const { id } = useParams<{ id: string }>()
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [formula, setFormula] = useState<Record<string, unknown> | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessions, setSessions] = useState<SessionDetail['session'][]>([])

  useEffect(() => {
    if (!id) {
      fetch(`${API}/sessions`).then(r => r.json()).then(data => {
        setSessions(data)
        setLoading(false)
      })
    } else {
      Promise.all([
        fetch(`${API}/sessions/${id}`).then(r => r.json()),
        fetch(`${API}/sleep-score/formula`).then(r => r.json())
      ]).then(([d, f]) => {
        setDetail(d)
        setFormula(f)
        setLoading(false)
      })
    }
  }, [id])

  if (!id) {
    return (
      <div className="space-y-5">
        <PageHeader title="Reports" subtitle="Select a session to view its full report" />
        {loading ? (
          <div className="text-sm text-slate-400 animate-pulse">Loading sessions…</div>
        ) : sessions.length === 0 ? (
          <Card><p className="text-sm text-slate-400">No sessions recorded yet. Start one from the Sleep session page.</p></Card>
        ) : (
          <div className="space-y-3">
            {sessions.map((s: SessionDetail['session']) => (
              <Link key={s.id} to={`/reports/${s.id}`}>
                <Card className="hover:border-sky-400 transition-colors cursor-pointer">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{s.name || s.id}</div>
                      <div className="text-xs text-slate-400">{s.start_time ? new Date(s.start_time).toLocaleString() : '—'}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="info">{formatDuration(s.duration_seconds)}</Badge>
                      <Badge variant={s.sleep_score >= 70 ? 'success' : s.sleep_score >= 45 ? 'warn' : 'error'}>
                        {s.sleep_score.toFixed(0)}/100
                      </Badge>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (loading) return <div className="text-sm text-slate-400 animate-pulse p-6">Loading report…</div>
  if (!detail) return <div className="text-sm text-red-500 p-6">Session not found.</div>

  const { session, samples } = detail
  const scoreData = samples.map(s => ({ t: s.relative_seconds, score: s.running_score }))

  const positionMap: Record<string, number> = { Back: 0, Left: 0, Right: 0, Empty: 0 }
  positionMap.Back = session.back_seconds
  positionMap.Left = session.left_seconds
  positionMap.Right = session.right_seconds
  positionMap.Empty = session.empty_seconds
  const pieData = Object.entries(positionMap)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value }))

  const eegData = samples.filter((_, i) => i % 10 === 0).map(s => ({
    t: s.relative_seconds,
    delta: parseFloat(s.delta_power.toFixed(3)),
    alpha: parseFloat(s.alpha_power.toFixed(3)),
    beta: parseFloat(s.beta_power.toFixed(3)),
  }))

  const weights = formula?.weights_with_eeg as Record<string, number> | undefined

  return (
    <div className="space-y-5">
      <PageHeader title={session.name || 'Session report'} subtitle={session.start_time ? new Date(session.start_time).toLocaleString() : ''}>
        <Link to="/reports" className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
          <ArrowLeft size={14} /> All reports
        </Link>
        <a
          href={`${API}/sessions/${session.id}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-500 hover:bg-sky-600 text-white text-sm font-semibold rounded-lg shadow transition-colors"
        >
          <Download size={14} /> Export PDF
        </a>
        <a
          href={`${API}/sessions/${session.id}/csv`}
          className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <Download size={14} /> CSV
        </a>
      </PageHeader>

      <DisclaimerBanner compact />

      {/* Score hero */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Sleep score', value: `${session.sleep_score.toFixed(1)}/100`, accent: true },
          { label: 'Duration', value: formatDuration(session.duration_seconds) },
          { label: 'Dominant posture', value: session.dominant_position },
          { label: 'Movements', value: String(session.movement_count) },
          { label: 'Position changes', value: String(session.position_changes) },
        ].map(({ label, value, accent }) => (
          <Card key={label}>
            <div className="text-xs text-slate-400 mb-1">{label}</div>
            <div className={`text-xl font-bold ${accent ? 'text-sky-600 dark:text-sky-400' : 'text-slate-800 dark:text-slate-200'}`}>{value}</div>
          </Card>
        ))}
      </div>

      {/* Running score chart */}
      {scoreData.length > 0 && (
        <Card title="Running sleep score over time" subtitle="Sliding window calculation every second">
          <ResponsiveContainer width="100%" height={160} minWidth={0}>
            <LineChart data={scoreData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="t" tickFormatter={v => `${Math.floor(v / 60)}m`} tick={{ fontSize: 9 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 9 }} width={30} />
              <Tooltip formatter={(v: number) => v.toFixed(1)} />
              <Line type="monotone" dataKey="score" stroke="#0ea5e9" dot={false} strokeWidth={2} name="Score" />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      {/* Posture pie + position timeline */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card title="Posture distribution">
          <ResponsiveContainer width="100%" height={200} minWidth={0}>
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                {pieData.map((entry, idx) => (
                  <Cell key={idx} fill={POSITION_COLORS[entry.name] ?? '#94a3b8'} />
                ))}
              </Pie>
              <Tooltip formatter={(v: number) => formatDuration(v)} />
            </PieChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Stability metrics">
          <div className="space-y-3">
            {[
              { label: 'Pressure stability', value: session.pressure_stability, color: '#0ea5e9' },
              { label: 'Temperature stability', value: session.temp_stability, color: '#10b981' },
            ].map(({ label, value, color }) => (
              <div key={label}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{label}</span>
                  <span className="font-semibold" style={{ color }}>{value?.toFixed(1) ?? '—'}/100</span>
                </div>
                <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${value ?? 0}%`, backgroundColor: color }} />
                </div>
              </div>
            ))}
            <div className="pt-2 grid grid-cols-2 gap-2 text-xs text-slate-500">
              <span>Avg contact temp: <strong className="text-slate-700 dark:text-slate-300">{session.avg_temp1?.toFixed(1)} °C</strong></span>
              <span>Avg ambient temp: <strong className="text-slate-700 dark:text-slate-300">{session.avg_temp2?.toFixed(1)} °C</strong></span>
              <span>Avg contact hum: <strong className="text-slate-700 dark:text-slate-300">{session.avg_hum1?.toFixed(0)} %</strong></span>
              <span>Avg ambient hum: <strong className="text-slate-700 dark:text-slate-300">{session.avg_hum2?.toFixed(0)} %</strong></span>
            </div>
          </div>
        </Card>
      </div>

      {/* EEG band powers over session */}
      {eegData.length > 1 && (
        <Card title="EEG band powers over session" subtitle="Experimental — not for clinical use">
          <ResponsiveContainer width="100%" height={180} minWidth={0}>
            <LineChart data={eegData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="t" tickFormatter={v => `${Math.floor(v / 60)}m`} tick={{ fontSize: 9 }} />
              <YAxis hide />
              <Tooltip contentStyle={{ fontSize: 11 }} />
              <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="delta" stroke="#6366f1" dot={false} name="Delta" strokeWidth={1.5} />
              <Line type="monotone" dataKey="alpha" stroke="#0ea5e9" dot={false} name="Alpha" strokeWidth={1.5} />
              <Line type="monotone" dataKey="beta" stroke="#f59e0b" dot={false} name="Beta" strokeWidth={1.5} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      {/* Formula Breakdown */}
      <Card title="Experimental sleep score formula" subtitle="Full mathematical breakdown">
        <div className="font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-4 text-sky-700 dark:text-sky-400 leading-relaxed mb-4">
          <div className="mb-2 font-semibold">Sleep Score = Σ(wᵢ × Sᵢ)</div>
          {formula && weights && Object.entries(weights).map(([k, w]) => (
            <div key={k}>w_{k} = {(w as number).toFixed(2)}</div>
          ))}
          <div className="mt-3 border-t border-slate-200 dark:border-slate-700 pt-2">
            <div>S_movement = max(0, 100 − 350 × (movement_seconds / duration_seconds))</div>
            <div>S_position = max(10, 100 − 5.5 × (turns_per_hour − 4))</div>
            <div>S_pressure = max(10, 100 − 220 × CV_pressure)</div>
            <div>S_temp = max(25, 100 − 30 × std(temp1_readings))</div>
            <div>S_eeg = 25 + 75 × (Σδ / (Σδ + Σβ))</div>
          </div>
        </div>
        <div className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 rounded-lg px-3 py-2">
          {formula?.disclaimer as string}
        </div>
      </Card>
    </div>
  )
}
