# Phase 3 Skeleton: 八波成长与 Boss 闭环

**Phase:** 03-boss（03-八波成长与 Boss 闭环）
**Generated:** 2027-01-01
**Status:** planned contract only — 无实现、无 build、无 playtest、无 export。

## Capability Proven（计划口径）

同一条 `feicheng-shichao/game.js` classic script 承载「八波生存闭环」：

```
固定 seed 新局 → 第 1 波刷怪 → 自动步枪瞄准射击 → 四类僵尸行为（行尸/疾行者/重装者/喷吐者）
  → 击杀得经验 → 升级冻结三选一（基础属性/多重弹/穿透/弹射）→ 清场 → rest 300 tick（5 s）
  → … → 第 8 波 Boss（charge/slam/summon 三能力带预警）→ 击杀 Boss → victory 一次
  → 一键重开 → 新 layoutHash 新图 → 全部状态清零
```

未验证声明：本 skeleton 是**计划契约**，不是运行结果。上文每一条箭头都对应 03-01..03-05 的一份 PLAN 及其实测验收组；全部尚未执行。

## 架构落点（增量，不新建）

| 层 | 落点 | 说明 |
|---|---|---|
| 常量表 | `ENEMY_TYPES` / `WAVE_TABLE` / `BOSS_ABILITIES` / `UPGRADE_POOL`（`Object.freeze`） | 与 `COMBAT_RULES` 同构；运行值由 `buildStats(sim)` 派生 |
| 权威状态 | `FixedStepSimulation.reset()` 内全部 Phase 3 字段 | 重开随新实例自动清零 |
| 相位机 | `setPhase(sim, next)` + `PHASE_TRANSITIONS` | 唯一迁移出口；世界冻结由 `step()` 分支保证 |
| 命令入口 | `applyCommand` 新增 `pickUpgrade` / `restartRun` | 键盘、Pointer、触控共用一条队列（D-31） |
| 单出口函数 | `killEnemy` / `damageHero` / `buildStats` | 击杀、受伤、运行值各自唯一 |
| 敌人行为 | `updateEnemies` 内按 `kind` 分派，全部过 `sweepCircle` | 不写第二套移动/碰撞循环 |
| Boss | `spawnBoss` / `stepBoss` 状态机 `idle→warn→active→recover` | 预警 `warning` 对象同时供渲染与结算（表现=判定） |
| 弹体 | `stepProjectiles` 扩展 `owner/damage/pierceRemaining/bounceRemaining/hitIds` | 敌方弹丸同池，墙体 `castSegment`，英雄只认 `damageHero` |
| 哈希 | `combatHash` 追加波次/敌人 kind/Boss/progress/pickups/result | 30/60/120 Hz 回放一致 |
| 证据 | `.planning/phases/03-boss/03-browser-check.cjs` + 4 组 JSON | 真实 Chrome，沿用 Phase 2 驱动形状 |

## Stack This Architecture Requires

- [x] **计划契约**已写（本文件 + 5 份 PLAN + RESEARCH + PATTERNS）
- [ ] **03-01**：基线对齐 + 四类敌人 + 八波刷怪表 + 统一击杀/受伤入口 → `03-wave-test-results.json`
- [ ] **03-02**：`setPhase` 唯一迁移 + 5 秒 rest + Boss 三能力状态机 → `03-boss-test-results.json`
- [ ] **03-03**：经验/三选一冻结/四类强化（含 hitIds 去重）→ `03-progress-test-results.json`
- [ ] **03-04**：医疗包/清波回血/胜败结算/一键新图重开 → `03-survival-test-results.json`
- [ ] **03-05**：固定 seed 两类构筑真实 8 波时长收敛 + 5 次重开验证 → `03-fullrun-test-results.json`
- [ ] **03-06（不在本阶段）**：Phase 4 音画/暂停/纪录；Phase 5 双端验收与离线导出

## 边界（明确不做）

- 不改 `dist/`、`export/`、`feicheng-shichao/game.js`（本规划阶段零实现改动）。
- 不新增外部依赖、不引入网络请求、不新建第二套输入监听或渲染引擎。
- 不把 Phase 2 的 15 s smoke 或三端 playtest 结果当作八波完整通关证据。
- 不把仍依赖 Phase 2 收尾的接口（`__phase2Test.runAll` 聚合、官方 build/playtest 通道）写成既有事实；凡依赖项在 PLAN 中标注「待 02-03 收尾复核」。

*Phase: 03-八波成长与 Boss 闭环*
