---
phase: 04-audio-ui-pause-records
reviewer: independent-plan-checker (read-only)
reviewed_at: 2027-01-01
worktree: D:/Personal/game/.worktrees/phase4-audio-ui
branch: feat/phase4-audio-ui
commit: 08256c5c5dbac9e764569cb253ca8048c19a0ce6
status: blocked
plans_reviewed: 4
blockers: 1
blocker_ids: [B-01]
warnings: 9
warning_ids: [W-01, W-02, W-03, W-04, W-05, W-06, W-07, W-08, W-09]
requirements_total: 10
requirements_covered: 10
decisions_total: 30
decisions_covered: 30
decisions_explicit_in_action: 12
decisions_not_explicit_in_action: 18
---

# Phase 4 独立计划审查（04-PLAN-INDEPENDENT-CHECK）

**结论：`blocked`，不能直接进入执行。** 10/10 需求在 4 份 PLAN 的 frontmatter 中各覆盖 1 次，30/30 决策在规划文本中被引用（按 `<action>` 显式点名口径为 12/30）；存在 1 个 BLOCKER（verify 只做语法检查、引用不存在的 `window.__phase2Test`、D-25 要求的浏览器驱动无任何任务创建或运行，因而把“未跑”等同于“通过”）以及 9 个 WARNING。

## 审查方法（只读）

- 读取：`04-01..04-04-PLAN.md`、`04-CONTEXT.md`、`04-UI-SPEC.md`、`04-RESEARCH.md`、`04-PATTERNS.md`、`04-SKELETON.md`、`feicheng-shichao/game.js`（3726 行）、`dist/index.html`（仅检查时间戳/占位符）、`ROADMAP.md`/`REQUIREMENTS.md`。
- 未运行游戏或浏览器；只运行确定性只读工具：`verify plan-structure`、`verify references`、`verify artifacts`、`verify key-links`、`check verify-command-paths`、`check verify-failure-directions`、`verify schema-drift`、`verify codebase-drift`、`verify context-drift`。
- `04-checker/checker-receipt.json` 为自审产物（`no external LLM invocation`），**不作为**本报告依据；本报告不借用其 PASS。
- 未改动 `game.js`、`dist/`、`export/`、`ROADMAP.md`、`REQUIREMENTS.md`、`STATE.md`。交付物仅为本文件与 `04-plan-check-independent.json`。

## 逐项结论表

