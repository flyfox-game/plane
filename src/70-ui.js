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
