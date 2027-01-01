---
phase: 03-boss
status: blocked
blockers: 5
warnings: 7
plans_reviewed: 5
requirements_covered: 18
decisions_covered: 33
source_base: "feat/phase2-combat tip 51f3cd7; feicheng-shichao/game.js sha256 4d9901c493ef64347af1b5ce86fef6367bf2ac264af5cc308e7fe27b6a839182, 289745 B / 4783 lines (read-only)"
reviewer: "independent read-only plan check; no implementation, no browser, no commit"
---

# Phase 3 独立计划复核（只读，非实现者）

**结论：blocked。** 结构骨架与需求/决策覆盖可过（5 份 PLAN frontmatter 齐、18/18 REQ、D-01..33 显式点名），但存在 **5 个可复现 BLOCKER**（其中 3 个会让 GSD 绿灯照出与 CONTEXT 相反的行为）与 7 个 WARNING。`03-CHECKER-RAW.json` 已正确标注 `Unknown verify subcommand`，本轮不作为任何通过依据。全部判断来自直接读 5 份 `03-0x-PLAN.md` 与 phase2-combat 真实基线源码。

**基线实测（本轮复核）**
- `D:\Personal\game\.worktrees\phase2-combat\feicheng-shichao\game.js` 存在：4783 行 / 289745 B / SHA-256 `4d9901c493ef64347af1b5ce86fef6367bf2ac264af5cc308e7fe27b6a839182` — 与 03-01 objective、03-RESEARCH §0 所称**完全一致**。
- phase3-waves 的 `feicheng-shichao/game.js` 仍是 3726 行 / 200450 B / `b6e8394785701aff40d2b5709bff887ec305d30a87de3f994b786ad21fcdb729` — 即「旧同步版」，03-01 Task 1 第一步的对齐要求是**真实必要**，不是赘述。
- `03-browser-check.cjs` 不存在（由 03-01 Task 2 新建，合理）；`phase2-browser-check.cjs` 存在于 `.planning/phases/02-combat-slice/`，03-01 声称「沿用其 Chrome/CDP 启动与 JSON 形状」有真实来源。
- gsd-tools 实测：`verify plan-structure` / `verify references` 在该 CLI 里需项目内文件参数，直接给 `03` 返回 `{"error":"File not found","path":"03"}`；`verify phase-completeness 03` 返回 `complete:false`（5 份 PLAN 无 SUMMARY，属预期，不是缺陷）。**故本轮结构判定由人工逐份读文件完成，不引用 CLI 绿灯。**

## 逐项结果表

