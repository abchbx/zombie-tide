# Phase 01: 可探索的随机城市内核 - Pattern Map

**Mapped:** 2026-12-30  
**Files analyzed:** 4  
**Analogs found:** 2 / 4（均为任务指定的已安装插件平台参照；本项目代码 analog 为 0 / 4）  
**Scope:** greenfield；只映射宿主、Canvas、输入、帧循环与 telemetry，不把 collector 收集玩法映射为城市逻辑。

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `D:\Personal\game\feicheng-shichao\game.js` | controller + model + service + component + utility + hook（单文件分区） | event-driven + transform + batch | `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\template\collector\game.js` | **partial**：仅 classic script、Canvas/DPR、事件、rAF、宿主 hooks |
| `D:\Personal\game\feicheng-shichao\game.json` | config | file-I/O（工坊构建输入） | `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\template\collector\game.json` | **role-match**：仅 manifest 顶层形状 |
| `D:\Personal\game\feicheng-shichao\dist\index.html` | generated artifact | file-I/O（工坊构建输出） | 无 | **no-analog**：由 `game_studio_build` 生成，不手写、不直接修改 |
| `D:\Personal\game\.planning\phases\01-random-city-core\01-kernel-test-results.json` | test / evidence | batch + file-I/O | 无 | **no-analog**：按 01-RESEARCH 的项目自测驱动器生成 |

补充：`D:\Personal\game\feicheng-shichao\.studio\playtests\run-*` 是工坊生成的验收证据目录，不是手工实现文件；本阶段不把它拆成独立源码任务。

## Pattern Assignments

### `D:\Personal\game\feicheng-shichao\game.js`（controller/model/service/component/utility/hook，event-driven/transform/batch）

**Platform analog only:** `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\template\collector\game.js`。下列摘录只规定平台接线；城市、确定性模拟与几何内核见“无现有模式”。

#### 1. classic script 与 `window.GAME` 宿主读取（lines 1-8）

```js
/* Lantern Meadow — "collector" starter. Vanilla JS, one classic
 * script. The page defines window.GAME = {title, rules, slots, assets}. */
(function () {
  'use strict';

  /* 1. SETUP — canvas, host config, defaults */
  var GAME = (typeof window !== 'undefined' && window.GAME) || {};
```

**采用：**单 IIFE、`'use strict'`、从宿主既有 `window.GAME` 读取配置。  
**不采用：**Lantern Meadow 标题、收集规则和默认数值。`GAME.rules` 只作为宿主启动配置输入，不反写权威模拟。

#### 2. `#game` Canvas 获取（lines 55-70）

```js
// Canvas: reuse an existing #game canvas, otherwise create one.
var canvas = document.getElementById('game');
if (!canvas) {
  canvas = document.createElement('canvas');
  canvas.id = 'game';
  canvas.tabIndex = 0;
  canvas.style.display = 'block';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.touchAction = 'none';
  canvas.style.webkitTapHighlightColor = 'transparent';
  canvas.style.outline = 'none';
  canvas.style.background = '#000';
  (document.body || document.documentElement).appendChild(canvas);
}
var ctx = canvas.getContext('2d');
```

**采用：**复用宿主 `#game`，缺失时才创建；使用同一个 2D context；触控默认行为在 Canvas 上关闭。

#### 3. CSS/backing store、DPR cap 与 letterbox（lines 881-888, 900-904）

```js
function resize() {
  var cssW = window.innerWidth || canvas.clientWidth || 1280;
  var cssH = window.innerHeight || canvas.clientHeight || 720;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = cssW + 'px';
  canvas.style.height = cssH + 'px';
```

```js
// fitScale/ox/oy are in CSS pixels; render() multiplies by dpr.
fitScale = Math.min(cssW / world.w, cssH / world.h);
ox = (cssW - world.w * fitScale) / 2;
oy = (cssH - world.h * fitScale) / 2;
}
```

