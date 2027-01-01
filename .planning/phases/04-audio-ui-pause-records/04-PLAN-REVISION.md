# Phase 4 计划修订记录（回应 04-PLAN-INDEPENDENT-CHECK.md）

- 修订日期：2027-01-01
- 修订对象：`04-01-PLAN.md`、`04-02-PLAN.md`、`04-03-PLAN.md`、`04-04-PLAN.md`，并同步修订 `04-UI-SPEC.md`、`04-RESEARCH.md`、`04-CONTEXT.md`
- 基线 HEAD：`08256c5`（分支 `feat/phase4-audio-ui`，工作区 `D:\Personal\game\.worktrees\phase4-audio-ui`）
- 修订范围：仅 `.planning/phases/04-audio-ui-pause-records/` 内文件与必要 `.planning/STATE.md`；未改 `feicheng-shichao/game.js`、`dist`、`export`、`ROADMAP.md`、`REQUIREMENTS.md`
- 实测数据来源：只读取源码行、运行 `gsd-tools verify plan-structure` 与 D-xx 正则扫描；**未运行任何游戏、构建、playtest、导出或浏览器驱动**（修订者是规划文档角色）

## 0. 修订前基线核对（读源码得到的现状）

| 事实 | 位置 | 结论 |
|---|---|---|
| 真实测试桥 | `feicheng-shichao/game.js:3527` `if (location.hash === '#test') window.__phase1Test = api;` | `__phase2Test` 不存在（0 命中），已全部更正 |
| `window.__gameState` | 定义 `game.js:2100-2128`，注册 `game.js:2137` | 返回对象无 `pauseReason`，本阶段新增 |
| 暂停仍推进 tick | `game.js:1426` `this.tick = nextTick;` 无条件；帧循环 paused 分支 `game.js:3699-3710` 仍调用 `simulation.step()` | D-13 冻结必须同时改两处 |
| 按键白名单无 Escape | `game.js:3531` `controlled` 数组 | D-14 需加入 `'Escape'` |
| `KeyM` 已有静音分支 | `game.js:3541` | D-09 复用同一状态 |
| 暂停遮罩旧实现 | `game.js:2049-2078`：卡片 `#142329`；`L2072-L2073` 触控「继续」「重开」；`L2077` 桌面「P 继续 · R 重开」 | 按 W-05 统一为 `#16202a` + 单一「继续游戏」 |
| 低字号 HUD 文案 | `game.js:1977` 14px monospace、`L1980` 15px sans-serif、`L2010` 14px sans-serif | 按 W-05 提升到 ≥16px（触控 ≥18px） |
| 镜头 look-ahead | `game.js:1624-1629`（`Camera.update`），调用点 `game.js:3711` | D-19 门控由 04-04 Task 2 落地 |
| 帧循环暂停相关 | `game.js:3551-3555` `clearInput()`；`L3558-3562` blur/visibilitychange；`L3659-3668` suspended 分支 | D-15 复用并扩展 |
| 现有暂停命中区 | `touchUI.layout()` `game.js:1554` `pause` r=30；`L1569-1573` `hitTest` | 04-03 Task 2 放大到 ≥44×44 CSS px |

## 1. BLOCKER 修订

### B-01 — verify 仅 `--check`、引用不存在的 `__phase2Test`、D-25 浏览器驱动无任务创建/运行

