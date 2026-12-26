// mission.js - a mission's card, in real text. Everything here is public: who is in the deck and where the table
// differs, never where any card lies. It is marked data-public so the leak test can check it word for word.

import { MISSIONS, MEN, SUIT_NAMES, menIn, cardSuit, cardNumber } from '../engine/index.js';
import { esc, cardImg } from './assets.js';
import { aimText, curly } from './text.js';

/** The men who join (or change) before mission `n`: [{ man, card }]. */
export function comingIn(n) {
  const before = n > 1 ? menIn(n - 1) : {};
  return Object.entries(menIn(n)).filter(([man, card]) => before[man] !== card).map(([man, card]) => ({ man, card }));
}

/** What the table is like, as [label, words, new] rows. */
export function tableRows(n) {
  const m = MISSIONS[n];
  const small = m.table === 'small';
  return [
    ['Cards', small ? 'Numbers 1 to 6: 12 each, in columns of three' : 'Numbers 1 to 8: 16 each, in columns of four', m.isNew === 'cards'],
    ['Columns', m.endCardsOnly ? 'Face down except the end cards' : 'Face up', m.isNew === 'columns'],
    ['Jane', m.jane ? 'She will hold one card for you' : 'Not here', m.isNew === 'jane'],
    ['The Letter', m.letter ? 'In play: Honest is trumps once a column empties' : 'Not here: Handsome stays trumps', m.isNew === 'letter'],
  ];
}

const manLine = ({ man, card }) => `${MEN[man]}, ${cardNumber(card)} of ${SUIT_NAMES[cardSuit(card)]}`;

/**
 * @param {number} n  mission number
 * @param {{ pictures?: boolean, state?: { tries: number, passed: boolean }, help?: number }} opts
 */
export function missionCardHtml(n, { pictures = false, state = null, help = 0 } = {}) {
  const m = MISSIONS[n];
  const joins = comingIn(n);
  const rows = tableRows(n).map(([label, words, isNew]) => `<div><dt>${label}</dt><dd>${isNew ? '<b class="pp-new">New</b> ' : ''}${esc(curly(words))}</dd></div>`).join('');
  const notes = m.notes.map((t) => `<li>${esc(curly(t))}</li>`).join('');
  const who = joins.map((j) => `<li>${esc(manLine(j))}</li>`).join('');
  const faces = pictures && joins.length ? `<div class="pp-brief__faces">${joins.map((j) => `<span>${cardImg(j.card, n)}</span>`).join('')}</div>` : '';
  const tries = state ? `<p class="pp-brief__tries">${state.tries === 0 ? 'Not tried yet.' : `Tries: ${state.tries}. ${state.passed ? 'Passed.' : 'Not passed yet.'}`}${help > 0 ? ` <b>You may turn up ${help} of her cards first.</b>` : ''}</p>` : '';
  return `<div class="pp-brief" data-public="mission" data-n="${n}">
    <h3>Mission ${n}: ${esc(curly(m.title))}</h3>
    <p class="pp-brief__aim"><b>To pass:</b> ${esc(aimText(m))}.</p>
    <dl class="pp-brief__table">${rows}</dl>
    ${who || notes ? `<p class="pp-brief__label">Comes in</p><ul class="pp-brief__who">${who}${notes}</ul>` : ''}
    ${faces}
    <blockquote>“${esc(curly(m.quote))}”${m.who ? `<cite>${esc(curly(m.who))}</cite>` : ''}</blockquote>
    ${tries}
  </div>`;
}
