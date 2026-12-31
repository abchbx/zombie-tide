# 01-REVIEW-FIX — WR-01 / WR-02 修复与复审证据

- 日期：2026-12-31
- 执行任务：`task_myb2bnb5g97ivs`
- 审查输入：`01-REVIEW.md`（WR-01、WR-02）
- 基线源码：`197006` bytes，SHA-256 `CB8513FD252E2D991ABB73FB21D025607547DF1AD71485E8EAE0BD80FBF5DCBB`
- 最终源码：`feicheng-shichao/game.js`，`200450` bytes，SHA-256 `B6E8394785701AFF40D2B5709BFF887EC305D30A87DE3F994B786AD21FCDB729`
- 最终官方 build：`69b47daeffe1`
- 机器总门：`01-review-fix-verification.json` → `ok=true`、`failures=[]`，16 个检查组全部通过。

## 1. WR-01：重开未清除触控 pointerId 所有权

### 根因与 RED

重开按钮只调用 `input.reset()`，没有清除 `touchUI.stickPointerId`。旧手指仍按住时，新手指被旧所有权拒绝；旧手指之后释放或系统取消 capture 才会恢复控制。

修复前在 WeChat `844×390` 与 TapTap `852×393` 两个真实 CDP touch 视口复现：

- `WR-01 new finger takes over while old finger remains down`：失败；
- `WR-01 old release cannot erase new ownership`：失败；
- 共 4 条 WR-01 RED，证据：`01-review-mobile-red.json`。

### 最小修复

`feicheng-shichao/game.js:1701-1709` 的 `resetForNewRun(map, phase)`：

1. 保存旧 `touchUI.stickPointerId`；
2. 先将所有权设为 `null`，防止后续输入事件继续写入旧实体；
3. 仅当 `canvas.hasPointerCapture(oldStickPointerId)` 为真时调用 `canvas.releasePointerCapture(oldStickPointerId)`；
4. 再创建新 simulation/camera，并执行 `input.reset()`。

没有新增 listener，也没有新增 rAF。

### GREEN

`01-review-mobile-results.json`：

- 双端 `mobileAssertions=38`、`ok=true`、`failures=[]`、`errors=[]`；
- 旧手指不释放时，新手指立即取得所有权并推动 hero；
- 旧手指 capture 被安全释放，之后旧手指的释放/取消不能清除新手指所有权；
- 既有 start、独立移动、pause/resume、restart、双指取消与键盘降级断言保持通过；
- `01-g10-export-touch-results.json` 的 6 个独立离线触控检查全部通过。

## 2. WR-02：`spawnFacing` 与实际 heading 脱节

### 根因与 RED

地图生成/校验已经给出合法 `spawnFacing`，但 `FixedStepSimulation.reset()` 固定 `hero.heading=-Math.PI/2`，没有消费地图方向字段。

修复前 `01-review-facing-red.json`：`12` 个生成种子全部出现预期朝向与 simulation 实际朝向不一致，`spawnFacingMismatches=12`。

### 最小修复

`feicheng-shichao/game.js:1365-1367`：

- 从 `MapValidator.SECTOR_NAMES` 找到 `map.spawnFacing` 的扇区；
- 设置 `hero.heading = sector >= 0 ? sector * Math.PI / 4 : -Math.PI / 2`；
- 不修改地图生成、布局 seed、方向选择、fallback 或验证阈值。

### GREEN

`01-review-facing-results.json`：

- `spawnFacingSeeds=12`、`spawnFacingMismatches=0`；
- `E/NE/N/NW/W/SW/S/SE` 八个合法映射：`legalFacingMappings=8`、`legalFacingMismatches=0`；
- 缺省字段：`defaultHeadingPreserved=true`；
- 同一组用例已并入完整 `runAll`，不是只存在于 standalone probe。

## 3. 完整回归

