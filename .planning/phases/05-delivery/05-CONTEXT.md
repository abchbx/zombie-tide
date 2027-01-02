# Phase 5: 完整验收与离线交付 - Context

**Gathered:** 2027-01-01（askPolicy=never，按 PROJECT/ROADMAP/REQUIREMENTS 与关键事实自主决策，假设显式记录）
**Status:** Ready for planning

<domain>
## Phase Boundary

本阶段只交付两件事，Requirements 恰为 **DELIV-01、DELIV-02**：

1. **DELIV-01**：在游戏工坊验收过的桌面（web 横屏 960×540）与手机横屏（wechat 844×390 touch / taptap 852×393 touch）版本中，完成**同一套**移动、战斗、升级、暂停、胜败结算与重开流程，并附高峰尸潮/弹道/效果下的帧时与重开 soak 证据。
2. **DELIV-02**：交付由**游戏工坊 `game_studio_export`** 导出的独立可玩单文件 HTML；`file://` 直接打开、断网、零外部请求、零后端、无构建步骤，体积 **< 24 MiB**，且该导出文件本身能在断网浏览器中开始并完成游戏（不是只验证 `dist/index.html`）。

不做：任何游戏逻辑/数值/UI/音频的新增或改写（属于 Phase 1–4）；不做 v2 的任何内容；不把 60 秒 clean smoke 当作完整对局验收；不手拼/手改导出 HTML。
</domain>

<decisions>
## Implementation Decisions

### 验收环境与构建来源
- **D-01:** 验收对象只在执行期构建：`game_studio_build` 产出 `dist/index.html` 后再 `game_studio_playtest`，最后 `game_studio_export`；所有调用走 `.planning/phases/02-combat-slice/phase2-studio-call.cjs`（`node phase2-studio-call.cjs <toolName> <argsJsonFile> <rawResultOut>`）的 JSON-RPC stdio 包装，绝不手写或改写 HTML。**已知坑**：`args.json` 必须同时传 `path` 与 `workspaceDir`（`{"path":"D:/Personal/game/feicheng-shichao","workspaceDir":"D:/Personal/game"}`），否则插件会去根目录找 `game.json`。（原写 `phase5-studio-call.cjs` 的文件不存在，已订正。）
- **D-02:** 基线源码以执行时最新 `feicheng-shichao/game.js` 为准（Phase 3/4 会继续演进），不得把 278120B / `937ba96b…` 写死为验收指纹；只把它记为设计时读过的基线，执行前先算一次当前源码 SHA-256 写入证据头。
- **D-03:** 每次验收前必跑 `node --check feicheng-shichao/game.js`；`package.json` 无 build 步骤，禁止引入打包器。
- **D-04:** 必须沿用 `@zseven-w/dsh-game-studio@0.1.0-rc.11` 真实 MCP 服务器 `…\plugins\game-studio\scripts\mcp-server.mjs`；若插件版本变化，先复核工具入参与 clean 公式再继续，不得假设跨版本契约恒定。

### 长流程完整通关（替代 60 秒上限）
- **D-05:** 每个 clean 对局都以插件 `lib/index.js` 约 5525 行的公式为准：`errors=0`、外部请求 `0`、`heroOffScreen=0`、出现过 `playing`、且 `fps===undefined || fps.min>=30`。任何单一条件失败即该段不 clean，不得放宽阈值。
- **D-06:** 单次 `game_studio_playtest` 的 `seconds` 上限 60（1–60），**8–10 分钟完整通关必须分段**：按波次/阶段切成 ≤60s 的连续段（每段 `seconds=60`），每段保存 `.studio/playtests/run-*` 原始证据与段间状态快照（波次、击杀、生命、经验、阶段），并把各段拼成一条带时间戳的连续通关记录；禁止用 60s smoke 冒充完整局。
- **D-07:** 分段方案必须覆盖：第 1–7 波每波至少一段且含 5 秒休整观察，第 8 波 Boss 全程（冲撞、范围预警、召唤上限），胜利结算只出现一次且显示击杀数/完成波次/生存时间；段数不足或任一段非 clean 则该次通关失败。
- **D-08:** 至少保留三种合法构筑路径（如基础属性、多重弹、穿透/弹射组合）各跑通完整八波，并另跑失败路径到死亡结算；机器人结果只作调参/验收证据，不代替真人手感。

