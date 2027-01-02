# 《废城尸潮》技术架构研究

**领域：** 游戏工坊 collector 2D / 单文件浏览器游戏架构  
**日期：** 2026-12-30  
**置信度：** 运行契约高；系统划分高；性能预算中高（最终须以尸潮实测校准）

**核心决定：** 采用“一个 `game.js`、一个经典脚本 IIFE、固定步长模拟、数据驱动系统分区”的架构。逻辑上分为平台适配、输入、模拟、表现、测试契约五层；物理上不分模块、不 `import`、不引入 npm 包、不加载网络资源。地图、碰撞、视线、导航、波次、武器、升级均由项目自己的 JavaScript 实现；游戏工坊负责注入 `window.GAME`、包装单文件 HTML、构建、试玩和导出，不被当作物理或游戏逻辑引擎。

## System Overview

《废城尸潮》的关键不是堆叠大量实体，而是让“障碍改变射界—尸潮迫使移动—玩家绕障碍重新获得射界”稳定发生。因此架构优先级依次为：

1. **同一套几何事实：** 地图渲染、角色碰撞、子弹阻挡、自动瞄准视线、导航阻塞都从 `MapData` 派生，禁止各系统各自判断“这里是否有墙”。
2. **模拟与表现单向分离：** DOM/输入进入命令；固定步长模拟修改权威状态；渲染、音效、粒子只读状态并消费事件，绝不反写伤害、位置或随机数。
3. **固定步长与扫掠碰撞：** 逻辑以 60 Hz 更新；高速子弹、Boss 冲撞使用线段/扫掠检测，避免低帧率下穿墙。
4. **全局流场 + 局部避让：** 尸潮共享一张朝玩家的导航流场，而不是每只僵尸运行一次 A*。
5. **逻辑分区、物理单文件：** `game.js` 内用固定区段、函数和 JSDoc 建立边界；最终仍由游戏工坊原样内嵌该文件。

```text
浏览器事件 / 游戏工坊试玩
          │
          ▼
   InputRouter（意图与命令）
          │
          ▼
 FixedStepSimulation（唯一权威写入口）
  Map → Collision/LOS → Navigation → AI/Weapon → Damage → Waves/Upgrades
          │                                     │
          │                                     └─ 可靠控制状态迁移
          ├─ RunState / Entities / telemetry     └─ FxEvent 队列
          ▼                                     │
 Renderer / HUD / Camera / AudioBus ◄───────────┘
          │
          ▼
 window.__gameState / __autoplay / __renderSlots / postMessage
```

**坐标约定：** 模拟统一使用世界坐标，单位为 CSS 像素等价的逻辑单位；Canvas  backing store 才乘 DPR。摄像机只负责世界到屏幕的变换，HUD/菜单只用屏幕坐标。`__gameState()` 的英雄、敌人、拾取物与 `world.w/h` 也必须使用同一世界坐标系。

## Component Responsibilities

### 1. 总边界与所有权