证据：`.planning/phases/01-random-city-core/01-kernel-test-results.json`，`suite=all`、`clean=true`、`ok=true`、`failures=[]`、`errors=[]`。

| 指标 | 最终结果 |
|---|---:|
| `testedSeeds` | 10000 |
| `fallbackRate` | 0 |
| `geometryAssertions` | 56 |
| `replaySeeds × replayTicksPerSeed` | 100 × 1200 |
| `replayHashDivergences` | 0 |
| `completedRestarts` | 20 |
| `backgroundCatchupTicks` | 0 |
| `NaNStateCount` | 0 |
| `performanceAssertions` | 16 |
| `instantFpsMin` | 42.37288136663398 |
| `maxFrameMs` | 23.599999994039536 |
| `p95SimMs / p95UpdateMs / p95RenderMs` | 1 / 0.7000000178813934 / 2.5 ms |

一次完整回归在高负载下出现单帧 `538.6ms`；没有放宽 `500ms` 门。独立性能复测通过后重新运行完整 `all`，上表为最终完整报告的真实值。

## 4. 官方 build / playtest / export

最终 `game.js` 的 SHA-256 为 `B6E8394785701AFF40D2B5709BFF887EC305D30A87DE3F994B786AD21FCDB729`；`node --check` 通过。

| 项目 | 最终证据 |
|---|---|
| build | `01-final-build.json`，build `69b47daeffe1` |
| Web | `01-official-playtest.json`；`.studio/playtest/run-2026-12-31T04-40-27-991Z`；`finalPhase=playing`、`errors=[]` |
| WeChat | `01-official-playtest-wechat.json`；`.studio/playtest/run-2026-12-31T04-40-47-920Z`；`finalPhase=playing`、`errors=[]` |
| TapTap | `01-official-playtest-taptap.json`；`.studio/playtest/run-2026-12-31T04-41-07-302Z`；`finalPhase=playing`、`errors=[]`、`iosDualTouchPassed=true` |
| 主 export | `feicheng-shichao/export/phase1-city-core.html` |
| 骨架 export | `feicheng-shichao/export/phase1-skeleton.html` |

`dist/index.html`、两个 export 均为 `214337` bytes，SHA-256 均为 `69B47DAEFFE107463EACCB7782E74E793CD56799BCCF7B3BE3EF75758FE806FE`，build/export id 均为 `69b47daeffe1`，且三份 HTML 都包含最终源码原文。

## 5. 双离线 HTML 验收

- `01-export-test-results.json`：主 export `clean=true`、`ok=true`、`errors=[]`、`externalRequests=[]`、`fpsMin=53`；真实 `r` 重开得到新 layout；`buildCurrent/exportCurrent/buildExportMatch=true`。
- `01-export-skeleton-test-results.json`：骨架 export 同样 `clean=true`、`ok=true`、`errors=[]`、`externalRequests=[]`、`fpsMin=53`；真实 `r` 重开得到新 layout；三项同源标志均为 true。
- `01-g10-export-touch-results.json`：主 export 独立 `file://` 触控 title/start、stick、pause、resume、restart 全部通过。
- 离线重开驱动由固定 500ms 改为等待真实 `layoutSeed` 变化与 `playing`，再采样一个完整 FPS 窗口；游戏验收阈值未改。

## 6. 变更文件与复审入口

- 产品源码：`feicheng-shichao/game.js`
- 回归驱动：`.planning/phases/01-random-city-core/phase1-browser-check.cjs`
- 总证据聚合：`.planning/phases/01-random-city-core/review-fix-verify.cjs`
- 最终机器报告：`.planning/phases/01-random-city-core/01-review-fix-verification.json`
- 本说明：`.planning/phases/01-random-city-core/01-REVIEW-FIX.md`

未修改 `ROADMAP.md`、`REQUIREMENTS.md`、`01-VERIFICATION.md`，未提交 git。正式 combat、score、weapon 等后续玩法不在本次范围内。
