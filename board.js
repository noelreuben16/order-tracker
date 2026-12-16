// ===== KITCHEN BOARD (Device 2) =====

const ordersEl = document.getElementById('orders');
let knownIds = null; // used to spot new orders
let audio = null; // sound player, created when "Turn on sound" is tapped

function openOrders() {
  return Store.getOrders()
    .filter((o) => o.status === 'open')
    .sort((a, b) => a.createdAt - b.createdAt); // oldest first
}

function minutesAgo(time) {
  return Math.floor((Date.now() - time) / 60000);
}

function render() {
  if (!Store.isReady()) {
    ordersEl.innerHTML = '<p class="empty">Connecting…</p>';
    return;
  }
  const orders = openOrders();

  // Beep for orders we haven't seen before
  const newIds = orders.map((o) => o.id).filter((id) => knownIds && !knownIds.has(id));
  if (newIds.length) beep();
  knownIds = new Set(orders.map((o) => o.id));

  document.getElementById('count').textContent = orders.length ? `· ${orders.length} open` : '';

  if (!orders.length) {
    ordersEl.innerHTML = `
      <div class="board-empty">
        <img class="chef-photo" src="images/chef.jpg" alt="">
        <p>All caught up! New orders will appear here.</p>
      </div>`;
    return;
  }

  ordersEl.innerHTML = orders
    .map((order) => {
      const mins = minutesAgo(order.createdAt);
      const allDone = order.items.every((item) => item.done);
      const ageClass = mins >= 20 ? 'late' : mins >= 10 ? 'slow' : '';
      return `
      <article class="card ${allDone ? 'all-done' : ''} ${newIds.includes(order.id) ? 'new' : ''}" data-id="${order.id}">
        <header class="card-head">
          <span class="num">#${order.number}</span>
          <span class="cname">${esc(order.name)}</span>
          <span class="age ${ageClass}">${mins < 1 ? 'now' : mins + 'm'}</span>
        </header>
        <ul class="items">
          ${order.items
            .map(
              (item, i) => `
            <li class="${item.done ? 'done' : ''}" data-i="${i}">
              <span class="check">${item.done ? '✓' : ''}</span>
              <span class="qty">${item.qty}×</span>
              <span>${esc(item.name)}</span>
            </li>`
            )
            .join('')}
        </ul>
        ${order.note ? `<p class="note">${esc(order.note)}</p>` : ''}
        <div class="card-money">
          <span class="card-total">${money(orderTotal(order))}</span>
          <button data-act="paid" class="paid-toggle ${order.paid ? 'is-paid' : ''}" aria-pressed="${!!order.paid}">
            <span class="paid-box">${order.paid ? '✓' : ''}</span>
            ${order.paid ? 'Paid' : 'Not paid'}
          </button>
        </div>
        <footer class="card-actions">
          <button data-act="edit">Edit</button>
          <button data-act="cancel" class="danger">Cancel</button>
          <button data-act="complete" class="primary">Complete</button>
        </footer>
      </article>`;
    })
    .join('');
}

// One click handler for every card
ordersEl.addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  const order = Store.getOrders().find((o) => o.id === card.dataset.id);

  // Tap an item: tick it off (or untick it)
  const li = e.target.closest('li[data-i]');
  if (li) {
    const items = order.items.map((item, i) =>
      i === Number(li.dataset.i) ? { ...item, done: !item.done } : item
    );
    Store.updateOrder(order.id, { items });
    return;
  }

  const button = e.target.closest('[data-act]');
  const act = button && button.dataset.act;

  if (act === 'paid') {
    Store.updateOrder(order.id, { paid: !order.paid, paidAt: order.paid ? null : Date.now() });
    return;
  }

  if (act === 'complete') {
    const problems = [];
    if (!order.items.every((item) => item.done)) problems.push('not every item is ticked');
    if (!order.paid) problems.push("it isn't marked as paid");
    if (problems.length && !confirm(`Order #${order.number}: ${problems.join(' and ')}. Complete anyway?`)) return;
    Store.updateOrder(order.id, { status: 'done', completedAt: Date.now() });
    showToast(`#${order.number} ${order.name} completed`);
  }
  if (act === 'cancel') {
    if (!confirm(`Cancel order #${order.number} for ${order.name}?`)) return;
    Store.updateOrder(order.id, { status: 'cancelled', completedAt: Date.now() });
    showToast(`#${order.number} cancelled`);
  }
  if (act === 'edit') openEditor(order);
});

