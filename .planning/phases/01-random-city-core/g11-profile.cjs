'use strict';
// G-11 P1: per-phase profile of one accepted seed's validation path (dist#test via __phase1Test).
// Measures MapData.generate, clearanceGrid normal/heavy, checkStructure, checkSpawnSafety,
// checkReachability (normal bfs + heavy bfs), routeProbe, and full generateValidated, over N seeds.
const path = require('path');
const fs = require('fs');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

const PHASE = 'D:/Personal/game/.planning/phases/01-random-city-core';
const N = 200;

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto('file:///D:/Personal/game/feicheng-shichao/dist/index.html#test');
  await page.waitForFunction('window.__phase1Test && window.__phase1Test.ready', null, { timeout: 10000 });
  const data = await page.evaluate(`(async () => {
    const api = window.__phase1Test;
    const N = ${N};
    const t = { generate: 0, gridNormal: 0, gridHeavy: 0, structure: 0, spawnSafety: 0, bfsNormal: 0, bfsHeavy: 0, routeProbe: 0, full: 0, zonesPerSeed: 0 };
    const zonesTotal = { one: 0, two: 0, more: 0 };
    const scratch = null;
    for (let index = 0; index < N; index += 1) {
      const seed = ((index + 1) * 0x9e3779b1) >>> 0;
      let s = performance.now();
      const map = api.testInternals.MapData.generate(seed, 0, {});
      t.generate += performance.now() - s;
      s = performance.now();
      const gN = api.testInternals.MapValidator.clearanceGrid(map, 16);
      t.gridNormal += performance.now() - s;
      s = performance.now();
      const gH = api.testInternals.MapValidator.clearanceGrid(map, 28);
      t.gridHeavy += performance.now() - s;
      const grids = { normal: gN, heavy: gH };
      s = performance.now();
      const zones = api.testInternals.spawnZoneOrder ? api.testInternals.spawnZoneOrder(map, null) : [{ id: 'z', x: map.spawn.x, y: map.spawn.y }];
      t.spawnSafety += 0;
      let zoneCount = 0;
      let chosenZone = null;
      for (const zone of zones) {
        zoneCount += 1;
        const spawn = { x: zone.x, y: zone.y };
        let a = performance.now();
        const structure = api.testInternals.MapValidator.checkStructure(map);
        t.structure += performance.now() - a;
        a = performance.now();
        const safety = api.testInternals.MapValidator.checkSpawnSafety(map, spawn);
        t.spawnSafety += performance.now() - a;
        const candidate = Object.assign({}, map, { spawn });
        a = performance.now();
        const reach = api.testInternals.MapValidator.checkReachability(candidate, spawn, grids, null);
        const reachMs = performance.now() - a;
        t.bfsNormal += reachMs; // both bfs inside
        a = performance.now();
        const probe = api.testInternals.MapValidator.routeProbe(candidate, spawn, grids.normal, null);
        t.routeProbe += performance.now() - a;
        if (structure.ok && safety.ok && reach.normalMisses.length === 0 && reach.heavyMisses.length === 0 && probe.ok) { chosenZone = zone; break; }
      }
      t.zonesPerSeed += zoneCount;
      if (zoneCount === 1) zonesTotal.one += 1; else if (zoneCount === 2) zonesTotal.two += 1; else zonesTotal.more += 1;
      s = performance.now();
      const acc = api.testInternals.MapAcceptance ? api.testInternals.MapAcceptance.generateValidated(seed, null, {}) : null;
      t.full += performance.now() - s;
    }
    const per = k => Math.round((t[k] / N) * 100) / 100;
    return {
      N, perSeedMs: { generate: per('generate'), gridNormal: per('gridNormal'), gridHeavy: per('gridHeavy'), structure: per('structure'), spawnSafety: per('spawnSafety'), reachability: per('bfsNormal'), routeProbe: per('routeProbe'), fullGenerateValidated: per('full') },
      zonesPerSeedAvg: Math.round((t.zonesPerSeed / N) * 100) / 100,
      zoneDistribution: zonesTotal,
      hasInternals: !!(api.testInternals && api.testInternals.MapData && api.testInternals.MapValidator),
      apiKeys: Object.keys(api).slice(0, 30)
    };
  })()`);
  fs.writeFileSync(path.join(PHASE, 'g11-profile-results.json'), JSON.stringify(data, null, 2));
  console.log(JSON.stringify(data));
  await browser.close();
})().catch(e => { console.error(e); process.exit(2); });
