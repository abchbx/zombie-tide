const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const fs = require('node:fs');

function log(line) { try { fs.appendFileSync('D:/Personal/game/.planning/phases/01-random-city-core/diag.log', line + '\n', 'utf8'); } catch {} process.stdout.write(line + '\n'); }

(async () => {
  log('start ' + new Date().toISOString());
  const browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 45000 });
  log('launched ' + browser.version());
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.on('pageerror', error => log('PAGEERROR ' + String(error && error.message || error)));
  log('page ready');
  await page.goto('file:///D:/Personal/game/feicheng-shichao/dist/index.html#test', { waitUntil: 'load', timeout: 30000 });
  log('goto done');
  const ready = await page.evaluate(() => Boolean(window.__phase1Test && window.__phase1Test.ready));
  log('ready=' + ready);
  const bootProbe = await page.evaluate(() => ({
    rafStarts: window.__rafStarts,
    phase: typeof window.__gameState === 'function' ? window.__gameState().phase : null
  }));
  log('bootProbe ' + JSON.stringify(bootProbe));
  const single = await page.evaluate(() => {
    const t0 = performance.now();
    const gen = window.__phase1Test.generate(305419896, 0, {});
    return { ms: Math.round(performance.now() - t0), validationOk: gen.validation.ok, spawnArea: gen.map.spawnAreaId, categories: gen.validation.categories, obstacles: gen.map.obstacles.length, cellCount: gen.validation.cellCount };
  });
  log('single generate ' + JSON.stringify(single));
  const suiteProbe = await page.evaluate(() => new Promise(resolve => {
    const t0 = performance.now();
    let result = null;
    try { result = window.__phase1Test.runGenerationSuite(); } catch (error) { resolve({ ms: Math.round(performance.now() - t0), error: String(error && error.message || error) }); return; }
    resolve({ ms: Math.round(performance.now() - t0), ok: result.ok, generatorAssertions: result.generatorAssertions, testedSeeds: result.testedSeeds, failed: result.assertions.filter(a => !a.pass).map(a => a.name), invalidAccepted: result.invalidAccepted, constantRoadHash: result.constantRoadHash });
  }));
  log('generation suite ' + JSON.stringify(suiteProbe));
  const restartProbe = await page.evaluate(() => new Promise(resolve => {
    const t0 = performance.now();
    try {
      const result = window.__phase1Test.runRestartSuite(20);
      resolve({ ms: Math.round(performance.now() - t0), ok: result.ok, restartAssertions: result.restartAssertions, completedRestarts: result.completedRestarts, failed: (result.assertions || []).filter(a => !a.pass).map(a => a.name), previousAreaRepeats: result.previousAreaRepeats, sameFacingWhenAlternativeAvailable: result.sameFacingWhenAlternativeAvailable, sameLayoutOnRestart: result.sameLayoutOnRestart, staleRunEntityIds: result.staleRunEntityIds, commandCursorReset: result.commandCursorReset, keyboardListenerSets: result.keyboardListenerSets, rafStarts: result.rafStarts, backgroundCatchupTicks: result.backgroundCatchupTicks });
    } catch (error) {
      resolve({ ms: Math.round(performance.now() - t0), error: String(error && error.message || error) });
    }
  }));
  log('restart suite ' + JSON.stringify(restartProbe));
  await browser.close();
  log('done');
})().catch(error => { log('FATAL ' + String(error && error.stack || error)); process.exitCode = 1; });
