// landing.js - the game's content on the kit's setup page: hero, strip, How to play and the game's own setup fields
// (the plain game, or the story and its sixteen missions).

import { MISSIONS, MISSION_COUNT, TARGETS, DEFAULT_TARGET } from '../engine/index.js';
import * as progress from '../game/progress.js';
import { esc, img, suitIcon } from './assets.js';
import { curly } from './text.js';
import { missionCardHtml } from './mission.js';
import { RULEBOOK_URL } from '../game-config.js';

export const SUB_LINE = 'Win the devoted men, avoid the cruel ones, and don’t trust your mother.';

const icon = (path) => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

export const STRIP = [
  { icon: icon('<circle cx="16" cy="11" r="5"/><path d="M6 27c1-6 5-9 10-9s9 3 10 9"/>'), value: '1', label: 'player' },
  { icon: icon('<rect x="6" y="5" width="14" height="20" rx="2.5"/><path d="M14 27h10a2 2 0 0 0 2-2V10"/>'), value: '12 or 16', label: 'tricks' },
  { icon: icon('<path d="M5 8h22v16H5z"/><path d="M5 9l11 9 11-9"/>'), value: String(MISSION_COUNT), label: 'missions' },
];

export const heroHtml = () => `<div class="hero__art">${img('hero-wide', { alt: 'Pride and Prejudice', w: 1600, h: 659 })}</div>`;

export const howToPlayHtml = () => `<div class="how">
  <p class="how__lead">You are Elizabeth Bennet. Your mother, Mrs Bennet, plays the other side by a fixed rule, so you always know which number is coming. Work out the suit.</p>
  <h3>The cards</h3>
  <ul class="how__suits">
    <li>${suitIcon('devoted', 'how__badge', '')}<span><b>Devoted</b>: +1 point each</span></li>
    <li>${suitIcon('cruel', 'how__badge', '')}<span><b>Cruel</b>: −1 point each</span></li>
    <li>${suitIcon('handsome', 'how__badge', '')}<span><b>Handsome</b>: trumps before the Letter</span></li>
    <li>${suitIcon('honest', 'how__badge', '')}<span><b>Honest</b>: trumps after the Letter</span></li>
  </ul>
  <p>Your columns are dealt face up. Her cards are face down, sorted from low to high: you see their numbers only.</p>
  <h3>Each trick</h3>
  <ol class="how__steps">
    <li><h3>Who leads</h3><p>You lead the first trick. After that, if you won, you choose who leads. If she won, she does.</p></li>
    <li><h3>Move a card, if you like</h3><p>Move an end card onto one that is exactly one higher, or give it to your sister Jane to hold. Use the small buttons under the card. One move a trick.</p></li>
    <li><h3>Play</h3><p>Play the end card of a column, or Jane’s card. If you lead, she answers with her lowest number above yours, or else her lowest. If she leads, she plays her highest, and you must follow suit if you can.</p></li>
    <li><h3>The winner</h3><p>The highest trump wins. With no trump, the highest card of the suit that was led. She never follows suit.</p></li>
  </ol>
  <h3>Turn up what you have proved</h3>
  <p>When you can see the other three cards of a number, you know the fourth. Choose that face-down card to turn it up. It costs nothing.</p>
  <h3>The Letter</h3>
  <p>The first time one of your columns empties, the Letter turns over: Honest is trumps for the rest of the game.</p>
  <h3>Winning</h3>
  <p>Score +1 for each Devoted man you win and −1 for each Cruel. Score 3 for the easier game, <b>4 for the standard game</b>, 5 for the harder one.</p>
  <h3>End cards only</h3>
  <p>The advanced game: only the end of each column is face up. A covered card shows its number, and turns up when it is uncovered.</p>
  <h3>The story: sixteen missions</h3>
  <p>Each mission has its own aim, and some change the table or bring in people you know. Pass one to open the next. Fail, and on your next try you may turn up two of her cards first: then four, six and eight at most. If a mission is settled early, you can finish there or play on.</p>
  <p class="how__link"><a href="${RULEBOOK_URL}" target="_blank" rel="noopener" data-action="rulebook">Read the rule book (PDF)</a></p>
</div>`;

const radio = (name, value, on, inner, extra = '') => `<label class="pp-opt"><input type="radio" name="${name}" value="${value}"${on ? ' checked' : ''}${extra}><span>${inner}</span></label>`;
const box = (name, title, words, on) => `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span><b>${title}</b><small>${words}</small></span></label>`;

/** The sixteen missions, each passed, open or locked, with the tries so far. */
function missionList(chosen, data) {
  return Object.entries(MISSIONS).map(([key, m]) => {
    const n = Number(key);
    const state = progress.missionState(n, data);
    const open = progress.isOpen(n, data);
    const tries = state.tries ? `, ${state.tries} ${state.tries === 1 ? 'try' : 'tries'}` : '';
    const words = state.passed ? `Passed${tries}` : open ? `Open${tries}` : 'Locked';
    const mark = state.passed ? 'is-passed' : open ? 'is-open' : 'is-locked';
    const why = `Pass mission ${n - 1} first`;
    return `<label class="pp-opt pp-mis ${mark}"${open ? '' : ` title="${why}"`}><input type="radio" name="mission" value="${n}"${n === chosen ? ' checked' : ''}${open ? '' : ` disabled title="${why}"`}><span><b class="pp-mis__n">${n}</b><span class="pp-mis__title">${esc(curly(m.title))}</span><small>${state.passed ? '✓ ' : ''}${words}</small></span></label>`;
  }).join('');
}

