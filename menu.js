// ===== MENU HELPERS =====
// The real menu is edited on the "Edit menu" page (menu.html) and saved by
// store.js. This list is only the starting menu, used the very first time.

const CURRENCY = 'Rs ';

const DEFAULT_MENU = [
  { name: 'Item 1', price: 100 },
  { name: 'Item 2', price: 100 },
  { name: 'Item 3', price: 100 },
  { name: 'Item 4', price: 100 },
  { name: 'Item 5', price: 100 },
  { name: 'Item 6', price: 100 },
];

// Turns 1200 into "Rs 1,200"
function money(amount) {
  return CURRENCY + amount.toLocaleString('en-IN');
}

// Adds up an order: price × quantity for every item
function orderTotal(order) {
  return order.items.reduce((sum, item) => sum + item.price * item.qty, 0);
}

// Makes typed text safe to put into the page
function esc(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}
