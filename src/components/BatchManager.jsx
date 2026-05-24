import { useState } from 'react'
import { format } from 'date-fns'
import { addBatch, updateBatchStatus, BATCH_STATUSES, getSpecProfiles, getRunLogs } from '../store'
import { generateRunReport } from './RunReport'

function StatusBadge({ status }) {
  const s = BATCH_STATUSES[status] || BATCH_STATUSES.running
  const colorMap = {
    emerald: { color: 'var(--color-status-pass)', bg: 'color-mix(in srgb, var(--color-status-pass) 10%, transparent)' },
    yellow: { color: 'var(--color-status-warn)', bg: 'color-mix(in srgb, var(--color-status-warn) 10%, transparent)' },
    sky: { color: 'var(--color-status-info)', bg: 'color-mix(in srgb, var(--color-status-info) 10%, transparent)' },
    red: { color: 'var(--color-status-fail)', bg: 'color-mix(in srgb, var(--color-status-fail) 10%, transparent)' },
  }
  const c = colorMap[s.color] || colorMap.sky
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border"
      style={{ color: c.color, background: c.bg, borderColor: `color-mix(in srgb, ${c.color} 30%, transparent)` }}>
      {s.label}
    </span>
  )
}

function AuditTrail({ trail }) {
  if (!trail || trail.length === 0) return null
  return (
    <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--color-border-subtle)' }}>
      <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wider font-semibold mb-2">Audit Trail</div>
      <div className="space-y-1">
        {trail.map((entry, i) => (
          <div key={i} className="flex items-start gap-2 text-xs">
            <span className="text-[var(--color-text-muted)] shrink-0 data-value">{format(new Date(entry.timestamp), 'M/d HH:mm')}</span>
            <span className="text-[var(--color-text-secondary)]">
              <span className="font-medium">{entry.action}</span>
              {entry.by && <span className="text-[var(--color-text-muted)]"> by {entry.by}</span>}
              {entry.reason && <span className="text-[var(--color-text-muted)]"> — {entry.reason}</span>}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function HoldReleaseDialog({ batch, onAction, onCancel }) {
  const [action, setAction] = useState('')
  const [reason, setReason] = useState('')
  const [operator, setOperator] = useState('')

  const allowedTransitions = {
    running: ['hold', 'released'],
    hold: ['running', 'released', 'destroyed'],
    released: [],
    destroyed: [],
  }

  const available = allowedTransitions[batch.status || 'running'] || []

  function handleSubmit(e) {
    e.preventDefault()
    onAction(batch.id, action, reason, operator)
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-lg p-4 mt-3 space-y-3" style={{ background: 'var(--color-panel)', border: '1px solid var(--color-border)' }}>
      <div className="grid grid-cols-3 gap-2">
        {available.map(a => {
          const s = BATCH_STATUSES[a]
          const selected = action === a
          return (
            <button
              key={a} type="button"
              onClick={() => setAction(a)}
              className="py-2 rounded-lg text-xs font-medium transition-all cursor-pointer"
              style={{
                background: selected ? 'var(--color-surface-raised)' : 'var(--color-surface)',
                color: selected ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
                border: selected ? '1px solid var(--color-accent)' : '1px solid var(--color-border)',
                boxShadow: selected ? '0 0 0 1px var(--color-accent)' : 'none',
              }}
            >
              {s.label}
            </button>
          )
        })}
      </div>
      {action && (
        <>
          <input
            type="text" value={operator} onChange={e => setOperator(e.target.value)}
            placeholder="Your name" required
            className="field-input w-full text-xs"
          />
          <input
            type="text" value={reason} onChange={e => setReason(e.target.value)}
            placeholder={action === 'hold' ? 'Hold reason (e.g. pending micro results)' : 'Reason / justification'}
            required
            className="field-input w-full text-xs"
          />
          <div className="flex gap-2">
            <button type="submit" className="btn-primary" style={{ padding: '6px 16px' }}>Confirm</button>
            <button type="button" onClick={onCancel} className="btn-secondary" style={{ padding: '6px 16px' }}>Cancel</button>
          </div>
        </>
      )}
    </form>
  )
}

export default function BatchManager({ batches, logs, onUpdate }) {
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [beerName, setBeerName] = useState('')
  const [beerStyle, setBeerStyle] = useState('')
  const [packageType, setPackageType] = useState('can')
  const [targetVolume, setTargetVolume] = useState('')
  const [specProfileId, setSpecProfileId] = useState('')
  const [operator, setOperator] = useState('')
  const [expandedBatch, setExpandedBatch] = useState(null)
  const [showWorkflow, setShowWorkflow] = useState(null)

  const specProfiles = getSpecProfiles()

  function handleCreate(e) {
    e.preventDefault()
    addBatch({ name, beerName, beerStyle, packageType, targetVolume: Number(targetVolume) || 0, specProfileId, operator })
    setName(''); setBeerName(''); setBeerStyle(''); setPackageType('can'); setTargetVolume(''); setSpecProfileId(''); setOperator('')
    setShowForm(false)
    onUpdate()
  }

  function handleStatusChange(batchId, newStatus, reason, op) {
    updateBatchStatus(batchId, newStatus, reason, op)
    setShowWorkflow(null)
    onUpdate()
  }

  const active = batches.filter(b => b.active)
  const closed = batches.filter(b => !b.active)

  function batchLogCount(batchId) {
    return logs?.filter(l => l.batchId === batchId).length || 0
  }

  function renderBatch(b, isActive) {
    const isExpanded = expandedBatch === b.id
    const status = b.status || (b.active ? 'running' : 'released')
    const logCount = batchLogCount(b.id)
    const dotColor = {
      running: 'var(--color-status-pass)',
      hold: 'var(--color-status-warn)',
      released: 'var(--color-status-info)',
      destroyed: 'var(--color-status-fail)',
    }
    const dotPulse = status === 'running' || status === 'hold'

    return (
      <div key={b.id} className={`rounded-lg px-4 py-3 transition-all ${!isActive ? 'opacity-60' : ''}`}
        style={{
          background: status === 'hold' ? 'color-mix(in srgb, var(--color-status-warn) 4%, var(--color-surface))' : 'var(--color-surface)',
          border: `1px solid ${status === 'hold' ? 'color-mix(in srgb, var(--color-status-warn) 20%, var(--color-border))' : 'var(--color-border-subtle)'}`,
        }}>
        <div className="flex items-center gap-4 cursor-pointer" onClick={() => setExpandedBatch(isExpanded ? null : b.id)}>
          <div className={`w-2 h-2 rounded-full shrink-0 ${dotPulse ? 'animate-pulse' : ''}`} style={{ background: dotColor[status] || 'var(--color-text-muted)' }} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-[var(--color-text-primary)]">{b.name} — {b.beerName}</span>
              <StatusBadge status={status} />
              {logCount > 0 && (
                <span className="text-xs text-[var(--color-text-muted)] data-value">{logCount} checks</span>
              )}
            </div>
            <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {b.beerStyle && `${b.beerStyle} · `}{b.packageType}
              {' · '}{isActive ? 'Started' : 'Closed'} {format(new Date(b.closedAt || b.createdAt), 'MMM d, h:mm a')}
              {b.targetVolume > 0 && ` · Target: ${b.targetVolume} cases`}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {logCount > 0 && (
              <button
                onClick={(e) => { e.stopPropagation(); generateRunReport(b, getRunLogs(b.id)) }}
                className="btn-secondary text-xs" style={{ padding: '4px 12px' }}
              >
                PDF Report
              </button>
            )}
            {isActive && status !== 'released' && status !== 'destroyed' && (
              <button
                onClick={(e) => { e.stopPropagation(); setShowWorkflow(showWorkflow === b.id ? null : b.id) }}
                className="btn-secondary text-xs" style={{ padding: '4px 12px' }}
              >
                Status
              </button>
            )}
            <span className="text-[var(--color-text-muted)] text-xs">{isExpanded ? '▲' : '▼'}</span>
          </div>
        </div>

        {showWorkflow === b.id && (
          <HoldReleaseDialog
            batch={{ ...b, status }}
            onAction={handleStatusChange}
            onCancel={() => setShowWorkflow(null)}
          />
        )}

        {isExpanded && <AuditTrail trail={b.auditTrail} />}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {!showForm ? (
        <button
          onClick={() => setShowForm(true)}
          className="w-full py-3 rounded-lg cursor-pointer transition-all text-[var(--color-text-secondary)] hover:text-[var(--color-accent)] hover:border-[var(--color-accent)]"
          style={{ border: '2px dashed var(--color-border)', background: 'transparent' }}
        >
          + New Batch
        </button>
      ) : (
        <form onSubmit={handleCreate} className="rounded-lg p-5 space-y-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          <div className="section-header">New Batch</div>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Batch ID / Name</label>
              <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. 2024-IPA-047" required
                className="field-input w-full" />
            </div>
            <div>
              <label className="field-label">Beer Name</label>
              <input type="text" value={beerName} onChange={e => setBeerName(e.target.value)} placeholder="e.g. Haze Lord IPA" required
                className="field-input w-full" />
            </div>
            <div>
              <label className="field-label">Style</label>
              <input type="text" value={beerStyle} onChange={e => setBeerStyle(e.target.value)} placeholder="e.g. New England IPA"
                className="field-input w-full" />
            </div>
            <div>
              <label className="field-label">Package Type</label>
              <select value={packageType} onChange={e => setPackageType(e.target.value)}
                className="field-input w-full">
                <option value="can_355">Can 355 mL</option>
                <option value="can_473">Can 473 mL</option>
                <option value="bottle_330">Bottle 330 mL</option>
                <option value="bottle_500">Bottle 500 mL</option>
                <option value="crowler_946">Crowler 946 mL</option>
              </select>
            </div>
            <div>
              <label className="field-label">Target Volume (cases)</label>
              <input type="number" value={targetVolume} onChange={e => setTargetVolume(e.target.value)} placeholder="e.g. 500"
                className="field-input w-full" />
            </div>
            <div>
              <label className="field-label">Spec Profile</label>
              <select value={specProfileId} onChange={e => setSpecProfileId(e.target.value)}
                className="field-input w-full">
                <option value="">Default specs</option>
                {specProfiles.map(p => (
                  <option key={p.id} value={p.id}>{p.name}{p.style ? ` (${p.style})` : ''}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Operator</label>
              <input type="text" value={operator} onChange={e => setOperator(e.target.value)} placeholder="Your name"
                className="field-input w-full" />
            </div>
          </div>
          <div className="flex gap-3">
            <button type="submit" className="btn-primary">Create Batch</button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
          </div>
        </form>
      )}

      {active.length > 0 && (
        <div>
          <div className="section-header">Active Batches</div>
          <div className="space-y-2">
            {active.map(b => renderBatch(b, true))}
          </div>
        </div>
      )}

      {closed.length > 0 && (
        <div>
          <div className="section-header">Closed Batches</div>
          <div className="space-y-2">
            {closed.map(b => renderBatch(b, false))}
          </div>
        </div>
      )}
    </div>
  )
}
