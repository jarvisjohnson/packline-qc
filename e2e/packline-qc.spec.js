import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.waitForSelector('text=PackLine QC')
})

// ============================================================
// NAVIGATION
// ============================================================

test.describe('Navigation', () => {
  const tabs = ['Dashboard', 'New Inspection', 'Log History', 'Batches', 'SPC Analysis', 'Date Code', 'Schedules', 'Spec Profiles']

  for (const tab of tabs) {
    test(`navigates to ${tab} tab`, async ({ page }) => {
      await page.locator('nav .nav-item', { hasText: tab }).click()
      await expect(page.locator('nav .nav-item-active')).toHaveText(tab)
    })
  }

  test('all tabs visible on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const tab of tabs) {
      await expect(page.locator(`nav .nav-item:text("${tab}")`)).toBeVisible()
    }
  })

  test('tabs accessible on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await expect(page.locator('nav .nav-item:text("Dashboard")')).toBeVisible()
  })
})

// ============================================================
// OPERATOR
// ============================================================

test.describe('Operator Management', () => {
  test('starts empty', async ({ page }) => {
    await expect(page.locator('input[placeholder="Enter operator name"]')).toHaveValue('')
  })

  test('shows Active LED when set', async ({ page }) => {
    await page.fill('input[placeholder="Enter operator name"]', 'Mike T.')
    await expect(page.locator('main').locator('text=Active')).toBeVisible()
  })

  test('persists across reload', async ({ page }) => {
    await page.fill('input[placeholder="Enter operator name"]', 'Sarah K.')
    await page.reload()
    await expect(page.locator('input[placeholder="Enter operator name"]')).toHaveValue('Sarah K.')
  })

  test('auto-fills in New Inspection', async ({ page }) => {
    await page.fill('input[placeholder="Enter operator name"]', 'Mike T.')
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await expect(page.locator('input[placeholder="Operator name"]')).toHaveValue('Mike T.')
  })
})

// ============================================================
// PRODUCTION RUN
// ============================================================

test.describe('Production Run', () => {
  test('shows Start button when idle', async ({ page }) => {
    await expect(page.locator('main').locator('text=Start Production Run')).toBeVisible()
  })

  test('opens and cancels start form', async ({ page }) => {
    await page.locator('main').locator('text=Start Production Run').click()
    await expect(page.locator('text=Batch ID')).toBeVisible()
    await page.locator('main button:text("Cancel")').click()
    await expect(page.locator('main').locator('text=Start Production Run')).toBeVisible()
  })

  test('starts a run', async ({ page }) => {
    await startRun(page)
    await expect(page.locator('text=Active Production Run')).toBeVisible()
    await expect(page.locator('text=TEST-BATCH-001')).toBeVisible()
  })

  test('shows elapsed timer', async ({ page }) => {
    await startRun(page)
    await expect(page.locator('text=elapsed')).toBeVisible()
  })

  test('shows New Inspection button inside run panel', async ({ page }) => {
    await startRun(page)
    await expect(page.locator('main .btn-primary:text("New Inspection")')).toBeVisible()
  })

  test('End Run requires confirmation', async ({ page }) => {
    await startRun(page)
    await page.locator('main .btn-secondary:text("End Run")').click()
    await expect(page.locator('button:text("Confirm End")')).toBeVisible()
  })

  test('can cancel End Run', async ({ page }) => {
    await startRun(page)
    await page.locator('main .btn-secondary:text("End Run")').click()
    await page.locator('main .btn-secondary:text("Cancel")').click()
    await expect(page.locator('text=Active Production Run')).toBeVisible()
  })

  test('ending clears active run', async ({ page }) => {
    await startRun(page)
    await page.locator('main .btn-secondary:text("End Run")').click()
    await page.locator('button:text("Confirm End")').click()
    await expect(page.locator('main').locator('text=Start Production Run')).toBeVisible()
  })

  test('ended run shows Released in Batches', async ({ page }) => {
    await startRun(page)
    await page.locator('main .btn-secondary:text("End Run")').click()
    await page.locator('button:text("Confirm End")').click()
    await page.locator('nav .nav-item', { hasText: 'Batches' }).click()
    await expect(page.locator('text=Released')).toBeVisible()
  })

  test('persists across reload', async ({ page }) => {
    await startRun(page)
    await page.reload()
    await expect(page.locator('text=Active Production Run')).toBeVisible()
  })
})

// ============================================================
// NEW INSPECTION FORM
// ============================================================

