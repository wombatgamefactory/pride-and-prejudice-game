// index.js - the engine's public API. Import from here, not from the files behind it.

export { SUITS, SUIT_NAMES, TABLES, TARGETS, DEFAULT_TARGET, MAX_HELP, VARIANTS, DEFAULT_RULES, rulesCode, trumpsWhen } from './rules.js';
export { makeRng, deriveSeed, hashSeed, cloneRng, rngNext, rngInt, rngPick, shuffle, forkRng } from './rng.js';
export { makeCard, cardSuit, cardNumber, fullDeck, cardName, cardFace, backFace, beats } from './cards.js';
export { MISSIONS, MISSION_COUNT, MEN, menIn, manOf, summarise, passes, decide, progressLine } from './missions.js';
export { readSetup, cloneState, conservation, hiddenCards } from './state.js';
export { faceDownSlots, seenOf, provedSlots, playable } from './legality.js';
export { viewFor, legalActionsFromView, rowSlot, columnSlot, herLead, herAnswer } from './view.js';
export { startGame, applyAction, getValidActions, getPlayBlockReason, getActionBlockReason } from './actions.js';
export { possibleSuits, answerTo, hintFor, hintText } from './hints.js';
export { gameResult } from './scoring.js';
export { describeEvent } from './describe.js';
