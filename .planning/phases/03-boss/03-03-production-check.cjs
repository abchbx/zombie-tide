const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

const root = __dirname;
const project = path.resolve(root, '../../..');
const source = path.join(project, 'feicheng-shichao/game.js');
const args = process.argv.slice(2);
const reportArg = args.indexOf('--report');
const reportPath = reportArg >= 0 ? path.resolve(root, args[reportArg + 1]) : null;
const sourceHash = crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
const htmlPath = path.join(project, 'feicheng-shichao/dist/index.html');
const html = fs.readFileSync(htmlPath);
const embedded = html.includes(fs.readFileSync(source));
const groups = [];
let browser;
let page;
let seq = 1000;

function group(id, fn) { groups.push({ id, fn }); }
function command(tick, action, a = 0, b = 0) { return { tick, seq: ++seq, action, a, b }; }
async function makeSim() {
  return page.evaluate(() => window.__phase3Test.makeWaveSim({ disableWaves: true, phase: 'playing' }));
}
async function spawn(kind = 'walker', dx = 260, dy = 0) {
  return page.evaluate(({ kind, dx, dy }) => {
    const sim = window.__progressSim;
    const enemy = window.__phase3Test.spawnKind(sim, kind, sim.hero.x + dx, sim.hero.y + dy);
    return enemy && enemy.id;
  }, { kind, dx, dy });
}
async function installSim() {
  await page.evaluate(() => { window.__progressSim = window.__phase3Test.makeWaveSim({ disableWaves: true, phase: 'playing' }); });
}
async function kill(kind = 'walker') {
  const id = await spawn(kind);
  return page.evaluate(id => window.__phase3Test.kill(window.__progressSim, id), id);
}
async function killToLevel() {
  return page.evaluate(() => {
    const sim = window.__progressSim, api = window.__phase3Test;
    for (let i = 0; i < 80 && sim.phase !== 'levelup'; i += 1) {
      const enemy = api.spawnKind(sim, 'walker', sim.hero.x + 260, sim.hero.y);
      api.kill(sim, enemy.id);
    }
    return { phase: sim.phase, level: sim.progress.level, xp: sim.progress.xp, needed: sim.progress.xpToNext };
  });
}
async function choose(id) {
  return page.evaluate(id => {
    const sim = window.__progressSim, api = window.__phase3Test;
    if (sim.phase !== 'levelup') return { ok: false, reason: 'not-levelup' };
    const index = sim.progress.choices.findIndex(choice => choice.id === id);
    if (index < 0) return { ok: false, reason: 'not-offered', choices: sim.progress.choices.map(c => c.id) };
    sim.step([{ tick: sim.tick + 1, seq: ++window.__progressSeq, action: 'pickUpgrade', a: index, b: 0 }]);
    return { ok: true, level: sim.progress.levels[id] || 0 };
  }, id);
}
async function acquire(id, maxLevels = 1) {
  const before = await page.evaluate(id => window.__progressSim.progress.levels[id] || 0, id);
  for (let attempts = 0; attempts < 24; attempts += 1) {
    const current = await page.evaluate(id => window.__progressSim.progress.levels[id] || 0, id);
    if (current >= before + maxLevels) return { ok: true, attempts, level: current };
    if (await page.evaluate(() => window.__progressSim.phase !== 'levelup')) await killToLevel();
    const picked = await choose(id);
    if (!picked.ok) {
      const fallback = await page.evaluate(() => window.__progressSim.phase === 'levelup' ? window.__progressSim.progress.choices[0]?.id : null);
      if (!fallback) return { ok: false, reason: picked.reason || 'no-choice' };
      await choose(fallback);
    }
  }
  return { ok: false, reason: 'not-acquired' };
}
async function snapshot() {
  return page.evaluate(() => {
    const sim = window.__progressSim, p = sim.progress;
    return { phase: sim.phase, tick: sim.tick, playingTick: sim.playingTick, level: p.level, xp: p.xp,
      xpToNext: p.xpToNext, pending: p.pendingLevelUps, choices: p.choices.map(c => ({ id: c.id, level: c.level, max: c.max })),
      levels: { ...p.levels }, hp: sim.hero.hp, maxHp: sim.hero.maxHp,
      shots: sim.weapon.shots, ammo: sim.weapon.ammoInMagazine, kills: sim.weapon.kills,
      projectiles: sim.projectiles.length, projectileSeq: sim.projectiles.map(p => p.shotSeq),
      rejections: { ...sim.weapon.rejections }, bossDefeated: sim.bossDefeated };
  });
}
async function pickIndex(index) {
  return page.evaluate(index => {
    const sim = window.__progressSim;
    sim.step([{ tick: sim.tick + 1, seq: ++window.__progressSeq, action: 'pickUpgrade', a: index, b: 0 }]);
    return { phase: sim.phase, pending: sim.progress.pendingLevelUps, levels: { ...sim.progress.levels }, choices: sim.progress.choices.map(c => c.id) };
  }, index);
}

