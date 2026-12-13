// Fish population: spawn, swim, investigate the hook, nibble and bite. Pure: no DOM.
import { SPECIES, SPECIES_BY_ID, SURFACE_Y, BOTTOM_Y, W, DOCK_END_X } from './config.js';

export const MIN_X = DOCK_END_X + 34;
export const MAX_X = W + 24;
const REACH = 250; // px a fish will notice the hook from
const DEPTH_TOL = 0.3; // how far (depth units) outside its band a fish will rise/sink to bait

export const depthToY = (d) => SURFACE_Y + 22 + d * (BOTTOM_Y - SURFACE_Y - 60);
export const inHours = (sp, t) => t >= sp.hours[0] && t <= sp.hours[1];

export function createLake(rng) {
  return { rng, fish: [], nextId: 1, spawnT: 0, spawned: {}, lure: 0 };
}

export function spawnWeights(t, bait) {
  return SPECIES.map((sp) => (inHours(sp, t) ? sp.rarity * (0.55 + 0.45 * (bait.aff[sp.id] ?? 1)) : 0));
}

/** Spawn one fish. opts: species, x, d (depth), instant (no fade-in), q (size quality 0..1). */
export function spawnFish(lake, t, bait, opts = {}) {
  const r = lake.rng;
  const sp = opts.species ? SPECIES_BY_ID[opts.species] : r.weighted(SPECIES, spawnWeights(t, bait));
  const q = opts.q ?? r.next() ** 1.8; // mostly modest, sometimes a lunker
  const kg = Math.round((sp.kg[0] + (sp.kg[1] - sp.kg[0]) * q) * 100) / 100;
  const cm = Math.round(sp.cm[0] + (sp.cm[1] - sp.cm[0]) * q ** 0.8);
  const d = opts.d ?? r.range(sp.depth[0], sp.depth[1]);
  const fish = {
    id: lake.nextId++, sp: sp.id, kg, cm, q, size: sp.shape.len * (0.8 + 0.5 * q),
    x: opts.x ?? r.range(MIN_X + 30, W - 30), y: depthToY(d), d, homeD: d,
    dir: r.sign(), speed: sp.speed * r.range(0.8, 1.2), phase: r.range(0, 6.28),
    state: 'swim', timer: 0, alpha: opts.instant ? 1 : 0, life: r.range(35, 85), cool: 0,
    turnT: r.range(3, 9), orbit: 0, rad: 0, spin: 1, nibbles: 0,
  };
  lake.fish.push(fish);
  lake.spawned[sp.id] = (lake.spawned[sp.id] || 0) + 1;
  return fish;
}

export function seedPopulation(lake, t, bait, n) {
  for (let i = 0; i < n; i++) spawnFish(lake, t, bait, { instant: true });
}

export const engagedFish = (lake) => lake.fish.find((f) => f.state === 'curious' || f.state === 'nibble' || f.state === 'bite');

/** Splash fright: every fish near x bolts away and ignores bait for a while. Returns how many. */
export function scatterFish(lake, x, radius) {
  let n = 0;
  for (const f of lake.fish) {
    if (f.state === 'hooked' || f.state === 'leave') continue;
    if (Math.abs(f.x - x) < radius) {
      f.state = 'flee';
      f.dir = f.x >= x ? 1 : -1;
      f.timer = 2.4;
      f.cool = 10;
      n++;
    }
  }
  return n;
}

export function spook(f, from) {
  f.state = 'flee';
  f.dir = f.x >= from ? 1 : -1;
  f.timer = 2;
  f.cool = 8;
}

export function removeFish(lake, fish) {
  lake.fish = lake.fish.filter((f) => f !== fish);
}

/**
 * Advance the lake. ctx: { t, bait, hook: {x, y, d} | null }.
 * Returns events: { type: 'nibble' | 'bite', fish }.
 */
