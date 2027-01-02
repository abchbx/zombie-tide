// probe-repeat.cjs — reproduce restart "previous area repeated" with the exact
// seed pair from 01-restart-test-results.json (run 3 -> run 4) and inspect
// spawnZoneOrder ordering + per-zone validation to find why exclusion lost.
const fs = require('fs');
const vm = require('vm');
const GAME = fs.readFileSync('D:/Personal/game/feicheng-shichao/game.js', 'utf8');
const src = GAME.replace(/^\(\(\) => \{\r?\n\s*'use strict';\r?\n/, '').replace(/\r?\n\}\)\(\);\s*$/, '\n')
  + '\nglobalThis.__probe = { spawnZoneOrder, MapAcceptance, MapValidator, MapData, runController };\n';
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
  window: { addEventListener() {}, removeEventListener() {}, crypto: { getRandomValues(a) { for (let i = 0; i < a.length; i++) a[i] = (i + 1) * 1111111; return a; } } },
  document: { getElementById() { return canvasStub; }, addEventListener() {}, documentElement: { style: {} }, hidden: false },
  requestAnimationFrame() {}, postMessage() {}, performance: { now: () => 0 }, location: { hash: '#test' },
};
sandbox.window.window = sandbox.window;
sandbox.window.parent = sandbox.window;
sandbox.globalThis = sandbox.window;
const ctx = vm.createContext(sandbox);
vm.runInContext(src, ctx);
const probe = sandbox.window.__probe;

const previous = { areaId: 'zone-branch-832-2816', facing: 'NW', layoutHash: 3732801421 };
console.log('--- run 4 reproduction: seed 1334228503 with previous 832-2816 ---');
probe.runController.previousSpawn = previous;
const accepted = probe.runController.newRun(1334228503);
console.log('accepted.ok:', accepted.ok);
if (accepted.ok) {
  console.log('chosen spawnAreaId:', accepted.map.spawnAreaId, 'history.spawnZoneId:', accepted.history.spawnZoneId, 'attempt:', accepted.history.attempts);
  console.log('spawn:', JSON.stringify(accepted.map.spawn), 'facing:', accepted.map.spawnFacing);
}

console.log('--- zone order for attempt-0 map of that seed ---');
for (const attempt of [0, 1]) {
  const map = probe.MapData.generate(1334228503, attempt, {});
  const zones = probe.spawnZoneOrder(map, previous);
  console.log('attempt', attempt, 'order:', zones.map(z => z.id).join(' | '));
  const grids = { normal: probe.MapValidator.clearanceGrid(map, 16), heavy: probe.MapValidator.clearanceGrid(map, 28) };
  const scratch = { visited: null, queue: null, parent: null };
  const results = [];
  for (const zone of zones) {
    const candidate = Object.assign({}, map, { spawn: { x: zone.x, y: zone.y } });
    const validation = probe.MapValidator.validateWithGrids(candidate, candidate.spawn, grids, scratch);
    results.push(zone.id + ':' + (validation.ok ? 'OK' : 'FAIL'));
  }
  console.log('attempt', attempt, 'validation:', results.join(' | '));
}
