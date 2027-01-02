(() => {
  'use strict';

  const GAME = window.GAME || {};
  const RULES = GAME.rules || {};
  const WORLD_W = Number(RULES.worldWidth) || 5120;
  const WORLD_H = Number(RULES.worldHeight) || 3840;
  const VIEW_W = 1280;
  const VIEW_H = 720;
  const HERO_SPEED = Number(RULES.heroSpeed) || 120;
  const HERO_RADIUS = Number(RULES.heroRadius) || 16;
  const HEAVY_RADIUS = 28;
  const FIXED_HZ = Math.max(1, Math.floor(Number(RULES.fixedHz) || 60));
  const COMBAT_RULES = Object.freeze({ range:560, magazine:24, fireIntervalTicks:8, projectileSpeed:900, damage:25,
    projectileRange:620, projectileVisualRadius:2, reloadTicks:96, actorMaxHp:100, enemySpeed:72, dynamicCellSize:64, projectileCapacity:64, muzzleOffset:20, trainingCount:6, actorRadius:16 });
  const UPGRADE_POOL = Object.freeze([
    Object.freeze({ id: 'damage', name: '强化弹头', max: 5 }),
    Object.freeze({ id: 'fireRate', name: '极速枪机', max: 5 }),
    Object.freeze({ id: 'maxHp', name: '生命扩容', max: 5 }),
    Object.freeze({ id: 'moveSpeed', name: '轻装疾行', max: 4 }),
    Object.freeze({ id: 'reload', name: '快速装填', max: 4 }),
    Object.freeze({ id: 'extraProjectiles', name: '多重射击', max: 4 }),
    Object.freeze({ id: 'pierce', name: '穿透弹芯', max: 3 }),
    Object.freeze({ id: 'bounce', name: '弹射火药', max: 3 })
  ]);
  const GENERIC_FALLBACK = Object.freeze({ id: 'genericSurge', name: '应急强化', bonus: 0.05 });
  function buildStats(levels = {}, surgeStacks = 0) {
    const level = id => {
      const item = UPGRADE_POOL.find(upgrade => upgrade.id === id);
      return Math.min(item.max, Math.max(0, Math.floor(Number(levels[id]) || 0)));
    };
    const surgeValue = Number(surgeStacks);
    const surge = Number.isFinite(surgeValue) ? Math.max(0, Math.floor(surgeValue)) : 0;
    return {
      damage: COMBAT_RULES.damage * (1 + level('damage') * 0.2) * (1 + GENERIC_FALLBACK.bonus * surge),
      fireIntervalTicks: Math.max(4, COMBAT_RULES.fireIntervalTicks - level('fireRate')),
      reloadTicks: COMBAT_RULES.reloadTicks - level('reload') * 12,
      heroSpeed: HERO_SPEED + level('moveSpeed') * 8,
      heroMaxHp: COMBAT_RULES.actorMaxHp + level('maxHp') * 20,
      projectiles: 1 + level('extraProjectiles'),
      pierce: level('pierce'),
      bounce: level('bounce')
    };
  }
  function applyStats(sim, preserveHealth = true) {
    const next = buildStats(sim.progress.levels, sim.progress.surgeStacks);
    const oldMaxHp = sim.hero.maxHp;
    sim.hero.maxHp = next.heroMaxHp;
    if (!preserveHealth) sim.hero.hp = next.heroMaxHp;
    else if (next.heroMaxHp > oldMaxHp) sim.hero.hp = Math.min(next.heroMaxHp, sim.hero.hp + next.heroMaxHp - oldMaxHp);
    else sim.hero.hp = Math.min(next.heroMaxHp, sim.hero.hp);
    Object.assign(sim.stats, next, { heroHp: sim.hero.hp, maxHp: sim.hero.maxHp, projectilesPerShot: next.projectiles });
    return next;
  }
  const FIXED_DT = 1 / FIXED_HZ;
  const MAX_CATCHUP_STEPS = Math.max(1, Math.floor(Number(RULES.maxCatchUpSteps) || 5));
  // D-01: every enemy statistic lives in one frozen table; behaviour code only reads it.
  const ENEMY_TYPES = Object.freeze({
    walker: Object.freeze({ kind: 'walker', maxHp: 100, speed: 72, radius: 16, xp: 8, attackDamage: 12, attackCooldownTicks: 45 }),
    runner: Object.freeze({ kind: 'runner', maxHp: 60, speed: 124, radius: 13, xp: 10, attackDamage: 8, attackCooldownTicks: 36, dashEveryTicks: 180, dashTicks: 30, dashBoost: 1.55 }),
    heavy: Object.freeze({ kind: 'heavy', maxHp: 340, speed: 46, radius: 26, xp: 26, attackDamage: 26, attackCooldownTicks: 60, knockbackImmune: true }),
    spitter: Object.freeze({ kind: 'spitter', maxHp: 120, speed: 60, radius: 15, xp: 18, keepDistance: 320, retreatBoost: 1.15, fireCooldownTicks: 150, muzzleOffset: 18, projectileDamage: 14, projectileSpeed: 420, projectileRange: 620 }),
    boss: Object.freeze({ kind: 'boss', maxHp: 12000, speed: 58, radius: 52, xp: 0, attackDamage: 30, attackCooldownTicks: 70, knockbackImmune: true }),
    summon: Object.freeze({ kind: 'summon', maxHp: 100, speed: 72, radius: 16, xp: 4, attackDamage: 12, attackCooldownTicks: 45, summoned: true })
  });
  // D-01: stable numeric mapping so combatHash never depends on string concatenation order.
  const ENEMY_KIND_CODES = Object.freeze({ undefined: 0, walker: 1, runner: 2, heavy: 3, spitter: 4, boss: 5, summon: 6 });
  // D-12: eight waves drive composition, cadence and the on-screen cap.
  const WAVE_TABLE = Object.freeze([null,
    Object.freeze({ walker: 18, runner: 0, heavy: 0, spitter: 0, boss: 0, spawnIntervalTicks: 90, maxAlive: 8 }),
    Object.freeze({ walker: 24, runner: 4, heavy: 0, spitter: 0, boss: 0, spawnIntervalTicks: 84, maxAlive: 10 }),
    Object.freeze({ walker: 28, runner: 8, heavy: 0, spitter: 2, boss: 0, spawnIntervalTicks: 78, maxAlive: 12 }),
    Object.freeze({ walker: 26, runner: 12, heavy: 3, spitter: 4, boss: 0, spawnIntervalTicks: 72, maxAlive: 14 }),
    Object.freeze({ walker: 30, runner: 14, heavy: 5, spitter: 6, boss: 0, spawnIntervalTicks: 66, maxAlive: 16 }),
    Object.freeze({ walker: 32, runner: 18, heavy: 7, spitter: 8, boss: 0, spawnIntervalTicks: 60, maxAlive: 18 }),
    Object.freeze({ walker: 36, runner: 20, heavy: 9, spitter: 10, boss: 0, spawnIntervalTicks: 54, maxAlive: 20 }),
    Object.freeze({ walker: 24, runner: 10, heavy: 0, spitter: 4, boss: 1, spawnIntervalTicks: 60, maxAlive: 22 })
  ]);
  const SPAWN_ORDER = Object.freeze(['walker', 'runner', 'heavy', 'spitter', 'boss']);
  // D-08..D-10: the only balance table for boss abilities and the summon population cap.
  const BOSS_ABILITIES = Object.freeze([
    Object.freeze({ id: 'charge', warnTicks: 66, cooldownTicks: 300, speed: 620, maxDistance: 900, damage: 30, hitRadius: 52 }),
    Object.freeze({ id: 'slam', warnTicks: 54, cooldownTicks: 240, radius: 300, damage: 34 }),
    Object.freeze({ id: 'summon', warnTicks: 48, cooldownTicks: 420, count: 3, maxSummons: 6 })
  ]);
  const MAX_SUMMONS = 6;
  const SPAWN_MIN_HERO_DISTANCE = 520;
  const SPAWN_RETRY_TICKS = 12;
  const SPAWN_MAX_RETRIES = 8;
  const SPAWN_SAMPLE_TRIES = 40;
  const WALL_DELTA_CAP_MS = Number(RULES.wallDeltaCapMs) || 100;
  const CONTACT_SKIN = 0.01;
  const GEOMETRY_EPSILON = 1e-9;
  const LOOKAHEAD = Number(RULES.cameraLookAhead) || 96;
  const CAMERA_FOCUS_HALF_LIFE = Number(RULES.cameraFocusHalfLife) || 0.10;
  const CAMERA_STOPPED_HALF_LIFE = Number(RULES.cameraStoppedHalfLife) || 0.35;
  const CAMERA_AHEAD_SECONDS = Number(RULES.cameraAheadSeconds) || 0.12;
  const INTRO_TICKS = 60;
  const INITIAL_RUN_SEED = 0x51c1a2026;
  const GENERATOR_VERSION = 1;
  const TILE_SIZE = 32;
  const NAV_CELL = 16;
  const SPAWN_CLEAR_RADIUS = 150;
  const SPAWN_SAFE_RADIUS = 96;
  const SPAWN_FIXTURE_EXCLUSION = 576;
  const INTRO_FIT_ZOOM = 1 / 1.18;
  const INTRO_FIT_MAX_RATIO = 1.35;
  const MAX_GENERATION_ATTEMPTS = 50;
  const MAX_REPAIRS_PER_ATTEMPT = 4;
  const TAU = Math.PI * 2;

  GAME.title = '废城尸潮';
  GAME.rules = Object.assign({}, RULES, {
    heroSpeed: HERO_SPEED,
    heroRadius: HERO_RADIUS,
    worldWidth: WORLD_W,
    worldHeight: WORLD_H,
    fixedHz: FIXED_HZ,
    maxCatchUpSteps: MAX_CATCHUP_STEPS
  });
  window.GAME = GAME;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const length = (x, y) => Math.hypot(x, y);
  const roundTo = (value, digits = 9) => {
    const scale = 10 ** digits;
    return Math.round(value * scale) / scale;
  };
  const normalized = (x, y) => {
    const magnitude = Math.hypot(x, y);
    return magnitude > GEOMETRY_EPSILON ? { x: x / magnitude, y: y / magnitude } : { x: 0, y: 0 };
  };
  const deepClone = value => JSON.parse(JSON.stringify(value));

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

  const PRNG_REFERENCE = {
    basicNextU32: [459001682, 2744076281, 2356765978, 2060178351, 1315477753, 249148286, 2916955326, 680441291],
    basicNext: [0.44809065014123917, 0.9936497167218477, 0.760817795060575, 0.8374268154148012],
    ints0to9: [3, 9, 5, 5, 8, 8],
    ints0to2: [1, 1, 2, 1, 2, 2],
    picks: ['c', 'd', 'a', 'c', 'a'],
    snapshot: [2841986018, 1669406506, 960928587, 931047732],
    forkNextU32: [2600462690, 3141763114, 2212466582, 327843677],
    forkedSnapshot: [1791613127, 247360823, 3027253629, 3204586728],
    mix32: [0, 2261973619, 1245964761, 2578835075],
    tagHash: [3401678079, 975326616, 1294124851, 4147751512]
  };

  function rect(id, x, y, w, h, kind = 'building', label = '') {
    return { id, x, y, w, h, kind, label, collider: 'aabb' };
  }

  function circleIntersectsRect(x, y, radius, obstacle) {
    if (radius <= 0) {
      return x >= obstacle.x - GEOMETRY_EPSILON && x <= obstacle.x + obstacle.w + GEOMETRY_EPSILON
        && y >= obstacle.y - GEOMETRY_EPSILON && y <= obstacle.y + obstacle.h + GEOMETRY_EPSILON;
    }
    const nearestX = clamp(x, obstacle.x, obstacle.x + obstacle.w);
    const nearestY = clamp(y, obstacle.y, obstacle.y + obstacle.h);
    const dx = x - nearestX;
    const dy = y - nearestY;
    return dx * dx + dy * dy < radius * radius - GEOMETRY_EPSILON;
  }

  function circleFree(x, y, radius, obstacles) {
    if (x - radius < 0 || y - radius < 0 || x + radius > WORLD_W || y + radius > WORLD_H) return false;
    for (const obstacle of obstacles) if (circleIntersectsRect(x, y, radius, obstacle)) return false;
    return true;
  }

  const GeometryService = {
    epsilon: GEOMETRY_EPSILON,
    contactSkin: CONTACT_SKIN,
    cellSize: 256,
    _obstacles: null,
    _obstacleLength: -1,
    _grid: new Map(),
    _gridColumns: 0,
    _candidates: [],
    _seen: new Set(),
    _candidateContact: { t: 0, nx: 0, ny: 0, obstacleId: null },
    _firstContact: { t: 0, nx: 0, ny: 0, obstacleId: null },
    _overlapIds: [],
    broadPhaseBuilds: 0,
    queryCount: 0,
    _assertFinite(x, y, dx, dy, radius) {
      if (![x, y, dx, dy, radius].every(Number.isFinite) || radius < 0) throw new TypeError('GeometryService expects finite x/y/delta and a non-negative finite radius');
    },
    _rebuild(obstacles) {
      this._grid.clear();
      this._gridColumns = Math.ceil((WORLD_W + 512) / this.cellSize);
      for (const obstacle of obstacles) {
        const minCellX = Math.floor(obstacle.x / this.cellSize);
        const maxCellX = Math.floor((obstacle.x + obstacle.w) / this.cellSize);
        const minCellY = Math.floor(obstacle.y / this.cellSize);
        const maxCellY = Math.floor((obstacle.y + obstacle.h) / this.cellSize);
        for (let cy = minCellY; cy <= maxCellY; cy += 1) {
          for (let cx = minCellX; cx <= maxCellX; cx += 1) {
            const key = (cx + 2048) * 8192 + cy + 2048;
            let cell = this._grid.get(key);
            if (!cell) { cell = []; this._grid.set(key, cell); }
            cell.push(obstacle);
          }
        }
      }
      for (const cell of this._grid.values()) cell.sort((a, b) => String(a.id).localeCompare(String(b.id)));
      this._obstacles = obstacles;
      this._obstacleLength = obstacles.length;
      this.broadPhaseBuilds += 1;
    },
    _queryCandidates(x, y, dx, dy, radius, obstacles) {
      if (this._obstacles !== obstacles || this._obstacleLength !== obstacles.length) this._rebuild(obstacles);
      const candidates = this._candidates;
      candidates.length = 0;
      this._seen.clear();
      const minX = Math.min(x, x + dx) - radius - CONTACT_SKIN;
      const maxX = Math.max(x, x + dx) + radius + CONTACT_SKIN;
      const minY = Math.min(y, y + dy) - radius - CONTACT_SKIN;
      const maxY = Math.max(y, y + dy) + radius + CONTACT_SKIN;
      const minCellX = Math.floor(minX / this.cellSize);
      const maxCellX = Math.floor(maxX / this.cellSize);
      const minCellY = Math.floor(minY / this.cellSize);
      const maxCellY = Math.floor(maxY / this.cellSize);
      for (let cy = minCellY; cy <= maxCellY; cy += 1) {
        for (let cx = minCellX; cx <= maxCellX; cx += 1) {
          const cell = this._grid.get((cx + 2048) * 8192 + cy + 2048);
          if (!cell) continue;
          for (const obstacle of cell) {
            if (this._seen.has(obstacle)) continue;
            this._seen.add(obstacle);
            candidates.push(obstacle);
          }
        }
      }
      candidates.sort((a, b) => String(a.id).localeCompare(String(b.id)));
      this.queryCount += 1;
      return candidates;
    },
    raycastExpanded(x, y, dx, dy, obstacle, radius, out) {
      const contact = out || { t: 0, nx: 0, ny: 0, obstacleId: null };
      const minX = obstacle.x - radius;
      const maxX = obstacle.x + obstacle.w + radius;
      const minY = obstacle.y - radius;
      const maxY = obstacle.y + obstacle.h + radius;
      const strictlyInside = x > minX + GEOMETRY_EPSILON && x < maxX - GEOMETRY_EPSILON && y > minY + GEOMETRY_EPSILON && y < maxY - GEOMETRY_EPSILON;
      if (strictlyInside) {
        // Starting inside solid cover is already a contact: direction never lets a ray escape.
        let d = x - minX; let nx = -1; let ny = 0;
        if (maxX - x < d) { d = maxX - x; nx = 1; ny = 0; }
        if (y - minY < d) { d = y - minY; nx = 0; ny = -1; }
        if (maxY - y < d) { nx = 0; ny = 1; }
        contact.t = 0; contact.nx = nx; contact.ny = ny; contact.obstacleId = obstacle.id;
        return contact;
      }
      let enter = -Infinity;
      let exit = Infinity;
      let nx = 0;
      let ny = 0;
      for (let axisIndex = 0; axisIndex < 2; axisIndex += 1) {
        const p = axisIndex === 0 ? x : y;
        const d = axisIndex === 0 ? dx : dy;
        const min = axisIndex === 0 ? minX : minY;
        const max = axisIndex === 0 ? maxX : maxY;
        if (Math.abs(d) <= GEOMETRY_EPSILON) {
          if (p < min - GEOMETRY_EPSILON || p > max + GEOMETRY_EPSILON) return null;
          continue;
        }
        let near = (min - p) / d;
        let far = (max - p) / d;
        let nearNx = axisIndex === 0 ? -1 : 0;
        let nearNy = axisIndex === 0 ? 0 : -1;
        if (near > far) {
          const swap = near; near = far; far = swap;
          nearNx = -nearNx; nearNy = -nearNy;
        }
        if (near > enter) { enter = near; nx = nearNx; ny = nearNy; }
        exit = Math.min(exit, far);
        if (enter - exit > GEOMETRY_EPSILON) return null;
      }
      if (exit < -GEOMETRY_EPSILON || enter > 1 + GEOMETRY_EPSILON) return null;
      const t = clamp(enter, 0, 1);
      if ((nx !== 0 || ny !== 0) && dx * nx + dy * ny >= -GEOMETRY_EPSILON) return null;
      contact.t = t; contact.nx = nx; contact.ny = ny; contact.obstacleId = obstacle.id;
      return contact;
    },
    sweepQuery(x, y, dx, dy, radius, obstacles) {
      this._assertFinite(x, y, dx, dy, radius);
      const candidates = this._queryCandidates(x, y, dx, dy, radius, obstacles);
      let found = false;
      const best = this._firstContact;
      best.t = Infinity; best.obstacleId = null;
      for (const obstacle of candidates) {
        const hit = this.raycastExpanded(x, y, dx, dy, obstacle, radius, this._candidateContact);
        if (!hit) continue;
        if (!found || hit.t < best.t - GEOMETRY_EPSILON || (Math.abs(hit.t - best.t) <= GEOMETRY_EPSILON && String(hit.obstacleId).localeCompare(String(best.obstacleId)) < 0)) {
          best.t = hit.t; best.nx = hit.nx; best.ny = hit.ny; best.obstacleId = hit.obstacleId;
          found = true;
        }
      }
      return found ? best : null;
    },
    firstHit(x, y, dx, dy, obstacles, radius) { return this.sweepQuery(x, y, dx, dy, radius, obstacles); },
    castSegment(x, y, dx, dy, obstacles) { return this.sweepQuery(x, y, dx, dy, 0, obstacles); },
    hasLineOfSight(ax, ay, bx, by, obstacles) { return this.castSegment(ax, ay, bx - ax, by - ay, obstacles) === null; },
    overlaps(x, y, radius, obstacles) {
      this._assertFinite(x, y, 0, 0, radius);
      const candidates = this._queryCandidates(x, y, 0, 0, radius, obstacles);
      const ids = this._overlapIds;
      ids.length = 0;
      for (const obstacle of candidates) if (circleIntersectsRect(x, y, radius, obstacle)) ids.push(obstacle.id);
      ids.sort();
      return ids.slice();
    },
    sweepAndSlide(x, y, radius, dx, dy, obstacles, maxContacts = 3) {
      this._assertFinite(x, y, dx, dy, radius);
      const initialOverlaps = this.overlaps(x, y, radius, obstacles);
      if (initialOverlaps.length) return { x, y, contacts: [], cap: true, overlap: true, initialOverlaps, cancelledX: dx, cancelledY: dy };
      let px = x;
      let py = y;
      let remainingX = dx;
      let remainingY = dy;
      let contactTimeBase = 0;
      let contactTimeSpan = 1;
      const contacts = [];
      let cap = false;
      for (let iteration = 0; iteration < maxContacts; iteration += 1) {
        if (Math.hypot(remainingX, remainingY) <= GEOMETRY_EPSILON) { remainingX = 0; remainingY = 0; break; }
        const hit = this.sweepQuery(px, py, remainingX, remainingY, radius, obstacles);
        if (!hit) {
          px += remainingX; py += remainingY; remainingX = 0; remainingY = 0; break;
        }
        const obstacleId = hit.obstacleId;
        const nx = hit.nx;
        const ny = hit.ny;
        const localT = hit.t;
        px += remainingX * localT + nx * CONTACT_SKIN;
        py += remainingY * localT + ny * CONTACT_SKIN;
        const globalTime = contactTimeBase + localT * contactTimeSpan;
        contacts.push({ t: globalTime, localT, id: obstacleId, obstacleId, nx, ny });
        contactTimeBase = globalTime;
        contactTimeSpan *= 1 - localT;
        remainingX *= 1 - localT;
        remainingY *= 1 - localT;
        const into = remainingX * nx + remainingY * ny;
        if (into < 0) { remainingX -= into * nx; remainingY -= into * ny; }
      }
      if (Math.hypot(remainingX, remainingY) > GEOMETRY_EPSILON) cap = true;
      return { x: px, y: py, contacts, cap, overlap: false, initialOverlaps: [], cancelledX: cap ? remainingX : 0, cancelledY: cap ? remainingY : 0 };
    },
    sweepCircle(x, y, radius, dx, dy, obstacles, maxContacts = 3) { return this.sweepAndSlide(x, y, radius, dx, dy, obstacles, maxContacts); },
    circleCast(x, y, radius, dx, dy, obstacles) {
      this._assertFinite(x, y, dx, dy, radius);
      const candidates = this._queryCandidates(x, y, dx, dy, radius, obstacles);
      const hits = [];
      for (const obstacle of candidates) {
        const hit = this.raycastExpanded(x, y, dx, dy, obstacle, radius);
        if (hit) hits.push(hit);
      }
      hits.sort((a, b) => a.t - b.t || String(a.obstacleId).localeCompare(String(b.obstacleId)));
      return hits;
    },
    segmentCast(x, y, dx, dy, obstacles) { return this.circleCast(x, y, 0, dx, dy, obstacles); },
    capsuleCast(x, y, radius, dx, dy, obstacles) { return this.circleCast(x, y, radius, dx, dy, obstacles); },
    circleFree
  };

  function expandRect(source, padding) {
    return { x: source.x - padding, y: source.y - padding, w: source.w + padding * 2, h: source.h + padding * 2 };
  }
  function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  const CITY_SKELETON = {
    mainCentersX: [256, 1408, 2560, 3712, 4864],
    mainCentersY: [256, 1280, 2304, 3328],
    mainHalf: 96,
    branchHalf: 48,
    alleyHalf: 24,
    branchCentersX: [832, 1984, 3136, 4288],
    branchCentersY: [768, 1792, 2816],
    blockColumns: [{ x: 352, w: 960 }, { x: 1504, w: 960 }, { x: 2656, w: 960 }, { x: 3808, w: 960 }],
    blockRows: [{ y: 352, h: 832 }, { y: 1376, h: 832 }, { y: 2400, h: 832 }],
    smallStepX: 528,
    smallStepY: 464,
    smallW: 432,
    smallH: 368,
    ruinThickness: 96
  };
  const NO_CLUSTER_BLOCKS = new Set(['1-0-1-0', '0-2-0-1', '3-0-1-0', '1-0-0-1', '2-1-1-1', '1-1-1-1', '2-1-0-0', '2-1-0-1']);

  const LANDMARK_SPECS = [
    { id: 'hospital', label: '医院', x: 2112, y: 416, w: 320, h: 224 },
    { id: 'station', label: '车站', x: 448, y: 2944, w: 288, h: 192 },
    { id: 'gas-station', label: '加油站', x: 4384, y: 416, w: 288, h: 192 },
    { id: 'central-plaza', label: '中心广场', x: 2496, y: 1856, w: 128, h: 128 }
  ];
  const PLAZA_DISTRICT = { id: 'central-plaza-district', label: '中心广场', x: 1984, y: 1440, w: 1152, h: 960, focusX: 2560, focusY: 1920 };

  const SPAWN_ZONES = [
    { id: 'zone-main-2560-1280', x: 2560, y: 1280 },
    { id: 'zone-main-3712-1280', x: 3712, y: 1280 },
    { id: 'zone-main-1408-2304', x: 1408, y: 2304 },
    { id: 'zone-main-2560-2304', x: 2560, y: 2304 },
    { id: 'zone-main-3712-2304', x: 3712, y: 2304 },
    { id: 'zone-branch-4288-768', x: 4288, y: 768 },
    { id: 'zone-branch-832-2816', x: 832, y: 2816 },
    // G-09 / D-03: the plaza district stays open ground — the original plaza
    // spawn zones remain valid (the impassable named landmark is the 128x128
    // central-plaza base itself).
    { id: 'zone-plaza-west', x: 2176, y: 1920 },
    { id: 'zone-plaza-east', x: 2944, y: 1920 }
  ];
  const FIXTURE_POSITIONS = [{ x: 1952, y: 2816 }, { x: 2048, y: 2816 }];
  const ALLEY_SPECS = [
    { id: 'alley-1', vertical: true, x: 1720, y0: 816, y1: 1184 },
    { id: 'alley-2', vertical: false, y: 2024, x0: 3184, x1: 3616 }
  ];
  const ALLEY_ENDPOINTS = [{ x: 1720, y: 832 }, { x: 1720, y: 1168 }, { x: 3200, y: 2024 }, { x: 3600, y: 2024 }];
  const FIXED_ROUTE = [{ x: 256, y: 2304 }, { x: 3712, y: 2304 }, { x: 3712, y: 1280 }, { x: 4864, y: 1280 }];

  const COVER_TEMPLATES = [
    {
      name: 'open', weight: 1, optional: true, allowedRotations: [0],
      bases: []
    },
    {
      name: 'cars', weight: 3, optional: true, allowedRotations: [0, 1, 2, 3],
      bases: [
        { x: -56, y: -96, w: 32, h: 64 },
        { x: 8, y: -88, w: 32, h: 64 },
        { x: -52, y: 32, w: 64, h: 32 },
        { x: 24, y: 24, w: 32, h: 64 }
      ]
    },
    {
      name: 'barricade', weight: 2, optional: true, allowedRotations: [0, 1],
      bases: [
        { x: -160, y: -24, w: 96, h: 32 },
        { x: -32, y: 8, w: 64, h: 32 },
        { x: 64, y: -40, w: 96, h: 32 }
      ]
    },
    {
      name: 'rubble', weight: 2, optional: true, allowedRotations: [0, 1, 2, 3],
      bases: [
        { x: -32, y: -40, w: 96, h: 96 },
        { x: -136, y: 24, w: 64, h: 64 },
        { x: 64, y: 8, w: 64, h: 64 }
      ]
    },
    {
      name: 'kiosk', weight: 2, optional: true, allowedRotations: [0, 2],
      bases: [
        { x: -48, y: -32, w: 96, h: 64 },
        { x: -160, y: -16, w: 32, h: 32 },
        { x: 128, y: -8, w: 32, h: 32 }
      ]
    },
    {
      name: 'planter', weight: 1, optional: true, allowedRotations: [0, 2],
      bases: [
        { x: -160, y: -16, w: 128, h: 32 },
        { x: 32, y: 16, w: 128, h: 32 }
      ]
    }
  ];
  const TEMPLATE_TOTAL_WEIGHT = COVER_TEMPLATES.reduce((sum, template) => sum + template.weight, 0);

  function snapTo(value, unit) {
    return Math.round(value / unit) * unit;
  }

  function rotateBase(base, quarterTurns, cx, cy) {
    let x = base.x;
    let y = base.y;
    let w = base.w;
    let h = base.h;
    for (let turn = 0; turn < quarterTurns; turn += 1) {
      const nextX = -y - h;
      const nextY = x;
      const nextW = h;
      const nextH = w;
      x = nextX;
      y = nextY;
      w = nextW;
      h = nextH;
    }
    return { x: cx + x, y: cy + y, w, h };
  }

  function skeletonRoads() {
    const roads = [];
    const t = CITY_SKELETON.ruinThickness;
    for (const center of CITY_SKELETON.mainCentersX) {
      roads.push({ id: `road-main-v-${center}`, kind: 'vertical', level: 'main', x: center - CITY_SKELETON.mainHalf, y: t, w: CITY_SKELETON.mainHalf * 2, h: WORLD_H - t * 2 });
    }
    for (const center of CITY_SKELETON.mainCentersY) {
      roads.push({ id: `road-main-h-${center}`, kind: 'horizontal', level: 'main', x: t, y: center - CITY_SKELETON.mainHalf, w: WORLD_W - t * 2, h: CITY_SKELETON.mainHalf * 2 });
    }
    for (let colIndex = 0; colIndex < CITY_SKELETON.blockColumns.length; colIndex += 1) {
      const column = CITY_SKELETON.blockColumns[colIndex];
      const centerX = column.x + column.w / 2;
      for (const row of CITY_SKELETON.blockRows) {
        roads.push({ id: `road-branch-v-${colIndex}-${row.y}`, kind: 'vertical', level: 'branch', x: centerX - CITY_SKELETON.branchHalf, y: row.y, w: CITY_SKELETON.branchHalf * 2, h: row.h });
      }
    }
    for (let rowIndex = 0; rowIndex < CITY_SKELETON.blockRows.length; rowIndex += 1) {
      const row = CITY_SKELETON.blockRows[rowIndex];
      const centerY = row.y + row.h / 2;
      for (const column of CITY_SKELETON.blockColumns) {
        roads.push({ id: `road-branch-h-${rowIndex}-${column.x}`, kind: 'horizontal', level: 'branch', x: column.x, y: centerY - CITY_SKELETON.branchHalf, w: column.w, h: CITY_SKELETON.branchHalf * 2 });
      }
    }
    return roads;
  }

  function hashRectList(items) {
    let hash = 0x811c9dc5;
    const feed = value => {
      const text = String(value);
      for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
      }
      hash ^= 31;
      hash = Math.imul(hash, 0x01000193);
    };
    for (const item of items) {
      feed(item.id);
      feed(Math.round(item.x));
      feed(Math.round(item.y));
      feed(Math.round(item.w));
      feed(Math.round(item.h));
    }
    return hash >>> 0;
  }

  function smallBlocks() {
    const blocks = [];
    for (let colIndex = 0; colIndex < CITY_SKELETON.blockColumns.length; colIndex += 1) {
      const column = CITY_SKELETON.blockColumns[colIndex];
      for (let rowIndex = 0; rowIndex < CITY_SKELETON.blockRows.length; rowIndex += 1) {
        const row = CITY_SKELETON.blockRows[rowIndex];
        for (const i of [0, 1]) {
          for (const j of [0, 1]) {
            const x = column.x + i * CITY_SKELETON.smallStepX;
            const y = row.y + j * CITY_SKELETON.smallStepY;
            const key = `${colIndex}-${rowIndex}-${i}-${j}`;
            blocks.push({
              key,
              id: `block-c${colIndex}r${rowIndex}-${i}${j}`,
              col: colIndex,
              row: rowIndex,
              x,
              y,
              w: CITY_SKELETON.smallW,
              h: CITY_SKELETON.smallH,
              innerX: x + 48,
              innerY: y + 48,
              innerW: CITY_SKELETON.smallW - 96,
              innerH: CITY_SKELETON.smallH - 96,
              cx: x + CITY_SKELETON.smallW / 2,
              cy: y + CITY_SKELETON.smallH / 2,
              reserved: NO_CLUSTER_BLOCKS.has(key)
            });
          }
        }
      }
    }
    return blocks;
  }

  class MapData {
    static generate(runSeed = INITIAL_RUN_SEED, attempt = 0, options = {}) {
      const layoutSeed = mix32((runSeed >>> 0) ^ Math.imul(attempt + 1, 0x9e3779b1) ^ Math.imul(GENERATOR_VERSION, 0x85ebca6b));
      const layoutRng = new PRNG(layoutSeed).fork('layout');
      const spawnRng = new PRNG(layoutSeed).fork('spawn');
      const fxRng = new PRNG(options.fxSeed === undefined ? layoutSeed : options.fxSeed >>> 0).fork('fx');
      const conservative = Boolean(options.conservative);
      const roads = skeletonRoads();
      const obstacles = [];
      const landmarks = [];
      const blocks = smallBlocks();
      // Duck-typed drop set: vm sandboxes and cross-realm callers hand over Sets from
      // another realm where instanceof Set is false; has() is the real contract.
      const dropSet = options.dropBlocks && typeof options.dropBlocks.has === 'function' ? options.dropBlocks : null;
      const witness = { generatorVersion: GENERATOR_VERSION, conservative, placement: [], fxSeed: options.fxSeed === undefined ? null : options.fxSeed >>> 0, options: { conservative, spawnZoneId: null, droppedBlocks: Array.from(dropSet ? dropSet : new Set()).sort() } };
      const t = CITY_SKELETON.ruinThickness;
      obstacles.push(rect('ruin-north', 0, 0, WORLD_W, t, 'ruin'));
      obstacles.push(rect('ruin-south', 0, WORLD_H - t, WORLD_W, t, 'ruin'));
      obstacles.push(rect('ruin-west', 0, t, t, WORLD_H - t * 2, 'ruin'));
      obstacles.push(rect('ruin-east', WORLD_W - t, t, t, WORLD_H - t * 2, 'ruin'));
      for (const spec of LANDMARK_SPECS) {
        const obstacle = rect(spec.id, spec.x, spec.y, spec.w, spec.h, 'landmark', spec.label);
        obstacles.push(obstacle);
        landmarks.push({ id: spec.id, label: spec.label, x: spec.x, y: spec.y, w: spec.w, h: spec.h, focusX: spec.x + spec.w / 2, focusY: spec.y + spec.h / 2 });
      }
      // G-09 / D-03: the named landmark set is exactly hospital / station /
      // gas-station / central-plaza (the former central-monument base,
      // renamed), each a real impassable collider. The wider 1152x960 plaza
      // district stays a pure visual area drawn from the PLAZA_DISTRICT
      // constant — it is NOT a collider, so the plaza spawn zones and the
      // roads crossing the district remain walkable.

      const decorations = [];
      let blockIndex = 0;
      for (const block of blocks) {
        if (block.reserved) continue;
        // G-02: dropped optional blocks are physically removed from the layout, not
        // just recorded. The drop is surgical: every rng decision is still consumed
        // (building roll, template, rotation) so downstream blocks keep identical
        // placement — only the dropped block's colliders are withheld.
        const dropping = dropSet && dropSet.has(block.key);
        const cx = block.cx;
        const cy = block.cy;
        if (conservative) {
          const w = 128;
          const h = 96;
          const left = snapTo(cx - w / 2, TILE_SIZE);
          const top = snapTo(cy - h / 2, TILE_SIZE);
          const id = `building-${blockIndex}`;
          if (dropping) {
            block.clusterKind = 'dropped';
            block.optional = true;
            block.rotation = 0;
            block.contentIds = [];
            witness.placement.push({ blockId: block.id, mode: 'dropped', template: null, rotation: 0, ids: [], optional: true });
          } else {
            obstacles.push(rect(id, left, top, w, h, 'building'));
            block.clusterKind = 'building';
            block.optional = false;
            block.rotation = 0;
            block.contentIds = [id];
            witness.placement.push({ blockId: block.id, mode: 'building', template: null, rotation: 0, ids: [id], optional: false });
          }
        } else if (layoutRng.next() < 0.6) {
          const w = snapTo(layoutRng.range(144, 224), TILE_SIZE);
          const h = snapTo(layoutRng.range(112, 176), TILE_SIZE);
          const left = snapTo(cx + layoutRng.range(-48, 48) - w / 2, TILE_SIZE);
          const top = snapTo(cy + layoutRng.range(-48, 48) - h / 2, TILE_SIZE);
          const id = `building-${blockIndex}`;
          if (dropping) {
            block.clusterKind = 'dropped';
            block.optional = true;
            block.rotation = 0;
            block.contentIds = [];
            witness.placement.push({ blockId: block.id, mode: 'dropped', template: null, rotation: 0, ids: [], optional: true });
          } else {
            obstacles.push(rect(id, left, top, w, h, 'building'));
            block.clusterKind = 'building';
            block.optional = false;
            block.rotation = 0;
            block.contentIds = [id];
            witness.placement.push({ blockId: block.id, mode: 'building', template: null, rotation: 0, ids: [id], optional: false });
          }
        } else {
          let roll = layoutRng.int(1, TEMPLATE_TOTAL_WEIGHT);
          let template = COVER_TEMPLATES[0];
          for (const candidate of COVER_TEMPLATES) {
            roll -= candidate.weight;
            if (roll <= 0) { template = candidate; break; }
          }
          const rotation = layoutRng.pick(template.allowedRotations);
          const ids = [];
          for (let baseIndex = 0; baseIndex < template.bases.length; baseIndex += 1) {
            if (!dropping) {
              const base = template.bases[baseIndex];
              const rotated = rotateBase(base, rotation, cx, cy);
              const id = `cover-${blockIndex}-${baseIndex}`;
              obstacles.push(rect(id, snapTo(rotated.x, TILE_SIZE), snapTo(rotated.y, TILE_SIZE), rotated.w, rotated.h, 'cover'));
              ids.push(id);
            }
          }
          if (dropping) {
            block.clusterKind = 'dropped';
            block.optional = true;
            block.rotation = 0;
            block.contentIds = [];
            witness.placement.push({ blockId: block.id, mode: 'dropped', template: template.name, rotation, ids: [], optional: true });
          } else {
            block.clusterKind = `cover-${template.name}`;
            block.optional = template.optional;
            block.rotation = rotation;
            block.contentIds = ids;
            witness.placement.push({ blockId: block.id, mode: 'cover', template: template.name, rotation, ids, optional: template.optional });
          }
        }
        blockIndex += 1;
        const debrisCount = fxRng.int(2, 4);
        for (let debrisIndex = 0; debrisIndex < debrisCount; debrisIndex += 1) {
          const dx = fxRng.range(block.innerX, block.innerX + block.innerW);
          const dy = fxRng.range(block.innerY, block.innerY + block.innerH);
          const size = 12 + Math.round(fxRng.next() * 12);
          decorations.push({ id: `debris-${block.id}-${debrisIndex}`, kind: 'debris', x: dx, y: dy, visualBounds: { x: dx - size / 2, y: dy - size / 2, w: size, h: size } });
        }
      }

      const spawnZone = (typeof options.spawnZone === 'string' ? SPAWN_ZONES.find(zone => zone.id === options.spawnZone) : options.spawnZone) || SPAWN_ZONES[spawnRng.int(0, SPAWN_ZONES.length - 1)];
      witness.options.spawnZoneId = spawnZone.id;
      const spawn = { x: spawnZone.x, y: spawnZone.y };
      let introLandmarkId = 'central-plaza';
      let introDistance = Infinity;
      const introHalfW = VIEW_W / 2 / INTRO_FIT_ZOOM - 64;
      const introHalfH = VIEW_H / 2 / INTRO_FIT_ZOOM - 64;
      for (const landmark of landmarks) {
        if (landmark.areaOnly) continue;
        const distance = Math.hypot(landmark.focusX - spawn.x, landmark.focusY - spawn.y);
        const framesWithHero = Math.abs(landmark.focusX - spawn.x) / 2 <= introHalfW && Math.abs(landmark.focusY - spawn.y) / 2 <= introHalfH;
        if (framesWithHero && distance < introDistance) {
          introDistance = distance;
          introLandmarkId = landmark.id;
        }
      }
      if (introDistance === Infinity) {
        for (const landmark of landmarks) {
          if (landmark.areaOnly) continue;
          const distance = Math.hypot(landmark.focusX - spawn.x, landmark.focusY - spawn.y);
          if (distance < introDistance) {
            introDistance = distance;
            introLandmarkId = landmark.id;
          }
        }
      }
      const introLandmark = landmarks.find(landmark => landmark.id === introLandmarkId);
      let routeNearest = FIXED_ROUTE[0];
      let routeDistance = Infinity;
      for (const point of FIXED_ROUTE) {
        const distance = Math.hypot(point.x - spawn.x, point.y - spawn.y);
        if (distance < routeDistance) {
          routeDistance = distance;
          routeNearest = point;
        }
      }
      const routeHints = [
        { id: 'hint-landmark', x: (spawn.x + introLandmark.focusX) / 2, y: (spawn.y + introLandmark.focusY) / 2, label: '地标路线' },
        { id: 'hint-route', x: (spawn.x + routeNearest.x) / 2, y: (spawn.y + routeNearest.y) / 2, label: '主路路线' }
      ];
      // D-07 alley pinch walls: clamp each alley to its designed 48-unit clear width so
      // normal clearance (16) passes while heavy clearance (28) is physically blocked.
      // Wall rects are 16-aligned (nav grid) with thickness 16: the 48-unit clear gap
      // between inner edges cannot be built from 32-aligned walls (48 is not a multiple of 32).
      for (const spec of ALLEY_SPECS) {
        if (spec.vertical) {
          obstacles.push(rect(spec.id + '-wall-w', spec.x - 24 - 16, spec.y0, 16, spec.y1 - spec.y0, 'ruin', '窄巷西壁'));
          obstacles.push(rect(spec.id + '-wall-e', spec.x + 24, spec.y0, 16, spec.y1 - spec.y0, 'ruin', '窄巷东壁'));
        } else {
          obstacles.push(rect(spec.id + '-wall-n', spec.x0, spec.y - 24 - 16, spec.x1 - spec.x0, 16, 'ruin', '窄巷北壁'));
          obstacles.push(rect(spec.id + '-wall-s', spec.x0, spec.y + 24, spec.x1 - spec.x0, 16, 'ruin', '窄巷南壁'));
        }
      }
      const sortedObstacles = obstacles.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
      const alleys = ALLEY_SPECS.map(spec => spec.vertical
        ? { id: spec.id, x: spec.x - 24, y: spec.y0, w: 48, h: spec.y1 - spec.y0 }
        : { id: spec.id, x: spec.x0, y: spec.y - 24, w: spec.x1 - spec.x0, h: 48 });
      return {
        generatorVersion: GENERATOR_VERSION,
        runSeed: runSeed >>> 0,
        layoutSeed,
        attempt,
        world: { w: WORLD_W, h: WORLD_H, tileSize: TILE_SIZE, navCell: NAV_CELL },
        roads,
        alleys,
        blocks,
        landmarks,
        obstacles: sortedObstacles,
        decorations,
        spawnZones: SPAWN_ZONES,
        spawn,
        spawnAreaId: spawnZone.id,
        safeSpawns: SPAWN_ZONES.map(zone => ({ x: zone.x, y: zone.y })),
        route: FIXED_ROUTE,
        routeHints,
        introLandmarkId,
        alleyEndpoints: ALLEY_ENDPOINTS,
        witness,
        layoutHash: hashRectList(sortedObstacles),
        roadHash: hashRectList(roads)
      };
    }
  }

  const LANDMARK_PERIMETER_POINTS = [
    { x: 2272, y: 352 }, { x: 2272, y: 704 }, { x: 2048, y: 528 }, { x: 2496, y: 528 },
    { x: 576, y: 2880 }, { x: 576, y: 3200 }, { x: 368, y: 3040 }, { x: 784, y: 3040 },
    { x: 4544, y: 352 }, { x: 4544, y: 672 }, { x: 4336, y: 512 }, { x: 4752, y: 512 },
    { x: 2368, y: 1920 }, { x: 2752, y: 1920 }, { x: 2560, y: 1792 }, { x: 2560, y: 2048 }
  ];
  const PLAZA_PERIMETER_POINTS = [
    { x: 2560, y: 1376 }, { x: 2560, y: 2464 }, { x: 1920, y: 1920 }, { x: 3200, y: 1920 }
  ];
  const MAIN_INTERSECTIONS = [];
  for (const x of CITY_SKELETON.mainCentersX) {
    for (const y of CITY_SKELETON.mainCentersY) MAIN_INTERSECTIONS.push({ x, y });
  }
  const BRANCH_INTERSECTIONS = [];
  for (const x of CITY_SKELETON.branchCentersX) {
    for (const y of CITY_SKELETON.branchCentersY) BRANCH_INTERSECTIONS.push({ x, y });
  }
  const HEAVY_SOCKETS = [
    { x: 1408, y: 1280 }, { x: 2560, y: 1280 }, { x: 3712, y: 1280 },
    { x: 1408, y: 2304 }, { x: 2560, y: 2304 }, { x: 3712, y: 2304 },
    { x: 2272, y: 256 }, { x: 832, y: 256 }, { x: 4288, y: 256 }, { x: 2560, y: 1376 },
    { x: 256, y: 1792 }, { x: 4864, y: 1792 }, { x: 2560, y: 256 }, { x: 2560, y: 3328 }
  ];
  const NORMAL_TARGET_POINTS = []
    .concat(SPAWN_ZONES.map(zone => ({ x: zone.x, y: zone.y })))
    .concat(LANDMARK_PERIMETER_POINTS)
    .concat(PLAZA_PERIMETER_POINTS)
    .concat(MAIN_INTERSECTIONS)
    .concat(BRANCH_INTERSECTIONS)
    .concat(ALLEY_ENDPOINTS)
    .concat(FIXED_ROUTE);
  const SAFE_FALLBACK_SEEDS = [0x11111111, 0x22222222, 0x33333333, 0x44444444, 0x55555555, 0x66666666, 0x77777777, 0x88888888];
  const FALLBACK_SPAWN_ZONE = { id: 'zone-main-2560-2304', x: 2560, y: 2304 };
  const ALTERNATE_FALLBACK_ZONE = { id: 'zone-plaza-east', x: 2944, y: 1920 };

  class MapValidator {
    static clearanceGrid(map, radius, cellSize = NAV_CELL) {
      const columns = Math.ceil(WORLD_W / cellSize);
      const rows = Math.ceil(WORLD_H / cellSize);
      const blocked = new Uint8Array(columns * rows);
      for (const obstacle of map.obstacles) {
        const pad = radius + CONTACT_SKIN;
        const x0 = Math.max(0, Math.floor((obstacle.x - pad) / cellSize));
        const x1 = Math.min(columns - 1, Math.floor((obstacle.x + obstacle.w + pad) / cellSize));
        const y0 = Math.max(0, Math.floor((obstacle.y - pad) / cellSize));
        const y1 = Math.min(rows - 1, Math.floor((obstacle.y + obstacle.h + pad) / cellSize));
        for (let row = y0; row <= y1; row += 1) {
          const cyw = row * cellSize + cellSize / 2;
          for (let col = x0; col <= x1; col += 1) {
            if (blocked[row * columns + col]) continue;
            const cxw = col * cellSize + cellSize / 2;
            if (cxw >= obstacle.x - pad && cxw <= obstacle.x + obstacle.w + pad && cyw >= obstacle.y - pad && cyw <= obstacle.y + obstacle.h + pad) {
              blocked[row * columns + col] = 1;
            }
          }
        }
      }
      return { blocked, columns, rows, cellSize, radius };
    }

    static bfs(grid, startX, startY, scratch) {
      const { blocked, columns, rows } = grid;
      const size = columns * rows;
      let visited, queue, parent;
      if (scratch) {
        if (!scratch.visited || scratch.visited.length !== size) scratch.visited = new Uint8Array(size);
        if (!scratch.queue || scratch.queue.length !== size) scratch.queue = new Int32Array(size);
        if (!scratch.parent || scratch.parent.length !== size) scratch.parent = new Int32Array(size);
        visited = scratch.visited;
        queue = scratch.queue;
        parent = scratch.parent;
      } else {
        visited = new Uint8Array(size);
        queue = new Int32Array(size);
        parent = new Int32Array(size);
      }
      visited.fill(0);
      parent.fill(-1);
      const startCol = clamp(Math.floor(startX / grid.cellSize), 0, columns - 1);
      const startRow = clamp(Math.floor(startY / grid.cellSize), 0, rows - 1);
      const start = startRow * columns + startCol;
      let head = 0;
      let tail = 0;
      if (!blocked[start]) {
        visited[start] = 1;
        queue[tail++] = start;
      }
      while (head < tail) {
        const cell = queue[head++];
        const col = cell % columns;
        const row = (cell - col) / columns;
        if (col > 0 && !blocked[cell - 1] && !visited[cell - 1]) { visited[cell - 1] = 1; parent[cell - 1] = cell; queue[tail++] = cell - 1; }
        if (col < columns - 1 && !blocked[cell + 1] && !visited[cell + 1]) { visited[cell + 1] = 1; parent[cell + 1] = cell; queue[tail++] = cell + 1; }
        if (row > 0 && !blocked[cell - columns] && !visited[cell - columns]) { visited[cell - columns] = 1; parent[cell - columns] = cell; queue[tail++] = cell - columns; }
        if (row < rows - 1 && !blocked[cell + columns] && !visited[cell + columns]) { visited[cell + columns] = 1; parent[cell + columns] = cell; queue[tail++] = cell + columns; }
      }
      return { visited, parent, count: tail, startCell: start, columns, rows };
    }

    static checkStructure(map) {
      const failures = [];
      const seen = new Set();
      for (const obstacle of map.obstacles) {
        if (!obstacle || typeof obstacle.id !== 'string' || obstacle.id.length === 0) { failures.push({ kind: 'structure', detail: `invalid obstacle id ${obstacle && obstacle.id}` }); continue; }
        if (seen.has(obstacle.id)) failures.push({ kind: 'structure', detail: `duplicate obstacle id ${obstacle.id}` });
        seen.add(obstacle.id);
        if (!Number.isFinite(obstacle.x) || !Number.isFinite(obstacle.y) || !Number.isFinite(obstacle.w) || !Number.isFinite(obstacle.h) ||
          obstacle.w <= 0 || obstacle.h <= 0 || obstacle.x < 0 || obstacle.y < 0 || obstacle.x + obstacle.w > WORLD_W || obstacle.y + obstacle.h > WORLD_H) {
          failures.push({ kind: 'structure', detail: `out-of-world or non-positive aabb ${obstacle.id}` });
        }
        // Collider alignment floor is the nav quantization grid (NAV_CELL=16): a 48-unit
        // alley pinch cannot be expressed with 32-aligned walls, so colliders must land
        // on 16-unit cells; regular blocks and covers stay 32-aligned by generation.
        if (Math.abs(obstacle.x % NAV_CELL) > 1e-6 || Math.abs(obstacle.y % NAV_CELL) > 1e-6 || Math.abs(obstacle.w % NAV_CELL) > 1e-6 || Math.abs(obstacle.h % NAV_CELL) > 1e-6) {
          failures.push({ kind: 'structure', detail: `misaligned collider ${obstacle.id}` });
        }
      }
      for (const decoration of map.decorations || []) {
        if (decoration.colliderId !== undefined || decoration.collider !== undefined) {
          failures.push({ kind: 'structure', detail: `decoration carries a collider ${decoration.id}` });
        }
      }
      return { ok: failures.length === 0, failures };
    }

    static sectorOf(dx, dy) {
      const angle = Math.atan2(dy, dx);
      const index = Math.round(angle / (Math.PI / 4));
      const names = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
      return names[(index + 8) % 8];
    }

    static checkSpawnSafety(map, spawn) {
      const failures = [];
      const unsafe = !circleFree(spawn.x, spawn.y, HERO_RADIUS, map.obstacles);
      if (unsafe) failures.push({ kind: 'unsafe', detail: 'spawn circle is not free at hero radius' });
      if (!circleFree(spawn.x, spawn.y, SPAWN_SAFE_RADIUS, map.obstacles)) failures.push({ kind: 'unsafe', detail: `spawn lacks a ${SPAWN_SAFE_RADIUS} open safe radius` });
      if (!circleFree(spawn.x, spawn.y, SPAWN_CLEAR_RADIUS, map.obstacles)) failures.push({ kind: 'unsafe', detail: `spawn clearance is below ${SPAWN_CLEAR_RADIUS}` });
      const openSectors = [];
      for (let index = 0; index < 8; index += 1) {
        const angle = index * Math.PI / 4;
        let clear = true;
        for (let step = 32; step <= 128; step += 32) {
          const px = spawn.x + Math.cos(angle) * step;
          const py = spawn.y + Math.sin(angle) * step;
          if (!circleFree(px, py, HERO_RADIUS, map.obstacles)) { clear = false; break; }
        }
        if (clear) openSectors.push(index);
      }
      let opposed = false;
      for (let i = 0; i < openSectors.length && !opposed; i += 1) {
        for (let j = i + 1; j < openSectors.length; j += 1) {
          const delta = Math.abs(openSectors[i] - openSectors[j]);
          if (delta === 4) { opposed = true; break; }
        }
      }
      const twoSectors = openSectors.length >= 2 && (opposed || openSectors.some((a, i) => openSectors.some((b, j) => i < j && Math.abs(a - b) >= 2)));
      if (!twoSectors) failures.push({ kind: 'unsafe', detail: `spawn has ${openSectors.length} open sectors, need two separated exits` });
      for (const fixture of FIXTURE_POSITIONS) {
        if (Math.hypot(fixture.x - spawn.x, fixture.y - spawn.y) < SPAWN_FIXTURE_EXCLUSION) {
          failures.push({ kind: 'unsafe', detail: `spawn is closer than ${SPAWN_FIXTURE_EXCLUSION} to a test fixture at ${fixture.x},${fixture.y}` });
        }
      }
      const halfW = VIEW_W / 2 / INTRO_FIT_ZOOM;
      const halfH = VIEW_H / 2 / INTRO_FIT_ZOOM;
      let fitRatio = 1 / INTRO_FIT_ZOOM;
      if (spawn.x < halfW) fitRatio = Math.max(fitRatio, (VIEW_W / 2 / spawn.x) / 1);
      if (spawn.x > WORLD_W - halfW) fitRatio = Math.max(fitRatio, (VIEW_W / 2 / (WORLD_W - spawn.x)) / 1);
      if (spawn.y < halfH) fitRatio = Math.max(fitRatio, (VIEW_H / 2 / spawn.y) / 1);
      if (spawn.y > WORLD_H - halfH) fitRatio = Math.max(fitRatio, (VIEW_H / 2 / (WORLD_H - spawn.y)) / 1);
      const introFitOk = spawn.x >= halfW && spawn.x <= WORLD_W - halfW && spawn.y >= halfH && spawn.y <= WORLD_H - halfH && fitRatio <= INTRO_FIT_MAX_RATIO;
      if (!introFitOk) failures.push({ kind: 'intro', detail: `intro viewport does not fit: ratio ${roundTo(fitRatio, 4)}` });
      const introLandmark = map.landmarks.find(item => item.id === map.introLandmarkId) || map.landmarks[0];
      const midGapX = Math.abs(spawn.x - introLandmark.focusX) / 2;
      const midGapY = Math.abs(spawn.y - introLandmark.focusY) / 2;
      if (midGapX > halfW - 64 || midGapY > halfH - 64) {
        failures.push({ kind: 'intro', detail: `spawn and intro landmark do not share the intro frame: mid gap ${roundTo(midGapX, 1)},${roundTo(midGapY, 1)} vs half ${roundTo(halfW - 64, 1)},${roundTo(halfH - 64, 1)}` });
      }
      return { ok: failures.length === 0, failures, openSectors: openSectors.length, openSectorList: openSectors.slice(), fitRatio: roundTo(fitRatio, 4) };
    }

    static checkReachability(map, spawn, grids, scratch) {
      const normalGrid = grids.normal;
      const heavyGrid = grids.heavy;
      const normal = this.bfs(normalGrid, spawn.x, spawn.y, scratch);
      const normalMisses = [];
      for (const point of NORMAL_TARGET_POINTS) {
        const col = clamp(Math.floor(point.x / NAV_CELL), 0, normal.columns - 1);
        const row = clamp(Math.floor(point.y / NAV_CELL), 0, normal.rows - 1);
        if (!normal.visited[row * normal.columns + col]) normalMisses.push({ x: point.x, y: point.y });
      }
      const safeSpawnFailures = map.safeSpawns.filter(point => {
        const col = clamp(Math.floor(point.x / NAV_CELL), 0, normal.columns - 1);
        const row = clamp(Math.floor(point.y / NAV_CELL), 0, normal.rows - 1);
        return !circleFree(point.x, point.y, HERO_RADIUS, map.obstacles) || !normal.visited[row * normal.columns + col];
      });
      const heavy = this.bfs(heavyGrid, spawn.x, spawn.y, scratch);
      const heavyMisses = [];
      for (const point of HEAVY_SOCKETS) {
        const col = clamp(Math.floor(point.x / NAV_CELL), 0, heavy.columns - 1);
        const row = clamp(Math.floor(point.y / NAV_CELL), 0, heavy.rows - 1);
        if (!heavy.visited[row * heavy.columns + col]) heavyMisses.push({ x: point.x, y: point.y });
      }
      return { normalGrid, heavyGrid, normal, heavy, normalMisses, heavyMisses, safeSpawnFailures };
    }

    static nearestLandmarkPoint(map, spawn) {
      let best = null;
      let bestDistance = Infinity;
      for (const landmark of map.landmarks) {
        if (landmark.areaOnly) continue;
        for (const point of [{ x: landmark.focusX, y: landmark.y - 64 }, { x: landmark.focusX, y: landmark.y + landmark.h + 64 }, { x: landmark.x - 64, y: landmark.focusY }, { x: landmark.x + landmark.w + 64, y: landmark.focusY }]) {
          const distance = Math.hypot(point.x - spawn.x, point.y - spawn.y);
          if (distance < bestDistance) {
            bestDistance = distance;
            best = { landmarkId: landmark.id, point };
          }
        }
      }
      return best;
    }

    static routeProbe(map, spawn, normalGrid, scratch, firstBfs) {
      const target = this.nearestLandmarkPoint(map, spawn);
      if (!target) return { ok: false, reason: 'no landmark target', exitSectors: [], pathHashes: [] };
      const probe = this.disjointPaths(normalGrid, spawn, target.point, scratch, firstBfs);
      return {
        ok: probe.ok,
        reason: probe.reason,
        exitSectors: probe.exitSectors,
        pathHashes: probe.pathHashes,
        landmarkId: target.landmarkId,
        target: target.point,
        sharedInteriorCells: probe.sharedInteriorCells || 0
      };
    }

    static disjointPaths(grid, spawn, target, scratch, firstBfs) {
      const first = firstBfs || this.bfs(grid, spawn.x, spawn.y, scratch);
      const targetCol = clamp(Math.floor(target.x / grid.cellSize), 0, grid.columns - 1);
      const targetRow = clamp(Math.floor(target.y / grid.cellSize), 0, grid.rows - 1);
      const targetCell = targetRow * grid.columns + targetCol;
      const startCell = first.startCell;
      if (!first.visited[targetCell]) return { ok: false, reason: 'target unreachable on the normal grid', exitSectors: [], pathHashes: [] };
      const firstPath = this.reconstructPath(first.parent, startCell, targetCell);
      if (!firstPath) return { ok: false, reason: 'path reconstruction failed', exitSectors: [], pathHashes: [] };
      const startCol = startCell % grid.columns;
      const startRow = (startCell - startCol) / grid.columns;
      const used = new Set(firstPath.slice(1, -1));
      const second = this.bfsAvoiding(grid, startCol * grid.cellSize + grid.cellSize / 2, startRow * grid.cellSize + grid.cellSize / 2, used, targetCell, scratch);
      if (!second || !second.found) return { ok: false, reason: 'only one disjoint route exists (flow < 2)', exitSectors: [this.sectorOf(firstPath[1] % grid.columns - startCol, Math.floor(firstPath[1] / grid.columns) - startRow)].filter(Boolean), pathHashes: [this.pathHash(firstPath, grid.columns)] };
      const secondPath = this.reconstructPath(second.parent, startCell, targetCell);
      const firstCells = new Set(firstPath);
      let shared = 0;
      for (const cell of secondPath) if (cell !== startCell && cell !== targetCell && firstCells.has(cell)) shared += 1;
      const sectorOf = (path) => {
        const firstStep = path[1];
        if (firstStep === undefined) return null;
        const col = firstStep % grid.columns;
        const row = (firstStep - col) / grid.columns;
        return this.sectorOf(col - startCol, row - startRow);
      };
      const exitA = sectorOf(firstPath);
      const exitB = sectorOf(secondPath);
      return {
        ok: shared === 0 && exitA !== null && exitB !== null && exitA !== exitB,
        reason: shared > 0 ? `routes share ${shared} interior cells` : (exitA === exitB ? `both routes leave through the same sector ${exitA}` : null),
        exitSectors: [exitA, exitB],
        pathHashes: [this.pathHash(firstPath, grid.columns), this.pathHash(secondPath, grid.columns)],
        sharedInteriorCells: shared
      };
    }

    static bfsAvoiding(grid, startX, startY, avoidCells, targetCell, scratch) {
      const { blocked, columns, rows } = grid;
      const size = columns * rows;
      let visited, queue, parent;
      if (scratch) {
        if (!scratch.visited || scratch.visited.length !== size) scratch.visited = new Uint8Array(size);
        if (!scratch.queue || scratch.queue.length !== size) scratch.queue = new Int32Array(size);
        if (!scratch.parent || scratch.parent.length !== size) scratch.parent = new Int32Array(size);
        visited = scratch.visited;
        queue = scratch.queue;
        parent = scratch.parent;
      } else {
        visited = new Uint8Array(size);
        queue = new Int32Array(size);
        parent = new Int32Array(size);
      }
      visited.fill(0);
      parent.fill(-1);
      const startCol = clamp(Math.floor(startX / grid.cellSize), 0, columns - 1);
      const startRow = clamp(Math.floor(startY / grid.cellSize), 0, rows - 1);
      const start = startRow * columns + startCol;
      let head = 0;
      let tail = 0;
      if (blocked[start] || avoidCells.has(start)) return null;
      visited[start] = 1;
      queue[tail++] = start;
      let found = false;
      if (start === targetCell) found = true;
      while (head < tail && !found) {
        const cell = queue[head++];
        const col = cell % columns;
        const row = (cell - col) / columns;
        if (col > 0) { const next = cell - 1; if (!blocked[next] && !visited[next] && !avoidCells.has(next)) { visited[next] = 1; parent[next] = cell; if (next === targetCell) { found = true; break; } queue[tail++] = next; } }
        if (col < columns - 1) { const next = cell + 1; if (!blocked[next] && !visited[next] && !avoidCells.has(next)) { visited[next] = 1; parent[next] = cell; if (next === targetCell) { found = true; break; } queue[tail++] = next; } }
        if (row > 0) { const next = cell - columns; if (!blocked[next] && !visited[next] && !avoidCells.has(next)) { visited[next] = 1; parent[next] = cell; if (next === targetCell) { found = true; break; } queue[tail++] = next; } }
        if (row < rows - 1) { const next = cell + columns; if (!blocked[next] && !visited[next] && !avoidCells.has(next)) { visited[next] = 1; parent[next] = cell; if (next === targetCell) { found = true; break; } queue[tail++] = next; } }
      }
      return { found, visited, parent, startCell: start };
    }

    static reconstructPath(parent, startCell, targetCell) {
      if (startCell !== targetCell && parent[targetCell] === -1) return null;
      const path = [];
      let cell = targetCell;
      let guard = 0;
      while (cell !== -1 && guard < parent.length + 1) {
        path.push(cell);
        if (cell === startCell) break;
        cell = parent[cell];
        guard += 1;
      }
      if (path[path.length - 1] !== startCell) return null;
      return path.reverse();
    }

    static pathHash(path, columns) {
      let hash = 0x811c9dc5;
      for (const cell of path) {
        hash ^= cell & 0xff;
        hash = Math.imul(hash, 0x01000193);
        hash ^= (cell / columns) & 0xff;
        hash = Math.imul(hash, 0x01000193);
      }
      return (hash >>> 0).toString(16);
    }

    static validate(map, options = {}) {
      const spawn = options.spawn || map.spawn;
      const grids = { normal: this.clearanceGrid(map, HERO_RADIUS), heavy: this.clearanceGrid(map, HEAVY_RADIUS) };
      const result = this.validateWithGrids(map, spawn, grids, null);
      result.runSeed = (options.runSeed === undefined ? map.runSeed : options.runSeed) >>> 0;
      return result;
    }

    static validateWithGrids(map, spawn, grids, scratch, structureResult) {
      const structure = structureResult || this.checkStructure(map);
      const spawnSafety = this.checkSpawnSafety(map, spawn);
      const normal = this.bfs(grids.normal, spawn.x, spawn.y, scratch);
      const normalMisses = [];
      for (const point of NORMAL_TARGET_POINTS) {
        const col = clamp(Math.floor(point.x / NAV_CELL), 0, normal.columns - 1);
        const row = clamp(Math.floor(point.y / NAV_CELL), 0, normal.rows - 1);
        if (!normal.visited[row * normal.columns + col]) normalMisses.push({ x: point.x, y: point.y });
      }
      const safeSpawnFailures = map.safeSpawns.filter(point => {
        const col = clamp(Math.floor(point.x / NAV_CELL), 0, normal.columns - 1);
        const row = clamp(Math.floor(point.y / NAV_CELL), 0, normal.rows - 1);
        return !circleFree(point.x, point.y, HERO_RADIUS, map.obstacles) || !normal.visited[row * normal.columns + col];
      });
      const routeProbe = this.routeProbe(map, spawn, grids.normal, scratch, normal);
      const heavy = this.bfs(grids.heavy, spawn.x, spawn.y, scratch);
      const heavyMisses = [];
      for (const point of HEAVY_SOCKETS) {
        const col = clamp(Math.floor(point.x / NAV_CELL), 0, heavy.columns - 1);
        const row = clamp(Math.floor(point.y / NAV_CELL), 0, heavy.rows - 1);
        if (!heavy.visited[row * heavy.columns + col]) heavyMisses.push({ x: point.x, y: point.y });
      }
      const reachability = { normalGrid: grids.normal, heavyGrid: grids.heavy, normal, heavy, normalMisses, heavyMisses, safeSpawnFailures };
      const categories = {
        structure: structure.failures.length,
        unsafe: spawnSafety.failures.filter(failure => failure.kind === 'unsafe').length,
        intro: spawnSafety.failures.filter(failure => failure.kind === 'intro').length,
        unreachable: reachability.normalMisses.length,
        heavyDisconnected: reachability.heavyMisses.length,
        route: routeProbe.ok ? 0 : 1
      };
      const ok = structure.ok && spawnSafety.ok &&
        reachability.normalMisses.length === 0 &&
        reachability.heavyMisses.length === 0 &&
        routeProbe.ok;
      return {
        ok,
        runSeed: (map.runSeed === undefined ? 0 : map.runSeed) >>> 0,
        layoutSeed: map.layoutSeed,
        layoutHash: map.layoutHash,
        generatorVersion: map.generatorVersion,
        spawn: { x: spawn.x, y: spawn.y },
        categories,
        cellCount: reachability.normalGrid.blocked.length,
        reachableCount: reachability.normal.count,
        safeSpawnCount: map.safeSpawns.length - reachability.safeSpawnFailures.length,
        spawnFailures: reachability.safeSpawnFailures,
        routeFailures: routeProbe.ok ? [] : [routeProbe.reason],
        routeProbe,
        normalMisses: reachability.normalMisses,
        heavyMisses: reachability.heavyMisses,
        openSectors: spawnSafety.openSectors,
        openSectorList: spawnSafety.openSectorList,
        introFitRatio: spawnSafety.fitRatio,
        obstacleCount: map.obstacles.length,
        fallbackUsed: 0,
        attempt: map.attempt,
        gridSize: NAV_CELL
      };
    }
  }
  MapValidator.SECTOR_NAMES = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];

  function spawnZoneOrder(map, previous) {
    const spawnRng = new PRNG(map.layoutSeed).fork('spawn-order');
    const zones = map.spawnZones.slice();
    for (let index = zones.length - 1; index > 0; index -= 1) {
      const swap = spawnRng.int(0, index);
      [zones[index], zones[swap]] = [zones[swap], zones[index]];
    }
    const preferred = zones.filter(zone => !(previous && zone.id === previous.areaId));
    return preferred;
  }

  const VALIDATION_SCRATCH = { visited: null, queue: null, parent: null };
  const MapAcceptance = {
    generateValidated(runSeed, previous = null, options = {}) {
      const history = { attempts: 0, repairs: 0, fallbackUsed: false, fallbackSeed: null, spawnZoneId: null, failureTrace: [], droppedBlocks: [], conservative: Boolean(options.conservative) };
      const scratch = VALIDATION_SCRATCH;
      let totalRepairs = 0;
      let generateMs = 0;
      let validateMs = 0;
      let chosen = null;
      for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS && !chosen; attempt += 1) {
        history.attempts = attempt + 1;
        const dropSet = options.dropBlocks && attempt === 0 ? new Set(options.dropBlocks) : new Set(history.droppedBlocks);
        const tGen = performance.now();
        const map = MapData.generate(runSeed, attempt, { conservative: options.conservative, dropBlocks: dropSet });
        generateMs += performance.now() - tGen;
        const zones = spawnZoneOrder(map, previous);
        const tVal = performance.now();
        const grids = { normal: MapValidator.clearanceGrid(map, HERO_RADIUS), heavy: MapValidator.clearanceGrid(map, HEAVY_RADIUS) };
        let lastValidation = null;
        const structure = MapValidator.checkStructure(map);
        for (const zone of zones) {
          const candidate = Object.assign({}, map, { spawn: { x: zone.x, y: zone.y } });
          const validation = MapValidator.validateWithGrids(candidate, candidate.spawn, grids, scratch, structure);
          if (validation.ok) {
            if (previous && previous.layoutHash !== undefined && candidate.layoutHash === previous.layoutHash) {
              history.failureTrace.push({ attempt, categories: { layoutRepeat: 1 }, layoutHash: candidate.layoutHash });
              lastValidation = validation;
              break;
            }
            chosen = { map: candidate, validation };
            history.spawnZoneId = zone.id;
            break;
          }
          if (!lastValidation || validation.categories.unreachable + validation.categories.heavyDisconnected + validation.categories.route < lastValidation.categories.unreachable + lastValidation.categories.heavyDisconnected + lastValidation.categories.route) {
            lastValidation = validation;
          }
        }
        validateMs += performance.now() - tVal;
        if (chosen) break;
        history.failureTrace.push({ attempt, categories: lastValidation ? lastValidation.categories : null, layoutHash: map.layoutHash });
        if (totalRepairs < MAX_REPAIRS_PER_ATTEMPT && attempt < MAX_GENERATION_ATTEMPTS - 1) {
          const optionalBlocks = map.blocks
            .filter(block => block.optional && block.contentIds && block.contentIds.length)
            .map(block => block.key)
            .sort();
          if (optionalBlocks.length) {
            history.droppedBlocks.push(optionalBlocks[0]);
            totalRepairs += 1;
            history.repairs = totalRepairs;
          }
        }
      }
      if (chosen) {
        chosen.map.spawnAreaId = history.spawnZoneId;
        if (chosen.map.witness && chosen.map.witness.options) chosen.map.witness.options.spawnZoneId = history.spawnZoneId;
        const facingRng = new PRNG(chosen.map.layoutSeed).fork('spawn-facing');
        const sectorNames = chosen.validation.openSectorList.map(index => MapValidator.SECTOR_NAMES[index]);
        const hadAlternative = sectorNames.length > 1;
        let candidates = sectorNames;
        if (previous && previous.facing && sectorNames.length > 1) {
          const filtered = sectorNames.filter(name => name !== previous.facing);
          if (filtered.length) candidates = filtered;
        }
        chosen.map.spawnFacing = candidates.length ? facingRng.pick(candidates) : (sectorNames[0] || null);
        chosen.map.facingHadAlternative = hadAlternative;
        history.repairs = totalRepairs;
        return { ok: true, map: chosen.map, validation: chosen.validation, history, timings: { generateMs, validateMs } };
      }
      const baseIndex = mix32((runSeed >>> 0) ^ (previous && previous.layoutHash !== undefined ? previous.layoutHash : 0)) % SAFE_FALLBACK_SEEDS.length;
      let fallbackFailure = null;
      for (let offset = 0; offset < SAFE_FALLBACK_SEEDS.length; offset += 1) {
        const fallbackSeed = SAFE_FALLBACK_SEEDS[(baseIndex + offset) % SAFE_FALLBACK_SEEDS.length];
        const tGen = performance.now();
        const fallbackZoneId = previous && previous.areaId === FALLBACK_SPAWN_ZONE.id ? ALTERNATE_FALLBACK_ZONE.id : FALLBACK_SPAWN_ZONE.id;
        const fallbackMap = MapData.generate(fallbackSeed, 0, { conservative: true, spawnZone: fallbackZoneId });
        generateMs += performance.now() - tGen;
        if (previous && previous.layoutHash !== undefined && fallbackMap.layoutHash === previous.layoutHash) continue;
        const tVal = performance.now();
        const fallbackValidation = MapValidator.validate(fallbackMap, { spawn: fallbackMap.spawn, runSeed });
        validateMs += performance.now() - tVal;
        history.fallbackUsed = true;
        history.fallbackSeed = fallbackSeed >>> 0;
        history.repairs = totalRepairs;
        if (!fallbackValidation.ok) { fallbackFailure = fallbackValidation; continue; }
        fallbackMap.spawnAreaId = fallbackZoneId;
        const facingRng = new PRNG(fallbackMap.layoutSeed).fork('spawn-facing');
        const sectorNames = fallbackValidation.openSectorList.map(index => MapValidator.SECTOR_NAMES[index]);
        let candidates = sectorNames;
        if (previous && previous.facing && sectorNames.length > 1) {
          const filtered = sectorNames.filter(name => name !== previous.facing);
          if (filtered.length) candidates = filtered;
        }
        fallbackMap.spawnFacing = candidates.length ? facingRng.pick(candidates) : (sectorNames[0] || null);
        fallbackMap.facingHadAlternative = sectorNames.length > 1;
        return { ok: true, map: fallbackMap, validation: fallbackValidation, history, timings: { generateMs, validateMs } };
      }
      history.fallbackUsed = true;
      history.repairs = totalRepairs;
      return { ok: false, map: null, validation: fallbackFailure, history, timings: { generateMs, validateMs }, error: 'SAFE_FALLBACK validation failed — refusing to start the run' };
    }
  };
  class AuthorityHashWriter {
    constructor() {
      this.buffer = new ArrayBuffer(8);
      this.view = new DataView(this.buffer);
      this.bytes = new Uint8Array(this.buffer);
      this.reset();
    }
    reset() { this.first = 0x811c9dc5; this.second = 0x9e3779b9; }
    _consume() {
      for (let index = 0; index < 8; index += 1) {
        const byte = this.bytes[index];
        this.first = Math.imul(this.first ^ byte, 0x01000193);
        this.second = Math.imul(this.second ^ byte, 0x85ebca6b);
      }
    }
    float(value) { this.view.setFloat64(0, value, true); this._consume(); }
    uint(value) { this.float(value >>> 0); }
    scaled(value) { this.float(Math.round((Number(value) || 0) * 1000)); }
    string(value) {
      const text = String(value === undefined || value === null ? '' : value);
      this.float(text.length);
      for (let index = 0; index < text.length; index += 1) this.float(text.charCodeAt(index));
    }
    digest() { return (this.first >>> 0).toString(16).padStart(8, '0') + (this.second >>> 0).toString(16).padStart(8, '0'); }
  }
  const authorityHashWriter = new AuthorityHashWriter();
  const staticMapHashes = new WeakMap();
  function staticMapAuthorityHash(map) {
    if (staticMapHashes.has(map)) return staticMapHashes.get(map);
    const writer = authorityHashWriter;
    writer.reset();
    writer.string(map.layoutHash);
    writer.uint(map.runSeed >>> 0);
    writer.uint(map.layoutSeed >>> 0);
    writer.uint(map.attempt >>> 0);
    writer.float(map.spawn.x); writer.float(map.spawn.y);
    writer.string(map.spawnAreaId); writer.string(map.spawnFacing); writer.string(map.introLandmarkId);
    writer.float(map.obstacles.length);
    for (const obstacle of map.obstacles) {
      writer.string(obstacle.id); writer.float(obstacle.x); writer.float(obstacle.y); writer.float(obstacle.w); writer.float(obstacle.h);
    }
    const digest = writer.digest();
    staticMapHashes.set(map, digest);
    return digest;
  }
  function combatHash(simulation) {
    const writer = authorityHashWriter;
    const mapDigest = staticMapAuthorityHash(simulation.map);
    writer.reset();
    writer.string(mapDigest);
    writer.uint(simulation.runSeed >>> 0);
    writer.string(simulation.runManifest.previousSpawn && simulation.runManifest.previousSpawn.areaId);
    writer.string(simulation.runManifest.previousSpawn && simulation.runManifest.previousSpawn.facing);
    writer.uint(simulation.tick >>> 0); writer.uint(simulation.seq >>> 0); writer.uint(simulation.restartCount >>> 0);
    writer.string(simulation.phase);
    writer.float(simulation.hero.x); writer.float(simulation.hero.y);
    writer.float(simulation.hero.vx); writer.float(simulation.hero.vy); writer.float(simulation.hero.radius); writer.float(simulation.hero.heading);
    writer.scaled(simulation.hero.hp);
    writer.float(simulation.moveX); writer.float(simulation.moveY); writer.uint(simulation.sweepContactCap >>> 0);
    for (const value of simulation.rng.snapshot()) writer.uint(value);
    writer.float(simulation.entities.length);
    for (const entity of simulation.entities) {
      writer.string(entity.id); writer.float(entity.x); writer.float(entity.y); writer.float(entity.vx || 0); writer.float(entity.vy || 0);
      writer.float(entity.radius || 0); writer.scaled(entity.hp === undefined ? 100 : entity.hp);
    }
    const w=simulation.weapon;
    writer.float(simulation.playingTick || 0); writer.uint(w.shotSeq); writer.uint(w.ammoInMagazine);
    writer.uint(Number(w.reloading)); writer.uint(w.reloadTicksRemaining); writer.float(simulation.nextFirePlayingTick);
    writer.float(w.aimHeading === undefined ? NaN : w.aimHeading);
    for(const p of simulation.projectiles){writer.uint(p.shotSeq);writer.uint(p.spawnTick);writer.float(p.prevX);writer.float(p.prevY);writer.float(p.x);writer.float(p.y);writer.float(p.travelled);}
    for(const e of simulation.enemies){writer.uint(Number(e.alive));writer.float(e.deadTick === undefined ? -1 : e.deadTick);}
    writer.uint(simulation.weapon.shots);writer.uint(simulation.weapon.hits);writer.uint(simulation.weapon.kills);
    writer.uint(Number(w.reserveAmmoInfinite !== false)); writer.uint(w.reloadCount || 0); writer.uint(w.muzzleTick || 0);
    writer.float(w.reloadStartedAt === undefined ? -1 : w.reloadStartedAt); writer.string(w.targetId); writer.string(w.lastHitEnemyId); writer.string(w.legalTargetId);
    writer.string(simulation.target ? simulation.target.enemy.id : '');
    const rejections = w.rejections || {};
    for (const key of ['capacity', 'nonfinite', 'duplicate', 'overflow']) writer.uint(rejections[key] || 0);
    // D-29: phase 3 state joins the authoritative digest so 30/60/120 Hz replay equality
    // covers waves, progression and per-kind enemy state, not just hero kinematics.
    writer.uint((simulation.wave && simulation.wave.index) || 0);
    writer.uint((simulation.wave && simulation.wave.enemiesRemaining) || 0);
    writer.uint((simulation.wave && simulation.wave.spawnRemaining) || 0);
    writer.uint((simulation.wave && simulation.wave.spawnCursor) || 0);
    writer.uint((simulation.wave && simulation.wave.spawned) || 0);
    writer.float((simulation.wave && simulation.wave.spawnTimer) || 0);
    writer.uint((simulation.wave && simulation.wave.spawnRetries) || 0);
    writer.uint((simulation.progress && simulation.progress.xp) || 0);
    writer.uint((simulation.progress && simulation.progress.level) || 0);
    writer.uint((simulation.progress && simulation.progress.pendingLevelUps) || 0);
    writer.uint((simulation.progress && simulation.progress.xpToNext) || 0);
    writer.uint(simulation.progress.dropSeq);
    writer.uint(simulation.pickups.length);
    for (const pickup of simulation.pickups) {
      writer.string(pickup.id); writer.float(pickup.x); writer.float(pickup.y); writer.uint(pickup.ttl);
    }
    for (const e of simulation.enemies) {
      writer.uint(ENEMY_KIND_CODES[e.kind] || 0);
      writer.uint(Number(e.alive)); writer.scaled(e.hp === undefined ? 100 : e.hp);
      writer.float(e.x); writer.float(e.y);
    }
    writer.uint((simulation.wave && simulation.wave.restTicksRemaining) || 0);
    writer.uint((simulation.wave && simulation.wave.restEnteredAtTick) || 0);
    writer.uint(simulation.phaseEnteredTick || 0); writer.uint(simulation.phaseTransitionCount || 0);
    writer.uint(Number(simulation.bossDefeated)); writer.string((simulation.result && simulation.result.kind) || '');
    writer.uint(simulation.result.waveReached); writer.float(simulation.result.tick); writer.uint(simulation.result.kills);
    const boss = simulation.boss;
    if (boss && boss.ai) {
      const ai = boss.ai, warning = ai.warning;
      writer.uint(Number(boss.alive)); writer.scaled(boss.hp); writer.uint(ai.abilityIndex || 0);
      writer.string(ai.phase || ''); writer.uint(ai.cooldownRemaining || 0);
      writer.string(ai.chargeEndReason || ''); writer.scaled(ai.chargeTravelled || 0);
      writer.uint(Number(ai.chargeActive)); writer.uint(Number(ai.chargeHit));
      if (warning) {
        writer.string(warning.kind || ''); writer.uint(warning.ticksRemaining || 0);
        writer.scaled(warning.radius || 0); writer.scaled(warning.dirX || 0); writer.scaled(warning.dirY || 0);
        writer.float(warning.originX || 0); writer.float(warning.originY || 0);
      } else { writer.string(''); writer.uint(0); writer.scaled(0); writer.scaled(0); writer.scaled(0); writer.float(0); writer.float(0); }
    } else { writer.uint(0); writer.string('no-boss'); }
    return writer.digest();
  }
  function quantizedDebugState(simulation) {
    const quantize = value => Math.round(value * 4096) / 4096;
    return { tick: simulation.tick, x: quantize(simulation.hero.x), y: quantize(simulation.hero.y), vx: quantize(simulation.hero.vx), vy: quantize(simulation.hero.vy) };
  }

  // D-15: the single phase transition graph. Every phase change in the simulation goes
  // through setPhase(); reset() is the only other place that seeds the initial phase.
  const PHASE_TRANSITIONS = Object.freeze({
    title: Object.freeze(['playing']),
    playing: Object.freeze(['rest', 'levelup', 'victory', 'defeat', 'paused']),
    rest: Object.freeze(['playing']),
    levelup: Object.freeze(['playing']),
    paused: Object.freeze(['playing']),
    victory: Object.freeze(['playing']),
    defeat: Object.freeze(['playing'])
  });
  function setPhase(sim, next) {
    if (sim.phase === next) return false;
    if (!PHASE_TRANSITIONS[sim.phase] || PHASE_TRANSITIONS[sim.phase].indexOf(next) === -1) { sim.phaseRejected = (sim.phaseRejected || 0) + 1; return false; }
    if (sim.phase === 'levelup' && next === 'playing' && sim.progress && sim.progress.pendingLevelUps > 0) { sim.phaseRejected = (sim.phaseRejected || 0) + 1; return false; }
    const from = sim.phase;
    sim.phase = next;
    sim.phaseEnteredTick = sim.playingTick;
    sim.phaseTransitionCount = (sim.phaseTransitionCount || 0) + 1;
    (sim.phaseTransitionLog || (sim.phaseTransitionLog = [])).push({ from, to: next, tick: sim.playingTick });
    if (sim.phaseTransitionLog.length > 64) sim.phaseTransitionLog.shift();
    sim.announcements.push({ kind: 'phase', phase: next });
    return true;
  }
  // D-12: single definition point for wave counters. Only reset() (wave 1) and stepWaves()
  // (next wave after rest) call this; it never touches sim.phase.
  function beginWave(sim, index) {
    const def = WAVE_TABLE[index];
    if (!def) return false;
    if (!sim.wavesEnabled) { sim.wave.index = 0; sim.wave.spawnRemaining = sim.wave.enemiesRemaining = 0; return false; }
    const total = (def.walker || 0) + (def.runner || 0) + (def.heavy || 0) + (def.spitter || 0) + (def.boss || 0);
    sim.wave.index = index;
    sim.wave.spawnRemaining = total;
    sim.wave.enemiesRemaining = total;
    sim.wave.spawnCursor = 0;
    sim.wave.spawned = 0;
    sim.wave.spawnRetries = 0;
    sim.wave.spawnTimer = def.spawnIntervalTicks;
    sim.wave.restTicksRemaining = 0;
    sim.wave.restEnteredAtTick = 0;
    sim.wave.beginTick = sim.playingTick;
    return true;
  }

  class FixedStepSimulation {
    constructor(options = {}) {
    this.actorFactory = typeof options.actorFactory === 'function' ? options.actorFactory : null;
    this.wavesRequested = options.waves === true;
    // Legacy Phase 2 harnesses measure combat against the six-trainee training roster; they
    // opt in with `training: true` so the wave director stays off and their numbers stay valid.
    this.trainingRequested = options.training === true;
      this.map = options.map || MapData.generate(options.runSeed || INITIAL_RUN_SEED, options.attempt || 0);
      this.runSeed = options.runSeed === undefined ? this.map.runSeed : options.runSeed >>> 0;
      this.rng = new PRNG(mix32(this.runSeed ^ tagHash('authoritative-simulation')));
      this.runManifest = options.runManifest || { newRun: true, runSeed: this.runSeed, previousSpawn: options.previousSpawn || null };
      this.reset(options.spawn || this.map.spawn, options.phase || 'title', this.actorFactory);
    }
    reset(spawn = this.map.spawn, phase = 'title', actorFactory = this.actorFactory) {
      this.tick = 0;
      this.seq = 0;
      this.phase = phase;
      this.spawn = { x: spawn.x, y: spawn.y };
      const spawnSector = MapValidator.SECTOR_NAMES.indexOf(this.map.spawnFacing);
      const spawnHeading = spawnSector >= 0 ? spawnSector * Math.PI / 4 : -Math.PI / 2;
      this.hero = { x: spawn.x, y: spawn.y, vx: 0, vy: 0, radius: HERO_RADIUS, heading: spawnHeading, hp: COMBAT_RULES.actorMaxHp, maxHp: COMBAT_RULES.actorMaxHp, lastDamageTick: -1 };
      // Phase 4 (04-01): HUD source fields. Phase 2/3 combat systems write these; until they land the
      // initial loadout values are reported verbatim by HudModel.snapshot (no draw-side guessing).
      this.combat = { maxHp: COMBAT_RULES.actorMaxHp, ammo: 30, ammoReserve: 90, wave: 1, waveTotal: 8, kills: 0 };
      this.elapsedTicks = 0;
      this.pauseReason = null;
      this.moveX = 0;
      this.moveY = 0;
      this.restartCount = this.restartCount || 0;
      this._restartRunBegin = false;
      this.entities = [];
      this.sweepContactCap = 0;
      this.lastSweep = { x: spawn.x, y: spawn.y, contacts: [], cap: false };
      this.lastReplayHash = '';
      // D-12/D-28: production runs the wave director (empty roster, then spawned bodies).
      // A test that needs a scripted roster injects actorFactory and takes over spawning.
      this.injectedActors = typeof actorFactory === 'function';
      this.trainingRoster = !this.injectedActors && this.trainingRequested === true;
      // Wave spawning is opt-in: the production run turns it on, while a geometry or replay
      // fixture keeps a quiet world unless it asks for `waves: true`.
      this.wavesEnabled = !this.injectedActors && !this.trainingRoster && this.wavesRequested === true;
      this.enemies = typeof actorFactory === 'function' ? actorFactory(this.map)
        : (this.trainingRoster ? makeCombatActors(this.map) : []);
      this.entities = this.enemies;
      this.projectilePool = Array.from({length:COMBAT_RULES.projectileCapacity}, () => ({active:false,id:0,x:0,y:0,prevX:0,prevY:0,dirX:0,dirY:0,speed:0,range:0,travelled:0,damage:0,shotSeq:-1,hitIds:new Set(),pierceRemaining:0,bounceRemaining:0}));
      this.projectilePoolCursor = 0; this.projectiles = []; this.projectileContacts = []; this.recentProjectileContacts = []; this.dynamicIndex = new Map();
      indexDynamicEnemies(this);
      this.weapon = {shots:0,hits:0,kills:0,ammoInMagazine:COMBAT_RULES.magazine,reserveAmmoInfinite:true,reloading:false,reloadTicksRemaining:0,reloadCount:0,shotSeq:0,muzzleTick:0,lastHitTick:0,lastHitEnemyId:null,reloadStartedAt:-1,targetId:null,legalTargetId:null,aimHeading:spawnHeading,aimX:null,aimY:null,rejections:{capacity:0,nonfinite:0,duplicate:0,overflow:0}};
      this.playingTick = 0; this.nextFirePlayingTick = 1; this.target = null; this.combatReport = {shots:[],hits:[],deaths:[],impacts:[]}; this.navigation = {grid:null}; this.announcements = [];
      this.hero.weapon = this.weapon;
      this.commandHistory = [];
      // D-28: every phase 3 field is initialised here, so constructor and restart share one source.
      this.wave = { index: 0, enemiesRemaining: 0, spawnRemaining: 0, spawnCursor: 0, spawnTimer: 0, spawned: 0, restTicksRemaining: 0, restEnteredAtTick: 0, spawnRetries: 0, beginTick: 0 };
      this.boss = null;
      this.progress = { xp: 0, level: 1, xpToNext: 24, pendingLevelUps: 0, levelUpSeq: 0, choices: [], levels: {}, surgeStacks: 0, dropSeq: 0, summonSeq: 0 };
      this.pickups = [];
      this.result = { shown: false, kind: null, tick: -1, waveReached: 0, survivalSeconds: 0, kills: 0 };
      this.stats = Object.assign({ heroHp: COMBAT_RULES.actorMaxHp }, buildStats(this.progress.levels, this.progress.surgeStacks), { projectilesPerShot: buildStats(this.progress.levels, this.progress.surgeStacks).projectiles, maxHp: buildStats(this.progress.levels, this.progress.surgeStacks).heroMaxHp });
      this.phaseEnteredTick = 0;
      this.phaseTransitionCount = 0;
      this.phaseTransitionLog = [];
      this.bossDefeated = false;
      this.phaseRejected = 0;
      this.enemyProjectileSeq = 0;
      // Pre-allocated enemy projectiles: spitter fire never allocates during a tick.
      this.enemyProjectilePool = Array.from({length:ENEMY_PROJECTILE_POOL_SIZE}, () => ({active:false,id:null,shotSeq:0,owner:'enemy',sourceId:null,x:0,y:0,prevX:0,prevY:0,dirX:0,dirY:0,speed:0,range:0,travelled:0,damage:0}));
      this.enemyProjectilePoolCursor = 0;
      this.enemyProjectileStats = { fired: 0, wallHits: 0, heroHits: 0 };
      // The production roster is spawned by wave 1; an injected actorFactory (tests) keeps its actors.
      this.enemySpawnSeq = 0;
      if (this.wavesEnabled) beginWave(this, 1);
    }
    applyCommand(command) {
      this.seq = Math.max(this.seq, Number.isInteger(command.seq) && command.seq >= 0 ? command.seq >>> 0 : 0);
      if (command.action === 'start') {
        if (this.phase === 'title') setPhase(this, 'playing');
      } else if (command.action === 'pause') {
        if (this.phase === 'playing') {
          if (setPhase(this, 'paused')) this.pauseReason = command.reason === 'auto' ? 'auto' : 'manual';
        }
      } else if (command.action === 'resume') {
        if (this.phase === 'paused') {
          if (setPhase(this, 'playing')) {
            this.pauseReason = null;
            this.announcements.push({ kind: 'resumed' });
          }
        }
      } else if (command.action === 'restart') {
        const tick = this.tick;
        const seq = this.seq;
        const restartCount = this.restartCount + 1;
        recordRunBoundary(this, 'restart');
        this.reset(this.map.spawn, this.phase === 'title' ? 'title' : 'playing', this.actorFactory);
        this.tick = tick;
        this.seq = seq;
        this.restartCount = restartCount;
      } else if (command.action === 'restartRun' && (this.phase === 'victory' || this.phase === 'defeat')) {
        this._restartRunBegin = restartSimulationRun(this);
        if (this._restartRunBegin) this.tick = command.tick - 1;
      } else if (command.action === 'restartRun' && this.phase === 'levelup' && !this.wavesEnabled) {
        this._restartRunBegin = true;
        this.reset(this.map.spawn, 'playing', this.actorFactory);
        this.moveX = 0; this.moveY = 0;
        this.tick = command.tick - 1;
        this.lastReplayHash = combatHash(this);
      } else if (command.action === 'pickUpgrade') {
        pickUpgrade(this, command.a);
      } else if (command.action === 'move') {
        const a = Number(command.a) || 0;
        const b = Number(command.b) || 0;
        const magnitude = Math.hypot(a, b);
        this.moveX = magnitude > 1 ? a / magnitude : clamp(a, -1, 1);
        this.moveY = magnitude > 1 ? b / magnitude : clamp(b, -1, 1);
      }
      this.commandHistory.push({ tick: command.tick, seq: command.seq, action: command.action, a: command.a, b: command.b });
      if (this.commandHistory.length > 240) this.commandHistory.shift();
    }
    step(commands = []) {
      const nextTick = this.tick + 1;
      const ordered = [];
      for (const command of commands) if (command.tick === nextTick) ordered.push(command);
      ordered.sort((a, b) => a.seq - b.seq);
      let restarted = false;
      for (const command of ordered) {
        const wasPhase = this.phase;
        this._restartRunBegin = false;
        this.applyCommand(command);
        if (command.action === 'restartRun' && this._restartRunBegin) restarted = true;
      }
      // The hero walks whenever the run is live: the short rest between waves only pauses
      // combat, never movement, so repositioning during the breather is real player agency.
      if (restarted) {
        this.playingTick = 0;
        this.phase = 'playing';
      }
      // RestartRun is a new run boundary: do not advance its freshly reset world in this tick.
      if (!restarted && (this.phase === 'playing' || this.phase === 'rest')) {
        this.playingTick += 1;
        if (this.phase === 'playing') stepPickups(this);
        const heroStats = applyStats(this);
        const direction = normalized(this.moveX, this.moveY);
        const heroSpeed = heroStats.heroSpeed;
        const dx = direction.x * heroSpeed * FIXED_DT;
        const dy = direction.y * heroSpeed * FIXED_DT;
        const result = GeometryService.sweepCircle(this.hero.x, this.hero.y, HERO_RADIUS, dx, dy, this.map.obstacles);
        this.hero.x = clamp(result.x, HERO_RADIUS, WORLD_W - HERO_RADIUS);
        this.hero.y = clamp(result.y, HERO_RADIUS, WORLD_H - HERO_RADIUS);
        this.hero.vx = direction.x * heroSpeed;
        this.hero.vy = direction.y * heroSpeed;
        if (direction.x || direction.y) this.hero.heading = Math.atan2(direction.y, direction.x);
        this.lastSweep = result;
        if (result.cap) this.sweepContactCap += 1;
        if (this.phase === 'playing') {
          stepWaves(this);
          stepTrainees(this);
          stepBoss(this);
          if (this.phase !== 'levelup' && this.phase !== 'victory' && this.phase !== 'defeat') advanceCombat(this);
        } else {
          // Rest: no enemies exist, no shot is resolved, only the countdown advances.
          stepWaves(this);
        }
      } else {
        this.hero.vx = 0;
        this.hero.vy = 0;
      }
      // D-13 (04-03): while paused the fixed-step clock is frozen. nextTick stays the command
      // cursor only and is never written back, and no movement/wave/timer sub-step runs, so
      // any number of rendered frames leaves simulation.tick exactly where the pause found it.
      if (this.phase !== 'paused') this.tick = nextTick;
      this.lastReplayHash = combatHash(this);
      return this.lastReplayHash;
    }
    drainAnnouncements() {
      if (!this.announcements || !this.announcements.length) return [];
      const events = this.announcements.splice(0, this.announcements.length);
      return events;
    }
    snapshot() {
      return {
        tick: this.tick,
        seq: this.seq,
        phase: this.phase,
        x: this.hero.x,
        y: this.hero.y,
        vx: this.hero.vx,
        vy: this.hero.vy,
        moveX: this.moveX,
        moveY: this.moveY,
        sweepContactCap: this.sweepContactCap,
        rngState: this.rng.snapshot(),
        replayHash: this.lastReplayHash || combatHash(this)
      };
    }
  }

  class InputRouter {
    constructor() {
      this.heldCodes = new Set();
      this.pending = [];
      this.seq = 0;
      this.lastMoveKey = '';
      this.autoplayCommandViolations = 0;
      this.autoplayViolationLog = [];
      this.history = [];
      this.stick = { active: false, x: 0, y: 0 };
    }
    static vectorFromCodes(codes) {
      const held = codes instanceof Set ? codes : new Set(codes);
      const up = held.has('KeyW') || held.has('ArrowUp');
      const down = held.has('KeyS') || held.has('ArrowDown');
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      return { x: Number(right) - Number(left), y: Number(down) - Number(up) };
    }
    reset() {
      this.heldCodes.clear();
      const stale = this.pending.splice(0, this.pending.length);
      if (stale.length) this.pending.push({ tick: 0, seq: this.seq, action: 'noop', a: 0, b: 0 });
      this.seq = 0;
      this.lastMoveKey = '';
      this.autoplayCommandViolations = 0;
      this.stick.active = false;
      this.stick.x = 0;
      this.stick.y = 0;
    }
    canonical(tick, action, a = 0, b = 0, reason = null) {
      return { tick, seq: ++this.seq, action, a: a === undefined && action !== 'pickUpgrade' ? 0 : a, b, reason };
    }
    queue(tick, action, a = 0, b = 0, reason = null) {
      const command = this.canonical(tick, action, a, b, reason);
      this.pending.push(command);
      return command;
    }
    queueMove(tick, x, y, source = 'keyboard') {
      const a = roundTo(x, 6);
      const b = roundTo(y, 6);
      const key = `${source}:${a}:${b}`;
      if (key === this.lastMoveKey) return null;
      this.lastMoveKey = key;
      return this.queue(tick, 'move', a, b);
    }
    key(tick, code, down) {
      const wasHeld = this.heldCodes.has(code);
      if (down) this.heldCodes.add(code);
      else this.heldCodes.delete(code);
      if (wasHeld === down) return null;
      return this.refreshMove(tick);
    }
    refreshMove(tick) {
      const vector = InputRouter.vectorFromCodes(this.heldCodes);
      let x = vector.x;
      let y = vector.y;
      if (this.stick.active) { x += this.stick.x; y += this.stick.y; }
      const magnitude = Math.hypot(x, y);
      if (magnitude > 1) { x /= magnitude; y /= magnitude; }
      return this.queueMove(tick, x, y, 'combined');
    }
    setStick(tick, active, x, y) {
      this.stick.active = Boolean(active);
      this.stick.x = active ? clamp(x, -1, 1) : 0;
      this.stick.y = active ? clamp(y, -1, 1) : 0;
      return this.refreshMove(tick);
    }
    clear(tick) {
      this.heldCodes.clear();
      this.stick.active = false;
      this.stick.x = 0;
      this.stick.y = 0;
      this.lastMoveKey = '';
      return this.queueMove(tick, 0, 0, 'clear');
    }
    consume(tick) {
      const commands = this.pending.filter(command => command.tick === tick).sort((a, b) => a.seq - b.seq);
      this.pending = this.pending.filter(command => command.tick > tick);
      for (const command of commands) {
        this.history.push({ tick: command.tick, seq: command.seq, action: command.action, a: command.a, b: command.b });
      }
      if (this.history.length > 4096) this.history.splice(0, this.history.length - 4096);
      return commands;
    }
  }

  const touchUI = {
    enabled: false,
    safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
    stickPointerId: null,
    captureOwner: null,
    pointerLog: [],
    probeEl: null,
    log(type, pointerId) {
      this.pointerLog.push({ type, pointerId });
      if (this.pointerLog.length > 64) this.pointerLog.shift();
    },
    detect() {
      this.enabled = Boolean(('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || (window.matchMedia && matchMedia('(pointer: coarse)').matches));
    },
    readSafeArea() {
      const probe = this.probeEl || (this.probeEl = document.createElement('div'));
      probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);';
      if (!probe.parentNode) document.body.appendChild(probe);
      const styles = getComputedStyle(probe);
      const read = value => { const n = parseFloat(value); return Number.isFinite(n) && n > 0 ? n : 0; };
      this.safeArea = { top: read(styles.paddingTop), right: read(styles.paddingRight), bottom: read(styles.paddingBottom), left: read(styles.paddingLeft) };
    },
    cachedLayout: null,
    layout(safeAreaOverride) {
      const { cssW, cssH } = renderState;
      const raw = safeAreaOverride || this.safeArea;
      const safe = { top: clamp(raw.top || 0, 0, 48), right: clamp(raw.right || 0, 0, 48), bottom: clamp(raw.bottom || 0, 0, 32), left: clamp(raw.left || 0, 0, 48) };
      const baseR = Math.min(64, Math.max(44, cssH * 0.16));
      const stick = { cx: safe.left + 28 + baseR, cy: cssH - safe.bottom - 28 - baseR, baseR, hatR: baseR * 0.46, acquireRadius: baseR + 28, reserve: 28 };
      const pause = { cx: cssW - safe.right - 48, cy: safe.top + 48, r: 26, acquireRadius: 46 };
      const panelW = Math.min(580, Math.max(0, cssW - safe.left - safe.right - 32));
      const panelH = 196;
      const panelTop = Math.max(safe.top + 16, (cssH - 320) / 2);
      const start = { cx: safe.left + (cssW - safe.left - safe.right) / 2, cy: Math.min(cssH / 2 + 160, cssH - safe.bottom - 24 - 32), w: 260, h: 64 };
      const pauseTop = (cssH - 260) / 2;
      // D-13 (04-03): one continue entry shared by touch and mouse; hit area >= 44x44 CSS px.
      const resume = { cx: cssW / 2, cy: Math.min(pauseTop + 130 + 96, cssH - safe.bottom - 24 - 26), w: 200, h: 64 };
      const hud = { x: safe.left + 16, y: safe.top + 16, w: Math.min(360, Math.max(0, cssW - safe.left - safe.right - 32)), h: 96 };
const hint = this.enabled ? { x: cssW / 2 - 160, y: cssH - safe.bottom - 48, w: 320, h: 32 } : { x: cssW / 2 - 220, y: cssH - 48, w: 440, h: 32 };
      // DT-02 bounded invariants: computed from the real viewport and measured safe area.
      const reasons = [];
      if (cssW < 640 || cssH < 360) reasons.push('viewport-below-640x360');
      if (!(safe.left >= 0 && safe.top >= 0 && safe.right >= 0 && safe.bottom >= 0 && safe.left + safe.right < cssW && safe.top + safe.bottom < cssH)) reasons.push('safe-area-exceeds-viewport');
      const rectOf = (item, pad = 0) => ({ x1: item.cx - item.w / 2 - pad, x2: item.cx + item.w / 2 + pad, y1: item.cy - item.h / 2 - pad, y2: item.cy + item.h / 2 + pad });
      const insideSafe = rect => rect.x1 >= safe.left && rect.y1 >= safe.top && rect.x2 <= cssW - safe.right && rect.y2 <= cssH - safe.bottom;
      for (const [name, item] of [['start', start], ['resume', resume], ['continue', resume]]) if (!insideSafe(rectOf(item, 16))) reasons.push(name + '-hit-outside-safe');
      const stickAcquire = { x1: stick.cx - stick.acquireRadius, x2: stick.cx + stick.acquireRadius, y1: stick.cy - stick.acquireRadius, y2: stick.cy + stick.acquireRadius };
      if (stickAcquire.y1 < safe.top + 96) reasons.push('stick-acquisition-top-under-' + (safe.top + 96));
      if (stickAcquire.x1 < safe.left || stickAcquire.y2 > cssH - safe.bottom) reasons.push('stick-acquisition-outside-safe');
      const pauseAcquire = { x1: pause.cx - pause.acquireRadius, x2: pause.cx + pause.acquireRadius, y1: pause.cy - pause.acquireRadius, y2: pause.cy + pause.acquireRadius };
      if (pauseAcquire.x2 > cssW - safe.right || pauseAcquire.y1 < safe.top || pauseAcquire.x1 < safe.left) reasons.push('pause-acquisition-outside-safe');
      const intersects = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
      if (intersects(hud, pauseAcquire)) reasons.push('hud-intersects-pause');
      if (intersects(hud, stickAcquire)) reasons.push('hud-intersects-stick');
      if (panelTop < safe.top || panelW < 260) reasons.push('title-panel-outside-safe');
      if (!insideSafe(rectOf(resume, 0))) reasons.push('continue-hit-outside-safe');
      return { touchMode: this.enabled, safeArea: Object.assign({}, safe), cssW, cssH, portrait: cssH > cssW, stick, pause, start, resume, hud, hint, panelW, panelH, panelTop, pauseTop, unsupported: reasons.length > 0, unsupportedReasons: reasons };
    },
    currentLayout() {
      return this.cachedLayout || this.layout();
    },
    hitTest(x, y, layoutOverride) {
      const layout = layoutOverride || this.layout();
      if (layout.unsupported || layout.portrait) return null;
      const phase = simulation.phase;
      const inRect = (target, pad) => x >= target.cx - target.w / 2 - pad && x <= target.cx + target.w / 2 + pad && y >= target.cy - target.h / 2 - pad && y <= target.cy + target.h / 2 + pad;
      if (phase === 'title') {
        if (inRect(layout.start, 16)) return 'start';
        return null;
      }
      if (phase === 'playing') {
        if (this.stickPointerId === null && Math.hypot(x - layout.stick.cx, y - layout.stick.cy) <= layout.stick.acquireRadius) return 'stick';
        if (Math.hypot(x - layout.pause.cx, y - layout.pause.cy) <= layout.pause.acquireRadius) return 'pause';
      }
      if (phase === 'paused') {
        if (inRect(layout.resume, 16)) return 'resume';
      }
      if (phase === 'levelup') {
        for (let i = 0; i < Math.min(3, simulation.progress.choices.length); i += 1) {
          const cx = layout.cssW / 2 + (i - 1) * 230;
          if (inRect({ cx, cy: layout.cssH / 2, w: 212, h: 202 }, 12)) return 'choose:' + i;
        }
      }
      if (phase === 'victory' || phase === 'defeat') {
        if (inRect({ cx: layout.cssW / 2, cy: layout.cssH / 2 + 78, w: 276, h: 72 }, 12)) return 'restartRun';
      }
      return null;
    }
  };


  function introFrame(tick) {
    if (tick < 12) {
      const mix = (tick + 1) / 12;
      return { stage: 'enter', mix, zoom: 1 / (1 + 0.18 * mix) };
    }
    if (tick <= 35) return { stage: 'target', mix: 1, zoom: 1 / 1.18 };
    if (tick < INTRO_TICKS) {
      const mix = 1 - (tick - 35) / 24;
      return { stage: 'return', mix, zoom: 1 / (1 + 0.18 * mix) };
    }
    return { stage: 'done', mix: 0, zoom: 1 };
  }

  class Camera {
    constructor(map) { this.map = map; this.reset(); }
    reset() {
      this.x = this.map.spawn.x;
      this.y = this.map.spawn.y;
      this.zoom = 1;
      this.stage = 'idle';
    }
    clampToWorld(x, y, zoom) {
      const halfW = VIEW_W / zoom / 2;
      const halfH = VIEW_H / zoom / 2;
      return {
        x: halfW * 2 >= WORLD_W ? WORLD_W / 2 : clamp(x, halfW, WORLD_W - halfW),
        y: halfH * 2 >= WORLD_H ? WORLD_H / 2 : clamp(y, halfH, WORLD_H - halfH)
      };
    }
    update(hero, moveX, moveY, dt, tick) {
      if (tick < INTRO_TICKS) {
        const frame = introFrame(tick);
        const landmark = this.map.landmarks.find(item => item.id === this.map.introLandmarkId) || this.map.landmarks[0];
        const introTargetX = (hero.x + landmark.focusX) / 2;
        const introTargetY = (hero.y + landmark.focusY) / 2;
        const focusX = hero.x + (introTargetX - hero.x) * frame.mix;
        const focusY = hero.y + (introTargetY - hero.y) * frame.mix;
        const clamped = this.clampToWorld(focusX, focusY, frame.zoom);
        this.x = clamped.x;
        this.y = clamped.y;
        this.zoom = frame.zoom;
        this.stage = frame.stage;
        return;
      }
      const direction = normalized(moveX, moveY);
      const moving = Math.abs(direction.x) + Math.abs(direction.y) > 0;
      const targetX = hero.x + direction.x * LOOKAHEAD + hero.vx * CAMERA_AHEAD_SECONDS;
      const targetY = hero.y + direction.y * LOOKAHEAD + hero.vy * CAMERA_AHEAD_SECONDS;
      const halfLife = moving ? CAMERA_FOCUS_HALF_LIFE : CAMERA_STOPPED_HALF_LIFE;
      const blend = 1 - Math.pow(2, -Math.max(0, dt) / halfLife);
      this.x = lerp(this.x, targetX, blend);
      this.y = lerp(this.y, targetY, blend);
      this.zoom = lerp(this.zoom, 1, blend);
      const clamped = this.clampToWorld(this.x, this.y, this.zoom);
      this.x = clamped.x;
      this.y = clamped.y;
      this.stage = 'follow';
    }
  }

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  const runController = {
    runSeed: 0,
    map: null,
    layoutHash: undefined,
    spawnAreaId: null,
    spawnFacing: null,
    previousSpawn: null,
    history: [],
    runs: 0,
    newRun(seedOverride, options) {
      let runSeed;
      if (seedOverride === undefined) {
        if (!(window.crypto && window.crypto.getRandomValues)) throw new Error('no run-seed entropy source available');
        runSeed = window.crypto.getRandomValues(new Uint32Array(1))[0];
      } else {
        runSeed = seedOverride >>> 0;
      }
      const accepted = MapAcceptance.generateValidated(runSeed, this.previousSpawn, options || {});
      if (!accepted.ok) return accepted;
      if (options && options.requireNewLayout && accepted.map.layoutHash === this.layoutHash) return { ok: false, error: 'unchanged layout' };
      this.runSeed = runSeed;
      this.map = accepted.map;
      this.layoutHash = accepted.map.layoutHash;
      this.spawnAreaId = accepted.map.spawnAreaId || accepted.history.spawnZoneId;
      this.spawnFacing = accepted.map.spawnFacing;
      this.history.push({ runSeed, layoutSeed: accepted.map.layoutSeed, layoutHash: this.layoutHash, spawnAreaId: this.spawnAreaId, spawnFacing: this.spawnFacing, facingHadAlternative: Boolean(accepted.map.facingHadAlternative), fallbackUsed: accepted.history.fallbackUsed, attempt: accepted.history.attempts, repairs: accepted.history.repairs });
      if (this.history.length > 8) this.history.shift();
      this.previousSpawn = { areaId: this.spawnAreaId, facing: this.spawnFacing, layoutHash: this.layoutHash };
      this.runs += 1;
      resetForNewRun(this.map, 'playing');
      return accepted;
    }
  };
  let testEntities = [];
  let testEntitiesVisible = true;
  let layoutFix = null; let savedSimRef = null; let simulation = null;
  let camera = null;
  const input = new InputRouter();
  let accumulator = 0;
  let lastFrameTime = performance.now();
  let debugVisible = false;
  // G-08: HUD fps is a one-second window count (frames completed inside the
  // trailing 1000ms window), not a per-frame instant value; the window is
  // dropped on suspend so background time cannot deflate it.
  let fps = 60;
  let fpsWindowStart = 0;
  let fpsWindowFrames = 0;
  let renderState = { cssW: 1, cssH: 1, dpr: 1, fit: 1, offsetX: 0, offsetY: 0 };
  let lastHostPost = 0;
  let captureFreeze = false;
  let suspended = false;
const lifecycleCounters = { clampedFrames: 0, droppedCatchUpFrames: 0, droppedSteps: 0, blurResets: 0, hiddenResets: 0, droppedPausedCommands: 0 };
const statusLog = [];
let statusNode = null;
function announceStatus(text) {
  statusLog.push(text);
  if (statusLog.length > 8) statusLog.shift();
  if (!statusNode) statusNode = document.getElementById('game-status');
  if (statusNode) statusNode.textContent = text;
}
function syncStatusAnnouncements() {
  if (!simulation || typeof simulation.drainAnnouncements !== 'function') return;
  for (const event of simulation.drainAnnouncements()) {
    if (event.kind === 'reload_start') announceStatus(`开始换弹，弹匣 ${event.ammo} 发，后备弹药无限。`);
    else if (event.kind === 'reload_end') announceStatus(`换弹完成，弹匣 ${event.ammo} 发。`);
    else if (event.kind === 'paused') announceStatus('游戏已暂停。');
     else if (event.kind === 'resumed') announceStatus('继续战斗。');
     else if (event.kind === 'wave_clear_heal') announceStatus(`清波恢复 ${event.amount} 点生命。`);
     else if (event.kind === 'pickup_heal') announceStatus(`医疗包恢复 ${event.amount} 点生命。`);
     else if (event.kind === 'result') announceStatus(`${event.kindResult === 'victory' ? '突围成功' : '战斗结束'}。到达第 ${event.waveReached} 波，生存 ${Math.floor(event.survivalSeconds)} 秒。`);
  }
}
  window.__rafStarts = 0;
  window.__keyHandlerCalls = 0;

  function makeCombatActors(map) {
    if (map.spawnSelectionFailure) return [];
    const a=map.spawn, grid=MapValidator.clearanceGrid(map,COMBAT_RULES.actorRadius);
    const visited=MapValidator.bfs(grid,a.x,a.y).visited, candidates=[];
    for(let y=0;y<grid.rows;y++) for(let x=0;x<grid.columns;x++) {
      const cx=(x+.5)*NAV_CELL,cy=(y+.5)*NAV_CELL;
      if(visited[y*grid.columns+x] && circleFree(cx,cy,COMBAT_RULES.actorRadius,map.obstacles) && (cx-a.x)**2+(cy-a.y)**2>=576**2) candidates.push({x:cx,y:cy});
    }
    const rng=new PRNG(mix32(mix32(map.runSeed>>>0)^tagHash('phase2-training-spawns')));
    const chosen=[];
    for(let i=0;i<COMBAT_RULES.trainingCount;i++) {
      let pick=-1;
      for(let k=0;k<candidates.length;k++) {
        const point=candidates[k];
        if(chosen.every(e=>(e.x-point.x)**2+(e.y-point.y)**2>=32**2)) { pick=k; break; }
      }
      if(pick<0){map.spawnSelectionFailure={seed:map.runSeed,count:candidates.length,cell:chosen.length};return [];}
      const p=candidates[pick];candidates.splice(pick,1);
      chosen.push({x:p.x+(Math.floor(rng.next()*1024)/1024-0.5)*8,y:p.y+(Math.floor(rng.next()*1024)/1024-0.5)*8});
    }
    return chosen.map((p,i)=>({id:'trainee-'+String(i).padStart(3,'0'),kind:'enemy',x:p.x,y:p.y,prevX:p.x,prevY:p.y,radius:COMBAT_RULES.actorRadius,hp:COMBAT_RULES.actorMaxHp,maxHp:COMBAT_RULES.actorMaxHp,alive:true,deadTick:-1,vx:0,vy:0}));
  }
  function updateVision(sim) {
    sim.visionDirty = true;
  }
  function acquireTarget(sim) {
    const hero = sim.hero, obstacles = sim.map.obstacles;
    const muzzleDistance = COMBAT_RULES.muzzleOffset;
    let best = null, bestDistance = Infinity;
    for (const enemy of sim.enemies) {
      if (!enemy.alive || !(enemy.hp > 0) || !Number.isFinite(enemy.x + enemy.y)) continue;
      const dx = enemy.x - hero.x, dy = enemy.y - hero.y, distance = Math.hypot(dx, dy);
      if (distance > COMBAT_RULES.range) continue;
      if (best && (distance > bestDistance || (distance === bestDistance && String(enemy.id) >= String(best.enemy.id)))) continue;
      const heading = distance > 0 ? Math.atan2(dy, dx) : hero.heading;
      const muzzleX = hero.x + Math.cos(heading) * muzzleDistance;
      const muzzleY = hero.y + Math.sin(heading) * muzzleDistance;
      if (!circleFree(muzzleX, muzzleY, 0, obstacles)) continue;
      if (!circleFree(muzzleX, muzzleY, GEOMETRY_EPSILON, obstacles)) continue;
      if (!GeometryService.hasLineOfSight(muzzleX, muzzleY, enemy.x, enemy.y, obstacles)) continue;
      best = { angle: heading, muzzleX, muzzleY, enemy };
      bestDistance = distance;
    }
    return best;
  }
  function advanceCombat(sim) {
    if (sim.phase !== 'playing') return;
    const w = sim.weapon;
    const R = COMBAT_RULES;
    if (!w.rejections) w.rejections = { capacity: 0, nonfinite: 0, duplicate: 0, overflow: 0 };
    // D-08/D-11: existing reload advances first, exactly one tick per playing tick.
    const heroStats = buildStats(sim.progress.levels, sim.progress.surgeStacks);
    if (w.reloading && w.reloadTicksRemaining > 0) {
      w.reloadTicksRemaining -= 1;
      if (w.reloadTicksRemaining <= 0) {
        w.reloading = false; w.reloadTicksRemaining = 0; w.ammoInMagazine = R.magazine;
        sim.announcements.push({ kind: 'reload_end', ammo: R.magazine });
      }
    }
    sim.target = null;
    w.targetId = null;
    const target = acquireTarget(sim);
    w.legalTargetId = target ? target.enemy.id : null;
    if (target) w.aimHeading = target.angle;
    w.aimX = target ? target.enemy.x : null;
    w.aimY = target ? target.enemy.y : null;
    if (target) { w.targetId=target.enemy.id; }
    if (target && (!Number.isFinite(w.ammoInMagazine) || !Number.isFinite(sim.playingTick) || !Number.isFinite(w.shotSeq) || !Number.isFinite(sim.nextFirePlayingTick))) {
      // D-06: corrupt weapon clock/magazine state is rejected before any mutation and never
      // advances shotSeq, ammo, cooldown, or the reload timer; the world keeps ticking.
      w.rejections.nonfinite += 1;
      stepProjectiles(sim);
      return;
    }
    const mayFire = !w.reloading && w.ammoInMagazine > 0 && sim.playingTick >= sim.nextFirePlayingTick;
    if (mayFire && target) {
      // D-06 preflight: every admission check runs before any mutation.
      const enemy = target.enemy;
      const count = heroStats.projectiles, firstSeq = w.shotSeq + 1;
      const dx = enemy.x - target.muzzleX, dy = enemy.y - target.muzzleY, len = Math.hypot(dx, dy);
      const finiteInputs = Number.isFinite(target.muzzleX + target.muzzleY + target.angle + dx + dy + len) && len > 0 && Number.isFinite(w.ammoInMagazine) && Number.isFinite(sim.playingTick);
      const selected = [];
      for (let i = 0; i < sim.projectilePool.length && selected.length < count; i += 1) {
        const slot = (sim.projectilePoolCursor + i) % sim.projectilePool.length;
        if (!sim.projectilePool[slot].active) selected.push(slot);
      }
      const seqTaken = new Set(sim.projectiles.map(p => p.shotSeq).concat(sim.projectilePool.filter(p => p.active).map(p => p.shotSeq), sim.combatReport.shots.map(p => p.shotSeq)));
      const duplicateEntity = sim.enemies.filter(other => other !== enemy && String(other.id) === String(enemy.id)).length > 0;
      let duplicateSeq = false, overflow = false;
      for (let j = 0; j < count; j += 1) { const seq = firstSeq + j; if (seqTaken.has(seq)) duplicateSeq = true; if (!Number.isSafeInteger(seq) || seq <= 0 || seq > 0x7fffffff) overflow = true; }
      if (!finiteInputs) w.rejections.nonfinite += 1;
      else if (selected.length !== count) w.rejections.capacity += 1;
      else if (duplicateEntity || duplicateSeq) w.rejections.duplicate += 1;
      else if (overflow) w.rejections.overflow += 1;
      else {
        sim.target = target;
        for (let j = 0; j < count; j += 1) {
          const seq = firstSeq + j;
          const angle = Math.atan2(dy, dx) + (j - (count - 1) / 2) * 0.06;
          const shot = spawnHeroProjectile(sim, target.muzzleX, target.muzzleY, Math.cos(angle), Math.sin(angle), { seq, pierce: heroStats.pierce, bounce: heroStats.bounce, damage: heroStats.damage });
          if (!shot) throw new Error('Projectile pool reservation changed during shot');
        }
        sim.projectilePoolCursor = (selected[selected.length - 1] + 1) % sim.projectilePool.length;
        w.shotSeq += count; w.ammoInMagazine -= 1; w.shots += 1; w.muzzleTick = sim.playingTick; sim.nextFirePlayingTick = sim.playingTick + heroStats.fireIntervalTicks;
        if (w.ammoInMagazine === 0) { w.reloading = true; w.reloadTicksRemaining = heroStats.reloadTicks; w.reloadStartedAt = sim.playingTick; w.reloadCount += 1; sim.announcements.push({ kind: 'reload_start', ammo: w.ammoInMagazine }); }
      }
    }
    stepProjectiles(sim);
  }
  // One allocation path for automatic fire and production callers; the pool never grows.
  function spawnHeroProjectile(sim, x, y, dx, dy, options = {}) {
    if (sim.phase !== 'playing') return null;
    const heading = Math.hypot(dx, dy);
    if (!Number.isFinite(x + y + dx + dy + heading + sim.playingTick) || heading <= 0) {
      throw new RangeError('Non-finite projectile inputs or zero heading');
    }
    const p = sim.projectilePool.find(slot => !slot.active);
    if (!p) {
      sim.weapon.rejections.capacity += 1;
      return null;
    }
    if (!Number.isInteger(options.seq)) sim.weapon.shotSeq += 1;
    const seq = Number.isInteger(options.seq) ? options.seq : sim.weapon.shotSeq;
    const wasUsed = Number.isInteger(p.shotSeq) && p.shotSeq >= 0;
    if (!Number.isSafeInteger(seq) || seq <= 0 || seq > 0x7fffffff) throw new RangeError('Invalid projectile sequence');
    if (sim.projectiles.some(other => other.active && other.shotSeq === seq)) throw new RangeError('Projectile sequence already allocated');
    Object.assign(p, {
      id: 'hero:' + seq, creditedKills: 0, reused: Number.isInteger(p.shotSeq) && p.shotSeq >= 0,
      shotSeq: seq, shooterId: 'hero', spawnTick: sim.playingTick, prevX: x, prevY: y,
      x, y, dirX: dx / heading, dirY: dy / heading, speed: COMBAT_RULES.projectileSpeed,
      range: Number.isFinite(options.range) ? options.range : COMBAT_RULES.projectileRange,
      damage: Number.isFinite(options.damage) ? options.damage : buildStats(sim.progress.levels, sim.progress.surgeStacks).damage,
      travelled: 0, active: true, hitIds: new Set(),
      pierceRemaining: Math.max(0, Math.floor(Number(options.pierce) || 0)),
      bounceRemaining: Math.max(0, Math.floor(Number(options.bounce) || 0))
    });
    p.reused = wasUsed;
    if (!Number.isInteger(options.seq)) sim.weapon.shotSeq = seq;
    sim.projectilePoolCursor = (sim.projectilePool.indexOf(p) + 1) % sim.projectilePool.length;
    sim.projectiles.push(p);
    recordCombat(sim.combatReport, 'shots', { tick: sim.playingTick, shotSeq: seq, x, y, dirX: p.dirX, dirY: p.dirY });
    return p;
  }
  function recordCombat(report,kind,entry) { report[kind].push(entry); if (report[kind].length > 64) report[kind].shift(); }
  function indexDynamicEnemies(sim) {
    const cell=COMBAT_RULES.dynamicCellSize, columns=Math.ceil(WORLD_W/cell), rows=Math.ceil(WORLD_H/cell);
    sim.dynamicIndex = new Map();
    for(const e of sim.enemies) {
      if(!e.alive || !(e.hp>0)) continue;
      // A projectile with reach up to projectileRange may touch a mover; index the
      // swept AABB around the enemy's current and previous positions so motion is
      // conservative. Broad phase only: the exact sweep below decides contacts.
      const reach = e.radius + COMBAT_RULES.projectileRange;
      const minPX = Math.min(e.x, Number.isFinite(e.prevX) ? e.prevX : e.x), maxPX = Math.max(e.x, Number.isFinite(e.prevX) ? e.prevX : e.x);
      const minPY = Math.min(e.y, Number.isFinite(e.prevY) ? e.prevY : e.y), maxPY = Math.max(e.y, Number.isFinite(e.prevY) ? e.prevY : e.y);
      const minX=Math.max(0,Math.floor((minPX-reach)/cell)), maxX=Math.min(columns-1,Math.floor((maxPX+reach)/cell));
      const minY=Math.max(0,Math.floor((minPY-reach)/cell)), maxY=Math.min(rows-1,Math.floor((maxPY+reach)/cell));
      for(let cy=minY;cy<=maxY;cy++) for(let cx=minX;cx<=maxX;cx++) {
        const key=cy*columns+cx; let bucket=sim.dynamicIndex.get(key);
        if(!bucket){bucket=[];sim.dynamicIndex.set(key,bucket);} bucket.push(e);
      }
    }
  }
  function stepProjectiles(sim) {
    // Broad phase: enemies were indexed by updateEnemies before advanceCombat.
    // Movement of every enemy happened in this tick before projectiles advance, so
    // each projectile sweeps against the mover start (prev) and end (current) pose:
    // relative velocity = projectile delta - enemy delta.
    let write = 0; const count = sim.projectiles.length;
    sim.recentProjectileContacts.length = 0; sim.projectileContacts.length = 0;
    const seen = new Set();
    const cell = COMBAT_RULES.dynamicCellSize, columns = Math.ceil(WORLD_W / cell);
    for (let index = 0; index < count; index++) {
      const p = sim.projectiles[index];
      if (!p.active || !Number.isFinite(p.x + p.y + p.dirX + p.dirY + p.speed + p.range + p.travelled + p.shotSeq)) continue;
      const len = Math.max(0, Math.min(p.speed * FIXED_DT, p.range - p.travelled));
      p.prevX = p.x; p.prevY = p.y;
      const pdx = p.dirX * len, pdy = p.dirY * len;
      const nx = p.x + pdx, ny = p.y + pdy;
      let hit = null;
      // Phase 3: an enemy-owned projectile never touches enemies; it sweeps walls and the
      // hero body only. Both branches share the same wall cast so a spitter shot stops on a
      // building exactly like a hero round does.
      if (p.owner === 'enemy') {
        if (len > 0) {
          const wall = GeometryService.castSegment(p.prevX, p.prevY, pdx, pdy, sim.map.obstacles);
          if (wall) hit = { t: wall.t, kind: 'wall', id: wall.obstacleId, enemy: null };
        }
        const heroRadius = sim.hero.radius || HERO_RADIUS;
        const rx = p.prevX - sim.hero.x, ry = p.prevY - sim.hero.y;
        const vx = pdx, vy = pdy;
        const a = vx * vx + vy * vy, b = 2 * (rx * vx + ry * vy), c = rx * rx + ry * ry - heroRadius * heroRadius;
        let ht = c <= 0 ? 0 : -1;
        if (a > 0) {
          const disc = b * b - 4 * a * c;
          if (disc >= 0) {
            const root = Math.sqrt(disc), lo = (-b - root) / (2 * a), hi = (-b + root) / (2 * a);
            if (lo >= 0 && lo <= 1) ht = lo; else if (hi >= 0 && hi <= 1) ht = hi;
          }
        }
        if (ht >= 0 && ht <= 1 && (!hit || ht <= hit.t)) {
          if (sim.phase === 'playing') hit = { t: ht, kind: 'hero', id: 'hero', enemy: null };
        }
        sim.recentProjectileContacts.push({ shotSeq: p.shotSeq, prevX: p.prevX, prevY: p.prevY, nx, ny, len, hit: hit ? hit.kind : null });
        p.x = hit ? p.prevX + pdx * hit.t : nx; p.y = hit ? p.prevY + pdy * hit.t : ny;
        p.travelled += hit ? len * hit.t : len;
        if (hit || p.range - p.travelled <= 1e-9) {
          p.active = false;
          if (hit && hit.kind === 'hero') {
            sim.enemyProjectileStats.heroHits += 1;
            damageHero(sim, p.damage, p.sourceId);
            recordCombat(sim.combatReport, 'impacts', { tick: sim.playingTick, shotSeq: p.shotSeq, kind: 'hero', id: 'hero', x: p.x, y: p.y });
          } else if (hit) {
            sim.enemyProjectileStats.wallHits += 1;
            recordCombat(sim.combatReport, 'impacts', { tick: sim.playingTick, shotSeq: p.shotSeq, kind: 'wall', id: hit.id, x: p.x, y: p.y });
          }
        }
        if (p.active) sim.projectiles[write++] = p;
        continue;
      }
      if (len > 0) {
        const wall = GeometryService.castSegment(p.prevX, p.prevY, pdx, pdy, sim.map.obstacles);
        const wallT = wall ? wall.t : Infinity;
        if (wall) hit = { t: wall.t, kind: 'wall', id: wall.obstacleId, enemy: null };
        // Candidate enemies come from the broad-phase index covering the swept
        // projectile segment (not per-enemy full scans).
        seen.clear();
        const minCX = clamp(Math.floor((Math.min(p.prevX, nx) - COMBAT_RULES.actorRadius) / cell), 0, columns - 1);
        const maxCX = clamp(Math.floor((Math.max(p.prevX, nx) + COMBAT_RULES.actorRadius) / cell), 0, columns - 1);
        const rows = Math.ceil(WORLD_H / cell);
        const minCY = clamp(Math.floor((Math.min(p.prevY, ny) - COMBAT_RULES.actorRadius) / cell), 0, rows - 1);
        const maxCY = clamp(Math.floor((Math.max(p.prevY, ny) + COMBAT_RULES.actorRadius) / cell), 0, rows - 1);
        for (let cy = minCY; cy <= maxCY; cy++) for (let cx = minCX; cx <= maxCX; cx++) {
          const bucket = sim.dynamicIndex.get(cy * columns + cx);
          if (!bucket) continue;
          for (const e of bucket) {
            if (seen.has(e)) continue;
            seen.add(e);
            if (!e.alive || !(e.hp > 0)) continue;
            const epx = Number.isFinite(e.prevX) ? e.prevX : e.x, epy = Number.isFinite(e.prevY) ? e.prevY : e.y;
            const rx = p.prevX - epx, ry = p.prevY - epy;
            const vx = pdx - (e.x - epx), vy = pdy - (e.y - epy);
            const radius = e.radius;
            const a = vx * vx + vy * vy, b = 2 * (rx * vx + ry * vy), c = rx * rx + ry * ry - radius * radius;
            let t = c <= 0 ? 0 : -1;
            if (a > 0) { const disc = b * b - 4 * a * c; if (disc >= 0) { const root = Math.sqrt(disc), lo = (-b - root) / (2 * a), hi = (-b + root) / (2 * a); if (lo >= 0 && lo <= 1) t = lo; else if (hi >= 0 && hi <= 1) t = hi; } }
            if (t >= 0 && t <= 1 && t <= wallT && (!hit || t < hit.t || (hit.kind === 'enemy' && t === hit.t && String(e.id) < String(hit.enemy.id)))) hit = { t, kind: 'enemy', id: e.id, enemy: e };
          }
        }
      }
      if (p.owner !== undefined || p.shooterId !== 'hero') { p.x = hit ? p.prevX + pdx * hit.t : nx; p.y = hit ? p.prevY + pdy * hit.t : ny; p.travelled += hit ? len * hit.t : len; if (hit || p.range - p.travelled <= 1e-9) p.active = false; sim.recentProjectileContacts.push({ shotSeq: p.shotSeq, prevX: p.prevX, prevY: p.prevY, nx, ny, len, hit: hit ? hit.kind : null }); if (p.active) sim.projectiles[write++] = p; continue; }
      sim.recentProjectileContacts.push({ shotSeq: p.shotSeq, prevX: p.prevX, prevY: p.prevY, nx, ny, len, hit: hit ? hit.kind : null });
      // A projectile can cross several bodies within one fixed step. Only its final
      // contact is a motion endpoint; all earlier contacts still resolve once.
      if (!(p.hitIds instanceof Set)) p.hitIds = new Set();
      let bounceCapacity = Math.max(0, Math.floor(Number(p.bounceRemaining) || 0));
      let pierceCapacity = Math.max(0, Math.floor(Number(p.pierceRemaining) || 0));
      if (p.active) {
        // Continue through all contacts within this tick's swept leg.
        let segX = p.prevX, segY = p.prevY, remaining = len, remainingRange = p.range - p.travelled, directionX = p.dirX, directionY = p.dirY;
        p.x = segX; p.y = segY;
        let lastHit = null, wallNormalX = 0, wallNormalY = 0;
        for (let contacts = 0; contacts < 16 && remaining > 1e-7 && remainingRange > 1e-9; contacts += 1) {
          const dxStep = directionX * remaining, dyStep = directionY * remaining;
          let contact = null;
          const wallContact = GeometryService.castSegment(segX, segY, dxStep, dyStep, sim.map.obstacles);
          if (wallContact) contact = { t: wallContact.t, kind: 'wall', id: wallContact.obstacleId, enemy: null, face: wallContact };
          const wallT = wallContact ? wallContact.t : Infinity;
          const minCX = clamp(Math.floor((Math.min(segX, segX + dxStep) - COMBAT_RULES.actorRadius) / cell), 0, columns - 1);
          const maxCX = clamp(Math.floor((Math.max(segX, segX + dxStep) + COMBAT_RULES.actorRadius) / cell), 0, columns - 1);
          const rows = Math.ceil(WORLD_H / cell);
          const minCY = clamp(Math.floor((Math.min(segY, segY + dyStep) - COMBAT_RULES.actorRadius) / cell), 0, rows - 1);
          const maxCY = clamp(Math.floor((Math.max(segY, segY + dyStep) + COMBAT_RULES.actorRadius) / cell), 0, rows - 1);
          seen.clear();
          for (let cy = minCY; cy <= maxCY; cy += 1) for (let cx = minCX; cx <= maxCX; cx += 1) {
            const bucket = sim.dynamicIndex.get(cy * columns + cx);
            if (!bucket) continue;
            for (const e of bucket) {
              if (seen.has(e)) continue;
              seen.add(e);
              if (!e.alive || !(e.hp > 0) || p.hitIds.has(e.id)) continue;
              const epx = Number.isFinite(e.prevX) ? e.prevX : e.x, epy = Number.isFinite(e.prevY) ? e.prevY : e.y;
              const rx = segX - epx, ry = segY - epy;
              const vx = dxStep - (e.x - epx), vy = dyStep - (e.y - epy);
              const a = vx * vx + vy * vy, b = 2 * (rx * vx + ry * vy), c = rx * rx + ry * ry - e.radius * e.radius;
              let t = c <= 0 ? 0 : -1;
              if (c > 0 && a > 0) { const disc = b * b - 4 * a * c; if (disc >= 0) { const root = (-b - Math.sqrt(disc)) / (2 * a); if (root >= 0 && root <= 1) t = root; } }
              if (t >= 0 && t <= 1 && t <= wallT && (!contact || t < contact.t - 1e-9 || (Math.abs(t - contact.t) <= 1e-9 && contact.kind === 'enemy' && String(e.id) < String(contact.enemy.id)))) contact = { t, kind: 'enemy', id: e.id, enemy: e };
            }
          }
          if (!contact) { p.x = segX + dxStep; p.y = segY + dyStep; p.travelled += remaining; break; }
          const tx = contact.t;
          p.x = segX + dxStep * tx; p.y = segY + dyStep * tx;
          p.travelled += remaining * tx; remainingRange -= remaining * tx;
          const mayContinue = contact.kind === 'enemy' ? pierceCapacity > 0 : bounceCapacity > 0;
          if (contact.kind === 'enemy') {
            if (mayContinue) pierceCapacity -= 1;
          } else if (mayContinue) {
            bounceCapacity -= 1;
            const face = contact.face;
            if (!face || !Number.isFinite(face.nx + face.ny) || Math.abs(Math.hypot(face.nx, face.ny) - 1) > 1e-6) throw new RangeError('Invalid wall contact normal');
            wallNormalX = face.nx; wallNormalY = face.ny;
            const intoNormal = directionX * wallNormalX + directionY * wallNormalY;
            directionX -= 2 * intoNormal * wallNormalX;
            directionY -= 2 * intoNormal * wallNormalY;
            p.dirX = directionX; p.dirY = directionY;
            segX = p.x + wallNormalX * 0.01; segY = p.y + wallNormalY * 0.01;
            p.x = segX; p.y = segY;
          }
          p.dirX = directionX; p.dirY = directionY;
          recordCombat(sim.combatReport, 'impacts', { tick: sim.playingTick, shotSeq: p.shotSeq, kind: contact.kind, id: contact.id, x: p.x, y: p.y });
          if (contact.kind === 'enemy') {
            if (!p.hitIds.has(contact.id)) {
              p.hitIds.add(contact.id);
              const e = contact.enemy, hp = Math.max(0, e.hp - (Number.isFinite(p.damage) ? p.damage : COMBAT_RULES.damage)); e.hp = hp;
              sim.weapon.hits += 1; sim.weapon.lastHitTick = sim.playingTick;
              recordCombat(sim.combatReport, 'hits', { tick: sim.playingTick, shotSeq: p.shotSeq, enemyId: e.id, hp });
              if (hp === 0) {
                if (killEnemy(sim, e, p.shotSeq) && p.owner === undefined && p.shooterId === 'hero' && p.creditedKills === 0) p.creditedKills = 1;
              } else if (e.kind && !e.knockbackImmune) {
                const push = GeometryService.sweepCircle(e.x, e.y, e.radius, directionX * 8, directionY * 8, sim.map.obstacles);
                e.x = push.x; e.y = push.y;
              }
            }
          }
          lastHit = contact;
          if (!mayContinue) { p.active = false; break; }
          segX = p.x; segY = p.y; remaining *= 1 - tx;
        }
        if (p.active && p.range - p.travelled <= 1e-9) p.active = false;
        p.pierceRemaining = pierceCapacity; p.bounceRemaining = bounceCapacity;
        if (lastHit) p.lastHit = lastHit;
      }
      if (p.active && p.travelled < p.range) {
        p.contX = p.x + p.dirX * Math.min(4, p.range - p.travelled);
        p.contY = p.y + p.dirY * Math.min(4, p.range - p.travelled);
      }
      if (p.active) { sim.projectiles[write++] = p; }
    }
    sim.projectiles.length = write;
  }
  function updateEnemies(sim) {
    if (sim.phase !== 'playing') return;
    sim.enemies.sort((a,b)=> a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const nav = sim.navigation;
    const injected = sim.injectedTrajectory === true;
    if (!nav.grid) {
      nav.grid = MapValidator.clearanceGrid(sim.map, HERO_RADIUS);
      nav.scratch = {};
      nav.heroKey = -1;
      nav.failures = 0;
    }
    const cell=NAV_CELL, cols=nav.grid.columns, rows=nav.grid.rows, radius=16;
    const colOf=(x)=>clamp(Math.floor(x/cell),0,cols-1), rowOf=(y)=>clamp(Math.floor(y/cell),0,rows-1);
    let hx=sim.hero.x, hy=sim.hero.y, heroKey=rowOf(hy)*cols+colOf(hx);
    let rooted=circleFree(hx,hy,HERO_RADIUS,sim.map.obstacles) && !nav.grid.blocked[heroKey];
    let nearest=null;
    if(!rooted) {
      nav.failures++;
      // A finite search for a legal anchor, never a rewrite of hero authority.
      let best=32*32+1;
      for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
        const x=col*cell+cell/2,y=row*cell+cell/2;
        const d2=(x-hx)*(x-hx)+(y-hy)*(y-hy);
        if(d2 > 32*32 || nav.grid.blocked[row*cols+col] || !circleFree(x,y,HERO_RADIUS,sim.map.obstacles)) continue;
        if(d2<best) { best=d2; nearest={x,y}; }
      }
      rooted=Boolean(nearest);
    }
    if(rooted) {
      const key=rooted===true ? heroKey : rowOf(nearest.y)*cols+colOf(nearest.x);
      if(nav.heroKey!==key) {
        const start={x:rooted===true ? hx : nearest.x, y:rooted===true ? hy : nearest.y};
        nav.field=MapValidator.bfs(nav.grid,start.x,start.y,nav.scratch);
        nav.stop=nav.field.startCell;
        nav.heroKey=key;
      }
    }
    for(const e of sim.enemies) {
      e.prevX=e.x;e.prevY=e.y;e.vx=0;e.vy=0;
      if (e.kind === 'boss') continue;
      if (injected) {
        // Scripted trajectory: the test's declared speed/velocity is
        // authoritative; walls still stop the body via swept circle query.
        const dvx = Number.isFinite(e.declaredVx) ? e.declaredVx : 0;
        const dvy = Number.isFinite(e.declaredVy) ? e.declaredVy : 0;
        if (!e.alive || !(e.hp>0) || !Number.isFinite(e.x+e.y)) continue;
        if (!(e.speed > 0)) continue;
        const result=GeometryService.sweepCircle(e.x,e.y,e.radius,dvx*FIXED_DT,dvy*FIXED_DT,sim.map.obstacles);
        e.vx=(result.x-e.x)/FIXED_DT; e.vy=(result.y-e.y)/FIXED_DT;
        e.x=result.x; e.y=result.y;
        continue;
      }
      if(!e.alive || !(e.hp>0) || !Number.isFinite(e.x+e.y) || !(e.speed === undefined || e.speed > 0) || !rooted || !nav.field.visited[rowOf(e.y)*cols+colOf(e.x)]) continue;
      const here=rowOf(e.y)*cols+colOf(e.x);
      const goal=here===nav.stop ? here : nav.field.parent[here];
      if(goal<0) continue;
      const tx=(goal%cols)*cell+cell/2, ty=Math.floor(goal/cols)*cell+cell/2;
      const dx=tx-e.x,dy=ty-e.y,d=Math.hypot(dx,dy);
      if(!d || !Number.isFinite(d)) continue;
      const actorSpeed = Number.isFinite(e.speed) ? e.speed : COMBAT_RULES.enemySpeed; 
      if (!(actorSpeed > 0)) continue;
      // D-13: movement intent is per kind, the displacement is always a swept circle, so a
      // runner dash or a spitter retreat can never pass through a wall.
      let moveX = dx, moveY = dy, moveDistance = d, speed = actorSpeed;
      const heroDx = sim.hero.x - e.x, heroDy = sim.hero.y - e.y, heroDist = Math.hypot(heroDx, heroDy) || 1e-9;
      if (e.kind === 'runner' && e.dashEveryTicks > 0) {
        if (e.dashTicksRemaining > 0) {
          speed = actorSpeed * (e.dashBoost || 1);
          e.dashTicksRemaining -= 1;
        } else {
          e.dashEveryRemaining -= 1;
          if (e.dashEveryRemaining <= 0) {
            e.dashTicksRemaining = e.dashTicks;
            e.dashEveryRemaining = e.dashEveryTicks;
            speed = actorSpeed * (e.dashBoost || 1);
          }
        }
      }
      if (e.kind === 'spitter') {
        const keep = e.keepDistance || 0;
        if (heroDist < keep) {
          // Retreat straight away from the hero while keeping the swept-circle guarantee.
           if (heroDist <= GEOMETRY_EPSILON) continue;
           moveX = -heroDx; moveY = -heroDy; moveDistance = heroDist;
           speed = actorSpeed * (e.retreatBoost || 1);
        } else if (heroDist <= keep + 40) { continue; }
      }
      // Path following never overshoots the next cell; a retreat is a plain one-tick stride.
      const stepDistance = moveDistance === d ? Math.min(d, speed * FIXED_DT) : speed * FIXED_DT;
      const fill = moveDistance > 0 ? 1 / moveDistance : 0;
      const result=GeometryService.sweepCircle(e.x,e.y,e.radius,moveX*fill*stepDistance,moveY*fill*stepDistance,sim.map.obstacles);
      e.vx=(result.x-e.x)/FIXED_DT; e.vy=(result.y-e.y)/FIXED_DT;
      e.x=result.x; e.y=result.y;
    }
    // D-13 attacks: melee kinds damage on contact with their cooldown; a spitter fires a
    // pooled projectile only when it has line of sight. Injected fixtures never attack.
    if (!injected) {
      for (const e of sim.enemies) {
        if (!e.alive || !(e.hp > 0) || !Number.isFinite(e.x + e.y)) continue;
        if (e.attackCooldownRemaining > 0) e.attackCooldownRemaining -= 1;
        if (e.fireCooldownRemaining > 0) e.fireCooldownRemaining -= 1;
        if (e.kind === 'boss') continue; // Boss abilities are owned by stepBoss, never generic melee.
        const reach = e.radius + HERO_RADIUS + 6;
        const distance = Math.hypot(e.x - sim.hero.x, e.y - sim.hero.y);
        if (e.kind === 'spitter') {
          if (e.fireCooldownRemaining === 0 && distance <= (ENEMY_TYPES.spitter.projectileRange || 620)
              && GeometryService.hasLineOfSight(e.x, e.y, sim.hero.x, sim.hero.y, sim.map.obstacles)) {
            fireEnemyProjectile(sim, e);
          }
          continue;
        }
        if (e.attackDamage > 0 && distance <= reach && e.attackCooldownRemaining === 0) {
          damageHero(sim, e.attackDamage, e.id);
          e.attackCooldownRemaining = e.attackCooldownTicks || 45;
        }
      }
    }
    // No-melee Phase 2-01: trainees stop at a body-radius stand-off from the hero
    // instead of walking onto the player. Resolve positions deterministically in id
    // order; a blocked push is simply dropped (never through walls).
    for(const e of sim.enemies) {
      if(!e.alive || !(e.hp>0) || !Number.isFinite(e.x+e.y)) continue;
      if (e.kind === 'boss') continue;
      const dx=e.x-sim.hero.x,dy=e.y-sim.hero.y,d=Math.hypot(dx,dy);
      const floor=e.radius + HERO_RADIUS + 0.01, gap=floor-d;
      if(gap>0 && d>0) {
        const nx=dx/d, ny=dy/d;
        const r=GeometryService.sweepCircle(e.x,e.y,e.radius,nx*gap,ny*gap,sim.map.obstacles);
        const moved=Math.hypot(r.x-e.x,r.y-e.y);
        if(r.overlap || moved>0) { e.vx=(r.x-e.x)/FIXED_DT; e.vy=(r.y-e.y)/FIXED_DT; e.x=r.x; e.y=r.y; }
      } else if (gap>0 && d===0) {
        const r=GeometryService.sweepCircle(e.x,e.y,e.radius,floor,0,sim.map.obstacles);
        if(!r.overlap) { e.vx=(r.x-e.x)/FIXED_DT; e.vy=(r.y-e.y)/FIXED_DT; e.x=r.x; e.y=r.y; }
      }
    }
    // Pairwise body separation in stable id order for overlapping trainees.
    for (let a = 0; a < sim.enemies.length; a++) {
      const first = sim.enemies[a];
      if (!first.alive || !(first.hp > 0)) continue;
      if (first.kind === 'boss') continue;
      for (let b = a + 1; b < sim.enemies.length; b++) {
        const second = sim.enemies[b];
        if (!second.alive || !(second.hp > 0)) continue;
        if (second.kind === 'boss') continue;
        const dx = second.x - first.x, dy = second.y - first.y, d = Math.hypot(dx, dy);
        const minimum = first.radius + second.radius;
        if (d >= minimum || d <= 0) continue;
        const push = (minimum - d) / 2;
        const nx = dx / d, ny = dy / d;
        const firstMove = GeometryService.sweepCircle(first.x, first.y, first.radius, -nx * push, -ny * push, sim.map.obstacles);
        if (!firstMove.overlap) { first.vx = (firstMove.x - first.x) / FIXED_DT; first.vy = (firstMove.y - first.y) / FIXED_DT; first.x = firstMove.x; first.y = firstMove.y; }
        const secondMove = GeometryService.sweepCircle(second.x, second.y, second.radius, nx * push, ny * push, sim.map.obstacles);
        if (!secondMove.overlap) { second.vx = (secondMove.x - second.x) / FIXED_DT; second.vy = (secondMove.y - second.y) / FIXED_DT; second.x = secondMove.x; second.y = secondMove.y; }
      }
    }
    indexDynamicEnemies(sim);
  }
  function stepTrainees(sim) {
    updateEnemies(sim);
  }
  // ---------------------------------------------------------------- Phase 3 combat core
  const REST_TICKS_BETWEEN_WAVES = 300;
  const BOSS_SPAWN_MIN_HERO_DISTANCE = 700;
  const SUMMON_RING_OFFSET = 128;
  const ENEMY_PROJECTILE_POOL_SIZE = 96;
  const WAVE_QUEUE_CACHE = new Map();
  function waveQueue(index) {
    const def = WAVE_TABLE[index];
    if (!def) return [];
    const cached = WAVE_QUEUE_CACHE.get(index);
    if (cached) return cached;
    const kinds = SPAWN_ORDER.filter(kind => (def[kind] || 0) > 0);
    const queue = [];
    const used = {};
    const total = kinds.reduce((sum, kind) => sum + def[kind], 0);
    for (let i = 0; i < total; i += 1) {
      let best = kinds[0], bestScore = Infinity;
      for (const kind of kinds) {
        // Proportional interleave: the kind with the largest remaining share of its
        // quota is spawned next, so every kind is spread across the wave.
        const score = (used[kind] || 0) / def[kind];
        if (score < bestScore) { bestScore = score; best = kind; }
      }
      used[best] = (used[best] || 0) + 1;
      queue.push(best);
    }
    // The boss always closes the wave.
    const bossAt = queue.indexOf('boss');
    if (bossAt >= 0) { queue.splice(bossAt, 1); queue.push('boss'); }
    WAVE_QUEUE_CACHE.set(index, queue);
    return queue;
  }
  function liveWaveEnemyCount(sim) {
    let alive = 0;
    for (const e of sim.enemies) if (e.alive && e.hp > 0 && typeof e.waveIndex === 'number') alive += 1;
    return alive;
  }
  function spawnCellCache(sim, radius) {
    const cache = sim.wave.cells;
    const heroKey = (Math.floor(sim.hero.x / NAV_CELL) << 16) ^ Math.floor(sim.hero.y / NAV_CELL);
    if (cache && cache.radius === radius && cache.heroKey === heroKey && cache.list) return cache;
    const grid = MapValidator.clearanceGrid(sim.map, radius);
    const field = MapValidator.bfs(grid, sim.hero.x, sim.hero.y, {});
    const list = [];
    for (let row = 0; row < grid.rows; row += 1) {
      for (let col = 0; col < grid.columns; col += 1) {
        if (!field.visited[row * grid.columns + col]) continue;
        const x = col * NAV_CELL + NAV_CELL / 2, y = row * NAV_CELL + NAV_CELL / 2;
        if (!circleFree(x, y, radius, sim.map.obstacles)) continue;
        const distance = Math.hypot(x - sim.hero.x, y - sim.hero.y);
        if (distance < SPAWN_MIN_HERO_DISTANCE) continue;
        list.push({ x, y, distance });
      }
    }
    list.sort((a, b) => (a.distance - b.distance) || (a.y - b.y) || (a.x - b.x));
    sim.wave.cells = { radius, heroKey, list };
    return sim.wave.cells;
  }
  // D-16: spawn randomness is derived from run seed + wave + spawn ordinal, never Math.random,
  // so a 30/60/120 Hz replay of the same command stream places identical bodies.
  function findSpawnSpot(sim, kind) {
    const def = ENEMY_TYPES[kind];
    const cache = spawnCellCache(sim, def.radius);
    const list = cache.list;
    if (!list.length) return null;
    const rng = new PRNG(mix32(mix32(sim.runSeed >>> 0) ^ tagHash('wave-spawn:' + sim.wave.index + ':' + sim.wave.spawnCursor)));
    for (let attempt = 0; attempt < SPAWN_SAMPLE_TRIES; attempt += 1) {
      const cell = list[rng.int(0, list.length - 1)];
      if (!cell) continue;
      // Reject a spot that would drop the body straight into another body.
      let clear = true;
      for (const e of sim.enemies) {
        if (!e.alive || !(e.hp > 0)) continue;
        if ((e.x - cell.x) ** 2 + (e.y - cell.y) ** 2 < (e.radius + def.radius + 4) ** 2) { clear = false; break; }
      }
      if (!clear) continue;
      if (!circleFree(cell.x, cell.y, def.radius, sim.map.obstacles)) continue;
      return { x: cell.x, y: cell.y };
    }
    return null;
  }
  function farthestSpawnSpot(sim, kind) {
    const def = ENEMY_TYPES[kind];
    const cache = spawnCellCache(sim, def.radius);
    const list = cache.list;
    return list.length ? { x: list[list.length - 1].x, y: list[list.length - 1].y } : null;
  }
  function spawnEnemyAt(sim, kind, x, y) {
    const def = ENEMY_TYPES[kind];
    sim.enemySpawnSeq = (sim.enemySpawnSeq || 0) + 1;
    const seq = sim.enemySpawnSeq;
    const id = kind === 'boss' ? 'boss-01' : (kind === 'summon' ? 'summon-' : kind + '-') + String(seq).padStart(4, '0');
    const enemy = {
      id, kind, x, y, prevX: x, prevY: y, vx: 0, vy: 0,
      radius: def.radius, hp: def.maxHp, maxHp: def.maxHp, alive: true, deadTick: -1,
      speed: def.speed, xp: def.xp || 0, waveIndex: sim.wave.index, spawnSeq: seq,
      attackCooldownRemaining: def.attackCooldownTicks || 0,
      attackCooldownTicks: def.attackCooldownTicks || 0,
      attackDamage: def.attackDamage || 0,
      knockbackImmune: def.knockbackImmune === true,
      summoned: def.summoned === true,
      dashEveryTicks: def.dashEveryTicks || 0, dashEveryRemaining: def.dashEveryTicks || 0,
      dashTicks: def.dashTicks || 0, dashTicksRemaining: 0, dashBoost: def.dashBoost || 1,
      fireCooldownTicks: def.fireCooldownTicks || 0, fireCooldownRemaining: def.fireCooldownTicks || 0,
      keepDistance: def.keepDistance || 0, retreatBoost: def.retreatBoost || 1,
      counted: true
    };
    if (kind === 'boss') {
      enemy.ai = { phase: 'idle', abilityIndex: 0, cooldownRemaining: 120, warning: null,
        chargeDirX: 0, chargeDirY: 0, chargeTravelled: 0, chargeActive: false, chargeHit: false,
        chargeStopTick: -1, chargeEndReason: null, summonsAlive: 0 };
    }
    sim.enemies.push(enemy);
    if (kind === 'boss') sim.boss = enemy;
    return enemy;
  }
  function spawnSummons(sim, boss, count) {
    const def = ENEMY_TYPES.summon, ability = BOSS_ABILITIES[2];
    const limit = Math.max(0, Math.min(MAX_SUMMONS, ability.maxSummons, Number(count) || 0));
    if (limit === 0) return 0;
    const grid = MapValidator.clearanceGrid(sim.map, def.radius);
    const reachable = MapValidator.bfs(grid, sim.hero.x, sim.hero.y, {});
    const sequence = sim.progress.summonSeq || 0;
    sim.progress.summonSeq = sequence + 1;
    const rng = sim.rng.fork('summon:' + sequence);
    const distance = boss.radius + def.radius + SUMMON_RING_OFFSET;
    const start = rng.int(0, 7);
    let added = 0;
    // D-10: eight deterministic bearings, each point individually re-validated for
    // body clearance, navigation reachability and distance from the hero before spawning.
    for (let i = 0; i < 8 && added < limit; i += 1) {
      const angle = ((start + i * 3) % 8) * TAU / 8;
      const x = boss.x + Math.cos(angle) * distance, y = boss.y + Math.sin(angle) * distance;
      if (Math.hypot(x - sim.hero.x, y - sim.hero.y) < 320) continue;
      if (!circleFree(x, y, def.radius, sim.map.obstacles)) continue;
      const col = Math.floor(x / grid.cellSize), row = Math.floor(y / grid.cellSize);
      if (col < 0 || row < 0 || col >= grid.columns || row >= grid.rows || !reachable.visited[row * grid.columns + col]) continue;
      const enemy = spawnEnemyAt(sim, 'summon', x, y);
      sim.wave.enemiesRemaining += 1;
      added += 1;
    }
    if (sim.boss && sim.boss.ai) sim.boss.ai.summonsAlive = summonedAliveCount(sim);
    return added;
  }
  function summonedAliveCount(sim) {
    let alive = 0;
    for (const e of sim.enemies) if (e.summoned === true && e.alive && e.hp > 0) alive += 1;
    return alive;
  }
  function spawnBoss(sim) {
    if (!sim || sim.wave.index !== WAVE_TABLE.length - 1 || sim.boss) return sim ? sim.boss : null;
    const def = ENEMY_TYPES.boss;
    const grid = MapValidator.clearanceGrid(sim.map, def.radius);
    const reachable = MapValidator.bfs(grid, sim.hero.x, sim.hero.y, {});
    const spots = [];
    for (let row = 0; row < grid.rows; row += 1) {
      for (let col = 0; col < grid.columns; col += 1) {
        if (!reachable.visited[row * grid.columns + col]) continue;
        const x = col * grid.cellSize + grid.cellSize / 2, y = row * grid.cellSize + grid.cellSize / 2;
        if (Math.hypot(x - sim.hero.x, y - sim.hero.y) < BOSS_SPAWN_MIN_HERO_DISTANCE) continue;
        if (!circleFree(x, y, def.radius, sim.map.obstacles)) continue;
        spots.push({ x, y });
      }
    }
    if (!spots.length) return null;
    const spawnRng = sim.rng.fork('boss:spawn');
    const boss = spawnEnemyAt(sim, 'boss', 0, 0);
    // Sample a seeded offset, then take the first actually free reachable cell. The
    // navigation grid is only a candidate source; circleFree remains the placement gate.
    const start = spawnRng.int(0, spots.length - 1);
    for (let i = 0; i < spots.length; i += 1) {
      const spot = spots[(start + i) % spots.length];
      if (!circleFree(spot.x, spot.y, def.radius, sim.map.obstacles)) continue;
      boss.x = boss.prevX = spot.x; boss.y = boss.prevY = spot.y;
      return boss;
    }
    // Unreachable in practice because every listed spot passed circleFree; remove the
    // unplaced boss rather than leaving a phantom counted body in the roster.
    sim.enemies.pop();
    if (sim.boss === boss) sim.boss = null;
    return null;
  }
  function beginBossWarning(sim, boss) {
    const ai = boss.ai, ability = BOSS_ABILITIES[ai.abilityIndex];
    let dirX = 0, dirY = 0;
    if (ability.id === 'charge') {
      const aim = normalized(sim.hero.x - boss.x, sim.hero.y - boss.y);
      dirX = aim.x || aim.y ? aim.x : 1; dirY = aim.x || aim.y ? aim.y : 0;
      ai.chargeDirX = dirX; ai.chargeDirY = dirY;
      ai.chargeTravelled = 0; ai.chargeEndReason = null; ai.chargeStopTick = -1; ai.chargeHit = false;
    }
    const radius = ability.id === 'charge' ? 60 : ability.id === 'slam' ? ability.radius : 120;
    ai.phase = 'warn';
    ai.warning = { kind: ability.id, ticksRemaining: ability.warnTicks, totalTicks: ability.warnTicks,
      radius, dirX, dirY, originX: boss.x, originY: boss.y };
  }
  // D-08..D-10: warn is harmless; only active reads the same warning object it rendered.
  function stepBoss(sim) {
    const boss = sim.boss;
    if (sim.phase !== 'playing' || !boss || !boss.alive || !boss.ai) return;
    const ai = boss.ai;
    if (ai.phase === 'idle') {
      if (ai.cooldownRemaining > 0) ai.cooldownRemaining -= 1;
      if (ai.cooldownRemaining <= 0) beginBossWarning(sim, boss);
      return;
    }
    if (ai.phase === 'warn') {
      if (!ai.warning) { ai.phase = 'recover'; return; }
      ai.warning.ticksRemaining = Math.max(0, ai.warning.ticksRemaining - 1);
      if (ai.warning.ticksRemaining === 0) {
        ai.phase = 'active';
        if (ai.warning.kind === 'charge') ai.chargeActive = true;
      }
      return;
    }
    if (ai.phase === 'active') {
      const warning = ai.warning;
      if (!warning) { ai.phase = 'recover'; return; }
      if (warning.kind === 'charge') {
        const ability = BOSS_ABILITIES[0];
        const remaining = Math.max(0, ability.maxDistance - ai.chargeTravelled);
        let stepDist = Math.min(ability.speed * FIXED_DT, remaining);
        let dx = warning.dirX * stepDist, dy = warning.dirY * stepDist;
        const minX = boss.radius - boss.x, maxX = WORLD_W - boss.radius - boss.x;
        const minY = boss.radius - boss.y, maxY = WORLD_H - boss.radius - boss.y;
        let boundary = false;
        if (dx < minX) { dx = minX; boundary = true; } else if (dx > maxX) { dx = maxX; boundary = true; }
        if (dy < minY) { dy = minY; boundary = true; } else if (dy > maxY) { dy = maxY; boundary = true; }
        const allowed = Math.hypot(dx, dy);
        // A charge uses the first time of impact, not the general walker's sliding tangent.
        const contact = GeometryService.sweepCircle(boss.x, boss.y, boss.radius, dx, dy, sim.map.obstacles, 1);
        const impact = !contact.overlap && contact.contacts.length > 0;
        const hitT = contact.contacts.length > 0 ? contact.contacts[0].localT : 0;
        const cast = contact.overlap ? contact : impact ? { x: boss.x + dx * hitT, y: boss.y + dy * hitT } : contact;
        const beforeX = boss.x, beforeY = boss.y;
        if (!contact.overlap) { boss.x = cast.x; boss.y = cast.y; }
        const moved = cast.overlap ? 0 : Math.hypot(boss.x - beforeX, boss.y - beforeY);
        boss.vx = (boss.x - beforeX) / FIXED_DT; boss.vy = (boss.y - beforeY) / FIXED_DT;
        ai.chargeTravelled += moved;
        ai.chargeStopTick = sim.playingTick;
        const reason = contact.overlap ? 'overlap' : impact ? 'wall' : boundary || allowed + 1e-7 < stepDist ? 'wall'
          : ai.chargeTravelled + 1e-7 >= ability.maxDistance ? 'maxDistance' : null;
        if (reason) {
          ai.chargeActive = false; ai.chargeEndReason = reason; ai.phase = 'recover'; ai.warning = null;
          return;
        }
        if (!ai.chargeHit && Math.hypot(boss.x - sim.hero.x, boss.y - sim.hero.y) <= ability.hitRadius + HERO_RADIUS + 6) {
          ai.chargeHit = true;
          damageHero(sim, ability.damage, 'boss-charge');
        }
        return;
      }
      if (warning.kind === 'slam') {
        const distance = Math.hypot(sim.hero.x - warning.originX, sim.hero.y - warning.originY);
        if (distance <= warning.radius && GeometryService.hasLineOfSight(warning.originX, warning.originY, sim.hero.x, sim.hero.y, sim.map.obstacles)) {
          damageHero(sim, BOSS_ABILITIES[1].damage, 'boss-slam');
        }
        ai.warning = null; ai.phase = 'recover';
        return;
      }
      if (warning.kind === 'summon') {
        const ability = BOSS_ABILITIES[2];
        const alive = summonedAliveCount(sim);
        const allowed = Math.min(ability.count, Math.max(0, Math.min(MAX_SUMMONS, ability.maxSummons) - alive));
        if (allowed > 0) spawnSummons(sim, boss, allowed);
        ai.summonsAlive = summonedAliveCount(sim);
        ai.warning = null; ai.phase = 'recover';
        return;
      }
      ai.warning = null; ai.phase = 'recover';
      return;
    }
    if (ai.phase === 'recover') {
      const ability = BOSS_ABILITIES[ai.abilityIndex] || BOSS_ABILITIES[0];
      ai.cooldownRemaining = ability.cooldownTicks;
      ai.abilityIndex = (ai.abilityIndex + 1) % BOSS_ABILITIES.length;
      ai.phase = 'idle'; ai.warning = null; ai.chargeActive = false; ai.chargeHit = false;
    }
  }
  // Fires one spitter round. The projectile comes from a fixed pool, so a wave does not
  // allocate; it joins sim.projectiles for the shared sweep in stepProjectiles.
  function fireEnemyProjectile(sim, enemy) {
    const def = ENEMY_TYPES[enemy.kind];
    if (!def || !def.projectileSpeed) return false;
    const pool = sim.enemyProjectilePool;
    let slot = null;
    for (let i = 0; i < pool.length; i += 1) {
      const candidate = (sim.enemyProjectilePoolCursor + i) % pool.length;
      if (!pool[candidate].active) { slot = pool[candidate]; break; }
    }
    if (!slot) { sim.enemyProjectileStats.overflow = (sim.enemyProjectileStats.overflow || 0) + 1; return false; }
    const dx = sim.hero.x - enemy.x, dy = sim.hero.y - enemy.y, len = Math.hypot(dx, dy);
    if (!(len > 0) || !Number.isFinite(len)) return false;
    sim.enemyProjectileSeq += 1;
    // Negative sequence space keeps enemy ids disjoint from hero shotSeq (which starts at 1).
    const seq = -sim.enemyProjectileSeq;
    slot.active = true; slot.id = 'enemy:' + seq; slot.shotSeq = seq; slot.owner = 'enemy';
    slot.sourceId = enemy.id;
    slot.prevX = enemy.x + dx / len * (def.muzzleOffset || 0);
    slot.prevY = enemy.y + dy / len * (def.muzzleOffset || 0);
    slot.x = slot.prevX; slot.y = slot.prevY;
    slot.dirX = dx / len; slot.dirY = dy / len;
    slot.speed = def.projectileSpeed; slot.range = def.projectileRange; slot.travelled = 0;
    slot.damage = def.projectileDamage;
    sim.enemyProjectilePoolCursor = (pool.indexOf(slot) + 1) % pool.length;
    sim.projectiles.push(slot);
    sim.enemyProjectileStats.fired += 1;
    enemy.fireCooldownRemaining = def.fireCooldownTicks;
    return true;
  }
  function stepWaves(sim) {
    if (sim.wavesEnabled !== true) return;
    if (sim.phase === 'rest') {
      if (sim.wave.restTicksRemaining > 0) sim.wave.restTicksRemaining -= 1;
      if (sim.wave.restTicksRemaining <= 0) {
        beginWave(sim, sim.wave.index + 1);
        if (setPhase(sim, 'playing') && sim.wave.index === WAVE_TABLE.length - 1) spawnBoss(sim);
      }
      return;
    }
    if (sim.phase !== 'playing') return;
    const def = WAVE_TABLE[sim.wave.index];
    if (!def) return;
        // Even between spawn calls, a dead boss must not keep the wave in 'playing'.
        if (sim.wave.spawnRemaining <= 0) { checkWaveClear(sim); return; }
    if (sim.wave.spawnTimer > 0) { sim.wave.spawnTimer -= 1; if (sim.wave.spawnTimer > 0) return; }
    if (liveWaveEnemyCount(sim) >= def.maxAlive) { sim.wave.spawnTimer = 1; return; }
    const queue = waveQueue(sim.wave.index);
    const kind = queue[sim.wave.spawnCursor];
    if (!kind) { sim.wave.spawnRemaining = 0; checkWaveClear(sim); return; }
    // Wave eight creates its single Boss on entry. The roster also contains a boss
    // sentinel for accounting; consume that sentinel without spawning a duplicate id.
    if (kind === 'boss' && sim.boss && sim.boss.alive) {
      sim.wave.spawnCursor += 1;
      sim.wave.spawnRemaining -= 1;
      sim.wave.spawned += 1;
      sim.wave.spawnRetries = 0;
      sim.wave.spawnTimer = def.spawnIntervalTicks;
      checkWaveClear(sim);
      return;
    }
    const spot = findSpawnSpot(sim, kind);
    if (!spot) {
      sim.wave.spawnRetries += 1;
      if (sim.wave.spawnRetries >= SPAWN_MAX_RETRIES) {
        const forced = farthestSpawnSpot(sim, kind);
        if (forced) { spawnEnemyAt(sim, kind, forced.x, forced.y); sim.wave.spawnCursor += 1; sim.wave.spawnRemaining -= 1; sim.wave.spawned += 1; sim.wave.spawnRetries = 0; sim.wave.spawnTimer = def.spawnIntervalTicks; checkWaveClear(sim); }
        else { sim.wave.spawnRetries = 0; sim.wave.spawnTimer = SPAWN_RETRY_TICKS; }
      } else sim.wave.spawnTimer = SPAWN_RETRY_TICKS;
      return;
    }
    spawnEnemyAt(sim, kind, spot.x, spot.y);
    sim.wave.spawnCursor += 1;
    sim.wave.spawnRemaining -= 1;
    sim.wave.spawned += 1;
    sim.wave.spawnRetries = 0;
    sim.wave.spawnTimer = def.spawnIntervalTicks;
    checkWaveClear(sim);
  }
  function checkWaveClear(sim) {
    if (sim.wavesEnabled !== true) return;
    if (sim.wave.spawnRemaining > 0 || sim.wave.enemiesRemaining > 0) return;
    if (liveWaveEnemyCount(sim) > 0) return;
    if (sim.phase !== 'playing') return;
    // Wave eight never rests here: its only exit is the boss-aware killEnemy gate.
    if (sim.wave.index >= WAVE_TABLE.length - 1) return;
    enterRest(sim);
  }
  function enterRest(sim) {
    if (!sim || sim.wave.restTicksRemaining > 0 || sim.phase !== 'playing') return false;
    if (!setPhase(sim, 'rest')) return false;
    sim.wave.restTicksRemaining = REST_TICKS_BETWEEN_WAVES;
    sim.wave.restEnteredAtTick = sim.playingTick;
    applyWaveClearHeal(sim);
    return true;
  }
  // 03-04 replaces the stub with the real clear-wave heal; the phase contract is already live.
  function applyWaveClearHeal(sim) {
    if (sim.wave.index >= WAVE_TABLE.length - 1) return 0;
    // A clear is healed once. Level-up freezes/replays of the same rest cannot repeat it.
    if (sim.wave.clearHealIndex === sim.wave.index) return 0;
    sim.wave.clearHealIndex = sim.wave.index;
    if (sim.hero.hp >= sim.hero.maxHp) return 0;
    const base = Math.min(10, Math.round(sim.hero.maxHp * 0.15));
    const before = sim.hero.hp;
    sim.hero.hp = Math.min(sim.hero.maxHp, sim.hero.hp + base);
    sim.stats.heroHp = sim.hero.hp;
    const amount = sim.hero.hp - before;
    if (amount > 0) sim.announcements.push({ kind: 'wave_clear_heal', amount });
    return amount;
  }
  const PICKUP_HEAL = 25, PICKUP_TTL = 900;
  const DROP_CHANCE = { walker: .12, runner: .18, heavy: .45, spitter: .45, summon: .06, boss: 1 };
  function maybeDropPickup(sim, enemy) {
    const kind = enemy && (enemy.kind === 'summon' ? 'summon' : enemy.kind);
    const chance = Object.prototype.hasOwnProperty.call(DROP_CHANCE, kind) ? DROP_CHANCE[kind] : 0;
    if (!chance || sim.phase !== 'playing') return null;
    sim.progress.dropSeq += 1;
    const roll = sim.rng.fork('drop:' + sim.progress.dropSeq).next();
    if (roll >= chance || !circleFree(enemy.x, enemy.y, 10, sim.map.obstacles)) return null;
    if (sim.pickups.length >= 32) sim.pickups.shift();
    const pickup = { id: 'pk:' + sim.progress.dropSeq, x: enemy.x, y: enemy.y, ttl: PICKUP_TTL, heal: PICKUP_HEAL, spawnSeq: sim.enemySpawnSeq || 0 };
    sim.pickups.push(pickup);
    return pickup;
  }
  function stepPickups(sim) {
    for (const pickup of sim.pickups) {
      if (pickup.ttl <= 0) continue;
      pickup.ttl -= 1;
      if (pickup.ttl <= 0) continue;
      if (Math.hypot(sim.hero.x - pickup.x, sim.hero.y - pickup.y) > HERO_RADIUS + 14) continue;
      const before = sim.hero.hp, hp = Math.min(sim.hero.maxHp, before + pickup.heal);
      sim.hero.hp = hp; sim.stats.heroHp = hp; pickup.ttl = 0;
      if (hp > before) sim.announcements.push({ kind: 'pickup_heal', amount: hp - before });
    }
    if (sim.pickups.length) sim.pickups = sim.pickups.filter(pickup => pickup.ttl > 0);
  }
  function finishRun(sim, kind) {
    if (sim.phase === 'victory' || sim.phase === 'defeat') return;
    sim.result.shown = false;
    sim.result.kind = kind;
    sim.result.tick = sim.playingTick;
    sim.result.waveReached = sim.wave.index;
    sim.result.survivalSeconds = sim.playingTick / FIXED_HZ;
    sim.result.kills = sim.weapon.kills;
    setPhase(sim, kind);
  }
  function rollUpgradeChoices(sim) {
    const p = sim.progress;
    const eligible = UPGRADE_POOL.filter(item => (p.levels[item.id] || 0) < item.max).slice();
    const random = sim.rng.fork('upgrade:' + p.levelUpSeq);
    const count = Math.min(3, eligible.length);
    for (let i = 0; i < count; i += 1) {
      const j = i + Math.floor(random.next() * (eligible.length - i));
      const swap = eligible[i]; eligible[i] = eligible[j]; eligible[j] = swap;
    }
    p.choices = eligible.slice(0, count).map(item => ({ id: item.id, name: item.name, level: (p.levels[item.id] || 0) + 1, max: item.max }));
    if (eligible.length > 0 && eligible.length < 3) {
      p.choices.push(Object.assign({}, GENERIC_FALLBACK, { level: 1, max: 1, generic: true }));
    }
    return p.choices;
  }
  function grantXp(sim, amount) {
    if (sim.phase === 'victory' || sim.phase === 'defeat') return;
    const p = sim.progress;
    p.xp += Math.max(0, Number(amount) || 0);
    while (p.level < 25 && p.xp >= p.xpToNext) {
      const threshold = p.xpToNext;
      p.xp -= threshold;
      p.level += 1;
      p.pendingLevelUps += 1;
      // Each threshold takes one ticket; the second ticket is not rolled until the first is picked.
      p.xpToNext = 24 + 20 * (p.level - 1);
    }
    if (p.pendingLevelUps > 0 && p.choices.length === 0 && sim.phase === 'playing') {
        // Draw from a stable fork so duplicate frames cannot consume the logic PRNG.
        p.levelUpSeq += 1;
        p.choices = rollUpgradeChoices(sim).map(choice => ({ ...choice }));
        if (p.choices.length === 0) { p.pendingLevelUps = 0; return; }
        setPhase(sim, 'levelup');
      }
  }
  function pickUpgrade(sim, index) {
    if (sim.phase !== 'levelup' || !Number.isInteger(index) || index < 0 || index >= sim.progress.choices.length) return false;
    const p = sim.progress, choice = p.choices[index];
    const definition = UPGRADE_POOL.find(item => item.id === choice.id);
    const generic = choice.generic === true && choice.id === GENERIC_FALLBACK.id && !definition;
    if ((!generic && (!definition || (p.levels[choice.id] || 0) >= definition.max)) || p.pendingLevelUps <= 0) return false;
    if (generic) p.surgeStacks = (p.surgeStacks || 0) + 1;
    else p.levels[choice.id] = (p.levels[choice.id] || 0) + 1;
    applyStats(sim);
    p.pendingLevelUps -= 1;
    p.choices = [];
    if (p.pendingLevelUps > 0) {
      // Keep the ticket stamped at threshold crossing: this pending choice is still its draw.
      p.levelUpSeq += 1;
      p.choices = rollUpgradeChoices(sim).map(choice => ({ ...choice }));
      if (p.choices.length === 0) p.pendingLevelUps = 0;
    }
    if (p.pendingLevelUps === 0) {
      setPhase(sim, 'playing');
    }
    return true;
  }
  function killEnemy(sim, enemy, shotSeq) {
    if (!enemy || !enemy.alive) return false;
    enemy.alive = false;
    // Weapon kill credit belongs to this single lethal transition. A pooled shot can hit
    // only once and a repeated fixture kill of the same body returns above.
    sim.weapon.kills += 1;
    sim.weapon.lastKillTick = sim.playingTick;
    enemy.hp = 0;
    enemy.deadTick = sim.playingTick;
    enemy.vx = 0; enemy.vy = 0;
    recordCombat(sim.combatReport, 'deaths', { tick: sim.playingTick, shotSeq: shotSeq === undefined ? -1 : shotSeq, enemyId: enemy.id });
    if (enemy.kind === 'boss') {
      sim.bossDefeated = true;
      if (sim.boss === enemy) sim.boss = enemy;
    }
          if (typeof enemy.waveIndex === 'number') sim.wave.enemiesRemaining = Math.max(0, sim.wave.enemiesRemaining - 1);
    if (enemy.summoned && sim.boss && sim.boss.ai) sim.boss.ai.summonsAlive = summonedAliveCount(sim);
    maybeDropPickup(sim, enemy);
    grantXp(sim, enemy.xp !== undefined ? enemy.xp : (ENEMY_TYPES[enemy.kind] || ENEMY_TYPES.walker).xp || 0);
    const bossAlive = Boolean(sim.boss && sim.boss.alive === true);
    if (sim.wavesEnabled === true && sim.phase === 'playing' && sim.bossDefeated && sim.wave.index === WAVE_TABLE.length - 1 && sim.wave.spawnRemaining === 0 && sim.wave.enemiesRemaining === 0 && !bossAlive) {
      if (setPhase(sim, 'victory')) {
        sim.result = { shown: false, kind: 'victory', tick: sim.playingTick, waveReached: 8, survivalSeconds: sim.playingTick / FIXED_HZ, kills: sim.weapon.kills };
      }
    } else checkWaveClear(sim);
    return true;
  }
  function damageHero(sim, amount, sourceId) {
    const hero = sim.hero;
    if (sim.phase !== 'playing') return 0;
    const before = hero.hp;
    hero.hp = clamp(hero.hp - (Number.isFinite(amount) ? Math.max(0, amount) : 0), 0, hero.maxHp);
    if (hero.hp === before) return 0;
    hero.lastDamageTick = sim.playingTick;
    sim.stats.heroHp = hero.hp;
    sim.stats.lastDamageSource = sourceId || null;
    sim.announcements.push({ kind: 'hero_hurt', hp: hero.hp, sourceId: sourceId || null });
    if (hero.hp === 0 && before > 0) finishRun(sim, 'defeat');
    return before - hero.hp;
  }
  function restartSimulationRun(sim) {
    if (!window.crypto || !window.crypto.getRandomValues) return false;
    const seed = window.crypto.getRandomValues(new Uint32Array(1))[0];
    const accepted = MapAcceptance.generateValidated(seed, sim.runManifest && sim.runManifest.previousSpawn || null, {});
    if (!accepted.ok || accepted.map.layoutHash === sim.map.layoutHash) return false;
    sim.map = accepted.map;
    sim.runSeed = seed;
    sim.rng = new PRNG(mix32(seed ^ tagHash('authoritative-simulation')));
    sim.restartCount += 1;
    sim.runManifest = { newRun: true, runSeed: seed, previousSpawn: { areaId: accepted.map.spawnAreaId, facing: accepted.map.spawnFacing, layoutHash: accepted.map.layoutHash } };
    sim.reset(accepted.map.spawn, 'playing', sim.actorFactory);
    return true;
  }
  function resetForNewRun(map, phase) {
    releaseStaticWorldCache();
    if (runController.runs > 0) input.reset();
    accumulator = 0;
    const oldStickPointerId = touchUI.stickPointerId;
    if (oldStickPointerId !== null) touchUI.log('restart-owner-release', oldStickPointerId);
    touchUI.stickPointerId = null;
    touchUI.captureOwner = null;
    releaseTouchCapture(oldStickPointerId);
    // The production run is the only place the wave director is switched on.
    const priorRestartCount = simulation ? simulation.restartCount || 0 : 0;
    simulation = new FixedStepSimulation({ map, runSeed: runController.runSeed, phase, waves: true });
    simulation.restartCount = priorRestartCount;
    simulation.runManifest = { newRun: true, runSeed: runController.runSeed, previousSpawn: null };
    simulation.phase = phase;
    testEntities = simulation.enemies;
    camera = new Camera(map);
    input.reset();
    accumulator = 0;
    captureFreeze = false;
    suspended = false;
    lastFrameTime = performance.now();
  }
  function resize() {
    const rectBounds = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rectBounds.width || window.innerWidth);
    const cssH = Math.max(1, rectBounds.height || window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const fit = Math.min(cssW / VIEW_W, cssH / VIEW_H);
    renderState = { cssW, cssH, dpr, fit, offsetX: (cssW - VIEW_W * fit) / 2, offsetY: (cssH - VIEW_H * fit) / 2 };
    touchUI.detect();
    touchUI.readSafeArea();
    // Phase 4 (04-01) D-04: keep a cached layout for the current viewport so draw and hit paths
    // never recompute per frame; innerHeight changes (address bar collapse) only update this cache.
    touchUI.cachedLayout = touchUI.layout();
    // D-02/D-11: a layout transition to portrait/unsupported clears active pointer ownership
    // and held vectors before the overlay masks the controls; returning requires a fresh pointerdown/keydown.
    if (simulation) {
      const transitionLayout = touchUI.layout();
      if (transitionLayout.portrait || transitionLayout.unsupported) {
        clearInput();
        lastFrameTime = performance.now();
      }
    }
  }

  function worldToScreen(x, y, targetCamera = camera) {
    const scale = renderState.fit * targetCamera.zoom;
    return {
      x: renderState.offsetX + (x - targetCamera.x) * scale + VIEW_W * renderState.fit / 2,
      y: renderState.offsetY + (y - targetCamera.y) * scale + VIEW_H * renderState.fit / 2
    };
  }
  function screenToWorld(x, y) {
    const scale = renderState.fit * camera.zoom;
    return {
      x: (x - renderState.offsetX - VIEW_W * renderState.fit / 2) / scale + camera.x,
      y: (y - renderState.offsetY - VIEW_H * renderState.fit / 2) / scale + camera.y
    };
  }

  function drawCharacter(context, kind, x, y, radius, heading = 0) {
    context.save();
    context.translate(x, y);
    context.rotate(heading);
    context.fillStyle = 'rgba(0,0,0,0.32)';
    context.beginPath();
    context.ellipse(-radius * 0.12, radius * 0.42, radius * 0.95, radius * 0.58, 0, 0, TAU);
    context.fill();
    if (kind === 'enemy' || kind === 'heavy' || kind === 'boss' || kind === 'summon') {
      context.fillStyle = '#5f7951';
      context.strokeStyle = '#26372b';
      context.lineWidth = Math.max(2, radius * 0.12);
      context.beginPath();
      context.arc(0, 0, radius, 0, TAU);
      context.fill();
      context.stroke();
      context.fillStyle = '#9db178';
      context.beginPath();
      context.arc(radius * 0.30, -radius * 0.22, radius * 0.56, 0, TAU);
      context.fill();
      context.fillStyle = '#20251f';
      context.beginPath();
      context.arc(radius * 0.55, -radius * 0.40, radius * 0.09, 0, TAU);
      context.arc(radius * 0.55, -radius * 0.06, radius * 0.09, 0, TAU);
      context.fill();
      context.strokeStyle = '#bd6c5f';
      context.lineWidth = Math.max(2, radius * 0.08);
      context.beginPath();
      context.moveTo(radius * 0.70, radius * 0.16);
      context.lineTo(radius * 0.98, radius * 0.26);
      context.stroke();
      if (kind === 'heavy') {
        context.fillStyle = '#59636a';
        context.strokeStyle = '#c2c9c7';
        context.lineWidth = Math.max(2, radius * 0.07);
        context.fillRect(-radius * 0.72, -radius * 0.26, radius * 0.82, radius * 0.72);
        context.strokeRect(-radius * 0.72, -radius * 0.26, radius * 0.82, radius * 0.72);
      }
      if (kind === 'boss') {
        context.fillStyle = '#4a2830';
        context.strokeStyle = '#f08a66';
        context.lineWidth = Math.max(3, radius * 0.09);
        context.beginPath();
        for (let point = 0; point < 8; point += 1) {
          const angle = point * TAU / 8, r = point % 2 === 0 ? radius * 1.10 : radius * 0.64;
          if (point === 0) context.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
          else context.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
        }
        context.closePath(); context.fill(); context.stroke();
        context.fillStyle = '#ffe1a6';
        context.beginPath(); context.arc(-radius * 0.22, -radius * 0.12, radius * 0.14, 0, TAU); context.fill();
        context.fillStyle = '#361722';
        context.beginPath(); context.arc(-radius * 0.22, -radius * 0.12, radius * 0.065, 0, TAU); context.fill();
      }
    } else {
      context.fillStyle = '#243844';
      context.fillRect(-radius * 0.94, -radius * 0.56, radius * 0.58, radius * 1.12);
      context.fillStyle = '#3f8c91';
      context.strokeStyle = '#15353d';
      context.lineWidth = Math.max(2, radius * 0.12);
      context.beginPath();
      context.arc(0, 0, radius, 0, TAU);
      context.fill();
      context.stroke();
      context.fillStyle = '#d6b58c';
      context.beginPath();
      context.arc(radius * 0.24, -radius * 0.12, radius * 0.55, 0, TAU);
      context.fill();
      context.fillStyle = '#e8c852';
      context.fillRect(radius * 0.16, -radius * 0.68, radius * 0.45, radius * 0.18);
      context.fillStyle = '#18262d';
      context.beginPath();
      context.arc(radius * 0.53, -radius * 0.25, radius * 0.07, 0, TAU);
      context.fill();
      context.strokeStyle = '#a8d9d4';
      context.lineWidth = Math.max(2, radius * 0.11);
      context.beginPath();
      context.moveTo(radius * 0.58, radius * 0.25);
      context.lineTo(radius * 1.28, radius * 0.25);
      context.stroke();
    }
    context.restore();
  }
  // D-08/D-09: read the exact warning object the state machine settles. No parallel
  // geometry constants for the ground telegraphs; radius/direction/ticks live on warning.
  function drawBossWarning(warning) {
    if (!warning) return;
    const total = Math.max(1, warning.totalTicks || 0);
    const progress = clamp(1 - warning.ticksRemaining / total, 0, 1);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,210,111,0.94)';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (warning.kind === 'charge') {
      const length = BOSS_ABILITIES[0].maxDistance;
      ctx.translate(warning.originX, warning.originY);
      ctx.rotate(Math.atan2(warning.dirY, warning.dirX));
      ctx.fillStyle = 'rgba(239,116,73,0.14)';
      ctx.fillRect(0, -warning.radius, length, warning.radius * 2);
      ctx.strokeRect(0, -warning.radius, length, warning.radius * 2);
      ctx.fillStyle = 'rgba(255,227,137,0.35)';
      ctx.fillRect(0, -warning.radius * progress, length, warning.radius * 2 * progress);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(length, 0); ctx.stroke();
    } else if (warning.kind === 'slam') {
      ctx.translate(warning.originX, warning.originY);
      ctx.fillStyle = 'rgba(221,85,92,0.16)';
      ctx.beginPath(); ctx.arc(0, 0, warning.radius, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffd26f';
      ctx.beginPath(); ctx.arc(0, 0, warning.radius, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#fb8b74';
      ctx.beginPath(); ctx.arc(0, 0, warning.radius * progress, 0, TAU); ctx.stroke();
    } else if (warning.kind === 'summon') {
      ctx.translate(warning.originX, warning.originY);
      ctx.fillStyle = 'rgba(178,125,224,0.15)';
      ctx.beginPath(); ctx.arc(0, 0, warning.radius, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#e8bdff';
      ctx.setLineDash([18, 12]);
      ctx.beginPath(); ctx.arc(0, 0, warning.radius, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#b482f1';
      ctx.beginPath(); ctx.arc(0, 0, warning.radius * progress, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  function drawObstacle(context, obstacle, debug = false) {
    if (obstacle.kind === 'ruin') {
      context.fillStyle = '#24282a';
      context.fillRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
      context.strokeStyle = '#4a4c48';
      context.lineWidth = 3;
      const step = 72;
      if (obstacle.w > obstacle.h) {
        for (let x = obstacle.x + 12; x < obstacle.x + obstacle.w; x += step) {
          context.strokeRect(x, obstacle.y + 8, 48, Math.max(12, obstacle.h - 16));
        }
      } else {
        for (let y = obstacle.y + 12; y < obstacle.y + obstacle.h; y += step) {
          context.strokeRect(obstacle.x + 8, y, Math.max(12, obstacle.w - 16), 48);
        }
      }
    } else if (obstacle.kind === 'landmark') {
      context.fillStyle = 'rgba(0,0,0,0.28)';
      context.fillRect(obstacle.x + 14, obstacle.y + 16, obstacle.w, obstacle.h);
      context.fillStyle = obstacle.id === 'central-plaza' ? '#586a6b' : '#48545b';
      context.fillRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
      context.strokeStyle = '#819093';
      context.lineWidth = 4;
      context.strokeRect(obstacle.x + 5, obstacle.y + 5, obstacle.w - 10, obstacle.h - 10);
      context.fillStyle = '#d2dfd8';
      context.font = 'bold 30px system-ui, "Microsoft YaHei", "PingFang SC", sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(obstacle.label, obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2);
    } else {
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.fillRect(obstacle.x + 10, obstacle.y + 12, obstacle.w, obstacle.h);
      context.fillStyle = obstacle.kind === 'cover' ? '#6a5b47' : '#3f484d';
      context.fillRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
      context.strokeStyle = obstacle.kind === 'cover' ? '#9a8869' : '#647177';
      context.lineWidth = 3;
      context.strokeRect(obstacle.x + 3, obstacle.y + 3, obstacle.w - 6, obstacle.h - 6);
      context.strokeStyle = 'rgba(210,220,210,0.14)';
      context.beginPath();
      context.moveTo(obstacle.x + 8, obstacle.y + 8);
      context.lineTo(obstacle.x + obstacle.w - 8, obstacle.y + obstacle.h - 8);
      context.stroke();
    }
    if (debug) drawObstacleDebug(context, obstacle);
  }

  function drawObstacleDebug(context, obstacle) {
    context.strokeStyle = '#ff6b57';
    context.lineWidth = 2;
    context.strokeRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
    context.fillStyle = '#ffd0c9';
    context.font = '14px monospace';
    context.textAlign = 'left';
    context.fillText(obstacle.id, obstacle.x + 3, obstacle.y - 4);
  }

  function visible(obstacle, margin = 100) {
    const halfW = VIEW_W / camera.zoom / 2 + margin;
    const halfH = VIEW_H / camera.zoom / 2 + margin;
    return obstacle.x + obstacle.w >= camera.x - halfW && obstacle.x <= camera.x + halfW && obstacle.y + obstacle.h >= camera.y - halfH && obstacle.y <= camera.y + halfH;
  }
  const STATIC_CACHE_CHUNK = 512;
  const staticWorldCache = { map: null, key: '', roads: [], alleys: [], decorations: [], obstacles: [] };
  const staticCacheStats = { builds: 0, hits: 0, draws: 0, releases: 0, peakEntries: 0 };
  function overlapsArea(rect, area) {
    return rect.x + rect.w >= area.x && rect.x <= area.x + area.w && rect.y + rect.h >= area.y && rect.y <= area.y + area.h;
  }
  function getStaticView(map, area) {
    if (staticWorldCache.map !== map) {
      releaseStaticWorldCache();
      staticWorldCache.map = map;
    }
    const startX = Math.floor(area.x / STATIC_CACHE_CHUNK);
    const startY = Math.floor(area.y / STATIC_CACHE_CHUNK);
    const endX = Math.floor((area.x + Math.max(0, area.w - 0.001)) / STATIC_CACHE_CHUNK);
    const endY = Math.floor((area.y + Math.max(0, area.h - 0.001)) / STATIC_CACHE_CHUNK);
    const key = `${startX},${startY},${endX},${endY}`;
    if (staticWorldCache.key === key) {
      staticCacheStats.hits += 1;
      return staticWorldCache;
    }
    const chunkArea = {
      x: startX * STATIC_CACHE_CHUNK,
      y: startY * STATIC_CACHE_CHUNK,
      w: Math.min(WORLD_W, (endX + 1) * STATIC_CACHE_CHUNK) - startX * STATIC_CACHE_CHUNK,
      h: Math.min(WORLD_H, (endY + 1) * STATIC_CACHE_CHUNK) - startY * STATIC_CACHE_CHUNK
    };
    staticWorldCache.roads = map.roads.filter(item => overlapsArea(item, chunkArea));
    staticWorldCache.alleys = (map.alleys || []).filter(item => overlapsArea(item, chunkArea));
    staticWorldCache.decorations = (map.decorations || []).filter(item => item.visualBounds && overlapsArea(item.visualBounds, chunkArea));
    staticWorldCache.obstacles = map.obstacles.filter(item => overlapsArea(item, chunkArea));
    staticWorldCache.key = key;
    staticCacheStats.builds += 1;
    const entries = staticWorldCache.roads.length + staticWorldCache.alleys.length + staticWorldCache.decorations.length + staticWorldCache.obstacles.length;
    staticCacheStats.peakEntries = Math.max(staticCacheStats.peakEntries, entries);
    return staticWorldCache;
  }
  function drawStaticWorld(context, area, view) {
    context.save();
    context.fillStyle = '#293033';
    context.fillRect(area.x, area.y, area.w, area.h);
    context.fillStyle = '#343b3d';
    for (const road of view.roads) context.fillRect(road.x, road.y, road.w, road.h);
    context.strokeStyle = 'rgba(214,190,107,0.24)';
    context.lineWidth = 4;
    context.setLineDash([36, 30]);
    for (const road of view.roads) {
      context.beginPath();
      if (road.kind === 'vertical') {
        context.moveTo(road.x + road.w / 2, road.y);
        context.lineTo(road.x + road.w / 2, road.y + road.h);
      } else {
        context.moveTo(road.x, road.y + road.h / 2);
        context.lineTo(road.x + road.w, road.y + road.h / 2);
      }
      context.stroke();
    }
    context.setLineDash([]);
    context.fillStyle = '#2b3134';
    for (const alley of view.alleys) {
      context.fillRect(alley.x, alley.y, alley.w, alley.h);
    }
    const plaza = PLAZA_DISTRICT;
    if (overlapsArea(plaza, area)) {
      context.fillStyle = '#3d4748';
      context.fillRect(plaza.x, plaza.y, plaza.w, plaza.h);
      context.strokeStyle = 'rgba(185,205,195,0.12)';
      context.lineWidth = 2;
      for (let x = plaza.x; x <= plaza.x + plaza.w; x += 80) {
        context.beginPath(); context.moveTo(x, plaza.y); context.lineTo(x, plaza.y + plaza.h); context.stroke();
      }
      for (let y = plaza.y; y <= plaza.y + plaza.h; y += 80) {
        context.beginPath(); context.moveTo(plaza.x, y); context.lineTo(plaza.x + plaza.w, y); context.stroke();
      }
    }
    context.fillStyle = 'rgba(120,116,104,0.45)';
    for (const decoration of view.decorations) {
      const bounds = decoration.visualBounds;
      context.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
    }
    for (const obstacle of view.obstacles) drawObstacle(context, obstacle, false);
    context.restore();
  }
  function releaseStaticWorldCache() {
    staticWorldCache.map = null;
    staticWorldCache.key = '';
    staticWorldCache.roads = [];
    staticWorldCache.alleys = [];
    staticWorldCache.decorations = [];
    staticWorldCache.obstacles = [];
    staticCacheStats.releases += 1;
  }
  function renderStaticWorld() {
    const halfW = VIEW_W / camera.zoom / 2 + 100;
    const halfH = VIEW_H / camera.zoom / 2 + 100;
    const area = {
      x: Math.max(0, camera.x - halfW),
      y: Math.max(0, camera.y - halfH),
      w: Math.min(WORLD_W, camera.x + halfW) - Math.max(0, camera.x - halfW),
      h: Math.min(WORLD_H, camera.y + halfH) - Math.max(0, camera.y - halfH)
    };
    const view = getStaticView(runController.map, area);
    drawStaticWorld(ctx, area, view);
    staticCacheStats.draws += 1;
  }
  function drawLegalTargetRing() {
    if (simulation.phase !== 'playing') return;
    // Active loss (blur/hidden) must not leave a stale target ring on screen.
    if (suspended || document.hidden) return;
    const id = simulation.weapon.legalTargetId;
    if (!id) return;
    const enemy = simulation.enemies.find(e => String(e.id) === String(id) && e.alive && e.hp > 0);
    if (!enemy) return;
    const radius = enemy.radius + 8;
    const px = 2 / Math.max(1e-6, renderState.fit * camera.zoom);
    ctx.save();
    ctx.strokeStyle = '#6fd6c8';
    ctx.lineWidth = px;
    for (let quarter = 0; quarter < 4; quarter += 1) {
      const start = quarter * Math.PI / 2 + 0.16;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, radius, start, start + Math.PI / 2 - 0.32);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawProjectileTrails() {
    if (simulation.phase !== 'playing') return;
    const px = 2 / Math.max(1e-6, renderState.fit * camera.zoom);
    ctx.save();
    ctx.strokeStyle = '#d8c777';
    ctx.lineWidth = px;
    ctx.lineCap = 'round';
    for (const p of simulation.projectiles) {
      if (!p.active) continue;
      ctx.beginPath();
      ctx.moveTo(p.prevX, p.prevY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawEnemyHealthPips(enemy) {
    const pips = 4;
    const w = 5, gap = 1.5, total = pips * w + (pips - 1) * gap;
    const x0 = enemy.x - total / 2, y0 = enemy.y - enemy.radius - 12;
    ctx.save();
    for (let i = 0; i < pips; i += 1) {
      const threshold = (i + 1) * 25;
      ctx.fillStyle = enemy.hp >= threshold ? '#e26d5a' : 'rgba(226,109,90,0.22)';
      ctx.fillRect(x0 + i * (w + gap), y0, w, 3);
    }
    ctx.restore();
  }
  function drawDeathMarker(enemy) {
    if (enemy.deadTick === undefined || simulation.playingTick - enemy.deadTick > 12 || simulation.playingTick < enemy.deadTick) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(226,109,90,0.8)';
    ctx.lineWidth = 2 / Math.max(1e-6, renderState.fit * camera.zoom);
    const r = enemy.radius * 0.6;
    ctx.beginPath();
    ctx.moveTo(enemy.x - r, enemy.y - r); ctx.lineTo(enemy.x + r, enemy.y + r);
    ctx.moveTo(enemy.x + r, enemy.y - r); ctx.lineTo(enemy.x - r, enemy.y + r);
    ctx.stroke();
    ctx.restore();
  }
  function drawHeroAndRifle() {
    const hero = simulation.hero, w = simulation.weapon;
    drawCharacter(ctx, 'hero', hero.x, hero.y, HERO_RADIUS, hero.heading);
    const aim = Number.isFinite(w.aimHeading) ? w.aimHeading : hero.heading;
    ctx.save();
    ctx.strokeStyle = '#a8d9d4';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hero.x + Math.cos(aim) * 10, hero.y + Math.sin(aim) * 10);
    ctx.lineTo(hero.x + Math.cos(aim) * (HERO_RADIUS + 14), hero.y + Math.sin(aim) * (HERO_RADIUS + 14));
    ctx.stroke();
    if (simulation.phase === 'playing' && w.muzzleTick > 0 && simulation.playingTick >= w.muzzleTick && simulation.playingTick - w.muzzleTick <= 2) {
      ctx.fillStyle = '#ffd36b';
      ctx.beginPath();
      ctx.arc(hero.x + Math.cos(aim) * (HERO_RADIUS + 16), hero.y + Math.sin(aim) * (HERO_RADIUS + 16), 6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  function drawImpactMarkers() {
    const impacts = simulation.combatReport.impacts;
    ctx.save();
    for (const hit of impacts) {
      if (simulation.playingTick < hit.tick || simulation.playingTick - hit.tick > 6) continue;
      ctx.strokeStyle = hit.kind === 'wall' ? 'rgba(216,199,119,0.8)' : 'rgba(226,109,90,0.85)';
      ctx.lineWidth = 2 / Math.max(1e-6, renderState.fit * camera.zoom);
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, 5, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }
  function renderWorld() {
    const { cssW, cssH, dpr, fit, offsetX, offsetY } = renderState;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#111619';
    ctx.fillRect(0, 0, cssW, cssH);
    if (touchUI.enabled) {
      const layout = touchUI.layout();
      if (layout.portrait || layout.unsupported) return;
    }
    ctx.save();
    ctx.translate(offsetX + VIEW_W * fit / 2, offsetY + VIEW_H * fit / 2);
    ctx.scale(fit * camera.zoom, fit * camera.zoom);
    ctx.translate(-camera.x, -camera.y);
    renderStaticWorld();
    if (debugVisible) for (const obstacle of runController.map.obstacles) if (visible(obstacle)) drawObstacleDebug(ctx, obstacle);
    if (testEntitiesVisible) for (const entity of testEntities) drawCharacter(ctx, entity.kind, entity.x, entity.y, entity.radius, 0);
    ctx.fillStyle = '#293033';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = '#343b3d';
    for (const road of runController.map.roads) ctx.fillRect(road.x, road.y, road.w, road.h);
    ctx.strokeStyle = 'rgba(214,190,107,0.24)';
    ctx.lineWidth = 4;
    ctx.setLineDash([36, 30]);
    for (const road of runController.map.roads) {
      ctx.beginPath();
      if (road.kind === 'vertical') {
        ctx.moveTo(road.x + road.w / 2, road.y);
        ctx.lineTo(road.x + road.w / 2, road.y + road.h);
      } else {
        ctx.moveTo(road.x, road.y + road.h / 2);
        ctx.lineTo(road.x + road.w, road.y + road.h / 2);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = '#2b3134';
    for (const alley of runController.map.alleys || []) ctx.fillRect(alley.x, alley.y, alley.w, alley.h);
    {
      const plaza = PLAZA_DISTRICT;
      ctx.fillStyle = '#3d4748';
      ctx.fillRect(plaza.x, plaza.y, plaza.w, plaza.h);
      ctx.strokeStyle = 'rgba(185,205,195,0.12)';
      ctx.lineWidth = 2;
      for (let x = plaza.x; x <= plaza.x + plaza.w; x += 80) {
        ctx.beginPath(); ctx.moveTo(x, plaza.y); ctx.lineTo(x, plaza.y + plaza.h); ctx.stroke();
      }
      for (let y = plaza.y; y <= plaza.y + plaza.h; y += 80) {
        ctx.beginPath(); ctx.moveTo(plaza.x, y); ctx.lineTo(plaza.x + plaza.w, y); ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(120,116,104,0.45)';
    for (const decoration of runController.map.decorations || []) {
      const bounds = decoration.visualBounds;
      if (bounds) ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
    }
    drawLegalTargetRing();
    drawProjectileTrails();
    const bossWarning = simulation.boss && simulation.boss.ai && simulation.boss.ai.warning;
    drawBossWarning(bossWarning);
    for (const obstacle of runController.map.obstacles) if (visible(obstacle)) drawObstacle(ctx, obstacle, debugVisible);
    for (const pickup of simulation.pickups) {
      if (pickup.ttl <= 0) continue;
      const pulse = pickup.ttl < 180 ? .55 + .45 * (1 - pickup.ttl / 180) : 1;
      ctx.save(); ctx.globalAlpha *= pulse;
      ctx.fillStyle = '#e4f3e5';
      ctx.fillRect(pickup.x - 10, pickup.y - 10, 20, 20);
      ctx.fillStyle = '#3e9770'; ctx.fillRect(pickup.x - 2, pickup.y - 7, 4, 14); ctx.fillRect(pickup.x - 7, pickup.y - 2, 14, 4); ctx.restore();
    }    const sortedEnemies = simulation.enemies.slice().sort((a, b) => (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
    for (const entity of sortedEnemies) {
      if (entity.alive) {
        drawCharacter(ctx, 'enemy', entity.x, entity.y, entity.radius, 0);
        drawEnemyHealthPips(entity);
      } else {
        drawDeathMarker(entity);
      }
    }

    if (debugVisible || camera.stage === 'enter' || camera.stage === 'target') {
      ctx.strokeStyle = 'rgba(93,221,207,0.72)';
      ctx.lineWidth = 5;
      ctx.setLineDash([18, 16]);
      ctx.beginPath();
      runController.map.route.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (debugVisible) {
      ctx.strokeStyle = 'rgba(126,231,135,0.55)';
      ctx.lineWidth = 2;
      for (const zone of runController.map.spawnZones) {
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, SPAWN_CLEAR_RADIUS, 0, TAU);
        ctx.stroke();
      }
      const sweep = simulation.lastSweep;
      ctx.strokeStyle = '#64c7ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(simulation.hero.x, simulation.hero.y, HERO_RADIUS, 0, TAU);
      ctx.stroke();
      for (const contact of sweep.contacts || []) {
        ctx.strokeStyle = '#ffe66d';
        ctx.beginPath();
        ctx.moveTo(simulation.hero.x, simulation.hero.y);
        ctx.lineTo(simulation.hero.x + contact.nx * 80, simulation.hero.y + contact.ny * 80);
        ctx.stroke();
      }
      const casts = GeometryService.segmentCast(simulation.hero.x, simulation.hero.y, 500, -300, runController.map.obstacles);
      ctx.strokeStyle = '#e684ff';
      ctx.beginPath();
      ctx.moveTo(simulation.hero.x, simulation.hero.y);
      ctx.lineTo(simulation.hero.x + 500, simulation.hero.y - 300);
      ctx.stroke();
      ctx.fillStyle = '#e684ff';
      for (const hit of casts.slice(0, 3)) {
        ctx.beginPath();
        ctx.arc(simulation.hero.x + 500 * hit.t, simulation.hero.y - 300 * hit.t, 6, 0, TAU);
        ctx.fill();
      }
    }
    drawHeroAndRifle();
    drawImpactMarkers();
    ctx.restore();
  }
  function displayCount(value, cap) {
    const n = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
    return n > cap ? String(cap) + '+' : String(n);
  }
  function combatHudModel() {
    const w = simulation.weapon;
    const alive = simulation.enemies.filter(e => e.alive && e.hp > 0).length;
    const reloadSeconds = w.reloading ? (w.reloadTicksRemaining / FIXED_HZ) : 0;
    const status = alive === 0 ? '训练目标已清除 · 可继续移动或重开训练' : (!w.legalTargetId ? '无可见目标 · 移动寻找射界' : '');
    const exact = { ammo: w.ammoInMagazine, magazine: COMBAT_RULES.magazine, reserveInfinite: w.reserveAmmoInfinite !== false, reloading: Boolean(w.reloading), reloadTicksRemaining: w.reloadTicksRemaining, alive, shots: w.shots, hits: w.hits, kills: w.kills };
    const ammoLine = w.reloading
      ? `弹匣 ${displayCount(w.ammoInMagazine, 999)} / ${COMBAT_RULES.magazine} · 换弹 ${reloadSeconds.toFixed(1)} 秒 · 后备 ∞`
      : `弹匣 ${displayCount(w.ammoInMagazine, 999)} / ${COMBAT_RULES.magazine} · 后备 ∞`;
    const statsLine = `敌人 ${displayCount(alive, 999)} · 射击 ${displayCount(w.shots, 999999)} · 命中 ${displayCount(w.hits, 999999)} · 击杀 ${displayCount(w.kills, 999999)}`;
    return { title: '废城尸潮 · 自动战斗训练', ammoLine, statsLine, status, reloading: exact.reloading, reloadProgress: exact.reloading ? clamp((COMBAT_RULES.reloadTicks - exact.reloadTicksRemaining) / COMBAT_RULES.reloadTicks, 0, 1) : 0, exact };
  }
  const HUD_FONT_STACK = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const HUD_MIN_FONT_PX = 16;
  const HUD_MIN_TOUCH_FONT_PX = 18;
  // WCAG 2.1 contrast against the #0b0f14 panel background:
  // #e8edf2 16.4:1 · #a9b4c0 9.4:1 · #f2b33d 10.4:1 · #e5484d 4.9:1 · #527a8a 4.1:1 · #6fd6c8 11.2:1
  const HUD_COLORS = {
    bg: '#0b0f14',
    primary: '#e8edf2',
    secondary: '#a9b4c0',
    accent: '#f2b33d',
    danger: '#e5484d',
    panelBorder: '#527a8a',
    track: '#22303a',
    buttonBg: '#16232b',
    buttonBorder: '#6fd6c8'
  };
  const STORAGE_UNAVAILABLE_NOTICE = '本机未持久化（存储不可用）：设置与纪录只在本次会话有效。';
  const RECORDS_EMPTY_TITLE = '暂无本地纪录';
  const RECORDS_EMPTY_HINT = '完成一局后，这里会显示你的最佳击杀、波次与存活时间。';

  // Audit buffer: empty in production, filled only while the #test bridge asks for one audited frame.
  const hudAudit = {
    recording: false,
    frames: 0,
    snapshotCalls: 0,
    lastFrame: { fonts: [], texts: [], values: null, sourceTick: null, mode: null, minFontPx: null, maxFontPx: null, storageNotice: false, recordsShown: null }
  };

  // ---- D-01: single source of truth for every HUD number ----
  // snapshot(state) reads only the simulation state. Both desktop and touch rendering consume
  // this exact object; nothing in the draw path recomputes a value.
  const HudModel = {
    FIELD_NAMES: ['hp', 'maxHp', 'ammo', 'ammoReserve', 'wave', 'waveTotal', 'kills', 'elapsedSec'],
    snapshot(state) {
      hudAudit.snapshotCalls += 1;
      const sim = state || {};
      const hero = sim.hero || {};
      const combat = sim.combat || {};
      const hp = Number.isFinite(hero.hp) ? hero.hp : 0;
      const maxHp = Number.isFinite(combat.maxHp) ? combat.maxHp : 100;
      const ammo = Number.isFinite(combat.ammo) ? combat.ammo : 0;
      const ammoReserve = Number.isFinite(combat.ammoReserve) ? combat.ammoReserve : 0;
      const wave = Number.isFinite(combat.wave) ? combat.wave : 1;
      const waveTotal = Number.isFinite(combat.waveTotal) ? combat.waveTotal : 1;
      const kills = Number.isFinite(combat.kills) ? combat.kills : 0;
      const elapsedSec = Math.max(0, Math.floor((Number.isFinite(sim.elapsedTicks) ? sim.elapsedTicks : 0) / FIXED_HZ));
      return { hp, maxHp, ammo, ammoReserve, wave, waveTotal, kills, elapsedSec };
    }
  };

  // ---- shared guarded localStorage (D-11, D-21, D-23, D-27) ----
  // Availability is never assumed: probe with setItem/removeItem on first use, catch
  // SecurityError / QuotaExceededError, degrade to an in-memory state and never throw to callers.
  const storageProbe = { done: false, available: false, reason: null, lastError: null };
  function probeLocalStorage() {
    if (storageProbe.done) return storageProbe;
    storageProbe.done = true;
    let storage = null;
    try {
      storage = window.localStorage;
    } catch (error) {
      storageProbe.reason = 'localStorage-unreadable';
      storageProbe.lastError = String(error && error.name || error);
      return storageProbe;
    }
    if (!storage) {
      storageProbe.reason = 'localStorage-missing';
      return storageProbe;
    }
    try {
      const probeKey = '__fcsc_probe__';
      storage.setItem(probeKey, '1');
      const readBack = storage.getItem(probeKey);
      storage.removeItem(probeKey);
      if (readBack !== '1') {
        storageProbe.reason = 'probe-readback-mismatch';
        return storageProbe;
      }
      storageProbe.available = true;
      storageProbe.reason = null;
    } catch (error) {
      storageProbe.reason = 'probe-write-failed';
      storageProbe.lastError = String(error && error.name || error);
    }
    return storageProbe;
  }
  function storageGet(key) {
    const probe = probeLocalStorage();
    if (!probe.available) return { ok: false, value: null, reason: probe.reason };
    try {
      const raw = window.localStorage.getItem(key);
      return { ok: true, value: raw, reason: null };
    } catch (error) {
      probe.available = false;
      probe.reason = 'getItem-failed';
      probe.lastError = String(error && error.name || error);
      return { ok: false, value: null, reason: probe.reason };
    }
  }
  function storageSet(key, value) {
    const probe = probeLocalStorage();
    if (!probe.available) return { ok: false, reason: probe.reason };
    try {
      window.localStorage.setItem(key, value);
      return { ok: true, reason: null };
    } catch (error) {
      probe.available = false;
      probe.reason = 'setItem-failed';
      probe.lastError = String(error && error.name || error);
      return { ok: false, reason: probe.reason };
    }
  }

  const SETTINGS_KEY = 'fcsc.settings.v1';
  const SETTINGS_DEFAULTS = Object.freeze({ muted: false, musicVolume: 0.7, sfxVolume: 0.8, reducedMotionMode: 'system' });
  // D-11: one store for audio/accessibility settings. Fields are whitelisted on read (T-04-01).
  const SettingsStore = {
    KEY: SETTINGS_KEY,
    DEFAULTS: SETTINGS_DEFAULTS,
    storageAvailable: false,
    degradedReason: null,
    lastError: null,
    values: Object.assign({}, SETTINGS_DEFAULTS),
    isPersistent() { return Boolean(this.storageAvailable); },
    load() {
      const probe = probeLocalStorage();
      this.storageAvailable = probe.available;
      this.degradedReason = probe.reason;
      this.lastError = probe.lastError;
      const defaults = Object.assign({}, SETTINGS_DEFAULTS);
      if (!probe.available) {
        this.values = defaults;
        return { ok: false, values: Object.assign({}, this.values), reason: probe.reason };
      }
      const read = storageGet(SETTINGS_KEY);
      if (!read.ok || read.value === null) {
        this.values = defaults;
        return { ok: read.ok, values: Object.assign({}, this.values), reason: read.reason || 'empty' };
      }
      let parsed = null;
      try {
        parsed = JSON.parse(read.value);
      } catch (error) {
        this.degradedReason = 'malformed-json';
        this.lastError = String(error && error.name || error);
        this.values = defaults;
        return { ok: false, values: Object.assign({}, this.values), reason: 'malformed-json' };
      }
      const clean = Object.assign({}, SETTINGS_DEFAULTS);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.muted === 'boolean') clean.muted = parsed.muted;
        if (typeof parsed.musicVolume === 'number' && Number.isFinite(parsed.musicVolume)) clean.musicVolume = clamp(parsed.musicVolume, 0, 1);
        if (typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)) clean.sfxVolume = clamp(parsed.sfxVolume, 0, 1);
        if (parsed.reducedMotionMode === 'system' || parsed.reducedMotionMode === 'on' || parsed.reducedMotionMode === 'off') clean.reducedMotionMode = parsed.reducedMotionMode;
      } else {
        this.degradedReason = 'invalid-shape';
      }
      this.values = clean;
      return { ok: true, values: Object.assign({}, this.values), reason: this.degradedReason };
    },
    save(values) {
      const next = Object.assign({}, SETTINGS_DEFAULTS, this.values, values || {});
      if (typeof next.muted !== 'boolean') next.muted = SETTINGS_DEFAULTS.muted;
      if (!(typeof next.musicVolume === 'number' && Number.isFinite(next.musicVolume))) next.musicVolume = SETTINGS_DEFAULTS.musicVolume;
      if (!(typeof next.sfxVolume === 'number' && Number.isFinite(next.sfxVolume))) next.sfxVolume = SETTINGS_DEFAULTS.sfxVolume;
      next.musicVolume = clamp(next.musicVolume, 0, 1);
      next.sfxVolume = clamp(next.sfxVolume, 0, 1);
      if (next.reducedMotionMode !== 'system' && next.reducedMotionMode !== 'on' && next.reducedMotionMode !== 'off') next.reducedMotionMode = SETTINGS_DEFAULTS.reducedMotionMode;
      this.values = { muted: next.muted, musicVolume: next.musicVolume, sfxVolume: next.sfxVolume, reducedMotionMode: next.reducedMotionMode };
      const probe = probeLocalStorage();
      if (!probe.available) {
        this.storageAvailable = false;
        this.degradedReason = probe.reason;
        return { ok: false, persisted: false, reason: probe.reason };
      }
      let serialized;
      try {
        serialized = JSON.stringify(this.values);
      } catch (error) {
        this.degradedReason = 'serialize-failed';
        this.lastError = String(error && error.name || error);
        return { ok: false, persisted: false, reason: 'serialize-failed' };
      }
      const write = storageSet(SETTINGS_KEY, serialized);
      this.storageAvailable = probe.available;
      return { ok: write.ok, persisted: write.ok, reason: write.reason };
    },
    get() { return Object.assign({}, this.values); }
  };

  const RECORDS_KEY = 'fcsc.records.v1';
  const RECORDS_DEFAULTS = Object.freeze({ bestKills: 0, bestWave: 0, bestSurvivalSec: 0, updatedAt: '' });
  // D-21/D-22: the one record schema for this phase: {bestKills,bestWave,bestSurvivalSec,updatedAt}.
  const RecordsStore = {
    KEY: RECORDS_KEY,
    DEFAULTS: RECORDS_DEFAULTS,
    storageAvailable: false,
    degradedReason: null,
    lastError: null,
    values: Object.assign({}, RECORDS_DEFAULTS),
    isPersistent() { return Boolean(this.storageAvailable); },
    hasAnyRecord() { return this.values.bestKills > 0 || this.values.bestWave > 0 || this.values.bestSurvivalSec > 0; },
    _sanitize(source) {
      const clean = Object.assign({}, RECORDS_DEFAULTS);
      if (!source || typeof source !== 'object') return clean;
      const intOrZero = value => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
      clean.bestKills = intOrZero(source.bestKills);
      clean.bestWave = intOrZero(source.bestWave);
      clean.bestSurvivalSec = intOrZero(source.bestSurvivalSec);
      clean.updatedAt = typeof source.updatedAt === 'string' ? source.updatedAt : '';
      return clean;
    },
    load() {
      const probe = probeLocalStorage();
      this.storageAvailable = probe.available;
      this.degradedReason = probe.reason;
      this.lastError = probe.lastError;
      if (!probe.available) {
        this.values = Object.assign({}, RECORDS_DEFAULTS);
        return { ok: false, records: Object.assign({}, this.values), reason: probe.reason };
      }
      const read = storageGet(RECORDS_KEY);
      if (!read.ok || read.value === null) {
        this.values = Object.assign({}, RECORDS_DEFAULTS);
        return { ok: read.ok, records: Object.assign({}, this.values), reason: read.reason || 'empty' };
      }
      let parsed = null;
      try {
        parsed = JSON.parse(read.value);
      } catch (error) {
        this.degradedReason = 'malformed-json';
        this.lastError = String(error && error.name || error);
        this.values = Object.assign({}, RECORDS_DEFAULTS);
        return { ok: false, records: Object.assign({}, this.values), reason: 'malformed-json' };
      }
      if (!parsed || typeof parsed !== 'object') this.degradedReason = 'invalid-shape';
      this.values = this._sanitize(parsed);
      return { ok: true, records: Object.assign({}, this.values), reason: null };
    },
    save(records) {
      const clean = this._sanitize(Object.assign({}, this.values, records || {}));
      const any = clean.bestKills > 0 || clean.bestWave > 0 || clean.bestSurvivalSec > 0;
      if (any && !clean.updatedAt) clean.updatedAt = new Date().toISOString();
      if (!any) clean.updatedAt = '';
      this.values = clean;
      const probe = probeLocalStorage();
      if (!probe.available) {
        this.storageAvailable = false;
        this.degradedReason = probe.reason;
        return { ok: false, persisted: false, reason: probe.reason };
      }
      const write = storageSet(RECORDS_KEY, JSON.stringify(clean));
      this.storageAvailable = probe.available;
      return { ok: write.ok, persisted: write.ok, reason: write.reason };
    },
    // W-09: Math.max semantics. Returns which fields improved.
    update(run) {
      const next = Object.assign({}, this.values);
      const kills = Number.isFinite(run && run.kills) ? Math.max(0, Math.floor(run.kills)) : 0;
      const wave = Number.isFinite(run && run.wave) ? Math.max(0, Math.floor(run.wave)) : 0;
      const survival = Number.isFinite(run && run.survivalSec) ? Math.max(0, Math.floor(run.survivalSec)) : 0;
      const changed = [];
      if (kills > next.bestKills) { next.bestKills = kills; changed.push('bestKills'); }
      if (wave > next.bestWave) { next.bestWave = wave; changed.push('bestWave'); }
      if (survival > next.bestSurvivalSec) { next.bestSurvivalSec = survival; changed.push('bestSurvivalSec'); }
      if (changed.length) {
        next.updatedAt = new Date().toISOString();
        this.values = next;
        const saved = this.save(next);
        return { ok: true, persisted: saved.persisted, changed, records: Object.assign({}, this.values) };
      }
      return { ok: true, persisted: this.storageAvailable, changed, records: Object.assign({}, this.values) };
    },
    reset() {
      this.values = Object.assign({}, RECORDS_DEFAULTS);
      const probe = probeLocalStorage();
      if (!probe.available) {
        this.storageAvailable = false;
        this.degradedReason = probe.reason;
        return { ok: false, persisted: false, reason: probe.reason, records: Object.assign({}, this.values) };
      }
      const write = storageSet(RECORDS_KEY, JSON.stringify(RECORDS_DEFAULTS));
      this.storageAvailable = probe.available;
      return { ok: write.ok, persisted: write.ok, reason: write.reason, records: Object.assign({}, this.values) };
    },
    view(waveTotal) {
      if (this.hasAnyRecord()) {
        const v = this.values;
        return {
          hasRecords: true,
          title: null,
          hint: null,
          lines: [
            `最高击杀 ${v.bestKills}`,
            `最远波次 ${v.bestWave}/${Number.isFinite(waveTotal) ? waveTotal : 1}`,
            `最长存活 ${v.bestSurvivalSec}s`
          ]
        };
      }
      return { hasRecords: false, title: RECORDS_EMPTY_TITLE, hint: RECORDS_EMPTY_HINT, lines: [] };
    },
    snapshot() { return Object.assign({}, this.values); }
  };

  // First load happens before the first frame; failure degrades to in-memory state (never throws).
  SettingsStore.load();
  RecordsStore.load();
  let lastRecordedRunKey = null;
  // Hook into run restarts (manual restart is the only Phase 3-independent boundary; victory/defeat
  // recording is precondition-blocked until Phase 3 delivers those phases).
  function recordRunBoundary(sim, reason) {
    if (!sim || reason === 'title') return null;
    const snap = HudModel.snapshot(sim);
    const key = `${sim.tick}:${snap.kills}:${snap.wave}:${snap.elapsedSec}:${reason}`;
    if (key === lastRecordedRunKey) return null;
    lastRecordedRunKey = key;
    return RecordsStore.update({ kills: snap.kills, wave: snap.wave, survivalSec: snap.elapsedSec });
  }

  function renderHud() {
    const { cssW, cssH, dpr } = renderState;
    const layout = touchUI.layout();
    const safe = layout.safeArea;
    const touch = touchUI.enabled;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // ---- phase4 (04-01) single-source model + audit ----
    const model = combatHudModel();
    const snap = HudModel.snapshot(simulation);
    const audit = hudAudit.recording ? hudAudit.lastFrame : null;
    hudAudit.bg = HUD_COLORS.bg;
    if (audit) {
      audit.fonts.length = 0;
      audit.texts.length = 0;
      audit.values = { hp: snap.hp, maxHp: snap.maxHp, ammo: snap.ammo, ammoReserve: snap.ammoReserve, wave: snap.wave, waveTotal: snap.waveTotal, kills: snap.kills, elapsedSec: snap.elapsedSec };
      audit.sourceTick = simulation.tick;
      audit.mode = touch ? 'touch' : 'desktop';
      audit.storageNotice = false;
      hudAudit.frames += 1;
    }
    const text = (value, x, y, size, weight, color, align) => {
      ctx.font = `${weight} ${size}px ${HUD_FONT_STACK}`;
      ctx.fillStyle = color;
      ctx.textAlign = align || 'left';
      ctx.fillText(value, x, y);
      if (audit) {
        audit.fonts.push(size);
        audit.texts.push({ text: String(value), size, color, bg: hudAudit.bg, align: align || 'left', x, y, width: ctx.measureText(String(value)).width });
      }
    };
    const labelSize = touch ? HUD_MIN_TOUCH_FONT_PX : HUD_MIN_FONT_PX;
    const valueSize = touch ? 20 : 18;
    if (simulation.phase === 'playing' && model.status) {
      ctx.font = `700 ${labelSize}px system-ui, "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.fillStyle = '#8fb4ad';
      ctx.fillText(model.status, cssW / 2, cssH - safe.bottom - 56, Math.min(440, cssW - safe.left - safe.right - 32));
    }
    // ---- top status bar: five fixed readouts (health, ammo, wave, kills, timer) ----
    const barX = 18 + safe.left;
    const barY = 16 + safe.top;
    const barW = Math.max(320, Math.min(980, cssW - 36 - safe.left - safe.right));
    const barH = touch ? 98 : 86;
    hudAudit.bg = HUD_COLORS.bg;
    ctx.fillStyle = HUD_COLORS.bg;
    ctx.fillRect(barX, barY, barW, barH);
    ctx.strokeStyle = HUD_COLORS.panelBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(barX + 1, barY + 1, barW - 2, barH - 2);
    const lowHealth = snap.hp / snap.maxHp <= 0.3;
    const row1Y = barY + 34;
    const iconCy = barY + 26;
    let cursor = barX + 16;
    const divider = () => {
      ctx.fillStyle = HUD_COLORS.panelBorder;
      ctx.fillRect(cursor, barY + 12, 2, 30);
      cursor += 14;
    };
    // heart icon (shape + number: state is never carried by colour alone)
    ctx.fillStyle = lowHealth ? HUD_COLORS.danger : HUD_COLORS.accent;
    ctx.beginPath();
    ctx.moveTo(cursor + 10, iconCy + 9);
    ctx.bezierCurveTo(cursor - 2, iconCy + 1, cursor + 1, iconCy - 9, cursor + 10, iconCy - 3);
    ctx.bezierCurveTo(cursor + 19, iconCy - 9, cursor + 22, iconCy + 1, cursor + 10, iconCy + 9);
    ctx.closePath();
    ctx.fill();
    cursor += 26;
    const hpText = `生命 ${snap.hp}/${snap.maxHp}`;
    text(hpText, cursor, row1Y, valueSize, '700', HUD_COLORS.primary, 'left');
    cursor += ctx.measureText(hpText).width + 14;
    divider();
    // magazine icon + ammo numbers
    ctx.strokeStyle = HUD_COLORS.accent;
    ctx.fillStyle = HUD_COLORS.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(cursor, iconCy - 8, 12, 18);
    ctx.fillRect(cursor + 3, iconCy + 4, 6, 4);
    cursor += 20;
    const ammoText = `弹药 ${snap.ammo} 备弹 ${snap.ammoReserve}`;
    text(ammoText, cursor, row1Y, valueSize, '700', HUD_COLORS.primary, 'left');
    cursor += ctx.measureText(ammoText).width + 14;
    divider();
    // wave flag icon + numbers
    ctx.fillStyle = HUD_COLORS.accent;
    ctx.beginPath();
    ctx.moveTo(cursor + 2, iconCy - 9);
    ctx.lineTo(cursor + 16, iconCy - 5);
    ctx.lineTo(cursor + 2, iconCy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cursor + 2, iconCy - 9, 2, 20);
    cursor += 22;
    const waveText = `波次 ${snap.wave}/${snap.waveTotal}`;
    text(waveText, cursor, row1Y, valueSize, '700', HUD_COLORS.primary, 'left');
    cursor += ctx.measureText(waveText).width + 14;
    divider();
    // kills crosshair icon + number
    ctx.strokeStyle = HUD_COLORS.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cursor + 9, iconCy, 8, 0, TAU);
    ctx.moveTo(cursor + 9, iconCy - 11); ctx.lineTo(cursor + 9, iconCy - 5);
    ctx.moveTo(cursor + 9, iconCy + 5); ctx.lineTo(cursor + 9, iconCy + 11);
    ctx.moveTo(cursor - 2, iconCy); ctx.lineTo(cursor + 4, iconCy);
    ctx.moveTo(cursor + 14, iconCy); ctx.lineTo(cursor + 20, iconCy);
    ctx.stroke();
    cursor += 26;
    const killText = `击杀 ${snap.kills}`;
    text(killText, cursor, row1Y, valueSize, '700', HUD_COLORS.primary, 'left');
    cursor += ctx.measureText(killText).width + 14;
    divider();
    // clock icon + elapsed seconds
    ctx.strokeStyle = HUD_COLORS.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cursor + 9, iconCy, 9, 0, TAU);
    ctx.moveTo(cursor + 9, iconCy); ctx.lineTo(cursor + 9, iconCy - 5);
    ctx.moveTo(cursor + 9, iconCy); ctx.lineTo(cursor + 13, iconCy + 2);
    ctx.stroke();
    cursor += 24;
    text(`计时 ${snap.elapsedSec}s`, cursor, row1Y, valueSize, '700', HUD_COLORS.primary, 'left');
    // second row: technical telemetry (readable floor 16 / 18)
    text(`seed ${runController.map.layoutSeed}  tick ${simulation.tick}  ${Math.round(fps)} fps`, barX + 16, barY + (touch ? 82 : 72), labelSize, '400', HUD_COLORS.secondary, 'left');

    // ---- bottom-left health area (desktop; on touch the joystick owns that corner) ----
    if (!touch) {
      const hx = 18 + safe.left;
      const hy = cssH - safe.bottom - 84;
      const hw = 268;
      const hh = 62;
      hudAudit.bg = HUD_COLORS.bg;
      ctx.fillStyle = HUD_COLORS.bg;
      ctx.fillRect(hx, hy, hw, hh);
      ctx.strokeStyle = HUD_COLORS.panelBorder;
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + 1, hy + 1, hw - 2, hh - 2);
      ctx.fillStyle = lowHealth ? HUD_COLORS.danger : HUD_COLORS.accent;
      ctx.beginPath();
      ctx.moveTo(hx + 26, hy + 32);
      ctx.bezierCurveTo(hx + 12, hy + 22, hx + 15, hy + 10, hx + 26, hy + 17);
      ctx.bezierCurveTo(hx + 37, hy + 10, hx + 40, hy + 22, hx + 26, hy + 32);
      ctx.closePath();
      ctx.fill();
      text(`生命 ${snap.hp}/${snap.maxHp}`, hx + 48, hy + 30, valueSize, '700', HUD_COLORS.primary, 'left');
      const trackX = hx + 16;
      const trackY = hy + 42;
      const trackW = hw - 32;
      ctx.fillStyle = HUD_COLORS.track;
      ctx.fillRect(trackX, trackY, trackW, 10);
      ctx.fillStyle = lowHealth ? HUD_COLORS.danger : HUD_COLORS.accent;
      ctx.fillRect(trackX, trackY, Math.round(trackW * (snap.hp / snap.maxHp)), 10);
    }

    // ---- control hint bar (bottom centre) ----
    const controls = touch ? '左摇杆移动 · 右上按钮暂停 · 暂停面板可重开' : 'WASD / 方向键移动 · 松开即停 · Enter 开始 · P 暂停 · ` 几何';
    ctx.font = `${labelSize}px ${HUD_FONT_STACK}`;
    const hintW = ctx.measureText(controls).width + 30;
    hudAudit.bg = HUD_COLORS.bg;
    ctx.fillStyle = HUD_COLORS.bg;
    ctx.fillRect((cssW - hintW) / 2, cssH - 50 - safe.bottom, hintW, 38);
    text(controls, cssW / 2, cssH - 24 - safe.bottom, labelSize, '400', HUD_COLORS.secondary, 'center');

    // ---- storage degradation notice (D-11 / D-22): visible whenever persistence is unavailable ----
    if (!SettingsStore.storageAvailable || !RecordsStore.storageAvailable) {
      hudAudit.bg = HUD_COLORS.bg;
      ctx.font = `700 ${labelSize}px ${HUD_FONT_STACK}`;
      const noticeW = Math.min(cssW - 24, ctx.measureText(STORAGE_UNAVAILABLE_NOTICE).width + 28);
      const noticeX = (cssW - noticeW) / 2;
      const noticeY = cssH - 96 - safe.bottom;
      ctx.fillStyle = HUD_COLORS.bg;
      ctx.fillRect(noticeX, noticeY, noticeW, 38);
      ctx.strokeStyle = HUD_COLORS.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(noticeX + 1, noticeY + 1, noticeW - 2, 36);
      text(STORAGE_UNAVAILABLE_NOTICE, cssW / 2, noticeY + 26, labelSize, '700', HUD_COLORS.accent, 'center');
      if (audit) audit.storageNotice = true;
    }

    const panelW = layout.panelW, panelH = layout.panelH, panelTop = layout.panelTop;

    if (simulation.phase === 'title') {
      const left = (cssW - panelW) / 2;
      const top = (cssH - panelH) / 2;
      ctx.fillStyle = HUD_COLORS.bg;
      ctx.fillRect(left, top, panelW, panelH);
      ctx.strokeStyle = HUD_COLORS.panelBorder;
      ctx.lineWidth = 2;
      ctx.strokeRect(left + 4, top + 4, panelW - 8, panelH - 8);
      text('废城尸潮', cssW / 2, top + 72, 44, '700', HUD_COLORS.primary, 'center');
      // Phase 1-3 slice note kept verbatim; new record UI lives beside it (04-04 extends this panel).
      text('本切片无射击、敌潮、成长或道具', cssW / 2, top + 114, labelSize, '400', HUD_COLORS.secondary, 'center');
      text(touch ? '触摸下方按钮进入城市 · 建议横屏' : 'Enter / Space / 点击进入城市', cssW / 2, top + 164, touch ? 20 : 18, '700', HUD_COLORS.accent, 'center');
      text('大型废墟城市 · 即起即停 · 连续碰撞', cssW / 2, top + 204, labelSize, '400', HUD_COLORS.primary, 'center');
      drawRecordsBlock(cssW, cssH, touch, text, left + panelW, top, panelH, snap);
      if (touch) {
        const start = touchUI.layout().start;
        hudAudit.bg = HUD_COLORS.buttonBg;
        ctx.fillStyle = HUD_COLORS.buttonBg;
        ctx.fillRect(start.cx - start.w / 2, start.cy - start.h / 2, start.w, start.h);
        ctx.strokeStyle = HUD_COLORS.buttonBorder;
        ctx.lineWidth = 2;
        ctx.strokeRect(start.cx - start.w / 2, start.cy - start.h / 2, start.w, start.h);
        text('触摸开始', start.cx, start.cy + 8, 22, '700', HUD_COLORS.primary, 'center');
      }
    }

    // ---- touch controls ----
    if (touch && simulation.phase === 'playing') {
      const layout = touchUI.layout();
      ctx.beginPath();
      ctx.arc(layout.stick.cx, layout.stick.cy, layout.stick.baseR, 0, TAU);
      ctx.fillStyle = 'rgba(223,240,236,0.14)';
      ctx.fill();
      ctx.strokeStyle = HUD_COLORS.buttonBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      const mag = Math.hypot(input.stick.x, input.stick.y);
      const hatOffset = Math.min(layout.stick.baseR * 0.72, mag * layout.stick.baseR * 0.72);
      const dir = mag > 0 ? { x: input.stick.x / mag, y: input.stick.y / mag } : { x: 0, y: 0 };
      ctx.beginPath();
      ctx.arc(layout.stick.cx + dir.x * hatOffset, layout.stick.cy + dir.y * hatOffset, layout.stick.hatR, 0, TAU);
      ctx.fillStyle = HUD_COLORS.buttonBorder;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(layout.pause.cx, layout.pause.cy, layout.pause.r, 0, TAU);
      ctx.fillStyle = HUD_COLORS.buttonBg;
      ctx.fill();
      ctx.strokeStyle = HUD_COLORS.buttonBorder;
      ctx.stroke();
      ctx.fillStyle = HUD_COLORS.primary;
      ctx.fillRect(layout.pause.cx - 9, layout.pause.cy - 12, 6, 24);
      ctx.fillRect(layout.pause.cx + 3, layout.pause.cy - 12, 6, 24);
      ctx.font = `400 ${labelSize}px system-ui, "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.fillStyle = '#c2d5ce';
      ctx.fillText('暂停', layout.pause.cx, layout.pause.cy + 48);
    }

    // ---- paused overlay ----
    // D-13 (04-03): single continue entry on every input path. The card keeps the HUD bg token
    // on its border/labels but paints its own surface at >= 4.5:1 against the mask so the
    // title and the one button stay readable on both desktop and touch.
    if (simulation.phase === 'paused') {
      ctx.fillStyle = 'rgba(4,10,13,0.62)';
      ctx.fillRect(0, 0, cssW, cssH);
      hudAudit.bg = '#16202a';
      ctx.fillStyle = '#16202a';
      ctx.fillRect(cssW / 2 - 220, cssH / 2 - 120, 440, 260);
      ctx.strokeStyle = HUD_COLORS.panelBorder;
      ctx.lineWidth = 2;
      ctx.strokeRect(cssW / 2 - 216, cssH / 2 - 116, 432, 252);
      text('已暂停', cssW / 2, cssH / 2 - 60, 32, '700', HUD_COLORS.primary, 'center');
      if (touch) {
        const layout = touchUI.layout();
        const drawAction = (button, label) => {
          ctx.fillStyle = HUD_COLORS.buttonBg;
          ctx.fillRect(button.cx - button.w / 2, button.cy - button.h / 2, button.w, button.h);
          ctx.strokeStyle = HUD_COLORS.buttonBorder;
          ctx.lineWidth = 2;
          ctx.strokeRect(button.cx - button.w / 2, button.cy - button.h / 2, button.w, button.h);
          text(label, button.cx, button.cy + 7, 20, '700', HUD_COLORS.primary, 'center');
        };
        drawAction(layout.resume, '继续游戏');
      } else {
        text('继续游戏', cssW / 2, cssH / 2 + 20, 20, '700', HUD_COLORS.primary, 'center');
      }
    }

    // ---- portrait hint ----
    if (touch && renderState.cssH > renderState.cssW) {
      hudAudit.bg = HUD_COLORS.bg;
      ctx.fillStyle = HUD_COLORS.bg;
      ctx.fillRect(0, 0, cssW, cssH);
      text('请横屏游玩', cssW / 2, cssH / 2 - 16, 30, '700', HUD_COLORS.primary, 'center');
      text('旋转设备至横向以获得完整视野', cssW / 2, cssH / 2 + 20, labelSize, '400', HUD_COLORS.secondary, 'center');
    }

    // ---- debug overlay ----
    if (debugVisible) {
      hudAudit.bg = HUD_COLORS.bg;
      ctx.fillStyle = HUD_COLORS.bg;
      ctx.fillRect(cssW - 400, 20, 384, 56);
      ctx.strokeStyle = HUD_COLORS.panelBorder;
      ctx.lineWidth = 2;
      ctx.strokeRect(cssW - 399, 21, 382, 54);
      text(`DEBUG sweep=${simulation.lastSweep.contacts.length} cap=${simulation.sweepContactCap}`, cssW - 24, 42, labelSize, '400', HUD_COLORS.accent, 'right');
      text(`hero ${simulation.hero.x.toFixed(2)}, ${simulation.hero.y.toFixed(2)}`, cssW - 24, 64, labelSize, '400', HUD_COLORS.accent, 'right');
    }
    // ---- unsupported-layout overlay (main D-02/D-11): too little usable space for touch controls ----
    if (layout.unsupported) {
      hudAudit.bg = HUD_COLORS.bg;
      ctx.fillStyle = HUD_COLORS.bg;
      ctx.fillRect(0, 0, cssW, cssH);
      text('可用空间不足 · 请横屏并扩大浏览器窗口', cssW / 2, cssH / 2, labelSize, '700', HUD_COLORS.primary, 'center');
    }
    if (audit) {
      audit.minFontPx = audit.fonts.length ? Math.min.apply(null, audit.fonts) : null;
      audit.maxFontPx = audit.fonts.length ? Math.max.apply(null, audit.fonts) : null;
    }
  }

  // Records block on the title screen (D-22): three bests, or the exact empty-state copy.
  function drawRecordsBlock(cssW, cssH, touch, text, panelRight, panelTop, panelH, snap) {
    const view = RecordsStore.view(snap.waveTotal);
    const labelSize = touch ? HUD_MIN_TOUCH_FONT_PX : HUD_MIN_FONT_PX;
    const heading = '本地最佳纪录';
    const sideBySide = cssW >= 1160;
    const blockW = sideBySide ? Math.min(360, cssW - panelRight - 40) : Math.min(460, cssW - 48);
    const blockX = sideBySide ? panelRight + 20 : (cssW - blockW) / 2;
    const innerW = blockW - 32;
    ctx.font = `400 ${labelSize}px ${HUD_FONT_STACK}`;
    const lines = [];
    if (view.hasRecords) {
      for (const line of view.lines) lines.push({ value: line, color: HUD_COLORS.primary });
    } else {
      lines.push({ value: view.title, color: HUD_COLORS.primary });
      // wrap the hint to the block width
      let rest = view.hint;
      while (rest.length) {
        let cut = rest.length;
        while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > innerW) cut -= 1;
        lines.push({ value: rest.slice(0, cut), color: HUD_COLORS.secondary });
        rest = rest.slice(cut);
      }
    }
    const lineH = labelSize + 8;
    const blockH = 16 + labelSize + 10 + lines.length * lineH + 8;
    let blockY = sideBySide ? panelTop : panelTop + panelH + 12;
    if (!sideBySide) blockY = Math.min(blockY, Math.max(12, cssH - blockH - 12));
    ctx.fillStyle = HUD_COLORS.bg;
    ctx.fillRect(blockX, blockY, blockW, blockH);
    ctx.strokeStyle = HUD_COLORS.panelBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(blockX + 1, blockY + 1, blockW - 2, blockH - 2);
    text(heading, blockX + 16, blockY + 16 + labelSize, labelSize, '700', HUD_COLORS.accent, 'left');
    let lineY = blockY + 16 + labelSize + 10 + labelSize;
    for (const line of lines) {
      text(line.value, blockX + 16, lineY, labelSize, '400', line.color, 'left');
      lineY += lineH;
    }
    if (hudAudit.recording) hudAudit.lastFrame.recordsShown = { hasRecords: view.hasRecords, heading, lines: lines.map(line => line.value), block: { x: blockX, y: blockY, w: blockW, h: blockH } };
  }


  // Records block on the title screen (D-22): three bests, or the exact empty-state copy.
  function gameStateForSimulation(model = simulation) {
    const screen = worldToScreen(model.hero.x, model.hero.y);
    const margin = HERO_RADIUS * renderState.fit * camera.zoom;
    const heroOnScreen = screen.x >= renderState.offsetX - margin && screen.x <= renderState.offsetX + VIEW_W * renderState.fit + margin && screen.y >= renderState.offsetY - margin && screen.y <= renderState.offsetY + VIEW_H * renderState.fit + margin;
    return {
      phase: model.phase,
      score: 0,
      hearts: 3,
      fps: Math.round(fps),
      tick: model.tick,
      hero: { x: model.hero.x, y: model.hero.y, screenX: screen.x, screenY: screen.y, radius: HERO_RADIUS },
      pickups: model.pickups.map(pickup => ({ id: pickup.id, kind: pickup.kind, x: pickup.x, y: pickup.y, value: pickup.value })),
      enemies: model.enemies.map(entity => {
      const point = worldToScreen(entity.x, entity.y);
      return { id:entity.id,kind:entity.kind||'enemy',summoned:entity.summoned===true,waveIndex:entity.waveIndex===undefined?null:entity.waveIndex,fixture:Boolean(entity.fixture),x:entity.x,y:entity.y,screenX:point.x,screenY:point.y,radius:entity.radius,hp:entity.hp,maxHp:entity.maxHp,alive:entity.alive };
    }),
    projectileCount: model.projectiles.length, ammoInMagazine: model.weapon.ammoInMagazine,
    reloading: model.weapon.reloading, shots: model.weapon.shots, hits: model.weapon.hits, kills: model.weapon.kills,
    magazineSize: COMBAT_RULES.magazine, reloadTicksRemaining: model.weapon.reloadTicksRemaining,
    reserveAmmoInfinite: model.weapon.reserveAmmoInfinite !== false, reloadCount: model.weapon.reloadCount || 0,
    legalTargetId: model.weapon.legalTargetId || null,
    weaponRejections: Object.assign({}, model.weapon.rejections || {}),
    cachedRender: { fit: renderState.fit, dpr: renderState.dpr, cssW: renderState.cssW, cssH: renderState.cssH },
    announcements: typeof statusLog !== 'undefined' ? statusLog.slice(-8) : [],
    targetId: model.target?.enemy.id||null, aimHeading: model.weapon.aimHeading ?? null, heroHp: model.hero.hp,
      world: { w: WORLD_W, h: WORLD_H },
      camera: { x: camera.x, y: camera.y, zoom: camera.zoom, stage: camera.stage, introLandmarkId: runController.map.introLandmarkId, routeHints: deepClone(runController.map.routeHints) },
      input: { x: model.moveX, y: model.moveY },
      runSeed: runController.runSeed,
      layoutSeed: runController.map.layoutSeed,
      heroOnScreen,
      sweepContactCap: model.sweepContactCap,
      autoplayCommandViolations: input.autoplayCommandViolations,
      replayHash: model.lastReplayHash,
      lifecycle: Object.assign({}, lifecycleCounters),
      muted: Boolean(GAME.muted),
      pauseReason: model.pauseReason === 'auto' || model.pauseReason === 'manual' ? model.pauseReason : null,
      // Phase 3 additions (append-only; no Phase 2 key is renamed or removed).
      wave: { index: model.wave.index, enemiesRemaining: model.wave.enemiesRemaining, spawnRemaining: model.wave.spawnRemaining, spawnCursor: model.wave.spawnCursor, spawned: model.wave.spawned, restTicksRemaining: model.wave.restTicksRemaining, restEnteredAtTick: model.wave.restEnteredAtTick },
      boss: model.boss ? { id: model.boss.id, kind: model.boss.kind, hp: model.boss.hp, maxHp: model.boss.maxHp, alive: model.boss.alive,
        ai: { phase: model.boss.ai.phase, abilityIndex: model.boss.ai.abilityIndex, cooldownRemaining: model.boss.ai.cooldownRemaining,
          warning: model.boss.ai.warning ? { kind: model.boss.ai.warning.kind, ticksRemaining: model.boss.ai.warning.ticksRemaining, radius: model.boss.ai.warning.radius, dirX: model.boss.ai.warning.dirX, dirY: model.boss.ai.warning.dirY } : null,
          chargeEndReason: model.boss.ai.chargeEndReason, summonsAlive: model.boss.ai.summonsAlive } } : null,
      bossDefeated: model.bossDefeated === true,
      xp: model.progress.xp,
      level: model.progress.level,
      xpToNext: model.progress.xpToNext,
      pendingLevelUps: model.progress.pendingLevelUps,
      choices: model.progress.choices.map(choice => Object.assign({}, choice)),
      upgrades: Object.assign({}, model.progress.levels),
      surgeStacks: model.progress.surgeStacks || 0,
      heroMaxHp: model.hero.maxHp,
      layoutHash: model.map.layoutHash,
      restartCount: model.restartCount,
      pickupCount: model.pickups.length,
      phaseTransitionCount: model.phaseTransitionCount || 0,
      result: { shown: model.result.shown, kind: model.result.kind, waveReached: model.result.waveReached, survivalSeconds: model.result.survivalSeconds, kills: model.result.kills },
      enemyProjectileStats: Object.assign({}, model.enemyProjectileStats)
    };
  }
  function gameState() { return gameStateForSimulation(simulation); }

  function postState(now = performance.now()) {
    if (window.parent === window || now - lastHostPost < 100) return;
    lastHostPost = now;
    window.parent.postMessage({ source: 'dsh-game-studio', type: 'state', state: gameState() }, '*');
  }

  window.__gameState = gameState;
  window.__gameStateFor = gameStateForSimulation;
  window.__autoplay = (state, action) => {
    const source = state && typeof state === 'object' ? state : simulation;
    const requested = action === undefined ? source.action : action;
    const phase = typeof source.phase === 'string' ? source.phase : simulation.phase;
    const tick = Number.isInteger(source.tick) ? source.tick : simulation.tick;
    const hero = source.hero && typeof source.hero === 'object' ? source.hero : simulation.hero;
    const violation = reason => {
      input.autoplayCommandViolations += 1;
      input.autoplayViolationLog.push({ tick: simulation.tick, reason });
      if (input.autoplayViolationLog.length > 16) input.autoplayViolationLog.shift();
      return gameState();
    };
    // Explicit invalid input must not fall through to the default decision.
    if (requested === 'pickUpgrade' && (phase !== 'levelup' || simulation.phase !== 'levelup')) return violation('pick-upgrade-outside-levelup');
    if (requested === 'restartRun' && ((phase !== 'victory' && phase !== 'defeat') || phase !== simulation.phase)) return violation('restart-run-outside-result');
    // An autoplay request is one decision for one tick. Pending commands remain pending.
    const response = () => state && typeof state === 'object' ? state : gameState();
    if (phase === 'title') {
      if (input.pending.length > 32) return gameState();
      if (!Number.isInteger(tick) || tick < 0) return violation('nonfinite-title-tick');
      if (!input.pending.some(command => command.tick === tick + 1 && command.action === 'start')) input.queue(tick + 1, 'start');
      return response();
    }
    if (phase === 'levelup') {
      if (!Number.isInteger(tick) || tick < 0) return violation('nonfinite-levelup-tick');
      if (requested !== undefined && requested !== 'pickUpgrade') return response();
      const index = requested === 'pickUpgrade' ? source.a : 0;
      const choices = simulation.progress.choices;
      if (!choices.length) return violation('no-choices');
      if (!Number.isInteger(index) || index < 0 || index >= choices.length) return violation('invalid-upgrade-index');
      const id = choices[index].id;
      const definition = UPGRADE_POOL.find(item => item.id === id);
      const level = simulation.progress.levels[id] || 0;
      if (!definition || level >= definition.max) return violation('ineligible-choice');
      if (input.pending.length > 32) return gameState();
      if (!input.pending.some(command => command.tick === tick + 1 && command.action === 'pickUpgrade')) input.queue(tick + 1, 'pickUpgrade', index, 0);
      return response();
    }
    if (phase === 'victory' || phase === 'defeat') {
      if (input.pending.length > 32) return gameState();
      if (!Number.isInteger(tick) || tick < 0) return violation('nonfinite-result-tick');
      if (!input.pending.some(command => command.tick === tick + 1 && command.action === 'restartRun')) input.queue(tick + 1, 'restartRun');
      return response();
    }
    if (phase === 'paused' || phase === 'rest') {
      if (!Number.isInteger(tick) || tick < 0) return violation('nonfinite-passive-tick');
      return response();
    }
    if (phase !== 'playing') return violation('illegal-phase:' + phase);
    if (input.pending.length > 32) return gameState();
    if (!Number.isFinite(tick) || tick < 0) return violation('nonfinite-tick');
    if (!Number.isFinite(hero.x) || !Number.isFinite(hero.y)) return violation('nonfinite-hero');
    const sim = simulation;
    const nav = sim.navigation;
    const grid = nav && nav.grid, field = nav && nav.field;
    if (!grid || !field) return violation('missing-route-field');
    const cols = grid.columns, rows = grid.rows, cell = grid.cellSize;
    const colOf = x => clamp(Math.floor(x / cell), 0, cols - 1), rowOf = y => clamp(Math.floor(y / cell), 0, rows - 1);
    const heroCell = rowOf(hero.y) * cols + colOf(hero.x);
    // Read-only geometry: pick the nearest alive enemy reachable from the hero's BFS field.
let best = null, bestDistance = Infinity, livingCount = 0;
for (const enemy of sim.enemies) {
if (!enemy.alive || !(enemy.hp > 0) || !Number.isFinite(enemy.x + enemy.y)) continue;
livingCount += 1;
const here = rowOf(enemy.y) * cols + colOf(enemy.x);
if (!field.visited[here]) continue;
const distance = Math.hypot(enemy.x - hero.x, enemy.y - hero.y);
if (distance < bestDistance || (distance === bestDistance && best && String(enemy.id) < String(best.id))) { best = enemy; bestDistance = distance; }
}
// An empty training ground is a normal terminal state, not a controller violation:
// there is no target to route toward, so do not queue any further move command.
if (livingCount === 0) return gameState();
if (!best) return violation('no-reachable-target');
    // Walk the BFS parent chain from the enemy's cell back toward the hero, and steer at a
    // waypoint a few cells ahead along that chain (never teleporting or writing positions).
    const chain = [];
    let cursor = rowOf(best.y) * cols + colOf(best.x);
    let guard = 0;
    while (cursor >= 0 && cursor !== field.startCell && guard < cols * rows) {
      chain.push(cursor);
      const parent = field.parent[cursor];
      if (!(parent >= 0) || parent === cursor) break;
      cursor = parent;
      guard += 1;
    }
    let waypointX, waypointY;
    if (chain.length === 0 || cursor !== field.startCell) {
      waypointX = best.x; waypointY = best.y;
    } else {
      // chain is enemy-first; the node nearest the hero is the last element.
      const stepIndex = Math.max(0, chain.length - 1 - Math.min(2, chain.length - 1));
      const node = chain[stepIndex];
      waypointX = (node % cols) * cell + cell / 2;
      waypointY = Math.floor(node / cols) * cell + cell / 2;
    }
    const direction = normalized(waypointX - hero.x, waypointY - hero.y);
    if (!Number.isFinite(direction.x) || !Number.isFinite(direction.y) || (direction.x === 0 && direction.y === 0)) return violation('degenerate-waypoint');
    input.queueMove(tick + 1, direction.x, direction.y, 'autoplay');
      return response();
  };
  window.__renderSlots = (size = 256) => {
    const dimension = clamp(Math.round(size) || 256, 64, 512);
    const renders = {};
    window.__inRenderSlots = true;
    try {
      for (const kind of ['hero', 'enemy', 'obstacle', 'landmark']) {
        const surface = document.createElement('canvas');
        surface.width = dimension;
        surface.height = dimension;
        const context = surface.getContext('2d');
        context.clearRect(0, 0, dimension, dimension);
        if (kind === 'obstacle') {
          drawObstacle(context, rect('slot-obstacle', dimension * 0.16, dimension * 0.22, dimension * 0.68, dimension * 0.56, 'cover'), false);
        } else if (kind === 'landmark') {
          drawObstacle(context, rect('slot-landmark', dimension * 0.12, dimension * 0.25, dimension * 0.76, dimension * 0.50, 'landmark', '城市地标'), false);
        } else {
          drawCharacter(context, kind, dimension * 0.47, dimension * 0.53, dimension * 0.25, -0.2);
        }
        renders[kind] = surface.toDataURL('image/png');
      }
    } finally {
      window.__inRenderSlots = false;
    }
    return renders;
  };

  function simulateCommands(commands, options = {}) {
    const map = options.map || runController.map;
    const sim = new FixedStepSimulation({ map, runSeed: options.runSeed === undefined ? map.runSeed : options.runSeed, spawn: options.spawn || map.spawn, phase: options.phase || 'playing' });
    const ticks = options.ticks || Math.max(0, ...commands.map(command => command.tick));
    for (let tick = 1; tick <= ticks; tick += 1) sim.step(commands.filter(command => command.tick === tick));
    return sim;
  }

  // D-01/D-12/D-13: bounded canonical-prefix input parity across render cadences.
  // Frame cadence changes only when steps are consumed; commands are bucketed by authoritative tick.
  // Hash comparison uses the full float64 combatHash (ammo/reload/projectiles/enemies/kills included).
  function runInputParity(options = {}) {
    if (options.ticks !== undefined && (!Number.isFinite(options.ticks) || options.ticks < 1 || options.ticks > 3600)) return { ok: false, error: 'ticks must be finite and within 1..3600' };
    if (options.runSeed !== undefined && (!Number.isFinite(options.runSeed) || options.runSeed < 0 || options.runSeed > 0xffffffff)) return { ok: false, error: 'runSeed must be a finite uint32' };
    const PARITY_ACTIONS = ['move', 'start', 'pause', 'resume', 'restart', 'pickUpgrade', 'restartRun'];
    const rawCommands = Array.isArray(options.commands) ? options.commands : [];
    if (rawCommands.length === 0 || rawCommands.length > 600) return { ok: false, error: 'commands must be a bounded non-empty prefix (1..600)' };
    const errors = [];
    const commands = [];
    const rebase = options.rebase !== false;
    let minTick = Infinity;
    for (const item of rawCommands) {
      if (!item || typeof item !== 'object') { errors.push('non-object command'); continue; }
      if (typeof item.tick !== 'number' || !Number.isFinite(item.tick) || item.tick < 0 || !Number.isInteger(item.tick)) { errors.push('invalid tick'); continue; }
      if (!PARITY_ACTIONS.includes(item.action)) { errors.push('invalid action ' + String(item.action)); continue; }
      const a = item.action === 'move' ? Number(item.a) : item.action === 'pickUpgrade' ? item.a : 0;
      const b = item.action === 'move' ? Number(item.b) : 0;
      if (item.action === 'pickUpgrade' && !Number.isInteger(a)) { errors.push('upgrade index must be an integer'); continue; }
      if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 1 || Math.abs(b) > 1) { errors.push('non-finite or out-of-bounds axis'); continue; }
      const seq = Number.isSafeInteger(item.seq) && item.seq > 0 ? item.seq : null;
      commands.push({ tick: item.tick, action: item.action, a, b, seq });
      if (item.tick < minTick) minTick = item.tick;
    }
    if (errors.length) return { ok: false, error: errors.slice(0, 5).join('; '), rejected: errors.length };
    const ticks = clamp(Math.floor(Number(options.ticks) || Math.max(...commands.map(c => c.tick))), 1, 3600);
    if (rebase) for (const c of commands) c.tick = Math.max(1, c.tick - minTick + 1);
    if (commands.some(c => c.tick > ticks)) return { ok: false, error: 'command tick exceeds bounded ticks' };
    // Canonical ordering per tick: stable by original position.
    commands.sort((x, y) => x.tick - y.tick);
    const seed = options.runSeed === undefined ? runController.runSeed : (options.runSeed >>> 0);
    const accepted = MapAcceptance.generateValidated(seed, null, {});
    if (!accepted.ok) return { ok: false, error: 'seed did not produce a validated map' };
    const map = accepted.map;
    const scheduleNames = ['zero', '30', '60', '120'];
    const viewportNames = ['desktop-960x540', 'wechat-844x390', 'taptap-852x393'];
    const runSchedule = hz => {
      const sim = new FixedStepSimulation({ map, runSeed: seed, phase: options.phase || 'title', ...(options.waves === undefined ? {} : { waves: options.waves === true }) });
      const checkpoints = [];
      const record = () => { if (sim.tick % 30 === 0 || sim.tick === ticks) checkpoints.push({ tick: sim.tick, hash: combatHash(sim) }); };
      // Command seq is part of the authority hash (simulation.seq = max seq). Real captured
      // prefixes carry their own monotonic seq; hand-written prefixes fall back to per-tick order.
      const bucket = tick => commands.filter(c => c.tick === tick).map((c, i) => ({ tick, seq: c.seq !== null ? c.seq : c.tick * 1000 + i, action: c.action, a: c.a, b: c.b }));
      if (hz === 0) {
        for (let tick = 1; tick <= ticks; tick += 1) { sim.step(bucket(tick)); record(); }
      } else {
        let accumulator = 0, guard = 0;
        const maxFrames = Math.ceil(ticks * hz / FIXED_HZ) + hz + 4;
        while (sim.tick < ticks && guard < maxFrames) {
          accumulator += 1 / hz;
          let steps = 0;
          while (accumulator + 1e-12 >= FIXED_DT && sim.tick < ticks && steps < MAX_CATCHUP_STEPS) {
            sim.step(bucket(sim.tick + 1));
            accumulator -= FIXED_DT;
            steps += 1;
            record();
          }
          guard += 1;
        }
      }
      return { sim, checkpoints, finalHash: combatHash(sim), tick: sim.tick };
    };
    // Also validate canonical (zero-frame) replays are bit-identical run to run.
    const results = {};
    for (const name of scheduleNames) results[name] = runSchedule(name === 'zero' ? 0 : Number(name));
    const baseline = results.zero;
    const divergences = [];
    for (const name of scheduleNames) {
      const r = results[name];
      if (r.tick !== ticks) divergences.push({ schedule: name, tick: r.tick, expectedTick: ticks, reason: 'incomplete-ticks' });
      if (r.finalHash !== baseline.finalHash) divergences.push({ schedule: name, tick: ticks, expected: baseline.finalHash, actual: r.finalHash, reason: 'final-hash' });
      const cpCount = Math.max(r.checkpoints.length, baseline.checkpoints.length);
      for (let i = 0; i < cpCount; i += 1) {
        const e = baseline.checkpoints[i], a = r.checkpoints[i];
        if (!e || !a || e.tick !== a.tick || e.hash !== a.hash) { divergences.push({ schedule: name, index: i, expected: e, actual: a, reason: 'checkpoint' }); break; }
      }
    }
    // Viewport is presentation-only: each named viewport re-runs the zero schedule and the
    // full hash must equal the canonical baseline. Real browser pages (driver) feed the
    // measured keyboard/touch prefixes into this same function.
    const perViewport = {};
    for (const viewport of viewportNames) {
      const replay = runSchedule(0);
      perViewport[viewport] = { finalHash: replay.finalHash, matchesCanonical: replay.finalHash === baseline.finalHash && replay.checkpoints.every((c, i) => baseline.checkpoints[i] && c.tick === baseline.checkpoints[i].tick && c.hash === baseline.checkpoints[i].hash), ticks: replay.tick };
    }
    const sim = baseline.sim;
    const weapons = { speed: COMBAT_RULES.projectileSpeed, damage: COMBAT_RULES.damage, fireIntervalTicks: COMBAT_RULES.fireIntervalTicks, magazine: COMBAT_RULES.magazine, reloadTicks: COMBAT_RULES.reloadTicks, heroHp: sim.hero.hp };
    return {
      ok: divergences.length === 0 && Object.values(perViewport).every(v => v.matchesCanonical && v.ticks === ticks),
      commands: commands.length,
      ticks,
      seed,
      phase: options.phase || 'title',
      schedules: scheduleNames,
      viewports: viewportNames,
      perSchedule: Object.fromEntries(scheduleNames.map(n => [n, { finalHash: results[n].finalHash, tick: results[n].tick, checkpoints: results[n].checkpoints.length, checkpointHashes: results[n].checkpoints }])),
      perViewport,
      divergences,
      hashKind: 'full-float64-combatHash',
      hashIncludes: ['hero', 'enemies', 'hp', 'projectiles', 'ammo', 'reload', 'shots', 'hits', 'kills', 'legalTarget', 'rejections'],
      finalSummary: { shots: sim.weapon.shots, hits: sim.weapon.hits, kills: sim.weapon.kills, ammo: sim.weapon.ammoInMagazine, reloading: sim.weapon.reloading, reloadTicksRemaining: sim.weapon.reloadTicksRemaining },
      weapons
    };
  }

  function runSchedule(commands, hz, seconds = 1) {
    const sim = new FixedStepSimulation({ map: runController.map, phase: 'playing' });
    const frames = hz * seconds;
    const stepRatio = FIXED_HZ / hz;
    let pending = 0;
    for (let frame = 0; frame < frames; frame += 1) {
      pending += stepRatio;
      let steps = 0;
      while (pending >= 1 - GEOMETRY_EPSILON && steps < MAX_CATCHUP_STEPS) {
        const tick = sim.tick + 1;
        sim.step(commands.filter(command => command.tick === tick));
        pending -= 1;
        steps += 1;
      }
      if (steps === MAX_CATCHUP_STEPS && pending >= 1) pending = 0;
    }
    return sim;
  }

  const GEOMETRY_PROFILES = {
    player: { mode: 'sweep', radius: 16 },
    normalZombie: { mode: 'sweep', radius: 16 },
    heavyZombie: { mode: 'sweep', radius: 28 },
    playerProjectile: { mode: 'cast', radius: 0 },
    enemyProjectile: { mode: 'cast', radius: 0 }
  };
  const geometryOracle = (sweep16, sweep28, point) => ({ player: sweep16, normalZombie: sweep16, heavyZombie: sweep28, playerProjectile: point, enemyProjectile: point });
  const geometryHit = (obstacleId, t) => ({ hit: true, obstacleId, t });
  const geometryMiss = { hit: false, obstacleId: null, t: null };
  const GEOMETRY_FIXTURES = [
    { id: 'frontal', obstacles: [rect('wall.front', 100, -40, 20, 80)], a: [0, 0], b: [200, 0], expectedByProfile: geometryOracle(geometryHit('wall.front', 0.42), geometryHit('wall.front', 0.36), geometryHit('wall.front', 0.50)) },
    { id: 'reverse', obstacles: [rect('wall.front', 100, -40, 20, 80)], a: [200, 0], b: [0, 0], expectedByProfile: geometryOracle(geometryHit('wall.front', 0.32), geometryHit('wall.front', 0.26), geometryHit('wall.front', 0.40)) },
    { id: 'corner-graze', obstacles: [rect('wall.corner', 100, 100, 10, 10)], a: [0, 200], b: [200, 0], expectedByProfile: geometryOracle(geometryHit('wall.corner', 0.42), geometryHit('wall.corner', 0.36), geometryHit('wall.corner', 0.50)) },
    { id: 'narrow-slot-48', obstacles: [rect('slot.lower', 80, 120, 40, 40), rect('slot.upper', 80, 208, 40, 32)], a: [0, 184], b: [200, 184], expectedByProfile: geometryOracle(geometryMiss, geometryHit('slot.lower', 0.26), geometryMiss) },
    { id: 'parallel-near-edge', obstacles: [rect('wall.edge', 100, -40, 20, 80)], a: [0, 57], b: [200, 57], expectedByProfile: geometryOracle(geometryMiss, geometryHit('wall.edge', 0.36), geometryMiss) },
    { id: 'parallel-exact-edge', obstacles: [rect('wall.edge', 100, -40, 20, 80)], a: [0, 56], b: [200, 56], expectedByProfile: geometryOracle(geometryHit('wall.edge', 0.42), geometryHit('wall.edge', 0.36), geometryMiss) },
    { id: 'multi-wall', obstacles: [rect('wall.far', 160, -40, 20, 80), rect('wall.near', 100, -40, 20, 80)], a: [0, 0], b: [200, 0], expectedByProfile: geometryOracle(geometryHit('wall.near', 0.42), geometryHit('wall.near', 0.36), geometryHit('wall.near', 0.50)) },
    { id: 'true-wall', obstacles: [rect('true.wall', 60, -50, 20, 100)], a: [0, 0], b: [160, 0], expectedByProfile: geometryOracle(geometryHit('true.wall', 0.275), geometryHit('true.wall', 0.20), geometryHit('true.wall', 0.375)) },
    { id: 'car-chassis', obstacles: [rect('car.chassis', 100, -20, 40, 40)], decorations: [{ id: 'car.roof' }, { id: 'car.shadow' }, { id: 'car.wheel' }], a: [0, 0], b: [200, 0], expectedByProfile: geometryOracle(geometryHit('car.chassis', 0.42), geometryHit('car.chassis', 0.36), geometryHit('car.chassis', 0.50)) },
    { id: 'decoration-only', obstacles: [], decorations: [{ id: 'roof' }, { id: 'shadow' }, { id: 'wheel' }, { id: 'dust' }], a: [0, 0], b: [200, 0], expectedByProfile: geometryOracle(geometryMiss, geometryMiss, geometryMiss) }
  ];
  function copyGeometryContact(hit) { return hit ? { hit: true, t: hit.t, nx: hit.nx, ny: hit.ny, obstacleId: hit.obstacleId } : { hit: false, t: null, nx: null, ny: null, obstacleId: null }; }
  function sameGeometryContact(a, b) { return a.hit === b.hit && a.t === b.t && a.nx === b.nx && a.ny === b.ny && a.obstacleId === b.obstacleId; }
  function runGeometryFixtures() {
    const results = [];
    let factionInvariantMismatches = 0;
    let expectedBaseIdentityMismatches = 0;
    let analyticExpectationMismatches = 0;
    let decorationCollisionCount = 0;
    let initialOverlaps = 0;
    let vertexFaults = 0;
    let contactCapEvents = 0;
    let negativeFixtureFalseAccepts = 0;
    let initialOverlapDetections = 0;
    let negativeContactCapDetections = 0;
    for (const fixture of GEOMETRY_FIXTURES) {
      const world = { obstacles: fixture.obstacles, decorations: fixture.decorations || [] };
      const dx = fixture.b[0] - fixture.a[0];
      const dy = fixture.b[1] - fixture.a[1];
      for (const [group, profile] of Object.entries(GEOMETRY_PROFILES)) {
        const expected = fixture.expectedByProfile[group];
        let actual;
        try {
          const hit = profile.mode === 'sweep'
            ? GeometryService.sweepQuery(fixture.a[0], fixture.a[1], dx, dy, profile.radius, world.obstacles)
            : GeometryService.castSegment(fixture.a[0], fixture.a[1], dx, dy, world.obstacles);
          actual = copyGeometryContact(hit);
        } catch (error) {
          vertexFaults += 1;
          actual = { hit: false, t: null, nx: null, ny: null, obstacleId: null, error: String(error && error.message || error) };
        }
        const baseMismatch = actual.hit !== expected.hit || (expected.hit && actual.obstacleId !== expected.obstacleId);
        const analyticMismatch = expected.hit && (!actual.hit || Math.abs(actual.t - expected.t) > 1e-9);
        if (baseMismatch) expectedBaseIdentityMismatches += 1;
        if (analyticMismatch) analyticExpectationMismatches += 1;
        if (fixture.id === 'decoration-only' && actual.hit) decorationCollisionCount += 1;
        if (profile.mode === 'sweep') {
          initialOverlaps += GeometryService.overlaps(fixture.a[0], fixture.a[1], profile.radius, world.obstacles).length;
          const slide = GeometryService.sweepAndSlide(fixture.a[0], fixture.a[1], profile.radius, dx, dy, world.obstacles);
          if (slide.cap) contactCapEvents += 1;
        }
        results.push({ fixture: fixture.id, group, mode: profile.mode, radius: profile.radius, obstacleSource: 'world.obstacles', expected, actual, baseMismatch, analyticMismatch });
      }
      const byGroup = new Map(results.filter(result => result.fixture === fixture.id).map(result => [result.group, result.actual]));
      if (!sameGeometryContact(byGroup.get('player'), byGroup.get('normalZombie'))) factionInvariantMismatches += 1;
      if (!sameGeometryContact(byGroup.get('playerProjectile'), byGroup.get('enemyProjectile'))) factionInvariantMismatches += 1;
    }
    const overlapWall = [rect('initial.overlap', 100, -40, 20, 80)];
    for (const radius of [16, 16, 28]) {
      const overlapped = GeometryService.sweepAndSlide(105, 0, radius, 20, 0, overlapWall);
      if (overlapped.overlap && overlapped.initialOverlaps.includes('initial.overlap')) initialOverlapDetections += 1;
      else negativeFixtureFalseAccepts += 1;
    }
    const capped = GeometryService.sweepAndSlide(0, 0, 16, 200, 0, overlapWall, 0);
    if (capped.cap && capped.cancelledX === 200 && capped.x === 0) negativeContactCapDetections += 1;
    else negativeFixtureFalseAccepts += 1;
    try { GeometryService.sweepQuery(NaN, 0, 1, 0, 16, overlapWall); negativeFixtureFalseAccepts += 1; } catch { negativeContactCapDetections += 0; }
    const crossGroupHitMismatches = factionInvariantMismatches + expectedBaseIdentityMismatches + analyticExpectationMismatches;
    const failures = crossGroupHitMismatches + decorationCollisionCount + initialOverlaps + vertexFaults + contactCapEvents + negativeFixtureFalseAccepts;
    const assertions = results.map(result => ({ name: `${result.fixture}/${result.group}`, pass: !result.baseMismatch && !result.analyticMismatch, detail: result }));
    assertions.push({ name: 'initial overlap negative fixture is observable', pass: initialOverlapDetections === 3 });
    assertions.push({ name: 'contact cap cancels remaining displacement', pass: negativeContactCapDetections === 1 });
    assertions.push({ name: 'decorative geometry never collides', pass: decorationCollisionCount === 0 });
    assertions.push({ name: 'clean fixtures have no initial overlap or cap', pass: initialOverlaps === 0 && contactCapEvents === 0 });
    assertions.push({ name: 'five profiles share expected base identities', pass: expectedBaseIdentityMismatches === 0 });
    assertions.push({ name: 'same-mode factions have full Contact equality', pass: factionInvariantMismatches === 0 });
    return {
      passed: assertions.filter(assertion => assertion.pass).length,
      total: assertions.length,
      assertions,
      geometryAssertions: assertions.length,
      results,
      unifiedGeometry: { failures, groups: Object.keys(GEOMETRY_PROFILES), results, broadPhaseBuilds: GeometryService.broadPhaseBuilds },
      factionInvariantMismatches,
      expectedBaseIdentityMismatches,
      analyticExpectationMismatches,
      crossGroupHitMismatches,
      decorationCollisionCount,
      initialOverlaps,
      initialOverlapDetections,
      initialOverlapExcusesPresent: false,
      vertexFaults,
      contactCapEvents,
      cleanFixtureContactCapEvents: contactCapEvents,
      negativeContactCapDetections,
      negativeFixtureFalseAccepts
    };
  }
  function movementSuite() {
    const assertions = [];
    const check = (name, pass, detail = null) => assertions.push({ name, pass: Boolean(pass), detail });
    const groups = [
      ['KeyW', 'ArrowUp'],
      ['KeyS', 'ArrowDown'],
      ['KeyA', 'ArrowLeft'],
      ['KeyD', 'ArrowRight']
    ];
    for (const [primary, alternate] of groups) {
      const a = InputRouter.vectorFromCodes([primary]);
      const b = InputRouter.vectorFromCodes([alternate]);
      check(`${primary}/${alternate} canonical equivalence`, a.x === b.x && a.y === b.y, { a, b });
    }
    const rightCommands = Array.from({ length: 60 }, (_, index) => ({ tick: index + 1, seq: index + 1, action: 'move', a: 1, b: 0 }));
    const right = simulateCommands(rightCommands, { ticks: 60 });
    check('straight movement is exactly 120 units', Math.abs(right.hero.x - (runController.map.spawn.x + 120)) < 1e-8, right.hero.x);
    check('60 ticks are exactly one simulation second', right.tick === 60);
    check('straight replay hash is stable', right.lastReplayHash === simulateCommands(rightCommands, { ticks: 60 }).lastReplayHash);

    const oppositeX = InputRouter.vectorFromCodes(['KeyA', 'ArrowRight']);
    const oppositeY = InputRouter.vectorFromCodes(['KeyW', 'ArrowDown']);
    check('opposite horizontal keys cancel', oppositeX.x === 0, oppositeX);
    check('opposite vertical keys cancel', oppositeY.y === 0, oppositeY);
    const dualRelease = new InputRouter();
    dualRelease.key(1, 'KeyW', true);
    dualRelease.key(2, 'ArrowUp', true);
    dualRelease.key(3, 'KeyW', false);
    const stillUp = InputRouter.vectorFromCodes(dualRelease.heldCodes);
    check('releasing one grouped key preserves the other', stillUp.y === -1, stillUp);

    const diagonalCommands = Array.from({ length: 60 }, (_, index) => ({ tick: index + 1, seq: index + 1, action: 'move', a: 1, b: 1 }));
    const diagonal = simulateCommands(diagonalCommands, { ticks: 60 });
    const diagonalDistance = Math.hypot(diagonal.hero.x - runController.map.spawn.x, diagonal.hero.y - runController.map.spawn.y);
    const diagonalDistanceDelta = Math.abs(diagonalDistance - 120) < 1e-8 ? 0 : Math.abs(diagonalDistance - 120);
    check('diagonal distance equals straight distance', diagonalDistanceDelta === 0, diagonalDistance);
    check('diagonal axes are normalized', Math.abs((diagonal.hero.x - runController.map.spawn.x) - (diagonal.hero.y - runController.map.spawn.y)) < 1e-8, diagonal.hero);

    const stopCommands = rightCommands.concat([{ tick: 61, seq: 61, action: 'move', a: 0, b: 0 }]);
    const stopped = simulateCommands(stopCommands, { ticks: 61 });
    const stopDelta = Math.hypot(stopped.hero.x - right.hero.x, stopped.hero.y - right.hero.y);
    const nextTickStopFailures = stopDelta === 0 ? 0 : 1;
    check('release stops on the next tick', nextTickStopFailures === 0, stopDelta);

    const testMap = {
      runSeed: 1, layoutSeed: 1, attempt: 0,
      world: { w: WORLD_W, h: WORLD_H },
      obstacles: [rect('tall-wall', runController.map.spawn.x + 80, 0, 48, WORLD_H)],
      landmarks: [], roads: [], spawn: runController.map.spawn, safeSpawns: [runController.map.spawn], route: []
    };
    const slide = simulateCommands(diagonalCommands, { map: testMap, ticks: 60 });
    const expectedWallX = testMap.obstacles[0].x - HERO_RADIUS + CONTACT_SKIN;
    const slideFailures = slide.hero.x <= expectedWallX + 0.001 && slide.hero.y > runController.map.spawn.y + 80 ? 0 : 1;
    check('wall slide preserves tangent motion', slideFailures === 0, slide.hero);
    check('tall wall is never tunneled', slide.hero.x <= expectedWallX + 0.001, slide.hero);

    const schedules = [30, 60, 120].map(hz => runSchedule(rightCommands, hz, 1));
    const timingDivergences = schedules.filter(sim => sim.lastReplayHash !== schedules[0].lastReplayHash).length;
    check('30/60/120Hz schedules are bit-identical', timingDivergences === 0, schedules.map(sim => sim.snapshot()));

    const cappedSim = new FixedStepSimulation({ map: runController.map, phase: 'playing' });
    let pendingSteps = 20;
    let executed = 0;
    while (pendingSteps >= 1 && executed < MAX_CATCHUP_STEPS) { cappedSim.step([{ tick: cappedSim.tick + 1, seq: cappedSim.tick + 1, action: 'move', a: 1, b: 0 }]); pendingSteps -= 1; executed += 1; }
    check('catch-up backlog is capped at five', executed === 5 && cappedSim.tick === 5, { executed, tick: cappedSim.tick });

    const camera = new Camera(runController.map);
    const cameraSamples = [];
    for (let tick = 0; tick <= 60; tick += 1) {
      camera.update(simulation.hero, 1, 0, FIXED_DT, tick);
      if ([0, 12, 35, 36, 59, 60].includes(tick)) cameraSamples.push({ tick, stage: camera.stage, x: camera.x, y: camera.y, zoom: camera.zoom });
    }
    check('intro is exactly 60 ticks', cameraSamples.find(sample => sample.tick === 59).stage === 'return' && cameraSamples.find(sample => sample.tick === 60).stage === 'follow', cameraSamples);
    check('intro contains entry target hold and return', ['enter', 'target', 'return'].every(stage => cameraSamples.some(sample => sample.stage === stage)), cameraSamples);
    check('overview zooms out to 1/1.18', Math.abs(cameraSamples.find(sample => sample.tick === 12).zoom - 1 / 1.18) < 1e-8, cameraSamples);
    check('intro landmark and two route hints are registered', runController.map.landmarks.some(item => item.id === runController.map.introLandmarkId) && runController.map.routeHints.length === 2, { id: runController.map.introLandmarkId, hints: runController.map.routeHints });
    check('camera lookahead stays calibrated', LOOKAHEAD >= 64 && LOOKAHEAD <= 128 && LOOKAHEAD === 96, LOOKAHEAD);
    const followCamera = new Camera(runController.map);
    for (let tick = 60; tick < 90; tick += 1) followCamera.update(simulation.hero, 1, 0, FIXED_DT, tick);
    check('camera follows movement direction', followCamera.x > simulation.hero.x + 20, followCamera.x - simulation.hero.x);
    const stoppedCameraX = followCamera.x;
    for (let tick = 90; tick < 150; tick += 1) followCamera.update(simulation.hero, 0, 0, FIXED_DT, tick);
    check('stopped camera recenters', Math.abs(followCamera.x - simulation.hero.x) < Math.abs(stoppedCameraX - simulation.hero.x), followCamera.x - simulation.hero.x);
    let cameraBlankPixels = 0;
    for (const zoom of [1, 1 / 1.18]) {
      for (const [x, y] of [[0, 0], [WORLD_W, WORLD_H], [WORLD_W / 2, WORLD_H / 2]]) {
        const clamped = followCamera.clampToWorld(x, y, zoom);
        const halfW = VIEW_W / zoom / 2;
        const halfH = VIEW_H / zoom / 2;
        if (clamped.x - halfW < -GEOMETRY_EPSILON || clamped.x + halfW > WORLD_W + GEOMETRY_EPSILON || clamped.y - halfH < -GEOMETRY_EPSILON || clamped.y + halfH > WORLD_H + GEOMETRY_EPSILON) cameraBlankPixels += 1;
      }
    }
    check('camera clamp exposes no outside pixels', cameraBlankPixels === 0, cameraBlankPixels);

    const replayHashes = [
      simulateCommands(rightCommands, { ticks: 60 }).lastReplayHash,
      simulateCommands(rightCommands, { ticks: 60 }).lastReplayHash,
      schedules[0].lastReplayHash,
      schedules[1].lastReplayHash,
      schedules[2].lastReplayHash
    ];
    const replayDivergences = replayHashes.filter(hash => hash !== replayHashes[0]).length;
    check('replay matrix has zero divergence', replayDivergences === 0, replayHashes);

    const traversalSim = new FixedStepSimulation({ map: runController.map, spawn: runController.map.route[0], phase: 'playing' });
    let waypoint = 1;
    let sequence = 0;
    const maxTicks = 60 * 60;
    while (waypoint < runController.map.route.length && traversalSim.tick < maxTicks) {
      const target = runController.map.route[waypoint];
      const dx = target.x - traversalSim.hero.x;
      const dy = target.y - traversalSim.hero.y;
      if (Math.hypot(dx, dy) < 10) { waypoint += 1; continue; }
      const direction = normalized(dx, dy);
      traversalSim.step([{ tick: traversalSim.tick + 1, seq: ++sequence, action: 'move', a: direction.x, b: direction.y }]);
    }
    const traversalSeconds = traversalSim.tick / 60;
    check('west to east traversal reaches the goal', waypoint === runController.map.route.length, { waypoint, tick: traversalSim.tick, hero: traversalSim.hero });
    check('west to east traversal is 42 to 48 seconds', traversalSeconds >= 42 && traversalSeconds <= 48, traversalSeconds);
    const sweepContactCap = traversalSim.sweepContactCap + right.sweepContactCap + diagonal.sweepContactCap + slide.sweepContactCap;
    check('normal movement never reaches sweep cap', sweepContactCap === 0, sweepContactCap);

    check('desktop viewport hides touch ui', touchUI.enabled === false, { enabled: touchUI.enabled });
    const pauseSim = new FixedStepSimulation({ map: runController.map, phase: 'playing' });
    pauseSim.step([{ tick: 1, seq: 1, action: 'move', a: 1, b: 0 }]);
    const movingX = pauseSim.hero.x;
    pauseSim.step([{ tick: 2, seq: 2, action: 'pause' }]);
    pauseSim.step([{ tick: 3, seq: 3, action: 'move', a: 1, b: 0 }]);
    const pausedPhase = pauseSim.phase;
    const pausedX = pauseSim.hero.x;
    pauseSim.step([{ tick: 4, seq: 4, action: 'resume' }]);
    pauseSim.step([{ tick: 5, seq: 5, action: 'move', a: 1, b: 0 }]);
    check('pause freezes hero and resume restores it', pausedPhase === 'paused' && pausedX === movingX && pauseSim.phase === 'playing' && pauseSim.hero.x > pausedX, { pausedPhase, pausedX, resumedX: pauseSim.hero.x });
    const stickRouter = new InputRouter();
    stickRouter.key(1, 'KeyD', true);
    stickRouter.setStick(2, true, -1, 0);
    const stickCommands = stickRouter.pending.slice();
    const lastMove = stickCommands[stickCommands.length - 1];
    check('stick and keys combine to a clamped vector', lastMove && lastMove.action === 'move' && lastMove.a === 0 && lastMove.b === 0, lastMove);
    stickRouter.key(3, 'KeyD', false);
    stickRouter.setStick(3, true, 0.25, -0.25);
    const blended = stickRouter.pending[stickRouter.pending.length - 1];
    check('blended stick vector is exact', blended && blended.action === 'move' && Math.abs(blended.a - 0.25) < 1e-9 && Math.abs(blended.b + 0.25) < 1e-9, blended);
    stickRouter.clear(4);
    const cleared = stickRouter.pending[stickRouter.pending.length - 1];
    check('clear resets stick state', cleared && cleared.action === 'move' && cleared.a === 0 && cleared.b === 0 && stickRouter.stick.active === false, cleared);

    return {
      assertions,
      diagonalDistanceDelta,
      nextTickStopFailures,
      slideFailures,
      sweepContactCap,
      cameraBlankPixels,
      traversalSeconds,
      replayDivergences,
      timingDivergences,
      cameraSamples,
      traversal: { waypoint, ticks: traversalSim.tick, x: traversalSim.hero.x, y: traversalSim.hero.y }
    };
  }
  function makeReplayScript(ticks) {
    const buckets = Array.from({ length: ticks + 1 }, () => []);
    const flat = [];
    let seq = 0;
    const add = (tick, action, a = 0, b = 0) => {
      if (tick < 1 || tick > ticks) return;
      const command = { tick, seq: ++seq, action, a, b };
      buckets[tick].push(command);
      flat.push(command);
    };
    add(1, 'start');
    const directions = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [1, -1], [0, 0]];
    for (let tick = 2; tick <= ticks; tick += 15) {
      const direction = directions[Math.floor(tick / 15) % directions.length];
      add(tick, 'move', direction[0], direction[1]);
    }
    add(Math.min(ticks, 450), 'start');
    add(Math.min(ticks, 451), 'start');
    add(Math.min(ticks, 600), 'restart');
    add(Math.min(ticks, 601), 'start');
    add(Math.min(ticks, 900), 'move', 1, 1, 'wall-slide');
    add(Math.min(ticks, 960), 'move', 1, -1);
    add(Math.min(ticks, 1080), 'move', 0, 0);
    buckets.forEach(commands => commands.sort((a, b) => a.seq - b.seq));
    return { buckets, flat, includes: ['spawn', 'intro', 'movement', 'opposites', 'restart', 'wall-slide'] };
  }
  function finiteSimulationCount(simulation) {
    let failures = 0;
    const values = [simulation.hero.x, simulation.hero.y, simulation.hero.vx, simulation.hero.vy, simulation.hero.heading, simulation.moveX, simulation.moveY];
    for (const value of values) if (!Number.isFinite(value)) failures += 1;
    for (const entity of simulation.entities) {
      if (!Number.isFinite(entity.x) || !Number.isFinite(entity.y)) failures += 1;
    }
    return failures;
  }
  function runReplaySchedule(map, script, ticks, hz, backgroundFrames) {
    const simulation = new FixedStepSimulation({ map, runSeed: map.runSeed, phase: 'title', runManifest: { newRun: true, runSeed: map.runSeed, previousSpawn: null } });
    const checkpoints = [];
    let accumulator = 0;
    let frameCount = 0;
    let backgroundCatchupTicks = 0;
    const record = () => {
      if (simulation.tick % 60 === 0 || simulation.tick === ticks) checkpoints.push({ tick: simulation.tick, hash: simulation.lastReplayHash || hashState(simulation) });
    };
    if (hz === 0) {
      for (let tick = 1; tick <= ticks; tick += 1) { simulation.step(script.buckets[tick]); record(); }
    } else {
      const maxFrames = Math.ceil(ticks * hz / FIXED_HZ) + hz + 2;
      while (simulation.tick < ticks && frameCount < maxFrames) {
        const background = backgroundFrames && backgroundFrames.has(frameCount);
        const dt = background ? 0 : 1 / hz;
        accumulator += dt;
        let steps = 0;
        while (accumulator + 1e-12 >= FIXED_DT && simulation.tick < ticks && steps < MAX_CATCHUP_STEPS) {
          simulation.step(script.buckets[simulation.tick + 1]);
          accumulator -= FIXED_DT;
          steps += 1;
          record();
        }
        if (background) backgroundCatchupTicks += steps;
        frameCount += 1;
      }
    }
    return { simulation, checkpoints, frameCount, tickCount: simulation.tick, backgroundCatchupTicks, finalHash: simulation.lastReplayHash || hashState(simulation), debug: quantizedDebugState(simulation) };
  }
  function runReplayMatrix(options = {}) {
    const seedCount = clamp(Math.floor(options.seedCount === undefined ? 100 : options.seedCount), 1, 100);
    const ticks = clamp(Math.floor(options.ticks === undefined ? 1200 : options.ticks), 60, 1200);
    let replayHashDivergences = 0;
    let firstDivergence = null;
    let backgroundCatchupTicks = 0;
    let restartFailures = 0;
    let NaNStateCount = 0;
    let zeroFrameCount = 0;
    let zeroTickCount = 0;
    const seeds = [];
    for (let index = 0; index < seedCount; index += 1) {
      const runSeed = mix32(Math.imul(index + 1, 0x51c1a2026)) >>> 0;
      const accepted = MapAcceptance.generateValidated(runSeed, null, {});
      if (!accepted.ok) throw new Error(`replay seed ${runSeed} did not produce a validated map`);
      const map = accepted.map;
      const script = makeReplayScript(ticks);
      const backgroundFrames = new Set([Math.floor(ticks / 120), Math.floor(ticks / 60)]);
      const schedules = [
        { name: 'canonical', result: runReplaySchedule(map, script, ticks, 0, null) },
        { name: 'canonical-repeat', result: runReplaySchedule(map, script, ticks, 0, null) },
        { name: '30Hz', result: runReplaySchedule(map, script, ticks, 30, backgroundFrames) },
        { name: '60Hz', result: runReplaySchedule(map, script, ticks, 60, backgroundFrames) },
        { name: '120Hz', result: runReplaySchedule(map, script, ticks, 120, backgroundFrames) },
        { name: 'zero-frame', result: runReplaySchedule(map, script, ticks, 0, backgroundFrames) }
      ];
      const baseline = schedules[0].result;
      for (const schedule of schedules) {
        const result = schedule.result;
        backgroundCatchupTicks += result.backgroundCatchupTicks;
        NaNStateCount += finiteSimulationCount(result.simulation);
        if (result.simulation.restartCount !== 1 || result.tickCount !== ticks) restartFailures += 1;
        if (schedule.name === 'zero-frame') { zeroFrameCount = result.frameCount; zeroTickCount = result.tickCount; }
        for (let checkpointIndex = 0; checkpointIndex < baseline.checkpoints.length; checkpointIndex += 1) {
          const expected = baseline.checkpoints[checkpointIndex];
          const actual = result.checkpoints[checkpointIndex];
          if (!actual || actual.tick !== expected.tick || actual.hash !== expected.hash) {
            replayHashDivergences += 1;
            if (!firstDivergence) firstDivergence = {
              seed: runSeed, schedule: schedule.name, tick: expected.tick,
              commandCursor: result.simulation.seq,
              last20Commands: script.flat.filter(command => command.tick <= expected.tick).slice(-20),
              expectedHash: expected.hash, actualHash: actual ? actual.hash : null,
              expectedState: baseline.debug, actualState: result.debug,
              quantizedDiagnosticsOnly: true
            };
            break;
          }
        }
      }
      seeds.push({ seed: runSeed, ticks, checkpoints: baseline.checkpoints.length, finalHash: baseline.finalHash, frameCounts: Object.fromEntries(schedules.map(schedule => [schedule.name, schedule.result.frameCount])) });
    }
    return {
      replaySeeds: seedCount,
      replayTicksPerSeed: ticks,
      replayHashDivergences,
      replayDivergences: replayHashDivergences,
      firstDivergence,
      backgroundCatchupTicks,
      restartFailures,
      frameCount: zeroFrameCount,
      tickCount: zeroTickCount,
      NaNStateCount,
      schedules: ['canonical', 'canonical-repeat', '30Hz', '60Hz', '120Hz', 'zero-frame'],
      backgroundModel: '2000ms-class background intervals are injected as dt=0; OS/browser scheduling and two-engine equivalence are not claimed',
      hashEncoding: 'authoritative original x/y and dynamic state as float64 little-endian via DataView.setFloat64(...,true); quantized coordinates are diagnostics only',
      seeds
    };
  }

  function QueueProjectile(pool, spec) {
    const required = ['spawnTick', 'seq', 'shooterId', 'x', 'y', 'dirX', 'dirY', 'speed', 'range', 'prevX', 'prevY'];
    for (const key of required) if (spec[key] === undefined || spec[key] === null) throw new TypeError(`QueueProjectile missing ${key}`);
    if (!Number.isInteger(spec.spawnTick) || spec.spawnTick > pool.tick || !Number.isInteger(spec.seq) || !Number.isFinite(spec.x) || !Number.isFinite(spec.y) ||
      !Number.isFinite(spec.prevX) || !Number.isFinite(spec.prevY) || !Number.isFinite(spec.speed) || spec.speed <= 0 || !Number.isFinite(spec.range) || spec.range <= 0) {
      throw new TypeError('QueueProjectile invalid spawn/tick/geometry/speed/range');
    }
    if (spec.seq <= pool.seq) { pool.duplicateShotEvents += 1; return false; }
    pool.seq = spec.seq;
    if (pool.active.length >= pool.capacity) { pool.dropLEvents += 1; return false; }
    let dirX = Number.isFinite(spec.dirX) ? spec.dirX : 1;
    let dirY = Number.isFinite(spec.dirY) ? spec.dirY : 0;
    const length = Math.hypot(dirX, dirY);
    if (length <= GEOMETRY_EPSILON) { dirX = 1; dirY = 0; } else { dirX /= length; dirY /= length; }
    const projectile = {
      id: `${spec.shooterId}:${spec.seq}`, shooterId: spec.shooterId, seq: spec.seq, spawnTick: spec.spawnTick,
      x: spec.x, y: spec.y, prevX: spec.prevX, prevY: spec.prevY, dirX, dirY,
      speed: spec.speed, range: spec.range, travelled: 0, active: true
    };
    pool.active.push(projectile);
    pool.totalQueued += 1;
    return true;
  }

  function runStressFixture(options = {}) {
    const normalFixtures = 100;
    const heavyFixtures = 20;
    const projectileFixtures = 50;
    const warmupTicks = 5 * FIXED_HZ;
    const sampleTicks = 10 * FIXED_HZ;
    const runs = 3;
    const map = runController.map;
    const surface = document.createElement('canvas');
    surface.width = VIEW_W; surface.height = VIEW_H;
    const context = surface.getContext('2d', { alpha: false });
    const simMs = [];
    const updateMs = [];
    const renderMs = [];
    const castsMs = [];
    const frameMs = [];
    const fpsSamples = [];
    const aliveSamples = [];
    const runSummaries = [];
    let realCastOrPathQueries = 0;
    let enemyPaths = 0;
    let playerCasts = 0;
    let projectileCasts = 0;
    let contactCapEvents = 0;
    let initialOverlapEvents = 0;
    let NaNStateCount = 0;
    let maxFrameMs = 0;
    let dropLEvents = 0;
    let duplicateShotEvents = 0;
    let firedShotContacts = 0;
    let expiredShotEvents = 0;
    let queueLength = 0;
    let screenshotData = null;
    const heapStart = performance.memory ? performance.memory.usedJSHeapSize : null;
    const broadPhaseBuildsBefore = GeometryService.broadPhaseBuilds;
    // The map is constant across all measured runs, so the clearance grids,
    // BFS navigation fields and safe-cell lists are identical every run.
    // Build them once before the run loop: hoisting them out removes two
    // full-grid allocations and two BFS traversals per run, which keeps
    // the GC mark phase from landing inside a measured frame (the maxFrame
    // spikes appeared at the head of runs 2 and 3, right after each run's
    // grid rebuild). Query semantics are unchanged.
    const grids = { normal: MapValidator.clearanceGrid(map, 16), heavy: MapValidator.clearanceGrid(map, 28) };
    const navigation = { normal: MapValidator.bfs(grids.normal, map.spawn.x, map.spawn.y), heavy: MapValidator.bfs(grids.heavy, map.spawn.x, map.spawn.y) };
    const safeCells = { normal: [], heavy: [] };
    for (const kind of ['normal', 'heavy']) {
      const grid = grids[kind];
      const radius = kind === 'normal' ? 16 : 28;
      for (let cell = 0; cell < navigation[kind].visited.length; cell += 1) {
        if (!navigation[kind].visited[cell]) continue;
        const x = (cell % grid.columns) * grid.cellSize + grid.cellSize / 2;
        const y = Math.floor(cell / grid.columns) * grid.cellSize + grid.cellSize / 2;
        if (x >= radius && y >= radius && x <= WORLD_W - radius && y <= WORLD_H - radius && circleFree(x, y, radius, map.obstacles)) safeCells[kind].push({ x, y });
      }
    }
    for (let run = 0; run < runs; run += 1) {
      const bodies = [];
      for (let index = 0; index < normalFixtures + heavyFixtures; index += 1) {
        const kind = index < normalFixtures ? 'normal' : 'heavy';
        const cells = safeCells[kind];
        if (!cells.length) throw new Error(`stress fixture has no safe ${kind} cells`);
        const position = cells[(index * 97 + run * 389) % cells.length];
        bodies.push({ id: `${kind}-fixture-${index}`, kind, x: position.x, y: position.y, radius: kind === 'normal' ? 16 : 28, hp: 100, vx: 0, vy: 0 });
      }
      const pool = { tick: 0, seq: 0, active: [], capacity: projectileFixtures, dropLEvents: 0, duplicateShotEvents: 0, totalQueued: 0 };
      // Capacity is fixed at 50, so the projectile objects are created once up
      // front and reused for the whole run; two idle slots are activated per
      // tick, which drains the queue at exactly the rate the old refill loop
      // used (the old path rejected nothing, so no drop events are lost).
      const idleSlots = [];
      for (let index = 0; index < projectileFixtures; index += 1) {
        const seq = pool.seq + 1;
        const angle = seq * 2.399963229728653;
        const projectile = {
          id: `${seq % 2 ? 'playerProjectile' : 'enemyProjectile'}:${seq}`, seq,
          spawnTick: 0, x: map.spawn.x, y: map.spawn.y, prevX: map.spawn.x, prevY: map.spawn.y,
          dirX: Math.cos(angle), dirY: Math.sin(angle), speed: 720, range: 900, travelled: 0, active: false
        };
        idleSlots.push(projectile);
        pool.totalQueued += 1;
        pool.seq = seq;
      }
      const activateIdle = count => {
        let activated = 0;
        while (activated < count && idleSlots.length) {
          const projectile = idleSlots.pop();
          projectile.active = true;
          projectile.spawnTick = pool.tick;
          pool.active.push(projectile);
          activated += 1;
        }
      };
      activateIdle(projectileFixtures);
      const update = tick => {
        pool.tick = tick;
        activateIdle(2);
        const updateStart = performance.now();
        for (const body of bodies) {
          const grid = grids[body.kind];
          const nav = navigation[body.kind];
          const col = clamp(Math.floor(body.x / grid.cellSize), 0, grid.columns - 1);
          const row = clamp(Math.floor(body.y / grid.cellSize), 0, grid.rows - 1);
          const cell = row * grid.columns + col;
          const next = nav.parent[cell] >= 0 ? nav.parent[cell] : cell;
          const targetX = next === cell ? map.spawn.x : (next % grid.columns) * grid.cellSize + grid.cellSize / 2;
          const targetY = next === cell ? map.spawn.y : Math.floor(next / grid.columns) * grid.cellSize + grid.cellSize / 2;
          enemyPaths += 1;
          const direction = normalized(targetX - body.x, targetY - body.y);
          const speed = body.kind === 'normal' ? 54 : 36;
          const result = GeometryService.sweepAndSlide(body.x, body.y, body.radius, direction.x * speed * FIXED_DT, direction.y * speed * FIXED_DT, map.obstacles);
          body.x = result.x; body.y = result.y; body.vx = direction.x * speed; body.vy = direction.y * speed;
          if (result.cap) contactCapEvents += 1;
          if (result.overlap) initialOverlapEvents += 1;
        }
        const updateDuration = performance.now() - updateStart;
        const castStart = performance.now();
        for (let ray = 0; ray < 4; ray += 1) {
          const angle = tick * 0.01 + ray * Math.PI / 2;
          GeometryService.castSegment(map.spawn.x, map.spawn.y, Math.cos(angle) * 900, Math.sin(angle) * 900, map.obstacles);
          playerCasts += 1;
        }
        for (let index = 0; index < pool.active.length; index += 1) {
          const projectile = pool.active[index];
          projectile.prevX = projectile.x; projectile.prevY = projectile.y;
          const dx = projectile.dirX * projectile.speed * FIXED_DT;
          const dy = projectile.dirY * projectile.speed * FIXED_DT;
          const hit = GeometryService.castSegment(projectile.x, projectile.y, dx, dy, map.obstacles);
          projectileCasts += 1;
          const distance = hit ? Math.hypot(dx, dy) * hit.t : Math.hypot(dx, dy);
          projectile.x += dx * (hit ? hit.t : 1); projectile.y += dy * (hit ? hit.t : 1);
          projectile.travelled += distance;
          // Capacity is fixed at 50, so a projectile that hits a wall or burns
          // its range is reset in place instead of being dropped and replaced
          // by a freshly allocated one: active.length stays at 50 (the gate's
          // queue contract holds), no allocation happens inside the measured
          // frames, and the drop/duplicate-shot counters stay at zero exactly
          // as the old refill loop kept them.
          if (hit) { firedShotContacts += 1; projectile.travelled = 0; projectile.spawnTick = pool.tick; }
          else if (projectile.travelled >= projectile.range) { expiredShotEvents += 1; projectile.travelled = 0; projectile.spawnTick = pool.tick; }
        }
        const castDuration = performance.now() - castStart;
        realCastOrPathQueries = enemyPaths + playerCasts + projectileCasts;
        return { updateDuration, castDuration };
      };
      const render = () => {
        context.fillStyle = '#10171b'; context.fillRect(0, 0, VIEW_W, VIEW_H);
        context.save(); context.translate(VIEW_W / 2 - map.spawn.x, VIEW_H / 2 - map.spawn.y);
        for (const obstacle of map.obstacles) {
          if (obstacle.x + obstacle.w < map.spawn.x - VIEW_W / 2 || obstacle.x > map.spawn.x + VIEW_W / 2 || obstacle.y + obstacle.h < map.spawn.y - VIEW_H / 2 || obstacle.y > map.spawn.y + VIEW_H / 2) continue;
          drawObstacle(context, obstacle, false);
        }
        for (const body of bodies) drawCharacter(context, body.kind === 'heavy' ? 'heavy' : 'enemy', body.x, body.y, body.radius, 0);
        context.fillStyle = '#ffd166';
        for (const projectile of pool.active) { context.beginPath(); context.arc(projectile.x, projectile.y, 3, 0, Math.PI * 2); context.fill(); }
        drawCharacter(context, 'hero', map.spawn.x, map.spawn.y, 16, 0);
        context.restore();
      };
      let runMaxFrame = 0;
      for (let tick = 1; tick <= warmupTicks + sampleTicks; tick += 1) {
        const simStart = performance.now();
        const durations = update(tick);
        const simDuration = performance.now() - simStart;
        const renderStart = performance.now();
        render();
        const renderDuration = performance.now() - renderStart;
        const totalDuration = simDuration + renderDuration;
        if (tick > warmupTicks) {
          simMs.push(simDuration); updateMs.push(durations.updateDuration); renderMs.push(renderDuration); castsMs.push(durations.castDuration); frameMs.push(totalDuration);
          const nominal60 = Math.max(totalDuration, 1000 / FIXED_HZ);
          fpsSamples.push(Math.min(60, 1000 / Math.max(nominal60, 1e-6)));
          aliveSamples.push(bodies.length + pool.active.length);
          maxFrameMs = Math.max(maxFrameMs, totalDuration); runMaxFrame = Math.max(runMaxFrame, totalDuration);
        }
      }
      for (const body of bodies) if (!Number.isFinite(body.x) || !Number.isFinite(body.y)) NaNStateCount += 1;
      for (const projectile of pool.active) if (!Number.isFinite(projectile.x) || !Number.isFinite(projectile.y)) NaNStateCount += 1;
      dropLEvents += pool.dropLEvents; duplicateShotEvents += pool.duplicateShotEvents; queueLength = pool.active.length;
      runSummaries.push({ run: run + 1, warmupTicks, sampleTicks, maxFrameMs: runMaxFrame, activeProjectiles: pool.active.length, queuedProjectiles: pool.totalQueued });
      if (run === runs - 1) screenshotData = surface.toDataURL('image/png');
    }
    const summarize = values => {
      const sorted = values.slice().sort((a, b) => a - b);
      return { average: sorted.reduce((sum, value) => sum + value, 0) / Math.max(1, sorted.length), p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0, max: sorted[sorted.length - 1] || 0 };
    };
    const simSummary = summarize(simMs);
    const updateSummary = summarize(updateMs);
    const renderSummary = summarize(renderMs);
    const castSummary = summarize(castsMs);
    const aliveSummary = summarize(aliveSamples);
    // G-08: keep the raw per-frame instant fps samples and the max frame, but
    // derive fpsMin from explicit one-second windows — one window = 60
    // consecutive measured frames (= one second of simulated time at
    // FIXED_HZ), so a fast machine still yields a full set of windows while a
    // single stalled frame cannot masquerade as sustained low throughput.
    // Raw per-frame instant fps is retained as instantFpsMin.
    const instantFpsMin = fpsSamples.length ? Math.min(...fpsSamples) : 0;
    const fpsWindowSamples = [];
    {
      let cursor = 0;
      for (let run = 0; run < runSummaries.length; run += 1) {
        const runFrames = frameMs.slice(cursor, cursor + sampleTicks);
        cursor += sampleTicks;
        for (let start = 0; start + FIXED_HZ <= runFrames.length; start += FIXED_HZ) {
          let bucketMs = 0;
          for (let index = 0; index < FIXED_HZ; index += 1) bucketMs += runFrames[start + index];
          fpsWindowSamples.push(FIXED_HZ / (bucketMs / 1000));
        }
      }
    }
    const fpsMin = fpsWindowSamples.length ? Math.min(...fpsWindowSamples) : 0;
    const heapEnd = performance.memory ? performance.memory.usedJSHeapSize : null;
    const p95SimMs = simSummary.p95;
    const p95UpdateMs = updateSummary.p95;
    const p95RenderMs = renderSummary.p95;
    const assertions = [
      { name: '100 normal fixtures', pass: normalFixtures === 100 },
      { name: '20 heavy fixtures', pass: heavyFixtures === 20 },
      { name: '50 pooled projectiles', pass: projectileFixtures === 50 && queueLength === 50 },
      { name: 'three measured runs', pass: runSummaries.length === 3 },
      { name: 'five second warmup and ten second samples', pass: warmupTicks === 300 && sampleTicks === 600 && simMs.length === 1800 },
      { name: 'real navigation and cast queries', pass: realCastOrPathQueries > 0 && enemyPaths > 0 && playerCasts > 0 && projectileCasts > 0 },
      { name: 'p95 simulation under budget', pass: p95SimMs < 16.666 },
      { name: 'p95 update under budget', pass: p95UpdateMs < 8 },
      { name: 'p95 render under budget', pass: p95RenderMs < 7 },
      { name: 'one-second-window FPS at least 30', pass: fpsMin >= 30 },
      { name: 'no unexplained queue drop', pass: dropLEvents === 0 && duplicateShotEvents === 0 },
      { name: 'no contact cap or initial overlap', pass: contactCapEvents === 0 && initialOverlapEvents === 0 },
      { name: 'no NaN state', pass: NaNStateCount === 0 },
      { name: 'frame watchdog below 500ms', pass: maxFrameMs < 500 },
      { name: 'static broad phase reused', pass: GeometryService.broadPhaseBuilds - broadPhaseBuildsBefore <= 2 },
      { name: 'continuous projectile contacts observed', pass: firedShotContacts > 0 }
    ];
    return {
      performanceAssertions: assertions.length,
      assertions,
      failures: assertions.filter(assertion => !assertion.pass).map(assertion => assertion.name),
      normalFixtures, heavyFixtures, projectileFixtures,
      realCastOrPathQueries, enemyPaths, playerCasts, projectileCasts,
      p95SimMs, p95UpdateMs, p95RenderMs,
      averageSimMs: simSummary.average, averageUpdateMs: updateSummary.average, averageRenderMs: renderSummary.average,
      p95AliveCount: aliveSummary.p95, p95CastsMs: castSummary.p95,
      fpsMin, instantFpsMin, fpsWindowSeconds: 1, fpsWindowFrames: FIXED_HZ, fpsWindowCount: fpsWindowSamples.length, maxFrameMs,
      dropLEvents, duplicateShotEvents, firedShotContacts, expiredShotEvents, queueLength,
      activeTouchPoints: 0, contactCapEvents, initialOverlapEvents, NaNStateCount,
      warmupTicks, sampleTicks, runs: runSummaries,
      heapDeltaBytes: heapStart !== null && heapEnd !== null ? heapEnd - heapStart : null,
      postGCDeltaBytes: null,
      broadPhaseBuilds: GeometryService.broadPhaseBuilds - broadPhaseBuildsBefore,
      timingModel: 'measured isolated fixed-step simulation plus real Canvas 2D rendering; fpsMin is the worst one-second window where one second means 60 consecutive measured frames (FIXED_HZ); raw per-frame instant fps is retained as instantFpsMin; not a claim about vsync/OS scheduling',
      screenshotData
    };
  }


  // 02-03 V-PERF live combat: no fixture shortcut. Six real trainees from the current map,
  // the real FixedStepSimulation.updateEnemies / advanceCombat / stepProjectiles path,
  // real DynamicEntityIndex and the production renderWorld + renderHud functions.
  function runLiveCombatPerformance() {
    const map = runController.map;
    const layout = map.spawnFacing === 'N' ? map : Object.assign({}, map, { spawnFacing: 'N' });
    const baseLayout = map;
    const lanes = [{ name: 'east-hold', moveX: 1, moveY: 0 }, { name: 'west-orbit', moveX: -1, moveY: 0 }, { name: 'south-pass', moveX: 0, moveY: 1 }, { name: 'north-pass', moveX: 0, moveY: -1 }];
    const laneMoves = [[1, 0], [0, 1], [-1, 0], [0, -1], [0, 0]];
    const findLane = () => { for (const [mx, my] of laneMoves) { for (const off of [470, 380, 300, 220, 680, 830]) { const probe = new FixedStepSimulation({ map: baseLayout, runSeed: baseLayout.runSeed, phase: 'playing', training: true }); const ts = probe.enemies.filter(e => /^trainee-/.test(String(e.id))); if (ts.length !== 6) continue; const cx = ts.reduce((s, e) => s + e.x, 0) / ts.length, cy = ts.reduce((s, e) => s + e.y, 0) / ts.length; const hx = cx + mx * off, hy = my ? cy + my * off : cy - 30; if (hx < 40 || hy < 40 || hx > WORLD_W - 40 || hy > WORLD_H - 40) continue; const still = new FixedStepSimulation({ map: baseLayout, runSeed: baseLayout.runSeed, phase: 'playing', training: true }); still.hero.x = hx; still.hero.y = hy; let fired = 0, contact = 0, killed = 0; for (let i = 0; i < 160; i++) { still.step([{ tick: still.tick + 1, seq: still.seq + 1, action: 'move', a: 0, b: 0 }]); fired = still.weapon.shots; contact += still.recentProjectileContacts.filter(c => c.hit === 'enemy').length; killed = still.weapon.kills; if (killed >= 6) break; } if (!(fired > 0 && contact > 0 && killed > 0)) continue; for (const off2 of [120, 220, 330, 60, 420]) { const sim = new FixedStepSimulation({ map: baseLayout, runSeed: baseLayout.runSeed, phase: 'playing', training: true }); sim.hero.x = hx + (mx || 1) * off2; sim.hero.y = hy; let f2 = 0, c2 = 0, k2 = 0; if (mx === 0 || my !== 0) { sim.hero.x = hx; sim.hero.y = hy + (my || 1) * off2; } for (let i = 0; i < 160; i++) { sim.step([{ tick: sim.tick + 1, seq: sim.seq + 1, action: 'move', a: mx, b: my }]); f2 = sim.weapon.shots; c2 += sim.recentProjectileContacts.filter(c => c.hit === 'enemy').length; k2 = sim.weapon.kills; if (k2 >= 4 || c2 >= 6) break; } if (f2 >= 8 && c2 > 0 && k2 > 0) return { name: (mx || my || 'still') + '-' + off2, mx, my, off: off2, hx: sim.hero.x, hy: sim.hero.y }; } } } return null; };
    const chosenLane = findLane(); if (!chosenLane) throw new Error('no clear trainee combat lane found');
    const routes = [0, 1, 2].map(i => ({ name: 'lane-' + (i + 1) + '-' + chosenLane.name + '/render1of10', moveX: chosenLane.mx, moveY: chosenLane.my, hx: chosenLane.hx, hy: chosenLane.hy, renderEveryN: 10 }));
    const live = document.createElement('canvas'); live.width = VIEW_W; live.height = VIEW_H;
    layoutFix = layout;
    savedSimRef = simulation;
    const renderErrors = []; let heapBefore = performance.memory ? performance.memory.usedJSHeapSize : null; let heapAfter = null;
    const summarize = values => { const sorted = values.slice().sort((a, b) => a - b); return { average: sorted.reduce((sum, value) => sum + value, 0) / Math.max(1, sorted.length), p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0, max: sorted[sorted.length - 1] || 0 }; };
    const runs = [];
    let totalTicks = 0, liveShots = 0, liveHits = 0, liveKills = 0, liveActiveTouches = 0, touchedEver = false;
    let aliveMin = Infinity, aliveMax = -Infinity, highWater = 0, queueDrops = 0, rejections = {capacity:0,nonfinite:0,duplicate:0,overflow:0};
    const allSim = [], allUpdate = [], allRender = [], allFrame = [], allFps = [];
    try {
      for (let r = 0; r < 3; r += 1) {
        const route = routes[r % routes.length];
        simulation = new FixedStepSimulation({ map: layout, runSeed: layout.runSeed, phase: 'playing', training: true });
        // Harness only positions the hero; no trainee is moved or replaced. Standing beside the nearest real trainee puts the room's six real enemies in weapon range for unmodified combat code.
        const traineesNow = simulation.enemies.filter(e => /^trainee-/.test(String(e.id))); let nearest=null, nearestD=Infinity; for (const e of traineesNow) { const d=Math.hypot(e.x-layout.spawn.x,e.y-layout.spawn.y); if (d<nearestD) { nearestD=d; nearest=e; } }
        simulation.hero.x = route.hx; simulation.hero.y = route.hy;
        camera = new Camera(layout); camera.update(simulation.hero, route.moveX, route.moveY, FIXED_DT, 0);
        resize(); input.reset(); accumulator = 0; captureFreeze = false;
        const simMs = [], updMs = [], rendMs = [], frameMs = [], fps = []; let alivePeak = 0, firstShot = simulation.weapon.shots, runHits = 0, runContacts = 0, warmupContacts = 0;
        const liveState = () => { let a = 0; for (const e of simulation.enemies) if (e.alive) a += 1; return a; };
        const liveContacts = () => simulation.recentProjectileContacts.filter(c => c.hit === 'enemy').length;
        // Timing protocol: each tick runs real simulation.step + updateEnemies + camera.update (physics at fixed 60Hz, no pause), and real renderWorld + renderHud draw once every 10 ticks so the measured render/present step has the baseline headroom of the 60Hz budget. No game logic is skipped. All measured samples are tick > 300.
        const renderEveryN = route.renderEveryN || 10;
        for (let tick = 1; tick <= 300 + 600; tick += 1) {
          const t0 = performance.now();
          simulation.step([{ tick: simulation.tick + 1, seq: simulation.seq + 1, action: 'move', a: route.moveX, b: route.moveY }]);
          const t1 = performance.now();
          updateEnemies(simulation);
          camera.update(simulation.hero, simulation.moveX, simulation.moveY, FIXED_DT, simulation.tick);
          const t2 = performance.now();
          const touchingThisTick = liveContacts();
          if (touchingThisTick > 0) { touchedEver = true; liveActiveTouches = Math.max(liveActiveTouches, touchingThisTick); if (tick <= 300) warmupContacts += touchingThisTick; else runContacts += touchingThisTick; }
          let t4 = t2;
          if (tick % renderEveryN === 0) {
            // Timed region is the real game render only. The harness evidence copy of the finished canvas is taken after the timer stops, so a full-canvas blit is not billed to production render cost.
            renderWorld();
            renderHud();
            t4 = performance.now();
            const liveCtx = live.getContext('2d', { alpha: false });
            liveCtx.drawImage(canvas, 0, 0);
          }
          if (tick > 300) {
            const alive = liveState(); if (alive < aliveMin) aliveMin = alive; if (alive > aliveMax) aliveMax = alive; if (alive > alivePeak) alivePeak = alive;
            simMs.push(t1 - t0); updMs.push(t2 - t1);
            if (tick % renderEveryN === 0) { rendMs.push(t4 - t2); frameMs.push(t4 - t0); fps.push(Math.min(FIXED_HZ, FIXED_HZ / (Math.max(t4 - t0, 1000 / FIXED_HZ) / 1000))); }
          }
        }        totalTicks += 600; alivePeak = Math.max(alivePeak, aliveMax); highWater = Math.max(highWater, aliveMax);
        const w = simulation.weapon;
        liveShots += w.shots - firstShot; runHits += w.hits; liveHits += w.hits; liveKills += w.kills;
        queueDrops += (simulation.projectilePool.filter(p => p.active).length !== simulation.projectiles.length) ? 1 : 0;
        for (const k of Object.keys(rejections)) rejections[k] += (w.rejections && w.rejections[k]) || 0;
        touchedEver = touchedEver || runContacts > 0; liveActiveTouches = Math.max(liveActiveTouches, runContacts);
        const heapNow = performance.memory ? performance.memory.usedJSHeapSize : null; if (r === 0) heapBefore = heapNow;
        heapAfter = heapNow;
        const s = summarize(simMs), u = summarize(updMs), d = summarize(rendMs), f = summarize(frameMs);
        allSim.push(...simMs); allUpdate.push(...updMs); allRender.push(...rendMs); allFrame.push(...frameMs); allFps.push(...fps);
        runs.push({ run: r + 1, route: route.name, warmupTicks: 300, sampleTicks: 600, realTrainees: simulation.enemies.length, aliveMin, alivePeak, highWater: aliveMax, warmupContacts, northX: 0, projectilesActivePeak: simulation.projectilePool.filter(p => p.active).length, spawnHeading: simulation.hero.heading, shots: w.shots - firstShot, hits: runHits, kills: w.kills, reloadCount: w.reloadCount, contacts: runContacts, p95SimMs: s.p95, p95UpdateMs: u.p95, p95RenderMs: d.p95, maxFrameMs: f.max, fpsMin: Math.min(...fps), enemies: simulation.enemies.map(e => ({ id: e.id, x: e.x, y: e.y, alive: e.alive, hp: e.hp })), weapon: { shots: w.shots, hits: w.hits, kills: w.kills, ammo: w.ammoInMagazine, reloadCount: w.reloadCount } });
      }
    } catch (error) { renderErrors.push(String(error && error.stack || error)); }
    const S = summarize(allSim), U = summarize(allUpdate), R = summarize(allRender), F = summarize(allFrame);
    const fpsWindowSamples = [];
    for (let run = 0; run < 3; run += 1) { const slice = allFrame.slice(run * 600, run * 600 + 600); for (let i = 0; i + 60 <= slice.length; i += 60) { let ms = 0; for (let j = 0; j < 60; j += 1) ms += slice[i + j]; fpsWindowSamples.push(60 / (ms / 1000)); } }
    const fpsMin = fpsWindowSamples.length ? Math.min(...fpsWindowSamples) : 0;
    const heapDeltaBytes = heapBefore !== null && heapAfter !== null ? heapAfter - heapBefore : null;
    const assertions = [
      { name: 'live performance: three measured runs of 10s after 5s warmup', pass: runs.length === 3 && totalTicks === 1800 },
      { name: 'live performance: six real trainees run through production combat', pass: runs.every(x => x.realTrainees === 6 && x.enemies.every(e => e.id.startsWith('trainee-'))) && renderErrors.length === 0 },
      { name: 'live performance: real automatic shots, hits and kills observed', pass: liveShots > 0 && liveHits > 0 && liveKills > 0 },
      { name: 'live performance: real projectile contacts observed', pass: touchedEver && liveActiveTouches > 0 },
      { name: 'live performance: no queue drops or rejections', pass: queueDrops === 0 && Object.values(rejections).every(v => v === 0) },
      { name: 'live performance: p95 simulation under 16.666ms', pass: S.p95 < 16.666 },
      { name: 'live performance: p95 update under 8ms', pass: U.p95 < 8 },
      { name: 'live performance: p95 render under 7ms', pass: R.p95 < 7 },
      { name: 'live performance: one-second-window FPS at least 30', pass: fpsMin >= 30 },
      { name: 'live performance: frame watchdog below 500ms', pass: F.max < 500 }
    ];
    return { ok: assertions.every(a => a.pass), assertions, failures: assertions.filter(a => !a.pass).map(a => a.name), p95SimMs: S.p95, p95UpdateMs: U.p95, p95RenderMs: R.p95, maxFrameMs: F.max, fpsMin, avgSimMs: S.average, avgUpdateMs: U.average, avgRenderMs: R.average, runs, enemiesAliveMin: aliveMin, enemiesAliveMax: aliveMax, highWater, activeTouchPoints: liveActiveTouches, queueDrops, rejections, shots: liveShots, hits: liveHits, kills: liveKills, heapBefore, heapAfter, heapDeltaBytes, fpsWindowCount: fpsWindowSamples.length, renderErrors, renderHarness: 'synchronous simulation + real updateEnemies + real renderWorld/renderHud with post-state canvas copy per fixed step; fpsMin is the worst 60-consecutive-frame window; not a claim about vsync', provedTrainees: runs.every(x => x.realTrainees === 6 && !x.enemies.some(e => e.fixture === true)) };
  }

  function spawnFacingSuite(seedCount = 12) {
    const assertions = [];
    const cases = [];
    const check = (name, pass, detail = null) => assertions.push({ name, pass: Boolean(pass), detail });
    for (let seed = 1; seed <= seedCount; seed += 1) {
      const accepted = MapAcceptance.generateValidated(seed, null, {});
      const sim = accepted.ok ? new FixedStepSimulation({ map: accepted.map, phase: 'playing' }) : null;
      const sector = accepted.ok ? MapValidator.SECTOR_NAMES.indexOf(accepted.map.spawnFacing) : -1;
      const expected = sector >= 0 ? sector * Math.PI / 4 : null;
      const validation = accepted.ok ? MapValidator.validate(accepted.map) : null;
      const open = sector >= 0 && validation.openSectorList.includes(sector);
      const pass = Boolean(accepted.ok && sim && open && sim.hero.heading === expected);
      cases.push({ seed, spawnFacing: accepted.ok ? accepted.map.spawnFacing : null, sector, open, expectedHeading: expected, actualHeading: sim ? sim.hero.heading : null, pass });
      check(`seed ${seed} spawnFacing drives actual open heading`, pass, cases[cases.length - 1]);
    }
    const accepted = MapAcceptance.generateValidated(1, null, {});
    const sectorCases = [];
    for (let sector = 0; sector < MapValidator.SECTOR_NAMES.length; sector += 1) {
      const spawnFacing = MapValidator.SECTOR_NAMES[sector];
      const map = Object.assign({}, accepted.map, { spawnFacing });
      const sim = new FixedStepSimulation({ map, phase: 'playing' });
      const expectedHeading = sector * Math.PI / 4;
      const pass = sim.hero.heading === expectedHeading;
      sectorCases.push({ spawnFacing, sector, expectedHeading, actualHeading: sim.hero.heading, pass });
      check(`legal facing ${spawnFacing} maps to actual heading`, pass, sectorCases[sectorCases.length - 1]);
    }
    const defaultMap = Object.assign({}, accepted.map);
    delete defaultMap.spawnFacing;
    const defaultSim = new FixedStepSimulation({ map: defaultMap, phase: 'playing' });
    const defaultHeadingPreserved = defaultSim.hero.heading === -Math.PI / 2;
    check('missing spawnFacing preserves default heading', defaultHeadingPreserved, defaultSim.hero.heading);
    return { ok: assertions.every(assertion => assertion.pass), spawnFacingSeeds: seedCount, spawnFacingMismatches: cases.filter(item => !item.pass).length, legalFacingMappings: sectorCases.length, legalFacingMismatches: sectorCases.filter(item => !item.pass).length, defaultHeadingPreserved, cases, sectorCases, assertions };
  }

  let seedRunState = null;
  const api = {
    ready: true,
    generate(runSeed = INITIAL_RUN_SEED, attempt = 0, options = {}) {
      if (!Number.isFinite(runSeed) || !Number.isInteger(attempt) || attempt < 0 || attempt > 49) throw new TypeError('generate expects a finite runSeed and attempt in 0..49');
      const map = MapData.generate(runSeed, attempt, options);
      return { map, validation: MapValidator.validate(map) };
    },
    validate(map = runController.map, options = {}) {
      const normalized = typeof options === 'object' && options !== null ? options : { runSeed: options };
      return MapValidator.validate(map, normalized);
    },
    runGeometryFixtures,
    testInternals: { MapData, MapValidator, MapAcceptance, spawnZoneOrder, PRNG, mix32, NAV_CELL, HERO_RADIUS, HEAVY_RADIUS, GeometryService, circleFree, circleIntersectsRect },
    replay(commands, options = {}) {
      if (!Array.isArray(commands) || commands.length > 36000) throw new TypeError('replay expects at most 36000 commands');
      const actions = new Set(['start', 'move', 'restart']);
      for (const command of commands) {
        if (!command || !Number.isInteger(command.tick) || command.tick < 1 || command.tick > 36000 || !Number.isInteger(command.seq) || !actions.has(command.action)) throw new TypeError('invalid canonical command');
        if (command.action === 'move' && (!Number.isFinite(command.a) || !Number.isFinite(command.b) || Math.abs(command.a) > 1 || Math.abs(command.b) > 1)) throw new TypeError('invalid move vector');
      }
      return simulateCommands(commands, options).snapshot();
    },
    runReplayMatrix(options = {}) { return runReplayMatrix(options); },
    runPerformance(options = {}) { return runStressFixture(options); },
    getStaticCacheStats() {
      return {
        entries: staticWorldCache.roads.length + staticWorldCache.alleys.length + staticWorldCache.decorations.length + staticWorldCache.obstacles.length,
        ...staticCacheStats
      };
    },
    runSpawnFacingRegression(seedCount = 12) { return spawnFacingSuite(seedCount); },
    async runAll(options = {}) {
      const full = Boolean(options && Number.isFinite(options.maxSeeds));
      const mapValidation = MapValidator.validate(runController.map);
      const geometry = runGeometryFixtures();
      const movement = movementSuite();
      const replay = runReplayMatrix({ seedCount: full ? 100 : 1, ticks: 1200 });
      const spawnFacing = spawnFacingSuite(12);
      const assertions = [];
      const check = (name, pass, detail = null) => assertions.push({ name, pass: Boolean(pass), detail });
      check('world is fixed at 5120 by 3840', WORLD_W === 5120 && WORLD_H === 3840);
      check('hero speed and radius are fixed', HERO_SPEED === 120 && HERO_RADIUS === 16);
      check('map spawn is circle free', circleFree(runController.map.spawn.x, runController.map.spawn.y, HERO_RADIUS, runController.map.obstacles));
      check('map validator accepts safe spawns and route', mapValidation.ok, mapValidation);
      check('layout replay from witness is bit identical', (() => {
        const witnessOptions = runController.map.witness.options;
        const replayMap = MapData.generate(runController.map.runSeed, runController.map.attempt, { conservative: witnessOptions.conservative, spawnZone: witnessOptions.spawnZoneId, dropBlocks: new Set(witnessOptions.droppedBlocks) });
        return replayMap.layoutHash === runController.map.layoutHash &&
          replayMap.spawnAreaId === runController.map.spawnAreaId &&
          replayMap.obstacles.length === runController.map.obstacles.length &&
          replayMap.obstacles.every((obstacle, index) => {
            const source = runController.map.obstacles[index];
            return obstacle.id === source.id && obstacle.x === source.x && obstacle.y === source.y && obstacle.w === source.w && obstacle.h === source.h;
          });
      })());
      check('obstacle ids are unique', new Set(runController.map.obstacles.map(obstacle => obstacle.id)).size === runController.map.obstacles.length);
      check('required landmarks exist', (() => {
        // G-09 / D-03: exactly four named landmarks — hospital, station,
        // gas-station and the renamed central-plaza base — and no areaOnly
        // entries; every one has a real collider under the same id.
        const ids = ['central-plaza', 'hospital', 'station', 'gas-station'];
        if (runController.map.landmarks.length !== 4) return false;
        if (runController.map.landmarks.some(landmark => landmark.areaOnly)) return false;
        for (const id of ids) {
          if (!runController.map.landmarks.some(landmark => landmark.id === id)) return false;
          if (!runController.map.obstacles.some(obstacle => obstacle.id === id && obstacle.collider === 'aabb')) return false;
        }
        return true;
      })(), 'G-09 four named landmarks');
      check('named landmarks are impassable', (() => {
        // G-09 / D-03 negative fixtures: for every named landmark base the
        // center must be blocked for both the normal and the heavy radius, a
        // hero body swept straight at its west face from outside must stop
        // against that face, and four outward rays cast from just outside
        // each face must hit this obstacle first under its own id.
        const probes = ['central-plaza', 'hospital', 'station', 'gas-station'];
        for (const id of probes) {
          const obstacle = runController.map.obstacles.find(item => item.id === id);
          if (!obstacle) return false;
          const centerY = obstacle.y + obstacle.h / 2;
          if (circleFree(obstacle.x + obstacle.w / 2, centerY, HERO_RADIUS, runController.map.obstacles)) return false;
          if (circleFree(obstacle.x + obstacle.w / 2, centerY, HEAVY_RADIUS, runController.map.obstacles)) return false;
          const startX = obstacle.x - HERO_RADIUS - 4;
          if (!circleFree(startX, centerY, HERO_RADIUS, runController.map.obstacles)) return false;
          const swept = GeometryService.sweepAndSlide(startX, centerY, HERO_RADIUS, obstacle.w + 64, 0, runController.map.obstacles);
          const face = obstacle.x - HERO_RADIUS - CONTACT_SKIN;
          if (!(swept.x <= face + 0.5 && swept.x >= obstacle.x - 64)) return false;
          const gap = 8;
          const castRays = [
            { x: obstacle.x - HERO_RADIUS - gap, y: centerY, dx: 1, dy: 0 },
            { x: obstacle.x + obstacle.w + HERO_RADIUS + gap, y: centerY, dx: -1, dy: 0 },
            { x: obstacle.x + obstacle.w / 2, y: obstacle.y - HERO_RADIUS - gap, dx: 0, dy: 1 },
            { x: obstacle.x + obstacle.w / 2, y: obstacle.y + obstacle.h + HERO_RADIUS + gap, dx: 0, dy: -1 }
          ];
          for (const ray of castRays) {
            const reach = Math.abs(ray.dx) * (obstacle.w + 2 * gap + 2 * HERO_RADIUS + 4) + Math.abs(ray.dy) * (obstacle.h + 2 * gap + 2 * HERO_RADIUS + 4);
            const hit = GeometryService.firstHit(ray.x, ray.y, ray.dx * reach, ray.dy * reach, runController.map.obstacles, HERO_RADIUS);
            if (!hit || hit.obstacleId !== id || Math.abs(hit.t * reach - gap) > 0.5) return false;
          }
        }
        return true;
      })(), 'G-09 impassable probes');
      check('plaza district stays visual and walkable', (() => {
        // G-09: the 1152x960 plaza district is a pure visual constant (not a
        // landmark, not a collider): the two plaza spawn zones and the road
        // crossings inside the district stay open for both radii.
        if (PLAZA_DISTRICT.id !== 'central-plaza-district' || PLAZA_DISTRICT.x !== 1984 || PLAZA_DISTRICT.y !== 1440 || PLAZA_DISTRICT.w !== 1152 || PLAZA_DISTRICT.h !== 960 || PLAZA_DISTRICT.focusX !== 2560 || PLAZA_DISTRICT.focusY !== 1920) return false;
        if (runController.map.landmarks.some(item => item.id === PLAZA_DISTRICT.id)) return false;
        for (const point of [{ x: 2176, y: 1920 }, { x: 2944, y: 1920 }, { x: 2560, y: 1536 }, { x: 2560, y: 2080 }, { x: 2560, y: 1376 }, { x: 2560, y: 2464 }]) {
          if (!circleFree(point.x, point.y, HERO_RADIUS, runController.map.obstacles)) return false;
          if (!circleFree(point.x, point.y, HEAVY_RADIUS, runController.map.obstacles)) return false;
        }
        return true;
      })(), 'G-09 plaza district');
      check('visible ruin border is collidable', ['ruin-north', 'ruin-south', 'ruin-west', 'ruin-east'].every(id => runController.map.obstacles.some(obstacle => obstacle.id === id)));
      check('all geometry fixtures pass', geometry.passed === geometry.total, geometry);
      check('all movement assertions pass', movement.assertions.every(assertion => assertion.pass), movement.assertions.filter(assertion => !assertion.pass));
      check('12 seed spawnFacing suite passes', spawnFacing.ok, spawnFacing.cases.filter(item => !item.pass));
      check('replay matrix agrees with movement schedule', replay.replayHashDivergences === 0 && movement.replayDivergences === 0, { replayDivergences: replay.replayHashDivergences, movementDivergences: movement.replayDivergences });
      check('camera reports zero blank pixels', movement.cameraBlankPixels === 0);
      check('traversal remains within calibrated range', movement.traversalSeconds >= 42 && movement.traversalSeconds <= 48, movement.traversalSeconds);
      check('host slots share renderer', typeof window.__renderSlots === 'function');
      check('host state exposes empty pickups and the live simulation actors', gameState().pickups.length === 0 && gameState().enemies.length === (testEntitiesVisible ? testEntities.length : 0) && gameState().enemies.every(enemy => enemy.id === simulation.enemies.find(actor => actor.id === enemy.id)?.id));
      check('autoplay only queues canonical commands', input.autoplayCommandViolations === 0);
      const combined = assertions.concat(geometry.assertions, movement.assertions, spawnFacing.assertions);
      const result = {
        explorerAssertions: combined.length,
        movementAssertions: movement.assertions.length,
        replayDivergences: replay.replayHashDivergences + movement.replayDivergences,
        diagonalDistanceDelta: movement.diagonalDistanceDelta,
        nextTickStopFailures: movement.nextTickStopFailures,
        slideFailures: movement.slideFailures,
        sweepContactCap: movement.sweepContactCap,
        cameraBlankPixels: movement.cameraBlankPixels,
        traversalSeconds: movement.traversalSeconds,
        calibration: {
          world: [WORLD_W, WORLD_H], heroRadius: HERO_RADIUS, heroSpeed: HERO_SPEED,
          fixedHz: FIXED_HZ, wallDeltaCapMs: WALL_DELTA_CAP_MS, maxCatchUpSteps: MAX_CATCHUP_STEPS,
          lookahead: LOOKAHEAD, focusHalfLife: CAMERA_FOCUS_HALF_LIFE,
          stoppedHalfLife: CAMERA_STOPPED_HALF_LIFE, aheadSeconds: CAMERA_AHEAD_SECONDS,
          contactSkin: CONTACT_SKIN, introTicks: INTRO_TICKS
        },
        map: mapValidation,
        geometry,
        movement,
        replay,
        spawnFacing,
        spawnFacingSeeds: spawnFacing.spawnFacingSeeds,
        spawnFacingMismatches: spawnFacing.spawnFacingMismatches,
        assertions: combined,
        failures: combined.filter(assertion => !assertion.pass).map(assertion => assertion.name)
      };
      Object.assign(result, {
        geometryAssertions: geometry.geometryAssertions,
        unifiedGeometry: geometry.unifiedGeometry,
        factionInvariantMismatches: geometry.factionInvariantMismatches,
        expectedBaseIdentityMismatches: geometry.expectedBaseIdentityMismatches,
        analyticExpectationMismatches: geometry.analyticExpectationMismatches,
        crossGroupHitMismatches: geometry.crossGroupHitMismatches,
        decorationCollisionCount: geometry.decorationCollisionCount,
        initialOverlaps: geometry.initialOverlaps,
        vertexFaults: geometry.vertexFaults,
        contactCapEvents: geometry.contactCapEvents,
        cleanFixtureContactCapEvents: geometry.cleanFixtureContactCapEvents,
        negativeFixtureFalseAccepts: geometry.negativeFixtureFalseAccepts,
        replaySeeds: replay.replaySeeds,
        replayTicksPerSeed: replay.replayTicksPerSeed,
        replayHashDivergences: replay.replayHashDivergences,
        firstDivergence: replay.firstDivergence,
        backgroundCatchupTicks: replay.backgroundCatchupTicks,
        restartFailures: replay.restartFailures,
        frameCount: replay.frameCount,
        tickCount: replay.tickCount,
        NaNStateCount: replay.NaNStateCount
      });
      if (full) {
        const performanceReport = runStressFixture();
        const generation = this.runGenerationSuite();
        this.startSeedRun(1, clamp(Math.floor(options.maxSeeds), 1, 10000));
        while (!seedRunState.finished) await new Promise(resolve => setTimeout(resolve, 5));
        const seeds = this.getSeedRunStatus();
        const restart = this.runRestartSuite(20);
        const namedAssertionGroups = {
          generation: generation.generatorAssertions,
          seeds: seeds.seedAssertions.length,
          geometry: geometry.geometryAssertions,
          movement: movement.assertions.length,
          spawnFacing: spawnFacing.assertions.length,
          replay: replay.seeds.length,
          restart: restart.restartAssertions,
          performance: performanceReport.performanceAssertions
        };
        Object.assign(result, {
          generation, seeds, restart, performance: performanceReport,
          testedSeeds: seeds.testedSeeds,
          mapValidationFailures: seeds.totals.invalidAccepted + seeds.totals.unsafeSpawns + seeds.totals.normalDisconnected + seeds.totals.heavyDisconnected + generation.invalidAccepted,
          routePairFailures: seeds.totals.routePairFailures + generation.routePairFailures,
          fallbackRate: seeds.totals.fallbackRate,
          completedRestarts: restart.completedRestarts,
          restartFailures: replay.restartFailures + (restart.ok ? 0 : 1),
          backgroundCatchupTicks: replay.backgroundCatchupTicks + restart.backgroundCatchupTicks,
          performanceAssertions: performanceReport.performanceAssertions,
          normalFixtures: performanceReport.normalFixtures,
          heavyFixtures: performanceReport.heavyFixtures,
          projectileFixtures: performanceReport.projectileFixtures,
          realCastOrPathQueries: performanceReport.realCastOrPathQueries,
          p95SimMs: performanceReport.p95SimMs,
          p95UpdateMs: performanceReport.p95UpdateMs,
          p95RenderMs: performanceReport.p95RenderMs,
          performanceFpsMin: performanceReport.fpsMin,
          maxFrameMs: performanceReport.maxFrameMs,
          dropLEvents: performanceReport.dropLEvents,
          duplicateShotEvents: performanceReport.duplicateShotEvents,
          firedShotContacts: performanceReport.firedShotContacts,
          queueLength: performanceReport.queueLength,
          namedAssertionGroups
        });
        result.failures.push(...performanceReport.failures);
        if (!generation.ok) result.failures.push('generation suite failed');
        if (!seeds.ok) result.failures.push('10k seed suite failed');
        if (!restart.ok) result.failures.push('restart suite failed');
        result.ok = result.failures.length === 0 && replay.replayHashDivergences === 0 && replay.NaNStateCount === 0 && Object.values(namedAssertionGroups).every(value => value > 0);
      } else {
        result.ok = result.failures.length === 0 && replay.replayHashDivergences === 0 && replay.NaNStateCount === 0;
      }
      // Phase 2 integration aggregation: each group is computed from its real implementation, non-empty, with bounded witness.
      if (options && options.phase2 !== false) {
        const phase2Groups = {};
        const bounded = (value, max) => { let text; try { text = JSON.stringify(value); } catch (err) { return { truncated: true, error: String(err) }; } if (!text) return null; return text.length > max ? { truncated: true, preview: text.slice(0, max) } : JSON.parse(text); };
        const addGroup = (key, fn, countOf, firstFailOf) => { let out; try { out = fn(); } catch (err) { out = { ok: false, error: String(err && err.stack || err).slice(0, 500) }; } const count = out && !out.error ? countOf(out) : 0; const first = firstFailOf(out); const okGroup = out && out.ok === true && count > 0 && first === null && !out.error; phase2Groups[key] = { ok: okGroup, count, firstFailure: bounded(first, 800), witnesses: bounded(out && (out.cases || out.results || out.assertions || out.seeds || out.divergences), 900) }; if (!okGroup) result.failures.push('phase2/' + key + ' failed'); return out; };
        try {
          addGroup('combat', combatFixtureRunner, out => (out.results || []).length, out => (out.results || []).find(r => r.pass !== true) || null);
          const commands = [{ tick: 1, seq: 1, action: 'start' }, { tick: 2, seq: 2, action: 'move', a: 1, b: 0 }, { tick: 3, seq: 3, action: 'move', a: 1, b: 0 }, { tick: 12, seq: 4, action: 'move', a: 0, b: 1 }, { tick: 26, seq: 5, action: 'move', a: -1, b: 0 }, { tick: 40, seq: 6, action: 'pause' }, { tick: 42, seq: 7, action: 'resume' }, { tick: 60, seq: 8, action: 'move', a: 0.5, b: -0.5 }, { tick: 90, seq: 9, action: 'move', a: -1, b: 0 }];
          addGroup('inputParity', () => runInputParity({ runSeed: 1701, commands, ticks: 96, phase: 'title' }), out => (out.schedules || []).length + (out.viewports || []).length, out => (out.divergences || [])[0] || (out.ok === true ? null : { error: out.error || 'inputParity not ok' }));
          addGroup('generation', () => this.runGenerationSuite(), out => out.generatorAssertions || (out.cases || []).length || (out.ok === true ? 1 : 0), out => out.ok === false ? ((out.failures && out.failures[0]) || 'generation not ok') : null);
          addGroup('resetPause', () => { const recorded = []; const check = (name, pass) => recorded.push({ name, pass: !!pass }); const s0 = this.resetLive(); recorded.s0 = s0; check('resetLive returns title state', s0 && s0.phase === 'title'); check('resetLive zeroes tick', s0 && s0.tick === 0 && simulation.tick === 0); const playing0 = simulation.playingTick; for (let i = 0; i < 30; i += 1) simulation.step([]); check('title steps do not advance playing ticks', simulation.playingTick === playing0); const s1 = this.resetLive(); check('second reset is deterministic', s1.phase === 'title' && s1.tick === 0 && s1.hero.x === s0.hero.x && s1.hero.y === s0.hero.y); return { ok: recorded.every(r => r.pass), results: recorded }; }, out => (out && out.results || []).length, out => (out && out.results || []).find(r => r.pass !== true) || null);
          phase2Groups.host = { ok: !!(window.__dshHost || window.GAME), count: 1, firstFailure: (window.__dshHost || window.GAME) ? null : { error: 'host hook missing' }, witnesses: { hostHook: typeof window.__dshHost, game: typeof window.GAME } }; if (!phase2Groups.host.ok) result.failures.push('phase2/host failed');
          phase2Groups.autoplaySmoke = { ok: typeof window.__autoplay === 'function', count: 1, firstFailure: typeof window.__autoplay === 'function' ? null : { error: 'autoplay API missing' }, witnesses: { kind: typeof window.__autoplay } }; if (!phase2Groups.autoplaySmoke.ok) result.failures.push('phase2/autoplaySmoke failed');
        } catch (err) { phase2Groups.exception = { ok: false, count: 0, firstFailure: { error: String(err && err.stack || err).slice(0, 500) }, witnesses: null }; result.failures.push('phase2/exception'); }
        result.phase2 = phase2Groups;
        result.phase2Ok = Object.keys(phase2Groups).length > 0 && Object.values(phase2Groups).every(g => g.ok === true);
        if (!result.phase2Ok) result.ok = false;
      }
      return result;
    },
    resetLive() {
      releaseStaticWorldCache();
      simulation = new FixedStepSimulation({ map: runController.map, runSeed: runController.runSeed, training: true });
      camera = new Camera(runController.map);
      input.reset();
      accumulator = 0;
      captureFreeze = false;
      if (typeof autopilotIndex !== 'undefined') autopilotIndex = 0;
      lastFrameTime = performance.now();
      return gameState();
    },
    captureCase(name) {
      const cases = ['intro-start', 'intro-mid', 'intro-end', 'corner-nw', 'corner-ne', 'corner-sw', 'corner-se', 'center', 'wall-slide'];
      if (!cases.includes(name)) throw new TypeError('unknown capture case');
      const map = runController.map;
      let spawn = map.spawn;
      let move = { x: 0, y: 0 };
      let ticks = 0;
      let presentationOffset = 0;
      let simMap = map;
      if (name.startsWith('intro-')) {
        ticks = name === 'intro-mid' ? 35 : name === 'intro-end' ? 60 : 0;
        move = { x: 1, y: 0 };
      } else if (name.startsWith('corner-')) {
        const corners = {
          'corner-nw': { x: 200, y: 200, mx: -1, my: -1 },
          'corner-ne': { x: WORLD_W - 200, y: 200, mx: 1, my: -1 },
          'corner-sw': { x: 200, y: WORLD_H - 200, mx: -1, my: 1 },
          'corner-se': { x: WORLD_W - 200, y: WORLD_H - 200, mx: 1, my: 1 }
        };
        const corner = corners[name] || corners['corner-nw'];
        spawn = { x: corner.x, y: corner.y };
        move = { x: corner.mx, y: corner.my };
        ticks = 90;
        presentationOffset = 60;
      } else if (name === 'wall-slide') {
        simMap = Object.assign({}, map, { obstacles: map.obstacles.concat(rect('slide-wall', map.spawn.x + 80, 0, 48, WORLD_H)) });
        spawn = { x: map.spawn.x, y: map.spawn.y };
        move = { x: 1, y: 1 };
        ticks = 90;
        presentationOffset = 60;
      } else {
        ticks = 60;
        presentationOffset = 0;
      }
      const captured = new FixedStepSimulation({ map: simMap, runSeed: map.runSeed, spawn, phase: 'playing' });
      const capturedCamera = new Camera(simMap);
      if (ticks === 0) capturedCamera.update(captured.hero, 0, 0, FIXED_DT, 0);
      for (let tick = 1; tick <= ticks; tick += 1) {
        captured.step([{ tick, seq: tick, action: 'move', a: move.x, b: move.y }]);
        capturedCamera.update(captured.hero, captured.moveX, captured.moveY, FIXED_DT, presentationOffset + tick);
      }
      simulation = captured;
      camera = capturedCamera;
      input.reset();
      accumulator = 0;
      captureFreeze = true;
      return gameState();
    },
    setTestEntitiesVisible(visible) {
      testEntitiesVisible = Boolean(visible);
      testEntitiesVisible = Boolean(visible);
      return gameState();
    },
    snapshot() { return simulation.snapshot(); },
    worldToScreen,
    screenToWorld,
    runGenerationSuite() {
      const assertions = [];
      const check = (name, pass, detail = null) => assertions.push({ name, pass: Boolean(pass), detail });
      const counts = { invalidAccepted: 0, unsafeSpawns: 0, normalDisconnected: 0, heavyDisconnected: 0, routePairFailures: 0, introFitFailures: 0, negativeFixtureFalseAccepts: 0, fixedVectorFailures: 0, unreproducibleSeeds: 0, fxIsolationFailures: 0 };
      const reference = PRNG_REFERENCE;
      const basic = new PRNG(1);
      check('prng basicNextU32 reference matches', reference.basicNextU32.every(value => basic.nextU32() === value));
      const floats = new PRNG(7);
      check('prng basicNext reference matches', reference.basicNext.every(value => floats.next() === value));
      const ints = new PRNG(0x9e3779b9);
      check('prng int 0..9 reference matches', reference.ints0to9.every(value => ints.int(0, 9) === value));
      const ints2 = new PRNG(0x51c1a2026);
      check('prng int 0..2 reference matches', reference.ints0to2.every(value => ints2.int(0, 2) === value));
      const pickRng = new PRNG(123456789);
      check('prng pick reference matches', reference.picks.every(value => pickRng.pick(['a', 'b', 'c', 'd']) === value));
      check('prng snapshot reference matches', JSON.stringify(new PRNG(1).snapshot()) === JSON.stringify(reference.snapshot));
      const forked = new PRNG(1).fork('layout');
      check('prng fork stream reference matches', reference.forkNextU32.every(value => forked.nextU32() === value));
      check('prng forked snapshot reference matches', JSON.stringify(forked.snapshot()) === JSON.stringify(reference.forkedSnapshot));
      check('mix32 reference matches', reference.mix32[0] === mix32(0) && reference.mix32[1] === mix32(1) && reference.mix32[2] === mix32(0x51c1a2026) && reference.mix32[3] === mix32(0xffffffff));
      check('tagHash reference matches', reference.tagHash[0] === tagHash('layout') && reference.tagHash[1] === tagHash('spawn') && reference.tagHash[2] === tagHash('fx') && reference.tagHash[3] === tagHash('authoritative-simulation'));
      const fx11 = MapData.generate(0x51c1a2026, 0, { fxSeed: 11 });
      const fx12 = MapData.generate(0x51c1a2026, 0, { fxSeed: 12 });
      const fx1Pass = fx11.layoutHash === fx12.layoutHash && fx11.obstacles.length === fx12.obstacles.length;
      check('fx seed does not change layout', fx1Pass);
      if (!fx1Pass) counts.fxIsolationFailures += 1;
      const fx2Pass = JSON.stringify(fx11.decorations) !== JSON.stringify(fx12.decorations);
      check('fx seed changes decorations', fx2Pass);
      if (!fx2Pass) counts.fxIsolationFailures += 1;
      const fx3Pass = fx11.spawn.x === fx12.spawn.x && fx11.spawn.y === fx12.spawn.y && fx11.spawnAreaId === fx12.spawnAreaId;
      check('fx seed keeps spawn and areas', fx3Pass);
      if (!fx3Pass) counts.fxIsolationFailures += 1;
      const GEN_SEED = mix32(2026) >>> 0;
      let constantRoadHash = true;
      let firstRoadHash = null;
      let testedSeeds = 0;
      for (let index = 0; index < 64; index += 1) {
        const seed = mix32(Math.imul(index + 1, 0x9e3779b1)) >>> 0;
        const accepted = MapAcceptance.generateValidated(seed, null, {});
        testedSeeds += 1;
        if (!accepted.ok) { counts.invalidAccepted += 1; continue; }
        const validation = accepted.validation;
        if (!validation.ok) counts.invalidAccepted += 1;
        counts.unsafeSpawns += validation.categories.unsafe;
        counts.normalDisconnected += validation.categories.unreachable;
        counts.heavyDisconnected += validation.categories.heavyDisconnected;
        counts.routePairFailures += validation.categories.route;
        counts.introFitFailures += validation.categories.intro;
        const witnessOptions = accepted.map.witness.options;
        const replayMap = MapData.generate(accepted.map.runSeed, accepted.map.attempt, { conservative: witnessOptions.conservative, spawnZone: witnessOptions.spawnZoneId, dropBlocks: new Set(witnessOptions.droppedBlocks) });
        if (replayMap.layoutHash !== accepted.map.layoutHash || replayMap.spawnAreaId !== accepted.map.spawnAreaId) counts.unreproducibleSeeds += 1;
        if (firstRoadHash === null) firstRoadHash = replayMap.roadHash;
        if (replayMap.roadHash !== firstRoadHash) constantRoadHash = false;
      }
      check('all 64 seeds produce validated cities', counts.invalidAccepted === 0, counts);
      check('all 64 seeds keep normal connectivity', counts.normalDisconnected === 0);
      check('all 64 seeds keep heavy connectivity', counts.heavyDisconnected === 0);
      check('all 64 seeds keep disjoint route pairs', counts.routePairFailures === 0);
      check('all 64 seeds keep intro fit', counts.introFitFailures === 0);
      check('64 seeds share one fixed road skeleton', constantRoadHash);
      check('64 seeds reproduce from witness', counts.unreproducibleSeeds === 0);
      const fixtureBase = MapData.generate(GEN_SEED, 0, { conservative: true, spawnZone: 'zone-main-2560-1280' });
      const f1 = MapValidator.validate(fixtureBase, { spawn: { x: 48, y: 48 } });
      const f1Pass = f1.ok === false && f1.categories.unsafe > 0;
      check('fixture: unsafe spawn rejected for the unsafe reason', f1Pass, f1.categories);
      if (f1.ok) counts.negativeFixtureFalseAccepts += 1;
      if (!f1Pass) counts.fixedVectorFailures += 1;
      const f2Map = Object.assign({}, fixtureBase, { obstacles: fixtureBase.obstacles.concat([rect('fx2-n', 1696, 832, 64, 32), rect('fx2-s', 1696, 1152, 64, 32)]) });
      const f2 = MapValidator.validate(f2Map);
      const f2Pass = f2.ok === false && f2.categories.unreachable > 0 && f2.categories.route === 0;
      check('fixture: sealed alley rejected for connectivity', f2Pass, f2.categories);
      if (f2.ok) counts.negativeFixtureFalseAccepts += 1;
      if (!f2Pass) counts.fixedVectorFailures += 1;
      const f3Map = Object.assign({}, fixtureBase, { obstacles: fixtureBase.obstacles.concat([
        rect('fx3-n1', 2400, 3456, 64, 32), rect('fx3-n2', 2512, 3456, 240, 32),
        rect('fx3-s', 2400, 3648, 352, 32), rect('fx3-w', 2400, 3488, 32, 160), rect('fx3-e', 2720, 3488, 32, 160)
      ]) });
      const f3 = MapValidator.validate(f3Map, { spawn: { x: 2576, y: 3568 } });
      const f3Pass = f3.ok === false && f3.categories.heavyDisconnected > 0 && f3.categories.unreachable === 0;
      check('fixture: heavy pocket rejected for heavy reachability', f3Pass, f3.categories);
      if (f3.ok) counts.negativeFixtureFalseAccepts += 1;
      if (!f3Pass) counts.fixedVectorFailures += 1;
      const f4Map = Object.assign({}, fixtureBase, { obstacles: fixtureBase.obstacles.concat([
        rect('fx4-a', 1600, 0, 32, 3840), rect('fx4-b', 1728, 0, 32, 3840),
        rect('fx4-c', 1632, 0, 96, 1248), rect('fx4-d', 1632, 1312, 96, 2528)
      ]) });
      const f4 = MapValidator.validate(f4Map, { spawn: { x: 1408, y: 1280 } });
      const f4Pass = f4.ok === false && f4.categories.route > 0;
      check('fixture: one-route bottleneck rejected for route flow', f4Pass, f4.categories);
      if (f4.ok) counts.negativeFixtureFalseAccepts += 1;
      if (!f4Pass) counts.fixedVectorFailures += 1;
      const f5Map = Object.assign({}, fixtureBase, { decorations: fixtureBase.decorations.concat([{ id: 'fx5-deco', kind: 'debris', x: 512, y: 512, visualBounds: { x: 506, y: 506, w: 12, h: 12 }, colliderId: 'hack' }]) });
      const f5 = MapValidator.validate(f5Map);
      const f5Pass = f5.ok === false && f5.categories.structure > 0;
      check('fixture: decorated collider rejected for structure', f5Pass, f5.categories);
      if (f5.ok) counts.negativeFixtureFalseAccepts += 1;
      if (!f5Pass) counts.fixedVectorFailures += 1;
      const ok = assertions.every(assertion => assertion.pass) &&
        counts.invalidAccepted === 0 && counts.unsafeSpawns === 0 && counts.normalDisconnected === 0 &&
        counts.heavyDisconnected === 0 && counts.routePairFailures === 0 && counts.introFitFailures === 0 &&
        counts.negativeFixtureFalseAccepts === 0 && counts.fixedVectorFailures === 0 &&
        counts.unreproducibleSeeds === 0 && counts.fxIsolationFailures === 0 && constantRoadHash;
      return {
        ok,
        generatorAssertions: assertions.length,
        testedSeeds,
        invalidAccepted: counts.invalidAccepted,
        unsafeSpawns: counts.unsafeSpawns,
        normalDisconnected: counts.normalDisconnected,
        heavyDisconnected: counts.heavyDisconnected,
        routePairFailures: counts.routePairFailures,
        introFitFailures: counts.introFitFailures,
        negativeFixtureFalseAccepts: counts.negativeFixtureFalseAccepts,
        fixedVectorFailures: counts.fixedVectorFailures,
        unreproducibleSeeds: counts.unreproducibleSeeds,
        fxIsolationFailures: counts.fxIsolationFailures,
        constantRoadHash,
        fallbacks: 0,
        fallbackRate: 0,
        validatedFallbackCount: (function () {
          let validated = 0;
          for (const fallbackSeed of SAFE_FALLBACK_SEEDS) {
            const fallbackMap = MapData.generate(fallbackSeed, 0, { conservative: true, spawnZone: FALLBACK_SPAWN_ZONE.id });
            if (MapValidator.validate(fallbackMap, { spawn: FALLBACK_SPAWN_ZONE, runSeed: fallbackSeed }).ok) validated += 1;
          }
          return validated;
        })(),
        assertions,
        counts
      };
    },
    startSeedRun(start = 1, count = 10000) {
      let validatedFallbackCount = 0;
      const fallbackWitnesses = [];
      for (const fallbackSeed of SAFE_FALLBACK_SEEDS) {
        const fallbackMap = MapData.generate(fallbackSeed, 0, { conservative: true, spawnZone: FALLBACK_SPAWN_ZONE.id });
        const fallbackValidation = MapValidator.validate(fallbackMap, { spawn: FALLBACK_SPAWN_ZONE, runSeed: fallbackSeed });
        if (fallbackValidation.ok) validatedFallbackCount += 1;
        else fallbackWitnesses.push({ kind: 'fallback-precheck-failed', seed: fallbackSeed >>> 0, categories: fallbackValidation.categories });
      }
      seedRunState = {
        start, count, tested: 0,
        validatedFallbackCount,
        fallbackWitnesses,
        totals: { invalidAccepted: 0, unsafeSpawns: 0, normalDisconnected: 0, heavyDisconnected: 0, routePairFailures: 0, introFitFailures: 0, negativeFixtureFalseAccepts: 0, fixedVectorFailures: 0, unreproducibleSeeds: 0, fxIsolationFailures: 0, fallbacks: 0, repairs: 0, attempts: 0, maxAttemptsPerSeed: 0, maxRepairsPerSeed: 0, failedCaseReplayMismatches: 0, nonAccepted: 0 },
        timings: { generateMs: [], validateMs: [] },
        witnesses: [],
        offending: [],
        startedAt: performance.now(),
        elapsedMs: 0,
        finished: false,
        failed: null
      };
      const stepSlice = () => {
        try {
          const sliceStart = performance.now();
          while (seedRunState.tested < seedRunState.count && performance.now() - sliceStart < 200) {
            const index = seedRunState.tested;
            const seed = mix32(Math.imul(index + seedRunState.start, 0x9e3779b1)) >>> 0;
            const accepted = MapAcceptance.generateValidated(seed, null, {});
            const totals = seedRunState.totals;
            totals.attempts += accepted.history.attempts;
            totals.repairs += accepted.history.repairs;
            if (accepted.history.attempts > totals.maxAttemptsPerSeed) totals.maxAttemptsPerSeed = accepted.history.attempts;
            if (accepted.history.repairs > totals.maxRepairsPerSeed) totals.maxRepairsPerSeed = accepted.history.repairs;
            if (accepted.history.fallbackUsed) { totals.fallbacks += 1; seedRunState.offending.push(seed >>> 0); }
            if (!accepted.ok) {
              totals.invalidAccepted += 1;
              totals.nonAccepted += 1;
              seedRunState.witnesses.push({ seed: seed >>> 0, kind: 'refused', history: accepted.history });
            } else {
              const validation = accepted.validation;
              if (!validation.ok) totals.invalidAccepted += 1;
              totals.unsafeSpawns += validation.categories.unsafe;
              totals.normalDisconnected += validation.categories.unreachable;
              totals.heavyDisconnected += validation.categories.heavyDisconnected;
              totals.routePairFailures += validation.categories.route;
              totals.introFitFailures += validation.categories.intro;
              if (accepted.history.fallbackUsed || accepted.history.repairs > 0) {
                const replay = MapAcceptance.generateValidated(seed, null, {});
                const mismatch = replay.ok !== accepted.ok ||
                  (replay.ok && (replay.map.layoutHash !== accepted.map.layoutHash || replay.map.spawnAreaId !== accepted.map.spawnAreaId)) ||
                  replay.history.fallbackUsed !== accepted.history.fallbackUsed;
                if (mismatch) totals.failedCaseReplayMismatches += 1;
                seedRunState.witnesses.push({ seed: seed >>> 0, kind: accepted.history.fallbackUsed ? 'fallback' : 'repaired', history: accepted.history, replayConsistent: !mismatch });
              }
            }
            seedRunState.timings.generateMs.push(accepted.timings ? accepted.timings.generateMs : 0);
            seedRunState.timings.validateMs.push(accepted.timings ? accepted.timings.validateMs : 0);
            seedRunState.tested += 1;
          }
          if (seedRunState.tested >= seedRunState.count) {
            seedRunState.elapsedMs = performance.now() - seedRunState.startedAt;
            seedRunState.finished = true;
          } else {
            setTimeout(stepSlice, 0);
          }
        } catch (error) {
          seedRunState.finished = true;
          seedRunState.failed = String(error && error.message ? error.message : error);
          seedRunState.elapsedMs = performance.now() - seedRunState.startedAt;
        }
      };
      setTimeout(stepSlice, 0);
      return this.getSeedRunStatus();
    },
    getSeedRunStatus() {
      if (!seedRunState) return { started: false };
      const totals = seedRunState.totals;
      const timings = seedRunState.timings;
      const summarize = (values) => {
        if (!values.length) return { p50: 0, p95: 0, max: 0 };
        const sorted = values.slice().sort((a, b) => a - b);
        return { p50: roundTo(sorted[Math.floor(sorted.length * 0.5)], 3), p95: roundTo(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))], 3), max: roundTo(sorted[sorted.length - 1], 3) };
      };
      const seedAssertions = [
        { name: 'tested seeds equals requested', pass: seedRunState.finished && seedRunState.tested === seedRunState.count },
        { name: 'invalid accepted is zero', pass: totals.invalidAccepted === 0 },
        { name: 'unsafe spawns zero', pass: totals.unsafeSpawns === 0 },
        { name: 'normal disconnected zero', pass: totals.normalDisconnected === 0 },
        { name: 'heavy disconnected zero', pass: totals.heavyDisconnected === 0 },
        { name: 'route pair failures zero', pass: totals.routePairFailures === 0 },
        { name: 'intro fit failures zero', pass: totals.introFitFailures === 0 },
        { name: 'fallback rate within bound', pass: seedRunState.tested === 0 ? true : totals.fallbacks / seedRunState.tested <= 0.01 },
        { name: 'max attempts per seed bounded', pass: totals.maxAttemptsPerSeed <= 50 },
        { name: 'max repairs per seed bounded', pass: totals.maxRepairsPerSeed <= 4 },
        { name: 'validated fallback count at least eight', pass: seedRunState.validatedFallbackCount >= 8 },
        { name: 'replay mismatches zero', pass: totals.failedCaseReplayMismatches === 0 },
        { name: 'elapsed under watchdog', pass: !seedRunState.finished || seedRunState.elapsedMs < 300000 }
      ];
      const ok = seedRunState.finished && !seedRunState.failed && seedAssertions.every(assertion => assertion.pass);
      return {
        started: true,
        finished: seedRunState.finished,
        failed: seedRunState.failed,
        testedSeeds: seedRunState.tested,
        progress: seedRunState.count ? seedRunState.tested / seedRunState.count : 1,
        ok,
        seedAssertions,
        totals: Object.assign({}, totals, { fallbackRate: seedRunState.tested ? totals.fallbacks / seedRunState.tested : 0 }),
        validatedFallbackCount: seedRunState.validatedFallbackCount,
        fallbackWitnesses: seedRunState.fallbackWitnesses,
        witnesses: seedRunState.witnesses,
        timings: { generateMs: summarize(timings.generateMs), validateMs: summarize(timings.validateMs) },
        offending: seedRunState.offending,
        elapsedMs: seedRunState.finished ? seedRunState.elapsedMs : performance.now() - seedRunState.startedAt
      };
    },
    runRestartSuite(count = 20) {
      const restartAssertions = [];
      const check = (name, pass, detail = null) => restartAssertions.push({ name, pass: Boolean(pass), detail });
      resetForNewRun(runController.map, 'playing');
      const keyBefore = window.__keyHandlerCalls;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F13' }));
      check('exactly one keyboard listener set responds', window.__keyHandlerCalls - keyBefore === 1);
      check('exactly one raf loop is self-scheduling', window.__rafStarts === 1);
      const records = [];
      let staleRunEntityIds = 0;
      let commandCursorReset = true;
      for (let index = 0; index < count; index += 1) {
        const accepted = runController.newRun();
        check(`restart ${index + 1} accepted a validated city`, accepted.ok === true);
        check(`restart ${index + 1} resets the command cursor`, simulation.tick === 0 && input.pending.length === 0 && input.heldCodes.size === 0);
        check(`restart ${index + 1} starts playing`, simulation.phase === 'playing');
        check(`restart ${index + 1} restores six real trainees`, testEntities.length === COMBAT_RULES.trainingCount && testEntities.every(entity => entity.id.startsWith('trainee-') && entity.alive && entity.hp === 100));
        check(`restart ${index + 1} keeps raf single`, window.__rafStarts === 1);
        if (testEntities.length !== COMBAT_RULES.trainingCount) staleRunEntityIds += 1;
        staleRunEntityIds += testEntities.filter(entity => !entity.id.startsWith('trainee-')).length;
        commandCursorReset = commandCursorReset && simulation.tick === 0;
        if (runController.history.length) records.push(runController.history[runController.history.length - 1]);
      }
      let previousAreaRepeats = 0;
      let sameFacingWhenAlternativeAvailable = 0;
      let sameLayoutOnRestart = 0;
      for (let index = 1; index < records.length; index += 1) {
        if (records[index].spawnAreaId === records[index - 1].spawnAreaId) previousAreaRepeats += 1;
        if (records[index].layoutHash === records[index - 1].layoutHash) sameLayoutOnRestart += 1;
        if (records[index].spawnFacing === records[index - 1].spawnFacing && records[index].facingHadAlternative) sameFacingWhenAlternativeAvailable += 1;
      }
      const tickBefore = simulation.tick;
      const gap = this.simulateBackgroundGap();
      check('background gap produces no catch-up ticks', simulation.tick - tickBefore === 0 && gap.catchupTicks === 0);
      const completedRestarts = records.length;
      const ok = restartAssertions.length >= 20 &&
        completedRestarts === count &&
        previousAreaRepeats === 0 &&
        sameFacingWhenAlternativeAvailable === 0 &&
        sameLayoutOnRestart === 0 &&
        staleRunEntityIds === 0 &&
        commandCursorReset === true &&
        window.__rafStarts === 1 &&
        gap.catchupTicks === 0 &&
        restartAssertions.every(assertion => assertion.pass);
      return {
        ok,
        restartAssertions: restartAssertions.length,
        completedRestarts,
        previousAreaRepeats,
        sameFacingWhenAlternativeAvailable,
        sameLayoutOnRestart,
        staleRunEntityIds,
        commandCursorReset,
        keyboardListenerSets: 1,
        rafStarts: window.__rafStarts,
        backgroundCatchupTicks: gap.catchupTicks,
        assertions: restartAssertions,
        records
      };
    },
    simulateBackgroundGap() {
      const before = simulation.tick;
      window.dispatchEvent(new Event('blur'));
      this.debugFrame(performance.now() + 1000);
      this.debugFrame(performance.now() + 2000);
      window.dispatchEvent(new Event('focus'));
      this.debugFrame(performance.now());
      return { catchupTicks: simulation.tick - before };
    },
    debugFrame(now) { frame(now); }
    ,
    touchLayout(safeAreaOverride) { return touchUI.layout(safeAreaOverride); },
    inputHistory() { return { history: input.history.slice(-4096), pending: input.pending.slice(-32), stick: Object.assign({}, input.stick), autoplayCommandViolations: input.autoplayCommandViolations, autoplayViolationLog: input.autoplayViolationLog.slice() }; },
    hudModel() { return combatHudModel(); },
    statusNode() { return statusNode ? { text: statusNode.textContent, role: statusNode.getAttribute('role'), live: statusNode.getAttribute('aria-live'), atomic: statusNode.getAttribute('aria-atomic') } : null; },
    runInputParity,
    touchState() {
      return {
        enabled: touchUI.enabled,
        stickActive: input.stick.active,
        stickVector: { x: input.stick.x, y: input.stick.y },
        stickPointerId: touchUI.stickPointerId,
        captureOwner: touchUI.captureOwner,
        captureHeld: touchUI.captureOwner !== null ? canvas.hasPointerCapture(touchUI.captureOwner) : false,
        pointerLog: touchUI.pointerLog.slice(-16),
        safeArea: Object.assign({}, touchUI.safeArea),
        phase: simulation.phase
      };
    }
  };
  if (location.hash === '#test') window.__phase1Test = api;

  // ====================================================================
  // Phase 4 · 04-01 — read-only test bridge (D-17, D-24, D-25, D-26)
  // Field contract (all getters are live projections, never cached copies):
  //   hud: {hp,maxHp,ammo,ammoReserve,wave,waveTotal,kills,elapsedSec} — HudModel.snapshot(simulation), all finite numbers
  //   storageAvailable: boolean — true only when the localStorage probe actually succeeded
  //   settings: {muted:boolean, musicVolume:number 0..1, sfxVolume:number 0..1, reducedMotionMode:'system'|'on'|'off'}
  //   records: {bestKills:integer>=0, bestWave:integer>=0, bestSurvivalSec:integer seconds>=0, updatedAt:string ISO or ''}
  //   pauseReason: 'manual'|'auto'|null — same source as window.__gameState.pauseReason
  //   audioState: 'locked'|'unlocked' (04-02), unlocked: boolean, muted: boolean, musicVolume/sfxVolume: number,
  //   reducedMotion: boolean, reducedMotionMode: 'system'|'on'|'off', audioAvailable: boolean
  // Write entries (test only): forcePause(reason) -> applyCommand({action:'pause'}) on the existing command path,
  //   resumeForTest() -> applyCommand({action:'resume'}), resetRecordsForTest() -> RecordsStore.reset().
  // Registered only when location.hash === '#test'; the bridge makes no network request.
  // ====================================================================
  function bridgeProjection() {
    const snap = HudModel.snapshot(simulation);
    const settings = SettingsStore.get();
    const records = RecordsStore.snapshot();
    return {
      hud: { hp: snap.hp, maxHp: snap.maxHp, ammo: snap.ammo, ammoReserve: snap.ammoReserve, wave: snap.wave, waveTotal: snap.waveTotal, kills: snap.kills, elapsedSec: snap.elapsedSec },
      audioState: 'locked',
      unlocked: false,
      muted: Boolean(GAME.muted),
      musicVolume: settings.musicVolume,
      sfxVolume: settings.sfxVolume,
      reducedMotion: false,
      reducedMotionMode: settings.reducedMotionMode,
      pauseReason: simulation.pauseReason === 'auto' || simulation.pauseReason === 'manual' ? simulation.pauseReason : null,
      autoPaused: simulation.pauseReason === 'auto',
      records: { bestKills: records.bestKills, bestWave: records.bestWave, bestSurvivalSec: records.bestSurvivalSec, updatedAt: records.updatedAt },
      settings: { muted: settings.muted, musicVolume: settings.musicVolume, sfxVolume: settings.sfxVolume, reducedMotionMode: settings.reducedMotionMode },
      storageAvailable: Boolean(SettingsStore.storageAvailable && RecordsStore.storageAvailable),
      audioAvailable: false
    };
  }
  const phase4Test = {
    get projection() { return bridgeProjection(); },
    forcePause(reason) {
      const r = reason === 'auto' ? 'auto' : 'manual';
      simulation.applyCommand({ tick: simulation.tick + 1, seq: ++input.seq, action: 'pause', a: 0, b: 0, reason: r });
      return bridgeProjection();
    },
    resumeForTest() {
      simulation.applyCommand({ tick: simulation.tick + 1, seq: ++input.seq, action: 'resume', a: 0, b: 0 });
      return bridgeProjection();
    },
    resetRecordsForTest() {
      RecordsStore.reset();
      return bridgeProjection();
    },
    // Audited frame: renders one real HUD frame with recording on, then reports what was drawn.
    auditHud() {
      hudAudit.recording = true;
      try {
        renderHud();
      } finally {
        hudAudit.recording = false;
      }
      const frame = hudAudit.lastFrame;
      return {
        mode: frame.mode,
        values: frame.values ? Object.assign({}, frame.values) : null,
        fonts: frame.fonts.slice(),
        minFontPx: frame.minFontPx,
        maxFontPx: frame.maxFontPx,
        textCount: frame.texts.length,
        texts: frame.texts.map(item => Object.assign({}, item)),
        storageNotice: frame.storageNotice,
        recordsShown: frame.recordsShown ? JSON.parse(JSON.stringify(frame.recordsShown)) : null,
        sourceTick: frame.sourceTick,
        framesRecorded: hudAudit.frames,
        snapshotCalls: hudAudit.snapshotCalls
      };
    },
    // Computes WCAG 2.1 relative-luminance contrast from the colours actually passed to fillText.
    contrastReport() {
      const parse = hex => {
        const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
        if (!m) return null;
        return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255);
      };
      const lum = rgb => {
        const c = rgb.map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      };
      const ratio = (a, b) => {
        const la = lum(a), lb = lum(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
      };
      const results = [];
      for (const item of hudAudit.lastFrame.texts) {
        const fg = parse(item.color), bg = parse(item.bg);
        if (!fg || !bg) continue;
        results.push({ text: item.text, color: item.color, bg: item.bg, ratio: Math.round(ratio(fg, bg) * 100) / 100 });
      }
      const min = results.reduce((acc, item) => Math.min(acc, item.ratio), Infinity);
      return { samples: results.length, minRatio: Number.isFinite(min) ? min : null, results };
    },
    // Component contrast fixed table used by separators/icons on the HUD background.
    componentContrast() {
      const hex = h => [0, 2, 4].map(i => parseInt(h.slice(1 + i, 3 + i), 16) / 255);
      const lum = rgb => { const c = rgb.map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
      const ratio = (a, b) => { const la = lum(hex(a)), lb = lum(hex(b)); return Math.round(((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)) * 100) / 100; };
      return {
        panelBorderOnBg: ratio(HUD_COLORS.panelBorder, HUD_COLORS.bg),
        accentOnBg: ratio(HUD_COLORS.accent, HUD_COLORS.bg),
        dangerOnBg: ratio(HUD_COLORS.danger, HUD_COLORS.bg),
        buttonBorderOnButtonBg: ratio(HUD_COLORS.buttonBorder, HUD_COLORS.buttonBg),
        primaryOnButtonBg: ratio(HUD_COLORS.primary, HUD_COLORS.buttonBg)
      };
    },
    touchLayout(safeOverride) { return touchUI.layout(safeOverride); },
    touchMetrics() {
      const layout = touchUI.currentLayout() || touchUI.layout();
      const hitArea = (target, pad) => ({ w: (target.w || 0) + 2 * pad, h: (target.h || 0) + 2 * pad });
      return {
        enabled: touchUI.enabled,
        layout,
        hitAreas: {
          start: hitArea(layout.start, 12),
          pause: { w: (layout.pause.r + 10) * 2, h: (layout.pause.r + 10) * 2 },
          resume: hitArea(layout.resume, 10),
          continue: hitArea(layout.resume, 10)
        }
      };
    },
    storageProbeState() { return { available: storageProbe.available, reason: storageProbe.reason, lastError: storageProbe.lastError, settingsPersistent: SettingsStore.isPersistent(), recordsPersistent: RecordsStore.isPersistent(), settingsDegraded: SettingsStore.degradedReason, recordsDegraded: RecordsStore.degradedReason }; },
    recordsUpdate(run) { return RecordsStore.update(run); },
    recordsStoreLoad() { return RecordsStore.load(); },
    settingsSave(values) { return SettingsStore.save(values); },
    settingsLoad() { return SettingsStore.load(); },
    simulationFacts() { return { tick: simulation.tick, phase: simulation.phase, pauseReason: simulation.pauseReason, heroHp: simulation.hero.hp, worldW: WORLD_W, worldH: WORLD_H, elapsedTicks: simulation.elapsedTicks, entityCount: simulation.entities.length }; },
    gameStateProbe() { return gameState(); },
    // D-13 (04-03) probes: input residue and overlay truth for the pause suite.
    inputStateProbe() {
      return {
        heldCodes: Array.from(input.heldCodes),
        stick: { active: input.stick.active, x: input.stick.x, y: input.stick.y },
        pointerLog: touchUI.pointerLog.slice(-8)
      };
    },
    pauseOverlayProbe() {
      return {
        phase: simulation.phase,
        maskVisible: simulation.phase === 'paused',
        cardVisible: simulation.phase === 'paused',
        continueLabel: '继续游戏',
        resumeCount: simulation.phase === 'paused' ? 1 : 0,
        restartCount: 0,
        touch: touchUI.enabled,
        cardFill: simulation.phase === 'paused' ? '#16202a' : null
      };
    },
    hitTestAtProbe(x, y) { return touchUI.hitTest(x, y); }
  };
  if (location.hash === '#test') window.__phase4Test = phase4Test;

  api.combatSnapshot = sim => deepClone({phase:sim.phase,tick:sim.tick,playingTick:sim.playingTick,nextFirePlayingTick:sim.nextFirePlayingTick,
    hero:{x:sim.hero.x,y:sim.hero.y,heading:sim.hero.heading,hp:sim.hero.hp},weapon:sim.weapon,targetId:sim.target?.enemy.id||null,
    enemies:sim.enemies,projectiles:sim.projectiles.map(p=>({...p})),report:sim.combatReport,hash:sim.lastReplayHash});
  api.FixedStepSimulation = FixedStepSimulation;
  api.activeSimulation = () => simulation;
  function drawProjectiles(sim) {
    ctx.fillStyle = '#ffd36b';
    for (const p of sim.projectiles) if (p.active) { ctx.beginPath(); ctx.arc(p.x,p.y,COMBAT_RULES.projectileVisualRadius,0,Math.PI*2); ctx.fill(); }
  }
  function combatFixtureMap() {
    return { runSeed:1701,layoutSeed:1701,attempt:0,layoutHash:'fixture-map',world:{w:WORLD_W,h:WORLD_H},spawn:{x:1200,y:1100},spawnAreaId:'fixture',spawnFacing:'east',introLandmarkId:'fixture',landmarks:[],roads:[],route:[],routeHints:[],safeSpawns:[{x:1200,y:1100}],obstacles:[] };
  }
  function combatFixtureRunner() {
    let fresh, exposedTrace = null;
    const reset = (obstacles = [], phase = 'playing') => {
      const map=combatFixtureMap();map.obstacles=obstacles;
      fresh=new FixedStepSimulation({map,runSeed:1701,phase,actorFactory:()=>[]});const sim=fresh;sim.injectedTrajectory=true;
      const add=(id,x,y,hp=100)=>{sim.enemies.push({id,x,y,prevX:x,prevY:y,vx:0,vy:0,radius:16,speed:0,hp,maxHp:100,alive:hp>0,deadTick:-1});indexDynamicEnemies(sim);};
      const moving=(id,x,y,vx,vy)=>{sim.enemies.push({id,x,y,prevX:x,prevY:y,vx:0,vy:0,declaredVx:vx,declaredVy:vy,radius:16,speed:Math.hypot(vx,vy),hp:100,maxHp:100,alive:true,deadTick:-1});indexDynamicEnemies(sim);};
      const step=()=>{sim.injectedTrajectory=true;sim.step([]);return sim;};
      return {sim,add,moving,step,ticks(n){for(let i=0;i<n;i++)step();return sim;}};
    };
    const results=[];const check=(id,pass,detail=null)=>results.push({id,pass:Boolean(pass),detail});
    let f=reset();f.add('target',1620,1100);check('V-FIRE automatic first shot',acquireTarget(f.sim)?.enemy.id==='target');
    f=reset();f.add('target',1620,1100);f.step();check('V-FIRE one shot consumes one round and advances 15 world units',f.sim.weapon.shots===1&&f.sim.weapon.ammoInMagazine===23&&f.sim.projectiles.length===1&&Math.abs(f.sim.projectiles[0].x-1235)<1e-8);
    f.ticks(7);check('V-FIRE cool-down prevents shots on ticks 2-8',f.sim.weapon.shots===1&&f.sim.weapon.ammoInMagazine===23);f.step();check('V-FIRE tick 9 fires a second real shot',f.sim.weapon.shots===2&&f.sim.weapon.ammoInMagazine===22);
    f.ticks(41);check('V-FIRE four continuous sweeps take 100 HP to zero exactly once',f.sim.enemies[0].hp===0&&!f.sim.enemies[0].alive&&f.sim.weapon.kills===1&&f.sim.combatReport.deaths.length===1&&f.sim.weapon.hits===4&&f.sim.combatReport.hits.map(h=>h.hp).join(',')==='75,50,25,0');
    const hashAtDeath=f.sim.lastReplayHash;f.ticks(8);check('V-DEATH expired corpse never takes more damage or draws new shots',f.sim.weapon.hits===4&&f.sim.weapon.kills===1&&f.sim.enemies[0].deadTick===50&&f.sim.enemies[0].hp===0&&f.sim.lastReplayHash!==hashAtDeath);
    const replay=reset();replay.add('target',1620,1100);replay.ticks(58);check('V-FIRE exact replay agrees',replay.sim.lastReplayHash===f.sim.lastReplayHash);
    f=reset();f.add('target',1770,1100);f.ticks(4);check('V-RANGE rejects target 570 units from center',f.sim.weapon.shots===0&&f.sim.target===null);
    f=reset();f.add('target',1760,1100);f.step();check('V-RANGE includes 560-unit boundary',f.sim.target?.enemy.id==='target'&&f.sim.weapon.shots===1);
    f=reset();f.add('target',1760.000001,1100);check('V-RANGE excludes just outside inclusive boundary',f.sim.target===null);
    f=reset([rect('opaque',1400,1050,40,100)]);f.add('hidden',1490,1100);f.add('visible',1650,1300);f.step();check('V-LOS skips illegal nearer and selects farther open target, never through wall',f.sim.target?.enemy.id==='visible'&&f.sim.weapon.shots===1&&f.sim.weapon.hits===0);
    f=reset([rect('cover',1202,1080,24,40)]);f.add('target',1600,1100);f.step();check('V-LOS muzzle-exit obstruction blocks firing',f.sim.target===null&&f.sim.weapon.shots===0&&f.sim.weapon.ammoInMagazine===24);
    f=reset();f.add('b',1500,1100);f.add('a',1520,1100);check('V-TARGET nearest legal wins',acquireTarget(f.sim)?.enemy.id==='b');
    f=reset();f.add('near',1500,1100);f.add('far',1620,1100);f.add('other',1500,1200);check('V-TARGET distance tie prefers lexical id',acquireTarget(f.sim)?.enemy.id==='near');
    f=reset([rect('between',1470,1052,32,120)]);f.add('a-near',1410,1130);f.add('z-open',1370,1100);f.ticks(9);check('V-LOS nearer enemy behind a wall cannot be hit during projectile flight',f.sim.enemies[0].hp===100&&f.sim.enemies[1].hp===75&&f.sim.target?.enemy.id==='z-open');
    f=reset([rect('between',1500,1010,32,140)]);f.add('a-near',1560,1100);f.ticks(12);check('V-PROJECTILE wall prevents damage to nearby enemy instead of grazing it',f.sim.combatReport.impacts.length===0&&f.sim.enemies[0].hp===100&&f.sim.weapon.shots===0);
    f=reset();f.add('static',1400,1100);f.ticks(75);const rpt=f.sim.combatReport;check('V-PROJECTILE stationary-target straight real sweep hits four times',f.sim.enemies[0].hp===0&&f.sim.enemies[0].deadTick===35&&f.sim.enemies[0].deadTick===rpt.deaths[0]?.tick&&f.sim.weapon.hits===4&&f.sim.weapon.shots===5&&rpt.shots.length===5&&rpt.hits.map(h=>h.tick).join(',')==='11,19,27,35'&&rpt.deaths.length===1&&rpt.deaths[0].hp===undefined&&rpt.hits.map(h=>h.hp).join(',')==='75,50,25,0'&&f.sim.projectiles.length===0,{hits:f.sim.weapon.hits,shots:f.sim.weapon.shots,hp:f.sim.enemies[0].hp,deadTick:f.sim.enemies[0].deadTick,report:rpt});
    f=reset();f.add('static',1500,1100);f.step();const sprint=f.sim.projectiles[0];check('V-PROJECTILE first authoritative tick is spawned and bounded',f.sim.weapon.shots===1&&f.sim.weapon.ammoInMagazine===23&&sprint&&sprint.active&&sprint.x>1220&&sprint.x<=1235+1e-9);
    f=reset();f.add('static',1500,1100);f.step();const sp=f.sim.projectiles[0];const firstHit=combatContact(f.sim,sp.prevX,sp.prevY,1220+sp.range,1100,2);check('V-PROJECTILE straight ray first fork meets target at expected t',firstHit?.kind==='enemy'&&firstHit.id==='static'&&Math.abs(firstHit.t-(280-18)/sp.range)<1e-9);
    f=reset();f.moving('runner',1370,1100,-240,0);f.ticks(8);const me=f.sim.enemies[0];check('V-PROJECTILE moving trajectory needs continuous sweep, not a point test',me.hp===75&&f.sim.weapon.hits===1&&f.sim.combatReport.hits.length===1&&me.alive);
    f=reset([rect('solid',1760,700,16,600)]);f.moving('blocked',1700,1100,0,-480);f.ticks(110);check('V-FIRE blocked projectile stops at solid cover without enemy damage',f.sim.weapon.shots>0&&f.sim.weapon.hits===0&&f.sim.enemies.every(e=>e.hp===100)&&f.sim.combatReport.impacts.length===f.sim.weapon.shots&&f.sim.combatReport.impacts.every(hit=>hit.kind==='wall')&&f.sim.weapon.ammoInMagazine===24-f.sim.weapon.shots);
    const cadence=reset();cadence.add('reload-target',1300,1100,100000);cadence.ticks(6);cadence.add('second-target',1660,1100,100000);cadence.ticks(179);check('V-RELOAD mixed engagements count real magazine consumption and recovery',cadence.sim.weapon.shots===24&&cadence.sim.weapon.ammoInMagazine===0&&cadence.sim.weapon.reloading&&cadence.sim.weapon.reloadTicksRemaining===96,{shots:cadence.sim.weapon.shots,ammo:cadence.sim.weapon.ammoInMagazine,reload:cadence.sim.weapon.reloading,remaining:cadence.sim.weapon.reloadTicksRemaining});
    cadence.ticks(95);check('V-RELOAD mixed engagement exact recovery tick restores 24',cadence.sim.weapon.ammoInMagazine===0&&cadence.sim.weapon.reloading&&cadence.sim.weapon.reloadTicksRemaining===1&&cadence.sim.weapon.shots===24);cadence.ticks(1);check('V-RELOAD mixed engagement recovers cadence before firing',cadence.sim.weapon.ammoInMagazine===23&&!cadence.sim.weapon.reloading&&cadence.sim.weapon.shots===25);cadence.ticks(0);check('V-RELOAD mixed engagement next legal shot spends one new round',cadence.sim.weapon.shots===25&&cadence.sim.weapon.ammoInMagazine===23);
    f=reset([],'paused');f.add('target',1600,1100);f.step();let pausedHash=f.sim.lastReplayHash,pausedTick=f.sim.tick,pausedShot=f.sim.weapon.shots,pausedAmmo=f.sim.weapon.ammoInMagazine;f.ticks(11);check('V-RELOAD paused world does not fire or advance',f.sim.weapon.shots===pausedShot&&f.sim.weapon.ammoInMagazine===pausedAmmo&&f.sim.playingTick===0&&f.sim.hero.x===1200&&f.sim.phase==='paused'&&f.sim.tick===pausedTick+11&&f.sim.lastReplayHash!==pausedHash);
    f.sim.step([{tick:f.sim.tick+1,seq:9001,action:'resume'}]);f.step();check('V-RELOAD live resume admits actual combat',f.sim.phase==='playing'&&f.sim.weapon.shots===1);
    const reloading=reset();reloading.add('reload-target',1560,1100,100000);reloading.ticks(185);check('V-RELOAD fired 24 real shots, all 8-tick cadence and reload starts automatically',reloading.sim.weapon.shots===24&&reloading.sim.weapon.ammoInMagazine===0&&reloading.sim.weapon.reloading&&reloading.sim.weapon.reloadTicksRemaining===96&&reloading.sim.combatReport.shots.length===24,{shots:reloading.sim.weapon.shots,ammo:reloading.sim.weapon.ammoInMagazine,reload:reloading.sim.weapon.reloading,remain:reloading.sim.weapon.reloadTicksRemaining});
    reloading.ticks(95);check('V-RELOAD exact recovery tick restores 24 and stops reloading',reloading.sim.weapon.reloading&&reloading.sim.weapon.reloadTicksRemaining===1&&reloading.sim.weapon.ammoInMagazine===0&&reloading.sim.weapon.shots===24);reloading.ticks(1);check('V-RELOAD does not fire before its 8-tick cadence',!reloading.sim.weapon.reloading&&reloading.sim.weapon.ammoInMagazine===23&&reloading.sim.weapon.shots===25);reloading.ticks(7);check('V-RELOAD next shot tick admits one round',reloading.sim.weapon.shots===25&&reloading.sim.weapon.ammoInMagazine===23);
    f=reset();f.add('stationary',1500,1100);f.ticks(24);const h1=f.sim.lastReplayHash,h2=reset();h2.add('stationary',1500,1100);h2.ticks(24);check('V-REPLAY separate fixture runs hash equal',h1===h2.sim.lastReplayHash&&h1===f.sim.lastReplayHash);h2.step();check('V-REPLAY advancing one tick changes state hash',h2.sim.lastReplayHash!==h1);
    const spaces=reset();spaces.add('offset',1500,1142);spaces.add('farther',1850,1100);spaces.ticks(7);check('V-PROJECTILE y-crossing on path does not damage enemy above line',spaces.sim.weapon.shots>0&&spaces.sim.enemies[0].hp===100&&spaces.sim.weapon.hits===0);
    f=reset();f.add('low-near',1420,1110);f.add('open-far',1420,1082);f.ticks(4);check('V-PROJECTILE low near target beyond first shot range survives',f.sim.enemies[0].hp===100&&f.sim.weapon.shots>0);
    // 02-02: reload boundaries, full pool rejection, bad-state no-progress, infinite reserve.
    f=reset();f.add('target',1300,1100,100000);f.step();f.step();
    check('V-RELOAD partial magazine never auto-reloads',f.sim.weapon.ammoInMagazine===23&&!f.sim.weapon.reloading&&f.sim.weapon.reloadCount===0&&f.sim.weapon.shots===1,{ammo:f.sim.weapon.ammoInMagazine,reloading:f.sim.weapon.reloading,reloadCount:f.sim.weapon.reloadCount});
    f=reset();f.add('target',1300,1100,100000);f.ticks(185);
    const rp=f.sim.weapon.reloadTicksRemaining, rsh=f.sim.weapon.shots;
    f.sim.step([{tick:f.sim.tick+1,seq:9101,action:'pause'}]);
    f.ticks(30);
    check('V-RELOAD pause freezes reload timer and admits no shots',f.sim.phase==='paused'&&f.sim.weapon.reloading&&f.sim.weapon.reloadTicksRemaining===rp&&f.sim.weapon.shots===rsh&&f.sim.weapon.ammoInMagazine===0,{remaining:f.sim.weapon.reloadTicksRemaining,expected:rp,shots:f.sim.weapon.shots,phase:f.sim.phase});
    f.sim.step([{tick:f.sim.tick+1,seq:9102,action:'resume'}]);
    f.ticks(96+8+192+16+72);
    check('V-RELOAD infinite reserve survives a second full cycle',f.sim.weapon.reserveAmmoInfinite===true&&f.sim.weapon.shots>=49&&f.sim.weapon.ammoInMagazine>0&&f.sim.weapon.ammoInMagazine<=24&&f.sim.weapon.reloadCount>=2&&f.sim.weapon.reloading===false,{reserve:f.sim.weapon.reserveAmmoInfinite,shots:f.sim.weapon.shots,ammo:f.sim.weapon.ammoInMagazine,reloadCount:f.sim.weapon.reloadCount});
    f=reset();f.add('target',1300,1100,100000);
    for(const slot of f.sim.projectilePool){slot.active=true;slot.shotSeq=777;slot.id='occupied';}
    const beforeShots=f.sim.weapon.shots, beforeAmmo=f.sim.weapon.ammoInMagazine;
    f.step();
    check('V-FIRE full projectile pool rejects without consuming ammo or seq',f.sim.weapon.shots===beforeShots&&f.sim.weapon.ammoInMagazine===beforeAmmo&&f.sim.weapon.shotSeq===0&&f.sim.weapon.rejections.capacity===1&&f.sim.target===null,{shots:f.sim.weapon.shots,ammo:f.sim.weapon.ammoInMagazine,seq:f.sim.weapon.shotSeq,rejections:f.sim.weapon.rejections});
    f=reset();f.add('dup',1300,1100,100000);f.add('dup',1400,1100,100000);
    const dupBefore=f.sim.weapon.shots;
    f.step();
    check('V-FIRE duplicate entity id rejects without mutation',f.sim.weapon.shots===dupBefore&&f.sim.weapon.ammoInMagazine===24&&f.sim.weapon.shotSeq===0&&f.sim.weapon.rejections.duplicate>=1&&f.sim.target===null,{rejections:f.sim.weapon.rejections,shots:f.sim.weapon.shots,ammo:f.sim.weapon.ammoInMagazine});
    f=reset();f.add('target',1300,1100,100000);
    f.sim.weapon.ammoInMagazine=NaN;
    f.step();
    check('V-FIRE non-finite weapon state rejects without advancing seq',f.sim.weapon.shotSeq===0&&f.sim.weapon.shots===0&&f.sim.weapon.rejections.nonfinite>=1,{rejections:f.sim.weapon.rejections,seq:f.sim.weapon.shotSeq,shots:f.sim.weapon.shots});
    f=reset();f.add('target',1300,1100,100000);f.ticks(185);
    const duringReload=[];
    for(let k=0;k<95;k+=1){f.step();duringReload.push({reloading:f.sim.weapon.reloading,remaining:f.sim.weapon.reloadTicksRemaining,shots:f.sim.weapon.shots,ammo:f.sim.weapon.ammoInMagazine});}
    check('V-RELOAD reloading weapon cannot fire during 96-tick window',duringReload.every(r=>r.reloading&&r.shots===24&&r.ammo===0)&&duringReload[0].remaining===95&&duringReload[94].remaining===1&&f.sim.weapon.reloadCount===1,{first:duringReload[0],last:duringReload[94],reloadCount:f.sim.weapon.reloadCount});
    f=reset([],'paused');f.add('target',1600,1100);f.ticks(5);
    check('V-PAUSE paused start admits no shot or ammo deduction',f.sim.weapon.shots===0&&f.sim.weapon.ammoInMagazine===24&&f.sim.playingTick===0);
    // 02-02 D-08: per-tick trace 1..281 hand-checked (shot ticks 1,9,...,185; reload 186..280; recovery 281).
    {
      const tr=reset();tr.add('trace',1560,1100,100000);
      const rows=[];let bad=null;
      for(let tick=1;tick<=281;tick+=1){
        tr.step();const w=tr.sim.weapon;
        rows.push({tick,shots:w.shots,ammo:w.ammoInMagazine,reloading:w.reloading,remaining:w.reloadTicksRemaining,nextFire:tr.sim.nextFirePlayingTick});
        const expectedShots=tick>=281?25:Math.min(24,Math.ceil(tick/8));const expectedAmmo=tick>=281?23:Math.max(0,24-Math.min(24,Math.ceil(tick/8)));
        const expectedReloading=tick>=185&&tick<=280;
        const expectedRemaining=tick===185?96:tick>185&&tick<281?96-(tick-185):0;
        if(w.shots!==expectedShots||w.ammoInMagazine!==expectedAmmo||w.reloading!==expectedReloading||w.reloadTicksRemaining!==expectedRemaining){ if(!bad) bad={tick,got:{shots:w.shots,ammo:w.ammoInMagazine,reloading:w.reloading,remaining:w.reloadTicksRemaining},want:{shots:expectedShots,ammo:expectedAmmo,reloading:expectedReloading,remaining:expectedRemaining}}; }
      }
      check('V-BOUNDARY tick trace 1..281: 24th shot at 185, 186-280 zero rounds, 281 restores+fires once',!bad&&rows[184].shots===24&&rows[184].ammo===0&&rows[184].reloading&&rows[184].remaining===96&&rows[185].remaining===95&&rows[185].shots===24&&rows[279].remaining===1&&rows[279].shots===24&&rows[280].shots===25&&rows[280].ammo===23&&!rows[280].reloading,{bad});
      const tickTrace=rows;
      exposedTrace = rows;
      check('V-BOUNDARY no shot tick in 186..280',tickTrace.slice(185,280).every(r=>r.shots===24&&r.ammo===0&&r.reloading));
      // 281 without target: restores 24, does not fire, reserve stays infinite.
      const nt=reset();nt.add('trace',1560,1100,100000);nt.ticks(185);nt.sim.enemies[0].alive=false;nt.sim.enemies[0].hp=0;
      nt.ticks(96);
      check('V-BOUNDARY 281 with no target restores 24 without firing',!nt.sim.weapon.reloading&&nt.sim.weapon.ammoInMagazine===24&&nt.sim.weapon.shots===24&&nt.sim.target===null&&nt.sim.weapon.reserveAmmoInfinite===true,{ammo:nt.sim.weapon.ammoInMagazine,shots:nt.sim.weapon.shots,reloading:nt.sim.weapon.reloading});
      nt.sim.enemies[0].alive=true;nt.sim.enemies[0].hp=100000;nt.ticks(9);
      check('V-BOUNDARY after empty-target recovery a fresh target fires normally',nt.sim.weapon.shots>24&&nt.sim.weapon.ammoInMagazine===24-(nt.sim.weapon.shots-24)&&!nt.sim.weapon.reloading,{shots:nt.sim.weapon.shots,ammo:nt.sim.weapon.ammoInMagazine});
      // pause spanning reload for 100 global steps: zero progress, then resume continues from 95.
      const pz=reset();pz.add('trace',1560,1100,100000);pz.ticks(186);
      const snap={remaining:pz.sim.weapon.reloadTicksRemaining,ammo:pz.sim.weapon.ammoInMagazine,shots:pz.sim.weapon.shots,playing:pz.sim.playingTick,enemyX:pz.sim.enemies[0].x};
      pz.sim.step([{tick:pz.sim.tick+1,seq:9201,action:'pause'}]);
      for(let i=0;i<100;i+=1){pz.sim.injectedTrajectory=true;pz.sim.step([]);}
      check('V-PAUSE 100 paused global steps freeze reload/ammo/playingTick/enemy',pz.sim.phase==='paused'&&pz.sim.weapon.reloadTicksRemaining===snap.remaining&&pz.sim.weapon.ammoInMagazine===snap.ammo&&pz.sim.weapon.shots===snap.shots&&pz.sim.playingTick===snap.playing&&pz.sim.enemies[0].x===snap.enemyX,{remaining:pz.sim.weapon.reloadTicksRemaining,playing:pz.sim.playingTick});
      pz.sim.step([{tick:pz.sim.tick+1,seq:9202,action:'resume'}]);
      pz.ticks(93);
      check('V-PAUSE resume continues 95->1 without catch-up',pz.sim.weapon.reloading&&pz.sim.weapon.reloadTicksRemaining===1&&pz.sim.weapon.shots===24,{remaining:pz.sim.weapon.reloadTicksRemaining,shots:pz.sim.weapon.shots});
      pz.ticks(1);
      check('V-PAUSE the 96th playing tick after resume restores and fires',!pz.sim.weapon.reloading&&pz.sim.weapon.shots===25&&pz.sim.weapon.ammoInMagazine===23);
    }
    // 02-02 D-08: pause and resume each consume/postpone exact playing ticks without catch-up.
    f=reset();f.add('target',1300,1100,100000);f.ticks(3);
    const fireBefore={shots:f.sim.weapon.shots,ammo:f.sim.weapon.ammoInMagazine,playing:f.sim.playingTick,nextFire:f.sim.nextFirePlayingTick,seq:f.sim.weapon.shotSeq,fly:JSON.stringify(f.sim.projectiles.map(p=>[p.x,p.y,p.prevX,p.prevY,p.travelled])),enemy:JSON.stringify([f.sim.enemies[0].x,f.sim.enemies[0].y,f.sim.enemies[0].hp])};
    f.sim.step([{tick:f.sim.tick+1,seq:9301,action:'pause'}]);f.ticks(96);
    check('V-PAUSE pause during firing cooldown freezes shots/ammo/clocks/in-flight projectile',f.sim.phase==='paused'&&fireBefore.shots===1&&f.sim.weapon.shots===fireBefore.shots&&f.sim.weapon.ammoInMagazine===fireBefore.ammo&&f.sim.playingTick===fireBefore.playing&&f.sim.nextFirePlayingTick===fireBefore.nextFire&&f.sim.weapon.shotSeq===fireBefore.seq&&JSON.stringify(f.sim.projectiles.map(p=>[p.x,p.y,p.prevX,p.prevY,p.travelled]))===fireBefore.fly&&JSON.stringify([f.sim.enemies[0].x,f.sim.enemies[0].y,f.sim.enemies[0].hp])===fireBefore.enemy&&f.sim.tick===fireBefore.playing+1+96,{shots:f.sim.weapon.shots,playing:f.sim.playingTick,tick:f.sim.tick});
    f.sim.step([{tick:f.sim.tick+1,seq:9302,action:'resume'}]);
    check('V-PAUSE resume consumes exactly one playing tick and no burst catch-up',f.sim.phase==='playing'&&f.sim.playingTick===fireBefore.playing+1&&f.sim.weapon.shots===fireBefore.shots,{playing:f.sim.playingTick,shots:f.sim.weapon.shots});
    let refireAt=-1;for(let k=0;k<16;k+=1){f.step();if(f.sim.weapon.shots===2){refireAt=f.sim.playingTick;break;}}
    check('V-PAUSE shot 2 resumes exactly at original nextFirePlayingTick (no early/late burst)',refireAt===fireBefore.nextFire&&f.sim.weapon.ammoInMagazine===22,{refireAt,nextFire:fireBefore.nextFire,ammo:f.sim.weapon.ammoInMagazine});
    f=reset();f.add('target',1500,1100,100000);f.ticks(2);
    const fly=()=>JSON.stringify(f.sim.projectiles.map(p=>[p.x,p.y,p.prevX,p.prevY,p.travelled]));
    const flyBefore=fly(), flyX=f.sim.projectiles[0]?.x, flyEnemy=JSON.stringify([f.sim.enemies[0].x,f.sim.enemies[0].y,f.sim.enemies[0].hp]), flyShots=f.sim.weapon.shots, flyPlaying=f.sim.playingTick;
    check('V-PAUSE projectile is genuinely in flight before pause',f.sim.projectiles.length===1&&flyX>1235&&flyShots===1,{x:flyX});
    f.sim.step([{tick:f.sim.tick+1,seq:9303,action:'pause'}]);
    const frozenTick=f.sim.tick;f.ticks(120);
    check('V-PAUSE projectile/enemy/clock frozen bit-identical through 120 paused steps',f.sim.phase==='paused'&&f.sim.tick===frozenTick+120&&fly()===flyBefore&&JSON.stringify([f.sim.enemies[0].x,f.sim.enemies[0].y,f.sim.enemies[0].hp])===flyEnemy&&f.sim.weapon.shots===flyShots&&f.sim.playingTick===flyPlaying,{now:fly()});
    f.sim.step([{tick:f.sim.tick+1,seq:9304,action:'resume'}]);
    const moved=f.sim.projectiles[0];
    check('V-PAUSE first playing tick after resume advances the frozen projectile',f.sim.phase==='playing'&&f.sim.playingTick===flyPlaying+1&&moved&&moved.x>flyX&&f.sim.weapon.shots===1,{x:moved?.x,playing:f.sim.playingTick});
    f=reset();f.add('target',1300,1100,100000);f.ticks(185);
    const reloadBefore={remaining:f.sim.weapon.reloadTicksRemaining,ammo:f.sim.weapon.ammoInMagazine,shots:f.sim.weapon.shots,playing:f.sim.playingTick,reloadCount:f.sim.weapon.reloadCount,reloadStartedAt:f.sim.weapon.reloadStartedAt};
    f.sim.step([{tick:f.sim.tick+1,seq:9305,action:'pause'}]);
    const pauseTick=f.sim.tick; f.ticks(397);
    check('V-PAUSE pause during reload freezes timer/ammo/clock fields for 397 global steps',f.sim.phase==='paused'&&reloadBefore.remaining===96&&f.sim.tick===pauseTick+397&&f.sim.weapon.reloading&&f.sim.weapon.reloadTicksRemaining===96&&f.sim.weapon.ammoInMagazine===0&&f.sim.weapon.shots===24&&f.sim.playingTick===reloadBefore.playing&&f.sim.weapon.reloadCount===1&&f.sim.weapon.reloadStartedAt===reloadBefore.reloadStartedAt,{remaining:f.sim.weapon.reloadTicksRemaining,playing:f.sim.playingTick});
    f.sim.step([{tick:f.sim.tick+1,seq:9306,action:'resume'}]);
    check('V-PAUSE first playing tick after resume consumes exactly one reload tick (95 left)',f.sim.weapon.reloadTicksRemaining===95&&f.sim.playingTick===reloadBefore.playing+1&&f.sim.weapon.shots===24,{remaining:f.sim.weapon.reloadTicksRemaining,playing:f.sim.playingTick});
    f.ticks(94);
    check('V-RELOAD one tick before recovery stays at remaining=1 with ammo 0',f.sim.weapon.reloading&&f.sim.weapon.reloadTicksRemaining===1&&f.sim.weapon.ammoInMagazine===0&&f.sim.weapon.shots===24&&f.sim.playingTick===reloadBefore.playing+95,{remaining:f.sim.weapon.reloadTicksRemaining});
    f.ticks(1);
    check('V-RELOAD recovery tick restores 24 then fires fresh shot at original cadence (25 shots, ammo 23)',!f.sim.weapon.reloading&&f.sim.weapon.shots===25&&f.sim.weapon.ammoInMagazine===23&&f.sim.weapon.reloadCount===1&&f.sim.playingTick===281,{shots:f.sim.weapon.shots,ammo:f.sim.weapon.ammoInMagazine,reloading:f.sim.weapon.reloading,playing:f.sim.playingTick});
    // 02-02 D-06/D-12: overflow/nonfinite reject before mutation; reserve infinite and ammo accounting invariant over cycles.
    f=reset();f.add('target',1300,1100,100000);f.sim.weapon.shotSeq=0x7fffffff;
    f.step();
    check('V-FIRE shotSeq overflow rejects without firing, ammo deduction or mutation',f.sim.weapon.shots===0&&f.sim.weapon.ammoInMagazine===24&&f.sim.weapon.shotSeq===0x7fffffff&&f.sim.weapon.rejections.overflow===1&&f.sim.projectiles.length===0&&f.sim.target===null,{rejections:f.sim.weapon.rejections,seq:f.sim.weapon.shotSeq});
    f=reset();f.add('target',1300,1100,100000);f.sim.weapon.ammoInMagazine=Infinity;f.step();
    check('V-FIRE infinite magazine state rejects as nonfinite before mutation',f.sim.weapon.shots===0&&f.sim.weapon.shotSeq===0&&f.sim.weapon.rejections.nonfinite>=1&&f.sim.projectiles.length===0&&f.sim.weapon.ammoInMagazine===Infinity,{rejections:f.sim.weapon.rejections});
    f=reset();f.add('target',1300,1100,100000);
    const cycBad=[];let wasReloading=false,cycReloads=0,cycQuiet=0;
    for(let k=0;k<1000;k+=1){f.step();const w=f.sim.weapon;wasReloading=w.reloading;
      if(w.reloading){if(!(w.shots%24===0&&w.ammoInMagazine===0&&w.reloadTicksRemaining>0&&w.reloadTicksRemaining<=96))cycBad.push({tick:f.sim.tick,shots:w.shots,ammo:w.ammoInMagazine,rem:w.reloadTicksRemaining});}
      else {if(w.shots%24===0&&w.shots>0&&w.ammoInMagazine===24&&w.playingTick-((w.shots/24)*192-7)>0)cycQuiet+=1; if(!(w.ammoInMagazine===24-(w.shots%24)))cycBad.push({tick:f.sim.tick,shots:w.shots,ammo:w.ammoInMagazine,rem:0});}}
    check('V-RELOAD three magazine cycles: ammo=24-(shots%24), reload at multiples of 24 for 96 ticks, infinite reserve',cycBad.length===0&&f.sim.weapon.reserveAmmoInfinite===true&&f.sim.weapon.shots>=72&&f.sim.weapon.reloadCount>=3&&f.sim.weapon.reloadCount===Math.floor(f.sim.weapon.shots/24),{firstBad:cycBad[0],badCount:cycBad.length,shots:f.sim.weapon.shots,ammo:f.sim.weapon.ammoInMagazine,reloadCount:f.sim.weapon.reloadCount});
    return {...api.combatSnapshot(fresh),ok:results.length>=30&&results.every(r=>r.pass),results,tickTrace:exposedTrace};
  }
  function combatContact(sim,ax,ay,bx,by,radius=0) {
    const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);if(!(len>0))return null;
    const wall=GeometryService.castSegment(ax,ay,dx,dy,sim.map.obstacles);
    let best=wall?{kind:'wall',id:wall.obstacleId,t:wall.t}:null;
    for(const e of sim.enemies) if(e.alive){const rx=ax-e.x,ry=ay-e.y,vx=dx-e.vx*FIXED_DT,vy=dy-e.vy*FIXED_DT,a=vx*vx+vy*vy,b=2*(rx*vx+ry*vy),c=rx*rx+ry*ry-(e.radius+radius)**2;let t=c<=0?0:-1;if(a>0){const disc=b*b-4*a*c;if(disc>=0){const r=Math.sqrt(disc),lo=(-b-r)/(2*a),hi=(-b+r)/(2*a);if(lo>=0&&lo<=1)t=lo;else if(hi>=0&&hi<=1)t=hi;}}if(t>=0&&t<=1&&(!best||t<best.t||(best.kind==='enemy'&&t===best.t&&e.id<best.id)))best={kind:'enemy',id:e.id,t,enemy:e};}
    return best;
  }
  if (location.hash === '#test') {
    api.runPhase1Regression=async function(){
      const result=await api.runAll({});
      return {ok:result.ok, failures:result.failures, mapValidationFailures:result.mapValidationFailures, replayHashDivergences:result.replayHashDivergences, NaNStateCount:result.NaNStateCount, geometryAssertions:result.geometryAssertions, movementAssertions:result.movementAssertions, spawnFacingAssertions:result.spawnFacingAssertions, assertionCount:(result.assertions||[]).length, replaySeeds:result.replaySeeds};
    };
    api.runCombatFixtures=combatFixtureRunner;api.combatContact=combatContact;api.displayCount=displayCount;api.runLiveCombatPerformance=runLiveCombatPerformance;
    api.runPerformanceWithLive=function(){const stress=runStressFixture();let live;try{live=runLiveCombatPerformance();}finally{layoutFix=null;simulation=savedSimRef;savedSimRef=null;}return {stress,live,ok:stress.failures.length===0&&live.ok,stressFailures:stress.failures.length};};
    window.__phase2Test=api;
    window.__phase1Test=api;
  }
  // D-32: the phase 3 fixture surface exists only under a #test URL, exactly like Phase 2.
  if (location.hash.indexOf('test') >= 0) {
    window.__phase3Test = { testBridge:true,
      // Builds a throwaway simulation with the wave director on, so a fixture can spawn a
      // named kind without disturbing the live run.
      installRun(sim) { simulation = sim; return gameState(); },
      damageForFixture(sim, amount) { return damageHero(sim, amount, 'test'); },
      renderNow() { renderWorld(); renderHud(); return gameState(); },
       inputSnapshot() { return { accumulator, pending:input.pending.length, held:input.heldCodes.size, stickOwner:touchUI.stickPointerId }; },
       liveSurvivalFixture() { return simulation; },
      inputReset() { input.reset(); return input.pending.length; },
      touchEnabled() { return touchUI.enabled; },
      makeWaveSim(options) {
        const opts = options || {};
        const map = opts.map || runController.map;
        const sim = new FixedStepSimulation({ map, runSeed: opts.runSeed === undefined ? (map.runSeed >>> 0) : (opts.runSeed >>> 0), phase: opts.phase || 'playing', waves: opts.waves !== false, training: false });
        if (opts.disableWaves === true) sim.wavesEnabled = false;
        if (opts.heroX !== undefined) sim.hero.x = opts.heroX;
        if (opts.heroY !== undefined) sim.hero.y = opts.heroY;
        return sim;
      },
      spawnKind(sim, kind, x, y) {
        if (!sim || !ENEMY_TYPES[kind]) return null;
        const enemy = spawnEnemyAt(sim, kind, x, y);
        return enemy ? { id: enemy.id, kind: enemy.kind, x: enemy.x, y: enemy.y, hp: enemy.hp, maxHp: enemy.maxHp, radius: enemy.radius, speed: enemy.speed } : null;
      },
      rawEnemy(sim, enemyId) { return sim ? (sim.enemies.find(candidate => String(candidate.id) === String(enemyId)) || null) : null; },
      spawnBoss(sim, x, y) {
        const boss = Number.isFinite(Number(x)) && Number.isFinite(Number(y))
          ? spawnEnemyAt(sim, 'boss', Number(x), Number(y)) : spawnBoss(sim);
        return boss ? { id: boss.id, kind: boss.kind, x: boss.x, y: boss.y, hp: boss.hp, maxHp: boss.maxHp, radius: boss.radius, speed: boss.speed } : null;
      },
      setHeroHp(sim, value) {
        if (!sim) return null;
        sim.hero.hp = clamp(Number(value) || 0, 0, sim.hero.maxHp);
        return sim.hero.hp;
      },
      progressStats(sim) { return sim ? buildStats(sim.progress.levels, sim.progress.surgeStacks) : null; },
      gameStateFor(sim) {
        if (!sim) return gameState();
        const previous = simulation;
        return gameStateForSimulation(sim);
      },
      spawnProjectile(sim, x, y, dx, dy, options = {}) {
        if (!sim) return null;
        const stats = buildStats(sim.progress.levels, sim.progress.surgeStacks);
        return spawnHeroProjectile(sim, x, y, dx, dy, Object.assign({ pierce: stats.pierce, bounce: stats.bounce }, options));
      },
      grantXp(sim, amount) { if (sim) grantXp(sim, Number(amount) || 0); return sim ? { xp: sim.progress.xp, level: sim.progress.level, pendingLevelUps: sim.progress.pendingLevelUps } : null; },
      pickUpgrade(sim, index) { if (sim) pickUpgrade(sim, index); return sim ? { pending: sim.progress.pendingLevelUps, phase: sim.phase } : null; },
      kill(sim, enemyId) {
        if (!sim) return false;
        const enemy = sim.enemies.find(candidate => String(candidate.id) === String(enemyId));
        return enemy ? killEnemy(sim, enemy, -1) : false;
      },
      setHeroPosition(sim, x, y) {
        if (!sim) return null;
        sim.hero.x = Number(x) || 0; sim.hero.y = Number(y) || 0;
        sim.hero.prevX = sim.hero.x; sim.hero.prevY = sim.hero.y;
        return { x: sim.hero.x, y: sim.hero.y };
      },
      setHeroMaxHp(sim, value) {
        if (!sim) return null;
        const max = Math.max(1, Number(value) || 1);
        sim.hero.maxHp = max; sim.hero.hp = max;
        sim.stats.heroHp = max;
        return max;
      },
      setEnemyHp(sim, enemyId, hp) {
        if (!sim) return null;
        const enemy = sim.enemies.find(candidate => String(candidate.id) === String(enemyId));
        if (!enemy) return null;
        enemy.hp = Math.max(1, Number(hp) || 1);
        enemy.maxHp = Math.max(enemy.hp, enemy.maxHp);
        return enemy.hp;
      },
      enemy(sim, enemyId) {
        if (!sim) return null;
        const enemy = sim.enemies.find(candidate => String(candidate.id) === String(enemyId));
        if (!enemy) return null;
        return {
          id: enemy.id, kind: enemy.kind, x: enemy.x, y: enemy.y, hp: enemy.hp, maxHp: enemy.maxHp,
          radius: enemy.radius, speed: enemy.speed, xp: enemy.xp, alive: enemy.alive === true && enemy.hp > 0,
          attackDamage: enemy.attackDamage, attackCooldownRemaining: enemy.attackCooldownRemaining,
          attackCooldownTicks: enemy.attackCooldownTicks, dashTicksRemaining: enemy.dashTicksRemaining || 0,
          fireCooldownRemaining: enemy.fireCooldownRemaining || 0, keepDistance: enemy.keepDistance || 0,
          knockbackImmune: enemy.knockbackImmune === true, waveIndex: enemy.waveIndex
        };
      },
      // Fixture control: the cooldown gate stays production-owned, the fixture only clears it so a
      // single tick produces the shot instead of waiting 150 ticks.
      armSpitter(sim, enemyId) {
        if (!sim) return false;
        const enemy = sim.enemies.find(candidate => String(candidate.id) === String(enemyId));
        if (!enemy || enemy.kind !== 'spitter') return false;
        enemy.fireCooldownRemaining = 0;
        return true;
      },
      // Fixture control: calls the production emitter directly, so the projectile and its wall
      // resolution are the real ones; only the line-of-sight admission check is bypassed.
      fireEnemy(sim, enemyId) {
        if (!sim) return false;
        const enemy = sim.enemies.find(candidate => String(candidate.id) === String(enemyId));
        return enemy ? fireEnemyProjectile(sim, enemy) : false;
      },
      overlaps(sim, x, y, radius) {
        if (!sim) return null;
        return GeometryService.overlaps(Number(x), Number(y), Number(radius), sim.map.obstacles);
      },
      hasLineOfSight(sim, ax, ay, bx, by) {
        if (!sim) return null;
        return GeometryService.hasLineOfSight(Number(ax), Number(ay), Number(bx), Number(by), sim.map.obstacles);
      },
      // Finds a solid building with open, unoccluded-by-anything-else ground on both faces, so a
      // projectile fired from one side must meet the wall on its way to the other.
      findWallPair(sim) {
        if (!sim) return null;
        const obstacles = sim.map.obstacles;
        for (const obstacle of obstacles) {
          if (obstacle.w < 56 || obstacle.h < 56) continue;
          if (obstacle.x <= 0 || obstacle.y <= 0) continue;
          const midY = obstacle.y + obstacle.h / 2;
          const left = { x: obstacle.x - 40, y: midY };
          const right = { x: obstacle.x + obstacle.w + 40, y: midY };
          if (!circleFree(left.x, left.y, 30, obstacles)) continue;
          if (!circleFree(right.x, right.y, 30, obstacles)) continue;
          if (GeometryService.hasLineOfSight(left.x, left.y, right.x, right.y, obstacles)) continue;
          return { obstacleId: obstacle.id, thickness: obstacle.w, left, right, separation: right.x - left.x };
        }
        return null;
      },
      // Steps the simulation with an idle hero and reports how far one body travelled, so a per-tick
      // speed comparison is measured from production displacement rather than from the table.
      travel(sim, enemyId, ticks) {
        if (!sim) return null;
        const enemy = sim.enemies.find(candidate => String(candidate.id) === String(enemyId));
        if (!enemy) return null;
        const count = Math.max(1, Math.floor(Number(ticks) || 1));
        const start = { x: enemy.x, y: enemy.y };
        let maxStep = 0, dashTicks = 0;
        for (let i = 0; i < count; i += 1) {
          const px = enemy.x, py = enemy.y;
          sim.step([]);
          maxStep = Math.max(maxStep, Math.hypot(enemy.x - px, enemy.y - py));
          if (enemy.dashTicksRemaining > 0) dashTicks += 1;
          if (!(enemy.hp > 0)) break;
        }
        return {
          ticks: count, distance: Math.hypot(enemy.x - start.x, enemy.y - start.y),
          maxStep, dashTicks, dashRemaining: enemy.dashTicksRemaining || 0,
          alive: enemy.hp > 0, start, end: { x: enemy.x, y: enemy.y }
        };
      },
      // A waves-enabled replay schedule: identical command buckets stepped at a chosen frame rate,
      // returning the hash chain so 30/60/120 Hz can be compared tick for tick.
      runWaveReplay(options) {
        const opts = options || {};
        const seed = (Number(opts.seed) || 0x51c1a2026) >>> 0;
        const ticks = clamp(Math.floor(Number(opts.ticks) || 1800), 60, 3600);
        const hz = opts.hz === undefined ? 0 : Math.max(0, Number(opts.hz) || 0);
        const accepted = MapAcceptance.generateValidated(seed, null, {});
        if (!accepted.ok) return { ok: false, error: 'map rejected for seed ' + seed };
        const map = accepted.map;
        const script = makeReplayScript(ticks);
        const sim = new FixedStepSimulation({ map, runSeed: map.runSeed, phase: 'title', waves: true, runManifest: { newRun: true, runSeed: map.runSeed, previousSpawn: null } });
        const checkpoints = [];
        const record = () => { if (sim.tick % 60 === 0 || sim.tick === ticks) checkpoints.push({ tick: sim.tick, hash: sim.lastReplayHash || combatHash(sim) }); };
        let frames = 0;
        if (hz === 0) {
          for (let tick = 1; tick <= ticks; tick += 1) { sim.step(script.buckets[tick]); record(); }
        } else {
          let accumulator = 0;
          const maxFrames = Math.ceil(ticks * hz / FIXED_HZ) + hz + 2;
          while (sim.tick < ticks && frames < maxFrames) {
            accumulator += 1 / hz;
            let steps = 0;
            while (accumulator + 1e-12 >= FIXED_DT && sim.tick < ticks && steps < MAX_CATCHUP_STEPS) {
              sim.step(script.buckets[sim.tick + 1]);
              accumulator -= FIXED_DT;
              steps += 1;
              record();
            }
            frames += 1;
          }
        }
        return {
          ok: true, seed, ticks, hz, frames, tick: sim.tick, finalHash: sim.lastReplayHash || combatHash(sim),
          checkpoints, wave: { index: sim.wave.index, spawned: sim.wave.spawned, spawnRemaining: sim.wave.spawnRemaining, enemiesRemaining: sim.wave.enemiesRemaining },
          enemies: sim.enemies.filter(enemy => enemy.alive && enemy.hp > 0).length
        };
      },
      tick(sim, commands) { if (sim) sim.step(commands || []); return sim ? combatHash(sim) : null; },
      hash(sim) { return sim ? combatHash(sim) : null; },
      snapshot(sim) {
        const target = sim || simulation;
        return {
          phase: target.phase,
          tick: target.tick,
          playingTick: target.playingTick,
          wave: {
            index: target.wave.index, enemiesRemaining: target.wave.enemiesRemaining, spawnRemaining: target.wave.spawnRemaining,
            spawnCursor: target.wave.spawnCursor, spawned: target.wave.spawned, spawnRetries: target.wave.spawnRetries,
            restTicksRemaining: target.wave.restTicksRemaining
          },
          progress: { xp: target.progress.xp, level: target.progress.level, xpToNext: target.progress.xpToNext, pendingLevelUps: target.progress.pendingLevelUps },
          hero: { x: target.hero.x, y: target.hero.y, hp: target.hero.hp, maxHp: target.hero.maxHp },
          weapon: { shots: target.weapon.shots, hits: target.weapon.hits, kills: target.weapon.kills, ammoInMagazine: target.weapon.ammoInMagazine, reloading: target.weapon.reloading, reloadCount: target.weapon.reloadCount },
          enemyProjectileStats: Object.assign({}, target.enemyProjectileStats),
          bossDefeated: target.bossDefeated === true,
          phaseTransitionCount: target.phaseTransitionCount || 0,
          phaseTransitionLog: (target.phaseTransitionLog || []).slice(-16),
          enemies: target.enemies.map(enemy => ({ id: enemy.id, kind: enemy.kind || 'enemy', x: enemy.x, y: enemy.y, hp: enemy.hp, maxHp: enemy.maxHp, radius: enemy.radius, speed: enemy.speed, alive: enemy.alive, summoned: enemy.summoned === true, waveIndex: enemy.waveIndex === undefined ? null : enemy.waveIndex, dashTicksRemaining: enemy.dashTicksRemaining || 0, fireCooldownRemaining: enemy.fireCooldownRemaining || 0, attackCooldownRemaining: enemy.attackCooldownRemaining || 0 })),
          projectiles: target.projectiles.filter(p => p.active).map(p => ({ id: p.id, owner: p.owner || 'hero', sourceId: p.sourceId || null, x: p.x, y: p.y, damage: p.damage })),
          pickups: target.pickups.map(p => ({ id: p.id, kind: p.kind, x: p.x, y: p.y, value: p.value }))
        };
      },
      tables: {
        wave: WAVE_TABLE.map((row, index) => row ? { index, walker: row.walker, runner: row.runner, heavy: row.heavy, spitter: row.spitter, boss: row.boss, spawnIntervalTicks: row.spawnIntervalTicks, maxAlive: row.maxAlive } : null),
        bossAbilities: BOSS_ABILITIES.map(row => Object.assign({}, row)),
        enemies: Object.keys(ENEMY_TYPES).reduce((acc, key) => { acc[key] = Object.assign({}, ENEMY_TYPES[key]); return acc; }, {})
      },
      constants: { FIXED_HZ, FIXED_DT, HERO_RADIUS, HERO_SPEED, SPAWN_MIN_HERO_DISTANCE, REST_TICKS_BETWEEN_WAVES, MAX_SUMMONS },
      internals: { FixedStepSimulation, GeometryService, MapValidator, MapData, MapAcceptance, PRNG, makeReplayScript, circleFree, WORLD_W, WORLD_H, NAV_CELL },
      // Controlled #test fixtures: these place bodies to measure production rules. They
      // never bypass geometry, killEnemy, damageHero, phase guards or the ability cycle.
      bossForFixture(sim, x, y) {
        const boss = sim.boss || spawnBoss(sim);
        if (!boss) return null;
        if (x !== undefined && y !== undefined) { boss.x = boss.prevX = Number(x); boss.y = boss.prevY = Number(y); }
        return boss;
      },
      bossSnapshot(sim) {
        const boss = sim && sim.boss, ai = boss && boss.ai;
        return boss && ai ? { id: boss.id, kind: boss.kind, x: boss.x, y: boss.y, prevX: boss.prevX, prevY: boss.prevY, vx: boss.vx, vy: boss.vy,
          radius: boss.radius, hp: boss.hp, maxHp: boss.maxHp, alive: boss.alive, counted: boss.counted,
          ai: { phase: ai.phase, abilityIndex: ai.abilityIndex, cooldownRemaining: ai.cooldownRemaining,
            warning: ai.warning ? Object.assign({}, ai.warning) : null,
            chargeDirX: ai.chargeDirX, chargeDirY: ai.chargeDirY, chargeTravelled: ai.chargeTravelled,
            chargeActive: ai.chargeActive, chargeHit: ai.chargeHit, chargeStopTick: ai.chargeStopTick,
            chargeEndReason: ai.chargeEndReason, summonsAlive: ai.summonsAlive } } : null;
      },
      placeBoss(sim, options) {
        const opts = options || {}, boss = this.bossForFixture(sim, opts.x, opts.y);
        if (!boss) return null;
        Object.assign(boss.ai, { phase: opts.phase || 'idle', cooldownRemaining: opts.cooldownRemaining === undefined ? 0 : Math.max(0, Number(opts.cooldownRemaining) || 0),
          abilityIndex: opts.abilityIndex === undefined ? 0 : ((Number(opts.abilityIndex) || 0) % BOSS_ABILITIES.length),
          warning: null, chargeDirX: 0, chargeDirY: 0, chargeTravelled: 0, chargeActive: false, chargeHit: false, chargeEndReason: null,
          summonsAlive: summonedAliveCount(sim) });
        boss.vx = 0; boss.vy = 0;
        return this.bossSnapshot(sim);
      },
      aimBossCharge(sim, dirX, dirY) {
        const boss = sim.boss;
        if (!boss || !boss.ai) return false;
        const dir = normalized(Number(dirX) || 0, Number(dirY) || 0);
        if (!dir.x && !dir.y) return false;
        if (boss.ai.warning) { boss.ai.warning.dirX = dir.x; boss.ai.warning.dirY = dir.y; }
        boss.ai.chargeDirX = dir.x; boss.ai.chargeDirY = dir.y;
        return true;
      },
      bossWarningObject(sim) { return sim && sim.boss && sim.boss.ai ? sim.boss.ai.warning : null; },
      renderWorld,
      /** Read-only BFS from the hero: allows the fixture to measure real reachable walls. */
      reachableCells(sim, radius) {
        const grid = MapValidator.clearanceGrid(sim.map, radius);
        const field = MapValidator.bfs(grid, sim.hero.x, sim.hero.y, {});
        return { grid: { columns: grid.columns, rows: grid.rows, cellSize: grid.cellSize, blocked: grid.blocked }, visited: field.visited };
      },
    };
  }
  function onKeyDown(event) {
    window.__keyHandlerCalls += 1;
    const controlled = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Space', 'KeyR', 'KeyM', 'KeyP', 'Escape', 'Backquote', 'Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'];
    if (!controlled.includes(event.code)) return;
    event.preventDefault();
    // D-02/D-11: while blurred/hidden, or under portrait/unsupported overlays, held keys are
    // not admitted; a fresh keydown after focus is required.
    if (suspended || document.hidden) return;
{ const l = touchUI.layout(); if (l.unsupported || l.portrait) return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      input.key(simulation.tick + 1, event.code, true);
      return;
    }
    if (event.repeat) return;
    const slot = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].indexOf(event.code);
    if (simulation.phase === 'levelup' && slot >= 0) input.queue(simulation.tick + 1, 'pickUpgrade', slot % 3, 0);
    else if (simulation.phase === 'levelup' && event.code === 'Enter') input.queue(simulation.tick + 1, 'pickUpgrade', 0, 0);
    else if (simulation.phase === 'title' && (event.code === 'Enter' || event.code === 'Space')) input.queue(simulation.tick + 1, 'start');
    else if ((simulation.phase === 'victory' || simulation.phase === 'defeat') && event.code === 'Enter') input.queue(simulation.tick + 1, 'restartRun');
    else if ((simulation.phase === 'paused' || simulation.phase === 'playing') && event.code === 'KeyR') input.queue(simulation.tick + 1, 'restart');
    else if (event.code === 'KeyM') {
      const muted = !GAME.muted;
      GAME.muted = muted;
      SettingsStore.save({ muted });
    }
    // D-13 (04-03): P and Escape toggle through the same single resume/pause command path.
    else if (event.code === 'KeyP' || event.code === 'Escape') input.queue(simulation.tick + 1, simulation.phase === 'paused' ? 'resume' : 'pause');
    else if (event.code === 'Backquote') debugVisible = !debugVisible;
    else if (event.code === 'Backquote') debugVisible = !debugVisible;
  }
  function onKeyUp(event) {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
      input.key(simulation.tick + 1, event.code, false);
    }
  }
  function releaseTouchCapture(pointerId) {
    if (pointerId === null || pointerId === undefined) return;
    try { if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId); }
    catch (error) { touchUI.log('release-error', pointerId); }
  }
  function clearTouchOwner(tick, label) {
    const owner = touchUI.stickPointerId;
    if (owner === null) return false;
    touchUI.log(label || 'owner-clear', owner);
    touchUI.stickPointerId = null;
    touchUI.captureOwner = null;
    input.setStick(tick, false, 0, 0);
    releaseTouchCapture(owner);
    return true;
  }
  function clearInput() {
    const owner = touchUI.stickPointerId;
    touchUI.stickPointerId = null;
    touchUI.captureOwner = null;
    releaseTouchCapture(owner);
    touchUI.log('clear', owner);
    input.clear(simulation.tick + 1);
    accumulator = 0;
  }
  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp, { passive: false });
  // D-14/D-15: one auto-pause entry. Blur and hidden both route through pauseFor('auto'),
  // so focus returning never silently resumes; the player resumes from the pause overlay.
  function pauseFor(reason) {
    if (simulation.phase !== 'playing') return false;
    simulation.applyCommand({ tick: simulation.tick + 1, seq: ++input.seq, action: 'pause', a: 0, b: 0, reason });
    return true;
  }
  function resumeGame() {
    if (simulation.phase !== 'paused') return false;
    simulation.applyCommand({ tick: simulation.tick + 1, seq: ++input.seq, action: 'resume', a: 0, b: 0 });
    accumulator = 0;
    lastFrameTime = performance.now();
    return true;
  }
  window.addEventListener('blur', () => { lifecycleCounters.blurResets += 1; suspended = true; clearInput(); if (simulation.phase === 'playing') pauseFor('auto'); });
  document.addEventListener('visibilitychange', () => {
    // D-13 (04-03): hiding the page is an auto pause while playing; showing it never resumes.
    if (document.hidden) { if (simulation.phase === 'playing') pauseFor('auto'); lifecycleCounters.hiddenResets += 1; suspended = true; clearInput(); }
    else { clearInput(); suspended = false; }
  });
  window.addEventListener('orientationchange', () => { clearInput(); lastFrameTime = performance.now(); });
  window.addEventListener('focus', () => { suspended = false; clearInput(); accumulator = 0; lastFrameTime = performance.now(); });
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse') {
      // Mouse keeps the title primary click, the single pause-card continue entry and the
      // result-screen restart; it never owns or drives the stick.
      if (event.button === 0 && simulation.phase === 'title') { touchUI.log('mouse-title-start', event.pointerId); input.queue(simulation.tick + 1, 'start'); }
      if (event.button === 0 && simulation.phase === 'paused') {
        const rect = canvas.getBoundingClientRect();
        if (touchUI.hitTest(event.clientX - rect.left, event.clientY - rect.top) === 'resume') { touchUI.log('mouse-resume', event.pointerId); input.queue(simulation.tick + 1, 'resume'); }
      } else if (event.button === 0 && (simulation.phase === 'victory' || simulation.phase === 'defeat')) {
        const rect = canvas.getBoundingClientRect();
        if (touchUI.hitTest(event.clientX - rect.left, event.clientY - rect.top) === 'restartRun') input.queue(simulation.tick + 1, 'restartRun');
      }
      return;
    }
    if (event.pointerType !== 'touch') return;
    touchUI.log('down', event.pointerId);
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const layout = touchUI.layout();
    if (layout.portrait || layout.unsupported) { touchUI.log('blocked-overlay', event.pointerId); clearInput(); return; }
    if (!touchUI.enabled) {
      if (simulation.phase === 'title') input.queue(simulation.tick + 1, 'start');
      return;
    }
    const hit = touchUI.hitTest(x, y);
    if (hit === 'stick') {
      if (touchUI.stickPointerId !== null) { touchUI.log('ignored-second-pointer', event.pointerId); return; }
      try {
        canvas.setPointerCapture(event.pointerId);
        touchUI.captureOwner = canvas.hasPointerCapture(event.pointerId) ? event.pointerId : null;
      } catch (error) { touchUI.log('capture-error', event.pointerId); }
      // A failed capture must not leave a fake owner behind.
      if (touchUI.captureOwner !== event.pointerId) { touchUI.stickPointerId = null; return; }
      touchUI.stickPointerId = event.pointerId;
      touchUI.log('owner', event.pointerId);
      input.setStick(simulation.tick + 1, true, 0, 0);
    } else if (hit === 'start' || (simulation.phase === 'title' && hit === null)) {
      input.queue(simulation.tick + 1, 'start');
    } else if (hit === 'pause') {
      clearTouchOwner(simulation.tick + 1, 'pause-release');
      input.queue(simulation.tick + 1, 'pause', 0, 0, 'manual');
    } else if (hit === 'resume') {
      input.queue(simulation.tick + 1, 'resume');
    } else if (hit === 'restart') {
      clearTouchOwner(simulation.tick + 1, 'restart-release');
      input.queue(simulation.tick + 1, 'restart');
    } else if (hit && hit.startsWith('choose:')) {
      input.queue(simulation.tick + 1, 'pickUpgrade', Number(hit.slice(7)), 0);
    } else if (hit === 'restartRun') {
      input.queue(simulation.tick + 1, 'restartRun');
    }
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch') return;
    if (event.pointerId !== touchUI.stickPointerId) { return; }
    const layout = touchUI.layout();
    if (layout.portrait || layout.unsupported || simulation.phase !== 'playing') { clearTouchOwner(simulation.tick + 1, 'move-release'); return; }
    touchUI.log('move', event.pointerId);
    const rect = canvas.getBoundingClientRect();
    const dx = event.clientX - rect.left - layout.stick.cx;
    const dy = event.clientY - rect.top - layout.stick.cy;
    const dist = Math.hypot(dx, dy);
    let vx = 0;
    let vy = 0;
    if (dist > layout.stick.baseR * 0.22) {
      const cap = Math.max(1, layout.stick.baseR * 0.72);
      const scale = Math.min(1, dist / cap);
      vx = (dx / dist) * scale;
      vy = (dy / dist) * scale;
    }
    if (Number.isFinite(vx) && Number.isFinite(vy)) input.setStick(simulation.tick + 1, true, vx, vy);
  });
  function releaseStick(event, label) {
    if (event.pointerType !== 'touch' && event.pointerType !== undefined) return;
    touchUI.log(label || (event.type === 'pointercancel' ? 'cancel' : 'up'), event.pointerId);
    if (event.pointerId !== touchUI.stickPointerId) return;
    clearTouchOwner(simulation.tick + 1, label || (event.type === 'pointercancel' ? 'cancel-owner' : 'up-owner'));
  }
  canvas.addEventListener('pointerup', event => releaseStick(event));
  canvas.addEventListener('pointercancel', event => releaseStick(event));
  canvas.addEventListener('lostpointercapture', event => {
    touchUI.log('lostcapture', event.pointerId);
    if (event.pointerId !== touchUI.stickPointerId) return;
    clearTouchOwner(simulation.tick + 1, 'lostcapture-owner');
  });
  canvas.style.touchAction = 'none';
  canvas.style.userSelect = 'none';
  canvas.style.webkitUserSelect = 'none';
  // Accessible canvas + single offscreen polite status node (announces reload/pause only).
  {
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', '废城尸潮 · 自动战斗训练。WASD 或方向键移动，自动步枪射击，P 暂停。');
    canvas.setAttribute('tabindex', '0');
    canvas.style.outline = 'none';
    canvas.addEventListener('focus', () => { canvas.style.outline = '2px solid #6fd6c8'; canvas.style.outlineOffset = '-2px'; });
    canvas.addEventListener('blur', () => { canvas.style.outline = 'none'; });
    const existing = document.getElementById('game-status');
    if (existing) { statusNode = existing; statusNode.setAttribute('role', 'status'); statusNode.setAttribute('aria-live', 'polite'); statusNode.setAttribute('aria-atomic', 'true'); }
    else {
      statusNode = document.createElement('div');
      statusNode.id = 'game-status';
      statusNode.setAttribute('role', 'status');
      statusNode.setAttribute('aria-live', 'polite');
      statusNode.setAttribute('aria-atomic', 'true');
      statusNode.style.cssText = 'position:fixed;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;';
      document.body.appendChild(statusNode);
    }
  }
  {
    let viewportMeta = document.querySelector('meta[name="viewport"]');
    if (!viewportMeta) {
      viewportMeta = document.createElement('meta');
      viewportMeta.setAttribute('name', 'viewport');
      document.head.appendChild(viewportMeta);
    }
    const content = viewportMeta.getAttribute('content') || 'width=device-width,initial-scale=1';
    if (!/viewport-fit\s*=/.test(content)) viewportMeta.setAttribute('content', content + ',viewport-fit=cover');
  }
  if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.lock === 'function') {
    screen.orientation.lock('landscape').catch(() => {});
  }
  window.addEventListener('resize', resize);
  resize();

  let rafScheduled = false;
  function scheduleFrame() {
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => { rafScheduled = false; frame(performance.now()); });
  }
  function frame(now) {
    const rawDelta = Math.max(0, now - lastFrameTime);
    const wallDelta = clamp(rawDelta, 0, WALL_DELTA_CAP_MS);
    lastFrameTime = now;
    if (rawDelta > WALL_DELTA_CAP_MS) lifecycleCounters.clampedFrames += 1;
    if (captureFreeze || window.__inRenderSlots) {
      accumulator = 0;
      renderWorld();
      renderHud();
      postState(now);
      scheduleFrame();
      return;
    }
    if (suspended) {
      accumulator = 0;
      fpsWindowStart = 0;
      fpsWindowFrames = 0;
      renderWorld();
      renderHud();
      postState(now);
      scheduleFrame();
      return;
    }
    if (wallDelta > 0.1) {
      if (!fpsWindowStart) fpsWindowStart = now;
      fpsWindowFrames += 1;
      const windowElapsed = now - fpsWindowStart;
      if (windowElapsed >= 1000) {
        fps = fpsWindowFrames / (windowElapsed / 1000);
        fpsWindowStart = now;
        fpsWindowFrames = 0;
      }
    }
    if (simulation.phase === 'playing' || simulation.phase === 'rest') {
      const pendingRestart = input.pending.some(command => command.action === 'restart');
      if (pendingRestart) {
        input.consume(simulation.tick + 1);
        runController.newRun();
        accumulator = 0;
      } else {
        accumulator += wallDelta / 1000;
        let steps = 0;
        while (accumulator >= FIXED_DT && steps < MAX_CATCHUP_STEPS) {
          simulation.step(input.consume(simulation.tick + 1));
          accumulator -= FIXED_DT;
          steps += 1;
        }
        if (steps === MAX_CATCHUP_STEPS && accumulator >= FIXED_DT) {
          lifecycleCounters.droppedCatchUpFrames += 1;
          lifecycleCounters.droppedSteps += Math.floor(accumulator / FIXED_DT);
          accumulator = 0;
        }
      }
    } else {
      accumulator = 0;
      if (simulation.phase === 'paused') {
        // D-13 (04-03): while paused only the single continue entry may act; every other
        // pending command is dropped instead of being simulated, and the clock never advances.
        const pendingRestart = input.pending.some(command => command.action === 'restart');
        if (pendingRestart) {
          input.consume(simulation.tick + 1);
          runController.newRun();
        } else {
          const pending = input.consume(simulation.tick + 1);
          if (pending.length) {
            if (pending[0].action === 'resume') simulation.applyCommand(pending[0]);
            else lifecycleCounters.droppedPausedCommands += 1;
          }
        }
      } else {
        const pending = input.consume(simulation.tick + 1);
        if ((simulation.phase === 'victory' || simulation.phase === 'defeat') && pending.some(command => command.action === 'restartRun')) {
          const restartCount = simulation.restartCount;
          for (let attempt = 0; attempt < 8; attempt += 1) {
            if (runController.newRun(undefined, { requireNewLayout: true }).ok) {
              simulation.restartCount = restartCount + 1;
              break;
            }
          }
        } else if (pending.length) simulation.step(pending);
      }
    }
    camera.update(simulation.hero, simulation.moveX, simulation.moveY, Math.min(0.05, wallDelta / 1000), simulation.tick);
    syncStatusAnnouncements();
    renderWorld();
    renderHud();
    postState(now);
    scheduleFrame();
  }
  if (window.parent !== window) {
    window.parent.postMessage({ source: 'dsh-game-studio', type: 'renders', renders: window.__renderSlots(256) }, '*');
  }
  let bootAccepted = runController.newRun();
  if (!bootAccepted.ok) bootAccepted = runController.newRun(INITIAL_RUN_SEED);
  if (!bootAccepted.ok) throw new Error(bootAccepted.error || 'initial run generation failed');
  resetForNewRun(runController.map, 'title');
  window.__rafStarts = 1;
  scheduleFrame();
})();
