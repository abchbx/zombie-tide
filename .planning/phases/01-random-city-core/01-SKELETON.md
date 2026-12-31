# Walking Skeleton: Official Studio Offline City Exploration

> Generated: 2026-12-30T22:24:00+08:00
> Phase: 1 — 可探索的随机城市内核
> Status: planned contract; no game project creation, build, playtest, browser run or export was performed during planning.

## Capability Proven

The planned acceptance trace is **game_studio_create → one classic feicheng-shichao/game.js → real #game Canvas keyboard movement → isolated #test deterministic replay → official game_studio_build/playtest/export → file:// offline movement in phase1-skeleton.html**.

A player will open the exported HTML, start a random but validated city, move through real cover using WASD/arrows and see a smooth bounded camera. The trace crosses project creation, input, geometry, simulation, rendering, telemetry, build tooling and single-file offline delivery. It does not claim backend, account, database, route, server-rendered UI or dev-deployment connectivity: those layers do not exist in this product.

This framing holds across all five greenfield phases: every later phase grows the same playable game.js and official export rather than building a separate horizontal application stack.

## Architectural Decisions

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 1 | **Runtime / state store** | Browser-local classic ES2020+ IIFE, fixed 60Hz Simulation and isolated per-call test Simulations; no server | Matches offline single-file delivery; seeded command streams make map/replay tests possible without services |
| 2 | **Project layout** | Workspace `@feicheng-shichao/game.js`, manifest `game.json`, official generated `dist`/`export` | Source and build provenance remain unambiguous; only studio writes dist/export; plugin installation is reference-only |
| 3 | **Data layer** | Immutable MapData plus mutable authoritative RunState, AABB/PRNG vectors and bounded JSON evidence | Stable IDs and explicit geometry/validation stages allow reproducible acceptance without inventing a database |
| 4 | **Auth** | N/A — no accounts, credentials or privileged remote operations | Sole trust controls are finite local test parameters, only accepted maps entering RunState and no arbitrary script injection |
| 5 | **Deployment target** | `file://` single HTML; no backend, database, HTTP routing or dev deployment | Explicit product constraint; file scheme is exercised by the planned export smoke test |
| 6 | **Cross-cutting input** | KeyboardEvent.code → InputRouter → canonical commands → FixedStepSimulation | Injecting commands makes cores independently testable and supports future waves/touch without changing authority |
| 7 | **Cross-cutting stats** | Typed-array ring-buffer percentiles, bounded attempts, actual geometry telemetry and reproducible JSON | Private appearance counters and forecast FPS are excluded; thresholds are measured per full workload |
| 8 | **Cross-cutting conflict/events** | Stable (tick,seq) ordering, shared CONTACT_SKIN=0.01 and deterministic tie-breaks | Later enemy/projectile collisions and respawns inherit a deterministic contract |
| 9 | **Cross-cutting host contract** | window.GAME, __gameState, __autoplay, __renderSlots, bounded postMessage errors/renders | Current local studio tools can produce real playtest evidence without adding nonexistent parameters |
| 10 | **Coordinator** | RunController owns title→playing/new-map restart within Phase 1; later wave/settlement controllers integrate the same RunState | Explicit plan attribution prevents two controllers or duplicate listener/rAF loops competing for ownership |

## Stack This Architecture Requires

Every rack row is planned acceptance, not a completed measurement.

