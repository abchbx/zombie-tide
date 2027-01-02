---
phase: 03-boss
plan: 01
subsystem: deterministic wave combat
tags: [vanilla-js, canvas-2d, fixed-tick, enemies, waves, chrome-playwright]
# Dependency graph
requires:
  - phase: 02-combat-slice
    provides: deterministic combat loop, shared projectile sweep, clearance navigation, combatHash, seeded training roster
provides:
  - frozen enemy archetypes and eight-wave roster; deterministic spawn selection and wave director
  - shared kill, XP and hero-damage authorities; per-type movement, melee and spitter projectiles
  - setPhase transition graph; wave/enemy digests for cross-tick-rate replay; Chrome regression runner
affects: [phase 3 upgrades, boss, result UI, wave-clear playtest]
# Tech tracking
tech-stack:
  added: []
  patterns: [central frozen balance tables, idempotent killEnemy authority, contextual per-run seeded spawning, delta-isolated wave BFS cache]
key-files:
  created: [.planning/phases/03-boss/03-browser-check.cjs, .planning/phases/03-boss/03-wave-test-results.json]
  modified: [feicheng-shichao/game.js]
key-decisions:
  - "D-01/D-03/D-04: ENEMY_TYPES is frozen; walker/runner/heavy/spitter have distinct bodies and speeds; critical hits were not added in 03-01 (not in this plan contract)."
  - "D-12: WAVE_TABLE orders spawn counts; queue spreads archetypes proportionally and places any boss last; maxAlive gates live wave bodies."
  - "D-15: setPhase is the change authority and rest gates transitions back to playing; reset and the wave director assign counters directly."
  - "D-16: spawn RNG is derived from runSeed, wave and spawnCursor; no Math.random in the new wave code."
  - "Training: legacy Phase-2 harnesses opt into training:true while the production resetForNewRun({waves:true}) enables the real roster."
  - "Spawn clearance is per wave/kind radius and hero cell, not per tick; fallback picks farthest valid reachable cell after bounded retries."
requirements-completed: [ENEMY-01]
actuals:
  tokens: 20000
  tasks: 3
  commits: 1
# Metrics
completed: 2026-01-01
status: complete
---

# Phase 03-01: Four Enemy Archetypes and Eight-Wave Director — Execution Summary

Implemented in the current worktree source; this report is independent of the pending Lead review. 03-01 scope only, not all of phase 03.

## Result

- Official worktree build: **181e6c7254aa**, 342187 bytes, source SHA-256 `4fc9ce7210df4c9e2c6b8f93ee35f67e7627283944e5c88b6c7439a907402db4`; built artifact SHA-256 `4b7a701d08d7918606ce210c5ce64f68413df05ca13ecaa54ed3c593bbaf1fa1`.
- Source: `feicheng-shichao/game.js` (329213 B, UTF-8). Build and reports are on this exact source; asset files and dist are not staged by this plan handoff.
- Runner: `.planning/phases/03-boss/03-browser-check.cjs`, default waves suite is required to write `.planning/phases/03-boss/03-wave-test-results.json`. Chrome headless:1280x720; fixture page only under `#test`; script rejects a dist without the full current source text.
- `03-wave-test-results.json` raw **ok=true**, 2027-01-01T12:39:20.711Z, all 5 groups / 34 assertions. Groups: enemy-behavior 13, spitter-wall 3, wave-spawn 4, replay-hash 4, wave-clear 10.
- Successful runner command (from worktree root): `node .planning/phases/03-boss/03-browser-check.cjs --suite waves --project "$((Get-Location).Path)/feicheng-shichao" --report "$((Get-Location).Path)/.planning/phases/03-boss/03-wave-test-results.json"` → exit 0.

## Production changes (feicheng-shichao/game.js)
- `ENEMY_TYPES` (L19) and `WAVE_TABLE` (L30): walker, runner, heavy, spitter, boss and summon profiles; counts/intervals/maxAlive per wave. Walker 18 → 28 runners → spitters; boss wave is 24 walkers + 10 runners + 4 spitters + 1 boss = 39.
- `combatHash` (L1359) appends wave counters, progress and enemy kind/alive/hp/positions; 30/60/120 Hz hash samples are identical at same ticks. Reports: 60 checkpoint samples per rate, 4 equality checks pass.
- `PHASE_TRANSITIONS` / `setPhase` (L1418, L1427), `beginWave` (L1442), `stepWaves` (L2451), `checkWaveClear` (L2489), `finishRun` (L2497). Clearing a normal wave enters rest, duration 120 ticks, then next wave playing; wave 8 ends in victory, not rest.
- `waveQueue` (L2306), `spawnCellCache` (L2337), `findSpawnSpot` (L2360): proportional deterministic archetype interleave with boss last; reachable clearance-grid spawn cells at least 520 px from hero, radius-dependent; random point uses a per-wave/per-cursor run-seed PRNG. `spawnSummons` (L2410) is helper surface for later boss work (not called by the 03-01 director).
- `fireEnemyProjectile` (L2422): spitter fires into shared sim.projectiles pool; `stepProjectiles` (L2034) resolves both owners. Enemy projectiles are wall-occluded and cannot hit their shooter; repeated contact deduplication uses shot identity.
- `killEnemy` (L2518) single lethal path / idempotent reward / decrements only when alive / credited to wave only if waveIndex is present; `grantXp` and level gating support later upgrade integration; `damageHero` enters defeat through setPhase when hero reaches 0; resetForNewRun (L2551) enables waves for the live production simulation.
- `window.__phase3Test` surface only exists when URL includes a #test fragment; it exposes immutable tables and controlled deterministic fixtures, no production cheat toggler.

