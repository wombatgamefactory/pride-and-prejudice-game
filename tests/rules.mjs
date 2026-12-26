// rules.mjs - the rules, each check labelled with its rule number.
// Fixed deals for single rules; then a referee that watches whole random games and re-checks the order of every event.
//   node tests/rules.mjs

import {
  startGame, applyAction, getValidActions, getPlayBlockReason, getActionBlockReason, viewFor, legalActionsFromView, describeEvent, cloneState,
  fullDeck, cardNumber, cardSuit, cardName, cardFace, backFace, beats, herLead, herAnswer, MISSIONS, TABLES, makeRng, hintFor, hintText, possibleSuits, answerTo, seenOf,
} from '../src/engine/index.js';
import { suite, throws, same, roundTrip, conservation, hiddenCards, C, L, game, gameWith, play, randomAction, SETUPS } from './lib.mjs';

const { check, done } = suite('rules');
const types = (events) => events.map((e) => e.type).join(' ');
const has = (state, action) => getValidActions(state).some((a) => same(a, action));
const why = (state, action) => getActionBlockReason(state, action);
const plays = (state) => getValidActions(state).filter((a) => a.type === 'play').map((a) => a.card);

// ---------- 1 to 3: cards, tables, setup ----------
check('R1.2: the full deck is 32 cards, 1 to 8 in four suits', fullDeck(8).length === 32 && new Set(fullDeck(8)).size === 32);
check('R1.4: a back says only its number', backFace(6) === 'back-6');
{
  const s = startGame({ seed: 1 }).state;
  check('R2.2, R2.3: no extras is the plain game, target 4, columns up, Jane and the Letter in play', s.mode === 'plain' && s.target === 4 && !s.endCardsOnly && s.janeInPlay && s.letterInPlay && !s.letterOpen && s.mission === null && !s.autoProve);
  check('R2.1: normal table, 4 columns of 4 and a row of 16', s.columns.length === 4 && s.columns.every((c) => c.length === 4) && s.row.length === 16 && s.tricksTotal === 16);
  check('R3.4, R3.5: columns are face up, her row is face down', s.columns.flat().every((c) => c.up) && s.row.every((c) => !c.up));
  check('R3.6, R3.7, R4.4: Jane is empty, you lead, the first step is a move', s.jane === null && s.leader === 'you' && s.phase === 'move');
  check('R1.1: one seat; two players are refused', s.n === 1 && throws(() => startGame({ seed: 1, players: 2 }), /one player/));
  check('there are no rules switches: one is refused', throws(() => startGame({ seed: 1, rules: { NOPE: '1' } }), /no rules switches/));
  const e = startGame({ seed: 1, extras: { endCardsOnly: true } }).state;
  check('R3.4: end cards only turns up the end cards only', e.columns.every((c) => c.map((x) => x.up).join() === 'false,false,false,true'));
  for (const n of [1, 2, 3, 4, 16]) {
    const m = startGame({ seed: n, extras: { mode: 'mission', mission: n } }).state;
    const T = TABLES[n < 4 ? 'small' : 'normal'];
    check(`R2.1: mission ${n} uses the ${n < 4 ? 'small' : 'normal'} table`, m.row.length === T.row && m.columns.every((c) => c.length === T.depth) && Math.max(...m.row.map((x) => x.number)) <= T.numbers && m.target === null);
  }
  check('R2.3: target and endCardsOnly are ignored in a mission', (() => { const m = startGame({ seed: 1, extras: { mode: 'mission', mission: 4, target: 5, endCardsOnly: true } }).state; return m.target === null && !m.endCardsOnly; })());
  check('R2.3: a wrong setup is refused', [{ mode: 'x' }, { target: 6 }, { mode: 'mission' }, { mode: 'mission', mission: 17 }, { mode: 'mission', mission: 1, help: 9 }].every((extras) => throws(() => startGame({ seed: 1, extras }))));
  check('R3.8: the same seed gives the same deal, another seed another', same(startGame({ seed: 7 }), startGame({ seed: 7 })) && !same(startGame({ seed: 7 }).state.row, startGame({ seed: 8 }).state.row));
}
const COLS = ['C3 H1 H3 O8', 'H4 H2 D4 C4', 'D8 O5 O3 H7', 'O2 C5 D5 C2'];
const ROW = 'D3 C8 D7 H8 O1 O4 C1 O7 D2 H5 D1 C6 O6 H6 C7 D6';
{
  const { state } = game(COLS, ROW);
  check('R3.2: her row is sorted by number, equal numbers as dealt', same(state.row.map((s) => s.card), L('O1 C1 D1 D2 D3 O4 H5 C6 O6 H6 D6 D7 O7 C7 C8 H8')));
  check('R3.1: a fixed deal must be a whole deck', throws(() => game(COLS, ROW.replace('D6', 'D5')), /every card/));
}

