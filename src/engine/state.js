// state.js - startGame, the deal and the shape of the state.
//
// The state is plain JSON (no undefined, no classes) and HOLDS THE HIDDEN SUITS. Nothing outside the engine should
// read it: the page and the bots use viewFor() (view.js).
//
//   kind 'game', schema, seed, n (always 1), rules {}, rulesCode 'std', rng, manualSeats
//   mode 'plain'|'mission', mission 1..16|null, target 3|4|5|null, endCardsOnly, autoProve, janeInPlay, letterInPlay
//   numbers 6|8, tricksTotal 12|16, handNo (always 0), handLog, phase, toAct 0|null, leader 'you'|'mrs'|null
//   columns  [[{ card, up }]]      the last card is the end card
//   jane     card|null             always face up
//   row      [{ number, card|null, up, played }]   a slot never moves; card is null once it has been played
//   letterOpen, letterBy 'move'|'play'|null, letterTrick (the trick it turned in)|null
//   moved    this trick's move|null, helpLeft, trickNo (tricks finished)
//   trick    { n, leader, plays: [{ by, card }] }|null, tricks [finished tricks], won [card], lost [card]
//   decided  { result, by, trick }|null, result (at the end), measures
//   hands    [[your available cards]]: a copy of what the columns and Jane say, refreshed after every action (the
//            shared page tests read it). Not a place a card can be.

import { TABLES, TARGETS, DEFAULT_TARGET, MAX_HELP, rulesCode } from './rules.js';
import { makeRng, shuffle } from './rng.js';
import { fullDeck, cardNumber } from './cards.js';
import { MISSIONS } from './missions.js';

/** Reads and checks the setup choices (R2.2, R2.3). In a mission, target and endCardsOnly are ignored. */
export function readSetup(extras) {
  const x = extras && typeof extras === 'object' ? extras : {};
  const mode = x.mode ?? 'plain';
  if (mode !== 'plain' && mode !== 'mission') throw new Error(`mode must be 'plain' or 'mission', got ${mode}`);
  const autoProve = !!x.autoProve;
  if (mode === 'plain') {
    const target = Number(x.target ?? DEFAULT_TARGET);
    if (!TARGETS.includes(target)) throw new Error(`target must be one of ${TARGETS.join(', ')}, got ${x.target}`);
    return { mode, mission: null, target, table: 'normal', jane: true, letter: true, endCardsOnly: !!x.endCardsOnly, help: 0, autoProve };
  }
  const mission = Number(x.mission);
  if (!Object.hasOwn(MISSIONS, String(x.mission))) throw new Error(`mission must be 1 to 16, got ${x.mission}`);
  const help = Number(x.help ?? 0);
  if (!Number.isInteger(help) || help < 0 || help > MAX_HELP) throw new Error(`help must be 0 to ${MAX_HELP}, got ${x.help}`);
  const m = MISSIONS[mission];
  return { mode, mission, target: null, table: m.table, jane: m.jane, letter: m.letter, endCardsOnly: m.endCardsOnly, help, autoProve };
}

function checkDeal(deal, table) {
  const size = (a, k) => Array.isArray(a) && a.length === k;
  if (!deal || !size(deal.columns, table.columns) || !deal.columns.every((c) => size(c, table.depth)) || !size(deal.row, table.row)) {
    throw new Error(`A fixed deal needs ${table.columns} columns of ${table.depth} cards and a row of ${table.row}`);
  }
  const all = [...deal.columns.flat(), ...deal.row];
  if ([...all].sort().join() !== fullDeck(table.numbers).sort().join()) throw new Error('A fixed deal must hold every card of the deck once');
}

