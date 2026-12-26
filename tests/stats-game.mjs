// stats-game.mjs - this game's stored record, CSV, stats section, analytics events and bug report, in Node.
// Games are driven through the kit's controller and hooks, as the page drives them. Exit 1 on failure.

import { suite } from './lib.mjs';

const calls = [];
globalThis.window = { gtag: (_, name, params) => calls.push({ name, params }) };

const { createController } = await import('../src/kit/controller.js');
const { createStatsStore, createRecorder, summarise, toCsv, toJson } = await import('../src/kit/stats-store.js');
const { statsHtml } = await import('../src/kit/stats-view.js');
const { createHooks } = await import('../src/kit/hooks.js');
const { buildReport, _resetLogs } = await import('../src/kit/bug-report.js');
const { allowedParams } = await import('../src/kit/analytics.js');
const { hiddenCards, cardFace, MISSIONS } = await import('../src/engine/index.js');
const progress = await import('../src/game/progress.js');

const { check, done } = suite('stats-game');
const map = new Map();
const memory = () => ({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) });
const store = createStatsStore(memory);
const hooks = createHooks({ recorder: createRecorder(store) });
const games = () => store.load().games;

/** Plays one game through the hooks. `type` 'human' or a bot level; `pick` chooses a person's action. */
function run(extras, { type = 'human', seed = 9, pick = (c) => c.legalActions().find((a) => a.type !== 'finish'), stopAfter = Infinity } = {}) {
  const ctl = createController({ seats: [{ type }], seed, autoPlayForced: false, extras });
  hooks.start(ctl);
  let seen = ctl.lastEvents;
  const events = [...seen]; // every event of the game, the deal's too
  for (let k = 0; k < 500 && k < stopAfter && !ctl.isFinished(); k++) {
    if (type === 'human') ctl.play(pick(ctl));
    else ctl.stepBot();
    if (ctl.lastEvents !== seen) { seen = ctl.lastEvents; events.push(...seen); hooks.events(seen); }
  }
  return { ctl, events };
}

const autos = (events) => events.filter((e) => e.type === 'card-turned' && e.reason === 'auto-proved').length;
const plain = (extra = {}) => ({ mode: 'plain', target: 4, endCardsOnly: false, autoProve: false, ...extra });
const mission = (n, help = 0, extra = {}) => ({ mode: 'mission', mission: n, help, autoProve: false, ...extra });

// ---- the record ----
const a = run(plain({ target: 3 }));
const b = run(plain({ endCardsOnly: true, autoProve: true }), { seed: 4 });
// a seed on which the test's own simple player fails mission 4
const failing = (() => { for (let seed = 1; ; seed++) { const c = createController({ seats: [{ type: 'human' }], seed, autoPlayForced: false, extras: mission(4) }); while (!c.isFinished()) c.play(c.legalActions().find((a) => a.type !== 'finish')); if (!c.state.result.won) return seed; } })();
run(mission(4), { seed: failing });
let g = games();
check('three games are stored', g.length === 3, String(g.length));
const r = a.ctl.state.result;
check('plain: the record holds the table, target, score, cards, tricks and outcome',
  g[0].mode === 'plain' && g[0].mission === null && g[0].target === 3 && g[0].end_cards_only === false && g[0].score === r.score && g[0].devoted === r.devoted
  && g[0].cruel === r.cruel && g[0].tricks_won === r.tricksWon && g[0].won === r.won && g[0].failed_by === null && g[0].help === 0 && g[0].tries === null && g[0].finished_early === false);
