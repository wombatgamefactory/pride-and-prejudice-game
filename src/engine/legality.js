// legality.js - what may be done now, and why something may not, in the player's words.
// Everything here reads a VIEW, never the state, so a list or a refusal cannot give a hidden suit away (R13.3, R13.4).
//
// The actions:
//   { type: 'help', slot }            choose one of her cards to turn up (phase help)
//   { type: 'lead', who }             'you' | 'mrs' (phase lead)
//   { type: 'link', from, to }        from = column 0..3 or 'jane', to = column 0..3
//   { type: 'jane', from }            give a column's end card to Jane
//   { type: 'no-move' }               only when she leads: her card is turned up
//   { type: 'play', card }            an available card
//   { type: 'turn-up', slot }         a proved card; any phase before the end
//   { type: 'finish' }                once a mission is decided

import { SUIT_NAMES } from './rules.js';
import { cardSuit } from './cards.js';

/** The slots of `view` that are still face down. */
export function faceDownSlots(view) {
  return [...view.row.filter((s) => !s.played && !s.card), ...view.columns.flat().filter((s) => !s.card)];
}

/** How many of a number's four cards are face up somewhere: the deck holds four, so the rest are face down. */
export const seenOf = (view, number) => 4 - faceDownSlots(view).filter((s) => s.number === number).length;

/** R10.1: the face-down slots that are proved: the other three cards of the number are face up. */
export function provedSlots(view) {
  return faceDownSlots(view).filter((s) => seenOf(view, s.number) === 3).map((s) => s.slot);
}

const COUNT = ['none', 'one', 'two', 'three'];
const article = (word) => (/^[aeiou8]|^hon/i.test(word) ? 'an' : 'a');

const endOf = (view, column) => (view.columns[column] || []).at(-1) || null;
const sourceOf = (view, from) => view.available.find((a) => a.from === from) || null;
const slotIn = (view, id) => view.row.find((s) => s.slot === id) || view.columns.flat().find((s) => s.slot === id) || null;

/** The cards of your hand you may play now (R4.2, R6.5). */
export function playable(view) {
  if (view.phase === 'move' && view.leader === 'you') return view.hand;
  if (view.phase !== 'play') return [];
  if (view.leader === 'you') return view.hand;
  const led = cardSuit(view.trick.plays[0].card);
  const same = view.hand.filter((c) => cardSuit(c) === led);
  return same.length ? same : view.hand;
}

/** The moves open now (R5): links first, then Jane. */
function moves(view) {
  const out = [];
  for (const a of view.available) {
    view.columns.forEach((_, to) => {
      const end = endOf(view, to);
      if (to !== a.from && end && end.number === a.number + 1) out.push({ type: 'link', from: a.from, to });
    });
  }
  if (view.jane.inPlay && !view.jane.card) {
    for (const a of view.available) out.push({ type: 'jane', from: a.from });
  }
  return out;
}

/** Every legal action. The first always carries the game on; turn-ups and finish come last. */
export function legalActions(view) {
  if (view.toAct !== view.seat || view.phase === 'over') return [];
  const out = [];
  if (view.phase === 'help') for (const s of view.row) { if (!s.card && !s.played) out.push({ type: 'help', slot: s.slot }); }
  if (view.phase === 'lead') out.push({ type: 'lead', who: 'you' }, { type: 'lead', who: 'mrs' });
  if (view.phase === 'move' && view.leader === 'mrs') out.push({ type: 'no-move' });
  for (const card of playable(view)) out.push({ type: 'play', card });
  if (view.phase === 'move') out.push(...moves(view));
  for (const slot of view.proved) out.push({ type: 'turn-up', slot });
  if (view.mission && view.mission.decided) out.push({ type: 'finish' });
  return out;
}

const WAIT = {
  help: 'First choose which of Mrs Bennet\'s cards to turn up.',
  lead: 'First choose who leads: you or Mrs Bennet.',
  over: 'The game is over.',
};

