// Scene renderer: sky, ridges, lake, dock, angler, rod, line, bobber, fish, particles.
import {
  W, H, SURFACE_Y, BOTTOM_Y, DOCK_END_X, DOCK_Y, PALETTE, SPECIES_BY_ID, ROD_HAND, ROD_LEN, ANGLER_X, CRATE_RECT,
} from './config.js';
import { makeRng } from './random.js';
import { gearOf, hookY, predictCast, redStart } from './game.js';

// ---------------------------------------------------------------- colour helpers
const rgbCache = new Map();
export function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, c);
  }
  return c;
}
const toHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * k)); };
export const rgba = (hex, a) => { const c = rgb(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** The day's palette at t (0 dawn .. 1 dusk), interpolated between keyframes. */
export function paletteAt(t) {
  t = clamp01(t);
  let i = 0;
  while (i < PALETTE.length - 2 && t > PALETTE[i + 1].t) i++;
  const a = PALETTE[i], b = PALETTE[i + 1];
  const k = clamp01((t - a.t) / (b.t - a.t));
  const out = {};
  for (const key of Object.keys(a)) out[key] = typeof a[key] === 'string' ? mix(a[key], b[key], k) : a[key] + (b[key] - a[key]) * k;
  return out;
}
export const sunPos = (t) => ({ x: 90 + t * 1100, y: 410 - Math.sin(Math.PI * clamp01(t)) ** 0.85 * 330 });

// ---------------------------------------------------------------- static scenery (seeded)
let sceneCache = null;
function scenery(seed) {
  if (sceneCache && sceneCache.seed === seed) return sceneCache;
  const r = makeRng(`${seed}:scenery`);
  const ridge = (base, amp, step) => {
    const ph = [r.range(0, 6), r.range(0, 6), r.range(0, 6)];
    const pts = [];
    for (let x = -20; x <= W + 20; x += step) pts.push([x, base - amp * (0.55 * Math.sin(x / 210 + ph[0]) + 0.3 * Math.sin(x / 83 + ph[1]) + 0.15 * Math.sin(x / 37 + ph[2]) + 0.6)]);
    return pts;
  };
  const far = ridge(345, 120, 16);
  const mid = ridge(400, 60, 20);
  const pines = (pts, n, hmin, hmax) => Array.from({ length: n }, () => {
    const x = r.range(-10, W + 10);
    const seg = pts[Math.max(0, Math.min(pts.length - 1, Math.round((x + 20) / (pts[1][0] - pts[0][0]))))];
    return { x, y: seg[1] + 6, h: r.range(hmin, hmax) };
  });
  const shore = Array.from({ length: 110 }, (_, i) => ({ x: (i / 110) * (W + 40) - 20 + r.range(-6, 6), y: SURFACE_Y + 1, h: r.range(16, 44) }));
  return (sceneCache = {
    seed, far, mid, midPines: pines(mid, 70, 14, 30), shore,
    clouds: Array.from({ length: 6 }, () => ({ x: r.range(0, W), y: r.range(60, 230), s: r.range(0.6, 1.4), v: r.range(4, 10) })),
    stars: Array.from({ length: 70 }, () => ({ x: r.range(0, W), y: r.range(0, 300), b: r.range(0.3, 1) })),
    reeds: [...Array.from({ length: 18 }, () => ({ x: r.range(336, 440), h: r.range(36, 86), p: r.range(0, 6) })),
      ...Array.from({ length: 14 }, () => ({ x: r.range(1170, 1282), h: r.range(40, 96), p: r.range(0, 6) }))],
    lilies: [[392, 7], [452, 10], [508, 6], [1110, 9], [1150, 7]].map(([x, s]) => ({ x, s, p: r.range(0, 6), flower: r.chance(0.5) })),
    weeds: Array.from({ length: 34 }, () => ({ x: r.range(300, W), h: r.range(30, 110), p: r.range(0, 6) })),
    rocks: Array.from({ length: 12 }, () => ({ x: r.range(330, W), w: r.range(30, 90), h: r.range(12, 34) })),
    glints: Array.from({ length: 90 }, () => ({ x: r.next(), y: r.next() ** 2, p: r.range(0, 6), s: r.range(0.6, 1.6) })),
  });
}

// ---------------------------------------------------------------- particles & rings
export function createFx(seed = 1) { return { rings: [], parts: [], rng: makeRng(`${seed}:fx`), amb: 0 }; }
export function fxRings(fx, x, n = 3, size = 1) {
  for (let i = 0; i < n; i++) fx.rings.push({ x, r: 3, max: (26 + i * 16) * size, life: -i * 0.18, dur: 1.1 + i * 0.25, w: 1.6 });
}
export function fxSplash(fx, x, y, size = 1) {
  const r = fx.rng;
  for (let i = 0; i < 12 * size; i++) fx.parts.push({ x: x + r.range(-6, 6), y, vx: r.range(-90, 90) * size, vy: -r.range(90, 230) * size, life: r.range(0.5, 0.9), t: 0, g: 560, r: r.range(1.2, 2.8), kind: 'drop' });
  fxRings(fx, x, 3, size);
}
export function fxSpray(fx, x, y, n = 10, size = 1) {
  const r = fx.rng;
  for (let i = 0; i < n; i++) fx.parts.push({ x: x + r.range(-20, 20) * size, y: y + r.range(-4, 4), vx: r.range(-120, 120), vy: -r.range(60, 200) * size, life: r.range(0.35, 0.75), t: 0, g: 600, r: r.range(1, 2.4), kind: 'drop' });
}
export function fxSparkle(fx, x, y, n = 14, color = '#ffe28a') {
  const r = fx.rng;
  for (let i = 0; i < n; i++) { const a = r.range(0, 6.28), s = r.range(40, 150); fx.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: r.range(0.6, 1.1), t: 0, g: 120, r: r.range(1.5, 3), kind: 'spark', color }); }
}
export function updateFx(fx, dt, fish) {
  for (const ring of fx.rings) { ring.life += dt; if (ring.life > 0) ring.r = 3 + (ring.max - 3) * (1 - (1 - ring.life / ring.dur) ** 2); }
  fx.rings = fx.rings.filter((r) => r.life < r.dur);
  for (const p of fx.parts) { p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  fx.parts = fx.parts.filter((p) => p.t < p.life && !(p.kind === 'drop' && p.y > SURFACE_Y + 4 && p.vy > 0));
  fx.amb -= dt;
  if (fx.amb <= 0 && fish) {
    fx.amb = fx.rng.range(0.5, 1.4);
    const shallow = fish.filter((f) => f.y < SURFACE_Y + 70 && f.state !== 'hooked');
    const x = shallow.length && fx.rng.chance(0.6) ? fx.rng.pick(shallow).x : fx.rng.range(DOCK_END_X + 60, W);
    fx.rings.push({ x, r: 2, max: fx.rng.range(14, 30), life: 0, dur: 1.6, w: 1 });
  }
}

// ---------------------------------------------------------------- fish drawing
function profile(kind, s) {
  switch (kind) {
    case 'deep': return s < 0.35 ? 0.3 + 0.7 * Math.sin((s / 0.35) * Math.PI / 2) : 1 - 0.82 * ((s - 0.35) / 0.65) ** 1.3;
    case 'long': return s < 0.2 ? 0.4 + 0.6 * Math.sin((s / 0.2) * Math.PI / 2) : 1 - 0.68 * ((s - 0.2) / 0.8) ** 1.8;
    case 'eel': return s < 0.07 ? 0.55 + 0.45 * (s / 0.07) : 1 - 0.85 * ((s - 0.07) / 0.93) ** 3;
    case 'snout': return s < 0.4 ? 0.1 + 0.9 * (s / 0.4) ** 0.85 : 1 - 0.76 * ((s - 0.4) / 0.6) ** 1.4;
    default: return s < 0.28 ? 0.25 + 0.75 * Math.sin((s / 0.28) * Math.PI / 2) : 1 - 0.78 * ((s - 0.28) / 0.72) ** 1.5;
  }
}

function fishGeom(sp, L, phase, wig) {
  const sh = sp.shape, eel = sh.profile === 'eel';
  const bodyLen = eel ? L : L * 0.8;
  const Hh = (L * sh.h) / 2;
  const N = eel ? 22 : 14;
  const top = [], bot = [], mid = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const x = L / 2 - s * bodyLen;
    const wy = Math.sin(phase - s * (eel ? 6 : 3)) * wig * (eel ? s : s * s) * L * (eel ? 0.07 : 0.06);
    const th = Hh * profile(sh.profile, s);
    top.push([x, wy - th]);
    bot.push([x, wy + th * (eel ? 1 : 1.08)]);
    mid.push([x, wy]);
  }
  return { top, bot, mid, Hh, L, bodyLen, tail: mid[N], tailA: Math.cos(phase - 3) * 0.45 * wig };
}
const at = (arr, s) => arr[Math.round(s * (arr.length - 1))];

