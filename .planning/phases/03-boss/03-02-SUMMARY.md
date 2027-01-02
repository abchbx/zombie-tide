# 03-02 Boss 三能力实现与独立验收摘要

日期：2027-01-02
任务：`task_myd3equx1i0m0q`
基线：`c580668`（保留旧成员的 WIP 与失败证据；本摘要不把旧驱动的结果当作通过证据）

## 结论

03-02 范围内的 8 组独立生产路径检查已全部 GREEN。修复前同一驱动真实复现两项产品缺陷：召唤上限错误地把每次 3 只当作全局上限，导致召唤数量停在 3；第 8 波入口与 roster 的 Boss sentinel 各生成一次，出现两个同 ID 的 `boss-01`。两处均已修复并重新构建、playtest。

旧 `03-contact.cjs` 的 `preAssertionFailed / afterXType=undefined` 根因也已定位：驱动把第 8 波写成 `wave.index=7`，并通过测试包装器 `spawnBoss(sim)` 在未传坐标时直接调用 `spawnKind(..., undefined, undefined)`。这不是生产 `stepBoss` 或几何内核的接触故障。测试包装器现已在无有限坐标时调用真实生产 `spawnBoss(sim)`，显式坐标仍用于确定性几何夹具。

## 产品实现与行号

| 项目 | 实现位置 | 验证结果 |
|---|---|---|
| 三能力顺序与 66/54/48 tick 预警 | `feicheng-shichao/game.js:42-45`、`:2528-2547` | 三窗口严格通过；第 66/54/48 tick 前保持 warning，结束后结算 |
| 冲锋 sweep、有限坐标、接触伤害与停止原因 | `feicheng-shichao/game.js:2548-2581` | 首个 active tick 即产生有限位移；接触扣血一次；`chargeEndReason` 写入 `wall/maxDistance/overlap` |
| 冲锋撞墙恢复 | `feicheng-shichao/game.js:2560-2575` | 法向位移为 0，进入 recover，后续 10 tick 坐标保持不变 |
| Slam 半径与 LOS 遮挡 | `feicheng-shichao/game.js:2583-2589` | 真实 LOS 下扣 34；实心障碍遮挡下扣 0 |
| 召唤每次至多 3、全局至多 6、真实计数 | `feicheng-shichao/game.js:2591-2598` | 修复 `allowed` 的剩余名额计算；三次施放计数为 3、6、6，击杀后可再补位且不超过 6 |
| 第 8 波单 Boss | `feicheng-shichao/game.js:2480-2526`、`:2658-2671` | 入波只保留入口创建的一只；stepWaves 消费 Boss sentinel 的计数而不重复创建实体 |
| 300 tick 波间停歇 | `feicheng-shichao/game.js:2699-2705` | rest 状态精确保持 300 tick，随后进入下一波 |
| Boss 与杂兵全清胜利门 | `feicheng-shichao/game.js:2732-2756` | 先杀 Boss 留杂兵不胜利；先清杂兵留 Boss 不胜利；两者全清才 victory |
| 无坐标测试包装器走生产出生 | `feicheng-shichao/game.js:5341-5345` | 消除旧驱动制造 undefined 坐标的旁路；不再伪装生产失败 |

本次相对基线的产品 diff 为 17 行新增、2 行替换；未改 `game.json`，未提交 `dist/` 或 `assets/ASSETS.json`。

## 独立驱动与 RED → GREEN

驱动：`.planning/phases/03-boss/03-02-production-check.cjs`

驱动使用 Playwright 启动本机 Chrome，加载工坊生成的 `dist/index.html#test`，先检查 dist 是否包含当前完整源码。夹具只设置输入、实体位置/身体和波次计数；实际推进、技能状态机、伤害、召唤、击杀和胜利均调用产品的 `stepSimulation` / `killEnemy` 等路径，不手写 phase 充当结果，也不把 idle 当成功。

| 驱动组（行号） | RED | GREEN |
|---|---|---|
| `charge-contact`（`:59-85`） | PASS | PASS |
| `warn-window`（`:87-102`） | PASS | PASS |
| `charge-wall`（`:104-129`） | PASS | PASS |
| `slam-los`（`:131-149`） | PASS | PASS |
| `summon-cap-wavecount`（`:151-176`） | **FAIL：3/3/3，第二三次 added=0** | **PASS：3/6/6，击杀后补位仍封顶 6** |
| `boss-wave-spawn`（`:178-190`） | **FAIL：2 个 `boss-01`** | **PASS：1 个有限坐标 Boss，roster 计数同步** |
| `rest-timer`（`:192-204`） | PASS | PASS |
| `victory-gate`（`:206-220`） | PASS | PASS |

证据文件：

- RED：`.planning/phases/03-boss/03-02-production-red.json`；`ok=false`；源码 SHA-256 `34b02c4b7289aaaa0a6db857fda6855b2cf00cacd936323e04d8b2400d3b95b1`。
- GREEN：`.planning/phases/03-boss/03-02-production-green.json`；`ok=true`；8/8 组通过；源码 SHA-256 `db47f9aa6cdee4414bbf6443d92ebf9fe6622fbea0c78a83fbe613253743f64f`。
- 最终 `game.js` 为 349808 bytes；文件哈希与 GREEN 报告中的 `sourceHash` 完全一致。
- `node --check` 通过 `game.js` 与独立驱动；`git diff --check` 无输出。

## 工坊 build 与 playtest

- 构建：Game Studio version **13**，note `03-02 fix summon cap and single wave-eight Boss`。
- `buildId = e9718941348f`；`dist/index.html` 为 **363693 bytes**。
- dist SHA-256：`e9718941348f12fdcb27c13d943a1e6db14788d7d98ffd2b3d43e2f0bdae248a`；其前缀与 buildId 一致。
- 独立 GREEN 驱动同时断言 `sourceIncluded=true`，确认该 dist 内嵌的是上述最终源码，而非旧构建。
- 官方 playtest：桌面 Chrome，960×540，20 秒；`title@1.2s → playing@1.7s`，最终 `playing`；hearts=3；FPS min=40、avg=54；errors=none；工具结论 `All checks passed`。
- playtest 证据目录：`feicheng-shichao/.studio/playtest/run-2027-01-01T14-41-43-581Z/`（title/mid/end/characters 与 game.html）。

## 未解决项与边界

- 本计划范围内的独立生产套件无剩余失败；没有用手写 `phase`、占位 Boss 或 idle 结果替代验收。
- 旧 `03-browser-check.cjs` 仍是旧成员的 WIP，含不可信的 Boss 占位段，本次没有把它列为通过证据，也没有用它的结果覆盖独立 RED/GREEN。
- 20 秒官方 playtest 是构建与运行 smoke，不冒充 8–10 分钟完整人工通关；Boss 专项行为由上述确定性生产状态机套件验收。
