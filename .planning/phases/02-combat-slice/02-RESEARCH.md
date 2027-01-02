# Phase 2 研究：双端移动与自动战斗切片（60Hz 源证据整合版）

## User Constraints (literal copy)


## Locked Decisions copied verbatim from 02-CONTEXT.md

### 范围与 Phase 1 接口
- **D-01:** 只使用 ROADMAP 实际分配的六个 REQ-ID；保留单一 classic IIFE `feicheng-shichao/game.js`、60Hz 固定步、`InputRouter.canonical(tick, action, a, b)` 生成的 canonical `{tick,seq,action,a,b}` 数据形状、`InputRouter`、`FixedStepSimulation`、`GeometryService`、`Camera`、seed/权威 hash、单 rAF 与工坊 host hooks，不引入模块、依赖或第二套运行时。`Command(...)` 不是现有构造 API 的假定声明。 — **Reversibility:** costly — 这些调用点已被移动、几何、回放、触控及后续战斗共同依赖。
- **D-02:** 复用现有左摇杆 `touchUI`/`InputRouter.setStick` 与 pointer capture/down/move/up/cancel/lostcapture 生命周期；键盘和真实 `pointerType:"touch"` 只产生同一 move command，鼠标不得驱动摇杆。移动速度、HERO_SPEED、contact skin、伤害、射速、敌人 HP/速度及固定 tick 均不随输入设备或 viewport 改变。保留 WeChat/TapTap 的横屏、safe-area、pointer 所有权、失焦清输入与真实位移检查。
- **D-03:** 消费 Phase 1 已实现的 `GeometryService.sweepQuery/sweepAndSlide/castSegment/hasLineOfSight` 与唯一 `world.obstacles` 地面基座，不新增阵营专用墙体、穿透捷径或不同屏幕坐标系；角色和弹体只做世界坐标权威结算，`worldToScreen` 仅用于显示/遥测。

### 自动步枪、选敌与弹道
- **D-04:** 新增的私有 `TargetAcquisition`/目标获取规则在每次允许射击前按稳定敌人列表枚举存活目标，以**英雄中心到目标中心的欧氏距离**筛选 `distance<=rifleRange`、比较最近，并以枪口到目标中心的 `GeometryService.hasLineOfSight(ax,ay,bx,by,obstacles)` 为真实 LOS；等距以稳定 enemy ID 字典序决胜，目标死亡、出界或被遮挡后不保留黏性目标。枪口是 `hero center + 指向该候选的单位向量×muzzleOffset`，必须 inclusively 检查起点在墙内/墙上（现有 outward-facing `raycastExpanded` 不能独自证明起点合法）；非法起点拒绝该候选。不得选墙后更近者、全图最近者或已死亡目标。此函数是待新增内部能力，不是现有 API 的假设。
- **D-05:** 采用无开火键的自动步枪：存在合法目标且不在换弹且已到下一射击 tick 时开火；没有合法目标、处于暂停/非 playing 或未达射击 tick 时零耗弹零 shot event。换弹剩余 tick 与冷却 tick 在 playing 固定步内推进，不依赖是否有可见目标。
- **D-06:** 通过**待新增的正式武器池** `Projectile {id,shotSeq,spawnTick,prevX,prevY,x,y,dirX,dirY,speed,range,damage,active}` 逐 tick 扫掠真实弹道；对同一 segment 比较静态障碍 contact 与移动敌人 circle intersection 的最早局部 t，命中决胜键明确为 `(t, 静态墙先于敌人, stableId)`。敌人 circle 在同一局部 t 内由 `prev→current` 相对运动求交点；静态几何沿用 point projectile。先命中障碍则弹体失效且不伤害其后敌人，先命中存活敌人则只伤害该敌人一次；高速弹、range expiry、初始重叠与非法数值都有独立计数，禁止 teleport/back-out 修复穿墙。现有 `QueueProjectile(pool,spec)` 只是压力 fixture 参考；正式武器不得继承其在满池时仍推进 seq 的行为，必须 preflight 后才创建实体、分配 ID 并扣弹。
- **D-07:** 起始调校固定为 `rifleRange=560 world units`、`fireIntervalTicks=8`（7.5 发/秒）、`projectileSpeed=900 units/s`、`projectileRange=620`、`damage=25`、`magazineSize=24`、`reloadTicks=96`（1.6 秒）；这些是 Agent-discretion 的可复现起始值，须经桌面、WeChat、TapTap 同 fixture hash 验证一致，不写成用户已确认数值。