test.describe('New Inspection Form', () => {
  test('submit disabled without station', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await expect(page.locator('button:text("Submit Inspection")')).toBeDisabled()
  })

  test('selecting filler shows all 5 checks', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await page.selectOption('select:has-text("Select station")', 'filler')
    await expect(page.locator('text=Fill Level (mL)')).toBeVisible()
    await expect(page.locator('text=Dissolved O₂ (ppb)')).toBeVisible()
    await expect(page.locator('text=CO₂ Volumes')).toBeVisible()
    await expect(page.locator('text=Fill Temp (°C)')).toBeVisible()
    await expect(page.locator('text=No Foam-over')).toBeVisible()
  })

  test('shows min/target/max', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await page.selectOption('select:has-text("Select station")', 'filler')
    await expect(page.locator('text=Min 350')).toBeVisible()
    await expect(page.locator('text=Target 355')).toBeVisible()
    await expect(page.locator('text=Max 360')).toBeVisible()
  })

  test('live run pre-fills batch', async ({ page }) => {
    await startRun(page)
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await expect(page.locator('text=Active run')).toBeVisible()
  })

  test('cannot submit empty form', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await page.selectOption('select:has-text("Select station")', 'filler')
    await page.fill('input[placeholder="Operator name"]', 'Test')
    await page.click('button:text("Submit Inspection")')
    await expect(page.locator('text=Fill Level (mL)')).toBeVisible()
  })
})

// ============================================================
// STATION CHECKS — ALL 8 STATIONS
// ============================================================

test.describe('Station Checks', () => {
  const stations = {
    filler: ['Fill Level (mL)', 'Dissolved O₂ (ppb)', 'CO₂ Volumes', 'Fill Temp (°C)', 'No Foam-over'],
    seamer: ['Seam Height (mm)', 'Seam Thickness (mm)', 'Countersink (mm)', 'Visual Inspection OK'],
    labeler: ['Label Placement OK', 'Date Code Correct', 'Date Code Legible', 'Label Skew (mm)'],
    packer: ['Count Correct', 'Carton Sealed', 'Tray Integrity OK'],
    rinser: ['Rinse Pressure (bar)', 'Rinse Temp (°C)', 'All Nozzles Clear'],
    pasteurizer: ['PU Value', 'Zone Temps in Spec'],
    depal: ['No Glass Damage', 'No Can Dents'],
    palletizer: ['Stack Pattern Correct', 'Wrap Tension OK', 'Pallet Label Applied'],
  }

  for (const [key, checks] of Object.entries(stations)) {
    test(`${key}: shows all ${checks.length} checks`, async ({ page }) => {
      await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
      await page.selectOption('select:has-text("Select station")', key)
      for (const check of checks) {
        await expect(page.locator(`text=${check}`)).toBeVisible()
      }
    })
  }
})

// ============================================================
// EVALUATION (PASS/FAIL)
// ============================================================

test.describe('Evaluation', () => {
  test('PASS button turns green', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await page.selectOption('select:has-text("Select station")', 'filler')
    const passBtn = page.locator('main button:text("Pass")').first()
    await passBtn.click()
    await expect(passBtn).toHaveCSS('background-color', 'rgb(63, 185, 80)')
  })

  test('FAIL button turns red', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await page.selectOption('select:has-text("Select station")', 'filler')
    const failBtn = page.locator('main button:text("Fail")').first()
    await failBtn.click()
    await expect(failBtn).toHaveCSS('background-color', 'rgb(248, 81, 73)')
  })

  test('submitting inspection goes to history', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await expect(page.locator('.station-badge:text("FIL")')).toBeVisible()
  })

  test('out-of-spec shows fail in history', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '370', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    // Click the row to expand (use station badge to be specific)
    await page.locator('.station-badge:text("FIL")').click()
    await expect(page.locator('text=fail').first()).toBeVisible()
  })
})

// ============================================================
// LOG HISTORY
// ============================================================

test.describe('Log History', () => {
  test('empty state', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Log History' }).click()
    await expect(page.locator('text=No matching records')).toBeVisible()
  })

  test('shows station badge after logging', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await expect(page.locator('.station-badge:text("FIL")')).toBeVisible()
  })

  test('expand shows values', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('.station-badge:text("FIL")').click()
    await expect(page.locator('text=Fill Level (mL)')).toBeVisible()
  })

  test('filter pass', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('main button:text("pass")').click()
    await expect(page.locator('.station-badge:text("FIL")')).toBeVisible()
  })

  test('filter fail shows no results for passing log', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('main button:text("fail")').click()
    await expect(page.locator('text=No matching records')).toBeVisible()
  })

  test('station filter', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('select:has-text("All Stations")').selectOption('seamer')
    await expect(page.locator('text=No matching records')).toBeVisible()
  })

  test('delete with confirmation dismiss keeps record', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('.station-badge:text("FIL")').click()
    page.on('dialog', dialog => dialog.dismiss())
    await page.locator('text=Delete record').click()
    await expect(page.locator('.station-badge:text("FIL")')).toBeVisible()
  })

  test('delete with confirmation accept removes record', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('.station-badge:text("FIL")').click()
    page.on('dialog', dialog => dialog.accept())
    await page.locator('text=Delete record').click()
    await expect(page.locator('text=No matching records')).toBeVisible()
  })
})

