---
phase: 01-random-city-core
reviewed: 2026-12-31T05:19:00Z
initial_reviewed: 2026-12-31T04:20:40Z
depth: standard
status: clean
files_reviewed: 1
files_reviewed_list:
  - feicheng-shichao/game.js
critical: 0
warning: 0
info: 0
total: 0
necessity: 0
findings:
  critical: 0
  warning: 0
  info: 0
  total: 0
  necessity: 0
source_sha256: B6E8394785701AFF40D2B5709BFF887EC305D30A87DE3F994B786AD21FCDB729
previous_source_sha256: CB8513FD252E2D991ABB73FB21D025607547DF1AD71485E8EAE0BD80FBF5DCBB
html_sha256: 69B47DAEFFE107463EACCB7782E74E793CD56799BCCF7B3BE3EF75758FE806FE
---

# Phase 1: Code Review Report

**Reviewed:** 2026-12-31T05:19:00Z  
**Initial review:** 2026-12-31T04:20:40Z  
**Depth:** standard  
**Files Reviewed:** 1  
**Status:** clean

## Summary

修复后复审结论：原 WR-01、WR-02 均已独立验证关闭，未发现新的 Critical、Warning 或 Info finding。当前开放问题计数为 **0 / 0 / 0 / 0**。

本次实际核对的 `feicheng-shichao/game.js` 为 **200450 bytes**，SHA-256 为 `B6E8394785701AFF40D2B5709BFF887EC305D30A87DE3F994B786AD21FCDB729`，与任务指定版本一致；`node --check` 通过。以下三份 HTML 均为 **214337 bytes**，SHA-256 均为 `69B47DAEFFE107463EACCB7782E74E793CD56799BCCF7B3BE3EF75758FE806FE`，并包含当前源码：

- `feicheng-shichao/dist/index.html`
- `feicheng-shichao/export/phase1-city-core.html`
- `feicheng-shichao/export/phase1-skeleton.html`

复审读取了 `01-REVIEW-FIX.md`，但关闭结论来自当前源码检查和独立定向运行，而非直接采信修复说明。完整 10000 seeds / performance 的最终运行结论由独立 verifier 负责；本报告只把下列已完成的定向复核作为本次结论依据。未修改游戏源码、构建产物、export、ROADMAP、REQUIREMENTS 或 `01-VERIFICATION.md`。

## Narrative Findings (AI reviewer)

当前没有开放 finding。以下保留首次审查的两项原始 Warning、原始复现和最小修复说明，并追加本次独立关闭证据。

## Closed Warnings

### WR-01: 重开保留了旧摇杆 pointerId，新手指无法接管移动 — 已关闭

**Original severity:** Warning  
**Re-review status:** closed  
**Original file:** `D:\Personal\game\feicheng-shichao\game.js:1566,1699-1708,3529-3532,3561-3574`（首次审查版本行号）  
**Fixed file:** `D:\Personal\game\feicheng-shichao\game.js:1701-1708,3564-3620`

#### Original issue

`resetForNewRun()` 只调用 `input.reset()`，没有清理 `touchUI.stickPointerId`，也没有释放对应的 pointer capture。输入向量虽然被清零，但 `touchUI.hitTest()` 只有在 `stickPointerId === null` 时才允许手指取得摇杆。因此，用户按住摇杆、用另一手指暂停并重开后，旧手指仍占有摇杆 ID；在旧手指抬起前，新手指的 `pointerdown` / `pointermove` 不会驱动角色。

#### Original reproduction evidence

在系统 Chrome 中以 `844×390`、`hasTouch: true` 打开当时的 `file://` 构建的 `#test` 页面，依次发送：手指 1 按住并移动摇杆 → 手指 2 暂停 → 手指 3 点击重开 → 手指 4 尝试使用摇杆。通过现有 `debugFrame()` 以 20 ms 固定增量推进，观察到：

