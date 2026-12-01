import React from 'react'

interface CardProps {
  title?: string
  subtitle?: string
  children: React.ReactNode
  className?: string
  headerRight?: React.ReactNode
}

export function Card({ title, subtitle, children, className = '', headerRight }: CardProps) {
  return (
    <div className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_14px_-4px_rgba(15,23,42,0.06)] overflow-hidden ${className}`}>
      {(title || headerRight) && (
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm leading-tight">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>}
          </div>
          {headerRight && <div className="flex-shrink-0">{headerRight}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  )
}

interface MetricChipProps {
  label: string
  value: string | number
  unit?: string
  accent?: boolean
  status?: 'good' | 'warn' | 'bad' | 'neutral'
}

export function MetricChip({ label, value, unit, accent, status }: MetricChipProps) {
  const statusColor = {
    good: 'text-emerald-600 dark:text-emerald-400',
    warn: 'text-amber-600 dark:text-amber-400',
    bad: 'text-red-600 dark:text-red-400',
    neutral: 'text-slate-800 dark:text-slate-200',
  }

  const color = status ? statusColor[status] : accent ? 'text-sky-600 dark:text-sky-400' : 'text-slate-800 dark:text-slate-200'

  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`text-xl font-bold leading-none ${color}`}>
        {value}
        {unit && <span className="text-xs font-normal ml-0.5 text-slate-400">{unit}</span>}
      </span>
    </div>
  )
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  )
}

export function Badge({ children, variant = 'default' }: { children: React.ReactNode; variant?: 'default' | 'success' | 'warn' | 'error' | 'info' }) {
  const variants = {
    default: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
    success: 'bg-emerald-50 border border-emerald-200 dark:bg-emerald-900/40 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300',
    warn: 'bg-amber-50 border border-amber-200 dark:bg-amber-900/40 dark:border-amber-800 text-amber-800 dark:text-amber-300',
    error: 'bg-rose-50 border border-rose-200 dark:bg-rose-900/40 dark:border-rose-800 text-rose-700 dark:text-rose-300',
    info: 'bg-sky-50 border border-sky-200 dark:bg-sky-900/40 dark:border-sky-800 text-sky-700 dark:text-sky-300',
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${variants[variant]}`}>
      {children}
    </span>
  )
}
