// sim.mjs - plays the game headless with one bot and prints the average score and the passes.
//
//   node tests/sim.mjs [--games=1000] [--seed=1] [--bot=medium|easy] [--mode=plain|mission]
//        [--mission=1..16|all] [--target=3|4|5] [--end-cards-only=1] [--help-cards=0..8] [--workers=1..8]
//
// --mission implies --mode=mission; --mode=mission alone means all sixteen. --games is per mission.
// Deterministic: game i of a setup uses seeds derived from --seed, the setup and i, so the output is the same for
// the same arguments, whatever --workers is. Timing goes to stderr.

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startGame, applyAction, viewFor, makeRng, deriveSeed, MISSIONS, MISSION_COUNT } from '../src/engine/index.js';
import { getBot } from '../src/bots/index.js';

const SELF = fileURLToPath(import.meta.url);

/** One whole game, every step the bot's. Returns the final state and the actions taken. */
export function playGame({ bot, seed, extras, onAction }) {
  const { state } = startGame({ seed, players: 1, extras, manualSeats: [0] });
  const player = getBot(bot);
  const rng = makeRng(deriveSeed(seed, 'bot'));
  const actions = [];
  while (state.phase !== 'over') {
    if (actions.length >= 300) throw new Error(`no end after ${actions.length} actions (seed ${seed})`);
    const view = viewFor(state, 0);
    const action = player.chooseAction(view, rng);
    if (onAction) onAction(state, view, action);
    applyAction(state, action);
    actions.push(action);
  }
  return { state, actions };
}

export const seedOf = (seed, extras, i) => deriveSeed(seed, extras.mode === 'mission' ? `m${extras.mission}` : 'plain', i);

function runRange({ bot, seed, extras, from, to, step }) {
  const out = [];
  for (let i = from; i < to; i += step) {
    const { state } = playGame({ bot, seed: seedOf(seed, extras, i), extras });
    out.push({ i, score: state.result.score, won: state.result.won });
  }
  return out;
}

/** { games, mean, sd, ci (95% half width), passes, atLeast: { n: count } } for one setup. */
export async function runSim({ bot = 'medium', seed = 1, extras = { mode: 'plain' }, games = 1000, workers = 1 }) {
  let results;
  if (workers <= 1) results = runRange({ bot, seed, extras, from: 0, to: games, step: 1 });
  else {
    const parts = await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((ok, no) => {
      const t = new Worker(SELF, { workerData: { sim: { bot, seed, extras, from: w, to: games, step: workers } } });
      t.once('message', ok);
      t.once('error', no);
    })));
    results = parts.flat().sort((a, b) => a.i - b.i);
  }
  const mean = results.reduce((a, r) => a + r.score, 0) / games;
  const sd = Math.sqrt(results.reduce((a, r) => a + (r.score - mean) ** 2, 0) / Math.max(1, games - 1));
  const atLeast = Object.fromEntries([2, 3, 4, 5].map((n) => [n, results.filter((r) => r.score >= n).length]));
  return { games, mean, sd, ci: (1.96 * sd) / Math.sqrt(games), passes: results.filter((r) => r.won).length, atLeast };
}

export function parseArgs(argv) {
  const a = { games: 1000, seed: 1, bot: 'medium', mode: null, mission: null, target: 4, endCardsOnly: false, help: 0, workers: 1 };
  const names = { games: 'games', seed: 'seed', bot: 'bot', mode: 'mode', mission: 'mission', target: 'target', 'end-cards-only': 'endCardsOnly', 'help-cards': 'help', workers: 'workers' };
  for (const raw of argv) {
    const m = /^--([^=]+)=(.+)$/.exec(raw);
    if (!m || !names[m[1]]) throw new Error(`Bad argument "${raw}". Known: ${Object.keys(names).map((n) => `--${n}=`).join(' ')}`);
    const key = names[m[1]];
    if (key === 'bot' || key === 'mode') a[key] = m[2];
    else if (key === 'endCardsOnly') a[key] = m[2] !== '0';
    else if (key === 'mission' && m[2] === 'all') a[key] = 'all';
    else {
      a[key] = Number(m[2]);
      if (!Number.isInteger(a[key])) throw new Error(`--${m[1]} must be a whole number`);
    }
  }
  if (a.mode === null) a.mode = a.mission === null ? 'plain' : 'mission';
  if (!['plain', 'mission'].includes(a.mode)) throw new Error('--mode is plain or mission');
  if (a.mode === 'mission' && a.mission === null) a.mission = 'all';
  if (a.mission !== null && a.mission !== 'all' && !MISSIONS[a.mission]) throw new Error('--mission is 1 to 16 or all');
  if (a.games < 1) throw new Error('--games must be at least 1');
  if (a.workers < 1 || a.workers > 8) throw new Error('--workers is 1 to 8');
  getBot(a.bot);
  return a;
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const t0 = Date.now();
  console.log(`bot ${a.bot}, seed ${a.seed}, ${a.games} games`);
  if (a.mode === 'plain') {
    const extras = { mode: 'plain', target: a.target, endCardsOnly: a.endCardsOnly };
    const r = await runSim({ ...a, extras });
    const pc = (n) => `${((100 * n) / r.games).toFixed(1)}%`;
    console.log(`plain game${a.endCardsOnly ? ', end cards only' : ''}: average score ${r.mean.toFixed(2)} +/- ${r.ci.toFixed(2)} (sd ${r.sd.toFixed(2)})`);
    console.log(`passes at target ${a.target}: ${r.passes} of ${r.games} (${pc(r.passes)})`);
    console.log(`2+ ${pc(r.atLeast[2])}, 3+ ${pc(r.atLeast[3])}, 4+ ${pc(r.atLeast[4])}, 5+ ${pc(r.atLeast[5])}`);
  } else {
    const list = a.mission === 'all' ? Array.from({ length: MISSION_COUNT }, (_, i) => i + 1) : [a.mission];
    console.log('mission                          passes      average score');
    for (const n of list) {
      const r = await runSim({ ...a, extras: { mode: 'mission', mission: n, help: a.help } });
      console.log(`${String(n).padStart(2)} ${MISSIONS[n].title.padEnd(28)} ${String(r.passes).padStart(5)} ${`${((100 * r.passes) / r.games).toFixed(1)}%`.padStart(6)}   ${r.mean.toFixed(2)}`);
    }
  }
  console.error(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

if (!isMainThread && workerData && workerData.sim) parentPort.postMessage(runRange(workerData.sim));
else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`sim: ${e.message}`); process.exit(2); });
}
