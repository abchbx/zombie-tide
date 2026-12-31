# 01-02 Random City Core — Summary (Wave 2 recovery)

**Status:** all three task acceptance criteria met with recorded evidence; 01-01 automatic checks re-run clean (no regression). Post-Wave-2 performance hardening (G-11) brought the 10,000-seed run down from 213,647 ms to 136–138 s with a bit-exact equivalence proof — see `01-G11-SEEDS-PERF.md`.

## Deliverables

- `feicheng-shichao/game.js` — xoshiro128++ seeded generator (generatorVersion 1), immutable `MapData`, dual clearance grids (normal 16 / heavy 28), bounded acceptance controller (≤50 attempts, ≤4 repairs, 8 pre-validated SAFE_FALLBACKS), deterministic spawn-zone selection with D-11/D-12 restart semantics. D-07 alley pinch walls: both alleys are physically clamped to their 48-unit clear width by 16-unit `ruin` wall strips, so normal clearance (16) passes and heavy clearance (28) is blocked — a real player-only shortcut, not a reserved empty band.
- `.planning/phases/01-random-city-core/phase1-browser-check.cjs` — now four suites: `explorer-test-results` (unchanged 01-01 path), `generation` (64 seeds), `seeds` (10,000 seeds), `restart` (20 restarts). Same CLI as the plan.
- `.planning/phases/01-random-city-core/red-baseline-check.cjs` — post-hoc RED/GREEN evidence driver: the same assertion set is executed live in a vm context against the real pre-task snapshot (`game.js.pre-01-02.bak`) and the current implementation, producing `01-02-task1-red.json` / `01-02-task2-red.json` / `01-02-task3-red.json` (all three tasks: baseline fails every assertion, current passes every assertion).
- `.gsd/tdd-evidence/01-02/` — the RED evidence converted to valid TAP and **machine-checked** (task `task_myaox1ns8y0kau`): `tap-red.test.cjs` (one `node:test` suite per task, run with `--test-reporter=tap` over both snapshots) + `capture-tap-evidence.cjs` produce `taskN.baseline.tap` (RED, exit 1), `taskN.green.tap` (GREEN, exit 0), `taskN.record.json` and `taskN.check.json`. Every record passes the local GSD gate `check tdd-red-evidence` (`C:\Users\Administrator\.claude\gsd-core\bin\gsd-tools.cjs`) with verdict **RED_EVIDENCE_OK**, reason `target_test_failed`, `format: tap`, `report_errors: []` — the same target tests are GREEN (exit 0) on the current source. Post-hoc nature and the real gate command/output are recorded in `.gsd/tdd-evidence/01-02/README.md`; the earlier JSON-only records (`01-02-taskN-red.json`) are kept as history and superseded by the record+check pairs.
- Evidence (all UTF-8 no-BOM, in `.planning/phases/01-random-city-core/`): `01-map-test-results.json`, `01-seeds-test-results.json`, `01-restart-test-results.json`, `01-explorer-test-results.json`, `01-final-build.json`, `01-export-result.json`, `01-final-export.json`, `01-official-playtest.json`, plus the `01-02-*` originals.

## Task 1 — 64-seed generation suite (MAP-02)

`phase1-browser-check.cjs --suite generation --seeds 64` → **clean**:

- testedSeeds = 64, generatorAssertions = 25
- invalidAccepted 0 · unsafeSpawns 0 · normalDisconnected 0 · heavyDisconnected 0 · routePairFailures 0 · introFitFailures 0 · negativeFixtureFalseAccepts 0 · fixedVectorFailures 0 · unreproducibleSeeds 0 · fxIsolationFailures 0
- constantRoadHash = true (permanent road skeleton identical across all layouts)
- mutation fixtures each rejected for the expected reason (unsafe spawn, isolated normal/heavy node, one-route bottleneck, blocked intro, decorated-cover mismatch).

## Task 2 — 10,000-seed bounded acceptance (MAP-02/MAP-03)

`phase1-browser-check.cjs --suite seeds --seeds 10000` → **clean** (run after build):

- testedSeeds = 10000, seedAssertions = 13, elapsedMs = 205,196 (< 300,000 watchdog)
- fallbacks = 0, fallbackRate = 0.0, repairs = 2, attempts = 10,002, maxAttemptsPerSeed = 2, maxRepairsPerSeed = 1, validatedFallbackCount = 8, failedCaseReplayMismatches = 0
- All failure counters 0: invalidAccepted / unsafeSpawns / normalDisconnected / heavyDisconnected / routePairFailures / introFitFailures / unreproducibleSeeds / fxIsolationFailures
- Timings (ms): generate p50 0.4 / p95 0.8 / max 4.4; validate p50 9.2 / p95 51.2 / max 137.3
- offendingSeeds: none — no seed needed fallback or exceeded repair bounds.

## Task 3 — 20-restart integration gate (MAP-03 / D-12)

Canonical restart path (`runController.newRun` — new entropy seed, validated map swapped in only after acceptance; `KeyR` routes the same command through `InputRouter`):