const brief = (n, data = progress.load()) => missionCardHtml(n, { pictures: true, state: progress.missionState(n, data), help: progress.helpFor(n, data) });

export function extraFieldsHtml(setup) {
  const data = progress.load();
  const last = data.last || {};
  const x = (setup && setup.extras) || last;
  const mode = x.mode === 'mission' ? 'mission' : 'plain';
  // a setup carried over from this visit keeps its own mission; from saved progress it is where you left off
  const wanted = Number((setup && setup.extras && x.mission) || progress.resumeMission(data)) || progress.furthestOpen(data);
  const mission = progress.isOpen(wanted, data) && MISSIONS[wanted] ? wanted : progress.furthestOpen(data);
  const target = TARGETS.includes(Number(x.target)) ? Number(x.target) : TARGETS.includes(Number(last.target)) ? Number(last.target) : DEFAULT_TARGET;
  const endCards = x.mode === 'mission' ? !!last.endCardsOnly : !!x.endCardsOnly;
  const auto = !!x.autoProve && !x.watched;
  const names = { 3: 'easier', 4: 'standard', 5: 'harder' };
  return `<div class="pp-setup">
    <fieldset class="pp-modes"><legend>Game</legend>
      ${radio('mode', 'plain', mode === 'plain', '<b>Plain game</b><small>One deal. Reach your target score.</small>')}
      ${radio('mode', 'mission', mode === 'mission', `<b>The story</b><small>Sixteen missions. Passed: ${progress.passedCount(data)} of ${MISSION_COUNT}.</small>`)}
    </fieldset>
    <div data-pp="plain"${mode === 'plain' ? '' : ' hidden'}>
      <fieldset class="pp-targets"><legend>Score to win</legend>
        ${TARGETS.map((t) => radio('target', t, t === target, `<b>${t}</b><small>${names[t]}</small>`)).join('')}
      </fieldset>
      ${box('endCardsOnly', 'End cards only', 'The advanced game: your covered cards are dealt face down.', endCards)}
    </div>
    <div data-pp="mission"${mode === 'mission' ? '' : ' hidden'}>
      <fieldset class="pp-missions"><legend>Missions</legend>${missionList(mission, data)}</fieldset>
      <div id="pp-brief" data-mission="${mission}">${brief(mission, data)}</div>
      <button type="button" class="linkbtn" data-action="setup-action" data-name="reset-story">Start the story again</button>
    </div>
    ${box('autoProve', 'Turn up proved cards for me', 'Leave this off to do the counting yourself and turn a card up once you know it.', auto)}
  </div>`;
}

/** The setup's extras from the form. A form without these fields gives the plain game. Help comes from saved progress. */
export function readExtras(form) {
  const f = (form && form.elements) || {};
  // A watched game (the bot in the one seat) turns proved cards up by itself and takes no help.
  const watched = !!(f.type0 && f.type0.value !== 'human');
  const autoProve = watched || !!(f.autoProve && f.autoProve.checked);
  const mark = watched ? { watched: true } : {};
  if (f.mode && f.mode.value === 'mission') {
    const wanted = Number(f.mission && f.mission.value);
    const mission = Object.hasOwn(MISSIONS, String(wanted)) ? wanted : 1;
    return { mode: 'mission', mission, help: watched ? 0 : progress.helpFor(mission), autoProve, ...mark };
  }
  const target = Number(f.target && f.target.value);
  return { mode: 'plain', target: TARGETS.includes(target) ? target : DEFAULT_TARGET, endCardsOnly: !!(f.endCardsOnly && f.endCardsOnly.checked), autoProve, ...mark };
}

/** Shows the fields of the chosen game, and the chosen mission's card. */
export function syncExtras(form) {
  const f = (form && form.elements) || {};
  if (!f.mode || typeof form.querySelector !== 'function') return;
  for (const part of ['plain', 'mission']) {
    const el = form.querySelector(`[data-pp="${part}"]`);
    if (el) el.hidden = f.mode.value !== part;
  }
  const el = form.querySelector('#pp-brief');
  const n = Number(f.mission && f.mission.value);
  if (el && el.dataset && MISSIONS[n] && el.dataset.mission !== String(n)) {
    el.dataset.mission = String(n);
    el.innerHTML = brief(n);
  }
}

/** setup.onAction: "Start the story again". */
export function onAction(name, setup) {
  if (name !== 'reset-story') return false;
  if (typeof confirm !== 'function' || !confirm('Start the story again? Every mission you have passed will be locked again, and your tries forgotten.')) return false;
  progress.resetStory();
  return { extras: { ...((setup && setup.extras) || {}), mode: 'mission', mission: 1, help: 0 } };
}
