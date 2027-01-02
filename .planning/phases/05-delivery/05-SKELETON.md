# SKELETON — Phase 5 完整验收与离线交付

**Phase:** 05-delivery
**Generated:** 2027-01-01

> 本阶段不是编码阶段，没有 🆕 Walking Skeleton 增量（代码骨架已在 Phase 1–4 建立）。
> 本文件记录 **交付骨架**：Phase 5 必须证明的端到端最小能力，以及它触达的每一层。

## Capability Proven End-to-End

> 一名玩家双击导出的单个 HTML 文件（断网、`file://`），从标题界面开始，走位、自动射击、升级，清完 8 波并击败最终 Boss，看到唯一一次胜利结算（击杀数/完成波次/生存时间），再重开进入新局；同一套流程在桌面横屏与手机触控横屏上都能跑通，且所有证据由游戏工坊真实工具产出。

## Delivery Skeleton（Phase 5 触达的层）

| 层 | 本阶段动作 | 证据产物 |
|---|---|---|
| 源码 | 只读 `feicheng-shichao/game.js`，执行时算 SHA-256 | `evidence/full-run/build.json` |
| 构建 | `game_studio_build` → `dist/index.html`（禁止手拼） | `evidence/full-run/build-out.json` |
| 自动测试 | `game_studio_playtest` × 桌面/微信/TapTap，≤60s 连续分段 | `evidence/full-run/segments/*`、`evidence/dual/*.json` |
| 完整通关 | 分段拼接覆盖第 1–8 波、Boss 全程、唯一胜利结算 | `evidence/full-run/full-run.json` |
| 性能与重开 | 高峰帧时 `fps.min`/p50/p95/p99、胜负结算后各重开 ≥3 次 | `evidence/dual/perf-restart.json` |
| 真机 | ≥1 台真实手机横屏手工检查，或明确 `not_run` | `evidence/dual/manual-device.json` |
| 导出 | `game_studio_export` → `export/<slug>.html`，`< 24 MiB` | `evidence/export/export.json`、`export-size.json` |
| 离线交付 | 导出文件 `file://` 断网完整通关，外部请求 0、console errors 0 | `evidence/export/offline-file-run.json` |
| 结论 | 只登记真实结果，未执行标 `not_run` | `05-VERIFICATION.md` |

## Stack Touched

- [x] 源码只读校验（`node --check`，当前 SHA-256）
- [x] 工坊构建（`game_studio_build`）
- [x] 工坊双端 playtest（web / wechat / taptap，分段）
- [x] 工坊导出（`game_studio_export`）
- [x] 离线 `file://` 断网运行与完整通关

## Out of Scope (Deferred)

- 任何游戏逻辑/数值/UI/音频改写（属 Phase 1–4）。
- v2 内容、额外地图、难度选择、账号与联网。
- 更多真机型号与浏览器矩阵（发布后补充）。
- 手写或用第二套工具拼装 HTML / 引入 CDN。

## Upstream Assumption

Phase 3（八波+Boss+重开）与 Phase 4（音画/暂停/可访问性/纪录）已实现并通过各自验收；Phase 5 只做端到端验收与交付，缺失项按阻断项登记回所属阶段。
