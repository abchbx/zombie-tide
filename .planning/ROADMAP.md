# Roadmap: 废城尸潮

## Overview

从可探索且几何规则一致的随机城市出发，依次交付自动战斗垂直切片、完整八波成长与 Boss 闭环、双端音画和中断恢复加固，最终以真实双端验收及离线单文件导出收尾。保留研究建议的 5 个 coarse 阶段，是因为地图/几何、战斗、完整局数值、双端表现和发布证据各有不可互相替代的风险门；为符合 Vertical MVP，将滚动镜头与桌面移动前移到 Phase 1，使首阶段即可由玩家实际探索城市，而不是只有内部算法。阶段只分配已确认的 41 项 v1 需求，不纳入 v2 或 Out of Scope。

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: 可探索的随机城市内核** - 玩家能在连通、安全且掩体规则一致的大型随机障碍城市中移动
- [x] **Phase 2: 双端移动与自动战斗切片** - 玩家能用桌面或手机横屏绕障寻找射界，并完成自动射击与换弹 (completed 2027-01-01)
- [ ] **Phase 3: 八波成长与 Boss 闭环** - 玩家能经历完整敌种、升级、生存、胜负结算与新图重开
- [ ] **Phase 4: 双端音画、暂停与本地设置** - 玩家能获得清晰反馈、可靠中断恢复、可访问性设置和持久纪录
- [ ] **Phase 5: 完整验收与离线交付** - 玩家能在目标双端完成完整对局并直接打开单文件 HTML 离线游玩

## Phase Details

### Phase 1: 可探索的随机城市内核
**Goal:** 玩家可以进入每局障碍位置不同但始终安全、连通、可绕行的大型城市，用桌面移动和滚动镜头理解统一的掩体规则。
**Mode:** mvp
**Depends on:** Nothing (first phase)
**Requirements:** MAP-01, MAP-02, MAP-03, MAP-04, INPUT-01
**Success Criteria** (what must be TRUE):
  1. 玩家可以使用 WASD 或方向键在大型废弃城市中移动，镜头跟随玩家且不越过地图边界。
  2. 玩家每次开始新局都会看到相同街道骨架与不同位置的废车、路障和碎石。
  3. 玩家的出生区域安全，能够到达城市各区域，并在主要路线受阻时找到另一条可通行路线；失败布局不会出现给玩家。
  4. 玩家无法穿过不可破坏障碍；验证用僵尸和双方弹体也被同一障碍几何阻挡，不能隔墙造成伤害。
**Plans:**
- [x] 01-01-PLAN.md — 可探索 tracer、移动/镜头与验收钩子（MAP-01, INPUT-01）
- [x] 01-02-PLAN.md — 随机城市生成、批量验证与新图重开（MAP-02, MAP-03）
- [ ] 01-03-PLAN.md — 统一几何、确定性/性能回归与阶段导出（MAP-04）
**UI hint:** yes
**Research:** 已完成 01-RESEARCH.md 与 01-PATTERNS.md；计划采用双路线验证、不同体型 clearance、固定步补步上限和 float64 确定性状态哈希。
**Verification:** 3 份 PLAN 已通过独立审查、结构、需求 5/5、决策 16/16、命令路径与失败方向门；批量 seed、几何夹具和 30/60/120Hz 重放仍待实现后执行。

### Phase 2: 双端移动与自动战斗切片
**Goal:** 玩家可以在桌面或手机横屏中以相同规则绕障移动，通过真实视线获得目标，并完成自动步枪射击、停火和自动换弹闭环。
**Mode:** mvp
**Depends on:** Phase 1
**Requirements:** INPUT-02, INPUT-03, COMBAT-01, COMBAT-02, COMBAT-03, COMBAT-04
**Success Criteria** (what must be TRUE):
  1. 手机玩家可以在横屏下用左侧虚拟摇杆移动，射击保持全自动；桌面与手机的移动、伤害、射速和敌人规则一致。
  2. 玩家改变站位获得射界后，步枪会攻击射程内最近且无遮挡的存活僵尸，而不是锁定墙后的更近目标。
  3. 没有可见目标时玩家不会开火，但弹匣换弹等非攻击状态仍正常推进。
  4. 玩家可以持续使用无限后备弹药，弹匣耗尽后自动换弹，并看到当前弹量和换弹状态。
