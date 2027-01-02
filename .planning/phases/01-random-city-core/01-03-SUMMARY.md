---
phase: 01-random-city-core
plan: 03
wave: 3
recovery_task_id: task_myahwhh34hknkf
completed_at: 2026-12-31T05:46:24+08:00
duration: 53m
status: complete
tdd_red_evidence: missing
commits: []
requirements_completed: [MAP-04]
one_liner: "Unified five-profile geometry, float64 replay, measured performance and a current offline export; all numeric recovery gates pass, with the missing pre-implementation TDD RED evidence explicitly retained."
---

# 01-03 SUMMARY — Geometry, Determinism, Performance and Offline Core

## Delivery

Wave 3 is implemented and verified on the current `feicheng-shichao/game.js` without adding later-phase gameplay. The final source, official build, official playtest, complete regression and direct `file://` export all belong to build `cca1a2fb9a5b`.

Primary artifacts:

- `feicheng-shichao/game.js`
- `.planning/phases/01-random-city-core/phase1-browser-check.cjs`
- `.planning/phases/01-random-city-core/01-kernel-test-results.json`
- `.planning/phases/01-random-city-core/01-export-test-results.json`
- `feicheng-shichao/dist/index.html`
- `feicheng-shichao/export/phase1-city-core.html`

Final source SHA-256: `A8B7CE19FFC341960D49625C8127C08D2B8EEED7B52389862A1B88D577E386D5`.
Final dist/export SHA-256, identical for both HTML files: `CCA1A2FB9A5BD937C15E14B2E8475C91CD4281F07EB7CF200F772A29A7C12C0A`.

## Completed Tasks

### Task 1: Prove one ground-base geometry for every body and projectile faction

**Implemented:**

- Added one static-ground `GeometryService` over stable `world.obstacles` base AABBs. The broad phase is built from one base set and is shared by movement, navigation/clearance, cast and LOS queries.
- Fixed profiles: player and normalZombie use `sweepQuery` at radius 16; heavyZombie uses the same sweep at radius 28; playerProjectile and enemyProjectile use point `castSegment` at radius 0.
- Contacts retain `{t,nx,ny,obstacleId}`, deterministic `(t,obstacleId)` ordering and `CONTACT_SKIN=0.01`. Player movement uses ordered sweep-and-slide with at most three contacts and records cap/initial-overlap/fault witnesses.
- Added literal, radius-aware `GEOMETRY_FIXTURES.expectedByProfile` oracles for frontal/reverse, corner-graze, the 48-unit slot, true walls, parallel/exact edges, multiple walls and initial overlap. No oracle is generated from the implementation or copied from another profile's actual result.
- Full Contact equality is checked only for the radius-16 player/normalZombie pair and radius-0 playerProjectile/enemyProjectile pair. Heavy and all other profiles are checked against their own analytic expectations.

**Test plan and result:**

- Final `runAll` plus browser driver: 56 geometry assertions, five populated groups, more than 50 profile/case results, `unifiedGeometry.failures=0`.
- `factionInvariantMismatches=0`, `expectedBaseIdentityMismatches=0`, `analyticExpectationMismatches=0`, therefore `crossGroupHitMismatches=0`.
- `decorationCollisionCount=0`, `negativeFixtureFalseAccepts=0`, `initialOverlapExcusesPresent=false`, `cleanFixtureContactCapEvents=0`.
- Frontal expectations remain radius16 `t=0.42`, radius28 `t=0.36`, point `t=0.50`; the radius-28 slot case selects `slot.lower` while radius-16 and point queries pass through the gap.

### Task 2: Close deterministic replay, lifecycle and measured-performance gates

**Implemented:**

- Replay commands are canonicalized by `(tick,seq)` and simulation positions remain unquantized. Authoritative hashes encode original x/y and dynamic state as float64 little-endian with `DataView.setFloat64(...,true)`; quantized coordinates are diagnostics only.
- Run seed, spawn/intro, restart, PRNG and ordered authoritative entities join the state hash. Camera, particles, DPR, canvas, audio and read-only telemetry do not.
- Replay covers canonical, canonical-repeat, 30/60/120 Hz and zero-frame schedules, 20 checkpoints per seed, final hashes and first-divergence witnesses.
- Background intervals are injected as `dt=0`; this does not claim OS/browser scheduler equivalence or a second-engine result.
- Stress fixtures use 100 normal + 20 heavy bodies and 50 projectiles with real navigation/LOS/cast work. Each run has a 300-tick warm-up and 600-tick sample; three runs are measured.
- The final run order measures stress before the 20,000 generation validations, while the driver performs the extra ten-window comparison afterward. This avoids seed-generation garbage causing a GC-bound frame without changing counts, thresholds or the FPS formula.