// ---------- 5: moves ----------
{
  const { state } = gameWith(['? ? ? H4', '? ? ? C5', '? ? ? D5', '? ? ? O8'])('H8');
  check('R5.2: a card links onto any end card exactly one higher, any suit', has(state, { type: 'link', from: 0, to: 1 }) && has(state, { type: 'link', from: 0, to: 2 }) && getValidActions(state).filter((a) => a.type === 'link').length === 2);
  check('R5.2: other links are refused in words', /only be linked onto a 6/.test(why(state, { type: 'link', from: 1, to: 2 })) && /no higher number/.test(why(state, { type: 'link', from: 3, to: 0 })) && /already at the end/.test(why(state, { type: 'link', from: 1, to: 1 })));
  check('R5.4: nothing is linked onto Jane', /onto a column/.test(why(state, { type: 'link', from: 0, to: 'jane' })));
  const ev = play(state, { type: 'link', from: 0, to: 2 });
  check('R5.2, R5.5: the linked card is the new end card and can be played', state.columns[2].at(-1).card === C('H4') && plays(state).includes(C('H4')) && state.phase === 'play' && ev[0].type === 'moved' && ev[0].toSlot === 'col-2-4');
  check('R5.4: a covered card cannot be played, though it is face up', /on top of it/.test(getPlayBlockReason(state, 0, C('D5'))));
  check('R5.1: one move a trick', /already moved/.test(why(state, { type: 'jane', from: 1 })) && /already moved/.test(why(state, { type: 'link', from: 1, to: 2 })));
}
{
  const { state } = gameWith(['? ? ? H4', '? ? ? C5', '? ? ? D1', '? ? ? O8'])('H8');
  play(state, { type: 'jane', from: 0 });
  check('R5.3: Jane holds one card, always face up and available', state.jane === C('H4') && plays(state).includes(C('H4')) && viewFor(state, 0).available.at(-1).from === 'jane');
  play(state, 'D1'); // she answers with her lowest higher card
  while (state.phase !== 'move') play(state, { type: 'lead', who: 'you' });
  check('R5.3: Jane takes no second card', /already holding/.test(why(state, { type: 'jane', from: 1 })) && !getValidActions(state).some((a) => a.type === 'jane'));
  check('R5.3: Jane\'s card can be linked away', has(state, { type: 'link', from: 'jane', to: 1 }));
  play(state, { type: 'link', from: 'jane', to: 1 });
  check('R5.3: and then she holds none', state.jane === null && state.columns[1].at(-1).card === C('H4'));
  const m1 = startGame({ seed: 2, manualSeats: [0], extras: { mode: 'mission', mission: 1 } }).state;
  check('R3.6: without Jane there is nothing to give her', /not in play/.test(why(m1, { type: 'jane', from: 0 })) && !getValidActions(m1).some((a) => a.type === 'jane'));
}