| # | 检查项 | 结果 | 依据 |
|---|--------|------|------|
| 1 | 5 份 PLAN frontmatter / waves / depends_on / objective / tasks 完整性；每 task 含 read_first/action/acceptance_criteria/verify；automated 后紧跟 fails_when；每 PLAN 有 verification/success_criteria/must_haves/threat_model 与 `## Artifacts this phase produces` | **FAIL（Medium → W-1）** | 已核：wave 依次 1..5，depends_on 递进（03-01 `[]` → 03-05 `[01,02,03,04]`），objective/`<verification>`/`<success_criteria>`/must_haves/`<threat_model>` 五份齐备；15 个 task 全部含 `files/action/verify/automated/fails_when/acceptance_criteria/done`，15 条 `<automated>` 后均紧跟 `<fails_when>`（3+3+3+3+3）。**缺**：①15 个 task **无一含 `read_first`**（`03-PLAN-INVENTORY.json` 自报 `read_first_regions: 0`）；②5 份 **均无字面 `## Artifacts this phase produces` 标题**，只有 frontmatter `must_haves.artifacts`（按 heading 解析的验收器会判缺） |
| 2 | Phase3 范围 18 项 REQ 各恰好一次；D-01..33 由 action 显式 ID 覆盖非区间；年/数字/口径与 03-CONTEXT 一致；不误用旧 Phase2 / 旧僵尸项目 | **PASS（含 W-6 口径偏差）** | 逐份读得并集 18、无重复无遗漏：ENEMY-01→03-01；ENEMY-02/03/04/05+WAVE-02→03-02；PROG-01..06→03-03；SURV-01..04+WAVE-03→03-04；WAVE-01→03-05。D-01..D-33 均在 must_haves.truths / prohibitions / action 中以 `D-xx` 明文点名（非 `D-01..33` 区间写法），33/33。数字口径：Boss 仅第 8 波、5.0 s=300 ticks@`FIXED_HZ`=60、`xpToNext=24+20×(lvl-1)`、池上限 5/5/5/4/4/4/3/3=33、波 8 总 HP 24×100+10×60+4×120+12000=15,480 与 03-RESEARCH §3.2/§3.3 逐项一致；全文无旧僵尸项目引用。**偏差**：D-24 写「如 +10 / 上限 15%」，03-04 (`03-04-PLAN.md:156-166`) 与 RESEARCH §7 落成 **+12 固定且无 15% 上限** → W-6 |
| 3 | 可执行性：script/function/fixture/field/现有 API 是否真实存在；verify 命令路径与真实 shell；是否误把未执行写成通过 | **FAIL（B-1 / B-4 / W-3 / W-4）** | 真实存在（相位 2 基线行号已核）：`hasLineOfSight(ax,ay,bx,by,obstacles)`@285、`castSegment(x,y,dx,dy,obstacles)`@284、`sweepCircle→sweepAndSlide`@295/331、`MapValidator.clearanceGrid`、`combatHash`@1332、`FixedStepSimulation`@1371、`reset()`@1380、`applyCommand`@1405、`step`@1431、`resetForNewRun(map,phase)`@2077、`drawCharacter`@2129、`renderWorld`@2350、`renderHud`@2478、`gameState`@2647、`__autoplay`@2693、`__renderSlots`@2762、`runController.newRun`@1716、`touchUI.layout/hitTest`@1603/1625、`__phase2Test`@4521、`PARITY_ACTIONS`@2802。**不存在/未覆盖**：`killEnemy`、`damageHero`、`setPhase`、`timeScale`、`pickupHeal`、`healOnWaveClear`、`MAX_EXTRA_PROJECTILES`（基线 0 命中，须新建，计划已声明新建，不计缺陷）；但 `__autoplay` 在非 playing 相位**硬拒**（@2699 `if (phase !== 'playing') return violation('illegal-phase:' + phase)`）、canonical action 白名单**只有五项**（`move/start/pause/resume/restart` @2802）→ B-1。verify 命令为 `cd ... && node ...` 混 `(Get-FileHash ...)` 与 `>`/`>>`，bash 与 pwsh 都不能原样执行 → W-4。未发现把未执行写成通过（`03-VERIFY-PATHS.json` 只标 ok=可解析，不是已通过；`03-CHECKER-RAW.json` 明确 NOT A CHECKER PASS） |
| 4 | 波次/敌人升级/Boss/胜负重开闭环按 ROADMAP 8 波 8–10 分钟；8 秒内天然延迟；敌人 ELS 无无依据定值；Boss 三能力可证不靠假状态；胜负判定/DOUBLE restart/drop reset | **FAIL（B-2 / B-3 / B-5，W-7）** | 已具备：三层门禁式证据组（`warn-window`/`charge-wall`/`slam-los`/`summon-cap`/`summon-wavecount`/`rest-timer`/`victory-gate`；`pickup-heal`/`wave-clear-heal`/`defeat-panel`/`victory-once`/`restart-new-map`/`restart-clean`/`restart-repeatable`；`fullrun`+`restartCycle`），三能力 charge→slam→summon 循环且预警窗口与生效分离，slam 走真实 `hasLineOfSight`。**缺陷**：①`beginWave` 全阶段未定义、`wave.remaining` 一字段两义 → B-2；②victory 只在 boss 分支判 → B-3；③`charge` 以 `sweepCircle(...).cap` 判「撞墙即停」，而基线 `sweepAndSlide`(@295-331) 是**滑墙**语义、`cap` 只在「maxContacts 次迭代后仍有残余位移」或「初始重叠」时为真 → B-5（`charge-wall` 会假绿）。ELS：`ENEMY_TYPES` 各值均能在 03-RESEARCH §4 找到依据，未发现无依据定值；8 秒天然延迟：出生距离 ≥520 px、walker 72 px/s ≈ 7.2 s 抵达，落在 8 s 内，方向正确（重试延迟预算遗漏 → W-7）。8–10 分钟：RESEARCH §3.2 投影 51,200 HP / ~105 DPS ≈ 488 s + 35 s 休整 ≈ 523 s，且 03-05 明确「投影不是实测、须固定 seed 真跑」——口径诚实 |
| 5 | 官方 15s 试玩不能代替八波 fullrun / 长流程；D-20/treasures 等全球门由 Phase 5 不越界；既有 G13 未闭不得宣称 Phase3 清掉它；安全 L1/高阻断诚实 | **PASS** | 03-05 的 success_criteria 与 prohibitions 明文「禁止用固定时长加速/跳过波次/直接写结局凑 8–10 分钟；禁止把 15 秒 smoke 或单波结果当作完整八波证据」，且独立 `--suite fullrun --seed 0x51c1a2026` 两构筑线 + `restartCycle`。全 5 份 PLAN 无 treasures/全球门/Phase 4/5 交付物越界；无任何「G-13 已关闭」「L1 已解除」类宣称；`03-CONTEXT.md` Deferred 与 PLAN 边界一致 |
| 6 | 是否存在 GSD 覆盖通过而低质/危险步骤（墙内外混淆、无视真实 LOS 的测试凑数） | **FAIL（B-5 为核心）** | slam 一侧是干净的（真实 LOS、有掩体/无掩体两例、数值锚定 `BOSS_ABILITIES.slam.damage=34`）。但 `charge-wall` 断言「Boss 最终位置不进入墙体 AABB + heroHpDelta===0」在**滑墙**实现下**必然通过**，却无法区分「撞墙即停」与「贴墙滑行」——正是「覆盖通过但步骤危险」的典型；且 `sweepAndSlide` 初始重叠分支返回 `cap:true, overlap:true`，会让贴墙出生点的 Boss 在第一个 tick 就「判定撞墙」结束冲撞，两向都错。其余组（`summon-cap` 逐点 `circleFree`+可达+≥320、`pierce-no-repeat`/`bounce-no-repeat` 用 hitIds 去重、`restart-clean` 逐项断言残留）质量达标，未发现墙内外混淆的其它凑数 |

