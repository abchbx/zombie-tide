# 04-01-SUMMARY — Phase 4 单一来源 HUD / 设置与纪录存储 / 浏览器驱动

## 交付物

| 交付 | 位置 | 状态 |
| --- | --- | --- |
| 单一来源 HUD 模型 | `feicheng-shichao/game.js` `HudModel.snapshot(state)`（行 1987 起） | 完成 |
| 新 HUD 绘制（字号/对比度/触控命中区） | `renderHud()`（行 2310 起）、`drawRecordsBlock()` | 完成 |
| SettingsStore / RecordsStore | 行 2105 / 2182（键 `fcsc.settings.v1`、`fcsc.records.v1`） | 完成 |
| 浏览器驱动 | `.planning/phases/04-audio-ui-pause-records/phase4-browser-check.cjs` | 完成 |
| 报告 | `reports/phase4-red.json`（RED）、`reports/phase4-green.json`（GREEN） | 完成 |

## 改动行号（feicheng-shichao/game.js，LF 规范化后）

- 1373–1374：`reset()` 新增 `this.combat = { maxHp:100, ammo:30, ammoReserve:90, wave:1, waveTotal:8, kills:0 }` 与 `this.elapsedTicks = 0`
- 1375/1397：`pauseReason` 初始化为 `null`，resume 时清回 `null`
- 1392：`applyCommand('pause')` 记录 `pauseReason = reason === 'auto' ? 'auto' : 'manual'`
- 1403：restart 前 `recordRunBoundary(this, 'restart')`（手动重开是唯一运行边界）
- 1488/1491–1492：`InputRouter.canonical/queue` 扩展 `reason` 字段
- 1562/1744：`touchUI.cachedLayout`；1574/1578：`currentLayout()`（hitTest 与绘制共用缓存布局）
- 1987 起：`HudModel`（8 字段）、`SettingsStore`、`RecordsStore`、`storageProbe`/`probeLocalStorage`/`storageGet`/`storageSet`
- 2295–2305：`lastRecordedRunKey` 去重 + `recordRunBoundary`
- 2310–2470：重写 `renderHud()`（HUD_COLORS、字号下限 16/18、WCAG 实测色板、存储降级提示、触控/桌面双路径只读 `snap`）
- 2599：`RecordsStore.view(waveTotal)` 空态文案
- 4072–4122：`window.__phase4Test` 测试桥（projection / auditHud / contrastReport / componentContrast / touchMetrics / storageProbeState / forcePause / resumeForTest）
- 4216：`KeyM` 经 `SettingsStore.save({ muted })` 持久化
- 4233–4249：`pauseFor('auto')` 单一自动暂停入口（blur / visibilitychange），focus 不自动恢复
- 4266：触控暂停钮 reason `manual`

## 校验哈希

- 源码 SHA-256（`feicheng-shichao/game.js`）：`6a7db6f2d369d20fcc744a4c94f8279d78754453d45de0b71c69d837bbecbdf2`
- dist SHA-256（`feicheng-shichao/dist/index.html`）：`c3241c22b230d21fd35c1db4d43e74c8b0abbc38daae21ce29631284da3bb434`
- buildId：`c3241c22b230`（工坊构建，非手写拼接；`sourceIncluded.inline sha256 matches source` = true）

## 实测结果

| 套件 | ok | 关键实测值 |
| --- | --- | --- |
| bridge | true | 顶层 13 字段、hud 8 字段、records 4 字段、settings 4 字段全部命中 |
| hud-model | true | 快照 `{hp:100,maxHp:100,ammo:30,ammoReserve:90,wave:1,waveTotal:8,kills:0,elapsedSec:0}`；审计帧值与实时快照一致；每帧 snapshot 调用增量 = 1；texts=15 |
| contrast-spec | true | 桌面 minFont=16px（mode=desktop）；全部文本样本 minRatio ≥ 4.5:1；组件对比度 ≥ 3:1 |
| touch-hit | true | 390×844 触控上下文 minFont=18px；start/pause/resume/restart 命中区均 ≥ 44×44 CSS px |
| storage-records | true | 两键 reload 往返；records 更新 Math.max 语义（7/3/61 → 12/5/90）；localStorage 抛错时 storageAvailable=false、可见提示、无异常抛出 |
| pause-bridge | true | manual/auto reason 透传至 simulation 与 gameState；resume 清空 |

- `node --check feicheng-shichao/game.js`：通过
- `git diff --check -- feicheng-shichao/game.js`：无输出（干净；dist/index.html 的尾随空白为工坊既有产物，未提交 dist/）
- RED 基线（HEAD 源码 + 工坊构建）：6 套件全部 `window.__phase4Test` 超时失败，`ok:false`，退出码 1 —— 驱动真实捕获缺失
- GREEN（修复后）：`ok:true`，退出码 0

## 剩余失败及原因

无。RED→GREEN 全部通过。后续阶段注意项：
- `frame()` 主循环在 paused 时仍 `simulation.step(pending)`，04-03 需按 pauseReason 决定是否冻结（本切片不做，避免影响既有 phase1/2/3 测试）
- `forcePause` 在 title 阶段无效（pause 仅 playing→paused），驱动已先按 Enter 进入对局
- GAME.muted 与 SettingsStore.muted 现由 KeyM 单一路径同步；04-02 音频解锁后需把 `muted` 读取点统一为 `SettingsStore.get().muted`
