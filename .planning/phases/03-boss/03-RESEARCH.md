# Phase 3 Research: 八波成长与 Boss 闭环

**Phase:** 03-boss
**Researched:** 2027-01-01
**Confidence:** **High**（基线源码锚点、冻结常量、状态机与哈希结构均逐行取自本机源码）；**Medium**（波次数值预算、总时长 8–10 分钟、Boss 血量与 DPS 配比、掉落率）
**Research mode:** generic-agent workaround（`gsd-phase-researcher` 的 typed runtime 入口在当前 harness 不可调用；按同一证据门与文件证据手工执行，不伪称 typed agent）
**Sources tier:** 本地源码/规划产物为第一优先；无外部资料参与本阶段技术结论。
**Evidence base:**
- `.planning/phases/03-boss/03-CONTEXT.md`（D-01..D-33，locked）
- `.planning/REQUIREMENTS.md`（ENEMY-01..05 / WAVE-01..03 / PROG-01..06 / SURV-01..04）
- `.planning/ROADMAP.md` Phase 3 goal / success criteria / verification
- **真实基线源码**：`D:\Personal\game\.worktrees\phase2-combat\feicheng-shichao\game.js`（289,745 B，SHA-256 `4d9901c493ef64347af1b5ce86fef6367bf2ac264af5cc308e7fe27b6a839182`，4783 行）
- `.planning/phases/02-combat-slice/02-01-SUMMARY.md`、`02-02-SUMMARY.md`、`02-03-SUMMARY.md`

---

## 0. 基线事实纠偏（规划必须优先采用）

| 假设 | 源码/仓库事实 | 对本阶段的动作 |
|---|---|---|
| 本 worktree 的 `feicheng-shichao/game.js` 是 Phase 3 起点 | **不是**。`D:\Personal\game\.worktrees\phase3-waves\feicheng-shichao\game.js` 为 200,450 B / SHA-256 `b6e8394785701aff40d2b5709bff887ec305d30a87de3f994b786ad21fcdb729`，来自 `0726c2b feat: sync zombie tide project`，**缺少** Phase 2 的自动战斗、换弹、输入 parity | 03-01 的 tracer 必须先把基线对齐到 `4d9901c4…`（Phase 2 收尾版）；见 03-01 Task 1 第一步与 `read_first`。**待 02-03 收尾复核**：若 Phase 2 在 `feat/phase2-combat` 上追加提交，以该分支 tip 的 `game.js` 哈希为准并回写本节 |
| 02-03 尚未完成 | **已完成**：`02-03-SUMMARY.md` 记录 source 289,745 B / `4d9901c4…`、dist `3a09306d94d4…`、三端 15 s playtest clean、export 303,822 B | 依赖 Phase 2 收尾结论的接口（`__phase2Test.runAll` 聚合、官方 build/playtest 通道）在 PLAN 中仍标「待 02-03 收尾复核」，因为 Phase 3 实现发生在另一分支，需在执行时重跑而非复用旧证据 |
| `damageHero` 已存在 | **不存在**。英雄受伤目前无统一入口；`stepProjectiles` 只对敌结算（`game.js:1962-1965`） | Phase 3 新增唯一入口 `damageHero(sim, amount, source)`，所有近战/喷吐/Boss 伤害都必须走它 |
| 敌人有 `kind` 分类表 | 只有 `kind:'enemy'`（`game.js:1799`）与渲染时 `entity.kind\|\|'enemy'`（`game.js:2661`） | 新增 `ENEMY_TYPES` 表与 `kind ∈ {walker,runner,heavy,spitter,boss}`；`summoned:true` 标记召唤物 |
| `setPhase` 存在 | **不存在**。当前 phase 迁移散在 `applyCommand`（`game.js:1405-1427`）与构造函数；取值只有 `title/playing/paused` | 新增 `setPhase(sim, next)` 单一迁移函数 + 合法迁移表；`rest/levelup/victory/defeat` 四个新取值 |
| 弹体只有玩家一条线 | 弹体写死 `shooterId:'hero'`、`damage:COMBAT_RULES.damage`（`game.js:1877`） | 弹体需带 `owner/sourceKind/damage/pierceRemaining/bounceRemaining/hitIds`；敌方弹丸走同一 `sim.projectiles` 池与同一墙体 cast |

---

## 1. User Constraints（来自 CONTEXT.md，locked）

