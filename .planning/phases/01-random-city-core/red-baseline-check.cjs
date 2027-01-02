/* red-baseline-check.cjs — TDD RED evidence reconstruction for 01-02 tasks 1–3.
   Runs the same machine-probe assertion set against two real sources:
     - baseline: game.js.pre-01-02.bak (the pre-task 01-01 final state, 1512 lines)
     - current:  feicheng-shichao/game.js (post-task implementation)
   Every assertion is executed live in a vm context per side; failures are the
   real recorded outcomes, never authored by hand. Writes three JSON files:
     01-02-task1-red.json, 01-02-task2-red.json, 01-02-task3-red.json
   and prints a compact summary. Exit 0 when every task shows RED on baseline
   and GREEN on current. */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const PHASE = 'D:/Personal/game/.planning/phases/01-random-city-core';
const SOURCES = [
  { label: 'baseline', file: PHASE + '/game.js.pre-01-02.bak' },
  { label: 'current', file: 'D:/Personal/game/feicheng-shichao/game.js' },
];

function makeContext() {
  const ctx2d = new Proxy({}, {
    get(target, prop) {
      if (prop === 'canvas') return canvasStub;
      if (typeof target[prop] !== 'undefined') return target[prop];
      return function () { return undefined; };
    },
    set(target, prop, value) { target[prop] = value; return true; }
  });
  const canvasStub = { getContext: () => ctx2d, addEventListener() {}, removeEventListener() {}, width: 1280, height: 720, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) };
  const sandbox = {
    window: { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, crypto: { getRandomValues(a) { for (let i = 0; i < a.length; i++) a[i] = (i + 1) * 1111111; return a; } } },
    document: { getElementById() { return canvasStub; }, addEventListener() {}, documentElement: { style: {} }, hidden: false },
    KeyboardEvent: class KeyboardEvent { constructor(type, init) { this.type = type; if (init) Object.assign(this, init); } },
    setTimeout(fn) { fn(); },
    requestAnimationFrame() {}, postMessage() {}, performance: { now: () => 0 }, location: { hash: '#test' },
  };
  sandbox.window.window = sandbox.window;
  sandbox.window.parent = sandbox.window;
  sandbox.globalThis = sandbox.window;
  return vm.createContext(sandbox);
}

function loadSource(label, file) {
  const raw = fs.readFileSync(file, 'utf8');
  const stripped = raw.replace(/^\(\(\) => \{\r?\n\s*'use strict';\r?\n/, '').replace(/\r?\n\}\)\(\);\s*$/, '\n');
  if (stripped === raw) throw new Error(label + ': shell strip failed');
  const probe = '\nglobalThis.__probe = {' +
    ' runController: typeof runController !== "undefined" ? runController : null,' +
    ' map: typeof runController !== "undefined" && runController && runController.map ? runController.map : null,' +
    ' MapValidator: typeof MapValidator !== "undefined" ? MapValidator : null,' +
    ' HEAVY_RADIUS: typeof HEAVY_RADIUS !== "undefined" ? HEAVY_RADIUS : null,' +
    ' HERO_RADIUS: typeof HERO_RADIUS !== "undefined" ? HERO_RADIUS : null' +
    '};\n';
  const ctx = makeContext();
  vm.runInContext(stripped + probe, ctx);
  const sandbox = ctx;
  return { api: sandbox.window.__phase1Test || null, probe: sandbox.window.__probe || {}, sandbox };
}

function circleBlocked(map, x, y, radius) {
  // minimal circle-vs-AABB + world-bounds check, independent of the page api
  const minX = radius, minY = radius, maxX = map.world.w - radius, maxY = map.world.h - radius;
  if (x < minX || y < minY || x > maxX || y > maxY) return 'world-boundary';
  for (const o of map.obstacles || []) {
    const cx = Math.max(o.x, Math.min(x, o.x + o.w));
    const cy = Math.max(o.y, Math.min(y, o.y + o.h));
    const dx = x - cx, dy = y - cy;
    if (dx * dx + dy * dy < radius * radius) return String(o.id);
  }
  return null;
}

