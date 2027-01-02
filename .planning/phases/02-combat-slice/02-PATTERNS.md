## Phase 2 Codebase Patterns — Combat Slice

**映射基线：**`D:\Personal\game\.worktrees\phase2-combat`；当前实现只有 `feicheng-shichao/game.js`（3726 行）这一份手写 classic-script 程序源，没有 `src/`。本轮只读源码与规划证据，未修改实现、未运行浏览器/Node/Playwright，也未把旧通过记录当成本轮结果。

**给规划者的结论：**复用现有 60Hz 固定步、canonical command、`InputRouter`、`GeometryService`、稳定地图/障碍 ID、权威 hash、单一 rAF 与 Pointer Events。Phase 2 的敌人生产生成、目标获取、武器/换弹、动态 broad phase、动态圆命中和正式弹体伤害均是**待新增能力**，不是现有 export。

### 事实纠偏（规划必须优先采用）

| 旧称呼/假设 | 当前源码事实 | Phase 2 用法 |
|---|---|---|
| `VARS=50Hz` | `game.js:28` 是 `FIXED_DT=1/(GAME.rules.fixedHz||60)`；`game.json:16` 为 `fixedHz:60` | 旧 50Hz 摘要已过期；fixture、射速、换弹全部按 60Hz |
| 两个 joystick / `drawJoystick()` | 只有 `touchUI` 与 `input.stick` 两类相关状态；`game.js:2024-2048` 在 `renderHud()` 内联绘制，没有 `drawJoystick` 函数，也没有第二套摇杆注册 | 保留一个左摇杆；鼠标不得驱动它 |
| `moveBody()` | 不存在；实际角色移动在 `game.js:1411-1421` 调 `GeometryService.sweepCircle()` | 如需私有 wrapper，只能委托同一几何；Phase 2 不支持 ghost/非圆权威 body |
| `getObsRectAcceptObs()` | 不存在；当前障碍是稳定 ID 的 AABB，查询集中在 `game.js:146-342` | 自交叠墙/rect crossing 以现有 slab、candidate ID 顺序为准 |
| `segmentCircleEntrance()` | 不存在；现有动态圆命中尚未实现 | 作为弹体 tick 内 pair-loop 的私有数值 helper，不作为另一套 sweep API |
| `dynHash` | 不存在，不是“已有空数组”；只有静态 `GeometryService.cells/candidates` | 新增每 tick 重建的复用动态桶，不反写成权威位置 |
| `spawnEnemy()` / 120 正式 body cap | 不存在；`game.js:2696-2703` 仅压力夹具构造 100 normal + 20 heavy | 正式 cap、稳定 ID、spawn schedule 都要新增并纳入 hash |
| `shot` / 正式 `ProjectilePool.tick()` | 只有压力路径 `QueueProjectile()`（`game.js:2623-2645`），没有伤害/目标/正式武器 | 将 shot 纳入可判别 combat/destructive events；不得拿压力路径冒充战斗闭环 |

## CLAUDE-style Quick Summary

- **单一源：**所有新逻辑仍放 `feicheng-shichao/game.js` 的既有 IIFE；用函数分区/JSDoc 划界，不创建包、import、另一运行时或手拼 HTML。
- **权威顺序：**canonical commands → 玩家移动 → 训练敌人生成/移动 → 动态索引 → 自动选敌/开火 → 弹体扫掠 → damage/death → hash；渲染、相机和 DOM 只读结果。
- **同一几何：**角色 circle 与弹体 point 都查询 `world.obstacles`；静态墙与动态敌人比较同一局部 `t`，精确同 `t` 时墙优先。
- **同一输入：**键盘与 `pointerType:"touch"` 只生成下一 tick 的 move command；单 Pointer Events 注册，先处理 touch 分支，再处理不驱动摇杆的 mouse 分支。
- **确定性身份：**enemy/projectile ID 只在成功创建时分配；实体数组保持稳定相对顺序，死亡按标记结算，禁止 swap-remove 改变后续命中顺序。
- **测试真实路径：**直接命令 fixture 与真实 KeyboardEvent/PointerEvent lane 各自记录命令，再以同记录直接重放比完整 hash；浏览器 smoke 不能 teleport、直接扣血或直接制造 shot。

## Module Cards

### M1 — 单文件启动、规则与公开宿主面

- **file：**`feicheng-shichao/game.js:1-63,3325-3351,3527,3640-3726`；`feicheng-shichao/game.json:1-25`。
- **Purpose：**保存 classic IIFE、数学常量、可调 rules、Canvas/host 初始化与唯一帧循环。
- **main symbols / exports：**`FIXED_DT`、`MAX_CATCHUP_STEPS=5`、`WALL_DELTA_CAP_MS=100`、`frame()`、`window.GAME`、`window.__gameState`、`window.__autoplay`、`window.__renderSlots`；`window.__phase1Test` 只在 `#test` 暴露。没有 ES module export。
- **timing / parent→child：**Boot 初始化地图和 controller → 注册一次监听器 → 单 rAF `frame()` → 最多 5 次 `input.consume(tick)`/`simulation.step()` → 相机/渲染/host snapshot。
- **pool / GC constraints：**帧循环不能为实体创建无界数组；rAF 的 wall time 不进入战斗计时。现有 `maxCatchUpSteps=5` 与旧研究所述 6 步不一致时以当前 `game.js:29` 为准。
- **include-in-reasoning：**涉及射速、reload、暂停、重开、性能、host telemetry、双端验收的任何计划。

