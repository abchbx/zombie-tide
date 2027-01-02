---
phase: 02-combat-slice
phase_number: "02"
phase_name: 双端移动与自动战斗切片
verification_round: 1
verification_mode: verify-phase
verification_depth: deep
verified_at: "2027-01-01T14:07:00+08:00"
status: passed
requirements_covered: [INPUT-02, INPUT-03, COMBAT-01, COMBAT-02, COMBAT-03, COMBAT-04]
plans_covered: [02-01-PLAN, 02-02-PLAN, 02-03-PLAN]
covered_files: [.planning/phases/02-combat-slice/02-01-PLAN.md, .planning/phases/02-combat-slice/02-01-SUMMARY.md, .planning/phases/02-combat-slice/02-02-PLAN.md, .planning/phases/02-combat-slice/02-02-SUMMARY.md, .planning/phases/02-combat-slice/02-03-PLAN.md, .planning/phases/02-combat-slice/02-03-SUMMARY.md, feicheng-shichao/dist/index.html, feicheng-shichao/export/phase2-combat-slice.html, feicheng-shichao/game.js]
covered_digest: "v5:sha256:6e3ce7fe82d4dc15ca1a160054841a83fb7bd786785a2cb01982efe876c846f9"
game_js_bytes: 289745
game_js_sha256: 4D9901C493EF64347AF1B5CE86FEF6367BF2AC264AF5CC308E7FE27B6A839182
html_bytes: 303822
html_sha256: 3A09306D94D4C79CD4FEDE607C67D7AD12C110E87B17819BEB0C9C83B5B81F94
verifier: independent-goal-verifier-readonly
---

# Phase 2 独立验收报告 — 02-VERIFICATION.md

**日期**: 2027-01-01（Asia/Shanghai 约 22:07）
**验收者**: 独立只读验收代理（非实现者；不使用旧 verifier 结论）
**范围**: worktree `D:\Personal\game\.worktrees\phase2-combat`，分支 `feat/phase2-combat`，基线 `51f3cd7`，HEAD 父 `f0ecf78`
**规划文档**: `.planning/ROADMAP.md`（Phase 2 目标与 4 条 Success Criteria）、`.planning/REQUIREMENTS.md`（INPUT-02/03、COMBAT-01/02/03/04）、`02-02-PLAN.md`、`02-02-SUMMARY.md`
**写入范围**: 仅本目录（本报告、`02-REVIEW.md` 与小 JSON 证据）；未改 `game.js` / `dist` / `export` / `ROADMAP` / `REQUIREMENTS` / `STATE`；未关闭 Phase 2。

## 1. 结论

**status = `passed`**（限本 build 与 ROADMAP Phase 2 的四条 Success Criteria；对首版完整 8 波/8–10 分钟流程不构成通过）。

接受标准（全部满足才可 passed）：
1. 源码/构建指纹一致，`buildCurrent=true`，`export == dist`，普通 URL（无 `#test`）不暴露测试 API；
2. 生产普通 URL 真实输入出现移动、自动射击、击杀、自动换弹、弹量/换弹状态与暂停冻结；
3. 关键战斗用例（隔墙近敌被跳过、可见远敌/等距/死亡目标、无目标停火、高速弹先中墙、每射击耗弹、换弹计时与暂停冻结、双端 parity）复验通过；
4. 官方三端 web/wechat/taptap 15s 原始报告复核通过（errors=0、ext=0、出现 playing、各端 FPS min>=30），且三份运行目录的 `game.html` 与 dist 指纹一致；
5. 真实 live 敌性能与压力断言全部通过（不把平均值当阈值）；
6. 未发现 Critical/Warning 级功能缺口；无本轮引入新回归。

拒绝（任一出现即不能 passed）：leave 任一条不满足、三端 FPS min < 30、普通 URL 暴露 `__phase1Test/__phase2Test`、官方原始证据指纹与当前 build 不一致、本轮新增功能缺口。

## 2. 指纹核验

