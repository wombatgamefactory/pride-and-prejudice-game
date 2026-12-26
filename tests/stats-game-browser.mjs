// stats-game-browser.mjs - this game's statistics, events and bug report in the real page. Two plain games, a failed
// mission and a watched game are played; the screen, the CSV, the JSON and the events must agree. Then a report in the
// middle of a game, and a game with storage blocked.
// Needs Playwright; prints SKIPPED without it, or exits 1 with --require.
// --shots=<folder> saves the stats screen at 1440 and 390 px (a file already there is left alone).

import fs from 'node:fs';
import path from 'node:path';
import { suite } from './lib.mjs';
import { requireChromium, serveRepo } from './kit/browser-lib.mjs';
import { STORED_NAMES } from './game-support.mjs';
import { ROOT, openPage, startGame, perform, mirrorOf, settled, plain, mission, progressUpTo } from './leak-browser.mjs';
import { allowedParams } from '../src/kit/analytics.js';
import { cardFace, hiddenCards } from '../src/engine/index.js';

const { check, done } = suite('stats-game-browser');
const shots = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8);
const chromium = await requireChromium('stats-game-browser');
const { base, close } = await serveRepo(ROOT);
const browser = await chromium.launch();
const problems = [];

const first = (ctl) => ctl.legalActions().find((a) => a.type !== 'finish');
const events = (page) => page.evaluate(() => (window.dataLayer || []).filter((a) => a[0] === 'event').map((a) => ({ name: a[1], params: { ...a[2] } })));

/** Plays one whole game by clicking, beside its mirror. */
async function game(page, seed, extras) {
  await startGame(page, base, seed, extras);
  const ctl = mirrorOf(seed, extras);
  for (let k = 0; k < 300 && !ctl.isFinished(); k++) {
    const a = first(ctl);
    await perform(page, a);
    ctl.play(a);
  }
  await page.waitForSelector('.end--game');
  return { ctl, events: await events(page) };
}

/** A seed on which the test's simple player loses mission 4. */
let lost = 1;
for (; ; lost++) {
  const c = mirrorOf(lost, mission(4));
  while (!c.isFinished()) c.play(first(c));
  if (!c.state.result.won) break;
}

const openStats = async (page) => {
  await page.goto(`${base}?botdelay=0`);
  await page.click('#topnav-links [data-action=open-stats]');
  await page.waitForSelector('.dialog .st');
};

const page = await openPage(browser, { problems, progress: progressUpTo(4) });
const played = [await game(page, 9, plain({ target: 3 })), await game(page, 4, plain({ endCardsOnly: true, autoProve: true })), await game(page, lost, mission(4))];
await startGame(page, base, 7, plain(), { watch: true });
await page.waitForSelector('.end--game', { timeout: 30000 });
const watched = await events(page);

await openStats(page);
const screen = await page.textContent('.dialog');
const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).games, STORED_NAMES.storeKey);
const save = async (what) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(`[data-action=export-${what}]`)]);
  return fs.readFileSync(await dl.path(), 'utf8');
};
const csv = (await save('csv')).trim().split('\n').map((l) => l.split(','));
const json = JSON.parse(await save('json'));
const col = (i, name) => csv[i + 1][csv[0].indexOf(name)];

check('four games stored, the last by the bot', stored.length === 4 && stored[3].seats[0].type !== 'human' && stored[3].tries === null);
check('the records match the games', played.every((p, i) => stored[i].score === p.ctl.state.result.score && stored[i].won === p.ctl.state.result.won));
check('the failed mission is recorded with its try', stored[2].mission === 4 && stored[2].won === false && stored[2].tries === 2, `tries ${stored[2].tries}`); // one try was already in the seeded story
check('the option\'s turn-ups are recorded', stored[1].auto_prove === true && stored[1].proved_auto > 0);
check('CSV and JSON hold the same four games', csv.length === 5 && JSON.stringify(json.games) === JSON.stringify(stored)
  && stored.every((g, i) => col(i, 'score') === String(g.score) && col(i, 'won') === (g.won ? 'yes' : 'no') && col(i, 'mode') === g.mode));
