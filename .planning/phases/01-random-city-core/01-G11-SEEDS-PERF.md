# 01-G11 — Seeds Suite Performance Optimization (semantic-preserving)

**Status: complete.** Task `task_myaz08dyeod1c9`. Round 4 independent baseline runs failed the
300000 ms watchdog twice: 7256/10000 at 300839 ms with concurrent checks, then
4907/10000 at 301353.3 ms in an isolated rerun. This document records the optimization,
the equivalence proof, and the passing benchmark chain; both FAIL records are preserved.

## Baseline (before G-11)

- 01-seeds run 2026-12-30 (build 7d45): `elapsedMs` 208684.4, 10000 seeds, clean.
- 01-seeds run 2026-12-31 (build 76f5a5d141df, post G-10): one prior worker report recorded
  `elapsedMs` 213647.5, clean; it did not reproduce in Round 4 independent default-Chrome runs,
  including the isolated rerun, so it cannot substitute for the two current-source FAILs above.

## P1 — Profile (g11-profile.cjs, 200 seeds, desktop headless)

Per-seed averages: `generate` 2.04 ms, `gridNormal` 0.61, `gridHeavy` 0.80,
`structure` 0.26, `spawnSafety` 0.43, **`reachability` 47.12, `routeProbe` 31.00**,
full `generateValidated` 69.39 ms. Zones per seed averaged 2.15 (119/38/43 for one/two/more).
BFS work (reachability + route probe) is ~78 of ~81 ms — the dominant cost.

## P2 — Changes (all in `feicheng-shichao/game.js`, semantics untouched)

1. **routeProbe reuses the normal BFS.** `validateWithGrids` now runs
   bfs(normal) → normalMisses/safeSpawns checks → `routeProbe(map, spawn, grids.normal, scratch, normal)`
   → bfs(heavy) → heavyMisses. Previously `routeProbe` re-ran the identical BFS internally.
   `disjointPaths(grid, spawn, target, scratch, firstBfs)` accepts the reused result;
   path reconstruction happens before `bfsAvoiding` overwrites the shared scratch, so
   `pathHashes`/`exitSectors` are bit-identical.
2. **bfsAvoiding neighbor loop inlined** (four guarded branches, no per-cell
   neighbor-array allocation).
3. **`VALIDATION_SCRATCH` module-level pooling.** `generateValidated` reused to allocate
   ~700 KB of typed arrays per seed (~7 GB cumulative across 10000 seeds); now zero steady-state
   allocation on the hot path.
4. **`structure` computed once per attempt** (outside the zone loop) and passed to
   `validateWithGrids(map, spawn, grids, scratch, structureResult)`.
5. **Seed-run slice budget 24 ms → 200 ms** in `startSeedRun` (~7000 setTimeout(0)
   hops eliminated; page stays responsive because the driver polls via status).

`checkReachability` itself is retained unchanged (legacy path available for probes).

## P3 — Semantic equivalence proof (g11-consistency.cjs)

- **Layer A (generation, cross-build):** `api.generate(seed, 0)` for 200 seed-run seeds on the
  new dist (555c7c75c37d) vs the previous export (76f5a5d141df): layoutHash / obstacle /
  safeSpawn / spawn-zone roster — **0/200 mismatches**.
- **Layer B (validation, in-page legacy-vs-new):** for 64 seeds × every spawn zone
  (576 zone validations), the legacy call sequence (`checkStructure` + `checkSpawnSafety` +
  `checkReachability` + `routeProbe` with self-contained BFS) compared field-by-field
  (ok, categories, misses, safeSpawnFailures, probe ok/exitSectors/pathHashes,
  sharedInteriorCells, openSectors, introFitRatio) against the new `validateWithGrids`
  orchestration — **0/576 mismatches**.

Report: `g11-consistency-results.json`.

## P4 — Benchmark (same dist build 555c7c75c37d, default Chrome, no concurrency)

- Run 1: `01-G11-seeds-run1.json` — testedSeeds 10000, seedAssertions 13, failures [],
  **elapsedMs 138433.7**
- Run 2: `01-G11-seeds-run2.json` — testedSeeds 10000, seedAssertions 13, failures [],
  **elapsedMs 136184.5**

Both runs finish well under the 240000 ms target (35% faster than the 213647 ms baseline;
53–55% of the 300000 ms watchdog).

No-throttle diagnostic: the P1 profile (g11-profile.cjs, 200 seeds, direct page.evaluate,
no setTimeout slicing) measures the same hot path at 69.39 ms/seed average — the
slicing budget change removes scheduler overhead only; every seed still executes
normal/heavy clearance, spawn safety, reachability and the disjoint-route probe
(totals.attempts 10002 ≥ testedSeeds 10000 across the run, zero skips).

## P5 — Full regression chain on build 555c7c75c37d (210893 B)

| Suite | Report | Result |
|---|---|---|
| generation (64 seeds) | 01-G11-map-test-results.json | clean, generatorAssertions 25 |
| restart (20) | 01-G11-restart-test-results.json | clean, restartAssertions 103 |
| explorer | 01-G11-explorer-test-results.json | clean, movementAssertions 34, explorerAssertions 108, traversal 46.73 s, fpsMin 56 |
| mobile | 01-G11-mobile-test-results.json | clean |
| performance | 01-G11-performance-test-results.json | clean, fpsMin 498.8 (60 FPS sim) |
| export ×2 | g11-export-raw.json / g11-export-skeleton-raw.json | phase1-city-core.html + phase1-skeleton.html, 210893 B each, buildId 555c7c75c37d |
| official playtest web | g11-playtest-raw.json | finalPhase playing, errors [], run-2026-12-31T03-41-32-091Z |
| official playtest wechat | g11-playtest-wechat-raw.json | finalPhase playing, errors [], touch true, run-2026-12-31T03-45-50-191Z |
| official playtest taptap | g11-playtest-taptap-raw.json | finalPhase playing, errors [], touch true, run-2026-12-31T03-46-10-539Z |

Canonical evidence updated: 01-final-build.json / 01-official-playtest.json /
01-export-result.json / 01-final-export.json now point at build 555c7c75c37d.

## Verification commands

```
ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" --check feicheng-shichao/game.js
ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" .planning/phases/01-random-city-core/g11-consistency.cjs 200
ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" .planning/phases/01-random-city-core/phase1-browser-check.cjs --suite seeds --seeds 10000 --project feicheng-shichao --report .planning/phases/01-random-city-core/01-G11-seeds-run1.json
ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" .planning/phases/01-random-city-core/phase1-browser-check.cjs --suite seeds --seeds 10000 --project feicheng-shichao --report .planning/phases/01-random-city-core/01-G11-seeds-run2.json
```
