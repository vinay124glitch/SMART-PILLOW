import React from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { Clock } from 'lucide-react'

export interface BrainwavePoint {
  time: string
  alpha: number
  beta: number
  gamma: number
  alphaRel: number
  betaRel: number
  gammaRel: number
}

interface BandConfig {
  key: 'alpha' | 'beta' | 'gamma'
  relKey: 'alphaRel' | 'betaRel' | 'gammaRel'
  title: string
  range: string
  stroke: string
  fillStart: string
  fillEnd: string
  badgeBg: string
  badgeText: string
  dotBg: string
  description: string
}

export const BRAINWAVE_BANDS: BandConfig[] = [
  {
    key: 'alpha',
    relKey: 'alphaRel',
    title: 'Alpha Brainwaves',
    range: '8–13 Hz',
    stroke: '#0284c7',
    fillStart: '#38bdf8',
    fillEnd: '#e0f2fe',
    badgeBg: 'bg-sky-50 border-sky-200 dark:bg-sky-950/50 dark:border-sky-800',
    badgeText: 'text-sky-700 dark:text-sky-300',
    dotBg: 'bg-sky-500',
    description:
      'Alpha brainwaves (8–13 Hz) reflect calm wakefulness and gentle mental relaxation—often rising when you close your eyes and settle onto the pillow.',
  },
  {
    key: 'beta',
    relKey: 'betaRel',
    title: 'Beta Brainwaves',
    range: '13–30 Hz',
    stroke: '#7c3aed',
    fillStart: '#a78bfa',
    fillEnd: '#ede9fe',
    badgeBg: 'bg-violet-50 border-violet-200 dark:bg-violet-950/50 dark:border-violet-800',
    badgeText: 'text-violet-700 dark:text-violet-300',
    dotBg: 'bg-violet-500',
    description:
      'Beta brainwaves (13–30 Hz) are associated with active thought, daytime focus, and light alertness; lower levels typically accompany winding down for sleep.',
  },
  {
    key: 'gamma',
    relKey: 'gammaRel',
    title: 'Gamma Brainwaves',
    range: '~30–100 Hz',
    stroke: '#0d9488',
    fillStart: '#2dd4bf',
    fillEnd: '#ccfbf1',
    badgeBg: 'bg-teal-50 border-teal-200 dark:bg-teal-950/50 dark:border-teal-800',
    badgeText: 'text-teal-700 dark:text-teal-300',
    dotBg: 'bg-teal-500',
    description:
      'Gamma brainwaves (approximately 30–100 Hz) represent high-frequency neural activity linked to sensory integration and brief periods of heightened processing.',
  },
]

interface BrainwaveGraphsProps {
  history: BrainwavePoint[]
  hasStream: boolean
  isSampleData: boolean
  paused?: boolean
}

export function BrainwaveGraphs({
  history,
  hasStream,
  isSampleData,
  paused = false,
}: BrainwaveGraphsProps) {
  const latest = history.length > 0 ? history[history.length - 1] : null

  return (
    <div className="space-y-5">
      {BRAINWAVE_BANDS.map((band) => {
        const latestPower = latest ? latest[band.key] : null
        const latestRel = latest ? latest[band.relKey] : null
        const gradId = `bw-grad-${band.key}`

        return (
          <section
            key={band.key}
            aria-label={`${band.title} real-time graph`}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_16px_-4px_rgba(15,23,42,0.06)] overflow-hidden"
          >
            {/* Card Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <span className={`mt-1 sm:mt-0 w-3 h-3 rounded-full flex-shrink-0 ${band.dotBg}`} />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-base">
                      {band.title}
                    </h3>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${band.badgeBg} ${band.badgeText}`}
                    >
                      {band.range}
                    </span>
                    {isSampleData && hasStream && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                        Sample data
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Real-time spectral band power (µV²/Hz) over time
                  </p>
                </div>
              </div>

              {/* Latest Reading & Timestamp */}
              <div className="flex items-center gap-4 sm:text-right">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                    Latest reading
                  </div>
                  <div className="flex items-baseline gap-2 sm:justify-end">
                    <span className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {latestPower !== null ? latestPower.toFixed(1) : '—'}
                    </span>
                    <span className="text-xs font-medium text-slate-500">µV²/Hz</span>
                    {latestRel !== null && (
                      <span className={`text-xs font-semibold ${band.badgeText}`}>
                        ({latestRel.toFixed(1)}%)
                      </span>
                    )}
                  </div>
                </div>
                <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-400 border-l border-slate-100 dark:border-slate-800 pl-4">
                  <Clock size={13} />
                  <span className="tabular-nums">{latest ? latest.time : 'No signal'}</span>
                </div>
              </div>
            </div>

            {/* Chart Body */}
            <div className="px-4 sm:px-6 pt-5 pb-3">
              {hasStream && history.length > 1 ? (
                <div className="w-full h-56">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <AreaChart
                      data={history}
                      margin={{ top: 8, right: 16, left: 6, bottom: 8 }}
                    >
                      <defs>
                        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={band.fillStart} stopOpacity={0.35} />
                          <stop offset="95%" stopColor={band.fillEnd} stopOpacity={0.04} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="time"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickLine={false}
                        axisLine={{ stroke: '#cbd5e1' }}
                        minTickGap={28}
                        label={{
                          value: 'Time (HH:MM:SS)',
                          position: 'insideBottomRight',
                          offset: -4,
                          fontSize: 10,
                          fill: '#94a3b8',
                        }}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickLine={false}
                        axisLine={{ stroke: '#cbd5e1' }}
                        width={58}
                        tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(0))}
                        label={{
                          value: 'Power (µV²/Hz)',
                          angle: -90,
                          position: 'insideLeft',
                          style: { textAnchor: 'middle', fontSize: 11, fill: '#64748b' },
                        }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          borderColor: '#e2e8f0',
                          borderRadius: '0.75rem',
                          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.08)',
                          fontSize: '12px',
                          color: '#0f172a',
                        }}
                        labelStyle={{ fontWeight: 600, color: '#334155', marginBottom: '4px' }}
                        formatter={(value: number, _name: string, item: { payload?: BrainwavePoint }) => {
                          const rel = item.payload ? item.payload[band.relKey] : null
                          return [
                            `${value.toFixed(2)} µV²/Hz${rel !== null ? ` (${rel.toFixed(1)}% share)` : ''}`,
                            `${band.title} (${band.range})`,
                          ]
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey={band.key}
                        stroke={band.stroke}
                        strokeWidth={2.4}
                        fill={`url(#${gradId})`}
                        isAnimationActive={false}
                        activeDot={{ r: 4, strokeWidth: 2, stroke: '#ffffff', fill: band.stroke }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-52 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col items-center justify-center text-center px-4">
                  <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
                    {!hasStream
                      ? 'Not connected — no EEG brainwave signal detected'
                      : paused
                      ? 'Graph stream paused'
                      : 'Collecting initial brainwave samples…'}
                  </div>
                  <p className="text-xs text-slate-400 mt-1 max-w-md">
                    {!hasStream
                      ? `Connect your Smart Pillow ESP32 sensor or enable Sample Data Preview to observe live ${band.title.toLowerCase()} (${band.range}).`
                      : `Waiting for at least two 1-second packets to plot ${band.title.toLowerCase()}.`}
                  </p>
                </div>
              )}
            </div>

            {/* Band Explanation Footer */}
            <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <p className="leading-relaxed">{band.description}</p>
              <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap">
                Band: {band.range} · Unit: µV²/Hz
              </span>
            </div>
          </section>
        )
      })}
    </div>
  )
}
