# Phase 4: 双端音画、暂停与本地设置 - Research

**Researched:** 2027-01-01
**Domain:** Canvas 2D HUD / Web Audio 程序合成 / 暂停状态机 / 无障碍 / 本地持久化
**Confidence:** 代码侧事实 High（来自本 worktree 源码与既有产物）；浏览器运行时行为 Medium（**本阶段不把未实测行为写成事实**）

<research_summary>
## Summary

Phase 4 在既有单文件 `feicheng-shichao/game.js`（classic script，无构建）上新增五个内聚模块：HudModel、AudioEngine、SettingsStore/RecordsStore、PauseController、ReducedMotionGate，并以只读测试桥 `window.__phase4Test` 暴露状态。全部必须保持：零外部请求、CSP `default-src 'none'`、`file://` 离线可运行、单 HTML < 24 MiB。

**关键约束与证据边界：**

1. **`feicheng-shichao/game.js` 现状**（worktree 文件 200450 B，SHA-256 `b6e8394785701aff40d2b5709bff887ec305d30a87de3f994b786ad21fcdb729`）：源码中**没有** `AudioContext`/`webkitAudioContext`/`OscillatorNode`/`createGain`/`localStorage`/`sessionStorage`/`prefers-reduced-motion` 关键字（0 命中）；已有 `visibilitychange` 监听（1 处）。→ Phase 4 的音频、持久化、减少动态效果全部为新增。
   - 现成的暂停骨架：Phase 2 分支的 `phase` 状态机含 `title|playing|paused` 与 `pause`/`resume`/`restart` 命令、`announcements` 事件（`feicheng-shichao/game.js:1363-1392,1410`（当前 worktree 源码已包含））。Phase 4 的暂停逻辑必须沿用该 phase 语义而不是另起一套。
2. **自动播放策略（A-02，未实测，不得写成事实）**：AudioContext 在无用户手势时通常为 `suspended`；本项目要求「首次点击/按键后开始或 resume()」，因此 AudioEngine 必须惰性创建并在 `pointerdown`/`keydown` 等真实手势处理器内 `resume()`。本阶段**不假设**自动播放被允许，也不假设静音可绕过策略。
3. **`localStorage` 在 `file://` 下可用性（D-27，未实测）**：不同浏览器/隐私模式对 `file://` 的 localStorage 行为不一致；必须按「探测→可用则持久化，不可用则内存降级 + UI 提示」实现，并在实施阶段用真实 Chrome/Edge 实测记录，不得预先断言可用。
4. **`prefers-reduced-motion`（A-03）**：经 `window.matchMedia('(prefers-reduced-motion: reduce)')` 读取，变更用 `addEventListener('change')`/`addListener` 兜底；不支持时默认 false 并提供手动开关。
5. **横屏/安全区（A-05）**：`env(safe-area-inset-*)` 仅在 CSS 中可用，Canvas 内需通过读取 `getComputedStyle` 或使用既有 resize 路径换算；地址栏收起导致 `innerHeight` 变化时必须走既有 resize 重算 DPR/坐标，不能重建游戏状态。

<phase_requirements>
## Phase 4 Requirements

| ID | Research Support |
|----|------------------|
| VIEW-01 | HUD 单一状态源 + 顶栏/左角固定信息；见 §HUD |
| VIEW-02 | 字号下限与 AA 对比度、safe-area、横屏 resize；见 §HUD |
| AUDIO-01 | Web Audio 程序合成全部音效与 BGM；见 §Audio |
| AUDIO-02 | 手势解锁状态机 + M 全局静音；见 §Audio |
| AUDIO-03 | 音乐/音效双增益通道 + 持久化；见 §Audio |
| PAUSE-01 | phase 状态机 + 暂停/恢复入口；见 §Pause |
| PAUSE-02 | blur/visibilitychange 自动暂停、清输入、零补跑；见 §Pause |
| ACCESS-01 | 系统偏好 + 手动减少动态效果开关；见 §Access |
| ACCESS-02 | 抑制范围清单；见 §Access |
| RECORD-01 | localStorage `fcsc.records.v1` + 不可用降级；见 §Records |
</phase_requirements>

## Technical Findings

### HUD

- **绘制层**：Canvas 2D，逻辑视口 1280×720，既有 `ctx.setTransform(dpr,0,0,dpr,0,0)` 让 HUD 以 CSS px 单位绘制（Phase 2 UI-SPEC 坐标契约）。
- **数据模型**：`HudModel.snapshot(state)` 返回 `{hp,maxHp,ammo,ammoReserve,wave,waveTotal,kills,elapsedSec}`；渲染只读该对象。
- **字号**：桌面最小 16px，触控最小 18px CSS px；按钮/命中区最小 44×44。
- **对比度**：主文字/数值 ≥ 4.5:1，图标/分隔 ≥ 3:1；不使用红/绿单独承载状态。
- **安全区**：HUD 容器内缩读取 safe-area 值（桌面通常 0）；resize 时重算。
- **避免逐帧分配**：HUD 文本若每帧 `fillText` 可接受，但格式化字符串缓存到变更时；不要在每帧 `new` 大对象。

### Audio（Web Audio API）

- **合成器最小集**：
  - 枪声：白噪声缓冲（一次性预生成 `AudioBuffer` 1–2s 复用）+ bandpass（1800 Hz, Q 1.2）+ 包络 0.02–0.12s。
  - 命中：square 220–440 Hz，短包络 0.05s。
  - 受伤：sawtooth 110 Hz 下滑，0.15s。
  - 升级：triangle 上行琶音（C5-E5-G5-C6，每音 0.06s）。
  - 波次：two-tone 边沿方波 440/660 Hz。
  - BGM：低频 oscillator 60–120 Hz + 低通 + LFO 呼吸；不引入采样文件。
