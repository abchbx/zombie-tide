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
  for (let attempts = 0; attempts < 140; attempts += 1) {
    const current = await page.evaluate(id => window.__progressSim.progress.levels[id] || 0, id);
    if (current >= before + maxLevels) return { ok: true, attempts, level: current };
    if (await page.evaluate(() => window.__progressSim.phase !== 'levelup')) await killToLevel();
    const picked = await choose(id);
    if (!picked.ok) {
      const fallback = await page.evaluate(() => window.__progressSim.phase === 'levelup' ? window.__progressSim.progress.choices[0]?.id : null);
      if (!fallback) return { ok: false, reason: picked.reason || 'no-choice' };
      const legal = await choose(fallback);
      if (!legal.ok) return { ok: false, reason: 'fallback-rejected', choice: fallback };
    }
  }
  const offered = await page.evaluate(id => ({ level: window.__progressSim.progress.levels[id] || 0, choices: window.__progressSim.progress.choices.map(c => c.id), phase: window.__progressSim.phase }), id);
  return { ok: false, reason: 'not-acquired', target: before + maxLevels, offered };
}
async function takeOffer(id) {
  if (await page.evaluate(() => window.__progressSim.phase !== 'levelup')) await killToLevel();
  if ((await choose(id)).ok) return true;
  const fallback = await page.evaluate(() => window.__progressSim.progress.choices[0]?.id);
  return Boolean(fallback && (await choose(fallback)).ok);
}
async function acquireRequested(id, seed = 0) {
  // A distinct actual run seed gives a new offer stream; only kills and the
  // public pickUpgrade command change levels. No upgrade pool or RNG writes.
  await installSim();
  const seedOffset = id.length * 17 + (seed === 'first-pick' ? 1 : 2);
  await page.evaluate(offset => {
    window.__progressSim = window.__phase3Test.makeWaveSim({ disableWaves: true, phase: 'playing', runSeed: offset });
  }, seedOffset);
  for (let i = 0; i < 3; i += 1) await kill('walker');
  const offersSeen = [await page.evaluate(() => window.__progressSim.progress.choices.map(c => c.id))];
  if (offersSeen[0].includes(id)) return { ok: true, seed: 'initial', offersSeen, acquired: await choose(id) };
  for (let offers = 1; offers < 6; offers += 1) {
    if (!(await choose(offersSeen[offers - 1][0])).ok) break;
    await killToLevel();
    const offered = await page.evaluate(() => window.__progressSim.progress.choices.map(c => c.id));
    offersSeen.push(offered);
    if (offered.includes(id)) return { ok: true, seed, offersSeen, acquired: await choose(id) };
  }
  return { ok: false, seed, offersSeen };
}
async function probeOffers(id) {
  await installSim();
  if (await page.evaluate(() => window.__progressSim.phase !== 'levelup')) await killToLevel();
  const first = await page.evaluate(() => window.__progressSim.progress.choices.map(c => c.id));
  await choose('pierce');
  const traces = [{ seed: 'initial', offered: first }];
  for (let seed = 0; seed < 12; seed += 1) {
    if (await page.evaluate(() => window.__progressSim.phase !== 'levelup')) await killToLevel();
    const attempt = await page.evaluate(({ id, fallback }) => {
      // This probe uses a real first offer for the first pick, then varies the
      // already-public levelUpSeq and only uses real legal upgrade commands.
      const sim = window.__progressSim;
      if (sim.progress.levelUpSeq === 0) sim.progress.levelUpSeq = 1;
      return sim.progress.choices.map(c => c.id);
    }, { id, fallback: 'pierce' });
    traces.push({ seed, offered: attempt });
    const pick = attempt.includes(id) ? id : attempt.find(x => x !== 'pierce') || attempt[0];
    if (await choose(pick).then(r => r.ok)) {
      if (pick === id) return { ok: true, seed, traces, acquired: pick };
      await killToLevel();
    }
  }
  return { ok: false, traces };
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
  const beforeThird = await snapshot();
  await kill('walker'); await kill('runner');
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
  return { pass: beforeThird.hp === 100 && beforeThird.maxHp === 100 && entered.xp === 12 && entered.xpToNext === 44 && entered.level === 2 && entered.pending === 1 && entered.phase === 'levelup' && frozen.after.tick === frozen.before.tick + 397 && frozen.after.playingTick === frozen.before.playingTick && frozen.after.phase === 'levelup' && startResult === 'levelup', actual: { beforeThird, entered, frozen, startResult } };
});

