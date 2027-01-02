# Phase 3 计划修订登记（独立审查后）

- 审查来源：`.planning/phases/03-boss/03-PLAN-INDEPENDENT-CHECK.md`（5 BLOCKER + 7 WARNING）
- 修订范围：**仅规划文件**（`.planning/phases/03-boss/03-0{1..5}-PLAN.md` 及本目录证据 JSON/本文件；`.planning/ROADMAP.md` Plans 清单、`.planning/STATE.md` 计划计数）
- 未触碰：`feicheng-shichao/game.js`、`dist/`、`export/`、ROADMAP 完成勾选、REQUIREMENTS 状态
- API 核对基线：`D:\Personal\game\.worktrees\phase2-combat\feicheng-shichao\game.js`（4783 行 / 289745 字节 / SHA-256 `4d9901c493ef64347af1b5ce86fef6367bf2ac264af5cc308e7fe27b6a839182`，只读）

## 一、BLOCKER 登记

| ID | 问题 | 根因 | 改法 | 新行号 | 复核方式 |
|---|---|---|---|---|---|
| B-1 | `__autoplay` 在非 playing 相位硬拒且 `PARITY_ACTIONS` 仅 5 项 → `pickUpgrade`/`restartRun` 在 levelup/victory/defeat 进不了队列，与 `autoplayCommandViolations===0` 互斥 | 计划只写「用 `__autoplay` 驱动机器人」，未改基线 `game.js:2693-2761`（title/playing 两分支）与 `game.js:2802` 的 5 项白名单 | **二选一取「扩展 autoplay 合法命令集与相位白名单」**（不设 test 旁路通道），三处改动点写明：① `InputRouter` canonical 集扩为 7 项 `['move','start','pause','resume','restart','pickUpgrade','restartRun']`，`queue` 校验 `pickUpgrade` 的 `a` ∈ 0..2 整数、越界入 `input.rejections`；② `__autoplay` 相位分支：title→start、levelup→queue `pickUpgrade{a}`（`a` 非整数/越界/choices 空 → violation）、victory\|defeat→queue `restartRun`、rest\|paused→空闲返回不违规、其余→violation；③ `PARITY_ACTIONS` 扩为 7 项同步 `runInputParity`。拒绝条件逐条列出；`autoplay-clean` 组断言 `finalViolations===0` + 两条反向用例各 +1 | 03-03-PLAN.md:172-190（白名单/拒绝条件）、03-03-PLAN.md:283-293（`autoplay-clean` 断言）、03-05-PLAN.md:117/125（fullrun 二次断言） | `node --check` 后跑 `--suite progress --group autoplay-clean`：`finalViolations===0`、`reverseCases` 两条各 +1；`--suite fullrun` 再断言 `autoplayViolations===0` |
| B-2 | `beginWave` 被调用但从未定义；`wave.remaining` 一字段两义 → 第 2 波起 rest↔playing 每 300 tick 抖动 | 03-01 的 `reset()` 与 03-02 的 `stepWaves` 都引用 `beginWave`，但无人给出定义与签名；单字段 `remaining` 同时被「清场判定」和「rest 倒计时」消费 | ① 在 03-01 Task 1 第四步之一**唯一定义** `beginWave(sim, index)`：定义位置 `setPhase` 之后、`FixedStepSimulation` 之前；签名 `function beginWave(sim, index)`；只写 `wave.{index,spawnRemaining,enemiesRemaining,spawnCursor,spawned,spawnRetries,spawnTimer,restTicksRemaining,beginTick}`，不写 `sim.phase`；只允许两处调用（`reset()` 末尾 `beginWave(this,1)`、03-02 `stepWaves` 倒计时归零 `beginWave(sim,index+1)`）。② 字段拆分：`enemiesRemaining`=本波尚未击杀数（含未刷出+已存活），`spawnRemaining`=尚未刷出数，`restTicksRemaining`=仅 rest 倒计时；`enterRest` 守卫 `restTicksRemaining>0 \|\| phase!=='playing'`。③ 新增「仅波次切换时进入 rest 一次」断言：清场 tick 起连跑 1200 tick，`phaseTransitionLog` 中 `to:'rest'` 恰 1 次；整段（含第 2 波再清场）恰 2 次 | 03-01-PLAN.md:120-134（字段初始化）、03-01-PLAN.md:164-182（`beginWave` 定义与调用约束）、03-02-PLAN.md:112-125（`stepWaves`/`enterRest`）、03-02-PLAN.md:147（仅一次 rest 断言）、03-02-PLAN.md:244（`rest-timer` 组） | `--suite waves` 查 `wave-spawn`；`--suite boss --group rest-timer` 查 `to:'rest'` 计数=2 且无抖动 |
| B-3 | victory 只在 boss 分支判定 → Boss 先死、杂兵后清时卡在 playing；`!sim.boss` 恒 false 使 rest 也不触发 | 判定点挂在 `boss` 死亡分支里且以 `!sim.boss` 做清场条件；Boss 不存在时条件恒 false，Boss 先死时后续杂兵死亡不再进判定 | 判定移到 **`killEnemy` 尾部单一出口**：`enemiesRemaining` 递减后统一判 `sim.wave.index===8 && spawnRemaining===0 && enemiesRemaining===0 && !bossAlive`（`bossAlive = sim.boss && sim.boss.alive===true`）→ `setPhase(sim,'victory')` 并写 `result`；第 8 波不 `enterRest`（`enterRest` 仅 `index<8` 调用），`!sim.boss` 不再做清场条件。新增「Boss 先死→杂兵后清」定向用例：Boss 死时 `phase==='playing'`/`bossDefeated===true`/`enemiesRemaining===1`，最后一个杂兵死同 tick 进入 `victory` | 03-02-PLAN.md:197-205（判定代码与语义）、03-02-PLAN.md:219（定向用例）、03-02-PLAN.md:245-248/260（`victory-gate` 三例与计数器） | `--suite boss --group victory-gate`：`bossFirstThenMobsVictories===1`，两例 `to:'victory'` 各 1 次 |
| B-4 | 03-01 直接赋 `sim.phase='defeat'` 会被 03-02 的 grep 门禁在开局即判红 | 03-01 计划内 `damageHero` 直接赋值、未列回改步骤，而 03-02 的 `fails_when` 禁止 `\.phase = ` 出现在 `applyCommand/stepWaves/stepBoss` 外 | **取「统一状态转换函数」方案**：03-01 Task 1 第四步提前落地 `PHASE_TRANSITIONS` + `setPhase(sim, next)`（置于 `FixedStepSimulation` 之前），`damageHero` 内 `if (before > 0 && sim.hero.hp === 0) setPhase(sim, 'defeat');`；`PHASE_TRANSITIONS.victory/defeat` 允许回到 `playing`（重开）；03-02 Task 1 第一步写明 `applyCommand` 四处赋值改 `setPhase`，grep 门禁仅放行 `reset()` 初始化与 `setPhase` 函数体，执行时逐行扫描并把行号写入 SUMMARY | 03-01-PLAN.md:137-162（`PHASE_TRANSITIONS`/`setPhase`）、03-01-PLAN.md:211（`damageHero` 经 `setPhase`）、03-02-PLAN.md:108-110（接线与 grep 门禁放行口径）、03-02-PLAN.md:142/145（门禁与验收） | `node -e` 逐行扫描 `.phase =` 仅命中 `reset()` 与 `setPhase` 函数体；`--suite regression` 通过 |
| B-5 | 用 `sweepCircle().cap` 判「撞墙即停」，但基线 `game.js:295-331` 实为滑墙，`cap` 只在迭代耗尽或初始重叠时为真 → 贴墙不停、贴墙出生 0 位移假结束；`charge-wall` 断言在滑墙下必绿（测试假绿） | 计划把几何 helper 的 `cap` 标志当作「停止」语义，而 `sweepAndSlide` 在 318-326 行做切向投影滑墙、`cap` 在 328 行只表示剩余位移未耗尽 | 定义「停」的可测语义：撞墙 tick 之后 `chargeActive===false`，后续每 tick `hypot(dx,dy)<=1e-9` 且沿墙切向分量 `\|tangent·(dx,dy)\|<=1e-9`（位移为零而非仅不穿墙）；实现上 charge 只取第一个接触点 `maxContacts=1` 并在切向投影之前结束、结束即写 `recover`。新增 `charge-no-slide-ratio` 对照：同输入用 `sweepAndSlide` 默认 `maxContacts=3` 跑只读几何，断言对照组切向位移 `>0` 而实现 `==0`，把「停」与「滑」区分开 | 03-02-PLAN.md:188-192（`maxContacts=1` 与结束条件/停语义）、03-02-PLAN.md:235-240（`charge-wall` 4 条断言 + 对照组）、03-02-PLAN.md:257-258（验收计数器） | `--suite boss`：`charge-wall.afterStopMaxDisplacement<=1e-9` 且 `charge-no-slide-ratio.controlTangent>0` |

