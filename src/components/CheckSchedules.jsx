import { useState, useEffect, useCallback } from 'react'
import { STATIONS, getSchedules, saveSchedule, removeSchedule, getOverdueStations } from '../store'

const INTERVAL_OPTIONS = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hour' },
  { value: 120, label: '2 hours' },
  { value: 240, label: '4 hours' },
]

export function OverdueIndicator({ logs, onNavigate }) {
  const [overdue, setOverdue] = useState([])
  const check = useCallback(() => setOverdue(getOverdueStations(logs, getSchedules())), [logs])
  useEffect(() => { check(); const i = setInterval(check, 30000); return () => clearInterval(i) }, [check])

  useEffect(() => {
    if (overdue.length === 0 || !('Notification' in window) || Notification.permission !== 'granted') return
    for (const o of overdue) {
      if (o.overdueBy <= 1) new Notification('PackLine QC — Inspection Due', { body: `${STATIONS[o.station]?.name} inspection is overdue` })
    }
  }, [overdue])

  return null
}

export default function CheckSchedules() {
  const [schedules, setSchedules] = useState(getSchedules)
  const [notifStatus, setNotifStatus] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied')

  function handleSave(station, minutes) {
    if (minutes) saveSchedule(station, minutes); else removeSchedule(station)
    setSchedules(getSchedules())
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="section-header" style={{ paddingBottom: '8px', marginBottom: '4px', borderBottom: 'none' }}>Inspection Schedules</div>
          <p className="text-[11px] text-[var(--color-text-muted)]">Configure inspection intervals per station. Overdue alerts appear on the dashboard.</p>
        </div>
        {notifStatus === 'granted' ? (
          <span className="text-[11px] text-[var(--color-status-pass)] font-semibold flex items-center gap-2"><span className="led led-pass" style={{width:8,height:8}} />Enabled</span>
        ) : notifStatus === 'denied' ? (
          <span className="text-[11px] text-[var(--color-status-fail)]">Blocked — enable in Chrome site settings</span>
        ) : (
          <button onClick={async () => {
            try {
              const p = await Notification.requestPermission()
              setNotifStatus(p)
              if (p === 'granted') new Notification('PackLine QC', { body: 'Notifications enabled' })
            } catch { setNotifStatus('denied') }
          }} className="btn-primary text-[11px]" style={{ padding: '6px 12px' }}>Enable Notifications</button>
        )}
      </div>

      <div className="space-y-1">
        {Object.entries(STATIONS).map(([key, s]) => {
          const current = schedules[key]?.intervalMinutes || ''
          return (
            <div key={key} className="flex items-center gap-4 rounded px-4 py-2.5"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border-subtle)' }}>
              <span className="station-badge">{s.abbr}</span>
              <span className="text-xs text-[var(--color-text-secondary)] flex-1">{s.name}</span>
              <select value={current} onChange={e => handleSave(key, Number(e.target.value))}
                className="field-input text-xs" style={{ padding: '6px 12px' }}>
                <option value="">No schedule</option>
                {INTERVAL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {current && <span className="text-[11px] text-[var(--color-text-muted)] data-value">every {current}m</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