| 组件 | 只负责 | 可读 | 可写 / 不可写 | 对外接口（文件内函数） |
|---|---|---|---|---|
| `PlatformAdapter` | Canvas、DPR、rAF、resize、visibility、localStorage、安全区 | 浏览器能力 | 平台状态；不写游戏规则 | `initPlatform()`、`resize()`、`readSettings()`、`writeSettings()` |
| `InputRouter` | 键鼠、Pointer、摇杆、按钮转成统一意图 | DOM 事件、屏幕到世界变换 | 只写 `InputState` / `CommandQueue` | `setMove()`、`pressStart()`、`chooseUpgrade()`、`clearPointers()` |
| `RunController` | 标题、进行、升级、休整、暂停、胜/负、重开 | 权威状态、可靠事件 | 唯一可切换 run phase | `startRun(seed)`、`transition()`、`restartRun()` |
| `MapSystem` | 固定街道骨架、随机障碍、出生点、连通验证 | 地图配置、地图 RNG | 只在建图/重开时写 `MapData` | `generateMap(seed)`、`validateMap()`、`queryStatic()` |
| `SpatialIndex` | 静态障碍与动态实体的均匀网格 broad phase | 实体 AABB/圆 | 每步重建动态索引；不改位置 | `rebuildDynamic()`、`queryAABB()`、`querySegment()` |
| `CollisionSystem` | 圆-AABB、圆-圆、滑墙、世界边界、扫掠命中 | `MapData`、空间索引 | 写位置候选与 `Hit`；不直接扣血 | `moveCircle()`、`sweepCircle()`、`segmentCircle()` |
| `LOS` | 两点是否被不可破坏障碍遮挡 | 与子弹相同的静态几何 | 纯查询，不写状态 | `hasLineOfSight(a,b)`、`raycastStatic(a,b)` |
| `NavigationSystem` | 连通区域、朝玩家流场、局部避障与分离 | 导航网格、玩家格子、空间索引 | 写流场和 AI 转向；不写伤害 | `rebuildFlow()`、`sampleDirection()`、`separate()` |
| `WaveDirector` | 8 波预算、组成、刷怪节奏、5 秒休整、Boss 入口 | 波表、活跃数、可达出生点 | 写刷怪请求与波次；不直接渲染 | `updateWave()`、`requestSpawn()`、`isWaveCleared()` |
| `EnemySystem` | 四类僵尸行为、接触/远程攻击、Boss 子状态机 | 流场、LOS、玩家、敌人定义表 | 写 AI 计时器/攻击事件 | `updateEnemy()`、`updateBoss()`、`telegraph()` |
| `WeaponSystem` | 最近可见目标、瞄准、弹匣、射速、换弹、多重弹 | 玩家派生属性、动态索引、LOS | 写武器状态、生成子弹 | `acquireTarget()`、`tryFire()`、`startReload()` |
| `ProjectileSystem` | 双方弹道、最近命中、穿透、弹射、障碍销毁 | 子弹、空间索引、碰撞结果 | 写子弹与 `DamageEvent`；不决定升级 | `stepProjectiles()`、`ricochet()`、`releaseProjectile()` |
| `CombatSystem` | 伤害结算、死亡、经验/医疗掉落、回复、胜负条件 | 伤害事件、实体表 | 统一写 HP/死亡/得分；其他系统不得各自扣血 | `applyDamage()`、`killEnemy()`、`dropLoot()` |
| `ProgressionSystem` | 经验、连升排队、三选一、堆叠上限、派生属性 | XP、升级定义表、升级 RNG | 写等级/选项/修饰器；暂停战斗 | `grantXp()`、`rollChoices()`、`applyUpgrade()`、`deriveStats()` |
| `Renderer / ArtFactory` | 地图、代码角色、弹道、粒子、HUD、菜单、裁剪 | 只读快照、摄像机、FxEvent | 只写画布/表现缓存；不改模拟 | `render()`、`drawCharacter()`、`renderWorld()` |
| `CameraSystem` | 跟随、死区、地图边界、可见区域 | 玩家位置、视口 | 只写摄像机 | `updateCamera()`、`worldToScreen()`、`visibleRect()` |
| `AudioBus` | 首次手势解锁、程序音效、简易音乐、静音、声道上限 | 表现事件、AudioContext | 只写音频节点；不写模拟 | `unlock()`、`playSfx()`、`setMusicMode()`、`setMuted()` |
| `TelemetryBridge` | 试玩快照、自动玩家、角色缩略图、宿主消息 | 只读权威状态 | 自动玩家只能发正常命令 | `__gameState()`、`__autoplay()`、`__renderSlots()` |

### 2. 地图：固定拓扑，受约束随机

建议初始世界为 **72×54 个 64 单位地图格（4608×3456）**，街道以固定网格和环路组成；这些数值进入 `CONFIG`，不是插件限制。固定道路承担“全城连通与多条绕行路线”，随机内容只放入预先标记的 `ObstacleSocket`：路缘、路中岛、广场、建筑凹口等。

```js
// game.js 内部数据结构示意，不是外部模块或插件 API。
MapData = {
  seed, width, height, tileSize,
  tiles,                 // Uint8Array：道路/建筑/地块类型
  obstacles,             // 稳定 id 的不可破坏 AABB
  obstacleSockets,       // 允许随机的位置、尺寸、出口约束
  playerSpawn,           // 有安全净空的道路交汇点
  enemySpawnPoints,      // 带 reachable 标记的道路点
  nav,                   // 独立导航网格、阻塞与成本
  staticHash             // 静态障碍空间哈希
}
```

建图顺序固定为：**骨架 → 固定实体障碍 → 随机 socket → 导航栅格化 → 玩家安全区 → 全城 flood fill → 局部出口检查 → 出生点筛选**。道路骨架必须含环路；每个随机障碍组至少保留两个可通行出口，最窄通道须容纳最大普通角色与玩家错身。验证失败只重掷当前 socket，不做无上限重试；最终回退到已认证的安全 socket 组合，仍可随机外观与非阻挡装饰。