### M2 — PRNG、地图、候选出生格与稳定静态基座

- **file：**`feicheng-shichao/game.js:64-130,344-1116,2668-2703`。
- **Purpose：**可复现城市、spawn 安全、连通网格、稳定 AABB 障碍与道路候选。
- **main symbols / exports：**`PRNG`、`mix32()`、`tagHash()`、`MapData`、`MapValidator.clearanceGrid()`、`MapValidator.bfs()`、`MapAcceptance.generateValidated()`、`circleFree()`；词法内部接口，不是包 export。
- **timing / parent→child：**`runController.newRun()` → `MapAcceptance.generateValidated()` → `resetForNewRun(map)`；压力夹具展示 `clearanceGrid(16/28)` → `bfs()` → `visited` + `circleFree` → safe cells。
- **pool / GC constraints：**建图/重开可分配网格与候选表；不要把全图 BFS 放每 tick。正式训练敌人应在 reset/建图阶段生成有界候选表，tick 内只按 cursor 读取。
- **include-in-reasoning：**`spawnEnemy`、固定 seed、FOV 可见性、可达性、出生安全、120 body cap、重开清理。

### M3 — 静态几何、LOS 与移动碰撞

- **file：**`feicheng-shichao/game.js:146-342,2228-2326`。
- **Purpose：**统一静态均匀网格、circle-AABB sweep/slide、point segment cast、LOS 与几何反例。
- **main symbols / internal API：**`GeometryService._rebuild()`、`_queryCandidates()`、`sweepQuery()`、`raycastExpanded()`、`sweepCircle()`、`sweepAndSlide()`、`castSegment()`、`circleCast()`、`hasLineOfSight()`、`runGeometryFixtures()`。前两个均为私有格网入口；`firstHit()` 委托 `sweepQuery`。本对象没有名为 `rebuild()` 或 `queryAABB()` 的方法。
- **timing / parent→child：**`FixedStepSimulation.step()` → `sweepCircle()` → `sweepAndSlide()`/`sweepQuery()`；目标 LOS 与弹体静态 hit 应分别调 `hasLineOfSight()` 和最早 `sweepQuery(radius=0)`。
- **pool / GC constraints：**静态 `_candidates`/`_seen` 已复用；`circleCast()`/`segmentCast()` 会创建命中数组/对象并排序，属于 debug/stress 路线。正式热循环使用最早 hit 与复用候选，不把 debug 全命中列表复制到每颗子弹。
- **include-in-reasoning：**所有移动、遮挡、弹体、tie、初始重叠、rect crossing、自交叠墙与性能任务。

### M4 — 权威模拟、命令、输入与触控状态

- **file：**`feicheng-shichao/game.js:1283-1576,2191-2216,2327-2621,3529-3637`。
- **Purpose：**float64 权威 hash、固定 tick、canonical command、键盘/摇杆合并、单摇杆 ownership 与 replay。
- **main symbols / exports：**`AuthorityHashWriter`、`staticMapAuthorityHash()`、`hashState()`、`FixedStepSimulation`、`InputRouter`、`touchUI`、`makeReplayScript()`、`runReplaySchedule()`、`runReplayMatrix()`。
- **timing / parent→child：**DOM handler → `InputRouter.key()/setStick()/queue()` → `pending` → 下一 tick `consume()` → `FixedStepSimulation.applyCommand()/step()` → `hashState()`。
- **pool / GC constraints：**当前 `step()` 每 tick `filter().slice().sort()`，`normalized()` 返回新对象，`consume()` 双重 filter；这不是零分配热路径。Phase 2 可保持正确性后用 tick buckets/标量归一化优化，不能为省 GC 改命令顺序。
- **include-in-reasoning：**输入 parity、开火 tick、reload tick、hash、30/60/120 调度、暂停/恢复、重开与丢帧。

### M5 — 压力弹体、动态导航样例与性能计数

- **file：**`feicheng-shichao/game.js:2488-2870`。
- **Purpose：**固定调度回放、`QueueProjectile()`、120 body + 50 projectile 压力场景、帧/更新/NaN/drop 计数。
- **main symbols / exports：**`QueueProjectile(pool,spec)`、`runStressFixture()`；只经 `__phase1Test` 间接调用。
- **timing / parent→child：**stress `update(tick)` → body BFS parent + `sweepAndSlide()` → projectile `prev→next` + static cast → range/wall release → refill。
- **pool / GC constraints：**压力路径会立即补足 50 弹体，不是正式武器池；`QueueProjectile()` 在容量拒绝前仍执行 `pool.seq=spec.seq`，正式开火必须在外层先完成容量/合法性 preflight，避免“未射击却消耗 shotSeq”。
- **include-in-reasoning：**对象池、120 cap、弹体 range、性能预算、事件计数；不得引用它证明目标/伤害已存在。