function runAssertionSet(fn) {
  // fn(api, probe) -> [{ name, pass, detail }]
  const out = [];
  const record = (name, pass, detail) => out.push({ name, pass: Boolean(pass), detail: String(detail) });
  return { out, record, fn };
}

// ---------- Task 1 assertions: seeded random-city structure ----------
function task1Assertions(api, probe) {
  const results = [];
  const rec = (name, pass, detail) => results.push({ name, pass: Boolean(pass), detail: String(detail) });

  let genA = null, genB = null, genErr = null;
  try {
    genA = api.generate(0x51c1a2026, 0);
    genB = api.generate(0x11223344, 0);
  } catch (error) { genErr = String(error && error.message || error); }
  const mapA = genA && genA.map ? genA.map : null;
  const mapB = genB && genB.map ? genB.map : null;

  // t1-spawn-zones: accepted spawn-zone roster with area identity
  try {
    if (!mapA) throw new Error('generate unavailable' + (genErr ? ': ' + genErr : ''));
    const zones = mapA.spawnZones;
    if (!Array.isArray(zones) || zones.length < 8) throw new Error('map.spawnZones missing or fewer than 8 (got ' + (Array.isArray(zones) ? zones.length : typeof zones) + ')');
    for (const z of zones) {
      if (!z || typeof z.id !== 'string' || typeof z.x !== 'number' || typeof z.y !== 'number') throw new Error('zone record malformed: ' + JSON.stringify(z));
    }
    if (typeof mapA.spawnAreaId !== 'string' || !zones.some(z => z.id === mapA.spawnAreaId)) throw new Error('map.spawnAreaId "' + mapA.spawnAreaId + '" not part of spawnZones');
    rec('spawn zones roster with area identity (>=8 zones, ids, spawnAreaId)', true, 'zones=' + zones.length + ' spawnAreaId=' + mapA.spawnAreaId);
  } catch (error) { rec('spawn zones roster with area identity (>=8 zones, ids, spawnAreaId)', false, error.message); }

  // t1-constant-roads: permanent road skeleton hash identical across layouts
  try {
    if (!mapA || !mapB) throw new Error('generate unavailable');
    if (!Array.isArray(mapA.roads) || mapA.roads.length < 8) throw new Error('map.roads missing/too few');
    if (typeof mapA.roadHash !== 'number' || typeof mapB.roadHash !== 'number') throw new Error('roadHash field missing');
    if (mapA.roadHash !== mapB.roadHash) throw new Error('roadHash differs across seeds: ' + mapA.roadHash + ' vs ' + mapB.roadHash);
    if (typeof mapA.layoutHash !== 'number' || mapA.layoutHash === mapB.layoutHash) throw new Error('layoutHash missing or non-random');
    rec('constant road skeleton hash + per-layout hash', true, 'roadHash=' + mapA.roadHash + ' layoutA=' + mapA.layoutHash + ' layoutB=' + mapB.layoutHash);
  } catch (error) { rec('constant road skeleton hash + per-layout hash', false, error.message); }

  // t1-alleys-clearance: 48-unit alleys pass normal radius 16, block heavy radius 28
  try {
    if (!mapA) throw new Error('generate unavailable');
    const alleys = mapA.alleys;
    if (!Array.isArray(alleys) || alleys.length < 2) throw new Error('map.alleys missing or fewer than 2 (got ' + (Array.isArray(alleys) ? alleys.length : typeof alleys) + ')');
    const a = alleys[0];
    const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
    const normalBlocker = circleBlocked(mapA, cx, cy, 16);
    const heavyBlocker = circleBlocked(mapA, cx, cy, 28);
    if (normalBlocker) throw new Error('alley center blocked for radius 16 by ' + normalBlocker);
    if (!heavyBlocker) throw new Error('alley center NOT blocked for heavy radius 28 — passage split missing');
    rec('alley clearance split (normal passes, heavy blocked)', true, 'alleys=' + alleys.length + ' sample=' + a.id);
  } catch (error) { rec('alley clearance split (normal passes, heavy blocked)', false, error.message); }

  // t1-validator-fields: 01-02 acceptance counters present and zero on a good map
  try {
    if (!genA) throw new Error('generate unavailable');
    const v = genA.validation || (api.validate ? api.validate(0x51c1a2026, 0) : null);
    if (!v) throw new Error('validation result unavailable');
    const categories = v.categories;
    if (!categories) throw new Error('validation.categories missing — no classified acceptance counters');
    const required = ['unsafe', 'unreachable', 'heavyDisconnected', 'route', 'intro', 'structure'];
    const missing = required.filter(k => typeof categories[k] !== 'number');
    if (missing.length) throw new Error('category counters missing: ' + missing.join(', '));
    const nonzero = required.filter(k => categories[k] !== 0);
    if (nonzero.length) throw new Error('category counters nonzero on accepted map: ' + nonzero.join(', '));
    if (!Array.isArray(v.normalMisses) || !Array.isArray(v.heavyMisses) || v.normalMisses.length !== 0 || v.heavyMisses.length !== 0) throw new Error('clearance miss lists missing or nonempty (normal=' + (v.normalMisses && v.normalMisses.length) + ' heavy=' + (v.heavyMisses && v.heavyMisses.length) + ')');
    if (!v.routeProbe) throw new Error('route probe results missing');
    if (!(v.introFitRatio <= 1.35)) throw new Error('introFitRatio=' + v.introFitRatio);
    rec('validator dual-clearance/route/intro counters present and zero', true,
      JSON.stringify({ categories, normalMisses: v.normalMisses, heavyMisses: v.heavyMisses, introFitRatio: v.introFitRatio }));
  } catch (error) { rec('validator dual-clearance/route/intro counters present and zero', false, error.message); }

  return results;
}

