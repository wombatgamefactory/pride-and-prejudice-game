// bots.mjs - the two bots: registry, legality and finishing in every setup, determinism, no view mutation,
// no looping on turn-ups, Medium's mission habits, strength, and the time a decision takes.
// Exit 1 on any failure. 500 games per setup and bot; just under a minute.

import {
  viewFor, legalActionsFromView, applyAction, decide, makeCard, cardNumber, beats, makeRng, MISSION_COUNT,
} from '../src/engine/index.js';
import { getBot, botLevels, registerBot } from '../src/bots/index.js';
import { playGame, seedOf } from './sim.mjs';
import { suite, same, conservation, C, game } from './lib.mjs';

const { check, done } = suite('bots');
const GAMES = 500;

const PLAIN = { mode: 'plain', target: 4 };
const MISSION_SETUPS = Array.from({ length: MISSION_COUNT }, (_, i) => ({ mode: 'mission', mission: i + 1 }));
const EXTRA = [
  { mode: 'plain', target: 3, endCardsOnly: true }, { mode: 'plain', target: 5, autoProve: true },
  { mode: 'mission', mission: 7, help: 8 }, { mode: 'mission', mission: 11, help: 4, autoProve: true },
  { mode: 'mission', mission: 1, help: 8 },
];
const label = (x) => `${x.mode === 'mission' ? `mission ${x.mission}` : `plain ${x.target}`}${x.endCardsOnly ? ' end cards' : ''}${x.autoProve ? ' auto' : ''}${x.help ? ` help ${x.help}` : ''}`;

// ---------- registry ----------
{
  const levels = botLevels();
  check('registry: exactly Easy and Medium, both offered', same(levels.map((l) => [l.id, l.label, l.offered]), [['easy', 'Easy', true], ['medium', 'Medium', true]]));
  check('registry: an unknown level is refused with the known list', (() => { try { getBot('hard'); return false; } catch (e) { return /Known:/.test(e.message); } })());
  check('registry: a bot needs an id and a chooseAction', (() => { try { registerBot({ id: 'x' }); return false; } catch { return true; } })());
}

// ---------- Medium's habits, checked on every decision where the outcome is certain ----------
const habit = { follow: 0, bad: [], passTaken: 0, passMissed: [], turnUp: 0, turnUpMissed: 0 };
function watch(state, view, action) {
  if (view.proved.length) {
    habit.turnUp++;
    if (action.type !== 'turn-up') habit.turnUpMissed++;
  }
  // Following her card in an undecided mission: what each card does is certain.
  if (action.type !== 'play' || view.phase !== 'play' || view.leader !== 'mrs' || !view.mission || view.mission.decided) return;
  const led = view.trick.plays[0].card;
  const result = (card) => {
    const winner = beats(card, led, view.trumps) ? 'you' : 'mrs';
    const d = decide(view.mission.number, [...view.tricks, { winner, letterOpen: view.letter.open, plays: [{ card: led }, { card }] }]);
    return d ? d.result : null;
  };
  const all = legalActionsFromView(view).filter((a) => a.type === 'play').map((a) => result(a.card));
  const mine = result(action.card);
  habit.follow++;
  if (mine === 'failed' && all.some((r) => r !== 'failed')) habit.bad.push(`mission ${view.mission.number}: ${action.card} on ${led}`);
  if (all.includes('passed')) {
    if (mine === 'passed') habit.passTaken++;
    else habit.passMissed.push(`mission ${view.mission.number}: ${action.card} on ${led}`);
  }
}

