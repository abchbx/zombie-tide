# 废城尸潮

## What This Is

《废城尸潮》是一款全新、独立的 2D 俯视自动射击生存小游戏，面向希望在电脑或手机浏览器中进行短时生存挑战的玩家。玩家在大型废弃城市中利用随机分布的掩体拉扯尸潮，通过升级强化火力，清完 8 波敌人并击败最终 Boss。

## Core Value

绕障碍寻找射界、拉扯尸潮并成功突围的走位手感必须清晰、流畅且有趣。

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] 提供全新独立的大型废弃城市地图，使用跟随玩家的滚动镜头。
- [ ] 街道骨架保持固定，废车、路障、碎石等主要障碍每局随机落位。
- [ ] 随机地图保证出生点安全、全图连通，并提供多条可绕行路线。
- [ ] 主要障碍不可破坏，同时阻挡玩家、僵尸和双方子弹。
- [ ] 玩家使用自动步枪攻击射程内最近且无遮挡的僵尸；弹匣有限、后备弹药无限并自动换弹。
- [ ] 提供行尸、疾行者、重装者、喷吐者四类僵尸及最终 Boss。
- [ ] Boss 具备冲撞、召唤小怪和范围攻击能力。
- [ ] 一局包含 8 波、目标时长约 8–10 分钟；清完当前波后休整 5 秒再进入下一波，第 8 波为 Boss 战。
- [ ] 击杀获得经验，升级时提供三选一，包含基础属性与多重弹、穿透、弹射等弹道强化。
- [ ] 僵尸可掉落医疗包，清完一波恢复少量生命。
- [ ] 生命耗尽后显示击杀数、到达波次和生存时间，并可一键生成新障碍地图重开。
- [ ] 电脑支持 WASD/方向键移动；手机横屏支持左侧虚拟摇杆移动和全自动射击。
- [ ] 提供暗黑卡通矢量角色、僵尸、障碍与清晰的战斗反馈。
- [ ] 提供射击、命中、受伤、升级、波次与 Boss 提示音效、简单背景乐及静音开关。
- [ ] 提供主动暂停、失焦/后台自动暂停与明确恢复，冻结统一游戏时钟并清理残留输入。
- [ ] 在浏览器本地保存最佳击杀数、最高到达波次和最长生存时间，无需账号或网络。
- [ ] 提供减少动态效果选项及音乐、音效独立音量控制。
- [ ] 通过游戏工坊完成桌面与手机横屏 playtest，并导出可直接游玩的单文件 HTML。

### Out of Scope

- 参考、复用或修改现有 `zombie-siege` / `zombie-dungeon` 代码 — 用户明确要求本次作为全新游戏。
- 多人联机、账号、后端服务和全球排行榜 — 首版聚焦单人短局生存。
- 多张地图与完整随机建筑生成 — 首版聚焦一张固定街道骨架、随机障碍的城市地图。
- 多档难度选择 — 首版只调校普通难度。
- AI 写实素材与付费素材生成 — 首版采用代码绘制的暗黑卡通矢量画面，后续可单独批准替换。
- 可破坏建筑与全地形破坏 — 保持掩体规则稳定，避免削弱绕障碍走位这一核心乐趣。

## Context

- 本项目使用 `@zseven-w/dsh-game-studio` 游戏工坊制作，采用其 `collector` 2D 模式与 `landscape` 布局。
- 游戏将放在独立项目目录中，不依赖旧项目；运行产物为无构建步骤的 `game.js`、资源目录和可分享的单文件 `dist/index.html`。
- 需求已经过多轮用户选择确认，用户已批准正式开始项目。
- 随机障碍的技术设计必须优先保证连通性、射界和绕行空间，不能为随机性牺牲核心走位体验。
- 自动瞄准必须做真实视线检测，避免角色持续朝障碍物后的最近僵尸无效射击。
- 手机与电脑均为首版验收目标；输入差异不能改变游戏规则。

## Constraints

- **Tech stack**: 使用游戏工坊支持的纯 JavaScript ES2020+ 单文件游戏结构，无构建步骤。
- **Compatibility**: 桌面与手机现代浏览器，横屏布局；桌面支持键盘，手机支持触控。
- **Performance**: 大型地图、尸潮、弹道与粒子效果下保持流畅，避免逐帧产生大量临时对象。
- **Gameplay**: 主要障碍不可破坏且挡人挡弹；随机布局不得产生封死区域或不安全出生点。
- **Scope**: 首版为单人、单地图、普通难度、8 波完整流程。
- **Assets**: 首版使用代码绘制视觉与程序合成声音，不依赖付费 AI 素材。
- **Delivery**: 必须由游戏工坊导出独立可玩的单文件 HTML。

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| 全新独立项目，不参考旧代码 | 用户明确要求与已有僵尸游戏分开 | — Pending |
| 2D 俯视、移动自动射击 | 降低操作负担，把注意力放在走位和尸潮压力上 | — Pending |
| 核心乐趣聚焦绕障碍拉扯尸潮 | 决定地图、敌人、射击与平衡的优先级 | — Pending |
| 大型地图滚动镜头 | 提供探索和突围空间，区别于单屏竞技场 | — Pending |
| 固定街道骨架 + 随机障碍 | 同时保留城市结构、重玩变化与可控连通性 | — Pending |
| 障碍挡人也挡子弹且不可破坏 | 形成可靠掩体和明确射界规则 | — Pending |
| 最近可见僵尸自动射击 | 避免无效攻击被障碍遮挡的目标 | — Pending |
| 有限弹匣、无限后备弹药、自动换弹 | 用换弹窗口制造走位节奏，不引入弹药搜集负担 | — Pending |
| 8 波约 8–10 分钟，第 8 波 Boss | 在短局内容纳成长、压力升级和完整结局 | — Pending |
| 清场后休整 5 秒 | 给玩家拾取、判断地形和准备下一波的空间 | — Pending |
| 属性与弹道混合三选一 | 同时提供直观成长和显著火力变化 | — Pending |
| 医疗包掉落 + 过波小回复 | 保留生存压力，同时提供合理容错 | — Pending |
| 死亡结算并一键重开 | 强化短局生存循环，立即体验新的随机布局 | — Pending |
| 电脑和手机横屏均为首版目标 | 用户明确要求双端支持 | — Pending |
| 暗黑卡通矢量 + 程序音效和简单背景乐 | 无需外部素材即可建立统一氛围并控制交付成本 | — Pending |
| 首版加入暂停、失焦恢复、可访问性、独立音量与本地最佳纪录 | 用户在需求分类确认中明确选择；手动目标覆盖仍延后 | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `$gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `$gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-30 after initialization*
