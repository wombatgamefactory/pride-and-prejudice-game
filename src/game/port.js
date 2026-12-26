// port.js - everything the browser game kit (src/kit/) needs from this game. The only game file the kit imports.
// It loads with no DOM (Node and the bot Worker). A solo game: one seat; Mrs Bennet is part of the engine.

import * as cfg from '../game-config.js';
import * as E from '../engine/index.js';
import { getBot, botLevels } from '../bots/index.js';
import { builtInTable } from '../ui/assets.js';
import { stats, newGame, noteEvent } from './stats.js';
import { missionState } from './progress.js';
import { boardFromState, buildFrames } from '../ui/board.js';
import { tableHtml, handBoxHtml, sideHtml, scorePadHtml, dealEndPanel, rankTotalHtml, playingOn } from '../ui/components.js';
import { previewCard, previewText, onPreview, onFrame } from '../ui/preview.js';
import { heroHtml, howToPlayHtml, extraFieldsHtml, readExtras, syncExtras, onAction, SUB_LINE, STRIP } from '../ui/landing.js';
import { gameEndText, nextGame, onGameEnd } from '../ui/ending.js';

export const identity = {
  name: cfg.GAME_NAME,
  slug: cfg.GAME_SLUG,
  tagline: cfg.GAME_TAGLINE,
  publishUrl: cfg.PUBLISH_URL,
  rulebookUrl: cfg.RULEBOOK_URL,
  footer: cfg.FOOTER_VERSION,
  playerCounts: cfg.PLAYER_COUNTS,
  maxSeats: cfg.MAX_SEATS,
};

export const names = {
  storeKey: 'pride-and-prejudice-stats-v1',
  archiveKey: 'pride-and-prejudice-bugreports-v1',
  exportPrefix: 'pride-and-prejudice',
  reportIdPrefix: 'pride-and-prejudice',
  analyticsName: 'pride-and-prejudice',
};

/** Setup extras the engine would refuse (not from this game's setup page) fall back to the plain game. */
function startGame(opts) {
  const x = opts && opts.extras;
  if (x === undefined) return E.startGame(opts);
  const autoProve = !!(x && x.autoProve);
  let extras;
  if (x && x.mode === 'mission' && Object.hasOwn(E.MISSIONS, String(x.mission))) {
    extras = { mode: 'mission', mission: x.mission, help: Math.max(0, Math.min(E.MAX_HELP, Math.trunc(Number(x.help) || 0))), autoProve };
  } else {
    const target = Number(x && x.target);
    extras = { mode: 'plain', target: E.TARGETS.includes(target) ? target : E.DEFAULT_TARGET, endCardsOnly: !!(x && x.endCardsOnly), autoProve };
  }
  return E.startGame({ ...opts, extras });
}

export const engine = {
  startGame,
  applyAction: E.applyAction,
  getValidActions: E.getValidActions,
  getPlayBlockReason: E.getPlayBlockReason,
  getActionBlockReason: E.getActionBlockReason,
  viewFor: E.viewFor,
  legalActionsFromView: E.legalActionsFromView,
  describeEvent: E.describeEvent,
  VARIANTS: E.VARIANTS,
  DEFAULT_RULES: E.DEFAULT_RULES,
  rulesCode: E.rulesCode,
  cloneState: E.cloneState,
  CARD_PHASES: ['move', 'play'], // when you lead, a card may be played straight from 'move'
};

export const deal = {
  word: 'hand',
  counter: 'handNo',
  log: 'handLog',
  logKind: 'hand',
  events: { start: 'deal-started', trick: 'trick-won', end: 'deal-ended', gameEnd: 'game-over' },
};

export const bots = { getBot, botLevels };

export const art = {
  builtIn: () => builtInTable(),
};

export { stats };

/** 'standard' (all face up), 'advanced' (end cards only) or 'm01' to 'm16'. */
const modeOf = (state) => (state.mode === 'mission' ? `m${String(state.mission).padStart(2, '0')}` : (state.endCardsOnly ? 'advanced' : 'standard'));