| # | 审查项 | 结论 | 证据（文件:行号） |
|---|---|---|---|
| 1 | PLAN 结构：frontmatter（wave/depends_on/files_modified/autonomous/requirements）、objective、tasks 含 read_first/action/acceptance_criteria/verify、automated verify 后紧跟 fails_when | **FAIL** | 4 份 PLAN 均有 frontmatter、objective、3 个 task、read_first/action/verify/fails_when/acceptance_criteria：04-01 L5-L10、L16-L32、L43-L68；04-02 L5-L10、L47-L70；04-03 L5-L10、L47-L71；04-04 L5-L10、L47-L69。verify→fails_when 相邻：04-01 L59→L60、04-02 L62→L63、04-03 L111→L112、04-04 L108→L109。但 `<automated>` 标签之外仅做 `--check` 语法检查，无行为断言；且 `04-01 L102` 引用不存在的 `window.__phase2Test`（实际 `game.js` 无 `__phase2Test`，见 W-02）。 |
| 1b | 每份 PLAN 是否含 `verification`、`success_criteria`、`must_haves`、`threat_model`、`## Artifacts this phase produces` | **FAIL（9/12 缺失）** | 4 份均无 `<verification>`、`<success_criteria>`、`<threat_model>`、`## Artifacts this phase produces`；`must_haves` 存在：04-01 L16、04-02 L16、04-03 L16、04-04 L16。4 份末尾均只有 `## Coverage`：04-01 L123、04-02 L123、04-03 L125、04-04 L121。独立 `verify plan-structure` 返回 valid（其 schema 不要求这些字段，不能抵消人工检查）。 |
| 2 | REQ 覆盖（VIEW-01/02、AUDIO-01/02/03、PAUSE-01/02、ACCESS-01/02、RECORD-01 共 10 条，各恰好一次） | **PASS** | frontmatter `requirements`：04-01 L10 `[VIEW-01, VIEW-02, RECORD-01]`；04-02 L10 `[AUDIO-01, AUDIO-02, AUDIO-03]`；04-03 L10 `[PAUSE-01, PAUSE-02]`；04-04 L10 `[ACCESS-01, ACCESS-02]`。合计 10 个唯一 REQ、无重复/遗漏；全文另外的 `AUDIO-02` 04-02 L77、`PAUSE-01` 04-03 L52 为 read_first 引用，不是第二次需求声明。 |
| 3 | `04-CONTEXT.md` 每条 D-xx 是否被某 PLAN 的 `<action>` 显式点名（非区间引用） | **FAIL（按 `<action>` 区块口径 12/30）** | 仅在 `<action>` 内显式点名：D-02/D-03/D-30 → 04-01 L54；D-04 → 04-01 L55；D-21/D-22/D-23/D-26/D-27 → 04-01 L82-L83；D-08 → 04-02 L80；D-12 → 04-02 L59；D-17 → 04-03 L59；共 12 条。`Covers D-06..D-12` 等区间引用不算显式点名（04-01 L38、04-02 L42、04-03 L42、04-04 L42）。**uncovered-in-action** = D-01、D-05、D-06、D-07、D-09、D-10、D-11、D-13、D-14、D-15、D-16、D-18、D-19、D-20、D-24、D-25、D-28、D-29（共 18 条，见 W-03）。若把 read_first 的 §D-xx 引用也算作“点名”，则 30/30 被引用，但仍不是 action 显式点名；本报告用严格口径 12/30。 |
| 4 | 可执行性：verify 路径真实存在或 not_applicable；是否引用不存在的 node/脚本；是否把未跑写成已通过 | **FAIL** | verify 命令全部用 `$env:ELECTRON_RUN_AS_NODE='1'; & "D:\...\DeepSeek Harness\DeepSeek Harness.exe" --check "feicheng-shichao/game.js" ...`（04-01 L59/L86/L109 等 12 处），该 exe 存在（v24.22.3），`--check` 对当前 `game.js` 退出 0，路径真实。但：(a) 只验语法，不验 HUD/音频/暂停/纪录/无障碍行为；(b) D-25 要求的 `.planning/phases/.../phase4-browser-check.cjs` 在仓库中不存在（全 worktree 仅 `.planning/phases/01-random-city-core/phase1-browser-check.cjs`，见 `verify` 证据），且无任何 task 创建或运行它；(c) 04-01 L102 引用的 `window.__phase2Test` 不存在（`Select-String` 0 命中）；(d) 4 份 PLAN 未在 verify 中运行 D-25 浏览器驱动（见 B-01）。 |
| 5 | UI-SPEC 与 PLAN 的 HUD/字体/触控/暂停描述是否冲突 | **FAIL（部分）** | 一致处：04-01 L54 的五项 HUD、字号下限 16/18px、颜色 #e8edf2/#a9b4c0/#f2b33d/#e5484d 与 UI-SPEC L43-L63、L81 一致；04-03 L58「已暂停」+「继续游戏」与 UI-SPEC L69、L82、L98 一致；触控 44×44 与 UI-SPEC L82-L85 一致。冲突处：(i) UI-SPEC L46 Label 14px（触控 16px）与 L50 下限 16/18px 自相矛盾；现有 `game.js` L1977（14px monospace）、L1980（15px sans-serif）、L2010（14px sans-serif）仍低于 16px，而 PLAN 任务只写“重写/新增 HUD 绘制函数”未显式点名替换这三处；(ii) 现有暂停按钮文案 `game.js` L2073 为「重开」，L2077 为「P 继续 · R 重开」，与 UI-SPEC L98「单一恢复入口『继续游戏』」和 04-03 L58 的「继续游戏」不一致，PLAN 未要求删除/替换旧按钮文案；(iii) 现有暂停遮罩是 `#142329` 实体卡片 `game.js` L2049-L2056，UI-SPEC L57 写 `#16202a`「面板/暂停遮罩卡片」、L82 写「半透明暗色+已暂停+继续按钮」——色值/结构不同；(iv) 04-03 Task2 L82 写「右上角 TouchPauseButton」，现有 `game.js` L1569/L2062-L2073 已有 `pause` 按钮与 `resume/restart` 两个按钮，PLAN 未说明如何与现有 `resume/restart` 并存或移除；04-04 L103 的设置项要求「动态效果三态」，但 L83 的 SettingsPanel 写明「动态效果三态」，04-04 L103 只写「减少动态效果开关」——遗漏“跟随系统”三态；PLAN 未写「重置纪录」按钮及其二次确认（UI-SPEC L73、L83）——04-04 L103 与 04-01 L79-L82 均未覆盖这个控件。 |
| 6 | 风险诚实度：file:// localStorage、AudioContext 手势解锁、真机验证是否写成待验证而非已完成 | **PASS（规划文本）** | 04-CONTEXT L44、L75、L131 明确 `localStorage` 在 `file://` 下的可用性「必须在实施阶段用真实浏览器验证，失败则降级并记录」；04-CONTEXT L132（A-02）写明 AudioContext 需真实手势、不假设自动播放被允许；04-01 L30-L32 的 prohibitions 明确「MUST NOT 把 localStorage 在 file:// 下的可用性写成既定事实或把失败路径留空」；04-RESEARCH 多处标「未实测」。注意：04-01 L82/L94、04-02 L115 的 acceptance/done 写「刷新后仍保留/重载后恢复（可用时）」，有“（可用时）”限定，未把 file:// 持久化写成已实测；但执行阶段仍必须按 D-27 在真实 Chrome/Edge 实测并留记录，不能把当前“语法通过”当成浏览器验证（见 B-01）。 |
| 7 | 是否误入 Phase 3（八波/Boss/升级）或 Phase 5（完整通关长流程/最终导出）范围 | **WARNING（部分越界）** | Phase 3 范围：八波、Boss、升级（ROADMAP L17）。04-02 L56 写「升级 = triangle 上行琶音；波次 = 440/660Hz 两音；BGM ...」，04-01 L54/L81 写「波次、击杀、计时」「胜/败/重开结算」——属 Phase 4 的 AUDIO-01/RECORD-01 所需的“音效入口 + 纪录更新”，本身不实现八波/Boss/升级玩法；但 `04-01 L81` 的「胜/败结算」在本 worktree 的 `game.js` 中无 `victory/defeat/结算` 状态（`Select-String` 0 命中），是尚未存在的 Phase 3 状态，必须写明依赖与接入时点，不能假定已存在（见 W-09）。Phase 5 范围：完整通关长流程与最终导出（ROADMAP L19）。4 份 PLAN 的 `files_modified` 只有 `feicheng-shichao/game.js`（04-01 L7-L8 等 4 份同），未要求改 `export/` 或做最终交付，**不构成 Phase 5 越界**；但 D-25 的浏览器驱动要基于工坊构建产物运行，而当前 `dist/index.html` 仅含旧版 `__phase1Test`、无 `__phase4Test`/`AudioEngine`/`reducedMotion`，PLAN 未安排本阶段重新 build → 记入 W-06（可执行性缺口），不记作范围越界。 |

