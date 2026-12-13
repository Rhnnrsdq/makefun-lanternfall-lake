// HUD and screens: top bar, hint line, power meter, tension gauge, catch card, log, shop, title, results.
import { W, H, SPECIES, SPECIES_BY_ID, SHOP, SHOP_TITLES, SWEET, OVERCHARGE, GAME_NAME, PREMISE, PX_PER_M } from './config.js';
import { gearOf, redStart, bucketValue, clockLabel, periodName, predictCast } from './game.js';
import { drawFish, paletteAt } from './render.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const font = (w, s) => `${w} ${s}px ${FONT}`;
const GOLD = '#ffd25a';
const INK = '#f4efe2';
const DIM = 'rgba(244,239,226,0.62)';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, o = {}) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = o.shadow ?? 14; ctx.shadowOffsetY = 3;
  rr(ctx, x, y, w, h, o.r ?? 12);
  ctx.fillStyle = o.fill ?? 'rgba(14,18,32,0.78)';
  ctx.fill();
  ctx.restore();
  rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, o.r ?? 12);
  ctx.strokeStyle = o.stroke ?? 'rgba(255,236,200,0.18)'; ctx.lineWidth = o.lw ?? 1; ctx.stroke();
}
function text(ctx, s, x, y, o = {}) {
  ctx.font = font(o.weight ?? 600, o.size ?? 14);
  ctx.fillStyle = o.color ?? INK;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.base ?? 'alphabetic';
  if (o.stroke) { ctx.lineWidth = o.stroke; ctx.strokeStyle = o.strokeColor ?? 'rgba(0,0,0,0.6)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
  ctx.fillText(s, x, y);
  ctx.textBaseline = 'alphabetic';
}
function coin(ctx, x, y, r = 8) {
  ctx.fillStyle = '#b07a12'; ctx.beginPath(); ctx.arc(x, y + 1, r, 0, 7); ctx.fill();
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#b07a12'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, 7); ctx.stroke();
}
const inside = (m, b) => m && m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h;

/** A clickable button, registered into ui.buttons for input hit-testing. */
function button(ctx, ui, id, x, y, w, h, label, o = {}) {
  const enabled = o.enabled ?? true;
  const hot = enabled && inside(ui.mouse, { x, y, w, h });
  ui.buttons.push({ id, x, y, w, h, enabled });
  rr(ctx, x, y, w, h, o.r ?? 9);
  ctx.fillStyle = !enabled ? 'rgba(80,80,90,0.55)' : o.primary ? (hot ? '#ffcf5a' : '#f2b640') : hot ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)';
  ctx.fill();
  ctx.strokeStyle = o.primary ? '#7a4a10' : 'rgba(255,240,210,0.3)'; ctx.lineWidth = 1; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, { align: 'center', base: 'middle', size: o.size ?? 14, weight: 700, color: !enabled ? 'rgba(220,220,220,0.5)' : o.primary ? '#3a2208' : INK });
}