**采用：**DPR 上限 2、CSS 尺寸与 backing store 分离、CSS px 中计算 `fitScale/ox/oy`。  
**必须改造：**本项目的 `fitScale` 以固定逻辑视口 `1280×720` 计算；大世界尺寸独立于 resize。  
**禁止复制：**同文件 lines 890-898 随横竖屏改变 `world.w/h` 并重建背景，lines 906-917 在 resize 时夹取实体。Phase 1 世界初始建议 `5120×3840`，由 `01-RESEARCH.md:202-220` 约束，不由屏幕方向决定。

#### 4. world 与 HUD transform 分离（lines 481-491, 502-506）

```js
/* 9. RENDER */
function render() {
  // Letterbox: fill the whole canvas, then draw the world in a
  // uniform scale, centered. HUD is drawn in CSS pixels afterwards.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  var shX = shake > 0 ? rand(-1, 1) * shake * 12 * dpr : 0;
  var shY = shake > 0 ? rand(-1, 1) * shake * 12 * dpr : 0;
  ctx.setTransform(dpr * fitScale, 0, 0, dpr * fitScale, dpr * ox + shX, dpr * oy + shY);
```

```js
// Screen-space overlays.
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
drawJoystick();
drawHUD();
drawOverlay();
```

**采用：**清 backing store 后设置 world transform，再恢复 CSS-pixel HUD transform。  
**不采用：**`shake` 中的 `rand()` 和 `drawJoystick()`；Phase 1 没有正式触控摇杆，表现随机也不能污染权威 RNG。相机偏移/zoom 按 `01-RESEARCH.md:332-341` 新写。

#### 5. 键盘事件登记与按键状态（lines 192-201, 214-219）

```js
/* 6. INPUT */
var MOVE_KEYS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'];

document.addEventListener('keydown', function (e) {
  ensureAudio();
  var lower = (e.key || '').toLowerCase();
  if (lower === 'arrowup' || lower === 'arrowdown' || lower === 'arrowleft' || lower === 'arrowright' ||
      lower === ' ' || lower === 'spacebar' || lower === 'tab') {
    e.preventDefault();
  }
```

```js
if (MOVE_KEYS.indexOf(lower) >= 0) keys[lower] = true;
});
document.addEventListener('keyup', function (e) {
  var lower = (e.key || '').toLowerCase();
  if (MOVE_KEYS.indexOf(lower) >= 0) keys[lower] = false;
});
```

**采用：**document 级 keydown/keyup、方向键 `preventDefault()`、独立按键状态表。  
**必须改造：**模板使用 `e.key`；Phase 1 按 `01-RESEARCH.md:287-305` 改为 `KeyboardEvent.code` 的 `KeyW/A/S/D` 与四方向键，事件只更新状态/序号，tick 边界生成命令。标题任意键开始、暂停、静音等收集模板分支不属于本映射。

**相反键抵消与斜向归一（lines 354-359, 369-370）：**

```js
// --- Movement input: WASD/arrows + virtual joystick ----------
var mx = 0, my = 0;
if (keys['arrowleft'] || keys['a']) mx -= 1;
if (keys['arrowright'] || keys['d']) mx += 1;
if (keys['arrowup'] || keys['w']) my -= 1;
if (keys['arrowdown'] || keys['s']) my += 1;
```

```js
var ml = Math.sqrt(mx * mx + my * my);
if (ml > 1) { mx /= ml; my /= ml; } // normalized diagonals
```

**不采用：**lines 372-376 在可变 `dt` 更新中直接写 `hero.x/y` 并夹到单屏世界；Phase 1 由 InputRouter 输出命令、GeometryService 连续扫掠。

#### 6. Pointer Events、pointer capture 与生命周期（lines 919-944, 946-957）

