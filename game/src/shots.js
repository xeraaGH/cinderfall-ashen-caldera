// The screenshot scenes behind ?shot=day|night|craft|dawn. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (walk to the nearest node and gather it; at night
// stand by the beacon and swing at whatever closes in), so the frame is what
// a short game really looks like and the same seed always gives the same
// frame. A scene may also set the keeper up with the pack a real player
// would have by then — torch and spear at night, a stocked pack at the
// workbench — because the frame has to show the game at its fullest.
import { DAY_SECONDS, NIGHT_SECONDS, PLAYER } from './config.js';
import { craft } from './crafting.js';
import { giveItem } from './player.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stepWorld } from './world.js';

const STEP = 1 / 60;

function blankInput() {
  return {
    up: false, down: false, left: false, right: false, gather: false,
    interactPressed: false, swingPressed: false, craftPressed: false,
    pausePressed: false, restartPressed: false, startPressed: false,
    mutePressed: false, useSlot: -1, craftSlot: -1,
    mouseX: 0, mouseY: 0, mousePressed: false,
  };
}

/** Steer toward (x, y); gather when a node is in reach; swing at close wolves. */
function autopilot(state) {
  const input = blankInput();
  const player = state.player;
  let target = null;
  if (state.clock < DAY_SECONDS) {
    let best = Infinity;
    for (const node of state.nodes) {
      if (node.left <= 0) continue;
      const dist = Math.hypot(node.x - player.x, node.y - player.y);
      if (dist < best) {
        best = dist;
        target = node;
      }
    }
    if (target && best < PLAYER.gatherRange) input.gather = true;
  } else {
    target = state.beacon;
    const dist = Math.hypot(state.beacon.x - player.x, state.beacon.y - player.y);
    if (dist < 130) target = null;
    for (const wolf of state.wolves) {
      if (wolf.health > 0 && Math.hypot(wolf.x - player.x, wolf.y - player.y) < PLAYER.spearRange + 20) {
        input.swingPressed = true;
      }
    }
  }
  if (target) {
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    if (Math.abs(dx) > 12) input[dx > 0 ? 'right' : 'left'] = true;
    if (Math.abs(dy) > 12) input[dy > 0 ? 'down' : 'up'] = true;
  }
  return input;
}

function run(world, seconds) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    stepWorld(world, autopilot(world.state));
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  const fresh = world.state;
  if (name === 'night') {
    fresh.clock = DAY_SECONDS + 4;
    giveItem(fresh, 'torch', 1);
    giveItem(fresh, 'spear', 1);
    giveItem(fresh, 'obsidian', 3);
    giveItem(fresh, 'emberberry', 2);
    giveItem(fresh, 'wood', 2);
    // Three wolves closing in through the dark, as a real night brings.
    for (const [dx, dy] of [[-260, -120], [300, 60], [140, -280]]) {
      fresh.wolves.push({
        x: fresh.player.x + dx, y: fresh.player.y + dy,
        health: 4, attackCooldown: 0, knock: 0,
        phase: 0, speedJitter: 1,
      });
    }
    run(world, 14);
    return { screen: SCREEN_PLAY, best: fresh.score };
  }
  if (name === 'craft') {
    fresh.day = 3;
    fresh.clock = 34;
    giveItem(fresh, 'obsidian', 4);
    giveItem(fresh, 'sulfur', 4);
    giveItem(fresh, 'emberberry', 6);
    giveItem(fresh, 'wood', 8);
    giveItem(fresh, 'stone', 8);
    giveItem(fresh, 'pelt', 2);
    giveItem(fresh, 'torch', 1);
    giveItem(fresh, 'spear', 1);
    craft(fresh, 'shelter');
    fresh.player.x = 1150;
    fresh.player.y = 540;
    fresh.player.craftOpen = true;
    run(world, 2);
    return { screen: SCREEN_PLAY, best: fresh.score };
  }
  if (name === 'dawn') {
    fresh.day = 5;
    fresh.clock = DAY_SECONDS + NIGHT_SECONDS - 12;
    fresh.beacon.lit = true;
    fresh.shelterBuilt = true;
    fresh.player.x = 1100;
    fresh.player.y = 660;
    giveItem(fresh, 'torch', 1);
    giveItem(fresh, 'spear', 1);
    giveItem(fresh, 'obsidian', 2);
    giveItem(fresh, 'emberberry', 4);
    for (const [dx, dy] of [[-320, -100], [360, 80]]) {
      fresh.wolves.push({
        x: fresh.player.x + dx, y: fresh.player.y + dy,
        health: 4, attackCooldown: 0, knock: 0,
        phase: 0, speedJitter: 1,
      });
    }
    run(world, 10);
    return { screen: SCREEN_PLAY, best: fresh.score };
  }
  // Day: the opening gather, mid-morning of day one.
  run(world, 26);
  return { screen: SCREEN_PLAY, best: 0 };
}