- 问题：4 份 PLAN 共 12 处 `<automated>` 全是 `--check`；`04-01` 旧 L102/L105 引用 `window.__phase2Test`；无任务创建或运行 `phase4-browser-check.cjs`。
- 改法：
  1. `04-01-PLAN.md` 新增 **Task 4**（L150-L189）：`Phase 4 browser driver and studio rebuild loop`，明确创建 `.planning/phases/04-audio-ui-pause-records/phase4-browser-check.cjs`；文件 `files_modified` 同步加入该脚本。
  2. 驱动 CLI 契约（04-01 L160）：`--suite <hud|audio|pause|access|records|bridge|all>`、`--project <dir>`（默认 `feicheng-shichao`）、`--report <json>`（默认 `04-browser-check.json`）；任一断言失败/pageError/externalRequest/buildCurrent=false 均非零退出。
  3. 报告 JSON 契约（04-01 L161）：`{schema, suite, generatedAt, driver, browser, viewport, project, distPath, buildCurrent, pageErrors, externalRequests, ok, assertions[], preconditionBlocked[]}`；`ok` 仅在断言全过且 `preconditionBlocked` 为空时为 true。
  4. 12 处 `<automated>` 均改为「`--check` 语法 + 真实驱动命令」两条；每条驱动命令后紧跟 `if (-not $?) { throw ... }`，`<fails_when>` 写明非零退出、报告缺失、ok 不为 true、buildCurrent=false 等失败条件。
  5. 驱动命令与报告路径（每个任务）：
     - 04-01 T1 L77 → `--suite hud --report 04-browser-hud.json`；T2 L110 → `records` → `04-browser-records.json`；T3 L139 → `bridge` → `04-browser-bridge.json`；T4 L180 → `bridge`；驱动语法检查 L178。
     - 04-02 T1 L69 / T2 L98 / T3 L127 / T4 L152 → `--suite audio --report 04-browser-audio.json`。
     - 04-03 T1 L68 / T2 L98 / T3 L126 / T4 L151 → `--suite pause --report 04-browser-pause.json`。
     - 04-04 T1 L66 / T2 L96 / T3 L125 / T4 L149 → T1/T2/T4 `--suite access`，T3 `--suite records`（报告 `04-browser-access.json` / `04-browser-records.json`）。
  6. 每份 PLAN 增加 `<verification>`（04-01 L193、04-02 L164、04-03 L163、04-04 L161），写明顺序：语法检查 → 工坊重建 → 驱动套件；并写明「未运行浏览器驱动时不得宣称通过」。
- 新行号（实测 `<verify>` 块范围）：04-01 L74-L80、L107-L113、L136-L141、L175-L182；04-02 L66-L71、L95-L100、L124-L129、L149-L154；04-03 L65-L70、L95-L100、L123-L128、L148-L153；04-04 L63-L68、L93-L98、L122-L127、L146-L151。每份 `<automated>` 计数：04-01 共 9 条（5 条 `--check` + 4 条驱动），04-02/03/04 各 8 条（4 条 `--check` + 4 条驱动）。

### W-02 — `__phase2Test` 引用修正

- 改法：04-01 Task 3 `read_first` 改为 `game.js:3500-3530`（`window.__phase1Test` 的 `#test` 门控注册，L128）与 `game.js:2100-2137`（`gameState` 与 `window.__gameState`）；action 第 4 条（L134）改为「不修改既有 `window.__phase1Test` 与 `window.__gameState` 的既有语义」；04-CONTEXT.md L113 改为 `window.__phase1Test`（`game.js` L3527）/ `window.__gameState`（L2137）。
- 验证：`Select-String -Path 04-0*-PLAN.md,04-UI-SPEC.md,04-RESEARCH.md,04-CONTEXT.md -Pattern "__phase2Test"` → **0 命中**；全目录仅剩 `04-PLAN-INDEPENDENT-CHECK.md` 作为审查历史记录引用该词（不改审查报告原文）。

## 2. WARNING 修订

### W-01 — 4 份 PLAN 末尾只有 `## Coverage`

- 每份新增 `<verification>`、`<success_criteria>`、`<threat_model>`（含 `## Trust Boundaries` 与 `## STRIDE Threat Register` 两张表；开篇声明安全能力标志为 off 不虚构扫描；high 严重度未缓释项阻断执行；T-04-01..T-04-21）、`<output>`、`## Artifacts this phase produces`（分「本 PLAN 新增文件 / `game.js` 新增 symbol / 复用且不得伪称新增」）。
- 新行号：
  - 04-01（258 行）：`<verification>` L193、`<success_criteria>` L209、`<threat_model>` L216、`<output>` L238、`## Coverage` L242、`## Artifacts this phase produces` L246。
  - 04-02（226 行）：L164 / L178 / L186 / L207 / L211 / L215。
  - 04-03（224 行）：L163 / L177 / L184 / L205 / L209 / L213。
  - 04-04（223 行）：L161 / L175 / L182 / L203 / L207 / L211。

### W-03 — D-xx 未在 `<action>` 正文显式点名（12/30）

