// view.mjs - nothing the player gets may depend on a hidden suit (R13.1 to R13.7).
//   node tests/view.mjs
//
// THE TEST: at every step of whole games in every setup, make a TWIN of the game: the same table with the face-down
// cards of each number shuffled among their places, so the two games differ only in hidden suits. The player must not be
// able to tell them apart: same view, legal actions, hints, and refusals for every card and slot. Then the same action is
// done in both: the events and their log lines must be the same until one of them turns a card up, and that event may
// differ only in the card it shows. The last part plants leaks and expects this test to find them.

import {
  startGame, applyAction, getValidActions, getPlayBlockReason, getActionBlockReason, viewFor, legalActionsFromView, describeEvent,
  cloneState, fullDeck, cardNumber, hintFor, hintText, possibleSuits, answerTo, faceDownSlots, SUIT_NAMES, MEN, makeRng, rngInt, shuffle,
} from '../src/engine/index.js';
import { suite, hiddenCards, randomAction, SETUPS } from './lib.mjs';

const { check, done } = suite('view');
const J = JSON.stringify;
const DECK = fullDeck(8);

/**
 * The same table with face-down cards of the same number dealt again among their places; null if nothing could move.
 * Half the time every number is dealt again, half the time only one: then most cards that turn up are the same in both
 * games, and everything after them is compared too.
 */
function twinOf(state, rng) {
  const t = cloneState(state);
  const down = [...t.columns.flat(), ...t.row].filter((s) => s.card && !s.up);
  let moved = false;
  const only = rngInt(rng, 2) ? 1 + rngInt(rng, t.numbers) : null;
  for (let n = 1; n <= t.numbers; n++) {
    const places = down.filter((s) => cardNumber(s.card) === n);
    if (places.length < 2 || (only && n !== only)) continue;
    const before = places.map((s) => s.card);
    let cards = shuffle(rng, [...before]);
    if (cards.join() === before.join()) cards = [...cards.slice(1), cards[0]];
    places.forEach((s, i) => { s.card = cards[i]; });
    moved = true;
  }
  t.seed = 'twin'; // nor may anything depend on the seed
  t.rng = { s: 1 };
  return moved ? t : null;
}

/** Everything the page or a bot can ask of a game without doing anything. */
function answers(state, api = {}) {
  const v = (api.viewFor || viewFor)(state, 0);
  const slots = [...v.row, ...v.columns.flat()].map((s) => s.slot);
  const tries = [
    ...slots.map((slot) => ({ type: 'turn-up', slot })), ...slots.map((slot) => ({ type: 'help', slot })),
    ...[0, 1, 2, 3, 'jane'].flatMap((from) => [{ type: 'jane', from }, ...[0, 1, 2, 3].map((to) => ({ type: 'link', from, to }))]),
    { type: 'no-move' }, { type: 'finish' }, { type: 'lead', who: 'you' }, { type: 'lead', who: 'mrs' },
  ];
  return {
    view: v,
    legal: (api.getValidActions || getValidActions)(state),
    fromView: legalActionsFromView(v),
    refusals: DECK.map((c) => (api.getPlayBlockReason || getPlayBlockReason)(state, 0, c)),
    otherRefusals: tries.map((a) => getActionBlockReason(state, a)),
    hints: v.hand.map((c) => { const h = (api.hintFor || hintFor)(v, c, state); return [h, hintText(h)]; }),
    coming: v.phase === 'over' || !v.row.some((s) => !s.played) ? null : Array.from({ length: v.numbers }, (_, i) => [answerTo(v, i + 1), possibleSuits(v, i + 1)]),
  };
}

const showsCard = (e) => e.type === 'card-turned' || e.type === 'mrs-played';
const bare = (e) => { const { card, man, ...others } = e; return others; };

/** The same action in both; returns the first thing a player could tell them apart by, or null. */
function compareAction(a, b, action, api = {}) {
  const apply = api.applyAction || applyAction;
  const ea = apply(a, action);
  const eb = apply(b, action);
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) {
    const [x, y] = [ea[i], eb[i]];
    if (J(x) === J(y) && describeEvent(x, ['You']) === describeEvent(y, ['You'])) continue;
    if (x && y && showsCard(x) && showsCard(y)) return J(bare(x)) === J(bare(y)) ? null : `event ${i} differs in more than its card: ${J(x)} ${J(y)}`;
    return `event ${i} differs before a card turned up: ${J(x)} ${J(y)}`;
  }
  const [va, vb] = [J(viewFor(a, 0)), J(viewFor(b, 0))];
  return va === vb ? null : 'the views differ although every event was the same';
}

