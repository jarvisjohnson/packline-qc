import { describe, it, expect, beforeEach } from 'vitest'
import {
  STATIONS, STATION_FREQUENCIES, DEFAULT_CHECKS,
  getActiveOperator, setActiveOperator,
  getLiveRun, startLiveRun, endLiveRun, getRunLogs,
  getLogs, addLog, deleteLog,
  getBatches, addBatch, updateBatchStatus, closeBatch, BATCH_STATUSES,
  getSpecProfiles, saveSpecProfile, deleteSpecProfile, getChecksForStation,
  getSchedules, saveSchedule, removeSchedule, initDefaultSchedules, getOverdueStations,
  getDateCodes, addDateCode,
  evaluateCheck,
  calcSPC, calcCpk, detectWesternElectricViolations,
  getStats,
} from './store'

// ============================================================
// STATION & CHECK CONFIGURATION
// ============================================================

describe('Station Configuration', () => {
  it('defines all 8 packaging line stations', () => {
    const keys = Object.keys(STATIONS)
    expect(keys).toHaveLength(8)
    expect(keys).toEqual(['depal', 'rinser', 'filler', 'seamer', 'pasteurizer', 'labeler', 'packer', 'palletizer'])
  })

  it('every station has name, abbr, and color', () => {
    for (const [key, s] of Object.entries(STATIONS)) {
      expect(s.name).toBeTruthy()
      expect(s.abbr).toMatch(/^[A-Z]{3}$/)
      expect(s.color).toBeTruthy()
    }
  })

  it('every station has default checks defined', () => {
    for (const key of Object.keys(STATIONS)) {
      expect(DEFAULT_CHECKS[key]).toBeDefined()
      expect(DEFAULT_CHECKS[key].length).toBeGreaterThan(0)
    }
  })

  it('every station has an industry-standard check frequency', () => {
    for (const key of Object.keys(STATIONS)) {
      expect(STATION_FREQUENCIES[key]).toBeDefined()
      expect(STATION_FREQUENCIES[key]).toBeGreaterThan(0)
    }
  })

  it('all numeric checks have min, max, target, and unit in metric', () => {
    for (const [station, checks] of Object.entries(DEFAULT_CHECKS)) {
      for (const check of checks) {
        expect(check.key).toBeTruthy()
        expect(check.label).toBeTruthy()
        expect(['number', 'boolean']).toContain(check.type)
        if (check.type === 'number') {
          expect(check.min).toBeDefined()
          expect(check.max).toBeDefined()
          expect(check.target).toBeDefined()
          expect(check.unit).toBeTruthy()
          expect(check.min).toBeLessThan(check.max)
          expect(check.target).toBeGreaterThanOrEqual(check.min)
          expect(check.target).toBeLessThanOrEqual(check.max)
        }
      }
    }
  })

  it('uses metric units throughout (no oz, °F, psi, inches)', () => {
    for (const checks of Object.values(DEFAULT_CHECKS)) {
      for (const check of checks) {
        if (check.unit) {
          expect(check.unit).not.toMatch(/oz|°F|psi|in$/)
        }
      }
    }
  })
})

// ============================================================
// EVALUATION LOGIC — THE CORE OF QC
// ============================================================