- 改法：逐条在对应 task 的 `<action>` 编号步骤里以 `D-xx：` 开头写出 ID 与决策内容，不用区间引用。映射见下方第 4 节表格（30/30 全覆盖）。
- 验证：`04-decision-explicit-scan.json`（脚本只扫描 `<task>/<action>` 正文，不扫 objective/read_first/verify/threat_model）→ `coveredCount=30, uncoveredCount=0`。

### W-04 — 补齐具体实现约束

| 项 | 改法 | 位置 |
|---|---|---|
| D-13 暂停冻结 tick | 明确同时改 `game.js:1426`（`step()` paused 不写回 tick、不走推进子步）与 `game.js:3699-3710`（帧循环 paused 分支只处理 resume/restart，其余丢弃并计数）；断言 60 帧 tick 不变、恢复无补跑 | 04-03 L58-L59；驱动断言 L144 |
| D-17 `__gameState.pauseReason` | 04-01 Task 3 第 2 步在 `gameState()`（L2100-L2128）新增 `pauseReason ∈ 'manual'\|'auto'\|null`；04-03 Task 1 第 5 步投影到 `__phase4Test`，同源不缓存 | 04-01 L132；04-03 L62 |
| D-14 Escape 键 | 在 `game.js:3531` `controlled` 白名单加入 `'Escape'`；`KeyP` 与 `Escape` 仅在 playing/paused 生效；复用 `touchUI.layout()` L1554 暂停命中区并放大到 ≥44×44 CSS px、L1569 hitTest、L3564-L3588 pointerdown | 04-03 L89-L93 |
| D-18 三态 | `reducedMotionMode ∈ 'system'\|'on'\|'off'` 默认 `'system'`；`effectiveReducedMotion = (mode==='on') \|\| (mode==='system' && systemReduce)`；旧布尔迁移不回写 | 04-04 L57-L61 |
| D-19 HUD 弹跳与镜头 look-ahead | HUD 数字缩放/位移弹跳在 `effective()` 为 true 时关闭（04-04 L89）；`Camera.update` (`game.js:1624-1629`) 去 look-ahead 偏移并直接 snap，调用点 `game.js:3711` 传入 `MotionGate.effective()`，暴露 `cameraLookaheadActive`（04-04 L90） | 04-04 L86-L91 |

### W-05 — UI-SPEC 自相矛盾与源码冲突

- 裁定：**改 SPEC 对齐字号下限，同时 PLAN 明确把现有像素值提升到 SPEC**（两者一致）。
- 改法：
  1. `04-UI-SPEC.md` L46：`Label | 14px（触控 16px）` → `Label | 16px（触控 18px）`（与 L50 下限一致）。
  2. `04-UI-SPEC.md` 新增 L52「对齐说明」（W-05 裁定）：点名 `game.js` L1977/L1980/L2010 低字号由 04-01 Task 1 第 7 步提升；暂停遮罩卡片 `#142329` → `#16202a`（Secondary），旧「重开」/「P 继续 · R 重开」由 04-03 Task 1 第 4 步移除。
  3. `04-01-PLAN.md` Task 1 第 7 步（L71）：L1977 14px monospace、L1980 15px sans-serif、L2010 14px sans-serif 统一提升 ≥16px（触控 ≥18px），字体栈改为 SPEC 的 `system-ui, -apple-system, "Segoe UI", sans-serif`。
  4. `04-03-PLAN.md` Task 1 第 4 步（L61）：暂停遮罩底色 `#142329` → `#16202a`；移除 L2072-L2073 双按钮与 L2077「P 继续 · R 重开」，统一为单一主入口「继续游戏」（触控与桌面）。
- 新行号：UI-SPEC L46、L52、L59（Secondary 原行顺延 2 行后为 L59）。

### W-06 — 重建与复验 dist 的流程与失败分支

