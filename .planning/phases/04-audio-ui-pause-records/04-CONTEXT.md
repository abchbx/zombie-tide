# Phase 4: 双端音画、暂停与本地设置 - Context

**Gathered:** 2027-01-01
**Status:** Ready for planning
**Mode:** 自动讨论（askPolicy=never；全部假设按下文 <assumptions> 显式固定）

<domain>
## Phase Boundary

Phase 4 只交付 10 条需求，不改写 Phase 1–3 的玩法、波次或战斗规则：

| REQ-ID | 交付物 |
|--------|--------|
| VIEW-01 | 统一 HUD：生命、弹药、波次、击杀、计时，桌面与手机共享同一布局与配色 |
| VIEW-02 | 双端字体可读、对比度达可读阈值、横屏适配（安全区/地址栏高度变化） |
| AUDIO-01 | 程序合成音效（射击/命中/受伤/升级/波次）+ 背景音乐，全部代码生成、零外部音频请求 |
| AUDIO-02 | 首次真实手势后解锁 AudioContext，声音只由该次手势之后产生；M 键全局静音 |
| AUDIO-03 | 音乐与音效独立音量滑杆/百分比，设置持久化 |
| PAUSE-01 | 暂停/恢复（键盘 P、触控按钮），暂停期间游戏逻辑冻结 |
| PAUSE-02 | 失焦/切后台自动暂停，解除后不补跑时间、不残留输入 |
| ACCESS-01 | 减少动态效果开关（系统 prefers-reduced-motion + 手动开关双入口） |
| RECORD-01 | 本地最佳纪录（最高击杀、最远波次、最长存活）刷新后保留，无账号/网络 |

</domain>

<decisions>
## Implementation Decisions

### 统一 HUD（VIEW-01 / VIEW-02）

- **D-01:** HUD 采用单一状态源（HudModel snapshot），桌面与手机读取同一对象；数值只由该对象输出，不各自计算。— Reversibility: reversible
- **D-02:** 五项固定信息（生命、弹药、波次、击杀、计时）布局在逻辑视口 1280×720 的顶部条与左下角生命区；触控端按 CSS px 显示尺寸换算，字号下限 16px（触控 18px）。— Reversibility: reversible
- **D-03:** HUD 对比度目标：主文字 ≥ 4.5:1，图标/分隔线 ≥ 3:1，并避免红/绿单独承载状态（用图标+文字）。— Reversibility: reversible
- **D-04:** 横屏适配：使用 `env(safe-area-inset-*)` 内缩 HUD 命中区；当 `innerHeight` 变化（地址栏收起）时按现有 resize 路径重算 DPR/坐标，不重建状态。— Reversibility: reversible
- **D-05:** 不新增 DOM 菜单层承载 HUD；HUD 绘制在 Canvas 2D 上，触控命中区以 CSS px 计算并走既有 Pointer Events 通道。— Reversibility: reversible

### 程序合成音频（AUDIO-01 / AUDIO-02 / AUDIO-03）

- **D-06:** 全部音频由 Web Audio API 程序合成：枪声（噪声突发 + 带通）、命中（短方波）、受伤（低频锯齿）、升级（上行琶音）、波次（两音警示），背景乐为低频嗡鸣 + 节拍；零外部音频文件/请求。— Reversibility: reversible
- **D-07:** 音频引擎惰性初始化：仅在一次真实用户手势（pointerdown/keydown/touchend）事件处理器内创建 AudioContext，并继续注册同一 `unlock` 函数以防首次失败。— Reversibility: reversible
- **D-08:** 音频解锁状态机：locked → unlocking → unlocked；`ctx.state` 为 suspended 时调用 `resume()`，`resume()` 未成功前保持 muted-by-policy，播放队列仅记录最近事件不排队回放。— Reversibility: reversible
- **D-09:** 全局静音用 M 键与设置里的静音按钮；静音时主增益节点置 0（或直接 `suspend()`），不创建新声源，恢复时重新 `resume()`（若仍 suspended 则等待下一次手势）。— Reversibility: reversible
- **D-10:** 音乐/音效双通道：音乐与音效各一个 GainNode，增益值 0..100 线性映射；默认 music=40、sfx=70。— Reversibility: reversible
- **D-11:** 音量设置写入 localStorage（键名 `fcsc.settings.v1`），读取失败/不可用（file:// 隐私模式、配额、格式），自动降级为内存态并在设置面板标注"本机未持久化"，不得抛错。— Reversibility: reversible — **localStorage 在 file:// 下的可用性必须在实施阶段用真实浏览器验证；失败则降级并记录。**
- **D-12:** 音频引擎须支持 AudioContext 不可用（老浏览器/被策略阻止）的降级：无音频不崩溃，`audioAvailable=false`，设置入口显示不可用。— Reversibility: reversible