### M6 — 渲染、HUD、遥测、自动玩家与浏览器证据

- **file：**`feicheng-shichao/game.js:1638-1776,1869-2164,2907-2932,3024,3188,3442-3527`；`.planning/phases/01-random-city-core/phase1-browser-check.cjs:1-240`。
- **Purpose：**run reset、角色绘制、世界/HUD、host state、自动移动、测试 API、真实 Chrome 驱动模式。
- **main symbols / exports：**`resetForNewRun()`、`makeTestEntities()`、`drawCharacter()`、`renderHud()`、`gameState()`、`window.__autoplay`、`api.runAll()`、`api.runRestartSuite()`。
- **timing / parent→child：**rAF 完成模拟后只读 snapshot → render/host；`__autoplay` → `input.queueMove()`，不得直接写位置或战斗状态。
- **pool / GC constraints：**`gameState()` 当前 map/clone 只适合 10Hz 左右 host 发布，不应每实体每 tick 调；当前 `enemies` 来自 `testEntities` 而非 `simulation.entities`，Phase 2 必须改接真实只读快照并保留 fixture 标识语义。
- **include-in-reasoning：**HUD ammo/reload、存活/shots/hits/kills、正式敌人渲染、host clean、autoplay 找射界、导出 smoke 与旧断言更新。

## CONTRACTS

### C-01 — `FixedStepSimulation`：Phase 2 的唯一权威写入点

- **entry point：**`new FixedStepSimulation(options)` / `.reset(spawn,phase)` / `.step(commands)` / `.snapshot()`，`game.js:1355-1446`。
- **input：**`{tick,seq,action,a,b}`；当前 action 为 `start/pause/resume/restart/move`，seq 数值排序。
- **state：**现有 `tick,seq,phase,hero,moveX/Y,rng,entities,commandHistory`；新增 `enemies/projectiles/weapon/spawnRng/spawnSchedule/spawnCursor/enemyIdSeq/shotSeq/dynHash/combatCounters`。
- **return：**`.step()` 返回本 tick 完整权威 hash；`.snapshot()` 返回可序列化副本，不暴露可写内部引用。
- **time：**只有 `phase==='playing'` 推进英雄、敌人、武器、弹体与 spawn；当前实现即使 paused 也递增 `tick`，Phase 2 fixture 必须明确区分“模拟 tick 递增”与“战斗计时冻结”，不能补算 wall time。
- **errors：**非法 command 数值按现有规则归零；新 combat spec 的非有限数、负 radius/speed/range 必须拒绝并计 `invalidCombatEvents`，不得让 NaN 进 hash。
- **plan 实现指定：**每 playing tick 固定为：① seq 排序并应用命令；② 玩家 `sweepCircle`；③ 到期 spawn 与敌人移动；④ 重建动态索引；⑤ reload/cooldown 与目标获取/开火；⑥ 按 projectile 稳定顺序扫掠、伤害和死亡；⑦ 有界回收；⑧ `this.tick=nextTick` 后 hash。新弹体在生成 tick 从 `prev=muzzle` 前进一次，避免设备帧率决定首段长短。

### C-02 — `InputRouter` + 单 Pointer 注册：shared commanded axis

- **entry point：**`InputRouter.key():1491-1497`、`setStick():1507-1512`、`refreshMove():1498-1506`、`consume():1521-1525`；Canvas 监听在 `3564-3620`。
- **input：**键盘 `KeyboardEvent.code`；触控 `pointerId/clientX/clientY/pointerType`；输出统一 `{tick:simulation.tick+1,seq,action:'move',a,b}`。
- **state：**`heldCodes`、`pending`、`seq`、`lastMoveKey`、`stick{active,x,y}` 与 `touchUI.stickPointerId` 是不同职责，不是两个摇杆。
- **return：**输入方法返回 canonical command 或去重后的 `null`；任何 DOM 事件都不直接改 `hero.x/y`。
- **time：**事件只写下一 tick；同一 tick 多命令按 seq，最后 move 决定合成轴；暂停/失焦清零也走 command。
- **errors：**非主鼠标键忽略；capture 失败必须清 ownership + stick 并计 `captureErrors`，不能留下“active 但无 capture”的卡移动状态。
- **plan 实现指定：**保留唯一 `pointerdown/pointermove/up/cancel/lostpointercapture` 集合，并按现有架构只使用 Pointer Events：
  1. 单一 `pointerdown` 先进入 `pointerType==='touch'` 分支，执行 hit-test、claim ID、capture 和 `setStick`；随后 `return`。
  2. 再进入 `pointerType==='mouse'` 分支，只允许左键执行 title/start 等非摇杆动作，永远 `return` 前不调 `setStick`。这样即使 `touchUI.enabled` 因触屏笔记本为真，鼠标也不能抢摇杆；pen 默认不 claim stick。
  3. 不再平行注册 touchstart/mousedown；若 fixture 依次发 touch、mouse，第二个 mouse 不得覆盖 touch ID 或新增 move。
  4. 抽取一个私有 `clearStickOwnership(label,pointerId?)`：先保存旧 ID并置空，再条件 `hasPointerCapture()`/`releasePointerCapture()`，最后幂等 `setStick(nextTick,false,0,0)`。up/cancel/lostcapture 只清匹配 ID；blur/hidden/reset 用强制清理。后置 lostcapture 看见 null 不重复发命令。
  5. `clearInput():3551-3555` 与 `resetForNewRun():1701-1713` 都走上述清理；保留 `canvas.style.touchAction='none'`、坐标相对 bounding rect 和 `0.22R` deadzone/`0.72R` cap。

