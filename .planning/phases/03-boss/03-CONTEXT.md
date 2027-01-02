# Phase 3: 八波成长与 Boss 闭环 - Context

**Gathered:** 2027-01-01
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 3 只交付「一局 8 波生存」的可玩闭环：行尸/疾行者/重装者/喷吐者四类敌人行为、第 8 波最终 Boss（冲撞/范围攻击/召唤三能力）、8 波节奏与 5 秒休整、击杀经验与三选一升级（基础属性/多重弹/穿透/弹射）、医疗包与清波回血、胜败结算与一键新图重开。

不包含：全新音画打磨与暂停/设置面板（Phase 4）、本地纪录持久化（Phase 4）、完整双端验收与离线导出（Phase 5）、多地图/多难度/多人/可破坏建筑。所有实现只改 `feicheng-shichao/game.js`（单文件、无构建、classic script），复用 Phase 1/2 已落地的地图/输入/战斗内核；不新增外部依赖、不引入网络请求。
</domain>

<decisions>
## Implementation Decisions

### 敌人四类（ENEMY-01）
- **D-01:** 敌人以 `kind` 字段区分 `walker | runner | heavy | spitter | boss`（及 `summon` 小怪由 `summoned:true` 标记）；每类有独立的 `maxHp / speed / radius / xp / 行为参数` 表常量 `ENEMY_TYPES`，数值集中在 `game.js` 顶部与 `COMBAT_RULES` 同构的 `Object.freeze` 常量，便于调参与测试引用。
- **D-02:** 行尸（walker）基准：用 Phase 2 的 `updateEnemies` BFS 寻路追逐英雄，接触后近战（每个敌人 `attackCooldownTicks` 独立，命中判定距离 `radius + heroRadius + 6`，伤害写 `hero.hp` 且 `hp` 夹在 `[0, maxHp]`）。
- **D-03:** 疾行者（runner）高速度低血量，移动速度约为行尸 1.6–1.8 倍并带短暂加速冲刺（每 N tick 触发一次有 `dashTicksRemaining` 递减）；仍走同一 BFS+sweepCircle，不穿墙。
- **D-04:** 重装者（heavy）高血量高半径、慢速、近战伤害更高，击退抗性高（不被抓取/位移，仅受正常伤害）；用 `radius` 放大参与 body separation 与子弹碰撞（沿用扫掠圆）。
- **D-05:** 喷吐者（spitter）中远距离保持（当距英雄小于 `keepDistance` 时后退，否则停步/游走），按冷却向英雄方向发射粘液弹丸：复用 Phase 2 的 `sim.projectiles` 管线和 `GeometryService.castSegment` 墙体阻挡，命中英雄扣血；新增字段 `owner:'enemy'` 与 `kind` 区分玩家/敌方弹丸，敌弹同样受障碍阻挡、不可穿墙，且不会命中其他敌人以外的友军（仅对 hero 结算，或首撞即消失）。
- **D-06:** 所有敌人死亡走统一 `killEnemy(sim, enemy, source)`：`alive=false, deadTick, kills++, xp+=xp`, 并按概率触发医疗包掉落与击杀特效；不开第二个击杀入口。

### 最终 Boss（ENEMY-02..05）
- **D-07:** Boss 仅在第 8 波生成（清掉本波普通敌人后或随第 8 波开启，采用「第 8 波开始即生成 Boss，同时按波次表刷普通敌人」），id `boss-01`，`kind:'boss'`，`radius` 大、`maxHp` 为行尸的数十倍，血条渲染在 HUD 顶部，死亡即触发胜利。
- **D-08:** 三能力按状态机交替：`charge`（冲撞）、`slam/burst`（范围攻击）、`summon`（召唤）。每个能力前有 **明确预警窗口**（地面预警弧/圆 + 高对比描边，时长按能力表 `warnTicks`），预警期间能力尚未生效，玩家可位移躲避；Boss 冲撞用 `GeometryService.sweepCircle` 沿锁定方向扫掠，撞墙即停，不穿墙。
- **D-09:** 范围攻击以 Boss 为中心的圆形/环形地面预警，预警结束才结算伤害；掩体遮挡保持一致：英雄与 Boss 之间若被障碍挡住，伤害不生效（用 `GeometryService.hasLineOfSight` 判定），与预警表现一致。
- **D-10:** 召唤能力生成有固定上限（`MAX_SUMMONS`，如 6）且受同一地图碰撞/波次规则约束：召唤物计入波次敌人计数，位置在 Boss 周围 360° 中取通过 `circleFree` 与可达性检查的点，不刷在墙内/不可达区；同屏召唤物数量不超过上限，超限不追加或延迟到空位。
- **D-11:** Boss 死亡是第 8 波完成条件；Boss 存在期间不得判定胜利，只有 `phase==='victory'` 迁移一次。

