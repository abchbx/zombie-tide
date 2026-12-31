/* G-11 P3: semantic equivalence probe, two layers.
   Layer A (generation): api.generate(seed, 0) layoutHash compared across
     new dist build (555c7c75c37d) and the previous export html (76f5a5d141df).
   Layer B (validation): on the new page, the legacy call sequence
     (checkStructure + checkSpawnSafety + checkReachability + routeProbe with
     self-contained BFS) compared field-by-field against the new
     validateWithGrids orchestration for every spawn zone of N seeds. */
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

const PHASE = path.dirname(__filename);
const COUNT = Number(process.argv[2] || 200);

async function hashSamples(page, url, count) {
  await page.goto(url);
  await page.waitForFunction(() => window.__phase1Test && window.__phase1Test.ready, null, { timeout: 20000 });
  return page.evaluate(async (n) => {
    const api = window.__phase1Test;
    const out = [];
    const mix32 = (value) => {
      let x = value >>> 0;
      x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
      x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
      return (x ^ (x >>> 15)) >>> 0;
    };
    for (let index = 0; index < n; index += 1) {
      const seed = mix32(Math.imul(index + 1, 0x9e3779b1)) >>> 0;
      const result = api.generate(seed, 0);
      const map = result.map;
      out.push({
        seed,
        layoutHash: map.layoutHash,
        obstacles: map.obstacles.length,
        safeSpawns: map.safeSpawns.length,
        zones: map.spawnZones.map(zone => zone.id + '@' + Math.round(zone.x) + ',' + Math.round(zone.y)).join('|')
      });
    }
    return out;
  }, count);
}

async function validationEquivalence(page, url, count) {
  await page.goto(url);
  await page.waitForFunction(() => window.__phase1Test && window.__phase1Test.ready, null, { timeout: 20000 });
  return page.evaluate(async (n) => {
    const api = window.__phase1Test;
    const T = api.testInternals;
    const V = T.MapValidator;
    const A = T.MapAcceptance;
    let zonesChecked = 0;
    let mismatches = 0;
    const details = [];
    const mix32 = (value) => {
      let x = value >>> 0;
      x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
      x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
      return (x ^ (x >>> 15)) >>> 0;
    };
    for (let index = 0; index < n; index += 1) {
      const seed = mix32(Math.imul(index + 1, 0x9e3779b1)) >>> 0;
      const map = T.MapData.generate(seed, 0, {});
      const grids = { normal: V.clearanceGrid(map, T.HERO_RADIUS), heavy: V.clearanceGrid(map, T.HEAVY_RADIUS) };
      for (const zone of map.spawnZones) {
        const candidate = Object.assign({}, map, { spawn: { x: zone.x, y: zone.y } });
        const legacyStructure = V.checkStructure(candidate);
        const legacySafety = V.checkSpawnSafety(candidate, candidate.spawn);
        const legacyReach = V.checkReachability(candidate, candidate.spawn, grids, null);
        const legacyProbe = V.routeProbe(candidate, candidate.spawn, grids.normal, null);
        const legacy = {
          ok: legacyStructure.ok && legacySafety.ok && legacyReach.normalMisses.length === 0 && legacyReach.heavyMisses.length === 0 && legacyProbe.ok,
          structureFailures: legacyStructure.failures.length,
          safetyFailures: legacySafety.failures.length,
          normalMisses: legacyReach.normalMisses.map(p => p.x + ',' + p.y).join(';'),
          heavyMisses: legacyReach.heavyMisses.map(p => p.x + ',' + p.y).join(';'),
          safeSpawnFailures: legacyReach.safeSpawnFailures.map(p => p.x + ',' + p.y).join(';'),
          probeOk: legacyProbe.ok,
          exitSectors: (legacyProbe.exitSectors || []).join('|'),
          pathHashes: (legacyProbe.pathHashes || []).join('|'),
          sharedInterior: legacyProbe.sharedInteriorCells === undefined ? -1 : legacyProbe.sharedInteriorCells,
          openSectors: (legacySafety.openSectorList || []).join(','),
          introFitRatio: Math.round((legacySafety.fitRatio || 0) * 1000)
        };
        const modern = V.validateWithGrids(candidate, candidate.spawn, grids, null, legacyStructure);
        const modernView = {
          ok: modern.ok,
          structureFailures: modern.categories.structure,
          safetyFailures: modern.categories.unsafe + modern.categories.intro,
          normalMisses: modern.normalMisses.map(p => p.x + ',' + p.y).join(';'),
          heavyMisses: modern.heavyMisses.map(p => p.x + ',' + p.y).join(';'),
          safeSpawnFailures: modern.spawnFailures.map(p => p.x + ',' + p.y).join(';'),
          probeOk: modern.routeProbe.ok,
          exitSectors: (modern.routeProbe.exitSectors || []).join('|'),
          pathHashes: (modern.routeProbe.pathHashes || []).join('|'),
          sharedInterior: modern.routeProbe.sharedInteriorCells === undefined ? -1 : modern.routeProbe.sharedInteriorCells,
          openSectors: (modern.openSectorList || []).join(','),
          introFitRatio: Math.round((modern.introFitRatio || 0) * 1000)
        };
        zonesChecked += 1;
        const a = JSON.stringify(legacy);
        const b = JSON.stringify(modernView);
        if (a !== b) {
          mismatches += 1;
          if (details.length < 5) details.push({ seed, zoneId: zone.id, legacy: a, modern: b });
        }
      }
    }
    return { zonesChecked, mismatches, details };
  }, count);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { ok: false, count: COUNT, layerA: null, layerB: null };
  try {
    const oldPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const oldHashes = await hashSamples(oldPage, 'file:///D:/Personal/game/feicheng-shichao/export/phase1-city-core.html#test', COUNT);
    await oldPage.close();
    const newPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const newHashes = await hashSamples(newPage, 'file:///D:/Personal/game/feicheng-shichao/dist/index.html#test', COUNT);
    let hashMismatches = 0;
    const hashDetails = [];
    for (let index = 0; index < oldHashes.length; index += 1) {
      if (JSON.stringify(oldHashes[index]) !== JSON.stringify(newHashes[index])) {
        hashMismatches += 1;
        if (hashDetails.length < 5) hashDetails.push({ old: oldHashes[index], new: newHashes[index] });
      }
    }
    report.layerA = { compared: oldHashes.length, mismatches: hashMismatches, details: hashDetails };
    const layerB = await validationEquivalence(newPage, 'file:///D:/Personal/game/feicheng-shichao/dist/index.html#test', Math.min(COUNT, 64));
    report.layerB = layerB;
    await newPage.close();
  } finally {
    await browser.close();
  }
  report.ok = report.layerA.mismatches === 0 && report.layerB.mismatches === 0;
  fs.writeFileSync(path.join(PHASE, 'g11-consistency-results.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ ok: report.ok, layerA: report.layerA.mismatches + '/' + report.layerA.compared, layerB: report.layerB.mismatches + '/' + report.layerB.zonesChecked }));
  process.exit(report.ok ? 0 : 1);
})();