## BLOCKER 清单

### B-01 · 4 份 PLAN 的 automated verify 只执行 `--check` 语法检查，引用不存在的 `__phase2Test`，且 D-25 要求的浏览器驱动无任务创建/运行；verify 不能证明功能已实现，属于“把未跑的验收当成已通过”的路径
- **文件:行号**：`04-01-PLAN.md` L102、L105（引用 `window.__phase2Test`）；`04-01-PLAN.md` L59、L86、L109；`04-02-PLAN.md` L62、L86、L110；`04-03-PLAN.md` L62、L86、L111；`04-04-PLAN.md` L61、L85、L108（12 处 `<automated>` 全部为 `--check`）；`04-CONTEXT.md` D-25 L70；`04-01-PLAN.md` L38、`04-03-PLAN.md` L42、`04-04-PLAN.md` L42（objective 声称复用 D-25 浏览器驱动但无任务）。
- **复现**：
  1. `Select-String -Path .worktrees/phase4-audio-ui/feicheng-shichao/game.js -Pattern '__phase2Test' -SimpleMatch` → 0 命中（实际测试桥为 L3527 的 `window.__phase1Test`）。
  2. `Get-ChildItem .worktrees/phase4-audio-ui/.planning -Recurse -Filter '*browser-check*'` → 仅 `phase1-browser-check.cjs`，无 `phase4-browser-check.cjs`。
  3. 读 `04-01 L59` 等 12 条 `<automated>`：唯一命令是 `... DeepSeek Harness.exe --check "feicheng-shichao/game.js"`，无 `__phase4Test`/HUD/音频/暂停/纪录/无障碍断言；在未实现任何 Phase 4 功能前该命令也退出 0（当前 `game.js` 自测退出 0）。因此它无法区分“已完成”与“未开始”，且未运行 D-25 要求的浏览器驱动。