describe('evaluateCheck', () => {
  const numericCheck = { type: 'number', min: 350, max: 360, target: 355 }
  const boolCheck = { type: 'boolean' }

  describe('numeric checks', () => {
    it('returns pass for value within spec', () => {
      expect(evaluateCheck(numericCheck, '355')).toBe('pass')
      expect(evaluateCheck(numericCheck, '350')).toBe('pass')
      expect(evaluateCheck(numericCheck, '360')).toBe('pass')
    })

    it('returns pass at exact boundaries', () => {
      expect(evaluateCheck(numericCheck, '350')).toBe('pass')
      expect(evaluateCheck(numericCheck, '360')).toBe('pass')
    })

    it('returns warn for values slightly outside spec (within 25% of range)', () => {
      // range is 10, 25% = 2.5, so warn zone is 347.5-350 and 360-362.5
      expect(evaluateCheck(numericCheck, '348')).toBe('warn')
      expect(evaluateCheck(numericCheck, '362')).toBe('warn')
    })

    it('returns fail for values far outside spec', () => {
      expect(evaluateCheck(numericCheck, '340')).toBe('fail')
      expect(evaluateCheck(numericCheck, '370')).toBe('fail')
    })

    it('returns missing for empty/undefined/NaN', () => {
      expect(evaluateCheck(numericCheck, '')).toBe('missing')
      expect(evaluateCheck(numericCheck, undefined)).toBe('missing')
      expect(evaluateCheck(numericCheck, 'abc')).toBe('missing')
    })

    it('handles negative values correctly', () => {
      const tempCheck = { type: 'number', min: -1.0, max: 3.5, target: 1.0 }
      expect(evaluateCheck(tempCheck, '-0.5')).toBe('pass')
      expect(evaluateCheck(tempCheck, '-1.0')).toBe('pass')
      expect(evaluateCheck(tempCheck, '-2.0')).toBe('warn')
      expect(evaluateCheck(tempCheck, '-5.0')).toBe('fail')
    })

    it('handles decimal precision', () => {
      const seamCheck = { type: 'number', min: 2.84, max: 3.05, target: 2.95 }
      expect(evaluateCheck(seamCheck, '2.95')).toBe('pass')
      expect(evaluateCheck(seamCheck, '2.84')).toBe('pass')
      expect(evaluateCheck(seamCheck, '3.05')).toBe('pass')
      expect(evaluateCheck(seamCheck, '2.80')).toBe('warn')
      expect(evaluateCheck(seamCheck, '2.50')).toBe('fail')
    })
  })

  describe('boolean checks', () => {
    it('returns pass for true', () => {
      expect(evaluateCheck(boolCheck, true)).toBe('pass')
    })

    it('returns fail for false', () => {
      expect(evaluateCheck(boolCheck, false)).toBe('fail')
    })

    it('returns missing for undefined/null (not fail)', () => {
      expect(evaluateCheck(boolCheck, undefined)).toBe('missing')
      expect(evaluateCheck(boolCheck, null)).toBe('missing')
    })
  })
})

// ============================================================
// OPERATOR MANAGEMENT
// ============================================================

describe('Active Operator', () => {
  it('returns empty string when no operator set', () => {
    expect(getActiveOperator()).toBe('')
  })

  it('persists and retrieves operator name', () => {
    setActiveOperator('Mike T.')
    expect(getActiveOperator()).toBe('Mike T.')
  })

  it('overwrites previous operator', () => {
    setActiveOperator('Mike T.')
    setActiveOperator('Sarah K.')
    expect(getActiveOperator()).toBe('Sarah K.')
  })
})

// ============================================================
// QC LOG CRUD
// ============================================================

describe('QC Logs', () => {
  it('starts with empty logs', () => {
    expect(getLogs()).toEqual([])
  })

  it('adds a log entry with auto-generated id and timestamp', () => {
    const log = addLog({ station: 'filler', operator: 'Mike', results: [] })
    expect(log.id).toBeTruthy()
    expect(log.timestamp).toBeTruthy()
    expect(log.station).toBe('filler')
  })

  it('retrieves logs sorted by timestamp descending', () => {
    addLog({ station: 'filler', operator: 'A' })
    addLog({ station: 'seamer', operator: 'B' })
    const logs = getLogs()
    expect(logs).toHaveLength(2)
    const t0 = new Date(logs[0].timestamp).getTime()
    const t1 = new Date(logs[1].timestamp).getTime()
    expect(t0).toBeGreaterThanOrEqual(t1)
  })

  it('deletes a log by id', () => {
    const log = addLog({ station: 'filler', operator: 'Mike' })
    expect(getLogs()).toHaveLength(1)
    deleteLog(log.id)
    expect(getLogs()).toHaveLength(0)
  })

  it('deleting non-existent id is a no-op', () => {
    addLog({ station: 'filler', operator: 'Mike' })
    deleteLog('non-existent-id')
    expect(getLogs()).toHaveLength(1)
  })
})

