import React from 'react'
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard, BedDouble, Activity,
  FileText, History, Settings, Moon, Sun, Cpu
} from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { useWS } from '../context/WSContext'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/eeg', label: 'Brainwave Lab', icon: Activity },
  { to: '/aiml', label: 'AI/ML Posture', icon: Cpu },
  { to: '/session', label: 'Sleep Session', icon: BedDouble },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function Sidebar() {
  const { theme, toggleTheme } = useTheme()
  const { data, localSampleActive, wsStatus } = useWS()
  const isSample = localSampleActive || (wsStatus === 'open' && (data?.system?.mock_mode ?? false))

  return (
    <aside className="hidden md:flex flex-col w-60 min-h-screen bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 z-10">
      {/* Brand */}
      <div className="px-5 py-5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-violet-500 flex items-center justify-center text-white shadow-sm">
            <Moon size={18} />
          </div>
          <div>
            <div className="font-bold text-slate-900 dark:text-slate-100 leading-tight text-sm">
              Smart Pillow
            </div>
            <div className="text-[11px] font-medium text-slate-400">
              EEG Brainwave Wellness
            </div>
          </div>
        </div>
        {isSample && (
          <div className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-800 px-2.5 py-1 rounded-full">
            Sample / Simulated Mode
          </div>
        )}
      </div>

      {/* Nav links */}
      <nav className="flex-1 py-4 space-y-1 px-3" aria-label="Main navigation">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-sky-50 to-violet-50 dark:from-sky-900/30 dark:to-violet-900/20 text-sky-700 dark:text-sky-300 font-semibold border border-sky-100 dark:border-sky-800/60'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-200'
              }`
            }
          >
            <Icon size={17} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Theme toggle */}
      <div className="px-4 py-4 border-t border-slate-100 dark:border-slate-800">
        <button
          onClick={toggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <span className="flex items-center gap-2">
            {theme === 'dark' ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-violet-500" />}
            {theme === 'dark' ? 'Switch to Light Theme' : 'Light Theme Active'}
          </span>
        </button>
      </div>
    </aside>
  )
}

export function MobileNav() {
  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 z-20 flex justify-around py-2 px-1"
      aria-label="Mobile navigation"
    >
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          aria-label={label}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 px-1 py-1 text-[10px] font-medium rounded-lg transition-colors ${
              isActive ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`
          }
        >
          <Icon size={18} />
          <span>{label.split(' ')[0]}</span>
        </NavLink>
      ))}
    </nav>
  )
}
