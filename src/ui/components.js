// components.js - the game screen: her row, your columns, Jane, the Letter, the trick, the piles and the current step.
// It draws from the public board (board.js) and view only.
//
// THE RULE: a face-down card is a slot and a number. Nothing about its slot's markup (class, data attribute, label,
// picture) may differ between suits, or between a card that is proved and one that isn't.

import { legalActionsFromView, manOf, cardSuit, cardNumber, SUIT_NAMES, MEN } from '../engine/index.js';
import { esc, img, cardImg, backImg, suitIcon } from './assets.js';
import { curly, num, an, points, shortMan, moveWords, orderOfPlay, promptText, aimText } from './text.js';
import { missionCardHtml } from './mission.js';

const missionNo = (b) => (b.mission ? b.mission.number : null);
const attr = (x) => esc(JSON.stringify(x));
const decide = (action) => `data-action="decide" data-decision="${attr(action)}"`;

// ---------------------------------------------------------------- "Play on": closing the early result

let closedResult = null; // the decided mission the player chose to play on through

/** True once "Play on" has been pressed for this game's decided mission. Called for every draw (port vmExtra). */
export function playingOn(board, options = {}) {
  const d = board && board.mission && board.mission.decided;
  if (!d) { closedResult = null; return false; }
  const key = `${board.mission.number}:${d.trick}`;
  if (options['play-on']) closedResult = key;
  return closedResult === key;
}

// ---------------------------------------------------------------- cards

/** The strip along the top of a face-up card: number, suit icon, and the suit's name or the man's. */
function head(card, man) {
  const s = cardSuit(card);
  const hat = man ? img('top-hat', { cls: 'pp-manmark', alt: '', w: 128, h: 128 }) : '';
  return `<span class="pp-head s-${s}"><b class="pp-n">${num(cardNumber(card))}</b>${suitIcon(s, 'pp-icon', '')}<span class="pp-word">${esc(man ? shortMan(man) : SUIT_NAMES[s])}</span>${hat}</span>`;
}

const face = (card, man, mission) => `<span class="pp-face">${cardImg(card, mission)}${head(card, man)}</span>`;
const back = (number) => `<span class="pp-face pp-face--back">${backImg(number)}<b class="pp-bignum">${num(number)}</b></span>`;
const fresh = (b, key) => (b.fx === key ? ' is-fresh' : '');
const label = (card, man) => (man ? `${MEN[man]}, ${cardNumber(card)} of ${SUIT_NAMES[cardSuit(card)]}` : `${cardNumber(card)} of ${SUIT_NAMES[cardSuit(card)]}`);

// ---------------------------------------------------------------- Mrs Bennet's row

/** Her row in two lines for a narrow screen, broken between numbers, as near the middle as that allows. */
function lines(row) {
  const half = row.length / 2;
  let at = row.length;
  for (let i = 1; i < row.length; i++) if (row[i].number !== row[i - 1].number && Math.abs(i - half) < Math.abs(at - half)) at = i;
  return [row.slice(0, at), row.slice(at)].filter((l) => l.length);
}

function rowSlot(b, s, place, ctx) {
  const at = `data-slot="${s.slot}" data-key="${s.slot}"`;
  if (s.played) return `<span class="pp-slot is-gap" ${at} role="img" aria-label="Place ${place}: played"></span>`;
  const next = b.herNext && b.herNext.slot === s.slot && b.phase !== 'over' ? ' is-next' : '';
  const tag = next ? '<span class="pp-tag">her lead</span>' : '';
  if (s.card) {
    return `<span class="pp-slot is-up${next}${fresh(b, s.slot)}" ${at} role="img" aria-label="Mrs Bennet’s card ${place}: ${esc(label(s.card, s.man))}">${face(s.card, s.man, missionNo(b))}${tag}</span>`;
  }
  const words = `Mrs Bennet’s card ${place}: ${an(s.number)} ${s.number}, face down`;
  if (!ctx.interactive) return `<span class="pp-slot is-down${next}" ${at} role="img" aria-label="${words}">${back(s.number)}${tag}</span>`;
  // While help is being chosen, a card already proved still turns up for nothing: it must not cost a choice. The two
  // look exactly alike, so the page does no counting for the player.
  const help = b.phase === 'help' && !ctx.proved.includes(s.slot);
  const primary = help && !ctx.firstHelp ? ' btn--primary' : '';
  if (help) ctx.firstHelp = true;
  return `<button type="button" class="pp-slot is-down${next}${primary}" ${at} ${decide({ type: help ? 'help' : 'turn-up', slot: s.slot })}${help && ctx.mine ? ' data-step="1"' : ''} aria-label="${words}. ${b.phase === 'help' ? 'Turn it up' : 'Turn it up if you have proved it'}">${back(s.number)}${tag}</button>`;
}

