import { memo, useMemo, useState } from 'react'
import {
  Bar, BarChart, Brush, CartesianGrid, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { Card } from './ui'

export interface ModelComparison {
  features: string[]
  labels: string[]
  training_rows: number
  test_rows: number
  performance: { name: string; accuracy: number; precision: number; recall: number; f1: number; matrix: number[][] }[]
  importance: { feature: string; importance: number }[]
}

interface ChartSample {
  time: number
  pressure: (number | null)[]
  temperatures: (number | null)[]
  accel: number[]
  gyro: number[]
  eeg: number
  recorded_posture: string
}

const views = ['Overview', 'Pressure', 'Temperature', 'Movement', 'EEG', 'Posture', 'Model evaluation'] as const
export const pressureChannels = Array.from({ length: 9 }, (_, index) => `P${index + 1}`)
export const temperatureChannels = ['Temperature 1', 'Temperature 2']
const colors = ['#0284c7', '#7c3aed', '#059669', '#c2410c', '#db2777', '#4d7c0f', '#a16207', '#0f766e', '#475569']

type ChartRow = Record<string, number | string | null>

function Trend({ title, rows, series, postureLabels }: {
  title: string
  rows: ChartRow[]
  series: string[]
  postureLabels?: string[]
}) {
  const postureTick = (value: number) => postureLabels?.[value] ?? ''
  return (
    <Card title={title}>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={rows} margin={{ right: 16 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
          <XAxis dataKey="time" type="number" domain={['dataMin', 'dataMax']} />
          <YAxis width={62} domain={postureLabels ? [0, postureLabels.length - 1] : ['auto', 'auto']}
            ticks={postureLabels?.map((_, index) => index)} tickFormatter={postureLabels ? postureTick : undefined} />
          <Tooltip labelFormatter={value => `Time ${value}`}
            formatter={postureLabels ? value => postureTick(Number(value)) : undefined} />
          {series.length > 1 && <Legend />}
          {series.map((key, index) => (
            <Line key={key} type={postureLabels ? 'stepAfter' : 'linear'} dataKey={key}
              stroke={colors[index]} dot={false} isAnimationActive={false} />
          ))}
          <Brush dataKey="time" height={24} travellerWidth={10} />
        </LineChart>
      </ResponsiveContainer>
    </Card>
  )
}

function Bars({ title, rows, category, series, percent = false }: {
  title: string; rows: ChartRow[]; category: string; series: string[]; percent?: boolean
}) {
  return (
    <Card title={title}>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={rows}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
          <XAxis dataKey={category} />
          <YAxis domain={percent ? [0, 100] : undefined} unit={percent ? '%' : undefined} />
          <Tooltip formatter={percent ? value => `${value}%` : undefined} />
          {series.length > 1 && <Legend />}
          {series.map((key, index) => <Bar key={key} dataKey={key} fill={colors[index]} />)}
        </BarChart>
      </ResponsiveContainer>
    </Card>
  )
}

export const DatasetCharts = memo(function DatasetCharts({ samples, comparison }: {
  samples: ChartSample[]
  comparison: ModelComparison
}) {
  const [view, setView] = useState<(typeof views)[number]>('Overview')
  const { rows, distribution, pressureByPosture, labels, unavailable } = useMemo(() => {
    const labels = [...new Set(samples.map(sample => sample.recorded_posture))].sort()
    const groups = labels.map(posture => samples.filter(sample => sample.recorded_posture === posture))
    return {
      labels,
      unavailable: [
        ...pressureChannels.filter((_, index) => samples.every(sample => sample.pressure[index] == null)),
        ...temperatureChannels.filter((_, index) => samples.every(sample => sample.temperatures[index] == null)),
      ],
      distribution: groups.map((group, index) => ({
        posture: labels[index], count: group.length, fill: colors[index],
      })),
      pressureByPosture: groups.map((group, index) => ({
        posture: labels[index],
        ...Object.fromEntries(pressureChannels.map((key, channel) => {
          const readings = group.map(sample => sample.pressure[channel]).filter(value => value != null)
          return [key, readings.length ? readings.reduce((sum, value) => sum + value, 0) / readings.length : null]
        })),
      })),
      rows: samples.map(sample => ({
        time: sample.time,
        ...Object.fromEntries(pressureChannels.map((key, index) => [key, sample.pressure[index]])),
        ...Object.fromEntries(temperatureChannels.map((key, index) => [key, sample.temperatures[index]])),
        'Recorded pressure': sample.pressure.some(value => value != null)
          ? sample.pressure.reduce<number>((sum, value) => sum + (value ?? 0), 0)
          : null,
        EEG: sample.eeg,
        Posture: labels.indexOf(sample.recorded_posture),
        'Acceleration magnitude': Math.hypot(...sample.accel),
        'X acceleration': sample.accel[0], 'Y acceleration': sample.accel[1], 'Z acceleration': sample.accel[2],
        'X rotation': sample.gyro[0], 'Y rotation': sample.gyro[1], 'Z rotation': sample.gyro[2],
      })),
    }
  }, [samples])
  const overview = view === 'Overview'

  return (
    <section aria-label="Dataset graphs" className="space-y-4">
      <h2 className="text-xl font-semibold">Dataset graphs</h2>
      {unavailable.length > 0 && (
        <p className="text-sm text-slate-500">No CSV readings for {unavailable.join(', ')}.</p>
      )}
      <div role="group" aria-label="Graph view" className="flex flex-wrap gap-2">
        {views.map(name => (
          <button key={name} type="button" aria-pressed={name === view} onClick={() => setView(name)}
            className={`rounded border px-3 py-2 text-sm ${name === view ? 'bg-sky-700 text-white' : ''}`}>
            {name}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {overview && <Trend title="Sum of recorded pressure channels" rows={rows} series={['Recorded pressure']} />}
        {view === 'Pressure' && <>
          <Trend title="Pressure channels over time" rows={rows} series={pressureChannels} />
          <Bars title="Mean pressure by recorded posture" rows={pressureByPosture} category="posture" series={pressureChannels} />
        </>}
        {(overview || view === 'Temperature') &&
          <Trend title="Temperature sensors over time" rows={rows} series={temperatureChannels} />}
        {(overview || view === 'Movement') &&
          <Trend title="Acceleration magnitude over time" rows={rows} series={['Acceleration magnitude']} />}
        {view === 'Movement' && <>
          <Trend title="Accelerometer axes" rows={rows} series={['X acceleration', 'Y acceleration', 'Z acceleration']} />
          <Trend title="Gyroscope axes" rows={rows} series={['X rotation', 'Y rotation', 'Z rotation']} />
        </>}
        {(overview || view === 'EEG') && <Trend title="Recorded EEG readings over time" rows={rows} series={['EEG']} />}
        {(overview || view === 'Posture') && (
          <Card title="Recorded posture distribution">
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={distribution} nameKey="posture" dataKey="count" innerRadius="50%" outerRadius="75%" />
                <Legend />
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </Card>
        )}
        {view === 'Posture' && <>
          <Bars title="Samples per posture" rows={distribution} category="posture" series={['count']} />
          <Trend title="Recorded posture timeline" rows={rows} series={['Posture']} postureLabels={labels} />
        </>}
        {view === 'Model evaluation' && <ModelCharts comparison={comparison} />}
      </div>
    </section>
  )
})

export function ModelCharts({ comparison, chronological = false }: {
  comparison: ModelComparison
  chronological?: boolean
}) {
  const { labels, performance, importance, training_rows, test_rows } = comparison
  const scores = performance.map(model => ({
    model: model.name,
    Accuracy: Math.round(model.accuracy * 1000) / 10,
    Precision: Math.round(model.precision * 1000) / 10,
    Recall: Math.round(model.recall * 1000) / 10,
    F1: Math.round(model.f1 * 1000) / 10,
  }))
  const forestMatrix = performance[0].matrix
  const classScores = labels.map((posture, index) => {
    const correct = forestMatrix[index][index]
    const actual = forestMatrix[index].reduce((sum, count) => sum + count, 0)
    const predicted = forestMatrix.reduce((sum, row) => sum + row[index], 0)
    return {
      posture,
      Precision: predicted ? Math.round(correct / predicted * 1000) / 10 : 0,
      Recall: actual ? Math.round(correct / actual * 1000) / 10 : 0,
      F1: actual + predicted ? Math.round(2 * correct / (actual + predicted) * 1000) / 10 : 0,
    }
  })
  const matrices = performance.map(model => (
    <Card key={model.name} title={`${model.name} confusion matrix`}
      subtitle="Rows are actual postures. Columns are predicted postures."
      className={chronological ? 'lg:col-span-2' : ''}>
      <div className="overflow-x-auto">
        <table aria-label={`${model.name} held-out confusion matrix`}
          className="w-full border-separate border-spacing-1 text-center text-sm">
          <thead>
            <tr>
              <th scope="col" className="px-1 text-left">Actual / predicted</th>
              {labels.map(label => <th scope="col" key={label} className="p-1">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {model.matrix.map((row, index) => {
              const total = row.reduce((sum, count) => sum + count, 0)
              return (
                <tr key={labels[index]}>
                  <th scope="row" className="px-1 text-left">{labels[index]}</th>
                  {row.map((count, column) => {
                    const share = total ? count / total : 0
                    const correct = index === column
                    const opacity = count === 0 ? 0 : 0.12 + share * 0.76
                    return (
                      <td key={labels[column]} className={`rounded p-2 tabular-nums ${share >= 0.65 ? 'text-white' : ''}`}
                        style={{ backgroundColor: `rgba(${correct ? '3, 105, 161' : '234, 88, 12'}, ${opacity})` }}>
                        <span className="block font-semibold">{count}</span>
                        <span className="block text-xs">{(share * 100).toFixed(1)}%</span>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        Blue marks correct predictions. Orange marks errors. Percentages are calculated within each actual posture.
      </p>
    </Card>
  ))
  return (
    <>
      <p className="text-sm text-slate-500 lg:col-span-2">
        {chronological
          ? `Random Forest used ${comparison.features.length} sensor channels. It trained on the first ${training_rows.toLocaleString()} readings and was tested on the last ${test_rows.toLocaleString()}.`
          : `Both models used ${comparison.features.join(', ')} with the same stratified split of ${training_rows} training and ${test_rows} held-out readings.`}
        {' '}Overall precision, recall, and F1 are macro averages.
      </p>
      {chronological && matrices}
      <Bars title={chronological ? 'Random Forest performance' : 'Random Forest and SVM performance'} rows={scores} category="model"
        series={['Accuracy', 'Precision', 'Recall', 'F1']} percent />
      <Bars title="Random Forest feature importance" rows={importance.map(row => ({
        feature: row.feature, Importance: Math.round(row.importance * 1000) / 10,
      }))} category="feature" series={['Importance']} percent />
      {chronological && <Bars title="Performance by posture" rows={classScores} category="posture"
        series={['Precision', 'Recall', 'F1']} percent />}
      {!chronological && matrices}
    </>
  )
}
