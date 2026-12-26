// ui-game-browser.mjs - the table, the missions and the story in the real page, by mouse, touch and keyboard.
// A Node copy of each game (the mirror, same seed) finds the states to test and names the move to make.
// Needs Playwright; prints SKIPPED without it, or exits 1 with --require. Flags: --part=play,layout,flows.

import { suite } from './lib.mjs';
import { requireChromium, serveRepo, partFilter } from './kit/browser-lib.mjs';
import { STORED_NAMES } from './game-support.mjs';
import { ROOT, PROGRESS_KEY, openPage, startGame, perform, mirrorOf, settled, plain, mission, progressUpTo, player } from './leak-browser.mjs';

const { check, done } = suite('ui-game-browser');
const part = partFilter();
const chromium = await requireChromium('ui-game-browser');
const { base, close } = await serveRepo(ROOT);
const browser = await chromium.launch();
const problems = [];

const first = (ctl) => ctl.legalActions().filter((a) => a.type !== 'finish' && !(a.type === 'help' && ctl.view(0).proved.includes(a.slot)))[0];
const links = (ctl) => ctl.legalActions().filter((a) => a.type === 'link').sort((a, b) => ctl.view(0).columns[b.to].length - ctl.view(0).columns[a.to].length)[0];
const digger = (ctl) => links(ctl) || first(ctl);

/** A seed for which `policy` reaches `want`, and how many actions it takes. */
function find(extras, want, policy = digger) {
  for (let seed = 1; seed < 600; seed++) {
    const ctl = mirrorOf(seed, extras);
    for (let k = 0; k < 200 && !ctl.isFinished(); k++) {
      if (want(ctl)) return { seed, steps: k };
      ctl.play(policy(ctl));
      if (ctl.isFinished() && want(ctl)) return { seed, steps: k + 1 };
    }
  }
  throw new Error('no seed reaches that state');
}

/** Opens a page, starts the game and clicks through `steps` actions. Returns { page, ctl }. */
async function reach(extras, { seed, steps }, { policy = digger, ...opts } = {}) {
  const touch = !!(opts.size && opts.size[0] < 700);
  const page = await openPage(browser, { problems, touch, ...opts });
  await startGame(page, base, seed, extras);
  const ctl = mirrorOf(seed, extras);
  await play(page, ctl, steps, policy, touch);
  return { page, ctl };
}

async function play(page, ctl, steps, policy = digger, touch = false) {
  for (let k = 0; k < steps && !ctl.isFinished(); k++) {
    const a = policy(ctl);
    await perform(page, a, { touch });
    ctl.play(a);
  }
}

const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{"games":[]}').games, STORED_NAMES.storeKey);
const story = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), PROGRESS_KEY);
const rect = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top + window.scrollY, bottom: r.bottom + window.scrollY, left: r.left, right: r.right, width: r.width }; }, sel);

// ---------- whole games ----------
if (part('play')) {
  for (const [label, size] of [['1440 px', [1440, 900]], ['390 px', [390, 844]]]) {
    for (const [name, extras] of [['a plain game', plain()], ['mission 1', mission(1)], ['mission 4', mission(4)], ['mission 7', mission(7)], ['mission 11', mission(11)]]) {
      const { page, ctl } = await reach(extras, { seed: 9, steps: 200 }, { size, progress: progressUpTo(16), policy: player(9) });
      const games = await stored(page);
      check(`${label}: ${name} played to the end by ${size[0] < 700 ? 'touch' : 'clicking'}, and recorded as the mirror has it`, ctl.isFinished() && (await page.locator('.end--game').count()) === 1
        && games.at(-1).mode === extras.mode && games.at(-1).mission === (extras.mission ?? null) && games.at(-1).totals[0] === ctl.state.result.score && (await noSideways(page)));
      await page.context().close();
    }
  }
}