// ---------- legality, finishing, strength, time ----------
const results = { easy: {}, medium: {} };
const times = [];
for (const bot of ['easy', 'medium']) {
  const real = getBot(bot);
  let games = 0; let illegal = 0; let mutated = 0; let broken = 0; const errors = [];
  for (const extras of [PLAIN, ...MISSION_SETUPS, ...EXTRA]) {
    const n = EXTRA.includes(extras) ? 60 : GAMES;
    let passes = 0; let score = 0;
    for (let i = 0; i < n; i++) {
      const checkView = i % 25 === 0;
      try {
        let before = null; let seen = null;
        const { state } = playGame({
          bot,
          seed: seedOf(7, extras, i),
          extras,
          onAction: (st, view, action) => {
            if (checkView) { seen = view; before = JSON.stringify(view); if (bot === 'medium') real.chooseAction(view); if (JSON.stringify(seen) !== before) mutated++; }
            if (!legalActionsFromView(view).some((a) => same(a, action))) illegal++;
            if (bot === 'medium') watch(st, view, action);
            if (checkView && bot === 'medium') {
              const t0 = process.hrtime.bigint();
              real.chooseAction(view);
              times.push(Number(process.hrtime.bigint() - t0) / 1e6);
            }
          },
        });
        games++;
        if (state.phase !== 'over' || !state.result || !conservation(state).ok) broken++;
        passes += state.result.won ? 1 : 0;
        score += state.result.score;
      } catch (e) {
        errors.push(`${label(extras)} game ${i}: ${e.message}`);
      }
    }
    results[bot][label(extras)] = { passes, score: score / n };
  }
  check(`${bot}: ${games} games finish in every setup, cards conserved`, errors.length === 0 && broken === 0, `${errors.slice(0, 3).join('; ')} ${broken} broken`);
  check(`${bot}: only legal actions, and the view is not changed`, illegal === 0 && mutated === 0, `${illegal} illegal, ${mutated} mutated`);
}

check(`medium: turns up a proved card as soon as there is one (${habit.turnUp} times)`, habit.turnUp > 0 && habit.turnUpMissed === 0, `${habit.turnUpMissed} missed`);
check(`medium: following, never plays a card that fails the mission when another would not (${habit.follow} plays)`, habit.follow > 1000 && habit.bad.length === 0, habit.bad.slice(0, 3).join('; '));
check(`medium: following, takes a card that passes the mission (${habit.passTaken} taken)`, habit.passTaken > 0 && habit.passMissed.length === 0, habit.passMissed.slice(0, 3).join('; '));

for (const extras of MISSION_SETUPS) {
  const e = results.easy[label(extras)].passes; const m = results.medium[label(extras)].passes;
  check(`strength: Medium passes ${label(extras)} more often than Easy`, m > e + 25, `${m} against ${e} of ${GAMES}`);
}
{
  const e = results.easy[label(PLAIN)].score; const m = results.medium[label(PLAIN)].score;
  check('strength: plain game, Easy averages about 0 and Medium about 3.5', Math.abs(e) < 0.35 && m > 3.1 && m < 3.9, `Easy ${e.toFixed(2)}, Medium ${m.toFixed(2)}`);
}
{
  times.sort((a, b) => a - b);
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  const p99 = times[Math.floor(times.length * 0.99)];
  check(`time: a Medium decision averages under 2 ms and 99 in 100 take under 10 ms (${times.length} decisions)`, avg < 2 && p99 < 10, `avg ${avg.toFixed(3)} ms, p99 ${p99.toFixed(3)} ms, worst ${times[times.length - 1].toFixed(1)} ms`);
  console.log(`  info: Medium decision avg ${avg.toFixed(3)} ms, p99 ${p99.toFixed(3)} ms, worst ${times[times.length - 1].toFixed(1)} ms`);
}

// ---------- determinism, and nothing but the view ----------
{
  let ok = true;
  for (const bot of ['easy', 'medium']) {
    for (const extras of [PLAIN, MISSION_SETUPS[10]]) {
      const a = playGame({ bot, seed: 'twice', extras }).actions;
      const b = playGame({ bot, seed: 'twice', extras }).actions;
      if (!same(a, b)) ok = false;
    }
  }
  check('determinism: the same seed plays the same game', ok);
  const rng = makeRng('r'); const before = rng.s;
  const columns = ['H1 H2 H3 H4', 'O1 O2 O3 O4', 'D1 D2 D3 D4', 'C1 C2 C3 C4'];
  const row = 'H5 H6 H7 H8 O5 O6 O7 O8 D5 D6 D7 D8 C5 C6 C7 C8';
  // The twin has the hidden suits of her 5s the other way round: Medium cannot tell, so it must choose the same.
  const one = game(columns, row, PLAIN).state;
  const two = game(columns, row.replace('H5', 'xx').replace('C5', 'H5').replace('xx', 'C5'), PLAIN).state;
  check('the two twin deals do differ in hidden cards', !same(one.row.map((s) => s.card), two.row.map((s) => s.card)));
  check('medium: two games that differ only in hidden suits get the same choice', same(getBot('medium').chooseAction(viewFor(one, 0), rng), getBot('medium').chooseAction(viewFor(two, 0), rng)));
  check('medium: uses no random numbers', rng.s === before);
  getBot('easy').chooseAction(viewFor(one, 0), rng);
  check('easy: advances only the rng it is given', rng.s !== before);
}

done();
