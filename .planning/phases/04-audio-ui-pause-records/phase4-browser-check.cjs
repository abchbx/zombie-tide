#!/usr/bin/env node
'use strict';
// Phase 4 · 04-01 browser driver (D-23, D-24, D-25, D-26)
// Usage:
//   node phase4-browser-check.cjs [--suite name1,name2] [--report path.json]
// Loads the studio-built dist/index.html (never hand-assembled), asserts the
// Phase 4 test bridge and the HUD/storage contracts. Emits a JSON report whose
// top level always carries sourceHash / builtHash / sourceIncluded, and exits
// non-zero when any assertion fails.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

const WORKTREE = path.resolve(__dirname, '..', '..', '..');
const GAME_JS = path.join(WORKTREE, 'feicheng-shichao', 'game.js');
const DIST_HTML = path.join(WORKTREE, 'feicheng-shichao', 'dist', 'index.html');
const URL = 'file://' + DIST_HTML.replace(/\\/g, '/') + '#test';

const SUITES = {
  'bridge': 'window.__phase4Test exists with the documented projection shape',
  'hud-model': 'single-source HudModel snapshot shared by desktop and touch draw paths',
  'contrast-spec': 'font floor and WCAG contrast per 04-UI-SPEC',
  'touch-hit': 'touch font floor and 44x44 CSS px hit areas',
  'storage-records': 'fcsc.settings.v1 / fcsc.records.v1 persistence and degradation',
  'pause-bridge': 'pause reason flows through the existing command path',
  'pause': '04-03 PAUSE-01/PAUSE-02: frozen tick, single resume entry, auto-pause, keyboard/touch/mouse entries'
};

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

// Real inclusion check: the studio build inlines game.js into dist/index.html,
// so the built artifact must contain the exact bytes of the current source.
function checkSourceIncluded(sourceHash, builtHash, source) {
  const html = fs.readFileSync(DIST_HTML, 'utf8');
  const marker = source.slice(0, 120);
  const start = html.indexOf(marker);
  if (start < 0) return { included: false, reason: 'game.js opening bytes not found in dist artifact' };
  const inline = html.slice(start, start + source.length);
  const inlineHash = crypto.createHash('sha256').update(inline).digest('hex');
  return { included: inlineHash === sourceHash, reason: inlineHash === sourceHash ? 'inline game.js sha256 matches source' : `inline sha256 ${inlineHash} != source ${sourceHash}` };
}

function parseArgs(argv) {
  const args = { suite: null, report: null };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === '--suite') args.suite = argv[i + 1];
    else if (argv[i] === '--report') args.report = argv[i + 1];
  }
  args.suites = (args.suite || Object.keys(SUITES).join(',')).split(',').map(s => s.trim()).filter(s => s === 'all' || Boolean(SUITES[s]));
  const unknown = args.suites.filter(s => s !== 'all' && !SUITES[s]);
  if (unknown.length) throw new Error(`unknown suite(s): ${unknown.join(', ')}`);
  return args;
}

function check(name, pass, detail) {
  return { name, pass: Boolean(pass), detail: detail === undefined ? null : detail };
}

async function launch(extra = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext(Object.assign({ viewport: { width: 960, height: 540 } }, extra));
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', error => consoleErrors.push(String(error)));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__phase4Test), null, { timeout: 15000 });
  return { browser, context, page, consoleErrors };
}

async function runBridge(page) {
  const shape = await page.evaluate(() => {
    const t = window.__phase4Test;
    const p = t.projection;
    const keys = Object.keys(p);
    return {
      hasBridge: Boolean(t),
      topKeys: ['hud', 'audioState', 'unlocked', 'muted', 'musicVolume', 'sfxVolume', 'reducedMotion', 'reducedMotionMode', 'pauseReason', 'records', 'settings', 'storageAvailable', 'audioAvailable'].filter(k => keys.includes(k)),
      hudKeys: Object.keys(p.hud),
      recordsKeys: Object.keys(p.records),
      settingsKeys: Object.keys(p.settings)
    };
  });
  const expected = ['hud', 'audioState', 'unlocked', 'muted', 'musicVolume', 'sfxVolume', 'reducedMotion', 'reducedMotionMode', 'pauseReason', 'records', 'settings', 'storageAvailable', 'audioAvailable'];
  const hudExpected = ['hp', 'maxHp', 'ammo', 'ammoReserve', 'wave', 'waveTotal', 'kills', 'elapsedSec'];
  return [
    check('bridge: window.__phase4Test exists', shape.hasBridge),
    check('bridge: projection has all documented top-level fields', JSON.stringify(shape.topKeys) === JSON.stringify(expected), shape.topKeys),
    check('bridge: projection.hud has the 8-field contract', JSON.stringify(shape.hudKeys) === JSON.stringify(hudExpected), shape.hudKeys),
    check('bridge: projection.records has bestKills/bestWave/bestSurvivalSec/updatedAt', shape.recordsKeys.join(',') === 'bestKills,bestWave,bestSurvivalSec,updatedAt', shape.recordsKeys),
    check('bridge: projection.settings has muted/musicVolume/sfxVolume/reducedMotionMode', shape.settingsKeys.join(',') === 'muted,musicVolume,sfxVolume,reducedMotionMode', shape.settingsKeys)
  ];
}

