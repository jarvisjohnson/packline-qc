import { useState } from 'react'
import { format } from 'date-fns'
import { STATIONS, deleteLog } from '../store'

function StatusBadge({ status }) {
  const styles = {
    pass: 'text-[var(--color-status-pass)] border-[var(--color-status-pass)]/30 bg-[var(--color-status-pass)]/8',
    warn: 'text-[var(--color-status-warn)] border-[var(--color-status-warn)]/30 bg-[var(--color-status-warn)]/8',
    fail: 'text-[var(--color-status-fail)] border-[var(--color-status-fail)]/30 bg-[var(--color-status-fail)]/8',
  }
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold uppercase border ${styles[status] || 'bg-[var(--color-surface-raised)] text-[var(--color-text-muted)] border-[var(--color-border)]'}`}>
      {status}
    </span>
  )
}

function LogDetail({ log }) {
  return (
    <div className="mt-3 pt-3 space-y-1.5" style={{ borderTop: '1px solid var(--color-border-subtle)' }}>
      {log.results?.map(r => (
        <div key={r.key} className="flex items-center justify-between text-xs">
          <span className="text-[var(--color-text-secondary)]">{r.label}</span>
          <div className="flex items-center gap-2">
            <span className="data-value text-[11px] text-[var(--color-text-primary)]">{r.type === 'boolean' ? (r.value ? 'Yes' : 'No') : r.value ?? '—'}</span>
            <StatusBadge status={r.status} />
          </div>
        </div>
      ))}
      {log.notes && (
        <div className="text-[11px] text-[var(--color-text-muted)] mt-2 rounded p-2" style={{ background: 'var(--color-panel)', border: '1px solid var(--color-border-subtle)' }}>{log.notes}</div>
      )}
    </div>
  )
}

export default function LogTable({ logs, onDelete }) {
  const [expanded, setExpanded] = useState(null)
  const [filter, setFilter] = useState('all')
  const [stationFilter, setStationFilter] = useState('all')

  const filtered = logs.filter(log => {
    if (stationFilter !== 'all' && log.station !== stationFilter) return false
    if (filter === 'all') return true
    if (filter === 'fail') return log.results?.some(r => r.status === 'fail')
    if (filter === 'warn') return log.results?.some(r => r.status === 'warn')
    if (filter === 'pass') return log.results?.every(r => r.status === 'pass')
    return true
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <div className="flex gap-px rounded overflow-hidden" style={{ background: 'var(--color-panel)', border: '1px solid var(--color-border)' }}>
          {['all', 'pass', 'warn', 'fail'].map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-all cursor-pointer"
              style={{
                background: filter === f ? 'var(--color-surface-raised)' : 'transparent',
                color: filter === f ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
              }}>{f}</button>
          ))}
        </div>
        <select value={stationFilter} onChange={e => setStationFilter(e.target.value)}
          className="field-input text-[11px] uppercase tracking-wider" style={{ padding: '6px 12px' }}>
          <option value="all">All Stations</option>
          {Object.entries(STATIONS).map(([key, s]) => <option key={key} value={key}>{s.name}</option>)}
        </select>
        <span className="text-[11px] text-[var(--color-text-muted)] ml-auto data-value">{filtered.length} records</span>
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-12 text-[var(--color-text-muted)] text-xs">No matching records.</div>
      ) : (
        <div className="space-y-1">
          {filtered.map(log => {
            const station = STATIONS[log.station]
            const failCount = log.results?.filter(r => r.status === 'fail').length || 0
            const warnCount = log.results?.filter(r => r.status === 'warn').length || 0
            const isExpanded = expanded === log.id
            return (
              <div key={log.id} className={`rounded px-4 py-2.5 transition-all ${isExpanded ? 'ring-1 ring-[var(--color-accent)]' : ''}`}
                style={{
                  background: failCount > 0 ? 'color-mix(in srgb, var(--color-status-fail) 4%, var(--color-surface))' : 'var(--color-surface)',
                  border: `1px solid ${failCount > 0 ? 'color-mix(in srgb, var(--color-status-fail) 20%, var(--color-border))' : 'var(--color-border-subtle)'}`,
                }}>
                <div className="flex items-center gap-3 cursor-pointer" onClick={() => setExpanded(isExpanded ? null : log.id)}>
                  <span className="station-badge">{station?.abbr}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[var(--color-text-secondary)]">{station?.name}</span>
                      {log.batchName && <span className="text-[11px] text-[var(--color-text-muted)]">{log.batchName}</span>}
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">{format(new Date(log.timestamp), 'dd MMM yyyy HH:mm')} · {log.operator || '—'}</div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold shrink-0">
                    {failCount > 0 && <span className="text-[var(--color-status-fail)]">{failCount}F</span>}
                    {warnCount > 0 && <span className="text-[var(--color-status-warn)]">{warnCount}W</span>}
                    {failCount === 0 && warnCount === 0 && <span className="text-[var(--color-status-pass)]">OK</span>}
                    <span className="text-[var(--color-text-muted)] ml-1">{isExpanded ? '▲' : '▼'}</span>
                  </div>
                </div>
                {isExpanded && (
                  <>
                    <LogDetail log={log} />
                    <div className="mt-3 flex justify-end">
                      <button onClick={(e) => { e.stopPropagation(); if (window.confirm(`Delete this ${station?.name} inspection from ${format(new Date(log.timestamp), 'dd MMM HH:mm')}? This cannot be undone.`)) { deleteLog(log.id); onDelete() } }}
                        className="text-[11px] text-[var(--color-status-fail)] hover:brightness-125 cursor-pointer">Delete record</button>
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
