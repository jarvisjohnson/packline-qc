import { useState, useMemo } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS, LineElement, PointElement, LinearScale,
  CategoryScale, Tooltip, Legend, Filler
} from 'chart.js'
import { format } from 'date-fns'
import { STATIONS, DEFAULT_CHECKS, calcSPC, calcCpk, detectWesternElectricViolations } from '../store'

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend, Filler)

function CpkBadge({ cpk }) {
  if (cpk === null || cpk === undefined) return null
  const color = cpk >= 1.33 ? 'var(--color-status-pass)' : cpk >= 1.0 ? 'var(--color-status-warn)' : 'var(--color-status-fail)'
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold border"
      style={{ color, borderColor: `color-mix(in srgb, ${color} 30%, transparent)`, background: `color-mix(in srgb, ${color} 8%, transparent)` }}>
      Cpk {cpk.toFixed(2)}
    </span>
  )
}

export default function SPCCharts({ logs }) {
  const [station, setStation] = useState('filler')
  const [metric, setMetric] = useState('')

  const numericChecks = useMemo(() => (DEFAULT_CHECKS[station] || []).filter(c => c.type === 'number'), [station])
  const activeMetric = metric || numericChecks[0]?.key || ''
  const checkDef = numericChecks.find(c => c.key === activeMetric)

  const dataPoints = useMemo(() => {
    if (!activeMetric) return []
    return logs.filter(l => l.station === station).reverse()
      .map(l => { const r = l.results?.find(x => x.key === activeMetric); if (!r || r.value === undefined || r.value === '') return null; return { timestamp: l.timestamp, value: parseFloat(r.value), operator: l.operator, batchName: l.batchName } })
      .filter(Boolean)
  }, [logs, station, activeMetric])

  const values = dataPoints.map(d => d.value)
  const spc = calcSPC(values)
  const cpkData = checkDef ? calcCpk(values, checkDef.min, checkDef.max) : null
  const violations = detectWesternElectricViolations(values, spc)
  const violationIndices = new Set(violations.map(v => v.index))

  const chartData = spc ? {
    labels: dataPoints.map(d => format(new Date(d.timestamp), 'dd/MM HH:mm')),
    datasets: [
      { label: checkDef?.label || activeMetric, data: values, borderColor: '#58a6ff', backgroundColor: 'transparent',
        pointBackgroundColor: values.map((_, i) => violationIndices.has(i) ? '#f85149' : '#58a6ff'),
        pointRadius: values.map((_, i) => violationIndices.has(i) ? 5 : 2.5),
        pointBorderColor: values.map((_, i) => violationIndices.has(i) ? '#ff7b72' : '#58a6ff'),
        pointBorderWidth: values.map((_, i) => violationIndices.has(i) ? 2 : 0), tension: 0.2 },
      { label: 'UCL', data: Array(values.length).fill(spc.ucl), borderColor: '#f85149', borderDash: [6, 4], borderWidth: 1, pointRadius: 0 },
      { label: 'Mean', data: Array(values.length).fill(spc.mean), borderColor: '#6b7685', borderDash: [3, 3], borderWidth: 1, pointRadius: 0 },
      { label: 'LCL', data: Array(values.length).fill(spc.lcl), borderColor: '#f85149', borderDash: [6, 4], borderWidth: 1, pointRadius: 0 },
      ...(checkDef ? [
        { label: 'Spec Max', data: Array(values.length).fill(checkDef.max), borderColor: '#2a3140', borderDash: [2, 4], borderWidth: 1, pointRadius: 0 },
        { label: 'Spec Min', data: Array(values.length).fill(checkDef.min), borderColor: '#2a3140', borderDash: [2, 4], borderWidth: 1, pointRadius: 0 },
      ] : []),
    ],
  } : null

  const chartOptions = {
    responsive: true, maintainAspectRatio: false,
    scales: {
      x: { ticks: { color: '#6b7685', font: { size: 9, family: 'JetBrains Mono' }, maxRotation: 45 }, grid: { color: '#1e2633' } },
      y: { ticks: { color: '#6b7685', font: { family: 'JetBrains Mono' } }, grid: { color: '#1e2633' } },
    },
    plugins: { legend: { display: false }, tooltip: { titleFont: { family: 'JetBrains Mono' }, bodyFont: { family: 'JetBrains Mono' }, callbacks: { afterLabel: ctx => { if (ctx.datasetIndex !== 0) return ''; const dp = dataPoints[ctx.dataIndex]; return [dp?.operator, dp?.batchName].filter(Boolean).join(' · ') || '' } } } },
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3 items-center">
        <select value={station} onChange={e => { setStation(e.target.value); setMetric('') }}
          className="field-input text-xs" style={{ padding: '8px 12px' }}>
          {Object.entries(STATIONS).map(([key, s]) => <option key={key} value={key}>[{s.abbr}] {s.name}</option>)}
        </select>
        <div className="flex gap-px rounded overflow-hidden" style={{ background: 'var(--color-panel)', border: '1px solid var(--color-border)' }}>
          {numericChecks.map(c => (
            <button key={c.key} onClick={() => setMetric(c.key)}
              className="px-3 py-1.5 text-[11px] font-semibold transition-all cursor-pointer uppercase tracking-wider"
              style={{
                background: activeMetric === c.key ? 'var(--color-surface-raised)' : 'transparent',
                color: activeMetric === c.key ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
              }}>
              {c.label.replace(/\s*\(.*\)/, '')}</button>
          ))}
        </div>
        {cpkData && <CpkBadge cpk={cpkData.cpk} />}
      </div>

      {dataPoints.length < 2 ? (
        <div className="text-center py-20 text-[var(--color-text-muted)] text-xs">Minimum 2 data points required for control chart analysis.<br />Log more inspections at the {STATIONS[station]?.name} station.</div>
      ) : (
        <>
          <div className="rounded-lg p-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border-subtle)', height: 340 }}>
            <Line data={chartData} options={chartOptions} />
          </div>
          <div className="grid md:grid-cols-4 gap-2">
            {[['Mean (x̄)', spc.mean.toFixed(3)], ['Sigma (σ̂)', spc.sigmaEst.toFixed(4)], ['UCL / LCL', `${spc.ucl.toFixed(3)} / ${spc.lcl.toFixed(3)}`], ['n', values.length]].map(([label, val]) => (
              <div key={label} className="status-card rounded-r-lg p-3">
                <div className="text-[11px] text-[var(--color-text-muted)] uppercase tracking-widest font-semibold mb-1">{label}</div>
                <div className="data-value text-sm text-[var(--color-text-primary)]">{val}</div>
              </div>
            ))}
          </div>
          {violations.length > 0 && (
            <div className="status-card status-card-fail rounded-r-lg p-4">
              <div className="text-[11px] font-semibold text-[var(--color-status-fail)] uppercase tracking-widest mb-2">Western Electric Rule Violations</div>
              {violations.map((v, i) => (
                <div key={i} className="text-[11px] text-[var(--color-status-fail)] flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'var(--color-status-fail)' }} />
                  Point #{v.index + 1}: Rule {v.rule} — {v.desc}
                  <span className="text-[var(--color-text-muted)] ml-1 data-value">(value: {values[v.index]?.toFixed(3)})</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
