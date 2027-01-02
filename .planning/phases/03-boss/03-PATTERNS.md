# Phase 3: 八波成长与 Boss 闭环 - Pattern Map

**Mapped:** 2027-01-01
**Files analyzed:** 3
**Analogs found:** 3 / 3（全部来自本仓库既有 `game.js` 与 Phase 1/2 验证驱动；无外部依赖引入）
**Scope:** 单文件 classic-script 增量扩展；不新建工程结构、不引入模块系统、不改构建链。

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `feicheng-shichao/game.js` | controller + model + service + component + utility（同一 IIFE 内分区） | event-driven（输入）+ transform（模拟）+ batch（渲染） | 自身 Phase 2 版本 `4d9901c4…`（`game.js:1332-2130` 战斗/敌人/重置内核） | **exact**：同文件同语言同结构，只做增量扩展 |
| `feicheng-shichao/dist/index.html` | generated artifact | file-I/O（工坊构建输出） | 自身历史构建产物 | **no-write**：只由 `game_studio_build` 生成，本阶段计划不改、不手拼 |
| `.planning/phases/03-boss/03-*` 与测试证据 JSON | test / evidence | batch + file-I/O | `.planning/phases/02-combat-slice/02-*-test-results.json`、`phase2-browser-check.cjs` | **strong**：沿用同一"真实 Chrome + JSON 落盘 + ok/counters/firstFailure/traces"形状 |

## Pattern Assignments

### 1. 固定步模拟与相位（`game.js:1431-1457`）— 采用

```js
step(commands = []) {
  const nextTick = this.tick + 1;
  const ordered = commands.filter(c => c.tick === nextTick).slice().sort((a, b) => a.seq - b.seq);
  for (const command of ordered) this.applyCommand(command);   // 相位在此迁移
  if (this.phase === 'playing') { this.moveHero(); stepTrainees(this); advanceCombat(this); }
  this.tick = nextTick;
  this.lastReplayHash = combatHash(this);
  return this.lastReplayHash;
}
```

**采用**：`playing` 分支内按固定顺序插入 `stepWaves → stepEnemiesByKind → stepBoss → resolveProgress`；非 `playing` 分支只推进 (不推进世界)。
**扩展**：`if (this.phase === 'playing')` 改为 `switch` 派发；`rest/levelup/paused/victory/defeat` 全部走"世界冻结、仅相位计时/输入消费"分支。
**不采用**：任何基于 `dt` 的浮点累加时长（时长必须能被 60Hz tick 整除并进 hash）。

### 2. 命令入口（`game.js:1405-1430`）— 采用

现有 `applyCommand` 是**唯一**权威命令入口（`start/pause/resume/restart/move`），未知 action 静默忽略并记入 `commandHistory`。

**采用**：新增 `pickUpgrade`（`a = 0|1|2`）与 `restartRun`；两者只在合法相位生效（`levelup` / `victory|defeat`），不会让 `start` 逃出冻结态。
**不采用**：直接给 `simulation.enemies` / `simulation.phase` 赋值的"测试捷径"、或让 UI 点击绕过命令队列。

### 3. 确定性随机（`game.js:63,79,114`）— 采用

```js
class PRNG { ... fork(tag) { return new PRNG(mix32(this.s[0] ^ tagHash(String(tag)))); } }
```

**采用**：每个新随机域用 `sim.rng.fork('<domain>:<n>')`：`'wave:3'`、`'spawn:3:17'`、`'drop:412'`、`'upgrade:5'`、`'summon:2'`。`fork` 不改父流状态 → 增加一个随机域不改变既有域的序列。
**不采用**：全局 `Math.random()`、按 `Date.now()` 播种、或在渲染层调用 rng。

### 4. 预检零副作用拒绝（`game.js:1862-1878`）— 采用

`advanceCombat` 在写入任何状态前累计 `rejections{capacity,nonfinite,duplicate,overflow}` 并整发拒绝。

**采用**：多发弹在同一个 preflight 里检查 `projectilesPerShot` 个空槽；任一不足则整发拒绝（`capacity += 1`），不产生部分弹丸。敌方弹丸池占用单列 `MAX_ENEMY_PROJECTILES`，不得让玩家射击因敌弹满池而静默失败——池满时记 `rejections.enemyCapacity`。
**不采用**：边发射边分配、半发成功、或"少发几颗但算命中"。

### 5. 几何服务唯一入口（`game.js:284-331`）— 采用

```js
castSegment(x, y, dx, dy, obstacles)        // 线段→最近障碍
hasLineOfSight(ax, ay, bx, by, obstacles)   // 线段无障碍
sweepCircle(x, y, radius, dx, dy, obstacles, maxContacts = 3)  // 圆扫掠+滑动
```

**采用**：Boss 冲撞用 `sweepCircle`；范围攻击用 `hasLineOfSight`；敌方弹丸用 `castSegment`；召唤点用 `circleFree` + `clearanceGrid` 可达性。全部走同一障碍几何（`map.obstacles`，稳定 AABB ID）。
**不采用**：为 Boss 单开一套碰撞、用包围盒近似圆形扫掠、或让预警范围与实际判定用两套半径。

