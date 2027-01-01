---
phase: "4"
slug: "audio-ui-pause-records"
status: approved
shadcn_initialized: false
preset: none
created: "2027-01-01"
reviewed_at: "2027-01-01"
---

# Phase 4 — UI Design Contract

> 静态契约：从既有代码与 CONTEXT 锁定决策推导；本文件不宣称任何游戏内视觉或音频门禁已运行。

## Design System

| Property | Value |
|----------|-------|
| Tool | none（Canvas 2D 程序绘制，无组件库、无外部字体） |
| Preset | not applicable |
| Component library | none |
| Icon library | none（全部代码绘制：三角/圆/条） |
| Font | 系统字体栈 `system-ui, -apple-system, "Segoe UI", sans-serif` |

## Spacing Scale

声明值（4 的倍数，CSS px；逻辑 1280×720 视口内按既有缩放换算）：

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | 图标与文字间隙 |
| sm | 8px | 紧凑控件间距 |
| md | 16px | 默认元素间距、HUD 内边距 |
| lg | 24px | 区块间距 |
| xl | 32px | 面板外边距 |
| 2xl | 48px | 面板主分隔 |
| 3xl | 64px | 面板外边距上限 |

Exceptions: 触控命中区最小 44×44 CSS px（无障碍最小目标，不按 4 倍数列入）。

## Typography

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body | 16px（触控 18px） | 400 | 1.4 |
| Label | 16px（触控 18px） | 600 | 1.3 |
| Heading | 24px | 700 | 1.2 |
| Display | 36px | 800 | 1.1 |

字号下限：任何 HUD 数值与可点击文字 ≥ 16px（触控 ≥18px）。

对齐说明（W-05 裁定：改 SPEC 对齐下限，PLAN 负责把现有像素值提升到本表）：现有 `feicheng-shichao/game.js` L1977（14px monospace，seed/tick/fps）、L1980（15px sans-serif，操作提示）、L2010（14px sans-serif，标题面板说明）均低于下限，由 04-01 Task 1 第 7 步统一提升为 ≥16px（触控 ≥18px）。现有暂停遮罩卡片底色 `#142329` 由 04-03 Task 1 第 4 步改为本表 Secondary `#16202a`；暂停遮罩文案统一为单一「继续游戏」，现有 L2073「重开」与 L2077「P 继续 · R 重开」由 04-03 Task 1 第 4 步移除。

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | #0b0f14 | Canvas 背景、暗色遮罩 |
| Secondary (30%) | #16202a | 面板/暂停遮罩卡片 |
| Accent (10%) | #f2b33d | 仅用于：波次提示、升级高亮、主按钮（继续） |
| Destructive | #e5484d | 仅用于：生命值归零警示、重置纪录 |

Accent 保留用途：波次提示、升级高亮、主按钮（继续）——不用于全部交互元素。

对比度：主文字 #e8edf2 对 #0b0f14 ≥ 12:1；次文字 #a9b4c0 对 #0b0f14 ≥ 7:1；强调 #f2b33d 对 #0b0f14 ≥ 8:1。图标/分隔线 ≥ 3:1；红/绿不单独承载状态。

## Copywriting Contract

| Element | Copy |
|---------|------|
| Primary CTA | 继续游戏 |
| Empty state heading | 暂无本地纪录 |
| Empty state body | 完成一局后，这里会显示你的最佳击杀、波次与存活时间。 |
| Error state | 本机未持久化（存储不可用）：设置与纪录只在本次会话有效。 |
| Destructive confirmation | 重置本地纪录：确定清除全部本地最佳纪录？此操作不可撤销。 |

## Component Inventory

本阶段无组件库；以下为 Canvas 内自绘控件清单（实施时须出现）：

| Component | 说明 | 命中区 |
|-----------|------|--------|
| HudTopBar | 生命、弹药、波次、击杀、计时 | 只读 |
| PauseOverlay | 半透明暗色 + 「已暂停」+ 继续按钮 | 继续按钮 ≥ 44×44 CSS px |
| SettingsPanel | 静音、音乐/音效滑杆、动态效果三态、重置纪录 | 所有可点项 ≥ 44×44 CSS px |
| RecordsPanel | 三项本地最佳（击杀/波次/存活） | 只读 |
| TouchPauseButton | 右上角暂停图标按钮 | ≥ 44×44 CSS px |

## UI Considerations

适用状态梳理（静态分析，非探针运行结果）：

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| empty | RecordsPanel | ✅ covered | 显示「暂无本地纪录」及说明文案，不显示 0 作为假纪录。 |
| error | SettingsPanel/RecordsPanel | ✅ covered | 存储不可用时显示「本机未持久化」提示，游戏与音频继续可用。 |
| long-text | HudTopBar | ✅ covered | 数值宽度固定预留位，超出按 clamp/截断，不挤压波次与生命。 |
| overflow | SettingsPanel | ✅ covered | 小视口下纵向滚动，不裁切可点击项。 |
| zero-one-many | RecordsPanel | ✅ covered | 0 项走空态；1 项与多项同布局。 |
| one | PauseOverlay | ✅ covered | 单一恢复入口「继续游戏」，不堆叠多个主按钮。 |

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | none | not required |
| third-party | none | not required |

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS
- [x] Dimension 7 Inventory Provenance: PASS

**Approval:** approved 2027-01-01（静态自审；未运行游戏内验证）
