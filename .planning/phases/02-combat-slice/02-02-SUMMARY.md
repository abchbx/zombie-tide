# 02-02 SUMMARY — 输入触控、停火换弹与同源状态

**结论（本任务组）：全部已执行，真实通过。** `--suite input` 三组 `reload-pause 17/17`、`parity-mobile 101/101`、`autoplay 46/46`（合计 164/164，page error 0、外部请求 0、`buildCurrent=true`）；旧套件 `combat`（5/5，fixture 63/63）与 `regression`（Phase1 130 断言，`replayHashDivergences=0`，`NaNStateCount=0`）在同一 build 上回归通过。**完整 Phase2 未完成**：02-03 的官方三端 playtest、官方 export/file:// smoke、性能与 G-12/G-13 未在本任务组执行（见文末矩阵）。

## 1. 实际指纹（真实读取，2027-01-01）

| 项 | 值 |
|---|---|
| 分支 / worktree | `feat/phase2-combat` @ `D:\Personal\game\.worktrees\phase2-combat` |
| 基线提交 | `5f8a755`（phase2 combat slice 基线） |
| `feicheng-shichao/game.js` | 278120 bytes，LF 规范化 SHA-256 `937ba96b86137207d8f1834b032811da11e2af5d3dbae18a60c507200dcdec28` |
| `feicheng-shichao/dist/index.html` | 292197 bytes，内联脚本段 SHA-256 `39ecd7b2907de0ebc5624c9b25d33fdfe919821815258a7b160989a205b685fd` |
| 官方 build | `game_studio_build`（经 `.planning/phases/02-combat-slice/phase2-studio-call.cjs`）→ buildId `39ecd7b2907d`，`feicheng-shichao/.studio/state.json` `build.builtAt=2026-12-31T23:27:23.932Z`，`buildCurrent=true` |
| 驱动 | `.planning/phases/02-combat-slice/phase2-browser-check.cjs`（818 行；新增 `--suite input --group reload-pause|parity-mobile|autoplay`，旧 `--suite combat --group combat|regression` 保持原行为） |
| 输入套件报告 | `.planning/phases/02-combat-slice/02-input-test-results.json`（suite=input，ok=true，remainingGroups=[]） |
| 环境 | Chrome channel `chrome` headless（Playwright Core 1.64.1），CDP `Input.dispatchTouchEvent` / `Input.dispatchMouseEvent` |