## BLOCKER 清单（含 文件:行 / 复现 / 最小修法）

### B-1 · Critical — 机器人入口在 levelup/victory/defeat 被 `__autoplay` 硬拒，`pickUpgrade`/`restartRun` 不在 canonical action 白名单
- **文件:行**：`03-03-PLAN.md:148-155`（新增 `pickUpgrade`/`restartRun` 命令分支）、`03-03-PLAN.md:155`（键盘 Digit1/2/3 与 Pointer 均走同一命令路径）、`03-04-PLAN.md:122-134`（`restartRun` 分支 + Enter 映射）、`03-05-PLAN.md:88-92`（机器人「只经 `__autoplay`/`__phase3Test` 的 queue 输入」并断言 `autoplayCommandViolations === 0`）；基线 `game.js:2693-2701`、`game.js:2802` `const PARITY_ACTIONS = ['move', 'start', 'pause', 'resume', 'restart'];`。
- **问题**：升级态与结算态恰恰是三个新命令唯一合法的相位，而 `__autoplay` 的分支顺序是 `phase==='title'` → `if (phase !== 'playing') return violation('illegal-phase:'+phase)`。于是在 `levelup`/`victory`/`defeat` 下，机器人每次调用都记一次违规并返回快照，命令根本进不了队列；同时 canonical action 集不含 `pickUpgrade`/`restartRun`，`InputRouter.queue` 与 `runInputParity` 也不认这两个 action。03-05 Task 2 同时要求「两条构筑线跑完 8 波」与「`autoplayCommandViolations === 0`」——二者在现有入口下互斥，只能靠再开一条 `__phase3Test` 旁路，而那与 D-32（`__autoplay` 只读 + 仅 queue 输入）、T-03-19 的意图相悖。
- **复现**：`window.__autoplay({phase:'levelup', tick:1234})` → 返回 `gameState()` 且 `autoplayCommandViolations` 由 0 变 1，`input.queue` 从未收到 `pickUpgrade`；把 `{action:'pickUpgrade'}` 直接塞进 `runInputParity` 会命中 `actions.has(command.action)===false` 抛 `invalid canonical command`。
- **最小修法**：在 03-03 Task 1 增加「扩展 `InputRouter` canonical action 集与 `__autoplay`：`levelup` 下允许 queue `pickUpgrade{a:0|1|2}`（仅当 `0≤a<choices.length`），`victory|defeat` 下允许 queue `restartRun`；`PARITY_ACTIONS` 增补这两项、`applyCommand` 对越界 index 记 `rejections` 而不改权威状态」，并把 03-05 的 `autoplayCommandViolations===0` 前移为 03-03 的验收项。

### B-2 · Critical — `beginWave` 全阶段未定义，`wave.remaining` 一字段两义，第 2 波起会自我重入 rest
- **文件:行**：`03-01-PLAN.md:113`（`wave = { index, remaining, spawnCursor, spawnTimer, spawned, restTicksRemaining }`）、`03-01-PLAN.md:122-125`（`remaining` 作「未刷完」用于刷怪门）、`03-02-PLAN.md:127-131`（rest 归零时 `sim.wave.index += 1`、`beginWave(sim, index)`、`setPhase(sim,'playing')`；第 2 条 `if (sim.wave.remaining === 0 && !sim.boss && phase==='playing')` → `restTicksRemaining = 300`；第 3 条「在 `beginWave` 内 `spawnBoss`」）。
- **问题**：①`beginWave(sim, index)` 在 5 份 PLAN 里**只被调用、从未被定义**（全目录仅 `03-02-PLAN.md:128`、`03-02-PLAN.md:130` 两处命中，且都是调用；无 `WAVE_TABLE[index]` 读取、无 `remaining/spawned/spawnCursor/spawnTimer` 的重置步骤），执行者必须自行发明语义。②同一 `remaining` 在 03-01 表示「本波还有多少没刷」、在 03-02 的 rest 判定里表示「本波还有多少没清」。若按 03-01 的语义实现，第 1 波刷完瞬间 `remaining` 即为 0（场上仍有 8 只活敌），03-02 的 rest 条件立刻命中 → 进 rest 时敌人还在（违反 D-13「场上无敌人」）。若按 03-02 的语义实现，03-01 的刷怪门 `remaining 未刷完` 又永远不成立。③更重的后果：rest 归零后若 `beginWave` 未把 `remaining` 置回正数，`phase` 刚回 `playing` 的第一 tick 就再次命中 `remaining===0` → 再进 rest，形成 `playing↔rest` 每 300 tick 的永久抖动，第 2 波永不开始。
- **复现**：按 03-01/03-02 action 字面实现 → 清完第 1 波（`remaining` 归 0）→ rest 300 → `wave.index=2` 但 `beginWave` 未定义/未重置 `remaining` → 下一 tick 命中第 2 条 → `restTicksRemaining=300`；`rest-timer` 组若只观察第 1 波会绿，`fullrun` 组必红在 `wave.index` 恒为 1 或 2。
- **最小修法**：在 03-02 Task 1 显式定义 `beginWave(sim, index)`：`sim.wave.index=index; sim.wave.remaining = WAVE_TABLE[index] 的总数; sim.wave.spawnRemaining = 同值; sim.wave.spawned=0; sim.wave.spawnCursor=0; sim.wave.spawnTimer=WAVE_TABLE[index].spawnIntervalTicks;` 并规定「rest→playing 迁移后的第一 tick 必先 `beginWave`，且 `spawnRemaining>0` 保证不会同 tick 重入 rest」；同时把 rest 条件改为 `spawnRemaining===0 && aliveCount===0 && !boss`（与 B-3 合并修）。

