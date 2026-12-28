// game-support.mjs - what the kit's tests (tests/kit/*.mjs) need to know about this game. Imported only by kit tests.

import { conservation as engineConservation, hiddenCards as engineHiddenCards } from '../src/engine/index.js';

export const NODE_SUITES = ['rules.mjs', 'missions.mjs', 'view.mjs', 'conformance.mjs', 'bots.mjs', 'sim-check.mjs', 'stats-game.mjs', 'ui-game.mjs'];
export const ENGINE_SUITES = ['rules.mjs', 'missions.mjs', 'view.mjs', 'conformance.mjs', 'bots.mjs'];
export const GAME_BROWSER_SUITES = { ui: ['ui-game-browser.mjs', 'leak-browser.mjs'], stats: ['stats-game-browser.mjs'], qa: ['qa/qa-game.mjs'] };

export const conservation = engineConservation;

/** Every face-down card, in her row and in the columns. One seat: there is nothing else to hide. */
export function hiddenCards(state) {
  return engineHiddenCards(state);
}

export { sameBoard } from '../src/ui/board.js';

/** The view-model carries only public information (ui.vmExtra replaces state, board, frame and ui). */
export const VM_IS_PUBLIC = true;

export const handSize = () => 4;
export const dealsPerGame = () => 1;

export const SMOKE = { games: 600, maxActions: 2000, combos: [] };
export const SWITCH = null;
export const YOU_PATTERN = /^You (win|lead|play|choose|let|give|link|make)/;
export const NEVER_LEGAL = 'devoted-9';

/** Who leads, "no move" when she leads, and help choices: decisions that are not a card. */
export function humanStepNode(ctl) {
  const { phase } = ctl.state;
  if (phase === 'help' || phase === 'lead' || (phase === 'move' && ctl.view(0).leader === 'mrs')) return ctl.legalActions()[0];
  return null;
}

/** The same in the page: the controls marked data-step ("You lead", "No move", and her cards while help is chosen). */
export async function humanStep(page) {
  const button = page.locator('[data-step]');
  if (!(await button.count())) return false;
  try { await button.first().click({ timeout: 1000 }); } catch { return false; }
  return true;
}

export const STORED_NAMES = {
  storeKey: 'pride-and-prejudice-stats-v1',
  archiveKey: 'pride-and-prejudice-bugreports-v1',
  exportPrefix: 'pride-and-prejudice',
  reportIdPrefix: 'pride-and-prejudice',
  analyticsName: 'pride-and-prejudice',
};

const append = (file, text) => ({ file, apply: (t) => `${t}\n${text}\n` });
export const SWEEP = {
  internalDocs: ['design-notes', 'human-play', 'make-mission-cards', 'whatever-remains-engine'],
  oldTitles: ['Whatever Remains'],
  retiredWords: [{ word: '\\bgossip\\b' }],
  extraSizeAllow: ['rules/pride-and-prejudice-rule-book-v8.pdf'],
  plants: [
    { name: 'an internal paper name', rule: 'internal-doc', ...append('README.md', 'see the design-notes') },
    { name: 'the old title', rule: 'old-title', ...append('README.md', 'Formerly Whatever Remains.') },
    { name: 'a retired rule word', rule: 'retired-word', ...append('src/ui/text.js', '// Gossip') },
  ],
};
