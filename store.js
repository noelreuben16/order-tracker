// ===== WHERE ORDERS ARE SAVED =====
// For now, orders are saved inside this browser (localStorage). That means the
// order screen and the kitchen board only sync when they're open in the SAME
// browser, e.g. two tabs on your laptop. That's perfect for testing.
//
// Later, we replace this file with a Firebase version so two tablets can share
// orders over the internet. The rest of the app won't need to change.

const Store = (() => {
  const ORDERS_KEY = 'ot-orders';
  const COUNTER_KEY = 'ot-counter';
  const listeners = [];

  function read(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function saveOrders(orders) {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
    listeners.forEach((fn) => fn());
  }

  const MENU_KEY = 'ot-menu';

  // The "storage" event fires when ANOTHER tab changes the data
  window.addEventListener('storage', (e) => {
    if (e.key === ORDERS_KEY || e.key === MENU_KEY) listeners.forEach((fn) => fn());
  });

  function today() {
    return new Date().toLocaleDateString('en-CA'); // e.g. 2026-12-16
  }

  return {
    // Run a function whenever orders change (here or on the other screen)
    onChange(fn) {
      listeners.push(fn);
    },

    // The menu: [{ name, price }]
    getMenu() {
      return read(MENU_KEY, DEFAULT_MENU);
    },

    saveMenu(menu) {
      localStorage.setItem(MENU_KEY, JSON.stringify(menu));
      listeners.forEach((fn) => fn());
    },

    getOrders() {
      return read(ORDERS_KEY, []);
    },

    // Order numbers start again at 1 every day
    peekNextNumber() {
      const counter = read(COUNTER_KEY, { date: today(), last: 0 });
      return counter.date === today() ? counter.last + 1 : 1;
    },

    addOrder({ name, note, items }) {
      const number = this.peekNextNumber();
      localStorage.setItem(COUNTER_KEY, JSON.stringify({ date: today(), last: number }));

      const order = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        number,
        name,
        note,
        items, // [{ name, price, qty, done }]
        status: 'open', // open | done | cancelled
        createdAt: Date.now(),
      };

      // Keep only the last 2 days of orders so storage doesn't fill up
      const twoDaysAgo = Date.now() - 2 * 24 * 60 * 60 * 1000;
      const orders = this.getOrders().filter((o) => o.createdAt > twoDaysAgo);
      orders.push(order);
      saveOrders(orders);
      return order;
    },

    updateOrder(id, changes) {
      const orders = this.getOrders().map((o) => (o.id === id ? { ...o, ...changes } : o));
      saveOrders(orders);
    },
  };
})();