**Plans:** 3/3 plans complete in 3 serial waves
**Wave 1**
- [x] 02-01-PLAN.md — 输入统一、真实目标和正式扫掠战斗（INPUT-02, COMBAT-01, COMBAT-02）

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 02-02-PLAN.md — 手机触控、停火换弹与同源战斗状态（INPUT-03, COMBAT-03, COMBAT-04）

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 02-03-PLAN.md — 双端自动验收、性能回归与切片导出（D-12, D-14）
**UI hint:** yes
**Research:** 可跳过通用研究阶段；复用 Phase 1 契约，专项回归选敌、扫掠弹道、Pointer Events 输入和镜头坐标。
**Verification:** 计划覆盖近但隔墙、远但可见、等距和死亡目标，无目标停火与换弹推进，高速弹先中墙则不伤后敌；双端自动试玩必须出现真实位移、射击和击杀。上述检查均尚未执行。

### Phase 3: 八波成长与 Boss 闭环
**Goal:** 玩家可以完成一局约 8–10 分钟的八波生存挑战，通过升级构筑和回复应对四类僵尸及三能力 Boss，并在胜败后以新地图完整重开。
**Mode:** mvp
**Depends on:** Phase 2
**Requirements:** ENEMY-01, ENEMY-02, ENEMY-03, ENEMY-04, ENEMY-05, WAVE-01, WAVE-02, WAVE-03, PROG-01, PROG-02, PROG-03, PROG-04, PROG-05, PROG-06, SURV-01, SURV-02, SURV-03, SURV-04
**Success Criteria** (what must be TRUE):
  1. 玩家能区分行尸、疾行者、重装者和喷吐者的行为，并在第 8 波遭遇最终 Boss；喷吐者弹丸同样受障碍阻挡。
  2. 玩家可以观察并躲避 Boss 有明确预警的冲撞和范围攻击，应对数量有上限的召唤小怪；Boss 与召唤物遵守地图碰撞和波次规则。
  3. 玩家可以完成共 8 波、目标约 8–10 分钟的一局，清完第 1–7 波后各有 5 秒休整，击败 Boss 后只看到一次胜利结算及击杀数、完成波次和生存时间。
  4. 玩家击杀获得经验并在升级时三选一，选择期间模拟冻结且连升不丢次数；基础属性、多重弹、穿透和弹射均按上限与实际效果结算，同一弹丸不重复伤害同一目标。
  5. 玩家可以拾取医疗包并在清波后少量回血；死亡后看到击杀数、到达波次和生存时间，并能从胜败结算一键获得验证过的新障碍布局，上一局实体、输入、计时器和临时状态均被清除。
**Plans:** 5 plans
- [ ] 03-01-PLAN.md — 四类敌人 + 八波刷怪表 + 统一击杀/受伤入口（ENEMY-01）
- [ ] 03-02-PLAN.md — 相位机 + 5 秒休整 + Boss 三能力状态机（ENEMY-02, ENEMY-03, ENEMY-04, ENEMY-05, WAVE-02）
- [ ] 03-03-PLAN.md — 经验/连升/冻结三选一 + 四类强化与去重伤害（PROG-01..06）
- [ ] 03-04-PLAN.md — 医疗包/清波回血/胜败结算/一键新图重开（SURV-01..04, WAVE-03）
- [ ] 03-05-PLAN.md — 固定 seed 两类构筑真实 8 波时长收敛与重开重复验证（WAVE-01）
**UI hint:** yes
**Research:** 规划阶段需要 `--research-phase`，以经验/DPS/波次预算、升级组合上限、Boss 预警与召唤规则和长局自动化证据收敛数值。
**Research (completed):** 03-RESEARCH.md 已落盘：预算模型（51,200 HP ≈ 8.7 分钟投影）、四类敌人与 Boss 能力初值、升级池上限、RNG 子流与 `combatHash` 扩展；全部为待实测投影。
**Verification:** 计划验证三选一合法性、连升 FIFO、穿透/弹射命中去重、召唤与反弹上限、休整不承伤、Boss 不穿墙和胜负唯一迁移；以固定 seed、多类合法构筑和真实规则跑完整八波，记录时长并执行重复重开检查。机器人结果只用于调参，不代替真人手感验收；上述检查均尚未执行。