export function updateLake(lake, dt, ctx) {
  const r = lake.rng;
  const evs = [];
  const hook = ctx.hook;
  const target = ctx.t > 0.78 ? 12 : 10;
  lake.spawnT -= dt;
  lake.lure = Math.max(0, lake.lure - dt);
  const living = lake.fish.reduce((n, f) => n + (f.state !== 'leave' ? 1 : 0), 0);
  if (living < target && lake.spawnT <= 0) {
    spawnFish(lake, ctx.t, ctx.bait);
    lake.spawnT = r.range(1.2, 3.5);
  }
  let engaged = engagedFish(lake);
  for (const f of lake.fish) {
    f.phase += dt * (4 + f.speed * 0.07) * (f.state === 'flee' ? 2.6 : f.state === 'nibble' ? 1.6 : 1);
    if (f.state !== 'leave' && f.state !== 'hooked') f.alpha = Math.min(1, f.alpha + dt * 0.7);
    f.cool = Math.max(0, f.cool - dt);
    switch (f.state) {
      case 'swim': {
        f.life -= dt;
        f.turnT -= dt;
        if (f.turnT <= 0) { f.dir *= -1; f.turnT = r.range(4, 11); }
        if (f.x < MIN_X) f.dir = 1;
        if (f.x > MAX_X - 20) f.dir = -1;
        if (hook && !engaged && f.cool <= 0 && f.alpha > 0.8) {
          const sp = SPECIES_BY_ID[f.sp];
          const fits = hook.d >= sp.depth[0] - DEPTH_TOL && hook.d <= sp.depth[1] + DEPTH_TOL;
          const aff = ctx.bait.aff[f.sp] ?? 1;
          if (fits) {
            const dx = hook.x - f.x;
            if (Math.abs(dx) < REACH) {
              if (r.chance(dt * 0.4 * aff * (lake.lure > 0 ? 2.2 : 1))) {
                f.state = 'curious';
                f.timer = r.range(1.6, 3.2);
                f.orbit = Math.atan2((f.y - hook.y) * 2, f.x - hook.x);
                f.rad = Math.max(50, Math.min(95, Math.hypot(f.x - hook.x, f.y - hook.y)));
                f.spin = r.sign();
                engaged = f;
                break;
              }
            } else if (r.chance(dt * 0.12 * aff)) {
              f.dir = Math.sign(dx) || 1;
              f.turnT = r.range(5, 9);
            }
          }
        }
        f.x += f.dir * f.speed * dt;
        const ty = depthToY(f.homeD) + Math.sin(f.phase * 0.11 + f.id) * 10;
        f.y += (ty - f.y) * Math.min(1, dt * 0.8);
        if (f.life <= 0) f.state = 'leave';
        break;
      }
      case 'leave':
        f.alpha -= dt * 0.5;
        f.x += f.dir * f.speed * dt;
        break;
      case 'flee':
        f.x += f.dir * f.speed * 4 * dt;
        f.y += (depthToY(Math.min(1, f.homeD + 0.15)) - f.y) * Math.min(1, dt);
        f.timer -= dt;
        if (f.timer <= 0) f.state = f.x < MIN_X - 80 || f.x > MAX_X + 60 ? 'leave' : 'swim';
        break;
      case 'curious': {
        if (!hook) { f.state = 'swim'; f.cool = 4; break; }
        f.timer -= dt;
        f.orbit += dt * 1.7 * f.spin;
        f.rad = Math.max(24, f.rad - dt * 16);
        const tx = hook.x + Math.cos(f.orbit) * f.rad;
        const ty = hook.y + Math.sin(f.orbit) * f.rad * 0.5;
        const vx = -Math.sin(f.orbit) * f.spin;
        f.dir = vx >= 0 ? 1 : -1;
        f.x += (tx - f.x) * Math.min(1, dt * 2.5);
        f.y += (ty - f.y) * Math.min(1, dt * 2.5);
        if (f.timer <= 0) { f.state = 'nibble'; f.nibbles = r.int(1, 3); f.timer = r.range(0.45, 0.9); }
        break;
      }
      case 'nibble':
      case 'bite': {
        if (!hook) { spook(f, f.x - f.dir); break; }
        const peck = f.state === 'nibble' ? Math.max(0, Math.sin(f.phase * 0.9)) * 7 : 0;
        const tx = hook.x - f.dir * (f.size * 0.5 + 2 - peck);
        const ty = hook.y + (f.state === 'bite' ? 14 : 3);
        f.x += (tx - f.x) * Math.min(1, dt * 4);
        f.y += (ty - f.y) * Math.min(1, dt * 4);
        if (f.state === 'nibble') {
          f.timer -= dt;
          if (f.timer <= 0) {
            if (f.nibbles > 0) {
              f.nibbles--;
              evs.push({ type: 'nibble', fish: f });
              f.timer = r.range(0.55, 1.25);
            } else {
              f.state = 'bite';
              evs.push({ type: 'bite', fish: f });
            }
          }
        }
        break;
      }
      default: // 'hooked': driven by the fight
        break;
    }
  }
  lake.fish = lake.fish.filter((f) => f.state === 'hooked' || (f.alpha > 0 && f.x > -220 && f.x < W + 220));
  return evs;
}
