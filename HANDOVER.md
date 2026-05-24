# PackLine QC — Handover Document

## What Is This?

PackLine QC is a browser-based quality control logging app for brewery packaging lines. It runs locally — no internet required after first setup, no accounts, no cloud. All data stays in your browser's localStorage.

Built with React 19 + Vite 8 + Tailwind CSS 4 + Chart.js. Custom industrial design system with JetBrains Mono + DM Sans fonts, LED status indicators, and SCADA-inspired dark theme.

---

## For the Operator — Quick Start

### Starting a Shift

1. Open Chrome → `http://localhost:5173`
2. **Enter your name** in the Operator field at the top of the Dashboard
3. **Start a Production Run** — fill in batch ID, product name, style, package type
4. The dashboard shows your live run with elapsed time, trend charts, and timeline

### Logging QC Checks

1. Click **New Inspection** (or the button on the run banner)
2. Your batch and operator are pre-filled from the live run
3. **Select the station** — Filler, Seamer, Labeler, etc.
4. Enter measurements — cards light up green/yellow/red instantly
5. Hit **Submit Inspection**

### Check Frequencies (Pre-configured, Industry Standard)

| Station | Interval | Parameters |
|---------|----------|------------|
| Filler | 30 min | Fill level (mL), DO (ppb), CO₂ (vol), temp (°C), foam-over |
| Seamer/Crowner | 4 hours | Seam height, thickness, countersink (all mm), visual |
| Labeler | 30 min | Placement, date code, legibility, skew (mm) |
| Rinser | 2 hours | Pressure (bar), temp (°C), nozzles |
| Pasteurizer | 1 hour | PU value, zone temps |
| Case Packer | 1 hour | Count, seal, tray integrity |
| Depalletizer | 2 hours | Glass damage, can dents |
| Palletizer | 2 hours | Stack pattern, wrap tension, pallet label |

### Ending a Run & Getting a Report

1. Dashboard → **End Run** → **Confirm End**
2. Batches tab → find the completed run → **PDF Report**
3. Print, sign (QC Operator + QA Manager lines at bottom), file

### Hold/Release (When Something Goes Wrong)

Batches tab → **Status** → **On Hold** (enter reason). Every status change is logged in the audit trail with who/when/why. Resume or release when cleared.

---

## Running on a Windows PC

### First-Time Setup

1. Install Node.js from https://nodejs.org (LTS version)
2. Unzip to `C:\PackLineQC\`
3. Open Command Prompt:
   ```
   cd C:\PackLineQC
   npm install
   npm run dev
   ```
4. Open Chrome → `http://localhost:5173`

### Auto-Start on Boot

Press `Win+R` → `shell:startup` → create shortcut with:
```
cmd /k "cd /d C:\PackLineQC && npm run dev"
```

---

## For Claude — Continuing the Build

Read `README.md` first — it has the non-negotiable rules. Read `CLAUDE.md` for the quick reference.

### Architecture

```
src/
├── store.js              ← All data, business logic, SPC math. NEVER modify without tests.
├── store.test.js         ← 69 unit tests. Run with: npm test
├── App.jsx               ← Tab router
├── index.css             ← Design system (CSS custom properties, LED, status-card, etc.)
├── components/
│   ├── Dashboard.jsx     ← Live run, operator, trends, timeline, overdue alerts
│   ├── LogForm.jsx       ← Inspection form with auto-fill
│   ├── LogTable.jsx      ← History with filters
│   ├── BatchManager.jsx  ← Hold/release workflow, PDF button
│   ├── SPCCharts.jsx     ← I-MR control charts, Cpk, Western Electric
│   ├── CheckSchedules.jsx
│   ├── SpecProfiles.jsx
│   ├── DateCodeScanner.jsx ← Camera → crop → Tesseract OCR
│   ├── RunReport.js      ← PDF generation (legal document)
│   └── Header.jsx
e2e/
└── packline-qc.spec.js  ← 73 Playwright E2E tests. Run with: npm run test:e2e
```

### Design System

All visual tokens are CSS custom properties in `index.css`. Components use these classes:
- `.led` `.led-pass` `.led-fail` `.led-warn` — glowing status indicators
- `.status-card` `.status-card-pass` — cards with coloured left border
- `.station-badge` — monospace abbreviation badges (FIL, SEA, LAB)
- `.data-value` — JetBrains Mono for all numbers
- `.field-input` `.field-label` — form elements
- `.btn-primary` `.btn-secondary` — buttons
- `.section-header` — uppercase tracked section headings
- `.nav-item` `.nav-item-active` — tab navigation

DO NOT introduce a second CSS framework (Blueprint, MUI, etc.) — it will fight with this system.

### Commands

```bash
npm run dev          # Start dev server
npm test             # 69 unit tests (must pass before commit)
npm run test:e2e     # 73 Playwright E2E tests
npm run test:all     # Both suites
npm run build        # Production build
```

### What's Good

- Live run workflow: start → inspect → trends → timeline → end → PDF. Complete.
- SPC with Cpk and Western Electric rules — genuinely novel for brewery tools
- Hold/release audit trail is compliance-ready
- HEIC + crop-to-region for date code OCR
- 142 total tests (69 unit + 73 E2E)
- Industrial design system with consistent CSS custom properties

### What Needs Improvement (Priority Order)

1. **Data export/import** — JSON backup button. Critical for device migration.
2. **PWA / Service Worker** — offline-first for factory floor WiFi gaps.
3. **SQLite backend** — swap localStorage for a real database. Unlocks multi-device.
4. **Operator PIN auth** — text field is not identity assurance.
5. **Shift concept** — filter by shift, shift handover notes.
6. **Can seam teardown** — dedicated form with overlap calculation.
7. **Photo attachments on inspections** — photograph defects.
8. **CSV export** — QA managers want spreadsheets.

### Things That Went Wrong (Learn From These)

- **Blueprint + Tremor**: Tried mixing Blueprint's CSS with our Tailwind system. Blueprint's light theme bled through everywhere. Two CSS systems always fight. Reverted.
- **Emoji UI**: Started with beer emojis as station icons. Looked like a hobby project for food production compliance software. Replaced with monospace abbreviation badges.
- **Sed find-and-replace reskin**: When told to "make it serious," did `sed s/stone/slate/g`. Mechanical, not intentional. The fix was stopping to design a proper system first.
- **Full-image OCR**: Tesseract on an entire photo produces garbage. Had to add a crop step.
- **HEIC images**: Browsers can't display iPhone HEIC photos. Added heic2any conversion.

### Experimental Branch

`claude/brewery-qc-tremor` has a partial Tremor rebuild (incomplete). The main branch `claude/brewery-qc` is the production version.