<user_constraints>
`USER AUTHORITY` 优先级最高，本研究不重开任何已定决策，只把它们翻译成可执行技术设计。

### Locked Decisions
- **D-01/D-02/D-03/D-04/D-05/D-06**：四类敌人以 `kind` 区分，数值集中在 `Object.freeze` 的 `ENEMY_TYPES`；统一 `killEnemy(sim, enemy, source)` 单一击杀入口。
- **D-07..D-11**：第 8 波生成 Boss，三能力 `charge/slam/summon` 状态机，每能力前有 `warnTicks` 预警，冲撞走 `sweepCircle` 撞墙即停，范围攻击以 `hasLineOfSight` 决定是否生效，召唤上限 `MAX_SUMMONS`，Boss 死亡才允许 `victory`。
- **D-12..D-15**：`WAVE_TABLE[1..8]`、8 波 5 秒休整（300 ticks @60Hz）、`victory/defeat` 唯一迁移、新增 phase 取值与 `setPhase` 守卫。
- **D-16..D-22**：经验与 `pendingLevelUps` FIFO、`levelup` 冻结模拟、`UPGRADE_POOL` 三选一、基础属性/多重弹/穿透/弹射上限与「同一弹丸不同目标重复伤害」禁止。
- **D-23..D-27**：医疗包掉落与拾取、清波回血、死亡结算、一键 `newRun()` 新图重开与全量清理。
- **D-28..D-33**：不改冻结 `COMBAT_RULES`、运行值放 `buildStats`、随机走 `sim.rng` 子流、`combatHash` 扩展、渲染/HUD 只在原入口扩展、`__phase3Test` 仅 `#test`、`__autoplay` 只读。

### Phase Boundary
本阶段只做「一局 8 波闭环」：敌人四类、Boss 三能力、波次节奏、三选一升级、医疗包/清波回血、胜败结算与新图重开。不含音画打磨/暂停菜单/可访问设置（Phase 4）、本地纪录持久化（Phase 4）、双端完整验收与离线导出归档（Phase 5）、多地图/多难度/多人。

### Deferred
本地纪录（RECORD-01）、AUDIO/ACCESS/PAUSE 系列 → Phase 4；双端真机与离线导出归档 → Phase 5。
</user_constraints>

---

## 2. 现有代码锚点（可复用资产，逐行核对）

| 资产 | 位置 | Phase 3 用法 |
|---|---|---|
| `COMBAT_RULES`（冻结） | `game.js:14-15` | 只读基准值；运行期倍率写 `sim.stats` |
| `HERO_SPEED/HERO_RADIUS/HEAVY_RADIUS/FIXED_HZ` | `game.js:10-13` | 移动与碰撞口径；heavy 半径沿用 `HEAVY_RADIUS=28` 的同一几何 |
| `mix32` / `PRNG` / `PRNG_REFERENCE` | `game.js:63,79,117` | 掉落、升级候选、召唤点、刷怪全部走 `sim.rng.fork(tag)` 子流 |
| `GeometryService.castSegment` | `game.js:284` | 墙体最近撞击（敌方弹丸同样使用） |
| `GeometryService.hasLineOfSight` | `game.js:285` | Boss 范围攻击遮挡判定（D-09） |
| `GeometryService.sweepCircle` | `game.js:331` | Boss 冲撞、敌人移动、召唤点可达性 |
| `MapValidator.clearanceGrid` | `game.js:800` | 敌人寻路网格、召唤点与掉落点合法性 |
| `combatHash` | `game.js:1332` | 追加权威字段（波次/经验/升级/Boss/结果） |
| `FixedStepSimulation.reset` | `game.js:1371-1403` | 新增全部相位字段的初始化点 |
| `applyCommand` | `game.js:1405-1430` | 新增 `pickUpgrade`/`restartRun` canonical 命令 |
| `step` | `game.js:1431-1457` | playing 分支插入波次/敌种/Boss/升级判定；非 playing 冻结 |
| `acquireTarget` | `game.js:1804` | 目标获取不变；多重弹在发射侧扩展 |
| `advanceCombat` | `game.js:1824-1887` | 换弹/开火/池 preflight；扩展多弹丸与运行值 |
| `stepProjectiles` | `game.js:1907-1971` | 扩展 owner/pierce/bounce/hitIds；敌方弹丸对英雄结算 |
| `updateEnemies` | `game.js:1973-2072` | 扩展按 kind 的速度/半径/击退抗性/喷吐者保持距离 |
| `resetForNewRun` | `game.js:2077-2130` | 重开全量重置点（SURV-04） |
| `gameState` | `game.js:2647-2684` | 追加波次/经验/升级/Boss/结算字段（向后兼容） |
| `__autoplay` | `game.js:2693` | 保持只读 + 只 queue 输入 |
| `__renderSlots` | `game.js:2762` | 新增 kind 分支（walker/runner/heavy/spitter/boss/pickup） |
| `runController.newRun` | `game.js:1717-1736` | 一键新图重开；`layoutHash` 变化已验证 |

