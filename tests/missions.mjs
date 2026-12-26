// missions.mjs - the sixteen missions: settings, named men, each one passed, failed and decided early.
//   node tests/missions.mjs
//
// 1. Hand-written piles of finished tricks against decide() and passes() (R12.7 to R12.45).
// 2. Whole random games: a result called early must be right however the rest of the cards fall, and never changes.
// 3. Real games for the two rulings: mission 11's letter trick (R12.24) and mission 16 in one trick (R12.25).
// 4. Finishing early (R12.47).

import { startGame, applyAction, getValidActions, getActionBlockReason, viewFor, MISSIONS, MEN, menIn, manOf, decide, passes, progressLine, fullDeck, cardSuit, makeRng, rngInt, shuffle, cloneState } from '../src/engine/index.js';
import { suite, same, C, L, randomAction } from './lib.mjs';

const { check, done } = suite('missions');

// ---------- settings and named men ----------
const SET = { // number: table, Jane, Letter, end cards only, minimum (R12.7 to R12.22)
  1: 'small - - - 0', 2: 'small - - - 0', 3: 'small J - - 1', 4: 'normal J - - 1', 5: 'normal J - - 1', 6: 'normal J - - 1', 7: 'normal J - E 1', 8: 'normal J - - 0',
  9: 'normal - - - 0', 10: 'normal - - - 1', 11: 'normal J L - 1', 12: 'normal - L - 2', 13: 'normal J L E 1', 14: 'normal J L - 1', 15: 'normal J L - 1', 16: 'normal J L - 1',
};
const MEN_AT = { // R12.4
  1: 'bingley D6', 2: 'bingley D6', 3: 'bingley D6 wickham H1 denny H3', 4: 'bingley D6 wickham H1 denny H3 darcy C8',
  7: 'bingley D6 wickham H1 denny H3 darcy C8 collins D5', 10: 'bingley D6 wickham H1 denny H3 darcy C8 collins D5 fitzwilliam O4',
  11: 'bingley D6 wickham C1 denny H3 darcy O8 collins D5 fitzwilliam O4', 13: 'bingley D6 wickham C1 denny H3 darcy O8 collins D5 fitzwilliam O4 stone C4',
  14: 'bingley D6 wickham C1 denny H3 darcy O8 collins D5 fitzwilliam O4 stone C4 gardiner O5', 16: 'bingley D6 wickham C1 denny H3 darcy D8 collins D5 fitzwilliam O4 stone C4 gardiner O5',
};
for (let n = 1; n <= 16; n++) {
  const m = MISSIONS[n];
  check(`mission ${n}: table, Jane, Letter, end cards and minimum`, `${m.table} ${m.jane ? 'J' : '-'} ${m.letter ? 'L' : '-'} ${m.endCardsOnly ? 'E' : '-'} ${m.minimum}` === SET[n]);
  const words = MEN_AT[Math.max(...Object.keys(MEN_AT).map(Number).filter((k) => k <= n))].split(' ');
  const want = Object.fromEntries(words.filter((_, i) => i % 2 === 0).map((man, i) => [man, C(words[i * 2 + 1])]));
  check(`R12.4: mission ${n}: the named men and their cards`, same(Object.entries(menIn(n)).sort(), Object.entries(want).sort()));
  const v = viewFor(startGame({ seed: n, extras: { mode: 'mission', mission: n } }).state, 0);
  check(`mission ${n}: the view says the same`, v.jane.inPlay === m.jane && v.letter.inPlay === m.letter && v.endCardsOnly === m.endCardsOnly && v.mission.title === m.title && v.mission.minimum === m.minimum && v.mission.named.length === words.length / 2);
}
check('R12.4: a man who changes suit leaves his old place to a stranger', manOf(11, C('C8')) === null && manOf(11, C('H1')) === null && manOf(16, C('O8')) === null && manOf(null, C('D6')) === null && MEN.darcy === 'Mr Darcy');

