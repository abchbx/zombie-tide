# Phase 2: 双端移动与自动战斗切片 - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-31
**Phase:** 2-双端移动与自动战斗切片
**Areas discussed:** 范围核对、双端 canonical 输入、目标选择、真实弹道、武器/敌人起始参数、测试与继承风险

`/gsd-autonomous` 与 `questions: never` 已授权由协调者依据项目、ROADMAP、REQUIREMENTS 和 Phase 1 决策自动选最佳方案；全程没有向用户提问，也没有把假设伪装成用户选择。

## 范围与 Phase 1 边界

| Option | Description | Selected |
|--------|-------------|----------|
| 六项实际需求 | 采用 ROADMAP/REQUIREMENTS 当前的 INPUT-02/03 + COMBAT-01–04；把分配提示中的 MOVE-01/02/03 记录为不存在 ID | ✓ |
| 扩写 MOVE 系列 | 自行制造 MOVE 需求并扩张本阶段 | |
| 全部合并 Phase 1 | 把新战斗混写为旧阶段补交，失去阶段验证边界 | |

**Autonomous choice:** 六项实际需求。
**Notes:** Phase 1 的 MAP-04 已提供统一 GeometryService；Phase 2 只消费它并调用回归，不修改 REQUIREMENTS 勾选或旧 VERIFICATION。

### 六项需求的实际验收映射

| REQ-ID | 本阶段选择的可观察语义 |
|---|---|
| `INPUT-02` | 手机横屏左侧虚拟摇杆走路，射擊始终全自动，无第二瞄准摇杆或手动射击键。 |
| `INPUT-03` | 仅输入方式不同；键盘/触控命令在 hero/enemy HP、子弹伤害、射速、移动/碰撞和后续波次规则上无设备系数。波次功能仍属于 Phase 3。 |
| `COMBAT-01` | 自动步枪每次射击前都选择射程内、真实 LOS 无遮挡、存活的距离最近僵尸，并以稳定 ID 消除等距歧义。 |
| `COMBAT-02` | 没有可见目标不得开火，也不能朝墙后目标浪费子弹；换弹及其 HUD 状态继续按 playing 固定 tick 推进。 |
| `COMBAT-03` | 有限 24 发弹匣配无限后备，不需要拾取弹药；只有实际 shot spawn 才扣弹。 |
| `COMBAT-04` | 弹匣耗尽自动换弹并明文显示 `ammo/magazine` 与剩余换弹状态；弹体先撞墙时墙后目标无伤、零 hit。 |

上述验收语义与 `REQUIREMENTS.md` §双端输入、§自动步枪与射界的原文一致，不增加 `REQUIREMENTS.md` 中不存在的 MOVE-ID。

## 双端移动

| Option | Description | Selected |
|--------|-------------|----------|
| 同一 canonical 命令 | 键盘和现有左摇杆汇总至 InputRouter，固定 tick 和相同 HERO_SPEED/碰撞规则 | ✓ |
| 屏幕坐标触控 | 独立 pointer→position 更新，容易产生坐标与碰撞漂移 | |
| 两套移动规则 | 为手机单独减速/加伤或改变敌人数值 | |

**Autonomous choice:** 同一 canonical 命令，保留 WR-01 pointer ownership 与失焦清输入。

## 目标选择与弹道

| Option | Description | Selected |
|--------|-------------|----------|
| 距离 + LOS + 稳定 tie | 每次射击前从存活、射程内、中心 LOS 可见目标中选最近，等距按 stable ID | ✓ |
| 全图最近 | 不做 LOS，持续对墙射击 | |
| 永久锁定首目标 | 目标死亡/遮挡后继续黏性射击 | |

| Option | Description | Selected |
|--------|-------------|----------|
| per-tick segment 与最早命中 | 同一真实扫掠比较静态障碍与敌人 circle，按 t 和 ID 决胜，先墙不伤后敌 | ✓ |
| 离散落点重叠 | 高速弹越过墙/敌人，不能证明连续碰撞 | |
| 命中后回溯出墙 | 通过 teleport 修复已发生的穿透，证据失真 | |