- **建议最小修改**：在 04-01..04-04 的每个 task verify 中，保留语法检查后增加一条可执行的 D-25 驱动命令（创建 `.planning/phases/04-audio-ui-pause-records/phase4-browser-check.cjs`，在任务中明确经工坊 build 后加载 `dist/index.html` 并 `location.hash='#test'`，对 `__phase4Test` 断言 `audioState/unlocked/muted/musicVolume/sfxVolume/reducedMotion/pauseReason/records/storageAvailable`、暂停冻结 tick、恢复后不补跑、纪录刷新保留/降级提示）；将 `04-01 L102` 的 `window.__phase2Test 末尾段` 改为实际存在的 `window.__phase1Test`（`game.js` L3527）或删除该 read_first；并在每份 PLAN 的 verification 中写明“未运行浏览器驱动时不得宣称通过”。

## WARNING 清单

### W-01 · 4 份 PLAN 缺少 `<verification>`、`<success_criteria>`、`<threat_model>`、`## Artifacts this phase produces`
- **文件:行号**：`04-01-PLAN.md` L123；`04-02-PLAN.md` L123；`04-03-PLAN.md` L125；`04-04-PLAN.md` L121（均直接以 `## Coverage` 结束）；每份 L1-L33 的 frontmatter 仅到 `prohibitions`。
- **复现**：`Select-String -Path "04-*-PLAN.md" -Pattern '^## Artifacts|verification|success_criteria|threat_model'` → 无匹配（仅 objective 文本中出现“verification follows D-25”字样，但不是结构段）。
- **建议最小修改**：每份 PLAN 末尾补 `## Artifacts this phase produces`（列出 `feicheng-shichao/game.js` 和 `.planning/phases/04-audio-ui-pause-records/phase4-browser-check.cjs` 等）、`<verification>`（含 `--check` + D-25 驱动 + 手动/风险降级）、`<success_criteria>`（逐条映射 REQ 验收）、`<threat_model>`（D-27 file:// 存储、D-28 手势解锁、D-29 matchMedia、声源并发上限/泄漏、旧 UI 回归）。

### W-02 · `04-01` Task 3 read_first 引用了不存在的 `window.__phase2Test`
- **文件:行号**：`04-01-PLAN.md` L102。
- **复现**：`Select-String -Path feicheng-shichao/game.js -Pattern '__phase2Test' -SimpleMatch` → 0 命中；实际只有 `window.__phase1Test` 位于 `game.js` L3527，`window.__gameState` 位于 L2137。
- **建议最小修改**：改为 `feicheng-shichao/game.js （window.__phase1Test 末尾段，L3527；window.__gameState L2137）`，或按 `04-PATTERNS.md L43` 的说明改为不引用不存在符号。

### W-03 · CONTEXT 决策显式点名覆盖不足（严格 `<action>` 口径 12/30）
- **文件:行号**：`04-CONTEXT.md` L31-L78（D-01..D-30）；各 PLAN objective 仅区间引用：`04-01 L38`（D-01..D-05、D-21..D-27、D-30）、`04-02 L42`（D-06..D-12、D-26..D-29）、`04-03 L42`（D-13..D-17）、`04-04 L42`（D-03、D-18..D-20、D-29、D-30）。
- **复现**：按 `<action>...</action>` 区块逐行匹配 `D-\d\d`：covered = D-02、D-03、D-04、D-08、D-12、D-17、D-21、D-22、D-23、D-26、D-27、D-30（12 条）；未在 action 内点名：D-01、D-05、D-06、D-07、D-09、D-10、D-11、D-13、D-14、D-15、D-16、D-18、D-19、D-20、D-24、D-25、D-28、D-29（18 条）。
- **建议最小修改**：在对应 task action 中逐条显式写决策编号及可执行语义，例如：D-01 写入 04-01 Task1 action；D-05 写入 04-01 Task1；D-06/D-07/D-09/D-10/D-11 写入 04-02 Task1/Task2；D-13/D-14/D-15/D-16/D-24 写入 04-03 Task1/Task2/Task3；D-18/D-19/D-20/D-29 写入 04-04 Task1/Task2/Task3；D-25 写入每份 verification 及 04-01/04-03/04-04 objective。避免只写区间 `Covers D-xx..D-yy`。

