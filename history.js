// ===== ORDER HISTORY =====

const dateInput = document.getElementById('date');
const listEl = document.getElementById('list');
const searchInput = document.getElementById('search');
const statusFilter = document.getElementById('status-filter');
const paidFilter = document.getElementById('paid-filter');

let dayOrders = []; // every order on the chosen day, newest first
let stopWatching = () => {};

const STATUS_LABELS = { open: 'In kitchen', done: 'Completed', cancelled: 'Cancelled' };

function todayString() {
  return new Date().toLocaleDateString('en-CA'); // e.g. 2026-12-16
}

// "2026-12-16" → [start of that day, start of the next day]
function dayRange(dateString) {
  const [y, m, d] = dateString.split('-').map(Number);
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()];
}

function timeOf(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function itemsText(order) {
  return order.items.map((item) => `${item.qty}× ${item.name}`).join(', ');
}

// Load the chosen day, and keep it up to date
function loadDay() {
  stopWatching();
  listEl.innerHTML = '<p class="empty">Loading…</p>';
  const [from, to] = dayRange(dateInput.value);
  stopWatching = Store.watchOrders(from, to, (orders) => {
    dayOrders = orders.sort((a, b) => b.createdAt - a.createdAt);
    render();
  });
  document.getElementById('next-day').disabled = dateInput.value >= todayString();
}

function render() {
  renderSummary();
  renderList();
}

function renderSummary() {
  const active = dayOrders.filter((o) => o.status !== 'cancelled');
  const sales = active.reduce((sum, o) => sum + orderTotal(o), 0);
  const paid = active.filter((o) => o.paid).reduce((sum, o) => sum + orderTotal(o), 0);
  const cancelled = dayOrders.length - active.length;
  const unpaidCount = active.filter((o) => !o.paid).length;

  document.getElementById('summary').innerHTML = `
    <div class="stat"><span class="stat-label">Orders</span><span class="stat-value">${active.length}</span>
      ${cancelled ? `<span class="stat-note">+ ${cancelled} cancelled</span>` : ''}</div>
    <div class="stat"><span class="stat-label">Sales</span><span class="stat-value">${money(sales)}</span></div>
    <div class="stat"><span class="stat-label">Paid</span><span class="stat-value good">${money(paid)}</span></div>
    <div class="stat"><span class="stat-label">Not paid</span><span class="stat-value ${sales - paid ? 'warn' : ''}">${money(sales - paid)}</span>
      ${unpaidCount ? `<span class="stat-note">${unpaidCount} order${unpaidCount > 1 ? 's' : ''}</span>` : ''}</div>`;

  // How many of each item were sold, most popular first
  const counts = {};
  active.forEach((o) => o.items.forEach((item) => (counts[item.name] = (counts[item.name] || 0) + item.qty)));
  const sold = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  document.getElementById('items-sold').innerHTML = sold.length
    ? '<b>Items sold:</b> ' + sold.map(([name, qty]) => `${esc(name)} × ${qty}`).join(' · ')
    : '';
}

function filteredOrders() {
  const search = searchInput.value.trim().toLowerCase().replace(/^#/, '');
  return dayOrders.filter((o) => {
    if (statusFilter.value !== 'all' && o.status !== statusFilter.value) return false;
    if (paidFilter.value === 'paid' && !o.paid) return false;
    if (paidFilter.value === 'unpaid' && o.paid) return false;
    if (search && !o.name.toLowerCase().includes(search) && String(o.number) !== search) return false;
    return true;
  });
}

function renderList() {
  const orders = filteredOrders();
  if (!dayOrders.length) {
    listEl.innerHTML = '<p class="empty">No orders on this day.</p>';
    return;
  }
  if (!orders.length) {
    listEl.innerHTML = '<p class="empty">No orders match these filters.</p>';
    return;
  }

  listEl.innerHTML = orders
    .map(
      (o) => `
      <article class="h-row ${o.status}" data-id="${o.id}">
        <div class="h-main">
          <div class="h-top">
            <span class="h-num">#${o.number}</span>
            <span class="h-name">${esc(o.name)}</span>
            <span class="h-time">${timeOf(o.createdAt)}</span>
          </div>
          <div class="h-items">${esc(itemsText(o))}</div>
          ${o.note ? `<div class="h-note">${esc(o.note)}</div>` : ''}
        </div>
        <div class="h-side">
          <span class="h-total">${money(orderTotal(o))}</span>
          <span class="pill status-${o.status}">${STATUS_LABELS[o.status]}</span>
          <button data-act="paid" class="pill paid-pill ${o.paid ? 'is-paid' : ''}">${o.paid ? '✓ Paid' : 'Not paid'}</button>
          ${o.status !== 'open' ? '<button data-act="reopen" class="small">Back to kitchen</button>' : ''}
        </div>
      </article>`
    )
    .join('');
}

// Buttons on each order
listEl.addEventListener('click', (e) => {
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const order = dayOrders.find((o) => o.id === button.closest('.h-row').dataset.id);

  if (button.dataset.act === 'paid') {
    Store.updateOrder(order.id, { paid: !order.paid, paidAt: order.paid ? null : Date.now() });
  }
  if (button.dataset.act === 'reopen') {
    if (!confirm(`Put order #${order.number} for ${order.name} back on the kitchen board?`)) return;
    Store.updateOrder(order.id, { status: 'open', completedAt: null });
    showToast(`#${order.number} is back on the kitchen board`);
  }
});

// Day picker
function shiftDay(days) {
  const [from] = dayRange(dateInput.value);
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  dateInput.value = d.toLocaleDateString('en-CA');
  loadDay();
}
document.getElementById('prev-day').onclick = () => shiftDay(-1);
document.getElementById('next-day').onclick = () => shiftDay(1);
document.getElementById('today').onclick = () => {
  dateInput.value = todayString();
  loadDay();
};
dateInput.addEventListener('change', () => dateInput.value && loadDay());

// Filters
[searchInput, statusFilter, paidFilter].forEach((el) => el.addEventListener('input', renderList));

// Download the day as a spreadsheet file (opens in Excel / Google Sheets)
document.getElementById('download').onclick = () => {
  if (!dayOrders.length) return showToast('No orders on this day');
  const cell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const rows = [['Order', 'Time', 'Name', 'Items', 'Total', 'Status', 'Paid', 'Note']];
  dayOrders
    .slice()
    .reverse() // oldest first in the file
    .forEach((o) =>
      rows.push([o.number, timeOf(o.createdAt), o.name, itemsText(o), orderTotal(o), STATUS_LABELS[o.status], o.paid ? 'Yes' : 'No', o.note])
    );
  const csv = rows.map((row) => row.map(cell).join(',')).join('\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  link.download = `home-exotics-orders-${dateInput.value}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

function showToast(text) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.className = 'toast show';
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => (toast.className = 'toast'), 2500);
}

dateInput.value = todayString();
dateInput.max = todayString();
loadDay();