`validateMap()` 的硬验收：玩家圆不与障碍重叠；出生安全半径内无敌人出生点；所有敌人出生点可从玩家到达；每个关键道路节点可达；规定的环路/出口仍存在。渲染不得把未写入 `obstacles/nav` 的装饰当成碰撞体。

### 3. 碰撞、子弹与 LOS：一个几何内核

- 角色为圆、障碍为 AABB、世界边缘为四堵静态墙。普通移动用圆-AABB 分轴滑动，最多三次接触修正；动态分离后再次做静态修正，避免尸潮把玩家挤进墙。
- Boss 冲撞不能直接套普通“位置 += 速度”逻辑，使用 `sweepCircle()`；撞墙即停止并进入恢复期，障碍不破坏。
- 子弹每一步保存 `previousPosition → nextPosition`，对线段查询静态和动态 broad phase，取参数 `t` 最小的命中。障碍命中与敌人命中必须比较同一个 `t`，不能“先打敌人再检查墙”。
- 玩家与喷吐者的弹道都带 `team`，但共用静态阻挡；双方子弹都不能穿过不可破坏障碍。
- `hasLineOfSight()` 与子弹静态检测共用 segment-AABB slab 实现及 epsilon。自动武器从射程内候选中选择**距离最近且 LOS 为真**者，而非“最近者被挡住就停火”。
- 穿透弹用固定容量的命中 id 列表防止同帧/多帧重复伤害；弹射只选尚未命中、距离与 LOS 合法的新目标。伤害统一进入 `DamageEvent`，按稳定实体 id 结算，避免遍历顺序改变结果。

### 4. 导航：共享流场，局部解决个体问题

导航网格建议 32 单位一格，约 144×108 个格子。`NavigationSystem` 从玩家所在格反向执行 4 邻接 flood/Dijkstra，得到 `distance[]` 与 `direction[]`；玩家跨格时标脏，最多每 200 ms 重建一次，距离场使用预分配 typed array 与队列。禁止对角穿墙；如后续加入对角移动，必须要求相邻两个正交格均可走。

普通僵尸在直射无遮挡且近距时使用直接转向，其余情况沿流场降低距离；动态空间哈希只负责邻近分离、避让人群与攻击查询，不把每个僵尸永久写成导航障碍。喷吐者以同一流场寻找有射界的位置，距离过近时选择使距离场仍合法且远离玩家的邻居。所有出生点必须属于玩家所在连通分量；暂时找不到屏外可达点时，导演延后生成，不在玩家视野内强刷。

### 5. 波次、战斗与升级：数据表驱动

`WAVE_TABLE` 每行定义：`duration / budget / spawnInterval / composition / maxAlive / hpScale / speedScale / dropScale`。导演按预算生成，不在渲染帧里用随机概率决定波次。第 1–7 波在预算完成且活跃敌人为零后进入 5 秒休整；第 8 波由 Boss 定义驱动，Boss 死亡进入 `won`。休整时玩家可移动、拾取、自动换弹，但不刷怪；升级与暂停会冻结休整计时。

敌人定义表统一描述半径、HP、速度、伤害、攻击间隔、经验、绘制槽位；差异只由小型行为函数实现：行尸直追，疾跑者快速低血，重装者高血低速，喷吐者保持距离并发射受墙阻挡的弹体。Boss 使用 `approach → telegraph → charge/summon/aoe → recover` 子状态机，血量阈值切换阶段；预警计时同时驱动伤害窗口与绘制，不能出现动画未结束却提前伤害。

升级表每项声明 `id / maxStacks / weight / isEligible / applyModifier`。三选一由独立升级 RNG 产生，三张卡不可重复且已满级项不出现。多重弹按一次扳机一个弹匣消耗的齐射实现；穿透和弹射是弹体修饰器；伤害、射速、弹匣、换弹、移速、最大 HP、拾取半径等统一汇入 `deriveStats()`。一次多级升级进入 FIFO 队列，逐次选择，避免升级界面与休整/胜负状态竞争。

### 6. 输入与音频：只通过命令进入模拟

