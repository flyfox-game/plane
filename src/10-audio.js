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