function bodyPath(ctx, G) {
  const { top, bot, Hh } = G;
  ctx.beginPath();
  ctx.moveTo(bot[0][0], bot[0][1]);
  ctx.quadraticCurveTo(top[0][0] + Hh * 0.45, (top[0][1] + bot[0][1]) / 2, top[0][0], top[0][1]);
  for (let i = 1; i < top.length; i++) ctx.lineTo(top[i][0], top[i][1]);
  for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
  ctx.closePath();
}

function finPaths(ctx, sp, G, phase) {
  const sh = sp.shape, { Hh, L } = G;
  const [tx, ty] = G.tail;
  // tail
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(G.tailA);
  const tl = L * 0.22, ped = Math.max(1.5, Hh * 0.2), tH = Math.max(Hh * 1.05, L * 0.1);
  ctx.beginPath();
  switch (sh.tail) {
    case 'fork':
      ctx.moveTo(2, -ped); ctx.quadraticCurveTo(-tl * 0.5, -tH * 0.3, -tl, -tH); ctx.quadraticCurveTo(-tl * 0.7, -tH * 0.3, -tl * 0.55, 0);
      ctx.quadraticCurveTo(-tl * 0.7, tH * 0.3, -tl, tH); ctx.quadraticCurveTo(-tl * 0.5, tH * 0.3, 2, ped); break;
    case 'fan':
      ctx.moveTo(2, -ped); ctx.lineTo(-tl, -tH * 0.85); ctx.quadraticCurveTo(-tl * 0.85, 0, -tl, tH * 0.85); ctx.lineTo(2, ped); break;
    case 'round':
      ctx.moveTo(2, -ped); ctx.bezierCurveTo(-tl * 0.5, -tH * 0.9, -tl * 1.1, -tH * 0.6, -tl * 1.05, 0); ctx.bezierCurveTo(-tl * 1.1, tH * 0.6, -tl * 0.5, tH * 0.9, 2, ped); break;
    case 'veil': {
      const sw = Math.sin(phase * 0.7) * tH * 0.3;
      ctx.moveTo(2, -ped); ctx.bezierCurveTo(-tl * 0.6, -tH * 1.3, -tl * 1.5, -tH * 0.9 + sw, -tl * 1.7, -tH * 0.2 + sw);
      ctx.quadraticCurveTo(-tl * 1.0, 0, -tl * 1.7, tH * 0.5 + sw); ctx.bezierCurveTo(-tl * 1.3, tH * 1.1, -tl * 0.5, tH * 1.1, 2, ped); break;
    }
    case 'shark':
      ctx.moveTo(2, -ped); ctx.quadraticCurveTo(-tl * 0.6, -tH * 0.6, -tl * 1.25, -tH * 1.15); ctx.quadraticCurveTo(-tl * 0.8, -tH * 0.1, -tl * 0.55, 0);
      ctx.quadraticCurveTo(-tl * 0.6, tH * 0.3, -tl * 0.7, tH * 0.55); ctx.quadraticCurveTo(-tl * 0.3, tH * 0.3, 2, ped); break;
    default: break;
  }
  ctx.closePath();
  ctx.restore();
  // dorsal
  const fin = (a, b, hgt, sweep, spikes) => {
    const p0 = at(G.top, a), p1 = at(G.top, b);
    ctx.moveTo(p0[0], p0[1] + 1);
    if (spikes) {
      for (let i = 1; i <= spikes; i++) { const k = i / spikes, x = p0[0] + (p1[0] - p0[0]) * k, y = p0[1] + (p1[1] - p0[1]) * k; ctx.lineTo(x + 2, y - hgt * (1 - 0.35 * k)); ctx.lineTo(x, y - hgt * 0.45); }
    } else ctx.quadraticCurveTo(p0[0] - sweep, p0[1] - hgt * 1.25, p1[0] - sweep * 0.5, p1[1] - hgt * 0.2);
    ctx.lineTo(p1[0], p1[1] + 1);
    ctx.closePath();
  };
  ctx.beginPath();
  switch (sh.dorsal) {
    case 'spiky': fin(0.22, 0.58, Hh * 0.75, 0, 6); break;
    case 'tall': fin(0.26, 0.6, Hh * 0.85, L * 0.12, 0); break;
    case 'rear': fin(0.62, 0.8, Hh * 0.8, L * 0.06, 0); break;
    case 'ribbon': fin(0.25, 1, Hh * 0.55, L * 0.05, 0); break;
    case 'small': fin(0.45, 0.56, Hh * 0.6, L * 0.03, 0); break;
    default: fin(0.32, 0.55, Hh * 0.5, L * 0.05, 0);
  }
  // anal fin + pectoral
  if (sh.profile !== 'eel') {
    const q0 = at(G.bot, 0.6), q1 = at(G.bot, 0.74);
    ctx.moveTo(q0[0], q0[1] - 1); ctx.quadraticCurveTo(q0[0] - L * 0.05, q0[1] + Hh * 0.6, q1[0], q1[1] - 1); ctx.closePath();
    const pc = at(G.mid, 0.24), fl = Math.sin(phase * 1.3) * 0.4;
    ctx.moveTo(pc[0], pc[1] + Hh * 0.25);
    ctx.quadraticCurveTo(pc[0] - L * 0.08, pc[1] + Hh * (0.75 + fl), pc[0] - L * 0.12, pc[1] + Hh * (0.5 + fl));
    ctx.closePath();
  } else {
    const q0 = at(G.bot, 0.35), q1 = at(G.bot, 1);
    ctx.moveTo(q0[0], q0[1]); ctx.quadraticCurveTo((q0[0] + q1[0]) / 2, q0[1] + Hh * 0.9, q1[0] - 4, q1[1]); ctx.closePath();
  }
}

