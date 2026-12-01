// Everything the eye sees: the slope, the volcano, the lava, the keeper, the
// wolves, the storm — and a HUD drawn in the same ember-and-basalt art, so
// the screenshots read as one game. The canvas is a fixed 1280x720 logical
// field scaled to the window; the camera follows the keeper.
import {
  BEACON_OBSIDIAN, DAY_SECONDS, FIELD, ITEM_COLORS, ITEM_NAMES, LAST_DAY, NIGHT_SECONDS,
  NODES, RECIPES, SKY, WORLD,
} from './config.js';
import { createRandom } from './random.js';
import { countItem } from './player.js';
import { canCraft } from './crafting.js';
import { cycleProgress, darkness, isNight } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const INK = '#f2e3c9';
const DIM = '#c9a68a';
const PANEL = 'rgba(18, 11, 15, 0.82)';
const EDGE = '#8a6a44';
const EMBER = '#ffb347';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function parseColor(color) {
  if (color.startsWith('#')) {
    return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
  }
  const match = color.match(/rgb\((\d+), (\d+), (\d+)\)/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [0, 0, 0];
}

function mixColor(c1, c2, t) {
  const a = parseColor(c1);
  const b = parseColor(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))}, ${Math.round(lerp(a[1], b[1], t))}, ${Math.round(lerp(a[2], b[2], t))})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  light.width = FIELD.width;
  light.height = FIELD.height;
  const lightCtx = light.getContext('2d');
  const speckles = [];
  const speckleRandom = createRandom(20261130);
  for (let i = 0; i < 420; i += 1) {
    speckles.push({
      x: speckleRandom.range(0, WORLD.width),
      y: speckleRandom.range(WORLD.groundTop, WORLD.height),
      r: speckleRandom.range(1, 3.5),
      shade: speckleRandom.pick(['#2a2320', '#3a2f28', '#241d1a', '#463228']),
    });
  }
  // Boulders and ash-tufts break up the slope so the ground never reads flat.
  const boulders = [];
  for (let i = 0; i < 46; i += 1) {
    boulders.push({
      x: speckleRandom.range(60, WORLD.width - 60),
      y: speckleRandom.range(WORLD.groundTop + 40, WORLD.height - 60),
      r: speckleRandom.range(9, 26),
      shade: speckleRandom.pick(['#33291f', '#241d1a', '#3d2f28']),
    });
  }
  const tufts = [];
  for (let i = 0; i < 90; i += 1) {
    tufts.push({
      x: speckleRandom.range(40, WORLD.width - 40),
      y: speckleRandom.range(WORLD.groundTop + 30, WORLD.height - 40),
      h: speckleRandom.range(6, 14),
      lean: speckleRandom.range(-0.4, 0.4),
    });
  }

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  resize();
  window.addEventListener('resize', resize);

  function frame(state, screen, best) {
    const ratio = window.devicePixelRatio || 1;
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height) / ratio;
    ctx.setTransform(scale * ratio, 0, 0, scale * ratio, 0, 0);
    // Letterbox: centre the field.
    const offsetX = (canvas.width / ratio - FIELD.width * scale) / 2;
    const offsetY = (canvas.height / ratio - FIELD.height * scale) / 2;
    ctx.translate(offsetX, offsetY);
    ctx.clearRect(-offsetX, -offsetY, canvas.width, canvas.height);

    const player = state.player;
    const camX = Math.max(0, Math.min(WORLD.width - FIELD.width, player.x - FIELD.width / 2));
    const camY = Math.max(0, Math.min(WORLD.height - FIELD.height, player.y - FIELD.height / 2));

    drawSky(state);
    drawRidge(state, camX);
    ctx.save();
    ctx.translate(-camX, -camY);
    drawGround(state);
    drawCracks(state);
    drawBeacon(state);
    drawBench(state);
    if (state.shelterBuilt) drawShelter(state);
    drawNodes(state);
    drawWolves(state);
    drawPlayer(state, screen);
    drawParticles(state);
    ctx.restore();

    drawNight(state, camX, camY);
    drawHud(state, screen, best);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    if (screen === SCREEN_PAUSED) drawCenterCard('Paused', 'P — resume · M — mute', state);
    if (screen === SCREEN_OVER) drawOver(state, best);
  }

  function skyColors(state) {
    const dark = darkness(state);
    const progress = cycleProgress(state);
    // Dusk sits at the day/night seam; dawn at the cycle's end.
    const dusk = isNight(state) && state.clock < DAY_SECONDS + 14 ? 1 - (state.clock - DAY_SECONDS) / 14 : 0;
    const dawn = progress > 0.96 ? (progress - 0.96) / 0.04 : 0;
    let top = SKY.day[0];
    let mid = SKY.day[1];
    let low = SKY.day[2];
    if (dusk > 0) {
      top = mixColor(SKY.day[0], SKY.dusk[0], dusk);
      mid = mixColor(SKY.day[1], SKY.dusk[1], dusk);
      low = mixColor(SKY.day[2], SKY.dusk[2], dusk);
    }
    if (dawn > 0) {
      top = mixColor(top, SKY.dawn[0], dawn);
      mid = mixColor(mid, SKY.dawn[1], dawn);
      low = mixColor(low, SKY.dawn[2], dawn);
    }
    if (dark > 0) {
      top = mixColor(top, SKY.night[0], dark);
      mid = mixColor(mid, SKY.night[1], dark);
      low = mixColor(low, SKY.night[2], dark);
    }
    return [top, mid, low];
  }

  function drawSky(state) {
    const [top, mid, low] = skyColors(state);
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, top);
    gradient.addColorStop(0.55, mid);
    gradient.addColorStop(1, low);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun by day, moon by night, riding the same arc.
    const progress = cycleProgress(state);
    const angle = Math.PI * progress;
    const sx = 140 + progress * 1000;
    const sy = 130 - Math.sin(angle) * 95;
    if (!isNight(state)) {
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(sx, sy, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 233, 168, 0.25)';
      ctx.beginPath();
      ctx.arc(sx, sy, 52, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#e8e4d8';
      ctx.beginPath();
      ctx.arc(sx, sy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(232, 228, 216, 0.18)';
      ctx.beginPath();
      ctx.arc(sx, sy, 40, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** A far ridge in screen space, drifting slower than the camera, so every
   * frame has a horizon even when the keeper walks the low slope. */
  function drawRidge(state, camX) {
    const dark = darkness(state);
    const offset = (camX * 0.12) % 640;
    ctx.fillStyle = dark > 0.5 ? '#1a1216' : '#4a352a';
    ctx.beginPath();
    ctx.moveTo(0, 210);
    for (let x = -640; x <= FIELD.width + 640; x += 160) {
      const peak = 150 + 42 * Math.sin((x + offset) * 0.011) + 26 * Math.sin((x + offset) * 0.027 + 2);
      ctx.lineTo(x, peak);
    }
    ctx.lineTo(FIELD.width, 210);
    ctx.closePath();
    ctx.fill();
    // The volcano's cone rises behind the ridge, always in frame.
    const vx = FIELD.width / 2 - offset * 0.4;
    ctx.fillStyle = dark > 0.5 ? '#241a1c' : '#5a463c';
    ctx.beginPath();
    ctx.moveTo(vx - 190, 210);
    ctx.lineTo(vx - 34, -40);
    ctx.lineTo(vx + 34, -40);
    ctx.lineTo(vx + 190, 210);
    ctx.closePath();
    ctx.fill();
    if (dark > 0.3) {
      ctx.fillStyle = `rgba(255, 110, 30, ${0.3 + 0.25 * Math.sin(state.time * 2.4)})`;
      ctx.beginPath();
      ctx.ellipse(vx, -36, 26, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGround(state) {
    const gradient = ctx.createLinearGradient(0, WORLD.groundTop, 0, WORLD.height);
    gradient.addColorStop(0, '#3d2f28');
    gradient.addColorStop(1, '#171110');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, WORLD.groundTop, WORLD.width, WORLD.height - WORLD.groundTop);
    ctx.fillStyle = '#4a3a2c';
    ctx.fillRect(0, WORLD.groundTop - 6, WORLD.width, 10);
    for (const speckle of speckles) {
      ctx.fillStyle = speckle.shade;
      ctx.beginPath();
      ctx.arc(speckle.x, speckle.y, speckle.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const boulder of boulders) {
      ctx.fillStyle = boulder.shade;
      ctx.beginPath();
      ctx.ellipse(boulder.x, boulder.y, boulder.r, boulder.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(242, 227, 201, 0.10)';
      ctx.beginPath();
      ctx.ellipse(boulder.x - boulder.r * 0.25, boulder.y - boulder.r * 0.2, boulder.r * 0.5, boulder.r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5a4a38';
    ctx.lineWidth = 1.6;
    for (const tuft of tufts) {
      ctx.beginPath();
      ctx.moveTo(tuft.x, tuft.y);
      ctx.lineTo(tuft.x + tuft.lean * tuft.h, tuft.y - tuft.h);
      ctx.moveTo(tuft.x + 3, tuft.y);
      ctx.lineTo(tuft.x + 3 + tuft.lean * tuft.h, tuft.y - tuft.h * 0.8);
      ctx.stroke();
    }
  }

  function drawCracks(state) {
    const t = state.time;
    for (const crack of state.cracks) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 2 + crack.phase);
      ctx.save();
      ctx.translate(crack.x, crack.y);
      ctx.rotate(crack.angle);
      ctx.strokeStyle = `rgba(255, 122, 47, ${0.25 + 0.5 * pulse})`;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-crack.len / 2, 0);
      ctx.lineTo(crack.len / 2, 0);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 214, 120, ${0.5 + 0.5 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-crack.len / 2, 0);
      ctx.lineTo(crack.len / 2, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBeacon(state) {
    const beacon = state.beacon;
    ctx.fillStyle = '#4d443e';
    ctx.fillRect(beacon.x - 26, beacon.y - 58, 52, 66);
    ctx.fillStyle = '#5d534b';
    ctx.fillRect(beacon.x - 34, beacon.y - 70, 68, 16);
    ctx.fillStyle = '#33291f';
    ctx.beginPath();
    ctx.ellipse(beacon.x, beacon.y - 72, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    if (beacon.lit) {
      const flicker = 0.75 + 0.25 * Math.sin(state.time * 6) * Math.sin(state.time * 3.7);
      ctx.fillStyle = `rgba(255, 170, 60, ${0.35 * flicker})`;
      ctx.beginPath();
      ctx.arc(beacon.x, beacon.y - 86, 66 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(beacon.x - 14, beacon.y - 72);
      ctx.quadraticCurveTo(beacon.x - 20, beacon.y - 108, beacon.x, beacon.y - 122);
      ctx.quadraticCurveTo(beacon.x + 20, beacon.y - 108, beacon.x + 14, beacon.y - 72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.moveTo(beacon.x - 7, beacon.y - 72);
      ctx.quadraticCurveTo(beacon.x - 9, beacon.y - 96, beacon.x, beacon.y - 104);
      ctx.quadraticCurveTo(beacon.x + 9, beacon.y - 96, beacon.x + 7, beacon.y - 72);
      ctx.closePath();
      ctx.fill();
    } else if (!state.beacon.lit && Math.hypot(state.player.x - beacon.x, state.player.y - beacon.y) < 260) {
      ctx.fillStyle = '#6f6258';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('the beacon — dark', beacon.x, beacon.y - 84);
    }
  }

  function drawBench(state) {
    const bench = state.bench;
    ctx.fillStyle = '#5d534b';
    ctx.fillRect(bench.x - 34, bench.y - 12, 68, 14);
    ctx.fillRect(bench.x - 30, bench.y + 2, 8, 22);
    ctx.fillRect(bench.x + 22, bench.y + 2, 8, 22);
    ctx.fillStyle = '#9d7bff';
    ctx.fillRect(bench.x - 22, bench.y - 22, 10, 10);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(bench.x - 4, bench.y - 22, 10, 10);
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath();
    ctx.arc(bench.x + 16, bench.y - 17, 5, 0, Math.PI * 2);
    ctx.fill();
    if (Math.hypot(state.player.x - bench.x, state.player.y - bench.y) < 260) {
      ctx.fillStyle = INK;
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('workbench — E to craft', bench.x, bench.y - 32);
    }
  }

  function drawShelter(state) {
    const spot = state.shelterSpot;
    ctx.fillStyle = '#6f6258';
    ctx.beginPath();
    ctx.moveTo(spot.x - 62, spot.y + 20);
    ctx.quadraticCurveTo(spot.x, spot.y - 64, spot.x + 62, spot.y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a6a44';
    ctx.beginPath();
    ctx.moveTo(spot.x - 62, spot.y + 20);
    ctx.quadraticCurveTo(spot.x, spot.y - 64, spot.x + 62, spot.y + 20);
    ctx.lineTo(spot.x + 46, spot.y + 20);
    ctx.quadraticCurveTo(spot.x, spot.y - 34, spot.x - 46, spot.y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(spot.x - 8, spot.y - 6, 16, 26);
    ctx.fillStyle = 'rgba(255, 179, 71, 0.25)';
    ctx.beginPath();
    ctx.arc(spot.x, spot.y + 6, 46, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawNodes(state) {
    for (const node of state.nodes) {
      if (node.left <= 0) continue;
      const spec = NODES[node.kind];
      const bob = Math.sin(state.time * 1.5 + node.wobble) * 2;
      ctx.save();
      ctx.translate(node.x, node.y + bob);
      if (node.kind === 'obsidian') {
        ctx.fillStyle = spec.color;
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(16, 4);
        ctx.lineTo(-14, 8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = spec.glint;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(6, 2);
        ctx.stroke();
      } else if (node.kind === 'sulfur') {
        ctx.fillStyle = spec.color;
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.moveTo(i * 12 - 5, 6);
          ctx.lineTo(i * 12, -16 - Math.abs(i) * -4);
          ctx.lineTo(i * 12 + 5, 6);
          ctx.closePath();
          ctx.fill();
        }
      } else if (node.kind === 'emberberry') {
        ctx.fillStyle = '#4a5a34';
        ctx.beginPath();
        ctx.arc(0, -6, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = spec.glint;
        for (let i = 0; i < 5; i += 1) {
          const angle = (i / 5) * Math.PI * 2 + node.wobble;
          ctx.beginPath();
          ctx.arc(Math.cos(angle) * 12, -6 + Math.sin(angle) * 9, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (node.kind === 'wood') {
        ctx.fillStyle = spec.color;
        ctx.save();
        ctx.rotate(0.35);
        ctx.fillRect(-24, -6, 48, 12);
        ctx.fillStyle = spec.glint;
        ctx.fillRect(18, -6, 6, 12);
        ctx.restore();
      } else {
        ctx.fillStyle = spec.color;
        ctx.beginPath();
        ctx.moveTo(-18, 8);
        ctx.lineTo(-8, -14);
        ctx.lineTo(10, -12);
        ctx.lineTo(18, 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawWolves(state) {
    for (const wolf of state.wolves) {
      const run = Math.sin(state.time * 11 + wolf.phase) * 3;
      ctx.save();
      ctx.translate(wolf.x, wolf.y + run * 0.3);
      const facing = wolf.x < state.player.x ? 1 : -1;
      ctx.scale(facing, 1);
      ctx.fillStyle = '#1c1418';
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(20, -8, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(14, -15);
      ctx.lineTo(17, -24);
      ctx.lineTo(21, -15);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-20, -4);
      ctx.quadraticCurveTo(-34, -12 - run, -30, 4);
      ctx.quadraticCurveTo(-24, 0, -20, 2);
      ctx.closePath();
      ctx.fill();
      // Legs mid-stride.
      ctx.strokeStyle = '#1c1418';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const [lx, phase] of [[-12, 0], [12, Math.PI]]) {
        ctx.beginPath();
        ctx.moveTo(lx, 6);
        ctx.lineTo(lx + Math.sin(state.time * 11 + wolf.phase + phase) * 6, 16);
        ctx.stroke();
      }
      // Ember eyes and a smouldering trail.
      ctx.fillStyle = '#ff7a2f';
      ctx.beginPath();
      ctx.arc(22, -10, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 122, 47, ${0.5 + 0.3 * Math.sin(state.time * 5 + wolf.phase)})`;
      ctx.beginPath();
      ctx.arc(16, -12, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (wolf.health < 4) {
        ctx.fillStyle = '#ff5a4e';
        ctx.fillRect(wolf.x - 14, wolf.y - 34, 28 * (wolf.health / 4), 4);
      }
    }
  }

  function drawPlayer(state, screen) {
    const player = state.player;
    const bob = player.moving ? Math.sin(state.time * 10) * 2 : Math.sin(state.time * 2) * 1;
    ctx.save();
    ctx.translate(player.x, player.y + bob * 0.4);
    if (player.hurt > 0) {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(state.time * 30);
    }
    // Cloak.
    ctx.fillStyle = '#5a3d2b';
    ctx.beginPath();
    ctx.moveTo(-13, 16);
    ctx.quadraticCurveTo(-16, -8, 0, -12);
    ctx.quadraticCurveTo(16, -8, 13, 16);
    ctx.closePath();
    ctx.fill();
    // Hood and the face in shadow.
    ctx.fillStyle = '#6f4a33';
    ctx.beginPath();
    ctx.arc(0, -16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c1418';
    ctx.beginPath();
    ctx.arc(player.face * 3, -15, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(player.face * 5, -16, 1.6, 0, Math.PI * 2);
    ctx.fill();
    // The spear, when the keeper carries one.
    if (countItem(player, 'spear') > 0) {
      ctx.save();
      ctx.rotate(player.swing > 0 ? player.swingAngle : -0.5);
      ctx.strokeStyle = '#8a6a44';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(34, 0);
      ctx.stroke();
      ctx.fillStyle = '#c9b8ff';
      ctx.beginPath();
      ctx.moveTo(34, 0);
      ctx.lineTo(44, -4);
      ctx.lineTo(44, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // The lantern glow of a lit torch.
    if (countItem(player, 'torch') > 0) {
      ctx.fillStyle = 'rgba(255, 179, 71, 0.35)';
      ctx.beginPath();
      ctx.arc(-player.face * 14, -4, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(-player.face * 14, -4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Gather channel ring.
    if (player.gather) {
      const node = player.gather.node;
      ctx.strokeStyle = '#f2e3c9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(node.x, node.y - 30, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * player.gather.progress);
      ctx.stroke();
    }
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      if (particle.kind === 'ash') {
        ctx.fillStyle = `rgba(200, 190, 180, ${Math.min(0.7, particle.life * 0.4)})`;
        ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
      } else if (particle.kind === 'ember') {
        ctx.fillStyle = `rgba(255, 122, 47, ${Math.min(0.9, particle.life)})`;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = particle.color ?? '#ffb347';
        ctx.globalAlpha = Math.min(1, particle.life * 2);
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawNight(state, camX, camY) {
    const dark = darkness(state);
    if (dark <= 0.02 && state.storm <= 0.05) return;
    lightCtx.setTransform(1, 0, 0, 1, 0, 0);
    lightCtx.clearRect(0, 0, FIELD.width, FIELD.height);
    lightCtx.fillStyle = `rgba(6, 4, 14, ${0.62 * dark + state.storm * 0.18})`;
    lightCtx.fillRect(0, 0, FIELD.width, FIELD.height);
    lightCtx.globalCompositeOperation = 'destination-out';
    const player = state.player;
    const hasTorch = countItem(player, 'torch') > 0;
    punchLight(lightCtx, player.x - camX, player.y - camY, hasTorch ? 230 : 120, 0.95);
    if (state.beacon.lit) {
      const flicker = 0.85 + 0.15 * Math.sin(state.time * 6);
      punchLight(lightCtx, state.beacon.x - camX, state.beacon.y - 60 - camY, 320 * flicker, 0.9);
    }
    if (state.shelterBuilt) punchLight(lightCtx, state.shelterSpot.x - camX, state.shelterSpot.y - camY, 110, 0.7);
    for (const crack of state.cracks) {
      punchLight(lightCtx, crack.x - camX, crack.y - camY, 46, 0.4);
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
  }

  function punchLight(context2d, x, y, radius, strength) {
    const gradient = context2d.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context2d.fillStyle = gradient;
    context2d.beginPath();
    context2d.arc(x, y, radius, 0, Math.PI * 2);
    context2d.fill();
  }

  function bar(x, y, width, label, value, color) {
    ctx.fillStyle = PANEL;
    ctx.fillRect(x, y, width + 74, 22);
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, width + 74, 22);
    ctx.fillStyle = INK;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + 15);
    ctx.fillStyle = '#241d1a';
    ctx.fillRect(x + 66, y + 5, width, 12);
    ctx.fillStyle = color;
    ctx.fillRect(x + 66, y + 5, width * Math.max(0, value / 100), 12);
  }

  function drawHud(state, screen, best) {
    const player = state.player;
    if (screen === SCREEN_TITLE) return;
    // Stats, top left.
    bar(16, 14, 150, 'HEALTH', player.health, '#d94f3d');
    bar(16, 40, 150, 'HUNGER', player.hunger, '#e07b3f');
    bar(16, 66, 150, 'WARMTH', player.warmth, '#4f9fd8');
    bar(16, 92, 150, 'BREATH', player.breath, '#c9d1d9');
    // Day and the sun's arc, top centre.
    const progress = cycleProgress(state);
    ctx.fillStyle = PANEL;
    ctx.fillRect(FIELD.width / 2 - 150, 14, 300, 54);
    ctx.strokeStyle = EDGE;
    ctx.strokeRect(FIELD.width / 2 - 150, 14, 300, 54);
    ctx.fillStyle = INK;
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${Math.min(state.day, LAST_DAY)} / ${LAST_DAY} — ${isNight(state) ? 'NIGHT' : 'DAY'}`, FIELD.width / 2, 33);
    // The sun (or moon) rides a wide arc over the day counter.
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(FIELD.width / 2, 64, 22, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = isNight(state) ? '#e8e4d8' : '#ffe9a8';
    ctx.beginPath();
    ctx.arc(FIELD.width / 2 - Math.cos(Math.PI * progress) * 22, 64 - Math.sin(Math.PI * progress) * 22, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Objective and score, top right.
    ctx.fillStyle = PANEL;
    ctx.fillRect(FIELD.width - 306, 14, 290, 40);
    ctx.strokeStyle = EDGE;
    ctx.strokeRect(FIELD.width - 306, 14, 290, 40);
    ctx.fillStyle = INK;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'right';
    const obsidian = countItem(player, 'obsidian');
    ctx.fillText(state.beacon.lit ? 'Beacon lit — survive the dawn' : `Relight the beacon: obsidian ${obsidian}/${BEACON_OBSIDIAN}`, FIELD.width - 26, 32);
    ctx.fillStyle = '#c9a68a';
    ctx.font = '12px sans-serif';
    ctx.fillText(`Score ${state.score} · Best ${best}`, FIELD.width - 26, 48);
    // Toasts under the dial.
    ctx.textAlign = 'center';
    state.toasts.forEach((toast, index) => {
      ctx.globalAlpha = Math.min(1, toast.ttl);
      ctx.fillStyle = PANEL;
      const width = ctx.measureText(toast.text).width + 24;
      ctx.fillRect(FIELD.width / 2 - width / 2, 76 + index * 26, width, 22);
      ctx.fillStyle = INK;
      ctx.font = '13px sans-serif';
      ctx.fillText(toast.text, FIELD.width / 2, 91 + index * 26);
      ctx.globalAlpha = 1;
    });
    // Inventory, bottom centre: six slots.
    const slotSize = 52;
    const total = slotSize * 6 + 10 * 5;
    const startX = FIELD.width / 2 - total / 2;
    const y = FIELD.height - slotSize - 14;
    for (let i = 0; i < 6; i += 1) {
      const slot = player.inventory[i];
      const x = startX + i * (slotSize + 10);
      ctx.fillStyle = PANEL;
      ctx.fillRect(x, y, slotSize, slotSize);
      ctx.strokeStyle = EDGE;
      ctx.strokeRect(x, y, slotSize, slotSize);
      if (slot) {
        ctx.fillStyle = ITEM_COLORS[slot.id] ?? '#c9a68a';
        ctx.beginPath();
        ctx.arc(x + slotSize / 2, y + 20, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`×${slot.count}`, x + slotSize / 2, y + 44);
        ctx.font = '9px sans-serif';
        ctx.fillText(ITEM_NAMES[slot.id] ?? slot.id, x + slotSize / 2, y + slotSize + 11);
      }
      ctx.fillStyle = '#8a6a44';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), x + 4, y + 12);
    }
    // Controls, bottom left.
    const hint = 'WASD move · E gather / interact · C craft at bench · Click / Space spear · 1–6 use · P pause';
    ctx.font = '11px sans-serif';
    const hintWidth = ctx.measureText(hint).width + 16;
    ctx.fillStyle = 'rgba(18, 11, 15, 0.78)';
    ctx.fillRect(10, FIELD.height - 30, hintWidth, 20);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText(hint, 18, FIELD.height - 16);
    drawPrompt(state);
    if (player.craftOpen) drawCraft(state);
  }

  function drawPrompt(state) {
    const player = state.player;
    let text = '';
    const beaconDist = Math.hypot(player.x - state.beacon.x, player.y - state.beacon.y);
    const benchDist = Math.hypot(player.x - state.bench.x, player.y - state.bench.y);
    if (beaconDist < 100) {
      text = state.beacon.lit ? 'The beacon burns' : `E — feed the beacon (${countItem(player, 'obsidian')}/8 obsidian)`;
    } else if (benchDist < 90) {
      text = 'E — open the workbench';
    } else {
      const near = state.nodes.find((node) => node.left > 0 && Math.hypot(node.x - player.x, node.y - player.y) < 56);
      if (near) text = `Hold E — gather ${ITEM_NAMES[near.kind].toLowerCase()}`;
    }
    if (!text) return;
    ctx.fillStyle = PANEL;
    const width = ctx.measureText(text).width + 24;
    ctx.fillRect(FIELD.width / 2 - width / 2, FIELD.height - 96, width, 24);
    ctx.fillStyle = EMBER;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, FIELD.width / 2, FIELD.height - 79);
  }

  function drawCraft(state) {
    const player = state.player;
    const width = 330;
    const x = FIELD.width - width - 16;
    const rowHeight = 44;
    const y = 120;
    ctx.fillStyle = PANEL;
    ctx.fillRect(x, y, width, 34 + RECIPES.length * rowHeight);
    ctx.strokeStyle = EDGE;
    ctx.strokeRect(x, y, width, 34 + RECIPES.length * rowHeight);
    ctx.fillStyle = EMBER;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WORKBENCH — press 1–7 to craft', x + 12, y + 22);
    RECIPES.forEach((recipe, index) => {
      const ry = y + 34 + index * rowHeight;
      const ok = canCraft(state, recipe);
      ctx.fillStyle = ok ? 'rgba(255, 179, 71, 0.14)' : 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(x + 6, ry + 2, width - 12, rowHeight - 6);
      ctx.fillStyle = ok ? INK : '#9a8a76';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`${index + 1}. ${recipe.name}`, x + 12, ry + 18);
      ctx.font = '11px sans-serif';
      ctx.fillText(recipe.desc, x + 12, ry + 34);
      const cost = Object.entries(recipe.cost).map(([id, count]) => `${count} ${ITEM_NAMES[id].toLowerCase()}`).join(' + ');
      ctx.textAlign = 'right';
      ctx.fillText(cost, x + width - 12, ry + 18);
      ctx.textAlign = 'left';
    });
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(10, 6, 10, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = EMBER;
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('CINDERFALL', FIELD.width / 2, 210);
    ctx.fillStyle = INK;
    ctx.font = '22px sans-serif';
    ctx.fillText('Keeper of the Ashen Caldera', FIELD.width / 2, 250);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#e8d5b0';
    ctx.fillText('Five days on a black volcanic slope. Gather obsidian, sulfur, berries, wood and stone.', FIELD.width / 2, 300);
    ctx.fillText('Craft a torch, a mask, a spear — raise a shelter — and feed 8 obsidian to the beacon', FIELD.width / 2, 326);
    ctx.fillText('before the fifth night ends. At night the cinder wolves come out of the dark.', FIELD.width / 2, 352);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = EMBER;
    ctx.fillText('WASD move · E gather / interact · C craft · Click or Space spear · 1–6 use · P pause', FIELD.width / 2, 410);
    ctx.fillStyle = INK;
    ctx.font = 'bold 20px sans-serif';
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) ctx.fillText('Press ENTER to keep the light', FIELD.width / 2, 470);
    if (best > 0) {
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#c9a68a';
      ctx.fillText(`Best score: ${best}`, FIELD.width / 2, 510);
    }
  }

  function drawCenterCard(title, subtitle) {
    ctx.fillStyle = 'rgba(10, 6, 10, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = EMBER;
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(title, FIELD.width / 2, 320);
    ctx.fillStyle = INK;
    ctx.font = '18px sans-serif';
    ctx.fillText(subtitle, FIELD.width / 2, 360);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(10, 6, 10, 0.65)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    const won = state.over === 'won';
    ctx.fillStyle = won ? EMBER : '#d94f3d';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(won ? 'THE BEACON BURNS AGAIN' : 'THE SLOPE KEEPS THE KEEPER', FIELD.width / 2, 260);
    ctx.fillStyle = INK;
    ctx.font = '17px sans-serif';
    const words = state.overReason.split(' ');
    let line = '';
    let lineY = 310;
    for (const word of words) {
      if ((line + word).length > 78) {
        ctx.fillText(line, FIELD.width / 2, lineY);
        line = '';
        lineY += 24;
      }
      line += `${word} `;
    }
    ctx.fillText(line, FIELD.width / 2, lineY);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`Score ${state.score} · Days survived ${state.day} · Gathered ${state.gathered} · Wolves driven off ${state.wolvesDriven}`, FIELD.width / 2, lineY + 48);
    if (state.score > best) {
      ctx.fillStyle = EMBER;
      ctx.fillText('A new best score.', FIELD.width / 2, lineY + 80);
    }
    ctx.fillStyle = INK;
    ctx.font = '16px sans-serif';
    ctx.fillText('Press R to walk the slope again', FIELD.width / 2, lineY + 116);
  }

  return { draw: frame };
}