### 双端同套流程与性能/重开
- **D-09:** 桌面（`platform:"web"`，`touch:false`，960×540）与手机横屏（`platform:"wechat"` 844×390 与 `platform:"taptap"` 852×393，均 `touch:true`）各自跑同一套流程：移动、自动战斗、升级三选一、暂停/恢复、胜败结算、重开；分段覆盖八波与 Boss，不只跑首屏。
- **D-10:** 桌面与手机都必须记录高峰尸潮/弹道/效果下的帧时与 `fps.min`；clean 判定下限 30 FPS，60 FPS 仅作优化目标；另记录 CPU/内存与 `heroOffScreen`，并要求续接分段中不存在上一局残留（实体、输入、计时器、临时状态）。
- **D-11:** 重开 soak：从胜利与失败结算各触发重开，验证新障碍布局通过安全/连通/绕行验证、上一局实体/输入/计时器/临时状态清空、新局可再次正常开始；重复 ≥3 次。
- **D-12:** 手机触控证据必须在 `touch:true` 横屏下取得（虚拟摇杆/选卡触控）；桌面结果不能替代触控与发声检查。真机手工检查列为发布前必须项并记录设备/浏览器，但不能替代自动化证据。

### 离线单文件导出
- **D-13:** 先 `game_studio_build` 生成 `dist/index.html`，再 `game_studio_export` 生成 `export/<name>.html`；导出文件大小必须 **< 24 MiB**（构建超限是发布阻断项）。
- **D-14:** 独立离线验收针对 `export/` 的最终文件：用 `file://` 直接打开，必须先 `context.setOffline(true)` 强制断网（不是只记录请求），再确认零外部请求、零后端、零构建、无 CDN；在断网条件完成开始→八波→Boss→结算→重开（可用分段续跑，但必须是对导出文件的完整通关证据）。
- **D-15:** 同时确认 `buildCurrent` 与导出文件来自同一次最新源码构建（记录 build 版本/时间与源码 SHA-256 对齐），避免“测的是旧构建”。
- **D-16:** 导出证据需记录：导出路径、字节数（< 24 MiB）、SHA-256、`file://` 加载、外部请求 0、console errors 0、完整通关分段清单；任何一项缺失即 DELIV-02 未验收。

### 执行顺序与门禁
- **D-17:** 执行顺序固定：源码语法检查 → `game_studio_build` → `game_studio_playtest`（桌面/触控 smoke）→ 长流程分段完整通关（双端）→ 重开 soak 与性能 profile → 真机手工检查 → `game_studio_export` → 导出文件断网 `file://` 完整通关 → 证据归档。每一步的失败都阻断后续验收，不允许跳过。
- **D-18:** 所有验收结论只写进 Phase 5 自己的 `05-VERIFICATION.md`/执行证据文件；本规划阶段不修改 REQUIREMENTS/STATE 的完成状态，也不改 Phase 1–4 的既有文档。
- **D-19:** 本阶段不需要新增游戏实现代码或改动 `feicheng-shichao/game.js`、`dist/`、`export/`、`assets/`；若验收发现缺陷，只登记为阻断项并回到所属阶段修复后重跑，不在 Phase 5 直接改源码。
- **D-20:** 执行前置门：Phase 3（八波+Boss+重开）与 Phase 4（音画/暂停/可访问性/纪录）必须先各自完成实现并通过验收（有真实 SUMMARY/VERIFICATION 证据）；Phase 2 的 15 秒三端 playtest 只证明 Phase 2 切片，不能替代 Phase 3/4 验收，也不得把预期写成实测。同一 build `3a09306d94d4` 上有两组独立真实运行：①`02-official-*.json`（runDir 02:26–02:27）web 53/60、wechat 54/59、taptap 44/59；②Lead 独立重跑 `lead-phase2-official-recheck.json`（runDir 05:03/05:06/05:07）web 50/56、wechat 51/56、taptap 30/55；均为 15s 事实、不代表八波通关。硬门文件统一为 `evidence/upstream-gate.json`：文件缺失或其中 Phase 3/4 未标完成 → 本阶段全部任务 blocked，不产出通过结论。