function pattern(ctx, sp, G) {
  const { L, Hh } = G;
  ctx.fillStyle = sp.mark;
  ctx.strokeStyle = sp.mark;
  switch (sp.pattern) {
    case 'stripe':
      ctx.globalAlpha = 0.7; ctx.lineWidth = Math.max(1.2, Hh * 0.28); ctx.beginPath();
      G.mid.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - Hh * 0.05) : ctx.moveTo(x, y - Hh * 0.05))); ctx.stroke(); break;
    case 'bars':
      ctx.globalAlpha = 0.6;
      for (let i = 0; i < 6; i++) { const p = at(G.top, 0.25 + i * 0.11); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - L * 0.035, p[1] + Hh * 1.4); ctx.lineTo(p[0] - L * 0.07, p[1] + Hh * 1.4); ctx.lineTo(p[0] - L * 0.04, p[1]); ctx.fill(); } break;
    case 'scales':
      ctx.globalAlpha = 0.35; ctx.lineWidth = 1;
      for (let i = 0; i < 9; i++) for (let j = -2; j <= 2; j++) { const p = at(G.mid, 0.2 + i * 0.075); ctx.beginPath(); ctx.arc(p[0] + (j & 1) * 3, p[1] + j * Hh * 0.33, Hh * 0.18, -1.2, 1.2); ctx.stroke(); } break;
    case 'speckle':
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < 26; i++) { const p = at(G.mid, 0.12 + ((i * 37) % 70) / 100); ctx.beginPath(); ctx.arc(p[0] + (i % 3), p[1] - Hh * 0.75 + ((i * 53) % 100) / 100 * Hh * 1.1, Math.max(0.8, L * 0.008), 0, 7); ctx.fill(); }
      ctx.strokeStyle = sp.stripe; ctx.globalAlpha = 0.65; ctx.lineWidth = Math.max(1.5, Hh * 0.3); ctx.beginPath();
      G.mid.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + Hh * 0.1) : ctx.moveTo(x, y + Hh * 0.1))); ctx.stroke(); break;
    case 'spots':
      ctx.globalAlpha = 0.75;
      for (let i = 0; i < 22; i++) { const p = at(G.mid, 0.15 + ((i * 41) % 80) / 100); ctx.beginPath(); ctx.ellipse(p[0], p[1] - Hh * 0.7 + ((i * 29) % 100) / 100 * Hh * 1.3, L * 0.014, L * 0.007, 0, 0, 7); ctx.fill(); } break;
    case 'mottle':
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 12; i++) { const p = at(G.mid, 0.1 + ((i * 23) % 85) / 100); ctx.beginPath(); ctx.ellipse(p[0], p[1] - Hh * 0.5 + ((i * 61) % 100) / 100 * Hh * 0.6, L * 0.04, Hh * 0.25, i, 0, 7); ctx.fill(); } break;
    case 'glow':
      ctx.globalAlpha = 0.9; ctx.shadowColor = sp.mark; ctx.shadowBlur = 6;
      for (let i = 0; i < 12; i++) { const p = at(G.mid, 0.12 + i * 0.07); ctx.beginPath(); ctx.arc(p[0], p[1] - Hh * 0.1, Math.max(1, Hh * 0.22), 0, 7); ctx.fill(); }
      ctx.shadowBlur = 0; break;
    case 'scutes':
      ctx.globalAlpha = 0.7;
      for (let row = -1; row <= 1; row++) for (let i = 0; i < 10; i++) { const p = at(G.mid, 0.2 + i * 0.075); const y = p[1] + row * Hh * 0.6, s = L * 0.012; ctx.beginPath(); ctx.moveTo(p[0] - s, y); ctx.lineTo(p[0], y - s); ctx.lineTo(p[0] + s, y); ctx.lineTo(p[0], y + s); ctx.fill(); } break;
    case 'shimmer': {
      ctx.globalAlpha = 0.55; ctx.lineWidth = 1.3; ctx.strokeStyle = sp.mark;
      for (let i = 0; i < 10; i++) for (let j = -1; j <= 1; j++) { const p = at(G.mid, 0.18 + i * 0.07); ctx.beginPath(); ctx.arc(p[0] + (j & 1) * 3, p[1] + j * Hh * 0.38, Hh * 0.2, -1.1, 1.1); ctx.stroke(); }
      break;
    }
    default: break;
  }
  ctx.globalAlpha = 1;
}

/**
 * Draw one fish. mode 'shadow' = soft silhouette under water; 'full' = coloured portrait.
 * len = body length px, dir = +1 facing right / -1 left, wig = tail-wiggle amount.
 */