// Bring back the most recently completed or cancelled order
document.getElementById('recall').addEventListener('click', () => {
  const last = Store.getOrders()
    .filter((o) => o.status !== 'open' && o.completedAt)
    .sort((a, b) => b.completedAt - a.completedAt)[0];
  if (!last) return showToast('Nothing to recall');
  Store.updateOrder(last.id, { status: 'open', completedAt: null });
  showToast(`#${last.number} ${last.name} is back on the board`);
});

// ----- Edit pop-up -----
const dialog = document.getElementById('edit-dialog');
const editLinesEl = document.getElementById('edit-lines');
let editing = null; // a copy of the order being edited

function openEditor(order) {
  editing = JSON.parse(JSON.stringify(order));
  document.getElementById('edit-title').textContent = `Edit order #${order.number}`;
  document.getElementById('edit-name').value = order.name;
  document.getElementById('edit-note').value = order.note || '';
  document.getElementById('edit-add-select').innerHTML = Store.getMenu()
    .map((item, i) => `<option value="${i}">${esc(item.name)} (${money(item.price)})</option>`)
    .join('');
  renderEditLines();
  dialog.showModal();
}

function renderEditLines() {
  editLinesEl.innerHTML = editing.items
    .map(
      (item, i) => `
      <div class="cart-line">
        <span class="line-name">${esc(item.name)}</span>
        <div class="stepper">
          <button type="button" data-i="${i}" data-change="-1">−</button>
          <span>${item.qty}</span>
          <button type="button" data-i="${i}" data-change="1">+</button>
        </div>
      </div>`
    )
    .join('') || '<p class="empty">No items</p>';
}

editLinesEl.addEventListener('click', (e) => {
  const i = e.target.dataset.i;
  if (i === undefined) return;
  editing.items[i].qty += Number(e.target.dataset.change);
  if (editing.items[i].qty <= 0) editing.items.splice(i, 1);
  renderEditLines();
});

document.getElementById('edit-add-button').addEventListener('click', () => {
  const item = Store.getMenu()[document.getElementById('edit-add-select').value];
  const existing = editing.items.find((line) => line.name === item.name);
  if (existing) {
    existing.qty += 1;
    existing.done = false; // more to make, so it's not finished any more
  } else {
    editing.items.push({ name: item.name, price: item.price, qty: 1, done: false });
  }
  renderEditLines();
});

document.getElementById('edit-save').addEventListener('click', () => {
  if (!editing.items.length) return showToast('An order needs at least one item. Use Cancel instead.');
  Store.updateOrder(editing.id, {
    name: document.getElementById('edit-name').value.trim() || editing.name,
    note: document.getElementById('edit-note').value.trim(),
    items: editing.items,
  });
  dialog.close();
  showToast(`#${editing.number} updated`);
});

// ----- Sound -----
// Browsers only allow sound after a tap, so there's a button for it.
document.getElementById('sound').addEventListener('click', (e) => {
  audio = audio || new AudioContext();
  e.target.textContent = 'Sound on';
  e.target.disabled = true;
  beep();
});

function beep() {
  if (!audio) return;
  [0, 0.25].forEach((delay) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 880;
    osc.connect(gain);
    gain.connect(audio.destination);
    const start = audio.currentTime + delay;
    gain.gain.setValueAtTime(0.3, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    osc.start(start);
    osc.stop(start + 0.2);
  });
}

function showToast(text) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.className = 'toast show';
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => (toast.className = 'toast'), 2500);
}

Store.onChange(render); // new orders, ticks, edits
setInterval(render, 30000); // keep the "minutes ago" up to date
render();