### W-04 · 行动语义与 CONTEXT 决策（及现有代码）存在具体缺口
- **文件:行号**：
  - D-13（暂停期间不推进 tick）：`04-03 L57` 只写“暂停时 step() 不推进 tick”；现有 `game.js L1426` 无条件 `this.tick = nextTick`，且 `L3707-3708` 在 paused 分支仍调用 `simulation.step(pending)`，PLAN 未点名修改 `L1426/L3707-3708`。
  - D-17（暂停状态与 pauseReason 写 `window.__gameState` 与 `__phase4Test`）：`04-03 L59` 只写投影进 `__phase4Test`，未提 `__gameState`（现有 `game.js L2100-L2127` 返回对象无 `pauseReason`）。
  - D-14（键盘 P 或 Esc）：`04-03 L81` 要求 Escape，但现有 `game.js L3531` 的 `controlled` 数组无 `Escape`，需明确新增 keydown 分支并保留 `preventDefault` 策略。
  - D-14（`04-03 L82` TouchPauseButton 右上角）与现有 `touchUI.layout()` 的 `pause` 坐标（`game.js L1563-1564`）和 `hitTest`（L1569）需核对；现有 paused 遮罩的 `resume/restart` 两个按钮（L2072-L2073）与 D-20/UI-SPEC「单一继续游戏」冲突。
  - D-18（动态效果三态：关闭/开启/跟随系统）与 `04-04 L57` 仅写布尔 `reducedMotion`、`最终值 = systemReduce || manualReduce`：系统为 reduce 时手动无法关闭，且缺第三态；`04-04 L18` 与 L57 语义不一致。
  - D-19（抑制范围含 HUD 数字弹跳、镜头 look-ahead 平滑、受伤闪红）：`04-04 L79-L82` 只写震屏归零、粒子拦截、受伤闪白；未点名 HUD 数字弹跳和 `Camera.update` 的 look-ahead（`game.js L1624-L1625` 有 `LOOKAHEAD`）。
  - D-20（统一控制台「设置面板」含暂停/设置/纪录）：`04-01 L82` 仅写 RecordsPanel 标题/结算，`04-04 L103` 设置面板未涵盖暂停/纪录统一入口或「重置纪录」按钮及二次确认；`04-01 L82` 的 `storageAvailable=false` 文案只提纪录，未提设置面板同步显示（D-11 要求设置面板标注「本机未持久化」）。
  - D-21（每局结束胜/败/重开结算更新纪录）：`04-01 L81` 写“胜/败/重开结算”，但现有 `game.js` 无 `victory/defeat/结算` 状态（`Select-String 'victory|defeat|结算'` 0 命中），Phase 2/3 切片只有 title/playing/paused/restart。
  - D-25（阶段验收浏览器驱动）/D-24（`__phase4Test` 只读桥）：见 B-01；04-01 L105 的 `__phase4Test` 只在 `#test` 下注册，而 README/现有 `window.__phase1Test` 注册条件是 `location.hash === '#test'`（`game.js L3527`），需说明 D-25 浏览器驱动如何把 hash 设为 `#test`；同时只读桥含 `forcePause/resumeForTest`，不是纯只读，需在文档中说明是测试专用写入口。
