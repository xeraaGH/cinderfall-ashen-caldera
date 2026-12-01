// The slope itself: what grows on it, where the beacon stands, how the
// hours pass, and the one step that moves everything forward. The keeper,
// the wolves and the crafting each live in their own file; this one owns the
// clock, the storm, the nodes and the win/lose lines.
import {
  BEACON_OBSIDIAN, DAY_SECONDS, LAST_DAY, NIGHT_SECONDS, NODES, STATS, STEP, WORLD,
} from './config.js';
import { stepPlayer } from './player.js';
import { stepWolves } from './creatures.js';

export const EVENT_OVER = 1;
export const EVENT_BEACON = 2;

const BEACON = { x: 1100, y: 400 };
const BENCH = { x: 1185, y: 470 };
const SHELTER_SPOT = { x: 1005, y: 480 };
const START = { x: 1100, y: 560 };

/** A lava crack: a glowing line the keeper must not step on. */
function makeCrack(random) {
  const x = random.range(140, WORLD.width - 140);
  const y = random.range(WORLD.groundTop + 120, WORLD.height - 120);
  const angle = random.range(0, Math.PI);
  const len = random.range(90, 260);
  return { x, y, angle, len, phase: random.range(0, Math.PI * 2) };
}

function scatterNodes(random) {
  const nodes = [];
  for (const [kind, spec] of Object.entries(NODES)) {
    for (let i = 0; i < spec.count; i += 1) {
      let x = 0;
      let y = 0;
      // Keep the beacon clearing free so the opening frame reads clean.
      do {
        x = random.range(90, WORLD.width - 90);
        y = random.range(WORLD.groundTop + 60, WORLD.height - 80);
      } while (Math.hypot(x - BEACON.x, y - BEACON.y) < 190);
      nodes.push({ kind, x, y, left: spec.gathers, max: spec.gathers, wobble: random.range(0, Math.PI * 2) });
    }
  }
  return nodes;
}

export function createWorld(random) {
  const world = { random, state: null };
  world.reset = () => {
    world.state = {
      random,
      day: 1,
      clock: 8, // seconds into the cycle; the game opens mid-morning
      storm: 0,
      stormTarget: 0,
      stormTimer: 18,
      nodes: scatterNodes(random),
      cracks: [makeCrack(random), makeCrack(random), makeCrack(random), makeCrack(random), makeCrack(random)],
      wolves: [],
      wolfTimer: 6,
      particles: [],
      player: null,
      beacon: { ...BEACON, lit: false, obsidian: 0 },
      bench: { ...BENCH },
      shelterSpot: { ...SHELTER_SPOT },
      shelterBuilt: false,
      score: 0,
      gathered: 0,
      wolvesDriven: 0,
      toasts: [],
      over: null,
      overReason: '',
      time: 0,
      lavaHurtCooldown: 0,
    };
    world.state.player = newPlayerState();
  };
  world.reset();
  return world;
}

function newPlayerState() {
  return {
    x: START.x, y: START.y, vx: 0, vy: 0, face: 1, moving: false,
    health: 100, hunger: 100, warmth: 100, breath: 100,
    inventory: [], // { id, count } in first-come order, six slots max
    gather: null, // { node, progress }
    swing: 0, swingAngle: 0, hurt: 0, lastHarm: '',
    craftOpen: false,
  };
}

/** True while the sun is down. */
export function isNight(state) {
  return state.clock >= DAY_SECONDS;
}

/** 0 at dawn, 1 at the next dawn, across one full day+night. */
export function cycleProgress(state) {
  return state.clock / (DAY_SECONDS + NIGHT_SECONDS);
}

/** How dark the world is, 0 by day, 1 in the deep night. */
export function darkness(state) {
  const t = state.clock;
  if (t < DAY_SECONDS - 12) return 0;
  if (t < DAY_SECONDS + 8) return (t - (DAY_SECONDS - 12)) / 20;
  if (t < DAY_SECONDS + NIGHT_SECONDS - 10) return 1;
  return Math.max(0, 1 - (t - (DAY_SECONDS + NIGHT_SECONDS - 10)) / 10);
}

export function addToast(state, text) {
  state.toasts.push({ text, ttl: 3.2 });
  if (state.toasts.length > 3) state.toasts.shift();
}

export function addScore(state, points) {
  state.score += points;
}

