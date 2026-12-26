// actions.js - startGame and applyAction. Both return the events in the order a player should see them (R8).
//
// THE EVENTS CARRY A CARD ONLY FROM THE MOMENT IT IS FACE UP. A face-down card is { slot, number } and nothing more.
//
//   game-started   setup, public
//   deal-started   the table as it is dealt: columns, row (numbers), leader, progress
//   card-turned    a face-down card turns up where it lies; reason 'help' | 'proved' | 'auto-proved' | 'uncovered'
//   lead-chosen    who leads
//   moved          a link or a card given to Jane
//   no-move
//   letter-opened  by 'move' | 'play'
//   mrs-played     her card leaves her row face up, as the lead or the answer
//   card-played    your card
//   trick-won      the judgement
//   trick-filed    both cards go to a pile; the score and the progress line after it
//   mission-decided
//   step           the phase that follows: what the player is asked for now
//   deal-ended, game-over

import { actionBlockReason, playBlockReason, legalActions, provedSlots } from './legality.js';
import { viewFor, herLead, herAnswer, rowSlot, columnSlot, scoreOf } from './view.js';
import { cardSuit, cardNumber, beats } from './cards.js';
import { trumpsWhen } from './rules.js';
import { manOf, menIn, MEN, MISSIONS, decide, progressLine } from './missions.js';
import { dealGame } from './state.js';
import { gameResult } from './scoring.js';

export const getValidActions = (state) => (state.toAct === null ? [] : legalActions(viewFor(state, 0)));
export const getPlayBlockReason = (state, seat, card) => (seat === 0 ? playBlockReason(viewFor(state, 0), card) : (state.phase === 'over' ? 'The game is over.' : 'It is not your turn.'));
export const getActionBlockReason = (state, action) => actionBlockReason(viewFor(state, 0), action);

/**
 * @param {object} opts  { seed, extras, manualSeats, deal }
 *   extras       { mode, mission, target, endCardsOnly, help, autoProve } (R2.3); none = the plain game, target 4
 *   manualSeats  [0]: every step is the player's. [] (the default): a step with one option plays itself (runForced)
 *   deal         { columns: [[card]], row: [card] in dealt order }: a fixed deal, for tests and replays
 */
export function startGame(opts = {}) {
  const { state, help } = dealGame(opts);
  const events = [{
    type: 'game-started', mode: state.mode, mission: state.mission, title: state.mission ? MISSIONS[state.mission].title : null,
    target: state.target, endCardsOnly: state.endCardsOnly, autoProve: state.autoProve, help,
    named: Object.keys(menIn(state.mission)).map((man) => MEN[man]),
  }];
  const v = viewFor(state, 0);
  events.push({
    type: 'deal-started', handNo: 0, columns: v.columns, row: v.row, jane: v.jane, letter: v.letter, trumps: v.trumps,
    leader: 'you', tricksTotal: state.tricksTotal, score: 0, progress: v.mission ? v.mission.progress : null,
  });
  autoProve(state, events);
  const down = state.row.filter((s) => !s.up).length;
  state.helpLeft = Math.min(help, down);
  if (state.helpLeft > 0) { state.phase = 'help'; step(state, events); } else toMove(state, events);
  runForced(state, events);
  refreshHands(state);
  return { state, events };
}

/** Applies one action, then (unless seat 0 is manual) any step with a single option. Mutates `state`; throws a refusal. */
export function applyAction(state, action) {
  const reason = getActionBlockReason(state, action);
  if (reason !== null) throw new Error(reason);
  const events = [];
  act(state, action, events, false);
  runForced(state, events);
  refreshHands(state);
  return events;
}

/**
 * Only a card to play, or "no move" when nothing can be moved, ever happens by itself, and only when it is the one
 * thing the player could do. Turning a card up, choosing help, choosing who leads and finishing never do.
 */
function runForced(state, events) {
  while (state.toAct === 0 && !state.manualSeats.includes(0)) {
    const list = getValidActions(state);
    if (list.length !== 1 || !['play', 'no-move'].includes(list[0].type)) return;
    act(state, list[0], events, true);
  }
}

function refreshHands(state) {
  state.hands = [[...state.columns.filter((c) => c.length).map((c) => c[c.length - 1].card), ...(state.jane ? [state.jane] : [])]];
}

