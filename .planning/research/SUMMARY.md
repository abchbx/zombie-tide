# Project Research Summary

**Project:** 废城尸潮  
**Domain:** greenfield 独立 2D 俯视自动射击、波次生存、桌面与手机横屏浏览器游戏  
**Researched:** 2026-12-30  
**Confidence:** MEDIUM

## Executive Summary

《废城尸潮》的核心不是通用“幸存者-like”内容堆叠，而是让“障碍改变射界 → 尸潮迫使移动 → 玩家绕障重新获得射界”在一张大型滚动城市中稳定成立。已确认 v1 是单人、单城市、普通难度、自动步枪、8 波约 8–10 分钟的完整短局：固定街道骨架上随机布置不可破坏障碍，四类僵尸与第 8 波三能力 Boss 递进施压，配合经验三选一、医疗回复、胜败结算和换新图重开。桌面与手机横屏都是首发验收目标，输入形式不同但规则必须一致。

推荐以本机 `@zseven-w/dsh-game-studio@0.1.0-rc.11` 的 `collector` 2D + `landscape` 为宿主，只编写一个 Vanilla JavaScript ES2020+ classic-script `game.js`，使用 Canvas 2D、Web Audio、Pointer Events 与单一 `requestAnimationFrame`。逻辑采用 IIFE 内数据驱动分区、60 Hz 固定步长模拟、共享几何内核、空间哈希、朝玩家的共享流场和对象池；不引入游戏引擎、TypeScript、模块打包、npm 运行时依赖、后端或任何远程资源。游戏工坊负责创建、内联构建、playtest、预览与导出，不代替游戏逻辑。

最大风险依次是随机城市死局、不同系统对掩体判定不一致、尸潮导航与弹道的性能/确定性、成长与 Boss 导致的节奏失衡，以及把短时 clean 报告误当完整双端验收。应以“先可测试世界内核，再战斗垂直切片，再完整八波，再双端音画加固，最后性能与真实证据导出”的顺序推进。**范围锁定：只有 [PROJECT.md](<D:/Personal/game/.planning/PROJECT.md>) 的 Active Requirements、Constraints 与 Key Decisions 是已确认 v1；暂停菜单、手动瞄准、本地最佳纪录、自定义摇杆、额外可访问性选项等行业建议均未获确认，不得借研究、架构或 playtest 之名扩写进 v1。**

## Key Findings

### Recommended Stack

详细依据见 [STACK.md](<D:/Personal/game/.planning/research/STACK.md>)。本机的插件源码和 collector 模板已经证明创建、构建、宿主 hook 与测试契约；但 Chrome 只确认了可执行文件版本，Edge、跨浏览器兼容、真机触控与尸潮性能均未形成实测结论。直接 `pwsh` 中找不到 `node`/`dsh` 只代表该 shell 的 PATH 状态，不能据此声称宿主运行时不可用，也不能声称 doctor/build/playtest 已通过。

**Core technologies:**
- **Vanilla JavaScript ES2020+，单个 classic `game.js`**：承载全部逻辑与绘制 — 符合无构建、物理单文件和工坊原样内联要求；不改成 TypeScript、ES modules 或多个运行时脚本。
- **`@zseven-w/dsh-game-studio@0.1.0-rc.11` + collector + landscape + `1280×720` 逻辑视口**：承载项目创建、预览、build/playtest/export — 版本来自本机安装包；collector 只复用 Canvas、输入、音频与宿主模式，不照搬其直线追敌、无掩体和小规模分离逻辑。
- **Canvas 2D + Web Audio + Pointer Events + `requestAnimationFrame`**：分别承担程序化暗黑卡通矢量画面、合成音效/背景乐、键鼠与多指输入、帧调度 — 与离线 CSP、无外部素材及双端要求一致；`AudioContext` 必须由真实用户手势创建或 `resume()`。
- **项目内自研 PRNG、MapData、碰撞/LOS、导航、空间索引与对象池**：保证可复现布局、一致阻挡和后期尸潮性能 — 不把第三方寻路、物理、渲染或音频库变成运行时依赖。
- **工坊单文件分发链**：`game_studio_build` 生成 `dist/index.html`，验收后 `game_studio_export` 生成 `export/<slug>.html` — 构建必须内联 `window.GAME`、`game.js` 与本地 slot 资产，文件 `<24 MiB`，`file://` 离线可玩且外部请求为零。

