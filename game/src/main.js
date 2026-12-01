// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the slope's layout. ?shot=day|night|craft|dawn (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld } from './world.js';
import { craft } from './crafting.js';
import { RECIPES } from './config.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { isMuted, playBeacon, playCraft, playGrowl, playHurt, playPickup, playSwing, setMuted, setWind, unlockAudio } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastHealth = world.state.player.health;
  let lastGathered = 0;
  let lastWolves = 0;
  let lastBeacon = false;

  function announce(text) {
    status.textContent = text;
  }

  function frame(now) {
    const inputState = input.read();
    if (inputState.mutePressed) setMuted(!isMuted());
    unlockAudio();
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;

    if (screen === SCREEN_TITLE && inputState.startPressed) {
      screen = SCREEN_PLAY;
      announce('Cinderfall: gather by day, hold the light by night.');
    } else if (screen === SCREEN_PLAY && inputState.pausePressed) {
      screen = SCREEN_PAUSED;
    } else if (screen === SCREEN_PAUSED && inputState.pausePressed) {
      screen = SCREEN_PLAY;
    } else if (screen === SCREEN_OVER && inputState.restartPressed) {
      world.reset();
      lastHealth = world.state.player.health;
      lastGathered = 0;
      lastWolves = 0;
      lastBeacon = false;
      screen = SCREEN_TITLE;
    }

    if (screen === SCREEN_PLAY) {
      // Crafting from the open workbench panel.
      if (world.state.player.craftOpen && inputState.craftSlot >= 0) {
        const recipe = RECIPES[inputState.craftSlot];
        if (recipe && craft(world.state, recipe.id)) playCraft();
      }
      if (inputState.craftPressed) {
        const player = world.state.player;
        const nearBench = Math.hypot(player.x - world.state.bench.x, player.y - world.state.bench.y) < 110;
        if (nearBench) player.craftOpen = !player.craftOpen;
      }
      accumulator += elapsed;
      while (accumulator >= STEP) {
        stepWorld(world, inputState);
        accumulator -= STEP;
        if (world.state.over) break;
      }
      // Sounds for what changed this frame.
      const state = world.state;
      if (state.gathered > lastGathered) playPickup();
      lastGathered = state.gathered;
      if (state.wolvesDriven > lastWolves) playGrowl();
      lastWolves = state.wolvesDriven;
      if (state.player.health < lastHealth) playHurt();
      lastHealth = state.player.health;
      if (state.beacon.lit && !lastBeacon) playBeacon();
      lastBeacon = state.beacon.lit;
      if (inputState.swingPressed) playSwing();
      setWind(state.storm, state.clock >= 100);
      if (state.over) {
        screen = SCREEN_OVER;
        if (state.score > best) {
          best = state.score;
          saveBest(best);
        }
        announce(state.over === 'won'
          ? `The beacon burns again. Score ${state.score}.`
          : `${state.overReason} Score ${state.score}.`);
      }
    }

    renderer.draw(world.state, screen, best);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
