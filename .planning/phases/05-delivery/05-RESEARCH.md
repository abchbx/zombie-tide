# Phase 5 Research — 完整验收与离线交付

## 1. 执行时已知事实（本地源码核对，设计时）

- 工坊包 `@zseven-w/dsh-game-studio@0.1.0-rc.11` 安装于本机 `C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/plugins/game-studio/`，真实 MCP 入口为 `scripts/mcp-server.mjs`（JSON-RPC stdio），工具 `game_studio_build` / `game_studio_playtest` / `game_studio_export` / `game_studio_preview`。
- Phase 2 已有包装器 `phase2-studio-call.cjs`（`node phase2-studio-call.cjs <tool> <args.json> <out.json>`），封装请求/响应与超时，Phase 5 复用同一调用方式，不手拼 HTML。
- clean 公式（`lib/index.js` 约 5525 行）：`errors === 0`、外部请求 `0`、`heroOffScreen === 0`、曾出现 `playing` 阶段、且 `fps === undefined || fps.min >= 30`。
- 单次 `game_studio_playtest` 的 `seconds` 允许范围 1–60，默认 15；完整 8–10 分钟通关不能用单次 60s 代替。
- 导出体积上限：单 HTML `< 24 MiB`（`lib/index.js` 约 425–441 行构建/导出时检查）。
- 构建产物 `dist/index.html` 与导出产物 `export/<slug>.html` 均由工坊生成；`file://` 可运行、CSP `default-src 'none'`、零外部请求。
- **基线源码注意**：设计时读取的 Phase 2 基线 `feicheng-shichao/game.js` 为 278120B、SHA-256 `937ba96b86137207d8f1834b032811da11e2af5d3dbae18a60c507200dcdec28`；Phase 3/4 会继续演进该文件，故 PLAN 的 `read_first` 一律写「以执行时最新源码为准，不得硬编码上面这条哈希作为验收指纹」。

## 2. 缺口与处理策略

| 缺口 | 处理策略 |
|---|---|
| 60s 上限 vs 8–10 分钟通关 | ≤60s 连续分段 + 段间状态快照 + 原始 run 证据拼接；逐段 clean 才拼接为完整通关（见 05-01-PLAN） |
| 双端（桌面 + 手机触控）验证 | web 960×540 无触摸、wechat 844×390 touch、taptap 852×393 touch 各自跑同一套完整流程（见 05-02-PLAN） |
| 性能与重开 | 高峰尸潮/弹道/效果下记录 `fps.min`、p50/p95/p99、CPU/内存与 `heroOffScreen`；胜负结算后各重开 ≥3 次（见 05-02-PLAN） |
| 离线单文件交付 | 先 build 再 export；对导出文件本身做 `file://` + 断网 + 完整通关；校验 <24 MiB 与 build 同源（见 05-03-PLAN） |
| 60 FPS 目标与 30 FPS 硬底线 | 验收只以 `fps.min >= 30` 判定 clean，60 FPS 记为优化观察项，不写成硬门禁 |

## 3. 关键风险

1. **把 smoke 当通关**：60s clean 只证明首屏可运行，不等于八波+Boss 通关；每份证据都要标明覆盖的波次区间。
2. **验收旧构建**：build 后若又有源码改动，需重新 build 并让证据指向最新 build 版本/时间；导出前记录源码 SHA-256 与 build 元数据。
3. **导出只测 dist**：`dist/index.html` 与 `export/` 文件不同路径与内联结构，DELIV-02 必须直接针对导出文件跑。
4. **插件版本漂移**：升级 rc 版本后入参/clean 公式可能变化，执行前复核已安装版本。
5. **代码约束**：Phase 5 不写游戏实现；验收中发现的缺陷登记为阻断项，回所属阶段修复后重跑。

## 4. 验证计划输入

- 每份 PLAN 用 `gsd-tools.cjs verify plan-structure <file>` 校验为 `valid: true`、0 error。
- 需求覆盖：DELIV-01 → 05-01（长流程完整通关）与 05-02（双端流程/性能/重开）；DELIV-02 → 05-03（构建导出与离线验收）。
- 决策覆盖：05-CONTEXT 的 D-01..D-19 在 PLAN 中显式引用。
