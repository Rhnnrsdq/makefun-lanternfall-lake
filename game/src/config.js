// Lanternfall Lake — static tables: world layout, palette phases, species, gear/shop.

export const GAME_NAME = 'Lanternfall Lake';
export const PREMISE = 'One dock, one mountain lake, one day from first light to lanternfall. Fill your log before dark.';

export const W = 1280;
export const H = 800;
export const SURFACE_Y = 452;
export const BOTTOM_Y = 800;
export const DOCK_END_X = 330; // tip of the dock, where casts are measured from
export const DOCK_Y = 420; // top of the planks
export const PX_PER_M = 12;
export const DAY_SECONDS = 360; // dawn to dusk, real seconds
export const DAY_START_HOUR = 5.5; // 5:30 dawn
export const DAY_HOURS = 15; // ... to 20:30 dusk

// Angler and rod (rod tip is computed by render/game from aim + bend)
export const ANGLER_X = 248;
export const ROD_HAND = { x: 268, y: 338 };
export const ROD_LEN = 158;
export const CRATE_RECT = { x: 24, y: 352, w: 92, h: 68 }; // click to open shop

// Casting
export const CHARGE_RATE = 0.72; // meter units per second (0..1)
export const SWEET = [0.7, 0.84];
export const OVERCHARGE = 0.92;
export const AIM_MIN = 20;
export const AIM_MAX = 65;
export const REACTION = 0.85; // seconds to hook after the bite
export const SCARE_RADIUS = 240;

// Palette keyframes across the day (t = 0 dawn .. 1 dusk)
export const PALETTE = [
  { t: 0.0, skyTop: '#27305e', skyMid: '#b56f92', skyLow: '#f5bd7a', sun: '#ffd98e', glow: '#ff9f5a', cloud: '#f2b9a6',
    ridgeFar: '#7d6f97', ridgeMid: '#514c79', ridgeNear: '#2b2f4f', mist: '#f4cdbf', waterTop: '#9c8db0', waterDeep: '#1a1f3e',
    shine: '#ffe0b0', tint: '#ff9a50', tintA: 0.08, wood: '#6e5140', lantern: 0.55 },
  { t: 0.2, skyTop: '#3a6db0', skyMid: '#8db8df', skyLow: '#f6dcb2', sun: '#fff1c4', glow: '#ffd08a', cloud: '#fbe9dc',
    ridgeFar: '#7f93b4', ridgeMid: '#4f6b8c', ridgeNear: '#27405a', mist: '#e9eef2', waterTop: '#78a8c0', waterDeep: '#15334d',
    shine: '#fff6dc', tint: '#ffd9a0', tintA: 0.03, wood: '#7d5c45', lantern: 0.1 },
  { t: 0.48, skyTop: '#2477bd', skyMid: '#6fbde4', skyLow: '#c9ecef', sun: '#ffffff', glow: '#fff6d0', cloud: '#ffffff',
    ridgeFar: '#7aa4b8', ridgeMid: '#3f7586', ridgeNear: '#1f4b52', mist: '#dff2f2', waterTop: '#3fa2a8', waterDeep: '#0c3a48',
    shine: '#ffffff', tint: '#a0f0ff', tintA: 0.02, wood: '#85624a', lantern: 0.0 },
  { t: 0.72, skyTop: '#33528f', skyMid: '#e19a5c', skyLow: '#ffd27a', sun: '#ffd060', glow: '#ff9c3a', cloud: '#ffd0a0',
    ridgeFar: '#a07a7a', ridgeMid: '#6a4f62', ridgeNear: '#33304a', mist: '#ffd8a8', waterTop: '#c99a6a', waterDeep: '#22223e',
    shine: '#fff0b8', tint: '#ffa040', tintA: 0.08, wood: '#7a5238', lantern: 0.25 },
  { t: 0.88, skyTop: '#241d52', skyMid: '#8a4579', skyLow: '#f2875a', sun: '#ff8a4a', glow: '#ff5c4a', cloud: '#e08a8a',
    ridgeFar: '#6a4a72', ridgeMid: '#3f2f58', ridgeNear: '#1e1a36', mist: '#d68aa0', waterTop: '#8a5a7e', waterDeep: '#120f2a',
    shine: '#ffc0a0', tint: '#c060ff', tintA: 0.07, wood: '#5e4032', lantern: 0.85 },
  { t: 1.0, skyTop: '#120f30', skyMid: '#43285a', skyLow: '#a8506a', sun: '#ff6a4a', glow: '#c04060', cloud: '#7a4a6a',
    ridgeFar: '#3e2f55', ridgeMid: '#261d40', ridgeNear: '#120f24', mist: '#7a4a78', waterTop: '#4a3460', waterDeep: '#08061a',
    shine: '#ffb090', tint: '#6040c0', tintA: 0.12, wood: '#4a3328', lantern: 1.0 },
];