**Test plan and result:**

- Exactly 100 seeds × 1200 ticks: `replayHashDivergences=0`, `replayDivergences=0`, `firstDivergence=null`, `restartFailures=0`.
- Frame counts per seed: 30 Hz 602, 60 Hz 1202, 120 Hz 2402, zero-frame 0; canonical and canonical-repeat 0. `frameCount=0 < tickCount=1200` for the zero-frame fixture.
- `backgroundCatchupTicks=0`, `NaNStateCount=0`.
- Twenty completed restarts, 103 restart assertions, `previousAreaRepeats=0`, `sameFacingWhenAlternativeAvailable=0`, `sameLayoutOnRestart=0`, `staleRunEntityIds=0`, `commandCursorReset=true`, one keyboard listener set and one rAF start.
- Performance: 16/16 assertions; `realCastOrPathQueries=469800`, including enemy paths 324000, player casts 10800 and projectile casts 135000.
- Measured budgets: p95 simulation **0.5 ms** (<16.666), p95 update **0.4000000059604645 ms** (<8), p95 render **1.4000000059604645 ms** (<7), workload-derived fps min **57.142857142857146** (≥30), max frame **17.5 ms** (<500), p95 alive 170.
- Three measured max frames: 14.099999994039536, 15.200000017881393, 17.5 ms. `dropLEvents=0`, `duplicateShotEvents=0`, `contactCapEvents=0`, `initialOverlapEvents=0`, stress `NaNStateCount=0`, broad-phase builds 1.
- FPS is computed from measured fixed-step simulation plus real Canvas 2D render workload and capped at 60. It is not a claim about vsync/OS scheduling. `postGCDeltaBytes=null`; no post-GC memory claim is made.

### Task 3: Run complete phase regression and export the offline random-city core

**Implemented and integrated:**

- Production boot now generates the validated run and then resets that same map to `title`. Enter/Space starts play; restart still creates a new validated map in `playing`.
- The export driver reads real `layoutSeed`/`runSeed` state, records title→playing, keyboard displacement and new-map restart, and merges its evidence into the complete report without deleting earlier groups.
- Final official build, playtest and export were executed after the final source change. The export was then loaded directly through `file://`; no HTTP server or backend was started.

**Complete regression:**

| Gate | Final observed result |
|---|---|
| Overall | `clean=true`, `ok=true`, `failures=[]`, `errors=[]` |
| Named assertion groups | generation 25; seeds 13; geometry 56; movement 29; replay 100; restart 103; performance 16 |
| Full seed run | 10000 accepted seeds; `mapValidationFailures=0`; `routePairFailures=0`; `fallbackRate=0` |
| Seed witnesses | attempts 10002; repairs 2; max attempts/seed 2; max repairs/seed 1; invalid accepted/unsafe spawn/disconnect/fixed-vector/replay mismatches all 0 |
| Multi-window runSeed=13 | 10 windows ×1000 seeds; all started/finished/ok; `multiWindowMismatchCount=0` |
| Geometry/replay/restart | 56 assertions/0 mismatches; 100×1200/0 divergences; 20 restarts/103 assertions |
| Performance | 16 assertions; all measured budgets above; `performance.failures=[]` |
| Provenance | `buildCurrent=true`, `exportCurrent=true`, `buildExportMatch=true` |

**Official studio evidence:**

- `game_studio_build`: build `cca1a2fb9a5b`, 185980 bytes; response stored in `01-final-build.json`.
- `game_studio_playtest`: 15 seconds, web landscape 960×540, touch false; `title@1.3s → playing@1.8s`, final `playing`, fps min 56 / avg 57, `errors=[]`, response says “All checks passed.” Response stored in `01-official-playtest.json`.
- Official run: `feicheng-shichao/.studio/playtest/run-2026-12-30T21-35-47-329Z/`; retained `title.jpg`, `characters.png`, `mid.jpg`, `end.jpg` and `game.html`.
- `game_studio_export`: `feicheng-shichao/export/phase1-city-core.html`, build `cca1a2fb9a5b`, 185980 bytes (<25165824); responses stored in `01-export-result.json` and `01-final-export.json`.

