const fs = require('node:fs');
const path = require('node:path');
const base = 'D:/Personal/game/.planning/phases/01-random-city-core';
const p1 = fs.readFileSync(path.join(base, 'part1.js'), 'utf8').split('\n').slice(1).join('\n');
const p2 = fs.readFileSync(path.join(base, 'part2.js'), 'utf8');
const p3 = fs.readFileSync(path.join(base, 'part3.js'), 'utf8');
const stub = "const window = { GAME: {} };\nconst document = { getElementById: () => null, addEventListener: () => {} };\n";
const probe = stub + p1 + '\n' + p2 + '\n' + p3 + '\nmodule.exports = { MapData, MapValidator, MapAcceptance, PRNG, mix32, HERO_RADIUS, HEAVY_RADIUS, SAFE_FALLBACK_SEEDS, FALLBACK_SPAWN_ZONE };\n';
const probeFile = path.join(base, 'probe-built.cjs');
fs.writeFileSync(probeFile, probe, 'utf8');
const { MapData, MapValidator, MapAcceptance, SAFE_FALLBACK_SEEDS, FALLBACK_SPAWN_ZONE } = require(probeFile);

function time(label, fn) {
  const t = performance.now();
  const value = fn();
  console.log(label + ' ms=' + (performance.now() - t).toFixed(1));
  return value;
}

const map = time('MapData.generate', () => MapData.generate(0x51c1a2026, 0, {}));
const grids = time('clearanceGrid x2', () => ({ normal: MapValidator.clearanceGrid(map, 16), heavy: MapValidator.clearanceGrid(map, 28) }));
const validation = time('validateWithGrids', () => MapValidator.validateWithGrids(map, map.spawn, grids, null));
console.log('categories=' + JSON.stringify(validation.categories) + ' ok=' + validation.ok + ' openSectors=' + JSON.stringify(validation.openSectorList) + ' safeSpawnCount=' + validation.safeSpawnCount);
const struct = MapValidator.checkStructure(map);
const byKind = {};
for (const f of struct.failures) { byKind[f.detail.split(' ')[0]] = (byKind[f.detail.split(' ')[0]] || 0) + 1; }
console.log('structure failures=' + struct.failures.length + ' byKind=' + JSON.stringify(byKind));
const sample = {};
for (const f of struct.failures) { const k = f.detail.split(' ').slice(0, 2).join(' '); if (!sample[k]) sample[k] = f.detail; }
console.log('samples=' + JSON.stringify(sample, null, 1).slice(0, 1200));
const probeTime = performance.now();
let routeMs = null;
const routeProbe = MapValidator.routeProbe(map, map.spawn, grids.normal, null);
routeMs = performance.now() - probeTime;
console.log('routeProbe ms=' + routeMs.toFixed(1) + ' ok=' + routeProbe.ok + (routeProbe.ok ? '' : ' reason=' + JSON.stringify(routeProbe.reason).slice(0, 400)));
const accepted = time('generateValidated', () => MapAcceptance.generateValidated(0x51c1a2026, null, {}));
console.log('accepted ok=' + accepted.ok + ' attempts=' + accepted.history.attempts + ' repairs=' + accepted.history.repairs + ' fallback=' + accepted.history.fallbackUsed + ' zone=' + (accepted.map ? accepted.map.spawnAreaId : accepted.error));
if (!accepted.ok && accepted.history) console.log('failureTrace=' + JSON.stringify(accepted.history.failureTrace.slice(0, 3)));

// fallback precheck: all 8 SAFE_FALLBACK seeds must validate under conservative mode
let fallbackOk = 0;
for (const fs of SAFE_FALLBACK_SEEDS) {
  const fm = MapData.generate(fs, 0, { conservative: true, spawnZone: FALLBACK_SPAWN_ZONE.id });
  const fv = MapValidator.validate(fm, { spawn: FALLBACK_SPAWN_ZONE, runSeed: fs });
  if (fv.ok) fallbackOk += 1; else console.log('fallback seed ' + fs + ' failed: ' + JSON.stringify(fv.categories));
}
console.log('fallback validated ' + fallbackOk + '/' + SAFE_FALLBACK_SEEDS.length);

// quick 64-seed sweep
const t64 = performance.now();
let seedOk = 0;
let totalAttempts = 0;
let totalRepairs = 0;
let fallbacks = 0;
const seedFailures = [];
for (let index = 0; index < 64; index += 1) {
  const seed = (function (v) { let x = v | 0; x = Math.imul(x ^ (x >>> 16), 0x21f0aaad); x = Math.imul(x ^ (x >>> 15), 0x735a2d97); return (x ^ (x >>> 15)) >>> 0; })(Math.imul(index + 1, 0x9e3779b1));
  const result = MapAcceptance.generateValidated(seed, null, {});
  totalAttempts += result.history.attempts;
  totalRepairs += result.history.repairs;
  if (result.history.fallbackUsed) fallbacks += 1;
  if (result.ok) seedOk += 1; else seedFailures.push({ seed, attempts: result.history.attempts, categories: result.history.failureTrace[0] && result.history.failureTrace[0].categories });
}
console.log('64-seed sweep ms=' + Math.round(performance.now() - t64) + ' ok=' + seedOk + '/64 attempts=' + totalAttempts + ' repairs=' + totalRepairs + ' fallbacks=' + fallbacks);
if (seedFailures.length) console.log('seedFailures=' + JSON.stringify(seedFailures.slice(0, 5)));