// ---------------------------------------------------------------- top bar
function topBar(ctx, g, ui, anim) {
  const t = g.t;
  // clock
  panel(ctx, 12, 12, 236, 66);
  const cx = 52, cy = 62;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 28, Math.PI, 0); ctx.stroke();
  const P = paletteAt(t);
  ctx.strokeStyle = P.glow; ctx.beginPath(); ctx.arc(cx, cy, 28, Math.PI, Math.PI + Math.PI * t); ctx.stroke();
  const sa = Math.PI + Math.PI * t;
  ctx.fillStyle = P.sun; ctx.beginPath(); ctx.arc(cx + Math.cos(sa) * 28, cy + Math.sin(sa) * 28, 6, 0, 7); ctx.fill();
  text(ctx, periodName(t).toUpperCase(), 92, 36, { size: 11, weight: 800, color: GOLD });
  text(ctx, clockLabel(t), 92, 58, { size: 22, weight: 800 });
  const left = Math.max(0, Math.ceil((1 - t) * 360));
  text(ctx, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} to dusk`, 92, 73, { size: 10, weight: 600, color: DIM });
  // stats
  panel(ctx, 256, 12, 480, 66);
  coin(ctx, 280, 38, 10);
  text(ctx, `${g.coins}`, 296, 45, { size: 22, weight: 800, color: GOLD });
  text(ctx, 'COINS', 296, 66, { size: 10, weight: 700, color: DIM });
  const cap = gearOf(g).bucket.cap;
  const cols = [
    [380, `${g.caught}`, 'FISH CAUGHT'],
    [486, `${g.bucket.length}/${cap}`, `BUCKET · ${bucketValue(g)}¢`],
    [622, `${Object.keys(g.log).length}/${SPECIES.length}`, 'SPECIES'],
  ];
  for (const [x, v, l] of cols) {
    text(ctx, v, x, 45, { size: 22, weight: 800, color: x === 486 && g.bucket.length >= cap ? '#ff8a6a' : INK });
    text(ctx, l, x, 66, { size: 10, weight: 700, color: DIM });
  }
  // gear
  panel(ctx, 744, 12, 524, 66);
  const G = gearOf(g);
  const gear = [[760, 'ROD', G.rod.name], [904, 'LINE', G.line.name], [1040, 'BAIT', G.bait.name], [1172, 'SEED', String(g.seed)]];
  for (const [x, l, v] of gear) {
    text(ctx, l, x, 34, { size: 10, weight: 800, color: GOLD });
    text(ctx, v, x, 56, { size: 14, weight: 700 });
  }
  text(ctx, `${G.rod.range} m · red ${Math.round(G.line.red * 100)}%`, 760, 71, { size: 10, color: DIM });
  // corner buttons
  const by = H - 46;
  button(ctx, ui, 'log', W - 352, by, 74, 32, 'Log · L', { size: 12 });
  button(ctx, ui, 'shop', W - 272, by, 82, 32, 'Shop · B', { size: 12 });
  button(ctx, ui, 'pause', W - 184, by, 82, 32, g.paused ? 'Resume · P' : 'Pause · P', { size: 12 });
  button(ctx, ui, 'mute', W - 96, by, 84, 32, ui.muted ? 'Muted · M' : 'Sound · M', { size: 12 });
}

// ---------------------------------------------------------------- hint & toast
function hintFor(g) {
  switch (g.phase) {
    case 'ready': return 'Hold SPACE / mouse to charge · ←/→ to aim · release in GREEN — overcharging into RED scares fish';
    case 'charging': return 'Release in the GREEN sweet spot for your longest, quietest cast — hold into RED and the splash scatters the fish';
    case 'flying': return 'The line sails out…';
    case 'waiting': return 'Watch the bobber: nibbles are tests. Wait for the real bite “!”, then SPACE / click to hook — too early and it bolts';
    case 'bite': return 'BITE! SPACE / click NOW to set the hook!';
    case 'fight': return 'HOLD to reel (tension rises) · RELEASE to give line (tension falls) · linger in the RED and the line snaps';
    case 'landing': return 'Bringing it in to the dock…';
    case 'card': return 'SPACE / click to continue · L opens your log · B opens the shop';
    default: return '';
  }
}
function hintLine(ctx, g) {
  const s = hintFor(g);
  if (!s) return;
  // the bar lives between a 16 px left margin and the corner buttons (which start at W - 352)
  const maxW = W - 352 - 16 - 16;
  const weight = g.phase === 'bite' ? 800 : 600;
  let size = 14;
  ctx.font = font(weight, size);
  while (size > 10 && ctx.measureText(s).width + 36 > maxW) { size -= 0.5; ctx.font = font(weight, size); }
  const w = Math.min(maxW, ctx.measureText(s).width + 36);
  const x = 16 + (maxW - w) / 2;
  panel(ctx, x, H - 48, w, 34, { r: 17, fill: g.phase === 'bite' ? 'rgba(170,40,20,0.92)' : 'rgba(10,14,26,0.84)' });
  text(ctx, s, x + w / 2, H - 30, { align: 'center', base: 'middle', size, weight, color: g.phase === 'bite' ? '#fff3c0' : INK });
}
function toast(ctx, g) {
  if (g.msgT <= 0 || !g.msg) return;
  const a = Math.min(1, g.msgT * 2);
  ctx.save(); ctx.globalAlpha = a;
  ctx.font = font(700, 17);
  const w = ctx.measureText(g.msg).width + 40;
  const x = (W - w) / 2;
  const bad = /snap|too early|too late|too slow|overcharged|slipped|full|need/i.test(g.msg);
  panel(ctx, x, 96, w, 38, { r: 19, fill: bad ? 'rgba(110,30,24,0.85)' : 'rgba(18,40,48,0.85)', stroke: bad ? 'rgba(255,150,120,0.6)' : 'rgba(160,255,230,0.45)' });
  text(ctx, g.msg, W / 2, 116, { align: 'center', base: 'middle', size: 17, weight: 700 });
  ctx.restore();
}

// ---------------------------------------------------------------- power meter
function powerMeter(ctx, g) {
  const x = 150, y = 120, w = 26, h = 210;
  panel(ctx, x - 14, y - 34, w + 28, h + 74, { r: 10 });
  text(ctx, 'POWER', x + w / 2, y - 14, { align: 'center', size: 11, weight: 800, color: GOLD });
  const Y = (v) => y + h - v * h;
  const band = (a, b, c) => { ctx.fillStyle = c; ctx.fillRect(x, Y(b), w, Y(a) - Y(b)); };
  band(0, SWEET[0], 'rgba(255,255,255,0.16)');
  band(SWEET[0], SWEET[1], '#3fd16a');
  band(SWEET[1], OVERCHARGE, '#f0c040');
  band(OVERCHARGE, 1, '#e8452e');
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
  text(ctx, 'SWEET', x + w + 4, Y((SWEET[0] + SWEET[1]) / 2) + 4, { size: 9, weight: 800, color: '#8fffaa' });
  text(ctx, 'SCARE', x + w + 4, Y(0.96) + 4, { size: 9, weight: 800, color: '#ff9a80' });
  const c = g.charge, yy = Y(c);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, yy, w, y + h - yy);
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - 10, yy - 7); ctx.lineTo(x - 1, yy); ctx.lineTo(x - 10, yy + 7); ctx.fill();
  ctx.fillRect(x - 2, yy - 1.5, w + 4, 3);
  const pc = predictCast(g, c);
  text(ctx, `${pc.dist.toFixed(0)} m`, x + w / 2, y + h + 26, { align: 'center', size: 15, weight: 800, color: pc.over ? '#ff9a80' : pc.sweet ? '#8fffaa' : INK });
  text(ctx, `aim ${Math.round(g.aim)}°`, x + w / 2, y + h + 40, { align: 'center', size: 10, color: DIM });
}

// ---------------------------------------------------------------- tension gauge
function tensionGauge(ctx, g, anim) {
  const F = g.fight;
  const x = 1012, y = 88, w = 256, h = 236;
  panel(ctx, x, y, w, h);
  const cx = x + w / 2, cy = y + 128, R = 92;
  const red0 = redStart(g);
  const T = F ? Math.min(1, F.T) : 0;
  const inRed = F && F.T >= red0;
  text(ctx, 'LINE TENSION', cx, y + 22, { align: 'center', size: 12, weight: 800, color: GOLD });
  const arc = (a, b, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI + a * Math.PI, Math.PI + b * Math.PI); ctx.stroke(); };
  arc(0, 1, 'rgba(255,255,255,0.12)', 22);
  arc(0, 0.45, '#3fbf74', 18);
  arc(0.45, red0, '#e9c046', 18);
  const flash = inRed ? 0.6 + 0.4 * Math.sin(anim * 24) : 1;
  arc(red0, 1, `rgba(232,64,46,${flash})`, 18);
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI + (i / 10) * Math.PI;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (R - 9), cy + Math.sin(a) * (R - 9)); ctx.lineTo(cx + Math.cos(a) * (R + 9), cy + Math.sin(a) * (R + 9)); ctx.stroke();
  }
  text(ctx, 'SNAP', cx + Math.cos(Math.PI * 1.9) * (R - 30), cy + Math.sin(Math.PI * 1.9) * (R - 30) + 4, { align: 'center', size: 9, weight: 800, color: '#ff8a70' });
  // red-zone boundary marker, labelled with the line that sets it
  const ra = Math.PI + red0 * Math.PI;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx + Math.cos(ra) * (R - 14), cy + Math.sin(ra) * (R - 14)); ctx.lineTo(cx + Math.cos(ra) * (R + 14), cy + Math.sin(ra) * (R + 14)); ctx.stroke();
  text(ctx, gearOf(g).line.name, cx, cy - 50, { align: 'center', size: 10, weight: 700, color: DIM });
  const na = Math.PI + T * Math.PI;
  ctx.strokeStyle = inRed ? '#ff6a50' : T >= 0.45 ? '#ffe07a' : '#ffffff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (R - 4), cy + Math.sin(na) * (R - 4)); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 7); ctx.fill();
  text(ctx, `${Math.round(T * 100)}%`, cx, cy - 22, { align: 'center', size: 26, weight: 900, color: inRed ? '#ff7a60' : INK });
  if (!F) { text(ctx, 'Landing!', cx, cy + 36, { align: 'center', size: 18, weight: 800, color: '#8fffaa' }); return; }
  // strain bar
  const strain = Math.min(1, F.redTime / gearOf(g).line.snap);
  text(ctx, 'STRAIN', x + 16, cy + 28, { size: 10, weight: 800, color: DIM });
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 70, cy + 19, w - 86, 10);
  ctx.fillStyle = '#ff5a3e'; ctx.fillRect(x + 70, cy + 19, (w - 86) * strain, 10);
  text(ctx, 'FISH', x + 16, cy + 50, { size: 10, weight: 800, color: DIM });
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 70, cy + 41, w - 86, 10);
  ctx.fillStyle = '#5ad0ff'; ctx.fillRect(x + 70, cy + 41, (w - 86) * F.stamina, 10);
  const surge = F.surge > 0 ? { run: 'RUNNING!', dive: 'DIVING!', dart: 'darting in', leap: 'LEAPING!' }[F.kind] : g.hold ? 'reeling in' : 'giving line';
  text(ctx, `${surge} · ${(F.dist / PX_PER_M).toFixed(0)} m out`, cx, cy + 76, { align: 'center', size: 13, weight: 800, color: F.surge > 0 && F.kind !== 'dart' ? '#ffb070' : INK });
  if (inRed) text(ctx, 'EASE OFF!', cx, cy + 96, { align: 'center', size: 13, weight: 900, color: '#ff7a60' });
}

// ---------------------------------------------------------------- fish portrait box
function portrait(ctx, sp, x, y, w, h, anim, known = true) {
  const pg = ctx.createLinearGradient(0, y, 0, y + h);
  pg.addColorStop(0, '#3f8a98'); pg.addColorStop(1, '#123848');
  rr(ctx, x, y, w, h, 10); ctx.fillStyle = known ? pg : 'rgba(255,255,255,0.06)'; ctx.fill();
  ctx.save(); rr(ctx, x, y, w, h, 10); ctx.clip();
  if (known) { ctx.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + 20 + i * w / 5, y + h - 12 - (i % 2) * 14, 3 + (i % 3), 0, 7); ctx.fill(); } }
  const len = Math.min(w * 0.78, (h * 0.62) / Math.max(0.18, sp.shape.h), sp.shape.len * 4);
  const px = x + w / 2 + len * 0.06;
  drawFish(ctx, sp, px, y + h / 2, len, 1, anim * 3, known ? 'full' : 'shadow', 1, { wig: known ? 0.5 : 0, color: '#05070c' });
  ctx.restore();
  rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 10); ctx.strokeStyle = 'rgba(255,240,210,0.25)'; ctx.lineWidth = 1; ctx.stroke();
}
const stars = (sp) => (sp.rarity >= 20 ? 1 : sp.rarity >= 12 ? 2 : sp.rarity >= 6 ? 3 : sp.rarity >= 3.5 ? 4 : 5);
function starRow(ctx, n, x, y, size = 12, align = 'left') {
  const s = '★'.repeat(n) + '☆'.repeat(5 - n);
  text(ctx, s, x, y, { size, weight: 700, color: GOLD, align });
}
function ribbon(ctx, label, x, y, col) {
  ctx.font = font(900, 14);
  const w = ctx.measureText(label).width + 28;
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 10, y + 13); ctx.lineTo(x + w, y + 26); ctx.lineTo(x, y + 26); ctx.closePath(); ctx.fill();
  text(ctx, label, x + 12, y + 18, { size: 14, weight: 900, color: '#2a1600' });
  return w;
}

// ---------------------------------------------------------------- catch card
function catchCard(ctx, g, ui, anim) {
  const c = g.card, sp = SPECIES_BY_ID[c.sp];
  const x = g.overlay === 'log' ? 340 : 380, y = 150, w = 520, h = 450;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, x, y, w, h, { fill: '#f3e9d2', stroke: '#6a4a2e', lw: 3, r: 16, shadow: 30 });
  rr(ctx, x + 8, y + 8, w - 16, h - 16, 12); ctx.strokeStyle = 'rgba(106,74,46,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  let rx = x + 24;
  if (c.isNew) rx += ribbon(ctx, 'NEW SPECIES!', rx, y - 13, GOLD) + 8;
  if (c.isPB) ribbon(ctx, 'PERSONAL BEST!', rx, y - 13, '#7fe0c8');
  portrait(ctx, sp, x + 24, y + 28, w - 48, 180, anim);
  if (sp.golden || sp.value >= 50) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) { const a = anim * 0.8 + i * 0.7; ctx.fillStyle = `rgba(255,230,140,${0.35 + 0.3 * Math.sin(anim * 3 + i)})`; ctx.beginPath(); ctx.arc(x + w / 2 + Math.cos(a) * 200, y + 118 + Math.sin(a * 1.3) * 70, 2.2, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  text(ctx, sp.name, x + w / 2, y + 246, { align: 'center', size: 28, weight: 900, color: '#2e2016' });
  starRow(ctx, stars(sp), x + w / 2, y + 268, 14, 'center');
  text(ctx, sp.blurb, x + w / 2, y + 290, { align: 'center', size: 13, weight: 500, color: '#6a5440' });
  const stat = (lx, v, l) => { text(ctx, v, lx, y + 334, { align: 'center', size: 24, weight: 900, color: '#2e2016' }); text(ctx, l, lx, y + 352, { align: 'center', size: 10, weight: 800, color: '#8a6a4a' }); };
  stat(x + 100, `${c.kg.toFixed(2)} kg`, 'WEIGHT');
  stat(x + 260, `${c.cm} cm`, 'LENGTH');
  stat(x + 420, `${c.value}¢`, 'VALUE');
  ctx.strokeStyle = 'rgba(106,74,46,0.3)'; ctx.beginPath(); ctx.moveTo(x + 30, y + 370); ctx.lineTo(x + w - 30, y + 370); ctx.stroke();
  text(ctx, c.kept ? `Into the bucket (${c.bucketN}/${c.cap})` : `Bucket full (${c.cap}/${c.cap}) — released back to the lake`, x + w / 2, y + 392, { align: 'center', size: 14, weight: 700, color: c.kept ? '#2f6a4a' : '#a2402a' });
  text(ctx, `Day total: ${c.n} fish · ${c.dayValue}¢ of catch`, x + w / 2, y + 414, { align: 'center', size: 14, weight: 700, color: '#2e2016' });
  text(ctx, 'Space / click to continue', x + w / 2, y + 436, { align: 'center', size: 12, weight: 600, color: `rgba(106,74,46,${0.6 + 0.4 * Math.sin(anim * 4)})` });
  ui.buttons.push({ id: 'card', x, y, w, h, enabled: true });
}

// ---------------------------------------------------------------- log panel
function logPanel(ctx, g, ui, anim) {
  const x = 892, y = 88, w = 376, h = 652;
  panel(ctx, x, y, w, h, { fill: 'rgba(16,20,34,0.9)' });
  const found = Object.keys(g.log).length;
  text(ctx, 'LAKE LOG', x + 18, y + 30, { size: 18, weight: 900, color: GOLD });
  text(ctx, `${found}/${SPECIES.length} species · ${g.caught} fish`, x + w - 50, y + 30, { size: 13, weight: 700, align: 'right', color: DIM });
  button(ctx, ui, 'log', x + w - 40, y + 12, 26, 24, '✕', { size: 12 });
  const rowH = 66;
  SPECIES.forEach((sp, i) => {
    const ry = y + 44 + i * rowH;
    const e = g.log[sp.id];
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(x + 8, ry, w - 16, rowH - 2); }
    portrait(ctx, sp, x + 14, ry + 6, 104, rowH - 14, e ? anim : 0, !!e);
    if (e) {
      text(ctx, sp.name, x + 130, ry + 22, { size: 15, weight: 800 });
      text(ctx, `×${e.count}`, x + w - 18, ry + 22, { size: 17, weight: 900, align: 'right', color: GOLD });
      text(ctx, `Best ${e.bestKg.toFixed(2)} kg · ${e.bestCm} cm`, x + 130, ry + 41, { size: 12, weight: 600, color: INK });
      text(ctx, `~${sp.value}¢ each · ${e.value}¢ caught`, x + 130, ry + 57, { size: 11, weight: 600, color: DIM });
    } else {
      text(ctx, '???  undiscovered', x + 130, ry + 22, { size: 15, weight: 800, color: 'rgba(244,239,226,0.45)' });
      const where = sp.golden ? 'Only rises near dusk' : sp.depth[0] >= 0.5 ? 'Deep water · try deeper bait' : sp.hours[0] > 0 ? 'Wakes after midday' : sp.depth[1] <= 0.35 ? 'Shallows' : 'Mid water';
      text(ctx, where, x + 130, ry + 41, { size: 12, weight: 600, color: DIM });
      text(ctx, `~${sp.value}¢ each`, x + 130, ry + 57, { size: 11, weight: 600, color: 'rgba(244,239,226,0.4)' });
    }
    starRow(ctx, stars(sp), x + w - 18, ry + 57, 10, 'right');
  });
}

// ---------------------------------------------------------------- shop
function shopOverlay(ctx, g, ui, anim) {
  ctx.fillStyle = 'rgba(4,6,14,0.45)'; ctx.fillRect(0, 0, W, H);
  const x = 236, y = 92, w = 808, h = 640;
  panel(ctx, x, y, w, h, { fill: 'rgba(30,22,18,0.95)', stroke: 'rgba(255,210,140,0.45)', lw: 2, r: 16, shadow: 30 });
  // plank header
  rr(ctx, x + 10, y + 10, w - 20, 54, 10); ctx.fillStyle = '#6e4a30'; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + 12, y + 10 + i * 18); ctx.lineTo(x + w - 12, y + 10 + i * 18); ctx.stroke(); }
  text(ctx, 'THE BAIT & TACKLE CRATE', x + 28, y + 45, { size: 22, weight: 900, color: '#ffe3b0', stroke: 3 });
  coin(ctx, x + w - 210, y + 37, 11);
  text(ctx, `${g.coins}¢ in purse`, x + w - 192, y + 44, { size: 20, weight: 900, color: GOLD, stroke: 3 });
  button(ctx, ui, 'shop', x + w - 52, y + 22, 32, 30, '✕');
  // sell row
  const sy = y + 76;
  rr(ctx, x + 16, sy, w - 32, 64, 10); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
  const cap = gearOf(g).bucket.cap;
  text(ctx, `BUCKET ${g.bucket.length}/${cap}`, x + 32, sy + 24, { size: 12, weight: 800, color: GOLD });
  if (!g.bucket.length) text(ctx, 'Empty — go catch something!', x + 32, sy + 46, { size: 13, weight: 600, color: DIM });
  g.bucket.slice(0, 12).forEach((f, i) => {
    const sp = SPECIES_BY_ID[f.sp];
    drawFish(ctx, sp, x + 50 + i * 40, sy + 44, Math.min(34, sp.shape.len * 0.5), 1, i, 'full', 1, { wig: 0.3 });
  });
  if (g.bucket.length > 12) text(ctx, `+${g.bucket.length - 12}`, x + 530, sy + 48, { size: 13, weight: 800 });
  const bv = bucketValue(g);
  button(ctx, ui, 'sell', x + w - 236, sy + 12, 204, 40, g.bucket.length ? `Sell all · +${bv}¢` : 'Nothing to sell', { primary: g.bucket.length > 0, enabled: g.bucket.length > 0, size: 15 });
  // gear rows
  const kinds = ['rod', 'line', 'bait', 'bucket'];
  kinds.forEach((kind, r) => {
    const ry = sy + 80 + r * 116;
    text(ctx, SHOP_TITLES[kind].toUpperCase(), x + 22, ry + 14, { size: 12, weight: 800, color: GOLD });
    const items = SHOP[kind];
    const cw = (w - 44 - (items.length - 1) * 10) / items.length;
    items.forEach((it, i) => {
      const cx = x + 22 + i * (cw + 10), cy = ry + 22, ch = 84;
      const owned = g.owned[kind].includes(it.id), eq = g.equip[kind] === it.id, afford = g.coins >= it.price;
      const enabled = owned || afford;
      const hot = enabled && inside(ui.mouse, { x: cx, y: cy, w: cw, h: ch });
      ui.buttons.push({ id: `buy:${kind}:${it.id}`, x: cx, y: cy, w: cw, h: ch, enabled });
      rr(ctx, cx, cy, cw, ch, 10);
      ctx.fillStyle = eq ? 'rgba(80,190,130,0.3)' : !enabled ? 'rgba(255,255,255,0.03)' : hot ? 'rgba(255,220,150,0.2)' : 'rgba(255,255,255,0.09)';
      ctx.fill();
      ctx.strokeStyle = eq ? '#5fdc9a' : hot ? GOLD : 'rgba(255,230,190,0.2)'; ctx.lineWidth = eq ? 2 : 1; ctx.stroke();
      ctx.save();
      if (!enabled) ctx.globalAlpha = 0.42;
      text(ctx, it.name, cx + 12, cy + 24, { size: 15, weight: 800 });
      text(ctx, it.stat, cx + 12, cy + 44, { size: 12, weight: 600, color: DIM });
      const tag = eq ? 'EQUIPPED' : owned ? 'OWNED · click to equip' : it.price === 0 ? 'FREE' : `${it.price}¢`;
      if (!owned && it.price > 0) coin(ctx, cx + 20, cy + 66, 7);
      text(ctx, tag, cx + (!owned && it.price > 0 ? 32 : 12), cy + 71, { size: owned ? 12 : 16, weight: 900, color: eq ? '#7fffb8' : owned ? INK : afford ? GOLD : '#c08070' });
      if (!owned && !afford) text(ctx, `need ${it.price - g.coins}¢ more`, cx + cw - 10, cy + 71, { size: 10, weight: 700, color: '#c08070', align: 'right' });
      ctx.restore();
    });
  });
  text(ctx, 'Click an item to buy or equip · B / Esc to close · the clock waits while you shop', x + w / 2, y + h - 14, { align: 'center', size: 12, weight: 600, color: DIM });
}

// ---------------------------------------------------------------- title & results
function titleScreen(ctx, g, ui, anim) {
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(10,8,30,0.6)'); shade.addColorStop(0.45, 'rgba(10,8,30,0.05)'); shade.addColorStop(1, 'rgba(6,6,20,0.55)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.shadowColor = 'rgba(255,170,80,0.8)'; ctx.shadowBlur = 30;
  text(ctx, GAME_NAME.toUpperCase(), W / 2, 128, { align: 'center', size: 76, weight: 900, color: '#fff1d0', stroke: 6, strokeColor: 'rgba(60,24,40,0.7)' });
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,220,160,0.6)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(W / 2 - 300, 152); ctx.lineTo(W / 2 - 30, 152); ctx.moveTo(W / 2 + 30, 152); ctx.lineTo(W / 2 + 300, 152); ctx.stroke();
  ctx.fillStyle = '#ffc870'; ctx.beginPath(); ctx.arc(W / 2, 152, 6, 0, 7); ctx.fill();
  text(ctx, PREMISE, W / 2, 186, { align: 'center', size: 19, weight: 600, color: '#fff4e0', stroke: 4, strokeColor: 'rgba(30,14,30,0.55)' });
  const bx = W / 2 - 330, by = 560, bw = 660, bh = 150;
  panel(ctx, bx, by, bw, bh, { fill: 'rgba(14,16,30,0.78)' });
  const rows = [
    ['SPACE / mouse', 'hold to charge, release to cast · tap to hook · hold to reel'],
    ['← → / mouse', 'nudge the aim angle before you cast'],
    ['B · L', 'dock shop (or click the crates) · lake log'],
    ['P · M · R', 'pause · mute · restart the day'],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, bx + 190, by + 32 + i * 30, { align: 'right', size: 14, weight: 900, color: GOLD });
    text(ctx, v, bx + 206, by + 32 + i * 30, { size: 14, weight: 600 });
  });
  const pulse = 1 + Math.sin(anim * 3) * 0.03;
  ctx.save(); ctx.translate(W / 2, 506); ctx.scale(pulse, pulse);
  button(ctx, { buttons: [], mouse: ui.mouse ? { x: (ui.mouse.x - W / 2) / pulse, y: (ui.mouse.y - 506) / pulse } : null }, 'start', -130, -26, 260, 52, 'Start the day  ▶', { primary: true, size: 20, r: 26 });
  ctx.restore();
  ui.buttons.push({ id: 'start', x: W / 2 - 130, y: 480, w: 260, h: 52, enabled: true });
  text(ctx, `Enter or click · seed ${g.seed} · 6-minute day`, W / 2, 548, { align: 'center', size: 12, weight: 600, color: 'rgba(255,240,220,0.75)' });
}

function resultsScreen(ctx, g, ui, anim) {
  const r = g.results;
  ctx.fillStyle = 'rgba(6,4,18,0.55)'; ctx.fillRect(0, 0, W, H);
  const x = 330, y = 110, w = 620, h = 560;
  panel(ctx, x, y, w, h, { fill: 'rgba(22,18,40,0.94)', stroke: 'rgba(255,200,140,0.5)', lw: 2, r: 18, shadow: 30 });
  text(ctx, 'LANTERNFALL', x + w / 2, y + 44, { align: 'center', size: 14, weight: 900, color: GOLD });
  text(ctx, 'The light is gone — the day is done.', x + w / 2, y + 78, { align: 'center', size: 24, weight: 800 });
  // grade medallion
  const gx = x + w - 110, gy = y + 190;
  ctx.fillStyle = '#3a2a10'; ctx.beginPath(); ctx.arc(gx, gy + 3, 62, 0, 7); ctx.fill();
  const mg = ctx.createRadialGradient(gx - 20, gy - 20, 5, gx, gy, 62);
  mg.addColorStop(0, '#fff0b0'); mg.addColorStop(1, '#d89a28');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(gx, gy, 60, 0, 7); ctx.fill();
  text(ctx, r.grade, gx, gy + 26, { align: 'center', size: 72, weight: 900, color: '#4a2a08' });
  text(ctx, r.note, gx, gy + 88, { align: 'center', size: 13, weight: 700, color: GOLD });
  const rows = [
    ['Fish caught', `${r.caught}`],
    ['Coins earned', `${r.earned}¢${r.auto ? `  (dusk sale +${r.auto}¢)` : ''}`],
    ['Purse at dusk', `${r.coins}¢ (spent ${r.spent}¢ on gear)`],
    ['Species found', `${r.found}/${r.total}`],
    ['Casts made', `${r.casts}`],
    ['Score', `${r.score}`],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 40, y + 130 + i * 34, { size: 15, weight: 600, color: DIM });
    text(ctx, v, x + 220, y + 130 + i * 34, { size: 17, weight: 800 });
  });
  text(ctx, 'BEST FISH', x + 40, y + 352, { size: 12, weight: 900, color: GOLD });
  if (r.best) {
    const sp = SPECIES_BY_ID[r.best.sp];
    portrait(ctx, sp, x + 40, y + 364, 200, 100, anim);
    text(ctx, sp.name, x + 260, y + 394, { size: 20, weight: 900 });
    text(ctx, `${r.best.kg.toFixed(2)} kg · ${r.best.cm} cm · ${r.best.value}¢`, x + 260, y + 420, { size: 15, weight: 600 });
    starRow(ctx, stars(sp), x + 260, y + 444, 14);
  } else text(ctx, 'No fish today. The lake keeps its secrets.', x + 40, y + 390, { size: 15, weight: 600 });
  button(ctx, ui, 'again', x + w / 2 - 120, y + h - 74, 240, 48, 'Play another day  ▶', { primary: true, size: 18, r: 24 });
  text(ctx, 'Enter to play again · R to replay this seed', x + w / 2, y + h - 12, { align: 'center', size: 11, weight: 600, color: DIM });
}

// ---------------------------------------------------------------- entry
/** Draw all HUD/UI for the frame. ui: { buttons: [], mouse, muted }. */
export function drawHud(ctx, g, ui, anim) {
  ui.buttons = [];
  if (g.screen === 'title') { titleScreen(ctx, g, ui, anim); return; }
  if (g.screen === 'results') { resultsScreen(ctx, g, ui, anim); return; }
  topBar(ctx, g, ui, anim);
  if (g.phase === 'charging') powerMeter(ctx, g);
  if (g.phase === 'fight' || g.phase === 'landing') tensionGauge(ctx, g, anim);
  if (g.overlay === 'log' && g.phase !== 'fight' && g.phase !== 'landing') logPanel(ctx, g, ui, anim);
  hintLine(ctx, g);
  if (g.phase === 'card' && g.card) catchCard(ctx, g, ui, anim);
  if (g.overlay === 'shop') shopOverlay(ctx, g, ui, anim);
  toast(ctx, g);
  if (g.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, H / 2 - 10, { align: 'center', size: 56, weight: 900 });
    text(ctx, 'P to resume · R to restart the day', W / 2, H / 2 + 26, { align: 'center', size: 16, weight: 600, color: DIM });
    ui.buttons = ui.buttons.filter((b) => b.id === 'pause' || b.id === 'mute');
  }
}