- **节点预算**：全局 `masterGain → muteGain → {musicBus, sfxBus}`；每声源用完 `disconnect()` 回收；同一帧同类型音效限并发（如枪声最多 3 个）。
- **手势解锁状态机**：`locked → unlocking → unlocked`。只有 `pointerdown/keydown/touchend` 处理器调用 `AudioEngine.unlock(event)`；`AudioContext` 只能在 unlock 路径内创建（`new (window.AudioContext||window.webkitAudioContext)()`），创建成功后若 `ctx.state !== 'running'` 再 `await ctx.resume()`；失败保持 locked 并在下一次手势重试。解锁前的事件进 `pendingRecent`（只保留最近 8 条，**不排队回放**）。
- **静音**：M 键与设置按钮切换 `muted`；静音时 `muteGain.gain.value = 0` 且不再创建新声源；恢复时不自动重排；若 `ctx.state==='suspended'`（如后台被系统挂起）则等待下一次手势 `resume()`。
- **双音量**：`musicBus`/`sfxBus` 的 `gain.value = v/100`（0..100 线性映射），默认 music=40、sfx=70；写入 settings。

### Pause

- **逻辑层**：`phase === 'paused'` 时 `step()` 不推进 `tick`/`playingTick`，不处理移动，不推进波次/计时；rAF 仍运行以绘制遮罩与 HUD。
- **入口**：键盘 `KeyP`/`Escape`，触控 HUD 右上角暂停按钮；恢复：同键/按钮或暂停面板「继续」。
- **失焦自动暂停**：`window.blur` 与 `document.visibilitychange`（hidden）→ 若 `playing` 则进入 `paused` 且 `pauseReason='auto'`；恢复需用户确认（点击/按键）。
- **清输入**：进入暂停时清空键盘按下集合、pointerId 活跃集合、拖拽向量；恢复后不残留任何移动/射击输入。
- **零补跑**：暂停期间不累加 `dt`；恢复时把累加器/上次时间戳重置为当前，设置 `maxCatchUpSteps` 上限仍生效。

### Access（减少动态效果）

- **读取**：`const mq = window.matchMedia('(prefers-reduced-motion: reduce)')`；`settings.reducedMotionMode ∈ 'system'|'on'|'off'`（默认 `system`）；`effectiveReducedMotion = mode==='on' || (mode==='system' && mq.matches)`。
- **抑制范围（D-19）**：屏幕震动、粒子爆发（降为单帧标记/上限降低）、HUD 数字弹跳、受伤闪红、镜头 look-ahead 平滑（直接 snap）；保留血条、数值、音效。
- **非动态依赖**：游戏正确性不依赖被抑制的效果；关闭动画不改变逻辑结果（仅在渲染/相机层做分支）。

### Records

- **三项**：`bestKills`、`bestWave`、`bestSurvivalSec`（取整秒）；每局结束（胜利/失败/手动重开结算）时以 `Math.max` 更新。
- **存储**：`fcsc.records.v1` JSON `{bestKills,bestWave,bestSurvivalSec,updatedAt}`（与 04-01 Task 2、04-UI-SPEC 统一，唯一 schema）；读取失败/解析失败回退默认 0 并继续运行；写入用 try/catch 捕获 `QuotaExceededError`/`SecurityError`。
- **降级**：`storageAvailable=false` 时只在内存保存并在面板显示「本机未持久化（存储不可用）」。
- **无网络**：不发送任何请求，不触碰 `connect-src`。

## Validation Architecture

- 沿用 Phase 1/2 的只读 Playwright 驱动（`.planning/phases/01-random-city-core/phase1-browser-check.cjs` 模式）：新增 `phase4-browser-check.cjs` 从工坊构建后的 `dist/index.html` 加载，经 `window.__phase4Test` 断言：
  1. 首次真实 pointerdown 前 `audioState==='locked'`；之后 `unlocked`（或记录浏览器拒绝的实测结果）。
  2. 静音后 `muted===true` 且新声源计数为 0。
  3. 暂停期间 `tick` 不变；失焦→恢复后 `tick` 不出现补跑（回放窗口内 tick 增量 ≤ 上限）。
  4. 设置/纪录写入后 `page.reload()` 仍存在；若不可用则降级路径显式可见。
  5. 减少动态效果开启时抑制范围生效、关闭时恢复。
- 不以 60 秒 smoke 冒充完整通关；任何未实测行为保持「待验证」标注。
- 行号校正（2027-01-01 实测，取代上文旧引用）：暂停冻结点为 `game.js` L1426（`step()` 无条件 `tick++`）与 L3699-L3710（paused 分支仍调用 `step()`）；既有测试桥为 L3527 `window.__phase1Test`；`window.__gameState` 在 L2137 注册（`gameState()` 定义于 L2100-L2128）。

## Sources

- 本机源码：`feicheng-shichao/game.js`（worktree 200450 B / SHA-256 `b6e839…b729`）；当前 worktree 源码中 `phase` 状态机（`feicheng-shichao/game.js:1363-1392,1410`）。
- 项目文档：`.planning/PROJECT.md`、`.planning/ROADMAP.md`、`.planning/REQUIREMENTS.md`、`.planning/research/STACK.md`。
- 浏览器 API 行为：按「必须验证的假设」处理（A-01/A-02/A-03/A-05），本文件不给出「已实测」结论。
