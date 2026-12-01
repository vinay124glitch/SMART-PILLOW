import React from 'react'
import { Wifi, WifiOff, Radio, FlaskConical } from 'lucide-react'
import { useWS } from '../context/WSContext'

export function StatusBar() {
  const { data, wsStatus, localSampleActive, lastUpdated } = useWS()

  const isStreamOpen = wsStatus === 'open' || localSampleActive
  const sysStatus = data?.system?.status ?? (localSampleActive ? 'mock' : 'disconnected')
  const isSample = localSampleActive || (isStreamOpen && (data?.system?.mock_mode ?? false))
  const isHardwareConnected = isStreamOpen && sysStatus === 'connected' && !isSample
  const hasTelemetry = Boolean(data && data.type === 'pillow_update' && isStreamOpen)

  const monitoringLabel = isHardwareConnected
    ? 'Monitoring'
    : isSample && hasTelemetry
    ? 'Monitoring (Sample)'
    : 'Not connected'

  const monitoringClasses = isHardwareConnected
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
    : isSample && hasTelemetry
    ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
    : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'

  const dotColor = isHardwareConnected
    ? 'bg-emerald-500'
    : isSample && hasTelemetry
    ? 'bg-sky-500'
    : 'bg-slate-400'

  return (
    <header className="sticky top-0 z-10 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Mobile brand */}
        <div className="flex items-center gap-2 md:hidden">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-100 to-violet-100 text-sky-600 text-sm font-bold">
            SP
          </span>
          <span className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
            Smart Pillow
          </span>
        </div>

        {/* Connection & Monitoring Status Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Prominent Monitoring Status */}
          <span
            className={`inline-flex items-center gap-2 text-xs font-semibold px-3 py-1 rounded-full border ${monitoringClasses}`}
          >
            <span className={`w-2 h-2 rounded-full ${dotColor} ${hasTelemetry ? 'animate-pulse' : ''}`} />
            {monitoringLabel}
          </span>

          {/* Pillow Connection */}
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${
              isHardwareConnected
                ? 'bg-emerald-50/70 text-emerald-700 border-emerald-200'
                : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
            }`}
          >
            {isHardwareConnected ? <Wifi size={13} className="text-emerald-600" /> : <WifiOff size={13} className="text-slate-400" />}
            {isHardwareConnected
              ? `Pillow Connected (${data?.system?.esp32_ip ?? 'ESP32'})`
              : isSample
              ? 'Pillow: Simulated Mode'
              : 'Pillow: Not connected'}
          </span>

          {/* Sensor Data Indicator */}
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-slate-50 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
            <Radio size={13} className={hasTelemetry ? 'text-violet-500' : 'text-slate-400'} />
            {hasTelemetry
              ? isSample
                ? 'Receiving Sample EEG (250 Hz)'
                : `Receiving Sensor Data (${data?.eeg?.fs?.toFixed(0) ?? 250} Hz)`
              : 'No Sensor Signal'}
          </span>

          {/* Explicit Sample / Simulated Data Badge */}
          {isSample && hasTelemetry && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800 px-2.5 py-1 rounded-full">
              <FlaskConical size={12} />
              Sample / Simulated Data
            </span>
          )}
        </div>

        {/* Last Timestamp */}
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          {lastUpdated && hasTelemetry ? (
            <span>
              Updated <strong className="font-medium text-slate-700 dark:text-slate-200">{lastUpdated.toLocaleTimeString()}</strong>
            </span>
          ) : (
            <span>Awaiting sensor stream</span>
          )}
        </div>
      </div>
    </header>
  )
}
