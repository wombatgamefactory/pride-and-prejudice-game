// stats.js - this game's local statistics: the stored record, the CSV columns and the "Your games" section of the stats
// screen. One seat, one deal. No DOM. The record and the CSV header are a contract for later versions: add fields at the
// end if you must, never rename or reorder.
//
// A game the bot played ("Watch the bot") is stored like any other, but is left out of every figure in the section.

import { scoresCell, boolCell } from '../kit/stats-fields.js';
import { MISSIONS, MISSION_COUNT, MAX_HELP, TARGETS } from '../engine/index.js';
import { curly, points } from '../ui/text.js';
import { missionState } from './progress.js';

// ---------- cards turned up by the "turn up proved cards for me" option ----------
// The state counts only the player's own turn-ups, so the automatic ones are counted from the events (port.bugReport)
// on top of those already face up when the game was dealt (port.analytics.startParams, called once as a game starts).

let autoTurned = 0;

export function newGame(state) {
  autoTurned = 0;
  if (!state || !state.autoProve) return;
  autoTurned = state.row.filter((s) => s.up).length;
  if (state.endCardsOnly) for (const col of state.columns) autoTurned += col.slice(0, -1).filter((s) => s.up).length;
}

export function noteEvent(ev) {
  if (ev && ev.type === 'card-turned' && ev.reason === 'auto-proved') autoTurned += 1;
}

// ---------- the section ----------

/** What one record adds to the totals. The kit only sums, so the best score is read from a count of each score. */
function sums(g) {
  const seat = g.seats && g.seats[0];
  if (!seat || seat.type !== 'human') return { watched: 1, [g.mode === 'mission' ? 'watched_mission' : 'watched_plain']: 1 };
  if (g.mode === 'mission') return { [`m${g.mission}_tries`]: 1, [`m${g.mission}_passed`]: g.won ? 1 : 0 };
  const table = g.end_cards_only ? 'end' : 'all';
  return {
    [`${table}_games`]: 1,
    [`${table}_total`]: g.score,
    [`${table}_score_${g.score}`]: 1,
    [`${table}_t${g.target}_games`]: 1,
    [`${table}_t${g.target}_reached`]: g.won ? 1 : 0,
  };
}

const TABLE_NAMES = [['all', 'All face up'], ['end', 'End cards only']];

function bestScore(x, table) {
  const prefix = `${table}_score_`;
  return Math.max(...Object.keys(x).filter((k) => k.startsWith(prefix)).map((k) => Number(k.slice(prefix.length))));
}

function plainHtml(x, h) {
  const played = TABLE_NAMES.filter(([t]) => x[`${t}_games`]);
  if (!played.length) return '';
  const scoreRows = played.map(([t, name]) => `<tr><th scope="row">${name}</th><td>${x[`${t}_games`]}</td>`
    + `<td>${h.num(x[`${t}_total`] / x[`${t}_games`]).replace('-', '−')}</td><td>${points(bestScore(x, t))}</td></tr>`);
  const targetRows = played.flatMap(([t, name]) => TARGETS.filter((n) => x[`${t}_t${n}_games`]).map((n) => {
    const games = x[`${t}_t${n}_games`];
    const reached = x[`${t}_t${n}_reached`] || 0;
    return `<tr><th scope="row">${n}${t === 'end' ? ', end cards only' : ''}</th><td>${games}</td><td>${reached} (${h.pct(reached, games)})</td></tr>`;
  }));
  return `<h4>The plain game</h4>
    ${h.table(['Columns', 'Games', 'Average score', 'Best score'], scoreRows)}
    ${h.table(['Target', 'Games', 'Reached'], targetRows)}`;
}

function missionsHtml(x, h) {
  const tried = Array.from({ length: MISSION_COUNT }, (_, i) => i + 1).filter((n) => x[`m${n}_tries`]);
  if (!tried.length) return '';
  const passed = tried.filter((n) => x[`m${n}_passed`]).length;
  const rows = tried.map((n) => `<tr><th scope="row">${n}. ${h.esc(curly(MISSIONS[n].title))}</th><td>${x[`m${n}_tries`]}</td><td>${x[`m${n}_passed`] || 0}</td></tr>`);
  return `<h4>Missions</h4>
    <p>You have passed ${passed} of the ${h.plural(tried.length, 'mission', 'missions')} you have tried.</p>
    ${h.table(['Mission', 'Tries', 'Passes'], rows)}`;
}

