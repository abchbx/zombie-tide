---
document_type: verification
verification_mode: verify-phase
phase: 01-random-city-core
verification_round: 6
verification_depth: medium
verified_at: 2026-12-31T13:41:04+08:00
status: gaps_found
automatic_gaps: 2
current_gap_ids: [G-12, G-13]
requirements_covered: [MAP-01, MAP-02, MAP-03, MAP-04, INPUT-01]
decisions_covered: [D-01, D-02, D-03, D-04, D-05, D-06, D-07, D-08, D-09, D-10, D-11, D-12, D-13, D-14, D-15, D-16]
plans_covered: [01-01-PLAN, 01-02-PLAN, 01-03-PLAN]
covered_files: [.planning/phases/01-random-city-core/01-01-PLAN.md, .planning/phases/01-random-city-core/01-01-SUMMARY.md, .planning/phases/01-random-city-core/01-02-PLAN.md, .planning/phases/01-random-city-core/01-02-SUMMARY.md, .planning/phases/01-random-city-core/01-03-PLAN.md, .planning/phases/01-random-city-core/01-03-SUMMARY.md, .planning/phases/01-random-city-core/phase1-browser-check.cjs, feicheng-shichao/dist/index.html, feicheng-shichao/export/phase1-city-core.html, feicheng-shichao/export/phase1-skeleton.html, feicheng-shichao/game.js]
covered_digest: "v5:sha256:639c58d8c70a76fddf7ee3b4fb4460c43808c081c5d883c5b15f1193a001a855"
human_verification_pending: 0
human_pending: 0
game_js_bytes: 200450
game_js_sha256: B6E8394785701AFF40D2B5709BFF887EC305D30A87DE3F994B786AD21FCDB729
html_bytes: 214337
html_sha256: 69B47DAEFFE107463EACCB7782E74E793CD56799BCCF7B3BE3EF75758FE806FE
driver_sha256: F0519E7EC17F1F00661A08FDA2EDF1D16187B05FF244B79B1D43B65F5CC23075
official_build_id: 69b47daeffe1
official_export_id: 69b47daeffe1
official_run_dir: .studio\playtest\run-2026-12-31T04-40-27-991Z
h2_desktop_uat: passed_by_user
h3_xiaomi13_hyperos4_uat: passed_by_user
wr01_pointer_ownership: passed
wr02_spawn_facing: passed
g11_consistency_layer_a: 0/200
g11_consistency_layer_b: 0/576
---

# Phase 1 Goal-Backward Verification — Round 6 / WR-01 / WR-02

## 结论

**status: `gaps_found`，automatic_gaps=2，human_pending=0。** WR-01 重开触控 pointer 所有权与 WR-02 出生朝向修复均已独立通过；完整 `all` 回归也通过。但当前仍有两项自动阻断，不能写 `passed`：

1. **G-12：官方 TapTap FPS 门未闭合。** 原始官方结果为 `fps min 27`，两次有效官方复测分别为 **29、27**，均低于本机游戏工坊 clean 公式要求的 30 FPS。
2. **G-13：本轮独立 performance 出现真实 frame watchdog FAIL。** 首次 `maxFrameMs=665.4000000059605`；后续两次无并发复测及完整 `all` 均通过，但该失败说明帧时间存在抖动，不能删除或放宽 500 ms 门。

H2 桌面与 H3 小米 13 HyperOS4 用户 UAT 均通过；本轮 WR 行为没有改变正常布局、摇杆操作链路或移动输入契约，因此没有新增人工项。官方 TapTap FPS 与 performance 是自动证据问题，不用用户 UAT 抵消。

本轮只验收 Phase 1 随机城市、地图/几何、确定性输入、触控、重开所有权与测试出口。正式战斗、武器、波次、Boss、伤害数值和 `map.flowField` 属于后续阶段，记为 `not_implemented/deferred`，不另计 Phase 1 缺口。

## 1. 当前信任链与覆盖指纹

以下值均重新读取文件、计算哈希或运行当前构建，未采信 SUMMARY 的旧数字：