function act(state, action, events, auto) {
  switch (action.type) {
    case 'help':
      state.helpLeft -= 1;
      turnUp(state, action.slot, 'help', events);
      afterHelp(state, events);
      break;
    case 'turn-up':
      state.measures.turnUps += 1;
      turnUp(state, action.slot, 'proved', events);
      if (state.phase === 'help') afterHelp(state, events);
      break;
    case 'lead':
      state.leader = action.who;
      if (action.who === 'mrs') state.measures.letHerLead += 1;
      events.push({ type: 'lead-chosen', seat: 0, who: action.who, trickNo: state.trickNo + 1 });
      toMove(state, events);
      break;
    case 'link':
    case 'jane':
      move(state, action, events);
      break;
    case 'no-move':
      events.push({ type: 'no-move', seat: 0, trickNo: state.trickNo + 1, ...(auto ? { auto: true } : {}) });
      herTurn(state, herLead(state.row), true, events);
      toPlay(state, events);
      break;
    case 'play':
      play(state, action.card, events, auto);
      break;
    case 'finish':
      end(state, events);
      break;
    default: throw new Error(`Unknown action ${action.type}`);
  }
}

// ---------------------------------------------------------------- turning cards up

function slotOf(state, id) {
  const [where, a, b] = id.split('-');
  return where === 'row' ? state.row[Number(a)] : state.columns[Number(a)][Number(b)];
}

function turnUp(state, slot, reason, events) {
  const s = slotOf(state, slot);
  s.up = true;
  // R11.5: never more choices than cards left to choose from.
  if (state.helpLeft > 0) state.helpLeft = Math.min(state.helpLeft, state.row.filter((x) => !x.up).length);
  events.push({ type: 'card-turned', slot, number: cardNumber(s.card), card: s.card, man: manOf(state.mission, s.card), reason, helpLeft: state.helpLeft });
  autoProve(state, events);
}

/** R10.6: with the option on, whatever is proved turns up at once, before anything else happens. */
function autoProve(state, events) {
  if (!state.autoProve) return;
  const [slot] = provedSlots(viewFor(state, 0));
  if (slot) turnUp(state, slot, 'auto-proved', events);
}

function afterHelp(state, events) {
  if (state.helpLeft === 0) toMove(state, events);
}

// ---------------------------------------------------------------- the steps

function step(state, events) {
  const v = viewFor(state, 0);
  events.push({ type: 'step', phase: state.phase, leader: state.leader, trickNo: state.trickNo + 1, helpLeft: state.helpLeft, herNext: v.herNext });
}

function toMove(state, events) {
  state.phase = 'move';
  state.moved = null;
  step(state, events);
}

function toPlay(state, events) {
  state.phase = 'play';
  step(state, events);
}

/** Takes your available card from a column or Jane. Returns what the events say about it. */
function take(state, from) {
  let card;
  let fromSlot = 'jane';
  let emptied = false;
  if (from === 'jane') {
    card = state.jane;
    state.jane = null;
  } else {
    const col = state.columns[from];
    fromSlot = columnSlot(from, col.length - 1);
    card = col.pop().card;
    emptied = col.length === 0;
  }
  return { card, man: manOf(state.mission, card), from, fromSlot, emptied };
}

/** End cards only: the card just uncovered in column `from` turns up (R3.4, R8.1, R8.2). */
function uncover(state, from, events) {
  if (from === 'jane') return;
  const col = state.columns[from];
  if (col.length && !col[col.length - 1].up) turnUp(state, columnSlot(from, col.length - 1), 'uncovered', events);
}

/** R9: the first empty column turns the Letter, once, if it is in play. */
function letter(state, emptied, by, events) {
  if (!emptied || !state.letterInPlay || state.letterOpen) return;
  state.letterOpen = true;
  state.letterBy = by;
  state.letterTrick = by === 'move' ? state.trickNo + 1 : state.trickNo;
  events.push({ type: 'letter-opened', by, trickNo: state.letterTrick, trumps: trumpsWhen(true) });
}

/** Her card at place `i` of her row goes into the trick, face up. */
function herTurn(state, i, lead, events) {
  const s = state.row[i];
  const { card } = s;
  const wasUp = s.up;
  s.up = true;
  s.played = true;
  s.card = null;
  if (lead) { state.trick = { n: state.trickNo + 1, leader: 'mrs', plays: [] }; state.phase = 'play'; }
  state.trick.plays.push({ by: 'mrs', card });
  events.push({ type: 'mrs-played', slot: rowSlot(i), number: s.number, card, man: manOf(state.mission, card), lead, wasUp, trickNo: state.trickNo + 1 });
  autoProve(state, events);
}

