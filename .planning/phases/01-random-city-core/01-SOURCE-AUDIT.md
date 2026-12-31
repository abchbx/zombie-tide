# Phase 1 Multi-Source Coverage Audit

**Scope:** Phase 01 / 可探索的随机城市内核；standard, coarse, TRACER_MODE, WALKING_SKELETON, MVP_MODE, REVERSIBILITY_GATES.
**Inputs read in full:** gsd-planner.md, workspace/game AGENTS.md, STATE.md, ROADMAP.md, REQUIREMENTS.md, CONTEXT.md, RESEARCH.md, PATTERNS.md, PLAN-PRE-HOOKS.json, EDGE-COVERAGE.json, five planner references, game-studio SKILL.md and collector game.js (970 lines).
**Source control:** `git ls-files` exited 128 (`not a git repository`). No claim of enumeration from an actual git repo. Runtime source is restricted to the new independent root `@feicheng-shichao/`; the read-only plugin mirror is never a `files_modified` target.
**Result:** every current-phase requirement, roadmap success/final-validation peer group, D-01–D-16 and research component has a plan match; no unplanned current-phase item was found.

## 1. Assigned Requirements — exact-once frontmatter assignment

| Requirement | Acceptance covered | Requirement-bearing PLAN | Test witness |
|---|---|---|---|
| MAP-01 | 5120×3840 starting city, fixed roads/landmarks/cover, WASD/arrows, moving collision, 42–48s route, smooth bounded lookahead camera | [01-01-PLAN.md](01-01-PLAN.md) | 01-explorer-test-results.json + studio playtest/screenshots |
| MAP-02 | Grid+ring stable skeleton, market props/chassis/bus-wreck baskets/cluster rotation, safe opened street, per-run change | [01-02-PLAN.md](01-02-PLAN.md) | 01-map-test-results.json: fixed roadHash, varied cover, 10,000 seeds |
| MAP-03 | Multi exits, normal/heavy dual clearance, two internally disjoint different-sector routes, bounded regenerate/repair/fallback | [01-02-PLAN.md](01-02-PLAN.md) | BFS/min-cut witnesses, ≤50 attempts/≤4 repairs, 8 fallback maps, fallback≤1% |
| MAP-04 | All required actors and both projectile factions use ground bases not decorative bounds; player collides, bullet stops at wall | [01-03-PLAN.md](01-03-PLAN.md) | 01-kernel-test-results.json: four groups, negative vectors, unifiedGeometry failures=0 |
| INPUT-01 | Layout-independent equivalences, diagonal normalization, opposite cancellation, immediate stop, no inertia | [01-01-PLAN.md](01-01-PLAN.md) | Real keyboard events and canonical move-command assertions |

Frontmatter requirements lists are exactly `[MAP-01, INPUT-01]`, `[MAP-02, MAP-03]`, `[MAP-04]`. Every other requirement ID remains owned by its existing later phase.

## 2. ROADMAP Phase Goal Decomposition

| Roadmap goal/success item | Plan → task | Verification |
|---|---|---|
| Fixed government/grid-ring streets + recognizable center/hospital/station/gas landmarks | 01-01/T1 route renderer skeleton; 01-02/T1 complete data/layout | Screenshots, stable roads/landmarks, border/perimeter walk tests |
| Multiple cover combinations/orientations by block, safe multi-exit street and shortcuts | 01-02/T1 templates/rotations/clearance; 01-02/T2 bound repair | Hazards rejected, heavy main-lane clearance and alley connectivity |
| Connected/dual-route safe birth without center-only spawn | 01-02/T1 spawn candidates + BFS + max-flow; 01-02/T2 fallback revalidation | unsafeSpawns/normalDisconnected/heavyDisconnected/routePairFailures all zero |
| New seeds, attempt-based regeneration and replay | 01-02/T1 PRNG/hash streams; 01-02/T2 runSeeds | fixed PRNG vectors, replay mismatch zero, ≥10,000 exact seed count |
| Desktop responsive controls and large-city movement feel | 01-01/T1 walking skeleton; 01-01/T2 measured feel/camera | Key equivalence, normalization, stop, slide, 42–48s route, 60-tick intro |
| Shared player/normal/heavy/projectile obstacle geometry | 01-03/T1 GeometryService refactor and tests | All group cases A→B/B→A, edges, parallel, corner, multi-wall, alley, wall |
| Formal game-studio create→build→playtest→export | 01-01/T1 and T3; 01-02/T3; 01-03/T3 | Current official artifacts; direct `file://` export smoke; <24 MiB |

