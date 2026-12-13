// Screenshot staging (?shot=cover|title|log|shop). Every number is earned by driving the real game code:
// fish are spawned by the lake, hooked through the bite path, fought with a reel policy, landed, sold, bought.
import { DAY_SECONDS, PX_PER_M, SURFACE_Y, DOCK_END_X } from './config.js';
import { startDay, press, release, stageBite, sellAll, buyOrEquip, openShop, closeShop, dismissCard, redStart, forceSurge, toggleLog, gearOf } from './game.js';
import { spawnFish } from './lake.js';

export const SHOT_MODES = ['cover', 'title', 'log', 'shop'];
const DT = 1 / 30;

function setTime(g, t) { g.clock = DAY_SECONDS * t; g.t = t; }
function run(sim, secs) { for (let i = 0; i < secs / DT; i++) sim.step(DT); }

/** One fight from bite to catch card with a gauge-watching reel policy. Retries on a snap/escape. */
function landFish(g, sim, species, x, q, keepCard = false) {
  for (let tries = 0; tries < 6; tries++) {
    stageBite(g, species, x, q);
    press(g);
    for (let n = 0; n < 30 * 240 && (g.phase === 'fight' || g.phase === 'landing'); n++) {
      const F = g.fight;
      if (F) {
        const want = F.T < redStart(g) - 0.12 && !(F.surge > 0 && F.kind !== 'dart' && F.T > 0.3);
        if (want && !g.hold) press(g); else if (!want && g.hold) release(g);
      }
      sim.step(DT);
    }
    if (g.phase === 'card') {
      const card = g.card;
      if (!keepCard) dismissCard(g);
      return card;
    }
    g.phase = 'ready';
  }
  return null;
}

function sellAndShop(g, buys) {
  openShop(g);
  sellAll(g);
  for (const [k, id] of buys) buyOrEquip(g, k, id);
  closeShop(g);
}

/** Morning-to-afternoon run of ordinary catches so the HUD, purse and log look lived-in. */
function earnADay(g, sim, plan, buys) {
  plan.forEach(([sp, x, q], i) => {
    landFish(g, sim, sp, x, q);
    if (g.bucket.length >= gearOf(g).bucket.cap - 1 || i === plan.length - 1) sellAndShop(g, buys.filter(([k, id]) => !g.owned[k].includes(id)));
    run(sim, 0.4);
  });
}

export function stageShot(mode, g, sim) {
  let anim = 12.4;
  switch (mode) {
    case 'title': {
      setTime(g, 0.035);
      run(sim, 3);
      // the angler mid-cast behind the title
      g.aim = 44;
      g.charge = 0.8;
      g.phase = 'charging';
      release(g); // real cast from the real charge
      for (let i = 0; i < 9; i++) g.cast.t += DT; // the bobber is in the air
      anim = 4.2;
      break;
    }
    case 'log': {
      startDay(g);
      setTime(g, 0.18);
      earnADay(g, sim, [['minnow', 620, 0.4], ['perch', 700, 0.6], ['perch', 760, 0.3], ['bream', 680, 0.5], ['trout', 820, 0.7], ['minnow', 560, 0.9]],
        [['bait', 'cricket'], ['bucket', 'oak']]);
      setTime(g, 0.4);
      earnADay(g, sim, [['trout', 800, 0.55], ['perch', 640, 0.85], ['bream', 720, 0.75], ['pike', 860, 0.6]], [['bait', 'glowgrub']]);
      setTime(g, 0.56);
      landFish(g, sim, 'catfish', 820, 0.5);
      run(sim, 0.5);
      landFish(g, sim, 'eel', 780, 0.82, true);
      setTime(g, 0.6);
      toggleLog(g);
      sim.burst(DOCK_END_X + 20, SURFACE_Y - 20);
      anim = 7.7;
      break;
    }
    case 'cover': {
      startDay(g);
      setTime(g, 0.3);
      earnADay(g, sim, [['minnow', 600, 0.5], ['perch', 700, 0.6], ['trout', 820, 0.7], ['bream', 680, 0.5], ['perch', 760, 0.8]], [['bucket', 'oak'], ['bait', 'cricket']]);
      earnADay(g, sim, [['pike', 860, 0.5], ['trout', 760, 0.4], ['bream', 640, 0.9], ['minnow', 580, 0.2]], [['line', 'braid'], ['bait', 'glowgrub']]);
      landFish(g, sim, 'perch', 640, 0.7);
      landFish(g, sim, 'catfish', 900, 0.6);
      setTime(g, 0.745);
      run(sim, 1.5);
      // the big one: a Slate Sturgeon on the line at golden hour
      stageBite(g, 'sturgeon', 840, 0.8);
      press(g);
      for (let i = 0; i < 70; i++) {
        const F = g.fight;
        const want = F.T < redStart(g) - 0.2;
        if (want && !g.hold) press(g); else if (!want && g.hold) release(g);
        sim.step(DT);
      }
      const F = g.fight;
      F.dist = Math.max(F.dist, 560);
      F.surge = 0; F.calm = 5;
      if (!g.hold) press(g);
      forceSurge(g, 'leap');
      while (g.fight && g.fight.leap > 0 && g.fight.leap < 0.42) sim.step(DT);
      if (g.fight) g.fight.T = Math.min(g.fight.T, redStart(g) - 0.03);
      anim = 9.1;
      break;
    }
    case 'shop': {
      startDay(g);
      setTime(g, 0.25);
      earnADay(g, sim, [['minnow', 600, 0.5], ['perch', 700, 0.6], ['trout', 820, 0.7], ['bream', 680, 0.5], ['perch', 760, 0.8]], [['bucket', 'oak'], ['bait', 'cricket']]);
      setTime(g, 0.55);
      earnADay(g, sim, [['pike', 860, 0.6], ['eel', 760, 0.5], ['bream', 640, 0.9], ['catfish', 880, 0.5]], [['rod', 'ash'], ['bait', 'glowgrub']]);
      setTime(g, 0.62);
      landFish(g, sim, 'perch', 650, 0.5);
      landFish(g, sim, 'catfish', 820, 0.7);
      landFish(g, sim, 'minnow', 560, 0.6);
      setTime(g, 0.9);
      const gold = spawnFish(g.lake, g.t, gearOf(g).bait, { species: 'golden', x: 1120, d: 0.2, instant: true, q: 0.7 });
      gold.dir = -1;
      gold.turnT = 30;
      gold.cool = 30;
      run(sim, 0.6);
      openShop(g);
      anim = 15.3;
      break;
    }
    default: return null;
  }
  g.frozen = true;
  return { anim, castM: g.cast ? g.cast.dist : g.bobber ? g.bobber.dist : 0, pxPerM: PX_PER_M };
}