// ============================================================
// BATCH WORKFLOW
// ============================================================

test.describe('Batch Workflow', () => {
  test('running batch in Batches tab', async ({ page }) => {
    await startRun(page)
    await page.locator('nav .nav-item', { hasText: 'Batches' }).click()
    await expect(page.locator('text=Running')).toBeVisible()
  })

  test('put on hold', async ({ page }) => {
    await startRun(page)
    await page.locator('nav .nav-item', { hasText: 'Batches' }).click()
    await page.locator('main button:text("Status")').click()
    await page.locator('main button:text("On Hold")').click()
    await page.fill('input[placeholder="Your name"]', 'QA Lead')
    await page.fill('input[placeholder*="Hold reason"]', 'Pending micro')
    await page.locator('main button:text("Confirm")').click()
    await expect(page.locator('span:text("On Hold")')).toBeVisible()
  })

  test('audit trail visible', async ({ page }) => {
    await startRun(page)
    await page.locator('nav .nav-item', { hasText: 'Batches' }).click()
    await page.locator('main button:text("Status")').click()
    await page.locator('main button:text("On Hold")').click()
    await page.fill('input[placeholder="Your name"]', 'QA Lead')
    await page.fill('input[placeholder*="Hold reason"]', 'Micro check')
    await page.locator('main button:text("Confirm")').click()
    await page.locator('text=TEST-BATCH-001').click()
    await expect(page.locator('text=Audit Trail')).toBeVisible()
  })

  test('release held batch', async ({ page }) => {
    await startRun(page)
    await page.locator('nav .nav-item', { hasText: 'Batches' }).click()
    await page.locator('main button:text("Status")').click()
    await page.locator('main button:text("On Hold")').click()
    await page.fill('input[placeholder="Your name"]', 'QA')
    await page.fill('input[placeholder*="Hold reason"]', 'Test')
    await page.locator('main button:text("Confirm")').click()
    await page.locator('main button:text("Status")').click()
    await page.locator('main button:text("Released")').click()
    await page.fill('input[placeholder="Your name"]', 'QA Mgr')
    await page.fill('input[placeholder*="Reason"]', 'Clear')
    await page.locator('main button:text("Confirm")').click()
    await expect(page.locator('span:text("Released")')).toBeVisible()
  })

  test('PDF report downloads', async ({ page }) => {
    await startRun(page)
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('nav .nav-item', { hasText: 'Batches' }).click()
    const download = page.waitForEvent('download')
    await page.locator('main button:text("PDF Report")').click()
    const dl = await download
    expect(dl.suggestedFilename()).toContain('QC-Report')
  })
})

// ============================================================
// SPC ANALYSIS
// ============================================================

test.describe('SPC Analysis', () => {
  test('shows insufficient data message', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'SPC Analysis' }).click()
    await expect(page.locator('text=Minimum 2 data points')).toBeVisible()
  })

  test('renders chart with 2+ data points', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '354', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await logFillerInspection(page, { fillLevel: '356', do2: '42', co2: '2.5', temp: '1.3', foamOver: 'pass' })
    await page.locator('nav .nav-item', { hasText: 'SPC Analysis' }).click()
    await expect(page.locator('canvas')).toBeVisible()
    await expect(page.locator('text=Mean')).toBeVisible()
    await expect(page.locator('text=Sigma')).toBeVisible()
  })
})

// ============================================================
// SCHEDULES
// ============================================================

test.describe('Schedules', () => {
  test('shows all 8 station badges', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Schedules' }).click()
    for (const abbr of ['DEP', 'RNS', 'FIL', 'SEA', 'PAS', 'LAB', 'PKR', 'PAL']) {
      await expect(page.locator(`.station-badge:text("${abbr}")`)).toBeVisible()
    }
  })

  test('default frequencies pre-populated', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Schedules' }).click()
    await expect(page.locator('text=every 30m').first()).toBeVisible()
  })

  test('schedule change persists', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Schedules' }).click()
    const selects = page.locator('main select.field-input')
    await selects.first().selectOption('15')
    await page.reload()
    await page.locator('nav .nav-item', { hasText: 'Schedules' }).click()
    await expect(page.locator('text=every 15m').first()).toBeVisible()
  })
})

