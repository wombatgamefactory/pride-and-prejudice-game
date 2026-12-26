// qa-game.mjs - this game's release scenarios, on the copy of the site that would be published (served from its
// sub-path on a case-sensitive server). ui-game-browser.mjs covers the table and its controls and leak-browser.mjs
// the hidden suits, so these are the long journeys: the whole story in order, failing and the help that follows,
// the Letter both ways, end cards only, every refusal the page can show, a game by keyboard alone, and three widths.
// A Node copy of each game (the mirror, same seed) picks the deal and the moves; the page is driven by its controls.
//   node tests/qa/qa-game.mjs [--only=<part of a scenario name>]

import { createQa } from '../kit/qa/qa-lib.mjs';
import { startGame, perform, mirrorOf, settled, plain, mission, progressUpTo, PROGRESS_KEY } from '../leak-browser.mjs';
import { getBot } from '../../src/bots/index.js';
import { makeRng } from '../../src/kit/rng.js';
import { getActionBlockReason } from '../../src/engine/index.js';
import { curly } from '../../src/ui/text.js';

const qa = await createQa('game');

// ---------- the mirror ----------

/** Plays the mirror with a bot ('medium', or 'easy' for random moves). Returns the controller, the actions, the events. */
function mirrorGame(seed, extras, level = 'medium', until = null) {
  const ctl = mirrorOf(seed, extras);
  const bot = getBot(level);
  const rng = makeRng(`qa-${level}-${seed}`);
  const actions = [];
  const events = [];
  while (!ctl.isFinished() && actions.length < 300) {
    if (until && until(ctl, events)) break;
    const a = bot.chooseAction(ctl.view(0), rng);
    const res = ctl.play(a);
    if (!res.ok) throw new Error(res.error);
    actions.push(a);
    events.push(...res.events);
  }
  return { ctl, actions, events };
}

/** The first seed whose game satisfies `want`. */
function findSeed(extras, want, level = 'medium', until = null) {
  for (let seed = 1; seed < 1500; seed++) {
    const g = mirrorGame(seed, extras, level, until);
    if (want(g.ctl, g.events)) return { seed, ...g };
  }
  throw new Error(`no seed found for ${JSON.stringify(extras)}`);
}
const won = (ctl) => ctl.isFinished() && ctl.state.result.won;
const lost = (ctl) => ctl.isFinished() && !ctl.state.result.won;

// ---------- the page ----------

const story = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), PROGRESS_KEY);
const text = async (page, sel) => ((await page.locator(sel).count()) ? (await page.textContent(sel)).replace(/\s+/g, ' ').trim() : '');
const seed = async (page, value) => {
  await page.context().addInitScript(({ key, v }) => {
    if (!sessionStorage.getItem('seeded')) { localStorage.setItem(key, v); sessionStorage.setItem('seeded', '1'); }
  }, { key: PROGRESS_KEY, v: JSON.stringify(value) });
};

/** The setup page as it opens (no choices made), at a seed. */
async function openSetup(page, n) {
  // let the last screen's pictures arrive: leaving while one loads counts as a failed request
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.waitForLoadState('networkidle');
  await page.goto(`${qa.BASE}?seed=${n}&botdelay=0`);
  await page.waitForSelector('#setup-form');
}
async function clickThrough(page, actions) {
  for (const a of actions) await perform(page, a);
}

// ---------- 1. the story ----------
await qa.scenario('The whole story, sixteen missions in order from a clean browser', async () => {
  const page = await qa.newPage();
  let passed = 0;
  const wrong = [];
  for (let n = 1; n <= 16; n++) {
    const game = findSeed(mission(n), won);
    await openSetup(page, game.seed);
    if (n === 1) {
      // the first visit opens on the plain game
      if (!(await page.isChecked('input[name=mode][value=plain]'))) wrong.push('a first visit does not open on the plain game');
      await page.check('input[name=mode][value=mission]');
    }
    if (!(await page.isChecked(`input[name=mission][value="${n}"]`))) wrong.push(`mission ${n}: the setup page does not open on it`);
    if (n < 16 && !(await page.isDisabled(`input[name=mission][value="${n + 1}"]`))) wrong.push(`mission ${n + 1} is open before ${n} is passed`);
    await page.click('#start');
    await page.waitForSelector('.pp-hand');
    await clickThrough(page, game.actions);
    const head = await text(page, '#end-title');
    const button = await text(page, '.end--game [data-action=again]');
    const ok = head === (n === 16 ? 'The story is complete' : 'Mission passed') && button === (n === 16 ? 'Play again' : 'Next mission');
    const saved = (await story(page)).missions[n];
    if (ok && saved && saved.passed && saved.fails === 0) passed++;
    else wrong.push(`mission ${n}: "${head}" / "${button}" / ${JSON.stringify(saved)}`);
    if (n === 1) {
      await page.click('.end--game [data-action=again]');
      await page.waitForSelector('.pp-hand');
      if (!/Mission 2/.test(await text(page, '.pp-status'))) wrong.push('"Next mission" did not deal mission 2');
    }
    if (n === 16) await qa.shot(page, 'story-complete');
  }
  qa.check('every mission is started, finished, passed and saved in the page', passed === 16, wrong.join(' | '));
  qa.check('each opens only after the one before, and the setup page opens on the next after a reload', wrong.length === 0, wrong.join(' | '));
  await openSetup(page, 1);
  qa.check('after a reload all sixteen are shown as passed', /Passed: 16 of 16/.test(await text(page, '.pp-modes')) && (await page.locator('.pp-mis.is-passed').count()) === 16);
  await page.context().close();
});