重跑命令（worktree 内）：

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
$exe='D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe'
foreach($g in 'reload-pause','parity-mobile','autoplay'){ & $exe .planning/phases/02-combat-slice/phase2-browser-check.cjs --suite input --project feicheng-shichao --report .planning/phases/02-combat-slice/02-input-test-results.json --group $g }
& $exe .planning/phases/02-combat-slice/phase2-browser-check.cjs --suite combat --project feicheng-shichao --report .planning/phases/02-combat-slice/02-combat-test-results.json --group combat
& $exe .planning/phases/02-combat-slice/phase2-browser-check.cjs --suite combat --project feicheng-shichao --report .planning/phases/02-combat-slice/02-combat-test-results.json --group regression
```

## 2. 生产变更（game.js，相对 5f8a755）

- **`runInputParity(options)`**（`#test` 内 `__phase2Test` 暴露；普通 URL 为 `undefined`）：有界校验 canonical prefix（tick 1..3600、action ∈ move/start/pause/resume/restart、|a|,|b|<=1、seq 安全整数），`rebase` 把任意采集历史映射到 tick 1 起；同一 seed/map 在 `zero/30/60/120Hz` 四个调度与 `desktop-960x540 / wechat-844x390 / taptap-852x393` 三个视口上运行，记录每 30 tick 检查点，比较**完整 float64 `combatHash`**（含 hero/enemies/hp/projectiles/ammo/reload/shots/hits/kills/legalTarget/rejections），不是仅 hero x/y。返回 `perSchedule[hz].{finalHash,tick,checkpoints,checkpointHashes}`、`perViewport[vp].{finalHash,matchesCanonical}`、`finalSummary`、`weapons`。
- **`combatFixtureRunner`**：新增 tick 级 trace `tickTrace`（fixture 恢复到 281 tick 精确边界），新增 V-PAUSE（开火冷却/飞行弹体/换弹计时在暂停中冻结，恢复不补帧）、V-FIRE（`shotSeq=0x7fffffff` 溢出拒绝，`ammo=Infinity` 非有限拒绝，无副作用）、V-RELOAD（1000 tick：`ammo===24-(shots%24)`、仅 24 倍数换弹、`reloadCount===floor(shots/24)`、后备无限）、V-BOUNDARY 等；总数由 50 增至 **63**。
- **停火/换弹权威链 `advanceCombat`** 已在基线具备并在本轮经 fixture 证明：仅 `playing` 推进；换弹先于开火（剩余 96→…→0 的下一 tick 恢复 24 并允许同 tick 开火，快照 ammo 23 或 24）；无目标/范围外/无 LOS 不开枪不扣弹；预检（有限、容量、重复、溢出）在提交前完成，拒绝计数 `capacity/nonfinite/duplicate/overflow`。
- **`__autoplay`**：只读仿真（hero/enemies/navigation BFS 路线与 parent 链）；标题只 `input.queue(tick+1,'start')`，游玩只 `input.queueMove(tick+1,dir.x,dir.y,'autoplay')`；无可达且仍有存活敌 → `violation('no-reachable-target')` 并计 `autoplayCommandViolations`；**清场（livingCount===0）改为正常终态直接返回**（此前会误记 violation，真实复测 0→2 的计数由此修复）；不写 hero/enemy/hp/ammo/shotSeq/weapon clock，不调用射击提交。驱动源码守卫扫描可执行体（剥注释后）证实：`queueMove` 调用点 1、`queue(...'start')` 1、其它 queue 0、所有禁止正则零命中。
- **触控/键盘输入生命周期（`touchUI` + 事件）**：`resize()` 中新增布局转换守卫——布局变为 portrait/unsupported 时 `clearInput()`（清 owner、向量、held）；`drawLegalTargetRing` 在 `suspended || document.hidden` 时不再画目标环；`hitTest` 只认 owner 的 `pointerId`（第二指在摇杆区只记 `down:<pid>`、不抢 owner/向量）；mouse 在游玩/暂停永不 setStick（标题主键点击只 `mouse-title-start`）；`pointerup/pointercancel/lostpointercapture` 仅 owner 清向量并释放 capture；`blur/visibilitychange hidden` 清 held/stick/owner 并冻结（无隐藏计时/隐藏射击）；`resetForNewRun/restart` 走 `restart-owner-release` 清旧 owner；暂停面板 restart 仅走单一 `resetForNewRun`。
- **状态视图与真实 HUD**：补全 UI-SPEC copydeck（`24 发弹匣 · 无限后备弹药 · 单一训练僵尸` 等）；全部 Canvas 文案统一 `system-ui, "Microsoft YaHei", "PingFang SC", sans-serif`；`layout.hint` 触控按 `cssH-safe.bottom-48`；`api.statusNode()` 返回 `{text, role:'status', live:'polite', atomic:'true'}`；HUD 换弹文案 `弹匣 0 / 24 · 换弹 X.X 秒 · 后备 ∞`、进度条 `(96-remaining)/96`（x=hud.x+16,y=hud.y+88,w328,h4）、离屏 `role=status aria-live=polite aria-atomic=true` 只公告换弹开始/完成/暂停/继续；标题/暂停/竖屏遮罩/空间不足遮罩与 cap 计数 `displayCount`（alive 999+、shots/hits/kills 999999+，`#test` 下 `api.displayCount` 只读暴露）。
- **测试 API 隔离**：`api.runInputParity/runCombatFixtures/combatSnapshot/runCombatFixtures 等仅 `location.hash==='#test'` 挂到 `window.__phase2Test/__phase1Test`；普通 URL（无 hash）实测：`__phase2Test/__phase1Test/runInputParity/runCombatFixtures/combatSnapshot` 均为 `'undefined'`，仅 `__gameState/__autoplay` 为 function。

## 3. 真实断言与覆盖

### 3.1 `--group reload-pause`：17/17 通过（含 63/63 fixture，0 失败）

| 断言 | 结果 |
|---|---|
| `runCombatFixtures().ok`，63 结果全 pass | 通过（V-FIRE 12、V-RELOAD 17、V-PAUSE 12、V-BOUNDARY 4、V-PROJECTILE 7、V-RANGE 3、V-LOS 3、V-TARGET 2、V-REPLAY 2、V-DEATH 1） |
| `tickTrace` 长度 281，逐 tick 校验 | 通过 |
| 24 发在 `playingTick=185` 打出（shots 1,9,…,177,185）；快照 tick185 `{shots:24,ammo:0,reloading:true,remaining:96,nextFire:193}` | 通过 |
| tick186 `{remaining:95}`，…，tick280 `{remaining:1}`，期间 shots 恒 24、ammo 恒 0、reloading 恒 true（95 个静默 tick） | 通过 |
| tick281 先恢复再同 tick 开火：`{shots:25,ammo:23,reloading:false,remaining:0,nextFire:289}` | 通过 |
| 全 281 tick 汇总 `shots:92,hits:92,kills:0,ammo:4,reloadCount:3,reserveAmmoInfinite:true` | 通过 |
| 开火冷却/在途弹体/换弹计时在 pause 期间冻结，resume 后只推进 1 tick 不补帧（V-PAUSE 12 项含 397 tick 暂停换弹） | 通过 |
| 满池/非有限/重复/溢出预检拒绝零副作用（V-FIRE 溢出 + 非有限） | 通过 |
| 暂停/无目标不扣弹、换弹无目标仍推进、无重复触发 | 通过（V-PAUSE/V-RELOAD/V-TARGET） |
| HUD `hudModel` 精确镜像 host 字段（exact ammo/shots/hits/kills/reloading/reloadTicksRemaining） | 通过 |
| 普通 URL 无测试 API（`productionGate`） | 通过 |

### 3.2 `--group parity-mobile`：101/101 通过

- **布局公式与独立不变量**：960×540 touch:false、844×390 touch:true、852×393 touch:true 三端全部符合 UI-SPEC（WeChat stick center (90.4,299.6) R62.4 acquire 90.4；start (422,334)；pause (796,48)；TapTap (90.88,302.12)/(426,337)/(804,48)）；`touchLayout({top:20,right:30,bottom:21,left:24})` 实测 `hud(40,36,360,96)`、`hint(262,321)`、pause(766,68)，0 不变量失败。
- **真实键盘采集（960×540）**：Enter → 真实 `KeyD/KeyW/Arrow` 按住/松开/对角（归一化 √2/2）；真实鼠标按下+拖动摇杆区不产生 owner/vector（仅标题 `mouse-title-start:1`）；暂停面板真实鼠标点击 resume/restart；`blur` 时 held 键清向量、排入 `(0,0)` 释放命令、冻结 260ms；`hidden` 注入后键被忽略并冻结；ResizeObserver/窗口变化触发布局检查通过。
- **真实 CDP 触控（WeChat 844×390、TapTap 852×393）**：`Input.dispatchTouchEvent` 真实 tap 开始（非合成调用）；真实 `touchStart/touchMove` 轴、对角（`(0.70710678,0.70710678)`）、滑出捕获（移到摇杆半径外仍保持 capture 并更新向量）；第二指落下只新增 `down:<newPid>`、不抢 owner/capture/向量；抬起第二指不影响；owner 抬起清 `stickPointerId=null`、向量 0、capture 释放；`touchCancel` → `cancel/cancel-owner/lostcapture` 全清；`releasePointerCapture + lostpointercapture` 事件 → `lostcapture-owner` 清；暂停/恢复真实按钮；暂停中 start→restart 换新 seed、owner 清（日志 `restart-owner-release:15`）；竖屏 390×844 画 `请横屏游玩`/`旋转设备至横向以获得完整视野` 且 CDP tap 不能开始；500×300 画 `可用空间不足 · 请横屏并扩大浏览器窗口`（`reasons:['viewport-below-640x360']`）且 tap 不能拿 owner，恢复 844×390 后正常。
- **同源 canonical parity（本组核心）**：取 **真实桌面 autoplay** 的完整命令历史（`__autoplay` 真实驱动走位→射击→清场，非手写空转 fixture），真实按 P 暂停后采集：`seed=3321000816`, `ticks=1545`, `commands=53`（含 `tick1 start`、52 条 move/…、末条 `tick1545 pause`）；`runInputParity` 在 zero/30/60/120Hz 四调度各 **52 个检查点**、三个视口全部同一完整 float64 哈希 `6d899fd8e26a0dc4`，等于暂停现场 `replayHash`；`finalSummary {shots:24,hits:24,kills:6,ammo:0,reloading:true,reloadTicksRemaining:88}`；`hashKind='full-float64-combatHash'`，`hashIncludes=[hero,enemies,hp,projectiles,ammo,reload,shots,hits,kills,legalTarget,rejections]`；`weapons {speed:900,damage:25,fireIntervalTicks:8,magazine:24,reloadTicks:96,heroHp:100}`。TapTap 页面回放同一前缀同哈希。WeChat 与 TapTap 各自真实触控前缀也在本页回放等于自家现场 `replayHash`（`wechatOwnReplay.ok/taptapOwnReplay.ok=true`）。
- **真实换弹 HUD/无障碍**：在 WeChat 页真实 `__autoplay` 运行至真实换弹帧（tick1336 shots24 ammo0 remaining90）：`ammoLine='弹匣 0 / 24 · 换弹 1.5 秒 · 后备 ∞'`、`reloadProgress=0.0625`、画出的多条同格式倒计时（1.5/1.4/1.3 秒）落在剩余 tick 区间；进度条真实绘制 `x=32,y=104,h=4,w=328*progress`（30.75→…→51.25，逐帧单调增）；`statusNode={text:'开始换弹，弹匣 0 发，后备弹药无限。',role:'status',live:'polite',atomic:'true'}`；完成帧（tick 1433 shots 25 ammo 23，eloadHud.completion）`reloading=false`、`ammo===24-(shots-24n)` 守恒、`reloadCount>=1`、`statusNode.text='换弹完成，弹匣 24 发。'`、公告序列以 `开始换弹…`、`换弹完成…` 结尾。
- **文案与字体**：通过 Canvas `fillText` 钩子读取真实绘制（非模型自报）：标题/游玩/暂停/换弹/清场/竖屏/小屏各态文案齐全且每条使用 CJK+system-ui 字体栈；对比度在早期量测记录（全部 ≥4.5；见 3.4 限界）。

### 3.3 `--group autoplay`：46/46 通过（三端真实输入驱动）

| 端 | 启动方式 | seed | tick | shots | hits | kills | 末弹匣 | reloadCount | 位移(px) | 违规 | canonical 哈希 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| desktop 960×540 touch:false | 真实键盘 `Enter` | 2824919193 | 1206 | 30 | 24 | 6 | 18 | 1 | 1523.9 | 0 | `c08d244aaf5045b6` |
| WeChat 844×390 touch:true | CDP touch tap (422,334) title→playing | 3693833048 | 1893 | 38 | 24 | 6 | 10 | 1 | 3553.8 | 0 | `c08d244aaf5045b6` |
| TapTap 852×393 touch:true | CDP touch tap (426,337) title→playing | 1651517817 | 1525 | 37 | 24 | 6 | 11 | 1 | 2756.4 | 0 | `c08d244aaf5045b6` |

- 每端真实换弹帧：desktop tick1078 shots24 ammo0 remaining87 → 完成 tick1168 shots25 ammo23；WeChat tick1694 shots24 ammo0 remaining95 → 完成 tick1790 shots25 ammo23；TapTap tick1333 shots24 ammo0 remaining94 → 完成 tick1430 shots25 ammo23。aria 严格 `开始换弹，弹匣 0 发，后备弹药无限。` → `换弹完成，弹匣 24 发。`。
- 每端采集自 `__autoplay` 轮询（55ms 周期）的真实 trace（desktop 287 / WeChat 466 / TapTap 376 样本）；结束态 `phase=playing`、全 6 敌 alive=false、`hud.exact` 与 host 镜像一致、`statsLine` 形如 `敌人 0 · 射击 30 · 命中 24 · 击杀 6`、`status='训练目标已清除 · 可继续移动或重开训练'`；`autoplayCommandViolations=0`；`history` 只含 1 条 tick1 `start` + 纯 move 且每向量 |v|≈1 或 0。
- **三端同前缀同哈希**：以 desktop 这局的真实 autoplay 命令历史为 canonical 真前缀（`seed=2824919193, ticks=1206, 132 条命令, finalSummary {shots:30,hits:24,kills:6,ammo:18}`），WeChat 与 TapTap 页面用同 seed/ticks 回放该前缀 → `c08d244aaf5045b6` 与 desktop 现场 `replayHash` 相同；`weapons` 三端一致。捕获历史在本页 `runInputParity` 四调度/三视口全部等于现场哈希。
- **源码守卫**：可执行体仅 1 处 `input.queueMove(...'autoplay')` 与 1 处标题 `input.queue(tick+1,'start')`，无其它 queue、无 hero/enemy/hp/ammo/shotSeq/weapon clock/step/acquireTarget/teleport 写入。
- **截图（每端 4 张，真实写入非空，合计 12 张）**：`.planning/phases/02-combat-slice/phase2-input-<viewport>-{title,firing,reload,all-cleared}.png`（desktop 38079/25063/28572/28659 B；wechat 27883/30414/33943/34584 B；taptap 28766/33434/37108/35487 B）。截图文件为未跟踪证据（未纳入本次白名单提交）。

### 3.4 UI-SPEC 8 项 considerations 覆盖与限界

| 项 | 覆盖证据 |
|---|---|
| Empty（无目标/清场） | 真实 autoplay 结束态 `status='训练目标已清除…'` 绘制并进入截图；游玩无 LOS 时 `hudModel.status='无可见目标 · 移动寻找射界'`，`legalTargetId=null` 且 0 射击（V-TARGET/V-LOS） |
| Loading | N/A — 同步单脚本、零网络（external=0 实测），合理缺省 |
| Error（portrait / 空间不足） | 本组实测竖屏遮罩与 500×300 unsupported 遮罩文案+阻止输入 |
| Populated | HUD 精确 host 字段：弹匣/射击/命中/击杀/敌人计数逐帧绘制钩子核对（reloadHud + finalHud） |
| Partial reload/target lost/active loss | 真实换弹帧 HUD 文案+进度条+aria；`blur/hidden/restart` 清向量/owner/held 并要求 fresh pointerdown/keydown |
| Zero/one/many | 同一固定面板中文 copydeck；alive 6→…→0、shots 0→38、hits 0→24 覆盖零/一/多 |
| Overflow | `displayCount` 封顶（alive 999+、shots/hits/kills 999999+）只读验证（`#test`）；**限界**：早期字体量测显示最坏溢出 stats 行自然宽 377.5px > 可用 328px，生产以 `maxWidth` 压缩绘制（不截断、不隐藏），未做额外视觉优化 |
| Long text | 全 Canvas 文案统一 CJK 系统字体栈（钩子核对 font.family）；对比度干系在早期 `_probe-metrics.cjs` 实测最低 5.04（#e26d5a）≥4.5；**限界**：仅 Chromium headless + Windows 字体栈实测，其他 OS 字体回退未验 |
| 其他 4 项 N/A | Disabled（无异步 pending）、Read-only form（HUD 非表单）、Reduced motion/volume（Phase2 未新增 shake/blink/audio）、Destructive restart（可弃训练态、仅暂停面板显式动作、无定时 modal）理由充分 |

