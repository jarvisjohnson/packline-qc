import { v4 as uuid } from 'uuid'

const STORAGE_KEY = 'brewline-qc-logs'
const BATCHES_KEY = 'brewline-qc-batches'
const SPECS_KEY = 'brewline-qc-specs'
const SCHEDULES_KEY = 'brewline-qc-schedules'
const DATE_CODES_KEY = 'brewline-qc-datecodes'
const LIVE_RUN_KEY = 'brewline-qc-liverun'
const OPERATOR_KEY = 'brewline-qc-operator'

export const STATIONS = {
  depal: { name: 'Depalletizer', abbr: 'DEP', color: 'sky' },
  rinser: { name: 'Rinser', abbr: 'RNS', color: 'cyan' },
  filler: { name: 'Filler', abbr: 'FIL', color: 'amber' },
  seamer: { name: 'Seamer/Crowner', abbr: 'SEA', color: 'orange' },
  pasteurizer: { name: 'Pasteurizer', abbr: 'PAS', color: 'red' },
  labeler: { name: 'Labeler', abbr: 'LAB', color: 'violet' },
  packer: { name: 'Case Packer', abbr: 'PKR', color: 'emerald' },
  palletizer: { name: 'Palletizer', abbr: 'PAL', color: 'stone' },
}

// Industry standard check frequencies (minutes)
export const STATION_FREQUENCIES = {
  filler: 30,
  seamer: 240,
  labeler: 30,
  rinser: 120,
  pasteurizer: 60,
  packer: 60,
  depal: 120,
  palletizer: 120,
}

// All units metric
export const DEFAULT_CHECKS = {
  filler: [
    { key: 'fill_level', label: 'Fill Level (mL)', type: 'number', target: 355, min: 350, max: 360, unit: 'mL' },
    { key: 'dissolved_o2', label: 'Dissolved O₂ (ppb)', type: 'number', target: 30, min: 0, max: 100, unit: 'ppb' },
    { key: 'co2_volume', label: 'CO₂ Volumes', type: 'number', target: 2.6, min: 2.4, max: 2.8, unit: 'vol' },
    { key: 'temperature', label: 'Fill Temp (°C)', type: 'number', target: 1.0, min: -1.0, max: 3.5, unit: '°C' },
    { key: 'foam_over', label: 'No Foam-over', type: 'boolean' },
  ],
  seamer: [
    { key: 'seam_height', label: 'Seam Height (mm)', type: 'number', target: 2.95, min: 2.84, max: 3.05, unit: 'mm' },
    { key: 'seam_thickness', label: 'Seam Thickness (mm)', type: 'number', target: 1.22, min: 1.12, max: 1.32, unit: 'mm' },
    { key: 'countersink', label: 'Countersink (mm)', type: 'number', target: 5.46, min: 5.33, max: 5.59, unit: 'mm' },
    { key: 'visual_ok', label: 'Visual Inspection OK', type: 'boolean' },
  ],
  labeler: [
    { key: 'label_placement', label: 'Label Placement OK', type: 'boolean' },
    { key: 'date_code', label: 'Date Code Correct', type: 'boolean' },
    { key: 'date_code_legible', label: 'Date Code Legible', type: 'boolean' },
    { key: 'label_skew', label: 'Label Skew (mm)', type: 'number', target: 0, min: -2, max: 2, unit: 'mm' },
  ],
  packer: [
    { key: 'count_correct', label: 'Count Correct', type: 'boolean' },
    { key: 'carton_sealed', label: 'Carton Sealed', type: 'boolean' },
    { key: 'tray_integrity', label: 'Tray Integrity OK', type: 'boolean' },
  ],
  rinser: [
    { key: 'rinse_pressure', label: 'Rinse Pressure (bar)', type: 'number', target: 1.7, min: 1.4, max: 2.1, unit: 'bar' },
    { key: 'rinse_temp', label: 'Rinse Temp (°C)', type: 'number', target: 15.5, min: 13, max: 18, unit: '°C' },
    { key: 'nozzles_clear', label: 'All Nozzles Clear', type: 'boolean' },
  ],
  pasteurizer: [
    { key: 'pu_value', label: 'PU Value', type: 'number', target: 15, min: 10, max: 25, unit: 'PU' },
    { key: 'zone_temps_ok', label: 'Zone Temps in Spec', type: 'boolean' },
  ],
  depal: [
    { key: 'glass_damage', label: 'No Glass Damage', type: 'boolean' },
    { key: 'can_dents', label: 'No Can Dents', type: 'boolean' },
  ],
  palletizer: [
    { key: 'pattern_correct', label: 'Stack Pattern Correct', type: 'boolean' },
    { key: 'wrap_tension', label: 'Wrap Tension OK', type: 'boolean' },
    { key: 'label_applied', label: 'Pallet Label Applied', type: 'boolean' },
  ],
}

// ── Persistence helpers ──

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)) || [] } catch { return [] }
}
function loadObj(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} }
}
function save(key, data) {
  localStorage.setItem(key, JSON.stringify(data))
}