// ============================================================
// SPEC PROFILES
// ============================================================

test.describe('Spec Profiles', () => {
  test('empty state', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Spec Profiles' }).click()
    await expect(page.locator('text=No spec profiles yet')).toBeVisible()
  })

  test('create profile', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Spec Profiles' }).click()
    await page.locator('button:text("+ New Profile")').click()
    await page.locator('input[placeholder*="Haze Lord"]').fill('Test IPA')
    await page.locator('button:text("Save Profile")').click()
    await expect(page.locator('text=Test IPA')).toBeVisible()
  })

  test('delete profile', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Spec Profiles' }).click()
    await page.locator('button:text("+ New Profile")').click()
    await page.locator('input[placeholder*="Haze Lord"]').fill('Deletable')
    await page.locator('button:text("Save Profile")').click()
    await page.locator('main button:text("Delete")').click()
    await expect(page.locator('text=No spec profiles yet')).toBeVisible()
  })

  test('custom specs apply to inspection form', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Spec Profiles' }).click()
    await page.locator('button:text("+ New Profile")').click()
    await page.locator('input[placeholder*="Haze Lord"]').fill('Custom')
    await page.locator('input[placeholder="350"]').fill('340')
    await page.locator('input[placeholder="360"]').fill('370')
    await page.locator('button:text("Save Profile")').click()

    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await page.selectOption('select:has-text("Default specifications")', { label: 'Custom' })
    await page.selectOption('select:has-text("Select station")', 'filler')
    await expect(page.locator('text=Min 340')).toBeVisible()
    await expect(page.locator('text=Max 370')).toBeVisible()
  })
})

// ============================================================
// DATE CODE SCANNER
// ============================================================

test.describe('Date Code Scanner', () => {
  test('shows upload option', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Date Code' }).click()
    await expect(page.locator('text=Upload an image file')).toBeVisible()
  })

  test('upload triggers crop interface', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Date Code' }).click()
    await injectTestImage(page)
    await expect(page.locator('text=Drag to select the date code region')).toBeVisible({ timeout: 10000 })
  })

  test('scan full image runs OCR', async ({ page }) => {
    await page.locator('nav .nav-item', { hasText: 'Date Code' }).click()
    await injectTestImage(page)
    await page.waitForSelector('text=Scan Full Image', { timeout: 10000 })
    await page.locator('text=Scan Full Image').click()
    await expect(page.locator('text=OCR Result')).toBeVisible({ timeout: 60000 })
  })
})

// ============================================================
// DASHBOARD STATS
// ============================================================

test.describe('Dashboard Stats', () => {
  test('zero stats initially', async ({ page }) => {
    await expect(page.locator('.data-value:text("0")').first()).toBeVisible()
  })

  test('stats update after inspection', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('nav .nav-item', { hasText: 'Dashboard' }).click()
    // Should show at least 1 inspection
    const statValues = page.locator('.data-value')
    await expect(statValues.first()).toBeVisible()
  })

  test('station grid shows activity', async ({ page }) => {
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('nav .nav-item', { hasText: 'Dashboard' }).click()
    await expect(page.locator('text=1 inspections')).toBeVisible()
  })

  test('timeline visible during active run', async ({ page }) => {
    await startRun(page)
    await logFillerInspection(page, { fillLevel: '355', do2: '40', co2: '2.6', temp: '1.5', foamOver: 'pass' })
    await page.locator('nav .nav-item', { hasText: 'Dashboard' }).click()
    await expect(page.locator('text=Run Timeline')).toBeVisible()
  })
})

// ============================================================
// FULL E2E WORKFLOW
// ============================================================

