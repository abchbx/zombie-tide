<!-- GSD:project-start source:PROJECT.md -->

## Project

**废城尸潮**

《废城尸潮》是一款全新、独立的 2D 俯视自动射击生存小游戏，面向希望在电脑或手机浏览器中进行短时生存挑战的玩家。玩家在大型废弃城市中利用随机分布的掩体拉扯尸潮，通过升级强化火力，清完 8 波敌人并击败最终 Boss。

**Core Value:** 绕障碍寻找射界、拉扯尸潮并成功突围的走位手感必须清晰、流畅且有趣。

### Constraints

- **Tech stack**: 使用游戏工坊支持的纯 JavaScript ES2020+ 单文件游戏结构，无构建步骤。
- **Compatibility**: 桌面与手机现代浏览器，横屏布局；桌面支持键盘，手机支持触控。
- **Performance**: 大型地图、尸潮、弹道与粒子效果下保持流畅，避免逐帧产生大量临时对象。
- **Gameplay**: 主要障碍不可破坏且挡人挡弹；随机布局不得产生封死区域或不安全出生点。
- **Scope**: 首版为单人、单地图、普通难度、8 波完整流程。
- **Assets**: 首版使用代码绘制视觉与程序合成声音，不依赖付费 AI 素材。
- **Delivery**: 必须由游戏工坊导出独立可玩的单文件 HTML。

<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->

## Technology Stack

- **Domain:** greenfield 2D 俯视自动射击僵尸生存游戏 / 横屏 Web + 手机触控
- **Researched:** 2026-12-30
- **Confidence:** **High**（核心运行契约均来自本机已安装插件及其源码；浏览器跨版本与真机性能为 **Medium**，本研究没有把它写成已实测）

## Recommended Stack

### Core Technologies

| 技术 | 版本/基线 | 用途 | WHY / 置信度 |
|---|---|---|---|
| Vanilla JavaScript | **ES2020+** | 全部游戏代码，落在单个 `game.js` | 项目明确要求纯 JavaScript、单文件、无构建步骤；插件 collector 也是 Vanilla JS classic script，可直接被工坊内联。不得改成 TypeScript、模块依赖图或打包产物。**High（本地事实）** |
| DSH 游戏工坊 | **`@zseven-w/dsh-game-studio@0.1.0-rc.11`** | 创建、预览、构建、playtest、导出 | 当前实际安装版本；必须沿用它的 `game.json`、slot、`window.GAME`、构建与测试合约。**High（本地事实）** |
| 工坊模板 | **collector（2D）+ `orientation:"landscape"` + 逻辑视口 `1280×720`** | 初始化与主机接口基线 | 与项目指定模板一致；模板提供 Canvas、缩放、键盘、虚拟摇杆、音效与 host hook 范例。collector 本身是单屏收集/躲避 starter，不是现成僵尸生存引擎，世界相机、障碍 LOS、波次等都要在本项目重写。**High（本地事实）** |
| HTML Canvas 2D API | `CanvasRenderingContext2D`，浏览器 Widely Available 基线 | 城市、角色、弹道、粒子、HUD、菜单的程序化绘制 | 最契合“暗黑卡通矢量、代码绘制、无构建步骤”，且不需要 WebGL/3D 依赖。使用 #game 的 `getContext("2d")`，复用模板绘制尺寸换算与 DPR 处理。**High（本地要求 + 官方外部资料）** |
| Web Audio API | `AudioContext` / `webkitAudioContext`、`OscillatorNode`、`GainNode` | 程序合成射击、命中、升级、受伤音效及简单背景乐 | collector 已展示同一 API 路线；不引入音频文件、音频库或 CDN。必须在首次点击/按键后开始或 `resume()`，静音键沿用 `M`。**High（本地事实 + 官方外部资料）** |
| 浏览器输入与帧循环 | `requestAnimationFrame`、`KeyboardEvent`、Pointer Events / `pointerId` / pointer capture | 桌面 WASD/方向键、手机左摇杆与升级/暂停/静音触控 | 模板已给出 rAF、`dt` 上限 `0.05`、Pointer Events、blur/visibility 暂停模式。对角线移动需归一化；触控要按 `pointerId` 跟踪，避免滑出或双指相互覆盖。**High（本地事实）** |
| 文件运行与分发 | 单文件离线 HTML：`dist/index.html`；交付另导出 `export/<slug>.html` | 双击即玩、站内运行与最终下载 | 构建器将 `window.GAME`、slot 图片和 `game.js` 内联；页面用 `file://` 可运行，不需要静态服务器或后端。**High（本地事实）** |

