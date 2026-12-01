// Cinderfall — Keeper of the Ashen Caldera.
// Every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. The world itself is larger and the
// camera follows the keeper.

export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 2200, height: 1300, groundTop: 190 };
export const STEP = 1 / 60;

// One full day is a day phase plus a night phase. Five days: relight the
// beacon before the end of day 5 or the caldera goes dark for good.
export const DAY_SECONDS = 100;
export const NIGHT_SECONDS = 70;
export const LAST_DAY = 5;
export const BEACON_OBSIDIAN = 8;

export const PLAYER = {
  radius: 16,
  speed: 230,
  gatherRange: 56,
  gatherSeconds: 0.7,
  interactRange: 70,
  spearRange: 64,
  spearArc: 1.9,
  spearCooldown: 0.45,
  spearDamage: 2,
};

// Stat drains, per second. Hunger always falls; warmth falls at night and in
// a storm and rises by the beacon; breath falls only in an ash storm without
// the mask, and recovers in clear air.
export const STATS = {
  max: 100,
  hungerDrain: 100 / 320,
  warmthNightDrain: 100 / 150,
  warmthStormDrain: 100 / 90,
  warmthBeaconRegen: 100 / 45,
  warmthShelterRegen: 100 / 30,
  breathStormDrain: 100 / 55,
  breathRegen: 100 / 40,
  healthStarveDrain: 100 / 60,
  healthColdDrain: 100 / 75,
  healthChokeDrain: 100 / 60,
  healthRegen: 100 / 120,
};

export const WOLF = {
  radius: 15,
  speed: 165,
  nightSpeed: 195,
  health: 4,
  damage: 9,
  attackRange: 34,
  attackCooldown: 1.1,
  lightRepelRadius: 170,
  maxAlive: 6,
  spawnInterval: 9,
};

// What a node gives, how many gathers it survives, and how many of each the
// slope holds. Nodes regrow at dawn.
export const NODES = {
  obsidian: { count: 9, yields: 1, gathers: 2, color: '#2b2440', glint: '#9d7bff' },
  sulfur: { count: 8, yields: 1, gathers: 3, color: '#d8b93a', glint: '#fff3a0' },
  emberberry: { count: 8, yields: 2, gathers: 3, color: '#7d1f24', glint: '#ff5a4e' },
  wood: { count: 10, yields: 2, gathers: 3, color: '#4a3220', glint: '#8a6a44' },
  stone: { count: 10, yields: 2, gathers: 3, color: '#6f6a66', glint: '#b8b0a8' },
};

// Crafting. Every recipe is made at the stone workbench beside the beacon;
// the torch, once made, burns at night and holds the wolves off, the mask
// lets the keeper breathe through an ash storm, the shelter is a building
// that warms and shields, the spear answers the wolves, the tonic mends,
// the roast feeds, the cloak holds warmth.
export const RECIPES = [
  { id: 'torch', name: 'Ember Torch', cost: { wood: 2, sulfur: 1 }, desc: 'Light that holds wolves at bay' },
  { id: 'mask', name: 'Ash-Mask', cost: { sulfur: 2, wood: 2 }, desc: 'Breathe through the ash storm' },
  { id: 'spear', name: 'Obsidian Spear', cost: { obsidian: 2, wood: 1 }, desc: 'Two swings end a cinder wolf' },
  { id: 'shelter', name: 'Stone Shelter', cost: { stone: 6, wood: 4 }, desc: 'A roof that warms and shields', once: true },
  { id: 'tonic', name: 'Ember Tonic', cost: { emberberry: 3 }, desc: 'Mends 40 health', use: 'tonic' },
  { id: 'roast', name: 'Roast Berries', cost: { emberberry: 2, wood: 1 }, desc: 'A hot meal: +45 hunger', use: 'roast' },
  { id: 'cloak', name: 'Pelt Cloak', cost: { pelt: 2, wood: 1 }, desc: 'Warmth drains half as fast' },
];

export const ITEM_NAMES = {
  obsidian: 'Obsidian', sulfur: 'Sulfur', emberberry: 'Emberberry',
  wood: 'Charred Wood', stone: 'Basalt Stone', pelt: 'Cinder Pelt',
  torch: 'Ember Torch', mask: 'Ash-Mask', spear: 'Obsidian Spear',
  tonic: 'Ember Tonic', roast: 'Roast Berries', cloak: 'Pelt Cloak',
};

export const ITEM_COLORS = {
  obsidian: '#9d7bff', sulfur: '#ffd94d', emberberry: '#ff5a4e',
  wood: '#b98a56', stone: '#b8b0a8', pelt: '#e07830',
  torch: '#ffb347', mask: '#c9d1d9', spear: '#c9b8ff',
  tonic: '#ff7a6b', roast: '#ff9d5c', cloak: '#d97b2f',
};

// The palette shifts with the hour: grey-orange haze by day, blood red at
// dusk, near-black with lava glow at night, cold blue at dawn.
export const SKY = {
  day: ['#c98a5e', '#e8b07e', '#f2c98f'],
  dusk: ['#7a3b2e', '#b0522f', '#e07b3f'],
  night: ['#0d0a14', '#17101f', '#241428'],
  dawn: ['#5e4a63', '#a06a72', '#e8a06a'],
};

export const BEST_KEY = 'cinderfall-best';
