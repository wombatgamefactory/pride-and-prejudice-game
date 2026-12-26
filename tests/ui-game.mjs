// ui-game.mjs - this game's own page pieces in Node: art ids, the setup fields and story progress, the words at the
// end, and the hidden suits (twin games that differ only in them must draw the same page). Exit 1 on any failure.

import fs from 'node:fs';
import { suite } from './lib.mjs';
import { createController } from '../src/kit/controller.js';
import { makeVm } from '../src/kit/viewmodel.js';
import { game } from '../src/kit/adapter.js';
import { builtInTable } from '../src/ui/assets.js';
import { readExtras, extraFieldsHtml, onAction, howToPlayHtml, SUB_LINE } from '../src/ui/landing.js';
import { missionCardHtml } from '../src/ui/mission.js';
import { withoutPublic } from './leak-browser.mjs';
import { curly } from '../src/ui/text.js';
import * as progress from '../src/game/progress.js';
import { SUITS, MISSIONS, MEN, fullDeck, cardFace, backFace, menIn, hiddenCards } from '../src/engine/index.js';
import { makeRng, rngPick } from '../src/kit/rng.js';

const { check, done } = suite('ui-game');
const G = game();
const { ui } = G;

// ---------- art ----------
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8'));
const ids = new Set(manifest.assets.map((a) => a.id));
check('art: every card, named face, back and icon has a picture, in the manifest and built in', (() => {
  const want = [...fullDeck(8).map((c) => cardFace(c, null)), ...Object.keys(MISSIONS).flatMap((m) => Object.values(menIn(Number(m))).map((c) => cardFace(c, Number(m)))),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(backFace), ...SUITS.map((s) => `suit-${s}`), 'jane', 'letter-sealed', 'letter-open', 'top-hat', 'hero-wide'];
  return want.every((id) => ids.has(id) && builtInTable()[id]);
})(), `${SUITS.length} suits, ${Object.keys(MEN).length} men`);

// ---------- setup fields ----------
const form = (fields) => ({ elements: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === 'boolean' ? { checked: v } : { value: String(v) }])) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check('setup: an empty form is the plain game', same(readExtras({ elements: {} }), { mode: 'plain', target: 4, endCardsOnly: false, autoProve: false }));
check('setup: target, end cards only and the prove option', same(readExtras(form({ mode: 'plain', target: 5, endCardsOnly: true, autoProve: true })), { mode: 'plain', target: 5, endCardsOnly: true, autoProve: true }));
check('setup: a bad mission or target falls back', same(readExtras(form({ mode: 'mission', mission: 99 })), { mode: 'mission', mission: 1, help: 0, autoProve: false }) && readExtras(form({ mode: 'plain', target: 9 })).target === 4);

progress.resetStory();
check('story: only mission 1 is open at first', progress.isOpen(1) && !progress.isOpen(2) && progress.furthestOpen() === 1);
progress.recordMission(1, false);
progress.recordMission(1, false);
check('story: two failures give four of her cards', progress.helpFor(1) === 4 && readExtras(form({ mode: 'mission', mission: 1 })).help === 4);
for (let i = 0; i < 6; i++) progress.recordMission(1, false);
check('story: eight at most', progress.helpFor(1) === 8);
progress.recordMission(1, true);
check('story: a pass stops the help, opens the next and counts the tries', progress.helpFor(1) === 0 && progress.isOpen(2) && !progress.isOpen(3) && progress.missionState(1).tries === 9 && progress.missionState(1).passed);
progress.recordMission(1, false);
check('story: failing a replay starts help again from 2, and the pass stays', progress.helpFor(1) === 2 && progress.isOpen(2));
check('setup: a watched game takes no help and turns proved cards up', same(readExtras(form({ mode: 'mission', mission: 1, type0: 'medium' })), { mode: 'mission', mission: 1, help: 0, autoProve: true, watched: true }));