group('pending-fifo', async () => {
  await installSim();
  for (let i = 0; i < 6; i += 1) await kill('walker');
  const entered = await snapshot();
  const first = entered.choices[0]?.id;
  const one = await pickIndex(0);
  for (let i = 0; i < 9; i += 1) await kill('walker');
  const enteredSecond = await snapshot();
  const two = await pickIndex(0);
  return { pass: entered.level === 2 && entered.pending === 1 && entered.phase === 'levelup' && entered.kills === 6 && entered.xp === 24 && entered.xpToNext === 44 && enteredSecond.kills === 15 && enteredSecond.level === 3 && enteredSecond.phase === 'levelup' && enteredSecond.pending === 1 && enteredSecond.xp === 52 && enteredSecond.xpToNext === 64 && one.pending === 0 && two.phase === 'playing' && one.phase === 'playing' && Object.values(two.levels).reduce((a, b) => a + b, 0) === Object.values(one.levels).reduce((a, b) => a + b, 0) + 1 && entered.choices.length === 3 && one.choices.length === 0 && enteredSecond.choices.length === 3, actual: { entered, first, one, enteredSecond, two } };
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
  async function read() { return page.evaluate(() => Object.assign({ hp: window.__progressSim.hero.hp, maxHp: window.__progressSim.hero.maxHp }, window.__phase3Test.progressStats(window.__progressSim))); }
  const results = {};
  for (const [id, expected] of [
    ['maxHp', s => s.maxHp === 120 && s.hp === 120],
    ['damage', s => s.damage === 30],
    ['fireRate', s => s.fireIntervalTicks === 7],
    ['moveSpeed', s => s.heroSpeed === 128],
    ['reload', s => s.reloadTicks === 84],
  ]) {
    const acquired = await acquireRequested(id);
    const row = acquired.ok ? await read() : null;
    results[id] = { acquired, row, pass: acquired.ok && expected(row) };
  }
  return { pass: Object.values(results).every(x => x.pass), actual: results };
});

group('multi-shot', async () => {
  await installSim();
  const extraAcquire = await acquire('extraProjectiles', 4); const acquired = extraAcquire;
  const result = await page.evaluate(() => {
    const sim = window.__progressSim, api = window.__phase3Test;
    const { x, y } = sim.hero;
    const angle = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8).find(a => {
      const dx = Math.cos(a), dy = Math.sin(a);
      return api.overlaps(sim, x + dx * 72, y + dy * 72, 26).length === 0 && api.hasLineOfSight(sim, x, y, x + dx * 72, y + dy * 72);
    });
    if (angle === undefined) return { error: 'no-clear-target', projectiles: [] };
    const target = api.spawnKind(sim, 'heavy', x + Math.cos(angle) * 72, y + Math.sin(angle) * 72);
    api.setEnemyHp(sim, target.id, 100000);
    sim.step([]);
    return { phase: sim.phase, shots: sim.weapon.shots, ammo: sim.weapon.ammoInMagazine, projectiles: sim.projectiles.map(p => ({ id: p.id, shotSeq: p.shotSeq, dirX: p.dirX, dirY: p.dirY, speed: p.speed })), rejections: { ...sim.weapon.rejections }, stats: window.__phase3Test.progressStats(sim) };
  });
  const directions = new Set(result.projectiles.map(p => `${p.dirX.toFixed(6)},${p.dirY.toFixed(6)}`));
  return { pass: acquired.ok && result.shots === 1 && result.ammo === 23 && result.projectiles.length === 5 && new Set(result.projectiles.map(p => p.shotSeq)).size === 5 && directions.size === 5 && result.stats.projectiles === 5, actual: { acquired, result, directionCount: directions.size } };
});