### C-03 — 静态几何：自交叠墙、rect crossing、ghost/非圆边界

- **entry point：**`GeometryService.sweepQuery()`、`castSegment()`、`hasLineOfSight()`；`game.js:184-342`。
- **input：**世界坐标、radius、delta 与同一 `map.obstacles`；障碍 `{id,obstacleId,x,y,w,h,collider:'aabb'}`。
- **state：**静态 grid 以 obstacles 数组 identity+length 建 cache，候选按 obstacle ID 排序；地图原地改内容不会自动失效，Phase 2 不得原地改墙。
- **return：**sweep 返回最早 contact/位置/cap；LOS 仅返回 boolean；没有 ghost 标志或非圆 body 分派。
- **time：**静态查询无 tick 状态；动态敌人位置不得写入静态 cache。
- **errors：**非有限几何不进入权威状态；初始重叠在 `sweepAndSlide` 中可取消整段 delta 并 `cap=true`，不能用 back-out 掩盖。
- **plan 实现指定：**自交叠墙不合并、不按坐标去重，取最早 `t`，同 `t` 以稳定 obstacle ID；rect crossing 继续用 slab enter/exit。Phase 2 不引入 ghost 或非圆权威 body：敌人普通半径 16，英雄 16；若旧 fixture 传 `ghost`、缺 radius 或 rect body，应明确拒绝/单列测试，不静默套用 circle sweep。`moveBody` 若被 planner 用作名字，只是上述 circle sweep 的私有委托，不是现有函数。

### C-04 — `spawnEnemy`（待新增）：确定性候选、固定 FOV 证据与 120 cap

- **entry point：**建议在 `FixedStepSimulation` 前定义私有 `spawnEnemy(simulation,spawnRequest)`，由 tick 内 spawn schedule 调用；不是现有 API。
- **input：**`{spawnTick,candidateOrdinal,kind:'normal'}`；候选来自 `clearanceGrid(map,16)` + `bfs(...).visited` + `circleFree`（现成构造样例 `2683-2694`）。
- **state：**独立 `spawnRng = PRNG(mix32(runSeed ^ tagHash('combat-spawn')))`；有界 `spawnSchedule`、`spawnCursor`、`enemyIdSeq`；`MAX_ENEMIES=120` 只限权威敌人 body，弹体另算。
- **return：**成功返回稳定 enemy 并追加到 `enemies` 尾部；cap/非法候选/重复 schedule ordinal 返回 `null` 并计具体原因。容量和所有验证通过后才执行 `++enemyIdSeq`，拒绝不消耗 ID。
- **time：**只在 `spawnTick===nextTick` 且 playing 时生成；无合法候选则延后 cursor，不在随机点强刷。`prevX/prevY` 初始化为出生点，避免首 tick 相对运动假命中。
- **errors：**非 circle-free、非 normal reachable、距英雄出生点 `<576`、世界越界、非有限坐标均拒绝；cap 满计 `spawnCapRejected`，不覆盖旧实体。
- **plan 实现指定：**
  - 训练编制可用固定有界 roster（Agent-discretion 起始建议 12 个、每 30 tick 一个），不引入八波/预算导演；120 是硬上限和 stress 规模，不代表一次正式烟测必须满 120。
  - 固定 FOV 只用于可复现可见性分类/选种：以逻辑 `1280×720`、zoom 1、`map.spawnFacing` 建固定坐标架，记录 `fovVisible` 与 screen bounds；不得使用 WeChat/TapTap CSS 尺寸改变出生合法性。若要求屏外生成，也须用同一固定 FOV 判定并单列反例。
  - D-09 的合法生成规则仍是 circle-free + normal reachable + 距出生点至少 576；FOV 不得暗改为另一套随机生成器。
  - 初始合法距离 576 大于 `rifleRange=560`，所以“出生即自动开枪”不是合法默认断言。测试夹具可显式放近敌；正式 smoke 则由 `__autoplay` 用真实 move 接近到射界。

### C-05 — `TargetAcquisition`（待新增）：最近可见、无黏性、稳定 ID