```js
/* Pointer / touch: press-and-drag = virtual joystick. */
canvas.addEventListener('pointerdown', function (e) {
  ensureAudio();
  if (canvas.focus) canvas.focus();
  if (phase === 'title') { startGame(); return; }
  if (phase === 'won' || phase === 'lost') { if (restartGuard <= 0) startGame(); return; }
  if (phase === 'playing') {
    if (paused) { paused = false; e.preventDefault(); return; }
    if (!joystick) {
      joystick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    }
    e.preventDefault();
  }
});
canvas.addEventListener('pointermove', function (e) {
  if (!joystick || e.pointerId !== joystick.id) return;
  joystick.dx = e.clientX - joystick.ox;
  joystick.dy = e.clientY - joystick.oy;
  e.preventDefault();
});
function releasePointer(e) {
  if (joystick && e.pointerId === joystick.id) joystick = null;
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
```

```js
window.addEventListener('blur', function () {
  keys = Object.create(null);
  joystick = null;
  if (phase === 'playing') paused = true;
});
document.addEventListener('visibilitychange', function () {
  if (document.hidden) {
    keys = Object.create(null);
    joystick = null;
    if (phase === 'playing') paused = true;
  }
});
```

**采用：**Pointer Events 单一路径、按 `pointerId` 跟踪、pointer capture、`pointerup/pointercancel` 成对释放，以及 blur/hidden 清输入。  
**Phase 1 边界：**不实现虚拟摇杆；仅保留生命周期模式，并按 `01-RESEARCH.md:293-305` 额外清 accumulator、`lastTimestamp`，恢复时不追补后台时间。

#### 7. 单一 rAF 调度壳与 FPS 采样（lines 789-800, 959-969）

```js
/* 10. MAIN LOOP */
function frame(now) {
  requestAnimationFrame(frame);
  if (!lastTime) lastTime = now;
  var dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) { fps = Math.round(fpsFrames / fpsAccum); fpsFrames = 0; fpsAccum = 0; }
  if (!paused) update(dt);
  render();
}
```

```js
// Boot
loadImage('hero', ASSETS.hero);
loadImage('enemy', ASSETS.enemy);
loadImage('pickup', ASSETS.pickup);
loadImage('background', ASSETS.background);
imageSettled();
resize();
window.addEventListener('resize', resize);
hero.x = world.w / 2;
hero.y = world.h / 2;
requestAnimationFrame(frame);
```

**采用：**只有一个 self-scheduling rAF、启动时一次 `resize` 和一次 resize listener、渲染与更新入口分离。  
**不采用：**把可变 `dt` 直接传入 gameplay，或沿用 `0.05s` 截断。Phase 1 按 `01-RESEARCH.md:295-305` 新写 accumulator：60Hz、wall delta 100ms、每帧最多补 5 步；重开不得新增 rAF/listener。Boot 的收集素材加载和中心出生不复制。

#### 8. 单一代码绘制源与 `window.__renderSlots`（lines 557-575, 811-830）

```js
/* The one place a character's look is drawn, centred on (0, 0) and about
 * `size` across, on any 2D context `g`. The game and the studio's close-ups
 * (sidebar thumbnails, playtest) both call it, so to draw a character in
 * code, draw it here and both stay in step. Slots holding the user's own
 * art (customArt) should keep drawing their image. */
function drawCharacter(g, key, size) {
  if (images[key]) {
    var img = images[key];
    var iw = img.naturalWidth || img.width || size;
    var ih = img.naturalHeight || img.height || size;
    var ar = iw / ih;
    var dw, dh;
    if (ar >= 1) { dw = size; dh = size / ar; }
    else { dh = size; dw = size * ar; }
    g.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  } else {
    fallbackShape(g, key, size);
  }
}
```