```text
暂停时:       phase=paused,  stickActive=true,  stickPointerId=1
重开后:       phase=playing, stickActive=false, stickPointerId=1
手指 4 移动后: phase=playing, stickActive=false, stickPointerId=1
旧手指 1 抬起、手指 5 移动后:
              phase=playing, stickActive=true,  stickPointerId=5
page errors = []
external requests = []
```

这证明不是摇杆向量计算问题，而是重开后的指针所有权残留；只有释放旧指针后新手指才恢复控制。

#### Original minimal fix

在 `resetForNewRun()` 重置输入前清理旧指针所有权并释放 capture。先将 ID 置空，使随后可能到达的 `lostpointercapture` 不会重新排队旧输入：

```js
const oldStickPointerId = touchUI.stickPointerId;
touchUI.stickPointerId = null;
if (oldStickPointerId !== null && canvas.hasPointerCapture(oldStickPointerId)) {
  canvas.releasePointerCapture(oldStickPointerId);
}
input.reset();
```

在现有移动端回归中加入“保持摇杆 → 暂停 → 重开 → 不释放旧手指，直接用新手指移动”的用例，断言重开后 `stickPointerId === null`，且新手指能令 `stickActive === true`。

#### Independent re-review evidence

当前 `game.js:1701-1708` 已按“保存旧 ID → 置空所有权 → 释放旧 capture → 创建新 simulation/camera → `input.reset()`”的顺序修复。`pointerup`、`pointercancel` 和 `lostpointercapture` 仍按当前 DOM pointerId 匹配，旧指针的迟到事件不会清除新所有权。

使用当前 B6E839 构建，在隔离运行副本中执行现有 WeChat / TapTap 真实 CDP touch 套件，省略与功能无关的截图，并追加“先释放旧手指，新手指仍保持所有权和 capture”的显式断言。结果：

```text
mobileAssertions = 40
ok = true
clean = true
failures = []
errors = []
externalRequests = []
buildCurrent = true
```

| 视口 | 重开后旧所有权 / capture | 旧手指不释放时新手指接管 | 再释放旧手指后的状态 |
|---|---|---|---|
| WeChat `844×390` | `stickPointerId=null`；旧 capture 已释放 | 通过；旧 DOM ID `11`，新 DOM ID `14`，输入向量 x=`0.8012820852448117` | 新 ID 仍为 `14`；`stickActive=true`；新 capture 仍为 true |
| TapTap `852×393` | `stickPointerId=null`；旧 capture 已释放 | 通过；旧 DOM ID `11`，新 DOM ID `14`，输入向量 x=`0.7951653337357306` | 新 ID 仍为 `14`；`stickActive=true`；新 capture 仍为 true |

三项关键行为“重开清理旧所有权”“旧手指不释放时新手指可接管”“旧手指释放不清除新所有权”均在双视口通过，故关闭本项。

### WR-02: spawnFacing 被生成和记录，但角色始终朝同一方向出生 — 已关闭

**Original severity:** Warning  
**Re-review status:** closed  
**Original file:** `D:\Personal\game\feicheng-shichao\game.js:1237-1246,1363-1368,1647-1666`（首次审查版本行号）  
**Fixed file:** `D:\Personal\game\feicheng-shichao\game.js:1363-1370,2873-2904,2932-2939,3019`

#### Original issue

地图验收会选择并记录 `spawnFacing`，`runController.newRun()` 也保存它用于下一局过滤；但 `FixedStepSimulation.reset()` 无条件把 `hero.heading` 设为 `-Math.PI / 2`，没有读取 `map.spawnFacing`。因此 D-12“连续重开避开上一局出生区域，并优先改变出生朝向，降低重复感”的朝向部分只改变了元数据，没有改变实际角色朝向。

#### Original reproduction evidence

用当时的 `game.js` 在隔离 VM 中调用原有 `runController.newRun(seed)`，参数为种子 1 至 12。12 次均返回 `ok: true`，产生了 `NW / N / SW / SE / W / S` 共 6 种 `spawnFacing`，但每次 `simulation.hero.heading` 都是 `-1.5707963267948966`：

