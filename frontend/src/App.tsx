import React from 'react'
import { Routes, Route } from 'react-router-dom'
import { WSProvider } from './context/WSContext'
import { ThemeProvider } from './context/ThemeContext'
import { Sidebar, MobileNav } from './components/Navigation'
import { StatusBar } from './components/StatusBar'
import { DisclaimerFooter } from './components/Disclaimer'

import Dashboard from './pages/Dashboard'
import SessionPage from './pages/Session'
import EEGPage from './pages/EEG'
import ReportsPage from './pages/Reports'
import HistoryPage from './pages/History'
import SettingsPage from './pages/Settings'
import PostureClassification from './pages/PostureClassification'

export default function App() {
  return (
    <ThemeProvider>
      <WSProvider>
        <div className="flex min-h-screen bg-[#f6f8fc] dark:bg-slate-950">
          <Sidebar />
          <div className="flex-1 flex flex-col min-w-0">
            <StatusBar />
            <main className="flex-1 px-4 py-6 max-w-7xl mx-auto w-full pb-20 md:pb-6">
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/session" element={<SessionPage />} />
                <Route path="/eeg" element={<EEGPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/reports/:id" element={<ReportsPage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/aiml" element={<PostureClassification />} />
              </Routes>
            </main>
            <DisclaimerFooter />
          </div>
        </div>
        <MobileNav />
      </WSProvider>
    </ThemeProvider>
  )
}
