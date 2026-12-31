const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(String(error && error.message || error)));
  await page.goto('file:///D:/Personal/game/feicheng-shichao/dist/index.html#test');
  try {
    await page.waitForFunction(() => window.__phase1Test && window.__phase1Test.ready, null, { timeout: 6000 });
  } catch (error) {
    console.log(JSON.stringify({ ok: false, stage: 'ready-wait', pageErrors, message: String(error) }));
    await browser.close();
    process.exit(1);
  }
  const smoke = await page.evaluate(() => {
    const api = window.__phase1Test;
    const runAll = api.runAll();
    const gen = api.generate(305419896, 0, {});
    const live = window.__gameState();
    const validation = gen.map ? api.validate(gen.map, { spawn: gen.map.spawn }) : null;
    return {
      explorerAssertions: runAll.explorerAssertions,
      movementAssertions: runAll.movementAssertions,
      traversalSeconds: runAll.traversalSeconds,
      replayDivergences: runAll.replayDivergences,
      failures: runAll.failures,
      livePhase: live ? live.phase : null,
      liveIntroLandmark: live && live.camera ? live.camera.introLandmarkId : null,
      generateOk: gen.ok,
      generateSpawnArea: gen.map ? gen.map.spawnAreaId : null,
      generateValidationOk: validation ? validation.ok : null,
      generateValidation: validation ? validation.categories : null
    };
  });
  console.log(JSON.stringify({ ok: pageErrors.length === 0 && smoke, pageErrors, smoke }, null, 2));
  await browser.close();
})().catch(error => { console.error(String(error)); process.exit(1); });
