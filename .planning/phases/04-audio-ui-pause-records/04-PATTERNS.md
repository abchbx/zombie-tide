# Phase 4: 双端音画、暂停与本地设置 - Patterns

**Mapped:** 2027-01-01
**Source of truth:** `feicheng-shichao/game.js`（worktree 200450 B，SHA-256 `b6e8394785701aff40d2b5709bff887ec305d30a87de3f994b786ad21fcdb729`）

## 模式复用总表

| 需求 | 既有模式（可复用） | 新增内容 | 禁止做法 |
|------|-------------------|----------|----------|
| VIEW-01 | 顶部 HUD 既有绘制函数与 `ctx.setTransform(dpr,...)` | `HudModel.snapshot()` 单一数据源 | 桌面/手机各算一套数值 |
| VIEW-02 | 既有 resize / DPR 处理路径 | 字号下限、AA 对比度、safe-area 内缩 | 每帧读 `getComputedStyle` |
| AUDIO-01 | 无（源码 0 处 AudioContext） | `AudioEngine` 聚合 6 类合成音 + BGM | 引入音频文件或 CDN |
| AUDIO-02 | 既有 `keydown` 处理器与 `M` 键位语义 | unlock 状态机、muteGain | 无手势自动播放 |
| AUDIO-03 | 既有键盘/指针输入路由 | `musicBus`/`sfxBus` 双增益 | 用 DOM `<input type=range>` 破坏单文件 Canvas |
| PAUSE-01 | `phase` 状态机（`title/playing/paused`）+ `announcements` | 暂停遮罩与暂停面板 | 另起 second 状态机 |
| PAUSE-02 | 既有 `visibilitychange` 监听（1 处） | `blur`、清输入、零补跑基准重置 | 恢复时累加 `dt` |
| ACCESS-01 | 无（0 处 `prefers-reduced-motion`） | `matchMedia` + 手动开关三态 | 只在 CSS 侧做、Canvas 不感知 |
| ACCESS-02 | 既有粒子/震屏/相机平滑参数 | 抑制分支开关 | 抑制改变逻辑结果 |
| RECORD-01 | 无（0 处 localStorage） | `fcsc.records.v1` + 降级 | 网络/账号/IndexedDB |

## 代码位置与命名（实施约定）

| 模块 | 位置建议 | 关键符号 |
|------|----------|----------|
| 设置存储 | `game.js` 新段 `SettingsStore` | `fcsc.settings.v1`、`load()`/`save()`/`isPersistent` |
| 纪录存储 | `game.js` 新段 `RecordsStore` | `fcsc.records.v1`、`bestKills`/`bestWave`/`bestSurvivalSec` |
| 音频 | `game.js` 新段 `AudioEngine` | `unlock()`、`setMuted()`、`setMusicVolume()`、`setSfxVolume()`、`state` |
| 暂停 | 复用 `phase` | `pause(reason)`、`resume()`、`pauseReason` |
| 减少动态 | `game.js` 新段 `MotionGate` | `effective()`、`setMode()` |
| 测试桥 | 文件末 | `window.__phase4Test` |

## 反模式（本项目明确禁止）

- 用 DOM 覆盖层做 HUD/菜单 → 破坏单文件 Canvas 契约与坐标一致性。
- 用 `setTimeout` 驱动游戏计时 → 与固定步长/暂停语义冲突。
- 暂停时 `cancelAnimationFrame` 后不重设时间基准 → 恢复瞬间时间暴涨。
- 为持久化引入外部库或 IndexedDB → 增加体积与异步失败面，需求只需三项数值。
- 把 `localStorage` 可用性写成既定事实 → 本阶段列为 A-01 待验证假设。

## 现有代码的已知事实（核对过）

- `visibilitychange` 已有监听：`feicheng-shichao/game.js`（源码命中 1 处）；Phase 4 需检查其现有行为是否已暂停，避免双重暂停逻辑。
- `phase` 的 `pause`/`resume` 命令与 `announcements` 事件在当前 worktree 的 `feicheng-shichao/game.js:1363-1392`（`reset/phase`）与 `:1410`（仅 playing 推进）可见；Phase 4 实施前须确认当前 worktree 的 `game.js`（200450 B 版本）是否已包含这些符号，若未包含则由本阶段引入。