function herRow(b, ctx) {
  const parts = lines(b.row);
  const longest = Math.max(...parts.map((l) => l.length));
  let place = 0;
  const rows = parts.map((line) => `<div class="pp-rowline">${line.map((s) => rowSlot(b, s, ++place, ctx)).join('')}</div>`).join('');
  return `<div class="pp-her${b.phase === 'help' ? ' decision is-choosing' : ''}">
      <h2 class="pp-h">Mrs Bennet’s row</h2>
      <div class="pp-row" style="--total:${b.row.length};--longest:${longest}">${rows}</div>
    </div>`;
}

// ---------------------------------------------------------------- the piles

const PILE_ORDER = ['devoted', 'cruel', 'handsome', 'honest']; // the two that score come first

function chip(card, mission) {
  const man = manOf(mission, card);
  const s = cardSuit(card);
  const text = label(card, man);
  return `<span class="pp-chip s-${s}${man ? ' is-man' : ''}" title="${esc(text)}" role="img" aria-label="${esc(text)}"><b>${num(cardNumber(card))}</b>${suitIcon(s, 'pp-icon', '')}${man ? img('top-hat', { cls: 'pp-hat', alt: '', w: 128, h: 128 }) : ''}</span>`;
}

function pile(name, suit, cards, mission) {
  const sorted = [...cards].sort((a, b) => cardNumber(a) - cardNumber(b));
  return `<li class="pp-pile"><span class="pp-pile__name">${suitIcon(suit, 'pp-icon', '')}<span>${name}</span></span><span class="pp-chips">${sorted.map((c) => chip(c, mission)).join('')}</span></li>`;
}

function piles(cards, b, { since = false } = {}) {
  const mission = missionNo(b);
  const of = (s) => cards.filter((c) => cardSuit(c) === s);
  return `<ul class="pp-piles">${PILE_ORDER.map((s) => {
    // mission 11: once the Letter is open the Honest men you win go on a second pile
    if (s === 'honest' && since) {
      const before = of(s).filter((c) => !b.sinceLetter.includes(c));
      return pile('Honest, before', s, before, mission) + pile('Since the Letter', s, b.sinceLetter, mission);
    }
    return pile(SUIT_NAMES[s], s, of(s), mission);
  }).join('')}</ul>`;
}

// ---------------------------------------------------------------- the status line

const count = (cards, s) => cards.filter((c) => cardSuit(c) === s).length;
const trumpsWords = (b) => `<span class="pp-stat pp-trumps">${suitIcon(b.trumps, 'pp-icon', '')}<span><b>${SUIT_NAMES[b.trumps]}</b> is trumps</span></span>`;

function status(b) {
  const trick = b.phase === 'over'
    ? `Tricks played: <b>${b.trickNo}</b> of ${b.tricksTotal}`
    : `Trick <b>${Math.min(b.trickNo + 1, b.tricksTotal)}</b> of ${b.tricksTotal}`;
  const m = b.mission;
  const need = m ? (m.minimum > 0 ? `at least ${m.minimum}` : '') : `${b.target} to win`;
  const mission = m
    ? `<span class="pp-stat pp-stat--aim">Mission ${m.number}: <b>${esc(curly(aimText(m)))}</b></span>
       <span class="pp-stat pp-stat--progress">${esc(curly(m.progress || ''))}</span>`
    : `<span class="pp-stat pp-stat--progress">Devoted won: ${count(b.won, 'devoted')}. Cruel won: ${count(b.won, 'cruel')}.</span>`;
  return `<div class="pp-status">
      <span class="pp-stat">${trick}</span>
      <span class="pp-stat pp-stat--score">Score <b>${points(b.score)}</b>${need ? ` <small>(${need})</small>` : ''}</span>
      ${trumpsWords(b)}
      ${mission}
    </div>`;
}

// ---------------------------------------------------------------- the trick and the Letter

