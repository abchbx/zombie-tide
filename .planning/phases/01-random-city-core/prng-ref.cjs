'use strict';
function mix32(value) {
  let x = value >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return (x ^ (x >>> 15)) >>> 0;
}
function tagHash(text) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
class PRNG {
  constructor(seed) {
    let state = mix32(seed >>> 0) || 0x6d2b79f5;
    this.s = new Uint32Array(4);
    for (let index = 0; index < 4; index += 1) {
      state = mix32(state + index + 1);
      this.s[index] = state;
    }
  }
  nextU32() {
    const s = this.s;
    const sum = (s[0] + s[3]) >>> 0;
    const rotated = ((sum << 7) | (sum >>> 25)) >>> 0;
    const value = (rotated + s[0]) >>> 0;
    const t = (s[1] << 9) >>> 0;
    s[2] ^= s[0];
    s[3] ^= s[1];
    s[1] ^= s[2];
    s[0] ^= s[3];
    s[2] ^= t;
    s[3] = ((s[3] << 11) | (s[3] >>> 21)) >>> 0;
    return value;
  }
  next() { return this.nextU32() / 4294967296; }
  range(min, max) { return min + (max - min) * this.next(); }
  int(min, maxInclusive) {
    const span = maxInclusive - min + 1;
    if (span <= 1) return min;
    const usable = Math.floor(4294967296 / span) * span;
    let value = this.nextU32();
    while (value >= usable) value = this.nextU32();
    return min + (value % span);
  }
  pick(values) { return values[this.int(0, values.length - 1)]; }
  snapshot() { return Array.from(this.s); }
  fork(tag) { return new PRNG(mix32(this.s[0] ^ tagHash(String(tag)))); }
}
const out = {};
const basic = new PRNG(1);
out.basicNextU32 = Array.from({ length: 8 }, () => basic.nextU32());
const floats = new PRNG(7);
out.basicNext = Array.from({ length: 4 }, () => floats.next());
const ints = new PRNG(0x9e3779b9);
out.ints_0_9 = Array.from({ length: 6 }, () => ints.int(0, 9));
const ints2 = new PRNG(0x51c1a2026);
out.ints_0_2 = Array.from({ length: 6 }, () => ints2.int(0, 2));
const picks = new PRNG(123456789);
out.picks = Array.from({ length: 5 }, () => picks.pick(['a', 'b', 'c', 'd']));
const seed1 = new PRNG(1);
out.snapshot = seed1.snapshot();
const forked = new PRNG(1).fork('layout');
out.forkNextU32 = Array.from({ length: 4 }, () => forked.nextU32());
out.forkedSnapshot = forked.snapshot();
out.mix32 = [mix32(0), mix32(1), mix32(0x51c1a2026), mix32(0xffffffff)];
out.tagHash = [tagHash('layout'), tagHash('spawn'), tagHash('fx'), tagHash('authoritative-simulation')];
process.stdout.write(JSON.stringify(out));