/** Plays `games` random games in each setup and compares a twin at every step. Returns { steps, reveals, problems }. */
function run(games, api = {}, label = 'twin', stopAtFirst = false) {
  const out = { steps: 0, games: 0, problems: [] };
  for (const [k, extras] of SETUPS.entries()) {
    for (let i = 0; i < games; i++) {
      const seed = `${label}-${k}-${i}`;
      const { state } = startGame({ seed, extras, manualSeats: i % 3 === 2 ? [] : [0] });
      const rng = makeRng(seed);
      out.games++;
      while (state.phase !== 'over') {
        const twin = twinOf(state, rng);
        const action = i % 7 === 6 && state.decided && state.trickNo % 5 === 0 ? { type: 'finish' } : randomAction(state, rng);
        if (twin) {
          out.steps++;
          const [a, b] = [answers(state, api), answers(twin, api)];
          for (const key of Object.keys(a)) if (J(a[key]) !== J(b[key])) out.problems.push(`${seed}: ${key} differ in phase ${state.phase}`);
          const problem = compareAction(cloneState(state), twin, action, api);
          if (problem) out.problems.push(`${seed}: ${problem}`);
          if (stopAtFirst && out.problems.length) return out;
        }
        applyAction(state, action);
      }
    }
  }
  return out;
}

// ---------- the start of a game ----------
{
  let bad = 0; let n = 0;
  for (const extras of SETUPS) {
    for (let i = 0; i < 10; i++) {
      const { state, events } = startGame({ seed: `start-${i}`, extras: { ...extras, autoProve: false }, manualSeats: [0] });
      const twin = twinOf(state, makeRng(i));
      if (!twin) continue;
      const deal = { columns: twin.columns.map((c) => c.map((s) => s.card)), row: twin.row.map((s) => s.card) };
      const other = startGame({ seed: 'another', deal, extras: { ...extras, autoProve: false }, manualSeats: [0] });
      n++;
      if (J(events) !== J(other.events) || events.map((e) => describeEvent(e, ['You'])).join() !== other.events.map((e) => describeEvent(e, ['You'])).join()) bad++;
    }
  }
  check(`the start: ${n} pairs of deals that differ only in hidden suits give the same events and words`, bad === 0 && n > 100, `${bad}`);
}

// ---------- twins at every step ----------
{
  const r = run(10);
  check(`R13.4: ${r.steps} steps of ${r.games} games: a twin with other hidden suits looks and answers the same`, r.problems.length === 0 && r.steps > 3000, `${r.problems.length}: ${r.problems.slice(0, 3).join(' | ')}`);
  console.log(`  ${r.games} games, ${r.steps} twins compared`);
}

// ---------- no hidden id, suit or name anywhere in a view or an event ----------
{
  let ids = 0; let eventIds = 0; let slots = 0; let secret = 0; let men = 0; let steps = 0; let suitWords = 0;
  for (const [k, extras] of SETUPS.entries()) {
    for (let i = 0; i < 12; i++) {
      const { state, events } = startGame({ seed: `scan-${k}-${i}`, extras, manualSeats: [0] });
      const rng = makeRng(i);
      const scan = (evs) => {
        steps++;
        const v = viewFor(state, 0);
        const text = J(v);
        const hidden = hiddenCards(state);
        if (hidden.some((c) => text.includes(c))) ids++;
        // An event may name only cards face up when the batch is over: nothing ever turns down again.
        if (hidden.some((c) => J(evs).includes(c))) eventIds++;
        if (faceDownSlots(v).some((s) => s.card !== null || s.man !== null || J(Object.keys(s)) !== J(s.slot.startsWith('row') ? ['slot', 'number', 'card', 'man', 'played'] : ['slot', 'number', 'card', 'man']))) slots++;
        if (faceDownSlots(v).length !== hidden.length) slots++;
        if (/"(seed|rng|up)"/.test(text)) secret++;
        if (v.mission && v.mission.named.some((m) => J(Object.keys(m)) !== '["man","name","suit","number"]')) men++;
        const refused = [...v.row, ...v.columns.flat()].map((s) => getActionBlockReason(state, { type: 'turn-up', slot: s.slot })).filter(Boolean).join(' ');
        if ([...Object.values(SUIT_NAMES), ...Object.values(MEN)].some((w) => refused.includes(w))) suitWords++;
      };
      scan(events);
      while (state.phase !== 'over') scan(applyAction(state, randomAction(state, rng)));
    }
  }
  check(`R13.1: no id of a face-down card in ${steps} views`, ids === 0, `${ids}`);
  check('R13.3: no id of a face-down card in any event', eventIds === 0, `${eventIds}`);
  check('R13.3: a face-down slot is a place and a number, no more', slots === 0, `${slots}`);
  check('R13.1: no seed, generator or raw state in a view', secret === 0, `${secret}`);
  check('R12.6: the view says which named men are in the deck, never where', men === 0, `${men}`);
  check('R10.4: a refusal to turn a card up names no suit and no man', suitWords === 0, `${suitWords}`);
}

