// text.js - the words the page shows. Pure functions of public data.

import { MEN, SUIT_NAMES, cardName, cardSuit, cardNumber } from '../engine/index.js';

/**
 * Curly apostrophes and quotes, an ellipsis, and no full stop after "Mr" or "Mrs", for anything a player reads.
 * Give it plain text, never markup.
 */
export function curly(s) {
  return String(s)
    .replace(/\b(Mrs?)\./g, '$1')
    .replace(/\.\.\./g, '…')
    .replace(/(^|[\s(])-(?=\d)/g, '$1−') // a true minus sign before a score
    .replace(/(^|[\s([])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s([“])'/g, '$1‘')
    .replace(/'/g, '’');
}

/** A card's number as it is printed: the 6 keeps its dot. */
export const num = (n) => (n === 6 ? '6.' : String(n));

export const an = (n) => (n === 8 ? 'an' : 'a');

/** A score as printed: with a true minus sign. */
export const points = (n) => (n < 0 ? `−${-n}` : String(n));

/** "Mr Bingley (6 of Devoted)" for a face-up card. `mission` is the mission number or null. */
export const nameOf = (card, mission) => cardName(card, mission);

/** The short name that fits on a card's strip: "Darcy", "Fitzwilliam". */
export const shortMan = (man) => MEN[man].split(' ').pop();

const suit = (card) => SUIT_NAMES[cardSuit(card)];

/** The label of a move button, and what it is read out as. `board` is the public table model. */
export function moveWords(board, action) {
  const source = action.from === 'jane' ? board.jane.card : board.columns[action.from].at(-1).card;
  const mission = board.mission ? board.mission.number : null;
  const what = `${nameOf(source, mission)}${action.from === 'jane' ? ', held by Jane' : ` from column ${action.from + 1}`}`;
  if (action.type === 'jane') return { text: '→ Jane', label: `Give ${what} to Jane` };
  return { text: `→ col ${action.to + 1}`, label: `Move ${what} onto the ${cardNumber(source) + 1} in column ${action.to + 1}` };
}

/**
 * The order of play for the trick in hand, with the step we are at. She turns her card up after your move when she
 * leads; when you lead she answers after your card.
 */
export function orderOfPlay(board) {
  const hers = board.leader === 'mrs';
  const steps = board.phase === 'lead'
    ? ['Choose who leads', 'Move (if you like)', 'Play the trick']
    : hers
      ? ['Move (if you like)', 'Her card turns up', 'You play']
      : ['Move (if you like)', 'You play', 'She answers'];
  let now = -1;
  if (board.phase === 'lead') now = 0;
  else if (board.phase === 'move') now = 0;
  else if (board.phase === 'play') now = hers ? 2 : 1;
  if (board.phase === 'help') return { steps: ['Turn up her cards', ...steps], now: 0 };
  return { steps, now };
}

/**
 * The one thing to do next, in one or two sentences.
 * @param {object} board  the public table model
 * @param {{ mine: boolean, watching: boolean }} flags
 */
export function promptText(board, { mine, watching }) {
  if (board.say && !mine) return board.say;
  if (board.phase === 'over') return 'The game is over.';
  if (watching) return 'The bot is playing. You can watch every move.';
  if (!mine) return board.say || '';
  if (board.phase === 'help') return `Turn up ${board.helpLeft} of her cards: choose ${board.helpLeft === 1 ? 'one' : 'them'} in her row. ${board.helpLeft} left to choose.`;
  if (board.phase === 'lead') return 'You won the trick. Who leads the next one?';
  if (board.phase === 'move') {
    if (board.leader === 'mrs') {
      const n = board.herNext ? board.herNext.number : null;
      return `Mrs Bennet leads${n ? `: her ${n} is coming` : ''}. Move one card, or make no move.`;
    }
    return 'You lead. Move one card if you like, then choose the card to play.';
  }
  if (board.phase === 'play') {
    if (board.leader === 'mrs' && board.trick) {
      const led = board.trick.plays[0].card;
      const can = (board.hands && board.hands[0] ? board.hands[0] : []).some((c) => cardSuit(c) === cardSuit(led));
      return `She led the ${cardNumber(led)} of ${suit(led)}. ${can ? `Follow ${suit(led)}: choose a card.` : `You have no ${suit(led)} card to play, so choose any card.`}`;
    }
    return 'Choose the card to play.';
  }
  return '';
}

/** What a mission asks, in one line, with the score it needs as well. */
export const aimText = (mission) => curly(`${mission.aim}${mission.minimum > 0 ? `, and score ${mission.minimum} or more` : ''}`);
