// scoring.js - the result of a finished game, in the shape the shared page expects plus this game's own fields.

import { scoreOf } from './view.js';
import { MISSIONS, passes } from './missions.js';

/**
 * winners is [0] when you win and [] when you don't: Mrs Bennet is not a seat.
 * A mission finished early keeps the result it was decided with (R12.46, R12.47).
 */
export function gameResult(state) {
  const score = scoreOf(state.won);
  const count = (suit) => state.won.filter((c) => c.startsWith(`${suit}-`)).length;
  const minimum = state.mission ? MISSIONS[state.mission].minimum : 0;
  const complete = state.tricks.length === state.tricksTotal;
  const won = state.mission ? (complete ? passes(state.mission, state.tricks) : state.decided.result === 'passed') : score >= state.target;
  return {
    won,
    winners: won ? [0] : [],
    shared: false,
    tiebreakUsed: false,
    totals: [score],
    ranking: [{ seat: 0, total: score, rank: 1 }],
    winningScore: score, // the player's score, won or lost
    margin: 0,
    hands: 1,
    tricks: state.tricks.length,
    mode: state.mode,
    mission: state.mission,
    target: state.target,
    endCardsOnly: state.endCardsOnly,
    minimum,
    score,
    devoted: count('devoted'),
    cruel: count('cruel'),
    tricksWon: state.tricks.filter((t) => t.winner === 'you').length,
    failedBy: state.decided && !won ? state.decided.by : null, // 'aim' | 'score' for a failed mission
    decidedAtTrick: state.decided ? state.decided.trick : null,
    finishedEarly: !complete,
  };
}