统一动作集为 `moveX/moveY`、`start`、`pause`、`mute`、`upgrade(0..2)`、`restart`；射击没有手动按钮。键盘使用 `KeyboardEvent.code` 支持 WASD 与方向键，数字 1–3 选升级，Enter 开始，Esc/P 暂停，M 静音。手机左侧动态摇杆、右侧/中央升级按钮和系统按钮均命中同一动作层。

只使用 Pointer Events，不再平行绑定一套 touch 事件；每个指针按 `pointerId` 跟踪并使用 pointer capture，摇杆与按钮 `pointerdown` 时 `preventDefault()` / `stopPropagation()`。`pointercancel`、blur、visibility change 必须释放对应指针并清零移动，防止卡键和双事件重复输入。

`AudioBus` 只在首次有效手势中创建/恢复 `AudioContext`；射击、命中、死亡、拾取、升级、Boss 预警使用振荡器与一次性噪声 buffer，音乐用简单音序器在 rAF 中按音频时钟预排。设置总声道与同类音效冷却，不为每个命中创建无限节点。静音与最佳成绩可用带 try/catch 的 localStorage 保存；存储不可用时退化为内存设置，不影响游戏。

## Recommended Project Structure

### 1. 项目文件

```text
<game-project>/
  game.json             # schema、collector、landscape、标题、slots、rules；无需 three runtime
  game.js               # 唯一手写程序源，经典脚本，不 import/export
  assets/               # 游戏工坊 slot 文件；主要角色由代码绘制
    ASSETS.json         # 工坊资产账本（若由工具生成）
    *.svg / *.png       # 本地素材，构建时内嵌，不运行时 fetch
  dist/
    index.html          # game_studio_build 生成，不手改
  export/
    <game>.html         # game_studio_export 生成，不手改
  .studio/              # 版本、playtest、renders 等工坊状态，不手改
```

`game.json` 的 `rules` 是自由游戏规则并注入 `window.GAME.rules`；将默认时长、种子（可选）、初始 HP、速度等公开规则集中于此，将内部平衡常量集中在 `game.js` 的 `CONFIG`。collector 2D 不添加 `"three"` runtime。禁止 CDN、字体、音频、脚本或图片的运行时 URL。

### 2. `game.js` 固定分区顺序

```text
00  IIFE / 'use strict' / JSDoc 类型与常量
01  CONFIG、敌人表、波次表、升级表、绘制参数
02  Math / RNG / 几何 / 对象池 / 空间哈希基础设施
03  PlatformAdapter 与 Settings
04  InputState、CommandQueue、Keyboard/Pointer 适配
05  MapData、MapGenerator、MapValidator
06  Collision、LOS、Navigation
07  EntityPool 与 RunState 初始化
08  Player / Weapon / Projectile / Combat
09  Enemy / Boss / WaveDirector / Progression
10  FixedStepSimulation 与 RunController
11  Camera、ArtFactory、Renderer、HUD、VFX
12  AudioBus
13  TelemetryBridge、__gameState、__autoplay、__renderSlots
14  项目自测入口、Boot、唯一 rAF 主循环
```

区段间只能调用已经声明的函数；启动顺序在 Boot 中显式写出。无需为了“模块感”制造多个 script、动态 import 或虚构包路径。函数分区就是模块边界，JSDoc 结构就是接口契约。

## Architectural Patterns

1. **固定步长模拟 + 插值渲染。** rAF 的帧差夹到 100 ms，accumulator 最多执行 6 个 `1/60 s` 步；超额时间丢弃并记录性能警告，避免死亡螺旋。暂停/恢复时清空 accumulator 与上一帧时间。游戏计时只累计模拟 `dt`，不使用 `Date.now()`。
2. **命令输入，事件输出。** 输入和 `__autoplay` 都产生同一类命令；模拟输出可靠控制事件与有容量上限的表现事件。音频/粒子只能消费后者。
3. **轻量数据导向，不上重型 ECS。** 敌人、子弹、拾取物、粒子使用带 `active` 与稳定 id 的预分配池；热循环不 `splice`、不创建临时向量、不使用每帧闭包。实体数量不大，无需引入复杂 archetype。
4. **四条独立随机流。** `mapRng / spawnRng / upgradeRng / fxRng` 均由局种子派生。新增一个粒子不能改变地图、掉落或升级；渲染和 `__renderSlots()` 不消耗权威 RNG。
5. **模拟内核可脱离画布。** `createSimulation(config, rng)` 与 `stepSimulation(dt, commands)` 不访问 DOM、AudioContext 或 Canvas，使数十万步的确定性测试无需等待真实 8–10 分钟。
6. **数据表优先。** 新僵尸优先新增定义和少量行为策略；新波次改 `WAVE_TABLE`；新升级实现统一 modifier。禁止在 rAF 中堆叠大量按波数分岔的硬编码。