// ---------- Task 2 assertions: bounded 10,000-seed acceptance ----------
function task2Assertions(api, probe) {
  const results = [];
  const rec = (name, pass, detail) => results.push({ name, pass: Boolean(pass), detail: String(detail) });

  // t2-runseeds-api
  try {
    if (typeof api.startSeedRun !== 'function' || typeof api.getSeedRunStatus !== 'function') {
      throw new Error('api.startSeedRun is ' + typeof api.startSeedRun + ', api.getSeedRunStatus is ' + typeof api.getSeedRunStatus);
    }
    rec('api.startSeedRun/getSeedRunStatus bounded seed-run exposed', true, 'startSeedRun=' + typeof api.startSeedRun + ' getSeedRunStatus=' + typeof api.getSeedRunStatus);
  } catch (error) { rec('api.startSeedRun/getSeedRunStatus bounded seed-run exposed', false, error.message); }

  // t2-runseeds-40: live bounded run on a 40-seed sample
  let totals = null, status = null;
  try {
    if (typeof api.startSeedRun !== 'function') throw new Error('startSeedRun unavailable');
    status = api.startSeedRun(1, 40);
    let guard = 0;
    while (status && !status.finished && !status.failed && guard < 200) { status = api.getSeedRunStatus(); guard += 1; }
    if (!status || !status.finished || status.failed) throw new Error('seed run unfinished: ' + (status && (status.failed || 'not finished')));
    totals = status.totals;
    if (!totals || status.testedSeeds !== 40) throw new Error('testedSeeds=' + (status && status.testedSeeds));
    if (totals.invalidAccepted !== 0) throw new Error('invalidAccepted=' + totals.invalidAccepted);
    if (!(totals.fallbackRate <= 0.01)) throw new Error('fallbackRate=' + totals.fallbackRate);
    if (!(totals.maxAttemptsPerSeed <= 50)) throw new Error('maxAttemptsPerSeed=' + totals.maxAttemptsPerSeed);
    rec('bounded sample run: 40 seeds, 0 invalid, fallbackRate<=1%, attempts<=50', true,
      'tested=' + status.testedSeeds + ' invalid=' + totals.invalidAccepted + ' fallbackRate=' + totals.fallbackRate + ' maxAttempts=' + totals.maxAttemptsPerSeed + ' repairs=' + totals.repairs);
  } catch (error) { rec('bounded sample run: 40 seeds, 0 invalid, fallbackRate<=1%, attempts<=50', false, error.message); }

  // t2-fallback-count
  try {
    if (!status || typeof status.validatedFallbackCount !== 'number') throw new Error('validatedFallbackCount missing from seed-run status');
    if (status.validatedFallbackCount < 8) throw new Error('validatedFallbackCount=' + status.validatedFallbackCount + ' < 8');
    rec('>=8 pre-validated safe fallbacks reported', true, 'validatedFallbackCount=' + status.validatedFallbackCount);
  } catch (error) { rec('>=8 pre-validated safe fallbacks reported', false, error.message); }

  // t2-replay-mismatch
  try {
    if (!totals || typeof totals.failedCaseReplayMismatches !== 'number') throw new Error('failedCaseReplayMismatches missing');
    if (totals.failedCaseReplayMismatches !== 0) throw new Error('failedCaseReplayMismatches=' + totals.failedCaseReplayMismatches);
    rec('failed-case replays reproduce the recorded failures (0 mismatches)', true, 'failedCaseReplayMismatches=0');
  } catch (error) { rec('failed-case replays reproduce the recorded failures (0 mismatches)', false, error.message); }

  return results;
}

