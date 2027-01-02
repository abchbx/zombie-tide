// probe-api.cjs — inspect current api.generate/validate shapes for the red probe.
'use strict';
const fs = require('fs');
const vm = require('vm');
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
  window: { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, crypto: { getRandomValues(a) { for (let i = 0; i < a.length; i++) a[i] = (i + 1) * 1111111; return a; } } },
  document: { getElementById() { return canvasStub; }, addEventListener() {}, documentElement: { style: {} }, hidden: false },
  KeyboardEvent: class { constructor(t, i) { this.type = t; if (i) Object.assign(this, i); } },
  requestAnimationFrame() {}, postMessage() {}, performance: { now: () => 0 }, location: { hash: '#test' },
};
sandbox.window.window = sandbox.window;
sandbox.window.parent = sandbox.window;
sandbox.globalThis = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const api = sandbox.window.__phase1Test;
const gen = api.generate(0x51c1a2026, 0);
console.log('map keys:', Object.keys(gen.map).join(', '));
console.log('alleys:', Array.isArray(gen.map.alleys) ? gen.map.alleys.length + ' -> ' + gen.map.alleys.map(a => a.id).join(',') : 'MISSING');
console.log('validation keys:', Object.keys(gen.validation).join(', '));
console.log('validation.ok:', gen.validation.ok, 'categories:', JSON.stringify(gen.validation.categories || null));
console.log('spawnAreaId:', gen.map.spawnAreaId, 'zones:', gen.map.spawnZones && gen.map.spawnZones.length);
console.log('roadHash:', gen.map.roadHash, 'layoutHash:', gen.map.layoutHash);
console.log('api methods:', Object.keys(api).join(', '));
