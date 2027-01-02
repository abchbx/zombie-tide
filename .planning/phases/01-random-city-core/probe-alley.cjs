// probe-alley.cjs — check alley corridor walls for the red assertion.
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
vm.runInContext(src, sandbox);
const api = sandbox.window.__phase1Test;
const map = api.generate(0x51c1a2026, 0).map;
const distToRect = (px, py, r) => {
  const dx = Math.max(r.x - px, 0, px - (r.x + r.w));
  const dy = Math.max(r.y - py, 0, py - (r.y + r.h));
  return Math.hypot(dx, dy);
};
for (const a of map.alleys) {
  const midx = a.x + a.w / 2, midy = a.y + a.h / 2;
  let nearest = null, nd = Infinity;
  for (const o of map.obstacles) {
    const d = distToRect(midx, midy, o);
    if (d < nd) { nd = d; nearest = o; }
  }
  console.log(a.id, 'center', midx.toFixed(1), midy.toFixed(1), 'nearest obstacle', nearest ? nearest.id + ' d=' + nd.toFixed(2) : 'NONE');
  // sweep along corridor: does a heavy circle (28) fit anywhere along the alley axis?
  let minClear = Infinity;
  for (let t = 0; t <= 1; t += 0.02) {
    const px = a.vertical ? midx : a.x + a.w * t;
    const py = a.vertical ? a.y + a.h * t : midy;
    let d = Infinity;
    for (const o of map.obstacles) d = Math.min(d, distToRect(px, py, o));
    minClear = Math.min(minClear, d);
  }
  console.log(a.id, 'min clearance along corridor =', minClear.toFixed(2), 'heavy needs 28, normal needs 16');
}
console.log('normalMisses type:', typeof map.validation, '— validator miss fields checked separately');
