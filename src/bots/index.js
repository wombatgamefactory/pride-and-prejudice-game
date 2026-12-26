// index.js - the bot registry, by level name.
//
// A bot is { id, label, chooseAction(view, rng) -> action, offered? }.
//   - `view` is viewFor(state, 0): never the state, so no bot can see a face-down suit.
//   - `rng` is the bot's own RNG object, never the deal's.
//   - It returns one of legalActionsFromView(view) and keeps no memory between calls.
//
// Two levels: 'easy' (random.js, any legal action) and 'medium' (medium.js, one trick ahead).

import { randomBot } from './random.js';
import { mediumBot } from './medium.js';

const REGISTRY = new Map();

export function registerBot(bot) {
  if (!bot || typeof bot.id !== 'string' || typeof bot.chooseAction !== 'function') {
    throw new Error('A bot needs an id and a chooseAction(view, rng) function');
  }
  REGISTRY.set(bot.id, bot);
}

export function getBot(level) {
  const bot = REGISTRY.get(level);
  if (!bot) throw new Error(`Unknown bot level "${level}". Known: ${[...REGISTRY.keys()].join(', ')}`);
  return bot;
}

/** Every registered bot as { id, label, offered }. UI menus show those with offered !== false. */
export function botLevels() {
  return [...REGISTRY.values()].map((b) => ({ id: b.id, label: b.label, offered: b.offered !== false }));
}

registerBot(randomBot);
registerBot(mediumBot);
