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
