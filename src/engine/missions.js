// missions.js - the sixteen missions: words, tables, named men, tests, progress lines and early results.
// THE ONE PLACE to change a mission. Everything here reads cards already played, never a card in play.
//
// Fields of MISSIONS[n]:
//   title, aim, minimum (score also needed; 0 = none), quote, who ('' = the narrator)
//   table 'small' | 'normal', jane, letter (are they in play), endCardsOnly
//   isNew    the part of the table that is new since the last mission: 'cards' | 'columns' | 'jane' | 'letter' | null
//   swaps    who comes in before this mission; notes: other lines of the mission card
//   pictures what the brief shows: { suit, number?, avoid? } (avoid = a man you must not win)

export const MISSIONS = {
  1: {
    title: 'The assembly', aim: 'Win Mr Bingley', minimum: 0,
    table: 'small', jane: false, letter: false, endCardsOnly: false, isNew: null,
    swaps: ['Mr Bingley, 6 of Devoted'], notes: [],
    pictures: [{ suit: 'devoted', number: 6 }],
    quote: '...a single man in possession of a good fortune must be in want of a wife.', who: '',
  },
  2: {
    title: 'Jane is ill', aim: 'Score 1 or more', minimum: 0,
    table: 'small', jane: false, letter: false, endCardsOnly: false, isNew: null,
    swaps: [], notes: [],
    pictures: [],
    quote: 'I find myself very unwell this morning, which, I suppose, is to be imputed to my getting wet through yesterday.', who: 'Jane',
  },
  3: {
    title: 'The officers', aim: 'Win Mr Wickham or Mr Denny, but not both', minimum: 1,
    table: 'small', jane: true, letter: false, endCardsOnly: false, isNew: 'jane',
    swaps: ['Mr Wickham, 1 of Handsome', 'Mr Denny, 3 of Handsome'], notes: [],
    pictures: [{ suit: 'handsome', number: 1 }, { suit: 'handsome', number: 3 }],
    quote: 'I remember the time when I liked a red coat myself very well...', who: 'Mrs Bennet',
  },
  4: {
    title: 'A safe promise', aim: 'Don\'t win Mr Darcy', minimum: 1,
    table: 'normal', jane: true, letter: false, endCardsOnly: false, isNew: 'cards',
    swaps: ['Mr Darcy, 8 of Cruel'], notes: [],
    pictures: [{ suit: 'cruel', number: 8, avoid: true }],
    quote: '...I may safely promise you never to dance with him.', who: 'Elizabeth',
  },
  5: {
    title: 'The same partner', aim: 'Never win three tricks in a row', minimum: 1,
    table: 'normal', jane: true, letter: false, endCardsOnly: false, isNew: null,
    swaps: [], notes: [],
    pictures: [],
    quote: '...she was the only creature in the room that he asked a second time.', who: 'Mrs Bennet',
  },
  6: {
    title: 'Mary at the piano', aim: 'Win no more than 5 tricks', minimum: 1,
    table: 'normal', jane: true, letter: false, endCardsOnly: false, isNew: null,
    swaps: [], notes: [],
    pictures: [],
    quote: 'You have delighted us long enough. Let the other young ladies have time to exhibit.', who: 'Mr Bennet',
  },
  7: {
    title: 'Mr Collins proposes', aim: 'Don\'t win Mr Collins', minimum: 1,
    table: 'normal', jane: true, letter: false, endCardsOnly: true, isNew: 'columns',
    swaps: ['Mr Collins, 5 of Devoted'], notes: [],
    pictures: [{ suit: 'devoted', number: 5, avoid: true }],
    quote: 'Your mother will never see you again if you do not marry Mr. Collins, and I will never see you again if you do.', who: 'Mr Bennet',
  },
  8: {
    title: 'Charlotte is not romantic', aim: 'Win no more than 3 Devoted and Cruel men, counted together', minimum: 0,
    table: 'normal', jane: true, letter: false, endCardsOnly: false, isNew: null,
    swaps: [], notes: [],
    pictures: [{ suit: 'devoted' }, { suit: 'cruel' }],
    quote: 'I am not romantic, you know. I never was. I ask only a comfortable home...', who: 'Charlotte Lucas',
  },
  9: {
    title: 'Netherfield is empty', aim: 'Win no more than 1 Devoted man', minimum: 0,
    table: 'normal', jane: false, letter: false, endCardsOnly: false, isNew: null,
    swaps: [], notes: [],
    pictures: [{ suit: 'devoted' }],
    quote: 'The whole party have left Netherfield by this time...', who: 'Jane',
  },
  10: {
    title: 'Dinner at Rosings', aim: 'Win Colonel Fitzwilliam, and win 7, 8 or 9 tricks in all', minimum: 1,
    table: 'normal', jane: false, letter: false, endCardsOnly: false, isNew: null,
    swaps: ['Colonel Fitzwilliam, 4 of Honest'], notes: [],
    pictures: [{ suit: 'honest', number: 4 }],
    quote: 'I must have my share in the conversation...', who: 'Lady Catherine',
  },
  11: {
    title: 'The letter', aim: 'Win 4 or more Honest men after the Letter is turned', minimum: 1,
    table: 'normal', jane: true, letter: true, endCardsOnly: false, isNew: 'letter',
    swaps: ['Mr Darcy, now 8 of Honest', 'Mr Wickham, now 1 of Cruel'], notes: ['Strangers take their old places', 'Once open: a new Honest pile'],
    pictures: [{ suit: 'honest' }],
    quote: 'Till this moment, I never knew myself.', who: 'Elizabeth',
  },
  12: {
    title: 'Pemberley', aim: 'Win Mr Darcy', minimum: 2,
    table: 'normal', jane: false, letter: true, endCardsOnly: false, isNew: null,
    swaps: [], notes: [],
    pictures: [{ suit: 'honest', number: 8 }],
    quote: '...to be mistress of Pemberley might be something!', who: '',
  },
  13: {
    title: 'The elopement', aim: 'Win Mr Bingley, but not Mr Wickham or Mr Stone', minimum: 1,
    table: 'normal', jane: true, letter: true, endCardsOnly: true, isNew: null,
    swaps: ['Mr Stone, 4 of Cruel'], notes: [],
    pictures: [{ suit: 'devoted', number: 6 }, { suit: 'cruel', number: 1, avoid: true }, { suit: 'cruel', number: 4, avoid: true }],
    quote: 'They are gone off together from Brighton.', who: 'Elizabeth',
  },
  14: {
    title: 'The family\'s good name', aim: 'Win Mr Gardiner, and no more than 1 Cruel man', minimum: 1,
    table: 'normal', jane: true, letter: true, endCardsOnly: false, isNew: null,
    swaps: ['Mr Gardiner, 5 of Honest'], notes: [],
    pictures: [{ suit: 'honest', number: 5 }, { suit: 'cruel' }],
    quote: '...her reputation is no less brittle than it is beautiful...', who: 'Mary',
  },
  15: {
    title: 'Lady Catherine calls', aim: 'Win no 8s', minimum: 1,
    table: 'normal', jane: true, letter: true, endCardsOnly: false, isNew: null,
    swaps: [], notes: [],
    pictures: [],
    quote: 'Are the shades of Pemberley to be thus polluted?', who: 'Lady Catherine',
  },
  16: {
    title: 'Two weddings', aim: 'Win Mr Bingley, then Mr Darcy, in that order', minimum: 1,
    table: 'normal', jane: true, letter: true, endCardsOnly: false, isNew: null,
    swaps: ['Mr Darcy, now 8 of Devoted'], notes: ['A stranger takes his old place'],
    pictures: [{ suit: 'devoted', number: 6 }, { suit: 'devoted', number: 8 }],
    quote: '...Mrs. Bennet got rid of her two most deserving daughters.', who: '',
  },
};