| 输入 | 当前实测 |
|---|---|
| `feicheng-shichao/game.js` | 200450 B；SHA256 `B6E8394785701AFF40D2B5709BFF887EC305D30A87DE3F994B786AD21FCDB729` |
| `feicheng-shichao/dist/index.html` | 214337 B；SHA256 `69B47DAEFFE107463EACCB7782E74E793CD56799BCCF7B3BE3EF75758FE806FE` |
| `feicheng-shichao/export/phase1-city-core.html` | 214337 B；同上 SHA256；包含当前 `game.js` 原文 |
| `feicheng-shichao/export/phase1-skeleton.html` | 214337 B；同上 SHA256；包含当前 `game.js` 原文 |
| `phase1-browser-check.cjs` | 63805 B；SHA256 `F0519E7EC17F1F00661A08FDA2EDF1D16187B05FF244B79B1D43B65F5CC23075` |
| 官方 build / 双 export | `01-final-build.json`、`01-export-result.json`、`01-final-export.json`：`buildId=69b47daeffe1`、214337 B |
| 官方 web run | `01-official-playtest.json` response.result.structuredContent：finalPhase=playing、errors=[]、runDir=`.studio\playtest\run-2026-12-31T04-40-27-991Z` |
| 离线结构与语法 | 三份 HTML 字符串相同、直接包含当前源码；`script src=0`、module script=0；`node --check game.js` 输出 `SYNTAX_EXIT=0` |

`covered_files` 与 `covered_digest` 由实际命令生成，未手写：

```text
node C:\Users\Administrator\.codex\gsd-core\bin\gsd-tools.cjs query verification.fingerprint D:\Personal\game\.planning\phases\01-random-city-core feicheng-shichao/game.js feicheng-shichao/dist/index.html feicheng-shichao/export/phase1-city-core.html feicheng-shichao/export/phase1-skeleton.html .planning/phases/01-random-city-core/phase1-browser-check.cjs
```

返回 `covered_digest: v5:sha256:639c58d8c70a76fddf7ee3b4fb4460c43808c081c5d883c5b15f1193a001a855`；报告自身未纳入 digest。三份 HTML 的直接哈希与 source embedding 另独立核验。

## 2. 当前独立实测总表

| 项目 | 当前结果 | verdict |
|---|---|---|
| WR mobile，2026-12-31T05:05:05.030Z | `ok/clean=true`；**38/38**；WeChat/TapTap 各 19 项；WR-01 两项双端均通过；desktopTouchHidden=true、portraitMask=true；errors/external=[] | pass |
| facing，2026-12-31T05:05:00.702Z | 12 seeds、`spawnFacingMismatches=0`；E/NE/N/NW/W/SW/S/SE 八映射 `legalFacingMappings=8`、`legalFacingMismatches=0`；defaultHeadingPreserved=true | pass |
| direct 10000 seeds，2026-12-31T05:07:33.316Z | 10000/10000、13/13；`elapsedMs=215168.09999999404`；attempts=10002、repairs=2、maxAttempts=2、maxRepairs=1、fallback=0/rate=0、validatedFallback=8；所有失败计数 0 | pass |
| replay，2026-12-31T05:11:14.230Z | 100 seeds×1200 ticks；divergences=0；backgroundCatchupTicks=0；restartFailures=0；NaN=0 | pass |
| performance 首次，2026-12-31T05:11:25.328Z | **FAIL**：maxFrame=665.4000000059605 ms；fpsMin=75.89172780224177；instant=1.5028554252946231；16 项中 frame watchdog/FPS watchdog/correctness regression 失败 | **fail / G-13** |
| performance 无并发复测 1，2026-12-31T05:14:28.237Z | 16/16；fpsMin=115.45122185479232；maxFrame=394.80000001192093 ms；instant=2.532928064766477 | pass，不能删除首次 FAIL |
| performance 无并发复测 2，2026-12-31T05:19:12.277Z | 16/16；fpsMin=397.08802135033164；maxFrame=28 ms；instant=35.714285714285715 | pass，不能删除首次 FAIL |
| 独立完整 `all`，2026-12-31T05:21:42.043Z | `ok/clean=true`；10000 seeds、geometry56、replay100×1200、restart20、performance16；`multiWindowMismatchCount=0`；named groups generation25/seeds13/geometry56/movement34/spawnFacing21/replay100/restart103/performance16；maxFrame=31.599999994039536 ms | pass，见 G-13 抖动记录 |
| 三份 HTML file:// | dist、主 export、骨架 export 均 title→playing、真实位移、R 重开新 layout、productionExposed=false、productionFixtureCount=0、build/export 同源 | pass |
| 官方 web / WeChat / TapTap | web min30、WeChat min51、TapTap **min27**；三者 finalPhase=playing/errors=[]，但 TapTap 低于 clean FPS 门 | **fail / G-12** |
| 官方 TapTap 有效复测 | run `05-38-27-503Z` min29；run `05-40-22-619Z` min27；均 playing/errors=[]，但均低于 30 | **fail / G-12** |
| drop probe，当前源码 | 12/12；base obstacles 88→85；layoutHash 1537266613→3959586656；roadHash 不变；replay bit-identical；no-drops 不变 | pass |