## Data Flow

### 1. 每一步的确定顺序

```text
DOM/试玩意图
  → CommandQueue
  → RunController 消费开始/暂停/升级/重开
  → WaveDirector 产生本步刷怪请求
  → 玩家移动与静态碰撞
  → 流场更新（脏时）→ Enemy/Boss 决策和移动
  → Weapon 获取“最近且有 LOS”目标并生成弹道
  → Projectile 扫掠与最近命中
  → DamageEvent 统一结算 → 死亡/掉落/XP
  → 连升、波次、休整、胜负仲裁
  → RunState + FxEvents + telemetry 快照
  → Renderer/Camera/HUD（只读）
  → AudioBus/VFX（消费表现事件）
```

同一固定步内不回头修改已完成的输入或几何结果。可靠状态迁移由 `RunController` 仲裁，优先级为：**死亡 → 胜利 → 待选升级 → 休整 → 普通进行**；同一步双方同时死亡时明确判 `lost`。Boss 死亡且玩家存活时立即停止权威战斗；玩家死亡立即停止后续伤害。渲染帧可以执行多个固定步，表现事件累积到该帧末一次消费。

### 2. 状态机

| 内部状态 | 进入条件 | 模拟行为 | 离开条件 | `__gameState().phase` |
|---|---|---|---|---|
| `boot` | JS 启动 | 初始化平台与只读资源 | 完成 → `title` | `title` |
| `title` | 首次启动 | 不推进战斗 | 开始命令 → 新图 `playing` | `title` |
| `playing` | 新局/下一波/升级结束 | 完整固定步模拟 | 死亡、Boss 死、升级、清波 | `playing` |
| `upgrade` | XP 触发升级 | 冻结战斗与波次计时，仅 UI | 选完当前卡，FIFO 非空则继续 | `playing` |
| `intermission` | 1–7 波清空 | 玩家/拾取/换弹；5 秒计时 | 计时结束 → 下一波 | `playing` |
| `paused` | 用户暂停或失焦 | 冻结所有权威计时 | 返回保存的前态 | `playing` |
| `won` | 最终 Boss 死亡 | 结算画面 | 重开 → 新 seed 新图 | `won` |
| `lost` | 玩家 HP 为零 | 显示击杀/波次/生存时间 | 重开 → 新 seed 新图 | `lost` |

`upgrade/intermission/paused` 是项目内部子状态，不扩展游戏工坊只允许的四值 phase。`mode`、波次、升级选项可作为额外快照字段供项目自有 `__autoplay` 使用。

### 3. 权威状态与派生状态

- **权威：** 实体位置/HP、武器弹匣与计时器、波次、经验、升级堆叠、RNG 状态、地图、模拟时钟。
- **派生：** 流场、空间哈希、候选目标、摄像机、可见集合、音频节点、粒子、静态地图缓存。派生状态可重建，不得反过来成为碰撞或伤害的第二份真相。
- **试玩快照：** 每次调用返回可序列化副本；不必每帧创建。`score` 建议为击杀得分，`hearts` 为归一化生命格数，`fps` 为 0.5 秒窗口实测值，另加 `wave/kills/level/magazine/reload/mode/elapsed`。

## Build Order

以下顺序每一步都有可玩的验证面，后一阶段只依赖已经验收的接口。

