# G-10 — 触控输入与移动 UI（双端横屏体验）

状态：自动验收全绿；小米 13 真机复测待用户。

## 目标（G-10）

手机触屏可完整游玩：左摇杆移动、暂停/继续/重开、竖屏引导横屏、safe-area 避让微信胶囊与刘海；桌面键盘体验零回归。

## 实现（feicheng-shichao/game.js，build 76f5a5d141df，208985 bytes）

1. **InputRouter 摇杆合成**：`stick` 状态（active/x/y）；`setStick(tick,active,x,y)`；`refreshMove(tick)` = 键盘向量 + 摇杆向量，长度 clamp ≤ 1 后 `queueMove(tick,x,y,'combined')`；`clear()`/`reset()` 均清摇杆。
2. **FixedStepSimulation.applyCommand** 新增 `pause`（playing→paused）/`resume`（paused→playing）。
3. **onKeyDown** 受控键表加入 `KeyP`；`phase==='paused' ? resume : pause`。暂停下触控重开按钮/键盘 R 均经 `runController.newRun()` 换图重开（`resetForNewRun(map,'playing')`），title 的 R 保持不启动。
4. **touchUI 模块**：能力检测（ontouchstart / maxTouchPoints / pointer:coarse）+ resize 重检；`readSafeArea()` 读 `env(safe-area-inset-*)`；`layout()` 产出摇杆中心（左下，避让 safe-area）、暂停按钮（右上，避让 safe-area）、开始按钮、暂停面板的继续/重开按钮、横竖屏判定；`hitTest(x,y)` 按相位分发。
5. **指针处理**：`pointerdown` 命中摇杆 → 记 `stickPointerId` + `setPointerCapture` + `setStick(true,0,0)`；`pointermove` 死区 `baseR*0.22`、行程上限 `baseR*0.72`；`pointerup/pointercancel/lostpointercapture` 释放摇杆；`canvas.style.touchAction='none'`；`viewport-fit=cover`；`screen.orientation.lock('landscape')` 尽力而为。`blur/visibilitychange` 清输入含摇杆；`focus` 后 `reset()+clear` 防旧 move 残留。
6. **渲染**：title 触控显示"触摸开始"按钮；playing 绘制摇杆（基圆+按输入向量偏移的帽）与暂停按钮；paused 面板（触控=继续/重开按钮，桌面=P 继续 · R 重开）；竖屏全屏遮罩"请横屏游玩"。
7. **movementSuite** 新增 4 断言（`desktop viewport hides touch ui` / `pause freezes hero and resume restores it` / `stick and keys combine to a clamped vector` / `blended stick vector is exact` / `clear resets stick state`），movementAssertions 29→34。
8. **__phase1Test** 暴露 `touchLayout(safeAreaOverride)` 与 `touchState()`。

## 验证证据（.planning\phases\01-random-city-core\）

| 套件 | 报告 | 关键结果 |
|---|---|---|
| mobile（wechat 844×390 dpr3 / taptap 852×393 dpr2） | 01-mobile-test-results.json | clean=true，mobileAssertions=34，failures=0，errors=0 |
| explorer（桌面回归） | 01-G10-explorer-test-results.json | clean=true，movementAssertions=34，replayDivergences=0，traversalSeconds=46.73，fpsMin=56 |
| generation 64 | 01-G10-generation-test-results.json | clean=true |
| restart 20 | 01-G10-restart-test-results.json | clean=true |
| export | 01-G10-export-test-results.json | clean=true，exportBytes=208985 < 24MiB |
| performance ×3 | 01-performance-test-results-{1,2,3}.json | 三次全 exit 0，fpsMin 全 ≥ 30 |
| seeds 10000 | 01-seeds-test-results.json | clean=true，elapsedMs=213647 < 300000 |
| 官方 playtest | g10-playtest-{web,wechat,taptap}-raw.json | 三平台 finalPhase=playing、errors=0；runDir=.studio\playtest\run-2026-12-31T02-17-34-065Z / 02-17-54-980Z / 02-18-16-368Z；taptap iosDualTouchPassed=true |
| 导出 | 01-export-result.json / 01-final-export.json | phase1-city-core.html 与 phase1-skeleton.html 均 buildId=76f5a5d141df，208985 bytes |
| 导出 HTML 触控流 | 01-g10-export-touch-results.json | ok=true：title→触控开始→playing、摇杆驱动 hero 位移、二指暂停冻结（tick/hero 不变）、继续恢复、暂停→重开新 runSeed；pageErrors=0（g10-export-touch-probe.cjs，经无条件 window.__gameState 缝） |

正名链：01-final-build.json = 76f5a5d141df；旧证据备份为 *.pre-g10。

截图：01-mobile-wechat-{title,paused,playing}.png、01-mobile-taptap-{title,paused,playing}.png、01-mobile-portrait-mask.png、01-g10-export-{title,playing,stick,paused,restart}.png。

UAT 状态：01-UAT.md 已更新为 mobile_retest_pending（build 76f5a5d141df），桌面通过记录保留；01-visual-review.html 增加移动端触控截图 M1–M7 并指向本文档。

## 修复记录

- CDP `Input.dispatchTouchEvent` 事件语义：touchStart/touchMove/touchEnd 只带本事件涉及的**单个点**（touchEnd 带最后位置）；**touchCancel 必须 touchPoints 空数组**。首次实现带全量点导致第一指被意外释放，单点语义修正后暂停/重开级联恢复。
- `focus` 残留注入：blur 时 `clear` 入队的 move(0,0) 在 pending 中被 focus 的 reset 丢弃 → `moveX` 残留 0.8 → hero 自动移动。修复：focus handler 改 `input.reset()+input.clear(simulation.tick+1)`。
- movementSuite `blended stick vector is exact` 断言 bug：KeyD 未释放时合成向量非纯摇杆；测试序列改为先 `key(tick,'KeyD',false)` 再 `setStick`。

## 遗留

- 小米 13 真机复测（用户侧执行）：摇杆跟手度、暂停面板触控、竖屏遮罩、微信胶囊避让。
- playtest 期间 hero 是否真实移动以官方 mid/end 截图为准（finalPhase=playing + errors=0 已验）。