所有自动探针均拦截报告/截图写入；除本报告外没有修改游戏、dist、export、ROADMAP、REQUIREMENTS 或 git。drop 探针使用内存 DOM shim 处理当前 `touchUI` 的 `querySelector`、safe-area、navigator 等测试壳差异，未改探针文件；此前缺少 shim 的 `document.querySelector is not a function` 是测试壳兼容错误，不是产品失败。

## 3. WR-01：重开 pointer 所有权

### 源码契约

当前 `feicheng-shichao/game.js:1701-1713` 的 `resetForNewRun(map, phase)` 按以下顺序执行：

1. 保存旧 `touchUI.stickPointerId`；
2. 先将所有权设为 `null`，阻止旧输入继续写入；
3. 仅在 `canvas.hasPointerCapture(oldStickPointerId)` 为真时调用 `releasePointerCapture`；
4. 创建新 simulation/camera，调用 `input.reset()`，清零 accumulator/挂起状态。

没有新增 listener 或 rAF。当前输入移动仍在 `game.js:1406-1428` 通过同一个 `GeometryService.sweepCircle` 和 fixed tick 执行；方向存在时才在 `:1419` 以 `atan2` 更新 heading，因此 WR-02 的初始朝向不会替换移动输入逻辑。

### 双端独立证据

| 视口 | WR-01 restart clears old pointer ownership and capture | WR-01 new finger takes over while old finger remains down | 其他移动行为 |
|---|---|---|---|
| WeChat 844×390 dpr3 | pass；`stickPointerId=null`、`oldCaptureReleased=true` | pass；旧 pointer=11，新 pointer=14，`stickActive=true`、x=.8012820852448117 | start、独立移动、pause/resume、restart、双指取消、键盘 P、safe-area 全过 |
| TapTap 852×393 dpr2 | pass；`stickPointerId=null`、`oldCaptureReleased=true` | pass；旧 pointer=11，新 pointer=14，`stickActive=true`、x=.7951653337357306 | 同上，全过 |

本轮普通位移也保持真实：WeChat x=2184→2232、resume x=2288、release 2298→2298；TapTap x=2950→2998、resume x=3044、release 3048→3048。安全区偏移仍为 WeChat stick cx=130.4/pause cx=752、TapTap stick cx=130.88/pause cx=760；横屏与竖屏遮罩断言通过。

历史 RED 保留在 `01-review-fix-verification.json`：双端各两条 WR-01 失败（重开清所有权、旧指不释放时新指接管）；当前 GREEN 为本代理重新执行的 38 项，而不是只引用该 JSON。

## 4. WR-02：spawnFacing 与 heading

当前 `game.js:1363-1370` 从 `MapValidator.SECTOR_NAMES` 查找 `this.map.spawnFacing`，以 `spawnSector * Math.PI / 4` 设置初始 `hero.heading`；缺省或未知字段回退 `-Math.PI/2`。地图生成、布局 seed、方向选择、fallback 与验证阈值未改变。

独立 `facing` suite（2026-12-31T05:05:00.702Z）结果：

