import {ankiText, maxCards, mergeDeck, readDeck, reviewQueue, schedule, schema, subjects} from './recall-model.mjs';
(globalThis.powerhouseMountPrivate || (mount => mount()))(() => {

const key = 'alpp_recall_deck_v1';
const get = id => document.getElementById(id);
const dialog = get('recall-dialog');
const form = get('recall-form');
const status = get('recall-status');
const badge = get('recall-due');
let activeCard = null;
let editingCard = null;
let reviewed = new Set();
let importRequest = 0;
let dialogSession = 0;
const isPrivate = () => !shareSafeMode && !document.body.classList.contains('share-safe') &&
  !new URLSearchParams(location.search).getAll('share').includes('1');
window.addEventListener('pagehide', () => { importRequest += 1; dialogSession += 1; });

function load() {
  const raw = localStorage.getItem(key);
  return raw === null ? [] : readDeck(JSON.parse(raw));
}

async function change(transform) {
  const session = dialogSession;
  const write = () => {
    if (session !== dialogSession || !dialog.open || !isPrivate()) throw Error('Open Recall in private mode to make changes.');
    const cards = readDeck({schema, cards: transform(load())});
    localStorage.setItem(key, JSON.stringify({schema, cards}));
  };
  if (navigator.locks) await navigator.locks.request(key, write);
  else write();
}

function option(subject) {
  return subject[0].toUpperCase() + subject.slice(1);
}

function currentCard(cards, snapshot) {
  const card = cards.find(row => row.id === snapshot.id);
  if (JSON.stringify(card) !== JSON.stringify(snapshot)) {
    throw Error('This card changed in another tab. Reopen it before continuing.');
  }
  return card;
}

function refreshBadge() {
  badge.textContent = '';
  if (!isPrivate()) return;
  try {
    const due = reviewQueue(load(), 'all', todayISO()).length;
    if (due) badge.textContent = String(due);
  } catch {
    // The dialog offers recovery of unreadable bytes.
  }
}

function resetEditor() {
  form.reset();
  editingCard = null;
  get('recall-save').textContent = 'Add card';
  get('recall-cancel-edit').hidden = true;
}

function setReview(card) {
  activeCard = card;
  get('recall-study').hidden = !card;
  get('recall-answer').hidden = true;
  get('recall-answer-text').textContent = '';
  get('recall-ratings').hidden = true;
  get('recall-reveal').hidden = false;
  get('recall-prompt').textContent = card?.prompt || '';
  get('recall-context').textContent = card ? [option(card.subject), card.topic].filter(Boolean).join(' · ') : '';
  get('recall-reference-text').textContent = '';
}

function makeButton(label, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary-btn';
  button.textContent = label;
  button.addEventListener('click', handler);
  return button;
}

function render(start = false) {
  refreshBadge();
  let cards;
  try {
    cards = load();
  } catch {
    get('recall-body').hidden = true;
    get('recall-anki').disabled = true;
    status.textContent = 'The saved deck could not be read. Export the original bytes before attempting recovery.';
    return;
  }
  get('recall-body').hidden = false;
  get('recall-anki').disabled = false;
  const subject = get('recall-filter').value;
  const due = reviewQueue(cards, subject, todayISO());
  const scoped = cards.filter(card => subject === 'all' || card.subject === subject);
  const next = due.find(card => !reviewed.has(card.id));
  get('recall-summary').textContent = `${due.length} due · ${scoped.length} in this view`;
  get('recall-start').disabled = !due.length;
  get('recall-start').textContent = !next && due.length ? 'Retry missed cards' : 'Start due review';
  if (start) setReview(next);
  const list = get('recall-list');
  list.replaceChildren();
  for (const card of scoped.slice().sort((a, b) => a.due.localeCompare(b.due))) {
    const row = document.createElement('li');
    const content = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = card.prompt;
    const meta = document.createElement('span');
    meta.textContent = [option(card.subject), card.topic, `Due ${card.due}`, `${card.reviews} reviews`]
      .filter(Boolean).join(' · ');
    content.append(title, meta);
    const actions = document.createElement('div');
    actions.className = 'recall-actions';
    actions.append(
      makeButton('Edit', () => edit(card)),
      makeButton('Delete', async () => {
        if (!confirm('Delete this recall card?')) return;
        try {
          await change(rows => rows.filter(row => row.id !== currentCard(rows, card).id));
          if (editingCard?.id === card.id) resetEditor();
          if (activeCard?.id === card.id) setReview(null);
          render();
          status.textContent = 'Card deleted.';
        } catch (error) {
          status.textContent = error.message;
        }
      })
    );
    for (const button of actions.children) button.setAttribute('aria-label', `${button.textContent} card: ${card.prompt}`);
    row.append(content, actions);
    list.append(row);
  }
}

function edit(card) {
  resetEditor();
  editingCard = card;
  for (const field of ['subject', 'topic', 'prompt', 'answer', 'reference']) form.elements[field].value = card[field];
  get('recall-editor').open = true;
  get('recall-save').textContent = 'Save changes';
  get('recall-cancel-edit').hidden = false;
  form.elements.prompt.focus();
}

function open(prefill) {
  if (!isPrivate() || dialog.open) return;
  dialogSession += 1;
  status.textContent = '';
  reviewed = new Set();
  setReview(null);
  resetEditor();
  get('recall-filter').value = 'all';
  get('recall-editor').open = Boolean(prefill);
  get('recall-library').open = false;
  if (prefill) {
    form.elements.subject.value = prefill.subject;
    form.elements.topic.value = prefill.skill.slice(0, 100);
    form.elements.reference.value = [prefill.reference, prefill.sourceDate].join(' · ').slice(0, 180);
  }
  render();
  dialog.showModal();
  if (prefill && !get('recall-body').hidden) form.elements.prompt.focus();
}

get('recall-open').addEventListener('click', () => open());
document.addEventListener('powerhouse-recall-from-repair', event => open(event.detail));
get('recall-close').addEventListener('click', () => dialog.close());
document.addEventListener('powerhouse-share-state', refreshBadge);
window.addEventListener('storage', event => {
  if (event.key !== key && event.key !== null) return;
  refreshBadge();
  if (dialog.open) {
    setReview(null);
    render();
    status.textContent = 'The deck changed in another tab.';
  }
});
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  importRequest += 1;
  dialogSession += 1;
  setReview(null);
  resetEditor();
  get('recall-list').replaceChildren();
  status.textContent = '';
});
get('recall-filter').addEventListener('change', () => {
  setReview(null);
  render();
});
get('recall-start').addEventListener('click', () => {
  if (get('recall-start').textContent === 'Retry missed cards') reviewed = new Set();
  status.textContent = '';
  render(true);
  if (activeCard) get('recall-prompt').focus();
});
get('recall-reveal').addEventListener('click', () => {
  if (!activeCard || !isPrivate()) return;
  get('recall-answer-text').textContent = activeCard.answer;
  get('recall-reference-text').textContent = activeCard.reference;
  get('recall-answer').hidden = false;
  get('recall-ratings').hidden = false;
  get('recall-reveal').hidden = true;
  get('recall-answer').focus();
});
get('recall-ratings').addEventListener('click', async event => {
  const rating = event.target.closest('[data-recall-rating]')?.dataset.recallRating;
  const snapshot = activeCard;
  if (!rating || !snapshot || get('recall-answer').hidden) return;
  setReview(null);
  try {
    await change(cards => {
      const current = currentCard(cards, snapshot);
      return cards.map(card => card === current ? schedule(current, rating, todayISO()) : card);
    });
    if (!dialog.open || !isPrivate()) return;
    reviewed.add(snapshot.id);
    render(true);
    status.textContent = activeCard ? 'Review saved.' : 'Review saved. Today’s pass is complete for this view.';
    (activeCard ? get('recall-prompt') : get('recall-summary')).focus();
  } catch (error) {
    if (dialog.open) status.textContent = error.message;
  }
});

