// rules.js - the constants of the game. The "R" numbers in this folder are rule numbers.

/** The four suits, in the order piles are shown. */
export const SUITS = ['handsome', 'honest', 'devoted', 'cruel'];
export const SUIT_NAMES = { handsome: 'Handsome', honest: 'Honest', devoted: 'Devoted', cruel: 'Cruel' };

/** R2.1: the two table sizes. Always four columns; her row holds the rest of the deck, one card a trick. */
export const TABLES = {
  small: { numbers: 6, columns: 4, depth: 3, row: 12 },
  normal: { numbers: 8, columns: 4, depth: 4, row: 16 },
};

export const TARGETS = [3, 4, 5]; // R12.2: easier, standard, harder
export const DEFAULT_TARGET = 4;
export const MAX_HELP = 8; // R11.1

/** R1.3: trumps before and after the Letter. */
export const trumpsWhen = (letterOpen) => (letterOpen ? 'honest' : 'handsome');

// There are no Playtest switches: every game is played by the standard rules.
export const VARIANTS = [];
export const DEFAULT_RULES = {};
export const rulesCode = () => 'std';