- 改法：04-01 Task 4 第 4-5 步（L162-L165）与 `<verification>`（L193-L207）：
  1. buildCurrent 断言：`dist/index.html` 必须包含当前 `game.js` 源码片段（与 phase1 驱动同法）且文本含 `__phase4Test`、`AudioEngine`、`reducedMotion` 三个标志；缺失即判构建过期、非零退出、不进入功能断言。
  2. 重建命令逐字给出（`game_studio_build`，经 `.planning/phases/01-random-city-core/game-studio-call.cjs` 传入 `{"path":"D:\\Personal\\game\\feicheng-shichao","note":"Phase 4 audio/UI/pause/records","workspaceDir":"D:\\Personal\\game"}`）；禁用旧 dist 结论、禁手写 HTML。
  3. 失败分支：构建非零退出/产物未更新 → buildCurrent=false 非零退出；构建工具不可用 → 报告顶层 `environment: environment-unavailable` + 原因，退出码仍非零，记为未验证。
  4. 04-02 / 04-03 / 04-04 各新增 Task 4 负责改完源码后重建 + 重跑本套件（04-02 L137-L160、04-03 L137-L159、04-04 L135-L157），各自 `<verify>` 含 build 命令 + 驱动命令。
- 当前 dist 状态（未改，仅记录）：`dist/index.html` 仅含旧 `__phase1Test`/`FixedStepSimulation`，无 `__phase4Test`/`AudioEngine`/`reducedMotion`；本修订未重建（修订者禁止运行构建）。

### W-07 — 记录 schema 统一与空态/重置覆盖

- 裁定：统一为 `{bestKills,bestWave,bestSurvivalSec,updatedAt}`（与 04-01 旧 L79、04-PATTERNS L26、04-UI-SPEC 三项一致）。
- 改法：
  1. `04-RESEARCH.md` L80：`{kills,wave,sec,updatedAt}` → `{bestKills,bestWave,bestSurvivalSec,updatedAt}`（并注明唯一 schema）。
  2. 04-01 Task 2 第 1 步（L99）固定 schema 与字段类型；第 3 步（L101）写入 UI-SPEC 空态两段文案并禁止显示 0 作为假纪录。
  3. 空态与重置任务覆盖：04-04 Task 3（L115-L118）设置面板含「重置纪录」按钮、二次确认文案逐字「重置本地纪录：确定清除全部本地最佳纪录？此操作不可撤销。」、确认清空三项、取消无副作用、零纪录走空态。
- 源码中 `fcsc.records.v1` 目前 0 处（尚未实现，符合规划期事实）。

### W-08 — 04-04 的三态 / 重置 / HUD 弹跳 / 镜头 look-ahead 覆盖缺口

- 三态：04-04 Task 1 第 1-5 步（L57-L61），三组断言。
- 重置纪录：04-04 Task 3 第 3-4 步（L117-L118）+ Task 4 断言（L142）。
- HUD 数字弹跳：04-04 Task 2 第 4 步（L89）。
- 镜头 look-ahead：04-04 Task 2 第 5 步（L90）+ `__phase4Test.cameraLookaheadActive`。
- 统一面板入口：04-03 Task 2 第 3 步（L91）挂入口；04-04 Task 3 第 1-2 步（L115-L116）同一实现承载六项内容，可从标题与暂停遮罩打开。
- 验证：04-04 `<verification>`（L161-L173）与 Task 4 `<verify>`（L144-L147）列出这些断言的报告路径 `04-browser-access.json` / `04-browser-records.json`。

### W-09 — 越界依赖 Phase 3 的状态

- 04-01 Task 2 第 5 步（L103）：改为「依赖 Phase 3 提供的 victory/defeat 状态；本阶段只做其在暂停/UI 层的呈现与重开入口；Phase 3 未交付时仅接手动重开路径，victory/defeat 断言标 `precondition-blocked`，不得伪造通过」。`<precondition_note>` L112 复述。
- 04-02 Task 1 第 5 步（L64）：升级音/波次提示音只做**音效入口与合成器**，不实现升级/波次玩法；Phase 3 未交付时 `upgrade`/`wave` 断言标 `precondition-blocked`（另见 04-02 L157、L175）。
- 04-01 `<verification>` L206 总述诚实性约束。

## 3. 复验命令与结果（本次真实运行）

### 3.1 plan-structure

```powershell
cd D:\Personal\game\.worktrees\phase4-audio-ui
$env:ELECTRON_RUN_AS_NODE='1'
& "D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe" "C:\Users\Administrator\.codex\gsd-core\bin\gsd-tools.cjs" verify plan-structure ".planning/phases/04-audio-ui-pause-records/04-01-PLAN.md"
# 04-02-PLAN.md / 04-03-PLAN.md / 04-04-PLAN.md 同法
```

