// progress.js - the story's progress and the last setup, in the game's own localStorage key (never the kit's results).
// Safe with storage blocked or full: it then lives in memory until the page is closed.
// Only ui.onGameEnd writes a result, and only for a game a person played. It loads with no page (Node, the bot Worker).

import { MISSION_COUNT, MAX_HELP } from '../engine/index.js';

export const PROGRESS_KEY = 'pride-and-prejudice-progress-v1';

let memory = null; // what was last written: the truth when storage can't be used
let unwritten = false;

function storage() {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch { return null; }
}

const count = (x) => (Number.isInteger(x) && x > 0 ? x : 0);

/** Whatever was stored, in the shape the rest of the file expects. */
function clean(data) {
  const out = { v: 1, missions: {}, last: null };
  const missions = data && typeof data.missions === 'object' && data.missions ? data.missions : {};
  for (let n = 1; n <= MISSION_COUNT; n++) {
    const m = missions[n];
    if (m && typeof m === 'object') out.missions[n] = { tries: count(m.tries), passed: m.passed === true, fails: count(m.fails) };
  }
  if (data && data.last && typeof data.last === 'object') out.last = { ...data.last };
  return out;
}

export function load() {
  const s = storage();
  if (s && !unwritten) {
    try {
      const raw = s.getItem(PROGRESS_KEY);
      return clean(raw === null ? null : JSON.parse(raw));
    } catch { /* blocked or unreadable: what is in memory */ }
  }
  return clean(memory);
}

function save(data) {
  memory = data;
  const s = storage();
  if (!s) { unwritten = true; return; }
  try { s.setItem(PROGRESS_KEY, JSON.stringify(data)); unwritten = false; } catch { unwritten = true; }
}

export function missionState(n, data = load()) {
  return data.missions[n] || { tries: 0, passed: false, fails: 0 };
}

/** A mission is open when it is the first, the one before is passed, or it has been passed itself. */
export function isOpen(n, data = load()) {
  return n === 1 || missionState(n - 1, data).passed || missionState(n, data).passed;
}

/** The furthest mission that may be played. */
export function furthestOpen(data = load()) {
  let out = 1;
  for (let n = 2; n <= MISSION_COUNT; n++) if (isOpen(n, data)) out = n;
  return out;
}

/**
 * The mission the setup page opens on: the last one played, or the one after it once that has been passed and the next
 * is open and still to do. A replay you failed stays where it is.
 */
export function resumeMission(data = load()) {
  const n = data.last && data.last.mission;
  if (!n) return null;
  const done = missionState(n, data);
  return done.passed && done.fails === 0 && n < MISSION_COUNT && isOpen(n + 1, data) && !missionState(n + 1, data).passed ? n + 1 : n;
}

export const passedCount = (data = load()) => Object.values(data.missions).filter((m) => m.passed).length;

/** R11.6: two of her cards for each failed try since the last pass, eight at most. */
export function helpFor(n, data = load()) {
  return Math.min(MAX_HELP, 2 * missionState(n, data).fails);
}

/** One finished try. */
export function recordMission(n, won) {
  if (!Number.isInteger(n) || n < 1 || n > MISSION_COUNT) return;
  const data = load();
  const m = missionState(n, data);
  data.missions[n] = { tries: m.tries + 1, passed: m.passed || !!won, fails: won ? 0 : m.fails + 1 };
  save(data);
}

export function resetStory() {
  const data = load();
  data.missions = {};
  if (data.last) data.last.mission = 1;
  save(data);
}

/** What the setup page opens on next time: the last game that was shown to a player. */
export function setLast(setup) {
  const data = load();
  const last = {
    mode: setup.mode === 'mission' ? 'mission' : 'plain',
    mission: setup.mission || (data.last && data.last.mission) || null,
    target: setup.target || (data.last && data.last.target) || null,
    endCardsOnly: setup.mode === 'mission' ? !!(data.last && data.last.endCardsOnly) : !!setup.endCardsOnly,
    autoProve: !!setup.autoProve,
  };
  if (JSON.stringify(last) === JSON.stringify(data.last)) return;
  data.last = last;
  save(data);
}

export const lastSetup = () => load().last;
