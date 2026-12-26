// medium.js - Medium bot: a stand-in for a sensible person, not a solver. Level id 'medium'.
//
// It looks ONE trick ahead and uses every card it has seen. It reads nothing but its view: a face-down card is only a
// number to it, and possibleSuits() (the player's own counting) says which suits that number could still be. Only one
// card of a trick is ever unknown (hers), so the expected value of a choice is exact: no sampling, no random numbers.
//
// The order of its thinking:
//   1. Turn up a card it can prove (each proved card leaves view.proved, so this can't loop).
//   2. Help after a failure: turn up her highest face-down cards.
//   3. After winning: give her the lead only if that is strictly better than leading.
//   4. Before a trick: move a card only if that is strictly better than not moving.
//   5. Play the card with the best expected value.
// In the plain game a trick is worth the men it wins (Devoted +1, Cruel -1), or half of what you hand her the other
// way. In a mission the same, plus the mission's own test and a rule of thumb or two (see shape()). It never chooses
// "finish": a decided game is played out.

import {
  legalActionsFromView, possibleSuits, answerTo, makeCard, cardSuit, cardNumber, beats, decide,
} from '../engine/index.js';

const worth = (card) => (cardSuit(card) === 'devoted' ? 1 : cardSuit(card) === 'cruel' ? -1 : 0);
const PASSED = 100;
const FAILED = -150; // a little worse than passing is good, so a coin toss with a named man is not taken

// ---------------------------------------------------------------- what a finished trick would be worth

/** What this position is after: the mission's public facts and the played cards. */
function context(view) {
  const m = view.mission;
  const manCard = {};
  if (m) for (const n of m.named) manCard[n.man] = makeCard(n.suit, n.number);
  let run = 0;
  for (const t of view.tricks) run = t.winner === 'you' ? run + 1 : 0;
  return { view, mission: m && !m.decided ? m.number : null, minimum: m ? m.minimum : 0, manCard, run, cache: new Map() };
}

/** The rules of thumb, on top of the score. `mine` is your card, `cards` both, `won` whether you take the trick. */
function shape(ctx, won, mine, cards, letterOpen) {
  const { view, manCard } = ctx;
  const has = (man) => cards.includes(manCard[man]);
  const count = (test) => cards.filter(test).length;
  switch (ctx.mission) {
    case 3: return won && (has('wickham') || has('denny')) ? 3 : 0;
    case 5: return won ? -0.25 - 1.5 * ctx.run : 0;
    case 6: return won ? -1.5 : 0;
    case 8: return won ? -2 * count((c) => worth(c) !== 0) : 0;
    case 9: return won ? -2 * count((c) => worth(c) > 0) : (worth(mine) > 0 ? 1.5 : 0);
    case 10: { // 8 of the 16 tricks is the middle of the range: stay near that pace
      const behind = (view.trickNo + 1) / 2 - view.tricksWon;
      return (won ? (behind > 0 ? 1.5 : -1.5) : 0) + (won && has('fitzwilliam') ? 20 : 0);
    }
    case 11: { // Honest men count only once the Letter is open, so don't spend them before
      const honest = count((c) => cardSuit(c) === 'honest');
      if (!letterOpen) return -2 * honest;
      return won ? 4 * honest : -1.5 * honest;
    }
    case 13: return (won && has('bingley') ? 20 : 0) + (!won && (has('wickham') || has('stone')) ? 4 : 0);
    case 14: return (won && has('gardiner') ? 20 : 0) - (won ? 3 * count((c) => worth(c) < 0) : 0);
    case 15: return won ? 0 : count((c) => cardNumber(c) === 8);
    case 16: return won && has('bingley') ? 20 : 0;
    default: return 0;
  }
}

/** The value to you of a trick: your card `mine` against her card `hers`, led by `leader`. */
function value(ctx, mine, hers, leader, letterOpen) {
  const key = `${mine}|${hers}|${leader}|${letterOpen}`;
  let v = ctx.cache.get(key);
  if (v !== undefined) return v;
  const trumps = letterOpen ? 'honest' : 'handsome';
  const won = leader === 'you' ? !beats(hers, mine, trumps) : beats(mine, hers, trumps);
  v = won ? worth(mine) + worth(hers) : -0.5 * worth(mine);
  if (ctx.mission) {
    const cards = [mine, hers];
    const trick = { winner: won ? 'you' : 'mrs', letterOpen, plays: cards.map((card) => ({ card })) };
    const d = decide(ctx.mission, [...ctx.view.tricks, trick]);
    if (d) v += d.result === 'passed' ? PASSED : FAILED;
    // short of the score the mission also asks for: a Devoted man matters more
    if (won && ctx.view.score < ctx.minimum) v += cards.filter((c) => worth(c) > 0).length;
    v += shape(ctx, won, mine, cards, letterOpen);
  }
  ctx.cache.set(key, v);
  return v;
}

// ---------------------------------------------------------------- looking one trick ahead