- **entry point：**`acquireTarget(simulation)`，只在允许射击前调用；对应 D-04，当前不存在。
- **input：**英雄中心、weapon muzzle、`enemies` 稳定数组、560 range、同一 `map.obstacles`。
- **state：**只返回本 tick 结果；不保存跨 tick sticky target。派生 `targetId` 可用于遥测，但不能 override 下一次重新获取。
- **return：**存活最近可见 enemy 或 `null`；同时可复用标量 `aimHeading/muzzleX/muzzleY`，不要每候选创建 vector。
- **time：**英雄/敌人移动完成后、shot event 前；死亡或 `hp<=0` 立即排除。
- **errors：**非有限坐标、非法 radius 的目标跳过并计 `invalidTargetEvents`；muzzle 被墙挡时返回 `null`，不忽略第一堵墙。
- **plan 实现指定：**最多 120 个敌人，直接稳定数组枚举比每发重建 hash 更简单且符合 D-04：以 hero-center 到 target-center 的 `d2<=560*560` 筛射程，以 muzzle 到 target-center 的 `hasLineOfSight` 筛墙；用 `d2` 比较最近，精确 `d2` 相等以 ID 的普通 `<` 字典序决胜（不用 localeCompare）。找到最近被挡者不能提前停火，必须继续找其他可见者。静态 hit 与目标同时位于边界时，`hasLineOfSight` 返回 false 即不可选。

### C-06 — 自动步枪、弹匣与 reload（待新增）

- **entry point：**`stepWeapon(simulation)` → `acquireTarget()` → `tryFire()`；消费 C-05，输出 C-07 的 shot event/projectile spec。
- **input：**`rifleRange=560`、`fireIntervalTicks=8`、`projectileSpeed=900`、`projectileRange=620`、`damage=25`、`magazineSize=24`、`reloadTicks=96`（D-07 起始调校）。
- **state：**`ammoInMagazine=24`、`reloading=false`、`reloadEndTick=0`、`nextFireTick=1`、`shotSeq=0`、`aimHeading`；`reserveAmmo=Infinity` 仅作语义，不把 Infinity 写入 hash。
- **return：**合法时产生一个 `kind:'shot'` event 和一个弹体；否则无事件、无 ammo 变化。
- **time：**成功 shot 于 tick T 后 `nextFireTick=T+8`；第 24 发后同 tick 设 `reloadEndTick=T+96`。在第 `reloadEndTick` 先完成 reload 至 24，再允许获取目标/开火；T+1 到 T+95 是完整 tick 间隔中的 95 个禁射 tick，T 到 T+96 是 96 个 playing-step 间隔。必须在计划/验证中用明确的开始、中间、完成 tick 证明“96 tick”，不能用自然语言双计边界。无目标也推进 reload；pause/非 playing 不推进。
- **errors：**弹体池满、非法 muzzle/dir、重复 shotSeq 都不是成功 shot：不扣 ammo、不推进 shotSeq/nextFireTick，分别计数；下一 playing tick 可重试。
- **plan 实现指定：**每次允许射击都重新选敌；只有实际创建 projectile 并 push `shot` event 才 `ammoInMagazine-=1`、`shots+=1`、分配 `shotSeq`。空按/无目标/墙后目标零耗弹。reload 不重复触发，不用 finite reserve 字段。`aimHeading=atan2(targetY-muzzleY,targetX-muzzleX)`，与移动 heading 分离并纳入 hash。

### C-07 — 动态索引、`segmentCircleEntrance` 与 pooled projectile（待新增正式路径）