## Wave-clear probe: real state counters, fixture-assisted kills
- **Scope caveat:** the end-to-end simulation loop is real, but the probe calls `window.__phase3Test.kill(sim, enemyId)` for each live wave enemy to finish a wave. It fast-forwards outcomes rather than proving ordinary gunplay, normal ammo cadence, balance, human 8–10 minute play, or production-frame boss encounter (03-02+). Hero max HP forced to 100000 for deterministic fixture survival. This is fixture-gated clear/transitions evidence; **not an official game_studio_playtest, export acceptance, or boss implementation**.
- Seed 0x51c1a2026, end at sim.tick 24944, phase victory, final wave 8: spawned 39 / cursor 39 / remaining 0 / enemiesRemaining 0; 363 total killed. Non-final waves left rest with 120 countdown ticks.

| Wave | Expected | Spawned/Cursor | Enemies/Spawn remaining | Terminal phase | Clear tick | Rest remaining |
| 1 | 18 | 18/18 | 0/0 | rest | 1621 | 120 |
| 2 | 28 | 28/28 | 0/0 | rest | 4094 | 120 |
| 3 | 38 | 38/38 | 0/0 | rest | 7179 | 120 |
| 4 | 45 | 45/45 | 0/0 | rest | 10540 | 120 |
| 5 | 55 | 55/55 | 0/0 | rest | 14291 | 120 |
| 6 | 65 | 65/65 | 0/0 | rest | 18312 | 120 |
| 7 | 75 | 75/75 | 0/0 | rest | 22483 | 120 |
| 8 | 39 | 39/39 | 0/0 | victory | 24944 | 0 |

## Legacy regression evidence (raw, not rewritten)
- `.planning/phases/03-boss/03-phase1-regression.json`: raw ok=false. Core explorer/movement ran; failures are artifact/setup drift: stale phase1 export, official build/export IDs differ, unreadable evidence JSON, official playtest cleanliness not established, test fixture toggle of former trainee roster failed. Legacy report is left unmodified; this 03-01 does not claim Phase-1 export is current.
- `.planning/phases/03-boss/03-phase2-combat-regression.json`: raw ok=false on the same source/build; errors/pageErrors/external empty; grounded buildCurrent=true. production/real-roster expected 6 trainee actors, got 0; isolated/mobile-touch false because real-touch-start-enters-playing expects old trainee count; production/no-test-api, keyboard-move and isolated/combat true; fixture.ok=true. These are obsolete roster expectations, not an established gameplay regression. Legacy source driver was not changed or threshold-widened.
- Old suite cannot be treated as green evidence for the new roster: it checks the old training roster at production boot. Training options are supported for explicitly opted-in old isolated tests rather than silently reverting production waves.

## Failure history and lessons (kept raw)
- `.planning/phases/03-boss/03-wave-probes-red.json` (source 6b109c26185b earlier working revision): projectile-hit passed; wave-three-clear failed wave3-entered with three playing/rest cycles. `.planning/phases/03-boss/03-wave-probes-final.json` is raw ok=true from that earlier source and covers projectile-hit/kill-once/fixture-kill/rest-immune/wave-three-clear, **not equivalent to current source evidence**. Do not use the earlier probes report to claim current source passed waves.
- `.planning/phases/03-boss/03-wave-test-results-clear-red.json` raw ok=false on current source: enemy-behavior/spitter-wall/wave-spawn/replay-hash green, new wave-clear probe failed third-wave-real-clear. Errors in the first version of the probe were timing/observation gaps; a later version sampled only rest and also missed final victory. Green driver now records actual clear counts, rest/victory and four non-final+one final terminal checks.
- `.planning/phases/03-boss/03-wave-test-results-final.json` and other intermediate recheck/runner reports are historical worktree runs, not current run evidence. Generated diagnostics (`03-wave-clear-probe.*`, `.stdout.txt`, bulky rechecks) are deliberately not staged.

## Files / limitations
- Only tracked source `feicheng-shichao/game.js` is staged for this plan plus the evidence runner, green report, four key red/raw reports, build args/result, and this summary. `feicheng-shichao/dist/index.html` and `feicheng-shichao/assets/ASSETS.json` stay modified in the worktree from the official build; **they are not included in the commit**. Later export must rebuild/export from committed source.
- No new runtime dependencies; all enemy visuals/sounds are not finalized in this phase-1-of-3 plan. Human combat difficulty/progression pacing and full boss special abilities require later plans and verification.
- Reproduce syntax: `node --check feicheng-shichao/game.js`. Reproduce green suite: same driver command above with `--report` pointing to a NEW filename to preserve this snapshot.

## Next
- Lead review of the tracked diff and green raw report; then integrate without treating dist as canonical until rebuilt.
- 03-02 can rely on ordered spawn queue, type table, unified damage/kill and phase graph; explicit helper spawnSummons is not yet called.
