# Phase 5 — 计划修订记录（05-PLAN-REVISION）

**修订对象**：`.planning/phases/05-delivery/`
**触发**：`05-PLAN-INDEPENDENT-CHECK.md`（status=failed，6 BLOCKER + 4 WARNING）
**修订范围**：只改规划文件。未改动 `feicheng-shichao/game.js`、`dist/`、`export/`、`assets/`、`.planning/ROADMAP.md` 完成勾选、`.planning/REQUIREMENTS.md` 状态。未运行任何 build / playtest / export / 实现代码。
**工作区**：`D:\Personal\game\.worktrees\phase5-delivery`，分支 `feat/phase5-delivery`，修订前 HEAD `2bbf0cc`。
**真实基线（只读，另一 worktree）**：`D:\Personal\game\.worktrees\phase2-combat\feicheng-shichao\game.js`（4783 行 / 289745 B / SHA-256 `4d9901c493ef64347af1b5ce86fef6367bf2ac264af5cc308e7fe27b6a839182`），仅用于核对，未写入任何硬编码验收指纹。

## 修订后复核结果（真实执行）

| 检查 | 命令 | 结果 | 原始输出 |
|---|---|---|---|
| PLAN 结构 | `gsd-tools.cjs verify plan-structure <每份 PLAN>` | 05-01 valid=true / errors 0 / warnings 0；05-02 valid=true / errors 0 / warnings 0 / task_count=5；05-03 valid=true / errors 0 / warnings 0；合计 13 tasks，全部 `type=auto`、`hasFiles/hasAction/hasVerify/hasDone` 均为 true | `05-revise-plan-structure.json` |
| 上下文漂移 | `gsd-tools.cjs verify context-drift 05-delivery` | `stale_artifacts: []`、`skipped: false`、exit 0 | `05-revise-context-drift.json` |
| 必填段自检 | 自写扫描（本节 §必填段） | 3/3 份 PLAN 全项齐备；`<automated>` 后紧跟 `<fails_when>` 18/18 对 | `05-plan-required-sections.json` |
| 决策显式点名 | 正则 `\bD-NN\b` 扫三份 PLAN 的 `<action>` 块 | **20/20**（D-01…D-20 全部在 action 正文内点名） | `05-decision-explicit-scan.json` |

## BLOCKER 逐条

### B-1 · `05-02-PLAN.md` 任务标签反引号/引号嵌套导致解析失败