### Supporting Libraries

| 库/自研模块 | 版本/基线 | 用途 | WHY / 置信度 |
|---|---|---|---|
| **无第三方游戏运行时库** | N/A | 游戏逻辑、场景、武器、敌人、UI | 离线 CSP、单脚本与双端性能要求下，自研小型 2D 系统比引入通用引擎更直接。插件自己的 React、Three.js、pngjs、undici 都不是本游戏运行时依赖。**High（本地事实）** |
| 项目内可复现 PRNG | 自研，无外部版本 | 每局障碍布局、随机选择、重开新图 | 固定 seed 可重跑同一生成案例，便于验证出生安全、连通性与多绕行路线；用“重新开始时换 seed”满足每局变化。不能只用不可复现的散点随机再靠人工目测。**High（项目推导）** |
| 项目内网格生成/寻路/LOS | 自研：固定道路骨架、阻挡网格、BFS/A* 或 flow field、射线/网格 LOS | 地图连通、敌人绕障、自动射击选敌、双方子弹遮挡 | 连通性应在生成后以可达集合验证，失败则重生成或安全修复；自动步枪必须同时满足射程、最近、真实 LOS，不能改为“全图最近”或只做视觉遮挡。**High（项目推导）** |
| 项目内空间索引与对象复用 | 自研：均匀网格/spatial hash + 按上限复用数组/对象池 | 敌人邻居、候选目标、子弹碰撞、粒子与弹壳回收 | 避免尸潮下每个实体全量两两比较及逐帧大量临时对象；对候选集排序/找最小值，而非每帧对所有实体做昂贵全排序。具体网格尺寸和上限须由真实压测定，不在 STACK 中伪造数值。**High（项目推导）** |
| 项目内程序化素材缓存 | 自研：普通 Canvas 缓存位图/图案，vector draw 复用 `path`/形状参数 | 降低城市道路与静态障碍重绘成本 | 所有美术仍由代码生成；不要依赖 `OffscreenCanvas` 作为正确运行前提，普通 Canvas 缓存即可覆盖更宽浏览器。对静态世界按区块缓存，对动态实体保留状态驱动绘制。**Medium-High（工程推导，待压测）** |

### Development Tools

| 工具 | 版本 | 用途 | WHY / 置信度 |
|---|---|---|---|
| DSH Agent Harness | **0.2.1+**；本机插件关联 `@deepseek-ai/dsh-tools@0.2.1-rc.5` | 承载游戏工坊与 Agent 工具调用 | README 明示 DSH 0.2.1+，本地 package 记录对应工具包版本与 host runtime 服务；以本机安装版本工具表为准。**High（本地事实）** |
| Node.js | **推荐 >=24.11.0** | `node --check game.js`、插件自身运行与 `--doctor` | `engines.node` 实际允许 `>=22.0.0`，但 README 要求 `24.11+`；为满足更严约束采用 24.11.0 起，不采用 22 作为交付基线。24.11.0 的官方发布页列为 LTS。**High（版本差异为本地事实；LTS 为官方外部资料）** |
| Playwright Core | **1.64.1（随插件，不另装）** | 无头 Chrome/Edge playtest、截图、状态/FPS 采样 | 版本来自已安装插件 `dependencies`；由工坊调用，游戏项目不再添加另一套 Playwright。**High（本地事实）** |
| Google Chrome / Microsoft Edge | Playwright channel 为 **`chrome` 或 `msedge`**；本机已检测 **Chrome 159.0.8154.113** | 桌面自动 playtest 与浏览器验收 | 工坊只尝试这两种系统浏览器且不自动下载；本机 Chrome 的 ProductVersion/FileVersion 为实测值。Edge 本研究未确认，因此不能把 Edge 写成已验证。**High（检测事实）；跨版本兼容 Medium** |
| `game_studio_create` / `game_studio_list` / `game_studio_versions` / `game_studio_restore_version` | 当前 `0.1.0-rc.11` 工具集 | 创建、发现项目、版本查询与恢复 | 创建必须通过 `game_studio_create`；版本工具用于可回退迭代。独立 MCP host 每次工具调用带 `workspaceDir:"D:\Personal\game"`。greenfield 项目不从任何旧仓库导入。**High（本地事实 + 项目约束）** |
| `game_studio_build` / `game_studio_playtest` / `game_studio_preview` / `game_studio_export` | 当前 `0.1.0-rc.11` 工具集 | 构建、双端测试、交互预览与最终导出 | 这是接收路径；禁止用手写 Python/Node 拼 HTML 代替 `game_studio_build`。每次源码变更后重新 build/playtest，验收后 export；build 版本和 playtest 运行证据由插件保存。**High（本地事实）** |
| 可选 `game_studio_share` | 当前插件附加工具，**不是运行或导出所必需** | 局域网内用手机实测真实触控 | 默认打开临时只读局域网链接；它是验收辅助而非游戏后端。无需公网分享，更不能用临时链接替代离线 HTML 交付。**High（本地 README/SKILL）** |

