export const schema = 'powerhouse-recall-v1';
export const subjects = ['biology', 'chemistry', 'physics'];
export const ratings = ['again', 'hard', 'good', 'easy'];
export const maxCards = 1000;

export function isDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

function validText(value, max, required = false) {
  return typeof value === 'string' && value.length <= max && (!required || value.trim().length > 0);
}

function validCounter(value, max) {
  return Number.isSafeInteger(value) && value >= 0 && value <= max;
}

export function readDeck(value) {
  if (value?.schema !== schema || !Array.isArray(value.cards) || value.cards.length > maxCards) {
    throw Error('Choose a valid Powerhouse Recall deck with at most 1,000 cards.');
  }
  const ids = new Set();
  for (const card of value.cards) {
    if (!card || !validText(card.id, 128, true) || ids.has(card.id) ||
        !subjects.includes(card.subject) || !validText(card.topic, 100) ||
        !validText(card.prompt, 700, true) || !validText(card.answer, 2000, true) ||
        !validText(card.reference, 180) || !isDay(card.due) ||
        !validCounter(card.interval, 180) || !validCounter(card.reviews, Number.MAX_SAFE_INTEGER) ||
        !(card.lastRating === null || ratings.includes(card.lastRating))) {
      throw Error('The Recall deck has an invalid or duplicate card.');
    }
    ids.add(card.id);
  }
  return value.cards.map(({id, subject, topic, prompt, answer, reference, due, interval, reviews, lastRating}) =>
    ({id, subject, topic, prompt, answer, reference, due, interval, reviews, lastRating}));
}

export function schedule(card, rating, today) {
  if (!ratings.includes(rating) || !isDay(today)) throw Error('Invalid recall rating or date.');
  if (card.due > today) throw Error('This card has already been scheduled.');
  const nextIntervals = {
    again: 0,
    hard: Math.max(1, Math.ceil(card.interval * 1.2)),
    good: Math.max(2, Math.ceil(card.interval * 2)),
    easy: Math.max(4, Math.ceil(card.interval * 3))
  };
  const interval = Math.min(180, nextIntervals[rating]);
  const due = new Date(Date.parse(today + 'T00:00:00Z') + interval * 86400000).toISOString().slice(0, 10);
  return {...card, interval, due, reviews: card.reviews + 1, lastRating: rating};
}

export function reviewQueue(cards, subject, today) {
  return cards.filter(card => card.due <= today && (subject === 'all' || card.subject === subject))
    .sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
}

export function mergeDeck(existing, incoming) {
  const merged = new Map(existing.map(card => [card.id, card]));
  for (const card of incoming) {
    const old = merged.get(card.id);
    if (old && JSON.stringify(old) !== JSON.stringify(card)) {
      throw Error('An imported card conflicts with a saved card. The current deck was kept.');
    }
    merged.set(card.id, card);
  }
  return readDeck({schema, cards: [...merged.values()]});
}

function ankiField(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll('\t', '&#9;').replace(/\r\n?|\n/g, '<br>');
}

export function ankiText(cards) {
  const rows = cards.map(card => {
    const context = [card.subject[0].toUpperCase() + card.subject.slice(1), card.topic].filter(Boolean).join(' · ');
    const front = ankiField(context + '\n' + card.prompt);
    const back = ankiField([card.answer, card.reference].filter(Boolean).join('\n\n'));
    return [front, back, 'powerhouse::' + card.subject].join('\t');
  });
  return ['#separator:Tab', '#html:true', '#tags column:3', ...rows].join('\n') + '\n';
}
