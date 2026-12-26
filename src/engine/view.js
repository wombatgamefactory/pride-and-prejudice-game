// view.js - viewFor(): everything the player may know, and the ONLY thing the page and the bots get.
//
// THE ONE RULE (R13): a face-down card is a slot and a number. Its suit, id and man are never here, in any form.
// Every legality check, refusal and hint in this folder is worked out from this view, so none of them can say more.
//
// Slots are strings: 'row-0' .. 'row-15' in her row, 'col-<column>-<place>' in your columns (place 0 is the furthest
// from you). A row slot never changes; a column place is counted from the top of the column.

import { trumpsWhen } from './rules.js';
import { cardNumber } from './cards.js';
import { MISSIONS, MEN, manOf, menIn, progressLine } from './missions.js';
import { legalActions, provedSlots } from './legality.js';

export const rowSlot = (i) => `row-${i}`;
export const columnSlot = (c, i) => `col-${c}-${i}`;

/** R6.1: the place in her row she leads from, given the row's { number, played } slots; -1 if the row is empty. */
export function herLead(row) {
  let best = -1;
  row.forEach((s, i) => { if (!s.played && (best < 0 || s.number > row[best].number)) best = i; });
  return best;
}

/** R6.3: the place she answers from when you lead `number`: her lowest higher number, else her lowest. */
export function herAnswer(row, number) {
  let higher = -1;
  let lowest = -1;
  row.forEach((s, i) => {
    if (s.played) return;
    if (lowest < 0 || s.number < row[lowest].number) lowest = i;
    if (s.number > number && (higher < 0 || s.number < row[higher].number)) higher = i;
  });
  return higher >= 0 ? higher : lowest;
}

/** The view of the one seat (0). Plain JSON, a fresh copy each call. */
export function viewFor(state, seat = 0) {
  if (seat !== 0) throw new Error(`viewFor needs seat 0, got ${seat}`);
  const m = state.mission;
  const face = (card) => ({ card, man: manOf(m, card) });
  const slot = (id, number, s) => ({ slot: id, number, ...(s.up && s.card ? face(s.card) : { card: null, man: null }) });
  const trickView = (t) => ({ ...t, plays: t.plays.map((p) => ({ by: p.by, ...face(p.card) })) });

  const columns = state.columns.map((col, c) => col.map((s, i) => slot(columnSlot(c, i), cardNumber(s.card), s)));
  const row = state.row.map((s, i) => ({ ...slot(rowSlot(i), s.number, s), played: s.played }));
  const available = columns.map((col, c) => ({ from: c, end: col[col.length - 1] })).filter((x) => x.end)
    .map(({ from, end }) => ({ from, card: end.card, number: end.number, man: end.man }));
  if (state.jane) available.push({ from: 'jane', number: cardNumber(state.jane), ...face(state.jane) });

  const view = {
    kind: 'view',
    seat: 0,
    n: 1,
    rules: {},
    rulesCode: state.rulesCode,
    mode: state.mode,
    target: state.target,
    endCardsOnly: state.endCardsOnly,
    autoProve: state.autoProve,
    numbers: state.numbers,
    handNo: state.handNo,
    phase: state.phase, // 'help' | 'lead' | 'move' | 'play' | 'over'
    toAct: state.toAct,
    leader: state.leader, // 'you' | 'mrs' | null (not chosen yet)
    trickNo: state.trickNo, // tricks finished; the one in play is trickNo + 1
    tricksTotal: state.tricksTotal,
    hand: available.map((a) => a.card), // your available cards, always face up
    available, // the same cards with where each lies: from = column 0..3 or 'jane'
    columns,
    row,
    jane: { inPlay: state.janeInPlay, card: state.jane, man: state.jane ? manOf(m, state.jane) : null },
    letter: { inPlay: state.letterInPlay, open: state.letterOpen, by: state.letterBy, trick: state.letterTrick },
    trumps: trumpsWhen(state.letterOpen),
    moved: state.moved ? { ...state.moved } : null,
    trick: state.trick ? trickView(state.trick) : null,
    tricks: state.tricks.map(trickView),
    won: [...state.won],
    lost: [...state.lost],
    score: scoreOf(state.won),
    tricksWon: state.tricks.filter((t) => t.winner === 'you').length,
    helpLeft: state.helpLeft,
    herNext: null, // the slot she will lead from, when she leads or could: { slot, number, card, man }
    proved: [], // slots you may turn up now
    mission: m === null ? null : {
      number: m,
      title: MISSIONS[m].title,
      aim: MISSIONS[m].aim,
      minimum: MISSIONS[m].minimum,
      // Which named men are in the deck is public; where they are is not. No card ids here on purpose.
      named: Object.entries(menIn(m)).map(([man, card]) => ({ man, name: MEN[man], suit: card.split('-')[0], number: cardNumber(card) })),
      progress: progressLine(m, state.tricks),
      decided: state.decided ? { ...state.decided } : null,
    },
    measures: { ...state.measures },
    handLog: state.handLog.map((h) => ({ ...h, scores: [...h.scores], tricks: h.tricks.map(trickView) })),
    result: state.result ? JSON.parse(JSON.stringify(state.result)) : null,
  };
  view.proved = state.phase === 'over' ? [] : provedSlots(view);
  if (state.phase === 'lead' || (state.phase === 'move' && state.leader === 'mrs')) {
    const { slot: id, number, card, man } = row[herLead(row)];
    view.herNext = { slot: id, number, card, man };
  }
  return view;
}

export const scoreOf = (won) => won.filter((c) => c.startsWith('devoted-')).length - won.filter((c) => c.startsWith('cruel-')).length;

/** The legal actions, from the view alone. */
export const legalActionsFromView = (view) => legalActions(view);