**Autonomous choice:** 真实 LOS 与 continuous segment。Phase 1 的 point static cast 和敌人动态 circle 共用局部 t，但不强迫不同半径 query profile 返回相同 contact。

## 武器与训练编制

| Option | Description | Selected |
|--------|-------------|----------|
| 固定起始参数 + 同 fixture 验证 | range560、8 tick fire interval、speed900、projectile range620、damage25、mag24、reload96 ticks、100HP 普通训练僵尸 | ✓ |
| 无限弹匣 | 无法覆盖耗尽、换弹和 HUD | |
| 完整四敌种/八波 | 提前扩大至 Phase 3，破坏范围门禁 | |

**Autonomous choice:** 明确把数值记为 Agent-discretion 起始调校，而非用户数值；后续只能以证据校准，不能改变设备间一致性。

## 验证与继承缺口

| Option | Description | Selected |
|--------|-------------|----------|
| 正/反例 + 双端真实动作 + 旧回归 | #test 固定 fixture、跨设备 canonical hash、真实 Chrome displacement/shots/hits/kills、官方 web/WeChat/TapTap 与 performance | ✓ |
| 只验证能否发射 | 不覆盖 LOS、死亡目标、换弹推进或高速墙命中，不满足 ROADMAP | |
| 通过后置 PASS 删除旧失败 | 抹掉 G-12/G-13 或放宽 30FPS/500ms 阈值 | |

**Autonomous choice:** 记录并复验 G-12/G-13；若未闭合，执行总结仍须标为阻断，规划阶段不把未执行测试写成已通过。

## GSD 工具可用性记录

1. 精确调用 `query init.discuss-phase 2 --json` 返回：`Error: Unknown init workflow: discuss-phase`。改用已验证的 `query init.phase-op 2`，阶段元数据可用；没有把该错误计作讨论通过。
2. 精确调用 `loop config-get hooks.discuss.pre --raw` 返回：`Error: Unknown loop subcommand: config-get. Available: render-hooks`。改用 `loop render-hooks discuss:pre`；实际返回 `activeHooks: []`，因此没有额外讨论 hook 需要分派。
3. `query init.phase-op 2` 报出静态 frontmatter 提示：`.planning/config.json` 的 model overrides 在 agents baked 后发生变化，需要 `gsd install --codex`/`gsd update` 才会影响静态 runtime。本次不改动全局 agents 或安装；通过 DSH `openspec_developer` / `openspec_reviewer` 分派有完整文件输入的角色简报，模型沿用 `gsd_defaults` 的 inherit-current 路线。
4. `workflow.compact_content=false` 已读取；`discuss_mode=discuss`，但 autonomous questions-never 路由生效。

## Agent's Discretion

精确对象池、动态候选 broad phase、训练点列表、枪口偏移、弹迹寿命、HUD 排版与 browser report 字段由研究/规划/实现者决定，只要保留 CONTEXT D-04–D-14 的可观察契约。

## Deferred Ideas

不实现四敌种、八波、升级、Boss、结算、手动瞄准、有限弹药搜集、音频/纪录/最终 DELIV 功能。Phase 1 G-12/G-13 是继承风险而非本规划伪造关闭的功能完成声明。

## Areas covered

- 范围/真实需求 ID：六项，边界与 Phase 1/3 谁负责已定。
- 双端共享移动：同一 `InputRouter` 命令、碰撞/归一化与鼠标不能驱摇杆的准入已定。
- 射程、LOS、目标 tie 与枪口原点：以英雄中心测距、muzzle→target 中心真实 LOS、候选非法 muzzle 独立拒绝已定。
- 弹道、墙体、移动敌人与伤害：相对运动 segment-circle、`(t, wall-first, stableId)`、先墙不影响后敌与逐次死亡已覆盖。
- 弹匣、换弹、无限后备与 HUD：D-07/D-08 全部起始数值、playing-only 96 tick 边界和 `aimHeading !== hero.heading` 边界已覆盖。
- 双端测试、hash、state reset、继承 G-12/G-13：真实事件与直接命令 replay 分开，原 15 秒/500ms 门保留，不宣称规划执行已测。

## DISCUSS_COMPLETE