### 弹匣、实体与反馈
- **D-08:** `ammoInMagazine` 只在真实 shot event 扣 1，命中或空按不扣弹；`reserveAmmo` 语义为无限，不出现有限储备耗竭。弹匣为 0 自动进入 `reloading`，经过 96 个 playing tick 后恢复至 24；换弹期间不得射击或重复触发 reload，结束后重新按 D-04 选敌。第 24 发在初始目标持续可见的 `playingTick 185` 产生，`185` 入换弹；`186–280` 的 95 个中间播放 tick 不发弹，`281` 是第 96 个换弹间隔，先恢复至 24，再按 D-04 决定能否于同一 tick 开火。使用 playing-only `playingTick/reloadTicksRemaining`，不得放在非 playing 也执行的 step 尾部推进。
- **D-09:** 正式切片使用单一普通近战僵尸的训练编制（非 Phase 3 四敌种/波次），敌人有稳定 ID、`hp=100`、circle body 和确定性追击/死亡状态。生成点由既有 run seed 与可复现候选表选出，必须 circle-free、位于 normal reachable grid、与英雄出生点距离至少 576 且不落在主要障碍内；不另造未经验证的随机生成器。`hp<=0` 立刻不再成为目标/伤害接收者，保留死亡/击杀事件供遥测。
- **D-10:** HUD 与只读 host state 明确显示 `ammoInMagazine/magazineSize`、`reloading/reloadTicksRemaining`、存活敌人数、累计 shots/hits/kills，向目标方向的枪口与程序化弹迹复用同一绘制源。武器 `aimHeading` 独立确定性地跟踪本次目标方向，**不得覆写 `hero.heading` 的移动/出生朝向契约**，其值纳入权威 hash。更新开场文案，移除“本切片无射击”陈述；不新增音频、升级、Boss、定时波次或胜负结算界面。
- **D-11:** 战场生成与状态重置延伸现有 `FixedStepSimulation.reset`/replay replay-restart 和 live `resetForNewRun` 两条入口，由共享 initializer 保证同 seed/fresh-run 战斗可复现，正常重开仍沿用 `resetForNewRun` 换 seed 生命周期；清空旧敌人、弹体、目标、shot/reload 状态、pointer 所有权、命令和计时，不增加 listener/rAF。暂停继续冻结所有权威射击/换弹 tick，恢复后不补算后台时间。

### 测试缝、双端与旧缺口
- **D-12:** 保持 `window.__phase1Test` 仅在 `#test` 暴露，新增隔离 `window.__phase2Test` 同样只在 `#test` 注册；提供有界 `runCombatFixtures`、`runInputParity`、`runAll` 及只读 combat snapshot。新 `phase2-browser-check.cjs` 驱动真实系统 Chrome，独立写 `02-combat-test-results.json`、`02-input-test-results.json`、`02-official-*.json`，绝不预填通过、更改旧 VERIFICATION 或用直接赋值冒充真实移动/射击。
- **D-13:** 必测正/反例包含近但隔墙、远但可见、等距 ID tie、死亡/出界目标、无目标停火、无目标换弹推进、高速弹先墙后敌、先敌后墙、初始重叠与 range expiry；键盘/摇杆 canonical 重放得到相同权威 hash。双端自动试玩须从真实命令产生位移、shots、hits 与 kills。
- **D-14:** Phase 2 完成后执行当前源码的 syntax、Phase 1 geometry/replay/restart + 本项目 combat/mobile/performance 回归及工坊当前 build、web/WeChat/TapTap playtest、当前 export smoke。Phase 1 Round 6 的 `G-12`（TapTap min 27/29/27 <30，852×393 touch，默认15秒有效复测）与 `G-13`（`maxFrameMs=665.4000000059605` **>500ms** 的 frame watchdog FAIL）必须保留在证据账中，不能因后续 PASS 删除或改宽阈值；若仍存在则在 SUMMARY 报告为未闭合阻断，不能宣称 Phase 2 clean。
- **D-15:** 本次所有未指定细节由 `/gsd-autonomous` 授权的“最佳方案+记录假设”规则决定；读旧游戏 `zombie-siege`/`zombie-dungeon`、手动目标覆盖、双摇杆、有限弹药搜集、外部运行库、后端与手工 HTML 均为禁止项。

### Agent's Discretion

- 训练敌人数量与路段候选、精确追击转向/避让细节可在不改敌种、速度/HP 和设备一致性的前提下调校。
- 复用/对象池容量、候选 broad phase、枪口偏移、弹迹时长与 HUD 排版由实现与实测决定；不改变 D-04–D-08 的可观察规则。
- 研究和 verification 的 sample 数量、路径/合并报告结构在保证上述反例、真实双端动作和 Phase 1 不回归的前提下选择。





## Specific Ideas (literal copy)

- “站到能看见的位置就自动打、退回遮挡就停、打空再等换弹”的因果应清晰，不让玩家对墙持续浪费子弹。
- 一个可见的 100HP 普通敌人在 4 发命中后死亡；另一更近的墙后目标不获选；最远合法目标和等距目标始终可重放。
- 双端 60 tick 同命令序列应产生相同位置、ammo、cooldown、enemy hp、projectile 和 kills，而不是只比较截图。
- 训练编制是 Phase 2 的完整战斗切片，不冒充 Phase 3 的完整尸潮或八波流程。




## Deferred Ideas (literal copy)

`ENEMY-01–05`、`WAVE-01–03`、`PROG-01–06`、`SURV-01–04`、`VIEW/AUDIO/PAUSE/ACCESS/RECORD/DELIV` 的其余产品化工作沿用 ROADMAP Phase 3–5；手动目标覆盖和摇杆自定义留 v2。Phase 1 G-12/G-13 作为继承验证风险随本阶段复验记录，不在这里改写旧 VERIFICATION。



## Summary