function trickHtml(b) {
  const coming = !b.trick && b.phase === 'move' && b.leader === 'mrs' && b.herNext ? b.herNext : null;
  const last = !b.trick && !coming ? b.lastTrick : null;
  const plays = b.trick ? b.trick.plays : last ? last.plays : [];
  const winner = b.trick ? b.judged || null : last ? last.winner : null;
  const title = b.trick ? 'This trick' : coming ? 'Coming next' : last ? 'Last trick' : 'The trick';
  const seat = (by, name) => {
    const p = plays.find((x) => x.by === by);
    let card = '<span class="pp-empty"></span>';
    if (p) card = face(p.card, p.man, missionNo(b));
    else if (coming && by === 'mrs') card = coming.card ? face(coming.card, coming.man, missionNo(b)) : back(coming.number);
    const won = winner === by ? ' is-winner' : '';
    return `<div class="pp-play${won}${fresh(b, `trick-${by}`)}">
        <span class="pp-play__who">${name}</span>${card}
        <span class="pp-play__tag">${winner === by ? 'Wins' : ''}</span>
      </div>`;
  };
  const msg = winner ? (winner === 'you' ? 'You won it.' : 'Mrs Bennet won it.') : coming ? 'After your move.' : '';
  return `<div class="area-centre pp-trick${last ? ' is-last' : ''}${!b.trick && !coming && !last ? ' is-empty' : ''}">
      <h2 class="pp-h">${title}</h2>
      <div class="pp-trick__cards">${seat('mrs', 'Mrs Bennet')}${seat('you', 'You')}</div>
      <p class="pp-trick__msg">${msg}</p>
    </div>`;
}

function letterHtml(b) {
  const L = b.letter;
  const picture = L.inPlay ? `<span class="pp-letter__card${fresh(b, 'letter')}">${img(L.open ? 'letter-open' : 'letter-sealed', { cls: 'pp-img', alt: L.open ? 'The Letter, open' : 'The Letter, sealed', w: 400, h: 559 })}</span>` : '';
  const words = !L.inPlay ? 'No Letter in this mission.' : L.open ? 'The Letter has arrived, for the rest of the game.' : 'The Letter turns the first time one of your columns empties.';
  return `<div class="pp-letter">
      ${picture}
      <div class="pp-letter__text">${trumpsWords(b)}<p>${words}</p></div>
    </div>`;
}

export function tableHtml(vm) {
  const b = vm.board;
  const interactive = vm.humanSeats.length > 0 && b.phase !== 'over';
  return `<div class="pp-table">
    ${status(b)}
    <div class="pp-lost">
      <h2 class="pp-h">Lost cards</h2>
      ${piles(b.lost, b)}
    </div>
    ${herRow(b, { interactive, mine: vm.myTurn, proved: vm.view ? vm.view.proved : [], firstHelp: false })}
    ${trickHtml(b)}
    ${letterHtml(b)}
  </div>`;
}

// ---------------------------------------------------------------- your columns, Jane and the current step

function strip(b, s, column, ctx) {
  const at = `data-slot="${s.slot}" data-key="${s.slot}"`;
  if (s.card) return `<span class="pp-strip is-up${fresh(b, s.slot)}" ${at} role="img" aria-label="Column ${column}, covered: ${esc(label(s.card, s.man))}">${head(s.card, s.man)}</span>`;
  const words = `Column ${column}, covered: ${an(s.number)} ${s.number}, face down`;
  const inner = `<b class="pp-n">${num(s.number)}</b><span class="pp-word">face down</span><b class="pp-q" aria-hidden="true">?</b>`;
  if (!ctx.interactive) return `<span class="pp-strip is-down" ${at} role="img" aria-label="${words}">${inner}</span>`;
  return `<button type="button" class="pp-strip is-down" ${at} ${decide({ type: 'turn-up', slot: s.slot })} aria-label="${words}. Turn it up if you have proved it">${inner}</button>`;
}

/** An available card: a button when the player holds the hand, else just the card. */
function endCard(b, card, man, where, ctx) {
  const mission = missionNo(b);
  if (!ctx.hand || !ctx.hand.includes(card)) return `<span class="pp-end">${face(card, man, mission)}</span>`;
  const known = ctx.mine && ctx.reasons.has(card);
  const reason = known ? ctx.reasons.get(card) : null;
  const cls = !known ? 'is-wait' : reason === null ? 'is-legal' : 'is-blocked';
  return `<button type="button" class="card pp-end ${cls}" data-action="play" data-card="${esc(card)}" data-key="end-${esc(card)}"${reason ? ` title="${esc(curly(reason))}"` : ''} aria-label="${esc(label(card, man))}, ${where}">${face(card, man, mission)}</button>`;
}