export function drawFish(ctx, sp, x, y, len, dir, phase, mode = 'shadow', alpha = 1, opt = {}) {
  const G = fishGeom(sp, len, phase, opt.wig ?? 1);
  ctx.save();
  ctx.translate(x, y);
  if (opt.tilt) ctx.rotate(opt.tilt * dir);
  ctx.scale(dir, 1);
  ctx.globalAlpha = alpha;
  if (mode === 'shadow') {
    const col = opt.color || '#0a1020';
    if (sp.golden) { ctx.shadowColor = 'rgba(255,200,60,0.9)'; ctx.shadowBlur = 18; }
    else if (opt.rim) { ctx.shadowColor = opt.rim; ctx.shadowBlur = 8; }
    ctx.fillStyle = col;
    finPaths(ctx, sp, G, phase); ctx.fill();
    bodyPath(ctx, G); ctx.fill();
    ctx.shadowBlur = 0;
    // a faint light edge along the back so dark silhouettes still read against deep water
    if (opt.edge) {
      ctx.strokeStyle = opt.edge; ctx.lineWidth = 1.2; ctx.beginPath();
      G.top.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.stroke();
    }
    if (sp.golden) { ctx.globalAlpha = alpha * 0.55; ctx.fillStyle = '#ffcc4a'; bodyPath(ctx, G); ctx.fill(); }
    if (sp.pattern === 'glow') { ctx.globalAlpha = alpha * 0.7; ctx.fillStyle = sp.mark; for (let i = 0; i < 8; i++) { const p = at(G.mid, 0.15 + i * 0.1); ctx.beginPath(); ctx.arc(p[0], p[1], 1.4, 0, 7); ctx.fill(); } }
    ctx.restore();
    return;
  }
  // full colour
  ctx.fillStyle = rgba(sp.fin, 0.92);
  ctx.strokeStyle = rgba(mix(sp.fin, '#000000', 0.4), 0.8);
  ctx.lineWidth = 1;
  finPaths(ctx, sp, G, phase); ctx.fill(); ctx.stroke();
  const grad = ctx.createLinearGradient(0, -G.Hh, 0, G.Hh);
  grad.addColorStop(0, mix(sp.body, '#000000', 0.35));
  grad.addColorStop(0.45, sp.body);
  grad.addColorStop(1, sp.belly);
  bodyPath(ctx, G);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.save();
  ctx.clip();
  pattern(ctx, sp, G);
  // top sheen
  const sheen = ctx.createLinearGradient(0, -G.Hh, 0, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0.0)');
  sheen.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-len, -G.Hh, len * 2, G.Hh);
  ctx.restore();
  ctx.strokeStyle = mix(sp.body, '#000000', 0.55);
  ctx.lineWidth = Math.max(1, len / 90);
  bodyPath(ctx, G); ctx.stroke();
  // gill + eye
  const gp = at(G.mid, 0.2), ep = at(G.mid, 0.08);
  ctx.strokeStyle = rgba(mix(sp.body, '#000000', 0.6), 0.6);
  ctx.beginPath(); ctx.arc(gp[0] + G.Hh * 0.5, gp[1], G.Hh * 0.62, Math.PI * 0.7, Math.PI * 1.3); ctx.stroke();
  const er = Math.max(1.6, Math.min(G.Hh * 0.24, len * 0.035));
  ctx.fillStyle = '#f8f4e8'; ctx.beginPath(); ctx.arc(ep[0], ep[1] - G.Hh * 0.22, er, 0, 7); ctx.fill();
  ctx.fillStyle = '#121212'; ctx.beginPath(); ctx.arc(ep[0] + er * 0.2, ep[1] - G.Hh * 0.22, er * 0.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ep[0] + er * 0.4, ep[1] - G.Hh * 0.22 - er * 0.3, er * 0.22, 0, 7); ctx.fill();
  if (sp.whiskers) {
    ctx.strokeStyle = sp.golden ? '#fff' : '#d8c098'; ctx.lineWidth = 1.2;
    const n = G.top[0];
    for (const k of [-1, 1, 2]) { ctx.beginPath(); ctx.moveTo(n[0], n[1] + G.Hh * 0.8); ctx.quadraticCurveTo(n[0] + len * 0.1, n[1] + G.Hh * (0.8 + k * 0.4), n[0] + len * 0.05, n[1] + G.Hh * (1.6 + k * 0.5)); ctx.stroke(); }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- rod geometry
/** Rod hand, control point and tip for the current pose. */
export function rodGeom(g, anim) {
  const F = g.fight;
  let a = g.aim + 12, b = 0.03;
  switch (g.screen === 'title' && !g.cast ? 'title' : g.phase) {
    case 'title': a = 40 + Math.sin(anim * 0.8) * 3; break;
    case 'charging': a = g.aim + 12 + g.charge * 88; break;
    case 'flying': { const p = Math.min(1, g.cast.t / 0.22); a = g.cast.aim + 100 - p * 110; b = 0.1 * (1 - p); break; }
    case 'waiting': a = 30; b = 0.06 + g.bobber.dip * 0.12; break;
    case 'bite': a = 28; b = 0.3 + Math.sin(anim * 40) * 0.04; break;
    case 'fight': a = 58 - F.T * 8; b = 0.15 + F.T * 0.85 + (F.surge > 0 ? Math.sin(anim * 30) * 0.04 : 0); break;
    case 'landing': a = 66; b = 0.35; break;
    case 'card': case 'done': a = 52; break;
    default: break;
  }
  const ar = (a * Math.PI) / 180, br = ar - b;
  const hx = ROD_HAND.x, hy = ROD_HAND.y;
  const L = ROD_LEN * (1 - 0.1 * b);
  return {
    hx, hy, bx: hx - Math.cos(ar) * 24, by: hy + Math.sin(ar) * 24,
    cx: hx + Math.cos(ar) * ROD_LEN * 0.6, cy: hy - Math.sin(ar) * ROD_LEN * 0.6,
    tx: hx + Math.cos(br) * L, ty: hy - Math.sin(br) * L, bend: b,
  };
}

// ---------------------------------------------------------------- scene layers
function pine(ctx, x, y, h) {
  const w = h * 0.36;
  ctx.moveTo(x, y - h);
  for (let i = 0; i < 3; i++) {
    const k = (i + 1) / 3;
    ctx.lineTo(x + w * k, y - h + h * k * 0.95);
    ctx.lineTo(x + w * k * 0.45, y - h + h * k * 0.95);
  }
  ctx.lineTo(x + w * 0.1, y); ctx.lineTo(x - w * 0.1, y);
  for (let i = 2; i >= 0; i--) {
    const k = (i + 1) / 3;
    ctx.lineTo(x - w * k * 0.45, y - h + h * k * 0.95);
    ctx.lineTo(x - w * k, y - h + h * k * 0.95);
  }
  ctx.closePath();
}
function ridgePath(ctx, pts, base) {
  ctx.beginPath(); ctx.moveTo(-20, base);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(W + 20, base); ctx.closePath();
}

function drawSky(ctx, P, S, t, anim) {
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE_Y);
  sky.addColorStop(0, P.skyTop); sky.addColorStop(0.55, P.skyMid); sky.addColorStop(1, P.skyLow);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, SURFACE_Y);
  const night = clamp01((t - 0.84) / 0.16) + clamp01((0.06 - t) / 0.06) * 0.6;
  if (night > 0) for (const s of S.stars) { ctx.fillStyle = `rgba(255,250,235,${night * s.b * (0.6 + 0.4 * Math.sin(anim * 2 + s.x))})`; ctx.fillRect(s.x, s.y, 1.6, 1.6); }
  const sun = sunPos(t);
  const glow = ctx.createRadialGradient(sun.x, sun.y, 10, sun.x, sun.y, 300);
  glow.addColorStop(0, rgba(P.glow, 0.75)); glow.addColorStop(0.3, rgba(P.glow, 0.25)); glow.addColorStop(1, rgba(P.glow, 0));
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, SURFACE_Y);
  ctx.fillStyle = P.sun; ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(sun.x - 6, sun.y - 6, 18, 0, 7); ctx.fill();
  if (t > 0.8) { const mA = clamp01((t - 0.8) / 0.15); ctx.fillStyle = `rgba(246,240,220,${0.85 * mA})`; ctx.beginPath(); ctx.arc(170, 110, 17, 0, 7); ctx.fill(); ctx.fillStyle = rgba(P.skyTop, mA); ctx.beginPath(); ctx.arc(178, 105, 15, 0, 7); ctx.fill(); }
  for (const c of S.clouds) {
    const x = ((c.x + anim * c.v) % (W + 300)) - 150;
    ctx.fillStyle = rgba(P.cloud, 0.55);
    ctx.beginPath();
    ctx.ellipse(x, c.y, 70 * c.s, 13 * c.s, 0, 0, 7); ctx.ellipse(x + 30 * c.s, c.y - 9 * c.s, 40 * c.s, 14 * c.s, 0, 0, 7); ctx.ellipse(x - 34 * c.s, c.y - 4 * c.s, 30 * c.s, 10 * c.s, 0, 0, 7);
    ctx.fill();
  }
}

