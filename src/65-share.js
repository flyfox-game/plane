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