## 二、WARNING 登记

| ID | 问题 | 根因 | 改法 | 新行号 | 复核方式 |
|---|---|---|---|---|---|
| W-1 | 15 个 task 全无 `read_first`；5 份 PLAN 无 `## Artifacts this phase produces` | 初版 PLAN 生成时漏掉 GSD 必填段 | 15 个 task 逐个补 `<read_first>`（每份 3 个 task 各带 1 个，全部为真实文件:行号，指向 phase2-combat 真实基线 `game.js` 或本阶段 PLAN/Phase 2 driver）；5 份 PLAN 末尾各补 `## Artifacts this phase produces` 表（新增/修改文件、函数、字段、CLI） | 03-01:95/241/276、335-350；03-02:102/156/227、300-310；03-03:110/218/268、334-345；03-04:102/172/221、283-295；03-05:88/134/166、222-235 | `03-plan-required-sections.json` 逐份扫描：`read_first_tasks===task_count===3`、`artifacts_heading===true` |
| W-2 | `choices` 未进 `gameState()` | 升级三选一已实现但只存在 `sim.progress.choices`，测试与 `__autoplay` 读不到 | 写明暴露字段与形状：`choices: sim.progress.choices.map(c => ({id, name, level, max}))`，长度 0–3（levelup 恒 3 或池枯竭 0，非 levelup 恒 `[]`）；同处追加 `pendingLevelUps/level/xp/xpToNext/levels/choicesSeq`；只追加不改名（D-32）；新增 `choices-exposed` 断言组 | 03-03-PLAN.md:191-195（字段形状）、03-03-PLAN.md:284（`choices-exposed` 断言） | `--suite progress --group choices-exposed` 查数组形状与 levelup 长度 3 |
| W-3 | `hitIds/pierceRemaining/bounceRemaining` 未初始化（基线 `game.js:1397` 池字面量与 `game.js:1877` 发射 `Object.assign` 均无这三项） | 计划直接用 `p.hitIds.has` 但没写初始化点与默认值 | 写明两处初始化点与默认值：`reset()` 的 `projectilePool` 每个对象字面量补 `pierceRemaining:0, bounceRemaining:0, hitIds:new Set()`（每颗独立 Set，禁止共享）；`advanceCombat` 发射 `Object.assign(p,{...})` 补 `pierceRemaining: stats.pierce, bounceRemaining: stats.bounce, hitIds:new Set()`；池槽复用时先 `p.hitIds.clear()`；`combatHash` 先 `Array.from(p.hitIds||[]).sort()` | 03-03-PLAN.md:227-230（初始化点与断言）、03-03-PLAN.md:342（Artifacts 表字段行） | `--suite progress`：首发射后活跃弹体 `hitIds instanceof Set && pierceRemaining===stats.pierce`；复用槽后 `hitIds.size` 只含本发 |
| W-4 | 混合 shell 的 verify 命令不可执行（`node` 不在 PATH） | 初版 `<automated>` 写 `node ...`，而本机 `node` 未入 PATH；Phase 2 既有可执行形态是 `ELECTRON_RUN_AS_NODE=1` 调 Harness exe | 15 条 `<automated>` 全部统一为可执行形式：`$env:ELECTRON_RUN_AS_NODE='1'; & 'D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe' <--check game.js 或 03-browser-check.cjs 实参>; if (-not $?) { throw '<label>' }`；正文里残留的 `node --check` 表述一并改为 `` `--check` `` 并指回 `<automated>` 前缀 | 03-01:226/262/292；03-02:141/212/253；03-03:202/253/287；03-04:158/206/237；03-05:120/152/178 | 5 份 PLAN 全文 grep 无裸 `node --check`/`node D:` 残留；`<automated>` 统一前缀计数 15/15 |
| W-5 | `--seed/--build/--group --raw` 与 driver 契约不符，且 `>>` 追加会写坏 JSON | 03-05 引用了不存在的 `--raw` 并暗示 shell 追加；真实 driver（`phase2-browser-check.cjs:5-14`）只认 `--suite/--group/--project/--report` 且 `fs.writeFileSync` 整体写单文件 | 改为与真实 driver 一致的参数：`--suite fullrun --group <fullrun\|tuning\|restartCycle\|all> --seed <n> --build <list> --project <dir> --report <file>`；driver 读旧 JSON 按键合并后 `fs.writeFileSync` 原子整体写回（单根对象 `{fullrun,tuning[],restartCycle}`），**不使用 `--raw`/`>`/`>>`**；T-03-26 补「禁止追加字节」缓解 | 03-05-PLAN.md:99-100（driver 契约）、03-05-PLAN.md:120/152/178（三条可执行命令）、03-05-PLAN.md:208（T-03-26）、03-01-PLAN.md:251（driver 契约定义） | `JSON.parse` 一次性读 `.planning/phases/03-boss/03-fullrun-test-results.json` 成功；全文无 `--raw` 实参、无 `>>` 重定向（仅出现在「禁止」语句） |
| W-6 | D-24「+10 / 上限 15%」被落成 +12 且无上限 | 初版把基准值写成误数且漏了 15% 上限夹取 | 按 D-24 原值改：`const WAVE_CLEAR_HEAL = 10; const WAVE_CLEAR_HEAL_CAP_RATIO = 0.15; base = Math.min(10, Math.round(maxHp*0.15)); hp = Math.min(maxHp, hp+base)`；双上限断言：`maxHp=100→回血 10`、`maxHp=200→上限 30/实际 10`（`10<=Math.round(maxHp*0.15)` 恒真）、满血 `healed===0`、第 8 波 `healed===0` | 03-04-PLAN.md:183-197（实现与口径）、03-04-PLAN.md:229-243（`wave-clear-heal` 断言组）、03-04-PLAN.md:287（Artifacts 常量） | `--suite survival --group wave-clear-heal`：`maxHp100Heal===10 && maxHp200Heal===10` 且 `<= 15%` 上限断言成立 |
| W-7 | 重试延迟 96 tick 未计入时长预算 | 预算只按 `victoryTick` 差值算，未定义 `retryTicksTotal` 口径，导致重试延迟被漏算 | 写明预算口径：`totalSeconds = (victoryTick - wave1.beginTick)/FIXED_HZ`，**包含**每波 `spawnRetries` 的 12 tick 重试延迟，同时单列 `retryTicksTotal`、`spawnRetryCountTotal`、`adjustedCombatSeconds = totalSeconds - retryTicksTotal/60`；总时长上限断言：硬窗口 `totalSeconds ∈ [480,720]`（目标 480–600）；超 720 且 `adjusted <= 720` 时只允许唯一许用杠杆 `spawnTimer 12→6`、`spawnRetries 8→4` 后重跑 | 03-05-PLAN.md:33（预算口径定义）、03-05-PLAN.md:125-126（`retryTicksTotal` 记录断言）、03-05-PLAN.md:142-146（W-7 重试预算与三线记录）、03-05-PLAN.md:156（窗口断言） | `--suite fullrun --group tuning`：两条构筑线 `totalSeconds∈[480,720]` 且 `retryTicksTotal`/`adjustedCombatSeconds` 已记录 |

