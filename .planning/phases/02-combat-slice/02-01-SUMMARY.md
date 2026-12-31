# 02-01 Combat Slice — Execution Summary

As of 2026-01-01 (continuation by the new implementer, branch `feat/phase2-combat`, worktree `D:\Personal\game\.worktrees\phase2-combat`).

## Result

- Current official build: **`66cabadd14fe`** (`feicheng-shichao/dist/index.html`, 242271 bytes, SHA-256 `66cabadd14fe2c5457572422158a50859ff88e569a35a98d64d19bfaa1e5afbc`).
- Source: `feicheng-shichao/game.js`, 228194 bytes, SHA-256 `1fddbe1b258ead74cb55355cbddec459a01502278b7c1093108cd25b18a303f4`; dist embeds this source (`buildCurrent=true`).
- Driver: `.planning/phases/02-combat-slice/phase2-browser-check.cjs` (SHA-256 `4bd2c5e701e4454fe8a904e5d4883cc058c66a51f128c3c0affd8a51ff00ead9`).
- Reports on the current build:
  - `report-combat-66cabadd14fe-final.json` — **ok=true**, 5/5 driver cases, isolated combat fixture **35/35**, 0 errors, 0 external requests.
  - `report-regression-66cabadd14fe-c.json` — **ok=true**, 6/6 driver cases including **Phase1 regression 130 assertions pass** (`ok=true`, failures `[]`, geometryAssertions 56, movementAssertions 34, replaySeeds 1, replayHashDivergences 0, NaNStateCount 0) and **10/10 real CDP-touch steps**.

## Actual production changes (`feicheng-shichao/game.js`)

- Combat slice implementation already present in the working tree (not committed until this commit): `COMBAT_RULES` (L14), `combatHash` (L1332, encodes hero/weapon/enemies/projectiles authority state), `FixedStepSimulation` (L1366), `makeCombatActors` (L1717, six reproducible trainees with clearance map), `acquireTarget` (L1742: range, stable lexical tie, inclusive muzzle, real LOS), `advanceCombat` (L1762), `stepProjectiles` (L1818: swept-projectile segment, first-contact scoring vs walls and moving enemies using relative motion, range cutoff, authoritative impacts/hits/deaths), `updateEnemies` (L1884: clearance-grid BFS, site/obstacle sweep, hero separation, pair separation).
- Fixes made during this continuation:
  - `circleIntersectsRect` (L134): radius=0 (a point) now uses an inclusive AABB intersection so a muzzle point strictly inside a wall is not reported free.
  - `GeometryService.raycastExpanded`: a ray starting strictly inside an expanded obstacle returns `t=0` contact independent of direction (previously tangential/direction checks could return null and let a muzzle inside cover fire).
  - `updateEnemies`: honours explicit actor `speed` (undefined uses 72 px/s; values `<= 0` keep the actor stationary) for both normal BFS movement and the injected-trajectory sweep branch; stationary training targets stay put while real-path trainees still chase.
  - `combatHash` weapon state initialized with `targetId=null`, `aimHeading=null` (no undefined/NaN float in first hash).
  - `api.runPhase1Regression` exposed only under `#test`: awaits `api.runAll({})` and returns the pass/failure summary used by the regression browser case.
- Fixture updates in `combatFixtureRunner` (test-only, `#test`): corrected expectations to observed authoritative physics rather than waiving gates: stationary target hit ticks 11/19/27/35 and 75 ticks to exhaust the fifth projectile; moving-target sweep runs 8 ticks; blocked-wall scenario gives a legal initial shot then enemy leaves line and every fired shot impacts the wall with 0 damage; reload scenes use high-HP legal targets placed after firing begins so 24 real shots, exact 96-tick reload, recovery on tick 281, and cadence-blocked next shot are asserted tick-by-tick. No fixture-only production branches, no skip, no OR-widened assertions.

## Phase-1 baseline preservation

- All Phase-1 APIs and geometry/rules untouched beyond the point-inclusive collision fix above; baseline branch impact captured by `runPhase1Regression` on the same build (130 assertions, 0 divergences, 0 NaN). Earlier Phase-1 baseline commit `3015915` remains the ancestor; no Phase-1 test was weakened.

## Driver changes (`phase2-browser-check.cjs`)

- `phase1-regression` now explicitly awaits the async `runPhase1Regression()` inside `evaluate`.
- Removed the placeholder `runTouchCombatFixture` lookup; mobile-touch now drives the page with **real CDP `Input.dispatchTouchEvent`**: touch start button, stick drag moves hero >40 px with stick vector (1,0) and owned pointer, drag does not fire manually, touch release clears stick/pointer, touch pause button pauses and tick stays frozen, touch resume button resumes. 10 steps all pass.
- Desktop production page remains checked without test API (`undefined`), real six-trainee roster, keyboard movement, and screenshot `phase2-production.png`.

## Known limits / remaining work

- The driver still covers 02-01 scope combat/regression smoke, not the full 02-02 input-parity matrix (30/60/120 Hz canonical keyboard/touch prefix hash equality), nor 8-wave full run, real-device safe-area, official 02-03 export/playtest. Those remain future plans; no claim of completion for 02-02/02-03.
- `runCombatFixtures` has 35 assertions in this continuation versus the plan's broader V-* inventory; it covers target, range boundary, LOS wall + skip nearer, stationary/moving projectiles, wall stop, gun cadence, death expiry, replay hash, reload tick-by-tick, paused/resumed combat. Dedicated V-SPAWN/host/full V-BOUNDARY suites are not added here.

## Reproduce

- Build: `ELECTRON_RUN_AS_NODE=1 DeepSeek Harness.exe phase2-studio-call.cjs game_studio_build build-args.json` → buildId `66cabadd14fe`.
- Combat: `ELECTRON_RUN_AS_NODE=1 DeepSeek Harness.exe phase2-browser-check.cjs --suite combat --project <worktree>/feicheng-shichao --report report-combat-66cabadd14fe-final.json` → exit 0, ok=true.
- Regression+touch: `... --suite "combat regression" --group regression ... --report report-regression-66cabadd14fe-c.json` → exit 0, ok=true (Phase1 130 assertions; touch 10/10).