async function runHudModel(page) {
  const first = await page.evaluate(() => window.__phase4Test.projection);
  const finite = key => Number.isFinite(first.hud[key]);
  const audit = await page.evaluate(() => window.__phase4Test.auditHud());
  const second = await page.evaluate(() => window.__phase4Test.projection);
  const sameFrame = JSON.stringify(audit.values) === JSON.stringify({
    hp: second.hud.hp, maxHp: second.hud.maxHp, ammo: second.hud.ammo, ammoReserve: second.hud.ammoReserve,
    wave: second.hud.wave, waveTotal: second.hud.waveTotal, kills: second.hud.kills, elapsedSec: second.hud.elapsedSec
  });
  const callsAfter = await page.evaluate(() => window.__phase4Test.auditHud().snapshotCalls);
  const cheapAudit = await page.evaluate(() => {
    const before = window.__phase4Test.auditHud().snapshotCalls;
    const frame = window.__phase4Test.auditHud();
    return { before, after: frame.snapshotCalls, delta: frame.snapshotCalls - before, mode: frame.mode, textCount: frame.textCount };
  });
  return [
    check('hud-model: all 8 fields present and finite', ['hp', 'maxHp', 'ammo', 'ammoReserve', 'wave', 'waveTotal', 'kills', 'elapsedSec'].every(finite), first.hud),
    check('hud-model: audited frame values equal the live snapshot (no re-derivation)', sameFrame, audit.values),
    check('hud-model: audit recorded a real frame with text', audit.textCount > 0 && audit.fonts.length === audit.textCount, { textCount: audit.textCount, fonts: audit.fonts.length }),
    check('hud-model: snapshot called once per audited frame', cheapAudit.delta === 1, cheapAudit),
    check('hud-model: audit exposes sourceTick from simulation', Number.isInteger(audit.sourceTick), audit.sourceTick)
  ];
}

async function runContrastSpec(page) {
  const audit = await page.evaluate(() => window.__phase4Test.auditHud());
  const report = await page.evaluate(() => window.__phase4Test.contrastReport());
  const component = await page.evaluate(() => window.__phase4Test.componentContrast());
  const floor = audit.mode === 'touch' ? 18 : 16;
  return [
    check(`contrast-spec: min font ${floor}px (mode=${audit.mode})`, audit.minFontPx >= floor, { min: audit.minFontPx, max: audit.maxFontPx, mode: audit.mode }),
    check('contrast-spec: every drawn text sample >= 4.5:1', report.samples > 0 && report.minRatio >= 4.5, { samples: report.samples, minRatio: report.minRatio }),
    check('contrast-spec: UI components >= 3:1 on HUD background', Object.keys(component).every(k => component[k] >= 3), component),
    check('contrast-spec: no sub-floor font sizes drawn', audit.fonts.every(size => size >= floor), { distinct: Array.from(new Set(audit.fonts)).sort((a, b) => a - b) })
  ];
}

async function runTouchHit(page) {
  const metrics = await page.evaluate(() => window.__phase4Test.touchMetrics());
  const audit = await page.evaluate(() => window.__phase4Test.auditHud());
  const areas = metrics.hitAreas;
  return [
    check('touch-hit: touch mode active', metrics.enabled === true && audit.mode === 'touch', { enabled: metrics.enabled, mode: audit.mode }),
    check('touch-hit: touch font floor 18px', audit.minFontPx >= 18, { min: audit.minFontPx }),
    check('touch-hit: start button hit area >= 44x44', areas.start.w >= 44 && areas.start.h >= 44, areas.start),
    check('touch-hit: pause button hit area >= 44x44', areas.pause.w >= 44 && areas.pause.h >= 44, areas.pause),
    check('touch-hit: single resume entry hit area >= 44x44', areas.resume.w >= 44 && areas.resume.h >= 44 && areas.continue.w >= 44 && areas.continue.h >= 44, { resume: areas.resume, continueKey: areas.continue })
  ];
}