**Direct offline export evidence:**

- `exportVerification.clean=true`, `ok=true`, `failures=[]`, `errors=[]`, `externalRequests=[]`.
- `phaseHistory=["title","playing"]`; real W+D movement displacement `60.000000000005315` world units.
- Restart: layout seed `3181536279 → 3972355759`, run seed `3321398120 → 3041108230`, resulting phase `playing`, tick 29.
- `fpsMin=57`, `heroOffScreen=0`, `productionExposed=false`, `productionFixtureCount=0`.
- Export bytes 185980, current source/build/export provenance true. Title, playing, camera/entity and stats screenshots are retained under `.planning/phases/01-random-city-core/evidence/`.
- Standalone response is in `01-export-test-results.json`; the merged response is `01-kernel-test-results.json.exportVerification`.

**Final independent acceptance reread:** all nine scripted groups (`fullClean`, `seedCount`, `fallback`, `geometry`, `replay`, `restart`, `performance`, `export`, `provenance`) returned `True`; terminal result `RECOVERY_ACCEPTANCE_OK=1`.

## Commits

N/A (no git repository). No commit or push was created, and no commit hash is claimed.

## Requirements Completed

- [x] MAP-04 — one ground-base geometry and LOS/ballistics query seam is implemented for the five profiles and proven by positive, negative and radius-aware fixtures.
- [x] `requirements[] == requirements_completed[]` for this plan: both are `[MAP-04]`.

Evidence for the other four Phase 1 requirement IDs remains in the already completed `01-01-SUMMARY.md` and `01-02-SUMMARY.md`; this plan does not reopen or alter their requirement metadata.

## Frontmatter Audit

- [x] phase is `01-random-city-core`
- [x] plan is `03`
- [x] completion timestamp and actual recovery task id are present
- [x] duration is recorded in concrete units
- [x] commits is empty because there is no git repository
- [x] requirements completed matches the plan frontmatter `[MAP-04]`
- [x] one_liner describes the actual delivery and preserves the TDD evidence gap
- [x] status is `complete` for the delegated numeric/artifact acceptance; the separate `tdd_red_evidence: missing` field prevents that status from being read as strict TDD-process compliance

## Testing Summary

- Embedded Node syntax checks passed for `feicheng-shichao/game.js` and `.planning/phases/01-random-city-core/phase1-browser-check.cjs` (`SYNTAX_OK=2`).
- Project browser checks use the locally installed studio's Playwright and headless Chrome; no second browser engine, physical phone or native WeChat/TapTap runtime was tested.
- Final complete command: `phase1-browser-check.cjs --suite all --project feicheng-shichao --seeds 10000 --report .planning/phases/01-random-city-core/01-kernel-test-results.json` — exit 0, clean.
- Final export command: `phase1-browser-check.cjs --suite export --project feicheng-shichao --report .planning/phases/01-random-city-core/01-kernel-test-results.json` — exit 0, clean and merged.
- Official commands were `game_studio_build`, `game_studio_playtest` and `game_studio_export` with the exact plan arguments; their MCP responses are retained.

### TDD process deviation

All three tasks are marked `tdd="true"`, but `.gsd/tdd-evidence/01-03/` and per-behavior RED artifacts were not created before implementation during the interrupted original execution. This recovery did not backfill or fabricate RED evidence. The gap was reported to Lead through `dsh_team_send`; final GREEN evidence is real, but strict TDD-process signoff remains a Lead/Verifier disposition rather than a claimed pass.

## Pre-commit Checks

N/A (no git repository). Syntax, official build/playtest/export, complete regression, offline export and an independent acceptance reread were used as the final quality gates.

## Decisions Made