const minus = (s) => String(s).replace('-', '−');
check('the screen: four played, the bot\'s left out', /^\s*4 games played/.test(await page.textContent('.st__lead')) && /bot played 1 of them/.test(screen) && /Watched: the bot played/.test(screen));
const rows = await page.$$eval('.pp-stats tbody tr', (trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.replace(/\s*\(small sample\)/, '').trim()).join('|')));
const [a, b] = stored;
check('the screen: the two plain tables agree with the records',
  rows.includes(`All face up|1|${minus(a.score.toFixed(1))}|${minus(a.score)}`) && rows.includes(`End cards only|1|${minus(b.score.toFixed(1))}|${minus(b.score)}`)
  && rows.includes(`3|1|${a.won ? '1 (100%)' : '0 (0%)'}`) && rows.includes(`4, end cards only|1|${b.won ? '1 (100%)' : '0 (0%)'}`), rows.join(' ; '));
check('the screen: the one mission tried, and no other', rows.filter((r) => /^\d+\. /.test(r)).length === 1 && rows.some((r) => r.startsWith('4. ') && r.endsWith('|1|0')), rows.join(' ; '));

const all = [...played.flatMap((p) => p.events), ...watched];
const ends = [...played.map((p) => p.events), watched].map((e) => e.find((x) => x.name === 'game_end').params);
check('events: mode, passed and tries', ends.map((e) => e.mode).join() === 'standard,advanced,m04,standard'
  && ends.every((e, i) => e.passed === (stored[i].won ? 1 : 0) && e.winning_score === stored[i].score) && ends.map((e) => e.tries ?? '-').join() === '-,-,2,-', JSON.stringify(ends));
check('events: only listed names, numbers or short tokens', all.every((c) => Object.entries(c.params).every(([k, v]) => allowedParams().includes(k) && (typeof v === 'number' || /^[A-Za-z0-9_,.+-]{1,60}$/.test(v)))));

if (shots) {
  fs.mkdirSync(shots, { recursive: true });
  // a few more, so the screen shows what a player would see
  await game(page, 12, plain());
  await game(page, 5, mission(1));
  await game(page, 6, mission(2));
  for (const [name, width, height] of [['16-stats-desk.png', 1440, 1000], ['16-stats-phone.png', 390, 1200]]) {
    await page.setViewportSize({ width, height });
    await openStats(page);
    const file = path.join(shots, name);
    if (!fs.existsSync(file)) await page.screenshot({ path: file });
    check(`${width} px: the stats screen does not scroll sideways`, await page.evaluate(() => [document.documentElement, document.querySelector('.dialog')].every((e) => e.scrollWidth <= e.clientWidth + 1)));
  }
}
await page.context().close();

// ---------- a report in the middle of a game ----------
{
  const p = await openPage(browser, { problems });
  await startGame(p, base, 12, plain({ endCardsOnly: true }));
  const ctl = mirrorOf(12, plain({ endCardsOnly: true }));
  for (let k = 0; k < 7; k++) { const x = first(ctl); await perform(p, x); ctl.play(x); }
  await settled(p);
  await p.click('#bug-button');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#bug-form button[type=submit]')]);
  const text = fs.readFileSync(await dl.path(), 'utf8');
  const report = JSON.parse(text);
  const hidden = hiddenCards(ctl.state);
  check('report: the seat\'s view, no seed, no hidden card', hidden.length > 10 && report.gameMode === 'seat-view' && report.controller.seed === null
    && !report.environment.url.includes('seed') && hidden.every((c) => !text.includes(`"${c}"`) && !text.includes(cardFace(c, null))));
  await p.context().close();
}

// ---------- storage blocked ----------
{
  const p = await openPage(browser, { problems });
  await p.context().addInitScript(() => Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } }));
  const { ctl, events: sent } = await game(p, 9, plain());
  check('storage blocked: the game plays to the end and its events go', ctl.isFinished() && sent.some((e) => e.name === 'game_end'));
  await openStats(p);
  check('storage blocked: the screen says no games', /No games recorded yet/.test(await p.textContent('.dialog')));
  await p.context().close();
}

check('no page errors', problems.length === 0, problems.slice(0, 3).join(' | '));
await browser.close();
await close();
done();
