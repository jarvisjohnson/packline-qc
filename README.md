# PackLine QC — Packaging Line Quality Control System

## THIS IS CRITICAL INFRASTRUCTURE

This application is used in production by brewery packaging lines. Real operators depend on it every shift to log quality control inspections, generate compliance reports, and make hold/release decisions that affect product safety.

**Every change to this codebase must be treated with the care of food production software.**

Before you modify anything, read this entire document.

---

## Non-Negotiable Rules

1. **Run `npm test` before every commit.** All 69 tests must pass. No exceptions. No skipping. No `--force`.

2. **Never delete or weaken a test.** Tests can be added. Tests can be made stricter. Tests cannot be removed or loosened unless the underlying feature is formally deprecated with a migration path.

3. **Never change evaluation logic (`evaluateCheck`) without verifying the full matrix.** This function determines PASS/WARN/FAIL for every measurement on the packaging line. A bug here means out-of-spec product gets released or in-spec product gets quarantined. Both cost real money and can cause regulatory action.

4. **Never change SPC calculations without mathematical verification.** The `calcSPC`, `calcCpk`, and `detectWesternElectricViolations` functions implement published statistical standards. Changes must reference the specific standard being implemented (e.g., ASTM E2587, Montgomery's "Introduction to SPC", Western Electric SQC Handbook).

5. **Never change the localStorage schema without a migration.** Production sites have months of QC data in localStorage. If you rename a key, change a field name, or restructure the data shape, existing data becomes invisible or corrupted. Any schema change must include a migration function that runs on app load and transforms old data to the new shape.

6. **Never change units without updating all consumers.** Fill level is in mL, temperature in °C, seam dimensions in mm, pressure in bar. If you change a unit, you must update: the DEFAULT_CHECKS definition, every spec profile stored in localStorage, the PDF report, the SPC charts, and the evaluation logic. Missing one creates silent data corruption.

7. **Never break the audit trail.** Every batch status change (created → running → hold → released/destroyed) must append to the `auditTrail` array with timestamp, action, operator, and reason. This is a compliance requirement. The audit trail is included in PDF reports that get physically signed and filed.

8. **The PDF report is a legal document.** It gets printed, signed by the QC Operator and QA Manager, and filed for regulatory inspection. Changes to `RunReport.js` must be reviewed for: correct data inclusion, accurate out-of-spec highlighting, proper sign-off section, and page numbering.

---

## Architecture

```
src/
├── store.js                 ← Single source of truth. All data access, all business logic.
├── App.jsx                  ← Tab router and state management
├── components/
│   ├── Dashboard.jsx        ← Live run, operator, trend charts, timeline, overdue alerts
│   ├── LogForm.jsx          ← New inspection form with auto-fill from live run
│   ├── LogTable.jsx         ← Inspection history with filters
│   ├── BatchManager.jsx     ← Batch CRUD, hold/release, PDF report trigger
│   ├── SPCCharts.jsx        ← I-MR control charts, Cpk, Western Electric rules
│   ├── CheckSchedules.jsx   ← Per-station interval configuration
│   ├── SpecProfiles.jsx     ← Per-product spec override editor
│   ├── DateCodeScanner.jsx  ← Camera capture → crop → Tesseract OCR
│   ├── RunReport.js         ← PDF generation (jsPDF + autotable)
│   └── Header.jsx           ← App header
├── store.test.js            ← 69 tests covering all store functions
└── test-setup.js            ← Test environment (localStorage mock)
```

### Data Flow

All data goes through `store.js`. Components never touch localStorage directly.

```
User Action → Component → store.js function → localStorage → store.js read → Component render
```

The live run creates BOTH a `LIVE_RUN_KEY` entry (for fast Dashboard access) AND a batch record in `BATCHES_KEY` (for the Batches tab and PDF reports). When the run ends, the live run key is cleared and the batch record is updated to `released`.

### Key Functions (store.js)

| Function | What It Does | Test Coverage |
|----------|-------------|---------------|
| `evaluateCheck(check, value)` | PASS/WARN/FAIL/MISSING for a single measurement | 10 tests |
| `calcSPC(values)` | Mean, sigma, UCL/LCL for control charts | 5 tests |
| `calcCpk(values, min, max)` | Process capability index | 2 tests |
| `detectWesternElectricViolations(values, spc)` | Rules 1-3 violation detection | 4 tests |
| `startLiveRun(run)` / `endLiveRun(op, reason)` | Production run lifecycle | 5 tests |
| `updateBatchStatus(id, status, reason, op)` | Hold/release with audit trail | 6 tests |
| `getChecksForStation(station, profileId)` | Spec profile override resolution | 3 tests |
| `getOverdueStations(logs, schedules)` | Overdue inspection detection | 3 tests |
| `getStats(logs)` | Dashboard statistics (24h window) | 3 tests |

---

## Running Tests

```bash
npm test          # Run all tests once (CI mode)
npm run test:watch  # Watch mode for development
```

**Expected output:** `69 passed (69)` in under 1 second.

If any test fails, do not commit. Fix the issue first.

---

## Adding Features

### Before You Start

1. Read the existing tests in `store.test.js`
2. Understand the data flow through `store.js`
3. Check if the feature affects evaluation logic, SPC, or the PDF report

### While Building

1. Write the test FIRST for any new store function
2. Run `npm test` after every significant change
3. If you modify a component, verify it still works at 375px width (mobile)

### Before Committing

1. `npm test` — all pass
2. `npm run build` — no errors
3. Manual smoke test: start a run, log a check, end the run, generate PDF

---

## Test Plan — Proving It Works

This is the concrete test plan that must pass before any release. It covers every feature as built.

### Unit Tests (automated — `npm test`)

All 69 tests in `store.test.js` covering:

- Station configuration (8 stations, metric units, frequencies)
- Evaluation logic (pass/warn/fail/missing for numeric and boolean)
- Boundary conditions (exact min/max, negative values, decimal precision)
- Operator persistence
- Log CRUD (add, delete, sort order)
- Live run lifecycle (start, end, batch creation, log association)
- Batch workflow (all state transitions, audit trail, live run clearing)
- Spec profiles (CRUD, override application, non-overridden preservation)
- Schedules (CRUD, default initialization, idempotency)
- Overdue detection (no false positives on empty data, correct detection)
- Date code records (CRUD, sort order)
- SPC math (mean, moving ranges, sigma estimation, UCL/LCL, Cpk)
- Western Electric rules (Rule 1: beyond 3σ, Rule 2: 8 consecutive, Rule 3: 6 trending)
- Dashboard stats (pass rate calculation, 24h window)
- Full integration workflow (start → inspect → hold → resume → inspect → end → verify)

### Manual Smoke Tests (before every release)

Run these in the browser at the deployed URL.

**M1: Fresh Start**
- Clear localStorage (DevTools → Application → Clear site data)
- Load the app — should show Dashboard with empty state
- Verify all 8 tabs are accessible and render without errors

**M2: Operator Sign-In**
- Type operator name on Dashboard
- Navigate to New Inspection — operator should be pre-filled
- Reload the page — operator should persist

**M3: Start Production Run**
- Click "Start Production Run" on Dashboard
- Fill in batch ID, product name, style, package format
- Click "Start Run"
- Verify: green pulse dot, elapsed timer, "New Inspection" button, trend chart placeholders

**M4: Log Filler Inspection (All Pass)**
- Go to New Inspection, select Filler station
- Verify batch and operator are pre-filled
- Enter: fill level 355, DO 40, CO2 2.6, temp 1.5, No Foam-over PASS
- All cards should glow green
- Submit — redirects to History

**M5: Log Filler Inspection (With Fail)**
- New Inspection → Filler
- Enter: fill level 365 (above max 360)
- Card should glow red
- Submit
- Go to Dashboard — trend chart should show 2 data points
- Verify the timeline shows both checks with correct pass/fail indicators

**M6: Log Seamer Inspection**
- New Inspection → Seamer/Crowner
- Enter seam height, thickness, countersink values
- Set Visual Inspection OK to PASS
- Submit

**M7: Put Batch on Hold**
- Go to Batches tab
- Click "Status" on the active batch
- Select "On Hold", enter operator name and reason
- Verify: yellow "On Hold" badge, audit trail entry

**M8: Resume and Release**
- Click "Status" again → select "Running" with reason
- Click "Status" again → select "Released" with reason
- Verify: batch moves to Closed Batches section
- Verify: live run indicator disappears from Dashboard

**M9: Generate PDF Report**
- In Batches tab, find the completed batch
- Click "PDF Report"
- Open the downloaded PDF and verify:
  - Run details (batch ID, beer name, times, duration)
  - Summary stats (correct pass rate)
  - Filler checks table with values and out-of-spec highlighting
  - Seamer checks table
  - Audit trail (started → hold → running → released)
  - Sign-off lines at bottom
  - Page numbers and footer

**M10: SPC Charts**
- Go to SPC Analysis tab
- Select Filler station, Fill Level metric
- Verify control chart renders with UCL, LCL, mean lines
- Verify data points are plotted correctly
- Check that Cpk badge displays

**M11: Spec Profiles**
- Go to Spec Profiles tab
- Create a profile with custom filler limits (e.g., min 340, max 370)
- Start a new production run using this profile
- Log a filler check with value 345 — should show PASS (not fail, which it would be under default specs)

**M12: Check Schedules**
- Go to Schedules tab
- Verify all 8 stations have pre-populated intervals
- Change Filler to 15 min
- Verify the schedule persists after page reload

**M13: Date Code Scanner**
- Go to Date Code tab
- Upload a PNG image with text
- Draw a crop rectangle around the text
- Click "Scan Selected Area"
- Verify OCR result appears
- Mark as Correct/Incorrect
- Save and verify it appears in Scan History with thumbnail

**M14: Delete Log (With Confirmation)**
- Go to Log History
- Expand a log entry
- Click "Delete record"
- Verify confirmation dialog appears
- Cancel — record should still exist
- Delete again and confirm — record should disappear

**M15: Mobile Responsiveness**
- Open Chrome DevTools, set viewport to 375px width
- Verify all 8 nav tabs are visible in 4x2 grid
- Verify forms are usable (full-width inputs, adequate touch targets)
- Verify stat cards stack in 2x2 grid
- Verify trend charts are readable

---

## Tech Stack

- React 19, Vite 8, Tailwind CSS 4
- Chart.js + react-chartjs-2 (SPC and trend charts)
- Tesseract.js 7 (date code OCR)
- heic2any (iPhone HEIC photo conversion)
- jsPDF + jspdf-autotable (PDF reports)
- date-fns (date formatting)
- uuid (ID generation)
- Vitest (testing)
- All client-side, localStorage persistence, zero backend