### 八波与时间（WAVE-01..03）
- **D-12:** 共 8 波，波次表 `WAVE_TABLE[1..8]`：每波敌人构成（各 `kind` 数量/权重）、刷怪间隔、最大同屏数、是否 Boss 波。第 1 波开始即计时；时间目标以普通难度参数调参到 8–10 分钟（约 8–12 分钟可接受区间，由 research 与固定 seed 长跑收敛并记录）。
- **D-13:** 波次内敌人全部击杀即波次完成；第 1–7 波完成后进入 `rest` 休整态 5 秒（5.0s = 300 ticks @60Hz，与 `FIXED_HZ` 一致）：休整期间定时刷怪暂停、场上无敌人、英雄可移动但不能承伤（Boss 技能不存在于该态），计时有明确显示；5 秒后自动进入下一波。
- **D-14:** 击败第 8 波 Boss 后进入 `victory`（唯一一次），结算面板显示击杀数、完成波次（8）、生存时间，并且只显示一次；重复 tick 不再触发第二份结算。
- **D-15:** 新增 `phase` 取值 `playing | rest | levelup | victory | defeat | paused | title`（保留既有 `title/playing/paused`），状态迁移集中在单一函数 `setPhase(sim, next)` 且带断言式守卫（只允许合法迁移）。

### 三选一升级构筑（PROG-01..06）
- **D-16:** 击杀获得经验（每类敌人 `xp` 不同），经验满即 `xp >= xpToNext` 触发升级队列；一次击杀可能升多级 → 待选次数入 `pendingLevelUps` FIFO 队列，连升不丢次数。
- **D-17:** 升级时进入 `levelup` 态，**战斗模拟冻结**（不推进敌人/弹丸/计时；地图相机与输入暂停或锁定），呈现三个合法选项（三选一），每项来自统一 `UPGRADE_POOL`；候选取未满级的升级，若池中不足 3 个合法项则补充通用属性项；选项的生成用权威 RNG 派生（按 runSeed+升级序号确定性生成），同一局 repeatable。
- **D-18:** 选择一张后应用效果、`pendingLevelUps--`，若还有待选次数则再次进入三选一，否则回到 `playing`；升级应用的数值由 `buildStats(sim)` 缓存派生（基础属性、多重弹、穿透、弹射均读 `sim.hero` 的已选层数），不可散落读取。
- **D-19:** 基础属性强化（如 `damage+`、`fireRate+`、`maxHp+`、`moveSpeed+`、`reload-`）有明确层级与上限；效果在真实伤害/射速/换弹 tick/生命上限/移动速度中生效（修改 `COMBAT_RULES` 派生的运行值而非改冻结常量）。
- **D-20:** 多重弹：每次射击发射 `1 + extraProjectiles` 颗（上限 `MAX_EXTRA_PROJECTILES`，如 +4 即 5 发），**每次射击耗弹与每颗弹丸伤害统一规则**（每颗耗 1 发弹、每颗伤害为当前 damage），只有弹药允许时才发射，弹丸在同一 preflight 内占多个池槽，容量不足则按既定拒绝计数（不半发）。
- **D-21:** 穿透：每颗弹丸携带 `pierceRemaining`（上限 `MAX_PIERCE`），撞到敌人后若剩余 >0 则继续飞并记录已命中目标 `hitIds`；**同一弹丸不对同一目标重复伤害**（`pierceHitSet`/`hitTested`），不因回弹再次经过同一目标而重复结算穿透伤害。
- **D-22:** 弹射：每颗弹丸携带 `bounceRemaining`（上限 `MAX_BOUNCE`），撞墙后按反射方向弹射（有最大总弹射次数），撞敌不弹射或按规则；同样以 `hitIds` 禁止对同一目标重复伤害。墙反弹用 `GeometryService.castSegment` 求最近撞击点与法线（若几何服务不提供法线，以轴对齐障碍面法线由撞击点相对面边界判定），新方向 = 反射向量，并清空 `pierce` 对同一目标的已命中集合记录规则需明确写清（同一弹丸跨弹射仍共享 `hitIds`，绝不重复伤害同目标）。