group('levelup-freeze', async () => {
  await installSim();
  await kill('walker'); await kill('runner');
  const beforeThird = await snapshot();
  await kill('spitter');
  const entered = await snapshot();
  const frozen = await page.evaluate(() => {
    const sim = window.__progressSim;
    const before = { tick: sim.tick, playingTick: sim.playingTick, phase: sim.phase };
    for (let i = 0; i < 397; i += 1) sim.step([]);
    return { before, after: { tick: sim.tick, playingTick: sim.playingTick, phase: sim.phase } };
  });
  const startResult = await page.evaluate(() => {
    const sim = window.__progressSim;
    sim.step([{ tick: sim.tick + 1, seq: ++window.__progressSeq, action: 'start' }]);
    return sim.phase;
  });
  return { pass: beforeThird.xp === 18 && entered.xp === 36 && entered.level === 2 && entered.pending === 1 && entered.phase === 'levelup' && frozen.after.tick === frozen.before.tick + 397 && frozen.after.playingTick === frozen.before.playingTick && frozen.after.phase === 'levelup' && startResult === 'levelup', actual: { beforeThird, entered, frozen, startResult } };
});

group('pending-fifo', async () => {
  await installSim();
  for (let i = 0; i < 6; i += 1) await kill('walker');
  const entered = await snapshot();
  const first = entered.choices[0]?.id;
  const one = await pickIndex(0);
  const two = await pickIndex(0);
  return { pass: entered.xp === 48 && entered.level === 3 && entered.pending === 2 && entered.phase === 'levelup' && one.pending === 1 && one.phase === 'levelup' && two.pending === 0 && two.phase === 'playing' && entered.choices.length === 3 && one.choices.length === 3, actual: { entered, first, one, two } };
});

group('choices-deterministic', async () => {
  async function run() {
    await installSim();
    await page.evaluate(() => { window.__progressSeq = 5000; });
    for (let i = 0; i < 3; i += 1) await kill('walker');
    return snapshot();
  }
  const a = await run(), b = await run();
  return { pass: JSON.stringify(a.choices) === JSON.stringify(b.choices) && a.choices.length === 3 && new Set(a.choices.map(c => c.id)).size === 3, actual: { a: a.choices, b: b.choices } };
});

group('choices-legal', async () => {
  await installSim();
  await killToLevel();
  const bad = await page.evaluate(() => {
    const sim = window.__progressSim;
    for (const a of [-1, 3, 1.5, 99]) sim.step([{ tick: sim.tick + 1, seq: ++window.__progressSeq, action: 'pickUpgrade', a, b: 0 }]);
    return { phase: sim.phase, pending: sim.progress.pendingLevelUps, levels: { ...sim.progress.levels } };
  });
  const good = await pickIndex(0);
  const repeat = await pickIndex(0);
  const offered = await page.evaluate(() => window.__progressSim.progress.choices || []);
  return { pass: bad.phase === 'levelup' && bad.pending === 1 && Object.keys(bad.levels).length === 0 && good.phase === 'playing' && good.pending === 0 && Object.values(good.levels).reduce((a, b) => a + b, 0) === 1 && Object.values(repeat.levels).reduce((a, b) => a + b, 0) === 1 && Array.isArray(offered), actual: { bad, good, repeat } };
});