### Phase 4: 双端音画、暂停与本地设置
**Goal:** 玩家可以在桌面和手机横屏上读取统一清晰的战斗信息，安全使用音频、暂停与恢复、可访问性和音量设置，并在刷新后查看本地最佳纪录。
**Mode:** mvp
**Depends on:** Phase 3
**Requirements:** VIEW-01, VIEW-02, AUDIO-01, AUDIO-02, AUDIO-03, PAUSE-01, PAUSE-02, ACCESS-01, ACCESS-02, RECORD-01
**Success Criteria** (what must be TRUE):
  1. 玩家可以看到统一暗黑卡通矢量角色、僵尸、障碍和城市场景，并通过 HUD 与反馈读取生命、弹匣/换弹、经验、波次/时间、命中、受伤和 Boss 危险预警。
  2. 玩家在真实用户手势后可以听到射击、命中、受伤、升级、波次和 Boss 提示音效及简单背景乐，并可随时全局静音。
  3. 玩家可以主动暂停和明确恢复；失焦或进入后台会自动暂停并清理键盘/触控残留，返回后不补算后台时间。
  4. 玩家可以开启减少动态效果而仍看见必要危险预警，并可分别调整音乐与音效音量；切换全局静音不会破坏独立音量设置。
  5. 玩家可以查看本地最佳击杀数、最高到达波次和最长生存时间，刷新后仍保留，且无需账号或网络。
**Plans:** TBD
**UI hint:** yes
**Research:** 规划阶段需要针对性 `--research-phase`，核实目标移动浏览器 Pointer Events、safe-area、地址栏/dvh 和 AudioContext 中断恢复差异。
**Verification:** 计划检查多指摇杆与选卡、取消/失焦后的输入归零、页面无滚动、DPR/resize 后坐标一致、真实手势音频解锁、静音无新 voice、后台与重开后音频基线稳定，以及设置和纪录的刷新持久性。桌面横屏结果不替代手机触控与发声检查；上述检查均尚未执行。

### Phase 5: 完整验收与离线交付
**Goal:** 玩家可以在验收过的桌面与手机横屏版本中完成同一套完整流程，并直接打开游戏工坊导出的单文件 HTML 离线游玩。
**Mode:** mvp
**Depends on:** Phase 4
**Requirements:** DELIV-01, DELIV-02
**Success Criteria** (what must be TRUE):
  1. 玩家可以在桌面和手机横屏版本中完成同一套移动、战斗、升级、暂停、胜败结算和重开流程。
  2. 玩家在高峰尸潮、弹道与效果下仍能控制角色完成完整对局，重开后不遇到上一局残留状态。
  3. 玩家可以直接打开游戏工坊导出的单文件 HTML，在断网、无构建、无后端和无外部资源请求的条件下开始并完成游戏。
**Plans:** 3 plans
- [ ] 05-01-PLAN.md — 长流程分段完整通关证据（DELIV-01）
- [ ] 05-02-PLAN.md — 桌面与手机横屏同一套流程、性能与重开 soak（DELIV-01）
- [ ] 05-03-PLAN.md — 工坊导出单文件 HTML 与离线 file:// 完整通关（DELIV-02）
**Research:** 可跳过通用研究阶段；沿用已核验的工坊构建/导出路径，但性能 profile、真机和完整对局验证仍是强制验收。
**Verification:** 计划依次执行语法检查、工坊 build、桌面与 touch-landscape playtest、必要真机检查及 export；归档峰值帧时、完整八波、重开 soak、`buildCurrent`、导出大小和断网零外部请求证据。单次 60 秒 clean 报告不得冒充完整局验收；上述检查均尚未执行。

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. 可探索的随机城市内核 | 2/3 | In Progress | - |
| 2. 双端移动与自动战斗切片 | 3/3 | Complete    | 2027-01-01 |
| 3. 八波成长与 Boss 闭环 | 0/0 | Not started | - |
| 4. 双端音画、暂停与本地设置 | 0/0 | Not started | - |
| 5. 完整验收与离线交付 | 0/3 | Planned | - |