| 项目 | 结果 |
|---|---|
| 生成种子 | 12；全部 `open=true`、expectedHeading=actualHeading |
| spawnFacingMismatches | 0 |
| 八合法映射 | E=0、NE=π/4、N=π/2、NW=3π/4、W=π、SW=5π/4、S=3π/2、SE=7π/4；mismatches=0 |
| 缺省字段 | `defaultHeadingPreserved=true` |
| 完整 `runAll` 内同名组 | `namedAssertionGroups.spawnFacing=21`，不是 standalone-only 证据 |

12 个实际种子中的 N/E/W/SW 用例均通过；历史 RED 为 12/12 heading 不一致，当前为 0/12 mismatch。

## 5. G-12：官方 TapTap FPS 阻断

本机游戏工坊源码 `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\lib\index.js:5525` 的 clean 条件为：`errors.length===0 && requests.length===0 && heroOffScreen===0 && phases.some(playing) && (fps===undefined || fps.min>=30)`。因此只看 `finalPhase=playing` 和 `errors=[]` 不足以通过。

| 官方运行 | runDir | finalPhase/errors | 原文 FPS | clean 判定 |
|---|---|---|---|---|
| web，原始 | `.studio\playtest\run-2026-12-31T04-40-27-991Z` | playing / [] | min 30，avg 55 | pass，刚好达到门槛 |
| WeChat，原始 | `.studio\playtest\run-2026-12-31T04-40-47-920Z` | playing / [] | min 51，avg 56 | pass |
| TapTap，原始 | `.studio\playtest\run-2026-12-31T04-41-07-302Z` | playing / [] | **min 27，avg 55** | **fail** |
| TapTap 复测 1 | `.studio\playtest\run-2026-12-31T05-38-27-503Z` | playing / [] | **min 29，avg 55** | **fail** |
| TapTap 复测 2 | `.studio\playtest\run-2026-12-31T05-40-22-619Z` | playing / [] | **min 27，avg 56** | **fail** |

两次复测均使用当前 B6E839 源码、插件默认 15 秒、852×393、touch=true、portrait=false、taptap 平台，顺序执行且没有本代理其他浏览器/压测并发；未调用 build、未改游戏、未放宽 30 FPS 门。`iosDualTouchPassed=true` 只是宿主模拟信号，不能替代 FPS 或真机证据。

另有一次 `05-39-37-421Z` 辅助调用返回 playing/errors=[]，但自定义输出过滤器漏掉了 FPS 行；该次不计为通过或失败，以上两次有效复测已经足以保持 G-12。冷启动/环境抖动可以作为调查假设，不能改写这三次低于门槛的实测事实。

## 6. G-13：performance frame watchdog 抖动

### 本轮原始数据

| 运行 | fpsMin | instantFpsMin | maxFrameMs | p95 sim/update/render ms | 结果 |
|---|---:|---:|---:|---|---|
| 首次独立 performance，05:11:25.328Z | 75.89172780224177 | 1.5028554252946231 | **665.4000000059605** | 1 / .800000011920929 / 2.2000000178813934 | **FAIL：frame watchdog、FPS watchdog、correctness regression** |
| 无并发复测 1，05:14:28.237Z | 115.45122185479232 | 2.532928064766477 | 394.80000001192093 | 1.0999999940395355 / .9000000059604645 / 2.600000023841858 | PASS 16/16 |
| 无并发复测 2，05:19:12.277Z | 397.08802135033164 | 35.714285714285715 | 28 | .800000011920929 / .6000000238418579 / 2.0999999940395355 | PASS 16/16 |
| 独立完整 `all`，05:21:42.043Z | 嵌套 performance 门通过 | 未单独作为顶层 fpsMin | 31.599999994039536 | .9000000059604645 / .699999988079071 / 2.0999999940395355 | PASS 16/16 |

四次均为当前 buildCurrent=true、100 normal+20 heavy+50 pooled projectiles、realCastOrPathQueries=469800、drop/duplicate/contactCap/initialOverlap/NaN=0、30 个 60 帧窗口。首次失败没有 page errors 或 external requests；后续无并发通过证明当前构建可以达到门槛，但不能证明首次长帧没有发生，也不能把 500 ms 门改成宽松门。

