# Phase 2 规划执行证据

## Scope and identity

- 工作树: `D:\Personal\game\.worktrees\phase2-combat`
- 分支: `feat/phase2-combat`
- 起始提交: `3015915 chore: establish zombie tide baseline`
- 本轮只新增/修订 `.planning/phases/02-combat-slice/` 及规划完成时所需的共享 `.planning/STATE.md`/state/R/ROADMAP 标计划记录。不得改任何游戏实现源码、Phase 1 VERIFICATION 或既有完成勾选。
- 起始 `git status --short --branch`: `## feat/phase2-combat` / `?? .planning/`（大量既有未跟踪规划材料已存在，不在本轮全部暂存）。
- Git: `D:\Personal\game\.tools\mingit\cmd\git.exe` → `git version 2.56.1.windows.2`。
- 可验证 JS 命令运行时: `$env:ELECTRON_RUN_AS_NODE='1'; & "D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe" -p "process.version"` → `v24.22.3`。
- 所有本阶段 commands 在浏览器计划验证时只写入未来执行命令；本轮未运行 execute-phase 或伪造游戏运行通过。

## Requirements grounding

`ROADMAP.md` 已核实 Phase 2 `Requirements: INPUT-02, INPUT-03, COMBAT-01, COMBAT-02, COMBAT-03, COMBAT-04`。`REQUIREMENTS.md` 中不存在 MOVE-01/02/03；六个真实需求涵盖同一移动规则、four-way normalization、obstacle collision、magazine/reload/ammo HUD、range nearest LOS acquisition、never fire without visible target、wall stops bullet before damage。移动/碰撞主体在 Phase 1 已有接口，Phase 2 要复用验证并保持双端收敛，不能绕过当前 `moveBody`。

## Official initialization and capability route

`init.phase-op 2` succeeded: `Phase: 2 / 双端移动与自动战斗切片`, `Phase Dir: Not yet created`, `Expected Phase Dir: null`, `Has CONTEXT: false`, `Has RESEARCH: false`. 根据 `Mode=mvp` 自动路由 case D，锁边界锁实现无开放问题。预审发现两处讨论完成 marker 曾丢失后已重建：于 `02-combat-slice/02-CONTEXT.md` 写齐 D01–D15 和单一 `Discussions captured (all areas covered)`；`02-DISCUSSION-LOG.md` 有真实 D01–D15 记录以及唯一 `## DISCUSS_COMPLETE`。下文的区域覆盖表正是本次补齐的证据，不把初次简报当作实际 marker 核验。

`init.plan-phase 2` succeeded: `Phase Dir: 2`, `Expected Phase Dir: 02-combat-slice`, `Phase Number: 2`, `Phase Name: 双端移动与自动战斗切片`, `Has CONTEXT: true`, `Has RESEARCH: false`, `Response Language: zh-CN`, `has_context=true`, `has_research=false`, `has_patterns=false`, `commit_docs=true`。

Capabilities enabled: `ui_phase: true`, `ai_integration_phase: true`; `extended_context: false`; `compact_content: false`; code review disabled at the plan checkpoint; mandatory transitional UI + no-AI applicability contracts executed. THREAT, EDGE, CONVENTIONS, ARCHITECTURE flags false — applicability review remains recorded rather than silently skipped.

`discuss:pre`/`discuss:post`/`plan:pre` roots enabled no matching caps; `references: false, graphify: true` not applicable because no pre-existing graph to sustain. MATCHED CAPS output `BRAND → absent-files` `AI → discuss:post` `VENN → discuss:post`. `query ui.brand --raw` returned `;; ;;;;;;`. `query planning.inspect --pick commit_docs` returned true plus legacy `AGENTS.md no profile, no config, no prompt files` path observations; this is not an authorization to modify those files.

## Recorded unavailable subtools — no fabricated success

1. `loop config-get hooks.discuss.pre --raw` → `Error: Unknown loop subcommand: config-get. Available: render-hooks`; replaced with the installed `loop render-hooks discuss:pre`, then actual `discuss:post` and `plan:pre` commands above.
2. `verify codebase 2 --json --ast` → `Error: Unknown verify subcommand. Available: plan-structure, phase-completeness, references, commits, artifacts, key-links, schema-drift, codebase-drift, context-drift`; replaced by local read of `feicheng-shichao/game.js`, Phase1 temporary trails, Phase1 VERIFICATION and portable-Git boundary check `git diff -- feicheng-shichao/game.js` (empty). This is a planning-source audit not game runtime verification.
3. `query phase.requirements 2 --json` → `Error: Unknown phase subcommand. Available: uat-passed, next-decimal, add, add-batch, insert, remove, complete, list-plans`; no invented tool result. Independently derive IDs from ROADMAP + REQUIREMENTS, require planners to reference them orthogonally, run installed `check requirements`/`check decisions` after PLAN commit.