export const MISSION_COUNT = 16;

// ---------------------------------------------------------------- named men (R12.4)

export const MEN = {
  bingley: 'Mr Bingley', wickham: 'Mr Wickham', denny: 'Mr Denny', darcy: 'Mr Darcy', collins: 'Mr Collins',
  fitzwilliam: 'Colonel Fitzwilliam', stone: 'Mr Stone', gardiner: 'Mr Gardiner',
};

/** Who joins before which mission. A man who joins again has a new card; a stranger takes his old place. */
const JOINS = {
  1: { bingley: 'devoted-6' },
  3: { wickham: 'handsome-1', denny: 'handsome-3' },
  4: { darcy: 'cruel-8' },
  7: { collins: 'devoted-5' },
  10: { fitzwilliam: 'honest-4' },
  11: { darcy: 'honest-8', wickham: 'cruel-1' },
  13: { stone: 'cruel-4' },
  14: { gardiner: 'honest-5' },
  16: { darcy: 'devoted-8' },
};

const MEN_IN = {}; // mission -> { man: card }
const MAN_AT = {}; // mission -> { card: man }
for (let n = 1; n <= MISSION_COUNT; n++) {
  MEN_IN[n] = { ...(MEN_IN[n - 1] || {}), ...(JOINS[n] || {}) };
  MAN_AT[n] = Object.fromEntries(Object.entries(MEN_IN[n]).map(([man, card]) => [card, man]));
}