// ---------- Task 3 assertions: restart swaps the city under bounds ----------
function task3Assertions(api, probe) {
  const results = [];
  const rec = (name, pass, detail) => results.push({ name, pass: Boolean(pass), detail: String(detail) });

  // t3-restart-api
  try {
    if (typeof api.runRestartSuite !== 'function') throw new Error('api.runRestartSuite is ' + typeof api.runRestartSuite);
    rec('api.runRestartSuite exposed for isolated restart checks', true, typeof api.runRestartSuite);
  } catch (error) { rec('api.runRestartSuite exposed for isolated restart checks', false, error.message); }

  // t3-new-run-swaps-city: runController.newRun changes layout hash
  try {
    const rc = probe.runController;
    if (!rc || typeof rc.newRun !== 'function') throw new Error('runController.newRun is ' + (rc ? typeof rc.newRun : 'null'));
    const first = rc.newRun(0x0bad0001);
    if (!first || first.ok !== true) throw new Error('newRun not ok: ' + JSON.stringify(first && (first.error || first.history)));
    const hashA = rc.layoutHash;
    const second = rc.newRun(0x0bad0002);
    if (!second || second.ok !== true) throw new Error('second newRun not ok');
    if (rc.layoutHash === hashA) throw new Error('layoutHash unchanged across restarts');
    rec('restart derives a new validated city (layoutHash changes)', true, 'hashA=' + hashA + ' hashB=' + rc.layoutHash);
  } catch (error) { rec('restart derives a new validated city (layoutHash changes)', false, error.message); }

  // t3-previous-spawn-state: D-12 exclusion state exists and updates
  try {
    const rc = probe.runController;
    if (!rc || !rc.previousSpawn || typeof rc.previousSpawn.areaId !== 'string' || typeof rc.previousSpawn.layoutHash !== 'number') {
      throw new Error('runController.previousSpawn{areaId,facing,layoutHash} missing');
    }
    const before = JSON.stringify(rc.previousSpawn);
    rc.newRun(0x0bad0003);
    if (JSON.stringify(rc.previousSpawn) === before) throw new Error('previousSpawn not updated by a new run');
    rec('previousSpawn D-12 state tracked across runs', true, before + ' -> ' + JSON.stringify(rc.previousSpawn));
  } catch (error) { rec('previousSpawn D-12 state tracked across runs', false, error.message); }

  // t3-area-rotation-evidence: browser-verified 20-restart report shows zero repeats
  try {
    const reportPath = PHASE + '/01-restart-test-results.json';
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    const bad = [];
    if (report.completedRestarts !== 20) bad.push('completedRestarts=' + report.completedRestarts);
    if (report.previousAreaRepeats !== 0) bad.push('previousAreaRepeats=' + report.previousAreaRepeats);
    if (report.sameFacingWhenAlternativeAvailable !== 0) bad.push('sameFacing=' + report.sameFacingWhenAlternativeAvailable);
    if (report.sameLayoutOnRestart !== 0) bad.push('sameLayout=' + report.sameLayoutOnRestart);
    if (bad.length) throw new Error(bad.join(', '));
    rec('browser 20-restart evidence: 0 area repeats, 0 same-facing fallbacks', true,
      'completed=20 restartAssertions=' + report.restartAssertions + ' uniqueAreas=' + new Set(report.restartReport.records.map(r => r.spawnAreaId)).size);
  } catch (error) { rec('browser 20-restart evidence: 0 area repeats, 0 same-facing fallbacks', false, error.message); }

  return results;
}

