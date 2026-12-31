/* Phase 1 browser acceptance driver. Uses the studio-bundled Playwright Core and system Chrome. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

const WORKSPACE = 'D:/Personal/game';
const PHASE = path.join(WORKSPACE, '.planning/phases/01-random-city-core');
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}
const suite = option('--suite', 'explorer-test-results');
const project = path.resolve(option('--project', path.join(WORKSPACE, 'feicheng-shichao')));
const output = path.resolve(option('--report', option('--output', path.join(PHASE, '01-explorer-test-results.json'))));
const baseline = option('--baseline', 'implementation');
const fast = args.includes('--fast');

function readJsonIfExists(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}
function number(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}
function round(value) {
  return Number.isFinite(value) ? Math.round(value * 1000000) / 1000000 : null;
}
function officialContent(value) {
  return value && (value.structuredContent || (value.response && value.response.result && value.response.result.structuredContent) || (value.result && value.result.structuredContent)) || null;
}
async function settleFrame(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

(async () => {
  const result = {
    schema: 2,
    suite,
    baseline,
    generatedAt: new Date().toISOString(),
    driver: 'phase1-browser-check.cjs',
    browser: { channel: 'chrome', headless: true },
    viewport: { width: 1280, height: 720, dpr: 1 },
    project,
    explorerAssertions: 0,
    movementAssertions: 0,
    replayDivergences: null,
    diagonalDistanceDelta: null,
    nextTickStopFailures: null,
    slideFailures: null,
    sweepContactCap: null,
    cameraBlankPixels: null,
    traversalSeconds: null,
    autoplayDisplacement: 0,
    autoplayCommandViolations: 0,
    slotRenderTickChanges: null,
    heroOffScreen: 0,
    heroOnScreen: false,
    fpsMin: null,
    introTicks: null,
    mapSeed: null,
    mapValidation: null,
    map: null,
    movementReport: null,
    cases: {},
    phaseHistory: [],
    pageErrors: [],
    errors: [],
    externalRequests: [],
    failures: [],
    screenshots: {},
    slots: {},
    api: null,
    live: {},
    testGate: { productionExposed: null, testExposed: false, productionFixtureCount: null },
    autoplayViolationProbe: null,
    officialPlaytest: (() => { const structuredContent = officialContent(readJsonIfExists(path.join(PHASE, '01-official-playtest.json'))); return structuredContent ? { structuredContent } : null; })(),
    build: (() => { const structuredContent = officialContent(readJsonIfExists(path.join(PHASE, '01-final-build.json'))); return structuredContent ? { structuredContent } : null; })(),
    exportResult: (() => { const structuredContent = officialContent(readJsonIfExists(path.join(PHASE, '01-export-result.json'))); return structuredContent ? { structuredContent } : null; })(),
    finalExport: (() => { const structuredContent = officialContent(readJsonIfExists(path.join(PHASE, '01-final-export.json'))); return structuredContent ? { structuredContent } : null; })(),
    exportBytes: null,
    buildCurrent: false,
    exportCurrent: false,
    buildExportMatch: false,
    clean: false,
    ok: false
  };
  const fpsSamples = [];

  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.on('pageerror', error => result.errors.push(String(error && error.message || error)));
    page.on('console', message => {
      if (message.type() === 'error') result.errors.push(message.text());
    });
    page.on('request', request => {
      const url = request.url();
      if (/^https?:\/\//i.test(url)) result.externalRequests.push(url);
    });

    const distFile = path.join(project, 'dist/index.html');
    const exportTarget = path.resolve(option('--target', path.join(project, 'export/phase1-city-core.html')));
    const loadFile = suite === 'export' ? exportTarget : distFile;
    await page.goto(pathToFileURL(loadFile).href + (suite === 'export' ? '' : '#test'), { waitUntil: 'load', timeout: 30000 });

    if (['geometry', 'facing', 'replay', 'performance', 'all', 'export'].includes(suite)) {
      const gameSource = fs.readFileSync(path.join(project, 'game.js'), 'utf8');
      const distText = fs.readFileSync(distFile, 'utf8');
      result.buildCurrent = distText.includes(gameSource);
      const check = (condition, message) => { if (!condition) result.failures.push(message); };
      if (suite !== 'export') {
        try { await page.waitForFunction(() => Boolean(window.__phase1Test && window.__phase1Test.ready), null, { timeout: 30000 }); result.testGate.testExposed = true; }
        catch (error) { result.failures.push('__phase1Test.ready was not exposed: ' + String(error.message || error).split('\n')[0]); }
      }
      const copy = report => { for (const [key, value] of Object.entries(report || {})) if (value !== undefined) result[key] = value; };
      const savePerformanceScreenshot = report => {
        if (report && typeof report.screenshotData === 'string' && report.screenshotData.startsWith('data:image/png;base64,')) {
          const file = path.join(PHASE, '01-performance.png');
          fs.writeFileSync(file, Buffer.from(report.screenshotData.slice(report.screenshotData.indexOf(',') + 1), 'base64'));
          result.screenshots.performance = file;
          delete report.screenshotData;
        }
      };
      if (suite === 'geometry') {
        const report = await page.evaluate(() => window.__phase1Test.runGeometryFixtures());
        result.geometry = report;
        copy(report);
      } else if (suite === 'facing') {
        const report = await page.evaluate(() => window.__phase1Test.runSpawnFacingRegression(12));
        result.spawnFacing = report;
        copy(report);
        if (!report.ok || report.spawnFacingSeeds !== 12 || report.spawnFacingMismatches !== 0 || report.legalFacingMappings !== 8 || report.legalFacingMismatches !== 0 || !report.defaultHeadingPreserved) result.failures.push('spawnFacing directional regression failed');
      } else if (suite === 'replay') {
        const seeds = number(parseInt(option('--seeds', '100'), 10), 100);
        const ticks = number(parseInt(option('--ticks', '1200'), 10), 1200);
        const report = await page.evaluate(options => window.__phase1Test.runReplayMatrix(options), { seedCount: seeds, ticks });
        result.replay = report;
        copy(report);
      } else if (suite === 'performance') {
        const report = await page.evaluate(() => window.__phase1Test.runPerformance());
        savePerformanceScreenshot(report);
        result.performance = report;
        copy(report);
      } else if (suite === 'all') {
        const seeds = number(parseInt(option('--seeds', '10000'), 10), 10000);
        const windowCount = 10;
        const windowSize = Math.floor(seeds / windowCount);
        const runWindow = async (start, count) => page.evaluate(async ({ start, count }) => {
          const api = window.__phase1Test;
          api.startSeedRun(start, count);
          for (;;) {
            const status = api.getSeedRunStatus();
            if (status.finished) return status;
            await new Promise(resolve => setTimeout(resolve, 10));
          }
        }, { start, count });
        const report = await page.evaluate(maxSeeds => window.__phase1Test.runAll({ maxSeeds }), seeds);
        result.multiWindow = [];
        for (let index = 0; index < windowCount; index += 1) result.multiWindow.push(await runWindow(index * windowSize + 1, windowSize));
        if (report.performance) savePerformanceScreenshot(report.performance);
        result.api = report;
        copy(report);
        const windowTotals = result.multiWindow.reduce((sum, item) => {
          sum.testedSeeds += item.testedSeeds || 0;
          for (const key of ['fallbacks', 'repairs', 'attempts', 'invalidAccepted', 'unsafeSpawns', 'normalDisconnected', 'heavyDisconnected', 'routePairFailures', 'introFitFailures', 'failedCaseReplayMismatches']) sum[key] += item.totals && item.totals[key] || 0;
          return sum;
        }, { testedSeeds: 0, fallbacks: 0, repairs: 0, attempts: 0, invalidAccepted: 0, unsafeSpawns: 0, normalDisconnected: 0, heavyDisconnected: 0, routePairFailures: 0, introFitFailures: 0, failedCaseReplayMismatches: 0 });
        const fullTotals = report.seeds && report.seeds.totals || {};
        const mismatch = [];
        for (const key of Object.keys(windowTotals)) {
          const actual = key === 'testedSeeds' ? report.testedSeeds : fullTotals[key];
          if (actual !== windowTotals[key]) mismatch.push({ key, windows: windowTotals[key], full: actual });
        }
        const windowWitnesses = result.multiWindow.flatMap(item => item.witnesses || []).sort((a, b) => a.seed - b.seed);
        const fullWitnesses = (report.seeds && report.seeds.witnesses || []).slice().sort((a, b) => a.seed - b.seed);
        if (JSON.stringify(windowWitnesses) !== JSON.stringify(fullWitnesses)) mismatch.push({ key: 'witnesses', windows: windowWitnesses.length, full: fullWitnesses.length });
        result.multiWindowTotals = windowTotals;
        result.multiWindowMismatchCount = mismatch.length;
        result.multiWindowMismatches = mismatch;
      } else if (suite === 'export') {
        result.exportBytes = fs.existsSync(exportTarget) ? fs.statSync(exportTarget).size : null;
        result.exportCurrent = fs.existsSync(exportTarget) && fs.readFileSync(exportTarget, 'utf8').includes(gameSource);
        const state = readJsonIfExists(path.join(project, '.studio/state.json'));
        const exportEvidence = officialContent(result.exportResult);
        result.exportProvenance = { stateBuildId: state && state.build && state.build.buildId, exportBuildId: exportEvidence && exportEvidence.buildId, target: exportTarget };
        result.buildExportMatch = Boolean(result.exportCurrent && result.buildCurrent && result.exportProvenance.stateBuildId && result.exportProvenance.stateBuildId === result.exportProvenance.exportBuildId);
        await page.waitForFunction(() => typeof window.__gameState === 'function', null, { timeout: 20000 });
        result.screenshots.exportTitle = path.join(PHASE, '01-export-title.png');
        await page.screenshot({ path: result.screenshots.exportTitle });
        const title = await page.evaluate(() => window.__gameState());
        result.phaseHistory.push(title.phase);
        await page.keyboard.press('Enter');
        await page.waitForTimeout(250);
        const before = await page.evaluate(() => window.__gameState());
        result.phaseHistory.push(before.phase);
        await page.keyboard.down('w'); await page.keyboard.down('d');
        await page.waitForTimeout(500);
        await page.keyboard.up('w'); await page.keyboard.up('d');
        const after = await page.evaluate(() => window.__gameState());
        result.live.manual = { before, after, displacement: Math.hypot(after.hero.x - before.hero.x, after.hero.y - before.hero.y) };
        result.autoplayDisplacement = result.live.manual.displacement;
        result.screenshots.exportPlaying = path.join(PHASE, '01-export-playing.png');
        await page.screenshot({ path: result.screenshots.exportPlaying });
        const seedBeforeRestart = after.layoutSeed;
        await page.keyboard.press('r');
        await page.waitForFunction(beforeSeed => {
          const state = window.__gameState();
          return state && state.phase === 'playing' && state.layoutSeed !== beforeSeed;
        }, seedBeforeRestart, { timeout: 10000 });
        await page.waitForTimeout(1100);
        const restarted = await page.evaluate(() => window.__gameState());
        result.live.restart = { beforeSeed: seedBeforeRestart, afterSeed: restarted.layoutSeed, beforeRunSeed: after.runSeed, afterRunSeed: restarted.runSeed, tick: restarted.tick, phase: restarted.phase };
        result.phaseHistory.push(restarted.phase);
        result.screenshots.exportRestart = path.join(PHASE, '01-export-restart.png');
        await page.screenshot({ path: result.screenshots.exportRestart });
        result.fpsMin = Number.isFinite(restarted.fps) ? restarted.fps : null;
        result.heroOffScreen = [before, after, restarted].filter(state => state.heroOnScreen === false).length;
        result.heroOnScreen = result.heroOffScreen === 0;
        result.testGate.productionExposed = await page.evaluate(() => typeof window.__phase1Test !== 'undefined');
        result.testGate.productionFixtureCount = restarted.enemies.length;
        check(result.live.restart.beforeSeed !== result.live.restart.afterSeed && restarted.phase === 'playing', 'export restart did not create a new playing map');
      }
      result.pageErrors = result.errors.slice();
      result.phaseHistory = [...new Set(result.phaseHistory)];
      if (suite === 'geometry') {
        check(result.geometryAssertions >= 30, `geometryAssertions ${result.geometryAssertions} < 30`);
        check(result.unifiedGeometry && result.unifiedGeometry.failures === 0, 'unifiedGeometry.failures != 0');
        check(result.unifiedGeometry && result.unifiedGeometry.groups.length === 5 && result.unifiedGeometry.results.length >= 50, 'five geometry groups/cases missing');
        check(result.unifiedGeometry && result.unifiedGeometry.results.every(item => item.obstacleSource === 'world.obstacles'), 'geometry group bypassed world.obstacles');
        check(result.crossGroupHitMismatches === 0, `crossGroupHitMismatches ${result.crossGroupHitMismatches}`);
        check(result.crossGroupHitMismatches === result.factionInvariantMismatches + result.expectedBaseIdentityMismatches + result.analyticExpectationMismatches, 'cross-group mismatch counter identity failed');
        check(result.decorationCollisionCount === 0, 'decoration collision detected');
        check(result.initialOverlapExcusesPresent === false, 'initial overlap excuses present');
        check(result.cleanFixtureContactCapEvents === 0, 'clean fixture contact cap detected');
        check(result.negativeFixtureFalseAccepts === 0, 'negative fixture false accept detected');
      } else if (suite === 'replay') {
        check(result.replaySeeds === 100 && result.replayTicksPerSeed === 1200, 'replay scope is not 100 x 1200');
        check(result.replayHashDivergences === 0, `replayHashDivergences ${result.replayHashDivergences}`);
        check(result.replayHashDivergences === 0 || Boolean(result.firstDivergence), 'missing firstDivergence witness');
        check(result.backgroundCatchupTicks === 0 && result.restartFailures === 0 && result.NaNStateCount === 0, 'replay lifecycle counters failed');
        check(result.frameCount < result.tickCount, 'zero-frame fixture frameCount is not below tickCount');
      } else if (suite === 'performance') {
        check(result.performanceAssertions >= 12, `performanceAssertions ${result.performanceAssertions} < 12`);
        check(result.normalFixtures === 100 && result.heavyFixtures === 20 && result.projectileFixtures === 50, 'stress fixture counts differ');
        check(result.realCastOrPathQueries > 0, 'no real cast/path queries');
        check(result.p95SimMs < 16.666 && result.p95UpdateMs < 8 && result.p95RenderMs < 7, 'performance p95 budget failed');
        check(result.fpsMin >= 30 && result.maxFrameMs < 500, 'performance FPS/frame watchdog failed');
        check(result.dropLEvents === 0 && result.duplicateShotEvents === 0 && result.queueLength === 50, 'projectile queue/drop counters failed');
        check(Boolean(result.screenshots.performance), 'performance screenshot missing');
        check(Array.isArray(result.failures) && result.failures.length === 0, 'performance correctness regression');
      } else if (suite === 'all') {
        check(result.testedSeeds === 10000, `testedSeeds ${result.testedSeeds}`);
        check(result.mapValidationFailures === 0 && result.routePairFailures === 0, 'full map validation failures');
        check(result.fallbackRate < 0.01, `fallbackRate ${result.fallbackRate}`);
        check(result.replaySeeds === 100 && result.replayTicksPerSeed === 1200 && result.replayHashDivergences === 0, 'full replay failed');
        check(result.backgroundCatchupTicks === 0 && result.restartFailures === 0 && result.completedRestarts === 20 && result.NaNStateCount === 0, 'full lifecycle failed');
        check(result.geometryAssertions >= 30 && result.unifiedGeometry && result.unifiedGeometry.failures === 0, 'full geometry failed');
        check(result.performanceAssertions >= 12 && result.performance && result.performance.failures.length === 0, 'full performance failed');
        check(result.namedAssertionGroups && Object.values(result.namedAssertionGroups).every(value => value > 0), 'named assertion group missing/empty');
        check(result.multiWindowMismatchCount === 0, 'multi-window seed results mismatch');
      } else if (suite === 'export') {
        check(result.exportBytes !== null && result.exportBytes < 25165824, `exportBytes ${result.exportBytes}`);
        check(result.exportCurrent && result.buildCurrent && result.buildExportMatch, 'export build provenance/source mismatch');
        check(result.live.manual && result.live.manual.displacement > 0, 'export exploratory displacement is zero');
        check(result.phaseHistory.includes('title') && result.phaseHistory.includes('playing'), 'export title/playing phase missing');
        check(result.heroOffScreen === 0 && result.fpsMin >= 30, 'export hero/FPS gate failed');
        check(result.testGate.productionExposed === false && result.testGate.productionFixtureCount === 0, 'export exposed test API/fixtures');
      }
      check(result.errors.length === 0, `browser errors ${result.errors.length}`);
      check(result.externalRequests.length === 0, `external requests ${result.externalRequests.length}`);
      if (suite !== 'export') check(result.buildCurrent, 'dist/index.html does not contain current game.js');
      result.failures = [...new Set(result.failures)];
      result.clean = result.failures.length === 0 && result.errors.length === 0 && result.externalRequests.length === 0;
      result.ok = result.clean;
      if (suite === 'export') {
        writeJson(path.join(PHASE, '01-export-test-results.json'), result);
        const full = readJsonIfExists(output);
        if (full && full.suite === 'all') {
          const merged = Object.assign({}, full, {
            exportVerification: result,
            exportVerifiedAt: result.generatedAt,
            exportBytes: result.exportBytes,
            exportCurrent: result.exportCurrent,
            exportProvenance: result.exportProvenance,
            buildExportMatch: result.buildExportMatch,
            buildCurrent: full.buildCurrent && result.buildCurrent,
            live: result.live,
            screenshots: Object.assign({}, full.screenshots, result.screenshots),
            phaseHistory: [...new Set((full.phaseHistory || []).concat(result.phaseHistory || []))],
            errors: (full.errors || []).concat(result.errors || []),
            externalRequests: (full.externalRequests || []).concat(result.externalRequests || []),
            heroOffScreen: (full.heroOffScreen || 0) + (result.heroOffScreen || 0),
            heroOnScreen: full.heroOnScreen !== false && result.heroOnScreen,
            fpsMin: Math.min(number(full.fpsMin, result.fpsMin), number(result.fpsMin, full.fpsMin)),
            testGate: Object.assign({}, full.testGate, result.testGate),
            failures: [...new Set((full.failures || []).concat(result.failures || []))]
          });
          merged.clean = Boolean(full.clean && result.clean && merged.failures.length === 0 && merged.errors.length === 0 && merged.externalRequests.length === 0);
          merged.ok = merged.clean;
          writeJson(output, merged);
        } else writeJson(output, result);
      } else writeJson(output, result);
      process.stdout.write(JSON.stringify({ output, suite, clean: result.clean, ok: result.ok, testedSeeds: result.testedSeeds, geometryAssertions: result.geometryAssertions, replayHashDivergences: result.replayHashDivergences, performanceAssertions: result.performanceAssertions, failures: result.failures, errors: result.errors }, null, 2) + '\n');
      await browser.close();
      process.exit(result.clean ? 0 : 1);
    }

    if (suite === 'generation' || suite === 'seeds' || suite === 'restart') {
      const buildSource = fs.readFileSync(path.join(project, 'game.js'), 'utf8');
      const distText = fs.readFileSync(distFile, 'utf8');
      result.buildCurrent = distText.includes(buildSource);
      let ready = false;
      try {
        await page.waitForFunction(() => Boolean(window.__phase1Test && window.__phase1Test.ready), null, { timeout: fast ? 5000 : 20000 });
        ready = true;
      } catch (error) {
        result.failures.push('__phase1Test.ready was not exposed: ' + String(error.message || error).split('\n')[0]);
      }
      if (ready) {
        result.testGate.testExposed = true;
        if (suite === 'generation') {
          const seeds = number(parseInt(option('--seeds', '64'), 10), 64);
          const generation = await page.evaluate(count => window.__phase1Test.runGenerationSuite(), seeds);
          result.testedSeeds = number(generation.testedSeeds);
          result.generatorAssertions = number(generation.generatorAssertions);
          result.invalidAccepted = number(generation.invalidAccepted);
          result.unsafeSpawns = number(generation.unsafeSpawns);
          result.normalDisconnected = number(generation.normalDisconnected);
          result.heavyDisconnected = number(generation.heavyDisconnected);
          result.routePairFailures = number(generation.routePairFailures);
          result.introFitFailures = number(generation.introFitFailures);
          result.negativeFixtureFalseAccepts = number(generation.negativeFixtureFalseAccepts);
          result.fixedVectorFailures = number(generation.fixedVectorFailures);
          result.unreproducibleSeeds = number(generation.unreproducibleSeeds);
          result.fxIsolationFailures = number(generation.fxIsolationFailures);
          result.constantRoadHash = Boolean(generation.constantRoadHash);
          result.validatedFallbackCount = number(generation.validatedFallbackCount, 0);
          result.generationReport = generation;
          if (Array.isArray(generation.assertions)) {
            for (const assertion of generation.assertions) if (!assertion.pass) result.failures.push('generation: ' + assertion.name);
          }
          if (generation.testedSeeds !== seeds) result.failures.push('generation: tested seeds mismatch');
          if (generation.generatorAssertions < 20) result.failures.push('generation: generatorAssertions below 20');
          if (generation.invalidAccepted !== 0 || generation.unsafeSpawns !== 0 || generation.normalDisconnected !== 0 ||
              generation.heavyDisconnected !== 0 || generation.routePairFailures !== 0 || generation.introFitFailures !== 0 ||
              generation.negativeFixtureFalseAccepts !== 0 || generation.fixedVectorFailures !== 0 ||
              generation.unreproducibleSeeds !== 0 || generation.fxIsolationFailures !== 0) result.failures.push('generation: failure counters not zero');
          if (generation.constantRoadHash !== true) result.failures.push('generation: road skeleton not constant');
          if (generation.validatedFallbackCount < 8) result.failures.push('generation: validated fallback count below 8');
        } else if (suite === 'seeds') {
          const startSeed = number(parseInt(option('--start', '1'), 10), 1);
          const count = number(parseInt(option('--seeds', '10000'), 10), 10000);
          await page.evaluate(arg => window.__phase1Test.startSeedRun(arg.start, arg.count), { start: startSeed, count });
          const watchdogMs = 300000;
          const startedAt = Date.now();
          let status = null;
          while (Date.now() - startedAt < watchdogMs) {
            await page.waitForTimeout(2000);
            status = await page.evaluate(() => window.__phase1Test.getSeedRunStatus());
            if (status.finished || status.failed) break;
          }
          if (!status) status = await page.evaluate(() => window.__phase1Test.getSeedRunStatus());
          result.testedSeeds = number(status.testedSeeds);
          result.seedAssertions = Array.isArray(status.seedAssertions) ? status.seedAssertions.length : 0;
          result.elapsedMs = number(status.elapsedMs);
          result.fallbacks = number(status.totals && status.totals.fallbacks);
          result.fallbackRate = number(status.totals && status.totals.fallbackRate);
          result.repairs = number(status.totals && status.totals.repairs);
          result.attempts = number(status.totals && status.totals.attempts);
          result.maxAttemptsPerSeed = number(status.totals && status.totals.maxAttemptsPerSeed);
          result.maxRepairsPerSeed = number(status.totals && status.totals.maxRepairsPerSeed);
          result.validatedFallbackCount = number(status.validatedFallbackCount, 0);
          result.failedCaseReplayMismatches = number(status.totals && status.totals.failedCaseReplayMismatches);
          result.invalidAccepted = number(status.totals && status.totals.invalidAccepted);
          result.unsafeSpawns = number(status.totals && status.totals.unsafeSpawns);
          result.normalDisconnected = number(status.totals && status.totals.normalDisconnected);
          result.heavyDisconnected = number(status.totals && status.totals.heavyDisconnected);
          result.routePairFailures = number(status.totals && status.totals.routePairFailures);
          result.introFitFailures = number(status.totals && status.totals.introFitFailures);
          result.unreproducibleSeeds = number(status.totals && status.totals.unreproducibleSeeds);
          result.fxIsolationFailures = number(status.totals && status.totals.fxIsolationFailures);
          result.offendingSeeds = Array.isArray(status.offending) ? status.offending.slice(0, 200) : [];
          result.witnessSummary = (Array.isArray(status.witnesses) ? status.witnesses : []).slice(0, 50).map(w => ({ seed: w.seed, kind: w.kind, replayConsistent: w.replayConsistent === undefined ? null : w.replayConsistent }));
          result.generateTiming = status.timings && status.timings.generateMs || null;
          result.validateTiming = status.timings && status.timings.validateMs || null;
          result.seedRunOk = Boolean(status.ok);
          result.seedRunFailed = status.failed || null;
          result.seedRunReport = status;
          if (status.failed) result.failures.push('seeds: seed run failed — ' + status.failed);
          if (!status.finished) result.failures.push('seeds: seed run did not finish within watchdog');
          if (status.testedSeeds !== count) result.failures.push('seeds: tested seeds mismatch');
          if (!Array.isArray(status.seedAssertions) || status.seedAssertions.length < 8) result.failures.push('seeds: seedAssertions below 8');
          if (Array.isArray(status.seedAssertions)) for (const assertion of status.seedAssertions) if (!assertion.pass) result.failures.push('seeds: ' + assertion.name);
          if (status.totals && (status.totals.invalidAccepted !== 0 || status.totals.unsafeSpawns !== 0 || status.totals.normalDisconnected !== 0 ||
              status.totals.heavyDisconnected !== 0 || status.totals.routePairFailures !== 0 || status.totals.introFitFailures !== 0 ||
              status.totals.failedCaseReplayMismatches !== 0)) result.failures.push('seeds: failure counters not zero');
          if (status.totals && status.totals.fallbackRate > 0.01) result.failures.push('seeds: fallback rate above 1%');
          if (status.totals && status.totals.maxAttemptsPerSeed > 50) result.failures.push('seeds: attempts above 50');
          if (status.totals && status.totals.maxRepairsPerSeed > 4) result.failures.push('seeds: repairs above 4');
          if (status.validatedFallbackCount < 8) result.failures.push('seeds: validated fallback count below 8');
          if (status.elapsedMs >= 300000) result.failures.push('seeds: elapsed at or above watchdog');
          if (result.fallbackWitnessesMissing === undefined && Array.isArray(status.fallbackWitnesses) && status.fallbackWitnesses.length) {
            result.failures.push('seeds: fallback precheck failures');
            result.fallbackWitnesses = status.fallbackWitnesses;
          }
        } else {
          const restarts = number(parseInt(option('--restarts', '20'), 10), 20);
          const restart = await page.evaluate(count => window.__phase1Test.runRestartSuite(count), restarts);
          result.testedSeeds = 0;
          result.restartAssertions = number(restart.restartAssertions);
          result.completedRestarts = number(restart.completedRestarts);
          result.previousAreaRepeats = number(restart.previousAreaRepeats);
          result.sameFacingWhenAlternativeAvailable = number(restart.sameFacingWhenAlternativeAvailable);
          result.sameLayoutOnRestart = number(restart.sameLayoutOnRestart);
          result.staleRunEntityIds = number(restart.staleRunEntityIds);
          result.commandCursorReset = restart.commandCursorReset === true;
          result.keyboardListenerSets = number(restart.keyboardListenerSets);
          result.rafStarts = number(restart.rafStarts);
          result.backgroundCatchupTicks = number(restart.backgroundCatchupTicks);
          result.restartReport = restart;
          let fpsMin = Infinity;
          for (let sample = 0; sample < 5; sample += 1) {
            await page.waitForTimeout(500);
            const fps = await page.evaluate(() => (window.__gameState && window.__gameState().fps) || 60);
            if (Number.isFinite(fps) && fps < fpsMin) fpsMin = fps;
          }
          result.fpsMin = Number.isFinite(fpsMin) && fpsMin !== Infinity ? round(fpsMin) : null;
          if (Array.isArray(restart.assertions)) {
            for (const assertion of restart.assertions) if (!assertion.pass) result.failures.push('restart: ' + assertion.name);
          }
          if (restart.restartAssertions < 20) result.failures.push('restart: restartAssertions below 20');
          if (restart.completedRestarts !== restarts) result.failures.push('restart: completed restarts mismatch');
          if (restart.previousAreaRepeats !== 0) result.failures.push('restart: previous area repeated');
          if (restart.sameFacingWhenAlternativeAvailable !== 0) result.failures.push('restart: same facing with alternative');
          if (restart.sameLayoutOnRestart !== 0) result.failures.push('restart: same layout on restart');
          if (restart.staleRunEntityIds !== 0) result.failures.push('restart: stale run entity ids');
          if (restart.commandCursorReset !== true) result.failures.push('restart: command cursor not reset');
          if (restart.keyboardListenerSets !== 1) result.failures.push('restart: keyboard listener sets not 1');
          if (restart.rafStarts !== 1) result.failures.push('restart: raf starts not 1');
          if (restart.backgroundCatchupTicks !== 0) result.failures.push('restart: background catch-up ticks');
          if (result.fpsMin !== null && result.fpsMin < 30) result.failures.push('restart: fps below 30');
        }
        if (!result.buildCurrent) result.failures.push('dist does not contain current game.js source');
        if (result.errors.length) result.failures.push('page errors present');
        if (result.externalRequests.length) result.failures.push('external requests present');
        result.clean = result.failures.length === 0;
        result.ok = result.clean;
        writeJson(output, result);
        process.stdout.write(JSON.stringify({ suite, clean: result.clean, ok: result.ok, failures: result.failures, errors: result.errors, testedSeeds: result.testedSeeds, generatorAssertions: result.generatorAssertions !== undefined ? result.generatorAssertions : undefined, seedAssertions: result.seedAssertions !== undefined ? result.seedAssertions : undefined, restartAssertions: result.restartAssertions !== undefined ? result.restartAssertions : undefined, elapsedMs: result.elapsedMs !== undefined ? result.elapsedMs : undefined }, null, 2) + '\n');
        await browser.close();
        process.exit(result.clean ? 0 : 1);
      }
      result.clean = result.failures.length === 0;
      result.ok = result.clean;
      writeJson(output, result);
      process.stdout.write(JSON.stringify({ suite, clean: result.clean, ok: result.ok, failures: result.failures, errors: result.errors }, null, 2) + '\n');
      await browser.close();
      process.exit(result.clean ? 0 : 1);
    }

    if (suite === 'mobile') {
      const desktopLayout = await page.evaluate(() => window.__phase1Test.touchLayout());
      const desktopTouchHidden = desktopLayout.touchMode === false;
      const viewportReports = {};
      const touchPresets = [
        { name: 'wechat', width: 844, height: 390, dpr: 3 },
        { name: 'taptap', width: 852, height: 393, dpr: 2 }
      ];
      let mobileAssertions = 0;
      for (const preset of touchPresets) {
        const context = await browser.newContext({ viewport: { width: preset.width, height: preset.height }, deviceScaleFactor: preset.dpr, hasTouch: true, isMobile: true });
        const touchPage = await context.newPage();
        touchPage.on('pageerror', error => result.errors.push(String(error && error.message || error)));
        touchPage.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()); });
        touchPage.on('request', request => { if (/^https?:\/\//i.test(request.url())) result.externalRequests.push(request.url()); });
        await touchPage.goto(pathToFileURL(distFile).href + '#test', { waitUntil: 'load', timeout: 30000 });
        await touchPage.waitForFunction(() => Boolean(window.__phase1Test && window.__phase1Test.ready), null, { timeout: 30000 });
        const cases = [];
        const check = (name, pass, detail) => { cases.push({ name, pass: Boolean(pass), detail: detail === undefined ? null : detail }); mobileAssertions += 1; };
        const state = () => touchPage.evaluate(() => window.__gameState());
        const snapshot = () => touchPage.evaluate(() => window.__phase1Test.snapshot());
        const touchState = () => touchPage.evaluate(() => window.__phase1Test.touchState());
        const layout = () => touchPage.evaluate(() => window.__phase1Test.touchLayout());
        const cdp = await context.newCDPSession(touchPage);
        const activeTouches = new Map();
        const pointOnly = id => { const point = activeTouches.get(id); return [{ x: point.x, y: point.y, id }]; };
        const touchStart = async (id, x, y) => { activeTouches.set(id, { x, y }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pointOnly(id) }); };
        const touchMove = async (id, x, y) => { activeTouches.set(id, { x, y }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pointOnly(id) }); };
        const touchEnd = async id => { const point = pointOnly(id); activeTouches.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: point }); };
        const touchCancel = async id => { activeTouches.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); };
        const tapAt = async (x, y) => { const id = 10 + (tapAt.seq = (tapAt.seq || 0) + 1); await touchStart(id, x, y); await touchPage.waitForTimeout(40); await touchEnd(id); };
        const settle = ms => touchPage.waitForTimeout(ms);

        const initialLayout = await layout();
        check('touch mode enabled', initialLayout.touchMode === true, initialLayout.touchMode);
        check('landscape viewport is not portrait-masked', initialLayout.portrait === false, initialLayout.portrait);
        const titleShot = path.join(PHASE, `01-mobile-${preset.name}-title.png`);
        await touchPage.screenshot({ path: titleShot });
        result.screenshots[`mobile-${preset.name}-title`] = titleShot;
        await tapAt(initialLayout.start.cx, initialLayout.start.cy);
        await settle(300);
        const started = await state();
        check('touch start button enters the city', started.phase === 'playing', started.phase);
        result.phaseHistory.push(started.phase);

        const stickFinger = 1;
        await touchStart(stickFinger, initialLayout.stick.cx, initialLayout.stick.cy);
        await touchMove(stickFinger, initialLayout.stick.cx + 40, initialLayout.stick.cy);
        const vector = await touchState();
        check('stick vector is clamped and normalized', Math.hypot(vector.stickVector.x, vector.stickVector.y) <= 1.0001 && vector.stickActive === true, vector.stickVector);
        const before = await snapshot();
        await settle(400);
        const after = await snapshot();
        check('stick drag moves hero right', after.x - before.x > 5, { before: before.x, after: after.x });

        const pauseFinger = 2;
        await touchStart(pauseFinger, initialLayout.pause.cx, initialLayout.pause.cy);
        await settle(80);
        await touchEnd(pauseFinger);
        await settle(200);
        const pausedState = await state();
        const heldState = await touchState();
        check('second finger pauses while stick is held', pausedState.phase === 'paused' && heldState.stickActive === true, { phase: pausedState.phase, held: heldState.stickActive });
        const pausedShot = path.join(PHASE, `01-mobile-${preset.name}-paused.png`);
        await touchPage.screenshot({ path: pausedShot });
        result.screenshots[`mobile-${preset.name}-paused`] = pausedShot;
        const pauseLayout = await layout();
        await tapAt(pauseLayout.resume.cx, pauseLayout.resume.cy);
        await settle(300);
        const resumed = await state();
        check('resume keeps the held stick moving', resumed.phase === 'playing' && resumed.hero.x > pausedState.hero.x, { phase: resumed.phase, x: resumed.hero.x });
        await touchEnd(stickFinger);
        await settle(300);
        const stoppedA = await snapshot();
        await settle(250);
        const stoppedB = await snapshot();
        check('releasing the stick stops the hero', Math.hypot(stoppedB.x - stoppedA.x, stoppedB.y - stoppedA.y) < 0.01, { ax: stoppedA.x, bx: stoppedB.x });

        await touchStart(stickFinger, initialLayout.stick.cx, initialLayout.stick.cy);
        await touchMove(stickFinger, initialLayout.stick.cx + 30, initialLayout.stick.cy);
        await touchMove(stickFinger, -50, initialLayout.stick.cy);
        const outLog = await touchState();
        await touchEnd(stickFinger);
        await settle(150);
        const afterOut = await touchState();
        check('drag outside the canvas keeps receiving move events', outLog.pointerLog.some(entry => entry.type === 'move'), outLog.pointerLog);
        check('pointer released outside clears the stick', afterOut.stickActive === false && afterOut.stickVector.x === 0 && afterOut.stickVector.y === 0, afterOut.stickVector);

        await touchStart(stickFinger, initialLayout.stick.cx, initialLayout.stick.cy);
        await touchMove(stickFinger, initialLayout.stick.cx + 36, initialLayout.stick.cy);
        await touchCancel(stickFinger);
        await settle(250);
        const cancelled = await touchState();
        const cancelPos = await snapshot();
        await settle(250);
        const cancelPos2 = await snapshot();
        check('pointercancel clears the stick and stops the hero', cancelled.stickActive === false && Math.hypot(cancelPos2.x - cancelPos.x, cancelPos2.y - cancelPos.y) < 0.01, { stick: cancelled.stickActive, dx: cancelPos2.x - cancelPos.x });

        await touchStart(stickFinger, initialLayout.stick.cx, initialLayout.stick.cy);
        await touchMove(stickFinger, initialLayout.stick.cx + 36, initialLayout.stick.cy);
        await touchPage.evaluate(() => { window.dispatchEvent(new Event('blur')); });
        await settle(300);
        const blurred = await touchState();
        check('window blur clears stick state', blurred.stickActive === false && blurred.stickVector.x === 0, { active: blurred.stickActive, x: blurred.stickVector.x });
        await touchPage.evaluate(() => { window.dispatchEvent(new Event('focus')); });
        await settle(250);
        const refocused = await state();
        check('refocus does not inject movement', refocused.input.x === 0 && refocused.input.y === 0, { x: refocused.input.x, y: refocused.input.y });

        await tapAt(initialLayout.pause.cx, initialLayout.pause.cy);
        await settle(200);
        const pausedAgain = await state();
        const layoutBeforeRestart = pausedAgain.layoutSeed;
        const restartLayout = await layout();
        await tapAt(restartLayout.restart.cx, restartLayout.restart.cy);
        await settle(400);
        const restarted = await state();
        check('restart button starts a fresh city', restarted.phase === 'playing' && restarted.layoutSeed !== layoutBeforeRestart, { phase: restarted.phase, before: layoutBeforeRestart, after: restarted.layoutSeed });

        const ownedStickFinger = 20;
        await touchStart(ownedStickFinger, initialLayout.stick.cx, initialLayout.stick.cy);
        await touchMove(ownedStickFinger, initialLayout.stick.cx + 36, initialLayout.stick.cy);
        const ownedBeforePause = await touchState();
        await tapAt(initialLayout.pause.cx, initialLayout.pause.cy);
        await settle(200);
        const beforeOwnedRestart = await state();
        const ownedPauseLayout = await layout();
        await tapAt(ownedPauseLayout.restart.cx, ownedPauseLayout.restart.cy);
        await settle(400);
        const afterOwnedRestart = await touchState();
        const oldCaptureReleased = await touchPage.evaluate(pointerId => !document.querySelector('#game').hasPointerCapture(pointerId), ownedBeforePause.stickPointerId);
        check('WR-01 restart clears old pointer ownership and capture', afterOwnedRestart.stickPointerId === null && oldCaptureReleased, { touch: afterOwnedRestart, oldCaptureReleased });
        const newStickFinger = 21;
        await touchStart(newStickFinger, initialLayout.stick.cx, initialLayout.stick.cy);
        await touchMove(newStickFinger, initialLayout.stick.cx + 36, initialLayout.stick.cy);
        await settle(200);
        const takeover = await touchState();
        check('WR-01 new finger takes over while old finger remains down', beforeOwnedRestart.phase === 'paused' && takeover.stickPointerId !== null && takeover.stickPointerId !== ownedBeforePause.stickPointerId && takeover.stickActive === true && takeover.stickVector.x > 0, { beforePhase: beforeOwnedRestart.phase, oldPointerId: ownedBeforePause.stickPointerId, takeover });
        await touchEnd(newStickFinger);
        await touchEnd(ownedStickFinger);

        await touchPage.keyboard.down('p');
        await touchPage.keyboard.up('p');
        await settle(200);
        const keyPaused = await state();
        check('keyboard p pauses on touch pages too', keyPaused.phase === 'paused', keyPaused.phase);
        await touchPage.keyboard.down('p');
        await touchPage.keyboard.up('p');
        await settle(200);
        const keyResumed = await state();
        check('keyboard p resumes', keyResumed.phase === 'playing', keyResumed.phase);

        const injected = await touchPage.evaluate(override => window.__phase1Test.touchLayout(override), { top: 47, right: 44, bottom: 34, left: 44 });
        check('safe-area insets shift touch controls', Math.abs(injected.stick.cx - (initialLayout.stick.cx + 44)) < 1e-6 && Math.abs(injected.pause.cx - (initialLayout.pause.cx - 44)) < 1e-6, { stick: injected.stick.cx, pause: injected.pause.cx });

        const playingShot = path.join(PHASE, `01-mobile-${preset.name}-playing.png`);
        await touchPage.screenshot({ path: playingShot });
        result.screenshots[`mobile-${preset.name}-playing`] = playingShot;
        viewportReports[preset.name] = { viewport: { width: preset.width, height: preset.height, dpr: preset.dpr }, cases, layout: initialLayout, safeArea: initialLayout.safeArea };
        for (const assertion of cases) if (!assertion.pass) result.failures.push(`mobile ${preset.name}: ${assertion.name}`);
        await cdp.detach();
        await context.close();
      }
      const portraitContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      const portraitPage = await portraitContext.newPage();
      portraitPage.on('pageerror', error => result.errors.push(String(error && error.message || error)));
      await portraitPage.goto(pathToFileURL(distFile).href + '#test', { waitUntil: 'load', timeout: 30000 });
      await portraitPage.waitForFunction(() => Boolean(window.__phase1Test && window.__phase1Test.ready), null, { timeout: 30000 });
      const portraitLayout = await portraitPage.evaluate(() => window.__phase1Test.touchLayout());
      const portraitShot = path.join(PHASE, '01-mobile-portrait-mask.png');
      await portraitPage.screenshot({ path: portraitShot });
      result.screenshots['mobile-portrait-mask'] = portraitShot;
      result.mobile = { desktopTouchHidden, portraitMask: portraitLayout.portrait === true, viewports: viewportReports, mobileAssertions };
      checkMobile: {
        if (!desktopTouchHidden) result.failures.push('mobile: desktop viewport shows touch ui');
        if (portraitLayout.portrait !== true) result.failures.push('mobile: portrait viewport did not raise the rotate-device mask');
        if (mobileAssertions < 28) result.failures.push(`mobile: assertions ${mobileAssertions} below 28`);
      }
      await portraitContext.close();
      const distText = fs.readFileSync(distFile, 'utf8');
      const gameSource = fs.readFileSync(path.join(project, 'game.js'), 'utf8');
      result.buildCurrent = distText.includes(gameSource);
      if (!result.buildCurrent) result.failures.push('dist does not contain current game.js source');
      if (result.errors.length) result.failures.push('page errors present');
      if (result.externalRequests.length) result.failures.push('external requests present');
      result.clean = result.failures.length === 0;
      result.ok = result.clean;
      result.mobileAssertions = mobileAssertions;
      writeJson(output, result);
      process.stdout.write(JSON.stringify({ suite, clean: result.clean, ok: result.ok, mobileAssertions, failures: result.failures, errors: result.errors }, null, 2) + '\n');
      await browser.close();
      process.exit(result.clean ? 0 : 1);
    }

    result.screenshots.title = path.join(PHASE, '01-title.png');
    await page.screenshot({ path: result.screenshots.title });

    let ready = false;
    try {
      await page.waitForFunction(() => Boolean(window.__phase1Test && window.__phase1Test.ready), null, { timeout: fast ? 2500 : 6000 });
      ready = true;
    } catch (error) {
      result.failures.push('__phase1Test.ready was not exposed: ' + String(error.message || error).split('\n')[0]);
    }

    if (ready) {
      result.testGate.testExposed = true;
      result.api = await page.evaluate(() => window.__phase1Test.runAll());
      result.explorerAssertions = number(result.api.explorerAssertions);
      result.movementAssertions = number(result.api.movementAssertions);
      result.replayDivergences = number(result.api.replayDivergences, null);
      result.diagonalDistanceDelta = number(result.api.diagonalDistanceDelta, null);
      result.nextTickStopFailures = number(result.api.nextTickStopFailures, null);
      result.slideFailures = number(result.api.slideFailures, null);
      result.sweepContactCap = number(result.api.sweepContactCap, null);
      result.cameraBlankPixels = number(result.api.cameraBlankPixels, null);
      result.traversalSeconds = number(result.api.traversalSeconds, null);
      result.introTicks = result.api.calibration ? result.api.calibration.introTicks : null;
      result.mapSeed = result.api.map ? result.api.map.runSeed : null;
      result.mapValidation = result.api.map || null;
      result.map = result.api.map || null;
      result.movementReport = result.api.movement || null;
      if (Array.isArray(result.api.failures)) result.failures.push(...result.api.failures);

      await page.evaluate(() => window.__phase1Test.resetLive());
      const titleBefore = await page.evaluate(() => window.__gameState());
      result.phaseHistory.push(titleBefore.phase);
      await page.keyboard.press('r');
      await page.waitForTimeout(150);
      const titleAfterRestart = await page.evaluate(() => window.__gameState());
      result.phaseHistory.push(titleAfterRestart.phase);
      result.cases.titleRestart = {
        before: titleBefore.phase,
        after: titleAfterRestart.phase,
        pass: titleBefore.phase === 'title' && titleAfterRestart.phase === 'title'
      };
      await page.keyboard.press('Enter');
      await page.waitForTimeout(250);
      const manualBefore = await page.evaluate(() => window.__gameState());
      await page.keyboard.down('w');
      await page.keyboard.down('d');
      await page.waitForTimeout(320);
      await page.keyboard.up('w');
      await page.keyboard.up('d');
      await page.keyboard.down('ArrowLeft');
      await page.waitForTimeout(180);
      await page.keyboard.up('ArrowLeft');
      await page.keyboard.press('Backquote');
      await page.waitForTimeout(150);
      const manualAfter = await page.evaluate(() => window.__gameState());
      result.phaseHistory.push(manualBefore.phase, manualAfter.phase);
      result.live.manual = {
        before: manualBefore,
        after: manualAfter,
        displacement: Math.hypot(manualAfter.hero.x - manualBefore.hero.x, manualAfter.hero.y - manualBefore.hero.y)
      };
      result.screenshots.manual = path.join(PHASE, '01-manual.png');
      await page.screenshot({ path: result.screenshots.manual });
      result.screenshots.debug = path.join(PHASE, '01-debug.png');
      await page.screenshot({ path: result.screenshots.debug });
      await page.keyboard.press('Backquote');

      await page.evaluate(() => window.__phase1Test.resetLive());
      await page.keyboard.press('Enter');
      await page.waitForTimeout(200);
      const autoBefore = await page.evaluate(() => window.__gameState());
      const iterations = fast ? 12 : 36;
      for (let index = 0; index < iterations; index += 1) {
        await page.evaluate(() => window.__autoplay());
        await page.waitForTimeout(100);
        const sample = await page.evaluate(() => window.__gameState());
        if (sample.heroOnScreen === false) result.heroOffScreen += 1;
        if (Number.isFinite(sample.fps)) fpsSamples.push(sample.fps);
        if (index === iterations - 1 || result.phaseHistory[result.phaseHistory.length - 1] !== sample.phase) result.phaseHistory.push(sample.phase);
      }
      const autoAfter = await page.evaluate(() => window.__gameState());
      result.autoplayDisplacement = round(Math.hypot(autoAfter.hero.x - autoBefore.hero.x, autoAfter.hero.y - autoBefore.hero.y));
      result.autoplayCommandViolations = number(autoAfter.autoplayCommandViolations, 0);
      result.live.autoplay = { before: autoBefore, after: autoAfter };
      result.fpsMin = fpsSamples.length ? Math.min(...fpsSamples) : number(autoAfter.fps, null);
      result.screenshots.autoplay = path.join(PHASE, '01-autoplay.png');
      await page.screenshot({ path: result.screenshots.autoplay });
      result.screenshots.final = path.join(PHASE, '01-final.png');
      await page.screenshot({ path: result.screenshots.final });

      const invalidPhaseProbe = await page.evaluate(() => {
        const state = window.__gameState();
        return window.__autoplay({ phase: 'paused', tick: state.tick, hero: state.hero });
      });
      const nonFiniteVectorProbe = await page.evaluate(() => {
        const state = window.__gameState();
        return window.__autoplay({ phase: 'playing', tick: state.tick, hero: { x: NaN, y: state.hero.y } });
      });
      result.autoplayViolationProbe = {
        normal: result.autoplayCommandViolations,
        afterInvalidPhase: invalidPhaseProbe.autoplayCommandViolations,
        afterNonFiniteVector: nonFiniteVectorProbe.autoplayCommandViolations,
        pass: result.autoplayCommandViolations === 0 && invalidPhaseProbe.autoplayCommandViolations > 0 && nonFiniteVectorProbe.autoplayCommandViolations > invalidPhaseProbe.autoplayCommandViolations
      };
      result.cases.autoplayViolationProbe = result.autoplayViolationProbe;

      const fixtureOn = await page.evaluate(() => window.__phase1Test.setTestEntitiesVisible(true));
      result.screenshots.fixturesOn = path.join(PHASE, '01-fixtures-on.png');
      await settleFrame(page);
      await page.screenshot({ path: result.screenshots.fixturesOn });
      const fixtureOff = await page.evaluate(() => window.__phase1Test.setTestEntitiesVisible(false));
      result.screenshots.fixturesOff = path.join(PHASE, '01-fixtures-off.png');
      await settleFrame(page);
      await page.screenshot({ path: result.screenshots.fixturesOff });
      result.cases.fixtureToggle = {
        on: fixtureOn.enemies.map(enemy => enemy.id),
        off: fixtureOff.enemies.map(enemy => enemy.id),
        pass: fixtureOn.enemies.length === 2 && fixtureOff.enemies.length === 0
      };
      await page.evaluate(() => window.__phase1Test.setTestEntitiesVisible(true));

      for (const name of ['intro-start', 'intro-mid', 'intro-end', 'corner-nw', 'corner-ne', 'corner-sw', 'corner-se', 'center', 'wall-slide']) {
        const state = await page.evaluate(caseName => window.__phase1Test.captureCase(caseName), name);
        await settleFrame(page);
        const file = path.join(PHASE, `01-${name}.png`);
        await page.screenshot({ path: file });
        result.screenshots[name] = file;
        result.cases[name] = {
          phase: state.phase,
          tick: state.tick,
          heroOnScreen: state.heroOnScreen,
          hero: state.hero,
          camera: state.camera,
          screen: state.screen,
          screenshot: file
        };
        if (!state.heroOnScreen) result.heroOffScreen += 1;
      }
      fs.copyFileSync(result.screenshots['intro-end'], path.join(PHASE, '01-overview.png'));
      await page.evaluate(() => window.__phase1Test.resetLive());

      const slotReport = await page.evaluate(() => {
        const before = window.__gameState().tick;
        const inRenderBefore = Boolean(window.__inRenderSlots);
        const renders = window.__renderSlots(256);
        const inRenderAfter = Boolean(window.__inRenderSlots);
        const after = window.__gameState().tick;
        const slots = {};
        for (const [name, value] of Object.entries(renders || {})) {
          slots[name] = { prefix: String(value).slice(0, 30), bytes: String(value).length, data: value };
        }
        return { before, after, inRenderBefore, inRenderAfter, slots };
      });
      result.slotRenderTickChanges = slotReport.after - slotReport.before;
      result.cases.slotIsolation = {
        before: slotReport.before,
        after: slotReport.after,
        inRenderBefore: slotReport.inRenderBefore,
        inRenderAfter: slotReport.inRenderAfter,
        pass: slotReport.before === slotReport.after && !slotReport.inRenderBefore && !slotReport.inRenderAfter
      };
      for (const [name, slot] of Object.entries(slotReport.slots)) {
        result.slots[name] = { prefix: slot.prefix, bytes: slot.bytes, closeup: path.join(PHASE, `01-${name}-closeup.png`) };
        if (slot.data.startsWith('data:image/png;base64,')) {
          fs.writeFileSync(result.slots[name].closeup, Buffer.from(slot.data.slice(slot.data.indexOf(',') + 1), 'base64'));
        }
      }
    }

    const distText = fs.readFileSync(distFile, 'utf8');
    const gameSource = fs.readFileSync(path.join(project, 'game.js'), 'utf8');
    result.buildCurrent = distText.includes(gameSource);
    const exportFile = path.join(project, 'export/phase1-skeleton.html');
    if (fs.existsSync(exportFile)) result.exportBytes = fs.statSync(exportFile).size;
    if (fs.existsSync(exportFile)) result.exportCurrent = fs.readFileSync(exportFile, 'utf8').includes(gameSource);
    const buildId = officialContent(result.build) && officialContent(result.build).buildId;
    const exportBuildId = officialContent(result.exportResult) && officialContent(result.exportResult).buildId;
    result.buildExportMatch = Boolean(buildId && exportBuildId && buildId === exportBuildId && result.exportCurrent);

    const productionPage = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    productionPage.on('pageerror', error => result.errors.push(String(error && error.message || error)));
    productionPage.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()); });
    productionPage.on('request', request => { if (/^https?:\/\//i.test(request.url())) result.externalRequests.push(request.url()); });
    await productionPage.goto(pathToFileURL(distFile).href, { waitUntil: 'load', timeout: 30000 });
    const productionGate = await productionPage.evaluate(() => ({
      exposed: typeof window.__phase1Test !== 'undefined',
      fixtures: typeof window.__gameState === 'function' ? window.__gameState().enemies.length : null
    }));
    result.testGate.productionExposed = productionGate.exposed;
    result.testGate.productionFixtureCount = productionGate.fixtures;
    await productionPage.close();
  } catch (error) {
    result.errors.push(String(error && error.stack || error));
  } finally {
    if (browser) await browser.close();
  }

  result.pageErrors = result.errors.slice();
  result.phaseHistory = [...new Set(result.phaseHistory)];
  result.heroOnScreen = result.heroOffScreen === 0;
  const check = (condition, message) => { if (!condition) result.failures.push(message); };
  check(result.explorerAssertions >= 24, `explorerAssertions ${result.explorerAssertions} < 24`);
  check(result.movementAssertions >= 18, `movementAssertions ${result.movementAssertions} < 18`);
  check(result.replayDivergences === 0, `replayDivergences ${result.replayDivergences} != 0`);
  check(result.diagonalDistanceDelta === 0, `diagonalDistanceDelta ${result.diagonalDistanceDelta} != 0`);
  check(result.nextTickStopFailures === 0, `nextTickStopFailures ${result.nextTickStopFailures} != 0`);
  check(result.slideFailures === 0, `slideFailures ${result.slideFailures} != 0`);
  check(result.sweepContactCap === 0, `sweepContactCap ${result.sweepContactCap} != 0`);
  check(result.cameraBlankPixels === 0, `cameraBlankPixels ${result.cameraBlankPixels} != 0`);
  check(result.traversalSeconds >= 42 && result.traversalSeconds <= 48, `traversalSeconds ${result.traversalSeconds} outside 42..48`);
  check(result.autoplayDisplacement > 0, `autoplayDisplacement ${result.autoplayDisplacement} <= 0`);
  check(result.autoplayCommandViolations === 0, `autoplayCommandViolations ${result.autoplayCommandViolations} != 0`);
  check(Boolean(result.autoplayViolationProbe && result.autoplayViolationProbe.pass), 'autoplay violation probes did not increment from a clean normal baseline');
  check(result.phaseHistory.includes('title') && result.phaseHistory.includes('playing'), `phaseHistory lacks title/playing: ${result.phaseHistory.join(',')}`);
  check(Boolean(result.cases.titleRestart && result.cases.titleRestart.pass), 'R on title incorrectly started the run');
  check(result.testGate.testExposed === true, '#test did not expose __phase1Test');
  check(result.testGate.productionExposed === false, 'production dist exposed __phase1Test');
  check(result.testGate.productionFixtureCount === 0, `production exposed ${result.testGate.productionFixtureCount} test fixtures`);
  check(result.slotRenderTickChanges === 0, `slotRenderTickChanges ${result.slotRenderTickChanges} != 0`);
  check(result.heroOffScreen === 0, `heroOffScreen ${result.heroOffScreen} != 0`);
  check(result.heroOnScreen, 'heroOnScreen is false');
  check(typeof result.fpsMin === 'number' && result.fpsMin >= 30, `fpsMin ${result.fpsMin} < 30 or missing`);
  check(result.errors.length === 0, `browser errors ${result.errors.length} != 0`);
  check(result.externalRequests.length === 0, `external requests ${result.externalRequests.length} != 0`);
  check(result.buildCurrent, 'dist/index.html does not contain current game.js');
  check(result.exportBytes !== null, 'export/phase1-skeleton.html is missing');
  check(result.exportCurrent, 'export/phase1-skeleton.html does not contain current game.js');
  check(result.buildExportMatch, 'final dist/export build ids or source differ');
  check(Boolean(result.build && result.officialPlaytest && result.exportResult && result.finalExport), 'one or more official evidence JSON files are not UTF-8 readable');
    const official = officialContent(result.officialPlaytest);
  check(Boolean(official && official.finalPhase === 'playing' && Array.isArray(official.errors) && official.errors.length === 0), 'official playtest is not clean playing/errors=[]');
  if (result.exportBytes !== null) check(result.exportBytes < 24 * 1024 * 1024, `exportBytes ${result.exportBytes} >= 24 MiB`);
  for (const name of ['hero', 'enemy', 'obstacle', 'landmark']) check(Boolean(result.slots[name]), `missing ${name} closeup`);
  for (const name of ['intro-start', 'intro-mid', 'intro-end', 'corner-nw', 'corner-ne', 'corner-sw', 'corner-se', 'center', 'wall-slide']) {
    check(Boolean(result.cases[name] && result.cases[name].heroOnScreen), `camera capture failed: ${name}`);
  }
  check(Boolean(result.cases.fixtureToggle && result.cases.fixtureToggle.pass), 'test fixture toggle failed');
  check(Boolean(result.cases.slotIsolation && result.cases.slotIsolation.pass), '__renderSlots isolation failed');
  for (const file of Object.values(result.screenshots)) check(fs.existsSync(file) && fs.statSync(file).size > 0, `missing or empty screenshot ${file}`);
  result.failures = [...new Set(result.failures)];
  result.clean = result.failures.length === 0 && result.errors.length === 0 && result.externalRequests.length === 0;
  result.ok = result.clean;
  writeJson(output, result);
  process.stdout.write(JSON.stringify({ output, clean: result.clean, ok: result.ok, suite: result.suite, explorerAssertions: result.explorerAssertions, movementAssertions: result.movementAssertions, failures: result.failures, errors: result.errors }, null, 2) + '\n');
  if (!result.clean) process.exitCode = 1;
})().catch(error => {
  console.error(error && error.stack || error);
  process.exitCode = 1;
});