- **问题**：原 `05-02-PLAN.md:78` 为 `<task type=`"auto`">`（反引号与双引号嵌套），解析器把 `type` 读成空串，且随附 `evidence/plan-structure-05-02.json` 的 `tasks` 只剩 4 条（Task 1 被吞）。
- **根因**：任务标签写成 markdown 强调反引号包住属性值，破坏了 XML 属性语法；解析器按 `<task ...>` 失败后静默丢该任务。
- **改法**：全部改回 `<task type="auto">`，不保留任何反引号包裹的属性值。
- **新行号**：`05-02-PLAN.md:71, 102, 134, 164, 193`（5 个 `<task type="auto">`，`non_auto_tasks=0`）。
- **复核方式**：`verify plan-structure 05-02-PLAN.md` → `task_count=5`，`tasks[1].type="auto"`，`warnings: []`。见 `05-revise-plan-structure.json`。

### B-2 · 插件库路径 `plugins/game-studio/lib/index.js` 不存在

- **问题**：`05-01:41`、`05-02:53`、`05-03:44`（原行号）把工坊实现路径写成 `.../@zseven-w/dsh-game-studio/plugins/game-studio/lib/index.js`；该文件在磁盘上不存在。
- **根因**：把 MCP 入口目录 `plugins/game-studio/scripts/mcp-server.mjs` 的同级目录误当成库目录；实际库在包根的 `lib/`。
- **改法**：统一为真实路径 `C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/lib/index.js`（实测 365050 B，clean 公式约 5525 行、导出上限检查 425–441 行）。MCP 入口保留 `.../plugins/game-studio/scripts/mcp-server.mjs`（该文件真实存在）。同时在 `05-02-PLAN.md:64`、`05-01-PLAN.md:149` 显式写明「**不是** `.../plugins/game-studio/lib/index.js`，该路径不存在」，防止再引入。
- **新行号**：`05-01-PLAN.md:62, 149`；`05-02-PLAN.md:64`；`05-CONTEXT.md:66`；`05-RESEARCH.md:8`；`05-PATTERNS.md:18`。
- **复核方式**：`Select-String -Pattern 'plugins[\\/]game-studio[\\/]lib[\\/]index\.js'` 在五份文件中的命中全部位于「不是…不存在」的否定语境；`grep 'dsh-game-studio/lib/index.js'` 在 PLAN 与三份参考文件中均有命中。

### B-3 · 缺少 D-20 前置门任务，且 05-01/02 的门不是硬停止

- **问题**：`05-03:41`（原行号）无 D-20 前置门任务；三份 PLAN 都没有一个可执行的硬门，无法阻止在上游未完成时继续验收。
- **根因**：D-20 只作为背景写在 read_first/事实陈述里，没有落成「判定文件 + 断言命令 + blocked 文案」的三件套；也没有指定谁在何时写入该文件。
- **改法**：三份 PLAN 各增 Task 0，统一复用 `evidence/upstream-gate.json` 为硬门。
  - **写入责任与时机**：仅 **05-01 Task 0** 写入（执行第一步、`node --check` 之前）；判定字段 `schema / decided_at / decided_by / gate / phases.03{status,summary,verification,requirements,notes} / phases.04{...} / phase2_slice{build_id,groups} / blocked_reason` 的完整 JSON 形状写在 `05-01-PLAN.md:83–101`。
  - **只读复核**：05-02 Task 0 与 05-03 Task 0 **不得改写**判定字段，只允许向 `rechecks[]` 追加 `{by, at, gate_seen, result}`（`05-02-PLAN.md:83`、`05-03-PLAN.md:81`）。
  - **判定规则**：`gate !== "open"`、`phases.03/04.status !== "complete"`、或 `summary`/`verification` 路径在磁盘上缺失 → 本阶段**全部任务 blocked**，不 build/playtest/export。
  - **固定报错文案**（逐字一致，`05-01-PLAN.md:105`、`05-02-PLAN.md:86`、`05-03-PLAN.md:84`）：
    ```
    BLOCKED: Phase 5 upstream gate closed — evidence/upstream-gate.json missing, or phases.03/phases.04 not both "complete". No build, playtest or export may run; write status blocked in 05-VERIFICATION.md and report to the orchestrator. Do not record any pass verdict.
    ```
  - **可执行断言**：`phase5-delivery-check.cjs --gate <upstream-gate.json>`，退出码 0=放行 / 2=BLOCK（并打印上面的文案）/ 3=脚本不可用。
- **新行号**：门任务起点 `05-01-PLAN.md:70`、`05-02-PLAN.md:71`、`05-03-PLAN.md:69`；门 `<automated>`/`<fails_when>` 分别在 `05-01:114/115`、`05-02:92/93`、`05-03:90/91`。
- **复核方式**：`verify plan-structure` 三份均 valid；`phase5-delivery-check.cjs --gate` 已用三种 fixture 实测（缺失→exit 2 打印 BLOCKED、closed→exit 2、open→exit 0）。

### B-4 · 三份 PLAN 均缺 `fails_when` / `success_criteria` / `threat_model` / `## Artifacts this phase produces`

- **问题**：四类必填段在三份 PLAN 中命中均为 0。
- **根因**：PLAN 只写了 `<verify>`（含命令），没有声明「什么情况算失败」；也没有威胁模型与产物清单，导致审查无法判定边界。
- **改法**：逐份补齐。
  - `<fails_when>` 紧跟在每条 `<automated>` 之后（`</automated>` 与 `<fails_when>` 之间无其他标签），共 18 条：05-01 六条（L115,154,156,188,190,220），05-02 八条（L93,122,124,154,182,184,215,217），05-03 四条（L91,129,158,187）。任务级之外另有 `<objective>`/`<verification>`/`<success_criteria>`。
  - `<threat_model>`：ASVS Level 1 + `security_block_on: high` + Trust Boundaries 表 + STRIDE 表（`05-01:232`、`05-02:229`、`05-03:198`）。高危项均为 mitigate：上游门伪造、导出手改/超限绕过、假离线、导出与 build 不同源、越界改源码、包安装。
  - `<success_criteria>`：`05-01:258`、`05-02:255`、`05-03:224`（每条可判定，含「未修改游戏实现」「未改 REQUIREMENTS/STATE」）。
  - `## Artifacts this phase produces`：`05-01:270`、`05-02:267`、`05-03:237`，均列 Files / Scripts / Fields 或 Exports。
