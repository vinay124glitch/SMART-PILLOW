import React from 'react'
import { Info } from 'lucide-react'

export function DisclaimerFooter() {
  return (
    <footer className="border-t border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 px-4 py-4 text-center">
      <p className="text-xs text-slate-600 dark:text-slate-400 max-w-4xl mx-auto leading-relaxed flex items-center justify-center gap-2 flex-wrap">
        <Info size={14} className="text-sky-600 dark:text-sky-400 flex-shrink-0" />
        <span>
          <strong>Informational Wellness Notice:</strong> EEG brainwave readings are informational only and are{' '}
          <strong>not a medical diagnosis</strong>. The Smart Pillow does not diagnose, treat, prevent, or guarantee
          any sleep or health outcomes. Consult a qualified healthcare professional for medical advice.
        </span>
      </p>
    </footer>
  )
}

export function DisclaimerBanner({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
        <Info size={14} className="text-sky-600 dark:text-sky-400 flex-shrink-0" />
        <span>
          <strong>Informational wellness only:</strong> EEG brainwave readings are not a medical diagnosis and do not guarantee sleep outcomes.
        </span>
      </div>
    )
  }
  return (
    <div className="rounded-2xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800 px-4 py-3.5 text-sm text-slate-700 dark:text-slate-300 flex items-start gap-3">
      <Info size={18} className="text-sky-600 dark:text-sky-400 flex-shrink-0 mt-0.5" />
      <p className="leading-relaxed">
        <strong>Informational Sleep Wellness Notice:</strong> EEG brainwave readings shown on this platform are for
        personal wellness awareness and educational demonstration only. They are <strong>not a medical diagnosis</strong>,
        and the Smart Pillow is not intended to diagnose, treat, or guarantee sleep outcomes.
      </p>
    </div>
  )
}
