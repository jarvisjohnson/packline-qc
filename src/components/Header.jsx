import { useState, useEffect } from 'react'

export default function Header() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(interval)
  }, [])

  return (
    <header className="flex items-center justify-between px-6 py-4 border-b border-[var(--color-border)]" style={{ background: 'var(--color-surface)' }}>
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded flex items-center justify-center font-mono text-xs font-bold border border-[var(--color-accent)] text-[var(--color-accent)]">QC</div>
        <div>
          <div className="text-sm font-semibold text-[var(--color-text-primary)] tracking-tight">PackLine QC</div>
          <div className="text-[11px] text-[var(--color-text-muted)]">Packaging Quality Control</div>
        </div>
      </div>
      <div className="text-right font-mono text-xs">
        <div className="text-[var(--color-text-secondary)]">{now.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
        <div className="text-[var(--color-text-muted)]">{now.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })}</div>
      </div>
    </header>
  )
}