### Final validation peers
| Required final gate | Plan coverage | Witness |
|---|---|---|
| ≥10,000 seeds, map/route failures=0, fallback≤1% | 01-02/T2; 01-03/T3 repeats full runAll | Exact aggregate counters and replayable failure bundles |
| 100 seeds×1200 ticks, 30/60/120 hashes identical | 01-03/T2 replay matrix; 01-03/T3 runAll | Checkpoint/final hashes; first divergence seed/tick/commands |
| Unified geometry, player and projectile blocked by walls | 01-03/T1; 01-01/T2 slide case | Cross-group results and actual wall motion/cast events |
| Current version desktop playable, smooth move/scroll/look-ahead, no invisible-wall maze | 01-01/T2–T3; 01-02/T3; 01-03/T3 | Clean official playtest, camera corner/intro/stop cases and screenshots |

## 3. CONTEXT Decision Coverage D-01–D-16

| Range | Decision | Plan | Acceptance / calibration |
|---|---|---|---|
| D-01 | End-to-end feel ≈45s | 01-01/T2 | Legal west→east route 42–48 simulated seconds; constants remain flagged assumptions until observed |
| D-02 | Grid main roads + ring branches | 01-02/T1 | Seven vertical + four horizontal initial centerlines; stable `roadHash` |
| D-03 | Four fixed不可进入 landmarks | 01-01/T1 initial basis; 01-02/T1 full sockets | Plaza center, hospital NW, station SW, gas NE; fully blocked bases + perimeter routes |
| D-04 | Visible ruins perimeter | 01-01/T1 + 01-02/T1 | Overpass/barricade/car rows; border base collision and walk tests |
| D-05 | Wide street + clustered cover and route choice | 01-02/T1 | Template clear spans and egress, no independent random scatter |
| D-06 | Block-based template/rotation | 01-02/T1 | Whole-cluster weighted draw with quarter turns and sockets |
| D-07 | Main-lane crowds vs narrow player shortcuts | 01-02/T1 | Starting 192 main/48 alley; normal r16 and heavy r28 separate station checks |
| D-08 | One ground basis, decoration not collidable; costly attribution `tree-546b362cf6b05fbe:technical-design` | 01-01/T1 establishes architecture; 01-02/T1 derives grids; 01-03/T1 closes | world.obstacles sole source; three tasks carry post-name costly reversibility tags; decoration negative tests; rollback restores plan state/generated build and reruns all |
| D-09 | Random safe birth region not fixed center | 01-02/T1 | Only passing spawnZones; rejected-center bias test optional but acceptance exact zones |
| D-10 | Approx 1s orientation intro + nearby landmark/two routes | 01-01/T2; 01-02/T1 | Ticks 0–11 enter, 12 sets target, 13–35 hold, 36–59 return; zoom=1/1.18; paths/landmark in view |
| D-11 | Safe open birth street ≥2 routes | 01-02/T1 | 96-unit safeRadius, body clear, different-sector max-flow≥2 |
| D-12 | Restart avoids prior birth and prefers new facing | 01-02/T3 | 20 restart area/layout mismatch zero; same-facing only when no alternative |
| D-13 | Direct responsive desktop movement | 01-01/T1–T2 | Press immediate, release next tick, normalized diagonal, no inertia |
| D-14 | Smooth follow/small forward offset/slow recenter/no target bias | 01-01/T2 | 96-unit start offset; 0.10s focus +0.12s ahead +0.35s recenter half-lives |
| D-15 | Wall slide not bounce/stick | 01-01/T2; 01-03/T1 | Three-contact continuous sweep, tangent projection, cap witness |
| D-16 | Bounded camera shows no outside blank | 01-01/T2 | Four-corner screenshot/heroOnScreen and no blank assertions |

