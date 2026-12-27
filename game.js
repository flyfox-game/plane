/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 合并后的游戏脚本（经典脚本，无模块、无第三方依赖）
   纯原生 JavaScript + Canvas 2D 软件 3D 渲染 + Web Audio API 实时合成音频。
   本文件由 src/ 源码合并生成；修改源码后运行 node tools/build.mjs 重新生成。
   直接双击 index.html 即可离线运行，无需构建或联网。
   ========================================================================== */
(function () {
  'use strict';

  /* ───────────── 00-config.js ───────────── */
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

  /* ───────────── 10-audio.js ───────────── */
/* ==========================================================================
   苍穹铸翼 · SKYFORGE — Web Audio 实时合成音频引擎
   全程自适应配乐（菜单 / 起飞爬升 / 云上格斗 / 暂停 / 结算）、引擎与风声环境、
   以及机炮、命中敌机、本机受创等全部提示音。没有任何外部音频文件。
   ========================================================================== */

const AUDIO_BPM = 150;
const AUDIO_STEP_DUR = 60 / AUDIO_BPM / 4;
const HELP_MUSIC_DUCK = 0.4; // 操作说明弹窗打开时配乐增益倍率（在场景模式增益基础上再乘）

// 高速推进版 8 小节主题配乐（150 BPM）：白昼 C–G–Am–F | C–G–F–G；黑夜 Em–C–G–D | Em–C–Am–B
const DAY_CHORDS = [
  { root: 48, type: 'M' }, // C
  { root: 43, type: 'M' }, // G
  { root: 45, type: 'm' }, // Am
  { root: 41, type: 'M' }, // F
  { root: 48, type: 'M' }, // C
  { root: 43, type: 'M' }, // G
  { root: 41, type: 'M' }, // F
  { root: 43, type: 'M' }, // G
];
const NIGHT_CHORDS = [
  { root: 40, type: 'm' }, // Em
  { root: 48, type: 'M' }, // C
  { root: 43, type: 'M' }, // G
  { root: 50, type: 'M' }, // D
  { root: 40, type: 'm' }, // Em
  { root: 48, type: 'M' }, // C
  { root: 45, type: 'm' }, // Am
  { root: 47, type: 'M' }, // B
];

// 8 小节主旋律：[小节步位 0–15, MIDI 音高, 时值(步), 力度倍率]
const DAY_MELODY = [
  [[0, 76, 3, 1], [4, 79, 2, 0.92], [6, 84, 4, 1], [12, 83, 2, 0.9], [14, 79, 2, 0.86]],
  [[0, 74, 3, 1], [4, 79, 2, 0.92], [6, 83, 4, 1], [12, 81, 2, 0.9], [14, 79, 2, 0.86]],
  [[0, 76, 3, 1], [4, 81, 2, 0.94], [6, 84, 3, 1], [10, 83, 2, 0.9], [12, 81, 4, 0.96]],
  [[0, 77, 3, 1], [4, 81, 2, 0.94], [6, 84, 2, 1], [8, 81, 2, 0.92], [10, 79, 2, 0.9], [12, 77, 4, 0.96]],
  [[0, 79, 3, 1], [4, 84, 2, 0.96], [6, 88, 4, 1.04], [12, 86, 2, 0.94], [14, 84, 2, 0.9]],
  [[0, 86, 3, 1.04], [4, 83, 2, 0.96], [6, 79, 4, 1], [12, 81, 2, 0.92], [14, 83, 2, 0.94]],
  [[0, 84, 3, 1], [4, 81, 2, 0.94], [6, 77, 2, 0.9], [8, 79, 2, 0.92], [10, 81, 4, 0.98]],
  [[0, 83, 4, 1], [6, 81, 2, 0.92], [8, 79, 2, 0.9], [10, 74, 2, 0.88], [12, 79, 4, 0.98]],
];
const NIGHT_MELODY = [
  [[0, 76, 3, 1], [4, 79, 2, 0.92], [6, 83, 4, 1], [12, 81, 2, 0.9], [14, 79, 2, 0.86]],
  [[0, 76, 3, 1], [4, 79, 2, 0.92], [6, 84, 4, 1], [12, 83, 2, 0.9], [14, 79, 2, 0.86]],
  [[0, 79, 3, 1], [4, 83, 2, 0.94], [6, 86, 4, 1], [12, 84, 2, 0.92], [14, 83, 2, 0.88]],
  [[0, 78, 3, 1], [4, 81, 2, 0.94], [6, 86, 4, 1.02], [12, 83, 2, 0.92], [14, 81, 2, 0.88]],
  [[0, 83, 3, 1], [4, 86, 2, 0.96], [6, 88, 4, 1.04], [12, 86, 2, 0.94], [14, 83, 2, 0.9]],
  [[0, 84, 3, 1], [4, 83, 2, 0.94], [6, 79, 2, 0.9], [8, 76, 2, 0.9], [10, 79, 2, 0.92], [12, 84, 4, 0.98]],
  [[0, 81, 3, 1], [4, 84, 2, 0.94], [6, 88, 3, 1.02], [10, 86, 2, 0.92], [12, 84, 4, 0.96]],
  [[0, 83, 4, 1], [6, 87, 2, 0.96], [8, 86, 2, 0.9], [10, 83, 2, 0.9], [12, 78, 4, 0.96]],
];

function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function chordTones(chord, octaveShift) {
  const third = chord.type === 'm' ? 3 : 4;
  const base = chord.root + 12 + (octaveShift || 0) * 12;
  return [base, base + third, base + 7];
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.failed = false;
    this.muted = false;
    this.theme = 'day';
    this.mode = 'menu';      // menu | intro | combat | paused | over
    this.duck = 1;           // 操作说明弹窗打开时的配乐压低倍率（1 = 不压低）
    this.master = null;
    this.compressor = null;
    this.analyser = null;
    this.musicIn = null;
    this.musicFilter = null;
    this.musicGain = null;
    this.delaySend = null;
    this.reverbSend = null;
    this.sfxBus = null;
    this.engineBus = null;
    this.noiseBuffer = null;
    this.engineNodes = null;
    this.step = 0;
    this.nextNoteTime = 0;
    this.timer = null;
    this.musicStepsScheduled = 0;
    this.scheduledNotes = 0;
    this.cueCounts = {};
    this.sfxLog = [];
    this.lastError = null;
    this.ambient = { engine: 0, engineFreq: 62, wind: 0.12, cloud: 0 };
    this.startedAt = 0;
  }

  /* ── 解锁与音频图构建 ─────────────────────────────────────────────────── */
  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        try { this.ctx.resume(); } catch (e) { /* 忽略 */ }
      }
      return true;
    }
    if (this.failed) return false;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.failed = true; return false; }
    try {
      const ctx = new AC();
      this.ctx = ctx;
      this._buildGraph();
      this.unlocked = true;
      this.startedAt = ctx.currentTime;
      this._applyMix();
      this.step = 0;
      this.nextNoteTime = ctx.currentTime + 0.08;
      this.timer = setInterval(() => this._scheduler(), 45);
      this._scheduler();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    } catch (err) {
      this.failed = true;
      this.lastError = String(err);
      return false;
    }
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.86;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.18;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;

    this.master.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // 背景音乐总线：voices -> musicIn -> 动态低通 -> musicGain -> master
    this.musicIn = ctx.createGain();
    this.musicIn.gain.value = 1;
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 4600;
    this.musicFilter.Q.value = 0.6;
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0001;
    this.musicIn.connect(this.musicFilter);
    this.musicFilter.connect(this.musicGain);
    this.musicGain.connect(this.master);

    // 简化卷积混响与附点延迟
    const conv = ctx.createConvolver();
    conv.buffer = this._makeImpulse(2.1, 2.6);
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.32;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1;
    this.reverbSend.connect(conv);
    conv.connect(reverbOut);
    reverbOut.connect(this.musicFilter);

    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = AUDIO_STEP_DUR * 3;
    const fb = ctx.createGain();
    fb.gain.value = 0.26;
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.34;
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 1;
    this.delaySend.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(delayOut);
    delayOut.connect(this.musicFilter);

    // 音效与引擎总线
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.82;
    this.sfxBus.connect(this.master);
    this.engineBus = ctx.createGain();
    this.engineBus.gain.value = 0.6;
    this.engineBus.connect(this.master);

    // 白噪声缓冲（音效与风声共用）
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    this._buildEngine();
  }

  _makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (1 - t * 0.3);
      }
    }
    return buf;
  }

  _buildEngine() {
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 62;
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 31;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 360;
    lp.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(gain);
    gain.connect(this.engineBus);
    osc1.start();
    osc2.start();

    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 0.55;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.0001;
    wind.connect(bp);
    bp.connect(windGain);
    windGain.connect(this.engineBus);
    wind.start();

    this.engineNodes = { osc1, osc2, lp, gain, wind, bp, windGain };
  }

  /* ── 模式 / 主题 / 静音 ───────────────────────────────────────────────── */
  setMode(mode) {
    if (!mode) return;
    this.mode = mode;
    this._applyMix();
  }
  setTheme(theme) {
    this.theme = theme === 'night' ? 'night' : 'day';
    this._applyMix();
  }
  setMuted(muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.86, now, 0.035);
    }
    return this.muted;
  }
  toggleMute() { return this.setMuted(!this.muted); }
  /* 操作说明弹窗打开时压低背景音乐：调度与当前场景编曲不变，仅降低音乐增益并略微收暗滤波 */
  setHelpDuck(on) {
    const next = on ? HELP_MUSIC_DUCK : 1;
    if (this.duck === next) return this.duck;
    this.duck = next;
    this._applyMix();
    return this.duck;
  }

  _applyMix() {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const mode = this.mode;
    const gains = { menu: 0.44, intro: 0.52, combat: 0.58, paused: 0.17, over: 0.36 };
    const cutoffs = { menu: 4800, intro: 5800, combat: 7200, paused: 560, over: 2000 };
    const nightMul = this.theme === 'night' ? 0.72 : 1;
    const duck = this.duck === undefined ? 1 : this.duck;
    const ducked = duck < 1;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime((gains[mode] || 0.44) * duck, now, 0.16);
    this.musicFilter.frequency.cancelScheduledValues(now);
    this.musicFilter.frequency.setTargetAtTime(Math.max(180, (cutoffs[mode] || 4800) * nightMul * (ducked ? 0.7 : 1)), now, 0.16);
  }

  /* 每帧由游戏更新环境的引擎 / 风声音量 */
  updateAmbient(state) {
    this.ambient.engine = state.engine || 0;
    this.ambient.engineFreq = state.engineFreq || 62;
    this.ambient.wind = state.wind === undefined ? 0.1 : state.wind;
    this.ambient.cloud = state.cloud || 0;
    this.ambient.theme = state.theme || this.theme;
    const n = this.engineNodes;
    if (!n || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const e = this.ambient;
      n.osc1.frequency.setTargetAtTime(e.engineFreq, now, 0.08);
      n.osc2.frequency.setTargetAtTime(e.engineFreq * 0.5, now, 0.08);
      n.lp.frequency.setTargetAtTime(240 + e.engineFreq * 3.2 + e.engine * 320, now, 0.08);
      n.gain.gain.setTargetAtTime(Math.max(0.0001, e.engine * 0.26), now, 0.09);
      n.windGain.gain.setTargetAtTime(Math.max(0.0001, e.wind * 0.16 + e.cloud * 0.12), now, 0.09);
      n.bp.frequency.setTargetAtTime(480 + e.engineFreq * 2.2 + e.cloud * 620, now, 0.09);
    } catch (err) { /* 忽略瞬时调度错误 */ }
  }

  /* ── 基础合成原语 ─────────────────────────────────────────────────────── */
  _pan(x) {
    if (!this.ctx.createStereoPanner) return null;
    const p = this.ctx.createStereoPanner();
    p.pan.value = clamp(x || 0, -1, 1);
    return p;
  }
  _connectOut(node, pan, bus) {
    const dest = bus || this.sfxBus;
    if (pan && this.ctx.createStereoPanner) {
      const p = this._pan(pan);
      node.connect(p);
      p.connect(dest);
    } else {
      node.connect(dest);
    }
  }
  _tone(opts) {
    const ctx = this.ctx;
    const t = opts.t;
    const dur = opts.dur;
    const osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';
    const f0 = Math.max(1, opts.f0);
    const f1 = Math.max(1, opts.f1 === undefined ? opts.f0 : opts.f1);
    osc.frequency.setValueAtTime(f0, t);
    if (opts.f1 !== undefined) {
      if (opts.linear) osc.frequency.linearRampToValueAtTime(f1, t + dur);
      else osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    }
    if (opts.detune) osc.detune.value = opts.detune;
    const g = ctx.createGain();
    const peak = Math.max(0.0002, opts.peak || 0.1);
    const attack = opts.attack === undefined ? 0.004 : opts.attack;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    if (opts.hold) g.gain.setValueAtTime(peak, t + attack + opts.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, dur));
    let last = osc;
    if (opts.filter) {
      const flt = ctx.createBiquadFilter();
      flt.type = opts.filter.type || 'lowpass';
      flt.frequency.setValueAtTime(Math.max(20, opts.filter.freq || 1200), t);
      if (opts.filter.to) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(20, opts.filter.to), t + dur);
      }
      flt.Q.value = opts.filter.q === undefined ? 0.8 : opts.filter.q;
      last.connect(flt);
      last = flt;
    }
    last.connect(g);
    if (opts.dest) g.connect(opts.dest);
    else this._connectOut(g, opts.pan, opts.bus);
    osc.start(t);
    osc.stop(t + dur + 0.04);
    return osc;
  }
  _noise(opts) {
    const ctx = this.ctx;
    const t = opts.t;
    const dur = opts.dur;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    let last = src;
    if (opts.filter) {
      const flt = ctx.createBiquadFilter();
      flt.type = opts.filter.type || 'bandpass';
      flt.frequency.setValueAtTime(Math.max(20, opts.filter.freq || 1200), t);
      if (opts.filter.to) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(20, opts.filter.to), t + dur);
      }
      flt.Q.value = opts.filter.q === undefined ? 0.9 : opts.filter.q;
      last.connect(flt);
      last = flt;
    }
    const g = ctx.createGain();
    const peak = Math.max(0.0002, opts.peak || 0.1);
    const attack = opts.attack === undefined ? 0.003 : opts.attack;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, dur));
    last.connect(g);
    if (opts.dest) g.connect(opts.dest);
    else this._connectOut(g, opts.pan, opts.bus);
    const offset = Math.random() * 0.9;
    src.start(t, offset, dur + 0.05);
    return src;
  }

  /* ── 配乐调度器 ───────────────────────────────────────────────────────── */
  _scheduler() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.nextNoteTime < now - 0.5) this.nextNoteTime = now + 0.06;
    let guard = 0;
    while (this.nextNoteTime < now + 0.2 && guard < 8) {
      this._scheduleStep(this.step, this.nextNoteTime);
      this.musicStepsScheduled++;
      this.step++;
      this.nextNoteTime += AUDIO_STEP_DUR;
      guard++;
    }
  }

  /* 高速推进版 8 小节主题配乐（150 BPM）：
     白昼 C–G–Am–F | C–G–F–G，黑夜 Em–C–G–D | Em–C–Am–B；
     四拍推进底鼓 + 十六分踩镲沙锤 + 律动贝斯 + 钟琴拨弦琶音 + 铜管合成主旋律 + 切分铜管和弦。 */
  _scheduleStep(step, t) {
    const bar = Math.floor(step / 16) % 8;
    const s = step % 16;
    const mode = this.mode;
    const night = this.theme === 'night';
    const chords = night ? NIGHT_CHORDS : DAY_CHORDS;
    const melody = night ? NIGHT_MELODY : DAY_MELODY;
    const chord = chords[bar];
    const tones = chordTones(chord, 0);
    const root = chord.root;
    const sd = AUDIO_STEP_DUR;
    const combat = mode === 'combat';
    const intro = mode === 'intro';
    const menu = mode === 'menu';
    const over = mode === 'over';

    if (mode === 'paused') {
      if (s === 0) this._pad(t, tones, sd * 16 * 0.98, 0.046, night);
      if (s === 8) this._pluck(t, midiToFreq(tones[2] + 24), sd * 3.6, 0.036, night, 0.45);
      return;
    }

    // 1) 和声铺底：每小节起始的失谐锯齿 Pad
    if (s === 0) this._pad(t, tones, sd * 16 * 0.98, over ? 0.07 : (menu ? 0.085 : 0.092), night);

    // 2) 鼓组：战斗为四拍全踩 + 十六分切分推进；起飞从第一拍起四拍构建；菜单为轻快弹跳；结算为半速
    if (combat) {
      const kickSteps = [0, 4, 7, 8, 12, 14];
      if (kickSteps.includes(s)) {
        const pickup = s === 7 || s === 14;
        this._kick(t, pickup ? 0.34 : (s === 0 || s === 8 ? 0.64 : 0.54));
      }
      if (s === 4 || s === 12) this._snare(t, 0.29);
      if (s === 15 && bar % 2 === 1) this._snare(t, 0.15);
      // 十六分踩镲：反拍开镲（白昼更亮，黑夜改为实音切分）
      if (s % 4 === 2) this._hat(t, night ? 0.06 : 0.075, !night);
      else if (s % 4 === 0) this._hat(t, 0.068, false);
      else this._hat(t, 0.036, false);
      if (s % 2 === 1) this._shaker(t, 0.024);
    } else if (intro) {
      if (s % 4 === 0) this._kick(t, 0.42 + Math.min(0.18, (bar % 4) * 0.045));
      if (s === 14 && bar % 4 >= 2) this._kick(t, 0.3);
      if (bar % 4 >= 1 && (s === 4 || s === 12)) this._snare(t, 0.12 + Math.min(0.08, (bar % 4) * 0.025));
      if (s % 4 === 2 && bar % 4 >= 2) this._hat(t, 0.055, true);
      else if (s % 2 === 0) this._hat(t, s % 4 === 0 ? 0.062 : 0.04, false);
      if (s % 2 === 1) this._shaker(t, 0.02);
    } else if (menu) {
      if (s === 0 || s === 4 || s === 8 || s === 10) this._kick(t, (s === 0 || s === 8) ? 0.3 : 0.19);
      if (s === 4 || s === 12) this._snare(t, 0.06);
      if (s % 2 === 0) this._hat(t, s % 4 === 0 ? 0.04 : 0.03, false);
      if (s % 2 === 1) this._shaker(t, 0.018);
    } else if (over) {
      if (s === 0 || s === 8) this._kick(t, 0.26);
      if (s === 8) this._snare(t, 0.08);
      if (s % 4 === 2) this._hat(t, 0.03, false);
    }

    // 3) 贝斯：八分音符律动 + 十六分弱起推进（根音 → 八度 → 五度）
    const bassOff = s === 0 ? 0 : (s === 2 ? 0 : (s === 4 ? 12 : (s === 6 ? 0 : (s === 8 ? 0 : (s === 10 ? 7 : (s === 12 ? 0 : 12))))));
    if (combat) {
      if (s % 2 === 0) {
        const off = (s === 14 && bar % 2 === 1) ? 7 : bassOff;
        this._bass(t, midiToFreq(root + off), sd * 1.45, s % 4 === 0 ? 0.28 : 0.23);
      } else if (s === 3 || s === 11) {
        // 十六分弱起音，让低音线更有冲刺感
        this._bass(t, midiToFreq(root + ((s === 11 && bar % 2 === 1) ? 12 : 0)), sd * 0.85, 0.16);
      }
    } else if (intro) {
      if (s % 2 === 0) this._bass(t, midiToFreq(root + ((s === 6 || s === 14) ? 12 : 0)), sd * 1.5, 0.22);
      else if (s === 3 || s === 11) this._bass(t, midiToFreq(root), sd * 0.85, 0.15);
    } else if (menu || over) {
      if (s === 0) this._bass(t, midiToFreq(root), sd * 8.2, menu ? 0.19 : 0.17);
      if (menu && s === 8) this._bass(t, midiToFreq(root), sd * 2.4, 0.13);
      if (s === 12) this._bass(t, midiToFreq(root + 7), sd * 2.6, 0.12);
    }

    // 4) 钟琴拨弦琶音：白昼十六分音符高速流动，黑夜八分音符律动
    const arpBase = [tones[0] + 12, tones[1] + 12, tones[2] + 12, tones[0] + 24];
    const arpDay = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 2, 1];
    const arpNight = [0, 2, 1, 2, 3, 1, 2, 1, 0, 2, 1, 2, 3, 2, 1, 2];
    if (combat) {
      if (!night || s % 2 === 0) {
        const idx = (night ? arpNight : arpDay)[s];
        this._pluck(t, midiToFreq(arpBase[idx]), sd * (night ? 2.2 : 1.55), night ? 0.052 : 0.068, night, 0.75);
      }
    } else if (intro) {
      if (bar % 4 >= 1 || s % 2 === 0) {
        const idx = (night ? arpNight : arpDay)[s];
        if (!night || s % 2 === 0 || bar % 4 >= 2) {
          this._pluck(t, midiToFreq(arpBase[idx]), sd * 1.55, 0.06, night, 0.65);
        }
      }
    } else if (menu) {
      if (s % 2 === 0) {
        const seq = [0, 1, 2, 3, 2, 1, 2, 1];
        this._pluck(t, midiToFreq(arpBase[seq[(s / 2) % 8]]), sd * 2.6, 0.055, night, 0.7);
      }
    } else if (over) {
      if (s === 0 || s === 8) this._pluck(t, midiToFreq(arpBase[s === 0 ? 0 : 2]), sd * 4.0, 0.05, night, 0.55);
    }

    // 5) 主旋律：完整的 8 小节铜管主题
    const melodyBars = combat || intro || over || (menu && (bar < 4 || bar >= 6));
    if (melodyBars) {
      let gainMul = 0.075;
      if (intro) gainMul = 0.062;
      else if (over) gainMul = 0.05;
      else if (menu) gainMul = bar < 4 ? 0.052 : 0.044;
      else if (combat) gainMul = bar >= 4 ? 0.084 : 0.078;
      if (night) gainMul *= 0.86;
      const notes = melody[bar] || [];
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (n[0] !== s) continue;
        const durSec = n[2] * sd * (over ? 1.22 : 1.0);
        this._lead(t, midiToFreq(n[1]), durSec, gainMul * (n[3] || 1), night, (menu || over) ? 0.7 : 0.52);
      }
    }

    // 6) 切分铜管和弦：副歌后半段与战斗中的节奏强调
    if (intro && bar >= 4 && (s === 6 || s === 14)) this._stab(t, tones, 0.05, night);
    if (combat) {
      if (s === 6) this._stab(t, tones, bar >= 4 ? 0.064 : 0.048, night);
      if (s === 14 && bar % 2 === 1) this._stab(t, tones, 0.044, night);
    }
  }

  _kick(t, peak) {
    this.scheduledNotes++;
    this._tone({ t, type: 'sine', f0: 156, f1: 46, dur: 0.14, peak: peak * 0.95, attack: 0.002, dest: this.musicIn });
    this._noise({ t, dur: 0.02, peak: peak * 0.12, filter: { type: 'highpass', freq: 1900, q: 0.5 }, dest: this.musicIn });
  }
  _snare(t, peak) {
    this.scheduledNotes++;
    this._noise({ t, dur: 0.12, peak: peak * 0.64, filter: { type: 'bandpass', freq: 1800, q: 0.6 }, dest: this.musicIn });
    this._tone({ t, type: 'triangle', f0: 192, f1: 150, dur: 0.09, peak: peak * 0.34, attack: 0.002, dest: this.musicIn });
  }
  _hat(t, peak, open) {
    this.scheduledNotes++;
    this._noise({
      t, dur: open ? 0.13 : 0.03, peak: peak * 0.5,
      filter: { type: 'highpass', freq: open ? 7200 : 8600, q: 0.7 },
      dest: this.musicIn,
    });
  }
  _shaker(t, peak) {
    this.scheduledNotes++;
    this._noise({
      t, dur: 0.025, peak: peak * 0.55,
      filter: { type: 'highpass', freq: 5800, q: 0.8 },
      dest: this.musicIn, pan: 0.18,
    });
  }
  _bass(t, freq, dur, peak) {
    this.scheduledNotes++;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak * 0.62, t + 0.008);
    g.gain.setTargetAtTime(peak * 0.44, t + 0.02, 0.09);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.78, 0.045);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(720, t);
    flt.frequency.exponentialRampToValueAtTime(240, t + dur);
    flt.Q.value = 1.2;
    const o1 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = freq;
    const o2 = this.ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = freq * 0.5;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.44;
    o1.connect(flt);
    o2.connect(g2);
    g2.connect(flt);
    flt.connect(g);
    g.connect(this.musicIn);
    o1.start(t); o2.start(t);
    const end = t + dur + 0.12;
    o1.stop(end); o2.stop(end);
  }
  /* 钟琴 / 玻璃拨弦：三角基音 + 高八度泛音 + 低八度衬底，送入延迟与混响 */
  _pluck(t, freq, dur, peak, night, fx) {
    this.scheduledNotes++;
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = freq;
    o1.connect(g);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2.004;
    const g2 = ctx.createGain();
    g2.gain.value = 0.34;
    o2.connect(g2);
    g2.connect(g);
    let o3;
    if (!night) {
      // 白昼加入温暖的失谐锯齿泛音（随衰减收暗）
      o3 = ctx.createOscillator();
      o3.type = 'sawtooth';
      o3.frequency.value = freq * 0.5;
      o3.detune.value = 5;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(2300, t);
      flt.frequency.exponentialRampToValueAtTime(560, t + dur);
      flt.Q.value = 1.2;
      const g3 = ctx.createGain();
      g3.gain.value = 0.28;
      o3.connect(flt);
      flt.connect(g3);
      g3.connect(g);
      o3.start(t);
      o3.stop(t + dur + 0.05);
    } else {
      // 黑夜以低八度三角波填满空间
      o3 = ctx.createOscillator();
      o3.type = 'triangle';
      o3.frequency.value = freq * 0.5;
      const g3 = ctx.createGain();
      g3.gain.value = 0.24;
      o3.connect(g3);
      g3.connect(g);
      o3.start(t);
      o3.stop(t + dur + 0.05);
    }
    g.connect(this.musicIn);
    const sendAmt = fx === undefined ? 0.65 : fx;
    if (this.delaySend) {
      const dg = ctx.createGain();
      dg.gain.value = sendAmt * 0.55;
      g.connect(dg);
      dg.connect(this.delaySend);
    }
    if (this.reverbSend) {
      const rg = ctx.createGain();
      rg.gain.value = sendAmt * 0.72;
      g.connect(rg);
      rg.connect(this.reverbSend);
    }
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  _pad(t, tones, dur, peak, night) {
    this.scheduledNotes++;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.8, dur * 0.25));
    g.gain.setTargetAtTime(0.0001, t + dur * 0.72, dur * 0.14);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(night ? 620 : 1100, t);
    flt.frequency.linearRampToValueAtTime(night ? 920 : 1500, t + dur * 0.5);
    flt.Q.value = 0.6;
    flt.connect(g);
    g.connect(this.musicIn);
    for (const n of tones) {
      for (const det of [-6, 6]) {
        const o = this.ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiToFreq(n);
        o.detune.value = det;
        const og = this.ctx.createGain();
        og.gain.value = 0.28;
        o.connect(og);
        og.connect(flt);
        o.start(t);
        o.stop(t + dur + 0.3);
      }
    }
    if (this.reverbSend) {
      const r = this.ctx.createGain();
      r.gain.value = 0.35;
      g.connect(r);
      r.connect(this.reverbSend);
    }
  }
  /* 铜管合成主旋律：失谐锯齿 + 三角波经动态低通包络，叠加高八度泛音与延迟 / 混响 */
  _lead(t, freq, dur, peak, night, fx) {
    this.scheduledNotes++;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = freq;
    o2.detune.value = night ? -7 : 7;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    const top = Math.min(5200, Math.max(1200, freq * (night ? 3.0 : 4.2)));
    flt.frequency.setValueAtTime(Math.max(380, top * 0.52), t);
    flt.frequency.linearRampToValueAtTime(top, t + Math.min(0.09, dur * 0.42));
    flt.frequency.exponentialRampToValueAtTime(Math.max(480, top * 0.48), t + dur);
    flt.Q.value = 0.9;
    const mix2 = ctx.createGain();
    mix2.gain.value = night ? 0.58 : 0.42;
    o.connect(flt);
    o2.connect(mix2);
    mix2.connect(flt);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.026);
    g.gain.setTargetAtTime(peak * 0.74, t + 0.03, 0.16);
    g.gain.setTargetAtTime(0.0001, t + Math.max(0.06, dur - 0.05), 0.045);
    flt.connect(g);
    g.connect(this.musicIn);
    // 高八度正弦泛音，带来钟琴般的光泽
    const o3 = ctx.createOscillator();
    o3.type = 'sine';
    o3.frequency.value = freq * 2;
    const ge = ctx.createGain();
    ge.gain.setValueAtTime(0.0001, t);
    ge.gain.linearRampToValueAtTime(peak * 0.24, t + 0.02);
    ge.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    o3.connect(ge);
    ge.connect(this.musicIn);
    const send = fx === undefined ? 0.52 : fx;
    if (this.delaySend) {
      const dg = ctx.createGain();
      dg.gain.value = send * 0.48;
      g.connect(dg);
      ge.connect(dg);
      dg.connect(this.delaySend);
    }
    if (this.reverbSend) {
      const rg = ctx.createGain();
      rg.gain.value = send * 0.82;
      g.connect(rg);
      ge.connect(rg);
      rg.connect(this.reverbSend);
    }
    const end = t + Math.max(dur, 0.12) + 0.14;
    o.start(t); o2.start(t); o3.start(t);
    o.stop(end); o2.stop(end); o3.stop(end);
  }
  /* 切分铜管和弦：副歌与战斗段落的节奏重音 */
  _stab(t, tones, peak, night) {
    this.scheduledNotes++;
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(night ? 1150 : 1950, t);
    flt.frequency.exponentialRampToValueAtTime(night ? 520 : 820, t + 0.32);
    flt.Q.value = 0.8;
    flt.connect(g);
    g.connect(this.musicIn);
    if (this.reverbSend) {
      const rg = ctx.createGain();
      rg.gain.value = 0.5;
      g.connect(rg);
      rg.connect(this.reverbSend);
    }
    for (const n of tones) {
      for (const type of ['sawtooth', 'square']) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = midiToFreq(n + 12);
        const og = ctx.createGain();
        og.gain.value = type === 'sawtooth' ? 0.42 : 0.18;
        o.connect(og);
        og.connect(flt);
        o.start(t);
        o.stop(t + 0.42);
      }
    }
  }

  /* ── 提示音统一入口 ───────────────────────────────────────────────────── */
  sfx(name, opts) {
    const o = opts || {};
    this.cueCounts[name] = (this.cueCounts[name] || 0) + 1;
    if (name === 'hitEnemy' && o.killed) this.cueCounts.hitEnemyKill = (this.cueCounts.hitEnemyKill || 0) + 1;
    if (name === 'playerHit' && o.critical) this.cueCounts.playerHitCritical = (this.cueCounts.playerHitCritical || 0) + 1;
    this.sfxLog.push({ name, killed: !!o.killed, critical: !!o.critical, part: o.part || null, at: Math.round(performance.now()) });
    if (this.sfxLog.length > 60) this.sfxLog.shift();
    if (this.ctx && this.unlocked) {
      try {
        this._play(name, o, this.ctx.currentTime + 0.006);
      } catch (err) {
        this.lastError = String(err);
      }
    }
  }

  _play(name, o, t) {
    switch (name) {
      case 'fire': this._cueFire(t, o); break;
      case 'hitEnemy': this._cueHitEnemy(t, o); break;
      case 'playerHit': this._cuePlayerHit(t, o); break;
      case 'lockTick': this._cueLockTick(t); break;
      case 'lockOn': this._cueLockOn(t); break;
      case 'warning': this._cueWarning(t); break;
      case 'enemyFire': this._cueEnemyFire(t, o); break;
      case 'radio': this._cueRadio(t); break;
      case 'click': this._cueClick(t); break;
      case 'select': this._cueSelect(t); break;
      case 'start': this._cueStart(t); break;
      case 'takeoff': this._cueTakeoff(t); break;
      case 'cloud': this._cueCloud(t); break;
      case 'cobra': this._cueCobra(t); break;
      case 'victory': this._cueVictory(t); break;
      case 'defeat': this._cueDefeat(t, o); break;
      case 'toast': this._cueToast(t); break;
      default: break;
    }
  }

  /* 机头机炮：短促金属爆音 + 低频冲击 + 高频噪声 */
  _cueFire(t, o) {
    const pitch = 0.92 + Math.random() * 0.16;
    const pan = (Math.random() * 2 - 1) * 0.26;
    this._tone({ t, type: 'sawtooth', f0: 720 * pitch, f1: 170 * pitch, dur: 0.085, peak: 0.2, attack: 0.002, filter: { type: 'bandpass', freq: 1500, to: 760, q: 0.9 }, pan });
    this._tone({ t, type: 'square', f0: 1380 * pitch, f1: 420 * pitch, dur: 0.05, peak: 0.085, attack: 0.001, filter: { type: 'highpass', freq: 700, q: 0.7 }, pan });
    this._noise({ t, dur: 0.07, peak: 0.2, filter: { type: 'bandpass', freq: 2500, to: 900, q: 1.0 }, pan });
    this._tone({ t, type: 'sine', f0: 165, f1: 68, dur: 0.08, peak: 0.24, attack: 0.002, pan });
  }

  /* 击中敌机：金属铿锵 + 闷响；致命 / 击落追加爆鸣与碎裂 */
  _cueHitEnemy(t, o) {
    const pitch = 0.92 + Math.random() * 0.18;
    this._tone({ t, type: 'square', f0: 1760 * pitch, f1: 980 * pitch, dur: 0.11, peak: 0.15, attack: 0.001, filter: { type: 'bandpass', freq: 1900, q: 1.2 } });
    this._tone({ t, type: 'sine', f0: 560 * pitch, f1: 220, dur: 0.15, peak: 0.22, attack: 0.002 });
    this._noise({ t, dur: 0.07, peak: 0.18, filter: { type: 'highpass', freq: 3200, q: 0.7 } });
    this._tone({ t, type: 'sine', f0: 190, f1: 58, dur: 0.16, peak: 0.3, attack: 0.002 });
    if (o.critical) {
      this._tone({ t: t + 0.02, type: 'triangle', f0: 2480, f1: 1560, dur: 0.16, peak: 0.12, attack: 0.002 });
      this._tone({ t: t + 0.07, type: 'sine', f0: 3320, f1: 2600, dur: 0.2, peak: 0.09, attack: 0.002 });
    }
    if (o.killed) {
      this._noise({ t: t + 0.03, dur: 0.58, peak: 0.4, filter: { type: 'lowpass', freq: 1900, to: 70, q: 0.8 } });
      this._tone({ t: t + 0.03, type: 'sine', f0: 128, f1: 30, dur: 0.62, peak: 0.46, attack: 0.004 });
      this._tone({ t: t + 0.03, type: 'sawtooth', f0: 310, f1: 46, dur: 0.4, peak: 0.13, attack: 0.003, filter: { type: 'lowpass', freq: 900, to: 160, q: 0.8 } });
      for (let i = 0; i < 4; i++) {
        const tt = t + 0.12 + Math.random() * 0.28;
        this._noise({ t: tt, dur: 0.035, peak: 0.1, filter: { type: 'bandpass', freq: 2600 + Math.random() * 2600, q: 2.0 }, pan: Math.random() * 1.2 - 0.6 });
      }
    }
  }

  /* 本机被击中：重低音爆炸 + 机体金属撕裂 + 驾驶舱告警；致命 / 归零追加玻璃碎裂与下坠警报 */
  _cuePlayerHit(t, o) {
    this._tone({ t, type: 'sine', f0: 156, f1: 27, dur: 0.58, peak: 0.62, attack: 0.004 });
    this._noise({ t, dur: 0.5, peak: 0.46, filter: { type: 'lowpass', freq: 1700, to: 90, q: 0.8 } });
    this._tone({ t, type: 'sawtooth', f0: 96, f1: 44, dur: 0.36, peak: 0.24, attack: 0.003, filter: { type: 'lowpass', freq: 620, to: 180, q: 1.0 } });
    this._noise({ t: t + 0.03, dur: 0.18, peak: 0.22, filter: { type: 'bandpass', freq: 2400, to: 620, q: 1.6 } });
    // 座舱告警双音
    for (let i = 0; i < 2; i++) {
      this._tone({ t: t + 0.12 + i * 0.17, type: 'square', f0: i ? 560 : 760, f1: i ? 480 : 680, dur: 0.1, peak: 0.1, attack: 0.003, filter: { type: 'lowpass', freq: 1600, q: 0.6 } });
    }
    if (o.critical) {
      this._noise({ t: t + 0.02, dur: 0.38, peak: 0.34, filter: { type: 'bandpass', freq: 5200, to: 1700, q: 1.2 } });
      for (let i = 0; i < 6; i++) {
        this._tone({ t: t + 0.02 + Math.random() * 0.22, type: 'triangle', f0: 2300 + Math.random() * 2400, f1: 1500 + Math.random() * 900, dur: 0.12, peak: 0.09, pan: Math.random() * 1.6 - 0.8 });
      }
      this._tone({ t: t + 0.1, type: 'sawtooth', f0: 920, f1: 210, dur: 0.72, peak: 0.15, attack: 0.02, filter: { type: 'lowpass', freq: 1900, to: 520, q: 0.8 } });
      this._tone({ t: t + 0.07, type: 'sine', f0: 98, f1: 22, dur: 0.85, peak: 0.5, attack: 0.006 });
      this._noise({ t: t + 0.08, dur: 0.8, peak: 0.34, filter: { type: 'lowpass', freq: 1400, to: 60, q: 0.7 } });
    }
    if (o.depleted) {
      this._tone({ t: t + 0.15, type: 'sawtooth', f0: 240, f1: 34, dur: 0.72, peak: 0.17, attack: 0.01, filter: { type: 'lowpass', freq: 800, to: 120, q: 0.8 } });
      this._noise({ t: t + 0.1, dur: 0.55, peak: 0.24, filter: { type: 'lowpass', freq: 900, to: 60, q: 0.7 } });
    }
  }

  _cueLockTick(t) {
    this._tone({ t, type: 'square', f0: 1240, f1: 1180, dur: 0.035, peak: 0.035, attack: 0.002, filter: { type: 'bandpass', freq: 1400, q: 2.0 } });
  }
  _cueLockOn(t) {
    this._tone({ t, type: 'triangle', f0: 980, f1: 980, dur: 0.06, peak: 0.085, attack: 0.003 });
    this._tone({ t: t + 0.07, type: 'triangle', f0: 1480, f1: 1480, dur: 0.09, peak: 0.085, attack: 0.003 });
  }
  _cueWarning(t) {
    this._tone({ t, type: 'square', f0: 760, f1: 700, dur: 0.085, peak: 0.075, attack: 0.003, filter: { type: 'lowpass', freq: 1700, q: 0.6 } });
    this._tone({ t: t + 0.11, type: 'square', f0: 580, f1: 520, dur: 0.095, peak: 0.075, attack: 0.003, filter: { type: 'lowpass', freq: 1700, q: 0.6 } });
  }
  _cueEnemyFire(t, o) {
    const pan = o && o.pan !== undefined ? o.pan : (Math.random() * 2 - 1) * 0.5;
    this._tone({ t, type: 'sawtooth', f0: 330, f1: 115, dur: 0.12, peak: 0.075, attack: 0.002, filter: { type: 'bandpass', freq: 900, to: 480, q: 1.0 }, pan });
    this._noise({ t, dur: 0.08, peak: 0.065, filter: { type: 'bandpass', freq: 1900, to: 800, q: 1.1 }, pan });
  }
  _cueRadio(t) {
    this._noise({ t, dur: 0.07, peak: 0.09, filter: { type: 'bandpass', freq: 2100, q: 1.4 } });
    this._tone({ t: t + 0.03, type: 'square', f0: 880, f1: 660, dur: 0.09, peak: 0.055, attack: 0.002, filter: { type: 'lowpass', freq: 1800, q: 0.6 } });
  }
  _cueClick(t) {
    this._tone({ t, type: 'sine', f0: 760, f1: 660, dur: 0.045, peak: 0.07, attack: 0.002 });
  }
  _cueSelect(t) {
    this._tone({ t, type: 'triangle', f0: 660, f1: 990, dur: 0.09, peak: 0.1, attack: 0.002 });
  }
  _cueToast(t) {
    this._tone({ t, type: 'sine', f0: 880, f1: 880, dur: 0.07, peak: 0.06, attack: 0.002 });
    this._tone({ t: t + 0.08, type: 'sine', f0: 1320, f1: 1320, dur: 0.1, peak: 0.05, attack: 0.002 });
  }
  _cueStart(t) {
    this._noise({ t, dur: 0.45, peak: 0.18, filter: { type: 'bandpass', freq: 360, to: 2600, q: 0.8 }, attack: 0.15 });
    this._tone({ t, type: 'sine', f0: 84, f1: 156, dur: 0.35, peak: 0.26, attack: 0.04 });
    const notes = [62, 69, 74, 77];
    notes.forEach((m, i) => {
      this._tone({ t: t + 0.12 + i * 0.085, type: 'triangle', f0: midiToFreq(m + 12), f1: midiToFreq(m + 12), dur: 0.26, peak: 0.095, attack: 0.006 });
    });
  }
  _cueTakeoff(t) {
    this._noise({ t, dur: 1.7, peak: 0.24, filter: { type: 'bandpass', freq: 220, to: 1500, q: 0.7 }, attack: 0.7 });
    this._tone({ t, type: 'sawtooth', f0: 46, f1: 96, dur: 1.8, peak: 0.15, attack: 0.6, filter: { type: 'lowpass', freq: 380, to: 900, q: 0.7 } });
    this._tone({ t: t + 1.1, type: 'triangle', f0: 440, f1: 880, dur: 0.3, peak: 0.055, attack: 0.05 });
  }
  _cueCloud(t) {
    this._noise({ t, dur: 1.25, peak: 0.2, filter: { type: 'bandpass', freq: 480, to: 2400, q: 0.5 }, attack: 0.35 });
    this._noise({ t: t + 0.4, dur: 1.1, peak: 0.14, filter: { type: 'lowpass', freq: 900, to: 260, q: 0.5 }, attack: 0.3 });
  }
  /* 眼镜蛇机动：发动机骤降又恢复的咆哮 + 气流呼啸 + 锁定中断提示音 */
  _cueCobra(t) {
    this._noise({ t, dur: 0.75, peak: 0.25, filter: { type: 'bandpass', freq: 360, to: 2800, q: 0.75 }, attack: 0.08 });
    this._noise({ t: t + 0.18, dur: 0.85, peak: 0.2, filter: { type: 'lowpass', freq: 1700, to: 220, q: 0.7 }, attack: 0.07 });
    this._tone({ t, type: 'sawtooth', f0: 190, f1: 56, dur: 0.68, peak: 0.2, attack: 0.04, filter: { type: 'lowpass', freq: 760, to: 260, q: 0.9 } });
    this._tone({ t: t + 0.62, type: 'sawtooth', f0: 64, f1: 142, dur: 0.62, peak: 0.15, attack: 0.05, filter: { type: 'lowpass', freq: 420, to: 880, q: 0.8 } });
    this._tone({ t: t + 0.16, type: 'triangle', f0: 980, f1: 520, dur: 0.22, peak: 0.085, attack: 0.004 });
    this._tone({ t: t + 0.44, type: 'triangle', f0: 720, f1: 420, dur: 0.2, peak: 0.06, attack: 0.004 });
  }
  _cueVictory(t) {
    const seq = [62, 66, 69, 74, 78, 81];
    seq.forEach((m, i) => {
      const tt = t + i * 0.12;
      this._tone({ t: tt, type: 'triangle', f0: midiToFreq(m + 12), dur: 0.5, peak: 0.16, attack: 0.008, filter: { type: 'lowpass', freq: 3200, q: 0.6 } });
      this._tone({ t: tt, type: 'sine', f0: midiToFreq(m), dur: 0.5, peak: 0.1, attack: 0.008 });
    });
    this._noise({ t, dur: 0.9, peak: 0.07, filter: { type: 'highpass', freq: 4200, q: 0.6 }, attack: 0.25 });
  }
  _cueDefeat(t, o) {
    const critical = !o || o.critical !== false;
    this._tone({ t, type: 'sine', f0: 180, f1: 30, dur: 1.15, peak: 0.48, attack: 0.006 });
    this._noise({ t, dur: 1.0, peak: 0.32, filter: { type: 'lowpass', freq: 1100, to: 50, q: 0.7 } });
    const seq = [57, 53, 50, 45];
    seq.forEach((m, i) => {
      this._tone({ t: t + 0.25 + i * 0.22, type: 'sawtooth', f0: midiToFreq(m), f1: midiToFreq(m - 1), dur: 0.55, peak: 0.085, attack: 0.02, filter: { type: 'lowpass', freq: 900, q: 0.7 } });
    });
    if (critical) {
      this._tone({ t: t + 0.05, type: 'sawtooth', f0: 620, f1: 140, dur: 0.7, peak: 0.1, attack: 0.02, filter: { type: 'lowpass', freq: 1300, to: 420, q: 0.8 } });
    }
  }

  /* ── 调试与统计 ───────────────────────────────────────────────────────── */
  sampleRms() {
    if (!this.analyser || !this.ctx) return 0;
    try {
      const buf = new Float32Array(this.analyser.fftSize);
      this.analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      return Math.sqrt(sum / buf.length);
    } catch (e) { return 0; }
  }
  getDebugState() {
    return {
      unlocked: this.unlocked,
      failed: this.failed,
      muted: this.muted,
      mode: this.mode,
      duck: this.duck === undefined ? 1 : this.duck,
      theme: this.theme,
      ctxState: this.ctx ? this.ctx.state : 'none',
      musicStepsScheduled: this.musicStepsScheduled,
      scheduledNotes: this.scheduledNotes,
      step: this.step,
      musicGain: this.musicGain ? this.musicGain.gain.value : 0,
      masterGain: this.master ? this.master.gain.value : 0,
      cueCounts: Object.assign({}, this.cueCounts),
      ambient: Object.assign({}, this.ambient),
      lastError: this.lastError,
    };
  }
}

  /* ───────────── 20-render.js ───────────── */
/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 软件 3D 渲染管线（纯 Canvas 2D，无第三方库）
   透视投影 · 近平面裁剪 · 背面剔除 · 半球 + 方向光着色 · 距离雾 ·
   画家算法深度排序 · 多边形 / 发光精灵 / 曳光线的统一合批绘制。
   ========================================================================== */

const NEAR_PLANE = 0.55;

class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.items = [];
    this.cam = null;
    this.focal = 600;
    this.stats = { polys: 0, sprites: 0, lines: 0, culled: 0, submitted: 0 };
    this.textures = Object.create(null);
    this.paletteCache = Object.create(null);
  }

  resize(w, h) {
    this.width = Math.max(320, Math.floor(w));
    this.height = Math.max(320, Math.floor(h));
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (this.width > 1800 || this.width / this.height > 2.1) dpr = Math.min(dpr, 1.25);
    this.dpr = Math.max(1, dpr);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';
  }

  beginFrame(cam) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.items.length = 0;
    this.stats = { polys: 0, sprites: 0, lines: 0, culled: 0, submitted: 0 };
    this.cam = cam;
    this.focal = (this.height / 2) / Math.tan(cam.fov / 2);
    cam.focal = this.focal;
    cam.cx = this.width / 2 + (cam.offsetX || 0);
    cam.cy = this.height / 2 + (cam.offsetY || 0);
    cam.env = {
      fogStart: cam.fogStart,
      fogEnd: cam.fogEnd,
      fogColor: cam.fogColor,
      ambient: cam.ambient,
      hemiSky: cam.hemiSky,
      hemiGround: cam.hemiGround,
      lightColor: cam.lightColor,
      lightDir: cam.lightDir,
      lightCam: this.dirToCam(cam.lightDir),
    };
    ctx.fillStyle = rgbCss(cam.fogColor);
    ctx.fillRect(0, 0, this.width, this.height);
  }

  /* ── 坐标变换 ─────────────────────────────────────────────────────────── */
  toCamera(p) {
    const c = this.cam;
    const dx = p.x - c.pos.x, dy = p.y - c.pos.y, dz = p.z - c.pos.z;
    return {
      x: dx * c.right.x + dy * c.right.y + dz * c.right.z,
      y: dx * c.up.x + dy * c.up.y + dz * c.up.z,
      z: dx * c.forward.x + dy * c.forward.y + dz * c.forward.z,
    };
  }
  dirToCam(d) {
    const c = this.cam;
    return {
      x: d.x * c.right.x + d.y * c.right.y + d.z * c.right.z,
      y: d.x * c.up.x + d.y * c.up.y + d.z * c.up.z,
      z: d.x * c.forward.x + d.y * c.forward.y + d.z * c.forward.z,
    };
  }
  projectCam(cp) {
    const c = this.cam;
    const s = this.focal / cp.z;
    return { x: c.cx + cp.x * s, y: c.cy - cp.y * s, z: cp.z, scale: s };
  }
  projectPoint(p) {
    const cp = this.toCamera(p);
    if (cp.z <= NEAR_PLANE) return null;
    return this.projectCam(cp);
  }
  projectDir(d) {
    const cp = this.dirToCam(d);
    if (cp.z <= 0.02) return null;
    return this.projectCam(cp);
  }

  _clipNear(pts) {
    const out = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const inA = a.z >= NEAR_PLANE, inB = b.z >= NEAR_PLANE;
      if (inA) out.push(a);
      if (inA !== inB) {
        const t = (NEAR_PLANE - a.z) / (b.z - a.z);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR_PLANE });
      }
    }
    return out;
  }

  /* ── 网格提交：局部空间 → 相机空间 → 着色 / 雾 / 裁剪 / 排序项 ─────────── */
  submitMesh(mesh, basis, opts) {
    const o = opts || {};
    const faces = mesh.faces;
    const cam = this.cam;
    const env = cam.env;
    const scale = o.scale === undefined ? 1 : o.scale;
    const flash = o.flash || 0;
    const fogScale = o.fogScale === undefined ? 1 : o.fogScale;
    const noFog = !!o.noFog;
    const R = basis.right, U = basis.up, F = basis.forward;
    const P = basis.pos;
    const rc = this.dirToCam(R), uc = this.dirToCam(U), fc = this.dirToCam(F);
    const pc = this.toCamera(P);
    const lx = env.lightCam.x, ly = env.lightCam.y, lz = env.lightCam.z;
    const ar0 = env.ambient[0], ag0 = env.ambient[1], ab0 = env.ambient[2];
    const hsr = env.hemiSky[0], hsg = env.hemiSky[1], hsb = env.hemiSky[2];
    const hgr = env.hemiGround[0], hgg = env.hemiGround[1], hgb = env.hemiGround[2];
    const lcr = env.lightColor[0], lcg = env.lightColor[1], lcb = env.lightColor[2];
    const fr = env.fogColor[0], fg = env.fogColor[1], fb = env.fogColor[2];
    const fogStart = env.fogStart, fogInv = 1 / Math.max(1, env.fogEnd - env.fogStart);
    const W = this.width, H = this.height;

    this.stats.submitted += faces.length;

    for (let fi = 0; fi < faces.length; fi++) {
      const face = faces[fi];
      const vs = face.v;
      const n0 = face.n[0], n1 = face.n[1], n2 = face.n[2];
      // 相机空间法线
      let ncx = rc.x * n0 + uc.x * n1 + fc.x * n2;
      let ncy = rc.y * n0 + uc.y * n1 + fc.y * n2;
      let ncz = rc.z * n0 + uc.z * n1 + fc.z * n2;
      // 世界空间法线的 Y 分量（用于半球环境光）
      const nwy = R.y * n0 + U.y * n1 + F.y * n2;
      // 顶点变换到相机空间
      const count = vs.length;
      const cpts = new Array(count);
      let scx = 0, scy = 0, scz = 0;
      let allBehind = true;
      for (let i = 0; i < count; i++) {
        const v = vs[i];
        const ax = v[0] * scale, ay = v[1] * scale, az = v[2] * scale;
        const cx = pc.x + rc.x * ax + uc.x * ay + fc.x * az;
        const cy = pc.y + rc.y * ax + uc.y * ay + fc.y * az;
        const cz = pc.z + rc.z * ax + uc.z * ay + fc.z * az;
        cpts[i] = { x: cx, y: cy, z: cz };
        scx += cx; scy += cy; scz += cz;
        if (cz >= NEAR_PLANE) allBehind = false;
      }
      if (allBehind) { this.stats.culled++; continue; }
      scx /= count; scy /= count; scz /= count;
      // 背面剔除：面法线朝向相机（面中心指向原点的方向为 -center）
      const facing = ncx * scx + ncy * scy + ncz * scz;
      let useN = face.d || false;
      if (facing >= 0) {
        if (!face.d) { this.stats.culled++; continue; }
        ncx = -ncx; ncy = -ncy; ncz = -ncz;
        useN = true;
      }
      void useN;

      // 着色
      const c = face.c;
      let r, g, b;
      if (face.e) {
        r = c[0] * 1.06; g = c[1] * 1.06; b = c[2] * 1.06;
      } else {
        let ndl = ncx * lx + ncy * ly + ncz * lz;
        if (ndl < 0) ndl = 0;
        const hemiT = 0.5 + 0.5 * nwy;
        const hMixR = hgr + (hsr - hgr) * hemiT;
        const hMixG = hgg + (hsg - hgg) * hemiT;
        const hMixB = hgb + (hsb - hgb) * hemiT;
        const sr = ar0 + hMixR * 0.55 + lcr * ndl * 0.78;
        const sg = ag0 + hMixG * 0.55 + lcg * ndl * 0.78;
        const sb = ab0 + hMixB * 0.55 + lcb * ndl * 0.78;
        r = c[0] * sr; g = c[1] * sg; b = c[2] * sb;
      }
      if (flash > 0 && !face.e) {
        const f = clamp01(flash);
        r = lerp(r, 255, f * 0.72); g = lerp(g, 255, f * 0.72); b = lerp(b, 255, f * 0.72);
      }
      // 距离雾
      if (!noFog) {
        const dist = Math.sqrt(scx * scx + scy * scy + scz * scz);
        let fk = (dist - fogStart) * fogInv;
        fk = fk <= 0 ? 0 : (fk >= 1 ? 1 : fk);
        fk = fk * fk * (3 - 2 * fk) * fogScale;
        if (face.e) fk *= 0.3;
        if (fk > 0.002) {
          r = r + (fr - r) * fk; g = g + (fg - g) * fk; b = b + (fb - b) * fk;
        }
      }
      // 近平面裁剪
      const clipped = allBehind ? null : (cpts.some((p) => p.z < NEAR_PLANE) ? this._clipNear(cpts) : cpts);
      if (!clipped || clipped.length < 3) { this.stats.culled++; continue; }
      const pts = new Array(clipped.length * 2);
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (let i = 0; i < clipped.length; i++) {
        const p = clipped[i];
        const inv = this.focal / p.z;
        const sx = cam.cx + p.x * inv;
        const sy = cam.cy - p.y * inv;
        pts[i * 2] = sx; pts[i * 2 + 1] = sy;
        if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
      }
      if (maxX < -24 || minX > W + 24 || maxY < -24 || minY > H + 24) { this.stats.culled++; continue; }
      if ((maxX - minX) < 0.9 && (maxY - minY) < 0.9) { this.stats.culled++; continue; }
      this.items.push({
        kind: 'poly', pts, depth: scz,
        color: `rgb(${Math.round(clamp(r, 0, 255))},${Math.round(clamp(g, 0, 255))},${Math.round(clamp(b, 0, 255))})`,
        alpha: face.a === undefined ? 1 : face.a,
        strokeW: (maxX - minX) * (maxY - minY) > 120 ? 0.7 : 0,
      });
    }
  }

  /* ── 3D 线段（曳光弹、火花、尾迹） ───────────────────────────────────── */
  addLine3D(a, b, colorCss, width, opts) {
    const o = opts || {};
    let ca = this.toCamera(a), cb = this.toCamera(b);
    if (ca.z < NEAR_PLANE && cb.z < NEAR_PLANE) return;
    if (ca.z < NEAR_PLANE) {
      const t = (NEAR_PLANE - ca.z) / (cb.z - ca.z);
      ca = { x: ca.x + (cb.x - ca.x) * t, y: ca.y + (cb.y - ca.y) * t, z: NEAR_PLANE };
    } else if (cb.z < NEAR_PLANE) {
      const t = (NEAR_PLANE - cb.z) / (ca.z - cb.z);
      cb = { x: cb.x + (ca.x - cb.x) * t, y: cb.y + (ca.y - cb.y) * t, z: NEAR_PLANE };
    }
    const pa = this.projectCam(ca), pb = this.projectCam(cb);
    const W = this.width, H = this.height;
    const m = 80;
    if ((pa.x < -m && pb.x < -m) || (pa.x > W + m && pb.x > W + m) || (pa.y < -m && pb.y < -m) || (pa.y > H + m && pb.y > H + m)) return;
    this.items.push({
      kind: 'line', x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, width,
      color: colorCss, depth: (ca.z + cb.z) * 0.5,
      additive: o.additive !== false, alpha: o.alpha === undefined ? 1 : o.alpha,
    });
  }

  /* ── 精灵（云团、爆炸、尾焰、发光点） ─────────────────────────────────── */
  addSprite(opts) {
    const p = opts.pos;
    const cp = this.toCamera(p);
    const size = opts.size;
    const cullNear = opts.cullNear === undefined ? size * 0.22 : opts.cullNear;
    if (cp.z < Math.max(NEAR_PLANE, cullNear)) return;
    const inv = this.focal / cp.z;
    const s = size * inv;
    if (s < 0.7 || s > (opts.maxPx || 5200)) return;
    const x = this.cam.cx + cp.x * inv;
    const y = this.cam.cy - cp.y * inv;
    const half = s * 0.5;
    if (x + half < -20 || x - half > this.width + 20 || y + half < -20 || y - half > this.height + 20) return;
    const tex = opts.texture;
    if (!tex) return;
    this.items.push({
      kind: 'sprite', tex, x, y, s, depth: cp.z + (opts.depthBias || 0),
      alpha: opts.alpha === undefined ? 1 : opts.alpha,
      additive: !!opts.additive,
      stretchX: opts.stretchX, rot: opts.rot,
    });
  }

  /* 直接提交已投影多边形（世界坐标） */
  addFlatPoly(worldPts, colorCss, opts) {
    const o = opts || {};
    const cpts = [];
    let scx = 0, scy = 0, scz = 0, allBehind = true;
    for (let i = 0; i < worldPts.length; i++) {
      const cp = this.toCamera(worldPts[i]);
      cpts.push(cp); scx += cp.x; scy += cp.y; scz += cp.z;
      if (cp.z >= NEAR_PLANE) allBehind = false;
    }
    if (allBehind) return;
    const n = cpts.length;
    scx /= n; scy /= n; scz /= n;
    const clipped = cpts.some((p) => p.z < NEAR_PLANE) ? this._clipNear(cpts) : cpts;
    if (clipped.length < 3) return;
    const pts = new Array(clipped.length * 2);
    for (let i = 0; i < clipped.length; i++) {
      const p = clipped[i];
      const inv = this.focal / p.z;
      pts[i * 2] = this.cam.cx + p.x * inv;
      pts[i * 2 + 1] = this.cam.cy - p.y * inv;
    }
    this.items.push({ kind: 'poly', pts, depth: scz - (o.depthBias || 0), color: colorCss, alpha: o.alpha === undefined ? 1 : o.alpha, strokeW: 0, additive: !!o.additive });
  }

  /* ── 贴图缓存：径向光晕 / 云团 / 烟雾 ─────────────────────────────────── */
  getGlow(rgb, coreRgb) {
    const core = coreRgb || [255, 255, 255];
    const key = `glow:${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0}:${core[0] | 0},${core[1] | 0},${core[2] | 0}`;
    let tex = this.textures[key];
    if (tex) return tex;
    tex = document.createElement('canvas');
    tex.width = 128; tex.height = 128;
    const g = tex.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, rgbaCss(core, 1));
    grad.addColorStop(0.2, rgbaCss(core, 0.86));
    grad.addColorStop(0.48, rgbaCss(rgb, 0.46));
    grad.addColorStop(0.78, rgbaCss(rgb, 0.12));
    grad.addColorStop(1, rgbaCss(rgb, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    this.textures[key] = tex;
    return tex;
  }

  getCloudTexture(mix, variant) {
    const q = Math.round(clamp01(mix) * 12);
    const v = (variant || 0) % 3;
    const key = `cloud:${q}:${v}`;
    let tex = this.textures[key];
    if (tex) return tex;
    let pal = this.paletteCache[q];
    if (!pal) { pal = buildPalette(q / 12); this.paletteCache[q] = pal; }
    tex = document.createElement('canvas');
    tex.width = 160; tex.height = 160;
    const g = tex.getContext('2d');
    const lobes = [
      [[80, 86, 66, 0.92], [58, 72, 44, 0.78], [104, 74, 46, 0.78], [82, 62, 42, 0.62]],
      [[84, 88, 64, 0.92], [110, 82, 42, 0.75], [62, 88, 38, 0.72], [78, 60, 40, 0.6]],
      [[78, 84, 68, 0.92], [52, 86, 40, 0.75], [108, 88, 40, 0.75], [88, 56, 44, 0.64]],
    ][v];
    const shade = mixRgb(pal.cloudShade, pal.cloudBlank, 0.15);
    const lit = pal.cloudLit;
    for (const [cx, cy, rad, alpha] of lobes) {
      const yy = cy - 8;
      const grad = g.createRadialGradient(cx, yy, rad * 0.08, cx, cy, rad);
      grad.addColorStop(0, rgbaCss(lit, alpha));
      grad.addColorStop(0.42, rgbaCss(mixRgb(lit, shade, 0.25), alpha * 0.86));
      grad.addColorStop(0.74, rgbaCss(mixRgb(lit, shade, 0.7), alpha * 0.42));
      grad.addColorStop(1, rgbaCss(shade, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, 160, 160);
    }
    this.textures[key] = tex;
    return tex;
  }

  getSmokeTexture(rgb) {
    const key = `smoke:${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0}`;
    let tex = this.textures[key];
    if (tex) return tex;
    tex = document.createElement('canvas');
    tex.width = 96; tex.height = 96;
    const g = tex.getContext('2d');
    const grad = g.createRadialGradient(48, 48, 4, 48, 48, 46);
    grad.addColorStop(0, rgbaCss(rgb, 0.72));
    grad.addColorStop(0.5, rgbaCss(rgb, 0.42));
    grad.addColorStop(1, rgbaCss(rgb, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 96, 96);
    this.textures[key] = tex;
    return tex;
  }

  /* ── 合批绘制 ─────────────────────────────────────────────────────────── */
  flush() {
    const ctx = this.ctx;
    const items = this.items;
    items.sort((a, b) => b.depth - a.depth);
    let polys = 0, sprites = 0, lines = 0;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === 'poly') {
        polys++;
        const pts = it.pts;
        ctx.globalCompositeOperation = it.additive ? 'lighter' : 'source-over';
        ctx.globalAlpha = it.alpha;
        ctx.fillStyle = it.color;
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
        ctx.closePath();
        ctx.fill();
        if (it.strokeW > 0) {
          ctx.strokeStyle = it.color;
          ctx.lineWidth = it.strokeW;
          ctx.stroke();
        }
      } else if (it.kind === 'sprite') {
        sprites++;
        ctx.globalCompositeOperation = it.additive ? 'lighter' : 'source-over';
        ctx.globalAlpha = it.alpha;
        const hs = it.s * 0.5;
        ctx.drawImage(it.tex, it.x - hs, it.y - hs, it.s, it.s);
      } else if (it.kind === 'line') {
        lines++;
        ctx.globalCompositeOperation = it.additive ? 'lighter' : 'source-over';
        ctx.globalAlpha = it.alpha;
        ctx.strokeStyle = it.color;
        ctx.lineWidth = it.width;
        ctx.beginPath();
        ctx.moveTo(it.x1, it.y1);
        ctx.lineTo(it.x2, it.y2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.stats.polys = polys;
    this.stats.sprites = sprites;
    this.stats.lines = lines;
  }
}

  /* ───────────── 30-models.js ───────────── */
/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 程序化低多边形模型
   三种可设计机体（隼式 / 箭式 / 雷式）、四种涂装、两类敌机、起落架与航母。
   全部由代码实时拼装，无任何模型文件或贴图素材。
   ========================================================================== */

const COLOR_CACHE = Object.create(null);
function col(c) {
  if (Array.isArray(c)) return c;
  if (!COLOR_CACHE[c]) COLOR_CACHE[c] = hexToRgb(c);
  return COLOR_CACHE[c];
}
function norm3Arr(n) {
  const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}
function newellNormal(pts) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return norm3Arr([nx, ny, nz]);
}
function centroidOf(pts) {
  let x = 0, y = 0, z = 0;
  for (const p of pts) { x += p[0]; y += p[1]; z += p[2]; }
  const n = pts.length || 1;
  return [x / n, y / n, z / n];
}
function addRawFace(faces, pts, n, color, opts) {
  const o = opts || {};
  faces.push({
    v: pts.map((p) => [p[0], p[1], p[2]]),
    n: [n[0], n[1], n[2]],
    c: col(color),
    e: !!o.e,
    d: !!o.d,
    a: o.a === undefined ? 1 : o.a,
  });
}
function addPoly(faces, pts, color, opts) {
  const o = opts || {};
  let n = newellNormal(pts);
  if (o.hint) {
    const d = n[0] * o.hint[0] + n[1] * o.hint[1] + n[2] * o.hint[2];
    if (d < 0) n = [-n[0], -n[1], -n[2]];
  }
  addRawFace(faces, pts, n, color, o);
}

function addHull(faces, sections, opts) {
  const o = opts || {};
  const sides = o.sides || 8;
  const rings = sections.map((sec) => {
    const ring = [];
    for (let k = 0; k < sides; k++) {
      const th = (k / sides) * TAU;
      ring.push([Math.cos(th) * sec.w, (sec.y || 0) + Math.sin(th) * sec.h, sec.z]);
    }
    return ring;
  });
  const baseColor = o.color || '#cccccc';
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i], b = sections[i + 1];
    const midY = ((a.y || 0) + (b.y || 0)) / 2;
    const midZ = (a.z + b.z) / 2;
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      const pts = [rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k]];
      let n = newellNormal(pts);
      const fc = centroidOf(pts);
      const dotOut = n[0] * fc[0] + n[1] * (fc[1] - midY) + n[2] * (fc[2] - midZ);
      if (dotOut < 0) n = [-n[0], -n[1], -n[2]];
      let color = baseColor;
      if (o.colorFn) color = o.colorFn(i, k, sides, 'side', pts, n);
      addRawFace(faces, pts, n, color, o);
    }
  }
  if (o.caps !== false) {
    const first = sections[0], last = sections[sections.length - 1];
    const dir = sections[0].z >= last.z ? 1 : -1;
    const noseColor = o.noseColor || (o.colorFn ? o.colorFn(0, 0, sides, 'nose') : baseColor);
    const tailColor = o.tailColor || (o.colorFn ? o.colorFn(sections.length - 2, 0, sides, 'tail') : baseColor);
    addRawFace(faces, rings[0], [0, 0, dir], noseColor, { e: !!o.capEmissive, d: false, a: 1 });
    addRawFace(faces, rings[rings.length - 1], [0, 0, -dir], tailColor, { e: !!o.tailCapEmissive, a: 1 });
  }
}

function addBox(faces, cx, cy, cz, sx, sy, sz, color, opts) {
  const o = opts || {};
  const cs = o.colors || {};
  const skip = o.skip || {};
  const x0 = cx - sx / 2, x1 = cx + sx / 2;
  const y0 = cy - sy / 2, y1 = cy + sy / 2;
  const z0 = cz - sz / 2, z1 = cz + sz / 2;
  const cTop = cs.top || color, cBot = cs.bottom || color, cFront = cs.front || color;
  const cBack = cs.back || color, cRight = cs.right || color, cLeft = cs.left || color;
  const em = { e: !!o.e, a: o.a };
  if (!skip.top) addPoly(faces, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], cTop, Object.assign({ hint: [0, 1, 0] }, em));
  if (!skip.bottom) addPoly(faces, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], cBot, Object.assign({ hint: [0, -1, 0] }, em));
  if (!skip.front) addPoly(faces, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], cFront, Object.assign({ hint: [0, 0, 1] }, em));
  if (!skip.back) addPoly(faces, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], cBack, Object.assign({ hint: [0, 0, -1] }, em));
  if (!skip.right) addPoly(faces, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], cRight, Object.assign({ hint: [1, 0, 0] }, em));
  if (!skip.left) addPoly(faces, [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], cLeft, Object.assign({ hint: [-1, 0, 0] }, em));
}

function addPlate(faces, pts, offset, opts) {
  const o = opts || {};
  const th = offset || [0, 0.1, 0];
  const top = pts.map((p) => [p[0], p[1], p[2]]);
  const bottom = top.map((p) => [p[0] + th[0], p[1] + th[1], p[2] + th[2]]);
  let n = newellNormal(top);
  if (o.normalHint) {
    if (n[0] * o.normalHint[0] + n[1] * o.normalHint[1] + n[2] * o.normalHint[2] < 0) n = [-n[0], -n[1], -n[2]];
  } else {
    const d = n[0] * th[0] + n[1] * th[1] + n[2] * th[2];
    if (d > 0) n = [-n[0], -n[1], -n[2]];
  }
  const edgeColor = o.edge || o.bottom || o.top;
  addRawFace(faces, top, n, o.top, { e: !!o.e });
  addRawFace(faces, bottom, [-n[0], -n[1], -n[2]], o.bottom || o.top, { e: !!o.e });
  const cen = centroidOf(top);
  const cc = [cen[0] + th[0] * 0.5, cen[1] + th[1] * 0.5, cen[2] + th[2] * 0.5];
  for (let i = 0; i < top.length; i++) {
    const a = top[i], b = top[(i + 1) % top.length];
    const a2 = bottom[i], b2 = bottom[(i + 1) % top.length];
    const quad = [a, b, b2, a2];
    let en = newellNormal(quad);
    const ec = centroidOf(quad);
    if (en[0] * (ec[0] - cc[0]) + en[1] * (ec[1] - cc[1]) + en[2] * (ec[2] - cc[2]) < 0) en = [-en[0], -en[1], -en[2]];
    addRawFace(faces, quad, en, edgeColor, { e: !!o.e });
  }
}

function mirrorX(pts) { return pts.map((p) => [-p[0], p[1], p[2]]); }

function liveryPalette(liveryId) {
  const l = LIVERIES[liveryId] || LIVERIES.azure;
  return {
    id: l.id,
    P: col(l.primary), S: col(l.secondary), A: col(l.accent), C: col(l.canopy),
    D: col(l.dark), M: col(l.metal), T: col(l.trim),
    glowNight: hexToRgb('#5fe4ff'),
  };
}
function enemyPalette(variant) {
  const s = ENEMY_SKINS[variant % ENEMY_SKINS.length];
  return { P: col(s.primary), S: col(s.secondary), A: col(s.accent), C: col(s.canopy), D: col(s.dark), M: col(s.metal), T: col(s.trim) };
}

/* 垂直尾翼：x0→x1 外倾，y0→y1 高度，前后缘位置线性收窄 */
function addFin(faces, x0, x1, y0, y1, zFront0, zFront1, zBack0, zBack1, thick, color, tipColor) {
  const split = y0 + (y1 - y0) * 0.7;
  const fx = (y) => x0 + (x1 - x0) * ((y - y0) / (y1 - y0));
  const fz = (y) => zFront0 + (zFront1 - zFront0) * ((y - y0) / (y1 - y0));
  const bz = (y) => zBack0 + (zBack1 - zBack0) * ((y - y0) / (y1 - y0));
  const lower = [[x0, y0, zFront0], [x0, y0, zBack0], [fx(split), split, bz(split)], [fx(split), split, fz(split)]];
  addPlate(faces, lower, [-thick, 0, 0], { top: color, bottom: color, edge: color, normalHint: [1, 0, 0] });
  const upper = [[fx(split), split, fz(split)], [fx(split), split, bz(split)], [x1, y1, zBack1], [x1, y1, zFront1]];
  addPlate(faces, upper, [-thick * 0.82, 0, 0], { top: tipColor || color, bottom: tipColor || color, edge: color, normalHint: [1, 0, 0] });
}

/* ── 现代战斗机细节辅助：蒙皮分块机翼、进气道、挂架与空空导弹 ───────────── */
function addWingSurface(faces, pts, thickness, pal, opts) {
  const o = opts || {};
  const A = pts[0], B = pts[1], C = pts[2], D = pts[3];
  const fr = o.flapRoot === undefined ? 0.27 : o.flapRoot;
  const ft = o.flapTip === undefined ? 0.3 : o.flapTip;
  const B2 = [B[0] + (A[0] - B[0]) * fr, B[1] + (A[1] - B[1]) * fr + 0.004, B[2] + (A[2] - B[2]) * fr];
  const C2 = [C[0] + (D[0] - C[0]) * ft, C[1] + (D[1] - C[1]) * ft + 0.004, C[2] + (D[2] - C[2]) * ft];
  addPlate(faces, [A, B2, C2, D], [0, thickness, 0], {
    top: o.top || pal.P, bottom: o.bottom || pal.P, edge: o.edge || pal.S, normalHint: [0, 1, 0],
  });
  if (o.flap !== false) {
    // 后缘襟副翼：略薄、换色，形成真实战机的蒙皮分块与操纵面缝线
    addPlate(faces, [B2, B, C, C2], [0, thickness * 0.58, 0], {
      top: o.flap || pal.S, bottom: o.flap || pal.S, edge: pal.D, normalHint: [0, 1, 0],
    });
  }
  if (o.band) {
    const t1 = o.bandFrom === undefined ? 0.8 : o.bandFrom;
    const t2 = o.bandTo === undefined ? 0.975 : o.bandTo;
    const lift = o.bandLift || 0.017;
    const le = (t) => [A[0] + (D[0] - A[0]) * t, A[1] + (D[1] - A[1]) * t + lift, A[2] + (D[2] - A[2]) * t];
    const te = (t) => [B[0] + (C[0] - B[0]) * t, B[1] + (C[1] - B[1]) * t + lift, B[2] + (C[2] - B[2]) * t];
    addPlate(faces, [le(t1), te(t1), te(t2), le(t2)], [0, 0.02, 0], {
      top: o.band, bottom: o.band, edge: o.edge || pal.S, normalHint: [0, 1, 0],
    });
  }
}

function addIntake(faces, x, y, zFront, zBack, wF, hF, wB, hB, pal, opts) {
  const o = opts || {};
  const midZ = zFront + (zBack - zFront) * 0.55;
  const wM = wB + (wF - wB) * 0.34;
  const hM = hB + (hF - hB) * 0.34;
  addHull(faces, [
    { z: zFront, w: wF, h: hF, y },
    { z: zFront - 0.06, w: wF * 1.07, h: hF * 1.07, y: y - 0.01 },
    { z: midZ, w: wM, h: hM, y: y - 0.05 },
    { z: zBack, w: wB, h: hB, y: y - 0.08 },
  ], {
    sides: 6, color: o.body || pal.P, noseColor: pal.D, tailColor: pal.D,
    colorFn: (i) => (i === 0 ? (o.lip || pal.S) : (o.body || pal.P)),
  });
}

function addPylon(faces, x, y, z, len, sx, sy, pal) {
  addBox(faces, x, y, z, sx, sy, len, pal.S, { top: pal.P, bottom: pal.S, front: pal.S, back: pal.S });
}

function addMissile(faces, x, y, zFront, len, r, pal, opts) {
  const o = opts || {};
  const body = o.body || pal.T;
  const band = o.band || pal.S;
  const nose = o.nose || pal.A;
  const zBack = zFront - len;
  addHull(faces, [
    { z: zFront, w: 0.014, h: 0.014, y },
    { z: zFront - len * 0.1, w: r * 0.6, h: r * 0.6, y },
    { z: zFront - len * 0.24, w: r * 0.98, h: r * 0.98, y },
    { z: zFront - len * 0.36, w: r, h: r, y },
    { z: zBack + len * 0.16, w: r, h: r, y },
    { z: zBack + len * 0.08, w: r * 0.92, h: r * 0.92, y },
    { z: zBack, w: r * 0.55, h: r * 0.55, y },
  ], {
    sides: 6, color: body, noseColor: nose, tailColor: pal.D,
    colorFn: (i) => (i === 2 ? band : (i === 4 ? band : body)),
  });
  // 十字形尾翼
  const zF = zBack + len * 0.24;
  const fl = len * 0.17;
  const fw = r * 2.7;
  for (const m of [1, -1]) {
    addPlate(faces, [
      [x + m * r * 0.72, y, zF], [x + m * fw, y, zF - fl * 0.55], [x + m * r * 0.72, y, zF - fl],
    ], [0, 0.028, 0], { top: band, bottom: band, edge: pal.D, normalHint: [0, 1, 0] });
    addPlate(faces, [
      [x, y + m * r * 0.72, zF], [x, y + m * fw, zF - fl * 0.55], [x, y + m * r * 0.72, zF - fl],
    ], [0.028, 0, 0], { top: band, bottom: band, edge: pal.D, normalHint: [1, 0, 0] });
  }
}

/* ── 玩家机体：隼式 FALCON（单发轻型多用途战斗机，气泡座舱 / 下颌进气道 / 边条翼 / 单垂尾） ── */
function buildFalcon(pal) {
  const faces = [];
  const radome = pal.S;
  // 机身：10 边截面，前段为深色雷达罩
  addHull(faces, [
    { z: 4.5, w: 0.035, h: 0.035, y: -0.04 },
    { z: 4.2, w: 0.19, h: 0.17, y: -0.04 },
    { z: 3.74, w: 0.4, h: 0.37, y: -0.02 },
    { z: 3.12, w: 0.61, h: 0.58, y: 0.02 },
    { z: 2.3, w: 0.81, h: 0.76, y: 0.04 },
    { z: 1.25, w: 0.94, h: 0.86, y: 0.02 },
    { z: 0.05, w: 1.0, h: 0.88, y: 0.0 },
    { z: -1.15, w: 0.94, h: 0.82, y: -0.02 },
    { z: -2.25, w: 0.81, h: 0.71, y: -0.04 },
    { z: -3.1, w: 0.64, h: 0.57, y: -0.04 },
    { z: -3.58, w: 0.53, h: 0.48, y: -0.04 },
  ], { sides: 10, color: pal.P, noseColor: radome, colorFn: (i) => (i <= 1 ? radome : pal.P) });
  // 机背脊线整流罩
  addHull(faces, [
    { z: 1.05, w: 0.2, h: 0.14, y: 0.85 },
    { z: 0.2, w: 0.29, h: 0.19, y: 0.88 },
    { z: -1.1, w: 0.27, h: 0.17, y: 0.82 },
    { z: -2.7, w: 0.15, h: 0.1, y: 0.7 },
  ], { sides: 6, color: pal.S, noseColor: pal.P, tailColor: pal.S });
  // 水滴形气泡座舱：前后框为金属色，中间为着色玻璃
  addHull(faces, [
    { z: 3.2, w: 0.05, h: 0.05, y: 0.5 },
    { z: 2.94, w: 0.22, h: 0.26, y: 0.55 },
    { z: 2.5, w: 0.4, h: 0.46, y: 0.63 },
    { z: 1.9, w: 0.43, h: 0.49, y: 0.68 },
    { z: 1.34, w: 0.33, h: 0.34, y: 0.66 },
    { z: 0.98, w: 0.15, h: 0.12, y: 0.6 },
  ], { sides: 8, color: pal.C, noseColor: pal.S, tailColor: pal.S, colorFn: (i) => (i === 0 || i === 4 ? pal.S : pal.C) });
  // 下颌进气道与附面层隔板
  addIntake(faces, 0, -0.7, 2.18, 0.4, 0.46, 0.34, 0.58, 0.42, pal, { body: pal.P, lip: pal.S });
  addBox(faces, 0, -0.4, 2.62, 0.88, 0.06, 0.9, pal.S, {});
  // 机头空速管
  addHull(faces, [
    { z: 5.14, w: 0.02, h: 0.02, y: -0.04 },
    { z: 4.98, w: 0.032, h: 0.032, y: -0.04 },
    { z: 4.46, w: 0.055, h: 0.055, y: -0.04 },
  ], { sides: 5, color: pal.M, noseColor: pal.M, tailColor: pal.M });
  // 机翼、边条、挂架、导弹、平尾、垂尾
  for (const m of [1, -1]) {
    const mm = (pts) => (m > 0 ? pts : mirrorX(pts));
    // 边条翼（LERX）
    addPlate(faces, mm([[0.24, 0.2, 3.25], [0.32, 0.06, 1.7], [0.97, 0.02, 0.92]]), [0, 0.065, 0], {
      top: pal.P, bottom: pal.P, edge: pal.S, normalHint: [0, 1, 0],
    });
    // 切尖三角主翼
    addWingSurface(faces, mm([[0.64, 0.03, 1.98], [0.88, -0.02, -2.08], [4.5, 0.1, -2.3], [4.58, 0.1, -1.16]]), 0.15, pal, {
      top: pal.P, flap: pal.S, edge: pal.S, band: pal.A, bandFrom: 0.8, bandTo: 0.975, flapRoot: 0.27, flapTip: 0.3,
    });
    // 翼尖挂架与近距空空导弹
    addBox(faces, m * 4.64, 0.1, -1.48, 0.14, 0.14, 1.3, pal.S, {});
    addMissile(faces, m * 4.73, 0.12, -0.28, 2.25, 0.1, pal, { nose: pal.A, band: pal.S, body: pal.T });
    // 翼下挂架与中距导弹
    addPylon(faces, m * 2.92, -0.22, -0.72, 1.25, 0.14, 0.28, pal);
    addMissile(faces, m * 2.92, -0.44, 0.42, 2.25, 0.095, pal, { nose: pal.A, band: pal.S, body: pal.T });
    // 全动平尾
    addWingSurface(faces, mm([[0.62, 0.04, -2.3], [0.62, 0.04, -3.12], [2.26, 0.12, -3.42], [2.28, 0.12, -3.08]]), 0.09, pal, {
      top: pal.P, flap: pal.S, edge: pal.S, flapRoot: 0.3, flapTip: 0.32,
    });
    // 垂尾根部整流罩
    addHull(faces, [
      { z: -1.05, w: 0.11, h: 0.12, y: 0.58 },
      { z: -1.8, w: 0.13, h: 0.16, y: 0.72 },
      { z: -2.95, w: 0.08, h: 0.08, y: 0.56 },
    ], { sides: 5, color: pal.S, noseColor: pal.P, tailColor: pal.S });
  }
  // 单垂尾（下部深蓝、翼尖橙色识别带）
  addFin(faces, 0, 0.04, 0.56, 2.34, -1.32, -2.24, -2.96, -3.14, 0.14, pal.S, pal.A);
  // 机腹副油箱
  addHull(faces, [
    { z: 1.05, w: 0.05, h: 0.05, y: -0.96 },
    { z: 0.75, w: 0.2, h: 0.2, y: -0.98 },
    { z: 0.35, w: 0.29, h: 0.29, y: -1.0 },
    { z: -1.35, w: 0.29, h: 0.29, y: -1.0 },
    { z: -1.95, w: 0.2, h: 0.2, y: -0.98 },
    { z: -2.25, w: 0.07, h: 0.07, y: -0.96 },
  ], { sides: 8, color: pal.T, noseColor: pal.S, tailColor: pal.S, colorFn: (i) => (i === 1 ? pal.S : pal.T) });
  addBox(faces, 0, -0.66, -0.55, 0.12, 0.36, 1.4, pal.S, {});
  // 单发收敛-扩张尾喷口（12 边金属环 + 发光内芯）
  addHull(faces, [
    { z: -3.5, w: 0.53, h: 0.48, y: -0.04 },
    { z: -3.92, w: 0.6, h: 0.55, y: -0.04 },
    { z: -4.2, w: 0.58, h: 0.53, y: -0.04 },
    { z: -4.44, w: 0.47, h: 0.42, y: -0.04 },
    { z: -4.52, w: 0.38, h: 0.34, y: -0.04 },
  ], { sides: 12, color: pal.M, noseColor: pal.M, tailColor: [255, 190, 110], tailCapEmissive: true, colorFn: (i) => (i <= 1 ? pal.M : pal.D) });
  addRawFace(faces, [[-0.28, -0.02, -4.535], [0.28, -0.02, -4.535], [0.28, 0.24, -4.535], [-0.28, 0.24, -4.535]], [0, 0, -1], [255, 214, 150], { e: true });
  return {
    faces, muzzles: [{ x: -0.25, y: -0.04, z: 4.62 }, { x: 0.25, y: -0.04, z: 4.62 }],
    nozzles: [{ x: 0, y: -0.04, z: -4.64 }],
    tips: { left: [-4.76, 0.12, -0.62], right: [4.76, 0.12, -0.62] },
    flameScale: 1.02, name: 'falcon',
  };
}

/* ── 玩家机体：箭式 ARROW（单发鸭式三角翼截击机，DSI 侧进气道 / 大后掠垂尾 / 腹鳍） ── */
function buildArrow(pal) {
  const faces = [];
  const radome = pal.S;
  addHull(faces, [
    { z: 4.88, w: 0.03, h: 0.03, y: 0.0 },
    { z: 4.58, w: 0.17, h: 0.15, y: 0.0 },
    { z: 4.12, w: 0.33, h: 0.3, y: 0.01 },
    { z: 3.48, w: 0.5, h: 0.46, y: 0.02 },
    { z: 2.62, w: 0.68, h: 0.62, y: 0.03 },
    { z: 1.62, w: 0.84, h: 0.76, y: 0.02 },
    { z: 0.4, w: 0.92, h: 0.82, y: 0.0 },
    { z: -0.9, w: 0.86, h: 0.76, y: 0.0 },
    { z: -2.0, w: 0.72, h: 0.64, y: 0.0 },
    { z: -2.9, w: 0.56, h: 0.5, y: 0.0 },
    { z: -3.48, w: 0.45, h: 0.41, y: 0.0 },
  ], { sides: 10, color: pal.P, noseColor: radome, colorFn: (i) => (i <= 1 ? radome : pal.P) });
  // 机背脊线
  addHull(faces, [
    { z: 1.25, w: 0.18, h: 0.12, y: 0.82 },
    { z: 0.3, w: 0.28, h: 0.18, y: 0.86 },
    { z: -1.0, w: 0.26, h: 0.16, y: 0.8 },
    { z: -2.7, w: 0.14, h: 0.09, y: 0.68 },
  ], { sides: 6, color: pal.S, noseColor: pal.P, tailColor: pal.S });
  // 前移的气泡座舱
  addHull(faces, [
    { z: 3.52, w: 0.04, h: 0.04, y: 0.44 },
    { z: 3.28, w: 0.2, h: 0.22, y: 0.48 },
    { z: 2.88, w: 0.36, h: 0.4, y: 0.56 },
    { z: 2.3, w: 0.4, h: 0.45, y: 0.6 },
    { z: 1.74, w: 0.3, h: 0.32, y: 0.59 },
    { z: 1.42, w: 0.12, h: 0.1, y: 0.54 },
  ], { sides: 8, color: pal.C, noseColor: pal.S, tailColor: pal.S, colorFn: (i) => (i === 0 || i === 4 ? pal.S : pal.C) });
  // 机头红外搜索跟踪传感器（小玻璃球）
  addHull(faces, [
    { z: 3.48, w: 0.05, h: 0.05, y: 0.52 },
    { z: 3.38, w: 0.11, h: 0.11, y: 0.55 },
    { z: 3.2, w: 0.09, h: 0.09, y: 0.56 },
  ], { sides: 6, color: pal.D, noseColor: pal.C, tailColor: pal.S });
  // 机身两侧进气道
  for (const m of [1, -1]) {
    addIntake(faces, m * 0.74, -0.36, 2.62, 0.5, 0.3, 0.28, 0.4, 0.36, pal, { body: pal.P, lip: pal.S });
  }
  // 鸭翼、三角主翼、导弹、单垂尾与腹鳍
  for (const m of [1, -1]) {
    const mm = (pts) => (m > 0 ? pts : mirrorX(pts));
    // 鸭翼
    addWingSurface(faces, mm([[0.5, 0.15, 3.06], [0.5, 0.15, 2.24], [1.62, 0.19, 2.05], [1.62, 0.19, 2.5]]), 0.07, pal, {
      top: pal.P, flap: pal.S, edge: pal.S, flapRoot: 0.3, flapTip: 0.32, bandLift: 0.014,
    });
    // 边条翼
    addPlate(faces, mm([[0.22, 0.2, 3.62], [0.36, 0.08, 2.0], [0.97, 0.02, 0.95]]), [0, 0.06, 0], {
      top: pal.P, bottom: pal.P, edge: pal.S, normalHint: [0, 1, 0],
    });
    // 大三角主翼
    addWingSurface(faces, mm([[0.6, 0.04, 2.35], [0.74, -0.02, -2.95], [4.55, 0.08, -2.55], [4.55, 0.08, -2.0]]), 0.15, pal, {
      top: pal.P, flap: pal.S, edge: pal.S, band: pal.A, bandFrom: 0.78, bandTo: 0.965, flapRoot: 0.24, flapTip: 0.26,
    });
    // 翼尖挂架与近距导弹
    addBox(faces, m * 4.62, 0.08, -2.32, 0.13, 0.13, 1.0, pal.S, {});
    addMissile(faces, m * 4.7, 0.1, -1.2, 2.05, 0.095, pal, { nose: pal.A, band: pal.S, body: pal.T });
    // 翼下挂架与中距导弹
    addPylon(faces, m * 2.62, -0.24, -0.82, 1.2, 0.13, 0.26, pal);
    addMissile(faces, m * 2.62, -0.46, 0.32, 2.3, 0.095, pal, { nose: pal.A, band: pal.S, body: pal.T });
    // 腹鳍（向内下倾）
    addFin(faces, m * 0.82, m * 0.52, -1.08, -0.32, -1.9, -2.42, -2.76, -3.04, 0.09, pal.S, pal.P);
  }
  // 大后掠单垂尾
  addFin(faces, 0, 0.05, 0.5, 2.46, -1.1, -2.18, -2.86, -3.16, 0.14, pal.S, pal.A);
  // 单发尾喷口
  addHull(faces, [
    { z: -3.42, w: 0.46, h: 0.42, y: 0.0 },
    { z: -3.84, w: 0.54, h: 0.5, y: 0.0 },
    { z: -4.14, w: 0.52, h: 0.48, y: 0.0 },
    { z: -4.36, w: 0.42, h: 0.38, y: 0.0 },
    { z: -4.44, w: 0.34, h: 0.3, y: 0.0 },
  ], { sides: 12, color: pal.M, noseColor: pal.M, tailColor: [255, 190, 110], tailCapEmissive: true, colorFn: (i) => (i <= 1 ? pal.M : pal.D) });
  addRawFace(faces, [[-0.24, 0.02, -4.455], [0.24, 0.02, -4.455], [0.24, 0.26, -4.455], [-0.24, 0.26, -4.455]], [0, 0, -1], [255, 214, 150], { e: true });
  return {
    faces, muzzles: [{ x: -0.22, y: 0.0, z: 4.94 }, { x: 0.22, y: 0.0, z: 4.94 }],
    nozzles: [{ x: 0, y: 0, z: -4.56 }],
    tips: { left: [-4.73, 0.1, -1.62], right: [4.73, 0.1, -1.62] },
    flameScale: 0.98, name: 'arrow',
  };
}

/* ── 玩家机体：雷式 TITAN（双发重型制空战斗机，双进气道 / 双垂尾 / 双引擎舱 / 重挂载） ────── */
function buildTitan(pal) {
  const faces = [];
  const radome = pal.S;
  addHull(faces, [
    { z: 4.44, w: 0.04, h: 0.04, y: -0.04 },
    { z: 4.12, w: 0.21, h: 0.19, y: -0.04 },
    { z: 3.66, w: 0.43, h: 0.39, y: -0.02 },
    { z: 3.1, w: 0.66, h: 0.6, y: 0.0 },
    { z: 2.35, w: 0.88, h: 0.8, y: 0.02 },
    { z: 1.4, w: 1.03, h: 0.92, y: 0.02 },
    { z: 0.2, w: 1.12, h: 0.96, y: 0.0 },
    { z: -1.1, w: 1.08, h: 0.9, y: -0.02 },
    { z: -2.2, w: 0.98, h: 0.82, y: -0.03 },
    { z: -3.0, w: 0.8, h: 0.68, y: -0.03 },
    { z: -3.45, w: 0.62, h: 0.56, y: -0.03 },
  ], { sides: 10, color: pal.P, noseColor: radome, colorFn: (i) => (i <= 1 ? radome : pal.P) });
  // 机背脊线
  addHull(faces, [
    { z: 1.05, w: 0.26, h: 0.18, y: 0.88 },
    { z: 0.2, w: 0.37, h: 0.25, y: 0.9 },
    { z: -1.2, w: 0.34, h: 0.23, y: 0.83 },
    { z: -2.85, w: 0.19, h: 0.13, y: 0.69 },
  ], { sides: 6, color: pal.S, noseColor: pal.P, tailColor: pal.S });
  // 气泡座舱
  addHull(faces, [
    { z: 3.02, w: 0.05, h: 0.05, y: 0.52 },
    { z: 2.8, w: 0.22, h: 0.24, y: 0.58 },
    { z: 2.4, w: 0.4, h: 0.44, y: 0.66 },
    { z: 1.88, w: 0.44, h: 0.48, y: 0.7 },
    { z: 1.32, w: 0.34, h: 0.34, y: 0.68 },
    { z: 1.0, w: 0.14, h: 0.12, y: 0.62 },
  ], { sides: 8, color: pal.C, noseColor: pal.S, tailColor: pal.S, colorFn: (i) => (i === 0 || i === 4 ? pal.S : pal.C) });
  // 机头红外传感器球
  addHull(faces, [
    { z: 3.08, w: 0.06, h: 0.06, y: 0.52 },
    { z: 2.96, w: 0.13, h: 0.13, y: 0.55 },
    { z: 2.76, w: 0.1, h: 0.1, y: 0.57 },
  ], { sides: 6, color: pal.D, noseColor: pal.C, tailColor: pal.S });
  // 两侧进气道、双引擎舱与双喷口、机翼、挂载、平尾与双垂尾
  for (const m of [1, -1]) {
    const mm = (pts) => (m > 0 ? pts : mirrorX(pts));
    addIntake(faces, m * 0.86, -0.4, 2.42, 0.32, 0.34, 0.32, 0.46, 0.42, pal, { body: pal.P, lip: pal.S });
    // 边条翼
    addPlate(faces, mm([[0.32, 0.22, 3.36], [0.48, 0.1, 2.14], [1.14, 0.02, 1.0]]), [0, 0.07, 0], {
      top: pal.P, bottom: pal.P, edge: pal.S, normalHint: [0, 1, 0],
    });
    // 宽大后掠主翼
    addWingSurface(faces, mm([[0.94, 0.03, 2.15], [1.08, -0.02, -2.2], [4.86, 0.09, -2.42], [4.94, 0.09, -1.25]]), 0.17, pal, {
      top: pal.P, flap: pal.S, edge: pal.S, band: pal.A, bandFrom: 0.8, bandTo: 0.972, flapRoot: 0.27, flapTip: 0.3,
    });
    // 引擎舱
    addHull(faces, [
      { z: 1.55, w: 0.26, h: 0.24, y: -0.42 },
      { z: 1.0, w: 0.42, h: 0.4, y: -0.5 },
      { z: -0.6, w: 0.46, h: 0.44, y: -0.52 },
      { z: -2.2, w: 0.46, h: 0.44, y: -0.5 },
      { z: -3.3, w: 0.42, h: 0.4, y: -0.46 },
      { z: -3.95, w: 0.38, h: 0.36, y: -0.44 },
    ], { sides: 8, color: pal.P, noseColor: pal.D, tailColor: pal.M, colorFn: (i) => (i === 0 ? pal.S : (i >= 4 ? pal.M : pal.P)) });
    // 尾喷口
    addHull(faces, [
      { z: -3.9, w: 0.4, h: 0.38, y: -0.45 },
      { z: -4.22, w: 0.46, h: 0.44, y: -0.45 },
      { z: -4.45, w: 0.4, h: 0.38, y: -0.45 },
      { z: -4.54, w: 0.33, h: 0.31, y: -0.45 },
    ], { sides: 12, color: pal.M, noseColor: pal.M, tailColor: [255, 180, 100], tailCapEmissive: true, colorFn: (i) => (i <= 1 ? pal.M : pal.D) });
    addRawFace(faces, [[m * 0.92 - 0.22, -0.45 + 0.02, -4.555], [m * 0.92 + 0.22, -0.45 + 0.02, -4.555], [m * 0.92 + 0.22, -0.45 + 0.28, -4.555], [m * 0.92 - 0.22, -0.45 + 0.28, -4.555]], [0, 0, -1], [255, 206, 140], { e: true });
    // 全动平尾
    addWingSurface(faces, mm([[0.72, 0.06, -2.35], [0.72, 0.06, -3.18], [2.48, 0.14, -3.58], [2.5, 0.14, -3.18]]), 0.11, pal, {
      top: pal.P, flap: pal.S, edge: pal.S, flapRoot: 0.3, flapTip: 0.32,
    });
    // 双垂尾根部的边条整流
    addHull(faces, [
      { z: -1.25, w: 0.12, h: 0.1, y: 0.6 },
      { z: -2.0, w: 0.15, h: 0.16, y: 0.76 },
      { z: -3.1, w: 0.09, h: 0.08, y: 0.58 },
    ], { sides: 5, color: pal.S, noseColor: pal.P, tailColor: pal.S });
    // 双外倾垂尾
    addFin(faces, m * 1.26, m * 1.6, 0.6, 2.34, -1.56, -2.38, -2.98, -3.16, 0.15, pal.S, pal.A);
    // 翼下双挂架与重型导弹
    addPylon(faces, m * 2.42, -0.2, -0.65, 1.3, 0.14, 0.28, pal);
    addMissile(faces, m * 2.42, -0.44, 0.62, 2.65, 0.11, pal, { nose: pal.A, band: pal.S, body: pal.T });
    addPylon(faces, m * 3.58, -0.14, -0.86, 1.15, 0.13, 0.25, pal);
    addMissile(faces, m * 3.58, -0.36, 0.28, 2.3, 0.1, pal, { nose: pal.A, band: pal.S, body: pal.T });
  }
  return {
    faces, muzzles: [{ x: -0.32, y: -0.04, z: 4.5 }, { x: 0.32, y: -0.04, z: 4.5 }],
    nozzles: [{ x: -0.92, y: -0.45, z: -4.66 }, { x: 0.92, y: -0.45, z: -4.66 }],
    tips: { left: [-4.98, 0.11, -1.75], right: [4.98, 0.11, -1.75] },
    flameScale: 1.22, name: 'titan',
  };
}

/* ── 敌机：秃鹫（后掠翼单垂尾）与伯劳（三角翼双垂尾） ────────────────────── */
function buildEnemyVulture(pal) {
  const faces = [];
  addHull(faces, [
    { z: 4.28, w: 0.04, h: 0.04, y: -0.02 },
    { z: 3.9, w: 0.3, h: 0.28, y: -0.02 },
    { z: 3.0, w: 0.6, h: 0.56, y: 0.0 },
    { z: 1.8, w: 0.86, h: 0.78, y: 0.0 },
    { z: 0.2, w: 0.98, h: 0.86, y: 0.0 },
    { z: -1.5, w: 0.9, h: 0.78, y: -0.02 },
    { z: -2.8, w: 0.62, h: 0.56, y: -0.03 },
    { z: -3.5, w: 0.44, h: 0.4, y: -0.03 },
  ], { sides: 6, color: pal.P, noseColor: pal.A, colorFn: (i) => (i === 0 ? pal.A : (i === 1 || i === 2 ? pal.S : pal.P)) });
  addHull(faces, [
    { z: 2.38, w: 0.07, h: 0.07, y: 0.54 },
    { z: 2.08, w: 0.28, h: 0.28, y: 0.6 },
    { z: 1.45, w: 0.38, h: 0.4, y: 0.68 },
    { z: 0.8, w: 0.28, h: 0.28, y: 0.68 },
    { z: 0.6, w: 0.12, h: 0.1, y: 0.62 },
  ], { sides: 6, color: pal.C, noseColor: pal.C, tailColor: pal.D });
  for (const m of [1, -1]) {
    const wing = [[0.72, -0.1, 1.25], [0.84, -0.1, -2.0], [4.15, 0.08, -2.32], [4.2, 0.08, -0.76]];
    addPlate(faces, m > 0 ? wing : mirrorX(wing), [0, 0.15, 0], { top: pal.P, bottom: pal.S, edge: pal.D, normalHint: [0, 1, 0] });
    const tip = [[3.4, 0.03, -0.32], [3.46, 0.03, -2.27], [4.18, 0.1, -2.32], [4.22, 0.1, -0.8]];
    addPlate(faces, m > 0 ? tip : mirrorX(tip), [0, 0.03, 0], { top: pal.A, bottom: pal.A, edge: pal.D, normalHint: [0, 1, 0] });
    const stab = [[0.56, 0.0, -2.3], [0.56, 0.0, -3.05], [1.86, 0.06, -3.35], [1.88, 0.06, -3.0]];
    addPlate(faces, m > 0 ? stab : mirrorX(stab), [0, 0.08, 0], { top: pal.S, bottom: pal.P, edge: pal.D, normalHint: [0, 1, 0] });
    addBox(faces, m * 0.82, -0.34, 0.78, 0.3, 0.38, 1.3, pal.S, { colors: { front: pal.D } });
  }
  addFin(faces, 0, 0.05, 0.5, 2.06, -1.45, -2.28, -2.82, -2.98, 0.12, pal.S, pal.A);
  addHull(faces, [
    { z: -3.45, w: 0.46, h: 0.42, y: -0.03 },
    { z: -4.02, w: 0.48, h: 0.44, y: -0.03 },
    { z: -4.14, w: 0.4, h: 0.37, y: -0.03 },
  ], { sides: 6, color: pal.M, noseColor: pal.M, tailColor: [255, 150, 80], tailCapEmissive: true });
  return {
    faces, muzzles: [{ x: -0.22, y: -0.02, z: 4.32 }, { x: 0.22, y: -0.02, z: 4.32 }],
    nozzles: [{ x: 0, y: -0.03, z: -4.26 }],
    tips: { left: [-4.2, 0.1, -1.2], right: [4.2, 0.1, -1.2] },
    flameScale: 0.8, name: 'vulture',
  };
}

function buildEnemyShrike(pal) {
  const faces = [];
  addHull(faces, [
    { z: 4.25, w: 0.04, h: 0.04, y: 0.0 },
    { z: 3.85, w: 0.28, h: 0.26, y: 0.0 },
    { z: 2.95, w: 0.58, h: 0.52, y: 0.02 },
    { z: 1.75, w: 0.82, h: 0.74, y: 0.02 },
    { z: 0.15, w: 0.94, h: 0.82, y: 0.0 },
    { z: -1.5, w: 0.84, h: 0.72, y: 0.0 },
    { z: -2.8, w: 0.56, h: 0.5, y: 0.0 },
    { z: -3.45, w: 0.38, h: 0.35, y: 0.0 },
  ], { sides: 6, color: pal.P, noseColor: pal.A, colorFn: (i) => (i === 0 ? pal.A : (i <= 2 ? pal.S : pal.P)) });
  addHull(faces, [
    { z: 2.5, w: 0.06, h: 0.06, y: 0.52 },
    { z: 2.2, w: 0.26, h: 0.27, y: 0.58 },
    { z: 1.6, w: 0.36, h: 0.39, y: 0.66 },
    { z: 0.98, w: 0.27, h: 0.27, y: 0.65 },
    { z: 0.8, w: 0.11, h: 0.1, y: 0.6 },
  ], { sides: 6, color: pal.C, noseColor: pal.C, tailColor: pal.D });
  for (const m of [1, -1]) {
    // 后掠翼 + 翼尖上反
    const wing = [[0.7, -0.1, 1.35], [0.8, -0.1, -2.25], [4.12, 0.14, -1.96], [3.45, 0.14, -0.62]];
    addPlate(faces, m > 0 ? wing : mirrorX(wing), [0, 0.14, 0], { top: pal.P, bottom: pal.S, edge: pal.D, normalHint: [0, 1, 0] });
    const tip = [[3.12, 0.1, -0.52], [3.25, 0.1, -2.07], [4.12, 0.165, -1.96], [3.5, 0.165, -0.67]];
    addPlate(faces, m > 0 ? tip : mirrorX(tip), [0, 0.03, 0], { top: pal.A, bottom: pal.A, edge: pal.D, normalHint: [0, 1, 0] });
    // 翼尖小翼（向上折起的双垂尾）
    addFin(faces, m * 3.75, m * 3.95, 0.16, 1.12, -0.75, -1.3, -1.9, -2.05, 0.1, pal.S, pal.A);
    addBox(faces, m * 0.78, -0.32, 0.72, 0.28, 0.36, 1.25, pal.S, { colors: { front: pal.D } });
    addBox(faces, m * 2.2, -0.3, -0.6, 0.3, 0.26, 1.5, pal.D, { colors: { front: pal.A, back: pal.M } });
  }
  addHull(faces, [
    { z: -3.4, w: 0.4, h: 0.36, y: 0.0 },
    { z: -3.96, w: 0.42, h: 0.38, y: 0.0 },
    { z: -4.08, w: 0.35, h: 0.32, y: 0.0 },
  ], { sides: 6, color: pal.M, noseColor: pal.M, tailColor: [255, 150, 80], tailCapEmissive: true });
  return {
    faces, muzzles: [{ x: -0.21, y: 0.0, z: 4.3 }, { x: 0.21, y: 0.0, z: 4.3 }],
    nozzles: [{ x: 0, y: 0, z: -4.2 }],
    tips: { left: [-4.12, 0.18, -1.3], right: [4.12, 0.18, -1.3] },
    flameScale: 0.78, name: 'shrike',
  };
}

/* ── 起落架（仅在航母起飞滑跑与离舰瞬间显示） ───────────────────────────── */
function buildGearMesh() {
  const faces = [];
  const metal = '#7f8b97', tire = '#161b22', dark = '#2a323c';
  addBox(faces, 0, -0.9, 3.0, 0.12, 0.95, 0.12, metal, {});
  addBox(faces, 0, -1.33, 3.0, 0.2, 0.5, 0.5, tire, {});
  addBox(faces, 0, -1.33, 3.0, 0.09, 0.32, 0.56, dark, {});
  for (const m of [1, -1]) {
    addBox(faces, m * 1.05, -0.9, -0.3, 0.13, 1.0, 0.13, metal, {});
    addBox(faces, m * 1.05, -1.3, -0.3, 0.28, 0.54, 0.64, tire, {});
    addBox(faces, m * 1.05, -1.3, -0.3, 0.12, 0.34, 0.7, dark, {});
    addBox(faces, m * 0.66, -0.92, -0.3, 0.8, 0.1, 0.1, metal, {});
  }
  return { faces, muzzles: [], nozzles: [], tips: { left: [0, 0, 0], right: [0, 0, 0] }, name: 'gear' };
}

/* ── 航空母舰：海上机场、舰岛、雷达桅杆、跑道标线与甲板灯 ────────────────── */
const DECK_TOP = 9.2;
const DECK_Z0 = -46, DECK_Z1 = 43, DECK_HALF_X = 12.5;
const DECK_LIGHTS = [];

function buildCarrierMesh() {
  const faces = [];
  const hullSide = '#5f6b7a', hullDark = '#47525f', hullRed = '#7a3a34', deckBase = '#3a4452', deckEdge = '#5a6674';
  const paint = '#efe6d2', paintDim = '#b9c2cc', warn = '#ffb23e';

  // 水线以下红色舰底 + 主船体
  addBox(faces, 0, 0.85, -2, 20.4, 1.5, 80, hullRed, { colors: { top: hullRed, bottom: hullRed, left: hullRed, right: hullRed, front: hullRed, back: hullRed } });
  addBox(faces, 0, 4.5, -2, 21.6, 6.2, 82, hullSide, { colors: { top: hullDark, bottom: hullRed, left: hullSide, right: hullSide, front: hullDark, back: hullDark } });
  addBox(faces, 0, 8.2, -2, 23.2, 1.4, 86, deckEdge, { colors: { left: deckEdge, right: deckEdge, front: hullDark, back: hullDark, bottom: hullDark } });
  // 舰艏收窄
  const bz = 39, tipZ = 54;
  const bowTopY = 8.6, bowBotY = 0.5, bw = 10.6, tw = 1.8;
  addPoly(faces, [[-bw, bowTopY, bz], [-bw + 1.2, bowBotY, bz], [0, 0.2, tipZ], [0, bowTopY + 0.6, tipZ]], hullSide, { hint: [-0.5, 0.2, 0.5] });
  addPoly(faces, [[bw, bowTopY, bz], [bw - 1.2, bowBotY, bz], [0, 0.2, tipZ], [0, bowTopY + 0.6, tipZ]], hullSide, { hint: [0.5, 0.2, 0.5] });
  addPoly(faces, [[-bw + 1.2, bowBotY, bz], [bw - 1.2, bowBotY, bz], [0, 0.2, tipZ]], hullRed, { hint: [0, -1, 0] });
  // 舰艏飞行甲板延伸
  const bowDeck = [[-DECK_HALF_X, DECK_TOP, DECK_Z1], [DECK_HALF_X, DECK_TOP, DECK_Z1], [tw, DECK_TOP, tipZ - 1], [-tw, DECK_TOP, tipZ - 1]];
  addPlate(faces, bowDeck, [0, 0.85, 0], { top: deckBase, bottom: hullDark, edge: deckEdge, normalHint: [0, 1, 0] });
  // 舰艉小平台
  addBox(faces, 0, 8.3, -47.5, 21, 1.9, 3.2, deckEdge, {});
  // 侧面走廊与防雷突出部
  addBox(faces, -11.2, 7.4, -6, 2.0, 1.1, 52, '#6b7785', {});
  addBox(faces, 11.2, 7.4, 24, 1.6, 1.1, 26, '#6b7785', {});

  // 甲板顶面：沿 Z 轴切分为窄条，保证画家算法下与标线的深度次序稳定
  const tileLen = 1.5;
  const tiles = Math.ceil((DECK_Z1 - DECK_Z0) / tileLen);
  for (let i = 0; i < tiles; i++) {
    const z0 = DECK_Z0 + i * tileLen;
    const z1 = Math.min(DECK_Z1, z0 + tileLen);
    for (let half = 0; half < 2; half++) {
      const x0 = half === 0 ? -DECK_HALF_X : 0;
      const x1 = half === 0 ? 0 : DECK_HALF_X;
      const shade = 1 + ((i * 7 + half * 3) % 5 - 2) * 0.012;
      const c = [Math.round(58 * shade), Math.round(68 * shade), Math.round(82 * shade)];
      addRawFace(faces, [[x0, DECK_TOP, z0], [x1, DECK_TOP, z0], [x1, DECK_TOP, z1], [x0, DECK_TOP, z1]], [0, 1, 0], c, {});
    }
  }

  // 舰岛（右舷）：下层舰桥、上层驾驶室、烟囱、雷达桅杆
  addBox(faces, 9.5, 12.2, -7.5, 5.8, 6.0, 17.5, '#778493', { colors: { top: '#8d99a7', left: '#8793a1', right: '#65717f', front: '#7d8997', back: '#65717f' } });
  addBox(faces, 9.2, 17.1, -4.6, 4.5, 3.8, 8.2, '#8d99a6', { colors: { top: '#a0acb9', left: '#97a3b1', right: '#717d8c', front: '#8e9aa8', back: '#717d8c' } });
  // 驾驶室窗带
  addBox(faces, 9.2, 17.75, -0.42, 4.25, 0.72, 0.16, '#ffd58a', { e: true });
  addBox(faces, 6.86, 17.75, -4.6, 0.16, 0.72, 7.4, '#ffd58a', { e: true });
  // 窗檐
  addBox(faces, 9.2, 18.32, -4.5, 4.9, 0.22, 8.8, '#5a6674', {});
  // 烟囱
  addBox(faces, 10.7, 20.5, -8.4, 2.1, 2.8, 4.2, '#4f5b69', { colors: { top: '#1c232c', left: '#5b6775', right: '#3f4a57', front: '#4a5562', back: '#3f4a57' } });
  addBox(faces, 10.7, 22.05, -8.4, 2.4, 0.35, 4.5, '#2e3742', {});
  // 桅杆与横桁
  addBox(faces, 9.2, 22.8, -3.2, 0.32, 7.0, 0.32, '#aab4c0', {});
  addBox(faces, 9.2, 24.5, -3.2, 3.6, 0.18, 0.18, '#aab4c0', {});
  addBox(faces, 9.2, 23.6, -3.3, 2.6, 0.14, 0.5, '#cdd6df', {});
  addBox(faces, 9.2, 26.25, -3.2, 0.2, 0.28, 0.2, '#ff4b3a', { e: true });
  addBox(faces, 7.2, 26.0, -3.2, 0.1, 2.4, 0.1, '#aab4c0', {});
  // 后桅
  addBox(faces, 10.6, 21.5, -11.5, 0.26, 5.2, 0.26, '#aab4c0', {});
  addBox(faces, 10.6, 23.6, -11.5, 2.2, 0.15, 0.15, '#aab4c0', {});
  // 近防炮与甲板设备
  addBox(faces, -11.0, 9.75, -22, 1.2, 0.9, 1.6, '#7d8997', {});
  addBox(faces, -11.0, 10.45, -21.2, 0.18, 0.18, 1.6, '#aab4c0', {});
  addBox(faces, 4.6, 9.7, 28.5, 1.1, 0.8, 1.4, '#7d8997', {});
  addBox(faces, 4.6, 10.35, 29.2, 0.16, 0.16, 1.4, '#aab4c0', {});

  // 甲板标线（通过 World 以贴花方式提交，单独保存以便添加深度偏移）
  const decals = [];
  const pushLine = (x1, z1, x2, z2, width, color) => {
    const segs = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.15));
    for (let i = 0; i < segs; i++) {
      const a = i / segs, b = (i + 1) / segs;
      const ax = x1 + (x2 - x1) * a, az = z1 + (z2 - z1) * a;
      const bx = x1 + (x2 - x1) * b, bz = z1 + (z2 - z1) * b;
      const dx = bx - ax, dz = bz - az;
      const l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l * width * 0.5, nz = dx / l * width * 0.5;
      decals.push({
        pts: [[ax + nx, DECK_TOP + 0.02, az + nz], [bx + nx, DECK_TOP + 0.02, bz + nz], [bx - nx, DECK_TOP + 0.02, bz - nz], [ax - nx, DECK_TOP + 0.02, az - nz]],
        color,
      });
    }
  };
  const inIsland = (x, z) => x > 6.2 && z > -17 && z < 2.5;
  // 中线虚线跑道
  for (let z = -43; z < 36; z += 5.2) {
    pushLine(0, z, 0, z + 2.7, 0.5, paint);
  }
  // 两侧实线
  pushLine(-11.4, -44, -11.4, 39, 0.34, paintDim);
  pushLine(11.4, 3.5, 11.4, 39, 0.34, paintDim);
  pushLine(11.4, -44, 11.4, -17.5, 0.34, paintDim);
  // 起飞滑跑导引线
  pushLine(-4.8, -44, -4.8, 37, 0.16, paintDim);
  pushLine(4.8, -44, 4.8, 37, 0.16, paintDim);
  // 斜角着舰区边线
  pushLine(-9.4, 34, 2.6, -27, 0.3, paint);
  pushLine(-6.6, 35.2, 5.0, -27.5, 0.3, paint);
  for (let i = 0; i < 11; i++) {
    const t = 0.08 + i * 0.085;
    const x = -8.0 + 7.7 * t, z = 34.6 - 61.5 * t;
    pushLine(x - 0.9, z + 0.25, x + 0.9, z - 0.25, 0.28, paintDim);
  }
  // 弹射器轨道
  pushLine(-3.2, -41, -3.2, 26, 0.2, '#9aa7b5');
  pushLine(2.2, -41, 2.2, 26, 0.2, '#9aa7b5');
  // 舰岛边缘警示黄线
  pushLine(6.3, -16.2, 6.3, 1.6, 0.42, warn);
  pushLine(6.3, -16.2, 12.2, -16.2, 0.42, warn);
  pushLine(6.3, 1.6, 12.2, 1.6, 0.42, warn);
  // 升降机边框
  const lift = (x1, z1, x2, z2) => {
    const xa = Math.min(x1, x2), xb = Math.max(x1, x2), za = Math.min(z1, z2), zb = Math.max(z1, z2);
    const c = '#c9a43e';
    pushLine(xa, za, xb, za, 0.26, c); pushLine(xa, zb, xb, zb, 0.26, c);
    pushLine(xa, za, xa, zb, 0.26, c); pushLine(xb, za, xb, zb, 0.26, c);
  };
  lift(-10.6, 14, -5.4, 25.5);
  lift(5.4, -38, 10.8, -27);
  // 禁区斜纹（舰岛前方）
  for (let i = 0; i < 9; i++) {
    pushLine(7.0, -15.4 + i * 1.8, 11.8, -14.2 + i * 1.8, 0.24, i % 2 ? paintDim : warn);
  }
  // 保留 inIsland 逻辑：剔除舰岛覆盖区域内的标线（保持 API 清晰）
  const filteredDecals = decals.filter((d) => {
    const c = d.pts[0];
    return !inIsland(c[0], c[2]);
  });

  // 甲板边灯（自发光小块，位置同时登记供夜间光晕使用）
  const lights = [];
  for (let z = -44; z <= 42; z += 6.2) {
    for (const x of [-12.2, 12.2]) {
      const skip = x > 0 && z > -17 && z < 2.5;
      if (skip) continue;
      addBox(faces, x, DECK_TOP + 0.08, z, 0.34, 0.16, 0.44, '#ffd48a', { e: true });
      lights.push({ x, y: DECK_TOP + 0.18, z, color: [255, 208, 128] });
    }
  }
  // 中线跑道灯（偏暖白）
  for (let z = -41; z <= 36; z += 11) {
    addBox(faces, 0, DECK_TOP + 0.06, z, 0.22, 0.14, 0.34, '#fff2c8', { e: true });
    lights.push({ x: 0, y: DECK_TOP + 0.15, z, color: [255, 242, 200] });
  }
  // 舰岛航行灯
  lights.push({ x: 9.2, y: 26.4, z: -3.2, color: [255, 86, 64] });
  lights.push({ x: 10.6, y: 24.1, z: -11.5, color: [255, 86, 64] });
  lights.push({ x: 7.2, y: 27.3, z: -3.2, color: [140, 230, 255] });
  lights.push({ x: 6.95, y: 17.75, z: -0.3, color: [255, 208, 130] });
  lights.push({ x: 8.0, y: 17.75, z: -0.3, color: [255, 208, 130] });

  DECK_LIGHTS.length = 0;
  for (const l of lights) DECK_LIGHTS.push(l);

  return {
    faces, decals: filteredDecals, lights,
    bounds: { z0: -48, z1: 54, halfX: 12.5, topY: 27.5 },
  };
}

/* ── 模型缓存与导出 ─────────────────────────────────────────────────────── */
const __modelCache = {
  player: Object.create(null),
  enemy: Object.create(null),
  carrier: null,
  gear: null,
  parked: Object.create(null),
};

function getPlayerMesh(airframeId, liveryId) {
  const a = AIRFRAMES[airframeId] ? airframeId : 'falcon';
  const l = LIVERIES[liveryId] ? liveryId : 'azure';
  const key = a + ':' + l;
  if (!__modelCache.player[key]) {
    const pal = liveryPalette(l);
    let mesh;
    if (a === 'arrow') mesh = buildArrow(pal);
    else if (a === 'titan') mesh = buildTitan(pal);
    else mesh = buildFalcon(pal);
    mesh.airframe = a;
    mesh.livery = l;
    __modelCache.player[key] = mesh;
  }
  return __modelCache.player[key];
}
function getEnemyMesh(variant) {
  const v = (variant | 0) % 2;
  if (!__modelCache.enemy[v]) {
    const pal = enemyPalette(v);
    const mesh = v === 0 ? buildEnemyVulture(pal) : buildEnemyShrike(pal);
    mesh.variant = v;
    __modelCache.enemy[v] = mesh;
  }
  return __modelCache.enemy[v];
}
function getCarrierMesh() {
  if (!__modelCache.carrier) __modelCache.carrier = buildCarrierMesh();
  return __modelCache.carrier;
}
function getGearMesh() {
  if (!__modelCache.gear) __modelCache.gear = buildGearMesh();
  return __modelCache.gear;
}
function getModels() {
  const player = {};
  for (const a of AIRFRAME_ORDER) {
    for (const l of LIVERY_ORDER) player[a + ':' + l] = getPlayerMesh(a, l);
  }
  return {
    player,
    enemies: { vulture: getEnemyMesh(0), shrike: getEnemyMesh(1) },
    carrier: getCarrierMesh(),
    gear: getGearMesh(),
  };
}

  /* ───────────── 40-world.js ───────────── */
/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 世界与环境
   程序化天空（渐变 / 星空 / 太阳 / 月亮）、动态海面与波光、体积云团、
   航母与舰载机、尾流泡沫、甲板灯光；负责昼夜主题平滑过渡。
   ========================================================================== */

class World {
  constructor(renderer) {
    this.renderer = renderer;
    this.themeMix = 0;
    this.targetMix = 0;
    this.palette = buildPalette(0);
    this.time = 0;
    this.stars = this._buildStars();
    this.clusters = this._buildClouds();
    this.wake = this._buildWake();
    this.parked = this._buildParked();
    this.carrierMesh = getCarrierMesh();
    this.gearMesh = getGearMesh();
    this.sunReflection = [];
  }

  setTheme(theme, immediate) {
    this.targetMix = theme === 'night' ? 1 : 0;
    if (immediate) {
      this.themeMix = this.targetMix;
      this.palette = buildPalette(this.themeMix);
    }
  }

  update(dt) {
    this.time += dt;
    const speed = 1 / 0.85;
    if (this.themeMix !== this.targetMix) {
      const diff = this.targetMix - this.themeMix;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), dt * speed);
      this.themeMix = clamp01(this.themeMix + step);
      this.palette = buildPalette(this.themeMix);
    }
  }

  cloudDensityAt(pos) {
    return cloudDensityAtAltitude(pos.y);
  }

  /* ── 星空（球面方向，随镜头转动） ─────────────────────────────────────── */
  _buildStars() {
    const rng = mulberry32(104729);
    const stars = [];
    for (let i = 0; i < 190; i++) {
      const az = rng() * TAU;
      const el = 0.035 + Math.pow(rng(), 0.85) * 1.42;
      const ce = Math.cos(el);
      stars.push({
        dir: v3(Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce),
        size: 0.8 + rng() * rng() * 2.4,
        bright: 0.45 + rng() * 0.55,
        phase: rng() * TAU,
        twinkle: 0.8 + rng() * 2.2,
      });
    }
    return stars;
  }

  /* ── 云团：云层走廊（起飞穿越）、战区云海、积云塔与远景云墙 ─────────────── */
  _addCluster(list, rng, x, y, z, r, count, flat, seedVariant) {
    const puffs = [];
    puffs.push({ x, y: y + r * 0.05, z, size: r * 1.28, variant: (seedVariant || 0) % 3, alpha: 0.95 });
    for (let i = 1; i < count; i++) {
      const ang = rng() * TAU;
      const rad = Math.sqrt(rng()) * r * 0.66;
      const px = x + Math.cos(ang) * rad;
      const pz = z + Math.sin(ang) * rad * 0.72;
      const py = y + (rng() * 2 - 1) * r * flat;
      puffs.push({
        x: px, y: py, z: pz,
        size: r * (0.72 + rng() * 0.62),
        variant: (i + (seedVariant || 0)) % 3,
        alpha: 0.72 + rng() * 0.24,
      });
    }
    list.push({ x, y, z, r, puffs });
  }

  _buildClouds() {
    const rng = mulberry32(20261227);
    const list = [];
    // 起飞爬升走廊两侧与正前方的云墙
    const intro = [
      [0, 94, 92, 44, 9], [-30, 112, 126, 42, 8], [28, 122, 150, 46, 9],
      [-6, 132, 184, 38, 8], [20, 96, 56, 30, 7], [-52, 122, 174, 36, 7],
      [46, 106, 106, 34, 7], [4, 148, 152, 34, 7],
    ];
    intro.forEach((c, i) => this._addCluster(list, rng, c[0], c[1], c[2], c[3], c[4], 0.24, i));

    // 战区下方云海（两层网格 + 抖动）
    for (let gx = -2; gx <= 2; gx++) {
      for (let gz = 0; gz < 4; gz++) {
        if (gx === 0 && gz === 0) continue;
        const x = gx * 175 + (rng() - 0.5) * 120;
        const z = 280 + gz * 170 + (rng() - 0.5) * 90;
        const r = 32 + rng() * 20;
        this._addCluster(list, rng, x, 108 + rng() * 26, z, r, 6, 0.2, Math.floor(rng() * 3));
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = (rng() * 2 - 1) * 500;
      const z = 240 + rng() * 680;
      this._addCluster(list, rng, x, 118 + rng() * 20, z, 36 + rng() * 18, 6, 0.18, i);
    }
    // 战区周边的积云塔（云顶接近格斗高度，营造穿梭云间的立体感）
    const towers = [
      [-196, 154, 522, 35], [212, 150, 566, 37], [-162, 158, 694, 39], [246, 150, 438, 32],
      [-284, 150, 392, 34], [84, 160, 806, 42], [-64, 146, 286, 30], [326, 148, 694, 40],
      [150, 158, 330, 30],
    ];
    towers.forEach((c, i) => this._addCluster(list, rng, c[0], c[1], c[2], c[3], 7, 0.46, i + 1));
    // 远景云墙
    for (let i = 0; i < 9; i++) {
      const x = -680 + i * 170 + (rng() - 0.5) * 90;
      this._addCluster(list, rng, x, 142 + rng() * 26, 990 + rng() * 120, 56 + rng() * 22, 6, 0.24, i);
    }
    return list;
  }

  /* ── 航母尾流与舰艏浪花 ───────────────────────────────────────────────── */
  _buildWake() {
    const rng = mulberry32(77123);
    const foam = [];
    for (let i = 0; i < 30; i++) {
      const t = i / 29;
      const z = -49 - i * 6.6;
      const spread = 2.2 + i * 0.78;
      foam.push({ x: (rng() - 0.5) * spread * 0.9, y: 0.35, z, size: 10 + i * 0.75 + rng() * 3, alpha: 0.42 * Math.pow(1 - t, 1.25) + 0.05 });
      foam.push({ x: -(spread + rng() * 1.6), y: 0.32, z: z - rng() * 2, size: 6.5 + i * 0.42, alpha: 0.3 * Math.pow(1 - t, 1.3) + 0.03 });
      foam.push({ x: (spread + rng() * 1.6), y: 0.32, z: z - rng() * 2, size: 6.5 + i * 0.42, alpha: 0.3 * Math.pow(1 - t, 1.3) + 0.03 });
    }
    // 舰艏两侧破浪
    for (let i = 0; i < 8; i++) {
      const z = 39 + i * 1.8;
      const w = 8.5 - i * 0.9;
      foam.push({ x: -w, y: 0.4, z: z + 0.5, size: 5 + i * 0.55, alpha: 0.42 - i * 0.035 });
      foam.push({ x: w, y: 0.4, z: z + 0.5, size: 5 + i * 0.55, alpha: 0.42 - i * 0.035 });
    }
    return foam;
  }

  _buildParked() {
    const spots = [
      { x: -8.7, z: -29, yaw: 0.12, livery: 'azure', airframe: 'falcon' },
      { x: -8.5, z: -20.5, yaw: -0.06, livery: 'crimson', airframe: 'falcon' },
      { x: 8.5, z: -36.5, yaw: 0.04, livery: 'aurora', airframe: 'arrow' },
      { x: -8.6, z: 8.5, yaw: 0.1, livery: 'obsidian', airframe: 'falcon' },
    ];
    const scale = 0.52;
    return spots.map((s) => ({
      ...s,
      scale,
      mesh: getPlayerMesh(s.airframe, s.livery),
      basis: makeBasis(v3(s.x, INTRO.deckY + 1.58 * scale, s.z), s.yaw, 0, 0),
    }));
  }

  /* ── 天空与海面直接绘制层 ─────────────────────────────────────────────── */
  horizonInfo(renderer) {
    const cam = renderer.cam;
    const f = cam.forward;
    let hx = f.x, hz = f.z;
    let hl = Math.sqrt(hx * hx + hz * hz);
    if (hl < 0.08) { hx = Math.sin(cam.yaw || 0); hz = Math.cos(cam.yaw || 0); hl = 1; }
    hx /= hl; hz /= hl;
    const h = { x: hx, y: 0, z: hz };
    const hr = { x: hz, y: 0, z: -hx }; // cross(up, h)
    const pL = renderer.projectDir({ x: h.x - hr.x * 1.4, y: 0, z: h.z - hr.z * 1.4 });
    const pR = renderer.projectDir({ x: h.x + hr.x * 1.4, y: 0, z: h.z + hr.z * 1.4 });
    const hy = pL && pR ? (pL.y + pR.y) * 0.5 : cam.cy - 40;
    return { h, hr, pL, pR, hy };
  }

  renderBackdrop(renderer) {
    const ctx = renderer.ctx;
    const W = renderer.width, H = renderer.height;
    const cam = renderer.cam;
    const pal = this.palette;
    const time = this.time;
    const info = this.horizonInfo(renderer);
    const hy = info.hy;

    // 1) 天空渐变
    const skyGrad = ctx.createLinearGradient(0, hy - H * 0.9, 0, hy + 10);
    skyGrad.addColorStop(0, rgbCss(pal.skyTop));
    skyGrad.addColorStop(0.56, rgbCss(pal.skyMid));
    skyGrad.addColorStop(1, rgbCss(pal.skyHorizon));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // 2) 星空
    if (pal.starAlpha > 0.015) {
      ctx.save();
      for (const st of this.stars) {
        if (st.dir.y < 0.015) continue;
        const p = renderer.projectDir(st.dir);
        if (!p || p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) continue;
        if (p.y > hy - 4) continue; // 地平线以下不画星
        const tw = 0.68 + 0.32 * Math.sin(time * st.twinkle + st.phase);
        const a = clamp01(pal.starAlpha * st.bright * tw);
        ctx.fillStyle = `rgba(222,236,255,${a.toFixed(3)})`;
        const s = st.size;
        ctx.fillRect(p.x - s * 0.5, p.y - s * 0.5, s, s);
        if (s > 2.3) {
          ctx.fillStyle = `rgba(200,226,255,${(a * 0.32).toFixed(3)})`;
          ctx.fillRect(p.x - s * 2.1, p.y - 0.5, s * 4.2, 1);
          ctx.fillRect(p.x - 0.5, p.y - s * 2.1, 1, s * 4.2);
        }
      }
      ctx.restore();
    }

    // 3) 太阳与月亮
    const drawCelestial = (dirV, alpha, isMoon) => {
      if (alpha <= 0.015) return;
      const p = renderer.projectDir(dirV);
      if (!p) return;
      const R = Math.min(W, H);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const haloR = R * (isMoon ? 0.34 : 0.56);
      const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR);
      const glow = pal.sunGlow;
      halo.addColorStop(0, rgbaCss(glow, (isMoon ? 0.42 : 0.62) * alpha));
      halo.addColorStop(0.32, rgbaCss(glow, (isMoon ? 0.16 : 0.24) * alpha));
      halo.addColorStop(1, rgbaCss(glow, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(p.x - haloR, p.y - haloR, haloR * 2, haloR * 2);
      ctx.globalCompositeOperation = 'source-over';
      const discR = R * (isMoon ? 0.036 : 0.042);
      const disc = ctx.createRadialGradient(p.x - discR * 0.28, p.y - discR * 0.3, discR * 0.1, p.x, p.y, discR);
      disc.addColorStop(0, rgbaCss([255, 255, 255], alpha));
      disc.addColorStop(0.55, rgbaCss(pal.sunCore, alpha));
      disc.addColorStop(1, rgbaCss(isMoon ? mixRgb(pal.sunCore, pal.sunGlow, 0.48) : [255, 200, 118], alpha));
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(p.x, p.y, discR, 0, TAU);
      ctx.fill();
      if (isMoon) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = rgbaCss(mixRgb(pal.sunGlow, [60, 80, 120], 0.35), 0.34 * alpha);
        const craters = [[-0.3, -0.14, 0.2], [0.22, 0.12, 0.15], [0.08, -0.34, 0.1], [-0.12, 0.36, 0.12], [0.36, -0.22, 0.08]];
        for (const c of craters) {
          ctx.beginPath();
          ctx.arc(p.x + c[0] * discR, p.y + c[1] * discR, c[2] * discR, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    };
    drawCelestial(pal.sunDirV, pal.sunAlpha, false);
    drawCelestial(pal.moonDirV, pal.moonAlpha, true);

    // 4) 海面
    if (info.pL && info.pR) {
      // 沿海平面法线向下延伸，保证镜头滚转、海平线倾斜时海面仍完整覆盖下方
      let hdx = info.pR.x - info.pL.x, hdy = info.pR.y - info.pL.y;
      const hl2 = Math.hypot(hdx, hdy) || 1;
      hdx /= hl2; hdy /= hl2;
      let nx = -hdy, ny = hdx;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const ext = (W + H) * 3.2;
      const seaPath = new Path2D();
      seaPath.moveTo(info.pL.x, info.pL.y);
      seaPath.lineTo(info.pR.x, info.pR.y);
      seaPath.lineTo(info.pR.x + nx * ext, info.pR.y + ny * ext);
      seaPath.lineTo(info.pL.x + nx * ext, info.pL.y + ny * ext);
      seaPath.closePath();
      const seaGrad = ctx.createLinearGradient(0, hy, 0, hy + H * 1.05);
      seaGrad.addColorStop(0, rgbCss(pal.seaFar));
      seaGrad.addColorStop(0.32, rgbCss(pal.seaMid));
      seaGrad.addColorStop(1, rgbCss(pal.seaNear));
      ctx.fillStyle = seaGrad;
      ctx.fill(seaPath);

      // 海面细节裁切在海面内
      ctx.save();
      ctx.clip(seaPath);
      // 紧贴海平线的柔和雾霭（沿倾斜的海平线绘制，不破坏滚转画面）
      ctx.lineCap = 'butt';
      ctx.strokeStyle = rgbaCss(pal.haze, 0.1 + 0.05 * pal.moonAlpha);
      ctx.lineWidth = 56;
      ctx.beginPath();
      ctx.moveTo(info.pL.x - hdx * W, info.pL.y - hdy * W);
      ctx.lineTo(info.pR.x + hdx * W, info.pR.y + hdy * W);
      ctx.stroke();
      ctx.strokeStyle = rgbaCss(pal.haze, 0.2 + 0.08 * pal.moonAlpha);
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(info.pL.x - hdx * W, info.pL.y - hdy * W);
      ctx.lineTo(info.pR.x + hdx * W, info.pR.y + hdy * W);
      ctx.stroke();

      // 日 / 月倒影光柱
      const lightDir = pal.sunAlpha > pal.moonAlpha ? pal.sunDirV : pal.moonDirV;
      const cLight = pal.sunAlpha > pal.moonAlpha ? pal.sunAlpha : pal.moonAlpha;
      const lp = renderer.projectDir(lightDir);
      if (lp && cLight > 0.1) {
        const strength = (0.38 + 0.42 * pal.moonAlpha + 0.12 * pal.sunAlpha) * cLight;
        for (let i = 0; i < 17; i++) {
          const t = i / 16;
          const y = hy + 4 + t * (H * 0.52) + Math.sin(time * 1.1 + i * 1.7) * 1.3;
          const spread = 14 + t * Math.min(W * 0.16, 190);
          const cx = lp.x + (lp.x - W * 0.5) * 0.16 * t + Math.sin(time * 0.7 + i * 2.1) * spread * 0.22;
          const halfW = spread * (0.45 + 0.55 * Math.sin((i * 0.61 + time * 0.25) % 1 * Math.PI));
          ctx.strokeStyle = rgbaCss(pal.seaGlint, clamp01(strength * (1 - t) * 0.82));
          ctx.lineWidth = 1.6 + t * 2.4;
          ctx.beginPath();
          ctx.moveTo(cx - halfW, y);
          ctx.lineTo(cx + halfW, y);
          ctx.stroke();
        }
      }

      // 世界坐标系波浪横线（随镜头移动产生速度感）
      const camPos = cam.pos;
      const cell = 26;
      const startZ = Math.floor((camPos.z + 14) / cell) * cell;
      ctx.lineWidth = 1;
      for (let k = -2; k < 17; k++) {
        const z = startZ + k * cell;
        const dz = z - camPos.z;
        if (dz < 18) continue;
        const fade = clamp01(1 - dz / 440);
        if (fade <= 0.02) continue;
        const xw = Math.min(340, 48 + dz * 0.9);
        const a = renderer.projectPoint({ x: camPos.x - xw, y: 0.05, z: z + Math.sin(time * 0.7 + k) * 1.6 });
        const b = renderer.projectPoint({ x: camPos.x + xw, y: 0.05, z: z + Math.cos(time * 0.5 + k * 1.3) * 1.6 });
        if (!a || !b) continue;
        ctx.strokeStyle = rgbaCss(mixRgb(pal.seaGlint, pal.seaFar, 0.45), 0.06 + 0.11 * fade);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // 近处碎浪短划
      for (let i = 0; i < 12; i++) {
        const dz = 34 + i * 24;
        const z = startZ + dz + Math.sin(time * 0.6 + i * 2.4) * 2.2;
        const side = ((Math.floor(time * 0.12 + i * 0.37) + i) % 2 === 0) ? -1 : 1;
        const x = camPos.x + side * (18 + (i % 5) * 24) + Math.sin(time * 0.4 + i) * 5;
        const a = renderer.projectPoint({ x: x - 4.5, y: 0.08, z });
        const b = renderer.projectPoint({ x: x + 4.5, y: 0.08, z });
        if (!a || !b) continue;
        ctx.strokeStyle = rgbaCss(pal.seaGlint, 0.16);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ── 收集世界中的 3D 实体（云、航母、停放舰载机、灯光、尾流） ───────────── */
  collect(renderer, game) {
    const cam = renderer.cam;
    const camPos = cam.pos;
    const pal = this.palette;
    const mix = this.themeMix;
    const W = renderer.width, H = renderer.height;
    const maxDim = Math.max(W, H);

    // 云团（广告牌精灵，与多边形统一按深度排序）
    const cloudOpacity = pal.cloudOpacity;
    for (let ci = 0; ci < this.clusters.length; ci++) {
      const cl = this.clusters[ci];
      const dx = cl.x - camPos.x, dy = cl.y - camPos.y, dz = cl.z - camPos.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const cull = 820 + cl.r;
      if (dist > cull) continue;
      const forwardDot = dx * cam.forward.x + dy * cam.forward.y + dz * cam.forward.z;
      if (forwardDot < -cl.r - 30) continue;
      const tex = [renderer.getCloudTexture(mix, 0), renderer.getCloudTexture(mix, 1), renderer.getCloudTexture(mix, 2)];
      const fade = clamp01(1 - (dist - 620) / (cull - 620));
      for (let pi = 0; pi < cl.puffs.length; pi++) {
        const pf = cl.puffs[pi];
        renderer.addSprite({
          pos: pf, size: pf.size, texture: tex[pf.variant],
          alpha: cloudOpacity * pf.alpha * fade,
          additive: false,
          cullNear: pf.size * 0.46,
          maxPx: maxDim * 3.4,
        });
      }
    }

    // 航母与停放舰载机（仅当镜头接近时提交）
    const carrierDist = Math.sqrt(camPos.x * camPos.x + (camPos.y - 12) * (camPos.y - 12) + (camPos.z + 2) * (camPos.z + 2));
    if (carrierDist < 560) {
      renderer.submitMesh(this.carrierMesh, IDENTITY_BASIS, { fogScale: 0.8 });
      // 甲板标线贴花（略微深度偏置，保证压在甲板条块之上）
      for (const d of this.carrierMesh.decals) {
        const c = d.pts[0];
        const cdx = c[0] - camPos.x, cdy = c[1] - camPos.y, cdz = c[2] - camPos.z;
        if (cdx * cam.right.x + cdy * cam.right.y + cdz * cam.right.z < -36) continue;
        renderer.addFlatPoly(d.pts, rgbCss(hexToRgb(d.color), 0.92), { depthBias: 1.15 });
      }
      for (const pk of this.parked) {
        const pdx = pk.x - camPos.x, pdy = 11 - camPos.y, pdz = pk.z - camPos.z;
        if (pdx * cam.forward.x + pdy * cam.forward.y + pdz * cam.forward.z < -12) continue;
        if (pdx * pdx + pdy * pdy + pdz * pdz > 360 * 360) continue;
        renderer.submitMesh(pk.mesh, pk.basis, { scale: pk.scale });
        renderer.submitMesh(this.gearMesh, pk.basis, { scale: pk.scale });
      }
      // 甲板与舰岛灯光
      const baseLights = this.carrierMesh.lights;
      for (let i = 0; i < baseLights.length; i++) {
        const l = baseLights[i];
        const ld = Math.sqrt((l.x - camPos.x) ** 2 + (l.y - camPos.y) ** 2 + (l.z - camPos.z) ** 2);
        if (ld > 430) continue;
        const glow = renderer.getGlow(l.color, [255, 250, 235]);
        const fade = clamp01(1 - ld / 430);
        const alpha = (0.18 + 0.7 * mix) * (0.35 + 0.65 * fade);
        renderer.addSprite({ pos: l, size: 1.6 + 3.4 * mix + (l.color[0] > 200 && l.color[1] > 180 ? 0 : 1), texture: glow, alpha: clamp01(alpha), additive: true, cullNear: 0.2 });
      }
    }

    // 尾流泡沫
    if (carrierDist < 520) {
      const foamTex = renderer.getGlow([206, 228, 240], [250, 254, 255]);
      const foamAlpha = 0.55 + 0.15 * mix;
      for (let i = 0; i < this.wake.length; i++) {
        const w = this.wake[i];
        renderer.addSprite({
          pos: w, size: w.size, texture: foamTex,
          alpha: clamp01(w.alpha * foamAlpha), additive: false, cullNear: 0.8, maxPx: 2400,
        });
      }
    }
  }
}

  /* ───────────── 50-effects.js ───────────── */
/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 3D 粒子与爆炸特效
   机炮炮口焰、命中火花、受损黑烟、敌机击毁爆炸（火球 / 烟团 / 火花 / 冲击环）。
   所有粒子均在世界坐标系中按 3D 位置提交到同一深度排序通道。
   ========================================================================== */

class Effects {
  constructor(renderer) {
    this.renderer = renderer;
    this.sprites = [];
    this.sparks = [];
    this.rings = [];
    this.maxParticles = 520;
  }

  clear() {
    this.sprites.length = 0;
    this.sparks.length = 0;
    this.rings.length = 0;
  }

  _trim() {
    if (this.sprites.length > this.maxParticles) this.sprites.splice(0, this.sprites.length - this.maxParticles);
    if (this.sparks.length > 260) this.sparks.splice(0, this.sparks.length - 260);
  }

  muzzle(pos, themeMix) {
    const night = themeMix > 0.5;
    const rgb = night ? [255, 236, 190] : [255, 214, 128];
    this.sprites.push({
      kind: 'glow', pos: vClone(pos), vel: v3(0, 0, 0), drag: 0,
      life: 0.055, maxLife: 0.055, size0: 3.2, size1: 5.0,
      rgb, core: [255, 255, 255], alpha0: 0.95, additive: true, power: 1.4,
    });
    this._trim();
  }

  hitSpark(pos, critical) {
    const n = critical ? 12 : 8;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, e = Math.random() * Math.PI - Math.PI / 2;
      const sp = 22 + Math.random() * 46;
      const vel = v3(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 6, Math.sin(a) * Math.cos(e) * sp);
      this.sparks.push({
        pos: vClone(pos), prev: vClone(pos), vel, life: 0.22 + Math.random() * 0.3, maxLife: 0.52,
        gravity: 26, width: critical ? 2.2 : 1.6,
        color: critical ? '#fff0c2' : '#ffc86a',
      });
    }
    this.sprites.push({
      kind: 'glow', pos: vClone(pos), vel: v3(0, 0, 0), drag: 0,
      life: critical ? 0.16 : 0.11, maxLife: critical ? 0.16 : 0.11,
      size0: critical ? 8.5 : 5.5, size1: critical ? 13 : 8.5,
      rgb: critical ? [255, 232, 170] : [255, 200, 110], core: [255, 255, 255],
      alpha0: 0.95, additive: true, power: 1.5,
    });
    this._trim();
  }

  smokePuff(pos, opts) {
    const o = opts || {};
    const rgb = o.rgb || [70, 74, 84];
    const drift = o.vel || v3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3);
    this.sprites.push({
      kind: 'smoke', pos: vClone(pos), vel: drift, drag: 0.5,
      life: o.life || (0.9 + Math.random() * 0.9), maxLife: o.life || 1.7,
      size0: o.size0 || 2.4, size1: o.size1 || (8 + Math.random() * 6),
      rgb, alpha0: o.alpha || 0.55, additive: false, power: 1.1,
    });
    this._trim();
  }

  explosion(pos, scale, palette) {
    const s = scale || 1;
    const p = pos;
    // 中心闪光
    this.sprites.push({
      kind: 'glow', pos: vClone(p), vel: v3(0, 0, 0), drag: 0,
      life: 0.24, maxLife: 0.24, size0: 18 * s, size1: 35 * s,
      rgb: [255, 214, 140], core: [255, 255, 255], alpha0: 1, additive: true, power: 1.8,
    });
    // 火球
    const fires = [[255, 236, 170], [255, 176, 72], [255, 108, 42], [255, 86, 30]];
    for (let i = 0; i < 13; i++) {
      const dir = Math.random() * TAU, el = (Math.random() - 0.5) * Math.PI;
      const sp = (10 + Math.random() * 34) * s;
      const life = 0.34 + Math.random() * 0.42;
      this.sprites.push({
        kind: 'glow', pos: vClone(p), vel: v3(Math.cos(dir) * Math.cos(el) * sp, Math.sin(el) * sp + 4, Math.sin(dir) * Math.cos(el) * sp),
        drag: 2.6, life, maxLife: life, size0: (5 + Math.random() * 5) * s, size1: (11 + Math.random() * 8) * s,
        rgb: fires[i % fires.length], core: [255, 244, 210], alpha0: 0.92, additive: true, power: 1.25,
      });
    }
    // 烟团
    for (let i = 0; i < 10; i++) {
      const dir = Math.random() * TAU, sp = (3 + Math.random() * 9) * s;
      const life = 1.05 + Math.random() * 0.8;
      const shade = 58 + Math.floor(Math.random() * 34);
      this.sprites.push({
        kind: 'smoke', pos: vAddScaled(vClone(p), v3(Math.cos(dir), Math.random() * 0.5, Math.sin(dir)), Math.random() * 2),
        vel: v3(Math.cos(dir) * sp, 2.4 + Math.random() * 3.4, Math.sin(dir) * sp), drag: 0.9,
        life, maxLife: life, size0: (5 + Math.random() * 4) * s, size1: (17 + Math.random() * 13) * s,
        rgb: [shade, shade + 5, shade + 15], alpha0: 0.5, additive: false, power: 1.15,
      });
    }
    // 高速火花
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * TAU, e = Math.random() * Math.PI - Math.PI * 0.5;
      const sp = (34 + Math.random() * 62) * s;
      const life = 0.34 + Math.random() * 0.52;
      const vel = v3(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 10, Math.sin(a) * Math.cos(e) * sp);
      this.sparks.push({
        pos: vClone(p), prev: vClone(p), vel, life, maxLife: life, gravity: 34,
        width: 1.5 + Math.random() * 1.2, color: i % 3 === 0 ? '#fff2c4' : '#ffb248',
      });
    }
    // 冲击环
    this.rings.push({
      pos: vClone(p), life: 0.46, maxLife: 0.46, r0: 3 * s, r1: 27 * s,
      color: palette ? palette.plume : [255, 170, 90],
    });
    this._trim();
  }

  update(dt) {
    if (dt <= 0) return;
    const sprites = this.sprites;
    for (let i = sprites.length - 1; i >= 0; i--) {
      const s = sprites[i];
      s.life -= dt;
      if (s.life <= 0) { sprites.splice(i, 1); continue; }
      if (s.drag) { const k = Math.exp(-s.drag * dt); s.vel.x *= k; s.vel.y *= k; s.vel.z *= k; }
      s.pos.x += s.vel.x * dt; s.pos.y += s.vel.y * dt; s.pos.z += s.vel.z * dt;
    }
    const sparks = this.sparks;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.vel.y -= p.gravity * dt;
      const k = Math.exp(-1.2 * dt);
      p.vel.x *= k; p.vel.y *= k; p.vel.z *= k;
      p.prev.x = p.pos.x; p.prev.y = p.pos.y; p.prev.z = p.pos.z;
      p.pos.x += p.vel.x * dt; p.pos.y += p.vel.y * dt; p.pos.z += p.vel.z * dt;
    }
    const rings = this.rings;
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].life -= dt;
      if (rings[i].life <= 0) rings.splice(i, 1);
    }
  }

  render(renderer) {
    const sprites = this.sprites;
    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i];
      const age = 1 - clamp01(s.life / s.maxLife);
      const size = lerp(s.size0, s.size1, 1 - Math.pow(1 - age, 2));
      const alpha = clamp01(s.alpha0 * Math.pow(1 - age, s.power));
      const tex = s.kind === 'smoke' ? renderer.getSmokeTexture(s.rgb) : renderer.getGlow(s.rgb, s.core);
      renderer.addSprite({
        pos: s.pos, size, texture: tex, alpha, additive: s.additive,
        cullNear: s.kind === 'smoke' ? size * 0.08 : 0.25, depthBias: s.additive ? 0 : 0.6,
        maxPx: 2800,
      });
    }
    const sparks = this.sparks;
    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i];
      const k = clamp01(p.life / p.maxLife);
      renderer.addLine3D(p.prev, p.pos, p.color, p.width * (0.6 + 0.4 * k), { additive: true, alpha: 0.4 + 0.6 * k });
    }
    const rings = this.rings;
    const cam = renderer.cam;
    for (let i = 0; i < rings.length; i++) {
      const rg = rings[i];
      const k = 1 - clamp01(rg.life / rg.maxLife);
      const radius = lerp(rg.r0, rg.r1, 1 - Math.pow(1 - k, 2.4));
      const alpha = (1 - k) * 0.75;
      const segs = 18;
      let prev = null;
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * TAU;
        const c = Math.cos(ang) * radius, sn = Math.sin(ang) * radius;
        const pos = {
          x: rg.pos.x + cam.right.x * c + cam.up.x * sn,
          y: rg.pos.y + cam.right.y * c + cam.up.y * sn,
          z: rg.pos.z + cam.right.z * c + cam.up.z * sn,
        };
        if (prev) renderer.addLine3D(prev, pos, rgbCss(rg.color), 2.2, { additive: true, alpha });
        prev = pos;
      }
    }
  }
}

  /* ───────────── 60-game.js ───────────── */
/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 游戏核心
   状态机（menu / playing / paused / gameover）、航母起飞→入云→云上格斗流程、
   本机飞行与瞄准、机头机炮、敌机 AI 与编队生成、部位命中判定、
   分数（机体完整度）与独立命中 / 击落统计、战绩持久化。
   ========================================================================== */

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
function applyDeadzone(v, dz) {
  const av = Math.abs(v);
  if (av <= dz) return 0;
  return Math.sign(v) * ((av - dz) / (1 - dz));
}

class Game {
  constructor(renderer, world, effects, audio) {
    this.renderer = renderer;
    this.world = world;
    this.effects = effects;
    this.audio = audio;
    this.emit = null;

    this.prefs = this._loadPrefs();
    this.history = this._loadHistory();
    this.theme = this.prefs.theme;
    this.difficulty = this.prefs.difficulty;
    this.design = { airframe: this.prefs.airframe, livery: this.prefs.livery };

    this.state = 'menu';
    this.phase = 'menu';
    this.score = START_SCORE;
    this.hits = 0;
    this.kills = 0;
    this.shots = 0;
    this.elapsed = 0;
    this.introTime = 0;
    this.combatTime = 0;
    this.menuTime = 0;
    this.deathTime = 0;
    this.deathPos = v3(0, 200, 0);
    this.deathAngle = 2.1;

    this.enemiesTotal = DIFFICULTIES[this.difficulty].enemies;
    this.spawnedCount = 0;
    this.spawnTimer = 0;
    this.enemyBurstCooldown = 0;
    this.debugFreezeSpawns = false;
    this.debugNoEnemyFire = false;
    this.enemies = [];
    this.playerBullets = [];
    this.enemyBullets = [];
    this.enemySerial = 0;

    this.player = this._createPlayer();
    this.input = {
      nx: 0, ny: 0, mouseNx: 0, mouseNy: 0, usingKeys: false,
      keys: Object.create(null), mouseDown: false, keyFire: false, touchFire: false, debugFire: false,
    };
    this.rig = { dist: 16, height: 4.2, fov: 1.06, shake: 0, time: 0 };
    this.frameCam = null;
    this.menuPlayer = null;
    this.lockedEnemy = null;
    this.lockInfo = null;
    this.lastLockId = null;
    this.findAssist = { active: false, targetId: null, targetName: '', savedMouseNx: 0, savedMouseNy: 0 };
    this.cobra = {
      active: false, t: 0, duration: 1.45, cooldown: 0, cooldownMax: 5.0,
      startPitch: 0, startYaw: 0, startRoll: 0, baseSpeed: 0, dir: v3(0, 0, 1), vaporTimer: 0,
    };
    this.aimScreen = { x: 640, y: 360 };
    this.cloudDensity = 0;
    this.incomingFiring = false;
    this.warnBeepTimer = 0;
    this.hitFlash = 0;
    this.lastHitPart = null;
    this.result = null;
    this.lastRun = null;
    this.lastRank = 0;
    this.lastNewRecord = false;
    this.runRecord = null;
    this.lastRandom = null;
    this.rng = mulberry32(1);
    this.seed = 1;
    this.thrust = 0.8;
    this.wheelSpin = 0;
    this.pauseCount = 0;
  }

  /* ── 持久化：偏好与历史记录 ───────────────────────────────────────────── */
  _loadPrefs() {
    const def = { theme: 'day', difficulty: 'medium', airframe: 'falcon', livery: 'azure' };
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.prefs) || '{}');
      if (!raw || typeof raw !== 'object') return def;
      return {
        theme: raw.theme === 'night' ? 'night' : 'day',
        difficulty: DIFFICULTIES[raw.difficulty] ? raw.difficulty : 'medium',
        airframe: AIRFRAMES[raw.airframe] ? raw.airframe : 'falcon',
        livery: LIVERIES[raw.livery] ? raw.livery : 'azure',
      };
    } catch (e) { return def; }
  }
  savePrefs() {
    this.prefs = {
      theme: this.theme, difficulty: this.difficulty,
      airframe: this.design.airframe, livery: this.design.livery,
    };
    try { localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(this.prefs)); } catch (e) { /* 忽略 */ }
  }
  _sanitizeRecord(r) {
    if (!r || typeof r !== 'object') return null;
    const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const diffId = DIFFICULTIES[r.difficulty] ? r.difficulty : 'medium';
    const afId = AIRFRAMES[r.airframe] ? r.airframe : 'falcon';
    const lvId = LIVERIES[r.livery] ? r.livery : 'azure';
    const result = ['victory', 'critical', 'depleted'].includes(r.result) ? r.result : 'depleted';
    const hits = Math.max(0, Math.floor(num(r.hits, 0)));
    const shots = Math.max(0, Math.floor(num(r.shots, 0)));
    return {
      id: typeof r.id === 'string' && r.id ? r.id : 'r' + Math.floor(Math.random() * 1e9).toString(36),
      date: num(r.date, Date.now()),
      difficulty: diffId,
      airframe: afId,
      livery: lvId,
      theme: r.theme === 'night' ? 'night' : 'day',
      score: clamp(Math.round(num(r.score, 0)), 0, START_SCORE),
      hits,
      kills: Math.max(0, Math.floor(num(r.kills, 0))),
      shots,
      enemyTotal: Math.max(0, Math.floor(num(r.enemyTotal, DIFFICULTIES[diffId].enemies))),
      result,
      part: PARTS[r.part] ? r.part : null,
      duration: Math.max(0, Math.round(num(r.duration, 0) * 10) / 10),
      accuracy: shots > 0 ? Math.min(100, Math.max(0, Math.round(hits / shots * 100))) : 0,
    };
  }
  _loadHistory() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.slice(0, MAX_HISTORY).map((r) => this._sanitizeRecord(r)).filter(Boolean);
    } catch (e) { return []; }
  }
  _saveHistory() {
    try { localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(this.history)); } catch (e) { /* 忽略 */ }
  }
  clearHistory() {
    this.history = [];
    this._saveHistory();
  }
  getLeaderboard(limit) {
    const sorted = this.history.slice().sort(compareRecords);
    return (limit ? sorted.slice(0, limit) : sorted).map((r, i) => ({ ...r, rank: i + 1 }));
  }
  getBestByDifficulty() {
    const out = {};
    for (const id of DIFFICULTY_ORDER) {
      let best = null;
      for (const r of this.history) {
        if (r.difficulty !== id) continue;
        if (!best || compareRecords(r, best) < 0) best = r;
      }
      out[id] = best ? { kills: best.kills, hits: best.hits, score: best.score, result: best.result } : null;
    }
    return out;
  }
  getHistoryStats() {
    const h = this.history;
    const stats = {
      missions: h.length,
      totalKills: 0, totalHits: 0, totalShots: 0, victories: 0,
      hitRate: 0, winRate: 0, bestKills: 0, bestHits: 0, bestRecord: null,
      byDifficulty: {},
    };
    for (const id of DIFFICULTY_ORDER) stats.byDifficulty[id] = { runs: 0, kills: 0, bestKills: 0, victories: 0 };
    for (const r of h) {
      stats.totalKills += r.kills;
      stats.totalHits += r.hits;
      stats.totalShots += r.shots;
      if (r.result === 'victory') stats.victories++;
      if (r.kills > stats.bestKills) stats.bestKills = r.kills;
      if (r.hits > stats.bestHits) stats.bestHits = r.hits;
      const d = stats.byDifficulty[r.difficulty];
      if (d) { d.runs++; d.kills += r.kills; d.bestKills = Math.max(d.bestKills, r.kills); if (r.result === 'victory') d.victories++; }
      if (!stats.bestRecord || compareRecords(r, stats.bestRecord) < 0) stats.bestRecord = r;
    }
    stats.hitRate = stats.totalShots > 0 ? Math.min(100, Math.round(stats.totalHits / stats.totalShots * 100)) : 0;
    stats.winRate = stats.missions > 0 ? Math.round(stats.victories / stats.missions * 100) : 0;
    return stats;
  }

  /* ── 主题与设计选择 ───────────────────────────────────────────────────── */
  initTheme(theme) {
    this.theme = theme === 'night' ? 'night' : 'day';
    this.world.setTheme(this.theme, true);
    this.audio.setTheme(this.theme);
  }
  setTheme(theme) {
    const next = theme === 'night' ? 'night' : 'day';
    if (next === this.theme) return next;
    this.theme = next;
    this.world.setTheme(next, false);
    this.audio.setTheme(next);
    this.savePrefs();
    this._emit({ type: 'theme', theme: next });
    return next;
  }
  toggleTheme() { return this.setTheme(this.theme === 'day' ? 'night' : 'day'); }

  setDifficulty(id) {
    if (!DIFFICULTIES[id] || this.state === 'playing') return false;
    this.difficulty = id;
    this.enemiesTotal = DIFFICULTIES[id].enemies;
    this.savePrefs();
    this._emit({ type: 'prefs' });
    return true;
  }
  setAirframe(id) {
    if (!AIRFRAMES[id] || this.state === 'playing') return false;
    this.design.airframe = id;
    this.savePrefs();
    this._emit({ type: 'prefs' });
    return true;
  }
  setLivery(id) {
    if (!LIVERIES[id] || this.state === 'playing') return false;
    this.design.livery = id;
    this.savePrefs();
    this._emit({ type: 'prefs' });
    return true;
  }

  _emit(evt) {
    if (typeof this.emit === 'function') {
      try { this.emit(evt); } catch (e) { /* 界面层异常不影响仿真 */ }
    }
  }

  /* ── 玩家初始化与起飞流程 ─────────────────────────────────────────────── */
  _createPlayer() {
    const p = {
      pos: v3(INTRO.startX, INTRO.startY, INTRO.rollZ0),
      yaw: 0, pitch: 0, roll: 0, yawRate: 0, pitchRate: 0,
      speed: 0, vel: v3(0, 0, 0), basis: makeBasis(v3(INTRO.startX, INTRO.startY, INTRO.rollZ0), 0, 0, 0),
      alive: true, showGear: true, fireCooldown: 0, muzzleIndex: 0,
    };
    p.basis = makeBasis(p.pos, 0, 0, 0);
    return p;
  }

  _resetInput() {
    const inp = this.input;
    inp.keys = Object.create(null);
    inp.mouseNx = 0; inp.mouseNy = 0; inp.nx = 0; inp.ny = 0;
    inp.usingKeys = false; inp.mouseDown = false; inp.keyFire = false; inp.touchFire = false; inp.debugFire = false;
    inp.findActive = false;
  }

  startRun() {
    const diff = DIFFICULTIES[this.difficulty];
    this._resetInput();
    this.effects.clear();
    this.enemies = [];
    this.playerBullets = [];
    this.enemyBullets = [];
    this.score = START_SCORE;
    this.hits = 0;
    this.kills = 0;
    this.shots = 0;
    this.elapsed = 0;
    this.introTime = 0;
    this.combatTime = 0;
    this.deathTime = 0;
    this.enemiesTotal = diff.enemies;
    this.spawnedCount = 0;
    this.spawnTimer = 0;
    this.enemyBurstCooldown = 0;
    this.enemySerial = 0;
    this.result = null;
    this.runRecord = null;
    this.lastHitPart = null;
    this.incomingFiring = false;
    this.warnBeepTimer = 0;
    this.hitFlash = 0;
    this.cloudDensity = 0;
    this.lockedEnemy = null;
    this.lockInfo = null;
    this.lastLockId = null;
    this.findAssist.active = false;
    this.findAssist.targetId = null;
    this.findAssist.targetName = '';
    this.cobra.active = false; this.cobra.t = 0; this.cobra.cooldown = 0; this.cobra.vaporTimer = 0;
    this.debugFreezeSpawns = false;
    this.debugNoEnemyFire = false;
    this.seed = ((Date.now() ^ 0x51f15e3d) >>> 0) || 1;
    this.rng = mulberry32(this.seed);
    this.player = this._createPlayer();
    this.player.speed = 0;
    this.player.showGear = true;
    this.state = 'playing';
    this.phase = 'carrier';
    this.rig = { dist: 15.4, height: 4.05, fov: 1.04, shake: 0, time: 0 };
    this.thrust = 0.35;
    this.audio.setMode('intro');
    this.audio.sfx('start');
    this.audio.sfx('takeoff');
    this._emit({ type: 'runStart' });
    this._emit({ type: 'phase', phase: 'carrier', intro: true });
    this._emit({ type: 'alert', text: '航母弹射起飞 · 滑跑中', kind: 'info', duration: 2000 });
    this.updateCamera(0);
    return true;
  }

  pause() {
    if (this.state !== 'playing') return false;
    if (this.findAssist.active) this.setFindAssist(false);
    this.state = 'paused';
    this.pauseCount++;
    this.input.mouseDown = false; this.input.keyFire = false; this.input.touchFire = false; this.input.debugFire = false;
    this.input.keys = Object.create(null);
    this.audio.setMode('paused');
    this._emit({ type: 'paused' });
    return true;
  }
  resume() {
    if (this.state !== 'paused') return false;
    this.state = 'playing';
    this.audio.setMode(this.phase === 'combat' ? 'combat' : 'intro');
    this._emit({ type: 'resumed' });
    return true;
  }
  togglePause() { return this.state === 'playing' ? this.pause() : (this.state === 'paused' ? this.resume() : false); }

  toMenu() {
    this.state = 'menu';
    this.phase = 'menu';
    this._resetInput();
    this.enemies = [];
    this.playerBullets = [];
    this.enemyBullets = [];
    this.effects.clear();
    this.lockedEnemy = null;
    this.lockInfo = null;
    this.cloudDensity = 0;
    this.incomingFiring = false;
    this.findAssist.active = false;
    this.findAssist.targetId = null;
    this.findAssist.targetName = '';
    this.cobra.active = false;
    this.cobra.t = 0;
    this.cobra.cooldown = 0;
    this.audio.setMode('menu');
    this._emit({ type: 'menu' });
    return true;
  }

  restart() { return this.startRun(); }

  _setPhase(next, silent) {
    if (this.phase === next) return;
    this.phase = next;
    if (!silent) this._emit({ type: 'phase', phase: next, intro: next !== 'combat' });
  }

  _updateIntro(dt) {
    const p = this.player;
    const t = this.introTime;
    let x = 0, y = INTRO.combatAlt, z = 0, yaw = 0, pitch = 0, roll = 0, speed = INTRO.speed;
    let phase = 'carrier';
    if (t < INTRO.rollEnd) {
      phase = 'carrier';
      const u = clamp01(t / INTRO.rollEnd);
      z = INTRO.rollZ0 + (INTRO.rollZ1 - INTRO.rollZ0) * Math.pow(u, 1.7);
      x = INTRO.startX * (1 - smootherstep(u));
      const liftU = clamp01((t - (INTRO.rollEnd - 0.34)) / 0.34);
      pitch = liftU * liftU * 0.09;
      y = INTRO.startY + liftU * liftU * 0.32;
      roll = Math.sin(u * Math.PI * 2.6) * 0.014 * (1 - liftU);
      speed = 18 + 44 * u; // 仪表上的滑跑增速
      p.showGear = true;
      this.thrust = 0.4 + 0.65 * u;
      this.wheelSpin += dt * (6 + 30 * u);
    } else {
      const u = clamp01((t - INTRO.rollEnd) / (INTRO.climbEnd - INTRO.rollEnd));
      const s = smootherstep(u);
      x = 0;
      y = lerp(INTRO.startY + 0.32, INTRO.combatAlt, s);
      z = INTRO.rollZ1 + INTRO.speed * (t - INTRO.rollEnd);
      const ds = 30 * u * u * (u * (u - 2) + 1);
      const vy = (INTRO.combatAlt - (INTRO.startY + 0.32)) * ds / (INTRO.climbEnd - INTRO.rollEnd);
      pitch = Math.atan2(vy, INTRO.speed) * 0.82;
      pitch *= (1 - smoothstep(0.84, 1.0, u));
      roll = Math.sin(u * Math.PI * 1.6) * 0.05 * (1 - u * 0.55);
      speed = INTRO.speed;
      p.showGear = t < INTRO.rollEnd + 0.42;
      this.thrust = 1.0;
      phase = t < INTRO.cloudStart ? 'climb' : 'clouds';
    }
    const prevPhase = this.phase;
    p.pos.x = x; p.pos.y = y; p.pos.z = z;
    p.yaw = yaw; p.pitch = pitch; p.roll = roll;
    p.yawRate = 0; p.pitchRate = 0;
    p.speed = speed;
    p.basis = makeBasis(p.pos, yaw, pitch, roll);
    p.vel = v3(p.basis.forward.x * speed, p.basis.forward.y * speed, p.basis.forward.z * speed);
    p.alive = true;
    this.phase = phase;
    if (prevPhase !== phase) {
      if (phase === 'climb') {
        this._emit({ type: 'phase', phase, intro: true });
        this._emit({ type: 'alert', text: '离舰爬升 · 目标：云层', kind: 'info', duration: 2000 });
      } else if (phase === 'clouds') {
        this._emit({ type: 'phase', phase, intro: true });
        this._emit({ type: 'alert', text: '进入云层 · 保持航向', kind: 'warn', duration: 2000 });
        this.audio.sfx('cloud');
      }
    }
    this.cloudDensity = cloudDensityAtAltitude(y);
  }

  _enterCombat() {
    const p = this.player;
    p.pos.x = 0; p.pos.y = INTRO.combatAlt;
    p.pos.z = INTRO.rollZ1 + INTRO.speed * (INTRO.combatStart - INTRO.rollEnd);
    p.yaw = 0; p.pitch = 0; p.roll = 0; p.yawRate = 0; p.pitchRate = 0; p.speed = AIRFRAMES[this.design.airframe].speed;
    p.showGear = false; p.alive = true; p.fireCooldown = 0;
    p.basis = makeBasis(p.pos, 0, 0, 0);
    p.vel = v3(0, 0, p.speed);
    this.cloudDensity = 0;
    this.input.mouseNx = 0; this.input.mouseNy = 0; this.input.nx = 0; this.input.ny = 0;
    this.phase = 'combat';
    this.combatTime = 0;
    this.enemyBurstCooldown = 0.8;
    this.spawnTimer = DIFFICULTIES[this.difficulty].spawnDelay;
    if (!this.debugFreezeSpawns) this._fillInitialWave();
    this.audio.setMode('combat');
    this.audio.sfx('radio');
    this._emit({ type: 'phase', phase: 'combat', intro: false });
    this._emit({ type: 'alert', text: `穿出云层 · 探测到 ${this.enemiesTotal} 个敌机信号 · 跟随雷达引导接敌`, kind: 'danger', duration: 3000 });
  }

  /* ── 每帧更新入口 ─────────────────────────────────────────────────────── */
  frame(dt) {
    const step = clamp(Number(dt) || 0, 0, 0.075);
    this.rig.time += step;
    if (this.state === 'menu') {
      this.world.update(step);
      this.effects.update(step);
      this.updateCamera(step);
      this._updateAmbientAudio();
      return;
    }
    if (this.state === 'paused') {
      this.world.update(step);
      this.updateCamera(step);
      this._updateAmbientAudio();
      return;
    }
    if (this.state === 'gameover') {
      this.world.update(step);
      this.effects.update(step);
      this.updateGameOver(step);
      this._updateAmbientAudio();
      return;
    }
    if (this.state !== 'playing') return;

    this.elapsed += step;
    this.hitFlash = Math.max(0, this.hitFlash - step);
    if (this.phase !== 'combat') {
      this.introTime += step;
      this._updateIntro(step);
      if (this.introTime >= INTRO.combatStart) this._enterCombat();
    } else {
      this.combatTime += step;
      this._updatePlayerControl(step);
      this._updatePlayerBullets(step);
      if (this.state === 'playing') this._updateEnemies(step);
      if (this.state === 'playing') this._updateEnemyBullets(step);
      if (this.state === 'playing') this._updateSpawning(step);
      if (this.state === 'playing') this._checkVictory();
    }
    this.cloudDensity = this.phase === 'combat' ? 0 : cloudDensityAtAltitude(this.player.pos.y);
    this.world.update(step);
    this.effects.update(step);
    this.updateCamera(step);
    this._updateAmbientAudio();
  }

  /* ── 寻敌引导：自动锁定最近敌机并转向逼近，避免盲目乱飞 ─────────────────── */
  setFindAssist(on) {
    const can = this.state === 'playing' && this.phase === 'combat' && this.enemies.length > 0;
    const next = !!on && can;
    if (next === this.findAssist.active) return this.findAssist.active;
    if (next) {
      this.findAssist.savedMouseNx = this.input.mouseNx;
      this.findAssist.savedMouseNy = this.input.mouseNy;
      this.findAssist.active = true;
      // 若已手动锁定敌机则优先追踪它，否则从最近的敌机开始
      const lockedOk = this.lockedEnemy && this.lockedEnemy.alive && this.enemies.indexOf(this.lockedEnemy) >= 0;
      this.findAssist.targetId = lockedOk ? this.lockedEnemy.id : null;
      this.findAssist.targetName = lockedOk ? this.lockedEnemy.name : '';
      this.audio.sfx('lockOn');
      this._emit({ type: 'findAssist', active: true });
    } else {
      const was = this.findAssist.active;
      this.findAssist.active = false;
      this.findAssist.targetId = null;
      this.findAssist.targetName = '';
      this.input.findActive = false;
      if (was) {
        this.input.mouseNx = this.findAssist.savedMouseNx || 0;
        this.input.mouseNy = this.findAssist.savedMouseNy || 0;
        this._emit({ type: 'findAssist', active: false });
      }
    }
    return this.findAssist.active;
  }
  toggleFindAssist() {
    if (this.findAssist.active) return this.setFindAssist(false);
    const ok = this.setFindAssist(true);
    if (!ok && this.state === 'playing' && this.phase === 'combat') {
      this._emit({ type: 'alert', text: '空域暂无可用敌机信号', kind: 'info', duration: 1500 });
    }
    return ok;
  }

  /* ── 眼镜蛇机动：急剧拉起机头并减速，中断敌方炮火锁定以规避攻击 ─────────── */
  triggerCobra() {
    if (this.state !== 'playing' || this.phase !== 'combat') return false;
    const cb = this.cobra;
    if (cb.active || cb.cooldown > 0) return false;
    if (this.findAssist.active) this.setFindAssist(false);
    const p = this.player;
    cb.active = true;
    cb.t = 0;
    cb.startPitch = p.pitch;
    cb.startYaw = p.yaw;
    cb.startRoll = p.roll;
    cb.baseSpeed = p.speed || AIRFRAMES[this.design.airframe].speed;
    cb.dir = vNorm(v3(p.vel.x, p.vel.y, p.vel.z));
    cb.vaporTimer = 0;
    cb.cooldown = cb.cooldownMax;
    // 中断所有敌机的瞄准与在途炮弹
    let broken = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.dummy) continue;
      if (e.burstLeft > 0) broken++;
      e.burstLeft = 0;
      e.burstTimer = 0;
      e.fireTimer = Math.max(e.fireTimer, 1.75 + this.rng() * 0.75);
    }
    broken += this.enemyBullets.length;
    this.enemyBullets.length = 0;
    this.enemyBurstCooldown = Math.max(this.enemyBurstCooldown || 0, 1.65);
    this.incomingFiring = false;
    this.warnBeepTimer = 0.35;
    p.yawRate = 0; p.pitchRate = 0;
    p.fireCooldown = Math.max(p.fireCooldown, cb.duration * 0.9);
    this.audio.sfx('cobra', { broken });
    this._emit({ type: 'cobra', phase: 'start', broken, cooldown: cb.cooldownMax });
    return true;
  }

  _updateCobra(dt) {
    const cb = this.cobra;
    const p = this.player;
    cb.t += dt;
    const dur = cb.duration;
    const u = clamp01(cb.t / dur);
    // 俯仰曲线：快速拉起 → 机头高仰停顿 → 平滑改回原俯仰
    let k;
    if (u < 0.26) k = smootherstep(u / 0.26);
    else if (u < 0.62) k = 1;
    else k = 1 - smootherstep((u - 0.62) / 0.38);
    const peak = clamp(Math.max(0.98, cb.startPitch + 0.92), 0, 1.03);
    p.pitch = cb.startPitch + (peak - cb.startPitch) * k;
    p.yaw = cb.startYaw;
    p.roll = cb.startRoll * (1 - k) + Math.sin(u * Math.PI * 3) * 0.16 * k;
    // 速度曲线：急剧减速失速 → 短暂保持 → 改出后恢复巡航速度
    let sk;
    if (u < 0.42) sk = 1 - 0.68 * smootherstep(u / 0.42);
    else if (u < 0.72) sk = 0.32;
    else sk = 0.32 + 0.68 * smootherstep((u - 0.72) / 0.28);
    const spd = cb.baseSpeed * sk;
    p.speed = spd;
    // 机动期间沿原动量方向滑行，机头独立上仰
    p.pos.x += cb.dir.x * spd * dt;
    p.pos.y += cb.dir.y * spd * dt;
    p.pos.z += cb.dir.z * spd * dt;
    p.pos.y = clamp(p.pos.y, ARENA.minAlt - 2, ARENA.maxAlt + 4);
    p.yawRate = 0; p.pitchRate = 0;
    p.basis = makeBasis(p.pos, p.yaw, p.pitch, p.roll);
    p.vel = v3(cb.dir.x * spd, cb.dir.y * spd, cb.dir.z * spd);
    this.thrust = 0.48 + 0.26 * k;
    // 翼尖拉出的白色涡流
    cb.vaporTimer -= dt;
    if (cb.vaporTimer <= 0) {
      cb.vaporTimer = 0.05;
      const mesh = getPlayerMesh(this.design.airframe, this.design.livery);
      const lt = localToWorld(p.basis, mesh.tips.left[0], mesh.tips.left[1], mesh.tips.left[2]);
      const rt = localToWorld(p.basis, mesh.tips.right[0], mesh.tips.right[1], mesh.tips.right[2]);
      this.effects.smokePuff(lt, {
        size0: 0.9, size1: 3.8, life: 0.5, alpha: 0.32, rgb: [232, 242, 252],
        vel: v3((this.rng() - 0.5) * 1.5, 0.8, (this.rng() - 0.5) * 1.5),
      });
      this.effects.smokePuff(rt, {
        size0: 0.9, size1: 3.8, life: 0.5, alpha: 0.32, rgb: [232, 242, 252],
        vel: v3((this.rng() - 0.5) * 1.5, 0.8, (this.rng() - 0.5) * 1.5),
      });
    }
    if (cb.t >= dur) {
      cb.active = false;
      cb.t = 0;
      p.yaw = cb.startYaw;
      p.pitch = cb.startPitch;
      p.roll = cb.startRoll * 0.6;
      p.speed = cb.baseSpeed;
      p.basis = makeBasis(p.pos, p.yaw, p.pitch, p.roll);
      p.vel = v3(p.basis.forward.x * p.speed, p.basis.forward.y * p.speed, p.basis.forward.z * p.speed);
      this._emit({ type: 'cobra', phase: 'end' });
    }
  }

  /* ── 输入读取 ─────────────────────────────────────────────────────────── */
  _readSteer() {
    const inp = this.input;
    const inCombat = this.state === 'playing' && this.phase === 'combat';
    if (this.findAssist.active) {
      if (!inCombat || this.enemies.length === 0) {
        this.setFindAssist(false);
      } else {
        // 保持当前寻敌目标；目标被击落后自动切换到下一架最近的敌机
        let target = null;
        if (this.findAssist.targetId) {
          target = this.enemies.find((e) => e.id === this.findAssist.targetId && e.alive) || null;
        }
        if (!target) {
          let bestD2 = Infinity;
          for (const e of this.enemies) {
            if (!e.alive) continue;
            const ddx = e.pos.x - this.player.pos.x, ddy = e.pos.y - this.player.pos.y, ddz = e.pos.z - this.player.pos.z;
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d2 < bestD2) { bestD2 = d2; target = e; }
          }
        }
        if (!target) {
          this.setFindAssist(false);
        } else {
          if (this.findAssist.targetId !== target.id) {
            const first = !this.findAssist.targetId;
            this.findAssist.targetId = target.id;
            this.findAssist.targetName = target.name;
            this._emit({ type: 'findTarget', name: target.name, id: target.id, first });
            if (!first) this._emit({ type: 'alert', text: `寻敌引导 · 目标切换为 ${target.name}`, kind: 'warn', duration: 1800 });
          }
          const r = this.renderer;
          const W = r.width || 1280, H = r.height || 720;
          const sp = r.cam ? r.projectPoint(target.pos) : null;
          let nx, ny;
          if (sp && sp.x > -W * 0.6 && sp.x < W * 1.6 && sp.y > -H * 0.6 && sp.y < H * 1.6) {
            // 目标在视野前方：把准星平滑压到目标身上，机头随准星偏转逼近
            nx = clamp((sp.x - W / 2) / (W * 0.42), -1, 1);
            ny = clamp((sp.y - H / 2) / (H * 0.42), -1, 1);
            if (Math.abs(nx) < 0.035) nx = 0;
            if (Math.abs(ny) < 0.035) ny = 0;
          } else {
            // 目标在身后 / 视野外：按方位角误差满舵转向
            const p = this.player;
            const dx = target.pos.x - p.pos.x, dz = target.pos.z - p.pos.z, dy = target.pos.y - p.pos.y;
            const desiredYaw = Math.atan2(dx, dz);
            const desiredPitch = Math.atan2(dy, Math.max(1, Math.hypot(dx, dz)));
            const dYaw = angleDelta(p.yaw, desiredYaw);
            const dPitch = desiredPitch - p.pitch;
            nx = clamp(dYaw * 1.7, -1, 1);
            ny = clamp(-dPitch * 2.2, -1, 1);
          }
          inp.nx = nx; inp.ny = ny; inp.usingKeys = false; inp.findActive = true;
          return;
        }
      }
    }
    inp.findActive = false;
    const k = inp.keys;
    const kx = ((k.ArrowRight || k.KeyD) ? 1 : 0) - ((k.ArrowLeft || k.KeyA) ? 1 : 0);
    const ky = ((k.ArrowDown || k.KeyS) ? 1 : 0) - ((k.ArrowUp || k.KeyW) ? 1 : 0);
    if (kx !== 0 || ky !== 0) {
      const len = Math.max(1, Math.hypot(kx, ky));
      inp.nx = (kx / len) * 0.8;
      inp.ny = (ky / len) * 0.8;
      inp.usingKeys = true;
    } else {
      inp.nx = inp.mouseNx;
      inp.ny = inp.mouseNy;
      inp.usingKeys = false;
    }
  }

  _isFireHeld() {
    const inp = this.input;
    return !!(inp.mouseDown || inp.keyFire || inp.touchFire || inp.debugFire);
  }

  /* 界面层与调试接口使用的输入写入方法 */
  setAimNorm(nx, ny) {
    this.input.mouseNx = clamp(Number(nx) || 0, -1, 1);
    this.input.mouseNy = clamp(Number(ny) || 0, -1, 1);
  }
  setKey(code, down) {
    if (down) this.input.keys[code] = true;
    else delete this.input.keys[code];
  }
  setMouseFire(down) { this.input.mouseDown = !!down; }
  setTouchFire(down) { this.input.touchFire = !!down; }
  setKeyFire(down) { this.input.keyFire = !!down; }
  setDebugFire(down) { this.input.debugFire = !!down; }
  clearFire() { this.input.mouseDown = false; this.input.keyFire = false; this.input.touchFire = false; this.input.debugFire = false; }

  _updatePlayerControl(dt) {
    const p = this.player;
    const inp = this.input;
    const af = AIRFRAMES[this.design.airframe];
    if (this.cobra.cooldown > 0) this.cobra.cooldown = Math.max(0, this.cobra.cooldown - dt);
    if (this.cobra.active) { this._updateCobra(dt); return; }
    this._readSteer();
    const sx = applyDeadzone(inp.nx, 0.06);
    const sy = applyDeadzone(inp.ny, 0.06);
    const targetYawRate = sx * 1.12 * af.agility;
    const targetPitchRate = -sy * 0.94 * af.agility;
    const smooth = 1 - Math.exp(-9 * dt);
    p.yawRate += (targetYawRate - p.yawRate) * smooth;
    p.pitchRate += (targetPitchRate - p.pitchRate) * smooth;
    p.yaw = wrapAngle(p.yaw + p.yawRate * dt);
    p.pitch += p.pitchRate * dt;

    // 战区水平边界：柔和自动返航
    const dxc = p.pos.x - ARENA.cx, dzc = p.pos.z - ARENA.cz;
    const rad = Math.hypot(dxc, dzc);
    if (rad > ARENA.radius) {
      const strength = smoothstep(ARENA.radius, ARENA.hardRadius, rad);
      const toCenterYaw = Math.atan2(-dxc, -dzc);
      p.yaw = wrapAngle(p.yaw + angleDelta(p.yaw, toCenterYaw) * strength * 1.9 * dt);
    }
    // 高度边界：自动带杆
    if (p.pos.y < ARENA.minAlt + 22) {
      const k = smoothstep(ARENA.minAlt + 22, ARENA.minAlt, p.pos.y);
      p.pitch += k * 1.0 * dt;
    } else if (p.pos.y > ARENA.maxAlt - 22) {
      const k = smoothstep(ARENA.maxAlt - 22, ARENA.maxAlt, p.pos.y);
      p.pitch -= k * 1.0 * dt;
    }
    p.pitch = clamp(p.pitch, ARENA.minPitch, ARENA.maxPitch);
    const targetRoll = clamp(sx * 0.82 + p.yawRate * 0.16, -1.02, 1.02);
    p.roll += (targetRoll - p.roll) * (1 - Math.exp(-7.5 * dt));

    const b0 = makeBasis(p.pos, p.yaw, p.pitch, 0);
    p.pos.x += b0.forward.x * p.speed * dt;
    p.pos.y += b0.forward.y * p.speed * dt;
    p.pos.z += b0.forward.z * p.speed * dt;
    p.pos.y = clamp(p.pos.y, ARENA.minAlt - 2, ARENA.maxAlt + 4);
    // 硬边界保护
    const dxc2 = p.pos.x - ARENA.cx, dzc2 = p.pos.z - ARENA.cz;
    const rad2 = Math.hypot(dxc2, dzc2);
    if (rad2 > ARENA.hardRadius + 36) {
      const k = (ARENA.hardRadius + 36) / rad2;
      p.pos.x = ARENA.cx + dxc2 * k;
      p.pos.z = ARENA.cz + dzc2 * k;
    }
    p.basis = makeBasis(p.pos, p.yaw, p.pitch, p.roll);
    p.vel = v3(p.basis.forward.x * p.speed, p.basis.forward.y * p.speed, p.basis.forward.z * p.speed);
    this.thrust = 0.95 + 0.12 * Math.abs(sx);

    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    if (this._isFireHeld() && p.fireCooldown <= 0) {
      this._firePlayerBullet();
      p.fireCooldown = af.fireInterval;
    }
  }

  /* 本机瞄准射线：从镜头穿过准星；若已锁定敌机则在目标深度平面汇聚 */
  _computeAimRay() {
    const r = this.renderer;
    const W = r.width || 1280, H = r.height || 720;
    const cam = this.frameCam || this._buildFollowCamera();
    const focal = (H / 2) / Math.tan(cam.fov / 2);
    const inp = this.input;
    const rx = W / 2 + inp.nx * W * 0.42;
    const ry = H / 2 + inp.ny * H * 0.42;
    const dcx = (rx - W / 2) / focal;
    const dcy = -(ry - H / 2) / focal;
    const rayDir = vNorm({
      x: cam.right.x * dcx + cam.up.x * dcy + cam.forward.x,
      y: cam.right.y * dcx + cam.up.y * dcy + cam.forward.y,
      z: cam.right.z * dcx + cam.up.z * dcy + cam.forward.z,
    });
    let depth = 170;
    const e = this.lockedEnemy;
    if (e && e.alive) {
      const rel = vSub(e.pos, cam.pos);
      const denom = vDot(rayDir, cam.forward);
      if (denom > 0.2) {
        const t = vDot(rel, cam.forward) / denom;
        if (t > 18 && t < 460) depth = t;
      }
    }
    return { rayDir, depth, cam, reticle: { x: rx, y: ry } };
  }

  _firePlayerBullet() {
    const p = this.player;
    const af = AIRFRAMES[this.design.airframe];
    const mesh = getPlayerMesh(this.design.airframe, this.design.livery);
    const aim = this._computeAimRay();
    const aimPoint = vAddScaled(aim.cam.pos, aim.rayDir, aim.depth);
    const mz = mesh.muzzles[p.muzzleIndex % mesh.muzzles.length];
    p.muzzleIndex++;
    const muzzleWorld = localToWorld(p.basis, mz.x, mz.y, mz.z);
    const dir = vNorm(vSub(aimPoint, muzzleWorld));
    const speed = GAMEPLAY.bulletSpeed;
    this.playerBullets.push({
      pos: vClone(muzzleWorld), prev: vClone(muzzleWorld),
      vel: v3(dir.x * speed, dir.y * speed, dir.z * speed),
      life: GAMEPLAY.playerBulletLife, from: 'player',
    });
    this.shots++;
    this.effects.muzzle(muzzleWorld, this.world.themeMix);
    this.audio.sfx('fire', { airframe: af.id });
  }

  /* ── 玩家子弹与命中敌机 ───────────────────────────────────────────────── */
  _updatePlayerBullets(dt) {
    const list = this.playerBullets;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      b.prev.x = b.pos.x; b.prev.y = b.pos.y; b.prev.z = b.pos.z;
      b.pos.x += b.vel.x * dt; b.pos.y += b.vel.y * dt; b.pos.z += b.vel.z * dt;
      b.life -= dt;
      let remove = b.life <= 0;
      if (!remove) {
        for (let ei = 0; ei < this.enemies.length; ei++) {
          const e = this.enemies[ei];
          if (!e.alive) continue;
          const hit = segmentSphere(b.prev, b.pos, e.pos, GAMEPLAY.enemyRadius);
          if (hit) {
            this._handleEnemyHit(e, hit.point);
            remove = true;
            break;
          }
        }
      }
      if (remove) list.splice(i, 1);
    }
  }

  _handleEnemyHit(e, point) {
    const local = worldToLocal(e.basis || makeBasis(e.pos, e.yaw, e.pitch, e.roll), point);
    const partKey = classifyEnemyHit(local);
    const part = PARTS[partKey];
    const critical = part.critical;
    this.hits++;
    e.hp -= 1;
    const killed = critical || e.hp <= 0;
    if (killed) e.hp = 0;
    e.hitFlash = 0.22;
    this.effects.hitSpark(point, critical);
    this.audio.sfx('hitEnemy', { killed, critical, part: partKey });
    this._emit({
      type: 'hitEnemy', part: partKey, critical, killed,
      enemyId: e.id, name: e.name, point: vClone(point),
    });
    if (killed) {
      e.alive = false;
      this.kills++;
      this.effects.explosion(e.pos, 1.08, this.world.palette);
      this.hitFlash = critical ? 0.16 : 0.12;
      const idx = this.enemies.indexOf(e);
      if (idx >= 0) this.enemies.splice(idx, 1);
      if (this.lockedEnemy === e) { this.lockedEnemy = null; this.lockInfo = null; }
      this.spawnTimer = Math.min(this.spawnTimer, 0.6);
      this._emit({ type: 'killEnemy', enemyId: e.id, name: e.name, critical, part: partKey, kills: this.kills, hits: this.hits });
    } else {
      this._emit({ type: 'damageEnemy', enemyId: e.id, name: e.name, hp: e.hp, part: partKey });
    }
  }

  /* ── 敌机生成与 AI ────────────────────────────────────────────────────── */
  _fillInitialWave() {
    const diff = DIFFICULTIES[this.difficulty];
    let guard = 0;
    while (this.enemies.length < diff.maxActive && this.spawnedCount < this.enemiesTotal && guard < 20) {
      this._spawnEnemy();
      guard++;
    }
  }

  _spawnEnemy() {
    const diff = DIFFICULTIES[this.difficulty];
    const idx = this.spawnedCount;
    if (idx >= this.enemiesTotal) return null;
    const cs = CALLSIGNS[idx % CALLSIGNS.length];
    const p = this.player;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    // 编队槽位：同一批出场的敌机在横向与高度上错开，形成可辨识的来袭编队
    const slots = diff.maxActive;
    const slot = idx % slots;
    const spacing = slots >= 4 ? 43 : 48;
    const fwdD = 108 + slot * 7 + this.rng() * 30;
    const lat = (slot - (slots - 1) / 2) * spacing + (this.rng() * 2 - 1) * 12;
    const yLift = [5, -8, 2, 11, -4, 8][slot % 6] + (this.rng() * 2 - 1) * 4;
    let x = p.pos.x + fx * fwdD + rx * lat;
    let z = p.pos.z + fz * fwdD + rz * lat;
    let y = clamp(p.pos.y + yLift, 190, 272);
    const dxc = x - ARENA.cx, dzc = z - ARENA.cz;
    const rad = Math.hypot(dxc, dzc);
    if (rad > 360) { const k = 360 / rad; x = ARENA.cx + dxc * k; z = ARENA.cz + dzc * k; }
    const pos = v3(x, y, z);
    const toP = vSub(p.pos, pos);
    const distH = Math.hypot(toP.x, toP.z) || 1;
    const yaw = wrapAngle(Math.atan2(toP.x, toP.z) + (this.rng() * 2 - 1) * 0.2);
    const pitch = clamp(Math.atan2(toP.y, distH) * 0.6, -0.18, 0.22);
    const e = this._makeEnemy({
      idx, pos, yaw, pitch, dummy: false,
      speed: diff.enemySpeed * (0.92 + this.rng() * 0.16),
      hp: diff.enemyHp,
      turnRate: diff.enemyTurn * (0.9 + this.rng() * 0.2),
      variant: idx % 2,
      orbitDir: idx % 2 === 0 ? 1 : -1,
      cs,
    });
    // 编队错峰开火：槽位靠后的敌机稍晚进入攻击窗口，避免开局齐射
    e.fireTimer = 2.0 + slot * 0.62 + this.rng() * 0.85;
    this.enemies.push(e);
    this.spawnedCount++;
    if (idx >= diff.maxActive) {
      this._emit({ type: 'enemyIncoming', name: e.name, remaining: this.enemiesTotal - this.spawnedCount });
    }
    return e;
  }

  _makeEnemy(o) {
    const cs = o.cs || CALLSIGNS[(o.idx || 0) % CALLSIGNS.length];
    const num = (o.idx !== undefined ? o.idx : this.enemySerial) + 1;
    const e = {
      id: o.id || ('E' + (++this.enemySerial)),
      index: num,
      callsignZh: cs.zh, callsignEn: cs.en,
      name: cs.zh + ' ' + pad2(num),
      pos: vClone(o.pos), yaw: o.yaw, pitch: o.pitch || 0, roll: 0,
      basis: makeBasis(o.pos, o.yaw, o.pitch || 0, 0),
      speed: o.speed === undefined ? 32 : o.speed,
      hp: o.hp === undefined ? 2 : o.hp, maxHp: o.hp === undefined ? 2 : o.hp,
      radius: GAMEPLAY.enemyRadius,
      variant: o.variant === undefined ? 0 : o.variant,
      alive: true, dummy: !!o.dummy,
      fireTimer: o.fireTimer === undefined ? 1.8 : o.fireTimer,
      burstLeft: 0, burstTimer: 0,
      turnRate: o.turnRate || 1.0,
      orbitDir: o.orbitDir === undefined ? 1 : o.orbitDir,
      phase: o.phase === undefined ? (this.rng ? this.rng() * TAU : 0) : o.phase,
      hitFlash: 0, smokeTimer: 0, muzzleSide: 1,
      vel: v3(0, 0, 0), locked: false,
    };
    e.basis = makeBasis(e.pos, e.yaw, e.pitch, 0);
    return e;
  }

  _updateEnemies(dt) {
    const diff = DIFFICULTIES[this.difficulty];
    const p = this.player;
    let incoming = false;
    const cobraNow = this.cobra.active;
    this.enemyBurstCooldown = Math.max(0, (this.enemyBurstCooldown || 0) - dt);
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.dummy) {
        e.vel = v3(0, 0, 0);
        e.basis = makeBasis(e.pos, e.yaw, e.pitch, e.roll);
        continue;
      }
      const b0 = makeBasis(e.pos, e.yaw, e.pitch, 0);
      const fwd = b0.forward;
      const toP = vSub(p.pos, e.pos);
      const dist = vLen(toP) || 0.001;
      const leadT = clamp(dist / Math.max(80, diff.bulletSpeed), 0, 0.85) * 0.62;
      const predicted = vAddScaled(p.pos, p.vel, leadT);
      let desired = vNorm(vSub(predicted, e.pos));
      if (dist < 44) {
        const away = vNorm(vScale(toP, -1));
        const sideV = vNorm(vCross(v3(0, 1, 0), toP));
        desired = vNorm(vAdd(vScale(away, 0.65), vScale(sideV, e.orbitDir * 0.95)));
      } else {
        const sideV = vNorm(vCross(v3(0, 1, 0), toP));
        const weave = Math.sin(this.combatTime * 1.15 + e.phase) * (dist < 120 ? 0.14 : 0.26);
        desired = vNorm(vAdd(desired, vScale(sideV, weave * e.orbitDir)));
      }
      // 高度与战区约束
      if (e.pos.y < 190) desired.y += (190 - e.pos.y) * 0.03 + 0.2;
      else if (e.pos.y > 305) desired.y -= (e.pos.y - 305) * 0.03 + 0.2;
      const adx = e.pos.x - ARENA.cx, adz = e.pos.z - ARENA.cz;
      const ar = Math.hypot(adx, adz);
      if (ar > 420) {
        const toC = vNorm(v3(-adx, 0, -adz));
        desired = vNorm(vAdd(desired, vScale(toC, (ar - 420) / 80 * 1.2)));
      }
      desired = vNorm(desired);
      const desiredYaw = Math.atan2(desired.x, desired.z);
      const desiredPitch = clamp(Math.asin(clamp(desired.y, -1, 1)), -0.74, 0.74);
      const dyaw = angleDelta(e.yaw, desiredYaw);
      const maxTurn = e.turnRate * dt;
      const yawStep = clamp(dyaw, -maxTurn, maxTurn);
      e.yaw = wrapAngle(e.yaw + yawStep);
      e.pitch = clamp(e.pitch + clamp(desiredPitch - e.pitch, -maxTurn * 0.78, maxTurn * 0.78), -0.68, 0.68);
      const rollTarget = clamp(dyaw * 1.9 + Math.sin(this.combatTime * 0.9 + e.phase) * 0.12, -0.95, 0.95);
      e.roll += (rollTarget - e.roll) * (1 - Math.exp(-5.5 * dt));
      const bNew = makeBasis(e.pos, e.yaw, e.pitch, 0);
      e.pos.x += bNew.forward.x * e.speed * dt;
      e.pos.y += bNew.forward.y * e.speed * dt;
      e.pos.z += bNew.forward.z * e.speed * dt;
      e.pos.y = clamp(e.pos.y, 181, 325);
      e.basis = makeBasis(e.pos, e.yaw, e.pitch, e.roll);
      e.vel = v3(e.basis.forward.x * e.speed, e.basis.forward.y * e.speed, e.basis.forward.z * e.speed);

      // 开火判断
      const toP2 = vSub(p.pos, e.pos);
      const dist2 = vLen(toP2);
      const dirToP = vScale(toP2, 1 / Math.max(0.001, dist2));
      const facing = vDot(e.basis.forward, dirToP);
      if (e.burstLeft > 0 && !cobraNow) {
        e.burstTimer -= dt;
        if (e.burstTimer <= 0) {
          this._fireEnemyBullet(e, diff);
          e.burstLeft--;
          e.burstTimer = 0.118;
        }
      }
      e.fireTimer -= dt;
      // 眼镜蛇机动期间敌方无法完成瞄准与锁定，无法发起新的点射
      if (!cobraNow && !this.debugNoEnemyFire && e.fireTimer <= 0 && e.burstLeft === 0 && this.enemyBurstCooldown <= 0 && dist2 > 42 && dist2 < 330 && facing > 0.962) {
        e.burstLeft = diff.burst;
        e.burstTimer = 0;
        e.fireTimer = lerp(diff.fireMin, diff.fireMax, this.rng()) * (0.88 + this.rng() * 0.24);
        this.enemyBurstCooldown = 0.52;
      }
      if (!cobraNow && !this.debugNoEnemyFire && e.fireTimer < 0.5 && facing > 0.955 && dist2 < 285) {
        incoming = true;
      }
      // 受损冒烟
      if (e.hp < e.maxHp) {
        e.smokeTimer -= dt;
        if (e.smokeTimer <= 0) {
          e.smokeTimer = 0.12;
          const es = GAMEPLAY.enemyVisualScale;
          const sp = localToWorld(e.basis, (i % 2 ? 1 : -1) * 0.25 * es, 0.25 * es, -3.3 * es);
          this.effects.smokePuff(sp, {
            size0: 1.8, size1: 7.5, life: 0.85, alpha: 0.42, rgb: [64, 66, 76],
            vel: v3(-e.vel.x * 0.15 + (this.rng() - 0.5) * 2, 1.5 + this.rng() * 1.5, -e.vel.z * 0.15),
          });
        }
      }
    }
    this.incomingFiring = incoming;
    if (incoming) {
      this.warnBeepTimer -= dt;
      if (this.warnBeepTimer <= 0) {
        this.audio.sfx('warning');
        this.warnBeepTimer = 0.74;
      }
    } else {
      this.warnBeepTimer = Math.min(this.warnBeepTimer, 0.25);
    }
  }

  _fireEnemyBullet(e, diff) {
    const p = this.player;
    const mesh = getEnemyMesh(e.variant);
    const es = GAMEPLAY.enemyVisualScale;
    const mz = mesh.muzzles[e.muzzleSide > 0 ? 0 : 1] || mesh.muzzles[0];
    e.muzzleSide = -e.muzzleSide;
    const start = localToWorld(e.basis, mz.x * es, mz.y * es, mz.z * es);
    const dist = vDist(start, p.pos);
    const tLead = dist / diff.bulletSpeed;
    const target = vAddScaled(p.pos, p.vel, tLead * 0.88);
    const baseDir = vNorm(vSub(target, start));
    // 在垂直于射向的平面内随机偏转
    let u = vCross(baseDir, v3(0, 1, 0));
    if (vLen(u) < 0.01) u = vCross(baseDir, v3(1, 0, 0));
    u = vNorm(u);
    const v = vNorm(vCross(baseDir, u));
    const ang = this.rng() * TAU;
    const mag = diff.spread * Math.sqrt(this.rng()) * 1.12;
    const errX = Math.cos(ang) * mag, errY = Math.sin(ang) * mag;
    const dir = vNorm({
      x: baseDir.x + u.x * errX + v.x * errY,
      y: baseDir.y + u.y * errX + v.y * errY,
      z: baseDir.z + u.z * errX + v.z * errY,
    });
    const sp = diff.bulletSpeed;
    this.enemyBullets.push({
      pos: vClone(start), prev: vClone(start),
      vel: v3(dir.x * sp, dir.y * sp, dir.z * sp),
      life: GAMEPLAY.enemyBulletLife, from: 'enemy', forcedPart: null,
    });
    this.audio.sfx('enemyFire', { pan: clamp((e.pos.x - p.pos.x) / 90, -0.75, 0.75) });
  }

  _updateEnemyBullets(dt) {
    const list = this.enemyBullets;
    if (this.cobra.active) { list.length = 0; return; }
    const p = this.player;
    const af = AIRFRAMES[this.design.airframe];
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      b.prev.x = b.pos.x; b.prev.y = b.pos.y; b.prev.z = b.pos.z;
      b.pos.x += b.vel.x * dt; b.pos.y += b.vel.y * dt; b.pos.z += b.vel.z * dt;
      b.life -= dt;
      let remove = b.life <= 0;
      if (!remove && p.alive) {
        const hit = segmentSphere(b.prev, b.pos, p.pos, af.hitRadius);
        if (hit) {
          remove = true;
          list.splice(i, 1);
          this.applyPlayerHit(b.forcedPart || null, hit.point);
          if (this.state !== 'playing') break;
          continue;
        }
      }
      if (remove) list.splice(i, 1);
    }
  }

  _updateSpawning(dt) {
    if (this.debugFreezeSpawns) return;
    if (this.spawnedCount >= this.enemiesTotal) return;
    const diff = DIFFICULTIES[this.difficulty];
    if (this.enemies.length >= diff.maxActive) { this.spawnTimer = Math.min(this.spawnTimer, diff.spawnDelay); return; }
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const before = this.enemies.length;
      this._spawnEnemy();
      this.spawnTimer = this.enemies.length === before ? 0.3 : diff.spawnDelay;
    }
  }

  _checkVictory() {
    if (this.state !== 'playing' || this.phase !== 'combat') return;
    if (this.enemies.length === 0 && this.spawnedCount >= this.enemiesTotal) {
      this.finishRun('victory', null);
    }
  }

  /* ── 本机受创规则：要害立即结束；其他部位 -50；归零结束 ────────────────── */
  applyPlayerHit(partKey, worldPoint) {
    if (this.state !== 'playing' || this.phase !== 'combat') return null;
    const diffId = this.difficulty;
    const key = PARTS[partKey] ? partKey : rollWeightedPart(PLAYER_HIT_TABLES[diffId], this.rng);
    const part = PARTS[key];
    const critical = !!part.critical;
    const hitPos = worldPoint || vClone(this.player.pos);
    this.lastHitPart = key;

    if (critical) {
      this.effects.hitSpark(hitPos, true);
      this.audio.sfx('playerHit', { critical: true, depleted: false, part: key });
      this._emit({ type: 'playerHit', part: key, critical: true, depleted: false, score: this.score });
      this._emit({ type: 'alert', text: `要害命中：${part.name}被击中 · 任务立即终止`, kind: 'danger', duration: 3200 });
      this.finishRun('critical', key);
      return { part: key, critical: true, depleted: false, gameOver: true, result: 'critical' };
    }

    this.score = Math.max(0, this.score - NONCRITICAL_DAMAGE);
    const depleted = this.score <= 0;
    this.effects.hitSpark(hitPos, false);
    this.audio.sfx('playerHit', { critical: false, depleted, part: key });
    this._emit({ type: 'playerHit', part: key, critical: false, depleted, score: this.score });
    this._emit({ type: 'scoreDelta', delta: -NONCRITICAL_DAMAGE, score: this.score });
    if (depleted) {
      this._emit({ type: 'alert', text: `${part.name}中弹 -50 · 分数归零，任务终止`, kind: 'danger', duration: 3200 });
      this.finishRun('depleted', key);
      return { part: key, critical: false, depleted: true, gameOver: true, result: 'depleted' };
    }
    this._emit({ type: 'alert', text: `${part.name}中弹 · 分数 -50（剩余 ${this.score}）`, kind: 'danger', duration: 2600 });
    return { part: key, critical: false, depleted: false, gameOver: false, result: null };
  }

  /* ── 结束本局：写入独立的命中 / 击落与本地历史 ─────────────────────────── */
  finishRun(result, partKey) {
    if (this.state !== 'playing') return null;
    const p = this.player;
    const prevBest = this.history.length ? this.history.slice().sort(compareRecords)[0] : null;
    this.result = result;
    const rec = this._sanitizeRecord({
      id: 'r' + Date.now().toString(36) + Math.floor(this.rng() * 46656).toString(36),
      date: Date.now(),
      difficulty: this.difficulty,
      airframe: this.design.airframe,
      livery: this.design.livery,
      theme: this.theme,
      score: this.score,
      hits: this.hits,
      kills: this.kills,
      shots: this.shots,
      enemyTotal: this.enemiesTotal,
      result,
      part: partKey || null,
      duration: Math.round(this.elapsed * 10) / 10,
    });
    const newRecord = prevBest ? compareRecords(rec, prevBest) < 0 : (rec.kills > 0 || rec.hits > 0);
    const sortedAfter = this.history.concat([rec]).sort(compareRecords);
    const rank = sortedAfter.findIndex((r) => r.id === rec.id) + 1;
    this.history.unshift(rec);
    if (this.history.length > MAX_HISTORY) this.history.length = MAX_HISTORY;
    this._saveHistory();
    this.lastRun = rec;
    this.runRecord = rec;
    this.lastRank = rank;
    this.lastNewRecord = newRecord;

    // 清理输入与拖尾子弹
    this.input.mouseDown = false; this.input.keyFire = false; this.input.touchFire = false; this.input.debugFire = false;
    this.input.keys = Object.create(null);
    this.playerBullets.length = 0;
    this.enemyBullets.length = 0;
    this.incomingFiring = false;
    if (this.findAssist.active) this.setFindAssist(false);
    this.cobra.active = false;
    this.cobra.t = 0;
    this.lockedEnemy = null;
    this.lockInfo = null;
    this.deathTime = 0;
    this.deathPos = vClone(p.pos);
    this.deathAngle = Math.atan2((this.frameCam ? this.frameCam.pos.x : 0) - p.pos.x, (this.frameCam ? this.frameCam.pos.z : 0) - p.pos.z);
    this.state = 'gameover';
    this.audio.setMode('over');

    if (result === 'victory') {
      p.alive = true;
      p.roll = 0;
      this.thrust = 0.9;
      this.audio.sfx('victory');
    } else {
      p.alive = false;
      this.effects.explosion(p.pos, result === 'critical' ? 1.5 : 1.25, this.world.palette);
      for (let i = 0; i < 6; i++) {
        this.effects.smokePuff(vAddScaled(vClone(p.pos), v3(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5), 5), {
          size0: 3, size1: 14 + this.rng() * 8, life: 1.4 + this.rng() * 0.8, alpha: 0.5,
          rgb: [54 + Math.floor(this.rng() * 24), 56, 66],
          vel: v3((this.rng() - 0.5) * 7, 2 + this.rng() * 4, (this.rng() - 0.5) * 7),
        });
      }
      this.audio.sfx('defeat', { critical: result === 'critical' });
      this.rig.shake = 1.2;
    }
    this.cloudDensity = 0;
    this._emit({ type: 'gameover', record: { ...rec }, rank, newRecord, result, part: partKey || null });
    return rec;
  }

  /* ── 镜头 ─────────────────────────────────────────────────────────────── */
  _buildFollowCamera(distOverride, heightOverride) {
    const p = this.player;
    const rig = this.rig;
    const af = AIRFRAMES[this.design.airframe];
    const dist = distOverride === undefined ? rig.dist * af.scale : distOverride;
    const height = heightOverride === undefined ? rig.height * af.scale : heightOverride;
    const f = p.basis.forward;
    const baseRight = { x: Math.cos(p.yaw), y: 0, z: -Math.sin(p.yaw) };
    const baseUp = vCross(f, baseRight);
    const camRoll = p.roll * 0.42;
    const cr = Math.cos(camRoll), sr = Math.sin(camRoll);
    const camRight = { x: baseRight.x * cr - baseUp.x * sr, y: baseRight.y * cr - baseUp.y * sr, z: baseRight.z * cr - baseUp.z * sr };
    const camUp = { x: baseUp.x * cr + baseRight.x * sr, y: baseUp.y * cr + baseRight.y * sr, z: baseUp.z * cr + baseRight.z * sr };
    const sh = rig.shake;
    const sx = Math.sin(rig.time * 71) * sh * 0.55;
    const sy = Math.cos(rig.time * 59) * sh * 0.42;
    const pos = {
      x: p.pos.x - f.x * dist + camUp.x * height + camRight.x * sx + camUp.x * sy,
      y: p.pos.y - f.y * dist + camUp.y * height + camRight.y * sx + camUp.y * sy,
      z: p.pos.z - f.z * dist + camUp.z * height + camRight.z * sx + camUp.z * sy,
    };
    return {
      pos, right: camRight, up: camUp, forward: f,
      fov: rig.fov, offsetX: 0, offsetY: 0,
      yaw: p.yaw, pitch: p.pitch,
    };
  }

  updateCamera(dt) {
    if (this.state === 'menu') {
      this._updateMenuCamera(dt);
      return;
    }
    if (this.state === 'paused') {
      // 暂停时保持镜头，只做极轻微呼吸让画面不僵硬
      if (this.frameCam) this.frameCam.fov = this.rig.fov;
      return;
    }
    if (this.state === 'gameover') {
      if (this.result === 'victory') this._updateVictoryCamera(dt);
      else this._updateDefeatCamera(dt);
      return;
    }
    const rig = this.rig;
    const af = AIRFRAMES[this.design.airframe];
    let td, th, tf;
    if (this.phase !== 'combat') {
      if (this.phase === 'carrier') { td = 15.2; th = 4.0; tf = 1.035; }
      else if (this.phase === 'climb') { td = 16.4; th = 4.9; tf = 1.085; }
      else { td = 16.8; th = 5.0; tf = 1.10; }
      if (this.introTime > INTRO.combatStart - 0.5) { td = 17.4 * af.scale; th = 5.5 * af.scale; tf = 1.10; }
    } else {
      td = 17.4 * af.scale;
      th = 5.5 * af.scale;
      tf = 1.095 + Math.abs(this.input.nx) * 0.04 + (this._isFireHeld() ? 0.008 : 0);
    }
    const k = dt > 0 ? 1 - Math.exp(-4.8 * dt) : 1;
    rig.dist += (td - rig.dist) * k;
    rig.height += (th - rig.height) * k;
    rig.fov += (tf - rig.fov) * k;
    rig.shake *= Math.exp(-5.2 * dt);
    if (rig.shake < 0.002) rig.shake = 0;
    this.frameCam = this._buildFollowCamera(rig.dist, rig.height);
    this.frameCam.fov = rig.fov;
  }

  _updateMenuCamera(dt) {
    this.menuTime += dt;
    const t = this.menuTime;
    const af = AIRFRAMES[this.design.airframe];
    const pos = v3(Math.sin(t * 0.3) * 1.0, 31 + Math.sin(t * 0.55) * 0.8, 13 + Math.cos(t * 0.4) * 1.4);
    const yaw = Math.PI + 0.1 + Math.sin(t * 0.23) * 0.13;
    const pitch = 0.03 + Math.sin(t * 0.37) * 0.02;
    const roll = Math.sin(t * 0.42) * 0.15;
    const basis = makeBasis(pos, yaw, pitch, roll);
    this.menuPlayer = { pos, yaw, pitch, roll, basis, speed: 0, vel: v3(0, 0, 0) };
    // 镜头悬停在机头前方、朝向航母与云层方向，并缓慢左右摆动
    const orbit = -0.88 + Math.sin(t * 0.11) * 0.2;
    const R = 17.8 * af.scale;
    const camPos = v3(pos.x + Math.sin(orbit) * R + 1.6, pos.y + 2.2 + Math.sin(t * 0.27) * 0.55, pos.z - Math.cos(orbit) * R);
    const target = v3(pos.x + basis.forward.x * 0.7, pos.y + 0.15, pos.z + basis.forward.z * 0.7);
    const W = this.renderer.width, H = this.renderer.height;
    const wide = W >= 1020;
    const cam = makeLookAtCamera(camPos, target, 0, 1.02, wide ? -W * 0.075 : 0, wide ? H * 0.03 : -H * 0.10);
    this.frameCam = cam;
    this.cloudDensity = 0;
    this.thrust = 0.85 + 0.12 * Math.sin(t * 1.3);
    this.effects.update(0);
  }

  updateGameOver(dt) {
    if (this.result === 'victory') this._updateVictoryCamera(dt);
    else this._updateDefeatCamera(dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
  }

  _updateDefeatCamera(dt) {
    this.deathTime += dt;
    const c = this.deathPos;
    const a = this.deathAngle + 0.24 + this.deathTime * 0.2;
    const R = 20 + Math.min(7, this.deathTime * 1.1);
    const camPos = v3(c.x + Math.sin(a) * R, c.y + 3.6 + Math.sin(this.deathTime * 0.45) * 1.1, c.z + Math.cos(a) * R);
    const target = v3(c.x, c.y + 0.6, c.z);
    this.frameCam = makeLookAtCamera(camPos, target, 0, 1.05, 0, 0);
    this.cloudDensity = 0;
  }

  _updateVictoryCamera(dt) {
    this.deathTime += dt;
    const p = this.player;
    const af = AIRFRAMES[this.design.airframe];
    p.speed = af.speed * 0.82;
    // 自动驾驶：缓慢压坡度盘旋，避免飞出场景
    p.yaw = wrapAngle(p.yaw + 0.055 * dt);
    if (p.pos.y < 196) p.pitch += 0.25 * dt;
    else if (p.pos.y > 320) p.pitch -= 0.25 * dt;
    else p.pitch += (0 - p.pitch) * 0.3 * dt;
    const dx = p.pos.x - ARENA.cx, dz = p.pos.z - ARENA.cz;
    if (Math.hypot(dx, dz) > 310) {
      const toC = Math.atan2(-dx, -dz);
      p.yaw = wrapAngle(p.yaw + angleDelta(p.yaw, toC) * 0.7 * dt);
    }
    p.roll += (Math.sin(this.deathTime * 0.6) * 0.2 - p.roll) * (1 - Math.exp(-2.2 * dt));
    const b = makeBasis(p.pos, p.yaw, p.pitch, 0);
    p.pos.x += b.forward.x * p.speed * dt;
    p.pos.y += b.forward.y * p.speed * dt;
    p.pos.z += b.forward.z * p.speed * dt;
    p.basis = makeBasis(p.pos, p.yaw, p.pitch, p.roll);
    p.vel = v3(p.basis.forward.x * p.speed, p.basis.forward.y * p.speed, p.basis.forward.z * p.speed);
    const rig = this.rig;
    const k = 1 - Math.exp(-3.2 * dt);
    rig.dist += (18.8 * af.scale - rig.dist) * k;
    rig.height += (6.1 * af.scale - rig.height) * k;
    rig.fov += (1.08 - rig.fov) * k;
    rig.shake *= Math.exp(-5 * dt);
    this.frameCam = this._buildFollowCamera(rig.dist, rig.height);
    this.frameCam.fov = rig.fov;
    this.cloudDensity = 0;
    this.thrust = 0.8;
  }

  /* ── 渲染：帧环境、实体提交、锁定叠加层与云层白雾 ─────────────────────── */
  render(dt) {
    const r = this.renderer;
    const cam = this.frameCam;
    if (!cam) return;
    const world = this.world;
    const pal = world.palette;
    const density = clamp01(this.cloudDensity || 0);
    const nightMul = lerp(1, 0.86, world.themeMix);
    cam.fogStart = lerp(250, 5, density);
    cam.fogEnd = lerp(1050 * nightMul, 125, density);
    cam.fogColor = mixRgb(pal.fog, pal.cloudBlank, clamp01(density * 1.05));
    cam.ambient = pal.ambient; cam.hemiSky = pal.hemiSky; cam.hemiGround = pal.hemiGround;
    cam.lightColor = pal.lightColor; cam.lightDir = pal.lightDir;
    r.beginFrame(cam);
    world.renderBackdrop(r);
    world.collect(r, this);
    this._submitEntities(r);
    this.effects.render(r);
    r.flush();
    this._updateLockAndOverlays(r);
    if (density > 0.012) this._renderCloudVeil(r, pal, density);
  }

  _submitPlayer(renderer, basis, mesh, opts) {
    const pal = this.world.palette;
    const o = opts || {};
    renderer.submitMesh(mesh, basis, { flash: o.flash || 0 });
    if (o.gear) renderer.submitMesh(getGearMesh(), basis, {});
    const thrust = o.thrust === undefined ? 1 : o.thrust;
    const t = this.rig.time;
    const flameScale = (mesh.flameScale || 1) * (0.5 + 0.65 * thrust);
    const texFlame = renderer.getGlow(pal.plume, pal.plumeCore);
    const texOuter = renderer.getGlow(pal.plume, pal.plume);
    for (let i = 0; i < mesh.nozzles.length; i++) {
      const n = mesh.nozzles[i];
      const flicker = 0.9 + 0.1 * Math.sin(t * 43 + i * 2.1);
      const corePos = localToWorld(basis, n.x, n.y, n.z - 0.85 * flameScale);
      const outerPos = localToWorld(basis, n.x, n.y, n.z - 2.0 * flameScale * flicker);
      renderer.addSprite({
        pos: outerPos, size: 3.9 * flameScale * flicker, texture: texOuter,
        alpha: clamp01(0.42 * thrust + 0.1), additive: true, cullNear: 0.25, depthBias: 0.15,
      });
      renderer.addSprite({
        pos: corePos, size: 2.1 * flameScale, texture: texFlame,
        alpha: clamp01(0.72 * thrust + 0.1), additive: true, cullNear: 0.2, depthBias: 0.1,
      });
    }
    // 航行灯：左红右绿
    const mix = this.world.themeMix;
    const navScale = 0.5 + 0.45 * mix;
    const navAlpha = 0.34 + 0.46 * mix;
    const lTex = renderer.getGlow([255, 72, 62], [255, 228, 220]);
    const rTex = renderer.getGlow([84, 255, 148], [232, 255, 240]);
    const lp = localToWorld(basis, mesh.tips.left[0], mesh.tips.left[1], mesh.tips.left[2]);
    const rp = localToWorld(basis, mesh.tips.right[0], mesh.tips.right[1], mesh.tips.right[2]);
    renderer.addSprite({ pos: lp, size: navScale, texture: lTex, alpha: navAlpha, additive: true, cullNear: 0.12, depthBias: 0.1 });
    renderer.addSprite({ pos: rp, size: navScale, texture: rTex, alpha: navAlpha, additive: true, cullNear: 0.12, depthBias: 0.1 });
  }

  _submitEnemy(renderer, e) {
    const mesh = getEnemyMesh(e.variant);
    const es = GAMEPLAY.enemyVisualScale;
    const flash = e.hitFlash > 0 ? Math.min(1, e.hitFlash * 4.6) : 0;
    renderer.submitMesh(mesh, e.basis, { flash, scale: es });
    const t = this.rig.time;
    const fl = 0.9 * (mesh.flameScale || 0.8);
    const tex = renderer.getGlow([255, 132, 62], [255, 236, 190]);
    for (let i = 0; i < mesh.nozzles.length; i++) {
      const n = mesh.nozzles[i];
      const flicker = 0.88 + 0.12 * Math.sin(t * 37 + i * 2.7 + e.phase);
      const p = localToWorld(e.basis, n.x * es, n.y * es, (n.z - 1.5 * fl * flicker) * es);
      renderer.addSprite({ pos: p, size: 5.2 * fl * flicker, texture: tex, alpha: 0.68, additive: true, cullNear: 0.2, depthBias: 0.1 });
    }
    const red = renderer.getGlow([255, 84, 64], [255, 222, 200]);
    const lp = localToWorld(e.basis, mesh.tips.left[0] * es, mesh.tips.left[1] * es, mesh.tips.left[2] * es);
    const rp = localToWorld(e.basis, mesh.tips.right[0] * es, mesh.tips.right[1] * es, mesh.tips.right[2] * es);
    const navSize = 0.8 + 0.7 * this.world.themeMix;
    renderer.addSprite({ pos: lp, size: navSize, texture: red, alpha: 0.5, additive: true, cullNear: 0.1, depthBias: 0.1 });
    renderer.addSprite({ pos: rp, size: navSize, texture: red, alpha: 0.5, additive: true, cullNear: 0.1, depthBias: 0.1 });
  }

  _submitBullets(renderer, list, isEnemy) {
    const pal = this.world.palette;
    const c = isEnemy ? pal.enemyTracer : pal.tracer;
    const core = mixRgb(c, [255, 255, 255], 0.78);
    const outerCss = rgbaCss(c, 0.3);
    const coreCss = rgbaCss(core, 0.95);
    const tex = renderer.getGlow(c, core);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const sp = Math.sqrt(b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vel.z * b.vel.z) || 1;
      const trail = isEnemy ? 5.2 : 5.8;
      const k = trail / sp;
      const tx = b.pos.x - b.vel.x * k, ty = b.pos.y - b.vel.y * k, tz = b.pos.z - b.vel.z * k;
      renderer.addLine3D(v3(tx, ty, tz), b.pos, outerCss, isEnemy ? 5.4 : 5.0, { additive: true, alpha: 0.9 });
      renderer.addLine3D(v3(tx, ty, tz), b.pos, coreCss, isEnemy ? 2.1 : 1.9, { additive: true, alpha: 1 });
      renderer.addSprite({ pos: b.pos, size: isEnemy ? 2.0 : 1.7, texture: tex, alpha: 0.85, additive: true, cullNear: 0.15, depthBias: 0.1 });
    }
  }

  _submitEntities(renderer) {
    if (this.state === 'menu') {
      const mp = this.menuPlayer;
      if (!mp) return;
      const mesh = getPlayerMesh(this.design.airframe, this.design.livery);
      this._submitPlayer(renderer, mp.basis, mesh, { thrust: this.thrust, flash: 0 });
      return;
    }
    if (this.state === 'gameover' && this.result !== 'victory') {
      // 坠毁后不提交本机
      return;
    }
    if (this.player.alive) {
      const mesh = getPlayerMesh(this.design.airframe, this.design.livery);
      const showGear = this.state === 'playing' && this.phase !== 'combat' && this.player.showGear;
      this._submitPlayer(renderer, this.player.basis, mesh, { thrust: this.thrust, gear: showGear, flash: 0 });
    }
    for (let i = 0; i < this.enemies.length; i++) this._submitEnemy(renderer, this.enemies[i]);
    this._submitBullets(renderer, this.playerBullets, false);
    this._submitBullets(renderer, this.enemyBullets, true);
  }

  _updateLockAndOverlays(renderer) {
    const W = renderer.width, H = renderer.height;
    const inp = this.input;
    const rx = W / 2 + inp.nx * W * 0.42;
    const ry = H / 2 + inp.ny * H * 0.42;
    this.aimScreen = { x: rx, y: ry };
    this.lockInfo = null;
    if (this.state !== 'playing' || this.phase !== 'combat') {
      this.lockedEnemy = null;
      return;
    }
    const cam = renderer.cam;
    let best = null, bestDist = 1e9, bestScreen = null, bestThreshold = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      const sp = renderer.projectPoint(e.pos);
      if (!sp) continue;
      const screenR = GAMEPLAY.enemyRadius * sp.scale;
      const threshold = clamp(screenR * 1.75 + 20, 46, 118);
      const dd = Math.hypot(sp.x - rx, sp.y - ry);
      if (dd < threshold && dd < bestDist) {
        best = e; bestDist = dd; bestScreen = sp; bestThreshold = threshold;
      }
    }
    if (best !== this.lockedEnemy) {
      this.lockedEnemy = best;
      if (best) this.audio.sfx('lockOn');
    }
    if (!best) return;

    for (const e of this.enemies) e.locked = (e === best);
    const dist = vDist(this.player.pos, best.pos);
    let tHit = dist / GAMEPLAY.bulletSpeed;
    for (let i = 0; i < 2; i++) {
      const lp = vAddScaled(best.pos, best.vel, tHit);
      tHit = vDist(this.player.pos, lp) / GAMEPLAY.bulletSpeed;
    }
    const leadPos = vAddScaled(best.pos, best.vel, tHit);
    const leadScreen = renderer.projectPoint(leadPos);
    const screenR = GAMEPLAY.enemyRadius * bestScreen.scale;
    this.lockInfo = {
      id: best.id, name: best.name, callsignZh: best.callsignZh, callsignEn: best.callsignEn,
      distance: dist, screen: bestScreen, screenR, threshold: bestThreshold, leadScreen,
      screenDist: bestDist, leadDist: leadScreen ? Math.hypot(leadScreen.x - rx, leadScreen.y - ry) : 1e9,
      partHint: true,
    };

    // 屏幕层锁定框、提前量与屏外敌机指示
    const ctx = renderer.ctx;
    const night = this.world.themeMix > 0.5;
    const accent = night ? [104, 232, 255] : [255, 204, 108];
    const hot = (this.lockInfo.leadDist < 26 || bestDist < 28) ? (night ? [255, 186, 92] : [255, 120, 66]) : accent;
    ctx.save();
    const px = bestScreen.x, py = bestScreen.y;
    const half = clamp(screenR * 1.45 + 9, 17, 200) * (1 + 0.045 * Math.sin(this.rig.time * 7.5));
    ctx.strokeStyle = rgbaCss(hot, 0.95);
    ctx.lineWidth = 2;
    ctx.lineCap = 'square';
    const corner = Math.min(12, half * 0.42);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const c of corners) {
      const cx = px + c[0] * half, cy = py + c[1] * half;
      ctx.beginPath();
      ctx.moveTo(cx - c[0] * corner, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy - c[1] * corner);
      ctx.stroke();
    }
    // 提前量标记
    const ls = leadScreen;
    const leadOn = ls && ls.x > -20 && ls.x < W + 20 && ls.y > -20 && ls.y < H + 20;
    if (leadOn) {
      ctx.strokeStyle = rgbaCss(hot, 0.5);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(ls.x, ls.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const pulse = 1 + 0.12 * Math.sin(this.rig.time * 9);
      const lr = 6.5 * pulse;
      ctx.strokeStyle = rgbaCss(hot, 0.98);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ls.x, ls.y - lr);
      ctx.lineTo(ls.x + lr, ls.y);
      ctx.lineTo(ls.x, ls.y + lr);
      ctx.lineTo(ls.x - lr, ls.y);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = rgbaCss(hot, 0.9);
      ctx.beginPath();
      ctx.arc(ls.x, ls.y, 1.6, 0, TAU);
      ctx.fill();
      if (Math.hypot(ls.x - px, ls.y - py) > 22) {
        ctx.font = '600 11px "Barlow Condensed", "Arial Narrow", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = rgbaCss(hot, 0.95);
        ctx.fillText('LEAD', ls.x + 9, ls.y - 1);
      }
    }
    // 屏外敌机方向与距离；未锁定时用主题色高亮最近敌机的引导箭头
    let guideEnemy = best;
    if (!guideEnemy) {
      let nearestD2 = Infinity;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.alive) continue;
        const ddx = e.pos.x - this.player.pos.x, ddy = e.pos.y - this.player.pos.y, ddz = e.pos.z - this.player.pos.z;
        const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
        if (d2 < nearestD2) { nearestD2 = d2; guideEnemy = e; }
      }
    }
    const rxE = W * 0.42, ryE = H * 0.37;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive || e === best) continue;
      const cp = renderer.toCamera(e.pos);
      const sp = cp.z > 0.5 ? renderer.projectCam(cp) : null;
      const inside = sp && sp.x > 34 && sp.x < W - 34 && sp.y > 34 && sp.y < H - 34;
      if (inside) continue;
      let dx, dy;
      if (cp.z > 0.9 && sp) { dx = sp.x - W / 2; dy = sp.y - H / 2; }
      else { dx = cp.x; dy = -cp.y; }
      const l = Math.hypot(dx, dy);
      if (l < 0.001) { dx = 0; dy = 1; } else { dx /= l; dy /= l; }
      const k = 1 / Math.sqrt((dx / rxE) * (dx / rxE) + (dy / ryE) * (dy / ryE));
      const ax = W / 2 + dx * k, ay = H / 2 + dy * k;
      const isGuide = e === guideEnemy;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = isGuide ? rgbaCss(accent, 0.96) : rgbaCss(night ? [255, 108, 84] : [255, 120, 78], 0.9);
      const as = isGuide ? 1.28 : 1;
      ctx.beginPath();
      ctx.moveTo(11 * as, 0); ctx.lineTo(-5 * as, -6 * as); ctx.lineTo(-5 * as, 6 * as); ctx.closePath();
      ctx.fill();
      if (isGuide) {
        ctx.strokeStyle = rgbaCss(accent, 0.55);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, 17 + 2 * Math.sin(this.rig.time * 6), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      const distE = vDist(this.player.pos, e.pos);
      ctx.font = isGuide ? '700 13px "Barlow Condensed", "Arial Narrow", sans-serif' : '600 12px "Barlow Condensed", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isGuide ? rgbaCss(accent, 0.98) : rgbaCss(night ? [255, 156, 128] : [255, 226, 200], 0.9);
      ctx.fillText((isGuide ? '引导 ' : '') + Math.round(distE) + 'm', ax - dx * (isGuide ? 32 : 24), ay - dy * (isGuide ? 32 : 24));
    }
    ctx.restore();
  }

  _renderCloudVeil(renderer, pal, density) {
    const ctx = renderer.ctx;
    const W = renderer.width, H = renderer.height;
    ctx.save();
    ctx.fillStyle = rgbaCss(pal.cloudBlank, clamp01(density * 0.9));
    ctx.fillRect(0, 0, W, H);
    if (density > 0.22) {
      const t = this.rig.time;
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 6; i++) {
        const speed = 0.05 + i * 0.013;
        const x = (((t * speed * (i % 2 ? 1 : -1) + i * 0.23) % 1.5 + 1.5) % 1.5 - 0.25) * W;
        const y = H * (0.14 + i * 0.15) + Math.sin(t * 0.7 + i * 1.9) * H * 0.05;
        const rx = W * (0.3 + (i % 3) * 0.07), ry = H * (0.2 + (i % 2) * 0.06);
        const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
        const lit = i % 2 === 0 ? pal.cloudLit : pal.cloudBlank;
        g.addColorStop(0, rgbaCss(lit, density * 0.34));
        g.addColorStop(0.55, rgbaCss(lit, density * 0.16));
        g.addColorStop(1, rgbaCss(lit, 0));
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ry / rx);
        ctx.translate(-x, -y);
        ctx.fillStyle = g;
        ctx.fillRect(x - rx, y - rx, rx * 2, rx * 2);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /* ── 调试 / 自动化测试辅助接口（不影响正常玩法） ──────────────────────── */
  debugSkipIntro() {
    if (this.state !== 'playing') return false;
    if (this.phase === 'combat') return true;
    this.introTime = INTRO.combatStart;
    this._enterCombat();
    this.updateCamera(0);
    return true;
  }

  debugAddTarget(opts) {
    const o = opts || {};
    const p = this.player;
    const basePos = o.pos ? vClone(o.pos) : v3(p.pos.x + (o.dx || 0), p.pos.y + (o.dy || 0), p.pos.z + (o.dz === undefined ? 80 : o.dz));
    const cs = o.cs || { zh: '靶机', en: 'DRONE' };
    const e = this._makeEnemy({
      id: o.id, pos: basePos,
      yaw: o.yaw === undefined ? Math.PI : o.yaw,
      pitch: o.pitch || 0,
      speed: o.speed === undefined ? 0 : o.speed,
      hp: o.hp === undefined ? 2 : o.hp,
      dummy: o.dummy === undefined ? true : !!o.dummy,
      variant: o.variant || 0,
      cs,
      turnRate: o.turnRate || 0.9,
      orbitDir: o.orbitDir || 1,
      phase: o.phase === undefined ? 0 : o.phase,
    });
    e.debug = true;
    e.fireTimer = 9999;
    this.enemies.push(e);
    return e;
  }

  debugClearEnemies() {
    const n = this.enemies.length;
    this.enemies.length = 0;
    this.enemyBullets.length = 0;
    this.lockedEnemy = null;
    this.lockInfo = null;
    this.incomingFiring = false;
    return n;
  }

  debugSetSpawns(count) {
    this.spawnedCount = clamp(Number(count) || 0, 0, this.enemiesTotal);
    return this.spawnedCount;
  }

  debugAimAtEnemy(idOrIndex) {
    let e = null;
    if (typeof idOrIndex === 'string') e = this.enemies.find((x) => x.id === idOrIndex) || null;
    if (!e && typeof idOrIndex === 'number') e = this.enemies[idOrIndex] || null;
    if (!e) e = this.enemies[0] || null;
    if (!e) return null;
    const r = this.renderer;
    if (!r.cam) return null;
    const sp = r.projectPoint(e.pos);
    if (!sp) return null;
    const W = r.width, H = r.height;
    const nx = clamp((sp.x - W / 2) / (W * 0.42), -1, 1);
    const ny = clamp((sp.y - H / 2) / (H * 0.42), -1, 1);
    this.input.mouseNx = nx; this.input.mouseNy = ny;
    this.input.nx = nx; this.input.ny = ny; this.input.usingKeys = false;
    return { nx, ny, screen: { x: sp.x, y: sp.y }, id: e.id };
  }

  debugSpawnEnemyBullet(opts) {
    const o = opts || {};
    const p = this.player;
    const start = o.pos ? vClone(o.pos) : v3(p.pos.x, p.pos.y, p.pos.z + 16);
    const vel = o.vel ? vClone(o.vel) : v3(0, 0, -240);
    const b = {
      pos: vClone(start), prev: vClone(start), vel,
      life: o.life || 2, from: 'enemy', forcedPart: o.forcedPart || null,
    };
    this.enemyBullets.push(b);
    return b;
  }

  debugSetScore(v) {
    this.score = clamp(Math.round(Number(v) || 0), 0, START_SCORE);
    this._lastDebugScore = this.score;
    return this.score;
  }

  debugForceVictory() {
    if (this.state !== 'playing' || this.phase !== 'combat') return null;
    this.spawnedCount = this.enemiesTotal;
    this.enemies.length = 0;
    this.enemyBullets.length = 0;
    this.playerBullets.length = 0;
    this.incomingFiring = false;
    // 模拟“全部敌机均已被击落”的完整战果，保证调试生成的战绩数据自洽
    this.kills = this.enemiesTotal;
    this.hits = Math.max(this.hits, this.kills);
    this.shots = Math.max(this.shots, this.hits);
    return this.finishRun('victory', null);
  }

  debugAdvance(seconds) {
    let left = clamp(Number(seconds) || 0, 0, 30);
    let n = 0;
    while (left > 1e-6 && n < 2400 && this.state === 'playing') {
      const dt = Math.min(1 / 60, left);
      this.frame(dt);
      left -= dt; n++;
    }
    if (this.state === 'playing' || this.state === 'paused') this.updateCamera(0);
    return n;
  }

  _updateAmbientAudio() {
    let engine = 0, engineFreq = 62, wind = 0.1;
    const cloud = this.cloudDensity || 0;
    if (this.state === 'menu') {
      engine = 0.065; engineFreq = 48; wind = 0.09;
    } else if (this.state === 'playing') {
      if (this.phase === 'carrier') {
        const u = clamp01(this.introTime / INTRO.rollEnd);
        engine = 0.16 + 0.3 * u; engineFreq = 44 + 34 * u; wind = 0.12 + 0.1 * u;
      } else if (this.phase === 'climb') {
        engine = 0.24; engineFreq = 74; wind = 0.16;
      } else if (this.phase === 'clouds') {
        engine = 0.2; engineFreq = 68; wind = 0.2;
      } else {
        engine = 0.18 + 0.05 * Math.abs(this.input.nx || 0);
        engineFreq = 64 + 16 * Math.abs(this.input.nx || 0);
        wind = 0.16;
      }
    } else if (this.state === 'paused') {
      engine = 0; wind = 0.025;
    } else if (this.state === 'gameover') {
      engine = this.result === 'victory' ? 0.1 : 0;
      engineFreq = 52; wind = 0.07;
    }
    this.audio.updateAmbient({ engine, engineFreq, wind, cloud, theme: this.theme });
  }
}

function makeLookAtCamera(pos, target, roll, fov, offsetX, offsetY) {
  const forward = vNorm(vSub(target, pos));
  let right = vCross(v3(0, 1, 0), forward);
  if (vLen(right) < 1e-4) right = v3(1, 0, 0); else right = vNorm(right);
  let up = vNorm(vCross(forward, right));
  if (roll) {
    const c = Math.cos(roll), s = Math.sin(roll);
    const r2 = vAdd(vScale(right, c), vScale(up, -s));
    const u2 = vAdd(vScale(up, c), vScale(right, s));
    right = r2; up = u2;
  }
  return {
    pos: vClone(pos), right, up, forward, fov, offsetX: offsetX || 0, offsetY: offsetY || 0,
    yaw: Math.atan2(forward.x, forward.z), pitch: Math.asin(clamp(forward.y, -1, 1)),
  };
}

  /* ───────────── 65-share.js ───────────── */
/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 战绩文案与 1080×1440 战报海报
   支持「本局战报」与「生涯档案」两种分享范围；海报完全由 Canvas 2D 实时绘制，
   随昼夜主题换色，不依赖任何外部图片、字体文件或网络请求。
   ========================================================================== */

const SHARE_FONT_CN = '"Smiley Sans", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
const SHARE_FONT_NUM = '"Barlow Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';

function shareDateCompact(ts) {
  const d = new Date(ts || Date.now());
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
}

function buildShareText(payload) {
  const p = payload || {};
  const url = p.url || SITE_URL;
  if (p.mode === 'career') {
    const s = p.stats || { missions: 0, totalKills: 0, totalHits: 0, hitRate: 0, victories: 0, winRate: 0, bestKills: 0, bestRecord: null };
    const lines = [];
    lines.push('【苍穹铸翼 · SKYFORGE】我的航迹档案');
    lines.push(`出航 ${s.missions} 次 · 累计击落 ${s.totalKills} 架 · 累计命中 ${s.totalHits} 次 · 命中率 ${s.hitRate}%`);
    lines.push(`任务完成 ${s.victories} 次（${s.winRate}%） · 单局最佳击落 ${s.bestKills} 架`);
    if (s.bestRecord) {
      const b = s.bestRecord;
      const meta = resultMeta(b.result, b.part);
      lines.push(`最佳单局：${DIFFICULTIES[b.difficulty].name}难度 · ${formatDate(b.date)} · ${meta.title} · 分数 ${b.score} / 命中 ${b.hits} / 击落 ${b.kills}`);
    }
    const recent = (p.recent || []).slice(0, 5);
    if (recent.length) {
      lines.push('最近战绩：');
      recent.forEach((r, i) => {
        const meta = resultMeta(r.result, r.part);
        lines.push(`${i + 1}. ${formatDate(r.date)} ${DIFFICULTIES[r.difficulty].name}难度 · ${meta.title} · 分数 ${r.score} · 命中 ${r.hits} · 击落 ${r.kills}/${r.enemyTotal}`);
      });
    } else {
      lines.push('暂无出航记录，等你来设计第一架战机。');
    }
    lines.push(`设计你的战机，云上一决高下：${url}`);
    return lines.join('\n');
  }

  const rec = p.record || {};
  const meta = resultMeta(rec.result, rec.part);
  const diff = DIFFICULTIES[rec.difficulty] || DIFFICULTIES.medium;
  const af = AIRFRAMES[rec.airframe] || AIRFRAMES.falcon;
  const s = p.stats;
  const lines = [];
  lines.push(`【苍穹铸翼 · SKYFORGE】${diff.name}难度 · ${meta.title}`);
  lines.push(`最终分数 ${rec.score} · 命中 ${rec.hits} 次 · 击落 ${rec.kills}/${rec.enemyTotal} 架 · 用时 ${formatDuration(rec.duration)} · 座机 ${af.name} ${af.en}`);
  lines.push(`结局：${meta.desc}`);
  const extra = [];
  if (p.rank) extra.push(`本地排行榜第 ${p.rank} 名`);
  if (p.newRecord) extra.push('刷新个人最佳战绩');
  if (extra.length) lines.push(extra.join(' · '));
  if (s && s.missions) {
    lines.push(`生涯累计：出航 ${s.missions} 次 · 累计击落 ${s.totalKills} 架 · 累计命中 ${s.totalHits} 次 · 命中率 ${s.hitRate}%`);
  }
  lines.push(`设计你的战机，云上一决高下：${url}`);
  return lines.join('\n');
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function shareTheme(theme) {
  if (theme === 'night') {
    return {
      bg0: '#020617', bg1: '#07162f', bg2: '#0a2142',
      ink: '#e9f6ff', dim: 'rgba(190,224,248,0.68)', faint: 'rgba(160,210,255,0.12)',
      accent: '#55e3ff', accent2: '#ffbf5e', gold: '#ffd166', danger: '#ff7c66', ok: '#7ff0b2',
      panel: 'rgba(120,195,255,0.075)', line: 'rgba(140,210,255,0.2)', dark: '#031024',
      sceneFade: 'rgba(2,8,23,',
    };
  }
  return {
    bg0: '#061626', bg1: '#0b2942', bg2: '#123b58',
    ink: '#f8f1e2', dim: 'rgba(240,228,208,0.72)', faint: 'rgba(255,240,215,0.11)',
    accent: '#ff7b36', accent2: '#7ee3ff', gold: '#ffd166', danger: '#ff7b66', ok: '#8ff0b4',
    panel: 'rgba(255,246,232,0.075)', line: 'rgba(255,240,218,0.2)', dark: '#081d31',
    sceneFade: 'rgba(6,22,38,',
  };
}

function drawJetEmblem(ctx, cx, cy, s, color, accent) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // 机翼与尾翼剪影
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -138);
  ctx.lineTo(16, -78);
  ctx.lineTo(26, -22);
  ctx.lineTo(146, 46);
  ctx.lineTo(150, 68);
  ctx.lineTo(30, 34);
  ctx.lineTo(22, 96);
  ctx.lineTo(62, 126);
  ctx.lineTo(60, 142);
  ctx.lineTo(0, 122);
  ctx.lineTo(-60, 142);
  ctx.lineTo(-62, 126);
  ctx.lineTo(-22, 96);
  ctx.lineTo(-30, 34);
  ctx.lineTo(-150, 68);
  ctx.lineTo(-146, 46);
  ctx.lineTo(-26, -22);
  ctx.lineTo(-16, -78);
  ctx.closePath();
  ctx.fill();
  // 座舱
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.ellipse(0, -44, 9, 30, 0, 0, TAU);
  ctx.fill();
  // 尾焰
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(-12, 126); ctx.lineTo(0, 180); ctx.lineTo(12, 126); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSharePill(ctx, text, x, y, opt) {
  const o = opt || {};
  const size = o.size || 30;
  ctx.save();
  ctx.font = o.font || `600 ${size}px ${SHARE_FONT_CN}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const tw = ctx.measureText(text).width;
  const padX = o.padX === undefined ? 22 : o.padX;
  const h = o.h || 52;
  const w = tw + padX * 2;
  rr(ctx, x, y, w, h, o.radius === undefined ? h / 2 : o.radius);
  ctx.fillStyle = o.bg || 'rgba(255,255,255,0.12)';
  ctx.fill();
  if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.fillStyle = o.fg || '#ffffff';
  ctx.fillText(text, x + padX, y + h / 2 + 2);
  ctx.restore();
  return w;
}

function drawStatCell(ctx, x, y, w, label, value, sub, th, valueColor) {
  ctx.save();
  rr(ctx, x, y, w, 104, 14);
  ctx.fillStyle = th.panel;
  ctx.fill();
  ctx.strokeStyle = th.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = th.dim;
  ctx.font = `400 25px ${SHARE_FONT_CN}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, x + 22, y + 38);
  ctx.fillStyle = valueColor || th.ink;
  ctx.font = `700 54px ${SHARE_FONT_NUM}`;
  ctx.fillText(String(value), x + 22, y + 88);
  if (sub) {
    ctx.font = `500 24px ${SHARE_FONT_NUM}`;
    ctx.fillStyle = th.dim;
    ctx.textAlign = 'right';
    ctx.fillText(String(sub), x + w - 20, y + 86);
  }
  ctx.restore();
}

function renderShareCard(ctx, payload, scene) {
  const W = SHARE_CARD.width, H = SHARE_CARD.height;
  const p = payload || {};
  const th = shareTheme(p.theme);
  const isCareer = p.mode === 'career';
  const rec = p.record || {};
  const stats = p.stats || { missions: 0, totalKills: 0, totalHits: 0, hitRate: 0, victories: 0, winRate: 0, bestKills: 0, bestRecord: null };
  const meta = isCareer
    ? { title: '航迹档案', en: 'PILOT DOSSIER', desc: '每一次出航，都刻在云层之上。', tone: 'career' }
    : resultMeta(rec.result, rec.part);
  const diff = !isCareer ? (DIFFICULTIES[rec.difficulty] || DIFFICULTIES.medium) : null;
  const af = !isCareer ? (AIRFRAMES[rec.airframe] || AIRFRAMES.falcon) : null;
  const dateTs = isCareer ? Date.now() : (rec.date || Date.now());

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // 背景
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, th.bg0);
  bg.addColorStop(0.52, th.bg1);
  bg.addColorStop(1, th.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 装饰网格与斜向光带
  ctx.save();
  ctx.strokeStyle = th.faint;
  ctx.lineWidth = 1.5;
  for (let x = -H; x < W + H; x += 92) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 320, H); ctx.stroke();
  }
  ctx.restore();
  const glow = ctx.createRadialGradient(820, 300, 20, 820, 300, 560);
  glow.addColorStop(0, p.theme === 'night' ? 'rgba(85,227,255,0.2)' : 'rgba(255,150,80,0.2)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, 760);

  // 顶部画面：本局场景截图，或生涯档案的雷达与战机徽记
  const heroH = 612;
  if (!isCareer && scene && scene.width > 0 && scene.height > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, heroH);
    ctx.clip();
    const scale = Math.max(W / scene.width, heroH / scene.height);
    const dw = scene.width * scale, dh = scene.height * scale;
    ctx.drawImage(scene, (W - dw) / 2, (heroH - dh) / 2, dw, dh);
    const fade = ctx.createLinearGradient(0, 0, 0, heroH);
    fade.addColorStop(0, th.sceneFade + '0.72)');
    fade.addColorStop(0.28, th.sceneFade + '0.08)');
    fade.addColorStop(0.62, th.sceneFade + '0.42)');
    fade.addColorStop(1, th.sceneFade + '1)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, heroH);
    ctx.restore();
  } else {
    // 生涯 / 兜底画面：雷达同心环与战机剪影
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, heroH);
    ctx.clip();
    const rcx = 800, rcy = 300;
    ctx.strokeStyle = th.line;
    ctx.lineWidth = 2;
    for (let r = 90; r <= 360; r += 68) {
      ctx.beginPath(); ctx.arc(rcx, rcy, r, 0, TAU); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(rcx - 380, rcy); ctx.lineTo(rcx + 380, rcy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rcx, rcy - 380); ctx.lineTo(rcx, rcy + 380); ctx.stroke();
    ctx.strokeStyle = th.accent;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(rcx, rcy, 252, -0.9, 0.75); ctx.stroke();
    ctx.globalAlpha = 0.28;
    drawJetEmblem(ctx, rcx, rcy + 4, 1.55, th.ink, th.accent);
    ctx.globalAlpha = 1;
    const fade = ctx.createLinearGradient(0, 300, 0, heroH);
    fade.addColorStop(0, th.sceneFade + '0)');
    fade.addColorStop(1, th.sceneFade + '1)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 300, W, heroH - 300);
    ctx.restore();
  }

  // 顶部品牌与标签
  const mint = p.theme === 'night' ? '#031024' : '#081d31';
  ctx.save();
  ctx.fillStyle = th.accent;
  ctx.beginPath();
  ctx.moveTo(62, 84); ctx.lineTo(96, 62); ctx.lineTo(86, 88); ctx.lineTo(102, 86); ctx.lineTo(62, 114); ctx.lineTo(72, 90); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = th.ink;
  ctx.font = `400 46px ${SHARE_FONT_CN}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('苍穹铸翼', 116, 82);
  ctx.font = `600 24px ${SHARE_FONT_NUM}`;
  ctx.fillStyle = th.accent2;
  ctx.fillText('S K Y F O R G E', 118, 116);

  const tagText = isCareer ? 'CAREER · 生涯档案' : `${diff.en} · ${diff.name}难度 · ${af.code}`;
  ctx.font = `600 30px ${SHARE_FONT_NUM}`;
  const tagW = ctx.measureText(tagText).width + 46;
  drawSharePill(ctx, tagText, W - 60 - tagW, 66, {
    size: 32, font: `600 30px ${SHARE_FONT_NUM}`, bg: 'rgba(4,12,24,0.55)', fg: th.ink,
    stroke: th.line, h: 58, padX: 23,
  });
  ctx.restore();

  // 标题区
  const titleTop = 486;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = th.accent;
  ctx.font = `600 30px ${SHARE_FONT_NUM}`;
  ctx.fillText(isCareer ? 'FLIGHT LOG · 飞行档案' : 'COMBAT REPORT · 空战战报', 64, titleTop);
  ctx.fillStyle = th.ink;
  ctx.font = `400 88px ${SHARE_FONT_CN}`;
  ctx.fillText(meta.title, 60, titleTop + 96);
  ctx.fillStyle = th.dim;
  ctx.font = `400 32px ${SHARE_FONT_CN}`;
  ctx.fillText(isCareer ? meta.desc : `${meta.desc}`, 64, titleTop + 148);

  // 大号主数据
  const mainTop = 700;
  const bigValue = isCareer ? String(stats.totalKills) : String(rec.score);
  const bigLabel = isCareer ? '累计击落 / TOTAL KILLS' : '最终分数 / HULL SCORE';
  ctx.fillStyle = th.dim;
  ctx.font = `400 30px ${SHARE_FONT_CN}`;
  ctx.fillText(bigLabel, 66, mainTop + 26);
  ctx.fillStyle = isCareer ? th.accent : th.ink;
  ctx.font = `italic 800 196px ${SHARE_FONT_NUM}`;
  ctx.fillText(bigValue, 56, mainTop + 200);
  const numW = ctx.measureText(bigValue).width;
  // 副标题：座机 / 难度或档案周期
  ctx.fillStyle = th.dim;
  ctx.font = `400 30px ${SHARE_FONT_CN}`;
  if (isCareer) {
    ctx.fillText(`共 ${stats.missions} 次出航 · 完成 ${stats.victories} 次任务`, 68 + numW + 14, mainTop + 176);
  } else {
    ctx.fillText(`${af.name} ${af.en} · ${af.role}`, 68 + numW + 14, mainTop + 172);
  }
  // 标签
  let badgeX = 68 + numW + 14;
  const badgeY = mainTop + 44;
  if (!isCareer) {
    if (p.newRecord) badgeX += drawSharePill(ctx, '新纪录', badgeX, badgeY, { size: 28, bg: th.gold, fg: mint, h: 50, padX: 20 }) + 12;
    if (p.rank) badgeX += drawSharePill(ctx, `本地第 ${p.rank} 名`, badgeX, badgeY, { size: 28, bg: 'transparent', fg: th.accent2, stroke: th.accent2, h: 50, padX: 20 }) + 12;
    if (p.rank && p.rank <= 3) badgeX += drawSharePill(ctx, 'TOP 3', badgeX, badgeY, { size: 26, font: `700 26px ${SHARE_FONT_NUM}`, bg: th.accent, fg: mint, h: 50, padX: 16 }) + 12;
  } else {
    badgeX += drawSharePill(ctx, `胜率 ${stats.winRate}%`, badgeX, badgeY, { size: 28, bg: th.accent, fg: mint, h: 50, padX: 20 }) + 12;
    if (stats.bestKills > 0) badgeX += drawSharePill(ctx, `单局最佳 ${stats.bestKills} 架`, badgeX, badgeY, { size: 28, bg: 'transparent', fg: th.accent2, stroke: th.accent2, h: 50, padX: 20 });
  }
  ctx.restore();

  // 六项统计
  const gridY = 924;
  const cellW = (W - 128 - 36) / 3;
  if (!isCareer) {
    const acc = rec.accuracy !== undefined ? rec.accuracy : (rec.shots > 0 ? Math.round(rec.hits / rec.shots * 100) : 0);
    drawStatCell(ctx, 64, gridY, cellW, '命中次数', rec.hits, 'HITS', th);
    drawStatCell(ctx, 64 + (cellW + 18), gridY, cellW, '击落敌机', `${rec.kills}/${rec.enemyTotal}`, 'KILLS', th, th.accent);
    drawStatCell(ctx, 64 + (cellW + 18) * 2, gridY, cellW, '命中率', `${acc}%`, 'ACC', th);
    drawStatCell(ctx, 64, gridY + 122, cellW, '战斗用时', formatDuration(rec.duration), 'TIME', th);
    drawStatCell(ctx, 64 + (cellW + 18), gridY + 122, cellW, '座机设计', af.name, af.en, th);
    drawStatCell(ctx, 64 + (cellW + 18) * 2, gridY + 122, cellW, '历史出航', `${stats.missions} 次`, 'SORTIES', th);
  } else {
    drawStatCell(ctx, 64, gridY, cellW, '出航次数', stats.missions, 'SORTIES', th);
    drawStatCell(ctx, 64 + (cellW + 18), gridY, cellW, '累计命中', stats.totalHits, 'HITS', th);
    drawStatCell(ctx, 64 + (cellW + 18) * 2, gridY, cellW, '命中率', `${stats.hitRate}%`, 'ACC', th, th.accent);
    drawStatCell(ctx, 64, gridY + 122, cellW, '任务完成', stats.victories, 'WINS', th, th.ok);
    drawStatCell(ctx, 64 + (cellW + 18), gridY + 122, cellW, '最佳击落', stats.bestKills, 'BEST', th);
    drawStatCell(ctx, 64 + (cellW + 18) * 2, gridY + 122, cellW, '胜率', `${stats.winRate}%`, 'RATE', th);
  }

  // 下部信息面板
  const panelY = 1186;
  const panelH = 148;
  ctx.save();
  rr(ctx, 64, panelY, W - 128, panelH, 16);
  ctx.fillStyle = th.panel;
  ctx.fill();
  ctx.strokeStyle = th.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (!isCareer) {
    ctx.fillStyle = th.accent;
    ctx.font = `600 25px ${SHARE_FONT_NUM}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('CAREER LOG · 生涯战绩累计', 88, panelY + 40);
    const items = [
      ['累计出航', `${stats.missions} 次`],
      ['累计击落', `${stats.totalKills} 架`],
      ['累计命中', `${stats.totalHits} 次`],
      ['命中率', `${stats.hitRate}%`],
    ];
    items.forEach((it, i) => {
      const ix = 88 + i * 226;
      ctx.fillStyle = th.dim;
      ctx.font = `400 24px ${SHARE_FONT_CN}`;
      ctx.fillText(it[0], ix, panelY + 82);
      ctx.fillStyle = th.ink;
      ctx.font = `700 42px ${SHARE_FONT_NUM}`;
      ctx.fillText(it[1], ix, panelY + 126);
    });
  } else {
    const recent = (p.recent || []).slice(0, 3);
    ctx.fillStyle = th.accent;
    ctx.font = `600 25px ${SHARE_FONT_NUM}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('RECENT SORTIES · 最近出航', 88, panelY + 38);
    if (!recent.length) {
      ctx.fillStyle = th.dim;
      ctx.font = `400 30px ${SHARE_FONT_CN}`;
      ctx.fillText('暂无出航记录', 88, panelY + 94);
    } else {
      recent.forEach((r, i) => {
        const ry = panelY + 76 + i * 28;
        const dm = resultMeta(r.result, r.part);
        ctx.font = `500 25px ${SHARE_FONT_NUM}`;
        ctx.fillStyle = th.dim;
        ctx.fillText(`${i + 1}. ${formatDate(r.date)}  ${DIFFICULTIES[r.difficulty].name}`, 88, ry);
        ctx.fillStyle = th.ink;
        ctx.font = `400 24px ${SHARE_FONT_CN}`;
        ctx.fillText(`${dm.title} · 分数 ${r.score} · 命中 ${r.hits} · 击落 ${r.kills}/${r.enemyTotal}`, 430, ry);
      });
    }
  }
  ctx.restore();

  // 页脚
  ctx.save();
  ctx.strokeStyle = th.line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(64, 1364);
  ctx.lineTo(W - 64, 1364);
  ctx.stroke();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = th.dim;
  ctx.font = `600 28px ${SHARE_FONT_NUM}`;
  ctx.fillText(`SKYFORGE · ${formatDate(dateTs)}`, 64, 1404);
  ctx.textAlign = 'right';
  ctx.fillStyle = th.accent2;
  ctx.fillText('github.com/flyfox-game/plane', W - 64, 1404);
  ctx.restore();

  ctx.restore();
}

  /* ───────────── 70-ui.js ───────────── */
/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 界面层
   DOM 缓存、HUD 同步、主菜单 / 机库设计、输入映射（键鼠 / 触屏）、
   暂停与结算、航迹档案（统计 / 排行榜 / 清空）、战绩分享弹层与文件导出。
   ========================================================================== */

function escHtml(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const PHASE_LABELS = {
  carrier: '航母起飞',
  climb: '爬升入云',
  clouds: '穿越云层',
  combat: '云上格斗',
  victory: '空域肃清',
};

class UI {
  constructor(game) {
    this.game = game;
    this.el = {};
    this.last = {};
    this._lastState = null;
    this._lastAimX = null; this._lastAimY = null;
    this._aimPointerId = null;
    this.alertTimer = 0;
    this.toastTimer = 0;
    this.clearConfirmTimer = 0;
    this.clearConfirmArmed = false;
    this.history = { open: false, returnFocus: null };
    this.help = { open: false, returnFocus: null };
    this.share = {
      open: false, scope: 'run', payload: null, scene: null, blob: null, blobReq: 0,
      opening: false, text: '', returnFocus: null, token: 0,
    };
    this._cacheEls();
    this._buildLiveryButtons();
    this._bind();
    this._applyTheme(this.game.theme);
    this._updateSoundUI();
    this.refreshMenu();
    this._syncState(true);
    this.game.emit = (evt) => this.handleEvent(evt);
  }

  _cacheEls() {
    const ids = [
      'app', 'scene', 'speedLines', 'hitFlash', 'damageFlash', 'floatLayer', 'reticle', 'reticleLabel',
      'scoreValue', 'scoreDelta', 'scorePips', 'hudScore', 'hudDifficulty', 'hitsValue', 'killsValue',
      'phaseLabel', 'enemyLeft', 'enemyTotalLabel', 'enemyPips', 'speedValue', 'altValue', 'headingValue',
      'hudDesign', 'lockState', 'lockDistance', 'aimDot', 'incomingWarn', 'alert', 'touchFire',
      'hudRadar', 'radarCanvas', 'radarRange', 'radarContacts', 'radarGuide', 'radarBearing',
      'findBtn', 'findBtnLabel', 'cobraBtn', 'cobraBtnLabel', 'touchCobra', 'touchCobraLabel',
      'screenMenu', 'menuHistoryBtn', 'menuHelpBtn', 'menuRecordHint', 'airframeList', 'designCode', 'liveryList',
      'liveryName', 'diffList', 'startBtn', 'screenPause', 'pauseScore', 'pauseHits', 'pauseKills',
      'pauseEnemies', 'resumeBtn', 'pauseRestartBtn', 'pauseHistoryBtn', 'pauseMenuBtn',
      'screenOver', 'overTag', 'overTitle', 'overDesc', 'overBadges', 'overScore', 'overHits', 'overKills',
      'overTime', 'overAcc', 'overDiff', 'overDesign', 'restartBtn', 'shareRunBtn', 'overHistoryBtn', 'overMenuBtn',
      'screenHistory', 'historyCloseBtn', 'historySummary', 'historyBoard', 'historyList', 'historyCountLabel',
      'shareCareerBtn', 'historyClearBtn', 'historyDoneBtn', 'screenShare', 'shareCloseBtn', 'shareCanvas',
      'shareScopeRun', 'shareScopeCareer', 'shareDesc', 'shareText', 'shareSaveBtn', 'shareCopyBtn', 'shareNativeBtn',
      'screenHelp', 'helpCloseBtn', 'helpDoneBtn',
      'toast', 'audioHint', 'themeDay', 'themeNight', 'soundBtn', 'soundLabel', 'pauseBtn', 'pauseLabel',
      'historyBtn', 'helpBtn', 'githubLink',
    ];
    for (const id of ids) this.el[id] = document.getElementById(id);
    this.el.metaTheme = document.querySelector('meta[name="theme-color"]');
    this.el.airframeCards = Array.from(document.querySelectorAll('.airframe-card'));
    this.el.diffCards = Array.from(document.querySelectorAll('.diff-card'));
    this.el.backdrops = Array.from(document.querySelectorAll('.modal-backdrop'));
  }

  _buildLiveryButtons() {
    const wrap = this.el.liveryList;
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const id of LIVERY_ORDER) {
      const l = LIVERIES[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'livery-swatch';
      btn.dataset.livery = id;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'false');
      btn.title = `${l.name} ${l.en}`;
      btn.innerHTML = `<span class="livery-dots" aria-hidden="true"><i style="background:${l.primary}"></i><i style="background:${l.secondary}"></i><i style="background:${l.accent}"></i></span><span class="livery-swatch__name">${escHtml(l.name)}<em>${escHtml(l.en)}</em></span>`;
      wrap.appendChild(btn);
    }
  }

  _bind() {
    const g = this.game;
    // 任意首次交互解锁 Web Audio 并启动背景音乐
    this._firstGesture = () => this.unlockAudio();
    window.addEventListener('pointerdown', this._firstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', this._firstGesture, { capture: true });
    window.addEventListener('touchstart', this._firstGesture, { capture: true, passive: true });

    // 顶栏
    this.el.themeDay.addEventListener('click', () => this._onThemeClick('day'));
    this.el.themeNight.addEventListener('click', () => this._onThemeClick('night'));
    this.el.soundBtn.addEventListener('click', () => this.toggleMute());
    this.el.pauseBtn.addEventListener('click', () => { this.unlockAudio(); g.togglePause(); this._syncState(true); });
    this.el.historyBtn.addEventListener('click', () => { this.unlockAudio(); if (!this.share.open) this.openHistory(); });
    this.el.helpBtn.addEventListener('click', () => { this.unlockAudio(); this.toggleHelp(); });
    this.el.audioHint.addEventListener('click', () => { this.unlockAudio(); g.audio.sfx('select'); });
    this.el.findBtn.addEventListener('click', (e) => {
      this.unlockAudio();
      if (g.state === 'playing' && g.phase === 'combat') {
        g.toggleFindAssist();
        try { e.currentTarget.blur(); } catch (err) { /* 忽略 */ }
      } else if (g.state === 'playing') {
        this.showAlert('一键寻敌将在穿出云层发现敌机后可用', 'info', 1700);
      }
    });
    // 眼镜蛇机动：HUD 按钮与触屏按钮
    this.el.cobraBtn.addEventListener('click', (e) => {
      this.unlockAudio();
      this._tryCobra();
      try { e.currentTarget.blur(); } catch (err) { /* 忽略 */ }
    });
    this.el.touchCobra.addEventListener('pointerdown', (e) => {
      this.unlockAudio();
      if (e.preventDefault) e.preventDefault();
      this._tryCobra();
    });
    // 鼠标点击弹层按钮时清除键盘焦点标记，改用原生聚焦
    for (const sel of ['screenOver', 'screenPause']) {
      this.el[sel].addEventListener('pointerdown', (e) => {
        if (e.target && e.target.closest && e.target.closest('.btn')) this._clearBtnFocus(this.el[sel]);
      });
    }

    // 主菜单
    this.el.startBtn.addEventListener('click', () => { this.unlockAudio(); this.startRun(); });
    this.el.menuHistoryBtn.addEventListener('click', () => { this.unlockAudio(); this.openHistory(); });
    this.el.menuHelpBtn.addEventListener('click', () => { this.unlockAudio(); this.openHelp(); });
    this.el.airframeList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-airframe]');
      if (btn) { this.unlockAudio(); this.selectAirframe(btn.dataset.airframe); }
    });
    this.el.liveryList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-livery]');
      if (btn) { this.unlockAudio(); this.selectLivery(btn.dataset.livery); }
    });
    this.el.diffList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-difficulty]');
      if (btn) { this.unlockAudio(); this.selectDifficulty(btn.dataset.difficulty); }
    });

    // 暂停 / 结算
    this.el.resumeBtn.addEventListener('click', () => { g.resume(); this._syncState(true); this._blurActive(); });
    this.el.pauseRestartBtn.addEventListener('click', () => { this.startRun(); });
    this.el.pauseHistoryBtn.addEventListener('click', () => { this.openHistory(); });
    this.el.pauseMenuBtn.addEventListener('click', () => { g.toMenu(); this._syncState(true); });
    this.el.restartBtn.addEventListener('click', () => { this.startRun(); });
    this.el.shareRunBtn.addEventListener('click', () => { this.unlockAudio(); this.openShare('run'); });
    this.el.overHistoryBtn.addEventListener('click', () => { this.openHistory(); });
    this.el.overMenuBtn.addEventListener('click', () => { g.toMenu(); this._syncState(true); });

    // 航迹档案
    this.el.historyCloseBtn.addEventListener('click', () => this.closeHistory());
    this.el.historyDoneBtn.addEventListener('click', () => this.closeHistory());
    this.el.shareCareerBtn.addEventListener('click', () => { this.unlockAudio(); this.openShare('career'); });
    this.el.historyClearBtn.addEventListener('click', () => this._onClearHistoryClick());

    // 操作说明弹窗
    this.el.helpCloseBtn.addEventListener('click', () => this.closeHelp());
    this.el.helpDoneBtn.addEventListener('click', () => this.closeHelp());

    // 分享弹层
    this.el.shareCloseBtn.addEventListener('click', () => this.closeShare());
    this.el.shareScopeRun.addEventListener('click', () => { this.setShareScope('run'); });
    this.el.shareScopeCareer.addEventListener('click', () => { this.setShareScope('career'); });
    this.el.shareSaveBtn.addEventListener('click', () => { this.saveShareImage(); });
    this.el.shareCopyBtn.addEventListener('click', () => { this.copyShareText(); });
    this.el.shareNativeBtn.addEventListener('click', () => { this.nativeShare(); });
    for (const bd of this.el.backdrops) {
      bd.addEventListener('click', () => {
        const which = bd.dataset.close;
        if (which === 'history') this.closeHistory();
        else if (which === 'share') this.closeShare();
        else if (which === 'help') this.closeHelp();
      });
    }
    const dialogShare = this.el.screenShare.querySelector('.dialog');
    if (dialogShare) dialogShare.addEventListener('click', (e) => e.stopPropagation());
    const dialogHistory = this.el.screenHistory.querySelector('.dialog');
    if (dialogHistory) dialogHistory.addEventListener('click', (e) => e.stopPropagation());

    // 键盘
    window.addEventListener('keydown', (e) => this._onKeyDown(e));
    window.addEventListener('keyup', (e) => this._onKeyUp(e));
    window.addEventListener('blur', () => { g.input.keys = Object.create(null); g.input.keyFire = false; g.input.mouseDown = false; g.input.touchFire = false; this._aimPointerId = null; });

    // 鼠标 / 触屏瞄准与开火
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        if (this._aimPointerId === e.pointerId) this._setAimFromPointer(e);
      } else if (this._canAim()) {
        this._setAimFromPointer(e);
      }
    });
    this.el.scene.addEventListener('pointerdown', (e) => {
      this.unlockAudio();
      if (!this._canAim()) return;
      if (e.pointerType === 'touch') {
        if (g.findAssist.active) g.setFindAssist(false);
        this._aimPointerId = e.pointerId;
        this._setAimFromPointer(e);
        if (e.preventDefault) e.preventDefault();
      } else if (e.button === 0) {
        this._setAimFromPointer(e);
        g.setMouseFire(true);
        if (e.preventDefault) e.preventDefault();
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') {
        if (this._aimPointerId === e.pointerId) this._aimPointerId = null;
      } else if (e.button === 0 || e.pointerType === 'mouse' || e.pointerType === 'pen') {
        g.setMouseFire(false);
      }
    });
    window.addEventListener('pointercancel', (e) => {
      if (this._aimPointerId === e.pointerId) this._aimPointerId = null;
      g.setMouseFire(false);
    });
    // 防止在画面上拖拽选中或右键菜单打断战斗
    this.el.scene.addEventListener('contextmenu', (e) => e.preventDefault());
    this.el.scene.addEventListener('dragstart', (e) => e.preventDefault());

    // 触屏开火按钮
    const tf = this.el.touchFire;
    const fireOn = (e) => { this.unlockAudio(); if (e.preventDefault) e.preventDefault(); g.setTouchFire(true); };
    const fireOff = () => g.setTouchFire(false);
    tf.addEventListener('pointerdown', fireOn);
    tf.addEventListener('pointerup', fireOff);
    tf.addEventListener('pointercancel', fireOff);
    tf.addEventListener('pointerleave', fireOff);
  }

  /* ── 音频解锁 / 主题 / 静音 ───────────────────────────────────────────── */
  unlockAudio() {
    const audio = this.game.audio;
    if (audio.unlocked) {
      if (audio.ctx && audio.ctx.state === 'suspended') { try { audio.ctx.resume(); } catch (e) { /* 忽略 */ } }
      this.el.audioHint.hidden = true;
      return true;
    }
    const ok = audio.unlock();
    if (ok) {
      this.el.audioHint.hidden = true;
      this.el.soundBtn.classList.add('is-live');
    }
    return ok;
  }

  _onThemeClick(choice) {
    this.unlockAudio();
    this.game.setTheme(choice);
  }

  _applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'night' ? 'night' : 'day');
    const day = theme !== 'night';
    this.el.themeDay.classList.toggle('is-active', day);
    this.el.themeNight.classList.toggle('is-active', !day);
    this.el.themeDay.setAttribute('aria-pressed', day ? 'true' : 'false');
    this.el.themeNight.setAttribute('aria-pressed', day ? 'false' : 'true');
    if (this.el.metaTheme) this.el.metaTheme.setAttribute('content', day ? '#061626' : '#020617');
  }

  toggleMute() {
    this.unlockAudio();
    const muted = this.game.audio.toggleMute();
    this._updateSoundUI();
    this.showToast(muted ? '已静音 · 按 M 恢复全部声音' : '声音已开启');
    if (!muted) this.game.audio.sfx('click');
  }

  _updateSoundUI() {
    const muted = this.game.audio.muted;
    this.el.soundBtn.classList.toggle('is-muted', muted);
    this.el.soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    this.el.soundLabel.textContent = muted ? '音效 关' : '音效 开';
  }

  /* ── 机库设计 / 难度选择 / 菜单刷新 ───────────────────────────────────── */
  selectDifficulty(id) {
    if (!this.game.setDifficulty(id)) return;
    this.game.audio.sfx('select');
    this.refreshMenu();
  }
  cycleDifficulty(dir) {
    const i = DIFFICULTY_ORDER.indexOf(this.game.difficulty);
    const next = DIFFICULTY_ORDER[(i + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
    this.selectDifficulty(next);
  }
  selectAirframe(id) {
    if (!this.game.setAirframe(id)) return;
    this.game.audio.sfx('select');
    this.refreshMenu();
  }
  cycleAirframe(dir) {
    const i = AIRFRAME_ORDER.indexOf(this.game.design.airframe);
    const next = AIRFRAME_ORDER[(i + dir + AIRFRAME_ORDER.length) % AIRFRAME_ORDER.length];
    this.selectAirframe(next);
  }
  selectLivery(id) {
    if (!this.game.setLivery(id)) return;
    this.game.audio.sfx('click');
    this.refreshMenu();
  }
  cycleLivery(dir) {
    const i = LIVERY_ORDER.indexOf(this.game.design.livery);
    const next = LIVERY_ORDER[(i + dir + LIVERY_ORDER.length) % LIVERY_ORDER.length];
    this.selectLivery(next);
  }

  refreshMenu() {
    const g = this.game;
    const diff = DIFFICULTIES[g.difficulty];
    const af = AIRFRAMES[g.design.airframe];
    const lv = LIVERIES[g.design.livery];
    for (const card of this.el.diffCards) {
      const on = card.dataset.difficulty === g.difficulty;
      card.classList.toggle('is-active', on);
      card.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    for (const card of this.el.airframeCards) {
      const id = card.dataset.airframe;
      const info = AIRFRAMES[id];
      const on = id === g.design.airframe;
      card.classList.toggle('is-active', on);
      card.setAttribute('aria-checked', on ? 'true' : 'false');
      if (info) {
        const desc = card.querySelector('.airframe-card__desc');
        if (desc) desc.textContent = info.desc;
      }
    }
    for (const btn of this.el.liveryList.querySelectorAll('[data-livery]')) {
      const on = btn.dataset.livery === g.design.livery;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    this.el.designCode.textContent = af.code;
    this.el.liveryName.textContent = `${lv.name} ${lv.en}`;
    this.el.hudDesign.textContent = `${af.name} ${af.en} · ${lv.name} ${lv.en}`;
    this.el.hudDifficulty.textContent = `${diff.name} · ${diff.en}`;

    const bests = g.getBestByDifficulty();
    for (const id of DIFFICULTY_ORDER) {
      const el = this.el.diffList.querySelector(`[data-best="${id}"]`);
      if (!el) continue;
      const b = bests[id];
      el.textContent = b ? `最佳：${b.kills} 击落${b.result === 'victory' ? ' · 已肃清' : ''}` : '最佳：暂无出航';
    }
    const stats = g.getHistoryStats();
    this.el.menuRecordHint.textContent = stats.missions
      ? `档案：${stats.missions} 次出航 · 累计击落 ${stats.totalKills} 架 · 胜率 ${stats.winRate}%`
      : '尚无出航记录 · 从第一架自设计战机开始';
    this._lastEnemyTotal = null;
    this._lastPhase = null;
    this._lastScore = null;
    this._lastHits = null;
    this._lastKills = null;
  }

  _startFromMenu() {
    this.unlockAudio();
    this.startRun();
  }

  startRun() {
    const g = this.game;
    this.history.open = false;
    this.help.open = false;
    g.audio.setHelpDuck(false);
    this.share.open = false;
    this.share.blob = null;
    this.clearConfirmArmed = false;
    this._blurActive();
    this._clearBtnFocus(this.el.screenOver);
    this._clearBtnFocus(this.el.screenPause);
    this._clearBtnFocus(this.el.screenHelp);
    this.el.alert.classList.remove('is-visible');
    this.el.floatLayer.innerHTML = '';
    g.startRun();
    this.last = {};
    this._syncState(true);
    this.update(0);
  }

  _blurActive() {
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* 忽略 */ }
  }

  /* ── 键盘 / 指针输入映射 ─────────────────────────────────────────────── */
  _canAim() {
    return this.game.state === 'playing' && this.game.phase === 'combat' && !this.history.open && !this.share.open && !this.help.open;
  }

  _setAimFromPointer(e) {
    if (!this._canAim()) return;
    const rect = this.el.scene.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const nx = clamp((e.clientX - cx) / (rect.width * 0.42), -1, 1);
    const ny = clamp((e.clientY - cy) / (rect.height * 0.42), -1, 1);
    this.game.setAimNorm(nx, ny);
  }

  _setFindUI(active) {
    const on = !!active;
    this._lastFind = on;
    this.el.findBtn.classList.toggle('is-active', on);
    this.el.findBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    this.el.findBtnLabel.textContent = on ? '寻敌中' : '一键寻敌 F';
    this.el.hudRadar.classList.toggle('is-finding', on);
    this.el.reticle.classList.toggle('is-finding', on);
  }

  /* 弹层底部按钮的键盘焦点管理（方向键切换、Enter 确认） */
  _clearBtnFocus(root) {
    if (!root) return;
    for (const el of root.querySelectorAll('.btn.is-focus')) el.classList.remove('is-focus');
  }

  _markBtnFocus(btn, root) {
    if (root) this._clearBtnFocus(root);
    if (btn && btn.classList) btn.classList.add('is-focus');
  }

  _tryCobra() {
    const g = this.game;
    if (g.state !== 'playing') return false;
    if (g.phase !== 'combat') {
      this.showAlert('眼镜蛇机动将在穿出云层发现敌机后可用', 'info', 1700);
      return false;
    }
    if (g.triggerCobra()) return true;
    if (g.cobra.active) this.showToast('眼镜蛇机动进行中…');
    else this.showToast(`眼镜蛇机动冷却中 · 还需 ${g.cobra.cooldown.toFixed(1)} 秒`);
    return false;
  }

  _navDialogButtons(container, dir) {
    if (!container) return false;
    const btns = Array.from(container.querySelectorAll('.dialog-actions .btn')).filter((x) => !x.disabled && x.offsetParent !== null);
    if (!btns.length) return false;
    let idx = btns.indexOf(document.activeElement);
    if (idx < 0) idx = dir > 0 ? 0 : btns.length - 1;
    else idx = (idx + dir + btns.length) % btns.length;
    const btn = btns[idx];
    this._markBtnFocus(btn, container);
    try { btn.focus(); } catch (e) { /* 忽略 */ }
    return true;
  }

  _onKeyDown(e) {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const code = e.code;
    const g = this.game;

    // 全局：N 昼夜 / M 静音（即使打开弹层也生效）
    if (code === 'KeyN') {
      if (!e.repeat) { e.preventDefault(); this._onThemeClick(g.theme === 'day' ? 'night' : 'day'); }
      return;
    }
    if (code === 'KeyM') {
      if (!e.repeat) { e.preventDefault(); this.toggleMute(); }
      return;
    }

    // 操作说明弹窗：Esc / H 关闭，方向键在底部按钮间切换，Enter / 空格关闭
    if (this.help.open) {
      if (code === 'Escape' || code === 'KeyH') { e.preventDefault(); this.closeHelp(); return; }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(code)) {
        e.preventDefault();
        const back = code === 'ArrowLeft' || code === 'ArrowUp' || code === 'KeyA' || code === 'KeyW';
        this._navDialogButtons(this.el.screenHelp, back ? -1 : 1);
        return;
      }
      if (code === 'Enter' || code === 'Space') {
        if (tag === 'BUTTON') return; // 浏览器原生激活当前聚焦按钮
        e.preventDefault(); this.closeHelp(); return;
      }
      if (code === 'Tab') return;
      e.preventDefault();
      return;
    }

    // 分享弹层
    if (this.share.open) {
      if (code === 'Escape' || code === 'KeyS') { /* KeyS 不拦截，仅 Esc */ }
      if (code === 'Escape') { e.preventDefault(); this.closeShare(); return; }
      if (code === 'Enter' || code === 'Space' || code === 'KeyL' || code === 'KeyP') {
        // 焦点在按钮上时允许原生激活；其余按键隔离
        if ((code === 'Enter' || code === 'Space') && tag === 'BUTTON') return;
        e.preventDefault();
      }
      return;
    }
    // 航迹档案弹层
    if (this.history.open) {
      if (code === 'Escape' || code === 'KeyL') { e.preventDefault(); this.closeHistory(); return; }
      if (code === 'Enter') {
        if (tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault(); this.closeHistory(); return;
      }
      if (['Space', 'KeyP', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(code)) {
        if (tag === 'BUTTON' && (code === 'Space' || code === 'Enter')) return;
        e.preventDefault();
      }
      return;
    }

    if (code === 'KeyL') {
      if (!e.repeat) { e.preventDefault(); this.unlockAudio(); this.openHistory(); }
      return;
    }
    if (code === 'KeyH') {
      if (!e.repeat) { e.preventDefault(); this.unlockAudio(); this.openHelp(); }
      return;
    }

    const state = g.state;
    if (state === 'playing') {
      if (code === 'KeyP' || code === 'Escape') {
        e.preventDefault(); g.pause(); this._syncState(true); return;
      }
      if (code === 'KeyF') {
        e.preventDefault();
        if (!e.repeat) {
          if (g.phase === 'combat') g.toggleFindAssist();
          else this.showAlert('一键寻敌将在穿出云层发现敌机后可用', 'info', 1700);
        }
        return;
      }
      if (code === 'KeyC') {
        e.preventDefault();
        if (!e.repeat) this._tryCobra();
        return;
      }
      if (code === 'Space') {
        e.preventDefault(); if (!e.repeat) g.setKeyFire(true); return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) {
        e.preventDefault();
        if (g.findAssist.active) g.setFindAssist(false);
        g.setKey(code, true);
        return;
      }
      return;
    }
    if (state === 'paused') {
      if (code === 'KeyP' || code === 'Escape') { e.preventDefault(); g.resume(); this._syncState(true); this._blurActive(); return; }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(code)) {
        e.preventDefault();
        const back = code === 'ArrowLeft' || code === 'ArrowUp' || code === 'KeyA' || code === 'KeyW';
        this._navDialogButtons(this.el.screenPause, back ? -1 : 1);
        return;
      }
      if (code === 'Enter') {
        if (tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault(); g.resume(); this._syncState(true); return;
      }
      return;
    }
    if (state === 'menu') {
      if (code === 'Enter') {
        if (tag === 'BUTTON' || tag === 'A') {
          const t = e.target;
          if (t && (t.classList.contains('diff-card') || t.classList.contains('airframe-card') || t.classList.contains('livery-swatch'))) {
            e.preventDefault(); this._startFromMenu();
          }
          return;
        }
        e.preventDefault(); this._startFromMenu(); return;
      }
      if (code === 'ArrowLeft' || code === 'ArrowUp' || code === 'KeyA' || code === 'KeyW') {
        e.preventDefault(); this.unlockAudio(); this.cycleDifficulty(-1); return;
      }
      if (code === 'ArrowRight' || code === 'ArrowDown' || code === 'KeyD' || code === 'KeyS') {
        e.preventDefault(); this.unlockAudio(); this.cycleDifficulty(1); return;
      }
      if (code === 'Digit1' || code === 'Numpad1') { e.preventDefault(); this.unlockAudio(); this.selectDifficulty('easy'); return; }
      if (code === 'Digit2' || code === 'Numpad2') { e.preventDefault(); this.unlockAudio(); this.selectDifficulty('medium'); return; }
      if (code === 'Digit3' || code === 'Numpad3') { e.preventDefault(); this.unlockAudio(); this.selectDifficulty('complex'); return; }
      if (code === 'KeyQ') { e.preventDefault(); this.unlockAudio(); this.cycleAirframe(-1); return; }
      if (code === 'KeyE') { e.preventDefault(); this.unlockAudio(); this.cycleAirframe(1); return; }
      if (code === 'KeyC') { e.preventDefault(); this.unlockAudio(); this.cycleLivery(1); return; }
      return;
    }
    if (state === 'gameover') {
      // 方向键在结算弹层底部按钮间循环切换焦点，Enter / 空格触发当前按钮
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(code)) {
        e.preventDefault();
        const back = code === 'ArrowLeft' || code === 'ArrowUp' || code === 'KeyA' || code === 'KeyW';
        this._navDialogButtons(this.el.screenOver, back ? -1 : 1);
        return;
      }
      if (code === 'Enter') {
        if (tag === 'BUTTON' || tag === 'A') return; // 浏览器原生激活当前聚焦按钮
        e.preventDefault(); this.startRun(); return;
      }
      if (code === 'Escape') { e.preventDefault(); g.toMenu(); this._syncState(true); return; }
      if (code === 'KeyR') { e.preventDefault(); this.startRun(); return; }
    }
  }

  _onKeyUp(e) {
    const code = e.code;
    const g = this.game;
    if (code === 'Space') g.setKeyFire(false);
    else g.setKey(code, false);
  }

  /* ── 事件处理 ─────────────────────────────────────────────────────────── */
  handleEvent(evt) {
    if (!evt || !evt.type) return;
    const g = this.game;
    switch (evt.type) {
      case 'theme':
        this._applyTheme(evt.theme);
        if (this.share.open) {
          this.share.token++;
          this._renderSharePoster();
          this._prepareShareBlob();
        }
        break;
      case 'prefs':
        this.refreshMenu();
        break;
      case 'alert':
        this.showAlert(evt.text, evt.kind, evt.duration);
        break;
      case 'phase':
        this.el.app.dataset.phase = evt.phase;
        this._lastPhase = null;
        break;
      case 'runStart':
        this._clearAlert();
        this.el.floatLayer.innerHTML = '';
        this.el.scoreDelta.classList.remove('is-visible');
        this.el.audioHint.hidden = g.audio.unlocked;
        break;
      case 'paused':
        this._updatePauseStats();
        break;
      case 'resumed':
        break;
      case 'menu':
        this._clearAlert();
        this.refreshMenu();
        break;
      case 'scoreDelta':
        this._flashScoreDelta(evt.delta);
        this.update(0);
        break;
      case 'playerHit':
        this._flashDamage(evt.critical);
        this.update(0);
        break;
      case 'hitEnemy': {
        const part = PARTS[evt.part] || { name: '机身' };
        const cls = evt.killed ? 'kill' : (evt.critical ? 'crit' : 'hit');
        const prefix = evt.killed ? '击落! · ' : '命中 · ';
        const suffix = evt.critical ? '（要害）' : '';
        this.addFloating(`${prefix}${part.name}${suffix}`, cls, evt.point);
        this._flashHit(evt.killed);
        break;
      }
      case 'damageEnemy':
        break;
      case 'killEnemy':
        break;
      case 'enemyIncoming':
        this.showAlert(`敌方增援抵达 · ${evt.name}`, 'danger', 1800);
        break;
      case 'findAssist':
        this._setFindUI(!!evt.active);
        if (evt.active) {
          this.showAlert('一键寻敌已开启 · 自动寻找并瞄准最近敌机（按 F 或方向键切回手动）', 'warn', 2600);
          this.game.audio.sfx('select');
        } else if (this.game.state === 'playing') {
          this.showToast('寻敌引导已关闭 · 已切回手动驾驶');
        }
        this.update(0);
        break;
      case 'findTarget':
        break;
      case 'cobra':
        if (evt.phase === 'start') {
          this.addFloating('眼镜蛇机动!', 'crit', this.game.player.pos);
          this.showAlert(`眼镜蛇机动！敌方炮火锁定已中断${evt.broken > 0 ? ` ×${evt.broken}` : ''} · 冷却 ${Math.round(evt.cooldown)} 秒`, 'warn', 2500);
          this._lastCobraKey = null;
          this.update(0);
        } else {
          this._lastCobraKey = null;
          if (this.game.state === 'playing') this.showToast('眼镜蛇机动完成 · 改出后可继续开火');
          this.update(0);
        }
        break;
      case 'gameover':
        this.showGameOver(evt);
        break;
      default: break;
    }
  }

  showAlert(text, kind, duration) {
    const al = this.el.alert;
    if (!al || !text) return;
    al.textContent = text;
    al.dataset.kind = kind || 'info';
    al.classList.add('is-visible');
    clearTimeout(this.alertTimer);
    this.alertTimer = setTimeout(() => { al.classList.remove('is-visible'); }, duration || 2200);
  }
  _clearAlert() {
    clearTimeout(this.alertTimer);
    this.el.alert.classList.remove('is-visible');
    this.el.alert.textContent = '';
  }

  showToast(msg, ms) {
    const t = this.el.toast;
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('is-visible'), ms || 2300);
  }

  addFloating(text, kind, worldPoint) {
    const layer = this.el.floatLayer;
    if (!layer) return;
    let x = null, y = null;
    if (worldPoint && this.game.renderer && this.game.renderer.cam) {
      const p = this.game.renderer.projectPoint(worldPoint);
      if (p) { x = p.x; y = p.y; }
    }
    const W = window.innerWidth || 1280, H = window.innerHeight || 720;
    if (x === null || x < 30 || x > W - 30 || y === null || y < 60 || y > H - 30) {
      x = this.game.aimScreen ? this.game.aimScreen.x : W / 2;
      y = (this.game.aimScreen ? this.game.aimScreen.y : H / 2) - 28;
    }
    if (layer.children.length > 14) layer.removeChild(layer.firstChild);
    const div = document.createElement('div');
    div.className = 'float-text float-text--' + (kind || 'hit');
    div.textContent = text;
    div.style.left = Math.round(x) + 'px';
    div.style.top = Math.round(y - 20) + 'px';
    layer.appendChild(div);
    setTimeout(() => { if (div.parentNode === layer) layer.removeChild(div); }, 1150);
  }

  _flashScoreDelta(delta) {
    const el = this.el.scoreDelta;
    el.textContent = delta > 0 ? '+' + delta : String(delta);
    el.classList.remove('is-visible');
    // 强制重排以重新触发动画
    void el.offsetWidth;
    el.classList.add('is-visible');
  }
  _flashDamage(critical) {
    const fl = this.el.damageFlash;
    fl.classList.remove('is-on');
    void fl.offsetWidth;
    fl.classList.add('is-on');
    fl.classList.toggle('is-critical', !!critical);
    setTimeout(() => fl.classList.remove('is-on', 'is-critical'), 620);
    const box = this.el.hudScore;
    box.classList.remove('is-hit');
    void box.offsetWidth;
    box.classList.add('is-hit');
    setTimeout(() => box.classList.remove('is-hit'), 700);
  }
  _flashHit(killed) {
    const fl = this.el.hitFlash;
    fl.classList.remove('is-on');
    void fl.offsetWidth;
    fl.classList.add('is-on');
    fl.style.setProperty('--hit-strength', killed ? '0.95' : '0.6');
    setTimeout(() => fl.classList.remove('is-on'), 260);
  }

  /* ── 暂停状态同步 / 结算面板 ──────────────────────────────────────────── */
  _updatePauseStats() {
    const g = this.game;
    this.el.pauseScore.textContent = String(g.score);
    this.el.pauseHits.textContent = String(g.hits);
    this.el.pauseKills.textContent = String(g.kills);
    this.el.pauseEnemies.textContent = String(Math.max(0, g.enemiesTotal - g.kills));
  }

  showGameOver(evt) {
    const g = this.game;
    const rec = evt.record;
    const meta = resultMeta(rec.result, rec.part);
    const diff = DIFFICULTIES[rec.difficulty] || DIFFICULTIES.medium;
    const af = AIRFRAMES[rec.airframe] || AIRFRAMES.falcon;
    this.el.overTag.textContent = meta.tag;
    this.el.overTitle.textContent = meta.title;
    this.el.overDesc.textContent = meta.desc;
    this.el.overScore.textContent = String(rec.score);
    this.el.overHits.textContent = String(rec.hits);
    this.el.overKills.textContent = `${rec.kills}/${rec.enemyTotal}`;
    this.el.overTime.textContent = formatDuration(rec.duration);
    this.el.overAcc.textContent = `${rec.accuracy}%`;
    this.el.overDiff.textContent = `${diff.name} · ${diff.en}`;
    this.el.overDesign.textContent = `${af.name} · ${af.en}`;
    let badges = '';
    if (evt.newRecord) badges += '<span class="badge badge--gold">新纪录 · NEW BEST</span>';
    if (evt.rank) badges += `<span class="badge">本地排行榜 第 ${evt.rank} 名</span>`;
    if (rec.result === 'victory') badges += '<span class="badge badge--ok">全部敌机击落</span>';
    if (rec.hits > 0) badges += `<span class="badge badge--soft">命中 ${rec.hits} 次独立记录</span>`;
    this.el.overBadges.innerHTML = badges;
    this.el.screenOver.dataset.tone = meta.tone;
    this.history.open = false;
    this.help.open = false;
    g.audio.setHelpDuck(false);
    this.share.open = false;
    this._syncState(true);
    this._clearAlert();
    this._markBtnFocus(this.el.restartBtn, this.el.screenOver);
    try { this.el.restartBtn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    this._overKeyNavHint = true;
    void g;
  }

  /* ── 操作说明弹窗 ─────────────────────────────────────────────────────── */
  openHelp() {
    if (this.help.open || this.share.open || this.history.open) return false;
    const g = this.game;
    this.unlockAudio();
    if (g.state === 'playing') g.pause();
    this.help.open = true;
    g.audio.setHelpDuck(true);
    this.help.returnFocus = document.activeElement;
    this._syncState(true);
    this._markBtnFocus(this.el.helpDoneBtn, this.el.screenHelp);
    try { this.el.helpDoneBtn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    return true;
  }

  closeHelp() {
    if (!this.help.open) return false;
    this.help.open = false;
    this.game.audio.setHelpDuck(false);
    this._clearBtnFocus(this.el.screenHelp);
    this._syncState(true);
    this._restoreFocus(this.help.returnFocus);
    this.help.returnFocus = null;
    return true;
  }

  toggleHelp() { return this.help.open ? this.closeHelp() : this.openHelp(); }

  /* ── 航迹档案（历史统计与排行榜） ─────────────────────────────────────── */
  openHistory() {
    if (this.share.open || this.history.open || this.help.open) return;
    const g = this.game;
    this.unlockAudio();
    if (g.state === 'playing') g.pause();
    this.history.open = true;
    this.history.returnFocus = document.activeElement;
    this.clearConfirmArmed = false;
    clearTimeout(this.clearConfirmTimer);
    this._populateHistory();
    this._syncState(true);
    try { this.el.historyCloseBtn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
  }

  closeHistory() {
    if (!this.history.open) return;
    this.history.open = false;
    this.clearConfirmArmed = false;
    clearTimeout(this.clearConfirmTimer);
    this._syncState(true);
    this._restoreFocus(this.history.returnFocus);
    this.history.returnFocus = null;
  }

  _restoreFocus(target) {
    if (!target || typeof target.focus !== 'function') return;
    try {
      if (document.body.contains(target) && target.offsetParent !== null) target.focus({ preventScroll: true });
    } catch (e) { /* 忽略 */ }
  }

  _populateHistory() {
    const g = this.game;
    const stats = g.getHistoryStats();
    const hist = g.history;
    const lastId = g.lastRun ? g.lastRun.id : null;
    this.el.historySummary.innerHTML = `
      <div class="sum-tile sum-tile--accent"><span>出航次数</span><strong>${stats.missions}</strong><em>SORTIES</em></div>
      <div class="sum-tile"><span>累计击落</span><strong>${stats.totalKills}</strong><em>KILLS</em></div>
      <div class="sum-tile"><span>累计命中</span><strong>${stats.totalHits}</strong><em>HITS</em></div>
      <div class="sum-tile"><span>命中率</span><strong>${stats.hitRate}<small>%</small></strong><em>ACCURACY</em></div>
      <div class="sum-tile"><span>任务完成</span><strong>${stats.victories}</strong><em>CLEAR · ${stats.winRate}%</em></div>
      <div class="sum-tile"><span>最佳击落</span><strong>${stats.bestKills}</strong><em>BEST</em></div>
    `;
    const board = g.getLeaderboard(5);
    if (!board.length) {
      this.el.historyBoard.innerHTML = '<li class="empty-row">暂无出航记录。完成一局空战后，战绩会自动写入本地排行榜。</li>';
    } else {
      this.el.historyBoard.innerHTML = board.map((r) => {
        const meta = resultMeta(r.result, r.part);
        const diff = DIFFICULTIES[r.difficulty];
        const isLast = r.id === lastId;
        return `<li class="board-row${isLast ? ' is-last' : ''}">
          <span class="board-rank board-rank--${r.rank}">${r.rank}</span>
          <span class="board-main">
            <span class="board-title">${diff.name}难度 · ${escHtml(meta.title)}${isLast ? ' <i class="tag-last">本局</i>' : ''}</span>
            <span class="board-sub">${formatDateTime(r.date)} · 命中 ${r.hits} 次 · 分数 ${r.score}</span>
          </span>
          <span class="board-kills"><strong>${r.kills}</strong><em>击落</em></span>
        </li>`;
      }).join('');
    }
    if (!hist.length) {
      this.el.historyList.innerHTML = '<div class="empty-row">暂无历史记录。每次出航的分数、命中与击落都会保存在本机浏览器中。</div>';
      this.el.historyCountLabel.textContent = '0 条';
    } else {
      this.el.historyCountLabel.textContent = `${hist.length} 条 · 保存在本机`;
      this.el.historyList.innerHTML = hist.map((r) => {
        const meta = resultMeta(r.result, r.part);
        const diff = DIFFICULTIES[r.difficulty] || DIFFICULTIES.medium;
        const af = AIRFRAMES[r.airframe] || AIRFRAMES.falcon;
        const lv = LIVERIES[r.livery] || LIVERIES.azure;
        const isLast = r.id === lastId;
        const toneCls = r.result === 'victory' ? 'ok' : (r.result === 'critical' ? 'crit' : 'depleted');
        return `<div class="hist-row${isLast ? ' is-last' : ''}" data-result="${r.result}">
          <span class="hist-date"><strong>${formatDateTime(r.date)}</strong><em>${escHtml(af.name)} ${af.en} · ${escHtml(lv.name)}</em></span>
          <span class="hist-tags"><i class="tag tag--${r.difficulty}">${diff.name}</i><i class="tag tag--${toneCls}">${escHtml(meta.title)}</i>${isLast ? '<i class="tag tag--last">本局</i>' : ''}</span>
          <span class="hist-metrics">命中 <b>${r.hits}</b> · 击落 <b>${r.kills}/${r.enemyTotal}</b> · 命中率 <b>${r.accuracy}%</b> · ${formatDuration(r.duration)}</span>
          <span class="hist-score"><strong>${r.score}</strong><em>分</em></span>
        </div>`;
      }).join('');
    }
    this.el.shareCareerBtn.disabled = stats.missions === 0;
    this.el.historyClearBtn.disabled = hist.length === 0;
    this.el.historyClearBtn.classList.remove('is-confirm');
    this.el.historyClearBtn.textContent = '清空记录';
  }

  _onClearHistoryClick() {
    const btn = this.el.historyClearBtn;
    if (this.game.history.length === 0) return;
    if (!this.clearConfirmArmed) {
      this.clearConfirmArmed = true;
      btn.classList.add('is-confirm');
      btn.textContent = '再次点击确认清空';
      clearTimeout(this.clearConfirmTimer);
      this.clearConfirmTimer = setTimeout(() => {
        this.clearConfirmArmed = false;
        btn.classList.remove('is-confirm');
        btn.textContent = '清空记录';
      }, 3200);
      return;
    }
    clearTimeout(this.clearConfirmTimer);
    this.clearConfirmArmed = false;
    this.game.clearHistory();
    this._populateHistory();
    this.refreshMenu();
    this.showToast('本地历史记录已清空');
    this.game.audio.sfx('click');
  }

  /* ── 分享弹层 ─────────────────────────────────────────────────────────── */
  openShare(scope) {
    const g = this.game;
    const mode = scope === 'career' ? 'career' : 'run';
    if (this.help.open || this.share.open) return false;
    if (mode === 'run' && !g.lastRun) return false;
    if (mode === 'career' && g.history.length === 0) return false;
    this.unlockAudio();
    if (g.state === 'playing') g.pause();
    this.share.open = true;
    this.share.scope = mode;
    this.share.returnFocus = document.activeElement;
    this.share.opening = true;
    this.share.token++;
    const token = this.share.token;
    this._captureShareScene();
    this._renderSharePoster();
    this._syncState(true);
    const fontsReady = (document.fonts && typeof document.fonts.load === 'function')
      ? Promise.all([
        document.fonts.load('400 40px "Smiley Sans"').catch(() => {}),
        document.fonts.load('700 40px "Barlow Condensed"').catch(() => {}),
      ])
      : Promise.resolve();
    Promise.resolve(fontsReady).then(() => {
      if (!this.share.open || token !== this.share.token) return;
      this.share.opening = false;
      this._renderSharePoster();
      this._prepareShareBlob();
    });
    try { this.el.shareCloseBtn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    return true;
  }

  closeShare() {
    if (!this.share.open) return;
    this.share.open = false;
    this.share.token++;
    this.share.blob = null;
    this.share.payload = null;
    this.share.opening = false;
    this._syncState(true);
    this._restoreFocus(this.share.returnFocus);
    this.share.returnFocus = null;
  }

  _captureShareScene() {
    const src = this.el.scene;
    if (!src || !src.width || !src.height) { this.share.scene = null; return; }
    try {
      const maxW = 1440;
      const scale = Math.min(1, maxW / src.width);
      const snap = document.createElement('canvas');
      snap.width = Math.max(2, Math.round(src.width * scale));
      snap.height = Math.max(2, Math.round(src.height * scale));
      snap.getContext('2d').drawImage(src, 0, 0, snap.width, snap.height);
      this.share.scene = snap;
    } catch (e) {
      this.share.scene = null;
    }
  }

  _buildSharePayload() {
    const g = this.game;
    const stats = g.getHistoryStats();
    const base = {
      mode: this.share.scope,
      theme: g.theme,
      url: SITE_URL,
      stats,
      recent: g.history.slice(0, 5),
    };
    if (this.share.scope === 'run' && g.lastRun) {
      return Object.assign(base, {
        record: { ...g.lastRun },
        rank: g.lastRank,
        newRecord: g.lastNewRecord,
      });
    }
    return base;
  }

  _renderSharePoster() {
    const g = this.game;
    const payload = this._buildSharePayload();
    this.share.payload = payload;
    this.share.text = buildShareText(payload);
    this.el.shareText.textContent = this.share.text;
    const isRun = payload.mode === 'run';
    const canRun = !!g.lastRun;
    const canCareer = g.history.length > 0;
    this.el.shareScopeRun.disabled = !canRun;
    this.el.shareScopeCareer.disabled = !canCareer;
    this.el.shareScopeRun.classList.toggle('is-active', isRun);
    this.el.shareScopeCareer.classList.toggle('is-active', !isRun);
    this.el.shareScopeRun.setAttribute('aria-selected', isRun ? 'true' : 'false');
    this.el.shareScopeCareer.setAttribute('aria-selected', !isRun ? 'true' : 'false');
    this.el.shareDesc.textContent = isRun
      ? '已生成本局战报海报，可保存图片或复制文案分享给好友。'
      : '已生成生涯档案海报，汇总本机全部出航统计与最近战绩。';
    const cv = this.el.shareCanvas;
    const ctx = cv.getContext('2d');
    let scene = null;
    if (isRun) {
      // 若分享的是最新一局且当前主题与原记录不同，仍然用当前主题绘制以保持海报视觉一致
      scene = this.share.scene;
    }
    renderShareCard(ctx, payload, scene);
    if (isRun) {
      const rec = payload.record;
      cv.setAttribute('aria-label', `本局战报海报：${DIFFICULTIES[rec.difficulty].name}难度，最终分数 ${rec.score}，命中 ${rec.hits} 次，击落 ${rec.kills} 架`);
    } else {
      const s = payload.stats;
      cv.setAttribute('aria-label', `生涯档案海报：出航 ${s.missions} 次，累计击落 ${s.totalKills} 架，累计命中 ${s.totalHits} 次`);
    }
    this.el.shareNativeBtn.hidden = typeof navigator.share !== 'function';
    this.share.blob = null;
  }

  setShareScope(scope) {
    const g = this.game;
    const mode = scope === 'career' ? 'career' : 'run';
    if (mode === 'run' && !g.lastRun) return;
    if (mode === 'career' && g.history.length === 0) return;
    this.share.scope = mode;
    this.share.token++;
    this._renderSharePoster();
    this._syncState(true);
    this._prepareShareBlob();
    g.audio.sfx('click');
  }

  _prepareShareBlob(callback) {
    const cv = this.el.shareCanvas;
    const req = ++this.share.blobReq;
    const payload = this.share.payload;
    const token = this.share.token;
    const finish = (blob) => {
      if (this.share.open && req === this.share.blobReq && payload === this.share.payload && token === this.share.token) {
        this.share.blob = blob || null;
      }
      if (typeof callback === 'function') callback(blob || null);
    };
    if (!cv || typeof cv.toBlob !== 'function') { finish(null); return; }
    try {
      cv.toBlob((blob) => finish(blob), 'image/png');
    } catch (e) { finish(null); }
  }

  _shareFileName() {
    const p = this.share.payload || {};
    const stamp = shareDateCompact(Date.now());
    if (p.mode === 'career') return `skyforge-career-${p.stats ? p.stats.totalKills : 0}kill-${stamp}.png`;
    const r = p.record || {};
    return `skyforge-run-score${r.score || 0}-${r.kills || 0}kill-${stamp}.png`;
  }

  saveShareImage() {
    const cv = this.el.shareCanvas;
    const filename = this._shareFileName();
    const download = (blob) => {
      if (!blob) { this.showToast('海报生成失败，请稍后重试'); return; }
      let url = '';
      const a = document.createElement('a');
      try {
        url = URL.createObjectURL(blob);
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (e) {
        this.showToast('保存失败，请尝试右键保存海报');
        return;
      }
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* 忽略 */ } }, 1800);
      this.showToast('战绩海报已保存');
      this.game.audio.sfx('toast');
    };
    const payload = this.share.payload;
    if (this.share.blob) { download(this.share.blob); return; }
    if (cv && typeof cv.toBlob === 'function') {
      try {
        cv.toBlob((blob) => {
          if (this.share.open && payload === this.share.payload && blob) this.share.blob = blob;
          download(blob);
        }, 'image/png');
      } catch (e) { download(null); }
    } else download(null);
  }

  _selectShareText() {
    try {
      const pre = this.el.shareText;
      const range = document.createRange();
      range.selectNodeContents(pre);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (e) { /* 忽略 */ }
  }

  copyShareText() {
    const text = this.share.text || (this.share.payload ? buildShareText(this.share.payload) : '');
    const done = () => {
      this.showToast('战绩文案已复制，快去分享吧');
      this.game.audio.sfx('toast');
    };
    const fallback = () => {
      let ok = false;
      let ta = null;
      try {
        ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        try { ta.setSelectionRange(0, text.length); } catch (e) { /* 忽略 */ }
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      } catch (e) { ok = false; }
      try { if (ta && ta.parentNode) ta.parentNode.removeChild(ta); } catch (e) { /* 忽略 */ }
      if (ok) done();
      else {
        this.showToast('无法自动复制，请手动选择文案复制');
        this._selectShareText();
      }
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        const p = navigator.clipboard.writeText(text);
        Promise.resolve(p).then(done).catch(fallback);
      } catch (e) { fallback(); }
    } else {
      fallback();
    }
  }

  nativeShare() {
    if (typeof navigator.share !== 'function') return;
    const payload = this.share.payload;
    const text = this.share.text || buildShareText(payload);
    const title = payload && payload.mode === 'career' ? '苍穹铸翼 · 航迹档案' : '苍穹铸翼 · 本局战报';
    const url = SITE_URL;
    const fallback = () => { this.copyShareText(); };
    const invoke = (data, withFiles) => {
      let p;
      try { p = navigator.share(data); } catch (e) { fallback(); return; }
      Promise.resolve(p).then(() => {
        this.showToast('已调起系统分享');
      }).catch((err) => {
        if (err && err.name === 'AbortError') return;
        if (withFiles) {
          invoke({ title, text, url }, false);
        } else {
          fallback();
        }
      });
    };
    const withBlob = (blob) => {
      let files = [];
      if (blob && typeof File === 'function') {
        try { files = [new File([blob], this._shareFileName(), { type: 'image/png' })]; } catch (e) { files = []; }
      }
      if (files.length) {
        let can = true;
        try { if (typeof navigator.canShare === 'function') can = navigator.canShare({ files }); } catch (e) { can = false; }
        if (can) { invoke({ title, text, url, files }, true); return; }
      }
      invoke({ title, text, url }, false);
    };
    if (this.share.blob) { withBlob(this.share.blob); return; }
    const cv = this.el.shareCanvas;
    if (cv && typeof cv.toBlob === 'function') {
      try { cv.toBlob((blob) => withBlob(blob), 'image/png'); } catch (e) { withBlob(null); }
    } else {
      withBlob(null);
    }
  }

  /* ── 每帧同步：状态、弹层显隐与 HUD ───────────────────────────────────── */
  _syncState(force) {
    const g = this.game;
    const state = g.state;
    const phase = (state === 'playing' || state === 'paused') ? g.phase : state;
    const modal = this.history.open || this.share.open || this.help.open;
    if (this.el.app.dataset.state !== state) this.el.app.dataset.state = state;
    if (this.el.app.dataset.phase !== phase) this.el.app.dataset.phase = phase;
    const menuHidden = state !== 'menu' || modal;
    const pauseHidden = state !== 'paused' || modal;
    const overHidden = state !== 'gameover' || modal;
    if (this.el.screenMenu.hidden !== menuHidden) this.el.screenMenu.hidden = menuHidden;
    if (this.el.screenPause.hidden !== pauseHidden) this.el.screenPause.hidden = pauseHidden;
    if (this.el.screenOver.hidden !== overHidden) this.el.screenOver.hidden = overHidden;
    const histHidden = !this.history.open || this.share.open;
    if (this.el.screenHistory.hidden !== histHidden) this.el.screenHistory.hidden = histHidden;
    if (this.el.screenShare.hidden !== !this.share.open) this.el.screenShare.hidden = !this.share.open;
    if (this.el.screenHelp.hidden !== !this.help.open) this.el.screenHelp.hidden = !this.help.open;

    if (force || state !== this._lastState) {
      this._lastState = state;
      this.el.pauseLabel.textContent = state === 'paused' ? '继续' : '暂停';
      this.el.pauseBtn.title = state === 'paused' ? '继续任务 (P)' : '暂停 / 继续 (P)';
      this.el.reticle.classList.toggle('is-visible', false);
      if (this._lastFind) this._setFindUI(false);
      this._lastPhase = null;
      this._lastScore = null;
      this._lastHits = null;
      this._lastKills = null;
      this._lastEnemyTotal = null;
      this._lastRetLabel = null;
      this._lastCobraKey = null;
    }
    if (state === 'paused') {
      this._updatePauseStats();
      // 暂停弹层显示后把键盘焦点放到“继续任务”上，方向键可在底部按钮间切换
      if (!modal && !this.el.screenPause.contains(document.activeElement)) {
        this._markBtnFocus(this.el.resumeBtn, this.el.screenPause);
        try { this.el.resumeBtn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
      }
    }
  }

  update(dt) {
    const g = this.game;
    this._syncState(false);
    const state = g.state;
    const playing = state === 'playing';
    const combat = playing && g.phase === 'combat';

    // 准星与锁定
    const ret = this.el.reticle;
    const showRet = combat && !g.cobra.active && !this.history.open && !this.share.open && !this.help.open;
    if (ret.classList.contains('is-visible') !== showRet) ret.classList.toggle('is-visible', showRet);
    if (showRet) {
      const ax = g.aimScreen.x, ay = g.aimScreen.y;
      if (ax !== this._lastAimX || ay !== this._lastAimY) {
        ret.style.transform = `translate3d(${Math.round(ax)}px, ${Math.round(ay)}px, 0) translate(-50%, -50%)`;
        this._lastAimX = ax; this._lastAimY = ay;
      }
      const li = g.lockInfo;
      const locked = !!(li && li.enemy !== null && li.id);
      if (this._lastLocked !== locked) { ret.classList.toggle('is-locked', locked); this._lastLocked = locked; }
      const hot = locked && (li.leadDist < 26 || li.screenDist < 28);
      if (this._lastHot !== hot) { ret.classList.toggle('is-hot', !!hot); this._lastHot = hot; }
      const findingNow = !!g.findAssist.active;
      const label = locked
        ? `${findingNow ? '寻敌 · ' : ''}锁定 · ${li.name} · ${Math.round(li.distance)}m`
        : (findingNow ? '寻敌引导中…' : '搜索目标');
      if (this._lastRetLabel !== label) { this.el.reticleLabel.textContent = label; this._lastRetLabel = label; }
      if (this._lastRetFinding !== findingNow) {
        ret.classList.toggle('is-finding', findingNow);
        this._lastRetFinding = findingNow;
      }
      const lockTitle = locked ? `锁定 · ${li.name}` : '搜索目标';
      if (this._lastLockTitle !== lockTitle) {
        this.el.lockState.textContent = lockTitle;
        this.el.lockState.parentElement.classList.toggle('is-locked', locked);
        this.el.aimDot.classList.toggle('is-live', locked);
        this._lastLockTitle = lockTitle;
      }
      const lockDist = locked ? `${Math.round(li.distance)} m` : '--- m';
      if (this._lastLockDist !== lockDist) { this.el.lockDistance.textContent = lockDist; this._lastLockDist = lockDist; }
    }

    // 被锁定警告
    const warnOn = combat && g.incomingFiring && !this.history.open && !this.share.open && !this.help.open;
    if (this._lastWarn !== warnOn) { this.el.incomingWarn.classList.toggle('is-visible', warnOn); this._lastWarn = warnOn; }

    if (state === 'menu' || state === 'gameover') {
      if (this.el.audioHint.hidden !== g.audio.unlocked) this.el.audioHint.hidden = g.audio.unlocked;
      return;
    }
    if (state === 'paused') return;

    // HUD（playing）
    const score = g.score;
    if (this._lastScore !== score) {
      this.el.scoreValue.textContent = String(score);
      const pipsOn = Math.max(0, Math.round(score / 50));
      const pips = this.el.scorePips.children;
      for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('is-off', i >= pipsOn);
      this.el.hudScore.classList.toggle('is-wounded', score <= 50);
      this._lastScore = score;
    }
    if (this._lastHits !== g.hits) { this.el.hitsValue.textContent = String(g.hits); this._lastHits = g.hits; }
    if (this._lastKills !== g.kills) { this.el.killsValue.textContent = String(g.kills); this._lastKills = g.kills; }

    const phaseLabel = g.phase === 'combat' ? '云上格斗' : (PHASE_LABELS[g.phase] || '航母起飞');
    if (this._lastPhase !== phaseLabel) {
      this.el.phaseLabel.textContent = phaseLabel;
      this.el.phaseLabel.dataset.phase = g.phase;
      this._lastPhase = phaseLabel;
    }

    const total = g.enemiesTotal;
    const remaining = clamp(total - g.kills, 0, total);
    if (this._lastEnemyTotal !== total) {
      let html = '';
      for (let i = 0; i < total; i++) html += '<i></i>';
      this.el.enemyPips.innerHTML = html;
      this.el.enemyTotalLabel.textContent = `/ ${total}`;
      this._lastEnemyTotal = total;
      this._lastEnemyRemaining = null;
    }
    if (this._lastEnemyRemaining !== remaining) {
      this.el.enemyLeft.textContent = String(remaining);
      this.el.pauseEnemies.textContent = String(remaining);
      const pips = this.el.enemyPips.children;
      for (let i = 0; i < pips.length; i++) {
        pips[i].classList.toggle('is-down', i >= remaining);
        pips[i].classList.toggle('is-fresh', i === remaining - 1 && remaining === total && g.phase !== 'combat');
      }
      this._lastEnemyRemaining = remaining;
    }
    const kmh = Math.max(0, Math.round(g.player.speed * 18));
    if (this._lastKmh !== kmh) { this.el.speedValue.textContent = String(kmh); this._lastKmh = kmh; }
    const alt = Math.max(0, Math.round(g.player.pos.y * 10));
    if (this._lastAlt !== alt) { this.el.altValue.textContent = String(alt); this._lastAlt = alt; }
    const hd = Math.round(((g.player.yaw * 180 / Math.PI) % 360 + 360) % 360) % 360;
    const hdStr = String(hd).padStart(3, '0');
    if (this._lastHd !== hdStr) { this.el.headingValue.textContent = hdStr; this._lastHd = hdStr; }

    this._updateRadar(g);
    this._updateCobraControls(g);
  }

  /* ── 眼镜蛇机动按钮状态（就绪 / 机动中 / 冷却中） ─────────────────────── */
  _updateCobraControls(g) {
    const cb = g.cobra;
    const combatNow = g.phase === 'combat';
    let key, label, disabled, activeCls, coolCls, touchLabel, title;
    if (!combatNow) {
      key = 'intro'; label = '眼镜蛇机动'; disabled = true; activeCls = false; coolCls = false; touchLabel = '眼镜蛇';
      title = '眼镜蛇机动：穿出云层发现敌机后可用（C）';
    } else if (cb.active) {
      const left = Math.max(0, cb.duration - cb.t);
      key = 'active:' + Math.ceil(left * 10); label = `机动中 ${left.toFixed(1)}s`; disabled = true; activeCls = true; coolCls = false; touchLabel = '机动中';
      title = '眼镜蛇机动进行中：敌方炮火锁定已中断';
    } else if (cb.cooldown > 0) {
      key = 'cool:' + Math.ceil(cb.cooldown * 10); label = `冷却 ${cb.cooldown.toFixed(1)}s`; disabled = true; activeCls = false; coolCls = true; touchLabel = `${Math.ceil(cb.cooldown)}s`;
      title = '眼镜蛇机动冷却中';
    } else {
      key = 'ready'; label = '眼镜蛇机动'; disabled = false; activeCls = false; coolCls = false; touchLabel = '眼镜蛇';
      title = '眼镜蛇机动：急剧拉起机头并减速，中断敌方炮火锁定（C）';
    }
    if (this._lastCobraKey === key) return;
    this._lastCobraKey = key;
    this.el.cobraBtnLabel.textContent = label;
    this.el.cobraBtn.disabled = disabled;
    this.el.cobraBtn.classList.toggle('is-active', activeCls);
    this.el.cobraBtn.classList.toggle('is-cooling', coolCls);
    this.el.cobraBtn.title = title;
    this.el.cobraBtn.setAttribute('aria-pressed', activeCls ? 'true' : 'false');
    this.el.touchCobraLabel.textContent = touchLabel;
    this.el.touchCobra.disabled = disabled;
    this.el.touchCobra.classList.toggle('is-active', activeCls);
    this.el.touchCobra.classList.toggle('is-cooling', coolCls);
  }

  /* ── 探测系统：机头朝上雷达 + 最近 / 锁定敌机方位引导 ─────────────────── */
  _updateRadar(g) {
    const cv = this.el.radarCanvas;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const S = 136;
    const scale = cv.width / S;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, S, S);
    const cx = 68, cy = 68, R = 60;
    const night = g.theme === 'night';
    const t = g.rig.time;
    const p = g.player;
    const yaw = p.yaw;
    const RANGE = 260;
    const lineCol = night ? 'rgba(150,215,255,0.24)' : 'rgba(214,232,244,0.24)';
    const accentCol = night ? '#6fe6ff' : '#ffd166';
    const dangerCol = night ? '#ff7a6c' : '#ff6656';
    const inkCol = night ? '#eaf7ff' : '#f8f1e2';

    // 找出引导目标：优先当前锁定敌机，否则距离最近的敌机
    let primary = g.lockedEnemy && g.lockedEnemy.alive ? g.lockedEnemy : null;
    if (!primary) {
      let bestD = Infinity;
      for (const e of g.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
        const d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; primary = e; }
      }
    }
    const aliveCount = g.enemies.length;
    const phase = g.phase;
    const locked = !!(primary && g.lockedEnemy === primary);
    const incoming = !!g.incomingFiring;

    ctx.save();
    // 雷达底盘与视野扇区
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = night ? 'rgba(3, 12, 28, 0.72)' : 'rgba(4, 18, 34, 0.64)';
    ctx.fillRect(0, 0, S, S);
    const bg = ctx.createRadialGradient(cx, cy, 2, cx, cy, R);
    bg.addColorStop(0, 'rgba(96, 222, 255, 0.17)');
    bg.addColorStop(1, 'rgba(96, 222, 255, 0.02)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);
    // 机头视野扇区
    ctx.fillStyle = night ? 'rgba(87, 227, 255, 0.08)' : 'rgba(120, 224, 255, 0.1)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R * 1.12, -Math.PI / 2 - 0.48, -Math.PI / 2 + 0.48);
    ctx.closePath();
    ctx.fill();
    // 距离环与十字线
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1;
    for (const f of [0.34, 0.67, 1]) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * f, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
    ctx.stroke();
    // 方位刻度
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const r1 = i % 3 === 0 ? R * 0.88 : R * 0.94;
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1);
      ctx.lineTo(cx + Math.sin(a) * R, cy - Math.cos(a) * R);
      ctx.stroke();
    }
    // 扫描线与拖尾
    const sweep = (t * 1.9) % TAU;
    for (let k = 0; k < 9; k++) {
      const a = sweep - k * 0.085;
      ctx.strokeStyle = `rgba(112, 230, 255, ${(0.36 * (1 - k / 9)).toFixed(3)})`;
      ctx.lineWidth = k === 0 ? 1.7 : 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin(a) * (R - 1), cy - Math.cos(a) * (R - 1));
      ctx.stroke();
    }
    // 敌机光点（机头朝上，按本机航向旋转）
    const sy = Math.sin(yaw), cyaw = Math.cos(yaw);
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
      const fwd = dx * sy + dz * cyaw;
      const right = dx * cyaw - dz * sy;
      let bx = cx + (right / RANGE) * R;
      let by = cy - (fwd / RANGE) * R;
      const offX = bx - cx, offY = by - cy;
      const offLen = Math.hypot(offX, offY);
      let clamped = false;
      if (offLen > R - 5.5) {
        bx = cx + (offX / offLen) * (R - 5.5);
        by = cy + (offY / offLen) * (R - 5.5);
        clamped = true;
      }
      const isPrimary = e === primary;
      if (isPrimary) {
        ctx.strokeStyle = rgbaCss(hexToRgb(accentCol), 0.45);
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = rgbaCss(hexToRgb(accentCol), 0.9);
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(bx, by, 6.2 + 1.3 * Math.sin(t * 7), 0, TAU);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(e.yaw - yaw);
      ctx.fillStyle = isPrimary ? accentCol : dangerCol;
      ctx.globalAlpha = clamped ? 0.7 : 1;
      ctx.beginPath();
      ctx.moveTo(0, -4.6);
      ctx.lineTo(-3.4, 3.2);
      ctx.lineTo(0, 1.4);
      ctx.lineTo(3.4, 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // 本机光标（始终位于中心、机头朝上）
    ctx.fillStyle = inkCol;
    ctx.strokeStyle = 'rgba(3, 14, 26, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6.2);
    ctx.lineTo(cx + 4.8, cy + 5);
    ctx.lineTo(cx, cy + 2.4);
    ctx.lineTo(cx - 4.8, cy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // 外圈
    ctx.strokeStyle = locked ? rgbaCss(hexToRgb(accentCol), 0.85) : (incoming ? 'rgba(255,110,96,0.7)' : rgbaCss(hexToRgb(inkCol), 0.34));
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.stroke();
    ctx.font = '700 9px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rgbaCss(hexToRgb(inkCol), 0.55);
    ctx.fillText('F', cx, cy - R + 8);
    ctx.restore();

    // 文字引导
    const info = this._radarInfo || (this._radarInfo = { guide: '', bearing: '', contacts: '', locked: null, alert: null, range: '' });
    let guide = '';
    let bearing = '';
    if (phase !== 'combat') {
      guide = phase === 'carrier' ? '舰载雷达待机' : (phase === 'climb' ? '爬升中 · 搜索云上信号' : '穿越云层 · 雷达扫描中');
      bearing = phase === 'carrier' ? '弹射起飞后自动开机' : '穿出云层后引导接敌';
      if (info.guide !== guide) { this.el.radarGuide.textContent = guide; info.guide = guide; }
      if (info.bearing !== bearing) { this.el.radarBearing.textContent = bearing; info.bearing = bearing; }
      if (info.contacts !== '0') { this.el.radarContacts.textContent = '0'; info.contacts = '0'; }
    } else {
      const contacts = String(aliveCount);
      if (info.contacts !== contacts) { this.el.radarContacts.textContent = contacts; info.contacts = contacts; }
      if (g.cobra.active) {
        const left = Math.max(0, g.cobra.duration - g.cobra.t);
        guide = `眼镜蛇机动 ${left.toFixed(1)}s`;
        bearing = '规避中 · 敌方锁定已中断';
      } else if (!primary) {
        guide = aliveCount === 0 ? (g.spawnedCount >= g.enemiesTotal ? '空域净空 · 无敌机信号' : '扫描中 · 等待下一批信号') : '搜索目标…';
        bearing = '移动准星锁定 · ◆ 为提前量';
      } else {
        const dx = primary.pos.x - p.pos.x, dz = primary.pos.z - p.pos.z;
        const fwd = dx * sy + dz * cyaw;
        const right = dx * cyaw - dz * sy;
        const dist = Math.hypot(dx, dz);
        const deg = Math.atan2(right, fwd) * 180 / Math.PI;
        const absDeg = Math.abs(deg);
        let region;
        if (absDeg <= 15) region = '正前方';
        else if (absDeg >= 165) region = '正后方';
        else {
          const side = deg > 0 ? '右' : '左';
          region = absDeg <= 75 ? side + '前方' : (absDeg >= 105 ? side + '后方' : side + '侧');
        }
        const turn = absDeg <= 12 ? '保持航向' : (absDeg >= 165 ? `调头 ${Math.round(absDeg)}°` : `${deg > 0 ? '右转' : '左转'} ${Math.round(absDeg)}°`);
        const dy = primary.pos.y - p.pos.y;
        const elev = dy > 18 ? `偏高 +${Math.round(dy * 10)}m` : (dy < -18 ? `偏低 ${Math.round(dy * 10)}m` : '高度接近');
        const finding = !!g.findAssist.active;
        if (finding) {
          guide = locked ? `寻敌 · 已锁定 ${Math.round(dist)}m` : `寻敌 · ${region} ${Math.round(dist)}m`;
          bearing = locked ? '准星跟随 ◆ 提前量开火' : `${turn} · 自动逼近`;
        } else {
          guide = locked ? `已锁定 · ${Math.round(dist)}m` : `${region} ${Math.round(dist)}m`;
          bearing = locked ? '准星跟随 ◆ 提前量开火' : `${turn} · ${elev}`;
        }
      }
      if (info.guide !== guide) { this.el.radarGuide.textContent = guide; info.guide = guide; }
      if (info.bearing !== bearing) { this.el.radarBearing.textContent = bearing; info.bearing = bearing; }
    }
    if (info.range !== 'R 260m') { this.el.radarRange.textContent = 'R 260m'; info.range = 'R 260m'; }
    const lockCls = info.locked !== locked;
    if (lockCls) { this.el.hudRadar.classList.toggle('is-locked', locked); info.locked = locked; }
    const alertCls = info.alert !== incoming;
    if (alertCls) { this.el.hudRadar.classList.toggle('is-alert', incoming); info.alert = incoming; }
  }
}

  /* ───────────── 80-main.js ───────────── */
/* ==========================================================================
   苍穹铸翼 · SKYFORGE — 启动、主循环与调试接口 window.__SKY__
   ========================================================================== */

(function bootSkyforge() {
  const canvas = document.getElementById('scene');
  const app = document.getElementById('app');
  if (!canvas || !app) return;

  const renderer = new Renderer3D(canvas);
  const world = new World(renderer);
  const effects = new Effects(renderer);
  const audio = new AudioEngine();
  const game = new Game(renderer, world, effects, audio);
  game.initTheme(game.theme);
  game.perf = { fps: 60, drawMs: 0 };
  const ui = new UI(game);
  ui.setTheme = (t) => { game.initTheme(t); ui._applyTheme(t); };

  // 尺寸自适应（CSS 像素坐标与 DPR 缩放）
  const resize = () => {
    const w = Math.max(320, window.innerWidth || document.documentElement.clientWidth || 1280);
    const h = Math.max(320, window.innerHeight || document.documentElement.clientHeight || 720);
    renderer.resize(w, h);
    if (game.state === 'menu' || game.state === 'paused' || game.state === 'gameover') {
      game.updateCamera(game.state === 'menu' ? 0 : 1e-4);
    } else if (game.frameCam) {
      game.frameCam.fov = game.rig.fov;
    }
    ui.update(0);
  };
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 80));
  resize();

  // 切到后台时自动暂停正在进行的空战
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'playing') {
      game.pause();
      ui.update(0);
      ui._syncState(true);
    }
  });

  // 主循环
  let last = performance.now();
  let fps = 60;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.1) dt = 0.1;
    if (dt > 0) fps = fps * 0.94 + (1 / Math.min(dt, 0.1)) * 0.06;
    const t0 = performance.now();
    game.frame(dt);
    game.render(dt);
    ui.update(dt);
    const ms = performance.now() - t0;
    game.perf.drawMs = game.perf.drawMs * 0.9 + ms * 0.1;
    game.perf.fps = Math.round(fps);
    game._lastDt = dt;
  }
  requestAnimationFrame((now) => { last = now; frame(now); });

  // ── 调试接口（自动化测试与问题排查使用，不影响正常游戏） ──────────────────
  const debug = {
    game, renderer, world, effects, audio, ui,
    get models() { return getModels(); },
    share: { SITE_URL, SHARE_CARD, buildShareText, renderShareCard },
    logic: {
      START_SCORE, NONCRITICAL_DAMAGE, GITHUB_URL, SITE_URL, STORAGE_KEYS,
      DIFFICULTIES, DIFFICULTY_ORDER, AIRFRAMES, AIRFRAME_ORDER, LIVERIES, LIVERY_ORDER,
      PARTS, PART_ORDER, CRITICAL_PARTS, PLAYER_HIT_TABLES, INTRO, ARENA, GAMEPLAY, CLOUD_LAYER,
      THEME_DATA, buildPalette, cloudDensityAtAltitude, classifyEnemyHit, rollWeightedPart,
      resultMeta, compareRecords, segmentSphere, makeBasis, localToWorld, worldToLocal,
      formatDate, formatDateTime, formatDuration, clamp, lerp, smoothstep, angleDelta, mulberry32,
    },
    getState() {
      const p = game.player;
      const cam = game.frameCam;
      return {
        state: game.state,
        phase: game.phase,
        theme: game.theme,
        themeMix: world.themeMix,
        difficulty: game.difficulty,
        design: { ...game.design },
        score: game.score,
        hits: game.hits,
        kills: game.kills,
        shots: game.shots,
        elapsed: Math.round(game.elapsed * 100) / 100,
        introTime: Math.round(game.introTime * 100) / 100,
        combatTime: Math.round(game.combatTime * 100) / 100,
        enemiesTotal: game.enemiesTotal,
        enemiesSpawned: game.spawnedCount,
        enemiesAlive: game.enemies.length,
        enemies: game.enemies.map((e) => ({
          id: e.id, name: e.name, hp: e.hp, dummy: !!e.dummy, variant: e.variant,
          x: Math.round(e.pos.x * 10) / 10, y: Math.round(e.pos.y * 10) / 10, z: Math.round(e.pos.z * 10) / 10,
        })),
        playerBullets: game.playerBullets.length,
        enemyBullets: game.enemyBullets.length,
        bullets: game.playerBullets.length + game.enemyBullets.length,
        player: {
          x: Math.round(p.pos.x * 100) / 100, y: Math.round(p.pos.y * 100) / 100, z: Math.round(p.pos.z * 100) / 100,
          yaw: Math.round(p.yaw * 1000) / 1000, pitch: Math.round(p.pitch * 1000) / 1000, roll: Math.round(p.roll * 1000) / 1000,
          speed: Math.round(p.speed * 10) / 10, showGear: p.showGear, alive: p.alive,
          vx: p.vel.x, vy: p.vel.y, vz: p.vel.z,
        },
        camera: cam ? { x: Math.round(cam.pos.x * 10) / 10, y: Math.round(cam.pos.y * 10) / 10, z: Math.round(cam.pos.z * 10) / 10, fov: cam.fov } : null,
        aim: {
          nx: game.input.nx, ny: game.input.ny,
          mouseNx: game.input.mouseNx, mouseNy: game.input.mouseNy,
          screenX: Math.round(game.aimScreen.x), screenY: Math.round(game.aimScreen.y),
          firing: game._isFireHeld(), usingKeys: game.input.usingKeys,
        },
        locked: game.lockInfo ? {
          id: game.lockInfo.id, name: game.lockInfo.name,
          distance: Math.round(game.lockInfo.distance * 10) / 10,
          leadX: game.lockInfo.leadScreen ? Math.round(game.lockInfo.leadScreen.x) : null,
          leadY: game.lockInfo.leadScreen ? Math.round(game.lockInfo.leadScreen.y) : null,
        } : null,
        cloudDensity: Math.round(game.cloudDensity * 1000) / 1000,
        incoming: game.incomingFiring,
        findAssist: {
          active: !!game.findAssist.active,
          targetId: game.findAssist.targetId || null,
          targetName: game.findAssist.targetName || '',
          inputNx: Math.round((game.input.findActive ? game.input.nx : 0) * 1000) / 1000,
          inputNy: Math.round((game.input.findActive ? game.input.ny : 0) * 1000) / 1000,
        },
        cobra: {
          active: !!game.cobra.active,
          t: Math.round(game.cobra.t * 100) / 100,
          duration: game.cobra.duration,
          cooldown: Math.round(game.cobra.cooldown * 100) / 100,
          cooldownMax: game.cobra.cooldownMax,
          ready: !game.cobra.active && game.cobra.cooldown <= 0,
        },
        historyCount: game.history.length,
        lastRun: game.lastRun ? { ...game.lastRun } : null,
        lastRank: game.lastRank,
        lastNewRecord: game.lastNewRecord,
        overlay: {
          menu: !ui.el.screenMenu.hidden,
          pause: !ui.el.screenPause.hidden,
          over: !ui.el.screenOver.hidden,
          history: ui.history.open && !ui.el.screenHistory.hidden,
          share: ui.share.open,
          help: ui.help.open && !ui.el.screenHelp.hidden,
          shareScope: ui.share.scope,
          anyModal: ui.history.open || ui.share.open || ui.help.open,
        },
        prefs: { ...game.prefs },
        seed: game.seed,
        audio: audio.getDebugState(),
        audioLog: audio.sfxLog.slice(-20),
        rendererStats: { ...renderer.stats },
        rendererSize: { w: renderer.width, h: renderer.height, dpr: renderer.dpr },
        perf: { fps: game.perf.fps, drawMs: Math.round(game.perf.drawMs * 100) / 100 },
        shareState: {
          open: ui.share.open, scope: ui.share.scope, text: ui.share.text,
          hasBlob: !!ui.share.blob, opening: ui.share.opening,
          payloadMode: ui.share.payload ? ui.share.payload.mode : null,
        },
      };
    },
    startRun(cfg) {
      if (cfg && cfg.difficulty && DIFFICULTIES[cfg.difficulty]) { game.difficulty = cfg.difficulty; game.enemiesTotal = DIFFICULTIES[cfg.difficulty].enemies; }
      if (cfg && cfg.airframe && AIRFRAMES[cfg.airframe]) game.design.airframe = cfg.airframe;
      if (cfg && cfg.livery && LIVERIES[cfg.livery]) game.design.livery = cfg.livery;
      ui.startRun();
      return true;
    },
    skipIntro() { const ok = game.debugSkipIntro(); ui.update(0); return ok; },
    advance(sec) { game.debugAdvance(sec); ui.update(0); return debug.getState(); },
    aimAtEnemy(idOrIndex) { return game.debugAimAtEnemy(idOrIndex); },
    setAim(nx, ny) { game.setAimNorm(nx, ny); return true; },
    toggleFind(on) {
      if (on === undefined) return game.toggleFindAssist();
      return game.setFindAssist(!!on);
    },
    triggerCobra() { return game.triggerCobra(); },
    fire(on) { game.setDebugFire(!!on); return !!on; },
    addTarget(opts) { return game.debugAddTarget(opts); },
    clearEnemies() { return game.debugClearEnemies(); },
    freezeSpawns(on) { game.debugFreezeSpawns = !!on; return game.debugFreezeSpawns; },
    setNoEnemyFire(on) { game.debugNoEnemyFire = !!on; return game.debugNoEnemyFire; },
    setSpawns(n) { return game.debugSetSpawns(n); },
    hitPlayer(part) { return game.applyPlayerHit(part || null); },
    spawnEnemyBullet(opts) { return game.debugSpawnEnemyBullet(opts); },
    setScore(v) { return game.debugSetScore(v); },
    forceVictory() { const r = game.debugForceVictory(); ui.update(0); return r; },
    pause() { const ok = game.pause(); ui.update(0); ui._syncState(true); return ok; },
    resume() { const ok = game.resume(); ui.update(0); ui._syncState(true); return ok; },
    toMenu() { game.toMenu(); ui.update(0); ui._syncState(true); return true; },
    openHistory() { ui.openHistory(); return true; },
    closeHistory() { ui.closeHistory(); return true; },
    openShare(scope) { return ui.openShare(scope || 'run'); },
    closeShare() { ui.closeShare(); return true; },
    openHelp() { return ui.openHelp(); },
    closeHelp() { return ui.closeHelp(); },
    toggleHelp() { return ui.toggleHelp(); },
    refreshPoster() { ui._renderSharePoster(); ui._prepareShareBlob(); return true; },
    audioRms() { return audio.sampleRms(); },
    clearStorage() {
      try { localStorage.removeItem(STORAGE_KEYS.prefs); localStorage.removeItem(STORAGE_KEYS.history); } catch (e) { /* 忽略 */ }
      return true;
    },
  };
  window.__SKY__ = debug;
})();
})();
