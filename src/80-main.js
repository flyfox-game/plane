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
