'use strict';
// G-10 export HTML touch flow probe (state-based): file:// export title -> touch playing -> pause -> resume -> restart.
// Uses the unconditional window.__gameState() seam on the exported single-file HTML.
const path = require('path');
const fs = require('fs');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

const PHASE = 'D:/Personal/game/.planning/phases/01-random-city-core';
const EXPORT_HTML = 'D:/Personal/game/feicheng-shichao/export/phase1-city-core.html';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('file:///' + EXPORT_HTML.replace(/\\/g, '/'));
  await page.waitForTimeout(1200);
  const gs = () => page.evaluate('window.__gameState ? window.__gameState() : null');
  const results = { errors: pageErrors, checks: {} };
  const active = new Map();
  const pointOnly = id => { const p = active.get(id); return [{ x: p.x, y: p.y, id }]; };
  const touchStart = async (id, x, y) => { active.set(id, { x, y }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pointOnly(id) }); };
  const touchMove = async (id, x, y) => { active.set(id, { x, y }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pointOnly(id) }); };
  const touchEnd = async id => { const pts = pointOnly(id); active.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts }); };

  const titleState = await gs();
  results.checks.titlePhase = titleState && titleState.phase === 'title';
  fs.writeFileSync(path.join(PHASE, '01-g10-export-title.png'), await page.screenshot({ type: 'png' }));

  // Tap the touch start button (center of the layout button rect: w260 h64 at cy+160).
  await touchStart(10, 422, 195); await touchEnd(10);
  await page.waitForTimeout(1900); // intro 60 ticks ~= 1s + settle
  const playState = await gs();
  results.checks.titleTapStartsGame = playState && playState.phase === 'playing';
  fs.writeFileSync(path.join(PHASE, '01-g10-export-playing.png'), await page.screenshot({ type: 'png' }));

  // Drag stick right -> hero.x increases.
  const before = playState.hero.x;
  await touchStart(11, 88, 320);
  for (let i = 1; i <= 8; i++) { await touchMove(11, 88 + i * 14, 320); await page.waitForTimeout(120); }
  await page.waitForTimeout(700);
  const stickState = await gs();
  results.checks.stickDrivesHero = stickState.hero.x - before > 5;
  fs.writeFileSync(path.join(PHASE, '01-g10-export-stick.png'), await page.screenshot({ type: 'png' }));

  // Second finger taps pause while stick still held -> phase paused, hero frozen.
  await touchStart(12, 792, 55); await touchEnd(12);
  await page.waitForTimeout(350);
  const paused1 = await gs();
  await page.waitForTimeout(500);
  const paused2 = await gs();
  results.checks.pauseFreezesHero = paused1.phase === 'paused' && paused2.phase === 'paused' && paused2.hero.x === paused1.hero.x && paused2.tick === paused1.tick;
  fs.writeFileSync(path.join(PHASE, '01-g10-export-paused.png'), await page.screenshot({ type: 'png' }));
  await touchEnd(11);
  await page.waitForTimeout(150);

  // Resume -> playing again and stick-less hero stays put until moved.
  await touchStart(13, 340, 291); await touchEnd(13);
  await page.waitForTimeout(350);
  const resumed1 = await gs();
  await page.waitForTimeout(500);
  const resumed2 = await gs();
  results.checks.resumeRestores = resumed1.phase === 'playing' && resumed2.phase === 'playing' && resumed2.tick > resumed1.tick;

  // Pause -> restart -> new runSeed, playing again.
  const seedBefore = resumed2.runSeed;
  await touchStart(14, 792, 55); await touchEnd(14);
  await page.waitForTimeout(350);
  await touchStart(15, 504, 291); await touchEnd(15);
  await page.waitForTimeout(1900);
  const restarted = await gs();
  results.checks.restartNewMap = restarted.phase === 'playing' && restarted.runSeed !== seedBefore;
  fs.writeFileSync(path.join(PHASE, '01-g10-export-restart.png'), await page.screenshot({ type: 'png' }));

  results.ok = !pageErrors.length
    && results.checks.titlePhase
    && results.checks.titleTapStartsGame
    && results.checks.stickDrivesHero
    && results.checks.pauseFreezesHero
    && results.checks.resumeRestores
    && results.checks.restartNewMap;
  const payload = { suite: 'g10-export-touch', ok: results.ok, checks: results.checks, errors: pageErrors };
  fs.writeFileSync(path.join(PHASE, '01-g10-export-touch-results.json'), JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload));
  await browser.close();
  process.exit(results.ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