本报告将 G-13 记为 **frame-time 抖动阻断**，不是声称每次运行都失败。`01-REVIEW-FIX.md` 另记录过一次高负载单帧 538.6 ms；该历史数字与本轮 665.4 ms 一并保留。若后续要关闭 G-13，需要新的可重复性能证据与明确的调度/负载归因，而不是只引用后续 PASS。

## 7. 完整 seed、replay 与离线出口

### 10000 seeds

直接独立 `seeds` suite 于 2026-12-31T05:07:33.316Z 完成，`testedSeeds=10000`、`seedAssertions=13`、`seedRun.ok=true`、`finished=true`、`failed=null`、`elapsedMs=215168.09999999404`。13 项断言全部通过：完成数、invalid accepted、unsafe spawn、normal/heavy disconnected、route pair、intro fit、fallback rate、max attempts、max repairs、validated fallback、replay mismatch、elapsed watchdog。

`attempts=10002`、 repairs=2、maxAttempts=2、maxRepairs=1、fallbacks=0/rate=0、validatedFallbackCount=8、failedCaseReplayMismatches=0；invalidAccepted/unsafeSpawns/normalDisconnected/heavyDisconnected/routePairFailures/introFitFailures/unreproducibleSeeds/fxIsolationFailures 全为 0。两条 repaired witness 与 Round 5 相同：seed 3061990006 layoutHash=2466371976、seed 1599314897 layoutHash=3224368484，均 replayConsistent=true，支持本轮未改变布局生成结果。

完整 `all` 另有十窗口 `multiWindowMismatchCount=0`，并完成 geometry 56、replay 100×1200、restart 20/103、performance 16，所有 named assertion groups 非空且通过。

### 三份 file:// HTML

| 目标 | generatedAt | 位移 | 重开 layoutSeed | FPS / production gate |
|---|---|---:|---|---|
| `dist/index.html` | 05:11:36.441Z | 61.43049427998806 | 4232233749→16379821 | 56；productionExposed=false、fixtures=0 |
| `export/phase1-city-core.html` | 05:11:43.385Z | 75.52585443322975 | 561149349→3841500644 | 56；productionExposed=false、fixtures=0 |
| `export/phase1-skeleton.html` | 05:11:59.737Z | 63.999999999995374 | 415662717→974806722 | 51；productionExposed=false、fixtures=0 |

三者均 `exportBytes=214337`、`exportCurrent=true`、`buildCurrent=true`、`buildExportMatch=true`、title→playing、heroOffScreen=0、errors/external=[]。三份 HTML 字符串相同并包含当前源码，无外部脚本依赖。

## 8. Requirement coverage

| REQ | status | evidence |
|---|---|---|
| MAP-01 | pass | runAll 城市探索、WASD/方向键、46.733 s traversal 历史合同与当前 WR 输入链路；官方平台 FPS 另列 G-12，不混作地图行为通过。 |
| MAP-02 | pass | 固定骨架/随机掩体、drop 12/12、完整 10000 seeds、相同 repaired layoutHash witnesses。 |
| MAP-03 | pass | 10000 安全出生、normal/heavy 连通、双路线、重试/fallback/replay 全绿，215168.09999999404 ms。 |
| MAP-04 | partial | geometry/replay/最新 performance 与完整 `all` 通过，但本轮独立 performance 的 665.4 ms FAIL 形成 G-13。 |
| INPUT-01 | pass | WR mobile 38/38、双端旧/新 pointer 所有权、键盘降级与 spawnFacing 21 组均通过；H3 为用户真机 UAT。 |

## 9. Decision coverage（CONTEXT 的实际 D-01–D-16）

