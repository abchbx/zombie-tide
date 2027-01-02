---
phase: "2"
slug: "combat-slice"
status: approved
shadcn_initialized: false
preset: none
created: "2026-12-31"
reviewed_at: "2026-12-31"
---

# Phase 2 — UI Design Contract

> Visual and interaction contract for `INPUT-02/03` and `COMBAT-01–04`. Static-first: this contract is derived from source and locked decisions; it does not claim that Phase 2 combat or any new visual gate has already run.

## X/Y Context and Applicable Workflows

### Coordinate context

| Space | Origin / unit | Authoritative? | Contract |
|---|---|---:|---|
| Simulation X/Y | World origin, world units | Yes | Hero, enemy, muzzle, projectile and obstacle queries use this space only. HUD never writes it. |
| Logical camera | `1280×720`, camera X/Y and zoom | Display only | `fit=min(cssW/1280,cssH/720)`; world content is centered by `offsetX/offsetY`. |
| Canvas backing | Device pixels, DPR capped at 2 | Display only | `ctx.setTransform(dpr,0,0,dpr,0,0)` keeps HUD units in CSS pixels. |
| HUD / pointer X/Y | Canvas top-left, CSS pixels | Input geometry only | Every hitbox and safe-area bound uses this space; convert to world only through the existing display transform. |

Current evidence: `feicheng-shichao/game.js:6-23,1528-1575,1714-1740,1869-1968`. The same world obstacle geometry governs movement, LOS and projectile contact; a second screen-space collision or targeting model is forbidden (`.planning/phases/02-combat-slice/02-CONTEXT.md:18-27`).

### Workflow context

| Workflow / adapter | Resolution for this run |
|---|---|
| `C:\Users\Administrator\.codex\gsd-core\workflows\ui-phase.md` | Read; `ui_phase=true`, `ui_safety_gate=true`, `commit_docs=false`. Researcher and checker roles run sequentially through the generic-agent workaround. |
| `C:\Users\Administrator\.codex\gsd-core\workflows\ui-phase\update-brand.md` | Exact read error: `Error: cannot read "C:\Users\Administrator\.codex\gsd-core\workflows\ui-phase\update-brand.md": not found`. Standard UI-SPEC template is used. |
| `C:\Users\Administrator\.codex\gsd-core\references\ui-brand.md` | Read; no Profile/Absent decision section is present in the available file. No GSD output-decoration rule is copied into the game. |
| Phase 1 UI-SPEC / UI-CHECK / UI-BRAND-DELTA | Exact errors are recorded in the Evidence Register. No inherited locked brand axis is claimed. |
| `02-UI-BRAND-DELTA.md` | Not created: this phase reuses the observed dark-city palette and adds no brand axis, logo, external font or redesign. |

## Scope and Requirement Ledger

In scope: `INPUT-02`, `INPUT-03`, `COMBAT-01`, `COMBAT-02`, `COMBAT-03`, `COMBAT-04` (`.planning/REQUIREMENTS.md:16-27`). The visual goal is the causal loop “move into LOS → automatic fire → retreat behind cover → stop firing → empty magazine → visible reload” (`.planning/phases/02-combat-slice/02-CONTEXT.md:93-99`).

Not redesigned: map, camera, movement speed, collision, target-selection rules, weapon tuning, or the single-file runtime. Not in scope: four enemy classes, waves, XP/upgrades, Boss, victory/defeat results, pickups, audio expansion, full pause productization, reduced-motion/settings UI, records or final DELIV acceptance (`.planning/phases/02-combat-slice/02-CONTEXT.md:103-106`; `.planning/REQUIREMENTS.md:29-87,124-153`).

## Design System

| Property | Value |
|----------|-------|
| Tool | none — single classic JavaScript IIFE + Canvas 2D |
| Preset | not applicable |
| Component library | none |
| Icon library | none; code-drawn circles, lines and pause bars |
| Font | `system-ui, "Microsoft YaHei", "PingFang SC", sans-serif`; local fallback only, no font request |
| Runtime | Existing `window.GAME`, one rAF, fixed 60 Hz, no dependency or build step |

`components.json`, React/Vite and shadcn are not part of this game. Registry Safety: no third-party registry, block, remote asset or font; vetting is not applicable.

## Materials Inventory

This is a source-derived list of drawing materials, **not** an installed design-system export inventory or a closed component allowlist. `Tool: none`, so package enumeration is not applicable.