// ---------- 2. failing, and the help ----------
await qa.scenario('Fail, help, try again, more help, pass, next', async () => {
  const page = await qa.newPage(1440, 1000);
  const first = findSeed(mission(1), lost, 'easy');
  await openSetup(page, first.seed);
  await page.check('input[name=mode][value=mission]');
  await page.click('#start');
  await page.waitForSelector('.pp-hand');
  await clickThrough(page, first.actions);
  const line = await text(page, '#end-line');
  qa.check('a failure says so, with the aim and the help to come', (await text(page, '#end-title')) === 'Mission failed' && /turn up 2 of her cards/.test(line), line);
  qa.check('the button is "Try again"', (await text(page, '.end--game [data-action=again]')) === 'Try again');
  await qa.shot(page, 'failed');
  await page.click('.end--game [data-action=again]');
  await page.waitForSelector('.pp-hand');
  qa.check('"Try again" asks for two of her cards', /2 left to choose/.test(await text(page, '.pp-prompt')));

  const second = findSeed(mission(1, 2), lost, 'easy');
  await openSetup(page, second.seed);
  qa.check('after a reload: still mission 1, one try, two cards to turn up', (await page.isChecked('input[name=mission][value="1"]')) && /Tries: 1\. Not passed yet\. You may turn up 2 of her cards first\./.test(await text(page, '#pp-brief')), await text(page, '#pp-brief'));
  await page.click('#start');
  await page.waitForSelector('.pp-hand');
  await clickThrough(page, second.actions);
  qa.check('a second failure offers four', /turn up 4 of her cards/.test(await text(page, '#end-line')), await text(page, '#end-line'));

  const third = findSeed(mission(1, 4), won);
  await openSetup(page, third.seed);
  await page.click('#start');
  await page.waitForSelector('.pp-hand');
  qa.check('the third try asks for four', /4 left to choose/.test(await text(page, '.pp-prompt')));
  await qa.shot(page, 'help-step');
  await clickThrough(page, third.actions);
  const saved = await story(page);
  qa.check('passing clears the help and opens mission 2', (await text(page, '#end-title')) === 'Mission passed' && saved.missions[1].passed && saved.missions[1].fails === 0 && saved.missions[1].tries === 3, JSON.stringify(saved.missions));
  await page.click('.end--game [data-action=again]');
  await page.waitForSelector('.pp-hand');
  qa.check('"Next mission" deals mission 2 with no help', /Mission 2/.test(await text(page, '.pp-status')) && !/left to choose/.test(await text(page, '.pp-prompt')));
  await page.context().close();
});

// ---------- 3. the Letter ----------
await qa.scenario('The Letter, turned by a move and by a play', async () => {
  for (const by of ['move', 'play']) {
    const opened = (ctl, events) => events.some((e) => e.type === 'letter-opened');
    const game = findSeed(mission(11), (ctl, events) => events.some((e) => e.type === 'letter-opened' && e.by === by), 'easy', opened);
    const page = await qa.newPage();
    await seed(page, progressUpTo(11));
    await startGame(page, qa.BASE, game.seed, mission(11));
    await clickThrough(page, game.actions.slice(0, -1));
    qa.check(`by a ${by}: before it, the Letter is sealed and Handsome is trumps`, (await page.locator('.pp-letter img[alt="The Letter, sealed"]').count()) === 1 && /Handsome is trumps/.test(await text(page, '.pp-status')));
    await perform(page, game.actions.at(-1));
    const log = await text(page, '.log__list');
    const words = by === 'move' ? /Honest is trumps from this trick on/ : /Honest is trumps from the next trick/;
    qa.check(`by a ${by}: it opens, Honest is trumps, the log says when`, (await page.locator('.pp-letter img[alt="The Letter, open"]').count()) === 1 && /Honest is trumps/.test(await text(page, '.pp-status')) && words.test(log), log.slice(0, 200));
    qa.check(`by a ${by}: the Honest men won since have their own pile`, (await page.locator('.pp-pile__name', { hasText: 'Since the Letter' }).count()) === 1);
    await qa.shot(page, `letter-by-${by}`);
    await page.context().close();
  }
});

