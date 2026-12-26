// describe.js - one log line for an event, or null for an event that needs none.
// A line about a card that is still face down never happens: events carry a card only once it is face up.

import { SUIT_NAMES } from './rules.js';
import { cardNumber, cardSuit } from './cards.js';
import { MEN } from './missions.js';

const plain = (card) => `${cardNumber(card)} of ${SUIT_NAMES[cardSuit(card)]}`;
const named = (ev) => (ev.man ? `${MEN[ev.man]} (${plain(ev.card)})` : `the ${plain(ev.card)}`);
const place = (x) => (x === 'jane' ? 'Jane' : `column ${x + 1}`);

export function describeEvent(ev, names) {
  const you = (names && names[0]) || 'You';
  const v = (yours, theirs) => (/^You\b/.test(you) ? yours : theirs); // "You play", "Loretta plays"
  switch (ev.type) {
    case 'game-started':
      if (ev.mission) return `Mission ${ev.mission}: ${ev.title}.`;
      return `New game. Target: ${ev.target} or more${ev.endCardsOnly ? '. End cards only' : ''}.`;
    case 'deal-started': return `The cards are dealt: ${ev.tricksTotal} tricks. ${you} ${v('lead', 'leads')} first.`;
    case 'card-turned': {
      const where = ev.slot.startsWith('row') ? 'in Mrs Bennet\'s row' : `in column ${Number(ev.slot.split('-')[1]) + 1}`;
      if (ev.reason === 'help') return `${you} ${v('choose', 'chooses')} a ${ev.number} ${where}: ${named(ev)}.`.replace('a 8', 'an 8');
      if (ev.reason === 'uncovered') return `Uncovered ${where}: ${named(ev)}.`;
      return `Proved ${where}: ${named(ev)}.`;
    }
    case 'lead-chosen': return ev.who === 'you' ? `${you} ${v('choose', 'chooses')} to lead.` : `${you} ${v('let', 'lets')} Mrs Bennet lead.`;
    case 'moved': return ev.kind === 'jane' ? `${you} ${v('give', 'gives')} Jane ${named(ev)}.` : `${you} ${v('link', 'links')} ${named(ev)} onto ${place(ev.to)}.`;
    case 'no-move': return `${you} ${v('make', 'makes')} no move.`;
    case 'letter-opened': return `The Letter arrives. Honest is trumps ${ev.by === 'move' ? 'from this trick on' : 'from the next trick'}.`;
    case 'mrs-played': return `Mrs Bennet ${ev.lead ? 'leads' : 'answers with'} ${named(ev)}.`;
    case 'card-played': return `${you} ${ev.lead ? v('lead', 'leads') : v('play', 'plays')} ${named(ev)}.`;
    case 'trick-won': return `${ev.winner === 'you' ? `${you} ${v('win', 'wins')}` : 'Mrs Bennet wins'} trick ${ev.trickNo} with ${named(ev)}.`;
    case 'mission-decided': return ev.result === 'passed' ? 'The mission is passed.' : `The mission is lost: ${ev.by === 'score' ? 'the score needed is out of reach' : 'its aim can no longer be met'}.`;
    case 'game-over':
      if (ev.mission) return `Mission ${ev.mission} ${ev.won ? 'passed' : 'failed'}, with a score of ${ev.score}.`;
      return `The game is over: ${ev.score} against a target of ${ev.target}. ${you} ${ev.won ? v('win', 'wins') : v('lose', 'loses')}.`;
    default: return null; // trick-filed, step, deal-ended
  }
}
