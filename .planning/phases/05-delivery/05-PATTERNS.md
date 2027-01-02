# Phase 5 Patterns — 完整验收与离线交付

> 本文是**规划产物**（模式与命令模板），不是执行记录；与 05-CONTEXT 的决策保持一致，冲突以 05-CONTEXT 为准。

## 1. 工坊调用模式（复用 Phase 2 已验证路径）

```powershell
# 统一调用包装器（JSON-RPC stdio），不手拼 HTML
node ".planning/phases/02-combat-slice/phase2-studio-call.cjs" `
  game_studio_build "<args.json>" "<out.json>"
```

- **args.json 必须同时含 `path` 与 `workspaceDir`**（D-01 已知坑：只传 `path` 时插件会去根目录找 `game.json`）。示例：
  ```json
  { "path": "D:/Personal/game/feicheng-shichao", "workspaceDir": "D:/Personal/game" }
  ```
- 每次 build/playtest/export 都把请求参数与原始响应落盘为 JSON，作为证据（`build-out.json` / `export-out.json` / `*-out.json`）。
- 工坊真实库路径：`C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/lib/index.js`（`plugins/game-studio/lib/index.js` 不存在）。MCP 入口以 `.../plugins/game-studio/scripts/mcp-server.mjs` 为准（rc.11）。
- 任何 JSON-RPC 错误、超时或非 200 响应原样保存，不得静默重试成“通过”。

## 2. clean 判定模式（与插件 `lib/index.js` 约 5525 行一致）

```
clean = errors===0 && externalRequests===0 && heroOffScreen===0 && sawPlaying && (fps===undefined || fps.min>=30)
```

- 判定必须基于插件返回的原始 playtest 结果与 `.studio/playtests/run-*` 目录，不能人工改写字段。
- 60 FPS 只作观察项；不得把 `fps.min>=30` 抬高成 60，也不得放宽到 30 以下。
- 可执行断言：`node .planning/phases/05-delivery/phase5-delivery-check.cjs --clean <report.json>...`。

## 3. 长流程分段模式

- 单次 `seconds` 取 60（上限），每段记录：段号、起止时间、覆盖波次、起止生命/击杀/经验、阶段序列、FPS 分布、`heroOffScreen`、错误与外部请求数。
- 段间从上一段末状态继续；每段写入 `segments/seg-XX.json`，索引写入 `full-run.json`，并附时间戳连续对账（上一段结束时间 ≤ 下一段开始时间 + 容差，且状态单调一致）。
- 分段不 clean、状态快照断链或未覆盖第 8 波 Boss 全程，则整条完整通关记录判失败，不能拼接冒充满分。

## 4. 双端同一套流程模式

- 视口矩阵：`web`（`touch:false`，960×540 桌面横屏）；`wechat`（`touch:true`，844×390）；`taptap`（`touch:true`，852×393）。
- 每端流程：开始 → 移动 → 自动战斗 → 升级三选一 → 暂停/恢复 → 八波 → Boss → 胜利结算（仅一次，显示击杀数/完成波次/生存时间）→ 重开；另跑失败路径到死亡结算。
- 手机端必须覆盖虚拟摇杆与触控选卡；桌面结果不能替代触控验证。真机手工检查作为发布前必须项，另记录设备/浏览器与操作清单。
- 固定执行顺序（D-17）：源码语法检查 → `game_studio_build` → smoke playtest → 长流程双端分段 → 重开 soak 与性能 → 真机 → `game_studio_export` → 导出断网 `file://` 通关 → 证据归档；每步追加 `evidence/full-run/order.json`，任一步失败阻断其后全部。

## 5. 离线导出验收模式

- 顺序固定：`game_studio_build` → smoke playtest → 完整分段通关 → `game_studio_export` → 对 `export/<slug>.html` 做 `file://` 断网全流程验收。
- **可执行体积/同源断言**：
  ```powershell
  node ".planning/phases/05-delivery/phase5-delivery-check.cjs" --size ".planning/phases/05-delivery/evidence/export/export.json"
  ```
  内部读取导出文件字节数并断言 `< 25165824`、`sha256` 与实测一致、`source_sha256` 与 `build_record` 一致；超限即阻断（D-13）。
- **可执行离线断言**：用 `phase5-delivery-check.cjs --offline <导出 HTML> --report <out.json>`：Playwright Core（插件自带，系统 Chrome）以 `file://` 打开**导出文件本身**，先 `await context.setOffline(true)`（并建 context 时即 `offline: true`），再由 `page.route('**/*', ...)` 记录全部请求；断言 `externalRequests == 0`、HTML 的 `src=`/`href=` 属性中无 `http(s)://` 外链、console errors 0、page errors 0。参考 Phase 1 `phase1-browser-check.cjs` 的 `file://` 驱动方式，但正式断言以本脚本为准。
- 同源校验：记录 build 输出时间/版本与执行时源码 SHA-256；导出必须紧跟最终 build，若期间有源码改动则重新 build/export/验收。

## 6. 证据落盘与防伪报

- 所有证据放 `.planning/phases/05-delivery/evidence/`（或执行期约定的 `05-VERIFICATION.md` 引用目录），原始响应与脚本均保留。
- 只写真实执行结果；未执行项写 `not_run` 并说明原因，不写“通过”。结论只记录在 Phase 5 自己的验证文档，不动 REQUIREMENTS/STATE 完成状态（D-18）。
- 上游门 `evidence/upstream-gate.json`：只由 05-01 Task 0 写判定字段；05-02/05-03 Task 0 只读复核并追加 `rechecks[]`（D-20）。
