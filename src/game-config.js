// game-config.js - the one place the game's name, slug and public address live in code. Tests read these constants.

/** Display name. */
export const GAME_NAME = 'Pride and Prejudice';
/** kebab-case: repo name, storage keys, export file names, the analytics game_name. */
export const GAME_SLUG = 'pride-and-prejudice';
/** The strap line for the landing page hero. */
export const GAME_TAGLINE = 'A solo trick-taking game of first impressions.';
/** Where the finished game is published (trailing slash). */
export const PUBLISH_URL = 'https://www.wombatgamefactory.com/pride-and-prejudice-game/';
/** The rule book the landing page and the How to play dialog link to. */
export const RULEBOOK_URL = 'rules/pride-and-prejudice-rule-book-v8.pdf';
/** Footer line under the setup form. */
export const FOOTER_VERSION = '© 2026 Dean Morris. All rights reserved. · Prototype';

/** The public contact address for bug reports. */
export const CONTACT_EMAIL = 'info@wombatgamefactory.com';

/** A solo game: one seat. Mrs Bennet is part of the engine, not a seat. */
export const PLAYER_COUNTS = [1];
export const MAX_SEATS = 1;

/** Prefix for localStorage keys and export file names. */
export const STORE_PREFIX = GAME_SLUG;