- **复现**：对 `04-03/04-04/04-01` 上述行执行 `Select-String -Pattern 'L1426|__gameState|Escape|三态|重置|结算'`；对照 `game.js L1426`、`L2100-L2127`、`L3531`、`L2072-L2077`、`L1624-L1625`；`Select-String -Path game.js -Pattern 'victory|defeat|结算'` 0 命中。
- **建议最小修改**：逐条写进对应 `<action>`：在 04-03 Task1 明确修改 `game.js L1426/L3707-3708` 的 paused 分支使 tick 冻结并保持 `step()` 对 pause/resume 命令的转换；在 04-03 Task1 L59 加 `window.__gameState` 字段 `pauseReason`；在 04-03 Task2 加入 `Escape` 的 keydown 处理并明确现有 `game.js L2072-L2077` 按钮文案替换；在 04-04 Task1 用三态枚举 `'system'|'on'|'off'` 及 `effective = mode==='on' || (mode==='system' && mq.matches)`；04-04 Task2 点名 HUD 弹跳与 `Camera.update` look-ahead；04-01 Task2 对“结算/胜负”注明“Phase 3 提供 victory/defeat 状态后再接入，当前 phase 切片仅重开/暂停更新”，或将结算更新挂到 restart 与已有 end-of-run 事件；04-04 Task3/04-01 Task2 加「重置纪录」及其二次确认文案与 `storageAvailable` 统一提示；在 `04-01 L105` 写明 `#test` 门控与浏览器驱动设置 hash 的步骤。

### W-05 · UI-SPEC 与现有 HUD/暂停渲染、PLAN 文案存在冲突
- **文件:行号**：UI-SPEC `04-UI-SPEC.md` L46（Label 14px/触控16px）与 L50（任何 HUD 数值/可点击文字≥16/触控≥18px）自相矛盾；`04-01 L54` 声称字号下限 16/18；现有 `game.js L1977`（`14px monospace` seed/tick/fps）、`L1980`（`15px sans-serif` controls 提示）、`L2010`（`14px sans-serif` 标题面板说明）低于下限，PLAN 未点名修改这些现有文本；`game.js L2073`「重开」、L2077「P 继续 · R 重开」与 UI-SPEC L98「单一恢复入口『继续游戏』」及 04-03 L58「继续游戏」不一致；现有暂停遮罩 `game.js L2049-L2056` 为 `rgba(4,10,13,0.62)` 背景 + `#142329` 卡片，UI-SPEC L57 写 `#16202a`「面板/暂停遮罩卡片」、L82 写半透明暗色+已暂停+继续按钮；`04-03 L59` 只投影 `__phase4Test` 未提 `__gameState`（同 W-04）。
- **复现**：`Select-String -Path feicheng-shichao/game.js -Pattern "14px monospace|15px sans-serif|重开|继续|#142329"` → `L1977/L1980/L2010/L2049-L2056/L2073/L2077`；对照 `04-UI-SPEC.md L46/L50/L57/L69/L82/L98`；`04-01 L54`、`04-03 L58`。
- **建议最小修改**：在 04-01 Task1 action 明确“替换 L1974-L1981 现有的 14px/15px HUD 文案为 ≥16px（触控≥18px）并统一字体栈”；在 04-03 Task1 action 明确移除/改写现有 paused 面板的「重开」与桌面「P 继续 · R 重开」文案为 UI-SPEC 的「继续游戏」单一入口，并按 UI-SPEC `#16202a`/半透明遮罩调整现有 `game.js L2049-L2056`；在 04-UI-SPEC L46 消除 Label 14px 与 L50 下限的矛盾（例如 Label 也标 ≥16px）。

### W-06 · 缺乏具体的验证降级/失败路径声明，且把功能验证写成可以做但未定义如何跑
- **文件:行号**：全部 PLAN `<verify>`（04-01 L58-L61/L85-L88/L108-L111；04-02 L61-L64/L85-L88/L109-L112；04-03 L61-L64/L85-L88/L110-L113；04-04 L60-L63/L84-L87/L107-L110）；`04-01 L105` 的 `#test` 门控；`04-RESEARCH.md` L86（提议 `phase4-browser-check.cjs` 从 dist 加载）。
- **复现**：上述 verify 只有 `--check`；`phase4-browser-check.cjs` 不存在；`dist/index.html` 当前只含旧 `__phase1Test`/`FixedStepSimulation`，无 `__phase4Test`/`AudioEngine`/`reducedMotion`。浏览器驱动无法跑，且 PLAN 未写“构建后如何重新生成 dist”“浏览器驱动如何设置 `#test`/加载 `dist/index.html`/记录 Chrome/Edge file:// 结果”。
- **建议最小修改**：在每份 PLAN 的 verification 写清构建（工坊 build）→ 驱动命令 → 断言映射 → 失败/环境降级记录；在 04-01/04-03/04-04 的 action 中明确 `dist/index.html` 重新构建由谁在何时执行，并且不手写 HTML。