/** The bot's own games, apart from the player's: counts only. */
function watchedHtml(x, h) {
  const rows = [['watched_plain', 'Plain game'], ['watched_mission', 'Missions']].filter(([k]) => x[k])
    .map(([k, name]) => `<tr><th scope="row">${name}</th><td>${x[k]}</td></tr>`);
  return rows.length ? `<h4>Watched: the bot played</h4>\n    ${h.table(['Game', 'Games'], rows)}` : '';
}

export const stats = {
  keys: { scores: 'hand_scores', deals: 'hands' },

  recordFields(st, res, info) {
    const human = !!(info && info.seats && info.seats[0] && info.seats[0].type === 'human');
    const mission = res.mode === 'mission' ? res.mission : null;
    const help = mission ? Math.max(0, Math.min(MAX_HELP, Math.trunc(Number(info && info.extras && info.extras.help) || 0))) : 0;
    return {
      // the first four are the kit's
      hand_scores: st.handLog.map((d) => [...d.scores]),
      totals: [...res.totals],
      winners: [...res.winners],
      winning_score: res.winningScore,
      mode: res.mode, // 'plain' | 'mission'
      mission,
      target: mission ? null : res.target,
      end_cards_only: !!res.endCardsOnly,
      score: res.score,
      devoted: res.devoted,
      cruel: res.cruel,
      tricks_won: res.tricksWon,
      won: !!res.won,
      failed_by: mission && !res.won ? res.failedBy : null, // 'aim' | 'score'
      help, // how many of her cards could be turned up first
      tries: mission && human ? missionState(mission).tries : null, // ui.onGameEnd has already counted this game
      finished_early: !!res.finishedEarly,
      auto_prove: !!st.autoProve,
      proved_by_player: st.measures.turnUps,
      proved_auto: st.autoProve ? autoTurned : 0,
      hands: st.handLog.length,
      tricks: res.tricks,
    };
  },

  csvColumns: [
    ['mode', (r) => r.mode],
    ['mission', (r) => r.mission ?? ''],
    ['target', (r) => r.target ?? ''],
    ['end_cards_only', (r) => boolCell(r.end_cards_only)],
    ['score', (r) => r.score],
    ['devoted', (r) => r.devoted],
    ['cruel', (r) => r.cruel],
    ['tricks_won', (r) => r.tricks_won],
    ['won', (r) => boolCell(r.won)],
    ['failed_by', (r) => r.failed_by ?? ''],
    ['help', (r) => r.help],
    ['tries', (r) => r.tries ?? ''],
    ['finished_early', (r) => boolCell(r.finished_early)],
    ['auto_prove', (r) => boolCell(r.auto_prove)],
    ['proved_by_player', (r) => r.proved_by_player],
    ['proved_auto', (r) => r.proved_auto],
    ['tricks', (r) => r.tricks],
    ['hands', (r) => r.hands],
    ['hand_scores', (r) => scoresCell(r.hand_scores)],
  ],

  tiebreak: { rule: 'One player: there are no ties.' },

  isRecord: (g) => typeof g.score === 'number' && typeof g.mode === 'string',

  sums,

  lead(s) {
    const watched = s.all.sums.watched || 0;
    if (!watched) return 'Here is how you have done.';
    if (watched === s.total) return 'The bot played all of them.';
    return `The bot played ${watched} of them: ${watched === 1 ? 'it is' : 'they are'} counted apart below.`;
  },

  section: {
    title: 'Your games',
    html(s, h) {
      const x = s.all.sums;
      const own = [plainHtml(x, h), missionsHtml(x, h)].filter(Boolean);
      if (!own.length) own.push('<p>Nothing of your own yet. Games the bot plays are not counted as yours.</p>');
      return `<div class="pp-stats">${[...own, watchedHtml(x, h)].filter(Boolean).join('\n    ')}</div>`;
    },
  },
};