function drawRidges(ctx, P, S, reflect) {
  ctx.fillStyle = P.ridgeFar; ridgePath(ctx, S.far, SURFACE_Y); ctx.fill();
  if (!reflect) {
    const mist = ctx.createLinearGradient(0, 300, 0, 400);
    mist.addColorStop(0, rgba(P.mist, 0)); mist.addColorStop(0.7, rgba(P.mist, 0.55)); mist.addColorStop(1, rgba(P.mist, 0.2));
    ctx.fillStyle = mist; ctx.fillRect(0, 290, W, 120);
  }
  ctx.fillStyle = P.ridgeMid; ridgePath(ctx, S.mid, SURFACE_Y); ctx.fill();
  ctx.beginPath(); for (const p of S.midPines) pine(ctx, p.x, p.y, p.h); ctx.fill();
  if (!reflect) {
    const mist2 = ctx.createLinearGradient(0, 395, 0, SURFACE_Y);
    mist2.addColorStop(0, rgba(P.mist, 0)); mist2.addColorStop(1, rgba(P.mist, 0.5));
    ctx.fillStyle = mist2; ctx.fillRect(0, 395, W, SURFACE_Y - 395);
  }
  ctx.fillStyle = P.ridgeNear;
  ctx.beginPath(); for (const p of S.shore) pine(ctx, p.x, p.y, p.h); ctx.fill();
  ctx.fillRect(0, SURFACE_Y - 4, W, 5);
}

function drawWater(ctx, P, S, t, anim) {
  const wg = ctx.createLinearGradient(0, SURFACE_Y, 0, BOTTOM_Y);
  wg.addColorStop(0, P.waterTop); wg.addColorStop(0.35, mix(P.waterTop, P.waterDeep, 0.55)); wg.addColorStop(1, P.waterDeep);
  ctx.fillStyle = wg; ctx.fillRect(0, SURFACE_Y, W, BOTTOM_Y - SURFACE_Y);
  // mirrored ridges
  ctx.save();
  ctx.beginPath(); ctx.rect(0, SURFACE_Y, W, 130); ctx.clip();
  ctx.globalAlpha = 0.32;
  ctx.translate(0, SURFACE_Y * 2); ctx.scale(1, -1);
  drawRidges(ctx, P, S, true);
  ctx.restore();
  // fade the reflection out with depth
  const rf = ctx.createLinearGradient(0, SURFACE_Y, 0, SURFACE_Y + 130);
  rf.addColorStop(0, rgba(P.waterTop, 0)); rf.addColorStop(1, rgba(mix(P.waterTop, P.waterDeep, 0.5), 1));
  ctx.fillStyle = rf; ctx.fillRect(0, SURFACE_Y, W, 130);
  // light shafts
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const x = 380 + i * 160 + Math.sin(anim * 0.3 + i) * 30;
    const g = ctx.createLinearGradient(0, SURFACE_Y, 0, SURFACE_Y + 300);
    g.addColorStop(0, rgba(P.shine, 0.07)); g.addColorStop(1, rgba(P.shine, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x, SURFACE_Y); ctx.lineTo(x + 40, SURFACE_Y); ctx.lineTo(x + 120, SURFACE_Y + 300); ctx.lineTo(x + 50, SURFACE_Y + 300); ctx.fill();
  }
  ctx.restore();
  // lake bed: rocks and swaying weeds
  ctx.fillStyle = mix(P.waterDeep, '#000000', 0.35);
  ctx.beginPath(); ctx.moveTo(0, BOTTOM_Y);
  for (const r of S.rocks) { ctx.moveTo(r.x - r.w / 2, BOTTOM_Y); ctx.quadraticCurveTo(r.x, BOTTOM_Y - r.h * 2, r.x + r.w / 2, BOTTOM_Y); }
  ctx.fill();
  ctx.strokeStyle = rgba(mix(P.waterDeep, '#3a6a3a', 0.35), 0.8); ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const w of S.weeds) {
    ctx.beginPath(); ctx.moveTo(w.x, BOTTOM_Y);
    ctx.quadraticCurveTo(w.x + Math.sin(anim * 0.9 + w.p) * 16, BOTTOM_Y - w.h * 0.6, w.x + Math.sin(anim * 0.9 + w.p + 1) * 22, BOTTOM_Y - w.h);
    ctx.stroke();
  }
}

function drawSurfaceLight(ctx, P, S, t, anim) {
  const sun = sunPos(t);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // glitter column under the sun
  for (let i = 0; i < 26; i++) {
    const y = SURFACE_Y + 3 + i * i * 0.28;
    const w = (20 + i * 3) * (0.6 + 0.4 * Math.sin(anim * 3 + i * 1.7));
    ctx.fillStyle = rgba(P.shine, 0.32 * (1 - i / 26));
    ctx.fillRect(sun.x - w / 2 + Math.sin(anim * 2 + i) * 6, y, w, 1.6);
  }
  // horizontal sheen streaks
  ctx.strokeStyle = rgba(P.shine, 0.16); ctx.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    const y = SURFACE_Y + 6 + i * 8 + i * i * 0.6;
    const x = ((i * 197 + anim * (8 + i)) % (W + 200)) - 100;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 60 + i * 6, y); ctx.stroke();
  }
  // sparkle glints, denser toward the sun
  for (const s of S.glints) {
    const x = s.x * W, y = SURFACE_Y + 3 + s.y * 140;
    const near = 1 - Math.min(1, Math.abs(x - sun.x) / 520);
    const b = Math.max(0, Math.sin(anim * 2.2 * s.s + s.p)) ** 10 * (0.35 + 0.65 * near);
    if (b < 0.05) continue;
    ctx.fillStyle = rgba(P.shine, b);
    const l = 3 + 5 * b * s.s;
    ctx.fillRect(x - l, y - 0.6, l * 2, 1.2);
    ctx.fillRect(x - 0.6, y - l * 0.4, 1.2, l * 0.8);
  }
  ctx.restore();
}

