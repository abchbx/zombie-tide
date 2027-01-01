'use strict';
// Independent production-path Boss checks. Fixtures only place bodies and step FixedStepSimulation;
// damage, summons, wave transitions and victory are always resolved by production functions.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const project = path.resolve(option('--project', 'feicheng-shichao'));
const reportPath = path.resolve(option('--report', path.join(__dirname, '03-02-production-red.json')));
const source = fs.readFileSync(path.join(project, 'game.js'), 'utf8');
const htmlPath = path.join(project, 'dist/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const report = { suite: '03-02-independent-production', sourceHash: sha256(source), builtHash: sha256(html), sourceIncluded: html.includes(source), ok: false, groups: [], errors: [], requests: [] };
function save() { fs.writeFileSync(reportPath + '.tmp', JSON.stringify(report, null, 2) + '\n'); fs.renameSync(reportPath + '.tmp', reportPath); }
(async () => {
  if (!report.sourceIncluded) throw new Error('dist does not contain current game.js');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 30000 });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', error => report.errors.push(error.message));
    page.on('request', request => { if (/^https?:/.test(request.url())) report.requests.push(request.url()); });
    await page.goto(pathToFileURL(htmlPath).href + '#test');
    await page.waitForFunction(() => window.__phase3Test, { timeout: 20000 });
    report.groups = await page.evaluate(() => {
      const a = window.__phase3Test;
      const T = a.tables.bossAbilities;
      const H = a.constants.HERO_RADIUS;
      const W = a.internals.WORLD_W, HH = a.internals.WORLD_H;
      const groups = [];
      const group = (id, checks, counters = {}) => ({ id, ok: checks.every(c => c.pass), checks, counters });
      const check = (name, pass, actual) => ({ name, pass: !!pass, actual });
      const fresh = (waves = false) => {
        const s = a.makeWaveSim({ runSeed: 0x51c1a2026, disableWaves: !waves });
        s.wave.index = 8; s.wave.spawnRemaining = 0; s.wave.enemiesRemaining = 0; s.wave.spawned = 0; s.wave.spawnTimer = 999999;
        s.weapon.ammoInMagazine = 0; s.weapon.reloading = true; s.weapon.reloadTicksRemaining = 1e9; s.nextFirePlayingTick = 1e9;
        s.projectilePool.forEach(p => { p.active = false; }); s.enemyProjectilePool.forEach(p => { p.active = false; }); s.projectiles.length = 0;
        a.setHeroMaxHp(s, 10000);
        return s;
      };
      const free = (s, x, y, r) => x >= r && y >= r && x <= W - r && y <= HH - r && a.internals.circleFree(x, y, r, s.map.obstacles);
      const openPair = (s, distance = 140) => {
        const hx = s.map.spawn.x, hy = s.map.spawn.y;
        for (const d of [distance, 180, 240, 320, 480]) for (let i = 0; i < 32; i++) {
          const angle = i * Math.PI / 16, bx = hx + Math.cos(angle) * d, by = hy + Math.sin(angle) * d;
          if (!free(s, hx, hy, H) || !free(s, bx, by, 52) || !a.hasLineOfSight(s, hx, hy, bx, by)) continue;
          let clear = true;
          for (let n = 0; n <= 24; n++) if (!free(s, bx + (hx - bx) * n / 24, by + (hy - by) * n / 24, 52)) { clear = false; break; }
          if (clear) return { hx, hy, bx, by };
        }
        return null;
      };
      const setup = (abilityIndex, distance = 140) => {
        const s = fresh(), pair = openPair(s, distance);
        if (!pair) return { s, pair: null };
        a.setHeroPosition(s, pair.hx, pair.hy);
        const spawned = a.placeBoss(s, { abilityIndex, cooldownRemaining: 0 });
        a.placeBoss(s, { x: pair.bx, y: pair.by, abilityIndex, cooldownRemaining: 0 });
        return { s, pair, spawned };
      };
      const untilActive = (s, warnTicks) => { for (let i = 0; i < warnTicks + 2 && s.boss.ai.phase !== 'active'; i++) a.tick(s, []); };

      // Production spawn + charge finite values and real damage, without calling the wrapper with missing x/y.
      {
        const f = setup(0, 120), checks = [], rows = [];
        checks.push(check('fixture-found', !!f.pair, f.pair));
        if (f.pair) {
          const s = f.s, initial = a.bossSnapshot(s), hp = s.hero.hp;
          checks.push(check('production-spawn-finite', [initial.x, initial.y].every(Number.isFinite), { x: initial.x, y: initial.y }));
          const warnHp = s.hero.hp; let warnStates = 0;
          for (let i = 0; i < T[0].warnTicks + 2 && s.boss.ai.phase !== 'active'; i++) { if (s.boss.ai.phase === 'warn') warnStates++; a.tick(s, []); }
          checks.push(check('charge-warning-harmless', s.hero.hp === warnHp && warnStates === T[0].warnTicks, { warnStates, hp: s.hero.hp }));
          let firstActive = null;
          for (let i = 0; i < 100 && s.boss.ai.phase === 'active'; i++) {
            const before = a.bossSnapshot(s); a.tick(s, []); const after = a.bossSnapshot(s);
            const row = { tick: s.tick, before: { x: before.x, y: before.y }, after: { x: after.x, y: after.y }, phase: after.ai.phase, travelled: after.ai.chargeTravelled, hp: s.hero.hp };
            if (!firstActive) firstActive = row; rows.push(row);
          }
          checks.push(check('first-active-finite-and-moves', firstActive && [firstActive.after.x, firstActive.after.y, firstActive.travelled].every(Number.isFinite) && firstActive.travelled > 0, firstActive));
          checks.push(check('charge-hits-once-for-table-damage', hp - s.hero.hp === T[0].damage && s.boss.ai.chargeHit === true, { hpDelta: hp - s.hero.hp, chargeHit: s.boss.ai.chargeHit, rows: rows.slice(-4) }));
          groups.push(group('charge-contact', checks, { firstActive, final: a.bossSnapshot(s) }));
        } else groups.push(group('charge-contact', checks));
      }

      // All three warning windows use the real idle -> warn -> active path.
      {
        const rows = [], checks = [];
        for (let index = 0; index < T.length; index++) {
          const f = setup(index, index === 2 ? 480 : 160);
          if (!f.pair) { checks.push(check(T[index].id + '-fixture', false)); continue; }
          const s = f.s, hp = s.hero.hp; let observed = 0; const remaining = [];
          for (let i = 0; i < T[index].warnTicks + 2 && s.boss.ai.phase !== 'active'; i++) {
            if (s.boss.ai.phase === 'warn') { observed++; remaining.push(s.boss.ai.warning.ticksRemaining); }
            a.tick(s, []);
          }
          rows.push({ id: T[index].id, observed, expected: T[index].warnTicks, hpDelta: hp - s.hero.hp, first: remaining[0], last: remaining[remaining.length - 1], phase: s.boss.ai.phase });
        }
        for (const row of rows) checks.push(check(row.id + '-warning-exact-and-harmless', row.observed === row.expected && row.hpDelta === 0 && row.first === row.expected && row.last === 1 && row.phase === 'active', row));
        groups.push(group('warn-window', checks, { rows }));
      }

      // Charge into a real building: first contact ends movement, with no tangent sliding.
      {
        const s = fresh(); let fixture = null;
        for (const o of s.map.obstacles) {
          if (o.w < 56 || o.h < 56) continue;
          const y = o.y + o.h / 2, bx = o.x + o.w + 70, hx = o.x - 70;
          if (free(s, bx, y, 52) && free(s, hx, y, H) && !a.hasLineOfSight(s, bx, y, hx, y)) { fixture = { o, bx, hx, y }; break; }
        }
        const checks = [check('wall-fixture-found', !!fixture, fixture && fixture.o.id)], rows = [];
        if (fixture) {
          a.setHeroPosition(s, fixture.hx, fixture.y); a.placeBoss(s, { abilityIndex: 0, cooldownRemaining: 0 }); a.placeBoss(s, { x: fixture.bx, y: fixture.y, abilityIndex: 0, cooldownRemaining: 0 });
          untilActive(s, T[0].warnTicks);
          const hp = s.hero.hp; let impact = null;
          for (let i = 0; i < 100 && s.boss.ai.phase === 'active'; i++) {
            const before = a.bossSnapshot(s); a.tick(s, []); const after = a.bossSnapshot(s);
            const row = { tick: s.tick, dx: after.x - before.x, dy: after.y - before.y, phase: after.ai.phase, reason: after.ai.chargeEndReason, x: after.x, y: after.y };
            rows.push(row); if (after.ai.chargeEndReason === 'wall') { impact = row; break; }
          }
          const stopped = [];
          for (let i = 0; i < 10; i++) { const before = a.bossSnapshot(s); a.tick(s, []); const after = a.bossSnapshot(s); stopped.push(Math.hypot(after.x - before.x, after.y - before.y)); }
          checks.push(check('wall-first-contact-recover', impact && impact.phase === 'recover' && impact.reason === 'wall', impact));
          checks.push(check('wall-no-slide-next-10-ticks', stopped.length === 10 && stopped.every(d => d <= 1e-9), stopped));
          checks.push(check('wall-not-overlapping-and-no-hero-damage', a.overlaps(s, s.boss.x, s.boss.y, 52).length === 0 && s.hero.hp === hp, { overlaps: a.overlaps(s, s.boss.x, s.boss.y, 52), hpDelta: hp - s.hero.hp }));
        }
        groups.push(group('charge-wall', checks, { rows, fixture: fixture && fixture.o.id }));
      }

      // Same slam production resolution, with and without a building on the segment.
      {
        const rows = [], checks = [];
        for (const obscured of [false, true]) {
          const s = fresh(); let pair = null;
          if (!obscured) pair = openPair(s, 160);
          else for (const o of s.map.obstacles) {
            if (o.w > 180 || o.h < 56) continue;
            const y = o.y + o.h / 2, left = o.x - 70, right = o.x + o.w + 70;
            if (free(s, left, y, 52) && free(s, right, y, H) && !a.hasLineOfSight(s, left, y, right, y) && Math.hypot(right - left, 0) <= T[1].radius) { pair = { bx: left, by: y, hx: right, hy: y, obstacle: o.id }; break; }
          }
          if (!pair) { checks.push(check('slam-fixture-' + obscured, false)); continue; }
          a.setHeroPosition(s, pair.hx, pair.hy); a.placeBoss(s, { abilityIndex: 1, cooldownRemaining: 0 }); a.placeBoss(s, { x: pair.bx, y: pair.by, abilityIndex: 1, cooldownRemaining: 0 });
          const hp = s.hero.hp; untilActive(s, T[1].warnTicks); a.tick(s, []);
          const row = { obscured, hpDelta: hp - s.hero.hp, expected: obscured ? 0 : T[1].damage, obstacle: pair.obstacle || null, phase: s.boss.ai.phase };
          rows.push(row); checks.push(check('slam-' + (obscured ? 'occluded' : 'clear'), row.hpDelta === row.expected, row));
        }
        groups.push(group('slam-los', checks, { rows }));
      }

      // Repeated real summon casts: cap, spawn geometry/reachability/distance, wave accounting.
      {
        const f = setup(2, 480), checks = [check('summon-fixture-found', !!f.pair)], casts = [];
        if (f.pair) {
          const s = f.s; let remainingBefore = s.wave.enemiesRemaining;
          for (let cast = 0; cast < 3; cast++) {
            a.placeBoss(s, { abilityIndex: 2, cooldownRemaining: 0 });
            const idsBefore = new Set(s.enemies.filter(e => e.alive && e.summoned).map(e => e.id));
            untilActive(s, T[2].warnTicks); a.tick(s, []);
            const live = s.enemies.filter(e => e.alive && e.summoned), added = live.filter(e => !idsBefore.has(e.id));
            const reach = a.reachableCells(s, 16);
            const bad = added.filter(e => {
              const col = Math.floor(e.x / reach.grid.cellSize), row = Math.floor(e.y / reach.grid.cellSize);
              return !a.internals.circleFree(e.x, e.y, 16, s.map.obstacles) || col < 0 || row < 0 || col >= reach.grid.columns || row >= reach.grid.rows || !reach.visited[row * reach.grid.columns + col] || Math.hypot(e.x - s.hero.x, e.y - s.hero.y) < 320;
            }).map(e => e.id);
            casts.push({ cast: cast + 1, count: live.length, added: added.length, remaining: s.wave.enemiesRemaining, remainingDelta: s.wave.enemiesRemaining - remainingBefore, bad });
            remainingBefore = s.wave.enemiesRemaining;
          }
          checks.push(check('summon-cap-six', casts.map(c => c.count).join(',') === '3,6,6', casts));
          checks.push(check('summon-spawns-all-legal', casts.every(c => c.bad.length === 0), casts));
          checks.push(check('summon-wave-count', casts.map(c => c.remainingDelta).join(',') === '3,3,0', casts));
          for (const e of s.enemies.filter(e => e.alive && e.summoned)) a.kill(s, e.id);
          checks.push(check('summon-clear-restores-zero', s.wave.enemiesRemaining === 0, s.wave.enemiesRemaining));
        }
        groups.push(group('summon-cap-wavecount', checks, { casts }));
      }

      // Real rest -> wave 8 hand-off, then consume the queued boss entry without duplicating it.
      {
        const s = a.makeWaveSim({ runSeed: 0x51c1a2026 }); a.setHeroMaxHp(s, 10000);
        s.wave.index = 7; s.phase = 'rest'; s.wave.restTicksRemaining = 1; s.wave.spawnRemaining = 0; s.wave.enemiesRemaining = 0;
        a.tick(s, []);
        const initialBosses = s.enemies.filter(e => e.alive && e.kind === 'boss');
        s.wave.spawnCursor = 38; s.wave.spawnRemaining = 1; s.wave.enemiesRemaining = 1; s.wave.spawned = 38; s.wave.spawnTimer = 0;
        a.tick(s, []);
        const bosses = s.enemies.filter(e => e.alive && e.kind === 'boss'), ids = bosses.map(e => e.id);
        const counters = { initialBosses: initialBosses.length, bosses: bosses.length, ids, spawnRemaining: s.wave.spawnRemaining, enemiesRemaining: s.wave.enemiesRemaining, spawned: s.wave.spawned, finite: bosses.every(b => Number.isFinite(b.x) && Number.isFinite(b.y)) };
        const checks = [check('wave8-spawns-one-finite-boss', counters.initialBosses === 1 && counters.bosses === 1 && counters.ids[0] === 'boss-01' && counters.finite, counters), check('wave8-queued-boss-consumed-not-duplicated', counters.spawnRemaining === 0 && counters.enemiesRemaining === 1 && counters.spawned === 39, counters)];
        groups.push(group('boss-wave-spawn', checks, counters));
      }

      // Real wave-1 spawning and killEnemy clear, then the complete 300-tick rest.
      {
        const s = a.makeWaveSim({ runSeed: 0x51c1a2026 }); a.setHeroMaxHp(s, 10000);
        s.weapon.ammoInMagazine = 0; s.weapon.reloading = true; s.weapon.reloadTicksRemaining = 1e9; s.nextFirePlayingTick = 1e9;
        const hp = s.hero.hp; let guard = 0;
        while (s.phase === 'playing' && s.wave.index === 1 && guard++ < 3000) { a.tick(s, []); for (const e of s.enemies) if (e.alive && e.waveIndex === 1) a.kill(s, e.id); }
        const entered = { phase: s.phase, remaining: s.wave.restTicksRemaining, tick: s.tick, transitions: s.phaseTransitionLog.filter(x => x.to === 'rest').length };
        let maxAlive = 0, restTicks = 0;
        while (s.phase === 'rest' && restTicks < 301) { maxAlive = Math.max(maxAlive, s.enemies.filter(e => e.alive).length); a.tick(s, []); restTicks++; }
        const ended = { phase: s.phase, wave: s.wave.index, restTicks, maxAlive, hpDelta: hp - s.hero.hp, rests: s.phaseTransitionLog.filter(x => x.to === 'rest').length };
        const checks = [check('rest-enter-300-once', entered.phase === 'rest' && entered.remaining === 300 && entered.transitions === 1, entered), check('rest-exact-300-and-next-wave', ended.phase === 'playing' && ended.wave === 2 && ended.restTicks === 300 && ended.maxAlive === 0 && ended.hpDelta === 0 && ended.rests === 1, ended)];
        groups.push(group('rest-timer', checks, { entered, ended }));
      }

      // Victory in both kill orders, plus living-Boss negative gate.
      {
        const rows = [], checks = [];
        for (const order of ['mob-only', 'boss-first', 'mob-first']) {
          const s = fresh(true); a.placeBoss(s, { abilityIndex: 0, cooldownRemaining: 120 });
          const mob = a.spawnKind(s, 'walker', s.map.spawn.x, s.map.spawn.y); s.wave.index = 8; s.wave.spawnRemaining = 0; s.wave.enemiesRemaining = 2;
          if (order === 'mob-only') a.kill(s, mob.id);
          else if (order === 'boss-first') { a.kill(s, 'boss-01'); rows.push({ order: 'boss-death', phase: s.phase, remaining: s.wave.enemiesRemaining, defeated: s.bossDefeated }); a.kill(s, mob.id); }
          else { a.kill(s, mob.id); rows.push({ order: 'mob-death', phase: s.phase, remaining: s.wave.enemiesRemaining, defeated: s.bossDefeated }); a.kill(s, 'boss-01'); }
          const row = { order, phase: s.phase, remaining: s.wave.enemiesRemaining, defeated: s.bossDefeated, result: s.result.kind, victories: s.phaseTransitionLog.filter(x => x.to === 'victory').length };
          rows.push(row);
          checks.push(check(order + '-gate', order === 'mob-only' ? row.phase === 'playing' && !row.defeated && row.remaining === 1 : row.phase === 'victory' && row.defeated && row.remaining === 0 && row.result === 'victory' && row.victories === 1, row));
        }
        groups.push(group('victory-gate', checks, { rows }));
      }
      return groups;
    });
    report.ok = report.errors.length === 0 && report.requests.length === 0 && report.groups.length === 8 && report.groups.every(g => g.ok);
    save();
    console.log(JSON.stringify({ ok: report.ok, sourceHash: report.sourceHash, groups: report.groups.map(g => ({ id: g.id, ok: g.ok, failures: g.checks.filter(c => !c.pass) })) }, null, 2));
    if (!report.ok) process.exitCode = 1;
  } finally { await browser.close(); }
})().catch(error => { report.error = String(error.stack || error); save(); console.error(report.error); process.exitCode = 1; });
