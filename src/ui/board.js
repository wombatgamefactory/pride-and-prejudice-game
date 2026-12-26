// board.js - the table model and the frames that show one action. Only what the player may know: the engine's view and
// its events (which carry a card only from the moment it is face up). The state's hidden suits are never read here.

import { viewFor, describeEvent, cardSuit } from '../engine/index.js';
import { curly } from './text.js';

const copy = (x) => JSON.parse(JSON.stringify(x));

export function boardFromState(state, humanSeats = []) {
  const v = viewFor(state, 0);
  return copy({
    phase: v.phase, leader: v.leader, trickNo: v.trickNo, tricksTotal: v.tricksTotal,
    mode: v.mode, target: v.target, endCardsOnly: v.endCardsOnly, autoProve: v.autoProve,
    score: v.score, tricksWon: v.tricksWon, columns: v.columns, row: v.row, jane: v.jane, letter: v.letter, trumps: v.trumps,
    trick: v.trick, lastTrick: v.tricks.length ? v.tricks[v.tricks.length - 1] : null, herNext: v.herNext, mission: v.mission,
    won: v.won, lost: v.lost, helpLeft: v.helpLeft,
    // mission 11's second Honest pile: the Honest men won in tricks played with the Letter open
    sinceLetter: v.tricks.filter((t) => t.letterOpen && t.winner === 'you').flatMap((t) => t.plays.map((p) => p.card)).filter((c) => cardSuit(c) === 'honest'),
    hands: [humanSeats.includes(0) ? v.hand : null],
  });
}

/** Without the marks a frame carries only while it is on screen. */
const bare = (b) => {
  const { fx, say, judged, ...rest } = b;
  return rest;
};
export const sameBoard = (a, b) => JSON.stringify(bare(a)) === JSON.stringify(bare(b));

/** How long each beat stays at Normal speed, in ms. */
const HOLD = { 'card-turned': 260, moved: 240, 'letter-opened': 700, 'mrs-played': 480, 'card-played': 260, 'trick-won': 950, 'mission-decided': 200 };

/** The end cards you can see, then Jane's: the hand of a board in mid-replay. */
function handOf(b) {
  return [...b.columns.filter((c) => c.length).map((c) => c[c.length - 1].card).filter(Boolean), ...(b.jane.card ? [b.jane.card] : [])];
}

function slotIn(b, id) {
  const [where, a, i] = id.split('-');
  return where === 'row' ? b.row[Number(a)] : b.columns[Number(a)][Number(i)];
}

/** One event applied to the board being replayed. Returns the thing that has just appeared, or null. */
function step(b, ev) {
  switch (ev.type) {
    case 'card-turned': {
      const s = slotIn(b, ev.slot);
      if (s) Object.assign(s, { card: ev.card, man: ev.man });
      if (ev.reason === 'help') b.helpLeft = ev.helpLeft;
      return ev.slot;
    }
    case 'lead-chosen':
      b.leader = ev.who;
      return null;
    case 'moved': {
      if (ev.from === 'jane') Object.assign(b.jane, { card: null, man: null });
      else b.columns[ev.from].pop();
      if (ev.to === 'jane') Object.assign(b.jane, { card: ev.card, man: ev.man });
      else b.columns[ev.to].push({ slot: ev.toSlot, number: Number(ev.card.split('-')[1]), card: ev.card, man: ev.man });
      return ev.toSlot;
    }
    case 'letter-opened':
      Object.assign(b.letter, { open: true, by: ev.by, trick: ev.trickNo });
      b.trumps = ev.trumps;
      return 'letter';
    case 'mrs-played': {
      const s = slotIn(b, ev.slot);
      if (s) Object.assign(s, { card: null, man: null, played: true });
      if (ev.lead || !b.trick) {
        b.trick = { leader: ev.lead ? 'mrs' : 'you', plays: [] };
        if (ev.lead) b.leader = 'mrs';
      }
      b.trick.plays.push({ by: 'mrs', card: ev.card, man: ev.man });
      b.herNext = null;
      return 'trick-mrs';
    }
    case 'card-played': {
      if (ev.from === 'jane') Object.assign(b.jane, { card: null, man: null });
      else b.columns[ev.from].pop();
      if (ev.lead) b.trick = { leader: 'you', plays: [] };
      if (b.trick) b.trick.plays.push({ by: 'you', card: ev.card, man: ev.man });
      b.herNext = null;
      return 'trick-you';
    }
    case 'trick-won':
      b.judged = ev.winner;
      return 'judged';
    case 'trick-filed': {
      b.lastTrick = { ...(b.trick || { plays: [] }), winner: ev.pile === 'won' ? 'you' : 'mrs' };
      b.trick = null;
      delete b.judged;
      (ev.pile === 'won' ? b.won : b.lost).push(...ev.cards);
      if (ev.pile === 'won' && ev.letterOpen) b.sinceLetter.push(...ev.cards.filter((c) => cardSuit(c) === 'honest'));
      Object.assign(b, { score: ev.score, tricksWon: ev.tricksWon, trickNo: ev.trickNo });
      if (b.mission) b.mission.progress = ev.progress;
      return null;
    }
    default:
      return null;
  }
}

/** `ctl` is the controller: its state is only ever passed to viewFor (inside boardFromState). */
export function buildFrames(board, events, ctl) {
  const after = boardFromState(ctl.state, ctl.humanSeats);
  const now = copy(bare(board));
  const frames = [];
  let said = '';
  for (const ev of events) {
    const line = describeEvent(ev, ctl.names);
    const text = line ? curly(line) : '';
    const fx = step(now, ev);
    const hold = HOLD[ev.type] || 0;
    now.hands = [ctl.humanSeats.includes(0) ? handOf(now) : null];
    if (text) said = text;
    const frame = { board: hold ? { ...copy(now), fx, say: said } : after, hold, kind: ev.type };
    if (text) Object.assign(frame, { log: text, logKind: ev.type === 'game-over' || ev.type === 'deal-started' ? 'hand' : 'info' });
    if (hold || text) frames.push(frame);
  }
  frames.push({ board: after, hold: 0, kind: 'table' });
  return frames;
}