| Material ID | Existing source / reuse | Phase 2 treatment |
|---|---|---|
| `material.hero` | `drawCharacter('hero',…)`, teal `#3f8c91`, rifle stroke `#a8d9d4` (`game.js:1742-1808`) | Reuse; rifle heading comes from the same target/projectile direction source. |
| `material.enemy.normal` | Existing enemy slot and green `#5f7951` (`game.json:5-9`; `game.js:1742-1808`) | One living circle-body zombie with four-segment HP display; death marker lasts 12 presentation ticks. |
| `material.obstacle` | Existing unified bases (`game.js:1810-1862,1917`) | Keep world geometry and draw style; no fake wall transparency or target through it. |
| `material.projectile` | `QueueProjectile` stable shot sequence and previous/current positions (`game.js:2623-2645`) | Draw only actual swept segments, clipped at authoritative first contact. |
| `material.muzzle` | Existing rifle draw source (`game.js:1800-1808`) | Two-tick flash only for a real shot event. |
| `material.panel` | Existing `#142329`, border `#4f8f89`, translucent backdrop (`game.js:1971-1978,1987-2022`) | Reuse for combat HUD, title and pause surfaces. |
| `material.touch` | Stick, hat, pause, start/resume/restart (`game.js:1549-1574,2012-2048,2061-2077`) | Preserve ownership and capture; normalize hit padding and keep all hit regions inside finite safe bounds. |
| `material.text` | Existing Canvas sans-serif text (`game.js:1966-2097`) | Four sizes/two weights, fixed copydeck, no remote font. |
| `material.accessibility` | Existing portrait message and keyboard alternatives (`game.js:2074-2090,3529-3563`) | Add visible pause label and nonvisual status text; no moving DOM gameplay control. |

## Current HUD Inventory: Active, Reserved, Forbidden

| Element | Phase 2 status | Disposition |
|---|---|---|
| Top-left panel, title, controls hint | Active, current `game.js:1966-1986` | Retitle to automatic-combat training; combat values take priority. |
| Seed / tick / FPS | Diagnostic only | Move to debug/test presentation; production combat HUD shows enemies, shots, hits and kills instead. |
| Obsolete `本切片无射击、敌潮、成长或道具` | Remove | Directly contradicts D-10; current source `game.js:2009-2011`. |
| Title / start, pause / resume / restart | Active | Keep phases and `resetForNewRun`; use action-specific copy. |
| Left stick and pause icon | Active on touch | Preserve pointer ID capture; add visible `暂停` fallback label. |
| Portrait mask | Active on touch | Preserve `请横屏游玩` and rotation remedy (`game.js:2080-2090`). |
| Ammo / reserve / reload, alive enemies, shots / hits / kills | Add as active Phase 2 HUD | Required by D-10; read-only host snapshot exposes exact values. |
| Legal-target ring, muzzle flash, real projectile trace, four-segment enemy HP | Add as active Phase 2 feedback | Derived from current authoritative combat state only. |
| HP / XP / wave / timer / Boss warning / full settings | Reserved for Phase 3–4 | Do not consume reserved HUD space in this slice. |
| Four-class enemy roster, wave banner, upgrade cards, Boss frame, win/loss results, pickups | Forbidden in Phase 2 | Explicitly deferred; no placeholder cards or fake counters. |

## Visual Contract

### Primary focal hierarchy

1. Hero and the nearest **legal** living target in the world.
2. Real muzzle/projectile/HP feedback connecting cause and effect.
3. Top-left ammunition state; reload temporarily becomes the highest HUD priority without covering play.
4. Touch stick and pause controls at the edges; no center-screen firing control.

### Component tree and exact draw order

```text
SceneCanvas
├─ 01 Backdrop (#111619, full CSS canvas)
├─ 02 WorldGround (#293033)
├─ 03 Roads / Alleys / Plaza / Decorations
├─ 04 LegalTargetRing (only after same-tick range + LOS validation)
├─ 05 ProjectileTrails (actual prev→current segment, ending at first contact)
├─ 06 ObstacleLayer (occludes any contact-edge overdraw)
├─ 07 EnemyLayer (living enemies in stable-ID order; four HP segments)
├─ 08 EnemyDeathMarkers (presentation-only, fixed 12 ticks, never targetable)
├─ 09 HeroAndRifle (hero.heading for body movement/spawn; independent weapon aimHeading for rifle; muzzle flash on real shot only)
├─ 10 ImpactMarkers (real enemy/wall contact point only, fixed 6 ticks)
├─ 11 DebugWorldLayer (#test or Backquote only)
└─ 12 ScreenSpaceLayer (CSS pixels)
   ├─ CombatHUD
   ├─ ControlHint / TargetStatus
   ├─ TouchPlayingControls (stick + labelled pause)
   ├─ TitleOverlay (touch start is part of this overlay)
   ├─ PauseOverlay (touch resume/restart are part of this overlay)
   ├─ UnsupportedOrientationOverlay (topmost visual layer)
   └─ DebugReadout (only when enabled)

OffscreenA11yStatus (one nonvisual role=status node; never changes X/Y or layout)
```