---

## 3. 波次与时长预算模型（WAVE-01）

### 3.1 预算公式

```
总时长 = Σ(每波清场时间) + 7 × 5.0 s 休整
每波清场时间 ≈ 该波总 HP / 有效 DPS（含走位/LOS 断线/换弹/选敌）
有效 DPS ≈ 名义 DPS × 效率系数
名义 DPS（基础构筑）= damage 25 × (60 / fireIntervalTicks 8) = 187.5
效率系数取 0.55–0.60（走位躲 4 类敌人 + 障碍断线 + 换弹 1.6 s/24 发 + 升级冻结）
→ 有效 DPS ≈ 103–112
```

### 3.2 WAVE_TABLE（初值，`Object.freeze`）

| 波 | walker | runner | heavy | spitter | boss | 总 HP | spawnInterval(tick) | maxAlive |
|---|---|---|---|---|---|---|---|---|
| 1 | 18 | 0 | 0 | 0 | — | 1,800 | 90 | 8 |
| 2 | 24 | 4 | 0 | 0 | — | 2,640 | 84 | 10 |
| 3 | 28 | 8 | 0 | 2 | — | 3,520 | 78 | 12 |
| 4 | 26 | 12 | 3 | 4 | — | 4,820 | 72 | 14 |
| 5 | 30 | 14 | 5 | 6 | — | 6,260 | 66 | 16 |
| 6 | 32 | 18 | 7 | 8 | — | 7,620 | 60 | 18 |
| 7 | 36 | 20 | 9 | 10 | — | 9,060 | 54 | 20 |
| 8 | 24 | 10 | 0 | 4 | 1 | 15,480 | 60 | 22（+Boss） |

合计 **51,200 HP**；`51,200 / 105 ≈ 488 s`，加 35 s 休整 ≈ **523 s ≈ 8.7 分钟**（目标窗口 480–600 s 内）。
**这是预算投影，不是实测**。03-05 必须以固定 seed × 多类合法构筑跑真实八波，记录每波与总时长；偏离窗口时按 §3.4 的杠杆调整，不得靠改计时/跳过波次伪装通过。

### 3.3 经验与等级曲线

`xpToNext(level) = 24 + 20 × (level - 1)`，等级上限 25。
全波经验合计（walker 8 / runner 10 / spitter 18 / heavy 26 / boss 0）：
144 + 232 + 340 + 486 + 618 + 826 + 970 + 364 = **3,980 XP** → 约等级 18–19，累计获得 **17–18 次**三选一。
升级池总可分配层数 = 5+5+5+4+4+4+3+3 = **33 层**，足以覆盖 18 次且后期不空池（D-17 的补充项兜底仍保留）。

### 3.4 调参杠杆（只允许这些）
1. `WAVE_TABLE` 各波数量与 `maxAlive`；
2. `spawnIntervalTicks`（节奏，不改总 HP 归属）；
3. `ENEMY_TYPES` 的 `maxHp/speed`；
4. 升级每层强度（`+20%`、`-1 tick` 等）；
5. **不允许**：改 `FIXED_HZ`、改休整时长（D-13 固定 5 s）、跳过波次、直接写 `hero.hp`/`kills`。

---

## 4. 敌人类型表（ENEMY-01）

`ENEMY_TYPES`（`Object.freeze`，与 `COMBAT_RULES` 同构，数值为初值，可按下表杠杆调）：

| kind | maxHp | speed | radius | xp | 近战伤害 | attackCooldownTicks | 特殊 |
|---|---|---|---|---|---|---|---|
| `walker` | 100 | 72 | 16 | 8 | 12 | 45 | 基线 BFS 追逐 |
| `runner` | 60 | 124（1.72×） | 13 | 10 | 8 | 36 | 每 180 tick 触发 30 tick 冲刺（×1.55） |
| `heavy` | 340 | 46 | 26 | 26 | 26 | 60 | 击退抗性 `knockbackImmune:true`，半径参与分离与扫掠 |
| `spitter` | 120 | 60 | 15 | 18 | 0 | — | `keepDistance:320`，被逼近时以 1.15× 后退；`fireCooldownTicks:150`，弹速 420、伤害 14、射程 620 |
| `boss` | 12,000 | 58 | 52 | 0 | — | — | 三能力状态机（§5） |
| summoned | 沿用 walker 表 | — | — | 4 | 12 | 45 | `summoned:true`，计入波次计数 |