// ---------- 4. end cards only ----------
await qa.scenario('End cards only, to the end', async () => {
  const extras = plain({ endCardsOnly: true });
  const game = mirrorGame(21, extras);
  const page = await qa.newPage();
  await startGame(page, qa.BASE, 21, extras);
  const mirror = mirrorOf(21, extras);
  const bad = [];
  let turned = 0;
  for (const a of game.actions) {
    const down = await page.$$eval('.pp-yours .pp-strip.is-down, .pp-yours .pp-endbox.is-down', (els) => els.map((e) => e.dataset.slot).sort());
    const want = mirror.state.columns.flatMap((col, c) => col.map((s, i) => (s.up ? null : `col-${c}-${i}`))).filter(Boolean).sort();
    if (JSON.stringify(down) !== JSON.stringify(want)) bad.push(`${down} / ${want}`);
    await perform(page, a);
    const res = mirror.play(a);
    turned += res.events.filter((e) => e.type === 'card-turned' && e.slot.startsWith('col')).length;
  }
  qa.check('the face-down places are the game\'s own at every step', bad.length === 0, bad.slice(0, 2).join(' | '));
  qa.check('covered cards turned up as they were uncovered', turned >= 6, String(turned));
  qa.check('the result says end cards only', /with end cards only/.test(await text(page, '#end-line')), await text(page, '#end-line'));
  await qa.shot(page, 'end-cards-only-end');
  await page.context().close();
});

// ---------- 5. refusals ----------
await qa.scenario('Every refusal the page can show says why', async () => {
  const reach = async (page, extras, want, progress = null) => {
    const game = findSeed(extras, want, 'medium', (ctl) => want(ctl));
    if (progress) await seed(page, progress);
    await startGame(page, qa.BASE, game.seed, extras);
    await clickThrough(page, game.actions);
    return game.ctl;
  };
  const cases = [
    ['she leads, a card is clicked', plain(), (c) => c.state.phase === 'move' && c.view(0).leader === 'mrs', (c) => ({ type: 'play', card: c.view(0).hand[0] })],
    ['you must follow suit', plain(), (c) => c.state.phase === 'play' && c.view(0).leader === 'mrs' && c.view(0).hand.some((card) => getActionBlockReason(c.state, { type: 'play', card })), (c) => ({ type: 'play', card: c.view(0).hand.find((card) => getActionBlockReason(c.state, { type: 'play', card })) })],
    ['who leads is not chosen yet', plain(), (c) => c.state.phase === 'lead', (c) => ({ type: 'play', card: c.view(0).hand[0] })],
    ['her cards are not chosen yet', mission(2, 2), (c) => c.state.phase === 'help', (c) => ({ type: 'play', card: c.view(0).hand[0] }), progressUpTo(2, { 2: 1 })],
    ['a card that is not proved', plain(), (c) => c.state.phase === 'move', (c) => ({ type: 'turn-up', slot: c.view(0).row.find((s) => !s.card && !c.view(0).proved.includes(s.slot)).slot })],
  ];
  for (const [label, extras, want, pick, progress] of cases) {
    const page = await qa.newPage();
    const ctl = await reach(page, extras, want, progress);
    const action = pick(ctl);
    const reason = curly(getActionBlockReason(ctl.state, action));
    const before = await page.evaluate(() => document.querySelector('.pp-table').textContent);
    const target = action.type === 'play' ? `.hand .card[data-card="${action.card}"]` : `button[data-slot="${action.slot}"]`;
    await page.click(target, { force: true });
    await settled(page);
    const note = await text(page, '#note');
    qa.check(`${label}: "${reason}"`, note === reason && !/handsome|honest|devoted|cruel/i.test(action.type === 'turn-up' ? note : ''), `the page says "${note}"`);
    qa.check(`${label}: nothing on the table changed`, before === (await page.evaluate(() => document.querySelector('.pp-table').textContent)));
    await page.context().close();
  }
});