// ---------- 1. hand-written piles ----------
/** 'y D6 H1, h C8 O2, y* O3 O4': who won each trick and its two cards; * = played with the Letter open. */
const tricksOf = (text) => text.split(', ').filter(Boolean).map((t) => {
  const [who, a, b] = t.split(' ');
  return { winner: who[0] === 'y' ? 'you' : 'mrs', letterOpen: who.includes('*'), plays: [{ by: 'you', card: C(a) }, { by: 'mrs', card: C(b) }] };
});
const deckOf = (n) => (MISSIONS[n].table === 'small' ? 6 : 8);
/** The rest of the deck, all won or all lost. */
function rest(n, tricks, winner) {
  const used = new Set(tricks.flatMap((t) => t.plays.map((p) => p.card)));
  const free = fullDeck(deckOf(n)).filter((c) => !used.has(c));
  const out = [...tricks];
  for (let i = 0; i < free.length; i += 2) out.push({ winner, letterOpen: true, plays: [{ by: 'you', card: free[i] }, { by: 'mrs', card: free[i + 1] }] });
  return out;
}
const NO_CRUEL6 = 'h C1 C2, h C3 C4, h C5 C6'; // every Cruel man lost, small table
const NO_CRUEL = 'h C1 C2, h C3 C4, h C5 C6, h C7 C8';
const NO_DEV = 'h D1 D2, h D3 D4, h D5 D6, h D7 D8';
const P = 'passed'; const A = 'failed aim'; const S = 'failed score';
const CASES = {
  1: [['y D6 C1', P], ['h H1 D6', A], ['y D5 D4', null]],
  2: [[`${NO_CRUEL6}, y D1 H1`, P], ['h D1 D2, h D3 D4, h D5 D6', A], ['y D1 D2, y D3 D4', null], ['y C1 C2, h D1 D2, y D3 D4, h D5 D6', A]],
  3: [[`y H1 D1, h H3 O1, ${NO_CRUEL6}`, P], [`h H1 O1, y H3 D1, ${NO_CRUEL6}`, P], ['y H1 H3', A], ['h H1 O1, h H3 O2', A], ['y H1 D1, h H3 O1', null], ['y H1 O1, h D1 D2, h D3 D4, h D5 D6', S]],
  4: [[`${NO_CRUEL}, y D1 O1`, P], ['y C8 D1', A], [NO_CRUEL, null], ['h C8 H1', null], [NO_DEV, S]],
  5: [['y D1 O1, y D2 O2, y H1 H2', A], ['y D1 O1, y D2 O2, h H1 H2, y O3 O4, y O5 O6', null], [NO_DEV, S], [`${NO_CRUEL}, h H1 H2, h H3 H4, h H5 H6, h H7 H8, h O1 O2, h O3 O4, h O5 O6, y D1 D2, y D3 D4, h O7 O8`, P]],
  6: [['y D1 O1, y D2 O2, y D3 O3, y D4 O4, y D5 O5, y D6 O6', A], ['y D1 O1, y D2 O2, y D3 O3, y D4 O4, y D5 O5', null], [NO_DEV, S], [`${NO_CRUEL}, h H1 H2, h H3 H4, h H5 H6, h H7 H8, h O1 O2, h O3 O4, y D1 D2, h O5 O6`, P]],
  7: [[`h D5 O1, y D1 O2, ${NO_CRUEL}`, P], ['y D5 D6', A], ['h D5 O1, y D1 O2', null], ['h D5 O1, h D1 D2, h D3 D4, h D6 D7, h D8 O2', S]],
  8: [['y D1 D2, y C1 O1', null], ['y D1 D2, y C1 C2', A], [`${NO_CRUEL}, h D1 D2, h D3 D4, y D5 O1, h D6 O2`, P]],
  9: [['y D1 D2', A], ['y D1 O1', null], ['y D1 O1, h D2 D3, h D4 D5, h D6 D7, h D8 O2', P], [NO_DEV, P]],
  10: [['h O4 C1', A], ['y O4 D1', null], ['y H1 H2, y H3 H4, y H5 H6, y H7 H8, y O1 O2, y O3 O5, y O6 O7, y D1 D2, y D3 D4, y D5 D6', A],
    ['y O4 D1, h H1 H2, h H3 H4, h H5 H6, h H7 H8, h O1 O2, h O3 O5, h O6 O7, h D2 D3, h C1 C2, h C3 C4', A], ['y O4 H1, h D1 D2, h D3 D4, h D5 D6, h D7 D8', S],
    [`${NO_CRUEL}, y O4 D1, y H1 H2, y H3 H4, y H5 H6, y H7 H8, y O1 O2, y O3 O5, h O6 O7, h D2 D3, h D4 D5`, P]],
  11: [[`y* O1 O2, y* O3 O4, y* D1 D2, ${NO_CRUEL}`, P], ['y O1 O2, y O3 O4, y O5 H1', A], ['h* O1 O2, h O3 O4, h O5 H1', A], ['y* O1 O2, y* O3 O4', null], [NO_DEV, S], ['y O1 O2, y* O3 O4, y* O5 O6', null]],
  12: [['h O8 O1', A], ['y O8 D1', null], [`y O8 D1, y D2 H1, ${NO_CRUEL}`, P], [`y O8 D1, ${NO_CRUEL}`, null], ['h D1 D2, h D3 D4, h D5 D6, h D7 O1', S]],
  13: [['h D6 O1', A], ['y C1 D1', A], ['y C4 D1', A], ['y D6 O1, h C1 O2, h C4 O3', null], [`y D6 O1, ${NO_CRUEL}`, P], ['y D6 C2, y C3 C5, h D1 D2, h D3 D4, h D5 D7, h D8 O1', S]],
  14: [['h O5 O1', A], ['y C1 C2', A], ['y O5 D1', null], [`y O5 D1, ${NO_CRUEL}`, P], ['y O5 D1, y D2 C1, h C2 C3, h C4 C5, h C6 C7, h C8 O1', P], [NO_DEV, S]],
  15: [['y D8 O1', A], ['y H8 O1', A], ['h D8 H8, h O8 O1', null], [`h D8 H8, h O8 O1, ${NO_CRUEL}, y D1 O2`, P], [NO_DEV, S], [`h D8 H8, h O8 O1, ${NO_CRUEL}`, null]],
  16: [['h D6 O1', A], ['h D8 O1', A], ['y D8 O1', A], ['y D6 D8', A], ['y D6 O1', null], ['y D6 O1, y D8 O2', null], [`y D6 O1, y D8 O2, ${NO_CRUEL}`, P], ['y D8 O1, y D6 O2', A]],
};
for (const [key, list] of Object.entries(CASES)) {
  const n = Number(key);
  const seen = new Set();
  for (const [text, want] of list) {
    const tricks = tricksOf(text);
    const d = decide(n, tricks);
    const got = d ? (d.result === 'passed' ? P : `failed ${d.by}`) : null;
    seen.add(want === null ? 'open' : want.slice(0, 6));
    check(`mission ${n}: after "${text}": ${want || 'still open'}`, got === want, `${got}`);
    if (want === P) check(`mission ${n}: "${text}" passes whatever follows`, passes(n, rest(n, tricks, 'you')) || passes(n, rest(n, tricks, 'mrs')));
  }
  check(`mission ${n}: the cases hold a pass, a failure and an open position`, seen.size === 3, [...seen].join());
}
check('R12.23: the minimum score counts at the end', !passes(12, rest(12, tricksOf('y O8 D1'), 'mrs')) && passes(12, rest(12, tricksOf('y O8 D1, y D2 O1'), 'mrs')) && passes(9, rest(9, tricksOf(''), 'mrs')) && passes(8, rest(8, [], 'mrs')) && !passes(4, rest(4, [], 'mrs')));
check('R13.8: progress lines', progressLine(11, tricksOf('y O1 O2, y* O3 O4')) === 'Honest men won since the Letter: 2 of 4' && progressLine(1, []) === 'Mr Bingley: not played yet' && progressLine(16, tricksOf('y D6 D8')) === 'Mr Bingley: won. Mr Darcy: won'
  && progressLine(5, tricksOf('y D1 O1, y D2 O2')) === 'Tricks won in a row now: 2 (never 3)' && progressLine(15, tricksOf('h D8 H8')) === '8s won: 0 (none allowed). 8s lost: 2 of 4');