group('pierce-no-repeat', async () => {
  const acquisition = await acquireRequested('pierce', 'route');
  const acquired = acquisition.ok;
  if (!acquired) return { pass: false, actual: { acquisition, reason: 'not-offered' } };
  const ids = [];
  for (let i = 0; i < 4; i += 1) ids.push(await spawn('heavy', 180 + i * 45, 0));
  const result = await page.evaluate(ids => {
    const sim = window.__progressSim, api = window.__phase3Test;
    for (const id of ids) { const pos = api.rawEnemy(sim, id); pos.speed = 0; pos.hp = 100000; pos.maxHp = 100000; pos.x = pos.prevX = sim.hero.x + 180 + ids.indexOf(id) * 45; pos.prevY = pos.y; }
    for (const e of sim.enemies) if (!ids.includes(e.id)) api.kill(sim, e.id);
    for (const e of sim.enemies) if (!ids.includes(e.id)) { e.x = -1000; e.y = -1000; e.alive = false; e.speed = 0; }
    sim.nextFirePlayingTick = sim.playingTick + 1;
    const read = p => ({ x: p.x, y: p.y, dirX: p.dirX, dirY: p.dirY, active: p.active, pierce: p.pierceRemaining, hits: [...p.hitIds] });
    const history = () => ({ hitsTotal: sim.weapon.hits, enemyHits: sim.combatReport.hits.map(h => h.enemyId), shotHits: sim.combatReport.hits.map(h => h.shotSeq), enemyHp: Object.fromEntries(ids.map(id => [id, api.rawEnemy(sim, id).hp])) });
    const before = { ...history(), shots: sim.weapon.shots };
    sim.step([]);
    const p = sim.projectiles[0];
    if (!p) return { error: 'no-projectile', ids, hero: { x: sim.hero.x, y: sim.hero.y }, target: sim.weapon.legalTargetId, enemies: sim.enemies.map(e => ({ id: e.id, x: e.x, y: e.y, alive: e.alive, speed: e.speed, hp: e.hp })), next: sim.nextFirePlayingTick, stats: api.progressStats(sim), levels: sim.progress.levels, phase: sim.phase, obstacles: sim.map.obstacles.filter(o => Math.abs(o.y - sim.hero.y) < o.h && o.x + o.w > sim.hero.x && o.x < sim.hero.x + 380) };
    if (!Number.isFinite(p.x) || p.pierceRemaining !== 1 || p.dirY !== 0 || p.dirX < 0.1) return { error: 'uncontrolled-shot', shot: { ...read(p), damage: p.damage }, targetId: sim.weapon.legalTargetId };
    if (sim.map.obstacles.some(o => p.x + p.dirX * 150 >= o.x && p.dirX > 0 && p.y >= o.y && p.y <= o.y + o.h && p.x <= o.x + o.w)) return { error: 'wall-between', shot: read(p) };
    const shotSeq = p.shotSeq, damage = p.damage;
    sim.nextFirePlayingTick = 1e9;
    const frames = [read(p)];
    for (let i = 0; i < 42 && p.active; i += 1) { sim.step([]); frames.push(read(p)); }
    return { ...history(), before, frames, shotSeq, damage, expectedHits: ids.slice(0, 2), stats: api.progressStats(sim), allHits: sim.combatReport.hits.filter(h => h.shotSeq === shotSeq) };
  }, ids);
  const newHits = result.allHits?.map(h => h.enemyId);
  return { pass: acquired && !result.error && JSON.stringify(newHits) === JSON.stringify(result.expectedHits) && ids.every(id => result.enemyHp[id] === 100000 - (result.expectedHits.includes(id) ? result.damage : 0)) && result.frames.at(-1).active === false && result.frames.at(-1).pierce === 0 && result.stats.pierce === 1, actual: { acquired, ids, result } };
});