### B-3 · Critical — victory 只在 boss 分支判定：Boss 先死、杂兵后清时永远不结算
- **文件:行**：`03-02-PLAN.md:182`（「Boss 死亡：`killEnemy` 内检测 `enemy.kind === 'boss'` → `sim.boss.alive = false`；`wave.remaining -= 1`；`if (sim.wave.remaining === 0) setPhase(sim,'victory')`」）、`03-02-PLAN.md:209-211`（`summon-wavecount`：召唤物使 `remaining` 增加、清光后 `remaining===0`）、`03-02-PLAN.md:211`（`victory-gate` 只断言「击杀 Boss 且 `remaining===0`」）。
- **问题**：胜利判定被写在 boss 分支内部。实战顺序几乎必然是「先清普通敌、再打 Boss」以外的另一条：Boss 第 8 波开场即生成，玩家完全可能先杀 Boss（12,000 HP 用满级 damage 50 + 多重弹 5 发 + 穿透，短于清 28 只杂兵），此时 `remaining>0` → 不进 victory；之后杂兵由普通 `killEnemy` 递减 `remaining` 至 0，而普通分支不判 victory（计划未写）→ 永远停在 `playing`、Boss 已死、`rest` 条件又因 `!sim.boss` 为假（`sim.boss` 对象仍在但 `alive=false`，`!sim.boss` 是 `false`）而不进 rest → **硬卡死**。其次 `killEnemy` 只写 `sim.boss.alive=false`，Boss 自身 `enemy.alive` 是否置假未写，`gameState().boss.alive` 与 `enemies[]` 里 boss 的 `alive` 可能不一致（`victory-once` 与渲染分支都读它）。
- **复现**：构造 `#test` 场景：第 8 波开场 → 只杀 Boss（`killEnemy` 一次）→ 再逐个杀完 28+14 杂兵 → 观察 `phase` 恒为 `playing`、`wave.remaining===0`、`boss.alive===false`、无 victory、无 rest。
- **最小修法**：把胜负判定从 boss 分支上移到 `killEnemy` 尾部单一出口：`sim.wave.remaining -= 1; if (sim.boss && !sim.boss.alive) sim.boss = null; if (sim.wave.spawnRemaining===0 && sim.wave.remaining===0) { if (sim.wave.index===8) enterVictory(sim); else enterRest(sim); }`；`killEnemy` 内对 boss 同时置 `enemy.alive=false` 与 `sim.boss=null`（或统一留字段并令 rest/victory 判定读 `!sim.boss || !sim.boss.alive`）；`victory-gate` 组增「Boss 先死、杂兵后清」与「杂兵先清、Boss 后死」两条用例。