export const analytics = {
  params: ['mode', 'passed', 'tries'],
  startParams: ({ state }) => {
    newGame(state); // the one call the kit makes as each game starts: the stats' count of cards turned up starts here
    return state ? { mode: modeOf(state) } : {};
  },
  gameEnd: ({ state, humanSeats }) => {
    const out = { passed: state.result.won ? 1 : 0 }; // the plain game: was the target reached
    // the try number is the player's own: not sent for a game the bot played (ui.onGameEnd has already counted this one)
    if (state.mode === 'mission' && humanSeats && humanSeats.includes(0)) out.tries = missionState(state.mission).tries;
    return out;
  },
};

export const bugReport = {
  // The player is hidden from too: a report holds only the view, with no seed.
  seatView: true,

  /** One engine event -> one action-log entry. Events carry a card only once it is face up. */
  actionEntry(ev, seatType) {
    noteEvent(ev); // every engine event passes through here: the stats count the automatic turn-ups
    const who = () => seatType(0);
    switch (ev.type) {
      case 'card-turned': return { kind: 'turn-up', slot: ev.slot, number: ev.number, card: ev.card, reason: ev.reason };
      case 'lead-chosen': return { kind: 'lead', who: ev.who, seatType: who() };
      case 'moved': return { kind: ev.kind === 'jane' ? 'give-to-jane' : 'link', card: ev.card, from: ev.from, to: ev.to, seatType: who() };
      case 'no-move': return { kind: 'no-move', auto: !!ev.auto, seatType: who() };
      case 'mrs-played': return { kind: 'mrs-play', slot: ev.slot, card: ev.card, lead: ev.lead };
      case 'card-played': return { kind: 'play', trickNo: ev.trickNo, card: ev.card, from: ev.from, auto: !!ev.auto, seatType: who() };
      case 'trick-won': return { kind: 'trick-won', trickNo: ev.trickNo, winner: ev.winner, card: ev.card };
      case 'letter-opened': return { kind: 'letter', by: ev.by, trickNo: ev.trickNo };
      case 'mission-decided': return { kind: 'mission-decided', result: ev.result, by: ev.by, trickNo: ev.trick };
      case 'game-over': return { kind: 'game-over', won: ev.won, score: ev.score };
      default: return null;
    }
  },
};

// ---- the page shell ----

export const ui = {
  boardFromState: (state, humanSeats) => boardFromState(state, humanSeats),
  buildFrames: (board, events, ctl) => buildFrames(board, events, ctl),
  tableHtml: (vm) => tableHtml(vm),
  handBoxHtml: (vm) => handBoxHtml(vm),
  sideHtml: (vm) => sideHtml(vm),
  scorePadHtml: (vm) => scorePadHtml(vm),
  previewCard: (simState, card) => previewCard(simState, card),
  previewText: (hint) => previewText(hint),
  onPreview: (hint, root) => onPreview(hint, root),
  onFrame: (root, vm) => onFrame(root, vm),
  dealEndPanel: () => dealEndPanel(),
  rankTotalHtml: () => rankTotalHtml(),
  tiebreakText: () => '',
  dealEndLog: () => 'The deal is over.',
  gameEndText: (vm) => gameEndText(vm),
  nextGame: (state, setup) => nextGame(state, setup),
  onGameEnd: (state, info) => onGameEnd(state, info),
  // The kit's view-model holds the live state, which has the hidden suits: replace it, the frame and the flags.
  vmExtra: (vm) => ({
    state: { phase: vm.state.phase, result: vm.state.result, rules: {}, rulesCode: 'std' },
    board: vm.board,
    frame: vm.frame ? { kind: vm.frame.kind } : null,
    ui: { selected: vm.ui.selected, note: vm.ui.note, panels: vm.ui.panels, playOn: playingOn(vm.board, vm.ui.options) },
  }),
};

export const setup = {
  heroHtml: () => heroHtml(),
  subLine: () => SUB_LINE,
  strip: () => STRIP,
  howToPlayHtml: () => howToPlayHtml(),
  extraFieldsHtml: (s) => extraFieldsHtml(s),
  readExtras: (form) => readExtras(form),
  syncExtras: (form) => syncExtras(form),
  onAction: (name, s) => onAction(name, s),
};
