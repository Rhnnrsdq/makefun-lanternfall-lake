// Day state machine: casting, bite/hook, the tension fight, catches, shop, day end. Pure: no DOM.
import {
  SPECIES, SPECIES_BY_ID, SHOP, DAY_SECONDS, DOCK_END_X, SURFACE_Y, PX_PER_M, W, CHARGE_RATE, SWEET, OVERCHARGE,
  AIM_MIN, AIM_MAX, REACTION, SCARE_RADIUS, GRADES, DAY_START_HOUR, DAY_HOURS,
} from './config.js';
import { makeRng } from './random.js';
import { createLake, updateLake, spawnFish, seedPopulation, scatterFish, spook, removeFish, depthToY, engagedFish } from './lake.js';

export const itemOf = (kind, id) => SHOP[kind].find((i) => i.id === id);
export const gearOf = (g) => ({
  rod: itemOf('rod', g.equip.rod), line: itemOf('line', g.equip.line),
  bait: itemOf('bait', g.equip.bait), bucket: itemOf('bucket', g.equip.bucket),
});
export const redStart = (g) => 1 - gearOf(g).line.red;
export const bucketValue = (g) => g.bucket.reduce((s, f) => s + f.value, 0);
export const fishValue = (sp, q) => Math.max(1, Math.round(sp.value * (0.7 + 0.7 * q)));
export const hookY = (g) => depthToY(gearOf(g).bait.hookDepth);