/** The named men in a mission's deck: { man: card }. The plain game (null) has none (R12.5). */
export const menIn = (mission) => (mission ? { ...MEN_IN[mission] } : {});

/** The named man a card is in this mission ('bingley'), or null. Ask only about a face-up card. */
export const manOf = (mission, card) => (mission && MAN_AT[mission][card]) || null;

// ---------------------------------------------------------------- what the played cards say (R12.26, R12.27)

const suitOf = (card) => card.slice(0, card.indexOf('-'));
const SUIT_LIST = ['handsome', 'honest', 'devoted', 'cruel'];

/**
 * The facts every test uses, from finished tricks only.
 * @param {{winner:'you'|'mrs', letterOpen:boolean, plays:{card:string}[]}[]} tricks
 * @param {number} numbers  6 or 8 (the deck is known, so the unplayed cards are known as a set)
 */
export function summarise(tricks, numbers) {
  const at = {}; // card -> [won by you?, trick index]
  const won = { handsome: 0, honest: 0, devoted: 0, cruel: 0 };
  const left = { handsome: numbers, honest: numbers, devoted: numbers, cruel: numbers };
  let t = 0; let run = 0; let longest = 0; let honestAfter = 0;
  tricks.forEach((trick, i) => {
    const mine = trick.winner === 'you';
    if (mine) t++;
    run = mine ? run + 1 : 0;
    longest = Math.max(longest, run);
    for (const { card } of trick.plays) {
      const s = suitOf(card);
      at[card] = [mine, i];
      left[s]--;
      if (mine) won[s]++;
      if (mine && s === 'honest' && trick.letterOpen) honestAfter++; // R12.24: the trick was played with the Letter open
    }
  });
  return {
    tricksWon: t,
    tricksLeft: (SUIT_LIST.length * numbers) / 2 - tricks.length,
    run,
    longest,
    won, // cards won, by suit
    left, // cards not played yet, by suit
    honestAfter,
    score: won.devoted - won.cruel,
    isWon: (card) => !!at[card] && at[card][0],
    isLost: (card) => !!at[card] && !at[card][0],
    trickOf: (card) => (at[card] ? at[card][1] : -1),
  };
}

// ---------------------------------------------------------------- the tests
// Each: test(S, men) at the end; failed / safe(S, men) = the aim can no longer be met / missed (R12.30 to R12.45);
// progress(S, men) = the public line. The minimum score is judged separately, below (R12.28, R12.29).

