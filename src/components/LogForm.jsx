import { useState, useMemo, useEffect } from 'react'
import { STATIONS, DEFAULT_CHECKS, getChecksForStation, evaluateCheck, addLog, getLiveRun, getActiveOperator } from '../store'

export default function LogForm({ batches, specProfiles, onSave }) {
  const liveRun = getLiveRun()
  const savedOperator = getActiveOperator()

  const [station, setStation] = useState('')
  const [batchId, setBatchId] = useState(liveRun?.id || '')
  const [specProfileId, setSpecProfileId] = useState(liveRun?.specProfileId || '')
  const [operator, setOperator] = useState(savedOperator || '')
  const [values, setValues] = useState({})
  const [notes, setNotes] = useState('')

  useEffect(() => { if (liveRun) { setBatchId(liveRun.id); if (liveRun.specProfileId) setSpecProfileId(liveRun.specProfileId) } }, [liveRun?.id])
  useEffect(() => { if (savedOperator && !operator) setOperator(savedOperator) }, [savedOperator])

  const batch = batches.find(b => b.id === batchId) || (liveRun?.id === batchId ? liveRun : null)
  const checks = useMemo(() => getChecksForStation(station, specProfileId || batch?.specProfileId), [station, specProfileId, batch])

  function handleSubmit(e) {
    e.preventDefault()
    const hasAnyValue = checks.some(c => {
      const v = values[c.key]
      return v !== undefined && v !== '' && v !== null
    })
    if (!hasAnyValue) return
    const results = checks.map(check => {
      const raw = values[check.key]
      const status = check.type === 'boolean' ? evaluateCheck(check, raw) : evaluateCheck(check, raw)
      return { key: check.key, label: check.label, value: raw, status, type: check.type }
    })
    addLog({ station, batchId: batch?.id || null, batchName: batch?.name || null, specProfileId: specProfileId || null, operator, notes, results })
    setValues({}); setNotes(''); onSave()
  }

  function setValue(key, val) { setValues(prev => ({ ...prev, [key]: val })) }

  function getStatusBorder(check, val) {
    if (val === undefined || val === '') return ''
    const status = check.type === 'boolean' ? evaluateCheck(check, val === true) : evaluateCheck(check, val)
    return {
      pass: 'border-l-[var(--color-status-pass)]',
      warn: 'border-l-[var(--color-status-warn)]',
      fail: 'border-l-[var(--color-status-fail)]',
      missing: '',
    }[status]
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {liveRun && (
        <div className="flex items-center gap-3 rounded-lg px-4 py-3" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-accent)', borderLeftWidth: '3px' }}>
          <div className="led led-pass led-pulse" />
          <span className="text-sm font-medium text-[var(--color-text-primary)]">{liveRun.name} — {liveRun.beerName}</span>
          <span className="text-[11px] text-[var(--color-text-muted)] ml-auto">Active run. Batch and operator pre-filled.</span>
        </div>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div><label className="field-label">Station</label>
          <select value={station} onChange={e => { setStation(e.target.value); setValues({}) }} required className="field-input w-full">
            <option value="">Select station...</option>
            {Object.entries(STATIONS).map(([key, s]) => <option key={key} value={key}>[{s.abbr}] {s.name}</option>)}
          </select></div>
        <div><label className="field-label">Batch</label>
          <select value={batchId} onChange={e => setBatchId(e.target.value)} className="field-input w-full">
            <option value="">No batch</option>
            {liveRun && <option value={liveRun.id}>{liveRun.name} — {liveRun.beerName} (Active)</option>}
            {batches.filter(b => b.id !== liveRun?.id).map(b => <option key={b.id} value={b.id}>{b.name} — {b.beerName}</option>)}
          </select></div>
        <div><label className="field-label">Spec Profile</label>
          <select value={specProfileId} onChange={e => { setSpecProfileId(e.target.value); setValues({}) }} className="field-input w-full">
            <option value="">Default specifications</option>
            {(specProfiles || []).map(p => <option key={p.id} value={p.id}>{p.name}{p.style ? ` (${p.style})` : ''}</option>)}
          </select></div>
        <div><label className="field-label">Operator</label>
          <input type="text" value={operator} onChange={e => setOperator(e.target.value)} placeholder="Operator name" required className="field-input w-full" /></div>
      </div>

      {station && (
        <div>
          <div className="section-header">{STATIONS[station].name} — Inspection Parameters</div>
          <div className="grid md:grid-cols-2 gap-3">
            {checks.map(check => {
              const borderCls = getStatusBorder(check, values[check.key])
              return (
                <div key={check.key} className={`status-card rounded-r-lg p-4 transition-all ${borderCls ? `!${borderCls}` : ''}`}
                  style={borderCls ? { borderLeftColor: borderCls.includes('pass') ? 'var(--color-status-pass)' : borderCls.includes('warn') ? 'var(--color-status-warn)' : borderCls.includes('fail') ? 'var(--color-status-fail)' : undefined } : undefined}>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-2">{check.label}</label>
                  {check.type === 'number' ? (
                    <div>
                      <input type="number" step="any" value={values[check.key] ?? ''} onChange={e => setValue(check.key, e.target.value)}
                        placeholder={`Target: ${check.target} ${check.unit}`} className="field-input w-full" />
                      <div className="flex justify-between text-[10px] data-value text-[var(--color-text-muted)] mt-1.5 px-0.5">
                        <span>Min {check.min}</span><span>Target {check.target}</span><span>Max {check.max}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setValue(check.key, true)}
                        className="flex-1 py-2.5 rounded text-xs font-semibold uppercase tracking-wider cursor-pointer transition-all"
                        style={{ background: values[check.key] === true ? 'var(--color-status-pass)' : 'var(--color-surface-raised)', color: values[check.key] === true ? 'white' : 'var(--color-text-muted)', border: `1px solid ${values[check.key] === true ? 'var(--color-status-pass)' : 'var(--color-border)'}` }}>
                        Pass</button>
                      <button type="button" onClick={() => setValue(check.key, false)}
                        className="flex-1 py-2.5 rounded text-xs font-semibold uppercase tracking-wider cursor-pointer transition-all"
                        style={{ background: values[check.key] === false ? 'var(--color-status-fail)' : 'var(--color-surface-raised)', color: values[check.key] === false ? 'white' : 'var(--color-text-muted)', border: `1px solid ${values[check.key] === false ? 'var(--color-status-fail)' : 'var(--color-border)'}` }}>
                        Fail</button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div>
        <label className="field-label">Notes / Corrective Actions</label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} placeholder="Record observations, corrective actions taken..."
          className="field-input w-full resize-none" />
      </div>

      <button type="submit" disabled={!station} className="btn-primary w-full" style={{ padding: '14px' }}>
        Submit Inspection
      </button>
    </form>
  )
}