### B-4 · Critical — 03-01 先落 `sim.phase='defeat'` 直接赋值，与 03-02 自己的 `setPhase` 唯一出口门禁在同一条执行链上互相打脸
- **文件:行**：`03-01-PLAN.md:127`（「若 `hero.hp === 0` 且当前 phase 为 `playing` 则 `setPhase(sim,'defeat')`（`setPhase` 在 03-04 落地；此处先写 `sim.phase = 'defeat'` 并留 `// setPhase in 03-04` 注释——**不得**留 TODO 占位，`setPhase` 由 03-04 任务做唯一替换点校验）」）、`03-02-PLAN.md:114-123`（`setPhase` + `PHASE_TRANSITIONS`）、`03-02-PLAN.md:125`（「把 `applyCommand` 里所有直接 `this.phase = ...` 赋值改成 `setPhase(this, ...)`（`start/pause/resume/restart` 四处）」）、`03-02-PLAN.md:146`（`<fails_when>`：仍在 `applyCommand` 之外存在 `\.phase =` 直接赋值即失败）、`03-02-PLAN.md:149`（acceptance：`grep -n "\.phase = "` 在 `applyCommand`/`setPhase` 之外无命中，仅 `reset()` 初始化除外）。
- **问题**：①时间线自相矛盾：`setPhase` 由 03-02 定义，而 03-01（wave 1）先写完 `damageHero` 并直接赋 `sim.phase='defeat'`；03-01 的验收里没有这条 grep，于是它以违规形态合入；到 03-02（wave 2）第一件事就是被自己的 `fails_when`/acceptance 判红，必须先回头改 03-01 的产物——计划没有把这个回改列为 03-02 的步骤。②`damageHero` 的 `sim.phase !== 'playing'` 早退（03-04:105）与 03-01 的版本（无该早退）在 rest 期行为不同：rest 期间 spitter 弹丸不会被 `stepProjectiles` 推进（`step()` 的 rest 分支不调 `advanceCombat`），所以此刻安全，但 `damageHero` 若被 Boss slam 的残留或其他路径调用就会在没有守卫的版本里穿进 defeat。
- **复现**：按 03-01 字面实现 → `grep -n "\.phase = " feicheng-shichao/game.js` 命中 `damageHero` 内的 `sim.phase = 'defeat'`；进入 03-02 Task 1 验收 → 该 grep 在 `applyCommand`/`setPhase`/`reset` 之外有 1 命中 → 直接红。
- **最小修法**：03-01 改为「新增 `enterDefeat(sim)` 占位：`sim.pendingDefeat = true; sim.announcements.push({kind:'defeat-pending'})`」并规定 03-02 定义 `setPhase` 后由 03-04 把 `enterDefeat` 实现改成 `if (sim.phase==='playing') setPhase(sim,'defeat')`；或把「`setPhase` + 全部相位迁移」整体前移到 03-01（把 03-02 Task 1 第一步上移），使 grep 门禁在任何时点都成立。

### B-5 · Critical — Boss 冲撞用 `sweepCircle().cap` 判「撞墙即停」，但基线该函数是**滑墙**且 `cap` 语义完全不同；`charge-wall` 用例必然假绿
- **文件:行**：`03-02-PLAN.md:176-178`（「`charge`：每 tick `sweepCircle(boss.x, boss.y, 52, dirX*speed*FIXED_DT, dirY*speed*FIXED_DT, obstacles)`；`result.cap === true` 或 `chargeTravelled >= maxDistance` → 结束；……**撞墙即停，不穿墙**」）、`03-02-PLAN.md:206`（`charge-wall` 组：Boss 与英雄置墙两侧，冲撞后「Boss 最终位置不得进入墙体 AABB，且 `heroHpDelta === 0`」）、`03-02-PLAN.md:56`（prohibition：禁止以瞬移替代 `sweepCircle` 逐 tick 推进）。
- **基线事实**：`game.js:295-330` `sweepAndSlide(x,y,radius,dx,dy,obstacles,maxContacts=3)`：遇障碍时并非停住，而是把剩余位移**沿法线切向投影后继续滑行**（@318-323 `const into = remainingX*nx + remainingY*ny; if (into < 0) { remainingX -= into*nx; remainingY -= into*ny; }`），循环最多 `maxContacts` 次；只有「迭代耗尽后仍有残余位移」才 `cap = true`（@330 `if (Math.hypot(remainingX, remainingY) > GEOMETRY_EPSILON) cap = true;`），且「初始即重叠」时直接返回 `{x, y, cap: true, overlap: true, cancelledX: dx, cancelledY: dy}`（@297）。`sweepCircle` 只是它的别名（@331）。
- **问题**：①**贴墙不会停**：Boss 每次只推进 `speed*FIXED_DT`（620/60 ≈ 10.3 px）的短位移，一次 `sweepAndSlide` 内几乎不会耗尽 3 次接触迭代，`cap` 基本恒为 `false` → Boss 会沿墙滑行直到 `maxDistance=900` 才结束，与 D-08「撞墙即停」直接相反（虽不穿墙，但会绕墙贴边冲锋）。②**贴墙出生假结束**：若 Boss 生成点与某障碍重叠，`cap:true` 立刻结束冲撞（0 位移），表现为「卡住不动」。③**测试假绿**：`charge-wall` 只断言「最终位置不在墙 AABB 内 + heroHp 不变」，滑墙实现 100% 满足（`sweepAndSlide` 绝不产生穿墙），所以该组永远绿，无法区分「停」与「滑」——这就是「GSD 覆盖通过但步骤危险」。④同一误用还波及 CONTEXT D-08 的另一半「预警后不可转向」：`dir` 在 `warn` 开始时锁定是对的，但滑墙会让实际轨迹偏离锁定的预警条，表现与判定不同源。
- **复现**：`#test` 下把 Boss 放在长墙一侧、朝墙冲：预期「撞墙 1 tick 内结束」，实际持续到 `chargeTravelled>=900`；`gameState()` 里 `boss.x/y` 沿墙面单向滑动、`ai.phase` 一直 `active`；另一例把 Boss 初始 `circleFree` 置假（重叠墙），冲撞在 0 位移即结束。
- **最小修法**：把冲撞改为「停」语义：`const cast = GeometryService.sweepCircle(boss.x,boss.y,52,dx,dy,obstacles,1)`，结束条件改为 `cast.contacts.length > 0 || cast.overlap === true || chargeTravelled >= maxDistance`（`contacts` 非空即撞墙，`overlap` 即出生异常需先 `circleFree` 校正），并用 `cast.x/cast.y` 作为落点（`maxContacts=1` 已使其不做切向滑行）；`spawnBoss` 前置断言 `circleFree(x,y,52)`；`charge-wall` 增加两条硬断言：「撞墙后连续 2 tick 位移为 0」与「`ai.phase==='recover'` 在接触 tick 的下一 tick 内出现」，并加一条「长墙滑行距离 == 0」用例。

