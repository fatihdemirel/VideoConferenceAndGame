const PAGE_SIZE = 80;
const lengthFilters = document.getElementById('lengthFilters');
const wordList = document.getElementById('wordList');
const wordSummary = document.getElementById('wordSummary');
const wordMessage = document.getElementById('wordMessage');
const pageLabel = document.getElementById('pageLabel');
const prevPage = document.getElementById('prevPage');
const nextPage = document.getElementById('nextPage');
const addWordForm = document.getElementById('addWordForm');
const newWord = document.getElementById('newWord');
const wordSearch = document.getElementById('wordSearch');

const state = {
  length: '',
  search: '',
  offset: 0,
  total: 0,
  counts: { 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, total: 0 }
};

function setMessage(text, isError = false) {
  wordMessage.textContent = text;
  wordMessage.classList.toggle('is-error', isError);
}

function renderFilters() {
  const options = [
    { value: '', label: 'Tümü', count: state.counts.total || 0 },
    ...[4, 5, 6, 7, 8].map((length) => ({
      value: String(length),
      label: `${length} harf`,
      count: state.counts[length] || 0
    }))
  ];
  lengthFilters.replaceChildren(...options.map((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'word-filter';
    button.classList.toggle('is-active', state.length === option.value);
    button.textContent = `${option.label} (${option.count})`;
    button.addEventListener('click', () => {
      state.length = option.value;
      state.offset = 0;
      loadWords();
    });
    return button;
  }));
}

function renderWords(words) {
  if (!words.length) {
    const empty = document.createElement('li');
    empty.className = 'word-empty';
    empty.textContent = 'Bu süzgeçte kelime yok.';
    wordList.replaceChildren(empty);
    return;
  }
  wordList.replaceChildren(...words.map((entry) => {
    const item = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = entry.word;
    const meta = document.createElement('span');
    meta.textContent = `${entry.length} harf`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn-danger word-remove';
    remove.textContent = 'Çıkar';
    remove.addEventListener('click', () => removeWord(entry));
    item.append(name, meta, remove);
    return item;
  }));
}

function renderPager() {
  const from = state.total === 0 ? 0 : state.offset + 1;
  const to = Math.min(state.offset + PAGE_SIZE, state.total);
  wordSummary.textContent = state.total === 0
    ? 'Gösterilecek kelime yok.'
    : `${from}–${to} / ${state.total} kelime`;
  const page = Math.floor(state.offset / PAGE_SIZE) + 1;
  const pages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
  pageLabel.textContent = `${page} / ${pages}`;
  prevPage.disabled = state.offset === 0;
  nextPage.disabled = state.offset + PAGE_SIZE >= state.total;
}

async function loadWords() {
  const params = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String(state.offset)
  });
  if (state.length) params.set('length', state.length);
  if (state.search) params.set('q', state.search);
  const response = await fetch(`/api/lingo/words?${params}`);
  if (!response.ok) {
    setMessage('Kelimeler yüklenemedi.', true);
    return;
  }
  const data = await response.json();
  state.total = data.total;
  state.counts = data.counts;
  if (state.offset >= state.total && state.total > 0) {
    state.offset = Math.floor((state.total - 1) / PAGE_SIZE) * PAGE_SIZE;
    loadWords();
    return;
  }
  renderFilters();
  renderWords(data.words);
  renderPager();
}

async function removeWord(entry) {
  const response = await fetch(`/api/lingo/words/${entry.id}`, { method: 'DELETE' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    setMessage(data.error || 'Kelime çıkarılamadı.', true);
    return;
  }
  setMessage(`${entry.word} listeden çıkarıldı.`);
  loadWords();
}

addWordForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const word = newWord.value.trim();
  const response = await fetch('/api/lingo/words', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ word })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    setMessage(data.error || 'Kelime eklenemedi.', true);
    return;
  }
  newWord.value = '';
  state.length = String(data.word.length);
  state.search = '';
  wordSearch.value = '';
  state.offset = 0;
  setMessage(`${data.word.word} eklendi.`);
  loadWords();
});

wordSearch.addEventListener('input', () => {
  state.search = wordSearch.value.trim();
  state.offset = 0;
  clearTimeout(wordSearch.timer);
  wordSearch.timer = setTimeout(loadWords, 250);
});

prevPage.addEventListener('click', () => {
  state.offset = Math.max(0, state.offset - PAGE_SIZE);
  loadWords();
});

nextPage.addEventListener('click', () => {
  if (state.offset + PAGE_SIZE >= state.total) return;
  state.offset += PAGE_SIZE;
  loadWords();
});

loadWords().catch(() => setMessage('Kelimeler yüklenemedi.', true));