**工具基线：**DSH **0.2.1+**（本机关联 `@deepseek-ai/dsh-tools@0.2.1-rc.5`）；插件自带 Playwright Core **1.64.1**，不另装一套；Node 采用文档中更严格的 **>=24.11.0**，虽然 `engines.node` 为 `>=22.0.0`；本机检测 Chrome **159.0.8154.113**，Edge 版本未知。首次创建必须调用 `game_studio_create`，推荐独立目录 `D:\Personal\game\feicheng-shichao`，因为工作区根目录非空且创建工具要求新的空目录；不得参考或复用 `zombie-siege` / `zombie-dungeon`。

### Expected Features

详细依据见 [FEATURES.md](<D:/Personal/game/.planning/research/FEATURES.md>)。以下 Must/Should 是模板分类，不改变需求优先级：列入本小节的差异化项同样是用户已确认 v1，并非“有余力再做”。

**Must have (table stakes；已确认 v1):**
- **移动优先与自动步枪** — WASD/方向键或手机横屏左摇杆只控制移动；自动攻击射程内最近且真实无遮挡的僵尸，有限弹匣、无限后备弹药并自动换弹。
- **完整 8 波短局** — 四类僵尸递进，第 8 波 Boss 具备冲撞、召唤与范围攻击；目标总时长约 8–10 分钟，清波后休整 5 秒。
- **局内成长与生存循环** — 击杀得经验，升级三选一，含基础属性与多重弹/穿透/弹射；医疗包掉落与过波少量回血提供容错。
- **胜败与新图重开** — Boss 击败形成胜利，死亡展示击杀数、到达波次与生存时间，并一键生成新障碍地图；胜利结算的具体字段仍待需求细化，不能自行增加元成长。
- **双端音画与交付** — 跟随镜头、暗黑卡通矢量、清晰战斗反馈、程序音效/简单背景乐/静音；完成桌面与手机横屏 playtest，导出直接可玩的单文件 HTML。

**Should have (competitive；本作已确认 v1 的差异化):**
- **固定街道骨架 + 每局随机主要障碍** — 保持城市结构可学习，同时改变突围路线；出生安全、全图连通和多条可绕行路线是硬约束。
- **统一、稳定的掩体与真实射界** — 主要障碍不可破坏，同时阻挡玩家、僵尸和双方子弹；选敌顺序是射程/存活过滤 → LOS → 最近且稳定决胜，而不是锁定墙后最近者后停火。
- **弹道构筑与地图几何联动** — 多重弹、穿透、弹射必须服务站位和路线选择；次数、命中去重与伤害预算需在需求/计划中明确，不能默认无限穿透或反弹。

**Defer (v2+；均需新决策，不是当前承诺):**
- 多地图、多模式、多难度，更多角色、主武器、敌人和 Boss。
- 局外解锁、永久成长、种子分享、每日挑战、账号、后端、联机与全球排行榜。
- TS-10 玩家暂停/失焦产品行为、手动瞄准、触控布局选项、减少动态效果、本地最佳纪录当前只属于待确认建议，不应混入上述已确认范围；后台恢复时清理输入和避免时钟跳跃属于技术健壮性，不自动等于新增玩家暂停功能。

### Architecture Approach

详细依据见 [ARCHITECTURE.md](<D:/Personal/game/.planning/research/ARCHITECTURE.md>)。物理上只有一个 `game.js`，逻辑上按 Platform/Input → FixedStepSimulation → Renderer/HUD/Camera/Audio → TelemetryBridge 单向组织。`MapData` 是静态几何的唯一事实源，渲染、角色碰撞、自动瞄准 LOS、双方弹道和导航都从它派生；模拟独立写权威状态，表现层只读快照并消费事件，不能反写位置、HP、伤害、波次或权威 RNG。