The existing world/HUD transform split and draw order baseline are `game.js:1869-1968`. No random layout, wall-clock animation, second rAF or DOM-driven hero movement is permitted.

### Combat HUD geometry

All values below are CSS pixels and deterministic:

- Panel: `x=safe.left+16`, `y=safe.top+16`, `w=360`, `h=96`.
- Padding: 16; row baselines: `y+28`, `y+56`, `y+80`.
- Row 1: `废城尸潮 · 自动战斗训练` at 20 px / 700.
- Row 2 ready: `弹匣 {ammoInMagazine} / 24 · 后备 ∞` at 20 px / 700.
- Row 2 reloading: `弹匣 {ammoInMagazine} / 24 · 换弹 {(reloadTicksRemaining/60).toFixed(1)} 秒 · 后备 ∞` at 20 px / 700.
- Row 3: `敌人 {alive} · 射击 {shots} · 命中 {hits} · 击杀 {kills}` at 14 px / 400.
- Reload track: `x+16`, `y+88`, `w=328`, `h=4`; filled fraction `(96-reloadTicksRemaining)/96`. It is visible only while reloading and never blinks.
- Display counters are capped only for overflow presentation: alive `999+`, shots/hits/kills `999999+`; host state retains exact integers.
- On touch, panel X uses the bounded left inset. Desktop pause/stick controls are absent; the panel does not reflow by font measurement.

### Bottom hints and target status

- Desktop control surface: centered, `w=440`, `h=32`, `y=cssH-48`; copy at 14 px.
- Touch control surface: centered, `w=320`, `h=32`, `y=cssH-safe.bottom-48`; copy at 14 px.
- Target status baseline: `cssH-safe.bottom-56`, centered, 16 px; surface width `min(440,cssW-safe.left-safe.right-32)`, no background animation and no timed hiding.
- `无可见目标 · 移动寻找射界` is shown when living enemies exist but none is legal.
- `训练目标已清除 · 可继续移动或重开训练` is the neutral zero-enemy state, not a victory result.

### Target, weapon and hit feedback

- Target ring: four teal arc segments around the selected enemy, radius `enemy.radius+8` world units, 2 CSS px stroke after transform compensation.
- The ring is recomputed from the same living/range/LOS candidate used for firing. Death, range exit or LOS loss removes it on that simulation tick; there is no sticky selection.
- No hero-to-enemy beam is drawn. No ring, muzzle flash, tracer or impact marker may represent a wall-occluded or dead target.
- Muzzle flash: 2 ticks (`0.0333 s`) after a real shot; direction is the authoritative normalized shot direction.
- Trails: actual projectile `prevX/prevY → x/y`, ending at the first wall/enemy contact; amber `#d8c777`, 2 CSS px.
- Enemy HP: four segments, each representing 25 HP. A hit removes the appropriate segment immediately; text/state does not rely on color alone.
- Enemy hit outline: 2 ticks; impact marker: 6 ticks (`0.1 s`); death marker: 12 ticks (`0.2 s`). All use simulation ticks, not `setTimeout`.
- Fire interval 8 ticks (`0.1333 s`), projectile speed 900 units/s, range 620, rifle target range 560, damage 25, magazine 24, reload 96 ticks (`1.6 s`) are locked starting values, not user-confirmed balancing (`.planning/phases/02-combat-slice/02-CONTEXT.md:23-30`).

### Title and pause overlays

