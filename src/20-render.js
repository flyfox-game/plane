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