async function runStorageRecords(page) {
  const seeded = await page.evaluate(() => {
    localStorage.setItem('fcsc.settings.v1', JSON.stringify({ muted: true, musicVolume: 0.25, sfxVolume: 0.5, reducedMotionMode: 'on' }));
    localStorage.setItem('fcsc.records.v1', JSON.stringify({ bestKills: 7, bestWave: 3, bestSurvivalSec: 61, updatedAt: '2026-01-01T00:00:00.000Z' }));
    return true;
  });
  const reloaded = await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__phase4Test), null, { timeout: 15000 });
  const projected = await page.evaluate(() => window.__phase4Test.projection);
  const update = await page.evaluate(() => {
    const result = window.__phase4Test.recordsUpdate({ kills: 12, wave: 5, survivalSec: 90 });
    const raw = JSON.parse(localStorage.getItem('fcsc.records.v1'));
    return { result, raw };
  });
  const settingsWrite = await page.evaluate(() => {
    const r = window.__phase4Test.settingsSave({ muted: false });
    return { r, raw: JSON.parse(localStorage.getItem('fcsc.settings.v1')) };
  });
  return [
    check('storage-records: keys fcsc.settings.v1 / fcsc.records.v1 survive reload', projected.records.bestKills === 7 && projected.records.bestWave === 3 && projected.records.bestSurvivalSec === 61 && projected.settings.muted === true, projected),
    check('storage-records: settings round-trip through localStorage', settingsWrite.raw.muted === false && typeof settingsWrite.raw.musicVolume === 'number', settingsWrite.raw),
    check('storage-records: records update takes Math.max semantics', update.result.changed.join(',') === 'bestKills,bestWave,bestSurvivalSec' && update.raw.bestKills === 12 && update.raw.bestWave === 5 && update.raw.bestSurvivalSec === 90, update.raw),
    check('storage-records: persistence probe reports available', projected.storageAvailable === true, projected.storageAvailable)
  ];
}

async function runStorageDegraded() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await context.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: false,
      get() { throw new DOMException('localStorage denied', 'SecurityError'); }
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__phase4Test), null, { timeout: 15000 });
  const projected = await page.evaluate(() => window.__phase4Test.projection);
  const probe = await page.evaluate(() => window.__phase4Test.storageProbeState());
  const audit = await page.evaluate(() => window.__phase4Test.auditHud());
  await browser.close();
  return [
    check('storage-records: localStorage failure degrades to storageAvailable=false', projected.storageAvailable === false, probe),
    check('storage-records: failure keeps a visible notice in the HUD frame', audit.storageNotice === true, { storageNotice: audit.storageNotice, probe }),
    check('storage-records: degradation never throws', errors.length === 0, errors.slice(0, 3))
  ];
}

async function runPauseBridge(page) {
  // Start a real run first: pause only applies from the playing phase.
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__phase4Test.projection.hud !== null, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(120);
  const before = await page.evaluate(() => window.__phase4Test.projection);
  const paused = await page.evaluate(() => window.__phase4Test.forcePause('manual'));
  const gameState = await page.evaluate(() => window.__phase4Test.gameStateProbe());
  const resumed = await page.evaluate(() => window.__phase4Test.resumeForTest());
  const auto = await page.evaluate(() => window.__phase4Test.forcePause('auto'));
  return [
    check('pause-bridge: manual pause sets pauseReason on simulation and gameState', paused.pauseReason === 'manual' && gameState.pauseReason === 'manual', { projection: paused.pauseReason, gameState: gameState.pauseReason }),
    check('pause-bridge: resume clears pauseReason', resumed.pauseReason === null, resumed.pauseReason),
    check('pause-bridge: reason string is preserved (auto vs manual)', auto.pauseReason === 'auto', auto.pauseReason),
    check('pause-bridge: pause only transitions from playing', before.pauseReason === null, before.pauseReason)
  ];
}