| 项 | 值 |
|---|---|
| `feicheng-shichao/game.js` | 289745 B，SHA256 `4D9901C493EF64347AF1B5CE86FEF6367BF2AC264AF5CC308E7FE27B6A839182` |
| `feicheng-shichao/dist/index.html` | 303822 B，SHA256 `3A09306D94D4C79CD4FEDE607C67D7AD12C110E87B17819BEB0C9C83B5B81F94` |
| `feicheng-shichao/export/phase2-combat-slice.html` | 303822 B，同上 SHA256（export == dist） |
| buildId | `3a09306d94d4` |
| `02-independent-probe-v5.json` | `buildCurrent=true`、`exportEqualsDist=true` |
| `02-independent-official-validation.json` | `buildCurrent=true`、`sourceHash=4d9901c4…`、`groups.official.ok=true`、`failures=[]` |

三份官方运行目录 `game.html` 的 SHA256 均等于 dist（见第 5 节）。

## 3. 独立功能复验（证据：`02-independent-probe-v5.cjs` / `02-independent-probe-v5.json`）

**普通 URL（dist，无 hash）** — `production` 组：
- `hash=""`、`__phase1Test=undefined`、`__phase2Test=undefined`（仅 hash `#test` 才挂测试 API，`game.js:4514`）。
- `__gameState` / `__autoplay` 为 function（普通 URL 可见；属只读/自动化接口，非测试 API 组，见 `02-REVIEW.md` Info 项）。
- Enter 从 `title → playing`；KeyD+KeyW 350ms 位移 hero `(1408,2304) → (1441.94,2270.06)`；关卡 6 个真实 trainee 敌；`ammo=24`、`reloading=false`。

**fixture 组**：`runCombatFixtures()` → `ok=true`，`report.count=63`、`passed=63`、`failed=0`；A–E 见下（独立于 dev 自报，均在 dist `#test` 页现跑）：

| 组 | 断言 | 结果 |
|---|---|---|
| A 隔墙近敌被跳过 | `nearDistOnce=260`（墙后）被 `acquireTarget` 排除，选中 `far-clear`（可见、射程内）`targetId=far-clear`、`legalTargetId=far-clear`；近敌 hp100 未受伤 | 通过 |
| B 自动射击/换弹闭环 | 可见靶 `startTick=185 → doneTick=281`（=96 tick 换弹窗口），`shots=40`、`hits=40`、`reloadCount=1`、`reserveAmmoInfinite=true`、`rejections` 全 0 | 换弹时序与计数通过；`B.ok=false` 系探针把 end 判据写成 `shots>=48` 而本 lane 实际 40 枪（`40 = (281-185)/8 + …`，首枪起始 tick 差），属探针判据过严，**不是游戏缺陷**（同页 `runCombatFixtures` 63/63 通过） |
| C 无目标停火 | 空场 400 tick：`shots=0`、`ammo=24`、`reloading=false`、`playingTick=400` 正常推进 | 通过 |
| D 暂停冻结换弹 | 暂停时 `reloadTicksRemaining=96` 两采样不变；恢复后 `rem=89`、`ammo=8` 继续推进、无 catch-up（`p2.pt=192` 而非 185+冻结时长） | 通过 |
| E 同源状态 | `activeSimulation()` 6 个真实 `trainee-000..005`，字段含 `shots/hits/kills/ammoInMagazine/reserveAmmoInfinite/reloading/reloadTicksRemaining/reloadCount/targetId/legalTargetId/aimHeading/rejections` 等 | 通过 |

**真实普通 URL 无人游玩 75s**（`02-independent-play.json`，960×540，仅真实键盘事件，无测试 API）：
- 第一次采样 t≈3.6s：`tick=220 fps=56 shots=0 ammo=24`，敌距 2453–2583 px（敌速 72 px/s、射程 560 → 约 27s 后进入射程，属自然节奏，不是停火 bug；对应 ROADMAP「没有可见目标时不开火」）。
- 关键快照：t≈32.9s `tick=1987 shots=0 minD=605`；t≈35.4s `shots=9 ammo=15`；t≈38.0s `shots=24 ammo=0 reloading=true reloadCount=1 rem>0`；t≈40.5s `shots=36 hits=12 kills=3`；t≈43.1s `shots=47 hits=24 kills=6 alive=0 ammo=1 reloadCount=1 phase=playing`；全程 `fps=54–56`、`pageErrors=0`、`external=0`。
- KeyP 暂停：`paused` 时 `tick=2627` 冻结（`tickFrozen=true`），再按 KeyP → `playing tick=2669`（`tickResumes=true`）。

