import { useState, useMemo, useEffect } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS, LineElement, PointElement, LinearScale,
  CategoryScale, Tooltip, Filler
} from 'chart.js'
import { format, isToday, isYesterday, differenceInMinutes } from 'date-fns'
import {
  getStats, STATIONS, STATION_FREQUENCIES, DEFAULT_CHECKS,
  getLiveRun, startLiveRun, endLiveRun, getRunLogs,
  getActiveOperator, setActiveOperator, getSpecProfiles,
  getSchedules, getOverdueStations, initDefaultSchedules,
} from '../store'

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler)
initDefaultSchedules()

function StatCard({ label, value, sub, status }) {
  const cls = status ? `status-card status-card-${status}` : 'status-card'
  return (
    <div className={`${cls} rounded-r-lg p-4`}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">{label}</div>
      <div className="data-value text-2xl text-[var(--color-text-primary)]">{value}</div>
      {sub && <div className="text-[11px] text-[var(--color-text-muted)] mt-1">{sub}</div>}
    </div>
  )
}

function formatTime(ts) {
  const d = new Date(ts)
  if (isToday(d)) return format(d, 'HH:mm')
  if (isYesterday(d)) return `Yesterday ${format(d, 'HH:mm')}`
  return format(d, 'dd MMM HH:mm')
}

function MiniTrend({ logs, metricKey, label, unit, color }) {
  const points = useMemo(() => {
    return logs.filter(l => l.station === 'filler').reverse()
      .map(l => {
        const r = l.results?.find(x => x.key === metricKey)
        if (!r || r.value === '' || r.value === undefined) return null
        return { t: l.timestamp, v: parseFloat(r.value) }
      }).filter(Boolean).slice(-20)
  }, [logs, metricKey])

  if (points.length < 2) return (
    <div className="status-card rounded-r-lg p-3">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">{label}</div>
      <div className="text-xs text-[var(--color-text-muted)]">Awaiting data</div>
    </div>
  )

  const spec = DEFAULT_CHECKS.filler.find(c => c.key === metricKey)
  const data = {
    labels: points.map(p => format(new Date(p.t), 'HH:mm')),
    datasets: [{ data: points.map(p => p.v), borderColor: color, backgroundColor: color + '12', fill: true, tension: 0.3, pointRadius: 2, borderWidth: 1.5 }],
  }
  const allVals = points.map(p => p.v)
  const minV = Math.min(...allVals, spec?.min ?? Infinity)
  const maxV = Math.max(...allVals, spec?.max ?? -Infinity)
  const pad = (maxV - minV) * 0.2 || 1
  const options = {
    responsive: true, maintainAspectRatio: false,
    scales: {
      x: { display: false },
      y: { display: true, min: minV - pad, max: maxV + pad,
        ticks: { color: 'var(--color-text-muted)', font: { size: 9, family: 'JetBrains Mono' }, maxTicksLimit: 3 },
        grid: { color: 'var(--color-border-subtle)' } },
    },
    plugins: { legend: { display: false }, tooltip: { enabled: true, titleFont: { family: 'JetBrains Mono' }, bodyFont: { family: 'JetBrains Mono' }, callbacks: { label: ctx => `${ctx.parsed.y} ${unit}` } } },
  }
  const latest = points[points.length - 1]

  return (
    <div className="status-card rounded-r-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">{label}</div>
        <div className="data-value text-sm text-[var(--color-text-primary)]">{latest.v}<span className="text-[10px] text-[var(--color-text-muted)] ml-1">{unit}</span></div>
      </div>
      <div style={{ height: 64 }}><Line data={data} options={options} /></div>
    </div>
  )
}