## 4. RESEARCH and Local-Pattern Coverage

| Component / researched constant | Plan match | Evidence owner |
|---|---|---|
| Fixed rc.11 host contract, canvas DPR≤2, classic game.js no build step | 01-01/T1 | Create/build/playtest/export schema, renderer/host hooks |
| PRNG xoshiro128++ + mix32 values, stream isolation, runSeed/attempt | 01-02/T1 | Vectors, repeated hash, fx-isolation |
| MapData stable coordinates 32 visual/16 nav, immutable IDs/stable order | 01-02/T1 | Structural/mutation fixtures |
| Main roads 192, branches 96, alleys 48, spawn96/exclusion576 | 01-02/T1 | Clearance/spawn safety and intro-fit validators |
| Structural + radius-specific BFS + internal vertex-disjoint max-flow | 01-01/T1 permanent seam; 01-02/T1 full implementation | BFS, capacities, cut/path/hash witnesses |
| ≤50 attempts, total≤4 optional-cover repairs, ≥8 validated fallbacks | 01-02/T2 | Loop accounting, fallbackRate≤0.01, all-fallback validation |
| Replay matrix 100×1200, injected dt=0, state hash divorced from camera | 01-01/T1/T2 initial; 01-03/T2 full | 30/60/120/zero-frame, background and divergence witness |
| IntroCalc/camera clamp, view/CSS/DPR separation | 01-01/T2 | Center/four-corner/intro/stop cases |
| Ground AABB sweep/cast/LOS, CONTACT_SKIN=.01, max 3 contacts | 01-01/T2; 01-03/T1 | All factions and negative fixture equality |
| World gen p50/p95/max + total<300s | 01-02/T2; 01-03/T2 perf and T3 runAll | Timing/watchdog/witness fields |
| Performance fixture 100 normal+20 heavy+50 projectile, 5+10s×3, sim16.666/update8/render7ms | 01-03/T2 | p95/alive/cast/path/projectile/GC/cap counters and screenshots |
| Autoplay and host telemetry truth/non-teleport, drawCharacter shared | 01-01/T3 | Displacement/command audit, slot tick unchanged |
| Pre-send forty-line execution-context + shallow whole-module inventory | 01-03/T3 | Final release source/check review plus report |
| Collector reuse only DPR/keyboard/render/Slots/state/errors/rAF; old code not reused | 01-01/T1; all implementation read_first | No `zombie-siege`/`zombie-dungeon` paths in files_modified |
| 15s desktop studio playtest; FPS=30 floor; no invented portrait/touch/restart/seek controls | 01-01/T1/T3; 01-02/T3; 01-03/T3 | Exact studio payloads; future full-flow phases untouched |
| Rejected backends/database/router/dev server/CDN/inline icons/old clocks | 01-01; 01-SKELETON | No files/dependencies/backends or fake deployment layer planned |
| Future auto-fire/touch/waves/growth/Boss/pause/records | Explicit phase fences in all three plans | SURV/COMBAT/PROG/BOSS/INPUT-02 remain unassigned here |
| Package legitimacy / stale schema / agent attribution gates | All threat_models and read_first; STATE/AGENTS links | No packages, tested local tool schema, `tree-546b362cf6b05fbe:technical-design` |

## 5. EDGE_ABSENT / PROHIB_ABSENT Equality