function move(state, action, events) {
  const { from } = action;
  const taken = take(state, from);
  const kind = action.type;
  const to = kind === 'jane' ? 'jane' : action.to;
  let toSlot = 'jane';
  if (kind === 'jane') state.jane = taken.card;
  else {
    state.columns[to].push({ card: taken.card, up: true });
    toSlot = columnSlot(to, state.columns[to].length - 1);
  }
  state.measures[kind === 'jane' ? 'janes' : 'links'] += 1;
  state.moved = { kind, from, to, card: taken.card };
  events.push({ type: 'moved', seat: 0, kind, ...taken, to, toSlot, trickNo: state.trickNo + 1 });
  uncover(state, from, events); // R8.1 (2)
  letter(state, taken.emptied, 'move', events); // R8.1 (3), R9.2
  if (state.leader === 'mrs') herTurn(state, herLead(state.row), true, events); // R8.1 (4)
  toPlay(state, events);
}

function play(state, card, events, auto) {
  const { from } = viewFor(state, 0).available.find((a) => a.card === card);
  const lead = state.leader === 'you';
  const taken = take(state, from);
  if (lead) state.trick = { n: state.trickNo + 1, leader: 'you', plays: [] };
  state.trick.plays.push({ by: 'you', card });
  events.push({ type: 'card-played', seat: 0, ...taken, lead, trickNo: state.trickNo + 1, ...(auto ? { auto: true } : {}) });
  if (lead) herTurn(state, herAnswer(state.row, cardNumber(card)), false, events);

  // R7, R8.2 (3): judged with the trumps in force as the cards were played.
  const trumps = trumpsWhen(state.letterOpen);
  const [first, second] = state.trick.plays;
  const best = beats(second.card, first.card, trumps) ? second : first;
  const n = state.trickNo + 1;
  const done = { n, leader: state.leader, ledSuit: cardSuit(first.card), trumps, letterOpen: state.letterOpen, plays: state.trick.plays, winner: best.by, winningCard: best.card, moved: state.moved };
  events.push({
    type: 'trick-won', trickNo: n, handNo: 0, seat: best.by === 'you' ? 0 : null, winner: best.by, card: best.card, man: manOf(state.mission, best.card),
    leader: state.leader, ledSuit: done.ledSuit, trumps, byTrump: cardSuit(best.card) === trumps,
  });

  const cards = state.trick.plays.map((p) => p.card);
  const before = scoreOf(state.won);
  (best.by === 'you' ? state.won : state.lost).push(...cards);
  state.tricks.push(done);
  state.trick = null;
  state.trickNo = n;
  state.moved = null;
  state.measures.tricks += 1;
  const score = scoreOf(state.won);
  events.push({
    type: 'trick-filed', trickNo: n, pile: best.by === 'you' ? 'won' : 'lost', cards, letterOpen: done.letterOpen, change: score - before, score,
    tricksWon: state.tricks.filter((t) => t.winner === 'you').length, progress: state.mission ? progressLine(state.mission, state.tricks) : null,
  });

  uncover(state, from, events); // R8.2 (5): at the end of the trick
  letter(state, taken.emptied, 'play', events); // R8.2 (6), R9.3

  if (state.mission && !state.decided) { // R8.2 (7), R12.46: a result never changes
    const d = decide(state.mission, state.tricks);
    if (d) {
      state.decided = { ...d, trick: n };
      events.push({ type: 'mission-decided', mission: state.mission, ...state.decided });
    }
  }

  if (n === state.tricksTotal) { end(state, events); return; }
  state.leader = best.by === 'you' ? null : 'mrs';
  if (best.by === 'you') { state.phase = 'lead'; step(state, events); } else toMove(state, events);
}

/** The end. Finishing early can leave her led card in state.trick and cards on the table: they stay where they are. */
function end(state, events) {
  state.phase = 'over';
  state.toAct = null;
  state.leader = null;
  state.helpLeft = 0;
  state.moved = null;
  state.measures.hands = 1;
  state.result = gameResult(state);
  const { score, tricksWon } = state.result;
  state.handLog.push({ handNo: 0, scores: [score], score, tricksWon, tricks: state.tricks });
  events.push({ type: 'deal-ended', handNo: 0, scores: [score], score, tricksWon });
  events.push({ type: 'game-over', ...state.result });
}