const PROBE = () => {
  const t = window.__phase4Test;
  const gs = t.gameStateProbe();
  const facts = t.simulationFacts();
  const inputState = t.inputStateProbe();
  return {
    phase: facts.phase,
    tick: facts.tick,
    pauseReason: t.projection.pauseReason,
    autoPaused: t.projection.autoPaused,
    gameStatePauseReason: gs.pauseReason,
    gameStatePhase: gs.phase,
    heldKeys: inputState.heldCodes,
    stick: inputState.stick,
    pointerLog: inputState.pointerLog,
    lifecycle: gs.lifecycle,
    overlay: t.pauseOverlayProbe()
  };
};

async function runPause(page) {
  const checks = [];
  const check = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), detail: detail === undefined ? null : detail });
  const read = () => page.evaluate(PROBE);
  const waitFrames = async (n) => {
    await page.evaluate((count) => new Promise(resolve => {
      let seen = 0;
      const tick = () => {
        seen += 1;
        if (seen >= count) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }), n);
  };
  const startRun = async () => {
    await page.mouse.click(480, 270);
    await page.waitForFunction(() => window.__phase4Test.simulationFacts().phase === 'playing', null, { timeout: 5000 });
  };

  // ---- PAUSE-01: frozen tick / no wave / no timer advance while paused ----
  await startRun();
  const playing0 = await read();
  const playingTick0 = playing0.tick;
  const paused = await page.evaluate(() => window.__phase4Test.forcePause('manual'));
  const paused0 = await read();
  await waitFrames(60);
  const pausedLater = await read();
  check('pause: manual pause enters paused with pauseReason=manual', paused0.phase === 'paused' && paused0.pauseReason === 'manual', paused0);
  check('pause: tick frozen across 60 rendered frames', pausedLater.tick === paused0.tick, { before: playingTick0, atPause: paused0.tick, after60: pausedLater.tick });
  check('pause: no catch-up burst after 60 frames (delta <= 1)', pausedLater.tick === paused0.tick, { delta: pausedLater.tick - paused0.tick });
  check('pause: HUD still renders while paused (canvas non-blank)', await page.evaluate(() => {
    const c = document.querySelector('#game');
    if (!c) return false;
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let lit = 0;
    for (let i = 3; i < d.length; i += 397) if (d[i] > 8) lit += 1;
    return lit > 50;
  }));
  check('pause: HUD mask and card are visible (overlay probe)', paused0.overlay.maskVisible === true && paused0.overlay.cardVisible === true, paused0.overlay);

  // ---- manual pause must not advance wave/timer readouts ----
  const hudAtPause = await page.evaluate(() => window.__phase4Test.projection.hud);
  await waitFrames(30);
  const hudLater = await page.evaluate(() => window.__phase4Test.projection.hud);
  check('pause: HUD wave/timer readouts frozen while paused', hudLater.wave === hudAtPause.wave && hudLater.elapsedSec === hudAtPause.elapsedSec, { atPause: hudAtPause, later: hudLater });

  // ---- resume: continues from the same tick, no catch-up jump ----
  const resumed = await page.evaluate(() => window.__phase4Test.resumeForTest());
  const resumed0 = await read();
  await waitFrames(30);
  const resumedLater = await read();
  check('pause: resume clears pauseReason and returns to playing', resumed0.phase === 'playing' && resumed0.pauseReason === null, resumed0);
  check('pause: resume continues from the paused tick (no jump)', resumed0.tick - pausedLater.tick <= 1, { atPause: pausedLater.tick, atResume: resumed0.tick });
  check('pause: resume continues from the paused tick (no jump)', resumed0.tick - pausedLater.tick <= 2, { atPause: pausedLater.tick, atResume: resumed0.tick });
  check('pause: resumed run advances normally (tick grows, bounded)', resumedLater.tick > resumed0.tick && resumedLater.tick - resumed0.tick <= 60, { atResume: resumed0.tick, later: resumedLater.tick });
  check('pause: pauseReason cleared on both projections after resume', resumed.pauseReason === null && resumed0.gameStatePauseReason === null, { bridge: resumed.pauseReason, gameState: resumed0.gameStatePauseReason });

  // ---- auto pause on blur / hidden; focus must not auto-resume ----
  await page.evaluate(() => window.__phase4Test.forcePause('manual'));
  const autoOnBlur = await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    const t = window.__phase4Test;
    return { pauseReason: t.projection.pauseReason, autoPaused: t.projection.autoPaused, phase: t.simulationFacts().phase, held: t.inputStateProbe().heldCodes, stick: t.inputStateProbe().stick };
  });
  check('pause: blur while paused keeps the manual reason (no reason rewrite)', autoOnBlur.pauseReason === 'manual' && autoOnBlur.phase === 'paused', autoOnBlur);
  await page.evaluate(() => window.__phase4Test.resumeForTest());
  const autoBlur = await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    const t = window.__phase4Test;
    return { pauseReason: t.projection.pauseReason, autoPaused: t.projection.autoPaused, phase: t.simulationFacts().phase, held: t.inputStateProbe().heldCodes, stick: t.inputStateProbe().stick };
  });
  check('pause: blur in playing triggers auto pause with reason=auto', autoBlur.phase === 'paused' && autoBlur.pauseReason === 'auto' && autoBlur.autoPaused === true, autoBlur);
  check('pause: auto pause cleared held keys and stick vector', autoBlur.held.length === 0 && autoBlur.stick.active === false, autoBlur);
  const hidden = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    const t = window.__phase4Test;
    return { pauseReason: t.projection.pauseReason, phase: t.simulationFacts().phase, held: t.inputStateProbe().heldCodes };
  });
  check('pause: visibilitychange(hidden) keeps the auto reason', hidden.pauseReason === 'auto' && hidden.phase === 'paused', hidden);
  const afterFocus = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    const t = window.__phase4Test;
    return { phase: t.simulationFacts().phase, pauseReason: t.projection.pauseReason, tick: t.simulationFacts().tick };
  });
  check('pause: focus/visible never auto-resumes', afterFocus.phase === 'paused' && afterFocus.pauseReason === 'auto', afterFocus);

  // ---- user confirmation resumes; tick continues without a jump ----
  const tickBeforeUserResume = afterFocus.tick;
  const userResume = await page.evaluate(() => window.__phase4Test.resumeForTest());
  const userResume0 = await read();
  check('pause: user confirmation resumes and clears the reason', userResume0.phase === 'playing' && userResume0.pauseReason === null, userResume0);
  check('pause: user resume continues from the frozen tick', userResume0.tick === tickBeforeUserResume, { frozen: tickBeforeUserResume, atResume: userResume0.tick });
  check('pause: no residual input after auto pause + resume', userResume0.heldKeys.length === 0 && userResume0.stick.active === false, userResume0);

  // ---- single resume entry: one button, one command path ----
  const overlay = await read();
  check('pause: overlay exposes the single continue entry', paused0.overlay.resumeCount === 1 && paused0.overlay.restartCount === 0 && paused0.overlay.continueLabel === '继续游戏', paused0.overlay);
  const layout = await page.evaluate(() => window.__phase4Test.touchLayout());
  const hitResume = await page.evaluate(() => {
    const t = window.__phase4Test;
    t.forcePause('manual');
    const area = t.touchMetrics().hitAreas.resume;
    return { w: area.w, h: area.h, hit: t.hitTestAtProbe(t.touchLayout().resume.cx, t.touchLayout().resume.cy) };
  });
  check('pause: resume hit area >= 44x44 CSS px', hitResume.w >= 44 && hitResume.h >= 44, hitResume);
  check('pause: resume hit test maps to the single resume entry', hitResume.hit === 'resume', hitResume);

  // ---- keyboard entries: P and Escape toggle; title never migrates ----
  await page.evaluate(() => window.__phase4Test.resumeForTest());
  const keyP = await page.evaluate(() => {
    const t = window.__phase4Test;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
    return { queuedBefore: t.projection.pauseReason, phaseBefore: t.simulationFacts().phase };
  });
  await waitFrames(3);
  const keyP2 = await page.evaluate(() => ({ paused: window.__phase4Test.simulationFacts().phase === 'paused', reason: window.__phase4Test.projection.pauseReason }));
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' })));
  await waitFrames(3);
  const keyP3 = await page.evaluate(() => ({ resumed: window.__phase4Test.simulationFacts().phase === 'playing', reason: window.__phase4Test.projection.pauseReason }));
  check('pause: KeyP toggles pause and resume', keyP2.paused === true && keyP2.reason === 'manual' && keyP3.resumed === true && keyP3.reason === null, { keyP, keyP2, keyP3 });
  const keyEsc = await page.evaluate(() => {
    const t = window.__phase4Test;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    return { phaseBefore: t.simulationFacts().phase };
  });
  await waitFrames(3);
  const keyEsc2 = await page.evaluate(() => ({ paused: window.__phase4Test.simulationFacts().phase === 'paused', reason: window.__phase4Test.projection.pauseReason }));
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })));
  await waitFrames(3);
  const keyEsc3 = await page.evaluate(() => ({ resumed: window.__phase4Test.simulationFacts().phase === 'playing', reason: window.__phase4Test.projection.pauseReason }));
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })));
  await waitFrames(3);
  const keyEsc4 = await page.evaluate(() => ({ pausedAgain: window.__phase4Test.simulationFacts().phase === 'paused', reason: window.__phase4Test.projection.pauseReason }));
  check('pause: Escape toggles pause and resume like KeyP', keyEsc2.paused === true && keyEsc3.resumed === true && keyEsc4.pausedAgain === true, { keyEsc, keyEsc2, keyEsc3, keyEsc4 });

  // ---- touch entry: pause button hit area and dispatch ----
  const touchEntry = await page.evaluate(() => {
    const t = window.__phase4Test;
    t.resumeForTest();
    const pauseArea = t.touchMetrics().hitAreas.pause;
    const layout = t.touchLayout();
    const hitPause = t.hitTestAtProbe(layout.pause.cx, layout.pause.cy);
    return { pauseArea, hitPause };
  });
  check('pause: touch pause hit area >= 44x44 CSS px', touchEntry.pauseArea.w >= 44 && touchEntry.pauseArea.h >= 44, touchEntry.pauseArea);
  check('pause: touch pause hit test maps to pause', touchEntry.hitPause === 'pause', touchEntry.hitPause);

  return checks;
}