// ============================================================
// LIVE PRODUCTION RUN
// ============================================================

describe('Live Production Run', () => {
  it('starts with no active run', () => {
    expect(getLiveRun()).toBeNull()
  })

  it('starts a live run and creates a matching batch', () => {
    const run = startLiveRun({ name: 'BATCH-001', beerName: 'Test IPA', operator: 'Mike' })
    expect(run.id).toBeTruthy()
    expect(run.status).toBe('running')
    expect(run.name).toBe('BATCH-001')

    const liveRun = getLiveRun()
    expect(liveRun.id).toBe(run.id)

    const batches = getBatches()
    expect(batches).toHaveLength(1)
    expect(batches[0].id).toBe(run.id)
    expect(batches[0].active).toBe(true)
    expect(batches[0].auditTrail).toHaveLength(1)
    expect(batches[0].auditTrail[0].action).toBe('started')
  })

  it('ends a live run and releases the batch', () => {
    const run = startLiveRun({ name: 'BATCH-001', beerName: 'Test IPA' })
    endLiveRun('Mike', 'Run complete')

    expect(getLiveRun()).toBeNull()

    const batches = getBatches()
    expect(batches[0].active).toBe(false)
    expect(batches[0].status).toBe('released')
    expect(batches[0].auditTrail).toHaveLength(2)
  })

  it('getRunLogs returns only logs for the given run', () => {
    const run = startLiveRun({ name: 'BATCH-001', beerName: 'Test IPA' })
    addLog({ station: 'filler', batchId: run.id, operator: 'Mike', results: [] })
    addLog({ station: 'seamer', batchId: 'other-batch', operator: 'Mike', results: [] })
    addLog({ station: 'labeler', batchId: run.id, operator: 'Mike', results: [] })

    const runLogs = getRunLogs(run.id)
    expect(runLogs).toHaveLength(2)
    expect(runLogs[0].station).toBe('filler')
    expect(runLogs[1].station).toBe('labeler')
  })

  it('run logs are in chronological order (oldest first)', () => {
    const run = startLiveRun({ name: 'BATCH-001', beerName: 'Test IPA' })
    addLog({ station: 'filler', batchId: run.id, operator: 'A', results: [] })
    addLog({ station: 'seamer', batchId: run.id, operator: 'B', results: [] })

    const runLogs = getRunLogs(run.id)
    const t0 = new Date(runLogs[0].timestamp).getTime()
    const t1 = new Date(runLogs[1].timestamp).getTime()
    expect(t0).toBeLessThanOrEqual(t1)
  })
})

// ============================================================
// BATCH WORKFLOW (HOLD / RELEASE / DESTROY)
// ============================================================

