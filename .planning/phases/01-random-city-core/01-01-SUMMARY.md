---
phase: 01-random-city-core
plan: 01
status: automatic-checks-passed-visual-review-pending
completed: 2026-12-31
---

# 01-01 城市可玩 tracer / 桌面移动与镜头 SUMMARY

## 交付范围

- `feicheng-shichao/game.js`：5120×3840 固定城市、16px 阻挡网格、xoshiro128++ 布局 PRNG、中央出生点、道路与四个地标、不可破坏边界/障碍；固定 30Hz simulation tick；键盘/测试 autoplay 共用 canonical InputCommand；连续 circle sweep + slide、LOS 几何夹具；地标概览→跟随镜头；相机边界、lookahead、半衰期、catch-up 统计；hero/obstacle/landmark/test entity 与 slot 共用绘制源；`window.__gameState`、`window.__renderSlots`，以及仅在 `#test` 暴露的 `window.__phase1Test`。
- `feicheng-shichao/game.json`：只消费已声明的 11 项移动/世界/镜头规则；4 个实际 slot：hero、enemy、obstacle、landmark。`normal-fixture` 与 `heavy-fixture` 均为显式测试实体，正常画面默认隐藏。
- `feicheng-shichao/assets/hero.svg`、`enemy.svg`、`pickup.svg`、`background.svg`：磁盘与宿主 manifest file 字段实际引用的 SVG；旧记录中的 PNG 文件名不准确。
- `.planning/phases/01-random-city-core/phase1-browser-check.cjs`：真实系统 Chrome + 插件内 Playwright Core，无头访问 `file://` dist；覆盖 `runAll`、replay matrix、几何/移动夹具、intro/corner/slide/center 截图、键盘与 autoplay、fixture 隔离、slot 隔离、FPS、page errors、导出存在性和 dist 源码一致性。

## RED → GREEN 证据

- RED：`.planning/phases/01-random-city-core/01-skeleton-red.json`（同源证据 `01-task3-red.json`），`baseline=collector-before-task3`、`clean=false`、12 个失败项，核心为 `__phase1Test.ready was not exposed`。
- RED：`.planning/phases/01-random-city-core/01-movement-red.json`（同源证据 `01-task2-red.json`），`baseline=collector-before-task2`、`clean=false`、12 个失败项。
- GREEN：`.planning/phases/01-random-city-core/01-explorer-test-results.json`，退出码 0，`ok=true`、`clean=true`。
- GREEN：`.planning/phases/01-random-city-core/01-camera-travel.json`，退出码 0，`ok=true`、`clean=true`。

## 最终自动验收实测

| 指标 | explorer-test-results | camera-travel | 验收 |
|---|---:|---:|---|
| 探索断言 | 58 | 58 | ≥24，通过 |
| 移动断言 | 29 | 29 | ≥18，通过 |
| replayDivergences | 0 | 0 | 通过 |
| diagonalDistanceDelta | 0 | 0 | 通过 |
| nextTickStopFailures | 0 | 0 | 通过 |
| slideFailures | 0 | 0 | 通过 |
| sweepContactCap | 0 | 0 | 通过 |
| cameraBlankPixels | 0 | 0 | 通过 |
| traversalSeconds | 46.56666666666667 | 46.56666666666667 | 42–48，通过 |
| autoplayDisplacement | 492 | 500 | >0，通过 |
| fpsMin | 56 | 56 | ≥30，通过 |
| introTicks | 60 | 60 | 通过 |
| mapSeed | 471474214 | 471474214 | 稳定，通过 |
| heroOffScreen | 0 | 0 | 通过 |
| pageErrors / failures | 0 / 0 | 0 / 0 | 通过 |

- 地图：`cellCount=76800`、`reachableCount=63998`、`safeSpawnCount=23`、`obstacleCount=44`、`fallbackUsed=0`、`attempt=0`、`routeFailures=[]`、`spawnFailures=[]`。
- 两份报告均含 `intro-start`、`intro-mid`、`intro-end`、四角、`center`、`wall-slide`、`fixtureToggle`、`slotIsolation`；`buildCurrent=true`、`exportCurrent=true`、`buildExportMatch=true`、`heroOnScreen=true`、`exportBytes=84629`。
- `Deep Seek Harness.exe --check feicheng-shichao/game.js` 与同一可执行文件对 `phase1-browser-check.cjs` 的 `--check` 均通过。
- 运行环境：Node `v24.22.3`；系统 Chrome channel，已检测版本 `159.0.8154.113`；桌面逻辑视口 `1280×720`。
- 本机 PATH 无 `node`/`npm`/`node.exe`；实际可执行文件为 `D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe`，`--version` 实测为 `v24.22.3`。