/** One fixed step of the whole game. `input` is the frame's held keys. */
export function stepWorld(world, input, dt = STEP) {
  const state = world.state;
  if (state.over) return 0;
  state.time += dt;
  state.clock += dt;
  const cycle = DAY_SECONDS + NIGHT_SECONDS;

  // Dawn of a new day: the slope regrows, the keeper banks the day.
  if (state.clock >= cycle) {
    state.clock -= cycle;
    state.day += 1;
    for (const node of state.nodes) node.left = node.max;
    addScore(state, 100);
    addToast(state, `Day ${state.day} — the slope regrows`);
    if (state.day > LAST_DAY && !state.beacon.lit) {
      state.over = 'lost';
      state.overReason = 'The fifth night passed and the beacon stayed dark. The caldera sleeps now.';
      return EVENT_OVER;
    }
  }

  // The ash storm comes and goes at night; it thickens the dark and chokes.
  const night = isNight(state);
  state.stormTimer -= dt;
  if (state.stormTimer <= 0) {
    state.stormTarget = night ? state.random.range(0.55, 1) : 0;
    state.stormTimer = state.random.range(9, 16);
  }
  state.storm += (state.stormTarget - state.storm) * Math.min(1, dt * 0.4);

  stepPlayer(world, input, dt);
  stepWolves(world, input, dt);
  stepParticles(state, dt);

  const player = state.player;
  // The drains: hunger always, warmth at night, breath in the storm.
  player.hunger = Math.max(0, player.hunger - STATS.hungerDrain * dt);
  const nearBeacon = Math.hypot(player.x - state.beacon.x, player.y - state.beacon.y) < 150;
  const inShelter = state.shelterBuilt
    && Math.hypot(player.x - state.shelterSpot.x, player.y - state.shelterSpot.y) < 90;
  const hasCloak = player.inventory.some((slot) => slot.id === 'cloak');
  const warmthDrain = night
    ? (state.storm > 0.4 ? STATS.warmthStormDrain : STATS.warmthNightDrain) * (hasCloak ? 0.5 : 1)
    : 0;
  if (nearBeacon && state.beacon.lit) player.warmth = Math.min(100, player.warmth + STATS.warmthBeaconRegen * dt);
  else if (inShelter) player.warmth = Math.min(100, player.warmth + STATS.warmthShelterRegen * dt);
  else if (warmthDrain > 0) player.warmth = Math.max(0, player.warmth - warmthDrain * dt);
  else player.warmth = Math.min(100, player.warmth + STATS.healthRegen * 0.25 * dt);

  const hasMask = player.inventory.some((slot) => slot.id === 'mask');
  if (state.storm > 0.4 && !hasMask) player.breath = Math.max(0, player.breath - STATS.breathStormDrain * state.storm * dt);
  else player.breath = Math.min(100, player.breath + STATS.breathRegen * dt);

  // Starving, freezing or choking all cost health; a full belly mends it.
  let harm = '';
  if (player.hunger <= 0) { player.health -= STATS.healthStarveDrain * dt; harm = 'starved'; }
  if (player.warmth <= 0) { player.health -= STATS.healthColdDrain * dt; harm = 'frozen'; }
  if (player.breath <= 0) { player.health -= STATS.healthChokeDrain * dt; harm = 'choked'; }
  if (harm) player.lastHarm = harm;
  if (player.hunger > 60 && player.warmth > 60 && player.health > 0 && player.health < 100) {
    player.health = Math.min(100, player.health + STATS.healthRegen * dt);
  }

  // Lava cracks burn on touch.
  state.lavaHurtCooldown -= dt;
  if (state.lavaHurtCooldown <= 0) {
    for (const crack of state.cracks) {
      if (distanceToCrack(player, crack) < 18) {
        player.health -= 12;
        player.hurt = 0.5;
        player.lastHarm = 'burned';
        state.lavaHurtCooldown = 1;
        burst(state, player.x, player.y, '#ff7a2f', 10);
        addToast(state, 'The lava bites — step clear of the cracks');
        break;
      }
    }
  }

  for (const toast of state.toasts) toast.ttl -= dt;
  state.toasts = state.toasts.filter((toast) => toast.ttl > 0);

  if (player.health <= 0) {
    player.health = 0;
    state.over = 'lost';
    state.overReason = {
      starved: 'Hunger won. The keeper folds beside an empty pack.',
      frozen: 'The cold took the keeper on the black slope.',
      choked: 'Ash filled the keeper\u2019s lungs in the storm.',
      burned: 'The lava claimed the keeper.',
      mauled: 'The cinder wolves closed in at last.',
    }[player.lastHarm] ?? 'The keeper did not survive the slope.';
    return EVENT_OVER;
  }
  return 0;
}

export function distanceToCrack(player, crack) {
  const dx = Math.cos(crack.angle);
  const dy = Math.sin(crack.angle);
  const px = player.x - crack.x;
  const py = player.y - crack.y;
  const along = Math.max(-crack.len / 2, Math.min(crack.len / 2, px * dx + py * dy));
  const cx = crack.x + dx * along;
  const cy = crack.y + dy * along;
  return Math.hypot(player.x - cx, player.y - cy);
}

function stepParticles(state, dt) {
  // Ash drifts down always; a storm throws it sideways and doubles it.
  const rate = state.storm > 0.4 ? 26 : 7;
  for (let i = 0; i < rate * dt; i += 1) {
    const player = state.player;
    state.particles.push({
      x: player.x + state.random.range(-640, 640),
      y: player.y + state.random.range(-360, 60),
      vx: state.random.range(-30, 30) - state.storm * 90,
      vy: state.random.range(24, 60),
      life: state.random.range(2, 4),
      size: state.random.range(1, 3),
      kind: 'ash',
    });
  }
  // Embers rise off the lava cracks after dark.
  if (isNight(state) && state.random.next() < 0.35) {
    const crack = state.cracks[Math.floor(state.random.next() * state.cracks.length)];
    state.particles.push({
      x: crack.x + state.random.range(-crack.len / 2, crack.len / 2),
      y: crack.y + state.random.range(-8, 8),
      vx: state.random.range(-6, 6), vy: state.random.range(-46, -20),
      life: state.random.range(0.8, 1.6), size: state.random.range(1.5, 3), kind: 'ember',
    });
  }
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

export function burst(state, x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = state.random.range(0, Math.PI * 2);
    const speed = state.random.range(40, 160);
    state.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: state.random.range(0.3, 0.8), size: state.random.range(2, 4), kind: 'spark', color,
    });
  }
}