function drawShoreLife(ctx, P, S, anim, front) {
  if (!front) {
    for (const l of S.lilies) {
      const y = SURFACE_Y + 3 + Math.sin(anim + l.p) * 0.8;
      ctx.fillStyle = mix(P.ridgeNear, '#4f8a3c', 0.55);
      ctx.beginPath(); ctx.ellipse(l.x, y, l.s * 2.2, l.s * 0.55, 0, 0.25, Math.PI * 2 - 0.1); ctx.lineTo(l.x, y); ctx.fill();
      if (l.flower) { ctx.fillStyle = '#f6d6e4'; ctx.beginPath(); ctx.ellipse(l.x + 2, y - 3, 4, 3, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd34a'; ctx.fillRect(l.x + 1, y - 4, 2, 2); }
    }
    return;
  }
  ctx.lineCap = 'round';
  for (const r of S.reeds) {
    const sway = Math.sin(anim * 1.2 + r.p) * 5;
    ctx.strokeStyle = mix(P.ridgeNear, '#5c7a3a', 0.45); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(r.x, SURFACE_Y + 14); ctx.quadraticCurveTo(r.x + sway * 0.3, SURFACE_Y - r.h * 0.5, r.x + sway, SURFACE_Y - r.h); ctx.stroke();
    if (r.h > 60) { ctx.fillStyle = mix(P.wood, '#3a2414', 0.4); ctx.beginPath(); ctx.ellipse(r.x + sway, SURFACE_Y - r.h + 8, 3, 9, sway * 0.03, 0, 7); ctx.fill(); }
  }
}

function drawRings(ctx, P, fx) {
  for (const r of fx.rings) {
    if (r.life <= 0) continue;
    const a = (1 - r.life / r.dur) * 0.75;
    ctx.strokeStyle = rgba(P.shine, a); ctx.lineWidth = r.w;
    ctx.beginPath(); ctx.ellipse(r.x, SURFACE_Y + 1, r.r, r.r * 0.22, 0, 0, 7); ctx.stroke();
  }
}

function drawDock(ctx, P, g, anim) {
  const wood = P.wood, dark = mix(wood, '#000000', 0.45), light = mix(wood, '#ffe0b0', 0.25);
  // posts (with underwater part)
  for (const x of [16, 112, 214, 316]) {
    ctx.fillStyle = dark; ctx.fillRect(x - 6, DOCK_Y, 12, SURFACE_Y + 70 - DOCK_Y);
    ctx.fillStyle = rgba(P.waterTop, 0.55); ctx.fillRect(x - 6, SURFACE_Y, 12, 70);
    ctx.strokeStyle = rgba(P.shine, 0.5); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x, SURFACE_Y + 1, 10, 2, 0, 0, 7); ctx.stroke();
  }
  // lantern post + sign post
  ctx.fillStyle = dark; ctx.fillRect(312, 360, 8, DOCK_Y - 360); ctx.fillRect(312, 360, 22, 5);
  ctx.fillRect(140, 330, 6, DOCK_Y - 330);
  ctx.fillStyle = light; ctx.fillRect(122, 334, 44, 22);
  ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.strokeRect(122, 334, 44, 22);
  ctx.fillStyle = dark; ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('BAIT &', 144, 344); ctx.fillText('TACKLE', 144, 353);
  // planks: top strip + front face
  ctx.fillStyle = light; ctx.fillRect(0, DOCK_Y, DOCK_END_X + 6, 5);
  ctx.fillStyle = wood; ctx.fillRect(0, DOCK_Y + 5, DOCK_END_X + 6, 12);
  ctx.fillStyle = dark; ctx.fillRect(0, DOCK_Y + 17, DOCK_END_X + 6, 5);
  ctx.strokeStyle = rgba('#000000', 0.25); ctx.lineWidth = 1;
  for (let x = 22; x < DOCK_END_X; x += 26) { ctx.beginPath(); ctx.moveTo(x, DOCK_Y); ctx.lineTo(x, DOCK_Y + 17); ctx.stroke(); }
  // crates (shop)
  const c = CRATE_RECT, cw = mix(wood, '#c8a070', 0.3);
  const crate = (x, y, w, h) => {
    ctx.fillStyle = cw; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.beginPath(); ctx.moveTo(x + 2, y + 2); ctx.lineTo(x + w - 2, y + h - 2); ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2); ctx.stroke();
  };
  crate(c.x, c.y + 28, 44, 40); crate(c.x + 46, c.y + 28, 46, 40); crate(c.x + 22, c.y, 44, 28);
  if (g.screen === 'play' && !g.overlay) {
    ctx.fillStyle = `rgba(255,230,150,${0.55 + 0.25 * Math.sin(anim * 3)})`;
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillText('SHOP · B', c.x + 46, c.y - 6);
  }
  // bucket with tails peeking out
  const bx = 186, by = 394;
  const n = Math.min(4, g.bucket.length);
  for (let i = 0; i < n; i++) {
    const sp = SPECIES_BY_ID[g.bucket[i].sp];
    ctx.fillStyle = sp.fin; ctx.beginPath(); const tx = bx + 4 + i * 6, s = Math.sin(anim * 4 + i) * 2;
    ctx.moveTo(tx, by + 2); ctx.lineTo(tx - 5 + s, by - 10); ctx.lineTo(tx + 5 + s, by - 10); ctx.fill();
  }
  ctx.fillStyle = '#8c949c'; ctx.beginPath(); ctx.moveTo(bx - 14, by); ctx.lineTo(bx + 30, by); ctx.lineTo(bx + 26, DOCK_Y); ctx.lineTo(bx - 10, DOCK_Y); ctx.fill();
  ctx.strokeStyle = '#5a6068'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx - 13, by + 8); ctx.lineTo(bx + 29, by + 8); ctx.stroke();
  ctx.beginPath(); ctx.arc(bx + 8, by, 20, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  // lantern
  const lx = 330, ly = 378, lv = P.lantern;
  if (lv > 0.05) {
    const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 120);
    lg.addColorStop(0, `rgba(255,200,110,${0.6 * lv})`); lg.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = lg; ctx.fillRect(lx - 120, ly - 120, 240, 240);
    // broken, shimmering reflection of the lantern on the water
    for (let i = 0; i < 9; i++) {
      const wy = SURFACE_Y + 4 + i * 7, ww = (10 - i * 0.6) * (0.7 + 0.3 * Math.sin(anim * 3.1 + i * 1.9));
      ctx.fillStyle = `rgba(255,200,110,${0.42 * lv * (1 - i / 10)})`;
      ctx.fillRect(lx - ww / 2 + Math.sin(anim * 2 + i) * 3, wy, ww, 2.2);
    }
  }
  ctx.strokeStyle = '#2a2420'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(lx, 365); ctx.lineTo(lx, ly - 9); ctx.stroke();
  ctx.fillStyle = '#2a2420'; ctx.fillRect(lx - 7, ly - 10, 14, 3); ctx.fillRect(lx - 6, ly + 9, 12, 3);
  ctx.fillStyle = lv > 0.05 ? `rgb(255,${180 + 50 * lv},${90 + 40 * lv})` : '#c8b48c';
  ctx.fillRect(lx - 5, ly - 7, 10, 16);
  ctx.strokeStyle = '#2a2420'; ctx.strokeRect(lx - 5, ly - 7, 10, 16);
}