// ---------- 2. whole games ----------
const tally = {};
let changed = 0; let wrong = 0; let undecided = 0; let events = 0; let resultBad = 0; let futures = 0;
for (let n = 1; n <= 16; n++) {
  const t = (tally[n] = { passed: 0, failed: 0, earlyPass: 0, earlyFail: 0 });
  for (let i = 0; i < 250; i++) {
    const { state } = startGame({ seed: `mission-${n}-${i}`, manualSeats: [0], extras: { mode: 'mission', mission: n } });
    const rng = makeRng(`${n}-${i}`);
    let told = null; let count = 0;
    while (state.phase !== 'over') {
      const evs = applyAction(state, randomAction(state, rng, { turnUps: false }));
      const e = evs.find((x) => x.type === 'mission-decided');
      if (e) {
        count++;
        told = e.result;
        if (state.phase !== 'over') {
          t[e.result === 'passed' ? 'earlyPass' : 'earlyFail']++;
          // However the rest falls (any pairs, any winners, any Letter), the result must be the one called.
          for (let k = 0; k < 6; k++) {
            const used = new Set([...state.won, ...state.lost]);
            const free = shuffle(rng, fullDeck(state.numbers).filter((c) => !used.has(c)));
            const more = [];
            const bias = [2, 1, 3][k % 3]; // even, mostly won, mostly lost
            for (let j = 0; j < free.length; j += 2) more.push({ winner: (bias === 2 ? rngInt(rng, 2) : bias === 1 ? 1 - (rngInt(rng, 6) === 0) : +(rngInt(rng, 6) === 0)) ? 'you' : 'mrs', letterOpen: state.letterOpen || rngInt(rng, 2) === 1, plays: [{ card: free[j] }, { card: free[j + 1] }] });
            futures++;
            if (passes(n, [...state.tricks, ...more]) !== (told === 'passed')) wrong++;
          }
        }
      }
      if (told && decide(n, state.tricks).result !== told) changed++;
    }
    if (count !== 1) events++;
    if (!state.decided) undecided++;
    else if ((state.decided.result === 'passed') !== passes(n, state.tricks) || state.result.won !== passes(n, state.tricks)) resultBad++;
    if (state.result.won ? state.result.failedBy !== null : !['aim', 'score'].includes(state.result.failedBy)) resultBad++;
    t[state.result.won ? 'passed' : 'failed']++;
  }
}
check('R12.26: every mission is decided once, with one event', events === 0 && undecided === 0, `${events} ${undecided}`);
check('R12.46: a result never changes', changed === 0, `${changed}`);
check(`R12.29: a result called early is right in all ${futures} other endings tried`, wrong === 0 && futures > 5000, `${wrong}`);
check('R12.23: the final result is the test and the minimum', resultBad === 0, `${resultBad}`);
for (let n = 1; n <= 16; n++) check(`mission ${n}: passed, failed and called early in random games`, tally[n].passed > 0 && tally[n].failed > 0 && tally[n].earlyFail > 0, JSON.stringify(tally[n]));