**近战判定**：`distance <= enemy.radius + HERO_RADIUS + 6` 且 `attackCooldownRemaining === 0` → `damageHero(sim, damage, enemy.id)`，冷却重置。所有伤害夹 `[0, maxHp]`。

**喷吐者弹丸**：复用 `sim.projectiles` 池（`owner:'enemy'`，`sourceId:enemy.id`），发射前用 `GeometryService.castSegment` 检测到英雄的墙体遮挡；命中判定只对英雄结算，命中墙体或英雄即失活（首撞消失，不做穿透），绝不命中其他敌人。

**统一击杀入口**：
```js
function killEnemy(sim, enemy, source) {
  if (!enemy.alive) return false;
  enemy.alive = false; enemy.deadTick = sim.playingTick;
  sim.weapon.kills += 1; sim.progress.xp += ENEMY_TYPES[enemy.kind].xp;
  maybeDropPickup(sim, enemy); spawnDeathFx(sim, enemy);
  return true;
}
```
`stepProjectiles` 的既有死亡分支（`game.js:1965`）必须改为调用它，禁止保留第二条 `alive=false` 路径。

---

## 5. Boss 三能力状态机（ENEMY-02..05）

### 5.1 能力表

| 能力 | warnTicks | 生效时长 | 参数 | cooldown | 通过条件 |
|---|---|---|---|---|---|
| `charge`（冲撞） | 66（1.1 s） | 直到撞墙或飞满 900 px | speed 620 | 300 tick | `sweepCircle` 逐 tick 推进，`result.cap` 或位移 < 预期即停 |
| `slam`（范围攻击） | 54（0.9 s） | 单 tick 结算 | radius 300，damage 34 | 240 tick | 中心距 ≤ 300 **且** `hasLineOfSight(boss, hero)` |
| `summon`（召唤） | 48（0.8 s） | 单 tick 生成 | count 3，上限 6 | 420 tick | 生成点过 `clearanceGrid` 可达 + `circleFree(r=16)` |

### 5.2 状态机

```
boss.ai.phase ∈ { idle, warn, active, recover }
顺序：charge → slam → summon → charge → …
warn  ：写 ai.warning = {kind, ticksRemaining, originX, originY, dirX, dirY, radius}
        预警期间不造成任何伤害，玩家可移动躲避
active：按能力结算；charge 用 sweepCircle，slam 用 LOS，summon 用可达点采样
recover：cooldown 计时，然后推进到下一能力
```

**预警可见性**：地面弧/圆 + 高对比描边（`renderWorld` 内绘制在实体层下方），随 `ticksRemaining` 收缩/填充；预警时长与判定窗口必须来自同一 `ai.warning` 对象，禁止表现与判定各读一套数值。

### 5.3 召唤约束（ENEMY-04）
- 上限 `MAX_SUMMONS = 6`（`sim.enemies.filter(e => e.summoned && e.alive).length`）。
- 生成点在 Boss 周围 360° 均分 8 个候选中按 `sim.rng.fork('summon:'+n)` 顺序尝试，取第一个同时通过 `circleFree(x,y,16)` 与「与英雄距离 ≥ 320」的点；全部失败则该次召唤不生成（不刷在墙内、不刷在英雄脚下）。
- 召唤物 `summoned:true`，计入 `wave.remaining`，参与 `killEnemy`、掉落与经验（xp=4）。

### 5.4 Boss 与胜利（D-11/WAVE-03）
`boss` 死亡 → `wave.bossDefeated = true` → 若 `wave.remaining === 0` 则 `setPhase(sim,'victory')`。Boss 存在期间 `victory` 不可达；`setPhase` 守卫保证迁移只发生一次（`phase === next` 直接返回）。

---

## 6. 升级系统（PROG-01..06）

### 6.1 升级池与上限