function moveButtons(b, from, ctx) {
  const list = ctx.moves.filter((a) => a.from === from);
  if (!list.length) return '';
  return `<span class="pp-moves">${list.map((a) => {
    const w = moveWords(b, a);
    return `<button type="button" class="pp-move" ${decide(a)} data-key="move-${a.type}-${a.from}-${a.to ?? ''}" aria-label="${esc(w.label)}" title="${esc(w.label)}">${w.text}</button>`;
  }).join('')}</span>`;
}

function columnHtml(b, c, ctx) {
  const col = b.columns[c];
  const end = col[col.length - 1];
  let last = `<span class="pp-empty" data-slot="col-${c}-0">Empty</span>`;
  if (end) {
    last = end.card
      ? `<span class="pp-endbox${fresh(b, end.slot)}" data-slot="${end.slot}">${endCard(b, end.card, end.man, `end of column ${c + 1}`, ctx)}</span>`
      : `<span class="pp-endbox is-down" data-slot="${end.slot}" role="img" aria-label="Column ${c + 1}, end card: ${an(end.number)} ${end.number}, face down">${back(end.number)}</span>`;
  }
  return `<div class="pp-col" role="group" aria-label="Column ${c + 1}">
      <p class="pp-col__name">Column ${c + 1}</p>
      ${col.slice(0, -1).map((s) => strip(b, s, c + 1, ctx)).join('')}
      ${last}
      ${moveButtons(b, c, ctx)}
    </div>`;
}

function janeHtml(b, ctx) {
  if (!b.jane.inPlay) return '';
  const her = img('jane', { cls: 'pp-img', alt: 'Jane’s card', w: 400, h: 559 });
  const held = b.jane.card
    ? `<span class="pp-jane__her is-under">${her}</span><span class="pp-endbox pp-jane__held${fresh(b, 'jane')}">${endCard(b, b.jane.card, b.jane.man, 'held by Jane', ctx)}</span>`
    : `<span class="pp-jane__her">${her}</span><span class="pp-jane__free">She can hold one card</span>`;
  return `<div class="pp-col pp-jane${b.jane.card ? ' is-holding' : ''}" role="group" aria-label="Jane">
      <p class="pp-col__name">${b.jane.card ? 'With Jane' : 'Jane'}</p>
      <span class="pp-jane__stack">${held}</span>
      ${moveButtons(b, 'jane', ctx)}
    </div>`;
}

/** The result, as soon as it is certain, with "Finish here" (only when the engine offers it) and "Play on". */
function decidedHtml(vm, b) {
  const m = b.mission;
  if (!m || !m.decided || b.phase === 'over' || !vm.myTurn || vm.ui.playOn) return '';
  if (!legalActionsFromView(vm.view).some((a) => a.type === 'finish')) return '';
  const passed = m.decided.result === 'passed';
  const why = passed
    ? 'Nothing that happens now can change it.'
    : m.decided.by === 'score' ? `You can no longer reach a score of ${m.minimum}.` : `${curly(m.progress || '')}.`;
  return `<div class="pp-decided" data-result="${m.decided.result}" role="status">
      <p><b>${passed ? 'Mission passed already.' : 'This mission can no longer be passed.'}</b> ${esc(why)}</p>
      <span class="pp-buttons"><button type="button" class="btn pp-finish" ${decide({ type: 'finish' })}>Finish here</button><button type="button" class="btn" data-action="option" data-option="play-on">Play on</button></span>
    </div>`;
}

/** The buttons of the step: who leads, or "no move". Cards are their own buttons. */
function stepButtons(vm, b) {
  if (!vm.myTurn) return '';
  if (b.phase === 'lead') {
    const hers = b.herNext ? ` <small>her ${b.herNext.number} is coming</small>` : '';
    return `<button type="button" class="btn btn--primary" ${decide({ type: 'lead', who: 'you' })} data-step="1">You lead</button>
      <button type="button" class="btn" ${decide({ type: 'lead', who: 'mrs' })}>She leads${hers}</button>`;
  }
  if (b.phase === 'move' && b.leader === 'mrs') return `<button type="button" class="btn btn--primary" ${decide({ type: 'no-move' })} data-step="1">No move: turn her card up</button>`;
  return '';
}