**结论：保留 Phase 1 的单文件/命令/几何/回放内核，新增真实的敌人、武器、子弹与伤害运行时即可完成本阶段，不需要重写地图或引入依赖。** 本轮研究的 `CURRENT` 事实均来自当前 worktree `feicheng-shichao/game.js`（3726行）；其余名字均显式是 `NEW` 内部职责，不能当作已存在的 export。

采用以下 agent-discretion 基线，均已列入实施夹具而非用户数值：

| 项 | 基线 | 必须验证 / 推理 |
|---|---|---|
| `TRAINING_COUNT` | 6 个普通训练敌人 | 覆盖多目标、4 发×25=100 HP 死亡、24 发弹匣与两个敌群中最近的 LOS victim；不构成八波。候选不足须报 `spawnSelectionFailure`，不强填墙内/不达点。 |
| `TRAINING_SPEED` | 72 units/s，circle radius 16 | 相邻播放 tick 的 `prev/current` 有真实位移，用来验证相对运动扫掠；不设备系数。 |
| `muzzleOffset` | 20 world units | 与英雄中心测距的候选规则一致；在做 LOS 和 shot spawn 前 inclusively 排除起点在墙内/边界。视觉枪管不改变权威原点。 |
| `PROJECTILE_POOL_CAPACITY` | 64 | 对常规 8 tick、900 units/s、620 range 足够容纳飞弹的保护上限，不被当成已经压测过的结论。满池拒绝发射且不消耗 ammo/shotSeq/cooldown，统计 `poolDrops`。 |
| `DYNAMIC_CELL_SIZE` | 64 world units | 覆盖 enemy `prev/current + radius` 的 derived uniform grid；独立 60Hz replay 的要求优先于网格性能调参。 |
| `PROJECTILE_VISUAL_RADIUS` | 2 world units | **绘制专用**；逻辑是 point projectile，`logicalRadius=0`，不得向既有 point ground 注入新半径语义。 |

## Current software facts

1. **`game.json:11-22` 的真实规则**包括 `heroSpeed:120`、`heroRadius:16`、`worldWidth:5120`、`worldHeight:3840`、`fixedHz:60`、`maxCatchUpSteps:5`、`wallDeltaCapMs:100`。`game.js:13-16` 对应 `FIXED_HZ`、`MAX_CATCHUP_STEPS`、`WALL_DELTA_CAP_MS`。本阶段没有 30Hz 主逻辑。
2. **`GeometryService` 在 `game.js:146-342`**：`sweepQuery(x,y,dx,dy,radius,obstacles)` 调私有 `_queryCandidates()`；`firstHit(x,y,dx,dy,obstacles,radius)` 委托 `sweepQuery`；`castSegment(x,y,dx,dy,obstacles)` 把 radius 固定为 0；`hasLineOfSight(ax,ay,bx,by,obstacles)` 在 281 对静态 AABB/segment cast 返回 boolean。`_rebuild()`/`_queryCandidates()` 不是可虚构为 `rebuild()`/`queryAABB()` 的别的 API。`raycastExpanded` 在起点严格位于扩展矩形内部且向外运动时可能不返回命中；因此候选 muzzle 的 inclusive point-in-wall 检查不可省略。
3. **`FixedStepSimulation.step(commands)` 在 `game.js:1406-1428`** 先过滤并按 `seq` 应用 canonical `{tick,seq,action,a,b}`，再在 `phase==='playing'` 执行 `GeometryService.sweepCircle` 移动，随后 `this.tick=nextTick` 并 `hashState`。不能把 tick 写成在命令之前递增。`replay()` 在 2921–2929 验证有限 tick/seq/move 向量；`InputRouter.canonical` 在 1475–1477 造命令，`key/setStick` 在 1491–1512 输入到 `tick+1`。不存在名为 `Command(...)` 的已知构造函数。
4. **`hashState` 在 `game.js:1328-1348`** 覆盖地图 hash、run seed、tick/seq/phase、hero x/y/vx/vy/radius/heading/hp、move vector、RNG 和 entities；目前没有正式 ammo/fire cooldown/reload/projectiles/kills。`hero.heading` 由出生朝向和移动方向维护（1368–1370、1419），不能被自动瞄准覆盖。
5. **`touchUI` 和 `InputRouter.stick` 是 UI/ownership 与命令轴的不同职责**，不是两套摇杆。`game.js:3529-3623` 已注册 Pointer Events，含 `setPointerCapture`、up/cancel/lostcapture、blur/visibility；当前 mouse 只排除非左键，`touchUI.enabled=true` 时仍可命中 stick，所以 `pointerType==='touch'` 的准入是**待新增**行为，不是已修好事实。`clearInput`、focus、restart 必须走同一释放协议；capture 失败不能留下 active axis。
6. **`QueueProjectile(pool,spec)` 位于 `game.js:2623-2645`**，其字段是 `spawnTick/seq/shooterId/.../travelled`，无正式 damage/target/HP。该压力 wrapper 在容量拒绝前会写 `pool.seq`。`runStressFixture` 在 2647 起构造 100 normal +20 heavy +50 projectiles，只做几何/帧压力；不能把它当成线上步枪或伤害通过。正式 weapon 必须 preflight 容量、finite、重复 shotSeq 后才创建实体/扣弹/推进武器钟。
7. **训练实体现状：`gameState()` 在 `game.js:2112` 取 `testEntities`，而 `game.js:3024,3458` 的旧断言期待两个 `fixture:true` 静态实体。** 当前没有实际 trainer HP、选中目标、敌人更新或动态弹体碰撞。Phase 2 必须分开真实 trainee 与 test-only fixtures，并等强替换旧断言；不得让真实敌人伪装 `fixture:true`，也不能删掉回归。
8. **现有 replay 可复用**：`runReplaySchedule():2523-2551`、`runReplayMatrix():2553-2620` 比较 canonical/zero/30/60/120Hz 的 hash，不使用 Wall Clock。`phase1-browser-check.cjs:7,99-113` 使用本地 Playwright Core、系统 Chrome 和 `file://`；触控 driver 的 CDP `Input.dispatchTouchEvent` 在 493–500。新 `phase2-browser-check.cjs` 必须复用真实事件/命令证据方式，并从当前 worktree 解析路径，不引用旧临时 probe 的主目录。

