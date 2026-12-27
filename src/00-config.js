/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 配置、常量、飞机设计、难度、色板与纯函数
   ========================================================================== */

const GITHUB_URL = 'https://github.com/flyfox-game/plane';
const SITE_URL = GITHUB_URL;
const SHARE_CARD = { width: 1080, height: 1440 };

const STORAGE_KEYS = {
  prefs: 'skyforge-prefs-v1',
  history: 'skyforge-history-v1',
};

const START_SCORE = 100;
const NONCRITICAL_DAMAGE = 50;
const MAX_HISTORY = 50;
const LEADERBOARD_SIZE = 10;

const THEME_ORDER = ['day', 'night'];
const DIFFICULTY_ORDER = ['easy', 'medium', 'complex'];
const AIRFRAME_ORDER = ['falcon', 'arrow', 'titan'];
const LIVERY_ORDER = ['azure', 'crimson', 'aurora', 'obsidian'];

/* ── 数学与颜色工具 ─────────────────────────────────────────────────────── */
const TAU = Math.PI * 2;

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function invLerp(a, b, v) { return clamp01((v - a) / (b - a)); }
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function smootherstep(x) {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
function easeOutCubic(t) { const u = 1 - clamp01(t); return 1 - u * u * u; }
function angleDelta(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
function lerpAngle(a, b, t) { return a + angleDelta(a, b) * t; }

function hexToRgb(hex) {
  if (Array.isArray(hex)) return hex;
  let h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function rgbCss(c, a) {
  const r = Math.round(clamp(c[0], 0, 255));
  const g = Math.round(clamp(c[1], 0, 255));
  const b = Math.round(clamp(c[2], 0, 255));
  if (a === undefined || a >= 1) return `rgb(${r},${g},${b})`;
  return `rgba(${r},${g},${b},${Math.max(0, a).toFixed(3)})`;
}
function rgbaCss(rgb, a) { return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${a})`; }

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── 3D 向量纯函数 ──────────────────────────────────────────────────────── */
function v3(x, y, z) { return { x: x || 0, y: y || 0, z: z || 0 }; }
function vAdd(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }
function vSub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
function vScale(a, s) { return { x: a.x * s, y: a.y * s, z: a.z * s }; }
function vAddScaled(a, b, s) { return { x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s }; }
function vDot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
function vCross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
function vLen(a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
function vLenSq(a) { return a.x * a.x + a.y * a.y + a.z * a.z; }
function vDist(a, b) { const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
function vNorm(a) {
  const l = vLen(a);
  if (l < 1e-9) return { x: 0, y: 0, z: 1 };
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}
function vLerp(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}
function vClone(a) { return { x: a.x, y: a.y, z: a.z }; }

/* 从偏航 / 俯仰 / 翻滚构造飞机局部基：+X 右翼、+Y 座舱上、+Z 机头 */
function makeBasis(pos, yaw, pitch, roll) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const forward = { x: sy * cp, y: sp, z: cy * cp };
  const right0 = { x: cy, y: 0, z: -sy };
  const up0 = { x: -sy * sp, y: cp, z: -cy * sp };
  const cr = Math.cos(roll || 0), sr = Math.sin(roll || 0);
  const right = { x: right0.x * cr - up0.x * sr, y: right0.y * cr - up0.y * sr, z: right0.z * cr - up0.z * sr };
  const up = { x: up0.x * cr + right0.x * sr, y: up0.y * cr + right0.y * sr, z: up0.z * cr + right0.z * sr };
  return { pos: { x: pos.x, y: pos.y, z: pos.z }, right, up, forward, yaw, pitch, roll: roll || 0 };
}
function localToWorld(b, lx, ly, lz) {
  return {
    x: b.pos.x + b.right.x * lx + b.up.x * ly + b.forward.x * lz,
    y: b.pos.y + b.right.y * lx + b.up.y * ly + b.forward.y * lz,
    z: b.pos.z + b.right.z * lx + b.up.z * ly + b.forward.z * lz,
  };
}
function worldToLocal(b, worldPoint) {
  const dx = worldPoint.x - b.pos.x, dy = worldPoint.y - b.pos.y, dz = worldPoint.z - b.pos.z;
  return {
    x: dx * b.right.x + dy * b.right.y + dz * b.right.z,
    y: dx * b.up.x + dy * b.up.y + dz * b.up.z,
    z: dx * b.forward.x + dy * b.forward.y + dz * b.forward.z,
  };
}
function basisWithPos(b, pos) {
  return { pos: { x: pos.x, y: pos.y, z: pos.z }, right: b.right, up: b.up, forward: b.forward, yaw: b.yaw, pitch: b.pitch, roll: b.roll };
}
function basisFromYawPitch(pos, yaw, pitch, roll) { return makeBasis(pos, yaw, pitch, roll || 0); }

const IDENTITY_BASIS = {
  pos: v3(0, 0, 0),
  right: v3(1, 0, 0),
  up: v3(0, 1, 0),
  forward: v3(0, 0, 1),
};

/* 线段与球体求交：返回沿弹道首次接触球面的入射点（用于高速子弹扫掠碰撞与部位判定） */
function segmentSphere(prev, next, center, radius) {
  const dx = next.x - prev.x, dy = next.y - prev.y, dz = next.z - prev.z;
  const fx = prev.x - center.x, fy = prev.y - center.y, fz = prev.z - center.z;
  const a = dx * dx + dy * dy + dz * dz;
  const c = fx * fx + fy * fy + fz * fz - radius * radius;
  let t = 0;
  if (c <= 0) {
    t = 0; // 起点已在球内
  } else {
    if (a < 1e-9) return null;
    const b = 2 * (fx * dx + fy * dy + fz * dz);
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t < 0 || t > 1) return null;
  }
  const px = prev.x + dx * t, py = prev.y + dy * t, pz = prev.z + dz * t;
  return { t, point: { x: px, y: py, z: pz }, dist: Math.abs(Math.sqrt(c)) };
}

/* ── 机体部位 ───────────────────────────────────────────────────────────── */
const PARTS = {
  pilot: { key: 'pilot', name: '飞行员', en: 'PILOT', critical: true },
  cockpit: { key: 'cockpit', name: '座舱', en: 'COCKPIT', critical: true },
  fuel: { key: 'fuel', name: '燃油系统', en: 'FUEL SYSTEM', critical: true },
  wing: { key: 'wing', name: '机翼', en: 'WING', critical: false },
  engine: { key: 'engine', name: '引擎', en: 'ENGINE', critical: false },
  tail: { key: 'tail', name: '尾翼', en: 'TAIL', critical: false },
  fuselage: { key: 'fuselage', name: '机身', en: 'FUSELAGE', critical: false },
};
const PART_ORDER = ['pilot', 'cockpit', 'fuel', 'wing', 'engine', 'tail', 'fuselage'];
const CRITICAL_PARTS = ['pilot', 'cockpit', 'fuel'];

/* 敌机子弹命中本机时的部位判定权重（按难度） */
const PLAYER_HIT_TABLES = {
  easy: { pilot: 0.035, cockpit: 0.05, fuel: 0.055, wing: 0.28, engine: 0.16, tail: 0.18, fuselage: 0.24 },
  medium: { pilot: 0.045, cockpit: 0.06, fuel: 0.075, wing: 0.25, engine: 0.16, tail: 0.18, fuselage: 0.23 },
  complex: { pilot: 0.06, cockpit: 0.075, fuel: 0.085, wing: 0.23, engine: 0.16, tail: 0.17, fuselage: 0.22 },
};

function rollWeightedPart(weights, rng) {
  const r = (rng || Math.random)();
  let acc = 0;
  for (const key of PART_ORDER) {
    acc += weights[key] || 0;
    if (r < acc) return key;
  }
  return 'fuselage';
}

/* 命中敌机局部坐标 → 部位。前端与上方为座舱 / 飞行员，尾部与机翼为非致命结构 */
function classifyEnemyHit(local) {
  const ax = Math.abs(local.x), ly = local.y, lz = local.z;
  if (ax > 1.45) return 'wing';
  if (lz < -2.55) return 'tail';
  if (lz > 2.25) return 'cockpit';
  if (ly > 1.0 && lz > -0.4) return 'pilot';
  if (lz < -1.15 && ly < 0.9) return ax > 0.72 ? 'engine' : 'fuel';
  if (ly < -1.25 && Math.abs(lz) < 1.6) return 'fuel';
  return 'fuselage';
}

/* ── 难度配置：敌机数量是核心差异 ───────────────────────────────────────── */
const DIFFICULTIES = {
  easy: {
    id: 'easy', name: '简单', en: 'ROOKIE', code: '01', tag: '新手空域',
    enemies: 4, maxActive: 2, desc: '4 架敌机 · 同屏 2 架 · 火力稀疏',
    enemySpeed: 29, enemyTurn: 0.80, enemyPitch: 0.66,
    fireMin: 2.6, fireMax: 3.6, burst: 2, spread: 0.145, bulletSpeed: 178,
    spawnDelay: 1.7, enemyHp: 2, evalJitter: 0.18,
  },
  medium: {
    id: 'medium', name: '中等', en: 'VETERAN', code: '02', tag: '标准空域',
    enemies: 8, maxActive: 3, desc: '8 架敌机 · 同屏 3 架 · 标准火力',
    enemySpeed: 33, enemyTurn: 0.96, enemyPitch: 0.80,
    fireMin: 2.2, fireMax: 3.05, burst: 2, spread: 0.125, bulletSpeed: 190,
    spawnDelay: 1.4, enemyHp: 2, evalJitter: 0.24,
  },
  complex: {
    id: 'complex', name: '复杂', en: 'ACE', code: '03', tag: '王牌空域',
    enemies: 12, maxActive: 4, desc: '12 架敌机 · 同屏 4 架 · 密集火力',
    enemySpeed: 36, enemyTurn: 1.12, enemyPitch: 0.92,
    fireMin: 1.85, fireMax: 2.65, burst: 2, spread: 0.125, bulletSpeed: 202,
    spawnDelay: 1.0, enemyHp: 2, evalJitter: 0.30,
  },
};

/* ── 飞机设计：三种机体与四种涂装 ───────────────────────────────────────── */
const AIRFRAMES = {
  falcon: {
    id: 'falcon', name: '隼式', en: 'FALCON', role: '均衡多面手', code: 'F-01',
    desc: '切尖三角翼、下颌进气道与单垂尾布局，速度、机动与射速均衡，适合首次出航。',
    speed: 56, agility: 1.0, fireInterval: 0.125, hitRadius: 4.5, scale: 1.0,
    ratings: { speed: 78, agility: 76, fire: 74 },
  },
  arrow: {
    id: 'arrow', name: '箭式', en: 'ARROW', role: '轻型截击机', code: 'A-02',
    desc: '鸭翼配大三角翼与单垂尾，转向灵敏、射速更快，机体更轻巧，被弹面更小。',
    speed: 59.5, agility: 1.16, fireInterval: 0.115, hitRadius: 4.2, scale: 0.94,
    ratings: { speed: 86, agility: 95, fire: 82 },
  },
  titan: {
    id: 'titan', name: '雷式', en: 'TITAN', role: '重型炮艇机', code: 'T-03',
    desc: '宽翼双发重装制空机身，双发双垂尾，机炮循环最快，转向略沉但更耐弹。',
    speed: 53, agility: 0.88, fireInterval: 0.105, hitRadius: 5.0, scale: 1.07,
    ratings: { speed: 68, agility: 60, fire: 92 },
  },
};

const LIVERIES = {
  azure: {
    id: 'azure', name: '海隼蓝', en: 'AZURE',
    primary: '#e4ecf4', secondary: '#21508f', accent: '#ff8a3d', canopy: '#68dcff',
    dark: '#182636', metal: '#8e9bab', trim: '#f6f1e6',
  },
  crimson: {
    id: 'crimson', name: '赤焰红', en: 'CRIMSON',
    primary: '#f0e3d8', secondary: '#a3262b', accent: '#ffc857', canopy: '#ffd784',
    dark: '#2b1719', metal: '#9a8d86', trim: '#fff4e6',
  },
  aurora: {
    id: 'aurora', name: '极光青', en: 'AURORA',
    primary: '#e6f4f1', secondary: '#147a84', accent: '#ffd166', canopy: '#9af8ff',
    dark: '#10262c', metal: '#86a4aa', trim: '#f2fffd',
  },
  obsidian: {
    id: 'obsidian', name: '曜石黑', en: 'OBSIDIAN',
    primary: '#39424f', secondary: '#111722', accent: '#ff5f38', canopy: '#78d7ff',
    dark: '#0b0f17', metal: '#69727e', trim: '#d7dee8',
  },
};

const ENEMY_SKINS = [
  {
    id: 'vulture', primary: '#5c1f24', secondary: '#260f14', accent: '#ff5a3c', canopy: '#ffb347',
    dark: '#160b10', metal: '#6b5d5c', trim: '#e8c9b5',
  },
  {
    id: 'shrike', primary: '#3d2a56', secondary: '#1a1129', accent: '#ff7a45', canopy: '#ffd27a',
    dark: '#120c1c', metal: '#6f647c', trim: '#d9c6ea',
  },
];

const CALLSIGNS = [
  { zh: '秃鹫', en: 'VULTURE' }, { zh: '赤隼', en: 'KESTREL' }, { zh: '夜枭', en: 'OWL' }, { zh: '铁蜂', en: 'HORNET' },
  { zh: '毒蝎', en: 'SCORPION' }, { zh: '黑鸦', en: 'RAVEN' }, { zh: '火狐', en: 'FOX' }, { zh: '霜牙', en: 'FROST' },
  { zh: '鬼鲨', en: 'SHARK' }, { zh: '雷鸟', en: 'THUNDER' }, { zh: '影鹞', en: 'HARRIER' }, { zh: '钢喙', en: 'TALON' },
];

/* ── 起飞流程与战区常量 ─────────────────────────────────────────────────── */
const INTRO = {
  rollEnd: 1.8,          // 甲板滑跑结束
  climbEnd: 4.6,         // 爬升到云上巡航高度
  cloudStart: 2.72,      // 进入云层的阶段提示
  cloudEnd: 4.12,        // 穿出云层
  combatStart: 4.15,     // 云层之上遭遇敌机
  deckY: 9.2,            // 航母甲板高度
  startY: 10.8,          // 起落架着舰时本机中心高度
  startX: -1.4,
  rollZ0: -34, rollZ1: 30,
  combatAlt: 212,
  speed: 55,
};

const ARENA = {
  cx: 0, cy: 212, cz: 430,
  radius: 330, hardRadius: 520,
  minAlt: 176, maxAlt: 366,
  minPitch: -0.70, maxPitch: 0.72,
};

const CLOUD_LAYER = { base: 70, top: 168 };
const GAMEPLAY = {
  bulletSpeed: 340,
  playerBulletLife: 1.5,
  enemyBulletLife: 2.4,
  enemyRadius: 4.7,
  enemyVisualScale: 1.28,
  lockRadius: 78,
  lockRadiusMin: 46,
  sphereRadiusHit: 3.2,
};

/* 云层密度：沿高度分布，用于穿越云层的白雾与能见度变化 */
function cloudDensityAtAltitude(y) {
  return smoothstep(CLOUD_LAYER.base, 104, y) * (1 - smoothstep(136, CLOUD_LAYER.top, y));
}

/* ── 昼夜主题色板（线性混合出过渡色） ───────────────────────────────────── */
function normDir(x, y, z) {
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / l, y / l, z / l];
}

const THEME_DATA = {
  day: {
    skyTop: [17, 82, 152],
    skyMid: [70, 148, 205],
    skyHorizon: [255, 218, 172],
    sunCore: [255, 248, 224],
    sunGlow: [255, 190, 104],
    seaFar: [82, 144, 176],
    seaMid: [26, 102, 146],
    seaNear: [8, 55, 92],
    seaGlint: [255, 240, 204],
    cloudLit: [255, 253, 248],
    cloudShade: [172, 196, 222],
    cloudBlank: [236, 243, 249],
    fog: [198, 220, 238],
    ambient: [0.44, 0.47, 0.52],
    hemiSky: [0.42, 0.52, 0.66],
    hemiGround: [0.20, 0.23, 0.27],
    lightColor: [0.78, 0.72, 0.58],
    lightDir: normDir(-0.42, 0.58, 0.70),
    sunDir: normDir(-0.48, 0.30, 0.82),
    moonDir: normDir(0.42, 0.36, 0.83),
    starAlpha: 0,
    sunAlpha: 1,
    moonAlpha: 0,
    plume: [255, 146, 62],
    plumeCore: [255, 240, 200],
    tracer: [255, 206, 96],
    enemyTracer: [255, 96, 64],
    haze: [255, 224, 184],
    cloudOpacity: 0.90,
  },
  night: {
    skyTop: [2, 6, 20],
    skyMid: [9, 23, 56],
    skyHorizon: [28, 52, 94],
    sunCore: [236, 245, 255],
    sunGlow: [126, 166, 232],
    seaFar: [14, 38, 72],
    seaMid: [6, 22, 46],
    seaNear: [2, 10, 24],
    seaGlint: [164, 200, 255],
    cloudLit: [156, 180, 218],
    cloudShade: [36, 54, 94],
    cloudBlank: [30, 46, 82],
    fog: [14, 28, 56],
    ambient: [0.22, 0.26, 0.36],
    hemiSky: [0.22, 0.30, 0.48],
    hemiGround: [0.08, 0.10, 0.16],
    lightColor: [0.46, 0.54, 0.74],
    lightDir: normDir(0.42, 0.46, 0.72),
    sunDir: normDir(-0.48, 0.30, 0.82),
    moonDir: normDir(0.42, 0.36, 0.83),
    starAlpha: 1,
    sunAlpha: 0,
    moonAlpha: 1,
    plume: [82, 208, 255],
    plumeCore: [214, 248, 255],
    tracer: [118, 228, 255],
    enemyTracer: [255, 108, 72],
    haze: [64, 92, 144],
    cloudOpacity: 0.82,
  },
};

function buildPalette(mix) {
  const t = clamp01(mix);
  const d = THEME_DATA.day, n = THEME_DATA.night;
  const out = {};
  for (const key of Object.keys(d)) {
    const a = d[key], b = n[key];
    if (typeof a === 'number') out[key] = lerp(a, b, t);
    else out[key] = mixRgb(a, b, t);
  }
  out.lightDir = vNorm(v3(out.lightDir[0], out.lightDir[1], out.lightDir[2]));
  out.sunDirV = vNorm(v3(out.sunDir[0], out.sunDir[1], out.sunDir[2]));
  out.moonDirV = vNorm(v3(out.moonDir[0], out.moonDir[1], out.moonDir[2]));
  return out;
}

/* ── 小型通用工具 ───────────────────────────────────────────────────────── */
function pad2(n) { return n < 10 ? '0' + n : String(n); }
function formatDate(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
}
function formatDateTime(ts) {
  const d = new Date(ts);
  return `${formatDate(ts)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function formatDuration(sec) {
  const s = Math.max(0, Number(sec) || 0);
  return s.toFixed(1) + 's';
}
function formatNumber(n) { return String(Math.round(Number(n) || 0)); }

/* 本局结束原因文案 */
function resultMeta(result, partKey) {
  const part = partKey ? PARTS[partKey] : null;
  if (result === 'victory') {
    return {
      tag: 'MISSION COMPLETE', title: '空域肃清', en: 'ALL HOSTILES DOWN',
      desc: '全部敌机已被击落，云上空域恢复净空。',
      short: '空域肃清', tone: 'victory',
    };
  }
  if (result === 'critical') {
    return {
      tag: 'AIRFRAME LOST', title: '战机失能', en: 'CRITICAL SYSTEM HIT',
      desc: `${part ? part.name : '要害部位'}被击中，任务立即终止。`,
      short: `${part ? part.name : '要害'}被击中`, tone: 'critical',
    };
  }
  return {
    tag: 'SCORE DEPLETED', title: '分数耗尽', en: 'HULL INTEGRITY ZERO',
    desc: '累计受创使分数降至 0，战机被迫退出战斗。',
    short: '分数归零', tone: 'depleted',
  };
}

/* 排行榜比较：先比击落数，再比命中次数、剩余分数，最后先达成者靠前 */
function compareRecords(a, b) {
  if (b.kills !== a.kills) return b.kills - a.kills;
  if (b.hits !== a.hits) return b.hits - a.hits;
  if (b.score !== a.score) return b.score - a.score;
  return a.date - b.date;
}