## 三、自检证据（均为本机实跑）

| 证据 | 路径 | 结果 |
|---|---|---|
| plan-structure（5 份） | `.planning/phases/03-boss/03-revise-plan-structure.json` | 5/5 `valid=true`，errors=0，warnings=0，task_count=3 |
| 决策显式点名扫描 | `.planning/phases/03-boss/03-decision-explicit-scan.json` | `<action>` 正文内 D-01..D-33 覆盖 **33/33**，区间引用 0，`passed=true` |
| 必填段覆盖 | `.planning/phases/03-boss/03-plan-required-sections.json` | 5/5 份 `fails_when=3`、`success_criteria`、`threat_model`、`## Artifacts this phase produces` 均 true；15/15 task 有 `read_first` |

### 执行命令（可复现）

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
& 'D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe' `
  'C:\Users\Administrator\.codex\gsd-core\bin\gsd-tools.cjs' verify plan-structure `
  '.planning/phases/03-boss/03-01-PLAN.md'   # 其余四份同理
```

## 四、联邦核对（真实基线符号）

在 `D:\Personal\game\.worktrees\phase2-combat\feicheng-shichao\game.js` 逐符号核对（全部存在）：

| 符号 | 基线行号 | 用途 |
|---|---|---|
| `sweepAndSlide` / `sweepCircle` | 295-331 | B-5 滑墙语义与 `cap` 标志 |
| `InputRouter.canonical/queue` | 1511-1517 | B-1 命令队列扩展点 |
| `applyCommand` | 1405-1427 | B-4 四处 `.phase =` 改 `setPhase` |
| `step()` | 1431-1457 | 03-02 分支改造 |
| `reset()` | 1380-1404 | W-3 池初始化点（`game.js:1397` 池字面量） |
| `advanceCombat` 发射 `Object.assign` | 1877 | W-3 发射初始化点 |
| `combatHash` | 1332 | 扩展 hash 字段 |
| `__autoplay` | 2693-2761 | B-1 相位分支改造 |
| `PARITY_ACTIONS` | 2802 | B-1 扩为 7 项 |
| `gameState` | 2647 | W-2 暴露 `choices` |
| `makeCombatActors` | 1779 | 03-01 Task 3 回归 |
| `resetForNewRun` | 2077 | 03-05 Task 3 重开清理 |
| `runController` / `newRun` / `layoutHash` | 1708 / 1717 / 1210 | 03-05 重开验证 |

## 五、仍未解决项

**无 blocker。** 5 BLOCKER + 7 WARNING 全部在规划层关闭，均有对应新行号与断言/复核方式；实跑验证属于执行阶段（Phase 3 执行者按 PLAN 的 `<automated>` 执行），本次修订未跑实现/构建/playtest/导出，不伪报。