function drawAngler(ctx, P, g, R) {
  const x = ANGLER_X, foot = DOCK_Y;
  const shade = (c, k) => mix(c, P.skyTop, k);
  const coat = shade('#b4502e', 0.15), pants = shade('#3d4a5c', 0.15), skin = shade('#e2b48c', 0.1), hat = shade('#5b4a2e', 0.15);
  // legs + boots
  ctx.fillStyle = pants; ctx.fillRect(x - 11, 372, 9, foot - 380); ctx.fillRect(x + 2, 372, 9, foot - 380);
  ctx.fillStyle = '#2a221c'; ctx.fillRect(x - 13, foot - 9, 13, 9); ctx.fillRect(x + 1, foot - 9, 14, 9);
  // back arm to butt
  ctx.strokeStyle = mix(coat, '#000000', 0.25); ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 6, 334); ctx.lineTo(R.bx, R.by); ctx.stroke();
  // torso
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.moveTo(x - 14, 376); ctx.lineTo(x - 13, 330); ctx.quadraticCurveTo(x, 318, x + 13, 330); ctx.lineTo(x + 14, 376); ctx.closePath(); ctx.fill();
  ctx.fillStyle = mix(coat, '#000000', 0.3); ctx.fillRect(x - 14, 360, 28, 4);
  ctx.fillStyle = '#d8c070'; ctx.fillRect(x - 2, 361, 4, 3);
  // head, beard, hat
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x + 2, 308, 10, 0, 7); ctx.fill();
  ctx.fillStyle = shade('#7a5a3a', 0.2); ctx.beginPath(); ctx.arc(x + 4, 313, 7, 0.1, Math.PI - 0.3); ctx.fill();
  ctx.fillStyle = '#1a1a1a'; ctx.fillRect(x + 7, 305, 2, 2);
  ctx.fillStyle = hat; ctx.beginPath(); ctx.ellipse(x + 2, 300, 19, 4, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 8, 300); ctx.quadraticCurveTo(x + 2, 284, x + 12, 300); ctx.fill();
  ctx.fillStyle = shade('#c84a3a', 0.2); ctx.fillRect(x - 8, 297, 20, 3);
  // rod: cork butt, blank curve
  ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(R.bx, R.by); ctx.lineTo(R.hx, R.hy); ctx.stroke();
  ctx.strokeStyle = g.equip.rod === 'heron' ? '#2a3038' : g.equip.rod === 'ash' ? '#c8a26a' : '#9a7a4a';
  // tapered blank: thick butt section, fine tip section, with line guides along the curve
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(R.hx, R.hy); ctx.quadraticCurveTo(R.cx, R.cy, R.tx, R.ty); ctx.stroke();
  ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(R.hx, R.hy); ctx.quadraticCurveTo((R.hx + R.cx) / 2, (R.hy + R.cy) / 2, (R.hx + 2 * R.cx + R.tx) / 4, (R.hy + 2 * R.cy + R.ty) / 4); ctx.stroke();
  ctx.fillStyle = '#d8dce0';
  for (const k of [0.35, 0.6, 0.82, 1]) {
    const u = 1 - k, gx = u * u * R.hx + 2 * u * k * R.cx + k * k * R.tx, gy = u * u * R.hy + 2 * u * k * R.cy + k * k * R.ty;
    ctx.beginPath(); ctx.arc(gx, gy, 1.6, 0, 7); ctx.fill();
  }
  // reel
  ctx.fillStyle = '#c0c4c8'; ctx.beginPath(); ctx.arc(R.hx - 6, R.hy + 7, 5, 0, 7); ctx.fill();
  // front arm to hand
  ctx.strokeStyle = coat; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(x + 8, 334); ctx.lineTo(R.hx, R.hy); ctx.stroke();
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(R.hx, R.hy, 4, 0, 7); ctx.fill();
}

function lineTo(ctx, ax, ay, bx, by, sag, col, w = 1.2) {
  ctx.strokeStyle = col; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by); ctx.stroke();
}

function drawBobber(ctx, x, y, sunk) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#f4f0e6'; ctx.beginPath(); ctx.arc(0, 2, 6, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#e0402e'; ctx.beginPath(); ctx.arc(0, 2, 6, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -12); ctx.stroke();
  ctx.restore();
  if (sunk < 1) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - 9, SURFACE_Y + 1, 18, 1); }
}

const fishTone = (P) => mix(P.waterDeep, '#000000', 0.45);

