# Phase 3 / 03-02：BLOCKED，修复未验收

## 结果与范围

本文件是交接，不是验收报告。**当前实现不得标为 8 波通关、Boss 成功或 Phase 3 完成。**
亲测浏览器里的首个冲锋 Active tick 会丢失坐标；一次最小字段修复已写入产品源码并重新经工坊构建，**复现仍失败**。
停止编辑和再启动浏览器，交由下一成员定位。没有修改几何内核。竞态/别的故障可能仍存在，只能据此报告实测，不将其归因。

## 可靠的 RED 证据（原始构建）

| 项目 | 实测 |
|---|---|
| 原始源码 SHA-256 | `c527a16e17cd54df8214e7a11eb5552e157bf8446f1e851389418990d7dea6b6` |
| 原始入口 | 官方单文件构建，Chrome headless，`#test` 下的只读测试入口，`makeWaveSim({runSeed:0})` |
| 准备 | 第八波（索引 7），清空敌群；正常的 `spawnBoss(s)` 返回 boss；`placeBoss(s,{abilityIndex:0,cooldownRemaining:0})` 进入 idle；不修改几何，不跳过 `tick` |
| 警告 | tick 65 播报 `ticksRemaining:2`，tick 66 播报 `1`，tick 67 变为 `active`。70 FPS 下步长 `10.333333333333334`、`dy=0`、`dirX=1`、`dirY=0`、半径 `52` |
| 原构建复现 | `03-charge-before-result.json`：tick 67，x/y 非 finite，`vx/vy/chargeTravelled=0`，**无 JS 异常** |
| 原始浏览器测试失败 | `03-boss-test-results.json`：`TypeError: GeometryService expects finite x/y/delta and a non-negative finite radius`，来源 `stepBoss`；该文件是旧测试草稿的直接失败，不是完整通过结果 |

- 首次失败后 `bossSnapshot(s)` 的 x/y 是 undefined；但该 API 在 `game.js:5517-5526` 本身**就没有输出 x/y/prevX/prevY**，不能把快照缺失当数字变成 undefined 的证明。
- 后来以 `s.boss.x/y` 原字段和 `03-charge-repair-check.cjs` 的 raw 读取直接验证了失败；`03-contact-before.json` 的 `preAssertionFailed:true` 是冻结快照缺字段引起的早退，**不是几何调用异常**。该诊断脚本已不是主验收；以 `03-charge-before-result.json` 与独立 Chrome 复现、源码 trace 为准。

## 当前 WIP 修复

- 原问题位置：当时的 `feicheng-shichao/game.js:2563` 向 `GeometryService.sweepCircle(...)` 返回的 `contact.contacts[0]` 读取了 `localT`，与真实返回契约未对上。`game.js:354` 构造每个 contact 时存在 `localT`；`game.js:363` 构造外层返回对象，并不缺这个字段。需要现场记录实际接触对象和实际路径，不能再假定字段名就是唯一原因。
- 已改到 `feicheng-shichao/game.js:2563-2564`：仅在数组有 contact 时取 `hitT`，否则为 0，x/y 使用 `hitT`。只改了这两行，未改 GeometryService。计算使用同一步的 dx/dy，未加另一套物理。
- 当前产品源码 SHA-256：`34b02c4b7289aaaa0a6db857fda6855b2cf00cacd936323e04d8b2400d3b95b1`。当前离线 `dist/index.html` 已包含同一份源码，SHA-256 `05fe18f7965be6b2d3a3671f9b2d24798cda5d3ab2daed5d2ef522ea434ccdc37`，官方构建 ID `05fe18f7965b`、362935 字节；`sourceIncluded:true`。
- **修复后重跑仍失败**：`03-charge-repair-result.json`，同样 tick 67 / `active`，`s.boss.x/y` 仍非 finite，`chargeTravelled=0`，x/y 迁移未发生。导出确实含新代码，所以不能报成构建过期或已通过。源码在写坐标时用正常分母；现在必须沿真实执行路径追到第一次赋值及返回，而不是再改一个不相关的字段。
- 没有有效绿色回归；`03-charge-after`/完整 Boss suite 均不可宣称通过。只有一个官方构建与局部复现，没有独立完整通关/双端/性能验收。

## 未完成与接手顺序

1. 先保存修复态数值与完整错误/异常边界，检查 `s.boss` 存取器、状态校验/回滚及 `stepBoss`→`FixedStepSimulation.step`，确定是什么在读回时改变 x/y；核实 GeometryService 返回的 contact 原始值而非猜。
2. 修实际路径后，用原 seed、原 tick 67 复现和原 `03-browser-check.cjs --suite boss` 八组为准。现主脚本目前**语法不通过**（Unexpected token ';'，`wave-spawn` 附近；见该文件的压缩拼接行），已有若干测试夹具也需重新确认，不把旧/自编报告当中性证据。
3. 仅为通过而改生产逻辑不算验收；不得把 idle 当越界失败、或从空响应得出几何失效。几何输入检查不得被删去以求变绿。
4. 完整验收前保留 WIP 标记；不要把当前的 `03-boss-test-results.json` 字段写成最新构建的通过报告，它不是本次 WIP 的结果文件。重跑必须记录当前 SHA 与构建 ID。

## 已核对的工作区与文件

- 产品 `feicheng-shichao/game.js` 对 HEAD `3113104` 的 diff 共 388 行变更：366 插入、22 删除（包含本任务已有实现和两条 WIP 改动）。`git diff --check` 无输出。官方 HTML 和 `assets/ASSETS.json` 为构建生成改动；不能把它们当产品独立实现或验收。
- 主产品之外有大量已落盘的诊断脚本、失败结果、临时输出。**仅有下列文件是本交接的再跑依据，其余为探索/旧草稿，勿入最终握手**：

  - `.planning/phases/03-boss/03-charge-repair-check.cjs` 与 `03-charge-before-result.json` / `03-charge-repair-result.json`：原字段读取与修复版 WIP 失败的直接复现。
  - `.planning/phases/03-boss/03-contact.cjs`、`03-contact-before.json`、`03-contact-result.json`、`03-repro-result.json`：保留首次失败的轨迹和警告时序；注意部分快照有缺字段限制。
  - `.planning/phases/03-boss/03-boss-test-results.json`：原官方导出上的失败堆栈，已有源码 hash；不是逐项成功记录。
  - `.planning/phases/03-boss/03-build-result.json`：当前官方工坊构建回执和当前 HTML 信息。
  - `.planning/phases/03-boss/03-browser-check.cjs`：原有的主检查驱动；有未修语法错误和早先写入的驱动改动，本次不认它已执行或通过。

  `03-boss-suite.cjs`、`03-run-boss.cjs`、`03-boss-live.cjs`、`03-boss-part.cjs`、`03-boss-repair*` 等旧驱动、自测结果、打印文本、试修脚本不等价于主检查；其中可能有过时的 assumptions，不要延续它们的长跑。

## 交接纪律

保留现存的全部源码/证据 diff，不重写历史、不删生成物以外的未知改动；暂不认任何 Stage 3 验收。源码与主测试不是坏到要重置：已经有可用实现，但核心失败仍未解决。Lead 已要求独立成员接管；继续前检查这一文件所列的当前失败，而不是从本轮重复收集旧信息。
