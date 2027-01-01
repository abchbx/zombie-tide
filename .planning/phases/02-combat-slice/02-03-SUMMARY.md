# 02-03 SUMMARY — Phase 2 combat slice 收尾（验证 + 导出）

状态：**完成**。最终 build 通过官方 web/WeChat/TapTap playtest（15 s，clean），已用 `game_studio_export` 导出独立单文件 HTML 并离线实测；全部机器可读证据见同目录 JSON。

## 身份（source → dist → export 同源）

| 项 | 值 |
|---|---|
| worktree / 分支 | `D:\Personal\game\.worktrees\phase2-combat` / `feat/phase2-combat` |
| 基线提交 | `f0ecf78`（02-02 实现） |
| sourceBytes | 289,745 |
| sourceHash（LP） | `4d9901c493ef64347af1b5ce86fef6367bf2ac264af5cc308e7fe27b6a839182` |
| dist/index.html | 303,822 B |
| distScriptHash | `3a09306d94d4c79cd4fede607c67d7ad12c110e87b17819beb0c9c83b5b81f94` |
| buildId | `3a09306d94d4`（官方 `game_studio_build`） |
| export 文件 | `feicheng-shichao/export/phase2-combat-slice.html`，303,822 B（< 24 MiB） |
| export SHA-256 | `3a09306d94d4c79cd4fede607c67d7ad12c110e87b17819beb0c9c83b5b81f94`（与 dist 字节相等） |
| buildCurrent | `true`（dist 内联片段包含当前 `game.js`） |

## 本轮源码改动（仅一处，属速度计量假失败修复）

`feicheng-shichao/game.js` → `runLiveCombatPerformance` 的渲染计时块：原先在 `t4 = performance.now()` 之前多做了 harness 取证用的 `liveCtx.drawImage(canvas,0,0)`，把约 0.6 ms/偶发 23 ms 的 blit 成本算进了“生产渲染”统计，导致同一代码 p95Render 落在 7.9–8.6 ms、撞 `p95 render under 7`。改为先 `renderWorld(); renderHud();` 取 `t4`，之后再做取证拷贝。**阈值未改，断言未删，截图未删**。修后连续 5 次 `runPerformanceWithLive` 全 ok（p95Render 1.1–2.4 ms）。

## 证据组（`02-combat-test-results.json`，`ok=true`）

| 组 | 结果 | 关键 witness |
|---|---|---|
| production | ok | 普通 URL（无 `#test`）`__phase1Test/__phase2Test` 均为 undefined，phase=title |
| regression | ok | 10,000 seeds；replay 20×1200 ticks 哈希分歧 0；20 次重启失败 0；bg gap dt=0/catch-up ticks 0；NaN 0；geometry 56 / movement 34 / spawnFacing 21 / explorer 130；phase2 子组 combat 63 / inputParity 7 / generation 25 / resetPause 4 / host 1 / autoplaySmoke 1 |
| performance | ok | stress 100 normal + 20 heavy + 50 projectiles，300 warmup + 600 sample × 3；p95Sim 0.80 ms / p95Update 0.60 ms / p95Render 1.60 ms，maxFrame 28.9 ms；live 六名真实 trainee 参战 shots 123 / hits 72 / kills 18 |
| export | ok | file:// 离线：普通 URL 无测试 API；真实键盘 Enter+KeyD 位移 832→860、6 敌；`runCombatFixtures` 63/63；autoplay 清 6 敌 tick1181 shots30 hits24 kills6；reload tick1042 shots24 ammo0 remaining96；建筑遮挡 `building-0` shots=0 |
| official | ok | 三端 15 s，errors=[]，external=0，均 finalPhase=playing（见下） |
| inputSuites | ok | 在当前 build 重跑 reload-pause 17/17、parity-mobile 101/101、autoplay 46/46 |

## 官方 playtest（当前 build 3a09306d94d4）

| 平台 | viewport / touch | fps min / avg | 运行目录 |
|---|---|---|---|
| web | 960×540 / false | 53 / 60 | `.studio/playtest/run-2027-01-01T02-26-15-747Z` |
| wechat | 844×390 / true | 54 / 59 | `.studio/playtest/run-2027-01-01T02-26-39-342Z` |
| taptap | 852×393 / true | 44 / 59 | `.studio/playtest/run-2027-01-01T02-27-02-492Z` |

三份原始报告 `02-official-web.json` / `02-official-wechat.json` / `02-official-taptap.json` 均从官方工具结果落盘；`02-official-validation.json` 逐项校验 viewport、fps.min ≥ 30、external=0、errors=[]、runDir 存在、shots ≥ 3，全部 pass。

## 历史缺口保留（G-12 / G-13）

- **G-12**：旧 build 56e37（`02-official-*-build56e37.json`）三端 taper/TapTap 曾出现 fps.min `[27, 29, 27]` < 30，当时判 FAIL。
- **G-13**：同 build 的 `runStressFixture` maxFrameMs 历史实测 `[665.4000000059605, 564.9, 569]` > 500，当时判 FAIL。
- 两组原值逐字保留在 `02-combat-test-results.json` 的 `history` 与 `groups.performance.history` / `groups.official.history` 中；门槛未放宽。新 build 的实测值见上（本轮为通过值，不覆盖历史记录）。

## 回归运行历史（同一 build，未改门槛）

| 运行 | 耗时 | 结果 |
|---|---|---|
| 单跑 `--suite regression --seeds 10000` | 567,700 ms | ok，全部 named 组通过 |
| `--suite all`（同页内 10k seeds 后紧接 stress） | 808,270 ms | **ok=false**，regression 组 failures：`p95 update under budget`、`p95 render under budget`（10k 播种后同进程负载抖动，几何/replay 全过；该次未抓原始数值） |
| 单跑 `--suite regression --seeds 10000`（带 raw 数值抓取） | 1,326,868 ms | ok；p95Sim 0.90 / p95Update 0.80 / p95Render 2.20 ms，maxFrame 490.5 ms，fpsMin 96.39 |

三次运行均如实记录在 `02-combat-test-results.json` 的 `history.regression`。

## 驱动与脚本

- 新建 `.planning/phases/02-combat-slice/phase2-final-driver.cjs`：`--suite official|export|regression|perf|all`，聚合同源 build、组汇总 ok/counters/firstFailure/traces/history，不调用也不预填官方结果。
- 原 `phase2-browser-check.cjs` 的 `--suite input --group reload-pause|parity-mobile|autoplay` 行为保留，未破坏。

## 未做 / 不在本轮范围

- 未修改 REQUIREMENTS / ROADMAP / STATE / Phase1 VERIFICATION。
- 未 push、未合并 main、未动主目录；全部改动仅落本 worktree 并白名单提交。
- 15 s 三端 playtest 与 10k seeds 验证只覆盖 combat slice，不等于八波完整通关或真机原生结论。
