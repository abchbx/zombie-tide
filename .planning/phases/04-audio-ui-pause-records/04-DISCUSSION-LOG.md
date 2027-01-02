# Phase 4: 双端音画、暂停与本地设置 - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2027-01-01
**Phase:** 4-双端音画、暂停与本地设置
**Areas discussed:** 统一 HUD、程序合成音频与自动播放策略、独立音量与持久化、暂停与失焦自动暂停、减少动态效果、本地最佳纪录、测试桥与验证

> 说明：本次 `askPolicy=never`，没有向用户提问；下表按「讨论过的灰度区」记录每个决策的候选方案与选择依据，选择以 CONTEXT.md 的 D-01..D-30 为准。

---

## 统一 HUD

| Option | Description | Selected |
|--------|-------------|----------|
| 单一 HudModel + Canvas 顶栏/左角 | 桌面手机共用同一状态源与绘制函数，只在布局偏移受视口缩放 | ✓ |
| 双端各写一套 HUD 绘制 | 桌面简单、手机另写，维护两份数值口径，易漂移 | |

**User's choice:** 由 agent 决策（askPolicy=never）
**Notes:** CONTEXT D-01..D-05；对比度阈值取 WCAG AA，颜色不单独承载状态。

---

## 程序合成音频与自动播放策略

| Option | Description | Selected |
|--------|-------------|----------|
| Web Audio 程序合成 + 真实手势解锁状态机 | 零外部资源，满足 CSP 与离线要求 | ✓ |
| 引入音频文件/外部库 | 违反项目约束「程序合成、零外部请求」 | |
| 假设静音即可绕过自动播放 | 不成立的手势前提，会破坏解锁证据 | |

**User's choice:** 由 agent 决策（askPolicy=never）
**Notes:** CONTEXT D-06..D-08、D-27、D-28；`resume()` 失败保持静默，不回放排队音效。

---

## 独立音量与持久化

| Option | Description | Selected |
|--------|-------------|----------|
| localStorage `fcsc.settings.v1`，不可用则内存降级 | 刷新保留；file:// 下实测验证，失败可见提示 | ✓ |
| 仅内存保存 | 不满足「刷新后保留」 | |

**User's choice:** 由 agent 决策（askPolicy=never）
**Notes:** CONTEXT D-10、D-11、D-27；**不把 localStorage 在 file:// 下可用写成既定事实**，实施阶段必须用真实浏览器实测。

---

## 暂停与失焦自动暂停

| Option | Description | Selected |
|--------|-------------|----------|
| 逻辑层 phase + accelerator 清零 + 时间基准重设 | 暂停不推进 tick，恢复不补跑、不残留输入 | ✓ |
| 只停渲染循环 | rAF 恢复后会累加时间补跑，且按键残留导致角色漂移 | |

**User's choice:** 由 agent 决策（askPolicy=never）
**Notes:** CONTEXT D-13..D-17；自动暂停恢复需用户确认。

---

## 减少动态效果

| Option | Description | Selected |
|--------|-------------|----------|
| 系统偏好 + 游戏内手动开关（跟随系统/开/关） | 满足 ACCESS-01/02 两个入口，手动值持久化 | ✓ |
| 仅跟随系统 | 无法覆盖系统不支持或用户只在本游戏内的需求 | |

**User's choice:** 由 agent 决策（askPolicy=never）
**Notes:** CONTEXT D-18..D-20、D-29。

---

## 本地最佳纪录

| Option | Description | Selected |
|--------|-------------|----------|
| localStorage `fcsc.records.v1`：击杀/波次/存活 | 刷新后保留，无账号、无网络 | ✓ |
| IndexedDB 或服务器榜单 | 超出范围（无后端/账号，复杂度与需求不符） | |

**User's choice:** 由 agent 决策（askPolicy=never）
**Notes:** CONTEXT D-21..D-23。

---

## 测试桥与验证

| Option | Description | Selected |
|--------|-------------|----------|
| `window.__phase4Test` 只读投影 + 浏览器驱动 | 与 Phase 1/2 既有验证路径一致 | ✓ |
| 手工目测 | 无法给出门禁证据，不可用 | |

**User's choice:** 由 agent 决策（askPolicy=never）
**Notes:** CONTEXT D-24..D-26。

---

## the agent's Discretion

- HUD 具体字号/间距（满足下限后）；音频音色参数；次级文案。

## Deferred Ideas

- 在线排行榜、账号系统、分享链接、多地图/难度（Out of Scope）。
- 屏幕阅读器完整支持与键盘全流程导航（后续增强候选）。