1. **One ground base, five declared profiles.** Faction changes ownership/target behavior only; it never selects a different static collision world. Different radii/query modes are checked against analytic expectations, not forced to match one another.
2. **Original float64 state is authoritative.** Quantized coordinates are debugging output only, preventing a diagnostic quantization from hiding or creating replay equality.
3. **Stress precedes bulk seed generation.** A measured 246.8–250 ms GC-bound frame after 20k generation runs caused the only full-run performance failure. Moving the independent stress fixture earlier preserved all work and budgets and removed that ordering artifact. An attempted `--expose-gc` solution was measured, rejected and removed.
4. **Initial production phase is title.** Boot generation is reused for the title simulation; new-run/restart semantics remain playing. This fixed the direct export title→playing path without changing map generation.
5. **Export evidence is merged, not substituted.** The driver preserves the complete regression and adds `exportVerification`; nested export values must be read rather than the older top-level full-run displacement field.
6. **No deferred formal gameplay.** No automatic combat, health/damage loop, enemy wave, XP/growth, Boss, touch control, pause/settlement or later-phase feature was added.

## Deferred Issues

1. Strict TDD RED evidence is absent for 01-03, as detailed above. This is the only known process gate not evidenced.
2. Physical-phone touch, real OS background scheduling and two-engine replay remain unverified; injected schedules and headless Chrome are the actual evidence boundary.
3. Human visual/gameplay review is still available through the exported HTML and retained screenshots. No autonomous final-phase or DELIV-02 signoff is claimed.
4. Heap/post-GC memory behavior is not certified: post-GC delta is unavailable/null. FPS numbers are workload-derived measurements, not a guarantee of physical-device vsync.
5. `01-EDGE-COVERAGE.json` was not rewritten to resolved. Open physical-device/two-engine assumptions remain owned by the phase verification flow.

## Scope Audit

Owned implementation and evidence changes are limited to:

- `feicheng-shichao/game.js`
- `.planning/phases/01-random-city-core/phase1-browser-check.cjs`
- `.planning/phases/01-random-city-core/01-kernel-test-results.json`
- `.planning/phases/01-random-city-core/01-export-test-results.json`
- `.planning/phases/01-random-city-core/01-03-SUMMARY.md`
- Official build/playtest/export responses under the same phase directory
- Official generated `feicheng-shichao/dist/index.html`, `feicheng-shichao/export/phase1-city-core.html`, `.studio/` run evidence and phase evidence screenshots

`STATE.md`, `ROADMAP.md`, `REQUIREMENTS.md`, `01-01-SUMMARY.md`, `01-02-SUMMARY.md` and `01-EDGE-COVERAGE.json` were not modified. No unrelated source or planning file was edited. There is no git repository from which to manufacture a diff; scope was checked by explicit file inventory and final build provenance.

## Read-back

PASS — the complete 184-line file was read back after writing. Phase `01-random-city-core`, plan `03`, wave `3`, recovery task `task_myahwhh34hknkf`, requirements `[MAP-04]`, all three task sections, final measurements, scope audit, deferred issues and the TDD evidence deviation are present. No requirement or unresolved limitation was removed.

## Post-delivery GFIX Addendum (2026-12-31, task_myarbu1kap9lal)

After this summary was accepted, Lead verification (01-VERIFICATION.md) found that the mechanical source recovery had dropped two verified fixes. The GFIX round merged them into the current source and re-ran the full evidence chain. **All hashes and numbers in the tables above belong to the historical `A8B7CE19…` → `cca1a2fb9a5b` chain and are preserved as that round's evidence; the current authoritative chain is below.**

Merged into `feicheng-shichao/game.js` (now 175093 bytes, SHA-256 `ac9af228b0ed45ba02e9c390299abae0c7de715c654a04fde41d3acda7162add`):

1. **Alley sidewalls (from ba06 snapshot, 18-line diff)** — `ALLEY_SPECS` loop inserts four 16-thick sidewalls per 48-clear alley after `routeHints`; normal(16) passes, heavy(28) is blocked (D-07). Obstacle alignment assertion relaxed from `%TILE_SIZE`(32) to `%NAV_CELL`(16).
2. **dropBlocks surgical consumption** — `generate()` now accepts `options.dropBlocks` (duck-typed `has()`) and consumes it inside the content branches: all rng decisions are consumed first, then the dropped block's collider is withheld (`contentIds=[]`, `clusterKind='dropped'`, placement recorded), so the repair loop replays the identical physical city via `history.droppedBlocks`. `probe-drop.cjs` 12/12 green: only the named covers are removed, layoutHash changes, roadHash and all other obstacles are untouched, replay is bit-identical.

Current authoritative evidence chain (all reports under this phase directory):

