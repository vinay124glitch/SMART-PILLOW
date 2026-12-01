import { useEffect, useState } from 'react'
import { ModelCharts, type ModelComparison } from '../components/DatasetCharts'
import { MetricChip, PageHeader } from '../components/ui'

export default function PostureClassification() {
  const [result, setResult] = useState<ModelComparison | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function loadClassification() {
      try {
        const response = await fetch('/api/dataset/posture-classification', { signal: controller.signal })
        if (!response.ok) throw new Error('Classification request failed')
        setResult(await response.json())
      } catch {
        if (!controller.signal.aborted) setError(true)
      }
    }
    void loadClassification()
    return () => controller.abort()
  }, [])

  return (
    <div className="space-y-5">
      <PageHeader title="AI/ML Sleep Posture Classification"
        subtitle="Random Forest · 9 pressure sensors · 2 temperature sensors" />
      <p className="text-sm text-slate-500">
        Evaluates Back, Front, Left, and Right on the synthetic Smart Pillow dataset.
      </p>
      {error && <p role="alert">The classification results couldn’t be loaded. Refresh to try again.</p>}
      {!error && !result && <p role="status">Loading Random Forest results…</p>}
      {result && (
        <>
          <div className="flex flex-wrap gap-4">
            <MetricChip label="Synthetic readings" value={(result.training_rows + result.test_rows).toLocaleString()} />
            <MetricChip label="Held-out accuracy" value={(result.performance[0].accuracy * 100).toFixed(1)} unit="%" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <ModelCharts comparison={result} chronological />
          </div>
        </>
      )}
    </div>
  )
}
