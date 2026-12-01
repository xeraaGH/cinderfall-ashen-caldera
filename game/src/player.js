// The keeper: walking the slope, gathering from its nodes, lighting the
// beacon, swinging the spear. Inventory is six slots, first come first
// served; a slot stacks one kind of thing.
import { BEACON_OBSIDIAN, NODES, PLAYER, WORLD } from './config.js';
import { addScore, addToast, burst, isNight } from './world.js';

export const MAX_SLOTS = 6;

export function countItem(player, id) {
  const slot = player.inventory.find((entry) => entry.id === id);
  return slot ? slot.count : 0;
}

/** Add to the pack; false when there is no room for a new kind. */
export function giveItem(state, id, count = 1) {
  const player = state.player;
  const slot = player.inventory.find((entry) => entry.id === id);
  if (slot) {
    slot.count += count;
    return true;
  }
  if (player.inventory.length >= MAX_SLOTS) return false;
  player.inventory.push({ id, count });
  return true;
}

export function takeItem(player, id, count = 1) {
  const slot = player.inventory.find((entry) => entry.id === id);
  if (!slot || slot.count < count) return false;
  slot.count -= count;
  if (slot.count === 0) player.inventory.splice(player.inventory.indexOf(slot), 1);
  return true;
}

function nearestNode(state, maxDist) {
  const player = state.player;
  let best = null;
  let bestDist = maxDist;
  for (const node of state.nodes) {
    if (node.left <= 0) continue;
    const dist = Math.hypot(node.x - player.x, node.y - player.y);
    if (dist < bestDist) {
      best = node;
      bestDist = dist;
    }
  }
  return best;
}

function nearestWolf(state, maxDist) {
  const player = state.player;
  let best = null;
  let bestDist = maxDist;
  for (const wolf of state.wolves) {
    if (wolf.health <= 0) continue;
    const dist = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (dist < bestDist) {
      best = wolf;
      bestDist = dist;
    }
  }
  return best;
}

export function stepPlayer(world, input, dt) {
  const state = world.state;
  const player = state.player;
  player.hurt = Math.max(0, player.hurt - dt);
  player.swing = Math.max(0, player.swing - dt);

  // Walk: WASD or arrows, clamped to the slope.
  let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    player.x = Math.max(24, Math.min(WORLD.width - 24, player.x + dx * PLAYER.speed * dt));
    player.y = Math.max(WORLD.groundTop + 24, Math.min(WORLD.height - 24, player.y + dy * PLAYER.speed * dt));
    player.face = dx !== 0 ? Math.sign(dx) : player.face;
    player.moving = true;
    player.gather = null;
  } else {
    player.moving = false;
  }

  // Gather: hold E beside a node and the channel fills.
  const node = nearestNode(state, PLAYER.gatherRange);
  if (input.gather && node && !player.moving) {
    if (!player.gather || player.gather.node !== node) player.gather = { node, progress: 0 };
    player.gather.progress += dt / PLAYER.gatherSeconds;
    if (player.gather.progress >= 1) {
      node.left -= 1;
      const spec = NODES[node.kind];
      const got = giveItem(state, node.kind, spec.yields);
      if (got) {
        state.gathered += spec.yields;
        addScore(state, 2 * spec.yields);
        burst(state, node.x, node.y, spec.glint, 8);
      } else {
        addToast(state, 'Pack full — six slots, no more');
      }
      player.gather = null;
    }
  } else if (!input.gather) {
    player.gather = null;
  }

  // Interact (E, tapped): the beacon, the workbench.
  if (input.interactPressed) {
    const beaconDist = Math.hypot(player.x - state.beacon.x, player.y - state.beacon.y);
    const benchDist = Math.hypot(player.x - state.bench.x, player.y - state.bench.y);
    if (beaconDist < PLAYER.interactRange + 30) {
      if (state.beacon.lit) {
        addToast(state, 'The beacon burns. Its light reaches the far ridge.');
      } else if (countItem(player, 'obsidian') >= BEACON_OBSIDIAN) {
        takeItem(player, 'obsidian', BEACON_OBSIDIAN);
        state.beacon.lit = true;
        state.beacon.obsidian = BEACON_OBSIDIAN;
        addScore(state, 200);
        burst(state, state.beacon.x, state.beacon.y - 30, '#ffb347', 40);
        addToast(state, 'The beacon is lit — the caldera answers!');
        state.over = 'won';
        state.overReason = `Day ${state.day}: the beacon burns again over the black slope. The keeper kept the light.`;
        return;
      } else {
        addToast(state, `The beacon needs ${BEACON_OBSIDIAN} obsidian — you carry ${countItem(player, 'obsidian')}`);
      }
    } else if (benchDist < PLAYER.interactRange + 20) {
      player.craftOpen = !player.craftOpen;
    }
  }

  // Spear: click or Space swings at the nearest wolf in reach.
  if ((input.attackPressed || input.swingPressed) && player.swing <= 0 && countItem(player, 'spear') > 0) {
    player.swing = PLAYER.spearCooldown;
    const wolf = nearestWolf(state, PLAYER.spearRange + 26);
    if (wolf) {
      player.swingAngle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      wolf.health -= PLAYER.spearDamage;
      wolf.knock = 0.25;
      burst(state, wolf.x, wolf.y, '#ff5a4e', 10);
      if (wolf.health <= 0) {
        state.wolvesDriven += 1;
        addScore(state, 15);
        giveItem(state, 'pelt', 1);
        addToast(state, 'Wolf down — a cinder pelt for the pack');
        burst(state, wolf.x, wolf.y, '#e07830', 16);
      }
    } else {
      player.swingAngle = player.face > 0 ? 0 : Math.PI;
    }
  }

  // Eat and drink: number keys use a consumable from that pack slot.
  if (input.useSlot >= 0) {
    const slot = player.inventory[input.useSlot];
    if (slot && slot.id === 'tonic') {
      takeItem(player, 'tonic', 1);
      player.health = Math.min(100, player.health + 40);
      addToast(state, 'Ember tonic — warmth spreads through the chest');
    } else if (slot && slot.id === 'roast') {
      takeItem(player, 'roast', 1);
      player.hunger = Math.min(100, player.hunger + 45);
      addToast(state, 'Hot roast berries — a real meal');
    } else if (slot && slot.id === 'emberberry') {
      takeItem(player, 'emberberry', 1);
      player.hunger = Math.min(100, player.hunger + 12);
      addToast(state, 'A raw emberberry — sharp, sour, enough');
    }
  }

  // Night warning, once per night.
  if (isNight(state) && !state.nightWarned) {
    state.nightWarned = true;
    addToast(state, 'Night falls — the cinder wolves stir');
  }
  if (!isNight(state)) state.nightWarned = false;
}
