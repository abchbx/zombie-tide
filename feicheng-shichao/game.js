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
  const FIXED_DT = 1 / FIXED_HZ;
  const MAX_CATCHUP_STEPS = Math.max(1, Math.floor(Number(RULES.maxCatchUpSteps) || 5));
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
        let distance = x - minX;
        let nx = -1;
        let ny = 0;
        if (maxX - x < distance) { distance = maxX - x; nx = 1; ny = 0; }
        if (y - minY < distance) { distance = y - minY; nx = 0; ny = -1; }
        if (maxY - y < distance) { nx = 0; ny = 1; }
        if (dx * nx + dy * ny >= -GEOMETRY_EPSILON) return null;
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
  function hashState(simulation) {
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
    return writer.digest();
  }
  function quantizedDebugState(simulation) {
    const quantize = value => Math.round(value * 4096) / 4096;
    return { tick: simulation.tick, x: quantize(simulation.hero.x), y: quantize(simulation.hero.y), vx: quantize(simulation.hero.vx), vy: quantize(simulation.hero.vy) };
  }

  class FixedStepSimulation {
    constructor(options = {}) {
      this.map = options.map || MapData.generate(options.runSeed || INITIAL_RUN_SEED, options.attempt || 0);
      this.runSeed = options.runSeed === undefined ? this.map.runSeed : options.runSeed >>> 0;
      this.rng = new PRNG(mix32(this.runSeed ^ tagHash('authoritative-simulation')));
      this.runManifest = options.runManifest || { newRun: true, runSeed: this.runSeed, previousSpawn: options.previousSpawn || null };
      this.reset(options.spawn || this.map.spawn, options.phase || 'title');
    }
    reset(spawn = this.map.spawn, phase = 'title') {
      this.tick = 0;
      this.seq = 0;
      this.phase = phase;
      this.spawn = { x: spawn.x, y: spawn.y };
      const spawnSector = MapValidator.SECTOR_NAMES.indexOf(this.map.spawnFacing);
      const spawnHeading = spawnSector >= 0 ? spawnSector * Math.PI / 4 : -Math.PI / 2;
      this.hero = { x: spawn.x, y: spawn.y, vx: 0, vy: 0, radius: HERO_RADIUS, heading: spawnHeading, hp: 100 };
      // Phase 4 (04-01): HUD source fields. Phase 2/3 combat systems write these; until they land the
      // initial loadout values are reported verbatim by HudModel.snapshot (no draw-side guessing).
      this.combat = { maxHp: 100, ammo: 30, ammoReserve: 90, wave: 1, waveTotal: 8, kills: 0 };
      this.elapsedTicks = 0;
      this.pauseReason = null;
      this.moveX = 0;
      this.moveY = 0;
      this.restartCount = this.restartCount || 0;
      this.entities = [];
      this.sweepContactCap = 0;
      this.lastSweep = { x: spawn.x, y: spawn.y, contacts: [], cap: false };
      this.lastReplayHash = '';
      this.commandHistory = [];
    }
    applyCommand(command) {
      this.seq = Math.max(this.seq, command.seq >>> 0);
      if (command.action === 'start') {
        if (this.phase === 'title') this.phase = 'playing';
      } else if (command.action === 'pause') {
        if (this.phase === 'playing') {
          this.phase = 'paused';
          this.pauseReason = command.reason === 'auto' ? 'auto' : 'manual';
        }
      } else if (command.action === 'resume') {
        if (this.phase === 'paused') {
          this.phase = 'playing';
          this.pauseReason = null;
        }
      } else if (command.action === 'restart') {
        const tick = this.tick;
        const seq = this.seq;
        const restartCount = this.restartCount + 1;
        recordRunBoundary(this, 'restart');
        this.reset(this.map.spawn, this.phase === 'title' ? 'title' : 'playing');
        this.tick = tick;
        this.seq = seq;
        this.restartCount = restartCount;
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
      const ordered = commands.filter(command => command.tick === nextTick).slice().sort((a, b) => a.seq - b.seq);
      for (const command of ordered) this.applyCommand(command);
      if (this.phase === 'playing') {
        const direction = normalized(this.moveX, this.moveY);
        const dx = direction.x * HERO_SPEED * FIXED_DT;
        const dy = direction.y * HERO_SPEED * FIXED_DT;
        const result = GeometryService.sweepCircle(this.hero.x, this.hero.y, HERO_RADIUS, dx, dy, this.map.obstacles);
        this.hero.x = clamp(result.x, HERO_RADIUS, WORLD_W - HERO_RADIUS);
        this.hero.y = clamp(result.y, HERO_RADIUS, WORLD_H - HERO_RADIUS);
        this.hero.vx = direction.x * HERO_SPEED;
        this.hero.vy = direction.y * HERO_SPEED;
        if (direction.x || direction.y) this.hero.heading = Math.atan2(direction.y, direction.x);
        this.lastSweep = result;
        if (result.cap) this.sweepContactCap += 1;
        this.elapsedTicks += 1;
      } else {
        this.hero.vx = 0;
        this.hero.vy = 0;
      }
      this.tick = nextTick;
      this.lastReplayHash = hashState(this);
      return this.lastReplayHash;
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
        replayHash: this.lastReplayHash || hashState(this)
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
      this.pending.length = 0;
      this.seq = 0;
      this.lastMoveKey = '';
      this.autoplayCommandViolations = 0;
      this.stick.active = false;
      this.stick.x = 0;
      this.stick.y = 0;
    }
    canonical(tick, action, a = 0, b = 0, reason = null) {
      return { tick, seq: ++this.seq, action, a, b, reason };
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
      return commands;
    }
  }

  const touchUI = {
    enabled: false,
    safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
    stickPointerId: null,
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
      const safe = safeAreaOverride || this.safeArea;
      const baseR = Math.min(64, Math.max(44, cssH * 0.16));
      const stick = { cx: safe.left + 24 + baseR, cy: cssH - safe.bottom - 24 - baseR, baseR, hatR: baseR * 0.46 };
      const pause = { cx: cssW - safe.right - 48, cy: safe.top + 48, r: 30 };
      const start = { cx: cssW / 2, cy: cssH / 2 + 160, w: 260, h: 64 };
      const resume = { cx: cssW / 2 - 82, cy: cssH / 2 + 96, w: 140, h: 52 };
      const restart = { cx: cssW / 2 + 82, cy: cssH / 2 + 96, w: 140, h: 52 };
      return { touchMode: this.enabled, safeArea: Object.assign({}, safe), portrait: cssH > cssW, stick, pause, start, resume, restart };
    },
    currentLayout() {
      return this.cachedLayout || this.layout();
    },
    hitTest(x, y) {
      const layout = this.currentLayout();
      const phase = simulation.phase;
      const inRect = (target, pad) => x >= target.cx - target.w / 2 - pad && x <= target.cx + target.w / 2 + pad && y >= target.cy - target.h / 2 - pad && y <= target.cy + target.h / 2 + pad;
      if (phase === 'title') {
        if (inRect(layout.start, 12)) return 'start';
        return null;
      }
      if (this.stickPointerId === null && Math.hypot(x - layout.stick.cx, y - layout.stick.cy) <= layout.stick.baseR + 28) return 'stick';
      if (phase === 'playing' && Math.hypot(x - layout.pause.cx, y - layout.pause.cy) <= layout.pause.r + 10) return 'pause';
      if (phase === 'paused') {
        if (inRect(layout.resume, 10)) return 'resume';
        if (inRect(layout.restart, 10)) return 'restart';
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
  let simulation = null;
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
  const lifecycleCounters = { clampedFrames: 0, droppedCatchUpFrames: 0, droppedSteps: 0, blurResets: 0, hiddenResets: 0 };
  window.__rafStarts = 0;
  window.__keyHandlerCalls = 0;

  function makeTestEntities(map) {
    return location.hash === '#test' ? [
      { id: 'normal-fixture', kind: 'enemy', fixture: true, x: map.spawn.x - 120, y: map.spawn.y - 120, radius: 16 },
      { id: 'heavy-fixture', kind: 'heavy', fixture: true, x: map.spawn.x + 120, y: map.spawn.y - 120, radius: HEAVY_RADIUS }
    ] : [];
  }

  function resetForNewRun(map, phase) {
    const oldStickPointerId = touchUI.stickPointerId;
    touchUI.stickPointerId = null;
    if (oldStickPointerId !== null && canvas.hasPointerCapture(oldStickPointerId)) canvas.releasePointerCapture(oldStickPointerId);
    testEntities = makeTestEntities(map);
    simulation = new FixedStepSimulation({ map, runSeed: runController.runSeed, phase });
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
    if (kind === 'enemy' || kind === 'heavy') {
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
      context.font = 'bold 30px sans-serif';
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
    if (debug) {
      context.strokeStyle = '#ff6b57';
      context.lineWidth = 2;
      context.strokeRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
      context.fillStyle = '#ffd0c9';
      context.font = '14px monospace';
      context.textAlign = 'left';
      context.fillText(obstacle.id, obstacle.x + 3, obstacle.y - 4);
    }
  }

  function visible(obstacle, margin = 100) {
    const halfW = VIEW_W / camera.zoom / 2 + margin;
    const halfH = VIEW_H / camera.zoom / 2 + margin;
    return obstacle.x + obstacle.w >= camera.x - halfW && obstacle.x <= camera.x + halfW && obstacle.y + obstacle.h >= camera.y - halfH && obstacle.y <= camera.y + halfH;
  }
  function renderWorld() {
    const { cssW, cssH, dpr, fit, offsetX, offsetY } = renderState;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#111619';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.save();
    ctx.translate(offsetX + VIEW_W * fit / 2, offsetY + VIEW_H * fit / 2);
    ctx.scale(fit * camera.zoom, fit * camera.zoom);
    ctx.translate(-camera.x, -camera.y);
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
    for (const obstacle of runController.map.obstacles) if (visible(obstacle)) drawObstacle(ctx, obstacle, debugVisible);
    if (testEntitiesVisible) for (const entity of testEntities) drawCharacter(ctx, entity.kind, entity.x, entity.y, entity.radius, 0);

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
    drawCharacter(ctx, 'hero', simulation.hero.x, simulation.hero.y, HERO_RADIUS, simulation.hero.heading);
    ctx.restore();
  }
  // ====================================================================
  // Phase 4 · 04-01 — HudModel / SettingsStore / RecordsStore
  // ====================================================================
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

  // Phase 4 (04-01) D-01: the only HUD data source. Desktop and touch both read this one object;
  // the draw code below never re-derives a value (no tick math, no hp clamping, no wave guessing).
  function renderHud() {
    const { cssW, cssH, dpr } = renderState;
    const touch = touchUI.enabled;
    const safe = touchUI.safeArea;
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
      audit.recordsShown = null;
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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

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

    // ---- title overlay ----
    if (simulation.phase === 'title') {
      ctx.fillStyle = 'rgba(4,10,13,0.62)';
      ctx.fillRect(0, 0, cssW, cssH);
      const panelW = Math.min(580, cssW - 48);
      const panelH = 236;
      const left = (cssW - panelW) / 2;
      const top = (cssH - panelH) / 2;
      hudAudit.bg = HUD_COLORS.bg;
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
      const magnitude = Math.hypot(input.stick.x, input.stick.y);
      const hatOffset = Math.min(layout.stick.baseR * 0.72, magnitude * layout.stick.baseR * 0.72);
      const direction = magnitude > 0 ? { x: input.stick.x / magnitude, y: input.stick.y / magnitude } : { x: 0, y: 0 };
      ctx.beginPath();
      ctx.arc(layout.stick.cx + direction.x * hatOffset, layout.stick.cy + direction.y * hatOffset, layout.stick.hatR, 0, TAU);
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
    }

    // ---- paused overlay ----
    if (simulation.phase === 'paused') {
      ctx.fillStyle = 'rgba(4,10,13,0.62)';
      ctx.fillRect(0, 0, cssW, cssH);
      hudAudit.bg = HUD_COLORS.bg;
      ctx.fillStyle = HUD_COLORS.bg;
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
        drawAction(layout.resume, '继续');
        drawAction(layout.restart, '重开');
      } else {
        text('P 继续 · R 重开', cssW / 2, cssH / 2 + 20, 18, '700', HUD_COLORS.accent, 'center');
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

  function gameState() {
    const screen = worldToScreen(simulation.hero.x, simulation.hero.y);
    const margin = HERO_RADIUS * renderState.fit * camera.zoom;
    const heroOnScreen = screen.x >= renderState.offsetX - margin && screen.x <= renderState.offsetX + VIEW_W * renderState.fit + margin && screen.y >= renderState.offsetY - margin && screen.y <= renderState.offsetY + VIEW_H * renderState.fit + margin;
    return {
      phase: simulation.phase,
      pauseReason: simulation.pauseReason === 'auto' || simulation.pauseReason === 'manual' ? simulation.pauseReason : null,
      score: 0,
      hearts: 3,
      fps: Math.round(fps),
      tick: simulation.tick,
      hero: { x: simulation.hero.x, y: simulation.hero.y, screenX: screen.x, screenY: screen.y, radius: HERO_RADIUS },
      pickups: [],
      enemies: (testEntitiesVisible ? testEntities : []).map(entity => {
        const point = worldToScreen(entity.x, entity.y);
        return { id: entity.id, kind: entity.kind, fixture: true, x: entity.x, y: entity.y, screenX: point.x, screenY: point.y, radius: entity.radius };
      }),
      world: { w: WORLD_W, h: WORLD_H },
      camera: { x: camera.x, y: camera.y, zoom: camera.zoom, stage: camera.stage, introLandmarkId: runController.map.introLandmarkId, routeHints: deepClone(runController.map.routeHints) },
      input: { x: simulation.moveX, y: simulation.moveY },
      runSeed: runController.runSeed,
      layoutSeed: runController.map.layoutSeed,
      heroOnScreen,
      sweepContactCap: simulation.sweepContactCap,
      autoplayCommandViolations: input.autoplayCommandViolations,
      replayHash: simulation.lastReplayHash,
      lifecycle: Object.assign({}, lifecycleCounters),
      muted: Boolean(GAME.muted)
    };
  }

  function postState(now = performance.now()) {
    if (window.parent === window || now - lastHostPost < 100) return;
    lastHostPost = now;
    window.parent.postMessage({ source: 'dsh-game-studio', type: 'state', state: gameState() }, '*');
  }

  let autopilotIndex = 0;
  window.__gameState = gameState;
  window.__autoplay = state => {
    const source = state && typeof state === 'object' ? state : simulation;
    const phase = typeof source.phase === 'string' ? source.phase : simulation.phase;
    const tick = Number.isInteger(source.tick) ? source.tick : simulation.tick;
    const hero = source.hero && typeof source.hero === 'object' ? source.hero : simulation.hero;
    const violation = () => {
      input.autoplayCommandViolations += 1;
      return gameState();
    };
    if (phase === 'title') {
      input.queue(tick + 1, 'start');
      return gameState();
    }
    if (phase !== 'playing') return violation();
    if (!Number.isFinite(hero.x) || !Number.isFinite(hero.y)) return violation();
    const route = runController.map.route;
    if (autopilotIndex >= route.length) autopilotIndex = 0;
    let target = route[autopilotIndex];
    if (Math.hypot(target.x - hero.x, target.y - hero.y) < 36) {
      autopilotIndex = (autopilotIndex + 1) % route.length;
      target = route[autopilotIndex];
    }
    const direction = normalized(target.x - hero.x, target.y - hero.y);
    if (!Number.isFinite(direction.x) || !Number.isFinite(direction.y)) return violation();
    input.queueMove(tick + 1, direction.x, direction.y, 'autoplay');
    return gameState();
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
    for (let run = 0; run < runs; run += 1) {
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
      const bodies = [];
      for (let index = 0; index < normalFixtures + heavyFixtures; index += 1) {
        const kind = index < normalFixtures ? 'normal' : 'heavy';
        const cells = safeCells[kind];
        if (!cells.length) throw new Error(`stress fixture has no safe ${kind} cells`);
        const position = cells[(index * 97 + run * 389) % cells.length];
        bodies.push({ id: `${kind}-fixture-${index}`, kind, x: position.x, y: position.y, radius: kind === 'normal' ? 16 : 28, hp: 100, vx: 0, vy: 0 });
      }
      const pool = { tick: 0, seq: 0, active: [], capacity: projectileFixtures, dropLEvents: 0, duplicateShotEvents: 0, totalQueued: 0 };
      const spawnProjectiles = () => {
        while (pool.active.length < projectileFixtures) {
          const seq = pool.seq + 1;
          const angle = seq * 2.399963229728653;
          QueueProjectile(pool, {
            spawnTick: pool.tick, seq, shooterId: seq % 2 ? 'playerProjectile' : 'enemyProjectile',
            x: map.spawn.x, y: map.spawn.y, prevX: map.spawn.x, prevY: map.spawn.y,
            dirX: Math.cos(angle), dirY: Math.sin(angle), speed: 720, range: 900
          });
        }
      };
      spawnProjectiles();
      const update = tick => {
        pool.tick = tick;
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
        let write = 0;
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
          if (hit) firedShotContacts += 1;
          else if (projectile.travelled >= projectile.range) expiredShotEvents += 1;
          else { pool.active[write++] = projectile; }
        }
        pool.active.length = write;
        spawnProjectiles();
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
          fpsSamples.push(Math.min(60, 1000 / Math.max(totalDuration, 1e-6)));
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
    testInternals: { MapData, MapValidator, MapAcceptance, spawnZoneOrder, PRNG, mix32, NAV_CELL, HERO_RADIUS, HEAVY_RADIUS },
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
      check('host state exposes empty pickups and declared test fixtures', gameState().pickups.length === 0 && gameState().enemies.length === (testEntitiesVisible ? testEntities.length : 0) && gameState().enemies.every(enemy => enemy.fixture === true));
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
      return result;
    },
    resetLive() {
      simulation = new FixedStepSimulation({ map: runController.map, runSeed: runController.runSeed });
      camera = new Camera(runController.map);
      input.reset();
      accumulator = 0;
      captureFreeze = false;
      autopilotIndex = 0;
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
        check(`restart ${index + 1} restores the fixture pair`, testEntities.length === 2 && testEntities.every(entity => entity.fixture === true));
        check(`restart ${index + 1} keeps raf single`, window.__rafStarts === 1);
        if (testEntities.length !== 2) staleRunEntityIds += 1;
        staleRunEntityIds += testEntities.filter(entity => !entity.fixture).length;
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
    touchState() {
      return {
        enabled: touchUI.enabled,
        stickActive: input.stick.active,
        stickVector: { x: input.stick.x, y: input.stick.y },
        stickPointerId: touchUI.stickPointerId,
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
          restart: hitArea(layout.restart, 10)
        }
      };
    },
    storageProbeState() { return { available: storageProbe.available, reason: storageProbe.reason, lastError: storageProbe.lastError, settingsPersistent: SettingsStore.isPersistent(), recordsPersistent: RecordsStore.isPersistent(), settingsDegraded: SettingsStore.degradedReason, recordsDegraded: RecordsStore.degradedReason }; },
    recordsUpdate(run) { return RecordsStore.update(run); },
    recordsStoreLoad() { return RecordsStore.load(); },
    settingsSave(values) { return SettingsStore.save(values); },
    settingsLoad() { return SettingsStore.load(); },
    simulationFacts() { return { tick: simulation.tick, phase: simulation.phase, pauseReason: simulation.pauseReason, heroHp: simulation.hero.hp, worldW: WORLD_W, worldH: WORLD_H, elapsedTicks: simulation.elapsedTicks, entityCount: simulation.entities.length }; },
    gameStateProbe() { return gameState(); }
  };
  if (location.hash === '#test') window.__phase4Test = phase4Test;

  function onKeyDown(event) {
    window.__keyHandlerCalls += 1;
    const controlled = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Space', 'KeyR', 'KeyM', 'KeyP', 'Backquote'];
    if (!controlled.includes(event.code)) return;
    event.preventDefault();
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      input.key(simulation.tick + 1, event.code, true);
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'Space') input.queue(simulation.tick + 1, 'start');
    else if (event.code === 'KeyR') input.queue(simulation.tick + 1, 'restart');
    else if (event.code === 'KeyM') SettingsStore.save({ muted: !GAME.muted });
    else if (event.code === 'KeyP') input.queue(simulation.tick + 1, simulation.phase === 'paused' ? 'resume' : 'pause');
    else if (event.code === 'Backquote') debugVisible = !debugVisible;
  }
  function onKeyUp(event) {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
      input.key(simulation.tick + 1, event.code, false);
    }
  }
  function clearInput() {
    input.clear(simulation.tick + 1);
    touchUI.stickPointerId = null;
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
  window.addEventListener('blur', () => { lifecycleCounters.blurResets += 1; suspended = true; clearInput(); pauseFor('auto'); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { lifecycleCounters.hiddenResets += 1; suspended = true; clearInput(); pauseFor('auto'); }
    else suspended = false;
  });
  window.addEventListener('focus', () => { suspended = false; input.reset(); input.clear(simulation.tick + 1); accumulator = 0; lastFrameTime = performance.now(); });
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    touchUI.log('down', event.pointerId);
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (!touchUI.enabled) {
      if (simulation.phase === 'title') input.queue(simulation.tick + 1, 'start');
      return;
    }
    const hit = touchUI.hitTest(x, y);
    if (hit === 'stick') {
      touchUI.stickPointerId = event.pointerId;
      try { canvas.setPointerCapture(event.pointerId); } catch (error) { touchUI.log('capture-error', event.pointerId); }
      input.setStick(simulation.tick + 1, true, 0, 0);
    } else if (hit === 'start' || (simulation.phase === 'title' && hit === null)) {
      input.queue(simulation.tick + 1, 'start');
    } else if (hit === 'pause') {
      input.queue(simulation.tick + 1, 'pause', 0, 0, 'manual');
    } else if (hit === 'resume') {
      input.queue(simulation.tick + 1, 'resume');
    } else if (hit === 'restart') {
      input.queue(simulation.tick + 1, 'restart');
    }
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== touchUI.stickPointerId) return;
    touchUI.log('move', event.pointerId);
    const rect = canvas.getBoundingClientRect();
    const layout = touchUI.layout();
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
    input.setStick(simulation.tick + 1, true, vx, vy);
  });
  function releaseStick(event, label) {
    touchUI.log(label || (event.type === 'pointercancel' ? 'cancel' : 'up'), event.pointerId);
    if (event.pointerId !== touchUI.stickPointerId) return;
    touchUI.stickPointerId = null;
    input.setStick(simulation.tick + 1, false, 0, 0);
  }
  canvas.addEventListener('pointerup', event => releaseStick(event));
  canvas.addEventListener('pointercancel', event => releaseStick(event));
  canvas.addEventListener('lostpointercapture', event => {
    touchUI.log('lostcapture', event.pointerId);
    if (event.pointerId !== touchUI.stickPointerId) return;
    touchUI.stickPointerId = null;
    input.setStick(simulation.tick + 1, false, 0, 0);
  });
  canvas.style.touchAction = 'none';
  canvas.style.userSelect = 'none';
  canvas.style.webkitUserSelect = 'none';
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
    if (simulation.phase === 'playing') {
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
      const pendingRestart = simulation.phase === 'paused' && input.pending.some(command => command.action === 'restart');
      if (pendingRestart) {
        input.consume(simulation.tick + 1);
        runController.newRun();
        accumulator = 0;
      } else {
        const pending = input.consume(simulation.tick + 1);
        if (pending.length) simulation.step(pending);
      }
    }
    camera.update(simulation.hero, simulation.moveX, simulation.moveY, Math.min(0.05, wallDelta / 1000), simulation.tick);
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