const fate = (S, card, name) => `${name}: ${S.isWon(card) ? 'won' : S.isLost(card) ? 'lost' : 'not played yet'}`;
const fates = (S, men, ...who) => who.map((m) => fate(S, men[m], MEN[m])).join('. ');
const eights = SUIT_LIST.map((s) => `${s}-8`);

const TESTS = {
  1: {
    test: (S, m) => S.isWon(m.bingley),
    failed: (S, m) => S.isLost(m.bingley),
    safe: (S, m) => S.isWon(m.bingley),
    progress: (S, m) => fates(S, m, 'bingley'),
  },
  2: {
    test: (S) => S.score >= 1,
    failed: (S) => S.score + S.left.devoted < 1,
    safe: (S) => S.score - S.left.cruel >= 1,
    progress: (S) => `Score: ${S.score} (1 needed)`,
  },
  3: {
    test: (S, m) => S.isWon(m.wickham) !== S.isWon(m.denny),
    failed: (S, m) => (S.isWon(m.wickham) && S.isWon(m.denny)) || (S.isLost(m.wickham) && S.isLost(m.denny)),
    safe: (S, m) => (S.isWon(m.wickham) && S.isLost(m.denny)) || (S.isLost(m.wickham) && S.isWon(m.denny)),
    progress: (S, m) => fates(S, m, 'wickham', 'denny'),
  },
  4: {
    test: (S, m) => !S.isWon(m.darcy),
    failed: (S, m) => S.isWon(m.darcy),
    safe: (S, m) => S.isLost(m.darcy),
    progress: (S, m) => fates(S, m, 'darcy'),
  },
  5: {
    test: (S) => S.longest <= 2,
    failed: (S) => S.longest >= 3,
    safe: (S) => S.longest <= 2 && S.run + S.tricksLeft <= 2,
    progress: (S) => (S.longest >= 3 ? 'You have won three tricks in a row' : `Tricks won in a row now: ${S.run} (never 3)`),
  },
  6: {
    test: (S) => S.tricksWon <= 5,
    failed: (S) => S.tricksWon >= 6,
    safe: (S) => S.tricksWon + S.tricksLeft <= 5,
    progress: (S) => `Tricks won: ${S.tricksWon} (5 at most)`,
  },
  7: {
    test: (S, m) => !S.isWon(m.collins),
    failed: (S, m) => S.isWon(m.collins),
    safe: (S, m) => S.isLost(m.collins),
    progress: (S, m) => fates(S, m, 'collins'),
  },
  8: {
    test: (S) => S.won.devoted + S.won.cruel <= 3,
    failed: (S) => S.won.devoted + S.won.cruel >= 4,
    safe: (S) => S.won.devoted + S.won.cruel + S.left.devoted + S.left.cruel <= 3,
    progress: (S) => `Devoted and Cruel men won: ${S.won.devoted + S.won.cruel} (3 at most)`,
  },
  9: {
    test: (S) => S.won.devoted <= 1,
    failed: (S) => S.won.devoted >= 2,
    safe: (S) => S.won.devoted + S.left.devoted <= 1,
    progress: (S) => `Devoted men won: ${S.won.devoted} (1 at most)`,
  },
  10: {
    test: (S, m) => S.isWon(m.fitzwilliam) && S.tricksWon >= 7 && S.tricksWon <= 9,
    failed: (S, m) => S.isLost(m.fitzwilliam) || S.tricksWon >= 10 || S.tricksWon + S.tricksLeft < 7,
    safe: (S, m) => S.isWon(m.fitzwilliam) && S.tricksWon >= 7 && S.tricksWon + S.tricksLeft <= 9,
    progress: (S, m) => `${fates(S, m, 'fitzwilliam')}. Tricks won: ${S.tricksWon} (7, 8 or 9 needed)`,
  },
  11: {
    test: (S) => S.honestAfter >= 4,
    failed: (S) => S.honestAfter + S.left.honest < 4,
    safe: (S) => S.honestAfter >= 4,
    progress: (S) => `Honest men won since the Letter: ${S.honestAfter} of 4`,
  },
  12: {
    test: (S, m) => S.isWon(m.darcy),
    failed: (S, m) => S.isLost(m.darcy),
    safe: (S, m) => S.isWon(m.darcy),
    progress: (S, m) => fates(S, m, 'darcy'),
  },
  13: {
    test: (S, m) => S.isWon(m.bingley) && !S.isWon(m.wickham) && !S.isWon(m.stone),
    failed: (S, m) => S.isLost(m.bingley) || S.isWon(m.wickham) || S.isWon(m.stone),
    safe: (S, m) => S.isWon(m.bingley) && S.isLost(m.wickham) && S.isLost(m.stone),
    progress: (S, m) => fates(S, m, 'bingley', 'wickham', 'stone'),
  },
  14: {
    test: (S, m) => S.isWon(m.gardiner) && S.won.cruel <= 1,
    failed: (S, m) => S.isLost(m.gardiner) || S.won.cruel >= 2,
    safe: (S, m) => S.isWon(m.gardiner) && S.won.cruel + S.left.cruel <= 1,
    progress: (S, m) => `${fates(S, m, 'gardiner')}. Cruel men won: ${S.won.cruel} (1 at most)`,
  },
  15: {
    test: (S) => !eights.some(S.isWon),
    failed: (S) => eights.some(S.isWon),
    safe: (S) => eights.every(S.isLost),
    progress: (S) => `8s won: ${eights.filter(S.isWon).length} (none allowed). 8s lost: ${eights.filter(S.isLost).length} of 4`,
  },
  16: {
    // R12.25: Darcy in a LATER trick than Bingley; both in one trick fails.
    test: (S, m) => S.isWon(m.bingley) && S.isWon(m.darcy) && S.trickOf(m.bingley) < S.trickOf(m.darcy),
    failed: (S, m) => S.isLost(m.bingley) || S.isLost(m.darcy) || (S.isWon(m.darcy) && !(S.isWon(m.bingley) && S.trickOf(m.bingley) < S.trickOf(m.darcy))),
    safe: (S, m) => TESTS[16].test(S, m),
    progress: (S, m) => fates(S, m, 'bingley', 'darcy'),
  },
};

