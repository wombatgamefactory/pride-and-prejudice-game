// hints.js - what the page's hints may say, worked out from the view alone (R13.5, R13.6).
// A hint gives the NUMBER she will play. It says who wins only if every suit her card could still be gives that winner.

import { SUITS } from './rules.js';
import { cardSuit, cardNumber, makeCard, beats } from './cards.js';
import { herAnswer } from './view.js';
import { playBlockReason } from './legality.js';

/** The suits a face-down card of `number` could be: those not face up anywhere the player can see. */
export function possibleSuits(view, number) {
  const up = new Set([
    ...view.won, ...view.lost, ...view.hand,
    ...[...view.columns.flat(), ...view.row].filter((s) => s.card).map((s) => s.card),
    ...(view.trick ? view.trick.plays.map((p) => p.card) : []),
  ]);
  return SUITS.filter((s) => !up.has(makeCard(s, number)));
}

/** The card in her row she will answer with if you lead `number`: { slot, number, card, man }, card null if face down. */
export function answerTo(view, number) {
  const { slot, number: hers, card, man } = view.row[herAnswer(view.row, number)];
  return { slot, number: hers, card, man };
}

/**
 * The hint for one of your available cards, or null if it can't be played now.
 * @returns {{ card, lead: boolean, her: { slot?, number, card }, winner: 'you'|'mrs'|null } | null}
 *   lead: you are leading; her: the card she plays (card null while it is face down); winner null = can't be known
 */
export function hintFor(view, card) {
  if (playBlockReason(view, card) !== null) return null;
  if (view.leader === 'mrs') {
    const led = view.trick.plays[0].card;
    return { card, lead: false, her: { number: cardNumber(led), card: led }, winner: beats(card, led, view.trumps) ? 'you' : 'mrs' };
  }
  const { slot, number, card: seen } = answerTo(view, cardNumber(card));
  const suits = seen ? [cardSuit(seen)] : possibleSuits(view, number);
  const results = new Set(suits.map((s) => (beats(makeCard(s, number), card, view.trumps) ? 'mrs' : 'you')));
  return { card, lead: true, her: { slot, number, card: seen }, winner: results.size === 1 ? [...results][0] : null };
}

/** The hint in words. */
export function hintText(hint) {
  if (!hint) return '';
  const who = { you: 'You win the trick.', mrs: 'Mrs Bennet wins the trick.' }[hint.winner];
  if (!hint.lead) return who;
  return `Mrs Bennet will answer with ${hint.her.number === 8 ? 'an' : 'a'} ${hint.her.number}. ${who || 'Who wins depends on that card\'s suit.'}`;
}
