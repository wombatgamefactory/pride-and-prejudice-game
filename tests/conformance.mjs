// conformance.mjs - this engine against the original simulator, trick by trick.
//
//   node tests/conformance.mjs                 the sample in tests/fixtures/
//   node tests/conformance.mjs --file=<json>   a larger set made by the same generator
//
// For every trick: the moves offered, the cards offered, her card and its place in her row, the winner, and whether the
// Letter is open during and after the trick. For every game: the score and whether it was won. Plus one complete game
// checked separately by hand-written rules (demo-game.json, score +4).

import { readFileSync } from 'node:fs';
import { startGame, applyAction, getValidActions, viewFor, rowSlot, MISSIONS } from '../src/engine/index.js';
import { suite, conservation, C } from './lib.mjs';

const { check, done } = suite('conformance');
const arg = process.argv.find((a) => a.startsWith('--file='));
const file = arg ? arg.slice(7) : new URL('./fixtures/conformance-sample.json', import.meta.url);
const { games } = JSON.parse(readFileSync(file, 'utf8'));

const SHORT = { handsome: 'H', honest: 'O', devoted: 'D', cruel: 'C' };
const short = (card) => { const [s, n] = card.split('-'); return SHORT[s] + n; };
const from = (x) => (x === 'J' ? 'jane' : Number(x));
const code = (a) => `${a.from === 'jane' ? 'J' : a.from}${a.type === 'jane' ? 'J' : a.to}`;
const extrasOf = (set) => (set.startsWith('m') ? { mode: 'mission', mission: Number(set.slice(1)) } : { mode: 'plain', target: 4, endCardsOnly: set === 'plain-ends' });

/** Replays one recorded game; returns the first difference, or null. */
function replay(g) {
  const cards = g.deal.match(/[HODC]\d/g).map(C);
  const mine = cards.length / 2;
  const depth = mine / 4;
  const deal = { columns: [0, 1, 2, 3].map((c) => cards.slice(c * depth, (c + 1) * depth)), row: cards.slice(mine) };
  const { state } = startGame({ seed: 'conformance', extras: extrasOf(g.set), manualSeats: [0], deal });
  if (state.letterInPlay !== !!g.letter) return 'whether the Letter is in play';
  for (let i = 0; i < g.tricks.length; i++) {
    const [who, moves, move, plays, card, her, place, winner, during, after] = g.tricks[i].split('|');
    const say = (what, a, b) => `trick ${i + 1}, ${what}: here ${a}, there ${b}`;
    if ((state.phase === 'lead') !== (who !== '')) return say('choosing who leads', state.phase, who);
    if (who) applyAction(state, { type: 'lead', who: who === 'h' ? 'mrs' : 'you' });
    const offered = getValidActions(state).filter((a) => a.type === 'link' || a.type === 'jane').map(code).sort().join(',');
    if (offered !== moves) return say('moves', offered, moves);
    const events = [];
    if (move !== '-') events.push(...applyAction(state, move[1] === 'J' ? { type: 'jane', from: from(move[0]) } : { type: 'link', from: from(move[0]), to: from(move[1]) }));
    else if (state.leader === 'mrs') events.push(...applyAction(state, { type: 'no-move' }));
    const cardsNow = getValidActions(state).filter((a) => a.type === 'play').map((a) => short(a.card)).sort().join(',');
    if (cardsNow !== plays) return say('cards', cardsNow, plays);
    events.push(...applyAction(state, { type: 'play', card: C(card) }));
    const hers = events.find((e) => e.type === 'mrs-played');
    if (short(hers.card) !== her || hers.slot !== rowSlot(Number(place))) return say('her card', `${short(hers.card)} at ${hers.slot}`, `${her} at ${place}`);
    const t = state.tricks[i];
    if (t.winner !== (winner === 'y' ? 'you' : 'mrs')) return say('winner', t.winner, winner);
    if (state.letterInPlay && (Number(t.letterOpen) !== Number(during) || Number(state.letterOpen) !== Number(after))) return say('the Letter', `${t.letterOpen} ${state.letterOpen}`, `${during} ${after}`);
    const c = conservation(state);
    if (!c.ok) return say('conservation', c.problem, '');
  }
  if (state.phase !== 'over') return 'the game is not over';
  if (state.result.score !== g.score) return `score: here ${state.result.score}, there ${g.score}`;
  if (state.result.won !== !!g.pass) return `won: here ${state.result.won}, there ${!!g.pass}`;
  return null;
}

const bySet = {};
let tricks = 0;
for (const g of games) {
  const s = (bySet[g.set] ??= { games: 0, bad: 0, first: '', won: 0 });
  let problem;
  try { problem = replay(g); } catch (err) { problem = `threw: ${err.message}`; }
  s.games++;
  s.won += g.pass;
  tricks += g.tricks.length;
  if (problem) { s.bad++; s.first ||= problem; }
}
const sets = ['plain', 'plain-ends', ...Object.keys(MISSIONS).map((n) => `m${n.padStart(2, '0')}`)];
for (const name of sets) {
  const s = bySet[name] || { games: 0, bad: 1, first: 'no games in the file' };
  check(`${name}: ${s.games} games agree`, s.bad === 0, `${s.bad} mismatches; first: ${s.first}`);
}
console.log(`  games on each setting: ${sets.map((n) => `${n} ${bySet[n] ? bySet[n].games : 0}`).join(', ')}`);
console.log(`  ${games.length} games, ${tricks} tricks, ${Object.values(bySet).reduce((a, s) => a + s.bad, 0)} mismatches`);

// ---------- the complete demonstration game ----------
{
  const demo = JSON.parse(readFileSync(new URL('./fixtures/demo-game.json', import.meta.url), 'utf8'));
  const { state } = startGame({ seed: 'demo', manualSeats: [0], deal: { columns: demo.columns.map((c) => c.map(C)), row: demo.row_dealt.map(C) } });
  let problem = '';
  try {
    demo.tricks.forEach((t, i) => {
      const must = (ok, what) => { if (!ok && !problem) problem = `trick ${i + 1}: ${what}`; };
      if (state.phase === 'lead') applyAction(state, { type: 'lead', who: t.leader });
      must(state.leader === t.leader, `leader ${state.leader}`);
      for (const c of t.turn_up || []) {
        const at = state.row.findIndex((s) => s.card === C(c));
        must(viewFor(state, 0).proved.includes(rowSlot(at)), `${c} is not proved`);
        applyAction(state, { type: 'turn-up', slot: rowSlot(at) });
      }
      const events = [];
      if (t.move) events.push(...applyAction(state, 'jane' in t.move ? { type: 'jane', from: t.move.jane } : { type: 'link', from: t.move.link[0], to: t.move.link[1] }));
      else if (state.leader === 'mrs') events.push(...applyAction(state, { type: 'no-move' }));
      events.push(...applyAction(state, { type: 'play', card: C(t.card) }));
      must(events.find((e) => e.type === 'card-played').from === t.play, 'where the card came from');
      must(short(events.find((e) => e.type === 'mrs-played').card) === t.mrs, 'her card');
      must(events.find((e) => e.type === 'trick-won').winner === t.winner, 'the winner');
      const letter = events.find((e) => e.type === 'letter-opened');
      must((letter ? letter.by : null) === t.letter_arrives, 'the Letter');
    });
  } catch (err) { problem ||= `threw: ${err.message}`; }
  check('the demonstration game: every step agrees', problem === '', problem);
  check(`the demonstration game: score ${demo.score}`, state.phase === 'over' && state.result.score === demo.score && state.result.won, JSON.stringify(state.result));
}
done();
