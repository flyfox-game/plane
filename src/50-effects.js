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