export function handBoxHtml(vm) {
  const b = vm.board;
  const watching = vm.humanSeats.length === 0;
  const mine = !!(vm.myTurn && vm.view);
  const ctx = {
    hand: vm.hand, mine, reasons: vm.reasons, interactive: !watching && b.phase !== 'over',
    moves: mine ? legalActionsFromView(vm.view).filter((a) => a.type === 'link' || a.type === 'jane') : [],
  };
  const order = orderOfPlay(b);
  const steps = order.steps.map((s, i) => `<li${i === order.now ? ' class="is-now" aria-current="step"' : ''}><span class="pp-stepn">${i + 1}</span> ${s}</li>`).join('');
  const buttons = stepButtons(vm, b);
  return `<section class="handbox pp-handbox" aria-label="What to do now, and your columns">
    <div class="pp-now decision">
      ${b.phase === 'over' ? '' : `<ol class="pp-steps" aria-label="The order of play">${steps}</ol>`}
      ${decidedHtml(vm, b)}
      <p class="pp-prompt">${esc(promptText(b, { mine, watching }))}</p>
      ${buttons ? `<div class="pp-buttons">${buttons}</div>` : ''}
      <p id="preview" class="preview"></p>
      <p id="note" class="note" role="alert">${esc(curly(vm.ui.note || ''))}</p>
    </div>
    <div class="pp-yours">
      <h2 class="pp-h">Your columns</h2>
      <div class="hand pp-hand${b.jane.inPlay ? ' has-jane' : ''}">${b.columns.map((_, c) => columnHtml(b, c, ctx)).join('')}${janeHtml(b, ctx)}</div>
    </div>
  </section>`;
}

// ---------------------------------------------------------------- the side: the mission, the won cards, the log

function missionPanel(vm, b) {
  const m = b.mission;
  if (!m) return '';
  const d = m.decided;
  const open = vm.ui.panels && vm.ui.panels.card ? ' open' : '';
  // after "Play on" the way out stays here, quietly
  const finish = d && vm.ui.playOn && vm.myTurn && b.phase !== 'over' ? `<button type="button" class="btn btn--small pp-finish" ${decide({ type: 'finish' })}>Finish here</button>` : '';
  return `<section class="panel pp-mission">
      <h2>Mission ${m.number}: ${esc(curly(m.title))}</h2>
      <p class="pp-mission__aim"><b>To pass:</b> ${esc(curly(aimText(m)))}.</p>
      <p>${esc(curly(m.progress || ''))}</p>
      ${m.minimum > 0 ? `<p>Score ${points(b.score)}, and ${m.minimum} or more is needed.</p>` : ''}
      ${d ? `<p class="pp-mission__done" data-result="${d.result}"><b>${d.result === 'passed' ? 'Passed already.' : 'Failed already.'}</b></p>` : ''}
      ${finish}
      <details data-panel="card"${open}><summary>The mission card</summary>${missionCardHtml(m.number)}</details>
    </section>`;
}

export function sideHtml(vm) {
  const b = vm.board;
  const open = vm.ui.panels && vm.ui.panels.log === false ? '' : ' open';
  const since = !!(b.mission && b.mission.number === 11 && b.letter.open);
  return `<aside class="side pp-side">
    ${missionPanel(vm, b)}
    <section class="panel pp-won">
      <h2>Won cards <small>score ${points(b.score)}</small></h2>
      ${piles(b.won, b, { since })}
    </section>
    <details class="panel pp-log" data-panel="log"${open}><summary>What has happened</summary>
      <ul class="log__list">${[...vm.log].reverse().map((l) => `<li class="log__item${l.kind === 'hand' ? ' log__item--hand' : ''}">${esc(curly(l.text))}</li>`).join('')}</ul>
    </details>
  </aside>`;
}

// ---------------------------------------------------------------- the end

export function scorePadHtml(vm) {
  const b = vm.board;
  return `<table class="pp-pad"><tbody>
    <tr><th scope="row">Devoted men won</th><td>${count(b.won, 'devoted')}</td></tr>
    <tr><th scope="row">Cruel men won</th><td>${count(b.won, 'cruel')}</td></tr>
    <tr class="pp-pad__score"><th scope="row">Score</th><td>${points(b.score)}</td></tr>
    <tr><th scope="row">Tricks won</th><td>${b.tricksWon} of ${b.trickNo}</td></tr>
  </tbody></table>`;
}

/** The one deal ends with the game, so there is no deal-end frame. */
export const dealEndPanel = () => null;
/** One seat: the kit draws no ranking. */
export const rankTotalHtml = () => '';