export function clockLabel(t) {
  const mins = Math.round((DAY_START_HOUR + DAY_HOURS * Math.min(1, t)) * 60);
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
export function periodName(t) {
  return t < 0.12 ? 'Dawn' : t < 0.38 ? 'Morning' : t < 0.58 ? 'Midday' : t < 0.7 ? 'Afternoon' : t < 0.86 ? 'Golden hour' : 'Dusk';
}

export function createGame(seed) {
  const g = {
    seed, rng: makeRng(`${seed}:day`), screen: 'title', phase: 'ready', clock: 0, t: 0,
    paused: false, overlay: null, frozen: false,
    coins: 0, earned: 0, spent: 0, caught: 0, dayValue: 0, releasedValue: 0,
    log: {}, bucket: [], best: null,
    owned: { rod: ['willow'], line: ['cotton'], bait: ['worm'], bucket: ['pail'] },
    equip: { rod: 'willow', line: 'cotton', bait: 'worm', bucket: 'pail' },
    aim: 40, charge: 0, hold: false, cast: null, bobber: null, bite: null, fight: null, landing: null, card: null,
    msg: '', msgT: 0, events: [], stats: { casts: 0, snaps: 0, misses: 0, sweet: 0, escapes: 0 }, results: null,
  };
  g.lake = createLake(makeRng(`${seed}:lake`));
  seedPopulation(g.lake, 0, gearOf(g).bait, 9);
  return g;
}

const emit = (g, type, data = {}) => g.events.push({ type, ...data });
export function say(g, text, secs = 3) { g.msg = text; g.msgT = secs; }

export function startDay(g) {
  g.screen = 'play';
  g.phase = 'ready';
  say(g, 'First light on the lake. Hold SPACE or the mouse to charge a cast.', 5);
}

export function setAim(g, deg) {
  if (g.phase === 'ready' || g.phase === 'charging') g.aim = Math.max(AIM_MIN, Math.min(AIM_MAX, deg));
}
export const nudgeAim = (g, d) => setAim(g, g.aim + d);

/** Primary action pressed (Space down / mouse down). */
export function press(g) {
  if (g.screen !== 'play' || g.paused || g.overlay === 'shop' || g.frozen) return;
  g.hold = true;
  switch (g.phase) {
    case 'ready': g.phase = 'charging'; g.charge = 0; break;
    case 'waiting': {
      const f = engagedFish(g.lake);
      if (f) {
        say(g, `Too early! The ${SPECIES_BY_ID[f.sp].name} spooked before it took the bait.`);
        g.stats.misses++;
        spook(f, g.bobber.x);
        emit(g, 'miss');
      } else say(g, 'Line reeled in. Charge another cast.', 2);
      g.bobber = null;
      g.phase = 'ready';
      g.hold = false;
      break;
    }
    case 'bite': hookFish(g); break;
    case 'card': g.hold = false; dismissCard(g); break;
    default: break;
  }
}

/** Primary action released. */
export function release(g) {
  g.hold = false;
  if (g.phase === 'charging' && !g.frozen) castLine(g);
}

/** Where a cast at charge p would land: { x, dist (m), sweet, over }. */
export function predictCast(g, p) {
  const { rod } = gearOf(g);
  const sweet = p >= SWEET[0] && p <= SWEET[1];
  const over = p > OVERCHARGE;
  const power = 0.2 + 0.8 * Math.min(p, OVERCHARGE) / OVERCHARGE;
  const angle = 0.7 + 0.3 * Math.sin((2 * g.aim * Math.PI) / 180);
  const dist = Math.min(rod.range, rod.range * power * angle * (sweet ? 1.1 : 1));
  const x = Math.min(W - 24, DOCK_END_X + 20 + dist * PX_PER_M);
  return { x, dist: Math.round(((x - DOCK_END_X - 20) / PX_PER_M) * 10) / 10, sweet, over };
}

export function castLine(g) {
  const { x, dist, sweet, over } = predictCast(g, g.charge);
  const p = g.charge;
  g.cast = { x, dist, t: 0, dur: 0.45 + dist / 85, sweet, over, aim: g.aim };
  g.phase = 'flying';
  g.charge = 0;
  g.stats.casts++;
  emit(g, 'cast', { power: p });
}

function landBobber(g) {
  const c = g.cast;
  g.bobber = { x: c.x, dip: 0, sunk: 0, wait: 0, dist: c.dist, label: 2.2 };
  g.phase = 'waiting';
  emit(g, 'splash', { x: c.x, y: SURFACE_Y, size: c.over ? 2 : 1 });
  if (c.over) {
    const n = scatterFish(g.lake, c.x, SCARE_RADIUS);
    say(g, `Overcharged! The crash of the cast scattered ${n || 'the'} fish. Release inside the green zone.`, 3.5);
    emit(g, 'scare', { x: c.x });
  } else if (c.sweet) {
    g.stats.sweet++;
    g.lake.lure = 6;
    say(g, `Sweet cast! ${c.dist.toFixed(1)} m — the quiet plop draws fish in.`);
  } else say(g, `Cast ${c.dist.toFixed(1)} m. Watch the bobber…`, 2.5);
  g.cast = null;
}

function hookFish(g) {
  const f = g.bite.fish;
  const sp = SPECIES_BY_ID[f.sp];
  f.state = 'hooked';
  const might = sp.fight * (0.75 + 0.6 * f.q);
  g.fight = {
    fish: f, might, T: 0.3, stamina: 1, dist: Math.max(30, f.x - DOCK_END_X), y: f.y, ty: f.y,
    surge: 0, surgeLen: 1, kind: '', calm: 0.7, redTime: 0, reelV: 0, leap: 0,
  };
  g.bite = null;
  g.bobber = null;
  g.phase = 'fight';
  emit(g, 'hook', { x: f.x, y: SURFACE_Y });
  say(g, might > 1.8 ? 'Fish on — and it is HEAVY! Hold to reel, release to give line.' : 'Fish on! Hold to reel, release when the gauge runs red.', 3);
}

function startSurge(g, F) {
  const r = g.rng;
  let kind = r.weighted(['run', 'dive', 'dart', 'leap'], [0.42, 0.26, 0.14, 0.18]);
  if (kind === 'leap' && F.y > SURFACE_Y + 170) kind = 'run';
  if (kind === 'dive' && F.y > depthToY(0.92)) kind = 'run';
  F.kind = kind;
  F.surgeLen = F.surge = r.range(0.7, 1.5) * F.might ** 0.25;
  F.calm = r.range(1.6, 3.6) / Math.sqrt(F.might);
  if (kind === 'dive') F.ty = Math.min(depthToY(1), F.y + r.range(60, 140));
  if (kind === 'leap') F.leap = 0.0001;
  emit(g, 'surge', { kind, x: DOCK_END_X + F.dist, y: SURFACE_Y });
}

const KIND_PULL = { run: 1, dive: 0.9, dart: 0.15, leap: 0.75 };

/** Trigger a specific surge (used by staging and debugging; same path the fight uses). */
export function forceSurge(g, kind) {
  const F = g.fight;
  if (!F) return;
  startSurge(g, F);
  F.kind = kind;
  if (kind === 'leap') F.leap = 0.0001;
}

function updateFight(g, dt) {
  const F = g.fight;
  const f = F.fish;
  const { line, rod } = gearOf(g);
  if (F.surge > 0) F.surge -= dt;
  else {
    F.calm -= dt;
    if (F.calm <= 0) startSurge(g, F);
  }
  const surging = F.surge > 0;
  const pull = F.might * (surging ? KIND_PULL[F.kind] : 0.32);
  if (g.hold) {
    F.T += dt * (0.2 + 0.45 * pull);
    F.reelV = surging && F.kind !== 'dart' ? 16 : 82;
    F.dist -= dt * F.reelV;
    F.stamina -= (dt * (0.05 + 0.26 * F.T) * (surging ? 1.7 : 1)) / F.might;
  } else {
    F.T += dt * (0.1 * pull - 0.62);
    F.reelV = 0;
    F.dist += dt * (surging && F.kind !== 'dart' ? 40 + 28 * F.might : 10);
    F.stamina = Math.min(1, F.stamina + dt * 0.03);
  }
  if (surging && F.kind === 'dart') { F.dist -= dt * 55; F.T -= dt * 0.4; }
  F.T = Math.max(0, Math.min(1.05, F.T));
  // depth: tired fish rise; leaps break the surface
  if (F.stamina < 0.3) F.ty = SURFACE_Y + 16;
  else if (!surging && F.ty < depthToY(0.15)) F.ty = depthToY(0.3);
  if (F.leap > 0) {
    F.leap += dt / 1.1;
    const arc = Math.sin(Math.min(1, F.leap) * Math.PI);
    F.y = SURFACE_Y + 6 - arc * (26 + 22 * Math.min(2, F.might));
    if (F.leap >= 1) { F.leap = 0; F.y = SURFACE_Y + 12; F.ty = SURFACE_Y + 40; emit(g, 'splash', { x: f.x, y: SURFACE_Y, size: 1.4 }); }
  } else F.y += (F.ty - F.y) * Math.min(1, dt * 1.5);
  // red zone and snap
  if (F.T >= redStart(g)) F.redTime += dt;
  else F.redTime = Math.max(0, F.redTime - dt * 0.8);
  F.dist = Math.max(28, F.dist);
  f.x = DOCK_END_X + F.dist;
  f.y = F.y;
  f.dir = surging && F.kind !== 'dart' ? 1 : -1;
  f.phase += dt * (surging ? 14 : 7);
  const sp = SPECIES_BY_ID[f.sp];
  if (F.redTime > line.snap) {
    g.stats.snaps++;
    emit(g, 'snap', { x: f.x, y: f.y });
    say(g, `SNAP! The line parted — the ${sp.name} is gone. Ease off in the red.`, 3.5);
    endFight(g, f);
    return;
  }
  const maxOut = Math.min((rod.range + 16) * PX_PER_M, W + 10 - DOCK_END_X);
  if (F.dist > maxOut) {
    g.stats.escapes++;
    emit(g, 'escape');
    say(g, `The ${sp.name} stripped your line and slipped away. Reel between its runs.`, 3.5);
    endFight(g, f);
    return;
  }
  if (F.stamina <= 0) {
    F.stamina = 0;
    g.landing = { fish: f, t: 0, x0: f.x, y0: f.y };
    g.phase = 'landing';
    emit(g, 'surface', { x: f.x, y: SURFACE_Y });
    say(g, `It's spent! Landing the ${sp.name}…`, 1.6);
  }
}

function endFight(g, f) {
  spook(f, DOCK_END_X);
  f.cool = 30;
  g.fight = null;
  g.hold = false;
  g.phase = 'ready';
}

function catchFish(g, f) {
  const sp = SPECIES_BY_ID[f.sp];
  const value = fishValue(sp, f.q);
  const e = g.log[sp.id] || (g.log[sp.id] = { count: 0, bestKg: 0, bestCm: 0, value: 0 });
  const isNew = e.count === 0;
  const isPB = !isNew && f.kg > e.bestKg;
  e.count++;
  e.value += value;
  if (f.kg > e.bestKg) { e.bestKg = f.kg; e.bestCm = f.cm; }
  g.caught++;
  g.dayValue += value;
  const catchRec = { sp: sp.id, kg: f.kg, cm: f.cm, q: f.q, value };
  const cap = gearOf(g).bucket.cap;
  const kept = g.bucket.length < cap;
  if (kept) g.bucket.push(catchRec);
  else g.releasedValue += value;
  if (!g.best || value > g.best.value) g.best = catchRec;
  g.card = { ...catchRec, isNew, isPB, kept, dayValue: g.dayValue, n: g.caught, bucketN: g.bucket.length, cap };
  removeFish(g.lake, f);
  g.fight = null;
  g.landing = null;
  g.hold = false;
  g.phase = 'card';
  emit(g, 'catch', { sp: sp.id, rare: sp.value >= 50, isNew });
}

export function dismissCard(g) {
  if (g.phase !== 'card') return;
  g.card = null;
  g.phase = 'ready';
  if (g.t >= 1) endDay(g);
  else if (g.bucket.length >= gearOf(g).bucket.cap) say(g, 'Bucket full! Press B (or click the crates) to sell at the dock shop.', 4);
}

// ---- shop
export const canShop = (g) => g.screen === 'play' && ['ready', 'charging', 'waiting'].includes(g.phase);

export function openShop(g) {
  if (!canShop(g)) { say(g, 'Finish with the fish first — the shop will wait.', 2); return false; }
  if (g.phase === 'charging') { g.phase = 'ready'; g.charge = 0; }
  g.hold = false;
  g.overlay = 'shop';
  emit(g, 'ui');
  return true;
}
export function closeShop(g) { if (g.overlay === 'shop') g.overlay = null; }
export function toggleLog(g) {
  if (g.overlay === 'shop') return;
  g.overlay = g.overlay === 'log' ? null : 'log';
  emit(g, 'ui');
}

export function sellAll(g, quiet = false) {
  const v = bucketValue(g);
  if (!g.bucket.length) { if (!quiet) say(g, 'Your bucket is empty.', 2); return 0; }
  const n = g.bucket.length;
  g.coins += v;
  g.earned += v;
  g.bucket = [];
  emit(g, 'coin', { amount: v });
  if (!quiet) say(g, `Sold ${n} fish for ${v} coins.`, 2.5);
  return v;
}

/** Buy an item (if affordable) or equip it (if owned). Returns 'equipped' | 'bought' | 'poor'. */
export function buyOrEquip(g, kind, id) {
  const item = itemOf(kind, id);
  if (!item) return 'poor';
  if (g.owned[kind].includes(id)) {
    g.equip[kind] = id;
    emit(g, 'ui');
    return 'equipped';
  }
  if (g.coins < item.price) { say(g, `Need ${item.price - g.coins} more coins for the ${item.name}.`, 2); emit(g, 'deny'); return 'poor'; }
  g.coins -= item.price;
  g.spent += item.price;
  g.owned[kind].push(id);
  g.equip[kind] = id;
  emit(g, 'buy', { amount: item.price });
  say(g, `Bought the ${item.name}!`, 2.5);
  return 'bought';
}

export function endDay(g) {
  if (g.screen === 'results') return;
  const auto = sellAll(g, true);
  const found = Object.keys(g.log).length;
  const score = g.earned + found * 30 + (g.best ? g.best.value * 0.5 : 0);
  const grade = GRADES.find((x) => score >= x.min);
  g.results = { caught: g.caught, best: g.best, earned: g.earned, dayValue: g.dayValue, found, total: SPECIES.length, grade: grade.g, note: grade.note, score: Math.round(score), auto, coins: g.coins, spent: g.spent, casts: g.stats.casts };
  g.screen = 'results';
  g.phase = 'done';
  g.overlay = null;
  g.hold = false;
  emit(g, 'dayEnd');
}

export function togglePause(g) { if (g.screen === 'play') g.paused = !g.paused; }

// ---- main step
export function update(g, dt) {
  if (g.frozen) return;
  g.msgT = Math.max(0, g.msgT - dt);
  const { bait } = gearOf(g);
  if (g.screen === 'title') { updateLake(g.lake, dt, { t: g.t, bait, hook: null }); return; }
  if (g.screen !== 'play' || g.paused || g.overlay === 'shop') return;
  if (g.phase !== 'card') g.clock = Math.min(DAY_SECONDS, g.clock + dt);
  g.t = g.clock / DAY_SECONDS;
  const hook = (g.phase === 'waiting' || g.phase === 'bite') && g.bobber ? { x: g.bobber.x, y: hookY(g), d: bait.hookDepth } : null;
  for (const e of updateLake(g.lake, dt, { t: g.t, bait, hook })) {
    if (g.phase !== 'waiting') continue;
    if (e.type === 'nibble') {
      g.bobber.dip = 1;
      emit(g, 'nibble', { x: g.bobber.x, y: SURFACE_Y });
    } else if (e.type === 'bite') {
      g.phase = 'bite';
      g.bite = { fish: e.fish, t: REACTION, max: REACTION };
      g.bobber.sunk = 1;
      emit(g, 'bite', { x: g.bobber.x, y: SURFACE_Y });
    }
  }
  if (g.bobber) {
    g.bobber.dip = Math.max(0, g.bobber.dip - dt * 3);
    g.bobber.wait += dt;
    g.bobber.label = Math.max(0, g.bobber.label - dt);
  }
  switch (g.phase) {
    case 'charging': g.charge = Math.min(1, g.charge + dt * CHARGE_RATE); break;
    case 'flying': g.cast.t += dt; if (g.cast.t >= g.cast.dur) landBobber(g); break;
    case 'bite':
      g.bite.t -= dt;
      if (g.bite.t <= 0) {
        const f = g.bite.fish;
        say(g, `Too late — the ${SPECIES_BY_ID[f.sp].name} stole your ${bait.name.toLowerCase()}.`, 3);
        g.stats.misses++;
        spook(f, g.bobber.x);
        g.bite = null;
        g.bobber = null;
        g.phase = 'ready';
        emit(g, 'miss');
      }
      break;
    case 'fight': updateFight(g, dt); break;
    case 'landing': {
      const L = g.landing;
      L.t += dt;
      const k = Math.min(1, L.t / 1.4);
      L.fish.x = L.x0 + (DOCK_END_X + 18 - L.x0) * k * k;
      L.fish.y = SURFACE_Y + 4 - Math.abs(Math.sin(L.t * 11)) * 8;
      L.fish.phase += dt * 22;
      if (L.t >= 1.4) catchFish(g, L.fish);
      break;
    }
    default: break;
  }
  if (g.t >= 1 && ['ready', 'charging', 'flying', 'waiting'].includes(g.phase)) endDay(g);
}

/** Spawn a specific fish near x and run the real bite → hook path on it (staging/tests). */
export function stageBite(g, species, x, q) {
  const bait = gearOf(g).bait;
  const f = spawnFish(g.lake, g.t, bait, { species, x, d: bait.hookDepth, instant: true, q });
  g.bobber = { x, dip: 0, sunk: 1, wait: 3, dist: (x - DOCK_END_X - 20) / PX_PER_M, label: 0 };
  f.state = 'bite';
  g.phase = 'bite';
  g.bite = { fish: f, t: REACTION, max: REACTION };
  return f;
}
export { hookFish };