- **复核方式**：`05-plan-required-sections.json`（`task_type_auto`、`fails_when`、`adjacent_automated_then_fails_when`、`threat_model`、`success_criteria`、`artifacts` 逐份计数）；`verify plan-structure` warnings 0。

### B-5 · 24 MiB 上限与 `file://` 零外链未落成可执行命令，离线未强制 `setOffline(true)`

- **问题**：`05-03:65,88,90,94`（原行号）只写"必须 < 24 MiB""外部请求 0"，无可运行断言；D-14 也只说"拦截/禁用网络"，没有强制离线。
- **根因**：把验收标准写成自然语言要求，没有交付执行器；`context.setOffline(true)` 这一步缺失，导致「断网」只是记录请求而非真断网。
- **改法**：交付 `.planning/phases/05-delivery/phase5-delivery-check.cjs`（14593 B，SHA-256 `8482a80a…c5611`）并写进 PLAN：
  - **体积/同源**：`--size evidence/export/export.json` 读导出文件实测字节数并断言 `< 25165824`；同时断言 `byte_size`/`sha256` 与实测一致、`source_sha256` 与 `build_record` 一致。
  - **离线**：`--offline <导出 HTML> --report evidence/export/offline-file-run.json` — Playwright Core（系统 Chrome，headless）以 `newContext({ offline: true })` 建上下文并**再调 `await context.setOffline(true)`**，`page.route('**/*')` 记录全部请求；断言 `externalRequests == 0`、HTML 内 `src=`/`href=` 无 `http(s)://` 外链、console errors 0、page errors 0，报告写 `offline_enforced: true`。
  - 每条命令都有对应 `<verify><automated>` 与紧随的 `<fails_when>`：`05-03-PLAN.md:90–91`（门）、`128–129`（--size）、`157–158`（--offline）、`186–187`（--trace）。
- **新行号**：`--size` 在 `05-03-PLAN.md:64, 125, 128, 213, 227`；`setOffline` 在 `05-03-PLAN.md:150, 206, 214, 228`；`25165824` 在 `05-03-PLAN.md:124, 129, 132, 153, 213, 227, 234`。
- **复核方式**：执行器已用 fixture 实测：`--size` ok→0 / byte_size 篡改→2；`--offline` 干净 HTML→0 且报告 `externalRequests=0, attr=0, console=0`；含 `<img src="https://example.com/x.png">` 的 HTML→2 且报告 `externalRequests=1, attr=1, console=1`。

### B-6 · `05-CONTEXT.md` D-01 提到的 `phase5-studio-call.cjs` 不存在

- **问题**：`05-CONTEXT.md:21` 让调用 `node phase5-studio-call.cjs`；该文件在仓库中不存在。
- **根因**：把 Phase 2 的包装器在新阶段改了名，但没落地该文件。
- **改法**：统一改引用 `.planning/phases/02-combat-slice/phase2-studio-call.cjs`（真实存在，JSON-RPC stdio 包装器，签名 `node phase2-studio-call.cjs <toolName> <argsJsonFile> <rawResultOut>`，参数 `path` + `workspaceDir` + `seconds` + `platform`），显式标注**已知坑**：`args.json` 不带 `workspaceDir` 时插件会去根目录找 `game.json`，因此**必须同时传 `workspaceDir`**。三份 PLAN 的 build/export 调用都写入了完整 args 示例。
- **新行号**：`05-CONTEXT.md:21`（并附已知坑与订正说明）、`05-CONTEXT.md:67, 76`；`05-01-PLAN.md:63, 146, 148`；`05-02-PLAN.md:63`；`05-03-PLAN.md:60, 121`；`05-PATTERNS.md:9`；`05-RESEARCH.md:10`。
- **复核方式**：`Select-String 'phase5-studio-call'` 在 PLAN/CONTEXT/RESEARCH/PATTERNS 中命中 0（仅 `05-PLAN-INDEPENDENT-CHECK.md` 的历史记录中保留原问题描述）；`workspaceDir` 在三份 PLAN 的 build/export action 中均有命中（05-01:141/143/148/160/180, 05-02:115/146, 05-03:116/118）。