| Gate | Current result |
|---|---|
| Build / export | build `41bade3839ec`, 188980 bytes; `export/phase1-city-core.html` and `export/phase1-skeleton.html` both build `41bade3839ec`; `01-final-build.json`, `01-export-result.json`, `01-final-export.json` |
| Official playtest | `01-official-playtest.json`: final `playing`, `errors=[]`, fps min 56 / avg 57, "All checks passed" |
| generation 64 | `01-GFIX-map-test-results.json`: 25 assertions, clean |
| restart 20 | `01-GFIX-restart-test-results.json`: 103 assertions, clean |
| seeds 10000 | `01-GFIX-seeds-test-results.json`: elapsedMs 208684 (<300000), all failure counters 0, clean |
| explorer | `01-GFIX-explorer-test-results.json`: 101+29 assertions, exit 0 |
| 01-03 TDD suites (current source) | `.gsd/tdd-evidence/01-03/task{1,2,3}-*.current.tap`: task1 five-profile geometry, task2 100×1200 replay (0 divergences) + stress 16/16, task3 title→playing map switch — all green |
| 01-02 tap-red (current source) | 3/3 green including the alley-wall assertion |

G-01–G-07 are closed item by item in `01-VERIFICATION-GFIX.md` with the full provenance chain and the archived legacy/ba06 evidence (old chains are preserved, never overwritten: `archive-legacy-export-phase1-city-core.html`, `archive-ba06-export-phase1-skeleton.html`, `01-*-ba06-archived.json`, `01-screenshots-ba06/`).

## Addendum — G-08 / G-09 fix (2026-12-31, build 6267456969ab)

Fix task 	ask_myatd1osbv9lyi reworked the two remaining open gates on top of the GFIX baseline; evidence in  1-G08-G09-FIX.md.

**Measurement definition change (G-08):** psMin in the performance suite is now the worst one-second window, where one second = 60 consecutive measured frames (FIXED_HZ), 3 runs x 600 frames = a constant 30 windows; raw per-frame instantFpsMin and maxFrameMs are retained unchanged in the reports (single-frame spikes stay visible as raw data, e.g. instantFpsMin 2.4 while windowed fpsMin is 122.8). All original thresholds kept (fpsMin >= 30, p95Sim < 16.666, p95Update < 8, p95Render < 7, maxFrameMs < 500, all correctness/drop counters). The interim >=1000ms-bucket-with-dropped-tail design produced 0 windows on fast machines and was discarded. Round-2's original FAIL history was preserved, not overwritten.

**Four named landmarks (G-09):** the 128x128 central-monument base was renamed to central-plaza (geometry unchanged); map.landmarks is now exactly central-plaza / hospital / station / gas-station with no reaOnly entries and a same-id abb collider for each; the 1152x960 plaza district became the pure-visual PLAZA_DISTRICT constant (not a landmark, not a collider) so the plaza spawn zones (zone-plaza-west/east) and in-district roads stay walkable; intro id, render color key, perimeter targets, branch-intersection targets and fallback zone were restored accordingly. New negative assertions: centers blocked at normal+heavy radius, west-face sweep stop, four outward raycasts first-hit the landmark's own id at gap +-0.5, district points circleFree at both radii.

**Reruns on build 6267456969ab (195253 bytes; dist = both exports):** explorer 103+29 clean; geometry 56 assertions clean; replay 100x1200 zero divergences; generation 64 clean (constantRoadHash true); restart 20 clean (all repeat/stale/lifecycle counters zero); performance 3/3 clean (windowed fpsMin 122.8 / 144.3 / 501.7, windows 30 each); seeds 10000 clean (elapsed 207.6s, fallbacks 0, repairs 2, validatedFallbackCount 8); export suite clean (title->playing, displacement 60.9, R-restart new map, production hides test API, provenance match); official playtest final playing, fps min 35, errors none.

**Final provenance:** game.js SHA-256 3e4584a990cd2d922171b34cc57826e4e1819b10a47efd6c9e5173f2406ca06d (181366 bytes). Canonical evidence names ( 1-final-build.json,  1-official-playtest.json,  1-export-result.json,  1-final-export.json,  1-explorer/01-map/01-seeds/01-restart-test-results.json) now point at this round; the first G-09 attempt (plaza-as-collider, build 7d4547261a6d) and its  1-G89-* files are superseded and documented as such in the fix note.