### 生存、回复与结算（SURV-01..04）
- **D-23:** 医疗包：敌人死亡按概率掉落 `pickup`（id、x、y、ttl），英雄靠近自动拾取，回复 `pickupHeal` 点生命（上限 `maxHp`）；医疗包是 Phase 3 结算的一部分（不依赖 Phase 4 美术）。
- **D-24:** 清完一波（1–7）回复少量生命（如 +10/上限 15%，与波次完成后 `healOnWaveClear` 挂钩，在进入 `rest` 瞬间结算一次并写到 HUD/公告），与医疗包治愈不重复叠加无上限（都夹到 `Math.min(maxHp, hp+heal)`）。
- **D-25:** 英雄生命耗尽 → `defeat` 态（唯一一次），结算面板显示击杀数、到达波次、生存时间；`hero.hp` 夹在 0 不出现负值，死亡后禁用射击/受伤/计时推进。
- **D-26:** 胜/败结算面板提供「一键重开」按钮（桌面 Enter/点击，手机触控点击同一 hit 区）：走既有 `runController.newRun()` → `resetForNewRun(newMap, 'playing')` 完整新地图与全量重置（实体、弹丸、经验、升级、Boss、计时、输入、相机、随机流、announcements、结算只显示一次标志），并验证新图与上一局 `layoutHash` 不同（复用 Phase 1 已验证的新图机制）。
- **D-27:** 重开必须清除上一局「实体/输入/计时器/临时状态」：无残留敌人/弹丸/召唤物/医疗包，`pendingLevelUps=0`，`input.reset()` 生效，`accumulator=0`，`heart` 等临时标志归零；`restartCount` 加一，上一局 `resultShown` 标志清空，使唯一迁移可重复。

### 边界与集成（工程约束）
- **D-28:** 不改冻结的 `COMBAT_RULES`；运行期可变数值放 `sim.stats` 或 `buildStats(sim)` 结果，原规则常量作为基础值。所有新字段初始化集中在 `FixedStepSimulation.reset()`（或 `resetRunState`），确保 `simulateCommands` 与实时帧循环同源。
- **D-29:** 确定性：所有新随机（掉落、升级选项、召唤点、刷怪）必须走 `sim.rng`（或用 `mix32(runSeed, counter)` 派生的子流）；`combatHash` 纳入新增权威字段（波次号、波内计数、经验/等级、各升级层数、Boss 状态、结果标志、`pendingLevelUps`、休整计时等），保证回放一致。
- **D-30:** 渲染/HUD 仅在 `renderWorld/renderHud` 扩展：敌人按 `kind` 不同造型（暗黑矢量代码绘制），Boss 血条、波次/计时/经验条、升级三选一面板、结算面板、医疗包图标；遵循 Phase 2 的 `drawCharacter(context, kind, x, y, radius, heading)` 入口扩展 `kind` 分支，不新建渲染引擎。
- **D-31:** 输入：升级三选一与结算按钮使用 Pointer Events，与既有 `hitTest`/`touchUI` 的 owner-pointer 模型一致（不新增第二套监听重复逻辑）；桌面用键盘 `1/2/3` 或点击选择升级，`Enter` 重开；手机点击卡片/按钮。暂停态与升级态不可通过 `start` 命令跳过。
- **D-32:** 对外/测试接口：仅在 `#test` 下扩展 `window.__phase3Test`（波次推进、生成指定波次、Boss、三选一、结算、长跑证据）；普通 URL 仅增加 `__gameState` 字段扩展（向后兼容，Phase 2 断言字段保持）。`__autoplay` 保持只读+仅 queue 输入。
- **D-33:** 难度/时长：普通难度默认，参数以「固定 seed + 合法构筑机器人」跑 8 波，目标 8–10 分钟；记录每波时长与总时长作为 RESEARCH/plan 调参依据（若偏离则调 WAVE_TABLE 与敌人 HP/刷新率，不靠作弊缩短/延长）。

### the agent's Discretion
- 具体每类敌人的数值表初值、`wave` 构成与时长预算的精确配比，由 RESEARCH 以预算模型与固定 seed 跑数据收敛后在 PLAN 中写定。
- 升级池的具体条目命名/图标、三选一卡片排布，按暗黑卡通矢量风格自定。
- 喷吐者保持距离的精确阈值、Boss 三能力冷却交替顺序细节，由计划按可测试性细化。

</decisions>

<canonical_refs>
## Canonical References