| 决策 | status | 当前证据 |
|---|---|---|
| D-01 45 秒横穿 | pass | 既有 46.733333333333334 s traversal 合同未被 WR 改变。 |
| D-02 网格/环路道路 | pass | 10000 seeds 与 drop roadHash/布局 witness 通过。 |
| D-03 四个不可进入地标 | pass | G-09 四地标、同 id AABB、16/28 不可进入与 raycast/sweep 证据保持。 |
| D-04 可见废墟边界 | pass（用户 UAT） | H2/H3 用户接受；未以自动截图冒充人眼。 |
| D-05 宽街与掩体 | pass | 几何/掩体样本、drop 与完整种子门通过。 |
| D-06 区块模板 | pass | 当前 drop 物理移除 3 个 cover，布局变化、道路不变、重放一致。 |
| D-07 窄巷 | pass | geometry 56 包含 narrow-slot 与统一几何断言。 |
| D-08 统一地面基座 | pass | 玩家、普通/重兵、双方弹体共享 `world.obstacles` 与 Contact。 |
| D-09 随机安全出生 | pass | 10000 unsafe=0、normal/heavy disconnected=0。 |
| D-10 1 秒 intro | pass | movement intro 精确 60 ticks，阶段 enter/target/return/done。 |
| D-11 两个出口 | pass | 10000 routePairFailures=0。 |
| D-12 重开避开旧区域/朝向 | pass | restart 103/20；WR-01 清旧 pointer，WR-02 消费 spawnFacing。 |
| D-13 直接移动 | pass | WR mobile 位移、键盘、释放停止与 canonical command 全过。 |
| D-14 平滑 look-ahead 相机 | pass | lookAhead=96、cameraBlankPixels=0、recenter/clamp 证据保持。 |
| D-15 贴墙滑动 | pass | slideFailures=0、sweep/contact-cap 断言通过。 |
| D-16 相机边缘夹紧 | pass | cameraBlankPixels=0，边缘 clamp 与 traversal 证据保持。 |

## 10. PLAN T1–T4 覆盖

| PLAN | T1 | T2 | T3 | T4 |
|---|---|---|---|---|
| 01-01 | pass：键盘/命令/fixed tick | pass：60-tick intro、look-ahead、边缘 clamp | pass：runAll 城市→几何→输入→replay 链 | pass：100×1200、30/60/120 与 zero-frame replay |
| 01-02 | pass：固定骨架+随机掩体/drop | pass：10000 安全/路线验证 | pass：10000 重放/修复统计完成 | pass：20 次重开 103 项全过，WR-01/02 覆盖 |
| 01-03 | pass：统一 obstacles | pass：统一 Contact、geometry 56 | pass：fixed60 replay divergence=0 | **partial：完整 all 通过，但 G-12 官方 TapTap FPS 与 G-13 独立 frame FAIL 未闭合** |

## 11. Round 1–5 历史保留

### 历史总表

| 轮次 | 当时结论 | 关键事实与后续状态 |
|---|---|---|
| Round 1 | gaps_found | BA06 时代的 G-01–G-07：旧 provenance、drop no-op、缺五组 geometry、缺 100×1200 replay、缺当前 performance、缺 title boot、缺当前 10000 seeds；后续修复并复验。 |
| Round 2 | gaps_found | G-08 性能不稳定与 G-09 central-plaza 缺实体碰撞；两次原始性能 FAIL 保留下表；首轮作废的双 plaza collider/迁移出生方案未进入当前源码。 |
| Round 3 | human_needed | G-08/G-09 自动项关闭；H2 桌面人眼与 H3 真机仍待用户；源码 3E4584…/626745… 的完整几何、回放、重启与 10000 seeds 证据。 |
| Round 4 | gaps_found | G-10 触控自动复核通过；G-11 两次完整 seed watchdog FAIL：7256/10000、300839 ms 与 4907/10000、301353.2999999821 ms。H2 桌面已通过，H3 用户于 2026-12-31 10:30 在小米 13 HyperOS4 选择“全部通过”。 |
| Round 5 | passed | G-11 fresh 10000 seeds=131071 ms；跨 build consistency 0/200、legacy-vs-new 0/576；UI/输入/渲染/相机/MapData 与 archived 76f5 bit-exact；源码 CB8513…/555C7C…。 |

### G-11 两次 Round 4 原始失败（不得删除）

| 运行 | 完成数 | elapsedMs | 原始失败 |
|---|---:|---:|---|
| 并发复核期间，2026-12-31T02:35:54.384Z | 7256 | **300839** | watchdog、tested-count、requested-seeds、elapsed 四项失败 |
| 无并发重跑，2026-12-31T02:41:58.287Z | 4907 | **301353.2999999821** | 同上四项，exit 1 |