- Title panel: `w=min(580,cssW-safe.left-safe.right-32)`, `h=196`, `top=max(safe.top+16,(cssH-320)/2)`, horizontally centered within the safe width.
- Title copy uses 32 px / 700; all other title rows use 16 or 14 px. The old no-shooting sentence is removed.
- Touch start visual: `w=260`, `h=64`; `cx=safe.left+(cssW-safe.left-safe.right)/2`; `cy=min(cssH/2+160,cssH-safe.bottom-24-32)`.
- Desktop title accepts Enter, Space or primary click as today (`game.js:3538-3543,3570-3572`).
- Pause panel retains the current 440×260 geometry and `已暂停` heading; add `战斗、弹体与换弹计时已冻结` as the explanatory row.
- Resume/restart visuals: `w=140`, `h=52`; centers `cx=cssW/2-82` and `cssW/2+82`; `cy=min(cssH/2+96,cssH-safe.bottom-24-26)`.
- Restart remains an explicit activation on the existing pause surface and the single `resetForNewRun` path. It clears only disposable training state, not persistent records; no extra timed confirmation modal is introduced.

## Interaction Inventory

| Intent | Keyboard / mouse | Touch and pointer identity | Phase 2 contract / current evidence |
|---|---|---|---|
| Move | WASD / arrows; normalized canonical move | Left stick only for `pointerType==="touch"`; capture its `event.pointerId` | Same `InputRouter`, speed and tick rules (`game.js:1448-1525,3529-3550`). Mouse never drives the stick. |
| Start training | Enter / Space / primary click on title | `开始战斗训练` button or title empty area | Queues the same start command; no separate touch game loop. |
| Automatic fire | No key | No fire button | Legal target + interval + non-reloading playing state only. |
| Pause / resume | P | Pause/resume action on pointerdown | Freeze fire, projectile and reload ticks; no background catch-up. |
| Restart training | R through the existing command path | Explicit `重开训练` on pause surface | One reset path clears combat, commands and pointer ownership (`game.js:1701-1713`). |
| Mute | M preserves existing host flag | No new audio UI | Audio expansion remains Phase 4. |
| Debug | Backquote | No touch affordance | Test/debug only; never required for play. |
| Stick acquisition | Not applicable | Radial hit `baseR+28`; only when `stickPointerId===null` | Existing widened exposure is `game.js:1560-1574`. |
| Stick drag beyond base | Not applicable | Captured owner continues anywhere on canvas; deadzone `.22*baseR`, cap `.72*baseR` | Far-outside movement remains owned by that pointer ID (`game.js:3589-3605`). |
| Stick release | Keyboard keyup clears held key | Owner `pointerup`, `pointercancel`, `lostpointercapture` only | Other fingers cannot release or steal the stick (`game.js:3607-3620`). |
| Button hit expansion | Primary click only where enabled | Start/resume/restart rectangular padding 16; pause radial padding 16 | Normalizes current 10/12 padding and gives every action a large static target. |
| Active loss | blur / hidden clears held input | Release owner, zero vector, clear transient action selection | No ghost touch, hidden timer or automatic shot on return (`game.js:3551-3563`). |
| Orientation change | Resize recomputes fit | `touchEnabled && cssH>cssW` shows unsupported mask | Clear active pointer vector before masking; restore only from a fresh pointerdown. |

### Selection retention and `active_loss`

- Pointer selection is retained strictly by `pointerId` until up/cancel/lostcapture/restart/active loss; it never expires on a timer.
- Combat target selection is intentionally **not retained**: recompute before every allowed shot and for the presentation ring. A nearer wall-target or a dead previous target cannot remain selected.
- `active_loss` clears keyboard/stick state, pointer ownership, pending transient UI selection and the visible target ring. It does not create a shot, reload, DOM movement or hidden countdown.
- No `calcMana`, `Math.random`-driven reticle/layout, direct ammo/HP assignment from UI, autoplay teleport, or host DOM movement path may be added. Autoplay emits canonical movement commands only (`.planning/phases/02-combat-slice/02-CONTEXT.md:81-89`).

## Design Tokens

### Spacing Scale

Declared spacing values: **4, 8, 16, 24, 32, 48, 64 CSS px**.

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Reload track height, minimum visual separation |
| sm | 8px | Inline icon/text gap |
| md | 16px | HUD padding, button hit padding, panel offset |
| lg | 24px | Start/resume visual bottom reserve |
| xl | 32px | Overlay/layout gap |
| 2xl | 48px | Pause center offset from safe top/right, bottom control band |
| 3xl | 64px | Start control height / major spacing |

Exceptions: none. Control radii, 28 px stick acquisition expansion, 82 px paired-button offset and computed stick radius are interaction geometry, not additional spacing tokens.

### Typography

Exactly four sizes and two weights; no external font dependency.