### 暂停与恢复（PAUSE-01 / PAUSE-02）

- **D-13:** 暂停由逻辑层 phase 状态控制（`playing`/`paused`），暂停期间固定步长不推进 tick、不生成波次、不推进计时；渲染循环继续以便绘制暂停遮罩与 HUD。— Reversibility: reversible
- **D-14:** 暂停入口：键盘 P 或 Esc，触控右上角暂停按钮（命中区 ≥ 44px CSS）。恢复入口：同一按键/按钮，或暂停面板上的"继续"。— Reversibility: reversible
- **D-15:** 失焦/切后台自动暂停：监听 `blur` 与 `visibilitychange`；进入时记录 `autoPaused=true`，恢复时清除所有按下的键位与触控指针状态（不残留输入），并把累加器清零、时间基准重设（不补跑）。— Reversibility: reversible
- **D-16:** 自动暂停恢复需要用户确认（点击/按键），不自动恢复计时。— Reversibility: reversible
- **D-17:** 暂停状态与 pause 原因（手动/自动）写入 `window.__gameState` 只读投影与 `window.__phase4Test` 供验证。— Reversibility: reversible

### 减少动态效果（ACCESS-01 / ACCESS-02）

- **D-18:** 动态效果开关读取系统 `prefers-reduced-motion` 作为默认值，并提供游戏内手动开关（关闭/开启/跟随系统）；手动值持久化在 `fcsc.settings.v1`。— Reversibility: reversible
- **D-19:** 减少动态效果下调用的抑制范围：屏幕震动、粒子爆发、HUD 数字弹跳、受伤闪红、镜头 look-ahead 平滑；保留关键信息反馈（血条、数字、音效不变）。— Reversibility: reversible
- **D-20:** 暂停/设置/纪录面板统一为控制台「设置面板」，棋盘/按钮式纯 Canvas 绘制；面板命中区最小 44×44 CSS px。— Reversibility: reversible

### 本地纪录（RECORD-01）

- **D-21:** 本地最佳纪录为三项：最高击杀、最远波次、最长存活秒；每局结束时更新，写入 localStorage 键 `fcsc.records.v1`，读取失败降级为内存态。— Reversibility: reversible
- **D-22:** 纪录面板在标题/结算界面显示三项历史最佳，刷新后仍存在；无网络、无账号、无分享。— Reversibility: reversible
- **D-23:** 纪录仅在本地读写，不向上传输；导出 HTML 离线打开仍按 file:// 存储语义。— Reversibility: reversible

### 测试与验证契约

- **D-24:** 为验证提供只读测试桥 `window.__phase4Test`（audioState、unlocked、muted、musicVolume、sfxVolume、reducedMotion、pauseReason、records、storageAvailable、forcePause/resumeForTest）。— Reversibility: reversible
- **D-25:** 阶段验收沿用 Phase 1/2 的只读浏览器驱动模式（`.planning/phases/.../phase4-browser-check.cjs`），不手写 HTML 替代构建。— Reversibility: reversible
- **D-26:** 不新增任何外部网络请求，保持 CSP `default-src 'none'` 与零网络。— Reversibility: reversible

### 声明与假设（assumptions，askPolicy=never 时自行决策并显式记录）

- **D-27 [assumed]:** `localStorage` 在 `file://` 下可用性未在本阶段实测；按"可用则持久化，不可用则内存降级 + 可见提示"实现，实施阶段必须用真实 Chrome/Edge 实测并记录结果，不得把「已可用」写成既定事实。— Reversibility: reversible
- **D-28 [assumed]:** 浏览器自动播放策略下 AudioContext 必须在真实手势中创建/恢复；本阶段不假设「静音即可忽略」或「自动播放必被允许」。— Reversibility: reversible
- **D-29 [assumed]:** `prefers-reduced-motion` 通过 `matchMedia` 读取；不支持时默认 false 并提供手动开关。— Reversibility: reversible
- **D-30 [assumed]:** 统一视口中字号/对比度阈值按 WCAG 2.1 AA（正文 4.5:1，UI 组件 3:1），不宣称屏幕阅读器/键盘全流程已通过。— Reversibility: reversible

