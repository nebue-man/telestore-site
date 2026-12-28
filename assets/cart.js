/* TeleStore cart and filter chips, shared by every page.
   The cart lives in the visitor's browser (localStorage) and is sent as one WhatsApp message.
   Pages render through support.js, so this file only uses delegated listeners, keeps its own
   panel outside the rendered page, and shows the count through a CSS variable on <html>:
   a re-render of the page can never undo it.

   Markup hooks:
     [data-cart-open]                    any button that opens the cart panel (the header bag)
     [data-cart-add]                     an add button; reads data-id, data-name, data-detail, data-cat, data-price
                                         (the Cart line from assets/ts-lib.js cartLine; the price in rupees, or empty)
     [data-filter-group] [data-filter]   chip buttons; cards in the group are [data-card] with data-cat; "all" shows all */
(function () {
  'use strict';
  var KEY = 'telestore-cart-v1';
  var WA = window.TS.store.whatsapp;   // Store details (content/store.json)
  var items = load();
  var panel, list, sendBtn, lastFocus;

  function load() {
    try { var v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* private mode: cart lasts for this page only */ }
    sync();
  }
  // each line at today's price (assets/ts-lib.js cartPrice), so a Special sale is followed
  function priceNow(it) { return window.TSLib.cartPrice(it, window.TS); }
  function count() { return items.reduce(function (n, it) { return n + it.qty; }, 0); }

  function sync() {
    var n = count(), root = document.documentElement;
    root.style.setProperty('--cart-n', '"' + (n > 99 ? '99+' : n) + '"');
    if (n) root.setAttribute('data-cart-has', ''); else root.removeAttribute('data-cart-has');
    if (panel) renderPanel();
  }

  function add(d) {
    var it = items.find(function (x) { return x.id === d.id; });
    // a repeat add brings the line up to today's price (and fills it in for lines saved without one)
    if (it) { it.qty += 1; if (typeof d.price === 'number') it.price = d.price; }
    else items.push({ id: d.id, name: d.name || 'Item', detail: d.detail || '', cat: d.cat || '', price: d.price, qty: 1 });
    save();
  }
  function setQty(id, q) {
    items = items.map(function (x) { return x.id === id ? Object.assign({}, x, { qty: q }) : x; })
                 .filter(function (x) { return x.qty > 0; });
    save();
  }

  function message() {
    var lines = ['Hi TeleStore, I would like to order:'];
    items.forEach(function (it) {
      var now = priceNow(it);
      lines.push('- ' + it.qty + ' x ' + it.name + (it.detail ? ' (' + it.detail + ')' : '') +
        (now.onSale ? ', special sale price ' + window.TSLib.rupees(now.priceLkr) : ''));
    });
    lines.push('', 'Please send me the total bill.');
    return lines.join('\n');
  }

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }

  function buildPanel() {
    panel = el('div', { class: 'cart-layer', hidden: '' });
    panel.innerHTML =
      '<div class="cart-shade" data-cart-close></div>' +
      '<aside class="cart-panel" role="dialog" aria-modal="true" aria-labelledby="cart-title">' +
        '<div class="cart-head"><h2 id="cart-title">Your cart</h2>' +
          '<button type="button" class="cart-x" data-cart-close aria-label="Close cart">' +
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
          '</button></div>' +
        '<ul class="cart-list"></ul>' +
        '<div class="cart-foot">' +
          '<p class="cart-note">We reply on WhatsApp with today\'s prices and one bill for the whole cart.</p>' +
          '<a class="cart-send" target="_blank" rel="noopener">' +
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.4-4A8 8 0 1 1 8 18.6z"/></svg>' +
            'Send order on WhatsApp</a>' +
          '<button type="button" class="cart-clear">Empty the cart</button>' +
        '</div>' +
      '</aside>';
    document.body.appendChild(panel);
    list = panel.querySelector('.cart-list');
    sendBtn = panel.querySelector('.cart-send');
    panel.querySelector('.cart-clear').addEventListener('click', function () { items = []; save(); });
    renderPanel();
  }

  function renderPanel() {
    list.textContent = '';
    if (!items.length) {
      list.appendChild(el('li', { class: 'cart-empty' }, 'Your cart is empty. Add phones and accessories, then send the whole order in one message.'));
    }
    items.forEach(function (it) {
      var li = el('li', { class: 'cart-item' });
      var info = el('div', { class: 'cart-info' });
      info.appendChild(el('span', { class: 'cart-name' }, it.name));
      if (it.detail) info.appendChild(el('span', { class: 'cart-detail' }, it.detail));
      // the line's price, shown in the panel only; lines saved before prices were kept have none
      var now = priceNow(it);
      if (now.priceLkr !== null) info.appendChild(el('span', { class: 'cart-price' }, window.TSLib.rupees(now.priceLkr)));
      var qty = el('div', { class: 'cart-qty' });
      var minus = el('button', { type: 'button', 'aria-label': 'One less ' + it.name }, '−');
      var plus = el('button', { type: 'button', 'aria-label': 'One more ' + it.name }, '+');
      minus.addEventListener('click', function () { setQty(it.id, it.qty - 1); });
      plus.addEventListener('click', function () { setQty(it.id, it.qty + 1); });
      qty.appendChild(minus);
      qty.appendChild(el('span', { 'aria-live': 'polite' }, String(it.qty)));
      qty.appendChild(plus);
      var rm = el('button', { type: 'button', class: 'cart-rm', 'aria-label': 'Remove ' + it.name }, 'Remove');
      rm.addEventListener('click', function () { setQty(it.id, 0); });
      li.appendChild(info); li.appendChild(qty); li.appendChild(rm);
      list.appendChild(li);
    });
    var empty = !items.length;
    panel.querySelector('.cart-foot').hidden = empty;
    sendBtn.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(message());
  }

  function open() {
    if (!panel) buildPanel();
    lastFocus = document.activeElement;
    panel.hidden = false;
    document.documentElement.classList.add('cart-lock');
    panel.querySelector('.cart-x').focus();
  }
  function close() {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    document.documentElement.classList.remove('cart-lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function filter(chip) {
    var group = chip.closest('[data-filter-group]');
    if (!group) return;
    var want = chip.getAttribute('data-filter');
    group.querySelectorAll('[data-filter]').forEach(function (c) {
      c.setAttribute('aria-pressed', c === chip ? 'true' : 'false');
    });
    group.querySelectorAll('[data-card]').forEach(function (card) {
      card.hidden = !(want === 'all' || card.getAttribute('data-cat') === want);
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-cart-add],[data-cart-open],[data-cart-close],[data-filter]');
    if (!t) return;
    if (t.hasAttribute('data-cart-add')) {
      var price = parseFloat(t.getAttribute('data-price'));
      add({ id: t.getAttribute('data-id'), name: t.getAttribute('data-name'), detail: t.getAttribute('data-detail'), cat: t.getAttribute('data-cat'),
        price: isFinite(price) ? price : null });
      t.classList.add('is-added');
      clearTimeout(t.__added);
      t.__added = setTimeout(function () { t.classList.remove('is-added'); }, 1600);
    } else if (t.hasAttribute('data-cart-open')) { e.preventDefault(); open(); }
    else if (t.hasAttribute('data-cart-close')) close();
    else if (t.hasAttribute('data-filter')) filter(t);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
    if (e.key === 'Tab' && panel && !panel.hidden) {   // keep focus inside the open panel
      var f = panel.querySelectorAll('button:not([hidden]), a[href]');
      f = Array.prototype.filter.call(f, function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  window.addEventListener('storage', function (e) { if (e.key === KEY) { items = load(); sync(); } });

  sync();
})();