## WARNING 逐条

### W-1 · D-17 只在 read_first 出现，未进任何 action

- **问题**：D-17 是可执行的九步顺序，但原 PLAN 只在 `read_first` 提到，action 里没有落实。
- **根因**：把「执行顺序」当成背景资料而非可断言的门。
- **改法**：D-17 进入 action 正文并给它可执行语义 —— 固定九步顺序「源码语法检查 → `game_studio_build` → smoke playtest → 长流程双端分段 → 重开 soak 与性能 → 真机 → `game_studio_export` → 导出断网 `file://` 通关 → 证据归档」；每步向 `evidence/full-run/order.json` 追加 `{step, started_at, finished_at, exit_code, artifact}`；任一步失败阻断其后全部；`--order` 断言各步产物 mtime 单调递增。
- **新行号**：`05-01-PLAN.md:133, 138, 155, 173, 179, 209, 213, 225, 276`；`05-02-PLAN.md:88, 108, 114, 141, 150, 170, 178, 201, 209, 210`；`05-03-PLAN.md:86, 108, 114, 144, 182, 191, 234`；`05-PATTERNS.md:42`。
- **复核方式**：`05-decision-explicit-scan.json` 中 `D-17` 的 `in_actions` 覆盖三份 PLAN。

### W-2 · 15 秒三端数字与 `02-official-*.json` 不一致造成漂移印象

- **问题**：原 PLAN/CONTEXT 只写一组数字（web 50/56、wechat 51/56、taptap 30/55），与 `evidence/02-official-*.json` 的 53/60、54/59、44/59 冲突。
- **根因**：把 **两次独立真实运行** 当成同一份数据的不同说法。事实是同一 build `3a09306d94d4` 上有两组：①`02-official-*.json`（runDir 02:26–02:27）；②Lead 独立重跑 `lead-phase2-official-recheck.json`（runDir 05:03/05:06/05:07）。
- **改法**：改成同时引用两组，标明各自 runDir 与时间，并写清「均为 Phase 2 切片 15s 事实，不代表八波+Boss 通关」。
  - 组①：web 53/60（runDir `run-2027-01-01T02-26-15-747Z`）、wechat 54/59（`…02-26-39-342Z`）、taptap 44/59（`…02-27-02-492Z`）。
  - 组②：web 50/56（`run-2027-01-01T05-03-22-924Z`）、wechat 51/56（`…05-06-30-072Z`）、taptap 30/55（`…05-07-01-995Z`），证据 `D:\Personal\game\.worktrees\phase2-combat\.planning\phases\02-combat-slice\lead-phase2-official-recheck.json`。
- **新行号**：`05-01-PLAN.md:96, 108`；`05-02-PLAN.md:89`；`05-03-PLAN.md:87`；`05-CONTEXT.md:48`（D-20 内同时列两组）；`05-RESEARCH.md:16`。
- **复核方式**：`grep '3a09306d94d4'` 与 `grep 'lead-phase2-official-recheck'` 在三份 PLAN 与 CONTEXT/RESEARCH 均有命中。

### W-3 · `verify context-drift` 报 `05-RESEARCH.md` / `05-PATTERNS.md` stale

- **问题**：两文件与 05-CONTEXT 冲突（RESEARCH 记录旧插件路径与旧基线 278120B/`937ba96b…`、只写「D-01..D-19」缺 D-20；PATTERNS 的体积断言写成 `(Get-Item …).Length / 1MB < 24` 这种不可执行比较，且沿用了旧路径与"拦截/记录"而非强制离线）。
- **根因**：两文件是 CONTEXT 定稿前生成的，未随 D-01/D-02/D-14/D-20 更新；`context-drift` 用文件时间判定新鲜度，未重写就会被判 stale。
- **改法**：按新 CONTEXT 重写两文件的过时段落 —— RESEARCH：真实库路径（含"不是 plugins/…"）、包装器与 `workspaceDir` 已知坑、基线改为真实 `4d9901c4…` 且声明「以执行时最新源码为准」、两组 15s 运行、D-01..D-20、`setOffline(true)` 与 `< 25165824`；PATTERNS：可执行 `--size` / `--offline` 命令、固定九步顺序（D-17）、上游门只读复核（D-20）。
- **新行号**：`05-RESEARCH.md:8, 10, 13, 14, 16, 25, 35, 41`；`05-PATTERNS.md:9, 13, 15, 18, 42, 49, 51, 52, 59`；`05-CONTEXT.md:21, 40, 48, 66`。
- **复核方式**：`verify context-drift 05-delivery` → `stale_artifacts: []`、exit 0（原始输出存 `05-revise-context-drift.json`）。