// Species. depth = band (0 surface .. 1 lake bed); hours = window of the day (t) when it swims.
// shape.profile: 'std' | 'deep' | 'long' | 'eel' | 'snout'; tail: 'fork' | 'fan' | 'round' | 'veil' | 'shark' | 'none'
export const SPECIES = [
  { id: 'minnow', name: 'Reedflick Minnow', blurb: 'Darting shallows fry. Bold and hungry.',
    body: '#a7bfa6', belly: '#eef2e2', fin: '#7d9a84', mark: '#3e5c4a', pattern: 'stripe',
    shape: { len: 34, h: 0.28, profile: 'std', tail: 'fork', dorsal: 'low' },
    depth: [0.0, 0.32], hours: [0, 1], rarity: 30, value: 4, kg: [0.04, 0.18], cm: [6, 12], fight: 0.45, speed: 42 },
  { id: 'perch', name: 'Sunbar Perch', blurb: 'Gold flanks, black bars, temper to match.',
    body: '#d2ac3e', belly: '#f6e6a6', fin: '#d8622e', mark: '#3f4a1c', pattern: 'bars',
    shape: { len: 46, h: 0.4, profile: 'std', tail: 'fork', dorsal: 'spiky' },
    depth: [0.08, 0.45], hours: [0, 1], rarity: 24, value: 9, kg: [0.2, 0.9], cm: [15, 32], fight: 0.75, speed: 30 },
  { id: 'bream', name: 'Mossback Bream', blurb: 'Plate-deep and slow, grazes the weed line.',
    body: '#8a9450', belly: '#e0d8a4', fin: '#5f6534', mark: '#4a5228', pattern: 'scales',
    shape: { len: 56, h: 0.6, profile: 'deep', tail: 'fork', dorsal: 'tall' },
    depth: [0.22, 0.6], hours: [0, 1], rarity: 18, value: 14, kg: [0.5, 2.0], cm: [24, 45], fight: 0.95, speed: 22 },
  { id: 'trout', name: 'Glasstail Trout', blurb: 'Rose-lined morning cruiser; tail nearly clear.',
    body: '#93acbc', belly: '#f3ebe4', fin: '#d4cfe0', mark: '#5a3a52', pattern: 'speckle', stripe: '#d77f92',
    shape: { len: 64, h: 0.3, profile: 'std', tail: 'fan', dorsal: 'low' },
    depth: [0.1, 0.5], hours: [0, 0.68], rarity: 14, value: 22, kg: [0.6, 2.6], cm: [28, 58], fight: 1.25, speed: 36 },
  { id: 'pike', name: 'Inkfin Pike', blurb: 'Ambusher with a duckbill grin and ink-dark fins.',
    body: '#5f7c50', belly: '#dfe2b4', fin: '#2e2a2c', mark: '#d6dca0', pattern: 'spots',
    shape: { len: 96, h: 0.2, profile: 'long', tail: 'fork', dorsal: 'rear' },
    depth: [0.2, 0.68], hours: [0, 1], rarity: 8, value: 38, kg: [1.5, 7], cm: [50, 105], fight: 1.7, speed: 30 },
  { id: 'catfish', name: 'Lanternjaw Catfish', blurb: 'Bottom prowler; whiskers glow faintly at dusk.',
    body: '#5b4a3e', belly: '#cbb79c', fin: '#3a2e26', mark: '#2c221c', pattern: 'mottle', whiskers: true,
    shape: { len: 86, h: 0.32, profile: 'std', tail: 'round', dorsal: 'low' },
    depth: [0.6, 1.0], hours: [0, 1], rarity: 7, value: 55, kg: [2, 10], cm: [45, 95], fight: 1.9, speed: 18 },
  { id: 'eel', name: 'Moonribbon Eel', blurb: 'A blue ribbon of the deep, wakes after noon.',
    body: '#3b4a70', belly: '#a8badc', fin: '#7c8fd0', mark: '#c8f0ff', pattern: 'glow',
    shape: { len: 118, h: 0.11, profile: 'eel', tail: 'none', dorsal: 'ribbon' },
    depth: [0.55, 1.0], hours: [0.42, 1], rarity: 4.5, value: 80, kg: [1, 4.5], cm: [60, 130], fight: 2.0, speed: 24 },
  { id: 'sturgeon', name: 'Slate Sturgeon', blurb: 'Armoured elder of the lake bed. Fights for minutes.',
    body: '#6b7682', belly: '#d4d8dc', fin: '#48515c', mark: '#e4e8ec', pattern: 'scutes',
    shape: { len: 136, h: 0.19, profile: 'snout', tail: 'shark', dorsal: 'small' },
    depth: [0.7, 1.0], hours: [0, 1], rarity: 2.6, value: 120, kg: [6, 24], cm: [90, 170], fight: 2.6, speed: 16 },
  { id: 'golden', name: 'Duskcrown Goldfin', blurb: 'Rises only as the light goes. Legend says it grants a calm sea.',
    body: '#f3b733', belly: '#fff2b4', fin: '#ff8a3a', mark: '#fff8d8', pattern: 'shimmer', golden: true,
    shape: { len: 74, h: 0.46, profile: 'deep', tail: 'veil', dorsal: 'tall' },
    depth: [0.12, 0.55], hours: [0.8, 1], rarity: 3.2, value: 300, kg: [1.2, 3.8], cm: [34, 56], fight: 2.2, speed: 26 },
];
export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

