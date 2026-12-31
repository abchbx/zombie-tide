const window = { GAME: {} };
const document = { getElementById: () => null, addEventListener: () => {} };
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
    raycastExpanded(x, y, dx, dy, obstacle, radius) {
      const minX = obstacle.x - radius;
      const maxX = obstacle.x + obstacle.w + radius;
      const minY = obstacle.y - radius;
      const maxY = obstacle.y + obstacle.h + radius;
      const strictlyInside = x > minX + GEOMETRY_EPSILON && x < maxX - GEOMETRY_EPSILON && y > minY + GEOMETRY_EPSILON && y < maxY - GEOMETRY_EPSILON;
      if (strictlyInside) {
        const distances = [
          { distance: x - minX, nx: -1, ny: 0 },
          { distance: maxX - x, nx: 1, ny: 0 },
          { distance: y - minY, nx: 0, ny: -1 },
          { distance: maxY - y, nx: 0, ny: 1 }
        ].sort((a, b) => a.distance - b.distance);
        const normal = distances[0];
        if (dx * normal.nx + dy * normal.ny < -GEOMETRY_EPSILON) {
          return { t: 0, nx: normal.nx, ny: normal.ny, id: obstacle.id };
        }
        return null;
      }
      let enter = -Infinity;
      let exit = Infinity;
      let nx = 0;
      let ny = 0;
      const axes = [
        { p: x, d: dx, min: minX, max: maxX, xAxis: true },
        { p: y, d: dy, min: minY, max: maxY, xAxis: false }
      ];
      for (const axis of axes) {
        if (Math.abs(axis.d) <= GEOMETRY_EPSILON) {
          if (axis.p < axis.min - GEOMETRY_EPSILON || axis.p > axis.max + GEOMETRY_EPSILON) return null;
          continue;
        }
        let near = (axis.min - axis.p) / axis.d;
        let far = (axis.max - axis.p) / axis.d;
        let nearNx = axis.xAxis ? -1 : 0;
        let nearNy = axis.xAxis ? 0 : -1;
        if (near > far) {
          [near, far] = [far, near];
          nearNx = -nearNx;
          nearNy = -nearNy;
        }
        if (near > enter) {
          enter = near;
          nx = nearNx;
          ny = nearNy;
        }
        exit = Math.min(exit, far);
        if (enter - exit > GEOMETRY_EPSILON) return null;
      }
      if (exit < -GEOMETRY_EPSILON || enter > 1 + GEOMETRY_EPSILON) return null;
      const t = clamp(enter, 0, 1);
      if ((nx !== 0 || ny !== 0) && dx * nx + dy * ny >= -GEOMETRY_EPSILON) return null;
      return { t, nx, ny, id: obstacle.id };
    },
    firstHit(x, y, dx, dy, obstacles, radius) {
      const hits = [];
      for (const obstacle of obstacles) {
        const hit = this.raycastExpanded(x, y, dx, dy, obstacle, radius);
        if (hit) hits.push(hit);
      }
      hits.sort((a, b) => a.t - b.t || String(a.id).localeCompare(String(b.id)));
      return hits[0] || null;
    },
    sweepCircle(x, y, radius, dx, dy, obstacles, maxContacts = 3) {
      const initialOverlaps = obstacles.filter(obstacle => circleIntersectsRect(x, y, radius, obstacle)).map(obstacle => obstacle.id);
      if (initialOverlaps.length) return { x, y, contacts: [], cap: true, overlap: true, initialOverlaps };
      let px = x;
      let py = y;
      let remainingX = dx;
      let remainingY = dy;
      let contactTimeBase = 0;
      let contactTimeSpan = 1;
      const contacts = [];
      let cap = false;
      for (let iteration = 0; iteration < maxContacts; iteration += 1) {
        if (Math.hypot(remainingX, remainingY) <= GEOMETRY_EPSILON) {
          remainingX = 0;
          remainingY = 0;
          break;
        }
        const hit = this.firstHit(px, py, remainingX, remainingY, obstacles, radius);
        if (!hit) {
          px += remainingX;
          py += remainingY;
          remainingX = 0;
          remainingY = 0;
          break;
        }
        px += remainingX * hit.t + hit.nx * CONTACT_SKIN;
        py += remainingY * hit.t + hit.ny * CONTACT_SKIN;
        const globalTime = contactTimeBase + hit.t * contactTimeSpan;
        contacts.push({ t: globalTime, localT: hit.t, id: hit.id, nx: hit.nx, ny: hit.ny });
        contactTimeBase = globalTime;
        contactTimeSpan *= 1 - hit.t;
        remainingX *= 1 - hit.t;
        remainingY *= 1 - hit.t;
        const into = remainingX * hit.nx + remainingY * hit.ny;
        if (into < 0) {
          remainingX -= into * hit.nx;
          remainingY -= into * hit.ny;
        }
      }
      if (Math.hypot(remainingX, remainingY) > GEOMETRY_EPSILON) {
        const overflow = this.firstHit(px, py, remainingX, remainingY, obstacles, radius);
        if (overflow) cap = true;
        else {
          px += remainingX;
          py += remainingY;
        }
      }
      return { x: px, y: py, contacts, cap, overlap: false, initialOverlaps: [] };
    },
    circleCast(x, y, radius, dx, dy, obstacles) {
      const hits = [];
      for (const obstacle of obstacles) {
        const hit = this.raycastExpanded(x, y, dx, dy, obstacle, radius);
        if (hit) hits.push(Object.assign({ obstacleId: obstacle.id }, hit));
      }
      hits.sort((a, b) => a.t - b.t || String(a.obstacleId).localeCompare(String(b.obstacleId)));
      return hits;
    },
    segmentCast(x, y, dx, dy, obstacles) {
      return this.circleCast(x, y, 0, dx, dy, obstacles);
    },
    capsuleCast(x, y, radius, dx, dy, obstacles) {
      return this.circleCast(x, y, radius, dx, dy, obstacles);
    },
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
    { id: 'central-monument', label: '中心纪念碑', x: 2496, y: 1856, w: 128, h: 128 }
  ];
  const PLAZA_SPEC = { id: 'central-plaza', label: '中心广场', x: 1984, y: 1440, w: 1152, h: 960, focusX: 2560, focusY: 1920 };

  const SPAWN_ZONES = [
    { id: 'zone-main-1408-1280', x: 1408, y: 1280 },
    { id: 'zone-main-2560-1280', x: 2560, y: 1280 },
    { id: 'zone-main-3712-1280', x: 3712, y: 1280 },
    { id: 'zone-main-1408-2304', x: 1408, y: 2304 },
    { id: 'zone-main-2560-2304', x: 2560, y: 2304 },
    { id: 'zone-main-3712-2304', x: 3712, y: 2304 },
    { id: 'zone-branch-832-768', x: 832, y: 768 },
    { id: 'zone-branch-4288-768', x: 4288, y: 768 },
    { id: 'zone-branch-832-2816', x: 832, y: 2816 },
    { id: 'zone-branch-4288-2816', x: 4288, y: 2816 },
    { id: 'zone-plaza-west', x: 2176, y: 1920 },
    { id: 'zone-plaza-east', x: 2944, y: 1920 }
  ];
  const FIXTURE_POSITIONS = [{ x: 1952, y: 2816 }, { x: 2048, y: 2816 }];
  const ALLEY_SPECS = [
    { id: 'alley-1', vertical: true, x: 1720, y0: 816, y1: 1184 },
    { id: 'alley-2', vertical: false, y: 2024, x0: 3184, x1: 3616 }
  ];
  const ALLEY_ENDPOINTS = [{ x: 1720, y: 832 }, { x: 1720, y: 1168 }, { x: 3200, y: 2024 }, { x: 3600, y: 2024 }];
  const FIXED_ROUTE = [{ x: 192, y: 2304 }, { x: 2560, y: 2304 }, { x: 2560, y: 1280 }, { x: 4592, y: 1280 }];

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
      const witness = { generatorVersion: GENERATOR_VERSION, conservative, placement: [], fxSeed: options.fxSeed === undefined ? null : options.fxSeed >>> 0, options: { conservative, spawnZoneId: null, droppedBlocks: Array.from(options.dropBlocks instanceof Set ? options.dropBlocks : new Set()).sort() } };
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
      landmarks.push({ id: PLAZA_SPEC.id, label: PLAZA_SPEC.label, x: PLAZA_SPEC.x, y: PLAZA_SPEC.y, w: PLAZA_SPEC.w, h: PLAZA_SPEC.h, focusX: PLAZA_SPEC.focusX, focusY: PLAZA_SPEC.focusY, areaOnly: true });

      const decorations = [];
      let blockIndex = 0;
      for (const block of blocks) {
        if (block.reserved) continue;
        const cx = block.cx;
        const cy = block.cy;
        if (conservative) {
          const w = 128;
          const h = 96;
          const left = snapTo(cx - w / 2, TILE_SIZE);
          const top = snapTo(cy - h / 2, TILE_SIZE);
          const id = `building-${blockIndex}`;
          obstacles.push(rect(id, left, top, w, h, 'building'));
          block.clusterKind = 'building';
          block.optional = false;
          block.rotation = 0;
          block.contentIds = [id];
          witness.placement.push({ blockId: block.id, mode: 'building', template: null, rotation: 0, ids: [id], optional: false });
        } else if (layoutRng.next() < 0.6) {
          const w = snapTo(layoutRng.range(144, 224), TILE_SIZE);
          const h = snapTo(layoutRng.range(112, 176), TILE_SIZE);
          const left = snapTo(cx + layoutRng.range(-48, 48) - w / 2, TILE_SIZE);
          const top = snapTo(cy + layoutRng.range(-48, 48) - h / 2, TILE_SIZE);
          const id = `building-${blockIndex}`;
          obstacles.push(rect(id, left, top, w, h, 'building'));
          block.clusterKind = 'building';
          block.optional = false;
          block.rotation = 0;
          block.contentIds = [id];
          witness.placement.push({ blockId: block.id, mode: 'building', template: null, rotation: 0, ids: [id], optional: false });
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
            const base = template.bases[baseIndex];
            const rotated = rotateBase(base, rotation, cx, cy);
            const id = `cover-${blockIndex}-${baseIndex}`;
            obstacles.push(rect(id, snapTo(rotated.x, TILE_SIZE), snapTo(rotated.y, TILE_SIZE), rotated.w, rotated.h, 'cover'));
            ids.push(id);
          }
          block.clusterKind = `cover-${template.name}`;
          block.optional = template.optional;
          block.rotation = rotation;
          block.contentIds = ids;
          witness.placement.push({ blockId: block.id, mode: 'cover', template: template.name, rotation, ids, optional: template.optional });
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
      let introLandmarkId = 'central-monument';
      let introDistance = Infinity;
      for (const landmark of landmarks) {
        if (landmark.areaOnly) continue;
        const distance = Math.hypot(landmark.focusX - spawn.x, landmark.focusY - spawn.y);
        if (distance < introDistance) {
          introDistance = distance;
          introLandmarkId = landmark.id;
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
    { x: 2560, y: 1792 }, { x: 2560, y: 2048 }, { x: 2368, y: 1920 }, { x: 2752, y: 1920 }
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
        if (Math.abs(obstacle.x % TILE_SIZE) > 1e-6 || Math.abs(obstacle.y % TILE_SIZE) > 1e-6 || Math.abs(obstacle.w % TILE_SIZE) > 1e-6 || Math.abs(obstacle.h % TILE_SIZE) > 1e-6) {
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

    static routeProbe(map, spawn, normalGrid, scratch) {
      const target = this.nearestLandmarkPoint(map, spawn);
      if (!target) return { ok: false, reason: 'no landmark target', exitSectors: [], pathHashes: [] };
      const probe = this.disjointPaths(normalGrid, spawn, target.point, scratch);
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

    static disjointPaths(grid, spawn, target, scratch) {
      const first = this.bfs(grid, spawn.x, spawn.y, scratch);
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
        const neighbors = [cell - 1, cell + 1, cell - columns, cell + columns];
        for (let index = 0; index < 4; index += 1) {
          const next = neighbors[index];
          if (index === 0 && col === 0) continue;
          if (index === 1 && col === columns - 1) continue;
          if (index === 2 && row === 0) continue;
          if (index === 3 && row === rows - 1) continue;
          if (blocked[next] || visited[next] || avoidCells.has(next)) continue;
          visited[next] = 1;
          parent[next] = cell;
          if (next === targetCell) { found = true; break; }
          queue[tail++] = next;
        }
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

    static validateWithGrids(map, spawn, grids, scratch) {
      const structure = this.checkStructure(map);
      const spawnSafety = this.checkSpawnSafety(map, spawn);
      const reachability = this.checkReachability(map, spawn, grids, scratch);
      const routeProbe = this.routeProbe(map, spawn, grids.normal, scratch);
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
    const rest = zones.filter(zone => previous && zone.id === previous.areaId);
    return preferred.concat(rest);
  }

  const MapAcceptance = {
    generateValidated(runSeed, previous = null, options = {}) {
      const history = { attempts: 0, repairs: 0, fallbackUsed: false, fallbackSeed: null, spawnZoneId: null, failureTrace: [], droppedBlocks: [], conservative: Boolean(options.conservative) };
      const scratch = { visited: null, queue: null, parent: null };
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
        for (const zone of zones) {
          const candidate = Object.assign({}, map, { spawn: { x: zone.x, y: zone.y } });
          const validation = MapValidator.validateWithGrids(candidate, candidate.spawn, grids, scratch);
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
        const fallbackMap = MapData.generate(fallbackSeed, 0, { conservative: true, spawnZone: FALLBACK_SPAWN_ZONE.id });
        generateMs += performance.now() - tGen;
        if (previous && previous.layoutHash !== undefined && fallbackMap.layoutHash === previous.layoutHash) continue;
        const tVal = performance.now();
        const fallbackValidation = MapValidator.validate(fallbackMap, { spawn: fallbackMap.spawn, runSeed });
        validateMs += performance.now() - tVal;
        history.fallbackUsed = true;
        history.fallbackSeed = fallbackSeed >>> 0;
        history.repairs = totalRepairs;
        if (!fallbackValidation.ok) { fallbackFailure = fallbackValidation; continue; }
        fallbackMap.spawnAreaId = FALLBACK_SPAWN_ZONE.id;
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

module.exports = { MapData, MapValidator, MapAcceptance, PRNG, mix32, HERO_RADIUS, HEAVY_RADIUS, SAFE_FALLBACK_SEEDS, FALLBACK_SPAWN_ZONE };