group('basic-stats-real', async () => {
  await installSim();
  const maxHp = await acquire('maxHp');
  const hp = await snapshot();
  const damage = await acquire('damage');
  const stats = await page.evaluate(() => window.__phase3Test.progressStats(window.__progressSim));
  const rate = await acquire('fireRate');
  const rateStats = await page.evaluate(() => window.__phase3Test.progressStats(window.__progressSim));
  const speed = await acquire('moveSpeed');
  const speedStats = await page.evaluate(() => window.__phase3Test.progressStats(window.__progressSim));
  const reload = await acquire('reload');
  const reloadStats = await page.evaluate(() => window.__phase3Test.progressStats(window.__progressSim));
  return { pass: maxHp.ok && hp.maxHp === 120 && hp.hp === 120 && damage.ok && stats.damage === 30 && rate.ok && rateStats.fireIntervalTicks === 7 && speed.ok && speedStats.heroSpeed === 128 && reload.ok && reloadStats.reloadTicks === 84, actual: { maxHp, hp, damage, stats, rate, rateStats, speed, speedStats, reload, reloadStats } };
});

group('multi-shot', async () => {
  await installSim();
  const acquired = await acquire('extraProjectiles', 4);
  const target = await spawn('heavy', 400, 0);
  await page.evaluate(id => window.__phase3Test.setEnemyHp(window.__progressSim, id, 100000), target);
  const result = await page.evaluate(() => {
    const sim = window.__progressSim;
    sim.step([]);
    return { phase: sim.phase, shots: sim.weapon.shots, ammo: sim.weapon.ammoInMagazine, projectiles: sim.projectiles.map(p => ({ id: p.id, shotSeq: p.shotSeq, dirX: p.dirX, dirY: p.dirY, speed: p.speed })), rejections: { ...sim.weapon.rejections }, stats: window.__phase3Test.progressStats(sim) };
  });
  const directions = new Set(result.projectiles.map(p => `${p.dirX.toFixed(6)},${p.dirY.toFixed(6)}`));
  return { pass: acquired.ok && result.shots === 1 && result.ammo === 23 && result.projectiles.length === 5 && new Set(result.projectiles.map(p => p.shotSeq)).size === 5 && directions.size === 5 && result.stats.projectiles === 5, actual: { acquired, result, directionCount: directions.size } };
});

group('pierce-no-repeat', async () => {
  await installSim();
  const acquired = await acquire('pierce');
  const ids = [];
  for (let i = 0; i < 4; i += 1) ids.push(await spawn('heavy', 220 + i * 45, 0));
  const result = await page.evaluate(ids => {
    const sim = window.__progressSim, api = window.__phase3Test;
    for (const id of ids) { const e = api.rawEnemy(sim, id); e.speed = 0; e.hp = 100000; e.maxHp = 100000; }
    sim.nextFirePlayingTick = 999999;
    sim.step([]);
    const p = sim.projectiles[0];
    if (!p) return { error: 'no-projectile' };
    p.x = ids.length ? api.rawEnemy(sim, ids[0]).x - 30 : p.x; p.y = api.rawEnemy(sim, ids[0]).y; p.prevX = p.x; p.prevY = p.y; p.dirX = 1; p.dirY = 0; p.speed = 900; p.travelled = 0; p.range = 620;
    const initialHits = sim.weapon.hits;
    sim.step([]);
    return { hitsDelta: sim.weapon.hits - initialHits, enemyHits: sim.combatReport.hits.map(h => h.enemyId), shotHits: sim.combatReport.hits.map(h => h.shotSeq), projectileActive: p.active, hitIds: p.hitIds ? Array.from(p.hitIds) : null, pierceRemaining: p.pierceRemaining };
  }, ids);
  const unique = new Set(result.enemyHits || []);
  return { pass: acquired.ok && !result.error && result.hitsDelta >= 2 && result.hitsDelta <= 3 && unique.size === result.enemyHits.length && result.pierceRemaining >= 0 && result.hitIds && result.hitIds.length === result.enemyHits.length, actual: { acquired, ids, result } };
});