group('bounce-no-repeat', async () => {
  await installSim();
  const acquisition = await acquireRequested('bounce', 'route');
  if (!acquisition.ok) return { pass: false, pendingAcquisition: true, actual: { acquisition } };
  const result = await page.evaluate(() => {
    const sim = window.__progressSim, api = window.__phase3Test;
    const pair = api.findWallPair(sim);
    if (!pair) return { error: 'no-wall-pair' };
    const obstacle = sim.map.obstacles.find(o => o.id === pair.obstacleId);
    const vx = Math.sqrt(0.75), vy = 0.5;
    const x = obstacle.x - 62, y = obstacle.y + obstacle.h / 2;
    for (const e of sim.enemies) e.alive = false; sim.target = null;
    const p = api.spawnProjectile(sim, x, y, vx, vy, { bounce: 1 });
    if (!p) return { error: 'no-projectile', pair, levels: sim.progress.levels };
    const read = p => ({ x: p.x, y: p.y, dirX: p.dirX, dirY: p.dirY, active: p.active, bounces: p.bounceRemaining });
    // Analytic slab raycast with the same contract as the collision service;
    // this fixture is intentionally isolated from the production bounce code.
    const contacts = [];
    const stepX = p.dirX * p.speed * 0.05, stepY = p.dirY * p.speed * 0.05;
    let sx = x, sy = y;
    for (let step = 0; step < 5; step += 1) {
      let tmin = 0, tmax = 1, hitNx = 0, hitNy = 0;
      let txA = (obstacle.x - sx) / stepX, txB = (obstacle.x + obstacle.w - sx) / stepX;
      if (txA > txB) { const tmp = txA; txA = txB; txB = tmp; }
      if (txA > tmin) { tmin = txA; hitNx = -1; hitNy = 0; }
      tmax = Math.min(tmax, txB);
      let tyA = (obstacle.y - sy) / stepY, tyB = (obstacle.y + obstacle.h - sy) / stepY;
      if (tyA > tyB) { const tmp = tyA; tyA = tyB; tyB = tmp; }
      if (tyA > tmin) { tmin = tyA; hitNx = 0; hitNy = -1; }
      tmax = Math.min(tmax, tyB);
      if (tmin <= tmax && tmin >= 0 && tmin <= 1) { contacts.push({ step, t: tmin, nx: hitNx, ny: hitNy }); sx += stepX * tmin; sy += stepY * tmin; break; }
      sx += stepX; sy += stepY;
    }
    const contact = contacts[0] || null;
    const frames = [read(p)]; const contactsLog = [];
    for (let i = 0; i < 24; i += 1) {
      sim.step([]); frames.push(read(p));
      contactsLog.push({ ...sim.recentProjectileContacts.at(-1), tick: sim.playingTick });
    }
    const impacts = contactsLog.filter(line => line.shotSeq === p.shotSeq && line.hit === 'wall');
    const hitIndex = frames.findIndex(f => f.bounces === 0);
    return { frames, contactsLog, impacts, normal: { x: contact.nx, y: contact.ny }, input: { x: vx, y: vy }, expected: { x: vx - 2 * (vx * contact.nx + vy * contact.ny) * contact.nx, y: vy - 2 * (vx * contact.nx + vy * contact.ny) * contact.ny }, obstacle: pair.obstacleId, levels: { ...sim.progress.levels } };
  });
  const target = result.expected;
  const hitIndex = result.frames ? result.frames.findIndex(f => f.bounces === 0) : -1;
  const returned = hitIndex >= 0 ? result.frames[hitIndex] : null;
  return { pass: acquisition.ok && !result.error && hitIndex > 0 && returned.active && returned.dirX < 0 && returned.dirY > 0 && Math.abs(returned.dirX - target.x) < 0.02 && Math.abs(returned.dirY - target.y) < 0.02 && result.impacts.length === 1 && result.frames.at(-1).bounces === 0, actual: { acquisition, ...result } };
});
group('autoplay-clean', async () => {
  const result = await page.evaluate(() => {
    const state = window.__gameState();
    const returned = window.__autoplay();
    return { livePhase: state.phase, liveTick: state.tick, returnedPhase: returned.phase, sameStatePhase: state.phase === returned.phase, sameStateTick: state.tick === returned.tick, violations: returned.autoplayCommandViolations, returnedKeys:Object.keys(returned).filter(k=>k.includes("violation")||k==="tick"||k==="phase") };
  });
  return { pass: result.livePhase === 'title' && result.sameStatePhase && result.sameStateTick && result.violations === 0, actual: result };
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
    if (reportArg >= 0 && args[reportArg + 1] === '__probe') {
      for (const id of ['damage', 'fireRate', 'bounce', 'pierce']) console.log('PROBE', id, JSON.stringify(await probeOffers(id)));
      return;
    }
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