The current dispatch surface offers only generic named `openspec_developer`/`openspec_reviewer`, with no `agent_type` routing and no typed gsd-planner/gsd-plan-checker tool. Each mapper, researcher, planner/checker/reviser uses the selected local agent definition or complete relevant responsibilities as its role contract, tagged marc `unsigned: generic-agent workaround`. `gsd_defaults` result: model inherited at all planning/checking roles, subagents enabled at research/map/planning/plan-checker, `--auto` gates-only/no-user commissioned in this run — current operator expressly made it fully execute planned+checker loop once with no questions.

## Contract conditions carried forward

- Phase 1 G12 evidence `01-VERIFICATION.md:133-143`: initial min 27/avg 55, valid reruns min 29/avg 55 and min 27/avg 56 on 852×393 `touch:true`, with `playing/errors=[]`; effective re-runs used the default 15 seconds, not a claimed two-minute passing threshold. All three minima 27/29/27 are `<30`; current last build official re-run not executed this planning.
- Phase 1 G13 `01-VERIFICATION.md:147-158`: independent performance first `maxFrameMs=665.4000000059605`, `fpsMin=75.89172780224177`, watchdog/correctness regression failure; threshold is **500ms** (160ms in an earlier note was a planning factual error). Later 394.8/28/31.6ms can passes cannot erase the initial one, older 538.6ms stays too. Stress body counts are actual 100 normal +20 heavy +50 pooled projectiles. No Phase2 statement silently marks these resolved or reduces thresholds.
- Plan shall explicitly use the working input command basis, dynamic command ownership after pointer tracking, stable static-first geometric casts, actual `CANVAS_FONT`, touch `pointercapture` + `touch-action:none`/coordinate conversion and no UI dynamic font load. Player portrait orientation is unsupported this phase; existing overlay must remain readable rather than auto-rotate.
- Bounded GSD checker/revision Union maximum 3 revisions. Missing/incorrect checker output or warnings trigger a single adjudicated revision, not repeated inline edits to the same plan version; `checker base hash == one immutable intended plan revision` is recorded separately for each attempt.

## Fresh source audit at plan initialization

- `feicheng-shichao/game.js:1355-1526` is authoritative for actual `FixedStepSimulation`, `hashState`, `InputRouter`; `entities` are reset directly and `hashState` already loops hero/move/entities/hp/rng but no `dynHash` symbol currently exists. `01-03-SUMMARY.md` mentions new integration API names as possible growth seams; planners must not call an unchanged source `ProjectilePool.tick()`/`dynHash()`/`SegmentCircle` an existing export without re-reading.
- `feicheng-shichao/game.js:281,1528-1576,3564-3623` provides `hasLineOfSight`, `touchUI` and real pointer registration. No disabled experiment mouse flag exists at those handler lines; touch handlers gate layout hit-testing, not old summary assumptions about a hidden second joystick. Mouse must not create stick movement. `InputRouter.key/setStick` emits `simulation.tick+1` commands on input events, not a new variable-delta write.
- `feicheng-shichao/game.js:2623-2789` is only a `QueueProjectile(pool,spec)` and performance-stress path; the formal target selection, HP application, dynamic collision and live projectile update are still absent and not passed by Phase1 fixtures. `game.js:3024,3188` retains legacy host assertion that enemies are phantom fixture pairs. Phase 2 must update an affected regression so real trainees are distinct from fixture visualization; never mark a real training enemy `fixture=true` merely to retain a stale assertion.
- `feicheng-shichao/game.js:281` LOS uses a zero-radius segment static map query. Any new muzzle/circle-target selection must not imply that this scalar t is the end of live actor-point circle collision or that circle raycast API already exists.
- `feicheng-shichao/game.js:3443-3500` has latent stale fixture checks in the old restart suite, but this planning audit is not a claim that those tests run or pass now. Plan fixtures must replace the assertion with covered live-entity/prototype cleanup semantics, not simply delete regression coverage.

</content>