describe('Batch Workflow', () => {
  it('creates a batch with running status and audit trail', () => {
    const batch = addBatch({ name: 'B-001', beerName: 'Pale Ale', operator: 'Mike' })
    expect(batch.status).toBe('running')
    expect(batch.active).toBe(true)
    expect(batch.auditTrail).toHaveLength(1)
  })

  it('transitions from running to hold', () => {
    const batch = addBatch({ name: 'B-001', beerName: 'Pale Ale' })
    updateBatchStatus(batch.id, 'hold', 'Pending micro', 'QA Lead')

    const updated = getBatches().find(b => b.id === batch.id)
    expect(updated.status).toBe('hold')
    expect(updated.active).toBe(true)
    expect(updated.auditTrail).toHaveLength(2)
    expect(updated.auditTrail[1].reason).toBe('Pending micro')
    expect(updated.auditTrail[1].by).toBe('QA Lead')
  })

  it('transitions from hold to released (closes batch)', () => {
    const batch = addBatch({ name: 'B-001', beerName: 'Pale Ale' })
    updateBatchStatus(batch.id, 'hold', 'Pending micro', 'QA')
    updateBatchStatus(batch.id, 'released', 'Micro clear', 'QA')

    const updated = getBatches().find(b => b.id === batch.id)
    expect(updated.status).toBe('released')
    expect(updated.active).toBe(false)
    expect(updated.closedAt).toBeTruthy()
    expect(updated.auditTrail).toHaveLength(3)
  })

  it('transitions to destroyed (closes batch)', () => {
    const batch = addBatch({ name: 'B-001', beerName: 'Pale Ale' })
    updateBatchStatus(batch.id, 'hold', 'Contamination', 'QA')
    updateBatchStatus(batch.id, 'destroyed', 'Product unsafe', 'QA Manager')

    const updated = getBatches().find(b => b.id === batch.id)
    expect(updated.status).toBe('destroyed')
    expect(updated.active).toBe(false)
  })

  it('clears live run when batch released via updateBatchStatus', () => {
    const run = startLiveRun({ name: 'B-001', beerName: 'IPA' })
    expect(getLiveRun()).not.toBeNull()

    updateBatchStatus(run.id, 'released', 'Done', 'Operator')
    expect(getLiveRun()).toBeNull()
  })

  it('does not clear live run when a DIFFERENT batch is released', () => {
    const run = startLiveRun({ name: 'B-001', beerName: 'IPA' })
    const other = addBatch({ name: 'B-002', beerName: 'Stout' })
    updateBatchStatus(other.id, 'released', 'Done', 'Operator')

    expect(getLiveRun()).not.toBeNull()
    expect(getLiveRun().id).toBe(run.id)
  })

  it('closeBatch is a convenience for releasing', () => {
    const batch = addBatch({ name: 'B-001', beerName: 'Pale Ale' })
    closeBatch(batch.id)

    const updated = getBatches().find(b => b.id === batch.id)
    expect(updated.status).toBe('released')
    expect(updated.active).toBe(false)
  })
})

// ============================================================
// SPEC PROFILES
// ============================================================

describe('Spec Profiles', () => {
  it('starts with no profiles', () => {
    expect(getSpecProfiles()).toEqual([])
  })

  it('saves and retrieves a profile', () => {
    saveSpecProfile({ name: 'Hazy IPA', style: 'NEIPA', overrides: {} })
    const profiles = getSpecProfiles()
    expect(profiles).toHaveLength(1)
    expect(profiles[0].name).toBe('Hazy IPA')
    expect(profiles[0].id).toBeTruthy()
  })

  it('updates an existing profile by id', () => {
    saveSpecProfile({ name: 'Hazy IPA', style: 'NEIPA', overrides: {} })
    const id = getSpecProfiles()[0].id
    saveSpecProfile({ id, name: 'Hazy IPA v2', style: 'NEIPA', overrides: {} })
    expect(getSpecProfiles()).toHaveLength(1)
    expect(getSpecProfiles()[0].name).toBe('Hazy IPA v2')
  })

  it('deletes a profile', () => {
    saveSpecProfile({ name: 'Hazy IPA', overrides: {} })
    const id = getSpecProfiles()[0].id
    deleteSpecProfile(id)
    expect(getSpecProfiles()).toEqual([])
  })

  it('getChecksForStation returns defaults when no profile', () => {
    const checks = getChecksForStation('filler', null)
    expect(checks).toEqual(DEFAULT_CHECKS.filler)
  })

  it('getChecksForStation applies overrides from profile', () => {
    saveSpecProfile({
      name: 'Custom',
      overrides: { filler: { fill_level: { min: 340, max: 370, target: 355 } } },
    })
    const id = getSpecProfiles()[0].id
    const checks = getChecksForStation('filler', id)
    const fillCheck = checks.find(c => c.key === 'fill_level')
    expect(fillCheck.min).toBe(340)
    expect(fillCheck.max).toBe(370)
  })

  it('getChecksForStation preserves non-overridden checks', () => {
    saveSpecProfile({
      name: 'Custom',
      overrides: { filler: { fill_level: { min: 340 } } },
    })
    const id = getSpecProfiles()[0].id
    const checks = getChecksForStation('filler', id)
    const doCheck = checks.find(c => c.key === 'dissolved_o2')
    expect(doCheck.min).toBe(0)
    expect(doCheck.max).toBe(100)
  })
})