- `.planning/PROJECT.md` — 约束与 Key Decisions
- `.planning/REQUIREMENTS.md` — ENEMY-01..05, WAVE-01..03, PROG-01..06, SURV-01..04
- `.planning/ROADMAP.md` — Phase 3 目标/成功标准/Verification
- `.planning/STATE.md` — 当前状态（Phase 1 executing）
- `.planning/phases/01-random-city-core/01-CONTEXT.md` — 地图/输入/重开契约
- `.planning/phases/01-random-city-core/01-02-SUMMARY.md` — 新图重开 `newRun` 与地图验证
- `.planning/phases/02-combat-slice/`（若存在）或 `../phase2-combat/.planning/phases/02-combat-slice/02-01-SUMMARY.md`、`02-02-SUMMARY.md` — 战斗内核与输入/冻结接口
- `feicheng-shichao/game.js`（Phase 2 基线：278120B，SHA-256 937ba96b86137207d8f1834b032811da11e2af5d3dbae18a60c507200dcdec28）— `COMBAT_RULES` L14、`combatHash` L1332、`FixedStepSimulation` L1371、`advanceCombat/acquireTarget/stepProjectiles/updateEnemies` L1779–2076、`resetForNewRun` L2077、`gameState` L2647、`__autoplay` L2693
- `D:\Personal\game\.worktrees\phase2-combat\feicheng-shichao\game.js` — Phase 2 只读真实基线（02-03 收尾前未冻结）

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `FixedStepSimulation`：固定步长 tick、`enemies`、`projectiles`、`weapon`、`hero`、`rng`、`announcements`、`combatReport`、`combatHash`。
- `GeometryService.sweepCircle / castSegment / hasLineOfSight`：圆形扫掠、线段障碍测试、LOS。
- `MapValidator.clearanceGrid / bfs`：BFS 寻路场，敌人追逐与可达点。
- `PRNG` + `mix32`：可复现随机。
- `InputRouter`：canonical 命令队列（move/start/pause/resume/restart）。
- `runController.newRun()` / `resetForNewRun(map, phase)`：Phase 1/2 已验证的新图与全量重置。
- `COMBAT_RULES`：`range:560, magazine:24, fireIntervalTicks:8, projectileSpeed:900, damage:25, projectileRange:620, reloadTicks:96, enemySpeed:72, actorRadius:16`。

### Established Patterns
- 确定性权威哈希 `combatHash`（L1332）纳入所有权威状态，用于回放比较。
- 预检（preflight）零副作用拒绝模式（capacity/nonfinite/duplicate/overflow）。
- 敌人移动 `updateEnemies`：BFS 目标 → `sweepCircle` → 英雄分离 → 两两分离 → `indexDynamicEnemies`。
- 近战/伤害入口统一在 `stepProjectiles` 命中分支（对敌）；英雄受伤目前无统一函数，需新增 `damageHero(sim, amount, source)`。

### Integration Points
- `FixedStepSimulation.reset()`（L1380）初始化全部新状态。
- `step()`（L1431）：playing 时依次 `stepTrainees`→`advanceCombat`；新增派发 `wave` 更新与状态机（`rest/levelup` 冻结推进）。
- `applyCommand`（L1405）：可新增 `pickUpgrade`/`restartRun` 等 canonical 命令（升级三选一/结算按钮走此入口）。
- `renderWorld/renderHud`（L2350/2478）：扩展敌人造型与面板。
- `gameState()`（L2647）：追加波次/经验/升级/Boss/结算字段。
- 渲染测试 slot `__renderSlots`（L2762）：可加 kind 列表。
</code_context>

<specifics>
## Specific Ideas

- 8 波时长目标通过「固定 seed × 合法构筑自动机器人 × 真实规则」跑通并记录；机器人只用于调参，不代替真人手感验收。
- Boss 预警用高对比描边 + 倒计时（无论在减少动态效果与否都可见；Phase 4 再做可访问设置），Phase 3 先保证可观察与判定一致。
- 所有「同一弹丸不重复伤害同一目标」统一用 `hitIds` 集合校验，穿透与弹射共用。

</specifics>

<deferred>
## Deferred Ideas

- 本地最佳纪录持久化（RECORD-01）、音频/静音/暂停菜单/可访问性设置（AUDIO/ACCESS/PAUSE）→ Phase 4。
- 双端真机完整验收、离线导出与性能达标归档 → Phase 5。
- 多地图/多难度/合作模式 → 不在 v1 范围。

</deferred>

*Phase: 03-八波成长与 Boss 闭环*
*Context gathered: 2027-01-01*