**Major components:**
1. **PlatformAdapter + InputRouter + RunController** — 处理 Canvas/DPR/rAF/resize、键盘与 per-`pointerId` 触控，把玩家和 `__autoplay` 都变成同一组生产命令；标题、进行、内部升级/休整、胜负与重开由可靠状态迁移统一仲裁。
2. **MapSystem + Collision/LOS + SpatialIndex + NavigationSystem** — 固定道路骨架与受约束随机 socket，验证出生安全、可达分量与双绕行；统一圆/AABB 几何、线段最近命中和扫掠碰撞；以空间哈希做 broad phase，以共享流场和局部避让承载尸潮，而非逐僵尸逐帧 A*。
3. **Weapon/Projectile/Combat + Enemy/Wave/Progression** — 最近可见选敌、弹匣/换弹、双方弹道、穿透/弹射命中去重进入统一 `DamageEvent`；敌人表、`WAVE_TABLE`、升级表和 Boss 子状态机保持数据驱动。
4. **Camera/Renderer/ArtFactory/HUD + AudioBus** — 世界、屏幕和 Canvas backing store 坐标显式分离；代码角色与 slot 缩略图同源；静态地图分块缓存和视口裁剪只属于表现降级，声音和粒子只消费有容量上限的表现事件。
5. **TelemetryBridge + 文件内测试缝** — 保留 `window.GAME`、`window.__gameState()`、`window.__autoplay(state)`、`window.__renderSlots(size)` 与 `postMessage` 合约；`phase` 只用 `title/playing/won/lost`，升级/休整等用内部 `mode` 表示；`#test` 下的纯模拟测试不能成为玩家作弊入口。

权威模拟以 60 Hz 固定步长推进，游戏、波次、预警和休整只累计模拟时间；相同 seed + 相同命令流必须得到相同状态哈希。`mapRng / spawnRng / upgradeRng / fxRng` 等按职责派生，表现随机不能扰动地图、战斗或升级。地图建议尺寸、导航格、帧差补步上限、实体池与流场更新频率均是实现候选参数，不是插件限制，也不是用户新增需求，必须在对应阶段通过测试收敛。

### Critical Pitfalls

综合 [PITFALLS.md](<D:/Personal/game/.planning/research/PITFALLS.md>) 与另外三份研究，优先阻断以下五组相互放大的风险：

1. **随机布局封死出生、道路或体型通道** — 固定可行走骨架、seed PRNG、按角色半径膨胀的导航几何、普通/重型（含 Boss）clearance、双点不相交通路验证和有上限的重试/安全 fallback；失败 seed 永久归档，首轮以 10,000 seeds 作为严格风险门，而非一次人工目测。
2. **“看得见却打不到”、双方规则漂移与高速穿透** — 移动、LOS、玩家弹、喷吐弹、Boss 冲撞共用几何 epsilon、segment/sweep 与最早命中 `t`；穿透/弹射保存唯一命中记录，AoE 是否受掩体影响必须单独明确，不能含混推导。
3. **尸潮卡墙、目标抖动与后期计算量失控** — 射程和 LOS 过滤后按 `(distance, stableEntityId)` 选敌；流场共享、动态单位只做局部分离，空间哈希、对象池、实体/音频硬上限与卡死观测必须在峰值前进入实现，不能留到导出前补救。
4. **可变帧差、成长叠乘和 Boss 状态让完整局失真** — 单一时钟和数据表驱动，升级规则与召唤/反弹/掉落有上限，休整/升级不偷跑战斗；用真实规则的多种构筑跑完整八波，避免只看开发者无敌、单波或超长血条制造的假时长。
5. **clean 报告掩盖触控、音频、性能与版本问题** — Web landscape `960×540` 是 `touch:false`，手机必须另跑 touch landscape 和真机；headless 不证明真实发声，60 秒 clean 不证明八波通关，`autoplay=game` 不证明真实射击。最终必须核查位移/shots/kills、`buildCurrent=true`、完整局长证据和导出物断网重开。

## Implications for Roadmap

按 `config.json` 的 **coarse** 粒度，建议合并 ARCHITECTURE 的十个构建步骤为 **5 个阶段**，并直接对齐 PITFALLS 的五组风险门。每个阶段都必须形成可验证交付，不把算法、性能和验收债务统一下沉到最后。以下数值门槛是研究建议的质量门，不是对用户 v1 玩法范围的追加。