{
  const html = extraFieldsHtml({ extras: { mode: 'mission', mission: 2 } });
  check('setup: the sixteen missions, passed, open and locked, with tries', (html.match(/name="mission"/g) || []).length === 16
    && /value="1"[^>]*>[\s\S]*?Passed, 10 tries/.test(html) && /value="2" checked[^>]*>[\s\S]*?Open/.test(html) && (html.match(/ disabled title="Pass mission \d+ first"/g) || []).length === 14);
  check('setup: the chosen mission\'s card is there in real text', html.includes('data-mission="2"') && html.includes(curly(MISSIONS[2].title)) && html.includes('To pass:'));
  check('setup: a locked mission asked for falls back to the furthest open one', /value="2" checked/.test(extraFieldsHtml({ extras: { mode: 'mission', mission: 9 } })));
  check('setup: the plain game is what it opens on the first time', (() => { progress.resetStory(); return /name="mode" value="plain" checked/.test(extraFieldsHtml({})); })());
}
{
  progress.setLast({ mode: 'mission', mission: 3, autoProve: true });
  const html = extraFieldsHtml({});
  check('setup: after that, what was played last', /name="mode" value="mission" checked/.test(html) && /name="autoProve" checked/.test(html));
}
{
  progress.recordMission(1, true);
  globalThis.confirm = () => false;
  const no = onAction('reset-story', { extras: { mode: 'mission', mission: 2 } });
  const kept = progress.isOpen(2);
  globalThis.confirm = () => true;
  const yes = onAction('reset-story', { extras: { mode: 'mission', mission: 2 } });
  delete globalThis.confirm;
  check('setup: "Start the story again" asks first; refused keeps it, agreed locks it again', no === false && kept && yes.extras.mission === 1 && !progress.isOpen(2) && onAction('something', {}) === false);
}
{
  const chosen = () => Number(/name="mission" value="(\d+)" checked/.exec(extraFieldsHtml({}))[1]);
  const after = (...tries) => {
    progress.resetStory();
    for (const [n, won] of tries) { progress.recordMission(n, won); progress.setLast({ mode: 'mission', mission: n }); }
    return chosen();
  };
  check('setup: after a pass it opens on the next mission', after([1, true]) === 2 && after([1, true], [2, false], [2, true]) === 3);
  check('setup: after a failure, or a failed replay, it stays where you were', after([1, true], [2, false]) === 2 && after([1, true], [2, false], [1, false]) === 1);
  check('setup: a passed replay stays when the next is passed already, and the last mission stays', after([1, true], [2, true], [1, true]) === 1 && after(...Array.from({ length: 16 }, (_, i) => [i + 1, true])) === 16);
  check('setup: a mission chosen in this visit is kept', after([1, true]) === 2 && /value="1" checked/.test(extraFieldsHtml({ extras: { mode: 'mission', mission: 1 } })));
  progress.resetStory();
}
check('words: the line under the hook does not say the hook again, and nothing asks for a click', (() => {
  const text = SUB_LINE + howToPlayHtml().replace(/<[^>]*>/g, ' ') + extraFieldsHtml({});
  return SUB_LINE === 'Win the devoted men, avoid the cruel ones, and don’t trust your mother.' && !/\bclick/i.test(text);
})());
check('setup: mission cards say who comes in and what changed', (() => {
  const c11 = missionCardHtml(11); const c7 = missionCardHtml(7, { pictures: true });
  return c11.includes('Mr Darcy, 8 of Honest') && c11.includes('New</b> In play') && c7.includes('named-collins') && c7.includes('Face down except the end cards');
})());
check('words: no full stop after Mr and Mrs, curly apostrophes and quotes', curly('Mr. Darcy and Mrs. Bennet\'s "No move"...') === 'Mr Darcy and Mrs Bennet’s “No move”…'
  && !/Mrs?\./.test(Object.keys(MISSIONS).map((n) => missionCardHtml(Number(n))).join('')));
check('words: How to play names the story, the Letter and the proof, with no straight apostrophe in its text', (() => {
  const t = howToPlayHtml().replace(/<[^>]*>/g, ' ');
  return /sixteen missions/.test(t) && /Letter/.test(t) && /proved/.test(t) && !/'/.test(t);
})());