| id | 名称 | 最大层 | 每层效果 | 作用点 |
|---|---|---|---|---|
| `damage` | 强化弹头 | 5 | base 25 × (1 + 0.20×层) | `buildStats.damage` |
| `fireRate` | 快速射击 | 5 | `fireInterval = max(4, 8 − 层)` | `buildStats.fireIntervalTicks` |
| `maxHp` | 强健体魄 | 5 | `maxHp += 20` 并同时 +20 当前 HP | `hero.maxHp/hero.hp` |
| `moveSpeed` | 轻装疾行 | 4 | `speed += 8`（上限 152） | `buildStats.heroSpeed` |
| `reload` | 快速换弹 | 4 | `reloadTicks = max(48, 96 − 12×层)` | `buildStats.reloadTicks` |
| `extraProjectiles` | 多重弹 | 4 | 每次射击子弹 = 1 + 层 | `buildStats.projectilesPerShot` |
| `pierce` | 穿透 | 3 | `pierceRemaining = 层` | 弹体字段 |
| `bounce` | 弹射 | 3 | `bounceRemaining = 层` | 弹体字段 |

### 6.2 确定性三选一（D-17）
```
候选 = UPGRADE_POOL.filter(u => levels[u.id] < u.max)
rng  = sim.rng.fork('upgrade:' + sim.progress.levelUpSeq)
抽取 3 个不重复项（部分 Fisher-Yates，走同一 rng）
合法项 < 3 时用「通用属性项」补齐（damage/fireRate/maxHp 未满级者优先）
sim.progress.levelUpSeq += 1
```
同一 `runSeed` + 同一 `pendingLevelUps` 序列 → 同一候选集；该结论由 03-05 的回放检查验证，不在研究中声称已实测。

### 6.3 多发弹与「不重复伤害」（D-20..D-22）
- 一次开火在**同一 preflight** 内占 `projectilesPerShot` 个池槽；容量不足整发拒绝（`rejections.capacity += 1`），绝不半发；每颗耗 1 发弹，每颗伤害 = `buildStats.damage`。
- 每颗弹体带 `hitIds: Set`（序列化为排序数组进 hash）。命中目标若已在 `hitIds` 中 → 不结算、不消耗 `pierceRemaining`，继续飞。
- 撞墙：若 `bounceRemaining > 0` 则按撞击点相对障碍 AABB 面的法线反射新方向、`bounceRemaining -= 1`、保留 `hitIds`；否则失活。穿透跨弹射共享同一 `hitIds`（D-22 明确要求）。

---

## 7. 生存与结算（SURV-01..04）

| 项 | 值 / 规则 |
|---|---|
| 掉落概率 | walker 12%、runner 18%、spitter 45%、heavy 45%、summoned 6%（走 `sim.rng.fork('drop:'+seq)`） |
| 医疗包 | `{id, x, y, ttl:900, heal:25}`；`distance <= HERO_RADIUS + 14` 自动拾取；`hp = min(maxHp, hp + 25)`；`ttl` 归零移除 |
| 清波回血（SURV-02） | 第 1–7 波完成瞬间 `hp = min(maxHp, hp + 12)`，公告 `{kind:'wave_clear_heal', amount:12}` |
| 死亡（SURV-03） | `hp <= 0` → `damageHero` 内夹 0 → `setPhase(sim,'defeat')`；结算面板显示 `kills / waveReached / survivalSeconds` |
| 胜利（WAVE-03） | 结算面板显示 `kills / 8 / survivalSeconds`，`resultShown` 保证只渲染一次 |
| 重开（SURV-04） | `runController.newRun()` → `resetForNewRun(newMap,'playing')`；清 `pendingLevelUps=0`、`resultShown=false`、`restartCount += 1`、`input.reset()`、`accumulator=0`、实体/弹丸/医疗包/召唤物全清；新 `layoutHash ≠ 旧` |

`survivalSeconds = playingTick / FIXED_HZ`，只在 `playing` 态累加（`rest/levelup/paused` 不计），保证结算数值可解释。

---

## 8. 确定性与哈希扩展（D-29）

`combatHash`（`game.js:1332`）追加以下权威字段（顺序固定、数值规整为整数或定点）：