## Installation

### 1. 环境前置

### 2. 项目创建

### 3. 项目不需要执行的命令

### 4. 必须内置于 `game.js` 的主机契约

### 5. 验收契约

- **桌面 Web 横屏**：自动视口 `960×540`，`touch:false`。
- **横屏触控模拟**：WeChat `844×390`、`touch:true`；TapTap `852×393`、`touch:true`。这些是平台构图/输入参数模拟，不等于原生小程序或原生 App 运行结论。
- **Mobile Web 补充**：`game_studio_preview` 的 `web` preset 验证触控横屏与 safe-area；默认 web landscape playtest 本身没有触摸。
- **playtest 时长**：单次 `seconds` 为 **1–60**，默认 15。完整 8 波/8–10 分钟验收必须规划长流程证据；60 秒 smoke test 不能冒充完整通关。临时 `rules` 只能覆盖 manifest 已存在键。
- **clean 条件**：`errors = 0`、外部网络请求 `0`、`heroOffScreen = 0`、出现过 `playing`、若有 FPS 样本则 `fps.min >= 30`。可把 60 FPS 作为优化目标，但不能把工具硬底线误写成 60。
- **导出上限**：单 HTML 最大 `24 MiB`。构建超限是发布阻断项；先压缩/内嵌必要素材，不引入 CDN 减负。
- **失败证据**：保留 `.studio/playtests/run-*` 的错误、网络请求、phase、FPS 与截图；修复后重新 `node --check`、build、playtest，确认干净结果和最终 build 后再 export。

## Alternatives Considered

| 替代方案 | WHY NOT / 置信度 |
|---|---|
| Phaser 3 / Unity / Godot / Cocos / 其他完整游戏引擎 | 用户明确指定 `@zseven-w/dsh-game-studio`，且要求无构建、单 `game.js`。引入引擎会破坏 classic script、离线内联与交付结构。**High** |
| PixiJS + Howler 或其他渲染/音频库 | 对当前程序化 Canvas 2D 与 Web Audio 需求是额外运行时和体积；既无导入管道必要，也增加浏览器/CSP 集成面。**High** |
| Three.js / voxel（3D 模板） | 项目明确 2D；本地 Three.js `0.187.0` 只是插件自身 devDependency，不能据此拉进本游戏。**High** |
| TypeScript + Vite/Webpack/Rollup/esbuild + npm 游戏依赖 | 与“纯 JavaScript ES2020+、单文件、无构建步骤”直接冲突，并改变源码与 dist 的来源关系。**High** |
| 直接裸 HTML/Canvas、绕过 DSH 工坊 | 技术可画游戏，但不能满足用户指定工作流，也缺少宿主规定的 playtest、版本、截图与 finish 证据。**High** |

## What NOT to Use

| 不要采用 | 原因 / 置信度 |
|---|---|
| Phaser、Unity、Unreal、Godot、Cocos、Three.js、Babylon.js、PixiJS、React/Vue 游戏 UI | 不需要另一套引擎、3D/WebGL 场景图或 DOM 框架；本游戏是 Canvas 2D + 工坊。插件宿主 React 不是游戏技术栈。**High** |
| TypeScript、ES module import/require、npm 运行时依赖、Vite/Webpack/Rollup/esbuild/Babel/TSC | 源码必须是可直接内联的单个 classic `game.js` 无构建；所有模块与算法在项目内组织。**High** |
| 后端、账号、WebSocket、Firebase、API 服务、`fetch`/XHR、CDN 脚本、远程字体/图片/音频 | 构建页 CSP 为 `default-src 'none'`、`connect-src 'none'`，并要求 file:// 离线运行与零外部请求。**High** |
| Matter.js、Planck.js、通用 pathfinding/navmesh 库、逐实体 O(n²) 邻居检测 | 当前碰撞与网格寻路范围可控，自研空间索引/LOS 更小、更可审计；不得复用 collector 的小规模敌人分离循环硬撑尸潮。**High（禁止外部依赖）；具体算法性能 Medium（待压测）** |
| 外部大型素材包、付费素材、音乐文件、data URI 之外的资源加载器；多 HTML/CSS/JS 文件手工拼装 | 本项目素材须程序合成；HTML 图片/媒体只接受 `data:`/`blob:`。正式 dist 只能由工坊构建，不手工拼接。**High** |

