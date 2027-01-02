# Phase 2: 双端移动与自动战斗切片 - Context

**Gathered:** 2026-12-31
**Status:** Ready for planning

<domain>
## Phase Boundary

交付可实际游玩的自动战斗垂直切片：桌面与手机横屏均通过同一 canonical 移动/碰撞/固定步规则绕障；正式自动步枪以射程与真实 LOS 选择存活目标，完成射击、停火、弹匣耗尽自动换弹、无限后备弹药和当前弹量/换弹 HUD 闭环。目标实体具有真实 HP、受击、死亡与稳定 ID，双方移动弹体复用 Phase 1 的同一障碍几何。

本阶段范围严格为 `INPUT-02`、`INPUT-03`、`COMBAT-01`、`COMBAT-02`、`COMBAT-03`、`COMBAT-04`。`REQUIREMENTS.md` 没有 `MOVE-01/02/03`，`MAP-04` 属于已实现的 Phase 1 几何接口；本阶段消费并不改写其完成状态。正式敌种、八波、成长、Boss、结算、音频扩展、暂停产品化、纪录及最终 DELIV 验收仍不在本阶段内。

</domain>

<decisions>
## Implementation Decisions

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

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### 批准范围与真实接口
- `.planning/PROJECT.md` — 核心价值、单文件纯 JavaScript 与挡人挡弹约束。
- `.planning/ROADMAP.md` §Phase 2 — 六个真实 REQ-ID、成功标准、依赖与计划验证方向。
- `.planning/REQUIREMENTS.md` §双端输入、§自动步枪与射界 — `INPUT-02/03`、`COMBAT-01–04` 原文；同时核对 §`MAP-04` 只属 Phase 1。
- `.planning/phases/01-random-city-core/01-CONTEXT.md` — 已确认 D-08 统一基座与 D-13–D-16 移动/镜头决策。
- `.planning/phases/01-random-city-core/01-03-SUMMARY.md` — unified GeometryService、fixed60、float64 hash、replay/stress 的交付接口。
- `.planning/phases/01-random-city-core/01-VERIFICATION.md` — 当前源码信任链、WR-01/02 触控修复及未关闭 G-12/G-13。
- `feicheng-shichao/game.js` — 当前 `GeometryService`（146–342）、`FixedStepSimulation`（1355–1446）、`InputRouter`（1448–1526）、`touchUI` 与 pointer handlers（1528–1576、3529–3637）、帧循环（3640–3715）、`QueueProjectile`（2623–2645）、host/test API。
- `feicheng-shichao/game.json` — 现有 rules 只允许被真正消费的配置键。

### 测试与工坊
- `.planning/phases/01-random-city-core/phase1-browser-check.cjs` — 真实 Playwright/Chrome、多 viewport、截图与失败证据模式。
- `.planning/phases/01-random-city-core/01-PATTERNS.md` — classic script、DPR/world-HUD transform、Pointer Events、rAF 与 host hook 参照及禁止项。
- `.planning/research/ARCHITECTURE.md` §事件流、§Physics、§Ambiguity Manifest — hitscan/ballistic、LOS、固定步和动态宽相边界。
- `C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/skills/game-studio/SKILL.md` — 当前 build/playtest/export 调用与 clean Playtest Contract。

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `GeometryService` 已统一普通/重型角色及双方 point projectile 对同一 `world.obstacles` 的扫掠/射线查询；Phase 2 在其上增加动态敌人命中比较，不重写静态几何。
- `InputRouter` 已组合键盘与单摇杆并向固定 tick 写入 canonical move；pointer ownership/restart 经 WR-01 独立复核，直接扩展战斗命令而非另开触控路径。
- `QueueProjectile` 与 `runStressFixture` 已展示 shot seq、pool、static first-hit 与 performance 计数；正式武器不得把只走障碍失效的压力 fixture 当成伤害闭环。
- `hashState`、`makeReplayScript`、`runReplayMatrix`、`Camera` 和 `gameState()` 提供确定性/遥测扩展点。

### Established Patterns
- 单个无依赖 classic script；DOM 只采集输入，固定 tick 才改变权威状态；表现 RNG/Canvas/DPR/相机不进入权威 hash。
- 所有自动移动只经命令，`window.__autoplay` 不 teleport；`#test` 使用隔离 simulation 与有界参数，旧自测不替代官方 playtest。
- 已验证可执行 Node 运行时入口为 `D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe`（本机 `v24.22.3`），设置 `ELECTRON_RUN_AS_NODE=1`；Git 仅使用 `D:\Personal\game\.tools\mingit\cmd\git.exe`。

### Integration Points
- 在 `FixedStepSimulation.reset/step` 增加正式 combat state，并将英雄、敌人、弹体、武器状态纳入权威 hash。
- 在 `resetForNewRun`、`gameState`、`window.__renderSlots`、HUD 和正式渲染中接通生存实体与武器读数；生产页不得暴露 `#test` API。
- 扩展 `__autoplay` 只生成移动命令，依据实际 LOS/距离寻找合法射界以触发自动步枪；不直接产生 shot、伤害或击杀。

</code_context>

<specifics>
## Specific Ideas

- “站到能看见的位置就自动打、退回遮挡就停、打空再等换弹”的因果应清晰，不让玩家对墙持续浪费子弹。
- 一个可见的 100HP 普通敌人在 4 发命中后死亡；另一更近的墙后目标不获选；最远合法目标和等距目标始终可重放。
- 双端 60 tick 同命令序列应产生相同位置、ammo、cooldown、enemy hp、projectile 和 kills，而不是只比较截图。
- 训练编制是 Phase 2 的完整战斗切片，不冒充 Phase 3 的完整尸潮或八波流程。

</specifics>

<deferred>
## Deferred Ideas

`ENEMY-01–05`、`WAVE-01–03`、`PROG-01–06`、`SURV-01–04`、`VIEW/AUDIO/PAUSE/ACCESS/RECORD/DELIV` 的其余产品化工作沿用 ROADMAP Phase 3–5；手动目标覆盖和摇杆自定义留 v2。Phase 1 G-12/G-13 作为继承验证风险随本阶段复验记录，不在这里改写旧 VERIFICATION。

</deferred>

---

*Phase: 2-双端移动与自动战斗切片*
*Context gathered: 2026-12-31*

Discussions captured (all areas covered)