### W-07 · RECORD 结构字段名在 RESEARCH 与 04-01 不一致，且 04-01 的纪录面板/空态/重置未完整覆盖 UI-SPEC
- **文件:行号**：`04-RESEARCH.md` L80 写 `{kills,wave,sec,updatedAt}`；`04-01-PLAN.md` L79 写 `{bestKills,bestWave,bestSurvivalSec,updatedAt}`；UI-SPEC L70-L73 空态「暂无本地纪录」、重置确认「重置本地纪录：确定清除全部本地最佳纪录？此操作不可撤销。」、L83 SettingsPanel 含「重置纪录」；04-01 L79-L82 与 04-04 L103 均未分配该重置按钮与确认文案的实现任务；UI-SPEC L97 `0 项走空态，不显示 0 作为假纪录` 未在 04-01 L82 写明。
- **复现**：`Select-String -Path 04-RESEARCH.md,04-01-PLAN.md -Pattern 'kills|bestKills|sec|bestSurvivalSec'`；`Select-String -Path 04-*-PLAN.md -Pattern '重置|暂无本地纪录|不可撤销'` → 无匹配。
- **建议最小修改**：以 `04-PATTERNS.md L26`/PLAN L79 的 `{bestKills,bestWave,bestSurvivalSec,updatedAt}` 为准，修正 04-RESEARCH L80；在 04-01 Task2 action 增补 RecordsPanel 空态「暂无本地纪录」以及显示 0 不当假纪录；在 04-04 Task3 或 04-01 Task2 增补「重置纪录」按钮 ≥44×44、二次确认文案与清除逻辑。

### W-08 · 04-04 动态效果三态、D-19 范围、D-20 面板的统一入口未完整落地
- **文件:行号**：`04-04-PLAN.md` L18、L56-L58、L79-L82、L103-L105；`04-CONTEXT.md` L57-L59（D-18/D-19/D-20）；`04-UI-SPEC.md` L83（三态）。
- **复现**：04-04 L57 只有布尔 `reducedMotion` + `manualReduce`/`systemReduce || manualReduce`；04-04 L103 只列“减少动态效果开关”，没有 `'system'|'on'|'off'` 三态；L79-L82 只点名震屏/粒子/受伤闪白与描边，未点名 HUD 数字弹跳及 `Camera.update` look-ahead 平滑（`game.js L1624-L1625`）；L105 设置面板仅能从 title/paused 打开，未提与纪录面板/暂停面板统一为控制台「设置面板」及暂停态切换。
- **建议最小修改**：按 W-04 的对应项逐条补入 04-04 action：三态控件 + 持久化 + `effective` 公式；HUD/波次数字弹跳禁用；`Camera.update` 关闭 look-ahead 平滑；设置面板/纪录面板/暂停面板统一入口与所有可点项 ≥44×44；并补 04-04 Task3 的 `storageAvailable` 提示覆盖设置与纪录。

### W-09 · 范围/依赖需显式声明：Phase 3 的胜利/失败与波次状态在本 worktree 不存在，Phase 4 不应自行实现八波/Boss/升级或最终导出，但不能把依赖写成已存在
- **文件:行号**：`04-01-PLAN.md` L54（波次、击杀、计时）、L81（胜/败/重开结算）；`04-02-PLAN.md` L56（升级/波次/BGM）；`ROADMAP.md` L17-L19（Phase 3/4/5 边界）；`export/` 目录（仅 `phase1-city-core.html`、`phase1-skeleton.html`、`废城尸潮.html`）；`04-03 L42`/`04-04 L42` 仅提 D-25 浏览器驱动。
- **复现**：`Select-String -Path feicheng-shichao/game.js -Pattern 'victory|defeat|结算|升级|waveTotal|kills'` 无对应实现/状态；`ROADMAP.md L17-L19` 显示 Phase 3 是八波/Boss/升级、Phase 5 是完整通关/单文件导出。
- **建议最小修改**：在各 PLAN 的 scope 说明中写清：Phase 4 只增加 AudioEngine 对升级/波次/Boss 音效的合成入口与 HUD 字段读取，不实现八波/Boss/升级逻辑；`04-01 L81` 的“胜/败结算”标注依赖 Phase 3 提供的 victory/defeat 状态（若 Phase 2/3 worktree 尚未提供，则以现有 `restart`/`paused` 结束后触发或明确 backport 为 Phase 4 前置）；Phase 4 不产出 `export/` 最终包与完整通关长流程（Phase 5 范围）。

