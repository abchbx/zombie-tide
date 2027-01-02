# Phase 1: 可探索的随机城市内核 - Context

**Gathered:** 2026-12-30
**Status:** Ready for planning

<domain>
## Phase Boundary

交付一个玩家可以实际探索的随机废弃城市：固定街道骨架承载每局变化的障碍组合；桌面移动、滚动镜头、出生安全和统一碰撞几何形成第一个端到端可玩切片。本阶段只覆盖 MAP-01–04、INPUT-01。正式自动射击、伤害、手机摇杆、敌潮、成长和结算分别属于后续阶段；几何测试夹具可以使用不代表正式玩法的验证实体。

</domain>

<decisions>
## Implementation Decisions

### 城市尺度与街区形态
- **D-01:** 从地图一端移动到另一端的目标体感约 45 秒，为 8–10 分钟短局保留拉扯空间并减少空路。
- **D-02:** 固定街道骨架采用网格主路+环形支路，主要路线受阻时存在方向清楚的替代环路。
- **D-03:** 中心广场、医院、车站、加油站作为四个不可进入的视觉地标，帮助玩家在滚动地图中辨认方位。
- **D-04:** 地图外圈由坍塌高架、封城路障和成排废车构成废墟封锁带，不采用无世界内解释的隐形墙。

### 障碍密度与绕行手感
- **D-05:** 采用宽街+成簇掩体；玩家可以边打边退，也需要通过换位获得射界。
- **D-06:** 以街区为单位从多种掩体组合中抽取并改变朝向，避免逐件完全随机造成的别扭布局。
- **D-07:** 主路允许尸潮展开，少量小巷形成窄捷径；玩家可钻小巷，重型敌人与 Boss 绕主路。
- **D-08:** 阴影、车顶等非贴地装饰不参与碰撞；贴地底座轮廓是角色、验证僵尸与双方弹体共用的唯一障碍几何。 — **Reversibility:** costly — 后续地图生成、角色控制器、敌人导航、LOS、弹道与几何回归都依赖这一统一轮廓约定。

### 出生区域与开场方向
- **D-09:** 每局从通过安全与连通验证的随机区域出生，不固定中心广场。
- **D-10:** 开场约 1 秒略拉远镜头，显示最近地标与两条可通行路线，然后回到正常视野。
- **D-11:** 出生空间为开阔多出口街口，至少有两条不同方向的可通行路线。
- **D-12:** 连续重开避开上一局出生区域，并优先改变出生朝向，降低重复感。

### 移动与镜头手感
- **D-13:** 桌面移动轻快直给：按下即走、松开即停、转向直接，不加入明显惯性。
- **D-14:** 镜头平滑跟随并向移动方向小幅前移，停下后缓慢回中，不向自动瞄准目标偏移。
- **D-15:** 斜向碰墙后沿墙滑动，避免被小拐角黏住；不采用碰墙反弹。
- **D-16:** 镜头在地图边缘停止并不显示外部空白，角色仍可继续靠近边缘。

### Agent's Discretion

- 具体世界尺寸、角色速度、相机前移量与平滑时间由规划和可玩原型校准，服务 D-01 与 D-13–16 的体感。
- 种子 PRNG、街区模板数据结构、连通与双路线验证、不同体型 clearance、固定步补步上限、确定性状态哈希及测试接口属于技术设计，不再询问用户。
- 视觉地标的具体图形、街区装饰与颜色由代码绘制实现，保持统一暗黑卡通矢量风格；不引入外部素材。

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### 已批准范围
- `.planning/PROJECT.md` — 项目核心价值、完整 v1 约束与独立交付目标。
- `.planning/REQUIREMENTS.md` §城市与地图、§双端输入 — MAP-01–04、INPUT-01 的用户可验收需求。
- `.planning/ROADMAP.md` §Phase 1 — 本阶段固定边界、成功标准、研究与验证要求。

### 研究与技术约束
- `.planning/research/SUMMARY.md` — 跨维度结论与 Phase 1 风险门。
- `.planning/research/STACK.md` — 游戏工坊 rc.11、collector 2D、单 `game.js`、无构建与主机契约。
- `.planning/research/ARCHITECTURE.md` — 组件读写边界、固定步数据流、地图/碰撞/LOS/相机接口和测试缝。
- `.planning/research/PITFALLS.md` — 随机连通、双路线、出生安全、碰撞统一、固定步与镜头风险。

### 游戏工坊实际实现
- `C:/Users/<user>/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/skills/game-studio/SKILL.md` — 创建、构建、试玩与导出规则。
- `C:/Users/<user>/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/template/collector/game.js` — 当前 rc.11 的真实 2D classic script、Canvas、输入和 host hook 范例。

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- 本游戏为 greenfield，工作区没有可复用的本项目代码，也不读取或复用 `zombie-siege` / `zombie-dungeon`。
- 仅复用游戏工坊 collector 模板的 Canvas 尺寸换算、DPR、键盘事件、基础帧循环和 host hook 模式；地图、角色控制、碰撞、相机与测试逻辑需新写。

### Established Patterns
- 单个 classic `game.js`、Canvas 2D、无第三方游戏运行时、无构建步骤；正式 HTML 必须由游戏工坊构建与导出。
- 60Hz 固定步模拟与渲染解耦、可复现 seed、统一几何和确定性测试缝是规划输入，不是可跳过的装饰。

### Integration Points
- 新独立项目目录计划为 `D:\Personal\game\feicheng-shichao`，通过游戏工坊创建；本工作区仅保存 GSD 规划与验收证据。
- `window.GAME`、`window.__renderSlots`、`window.__gameState` 和确定性测试 hook 必须与本机 rc.11 的真实契约一致。

</code_context>

<specifics>
## Specific Ideas

- 玩家应能一眼分辨主路、窄捷径、视觉地标与贴地碰撞边界；探索感来自换街区和换路线，不来自隐形墙或迷宫式迷路。
- 开场随机出生但仍要快速建立方向感；镜头的小幅前移与短暂环顾服务于“看清路线”，不能干扰后续走位。

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 1-可探索的随机城市内核*
*Context gathered: 2026-12-30*