结果（原始输出已存入 `04-revise-plan-structure.json`）：

| PLAN | valid | errors | warnings | tasks |
|---|---|---|---|---|
| 04-01-PLAN.md | true | 0 | 0 | 4 |
| 04-02-PLAN.md | true | 0 | 0 | 4 |
| 04-03-PLAN.md | true | 0 | 0 | 4 |
| 04-04-PLAN.md | true | 0 | 0 | 4 |

说明：按任务书原样运行 `verify plan-structure 04` 时，该子命令把 `04` 当作文件路径，返回 `{"error":"File not found","path":"04"}`（原始输出同时记录在 JSON 的 `phaseArgInvocation` 字段）；因此改为逐份对 4 个 PLAN 文件执行并汇总。这是命令口径适配，不是计划失败。

### 3.2 D-xx 显式覆盖扫描

- 脚本口径：只扫 4 份 PLAN 的 `<task>…<action>` 正文（含跨行），匹配 `D-(01..30)`，去重后按 file:line 记录。
- 结果：`coveredCount = 30`，`uncoveredCount = 0`，`uncovered = []`；明细见 `04-decision-explicit-scan.json`。
- 每题至少 1 处、最多 5 处（D-19 在 04-04 L86-L90 连续 5 步）。

### 3.3 未运行项（如实记录）

| 项目 | 是否运行 | 说明 |
|---|---|---|
| `gsd-tools verify plan-structure` ×4 | **是** | 4/4 valid，0/0 |
| D-xx 正则扫描 | **是** | 30/30 |
| `node --check game.js` | 否 | 修订者不得跑实现类命令；且未改 game.js |
| `game_studio_build` | 否 | 未改源码，未重建 dist；重建流程已写入 PLAN |
| `phase4-browser-check.cjs` | 否 | 脚本尚不存在，由 04-01 Task 4 创建 |
| playtest / export | 否 | 不属修订范围 |
| 读取 `game.js` 核对行号 | 是 | 只读，未改动源码 |

## 4. D-01..D-30 显式覆盖映射（30/30）

| ID | PLAN:行号 | 要点 |
|---|---|---|
| D-01 | 04-01:65 | HudModel.snapshot 单一状态源，绘制层不二次推算 |
| D-02 | 04-01:66 | 五项固定信息顶栏+左下生命区，字号下限 16/18px |
| D-03 | 04-01:67；04-04:91 | 非颜色单独承载；受伤/命中保留描边、文字冗余 |
| D-04 | 04-01:69 | safe-area 内缩；innerHeight 变化走既有 resize 不重建 |
| D-05 | 04-01:70 | 不新增 DOM 层，Canvas 2D + 既有 pointer 通道 |
| D-06 | 04-02:60 | 程序合成枪声/命中/受伤/BGM 零外部文件 |
| D-07 | 04-02:89 | 仅真实手势内创建 AudioContext，持续注册 unlock |
| D-08 | 04-02:90 | locked→unlocking→unlocked，未 resume 前 muted-by-policy、不回放 |
| D-09 | 04-02:91 | M 键与面板静音同一状态；静音不建新声源 |
| D-10 | 04-02:61；04-02:118 | masterGain→muteGain→{musicBus,sfxBus}，v/100，默认 40/70 |
| D-11 | 04-01:104；04-02:119；04-04:119 | fcsc.settings.v1，读写失败降级可见提示 |
| D-12 | 04-02:63 | AudioContext 不可用 → audioAvailable=false，不崩溃 |
| D-13 | 04-03:58；04-03:59 | 冻结 tick（L1426、L3699-L3710），不推进波次/计时，渲染继续 |
| D-14 | 04-03:60；04-03:89；04-03:90 | P/Esc/触控按钮/「继续游戏」；Escape 加入 L3531 白名单；命中区 ≥44px |
| D-15 | 04-03:117；04-03:118；04-03:119 | blur/visibilitychange 自动暂停；清空输入；累加器清零、时间基准重置、不补跑 |
| D-16 | 04-03:120 | 自动暂停恢复需用户确认；focus/visible 不自动 resume |
| D-17 | 04-01:132；04-03:62；04-03:121 | `__gameState.pauseReason` 与 `__phase4Test` 同源 |
| D-18 | 04-04:57；04-04:59 | 三态 reducedMotionMode，默认 system，合并式 |
| D-19 | 04-04:86；04-04:87；04-04:88；04-04:89；04-04:90 | 震屏、粒子硬拦截、闪红、HUD 数字弹跳、镜头 look-ahead |
| D-20 | 04-03:91；04-04:115；04-04:116 | 统一设置面板，棋盘/按钮式 Canvas，≥44×44 |
| D-21 | 04-01:99；04-04:117；04-04:118 | 三项纪录 schema、Math.max 更新、重置与空态 |
| D-22 | 04-01:101；04-04:116；04-04:118 | 标题/结算显示三项历史最佳，刷新保留，无网络/账号/分享 |
| D-23 | 04-01:102；04-01:105 | 仅本地读写，file:// 语义，不向上传输 |
| D-24 | 04-01:131；04-01:168 | `__phase4Test` #test 门控、字段契约、forcePause/resumeForTest |
| D-25 | 04-01:159；04-02:144；04-03:144；04-04:142 | 创建并运行 phase4-browser-check.cjs，不手写 HTML |
| D-26 | 04-01:133；04-02:145 | 零网络请求、CSP 不变 |
| D-27 | 04-01:100 | localStorage 可用性实测，失败内存降级+可见提示 |
| D-28 | 04-02:92 | 不假设自动播放必被允许，记录浏览器实测拒绝原因 |
| D-29 | 04-02:93；04-04:58 | matchMedia 读取偏好并监听，不支持时回退不抛错 |
| D-30 | 04-01:68；04-04:91 | WCAG 2.1 AA 对比度阈值；不宣称屏幕阅读器已通过 |

