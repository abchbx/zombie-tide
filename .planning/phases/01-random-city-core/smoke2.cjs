const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const fs = require('node:fs');

(async () => {
  const out = { stages: [] };
  const note = (stage, extra) => { out.stages.push({ stage, extra: extra || null }); process.stdout.write(stage + '\n'); };
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(String(error && error.message || error)));
  await page.goto('file:///D:/Personal/game/feicheng-shichao/dist/index.html#test');
  await page.waitForFunction(() => window.__phase1Test && window.__phase1Test.ready, null, { timeout: 6000 });
  note('ready', { pageErrors });
  try {
    const gen = await page.evaluate(() => window.__phase1Test.runGenerationSuite());
    out.gen = gen;
    note('generation-done', { ok: gen.ok, assertions: gen.generatorAssertions, testedSeeds: gen.testedSeeds });
  } catch (error) {
    out.genError = String(error && error.stack || error);
    note('generation-failed', { message: out.genError.split('\n')[0] });
  }
  try {
    const restart = await page.evaluate(() => window.__phase1Test.runRestartSuite(20));
    out.restart = restart;
    note('restart-done', { ok: restart.ok, assertions: restart.restartAssertions, completed: restart.completedRestarts });
  } catch (error) {
    out.restartError = String(error && error.stack || error);
    note('restart-failed', { message: out.restartError.split('\n')[0] });
  }
  out.pageErrors = pageErrors;
  await browser.close();
  fs.writeFileSync('D:/Personal/game/.planning/phases/01-random-city-core/smoke2-out.json', JSON.stringify(out, null, 2), 'utf8');
  note('written');
  const gen = out.gen;
  const restart = out.restart;
  process.stdout.write(JSON.stringify({
    pageErrors,
    gen: gen ? { ok: gen.ok, generatorAssertions: gen.generatorAssertions, testedSeeds: gen.testedSeeds, invalidAccepted: gen.invalidAccepted, unsafeSpawns: gen.unsafeSpawns, normalDisconnected: gen.normalDisconnected, heavyDisconnected: gen.heavyDisconnected, routePairFailures: gen.routePairFailures, introFitFailures: gen.introFitFailures, negativeFixtureFalseAccepts: gen.negativeFixtureFalseAccepts, fixedVectorFailures: gen.fixedVectorFailures, unreproducibleSeeds: gen.unreproducibleSeeds, fxIsolationFailures: gen.fxIsolationFailures, constantRoadHash: gen.constantRoadHash, failed: gen.assertions.filter(a => !a.pass).map(a => a.name) } : null,
    genError: out.genError ? out.genError.split('\n').slice(0, 3).join(' | ') : null,
    restart: restart ? { ok: restart.ok, restartAssertions: restart.restartAssertions, completedRestarts: restart.completedRestarts, previousAreaRepeats: restart.previousAreaRepeats, sameFacingWhenAlternativeAvailable: restart.sameFacingWhenAlternativeAvailable, sameLayoutOnRestart: restart.sameLayoutOnRestart, staleRunEntityIds: restart.staleRunEntityIds, commandCursorReset: restart.commandCursorReset, keyboardListenerSets: restart.keyboardListenerSets, rafStarts: restart.rafStarts, backgroundCatchupTicks: restart.backgroundCatchupTicks, fallbackRate: restart.fallbackRate, failed: (restart.assertions || []).filter(a => !a.pass).map(a => a.name) } : null,
    restartError: out.restartError ? out.restartError.split('\n').slice(0, 3).join(' | ') : null
  }, null, 2) + '\n');
  process.exit(0);
})().catch(error => { console.error(String(error && error.stack || error)); process.exit(1); });