## Architectural Responsibility Map

| 位置 | 要新增/修改的职责 | 保留的边界 |
|---|---|---|
| `feicheng-shichao/game.js` IIFE 常量区 | rifle/training/pool/grid 常量及只读 spec，置于单文件内，不改 manifest | 纯 ES2020+ classic script；无 import/package/bundler；不新增未消费 manifest 键。 |
| `game.js` `GeometryService` 附近 | NEW relative segment-circle 私有数值 helper 与 muzzle inclusive-point 检测 | 静态障碍继续用现有 point/AABB kernel；不把动态位置写入静态基座，不重实现 LOS。 |
| `FixedStepSimulation.reset/step/snapshot` | NEW combat state、playing-only `playingTick`、敌人/弹体/武器 update、完整权威 hash | 现有 global tick/seq/命令排序、hero movement、start/pause/resume/restart、camera/rAF 不分叉。两个 reset 入口共享 initializer。 |
| `InputRouter` + 单一 Pointer Events 注册 | touch stick gate、混合键鼠 canonical parity、lifecycle ownership cleanup | 鼠标不驱 stick；不产生 `shoot` 命令；无第二套 mouse/touch listener、手工位置/HP 写入。 |
| NEW internal `acquireTarget(sim)` / `stepWeapon` | 目标发现、shot admission、ammo/shotSeq/nextFirePlayingTick/reloadRemainingTicks | 只在 `playingTick` 内推进；ammo 仅真实 shot event 扣除；reserve 仅语义无限，不对 Infinity 作 hash。 |
| NEW internal `stepEnemies/stepProjectiles` | 安全 spawn、stable ids、relative motion contact、bounded pool、hit/kill 事件 | 四档其他敌种/8波/Boss/伤害技能属于 Phase 3，未实现不伪造完成。 |
| `renderWorld/renderHud/gameState/__autoplay` | 真实 enemies/tracer、ammo/reload HUD、只读 snapshot、寻找射界后 only-command autoplay | render 不修改权威战斗；weapon aimHeading 独立于 hero.heading；host snapshot 不含 live mutation 入口。 |
| `window.__phase2Test`（只在 `#test`） | `runCombatFixtures`、`runInputParity`、`runAll`、只读 combat snapshot | 原 `__phase1Test` 保留；typed fixtures 有有限参数/最大 tick，不是生产接口。 |
| `.planning/phases/02-combat-slice/phase2-browser-check.cjs` | 真实 Chrome keyboard/CDP touch、hash replay、console/pageerror/request/viewport/截图、raw reports | `file://` 离线打开，不需要本地 HTTP server；不覆盖 Phase 1 文件或预填 PASS。 |
| `feicheng-shichao/dist/index.html`、`export/*.html` | 只由 game-studio 以当前源码生成 | 不手工拼 HTML；最终构建来源与 source hash 验证同源。 |

## Standard Stack / No Installation

| 层 | 固定选择 | 证据与使用 |
|---|---|---|
| 运行时 | Vanilla JavaScript ES2020+，单 `game.js` | 项目约束；没有 TS、module graph、npm 游戏包或第二运行时。 |
| 绘制 | Canvas 2D、本地字体、程序化素材 | 保持单个 render 画源；无远程图片/字体/音源；主世界坐标与 CSS/HUD transform 分离。 |
| 输入与时间 | `requestAnimationFrame` + 60Hz accumulator + Keyboard/Pointer Events + seq canonical commands | 采样频率、输入设备、viewport 不改变伤害、射速、敌人属性/碰撞规则。 |
| 算法 | 已有 static sweep/LOS + 自研 dynamic relative segment-circle、stable Array + derived uniform grid、BFS、固定对象池 | 源证据见前节；动态网格仅为派生查询，不是第二权威位置。 |
| 验收 | 本机 `playwright-core` + system Chrome，当前 `@zseven-w/dsh-game-studio` | `phase1-browser-check.cjs` 与安装版 SKILL 已读取，本研究未调用运行参数。 |
| 包合法性审计 | **没有新包安装、下载浏览器或外部服务** | 现有工具仅本地复用。真机/WeChat 原生/TapTap 原生不能在模拟证据上宣称通过。 |