- **entry point：**`rebuildDynamicHash()` → `stepProjectiles()` → 私有 `segmentCircleEntrance()` → `applyDamage()`；复用 `QueueProjectile` 的数据形状，不复用其“只撞墙”的结算。
- **input：**每颗 `{id,shotSeq,spawnTick,prevX,prevY,x,y,dirX,dirY,speed=900,range=620,damage=25,active}`；敌人需保存本 tick `prevX/prevY` 与当前 `x/y`。
- **state：**建议 `dynHash` 为 reset 时创建的固定桶数组（256 cell，20×15=300 buckets），每桶 `[]` 复用；另配 `targetCandidates=[]`、`hitCandidates=[]`、`seenStamp[]`。这些是派生状态，不进权威位置。
- **return：**每颗弹体最早一个 wall/enemy hit 或 range expiry；伤害只经 combat event 结算一次。
- **time：**每 tick 敌人移动完后按稳定 enemy index 将 alive circle 覆盖格插入 dynHash；每颗弹体只扫本 tick segment，之后清桶长度，不逐帧重建 bucket 数组。
- **errors：**`QueueProjectile` 当前在满池时仍写 seq（`2636-2638`），正式 wrapper 必须先查容量；非法数值、重复 `shotSeq`、初始重叠、wall hit、range expiry 分别计数。
- **plan 实现指定：**
  1. `remaining=range-travelled`，`stepLength=min(speed*FIXED_DT,remaining)`，由 prev + normalized dir × stepLength 得 next；零长度 segment 不制造新命中。
  2. 用静态 `sweepQuery(prev,next,radius=0)` 取最早墙，push `{kind:'wall',t,stableId:obstacleId}` 到复用 `hitCandidates`。
  3. dynHash 只提供 pair candidates；按稳定 enemy index 排序/去重后对每一对计算**相对运动**线段：`A=(p.prev-e.prev)`，`B=(p.next-e.current)`，圆心 `(0,0)`、半径 enemy.radius。`segmentCircleEntrance(A,B,r)` 只在这里和对应 unit fixture 中调用，命中 push `{kind:'enemy',t,stableId:enemy.id,enemyIndex}`；它不是独立 sweep/export API。
  4. 数值 helper：令 `d=B-A`、`f=A`、`a=d·d`、`c=f·f-r²`；`c<=0` 返回入口 `t=0` 并计 initial overlap；否则 `a<=0`、判别式 `<0` 或入口不在 `[0,1]` 返回 `Infinity`，否则返回较小根 `(-b-sqrt(discriminant))/(2a)`。所有输入先验有限数。
  5. hits 按局部 `t` 升序；**精确同 `t` 时 wall 先于 enemy**，再按 stable ID 字典序。不要先做敌人伤害再补墙，也不要用位置量化制造 tie。首 hit 为墙则弹体失效、零伤害；首 hit 为存活敌人才产生 damage，后续同 tick 弹体看见 `hp<=0` 不得再伤。
  6. 无 hit 时提交 next 和 travelled；`travelled===range` 发 range-expiry 并回收。任何 hit 的飞行距离为 `stepLength*t`，不能 teleport 到终点再回退。
  7. projectile 以稳定 ID/创建顺序遍历，inactive 采用保序 compaction；禁止 swap-remove 改变后续命中与 hash。

### C-08 — `shot` 扩展为可判别 destructive/combat events

- **entry point：**`tryFire()`、`stepProjectiles()`、`applyDamage()` 只向本 tick 有界事件队列追加；renderer/telemetry 读取结果。
- **input / discriminant：**纯 JS + JSDoc，建议下列 `kind` 判别，而不是一个字段松散的 `shot` 对象：
  - `{kind:'shot',tick,shotSeq,projectileId,shooterId:'hero',targetId,x,y,dirX,dirY}`：唯一扣弹/ shots 计数点。
  - `{kind:'hit',tick,shotSeq,projectileId,targetId,t,damage,hpAfter}`：唯一 hits/HP 变化点。
  - `{kind:'kill',tick,shotSeq,targetId}`：仅 HP 从 `>0` 到 `<=0` 时一次，唯一 kills 计数点。
  - `{kind:'projectile-end',tick,shotSeq,projectileId,reason:'wall'|'range'|'invalid',t,stableId?}`：销毁原因与反例计数。
- **state：**事件顺序即权威结算顺序；表现粒子/声音另消费复制或只读视图，不能反向改状态。
- **return：**每 tick snapshot 暴露累计 `shots/hits/kills` 与有界近期事件，不返回可写队列。
- **time：**同 tick 按 projectile 顺序及 hit `(t,wall-first,ID)`；shot 先于其 projectile-end/hit/kill。
- **errors：**重复 shotSeq、重复 kill、未知 target 均计错误且不重复计数；invalid event 不进入 renderer。
- **plan 实现指定：**`hashState` 纳入武器、enemy/projectile 关键字段、事件累计计数、spawn/shot ID cursor 与 spawnRng；近期事件队列有固定上限，长期证据靠累计计数与 checkpoint，不靠无限日志。

### C-09 — hash、replay 与真实输入/direct-command 可比 fixture

- **entry point：**现有 `hashState():1328-1348`、`runReplaySchedule():2523-2551`、`runReplayMatrix():2553-2620`；新增隔离 `window.__phase2Test`，仅 `#test`。
- **input：**固定 map/seed、明确初始 combat fixture、canonical command script、30/60/120 tick schedule。
- **state：**direct lane 用独立 `FixedStepSimulation`；real-input lane 用同一初始 map/state + 真实 `InputRouter`/DOM handlers，不能用另一套物理常量。
- **return：**`runCombatFixtures()`、`runInputParity()`、`runAll()`、只读 combat snapshot；报告实际命令流、逐 checkpoint hash、首差异 tick/字段。
- **time：**按 tick bucket 提供命令，避免 `simulateCommands():2191-2201` 每 tick 扫全历史；真实 lane 用 test-only 有界 step pump，禁止与后台 rAF 同时推进。
- **errors：**命令缺 tick/seq、NaN、未 await async `runAll`、生产页暴露测试 API都判失败，不写预填 PASS。
- **plan 实现指定：**
  1. **direct replay：**direct 脚本含明确 `(tick,seq,action,a,b)`；real lane 先按指定 tick 发真实 KeyboardEvent/PointerEvent，记录实际 canonical commands，再用该记录直接重放，要求所有 checkpoint 完整 hash 相同。
  2. **设备轴 parity：**另比较键盘/触控在关键时刻的 `(a,b)`、hero 位置/速度和碰撞计数；touch down 可能合法产生额外 zero-move command，不能为凑相同 seq 而删事件。需要跨设备同完整 hash 时，direct 脚本必须包含该设备实际 zero-move/seq。
  3. **触控反例：**先发 touch claim，再发 mouse，断言 mouse 不覆盖 pointerId；up/cancel/lostcapture/blur/hidden/restart 后 stick false、axis 0、ownership null、capture 释放。
  4. **combat 正反例：**近而墙后/远而可见/等距 ID、死亡/出界、无目标停火、无目标 reload、高速先墙后敌、先敌后墙、初始重叠、range expiry、cap/非法数值；同 fixture 在桌面、WeChat、TapTap 参数下 hash 一致。