| Role | Size | Weight | Line height | Usage |
|------|------|--------|-------------|-------|
| Label | 14px | 400 | 1.5 | Stats, control hints, scope note |
| Body | 16px | 400 | 1.5 | Target status, orientation remedy, pause explanation |
| Action / HUD heading | 20px | 700 | 1.2 | Ammo, panel title, touch buttons |
| Display | 32px | 700 | 1.2 | Game title, pause title |

Font metrics and CJK fallback are dynamic test obligations, not blockers and not claimed measurements. Critical copy is single-line, fixed by this contract, and must fit the declared surfaces without runtime reflow.

### Color

| Role | Value | Usage |
|------|------|-------|
| Dominant (60%) | `#111619` | Full-canvas/dark-city background |
| Secondary (30%) | `#142329` | HUD, title and pause panels |
| Primary accent (10%) | `#6fd6c8` | Primary start border/text, legal-target ring, focus indicator |
| Secondary text | `#8fb4ad` | Labels and explanatory copy |
| Primary text | `#e3eee8` | Critical values and headings |
| Ammo semantic | `#d8c777` | Ammo/reload value and real projectile trace only |
| Enemy material | `#5f7951` | Normal zombie body only |
| Destructive | `#e26d5a` | Restart outline only; never used for ordinary firing or decoration |

The 60/30/10 ratio is a visual-area target, not a pixel-count claim. Primary accent is reserved for the enumerable list above. Amber and red are semantic colors, not competing general accents. No third-party font, CANVASFONT dependency or new brand delta is needed.

## Copydeck (English UI IDs, Chinese Strings)

| UI ID | Exact zh-CN copy | Condition |
|---|---|---|
| `title.name` | `废城尸潮` | Title screen |
| `title.subtitle` | `绕障寻找射界 · 自动步枪战斗训练` | Title screen |
| `title.scope` | `24 发弹匣 · 无限后备弹药 · 单一训练僵尸` | Title screen |
| `title.keyboard_hint` | `Enter / Space / 点击开始战斗训练` | Desktop title |
| `title.touch_hint` | `横屏移动，步枪自动射击` | Touch title |
| `cta.start` | `开始战斗训练` | Touch title action |
| `hud.title` | `废城尸潮 · 自动战斗训练` | Playing HUD |
| `hud.ammo.ready` | `弹匣 {ammo} / 24 · 后备 ∞` | Not reloading |
| `hud.ammo.reloading` | `弹匣 {ammo} / 24 · 换弹 {seconds} 秒 · 后备 ∞` | Reloading; seconds has one decimal |
| `hud.stats` | `敌人 {alive} · 射击 {shots} · 命中 {hits} · 击杀 {kills}` | Playing HUD |
| `target.none_visible` | `无可见目标 · 移动寻找射界` | Living targets exist, none legal |
| `target.all_cleared` | `训练目标已清除 · 可继续移动或重开训练` | Zero living training enemies |
| `controls.desktop` | `WASD / 方向键移动 · 自动射击 · P 暂停` | Desktop playing |
| `controls.touch` | `左摇杆移动 · 自动射击 · 右上暂停` | Touch playing |
| `pause.title` | `已暂停` | Paused |
| `pause.body` | `战斗、弹体与换弹计时已冻结` | Paused |
| `pause.keyboard_hint` | `P 继续战斗 · R 重开训练` | Desktop paused |
| `cta.resume` | `继续战斗` | Touch paused |
| `cta.restart` | `重开训练` | Touch paused |
| `control.pause_label` | `暂停` | Below pause icon |
| `orientation.unsupported` | `请横屏游玩` | Touchscreen portrait |
| `orientation.remedy` | `旋转设备至横向以获得完整视野` | Touchscreen portrait |
| `layout.unsupported` | `可用空间不足 · 请横屏并扩大浏览器窗口` | Landscape below 640×360 CSS bounds, or bounded safe-area controls cannot meet the layout invariants |
| `a11y.reload_start` | `开始换弹，弹匣 {ammo} 发，后备弹药无限。` | Polite status on automatic reload transition |
| `a11y.reload_end` | `换弹完成，弹匣 24 发。` | Polite status on reload completion |
| `a11y.paused` | `游戏已暂停。` | Polite status on pause |
| `a11y.resumed` | `继续战斗。` | Polite status on resume |

Empty state is the pair of target messages above. Error/remedy state is orientation or insufficient-space copy. There is no async loading, account, server error or persistent-data deletion copy in this phase.

## Safe-Area and Hitbox Contract