// ── Active Operator ──

export function getActiveOperator() {
  return localStorage.getItem(OPERATOR_KEY) || ''
}
export function setActiveOperator(name) {
  localStorage.setItem(OPERATOR_KEY, name)
}

// ── Live Production Run ──

export function getLiveRun() {
  try { return JSON.parse(localStorage.getItem(LIVE_RUN_KEY)) || null } catch { return null }
}

export function startLiveRun(run) {
  const entry = {
    id: uuid(),
    startedAt: new Date().toISOString(),
    status: 'running',
    ...run,
  }
  save(LIVE_RUN_KEY, entry)
  // also create a batch record
  const batches = load(BATCHES_KEY)
  batches.push({
    ...entry,
    createdAt: entry.startedAt,
    active: true,
    auditTrail: [{ action: 'started', timestamp: entry.startedAt, by: run.operator || 'System' }],
  })
  save(BATCHES_KEY, batches)
  return entry
}

export function endLiveRun(operator, reason) {
  const run = getLiveRun()
  if (!run) return
  run.status = 'ended'
  run.endedAt = new Date().toISOString()
  save(LIVE_RUN_KEY, null)
  // update the batch record
  updateBatchStatus(run.id, 'released', reason || 'Run completed', operator || 'System')
}

export function getRunLogs(runId) {
  return load(STORAGE_KEY)
    .filter(l => l.batchId === runId)
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
}

// ── QC Logs ──

export function getLogs() {
  return load(STORAGE_KEY).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
}

export function addLog(log) {
  const logs = load(STORAGE_KEY)
  const entry = { id: uuid(), timestamp: new Date().toISOString(), ...log }
  logs.push(entry)
  save(STORAGE_KEY, logs)
  return entry
}

export function deleteLog(id) {
  save(STORAGE_KEY, load(STORAGE_KEY).filter(l => l.id !== id))
}

// ── Batches ──

export const BATCH_STATUSES = {
  running: { label: 'Running', color: 'emerald', icon: '▶' },
  hold: { label: 'On Hold', color: 'yellow', icon: '⏸' },
  released: { label: 'Released', color: 'sky', icon: '✓' },
  destroyed: { label: 'Destroyed', color: 'red', icon: '✕' },
}

export function getBatches() {
  return load(BATCHES_KEY).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
}

export function addBatch(batch) {
  const batches = load(BATCHES_KEY)
  const entry = {
    id: uuid(), createdAt: new Date().toISOString(), active: true, status: 'running',
    auditTrail: [{ action: 'created', timestamp: new Date().toISOString(), by: batch.operator || 'System' }],
    ...batch,
  }
  batches.push(entry)
  save(BATCHES_KEY, batches)
  return entry
}

export function updateBatchStatus(id, newStatus, reason, operator) {
  const batches = load(BATCHES_KEY)
  const idx = batches.findIndex(b => b.id === id)
  if (idx === -1) return
  const b = batches[idx]
  b.status = newStatus
  if (newStatus === 'released' || newStatus === 'destroyed') {
    b.active = false
    b.closedAt = new Date().toISOString()
    const liveRun = getLiveRun()
    if (liveRun && liveRun.id === id) save(LIVE_RUN_KEY, null)
  }
  if (!b.auditTrail) b.auditTrail = []
  b.auditTrail.push({ action: newStatus, reason, by: operator, timestamp: new Date().toISOString() })
  save(BATCHES_KEY, batches)
}

export function closeBatch(id) {
  updateBatchStatus(id, 'released', 'Batch closed', 'System')
}

// ── Spec Profiles ──

export function getSpecProfiles() { return load(SPECS_KEY) }

export function saveSpecProfile(profile) {
  const profiles = load(SPECS_KEY)
  const existing = profiles.findIndex(p => p.id === profile.id)
  if (existing !== -1) profiles[existing] = { ...profiles[existing], ...profile }
  else profiles.push({ id: uuid(), ...profile })
  save(SPECS_KEY, profiles)
}

export function deleteSpecProfile(id) {
  save(SPECS_KEY, load(SPECS_KEY).filter(p => p.id !== id))
}

export function getChecksForStation(station, specProfileId) {
  const defaults = DEFAULT_CHECKS[station] || []
  if (!specProfileId) return defaults
  const profile = load(SPECS_KEY).find(p => p.id === specProfileId)
  if (!profile?.overrides?.[station]) return defaults
  return defaults.map(check => {
    const override = profile.overrides[station]?.[check.key]
    return override ? { ...check, ...override } : check
  })
}

// ── Schedules ──

export function getSchedules() { return loadObj(SCHEDULES_KEY) }

export function saveSchedule(station, intervalMinutes) {
  const s = loadObj(SCHEDULES_KEY)
  s[station] = { intervalMinutes, updatedAt: new Date().toISOString() }
  save(SCHEDULES_KEY, s)
}

export function removeSchedule(station) {
  const s = loadObj(SCHEDULES_KEY)
  delete s[station]
  save(SCHEDULES_KEY, s)
}