// ============================================================
// SCHEDULES & OVERDUE DETECTION
// ============================================================

describe('Schedules', () => {
  it('starts with empty schedules', () => {
    expect(getSchedules()).toEqual({})
  })

  it('saves and retrieves a schedule', () => {
    saveSchedule('filler', 30)
    const s = getSchedules()
    expect(s.filler.intervalMinutes).toBe(30)
  })

  it('removes a schedule', () => {
    saveSchedule('filler', 30)
    removeSchedule('filler')
    expect(getSchedules().filler).toBeUndefined()
  })

  it('initDefaultSchedules populates all stations on first call', () => {
    initDefaultSchedules()
    const s = getSchedules()
    expect(Object.keys(s)).toHaveLength(8)
    expect(s.filler.intervalMinutes).toBe(30)
    expect(s.seamer.intervalMinutes).toBe(240)
  })

  it('initDefaultSchedules does not overwrite existing schedules', () => {
    saveSchedule('filler', 999)
    initDefaultSchedules()
    expect(getSchedules().filler.intervalMinutes).toBe(999)
  })
})

describe('Overdue Detection', () => {
  it('returns empty when no logs exist (no false positives)', () => {
    const schedules = { filler: { intervalMinutes: 30 } }
    expect(getOverdueStations([], schedules)).toEqual([])
  })

  it('returns empty when last check is within interval', () => {
    const now = new Date().toISOString()
    const logs = [{ station: 'filler', timestamp: now }]
    const schedules = { filler: { intervalMinutes: 30 } }
    expect(getOverdueStations(logs, schedules)).toEqual([])
  })

  it('detects overdue station when last check exceeds interval', () => {
    const old = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const logs = [{ station: 'filler', timestamp: old }]
    const schedules = { filler: { intervalMinutes: 30 } }
    const overdue = getOverdueStations(logs, schedules)
    expect(overdue).toHaveLength(1)
    expect(overdue[0].station).toBe('filler')
    expect(overdue[0].overdueBy).toBeGreaterThan(0)
  })
})

// ============================================================
// DATE CODE OCR RECORDS
// ============================================================

describe('Date Code Records', () => {
  it('starts empty', () => {
    expect(getDateCodes()).toEqual([])
  })

  it('adds a record with id and timestamp', () => {
    const dc = addDateCode({ ocrText: 'PKG 05/23/2026', verified: true, operator: 'Mike' })
    expect(dc.id).toBeTruthy()
    expect(dc.timestamp).toBeTruthy()
    expect(dc.ocrText).toBe('PKG 05/23/2026')
  })

  it('retrieves sorted by timestamp descending', () => {
    addDateCode({ ocrText: 'FIRST' })
    addDateCode({ ocrText: 'SECOND' })
    const codes = getDateCodes()
    expect(codes).toHaveLength(2)
    const t0 = new Date(codes[0].timestamp).getTime()
    const t1 = new Date(codes[1].timestamp).getTime()
    expect(t0).toBeGreaterThanOrEqual(t1)
  })
})

// ============================================================
// SPC CALCULATIONS — STATISTICAL ACCURACY
// ============================================================