```js
/* 11b. CHARACTER CLOSE-UPS — a transparent close-up of every character,
 * drawn by drawCharacter(), for the studio's sidebar thumbnails and playtest
 * reports. Slots holding the user's own art are skipped: their file already
 * shows how they look. Keep this (and drawCharacter) when you rewrite the game. */
var CHARACTERS = ['hero', 'enemy', 'pickup'];
function renderSlots(size) {
  size = size || 256;
  var out = {};
  CHARACTERS.forEach(function (key) {
    if (!SLOTS[key] || customArt(key) || loading[key]) return; // dropped slots and the user's own art are skipped
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    var g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    drawCharacter(g, key, size * 0.86);
    out[key] = c.toDataURL('image/png');
  });
  return out;
}
window.__renderSlots = renderSlots;
```

**采用：**游戏与 close-up 共用绘制源；`__renderSlots(size)` 同步返回 `{slotKey: dataURL}`，透明 Canvas、居中绘制。  
**必须改造：**slot 列表改为本项目实际的 hero/enemy/obstacle 等；不得保留 `pickup` 占位或 meadow 角色美术。`01-RESEARCH.md:454` 要求渲染 slots 时不推进模拟。

#### 9. `window.__gameState` 的真实快照形状（lines 844-863）

```js
window.__gameState = function () {
  function round(v) {
    if (typeof v !== 'number') return v;
    if (isNaN(v)) return 0;
    var r = Math.round(v * 100) / 100;
    return r === 0 ? 0 : r; // never -0
  }
  return {
    phase: phase,
    time: round(time),
    score: round(score),
    hearts: round(hearts),
    shield: round(shield),
    hero: { x: round(hero.x), y: round(hero.y) },
    enemies: enemies.map(function (e) { return { x: round(e.x), y: round(e.y) }; }),
    pickups: pickups.map(function (p) { return { x: round(p.x), y: round(p.y) }; }),
    world: { w: round(world.w), h: round(world.h) },
    fps: round(fps)
  };
};
```

**采用：**同步、只读、可序列化快照；数值统一舍入并避免 `-0`；hero/enemies/world/fps 来自真实状态。  
**必须改造：**按 `01-RESEARCH.md:441-454` 报告真实大世界和测试实体；无收集玩法时 `pickups: []`，不得添加假 pickups 迎合 autopilot；按真实屏幕包围盒补充 `heroOnScreen`。  
**模板缺口：**collector `game.js` 全文件没有 `window.__autoplay` 实现；探索型 `__autoplay(state)` **无现有模式，按 01-RESEARCH 新建**，只能向同一命令通道给移动输入，不得 teleport。

### `D:\Personal\game\feicheng-shichao\game.json`（config，file-I/O）

**Analog:** `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\template\collector\game.json`

**Manifest 顶层形状（lines 1-10）：**

```json
{
  "schema": 1,
  "template": "collector",
  "title": "Lantern Meadow",
  "slots": {
    "hero":       { "file": "assets/hero.svg",       "label": "Hero",       "size": [256, 256], "transparent": true },
    "enemy":      { "file": "assets/enemy.svg",      "label": "Enemy",      "size": [256, 256], "transparent": true },
    "pickup":     { "file": "assets/pickup.svg",     "label": "Pickup",     "size": [256, 256], "transparent": true },
    "background": { "file": "assets/background.svg", "label": "Background", "size": [512, 512], "transparent": false, "tile": true }
  },
```

**采用：**`schema/template/title/slots/rules` 的宿主 manifest 组织方式，slot 使用实际角色/道具名称。  
**不采用：**示例 title、pickup/background 素材和 lines 11-24 的 duration/hearts/heroSpeed/enemySpawnEvery/maxPickups/shield 等收集规则。内容按 Phase 1 实际 slot 与宿主启动配置重新声明；不由本文件实现城市生成。

### `D:\Personal\game\feicheng-shichao\dist\index.html`（generated artifact，file-I/O）

**无现有模式，按 01-RESEARCH 新建。** 这里“新建”指由工坊生成，不是手写 HTML。

**工作流依据：** `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\skills\game-studio\SKILL.md:19-26`

