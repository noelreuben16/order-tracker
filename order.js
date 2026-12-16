// ===== ORDER SCREEN (Device 1) =====

// What's in the current order: { "Item 1": 2, "Item 3": 1 }
let cart = {};

const menuEl = document.getElementById('menu');
const linesEl = document.getElementById('cart-lines');
const nameInput = document.getElementById('customer-name');
const noteInput = document.getElementById('note');
const doneButton = document.getElementById('done');

function render() {
  const menu = Store.getMenu();

  // Drop anything from the cart that was removed from the menu
  for (const name of Object.keys(cart)) {
    if (!menu.some((item) => item.name === name)) delete cart[name];
  }

  // Menu buttons
  menuEl.innerHTML = menu
    .map((item, i) => {
      const qty = cart[item.name] || 0;
      return `
        <button class="menu-item ${qty ? 'in-cart' : ''}" data-i="${i}">
          <span class="name">${esc(item.name)}</span>
          <span class="price">${money(item.price)}</span>
          ${qty ? `<span class="badge">${qty}</span>` : ''}
        </button>`;
    })
    .join('');

  // Order lines with − and + buttons
  const lines = menu.filter((item) => cart[item.name]);
  linesEl.innerHTML = lines.length
    ? lines
        .map(
          (item) => `
          <div class="cart-line">
            <span class="line-name">${esc(item.name)}</span>
            <div class="stepper">
              <button data-name="${esc(item.name)}" data-change="-1" aria-label="One less">−</button>
              <span>${cart[item.name]}</span>
              <button data-name="${esc(item.name)}" data-change="1" aria-label="One more">+</button>
            </div>
            <span class="line-total">${money(item.price * cart[item.name])}</span>
          </div>`
        )
        .join('')
    : '<p class="empty">Tap items to add them</p>';

  const total = lines.reduce((sum, item) => sum + item.price * cart[item.name], 0);
  document.getElementById('total').textContent = money(total);
  document.getElementById('next-number').textContent = '#' + Store.peekNextNumber();
  updateDoneButton();
}

function updateDoneButton() {
  doneButton.disabled =
    !Store.isReady() || Object.keys(cart).length === 0 || nameInput.value.trim() === '';
}

// Tap a menu item: add one
menuEl.addEventListener('click', (e) => {
  const button = e.target.closest('.menu-item');
  if (!button) return;
  const item = Store.getMenu()[button.dataset.i];
  cart[item.name] = (cart[item.name] || 0) + 1;
  render();
});

// Tap − or +
linesEl.addEventListener('click', (e) => {
  const name = e.target.dataset.name;
  if (!name) return;
  cart[name] += Number(e.target.dataset.change);
  if (cart[name] <= 0) delete cart[name];
  render();
});

nameInput.addEventListener('input', updateDoneButton);

document.getElementById('clear').addEventListener('click', () => {
  if (Object.keys(cart).length && !confirm('Clear this order?')) return;
  resetOrder();
});

doneButton.addEventListener('click', () => {
  const menu = Store.getMenu();
  const items = menu
    .filter((item) => cart[item.name])
    .map((item) => ({ name: item.name, price: item.price, qty: cart[item.name], done: false }));

  const order = Store.addOrder({
    name: nameInput.value.trim(),
    note: noteInput.value.trim(),
    items,
  });

  showToast(`Order #${order.number} for ${order.name} sent to kitchen`);
  resetOrder();
});

function resetOrder() {
  cart = {};
  nameInput.value = '';
  noteInput.value = '';
  render();
}

function showToast(text) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.className = 'toast show';
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => (toast.className = 'toast'), 3000);
}

// Re-draw if the menu is edited in another tab
Store.onChange(render);
render();