### Finite safe bounds

Read each raw inset as a finite nonnegative number, then apply these explicit bounds:

```text
safe.top    = clamp(rawTop,    0, 48)
safe.right  = clamp(rawRight,  0, 48)
safe.bottom = clamp(rawBottom, 0, 32)
safe.left   = clamp(rawLeft,   0, 48)
```

Clamping alone is not the acceptance check. After layout, assert:

1. Every interactive hit region is inside the corresponding safe rectangle.
2. Stick acquisition top is at least `safe.top+96`.
3. Combat HUD and pause hit regions do not overlap.
4. Start/resume/restart expanded rectangles remain on screen.
5. `cssW>=640 && cssH>=360` and every bounded safe-area invariant holds; otherwise show `layout.unsupported` instead of producing unreachable controls.

### Deterministic touch geometry

```text
baseR = clamp(cssH*0.16,44,64)
hatR  = baseR*0.46
stick.cx = safe.left + 28 + baseR
stick.cy = cssH - safe.bottom - 28 - baseR
stick.acquireRadius = baseR + 28

pause.cx = cssW - safe.right - 48
pause.cy = safe.top + 48
pause.visualRadius = 30
pause.acquireRadius = 46
pause.labelBaseline = pause.cy + 48

start.hitPadding = 16
resume.hitPadding = 16
restart.hitPadding = 16
```

The 28 px stick reserve keeps the existing `baseR+28` acquisition circle inside left/bottom safe bounds. Pointer capture still allows the owned drag to travel far outside that circle after acquisition.

### Static computed hitboxes — not runtime measurements

The following values are arithmetic from this contract at **safe insets 0**. They are not Playwright, native-app or visual measurements.

| Viewport | Stick visual / acquisition | Pause visual / acquisition | Start visual and expanded bounds |
|---|---|---|---|
| Desktop Web 960×540, `touch:false` | N/A — touch controls hidden | N/A | N/A — Enter/Space/click title |
| WeChat landscape simulator 844×390, `touch:true` | R=62.4, hat=28.704, center=(90.4,299.6); acquire R=90.4, bounds x[0,176.8], y[209.2,390] | center=(796,48), visual R=30, acquire R=46 | visual center=(422,334), rect x[292,552], y[302,366]; expanded x[276,568], y[286,382] |
| TapTap landscape simulator 852×393, `touch:true` | R=62.88, hat=28.9248, center=(90.88,302.12); acquire R=90.88, bounds x[0,181.76], y[211.24,393] | center=(804,48), visual R=30, acquire R=46 | visual center=(426,337), rect x[296,556], y[305,369]; expanded x[280,572], y[289,385] |

Static safe-inset example only (`left=44,right=44,bottom=21,top=0`, based on historical Phase 1 fixture evidence, not rerun here): WeChat stick center `(134.4,278.6)`, pause center `(752,48)`; TapTap stick center `(134.88,281.12)`, pause center `(760,48)`. Expanded acquisition stays within the safe rectangle. Historical measurements are in `.planning/phases/01-random-city-core/01-VERIFICATION.md:89-111`.

### Current-source hitbox findings driving the contract

- Current stick center uses 24 px reserve with acquisition `baseR+28`, so its acquisition circle can extend 4 px beyond the left/bottom safe edge (`game.js:1552-1554,1568`). The 28 px reserve fixes that arithmetic.
- Current WeChat start center would be `(422,355)`; with visual 260×64 and current 12 px padding, expanded bottom is 399 >390. Current TapTap expanded bottom is 400.5 >393 (`game.js:1555,1563-1566`). The bounded start Y keeps the new 16 px expansion on screen.
- Current pause radial padding is 10 and resume/restart padding is 10 (`game.js:1569-1572`); this contract normalizes action expansion to 16 without shrinking exposure.
- These are source/static findings, not new dynamic failures and not inherited G-12/G-13.

## State and Accessibility Contract

