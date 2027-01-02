# 01-VERIFICATION-GFIX — Phase 1 最终修复轮（G-01–G-07 关闭证据）

日期: 2026-12-31 · 执行: city-cartographer (GFIX task_myarbu1kap9lal) · 依据: 01-VERIFICATION.md 修复要求

## 修复内容

**F1 — 巷壁修复合并（G-03）**: ba06 快照的 18 行巷壁 diff 逐字合并进当前 `feicheng-shichao/game.js` 的 `generate()`：`ALLEY_SPECS` 循环在 `routeHints` 之后为每条 48 净宽巷插入四面 16 厚侧壁（竖巷东西壁、横巷南北壁），使 normal(16) 通行、heavy(28) 阻断（D-07）。障碍对齐断言从 `%TILE_SIZE`(32) 放宽为 `%NAV_CELL`(16) 并加注释（16 侧壁本就是 nav 量化单位）。

**F2 — dropBlocks surgical 消费（G-02）**: `generate()` 现接受 `options.dropBlocks`（鸭子类型 `has()`，vm 跨 realm 的 `Set instanceof` 不可用）并在 blocks 循环中真实消费：三个内容分支（conservative building / random building / cover）**先消耗全部 rng 决策再扣留 collider**——dropped 块不 push rect、`contentIds=[]`、`clusterKind='dropped'`、`placement` 记录 `{mode:'dropped', ids:[]}`，`blockIndex` 照常递增。修复循环（`MapAcceptance.generateValidated`）在下一次 attempt 以 `history.droppedBlocks` 重建 `Set` 重放同一物理城市。对照验证（`.gsd/tdd-evidence/probe-drop.cjs`，12/12 绿）证明：同 seed 同 attempt 下被 drop 的只有指定 cover 集群，layoutHash 变化、roadHash 不变、其余 obstacles 逐字节 untouched、witness 可 bit-identical 重放。

## Provenance 链（本轮全部证据的来源）

| 环节 | 值 |
|---|---|
| 源码 | `feicheng-shichao/game.js` — 175093 B — SHA256 `ac9af228b0ed45ba02e9c390299abae0c7de715c654a04fde41d3acda7162add` |
| 语法 | `node --check` 通过（ELECTRON_RUN_AS_NODE=1, DeepSeek Harness.exe v24.22.3） |
| Build | `game_studio_build` → buildId `41bade3839ec`, 188980 B → `dist/index.html`（01-final-build.json） |
| Export | `game_studio_export` name=`phase1-city-core` 与 name=`phase1-skeleton`，均 buildId `41bade3839ec` / 188980 B（01-export-result.json、01-final-export.json、01-GFIX-export-result.json） |
| 官方 playtest | `game_studio_playtest`（web 960×540, 15 s）→ finalPhase `playing`, errors `[]`, fps min 56 / avg 57（01-official-playtest.json, runDir `.studio/playtests/run-2026-12-30T23-50-12-648Z`） |

## G-01 – G-07 逐项状态

| G 项 | 01-VERIFICATION.md 要求 | 当前证据 | 状态 |
|---|---|---|---|
| G-01 | 测试证据与最终 build/export 同链 | Provenance 链上表：四套件全部跑在新 build `41bade3839ec` 的 dist 上；`01-GFIX-{map,restart,seeds,explorer}-test-results.json` 全部 `clean:true, buildCurrent:true`，export 双名与 build 同 ID | **已关闭** |
| G-02 | dropBlocks 未被真实消费 | `probe-drop.cjs` 12/12 绿（物理移除/其余 untouched/replay bit-identical）+ 01-02 tap-red task2（drop 断言组）current 源码绿 | **已关闭** |
| G-03 | 五组 geometry 证据过期 | `.gsd/tdd-evidence/01-03/task1-geometry.current.tap`：1 subtest pass（player/normalZombie/heavyZombie/playerProjectile/enemyProjectile 五组、narrowSlot normal 通 heavy 阻、crossGroup=0、analytic=0）+ 巷壁断言恢复（01-02 tap-red task1 current 绿） | **已关闭** |
| G-04 | replay 仅 1×120 tick | `.gsd/tdd-evidence/01-03/task2-replay-performance.current.tap`：100 seeds × 1200 ticks hashDivergences=0、backgroundCatchupTicks=0、NaN=0（298 s 完整跑） | **已关闭** |
| G-05 | runPerformance 无证据 | task2 stress subtest（100/20/50 三档）：`performanceAssertions=16`, `failures=[]`（同 tap 文件） | **已关闭** |
| G-06 | title→boot 换图未验证 | `.gsd/tdd-evidence/01-03/task3-export-state.current.tap`（phaseHistory `[title,playing]`、restart 换 layoutHash）+ 官方 playtest phases 含 title→playing + restart20 套件（103 断言全绿：换图/换 spawn 区/换朝向/stale-ID=0/监听器=1/rAF=1） | **已关闭** |
| G-07 | 10000-seeds 未跑新代码 | `01-GFIX-seeds-test-results.json`：testedSeeds=10000, seedAssertions=13, elapsedMs=208684 (<300000), 全失败计数=0, fallbackRate≤0.01, clean=true | **已关闭** |

## 四套件汇总（均在新 dist 上，exit=0）

| 套件 | 报告 | 关键数字 |
|---|---|---|
| generation 64 | 01-GFIX-map-test-results.json | generatorAssertions=25, testedSeeds=64, failures=[] |
| restart 20 | 01-GFIX-restart-test-results.json | restartAssertions=103, clean |
| seeds 10000 | 01-GFIX-seeds-test-results.json | elapsedMs=208684, 全 0 失败 |
| explorer | 01-GFIX-explorer-test-results.json | explorerAssertions=101, movementAssertions=29, failures=[], errors=[] |

## 备份（不覆盖旧链证据）

- `archive-legacy-export-phase1-city-core.html`（a8b7 链 export, 185980 B）
- `archive-ba06-export-phase1-skeleton.html`（ba06 链 export, 148266 B）
- `01-{final-build,export-result,final-export,official-playtest}-ba06-archived.json` ×4
- `01-screenshots-ba06/`（29 PNG）；`.studio/snapshots/ba06c39b*.js`（ba06 源码快照）

## 工程注记

- surgical rng-drop：修复循环的物理重放要求**决策流不变**——drop 只能扣留 collider，不能在循环头 `continue`（第一版导致全部后续 cover id 错位）。
- PowerShell `ConvertTo-Json` 会丢 143 KB 截图字段；官方证据直接 Copy raw MCP result。
- `Set-Content -Encoding UTF8` 产生 BOM 会炸 driver 的 UTF-8 读取；证据文件用无 BOM 写入。
- Start-Process -Wait 才能可靠等待 Electron-as-Node（`&` 对 GUI 子系统不等待）。
