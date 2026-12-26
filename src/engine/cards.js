// cards.js - card ids, names and picture ids. A card id is '<suit>-<number>', e.g. 'devoted-6'.
// An id says everything about a card, so it may leave the engine only once the card is face up.

import { SUITS, SUIT_NAMES } from './rules.js';
import { manOf, MEN } from './missions.js';

export const makeCard = (suit, number) => `${suit}-${number}`;
export const cardSuit = (card) => card.slice(0, card.indexOf('-'));
export const cardNumber = (card) => Number(card.slice(card.indexOf('-') + 1));

export function fullDeck(numbers = 8) {
  const out = [];
  for (const s of SUITS) for (let n = 1; n <= numbers; n++) out.push(makeCard(s, n));
  return out;
}

/** '6 of Devoted', or 'Mr Bingley (6 of Devoted)' when that man is in this mission's deck. Face-up cards only. */
export function cardName(card, mission = null) {
  const plain = `${cardNumber(card)} of ${SUIT_NAMES[cardSuit(card)]}`;
  const man = manOf(mission, card);
  return man ? `${MEN[man]} (${plain})` : plain;
}

/** The picture id of a face-up card: 'face-devoted-6', or the named man's picture in a mission that has him. */
export function cardFace(card, mission = null) {
  const man = manOf(mission, card);
  if (!man) return `face-${card}`;
  return man === 'darcy' || man === 'wickham' ? `named-${man}-${cardSuit(card)}` : `named-${man}`; // these two change suit
}

/** The picture id of a face-down card: its number and nothing else. */
export const backFace = (number) => `back-${number}`;

/** Who wins a trick: true if `follow` beats `lead` (R7.1). */
export function beats(follow, lead, trumps) {
  const f = cardSuit(follow);
  if (f === cardSuit(lead)) return cardNumber(follow) > cardNumber(lead);
  return f === trumps;
}
