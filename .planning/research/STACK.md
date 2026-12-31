# Stack Research: 《废城尸潮》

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

```powershell
node --version
node "C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\lib\mcp-server.js" --doctor
```

预期：Node 输出 `v24.11.0` 或更高；doctor 输出本机 Chrome/Edge 可用性检查结果。

本研究会话中，直接 `pwsh` 的 PATH 找不到 `node`/`dsh`，报 `无法将“node”项识别为 cmdlet、函数、脚本文件或可运行程序的名称。`。这只记录直接 shell 环境状态，**不表示宿主内嵌运行时不可用，也不构成浏览器 playtest 已通过的事实**；实施阶段先通过工坊宿主完成 doctor/build/playtest 验证。

### 2. 项目创建

首次初始化必须用 `game_studio_create`，不要手工裸写项目文件代替创建工具：

```text
workspaceDir = "D:\Personal\game"
path         = "feicheng-shichao"
title        = "废城尸潮"
style        = "2D dark cartoon vector, post-apocalyptic city"
template     = "collector"
orientation  = "landscape"
slots        = "{\"hero\":\"幸存者\",\"enemy\":\"僵尸\",\"pickup\":\"补给\",\"background\":{\"label\":\"废城道路\",\"transparent\":false,\"size\":[1280,720]},\"boss\":{\"label\":\"Boss\",\"size\":[256,256]},\"bullet\":{\"label\":\"弹道\",\"size\":[64,16]},\"obstacle\":{\"label\":\"障碍\",\"size\":[256,256]}}"
```

本机实测 `D:\Personal\game` 已非空，而 `D:\Personal\game\feicheng-shichao` 当前不存在；`game_studio_create` 要求 **new, empty folder**，因此不能把非空工作区根目录直接作为 `path`。上述 `feicheng-shichao` 是本路线图推荐的新目录，和两个旧项目无关。

独立 MCP host 的 `slots` 类型是 **JSON object string**，所以上面保留转义后的字符串形态；DSH 内嵌插件工具则接收等价 JSON object。字符串值重命名已有 slot，object `{label, transparent, size}` 新增或重绘 slot，`null` 删除已有 slot。不要再添加 `renderer` 这种 2D 不适用的 slot。`game_studio_create` 不接受 `schema`，schema 由工具写入。

创建后硬结构如下：

```text
D:\Personal\game\feicheng-shichao\
  game.json
  game.js
  assets\<slot>.png
  dist\index.html
  .studio\versions\
  .studio\playtests\
```

宿主读取 `game.json.schema = 1`、`title`、`style`、`orientation`、`slots`、`rules`。`manifest.rules` 的键会被作为 `window.GAME.rules` 传入游戏，playtest 只能临时覆盖其中**已经存在**的键；不要添加 `autoplay`、`demo`、`bot`、`cheat` 等规则开关。

### 3. 项目不需要执行的命令

```text
不执行：npm install / pnpm install（为本游戏安装运行时库）
不执行：tsc / vite build / webpack / rollup / esbuild / babel
不执行：python 拼接 HTML 或自行复制 game.js 到 dist
```

正确循环原样保留：

```text
编辑 game.js -> node --check game.js -> game_studio_build -> game_studio_playtest
完成验收 -> game_studio_export
```

每次 `game_studio_build` 用最新 `game.js`、`game.json`、`assets\` 重建 `dist\index.html`；`game_studio_playtest` 用最新源码渲染临时运行页，不自动更新正式 build。因此交付前必须重新 build。

### 4. 必须内置于 `game.js` 的主机契约

1. 读取 `window.GAME = { title, rules, slots, assets }`；所有自定义数值放 `game.json.rules`。
2. 保留 `window.__renderSlots(size)`，返回 `{ <slot>: "data:image/png;base64,..." }`；同一绘制函数服务于游戏实体与角色缩略图。
3. 保留 `window.__gameState()`，至少返回：

```javascript
{
  phase: "title" | "playing" | "won" | "lost",
  score,
  hearts,
  fps,
  hero: { x, y },
  pickups: [{ x, y }],
  enemies: [{ x, y }],
  world: { w, h },
  heroOnScreen: true
}
```

位置统一使用同一世界空间；主角离开镜头时 `heroOnScreen:false`。可额外提供 `wave`、`ammo`、`reserveAmmo`、`reloadRemaining`、`xp`、`level`、`kills`、`seed`、`upgradeChoices`、`projectiles`、`obstacles`、`camera` 等项目字段，供 autoplay/截图排错，不改变 host 必需字段。

**波间休整与升级 overlay 不另外发明 `phase:"upgrade"`**：playtest 循环在 `phase !== "playing"` 时停止。用项目自定义 `mode`/`overlay` 表示暂停模拟或选择升级，保留外层 `phase:"playing"`；Boss 击杀后才 `won`，玩家死亡才 `lost`。

4. 提供 `window.__autoplay(state)`：playtest 约每 `100ms` 调一次，参数是当前 `window.__gameState()`；它应调用正常移动、方向、升级选择、重开等真实游戏函数。它不通过 rule/menu 暴露给玩家，不修改生命、伤害、波次规则。
5. 保留 `window.parent.postMessage({ source:"dsh-game-studio", ... }, "*")` 的错误、renders 与 state hook，使 CLI/preview 能取证。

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

**本项目固定 `collector`，不切换 variant。** 直接修改 `game.json`、`game.js` 与 `assets\` 完成玩法与美术扩展。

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

1. [PROJECT.md](<D:/Personal/game/.planning/PROJECT.md>)：游戏玩法、双端、性能、文件与无构建约束。
2. [已安装 package.json](<C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/package.json>)：`0.1.0-rc.11`、Node engines、DSH tools 与 Playwright 版本。
3. [插件 README](<C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/README.md>)、[INSTALL.md](<C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/INSTALL.md>)：DSH/Node/浏览器要求与命令；其中 Node 版本差异已显式处理。
4. [game-studio SKILL.md](<C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/skills/game-studio/SKILL.md>)：collector/voxel、创建、build、playtest、preview 与导出入口。
5. [collector game.js](<C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/template/collector/game.js>)、[collector game.json](<C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/template/collector/game.json>)：Vanilla JS、Canvas、输入、帧循环、音频、slot 与 host hook。
6. [插件 lib/index.js](<C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/lib/index.js>)：CSP/内联构建（330-441）、export（4508-4516）、合约与浏览器（4846-4901）、autoplay（5368-5409）、clean（5525）。
7. [插件 lib/mcp-server.js](<C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/lib/mcp-server.js>)：独立 MCP 的 `workspaceDir` 与工具输入。
8. 本机可执行文件检查：`chrome.exe` 的 ProductVersion/FileVersion = `159.0.8154.113`。

### 官方外部资料（仅作补充，访问日期 2026-12-30）

1. [Node.js 24.11.0 (LTS) 官方发布页](https://nodejs.org/en/blog/release/v24.11.0)：官方搜索结果显示 2025-10-28 发布并标记 LTS。
2. [MDN Canvas API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)、[MDN requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)、[MDN Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)：API 成熟度与浏览器基线。
3. [Playwright 官方文档](https://playwright.dev/)：用于理解 channel 自动化背景；实际版本与 channel 启动行为仍以本地插件 package/源码为准。

外部页面本轮直接抓取失败（返回 SSRF blocked），因此没有声称已阅读完整外部正文；外部搜索结果只补充官方发布与 API 基线，**所有决定性版本及运行契约均有本地文件依据**。

*researched: 2026-12-30 | commit_docs: false | scoped_research: true | scope: stack*