// ---------- layout ----------
if (part('layout')) {
  const long = find(plain(), (c) => Math.max(...c.state.columns.map((x) => x.length)) >= 9 && c.state.phase === 'move');
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const { page } = await reach(plain(), long, { size: [w, h] });
    check(`${w} px, a column of nine or more: nothing scrolls sideways`, await noSideways(page));
    if (w === 1440) {
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      check('1440 x 900: the whole table, with the long column, fits without scrolling', height <= 900, `${height} px`);
    } else {
      const row = await rect(page, '.pp-her'); const now = await rect(page, '.pp-now'); const cols = await rect(page, '.pp-yours');
      check('390 px: her row, then the step and its buttons, then your columns, close together', row.bottom <= now.top && now.bottom <= cols.top && cols.top - row.top < 500, JSON.stringify({ row: row.top, now: now.top, cols: cols.top }));
    }
    const slotW = await page.$$eval('.pp-her [data-slot]', (els) => Math.min(...els.map((e) => e.getBoundingClientRect().width)));
    const cardW = await page.$$eval('.pp-hand .card, .pp-hand .pp-end', (els) => Math.min(...els.map((e) => e.getBoundingClientRect().width)));
    check(`${w} px: her cards are at least 30 px wide and yours at least 60 px`, slotW >= 30 && cardW >= 60, `${slotW} ${cardW}`);
    check(`${w} px: every covered card shows its number in its own strip, inside it`, await page.$$eval('.pp-strip', (els) => els.length > 5 && els.every((e) => { const n = e.querySelector('.pp-n'); const a = n.getBoundingClientRect(); const b = e.getBoundingClientRect(); return n.textContent.length > 0 && a.width > 0 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && a.left >= b.left && a.right <= b.right; })));
    check(`${w} px: every won and lost card shows its number and suit icon`, await page.$$eval('.pp-chip', (els) => els.length > 3 && els.every((e) => e.querySelector('b').getBoundingClientRect().width > 0 && e.querySelector('.pp-icon').getBoundingClientRect().width >= 10)));
    await page.context().close();
  }
  const { page } = await reach(plain(), { seed: 11, steps: 0 }, { size: [390, 844] });
  const rows = await page.$$eval('.pp-rowline', (els) => els.map((e) => ({ n: e.children.length, first: e.firstElementChild.textContent.trim(), last: e.lastElementChild.textContent.trim(), top: e.getBoundingClientRect().top })));
  check('390 px: her sixteen cards sit on two lines, broken between numbers', rows.length === 2 && rows[0].n + rows[1].n === 16 && rows[1].top > rows[0].top && rows[0].last !== rows[1].first, JSON.stringify(rows));
  // the longest suit name fits its card wherever it is drawn: in your columns and in the trick
  {
    const at = find(plain(), (c) => c.view(0).tricks.some((t) => t.plays.some((p) => p.card === 'handsome-7')) && c.view(0).tricks.at(-1).plays.some((p) => p.card === 'handsome-7'), first);
    const wide = await reach(plain(), at, { policy: first });
    check('1440 px: no suit name on a card is cut short', await wide.page.$$eval('.pp-word', (els) => els.filter((e) => e.offsetParent && e.textContent === 'Handsome').length > 0 && els.filter((e) => e.offsetParent).every((e) => e.scrollWidth <= e.clientWidth)));
    await wide.page.context().close();
  }
  const size = await page.$eval('.pp-hand .card', (e) => e.getBoundingClientRect().width);
  check('390 px: the start of a game shows her row, the step and your end cards on one screen', (await rect(page, '.pp-hand .card')).bottom <= 844 && size >= 60);
  await page.context().close();
}

