import { useState, useCallback } from 'react'
import Dashboard from './components/Dashboard'
import LogForm from './components/LogForm'
import LogTable from './components/LogTable'
import BatchManager from './components/BatchManager'
import SPCCharts from './components/SPCCharts'
import CheckSchedules from './components/CheckSchedules'
import SpecProfiles from './components/SpecProfiles'
import DateCodeScanner from './components/DateCodeScanner'
import Header from './components/Header'
import { getLogs, getBatches, getSpecProfiles } from './store'

const TABS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'log', label: 'New Inspection' },
  { key: 'history', label: 'Log History' },
  { key: 'batches', label: 'Batches' },
  { key: 'spc', label: 'SPC Analysis' },
  { key: 'datecode', label: 'Date Code' },
  { key: 'schedules', label: 'Schedules' },
  { key: 'specs', label: 'Spec Profiles' },
]

export default function App() {
  const [tab, setTab] = useState('dashboard')
  const [logs, setLogs] = useState(getLogs)
  const [batches, setBatches] = useState(getBatches)
  const [tick, setTick] = useState(0)

  const refresh = useCallback(() => {
    setLogs(getLogs())
    setBatches(getBatches())
    setTick(t => t + 1)
  }, [])

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--color-panel)' }}>
      <Header />

      <nav className="sticky top-0 z-30 overflow-x-auto border-b border-[var(--color-border)]" style={{ background: 'var(--color-surface)' }}>
        <div className="flex min-w-max px-2">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`nav-item ${tab === t.key ? 'nav-item-active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6">
        {tab === 'dashboard' && <Dashboard logs={logs} key={tick} onNavigate={setTab} onRefresh={refresh} />}
        {tab === 'log' && (
          <LogForm
            batches={batches.filter(b => b.active)}
            specProfiles={getSpecProfiles()}
            onSave={() => { refresh(); setTab('history') }}
          />
        )}
        {tab === 'history' && <LogTable logs={logs} onDelete={refresh} />}
        {tab === 'batches' && <BatchManager batches={batches} logs={logs} onUpdate={refresh} />}
        {tab === 'spc' && <SPCCharts logs={logs} />}
        {tab === 'datecode' && <DateCodeScanner />}
        {tab === 'schedules' && <CheckSchedules />}
        {tab === 'specs' && <SpecProfiles />}
      </main>
    </div>
  )
}