## Deterministic combat contract for planner

### A. One playing-step order

1. Application of ordered canonical commands；若 phase 仍为 `title|paused` 等非 playing，保留旧速度归零规则，**不推进** playingTick、enemy prev/current、weapon timers、projectile。此时 global tick/seq 仍可变化，因此“整个 hash 不变”不是暂停断言。
2. 只有结果 phase 为 playing，`playingTick += 1`。Hero 使用 `sweepCircle`，随后敌人保存 `prevX/prevY` 并按 stable id 移动；几何碰撞部沿用该帧静态 ground。
3. 更新 derived dynamic grid；credit pools 只有 reset/创建时实配，不在 hot loop `splice`/全实体排序。
4. 若 reload 中，递减 `reloadTicksRemaining`；减至 0 时把 `ammoInMagazine=24`、`reloading=false`。随后有合法射击 tick 才重新获取目标。`reloadTicksRemaining` 即使无目标也推进。
5. 若允许射击，将方向归一化、检查 muzzle、逐个比较最近合法活体，做 admission preflight，生成一个正式 projectile，**提交真实 shot**。
6. **shot spawn 后再处理 projectile contact**: 按 projectile stable id/order 扫描本播放 tick 的真实 segment；提交唯一最早 hit 的 damage/kill/recycle，限频事件排序稳定。
7. 从 spawn/tick/RNG/ammo/reload/nextFire/playTick/enemy/projectile/事件累计状态的稳定 hash 计算完整权威 hash；最后保留现有 `this.tick=nextTick` 的语法位置。

### B. Target acquisition and fire tick arithmetic

- Range/最近距离均用 `hero center ↔ enemy center` 的欧氏距离；先过滤 `alive && hp>0 && centerDistance²<=560²`。
- 以候选方向计算 muzzle；起点 inclusively 在墙内/墙上则拒绝候选；muzzle→target center 的现有 hasLineOfSight 为 false 同样拒绝候选。严格更小 `d²` 胜，完全相等用稳定 id 的普通字符串比较；每次允许射击和显示 target ring 时重新计算，无 sticky target。
- 非法 muzzle/dir 和范围外/墙后目标都不生成 bullet；无目标不动 ammo/shotSeq/shotCount/nextFirePlayingTick，但已进入的 reload 继续。
- `RIFLE={range:560, fireIntervalTicks:8, projectileSpeed:900, projectileRange:620, damage:25, magazineSize:24, reloadTicks:96}`；`TRAINING_HP=100`。
- `nextFirePlayingTick = firedPlayingTick + 8`。初始持续可见目标合法时，shots arrive at `[1,9,17,25,33,41,49,57,65,73,81,89,97,105,113,121,129,137,145,153,161,169,177,185]`。
- 第 24 发 spawn at 185，ammo 变为 0，初始化 `reloadTicksRemaining=96` 且不得在 185 再减同一已启动值；186–280 是 95 个中间播放调用，保持禁射；281 是第 96 个后续播放间隔，先完成 ammo 恢复，再按上述规则决定是否可在同一播放步 spawn。用实际 `playingTick=185`、>96 paused global ticks、reload 无目标三条 fixture 交叉验收。
- `900 / 60 = 15 units/playing tick`。任何固定步数只由 playingTick 决定；320ms、60Hz、120Hz rAF schedule 不改变 shot cadence。
- 子弹有唯一 `shotSeq`、`id='hero:'+shotSeq`、`shooterId='hero'`、playing-only `spawnTick`。这是新正式字段，与压力-only `QueueProjectile.pool.seq` 不相混；ammo 和 shotSeq 只在成功生成/入池之后提交。

### C. Point-bullet earliest contact

每颗 active projectile 保存 `prevX/prevY,x,y,dirX,dirY,speed,range,damage,travelled,active,spawnTick,shotSeq`。每步执行：

1. `remaining = 620-travelled`；`stepLength=min(900/60, remaining)`；到 range 末端的截断段仍做完整 sweep，之后才 expiry，不能先按终点删除。这里按已消费情况定义，不能强行固定两 tick 生命周期。
2. 从现有静态 kernel 复制最早 contact 的 scalar `t/id/normal`（不保留其共享 scratch 对象跨查询引用）。
3. 敌人与弹体在同一局部 t 内移动：`s0=p.prev-enemy.prev`、`s1=p.next-enemy.current`、`v=s1-s0`、`c=s0²-r²`、`a=v²`、`b=2·(s0·v)`。`r` 是敌人的碰撞圆，逻辑 projectile radius 仍是 0。
4. `c<=0` 表示初始重叠/相切，`t=0`，单独初始重叠计数；判别式 `<0`、a=0 且无初始重叠或根都在 [0,1] 外则无动态命中。否则采用最早的合法 `[0,1]` 根；0/1 和相切命中可接受。输入 finite，不能把负判别式随意 clamp 成 hit。
5. 唯一命中按 `(t, 静态墙领先完全相同的t后的敌人, stableId)` 决胜。**不能用世界距离 epsilon 把较晚的 wall-back enemy 选成最早**。候选 reverse-order 必须得到同一 contact/hash。先撤回合 shot 对应弹体且 write traveled as `stepLength*t`，不 teleport 到终点后 back-out。
6. `hp>0 → hp<=0` 才置 dead/产生唯一 kill；后续 tick/子弹排除 dead enemy 不再选、不再 damage/collide。第 4 发 25 damage 使 100HP 为 0；第 5 发对尸体没有命中/kill。墙先于敌人则零 HP/零 hit，后面敌人不受影响；弹体本身以创建计 shots 则可以 miss。
7. Pool full、非法 spec、重复 shotSeq 分别记录拒绝原因：未创建 event/projectile，不改 ammo/shotSeq/nextFirePlayingTick，下一 playing tick 可重试；不能回收其他活弹来接管。