## WARNING 清单

### W-1 · Medium — 15 个 task 全缺 `read_first`；5 份 PLAN 缺字面 `## Artifacts this phase produces`
- **文件:行**：`03-01-PLAN.md:91-147`、`03-02-PLAN.md:99-154`、`03-03-PLAN.md:102-169`、`03-04-PLAN.md:98-147`、`03-05-PLAN.md:84-103`（各 `<task>` 内均无 `<read_first>`）；5 份文件末尾（`<output>` 之前）均无该 heading，信息只在 `must_haves.artifacts`。
- **问题**：执行者没有指定必读行号锚点，只能靠 `<context>` 的 `@` 引用与 objective 里的行号提示（03-01:86 有 5 个行号，03-03/03-05 无）；按 heading 解析的 artifacts 验收会判缺。
- **修法**：每个 task 加 `<read_first>` 列具体 `file:line`（如 03-01 Task 1：`feicheng-shichao/game.js:1332,1371,1380,1405,1431,1799,1962,2077,2647`）；每份 PLAN 末尾补 `## Artifacts this phase produces` 小节，与 frontmatter `must_haves.artifacts` 同源同项。

### W-2 · Medium — 机器人要读的 `choices` 未进 `gameState()` 字段清单；`startRun(seed)` 的挂载边界未写进威胁模型
- **文件:行**：`03-05-PLAN.md:88-92`（机器人按优先级读 `choices` 中的 `id`、不读不改 `levels`）、`03-01-PLAN.md:135`（`gameState()` 追加清单：`wave/boss/xp/level/pendingLevelUps/upgrades/pickups/heroMaxHp/enemies[].kind/summoned`——**无 `choices`**）、`03-03-PLAN.md:146-153`。
- **问题**：03-05 唯一可用的合法输入源是 `gameState()`（`__phase3Test` 仅 `#test` 挂载、且机器人禁止读 `levels`），但 `choices` 从未被列入 `gameState()` 追加项；`pendingLevelUps` 在 03-01 列了、03-05 依赖它，尚可；`choices[].id` 缺失则机器人无法发 `pickUpgrade{a}`。另 `startRun(seed)` 直接改 `runController.runSeed` 并触发 `newRun()`，属 test 钩子的合法能力，但 T-03-01 只写了 `spawnKind/setHeroHp/snapshot`，未覆盖它。
- **修法**：03-01 的 `gameState()` 追加清单补 `choices: sim.progress.choices.map(c=>({id:c.id,name:c.name}))`（保持向后兼容，普通 URL 也返回只读副本，不泄 test 私有状态）；T-03-01 的 mitigation 补一句「`startRun(seed)` 同样只在 `location.hash` 含 `test` 时挂载」。

### W-3 · Medium — 弹体 `hitIds/pierceRemaining/bounceRemaining` 的池初始化路径缺失，首次命中即可能 `undefined.has`
- **文件:行**：`03-03-PLAN.md:177-184`（`p.hitIds.has(e.id)`、`p.pierceRemaining -= 1`、弹射保留 `hitIds`）、`03-01-PLAN.md:129`（只给 spitter 弹丸列 `hitIds:[]`）、基线 `game.js:1383`（`projectilePool = Array.from({length: projectileCapacity}, () => ({active:false,id:0,x:0,y:0,prevX:0,prevY:0,dirX:0,dirY:0,speed:0,range:0,travelled:0,damage:0,shotSeq:-1}))` —— 无三字段）、`game.js:1877`（玩家弹丸 `Object.assign(p, {...})` 无三字段）。
- **问题**：基线池对象与玩家发射 `Object.assign` 都不含 `pierceRemaining/bounceRemaining/hitIds`；03-03 Task 2 直接写 `p.hitIds.has(...)`，若首个 tick 命中前未初始化即 `TypeError: Cannot read properties of undefined (reading 'has')`。另外 `hitIds` 是 `Set`，进 `combatHash` 必须排序成数组，计划只说「进 hash 前排序成数组」但未指定在 `combatHash` 内 `Array.from(p.hitIds).sort()`。
- **修法**：03-03 Task 2 首步显式写「`projectilePool` 初始化与 `advanceCombat` 的 `Object.assign` 都补 `pierceRemaining: stats.pierce, bounceRemaining: stats.bounce, hitIds: new Set()`；池复用（`reused`）时 `hitIds.clear()`」；`combatHash` 弹体段改为 `writer.uint(p.hitIds ? p.hitIds.size : 0); for (const id of Array.from(p.hitIds||[]).sort()) writer.string(id);`。

