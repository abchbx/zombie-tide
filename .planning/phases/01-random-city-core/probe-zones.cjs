// probe-zones.cjs — table of SPAWN_ZONE vs intro-landmark midGap compliance
const fs = require('fs');
const GAME = fs.readFileSync('D:/Personal/game/feicheng-shichao/game.js', 'utf8');
const src = GAME.replace(/^\(\(\) => \{\r?\n\s*'use strict';\r?\n/, '').replace(/\r?\n\}\)\(\);\s*$/, '\n');
const ctx2d = new Proxy({}, { get(t, p) { if (p === 'canvas') return canvasStub; return typeof t[p] !== 'undefined' ? t[p] : function () {}; }, set(t, p, v) { t[p] = v; return true; } });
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
vm.runInContext(src, vm.createContext(sandbox));
const api = sandbox.window.__phase1Test;
const gen = api.generate(0x51c1a2026, 0);
const map = gen.map;
const halfW = 1280 / 2 * 1.18 - 64;   // 691.2 midGap budget
const halfH = 720 / 2 * 1.18 - 64;    // 360.8
const marks = map.landmarks.filter(l => !l.areaOnly);
console.log('landmarks:', marks.map(l => `${l.id}(${l.focusX},${l.focusY})`).join(' '));
console.log('midGap budgets:', halfW, halfH);
for (const zone of map.spawnZones) {
  const zgen = api.generate(0x51c1a2026, 0, { spawnZone: zone.id });
  const zmap = zgen.map;
  const lm = zmap.landmarks.find(l => l.id === zmap.introLandmarkId) || zmap.landmarks[0];
  const gx = Math.abs(zone.x - lm.focusX) / 2, gy = Math.abs(zone.y - lm.focusY) / 2;
  const ok = gx <= halfW && gy <= halfH;
  console.log(`${zone.id} (${zone.x},${zone.y}) intro=${zmap.introLandmarkId} midGap=(${gx.toFixed(0)},${gy.toFixed(0)}) ${ok ? 'OK' : 'DEAD'} validateOk=${zgen.validation.ok}`);
}
