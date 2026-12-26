// preview.js - the hint for a card, and the small effects on the drawn page. The hint is worked out from the view
// alone: never by playing the card on a copy, which would read a face-down suit.

import { viewFor, hintFor, hintText } from '../engine/index.js';
import { actionBlockReason } from '../engine/legality.js';
import { setLast } from '../game/progress.js';
import { curly } from './text.js';

export const previewCard = (state, card) => hintFor(viewFor(state, 0), card);
export const previewText = (hint) => curly(hintText(hint));

/** Marks the place in her row she would answer from, and sets the hint line's apostrophes. */
export function onPreview(hint, root) {
  for (const el of root.querySelectorAll('.pp-slot.is-answer')) el.classList.remove('is-answer');
  const line = root.querySelector('#preview');
  if (line && line.textContent) {
    const text = curly(line.textContent);
    if (text !== line.textContent) line.textContent = text;
  }
  if (hint && hint.lead && hint.her && hint.her.slot) {
    const slot = root.querySelector(`.pp-her [data-slot="${hint.her.slot}"]`);
    if (slot) slot.classList.add('is-answer');
  }
}

let lastKey = null; // what the player last had focus on, by data-key
let keyboard = false;
let wired = false;
let now = null; // the view-model last drawn

function wire(root) {
  wired = true;
  root.addEventListener('focusin', (e) => {
    const el = e.target.closest && e.target.closest('[data-key]');
    lastKey = el ? el.dataset.key : null;
  });
  document.addEventListener('keydown', () => { keyboard = true; }, true);
  document.addEventListener('pointerdown', () => { keyboard = false; }, true);
  // While you are choosing who leads, or which of her cards to turn up, the shared page ignores a click on a card:
  // say why, as every other refused click does.
  root.addEventListener('click', (e) => {
    const card = e.target.closest && e.target.closest('.hand .card.is-wait');
    const view = now && now.myTurn && !now.frame ? now.view : null;
    if (!card || !view || (view.phase !== 'lead' && view.phase !== 'help')) return;
    const note = root.querySelector('#note');
    if (note) note.textContent = curly(actionBlockReason(view, { type: 'play', card: card.dataset.card }) || '');
  });
}

/**
 * After each draw: a keyboard player keeps their place (a refusal redraws the page), and the setup page remembers the
 * game being played.
 */
export function onFrame(root, vm) {
  if (!wired) wire(root);
  now = vm;
  if (keyboard && lastKey && document.activeElement === document.body) {
    const again = root.querySelector(`button[data-key="${lastKey}"]`);
    if (again) again.focus({ preventScroll: true });
  }
  // the button just used has gone ("You lead", a move): go to the next thing to do, not back to the top of the page
  if (keyboard && vm.myTurn && !vm.frame && document.activeElement === document.body) {
    const next = root.querySelector('[data-step]') || root.querySelector('.hand .card.is-legal');
    if (next) next.focus({ preventScroll: true });
  }
  const b = vm.board;
  if (vm.humanSeats.length && b) {
    setLast({ mode: b.mode, mission: b.mission ? b.mission.number : null, target: b.target, endCardsOnly: b.endCardsOnly, autoProve: b.autoProve });
  }
}