// ---------- 6: her rule, and follow suit ----------
{
  const row = [2, 4, 6, 6, 8].map((number) => ({ number, played: false }));
  check('R6.3: 5 is answered by the 6 furthest left (the rule book\'s example)', herAnswer(row, 5) === 2);
  check('R6.3: nothing higher: her lowest', herAnswer(row, 8) === 0);
  check('R6.1: she leads her highest', herLead(row) === 4);
  row[4].played = true;
  check('R6.1, R3.3: gaps are passed over; the furthest left of equals leads', herLead(row) === 2 && herAnswer(row, 7) === 0);
}
{
  const { state } = game(COLS, ROW);
  const ev = play(state, { type: 'jane', from: 1 }, 'C4');
  check('R6.3, R8.2: she answers after you play, then the judgement and the piles', types(ev) === 'moved step card-played mrs-played trick-won trick-filed step');
  const hers = ev.find((e) => e.type === 'mrs-played');
  check('R6.3: a 4 is answered by her 5', hers.card === C('H5') && hers.slot === 'row-6' && !hers.lead && !hers.wasUp);
  check('R4.3: she won, so she leads and there is no choice', state.phase === 'move' && state.leader === 'mrs' && /only after winning/.test(why(state, { type: 'lead', who: 'you' })));
  const v = viewFor(state, 0);
  check('R6.1: her number is known before your move, her suit is not', same(v.herNext, { slot: 'row-14', number: 8, card: null, man: null }));
  check('R4.2, R4.5: no card can be played before her card is up', plays(state).length === 0 && /no move/i.test(getPlayBlockReason(state, 0, C('C2'))) && getValidActions(state)[0].type === 'no-move');
  const ev2 = play(state, { type: 'no-move' });
  check('R6.2: "no move" turns her card up', types(ev2) === 'no-move mrs-played step' && ev2[1].card === C('C8') && ev2[1].lead && state.phase === 'play');
  check('R6.5: you must follow suit', same(plays(state), [C('C2')]) && /Follow suit: Mrs Bennet led a Cruel card/.test(getPlayBlockReason(state, 0, C('H7'))));
  play(state, 'C2');
  play(state, { type: 'no-move' }); // H8
  check('R6.5: trumps led: a Handsome card must follow', same(plays(state), [C('H7')]));
  check('R4.2: "no move" is only for her leads', (() => { const g = game(COLS, ROW).state; return /You lead/.test(why(g, { type: 'no-move' })) && !has(g, { type: 'no-move' }); })());
}
{
  const { state } = gameWith(['? ? ? O1', '? ? ? O2', '? ? ? H1', '? ? ? O3'])('C8 C7 C6');
  play(state, 'O1');
  while (state.leader !== 'mrs') play(state, state.phase === 'lead' ? { type: 'lead', who: 'mrs' } : plays(state)[0].slice(0));
  play(state, { type: 'no-move' });
  check('R6.5: with none of her suit, any available card', state.trick.plays[0].card === C('C8') && viewFor(state, 0).hand.every((c) => cardSuit(c) !== 'cruel') && plays(state).length === 4);
}

// ---------- 7: who wins ----------
check('R7.1: the higher card of the suit led wins', beats(C('C6'), C('C4'), 'handsome') && !beats(C('C3'), C('C4'), 'handsome'));
check('R7.1: a card of another suit loses', !beats(C('D8'), C('C4'), 'handsome'));
check('R7.1: a trump beats the suit led', beats(C('H1'), C('C8'), 'handsome') && !beats(C('D8'), C('H1'), 'handsome'));
check('R7.2: once the Letter is open Honest is trumps and Handsome is not', beats(C('O1'), C('H8'), 'honest') && !beats(C('H6'), C('O5'), 'honest'));

// ---------- 10: proof ----------
{
  const { state } = gameWith(['H7 O7 D7 H4', 'H2 O2 ? C5', '? ? ? D1', 'O3 ? ? O8'])('C7 C2 D2 H3 D3 C3');
  const slot = (n, k = 0) => `row-${state.row.map((s, i) => [s, i]).filter(([s]) => s.number === n)[k][1]}`;
  const text = (n) => why(state, { type: 'turn-up', slot: slot(n) });
  check('R10.1: three of a number face up, buried ones too, prove the fourth', viewFor(state, 0).proved.includes(slot(7)) && text(7) === null);
  check('R10.4, R10.7: the refusal counts what you have seen', text(2) === 'Not proved yet: you have seen two of the other three 2s.' && text(3) === 'Not proved yet: you have seen one of the other three 3s.', `${text(2)} ${text(3)}`);
  const before = cloneState(state);
  const ev = play(state, { type: 'turn-up', slot: slot(7) });
  check('R10.2, R10.3: turning up is free, and the card stays where it is', types(ev) === 'card-turned' && ev[0].card === C('C7') && ev[0].reason === 'proved' && state.phase === before.phase && state.moved === null && same(state.row.map((s) => s.card), before.row.map((s) => s.card)));
  check('R10: a card already up is refused', /already face up/.test(text(7)) && /no card there/.test(why(state, { type: 'turn-up', slot: 'row-99' })) && /no card there/.test(why(state, { type: 'turn-up' })));
  const auto = gameWith(['H7 O7 D7 H4', 'H2 O2 ? C5', '? ? ? D1', 'O3 ? ? O8'], { autoProve: true })('C7 C2 D2 H3 D3 C3');
  check('R10.6: autoProve turns up what the deal proves, before the first step', auto.events.filter((e) => e.type === 'card-turned').every((e) => e.reason === 'auto-proved') && auto.events.some((e) => e.type === 'card-turned' && e.card === C('C7')) && auto.events.at(-1).type === 'step' && viewFor(auto.state, 0).proved.length === 0);
}
{
  const { state } = gameWith(['H7 O7 ? H4', '? ? ? C5', '? ? ? D7', '? ? ? O8'], { endCardsOnly: true })('C7');
  check('R10.1: a buried face-down card proves nothing', viewFor(state, 0).proved.length === 0 && /seen one of the other three 7s/.test(why(state, { type: 'turn-up', slot: 'col-0-0' })));
}