### D. Training spawn, reset, indicators, input parity

- 复用 `MapValidator.clearanceGrid(map,16)` 与 `.bfs(grid,map.spawn.x,map.spawn.y)`，从 `navigation.visited` 筛选 `circleFree(center,16,obstacles)`、world bounds、距初始 hero spawn ≥576、彼此圆不重叠的 ordered candidates。用 simulation 独立 `rng.fork('phase2-training-spawns')` 生成固定 roster/cursor，不消费 layout RNG，不把派生网格/hash cache 放进权威位置。
- 追击复用 hero 导航场的 parent 指向来选择距离递减的邻格，再按稳定敌人顺序做 circle sweep；每 hero 所在网格变化一次才重建共享导航场，不每 tick 全图 BFS。追求手感的 cell/speed 属 Agent discretion，但 collision must remain circle/static obstacle and same for input devices。
- 初始距离 576 比 rifleRange 560 更远。不能把“出生无需移动立即射击”设为正常生产断言；测试使用明确近的 collision fixture；正式 smoke 靠真正行走/敌追路走到射界，能看见、后退遮挡、再改变站位恢复。
- `FixedStepSimulation.reset` 与 live `resetForNewRun` 共享一套 combat initialization/reset；前者服务 replay-restart，后者更新 live map/controller。新局必须没有旧 enemy/projectile/pool/shot seq/reload/playingTick/pending touch commands/ownership/cursor/timer，也不新建 listener/rAF。正常 R 重开继续产生新 seed；隔离 replay 才能保持同 seed。
- 近观 UI 按 `02-UI-SPEC.md`：弹药 `n / 24 · 后备 ∞`、换秒/96 tick 状态、存活目标/shots/hits/kills、合法追环/实体弹迹、去掉“本切片无射击”。命中后四个 25HP segments 与真实 HP 同步。武器 aimHeading 与 hero.heading 分离，所有影响未来的权威状态进 hash；Infinity enemy/grid/fps/camera/particle presentation 不得被迫塞入不恰当 hash。
- 输入 parity 分两层：(a) 直接归一命令 replay；(b) 真实 keyboard and CDP touch 所产生的 canonical command capture，再用独立 simulation 重放。不能把实时等待恰好 60 rAF 当作 deterministic fixture。真实 touch 可能产生合法 zero-move/额外 seq，不能删掉凑另一个设备的 raw seq；跨 context 比较时 fed canonical log 必须一致。
- `__autoplay` 可以读公开只读 `gameState`（含 live enemy center/LOS 所需观察），只生成 canonical start/move/restart。不得读 test-only fixtures、直接 set HP/position/ammo、发 `shoot` 命令或追加伪 bullets。UI/hit/counter data 从 actually committed events 看，非从预写 scripts。
- `__phase2Test` 只在 `#test`；每个隔离 simulation 为 geometry/selector/timers/projectile fixtures 提供 finite bounded literal specs 和 maximum ticks。production hook 不暴露 setter。

## Verification matrix — all future obligations, never implemented or measured in planning