## 4. 真实失败记录与本轮修正（未放宽任何断言）

1. **`__autoplay` 清场误记违规**（生产缺陷，已真实修复）：清场后再调 `__autoplay` 记 `no-reachable-target`，viol 0→2。修为 `livingCount===0` 正常返回，守卫与三端 autoplay `viol=0` 证明。
2. **驱动时序竞态（测试侧，非生产缺陷）**：(a) 键盘按住时断言 `input.stick.active` 为真——键盘走 `heldCodes` 不写 `stick`，改为断言 held 键已排 `(1,0)` 命令+blur 后 `stick` 为 0+排入 `(0,0)` 释放；(b) 第二指落摇杆区误期望 `ignored-second-pointer` 日志，实际 `hitTest` 返回 null 仅记 `down:<pid>`，改为断言 owner/capture/向量不变且新日志仅该条；(c) 合成 `lostpointercapture` 在 headless 不自动触发，改为 `canvas.releasePointerCapture(pid)` 核对 `hasPointerCapture` 转 false 后派发真实 `PointerEvent('lostpointercapture')` 走 canvas 真实监听；(d) 固定 140ms 抓帧在首帧建世界缓存时可能 0 绘制，改为 `waitForFunction(__drawLog.length>0)` 再等 140ms；(e) 实时换弹完成判定原要求 `shots>reloadSeen.shots` 且 `ammo<24`，在“最后一敌已在换弹中死亡、恢复后未再开火（ammo=24）”时假失败，改为按弹匣守恒律 `ammo===24-(shots-24n)`、`remaining=0`、`reloadCount` 同轮、aria 完成文本、公告序列终两项严格匹配；(f) 实时换弹帧文字与快照跨帧（绘制到 1.3 秒而快照 remaining=90→1.5 秒），改为逐条倒计时文本落在 `[sAfterDraw.remaining/60, rs.remaining/60]` 区间；(g) 源码守卫把注释里的 “never teleporting” 误判为写入——改为剥注释后扫描可执行体、按精确正则核对禁止写入与 queue 调用点。
3. **真实解析失败/超时（已按原因修复）**：WeChat 首轮 autoplay 在 75s 上限超时（reloadDone 条件缺陷，见 2(e)），修复后三端均在驱动 75s 上限内清场（tick 1206/1893/1525）；`runInputParity` 对 tick>3600 报 `ticks must be finite and within 1..3600`，属显式有界约束（真实完成局 tick 均 <2000），作为限界记录，未放宽上限。

