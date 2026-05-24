# CLAUDE.md — PackLine QC

## What This Is

Packaging line quality control system for breweries. Used in production. Real operators, real compliance, real consequences.

## Before You Touch Anything

1. Read `README.md` completely — especially the "Non-Negotiable Rules" section
2. Run `npm test` — all 69 tests must pass
3. Understand that `store.js` is the single source of truth for all data and business logic

## Commands

- `npm run dev` — start dev server
- `npm test` — run all tests (must pass before any commit)
- `npm run build` — production build

## Rules

- NEVER commit with failing tests
- NEVER delete or weaken existing tests — only add or strengthen
- NEVER change `evaluateCheck()` without verifying the full pass/warn/fail matrix
- NEVER change SPC math without citing the statistical standard
- NEVER change localStorage keys or data shape without a migration function
- NEVER change units (mL, °C, mm, bar) without updating ALL consumers
- NEVER break the audit trail — every batch status change must be logged
- The PDF report (`RunReport.js`) is a legal document — changes require extra care
- All UI text must be professional compliance language, not casual/playful
- No emojis anywhere in the UI — station abbreviation badges (FIL, SEA, LAB) instead

## Architecture

- `store.js` — all data access, business logic, SPC math, evaluation
- Components read from store, never from localStorage directly
- Live run = `LIVE_RUN_KEY` + matching batch in `BATCHES_KEY`
- Checks are evaluated at log time and results are stored immutably

## Testing

69 tests in `store.test.js` covering every store function. The full manual test plan is in `README.md`. Both must pass before release.