| 顺序 | 交付切片 | 显式依赖 | 完成检查 |
|---|---|---|---|
| 0 | collector landscape 项目、`game.json`、单 `game.js` 分区、Boot 与四个公开契约 | 无旧代码；只用当前工坊模板 | `node --check game.js`；可 build；title 能 Enter/tap 开始；无网络请求 |
| 1 | 固定步长循环、RunController、InputRouter、Camera、一个可移动玩家 | 0 | WASD/方向键与 Pointer 均只改变意图；暂停不推进；重开不增加 rAF/监听器 |
| 2 | 固定街道骨架、socket 随机障碍、地图验证、静态渲染、角色滑墙 | 1 | 至少 1000 个种子通过连通/安全/出口测试；玩家不能越界或穿障碍 |
| 3 | 动态空间哈希、流场、局部避让、一个基础行尸与可达刷怪点 | 2 | 敌人能绕过障碍；流场路径距离递减；尸潮不全体做 A*；不在屏内强刷 |
| 4 | 最近可见目标、弹匣/无限后备/换弹、双方弹道、扫掠命中、统一伤害 | 2 的静态几何 + 3 的目标/索引 | 墙后目标不被选；子弹先中墙则不伤敌；穿透/弹射无重复命中；低 FPS 不穿透 |
| 5 | 四类僵尸、8 波导演、5 秒休整、医疗/经验掉落、升级三选一与派生属性 | 4 | 波次只迁移一次；连升不丢；非法/满级选项不出现；休整和升级计时正确冻结 |
| 6 | Boss 三技能与阶段、胜利、死亡结算、新 seed 重开 | 5 | 冲撞不穿墙；预警与伤害窗口一致；Boss 死为 won、HP 零为 lost；重开地图变化且无旧实体 |
| 7 | 全部代码美术、地图 chunk 缓存、粒子、HUD/菜单、`__renderSlots`、程序音频 | 1–6 的只读快照与事件 | 渲染不改变模拟哈希；缩略图与实机同源；静音有效；无每帧大型临时对象 |
| 8 | 多点触控、失焦恢复、安全区、性能预算与自适应纯视觉效果 | 7 | 双指摇杆+选卡不冲突；取消指针清零；最终波达到性能门槛；降级不改变命中/波次 |
| 9 | 全量确定性测试、桌面/手机模拟 playtest、build 与单文件 export | 0–8 | 错误与外部请求为零；phase/截图/FPS 合格；导出 HTML 离线打开可完整重开 |

**依赖主干：** `CONFIG/Platform → Loop/Input → Map → Collision/LOS → Navigation → Enemy/Weapon → Combat → Waves/Upgrades → Boss → Presentation/Audio → Hardening/Export`。渲染可以在早期提供最小可见反馈，但最终美术不得反向成为第 2–6 阶段的依赖。

## Testing Seams

### 1. 文件内自测缝（项目自有，不是工坊 API）

在 `game.js` 第 14 区保留 `window.__gameTest`，仅在 `location.hash === '#test'` 时挂载，暴露 `createSimulation`、`stepSimulation`、`generateMap`、`validateMap`、`hasLineOfSight`、`runSuite`。它直接测试纯逻辑，不被玩家界面或 `__autoplay` 调用，也不给正式游戏添加作弊规则。

最小自测矩阵：

| 领域 | 必测断言 |
|---|---|
| 地图 | 同 seed 哈希一致；不同重开 seed 可复现地不同；1000 个种子均连通、安全、有环路/双出口 |
| 碰撞/LOS | 任意移动后圆不进墙；线段被墙挡；LOS 与子弹静态阻挡一致；最近 `t` 命中正确 |
| 导航 | 每个可达出生点沿流场可回玩家；不可达格被排除；分流后不穿越静态障碍 |
| 武器 | 只选最近可见目标；弹匣为零自动换弹、休整可战术换弹且后备无限；多重弹弹药规则一致；穿透/弹射不重复伤害 |
| 波次/升级 | 1–8 波与 5 秒休整精确；三选一唯一且合法；连升 FIFO；升级/暂停不推进权威时钟 |
| 胜负/重开 | Boss 死只进 won；玩家死只进 lost；重开清空旧池/事件/输入并换图 |
| 确定性 | 相同 seed + 相同命令流运行 40,000 步，最终权威状态哈希相同；开关粒子/音频不改变哈希 |

### 2. 游戏工坊正式契约

- `window.__gameState()`：保留四值 phase、score、hearts、fps、hero、pickups、enemies、world；额外字段不得替代必需字段。英雄离开摄像机时设 `heroOnScreen:false`。
- `window.__autoplay(state)`：本项目需要它来选择升级并执行风筝走位；约 10 Hz 被调用时只调用 `setMove/chooseUpgrade/start/restart`，不得直接改 HP、伤害、传送或推进时间。
- `window.__renderSlots(size)`：复用同一 `drawCharacter()` 返回透明 PNG data URL；绘制过程不消费地图/战斗 RNG。启动后向 parent 发送 state/renders，异常发送 error 消息。
- `game_studio_playtest` 的 web landscape 是 **960×540、非触控**，不能据此宣称手机触控已验收。手机横屏使用 `platform:"taptap", portrait:false`（852×393、触控）和/或 `platform:"wechat", portrait:false`（844×390、触控）覆盖触控与安全区，再补一台真实手机人工检查。
- 单次 playtest 最长 60 秒，完整 8–10 分钟局的逻辑验收由 `__gameTest.runSuite()` 快速推进完成；真实 60 秒试玩验证早期战斗、升级、截图、FPS、错误与零网络，长局再做人工/自动命令流 soak。