```md
2. **Edit single-source `game.js` & `game.json`, then build (`game_studio_build`)**:
   - Read `game.json` and `game.js` before editing.
   - Keep `window.__gameState()` (and `window.__autoplay(state)` for puzzle/card/match/management games not steered by arrow keys) so headless playtests exercise the real gameplay loop.
   - Check syntax (`node --check game.js`) and call `game_studio_build` with a concise version `note`.

3. **Verify visually in headless Chrome (`game_studio_playtest`) & Interactive Device Simulator (`game_studio_preview`)**:
   - Call `game_studio_playtest` (`rules: '{"duration": 4}'` for quick end-screen verification) instead of writing custom Playwright scripts.
   - Inspect the returned screenshots (`title`, `mid`, `end`, `characters`), FPS, and zero-error / zero-network-request checks.
```

**Planner 动作：**只把 `game.js` / `game.json` 作为源码编辑目标；构建后验收 `dist\index.html`，不得把模板 HTML 拼接设为模式。

### `D:\Personal\game\.planning\phases\01-random-city-core\01-kernel-test-results.json`（test/evidence，batch/file-I/O）

**无现有模式，按 01-RESEARCH 新建。** 依据 `01-RESEARCH.md:539-579`：项目自有 `#test` hook 执行 seed、几何和重放套件，本地驱动器写入此 JSON；`ok` 必须同时受 `pageErrors`、`invalidAccepted`、安全/连通/双路线、几何、重放分歧和 `fallbackRate <= 0.01` 约束。该文件是执行结果，不应在实现前预填“通过”。

## Shared Patterns

### A. 单源与工坊边界

**Source:** `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\skills\game-studio\SKILL.md:10,19-26`  
**Apply to:** `game.js`、`game.json`、`dist\index.html`、`.studio\playtests\run-*`

- 所有 `game_studio_*` 调用显式传 `workspaceDir: "D:\Personal\game"`。
- 只编辑单源 `game.js` / `game.json`，再 build/playtest；正式 dist 不是第二份手工源码。
- playtest 检查真实截图、FPS、零错误与零外部请求；自测 JSON 不代替官方 playtest。

### B. 宿主错误上报（collector `game.js:865-878`）

```js
window.addEventListener('error', function (e) {
  postError(e && e.message ? e.message : 'Unknown error');
});
window.addEventListener('unhandledrejection', function (e) {
  var m = (e && e.reason && e.reason.message) ? e.reason.message : String(e && e.reason);
  postError(m);
});
function postError(message) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ source: 'dsh-game-studio', type: 'error', message: String(message).slice(0, 300) }, '*');
    }
  } catch (e) { /* ignore */ }
}
```

**Apply to:** `game.js` 宿主适配分区。保留 error/unhandledrejection → 有界 postMessage 的模式；不能用空 catch 隐藏本地确定性测试失败。

### C. 明确不可复用的 collector 玩法

| 不复制 | 真实位置 | Phase 1 替代来源 |
|---|---|---|
| `Math.random()` 散布、边缘刷敌 | `collector\game.js:256-279` | `01-RESEARCH.md:222-230,394-405` 的 seed/子流；全部新写 |
| 中心出生、收集物循环、计时胜负 | `collector\game.js:221-254,293-306` | `01-RESEARCH.md:222-259` 的验证后 spawn selector；无正式收集/结算 |
| 可变 dt 直接位移、单屏 clamp | `collector\game.js:340-376,789-799` | `01-RESEARCH.md:261-305` 的固定步、连续扫掠与大世界 |
| 全图追敌与逐敌人 O(n²) 分离 | `collector\game.js:389-445` | Phase 1 仅研究定义的测试实体/路径；后续尸潮不得继承此算法 |
| meadow/lantern 单屏视觉与 pickups 自动试玩诱导 | `collector\game.js:509-541,736-787,844-863` | `01-CONTEXT.md:16-44` 的废城地标/底座；`01-RESEARCH.md:441-454` 的真实探索遥测 |