| ID | 必测输入、断言与失败分支 |
|---|---|
| V-TARGET | 近但隔墙、远但可见、全墙/全出界/死敌、range 560 exact/下一步、等距 ID、非法 muzzle。仅最近合法活体候选；无 target 时 ammo/shot/nextFire/shotSeq 皆不变且 reload 继续。 |
| V-FIRE | 固定目标 1..185 shots；8 tick interval；#23=177、#24=185、reload 96、186–280 无 fire、281 先恢复后允许 shot。池满不能消耗任何 shot 状态。 |
| V-PAUSE | firing/projectile/reload 中 pause 并经过 >96 non-playing global step；enemy prev/current、ammo、weapon/reload/projectile 都不推进，resume 不 catch-up。global tick/seq 是否变由既有命令模型解释，不要求所有 hash 暂停不变。 |
| V-WALL | 同一 sweep 中敌人墙后、敌人墙前、多堵墙、两敌同 t、墙/敌 exact tie。先墙零伤害；先敌只伤害一人；至多一个 projectile-end；reverse candidate 顺序 hash 不变。 |
| V-DYNAMIC | prev→current moving-enemy circle crossing；point projectile 900 speed；static and moving enemies；非终点抽样；二次方程的稳定根，finite coordinates/valid r。 |
| V-BOUNDARY | t=0 overlap、tangent、t=1 contact 与 range=620 截断端点可命中，超段者不命中；先 sweep，再 expiry；空段不能制造未证实的 contact。非法 spec/NaN/dup seq/full pool 各自拒绝计数。 |
| V-DEATH | 100HP 四次 25 hit 逐步75/50/25/0；低 HP 同 tick 后续 bullet 不重复计 hit/kill 或挡下后续 shot，dead timer 仅表现非目标。 |
| V-INPUT | keyboard 与 touch actual command axis/diagonal 归一化一致；捕获 command prefix 后 canonical zero/30/60/120Hz replay 全 hash 相同；touch down、outside drag、second finger、release/cancel/lostcapture、blur/focus、restart 移动均停止且 pointer ownership 释放；mouse gate 不能抢 stick。 |
| V-SPAWN | 6 个稳定 id 可复现、safe/grid reachable、>=576、非重叠；candidate 小于6必须 explicit failure，不能随机旁路到障碍。固定 seed fresh/Replay initializer predictably equals，正常 live restart 换 seed。 |
| V-REGRESSION | `Phase 1 runGeometryFixtures/runReplayMatrix/map/restart/touch/stress`; `game.js` 原 `fixedHz:60` 与 `12345→43671` 的既定布局验证源；discarded fixture pair 的说法换成等强的 live trainee/cleanup 检查而非删除。 |
| V-SMOKE | 用真实 canonical move 开车进 LOS，出现 `playing`、位移、shots、hits、kills、ammo/reload，而不是 screenshot/直接设 HP；保留每 tick 或 bounded trace 的来源/tick/replay hash。 |
| V-OFFICIAL | 当前 `game_studio_build`、web/WeChat/TapTap playtest (`960×540 touch:false`, `844×390 touch:true`, `852×393 touch:true`)、新 export `<24 MiB` 与 `file://` smoke。每个 case errors=0、外部 HTTP(S)=0、heroOffScreen=0；取样时 FPS min≥30。15秒 slice 不等于8波；不把 Chrome simulation 写成真机/原生端。 |
| V-PERF | 既有 100 normal+20 heavy+50 projectile pressure 要重现，另量 6 真实 trainee + bullet/dynamic index 的 sim/update/render p95/max/high-water/poolDrops。不得伪造预算或 FPS。 |

## Studio/Chrome command contract for future executor

本机命令前缀固定为：
```powershell
$env:ELECTRON_RUN_AS_NODE='1'
$embedded = 'D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe'
$wt = 'D:\Personal\game\.worktrees\phase2-combat'
& $embedded --check "$wt\feicheng-shichao\game.js"
& $embedded --check "$wt\.planning\phases\02-combat-slice\phase2-browser-check.cjs"
& $embedded "$wt\.planning\phases\02-combat-slice\phase2-browser-check.cjs" --suite combat --project "$wt\feicheng-shichao" --report "$wt\.planning\phases\02-combat-slice\02-combat-test-results.json"
& $embedded "$wt\.planning\phases\02-combat-slice\phase2-browser-check.cjs" --suite input --project "$wt\feicheng-shichao" --report "$wt\.planning\phases\02-combat-slice\02-input-test-results.json"
```
已实测命令运行时 Node `v24.22.3`，portable Git `D:\Personal\game\.tools\mingit\cmd\git.exe` 为 2.56.1.windows.2；版本读取不是 Phase 2 syntax 或 run passed。

每个 game-studio 调用必须带 `workspaceDir:"D:/Personal/game/.worktrees/phase2-combat"`。安装版 SKILL 的开发契约是读取 game.js/game.json、syntax check，然后 build，web 默认 `960×540 touch:false`；WeChat 是横屏 `844×390 touch:true`；TapTap 是 `852×393 touch:true`。playtest 只接受 `web|wechat|taptap`，不得凭空声称 portrait 为 playtest 第四平台。`browser-check` 从当前 worktree 加载 `dist/index.html#test` 和最终 export 的 `file://`；`game_studio_playtest` 而不是重复另写 Playwright runner 负责官方 playtest，自定义 driver 只补充 Phase 2 fixtures。可把 `game-studio-call.cjs <toolName> <jsonArguments>` 的现有 JSON-RPC wrapper 复制/重命名为本 phase 文件以调用本机 `plugins/game-studio/scripts/mcp-server.mjs`；使用时先核实际参数 schema、pathname 内无主目录，保存 raw response/actual tool stderr/exit，不假定 RPC wrapper 成功即玩法通过。

```json
{"path":"D:/Personal/game/.worktrees/phase2-combat/feicheng-shichao","note":"Phase 2 dual-input automatic combat slice","workspaceDir":"D:/Personal/game/.worktrees/phase2-combat"}
```
这是给 `game_studio_build` 的基准调用；playtest 添加 `seconds:15`、`platform:"web|wechat|taptap"`，export 使用独立输出名 `phase2-combat-slice` 并在执行时读取 schema（不假定未核实的 `projectDir` 或4个 build platform 枚举）。build/playtest/export 的 structuredContent 结果、`02-official-*.json`、`.studio/playtests/run-*` 保存为独立证据；失败不能覆盖旧文件或最终 export 冒烟再冒充当前源码通过。