## Stack Patterns by Variant

| Variant / 情况 | file:line | 对本项目的动作 |
|---|---|---|
| 继续维持 collector 2D | `template\collector\game.js:1-3,55-70`；`skills\game-studio\SKILL.md:14-17` | Vanilla classic script + #game Canvas；复用 window.GAME、DPR、输入、音频和 host hooks，重写游戏系统。 |
| 新增/改名 2D 角色与道具 slot | `lib\index.js:7483-7495,7683-7687`；`lib\mcp-server.js:36674-36685` | 按 JSON object/object string 的宿主差异传入 `slots`；随后由 `game_studio_build` 内联必要素材并生成 `dist\index.html`。 |
| 为每类槽生成预览 close-up | `template\collector\game.js:562,812-830`；host 合约见 `lib\index.js:4846-4847` | 保留 `drawCharacter()` 与 `window.__renderSlots`，在同一代码绘制源上支持 hero/enemy/boss/pickup/bullet/obstacle 等实际 slot，避免模板占位图继续混入正式画面。 |
| 若改为真正 3D（本项目不采用） | `skills\game-studio\SKILL.md:14-17`；`lib\index.js:7685` | 工坊提供的另一模板是 `voxel`，对应 Three.js/WebGL；这与本项目的 collector 2D 要求不符，不执行切换。 |

## Version Compatibility

| 组件 | 兼容结论 | 证据 / 风险 / 置信度 |
|---|---|---|
| `@zseven-w/dsh-game-studio` | 固定 **0.1.0-rc.11** 进行本路线图；升级后先复核合约再迁移 | 版本直接来自安装 package；rc 版本意味着不应假设跨版本工具参数恒定。**High** |
| DSH / `@deepseek-ai/dsh-tools` | 要求 **DSH 0.2.1+**；本地 API 关联 **0.2.1-rc.5** | README 与 package 对齐到同一代工具接口；只使用本机安装包实际注册的工具与参数。**High** |
| Node.js | 采用 **>=24.11.0**；不要用 22 作为验收基线 | `package.json.engines.node = ">=22.0.0"` 与 README `Node.js 24.11+` 并存，按更严格文档选 24.11+。Node 24.11.0 官方发布标为 LTS。**High** |
| Playwright Core | 使用插件内 **1.64.1**，不再安装第二版本 | 启动系统 Chrome/Edge，不使用 `npx playwright install`，也不下载浏览器。**High** |
| Chrome | 本机可执行文件版本 **159.0.8154.113**，作为当前桌面验收基线 | 来自 `C:\Program Files\Google\Chrome\Application\chrome.exe` 的 ProductVersion/FileVersion。只证明文件存在，不证明 doctor、全部玩法或 FPS 已过。**High（版本）/ Medium（运行兼容）** |
| Microsoft Edge | 插件支持的备用 channel 是 `msedge`；本研究未确认其版本 | 可实施时再 doctor/实跑；不能填写虚构 Edge 版本。**High（支持关系）/ Low（本机现状未知）** |
| Canvas 2D / Web Audio / rAF | 采用 MDN Widely Available 的成熟 API；不设臆造的最低浏览器号 | MDN 官方搜索结果显示 Canvas 与 rAF 自 2015 起广泛可用，Web Audio 自 2021-04 起广泛可用。具体现代桌面/手机浏览器兼容仍以真机验收。**Medium-High** |
| Pointer Events | 使用 Pointer Events + per-pointer 状态，桌面鼠标与移动触控共用 | 采用模板已实现的 API 路线，不注册第二套减少 mouse/touch 重复事件逻辑；iOS dual-event touch 由 preview 自测补足。**Medium-High（模板事实 + 需真机）** |
| collector / landscape | **collector 2D + landscape** 是当前模板契约；不切到 voxel | `skills/game-studio/SKILL.md:14-17` 给出 2D collector 的横屏逻辑视口 `1280×720`；`lib/index.js:7683-7687` 给出 create 参数和 slot JSON 结构。**High** |
| 单文件大小 | `dist\index.html` 必须 **<24 MiB** | `lib/index.js:425-441` 在构建时检查；程序化素材使体积更易控制。**High** |

## Sources

### 本地事实（优先于外部资料）

### 官方外部资料（仅作补充，访问日期 2026-12-30）

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `$gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `$gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `$gsd-debug` for investigation and bug fixing
- `$gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `$gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
