// leak-browser.mjs - the one secret of the game, in the real page: nothing of a face-down card's suit or name may
// reach the page until that card is face up.
//
// Whole games in every mode are played by clicking. A second copy of each game runs in Node from the same seed (the
// mirror), so the test knows which card lies in every face-down place. After every step, and in every frame the page
// draws on the way, it searches:
//   - each face-down place's own markup: no suit word, man's name or picture of a face, and the whole of it must be
//     one of the few forms written out here, so a mark of any kind fails (a class, an attribute, a style, a letter);
//     the same for Mrs Bennet's card that is coming, the frame of her row and the frames of your columns, and nothing
//     on the game screen may carry a class or an attribute that is not on the list;
//   - the whole page (markup, attributes, tooltips, aria text, log, hint and note lines, head), the console, the
//     browser's storage and a downloaded bug report: no card id, picture or "6 of Devoted" of a face-down card;
//   - the places drawn face down are exactly the mirror's face-down places.
// Two public things are set aside, both fixed by the mission alone: the mission card (who is in the deck, never where),
// which must match its builder word for word, and the sentence of the aim ("no more than 1 Devoted man").
//
// Then it proves the search works: leaks planted in the page are each found, and copies of the site whose table model
// reads the state are caught, among them one that only gives a face-down card a class "k0" to "k3" for its suit.
//
// Flags: --require (exit 1 without Playwright), --part=plain,missions,watch,proof. This file also exports the page
// driver that ui-game-browser.mjs uses.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { suite } from './lib.mjs';
import { requireChromium, serveRepo, copyTree, partFilter } from './kit/browser-lib.mjs';
import { createController } from '../src/kit/controller.js';
import { makeRng, rngPick } from '../src/kit/rng.js';
import { MISSIONS, cardFace, hiddenCards, hintFor } from '../src/engine/index.js';
import { missionCardHtml } from '../src/ui/mission.js';
import { aimText, curly } from '../src/ui/text.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PROGRESS_KEY = 'pride-and-prejudice-progress-v1';
const SUIT_WORDS = { handsome: 'Handsome', honest: 'Honest', devoted: 'Devoted', cruel: 'Cruel' };
const IN_A_HIDDEN_PLACE = /handsome|honest|devoted|cruel|bingley|wickham|denny|darcy|collins|fitzwilliam|\bstone\b|gardiner|named-/i;

// ---------------------------------------------------------------- the page driver

/** Story progress with missions 1 to `upto` open, `fails` = { mission: failed tries since the last pass }. */
export const progressUpTo = (upto, fails = {}) => ({
  v: 1,
  last: null,
  missions: Object.fromEntries(Array.from({ length: upto }, (_, i) => [i + 1, { tries: 1, passed: i + 1 < upto, fails: fails[i + 1] || 0 }])),
});