// ---------- a hint that names a winner is right for every suit her card could be ----------
{
  let named = 0; let wrong = 0; let silent = 0; let number = 0;
  for (const [k, extras] of SETUPS.entries()) {
    for (let i = 0; i < 10; i++) {
      const { state } = startGame({ seed: `hint-${k}-${i}`, extras, manualSeats: [0] });
      const rng = makeRng(i);
      while (state.phase !== 'over') {
        const a = randomAction(state, rng);
        if (a.type === 'play') {
          const h = hintFor(viewFor(state, 0), a.card);
          const ev = applyAction(state, a);
          const won = ev.find((e) => e.type === 'trick-won');
          const hers = ev.find((e) => e.type === 'mrs-played');
          if (h.winner) { named++; if (h.winner !== won.winner) wrong++; } else silent++;
          if (hers && (hers.number !== h.her.number || hers.slot !== h.her.slot)) number++;
        } else applyAction(state, a);
      }
    }
  }
  check('R13.5: the number in a hint is the number she plays', number === 0, `${number}`);
  check('R13.6: a winner in a hint is always right, and is not always given', wrong === 0 && named > 500 && silent > 100, `${wrong} wrong, ${named} named, ${silent} silent`);
  check('R13.6: no hint before her led card is up', (() => {
    const { state } = startGame({ seed: 'x', manualSeats: [0] });
    const rng = makeRng(4);
    while (!(state.phase === 'move' && state.leader === 'mrs')) applyAction(state, randomAction(state, rng, { turnUps: false }));
    return viewFor(state, 0).hand.every((c) => hintFor(viewFor(state, 0), c) === null);
  })());
}

// ---------- planted leaks: this test must find each ----------
{
  const rawSlot = (state, i) => state.row[i];
  const plants = {
    'a suit in the view of her row': { viewFor: (s, seat) => { const v = viewFor(s, seat); v.row.forEach((x, i) => { if (!x.card && !x.played) x.suit = rawSlot(s, i).card[0]; }); return v; } },
    'the man behind a buried card': { viewFor: (s, seat) => { const v = viewFor(s, seat); v.columns.flat().forEach((x, i) => { if (!x.card) x.man = s.columns.flat()[i].card; }); return v; } },
    'a hint that applies the card and reads the answer': { hintFor: (v, c, s) => { const h = hintFor(v, c); if (h && h.lead && s) { const copy = cloneState(s); h.winner = applyAction(copy, { type: 'play', card: c }).find((e) => e.type === 'trick-won').winner; } return h; } },
    'a refusal that knows whose card it is': { getPlayBlockReason: (s, seat, c) => (s.row.some((x) => x.card === c && !x.up && s.endCardsOnly) ? 'Mrs Bennet has that card.' : getPlayBlockReason(s, seat, c)) },
    'legal actions in an order set by a hidden suit': { getValidActions: (s) => { const l = getValidActions(s); const h = s.row.find((x) => x.card && !x.up); return h && h.card.startsWith('honest') ? l.reverse() : l; } },
    'an event that says what is coming next': { applyAction: (s, a) => { const ev = applyAction(s, a); const st = ev.find((e) => e.type === 'step'); if (st && st.herNext && !st.herNext.card) { const at = Number(st.herNext.slot.slice(4)); if (s.row[at].card) st.herNext.hint = s.row[at].card[0]; } return ev; } },
  };
  for (const [name, api] of Object.entries(plants)) check(`planted leak found: ${name}`, run(4, api, 'plant', true).problems.length > 0);
}
done();