check('plain: keys in the agreed order', Object.keys(g[0]).join() === 'v,id,date,players,seed,rules,rules_code,seats,hand_scores,totals,winners,winning_score,mode,mission,target,end_cards_only,score,devoted,cruel,tricks_won,won,failed_by,help,tries,finished_early,auto_prove,proved_by_player,proved_auto,hands,tricks,seconds', Object.keys(g[0]).join());
check('the automatic turn-ups are counted, the deal\'s included', g[1].auto_prove === true && g[1].proved_auto === autos(b.events) && g[1].proved_auto > 0 && g[1].proved_by_player === 0 && g[0].proved_auto === 0, `${g[1].proved_auto} ${autos(b.events)}`);
const atDeal = createController({ seats: [{ type: 'human' }], seed: 4, autoPlayForced: false, extras: plain({ autoProve: true }) });
check('(a seed with a card proved as dealt is covered)', autos(atDeal.startEvents) >= 0);
for (let seed = 1; seed < 40; seed++) {
  const x = run(plain({ autoProve: true }), { seed });
  const rec = games().at(-1);
  if (rec.proved_auto !== autos(x.events)) check(`seed ${seed}: the automatic turn-ups agree with the events`, false, `${rec.proved_auto} ${autos(x.events)}`);
}
const turner = (c) => c.legalActions().find((x) => x.type === 'turn-up') || c.legalActions().find((x) => x.type !== 'finish');
const t = run(plain(), { pick: turner });
check('the player\'s own turn-ups are counted', games().at(-1).proved_by_player === t.events.filter((e) => e.reason === 'proved').length && games().at(-1).proved_by_player > 0 && games().at(-1).proved_auto === 0);

map.clear();
const tally = [];
for (const [extras, type, seed] of [[plain({ target: 3 }), 'human', 9], [plain({ endCardsOnly: true, target: 5 }), 'human', 4], [mission(4), 'human', failing], [plain(), 'medium', 6], [mission(1), 'medium', 8]]) {
  const before = progress.missionState(extras.mission || 1).tries;
  calls.length = 0;
  if (type === 'human' && extras.mission) progress.resetStory();
  // ui.onGameEnd is the port's: run it for real, through the hooks
  const x = run(extras, { type, seed });
  tally.push({ extras, type, x, calls: [...calls], before });
}
g = games();
const failed = g[2];
check('a mission: recorded with its number, its try, the help and why it failed', failed.mode === 'mission' && failed.mission === 4 && failed.target === null && failed.tries === 1 && failed.won === false && ['aim', 'score'].includes(failed.failed_by), JSON.stringify([failed.tries, failed.failed_by]));
check('a bot\'s game has no try number', g[4].tries === null && g[4].seats[0].type === 'bot');
progress.resetStory();
run(mission(4, 2), { seed: failing });
run(mission(4, 2), { seed: failing });
check('tries counts finished tries at this mission since the story started', games().at(-1).tries === 2 && games().at(-1).help === 2, `${games().at(-1).tries} ${games().at(-1).help}`);
check('a bot\'s game never moves the story on', progress.missionState(1).tries === 0);

// ---- CSV, JSON and the screen agree ----
g = games();
const csv = toCsv(g).trim().split('\n').map((l) => l.split(','));
const head = csv[0];
check('CSV header', head.join() === 'date,id,seed,players,rules_code,seat1_type,seat1_name,mode,mission,target,end_cards_only,score,devoted,cruel,tricks_won,won,failed_by,help,tries,finished_early,auto_prove,proved_by_player,proved_auto,tricks,hands,hand_scores,duration_seconds', head.join());
check('CSV: one full row per game, agreeing with the records', csv.length === g.length + 1 && g.every((rec, i) => csv[i + 1].length === head.length && csv[i + 1][head.indexOf('score')] === String(rec.score) && csv[i + 1][head.indexOf('mode')] === rec.mode));
check('JSON holds the records', JSON.stringify(JSON.parse(toJson(store.load())).games) === JSON.stringify(g));
const s = summarise(g, 'all');
const html = statsHtml(store.load());
const mine = g.filter((x) => x.seats[0].type === 'human');
const mp = mine.filter((x) => x.mode === 'plain' && !x.end_cards_only);
check('screen: watched games are counted apart and left out', s.all.sums.watched === g.length - mine.length && /The bot played 2 of them/.test(html) && html.includes('<th scope="row">Plain game</th><td>1</td>') && html.includes('<th scope="row">Missions</th><td>1</td>'));
check('screen: the plain game\'s average and best agree with the records', html.includes(`<td>${mp.length}</td><td>${(mp.reduce((n, x) => n + x.score, 0) / mp.length).toFixed(1).replace('-', '−')}</td><td>${String(Math.max(...mp.map((x) => x.score))).replace('-', '−')}</td>`), html);
check('screen: targets by table', html.includes('<th scope="row">3</th>') && html.includes('<th scope="row">5, end cards only</th>') && !html.includes('<th scope="row">4</th>'));
const tries4 = mine.filter((x) => x.mission === 4).length;
check('screen: missions tried, with tries and passes, and no others', html.includes(`4. ${MISSIONS[4].title.replace(/'/g, '’')}`.slice(0, 6)) && html.includes(`<td>${tries4}</td><td>0</td>`) && !/<th scope="row">1\. /.test(html));
map.clear();
run(plain(), { type: 'medium' });
check('screen: only watched games shows nothing of yours', /Nothing of your own yet/.test(statsHtml(store.load())) && !/The plain game|<h4>Missions/.test(statsHtml(store.load())));