const mean = (list, fn) => list.reduce((sum, x) => sum + fn(x), 0) / list.length;

/** What her card at `slot` could be. `taken` is a card already assumed to be elsewhere. */
function hersCould(view, slot, taken) {
  if (slot.card) return [slot.card];
  return possibleSuits(view, slot.number).map((s) => makeCard(s, slot.number)).filter((c) => c !== taken);
}

/** Her lead: the best you can reply with from `cards`, knowing her card. */
function bestReply(ctx, cards, hers, letterOpen) {
  const same = cards.filter((c) => cardSuit(c) === cardSuit(hers));
  let best = -Infinity;
  for (const c of same.length ? same : cards) best = Math.max(best, value(ctx, c, hers, 'mrs', letterOpen));
  return best;
}

/** Your lead: the expected value of leading `mine`. */
function leadValue(ctx, mine, letterOpen, taken) {
  const hers = hersCould(ctx.view, answerTo(ctx.view, cardNumber(mine)), taken);
  return mean(hers, (h) => value(ctx, mine, h, 'you', letterOpen));
}

/** Your available cards after `move` (null: none), and whether it opens the Letter. An uncovered card may be unknown. */
function after(view, move) {
  const columns = view.columns.map((c) => [...c]);
  let jane = view.jane.card;
  let opens = false;
  if (move) {
    let card;
    if (move.from === 'jane') { card = jane; jane = null; } else {
      card = columns[move.from].pop().card;
      opens = columns[move.from].length === 0 && view.letter.inPlay && !view.letter.open;
    }
    if (move.type === 'jane') jane = card; else columns[move.to].push({ card, number: cardNumber(card) });
  }
  const cards = columns.filter((c) => c.length).map((c) => c[c.length - 1]);
  if (jane) cards.push({ card: jane, number: cardNumber(jane) });
  return { cards, opens };
}

/** The expected value of the next trick if `leader` leads it and you make `move` first. */
function moveValue(ctx, leader, move) {
  const { view } = ctx;
  const { cards, opens } = after(view, move);
  if (!cards.length) return 0;
  const open = view.letter.open || opens;
  const hidden = cards.find((c) => !c.card);
  const could = hidden ? hersCould(view, hidden) : [null];
  const v = mean(could, (uncovered) => {
    const known = cards.map((c) => c.card || uncovered);
    if (leader === 'you') return Math.max(...known.map((c) => leadValue(ctx, c, open, uncovered)));
    return mean(hersCould(view, view.herNext, uncovered), (h) => bestReply(ctx, known, h, open));
  });
  return v + (opens && ctx.mission === 11 ? 5 : 0);
}

/** The best move (null: none) before a trick `leader` leads. A move must be strictly better than none. */
function bestMove(ctx, leader) {
  const { view } = ctx;
  const moves = legalActionsFromView({ ...view, phase: 'move', leader })
    .filter((a) => a.type === 'link' || a.type === 'jane');
  let best = { move: null, v: moveValue(ctx, leader, null) };
  for (const move of moves) {
    const v = moveValue(ctx, leader, move);
    if (v > best.v + 1e-9) best = { move, v };
  }
  return best;
}

function bestPlay(ctx, legal) {
  const { view } = ctx;
  const plays = legal.filter((a) => a.type === 'play');
  // Mission 11: playing the last card of a column turns the Letter.
  const bonus = (card) => (ctx.mission === 11 && view.letter.inPlay && !view.letter.open
    && view.available.some((a) => a.card === card && a.from !== 'jane' && view.columns[a.from].length === 1) ? 3 : 0);
  let best = null;
  let top = -Infinity;
  for (const a of plays) {
    const v = bonus(a.card) + (view.leader === 'you'
      ? leadValue(ctx, a.card, view.letter.open)
      : value(ctx, a.card, view.trick.plays[0].card, 'mrs', view.letter.open));
    if (v > top) { top = v; best = a; }
  }
  return best;
}

export function chooseMedium(view) {
  const legal = legalActionsFromView(view);
  if (view.proved.length) return { type: 'turn-up', slot: view.proved[0] };
  if (view.phase === 'help') {
    const number = (a) => view.row.find((s) => s.slot === a.slot).number;
    return legal.reduce((best, a) => (number(a) > number(best) ? a : best));
  }
  const ctx = context(view);
  if (view.phase === 'lead') {
    const mine = bestMove(ctx, 'you').v;
    return { type: 'lead', who: bestMove(ctx, 'mrs').v > mine + 1e-9 ? 'mrs' : 'you' };
  }
  if (view.phase === 'move') {
    const { move } = bestMove(ctx, view.leader);
    if (move) return move;
    if (view.leader === 'mrs') return { type: 'no-move' };
  }
  return bestPlay(ctx, legal);
}

export const mediumBot = {
  id: 'medium',
  label: 'Medium',
  chooseAction(view) {
    return chooseMedium(view);
  },
};
