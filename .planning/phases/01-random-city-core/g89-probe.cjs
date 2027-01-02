'use strict';
const path = require('path');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const { pathToFileURL } = require('url');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(pathToFileURL('D:/Personal/game/feicheng-shichao/dist/index.html').href + '#test', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__phase1Test && window.__phase1Test.ready, null, { timeout: 6000 });
  const report = await page.evaluate(() => {
    const out = { validations: [], g09: null, corridors: null };
    for (const seed of [471474214, 123, 1, 0x51c1a2026]) {
      try {
        const r = window.__phase1Test.generate(seed, 0);
        out.validations.push({ seed, ok: r.validation.ok, categories: r.validation.categories, spawnFailures: (r.validation.spawnFailures || []), routeFailures: (r.validation.routeFailures || []), normalMisses: (r.validation.normalMisses || []), heavyMisses: (r.validation.heavyMisses || []), reachableCount: r.validation.reachableCount, cellCount: r.validation.cellCount, safeSpawnCount: r.validation.safeSpawnCount, obstacleCount: r.map.obstacles.length });
      } catch (e) { out.validations.push({ seed, error: String(e) }); }
    }
    try {
      const m = window.__phase1Test.generate(123, 0).map;
      const ids = m.obstacles.map(o => o.id);
      out.g09 = {
        plazaWest: ids.includes('central-plaza-west'),
        plazaEast: ids.includes('central-plaza-east'),
        monument: ids.includes('central-monument'),
        plazaSpec: m.obstacles.filter(o => o.id.startsWith('central-plaza')).map(o => ({ id: o.id, x: o.x, y: o.y, w: o.w, h: o.h })),
        spawnAreaId: m.spawnAreaId,
        zonesFree: (m.spawnZones || []).map(z => ({ id: z.id, x: z.x, y: z.y })).slice(0, 12)
      };
    } catch (e) { out.g09 = { error: String(e) }; }
    return out;
  });
  console.log(JSON.stringify({ report, errors }, null, 1));
  await browser.close();
})().catch(e => { console.error('PROBE_FAIL', e); process.exit(1); });
