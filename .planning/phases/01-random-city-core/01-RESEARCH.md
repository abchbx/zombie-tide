# Phase 01 Research: 可探索的随机城市内核

**Phase:** 01-random-city-core  
**Researched:** 2026-12-30  
**Confidence:** **High**（宿主契约、项目约束、算法身份）；**Medium**（世界尺寸、移动/镜头手感与批测耗时尚未原型校准）  
**Research mode:** generic-agent workaround；按 `gsd-phase-researcher` 的内容质量门执行  
**Sources tier:** 本地项目/安装源码优先，外部官方资料与学术资料补充；配置未呈现 source tier，分层方式为本研究采用的默认值  
**Classification:** `classified-researcher`（default — no harness API discovered）；`init.phase-op` / `research-plan` / `classify-confidence` 工具入口在当前 generic-agent 运行时不可调用，已按相同文件证据与成果门手工执行，不伪称 typed agent。

---

## 1. User Constraints

<user_constraints>
Skills are ON; no phase SPEC file or workflow setting was present in the supplied material; Nyquist validation is OFF. All items below are binding context. `USER AUTHORITY` items override confidence tags. This research proposes the phase's technical design; it does not reopen settled decisions.

### Locked Decisions (from D:\Personal\game\.planning\phases\01-random-city-core\01-CONTEXT.md)
- **D-01:** 从地图一端移动到另一端的目标体感约 45 秒，为 8–10 分钟短局保留拉扯空间并减少空路。[USER AUTHORITY]
- **D-02:** 固定街道骨架采用网格主路+环形支路，主要路线受阻时存在方向清楚的替代环路。[USER AUTHORITY]
- **D-03:** 中心广场、医院、车站、加油站作为四个不可进入的视觉地标，帮助玩家在滚动地图中辨认方位。[USER AUTHORITY]
- **D-04:** 地图外圈由坍塌高架、封城路障和成排废车构成废墟封锁带，不采用无世界内解释的隐形墙。[USER AUTHORITY]
- **D-05:** 采用宽街+成簇掩体；玩家可以边打边退，也需要通过换位获得射界。[USER AUTHORITY]
- **D-06:** 以街区为单位从多种掩体组合中抽取并改变朝向，避免逐件完全随机造成的别扭布局。[USER AUTHORITY]
- **D-07:** 主路允许尸潮展开，少量小巷形成窄捷径；玩家可钻小巷，重型敌人与 Boss 绕主路。[USER AUTHORITY]
- **D-08:** 阴影、车顶等非贴地装饰不参与碰撞；贴地底座轮廓是角色、验证僵尸与双方弹体共用的唯一障碍几何。[USER AUTHORITY]
- **D-09:** 每局从通过安全与连通验证的随机区域出生，不固定中心广场。[USER AUTHORITY]
- **D-10:** 开场约 1 秒略拉远镜头，显示最近地标与两条可通行路线，然后回到正常视野。[USER AUTHORITY]
- **D-11:** 出生空间为开阔多出口街口，至少有两条不同方向的可通行路线。[USER AUTHORITY]
- **D-12:** 连续重开避开上一局出生区域，并优先改变出生朝向，降低重复感。[USER AUTHORITY]
- **D-13:** 桌面移动轻快直给：按下即走、松开即停、转向直接，不加入明显惯性。[USER AUTHORITY]
- **D-14:** 镜头平滑跟随并向移动方向小幅前移，停下后缓慢回中，不向自动瞄准目标偏移。[USER AUTHORITY]
- **D-15:** 斜向碰墙后沿墙滑动，避免被小拐角黏住；不采用碰墙反弹。[USER AUTHORITY]
- **D-16:** 镜头在地图边缘停止并不显示外部空白，角色仍可继续靠近边缘。[USER AUTHORITY]

### Agent's Discretion
- 具体世界尺寸、角色速度、相机前移量与平滑时间由规划和可玩原型校准，服务 D-01 与 D-13–16 的体感。[USER AUTHORITY]
- 种子 PRNG、街区模板数据结构、连通与双路线验证、不同体型 clearance、固定步补步上限、确定性状态哈希及测试接口属于技术设计，不再询问用户。[USER AUTHORITY]
- 视觉地标的具体图形、街区装饰与颜色由代码绘制实现，保持统一暗黑卡通矢量风格；不引入外部素材。[USER AUTHORITY]

### Deferred Ideas
None — discussion stayed within phase scope. [USER AUTHORITY]

### Phase Boundary
本阶段交付可行走的城市、统一几何及非正式玩法验证实体。正式自动步枪/伤害、喷吐者、触控、敌潮、成长、Boss、波次与结算均不在本阶段扩展；几何测试夹具不能演变成第二套正式战斗系统。 [USER AUTHORITY]
</user_constraints>

<phase_requirements>

| REQ-ID | Verbatim requirement (USER AUTHORITY) | Research implications |
|---|---|---|
| MAP-01 | 玩家可以在一张大型废弃城市中移动，镜头随玩家滚动并正确处理地图边界。 | 大世界坐标独立于视口；固定步角色控制；有边界的连续跟随镜头和约 1 秒开场环顾。 |
| MAP-02 | 玩家每局都会进入街道骨架固定、废车/路障/碎石等主要障碍随机落位的城市。 | 固定道路/地标 socket；按街区抽模板、朝向和掩体组合；可复现 run seed；验证失败重试或安全替换。 |
| MAP-03 | 玩家获得的每张随机地图都经过出生点安全、全图连通和多条可绕行路线验证，失败布局会被重试或替换。 | 普通/重型两套 clearance；可达集合；点容量最大流证明双内部不相交路径；有上限修复、重生成和预验证 fallback。 |
| MAP-04 | 玩家和僵尸会被不可破坏的主要障碍阻挡，双方子弹也会被同一障碍几何阻挡。 | 唯一贴地底座数组；移动圆扫掠；LOS/双方弹体 segment cast；共享 epsilon 与最早命中。 |
| INPUT-01 | 桌面玩家可以使用 WASD 或方向键移动。 | `KeyboardEvent.code`；同轴相反键抵消；斜向归一；每 tick 命令采样、即起即停、失焦清键。 |

</phase_requirements>

<context_files>
已读取：`01-CONTEXT.md`、`REQUIREMENTS.md`、`STATE.md`、`ROADMAP.md`、`research/STACK.md`、`research/ARCHITECTURE.md`、`research/PITFALLS.md`、`research/SUMMARY.md`、项目 `AGENTS.md`、游戏工坊 collector 的 `game.js`、`skills/game-studio/SKILL.md`。另读了安装版 `package.json` 与 `lib/mcp-server.js` 的实际工具及 telemetry 合约。当前 `D:\Personal\game` 未发现 `SKILL.md`，项目技能目录为空或不存在；未安装任何技能/依赖。`feicheng-shichao` 的 `Test-Path=False`，尚无游戏项目；本研究未创建它。按 greenfield 指令未读取或复用 `zombie-siege` / `zombie-dungeon`。 [VERIFIED: local filesystem probe, 2026-12-30]
</context_files>

---

## 2. Executive Summary