// ---------- the controls, the story and the setup page ----------
if (part('flows')) {
  // a move is its own control; the card's own click plays it
  for (const type of ['link', 'jane']) {
    const at = find(plain(), (c) => c.legalActions().some((a) => a.type === type), first);
    const { page, ctl } = await reach(plain(), at, { policy: first });
    const action = ctl.legalActions().find((a) => a.type === type);
    const before = await page.locator('.pp-move').count();
    await perform(page, action);
    ctl.play(action);
    check(`a ${type === 'link' ? 'link' : 'card given to Jane'} is made with its own button, not by clicking the card`, before > 0 && ctl.state.measures[type === 'link' ? 'links' : 'janes'] === 1
      && (await page.locator('.pp-move').count()) === 0 && /You (link|give Jane)/.test(await page.textContent('.log__list')));
    await page.context().close();
  }
  // a proved card turns up on a click, and an unproved one says why not, by mouse and by keyboard
  {
    const at = find(plain(), (c) => c.view(0).proved.some((s) => s.startsWith('row')), first);
    const { page, ctl } = await reach(plain(), at, { policy: first });
    const slot = ctl.view(0).proved.find((s) => s.startsWith('row'));
    const marked = await page.$$eval('.pp-her button.pp-slot', (els, s) => { const strip = (e) => e.outerHTML.replace(/data-(slot|key)="[^"]*"|data-decision="[^"]*"|aria-label="[^"]*"|src="[^"]*"|alt="[^"]*"|data-asset="[^"]*"|data-label="[^"]*"|>\d\.?</g, ''); const a = els.find((e) => e.dataset.slot === s); const others = els.filter((e) => e !== a && !e.classList.contains('is-next') && !e.classList.contains('is-answer')); return !others.some((e) => strip(e) === strip(a)) && !a.classList.contains('is-next'); }, slot);
    check('a proved card looks like any other face-down card until it is clicked', marked === false);
    await page.click(`button[data-slot="${slot}"]`);
    await settled(page);
    ctl.play({ type: 'turn-up', slot });
    check('clicking a proved card turns it up where it lies', (await page.locator(`.pp-her [data-slot="${slot}"].is-up`).count()) === 1);
    const unproved = await page.$$eval('.pp-her button.pp-slot', (els, p) => els.map((e) => e.dataset.slot).filter((s) => !p.includes(s)), ctl.view(0).proved);
    await page.focus(`button[data-slot="${unproved[0]}"]`);
    await page.keyboard.press('Enter');
    check('Enter on an unproved card says why not, and keeps the keyboard\'s place', /^Not proved yet: you have seen (none|one|two) of the other three \ds\.$/.test(await page.textContent('#note'))
      && await page.evaluate((s) => document.activeElement && document.activeElement.dataset.slot === s, unproved[0]));
    await page.context().close();
  }
  // every refusal says why
  {
    const at = find(plain(), (c) => c.state.phase === 'move' && c.view(0).leader === 'mrs', first);
    const { page } = await reach(plain(), at, { policy: first });
    await page.click('.hand .card.is-blocked >> nth=0', { force: true });
    check('clicking a card while she leads says to move or choose "No move"', /Make your move, or choose “No move: turn her card up”/.test(await page.textContent('#note')), await page.textContent('#note'));
    await page.context().close();
  }
  // the help step: choose two of her cards, with the count going down
  {
    const progress = progressUpTo(4, { 4: 1 });
    const { page, ctl } = await reach(mission(4, 2), { seed: 8, steps: 0 }, { progress });
    check('help: the step asks for two of her cards', /2 left to choose/.test(await page.textContent('.pp-prompt')) && (await page.locator('.hand .card.is-legal').count()) === 0);
    for (const left of [1, 0]) {
      const a = ctl.legalActions().find((x) => x.type === 'help' && !ctl.view(0).proved.includes(x.slot));
      await perform(page, a);
      ctl.play(a);
      check(`help: ${left} left after a choice`, left ? /1 left to choose/.test(await page.textContent('.pp-prompt')) : ctl.state.phase === 'move' && /You lead\./.test(await page.textContent('.pp-prompt')));
    }
    await page.context().close();
  }
  // decided early: "Play on" closes the message, "Finish here" ends it; then try again with help, and the story is saved
  {
    const at = find(mission(4), (c) => c.state.decided && c.state.decided.result === 'failed' && c.state.trickNo < 14, first);
    const { page, ctl } = await reach(mission(4), at, { policy: first, progress: progressUpTo(4) });
    check('a mission decided early says so, with "Finish here" and "Play on"', /can no longer be passed/.test(await page.textContent('.pp-decided')) && (await page.locator('.pp-decided .pp-finish').count()) === 1 && (await page.locator('[data-option="play-on"]').count()) === 1);
    await page.click('[data-option="play-on"]');
    check('"Play on" just closes the message', (await page.locator('.pp-decided').count()) === 0 && (await page.locator('.end--game').count()) === 0 && ctl.state.phase !== 'over');
    await play(page, ctl, 2, first);
    check('it stays closed, and the way out stays beside the mission', (await page.locator('.pp-decided').count()) === 0 && (ctl.isFinished() || (await page.locator('.pp-mission .pp-finish').count()) === 1));
    if (!ctl.isFinished()) { await perform(page, { type: 'finish' }); ctl.play({ type: 'finish' }); }
    check('"Finish here" ends the game as failed, with "Try again"', (await page.locator('.end--game[data-won="no"]').count()) === 1 && (await page.textContent('#end-title')) === 'Mission failed' && (await page.textContent('.end--game [data-action=again]')) === 'Try again');
    check('the failed try is saved', (await story(page)).missions[4].fails === 1);
    await page.click('.end--game [data-action=again]');
    await page.waitForSelector('.pp-hand');
    check('"Try again" deals mission 4 again with two of her cards to choose', /2 left to choose/.test(await page.textContent('.pp-prompt')) && /Mission 4/.test(await page.textContent('.pp-status')));
    await page.reload();
    await page.waitForSelector('#setup-form');
    check('after a reload the setup page opens on mission 4, one try, and locked missions can\'t be picked', (await page.isChecked('input[name=mode][value=mission]')) && (await page.isChecked('input[name=mission][value="4"]'))
      && (await page.isDisabled('input[name=mission][value="6"]')) && /2 tries/.test(await page.textContent('.pp-missions')) && /turn up 2 of her cards/.test(await page.textContent('#pp-brief')));
    await page.check('input[name=mission][value="2"]');
    check('choosing a passed mission shows its card', /Mission 2: Jane is ill/.test(await page.textContent('#pp-brief')));
    page.once('dialog', (d) => d.dismiss());
    await page.click('[data-name="reset-story"]');
    check('"Start the story again" asks first, and does nothing if refused', !(await page.isDisabled('input[name=mission][value="4"]')));
    page.once('dialog', (d) => d.accept());
    await page.click('[data-name="reset-story"]');
    check('agreed, it locks every mission but the first', (await page.isDisabled('input[name=mission][value="2"]')) && (await page.isChecked('input[name=mission][value="1"]')));
    await page.context().close();
  }
  // passing offers the next mission
  {
    const at = find(mission(1), (c) => c.isFinished() && c.state.result.won, player(1));
    const policy = player(1);
    // the policy draws from a random stream, so find() and the page must each start it afresh
    let seed = 0; let ctl = null;
    for (seed = 1; seed < 200 && !(ctl && ctl.state.result && ctl.state.result.won); seed++) { ctl = mirrorOf(seed, mission(1)); const p = player(seed); while (!ctl.isFinished()) ctl.play(p(ctl)); }
    seed -= 1;
    const opened = await reach(mission(1), { seed, steps: 200 }, { policy: player(seed) });
    const page = opened.page;
    check('a passed mission says so and offers the next', !!at && !!policy && (await page.locator('.end--game[data-won="yes"]').count()) === 1 && (await page.textContent('#end-title')) === 'Mission passed' && (await page.textContent('.end--game [data-action=again]')) === 'Next mission');
    await page.click('.end--game [data-action=again]');
    await page.waitForSelector('.pp-hand');
    check('"Next mission" deals mission 2', /Mission 2/.test(await page.textContent('.pp-status')) && (await story(page)).missions[1].passed === true);
    // a new visit after the pass, before mission 2 was ever started
    await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); s.last.mission = 1; localStorage.setItem(k, JSON.stringify(s)); }, PROGRESS_KEY);
    await page.reload();
    await page.waitForSelector('#setup-form');
    check('after a reload, a passed mission gives way to the next', await page.isChecked('input[name=mission][value="2"]'));
    await page.context().close();
  }
  // a watched game changes nothing in the story
  {
    const page = await openPage(browser, { problems, progress: progressUpTo(3) });
    await startGame(page, base, 4, mission(2), { watch: true });
    await page.waitForSelector('.end--game', { timeout: 60000 });
    const s = await story(page);
    check('a watched game leaves the story alone and offers no next mission', s.missions[2].tries === 1 && s.missions[2].passed && s.last === null && (await page.textContent('.end--game [data-action=again]')) === 'Play again');
    await page.context().close();
  }
  // storage blocked: the story still runs for the visit
  {
    const page = await openPage(browser, { problems });
    await page.context().addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
    await page.goto(`${base}?seed=3&botdelay=0`);
    await page.waitForSelector('#setup-form');
    await page.check('input[name=mode][value=mission]');
    await page.click('#start');
    await page.waitForSelector('.hand .card.is-legal');
    await page.click('.hand .card.is-legal >> nth=0');
    await settled(page);
    check('with storage blocked a mission still plays', (await page.locator('.pp-hand').count()) === 1);
    await page.context().close();
  }
  // How to play, and reduced motion
  {
    const page = await openPage(browser, { problems });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await startGame(page, base, 3, plain());
    await page.click('.hand .card >> nth=0');
    await settled(page);
    check('with reduced motion nothing animates', await page.$$eval('.is-fresh, .card', (els) => els.every((e) => getComputedStyle(e).animationName === 'none' && parseFloat(getComputedStyle(e).transitionDuration) === 0)));
    await page.click('[data-action=open-rules]');
    check('How to play opens in the game and explains the missions', /sixteen missions/.test(await page.textContent('.dialog')));
    await page.context().close();
  }
}

check('no console errors or warnings, no failed requests', problems.length === 0, problems.slice(0, 4).join(' | '));
await browser.close();
close();
done();