## 5. 修订文件清单（相对 `.planning/phases/04-audio-ui-pause-records/`）

| 文件 | 变更 | 修订后行数 |
|---|---|---|
| `04-01-PLAN.md` | 全文重写（4 tasks，新增 Task 4 驱动与重建循环；补 verification/success_criteria/threat_model/output/artifacts） | 258 |
| `04-02-PLAN.md` | 全文重写（4 tasks，wave 2 depends_on 01；补四段与 artifacts） | 226 |
| `04-03-PLAN.md` | 全文重写（4 tasks，冻结 tick/L1426/L3699-3710、Escape、单一「继续游戏」、#16202a） | 224 |
| `04-04-PLAN.md` | 全文重写（4 tasks，三态、HUD 弹跳、镜头 look-ahead、统一面板与重置纪录） | 223 |
| `04-UI-SPEC.md` | L46 Label 14/16→16/18；新增 L52 对齐说明 | 119 |
| `04-RESEARCH.md` | L80 schema 统一；新增 L93 行号校正 | 99 |
| `04-CONTEXT.md` | L113 `__phase2Test`→`__phase1Test`（L3527）/`__gameState`（L2137） | 原有行数不变 |
| `04-revise-plan-structure.json` | 新增：4 份 PLAN 的 verify plan-structure 原始输出与汇总 | 新文件 |
| `04-decision-explicit-scan.json` | 新增：D-01..D-30 显式覆盖扫描（30/30） | 新文件 |
| `04-PLAN-REVISION.md` | 新增：本文件 | 新文件 |
| `04-PLAN-INDEPENDENT-CHECK.md` | **未改**（审查报告作为历史证据保留） | — |

## 6. 仍未解决的项

- **无新增 blocker**。原 B-01 与 W-01..W-09 均已在规划层闭合。
- 规划期固有的待执行项（≠ blocker，均为执行阶段任务，PLAN 已写明流程与失败分支）：
  1. `game.js` 尚未实现 `HudModel`/`AudioEngine`/`SettingsStore`/`RecordsStore`/`PauseController`/`MotionGate`（本修订者职责仅为计划修订，不得改源码）。
  2. `dist/index.html` 仍为旧构建，不含 `__phase4Test`/`AudioEngine`/`reducedMotion`；重建由 04-01 Task 4 起执行。
  3. `phase4-browser-check.cjs` 尚不存在，由 04-01 Task 4 创建后各 PLAN 的浏览器断言才可运行。
  4. Phase 3 的 victory/defeat 与升级/波次尚未交付，依赖它们的断言在 PLAN 中已标 `precondition-blocked`。