### the agent's Discretion

- HUD 具体字号/间距在满足 D-02/D-03 下限后由实现决定；音频音色参数（频率、包络）由实现按 D-06 自行选定。
- 信息面板中未明确的次级文案由实现决定，但不得新增需求范围外功能（账号、在线排行、分享、联网）。

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### 路线图与需求
- `.planning/ROADMAP.md` — Phase 4 目标、5 条成功标准、依赖 Phase 3、UI hint=yes、研究说明与验证说明
- `.planning/REQUIREMENTS.md` — VIEW-01/02、AUDIO-01/02/03、PAUSE-01/02、ACCESS-01/02、RECORD-01
- `.planning/PROJECT.md` — 单文件 classic script、Canvas 2D、Web Audio、离线 file://、CSP default-src 'none'
- `.planning/research/STACK.md` — 宿主契约、播放/导出流程、验收 clean 条件
- `AGENTS.md` — 项目约束与工作流强制入口

### 既有代码
- `feicheng-shichao/game.js` — 单文件主运行时（Phase 1/2/3 已建系统、测试桥、resize/DPR/Pointer 事件）
- `feicheng-shichao/dist/index.html` — 工坊构建产物（不得手写）
- `.planning/phases/01-random-city-core/` — 既有的浏览器驱动/验证命令格式
- `.planning/phases/02-combat-slice/02-UI-SPEC.md` — 既有坐标契约与菜单/触控模式

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `feicheng-shichao/game.js` 的固定步长（FIXED_HZ=60, MAX_CATCHUP_STEPS）与 `phase` 状态机：暂停只需在 phase 上增加分支即可冻结逻辑。
- 既有 `pointer` / `KeyboardEvent.code` 输入通道：暂停键、静音键、音量滑杆都走既有输入路由器，不新增第二套事件。
- 已存在的 `window.__phase1Test`（`feicheng-shichao/game.js` L3527，仅 `location.hash === '#test'` 注册）/ `window.__gameState`（L2137）模式，可仿写 `__phase4Test`（详见 04-01 Task 3）。

### Established Patterns
- 所有代码落在单文件 classic script，无 import/require/构建。
- 无外部资源：音频必须程序合成，不能引入音频文件或 CDN。
- 构建/导出必须经游戏工坊，不手工拼 HTML。

### Integration Points
- `feicheng-shichao/game.js`：新增 AudioEngine、SettingsStore、RecordsStore、HudModel/UI 模块与 `__phase4Test` 桥。
- 新增只在 Phase 4 阶段目录下的浏览器校验驱动，不触碰其它阶段产物。

</code_context>

<assumptions>
## Assumptions（askPolicy=never 时固定，待验证）

| # | 假设 | 处置 |
|---|------|------|
| A-01 | localStorage 在 file:// 下可用性未验证 | 可用则持久化；不可用降级并显示「本机未持久化」；实施阶段必须用真实浏览器实测 |
| A-02 | AudioContext 需真实用户手势才能启动/恢复 | 仅在手势内创建/`resume()`；未解锁前不出声；不假设自动播放被允许 |
| A-03 | `prefers-reduced-motion` 可经 `matchMedia` 读取 | 不支持时默认 false，手动开关兜底 |
| A-04 | WCAG 2.1 AA 对比度阈值适用 | 文字 ≥4.5:1，UI 组件 ≥3:1；不宣称屏幕阅读器全通过 |
| A-05 | 触控安全区/地址栏变化可用 `env(safe-area-inset-*)` 与既有 resize 路径处理 | 实际表现由 Phase 4 浏览器/真机测试验证 |

</assumptions>

<specifics>
## Specific Ideas

- 设置面板以纯 Canvas 绘制，所有可点击控件缩小到 44×44 CSS px 以上；面板内同时提供静音、音量、动态效果、本地纪录。
- 暂停遮罩使用半透明暗色 + 居中「已暂停」文案与「继续」按钮，不以动画旋转干扰可读性。

</specifics>

<deferred>
## Deferred Ideas

- 在线排行榜、账号系统、分享链接、更多地图/难度 —— 超出本阶段范围，属于明确 Out of Scope。
- 屏幕阅读器完整支持、键盘全流程导航 —— 本阶段只交付对比度与字号下限；作为后续残障增强候选。

</deferred>

---

*Phase: 4-双端音画、暂停与本地设置*
*Context gathered: 2027-01-01*