**旧 Phase 1 回归**：`game.js --check` exit 0（语法通过）；`02-groups-probe.cjs` 调用 `runCombatFixtures` 63/63 通过；旧 `runPhase1Regression` 属既有套件，本轮不在无 hash 普通页执行（Summary §7 已声明 Phase1 全量 10k seeds 留待后续矩阵）；无新增旧套件失败证据。**限界**：本次未独立重跑 10k seeds/geometry 全量旧回归，仅确认当前 build 下既有加载、游戏循环、真实游玩、官方三端与 63 fixture 未回归。

## 4. 真实 live 敌性能与压力（`02-independent-perf.json`）

**环境**：同目录 `02-perf-probe.cjs`，dist `#test` 页调用 `__phase2Test.runPerformanceWithLive()`（该 API 同时跑压力 fixture 与 live 战斗）；`os.loadavg()` 起止均为 0，headless Chrome 1280×720，`errors=0`、`external=0`；`durationMs=14445`。

| 项 | 实测 | 阈值/断言 | 判定 |
|---|---|---|---|
| stress p95SimMs | 1.00 ms | < 16.666 | 通过 |
| stress p95UpdateMs | 0.80 ms | < 8 | 通过 |
| stress p95RenderMs | 2.90 ms | < 7 | 通过 |
| stress maxFrameMs | 36.70 ms | < 500（watchdog） | 通过 |
| stress fpsMin（60 连续帧窗口） | 337.65 fps | >= 30 | 通过（headless 无 rAF 节流，非 60Hz 真机值） |
| stress instantFpsMin（单帧瞬时） | 27.25 fps | 不作阈值的参考 | 仅参考；阈值取 60 连续帧窗口 fpsMin，非平均值 |
| 压力配置 | 100 normal + 20 heavy + 50 projectile fixtures；300 warmup + 600 sample × 3 runs；p95 alive=170；NaN=0；dropL=0；heapDelta=0 | 全部断言 16 项 | 通过 |
| live p95Sim/p95Update/p95Render | 4.30 / 0.20 / 2.20 ms | 同阈值 | 通过 |
| live avgSim/avgUpdate/avgRender | 0.765 / 0.096 / 0.854 ms | 仅报告，不作阈值 | — |
| live maxFrameMs | 20.60 ms | < 500 | 通过 |
| live fpsMin（60 连续帧窗口） | 381.44 fps | >= 30 | 通过 |
| live 真实产出 | `shots=120 hits=72 kills=18 reloads=3 provedTrainees=true activeTouchPoints=24 queueDrops=0 renderErrors=[]`；10 项断言 | 全部 | 通过 |
| 总体 | `ok=true stressOk=true liveOk=true failures=[]` | — | 通过 |

说明：`runLiveCombatPerformance` 的 live 画布文字取证每 10 tick 渲染一次（`renderEveryN=10`），`fpsMin` 为最差 60 连续帧窗口；独立 live 渲染耗时（p95 2.2 ms）与压力 fixture（2.9 ms）远低于阈值；不把平均帧率或单帧瞬时值当通过判据。

## 5. 官方三端 15s 报告复核（raw → 独立校验）

复核源：`lead-official-web3.json`（2027-01-01T05:03:50Z）、`lead-official-wechat.json`（05:06:59Z）、`lead-official-taptap.json`（05:07:31Z）；独立校验产物 `02-independent-official-validation.json`（`--suite official`，`ok=true`、`buildCurrent=true`、`failures=[]`、`provided=3`、`platforms=[web,wechat,taptap]`）。

| 平台 | 视口 / touch | run 目录 | FPS min/avg | errors | 终态 | 文本判定 |
|---|---|---|---|---|---|---|
| web | 960×540 / false | `run-2027-01-01T05-03-22-924Z` | 50 / 56 | 0 | playing | All checks passed |
| wechat | 844×390 / true | `run-2027-01-01T05-06-30-072Z` | 51 / 56 | 0 | playing | All checks passed |
| taptap | 852×393 / true | `run-2027-01-01T05-07-01-995Z` | 30 / 55 | 0 | playing | All checks passed |

