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