### Phase 1: 可测试世界内核
**Rationale:** 地图、几何、时钟和状态接口是后续所有系统的共同依赖；若先堆武器、波次和表现，会同时放大死局、穿墙和不可复现问题。  
**Delivers:** 在 `D:\Personal\game\feicheng-shichao` 通过 `game_studio_create` 建立独立 collector/landscape 项目；形成 `game.json`、分区后的单 `game.js`、Boot 与宿主四契约；完成固定步循环、RunController、seed RNG、固定街道 + 随机 socket、`MapData`、统一碰撞/LOS、基础流场/空间索引、只读遥测和 `#test` 纯逻辑测试入口。  
**Addresses:** 为 DF-01/DF-05 城市与绕行、DF-02 稳定掩体、TS-09 世界坐标及全部后续 v1 功能建立底座，不提前宣称玩法完成。  
**Avoids:** Pitfall 1 随机死局、2 多份几何、4 导航基础、6 可变时钟/重开残留、10 缺少可观测性、11 假状态接口。  
**Risk gate:** 玩家/敌人出生与障碍不重叠，普通和重型导航均连通且具有双路线；10,000 seeds 失败可重放，fallback 有上限和计数；五类几何夹具一致，30/60/120Hz 重放结果相同，2 秒后台恢复不补完整段模拟。  
**Research flag:** **需要深入研究**，以可执行原型确定双路线验证、clearance、固定步补步上限（研究中有 5 与 6 两种候选）和确定性哈希方案。

### Phase 2: 战斗与移动垂直切片
**Rationale:** 世界契约稳定后，先用最少敌种证明“移动 → 找射界 → 自动射击 → 换弹 → 击杀”真实成立，再扩成八波，可把目标选择、弹道与输入问题限制在小闭环。  
**Delivers:** 键盘/Pointer 统一输入、跟随镜头与屏幕 HUD 坐标、可移动玩家、动态空间索引、基础行尸与喷吐者、最近可见自动步枪、弹匣/无限后备/自动换弹、双方弹道、统一伤害、最小战斗反馈和只发生产命令的专用 `__autoplay`。  
**Addresses:** TS-01、TS-07、TS-09、DF-02、DF-03，并最小化接入 TS-04/TS-06 所需事件；不新增手动瞄准。  
**Avoids:** Pitfall 2 弹道/冲撞几何漂移、3 自动瞄准错误、4 近战和喷吐卡死、7 坐标混用、8 输入抽象、10 全量扫描、11 自动验收假阳性。  
**Risk gate:** “近但隔墙、远但可见、等距、死亡目标”均选择正确；无可见目标停火但换弹继续，高速弹先中墙则不伤后敌；U/S/窄门地图可绕障，镜头坐标往返误差不超过 1 CSS px，自动试玩有真实位移、射击和击杀。  
**Research flag:** **可跳过通用研究阶段**，复用 Phase 1 已证实契约与成熟 Canvas/输入模式；但不能跳过上述专项回归。

### Phase 3: 八波成长与 Boss
**Rationale:** 只有垂直切片的 DPS、承伤、命中和经验产出可信后，才能调校波次和构筑；Boss 和结局应建立在同一战斗/几何/时钟规则上，而不是独立脚本演示。  
**Delivers:** 行尸、疾行者、重装者、喷吐者完整差异；8 波 `WAVE_TABLE`、5 秒休整、经验/医疗掉落、过波回血、三选一及基础属性/多重弹/穿透/弹射；Boss 冲撞/召唤/AoE 与阶段预警；`won/lost`、死亡三项统计和新 seed 新图重开。  
**Addresses:** TS-02、TS-03、TS-04、TS-05 与 DF-04，完成全部已确认单局玩法闭环。  
**Avoids:** Pitfall 1 Boss 通道、2 穿透/弹射/冲撞、4 峰值拥堵、5 数值与休整失衡、6 全状态重置，以及无上限实体导致的 Pitfall 10。  
**Risk gate:** 三选一合法且连升 FIFO 不丢，穿透/弹射不重复命中，召唤和反弹有上限，休整不承伤，Boss 不穿墙且胜负只迁移一次；建议 30 个固定 seed × 至少三类合法升级倾向跑真实规则，完整有效通关样本中位总时长 8–10 分钟（含 7 次共 35 秒休整），20 次重开无残留。  
**Research flag:** **需要深入研究**，重点是经验/DPS/波次预算模型、升级组合上限、Boss 预警与召唤规则，以及长局自动化证据；机器人胜率只能调参，不能冒充真人乐趣验证。