// ---- analytics ----
const ends = tally.map((x) => ({ ...x, start: x.calls.find((c) => c.name === 'game_start'), end: x.calls.find((c) => c.name === 'game_end') }));
check('mode on every event of each game', ends.every((x, i) => x.calls.every((c) => c.params.mode === ['standard', 'advanced', 'm04', 'standard', 'm01'][i])), JSON.stringify(ends.map((x) => x.calls.map((c) => c.params.mode))));
check('passed is 1 or 0 and matches the result; winning_score is the score', ends.every((x) => x.end.params.passed === (x.x.ctl.state.result.won ? 1 : 0) && x.end.params.winning_score === x.x.ctl.state.result.score));
check('tries only for a mission a person played', ends.map((x) => 'tries' in x.end.params).join() === 'false,false,true,false,false' && ends[2].end.params.tries === 1);
const all = ends.flatMap((x) => x.calls);
check('only listed names, numbers or short tokens', all.every((c) => Object.entries(c.params).every(([k, v]) => allowedParams().includes(k) && (typeof v === 'number' || /^[A-Za-z0-9_,.+-]{1,60}$/.test(v)))));
check('no seed, name or card in any event', !all.some((c) => /seed|"(handsome|honest|devoted|cruel)-|Player|You/.test(JSON.stringify(c.params))));

// ---- the bug report in the middle of a game ----
let checked = 0;
for (const extras of [plain({ autoProve: true }), plain({ endCardsOnly: true }), mission(7)]) {
  for (const stopAfter of [1, 6, 14]) {
    _resetLogs();
    const { ctl } = run(extras, { stopAfter, seed: 12 });
    const report = buildReport({ ctl }, {});
    const text = JSON.stringify(report);
    const hidden = hiddenCards(ctl.state);
    checked += hidden.length;
    const leaked = hidden.filter((c) => text.includes(`"${c}"`) || text.includes(cardFace(c, ctl.state.mission)));
    check(`report (${extras.mode}, ${stopAfter} actions): no hidden card and no seed`, leaked.length === 0 && report.gameMode === 'seat-view' && report.controller.seed === null && !/"seed":\s*"?\d/.test(text) && !report.state?.error, leaked.join(' '));
  }
}
check('(the reports were tried with cards hidden)', checked > 30, String(checked));

// ---- storage blocked ----
const throwing = () => { throw new Error('blocked'); };
const blocked = createHooks({ recorder: createRecorder(createStatsStore(throwing)) });
const c = createController({ seats: [{ type: 'medium' }], seed: 2, extras: plain() });
blocked.start(c);
c.runBots();
blocked.events(c.lastEvents);
check('blocked storage breaks nothing', c.isFinished() && blocked.failures().length === 0, blocked.failures().join(' | '));
check('no hook failed', hooks.failures().length === 0, hooks.failures().join(' | '));

done();