// ---------- 6. keyboard only ----------
await qa.scenario('A mission with help by keyboard alone', async () => {
  const extras = mission(4, 2);
  const game = findSeed(extras, won);
  const page = await qa.newPage(1440, 900);
  await seed(page, { ...progressUpTo(4, { 4: 1 }), last: { mode: 'mission', mission: 4 } });
  await openSetup(page, game.seed);
  let presses = 0;
  /** Tab (never a mouse) until the focused element matches `test`. */
  const tabTo = async (test, arg) => {
    for (let k = 0; k < 250; k++) {
      if (await page.evaluate(test, arg)) return true;
      await page.keyboard.press('Tab');
      presses++;
    }
    return false;
  };
  qa.check('Tab reaches the chosen mission', await tabTo(() => document.activeElement.name === 'mission'));
  await page.keyboard.press('ArrowLeft');
  qa.check('an arrow moves to another open mission and shows its card', /Mission 3/.test(await text(page, '#pp-brief')), await text(page, '#pp-brief'));
  await page.keyboard.press('ArrowRight');
  qa.check('Tab reaches Start', await tabTo(() => document.activeElement.id === 'start'));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.pp-hand');

  const want = (a) => {
    const el = document.activeElement;
    if (a.type === 'play') return !!el.dataset && el.dataset.card === a.card;
    if (!el.dataset || !el.dataset.decision) return false;
    const d = JSON.parse(el.dataset.decision);
    return ['type', 'from', 'to', 'slot', 'who'].every((k) => d[k] === a[k]);
  };
  const stuck = [];
  const lostFocus = [];
  const used = new Set();
  for (const a of game.actions) {
    if (await page.locator('.pp-decided [data-option="play-on"]').count()) {
      if (await tabTo(() => document.activeElement.dataset.option === 'play-on')) await page.keyboard.press('Enter');
    }
    if (!(await tabTo(want, a))) { stuck.push(JSON.stringify(a)); break; }
    await page.keyboard.press('Enter');
    await settled(page);
    used.add(a.type);
    if (await page.evaluate(() => document.activeElement === document.body && !document.querySelector('.end--game'))) lostFocus.push(a.type);
  }
  qa.check('focus never drops back to the top of the page', lostFocus.length === 0, `after: ${lostFocus.join(', ')}`);
  qa.check(`every action reached and made with Tab and Enter (${[...used].sort().join(', ')})`, stuck.length === 0 && used.has('help') && used.has('play'), stuck.join(' '));
  qa.note(`keyboard: ${game.actions.length} actions, ${presses} Tab presses, focus left on the page body ${lostFocus.length} times`);
  qa.check('the game is won and the focus is on the end of it', (await text(page, '#end-title')) === 'Mission passed' && (await page.evaluate(() => !!document.activeElement.closest('.end--game'))));
  qa.check('Tab reaches "Next mission" and Enter takes it', await tabTo(() => document.activeElement.dataset.action === 'again'));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.pp-hand');
  qa.check('mission 5 is dealt', /Mission 5/.test(await text(page, '.pp-status')));
  await page.context().close();
});

// ---------- 7. widths ----------
await qa.scenario('1440, 1024 and 390 px: setup, a long game, a decided mission, the end, How to play', async () => {
  const extras = mission(11);
  const game = findSeed(extras, (ctl, events) => ctl.isFinished() && events.some((e) => e.type === 'mission-decided') && events.some((e) => e.type === 'letter-opened'), 'easy');
  const at = game.actions.length - 3;
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
    const page = await qa.newPage(width, height);
    await seed(page, progressUpTo(16));
    const fits = async (what) => {
      const over = await qa.overflow(page);
      qa.check(`${width} px, ${what}: no sideways scroll`, over <= 0, `${over} px`);
      await qa.shot(page, `${what}-${width}`, { fullPage: true });
    };
    await openSetup(page, game.seed);
    await page.check('input[name=mode][value=mission]');
    await page.check('input[name=mission][value="11"]');
    await fits('setup, the story');
    await startGame(page, qa.BASE, game.seed, extras);
    await clickThrough(page, game.actions.slice(0, at));
    await fits('late in mission 11');
    qa.check(`${width} px: no suit or man's name on a card is cut short`, await page.$$eval('.pp-word', (els) => els.filter((e) => e.offsetParent).every((e) => e.scrollWidth <= e.clientWidth)));
    // every button of the game can be brought on screen clear of the report button
    const covered = await page.evaluate(() => {
      const bug = document.getElementById('bug-button');
      const out = [];
      for (const b of document.querySelectorAll('.pp-handbox button')) {
        b.scrollIntoView({ block: 'center', inline: 'nearest' });
        const r = b.getBoundingClientRect();
        if (bug && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === bug) out.push(b.textContent.trim().slice(0, 30));
      }
      return out;
    });
    qa.check(`${width} px: the report button hides no control`, covered.length === 0, covered.join(', '));
    await page.locator('[data-action=open-rules]:visible').first().click();
    await fits('how to play');
    await page.keyboard.press('Escape');
    await clickThrough(page, game.actions.slice(at));
    await fits('the end');
    await page.context().close();
  }
});

qa.check('no console errors or warnings, no failed requests', qa.problems.length === 0, qa.problems.slice(0, 4).join(' | '));
await qa.report('qa-game');