get('recall-cancel-edit').addEventListener('click', resetEditor);
form.addEventListener('submit', async event => {
  event.preventDefault();
  const snapshot = editingCard;
  const data = Object.fromEntries([...new FormData(form)].map(([field, value]) => [field, String(value).trim()]));
  try {
    await change(cards => {
      if (!data.prompt || !data.answer) throw Error('Write both a prompt and an answer.');
      if (snapshot) {
        const current = currentCard(cards, snapshot);
        const changed = current.prompt !== data.prompt || current.answer !== data.answer;
        const review = changed ? {due: todayISO(), interval: 0, reviews: 0, lastRating: null} : {};
        return cards.map(card => card === current ? {...current, ...data, ...review} : card);
      }
      if (cards.length >= maxCards) throw Error('The deck is full. Back it up before removing old cards.');
      return [...cards, {...data, id: uid(), due: todayISO(), interval: 0, reviews: 0, lastRating: null}];
    });
    if (!dialog.open || !isPrivate()) return;
    if (snapshot?.id === activeCard?.id) setReview(null);
    if (snapshot) reviewed.delete(snapshot.id);
    resetEditor();
    render();
    status.textContent = snapshot ? 'Card updated.' : 'Card added to today’s queue.';
  } catch (error) {
    if (dialog.open) status.textContent = error.message;
  }
});
function download(text, type, extension) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'powerhouse-private-recall-' + todayISO() + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

get('recall-anki').addEventListener('click', () => {
  if (!dialog.open || !isPrivate()) return;
  try {
    const subject = get('recall-filter').value;
    const cards = load().filter(card => subject === 'all' || card.subject === subject);
    if (!cards.length) throw Error('There are no cards in this subject view to export.');
    download(ankiText(cards), 'text/plain;charset=utf-8', '.txt');
    status.textContent = `Exported ${cards.length} recall card${cards.length === 1 ? '' : 's'} for Anki.`;
  } catch (error) {
    status.textContent = error.message;
  }
});

get('recall-export').addEventListener('click', () => {
  if (!isPrivate()) return;
  try {
    const raw = localStorage.getItem(key) ?? JSON.stringify({schema, cards: []});
    download(raw, 'application/json', '.json');
    if (!get('recall-body').hidden) status.textContent = 'Recall deck exported.';
  } catch (error) {
    status.textContent = error.message;
  }
});
get('recall-import').addEventListener('change', async event => {
  const file = event.target.files[0];
  const request = ++importRequest;
  event.target.value = '';
  if (!file || !isPrivate()) return;
  try {
    if (file.size > 12_000_000) throw Error('The Recall backup is too large.');
    const incoming = readDeck(JSON.parse(await file.text()));
    if (!dialog.open || !isPrivate() || request !== importRequest) return;
    if (!confirm(`Merge ${incoming.length} cards into your private deck? Existing cards are kept.`)) return;
    await change(cards => mergeDeck(cards, incoming));
    if (!dialog.open || !isPrivate()) return;
    render();
    status.textContent = 'Deck merged.';
  } catch (error) {
    if (dialog.open && request === importRequest) status.textContent = error.message;
  }
});
for (const subject of subjects) {
  for (const select of [get('recall-filter'), form.elements.subject]) select.add(new Option(option(subject), subject));
}
refreshBadge();

});