## No Analog Found

### 文件级无 analog

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `D:\Personal\game\feicheng-shichao\dist\index.html` | generated artifact | file-I/O | 没有可手写的 analog；必须由工坊从单源构建 |
| `D:\Personal\game\.planning\phases\01-random-city-core\01-kernel-test-results.json` | test / evidence | batch + file-I/O | 工作区无现成确定性测试报告；按研究执行后生成 |

### `game.js` 内无 analog 的职责

以下每一项均为：**无现有模式，按 01-RESEARCH 新建。** collector 不提供可复用实现。

| 单文件内逻辑分区 | 研究锚点 | 不存在的现有能力 |
|---|---|---|
| PRNG、mix32、职责子流与固定向量 | `01-RESEARCH.md:140-150,222-230,394-405` | 模板只有 `Math.random()` 包装 |
| MapGenerator：固定街道、地标、街区模板、废墟边界 | `01-RESEARCH.md:157-220` | 模板只有单屏 meadow 与随机散点 |
| MapValidator：双 clearance、BFS、点容量最大流、修复/fallback | `01-RESEARCH.md:232-259` | 模板无连通、安全出生或双路线验证 |
| GeometryService：统一 AABB、sweep/slide、segment cast、LOS | `01-RESEARCH.md:261-285,407-423` | 模板只有距离重叠和屏幕边界 clamp |
| RunController、测试僵尸/双方测试弹体与稳定 ID | `01-RESEARCH.md:90-124,261-330` | 模板是收集/追敌/伤害玩法，不可移植 |
| FixedStepSimulation、命令日志、状态 hash、重放矩阵 | `01-RESEARCH.md:287-330,425-439` | 模板是可变 dt，无权威 tick/hash |
| Camera：滚动跟随、look-ahead、60 tick intro、世界边缘 | `01-RESEARCH.md:332-341` | 模板世界等于单屏，无相机 |
| `window.__phase1Test` 隔离测试缝 | `01-RESEARCH.md:315-330,510-579` | 插件和模板均未提供此项目 API |
| 探索型 `window.__autoplay(state)` | `01-RESEARCH.md:441-454,581-604` | collector 无该函数；真实 waypoint → 命令通道需新写 |
| 废城代码美术与统一底座 debug overlay | `01-CONTEXT.md:16-44`；`01-RESEARCH.md:157-220,367-371` | meadow/lantern 与阴影绘制不能充当城市或碰撞实现 |

## Metadata

**Analog search scope:**
- `D:\Personal\game\feicheng-shichao\**/*`：glob 返回 0 文件，确认没有本项目实现可映射。
- `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\template\collector\`：读取 `game.js`（970 行）与 `game.json`（25 行）。
- `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\skills\game-studio\SKILL.md`：读取 45 行工作流契约。
- 明确未读取、未复用 `zombie-siege` / `zombie-dungeon`；未把 voxel/Three.js 作为 2D analog。

**Files scanned:** 3 个平台参照文件 + `01-CONTEXT.md` + `01-RESEARCH.md`；角色契约另读 `C:\Users\Administrator\.codex\agents\gsd-pattern-mapper.md`。  
**Pattern extraction date:** 2026-12-30  
**Tracked-source gate:** 尝试执行 `git -C ... rev-parse` / `git ls-files`，当前 PowerShell 返回 `CommandNotFoundException: git`，因此不声称这些路径已 git-tracked。上述已安装插件文件是任务明确指定的宿主平台参照，不是本工作区源码编辑目标；本文没有将 `.gsd/capabilities` 镜像或旧 zombie 项目列为 analog。  
**Source edits:** 无；仅写本 `01-PATTERNS.md`。  
**Git commit:** 无。  
**Implementation/testing performed:** 无；本文只作研究映射，未把研究伪代码或目标测试状态写成已执行结果。