function StartRunForm({ onStart, onCancel }) {
  const [name, setName] = useState('')
  const [beerName, setBeerName] = useState('')
  const [beerStyle, setBeerStyle] = useState('')
  const [packageType, setPackageType] = useState('can_355')
  const [specProfileId, setSpecProfileId] = useState('')
  const profiles = getSpecProfiles()

  function handleSubmit(e) {
    e.preventDefault()
    onStart({ name, beerName, beerStyle, packageType, specProfileId, operator: getActiveOperator() })
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-lg p-5 space-y-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
      <div className="section-header" style={{ marginBottom: '16px' }}>Start Production Run</div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div><label className="field-label">Batch ID</label><input type="text" value={name} onChange={e => setName(e.target.value)} required placeholder="e.g. 2026-PALE-013" className="field-input w-full" /></div>
        <div><label className="field-label">Product Name</label><input type="text" value={beerName} onChange={e => setBeerName(e.target.value)} required placeholder="e.g. Copperhead Pale Ale" className="field-input w-full" /></div>
        <div><label className="field-label">Style</label><input type="text" value={beerStyle} onChange={e => setBeerStyle(e.target.value)} placeholder="e.g. American Pale Ale" className="field-input w-full" /></div>
        <div><label className="field-label">Package Format</label><select value={packageType} onChange={e => setPackageType(e.target.value)} className="field-input w-full">
          <option value="can_355">Can 355 mL</option><option value="can_473">Can 473 mL</option><option value="bottle_330">Bottle 330 mL</option><option value="bottle_500">Bottle 500 mL</option><option value="crowler_946">Crowler 946 mL</option>
        </select></div>
        <div><label className="field-label">Spec Profile</label><select value={specProfileId} onChange={e => setSpecProfileId(e.target.value)} className="field-input w-full">
          <option value="">Default specifications</option>{profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></div>
      </div>
      <div className="flex gap-3 pt-2">
        <button type="submit" className="btn-primary">Start Run</button>
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
      </div>
    </form>
  )
}

function RunTimeline({ runLogs }) {
  if (runLogs.length === 0) return <div className="text-center py-8 text-[var(--color-text-muted)] text-xs">No inspections recorded for this run.</div>
  return (
    <div className="relative pl-8 space-y-1">
      <div className="absolute left-[11px] top-2 bottom-2 w-px" style={{ background: 'var(--color-border)' }} />
      {runLogs.map(log => {
        const station = STATIONS[log.station]
        const failCount = log.results?.filter(r => r.status === 'fail').length || 0
        const warnCount = log.results?.filter(r => r.status === 'warn').length || 0
        const allPass = failCount === 0 && warnCount === 0
        const ledCls = failCount > 0 ? 'led led-fail' : warnCount > 0 ? 'led led-warn' : 'led led-pass'
        return (
          <div key={log.id} className="relative py-1.5">
            <div className={`absolute -left-[19px] top-[9px] ${ledCls}`} />
            <div className="flex items-center gap-3 text-xs">
              <span className="data-value w-12 text-[var(--color-text-muted)]">{format(new Date(log.timestamp), 'HH:mm')}</span>
              <span className="station-badge">{station?.abbr}</span>
              <span className="text-[var(--color-text-secondary)]">{station?.name}</span>
              {allPass && <span className="data-value text-[var(--color-status-pass)]">PASS</span>}
              {failCount > 0 && <span className="data-value text-[var(--color-status-fail)]">{failCount} FAIL</span>}
              {warnCount > 0 && <span className="data-value text-[var(--color-status-warn)]">{warnCount} WARN</span>}
              <span className="text-[var(--color-text-muted)] ml-auto">{log.operator}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function Dashboard({ logs, onNavigate, onRefresh }) {
  const stats = getStats(logs)
  const [liveRun, setLiveRun] = useState(getLiveRun)
  const [operator, setOperator] = useState(getActiveOperator)
  const [showStartForm, setShowStartForm] = useState(false)
  const [ending, setEnding] = useState(false)
  const [, setTick] = useState(0)

  useEffect(() => { const i = setInterval(() => setTick(t => t + 1), 30000); return () => clearInterval(i) }, [])

  const runLogs = useMemo(() => liveRun ? getRunLogs(liveRun.id) : [], [liveRun, logs])
  const schedules = getSchedules()
  const overdue = getOverdueStations(logs, schedules)

  function handleOperatorChange(name) { setOperator(name); setActiveOperator(name) }
  function handleStartRun(data) { setLiveRun(startLiveRun(data)); setShowStartForm(false); onRefresh?.() }
  function handleEndRun() { endLiveRun(operator, 'Production run completed'); setLiveRun(null); setEnding(false); onRefresh?.() }

  const stationActivity = {}
  const relevantLogs = liveRun ? runLogs : logs
  for (const log of relevantLogs) {
    if (!stationActivity[log.station]) stationActivity[log.station] = { last: log.timestamp, total: 0, fails: 0 }
    stationActivity[log.station].total++
    if (log.results?.some(r => r.status === 'fail')) stationActivity[log.station].fails++
  }

  const runDuration = liveRun ? differenceInMinutes(new Date(), new Date(liveRun.startedAt)) : 0

  return (
    <div className="space-y-6">
      {/* Operator bar */}
      <div className="flex items-center gap-4 rounded-lg px-4 py-3" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
        <label className="field-label mb-0 shrink-0">Operator</label>
        <input type="text" value={operator} onChange={e => handleOperatorChange(e.target.value)} placeholder="Enter operator name"
          className="flex-1 bg-transparent text-sm text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none" />
        {operator && <div className="flex items-center gap-2"><div className="led led-pass" /><span className="text-[11px] font-semibold text-[var(--color-status-pass)] uppercase tracking-wider">Active</span></div>}
      </div>

      {/* Live Run */}
      {liveRun ? (
        <div className="rounded-lg overflow-hidden" style={{ border: '1px solid var(--color-accent)' }}>
          <div className="flex items-center justify-between px-5 py-3" style={{ background: 'var(--color-surface-raised)', borderBottom: '1px solid var(--color-border)' }}>
            <div className="flex items-center gap-3">
              <div className="led led-pass led-pulse" />
              <span className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">Active Production Run</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="data-value text-xl text-[var(--color-text-primary)]">{Math.floor(runDuration / 60)}:{String(runDuration % 60).padStart(2, '0')}</span>
              <span className="text-[11px] text-[var(--color-text-muted)]">elapsed</span>
            </div>
          </div>
          <div className="px-5 py-4 space-y-4" style={{ background: 'var(--color-surface)' }}>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="text-base font-semibold text-[var(--color-text-primary)]">{liveRun.name}</div>
                <div className="text-sm text-[var(--color-text-secondary)]">{liveRun.beerName}{liveRun.beerStyle ? ` — ${liveRun.beerStyle}` : ''} · {liveRun.packageType}</div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-[var(--color-text-muted)] data-value">{runLogs.length} inspections</span>
                <button onClick={() => onNavigate?.('log')} className="btn-primary" style={{ padding: '8px 16px' }}>New Inspection</button>
                {!ending ? (
                  <button onClick={() => setEnding(true)} className="btn-secondary" style={{ padding: '8px 16px' }}>End Run</button>
                ) : (
                  <div className="flex gap-1">
                    <button onClick={handleEndRun} className="btn-primary" style={{ padding: '8px 16px', background: 'var(--color-status-fail)' }}>Confirm End</button>
                    <button onClick={() => setEnding(false)} className="btn-secondary" style={{ padding: '8px 16px' }}>Cancel</button>
                  </div>
                )}
              </div>
            </div>
            <div className="grid md:grid-cols-3 gap-3">
              <MiniTrend logs={relevantLogs} metricKey="fill_level" label="Fill Level" unit="mL" color="#58a6ff" />
              <MiniTrend logs={relevantLogs} metricKey="dissolved_o2" label="Dissolved O₂" unit="ppb" color="#3fb950" />
              <MiniTrend logs={relevantLogs} metricKey="co2_volume" label="CO₂ Volumes" unit="vol" color="#a371f7" />
            </div>
          </div>
        </div>
      ) : !showStartForm ? (
        <button onClick={() => setShowStartForm(true)}
          className="w-full py-6 rounded-lg text-center cursor-pointer transition-all hover:border-[var(--color-accent)]"
          style={{ background: 'var(--color-surface)', border: '1px dashed var(--color-border)' }}>
          <div className="text-sm font-medium text-[var(--color-text-secondary)]">Start Production Run</div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-1">Begin a new packaging run to track inspections</div>
        </button>
      ) : (
        <StartRunForm onStart={handleStartRun} onCancel={() => setShowStartForm(false)} />
      )}

      {/* Overdue */}
      {overdue.length > 0 && (
        <div className="status-card status-card-warn rounded-r-lg p-4 space-y-2">
          <div className="flex items-center gap-2 mb-2"><div className="led led-warn led-pulse" /><span className="text-xs font-semibold uppercase tracking-widest text-[var(--color-status-warn)]">Overdue Inspections</span></div>
          {overdue.map(o => (
            <div key={o.station} className="flex items-center justify-between text-sm">
              <span className="text-[var(--color-text-secondary)]">{STATIONS[o.station]?.name}<span className="text-[var(--color-text-muted)] ml-2 text-xs">{o.overdueBy > 0 ? `${o.overdueBy}m overdue` : 'Due now'} (every {o.intervalMinutes}m)</span></span>
              <button onClick={() => onNavigate?.('log')} className="btn-secondary" style={{ padding: '4px 12px', fontSize: '12px' }}>Log now</button>
            </div>
          ))}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Inspections (24h)" value={stats.last24h} sub={`${stats.totalLogs} total`} status="info" />
        <StatCard label="Pass Rate" value={`${stats.passRate}%`} status="pass" />
        <StatCard label="Failures (24h)" value={stats.failChecks} status={stats.failChecks > 0 ? 'fail' : undefined} />
        <StatCard label="Warnings (24h)" value={stats.warnChecks} status={stats.warnChecks > 0 ? 'warn' : undefined} />
      </div>

      {/* Station Grid */}
      <div>
        <div className="section-header">Station Status</div>
        <div className="grid md:grid-cols-4 gap-3">
          {Object.entries(STATIONS).map(([key, s]) => {
            const act = stationActivity[key]
            const freq = STATION_FREQUENCIES[key]
            const hasIssue = act?.fails > 0
            const cardCls = hasIssue ? 'status-card status-card-fail' : act ? 'status-card' : 'status-card'
            return (
              <div key={key} className={`${cardCls} rounded-r-lg p-3 ${!act ? 'opacity-50' : ''}`}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="station-badge">{s.abbr}</span>
                  <span className="text-xs font-medium text-[var(--color-text-secondary)]">{s.name}</span>
                  {act && <div className={`led ml-auto ${hasIssue ? 'led-fail' : 'led-pass'}`} style={{ width: 6, height: 6 }} />}
                </div>
                <div className="text-[11px] text-[var(--color-text-muted)]">
                  {act ? <>{act.total} inspections · {act.fails > 0 ? <span className="text-[var(--color-status-fail)] font-semibold">{act.fails} fail</span> : <span className="text-[var(--color-status-pass)]">clear</span>}</> : 'No data'}
                </div>
                {freq && <div className="text-[11px] text-[var(--color-text-muted)] mt-1 data-value">{freq >= 60 ? `${freq / 60}h` : `${freq}m`} interval</div>}
              </div>
            )
          })}
        </div>
      </div>

      {/* Timeline */}
      {liveRun && (
        <div>
          <div className="section-header">Run Timeline</div>
          <div className="rounded-lg p-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border-subtle)' }}>
            <RunTimeline runLogs={runLogs} />
          </div>
        </div>
      )}

      {/* Recent (no live run) */}
      {!liveRun && logs.length > 0 && (
        <div>
          <div className="section-header">Recent Inspections</div>
          <div className="space-y-1">
            {logs.slice(0, 8).map(log => {
              const station = STATIONS[log.station]
              const failCount = log.results?.filter(r => r.status === 'fail').length || 0
              const warnCount = log.results?.filter(r => r.status === 'warn').length || 0
              return (
                <div key={log.id} className="flex items-center gap-3 rounded px-4 py-2.5" style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border-subtle)' }}>
                  <div className={`led ${failCount > 0 ? 'led-fail' : warnCount > 0 ? 'led-warn' : 'led-pass'}`} style={{ width: 6, height: 6 }} />
                  <span className="station-badge">{station?.abbr}</span>
                  <div className="flex-1 min-w-0">
                    <span className="text-xs text-[var(--color-text-secondary)]">{station?.name}</span>
                    {log.batchName && <span className="text-[11px] text-[var(--color-text-muted)] ml-2">{log.batchName}</span>}
                  </div>
                  <span className="text-[11px] data-value text-[var(--color-text-muted)]">{formatTime(log.timestamp)}</span>
                  <span className="text-[11px] text-[var(--color-text-muted)]">{log.operator || '—'}</span>
                  <div className="data-value text-[11px]">
                    {failCount > 0 && <span className="text-[var(--color-status-fail)]">{failCount}F</span>}
                    {warnCount > 0 && <span className="text-[var(--color-status-warn)] ml-1">{warnCount}W</span>}
                    {failCount === 0 && warnCount === 0 && <span className="text-[var(--color-status-pass)]">OK</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