### Phase 4: 双端镜头、输入与音画加固
**Rationale:** 核心玩法冻结后，再集中完成美术、音频和触控加固，能避免表现层反向改变模拟，同时把桌面 clean 与真实手机可用性明确分开。  
**Delivers:** 全部程序化角色/障碍/弹道美术与同源 `__renderSlots`，最终 HUD/战斗预警、静态 chunk 缓存与视口裁剪、粒子上限；完整多指摇杆/按钮、safe-area/resize/旋转处理；单 `AudioContext` 程序音效、简单背景乐、master 静音、声音节流与后台恢复。  
**Addresses:** TS-06、TS-07、TS-08、TS-09 的双端完成度；不新增 TS-10 玩家暂停、音量设置或自定义摇杆，除非用户另行确认。  
**Avoids:** Pitfall 6 后台恢复、7 镜头/DPR/输入偏移、8 页面滚动与粘指、9 音频解锁/voice 泄漏、10 高 DPR 和全图绘制。  
**Risk gate:** 双指摇杆 + 选卡互不抢占，`pointerup/pointercancel/lostpointercapture/blur/visibilitychange` 后输入归零，页面 `scrollX/scrollY` 保持 0；DPR 1/2/3、地图四角和 resize 后坐标一致；真实手势后音频为 running，静音无新 voice，重开/后台恢复后 context 和 voice 基线稳定。  
**Research flag:** **需要针对性深入研究**，集中核实目标移动浏览器的 Pointer Events、safe-area、地址栏/dvh 与 AudioContext 中断恢复差异；桌面 Web 横屏结果不能替代该研究。

### Phase 5: 性能、完整验收与单文件导出
**Rationale:** 最后阶段不是补做核心系统，而是用固定证据链验证最终版本，在峰值负载、完整一局、重开 soak、目标触控设备与离线导出物上签收。  
**Delivers:** 第 8 波峰值性能调优、完整确定性与回归报告、桌面和 touch-landscape 工坊报告、真实手机检查、最终 `game_studio_build`、`<24 MiB` 的 `dist/index.html` 与 `game_studio_export` 产物及归档证据。  
**Uses:** `node --check game.js` → `game_studio_build` → `game_studio_playtest`（Web + TapTap/WeChat 横屏）→ 必要 preview/真机 → `game_studio_export`；不用手写脚本拼 HTML，不用临时 rules 冒充正式平衡。  
**Addresses:** PROJECT 的双端 playtest 和单文件交付要求，并对 Phase 1–4 的所有已确认需求做最终回归。  
**Avoids:** Pitfall 1 固定 seed 漏检、4 峰值寻路、5 完整局假时长、6 soak、8/9 实机、10 高峰性能、11 错版/假 clean。  
**Risk gate:** 峰值压力建议用设计峰值 1.5 倍并至少覆盖 100 敌人/300 弹丸同屏 60 秒；记录 P50/P95/P99 帧时、long task、池水位和 path jobs，完整局及重开后对象回基线。工坊 clean 至少满足 `errors=0`、外部请求 `0`、`heroOffScreen=0`、出现过 `playing`、采样 `fps.min>=30`；`taptap` 为 `852×393` touch、`wechat` 为 `844×390` touch。单次工具上限 60 秒，必须与完整八波真实时长证据分列；核查 `buildCurrent=true`，最终导出 HTML 断网打开可开始、胜败与重开。  
**Research flag:** **可跳过通用研究阶段**，工坊路径已由本地源码核验；但性能 profile、真机和完整对局是强制验证，不是可省略的“标准步骤”。