## 需求覆盖明细（PASS，10/10）

| REQ | 覆盖 PLAN | frontmatter 行 | 对应主要 task/action |
|---|---|---|---|
| VIEW-01 | 04-01 | L10 | Task1 L53-L56（HudModel 五项布局） |
| VIEW-02 | 04-01 | L10 | Task1 L54-L55（字号/对比度/安全区） |
| RECORD-01 | 04-01 | L10 | Task2 L79-L82（RecordsStore/面板/降级提示） |
| AUDIO-01 | 04-02 | L10 | Task1 L56-L59（六类音效+BGM 合成） |
| AUDIO-02 | 04-02 | L10 | Task2 L80-L83（手势解锁/M 静音） |
| AUDIO-03 | 04-02 | L10 | Task3 L105-L107（双音量滑杆/持久化） |
| PAUSE-01 | 04-03 | L10 | Task1 L56-L59（phase 暂停冻结） |
| PAUSE-02 | 04-03 | L10 | Task2 L81-L83、Task3 L104-L108（入口/失焦清输入不补跑） |
| ACCESS-01 | 04-04 | L10 | Task1 L56-L58、Task2 L79-L82（reduced-motion/效果门控） |
| ACCESS-02 | 04-04 | L10 | Task3 L103-L105（设置面板静音/音量控制） |

## 决策覆盖明细（严格 `<action>` 显式点名口径）

- **covered（12）**：D-02（04-01 L54）、D-03（04-01 L54）、D-04（04-01 L55）、D-21（04-01 L82）、D-22（04-01 L82）、D-23（04-01 L83）、D-26（04-01 L83）、D-27（04-01 L82）、D-30（04-01 L54）、D-08（04-02 L80）、D-12（04-02 L59）、D-17（04-03 L59）。
- **uncovered in `<action>`（18）**：D-01、D-05、D-06、D-07、D-09、D-10、D-11、D-13、D-14、D-15、D-16、D-18、D-19、D-20、D-24、D-25、D-28、D-29。
- **说明**：若把 read_first 的 `§D-xx` 引用（如 04-01 L47/L74/L101、04-02 L51/L76/L101、04-03 L51/L77/L100、04-04 L51/L75/L99）算作“规划文档引用”，则 30/30 被引用（04-CONTEXT/04-checker 的 30/30 即此口径）；但任务要求“被某 PLAN 的 action 显式点名（不是区间引用）”，按此严格口径仅 12/30。

## 附：已运行的 GSD 检查命令与结果（只读）

```text
$env:ELECTRON_RUN_AS_NODE='1'; & "D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe" "C:\Users\Administrator\.codex\gsd-core\bin\gsd-tools.cjs" verify plan-structure .planning/phases/04-audio-ui-pause-records/04-04-PLAN.md --raw
# → valid: true, errors: [], warnings: [] (4 份均同)

... gsd-tools.cjs verify artifacts .planning/phases/04-audio-ui-pause-records/04-01-PLAN.md --raw
# → all_passed: false, path: feicheng-shichao/game.js exists: true, issues: ["Missing pattern: fcsc.records.v1"]

... gsd-tools.cjs verify key-links .planning/phases/04-audio-ui-pause-records/04-01-PLAN.md --raw
# → all_verified: false, "Source file not found (from: must be a relative file path; describe components/endpoints in via:)"

... gsd-tools.cjs check verify-command-paths 4 --cwd <worktree> --json-errors
# → status: not_applicable, counts: blocker 0 / warning 0 / total 12

... gsd-tools.cjs check verify-failure-directions 4 --cwd <worktree> --json-errors
# → status: ok, counts: blocker 0 / warning 0 / total 12
```

`feicheng-shichao/game.js` 当前 `--check` 通过（ELECTRON_RUN_AS_NODE 下 v24.22.3，退出码 0）；该结果只说明语法有效，**不等同于** Phase 4 的 HUD/音频/暂停/纪录/无障碍功能已实现或已通过浏览器验收。