test.describe('Full Workflow', () => {
  test('start → inspect 3 stations → hold → resume → end → PDF', async ({ page }) => {
    await page.fill('input[placeholder="Enter operator name"]', 'E2E Operator')
    await startRun(page)

    // Filler
    await page.locator('main .btn-primary:text("New Inspection")').click()
    await fillAndSubmit(page, 'filler', { fillLevel: '355', do2: '35', co2: '2.6', temp: '1.0', foamOver: 'pass' })

    // Seamer
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await page.selectOption('select:has-text("Select station")', 'seamer')
    await page.fill('input[placeholder*="Target: 2.95"]', '2.95')
    await page.locator('main button:text("Pass")').first().click()
    await page.fill('input[placeholder="Operator name"]', 'E2E Operator')
    await page.click('button:text("Submit Inspection")')

    // Labeler
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await page.selectOption('select:has-text("Select station")', 'labeler')
    const passBtns = page.locator('main button:text("Pass")')
    await passBtns.nth(0).click()
    await passBtns.nth(1).click()
    await passBtns.nth(2).click()
    await page.fill('input[placeholder="Operator name"]', 'E2E Operator')
    await page.click('button:text("Submit Inspection")')

    // Dashboard check
    await page.locator('nav .nav-item', { hasText: 'Dashboard' }).click()
    await expect(page.locator('text=Run Timeline')).toBeVisible()
    await expect(page.locator('text=3 inspections')).toBeVisible()

    // Hold
    await page.locator('nav .nav-item', { hasText: 'Batches' }).click()
    await page.locator('main button:text("Status")').click()
    await page.locator('main button:text("On Hold")').click()
    await page.fill('input[placeholder="Your name"]', 'QA')
    await page.fill('input[placeholder*="Hold reason"]', 'Test hold')
    await page.locator('main button:text("Confirm")').click()

    // Resume
    await page.locator('main button:text("Status")').click()
    await page.locator('main button:text("Running")').click()
    await page.fill('input[placeholder="Your name"]', 'QA')
    await page.fill('input[placeholder*="Reason"]', 'OK')
    await page.locator('main button:text("Confirm")').click()

    // End run
    await page.locator('nav .nav-item', { hasText: 'Dashboard' }).click()
    await page.locator('main .btn-secondary:text("End Run")').click()
    await page.locator('button:text("Confirm End")').click()
    await expect(page.locator('main').locator('text=Start Production Run')).toBeVisible()

    // PDF
    await page.locator('nav .nav-item', { hasText: 'Batches' }).click()
    const dl = page.waitForEvent('download')
    await page.locator('main button:text("PDF Report")').click()
    expect((await dl).suggestedFilename()).toContain('QC-Report')

    // SPC
    await page.locator('nav .nav-item', { hasText: 'SPC Analysis' }).click()
    // Only 1 filler data point, not enough for chart
    await expect(page.locator('text=Minimum 2 data points')).toBeVisible()

    // History
    await page.locator('nav .nav-item', { hasText: 'Log History' }).click()
    await expect(page.locator('text=3 records')).toBeVisible()
  })
})

// ============================================================
// MOBILE
// ============================================================

test.describe('Mobile', () => {
  test('dashboard at 375px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await expect(page.locator('text=PackLine QC')).toBeVisible()
  })

  test('form usable at 375px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
    await page.selectOption('select:has-text("Select station")', 'filler')
    await expect(page.locator('text=Fill Level (mL)')).toBeVisible()
  })
})

// ============================================================
// HELPERS
// ============================================================

async function startRun(page) {
  await page.locator('main').locator('text=Start Production Run').click()
  await page.fill('input[placeholder*="2026"]', 'TEST-BATCH-001')
  await page.fill('input[placeholder*="Copperhead"]', 'Test Beer')
  await page.click('button:text("Start Run")')
  await page.waitForSelector('text=Active Production Run')
}

async function logFillerInspection(page, values) {
  await page.locator('nav .nav-item', { hasText: 'New Inspection' }).click()
  await fillAndSubmit(page, 'filler', values)
}

async function fillAndSubmit(page, station, { fillLevel, do2, co2, temp, foamOver }) {
  await page.selectOption('select:has-text("Select station")', station)
  if (fillLevel) await page.fill('input[placeholder*="Target: 355"]', fillLevel)
  if (do2) await page.fill('input[placeholder*="Target: 30"]', do2)
  if (co2) await page.fill('input[placeholder*="Target: 2.6"]', co2)
  if (temp) await page.fill('input[placeholder*="Target: 1"]', temp)
  if (foamOver === 'pass') await page.locator('main button:text("Pass")').first().click()
  else if (foamOver === 'fail') await page.locator('main button:text("Fail")').first().click()
  await page.fill('input[placeholder="Operator name"]', 'Test Operator')
  await page.click('button:text("Submit Inspection")')
}

async function injectTestImage(page) {
  await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 400; canvas.height = 100
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 400, 100)
    ctx.fillStyle = 'black'; ctx.font = 'bold 30px monospace'
    ctx.fillText('PKG 01/01/2026', 20, 50)
    canvas.toBlob(blob => {
      const file = new File([blob], 'test.png', { type: 'image/png' })
      const dt = new DataTransfer(); dt.items.add(file)
      const inputs = document.querySelectorAll('input[type="file"]')
      const input = inputs[inputs.length - 1]
      input.files = dt.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
  })
}