/** Why `card` may not be played now, or null. A card you can't see gets the same words as one that isn't there. */
export function playBlockReason(view, card) {
  if (WAIT[view.phase]) return WAIT[view.phase];
  if (!view.hand.includes(card)) {
    if (view.won.includes(card) || view.lost.includes(card)) return 'That card has already been played.';
    if (view.columns.flat().some((s) => s.card === card)) return 'That card has another card on top of it.';
    return 'That is not one of your available cards.';
  }
  if (view.phase === 'move' && view.leader === 'mrs') return 'Mrs Bennet leads. Make your move, or choose "No move: turn her card up".';
  if (!playable(view).includes(card)) {
    const led = SUIT_NAMES[cardSuit(view.trick.plays[0].card)];
    return `Follow suit: Mrs Bennet led ${article(led)} ${led} card, and you have one you can play.`;
  }
  return null;
}

function moveBlockReason(view, action) {
  if (WAIT[view.phase]) return WAIT[view.phase];
  if (view.phase === 'play') return view.moved ? 'You have already moved a card in this trick.' : 'It is too late to move: Mrs Bennet\'s card is up. Play a card.';
  const a = sourceOf(view, action.from);
  if (action.type === 'jane') {
    if (!view.jane.inPlay) return 'Jane is not in play in this mission.';
    if (view.jane.card) return 'Jane is already holding a card.';
    return a ? null : 'There is no card there to give to Jane.';
  }
  if (!a) return 'There is no card there to move.';
  if (!Number.isInteger(action.to) || !view.columns[action.to]) return 'A card can only be linked onto a column.';
  if (action.to === action.from) return 'That card is already at the end of that column.';
  const end = endOf(view, action.to);
  if (!end) return 'Nothing can be moved into an empty column.';
  if (end.number === a.number + 1) return null;
  if (a.number === view.numbers) return `${article(String(a.number)) === 'an' ? 'An' : 'A'} ${a.number} can't be linked: there is no higher number.`;
  return `A ${a.number} can only be linked onto ${article(String(a.number + 1))} ${a.number + 1}.`;
}

function turnUpBlockReason(view, slot) {
  if (view.phase === 'over') return WAIT.over;
  const s = slotIn(view, slot);
  if (!s) return 'There is no card there.';
  if (s.played) return 'That card has already been played.';
  if (s.card) return 'That card is already face up.';
  if (view.proved.includes(slot)) return null;
  return `Not proved yet: you have seen ${COUNT[seenOf(view, s.number)]} of the other three ${s.number}s.`; // R10.4
}

function helpBlockReason(view, slot) {
  if (view.phase === 'over') return WAIT.over;
  if (view.phase !== 'help') return 'You have no cards left to choose.';
  const s = view.row.find((x) => x.slot === slot);
  if (!s) return 'Choose one of the cards in Mrs Bennet\'s row.';
  return s.card ? 'That card is already face up. Choose another.' : null;
}

/** Why an action may not be done now, or null. */
export function actionBlockReason(view, action) {
  switch (action && action.type) {
    case 'play': return playBlockReason(view, action.card);
    case 'link':
    case 'jane': return moveBlockReason(view, action);
    case 'turn-up': return turnUpBlockReason(view, action.slot);
    case 'help': return helpBlockReason(view, action.slot);
    case 'no-move':
      if (WAIT[view.phase]) return WAIT[view.phase];
      if (view.phase === 'play') return 'Now play a card.';
      return view.leader === 'mrs' ? null : 'You lead this trick, so just play a card.';
    case 'lead':
      if (view.phase === 'over') return WAIT.over;
      if (view.phase !== 'lead') return 'You choose who leads only after winning a trick.';
      return action.who === 'you' || action.who === 'mrs' ? null : 'Choose you or Mrs Bennet.';
    case 'finish':
      if (view.phase === 'over') return WAIT.over;
      if (!view.mission) return 'The plain game is played to the last trick.';
      return view.mission.decided ? null : 'This mission is not decided yet.';
    default: return 'That is not something you can do in this game.';
  }
}