## 5. 旧套件回归（同一 build `39ecd7b2907d`）

- `--suite combat --group combat`：ok=true，5/5（`production/no-test-api`、`production/real-roster`、`production/keyboard-move`、`isolated/combat`、`isolated/mobile-touch`），isolated combat fixture 63/63，旧 10 步触控全过，errors=0/external=0。
- `--suite combat --group regression`：ok=true，6/6 cases；`phase1.result.assertionCount=130`（geometry 56、movement 34、spawnFacing/spawn 断言均在），`replayHashDivergences=0`，`NaNStateCount=0`。
- 报告写入临时文件 `_final-combat.json` / `_final-regression.json`（未跟踪，未入提交），未覆盖既有 `02-combat-test-results.json`。

## 6. 限界（如实声明）

- 触控为 **Chrome headless 的 CDP `Input.dispatchTouchEvent` 真实事件**（hasTouch/isMobile/pointer:coarse），不是真机/原生小程序/原生 App；WeChat/TapTap 仅是 844×390、852×393 视口+touch 预设，名称不代表平台容器已测。
- autoplay 依赖真实物理与随机 seed：本轮三端各清场一次，tick 1206–1893（≈14–26s 墙钟）；不同 seed 的走位时长与末弹匣不同，属真实现象非确定性断言。
- 实时换弹 HUD 证据在 WeChat 单端抓帧（desktop/TapTap 由 autoplay 组补齐换弹文本+aria+截图）；两处实时采样的 tick/弹匣值不同局不同 seed，报告各自记录。
- 对比度/字体量测来自早期一次性探针记录的数值，未写入本次 `02-input-test-results.json`（该报告只含本轮实测断言）；字体回退非 Windows 未验。
- `runInputParity` ticks 上限 3600、commands 逐条校验（action 白名单/rebase）；不覆盖镜头/DPR/HUD 呈现，仅比较仿真权威状态（按 PLAN 定义）。
- 清场/暂停遮罩在 portrait/unsupported 下只验证“阻止输入+清向量/owner”，未验证屏幕阅读器在真机 VoiceOver/TalkBack 的播报时机。