// ---------- 3. the two rulings, in real games ----------
{
  let byMove = 0; let byPlay = 0; let bad = 0;
  const count = (s) => Number(viewFor(s, 0).mission.progress.match(/: (\d+) of 4/)[1]);
  for (let i = 0; i < 1500 && (byMove < 5 || byPlay < 5); i++) {
    const { state } = startGame({ seed: `letter-${i}`, manualSeats: [0], extras: { mode: 'mission', mission: 11 } });
    const rng = makeRng(i);
    while (state.phase !== 'over' && !(state.letterOpen && state.trick === null && state.trickNo >= state.letterTrick)) applyAction(state, randomAction(state, rng, { turnUps: false }));
    const t = state.tricks.at(-1);
    if (state.letterTrick !== t.n || t.winner !== 'you') continue;
    const honest = t.plays.filter((p) => cardSuit(p.card) === 'honest').length;
    if (!honest) continue;
    if (state.letterBy === 'move') { byMove++; if (count(state) !== honest) bad++; } else { byPlay++; if (count(state) !== 0) bad++; }
  }
  check('R12.24: an Honest man won in the trick whose MOVE turned the Letter counts; in the trick whose CARD turned it, he does not', byMove >= 5 && byPlay >= 5 && bad === 0, `${byMove} ${byPlay} ${bad}`);
}
{
  let one = null;
  for (let i = 0; i < 4000 && !one; i++) {
    const { state } = startGame({ seed: `weddings-${i}`, manualSeats: [0], extras: { mode: 'mission', mission: 16 } });
    if (!state.columns.some((c) => c.at(-1).card === C('D8')) || !state.row.some((s) => s.card === C('D6'))) continue; // he is ready to play, Bingley is hers
    const rng = makeRng(i);
    while (state.phase !== 'over' && !one) {
      const list = getValidActions(state).filter((a) => a.card !== C('D8') && a.type !== 'finish' && a.type !== 'turn-up');
      const take = getValidActions(state).find((a) => a.card === C('D8') && ((state.trick && state.trick.plays[0].card === C('D6')) || (!state.trick && Math.min(...state.row.filter((s) => !s.played).map((s) => s.number)) === 6 && state.row.find((s) => !s.played).card === C('D6'))));
      const ev = applyAction(state, take || (list.length ? list[rngInt(rng, list.length)] : getValidActions(state)[0]));
      if (take && ev.find((e) => e.type === 'trick-won').winner === 'you') one = [state, ev];
    }
  }
  check('R12.25: Mr Bingley and Mr Darcy won in one trick fails mission 16, and says so at once', !!one && same(one[0].tricks.at(-1).plays.map((p) => p.card).sort(), L('D6 D8')) && one[0].decided.result === 'failed' && (one[1].some((e) => e.type === 'mission-decided' && e.by === 'aim') || one[0].decided.trick < one[0].trickNo));
  if (one) check('R12.25: it was that trick which decided it', one[0].decided.trick === one[0].trickNo, JSON.stringify(one[0].decided));
}