| Category | Element | Resolution |
|---|---|---|
| Empty | No visible target / zero living enemies | Two explicit copydeck states; no firing or fake reticle. |
| Loading | Assets / font / network | Not applicable: synchronous code-drawn materials, no external request. |
| Error | Portrait or insufficient safe area | Explicit problem + remedy; no backend error state exists. |
| Populated | Ammo, counters, enemy HP | Exact visible text; read-only host state carries raw values. |
| Partial | Reload, target lost, active loss | Persistent reload text/progress; ring cleared; input reset. |
| Zero / one / many | Enemy and counter values | Same fixed panel and Chinese copy; no plural reflow. |
| Overflow | Large counters / long seed | Capped display counters; seed/tick/FPS remain debug-only. |
| Long text | CJK copy and system-font fallback | Fixed copydeck, single-line surfaces; dynamic width/contrast checks are NOT RUN. |
| Disabled | Buttons | Not applicable: phase-specific visible actions replace disabled controls; there is no async pending button. |
| Read-only | Form controls | Not applicable: HUD is read-only text, not a form; no editable fields. |
| Destructive | Restart | Explicit pause-surface action; only disposable training state, no persistent records. No timed confirmation. |
| Reduced motion / volume | Settings | Not applicable in Phase 2; ACCESS/AUDIO are Phase 4. No new shake or blink is added. |

Accessibility requirements:

- Canvas receives a concise accessible label for desktop/touch instructions and keyboard focus; focus indicator uses the primary accent.
- One offscreen `role="status" aria-live="polite" aria-atomic="true"` node announces only reload start/end and pause/resume transitions. It does not announce every shot and does not affect layout or gameplay X/Y.
- Reload always has visible loaded ammo, infinite reserve and remaining-time text; ∞ is rendered as text, not an unlabeled icon.
- Pause has a visible `暂停` label plus P keyboard equivalent. Stick has `左摇杆移动` hint. Color is never the sole state carrier.
- All touch hit targets exceed 44×44 CSS px. Pointer cancellation and active loss reset ghost input.
- No blinking target, hidden selection timer, screen shake or rapid flash is introduced. Full reduced-motion settings remain deferred.

## Breakpoint and Orientation Matrix

| Target | Input / orientation | Logical fit and HUD behavior | Evidence state |
|---|---|---|---|
| Desktop Web 960×540 | `touch:false`, landscape | fit=0.75, offsets=(0,0); keyboard HUD, no stick/pause touch drawing | Static calculation only |
| WeChat 844×390 | `touch:true`, landscape simulator | fit=0.5416667, world width≈693.333, offsetX≈75.333, offsetY=0; full-width CSS HUD and bounded safe areas | Static calculation only; not native WeChat proof |
| TapTap 852×393 | `touch:true`, landscape simulator | fit=0.5458333, world width≈698.667, offsetX≈76.667, offsetY=0; same rules and HUD contract | Static calculation only; not native TapTap proof |
| Touch portrait | `cssH>cssW` | Topmost `请横屏游玩` mask; no gameplay input accepted through mask | Dynamic test NOT RUN |
| Small landscape / insufficient safe bounds | CSS width<640 or height<360, or bounded hit regions cannot meet the invariants | `layout.unsupported`; no unreachable controls | Dynamic test NOT RUN |

Viewport names select test presets only. Runtime orientation comes from actual CSS width/height and touch capability, never from a platform-name assumption. Simulator results must not be described as native-app or real-device measurements.

## Six-Point Requirement Proof Matrix

All proof actions below are obligations for implementation/verification; none is marked already passed.

| REQ-ID | UI contract proof | Evidence IDs | Dynamic proof required |
|---|---|---|---|
| INPUT-02 | One left stick, automatic fire, labelled pause, ghost-touch reset | E-CTX-INPUT, E-GAME-TOUCH | Real touch pointer start/drag/release/cancel plus automatic shots on WeChat/TapTap presets |
| INPUT-03 | Same canonical commands and fixed HUD/rules on both input classes | E-CTX-INPUT, E-GAME-CANON | Same 60-tick fixture produces identical position/ammo/cooldown/enemy HP/projectiles/kills hash |
| COMBAT-01 | Legal-target ring follows nearest visible living enemy only | E-CTX-TARGET, E-GAME-RENDER | Near-wall vs far-visible, equidistant ID tie, dead/out-of-range target cases |
| COMBAT-02 | No legal target means no ring/flash/shot/tracer/ammo decrement; reload continues | E-CTX-TARGET, E-GAME-PROJECTILE | Occluded/no-target and no-target reload fixtures; first wall/enemy contact cases |
| COMBAT-03 | Visible `弹匣 n / 24 · 后备 ∞`; only real shots decrement | E-CTX-AMMO | Shots, hits and empty clicks have correct ammo; no ammunition pickup appears |
| COMBAT-04 | Empty magazine enters visible 1.6 s reload and returns to 24 | E-CTX-AMMO | Assert 96 playing ticks, paused/suspended freeze, no firing during reload, accessible text updates |