### Agent's Discretion
- 分段切分的具体时间点/段数（满足 D-06–D-07 即可）由执行期按真实对局时长调整。
- 证据文件格式、目录命名、Python/Node 统计脚本由执行期决定；只需真实落盘且可复算。
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/PROJECT.md` — 核心价值、v1 约束、独立单文件交付目标。
- `.planning/REQUIREMENTS.md` §验收与交付 — DELIV-01、DELIV-02 原文。
- `.planning/ROADMAP.md` §Phase 5 — 边界、三条成功标准、验证要求。
- `.planning/research/STACK.md` — 工坊 rc.11、collector 2D、单 `game.js`、build/playtest/export 合约、24 MiB 与 clean 公式。
- `.planning/research/PITFALLS.md` — 导出、性能与验收陷阱。
- `C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/plugins/game-studio/scripts/mcp-server.mjs` — 真实 MCP 入口。
- `C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/lib/index.js`（真实库，365050 字节；约 5525 行 clean 公式、425–441 行导出 24 MiB 检查）— 以执行时安装版本为准复核。注意**不是** `.../plugins/game-studio/lib/index.js`，该路径不存在。
- `.planning/phases/02-combat-slice/phase2-studio-call.cjs` — 已使用的 JSON-RPC stdio 包装（Phase 5 复用）。
- `.planning/phases/02-combat-slice/02-schema-game_studio_build.json` / `02-schema-game_studio_export.json` / `02-schema-game_studio_playtest.json` — 真实入参 schema。
- `.planning/phases/01-random-city-core/01-VERIFICATION.md` 与 Phase 2 SUMMARY — 既有证据风格与遗留项（只读参考）。
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `phase2-studio-call.cjs`（JSON-RPC stdio）与三份 schema JSON 可直接复用为 Phase 5 调用层。
- 工坊自带 `.studio/playtests/run-*` 原始证据目录、`dist/index.html`、`export/<slug>.html`。
- Phase 1 的浏览器驱动（`phase1-browser-check.cjs`）可作为 `file://` 离线断网驱动的写法参考。

### Established Patterns
- 单 classic `game.js` + Canvas 2D，无构建步骤，无第三方运行时；正式 HTML 只能由工坊 build/export 生成。
- 证据以真实 JSON/MD 落盘，结论必须可复算，禁止把未执行项写成通过。

### Integration Points
- 执行期在集成后的相应用户/阶段 worktree 读取最新 `feicheng-shichao/game.js`；本规划 worktree 只写 `.planning/phases/05-delivery/`。
- 依赖 Phase 3（八波+Boss、重开）与 Phase 4（音画、暂停、可访问性、纪录）已实现并通过各自验收；Phase 5 只做端到端验收与交付。
</code_context>

<specifics>
## Specific Ideas

- 长流程证据不要只看最终截图：每段保留 playtest run 目录、phase 序列、生命/波次/击杀曲线与 FPS 分布，段与段之间用状态快照对齐。
- 导出文件验收可以“离线 file:// + 分段自动/半自动演练”，但必须对**导出文件**本身跑完整八波，而不是只跑 `dist/index.html`。
- 性能结论以帧时 p50/p95/p99 与 `fps.min` 同时报告，避免平均值掩盖卡顿。
</specifics>

<deferred>
## Deferred Ideas

- 真实多机型矩阵（更多手机型号/浏览器版本）可作为发布后附加证据，但必须至少有一台真实手机横屏手工检查记录；不在本阶段扩展 v2 内容。
</deferred>

---

*Phase: 5-完整验收与离线交付*
*Context gathered: 2027-01-01*