| Probe source ID | Disposition | Exact location |
|---|---|---|
| MAP-01 (unclassified/unresolved) | Must-have city/camera/key behavior + flagged-assumed 5120×3840,120u/s and code-key measurements | 01-01 frontmatter `flagged_assumptions[MAP-01]` and `[INPUT-01]` contributions; MAP-01 tasks T1–T3 |
| MAP-02 (unclassified/unresolved) | Must-have different accepted layouts + flagged-assumed 16-unit nav radii 16/28 and road splits | 01-02 frontmatter `flagged_assumptions[MAP-02]` |
| MAP-03 (unclassified/unresolved) | Must-have safe accepted maps + flagged 50 attempts/4 repairs/8 fallbacks and ≤1% | 01-02 frontmatter `flagged_assumptions[MAP-03]` |
| MAP-04 (unclassified/unresolved) | Must-have one geometry + flagged AABB/.01/sweep cross-faction proof | 01-03 frontmatter `flagged_assumptions[MAP-04]` |
| INPUT-01 (unclassified/unresolved) | Must-have layout-independent movement + measurement remains unverified | 01-01 frontmatter `flagged_assumptions[INPUT-01]`; MAP-01/INPUT-01 tests |

**No-silent-drop:** 5/5 rows map exactly as MAP-01→01-01、MAP-02→01-02、MAP-03→01-02、MAP-04→01-03、INPUT-01→01-01. Their five `flagged_assumptions` rows are explicit, with corresponding must_haves and task evidence. EDGE-COVERAGE.json is deliberately left unchanged and all entries remain unresolved/unclassified.

## 6. Prohibition Probe — stage 1 overproduction then stage 2 disposition

The recalled lists below are overproduction, not claims that every generic quality preference is a prohibition. Stage 2 keeps only new/local safety, values, scope or transparency duties with a testable outcome. Routine complete engineering is dropped in Stage 2 unless independently violation-indifferent and locally ratified by RESEARCH/CONTEXT.

### MAP-01 raw recalls
Raw: invisible outer barrier; decorative collider; nausea/amusement-park zoom; aim-tracking camera; keyboard-layout-only controls; inertia added for polish; touchscreen required to start; outside map blank; unreadable overlay font; map from paid assets; raw canvas coordinates for collision; fake 45s sleep.
Stage 2 **keep 2**:
1. **safety** — no unworlded invisible world wall replacing visible ruins ring (CONTEXT D-04).
2. **safety** — no camera target tracking/abrupt zoom/frame-rate-dependent smoothing that overrides movement (D-10/D-14).
Drop without implementation footprint: input semantics and collision math are complete engineering covered by behaviors; aesthetics/preferences not prohibitions; paid assets/network already explicit stack constraints. Unwritten safety/value referrals receive no fake canonical breadcrumb.

### MAP-02 raw recalls
Raw: independent obstacle scatter; repeat previous layout; center-spawn-only; change permanent roads during repair; loot drops imply combat; copy zombie-dungeon; clone zombie-siege; paid icon pack; remote image API; hidden auto-win path; fixed corner spawn; main-road narrowing under one heavy diameter.
Stage 2 **keep 1**:
1. **values/scope** — never read/import/adapt/reuse the two old projects' code/layout/assets, protecting the independent-project value ratified by RESEARCH Out of Scope.
Drop: other rows are full-engineering checks or routine product construction, not unique must-NOT outcomes; source constraints against backend/network are already carried as explicit plan fences rather than new recalled canonical claims.

### MAP-03 hard-safety raw recalls
Raw: accept unvalidated fallback; delete cut witness; lower normal/heavy hazard threshold; unbounded attempts; unlimited repair; forged fallback percent; accepted unsafe enemy exclusion; prior-seed replay overwritten; hard-coded formal Boss behavior; silently teleport to valid spawn.
Stage 2 **keep 1 new safety + 1 shared transparency row**:
1. **safety** — no failed/unvalidated candidate or threshold relaxation to make a seed pass.
2. **transparency** — do not delete failure seeds, min-cut/unreachable witnesses, repair/fallback statistics to improve appearance. This is primary evidence/repudiation surface (failure report boundary), not diagnosability-only: completeness gates large-sample trust and is a principal downstream requirement.
Drop: caps and complete algorithm behaviors remain executable must-haves, not duplicated as merely generic prohibitions; formal Boss is later-phase scope.