| 分组 | 字段 |
|---|---|
| 波次 | `waveIndex`、`wave.remaining`、`wave.spawnCursor`、`restTicksRemaining`、`phaseTimers` |
| 敌人 | 每个敌人 `kind`、`x`、`y`、`hp`、`alive`、`summoned`、`attackCooldownRemaining`、`dashTicksRemaining` |
| Boss | `boss.alive`、`hp`、`ai.phase`、`abilityIndex`、`cooldownRemaining`、`warning.kind/ticksRemaining/dirX/dirY` |
| 成长 | `xp`、`level`、`xpToNext`、`pendingLevelUps`、`levelUpSeq`、8 个升级层数 |
| 生存 | `hero.hp`、`hero.maxHp`、`pickups`（id,x,y,ttl 排序） |
| 结果 | `resultShown`、`victoryTick`/`defeatTick`、`restartCount` |
| 弹体 | `owner`、`damage`、`pierceRemaining`、`bounceRemaining`、`hitIds`（排序） |

哈希只纳入权威模拟状态，不纳入渲染/相机/FPS；`PLAN` 的验证必须用同一命令序列在 30/60/120 Hz 下比较完整 hash（沿用 Phase 1/2 的 replay 手法）。

---

## 9. 输入与测试接口（D-31/D-32）

- 升级三选一：`1/2/3` 键 → `applyCommand({action:'pickUpgrade', index})`；点击/触控走既有 `hitTest(x,y,layoutOverride)` 的 owner-pointer 路径，卡片命中区写入 `touchUI` 的布局结果，**不注册第二套监听**。
- 结算一把重开：`Enter` 或点击 → `applyCommand({action:'restartRun'})` → `runController.newRun()`。
- `start` 命令在 `levelup/rest/paused/victory/defeat` 四个态下不得迁移 phase（守卫拒绝）。
- `window.__phase3Test`（仅 `#test`）：`spawnWave(n)`、`killAll()`、`forceLevelUp()`、`pickUpgrade(i)`、`spawnBoss()`、`runWaves(seed)`、`snapshot()`。普通 URL 下必须 `undefined`（03-05 有断言）。

---

## 10. 风险与开放问题

| 风险 | 影响 | 缓解 |
|---|---|---|
| 时长预算基于效率系数 0.55–0.60 的假设，尚无真实八波实测 | 可能落在 8–10 分钟之外 | 03-05 跑固定 seed × ≥2 类构筑，记录每波时长；只按 §3.4 杠杆调参 |
| 多发弹 + 弹射 + 穿透同时满级时单 tick 弹体数与命中面上升 | 帧时间与碰撞成本 | 复用现有 broad phase（`dynamicCellSize:64`）+ `projectileCapacity:64`；容量不足整发拒绝并计数；03-05 记录 p95 |
| Boss 冲撞 `sweepCircle` 与 `maxContacts=3` 在窄巷可能提前停 | 冲撞距离不足 | 撞墙即停本就是 D-08 要求；以「撞墙停」为正确行为，不额外放宽 sweep 上限 |
| 敌方弹丸进入同一池会挤占玩家弹药池槽 | 玩家子弹被拒绝 | 敌方弹丸上限 `MAX_ENEMY_PROJECTILES = 12`，优先保证玩家射击 preflight；拒绝计数进 hash |
| Phase 2 若在 `feat/phase2-combat` 追加提交 | 基线哈希漂移 | 03-01 Task 1 以分支 tip 为准并回写；三个「待 02-03 收尾复核」条目在 PLAN 的 `read_first` 显式标注 |
| 升级/结算 UI 与 Phase 4 的可访问设置耦合 | 范围蔓延 | Phase 3 只做高对比描边 + 键盘/触控选择；设置项明确 deferred |

**未验证声明边界：** 本研究未运行游戏、未 build、未 playtest、未导出；§3 的时长、§6.2 的确定性、§10 的性能均为**待执行验证的投影**，不是实测结论。

---

## 11. 置信度小结

| 结论 | 置信度 | 依据 |
|---|---|---|
| 基线源码锚点、冻结常量、函数行号 | **High** | 逐行读取 `4d9901c4…` 的 4783 行源码 |
| 状态机/哈希/接口契约设计 | **High** | 复用既有 `setPhase` 缺失点、`combatHash`、`applyCommand` 结构 |
| 波次数量表与总时长 8–10 分钟 | **Medium** | 预算模型 + 效率系数假设，需 03-05 实测收敛 |
| Boss 血量 / 三能力参数手感 | **Medium** | 由 DPS 配比推导，需真实对局调参 |
| 掉落率与回血数值 | **Medium** | 与 D-23/D-24 定性要求一致，数值可调 |

*Phase: 03-八波成长与 Boss 闭环*
*Researched: 2027-01-01*