### W-4 · Medium — verify 命令是混合 shell 语法，两条主要 `<automated>` 在 pwsh 与 bash 都不能原样跑通
- **文件:行**：`03-01-PLAN.md:138`（`cd D:/Personal/game/.worktrees/phase3-waves && node --check feicheng-shichao/game.js && (Get-FileHash feicheng-shichao/game.js -Algorithm SHA256).Hash.ToLower()`）、`03-01-PLAN.md:164/187`、`03-02-PLAN.md:189/214`、`03-03-PLAN.md:216`、`03-04-PLAN.md:200`、`03-05-PLAN.md:95/120/140`（均 `cd ... && node ... [>|>>] file`）。
- **问题**：`&&` 后接 `(Get-FileHash ...)` 只有 PowerShell 认得该 cmdlet、但 pwsh 不接受把带括号的 cmdlet 表达式直接串在 `&&` 链尾（且 `cd` 在 pwsh 是 `Set-Location` 别名，`&&` 需 pwsh 7+）；bash 无 `Get-FileHash`。`>`/`>>` 重定向在两边语法相同，但 03-05 的 `>>` 追加会在同一 JSON 文件里留下**多个并列对象**（非法 JSON），`--pick`/读取 `fullrun.ok` 会失败。`03-VERIFY-PATHS.json` 只验证了「命令可解析成 argv」，不等于「可执行」。
- **修法**：统一为单壳可粘贴形态，如 pwsh：`Set-Location 'D:/Personal/game/.worktrees/phase3-waves'; node --check feicheng-shichao/game.js; if ($LASTEXITCODE -eq 0) { (Get-FileHash feicheng-shichao/game.js -Algorithm SHA256).Hash.ToLower() }`；bash 备选：`(cd "$W" && node --check ... && sha256sum ...)`。03-05 三处改为 `--out <path>` 由 driver 自己合并写单个 JSON（见 W-5）。

### W-5 · Medium — 03-05 的 `--seed` / `--build` / `--group` 参数与 03-01 定义的 driver 契约不符，且 `>>` 追加破坏 JSON
- **文件:行**：`03-05-PLAN.md:95`（`--suite fullrun --seed 0x51c1a2026 --raw > ...`）、`:120`（`--build damage,durability --raw >> ...`）、`:140`（`--group restartCycle --raw >> ...`）、`03-01-PLAN.md:155-159`（driver 契约固定为 `{ suite, groups:[...], ok }`，仅 `--suite waves|regression|...`，无 `--seed/--build/--group/--raw` 说明）。
- **问题**：03-01 建立 driver 时没声明这三个参数与 `--raw` 的解析与合并语义；03-05 依赖它们产出 `perWave[1..8]`、`tuning[]`、`restartCycle`，并三次 `>>` 追加到同一文件。`>>` 会得到三段独立 JSON（无包裹数组），后续任何 `JSON.parse` 或 `--pick fullrun.ok` 直接抛错；`03-05` 的 acceptance「`03-fullrun-test-results.json` 含 `fullrun.ok=true`、`tuning` 数组、`restartCycle.ok=true`」在追加形态下结构不成立。
- **修法**：在 03-01 Task 2 明确 driver 参数表（`--suite/--group/--seed/--build/--out`）与「结果按 `{fullrun:{...}, tuning:[...], restartCycle:{...}}` 单文件合并写出，不追加」；03-05 三处改为同一 `--out .planning/phases/03-boss/03-fullrun-test-results.json`，由 driver 读旧文件合并后再写（或一次性跑 `--suite fullrun --group all`）。

### W-6 · Medium — D-24 的清波回血口径（+10 / 上限 15%）被落成 +12 固定、无百分比上限，且未回写 CONTEXT
- **文件:行**：`03-CONTEXT.md`（D-24：「清完一波（1–7）回复少量生命（如 +10/上限 15%，与波次完成后 `healOnWaveClear` 挂钩……）」）、`03-04-PLAN.md:156-166`（`sim.hero.hp = Math.min(sim.hero.maxHp, sim.hero.hp + 12);`，acceptance「第 1 波返回 12」）、`03-RESEARCH.md` §7（`+12`、公告 `amount:12`）。
- **问题**：CONTEXT 是锁定决策，其示例给出「+10 / 上限 15%」两个口径要素；PLAN 落成 +12 且**丢掉了 15% 上限**这一层（对满级 `maxHp=200` 的 15% 只有 30，与固定 12 都远小于上限，实际行为差异小，但口径不一致会让 SURV-02 的验收与 UAT 说法打架）。计划也未声明「这是对 D-24 示例值的替换并已获授权」。
- **修法**：二选一并留痕——(a) 改为 `heal = Math.min(12, Math.round(hero.maxHp*0.15))` 并保留「+12 为普通难度基准值」的说明；或 (b) 在 `03-CONTEXT.md` D-24 追加一句「最终取值 +12、无百分比上限（计划期收敛）」并让 03-04 的 acceptance 与公告文案同源。不要两处各写一套。