// ---------- 11: help ----------
{
  const start = (help, extras = {}) => startGame({ seed: 3, manualSeats: [0], extras: { mode: 'mission', mission: 5, help, ...extras } });
  const { state, events } = start(2);
  check('R11.2: help comes after the deal and before the first trick', state.phase === 'help' && state.helpLeft === 2 && types(events) === 'game-started deal-started step' && getValidActions(state).filter((a) => a.type === 'help').length === 16);
  check('R11.2: only her row; other actions wait', /in Mrs Bennet's row/.test(why(state, { type: 'help', slot: 'col-0-0' })) && /First choose/.test(getPlayBlockReason(state, 0, state.hands[0][0])) && /First choose/.test(why(state, { type: 'jane', from: 0 })));
  const ev = play(state, { type: 'help', slot: 'row-3' });
  check('R11.3: one at a time, turned up as it is chosen, with a count', ev[0].type === 'card-turned' && ev[0].reason === 'help' && ev[0].helpLeft === 1 && state.phase === 'help');
  check('R11.3: a card already up cannot be chosen', /Choose another/.test(why(state, { type: 'help', slot: 'row-3' })));
  play(state, { type: 'help', slot: 'row-9' });
  check('R11.5: help ends with the last choice', state.phase === 'move' && state.leader === 'you' && /no cards left/.test(why(state, { type: 'help', slot: 'row-4' })));
  check('R11.1: help is for missions only', startGame({ seed: 3, extras: { help: 4 } }).state.phase === 'move');
  let found = null;
  for (let seed = 1; seed < 200 && !found; seed++) {
    const g = startGame({ seed, manualSeats: [0], extras: { mode: 'mission', mission: 5, help: 2 } }).state;
    const slot = viewFor(g, 0).proved[0];
    if (slot) found = [g, slot];
  }
  play(found[0], { type: 'turn-up', slot: found[1] });
  check('R11.4: turning up a proved card during help uses no choice', found[0].phase === 'help' && found[0].helpLeft === 2);
}

// ---------- autoplay: only a lone card or a lone "no move" ----------
{
  let lone = 0; let autos = 0; let others = 0;
  for (let k = 0; k < 60; k++) {
    const { state } = startGame({ seed: `auto-${k}`, extras: SETUPS[k % SETUPS.length] });
    const rng = makeRng(k);
    while (state.phase !== 'over') {
      const list = getValidActions(state);
      if (list.length === 1 && ['play', 'no-move'].includes(list[0].type)) lone++;
      for (const e of applyAction(state, randomAction(state, rng))) if (e.auto) { autos++; if (!['card-played', 'no-move'].includes(e.type)) others++; }
    }
  }
  check('autoplay: a lone card or "no move" happens by itself; nothing else ever does', lone === 0 && autos > 0 && others === 0, `${lone} ${autos} ${others}`);
}

// ---------- 12: the plain game's result ----------
{
  const T = { 3: 0, 4: 0, 5: 0 };
  let bad = 0; let early = 0;
  for (let k = 0; k < 150; k++) {
    const target = 3 + (k % 3);
    const { state } = startGame({ seed: `plain-${k}`, manualSeats: [0], extras: { target } });
    const rng = makeRng(k);
    while (state.phase !== 'over') { if (getValidActions(state).some((a) => a.type === 'finish')) early++; applyAction(state, randomAction(state, rng)); }
    const score = state.won.filter((c) => cardSuit(c) === 'devoted').length - state.won.filter((c) => cardSuit(c) === 'cruel').length;
    const r = state.result;
    if (r.score !== score || r.won !== (score >= target) || !same(r.winners, r.won ? [0] : []) || r.ranking.length !== 1 || state.handLog.length !== 1) bad++;
    if (r.won) T[target]++;
    if (state.won.length + state.lost.length !== 32) bad++;
  }
  check('R12.1, R12.2: score, target and result', bad === 0, `${bad}`);
  check('R12.2: the plain game is never decided early', early === 0 && /last trick/.test(why(startGame({ seed: 1 }).state, { type: 'finish' })));
  check('R12.4, R12.5: a named man only in his missions', cardName(C('C8')) === '8 of Cruel' && cardName(C('C8'), 4) === 'Mr Darcy (8 of Cruel)' && cardFace(C('C8'), 4) === 'named-darcy-cruel' && cardFace(C('D6'), 1) === 'named-bingley' && cardFace(C('C8'), 11) === 'face-cruel-8');
}

// ---------- hints (R13.5, R13.6) ----------
{
  const { state } = gameWith(['H7 O7 D7 H6', 'D8 O8 H8 D6', 'O2 ? ? D5', 'H3 O3 D3 C2'])('C7 C8 O6 C6 C3 H5');
  const v = viewFor(state, 0);
  const h = (code) => hintFor(v, C(code));
  check('R13.5: the hint knows her number', h('D6').her.number === 7 && h('D5').her.number === 6 && h('D6').her.card === null && answerTo(v, 5).number === 6);
  check('R13.6: a proved suit lets it say who wins', same(possibleSuits(v, 7), ['cruel']) && h('D6').winner === 'you' && h('H6').winner === 'you');
  check('R13.6: a trump with only plain suits left against it wins', h('C2').her.number === 3 && h('C2').winner === 'mrs' && same(possibleSuits(v, 3), ['cruel']));
  check('R13.6: otherwise it says nothing about the winner', possibleSuits(v, 6).length === 2 && h('D5').winner === 'you' && gameHintUnknown());
  check('R13.6: the words', hintText(h('D6')) === 'Mrs Bennet will answer with a 7. You win the trick.');
  function gameHintUnknown() { const g = gameWith(['? ? ? D5', '? ? ? C1', '? ? ? C2', '? ? ? C3'], { endCardsOnly: true })('H6 D6 O6 C6').state; const x = hintFor(viewFor(g, 0), C('D5')); return x.winner === null && /depends/.test(hintText(x)); }
}

// ---------- the referee: whole random games in every setup, judged by its own reading of the rules ----------
{
  const bad = {};
  const seen = { byMove: 0, byMoveSheLeads: 0, byPlay: 0, uncoverMove: 0, uncoverPlay: 0, buriedProof: 0, noLetter: 0, help: 0, autoProved: 0 };
  const fail = (rule, detail) => { (bad[rule] ??= [0, detail])[0]++; };
  const GAMES = 40;
  SETUPS.forEach((extras, k) => {
    for (let i = 0; i < GAMES; i++) {
      const seed = `referee-${k}-${i}`;
      const { state, events: first } = startGame({ seed, extras, manualSeats: [0] });
      const rng = makeRng(seed);
      let open = false;
      const all = [...first];
      const watch = (events, prev) => {
        const at = (t) => events.findIndex((e) => e.type === t);
        const moved = events[at('moved')]; const played = events[at('card-played')]; const letter = events[at('letter-opened')];
        const emptied = (moved && moved.emptied) || (played && played.emptied);
        if (!!letter !== !!(emptied && state.letterInPlay && !open)) fail('R9.1', seed);
        if (!state.letterInPlay && state.columns.some((c) => !c.length)) seen.noLetter++;
        if (letter) {
          open = true;
          if (letter.by !== (moved ? 'move' : 'play')) fail('R9.2', seed);
          if (moved) { seen.byMove++; if (at('mrs-played') >= 0) { seen.byMoveSheLeads++; if (at('mrs-played') < at('letter-opened')) fail('R8.1', seed); } } else { seen.byPlay++; if (at('letter-opened') < at('trick-filed')) fail('R8.2', seed); }
        }
        const turned = events.filter((e) => e.type === 'card-turned');
        const unc = events.findIndex((e) => e.type === 'card-turned' && e.reason === 'uncovered');
        if (unc >= 0) {
          if (!state.endCardsOnly) fail('R3.4', seed);
          if (moved) { seen.uncoverMove++; if (unc !== at('moved') + 1) fail('R8.1 uncover', seed); } else { seen.uncoverPlay++; if (unc !== at('trick-filed') + 1) fail('R8.3', seed); }
        }
        for (const t of turned) {
          if (t.reason === 'help') seen.help++;
          if (t.reason === 'auto-proved') { seen.autoProved++; if (!state.autoProve) fail('R10.5', seed); }
          if (t.reason === 'proved' && t.slot.startsWith('col')) seen.buriedProof++;
        }
        const won = events[at('trick-won')];
        if (won) {
          const [a, b] = state.tricks.at(-1).plays.map((p) => p.card);
          const trump = prev.letterOpen ? 'honest' : 'handsome'; // as it stood when the card was played
          const value = (c) => (cardSuit(c) === trump ? 100 : cardSuit(c) === cardSuit(a) ? 0 : -100) + cardNumber(c);
          if (won.card !== (value(b) > value(a) ? b : a) || won.trumps !== trump) fail('R7.1, R9.3', seed);
          if (played.lead !== (prev.leader === 'you')) fail('R4.2', seed);
          // R6: her card against the row as it stood
          const row = prev.row.map((s, n) => ({ ...s, n })).filter((s) => !s.played);
          if (played.lead) {
            const mine = cardNumber(played.card);
            const higher = row.filter((s) => s.number > mine);
            const pick = (higher.length ? higher : row).sort((x, y) => x.number - y.number || x.n - y.n)[0];
            if (events[at('mrs-played')].slot !== `row-${pick.n}`) fail('R6.3', seed);
          } else if (prev.hands[0].some((c) => cardSuit(c) === cardSuit(a)) && cardSuit(b) !== cardSuit(a)) fail('R6.5', seed);
          const last = state.trickNo === state.tricksTotal;
          if (state.phase !== (last ? 'over' : won.winner === 'you' ? 'lead' : 'move')) fail('R4.3, R4.4', seed);
        }
        if (events.some((e) => describeEvent(e, ['You']) !== null && typeof describeEvent(e, ['You']) !== 'string') || /undefined|null|NaN/.test(events.map((e) => describeEvent(e, ['You'])).filter(Boolean).join())) fail('log text', seed);
      };
      watch(first.filter((e) => e.type !== 'deal-started'), state);
      while (state.phase !== 'over') {
        const v = viewFor(state, 0);
        const list = getValidActions(state);
        if (!same(legalActionsFromView(roundTrip(v)), list)) fail('legal actions from the view', seed);
        if (list.some((a) => why(state, a) !== null)) fail('a legal action is refused', seed);
        if (!['play', 'link', 'jane', 'no-move', 'help', 'lead'].includes(list[0].type)) fail('the first action carries the game on', seed);
        const prev = cloneState(state);
        const a = randomAction(state, rng);
        const events = applyAction(state, a);
        all.push(...events);
        const c = conservation(state);
        if (!c.ok) fail('R14.1', c.problem);
        if (!same(roundTrip(state), state) || !same(roundTrip(events), events)) fail('plain JSON', seed);
        for (const s of [...prev.columns.flat(), ...prev.row]) if (s.up && s.card && hiddenCards(state).includes(s.card)) fail('R5.6', seed);
        watch(events, prev);
        if (v.proved.some((slot) => seenOf(v, Number((v.row.find((s) => s.slot === slot) || v.columns.flat().find((s) => s.slot === slot)).number)) !== 3)) fail('R10.1', seed);
      }
      if (state.toAct !== null || getValidActions(state).length || state.jane || state.columns.flat().length || !state.row.every((s) => s.played)) fail('R14.2', seed);
      if (types(all).split('game-over').length !== 2 || all.at(-1).type !== 'game-over' || all.at(-2).type !== 'deal-ended') fail('R1.5', seed);
      if (/game is over/.test(why(state, { type: 'no-move' }) || '') === false) fail('after the end', seed);
    }
  });
  for (const rule of ['R4.2', 'R4.3, R4.4', 'R5.6', 'R6.3', 'R6.5', 'R7.1, R9.3', 'R8.1', 'R8.1 uncover', 'R8.2', 'R8.3', 'R9.1', 'R9.2', 'R3.4', 'R10.1', 'R10.5', 'R14.1', 'R14.2', 'R1.5', 'plain JSON', 'legal actions from the view', 'a legal action is refused', 'the first action carries the game on', 'log text', 'after the end']) {
    check(`referee ${rule}: holds in ${SETUPS.length * GAMES} games`, !bad[rule], bad[rule] && `${bad[rule][0]} times, first ${bad[rule][1]}`);
  }
  check('referee: every case it judges came up', Object.values(seen).every((n) => n > 0), JSON.stringify(seen));
  console.log(`  cases seen: ${JSON.stringify(seen)}`);
}
check('all sixteen missions are there', Object.keys(MISSIONS).length === 16);
done();