### C-10 — reset、渲染、host 与 `__autoplay`

- **entry point：**`resetForNewRun():1701-1713`、`renderHud():1966-2098`、`gameState():2100-2128`、`window.__autoplay:2138-2164`。
- **input：**只读权威 simulation、地图与 renderState；autoplay 只读 snapshot。
- **state：**重开清 enemies/projectiles/weapon/target/events/spawn cursor/ID seq/spawnRng/dynHash，并重置 `autopilotIndex`；旧 pointer capture 和 input 一并清理。
- **return：**host 增加 `ammoInMagazine/magazineSize/reloading/reloadTicksRemaining/aliveEnemies/shots/hits/kills`；enemy snapshot 含真实 id/kind/hp/alive/x/y/radius。
- **time：**HUD/host 读取已结算 tick；autoplay 在下一 tick 只发 move/start/restart 等正常命令。
- **errors：**`gameState():2112` 当前读 `testEntities`，旧 `runRestartSuite():3458` 和 host 断言 `3024/3188` 期待 phantom fixture pair；正式训练敌人不能标 `fixture=true` 来糊弄旧断言，应把断言改为“正式敌人属于本 run、ID 不跨 run、重开后计数/ID cursor 符合 fixture 约定”。
- **plan 实现指定：**`drawCharacter` 复用同一代码源；弹迹只读 projectile/event；开场删除“本切片无射击”。autopilot 先依据真实 distance+LOS 选移动方向寻找射界，不能发 shot、设 HP、传 target 或 teleport。固定 seed smoke 选择已由 fixture 证明可在短窗口到达射界的候选；测试专用近敌 fixture 与正式生产生成严格分开。

### C-11 — 浏览器/Node 证据链：哪些能复用，哪些必须新写

- **entry point：**`.planning/phases/01-random-city-core/phase1-browser-check.cjs` 是真实 Playwright/system-Chrome 驱动模板；新增 `phase2-browser-check.cjs`。
- **input：**默认 project 必须由 `__dirname` 推导当前 worktree：`path.resolve(__dirname,'../../../feicheng-shichao')`；报告写 `02-combat-test-results.json`、`02-input-test-results.json`、`02-official-*.json`。
- **state：**保留 pageerror/console error/external request/viewport/screenshot/build-current/export-current 字段；`await page.evaluate(() => window.__phase2Test.runAll(...))` 必须真正 await。
- **return：**真实生成 JSON/截图；本轮 PATTERNS 不生成这些结果。
- **time：**短 smoke 只证明切片，不冒充八波完整通关；官方 build/playtest/export 在实现后另跑。
- **errors：**旧 `smoke.cjs:17-22` 调 async `runAll()` 未 await，且 `:5,11` 指向主目录；`probe-api.cjs:5` 指向主目录源码；`probe-built.cjs` 是 1134 行旧 standalone generation module。三者均不是当前 worktree Phase 2 运行证据。
- **plan 实现指定：**复用 `phase1-browser-check.cjs` 的 driver 结构而非上述临时 smoke 的错误路径；新报告保留 Phase 1 G-12/G-13，不覆盖旧 VERIFICATION，不改宽 FPS/frame-time 阈值。

## ANTIPATTERNS