### Recommended stack
- **单个 Vanilla JavaScript ES2020+ classic `game.js` + Canvas 2D + 无运行时依赖 + `@zseven-w/dsh-game-studio@0.1.0-rc.11` collector/landscape。** **Confidence:** High，安装版 `package.json:2-3` 与 `SKILL.md:14-22` 直接证实。不得引入 TS、import/export、打包器、物理/寻路 npm 包或第二份 HTML 源。
- **固定街道骨架 + 16 world-unit 模板量化 + 普通/重型两份 clearance 导航派生。** **Confidence:** High（数据结构由 D-02–08/11 推出，具体尺寸为 Medium）。物理底座的渲染、碰撞、导航、LOS、双方弹体只允许读取同一 `world.obstacles`。
- **32 位自包含 PRNG（推荐 `xoshiro128++`，按官方参考实现手工移植）+ 按职责派生子流；每次 attempt 用 hash 派生，禁止失败重试扰动其它系统。** **Confidence:** High（算法身份与操作来自 [CITED: http://xoshiro.di.unimi.it/xoshiro128plusplus.c]；浏览器移植/测试尚待实施）。
- **60Hz 整数 tick + 每帧最多补 5 步 + 单帧 wall delta 截断 100ms；后台/失焦清空累积与输入。** **Confidence:** High（项目风险门 [VERIFIED: D:\Personal\game\.planning\research\PITFALLS.md:100-110]）。5 步是本次统一选择，不沿用其它段落中的 6 步候选。
- **角色与测试僵尸采用连续圆扫掠 + 切线/分轴剩余位移滑动；弹道采用每 tick 连续 segment cast，静态障碍与测试目标统一比较最早 `t`。** **Confidence:** High，直接落实 D-08/D-15 和 `PITFALLS.md:30-45`；不是“先移动再重叠修正”。

### Key insight
**先让地图质量和几何成为可重放的证明，再让它成为城市。** 10,000 个 seed、五组几何夹具和 30/60/120Hz 同命令流重放，是 Phase 1 的核心交付；镜头与暗黑卡通渲染建立在这些确定性内核之上。此判断修正了先做正式战斗、最后补地图验证的顺序风险。 [VERIFIED: D:\Personal\game\.planning\research\SUMMARY.md:75-85]

**本阶段纯模拟可在无 DOM 环境推进，但只有浏览器/Node 的真实跨刷新率测试完成以后，才可声明确定性通过。** 项目 `STATE.md:72-76` 明确记录这些证据尚未产生。

### Entrance assumptions → responses factored into design
1. **[ASSUMED] 世界可取 5120×3840、角色速度 120 world u/s。** → 从西门到东门直线约 42.7 秒，轻度绕行后作为约 45 秒校准起点；任何 seed 的路线实测超时则调速度/布局，而不是改验收定义。
2. **[ASSUMED] 预验证 fallback 在本阶段完成制作。** → 运行时所有 50 次生成与 4 次局部修复均失败时，仍只展示通过同一验证器的安全布局；若 fallback 也失败则停止开本局并报告错误。
3. **[ASSUMED] 同一构建、同一 JS 引擎内可达成命令流重放一致。** → 30/60/120Hz 人工调度必须先证明；跨浏览器位级一致不是预设成果，Chrome/Edge 分叉时先定位数学/顺序依赖再决定是否增加量化规范。

---

## 3. Architectural Responsibility Map

### Hard system topology

```text
真实键盘 / __autoplay(state)
              │ 仅生成玩家动作
              ▼
       InputRouter（按键状态、事件序号）
              │ 每个模拟 tick 采样 Command
              ▼
       FixedStepSimulation（唯一权威写入者）
       ├─ RunState / RunController（开始、重开、出生选择）
       ├─ Player + 两类测试 Zombie + 双方测试 Projectile
       ├─ GeometryService（唯一几何查询入口）
       │    └─ world.obstacles（贴地底座唯一事实源）
       └─ 纯整数 tick、seed 子流、权威状态哈希

MapGenerator → MapValidator → accepted MapData
                     │ 失败见证：cut / unreachable / unsafe
                     └→ 有界局部修复 / attempt 重生成 / safe fallback

权威快照 ──只读──► Camera / Renderer / HUD / __gameState()
                   表现状态不能反写物理、命中、seed 或 tick
#test → 隔离 Simulation 实例；不能直接修改当前玩家 RunState
```

| 模块 | 拥有的状态 | 职责 | 不得拥有 |
|---|---|---|---|
| `PlatformAdapter` | Canvas、DPR、resize、rAF 时间戳 | #game Canvas、CSS→backing 换算、单一循环和一次事件注册 | 世界坐标、角色位置、碰撞；按设备旋转重置世界（反模式来源：collector `game.js:890-903`）。 |
| `InputRouter` | `KeyW/A/S/D`、四方向键、事件序号 | WASD/方向键映射、相反键抵消、blur 清键、输出动作 | 直接写 `hero.x/y`、自行计算帧移动。 |
| `MapGenerator` | seed、attempt、模板/socket 目录 | 固定街道和地标底座、街区掩体抽取、候选出生区 | 为了“通过”而临时放宽碰撞/半径；调用 `Math.random()`。 |
| `MapValidator` | 派生 clearance、BFS/max-flow witness | 安全、可达、双路线及重开候选约束 | 另建障碍坐标；用一条 BFS 冒充双路线。 |
| `GeometryService` | 唯一底座数组及静态 broad phase | overlap、sweepAndSlideCircle、segmentCast、最早命中 | 读取美术包围盒/车顶/阴影；阵营专用物理分支。 |
| `FixedStepSimulation` | tick、实体、命令游标、权威 RNG | 固定顺序更新并生成哈希快照 | DOM/Canvas/Audio/Date.now/rAF 决定逻辑结果。 |
| `Camera` | center、zoom、look-ahead、intro tick | 视觉跟随、缓回中、边界夹取、1 秒环顾 | 读取瞄准目标；推动角色；改变世界尺寸。 |
| `TelemetryBridge` | 只读适配后的快照 | `window.GAME`、`__gameState()`、`__autoplay(state)`、`__renderSlots(size)` | 声明不存在的插件 seed/hash/test API；用假 pickups/enemies 骗默认 autopilot。 |

**状态所有权边界：**模拟写权威位置、半径、路径索引、弹体前后位置和事件；渲染层只读。相机不是权威 hash 的输入。输入不在 DOM 回调里直接改位置，而要进入统一命令流。`GAME.rules` 仅由宿主注入启动配置。 [VERIFIED: C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\lib\mcp-server.js:36668-36727]

---

## 4. Standard Stack

### Core Technologies

| 技术 | 版本/基线 | 本阶段用途 | WHY / 置信度 |
|---|---|---|---|
| JavaScript | ES2020+ classic script | 所有生成、几何、输入、固定步与绘制代码 | 单文件无构建是唯一源，符合工坊内联。High [VERIFIED: D:\Personal\game\.planning\research\ARCHITECTURE.md:118-158] |
| 游戏工坊 | `0.1.0-rc.11` | create/build/playtest/preview，保留宿主合约 | 实际本地版本；不是游戏运行时物理或 seed 测试包。High [VERIFIED: C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\package.json:2-3] |
| collector | 2D、landscape、逻辑基准 1280×720 | 借鉴 Canvas/输入/尺寸/telemetry 接口 | 模板明确支持此视口。High [VERIFIED: C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\skills\game-studio\SKILL.md:14-22] |
| Canvas 2D | `#game.getContext('2d')` | 城市底座、装饰、角色、HUD | 同模板已证实 Canvas 获取与 world/HUD transform 分离。High [VERIFIED: ...\template\collector\game.js:55-70,481-506] |
| rAF | 浏览器原生 | 只驱动调度和绘制；不等同逻辑步长 | callback 带时间戳且 one-shot，须由 accumulator 转 tick。[CITED: https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame] |

### Project-owned infrastructure

| 自研件 | 固定选择 | WHY / 置信度 |
|---|---|---|
| PRNG | `xoshiro128++` 四 uint32 state；`Math.imul`、位移、异或、`>>>0`；`nextFloat=nextU32()/4294967296` | 参考实现：`(s0+s3)` 左旋 7 后加 `s0`，状态含 `s1<<9` 与 `s3` 左旋 11；适合 JS 32 位整数。[CITED: http://xoshiro.di.unimi.it/xoshiro128plusplus.c] High（算法）/ Medium（移植待测） |
| seed 派生 | 固定 `mix32` avalanche（明确常量、位移、`Math.imul`）；`layoutSeed=mix32(runSeed ^ generatorTag ^ attempt)` | 每次 attempt 独立；重试不会多消耗共享 spawn/fx 流。High（确定性推导），具体常量以固定测试向量锁定。 |
| 随机整数 | `randomInt(n)` 使用 rejection sampling，不直接用 `%n` | 避免模偏差；抽模板与 spawn 可复现。Medium-High（工程选择）。 |
| 导航 | 16-unit 格、4 邻接用于验证；测试寻路可 8 邻接但禁止切角 | 48-unit 小巷需要比 32 更细的 clearance 栅格；普通和重型分别构建。Medium（待批测校准）。 |
| 双路线 | 节点拆分、内部点容量 1、起终点容量 2、BFS 增广最多两次 | `maxFlow>=2` 是两条内部点不相交路径的图论证明；辅以出口方向/阻断重放。[CITED: https://algorithm.tamnd.com/vertex-disjoint-paths/] High |
| 状态哈希 | 稳定顺序二进制字段 + `DataView` little-endian + 双 FNV-1a 32（`Math.imul`） | 只作回归指纹，不作密码学用途；双 32 比单 hash 更易识别歧义。Medium（实现待测）。 |

**Package Legitimacy Audit: N/A — no new runtime dependencies.** 不新增 npm game package，也不修改项目 package manifest。现有游戏工坊只按锁定安装版调用；`xoshiro128++` 仅参考公开算法手工移植，保留来源注释，不引入包管理器依赖。

---

## 5. Architecture Patterns

### Pattern 1: 固定骨架、街区模板与 `MapData`

**What:** 城市拓扑固定，障碍组合受 socket 约束地随机；生成成功后才构造不可变 `MapData`。  
**When to use:** 同时满足 D-02–12 的固定骨架、随机掩体、地标、小巷与安全出生。  
**Trade-off:** 模板需要配套验证数据，不如无约束散点自由；换来方向感、可批量证明与调参可控。

**建议数据结构（JSDoc 形状；不是插件 API）：**

```js
// 研究用结构示意；实际代码仍落在单 game.js 的分区内。
MapData = {
  generatorVersion: 1,
  runSeed: uint32, layoutSeed: uint32, attempt: uint8,
  world: { w: 5120, h: 3840, tileSize: 32, navCell: 16 },
  roads: [{ id, axis, center, width, kind, nodeIds }],
  blocks: [{ id, bounds, templateId, rotation, collateralSeed }],
  landmarks: [{ id, kind, blockId, footprintId, perimeterPortalIds }],
  // 唯一可碰撞事实源：全部是贴地 AABB，按 id 稳定升序。
  obstacles: [{ id, kind, minX, minY, maxX, maxY, templateId, optional }],
  // 渲染装饰只带 visualBounds；没有 colliderId 就永不进入几何查询。
  decorations: [{ id, parentId, visualBounds, drawKind, rotation }],
  spawnZones: [{ id, areaId, position, facing, safeRadius,
                 egressPortalIds, introLandmarkId }],
  routeProbes: [{ id, fromSpawnZoneId, toPortalId, bodyClass }],
  validation: { normalHash, heavyHash, witnessIds, fallbackId }
};

CoverTemplate = {
  id, version, allowedBlockKinds: ['street'|'alley'|'lot'],
  // 以 16 world units 为量化单位；只旋转 0/90/180/270°，保持 AABB 身份。
  localBases: [{ id, kind, x, y, w, h, optional, priority }],
  visualOnly: [{ parentBaseId, drawKind, offsetX, offsetY }],
  requiredClearSpans: [{ side, minWidth, bodyClass }],
  egressSockets: [{ id, x, y, direction }],
  spawnSockets: [{ id, x, y, sector, introLandmarkKind }],
  allowedRotations: [0, 1, 2, 3], weight: uint32
};
```

**固定骨架建议：**
- 外圈可行走主路中心线：`x=256/4864`、`y=256/3328`；内部主路：`x=1408/2560/3712`、`y=1280/2304`。主路净宽初始 192 world units，形成网格与多个环路。服务支路连接街区 `branchSockets`，净宽初始 96。D-02 直接决定此拓扑。
- 四个地标位于不同街区的固定 socket：中心广场居中央街区，医院居西北，车站居西南，加油站居东北；底座封锁室内，只开放有道路的环形周边。地标画出大型轮廓、名称符号/色彩和周边道路，不创建“看似可进”的门口。D-03 决定存在与辨识度，具体美术不需再问。
- 废墟封锁带沿世界周界生成有间隙外观的坍塌高架/封城路障/废车，但底座拼成连续 AABB；不可见的 `world` 数值边界只作防御性夹取，不承担画面解释。D-04/D-16。
- 主路内每个掩体簇必须为重型保留起始至少 80 world-unit 的连续净通道；小巷净宽起始 48，角色直径 32、重型直径 56，因此前者可过、后者不可过。这里只是模板预约束，最终仍以实际 clearance 验证为准。 [ASSUMED: starting dimensions]

**坐标系必须唯一：**

| 坐标 | 范围/单位 | 用途 |
|---|---|---|
| world | world units；初始 `0..5120 × 0..3840` | 角色圆心、底座 AABB、LOS、弹体、路线 hash |
| layout tile | 32 world units | 美术/街区对齐，不单独决定碰撞 |
| nav cell | 16 world units；初始 320×240 cells | 按半径派生 clearance；`idx=gy*320+gx` |
| logical view | 1280×720 world units（zoom=1） | 横屏相机视口；resize 不改变地图 |
| CSS / backing store | CSS px / `CSS×min(DPR,2)` | 仅最终绘制/输入换算，不乘进物理 |

```text
fitScale = min(cssW / 1280, cssH / 720)
sx = ox + (1280*fitScale)/2 + (worldX-cameraX) * fitScale * cameraZoom
sy = oy + ( 720*fitScale)/2 + (worldY-cameraY) * fitScale * cameraZoom
worldX = cameraX + (sx-ox-(1280*fitScale)/2)/(fitScale*cameraZoom)
worldY = cameraY + (sy-oy-( 720*fitScale)/2)/(fitScale*cameraZoom)
```

`ox/oy` 是 CSS letterbox offset；backing store 只额外乘 DPR。模板已有 `render()` 分离 world transform 与 `ctx.setTransform(dpr,0,0,dpr,0,0)` 的 HUD transform。 [VERIFIED: C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\template\collector\game.js:481-506]

### Pattern 2: seed、重开与 spawn selector

**只在新局边界获取熵。** RunController 可用 `crypto.getRandomValues` 产生一次 `sessionSeed`，或通过测试显式注入；游戏内所有选择都映射成 seed 参数。不要以 `Math.random()` / wall clock 推进地图。模板的 `rand()` 是 `Math.random()` 包装，不能继承。 [VERIFIED: ...\template\collector\game.js:256-258]

- 子流职责：`map`、`spawn`、`fx`；后续阶段再加入 `wave`、`loot`、`upgrade`。本阶段不生成长系统，但保留派生标签。
- `layoutSeed = mix32(runSeed ^ VERSION_TAG ^ Math.imul(attempt+1, ATTEMPT_SALT))`；`attempt` 从 0 开始。某个失败种子的任意 retry 都能由 `(runSeed,attempt)` 完全复现。 [VERIFIED requirement: D:\Personal\game\.planning\research\PITFALLS.md:17-23；具体公式 ASSUMED]
- `spawnRng` 对通过验证的 spawnZones 做 Fisher–Yates 排序；首先排除 `previous.areaId`，再在剩余项中优先选择 `facing !== previous.facing` 的候选；无候选才允许同朝向、绝不返回上一区域。首局无 previous。
- `RunState.previousSpawn` 是会话级重开输入，进入重放命令元数据；不是由相机或 fx RNG 决定。连续重开只创建新 `RunState` 并清输入/命令游标/累积器，不新增 rAF/listener。D-12 + `PITFALLS.md:100-110`。
- `fxRng` 可以驱动非贴地装饰与粒子，但不得影响 `obstacles`、出生、验证、路线、实体 ID 或状态 hash。

### Pattern 3: 批量验证、修复与回退

**每张地图按以下固定顺序接受或拒绝：**

1. **结构与出生安全。** ID 唯一、AABB 有限且正尺寸、底座不出世界、装饰无 collider；`overlapCircle(spawn,r=16)` 无接触；半径 96 world units 的开阔区无底座；每个 spawn 至少两个 egress socket，并有两条方向象限不同的出口。初始敌人排除半径起始值 `max(3× fastestEnemySpeed, 0.75×720)=540`，为方便关卡余量建议 **576 world units**；数值来自项目规则推导加 prototype margin。 [VERIFIED base rule: D:\Personal\game\.planning\research\PITFALLS.md:17-26；576 ASSUMED]
2. **两套 clearance。** 对同一底座按 `(radius + CONTACT_SKIN)` 膨胀，nav cell 中心圆与任一膨胀底座相交则阻塞；`normal=16`、`heavy=28` 是起始值。普通集合必须连通所有 spawnZones、地标周边、主路/支路检查点及小巷两端；重型集合只需连通指定主路、地标周边与重型/Boss 路径 socket，刻意不把普通小巷纳入重型目标集，落实 D-07。
3. **双路线。** 对地图中每个参与出生抽取的 spawn→其每条路线 probe，在相应 clearance 图上做节点拆分；玩家出生区验证 normal，重型/Boss 路线 socket 验证 heavy 主路。向 super-source 按 N/E/S/W 四个首出口扇区各提供容量 1 的边，源和目标允许 2。两次单位增广成功才接受。这样同时证明“内部点不共享”及“起点离开象限不同”，不是一条最短路的两个变体。只有验证通过的 spawnZones 才进入抽取。
4. **可展示性。** `introLandmarkId` 与两个 egress 点在 `INTRO_ZOOM_OUT=1.18` 视野内可容纳；容纳比例上限 1.35，超过就把该 spawn 标为不可选，不重新询问玩家。
5. **保存见证。** 报告通过版本、seed、attempt、spawn、fallBackId、路径首 tick 方向、两个路径 cell 列表的 hash、输入参数与失败类别。完整 cells 只在失败/抽样报告中保存，避免批量报告膨胀。

**双路线核心伪代码：**

```text
split every nav cell v into v_in -> v_out with capacity 1
source and sink internal capacity = 2
for each free 4-neighbor edge u↔v: u_out→v_in and v_out→u_in, capacity 1
connect S to four source-exit sectors, each sector capacity = 1
connect sink t with capacity 2
augment with deterministic adjacency order at most twice
accept only when flow == 2
reconstruct both paths; require exitSector differ and internal cell intersection = ∅
```

**修复/重生成硬上限：**
- 同一个 `runSeed` 最多 **50 个 candidate attempts**（`0..49`），全过程最多 **4 次局部修复**。这落实 `PITFALLS.md:22` 的 50 次上限，并把修复也计入住总工作量。
- 失败产生 unreachable set、min-cut 或 unsafe socket witness；局部修复只删/替换 `optional=true` 的掩体簇，永久街道、地标、废墟边界、角色半径和净宽断言不可修改。修复后从头跑完整验证，不沿用旧 BFS 结果。
- 50 次仍失败时，从至少 **8 张随本阶段交付并全部预验证的 `SAFE_FALLBACKS`** 中用 seed 确定性选 1 张；fallback 仍运行同一验证器。若其失败，抛出本地可见错误且不开始该 run，绝不展示未验证布局。
- 禁止 `while (true)`。任何修复循环都按 repair counter 递减，fallback 选择只有一次。10,000 seeds 中 fallback 占比 **>1% 即套件失败并返回修生成器**，不能因为玩家拿到了安全图就掩盖生成缺陷。 [VERIFIED threshold: D:\Personal\game\.planning\research\PITFALLS.md:22-26]

### Pattern 4: 唯一几何服务、LOS、双方测试弹体

**底座形状只用 AABB。** 车辆/路障/碎石可绘制为任意卡通形状，但角色和弹体只看到其贴地矩形底座；旋转仅为 quarter-turn，交换宽高。阴影、车顶、火光、文字、废墟高架的上层装饰均不投影碰撞。

**角色/僵尸：连续 + 滑动。** 选择连续圆-vs-expanded-AABB sweep，而不是离散位置重叠。角色每 tick 最大起始位移仅 `120/60=2`，看起来离散也许够用，但连续方案能让测试重型、后续冲撞与高速移动共用同一服务，避免 Phase 2/3 重写。信心 High（D-08/MAP-04 和 `PITFALLS.md:30-45` 推导）。

```text
remaining = normalizedInput * speed / 60
repeat at most 3 contacts:
  hit = earliest swept center point against all obstacle AABBs expanded by radius
  if none: position += remaining; done
  position += remaining * max(0, hit.t - TIME_EPS)
  remaining *= (1-hit.t)
  remove the remaining displacement component on hit.normal
  (x 法线只清 x 分量；y 法线只清 y 分量；角落双法线则停止)
preserve tangential component → wall slide; no bounce reflection
```

每轮以 `(t, obstacle.id)` 排序解决同刻命中；接触稳定使用统一 `GEOMETRY_EPS`；不能“墙后退一步后随机弹开”。3 次接触耗尽仍有剩余量则停止该 tick，并计 `sweepContactCap`，这是一种失败信号而不是穿墙 fallback。连续圆移动依赖 `GEOMETRY_EPS` 不随阵营变化。 [ASSUMED: iteration cap/epsilon values will be calibrated]

**弹体：连续 segment cast。** 每 tick 保留 `previousPosition` 与 `nextPosition`；对静态底座使用 segment-AABB slab query。射线方向某轴为 0 时，起点不在该 slab 内才算 miss；禁止直接算 `1/0` 后以 NaN 漏检。对测试僵尸可查询 swept point-circle，双方弹体使用同一函数，只改变 `targetMask`。将墙、角色的命中统一按 `(t, kindPriority, stableId)` 排序；墙先于后方的目标。`t ∈ [0,1]`。slab 法的 API 形态与 epsilon 惯例也可对照 Recast 的实现。[CITED: https://raw.githubusercontent.com/recastnavigation/recastnavigation/9f4ce64458dfae86e1239c525ddc219c4e9e06f1/RecastDemo/Source/Sample_TempObstacles.cpp]

**LOS：** 从同一角色中心/合法枪口到目标中心调用 `segmentCast`，不容许另写“只遍历 tile”的近似 LoS。贴墙枪口先归约非法状态；本阶段只记录 `visibleTestTargetIds` 与测试弹体 `hitObstacle/hitTarget`，不实现自动步枪、伤害或换弹。

**导航与移动关系：** clearance BFS 证明静态连通，测试僵尸的 path 只给 waypoint；实际每一步仍走 `sweepAndSlideCircle`。4 邻接验证天然禁止切角；若测试寻路用 8 邻接，则两个相邻正交 cell 都必须合法，防止从障碍对角穿过。

### Pattern 5: 输入、固定步与确定性重放

**桌面即时移动：**
- `KeyboardEvent.code` 只保存 `KeyW/A/S/D`、`ArrowUp/Down/Left/Right`；方向键 `preventDefault()`，忽略 `event.repeat` 对状态的影响。`WASD` 不依赖键盘语言布局；这是项目架构已确定的接口。 [VERIFIED: D:\Personal\game\.planning\research\ARCHITECTURE.md:110-114]
- `moveX=(right?1:0)-(left?1:0)`，`moveY` 同理；同轴两键抵消。`(±1,±1)` 乘固定 `Math.SQRT1_2`，不要每次依赖可变 delta 或叠加后变慢。松开后的下一 tick 向量即 0，没有 speed easing/加速度。
- DOM 事件只更新按键状态和事件序号；在模拟 tick 边界生成 `Command{tick,seq,action,a,b}`；真实输入与 `__autoplay` 共用这条命令通道。
- `blur/visibilitychange` 清全部键、`accumulator=0`、`lastTimestamp=null`；恢复后从下一 rAF 重新开始，不追补后台 2 秒。暂停产品 UI 本阶段不扩展，只处理技术生命周期。

**调度参数统一：**

| 常量 | 起始值 | 说明 / 失败信号 |
|---|---:|---|
| `SIM_HZ` | 60 | `tick` 为整数；所有计时用 tick；模拟 `dt=1/60`。 |
| `MAX_FRAME_DELTA_MS` | 100 | 超长帧截断并累计 `clampedWallMs`。 |
| `MAX_CATCHUP_STEPS` | **5** | 单次 rAF 最多 5 tick；超出完整 tick 丢弃并累加 `droppedSimTimeMs`，不是后台快进。 |
| `REPLAY_LENGTH` | 3600 ticks | 同一命令流跑 60 模拟秒；30Hz 每帧 2 步、60Hz 1 步、120Hz 每两帧 1 步。 |
| `HASH_INTERVAL` | 60 ticks | 每秒指纹 + state-changing event 指纹，便于定位第一次分歧。 |

rAF 的 `now` 只填累加器，逻辑读取 `tick`。同一 `seed + generatorVersion + canonical command stream` 下，三种人工刷新率调度产生完全相同的 hash 序列；不是拿不同 wall-clock 键盘事件做不可控比较。30/60/120Hz 结论必须以 `PITFALLS.md:100-110` 的同一输入日志为准。

**规范命令与哈希：**
- 命令排序键 `(tick, seq)`，action 是本地枚举：`START / KEY_STATE / MOVE_VECTOR / RESTART`；本阶段测试机器人只生成 MOVE_VECTOR/KEY_STATE 等价输入，不直接赋值位置。
- 每 tick 固定处理：开始/重开命令 → 当前移动向量 → 玩家 sweep → 测试僵尸路径与 sweep → 双方测试弹体 segment cast → 几何事件 → 哈希。不得由数组删除/空间 bucket 遍历顺序改变实体顺序，统一稳定 ID。
- hash 包含 schema/generatorVersion、seed/attempt、tick、地图底座、玩家/测试僵尸位置半径、测试弹体前/后位置与 hit、各权威 RNG state、路径索引及 spawn 选择。
- hash 排除 wall timestamp、rAF accumulator、FPS、Canvas/DPR/CSS、audio、camera、decorations、fx RNG 和插值。
- 原始坐标用 `DataView.setFloat64(..., true)` 写入可复用 scratch；hash 用两个不同 offset basis 的 FNV-1a 32 组合报告。另输出量化调试坐标（如 1/4096 world unit）仅帮助定位，不代替原值 hash。
- **只承诺先证明同构建/同引擎；跨浏览器差异不得用“只 hash 整数”掩盖。** 若 Chrome/Edge 原值不同，记录第一个 divergent tick 和字段，禁止悄悄降低 hash 精度。

**项目自有测试缝（不是插件提供的 API）：**

```text
window.__phase1Test = {
  version,
  generate(runSeed, attempt),
  validate(mapData),
  runSeeds({ start, count }),
  runGeometryFixtures(),
  replay({ seed, commands, scheduleHz }),
  runReplayMatrix({ seed, commands, rates: [30,60,120] }),
  runAll(options)
}
```

仅在 `location.hash === '#test'` 注册；每个调用创建隔离 Simulation。`runAll` 可分块让出主线程，但 seed 顺序/算法顺序不变。限制 `count≤10000`、replay ticks 有上限，避免测试参数把页面永久占住。**绝不能把它写成 `game_studio_playtest` 已能调用的参数；官方工具只执行真实 `__gameState` / `__autoplay` 合约。** [VERIFIED: ...\lib\mcp-server.js:33218-33227,33639-33759]

### Pattern 6: 跟随、开场环顾与地图边界

**Camera 是表现状态，固定 tick 更新以便重放镜头测试，但不进入权威 gameplay hash。**

- 正常跟随：目标焦点为 `player + normalizedMove * LOOKAHEAD`；起始 `LOOKAHEAD=96 world units`。`focusHalfLife=0.10s`、`aheadHalfLife=0.12s`、停止后的 `recenterHalfLife=0.35s`；固定 tick 的插值系数 `1-2^(-dt/halfLife)`，不要截图帧率相关 `lerp(0.1)`。
- 不向任何敌人/瞄准目标看；停止时只让 look-ahead 归零、镜头回到玩家，不突然硬切。范围调参：look-ahead 64–128，跟随 half-life 0.06–0.16s，回中 0.25–0.60s。 [ASSUMED: prototype calibration]
- **60 tick 开场：**前 12 tick 从正常跟随进入概览；13–35 tick 保持概览；36–59 tick 回到正常跟随。`zoom=1/1.18` 表示拉远，显示 spawn 登记的最近地标与两条已证明的出口路线，可叠两条短暂方向提示；输入仍有效，不锁玩家。
- 相机可视世界尺寸为 `1280/zoom × 720/zoom`；每次平滑与 zoom 后都执行 `cameraX=clamp(cameraX,vw/2,world.w-vw/2)` 和 Y 同理。该 clamp 只作用于镜头，不能把角色夹到屏幕或地图中心；角色由废墟底座与物理世界边界约束。D-16。
- 近边界前方 look-ahead 会被边界夹取，禁止露黑边。若视口大于地图，虽当前 5120×3840 不会出现，也实现 `camera=center` 防御分支。
- 截图视觉检查：四个世界角落、中心、intro 中点/结束、斜向走墙、停止回中；`heroOnScreen` 按真实屏幕包围盒计算。项目的 1 CSS px 坐标往返门保留到后续触控输入，但本阶段先验证 landmark 屏幕坐标和 camera clamp。 [VERIFIED base gate: D:\Personal\game\.planning\research\PITFALLS.md:114-126]

---

## 6. Don't Hand-Roll

| Already solved by template/platform | 复用/借鉴方式 | 不重写的理由 |
|---|---|---|
| #game Canvas、fill viewport、DPR cap | 保留 `document.getElementById('game')`、2D context、`resize()` 的 CSS/backing store 思想 | 模板 `game.js:55-70,880-904` 已有可运行基线。世界尺寸逻辑必须从 resize 中剥离，不能复用“屏幕变、世界也变”。 |
| world render 与 HUD transform 分离 | 保留 `ctx.setTransform` 分层模式 | 模板 `game.js:481-506`；但屏幕震动 `Math.random` 不进入权威 RNG。 |
| WASD/方向键键盘表与 `preventDefault` | 使用 `KeyboardEvent.code` 重写为 InputRouter，借鉴键集合与失焦清理 | 模板 `game.js:192-219,354-376` 仅证明事件模式；其可变 dt 与直接位移不是本阶段内核。 |
| 宿主四 hooks 与错误 postMessage | 保留 `window.GAME`、`__gameState()`、`__autoplay(state)`、`__renderSlots(size)` 的真实形状 | 插件直接调用 `window.__gameState()` 和 `window.__renderSlots`，playtest 只认定 `phase/title/playing/...`。 [VERIFIED: ...\lib\mcp-server.js:33218-33227,33639-33665] |
| 工坊创建、构建、游玩验收 | 实际调用 `game_studio_*` 工具 | rc.11 明确 create/build/playtest 参数；无需自造 HTML 拼接或下载浏览器。 |

**不要引入第三方物理、导航、噪声或随机库。** 一方面项目禁止运行时依赖，另一方面本阶段的 AABB、圆、BFS、单位最大流都有小而可测试的实现边界。**不要泛化 navmesh、RVO、ML 地图生成**：近年 PCG 研究仍把 forward/backward reachability 作为 softlock 的核心证据；本阶段直接连通集合 + min-cut 才是对需求的正确复杂度。[CITED: https://dl.acm.org/doi/10.1145/3723498.3723844]

---

## 7. Common Pitfalls

### Pitfall 1: “有路”不等于有两种体型都可通过的绕行
- **What goes wrong:** 玩家可钻小巷，重型被放进去；或 BFS 两次都返回同一路径。
- **Why:** 未膨胀底座、只测普通 radius、重复 BFS 代替点不相交证明。
- **How to avoid:** 16/28 两套 clearance；节点拆分 maxFlow≥2；额外记录出口扇区与阻断见证。
- **Detection:** `heavyDisconnected>0`、`routePairFailures>0`、路径内部 cell 交集非空都失败。

### Pitfall 2: 装饰与碰撞/LoS/弹体几何漂移
- **What goes wrong:** 阴影挡人、车顶挡弹；视觉车已移动但隐形底座还在。
- **Why:** 每种查询使用各自美术 bounds。
- **Detection:** 五组夹具在相同底座/输入上对角色、两种测试僵尸、双方弹体和 LoS 断言同一 hit id/t；debug overlay 中底座与 queries 必须重合。 [VERIFIED: D:\Personal\game\.planning\research\PITFALLS.md:30-47]
- **Sibling subsystem:** Phase 2 自动瞄准、Phase 3 Boss 冲撞之后只能加 fixture，不得复制 `GeometryService`。

### Pitfall 3: 高刷新率或后台恢复改变逻辑
- **What goes wrong:** 120Hz 移动翻倍，低 FPS 跨薄墙，后台一次补完。
- **Why:** 直接采用模板 `hero.x += speed * frameDt` 或 accumulator 无上限。
- **Detection:** 三套人工 rAF 序列的同 tick hash 不同；2 秒后台注入后 `tick` 突增 120；同键连续重开产生多个 listener。 [VERIFIED contrast: collector `game.js:354-376,789-799`]

### Pitfall 4: spawn RNG 污染地图 RNG，失败 seed 无法重现
- **What goes wrong:** 换出生朝向或整改失败次数后，障碍布局改变。
- **Why:** 所有系统共享 `Math.random` 或一条 PRNG 流。
- **Detection:** `(runSeed,attempt)` 两次地图 hash 不同；只增加 fx draws 后地图/战局 hash 变化即失败。

### Pitfall 5: 模板单屏收集逻辑被误当城市内核
- **What goes wrong:** 随机散布、中心出生、全图最近敌、每帧敌人 O(n²)、靠 pickups 引导 autopilot。
- **Why:** 直接继承 `spawnPickup/spawnEnemy/update`。
- **Detection:** 出现模板 meadow/lantern 主题、只认 `pickups` 自动试玩、中心固定 spawn；Phase 1 explorer 无正式收集逻辑。保留的是宿主、输入与坐标换算模式，不是收集玩法。

---

## 8. Code Examples

以下均为**研究伪代码/契约片段**，不是已写入游戏的实现；遵守单 classic `game.js`，不引入模块或依赖。

### A. 可复现子流与固定测试向量

```js
// 接口伪代码。官方参考常量与每一步须配 uint32 测试向量。
state = seedFourWords(mix32(runSeed ^ STREAM_TAG));
valueU32 = xoshiro128plusplusNext(state); // 返回 0..2^32-1，所有中间值 >>>0
value01 = valueU32 / 4294967296;           // [0,1)，不会返回 1
index = unbiasedIndex(state, templateCount); // rejection，不是 valueU32 % n
layoutSeed = mix32(runSeed ^ VERSION_TAG ^ Math.imul(attempt + 1, ATTEMPT_SALT));
```

**固定向量：**实现时先保存官方参考实现前若干个 `nextU32`，再保存 `(runSeed=0,attempt=0)` 的完整 map hash；不能只比较两个 JS 调用“看起来相等”。[CITED algorithm: http://xoshiro.di.unimi.it/xoshiro128plusplus.c]

### B. 移动与命中接口

```js
// 仅 GeometryService 可查询 world.obstacles。
contact = geometry.sweepAndSlideCircle(
  { x, y, radius }, { x: moveX * speed / 60, y: moveY * speed / 60 }
);
wallOrTarget = geometry.castFirst(
  previousPosition, nextPosition,
  { ownerFaction, targetMask, radius: projectileRadius }
);
losHit = geometry.castFirst(muzzle, targetCenter,
  { ownerFaction, targetMask: STATIC_ONLY, radius: 0 });
visible = losHit === null; // Phase 1 只记录，不选择正式武器目标
```

**失败分支：**起始 overlap 为非正常状态，报告 `{entityId,obstacleId}` 且测试失败；不能不断向外迭代直到穿墙。`contact.hitCount===3` 仍有剩余位移时停止并记录 cap event。

### C. 重放调度

```js
// 同一 pre-recorded tick commands，三种渲染调度不能改变 simulation。
for each rate in [30,60,120]:
  sim = createSimulation({ seed, generatorVersion: 1 });
  for each synthetic frame in schedule[rate]:
    repeat(frameStepsFor(rate)): sim.step(commandsFor(sim.tick));
    renderOnly(sim.previous, sim.current, interpolationOnly);
    if (sim.tick % 60 === 0) hashes[rate].push(sim.authoritativeHash());
assert hashes[30] equals hashes[60] equals hashes[120];
assert hitEventTuples equal; assert final positions bits equal;
```

这条重放调度只驱动 Simulation；无需运行真实 30/60/120 秒墙钟测试来伪装结果。另以浏览器真实 rAF 做一次 smoke 检查 accumulator 接线。

### D. 真实宿主 telemetry

```js
// __gameState 只读真实权威数据；pickups 本阶段为空，enemies 为真实测试实体。
// positions 全是 world units；heroOnScreen 只在真实可见时省略/为 true。
{
  phase: 'title'|'playing'|'won'|'lost',
  score: 0, hearts: 1, fps: measuredDisplayFps,
  hero: { x, y }, pickups: [], enemies: [{ x, y }],
  world: { w: 5120, h: 3840 }, heroOnScreen: true
}
```

`__autoplay(state)` 为探索 fixture 选择真实 waypoint，再向同一个 InputRouter 发移动命令；不 teleport、不直接添加 enemies/pickups、不更改 seed。宿主约 10Hz 调用它的事实源于 `mcp-server.js:33740-33759`。`__renderSlots(size)` 继续用代码绘制的 hero/enemy/obstacle，且 `window.__inRenderSlots=true` 时不推进模拟。

---

## 9. State of the Art

- **继续采用图遍历证明可达与 softlock，而不是只看视觉效果。** 2025 年 FDG softlock 论文摘要仍明确 forward/backward reachability；本阶段无单向门，双向 BFS 等价于同一无向连通集合，随后用点容量最大流补足“能绕”。 [CITED: https://dl.acm.org/doi/10.1145/3723498.3723844]
- **Menger / vertex-disjoint path 的节点拆分是双绕行的直接标准工具。** 源/汇例外容量、内部点容量 1，最多找两次增广路即可回答 `≥2`，无需引入完整通用图库。[CITED: https://people.math.carleton.ca/~kcheung/math/notes/MATH3802/06.html]
- **32 位 PRNG 的当前实用实现仍是轻量、可复现、明确位宽的生成器。** `xoshiro128++` 官方 32 位参考可用 JS `Math.imul`/位运算精确实现；不伪造 64 位 BigInt 热循环，也不把密码学随机用于每帧。[CITED: https://xoshiro.di.unimi.it/xoshiro128plusplus.c]
- **rAF 只应作为浏览器呈现时钟。** MDN 仍将其定义为重绘前 one-shot callback；多回调同帧可获相同 timestamp，因此本项目只创建一个 rAF，并以 tick 独立权威时间。[CITED: https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame]
- **不追用超出本阶段规模的“现代”功能。** WebGL/navmesh/RVO/机器学习生成都增加新 Layer 5 运行时与验证面，而不会更直接地回答 seed 安全、普通/重型连通或同底座弹体问题。后续尸潮 flow-field 是后续阶段决策，不提前实现。

**技术克制结论：**这个城市的先进性表现为可重放的验证证据、统一几何与输入手感，而不是依赖数量。

---

## 10. Assumptions Log

| Assumption | If wrong | How to validate |
|---|---|---|
| 5120×3840、速度 120、主路 192、小巷 48 是可用起点 | 长轴穿越不达 45 秒；角色/重型通道关系失真 | 固定 seed 机器人测合法路线长度/秒；截图比较宽街与小巷；必要时调世界/速度/模板参数，不改 D-01 目标。 |
| navCell=16 能兼顾窄巷精度与 10,000 seed 性能 | 双路线验证耗时过长或边界采样不稳定 | 记录 p50/p95/max generation+validation ms；比较保守 4 邻接与 navCell=32 的失败案例，优先修栅格规则而非跳过验证。 |
| 50 candidates + 4 repairs + 8 safe fallbacks 足够 | fallback 率 >1% 或仍出现无效图 | 套件直接失败；保存所有失败 seed 到永久回归，按 witness 修模板权重/socket。 |
| xoshiro128++ JS 移植与 FNV hash 可稳定性工作 | 固定向量/重放 hash 不一致 | 对官方 PRNG 向量逐字校验；对 DataView/endian、遍历顺序和初次 divergent tick 输出定位。 |
| 60 tick intro、zoom out 1.18、look-ahead 96 能读清方向 | 镜头晕动、两条路线/地标看不清 | 在 960×540、横屏不同边界 spawn 截图；真人短测后仅调 Agent's Discretion 数值，不重问 D-10/14/16。 |
| 测试实体只用于几何不会扩张需求 | 出现正式伤害/换弹/升级代码 | PLAN 验收限制为位置、path、LOS、hit 事件；正式战斗需求仍归 Phase 2/3。 |

---

## 11. Open Questions

以下由实现/原型闭环，**均不需要用户再回答已锁定的 16 项决策**：

1. **批测性能：**在 navCell=16、320×240 图上跑 10,000 seeds 与两次增广的实际 p95/max 是多少？若超起始 watchdog 300s，先缓存 clearance、复用 typed arrays 与减少全图 max-flow 数，再评估算法，不减少 seed 规模。
2. **几何数值：**`CONTACT_SKIN`、`TIME_EPS`、3 次 contact cap 在墙角/双墙中是否出现可见停住或 jitter？首先需要记录 cap count 而不是增大 epsilon 掩盖问题。
3. **跨引擎：**Chrome 与 Edge 的原值 hash 是否完全一致？若不一致，先输出首个 divergent field/tick 并修正未定义排序或数学调用。
4. **手感校准：**实际生成路线中西到东是否约 45 秒？96-look-ahead、0.35s 回中和 1.18 intro zoom 是否需要在上表范围内调整？
5. **执行环境：**当前通用 PowerShell 的 `node` 返回 `CommandNotFoundException`，常见路径也未发现 `node.exe`。实现前需要使用主机实际 Node ≥24.11 的可执行文件或修复 PATH；本研究没有假定一个未验证路径。

---

## 12. Environment Availability

| 组件 | 状态 | Evidence / 影响 |
|---|---|---|
| 游戏目录 | 尚未创建，`Test-Path=False` | 后续必须由 `game_studio_create` 创建 `D:\Personal\game\feicheng-shichao`；本研究未绕过。 |
| 目标 phase 目录 | 存在 | 允许本研究写入 `01-RESEARCH.md`。 |
| 项目技能 | `D:\Personal\game\**/SKILL.md` 无匹配 | 记录为空/不存在；未安装新东西。 |
| GSD typed/research tools | 当前 generic-agent 无 `agent_type` 派发入口，研究 helper 不可调用 | 采用 `gsd-phase-researcher.md` 的等价内容门；没有把模型继承伪称 typed agent。 |
| Node | 当前 shell `node --version` 失败：`CommandNotFoundException` | 这是实现前环境前置，不影响本次研究产物；语法检查命令必须先恢复可用的实际 Node。 |
| 游戏工坊 | `0.1.0-rc.11` 源文件可读 | create/build/playtest 的参数已从 `mcp-server.js:36666-36728` 验证；本研究未调用会创建项目的工具。 |
| Chrome | 项目 STACK 记录本机 `159.0.8154.113` | 属先前环境检测，不冒称本会话已通过完整 playtest。 |
| 外部 fetch | xoshiro 与 MDN 直接 fetch 遭 SSRF private-address block | 未绕过、未发送第三方 fallback；外部事实仅采用搜索结果摘要并标 `[CITED]`，离散宿主事实全部回到本地源码。 |

---

## 13. Validation Architecture

**Nyquist 为 OFF，但本阶段风险验证契约保留供 planner 采纳；不代表已经执行。** [VERIFIED: D:\Personal\game\.planning\config.json:24-35]

**Validation tier:** BLOCKING — 几何确定性、出生安全与可达性是 MAP-03/MAP-04 的直接执行门槛；这些算法错误可能随新 seed 进入导出物，而节点拆分算法会随 generatorVersion 更新。自动检查应在每次内核变更后运行，最终构建前再跑。

| Behavior ID / Area | Validates | Automated check (anchor if available, else ASSUMED) | Status |
|---|---|---|---|
| `VAL-P1-SEEDS` / MAP-02/03 | 10,000 seeds 无未验证布局 | `runSeeds(start:0,count:10000)`；`invalidAccepted=0`、unsafe/unreachable/route failure 全 0，fallbackRate≤1%，每个失败可重放 | `[ASSUMED: project-owned #test hook]` |
| `VAL-P1-SPAWN` / D-09–12 | 安全、多出口、重开避区/朝向 | 每 spawn 圆无 overlap、safeRadius、≥2 不同象限 egress；连续重开 20 次区域不重复且优先换向 | `[ASSUMED: runSeeds + replay]` |
| `VAL-P1-GEOMETRY` / MAP-04 | 统一底座与双方阻挡 | 薄墙、墙边、墙角、十字窄口、双墙；玩家/普通/重型移动、LOS、player/enemy probe 使用同一 hit；高速弹跨薄墙仍撞墙 | `[ASSUMED: runGeometryFixtures]` |
| `VAL-P1-REPLAY` / D-13/15 | 60Hz、斜向/滑墙及跨刷新率确定 | 同 seed+命令流在 30/60/120Hz 全部秒级 hash、事件 tick、最终 bits 一致；2 秒后台不追 tick | `[ASSUMED: runReplayMatrix]` |
| `VAL-P1-EXPLORER` / MAP-01/INPUT-01 | 可探索、相机及开场 | WASD/方向键即起即停；合法西→东路线约 45 秒；相机边缘无空白；60 tick intro；heroOnScreen 无 false | `[ASSUMED: commands + real playtest + screenshots]` |
| `VAL-P1-HOST` / all | 真实构建/宿主无污染 | `game_studio_build` 后 `game_studio_playtest` 15 秒，`errors=0`、requests=0、`heroOffScreen=0`、出现 playing、`buildCurrent=true`、FPS 若采样 min≥30 | `[VERIFIED: ...\lib\mcp-server.js:33879-33899]` |

### 可执行质量门与失败信号

#### A. 语法（实现时前置：Node 已可执行且版本 ≥24.11）

```powershell
node --version
if ($LASTEXITCODE -ne 0) { throw 'Node version probe failed' }
node --check "D:\Personal\game\feicheng-shichao\game.js"
if ($LASTEXITCODE -ne 0) { throw 'game.js syntax check failed' }
```

**期望：**版本输出符合基线，`node --check` 无标准错误且 `$LASTEXITCODE=0`。  
**失败信号：**`CommandNotFoundException`、版本低于基线、任一 `SyntaxError`；当前机器已实际出现前者，planner 不得记录成已通过。

#### B. 10,000 seeds / 几何 / 跨刷新率（浏览器内项目自测缝）

以下是执行期 PowerShell 驱动器示例，`playwright-core` 只复用游戏工坊现有安装，**不创建或安装第二套依赖**；不是视觉 playtest 的替代品，官方 playtest 在 C 单独执行。

```powershell
@'
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/node_modules/playwright-core');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('file:///D:/Personal/game/feicheng-shichao/dist/index.html#test');
    await page.waitForFunction(() => !!window.__phase1Test, null, { timeout: 10000 });
    const report = await page.evaluate(() => window.__phase1Test.runAll({
      seedStart: 0, seedCount: 10000, replayTicks: 3600, rates: [30, 60, 120]
    }));
    report.pageErrors = errors;
    report.ok = errors.length === 0 && report.invalidAccepted === 0 &&
      report.unsafeSpawns === 0 && report.normalDisconnected === 0 &&
      report.heavyDisconnected === 0 && report.routePairFailures === 0 &&
      report.geometryFailures === 0 && report.replayDivergences === 0 &&
      report.fallbackRate <= 0.01;
    const out = 'D:/Personal/game/.planning/phases/01-random-city-core/01-kernel-test-results.json';
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ ok: report.ok, invalidAccepted: report.invalidAccepted,
      fallbackRate: report.fallbackRate, geometryFailures: report.geometryFailures,
      replayDivergences: report.replayDivergences, output: out }, null, 2));
    if (!report.ok) process.exitCode = 1;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
'@ | node --input-type=commonjs
if ($LASTEXITCODE -ne 0) { throw 'Phase 1 deterministic suite failed; inspect 01-kernel-test-results.json' }
```

**期望：**JSON 含 `ok:true`，`invalidAccepted:0`、`geometryFailures:0`、`replayDivergences:0`、fallbackRate≤0.01，并写出报告。  
**失败信号：**没有 `__phase1Test`、Chrome 无法启动、任何 `pageerror`、计数非零、fallback>1%、异常文本或 `$LASTEXITCODE!=0`。保存 `(seed,attempt,generatorVersion,commands)`；禁止删失败案例或放宽阈值。测试 hook 不存在表示实现门禁尚未接通，不是工具坏。

#### C. 真实工坊 build / playtest

```json
{"path":"D:\\Personal\\game\\feicheng-shichao","title":"废城尸潮","template":"collector","orientation":"landscape","workspaceDir":"D:\\Personal\\game"}
```

将以上对象交给 `game_studio_create`（仅在空目录首次创建阶段调用）；随后：

```json
{"path":"D:\\Personal\\game\\feicheng-shichao","note":"Phase 1 deterministic city kernel","workspaceDir":"D:\\Personal\\game"}
```

交给 `game_studio_build`，再运行：

```json
{"path":"D:\\Personal\\game\\feicheng-shichao","seconds":15,"portrait":false,"platform":"web","workspaceDir":"D:\\Personal\\game"}
```

交给 `game_studio_playtest`。参数名与 required 字段来自本机 schema。 [VERIFIED: C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\lib\mcp-server.js:36666-36728]

**期望：**构建返回新 `dist/index.html` 和版本，playtest 实际桌面视口应为 **960×540, touch:false**；`phases` 含 `playing`、`Errors: none`、无外部请求、hero 不出镜头、FPS 样本 min≥30。  
**失败信号：**`Checks passed, but the sidebar still plays an older build: call game_studio_build.`、`The game never exposed window.__gameState()`、`__renderSlots failed`、`Hero left the camera view`、`Errors (...)`、任何 Network requests、FPS<30。 [VERIFIED: ...\lib\mcp-server.js:33222-33227,33879-33899]

> 无效信号：默认 autopilot 因 `pickups:[]` 而不走路、15 秒没有 won/lost、只出现一张漂亮截图。探索型 `__autoplay` 必须走真实命令并产生可测位移；Phase 1 不要求伪造胜利/失败。不得为本阶段添加假 pickups 迎合 default arrows。

#### D. 人工/截图检查

1. 固定同一 seed，分别按 W 与 ArrowUp 60 tick：位移相同；W+A 与单键的 60 tick 路程相同；松键下一 tick 停止。
2. 斜向抵住薄墙/内角：切线方向连续移动、不反向、不进入底座；重型在 48-unit 小巷外走主路，普通测试僵尸能通过。
3. 录下 intro 第 0/30/60 tick、正常跟随、松键回中和四角位置；两条路线和最近地标同时可辨，地图外无空白。
4. 连续重开 20 次：不重复上一出生区域，优先换朝向；rAF/listener 数量仍为 1，实体/对象/命令回到基线。
5. 长轴合法路线耗时记录：目标约 45 秒；超差时调整世界尺寸/速度等可自由项，并重跑 A–C。

### Coarse 阶段内构建顺序（给 PLAN 直接拆 task）

| 顺序 | 交付切片 | 完成证据 | 失败即停信号 |
|---:|---|---|---|
| 1 | 清洁 collector/landscape 项目、game.js 分区、RunState/title→playing、宿主 hooks 与一次 rAF/listener | create + `node --check` + build + 15 秒 playtest；hero/world 真实报告 | 模板残留 meadow/lantern、错误 hooks、不是当前 build |
| 2 | PRNG 固定向量、InputRouter、60Hz 调度、命令日志、hash、隔离 #test | 同 seed PRNG/map 向量一致；短命令流 30/60/120Hz hash 一致 | `Math.random` 进入权威路径、wall-clock 入 hash、跨率分歧 |
| 3 | 固定街道/地标/废墟、街区模板、spawn selector、验证器与 fallback | 10,000 seeds 全部接受图有效，fallback≤1%，失败 witness 可复现 | unsafe/孤岛/单路、heavy 使用小巷、fallback 未验证 |
| 4 | 唯一 GeometryService、普通/重型测试僵尸、LOS、双方测试弹体、五组夹具 | 几何所有 hit id/t 一致；隔墙 LoS=false；高速弹不穿薄墙 | 任一子系统使用另一份坐标；contact cap/NaN/初始 overlap |
| 5 | 可行走城市、WASD/方向键、滑动、相机/intro/边界及代码美术 | 键盘实测、45 秒穿越、开场与四角截图、真实 heroOnScreen | 斜向更快、松开滑行、镜头向敌人偏移或露黑边 |
| 6 | 全量回放、重开/后台防追补、遥测/渲染同源、最终 build+playtest | A–D 全过；保存测试 JSON 和 `.studio/playtests/run-*` 证据 | 任一旧模板逻辑、重开累积 listener、请求/错误/FPS 门失败 |

**阶段边界检查：**到第 6 步为止不加入正式射击、伤害、触控、敌潮、成长或 Boss。若这些成为实现依赖，应修正当前内核边界，而不是把 Phase 2/3 前置。

### Security Domain

[VERIFIED: D:\Personal\game\.planning\config.json:53-55, default `security_enforcement:true`, ASVS L1/`block_on:high`]

- **Authentication: not applicable** — 单人离线 Canvas，无账号、Session 或服务端特权。
- **Secret management: not applicable** — 无 API key、网络或后端；测试 seed 不是秘密。
- **Network / illegal inspiration: no applicable network operation** — 游戏运行时不请求外部资源，playtest 以外部请求数 0 直接检测。 [VERIFIED: ...\lib\mcp-server.js:33631,33885-33897]
- **File access:** 本阶段只由工坊在 workspace 内创建/构建项目；自测 JSON 由本地驱动写入 phase artifact。游戏 JS 不任意读写文件。
- **Illegal inspiration/injection:** 仅本地确定性键盘/测试命令进入 Simulation；`#test` 参数限定 uint32 seed、有限 count/ticks，文本只用 Canvas 绘制；不使用 `eval`/`new Function`/动态 script。
- **Tick/lifecycle safety:** count、replay 长度、candidate attempts、repair、contact 和 catch-up 全有上限；避免主线程无限循环、内存失控和后台追补。
- **Test-flaw threat:** 假 hooks 或 `__autoplay` 直达位置会造成严重错误成功。自测必须只产生与真实玩家相同的命令，且 `__gameState` 位置直接读权威模拟。本阶段保存证据路径，但不宣称未跑的检查已通过。
- **Residual risk:** `#test(MSG)` 若改为接受任意 JSON 对象可能形成资源滥用/原型污染面；规划只允许固定参数白名单，并创建隔离模拟。它不触碰 RunState，因此也不成为本地玩家进度的作弊入口。

---

## 14. Sources

### Local sources

- `D:\Personal\game\.planning\phases\01-random-city-core\01-CONTEXT.md:38-93` — D-01–D-16、技术自由项、阶段边界。
- `D:\Personal\game\.planning\REQUIREMENTS.md:9-18` — MAP-01–04、INPUT-01 的逐字需求。
- `D:\Personal\game\.planning\ROADMAP.md:38-62` — Phase 1 目标与成功条件。
- `D:\Personal\game\.planning\STATE.md:60-76` — Phase 1 可探索范围与尚未验证的双路线/固定步/hash。
- `D:\Personal\game\.planning\research\STACK.md` — 已安装栈、无依赖和工坊验收的既有研究。
- `D:\Personal\game\.planning\research\ARCHITECTURE.md:118-158` — 单 classic 文件、系统分区与输入职责。
- `D:\Personal\game\.planning\research\PITFALLS.md:10-47,100-126` — seed/双路线/几何/60Hz/坐标验收原规则。
- `D:\Personal\game\.planning\research\SUMMARY.md:52-85` — 模拟/表现单向依赖与 Phase 1 风险门。
- `D:\Personal\game\AGENTS.md` — greenfield、无构建、单文件、不可破坏主要障碍及工坊导出约束。
- `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\package.json:2-3` — 实际版本 `0.1.0-rc.11`。
- 同安装目录 `skills\game-studio\SKILL.md:10-29` — workspaceDir、collector/landscape、单源编辑、build/playtest 流程。
- 同安装目录 `template\collector\game.js:55-70,192-219,340-376,481-506,789-904,808-863` — 可借鉴宿主/输入/尺寸；可弃置的收集、随机散布、可变 dt 与中心出生。
- 同安装目录 `lib\mcp-server.js:33218-33227,33631-33759,33879-33899,36655-36728` — 真实 hooks、playtest 视口/过程/clean 公式、create/build/playtest schema。
- 当前 shell 与 glob 探针（2026-12-30）— `feicheng-shichao=False`、无项目 `SKILL.md`、Node 命令未找到。

### External sources

- [xoshiro128++ reference C implementation](https://xoshiro.di.unimi.it/xoshiro128plusplus.c) — PRNG state transition与 rotate/add 的参考；仅搜索摘要可读，本机直抓被 SSRF block，未保存为“已执行 JS”。
- [MDN `Window.requestAnimationFrame()`](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) — one-shot callback 与 timestamp；同上仅作平台语义补充。
- [Vertex-disjoint paths](https://algorithm.tamnd.com/vertex-disjoint-paths/) — 节点拆分/内部点容量标准的算法说明。
- [Carleton MATH3802: Menger's Theorem](https://people.math.carleton.ca/~kcheung/math/notes/MATH3802/06.html) — 点不相交路径图论背景。
- [Recast `Sample_TempObstacles.cpp`](https://raw.githubusercontent.com/recastnavigation/recastnavigation/9f4ce64458dfae86e1239c525ddc219c4e9e06f1/RecastDemo/Source/Sample_TempObstacles.cpp) — segment/AABB API 与 epsilon 的对照；不接入 Recast 运行时。
- [FDG 2025: Stuck in the Middle](https://dl.acm.org/doi/10.1145/3723498.3723844) — PCG softlock 的 forward/backward reachability 研究摘要。

---

## 15. Metadata

```yaml
template:
  name: gsd-phase-researcher
  version: "1.0"
  layer: 2
  output_file: "D:\\Personal\\game\\.planning\\phases\\01-random-city-core\\01-RESEARCH.md"
phase: "01"
slug: "random-city-core"
research_mode: generic-agent-workaround
research_depth: extended
sources_tier: local-source-first + external-reference
workflow:
  skills: true
  spec: not-configured
  nyquist_validation: false
  security_enforcement: true
requirements_covered: [MAP-01, MAP-02, MAP-03, MAP-04, INPUT-01]
decisions_covered: [D-01, D-02, D-03, D-04, D-05, D-06, D-07, D-08, D-09, D-10, D-11, D-12, D-13, D-14, D-15, D-16]
planner_required_outputs: [architecture, stack, seed-validation, geometry-validation, determinism, commands, failure-signals, build-order, calibration, validation-architecture, security-domain]
runtime_testing_performed: false
implementation_files_created: false
new_dependencies_installed: false
is_greenfield: true
confidence_levels_used: [high, medium]
validation_tier: blocking
```

### Coverage checklist

- [x] 5/5 REQ-ID 映射到架构、构建任务和验收。
- [x] 16/16 D-ID 原样进入 User Constraints，并在本文相应技术设计中出现。
- [x] 明确 PRNG/子流/模板/坐标/seed 双路线/普通重型 clearance/修复和 fallback 上限。
- [x] 明确连续角色扫掠与双方连续弹体；不存在另一套简版几何。
- [x] 明确 WASD、即时停、斜向、滑墙、intro、look-ahead、慢回中和相机边缘。
- [x] 60Hz、5 步上限、30/60/120Hz 命令流、状态 hash 与项目自有 `#test` 测试缝。
- [x] collector 仅借鉴宿主/输入/尺寸；未保留收集玩法、Math.random、可变 dt 或单屏世界。
- [x] 所有命令包含失败信号；当前 Node 未被误记为已可用；未跑测试均保留 `[ASSUMED]`。
- [x] 无新包、无实现代码写入、无项目创建、无 git commit、未读取/复用旧 zombie 项目。