## UI Considerations

Applicable state considerations resolved: **8 covered, 4 justified N/A, 0 backstop, 0 unresolved at contract level**. Dynamic verification remains NOT RUN and is listed separately.

| Category | Status | Resolution |
|---|---|---|
| Empty / zero / populated | ✅ covered | Copydeck and exact state predicates are declared. |
| Partial / active loss | ✅ covered | Reload, LOS loss, pointer cancellation and blur/visibility behavior are declared. |
| Overflow / long text | ✅ covered | Fixed surfaces, display caps and debug-only seed policy are declared. |
| Error / unsupported | ✅ covered | Portrait and insufficient-space remedies are declared. |
| Loading / disabled / read-only / settings | ✅ covered or justified N/A | Reasons are explicit in the State and Accessibility Contract. |

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| None | None | Not applicable — `Tool: none`, no third-party registry or remote asset |

## Evidence Register

| Evidence ID | Exact source |
|---|---|
| E-CTX-SCOPE | `.planning/phases/02-combat-slice/02-CONTEXT.md:9-12` |
| E-CTX-INPUT | `.planning/phases/02-combat-slice/02-CONTEXT.md:18-21` |
| E-CTX-TARGET | `.planning/phases/02-combat-slice/02-CONTEXT.md:23-27` |
| E-CTX-AMMO | `.planning/phases/02-combat-slice/02-CONTEXT.md:29-33` |
| E-CTX-TEST | `.planning/phases/02-combat-slice/02-CONTEXT.md:35-45,81-89` |
| E-REQ | `.planning/REQUIREMENTS.md:16-27,98-105,111-153` |
| E-GAME-CANON | `feicheng-shichao/game.js:1448-1525,3529-3563` |
| E-GAME-TOUCH | `feicheng-shichao/game.js:1528-1575,3564-3620` |
| E-GAME-RENDER | `feicheng-shichao/game.js:1869-1968` |
| E-GAME-HUD | `feicheng-shichao/game.js:1966-2097` |
| E-GAME-STATE | `feicheng-shichao/game.js:2100-2127` |
| E-GAME-PROJECTILE | `feicheng-shichao/game.js:2623-2645` |
| E-GAME-RULES | `feicheng-shichao/game.json:11-24` |
| E-P1-UI-SPEC | `Error: cannot read "D:\Personal\game\.worktrees\phase2-combat\.planning\phases\01-random-city-core\01-UI-SPEC.md": not found` |
| E-P1-UI-CHECK | `Error: cannot read "D:\Personal\game\.worktrees\phase2-combat\.planning\phases\01-random-city-core\01-UI-CHECK.md": not found` |
| E-P1-BRAND | `Error: cannot read "D:\Personal\game\.worktrees\phase2-combat\.planning\phases\01-random-city-core\01-UI-BRAND-DELTA.md": not found` |
| E-INHERITED-GAPS | `.planning/phases/01-random-city-core/01-VERIFICATION.md:38-45,78-84,129-158`; carried to UI-REVIEW Acceptance Deferred, not counted as new UI warnings |

## Dynamic Verification Obligations — All NOT RUN

| Test ID | Obligation | Current status |
|---|---|---|
| DT-01 | Build current Phase 2 implementation, then run desktop 960×540 `touch:false`, WeChat 844×390 and TapTap 852×393 landscape presets | NOT RUN |
| DT-02 | Measure actual computed hit regions, safe-area overrides, portrait mask and small-landscape fallback | NOT RUN |
| DT-03 | Capture static LOS/no-LOS, firing, empty magazine, reload and all-cleared frames; compare draw order and copy | NOT RUN |
| DT-04 | Exercise pointer capture, second finger, cancel/lostcapture, blur/hidden and restart ownership | NOT RUN |
| DT-05 | Check system/CJK font fallback, copy widths, contrast and screen-reader status text | NOT RUN; font fallback is an obligation, not a blocker |
| DT-06 | Run the six REQ proof fixtures and canonical cross-viewport hash; separately recheck inherited G-12/G-13 | NOT RUN |

No screenshot, FPS, native-platform, real-device or visual-gate pass is asserted by this document.

## Checker Sign-Off

Contract-only review; runtime verification remains NOT RUN.

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS
- [x] Dimension 7 Inventory Provenance: PASS — no installed design-system inventory; `Tool: none`

**Approval:** approved by `ui-specialist` for static contract completeness; dynamic verification NOT RUN