### Phase Ordering Rationale

- **依赖顺序：**统一时钟/几何/地图先于选敌和弹道，垂直战斗先于数值波次，权威规则先于音画表现，最终构建证据晚于所有源码变更。
- **分组理由：**把 ARCHITECTURE 的 0–2 步合并为世界内核、3–4 步合并为战斗切片、5–6 步合并为完整短局、7–8 步合并为双端加固、9 步独立为发布验收，避免 coarse 路线图被文件级任务切碎。
- **风险前置：**地图批量种子、空间索引、只读状态与生产输入 autoplay 从早期进入，性能观测贯穿全程；最终阶段只校准和证明，不再承担本可提前发现的结构问题。
- **范围控制：**每个阶段只映射 PROJECT 已确认条目；研究给出的实体预算、地图尺寸、阈值和 UI 建议均是可替换实现参数，不能形成新玩法承诺。

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1:** 随机布局严格证明、不同体型 clearance、共享几何与固定步确定性决定后续架构；需 `--research-phase` 并形成可运行算法测试，而非继续收集泛泛资料。
- **Phase 3:** 八波时长、成长组合、Boss 节奏和长局机器人缺少实测；需 `--research-phase` 用数据模型与多种构筑闭环验证。
- **Phase 4:** 真机浏览器触控/音频/安全区存在设备差异；需针对性 `--research-phase`，研究结论必须由真实输入与发声检查落地。

Phases with standard patterns (skip research-phase):
- **Phase 2:** 所需几何、输入、武器和宿主模式已有明确本地契约，直接按计划实现并以专项夹具验收；不额外扩展手动瞄准等研究方向。
- **Phase 5:** 构建/导出/clean 契约已经在当前 rc.11 源码中确认，不必寻找新的发布框架；完整对局、性能与真机验证仍必须执行。

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH（宿主/版本）；MEDIUM（跨端运行） | `0.1.0-rc.11`、工具参数、CSP、视口和 hook 来自本机 package 与源码；Chrome 仅检测版本，Edge、真机和跨浏览器表现未验证。 |
| Features | MEDIUM（行业研究）；HIGH（v1 范围来源） | 类型惯例有 Epic 与两个以上官方产品页摘要交叉支持，但外部全文未直接抓取；哪些功能属于 v1 以 PROJECT 为确定依据，不依赖行业趋势。 |
| Architecture | HIGH（系统边界/运行契约）；MEDIUM（预算与算法参数） | 单文件、数据流、宿主字段与状态机可以直接实施；世界尺寸、池容量、导航/缓存参数及补步上限仍需原型和 profile 校准。 |
| Pitfalls | HIGH（契约/失效机制）；MEDIUM（数值风险门） | 本地源码能证明 touch、60 秒、clean 与 buildCurrent 等陷阱；种子规模、压力阈值、时长和帧率门仍需目标设备与完整对局确认。 |

**Overall confidence:** **MEDIUM**。足以约束技术方向、范围与 coarse 阶段顺序，但不足以声称性能、兼容性、难度平衡或真人体验已经验证。

### Gaps to Address

- **规则精确定义不足：**在 REQUIREMENTS/Phase 3 计划中明确穿透与弹射次数、每发唯一命中、齐射耗弹/伤害、升级叠加与兜底项、AoE 与掩体关系、Boss 召唤物清波/清场规则及胜利结算字段；这些是实现细化，不改变已确认功能清单。
- **数值与完整局尚无证据：**用 Phase 1 固定 seed 和 Phase 3 的真实规则全局长跑校准波次、经验、回复、boss HP/召唤及 8–10 分钟中位时长；60 秒 smoke 和缩短 rules 只能验证局部状态。
- **性能参数互相有候选差异：**ARCHITECTURE 的 1,000 seeds/最多 6 补步与 PITFALLS 的 10,000 seeds/最多 5 补步不是已统一事实；建议以较严格风险门为起点，在 Phase 1 固定一种语义并记录理由，实体/缓存预算再由 Phase 5 实测调整。
- **运行环境尚未形成验收事实：**Node 直接 shell PATH、doctor、Edge、真实手机 audio/touch 与第 8 波帧时仍待检查；实施时先通过工坊宿主验证工具链，不能把检测结果写成 playtest 通过。
- **外部资料与 UX 证据有限：**商店页/官方文档只取得检索摘要，直接全文抓取遭 SSRF 阻断；算法决策主要依据本地源码与项目推导。真人走位手感、反馈可读性与机器人策略有效性仍需人工 UAT，且不得据此临时扩写 v1。

