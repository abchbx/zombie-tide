# Phase 4: 双端音画、暂停与本地设置 - Skeleton

**Created:** 2027-01-01
**Purpose:** 定义一条端到端垂直骨架，用最小噪声验证「HUD 数据 → 音频解锁 → 暂停 → 设置/纪录持久化 → 测试桥」整条链路，再分波填充。

## 垂直骨架（Tracer）

1. **单一入口**：`feicheng-shichao/game.js` 尾部新增 `Phase4Runtime` 容器，持有一个 `HudModel`、`AudioEngine`、`SettingsStore`、`RecordsStore`、`PauseController`、`MotionGate`，并把只读投影挂到 `window.__phase4Test`。
2. **数据流**：`Simulation` 状态 → `HudModel.snapshot()` → HUD 绘制；事件（射击/命中/受伤/升级/波次）→ `AudioEngine.emit(kind)`；`phase` 变化 → `PauseOverlay` 显示；`settings/records` 变化 → `SettingsStore/RecordsStore.save()`。
3. **一条可验收路径**：真实 pointerdown 解锁音频 → 射击产生声源 → 打开暂停冻结 tick → 关闭/重开页面后设置与纪录仍在（可用时）或给出降级提示。

## 波次切分

| Wave | 计划 | 交付 |
|------|------|------|
| 1 | 04-01 | 契约基础：HudModel、统一 HUD 字色/字距、settings/records store、测试桥骨架 |
| 1 | 04-02 | AudioEngine：合成音效+BGM、手势解锁状态机、M 静音、双通道音量 |
| 2 | 04-03 | PauseController：暂停/恢复、blur/visibilitychange 自动暂停、清输入与零补跑 |
| 2 | 04-04 | MotionGate 减少动态效果 + Settings/Records/Pause 面板 + 双端适配收尾 |

## 约束

- 单文件 classic script，无 import/require/构建；不引入外部资源。
- 不修改既有测试桥语义；新增 `window.__phase4Test`。
- 所有未实测的浏览器行为标注为假设（A-01..A-05）。