## Security posture — ASVS L1 / High-salience deterministic boundary

- 纯本地离线 game，无账号/凭证/backend/API：`game.json` 没有 provider，built CSP `default-src 'none'`、`connect-src 'none'`（`02-AI-SPEC.md` 已独立基于源与 dist 证实）。测试不走 HTTP/网络，不上传报告或个人数据。
- Replay/test fixture 参数 finite、有限 tick/数量、稳定角色/shape，禁止 prototype merging、任意脚本求值、任意 URL fetch 与 production live-state mutation。`__phase2Test` 只在 #test。
- 公开的 snapshot 只读副本/值，不包括 live mutable queue；错误 postMessage 和事件 history bounded。report failure 原样保留 reason/错误 console/raw external request，不写预填 `clean: true`。
- 'An interviewer/framework' 不属于该游戏本地 AI；`02-AI-SPEC.md` 已判定 no-AI-provider/framework，适用协议只保留正常确定性单元/浏览器验收，不创建 LLM eval。
- Authn/privacy/security threat capability matrix无新的服务端/数据保密威胁可声明；不得扩造 Phase 2 内不存在的平台 data-flow. THREAT/EDGE flags已按 plan-pre hooks confirmed false。

## Requirements trace

| REQ-ID | 本研究覆盖与证明 |
|---|---|
| `INPUT-02` | 真实 touch 左摇杆与自动开火、hud、hitbox/pointer 清理；V-INPUT/V-SMOKE、UI-SPEC 全部 INPUT-02 证项。 |
| `INPUT-03` | 同一 canonical command、60Hz、120 hero speed、25 damage、100HP、fire-8、static-first point ground 与相同的 wave-future parameters；V-INPUT/V-REGRESSION/V-OFFICIAL。波次功能留给 Phase 3。 |
| `COMBAT-01` | hero-center range560、nearest live enemy、muzzle 真实 LOS、stable-ID tie；V-TARGET。 |
| `COMBAT-02` | 无可见 target 不开火不扣弹，reload 同 playing tick 推进；V-TARGET/V-FIRE/V-PAUSE。 |
| `COMBAT-03` | 24 发有限弹匣、ammo 仅真实 shot -1、后备语义∞、不需要拾取；V-FIRE/V-SMOKE/UI-SPEC。 |
| `COMBAT-04` | 空匣自动 reload 96 playing tick、HUD 状态；弹体先墙则无伤；V-FIRE/V-WALL/V-BOUNDARY/V-DEATH。 |

不存在 MOVE-01/02/03 或 RFGM-* 的本阶段 ID。`MAP-04` 仍是 Phase 1 partial/历史验证，不能由本研究标完成。D-15 禁止旧游戏/手动瞄准/双摇杆/有限弹药搜集/外部包/backend/handwritten dist 已原样带入。

## Inherited validation obligations, not new unsolved planning warnings

1. `Phase1 VERIFICATION` G-12: 852×393 `touch:true`，TapTap minima `27/29/27`，有效15秒复测，`playing/errors=[]` 仍不能满足 FPS≥30。不要伪造2分钟通过。
2. G-13: 首次 independent performance `maxFrameMs=665.4000000059605`，**大于既有500ms门**；后续 394.8/28/31.6ms 不能抹除首次，历史 538.6ms 也保留。Phase 2 要同一 current-build raw report 复测，不能删历史或降级阈值。
3. `01-VERIFICATION.md` 当前 `status=gaps_found`；G12/G13 是未来 implementation/acceptance obligations，不在本次研究中通过任何方法宣称关闭。

## Sources and exact scope

- `.planning/phases/02-combat-slice/02-CONTEXT.md` — User Constraints 的原文来源，锁定决定如故。
- `feicheng-shichao/game.js:1-342,1288-1576,1528-1576,1690-1776,1869-2164,2180-2216,2488-2870,2907-3188,3400-3726` — all CURRENT code facts cited above.
- `feicheng-shichao/game.json:1-25` — actual manifest.entities/timing rules.
- `.planning/phases/01-random-city-core/01-VERIFICATION.md` §Round6, `:133-158` — historical G-12/G-13。
- `.planning/phases/01-random-city-core/phase1-browser-check.cjs:1-130,450-669` — actual Chrome input/file evidence route.
- `C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/skills/game-studio/SKILL.md:1-45` — installed workflow, not a runtime game module.
- `.planning/phases/02-combat-slice/02-PATTERNS.md`, `02-UI-SPEC.md`, `02-UI-REVIEW.md`, `02-AI-SPEC.md` — checked current planner inputs.

**Implementation performed:** no  
**Game tests/build/playtest/export executed by this research:** no  
**New external packages:** none  
**Agent-discretion assumptions:** 6 trainees/speed72/muzzle20/pool64/dynamicCell64/visualRadius2，均有对应测量与反例，不视为用户参数。
**Open product questions:** none
**Genuine inherited acceptance warnings carried forward:** G-12, G-13 (only for future verification, not claimed closed here)
**Current research defects after rejecting both drifted drafts:** none pending in this consolidated artifact; independent plan checker must verify it instead of accepting this assertion.

## RESEARCH COMPLETE