```text
seed=4:  spawnFacing=SE, heading=-1.5707963267948966
seed=9:  spawnFacing=W,  heading=-1.5707963267948966
seed=12: spawnFacing=S,  heading=-1.5707963267948966
distinct spawnFacing = 6
distinct hero.heading = 1
```

#### Original minimal fix

在重置角色时，从当前地图的 `spawnFacing` 推导初始朝向，并保留无该字段的直接仿真/测试调用的默认方向。为与生成时 `openSectorList` 的索引约定一致，可复用同一组 sector 名称，而不是另建一套可能漂移的映射：

```js
const spawnSector = MapValidator.SECTOR_NAMES.indexOf(this.map.spawnFacing);
const spawnHeading = spawnSector >= 0 ? spawnSector * Math.PI / 4 : -Math.PI / 2;
this.hero = {
  x: spawn.x,
  y: spawn.y,
  vx: 0,
  vy: 0,
  radius: HERO_RADIUS,
  heading: spawnHeading,
  hp: 100
};
```

补充回归：不同 `spawnFacing` 必须产生对应的实际 `hero.heading`，且该方向仍属于验收得到的开放方向；继续保留 `hashState()` 已有的 heading 覆盖。

#### Independent re-review evidence

当前 `game.js:1368-1370` 已从 `MapValidator.SECTOR_NAMES` 推导 `spawnHeading`，缺省或未知字段回退到 `-Math.PI / 2`。使用当前 B6E839 构建独立执行 facing 套件，结果：

```text
ok = true
clean = true
spawnFacingSeeds = 12
spawnFacingMismatches = 0
legalFacingMappings = 8
legalFacingMismatches = 0
defaultHeadingPreserved = true
12/12 generated cases: open=true and expectedHeading===actualHeading
errors = []
externalRequests = []
```

| spawnFacing | sector | 实际 heading | 结果 |
|---|---:|---:|---|
| E | 0 | `0` | 通过 |
| NE | 1 | `Math.PI / 4` | 通过 |
| N | 2 | `Math.PI / 2` | 通过 |
| NW | 3 | `3 * Math.PI / 4` | 通过 |
| W | 4 | `Math.PI` | 通过 |
| SW | 5 | `5 * Math.PI / 4` | 通过 |
| S | 6 | `3 * Math.PI / 2` | 通过 |
| SE | 7 | `7 * Math.PI / 4` | 通过 |
| 缺少 `spawnFacing` | -1 | `-Math.PI / 2` | 通过 |

生成用例实际出现 `E / N / SW / W` 四种方向，全部保持开放方向且实际 heading 精确匹配；八个合法方向的显式映射另全部通过。`spawnFacingSuite()` 已并入 `runAll()`（`game.js:2939,3019`），不是孤立的测试旁路，故关闭本项。

## Regression Scan

- **触控状态清理：** 检查了 `resetForNewRun()`、`releaseStick()` 与 `lostpointercapture` 的 ID 匹配和清理顺序；双视口 40 项断言无失败，未发现新回归。
- **朝向与确定性：** 修复只从既有地图字段计算初始 heading，没有新增随机调用或改变地图 seed；12 个生成案例、8 个显式方向和缺省分支全部通过。
- **碰撞 / LOS：** 修复区域没有改变几何服务、碰撞或 LOS 算法。首次审查另以当时源码实测撞墙后反向离开，位置从接触后的 `x=83.99` 正常移动到 `x=81.99`，未把仅精确接触人工构造才出现的射线边界行为列为运行问题。
- **离线性：** 本次已完成的 WeChat / TapTap 和 facing 定向运行均为 `errors=[]`、`externalRequests=[]`，当前 dist 包含当前源码。
- **完整性能与大规模种子：** 按验证协调由独立 verifier 运行，本报告不借用修复方摘要替代独立结论，也不将未完成的输出写成通过证据。
- **Necessity：** 未发现满足证据门槛的 necessity finding。

---

_Reviewed: 2026-12-31T05:19:00Z_  
_Reviewer: Phase 1 independent code reviewer_  
_Depth: standard_