### MAP-04 hard-safety raw recalls
Raw: shadow collides; faction-only wall penetration; size-visual-radii instead of ground radii; initial overlap ignored; contact cap silently clamps global state; support fake bullet target through walls; turn tests into live damage; award XP on fixture hits; spawn enemy-wave in test room; skip no-penetration alley case.
Stage 2 **keep 2**:
1. **safety** — no per-faction/hidden divergent collision or projectile penetrability.
2. **scope** — no converting geometric fixtures into formal damage/waves/growth/Boss/touch/pause/records ahead of their phases.
Drop: other entries are implementation algorithms/test vectors assigned to tasks, not probative new prohibitions.

### INPUT-01 raw recalls
Raw: diagonal boost; opposite keys drift; arrow keys behave differently; auto-repeat clears held state; layout semantics vary key meaning; mouse required to begin; hidden default camera movement ignored; inertia for polish; touch joystick required for desktop; pause semantics invented here.
Stage 2 **keep 0**. Each is an implementation/test obligation already fully represented by MAP-01/INPUT-01 behaviors. No additional outcome unwritten, violation-indifferent and locally ratified survived as a prohibition; `PROHIB_ABSENT` therefore yields no INPUT-01 `must_haves.prohibitions` row.

**Recall equality + prohibition-tag exception:** Stage 1 produced raw recalls for all 5 assigned IDs; Stage 2 retained exactly 7 descriptor-less frontmatter rows = 2 MAP-01 + 1 MAP-02 + 2 MAP-03 + 2 MAP-04 + 0 INPUT-01. All have `requirement_id`, `category`, `status: unresolved`, `flagged: true` and own locally supported rationale; none has `check_*`. Stage 1 raw recall is not itself a must-NOT set. The prohibition-tag exception is honored because this source audit includes substantive recalls, and each retained row carries its own disposition rather than an empty pointer.

## 7. Active plan:pre Contribution Dispositions

- **api-integration:** Actual detector executed with embedded Node on the three phase PLANs plus ROADMAP Phase 1 section: `{"detected":false,"signals":[]}`. Skip matrix; no remote API integration and no fabricated COVERAGE.md needed. Local in-process studio tool calls are not remote API capabilities.
- **assumption-delta:** Actual exact ROADMAP Phase 1 section scan returned `{"detected":false,"signals":[]}`. No singular→plural core identity, required→optional storage or derived→chosen primary identity change; no `<assumption_delta_decision>` fabricated. A broad PLAN-prose-only probe was not used as final roadmap verdict.
- **schema-gate:** No ORM/schema file pattern, database or schema push exists. Domain-derived MapData is not a database migration; no fictitious `[BLOCKING]` push task.
- **security:** ASVS 1 / block on high applied. Each PLAN has unique STRIDE IDs (`T-01-01`…`T-01-09`) with severity/disposition/mitigation and `T-01-SC`; no high risk remains without mitigation.
- **drift/UI:** Greenfield no prior implementation, nothing to drift from. Parent-provided gate: `frontend=true`, `hasUiSpec=false`, `block=false`; continue with the approved plans and do not create UI-SPEC. AI integration absent, physics non-AI.
- **reversibility:** D-08 is `costly`, attributed to `tree-546b362cf6b05fbe:technical-design`. No `one-way` choice or `checkpoint:decision` exists; all plans remain autonomous. Unplanned rollback of the geometry model restores the current plan state/integration branch by discarding the alternative source build and rerunning project + studio suites, with no data migration or published remote contract.
