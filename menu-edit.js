// ===== EDIT MENU PAGE =====
// Works on a copy of the menu. Nothing changes until you tap Save.

let items = [];
let unsaved = false;

const rowsEl = document.getElementById('rows');

function render() {
  rowsEl.innerHTML = items
    .map(
      (item, i) => `
      <div class="edit-row" data-i="${i}">
        <div class="move">
          <button data-act="up" ${i === 0 ? 'disabled' : ''} aria-label="Move up">▲</button>
          <button data-act="down" ${i === items.length - 1 ? 'disabled' : ''} aria-label="Move down">▼</button>
        </div>
        <input class="name" data-field="name" value="${esc(item.name)}" placeholder="Item name">
        <label class="price-input">${esc(CURRENCY.trim())}
          <input type="number" inputmode="numeric" min="0" data-field="price" value="${item.price}">
        </label>
        <button data-act="delete" class="danger" aria-label="Delete">✕</button>
      </div>`
    )
    .join('');
}

// Typing in a box updates our copy of the menu
rowsEl.addEventListener('input', (e) => {
  const row = e.target.closest('.edit-row');
  const field = e.target.dataset.field;
  if (!row || !field) return;
  const item = items[row.dataset.i];
  item[field] = field === 'price' ? Number(e.target.value) || 0 : e.target.value;
  unsaved = true;
});

// The arrow and delete buttons
rowsEl.addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  if (!act) return;
  const i = Number(e.target.closest('.edit-row').dataset.i);

  if (act === 'up') [items[i - 1], items[i]] = [items[i], items[i - 1]];
  if (act === 'down') [items[i + 1], items[i]] = [items[i], items[i + 1]];
  if (act === 'delete') {
    if (!confirm(`Delete "${items[i].name}"?`)) return;
    items.splice(i, 1);
  }
  unsaved = true;
  render();
});

document.getElementById('add').addEventListener('click', () => {
  items.push({ name: `Item ${items.length + 1}`, price: 100 });
  unsaved = true;
  render();
  rowsEl.lastElementChild.querySelector('.name').select();
});

document.getElementById('save').addEventListener('click', () => {
  const cleaned = items
    .map((item) => ({ name: item.name.trim(), price: Math.max(0, item.price) }))
    .filter((item) => item.name);

  const names = cleaned.map((item) => item.name.toLowerCase());
  if (new Set(names).size !== names.length) {
    showToast('Two items have the same name. Please rename one.', true);
    return;
  }

  Store.saveMenu(cleaned);
  items = cleaned.map((item) => ({ ...item }));
  unsaved = false;
  render();
  showToast('Menu saved');
});

// Warn before leaving with unsaved changes
window.addEventListener('beforeunload', (e) => {
  if (unsaved) e.preventDefault();
});

function showToast(text, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.className = 'toast show' + (isError ? ' error' : '');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => (toast.className = 'toast'), 2500);
}

// Wait for the saved menu to load, then show it
rowsEl.innerHTML = '<p class="empty">Loading…</p>';
Store.whenReady(() => {
  items = Store.getMenu();
  render();
});