## 7. 尚未完成的 02-03 矩阵（留给 Lead 继续）

| 项 | 状态 |
|---|---|
| `__phase2Test.runAll(options)` 聚合（combat+input+autoplay+geometry/map/replay/restart/performance 统一非零断言、ok、firstFailure） | 未做（当前 `runAll` 仍是 Phase1 回归入口；本轮由驱动分别调三组） |
| V-REGRESSION 全量重跑：Phase1 map 10,000 seeds（含 fallback witnesses）、geometry 五组、100×1200 replay、20 restarts、固定 12345→43671 布局、fixedHz60/单 listener+rAF/background dt=0 | 未做（本轮仅跑既有 `runPhase1Regression` 130 断言） |
| V-PERF：100 normal+20 heavy+50 QueueProjectile 压力、5s warmup+10s sample×3、真实 nav/LOS/cast；六真实 trainee+正式弹体性能 | 未做 |
| G-12 TapTap 852×393 touch 15s 当前 FPS（历史 min27/29/27<30 永久保留）与 G-13 maxFrameMs=665.4000000059605>500 当前复测 | 未做（未放宽阈值；历史失败保留） |
| V-OFFICIAL：官方 `game_studio_playtest` 三端（web 960×540 touch:false、WeChat 844×390、TapTap 852×393）原始报告 run ID/截图/错误/网络/FPS/phase 与 clean 判定 | 未做 |
| 官方 `game_studio_export` → `feicheng-shichao/export/phase2-combat-slice.html`（<24MiB、含当前源码/manifest） | 未做 |
| 导出 `file://` 离线 smoke（真实输入走位/射击/换弹、无测试 API、hash/bytes/provenance）与 `02-official-validation.json`、`--suite all` 汇总报告 | 未做 |
| V-WALL / V-DYNAMIC / V-SPAWN / V-REGRESSION / V-OFFICIAL / V-PERF 的 02-03 命名组报告与 13 个 V-* 全量证据账 | 未做 |
| 02-03-SUMMARY.md、最终白名单提交与 diff --check | 未做 |
| 真机/原生端、跨浏览器（Firefox/Safari）、Phase3+ 八波/Boss/成长/结算 | 后续工作，未验证 |