发布前固定顺序：修改 `game.js` → `node --check game.js` → `game_studio_build` → 桌面 landscape playtest → 手机横屏 playtest → 检查 title/mid/end/characters 截图与报告 → `game_studio_export`。`buildCurrent` 必须为新构建；clean 目标为无 console/page error、无外部请求、`heroOffScreen=0`、进入 `playing` 且采样最低 FPS ≥30。

## Scaling

以下是首轮实现预算，不是实测结果；全部集中在 `CONFIG` 并由第 8 阶段校准。

| 项目 | 初始方案 / 预算 | 超限策略 |
|---|---|---|
| 敌人 | 活跃上限 240；导演控制预算 | 延后刷怪，不静默删除近处敌人 |
| 弹道 | 预分配池 768；由最高射速×齐射×寿命+敌方上限做启动时容量断言 | 配置不合法则启动测试失败，不在战斗中丢权威子弹 |
| 拾取物 | 上限 128 | 临近经验合并；医疗包优先，不能覆盖权威 XP 总量 |
| 粒子 | 桌面 768 / 移动 256 | 只减少新粒子、阴影和装饰，不改伤害与碰撞 |
| 动态索引 | 128 单位 cell；每固定步重建活跃实体索引 | 复用 bucket 数组，禁止全敌人 O(N²) |
| 导航 | 32 单位格；玩家跨格标脏；最多 5 Hz 重建 | 使用上一张有效流场，不做每敌人 A* |
| 静态地图绘制 | 512×512 world-unit chunk；LRU 约 24 张、DPR 1 | 只保留可见附近块；禁止整图 DPR 2 巨型离屏画布 |
| 可见性 | 模拟更新全图，绘制按相机外接矩形+余量裁剪 | 离屏只降绘制，不降权威命中与波次逻辑 |
| 帧率 | 目标桌面 60、手机 ≥30；记录模拟/渲染耗时与池水位 | 先降粒子、阴影、缓存分辨率，绝不改固定 `dt` 或敌人数量 |

性能实现要点：数值坐标直接存实体，热路径使用 `for` 循环与可复用候选数组；`__gameState()` 仅按试玩采样频率生成快照；噪声 buffer 复用，一次性音效节点受声道数限制并在结束后断开；避免字符串拼接、数组 `map/filter/reduce`、对象展开和渐变创建出现在每实体每帧路径。

## Anti-Patterns to Avoid

| 反模式 | 为什么有害 | 必须改成 |
|---|---|---|
| 渲染、LOS、子弹、导航各有一份墙体判断 | 会出现“看得见却射不中”或“子弹穿墙” | 统一 `MapData + Collision/LOS` 几何内核 |
| 每只僵尸每帧 A* | 尸潮时 CPU 爆炸且路径重复 | 玩家共享流场 + 局部避让 |
| 自动步枪只找最近敌人，不看墙 | 违反核心走位与射界玩法 | 候选中找最近且 LOS 为真的目标 |
| 子弹先位移再做点碰撞 | 高速弹与 Boss 冲撞会穿透 | 线段/扫掠检测，取最近命中 |
| 游戏逻辑用可变 rAF `dt` / `setInterval` | 帧率改变难度且结果不可复现 | 固定 60 Hz，accumulator 限步 |
| 每帧 `splice/map/filter` 或大量 `{x,y}` 临时对象 | GC 在最终波周期性卡顿 | 对象池、索引遍历、复用 scratch 数组 |
| 粒子与掉落共用同一个 RNG | 改美术会改变地图、升级和战斗结果 | 四条独立派生 RNG |
| Renderer/Audio 直接扣血、刷怪或推进波次 | 表现帧率反过来改变游戏规则 | 模拟发事件，表现只读消费 |
| 全图一张高 DPR 离屏 Canvas | 大地图内存与上传带宽过高 | 可见 chunk LRU，DPR 1 缓存 |
| `__autoplay` 直接改状态或加无敌规则 | 试玩不再覆盖真实循环 | 与玩家共用命令，固定步自测覆盖长局 |
| 同时绑定 Pointer 与 Touch 双套监听 | 移动端双事件导致卡枪/双选卡 | 仅 Pointer Events，按 pointerId 跟踪 |
| 每次重开再注册事件、再开 rAF | 多重循环、速度翻倍、内存泄漏 | Boot 只初始化一次，重开只重置 RunState |
| 运行时 CDN、`fetch`、外链音频/字体 | 破坏单文件离线与零网络验收 | 所有代码/素材内嵌，音频程序化 |
| 把 `game.js` 再拆成 import 文件或编辑 `dist/index.html` | 违反单源约束，构建后改动丢失 | 文件内分区；只编辑 `game.js/game.json/assets` |