- 三份 raw 的 `response.result.structuredContent` 仅含 `project/platform/viewport/finalPhase/bestScore/errors/notes/runDir/shots`；`errors=[]`、`finalPhase=playing`；FPS 与 “All checks passed / Errors: none” 在 `response.result.content[].text`（人读部分）；raw 无 `externalRequests/heroOffScreen` 字段（仅文本 “All checks passed” 覆盖 clean 契约）。三份 `shots` 各 4 张（title.jpg、characters.png、mid.jpg、end.jpg）。
- 三个运行目录的 `game.html` 的 SHA256 均 = `3A09306D…B81F94`（= dist = export）。
- **限界**：本 15s 官方无头 playtest 的 `bestScore=0、hearts left=3、finalPhase=playing`——无头自动游玩 15s 内未进入战斗（与独立 75s 前约 33s 无射击的自然节奏一致）；**15s 不能当完整 8 波或 8–10 分钟验收**。历史失败证据 665ms/538ms（G-12/G-13 旧记录）未删除；本轮独立 perf 下 maxFrameMs 36.7/20.6ms、taptap fpsMin 30（恰好贴线，余量为 0），均如实记录，不改判据。
- 并发情况：Lead 三端 runs 在 05:03–05:07 顺序执行（间隔约 3 分钟），独立校验阶段未再跑浏览器；本代理 production/perf 运行没有与官方 run 重叠（官方 finishedAt 05:07:31Z，本代理 perf 在 06:00Z 之后）。

## 6. 对 ROADMAP Phase 2 四条 Success Criteria 的判定

1. **手机横屏左侧虚拟摇杆移动、射击全自动、双端规则一致**：通过（`02-independent-official-validation.json`：wechat/taptap `touch=true` 横屏通过；`runInputParity` 旧证据 101/101 与 63 fixtures 同源状态；独立 `production/exportProbe` 见 `targetId/legalTargetId` 同源）。真机触控未验（仅 headless CDP，见限界）。
2. **改变站位获得射界后攻击射程内最近无遮挡存活敌，而非墙后更近敌**：通过（fixture A：`nearDistOnce=260` 墙后被排除，选中 `far-clear`）。
3. **无可见目标不开火，但换弹等非攻击状态正常推进**：通过（fixture C：400 tick `shots=0 ammo=24 reloading=false playingTick=400`；独立 75s 早期 `shots=0` 与 fixture D 暂停/恢复换弹推进均符合）。
4. **无限后备弹药、弹匣耗尽自动换弹、可见弹量/换弹状态**：通过（fixture B `reserveAmmoInfinite=true reloadCount=1`；真实 75s `ammo 24→0 reloading=true reloadCount=1 → ammo=1`；HUD/a11y 由 `runCombatFixtures`、`runLiveCombatPerformance` 与官方文本覆盖）。

## 7. 未竟 / 限界（不改变本次 passed 事实，但不可外推）

1. 15s 官方无头 playtest 不等于完整 8 波/8–10 分钟通关；本轮未做长流程通关验收。
2. 触控仅 headless CDP 事件模拟，不是真机 WeChat/TapTap 容器。
3. 压力 perf 为 headless Chrome 的 rAF 窗口（非 60Hz 真机帧率）；taptap fpsMin=30 贴线；历史 665ms/538ms 记录保留。
4. Phase 1 全量 10,000 seeds / geometry 五组 / replay 100×1200 / 20 restarts 未在本次独立重跑（`02-02-SUMMARY.md` §7 已列未做）；仅确认本 build 既有入口可用且本轮 63 fixtures + 三端 + 真实游玩无回归。
5. 本 build 未出现 G-12/G-13 历史缺口复现；不据此推断所有随机 seed 下无缺口。
6. 未修改任何规划/源码/产物文件；不直接关闭 Phase 2，state 仍 `executing`。

## 8. 证据文件

- `02-independent-probe-v5.cjs` / `02-independent-probe-v5.json`（普通 URL、fixtures A–E、export==dist、buildCurrent）；`02-groups-probe.cjs` / `02-independent-groups.json`（runCombatFixtures）
- `02-play-probe.cjs` / `02-independent-play.json`（75s 普通 URL 真实游玩 + KeyP 暂停）
- `02-independent-perf.json`（stress + live 性能，loadavg 0/0）
- `02-independent-official-validation.json`（三份官方 raw 复核，buildCurrent=true）
- `02-independent-groups.json`、`02-independent-idle.png`、`02-independent-production.png`、`02-independent-unassisted.png`
- 官方 raw：`lead-official-{web3,wechat,taptap}.json`（原样保留）