Round 4 的 100-seed 诊断：默认 Chrome 6587.6 ms；no-throttle flags 4745.9 ms；只作诊断，不替代完整门禁。Round 5 的 fresh 10000 与当前 Round 6 的 215168.09999999404 ms 是后续独立结果，不能回写或抹掉上述失败。

### G-08 性能历史（原始值）

| 轮次 | fpsMin | maxFrameMs | 结果 |
|---|---:|---:|---|
| Round 2 原始运行 1 | 2.4857697648949613 | 402.40000000596046 | FAIL，历史保留 |
| Round 2 原始运行 2 | 26.159542601507613 | 157.19999998807907 | FAIL，历史保留 |
| Round 3 既有 1 | 122.82497440397039 | 410.40000000596046 | PASS |
| Round 3 既有 2 | 144.30014429600723 | 345.5 | PASS |
| Round 3 既有 3 | 501.6722408276773 | 19.80000001192093 | PASS |
| Round 3 独立运行 | 345.0258769880739 | 29.600000023841858 | PASS |
| Round 4 当前独立运行 | 134.46884805379423 | 354.39999997615814 | PASS |
| Round 5 当前独立运行 | 355.6609365361013 | 34.900000005960464 | PASS |
| Round 6 首次独立运行 | 75.89172780224177 | **665.4000000059605** | **FAIL，G-13** |
| Round 6 无并发复测 1 | 115.45122185479232 | 394.80000001192093 | PASS |
| Round 6 无并发复测 2 | 397.08802135033164 | 28 | PASS |

### G-09 地标与广场

Round 2 的 central-plaza 缺实体碰撞问题已修复：恰四项 `hospital`、`station`、`gas-station`、`central-plaza`，每项同 id AABB、无 `areaOnly`；普通/重兵不可进入，sweep 与 raycast 命中；`PLAZA_DISTRICT` 仅视觉且可行走。首轮作废的 `7d4547261a6d…` 双实体/迁移出生方案仍只作历史。

### G-11 consistency 历史

Round 5 原 `g11-consistency.cjs` 及 archived 76f5 target 变体均得到 Layer A 0/200、Layer B 0/576；比较字段包括 layoutHash、obstacle、safeSpawn、spawn-zone，以及 validation 的 ok/categories/misses/safeSpawnFailures/probe/pathHashes/sharedInterior/openSectors/introFitRatio。该历史不替代本轮独立 10000 seeds，但支持布局未被 WR 改动。

## 12. 人工项与范围边界

| 项 | 当前结论 | 证据来源 |
|---|---|---|
| H2 桌面视觉/操作 | pass | 用户此前桌面 UAT 通过；本轮 WR 不改变既定桌面输入/布局行为。 |
| H3 小米 13 HyperOS4 真机 | pass | 用户 2026-12-31 10:30 选择“全部通过”；触控开始、摇杆、暂停/继续/重开、横屏、流畅度均接受；不是本代理模拟证据。 |

没有新增人工待办；`human_pending=0` 不等于自动门通过。后续正式战斗、波次、成长、Boss、结算和记录仍为 deferred，不在本阶段伪装为已验收。

## 13. Search-first 与证据边界

- 当前 `game.js` 检索 `TBD|FIXME|XXX|TODO|HACK|PLACEHOLDER|placeholder|not_implemented`：无匹配。
- 当前 HTML 检查无 `<script src>`、无 module script；三份 HTML 直接包含当前源码。
- 旧 `01-kernel-test-results.json`、旧 `01-export-test-results.json`、旧 `01-G89R-*` 报告仅作历史/线索；旧 build 引用不能证明当前 B6E839/69B47D 构建通过。
- 本报告明确保留 G-11 两次 Round 4 失败（300839/301353.2999999821 ms）、Round 6 首次 665.4 ms FAIL、G-08 两次 Round 2 原始失败、官方 TapTap 27/29/27 记录和 G-09 作废方案；没有用后续 PASS 删除失败历史。
- 当前状态词：`gaps_found` 指向 G-12/G-13；`pass` 仅用于已实测项或用户 UAT；`not_implemented/deferred` 仅用于后续正式战斗范围。