## 独立审查返工（2026-12-31）

- 测试接口边界：`game.js:1426` 仅在 `location.hash === '#test'` 注册 `window.__phase1Test`。生产 dist 无 hash 页面实测 `productionExposed=false`、`productionFixtureCount=0`；`#test` 页面 `testExposed=true`。
- autoplay 违规计数：`game.js:1042-1070` 使用传入状态并拒绝非法 phase、非有限 hero/向量，`game.js:1048` 递增违规计数。报告实测正常 `0`、非法 phase 后 `1`、NaN 向量后 `2`，正常 autoplay 仍为 `0`。
- 阶段历史：`game.js:509` 在 title 执行 restart 仍保持 title；驱动在 Enter 前执行 R 并断言不启动，最终 `phaseHistory=['title','playing']`。
- 新增浏览器断言覆盖上述门控、违规探针、title/playing、官方证据 UTF-8、export 当前源码与 build 匹配；两套报告均退出 0，`failures=[]`、`errors=[]`。

## 官方工坊结果

- 最终 build 原始结果：`.planning/phases/01-random-city-core/01-final-build.json`。
  - `buildId=590faa6d8b20`
  - `bytes=84629`
  - artifact：`feicheng-shichao/dist/index.html`
- 官方 playtest 原始结果：`.planning/phases/01-random-city-core/01-official-playtest.json`。
  - `finalPhase=playing`
  - `errors=[]`
  - `runDir=.studio\playtest\run-2026-12-30T18-28-38-358Z`
- 官方 export 原始结果：`.planning/phases/01-random-city-core/01-export-result.json`。
  - `name=phase1-skeleton`
  - `buildId=590faa6d8b20`
  - `bytes=84629`
  - file：`feicheng-shichao/export/phase1-skeleton.html`
- 离线产物核验：`game.json` 可解析；dist 与 export 均包含当前 `game.js` 全文，二者均为 84629 bytes，buildId 相同。
- `01-final-build.json`、`01-official-playtest.json`、`01-export-result.json`、`01-final-export.json` 均已转为 UTF-8，可由 read 与 JSON parser 读取。
- 陈旧导出记录：`export/废城尸潮.html` 是旧 `buildId=23b63f3c7a63`、76779 bytes，不是本轮交付；`01-final-export.json` 只保留该历史记录，当前 export 以 `01-export-result.json` 和 `export/phase1-skeleton.html` 为准。

## 截图与 close-up 文件

- `.planning/phases/01-random-city-core/01-intro-start.png`
- `.planning/phases/01-random-city-core/01-intro-mid.png`
- `.planning/phases/01-random-city-core/01-intro-end.png`
- `.planning/phases/01-random-city-core/01-overview.png`
- `.planning/phases/01-random-city-core/01-corner-nw.png`、`01-corner-ne.png`、`01-corner-sw.png`、`01-corner-se.png`
- `.planning/phases/01-random-city-core/01-wall-slide.png`、`01-manual.png`、`01-autoplay.png`
- `.planning/phases/01-random-city-core/01-hero-closeup.png`、`01-enemy-closeup.png`、`01-obstacle-closeup.png`、`01-landmark-closeup.png`

## 未决项 / 交接

- **逐图视觉复核已从 01-01 实现任务拆出，转为 Phase 级人工 UAT，仍待用户结论；不宣称视觉通过。** 当前执行模型的 `read_image` 对 intro-start、overview、wall-slide、corner-nw 均返回：`model "kimi-k3.1-pro" does not declare image input`。因此本成员不把画面遮挡、地标与路线文字可读性或像素逐帧稳定性声称为已人工验收。
- 完整截图清单和该错误已交给 Lead；Phase 人工 UAT 需逐图复核：总览可读、四角无空白/裁切、墙滑无穿透、角色/障碍/地标清晰、close-up 与场景一致。
- 自动功能、浏览器、官方构建/playtest/export 均无未解决失败；没有修改 STATE/ROADMAP/REQUIREMENTS，没有改写其他成员文件，没有 git commit。