| 陷阱 | 当前证据 | 必须采用 |
|---|---|---|
| 从旧 summary 复制 50Hz、`VARS`、`moveBody`、`dynHash=[]` | 当前 `game.js` 无这些同名实现，fixedHz=60 | 以本文件行号和当前源码为准；新名字标“待新增” |
| 新建 `src/`、模块 import、第二套运行时 | worktree 无 `src/`，项目要求单 classic `game.js` | 在 IIFE 内分区，JSDoc 定契约 |
| 再注册 touch + mouse 两套事件 | 当前已是统一 Pointer Events | 单 pointer 集合；touch 分支先 return，mouse 永不驱动 stick |
| 把 `touchUI` 与 `input.stick` 当双摇杆 | 一个是 UI/ownership，一个是命令轴状态 | 保持一个左摇杆，禁止双摇杆/手动开火 |
| capture 失败后仍保留 active ownership | `3576-3578` 当前 catch 仅 log | 清 ID/axis 并计数；所有 lostcapture/blur/reset 走统一 clean |
| LOS 只找全图最近或最近被挡即停火 | D-04 要求候选中最近且可见 | 全稳定列表继续枚举，range + muzzle LOS + ID tie |
| 把 `hasLineOfSight` 当动态 circle cast | `281` 只是零半径静态 segment boolean | 新增相对运动 segment-circle pair test，并同 t 比墙 |
| 先伤敌再检查墙/先传送再 back-out | 违反 D-06 | 同 segment 最早 hit，精确同 t 墙优先 |
| 把 `segmentCircleEntrance` 做成另一套公共 sweep | 当前无此 API，静态几何已统一 | 只在 projectile tick pair loop 与对应数值 fixture 使用 |
| 弹体池满仍消耗 seq/ammo | `QueueProjectile` 满池前已写 `pool.seq` | preflight 后才分配 ID、发 shot、扣 ammo |
| 用数组 index/swap-remove 当实体身份 | target/hit 顺序会随死亡变化 | 稳定 ID + 保序 compaction；ID 只在成功创建时递增 |
| 用 localeCompare 或渲染排序决胜 | locale/绘制顺序不应改变权威结果 | 普通字符串 `<` ID tie，命中按 `(t,wall-first,ID)` |
| 把派生 dynHash/FOV/相机写入权威位置 | 架构只允许派生查询 | 权威位置唯一，索引每 tick 重建，FOV 用固定逻辑视口 |
| 为让 smoke 有目标而放宽正式 576 安全距离 | 560 range 与 576 spawn 存在合理间隔 | 单测显式近敌；正式 smoke 真实移动进入射界 |
| 把压力夹具 120 bodies 当正式 spawn/伤害通过 | `runStressFixture` 只测性能与静态弹体 | 新 combat fixtures + 正式生成/cap 证据分别报告 |
| 直接改 `gameState` 返回内部对象供测试赋值 | 会绕过命令/事件 | snapshot 只读副本；测试经 DOM/命令，伤害经真实弹体 |
| 用主目录临时 probe 结果证明 worktree | `smoke/probe-api/probe-built` 均有旧路径或旧实现 | 新 driver 从 `__dirname` 定位当前 worktree，build-current 再校验 |
| 删除旧 G-12/G-13 或把 60 秒 smoke 当全流程 | 旧证据仍有未闭合性能项 | 原样继承、复验并单独报告，不预填 clean |

## 计划拆分建议（只描述依赖，不代表已执行）

1. **输入与权威基座：**先补 pointer 分支/capture clean、combat state/reset/hash；跑既有 movement/replay 风格的静态 fixture。
2. **生成与目标：**实现候选表、spawn schedule/cap、稳定 ID、目标获取与武器/reload；先证明无弹体时的选敌/停火/换弹。
3. **弹体与伤害：**实现 dynHash、相对 segment-circle、static-first hit、可判别 events 和对象池，再接通 HUD/host/render。
4. **双端与证据：**接通真实 autoplay、隔离 `__phase2Test` 和新 browser driver，最后执行当前源码的 syntax、工坊 build/playtest/export 与继承性能复验。

## PATTERNS MAPPED

- **Files mapped: 20**
- `.planning/PROJECT.md`
- `.planning/ROADMAP.md`
- `.planning/REQUIREMENTS.md`
- `.planning/STATE.md`
- `.planning/research/ARCHITECTURE.md`
- `.planning/phases/02-combat-slice/02-CONTEXT.md`
- `.planning/phases/02-combat-slice/02-PLANNING-EVIDENCE.md`
- `.planning/phases/01-random-city-core/01-CONTEXT.md`
- `.planning/phases/01-random-city-core/01-PATTERNS.md`
- `.planning/phases/01-random-city-core/01-01-PLAN.md`
- `.planning/phases/01-random-city-core/01-02-PLAN.md`
- `.planning/phases/01-random-city-core/01-03-PLAN.md`
- `.planning/phases/01-random-city-core/01-03-SUMMARY.md`
- `.planning/phases/01-random-city-core/01-VERIFICATION.md`
- `.planning/phases/01-random-city-core/phase1-browser-check.cjs`
- `.planning/phases/01-random-city-core/smoke.cjs`
- `.planning/phases/01-random-city-core/probe-built.cjs`
- `.planning/phases/01-random-city-core/probe-api.cjs`
- `feicheng-shichao/game.js`
- `feicheng-shichao/game.json`

**Blockers: 0（静态映射无开放阻塞）。**

**Inherited verification debts（不是本规划新增的 checker blocker/warning）：**
- `G-12`：Phase 1 Round 6 TapTap 较长负载 min FPS `27/29/27 <30`，当前规划轮未复验，不能宣称已关闭，必须作为未来验收条件。
- `G-13`：`01-VERIFICATION.md:41,78,151-158,252` 的 frame watchdog `maxFrameMs=665.4000000059605`，高于既有 **500ms** 门；无 acceleration/parity 结论，不能降阈值或宣称已关闭。这里不得改写为其他项目的 160ms 目标。

**New mapping warnings: 0。**

**本轮执行状态：**仅完成源码/证据静态映射与本文写入；未执行实现、测试、build、playtest、export 或 git commit。