### W-4 · `files_modified` 未列 `evidence/upstream-gate.json`、`export-out.json`、`build-out.json`

- **问题**：三份 PLAN 的 `files_modified` 漏了三份实际会被写入的证据文件。
- **根因**：新增门文件与工坊原始响应文件是在后续补充的任务里引入的，未回填 frontmatter。
- **改法**：逐份补齐。
  - `05-01-PLAN.md:8`（`upstream-gate.json`）、`:10`（`build-out.json`）、`:13`（`order.json`）。
  - `05-02-PLAN.md:8`（`upstream-gate.json`）、`:14`（`order.json`）。
  - `05-03-PLAN.md:8`（`upstream-gate.json`）、`:9`（`export-out.json`）、`:13`（`order.json`）。
- **复核方式**：读 frontmatter 逐条核对（`05-01:7–14`、`05-02:7–15`、`05-03:7–14`）；`verify plan-structure` 的 `frontmatter_fields` 含 `files_modified`。

## 交付的执行器

`phase5-delivery-check.cjs`（14593 B / SHA-256 `8482a80aee6aade0c538392f5e1f1ee939b4ce09071aba354c5058e9589c5611`），模式：
`--gate <upstream-gate.json>` / `--size <export.json>` / `--clean <report…>` / `--order <a,b,…>` / `--trace <VERIFICATION.md>` / `--offline <html> --report <out>`；退出码 0=pass、2=BLOCK（打印对应 BLOCKED 文案）、3=UNAVAILABLE。已用 fixture 覆盖 ok/bad 两路实测，无 stub。

## 仍未解决项

| 项 | 状态 | 说明 |
|---|---|---|
| Phase 5 实际验收（八波+Boss、双端、导出） | **未执行（no）** | 本轮只改规划，禁止跑实现/playtest/导出；`evidence/upstream-gate.json` 尚未由执行期写入，故 D-20 门当前状态为「未开门」，执行时 Task 0 会正确判 blocked 直至 Phase 3/4 完成。 |
| `05-SKELETON.md` / `05-DISCUSSION-LOG.md` | 未改 | 独立检查未点名；内容与修订后 PLAN 无冲突。 |
| `05-PLAN-INDEPENDENT-CHECK.md` | 未改 | 保留原始审查记录与行号，作为本次修订的对照基准。 |
| 真机手工检查 | 未执行（no） | 属 05-02 Task 4，执行期必须项，本轮不伪造。 |

## 文件与哈希（修订后）

| 文件 | 字节 | SHA-256 |
|---|---|---|
| `05-01-PLAN.md` | 27577 | `3d040e2bd07fba99f8fb527645a881a0b3dac4348238af28a6e97b6e593da6a9` |
| `05-02-PLAN.md` | 25892 | `2c2f80237058e85d214ca1581e0978cfd2ae45a2b7ef379e992099e108352d8b` |
| `05-03-PLAN.md` | 20844 | `084c101e1f5c03051c82c3acab4c465654b0a02d2952661c92fd9fd9043e167d` |
| `05-CONTEXT.md` | 11171 | `443c809a7f7a84258bbec94741497be8d7a9b2402cfa020730aa8b84bc64bebe` |
| `05-RESEARCH.md` | 5430 | `da2966981e39858e31673cae98fa76ce7dc239e2182c8dedff76a393489bdde0` |
| `05-PATTERNS.md` | 5094 | `379d2212e40ce9ee4edcc04f85e17341352c94d2e8241b02d9389cbdacbb3b40` |
| `phase5-delivery-check.cjs` | 14593 | `8482a80aee6aade0c538392f5e1f1ee939b4ce09071aba354c5058e9589c5611` |