// Gear. Rods set cast range (m), lines set the tension red-zone width and how long it holds in the red.
export const RODS = [
  { id: 'willow', name: 'Willow Switch', price: 0, range: 46, stat: 'Casts 46 m' },
  { id: 'ash', name: 'Ashwood Caster', price: 90, range: 60, stat: 'Casts 60 m' },
  { id: 'heron', name: 'Carbon Heron', price: 240, range: 75, stat: 'Casts 75 m' },
];
export const LINES = [
  { id: 'cotton', name: 'Cotton 6 lb', price: 0, red: 0.3, snap: 0.9, stat: 'Red zone 30%' },
  { id: 'braid', name: 'Braided 12 lb', price: 70, red: 0.21, snap: 1.25, stat: 'Red zone 21%' },
  { id: 'silk', name: 'Spider-silk 20 lb', price: 180, red: 0.13, snap: 1.7, stat: 'Red zone 13%' },
];
// hookDepth uses the same 0..1 depth scale as species bands; aff multiplies a species' interest.
export const BAITS = [
  { id: 'worm', name: 'Garden Worm', price: 0, hookDepth: 0.2, stat: 'Shallow · small fry',
    aff: { minnow: 1.5, perch: 1.3, bream: 1.0, trout: 0.8, pike: 0.4, catfish: 0.4, eel: 0.2, sturgeon: 0.1, golden: 0.3 } },
  { id: 'cricket', name: 'Dawn Cricket', price: 30, hookDepth: 0.36, stat: 'Mid water · trout, perch',
    aff: { minnow: 0.6, perch: 1.4, bream: 1.2, trout: 1.8, pike: 0.9, catfish: 0.5, eel: 0.4, sturgeon: 0.2, golden: 0.7 } },
  { id: 'glowgrub', name: 'Glowgrub', price: 75, hookDepth: 0.72, stat: 'Deep · catfish, eel',
    aff: { minnow: 0.2, perch: 0.4, bream: 0.9, trout: 0.5, pike: 1.3, catfish: 2.0, eel: 2.0, sturgeon: 1.4, golden: 0.5 } },
  { id: 'gilt', name: 'Gilt Spinner', price: 160, hookDepth: 0.5, stat: 'Lures the rare & golden',
    aff: { minnow: 0.1, perch: 0.4, bream: 0.5, trout: 1.1, pike: 1.8, catfish: 1.1, eel: 1.3, sturgeon: 1.8, golden: 3.0 } },
];
export const BUCKETS = [
  { id: 'pail', name: 'Tin Pail', price: 0, cap: 6, stat: 'Holds 6 fish' },
  { id: 'oak', name: 'Oak Bucket', price: 50, cap: 10, stat: 'Holds 10 fish' },
  { id: 'net', name: 'Keep Net', price: 120, cap: 16, stat: 'Holds 16 fish' },
];
export const SHOP = { rod: RODS, line: LINES, bait: BAITS, bucket: BUCKETS };
export const SHOP_TITLES = { rod: 'Rods — cast range', line: 'Lines — tension strength', bait: 'Baits — who bites', bucket: 'Buckets — carry more' };

export const GRADES = [
  { min: 1100, g: 'S', note: 'Legend of the lake' },
  { min: 650, g: 'A', note: 'Seasoned angler' },
  { min: 350, g: 'B', note: 'Steady hands' },
  { min: 160, g: 'C', note: 'Learning the water' },
  { min: 0, g: 'D', note: 'Tomorrow, maybe' },
];
