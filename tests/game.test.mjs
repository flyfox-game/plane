// 苍穹铸翼 · SKYFORGE — 零依赖端到端验收测试
// 仅使用 Node.js 内置模块（node:test / node:assert / 全局 fetch 与 WebSocket），
// 通过 DevTools 协议驱动本机 Edge / Chrome 直接打开 file:// 页面运行游戏。
// 运行：node --test tests/game.test.mjs   （需要 Node.js 22+ 以及 Edge 或 Chrome）

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PAGE_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const KEYS = {
  Enter: ['Enter', 'Enter', 13],
  Escape: ['Escape', 'Escape', 27],
  Space: ['Space', ' ', 32],
  ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37],
  ArrowUp: ['ArrowUp', 'ArrowUp', 38],
  ArrowRight: ['ArrowRight', 'ArrowRight', 39],
  ArrowDown: ['ArrowDown', 'ArrowDown', 40],
  KeyN: ['KeyN', 'n', 78],
  KeyM: ['KeyM', 'm', 77],
  KeyP: ['KeyP', 'p', 80],
  KeyL: ['KeyL', 'l', 76],
  KeyH: ['KeyH', 'h', 72],
  KeyF: ['KeyF', 'f', 70],
  KeyR: ['KeyR', 'r', 82],
  KeyQ: ['KeyQ', 'q', 81],
  KeyE: ['KeyE', 'e', 69],
  KeyC: ['KeyC', 'c', 67],
  KeyW: ['KeyW', 'w', 87],
  KeyA: ['KeyA', 'a', 65],
  KeyS: ['KeyS', 's', 83],
  KeyD: ['KeyD', 'd', 68],
  Digit1: ['Digit1', '1', 49],
  Digit2: ['Digit2', '2', 50],
  Digit3: ['Digit3', '3', 51],
};

function findBrowser() {
  const candidates = [
    process.env.BROWSER_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

async function launchBrowser() {
  const exe = findBrowser();
  if (!exe) throw new Error('未找到 Edge / Chrome，可通过环境变量 BROWSER_PATH 指定浏览器路径');
  const userDataDir = mkdtempSync(path.join(tmpdir(), 'skyforge-test-'));
  const child = spawn(exe, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--autoplay-policy=no-user-gesture-required',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (c) => { stderr += c; });

  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  let port = 0;
  for (let i = 0; i < 160; i++) {
    if (child.exitCode !== null) throw new Error('浏览器启动失败: ' + stderr);
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (lines[0] && lines[1]) { port = Number(lines[0]); break; }
    }
    await delay(100);
  }
  if (!port) throw new Error('等待浏览器调试端口超时: ' + stderr);

  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((t) => t.type === 'page');
  if (!target) throw new Error('未找到可调试页面目标');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const pageErrors = [];
  const externalRequests = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      pageErrors.push(d.exception?.description || d.text || 'unknown exception');
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      pageErrors.push('console.error: ' + msg.params.args.map((a) => a.value || a.description || '').join(' '));
    }
    if (msg.method === 'Network.requestWillBeSent') {
      const u = msg.params.request.url;
      if (/^(https?|wss?):/i.test(u) && !u.startsWith('data:')) externalRequests.push(u);
    }
    if (!msg.id || !pending.has(msg.id)) return;
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  const waitFor = async (expression, timeout = 9000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try { if (await evaluate(`!!(${expression})`)) return; } catch { /* 页面跳转中 */ }
      await delay(40);
    }
    throw new Error('等待条件超时: ' + expression);
  };
  const waitApp = () => waitFor('window.__SKY__ && window.__SKY__.ui && window.__SKY__.game && window.__SKY__.audio');
  const navigate = async (url = PAGE_URL) => {
    await send('Page.navigate', { url });
    await waitApp();
    await delay(140);
  };
  const reload = async () => {
    await send('Page.reload', { ignoreCache: true });
    await waitApp();
    await delay(140);
  };
  const clearStorageAndReload = async () => {
    await evaluate('try { localStorage.clear(); } catch (e) {} true');
    await reload();
  };
  const keyEvent = (type, name) => {
    const [code, key, vk] = KEYS[name];
    return send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };
  const press = async (name) => {
    if (KEYS[name][0] === 'Enter') {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter', text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    } else {
      await keyEvent('rawKeyDown', name);
    }
    await keyEvent('keyUp', name);
    await delay(60);
  };
  const hold = async (name, ms) => {
    await keyEvent('rawKeyDown', name);
    await delay(ms);
    await keyEvent('keyUp', name);
    await delay(60);
  };
  const click = async (selector) => {
    const ok = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error('未找到可点击元素: ' + selector);
    await delay(60);
  };
  const clickAt = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await delay(60);
  };
  const clickReal = async (selector) => {
    const pt = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
    if (!pt || pt.w <= 0 || pt.h <= 0) throw new Error('元素不可见: ' + selector);
    await clickAt(pt.x, pt.y);
  };
  const setViewport = async (width, height, mobile = false) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await delay(180);
  };
  const state = () => evaluate('window.__SKY__.getState()');
  const close = async () => {
    try { ws.close(); } catch { /* 忽略 */ }
    try {
      if (child.exitCode === null) {
        child.kill();
        await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(2000)]);
      }
    } catch { /* 忽略 */ }
    try { rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* 忽略 */ }
  };
  return { send, evaluate, navigate, reload, clearStorageAndReload, waitFor, press, hold, click, clickReal, clickAt, setViewport, state, pageErrors, externalRequests, close };
}

// 页面内快速进入空战并冻结随机波次的辅助脚本片段
const SETUP_COMBAT = `
  const S = window.__SKY__;
  S.startRun({ difficulty: 'medium' });
  S.skipIntro();
  S.freezeSpawns(true);
  S.setNoEnemyFire(true);
  S.clearEnemies();
`;

