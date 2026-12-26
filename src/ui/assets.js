// assets.js - this game's art ids and card pictures. The generic half is the kit's (src/kit/assets.js) and is re-exported.
//
// A picture is only ever asked for with a card that is face up (cardImg) or with a bare number (backImg): nothing here
// may put a face-down card's suit or name into the page.

import { SUITS, SUIT_NAMES, cardFace, backFace, cardName, cardSuit, cardNumber } from '../engine/index.js';
import { esc, img } from '../kit/assets.js';

export { esc, loadManifest, useManifest, assetUrl, builtInIds, chip, img, installImageFallback, resetAssets } from '../kit/assets.js';

const NAMED = ['bingley', 'wickham-handsome', 'denny', 'darcy-cruel', 'collins', 'fitzwilliam', 'darcy-honest', 'wickham-cruel', 'stone', 'gardiner', 'darcy-devoted'];

const BUILT_IN = {};
for (const s of SUITS) for (let n = 1; n <= 8; n++) BUILT_IN[`face-${s}-${n}`] = `cards/face-${s}-${n}.webp`;
for (const n of NAMED) BUILT_IN[`named-${n}`] = `cards/named-${n}.webp`;
for (let n = 1; n <= 8; n++) BUILT_IN[`back-${n}`] = `cards/back-${n}.webp`;
for (const id of ['jane', 'letter-sealed', 'letter-open']) BUILT_IN[id] = `cards/${id}.webp`;
for (const s of SUITS) { BUILT_IN[`suit-${s}`] = `suit-${s}.webp`; BUILT_IN[`job-${s}`] = `job-${s}.webp`; }
for (const id of ['top-hat', 'hero-wide', 'key-art-main']) BUILT_IN[id] = `${id}.webp`;
BUILT_IN.favicon = 'favicon.png';

/** The id -> file table, as a fresh object. The port's art.builtIn returns it. */
export function builtInTable() {
  return { ...BUILT_IN };
}

/** A face-up card. `mission` is the mission number or null (named men have their own faces). */
export function cardImg(card, mission = null, cls = 'pp-img') {
  const name = cardName(card, mission);
  return img(cardFace(card, mission), {
    cls, alt: name, label: name, w: 400, h: 559,
    fallback: `<span class="asset-chip ${esc(cls)}" role="img" aria-label="${esc(name)}">${cardNumber(card)} ${esc(cardSuit(card))}</span>`,
  });
}

/** A suit's round icon. Its alt text is the suit's name, so give it only for a card that is face up (or a suit in general). */
export function suitIcon(suit, cls = 'pp-icon', alt = SUIT_NAMES[suit]) {
  return img(`suit-${suit}`, { cls, alt, label: SUIT_NAMES[suit], w: 128, h: 128 });
}

/** A face-down card: its number and nothing else. */
export function backImg(number, cls = 'pp-img') {
  const label = `Face down, number ${number}`;
  return img(backFace(number), {
    cls, alt: label, label, w: 400, h: 559,
    fallback: `<span class="asset-chip ${esc(cls)}" role="img" aria-label="${esc(label)}">${Number(number)}</span>`,
  });
}