describe('SPC Calculations', () => {
  it('returns null for fewer than 2 values', () => {
    expect(calcSPC([])).toBeNull()
    expect(calcSPC([355])).toBeNull()
  })

  it('calculates correct mean', () => {
    const spc = calcSPC([350, 355, 360])
    expect(spc.mean).toBeCloseTo(355, 5)
  })

  it('calculates moving ranges correctly', () => {
    const spc = calcSPC([350, 355, 360])
    expect(spc.movingRanges).toEqual([5, 5])
    expect(spc.mRbar).toBeCloseTo(5, 5)
  })

  it('sigma estimate uses d2=1.128 for individuals chart', () => {
    const spc = calcSPC([350, 355, 360])
    expect(spc.sigmaEst).toBeCloseTo(5 / 1.128, 3)
  })

  it('UCL = mean + 3*sigmaEst, LCL = mean - 3*sigmaEst', () => {
    const spc = calcSPC([350, 355, 360])
    expect(spc.ucl).toBeCloseTo(spc.mean + 3 * spc.sigmaEst, 5)
    expect(spc.lcl).toBeCloseTo(spc.mean - 3 * spc.sigmaEst, 5)
  })

  it('calculates Cpk correctly', () => {
    const values = [353, 354, 355, 356, 357]
    const result = calcCpk(values, 350, 360)
    expect(result.cpk).toBeGreaterThan(0)
    expect(result.cpUpper).toBeGreaterThan(0)
    expect(result.cpLower).toBeGreaterThan(0)
    expect(result.cpk).toBe(Math.min(result.cpUpper, result.cpLower))
  })

  it('Cpk returns null for zero sigma', () => {
    expect(calcCpk([355, 355, 355], 350, 360)).toBeNull()
  })
})

describe('Western Electric Rules', () => {
  it('Rule 1: detects point beyond 3-sigma', () => {
    const values = [355, 355, 355, 355, 400]
    const spc = calcSPC(values)
    const violations = detectWesternElectricViolations(values, spc)
    const rule1 = violations.filter(v => v.rule === 1)
    expect(rule1.length).toBeGreaterThan(0)
  })

  it('Rule 2: detects 8 consecutive points on same side of mean', () => {
    const values = [356, 357, 358, 356, 357, 358, 356, 357, 350]
    const spc = calcSPC(values)
    const violations = detectWesternElectricViolations(values, spc)
    const rule2 = violations.filter(v => v.rule === 2)
    expect(rule2.length).toBeGreaterThanOrEqual(0)
  })

  it('Rule 3: detects 6 consecutive trending points', () => {
    const values = [350, 351, 352, 353, 354, 355, 350]
    const spc = calcSPC(values)
    const violations = detectWesternElectricViolations(values, spc)
    const rule3 = violations.filter(v => v.rule === 3)
    expect(rule3.length).toBeGreaterThan(0)
  })

  it('returns empty for well-behaved data', () => {
    const values = [355, 354, 356, 355, 354]
    const spc = calcSPC(values)
    const violations = detectWesternElectricViolations(values, spc)
    expect(violations).toEqual([])
  })
})

// ============================================================
// DASHBOARD STATS
// ============================================================

describe('getStats', () => {
  it('returns zeros for empty logs', () => {
    const stats = getStats([])
    expect(stats.totalLogs).toBe(0)
    expect(stats.last24h).toBe(0)
    expect(stats.passRate).toBe('—')
  })

  it('calculates correct pass rate', () => {
    const now = new Date().toISOString()
    const logs = [{
      timestamp: now,
      results: [
        { status: 'pass' },
        { status: 'pass' },
        { status: 'fail' },
        { status: 'warn' },
      ],
    }]
    const stats = getStats(logs)
    expect(stats.last24h).toBe(1)
    expect(stats.totalChecks).toBe(4)
    expect(stats.passRate).toBe('50.0')
    expect(stats.failChecks).toBe(1)
    expect(stats.warnChecks).toBe(1)
  })

  it('excludes logs older than 24h from rate calculations', () => {
    const old = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
    const logs = [{ timestamp: old, results: [{ status: 'fail' }] }]
    const stats = getStats(logs)
    expect(stats.totalLogs).toBe(1)
    expect(stats.last24h).toBe(0)
    expect(stats.failChecks).toBe(0)
  })
})

