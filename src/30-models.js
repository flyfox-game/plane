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