// ---------------------------------------------------------------- main scene
export function renderScene(ctx, g, fx, anim) {
  const t = g.t, P = paletteAt(t), S = scenery(g.seed);
  drawSky(ctx, P, S, t, anim);
  drawRidges(ctx, P, S, false);
  drawWater(ctx, P, S, t, anim);
  // fish under the surface
  const hooked = g.fight ? g.fight.fish : g.landing ? g.landing.fish : null;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, SURFACE_Y + 2, W, BOTTOM_Y - SURFACE_Y); ctx.clip();
  const tone = fishTone(P);
  for (const f of g.lake.fish) {
    if (f === hooked) continue;
    const sp = SPECIES_BY_ID[f.sp];
    const depthK = (f.y - SURFACE_Y) / (BOTTOM_Y - SURFACE_Y);
    const a = f.alpha * (0.62 - depthK * 0.22) * (f.state === 'flee' ? 0.8 : 1);
    drawFish(ctx, sp, f.x, f.y, f.size, f.dir, f.phase, 'shadow', a, { color: tone, rim: rgba(P.shine, 0.35), edge: rgba(P.shine, 0.16 + depthK * 0.22), wig: f.state === 'flee' ? 1.8 : 1 });
  }
  if (hooked && hooked.y > SURFACE_Y - 4) {
    const sp = SPECIES_BY_ID[hooked.sp];
    drawFish(ctx, sp, hooked.x, hooked.y, hooked.size, hooked.dir, hooked.phase, 'shadow', 0.75, { color: tone, wig: 2 });
  }
  ctx.restore();
  drawSurfaceLight(ctx, P, S, t, anim);
  drawShoreLife(ctx, P, S, anim, false);
  drawRings(ctx, P, fx);
  // hooked fish near/above the surface in full colour
  if (hooked) {
    const sp = SPECIES_BY_ID[hooked.sp];
    const k = clamp01((SURFACE_Y + 60 - hooked.y) / 50);
    if (k > 0) {
      ctx.save();
      if (hooked.y > SURFACE_Y - 4) { ctx.beginPath(); ctx.rect(0, 0, W, SURFACE_Y + 26); ctx.clip(); }
      const tilt = g.fight && g.fight.leap > 0 ? (g.fight.leap - 0.5) * 1.2 : Math.sin(hooked.phase * 0.5) * 0.25;
      drawFish(ctx, sp, hooked.x, hooked.y, hooked.size, hooked.dir, hooked.phase, 'full', k, { wig: 2.2, tilt });
      ctx.restore();
    }
  }
  drawShoreLife(ctx, P, S, anim, true);
  drawDock(ctx, P, g, anim);
  const R = rodGeom(g, anim);
  const lineCol = g.equip.line === 'silk' ? 'rgba(255,250,235,0.9)' : g.equip.line === 'braid' ? 'rgba(200,240,210,0.85)' : 'rgba(245,240,225,0.75)';
  // line, bobber, fish
  if (g.phase === 'flying' && g.cast) {
    const c = g.cast, p = Math.min(1, c.t / c.dur);
    const x = R.tx + (c.x - R.tx) * p;
    const y = R.ty + (SURFACE_Y - R.ty) * p - Math.sin(p * Math.PI) * (70 + c.dist * 2.2);
    lineTo(ctx, R.tx, R.ty, x, y, 20 * p, lineCol);
    drawBobber(ctx, x, y, 0);
  } else if ((g.phase === 'waiting' || g.phase === 'bite') && g.bobber) {
    const b = g.bobber;
    const by = SURFACE_Y - 2 + Math.sin(anim * 2.4) * 1.2 + b.dip * 7 + (g.phase === 'bite' ? 16 + Math.sin(anim * 30) * 2 : 0);
    lineTo(ctx, R.tx, R.ty, b.x, by - 10, 46, lineCol);
    const hy = hookY(g);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(b.x, by + 6); ctx.lineTo(b.x, hy); ctx.stroke();
    ctx.fillStyle = gearOf(g).bait.id === 'glowgrub' ? '#9cff9c' : gearOf(g).bait.id === 'gilt' ? '#ffd040' : '#c8705a';
    ctx.beginPath(); ctx.arc(b.x, hy + 2, 2.8, 0, 7); ctx.fill();
    if (g.phase === 'bite') { ctx.save(); ctx.globalAlpha = 0.5; drawBobber(ctx, b.x, by, 1); ctx.restore(); }
    else drawBobber(ctx, b.x, by, 0);
    if (g.phase === 'bite') {
      const s = 1 + Math.sin(anim * 18) * 0.12;
      ctx.save(); ctx.translate(b.x, SURFACE_Y - 54); ctx.scale(s, s);
      ctx.fillStyle = '#ffdd33'; ctx.strokeStyle = '#3a1a00'; ctx.lineWidth = 4;
      ctx.font = '900 44px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.strokeText('!', 0, 0); ctx.fillText('!', 0, 0); ctx.restore();
    }
    if (b.label > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, b.label)})`; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${b.dist.toFixed(1)} m`, b.x, SURFACE_Y - 22);
    }
  } else if (hooked) {
    const T = g.fight ? g.fight.T : 0.5;
    const nose = hooked.x + hooked.dir * hooked.size * 0.48;
    const red = g.fight && T >= redStart(g);
    lineTo(ctx, R.tx, R.ty, nose, hooked.y, (1 - Math.min(1, T)) * 60, red ? 'rgba(255,120,100,0.95)' : lineCol, 1.2 + T);
    if (hooked.y < SURFACE_Y + 30) {
      ctx.strokeStyle = rgba(P.shine, 0.6); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(hooked.x, SURFACE_Y + 2, hooked.size * 0.6, 4, 0, 0, 7); ctx.stroke();
    }
  } else if (g.screen === 'play' && (g.phase === 'ready' || g.phase === 'charging')) {
    // short dangling line + aim / landing preview
    lineTo(ctx, R.tx, R.ty, R.tx + 4, R.ty + 26, 0, lineCol, 1);
    ctx.fillStyle = '#e0402e'; ctx.beginPath(); ctx.arc(R.tx + 4, R.ty + 28, 3.5, 0, 7); ctx.fill();
    const pc = predictCast(g, g.phase === 'charging' ? g.charge : 0.77);
    ctx.save();
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = g.phase === 'charging' ? (pc.over ? 'rgba(255,110,90,0.75)' : pc.sweet ? 'rgba(140,255,160,0.75)' : 'rgba(255,255,255,0.55)') : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(R.tx, R.ty);
    const peak = 70 + pc.dist * 2.2;
    for (let i = 1; i <= 24; i++) { const p = i / 24; ctx.lineTo(R.tx + (pc.x - R.tx) * p, R.ty + (SURFACE_Y - R.ty) * p - Math.sin(p * Math.PI) * peak); }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.ellipse(pc.x, SURFACE_Y + 2, 14, 3.5, 0, 0, 7); ctx.stroke();
    ctx.restore();
  }
  drawAngler(ctx, P, g, R);
  // particles
  for (const p of fx.parts) {
    const a = 1 - p.t / p.life;
    if (p.kind === 'spark') { ctx.fillStyle = rgba(p.color, a); ctx.fillRect(p.x - p.r, p.y - 0.6, p.r * 2, 1.2); ctx.fillRect(p.x - 0.6, p.y - p.r, 1.2, p.r * 2); }
    else { ctx.fillStyle = rgba(mix(P.shine, '#ffffff', 0.5), a * 0.9); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
  }
  // grading: day tint + vignette
  ctx.fillStyle = rgba(P.tint, P.tintA); ctx.fillRect(0, 0, W, H);
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
