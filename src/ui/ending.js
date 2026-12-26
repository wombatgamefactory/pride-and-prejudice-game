// ending.js - the words at the end of a game, what comes next, and the story's progress.

import { MISSIONS, MISSION_COUNT } from '../engine/index.js';
import * as progress from '../game/progress.js';
import { aimText, curly, points } from './text.js';

/** ui.gameEndText: the frame's kicker, headline and sentence. `vm.state` holds the result; the board, the progress line. */
export function gameEndText(vm) {
  const r = vm.state && vm.state.result;
  if (!r) return {};
  if (r.mode !== 'mission') {
    const table = r.endCardsOnly ? ', with end cards only' : '';
    return {
      kicker: 'The last dance is over',
      headline: r.won ? 'You win' : 'You lose',
      line: `You scored ${points(r.score)} against a target of ${r.target}${table}.`,
      won: r.won,
    };
  }
  const m = MISSIONS[r.mission];
  const human = !vm.humanSeats || vm.humanSeats.length > 0;
  let line;
  if (r.won) {
    line = `${aimText(m)}: done. Your score was ${points(r.score)}.`;
  } else if (r.failedBy === 'score') {
    line = r.finishedEarly
      ? `You can no longer reach a score of ${r.minimum}. Your score was ${points(r.score)}.`
      : `You needed a score of ${r.minimum} or more, and yours was ${points(r.score)}.`;
  } else {
    const progressLine = vm.board && vm.board.mission ? ` ${curly(vm.board.mission.progress || '')}.` : '';
    line = `The aim was: ${curly(m.aim)}.${progressLine} Your score was ${points(r.score)}.`;
  }
  if (!r.won && human) {
    const help = progress.helpFor(r.mission);
    if (help) line += ` Next try, you may turn up ${help} of her cards first.`;
  }
  if (r.won && r.mission === MISSION_COUNT) line += ' That was the last mission.';
  return {
    kicker: `Mission ${r.mission}: ${curly(m.title)}`,
    headline: r.won ? (r.mission === MISSION_COUNT ? 'The story is complete' : 'Mission passed') : 'Mission failed',
    line,
    won: r.won,
  };
}

/** ui.nextGame: "Next mission" or "Try again" for a mission a person played; null keeps "Play again". */
export function nextGame(state, setup) {
  const r = state.result;
  if (!r || r.mode !== 'mission') return null;
  if (setup && setup.seats && setup.seats[0] && setup.seats[0].type !== 'human') return null; // watched: nothing moves on
  const extras = { ...((setup && setup.extras) || {}), mode: 'mission' };
  if (!r.won) return { label: 'Try again', extras: { ...extras, mission: r.mission, help: progress.helpFor(r.mission) } };
  if (r.mission >= MISSION_COUNT) return null;
  return { label: 'Next mission', extras: { ...extras, mission: r.mission + 1, help: progress.helpFor(r.mission + 1) } };
}

/** ui.onGameEnd: only a person's finished game changes the story. */
export function onGameEnd(state, { human, extras } = {}) {
  const r = state && state.result;
  if (!human || !r || r.mode !== 'mission') return;
  progress.recordMission(r.mission, r.won);
  progress.setLast({ mode: 'mission', mission: r.mission, autoProve: !!(extras && extras.autoProve) });
}
