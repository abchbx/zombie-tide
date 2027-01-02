# 04-03 — Pause semantics & single resume entry

## Scope delivered

- PAUSE-01 pause semantics: while paused the fixed-step simulation does not advance `tick`, wave timers or any gameplay state; the render loop keeps drawing the HUD and the pause overlay.
- PAUSE-02 single resume entry: touch and desktop share one visual layout and one command path — the only pause-card action is `继续游戏` (resume). No restart button, no second entry.
- Fixed the defect where the main loop called `simulation.step(pending)` while `phase === 'paused'` (the step's playing-branch guard already returned early, but the tick write `this.tick = nextTick` ran unconditionally and could jump the clock; now guarded by phase).
- D-13: while paused, only a `resume` command is consumed; every other pending command is dropped and counted (`lifecycleCounters.droppedPausedCommands`).

## Changes (feicheng-shichao/game.js)

| Area | Change |
|---|---|
| `FixedStepSimulation.step()` | tick write guarded: `if (this.phase !== 'paused') this.tick = nextTick` |
| Frame loop `else` branch (paused) | only `resume` commands reach `simulation.applyCommand`; pending restart still handled; all other commands dropped + counted |
| `layout()` | pause key r26; single resume card 200×64 (desktop) / touch drawAction; restart removed; validation `['start','resume','continue']` |
| `hitTest()` paused branch | only `inRect(layout.resume, 16)` → `'resume'` |
| Pause overlay draw | card fill `#16202a`; touch: one `drawAction(layout.resume,'继续游戏')`; desktop: one `继续游戏` text action; restart button and `P 继续 · R 重开` line removed |
| `bridgeProjection` | added `autoPaused` |
| `phase4Test` | added `inputStateProbe()`, `pauseOverlayProbe()`, `hitTestAtProbe`; touchMetrics restart key renamed to `continue` |
| Input | `Escape` added to controlled keys; `KeyP`/`Escape` share the same toggle; blur/visibilitychange hidden auto-pause only from `playing`; visible never auto-resumes |
| `lifecycleCounters` | added `droppedPausedCommands: 0` |

## Test driver

`.planning/phases/04-audio-ui-pause-records/phase4-browser-check.cjs` — new `pause` suite (17 checks): manual pause reason, tick frozen over 60 frames, no catch-up burst, canvas non-blank while paused, HUD wave/timer frozen, resume clears reason on both projections, resume continues from the paused tick (≤2 tick), resumed run advances, blur/hidden auto-pause, focus never auto-resumes, single resume entry (resumeCount=1, restartCount=0), resume hit area 220×84 ≥ 44×44, hit test maps to `resume`, KeyP/Escape toggle, touch pause hit 72px.

## Verification

- `node --check game.js` — clean.
- Build: `game_studio_build(path=feicheng-shichao)` → buildId `7ada6da20308`; dist copied to this worktree for the driver.
- RED: first run against the pre-fix build failed on tick-frozen/no-catch-up (tick advanced while paused).
- GREEN: `node .planning/phases/04-audio-ui-pause-records/phase4-browser-check.cjs --suite pause` → `ok: true`, exit 0.
- Full regression: `node .planning/phases/04-audio-ui-pause-records/phase4-browser-check.cjs` (bridge, hud-model, contrast-spec, touch-hit, storage-records, pause-bridge, pause) → `ok: true`, exit 0, zero console errors.

## Reports

- `.planning/phases/04-audio-ui-pause-records/reports/phase4-green-pause.json` (pause suite, ok=true)
- `.planning/phases/04-audio-ui-pause-records/reports/phase4-green-all.json` (all suites, ok=true)

sourceHash `a2c877146dc6133726d1d09f5c53d68a17abb972a610dec143d6c10a1a971105`, builtHash `7ada6da203084fc7fef271cfd8b50c6390a3c6ed45405935168391fc3d837145`, sourceIncluded.included=true.

## Follow-ups

- None blocking. `dist/` is intentionally untracked.
