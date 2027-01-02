// probe-route.cjs — measure default map: spawn vs intro landmark framing, and
// where the FIXED_ROUTE traversal actually loses time (per-segment tick cost).
const path = require('path');
const fs = require('fs');
const PHASE = 'D:/Personal/game/.planning/phases/01-random-city-core';
const GAME = fs.readFileSync('D:/Personal/game/feicheng-shichao/game.js', 'utf8');
const src = GAME.replace(/^\(\(\) => \{\r?\n\s*'use strict';\r?\n/, '').replace(/\r?\n\}\)\(\);\s*$/, '\n');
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
const vm = require('vm');
const ctx = vm.createContext(sandbox);
vm.runInContext(src, ctx);
const api = sandbox.window.__phase1Test;

const gen = api.generate(0x51c1a2026, 0);
const map = gen.map;
console.log('validation ok:', gen.validation.ok);
console.log('spawn', JSON.stringify(map.spawn), 'area', map.spawnAreaId);
const lm = map.landmarks.find(l => l.id === map.introLandmarkId);
console.log('introLandmark', map.introLandmarkId, 'focus', lm.focusX, lm.focusY);
const dx = map.spawn.x - lm.focusX, dy = map.spawn.y - lm.focusY;
console.log('spawn-to-landmark dx,dy:', dx, dy, 'dist', Math.hypot(dx, dy).toFixed(1));
// framing under intro zoom 1/1.18 with camera on landmark focus and on midpoint
const halfW = 1280 * 1.18 / 2, halfH = 720 * 1.18 / 2;
console.log('half view at intro zoom:', halfW, halfH);
console.log('hero in frame if camera on landmark:', Math.abs(dx) < halfW && Math.abs(dy) < halfH);
console.log('hero+landmark both in frame if camera on midpoint:',
  Math.abs(dx) / 2 < halfW - 32 && Math.abs(dy) / 2 < halfH - 32);

// traversal instrumentation: replay the suite walk and print per-waypoint ticks
const sim = new (vm.runInContext('FixedStepSimulation', ctx))({ map, spawn: map.route[0], phase: 'playing' });
let waypoint = 1, seq = 0, segStart = 0, stuck = 0, lastDist = Infinity;
while (waypoint < map.route.length && sim.tick < 3600) {
  const target = map.route[waypoint];
  const ddx = target.x - sim.hero.x, ddy = target.y - sim.hero.y;
  const dist = Math.hypot(ddx, ddy);
  if (dist < 10) { console.log('waypoint', waypoint, 'reached at tick', sim.tick, '(seg ticks', sim.tick - segStart + ')'); waypoint += 1; segStart = sim.tick; lastDist = Infinity; continue; }
  const inv = 1 / dist;
  sim.step([{ tick: sim.tick + 1, seq: ++seq, action: 'move', a: ddx * inv, b: ddy * inv }]);
  if (dist >= lastDist - 0.001) stuck += 1;
  lastDist = dist;
}
console.log('final waypoint', waypoint, 'tick', sim.tick, 'seconds', (sim.tick / 60).toFixed(2), 'stuckTicks', stuck);
console.log('end hero', sim.hero.x.toFixed(1), sim.hero.y.toFixed(1));
// route[0] surroundings: what blocks near the start?
const near = map.obstacles.filter(o => o.x < 800 && o.y > 2100 && o.y < 2500);
console.log('obstacles near route[0]:', JSON.stringify(near.map(o => ({ id: o.id, x: o.x, y: o.y, w: o.w, h: o.h }))));
