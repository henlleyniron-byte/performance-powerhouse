const fields = {
  search: document.getElementById('search'),
  subject: document.getElementById('subject'),
  purpose: document.getElementById('purpose'),
  core: document.getElementById('core'),
  linked: document.getElementById('linked'),
};
const cards = [...document.querySelectorAll('.resource')].map(card => ({
  card,
  linked: Boolean(card.querySelector('a.open[href]')),
}));

function filter() {
  const query = fields.search.value.trim().toLowerCase();
  let visible = 0;
  let withLinks = 0;
  for (const { card, linked } of cards) {
    const match = (!query || card.dataset.search.includes(query)) &&
      (fields.subject.value === 'All subjects' || card.dataset.subject === fields.subject.value) &&
      (fields.purpose.value === 'All purposes' || card.dataset.purpose === fields.purpose.value) &&
      (!fields.core.checked || card.dataset.core === 'true') &&
      (!fields.linked.checked || linked);
    card.hidden = !match;
    if (match) {
      visible++;
      if (linked) withLinks++;
    }
  }
  const noun = visible === 1 ? 'resource' : 'resources';
  document.getElementById('count').textContent = visible + ' ' + noun + ' · ' + withLinks + ' linked';
  document.getElementById('empty').hidden = visible !== 0;
}

for (const field of Object.values(fields)) {
  field.addEventListener('input', filter);
  field.addEventListener('change', filter);
}
document.getElementById('reset').addEventListener('click', () => {
  fields.search.value = '';
  fields.subject.value = 'All subjects';
  fields.purpose.value = 'All purposes';
  fields.core.checked = false;
  fields.linked.checked = false;
  filter();
  fields.search.focus();
});
filter();
