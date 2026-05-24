import { useState } from 'react'
import { STATIONS, DEFAULT_CHECKS, getSpecProfiles, saveSpecProfile, deleteSpecProfile } from '../store'

export default function SpecProfiles() {
  const [profiles, setProfiles] = useState(getSpecProfiles)
  const [editing, setEditing] = useState(null)
  const [showNew, setShowNew] = useState(false)

  function refresh() { setProfiles(getSpecProfiles()) }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="section-header" style={{ paddingBottom: '8px', marginBottom: '4px', borderBottom: 'none' }}>Spec Profiles</div>
          <p className="text-xs text-[var(--color-text-muted)]">Each beer style can have custom targets and limits that override defaults.</p>
        </div>
        {!showNew && !editing && (
          <button
            onClick={() => setShowNew(true)}
            className="btn-primary text-xs" style={{ padding: '6px 12px' }}
          >
            + New Profile
          </button>
        )}
      </div>

      {(showNew || editing) && (
        <ProfileEditor
          profile={editing}
          onSave={(p) => { saveSpecProfile(p); refresh(); setEditing(null); setShowNew(false) }}
          onCancel={() => { setEditing(null); setShowNew(false) }}
        />
      )}

      {!showNew && !editing && profiles.length === 0 && (
        <div className="text-center py-12 text-[var(--color-text-muted)]">
          <div className="text-2xl mb-3 text-[var(--color-text-muted)]">—</div>
          <p className="text-sm">No spec profiles yet.</p>
          <p className="text-xs mt-1 text-[var(--color-text-muted)]">Create one to customize targets per beer style.</p>
        </div>
      )}

      {!showNew && !editing && profiles.map(p => (
        <div key={p.id} className="rounded-lg px-4 py-3" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border-subtle)' }}>
          <div className="flex items-center justify-between mb-2">
            <div>
              <span className="text-sm font-medium text-[var(--color-text-primary)]">{p.name}</span>
              {p.style && <span className="text-xs text-[var(--color-text-muted)] ml-2">{p.style}</span>}
            </div>
            <div className="flex gap-2">
              <button onClick={() => setEditing(p)} className="text-xs text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] cursor-pointer">Edit</button>
              <button onClick={() => { deleteSpecProfile(p.id); refresh() }} className="text-xs text-[var(--color-status-fail)] hover:brightness-125 cursor-pointer">Delete</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {Object.entries(p.overrides || {}).map(([station, checks]) => {
              const count = Object.keys(checks).length
              if (!count) return null
              return (
                <span key={station} className="text-xs px-2 py-0.5 rounded-full"
                  style={{ background: 'var(--color-surface-raised)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)' }}>
                  {STATIONS[station]?.abbr} {count} override{count > 1 ? 's' : ''}
                </span>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

function ProfileEditor({ profile, onSave, onCancel }) {
  const [name, setName] = useState(profile?.name || '')
  const [style, setStyle] = useState(profile?.style || '')
  const [overrides, setOverrides] = useState(profile?.overrides || {})
  const [activeStation, setActiveStation] = useState('filler')

  const stationsWithNumeric = Object.entries(DEFAULT_CHECKS).filter(
    ([, checks]) => checks.some(c => c.type === 'number')
  )

  function setOverride(station, checkKey, field, value) {
    setOverrides(prev => {
      const next = { ...prev }
      if (!next[station]) next[station] = {}
      if (!next[station][checkKey]) next[station][checkKey] = {}
      next[station][checkKey][field] = value === '' ? undefined : Number(value)
      if (Object.values(next[station][checkKey]).every(v => v === undefined)) {
        delete next[station][checkKey]
      }
      if (Object.keys(next[station]).length === 0) {
        delete next[station]
      }
      return next
    })
  }

  function handleSubmit(e) {
    e.preventDefault()
    onSave({ ...(profile || {}), name, style, overrides })
  }

  const checks = (DEFAULT_CHECKS[activeStation] || []).filter(c => c.type === 'number')

  return (
    <form onSubmit={handleSubmit} className="rounded-lg p-5 space-y-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
      <div className="section-header">
        {profile ? 'Edit' : 'New'} Spec Profile
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className="field-label">Profile Name</label>
          <input
            type="text" value={name} onChange={e => setName(e.target.value)} required
            placeholder="e.g. Haze Lord IPA"
            className="field-input w-full"
          />
        </div>
        <div>
          <label className="field-label">Beer Style</label>
          <input
            type="text" value={style} onChange={e => setStyle(e.target.value)}
            placeholder="e.g. New England IPA"
            className="field-input w-full"
          />
        </div>
      </div>

      <div>
        <label className="field-label mb-2">Override Specs by Station</label>
        <div className="flex gap-1 rounded-lg p-1 mb-3 overflow-x-auto" style={{ background: 'var(--color-panel)' }}>
          {stationsWithNumeric.map(([key]) => (
            <button
              key={key} type="button"
              onClick={() => setActiveStation(key)}
              className="px-3 py-1.5 rounded text-xs font-medium transition-all cursor-pointer whitespace-nowrap"
              style={{
                background: activeStation === key ? 'var(--color-surface-raised)' : 'transparent',
                color: activeStation === key ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
              }}
            >
              {STATIONS[key]?.abbr} {STATIONS[key]?.name}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {checks.map(check => {
            const o = overrides[activeStation]?.[check.key] || {}
            return (
              <div key={check.key} className="rounded-lg p-3" style={{ background: 'var(--color-panel)', border: '1px solid var(--color-border-subtle)' }}>
                <div className="text-xs text-[var(--color-text-secondary)] mb-2 font-medium">{check.label}</div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-[var(--color-text-muted)] mb-0.5">Min ({check.unit})</label>
                    <input
                      type="number" step="any"
                      value={o.min ?? ''}
                      onChange={e => setOverride(activeStation, check.key, 'min', e.target.value)}
                      placeholder={String(check.min)}
                      className="field-input w-full text-xs" style={{ padding: '4px 8px' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--color-text-muted)] mb-0.5">Target</label>
                    <input
                      type="number" step="any"
                      value={o.target ?? ''}
                      onChange={e => setOverride(activeStation, check.key, 'target', e.target.value)}
                      placeholder={String(check.target)}
                      className="field-input w-full text-xs" style={{ padding: '4px 8px' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--color-text-muted)] mb-0.5">Max</label>
                    <input
                      type="number" step="any"
                      value={o.max ?? ''}
                      onChange={e => setOverride(activeStation, check.key, 'max', e.target.value)}
                      placeholder={String(check.max)}
                      className="field-input w-full text-xs" style={{ padding: '4px 8px' }}
                    />
                  </div>
                </div>
                <div className="text-[11px] text-[var(--color-text-muted)] mt-1 data-value">
                  Default: {check.min} – {check.target} – {check.max} {check.unit}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex gap-3">
        <button type="submit" className="btn-primary">Save Profile</button>
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
      </div>
    </form>
  )
}