/** A new page. It keeps every string drawn into #app (window.__renders) and every console message. */
export async function openPage(browser, { size = [1440, 900], touch = false, progress = null, problems = [], console: said = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, acceptDownloads: true, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(({ key, value }) => {
    if (value && !sessionStorage.getItem('seeded')) { localStorage.setItem(key, value); sessionStorage.setItem('seeded', '1'); }
    const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    window.__renders = [];
    Object.defineProperty(Element.prototype, 'innerHTML', {
      configurable: true,
      get: desc.get,
      set(v) { desc.set.call(this, v); if (this.id === 'app') window.__renders.push(String(v)); },
    });
  }, { key: PROGRESS_KEY, value: progress ? JSON.stringify(progress) : null });
  const page = await ctx.newPage();
  page.on('console', (m) => { said.push(m.text()); if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url()}`); });
  return page;
}

/** The setup page's choices for `extras`, then Start (or Watch the bot). */
export async function startGame(page, base, seed, extras, { watch = false, delay = 0 } = {}) {
  await page.goto(`${base}?seed=${seed}&botdelay=${delay}`);
  await page.waitForSelector('#setup-form');
  await page.check(`input[name=mode][value=${extras.mode}]`);
  if (extras.mode === 'mission') await page.check(`input[name=mission][value="${extras.mission}"]`);
  else {
    await page.check(`input[name=target][value="${extras.target}"]`);
    // the setup page remembers the last game, so both boxes are set every time, ticked or not
    await page.setChecked('input[name=endCardsOnly]', !!extras.endCardsOnly);
  }
  await page.setChecked('input[name=autoProve]', !!extras.autoProve);
  await page.click(watch ? '#watch' : '#start');
  await page.waitForSelector('.pp-hand');
}

export const plain = (extra = {}) => ({ mode: 'plain', target: 4, endCardsOnly: false, autoProve: false, ...extra });
export const mission = (n, help = 0) => ({ mode: 'mission', mission: n, help, autoProve: false });
export const mirrorOf = (seed, extras) => createController({ seats: [{ type: 'human' }], seed, autoPlayForced: false, extras });

export const settled = (page) => page.waitForFunction(() => document.body.dataset.busy === '0' || !!document.querySelector('.end--game'), null, { timeout: 20000 });

/** Does one legal action with the page's own control for it. `touch`: a card takes two taps. */
export async function perform(page, action, { touch = false } = {}) {
  const press = (locator) => (touch ? locator.tap() : locator.click());
  if (action.type === 'play') {
    const card = page.locator(`.hand .card[data-card="${action.card}"]`);
    await press(card);
    if (touch) await card.tap();
  } else if (action.type === 'finish') await press(page.locator('.pp-finish').first());
  else {
    const found = await page.evaluate((want) => {
      const keys = ['type', 'card', 'from', 'to', 'slot', 'who'];
      const el = [...document.querySelectorAll('[data-action="decide"]')].find((b) => { const a = JSON.parse(b.dataset.decision); return keys.every((k) => a[k] === want[k]); });
      if (el) el.setAttribute('data-target', '1');
      return !!el;
    }, action);
    if (!found) throw new Error(`the page has no control for ${JSON.stringify(action)}`);
    await press(page.locator('[data-target="1"]'));
  }
  await settled(page);
}

/** A player that does a bit of everything. */
export function player(seed, { finishEarly = false } = {}) {
  const rng = makeRng(`leak-${seed}`);
  return (ctl) => {
    const all = ctl.legalActions();
    const of = (...types) => all.filter((a) => types.includes(a.type));
    const roll = () => rngPick(rng, [0, 1, 2, 3]);
    if (finishEarly && of('finish').length && roll() === 0) return of('finish')[0];
    if (of('turn-up').length && roll() > 0) return of('turn-up')[0];
    if (of('link', 'jane').length && roll() > 1) return rngPick(rng, of('link', 'jane'));
    if (of('lead').length) return rngPick(rng, of('lead'));
    // (a card already proved is turned up for nothing: the page offers that, not a help choice, on it)
    if (of('help').length) return rngPick(rng, of('help').filter((a) => !ctl.view(0).proved.includes(a.slot)));
    if (of('no-move').length && (roll() > 0 || !of('link', 'jane').length)) return of('no-move')[0];
    return rngPick(rng, of('play').length ? of('play') : all.filter((a) => a.type !== 'finish'));
  };
}

// ---------------------------------------------------------------- the search

/** Every way a face-down card could be written. `mission` is the mission number or null. */
export function tracesOf(card, missionNumber) {
  const [suit, number] = card.split('-');
  const word = SUIT_WORDS[suit];
  const n = number === '6' ? '6\\.?' : number;
  return [
    new RegExp(`(?<![a-z])${suit}-${number}(?![0-9])`, 'i'), // the id, and face-<suit>-<n>
    new RegExp(`(?<![0-9])${n}\\s*(of\\s+)?${word}`, 'i'), // "6 of Devoted"
    new RegExp(`${word}[\\s_:]*${number}(?![0-9])`, 'i'), // "Devoted 6"
    new RegExp(`${cardFace(card, missionNumber)}(?![a-z0-9])`, 'i'), // its picture, a named man's too
  ];
}

/** Searches one piece of text for the face-down cards. */
export function search(text, cards, missionNumber) {
  const found = [];
  for (const card of cards) for (const re of tracesOf(card, missionNumber)) { const m = re.exec(text); if (m) { found.push(`${card}: "${text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 20).replace(/\s+/g, ' ')}"`); break; } }
  return found;
}

/** The text without the mission card, which names who is in the deck (it must be exactly what its builder says), and without the aim. */
export function withoutPublic(html, missionNumber) {
  if (!missionNumber) return { text: html, bad: '' };
  // the browser re-writes attributes and entities, so compare through the browser's own form too
  const forms = [missionCardHtml(missionNumber), ...(forPage.get(missionNumber) ? [forPage.get(missionNumber)] : [])];
  let text = html;
  for (const f of forms) text = text.split(f).join(' ');
  const bad = /data-public/.test(text) ? 'a data-public block that is not the mission card word for word' : '';
  return { text: withoutAim(text, missionNumber), bad };
}
/** The aim is the mission's own words ("Win no more than 1 Devoted man"), the same whatever the deal. */
function withoutAim(text, missionNumber) {
  if (!missionNumber) return text;
  const m = MISSIONS[missionNumber];
  let out = text;
  for (const f of [aimText(m), curly(m.aim), m.aim]) out = out.split(f).join(' ');
  return out;
}
const forPage = new Map(); // mission -> the card as the browser serialises it
async function learnCard(page, n) {
  if (!n || forPage.has(n)) return;
  forPage.set(n, await page.evaluate((h) => { const t = document.createElement('template'); t.innerHTML = h; return t.content.firstElementChild.outerHTML; }, missionCardHtml(n)));
}

// ---------------------------------------------------------------- what a face-down card may look like
//
// Written out here on purpose, not built with the page's own functions: a mark the page added would be built in too.
// A face-down card's markup depends on its place, its number and a few public states, and on nothing else.

const an = (n) => (n === 8 ? 'an' : 'a');
const num = (n) => (n === 6 ? '6.' : String(n));
const BACK = (n) => `<span class="pp-face pp-face--back"><img class="pp-img" src="assets/cards/back-${n}.webp" alt="Face down, number ${n}" data-asset="back-${n}" data-label="Face down, number ${n}" width="400" height="559" decoding="async" draggable="false"><b class="pp-bignum">${num(n)}</b></span>`;
const HER_LEAD = '<span class="pp-tag">her lead</span>';
const decision = (type, slot) => `data-action="decide" data-decision="{&quot;type&quot;:&quot;${type}&quot;,&quot;slot&quot;:&quot;${slot}&quot;}"`;
const at = (slot) => `data-slot="${slot}" data-key="${slot}"`;

/** In her row, as a button. `ask`: 'choose' while help is being chosen, else 'prove'. */
const rowButton = ({ slot, n, next = false, primary = false, answer = false, step = false, type = 'turn-up', ask = 'prove' }) => {
  const words = `Mrs Bennet’s card ${Number(slot.split('-')[1]) + 1}: ${an(n)} ${n}, face down. ${ask === 'choose' ? 'Turn it up' : 'Turn it up if you have proved it'}`;
  return `<button type="button" class="pp-slot is-down${next ? ' is-next' : ''}${primary ? ' btn--primary' : ''}${answer ? ' is-answer' : ''}" ${at(slot)} ${decision(type, slot)}${step ? ' data-step="1"' : ''} aria-label="${words}">${BACK(n)}${next ? HER_LEAD : ''}</button>`;
};
/** In her row, when there is nobody to click it: a watched game, or a finished one. */
const rowPlain = ({ slot, n, next = false, answer = false }) => `<span class="pp-slot is-down${next ? ' is-next' : ''}${answer ? ' is-answer' : ''}" ${at(slot)} role="img" aria-label="Mrs Bennet’s card ${Number(slot.split('-')[1]) + 1}: ${an(n)} ${n}, face down">${BACK(n)}${next ? HER_LEAD : ''}</span>`;
const stripWords = (slot, n) => `Column ${Number(slot.split('-')[1]) + 1}, covered: ${an(n)} ${n}, face down`;
const stripInside = (n) => `<b class="pp-n">${num(n)}</b><span class="pp-word">face down</span><b class="pp-q" aria-hidden="true">?</b>`;
const stripButton = ({ slot, n }) => `<button type="button" class="pp-strip is-down" ${at(slot)} ${decision('turn-up', slot)} aria-label="${stripWords(slot, n)}. Turn it up if you have proved it">${stripInside(n)}</button>`;
const stripPlain = ({ slot, n }) => `<span class="pp-strip is-down" ${at(slot)} role="img" aria-label="${stripWords(slot, n)}">${stripInside(n)}</span>`;
/** A column's end card, between being uncovered and being turned up. */
const endBox = ({ slot, n }) => `<span class="pp-endbox is-down" data-slot="${slot}" role="img" aria-label="Column ${Number(slot.split('-')[1]) + 1}, end card: ${an(n)} ${n}, face down">${BACK(n)}</span>`;
/** Her card that is coming, in the middle of the table. */
const comingCard = (n) => `<div class="pp-play"><span class="pp-play__who">Mrs Bennet</span>${BACK(n)}<span class="pp-play__tag"></span></div>`;

/** Every form a place may take in a frame drawn on the way, when only the number and the step are known. */
function frameForms(slot, n, choosing) {
  if (!slot.startsWith('row')) return [stripButton({ slot, n }), stripPlain({ slot, n }), endBox({ slot, n })];
  const out = [];
  for (const next of [false, true]) {
    out.push(rowPlain({ slot, n, next }));
    if (!choosing) { out.push(rowButton({ slot, n, next })); continue; }
    out.push(rowButton({ slot, n, next, ask: 'choose' }));
    for (const primary of [false, true]) for (const step of [false, true]) out.push(rowButton({ slot, n, next, primary, step, type: 'help', ask: 'choose' }));
  }
  return out;
}

/** The forms a place may take on the page at rest: the mirror says exactly which, hint mark aside. */
function restForms(view, slot, n) {
  const over = view.phase === 'over';
  if (!slot.startsWith('row')) return [over ? stripPlain({ slot, n }) : stripButton({ slot, n })];
  const next = !over && !!view.herNext && view.herNext.slot === slot;
  // the place she would answer from, for some card you hold: the hint may ring it
  const ringed = over ? false : view.hand.some((c) => { const h = hintFor(view, c); return !!h && h.lead && h.her.slot === slot; });
  const choose = view.phase === 'help';
  const help = choose && !view.proved.includes(slot);
  const first = view.row.find((s) => !s.card && !s.played && !view.proved.includes(s.slot));
  const opts = { slot, n, next, primary: help && !!first && first.slot === slot, step: help, type: help ? 'help' : 'turn-up', ask: choose ? 'choose' : 'prove' };
  const form = (answer) => (over ? rowPlain({ slot, n, next, answer }) : rowButton({ ...opts, answer }));
  return ringed ? [form(false), form(true)] : [form(false)];
}

/** Her row without its cards: two lines, broken between numbers as near the middle as that allows. */
function rowFrame(numbers, choosing) {
  const half = numbers.length / 2;
  let cut = numbers.length;
  for (let i = 1; i < numbers.length; i++) if (numbers[i] !== numbers[i - 1] && Math.abs(i - half) < Math.abs(cut - half)) cut = i;
  const parts = [cut, numbers.length - cut].filter(Boolean);
  return `<div class="pp-her${choosing ? ' decision is-choosing' : ''}"><h2 class="pp-h">Mrs Bennet’s row</h2><div class="pp-row" style="--total:${numbers.length};--longest:${Math.max(...parts)}">${parts.map((k) => `<div class="pp-rowline">${'•'.repeat(k)}</div>`).join('')}</div></div>`;
}
/** Your columns without their cards, move buttons or Jane (J). */
const COLUMNS_FRAME = /^<div class="pp-yours"><h2 class="pp-h">Your columns<\/h2><div class="hand pp-hand(?: has-jane)?">(?:<div class="pp-col" role="group" aria-label="Column ([1-4])"><p class="pp-col__name">Column \1<\/p>•+<\/div>){4}J?<\/div><\/div>$/;

/** Every class and attribute the game screen may carry (the shared page's and this game's). */
const CLASSES = `pp-table pp-status pp-stat pp-stat--score pp-stat--aim pp-stat--progress pp-trumps pp-icon pp-lost pp-h pp-piles pp-pile
  pp-pile__name pp-chips pp-chip s-handsome s-honest s-devoted s-cruel is-man pp-hat pp-her decision is-choosing pp-row pp-rowline pp-slot
  is-gap is-up is-down is-next is-answer is-fresh btn--primary pp-face pp-face--back pp-img pp-bignum pp-head pp-n pp-word pp-manmark pp-tag
  pp-trick area-centre is-last is-empty pp-trick__cards pp-play is-winner pp-play__who pp-play__tag pp-empty pp-trick__msg pp-letter
  pp-letter__card pp-letter__text handbox pp-handbox pp-now pp-steps is-now pp-stepn pp-decided pp-buttons btn pp-finish pp-prompt preview
  preview--on note pp-yours hand pp-hand has-jane pp-col pp-col__name pp-jane is-holding pp-jane__stack pp-jane__her is-under pp-endbox
  pp-jane__held pp-jane__free pp-strip pp-q pp-end card is-legal is-blocked is-wait is-selected pp-moves pp-move side pp-side panel
  pp-mission pp-mission__aim pp-mission__done btn--small pp-brief pp-brief__aim pp-brief__table pp-new pp-brief__label pp-brief__who
  pp-brief__faces pp-brief__tries pp-won pp-log log__list log__item log__item--hand asset-chip pp-pad pp-pad__score
  topbar linkbtn topbar__title topbar__right game game--ended col col--main rules-flag overlay end end--game end__kicker end__line
  end__buttons end__rules end__tiebreak btn--big btn--quiet endbar`.split(/\s+/);
const ATTRIBUTES = `class id type role title alt src width height decoding draggable href target rel open style inert
  aria-label aria-current aria-hidden aria-modal aria-labelledby data-action data-decision data-step data-slot data-key data-card
  data-asset data-label data-option data-panel data-overlay data-busy data-n data-result data-public data-won data-target scope`.split(/\s+/);

/**
 * A drawn page (a string of markup, or the live document), taken apart: its places (which are face down, and their whole
 * markup), her card that is coming, the frames around the cards, and anything on the screen that is not on the lists.
 */
const shape = (page, html) => page.evaluate(({ source, classes, attributes }) => {
  let root = document;
  if (source !== null) { const t = document.createElement('template'); t.innerHTML = source; root = t.content; }
  const tidy = (x) => x.replace(/>\s+</g, '><').replace(/\s+/g, ' ').replace(/ ?([•J]) ?/g, '$1').trim();
  const places = [...root.querySelectorAll('[data-slot]')].map((el) => ({
    slot: el.dataset.slot, down: el.classList.contains('is-down') || !!el.querySelector('img[src*="/back-"]'), markup: tidy(el.outerHTML),
  }));
  const backs = 'img[src*="/back-"], .pp-face--back, .pp-bignum, .is-down, .pp-q';
  const stray = [...root.querySelectorAll(backs)].filter((el) => !el.closest('[data-slot]') && !el.closest('.pp-trick .pp-play')).map((el) => el.outerHTML.slice(0, 160));
  const coming = [...root.querySelectorAll('.pp-trick .pp-play')].filter((el) => el.querySelector('.pp-face--back, img[src*="/back-"]')).map((el) => tidy(el.outerHTML));
  const framed = (selector, prepare) => {
    const el = root.querySelector(selector);
    if (!el) return '';
    const copy = el.cloneNode(true);
    if (prepare) prepare(copy);
    for (const card of copy.querySelectorAll('[data-slot]')) card.replaceWith('•');
    return tidy(copy.outerHTML);
  };
  const row = framed('.pp-her');
  const columns = framed('.pp-yours', (copy) => {
    for (const moves of copy.querySelectorAll('.pp-moves')) moves.remove();
    const jane = copy.querySelector('.pp-jane');
    if (jane && /^pp-col pp-jane( is-holding)?$/.test(jane.getAttribute('class')) && jane.getAttributeNames().join() === 'class,role,aria-label' && jane.getAttribute('aria-label') === 'Jane') jane.replaceWith('J');
  });
  const odd = [];
  const app = source === null ? document.getElementById('app') : root;
  for (const el of [...app.querySelectorAll('*'), ...(source === null ? [app] : [])]) {
    for (const name of el.getAttributeNames()) if (!attributes.includes(name)) odd.push(`attribute ${name}="${el.getAttribute(name)}" on ${el.tagName.toLowerCase()}.${el.getAttribute('class') || ''}`);
    for (const c of el.classList) if (!classes.includes(c)) odd.push(`class ${c} on ${el.tagName.toLowerCase()}`);
    const style = el.getAttribute('style');
    if (style !== null && !(el.classList.contains('pp-row') && /^--total:\d+;--longest:\d+$/.test(style))) odd.push(`style "${style}" on ${el.tagName.toLowerCase()}.${el.getAttribute('class') || ''}`);
  }
  if (document.createTreeWalker(app, NodeFilter.SHOW_COMMENT).nextNode()) odd.push('a comment in the markup');
  if (source === null) {
    for (const name of document.documentElement.getAttributeNames()) if (name !== 'lang') odd.push(`attribute ${name} on html`);
    for (const name of document.body.getAttributeNames()) if (!['data-screen', 'data-covered', 'data-busy', 'data-bot-mode', 'data-ready'].includes(name)) odd.push(`attribute ${name} on body`);
  }
  return { places, stray, coming, row, columns, odd: odd.slice(0, 4) };
}, { source: html, classes: CLASSES, attributes: ATTRIBUTES });

/** What is wrong with the shape of a drawn page, given the forms its face-down places may take. */
function misshapen(drawn, { forms, numbers, choosing, comingNumbers }) {
  const out = [];
  for (const p of drawn.places) {
    if (!p.down) continue;
    if (IN_A_HIDDEN_PLACE.test(p.markup)) out.push(`the face-down place ${p.slot} names a suit or a man: ${p.markup.slice(0, 200)}`);
    const allowed = forms(p.slot);
    if (!allowed.includes(p.markup)) {
      let i = 0;
      while (i < p.markup.length && allowed.some((f) => f[i] === p.markup[i] && f.startsWith(p.markup.slice(0, i + 1)))) i++;
      out.push(`the face-down place ${p.slot} is not one of its forms, from: ${p.markup.slice(Math.max(0, i - 40), i + 80)}`);
    }
  }
  for (const c of drawn.coming) if (!comingNumbers.some((n) => c === comingCard(n))) out.push(`her coming card is not in its form: ${c.slice(0, 200)}`);
  if (drawn.stray.length) out.push(`a card back where none belongs: ${drawn.stray[0]}`);
  if (drawn.row && !choosing.some((x) => drawn.row === rowFrame(numbers, x))) out.push(`the frame of her row is not as expected: ${drawn.row.slice(0, 220)}`);
  if (drawn.columns && !COLUMNS_FRAME.test(drawn.columns)) out.push(`the frame of your columns is not as expected: ${drawn.columns.slice(0, 260)}`);
  out.push(...drawn.odd.map((x) => `unknown markup: ${x}`));
  return out;
}

const cardAt = (deal, slot) => { const [w, a, b] = slot.split('-'); return w === 'row' ? deal.row[Number(a)] : deal.columns[Number(a)][Number(b)]; };

/** The cards as they were dealt: a face-down place never changes its card (her row never moves; covered cards never do). */
export const dealOf = (ctl) => ({ row: ctl.state.row.map((s) => s.card), columns: ctl.state.columns.map((c) => c.map((s) => s.card)) });

const numberOf = (card) => Number(card.split('-')[1]);

/** Everything a drawn page (markup string) gives away about the places it itself shows face down. */
export async function inspectRender(page, html, deal, missionNumber) {
  const drawn = await shape(page, html);
  const down = drawn.places.filter((p) => p.down);
  const choosing = /class="pp-her decision is-choosing"/.test(html);
  const nextSlots = drawn.places.filter((p) => /class="pp-slot[^"]* is-next/.test(p.markup)).map((p) => p.slot);
  const out = misshapen(drawn, {
    forms: (slot) => frameForms(slot, numberOf(cardAt(deal, slot)), choosing),
    numbers: deal.row.map(numberOf),
    choosing: [choosing],
    comingNumbers: nextSlots.map((slot) => numberOf(cardAt(deal, slot))),
  });
  const { text, bad } = withoutPublic(html, missionNumber);
  if (bad) out.push(bad);
  out.push(...search(text, down.map((p) => cardAt(deal, p.slot)), missionNumber));
  return out;
}

/** The live page against the mirror: the whole document, the places, the console and storage. */
export async function inspectLive(page, ctl, deal, missionNumber, said) {
  const out = [];
  await learnCard(page, missionNumber);
  const hidden = hiddenCards(ctl.state);
  const whole = await page.evaluate(() => document.documentElement.outerHTML);
  const { text, bad } = withoutPublic(whole, missionNumber);
  if (bad) out.push(bad);
  out.push(...search(text, hidden, missionNumber).map((x) => `page ${x}`));
  const drawn = await shape(page, null);
  const view = ctl.view(0);
  out.push(...misshapen(drawn, {
    forms: (slot) => restForms(view, slot, numberOf(cardAt(deal, slot))),
    numbers: deal.row.map(numberOf),
    choosing: [view.phase === 'help'],
    comingNumbers: view.herNext ? [view.herNext.number] : [],
  }));
  const down = drawn.places.filter((p) => p.down).map((p) => p.slot).sort();
  const want = [
    ...ctl.state.row.map((s, i) => (s.card && !s.up ? `row-${i}` : null)),
    ...ctl.state.columns.flatMap((col, c) => col.map((s, i) => (s.up ? null : `col-${c}-${i}`))),
  ].filter(Boolean).sort();
  if (JSON.stringify(down) !== JSON.stringify(want)) out.push(`places drawn face down ${down.join(',')} but the game has ${want.join(',')}`);
  out.push(...search(said.join('\n'), hidden, missionNumber).map((x) => `console ${x}`));
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  out.push(...search(withoutAim(stored, missionNumber), hidden, missionNumber).map((x) => `storage ${x}`));
  return out;
}

/** A bug report downloaded from the page: no face-down card, no seed. */
export async function inspectReport(page, ctl, missionNumber, seed) {
  await page.keyboard.press('Control+Shift+B');
  await page.waitForSelector('#bug-form');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#bug-form button[type=submit]')]);
  const report = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  await page.keyboard.press('Escape');
  const out = search(withoutAim(JSON.stringify(report), missionNumber), hiddenCards(ctl.state), missionNumber).map((x) => `bug report ${x}`);
  if (report.controller.seed !== null) out.push('the bug report holds the seed');
  if (String(report.environment.url).includes(String(seed)) && /seed/.test(report.environment.url)) out.push('the bug report address holds the seed');
  if (report.gameMode !== 'seat-view') out.push(`the bug report is ${report.gameMode}`);
  return out;
}

// ---------------------------------------------------------------- whole games

/** Plays one game by clicking, searching after every step. Returns { leaks, steps, frames, hidden, hints, refusals, ended }. */
export async function playAndSearch({ browser, base, seed, extras, progress = null, finishEarly = false, size = [1440, 900], stopOnLeak = false, problems = [] }) {
  const said = [];
  const touch = size[0] < 700;
  const page = await openPage(browser, { size, touch, progress, problems, console: said });
  await startGame(page, base, seed, extras);
  const ctl = mirrorOf(seed, extras);
  const deal = dealOf(ctl);
  const n = extras.mode === 'mission' ? extras.mission : null;
  const choose = player(seed, { finishEarly });
  const out = { leaks: [], steps: 0, frames: 0, hidden: 0, hints: 0, refusals: 0, reports: 0, ended: false, types: new Set() };
  const note = (where, list) => { for (const x of list) if (out.leaks.length < 6) out.leaks.push(`step ${out.steps}, ${where}: ${x}`); };
  let drawn = 0;
  const searchNow = async () => {
    const renders = await page.evaluate((from) => window.__renders.slice(from), drawn);
    drawn += renders.length;
    for (const r of renders.filter((x) => x.includes('class="game'))) { out.frames++; note('a frame', await inspectRender(page, r, deal, n)); }
    note('the page', await inspectLive(page, ctl, deal, n, said));
    out.hidden += hiddenCards(ctl.state).length;
  };
  while (!ctl.isFinished() && out.steps < 200) {
    await searchNow();
    if (stopOnLeak && out.leaks.length) break;
    // the same game on both sides
    const onPage = await page.$$eval('.hand .card', (cs) => cs.map((c) => c.dataset.card).sort());
    if (JSON.stringify(onPage) !== JSON.stringify([...ctl.view(0).hand].sort())) { note('mirror', [`the page holds ${onPage} and the mirror ${ctl.view(0).hand}`]); break; }
    // every hint the player could ask for
    if (!touch && out.steps % 2 === 0) {
      for (const card of await page.$$eval('.hand .card.is-legal', (cs) => cs.map((c) => c.dataset.card))) {
        await page.hover(`.hand .card[data-card="${card}"]`);
        const line = await page.textContent('#preview');
        out.hints++;
        note('a hint', search(line, hiddenCards(ctl.state), n));
        if (/will answer/.test(line) && await page.locator('.pp-slot.is-answer.is-down').count() && /handsome|honest|devoted|cruel/i.test(line)) note('a hint', [`names a suit of a face-down card: ${line}`]);
        note('the page under a hint', await inspectLive(page, ctl, deal, n, said));
      }
      await page.mouse.move(2, 2);
    }
    // a refusal: click a card that is not proved yet
    if (out.steps % 7 === 3 && ctl.state.phase !== 'help') {
      const unproved = await page.evaluate((proved) => [...document.querySelectorAll('button.is-down[data-slot]')].map((b) => b.dataset.slot).filter((s) => !proved.includes(s)), ctl.view(0).proved);
      if (unproved.length) {
        const el = page.locator(`button[data-slot="${unproved[out.steps % unproved.length]}"]`);
        if (touch) await el.tap(); else await el.click();
        const said2 = await page.textContent('#note');
        out.refusals++;
        if (!/Not proved yet/.test(said2) || /handsome|honest|devoted|cruel/i.test(said2)) note('a refusal', [said2]);
        await searchNow();
      }
    }
    if (out.steps % 11 === 5) { note('a report', await inspectReport(page, ctl, n, seed)); out.reports++; }
    if (await page.locator('[data-option="play-on"]').count() && !finishEarly) await page.click('[data-option="play-on"]');
    const action = choose(ctl);
    out.types.add(action.type);
    try { await perform(page, action, { touch }); } catch (err) { note('driver', [err.message.split('\n')[0]]); break; }
    const res = ctl.play(action);
    if (!res.ok) { note('mirror', [res.error]); break; }
    out.steps++;
  }
  await searchNow();
  out.ended = ctl.isFinished() && (await page.locator('.end--game').count()) === 1;
  if (out.ended) {
    note('a report', await inspectReport(page, ctl, n, seed).catch(() => []));
    await page.click('.end--game [data-action=review]');
    await searchNow();
  }
  await page.context().close();
  return out;
}

// ---------------------------------------------------------------- the suite

async function main() {
  const { check, done } = suite('leak-browser');
  const part = partFilter();
  const chromium = await requireChromium('leak-browser');
  const site = await serveRepo(ROOT);
  const browser = await chromium.launch();
  const problems = [];
  const totals = { games: 0, steps: 0, frames: 0, hints: 0, refusals: 0, reports: 0, types: new Set() };
  const game = async (label, opts) => {
    const r = await playAndSearch({ browser, base: site.base, problems, ...opts });
    totals.games++;
    for (const k of ['steps', 'frames', 'hints', 'refusals', 'reports']) totals[k] += r[k];
    for (const t of r.types) totals.types.add(t);
    check(`${label}: no face-down card's suit or name anywhere, after ${r.steps} steps and ${r.frames} frames`, r.leaks.length === 0 && r.ended && r.steps > 4, r.leaks.join(' || ') || `ended ${r.ended}, ${r.steps} steps`);
  };

  if (part('plain')) {
    for (const target of [3, 4, 5]) await game(`plain game to ${target}`, { seed: 100 + target, extras: plain({ target }) });
    await game('end cards only', { seed: 207, extras: plain({ endCardsOnly: true }) });
    await game('end cards only, proved cards turned up for you', { seed: 208, extras: plain({ endCardsOnly: true, autoProve: true }) });
    await game('plain game on a phone, by touch', { seed: 209, extras: plain(), size: [390, 844] });
  }
  if (part('missions')) {
    for (let m = 1; m <= 16; m++) {
      const help = m % 4 === 0 ? 2 : 0;
      await game(`mission ${m}${help ? ' with help' : ''}`, { seed: 300 + m, extras: mission(m, help), progress: progressUpTo(16, help ? { [m]: help / 2 } : {}), finishEarly: m % 3 === 0 });
    }
  }
  if (part('watch')) {
    for (const [seed, extras] of [[401, plain({ autoProve: true })], [402, { ...mission(7), autoProve: true }], [403, { ...mission(13), autoProve: true }]]) {
      const said = [];
      const page = await openPage(browser, { progress: progressUpTo(16), problems, console: said });
      await startGame(page, site.base, seed, extras, { watch: true, delay: 20 });
      await page.waitForSelector('.end--game', { timeout: 120000 });
      const ctl = mirrorOf(seed, extras);
      const deal = dealOf(ctl);
      const n = extras.mission || null;
      await learnCard(page, n);
      const renders = await page.evaluate(() => window.__renders.filter((x) => x.includes('class="game')));
      const leaks = [];
      for (const r of renders) if (leaks.length < 4) leaks.push(...await inspectRender(page, r, deal, n));
      check(`a watched ${n ? `mission ${n}` : 'plain game'}: ${renders.length} frames, none with a face-down card's suit or name`, renders.length > 20 && leaks.length === 0, leaks.join(' || '));
      totals.games++; totals.frames += renders.length;
      await page.context().close();
    }
  }
  if (part('proof')) await proof({ check, browser, chromium, base: site.base, problems });

  check('console is clean (no errors, warnings, failed requests)', problems.length === 0, problems.slice(0, 4).join(' || '));
  console.log(`  info: ${totals.games} games, ${totals.steps} steps, ${totals.frames} drawn frames, ${totals.hints} hints read, ${totals.refusals} refused clicks, ${totals.reports} bug reports; actions: ${[...totals.types].sort().join(', ')}`);
  await browser.close();
  site.close();
  done();
}

/** The search finds what it is for. */
async function proof({ check, browser, base, problems }) {
  // 1. leaks planted in the drawn page, one at a time
  const said = [];
  const page = await openPage(browser, { progress: progressUpTo(16), problems, console: said });
  const extras = mission(13);
  await startGame(page, base, 55, extras);
  const ctl = mirrorOf(55, extras);
  const deal = dealOf(ctl);
  const clean = await inspectLive(page, ctl, deal, 13, said);
  check('proof: the untouched page is clean', clean.length === 0, clean.join(' || '));
  const rowAt = ctl.state.row.findIndex((s) => !s.up);
  const card = ctl.state.row[rowAt].card;
  const [suit, number] = card.split('-');
  const word = SUIT_WORDS[suit];
  const named = ctl.state.row.findIndex((s, i) => !s.up && !s.played && cardFace(ctl.state.row[i].card, 13).startsWith('named-'));
  const plants = [
    ['a data attribute with the card id', (p) => p.slot.setAttribute('data-x', p.card)],
    ['a suit class on the face-down place', (p) => p.slot.classList.add(`s-${p.suit}`)],
    ['the suit in alt text', (p) => p.slot.querySelector('img').setAttribute('alt', `Face down, ${p.number} of ${p.word}`)],
    ['the suit in a tooltip elsewhere', (p) => document.querySelector('.pp-status').setAttribute('title', `${p.word} ${p.number}`)],
    ['the face picture, preloaded off screen', (p) => document.body.insertAdjacentHTML('beforeend', `<img hidden src="assets/cards/face-${p.card}.webp" alt="">`)],
    ['a log line', (p) => document.querySelector('.log__list').insertAdjacentHTML('beforeend', `<li>Her next is the ${p.number} of ${p.word}.</li>`)],
    ['the live region', (p) => { document.getElementById('live').textContent = `${p.number} of ${p.word}`; }],
    ['a face-down place drawn face up', (p) => p.slot.classList.remove('is-down')],
    // marks that name nothing: only the written-out forms and the lists can see these
    ['a class of no meaning on the face-down place', (p) => p.slot.classList.add('k2')],
    ['a known class that does not belong there', (p) => p.slot.classList.add('is-fresh')],
    ['an unknown attribute on the face-down place', (p) => p.slot.setAttribute('data-k', '2')],
    ['a style on the face-down place', (p) => { p.slot.style.order = '0'; }],
    ['one more character in the face-down place', (p) => p.slot.append('\u200b')],
    ['a mark on the line of her row around it', (p) => p.slot.closest('.pp-rowline').classList.add('is-last')],
    ['a mark on the wrapper of a column', () => document.querySelector('.pp-col').classList.add('is-winner')],
    ['an unknown class elsewhere on the table', () => document.querySelector('.pp-letter').classList.add('k1')],
  ];
  for (const [label, plant] of plants) {
    await page.evaluate(({ src, data }) => {
      window.__before = document.body.innerHTML;
      const slot = document.querySelector(`.pp-her [data-slot="row-${data.rowAt}"]`);
      (0, eval)(`(${src})`)({ slot, ...data });
      if (!slot.classList.contains('is-down')) slot.querySelector('img').removeAttribute('src');
    }, { src: plant.toString(), data: { card, suit, number, word, rowAt } });
    const found = await inspectLive(page, ctl, deal, 13, said);
    check(`proof: finds ${label}`, found.length > 0);
    await page.evaluate(() => { document.body.innerHTML = window.__before; }); // back to the clean page
  }
  if (named >= 0) {
    await page.evaluate(({ i, id }) => document.querySelector(`.pp-her [data-slot="row-${i}"]`).setAttribute('data-man', id), { i: named, id: cardFace(ctl.state.row[named].card, 13) });
    check('proof: finds a named man marked on the back of his card', (await inspectLive(page, ctl, deal, 13, said)).length > 0);
  }
  await page.evaluate((c) => console.log(`debug ${c}`), card);
  await page.waitForTimeout(100);
  check('proof: finds a card id written to the console', (await inspectLive(page, ctl, deal, 13, said)).some((x) => x.startsWith('console')));
  await page.context().close();

  // 2. copies of the site whose table model reads the state instead of the view, and whose table writes it down
  const planted = async (label, seed, extras, changes, expect) => {
    const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-leak-'));
    copyTree(ROOT, copy);
    for (const [file, from, to] of changes) {
      const p = path.join(copy, file);
      const t = fs.readFileSync(p, 'utf8');
      if (!t.includes(from)) throw new Error(`the planted leak no longer fits ${file}: ${from}`);
      fs.writeFileSync(p, t.replace(from, () => to));
    }
    const server = await serveRepo(copy);
    const r = await playAndSearch({ browser, base: server.base, seed, extras, stopOnLeak: true, problems });
    const hit = r.leaks.find((x) => expect.test(x));
    check(`proof: ${label}`, !!hit, r.leaks.join(' || ') || `no leak found in ${r.steps} steps`);
    console.log(`  info: caught with: ${String(hit || r.leaks[0]).slice(0, 190)}`);
    server.close();
    try { fs.rmSync(copy, { recursive: true, force: true }); } catch { /* a temp folder: the system clears it */ }
  };
  const model = (body) => ['src/ui/board.js', 'const v = viewFor(state, 0);', `const v = viewFor(state, 0);\n  ${body}`];

  await planted('a card id written on the back of each card in her row is caught', 101, plain(), [
    model("v.row.forEach((s, i) => { if (!s.played && !s.card) s.peek = state.row[i].card; });"),
    ['src/ui/components.js', 'const at = `data-slot="${s.slot}" data-key="${s.slot}"`;\n  if (s.played)', 'const at = `data-slot="${s.slot}" data-key="${s.slot}" data-peek="${s.peek || \'\'}"`;\n  if (s.played)'],
  ], /face-down place row-/);

  // the quiet kind: a number from 0 to 3 for the suit, written as a class "k0" to "k3"
  const quiet = model([
    "const K = (c) => ['handsome', 'honest', 'devoted', 'cruel'].indexOf(String(c).split('-')[0]);",
    'v.row.forEach((s, i) => { if (!s.played && !s.card) s.k = K(state.row[i].card); });',
    'v.columns.forEach((col, c) => col.forEach((s, i) => { if (!s.card) s.k = K(state.columns[c][i].card); }));',
    "if (v.herNext && !v.herNext.card) v.herNext.k = K(state.row[Number(v.herNext.slot.split('-')[1])].card);",
  ].join('\n  '));
  await planted('a class "k0" to "k3" for the suit, on the cards in her row, is caught', 101, plain(), [
    quiet, ['src/ui/components.js', '<button type="button" class="pp-slot is-down${next}${primary}"', '<button type="button" class="pp-slot is-down k${s.k}${next}${primary}"'],
  ], /face-down place row-\d+ is not one of its forms/);
  await planted('the same class on your covered cards is caught', 207, plain({ endCardsOnly: true }), [
    quiet, ['src/ui/components.js', '<button type="button" class="pp-strip is-down" ${at}', '<button type="button" class="pp-strip is-down k${s.k}" ${at}'],
  ], /face-down place col-\d+-\d+ is not one of its forms/);
  await planted('the same class on her card that is coming is caught', 101, plain(), [
    quiet, ['src/ui/components.js', ': back(coming.number);', ": back(coming.number).replace('pp-face--back', `pp-face--back k${coming.k}`);"],
  ], /coming card is not in its form/);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
