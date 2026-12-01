import React, { useEffect, useState } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'
import { Link } from 'react-router-dom'
import { Card, PageHeader, Badge } from '../components/ui'
import { Trash2, Download, FileText } from 'lucide-react'
import type { SessionRecord } from '../types'

const API = 'http://localhost:8000/api'

function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m ${sec % 60}s`
}

export default function HistoryPage() {
  const [sessions, setSessions] = useState<SessionRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState<string | null>(null)

  const loadSessions = () => {
    setLoading(true)
    fetch(`${API}/sessions`)
      .then(r => r.json())
      .then(data => { setSessions(data); setLoading(false) })
      .catch(() => setLoading(false))
  }

  useEffect(() => { loadSessions() }, [])

  const deleteSession = async (id: string) => {
    if (!confirm('Delete this session? This cannot be undone.')) return
    setDeleting(id)
    await fetch(`${API}/sessions/${id}`, { method: 'DELETE' })
    setSessions(prev => prev.filter(s => s.id !== id))
    setDeleting(null)
  }

  // Trend chart data
  const trendData = [...sessions]
    .reverse()
    .slice(-20)
    .map(s => ({
      name: s.start_time ? new Date(s.start_time).toLocaleDateString('en', { month: 'short', day: 'numeric' }) : '?',
      score: parseFloat(s.sleep_score.toFixed(1)),
      duration: Math.round(s.duration_seconds / 60),
    }))

  return (
    <div className="space-y-5">
      <PageHeader title="History" subtitle="Past sleep sessions with trend analysis" />

      {/* Trend chart */}
      {trendData.length > 1 && (
        <Card title="Sleep score trend" subtitle="Most recent 20 sessions">
          <ResponsiveContainer width="100%" height={160} minWidth={0}>
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" tick={{ fontSize: 9 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 9 }} width={30} />
              <Tooltip />
              <Line type="monotone" dataKey="score" stroke="#0ea5e9" dot={{ r: 3, fill: '#0ea5e9' }} strokeWidth={2} name="Score" />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      {/* Session list */}
      <Card title="All sessions">
        {loading ? (
          <div className="text-sm text-slate-400 animate-pulse">Loading…</div>
        ) : sessions.length === 0 ? (
          <div className="text-sm text-slate-400">No sessions recorded yet. Start one from the Sleep session page.</div>
        ) : (
          <div className="space-y-2">
            {sessions.map(s => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-sky-200 dark:hover:border-sky-800 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-800 dark:text-slate-200 text-sm truncate">
                    {s.name || s.id}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-1">
                    <span className="text-xs text-slate-400">
                      {s.start_time ? new Date(s.start_time).toLocaleString() : '—'}
                    </span>
                    <Badge variant="default">{formatDuration(s.duration_seconds)}</Badge>
                    <Badge variant={s.sleep_score >= 70 ? 'success' : s.sleep_score >= 45 ? 'warn' : 'error'}>
                      Score: {s.sleep_score.toFixed(0)}
                    </Badge>
                    <Badge variant="default">{s.dominant_position}</Badge>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <Link
                    to={`/reports/${s.id}`}
                    className="p-2 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950 text-sky-500 transition-colors"
                    title="View report"
                  >
                    <FileText size={15} />
                  </Link>
                  <a
                    href={`${API}/sessions/${s.id}/csv`}
                    className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors"
                    title="Download CSV"
                  >
                    <Download size={15} />
                  </a>
                  <button
                    onClick={() => deleteSession(s.id)}
                    disabled={deleting === s.id}
                    className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950 text-red-400 hover:text-red-600 transition-colors disabled:opacity-50"
                    title="Delete session"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