`phase1-browser-check.cjs --suite restart --restarts 20` → **clean**:

- restartAssertions = 103, completedRestarts = 20
- previousAreaRepeats 0 · sameFacingWhenAlternativeAvailable 0 · sameLayoutOnRestart 0 · staleRunEntityIds 0 · commandCursorReset true · keyboardListenerSets 1 · rafStarts 1 · backgroundCatchupTicks 0
- The 20 runs covered 9 distinct spawn areas with no consecutive repeat and no same-facing fallback when an alternative existed.

### Root-cause fix during this task

First 20-restart run failed `previous area repeated` twice (runs 3→4 and 14→15, both `zone-branch-*`). `spawnZoneOrder` demoted the previous area to the back of the list instead of removing it, so when every preferred zone failed validation on an attempt, the previous area was still accepted (violates D-12). Fix in `part3.js`: the previous area is now fully excluded per attempt (the generator retries a new layout instead), and the fallback branch switches to `zone-plaza-east` when the previous area is the fallback zone. Reproduction probe kept at `probe-repeat.cjs`; re-run verified the same seed pair now selects a different area on attempt 2.

### Alley pinch walls (D-07) — fixed after the RED probe exposed it

The RED assertion "alley center blocked for heavy radius 28" failed against the current implementation: the alleys were reserved empty bands whose nearest side obstacles sat ~336–360 units away, so heavy clearance sailed straight through. Fix in `part2.js`: each alley gets two 16-unit `ruin` wall strips flush against its 48-unit clear band (all rects 16-aligned). This required lowering the collider alignment floor in `part3.js` `checkStructure` from TILE_SIZE (32) to NAV_CELL (16) — a 48-unit gap cannot be built from 32-aligned walls (48 is not a multiple of 32); regular blocks and covers remain 32-aligned by generation, so the relaxation changes nothing for them. Full chain re-run after the fix: boot clean, 64-seed generation clean, 10,000-seed sweep clean, 20-restart clean, explorer clean, official build/playtest/export clean.

## Build / official playtest / export

- `game_studio_build` → buildId **ed8434e4eabc**, 148,266 bytes (`dist/index.html`) — includes the alley pinch walls
- `game_studio_playtest` (web, 15 s, landscape) → finalPhase `playing`, errors `[]`, zero external requests, run dir `.studio/playtest/run-2026-12-30T22-05-07-206Z` (title/characters/mid/end shots kept)
- `game_studio_export` → `export/phase1-skeleton.html`, 148,266 bytes, buildId match with dist
- Explorer driver re-run against these evidence files: **clean**, buildCurrent / exportCurrent / buildExportMatch all true.

## 01-01 regression gate

`phase1-browser-check.cjs` (explorer suite) → **clean**: explorerAssertions 58, movementAssertions 29, replayDivergences 0, traversalSeconds 46.57 (42–48 window), fpsMin ≥ 30, heroOffScreen 0, production `#test` gate intact (no `__phase1Test` exposure, 0 fixtures without `#test`).

Earlier in this task two map changes were needed to keep the 01-01 suite green, both now part of the generator:

1. `FIXED_ROUTE` waypoints moved off the central-plaza axis (256,2304 → 3712,2304 → 3712,1280 → 4864,1280); traversal measured 46.73 s with 0 stuck ticks.
2. Spawn framing acceptance: the intro zoom-out must show hero and nearest landmark in the same frame (midpoint gap ≤ 691.2 / 360.8 units under zoom 1/1.18). `introLandmarkId` selection now prefers a compliant landmark; spawn-zone roster trimmed 11 → 9 (removed `zone-main-1408-1280`, `zone-branch-832-768`, `zone-branch-4288-2816` — all failed the shared-frame budget). All 9 remaining zones verified per-seed via `probe-zones.cjs`.

## Remaining unverified probes (honest ledger)

- Per-map visual review (screenshots) remains a phase-level human UAT item for the user; this session's read_image tool reported the execution model does not accept image input, so no visual pass is claimed here.
- Real-device touch runs (WeChat/TapTap presets) are covered only by the web landscape playtest contract; no physical phone was used in this task.
- Safe-fallback maps are validated per generation contract (`validatedFallbackCount = 8` in-suite) but never had to serve a live run in 10,000 seeds; their in-game feel is untested by construction.

## Verification commands

```
ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" --check feicheng-shichao/game.js
ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" phase1-browser-check.cjs --suite generation --seeds 64 --project feicheng-shichao --report .planning/phases/01-random-city-core/01-map-test-results.json
ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" phase1-browser-check.cjs --suite seeds --seeds 10000 --project feicheng-shichao --report .planning/phases/01-random-city-core/01-seeds-test-results.json
ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" phase1-browser-check.cjs --suite restart --restarts 20 --project feicheng-shichao --report .planning/phases/01-random-city-core/01-restart-test-results.json
ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" phase1-browser-check.cjs --project feicheng-shichao --report .planning/phases/01-random-city-core/01-explorer-test-results.json
```