- [x] **Phase 1 planned runtime:** project creation, seeded city, keyboard movement, one Canvas, GeometryService, FixedStepSimulation, Camera, #test hooks and current browser evidence driver
- [ ] **Phase 1 create gate:** project created by game_studio_create with collector/landscape and no directory precreation workaround
- [ ] **Phase 1 runnable/host gate:** current game_studio_build/playtest/export succeeds; real movement, playing phase, zero errors/requests/hero-off-screen and sampled FPS ≥30
- [ ] **Phase 1 logic/perception:** 10,000 seeds and every fallback validate; unified normal/heavy/player/projectile geometry passes; move/LOS tests pass
- [ ] **Phase 1 rules/state:** 100 seeds×1200 ticks match across 30/60/120; 20 restarts and zero background catch-up pass
- [ ] **Phase 2 planned runtime:** same game.js gains per-pointer touch joystick, automatic rifle LOS/range targeting, firing, reload, ammo HUD and blocked bullet events
- [ ] **Phase 2 runnable:** desktop and touch landscape studio presets demonstrate real movement, firing and kills with one rule set, no external requests and current builds
- [ ] **Phase 2 logic/perception:** near-but-walled vs far-but-visible/tie/dead targets, no-target ceasefire, reload progression and high-speed wall-first casts pass fixtures
- [ ] **Phase 2 rules/state:** damage/fire rate/infinite reserve/magazine reload advance through fixed-step commands and state, identically for desktop and touch
- [ ] **Phase 3 planned runtime:** the same RunState grows four enemy kinds, eight waves, recovery/upgrades/multi-projectiles and three-ability Boss with win/loss settlement and clean new-map restart
- [ ] **Phase 3 runnable:** fixed-seed full eight-wave runs and repeats produce real duration, wave/kill/survival evidence rather than a short smoke standing in for completion
- [ ] **Phase 3 logic/perception:** distinct enemy/Boss perception and warnings, bounded summons, wall-respecting projectiles and visible upgrade choices/fixtures pass
- [ ] **Phase 3 rules/state:** XP FIFO, capped multi-shot/penetration/ricochet, hit dedupe, rest/wave outcomes and one settlement per run remain deterministic
- [ ] **Phase 4 planned runtime:** programmatic visuals/audio, accessible pause/mute/volume/reduced-motion and local best-record settings use the same game and input lifecycle
- [ ] **Phase 4 runnable:** desktop and phone-landscape playtest plus physical-device evidence distinguish real touch/audio behavior from simulated presets
- [ ] **Phase 4 logic/perception:** crosshair/damage/Boss warning/UI, gesture audio unlock, pointer cancellation/resize/DPR/safe-area cases are readable and input-safe
- [ ] **Phase 4 rules/state:** blur/hidden pauses with no catch-up, audio baselines do not multiply on restart and local settings/records persist across reload without accounts
- [ ] **Phase 5 planned runtime:** final integrated 8-wave/Boss/auto-fire/touch/growth/pause/record game is built and signed off through official studio tools
- [ ] **Phase 5 runnable:** desktop/touch/full-flow and all platform presets run and are visually reviewed; exported <24 MiB HTML opens offline
- [ ] **Phase 5 logic/perception:** performance worst-case setup, projectile/LOS/control/HUD evidence and manual acceptance close VAL-01–12
- [ ] **Phase 5 rules/state:** full eight-wave/Boss/game-over/upgrade/pause/restart transitions precede final local stats signoff and offline DELIV-02
- [ ] **Phase 1–5 delivery gate:** every later slice re-exports the current independent HTML with a versioned build note; no phase replaces studio export with manual HTML

## Next Phases

| Phase | Ground already laid by the skeleton | Cost avoided by starting here |
|---|---|---|
| Phase 2 | Commands, deterministic state, normal/heavy casts, projectile fixtures, camera/CSS transforms and official desktop/touch playtest presets | Touch movement and automatic rifle targeting avoid inventing a second collision, LOS or target-query path |
| Phase 3 | RunController, title/restart ownership, fixed-step time, enemy/body sockets and measurable replay reports | Eight waves, upgrades, Boss and one-shot settlement avoid another game-entry loop, timer or reset implementation |
| Phase 4 | Unified input/lifecycle, visible landmark/cover rendering, measured performance workload and file:// export | Audio/pause/accessibility/local settings reuse stable state and interpolation without duplicate rAF or backend storage |
| Phase 5 | Current official build/export, full report schema, real performance and screenshot evidence | Final integration can focus on acceptance rather than rebuilding the delivery pipeline |

## Design Decisions

1. 60Hz fixed-step simulation + render interpolation because targeted wall slides/projectile casts and render fps/halting must share one stable result; careless variable-delta updates change first-contact order and seed/replay hashes (see `@D:/Personal/game/.planning/phases/01-random-city-core/01-RESEARCH.md` §5 Pattern 5).

## Assumptions / Out of Scope

- The five EDGE-COVERAGE items stay `unclassified/unresolved`; their exact assumptions and `flagged: true` locations are enumerated in `@.planning/phases/01-random-city-core/01-01-PLAN.md` … `01-03-PLAN.md`, never silently resolved.
- Out of scope: formal automatic fire/damage/deaths, touch joystick, enemy waves, growth/Boss/pause/settlement/records, backend/account/database/router/server/dev deployment.
- Formal combat in Phase 2+ may reuse the retained telemetry/hit fixtures as geometric proof; Phase 1 does not activate a reward or damage rule.
- Two-engine equivalence and physical-phone endurance are future evidence; Chrome injected schedules do not establish them.
- Only local game_studio_* calls with verified parameters build/run/export the game; no server or custom HTML generator is part of the skeleton.