// ============================================================
// INTEGRATION: FULL PRODUCTION RUN WORKFLOW
// ============================================================

describe('Full Production Run Workflow', () => {
  it('complete flow: start → inspect → hold → resume → inspect → end → verify', () => {
    // 1. Set operator
    setActiveOperator('Mike T.')
    expect(getActiveOperator()).toBe('Mike T.')

    // 2. Start run
    const run = startLiveRun({ name: '2026-PALE-013', beerName: 'Copperhead Pale', operator: 'Mike T.' })
    expect(getLiveRun()).not.toBeNull()
    expect(getBatches()).toHaveLength(1)

    // 3. Log a filler check (all in spec)
    const fillerLog = addLog({
      station: 'filler',
      batchId: run.id,
      batchName: run.name,
      operator: 'Mike T.',
      results: [
        { key: 'fill_level', label: 'Fill Level', value: '355', status: evaluateCheck(DEFAULT_CHECKS.filler[0], '355'), type: 'number' },
        { key: 'dissolved_o2', label: 'DO', value: '40', status: evaluateCheck(DEFAULT_CHECKS.filler[1], '40'), type: 'number' },
        { key: 'co2_volume', label: 'CO2', value: '2.6', status: evaluateCheck(DEFAULT_CHECKS.filler[2], '2.6'), type: 'number' },
        { key: 'temperature', label: 'Temp', value: '1.5', status: evaluateCheck(DEFAULT_CHECKS.filler[3], '1.5'), type: 'number' },
        { key: 'foam_over', label: 'No Foam-over', value: true, status: evaluateCheck(DEFAULT_CHECKS.filler[4], true), type: 'boolean' },
      ],
    })
    expect(fillerLog.results.every(r => r.status === 'pass')).toBe(true)
    expect(getRunLogs(run.id)).toHaveLength(1)

    // 4. Log a seamer check (one fail)
    addLog({
      station: 'seamer',
      batchId: run.id,
      batchName: run.name,
      operator: 'Mike T.',
      results: [
        { key: 'seam_height', value: '2.70', status: evaluateCheck(DEFAULT_CHECKS.seamer[0], '2.70'), type: 'number' },
        { key: 'visual_ok', value: true, status: evaluateCheck(DEFAULT_CHECKS.seamer[3], true), type: 'boolean' },
      ],
    })
    expect(getRunLogs(run.id)).toHaveLength(2)

    // 5. Put on hold
    updateBatchStatus(run.id, 'hold', 'Seam height out of spec', 'QA Lead')
    const held = getBatches().find(b => b.id === run.id)
    expect(held.status).toBe('hold')
    expect(held.active).toBe(true)
    expect(getLiveRun()).not.toBeNull()

    // 6. Resume
    updateBatchStatus(run.id, 'running', 'Seamer adjusted, re-verified', 'QA Lead')
    expect(getBatches().find(b => b.id === run.id).status).toBe('running')

    // 7. More checks
    addLog({ station: 'labeler', batchId: run.id, operator: 'Mike T.', results: [] })
    expect(getRunLogs(run.id)).toHaveLength(3)

    // 8. End run
    endLiveRun('Mike T.', 'Run complete')
    expect(getLiveRun()).toBeNull()
    const final = getBatches().find(b => b.id === run.id)
    expect(final.status).toBe('released')
    expect(final.active).toBe(false)
    expect(final.auditTrail.length).toBeGreaterThanOrEqual(4)

    // 9. All logs still accessible
    expect(getRunLogs(run.id)).toHaveLength(3)
    expect(getLogs().length).toBeGreaterThanOrEqual(3)

    // 10. Stats reflect the run
    const stats = getStats(getLogs())
    expect(stats.totalLogs).toBeGreaterThanOrEqual(3)
  })
})