### 6. 敌人移动与分离（`game.js:1973-2072`）— 采用

```js
nav.grid = MapValidator.clearanceGrid(sim.map, HERO_RADIUS);
// 每敌人：BFS 目标 → sweepCircle 推进 → 英雄分离 0.01 → 两两分离 → indexDynamicEnemies
```

**采用**：在既有循环内按 `kind` 覆写 `speed/radius/knockbackImmune`；runner 的 `dashTicksRemaining` 与 spitter 的 `keepDistance` 在同一 `switch(kind)` 内决策**期望速度向量**，移动与碰撞仍统一交给 `sweepCircle`。
**不采用**：为四类敌人各写一份移动循环、为 heavy 跳过 body separation、或让 spitter 穿墙后退。

### 7. 弹体推进与命中（`game.js:1907-1971`）— 扩展

现有：broad phase（`dynamicCellSize:64`）→ `castSegment` 墙体 → 扫掠圆命中 → `hp -= damage` → `alive=false/deadTick/kills++`。

**扩展点**：
- 墙体命中：`bounceRemaining > 0` 时按撞击点相对 AABB 面法线反射并 `bounceRemaining -= 1`，否则 `active = false`；
- 敌人命中：先查 `hitIds`（已命中则不结算，继续飞），否则结算伤害、`hitIds.add(id)`、`pierceRemaining > 0 ? 继续飞 : active = false`；
- 英雄命中（`owner:'enemy'`）：调 `damageHero(sim, p.damage, p.sourceId)` 后 `active = false`；
- 击杀一律走 `killEnemy(sim, e, 'projectile')`（替换 `game.js:1965` 的内联 `alive=false`）。

**不采用**：为穿透/弹射单开第二个弹体数组、用 `Set` 以外的结构记录已命中且不入 hash、或在 `renderWorld` 里做命中判定。

### 8. 全量重置（`game.js:2077-2130`）— 采用

```js
function resetForNewRun(map, phase) {
  const oldStickPointerId = touchUI.stickPointerId;
  if (oldStickPointerId !== null) touchUI.log('restart-owner-release', oldStickPointerId);
  touchUI.stickPointerId = null; touchUI.captureOwner = null;
  simulation = new FixedStepSimulation({ map, runSeed: runController.runSeed, phase });
  ...
}
```

**采用**：所有 Phase 3 新字段的初始化写在 `FixedStepSimulation` 构造/`reset()` 内，这样 `resetForNewRun` 自动获得清零语义；`resetForNewRun` 只额外补 `touchUI` 释放与相机/输入重置。
**不采用**：在 `newRun()` 里逐个 `sim.xxx = 0` 手工清理（漏字段必然发生），或在 `reset()` 之外再造一个 `resetRunState()`。

### 9. 对外状态与测试钩子（`game.js:2647-2696,2762`）— 扩展

`gameState()` 是宿主与证据驱动的**唯一**读接口；`__autoplay` 只允许 queue move/start（`violation()` 会记录越权）；`__renderSlots` 按 `kind` 出图。

**采用**：`gameState()` **只追加**字段（`wave/kills/xp/level/pendingLevelUps/upgrades/boss/pickups/phaseTimers/result/heroHp/maxHp`），不重命名既有键（Phase 2 断言依赖 `ammoInMagazine`、`reloadTicksRemaining`、`reloadCount`、`legalTargetId`、`weaponRejections`、`replayHash`）。
`__phase3Test` 仅 `#test` 注册，普通 URL 下 `undefined`。
**不采用**：把内部 `Set`/`Map`/函数引用塞进 `gameState()`（不可 JSON、破坏宿主 postMessage）。

### 10. 证据驱动（`phase2-browser-check.cjs` / `phase2-final-driver.cjs`）— 采用形状

Phase 2 的驱动是"真实 Chrome + 分组 suite + 每项 `{ok, counters, firstFailure, traces, history}` + 落盘 JSON"。

**采用**：新建 `phase3-browser-check.cjs`（`--suite waves|boss|progress|survival|regression|all`），每组产出 `03-wave-test-results.json` / `03-boss-test-results.json` / `03-progress-test-results.json` / `03-survival-test-results.json`。历史失败逐字保留、门槛不放宽。
**不采用**：把浏览器证据写成 Node 单元测试冒充、或用截图代替数值断言。

## CLAUDE-style Quick Summary

- 一切增量都落在**同一个** `feicheng-shichao/game.js` 的既有分区：常量 → PRNG → Geometry → Map → Simulation → Combat → Enemies → Reset → Render → Host hooks。
- 相位迁移只有一个出口 `setPhase(sim, next)`；命令只有一个入口 `applyCommand`；击杀只有一个出口 `killEnemy`；英雄受伤只有一个入口 `damageHero`；随机只有一个源 `sim.rng.fork`；几何只有一套 `GeometryService`。
- 新状态全部在 `FixedStepSimulation.reset()` 初始化 → 重开自动干净。
- 所有新权威字段进 `combatHash`；渲染/GUI 不进。
- 证据只认真实 Chrome 跑出来的 JSON。

*Phase: 03-八波成长与 Boss 闭环*
*Mapped: 2027-01-01*