test('苍穹铸翼 · SKYFORGE 端到端验收', async (t) => {
  const b = await launchBrowser();
  t.after(async () => { await b.close(); });

  await t.test('1. 离线加载、主菜单、零外部依赖、内嵌字体与 GitHub 链接', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.waitFor('document.fonts.status === "loaded"', 5000);
    await delay(250);
    const info = await b.evaluate(`(() => {
      const S = window.__SKY__;
      const st = S.getState();
      const cv = document.getElementById('scene');
      const ctx = cv.getContext('2d');
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let sum = 0, n = 0; const colors = new Set();
      for (let y = 0; y < cv.height; y += 48) for (let x = 0; x < cv.width; x += 48) {
        const i = (y * cv.width + x) * 4;
        sum += data[i] + data[i + 1] + data[i + 2]; n++;
        colors.add((data[i] >> 4) + ',' + (data[i + 1] >> 4) + ',' + (data[i + 2] >> 4));
      }
      const res = performance.getEntriesByType('resource').map((r) => r.name);
      const gh = document.querySelector('.topbar a.github-link');
      const ghRect = gh ? gh.getBoundingClientRect() : null;
      const foot = document.querySelector('.menu-foot a');
      return {
        state: st.state, score: st.score, hudScore: document.getElementById('scoreValue').textContent,
        menuVisible: !document.getElementById('screenMenu').hidden,
        pauseHidden: document.getElementById('screenPause').hidden, overHidden: document.getElementById('screenOver').hidden,
        fonts: document.fonts.check('16px "Smiley Sans"') && document.fonts.check('700 16px "Barlow Condensed"') && document.fonts.check('600 16px "Barlow Condensed"'),
        externalRes: res.filter((u) => !u.startsWith('file:') && !u.startsWith('data:')),
        scripts: Array.from(document.scripts).map((s) => s.getAttribute('src')).filter(Boolean),
        links: Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.getAttribute('href')),
        title: document.title, desc: document.querySelector('meta[name="description"]').content,
        diffCounts: Array.from(document.querySelectorAll('.diff-card__count b')).map((e) => e.textContent),
        airframes: document.querySelectorAll('.airframe-card').length, liveries: document.querySelectorAll('.livery-swatch').length,
        activeDiff: document.querySelector('.diff-card.is-active').dataset.difficulty,
        activeAirframe: document.querySelector('.airframe-card.is-active').dataset.airframe,
        activeLivery: document.querySelector('.livery-swatch.is-active').dataset.livery,
        github: { href: gh.getAttribute('href'), target: gh.getAttribute('target'), rel: gh.getAttribute('rel'), aria: gh.getAttribute('aria-label'), title: gh.getAttribute('title'), hasIcon: !!gh.querySelector('svg path'), w: ghRect.width, h: ghRect.height, inTopbar: !!gh.closest('.topbar'), visible: getComputedStyle(gh).display !== 'none' },
        footHref: foot.getAttribute('href'),
        canvas: { avg: sum / (n * 3), colors: colors.size, stats: { ...st.rendererStats } },
        audioUnlocked: st.audio.unlocked,
        audioHintVisible: getComputedStyle(document.getElementById('audioHint')).display !== 'none',
        radarExists: !!document.getElementById('radarCanvas') && !!document.getElementById('findBtn'),
      };
    })()`);
    assert.equal(info.state, 'menu');
    assert.equal(info.score, 100);
    assert.equal(info.hudScore, '100');
    assert.equal(info.menuVisible, true);
    assert.equal(info.pauseHidden, true);
    assert.equal(info.overHidden, true);
    assert.equal(info.fonts, true, '得意黑与 Barlow Condensed 应以 base64 内嵌并加载成功');
    assert.deepEqual(info.externalRes, [], '页面不得请求任何外部资源');
    assert.deepEqual(b.externalRequests, [], '网络面板不得出现外部请求');
    assert.deepEqual(info.scripts, ['game.js']);
    assert.deepEqual(info.links, ['styles.css']);
    assert.ok(info.title.includes('苍穹铸翼') && info.title.includes('SKYFORGE'));
    assert.ok(info.desc.includes('探测雷达') && info.desc.includes('零依赖'));
    assert.deepEqual(info.diffCounts, ['4', '8', '12']);
    assert.equal(info.airframes, 3);
    assert.equal(info.liveries, 4);
    assert.equal(info.activeDiff, 'medium');
    assert.equal(info.activeAirframe, 'falcon');
    assert.equal(info.activeLivery, 'azure');
    assert.equal(info.github.href, 'https://github.com/flyfox-game/plane');
    assert.equal(info.github.target, '_blank');
    assert.ok(info.github.rel.includes('noopener') && info.github.rel.includes('noreferrer'));
    assert.ok(info.github.hasIcon && info.github.inTopbar && info.github.visible);
    assert.ok(info.github.w >= 34 && info.github.h >= 34);
    assert.ok(info.github.aria.includes('https://github.com/flyfox-game/plane'));
    assert.equal(info.github.title, 'https://github.com/flyfox-game/plane');
    assert.equal(info.footHref, 'https://github.com/flyfox-game/plane');
    assert.ok(info.canvas.avg > 20, '主菜单应渲染出非空白的 3D 场景');
    assert.ok(info.canvas.colors > 20, '3D 场景应包含丰富的色彩层次');
    assert.ok(info.canvas.stats.polys > 60, '主菜单应包含 3D 模型多边形');
    assert.ok(info.canvas.stats.sprites > 10, '主菜单应包含云团 / 尾焰精灵');
    assert.equal(info.audioUnlocked, false, '首次交互前不解锁音频');
    assert.equal(info.audioHintVisible, true);
    assert.equal(info.radarExists, true);
  });

  await t.test('2. 白昼 / 黑夜模式：按钮与 N 键切换、平滑过渡、配乐同步与持久化', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'day');
    assert.equal(await b.evaluate('window.__SKY__.getState().themeMix'), 0);
    const paletteDay = await b.evaluate('({ top: window.__SKY__.world.palette.skyTop.slice(), stars: window.__SKY__.world.palette.starAlpha })');
    await b.click('#themeNight');
    await b.waitFor('window.__SKY__.world.themeMix > 0.97', 5000);
    let s = await b.state();
    assert.equal(s.theme, 'night');
    assert.ok(s.themeMix > 0.96);
    assert.equal(s.audio.theme, 'night');
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'night');
    assert.equal(await b.evaluate('document.getElementById("themeNight").classList.contains("is-active")'), true);
    assert.equal(await b.evaluate('document.getElementById("themeNight").getAttribute("aria-pressed")'), 'true');
    assert.equal(await b.evaluate('document.getElementById("themeDay").getAttribute("aria-pressed")'), 'false');
    assert.equal(await b.evaluate('document.querySelector("meta[name=theme-color]").content'), '#020617');
    const paletteNight = await b.evaluate('({ top: window.__SKY__.world.palette.skyTop.slice(), stars: window.__SKY__.world.palette.starAlpha })');
    const dayLum = paletteDay.top[0] + paletteDay.top[1] + paletteDay.top[2];
    const nightLum = paletteNight.top[0] + paletteNight.top[1] + paletteNight.top[2];
    assert.ok(nightLum < dayLum - 150, '夜空应明显暗于白昼天空');
    assert.ok(paletteNight.stars > 0.95 && paletteDay.stars < 0.05);
    // N 键切回白昼
    await b.press('KeyN');
    await b.waitFor('window.__SKY__.world.themeMix < 0.03', 5000);
    s = await b.state();
    assert.equal(s.theme, 'day');
    assert.equal(s.audio.theme, 'day');
    assert.equal(await b.evaluate('JSON.parse(localStorage.getItem("skyforge-prefs-v1")).theme'), 'day');
    // N 键切到黑夜并刷新，验证首屏与场景立即恢复黑夜
    await b.press('KeyN');
    await b.waitFor('window.__SKY__.world.themeMix > 0.97', 5000);
    await b.reload();
    s = await b.state();
    assert.equal(s.theme, 'night');
    assert.equal(s.themeMix, 1, '刷新后应立即处于黑夜场景');
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'night');
    assert.equal(await b.evaluate('document.getElementById("themeNight").getAttribute("aria-pressed")'), 'true');
    // 按钮切回白昼
    await b.click('#themeDay');
    await b.waitFor('window.__SKY__.world.themeMix < 0.03', 5000);
    assert.equal((await b.state()).theme, 'day');
  });

  await t.test('3. 飞机设计：三机型、四涂装、难度快捷键与偏好持久化', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.click('[data-airframe="arrow"]');
    await b.click('[data-livery="crimson"]');
    let s = await b.state();
    assert.equal(s.design.airframe, 'arrow');
    assert.equal(s.design.livery, 'crimson');
    assert.equal(await b.evaluate('document.getElementById("designCode").textContent'), 'A-02');
    assert.equal(await b.evaluate('document.getElementById("liveryName").textContent'), '赤焰红 CRIMSON');
    assert.equal(await b.evaluate('document.querySelector(".airframe-card.is-active").dataset.airframe'), 'arrow');
    assert.equal(await b.evaluate('document.querySelector(".livery-swatch.is-active").dataset.livery'), 'crimson');
    assert.deepEqual(await b.evaluate('JSON.parse(localStorage.getItem("skyforge-prefs-v1"))'), { theme: 'day', difficulty: 'medium', airframe: 'arrow', livery: 'crimson' });
    const models = await b.evaluate(`(() => {
      const M = window.__SKY__.models;
      const ids = Object.keys(M.player);
      return {
        count: ids.length,
        faces: ids.map((id) => M.player[id].faces.length),
        muzzles: ids.map((id) => M.player[id].muzzles.map((m) => m.z)),
        nozzles: ids.map((id) => M.player[id].nozzles.length),
        enemyFaces: Object.values(M.enemies).map((m) => m.faces.length),
        carrierFaces: M.carrier.faces.length, decals: M.carrier.decals.length,
      };
    })()`);
    assert.equal(models.count, 12, '3 种机体 × 4 种涂装共 12 个网格');
    assert.ok(models.faces.every((n) => n > 120), '每种机体都应为完整的多边形模型');
    assert.ok(models.muzzles.every((arr) => arr.length === 2 && arr.every((z) => z > 4.3)), '机炮炮口应位于机头前端');
    assert.ok(models.enemyFaces.every((n) => n > 80));
    assert.ok(models.carrierFaces > 120 && models.decals > 80, '航母应包含船体、舰岛、甲板灯具与标线贴花');
    // 键盘：E 切到雷式，Q 切回箭式，C 切换涂装
    await b.press('KeyE');
    assert.equal((await b.state()).design.airframe, 'titan');
    assert.equal(await b.evaluate('document.getElementById("designCode").textContent'), 'T-03');
    await b.press('KeyQ');
    assert.equal((await b.state()).design.airframe, 'arrow');
    await b.press('KeyC');
    assert.equal((await b.state()).design.livery, 'aurora');
    // 难度快捷键：1 / 方向键
    await b.press('Digit1');
    assert.equal((await b.state()).difficulty, 'easy');
    assert.equal(await b.evaluate('document.querySelector(".diff-card.is-active").dataset.difficulty'), 'easy');
    await b.press('ArrowRight');
    assert.equal((await b.state()).difficulty, 'medium');
    await b.press('ArrowRight');
    assert.equal((await b.state()).difficulty, 'complex');
    await b.press('ArrowLeft');
    assert.equal((await b.state()).difficulty, 'medium');
    await b.reload();
    s = await b.state();
    assert.equal(s.design.airframe, 'arrow');
    assert.equal(s.design.livery, 'aurora');
    assert.equal(s.difficulty, 'medium');
    assert.equal(await b.evaluate('document.querySelector(".airframe-card.is-active").dataset.airframe'), 'arrow');
    assert.equal(await b.evaluate('document.querySelector(".livery-swatch.is-active").dataset.livery'), 'aurora');
  });

  await t.test('4. 三档难度：4 / 8 / 12 架敌机、同屏数量与完整波次击落', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const diffs = await b.evaluate('(() => { const D = window.__SKY__.logic.DIFFICULTIES; return ["easy", "medium", "complex"].map((id) => ({ id, name: D[id].name, enemies: D[id].enemies, maxActive: D[id].maxActive })); })()');
    assert.deepEqual(diffs.map((d) => d.enemies), [4, 8, 12]);
    assert.deepEqual(diffs.map((d) => d.maxActive), [2, 3, 4]);
    assert.deepEqual(diffs.map((d) => d.name), ['简单', '中等', '复杂']);
    const expected = { easy: { total: 4, active: 2 }, medium: { total: 8, active: 3 }, complex: { total: 12, active: 4 } };
    for (const id of ['easy', 'medium', 'complex']) {
      const res = await b.evaluate(`(() => {
        const S = window.__SKY__;
        S.toMenu();
        document.querySelector('[data-difficulty="${id}"]').click();
        const selected = S.getState().difficulty;
        S.startRun();
        S.skipIntro();
        S.setNoEnemyFire(true);
        const first = S.getState();
        let ticks = 0;
        while (ticks < 2700) {
          const st = S.getState();
          if (st.state !== 'playing') break;
          if (st.enemiesAlive > 0) S.aimAtEnemy(0);
          S.fire(true);
          S.game.render(0);
          S.advance(1 / 30);
          ticks++;
        }
        S.fire(false);
        const end = S.getState();
        return {
          selected, diff: first.difficulty, total: first.enemiesTotal, firstAlive: first.enemiesAlive, firstSpawned: first.enemiesSpawned,
          firstEnemiesAhead: first.enemies.every((e) => e.z > first.player.z + 40),
          pips: document.querySelectorAll('#enemyPips i').length, enemyTotalLabel: document.getElementById('enemyTotalLabel').textContent,
          state: end.state, spawned: end.enemiesSpawned, kills: end.kills, hits: end.hits, shots: end.shots, score: end.score, alive: end.enemiesAlive,
          result: end.lastRun && end.lastRun.result, recKills: end.lastRun && end.lastRun.kills, recTotal: end.lastRun && end.lastRun.enemyTotal, recDiff: end.lastRun && end.lastRun.difficulty,
          cues: end.audio.cueCounts, ticks,
        };
      })()`);
      const exp = expected[id];
      assert.equal(res.selected, id);
      assert.equal(res.diff, id);
      assert.equal(res.total, exp.total);
      assert.equal(res.firstAlive, exp.active, id + ' 难度开局同屏敌机数应不同');
      assert.equal(res.firstSpawned, exp.active);
      assert.equal(res.firstEnemiesAhead, true, '敌机应在云层前方出现');
      assert.equal(res.pips, exp.total);
      assert.equal(res.enemyTotalLabel, '/ ' + exp.total);
      assert.equal(res.state, 'gameover');
      assert.equal(res.spawned, exp.total, '全部敌机应陆续出场');
      assert.equal(res.kills, exp.total);
      assert.equal(res.alive, 0);
      assert.equal(res.result, 'victory');
      assert.equal(res.recKills, exp.total);
      assert.equal(res.recTotal, exp.total);
      assert.equal(res.recDiff, id);
      assert.equal(res.score, 100, '命中敌机不应改变本机分数');
      assert.ok(res.hits >= exp.total && res.shots >= res.hits);
      assert.ok(res.cues.fire > 0 && res.cues.hitEnemy >= exp.total && res.cues.hitEnemyKill >= exp.total);
    }
  });

  await t.test('5. 起飞流程：海上航母甲板滑跑 → 爬升入云 → 穿出云层遭遇敌机', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const res = await b.evaluate(`(() => {
      const S = window.__SKY__;
      S.startRun({ difficulty: 'medium' });
      const start = S.getState();
      const trace = [];
      let maxCloud = 0, cloudNoEnemies = true, lastPhase = null, sawClouds = false;
      for (let i = 0; i < 90; i++) {
        const st = S.getState();
        if (st.phase !== lastPhase) {
          trace.push({ t: st.introTime, phase: st.phase, y: st.player.y, z: st.player.z, alive: st.enemiesAlive, spawned: st.enemiesSpawned, cloud: st.cloudDensity, radar: document.getElementById('radarGuide').textContent, gear: st.player.showGear });
          lastPhase = st.phase;
        }
        if (st.phase === 'clouds') { sawClouds = true; maxCloud = Math.max(maxCloud, st.cloudDensity); }
        if (st.phase !== 'combat' && (st.enemiesAlive > 0 || st.enemiesSpawned > 0)) cloudNoEnemies = false;
        if (st.state !== 'playing') break;
        S.advance(0.1);
      }
      const end = S.getState();
      const M = S.models;
      return {
        start: { state: start.state, phase: start.phase, y: start.player.y, z: start.player.z, showGear: start.player.showGear, alive: start.enemiesAlive, cam: start.camera, carrierFaces: M.carrier.faces.length, decals: M.carrier.decals.length, playerLocal: S.logic.localToWorld(S.game.player.basis, 0, 0, 0) },
        trace, maxCloud, cloudNoEnemies, sawClouds,
        end: { state: end.state, phase: end.phase, y: end.player.y, elapsed: end.elapsed, alive: end.enemiesAlive, spawned: end.enemiesSpawned, total: end.enemiesTotal, radar: document.getElementById('radarGuide').textContent, alert: document.getElementById('alert').textContent },
      };
    })()`);
    assert.equal(res.start.state, 'playing');
    assert.equal(res.start.phase, 'carrier');
    assert.ok(Math.abs(res.start.y - 10.8) < 0.25, '开局应停在航母甲板上');
    assert.ok(res.start.z < -30, '开局位于航母甲板艉部');
    assert.equal(res.start.showGear, true, '甲板滑跑时起落架放下');
    assert.equal(res.start.alive, 0, '起飞阶段无敌机');
    assert.ok(res.start.cam.z < res.start.z, '镜头位于本机后方');
    assert.ok(res.start.carrierFaces > 120 && res.start.decals > 80);
    const phases = res.trace.map((x) => x.phase);
    assert.deepEqual(phases, ['carrier', 'climb', 'clouds', 'combat'], '阶段应按 航母→爬升→云层→格斗 推进');
    const tCarrier = res.trace.find((x) => x.phase === 'carrier');
    const tClimb = res.trace.find((x) => x.phase === 'climb');
    const tClouds = res.trace.find((x) => x.phase === 'clouds');
    const tCombat = res.trace.find((x) => x.phase === 'combat');
    assert.equal(tCarrier.radar, '舰载雷达待机');
    assert.ok(tClimb.radar.includes('搜索云上信号') || tClimb.radar.includes('雷达'));
    assert.ok(tClouds.radar.includes('穿越云层') || tClouds.radar.includes('雷达'));
    assert.equal(tClouds.alive, 0);
    assert.ok(res.sawClouds && res.maxCloud > 0.75, '爬升途中应穿过浓厚云层');
    assert.equal(res.cloudNoEnemies, true, '飞入并穿出云层之前不得出现敌机');
    assert.ok(tCombat.t >= 4.1 && tCombat.t <= 4.3, '约 4.15 秒穿出云层后进入格斗');
    assert.ok(tCombat.y > 200 && tCombat.y <= 214, '格斗发生在云上高度');
    assert.ok(tCombat.alive >= 2 && tCombat.spawned >= 2, '穿出云层后遭遇敌机编队');
    assert.ok(tCombat.radar.includes('m'), '战斗中雷达应给出敌机方位与距离引导');
    assert.ok(res.end.alert.includes('穿出云层') && res.end.alert.includes('雷达'));
    assert.equal(res.end.phase, 'combat');
  });

  await t.test('6. 分数与要害规则：默认 100、非致命 -50、归零结束、三处要害立即结束', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const sums = await b.evaluate(`(() => { const T = window.__SKY__.logic.PLAYER_HIT_TABLES; const out = {}; for (const k of Object.keys(T)) out[k] = Object.values(T[k]).reduce((a, b) => a + b, 0); return out; })()`);
    for (const k of Object.keys(sums)) assert.ok(Math.abs(sums[k] - 1) < 1e-9, k + ' 命中权重之和应为 1');
    // 初始分数与第一次非致命命中
    const r1 = await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      const before = S.getState();
      const pipsBefore = document.querySelectorAll('#scorePips i.is-off').length;
      const hudBefore = document.getElementById('scoreValue').textContent;
      const r = S.hitPlayer('wing');
      const st = S.getState();
      return {
        before: { score: before.score, hud: hudBefore, pipsBefore },
        r, state: st.state, score: st.score, hud: document.getElementById('scoreValue').textContent,
        pipsOff: document.querySelectorAll('#scorePips i.is-off').length, delta: document.getElementById('scoreDelta').textContent,
        alert: document.getElementById('alert').textContent, hits: st.hits, kills: st.kills, lastRun: st.lastRun,
        log: st.audioLog.slice(-1)[0], cues: st.audio.cueCounts,
      };
    })()`);
    assert.equal(r1.before.score, 100);
    assert.equal(r1.before.hud, '100');
    assert.equal(r1.before.pipsBefore, 0);
    assert.equal(r1.r.critical, false);
    assert.equal(r1.r.gameOver, false);
    assert.equal(r1.state, 'playing');
    assert.equal(r1.score, 50);
    assert.equal(r1.hud, '50');
    assert.equal(r1.pipsOff, 1);
    assert.equal(r1.delta, '-50');
    assert.ok(r1.alert.includes('机翼') && r1.alert.includes('-50'));
    assert.equal(r1.hits, 0);
    assert.equal(r1.kills, 0);
    assert.equal(r1.lastRun, null, '未结束时不写入历史');
    assert.equal(r1.log.name, 'playerHit');
    assert.equal(r1.log.critical, false);
    assert.equal(r1.log.part, 'wing');
    assert.ok(r1.cues.playerHit >= 1);
    // 两次非致命命中 → 分数归零结束
    const r2 = await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      const a = S.hitPlayer('wing');
      const mid = S.getState();
      const b2 = S.hitPlayer('tail');
      const st = S.getState();
      return {
        a, midScore: mid.score, midState: mid.state, b2, state: st.state, score: st.score,
        result: st.lastRun && st.lastRun.result, part: st.lastRun && st.lastRun.part, recScore: st.lastRun && st.lastRun.score,
        overTitle: document.getElementById('overTitle').textContent, overScore: document.getElementById('overScore').textContent,
        overVisible: !document.getElementById('screenOver').hidden, overTone: document.getElementById('screenOver').dataset.tone,
        hits: st.hits, kills: st.kills, historyCount: st.historyCount, cues: st.audio.cueCounts,
        alert: document.getElementById('alert').textContent,
      };
    })()`);
    assert.equal(r2.a.gameOver, false);
    assert.equal(r2.midScore, 50);
    assert.equal(r2.b2.gameOver, true);
    assert.equal(r2.b2.depleted, true);
    assert.equal(r2.state, 'gameover');
    assert.equal(r2.score, 0);
    assert.equal(r2.result, 'depleted');
    assert.equal(r2.part, 'tail');
    assert.equal(r2.recScore, 0);
    assert.equal(r2.overTitle, '分数耗尽');
    assert.equal(r2.overScore, '0');
    assert.equal(r2.overVisible, true);
    assert.equal(r2.overTone, 'depleted');
    assert.equal(r2.hits, 0);
    assert.equal(r2.kills, 0);
    assert.equal(r2.historyCount, 1);
    assert.ok(r2.cues.playerHit >= 2 && r2.cues.defeat >= 1);
    // 三处要害：飞行员 / 座舱 / 燃油系统 → 立即结束且不扣分
    const partNames = { pilot: '飞行员', cockpit: '座舱', fuel: '燃油系统' };
    for (const part of ['pilot', 'cockpit', 'fuel']) {
      const r = await b.evaluate(`(() => {
        ${SETUP_COMBAT}
        const before = S.getState();
        const res = S.hitPlayer('${part}');
        const st = S.getState();
        return {
          beforeState: before.state, res, state: st.state, score: st.score, result: st.lastRun && st.lastRun.result, recPart: st.lastRun && st.lastRun.part,
          recScore: st.lastRun && st.lastRun.score, hits: st.hits, kills: st.kills,
          overTitle: document.getElementById('overTitle').textContent, overDesc: document.getElementById('overDesc').textContent,
          overScore: document.getElementById('overScore').textContent, overVisible: !document.getElementById('screenOver').hidden,
          log: st.audioLog.slice(-2), cues: st.audio.cueCounts,
        };
      })()`);
      assert.equal(r.state, 'gameover', part + ' 命中应立即结束');
      assert.equal(r.res.critical, true);
      assert.equal(r.res.gameOver, true);
      assert.equal(r.score, 100, '要害命中立即结束，不再执行 -50');
      assert.equal(r.recScore, 100);
      assert.equal(r.result, 'critical');
      assert.equal(r.recPart, part);
      assert.equal(r.overTitle, '战机失能');
      assert.ok(r.overDesc.includes(partNames[part]));
      assert.equal(r.overScore, '100');
      assert.equal(r.overVisible, true);
      assert.equal(r.hits, 0);
      assert.equal(r.kills, 0);
      const hitCue = r.log.find((l) => l.name === 'playerHit');
      assert.ok(hitCue && hitCue.critical === true && hitCue.part === part);
      assert.ok(r.cues.playerHitCritical >= 1);
      const defeat = r.log.find((l) => l.name === 'defeat');
      assert.ok(defeat, '应播放失败提示音');
    }
    // 先非致命再致命：分数保持 50，结果 critical
    const r3 = await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      S.hitPlayer('engine');
      const res = S.hitPlayer('fuel');
      const st = S.getState();
      return { res, score: st.score, result: st.lastRun.result, part: st.lastRun.part, recScore: st.lastRun.score, overScore: document.getElementById('overScore').textContent };
    })()`);
    assert.equal(r3.res.gameOver, true);
    assert.equal(r3.score, 50);
    assert.equal(r3.recScore, 50);
    assert.equal(r3.result, 'critical');
    assert.equal(r3.part, 'fuel');
    assert.equal(r3.overScore, '50');
    // 真实敌弹碰撞链路：forcedPart 控制命中部位
    const r4 = await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      S.spawnEnemyBullet({ forcedPart: 'wing' });
      S.advance(0.25);
      const mid = S.getState();
      S.spawnEnemyBullet({ forcedPart: 'cockpit' });
      S.advance(0.25);
      const end = S.getState();
      return { midState: mid.state, midScore: mid.score, endState: end.state, endScore: end.score, result: end.lastRun && end.lastRun.result, part: end.lastRun && end.lastRun.part, cues: end.audio.cueCounts };
    })()`);
    assert.equal(r4.midState, 'playing');
    assert.equal(r4.midScore, 50);
    assert.equal(r4.endState, 'gameover');
    assert.equal(r4.endScore, 50);
    assert.equal(r4.result, 'critical');
    assert.equal(r4.part, 'cockpit');
    assert.ok(r4.cues.playerHit >= 2 && r4.cues.playerHitCritical >= 1);
  });

  await t.test('6b. 分数耗尽结算弹层：方向键切换底部按钮，Enter 触发聚焦按钮', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      S.hitPlayer('wing');
      S.hitPlayer('tail');
      return true;
    })()`);
    let s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.lastRun.result, 'depleted');
    assert.equal(s.overlay.over, true);
    const init = await b.evaluate(`({
      active: document.activeElement && document.activeElement.id,
      focusCount: document.querySelectorAll('#screenOver .btn.is-focus').length,
      focusId: (document.querySelector('#screenOver .btn.is-focus') || {}).id,
      hint: document.getElementById('overKeyHint').textContent.replace(/\\s+/g, ' ').trim(),
      hintVisible: getComputedStyle(document.getElementById('overKeyHint')).display !== 'none',
      buttons: Array.from(document.querySelectorAll('#screenOver .dialog-actions--over .btn')).map((x) => ({ id: x.id, text: x.textContent.replace(/\\s+/g, ' ').trim(), disabled: x.disabled })),
      title: document.getElementById('overTitle').textContent,
    })`);
    assert.equal(init.title, '分数耗尽');
    assert.equal(init.active, 'restartBtn', '结算弹层打开时应聚焦主按钮');
    assert.equal(init.focusId, 'restartBtn');
    assert.equal(init.focusCount, 1);
    assert.equal(init.hintVisible, true);
    assert.ok(init.hint.includes('方向键切换底部按钮') && init.hint.includes('Enter'));
    assert.deepEqual(init.buttons.map((x) => x.id), ['restartBtn', 'shareRunBtn', 'overHistoryBtn', 'overMenuBtn']);
    const focusInfo = () => b.evaluate(`({ active: document.activeElement && document.activeElement.id, focusId: (document.querySelector('#screenOver .btn.is-focus') || {}).id, focusCount: document.querySelectorAll('#screenOver .btn.is-focus').length, outline: (() => { const el = document.querySelector('#screenOver .btn.is-focus'); return el ? getComputedStyle(el).outlineStyle : 'none'; })() })`);
    await b.press('ArrowRight');
    let fi = await focusInfo();
    assert.equal(fi.active, 'shareRunBtn');
    assert.equal(fi.focusId, 'shareRunBtn');
    assert.equal(fi.focusCount, 1);
    assert.notEqual(fi.outline, 'none', '键盘切换后的按钮应有可见焦点描边');
    await b.press('ArrowRight');
    assert.equal((await focusInfo()).active, 'overHistoryBtn');
    await b.press('ArrowDown');
    assert.equal((await focusInfo()).active, 'overMenuBtn');
    await b.press('ArrowRight');
    assert.equal((await focusInfo()).active, 'restartBtn', '末尾继续向右应循环到第一个按钮');
    await b.press('ArrowLeft');
    assert.equal((await focusInfo()).active, 'overMenuBtn', '第一个按钮向左应循环到最后一个按钮');
    await b.press('ArrowUp');
    assert.equal((await focusInfo()).active, 'overHistoryBtn');
    await b.press('ArrowLeft');
    assert.equal((await focusInfo()).active, 'shareRunBtn');
    // 聚焦在“分享战绩”上按 Enter → 原生激活该按钮打开分享弹层
    await b.press('Enter');
    await b.waitFor('window.__SKY__.getState().shareState.open', 3000);
    s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.overlay.share, true);
    assert.equal(s.overlay.over, false);
    await b.press('Escape');
    s = await b.state();
    assert.equal(s.shareState.open, false);
    assert.equal(s.overlay.over, true);
    // 再次聚焦“再战一局”并按 Enter → 重开新一局
    await b.evaluate(`(() => { const btn = document.getElementById('restartBtn'); window.__SKY__.ui._markBtnFocus(btn, document.getElementById('screenOver')); btn.focus(); return true; })()`);
    await b.press('ArrowLeft');
    assert.equal((await focusInfo()).active, 'overMenuBtn');
    await b.press('ArrowRight');
    assert.equal((await focusInfo()).active, 'restartBtn');
    await b.press('Enter');
    s = await b.state();
    assert.equal(s.state, 'playing', '在“再战一局”按钮上按 Enter 应开始新一局');
    assert.equal(s.phase, 'carrier');
    assert.equal(s.overlay.over, false);
    // 暂停弹层同样支持方向键切换
    await b.press('KeyP');
    assert.equal((await b.state()).state, 'paused');
    let pActive = await b.evaluate('document.activeElement && document.activeElement.id');
    assert.equal(pActive, 'resumeBtn');
    await b.press('ArrowRight');
    pActive = await b.evaluate('document.activeElement && document.activeElement.id');
    assert.equal(pActive, 'pauseRestartBtn');
    await b.press('ArrowLeft');
    assert.equal(await b.evaluate('document.activeElement && document.activeElement.id'), 'resumeBtn');
    await b.press('KeyP');
    assert.equal((await b.state()).state, 'playing');
  });

  await t.test('7. 机头机炮、命中 / 击落独立统计与对应音效（不与分数绑定）', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    // 机炮从机头炮口发射 + 发射音效
    const origin = await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      const p = S.game.player;
      S.game._firePlayerBullet();
      const b = S.game.playerBullets[0];
      const local = S.logic.worldToLocal(p.basis, b.pos);
      const st = S.getState();
      return { local, shots: st.shots, speed: Math.hypot(b.vel.x, b.vel.y, b.vel.z), cues: st.audio.cueCounts, log: st.audioLog.slice(-1)[0], velZ: b.vel.z };
    })()`);
    assert.ok(origin.local.z > 4.2, '子弹应从机头前端炮口生成');
    assert.ok(Math.abs(origin.local.x) < 0.5 && Math.abs(origin.local.y) < 0.3);
    assert.ok(origin.velZ > 300, '子弹沿机头朝向高速射出');
    assert.equal(origin.shots, 1);
    assert.equal(origin.log.name, 'fire');
    assert.ok(origin.cues.fire >= 1);
    // 正面靶机：准星锁定 → 机头机炮命中座舱 → 立即击落；hits / kills +1，score 不变
    const front = await b.evaluate(`(() => {
      const S = window.__SKY__;
      S.startRun({ difficulty: 'medium' });
      S.skipIntro();
      S.freezeSpawns(true);
      S.setNoEnemyFire(true);
      S.clearEnemies();
      const e = S.addTarget({ dx: 0, dy: 0, dz: 85, yaw: Math.PI, hp: 2, variant: 0 });
      S.aimAtEnemy(0);
      S.game.render(0);
      S.ui.update(0);
      const before = S.getState();
      const retLabel = document.getElementById('reticleLabel').textContent;
      const radarGuide = document.getElementById('radarGuide').textContent;
      let hitTicks = 0;
      for (let i = 0; i < 360; i++) {
        S.aimAtEnemy(0);
        S.game.render(0);
        S.ui.update(0);
        S.fire(true);
        S.advance(1 / 60);
        S.fire(false);
        const st = S.getState();
        if (st.kills >= 1) { hitTicks = i + 1; break; }
      }
      S.fire(false);
      S.ui.update(0);
      const st = S.getState();
      const hitEvents = S.game.audio.sfxLog.filter((l) => l.name === 'hitEnemy');
      return {
        targetId: e.id, beforeLocked: before.locked, retLabel, radarGuide, hitTicks,
        state: st.state, score: st.score, hits: st.hits, kills: st.kills, shots: st.shots, enemiesAlive: st.enemiesAlive,
        hints: document.getElementById('hitsValue').textContent, kHud: document.getElementById('killsValue').textContent,
        hitEvents, cues: st.audio.cueCounts, lastRun: st.lastRun, floatTexts: document.getElementById('floatLayer').textContent,
      };
    })()`);
    assert.ok(front.beforeLocked && front.beforeLocked.id === front.targetId, '准星靠近敌机应自动锁定');
    assert.ok(front.retLabel.includes('锁定') && front.retLabel.includes('靶机'), '准星标签应显示锁定目标');
    assert.ok(front.radarGuide.includes('已锁定'), '雷达应显示已锁定与距离');
    assert.equal(front.state, 'playing');
    assert.equal(front.score, 100, '命中 / 击落敌机不与分数绑定');
    assert.equal(front.hits, 1);
    assert.equal(front.kills, 1);
    assert.ok(front.shots >= 1 && front.shots <= 4);
    assert.equal(front.enemiesAlive, 0);
    assert.equal(front.hints, '1');
    assert.equal(front.kHud, '1');
    assert.ok(front.hitTicks < 80, '锁定后机炮应能快速命中');
    assert.ok(front.hitEvents.length >= 1);
    assert.equal(front.hitEvents[0].critical, true);
    assert.equal(front.hitEvents[0].killed, true);
    assert.equal(front.hitEvents[0].part, 'cockpit');
    assert.ok(front.cues.fire >= 1 && front.cues.hitEnemy >= 1 && front.cues.hitEnemyKill >= 1);
    assert.equal(front.lastRun, null, '空战尚未结束');
    assert.ok(front.floatTexts.includes('击落') && front.floatTexts.includes('座舱'));
    // 背面靶机：非致命尾翼命中先计 hits 不击落，第二发才击落；分数仍为 100
    const rear = await b.evaluate(`(() => {
      const S = window.__SKY__;
      S.startRun({ difficulty: 'medium' });
      S.skipIntro();
      S.freezeSpawns(true);
      S.setNoEnemyFire(true);
      S.clearEnemies();
      S.addTarget({ dx: 0, dy: 0, dz: 92, yaw: 0, hp: 2, variant: 0 });
      const events = [];
      let prevHits = 0, prevKills = 0;
      let first = null, second = null;
      for (let i = 0; i < 480; i++) {
        S.aimAtEnemy(0);
        S.game.render(0);
        S.ui.update(0);
        S.fire(true);
        S.advance(1 / 60);
        S.fire(false);
        const st = S.getState();
        if (st.hits > prevHits) {
          const hitLog = S.game.audio.sfxLog.filter((l) => l.name === 'hitEnemy');
          const ev = { hits: st.hits, kills: st.kills, score: st.score, hp: st.enemies[0] ? st.enemies[0].hp : 0, log: { ...hitLog[hitLog.length - 1] }, hitsHud: document.getElementById('hitsValue').textContent, killsHud: document.getElementById('killsValue').textContent };
          events.push(ev);
          if (!first) first = ev; else if (!second) second = ev;
        }
        prevHits = st.hits; prevKills = st.kills;
        if (st.kills >= 1 && st.hits >= 2) break;
      }
      S.fire(false);
      S.ui.update(0);
      const st = S.getState();
      return { first, second, events, final: { state: st.state, score: st.score, hits: st.hits, kills: st.kills, enemiesAlive: st.enemiesAlive, cues: st.audio.cueCounts, lastRun: st.lastRun } };
    })()`);
    assert.ok(rear.first, '第一发应命中');
    assert.equal(rear.first.log.part, 'tail', '背后命中应判定为尾翼');
    assert.equal(rear.first.log.killed, false, '非致命部位单发不应击落');
    assert.equal(rear.first.log.critical, false);
    assert.equal(rear.first.hits, 1);
    assert.equal(rear.first.kills, 0);
    assert.equal(rear.first.hp, 1);
    assert.equal(rear.first.score, 100);
    assert.equal(rear.first.hitsHud, '1');
    assert.equal(rear.first.killsHud, '0');
    assert.ok(rear.second, '第二发应命中');
    assert.equal(rear.second.kills, 1);
    assert.equal(rear.second.hits, 2);
    assert.equal(rear.second.score, 100);
    assert.equal(rear.second.log.killed, true);
    assert.equal(rear.second.log.part, 'tail');
    assert.equal(rear.second.hitsHud, '2');
    assert.equal(rear.second.killsHud, '1');
    assert.equal(rear.final.state, 'playing');
    assert.equal(rear.final.score, 100);
    assert.equal(rear.final.hits, 2);
    assert.equal(rear.final.kills, 1);
    assert.ok(rear.final.cues.hitEnemy >= 2 && rear.final.cues.hitEnemyKill >= 1);
  });

  await t.test('8. 探测雷达与自动寻敌引导：方位距离提示、F 键自动逼近目标、可随时切回手动', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const radar = await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      const e = S.addTarget({ dx: 85, dy: 26, dz: 25, yaw: Math.PI, hp: 2, dummy: true, variant: 0 });
      S.game.render(0);
      S.ui.update(0);
      const cv = document.getElementById('radarCanvas');
      const data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let nonzero = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 10) nonzero++;
      const st = S.getState();
      return {
        targetId: e.id, nonzero, contacts: document.getElementById('radarContacts').textContent,
        guide: document.getElementById('radarGuide').textContent, bearing: document.getElementById('radarBearing').textContent,
        range: document.getElementById('radarRange').textContent, findLabel: document.getElementById('findBtnLabel').textContent,
        radarVisible: getComputedStyle(document.getElementById('hudRadar')).display !== 'none',
        findRect: (() => { const r = document.getElementById('findBtn').getBoundingClientRect(); return { w: r.width, h: r.height }; })(),
      };
    })()`);
    assert.equal(radar.contacts, '1');
    assert.ok(radar.nonzero > 800, '雷达画布应绘制底盘、网格、扫描线与敌机光标');
    assert.equal(radar.radarVisible, true);
    assert.ok(radar.guide.includes('右') && radar.guide.includes('m'), '雷达应提示敌机所在方位与距离');
    assert.ok((radar.bearing.includes('右转') || radar.bearing.includes('调头')) && radar.bearing.includes('偏高'), '雷达应提示转向角度与高度差');
    assert.ok(radar.range.includes('260'));
    assert.equal(radar.findLabel, '一键寻敌 F');
    assert.ok(radar.findRect.w > 30 && radar.findRect.h >= 20);
    // 真实按下 F 键开启寻敌引导
    await b.press('KeyF');
    let s = await b.state();
    assert.equal(s.findAssist.active, true);
    assert.equal(s.findAssist.targetId, radar.targetId);
    assert.equal(await b.evaluate('document.getElementById("findBtnLabel").textContent'), '寻敌中');
    assert.equal(await b.evaluate('document.getElementById("findBtn").classList.contains("is-active")'), true);
    assert.equal(await b.evaluate('document.getElementById("findBtn").getAttribute("aria-pressed")'), 'true');
    assert.equal(await b.evaluate('document.getElementById("hudRadar").classList.contains("is-finding")'), true);
    assert.ok((await b.evaluate('document.getElementById("alert").textContent')).includes('一键寻敌已开启'));
    // 自动转向并锁定侧前方的靶机（不手动移动准星）
    const auto = await b.evaluate(`(() => {
      const S = window.__SKY__;
      const startYaw = S.game.player.yaw;
      const trace = [];
      let lockTick = -1;
      for (let i = 0; i < 300; i++) {
        S.game.render(0);
        S.ui.update(0);
        S.advance(1 / 30);
        const st = S.getState();
        if (i % 30 === 0) trace.push({ i, yaw: st.player.yaw, locked: st.locked && st.locked.id, find: st.findAssist.active, guide: document.getElementById('radarGuide').textContent, ret: document.getElementById('reticleLabel').textContent });
        if (st.locked && st.locked.id === ${JSON.stringify(radar.targetId)}) { lockTick = i; break; }
      }
      const st = S.getState();
      S.ui.update(0);
      return { startYaw, yaw: st.player.yaw, lockTick, trace, locked: st.locked, find: st.findAssist, guide: document.getElementById('radarGuide').textContent, bearing: document.getElementById('radarBearing').textContent, ret: document.getElementById('reticleLabel').textContent, shots: st.shots, score: st.score, findLabel: document.getElementById('findBtnLabel').textContent };
    })()`);
    assert.ok(auto.lockTick >= 0, '寻敌引导应自动把准星压到目标上并锁定：' + JSON.stringify(auto.trace));
    assert.ok(Math.abs(auto.yaw - auto.startYaw) > 0.35, '飞机会自动转向目标方位');
    assert.equal(auto.locked.id, radar.targetId);
    assert.equal(auto.find.active, true);
    assert.equal(auto.find.targetId, radar.targetId);
    assert.ok(auto.guide.startsWith('寻敌') && auto.guide.includes('已锁定'), '雷达引导文字应切换为寻敌锁定状态');
    assert.ok(auto.ret.startsWith('寻敌 · 锁定'), '准星标签应提示寻敌锁定');
    assert.equal(auto.shots, 0, '寻敌引导不会自动开火');
    assert.equal(auto.score, 100);
    assert.equal(auto.findLabel, '寻敌中');
    // 寻敌引导期间开火击落目标 → 没有其他敌机时自动结束引导
    const kill = await b.evaluate(`(() => {
      const S = window.__SKY__;
      let ticks = 0;
      for (let i = 0; i < 360; i++) {
        S.fire(true);
        S.game.render(0);
        S.ui.update(0);
        S.advance(1 / 60);
        ticks++;
        const st = S.getState();
        if (st.kills >= 1) break;
      }
      S.fire(false);
      S.advance(0.05);
      S.game.render(0);
      S.ui.update(0);
      const st = S.getState();
      return { ticks, state: st.state, kills: st.kills, hits: st.hits, score: st.score, find: st.findAssist, label: document.getElementById('findBtnLabel').textContent, activeCls: document.getElementById('findBtn').classList.contains('is-active'), guide: document.getElementById('radarGuide').textContent, cues: st.audio.cueCounts };
    })()`);
    assert.equal(kill.kills, 1, '寻敌锁定后开火应击落目标');
    assert.ok(kill.hits >= 1);
    assert.equal(kill.score, 100);
    assert.equal(kill.find.active, false, '空域内无敌机时寻敌引导自动结束');
    assert.equal(kill.label, '一键寻敌 F');
    assert.equal(kill.activeCls, false);
    assert.ok(kill.cues.hitEnemy >= 1 && kill.cues.lockOn >= 1);
    // 方向键手动接管会立即取消寻敌引导；按钮可切换引导
    const manual = await b.evaluate(`(() => {
      const S = window.__SKY__;
      S.clearEnemies();
      S.addTarget({ dx: -60, dy: 6, dz: 45, yaw: Math.PI, hp: 2, dummy: true, variant: 1 });
      const on = S.toggleFind(true);
      S.game.render(0); S.ui.update(0);
      const before = { active: S.getState().findAssist.active, label: document.getElementById('findBtnLabel').textContent };
      return { on, before };
    })()`);
    assert.equal(manual.on, true);
    assert.equal(manual.before.active, true);
    assert.equal(manual.before.label, '寻敌中');
    await b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'ArrowLeft', key: 'ArrowLeft', windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37 });
    await delay(70);
    s = await b.state();
    const afterKey = await b.evaluate('({ label: document.getElementById("findBtnLabel").textContent, activeCls: document.getElementById("findBtn").classList.contains("is-active"), leftKey: !!window.__SKY__.game.input.keys.ArrowLeft, mouseNx: window.__SKY__.game.input.mouseNx, mouseNy: window.__SKY__.game.input.mouseNy })');
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowLeft', key: 'ArrowLeft', windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37 });
    await delay(50);
    assert.equal(s.findAssist.active, false, '按下方向键应切回手动驾驶');
    assert.equal(afterKey.label, '一键寻敌 F');
    assert.equal(afterKey.activeCls, false);
    assert.equal(afterKey.leftKey, true);
    // 点击 HUD 上的“一键寻敌”按钮切换
    await b.clickReal('#findBtn');
    s = await b.state();
    assert.equal(s.findAssist.active, true, '点击一键寻敌按钮应开启自动寻敌');
    assert.equal(await b.evaluate('document.getElementById("findBtnLabel").textContent'), '寻敌中');
    await b.clickReal('#findBtn');
    s = await b.state();
    assert.equal(s.findAssist.active, false, '再次点击一键寻敌按钮应关闭');
    assert.equal(await b.evaluate('document.getElementById("findBtnLabel").textContent'), '一键寻敌 F');
    // 目标在正后方：自动掉头并最终锁定
    const behind = await b.evaluate(`(() => {
      const S = window.__SKY__;
      S.clearEnemies();
      const e = S.addTarget({ dx: 0, dy: 0, dz: -86, yaw: Math.PI, hp: 2, dummy: true, variant: 0 });
      const startYaw = S.game.player.yaw;
      S.toggleFind(true);
      let lockTick = -1;
      for (let i = 0; i < 330; i++) {
        S.game.render(0); S.ui.update(0); S.advance(1 / 30);
        const st = S.getState();
        if (st.locked && st.locked.id === e.id) { lockTick = i; break; }
      }
      S.ui.update(0);
      const st = S.getState();
      return { lockTick, startYaw, yaw: st.player.yaw, find: st.findAssist, guide: document.getElementById('radarGuide').textContent, targetId: e.id };
    })()`);
    assert.ok(behind.lockTick >= 0, '目标在正后方时也应自动掉头找到并锁定：' + JSON.stringify(behind));
    assert.ok(Math.abs(behind.yaw - behind.startYaw) > 1.5, '应完成大幅转向');
    assert.equal(behind.find.active, true);
    assert.equal(behind.find.targetId, behind.targetId);
    await b.evaluate('window.__SKY__.toggleFind(false); true');
  });

  await t.test('8b. 眼镜蛇机动：一键拉起机头减速，中断敌方锁定与在途炮弹，冷却后可再次触发', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const pre = await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      S.setNoEnemyFire(false);
      const e = S.addTarget({ dx: 0, dy: 0, dz: 82, yaw: Math.PI, hp: 2, dummy: false, speed: 22, variant: 0 });
      e.burstLeft = 1; e.burstTimer = 0; e.fireTimer = 0;
      S.spawnEnemyBullet({ pos: { x: S.game.player.pos.x, y: S.game.player.pos.y, z: S.game.player.pos.z + 76 }, vel: { x: 0, y: 0, z: -240 }, forcedPart: 'cockpit' });
      let guard = 0;
      while (S.getState().enemyBullets < 2 && guard < 20) { S.game.render(0); S.ui.update(0); S.advance(1 / 60); guard++; }
      S.toggleFind(true);
      S.game.render(0); S.ui.update(0);
      const st = S.getState();
      return {
        state: st.state, score: st.score, enemyBullets: st.enemyBullets, incoming: st.incoming, findActive: st.findAssist.active, guard,
        targetBurst: S.game.enemies[0] ? S.game.enemies[0].burstLeft : -1,
        button: { label: document.getElementById('cobraBtnLabel').textContent, disabled: document.getElementById('cobraBtn').disabled },
        guide: document.getElementById('radarGuide').textContent,
      };
    })()`);
    assert.equal(pre.state, 'playing');
    assert.ok(pre.enemyBullets >= 2, '触发前应有在途敌弹（被敌机锁定攻击）：' + JSON.stringify(pre));
    assert.equal(pre.findActive, true, '触发前可处于一键寻敌状态');
    assert.equal(pre.button.label, '眼镜蛇机动');
    assert.equal(pre.button.disabled, false);
    // 真实按下 C 触发眼镜蛇机动
    await b.press('KeyC');
    let s = await b.state();
    assert.equal(s.cobra.active, true, 'C 键应触发眼镜蛇机动');
    assert.ok(s.cobra.t <= 0.2);
    assert.ok(Math.abs(s.cobra.cooldown - 5.0) < 0.25);
    assert.equal(s.enemyBullets, 0, '机动开始时在途炮弹应全部被规避 / 清除');
    assert.equal(s.incoming, false);
    assert.equal(s.score, 100, '规避过程不受伤害');
    assert.equal(s.findAssist.active, false, '开启眼镜蛇机动会退出一键寻敌，避免自动转向干扰');
    const afterTrigger = await b.evaluate(`(() => {
      const S = window.__SKY__; const st = S.getState(); const e = S.game.enemies[0];
      return {
        cues: st.audio.cueCounts, log: st.audioLog.slice(-3), alert: document.getElementById('alert').textContent,
        label: document.getElementById('cobraBtnLabel').textContent, disabled: document.getElementById('cobraBtn').disabled,
        activeCls: document.getElementById('cobraBtn').classList.contains('is-active'),
        guide: document.getElementById('radarGuide').textContent, bearing: document.getElementById('radarBearing').textContent,
        reticleVisible: document.getElementById('reticle').classList.contains('is-visible'),
        burst: e ? e.burstLeft : -1, floatTexts: document.getElementById('floatLayer').textContent,
      };
    })()`);
    assert.ok(afterTrigger.cues.cobra >= 1, '应播放眼镜蛇机动的合成提示音');
    assert.ok(afterTrigger.alert.includes('眼镜蛇机动') && afterTrigger.alert.includes('锁定'));
    assert.ok(afterTrigger.label.startsWith('机动中'), 'HUD 按钮应显示机动进行中');
    assert.equal(afterTrigger.disabled, true);
    assert.equal(afterTrigger.activeCls, true);
    assert.ok(afterTrigger.guide.startsWith('眼镜蛇机动'), '雷达引导应提示正在规避');
    assert.ok(afterTrigger.bearing.includes('锁定已中断'));
    assert.equal(afterTrigger.reticleVisible, false, '机动过程中隐藏准星');
    assert.equal(afterTrigger.burst, 0, '敌机未完成的点射应被中断');
    assert.ok(afterTrigger.floatTexts.includes('眼镜蛇机动'));
    // 机动全程：机头急剧上仰、速度骤降、敌方无法开火、在途弹被清除、结束后恢复
    const flight = await b.evaluate(`(() => {
      const S = window.__SKY__;
      let peakPitch = -9, minSpeed = 999, maxT = 0, clearCheck = true, ticks = 0;
      const startZ = S.game.player.pos.z;
      let endInfo = null;
      for (let i = 0; i < 160; i++) {
        const st = S.getState();
        peakPitch = Math.max(peakPitch, st.player.pitch);
        minSpeed = Math.min(minSpeed, st.player.speed);
        maxT = Math.max(maxT, st.cobra.t);
        if (st.cobra.active) {
          // 模拟敌机在机动中持续尝试开火，并额外注入一发在途弹
          const e = S.game.enemies[0];
          if (e) { e.fireTimer = -0.1; e.fireTimer = 0; }
          if (i % 17 === 5) S.spawnEnemyBullet({ pos: { x: S.game.player.pos.x, y: S.game.player.pos.y, z: S.game.player.pos.z + 14 }, vel: { x: 0, y: 0, z: -260 }, forcedPart: 'pilot' });
        }
        S.game.render(0); S.ui.update(0); S.advance(1 / 60);
        ticks++;
        const st2 = S.getState();
        if (st.cobra.active && (st2.enemyBullets > 0 || st2.score !== 100 || st2.state !== 'playing')) clearCheck = false;
        if (!st2.cobra.active) { endInfo = { ticks, score: st2.score, state: st2.state, pitch: st2.player.pitch, speed: st2.player.speed, cooldown: st2.cobra.cooldown, yaw: st2.player.yaw, z: st2.player.z }; break; }
      }
      // 机动测试结束后立刻净空，避免后续真实时间帧里残留敌机继续开火
      S.freezeSpawns(true); S.setNoEnemyFire(true); S.clearEnemies();
      const st = S.getState();
      S.ui.update(0);
      return { peakPitch, minSpeed, maxT, clearCheck, ticks, endInfo, movedZ: st.player.z - startZ, active: st.cobra.active, cooldown: st.cobra.cooldown, score: st.score, state: st.state, label: document.getElementById('cobraBtnLabel').textContent, disabled: document.getElementById('cobraBtn').disabled, coolingCls: document.getElementById('cobraBtn').classList.contains('is-cooling'), guide: document.getElementById('radarGuide').textContent, cues: st.audio.cueCounts };
    })()`);
    assert.ok(flight.peakPitch > 0.85, '机动中机头应拉到接近垂直的高仰角，实测 ' + flight.peakPitch);
    assert.ok(flight.minSpeed < 22, '机动中速度应骤降失速，实测 ' + flight.minSpeed);
    assert.ok(flight.maxT > 1.2 && flight.maxT <= 1.5, '机动持续时间约 1.45 秒');
    assert.equal(flight.clearCheck, true, '机动全程敌弹不得命中，分数保持 100');
    assert.ok(flight.endInfo, '机动应在持续时间内结束');
    assert.equal(flight.endInfo.state, 'playing');
    assert.equal(flight.endInfo.score, 100);
    assert.ok(Math.abs(flight.endInfo.pitch) < 0.06, '改出后俯仰应恢复到触发前');
    assert.ok(Math.abs(flight.endInfo.speed - 56) < 1.5, '改出后应恢复巡航速度');
    assert.ok(flight.endInfo.cooldown > 2.5 && flight.endInfo.cooldown < 4.2, '冷却从 5 秒开始持续计时');
    assert.equal(flight.active, false);
    assert.ok(flight.label.startsWith('冷却'), '结束后按钮应显示冷却倒计时');
    assert.equal(flight.disabled, true);
    assert.equal(flight.coolingCls, true);
    assert.ok(!flight.guide.startsWith('眼镜蛇机动'), '结束后雷达恢复常规敌机引导');
    assert.ok(flight.movedZ > 15, '机动过程中仍沿动量方向前进');
    // 冷却期间无法再次触发，并给出提示
    await b.press('KeyC');
    s = await b.state();
    assert.equal(s.cobra.active, false, '冷却期间不能再次触发眼镜蛇机动');
    const coolToast = await b.evaluate('document.getElementById("toast").textContent');
    assert.ok(coolToast.includes('冷却'));
    // 等待冷却结束 → 按钮恢复可用 → 再次按键可触发
    const recharged = await b.evaluate(`(() => {
      const S = window.__SKY__;
      S.freezeSpawns(true); S.clearEnemies(); S.ui.update(0);
      S.advance(3.6);
      S.ui.update(0);
      const st = S.getState();
      return { active: st.cobra.active, cooldown: st.cobra.cooldown, ready: st.cobra.ready, label: document.getElementById('cobraBtnLabel').textContent, disabled: document.getElementById('cobraBtn').disabled, coolingCls: document.getElementById('cobraBtn').classList.contains('is-cooling') };
    })()`);
    assert.equal(recharged.cooldown, 0);
    assert.equal(recharged.ready, true);
    assert.equal(recharged.label, '眼镜蛇机动');
    assert.equal(recharged.disabled, false);
    assert.equal(recharged.coolingCls, false);
    await b.press('KeyC');
    s = await b.state();
    assert.equal(s.cobra.active, true, '冷却结束后应能再次触发');
    // 点击 HUD 按钮同样可以触发（新一局）
    await b.evaluate('window.__SKY__.startRun({ difficulty: "medium" }); window.__SKY__.skipIntro(); true');
    await delay(80);
    await b.clickReal('#cobraBtn');
    s = await b.state();
    assert.equal(s.cobra.active, true, '点击 HUD 的眼镜蛇机动按钮应触发机动');
    assert.equal(await b.evaluate('document.getElementById("cobraBtnLabel").textContent').then((x) => x.startsWith('机动中')), true);
    await b.evaluate('window.__SKY__.pause(); true');
    assert.equal((await b.state()).state, 'paused');
  });

  await t.test('9. 暂停 / 继续 / 静音与暂停面板按钮', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      S.addTarget({ dx: 20, dy: 2, dz: 100, yaw: Math.PI, hp: 2, dummy: true });
      S.advance(0.4);
      return true;
    })()`);
    // P 暂停
    await b.press('KeyP');
    let s = await b.state();
    assert.equal(s.state, 'paused');
    assert.equal(s.overlay.pause, true);
    assert.equal(s.overlay.over, false);
    assert.equal(s.audio.mode, 'paused');
    assert.equal(await b.evaluate('document.getElementById("screenPause").hidden'), false);
    assert.equal(await b.evaluate('document.getElementById("pauseScore").textContent'), '100');
    assert.equal(await b.evaluate('document.getElementById("pauseHits").textContent'), '0');
    assert.equal(await b.evaluate('document.getElementById("pauseKills").textContent'), '0');
    const snap = { t: s.combatTime, e: s.enemies.map((x) => [x.x, x.y, x.z]), elapsed: s.elapsed };
    await delay(350);
    s = await b.state();
    assert.equal(s.combatTime, snap.t, '暂停时游戏时间冻结');
    assert.deepEqual(s.enemies.map((x) => [x.x, x.y, x.z]), snap.e, '暂停时敌机位置冻结');
    assert.equal(s.elapsed, snap.elapsed);
    assert.equal(await b.evaluate('window.__SKY__.advance(0.5).state'), 'paused', '暂停期间推进无效');
    // P 继续
    await b.press('KeyP');
    await delay(180);
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.audio.mode, 'combat');
    assert.ok(s.combatTime > snap.t, '继续后时间恢复流动');
    // 暂停按钮 + Esc
    await b.click('#pauseBtn');
    assert.equal((await b.state()).state, 'paused');
    assert.equal(await b.evaluate('document.getElementById("pauseLabel").textContent'), '继续');
    await b.press('Escape');
    assert.equal((await b.state()).state, 'playing');
    await b.press('Escape');
    assert.equal((await b.state()).state, 'paused');
    await b.press('Escape');
    assert.equal((await b.state()).state, 'playing');
    // M 静音切换
    await b.press('KeyM');
    s = await b.state();
    assert.equal(s.audio.muted, true);
    assert.equal(await b.evaluate('document.getElementById("soundBtn").classList.contains("is-muted")'), true);
    assert.equal(await b.evaluate('document.getElementById("soundBtn").getAttribute("aria-pressed")'), 'false');
    assert.equal(await b.evaluate('document.getElementById("soundLabel").textContent'), '音效 关');
    await b.press('KeyM');
    s = await b.state();
    assert.equal(s.audio.muted, false);
    assert.equal(await b.evaluate('document.getElementById("soundLabel").textContent'), '音效 开');
    // 暂停 → 打开航迹档案 → 关闭后回到暂停面板 → 重新出航；再次暂停 → 返回机库
    await b.press('KeyP');
    await b.click('#pauseHistoryBtn');
    s = await b.state();
    assert.equal(s.state, 'paused');
    assert.equal(s.overlay.history, true);
    assert.equal(s.overlay.pause, false);
    await b.click('#historyCloseBtn');
    s = await b.state();
    assert.equal(s.overlay.history, false);
    assert.equal(s.overlay.pause, true);
    await b.click('#pauseRestartBtn');
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.phase, 'carrier');
    assert.equal(s.overlay.pause, false);
    await b.click('#pauseBtn');
    await b.click('#pauseMenuBtn');
    s = await b.state();
    assert.equal(s.state, 'menu');
    assert.equal(s.overlay.menu, true);
    assert.equal(s.overlay.pause, false);
  });

  await t.test('10. Web Audio：首次交互解锁、全程背景音乐（菜单 / 起飞 / 格斗 / 暂停 / 结算）与三类提示音', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    let s = await b.state();
    assert.equal(s.audio.unlocked, false);
    // 首次真实点击画面解锁音频
    await b.clickAt(620, 420);
    await delay(750);
    s = await b.state();
    assert.equal(s.audio.unlocked, true, '首次交互后应解锁 Web Audio');
    assert.equal(s.audio.failed, false);
    assert.equal(s.audio.ctxState, 'running');
    assert.equal(s.audio.mode, 'menu');
    assert.ok(s.audio.musicStepsScheduled >= 2, '主菜单即开始调度背景音乐');
    assert.ok(s.audio.scheduledNotes > 0);
    assert.equal(s.audio.lastError, null);
    assert.equal(await b.evaluate('document.getElementById("audioHint").hidden'), true);
    const rmsMenu = await b.evaluate('window.__SKY__.audioRms()');
    assert.ok(rmsMenu > 0.0004, '主菜单应输出背景音乐信号，rms=' + rmsMenu);
    const stepsMenu = s.audio.musicStepsScheduled;
    await delay(450);
    assert.ok((await b.state()).audio.musicStepsScheduled > stepsMenu, '背景音乐应持续推进');
    // 点击开始出航
    await b.clickReal('#startBtn');
    await delay(600);
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.audio.mode, 'intro');
    assert.ok(s.audio.cueCounts.start >= 1 && s.audio.cueCounts.takeoff >= 1);
    assert.ok(s.audio.musicStepsScheduled > stepsMenu, '起飞阶段背景音乐继续');
    const rmsIntro = await b.evaluate('window.__SKY__.audioRms()');
    assert.ok(rmsIntro > 0.0004, '起飞阶段应有引擎 / 音乐信号，rms=' + rmsIntro);
    // 进入格斗、锁定射击与命中提示音
    await b.evaluate(`(() => { const S = window.__SKY__; S.skipIntro(); S.freezeSpawns(true); S.setNoEnemyFire(true); S.clearEnemies(); S.addTarget({ dx: 0, dy: 0, dz: 82, yaw: Math.PI, hp: 2, dummy: true }); return true; })()`);
    await delay(180);
    assert.equal((await b.state()).audio.mode, 'combat');
    const cues = await b.evaluate(`(() => {
      const S = window.__SKY__;
      for (let i = 0; i < 240; i++) {
        S.aimAtEnemy(0); S.game.render(0); S.ui.update(0); S.fire(true); S.advance(1 / 60); S.fire(false);
        if (S.getState().kills >= 1) break;
      }
      S.fire(false);
      const st = S.getState();
      return { cues: st.audio.cueCounts, log: st.audioLog.slice(-8), lastError: st.audio.lastError, mode: st.audio.mode };
    })()`);
    assert.ok(cues.cues.fire >= 1, '发射子弹应触发机炮音效');
    assert.ok(cues.cues.hitEnemy >= 1 && cues.cues.hitEnemyKill >= 1, '命中 / 击落敌机应触发命中音效');
    assert.ok(cues.cues.lockOn >= 1);
    assert.equal(cues.lastError, null);
    await delay(350);
    const rmsCombat = await b.evaluate('window.__SKY__.audioRms()');
    assert.ok(rmsCombat > 0.0004, '格斗阶段背景音乐持续输出，rms=' + rmsCombat);
    const gainCombat = (await b.state()).audio.musicGain;
    // 本机受创与致命命中音效
    const hit = await b.evaluate(`(() => {
      const S = window.__SKY__;
      S.hitPlayer('wing');
      const mid = S.getState();
      S.hitPlayer('fuel');
      const end = S.getState();
      return { midScore: mid.score, midMode: mid.audio.mode, endState: end.state, endMode: end.audio.mode, cues: end.audio.cueCounts, log: end.audioLog.slice(-5), lastError: end.audio.lastError };
    })()`);
    assert.equal(hit.midScore, 50);
    assert.equal(hit.midMode, 'combat');
    assert.equal(hit.endState, 'gameover');
    assert.equal(hit.endMode, 'over');
    assert.ok(hit.cues.playerHit >= 2 && hit.cues.playerHitCritical >= 1 && hit.cues.defeat >= 1);
    assert.ok(hit.log.some((l) => l.name === 'playerHit' && l.critical === true && l.part === 'fuel'));
    assert.equal(hit.lastError, null);
    const stepsOver = (await b.state()).audio.musicStepsScheduled;
    await delay(650);
    s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.ok(s.audio.musicStepsScheduled > stepsOver, '结算界面背景音乐应继续播放');
    const rmsOver = await b.evaluate('window.__SKY__.audioRms()');
    assert.ok(rmsOver > 0.0004, '结算界面应持续输出配乐，rms=' + rmsOver);
    // 暂停时配乐压低但调度不中断
    await b.evaluate('(() => { const S = window.__SKY__; S.startRun({ difficulty: "easy" }); S.skipIntro(); return true; })()');
    await delay(420);
    s = await b.state();
    assert.equal(s.audio.mode, 'combat');
    const combatGain = s.audio.musicGain;
    assert.ok(combatGain > gainCombat * 0.7);
    const stepsBeforePause = s.audio.musicStepsScheduled;
    await b.evaluate('window.__SKY__.pause(); true');
    await delay(550);
    s = await b.state();
    assert.equal(s.audio.mode, 'paused');
    assert.ok(s.audio.musicStepsScheduled > stepsBeforePause, '暂停时配乐调度不中断');
    assert.ok(s.audio.musicGain < combatGain * 0.55, '暂停时配乐音量应压低');
    await b.evaluate('window.__SKY__.resume(); true');
    await delay(500);
    s = await b.state();
    assert.equal(s.audio.mode, 'combat');
    assert.ok(s.audio.musicGain > combatGain * 0.7, '恢复后配乐音量回升');
    // 静音按钮作用于主增益而不停止调度
    await b.click('#soundBtn');
    await delay(240);
    s = await b.state();
    assert.equal(s.audio.muted, true);
    assert.ok(s.audio.masterGain < 0.05, '静音后主增益应接近 0');
    const stepsMuted = s.audio.musicStepsScheduled;
    await delay(300);
    s = await b.state();
    assert.ok(s.audio.musicStepsScheduled > stepsMuted, '静音时背景音乐调度不中断');
    await b.click('#soundBtn');
    await delay(300);
    s = await b.state();
    assert.equal(s.audio.muted, false);
    assert.ok(s.audio.masterGain > 0.6, '取消静音后主增益恢复');
  });

  await t.test('11. 历史战绩：自动记录、统计、排行榜、本局高亮、持久化、清空与脏数据容错', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.waitFor('document.fonts.status === "loaded"', 5000);
    assert.ok((await b.evaluate('document.getElementById("menuRecordHint").textContent')).includes('尚无出航记录'));
    // 空档案弹层
    await b.click('#menuHistoryBtn');
    let dom = await b.evaluate(`({
      open: !document.getElementById('screenHistory').hidden, menuHidden: document.getElementById('screenMenu').hidden,
      tiles: document.querySelectorAll('#historySummary .sum-tile').length,
      boardEmpty: !!document.querySelector('#historyBoard .empty-row'), listEmpty: !!document.querySelector('#historyList .empty-row'),
      shareDisabled: document.getElementById('shareCareerBtn').disabled, clearDisabled: document.getElementById('historyClearBtn').disabled,
      count: document.getElementById('historyCountLabel').textContent,
    })`);
    assert.equal(dom.open, true);
    assert.equal(dom.menuHidden, true);
    assert.equal(dom.tiles, 6);
    assert.equal(dom.boardEmpty, true);
    assert.equal(dom.listEmpty, true);
    assert.equal(dom.shareDisabled, true);
    assert.equal(dom.clearDisabled, true);
    assert.ok(dom.count.includes('0 条'));
    await b.click('#historyCloseBtn');
    assert.equal((await b.state()).overlay.menu, true);
    // 生成三局不同结果的战绩
    const created = await b.evaluate(`(async () => {
      const S = window.__SKY__;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      // A：简单难度全灭（4 击落 / 4 命中 / 100 分）
      S.startRun({ difficulty: 'easy' }); S.skipIntro(); S.forceVictory();
      await wait(15);
      const a = S.getState();
      // B：中等难度先伤机翼再中座舱（50 分，要害结束，0 击落）
      S.startRun({ difficulty: 'medium' }); S.skipIntro(); S.freezeSpawns(true); S.setNoEnemyFire(true); S.clearEnemies();
      S.hitPlayer('wing'); S.hitPlayer('cockpit');
      await wait(15);
      const b2 = S.getState();
      // C：中等难度两次非致命命中（0 分耗尽）
      S.startRun({ difficulty: 'medium' }); S.skipIntro(); S.freezeSpawns(true); S.setNoEnemyFire(true); S.clearEnemies();
      S.hitPlayer('wing'); S.hitPlayer('tail');
      await wait(15);
      const c = S.getState();
      return {
        a: { rec: a.lastRun, rank: a.lastRank, newRecord: a.lastNewRecord },
        b: { rec: b2.lastRun, rank: b2.lastRank, newRecord: b2.lastNewRecord },
        c: { rec: c.lastRun, rank: c.lastRank, newRecord: c.lastNewRecord, historyCount: c.historyCount },
        stats: S.game.getHistoryStats(), board: S.game.getLeaderboard(5), stored: JSON.parse(localStorage.getItem('skyforge-history-v1')),
      };
    })()`);
    assert.equal(created.a.rec.result, 'victory');
    assert.equal(created.a.rec.kills, 4);
    assert.equal(created.a.rec.hits, 4);
    assert.equal(created.a.rec.shots, 4);
    assert.equal(created.a.rec.score, 100);
    assert.equal(created.a.rec.difficulty, 'easy');
    assert.equal(created.a.rec.enemyTotal, 4);
    assert.equal(created.a.rank, 1);
    assert.equal(created.a.newRecord, true);
    assert.equal(created.b.rec.result, 'critical');
    assert.equal(created.b.rec.part, 'cockpit');
    assert.equal(created.b.rec.score, 50);
    assert.equal(created.b.rec.kills, 0);
    assert.equal(created.b.rank, 2);
    assert.equal(created.b.newRecord, false);
    assert.equal(created.c.rec.result, 'depleted');
    assert.equal(created.c.rec.part, 'tail');
    assert.equal(created.c.rec.score, 0);
    assert.equal(created.c.rank, 3);
    assert.equal(created.c.newRecord, false);
    assert.equal(created.c.historyCount, 3);
    assert.equal(created.stats.missions, 3);
    assert.equal(created.stats.totalKills, 4);
    assert.equal(created.stats.totalHits, 4);
    assert.equal(created.stats.victories, 1);
    assert.equal(created.stats.winRate, 33);
    assert.equal(created.stats.hitRate, 100);
    assert.equal(created.stats.bestKills, 4);
    assert.deepEqual(created.board.map((r) => r.rank), [1, 2, 3]);
    assert.deepEqual(created.board.map((r) => r.id), [created.a.rec.id, created.b.rec.id, created.c.rec.id]);
    assert.equal(created.stored.length, 3);
    // 在结束界面按 L 打开航迹档案
    await b.press('KeyL');
    dom = await b.evaluate(`({
      state: window.__SKY__.getState().state, overlay: window.__SKY__.getState().overlay,
      tiles: Array.from(document.querySelectorAll('#historySummary .sum-tile')).map((el) => ({ label: el.querySelector('span').textContent, value: el.querySelector('strong').textContent })),
      boardRows: Array.from(document.querySelectorAll('#historyBoard .board-row')).map((el) => ({ title: el.querySelector('.board-title').textContent.trim(), sub: el.querySelector('.board-sub').textContent, kills: el.querySelector('.board-kills strong').textContent, last: el.classList.contains('is-last') })),
      histRows: Array.from(document.querySelectorAll('#historyList .hist-row')).map((el) => ({ text: el.textContent.replace(/\\s+/g, ' ').trim(), last: el.classList.contains('is-last'), result: el.dataset.result })),
      count: document.getElementById('historyCountLabel').textContent,
      shareDisabled: document.getElementById('shareCareerBtn').disabled, clearDisabled: document.getElementById('historyClearBtn').disabled,
    })`);
    assert.equal(dom.state, 'gameover');
    assert.equal(dom.overlay.history, true);
    assert.equal(dom.overlay.over, false);
    assert.equal(dom.tiles.length, 6);
    const tileMap = Object.fromEntries(dom.tiles.map((x) => [x.label, x.value]));
    assert.equal(tileMap['出航次数'], '3');
    assert.equal(tileMap['累计击落'], '4');
    assert.equal(tileMap['累计命中'], '4');
    assert.equal(tileMap['命中率'], '100%');
    assert.equal(tileMap['任务完成'], '1');
    assert.equal(tileMap['最佳击落'], '4');
    assert.equal(dom.boardRows.length, 3);
    assert.ok(dom.boardRows[0].title.includes('简单难度') && dom.boardRows[0].title.includes('空域肃清'));
    assert.equal(dom.boardRows[0].title.includes('本局'), false, '本局标记只应出现在最近一局（C）上');
    assert.equal(dom.boardRows[0].kills, '4');
    assert.equal(dom.boardRows[0].last, false);
    assert.ok(dom.boardRows[1].title.includes('中等难度') && dom.boardRows[1].title.includes('战机失能'));
    assert.ok(dom.boardRows[2].title.includes('分数耗尽') && dom.boardRows[2].title.includes('本局'));
    assert.equal(dom.boardRows[2].last, true);
    assert.equal(dom.histRows.length, 3);
    assert.equal(dom.histRows[0].last, true);
    assert.equal(dom.histRows[0].result, 'depleted');
    assert.ok(dom.histRows[0].text.includes('命中 0') && dom.histRows[0].text.includes('击落 0/8'));
    assert.ok(dom.histRows[1].text.includes('命中 0') && dom.histRows[1].text.includes('分数') === false); // 行内显示分数为独立右侧
    assert.ok(dom.histRows[2].text.includes('命中 4') && dom.histRows[2].text.includes('击落 4/4'));
    assert.equal(dom.shareDisabled, false);
    assert.equal(dom.clearDisabled, false);
    assert.ok(dom.count.includes('3 条'));
    // 关闭档案、返回机库并刷新页面：历史与统计持久化
    await b.press('KeyL');
    assert.equal((await b.state()).overlay.over, true);
    await b.press('Escape');
    assert.equal((await b.state()).overlay.menu, true);
    const hint = await b.evaluate('document.getElementById("menuRecordHint").textContent');
    assert.ok(hint.includes('3 次出航') && hint.includes('累计击落 4 架'));
    assert.equal(await b.evaluate('document.querySelector("[data-best=easy]").textContent'), '最佳：4 击落 · 已肃清');
    await b.reload();
    await b.click('#menuHistoryBtn');
    assert.equal((await b.evaluate('document.querySelectorAll("#historyList .hist-row").length')), 3);
    assert.equal((await b.evaluate('document.getElementById("historySummary").textContent')).includes('33'), true);
    // 两步确认清空
    await b.click('#historyClearBtn');
    assert.equal(await b.evaluate('document.getElementById("historyClearBtn").textContent'), '再次点击确认清空');
    assert.equal(await b.evaluate('window.__SKY__.getState().historyCount'), 3, '第一次点击仅进入确认状态');
    await b.click('#historyClearBtn');
    dom = await b.evaluate(`({
      count: window.__SKY__.getState().historyCount, stored: localStorage.getItem('skyforge-history-v1'),
      boardEmpty: !!document.querySelector('#historyBoard .empty-row'), listEmpty: !!document.querySelector('#historyList .empty-row'),
      shareDisabled: document.getElementById('shareCareerBtn').disabled, clearDisabled: document.getElementById('historyClearBtn').disabled,
      toast: document.getElementById('toast').textContent,
    })`);
    assert.equal(dom.count, 0);
    assert.equal(dom.stored, '[]');
    assert.equal(dom.boardEmpty, true);
    assert.equal(dom.listEmpty, true);
    assert.equal(dom.shareDisabled, true);
    assert.equal(dom.clearDisabled, true);
    assert.ok(dom.toast.includes('已清空'));
    await b.click('#historyCloseBtn');
    await b.reload();
    assert.equal((await b.state()).historyCount, 0);
    assert.ok((await b.evaluate('document.getElementById("menuRecordHint").textContent')).includes('尚无出航记录'));
    // 脏数据与容错
    await b.evaluate('localStorage.setItem("skyforge-history-v1", "{bad json"); true');
    await b.reload();
    assert.equal((await b.state()).historyCount, 0);
    const dirty = await b.evaluate(`(async () => {
      const arr = [];
      for (let i = 0; i < 12; i++) arr.push({ id: 'x' + i, date: 1798000000000 + i * 1000, difficulty: i % 2 ? 'complex' : 'weird', airframe: 'nope', livery: 'nope', theme: 'mars', score: 100 - i * 10, hits: 10 - i, kills: 6 - (i % 4), shots: 20, enemyTotal: 8, result: i === 0 ? 'victory' : 'whatever', part: 'wing', duration: 30 + i });
      arr.push(null, 42, 'junk', { id: 'bad', kills: 'NaN' });
      localStorage.setItem('skyforge-history-v1', JSON.stringify(arr));
      return true;
    })()`);
    assert.equal(dirty, true);
    await b.reload();
    const clean = await b.evaluate(`(() => { const S = window.__SKY__; const lb = S.game.getLeaderboard(); return { count: S.getState().historyCount, len: S.game.history.length, top: lb[0], allValid: S.game.history.every((r) => typeof r.kills === 'number' && Number.isFinite(r.kills) && typeof r.score === 'number'), sorted: lb.every((r, i, a) => i === 0 || a[i - 1].kills > r.kills || (a[i - 1].kills === r.kills && a[i - 1].hits >= r.hits)) }; })()`);
    assert.ok(clean.count >= 10 && clean.count <= 16);
    assert.equal(clean.allValid, true);
    assert.equal(clean.sorted, true);
    assert.equal(clean.top.kills, 6);
    assert.equal(clean.top.hits, 10);
    assert.equal(clean.top.difficulty, 'medium', '非法难度 weird 应回退为默认 medium');
    assert.equal(clean.top.theme, 'day');
    // 纯函数排序规则：击落 → 命中 → 分数 → 先达成
    const order = await b.evaluate(`(() => {
      const c = window.__SKY__.logic.compareRecords;
      const rows = [
        { id: 'a', kills: 2, hits: 5, score: 100, date: 300 },
        { id: 'b', kills: 3, hits: 1, score: 50, date: 400 },
        { id: 'c', kills: 2, hits: 6, score: 50, date: 500 },
        { id: 'd', kills: 2, hits: 6, score: 100, date: 600 },
        { id: 'e', kills: 2, hits: 6, score: 100, date: 200 },
      ];
      return rows.slice().sort(c).map((r) => r.id).join(',');
    })()`);
    assert.equal(order, 'b,e,d,c,a');
    await b.evaluate('try { localStorage.removeItem("skyforge-history-v1"); } catch (e) {} true');
    await b.reload();
  });

  await t.test('12. 本局战报分享：海报绘制、文案、范围切换、昼夜换色、复制 / 保存 / 系统分享与按键隔离', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.waitFor('document.fonts.status === "loaded"', 5000);
    await b.evaluate(`(() => { const S = window.__SKY__; S.startRun({ difficulty: 'easy' }); S.skipIntro(); S.forceVictory(); return true; })()`);
    await delay(260);
    let s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.overlay.over, true);
    const beforeText = await b.evaluate(`({
      overTag: document.getElementById('overTag').textContent, overTitle: document.getElementById('overTitle').textContent,
      overHits: document.getElementById('overHits').textContent, overKills: document.getElementById('overKills').textContent,
      overScore: document.getElementById('overScore').textContent, overDiff: document.getElementById('overDiff').textContent,
      overDesign: document.getElementById('overDesign').textContent, badges: document.getElementById('overBadges').textContent,
    })`);
    assert.equal(beforeText.overTitle, '空域肃清');
    assert.equal(beforeText.overHits, '4');
    assert.equal(beforeText.overKills, '4/4');
    assert.equal(beforeText.overScore, '100');
    assert.ok(beforeText.overDiff.includes('简单'));
    assert.ok(beforeText.overDesign.includes('隼式'));
    assert.ok(beforeText.badges.includes('新纪录') && beforeText.badges.includes('第 1 名') && beforeText.badges.includes('命中 4 次'));
    // 打开本局分享
    await b.click('#shareRunBtn');
    await b.waitFor('window.__SKY__.getState().shareState.open && !window.__SKY__.getState().shareState.opening', 5000);
    await b.waitFor('window.__SKY__.getState().shareState.hasBlob', 5000);
    const share = await b.evaluate(`(() => {
      const S = window.__SKY__.getState();
      const cv = document.getElementById('shareCanvas');
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let sum = 0, n = 0; const colors = new Set();
      for (let y = 0; y < cv.height; y += 60) for (let x = 0; x < cv.width; x += 60) { const i = (y * cv.width + x) * 4; sum += d[i] + d[i + 1] + d[i + 2]; n++; colors.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); }
      return {
        overlay: S.overlay, share: S.shareState, text: document.getElementById('shareText').textContent,
        canvas: { w: cv.width, h: cv.height, avg: sum / (n * 3), colors: colors.size, aria: cv.getAttribute('aria-label'), dataUrlLen: cv.toDataURL('image/png').length },
        scopeRun: document.getElementById('shareScopeRun').classList.contains('is-active'), scopeRunDisabled: document.getElementById('shareScopeRun').disabled, scopeCareerDisabled: document.getElementById('shareScopeCareer').disabled,
        desc: document.getElementById('shareDesc').textContent, nativeHidden: document.getElementById('shareNativeBtn').hidden, hasShare: typeof navigator.share === 'function',
        copyExists: !!document.getElementById('shareCopyBtn') && !!document.getElementById('shareSaveBtn'),
      };
    })()`);
    assert.equal(share.overlay.share, true);
    assert.equal(share.overlay.over, false);
    assert.equal(share.overlay.history, false);
    assert.equal(share.share.scope, 'run');
    assert.equal(share.share.payloadMode, 'run');
    assert.equal(share.scopeRun, true);
    assert.equal(share.scopeRunDisabled, false);
    assert.equal(share.scopeCareerDisabled, false);
    assert.equal(share.canvas.w, 1080);
    assert.equal(share.canvas.h, 1440);
    assert.ok(share.canvas.avg > 15 && share.canvas.colors > 25, '1080×1440 海报应绘制出实际画面');
    assert.ok(share.canvas.dataUrlLen > 20000, '海报应为非空白 PNG');
    assert.ok(share.canvas.aria.includes('4') && share.canvas.aria.includes('100'));
    assert.ok(share.desc.includes('本局战报'));
    assert.equal(share.nativeHidden, !share.hasShare);
    assert.equal(share.copyExists, true);
    assert.ok(share.text.includes('【苍穹铸翼 · SKYFORGE】简单难度 · 空域肃清'));
    assert.ok(share.text.includes('最终分数 100') && share.text.includes('命中 4 次') && share.text.includes('击落 4/4 架'));
    assert.ok(share.text.includes('本地排行榜第 1 名') && share.text.includes('刷新个人最佳战绩'));
    assert.ok(share.text.includes('生涯累计：出航 1 次') && share.text.includes('https://github.com/flyfox-game/plane'));
    const dayPoster = share.canvas.dataUrlLen;
    // 切换到生涯档案
    await b.click('#shareScopeCareer');
    await b.waitFor('window.__SKY__.getState().shareState.scope === "career" && window.__SKY__.getState().shareState.hasBlob', 5000);
    const careerDom = await b.evaluate(`(() => {
      const S = window.__SKY__.getState();
      const cv = document.getElementById('shareCanvas');
      return { scope: S.shareState.scope, payloadMode: S.shareState.payloadMode, text: document.getElementById('shareText').textContent, aria: cv.getAttribute('aria-label'), len: cv.toDataURL('image/png').length, desc: document.getElementById('shareDesc').textContent, runActive: document.getElementById('shareScopeRun').classList.contains('is-active'), careerActive: document.getElementById('shareScopeCareer').classList.contains('is-active') };
    })()`);
    assert.equal(careerDom.scope, 'career');
    assert.equal(careerDom.payloadMode, 'career');
    assert.ok(careerDom.text.includes('【苍穹铸翼 · SKYFORGE】我的航迹档案'));
    assert.ok(careerDom.text.includes('出航 1 次') && careerDom.text.includes('累计击落 4 架') && careerDom.text.includes('单局最佳击落 4 架'));
    assert.ok(careerDom.text.includes('最近战绩') && careerDom.text.includes('空域肃清') && careerDom.text.includes('https://github.com/flyfox-game/plane'));
    assert.ok(careerDom.aria.includes('出航 1 次') && careerDom.aria.includes('累计击落 4 架'));
    assert.ok(careerDom.desc.includes('生涯档案'));
    assert.notEqual(careerDom.len, dayPoster, '切换分享范围后海报应重绘');
    await b.click('#shareScopeRun');
    await b.waitFor('window.__SKY__.getState().shareState.scope === "run" && window.__SKY__.getState().shareState.hasBlob', 5000);
    const posterDay = await b.evaluate('document.getElementById("shareCanvas").toDataURL("image/png").length');
    // 按键隔离：Enter 不重开、L 不叠开档案、N 切换昼夜并重绘海报
    await b.evaluate('document.activeElement && document.activeElement.blur(); true');
    await b.press('Enter');
    s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.shareState.open, true, '分享弹层打开时 Enter 不应重开游戏');
    assert.equal(s.overlay.over, false);
    await b.press('KeyL');
    s = await b.state();
    assert.equal(s.overlay.history, false, '分享弹层打开时 L 不应叠开航迹档案');
    assert.equal(s.shareState.open, true);
    await b.press('KeyN');
    await b.waitFor('window.__SKY__.getState().theme === "night" && window.__SKY__.getState().shareState.hasBlob', 5000);
    const nightShare = await b.evaluate(`(() => { const cv = document.getElementById('shareCanvas'); return { theme: window.__SKY__.getState().theme, htmlTheme: document.documentElement.dataset.theme, len: cv.toDataURL('image/png').length, payloadTheme: window.__SKY__.ui.share.payload.theme }; })()`);
    assert.equal(nightShare.theme, 'night');
    assert.equal(nightShare.htmlTheme, 'night');
    assert.equal(nightShare.payloadTheme, 'night');
    assert.notEqual(nightShare.len, posterDay, '昼夜切换后海报配色应同步重绘');
    await b.press('KeyN');
    await b.waitFor('window.__SKY__.getState().theme === "day" && window.__SKY__.getState().shareState.hasBlob', 5000);
    // 复制文案：Clipboard API
    await b.evaluate(`(() => { window.__copied = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } }); return true; })()`);
    await b.click('#shareCopyBtn');
    await delay(120);
    const copy1 = await b.evaluate('({ copied: window.__copied, shown: document.getElementById("shareText").textContent, toast: document.getElementById("toast").textContent })');
    assert.equal(copy1.copied, copy1.shown);
    assert.ok(copy1.toast.includes('已复制'));
    // 回退 execCommand 成功
    await b.evaluate(`(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); window.__exec = []; document.execCommand = (cmd) => { window.__exec.push(cmd); return cmd === 'copy'; }; return true; })()`);
    await b.click('#shareCopyBtn');
    await delay(120);
    const copy2 = await b.evaluate('({ exec: window.__exec.slice(), toast: document.getElementById("toast").textContent })');
    assert.deepEqual(copy2.exec, ['copy']);
    assert.ok(copy2.toast.includes('已复制'));
    // 回退 execCommand 失败 → 手动选择提示、不残留临时 textarea
    await b.evaluate(`(() => { document.execCommand = () => false; window.getSelection().removeAllRanges(); return true; })()`);
    await b.click('#shareCopyBtn');
    await delay(120);
    const copy3 = await b.evaluate('({ toast: document.getElementById("toast").textContent, textareas: document.querySelectorAll("body > textarea").length, selection: (window.getSelection() || "").toString(), shown: document.getElementById("shareText").textContent })');
    assert.ok(copy3.toast.includes('手动选择'));
    assert.equal(copy3.textareas, 0);
    assert.ok(copy3.selection.length > 20);
    // 保存 PNG：拦截下载点击并校验真实图片尺寸
    await b.evaluate(`(() => {
      window.__dl = [];
      window.__origAnchorClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { window.__dl.push({ href: this.href, download: this.download }); };
      return true;
    })()`);
    await b.click('#shareSaveBtn');
    await b.waitFor('window.__dl && window.__dl.length > 0', 5000);
    const saved = await b.evaluate(`(async () => {
      const item = window.__dl[0];
      const resp = await fetch(item.href);
      const blob = await resp.blob();
      const bmp = await createImageBitmap(blob);
      HTMLAnchorElement.prototype.click = window.__origAnchorClick;
      return { download: item.download, href: item.href, type: blob.type, size: blob.size, width: bmp.width, height: bmp.height, toast: document.getElementById('toast').textContent };
    })()`);
    assert.match(saved.download, /^skyforge-run-score100-4kill-\d{8}\.png$/);
    assert.ok(saved.href.startsWith('blob:'));
    assert.equal(saved.type, 'image/png');
    assert.equal(saved.width, 1080);
    assert.equal(saved.height, 1440);
    assert.ok(saved.size > 15000);
    assert.ok(saved.toast.includes('已保存'));
    // 系统分享：附带海报文件；用户取消静默；失败回退复制
    const native = await b.evaluate(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const S = window.__SKY__;
      window.__shares = []; window.__copied = null;
      Object.defineProperty(navigator, 'share', { configurable: true, value: (data) => { window.__shares.push(data); return Promise.resolve(); } });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: (data) => !!(data && data.files && data.files.length) });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } });
      S.refreshPoster();
      await wait(300);
      const btn = document.getElementById('shareNativeBtn');
      const hidden1 = btn.hidden;
      btn.click();
      for (let i = 0; i < 60 && window.__shares.length === 0; i++) await wait(30);
      await wait(60);
      const data = window.__shares[0];
      const first = { hidden: hidden1, calls: window.__shares.length, title: data && data.title, text: data && data.text, url: data && data.url, fileName: data && data.files && data.files[0] && data.files[0].name, fileType: data && data.files && data.files[0] && data.files[0].type, fileSize: data && data.files && data.files[0] && data.files[0].size, toast: document.getElementById('toast').textContent };
      // 用户取消
      Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('cancel', 'AbortError')) });
      window.__shares = []; window.__copied = null;
      btn.click();
      await wait(200);
      const cancel = { calls: window.__shares.length, copied: window.__copied };
      // 其他失败 → 回退复制文案
      Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new Error('share unavailable')) });
      btn.click();
      for (let i = 0; i < 40 && !window.__copied; i++) await wait(30);
      await wait(80);
      const fail = { copied: window.__copied, toast: document.getElementById('toast').textContent, shown: document.getElementById('shareText').textContent };
      // 清理 stub
      delete navigator.share; delete navigator.canShare; delete navigator.clipboard;
      return { first, cancel, fail };
    })()`);
    assert.equal(native.first.hidden, false, '支持 navigator.share 时系统分享按钮应显示');
    assert.equal(native.first.calls, 1);
    assert.equal(native.first.title, '苍穹铸翼 · 本局战报');
    assert.ok(native.first.text.includes('简单难度 · 空域肃清'));
    assert.equal(native.first.url, 'https://github.com/flyfox-game/plane');
    assert.match(native.first.fileName, /^skyforge-run-score100-4kill-\d{8}\.png$/);
    assert.equal(native.first.fileType, 'image/png');
    assert.ok(native.first.fileSize > 15000);
    assert.ok(native.first.toast.includes('系统分享'));
    assert.equal(native.cancel.copied, null, '用户取消系统分享应静默结束');
    assert.equal(native.fail.copied, native.fail.shown, '系统分享失败应回退复制文案');
    assert.ok(native.fail.toast.includes('已复制'));
    // Esc 关闭分享弹层并回到结束界面
    await b.press('Escape');
    s = await b.state();
    assert.equal(s.shareState.open, false);
    assert.equal(s.state, 'gameover');
    assert.equal(s.overlay.over, true);
    assert.equal(s.overlay.share, false);
    // 再开一次，用开始新一局的方式自动关闭弹层
    await b.click('#shareRunBtn');
    await b.waitFor('window.__SKY__.getState().shareState.open', 3000);
    await b.evaluate('window.__SKY__.startRun({ difficulty: "easy" }); true');
    s = await b.state();
    assert.equal(s.shareState.open, false);
    assert.equal(s.state, 'playing');
    assert.equal(await b.evaluate('document.getElementById("screenShare").hidden'), true);
    await b.evaluate('window.__SKY__.toMenu(); true');
    s = await b.state();
    assert.equal(s.state, 'menu');
    assert.equal(s.shareState.open, false);
    // 机库 / 航迹档案中仍可打开最近一局的战报分享（调试入口直接调用）
    assert.equal(await b.evaluate('window.__SKY__.openShare("run")'), true);
    assert.equal((await b.state()).shareState.open, true);
    await b.evaluate('window.__SKY__.closeShare(); true');
    await b.evaluate('try { localStorage.removeItem("skyforge-history-v1"); localStorage.removeItem("skyforge-prefs-v1"); } catch (e) {} true');
  });

  await t.test('13. 生涯档案分享与历史弹层联动', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.waitFor('document.fonts.status === "loaded"', 5000);
    await b.evaluate(`(async () => {
      const S = window.__SKY__; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      S.startRun({ difficulty: 'easy' }); S.skipIntro(); S.forceVictory(); await wait(15);
      S.startRun({ difficulty: 'medium' }); S.skipIntro(); S.freezeSpawns(true); S.setNoEnemyFire(true); S.clearEnemies(); S.hitPlayer('wing'); S.hitPlayer('tail'); await wait(15);
      return true;
    })()`);
    await delay(180);
    await b.click('#overHistoryBtn');
    let s = await b.state();
    assert.equal(s.overlay.history, true);
    assert.equal(s.overlay.over, false);
    await b.click('#shareCareerBtn');
    await b.waitFor('window.__SKY__.getState().shareState.open && !window.__SKY__.getState().shareState.opening && window.__SKY__.getState().shareState.hasBlob', 5000);
    const info = await b.evaluate(`(() => {
      const S = window.__SKY__.getState();
      const cv = document.getElementById('shareCanvas');
      const text = document.getElementById('shareText').textContent;
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let nz = 0; for (let i = 0; i < d.length; i += 4000) nz += d[i] + d[i + 1] + d[i + 2];
      return {
        overlay: S.overlay, scope: S.shareState.scope, payloadMode: S.shareState.payloadMode, text, desc: document.getElementById('shareDesc').textContent,
        canvasAria: cv.getAttribute('aria-label'), nonblank: nz, runDisabled: document.getElementById('shareScopeRun').disabled, careerActive: document.getElementById('shareScopeCareer').classList.contains('is-active'),
        dayLen: cv.toDataURL('image/png').length,
      };
    })()`);
    assert.equal(info.overlay.share, true);
    assert.equal(info.overlay.history, false, '分享弹层覆盖在档案之上');
    assert.equal(info.overlay.over, false);
    assert.equal(info.scope, 'career');
    assert.equal(info.payloadMode, 'career');
    assert.equal(info.careerActive, true);
    assert.equal(info.runDisabled, false, '存在最近一局时可切换回本局战报');
    assert.ok(info.nonblank > 1000);
    assert.ok(info.desc.includes('生涯档案'));
    assert.ok(info.canvasAria.includes('出航 2 次') && info.canvasAria.includes('累计击落 4 架'));
    assert.ok(info.text.includes('出航 2 次') && info.text.includes('累计击落 4 架') && info.text.includes('累计命中 4 次'));
    assert.ok(info.text.includes('任务完成 1 次') && info.text.includes('单局最佳击落 4 架'));
    assert.ok(info.text.includes('最近战绩') && info.text.includes('2. ') && info.text.includes('分数 0') && info.text.includes('击落 0/8'));
    assert.ok(info.text.includes('https://github.com/flyfox-game/plane'));
    // 切换昼夜会重绘生涯海报
    await b.press('KeyN');
    await b.waitFor('window.__SKY__.getState().theme === "night" && window.__SKY__.getState().shareState.hasBlob', 5000);
    const nightLen = await b.evaluate('document.getElementById("shareCanvas").toDataURL("image/png").length');
    assert.notEqual(nightLen, info.dayLen);
    await b.press('KeyN');
    await b.waitFor('window.__SKY__.getState().theme === "day" && window.__SKY__.getState().shareState.hasBlob', 5000);
    // 保存生涯海报文件名
    await b.evaluate(`(() => { window.__dl = []; window.__origAnchorClick = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__dl.push({ href: this.href, download: this.download }); }; return true; })()`);
    await b.click('#shareSaveBtn');
    await b.waitFor('window.__dl && window.__dl.length > 0', 5000);
    const dl = await b.evaluate(`(async () => { const d = window.__dl[0]; const blob = await (await fetch(d.href)).blob(); const bmp = await createImageBitmap(blob); HTMLAnchorElement.prototype.click = window.__origAnchorClick; return { name: d.download, w: bmp.width, h: bmp.height, type: blob.type }; })()`);
    assert.match(dl.name, /^skyforge-career-4kill-\d{8}\.png$/);
    assert.equal(dl.w, 1080); assert.equal(dl.h, 1440); assert.equal(dl.type, 'image/png');
    // 关闭分享回到档案弹层；再关闭档案回到结算
    await b.click('#shareCloseBtn');
    s = await b.state();
    assert.equal(s.shareState.open, false);
    assert.equal(s.overlay.history, true, '关闭分享后应回到航迹档案');
    assert.equal(s.overlay.over, false);
    await b.click('#historyDoneBtn');
    s = await b.state();
    assert.equal(s.overlay.history, false);
    assert.equal(s.overlay.over, true);
    // 尚无记录时不可分享生涯档案
    await b.evaluate('try { localStorage.removeItem("skyforge-history-v1"); } catch (e) {} true');
    await b.reload();
    await b.click('#menuHistoryBtn');
    assert.equal(await b.evaluate('document.getElementById("shareCareerBtn").disabled'), true);
    assert.equal(await b.evaluate('window.__SKY__.openShare("career")'), false);
    await b.evaluate('try { localStorage.removeItem("skyforge-history-v1"); } catch (e) {} window.__SKY__.closeHistory(); true');
  });

  await t.test('14. 响应式布局：手机竖屏（390×844）与窄桌面（1024×768）下 HUD / 雷达 / 菜单不溢出、不重叠', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.setViewport(390, 844, true);
    await b.reload();
    await b.waitFor('document.fonts.status === "loaded"', 5000);
    const mobileMenu = await b.evaluate(`(() => {
      const sb = document.getElementById('startBtn').getBoundingClientRect();
      const gh = document.querySelector('.topbar .github-link').getBoundingClientRect();
      const mp = document.querySelector('.menu-panel').getBoundingClientRect();
      const hint = getComputedStyle(document.getElementById('audioHint')).display;
      const pf = getComputedStyle(document.querySelector('.panel-foot')).display;
      return {
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
        start: { w: sb.width, h: sb.height, left: sb.left, right: sb.right }, gh: { left: gh.left, right: gh.right, w: gh.width, h: gh.height },
        panelLeft: mp.left, panelRight: mp.right, hint, pf,
        menuScrollable: document.getElementById('screenMenu').scrollHeight > document.getElementById('screenMenu').clientHeight + 20,
        planeHint: document.getElementById('menuRecordHint').textContent.length > 0,
      };
    })()`);
    assert.ok(mobileMenu.scrollW <= 391, '手机竖屏不应出现横向滚动');
    assert.ok(mobileMenu.start.w > 300 && mobileMenu.start.left >= 8 && mobileMenu.start.right <= 382, '开始按钮应完整位于视口内');
    assert.ok(mobileMenu.gh.left >= 0 && mobileMenu.gh.right <= 390, '顶栏 GitHub 链接不应溢出');
    assert.ok(mobileMenu.panelLeft >= 8 && mobileMenu.panelRight <= 382);
    assert.equal(mobileMenu.hint, 'none', '手机端由面板底部提示代替悬浮音频提示');
    assert.equal(mobileMenu.pf, 'block');
    // 手机端空战 HUD
    const mobileHud = await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      S.addTarget({ dx: -20, dy: 4, dz: 78, yaw: Math.PI, hp: 2, dummy: true, variant: 0 });
      S.aimAtEnemy(0); S.game.render(0); S.ui.update(0);
      const rect = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
      const overlap = (a, b) => !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
      const score = rect('hudScore'), sortie = document.querySelector('.hud-sortie').getBoundingClientRect(), radar = rect('hudRadar'), flight = document.querySelector('.hud-flight').getBoundingClientRect();
      const radarBox = { l: radar.l, r: radar.r, t: radar.t, b: radar.b, w: radar.w, h: radar.h };
      const sortieBox = { l: sortie.left, r: sortie.right, t: sortie.top, b: sortie.bottom };
      const flightBox = { l: flight.left, r: flight.right, t: flight.top, b: flight.bottom };
      const cv = document.getElementById('radarCanvas');
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let nz = 0; for (let i = 3; i < d.length; i += 400) if (d[i] > 10) nz++;
      return {
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
        score: { l: score.l, r: score.r, t: score.t, b: score.b }, sortie: sortieBox, radar: radarBox, flight: flightBox,
        overlaps: { scoreSortie: overlap(score, sortieBox), radarFlight: overlap(radarBox, flightBox) },
        radarVisible: getComputedStyle(document.getElementById('hudRadar')).display !== 'none',
        radarPixels: nz, radarGuide: document.getElementById('radarGuide').textContent, reticleVisible: document.getElementById('reticle').classList.contains('is-visible'), retLabel: document.getElementById('reticleLabel').textContent,
        findBtn: (() => { const r = document.getElementById('findBtn').getBoundingClientRect(); return { w: r.width, h: r.height }; })(),
      };
    })()`);
    assert.ok(mobileHud.scrollW <= 391, '手机空战画面不应横向溢出');
    assert.equal(mobileHud.radarVisible, true);
    assert.ok(mobileHud.radarPixels > 40, '手机端雷达画布应正常绘制');
    assert.ok(mobileHud.radar.w >= 220 && mobileHud.radar.l >= 0 && mobileHud.radar.r <= 390 && mobileHud.radar.b <= 844, '手机端雷达面板超出视口：' + JSON.stringify({ radar: mobileHud.radar, innerW: mobileHud.innerW, scrollW: mobileHud.scrollW }));
    assert.ok(mobileHud.flight.l >= 0 && mobileHud.flight.r <= 390 && mobileHud.flight.b <= 844);
    assert.equal(mobileHud.overlaps.radarFlight, false, '手机端雷达不应与底部飞行参数条重叠');
    assert.equal(mobileHud.overlaps.scoreSortie, false, '手机端分数面板与敌机面板不应重叠');
    assert.ok(mobileHud.radarGuide.includes('m'));
    assert.equal(mobileHud.findBtn.w > 30 && mobileHud.findBtn.h >= 20, true, '手机端寻敌按钮应可点击');
    // 窄桌面 1024×768
    await b.setViewport(1024, 768, false);
    await b.reload();
    await b.waitFor('document.fonts.status === "loaded"', 5000);
    const narrow = await b.evaluate(`(() => {
      ${SETUP_COMBAT}
      S.addTarget({ dx: 18, dy: 2, dz: 85, yaw: Math.PI, hp: 2, dummy: true });
      S.game.render(0); S.ui.update(0);
      const rect = (el) => { const r = (typeof el === 'string' ? document.querySelector(el) : el).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
      const overlap = (a, c) => !(a.r <= c.l || c.r <= a.l || a.b <= c.t || c.b <= a.t);
      const flight = rect('.hud-flight'), radar = rect('#hudRadar'), aim = rect('.hud-aim'), score = rect('#hudScore'), sortie = rect('.hud-sortie');
      return {
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
        flight, radar, aim, score, sortie,
        overlaps: { radarFlight: overlap(radar, flight), radarAim: overlap(radar, aim), flightAim: overlap(flight, aim), scoreSortie: overlap(score, sortie) },
        radarVisible: getComputedStyle(document.getElementById('hudRadar')).display !== 'none',
        guide: document.getElementById('radarGuide').textContent,
      };
    })()`);
    assert.ok(narrow.scrollW <= 1025);
    assert.equal(narrow.radarVisible, true);
    assert.equal(narrow.overlaps.radarFlight, false, '1024 宽时雷达不应压住飞行参数面板');
    assert.equal(narrow.overlaps.radarAim, false, '1024 宽时雷达不应压住瞄准面板');
    assert.equal(narrow.overlaps.flightAim, false, '1024 宽时飞行参数与瞄准面板不应重叠');
    assert.equal(narrow.overlaps.scoreSortie, false);
    assert.ok(narrow.flight.l >= 0 && narrow.aim.r <= 1024 && narrow.radar.l >= 0 && narrow.radar.r <= 1024);
    assert.ok(narrow.guide.includes('m'));
    await b.setViewport(1440, 900, false);
    await b.reload();
  });

  await t.test('15. 纯逻辑、模型规范与中英文文档完整性', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const logic = await b.evaluate(`(() => {
      const L = window.__SKY__.logic;
      const partSamples = {
        cockpit: L.classifyEnemyHit({ x: 0, y: 0.1, z: 4.2 }),
        pilot: L.classifyEnemyHit({ x: 0.2, y: 2.2, z: 0.6 }),
        fuelBelly: L.classifyEnemyHit({ x: 0.1, y: -2.4, z: 0.2 }),
        fuelRear: L.classifyEnemyHit({ x: 0.2, y: 0.1, z: -2.0 }),
        engine: L.classifyEnemyHit({ x: 1.0, y: 0.0, z: -2.0 }),
        tail: L.classifyEnemyHit({ x: 0.2, y: 0.3, z: -4.2 }),
        wing: L.classifyEnemyHit({ x: 3.6, y: 0.1, z: -0.5 }),
        fuselage: L.classifyEnemyHit({ x: 0.6, y: -0.2, z: 0.1 }),
      };
      const seg = L.segmentSphere({ x: 0, y: 0, z: -10 }, { x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: 0 }, 4);
      const segMiss = L.segmentSphere({ x: 6, y: 0, z: -10 }, { x: 6, y: 0, z: 10 }, { x: 0, y: 0, z: 0 }, 4);
      const segEnd = L.segmentSphere({ x: 0, y: 0, z: -10 }, { x: 0, y: 0, z: -2 }, { x: 0, y: 0, z: 0 }, 4);
      const parts = Object.keys(L.PARTS);
      return {
        partSamples,
        criticals: L.PARTS.pilot.critical === true && L.PARTS.cockpit.critical === true && L.PARTS.fuel.critical === true && L.PARTS.wing.critical === false && L.PARTS.engine.critical === false && L.PARTS.tail.critical === false && L.PARTS.fuselage.critical === false,
        criticalParts: L.CRITICAL_PARTS.slice(),
        partCount: parts.length,
        cloud: { ground: L.cloudDensityAtAltitude(10), mid: L.cloudDensityAtAltitude(120), top: L.cloudDensityAtAltitude(212) },
        seg: { hit: seg && seg.point, miss: segMiss, end: segEnd && segEnd.point },
        intro: { ...L.INTRO },
        arena: { ...L.ARENA },
        startScore: L.START_SCORE, damage: L.NONCRITICAL_DAMAGE, github: L.GITHUB_URL,
        meta: { victory: L.resultMeta('victory', null), critical: L.resultMeta('critical', 'fuel'), depleted: L.resultMeta('depleted', 'wing') },
        diffs: L.DIFFICULTY_ORDER.map((id) => ({ id, enemies: L.DIFFICULTIES[id].enemies, maxActive: L.DIFFICULTIES[id].maxActive })),
      };
    })()`);
    assert.equal(logic.partSamples.cockpit, 'cockpit');
    assert.equal(logic.partSamples.pilot, 'pilot');
    assert.equal(logic.partSamples.fuelBelly, 'fuel');
    assert.equal(logic.partSamples.fuelRear, 'fuel');
    assert.equal(logic.partSamples.engine, 'engine');
    assert.equal(logic.partSamples.tail, 'tail');
    assert.equal(logic.partSamples.wing, 'wing');
    assert.equal(logic.partSamples.fuselage, 'fuselage');
    assert.equal(logic.criticals, true);
    assert.deepEqual(logic.criticalParts, ['pilot', 'cockpit', 'fuel']);
    assert.equal(logic.partCount, 7);
    assert.equal(logic.startScore, 100);
    assert.equal(logic.damage, 50);
    assert.equal(logic.github, 'https://github.com/flyfox-game/plane');
    assert.ok(logic.cloud.ground < 0.01 && logic.cloud.mid > 0.95 && logic.cloud.top < 0.01, '云层密度应集中在云层高度');
    assert.ok(logic.seg.hit && Math.abs(logic.seg.hit.z + 4) < 1e-6, '弹道求交应返回入射球面点');
    assert.equal(logic.seg.miss, null);
    assert.ok(logic.seg.end && Math.abs(logic.seg.end.z + 4) < 1e-6);
    assert.ok(logic.intro.rollEnd < logic.intro.cloudStart && logic.intro.cloudStart < logic.intro.combatStart);
    assert.ok(logic.intro.combatAlt > 180, '格斗高度应在云层之上');
    assert.equal(logic.meta.victory.title, '空域肃清');
    assert.ok(logic.meta.critical.desc.includes('燃油系统'));
    assert.ok(logic.meta.depleted.desc.includes('0'));
    assert.deepEqual(logic.diffs.map((d) => d.enemies), [4, 8, 12]);

    // 文档完整性：中文 / 英文 README 与设计文档
    const readText = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
    const docs = {
      'README.md': readText('README.md'),
      'README.en.md': readText('README.en.md'),
      'ARCHITECTURE.zh-CN.md': readText('ARCHITECTURE.zh-CN.md'),
      'ARCHITECTURE.md': readText('ARCHITECTURE.md'),
    };
    const requiredAll = ['https://github.com/flyfox-game/plane', 'index.html', 'game.js', 'styles.css'];
    for (const [name, text] of Object.entries(docs)) {
      for (const kw of requiredAll) assert.ok(text.includes(kw), `${name} 应提及 ${kw}`);
      assert.ok(text.length > 5000, `${name} 应为完整文档`);
    }
    for (const kw of ['白天', '黑夜', '简单', '中等', '复杂', '4 架', '8 架', '12 架', '飞行员', '座舱', '燃油系统', '分数', '−50', '探测', '雷达', '寻敌', '自动寻敌', '一键寻敌', '炮口', '航母', '云层', '机头', '背景音乐', '提示音', '历史', '分享', '3D', '瞄准', '眼镜蛇', '方向键', '测试', '自动提交', 'git push']) {
      assert.ok(docs['README.md'].includes(kw) || docs['ARCHITECTURE.zh-CN.md'].includes(kw), `中文文档应覆盖：${kw}`);
    }
    for (const kw of ['day', 'night', 'Easy', 'Medium', 'Complex', '4', '8', '12', 'pilot', 'cockpit', 'fuel', 'score', 'radar', 'detection', 'enemy', 'auto-find', 'one-key', 'carrier', 'cloud', 'nose', 'background music', 'sound', 'history', 'share', '3D', 'aiming', 'test', 'Cobra', 'arrow keys', 'depleted', 'commit', 'push']) {
      assert.ok(docs['README.en.md'].toLowerCase().includes(kw.toLowerCase()) || docs['ARCHITECTURE.md'].toLowerCase().includes(kw.toLowerCase()), `英文文档应覆盖：${kw}`);
    }
    assert.ok(existsSync(path.join(ROOT, 'assets/fonts/LICENSE.txt')));
  });

  await t.test('15b. 操作说明弹窗：顶部按钮 / H 键打开、战斗中暂停、Esc / H 关闭与弹层互斥', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    // 主菜单：顶部「说明」按钮打开
    await b.click('#helpBtn');
    let s = await b.state();
    assert.equal(s.overlay.help, true);
    assert.equal(s.overlay.menu, false, '操作说明打开时主菜单隐藏');
    assert.equal(s.overlay.anyModal, true);
    assert.equal(await b.evaluate('document.getElementById("helpTitle").textContent'), '操作说明');
    assert.equal(await b.evaluate('document.getElementById("screenHelp").hidden'), false);
    assert.equal(await b.evaluate('document.activeElement && document.activeElement.id'), 'helpDoneBtn');
    // 弹窗打开时背景音乐被压低（增益乘以 HELP_MUSIC_DUCK = 0.4），调度不中断
    await delay(520);
    s = await b.state();
    assert.equal(s.audio.duck, 0.4, '操作说明打开时配乐压低倍率应为 0.4');
    assert.ok(s.audio.musicGain < 0.26, '操作说明打开时菜单配乐增益应明显降低，实际 ' + s.audio.musicGain);
    const stepsHelp = s.audio.musicStepsScheduled;
    await delay(300);
    assert.ok((await b.state()).audio.musicStepsScheduled > stepsHelp, '操作说明打开期间背景音乐继续调度');
    const helpDom = await b.evaluate(`({ cards: document.querySelectorAll('#screenHelp .help-card').length, items: document.querySelectorAll('#screenHelp .help-card li').length, text: document.getElementById('screenHelp').textContent.replace(/\\s+/g, ' ') })`);
    assert.ok(helpDom.cards >= 4 && helpDom.items >= 16, '操作说明应包含机库 / 空战 / 全局 / 规则四组条目');
    for (const kw of ['一键寻敌', '眼镜蛇机动', 'WASD', '空格', '雷达', '飞行员', '燃油系统', '−50', '静音', '航迹档案', '触屏', '方向键']) {
      assert.ok(helpDom.text.includes(kw), `操作说明应包含：${kw}`);
    }
    // Esc 关闭并回到主菜单，配乐音量恢复
    await b.press('Escape');
    s = await b.state();
    assert.equal(s.overlay.help, false);
    assert.equal(s.overlay.menu, true);
    assert.equal(s.audio.duck, 1, '关闭操作说明后配乐压低应解除');
    await delay(520);
    s = await b.state();
    assert.ok(s.audio.musicGain > 0.34, '关闭操作说明后菜单配乐增益应恢复，实际 ' + s.audio.musicGain);
    // H 打开 / H 关闭；打开时其它快捷键不穿透（L 不会叠开航迹档案）
    await b.press('KeyH');
    s = await b.state();
    assert.equal(s.overlay.help, true);
    await b.press('KeyL');
    s = await b.state();
    assert.equal(s.overlay.help, true);
    assert.equal(s.overlay.history, false, '操作说明打开时 L 不应叠开航迹档案');
    await b.press('KeyH');
    s = await b.state();
    assert.equal(s.overlay.help, false);
    assert.equal(s.overlay.menu, true);
    // 主菜单「操作说明」链接与「知道了」按钮
    await b.click('#menuHelpBtn');
    s = await b.state();
    assert.equal(s.overlay.help, true);
    await b.click('#helpDoneBtn');
    s = await b.state();
    assert.equal(s.overlay.help, false);
    assert.equal(s.overlay.menu, true);
    // 战斗中按 H：游戏暂停且时间冻结；Esc 关闭后回到暂停弹层并可继续
    await b.evaluate(`(() => { ${SETUP_COMBAT} S.advance(0.3); return true; })()`);
    await b.press('KeyH');
    s = await b.state();
    assert.equal(s.state, 'paused');
    assert.equal(s.overlay.help, true);
    assert.equal(s.overlay.pause, false, '操作说明覆盖在暂停弹层之上');
    assert.equal(s.overlay.over, false);
    assert.equal(s.audio.duck, 0.4, '战斗中打开操作说明时配乐同样被压低');
    const t0 = s.combatTime;
    await delay(520);
    s = await b.state();
    assert.equal(s.combatTime, t0, '操作说明弹窗打开时战斗时间冻结');
    assert.ok(s.audio.musicGain < 0.11, '战斗中打开操作说明时配乐应低于暂停增益（0.17×0.4），实际 ' + s.audio.musicGain);
    await b.press('Escape');
    s = await b.state();
    assert.equal(s.state, 'paused');
    assert.equal(s.overlay.help, false);
    assert.equal(s.overlay.pause, true, '关闭操作说明后回到暂停弹层');
    assert.equal(s.audio.duck, 1, '关闭操作说明后配乐压低解除（保持暂停压低）');
    assert.equal(await b.evaluate('document.activeElement && document.activeElement.id'), 'resumeBtn');
    await b.press('KeyP');
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.overlay.pause, false);
    // 结算弹层上按 H 打开说明，Esc 关闭后回到结算弹层
    await b.evaluate('window.__SKY__.forceVictory(); true');
    await delay(150);
    await b.press('KeyH');
    s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.overlay.help, true);
    assert.equal(s.overlay.over, false);
    await b.press('Escape');
    s = await b.state();
    assert.equal(s.overlay.help, false);
    assert.equal(s.overlay.over, true);
  });

  await t.test('16. 全程无未捕获异常、无外部网络请求', async () => {
    assert.deepEqual(b.pageErrors, [], '运行期间不得出现未捕获异常或 console.error');
    assert.deepEqual(b.externalRequests, [], '运行期间不得依赖任何外部网络资源');
  });
});
