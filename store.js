// ===== WHERE ORDERS ARE SAVED =====
// Two modes:
//  - FIREBASE MODE (when firebase-config.js is filled in): orders are saved
//    online, so the order tablet and the kitchen tablet see the same thing.
//    If the internet drops for a moment, changes wait and send themselves
//    when it comes back.
//  - TEST MODE (firebase-config.js empty): saved in this browser only.
//
// The other files just call Store.getOrders(), Store.addOrder() and so on.
// They don't need to know which mode is running.

const Store = (() => {
  const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;
  const useFirebase = typeof FIREBASE_CONFIG !== 'undefined' && !!FIREBASE_CONFIG.apiKey;
  const kitchenCode = localStorage.getItem('ot-kitchen-code') || '';

  // Our own copies of the data, kept up to date as changes come in
  let orders = [];
  let menu = null; // null means "not set yet", so we use DEFAULT_MENU
  let counter = null; // { date, last }

  const listeners = [];
  const notify = () => listeners.forEach((fn) => fn());

  let ready = false;
  const readyCallbacks = [];
  function markReady() {
    if (ready) return;
    ready = true;
    readyCallbacks.splice(0).forEach((fn) => fn());
  }

  function today() {
    return new Date().toLocaleDateString('en-CA'); // e.g. 2026-12-16
  }

  // ---------- Firebase mode ----------
  let kitchen; // the online folder for this kitchen's data

  function startFirebase() {
    // No kitchen code on this device yet: go to the home page to enter one
    if (!kitchenCode) {
      if (!document.body.classList.contains('home')) location.replace('index.html');
      return;
    }

    firebase.initializeApp(FIREBASE_CONFIG);
    const db = firebase.firestore();
    // Keep a copy on the device so short internet drops don't matter
    db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

    kitchen = db.collection('kitchens').doc(kitchenCode);
    const loaded = { orders: false, menu: false, counter: false };
    const done = (part) => {
      loaded[part] = true;
      if (loaded.orders && loaded.menu && loaded.counter) markReady();
      notify();
    };

    kitchen
      .collection('orders')
      .where('createdAt', '>', Date.now() - TWO_DAYS)
      .onSnapshot((snap) => {
        orders = snap.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
        done('orders');
      }, showError);

    kitchen.collection('settings').doc('menu').onSnapshot((doc) => {
      menu = doc.exists ? doc.data().items : null;
      done('menu');
    }, showError);

    kitchen.collection('settings').doc('counter').onSnapshot((doc) => {
      counter = doc.exists ? doc.data() : null;
      done('counter');
    }, showError);
  }

  // ---------- Test mode (this browser only) ----------
  function loadLocal() {
    const read = (key) => {
      try {
        return JSON.parse(localStorage.getItem(key));
      } catch {
        return null;
      }
    };
    orders = (read('ot-orders') || []).filter((o) => o.createdAt > Date.now() - TWO_DAYS);
    menu = read('ot-menu');
    counter = read('ot-counter');
  }

  function saveLocal() {
    localStorage.setItem('ot-orders', JSON.stringify(orders));
    localStorage.setItem('ot-menu', JSON.stringify(menu));
    localStorage.setItem('ot-counter', JSON.stringify(counter));
    notify();
  }

  function startLocal() {
    loadLocal();
    // Another tab changed something
    window.addEventListener('storage', (e) => {
      if (e.key && e.key.startsWith('ot-')) {
        loadLocal();
        notify();
      }
    });
    markReady();
  }

  // ---------- Banners for problems ----------
  function banner(id, text, color) {
    let el = document.getElementById(id);
    if (!text) return el && el.remove();
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = 'status-banner';
      document.body.prepend(el);
    }
    el.textContent = text;
    el.style.background = color;
  }

  function showError(error) {
    console.error(error);
    const text =
      error.code === 'permission-denied'
        ? 'Firebase refused access. Check the kitchen code and the database rules.'
        : 'Problem connecting to Firebase: ' + error.message;
    banner('error-banner', text, '#d64545');
  }

  function updateOnlineBanner() {
    banner(
      'offline-banner',
      navigator.onLine ? '' : 'No internet. Changes are saved here and will send when it comes back.',
      '#b7791f'
    );
  }

  if (useFirebase) {
    window.addEventListener('online', updateOnlineBanner);
    window.addEventListener('offline', updateOnlineBanner);
    updateOnlineBanner();
    startFirebase();
  } else {
    startLocal();
  }

  // ---------- What the rest of the app uses ----------
  return {
    useFirebase,
    kitchenCode,

    isReady: () => ready,

    // Run once the first data has arrived
    whenReady(fn) {
      ready ? fn() : readyCallbacks.push(fn);
    },

    // Run whenever anything changes (here or on the other device)
    onChange(fn) {
      listeners.push(fn);
    },

    getMenu() {
      return (menu || DEFAULT_MENU).map((item) => ({ ...item }));
    },

    saveMenu(newMenu) {
      menu = newMenu;
      if (useFirebase) {
        kitchen.collection('settings').doc('menu').set({ items: newMenu }).catch(showError);
      } else {
        saveLocal();
      }
    },

    getOrders() {
      return orders.slice();
    },

    // For the history page: all orders between two times (in milliseconds).
    // Calls fn with the list now, and again whenever it changes.
    // Returns a function that stops watching.
    watchOrders(from, to, fn) {
      if (useFirebase) {
        if (!kitchen) return () => {};
        return kitchen
          .collection('orders')
          .where('createdAt', '>=', from)
          .where('createdAt', '<', to)
          .onSnapshot((snap) => fn(snap.docs.map((doc) => ({ ...doc.data(), id: doc.id }))), showError);
      }
      // Test mode only keeps the last 2 days
      const send = () => fn(orders.filter((o) => o.createdAt >= from && o.createdAt < to));
      listeners.push(send);
      send();
      return () => listeners.splice(listeners.indexOf(send), 1);
    },

    // Order numbers start again at 1 every day
    peekNextNumber() {
      return counter && counter.date === today() ? counter.last + 1 : 1;
    },

    addOrder({ name, note, items }) {
      const number = this.peekNextNumber();
      const order = { number, name, note, items, status: 'open', createdAt: Date.now() };

      if (useFirebase) {
        // Save the order and the new counter together
        const ref = kitchen.collection('orders').doc();
        const batch = firebase.firestore().batch();
        batch.set(ref, order);
        batch.set(kitchen.collection('settings').doc('counter'), { date: today(), last: number });
        batch.commit().catch(showError);
        return { ...order, id: ref.id };
      }

      const saved = { ...order, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
      orders.push(saved);
      counter = { date: today(), last: number };
      saveLocal();
      return saved;
    },

    updateOrder(id, changes) {
      if (useFirebase) {
        kitchen.collection('orders').doc(id).update(changes).catch(showError);
      } else {
        orders = orders.map((o) => (o.id === id ? { ...o, ...changes } : o));
        saveLocal();
      }
    },
  };
})();