// ---------- the end of a game ----------
progress.resetStory();
{
  const finished = (extras, seed = 5) => {
    const ctl = createController({ seats: [{ type: 'medium' }], seed, extras });
    ctl.runBots();
    return ctl;
  };
  const human = { seats: [{ type: 'human' }], extras: { mode: 'mission', mission: 1 } };
  const bot = { seats: [{ type: 'medium' }], extras: human.extras };
  const ctl = finished(human.extras);
  ui.onGameEnd(ctl.state, { human: false, extras: human.extras });
  check('end: a watched game changes nothing and offers no next mission', progress.missionState(1).tries === 0 && ui.nextGame(ctl.state, bot) === null);
  ui.onGameEnd(ctl.state, { human: true, extras: human.extras });
  const r = ctl.state.result;
  const next = ui.nextGame(ctl.state, human);
  const words = ui.gameEndText({ state: { result: r }, board: ui.boardFromState(ctl.state, [0]), humanSeats: [0] });
  check('end: a mission records the try and offers the next one, or another try with help', progress.missionState(1).tries === 1
    && (r.won ? next.label === 'Next mission' && next.extras.mission === 2 : next.label === 'Try again' && next.extras.help === 2) && words.won === r.won && words.headline === (r.won ? 'Mission passed' : 'Mission failed'));
  const lost = { result: { ...r, won: false, failedBy: 'aim', score: -1 } };
  check('end: a failed mission says why in a sentence, with a true minus sign', /^The aim was: Win Mr Bingley\..*Your score was −1\./.test(ui.gameEndText({ state: lost, board: ui.boardFromState(ctl.state, [0]), humanSeats: [0] }).line));
  check('end: the last mission ends the story', ui.nextGame({ result: { ...r, won: true, mission: 16 } }, human) === null
    && ui.gameEndText({ state: { result: { ...r, won: true, mission: 16 } } }).headline === 'The story is complete');
  const p = finished({ mode: 'plain', target: 3 });
  check('end: the plain game says the score against the target, and keeps "Play again"', /You scored .* against a target of 3\./.test(ui.gameEndText({ state: { result: p.state.result } }).line) && ui.nextGame(p.state, { seats: [{ type: 'human' }] }) === null);
}

// ---------- the hidden suits: twin games ----------
const SUIT = /handsome|honest|devoted|cruel/i;
const vmFor = (ctl) => makeVm({ ctl, ui: { selected: null, note: '', panels: {}, frame: null, modal: null, options: {} }, board: ui.boardFromState(ctl.state, [0]), log: ctl.log.map((l) => ({ text: l.text })) });
const draw = (ctl) => {
  const vm = vmFor(ctl);
  return ui.tableHtml(vm) + ui.handBoxHtml(vm) + ui.sideHtml(vm) + JSON.stringify({ ...vm, reasons: [...vm.reasons], hints: [...vm.hints].map(([c, h]) => [c, h, ui.previewText(h)]) });
};
/** The face-down places, grouped by number: swapping cards inside a group changes only hidden suits. */
function twinSwap(state, rng) {
  const places = [...state.row, ...state.columns.flat()].filter((s) => s.card && !s.up);
  const by = new Map();
  for (const s of places) { const n = s.card.split('-')[1]; by.set(n, [...(by.get(n) || []), s]); }
  const was = places.map((s) => s.card);
  let swapped = 0;
  for (const group of by.values()) {
    if (group.length < 2) continue;
    const cards = group.map((s) => s.card);
    cards.push(cards.shift());
    group.forEach((s, i) => { if (s.card !== cards[i]) swapped++; s.card = cards[i]; });
  }
  return { swapped, restore: () => places.forEach((s, i) => { s.card = was[i]; }) };
}