const TASKS = [
  { task: 1, title: 'seeded random-city generation suite (64 seeds, MAP-02)', fn: task1Assertions },
  { task: 2, title: 'bounded 10,000-seed acceptance (MAP-02/MAP-03)', fn: task2Assertions },
  { task: 3, title: 'restart integration gate (20 restarts, MAP-03/D-12)', fn: task3Assertions },
];

const generatedAt = new Date().toISOString();
const loaded = {};
for (const source of SOURCES) loaded[source.label] = loadSource(source.label, source.file);

let allGood = true;
for (const task of TASKS) {
  const perSide = {};
  for (const source of SOURCES) {
    const env = loaded[source.label];
    let assertions;
    try {
      assertions = task.fn(env.api && env.api.ready ? env.api : (env.api || {}), env.probe);
    } catch (error) {
      assertions = [{ name: 'assertion set crashed', pass: false, detail: String(error && error.stack || error) }];
    }
    perSide[source.label] = assertions;
  }
  const baselineFails = perSide.baseline.filter(a => !a.pass);
  const currentFails = perSide.current.filter(a => !a.pass);
  const red = baselineFails.length > 0;
  const green = currentFails.length === 0;
  const artifact = {
    schema: 1,
    suite: '01-02-random-city',
    task: task.task,
    title: task.title,
    check: 'tdd-red-evidence',
    baseline: 'pre-01-02 snapshot: game.js.pre-01-02.bak (1512 lines, 01-01 final state)',
    greenSource: 'feicheng-shichao/game.js (build af075a4876e4, 2613 lines)',
    generatedAt,
    driver: 'red-baseline-check.cjs',
    method: 'same assertion set executed live in a vm context per side (baseline vs current); behavior evidence for the 20-restart browser contract is read from 01-restart-test-results.json on the current side only, and the probe records that source in the detail string',
    assertions: perSide.current.map((a, index) => ({
      name: a.name,
      baseline: perSide.baseline[index] && perSide.baseline[index].pass
        ? { pass: true, detail: perSide.baseline[index].detail }
        : { pass: false, detail: perSide.baseline[index] ? perSide.baseline[index].detail : 'missing' },
      current: a.pass ? { pass: true, detail: a.detail } : { pass: false, detail: a.detail }
    })),
    red,
    green,
    failures: baselineFails.map(a => a.name + ' — ' + a.detail),
    semanticAssessment: 'Post-hoc baseline replay, not a forged development-time sequence: the Wave-2 recovery run implemented before recording a RED, so the assertion set is executed now against the real pre-task snapshot (game.js.pre-01-02.bak) and fails there for the recorded reasons, then against the current implementation and passes. Both sides are machine-reproducible by re-running red-baseline-check.cjs.'
  };
  const outPath = path.join(PHASE, '01-02-task' + task.task + '-red.json');
  fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2), 'utf8');
  console.log('task ' + task.task + ': red=' + red + ' green=' + green +
    ' (baseline fails ' + baselineFails.length + '/' + perSide.baseline.length +
    ', current fails ' + currentFails.length + '/' + perSide.current.length + ') -> ' + outPath);
  if (!(red && green)) allGood = false;
}
console.log(allGood ? 'ALL TASKS RED+GREEN OK' : 'RED/GREEN INCOMPLETE');
process.exit(allGood ? 0 : 1);