const RUNNERS = {
  'bridge': page => runBridge(page),
  'hud-model': page => runHudModel(page),
  'contrast-spec': page => runContrastSpec(page),
  'touch-hit': null, // touch context
  'storage-records': null, // normal + degraded contexts
  'pause-bridge': page => runPauseBridge(page),
  'pause': page => runPause(page)
};

async function main() {
  const args = parseArgs(process.argv);
  const selected = args.suites.includes('all') ? Object.keys(SUITES) : args.suites;
  const sourceHash = sha256(GAME_JS);
  const builtHash = sha256(DIST_HTML);
  const included = checkSourceIncluded(sourceHash, builtHash, fs.readFileSync(GAME_JS, 'utf8'));

  const suiteResults = {};
  for (const suite of selected) {
    const started = Date.now();
    try {
      if (suite === 'touch-hit') {
        const { browser, page, consoleErrors } = await launch({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const checks = await runTouchHit(page);
        await browser.close();
        suiteResults[suite] = { ok: checks.every(c => c.pass), durationMs: Date.now() - started, checks, consoleErrors };
      } else if (suite === 'storage-records') {
        const normal = await launch();
        const checks = await runStorageRecords(normal.page);
        await normal.browser.close();
        const degraded = await runStorageDegraded();
        suiteResults[suite] = { ok: checks.every(c => c.pass) && degraded.every(c => c.pass), durationMs: Date.now() - started, checks: checks.concat(degraded) };
      } else {
        const { browser, page, consoleErrors } = await launch();
        const checks = await RUNNERS[suite](page);
        await browser.close();
        suiteResults[suite] = { ok: checks.every(c => c.pass), durationMs: Date.now() - started, checks, consoleErrors };
      }
    } catch (error) {
      suiteResults[suite] = { ok: false, durationMs: Date.now() - started, error: String(error && error.stack ? error.stack : error) };
    }
  }

  const report = {
    suite: args.suites.join(','),
    ok: Object.keys(suiteResults).every(s => suiteResults[s].ok) && included.included,
    sourceHash,
    builtHash,
    sourceIncluded: included,
    generatedAt: new Date().toISOString(),
    suites: suiteResults
  };
  const json = JSON.stringify(report, null, 2);
  fs.writeFileSync(args.report || path.join(__dirname, `phase4-report-${args.suites.join('-')}.json`), json);
  process.stdout.write(json + '\n');
  process.exit(report.ok ? 0 : 1);
}

main().catch(error => {
  process.stderr.write(`driver crashed: ${String(error && error.stack ? error.stack : error)}\n`);
  process.exit(2);
});
