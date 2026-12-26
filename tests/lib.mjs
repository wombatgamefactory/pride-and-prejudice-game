// lib.mjs - this game's test helpers. The check harness itself is the kit's (tests/kit/lib.mjs).

import { startGame, applyAction, fullDeck, getValidActions, rngPick } from '../src/engine/index.js';

export { suite, roundTrip, same, throws } from './kit/lib.mjs';
export { conservation, hiddenCards } from '../src/engine/index.js';

const LETTERS = { H: 'handsome', O: 'honest', D: 'devoted', C: 'cruel' };
/** 'O8' -> 'honest-8'; several in one string, split on spaces, give a list. */
export const C = (code) => `${LETTERS[code[0]]}-${code.slice(1)}`;
export const L = (codes) => codes.split(' ').filter(Boolean).map(C);

/** A manual game from a fixed deal in short codes: columns 'C3 H1 H3 O8' (end card last), row in dealt order. */
export function game(columns, row, extras) {
  return startGame({ seed: 'fixed', manualSeats: [0], extras, deal: { columns: columns.map(L), row: L(row) } });
}

/**
 * A fixed deal with only some cards placed: the rest of the deck fills the '?' places in deck order.
 * columns: 4 strings such as '? ? H3 O8'; row: the cards that must be hers.
 */
export function gameWith(columns, extras, numbers = 8) {
  const cols = columns.map((c) => c.split(' ').map((x) => (x === '?' ? null : C(x))));
  const named = new Set(cols.flat().filter(Boolean));
  return (row) => {
    const mine = L(row);
    const free = fullDeck(numbers).filter((c) => !named.has(c) && !mine.includes(c));
    const filled = cols.map((c) => c.map((x) => x || free.shift()));
    return startGame({ seed: 'fixed', manualSeats: [0], extras, deal: { columns: filled, row: [...mine, ...free] } });
  };
}

/** Applies actions in turn; a string is a card to play ('O8'). Returns all the events. */
export function play(state, ...actions) {
  return actions.flatMap((a) => applyAction(state, typeof a === 'string' ? { type: 'play', card: C(a) } : a));
}

/** A random legal action; `turnUps` false leaves proved cards alone, and a game is never finished early. */
export function randomAction(state, rng, { turnUps = true } = {}) {
  const list = getValidActions(state).filter((a) => a.type !== 'finish' && (turnUps || a.type !== 'turn-up'));
  return rngPick(rng, list);
}

/** Every setup worth testing: the plain games and all sixteen missions, some with help and autoProve. */
export const SETUPS = [
  { mode: 'plain', target: 4 }, { mode: 'plain', target: 3, endCardsOnly: true }, { mode: 'plain', target: 5, autoProve: true },
  { mode: 'plain', endCardsOnly: true, autoProve: true },
  ...Array.from({ length: 16 }, (_, i) => ({ mode: 'mission', mission: i + 1, help: (i % 5) * 2, autoProve: i % 3 === 2 })),
];
