// Crafting at the stone workbench: seven recipes, each a trade. Wood burns
// for warmth or becomes a torch; obsidian arms the keeper or relights the
// beacon; berries feed or mend. A recipe can be made only when the pack
// holds its cost, and the shelter can be raised only once.
import { RECIPES } from './config.js';
import { addScore, addToast, burst } from './world.js';
import { countItem, giveItem, takeItem } from './player.js';

export function canCraft(state, recipe) {
  const player = state.player;
  if (recipe.once && recipe.id === 'shelter' && state.shelterBuilt) return false;
  if (recipe.id === 'torch' && countItem(player, 'torch') > 0) return false;
  if (recipe.id === 'mask' && countItem(player, 'mask') > 0) return false;
  if (recipe.id === 'cloak' && countItem(player, 'cloak') > 0) return false;
  if (recipe.id === 'spear' && countItem(player, 'spear') > 0) return false;
  for (const [id, cost] of Object.entries(recipe.cost)) {
    if (countItem(player, id) < cost) return false;
  }
  return true;
}

export function craft(state, recipeId) {
  const recipe = RECIPES.find((entry) => entry.id === recipeId);
  if (!recipe || !canCraft(state, recipe)) return false;
  const player = state.player;
  for (const [id, cost] of Object.entries(recipe.cost)) takeItem(player, id, cost);
  if (recipe.id === 'shelter') {
    state.shelterBuilt = true;
    addScore(state, 25);
    burst(state, state.shelterSpot.x, state.shelterSpot.y, '#b8b0a8', 24);
    addToast(state, 'Stone shelter raised — a roof against the ash');
  } else {
    if (!giveItem(state, recipe.id, 1)) {
      addToast(state, 'Pack full — no room for what you made');
      return false;
    }
    addScore(state, 10);
    addToast(state, `Crafted: ${recipe.name}`);
  }
  burst(state, player.x, player.y, '#ffb347', 10);
  return true;
}