## Integration Points

| 集成点 | 已核验契约 | 本项目用法 |
|---|---|---|
| `window.GAME` | 构建器注入 `{title, rules, slots, assets}` | 读取清单与规则；启动后只读，不假设存在未声明字段 |
| Canvas | 生成 HTML 含 `<canvas id="game" tabindex="0">` | 获取一次 2D context；CSS 尺寸/DPR backing store 分离 |
| 主循环 | 浏览器 `requestAnimationFrame` | 唯一 rAF，固定步 accumulator；visibility/blur 自动暂停 |
| 键盘/Pointer | 标准浏览器事件；生成页有 `touch-action:none` 等样式 | 统一输入命令；手机双指与按钮；防滚动/卡键 |
| WebAudio | 浏览器原生，需用户手势解锁 | 程序 SFX/BGM、静音与声道限制 |
| localStorage | 浏览器原生，file:// 环境可能受策略影响 | try/catch 保存静音与最佳成绩；非核心依赖 |
| `__gameState` / `__autoplay` | 当前工坊 playtest 明确读取 | 提供四值 phase 与统一世界坐标；自动玩家走正常命令 |
| `__renderSlots` / `postMessage` | 当前工坊用于角色近景与宿主 state/renders/error | 同源代码角色；data:image/png;base64；不依赖网络 |
| `game_studio_build` | 将 game.js、GAME 与本地 slot 资产内嵌成 `dist/index.html` | 每次修改后重建；构建前做 `node --check game.js` |
| `game_studio_playtest` | Chrome/Edge，phase/FPS/错误/零网络/截图，web/wechat/taptap | 桌面与手机横屏分层验收，不写自建 Playwright 替代它 |
| `game_studio_export` | 先 build，再复制到 `<project>/export/<name>.html` | 最终零网络单文件交付 |
| 外部服务/后端 | 无 | 不集成；无账号、多人、遥测上传或远程配置 |

## Sources

以下来源均已直接读取；运行能力以当前安装的 `@zseven-w/dsh-game-studio` **0.1.0-rc.11** 为准。

1. `D:\Personal\game\.planning\PROJECT.md` — 玩法、范围、性能、平台与交付约束。
2. `C:\Users\Administrator\.codex\agents\gsd-project-researcher.md` — 研究输出与质量要求。
3. `C:\Users\Administrator\.codex\gsd-core\templates\research-project\ARCHITECTURE.md` — 本文结构模板。
4. `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\package.json` — 当前版本与 Node 要求。
5. `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\template\collector\game.js` — collector 的真实 classic-script IIFE、Canvas、输入、rAF、音频、遥测和绘制结构。
6. `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\template\collector\game.json` — slots 与自由 rules 的实际清单形态。
7. `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\skills\game-studio\SKILL.md` — 单源编辑、语法检查、build/playtest 工作流。
8. `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\README.zh.md` — 项目目录与工具链说明。
9. `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\lib\mcp-server.js:28490-28522` — 支持模板/runtime 与实际项目路径；`:28769-28839` — GAME 注入、内嵌 HTML 与 build；`:32880-32888` — 单文件 export；`:33218-33237` — `__gameState/__autoplay/__renderSlots` 和视口；`:33620-33899` — 错误、请求、FPS、截图和 clean 判定；`:36666-36729`、`:36864-36878` — 工具输入与能力描述。
10. 指定的旧路径 `references/runtime-api.md`、`references/testing-guide.md`、`examples/snake-collector/game.js` 在当前安装中不存在；本文没有据此虚构 API，而是用上列当前 collector 模板与已安装 `lib/mcp-server.js` 的实际实现交叉核验。性能数值均为建议预算，需实现后通过指定 playtest 与长局 soak 验证。
