// sim-check.mjs - the simulator (sim.mjs): the same arguments give the same numbers, however many workers,
// and bad arguments are refused. Exit 1 on any failure; a few seconds.

import { runSim, parseArgs, playGame, seedOf } from './sim.mjs';
import { suite, same, throws } from './lib.mjs';

const { check, done } = suite('sim-check');

for (const extras of [{ mode: 'plain', target: 4 }, { mode: 'mission', mission: 13 }]) {
  const name = extras.mode === 'plain' ? 'plain' : `mission ${extras.mission}`;
  const one = await runSim({ bot: 'medium', seed: 3, extras, games: 120 });
  const two = await runSim({ bot: 'medium', seed: 3, extras, games: 120 });
  const four = await runSim({ bot: 'medium', seed: 3, extras, games: 120, workers: 4 });
  const other = await runSim({ bot: 'medium', seed: 4, extras, games: 120 });
  check(`${name}: the same seed gives the same result twice`, same(one, two));
  check(`${name}: four workers give the same result as one`, same(one, four));
  check(`${name}: another seed gives another result`, !same(one, other));
  const easy = await runSim({ bot: 'easy', seed: 3, extras, games: 120 });
  check(`${name}: Easy is deterministic too`, same(easy, await runSim({ bot: 'easy', seed: 3, extras, games: 120 })));
}

{
  const seed = seedOf(3, { mode: 'plain' }, 0);
  check('a game replays action for action', same(playGame({ bot: 'easy', seed, extras: { mode: 'plain' } }).actions, playGame({ bot: 'easy', seed, extras: { mode: 'plain' } }).actions));
}

{
  const a = parseArgs(['--mission=4', '--games=10', '--bot=easy']);
  check('arguments: --mission implies the mission mode', a.mode === 'mission' && a.mission === 4 && a.games === 10 && a.bot === 'easy');
  check('arguments: --mode=mission alone means all sixteen', parseArgs(['--mode=mission']).mission === 'all');
  check('arguments: no arguments is the plain game with Medium', parseArgs([]).mode === 'plain' && parseArgs([]).bot === 'medium');
  const bad = [['--mission=17'], ['--bot=hard'], ['--workers=9'], ['--games=0'], ['--nonsense=1'], ['--mode=story']];
  check('arguments: bad values are refused', bad.every((args) => throws(() => parseArgs(args))));
}

done();