const numbersIn = (mission) => (MISSIONS[mission].table === 'small' ? 6 : 8);

/** R12.23: the aim and the minimum score, judged on a finished game. */
export function passes(mission, tricks) {
  const S = summarise(tricks, numbersIn(mission));
  const { minimum } = MISSIONS[mission];
  return TESTS[mission].test(S, MEN_IN[mission]) && (!minimum || S.score >= minimum);
}

/**
 * R12.29: 'passed' or 'failed' as soon as the played cards settle it, else null; `by` says which part failed.
 * @returns {{ result: 'passed'|'failed', by: 'aim'|'score'|null } | null}
 */
export function decide(mission, tricks) {
  const S = summarise(tricks, numbersIn(mission));
  const men = MEN_IN[mission];
  const { minimum } = MISSIONS[mission];
  if (TESTS[mission].failed(S, men)) return { result: 'failed', by: 'aim' };
  if (minimum && S.score + S.left.devoted < minimum) return { result: 'failed', by: 'score' };
  if (TESTS[mission].safe(S, men) && (!minimum || S.score - S.left.cruel >= minimum)) return { result: 'passed', by: null };
  return null;
}

/** R13.8: the public progress line, from played cards only. The minimum score is shown separately. */
export function progressLine(mission, tricks) {
  return TESTS[mission].progress(summarise(tricks, numbersIn(mission)), MEN_IN[mission]);
}
