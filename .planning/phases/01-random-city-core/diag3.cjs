const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const fs = require('node:fs');

function log(line) { try { fs.appendFileSync('D:/Personal/game/.planning/phases/01-random-city-core/diag.log', line + '\n', 'utf8'); } catch {} process.stdout.write(line + '\n'); }

(async () => {
  log('start ' + new Date().toISOString());
  const browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 45000 });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.on('pageerror', error => log('PAGEERROR ' + String(error && error.message || error)));
  log('page ready');
  const t0 = Date.now();
  await page.goto('file:///D:/Personal/game/feicheng-shichao/dist/index.html#test', { waitUntil: 'commit', timeout: 30000 });
  log('goto committed in ' + (Date.now() - t0) + 'ms');
  const tReady0 = Date.now();
  let ready = false;
  try {
    await page.waitForFunction(() => Boolean(window.__phase1Test && window.__phase1Test.ready), null, { timeout: 90000 });
    ready = true;
  } catch (error) { log('ready-wait failed: ' + String(error.message).split('\n')[0]); }
  log('ready=' + ready + ' after ' + (Date.now() - tReady0) + 'ms (total ' + (Date.now() - t0) + 'ms)');
  if (!ready) { await browser.close(); process.exit(1); }
  const bootProbe = await page.evaluate(() => ({
    rafStarts: window.__rafStarts,
    phase: typeof window.__gameState === 'function' ? window.__gameState().phase : null,
    spawnAreaId: (typeof window.__gameState === 'function' && window.__gameState().map) ? window.__gameState().map.spawnAreaId : 'no-map',
    runSeed: window.__phase1Test && window.__phase1Test.snapshot ? window.__phase1Test.snapshot().runSeed : null
  }));
  log('bootProbe ' + JSON.stringify(bootProbe));
  const single = await page.evaluate(() => new Promise(resolve => {
    const t = performance.now();
    try {
      const gen = window.__phase1Test.generate(305419896, 0, {});
      resolve({ ms: Math.round(performance.now() - t), validationOk: gen.validation.ok, spawnArea: gen.map.spawnAreaId, categories: gen.validation.categories, obstacles: gen.map.obstacles.length, cellCount: gen.validation.cellCount, safeSpawnCount: gen.validation.safeSpawnCount });
    } catch (error) { resolve({ ms: Math.round(performance.now() - t), error: String(error && error.message || error) }); }
  }));
  log('single generate ' + JSON.stringify(single));
  await browser.close();
  log('done');
})().catch(error => { log('FATAL ' + String(error && error.stack || error)); process.exitCode = 1; });