## Sources

### Primary (HIGH confidence)
- [PROJECT.md](<D:/Personal/game/.planning/PROJECT.md>) — 已确认 v1 需求、Out of Scope、约束和关键决策；本综合的范围唯一基线。
- [STACK.md](<D:/Personal/game/.planning/research/STACK.md>)、[ARCHITECTURE.md](<D:/Personal/game/.planning/research/ARCHITECTURE.md>)、[PITFALLS.md](<D:/Personal/game/.planning/research/PITFALLS.md>) — 本综合的技术栈、架构与风险输入；版本和宿主结论均可回溯到本地插件。
- [FEATURES.md](<D:/Personal/game/.planning/research/FEATURES.md>) — v1 功能分组、依赖、反功能与外部竞品证据边界；Industry/P2/v2+ 项未被提升为本项目承诺。
- [config.json](<D:/Personal/game/.planning/config.json>) — `granularity: "coarse"`、`commit_docs: false`；据此采用五阶段建议且不生成提交动作。
- `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\package.json`、`README.md`、`INSTALL.md`、`skills\game-studio\SKILL.md`、`template\collector\game.js`、`template\collector\game.json`、`lib\index.js`、`lib\mcp-server.js` — 当前安装版本、Node/Playwright 要求、collector/landscape、`window.GAME`、四值 phase、自动玩家、构建/试玩/导出、60 秒与 clean 判定的直接依据。
- 本机 `C:\Program Files\Google\Chrome\Application\chrome.exe` 文件版本检查 — Chrome `159.0.8154.113` 仅证明安装与版本，不证明运行验收。

### Secondary (MEDIUM confidence)
- [Epic Games Store 幸存者类型介绍](https://store.epicgames.com/news/discover-the-best-survivor-games-on-epic-games-store-from-vampire-survivors-to-brotato?lang=zh-CN)、[Vampire Survivors 官方 Steam 页](https://store.steampowered.com/app/1794680/Vampire_Survivors/)、[Brotato 官方 Google Play 页](https://play.google.com/store/apps/details?hl=en&id=com.brotato.shooting.survivors.action.roguelike)、[20 Minutes Till Dawn 官方 Steam 页](https://store.steampowered.com/app/1966900/20_Minutes_Till_Dawn/) — 自动攻击、短局、构筑、波次与触控惯例；用于背景，不扩大 PROJECT 范围。
- [Node.js 24.11.0 (LTS)](https://nodejs.org/en/blog/release/v24.11.0)、[MDN Canvas API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)、[MDN requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)、[MDN Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)、[MDN Pointer events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events)、[MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action) — API 成熟度、手势与帧调度方向；原研究环境未直接读取完整正文。
- [Game Accessibility Guidelines：虚拟控件尺寸与间距](https://gameaccessibilityguidelines.com/ensure-interactive-elements-virtual-controls-are-large-and-well-spaced-particularly-on-small-or-touch-screens/) — 只支撑触控可用性检查，不构成新增设置项需求。

### Tertiary (LOW confidence / needs validation)
- ARCHITECTURE/PITFALLS 中地图 `72×54` 格、`4608×3456` 世界、240 敌人/768 弹丸等初始预算，以及 4–10Hz、1.5 倍峰值等阈值 — 都是工程候选或风险触发线，不是硬件实测、插件限制或用户确认数值。
- Edge 可用性、移动 Safari/Chrome 的真实音频与多指行为、完整八波平衡、P95/P99 帧时和内存斜率 — 尚无结果文件支持，必须由后续 doctor、playtest、真机与归档报告补齐。

---
*Research completed: 2026-12-30*  
*Ready for roadmap: yes*
