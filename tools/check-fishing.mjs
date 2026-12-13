// Headless check: simulate seeded days with an auto-angler and assert the game's rules hold.
// Usage: node tools/check-fishing.mjs
import assert from 'node:assert/strict';
import { SPECIES, DAY_SECONDS } from '../game/src/config.js';
import { makeRng, seedFromSearch } from '../game/src/random.js';
import { createLake, spawnFish, updateLake } from '../game/src/lake.js';
import {
  createGame, startDay, update, press, release, gearOf, redStart, openShop, closeShop, sellAll, buyOrEquip, bucketValue,
} from '../game/src/game.js';

const DT = 1 / 30;
const SHOP_PLAN = [['bucket', 'oak'], ['bait', 'cricket'], ['rod', 'ash'], ['line', 'braid'], ['bait', 'glowgrub'], ['bucket', 'net'], ['line', 'silk'], ['rod', 'heron'], ['bait', 'gilt']];

function checkInvariants(g, seed) {
  const counts = Object.values(g.log).reduce((s, e) => s + e.count, 0);
  const logValue = Object.values(g.log).reduce((s, e) => s + e.value, 0);
  assert.equal(counts, g.caught, `seed ${seed}: log counts ${counts} != caught ${g.caught}`);
  assert.equal(logValue, g.dayValue, `seed ${seed}: log value != day value`);
  assert.equal(g.coins, g.earned - g.spent, `seed ${seed}: purse ${g.coins} != earned ${g.earned} - spent ${g.spent}`);
  assert.equal(g.earned + bucketValue(g) + g.releasedValue, g.dayValue, `seed ${seed}: sold + bucket + released != caught value`);
  assert.ok(g.coins >= 0, `seed ${seed}: negative purse`);
  assert.ok(g.bucket.length <= gearOf(g).bucket.cap, `seed ${seed}: bucket overflow`);
}

/** Play one whole day. policy: 'smart' reels with the gauge, 'greedy' never lets go. */
function playDay(seed, policy) {
  const g = createGame(seed);
  startDay(g);
  let steps = 0;
  let waitHook = 0;
  const caughtSp = new Set();
  let cardsSeen = 0;
  let maxT = 0;
  while (g.screen === 'play' && steps < DAY_SECONDS * 40 * 3) {
    steps++;
    switch (g.phase) {
      case 'ready':
        if (g.bucket.length >= gearOf(g).bucket.cap - 1 || (g.bucket.length && steps % 900 === 0)) {
          assert.ok(openShop(g));
          sellAll(g);
          for (const [k, id] of SHOP_PLAN) if (!g.owned[k].includes(id)) buyOrEquip(g, k, id);
          if (g.t > 0.55 && g.owned.bait.includes('glowgrub') && steps % 2) buyOrEquip(g, 'bait', 'glowgrub');
          closeShop(g);
        }
        g.aim = 45;
        press(g);
        break;
      case 'charging':
        if (g.charge >= 0.76) release(g);
        break;
      case 'bite':
        if (++waitHook > 6) { press(g); waitHook = 0; }
        break;
      case 'fight': {
        const F = g.fight;
        maxT = Math.max(maxT, F.T);
        const want = policy === 'greedy' ? true : F.T < redStart(g) - 0.1 && !(F.surge > 0 && F.kind !== 'dart' && F.T > 0.3);
        if (want && !g.hold) press(g);
        else if (!want && g.hold) release(g);
        break;
      }
      case 'card':
        cardsSeen++;
        caughtSp.add(g.card.sp);
        assert.equal(g.card.n, g.caught);
        press(g);
        break;
      default: break;
    }
    update(g, DT);
    g.events.length = 0;
    if (steps % 300 === 0) checkInvariants(g, seed);
  }
  assert.equal(g.screen, 'results', `seed ${seed}: day did not end (phase ${g.phase}, t ${g.t.toFixed(3)})`);
  checkInvariants(g, seed);
  assert.equal(g.bucket.length, 0, 'bucket auto-sold at dusk');
  assert.equal(g.results.earned, g.dayValue - g.releasedValue);
  assert.equal(g.results.found, Object.keys(g.log).length);
  return { g, cardsSeen, caughtSp, maxT };
}

// RNG sanity
const a = makeRng(7), b = makeRng(7);
for (let i = 0; i < 20; i++) assert.equal(a.next(), b.next());
assert.equal(seedFromSearch('?seed=7', 1), 7);
assert.equal(seedFromSearch('', 99), 99);

let caught = 0, snaps = 0, greedySnaps = 0, greedyCaught = 0, coins = 0, sweet = 0;
const grades = {};
const caughtSpecies = new Set();
const spawned = {};
for (let seed = 1; seed <= 40; seed++) {
  const s = playDay(seed, 'smart');
  caught += s.g.caught;
  snaps += s.g.stats.snaps;
  coins += s.g.earned;
  sweet += s.g.stats.sweet;
  grades[s.g.results.grade] = (grades[s.g.results.grade] || 0) + 1;
  for (const sp of s.caughtSp) caughtSpecies.add(sp);
  for (const [k, n] of Object.entries(s.g.lake.spawned)) spawned[k] = (spawned[k] || 0) + n;
  assert.ok(s.g.caught > 0, `seed ${seed}: smart angler caught nothing`);
  const gr = playDay(seed, 'greedy');
  greedySnaps += gr.g.stats.snaps;
  greedyCaught += gr.g.caught;
}
assert.ok(greedySnaps > 0, 'always reeling should snap the line sometimes');
assert.ok(greedySnaps > snaps, 'greedy reeling should snap more than the gauge-watching policy');

// every species can spawn: naturally during the days, and directly from the spawner
for (const sp of SPECIES) assert.ok(spawned[sp.id] > 0, `${sp.id} never spawned naturally`);
const lake = createLake(makeRng('direct'));
for (const sp of SPECIES) assert.equal(spawnFish(lake, 0.95, { aff: {} }, { species: sp.id }).sp, sp.id);
// the golden fish must not appear before dusk
const early = createLake(makeRng('early'));
for (let i = 0; i < 4000; i++) updateLake(early, 0.1, { t: 0.5, bait: { aff: {} }, hook: null });
assert.ok(!early.spawned.golden, 'golden fish spawned at midday');

const gradeStr = Object.entries(grades).sort().map(([k, v]) => `${k}:${v}`).join(' ');
console.log(`check-fishing OK — 40 seeds x2 days: smart caught ${caught} fish (${(caught / 40).toFixed(1)}/day, ${snaps} snaps, ${sweet} sweet casts, ${coins} coins, species landed ${caughtSpecies.size}/${SPECIES.length}, grades ${gradeStr}); greedy reeling caught ${greedyCaught} with ${greedySnaps} snaps; all ${SPECIES.length} species spawned; log/coin math balanced.`);