/** The dealt state, before any event. actions.js startGame() adds the events and the first phase. */
export function dealGame(opts = {}) {
  const { seed, players = 1, deal = null } = opts;
  if (seed === undefined || seed === null) throw new Error('startGame needs a seed');
  if (players !== 1) throw new Error(`This is a game for one player, got ${players}`);
  if (opts.rules && Object.keys(opts.rules).length) throw new Error(`This game has no rules switches, got ${Object.keys(opts.rules).join(', ')}`);
  const setup = readSetup(opts.extras);
  const table = TABLES[setup.table];
  const rng = makeRng(seed);
  let columns;
  let row;
  if (deal) {
    checkDeal(deal, table);
    columns = deal.columns;
    row = deal.row;
  } else {
    const deck = shuffle(rng, fullDeck(table.numbers)); // R3.1: columns first, then her row
    columns = Array.from({ length: table.columns }, (_, c) => deck.slice(c * table.depth, (c + 1) * table.depth));
    row = deck.slice(table.columns * table.depth);
  }
  const sorted = [...row].sort((a, b) => cardNumber(a) - cardNumber(b)); // R3.2: a stable sort keeps the dealt order
  return {
    help: setup.help, // taken off again by startGame: helpLeft is the live count
    state: {
      kind: 'game',
      schema: 1,
      seed: String(seed),
      n: 1,
      rules: {},
      rulesCode: rulesCode(),
      rng,
      manualSeats: Array.isArray(opts.manualSeats) && opts.manualSeats.includes(0) ? [0] : [],
      mode: setup.mode,
      mission: setup.mission,
      target: setup.target,
      endCardsOnly: setup.endCardsOnly,
      autoProve: setup.autoProve,
      janeInPlay: setup.jane,
      letterInPlay: setup.letter,
      numbers: table.numbers,
      tricksTotal: table.row,
      handNo: 0,
      handLog: [],
      phase: 'move',
      toAct: 0,
      leader: 'you',
      columns: columns.map((col) => col.map((card, i) => ({ card, up: !setup.endCardsOnly || i === col.length - 1 }))), // R3.4
      jane: null,
      row: sorted.map((card) => ({ number: cardNumber(card), card, up: false, played: false })),
      letterOpen: false,
      letterBy: null,
      letterTrick: null,
      moved: null,
      helpLeft: 0,
      trickNo: 0,
      trick: null,
      tricks: [],
      won: [],
      lost: [],
      decided: null,
      result: null,
      measures: { hands: 0, tricks: 0, links: 0, janes: 0, turnUps: 0, letHerLead: 0 },
      hands: [columns.map((col) => col[col.length - 1])],
    },
  };
}

export function cloneState(x) {
  if (Array.isArray(x)) return x.map(cloneState);
  if (x && typeof x === 'object') {
    const out = {};
    for (const k of Object.keys(x)) out[k] = cloneState(x[k]);
    return out;
  }
  return x;
}

/** Every card's place, for tests: { ok, problem } (R14.1, R14.2). */
export function conservation(state) {
  const places = [
    ...state.columns.flatMap((col, c) => col.map((s) => [s.card, `column ${c + 1}`])),
    ...(state.jane ? [[state.jane, 'Jane']] : []),
    ...state.row.filter((s) => !s.played).map((s) => [s.card, 'her row']),
    ...(state.trick ? state.trick.plays.map((p) => [p.card, 'the trick']) : []),
    ...state.won.map((c) => [c, 'won']),
    ...state.lost.map((c) => [c, 'lost']),
  ];
  const deck = new Set(fullDeck(state.numbers));
  const seen = new Map();
  for (const [card, where] of places) {
    if (!deck.has(card)) return { ok: false, problem: `${card} (${where}) is not in the deck` };
    if (seen.has(card)) return { ok: false, problem: `${card} is in ${seen.get(card)} and ${where}` };
    seen.set(card, where);
  }
  if (seen.size !== deck.size) return { ok: false, problem: `${seen.size} cards of ${deck.size} are on the table` };
  if (state.row.some((s) => s.played !== (s.card === null))) return { ok: false, problem: 'a played slot of her row still holds a card' };
  return { ok: true, problem: '' };
}

/** The ids of every face-down card: what no view, event or page may show. For tests. */
export function hiddenCards(state) {
  return [...state.columns.flat(), ...state.row].filter((s) => s.card && !s.up).map((s) => s.card);
}
