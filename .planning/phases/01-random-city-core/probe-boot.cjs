// probe-boot.cjs — after alley-wall regression, inspect why boot acceptance fails.
'use strict';
const fs = require('fs');
const vm = require('vm');
const GAME = fs.readFileSync('D:/Personal/game/feicheng-shichao/game.js', 'utf8');
const src = GAME.replace(/^\(\(\) => \{\r?\n\s*'use strict';\r?\n/, '').replace(/\r?\n\}\)\(\);\s*$/, '\n');
const ctx2d = new Proxy({}, {
  get(target, prop) {
    if (prop === 'canvas') return canvasStub;
    return typeof target[prop] !== 'undefined' ? target[prop] : function () { return undefined; };
  },
  set(target, prop, value) { target[prop] = value; return true; }
});
const canvasStub = { getContext: () => ctx2d, addEventListener() {}, removeEventListener() {}, width: 1280, height: 720, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) };
const sandbox = {
  window: { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, crypto: { getRandomValues(a) { for (let i = 0; i < a.length; i++) a[i] = (i + 1) * 1111111; return a; } } },
  document: { getElementById() { return canvasStub; }, addEventListener() {}, documentElement: { style: {} }, hidden: false },
  KeyboardEvent: class { constructor(t, i) { this.type = t; if (i) Object.assign(this, i); } },
  setTimeout(fn) { fn(); },
  requestAnimationFrame() {}, postMessage() {}, performance: { now: () => 0 }, location: { hash: '#test' },
};
sandbox.window.window = sandbox.window;
sandbox.window.parent = sandbox.window;
sandbox.globalThis = sandbox.window;
vm.createContext(sandbox);
try {
  vm.runInContext(src, sandbox);
  console.log('boot: OK');
} catch (error) {
  console.log('boot threw:', error.message);
}
const api = sandbox.window.__phase1Test;
if (!api) { console.log('api missing'); process.exit(1); }
for (const [seed, attempt] of [[0x51c1a2026, 0], [0x51c1a2026, 1], [0x51c1a2026, 2]]) {
  const gen = api.generate(seed, attempt);
  const v = gen.validation;
  console.log('seed', seed >>> 0, 'attempt', attempt, 'ok=', v.ok,
    'categories=', JSON.stringify(v.categories),
    'spawnAreaId=', gen.map.spawnAreaId,
    'introFit=', v.introFitRatio,
    'spawnFailures=', JSON.stringify(v.spawnFailures).slice(0, 300),
    'routeFailures=', JSON.stringify(v.routeFailures).slice(0, 200),
    'normalMisses=', JSON.stringify(v.normalMisses).slice(0, 200),
    'heavyMisses=', JSON.stringify(v.heavyMisses).slice(0, 200));
}
// sweep first 64 canonical seeds through the full acceptance path
api.startSeedRun(1, 64);
const status = api.getSeedRunStatus();
console.log('64-seed sweep: finished=', status.finished, 'failed=', status.failed,
  'tested=', status.testedSeeds, 'ok=', status.ok,
  'totals=', JSON.stringify(status.totals));
console.log('offending=', JSON.stringify(status.offending).slice(0, 400));
console.log('witnesses=', JSON.stringify(status.witnesses).slice(0, 1200));