### W-7 · Low — `spawnRetries=8 × 12 tick` 的重试延迟最高 96 tick（1.6 s）未计入 8–10 分钟时长预算
- **文件:行**：`03-01-PLAN.md:124`（「无合法点时本次不刷、`spawnTimer = 12` 后重试（`spawnRetries` 上限 8）」）、`03-RESEARCH.md` §3.1/§3.2（预算只含「清场时间 + 7×5 s 休整」）。
- **问题**：8 次重试 × 12 tick = 96 tick ≈ 1.6 s/次出生失败的额外延迟，若某波 maxAlive 达上限（22）或出生点被英雄贴近（≥520 约束），单波可累计数秒；03-05 的时长窗口 480–600 s 未给这部分留余量，可能把实现正确的版本判成「超窗」而反复调参。
- **修法**：在 03-05 Task 2 的预算说明里加一句「`tuning` 记录每波 `spawnRetryCount` 与累计 `spawnRetryTicks`，其总和从总时长中剔除后再比对窗口」，或把重试间隔降为 6 tick 并把上限调到 4（仍在 D-12 允许的调参杠杆内）。

## 已核通过项（明确无 issue）
- **API 真实性**：`hasLineOfSight`@285、`castSegment`@284、`sweepCircle`@331（实为 `sweepAndSlide`@295）、`combatHash`@1332、`FixedStepSimulation`@1371/`reset`@1380、`applyCommand`@1405、`step`@1431、`resetForNewRun`@2077、`drawCharacter`@2129、`renderWorld`@2350、`renderHud`@2478、`gameState`@2647、`__autoplay`@2693、`__renderSlots`@2762、`runController.newRun`@1716、`touchUI.layout/hitTest`@1603/1625、`__phase2Test`@4521、`PARITY_ACTIONS`@2802 全部实际存在，行号与计划引用一致（计划引 1332/1371/2077/2647 均准）。
- **Phase 2 兼容回归可成立**：`ammoInMagazine/reloading/reloadCount/legalTargetId/weaponRejections/replayHash/heroHp` 均在 `gameState()`（@2664–2672 区）实际返回，03-01 Task 3 的断言有靶子。
- **D-26 重开路径正确**：`runController.newRun(seedOverride, options)` → `MapAcceptance.generateValidated` → `layoutHash` → `resetForNewRun(map,'playing')`（`game.js:1716-1736`、`2077-2091`），且 `resetForNewRun` 重建 `FixedStepSimulation` 实例、`input.reset()`、`accumulator=0`、释放旧 stick pointer、`camera` 重建——SURV-04 的「上一局实体/输入/计时器全清」在机制上真实成立，非空谈。
- **D-30 渲染扩展有挂载点**：`drawCharacter(context, kind, x, y, radius, heading=0)`@2129 与 `__renderSlots`@2762 存在且 `kind` 已是参数，加 `walker/runner/heavy/spitter/boss/pickup` 分支是就地扩展，不新建引擎。
- **需求分配无重复无遗漏**：18/18 且每项恰属一份 PLAN；REQ→plan 映射与 ROADMAP Phase 3 的 18 项清单逐字对应（ENEMY-01..05 / WAVE-01..03 / PROG-01..06 / SURV-01..04）。
- **决策覆盖 33/33**：`03-DECISION-COVERAGE.json` 的 33 与正文用 `D-01..D-33` 明文点名一致，抽查 D-01/D-05/D-09/D-13/D-16/D-20/D-22/D-26/D-29/D-33 均在 must_haves 或 action 中可见，无区间式敷衍。
- **威胁模型**：5 份均含 Trust Boundaries 表 + STRIDE 表，`T-03-01..22` 无重复（`03-REQUIREMENTS-COVERAGE.json` 自报 `threat_duplicate_count: 0`，人工抽查一致）。
- **不越界**：无 treasures/全球门/Phase 4 音频暂停菜单/Phase 5 导出双端真机步骤；无「G-13 已关闭」「L1 已解除」类不诚实宣称；`03-05` 明确「15 s smoke 不得冒充八波」。

## 交付边界
- 本轮**只写** `.planning/phases/03-boss/03-PLAN-INDEPENDENT-CHECK.md`；未改 `03-0x-PLAN.md`、`03-CONTEXT.md`、`feicheng-shichao/game.js`、`ROADMAP.md`、`STATE.md`、`REQUIREMENTS.md`，未动其它 worktree。
- 未运行浏览器、未执行实现、未 commit；`03-browser-check.cjs` 不存在属预期（03-01 Task 2 才新建）。
- `03-CHECKER-RAW.json`（`Unknown verify subcommand`）**不作为通过依据**；旧 `03-PLAN-CHECK.md`（若其出现）不覆盖本报告，两者并存由 Lead 并读。
- 复验建议：修完 B-1..B-5 后，按每条的「复现」步骤重跑（尤其 B-5 需新增「长墙滑行距离==0」用例），而非只重跑 `node --check`。

*独立复核·直接读 5 份 PLAN + phase2-combat 基线源码（4d9901c4…, 4783 行）· 只读、未实现、未开浏览器、未提交*