// ---------- 4. finishing early ----------
{
  let early = 0; let bad = 0; const phases = new Set(); const results = new Set();
  for (let i = 0; i < 400; i++) {
    const n = 1 + (i % 16);
    const { state } = startGame({ seed: `finish-${i}`, manualSeats: [0], extras: { mode: 'mission', mission: n } });
    const rng = makeRng(i);
    if (getActionBlockReason(state, { type: 'finish' }) === null) bad++;
    while (state.phase !== 'over' && !state.decided) applyAction(state, randomAction(state, rng));
    for (let k = i % 4; k > 0 && state.phase !== 'over'; k--) applyAction(state, randomAction(state, rng));
    if (state.phase === 'over') continue;
    early++;
    phases.add(state.phase);
    const want = cloneState(state.decided);
    if (!getValidActions(state).some((a) => a.type === 'finish')) bad++;
    const ev = applyAction(state, { type: 'finish' });
    results.add(want.result);
    if (ev.map((e) => e.type).join(' ') !== 'deal-ended game-over' || state.result.won !== (want.result === 'passed') || !state.result.finishedEarly || state.toAct !== null || state.result.decidedAtTrick !== want.trick) bad++;
    if (viewFor(state, 0).proved.length || JSON.stringify(viewFor(state, 0).row).includes('"up"')) bad++;
  }
  check('R12.47: finish is legal once decided, in any step, and keeps the result', bad === 0 && early > 200 && phases.size === 3 && results.size === 2, `${bad} ${early} ${[...phases]} ${[...results]}`);
}
console.log(`  random games passed of 250: ${Object.entries(tally).map(([n, t]) => `${n}: ${t.passed}`).join(', ')}`);
done();
