// The cinder wolves: they come out of the dark at night, hunt the keeper,
// and shy from torchlight. A wolf the light holds off circles just outside
// it; one that gets through bites. Two spear swings end one.
import { WOLF, WORLD } from './config.js';
import { burst, isNight } from './world.js';

export function stepWolves(world, _input, dt) {
  const state = world.state;
  const player = state.player;

  // Spawn at the world's dark edges while night lasts.
  if (isNight(state)) {
    state.wolfTimer -= dt;
    const alive = state.wolves.filter((wolf) => wolf.health > 0).length;
    if (state.wolfTimer <= 0 && alive < WOLF.maxAlive) {
      state.wolfTimer = WOLF.spawnInterval * state.random.range(0.7, 1.3);
      const edge = state.random.pick(['left', 'right', 'top', 'bottom']);
      let x = 0;
      let y = 0;
      if (edge === 'left') { x = 40; y = state.random.range(240, WORLD.height - 60); }
      if (edge === 'right') { x = WORLD.width - 40; y = state.random.range(240, WORLD.height - 60); }
      if (edge === 'top') { x = state.random.range(60, WORLD.width - 60); y = WORLD.groundTop + 30; }
      if (edge === 'bottom') { x = state.random.range(60, WORLD.width - 60); y = WORLD.height - 40; }
      state.wolves.push({
        x, y, health: WOLF.health, attackCooldown: 0, knock: 0,
        phase: state.random.range(0, Math.PI * 2), speedJitter: state.random.range(0.9, 1.1),
      });
    }
  }

  const hasTorch = player.inventory.some((slot) => slot.id === 'torch');
  const lightRadius = hasTorch ? WOLF.lightRepelRadius : 0;

  for (const wolf of state.wolves) {
    if (wolf.health <= 0) continue;
    wolf.attackCooldown -= dt;
    wolf.knock = Math.max(0, wolf.knock - dt);
    const dx = player.x - wolf.x;
    const dy = player.y - wolf.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = WOLF.nightSpeed * wolf.speedJitter;

    if (wolf.knock > 0) {
      // A spear hit throws the wolf back; it recovers and comes again.
      wolf.x -= (dx / dist) * 320 * dt;
      wolf.y -= (dy / dist) * 320 * dt;
      continue;
    }

    if (lightRadius > 0 && dist < lightRadius && dist > WOLF.attackRange) {
      // Held at the edge of the light: circle, snarl, wait for the dark.
      const tangent = Math.atan2(dy, dx) + Math.PI / 2;
      wolf.x += Math.cos(tangent) * speed * 0.55 * dt;
      wolf.y += Math.sin(tangent) * speed * 0.55 * dt;
      const pull = (lightRadius - 12 - dist) * 0.6;
      wolf.x -= (dx / dist) * pull * dt;
      wolf.y -= (dy / dist) * pull * dt;
    } else if (dist > WOLF.attackRange) {
      wolf.x += (dx / dist) * speed * dt;
      wolf.y += (dy / dist) * speed * dt;
    } else if (wolf.attackCooldown <= 0) {
      wolf.attackCooldown = WOLF.attackCooldown;
      player.health -= WOLF.damage;
      player.hurt = 0.6;
      player.lastHarm = 'mauled';
      burst(state, player.x, player.y, '#ff5a4e', 8);
    }
    wolf.x = Math.max(20, Math.min(WORLD.width - 20, wolf.x));
    wolf.y = Math.max(WORLD.groundTop + 20, Math.min(WORLD.height - 20, wolf.y));
  }

  // The dead leave the slope; the living thin out at dawn.
  state.wolves = state.wolves.filter((wolf) => wolf.health > 0);
  if (!isNight(state)) {
    for (const wolf of state.wolves) {
      const dx = wolf.x - player.x;
      const dy = wolf.y - player.y;
      const dist = Math.hypot(dx, dy) || 1;
      wolf.x += (dx / dist) * WOLF.speed * 0.7 * dt;
      wolf.y += (dy / dist) * WOLF.speed * 0.7 * dt;
    }
    state.wolves = state.wolves.filter((wolf) => {
      const dist = Math.hypot(wolf.x - player.x, wolf.y - player.y);
      return dist < 900;
    });
  }
}