export function initDefaultSchedules() {
  const existing = loadObj(SCHEDULES_KEY)
  if (Object.keys(existing).length > 0) return
  const s = {}
  for (const [station, mins] of Object.entries(STATION_FREQUENCIES)) {
    s[station] = { intervalMinutes: mins, updatedAt: new Date().toISOString() }
  }
  save(SCHEDULES_KEY, s)
}

export function getOverdueStations(logs, schedules) {
  const now = Date.now()
  const overdue = []
  for (const [station, sched] of Object.entries(schedules)) {
    if (!sched.intervalMinutes) continue
    const lastLog = logs.find(l => l.station === station)
    if (!lastLog) continue
    const lastTime = new Date(lastLog.timestamp).getTime()
    const deadlineMs = sched.intervalMinutes * 60 * 1000
    if (now - lastTime > deadlineMs) {
      const overdueBy = Math.round((now - lastTime - deadlineMs) / 60000)
      overdue.push({ station, overdueBy, intervalMinutes: sched.intervalMinutes, lastCheck: lastLog.timestamp })
    }
  }
  return overdue
}

// ── Date Codes ──

export function getDateCodes() {
  return load(DATE_CODES_KEY).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
}
export function addDateCode(entry) {
  const codes = load(DATE_CODES_KEY)
  const record = { id: uuid(), timestamp: new Date().toISOString(), ...entry }
  codes.push(record)
  save(DATE_CODES_KEY, codes)
  return record
}

// ── Evaluation ──

export function evaluateCheck(check, value) {
  if (check.type === 'boolean') {
    if (value === undefined || value === null) return 'missing'
    return value ? 'pass' : 'fail'
  }
  const num = parseFloat(value)
  if (isNaN(num)) return 'missing'
  if (num >= check.min && num <= check.max) return 'pass'
  const range = check.max - check.min
  const deviation = num < check.min ? check.min - num : num - check.max
  if (deviation <= range * 0.25) return 'warn'
  return 'fail'
}

// ── SPC ──

export function calcSPC(values) {
  if (values.length < 2) return null
  const n = values.length
  const mean = values.reduce((s, v) => s + v, 0) / n
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)
  const stdDev = Math.sqrt(variance)
  const movingRanges = []
  for (let i = 1; i < n; i++) movingRanges.push(Math.abs(values[i] - values[i - 1]))
  const mRbar = movingRanges.reduce((s, v) => s + v, 0) / movingRanges.length
  const sigmaEst = mRbar / 1.128
  return { mean, stdDev, sigmaEst, ucl: mean + 3 * sigmaEst, lcl: mean - 3 * sigmaEst, uwl: mean + 2 * sigmaEst, lwl: mean - 2 * sigmaEst, mRbar, movingRanges }
}

export function calcCpk(values, specMin, specMax) {
  const spc = calcSPC(values)
  if (!spc || spc.sigmaEst === 0) return null
  const cpUpper = (specMax - spc.mean) / (3 * spc.sigmaEst)
  const cpLower = (spc.mean - specMin) / (3 * spc.sigmaEst)
  return { cpk: Math.min(cpUpper, cpLower), cpUpper, cpLower, ...spc }
}

export function detectWesternElectricViolations(values, spc) {
  if (!spc) return []
  const violations = []
  const { mean, ucl, lcl } = spc
  for (let i = 0; i < values.length; i++) {
    if (values[i] > ucl || values[i] < lcl) violations.push({ index: i, rule: 1, desc: 'Beyond 3σ' })
  }
  for (let i = 0; i <= values.length - 8; i++) {
    const slice = values.slice(i, i + 8)
    if (slice.every(v => v > mean) || slice.every(v => v < mean))
      violations.push({ index: i + 7, rule: 2, desc: '8 consecutive same side' })
  }
  for (let i = 0; i <= values.length - 6; i++) {
    let inc = true, dec = true
    for (let j = i + 1; j < i + 6; j++) {
      if (values[j] <= values[j - 1]) inc = false
      if (values[j] >= values[j - 1]) dec = false
    }
    if (inc || dec) violations.push({ index: i + 5, rule: 3, desc: '6 consecutive trend' })
  }
  return violations
}

// ── Stats ──

export function getStats(logs) {
  const total = logs.length
  const last24h = logs.filter(l => new Date(l.timestamp) > new Date(Date.now() - 86400000))
  let totalChecks = 0, passChecks = 0, failChecks = 0, warnChecks = 0
  for (const log of last24h) {
    if (!log.results) continue
    for (const r of log.results) {
      totalChecks++
      if (r.status === 'pass') passChecks++
      else if (r.status === 'fail') failChecks++
      else if (r.status === 'warn') warnChecks++
    }
  }
  return { totalLogs: total, last24h: last24h.length, totalChecks,
    passRate: totalChecks ? ((passChecks / totalChecks) * 100).toFixed(1) : '—', failChecks, warnChecks }
}