let states = 0; let twins = 0;
const problems = [];
const configs = [{ mode: 'plain', target: 4 }, { mode: 'plain', target: 4, endCardsOnly: true }, ...Object.keys(MISSIONS).map((m) => ({ mode: 'mission', mission: Number(m), help: Number(m) % 3 === 0 ? 4 : 0 }))];
for (const [i, extras] of configs.entries()) {
  const rng = makeRng(`ui-game-${i}`);
  const ctl = createController({ seats: [{ type: 'human' }], seed: 40 + i, extras, autoPlayForced: false });
  const n = extras.mission || null;
  let board = ui.boardFromState(ctl.state, [0]);
  for (let k = 0; k < 200 && !ctl.isFinished(); k++) {
    const html = draw(ctl);
    states++;
    const searched = withoutPublic(html, n).text;
    for (const id of hiddenCards(ctl.state)) {
      const [suit, number] = id.split('-');
      if (new RegExp(`(?<![a-z])${id}(?![0-9])|(?<![0-9])${number}\\.? of ${suit}|${cardFace(id, n)}(?![a-z])`, 'i').test(searched) && problems.length < 4) problems.push(`${extras.mode} ${n || ''}: ${id} in the page`);
    }
    for (const m of html.matchAll(/<(button|span)\b[^>]*class="pp-(slot|strip) is-down[^"]*"[^>]*>[\s\S]*?<\/\1>/g)) if (SUIT.test(m[0]) && problems.length < 4) problems.push(`a suit inside a face-down place: ${m[0].slice(0, 160)}`);
    // the twin: the same visible game with other suits underneath
    const t = twinSwap(ctl.state, rng);
    if (t.swapped) {
      const other = draw(ctl);
      twins++;
      if (other !== html && problems.length < 4) { let at = 0; while (other[at] === html[at]) at++; problems.push(`twin games draw differently (${extras.mode} ${n || ''}, step ${k}): ${html.slice(at - 60, at + 60)}`); }
    }
    t.restore();
    const list = ctl.legalActions().filter((a) => a.type !== 'finish' && !(a.type === 'help' && ctl.view(0).proved.includes(a.slot)));
    ctl.play(rngPick(rng, list));
    // the frames of that action
    const frames = ui.buildFrames(board, ctl.lastEvents, ctl);
    board = frames.at(-1).board;
    const hidden = hiddenCards(ctl.state);
    for (const f of frames) {
      const text = JSON.stringify({ ...f.board, mission: null }) + (f.log || '');
      for (const id of hidden) if (new RegExp(`(?<![a-z])${id}(?![0-9])`).test(text) && problems.length < 4) problems.push(`${id} in a frame (${ctl.lastEvents.map((e) => e.type)})`);
    }
  }
}
check(`hidden suits: ${states} drawn states of ${configs.length} games hold no face-down card, and ${twins} twin states draw byte for byte the same`, problems.length === 0 && states > 300 && twins > 200, problems.join(' | '));

// ---------- the current step ----------
{
  const ctl = createController({ seats: [{ type: 'human' }], seed: 3, extras: { mode: 'plain', target: 4 }, autoPlayForced: false });
  let vm = vmFor(ctl);
  check('steps: at the start you lead, and the page says so', /You lead\./.test(ui.handBoxHtml(vm)) && /aria-current="step"/.test(ui.handBoxHtml(vm)));
  const seen = new Set();
  for (let k = 0; k < 300 && !ctl.isFinished(); k++) {
    vm = vmFor(ctl);
    const box = ui.handBoxHtml(vm);
    const v = ctl.view(0);
    if (v.phase === 'lead' && />You lead</.test(box) && />She leads/.test(box) && /who leads/i.test(box)) seen.add('lead');
    if (v.phase === 'move' && v.leader === 'mrs' && /No move: turn her card up/.test(box) && /Mrs Bennet leads/.test(box)) seen.add('no-move');
    if (v.phase === 'play' && /She led the \d of/.test(box)) seen.add('follow');
    if (/class="pp-move"/.test(box)) seen.add('move');
    const list = ctl.legalActions();
    ctl.play(list.find((a) => a.type === 'link') || list[k % list.length]);
  }
  check('steps: who leads, "No move", following suit and the move buttons are all shown when due', seen.size === 4, [...seen].join(','));
  check('words: no step\'s prompt asks for a click', [4, 5, 6].every((seed) => {
    const c = createController({ seats: [{ type: 'human' }], seed, extras: { mode: 'plain', target: 4 }, autoPlayForced: false });
    for (let k = 0; k < 120 && !c.isFinished(); k++) {
      if (/\bclick/i.test(/<p class="pp-prompt">([^<]*)</.exec(ui.handBoxHtml(vmFor(c)))[1])) return false;
      c.play(c.legalActions()[k % c.legalActions().length]);
    }
    return true;
  }));
}
{
  const ctl = createController({ seats: [{ type: 'human' }], seed: 11, extras: { mode: 'mission', mission: 4, help: 2 }, autoPlayForced: false });
  const vm = vmFor(ctl);
  const rowHtml = ui.tableHtml(vm);
  check('help: her face-down cards are the buttons, and the count to choose is said', /data-step="1"/.test(rowHtml) && /Turn up 2 of her cards/.test(ui.handBoxHtml(vm)) && /2 left to choose/.test(ui.handBoxHtml(vm)));
}

done();