group('bounce-no-repeat', async () => {
  await installSim();
  const acquired = await acquire('bounce');
  const pair = await page.evaluate(() => window.__phase3Test.findWallPair(window.__progressSim));
  if (!pair) return { pass: false, actual: { acquired, error: 'no-wall-pair' } };
  const result = await page.evaluate(pair => {
    const sim = window.__progressSim, api = window.__phase3Test;
    const obstacle = sim.map.obstacles.find(o => o.id === pair.obstacleId);
    const y = obstacle.y + obstacle.h / 2, x = obstacle.x - 120;
    const p = api.spawnProjectile(sim, x, y, 1, 0);
    if (!p) return { error: 'no-projectile' };
    const beforeDir = p.dirX;
    sim.step([]);
    return { beforeDir, afterDir: p.dirX, x: p.x, y: p.y, active: p.active, bounces: p.bounceRemaining, wall: pair.obstacleId, obstacle: { x: obstacle.x, y: obstacle.y, w: obstacle.w, h: obstacle.h } };
  }, pair);
  return { pass: acquired.ok && !result.error && result.active && result.afterDir === -result.beforeDir && result.bounces === 0 && result.x <= result.obstacle.x - 0.49, actual: { acquired, pair, result } };
});

group('autoplay-clean', async () => {
  const result = await page.evaluate(async () => {
    const results = [];
    for (const phase of ['title', 'playing', 'levelup', 'victory', 'defeat']) {
      const state = phase === 'levelup' ? { phase, tick: 10, choices: [{ id: 'damage' }], hero: { x: 100, y: 100 } } : { phase, tick: 10, hero: { x: 100, y: 100 } };
      const returned = window.__autoplay(state);
      results.push({ phase, returnedPhase: returned.phase, violations: returned.autoplayCommandViolations });
    }
    return results;
  });
  return { pass: result.every(r => r.returnedPhase === r.phase && r.violations === 0), actual: result };
});

group('choices-exposed-and-restart', async () => {
  await installSim();
  await killToLevel();
  const exposed = await page.evaluate(() => {
    const state = window.__phase3Test.gameStateFor(window.__progressSim);
    return { statePhase: state.phase, stateChoices: state.choices, livePhase: window.__progressSim.phase };
  });
  await page.evaluate(() => {
    const sim = window.__progressSim;
    sim.step([{ tick: sim.tick + 1, seq: ++window.__progressSeq, action: 'restartRun' }]);
  });
  const reset = await snapshot();
  return { pass: Array.isArray(exposed.stateChoices) && reset.phase === 'playing' && reset.level === 1 && reset.xp === 0 && reset.pending === 0 && Object.keys(reset.levels).length === 0 && reset.maxHp === 100 && reset.hp === 100 && reset.shots === 0 && reset.ammo === 24 && reset.projectiles === 0 && reset.bossDefeated === false, actual: { exposed, reset } };
});

(async () => {
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.addInitScript(() => { window.__progressSeq = 1000; });
    page.on('pageerror', error => console.error('PAGEERROR', error.message));
    await page.goto('file:///' + htmlPath.replace(/\\/g, '/') + '#test');
    await page.waitForFunction(() => !!window.__phase3Test);
    const results = [];
    for (const item of groups) {
      try {
        const result = await item.fn();
        results.push({ id: item.id, ok: result.pass === true, failures: result.pass === true ? [] : [{ name: item.id, pass: false, actual: result.actual }] });
      } catch (error) {
        results.push({ id: item.id, ok: false, failures: [{ name: item.id, pass: false, error: error.stack || error.message }] });
      }
      console.log(item.id, results[results.length - 1].ok ? 'PASS' : 'FAIL');
    }
    const report = { ok: results.every(r => r.ok) && embedded, sourceHash, builtHash: crypto.createHash('sha256').update(html).digest('hex'), sourceIncluded: embedded, groups: results };
    if (reportPath) { fs.mkdirSync(path.dirname(reportPath), { recursive: true }); fs.writeFileSync(reportPath, JSON.stringify(report, null, 2)); }
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.ok ? 0 : 1;
  } finally { await browser.close(); }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
