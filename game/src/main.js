// Boot, main loop and wiring between game state, input, audio, renderer and HUD.
import { W, H, SURFACE_Y, DOCK_END_X, ROD_HAND, CRATE_RECT } from './config.js';
import { seedFromSearch } from './random.js';
import {
  createGame, startDay, update, press, release, setAim, nudgeAim, redStart, openShop, closeShop, toggleLog,
  togglePause, sellAll, buyOrEquip, dismissCard,
} from './game.js';
import { renderScene, createFx, updateFx, fxSplash, fxRings, fxSpray, fxSparkle } from './render.js';
import { drawHud } from './hud.js';
import { attachInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = seedFromSearch(location.search, shot ? 7 : 1000 + Math.floor(Math.random() * 90000));
let g, fx;
const audio = createAudio();
const ui = { buttons: [], mouse: null, muted: false };
let anim = 0;

function newGame(s, begin) {
  seed = s;
  g = createGame(s);
  fx = createFx(s);
  if (begin) startDay(g);
}

function onEvent(e) {
  switch (e.type) {
    case 'cast': audio.cast(); break;
    case 'splash': fxSplash(fx, e.x, e.y, e.size); audio.splash(e.size); break;
    case 'nibble': fxRings(fx, e.x, 2, 0.5); audio.plip(); break;
    case 'bite': fxSplash(fx, e.x, e.y, 1.1); audio.bite(); break;
    case 'hook': fxSpray(fx, e.x, e.y, 8); audio.hook(); if (g.overlay === 'log') g.overlay = null; break;
    case 'surge': if (e.kind === 'leap') { fxSplash(fx, e.x, e.y, 1.4); audio.splash(1.3); } break;
    case 'surface': fxSplash(fx, e.x, e.y, 1.5); audio.splash(1.5); break;
    case 'snap': fxSpray(fx, e.x, SURFACE_Y, 6); audio.snap(); break;
    case 'miss': case 'escape': audio.miss(); break;
    case 'scare': fxRings(fx, e.x, 5, 2.2); break;
    case 'catch': fxSparkle(fx, DOCK_END_X + 20, SURFACE_Y - 24, e.rare ? 40 : 22); audio.catchTune(e.rare || e.isNew); break;
    case 'coin': case 'buy': audio.coin(); break;
    case 'ui': audio.ui(); break;
    case 'deny': audio.deny(); break;
    case 'dayEnd': audio.dayEnd(); break;
    default: break;
  }
}

let reelAcc = 0, creakT = 0, sprayT = 0;
/** Continuous per-frame effects: reel clicks at reeling speed, line creak near the red, spray from thrashing fish. */
function frameFx(dt) {
  const F = g.fight;
  sprayT -= dt;
  if (g.phase === 'fight' && F) {
    if (g.hold) {
      reelAcc += dt * F.reelV * 0.15;
      while (reelAcc >= 1) { reelAcc -= 1; audio.click(F.reelV / 80); }
    }
    if (F.T >= redStart(g) - 0.06) { creakT -= dt; if (creakT <= 0) { audio.creak(); creakT = 0.32; } }
    const f = F.fish;
    if (sprayT <= 0 && (F.leap > 0 || (f.y < SURFACE_Y + 30 && F.surge > 0))) { fxSpray(fx, f.x, SURFACE_Y, 5, 1.2); sprayT = 0.06; }
  } else if (g.phase === 'landing' && g.landing && sprayT <= 0) {
    fxSpray(fx, g.landing.fish.x, SURFACE_Y, 4, 1);
    sprayT = 0.08;
  }
  updateFx(fx, dt, g.lake.fish);
}

const sim = {
  step(dt) {
    update(g, dt);
    for (const e of g.events) onEvent(e);
    g.events.length = 0;
    frameFx(dt);
  },
  burst(x, y) { fxSparkle(fx, x, y, 30); },
};

function begin() {
  if (g.screen === 'title') { startDay(g); audio.ui(); }
}

function onButton(id) {
  if (id === 'start') begin();
  else if (id === 'again') newGame(seed + 1, true);
  else if (id === 'shop') { if (g.overlay === 'shop') closeShop(g); else openShop(g); }
  else if (id === 'log') toggleLog(g);
  else if (id === 'pause') togglePause(g);
  else if (id === 'mute') ui.muted = audio.toggleMute();
  else if (id === 'sell') sellAll(g);
  else if (id === 'card') dismissCard(g);
  else if (id.startsWith('buy:')) { const [, kind, item] = id.split(':'); buyOrEquip(g, kind, item); }
}

const inp = attachInput(canvas, {
  gesture: () => audio.ensure(),
  down: () => { if (g.screen === 'title') begin(); else press(g); },
  up: () => release(g),
  aimBy: (d) => nudgeAim(g, d),
  aimAt: (x, y) => {
    if (g.screen !== 'play' || g.overlay || g.paused) return;
    if (x > ROD_HAND.x + 40 && y < SURFACE_Y + 120) setAim(g, (Math.atan2(ROD_HAND.y + 120 - y, x - ROD_HAND.x) * 180) / Math.PI);
  },
  key: (code) => {
    if (g.frozen) return;
    if (code === 'Enter') { if (g.screen === 'title') begin(); else if (g.screen === 'results') newGame(seed + 1, true); }
    else if (code === 'KeyB') onButton('shop');
    else if (code === 'Escape') { closeShop(g); if (g.overlay === 'log') toggleLog(g); }
    else if (code === 'KeyL') toggleLog(g);
    else if (code === 'KeyP') togglePause(g);
    else if (code === 'KeyM') ui.muted = audio.toggleMute();
    else if (code === 'KeyR' && g.screen !== 'title') newGame(seed, true);
  },
  click: (x, y) => {
    if (g.frozen) return true;
    const b = [...ui.buttons].reverse().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (b) { if (b.enabled) onButton(b.id); else audio.deny(); return true; }
    if (g.screen === 'title') { begin(); return true; }
    if (g.screen !== 'play' || g.overlay === 'shop' || g.paused) return true;
    const c = CRATE_RECT;
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) { openShop(g); return true; }
    return false;
  },
});

function fit() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * s)}px`;
  canvas.style.height = `${Math.floor(H * s)}px`;
}
window.addEventListener('resize', fit);
fit();

newGame(seed, false);
if (shot) {
  const staged = stageShot(shot, g, sim);
  if (staged) anim = staged.anim;
  document.title += ` — ${shot}`;
  window.__shotReady = true;
}

let last = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
  last = ts;
  if (!g.frozen) {
    inp.tick(dt);
    sim.step(dt);
    anim += dt;
    audio.tick(dt, g.t);
  }
  ui.mouse = inp.mouse;
  ui.muted = audio.muted;
  renderScene(ctx, g, fx, anim);
  drawHud(ctx, g, ui, anim);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
