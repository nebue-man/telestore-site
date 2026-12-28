/* TeleStore Content portal (portal/index.html). Plain browser JavaScript, no build step.
   Talks to /api/portal (api/_lib/portal.js). Screens are picked by the address after #:
     #/                 Overview and what is waiting to publish
     #/products         Products list (drag to reorder)       #/product/<slug>   edit a Product
     #/new/phone        new phone      #/new/accessory   new accessory
     #/slides           slideshow list                        #/slide/<id>       edit a slide   #/new/slide
     #/doc/<key>        Store details, Page text, brands and categories      #/launch   #/accounts
   Every text from content is put on the page as text (textContent), never as HTML. */
(function () {
  'use strict';
  var lib = window.TSLib;
  var app = document.getElementById('app');
  var S = { view: 0, me: null, config: {}, overview: null, refs: null, dirty: false, notice: null, list: { kind: 'phone', brand: '', q: '', retired: false }, localSrc: {} };
  var uid = 0;

  var ROLE = { owner: 'Owner', publisher: 'Publisher', editor: 'Editor' };
  var RIGHTS = { editor: ['edit'], publisher: ['edit', 'publish', 'reorder', 'launch'], owner: ['edit', 'publish', 'reorder', 'launch', 'accounts'] };
  var can = function (action) { return !!S.me && (RIGHTS[S.me.role] || []).indexOf(action) >= 0; };
  var STATUS = { live: 'Live', draft: 'Draft', 'new': 'New, not live yet', deleted: 'Deleted in Drafts' };
  var MB = 1024 * 1024;

  /* ---------- small helpers ---------- */
  function h(tag, props) {
    var el = document.createElement(tag), later = {};
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'value' || k === 'checked') later[k] = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (function add(kids) {
      kids.forEach(function (c) {
        if (c == null || c === false) return;
        if (Array.isArray(c)) add(c);
        else el.append(c.nodeType ? c : String(c));
      });
    })([].slice.call(arguments, 2));
    Object.keys(later).forEach(function (k) { el[k] = later[k]; });
    return el;
  }
  var clone = function (v) { return v == null ? v : JSON.parse(JSON.stringify(v)); };
  var humanize = function (k) { var s = String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
  var opt = function (o) { return Array.isArray(o) ? { value: o[0], label: o[1] } : typeof o === 'object' ? o : { value: o, label: o === '' ? '(none)' : o }; };
  // remove the portal's own working keys (they start with __) before saving
  function strip(v) {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === 'object') {
      var out = {};
      Object.keys(v).forEach(function (k) { if (k.slice(0, 2) !== '__') out[k] = strip(v[k]); });
      return out;
    }
    return v;
  }
  // a picture path as the browser can show it: the live site's copy, or the Draft copy on GitHub
  function assetImg(p, cls) {
    var isVideo = /\.mp4$/i.test(p);
    var el = h(isVideo ? 'video' : 'img', { class: cls, alt: '', muted: isVideo || null, preload: isVideo ? 'metadata' : null });
    var tried = false;
    el.addEventListener('error', function () {
      if (tried || !S.config.assetBase || !/^\/assets\//.test(p)) return;
      tried = true;
      el.src = S.config.assetBase + p;
    });
    el.src = S.localSrc[p] || p;
    return el;
  }

  async function api(action, o) {
    o = o || {};
    var q = new URLSearchParams(Object.assign({ action: action }, o.query || {}));
    var res, data;
    try {
      res = await fetch('/api/portal?' + q, o.body
        ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-portal': '1' }, body: JSON.stringify(o.body) }
        : { credentials: 'same-origin' });
    } catch (e) {
      return { ok: false, status: 0, data: { error: 'No connection. Check the internet and try again.' } };
    }
    try { data = await res.json(); } catch (e) {
      data = { error: res.status === 413 ? 'That file is too big to send.' : 'The server sent an unexpected answer (' + res.status + '). Try again in a moment.' };
    }
    if (res.status === 401 && action !== 'login' && action !== 'me') {
      S.me = null;
      S.dirty = false;
      showLogin('Your session ended. Please sign in again.');
    }
    return { ok: res.ok, status: res.status, data: data };
  }
  async function need(action, o) {
    var r = await api(action, o);
    if (!r.ok) throw new Error(r.data.error || 'Something went wrong.');
    return r.data;
  }

  /* ---------- notices ---------- */
  function notice(kind, text, problems) {
    S.notice = { kind: kind, text: text, problems: problems || [] };
    renderNotice();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function renderNotice() {
    var box = document.getElementById('pt-notice');
    if (!box) return;
    var n = S.notice;
    box.replaceChildren(n ? h('div', { class: 'pt-notice ' + n.kind, role: n.kind === 'bad' ? 'alert' : 'status' },
      h('strong', { text: n.text }),
      n.problems.length ? h('ul', null, n.problems.map(function (p) { return h('li', { text: p }); })) : null) : '');
  }

  /* ---------- sign in ---------- */
  function showLogin(message) {
    var email = h('input', { class: 'pt-input', type: 'email', id: 'pt-email', autocomplete: 'username', required: true });
    var pass = h('input', { class: 'pt-input', type: 'password', id: 'pt-pass', autocomplete: 'current-password', required: true });
    var msg = h('div', { role: 'alert' }, message ? h('div', { class: 'pt-notice ' + (message === 'Signed out.' ? 'info' : 'bad'), text: message }) : null);
    var btn = h('button', { class: 'pt-btn primary', type: 'submit', text: 'Sign in' });
    var form = h('form', { class: 'pt-card' },
      h('h1', { text: 'TeleStore portal' }),
      h('p', { class: 'pt-sub', text: 'Sign in to change what the website shows.' }),
      h('div', { style: 'height:14px' }), msg,
      h('div', { class: 'pt-field' }, h('label', { for: 'pt-email', text: 'Email' }), email),
      h('div', { class: 'pt-field' }, h('label', { for: 'pt-pass', text: 'Password' }), pass),
      btn,
      h('p', { class: 'pt-help', style: 'margin-top:14px', text: 'Forgot your password? Ask the Owner to set a new one.' }));
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      btn.disabled = true;
      btn.textContent = 'Signing in…';
      var r = await api('login', { body: { email: email.value, password: pass.value } });
      if (!r.ok) {
        btn.disabled = false;
        btn.textContent = 'Sign in';
        msg.replaceChildren(h('div', { class: 'pt-notice bad', text: r.data.error }));
        pass.select();
        return;
      }
      await start();
    });
    app.replaceChildren(h('div', { class: 'pt-signin' }, form));
    email.focus();
  }
  async function signOut() {
    if (S.dirty && !confirm('You have changes that are not saved. Sign out anyway?')) return;
    S.dirty = false;
    await api('logout', { body: {} });
    S.me = null;
    showLogin('Signed out.');
  }

  /* ---------- page frame ---------- */
  function layout(active) {
    var links = [['#/', 'Overview', 'home'], ['#/products', 'Products', 'products'], ['#/slides', 'Slides', 'slides'],
      ['#/doc/store', 'Store details', 'store'], ['#/doc/pages', 'Page text', 'pages'], ['#/doc/phoneBrands', 'Brands', 'brands']];
    if (can('launch')) links.push(['#/launch', 'Launch', 'launch']);
    if (can('accounts')) links.push(['#/accounts', 'Accounts', 'accounts']);
    var main = h('main', { class: 'pt-main' }, h('div', { id: 'pt-notice' }), [].slice.call(arguments, 1));
    app.replaceChildren(
      h('header', { class: 'pt-top' }, h('div', { class: 'pt-top-in' },
        h('a', { class: 'pt-logo', href: '#/' }, 'TeleStore ', h('span', { text: 'portal' })),
        S.config.previewUrl ? h('a', { class: 'pt-btn', href: S.config.previewUrl, target: '_blank', rel: 'noopener', text: 'Preview' }) : null,
        S.config.liveUrl ? h('a', { class: 'pt-btn', href: S.config.liveUrl, target: '_blank', rel: 'noopener', text: 'Live site' }) : null,
        h('span', { class: 'pt-who', text: (S.me.name || S.me.email) + ' · ' + ROLE[S.me.role] }),
        h('button', { class: 'pt-btn', type: 'button', onclick: signOut, text: 'Sign out' }))),
      h('nav', { class: 'pt-nav', 'aria-label': 'Portal' }, h('div', { class: 'pt-nav-in' },
        links.map(function (l) { return h('a', { href: l[0], 'aria-current': l[2] === active ? 'page' : null, text: l[1] }); }))),
      main);
    renderNotice();
    S.notice = null;
    return main;
  }
  var badge = function (status) { return status ? h('span', { class: 'pt-badge ' + status, text: STATUS[status] }) : null; };

  async function loadOverview() { S.overview = await need('overview'); }
  async function loadRefs() {
    var get = async function (p) { var d = await need('item', { query: { path: p } }); return d.draft || d.live || []; };
    var all = await Promise.all([get('content/phone-brands.json'), get('content/accessory-brands.json'), get('content/accessory-categories.json')]);
    S.refs = { phoneBrands: all[0], accessoryBrands: all[1], accessoryCategories: all[2] };
  }

  /* ---------- Overview ---------- */
  async function viewHome() {
    await loadOverview();
    var o = S.overview;
    var waiting = [];
    o.documents.forEach(function (d) { if (d.status !== 'live') waiting.push({ path: d.path, name: DOC_BY_PATH[d.path].title, href: DOC_BY_PATH[d.path].href, status: d.status }); });
    o.products.forEach(function (p) { if (p.status !== 'live') waiting.push({ path: p.path, name: p.name, href: '#/product/' + p.slug, status: p.status }); });
    o.slides.forEach(function (s) { if (s.status !== 'live') waiting.push({ path: s.path, name: 'Slide: ' + s.title, href: '#/slide/' + s.id, status: s.status }); });
    var real = o.products.filter(function (p) { return !p.sample && !p.retired; }).length;
    var samples = o.products.filter(function (p) { return p.sample; }).length;

    layout('home',
      h('div', { class: 'pt-head' }, h('div', null, h('h1', { text: 'Hello, ' + (S.me.name || S.me.code) }),
        h('p', { class: 'pt-sub', text: 'You are signed in as ' + ROLE[S.me.role] + ' (' + S.me.code + ').' }))),
      h('section', { class: 'pt-card' },
        h('h2', { text: 'Waiting to publish (' + waiting.length + ')' }),
        waiting.length ? h('p', { class: 'pt-help', text: can('publish')
          ? 'These Drafts show on the preview but not yet on the live site. If something needs another item first (like a new brand), publish that one first.'
          : 'These Drafts show on the preview. A Publisher puts them on the live site.' }) : null,
        waiting.length ? h('ul', { class: 'pt-list' }, waiting.map(function (w) {
          var btn = can('publish') ? h('button', { class: 'pt-btn small go', type: 'button', text: w.status === 'deleted' ? 'Publish deletion' : 'Publish' }) : null;
          if (btn) btn.addEventListener('click', async function () {
            btn.disabled = true;
            btn.textContent = 'Publishing…';
            var r = await api('publish', { body: { path: w.path } });
            if (!r.ok) { btn.disabled = false; btn.textContent = 'Publish'; notice('bad', r.data.error, r.data.problems); return; }
            S.notice = { kind: 'ok', text: w.name + ' is published. The live site updates in about a minute.', problems: [] };
            route();
          });
          return h('li', { class: 'pt-item' }, h('a', { class: 'pt-item-main', href: w.href }, h('strong', { text: w.name })), badge(w.status), btn);
        })) : h('p', { class: 'pt-empty', text: 'Nothing waiting. Everything on the preview is live.' })),
      h('section', { class: 'pt-card' },
        h('h2', { text: 'How it works' }),
        h('ol', null,
          h('li', { text: 'Change something and press Save draft. Drafts show on the preview site in about a minute, not on the live site.' }),
          h('li', { text: can('publish') ? 'Check the preview, then press Publish. The live site updates in about a minute.' : 'Check the preview. A Publisher then publishes it to the live site.' }),
          h('li', { text: 'Products are never deleted. When a Product is no longer sold, tick Retired.' }))),
      h('section', { class: 'pt-card' },
        h('h2', { text: 'Products' }),
        h('div', { class: 'pt-row', style: 'gap:28px' },
          h('div', null, h('div', { class: 'pt-stat', text: String(real) }), h('div', { class: 'pt-sub', text: 'real Products' })),
          h('div', null, h('div', { class: 'pt-stat', text: String(samples) }), h('div', { class: 'pt-sub', text: 'samples (removed on launch day)' })))));
  }

  /* ---------- lists with drag-and-drop order ---------- */
  // items: the shown rows in order; row(item) draws one; save(changes) stores the new order
  function orderedList(items, row, canMove) {
    var list = h('ul', { class: 'pt-list' });
    var slots = items.map(function (i) { return i.order; }).sort(function (a, b) { return a - b; });
    for (var i = 1; i < slots.length; i++) if (slots[i] <= slots[i - 1]) slots[i] = slots[i - 1] + 1;
    var bar = h('div');
    var dragFrom = -1;
    function move(from, to) {
      if (to < 0 || to >= items.length || from === to) return;
      items.splice(to, 0, items.splice(from, 1)[0]);
      S.dirty = true;
      draw();
    }
    function draw() {
      list.replaceChildren.apply(list, items.length ? items.map(function (it, i) {
        var li = row(it);
        if (canMove) {
          li.draggable = true;
          li.prepend(h('span', { class: 'pt-grip', 'aria-hidden': 'true', text: '⋮⋮' }));
          li.append(h('button', { class: 'pt-icon-btn', type: 'button', 'aria-label': 'Move up', disabled: i === 0, onclick: function () { move(i, i - 1); }, text: '↑' }),
            h('button', { class: 'pt-icon-btn', type: 'button', 'aria-label': 'Move down', disabled: i === items.length - 1, onclick: function () { move(i, i + 1); }, text: '↓' }));
          li.addEventListener('dragstart', function (e) { dragFrom = i; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); });
          li.addEventListener('dragend', function () { li.classList.remove('dragging'); });
          li.addEventListener('dragover', function (e) { e.preventDefault(); li.classList.add('over'); });
          li.addEventListener('dragleave', function () { li.classList.remove('over'); });
          li.addEventListener('drop', function (e) { e.preventDefault(); li.classList.remove('over'); move(dragFrom, i); });
        }
        return li;
      }) : [h('li', { class: 'pt-empty', text: 'Nothing here yet.' })]);
      var changes = items.map(function (it, i) { return { path: it.path, order: slots[i] }; }).filter(function (c, i) { return items[i].order !== c.order; });
      bar.replaceChildren(changes.length ? h('div', { class: 'pt-bar' }, h('div', { class: 'pt-bar-in' },
        h('p', { class: 'pt-sub', text: 'The new order is not saved yet. It goes straight to the live site and the preview.' }),
        h('button', { class: 'pt-btn', type: 'button', text: 'Undo', onclick: function () { S.dirty = false; route(); } }),
        h('button', { class: 'pt-btn primary', type: 'button', text: 'Save order', onclick: async function (e) {
          e.target.disabled = true;
          e.target.textContent = 'Saving…';
          var r = await api('reorder', { body: { items: changes } });
          if (!r.ok) { e.target.disabled = false; e.target.textContent = 'Save order'; notice('bad', r.data.error, r.data.problems); return; }
          S.dirty = false;
          S.notice = { kind: 'ok', text: 'The new order is saved. The sites update in about a minute.', problems: [] };
          route();
        } }))) : '');
    }
    draw();
    return h('div', null, list, bar);
  }

  async function viewProducts() {
    await Promise.all([loadOverview(), loadRefs()]);
    var f = S.list;
    var brands = f.kind === 'phone' ? S.refs.phoneBrands : S.refs.accessoryBrands;
    var shown = S.overview.products.filter(function (p) {
      return p.kind === f.kind && (!f.brand || p.brand === f.brand) && (f.retired || !p.retired) &&
        (!f.q || (p.name + ' ' + p.slug).toLowerCase().indexOf(f.q.toLowerCase()) >= 0);
    });
    var set = function (k, v) { if (S.dirty && !confirm('The new order is not saved. Leave it?')) return; S.dirty = false; f[k] = v; if (k === 'kind') f.brand = ''; route(); };
    var search = h('input', { type: 'search', class: 'pt-input', placeholder: 'Search by name', value: f.q, 'aria-label': 'Search by name' });
    search.addEventListener('change', function () { set('q', search.value); });
    var brandName = function (slug) { var b = brands.find(function (x) { return x.slug === slug; }); return b ? b.name : slug; };
    var canMove = can('reorder') && !f.q;

    layout('products',
      h('div', { class: 'pt-head' },
        h('div', null, h('h1', { text: 'Products' }), h('p', { class: 'pt-sub', text: canMove ? 'Drag the rows, or use the arrows, to change the order on the site.' : 'Open a Product to change it.' })),
        h('a', { class: 'pt-btn primary', href: '#/new/' + f.kind, text: f.kind === 'phone' ? 'New phone' : 'New accessory' })),
      h('div', { class: 'pt-filters' },
        h('select', { 'aria-label': 'Kind', onchange: function (e) { set('kind', e.target.value); }, value: f.kind },
          h('option', { value: 'phone', text: 'Phones' }), h('option', { value: 'accessory', text: 'Accessories' })),
        h('select', { 'aria-label': 'Brand', onchange: function (e) { set('brand', e.target.value); }, value: f.brand },
          h('option', { value: '', text: 'Every brand' }), brands.map(function (b) { return h('option', { value: b.slug, text: b.name }); })),
        search,
        h('label', { class: 'pt-check' }, h('input', { type: 'checkbox', checked: f.retired, onchange: function (e) { set('retired', e.target.checked); } }), 'Show Retired')),
      orderedList(shown, function (p) {
        return h('li', { class: 'pt-item' },
          h('a', { class: 'pt-item-main', href: '#/product/' + p.slug }, h('strong', { text: p.name }),
            h('span', { text: brandName(p.brand) + (p.stock === 'out-of-stock' ? ' · Out of stock' : p.stock === 'pre-order' ? ' · Pre-order' : '') })),
          h('span', { class: 'pt-item-badges' }, p.status !== 'live' ? badge(p.status) : null,
            p.retired ? h('span', { class: 'pt-badge retired', text: 'Retired' }) : null,
            p.sample ? h('span', { class: 'pt-badge sample', text: 'Sample' }) : null));
      }, canMove));
  }

  async function viewSlides() {
    await loadOverview();
    var today = lib.colomboToday ? lib.colomboToday() : new Date().toISOString().slice(0, 10);
    var when = function (s) {
      if (s.endDate && s.endDate < today) return 'Ended ' + s.endDate;
      if (s.startDate && s.startDate > today) return 'Starts ' + s.startDate;
      return s.endDate ? 'Showing until ' + s.endDate : 'Showing';
    };
    layout('slides',
      h('div', { class: 'pt-head' },
        h('div', null, h('h1', { text: 'Home slideshow' }), h('p', { class: 'pt-sub', text: 'The big slides at the top of the Home page, in this order.' })),
        h('a', { class: 'pt-btn primary', href: '#/new/slide', text: 'New slide' })),
      orderedList(S.overview.slides.slice(), function (s) {
        return h('li', { class: 'pt-item' },
          h('a', { class: 'pt-item-main', href: '#/slide/' + s.id }, h('strong', { text: s.title }), h('span', { text: when(s) })),
          h('span', { class: 'pt-item-badges' }, s.status !== 'live' ? badge(s.status) : null));
      }, can('reorder')));
  }

  /* ---------- form fields ----------
     A field: { key, label, type, help, show(root, obj), options, rerender, ... }. Inputs change the
     value in place; adding, removing or moving items redraws the form. */
  function renderFields(fields, obj, ctx) {
    return fields.map(function (f) { return f.show && !f.show(ctx.root, obj) ? null : renderField(f, obj, ctx); });
  }
  function field(f, id, control) {
    return h('div', { class: 'pt-field' },
      f.label ? h('label', { for: id, text: f.label }) : null,
      f.help ? h('p', { class: 'pt-help', text: f.help }) : null,
      control);
  }

  function textInput(f, obj, ctx, id) {
    var area = f.type === 'textarea';
    var el = h(area ? 'textarea' : 'input', {
      class: 'pt-input', id: id, type: area ? null : f.type === 'number' ? 'text' : f.type === 'text' ? 'text' : f.type,
      inputmode: f.type === 'number' ? 'decimal' : null, placeholder: f.placeholder,
      readonly: f.readonly && f.readonly(ctx.root, obj), value: obj[f.key] == null ? '' : String(obj[f.key])
    });
    el.addEventListener('input', function () {
      var v = el.value;
      if (f.type === 'number') { v = v.trim() === '' ? null : Number(v); if (Number.isNaN(v)) return; }
      obj[f.key] = v;
      if (f.onInput) f.onInput(ctx.root, obj, v);
      ctx.dirty();
    });
    if (f.rerender) el.addEventListener('change', ctx.rerender);
    return el;
  }
  function selectInput(f, obj, ctx, id, value, onChange) {
    var options = (typeof f.options === 'function' ? f.options(ctx.root, obj) : f.options).map(opt);
    var cur = value == null ? '' : value;
    if (!options.some(function (o) { return o.value === cur; })) options.unshift({ value: cur, label: cur === '' ? 'Choose…' : cur + ' (not in the list)' });
    var el = h('select', { id: id, value: cur }, options.map(function (o) { return h('option', { value: o.value, text: o.label }); }));
    el.addEventListener('change', function () { onChange(el.value); ctx.dirty(); if (f.rerender) ctx.rerender(); });
    return el;
  }
  function moveBtns(arr, i, ctx, noun) {
    return [
      h('button', { class: 'pt-icon-btn', type: 'button', 'aria-label': 'Move up', disabled: i === 0, text: '↑', onclick: function () { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); ctx.dirty(); ctx.rerender(); } }),
      h('button', { class: 'pt-icon-btn', type: 'button', 'aria-label': 'Move down', disabled: i === arr.length - 1, text: '↓', onclick: function () { arr.splice(i + 1, 0, arr.splice(i, 1)[0]); ctx.dirty(); ctx.rerender(); } }),
      h('button', { class: 'pt-icon-btn', type: 'button', 'aria-label': 'Remove', text: '✕', onclick: function () {
        if (noun && !confirm('Remove this ' + noun + '?')) return;
        arr.splice(i, 1); ctx.dirty(); ctx.rerender();
      } })
    ];
  }

  function renderField(f, obj, ctx) {
    var id = f.id || 'f' + (++uid);
    switch (f.type) {
      case 'section': {
        var d = h('details', { class: 'pt-section', open: f.closed ? null : true }, h('summary', { text: f.label }), h('div', null, f.intro ? h('p', { class: 'pt-help', text: f.intro }) : null, renderFields(f.fields, obj, ctx)));
        return d;
      }
      case 'text': case 'textarea': case 'number': case 'date': case 'time': case 'url':
        return field(f, id, textInput(f, obj, ctx, id));
      // a price: kept as typed until it is a whole number, so the checks can say what is wrong
      case 'rupees': {
        var money = h('input', { class: 'pt-input', id: id, inputmode: 'numeric', placeholder: f.placeholder, value: obj[f.key] == null ? '' : String(obj[f.key]) });
        money.addEventListener('input', function () { obj[f.key] = readRupees(money.value); ctx.dirty(); });
        return field(f, id, money);
      }
      case 'bool': {
        var cb = h('input', { type: 'checkbox', id: id, checked: !!obj[f.key] });
        cb.addEventListener('change', function () { obj[f.key] = cb.checked; ctx.dirty(); if (f.rerender) ctx.rerender(); });
        return h('div', { class: 'pt-field' }, h('label', { class: 'pt-check', for: id }, cb, h('span', null, f.label, f.help ? h('span', { class: 'pt-help', style: 'display:block;font-weight:400', text: f.help }) : null)));
      }
      case 'select':
        return field(f, id, selectInput(f, obj, ctx, id, obj[f.key], function (v) { obj[f.key] = v; }));
      case 'color': {
        var text = h('input', { class: 'pt-input', id: id, value: obj[f.key] || '', placeholder: '#1d1d1f' });
        var pick = h('input', { type: 'color', 'aria-label': (f.label || 'Colour') + ' picker', value: /^#[0-9a-f]{6}$/i.test(obj[f.key] || '') ? obj[f.key] : '#cccccc' });
        text.addEventListener('input', function () { obj[f.key] = text.value.trim(); if (/^#[0-9a-f]{6}$/i.test(obj[f.key])) pick.value = obj[f.key]; ctx.dirty(); });
        pick.addEventListener('input', function () { obj[f.key] = pick.value; text.value = pick.value; ctx.dirty(); });
        return field(f, id, h('div', { class: 'pt-colour' }, pick, text));
      }
      case 'list': {
        var arr = obj[f.key] = Array.isArray(obj[f.key]) ? obj[f.key] : [];
        var rows = arr.map(function (v, i) {
          var rid = i === 0 ? id : 'f' + (++uid);
          var input;
          if (f.item && f.item.type === 'select') {
            input = selectInput(f.item, obj, ctx, rid, v, function (nv) { arr[i] = nv; });
          } else {
            input = h(f.long ? 'textarea' : 'input', { class: 'pt-input', id: rid, value: v, placeholder: f.placeholder, 'aria-label': (f.label || '') + ' ' + (i + 1) });
            input.addEventListener('input', function () { arr[i] = input.value; ctx.dirty(); });
            if (f.rerender) input.addEventListener('change', ctx.rerender);
          }
          return h('div', { class: 'pt-listrow' }, input, f.fixed ? null : moveBtns(arr, i, ctx));
        });
        return field(f, id, h('div', null, rows,
          f.fixed ? null : h('button', { class: 'pt-btn small', type: 'button', text: '+ Add', onclick: function () { arr.push(f.item && f.item.options ? opt(f.item.options[0]).value : ''); ctx.dirty(); ctx.rerender(); } })));
      }
      case 'group': {
        var sub = obj[f.key] = obj[f.key] && typeof obj[f.key] === 'object' ? obj[f.key] : {};
        return h('fieldset', { class: 'pt-group' }, f.label ? h('legend', { text: f.label }) : null,
          f.help ? h('p', { class: 'pt-help', text: f.help }) : null,
          h('div', { class: f.grid ? 'pt-grid2' : null }, renderFields(f.fields, sub, ctx)));
      }
      case 'repeat': {
        var items = obj[f.key] = Array.isArray(obj[f.key]) ? obj[f.key] : [];
        return field(f, id, h('div', null,
          h('div', { class: 'pt-rep' }, items.map(function (it, i) {
            return h('div', { class: 'pt-rep-item' },
              h('div', { class: 'pt-rep-head' }, h('strong', { text: f.title ? f.title(it, i) : (f.noun || 'Item') + ' ' + (i + 1) }), f.fixed ? null : moveBtns(items, i, ctx, f.noun || 'item')),
              h('div', { class: f.grid ? 'pt-grid2' : null }, renderFields(f.fields, it, ctx)));
          })),
          f.fixed ? null : h('button', { class: 'pt-btn small', type: 'button', text: '+ Add ' + (f.noun || 'item'), onclick: function () { items.push(f.make(ctx.root)); ctx.dirty(); ctx.rerender(); } })));
      }
      case 'images':
        return field(f, id, photoList(f, obj, ctx, id));
      case 'file':
        return field(f, id, singleFile(f, obj, ctx, id));
      case 'media':
        return mediaField(f, obj, ctx, id);
      case 'prices':
        return field(f, id, priceGrid(obj, ctx));
      case 'hours':
        return hoursField(f, obj, ctx);
      case 'brandHero':
        return brandHeroField(obj, ctx);
      case 'note':
        return h('p', { class: 'pt-help', text: f.text });
      default:
        return null;
    }
  }

  /* ---------- photos and videos ---------- */
  function toBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1]); };
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }
  // big manufacturer photos are made smaller here, before they are sent: longest side 2000 px, WebP
  async function shrink(file) {
    var bmp = await createImageBitmap(file);
    var max = 2000, q = 0.86, best = null;
    for (var i = 0; i < 3; i++) {
      var scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      var c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      var blob = await new Promise(function (r) { c.toBlob(r, 'image/webp', q); });
      var ext = '.webp';
      if (!blob || blob.type !== 'image/webp') { blob = await new Promise(function (r) { c.toBlob(r, 'image/jpeg', q); }); ext = '.jpg'; }
      best = { blob: blob, ext: ext };
      if (blob.size <= 1.5 * MB) break;
      max = Math.round(max * 0.8);
      q -= 0.1;
    }
    // a small photo that needed no resizing: keep the original if it is smaller
    if (Math.max(bmp.width, bmp.height) <= 2000 && file.size <= best.blob.size) return { blob: file, ext: '' };
    return best;
  }
  async function upload(file, folder) {
    if (file.size > 15 * MB) throw new Error(file.name + ' is over 15 MB. Pick a smaller file.');
    var blob = file, name = file.name;
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
      var s = await shrink(file);
      blob = s.blob;
      if (s.ext) name = name.replace(/\.[^.]+$/, '') + s.ext;
    }
    if (blob.size > 3 * MB) throw new Error(file.name + ' is still over 3 MB. Pick a smaller picture or a shorter video.');
    var r = await api('upload', { body: { folder: folder, name: name, data: await toBase64(blob) } });
    if (!r.ok) throw new Error(r.data.error);
    S.localSrc[r.data.path] = URL.createObjectURL(blob);
    return r.data.path;
  }
  function uploadButton(label, accept, multiple, folder, ctx, done) {
    var input = h('input', { type: 'file', accept: accept, multiple: multiple || null });
    var status = h('span', { class: 'pt-uploading', 'aria-live': 'polite' });
    input.addEventListener('change', async function () {
      var files = [].slice.call(input.files);
      input.value = '';
      var paths = [];
      for (var i = 0; i < files.length; i++) {
        status.textContent = 'Uploading ' + (i + 1) + ' of ' + files.length + '…';
        try { paths.push(await upload(files[i], folder)); } catch (e) { notice('bad', e.message); }
      }
      status.textContent = '';
      if (paths.length) { done(paths); ctx.dirty(); ctx.rerender(); }
    });
    return h('span', { class: 'pt-upload' }, h('label', { class: 'pt-btn small' }, input, label), status);
  }
  var IMAGES = 'image/jpeg,image/png,image/webp,image/gif';   // no SVG: it can carry script
  function photoList(f, obj, ctx) {
    var arr = obj[f.key] = Array.isArray(obj[f.key]) ? obj[f.key] : [];
    var folder = typeof f.folder === 'function' ? f.folder(ctx.root) : f.folder;
    return h('div', null,
      arr.length ? h('div', { class: 'pt-photos' }, arr.map(function (p, i) {
        return h('div', { class: 'pt-photo' }, assetImg(p), h('div', { class: 'pt-row' }, moveBtns(arr, i, ctx, 'photo')));
      })) : null,
      uploadButton('+ Add photos', IMAGES, true, folder, ctx, function (paths) { arr.push.apply(arr, paths); }));
  }
  function singleFile(f, obj, ctx) {
    var p = obj[f.key];
    var folder = typeof f.folder === 'function' ? f.folder(ctx.root) : f.folder;
    return h('div', null,
      p ? h('div', { class: 'pt-photos' }, h('div', { class: 'pt-photo' }, assetImg(p),
        h('div', { class: 'pt-row' }, h('button', { class: 'pt-icon-btn', type: 'button', 'aria-label': 'Remove', text: '✕', onclick: function () { obj[f.key] = ''; ctx.dirty(); ctx.rerender(); } })))) : null,
      uploadButton(p ? 'Replace' : '+ Upload', f.accept || IMAGES, false, folder, ctx, function (paths) { obj[f.key] = paths[0]; }));
  }
  // a slide's background picture or video: none, or { type, src, alt, poster }
  function mediaField(f, obj, ctx, id) {
    var m = obj[f.key];
    var sel = selectInput({ options: [['', 'None, only the background colour'], ['image', 'Picture'], ['video', 'Video (MP4, no sound)']], rerender: true }, obj, ctx, id, m ? m.type : '',
      function (v) { obj[f.key] = v ? Object.assign({ src: '' }, m || {}, { type: v }) : null; });
    return h('div', null, field(f, id, sel), m ? h('div', { class: 'pt-group' }, renderFields([
      { key: 'src', type: 'file', label: m.type === 'video' ? 'Video (MP4, under 3 MB)' : 'Picture', folder: 'slides', accept: m.type === 'video' ? 'video/mp4' : IMAGES },
      { key: 'alt', type: 'text', label: 'What the picture shows', help: 'For people who can\'t see it. Leave empty if it is only decoration.', show: function () { return m.type !== 'video'; } },
      { key: 'poster', type: 'file', label: 'Still picture shown before the video plays', folder: 'slides', show: function () { return m.type === 'video'; } }
    ], m, ctx)) : null);
  }

  /* ---------- the price grid: colour x storage (phones) or colour x option (accessories) ---------- */
  function gridShape(p) {
    var isPhone = p.kind === 'phone';
    if (p.__byColour == null) p.__byColour = (p.prices || []).some(function (r) { return r.colour; });
    if (!isPhone && !p.__options) p.__options = Array.from(new Set((p.prices || []).map(function (r) { return r.option; }).filter(Boolean)));
    p.__grid = p.__grid || {};
    var named = (p.colours || []).filter(function (c) { return c.name; });
    var cols = (isPhone ? p.storage || [] : p.__options).filter(Boolean);
    return {
      colKey: isPhone ? 'storage' : 'option',
      rows: p.__byColour ? named.map(function (c) { return c.name; }) : [''],
      cols: cols.length ? cols : [''],
      named: named
    };
  }
  function gridCell(p, shape, r, c) {
    var k = r + '\u0001' + c;
    if (!(k in p.__grid)) {
      var pick = { colour: r };
      pick[shape.colKey] = c;
      var v = lib.priceFor({ prices: p.prices || [] }, pick);
      p.__grid[k] = v == null ? '' : String(v);
    }
    return p.__grid[k];
  }
  // 'Rs 4,500' -> 4500; an empty box -> null; anything else stays as typed
  function readRupees(text) {
    var v = String(text).replace(/^\s*rs\.?/i, '').replace(/[,\s]/g, '');
    return v === '' ? null : /^\d+$/.test(v) ? Number(v) : v;
  }
  function pricesFromGrid(p) {
    var shape = gridShape(p), out = [];
    // column by column, so the options first appear in the rows in the Editor's order: the site
    // reads that order for the Default choice (assets/ts-lib.js optionsOf)
    shape.cols.forEach(function (c) {
      shape.rows.forEach(function (r) {
        var v = readRupees(gridCell(p, shape, r, c));
        if (v === null) return;
        var row = {};
        if (r) row.colour = r;
        if (c) row[shape.colKey] = c;
        row.priceLkr = v;
        out.push(row);
      });
    });
    return out;
  }
  function priceGrid(p, ctx) {
    var shape = gridShape(p);
    var isPhone = p.kind === 'phone';
    var hex = {};
    (p.colours || []).forEach(function (c) { hex[c.name] = c.hex; });
    var byColour = h('input', { type: 'checkbox', checked: !!p.__byColour, id: 'pt-bycolour' });
    byColour.addEventListener('change', function () { p.__byColour = byColour.checked; ctx.dirty(); ctx.rerender(); });
    var table = h('table', null,
      h('thead', null, h('tr', null, h('th', { text: p.__byColour ? 'Colour' : '' }), shape.cols.map(function (c) { return h('th', { text: c || 'Price' }); }))),
      h('tbody', null, shape.rows.map(function (r) {
        return h('tr', null, h('th', null, r ? h('span', { class: 'pt-swatch', style: 'background:' + (hex[r] || '#ccc') }) : null, r || (p.__byColour ? '' : 'Every colour')),
          shape.cols.map(function (c) {
            var input = h('input', { inputmode: 'numeric', placeholder: 'Ask for price', value: gridCell(p, shape, r, c),
              'aria-label': 'Price' + (r ? ' for ' + r : '') + (c ? ' ' + c : '') });
            input.addEventListener('input', function () { p.__grid[r + '\u0001' + c] = input.value; ctx.dirty(); });
            return h('td', null, input);
          }));
      })));
    return h('div', null,
      !isPhone ? renderField({ key: '__options', type: 'list', label: 'Options that change the price', rerender: true, placeholder: '1 m',
        help: 'For example 1 m and 2 m, or 20 W and 30 W. Leave empty when there is only one price.' }, p, ctx) : null,
      h('div', { class: 'pt-field' }, h('label', { class: 'pt-check', for: 'pt-bycolour' }, byColour, 'The price is different for each colour')),
      p.__byColour && shape.named.length < (p.colours || []).length ? h('p', { class: 'pt-notice info', text: 'Each named colour gets a row here. Name the colours above that have no name yet.' }) : null,
      h('p', { class: 'pt-help', text: 'Whole rupees, for example 389000. An empty box shows "Ask for price".' + (isPhone && !(p.storage || []).length ? ' Add storage sizes above to set a price for each.' : '') }),
      h('div', { class: 'pt-prices' }, table));
  }

  /* ---------- special fields ---------- */
  var DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  function hoursField(f, obj, ctx) {
    var hours = obj[f.key] = obj[f.key] || {};
    return h('div', null, DAYS.map(function (day) {
      var open = !!hours[day];
      var cb = h('input', { type: 'checkbox', checked: open, 'aria-label': humanize(day) + ' open' });
      cb.addEventListener('change', function () { hours[day] = cb.checked ? { open: '09:00', close: '19:00' } : null; ctx.dirty(); ctx.rerender(); });
      var time = function (k) {
        var t = h('input', { class: 'pt-input', type: 'time', value: hours[day][k], 'aria-label': humanize(day) + ' ' + (k === 'open' ? 'opens' : 'closes'), style: 'width:auto' });
        t.addEventListener('input', function () { hours[day][k] = t.value; ctx.dirty(); });
        return t;
      };
      return h('div', { class: 'pt-listrow', style: 'flex-wrap:wrap' },
        h('label', { class: 'pt-check', style: 'width:150px' }, cb, humanize(day)),
        open ? [time('open'), h('span', { text: 'to' }), time('close')] : h('span', { class: 'pt-help', text: 'Closed' }));
    }));
  }
  function brandHeroField(p, ctx) {
    var on = !!p.brandHero;
    var cb = h('input', { type: 'checkbox', id: 'pt-hero', checked: on });
    cb.addEventListener('change', function () { p.brandHero = cb.checked ? { order: 99, tagline: '' } : null; ctx.dirty(); ctx.rerender(); });
    return h('div', null,
      h('div', { class: 'pt-field' }, h('label', { class: 'pt-check', for: 'pt-hero' }, cb, 'Show in the big slideshow at the top of the brand\'s page')),
      on ? renderField({ key: 'tagline', type: 'text', label: 'Line shown in that slideshow' }, p.brandHero, ctx) : null);
  }

  /* ---------- what each kind of item looks like in the portal ---------- */
  var ACC_ICONS = ['charger', 'cable', 'car', 'pad', 'wired', 'buds', 'headphones', 'speaker', 'case', 'glass', 'lens', 'bank', 'magnet', 'watch', 'band', 'strap'];
  var SLIDE_ICONS = ['phone', 'buds', 'watch', 'charger', 'case', 'cable', 'battery', 'chat', 'play', 'check', 'truck', 'pin'];
  var SPECS = [['display', 'Display'], ['chip', 'Chip'], ['memory', 'Memory (RAM)'], ['rearCameras', 'Rear cameras'], ['frontCamera', 'Front camera'], ['battery', 'Battery'], ['sim', 'SIM'], ['connectivity', 'Connectivity']];
  var isPhone = function (p) { return p.kind === 'phone'; };
  var isAcc = function (p) { return p.kind === 'accessory'; };
  var setVal = function (id, v) { var el = document.getElementById(id); if (el) el.value = v; };

  function productFields(isNew) {
    var brandOf = function (p) { return (S.refs.phoneBrands || []).find(function (b) { return b.slug === p.brand; }); };
    var catOf = function (p) { return (S.refs.accessoryCategories || []).find(function (c) { return c.slug === p.category; }); };
    return [
      { type: 'section', label: 'Basics', fields: [
        { key: 'name', type: 'text', label: 'Name', onInput: function (p, o, v) { if (isNew && !p.__slugTouched) { p.slug = lib.slugify(v); setVal('pt-slug', p.slug); } } },
        { key: 'slug', id: 'pt-slug', type: 'text', label: 'Page address', readonly: function () { return !isNew; },
          help: isNew ? 'The page will be /product/ followed by this. Only a-z, 0-9 and dashes. It can\'t change after the first save.' : 'The page is /product/ followed by this. It can\'t change.',
          onInput: function (p) { p.__slugTouched = true; } },
        { key: 'brand', type: 'select', label: 'Brand', rerender: true, options: function (p) { return (isPhone(p) ? S.refs.phoneBrands : S.refs.accessoryBrands).map(function (b) { return [b.slug, b.name]; }); } },
        { key: 'series', type: 'select', label: 'Series', show: isPhone, options: function (p) { var b = brandOf(p); return [['', 'No series']].concat(((b && b.series) || []).map(function (s) { return [s.name, s.name]; })); } },
        { key: 'category', type: 'select', label: 'Category', show: isAcc, rerender: true, options: function () { return S.refs.accessoryCategories.map(function (c) { return [c.slug, c.name]; }); } },
        { key: 'type', type: 'select', label: 'Type', show: isAcc, options: function (p) { var c = catOf(p); return c ? c.types : []; } },
        { key: 'model', type: 'text', label: 'Model number', show: isAcc },
        { key: 'worksWith', type: 'text', label: 'Works with', show: isAcc, placeholder: 'iPhone 15 to 17 and USB-C Android phones' },
        { key: 'tagline', type: 'text', label: 'Tagline', help: 'One short line shown under the name.' },
        { key: 'description', type: 'textarea', label: 'Description' },
        { key: 'highlights', type: 'repeat', label: 'Key facts', noun: 'key fact', grid: true,
          help: 'Up to four big facts shown beside the description, such as 6.3″ display or 30 h video playback.',
          make: function () { return { value: '', label: '' }; }, title: function (x) { return x.value || 'New key fact'; },
          fields: [{ key: 'value', type: 'text', label: 'Big text', placeholder: '6.3″' }, { key: 'label', type: 'text', label: 'Small text', placeholder: 'ProMotion display' }] }
      ] },
      { type: 'section', label: 'Photos', fields: [
        { key: 'photos', type: 'images', label: 'Photos', folder: function (p) { return 'products/' + (p.slug || 'new'); },
          help: 'Official photos from the manufacturer. The first one is the main photo. Photos of one colour go with that colour below.' },
        { key: 'heroPhotos', type: 'images', label: 'Hero photos', folder: function (p) { return 'products/' + (p.slug || 'new'); },
          help: 'Large official shots shown after the main photo at the top, filling the square frame (they are cropped to a square). Up to 2: the top shows 3 photos at most.' },
        { key: 'detailPhotos', type: 'images', label: 'Detail photos', folder: function (p) { return 'products/' + (p.slug || 'new'); },
          help: 'Side, edge and close-up shots shown beside the description, after the colour\'s close-up. Up to 2: that area shows 3 photos at most.' },
        { key: 'icon', type: 'select', label: 'Drawing shown until there is a photo', show: isAcc, options: ACC_ICONS }
      ] },
      { type: 'section', label: 'Colours' + ' and storage', fields: [
        { key: 'colours', type: 'repeat', label: 'Colours', noun: 'colour', grid: true, make: function () { return { name: '', hex: '#cccccc', photos: [] }; },
          title: function (c, i) { return c.name || 'Colour ' + (i + 1); },
          fields: [
            { key: 'name', type: 'text', label: 'Colour name', rerender: true, placeholder: 'Deep Blue' },
            { key: 'hex', type: 'color', label: 'Colour' },
            { key: 'photos', type: 'images', label: 'Photos of this colour', help: 'The first is the main photo, at the top. A second one, such as a close-up, shows first beside the description.', folder: function (p) { return 'products/' + (p.slug || 'new'); } }
          ] },
        { key: 'storage', type: 'list', label: 'Storage sizes', show: isPhone, rerender: true, placeholder: '256 GB' }
      ] },
      { type: 'section', label: 'Price and stock', fields: [
        { key: 'prices', type: 'prices', label: 'Prices (Rs)' },
        { key: 'salePriceLkr', type: 'rupees', label: 'Special sale price (Rs)', show: isAcc, placeholder: 'No sale',
          help: 'Puts it in the Special sale row on the Home page, with the usual price above crossed out. Must be lower than the usual price. Empty it to end the sale.' },
        { key: 'saleEndDate', type: 'date', label: 'Last day of the sale', show: isAcc, help: 'Optional. The usual price comes back by itself the next day.' },
        { key: 'stock', type: 'select', label: 'Stock status', options: [['in-stock', 'In stock'], ['out-of-stock', 'Out of stock'], ['pre-order', 'Pre-order']] }
      ] },
      { type: 'section', label: 'Specs', fields: [
        { key: 'specs', type: 'group', grid: true, show: isPhone, fields: SPECS.map(function (s) { return { key: s[0], type: 'text', label: s[1] }; }) },
        { key: 'extraSpecs', type: 'repeat', label: 'Extra specs', noun: 'spec', grid: true, help: 'Anything else worth showing, such as water resistance or weight.',
          make: function () { return { label: '', value: '' }; }, title: function (x) { return x.label || 'New spec'; },
          fields: [{ key: 'label', type: 'text', label: 'Name', placeholder: 'Water resistance' }, { key: 'value', type: 'text', label: 'Value', placeholder: 'IP68' }] }
      ] },
      { type: 'section', label: 'Where it shows', fields: [
        { key: 'isNew', type: 'bool', label: 'Show the NEW badge', show: isPhone },
        { key: 'showOnHome', type: 'bool', label: 'Show on the Home page', show: isPhone },
        // accessories reach the Home page as Highlights, in rows of four (assets/ts-lib.js highlightRows)
        { key: 'hotSelling', type: 'bool', label: 'Hot selling', show: isAcc, help: 'Shows it in the Hot selling row on the Home page. The row shows the first 4 in the order of the Products list.' },
        { key: 'isNew', type: 'bool', label: 'New arrival', show: isAcc, help: 'Shows it in the New arrivals row on the Home page, with a NEW badge on its page. The row shows the 4 ticked most recently.' },
        // Apple, Samsung and Honor have their own pages, with a big slideshow of chosen phones
        { type: 'brandHero', show: function (p) { var b = brandOf(p); return isPhone(p) && !!(b && b.page); } },
        { key: 'retired', type: 'bool', label: 'Retired: no longer sold', help: 'Hides it from every list. Its page stays, marked as no longer sold, so shared links keep working.' },
        { key: 'sample', type: 'bool', label: 'Sample Product', help: 'Made-up Products that fill the site until launch day, when they disappear. Untick this for a real Product.' }
      ] }
    ];
  }
  function newProduct(kind) {
    var same = S.overview.products.filter(function (p) { return p.kind === kind; });
    var order = same.reduce(function (m, p) { return Math.max(m, p.order || 0); }, kind === 'phone' ? 0 : 1000) + 1;
    var base = { slug: '', kind: kind, sample: false, name: '', brand: '', tagline: '', description: '', photos: [], colours: [], storage: [], prices: [], specs: {}, extraSpecs: [], highlights: [], heroPhotos: [], detailPhotos: [],
      stock: 'in-stock', isNew: kind === 'phone', retired: false, order: order };
    if (kind === 'phone') return Object.assign(base, { showOnHome: false, series: '', specs: { display: '', chip: '', memory: '', rearCameras: '', frontCamera: '', battery: '', sim: '', connectivity: '' }, brandHero: null });
    return Object.assign(base, { category: '', type: '', model: '', icon: 'charger', worksWith: '' });
  }
  function finishProduct(p, isNew) {
    p.prices = pricesFromGrid(p);
    if (p.kind === 'accessory') {
      // the day it was ticked as a New arrival puts the latest first
      p.newSince = p.isNew ? p.newSince || lib.colomboToday() : '';
      if (p.salePriceLkr == null) p.saleEndDate = '';
    }
    if (isNew && p.kind === 'phone' && !p.look) {
      var b = (S.refs.phoneBrands || []).find(function (x) { return x.slug === p.brand; });
      var s = b && (b.series || []).find(function (x) { return x.name === p.series; });
      p.look = Object.assign({ shape: /fold|flip/i.test(p.name) ? 'fold' : 'phone', threeCameras: false }, (s && s.look) || (b && b.look) || {});
    }
    return strip(p);
  }

  var SLIDE_FIELDS = function (isNew) {
    return [
      { type: 'section', label: 'Words', fields: [
        { key: 'title', type: 'text', label: 'Title', onInput: function (s, o, v) { if (isNew && !s.__idTouched) { s.id = lib.slugify(v); setVal('pt-id', s.id); } } },
        { key: 'id', id: 'pt-id', type: 'text', label: 'Short name', readonly: function () { return !isNew; }, help: 'Only used inside the portal. a-z, 0-9 and dashes.', onInput: function (s) { s.__idTouched = true; } },
        { key: 'titleCycle', type: 'list', label: 'Words that take turns after the title', help: 'Optional. For example: simple, genuine, yours.' },
        { key: 'tag', type: 'text', label: 'Small label above the title' },
        { key: 'tagIcon', type: 'select', label: 'Mark before the label', options: [['', 'None'], ['dot', 'Dot'], ['play', 'Play']] },
        { key: 'text', type: 'textarea', label: 'Text' }
      ] },
      { type: 'section', label: 'Buttons', fields: [
        { key: 'ctas', type: 'repeat', label: 'Buttons', noun: 'button', grid: true, make: function () { return { label: '', href: '', style: 'light' }; },
          title: function (c, i) { return c.label || 'Button ' + (i + 1); },
          fields: [
            { key: 'label', type: 'text', label: 'Words on the button' },
            { key: 'href', type: 'text', label: 'Where it goes', help: 'A page like /accessories, a full web address, or whatsapp for the WhatsApp chat.' },
            { key: 'style', type: 'select', label: 'Style', options: [['navy', 'Dark blue'], ['light', 'White'], ['outline', 'Outline'], ['whatsapp', 'WhatsApp green']] }
          ] }
      ] },
      { type: 'section', label: 'Product ad', intro: 'With a picture here, the slide is an ad: its title is set large behind the product, and it slides to the next ad with the liquid effect. Keep the title to one to three words. Remove the picture for an ordinary slide.', fields: [
        { key: 'ad', type: 'group', grid: true, fields: [
          { key: 'image', type: 'file', label: 'Product picture (transparent background)', folder: 'slides' },
          { key: 'color', type: 'color', label: 'Background colour' },
          { key: 'scale', type: 'number', label: 'Picture size', placeholder: '1', help: 'From 0.5 to 1.5. 1 is the usual size.' }
        ] }
      ] },
      { type: 'section', label: 'Look', fields: [
        { key: 'background', type: 'text', label: 'Background colour of an ordinary slide', help: 'A colour like #1864ab, or a CSS gradient.' },
        { key: 'ink', type: 'select', label: 'Text colour', options: [['light', 'White text, for dark backgrounds'], ['dark', 'Dark text, for light backgrounds']] },
        { key: 'media', type: 'media', label: 'Background picture or video' },
        { key: 'side', type: 'group', label: 'Right-hand side', fields: [
          { key: 'type', type: 'select', label: 'What it shows', rerender: true, options: [['floating', 'Floating icons and chips'], ['illustration', 'One big icon'], ['image', 'A picture'], ['video', 'A video'], ['placeholder', 'A placeholder box']] },
          { key: 'icons', type: 'list', label: 'Icons', item: { type: 'select', options: SLIDE_ICONS }, show: function (r, o) { return o.type === 'floating'; } },
          { key: 'chips', type: 'list', label: 'Chips', placeholder: 'Island-wide delivery', show: function (r, o) { return o.type === 'floating'; } },
          { key: 'name', type: 'select', label: 'Icon', options: SLIDE_ICONS, show: function (r, o) { return o.type === 'illustration'; } },
          { key: 'src', type: 'file', label: 'Picture', folder: 'slides', show: function (r, o) { return o.type === 'image'; } },
          { key: 'alt', type: 'text', label: 'What the picture shows', show: function (r, o) { return o.type === 'image'; } },
          { key: 'src', type: 'file', label: 'Video (MP4, under 3 MB)', folder: 'slides', accept: 'video/mp4', show: function (r, o) { return o.type === 'video'; } },
          { key: 'poster', type: 'file', label: 'Still picture before the video plays', folder: 'slides', show: function (r, o) { return o.type === 'video'; } },
          { key: 'title', type: 'text', label: 'Box title', show: function (r, o) { return o.type === 'placeholder'; } },
          { key: 'note', type: 'text', label: 'Box note', show: function (r, o) { return o.type === 'placeholder'; } },
          { key: 'play', type: 'bool', label: 'Show a play button', show: function (r, o) { return o.type === 'placeholder'; } }
        ] }
      ] },
      { type: 'section', label: 'When it shows', intro: 'Dates are Sri Lanka time. Leave both empty to show it all the time.', fields: [
        { key: 'startDate', type: 'date', label: 'First day' },
        { key: 'endDate', type: 'date', label: 'Last day' }
      ] }
    ];
  };
  function newSlide() {
    var order = S.overview.slides.reduce(function (m, s) { return Math.max(m, s.order || 0); }, -1) + 1;
    return { id: '', tag: '', tagIcon: '', title: '', titleCycle: [], text: '', background: 'linear-gradient(135deg,#1864ab 0%,#0f1b2d 100%)', ink: 'light',
      media: null, side: { type: 'floating', icons: ['phone', 'charger', 'buds'], chips: [] }, ctas: [{ label: 'Order on WhatsApp', href: 'whatsapp', style: 'whatsapp' }],
      order: order, startDate: '', endDate: '' };
  }

  // fields made from the value itself, for Page text: words can change, the number of items can't
  function autoFields(v) {
    return Object.keys(v).map(function (k) { return autoField(k, v[k]); }).filter(Boolean);
  }
  function autoField(key, v) {
    var label = humanize(key);
    if (typeof v === 'string') return { key: key, label: label, type: v.length > 70 || v.indexOf('\n') >= 0 ? 'textarea' : 'text' };
    if (typeof v === 'number') return { key: key, label: label, type: 'number' };
    if (typeof v === 'boolean') return { key: key, label: label, type: 'bool' };
    if (Array.isArray(v)) {
      if (v.every(function (x) { return typeof x === 'string'; })) return { key: key, label: label, type: 'list', fixed: true, long: v.some(function (x) { return x.length > 70; }) };
      if (v.every(function (x) { return x && typeof x === 'object' && !Array.isArray(x); })) {
        var sample = Object.assign.apply(null, [{}].concat(v));
        return { key: key, label: label, type: 'repeat', fixed: true, fields: autoFields(sample),
          title: function (x, i) { var t = Object.keys(x).map(function (k) { return x[k]; }).find(function (s) { return typeof s === 'string' && s; }); return t ? t.slice(0, 60) : label + ' ' + (i + 1); } };
      }
      return null;
    }
    if (v && typeof v === 'object') return { key: key, label: label, type: 'group', fields: autoFields(v) };
    return null;
  }
  var PAGE_NAMES = { footer: 'Footer (every page)', home: 'Home page', apple: 'iPhone page', samsung: 'Samsung page', honor: 'Honor page', phones: 'Phone pages (shared)',
    shared: 'Phone pages: switching and Better together', accessories: 'Accessories page', category: 'Accessory category pages', brands: 'Brands page',
    android: 'Android page', about: 'About page', footCards: 'Cards above the footer' };

  var brandSlug = function (label) {
    return { key: 'slug', type: 'text', label: 'Short name', help: 'Used to link Products to this ' + label + '. a-z, 0-9 and dashes; can\'t change once saved.',
      readonly: function (r, o) { return !o.__new; }, onInput: function (r, o) { o.__slugTouched = true; } };
  };
  var brandName = { key: 'name', type: 'text', label: 'Name', onInput: function (r, o, v) { if (o.__new && !o.__slugTouched) { o.slug = lib.slugify(v); } }, rerender: true };

  var DOCS = {
    store: { path: 'content/store.json', title: 'Store details', nav: 'store', intro: 'Written once here, shown everywhere on the site: footer, About page, WhatsApp buttons.',
      fields: [
        { type: 'section', label: 'Contact', fields: [
          { key: 'name', type: 'text', label: 'Shop name' },
          { key: 'phone', type: 'group', grid: true, fields: [
            { key: 'display', type: 'text', label: 'Phone number as shown', placeholder: '074 135 4166' },
            { key: 'tel', type: 'text', label: 'Phone number for calling', placeholder: '+94741354166', help: 'With +94 and no spaces.' }] },
          { key: 'whatsapp', type: 'text', label: 'WhatsApp number', placeholder: '94741354166', help: 'Country code and number, digits only.' }
        ] },
        { type: 'section', label: 'Stores', fields: [
          { key: 'stores', type: 'repeat', label: 'Stores', noun: 'store', grid: true, make: function () { return { name: '', address: '' }; }, title: function (s, i) { return s.name || 'Store ' + (i + 1); },
            fields: [{ key: 'name', type: 'text', label: 'Name' }, { key: 'address', type: 'text', label: 'Address', help: 'Also used for the map link.' }] }
        ] },
        { type: 'section', label: 'Opening hours', fields: [{ key: 'hours', type: 'hours' }] },
        { type: 'section', label: 'Warranty and payments', fields: [
          { key: 'phoneWarranty', type: 'text', label: 'Phone warranty', placeholder: '1 year company warranty' },
          { key: 'accessoryWarrantyPeriod', type: 'text', label: 'Accessory warranty period', placeholder: '6 months' },
          { key: 'kokoLogo', type: 'file', label: 'Koko logo', folder: 'logos' }
        ] },
        { type: 'section', label: 'Social media', intro: 'The full web address of each page. Leave empty to show the icon without a link.', fields: [
          { key: 'social', type: 'group', grid: true, fields: [
            { key: 'tiktok', type: 'text', label: 'TikTok', placeholder: 'https://www.tiktok.com/@…' },
            { key: 'facebook', type: 'text', label: 'Facebook', placeholder: 'https://www.facebook.com/…' },
            { key: 'instagram', type: 'text', label: 'Instagram', placeholder: 'https://www.instagram.com/…' }] }
        ] }
      ] },
    pages: { path: 'content/pages.json', title: 'Page text', nav: 'pages',
      intro: 'The words on each page. Menus, buttons and layout stay as they are. Words in curly brackets, like {brand}, are filled in by the site: keep them.',
      auto: true },
    phoneBrands: { path: 'content/phone-brands.json', title: 'Phone brands', nav: 'brands', list: true,
      intro: 'A new brand gets the shared brand page on the Android page. Apple, Samsung and Honor also have an address of their own.',
      fields: [{ key: 'items', type: 'repeat', noun: 'brand', title: function (b) { return b.name || 'New brand'; },
        make: function () { return { __new: true, slug: '', name: '', page: '', onAndroidPage: true, series: [] }; },
        fields: [brandName, brandSlug('brand'),
          { key: 'onAndroidPage', type: 'bool', label: 'Show on the Android page' },
          { key: 'series', type: 'repeat', label: 'Series', noun: 'series', grid: true, title: function (s) { return s.name || 'New series'; },
            make: function () { return { name: '', look: { back: 'linear-gradient(160deg,#e6eef7,#b9cbe0)', screen: 'blue', rank: 2 } }; },
            fields: [
              { key: 'name', type: 'text', label: 'Name', placeholder: 'Galaxy S series' },
              { key: 'look', type: 'group', label: 'Drawing shown until a phone has a photo', fields: [
                { key: 'back', type: 'text', label: 'Back colour', help: 'A colour or CSS gradient.' },
                { key: 'screen', type: 'select', label: 'Screen colour', options: ['blue', 'pink', 'teal', 'gold', 'night', 'sky'] },
                { key: 'rank', type: 'number', label: 'Price level, 1 (low) to 5 (high)', help: 'Sorts phones by price before they have prices.' }] }
            ] }
        ] }] },
    accessoryBrands: { path: 'content/accessory-brands.json', title: 'Accessory brands', nav: 'brands', list: true,
      fields: [{ key: 'items', type: 'repeat', noun: 'brand', grid: true, title: function (b) { return b.name || 'New brand'; },
        make: function () { return { __new: true, slug: '', name: '', colours: ['#1d1d1f'], text: 'white', logo: '' }; },
        fields: [brandName, brandSlug('brand'),
          { key: 'logo', type: 'file', label: 'Logo', folder: 'brands' },
          { key: 'colours', type: 'list', label: 'Brand colours', placeholder: '#1d1d1f', help: 'One or two colours, like #1d1d1f.' },
          { key: 'text', type: 'select', label: 'Text on the brand colour', options: [['white', 'White'], ['dark', 'Dark']] }] }] },
    accessoryCategories: { path: 'content/accessory-categories.json', title: 'Accessory categories', nav: 'brands', list: true,
      intro: 'The seven categories are part of the site\'s menus, so they can be changed but not added or removed.',
      fields: [{ key: 'items', type: 'repeat', fixed: true, title: function (c) { return c.name; },
        fields: [
          { key: 'name', type: 'text', label: 'Name' },
          { key: 'description', type: 'textarea', label: 'Description' },
          { key: 'types', type: 'list', label: 'Types', help: 'Removing a type that Products use is refused until those Products change type.' },
          { key: 'art', type: 'file', label: 'Picture', folder: 'icons/categories' },
          { key: 'gradient', type: 'text', label: 'Background', help: 'A colour or CSS gradient.' }] }] },
    site: { path: 'content/site.json', title: 'Launch day', nav: 'launch',
      fields: [{ key: 'showSamples', type: 'bool', label: 'Show the sample Products',
        help: 'Untick on launch day: every sample Product disappears from the site at once and only real Products remain. Save as a Draft first to check the preview, then publish.' }] }
  };
  var DOC_BY_PATH = {};
  Object.keys(DOCS).forEach(function (k) { DOCS[k].href = k === 'site' ? '#/launch' : '#/doc/' + k; DOC_BY_PATH[DOCS[k].path] = DOCS[k]; });

  /* ---------- the editor: one Product, slide or document ---------- */
  async function viewEditor(kind, id) {
    var isNew = !id && (kind === 'phone' || kind === 'accessory' || kind === 'slide');
    var doc = kind === 'doc' ? DOCS[id] : null;
    if (kind === 'doc' && !doc) { location.hash = '#/'; return; }
    var path = doc ? doc.path : kind === 'slide' ? 'content/slides/' + id + '.json' : 'content/products/' + id + '.json';
    var loads = [loadOverview()];
    if (kind !== 'slide' && kind !== 'doc') loads.push(loadRefs());
    var item = null;
    if (!isNew) loads.push(api('item', { query: { path: path } }).then(function (r) { if (!r.ok) throw new Error(r.data.error); item = r.data; }));
    await Promise.all(loads);

    var productKind = kind === 'phone' || kind === 'accessory' ? kind : kind === 'product' ? (item.draft || item.live).kind : null;
    var value = isNew ? (kind === 'slide' ? newSlide() : newProduct(kind)) : clone(item.draft || item.live);
    var holder = doc && doc.list ? { items: value } : value;
    var deleted = !isNew && !item.draft;
    var status = isNew ? null : (function () {
      if (doc) return S.overview.documents.find(function (d) { return d.path === path; }).status;
      var list = kind === 'slide' ? S.overview.slides : S.overview.products;
      var row = list.find(function (x) { return x.path === path; });
      return row ? row.status : 'live';
    })();
    // Page text: one closed section per page, with the fields made from what is there
    var pageSections = function () {
      return Object.keys(value).map(function (k) {
        var fd = autoField(k, value[k]);
        if (!fd || fd.type !== 'group') return fd;
        return { type: 'section', label: PAGE_NAMES[k] || humanize(k), closed: true, fields: [{ key: k, type: 'group', fields: fd.fields }] };
      }).filter(Boolean);
    };
    var fields = doc ? (doc.auto ? pageSections() : doc.fields) : kind === 'slide' ? SLIDE_FIELDS(isNew) : productFields(isNew);

    var title = function () { return doc ? doc.title : (value.name || value.title || (isNew ? (kind === 'slide' ? 'New slide' : kind === 'phone' ? 'New phone' : 'New accessory') : id)); };
    var form = h('div');
    var titleEl = h('h1', { text: title() });
    var bar = h('div');
    var ctx = {
      root: value,
      dirty: function () { if (!S.dirty) { S.dirty = true; drawBar(); } titleEl.textContent = title(); },
      rerender: function () { var y = window.scrollY; form.replaceChildren.apply(form, renderFields(fields, holder, ctx)); window.scrollTo(0, y); }
    };
    ctx.rerender();

    var link = null;
    if (kind !== 'doc' && S.config.previewUrl) {
      link = kind === 'slide' ? '/' : '/product/' + (value.slug || '');
    }
    async function run(btn, fn) {
      [].forEach.call(bar.querySelectorAll('button'), function (b) { b.disabled = true; });
      var t = btn.textContent;
      btn.textContent = 'Working…';
      try { await fn(); } finally { [].forEach.call(bar.querySelectorAll('button'), function (b) { b.disabled = false; }); btn.textContent = t; }
    }
    function output() {
      var out = clone(holder === value ? value : holder.items);
      if (productKind) out = finishProduct(out, isNew);
      return strip(out);
    }
    async function save(publish) {
      var out = output();
      var p = path;
      if (isNew) {
        var key = kind === 'slide' ? out.id : out.slug;
        if (!key || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)) { notice('bad', kind === 'slide' ? 'Give the slide a title first.' : 'Give the Product a name first; the page address is made from it.'); return; }
        p = (kind === 'slide' ? 'content/slides/' : 'content/products/') + key + '.json';
      }
      var view = S.view;
      var r = await api('save', { body: { path: p, content: out, create: isNew, publish: publish, baseSha: item ? item.draftSha : null } });
      if (view !== S.view) { notice(r.ok ? 'ok' : 'bad', r.ok ? 'Saved ' + title() + '.' : title() + ' was not saved: ' + r.data.error, r.ok ? [] : r.data.problems); return; }
      if (!r.ok) { notice('bad', r.data.error, r.data.problems); return; }
      S.dirty = false;
      S.notice = { kind: 'ok', problems: [], text: publish ? 'Saved and published. The live site updates in about a minute.'
        : 'Saved as a Draft. The preview updates in about a minute.' + (can('publish') ? '' : ' A Publisher can now publish it.') };
      var next = doc ? doc.href : '#/' + (kind === 'slide' ? 'slide/' : 'product/') + (kind === 'slide' ? out.id : out.slug);
      if (location.hash === next) route(); else location.hash = next;
    }
    async function act(action, ok) {
      var view = S.view;
      var r = await api(action, { body: { path: path } });
      if (view !== S.view) { notice(r.ok ? 'ok' : 'bad', r.ok ? ok : r.data.error, r.ok ? [] : r.data.problems); return; }
      if (!r.ok) { notice('bad', r.data.error, r.data.problems); return; }
      S.dirty = false;
      S.notice = { kind: 'ok', text: ok, problems: [] };
      if (action === 'discard' && status === 'new') location.hash = kind === 'slide' ? '#/slides' : '#/products';
      else if (action === 'delete') location.hash = '#/slides';
      else route();
    }
    function drawBar() {
      var btn = function (cls, text, fn) { var b = h('button', { class: 'pt-btn ' + cls, type: 'button', text: text }); b.addEventListener('click', function () { run(b, fn); }); return b; };
      var words = S.dirty ? 'Changes not saved yet.' : deleted ? 'Deleted in the Drafts.' : status === 'live' ? 'Live: the same on the preview and the live site.'
        : status === 'draft' ? 'Draft: saved, not on the live site yet.' : status === 'new' ? 'New: saved as a Draft, not live yet.' : 'Not saved yet.';
      bar.replaceChildren(h('div', { class: 'pt-bar' }, h('div', { class: 'pt-bar-in' },
        h('p', { class: 'pt-sub', text: words }),
        !deleted && (S.dirty || isNew) ? btn('primary', 'Save draft', function () { return save(false); }) : null,
        !deleted && can('publish') && (S.dirty || isNew) ? btn('go', 'Save and publish', function () { return save(true); }) : null,
        !S.dirty && can('publish') && (status === 'draft' || status === 'new' || deleted) ? btn('go', deleted ? 'Publish deletion' : 'Publish', function () { return act('publish', 'Published. The live site updates in about a minute.'); }) : null,
        !S.dirty && (status === 'draft' || status === 'new' || deleted) ? btn('danger', deleted ? 'Bring it back' : 'Discard draft', function () {
          if (!confirm(status === 'new' ? 'Throw away this new item? It was never live.' : 'Throw away the Draft changes and go back to the live version?')) return;
          return act('discard', 'The Draft is thrown away.');
        }) : null,
        !S.dirty && kind === 'slide' && !isNew && !deleted ? btn('danger', 'Delete slide', function () {
          if (!confirm('Delete this slide? It stays on the live site until the deletion is published.')) return;
          return act('delete', 'The slide is deleted in the Drafts. Publish the deletion to remove it from the live site.');
        }) : null)));
    }
    drawBar();

    var links = [];
    if (link && !isNew) {
      links.push(h('a', { class: 'pt-btn small', href: S.config.previewUrl + link, target: '_blank', rel: 'noopener', text: 'See on preview' }));
      if (S.config.liveUrl && status !== 'new') links.push(h('a', { class: 'pt-btn small', href: S.config.liveUrl + link, target: '_blank', rel: 'noopener', text: 'See live' }));
    }
    var navKey = doc ? doc.nav : kind === 'slide' ? 'slides' : 'products';
    layout(navKey,
      doc && doc.nav === 'brands' ? h('div', { class: 'pt-filters' }, ['phoneBrands', 'accessoryBrands', 'accessoryCategories'].map(function (k) {
        return h('a', { class: 'pt-btn small' + (k === id ? ' primary' : ''), href: '#/doc/' + k, text: DOCS[k].title });
      })) : null,
      h('div', { class: 'pt-head' },
        h('div', null, h('div', { class: 'pt-row' }, titleEl, badge(status)), doc && doc.intro ? h('p', { class: 'pt-sub', text: doc.intro }) : null,
          id === 'site' ? h('p', { class: 'pt-sub', text: 'Right now there are ' + S.overview.products.filter(function (p) { return !p.sample && !p.retired; }).length + ' real Products and ' +
            S.overview.products.filter(function (p) { return p.sample; }).length + ' samples.' }) : null),
        links.length ? h('div', { class: 'pt-row' }, links) : null),
      deleted ? h('div', { class: 'pt-notice info', text: 'This slide is deleted in the Drafts. Publish the deletion to remove it from the live site, or bring it back.' }) : null,
      form, bar);
  }

  /* ---------- Accounts (Owner) ---------- */
  async function viewAccounts() {
    var list = (await need('accounts')).accounts;
    var f = { email: '', name: '', code: '', role: 'editor', password: '', again: '' };
    var out = h('div');
    var input = function (k, label, type, help) {
      var id = 'acc-' + k;
      var el = h('input', { class: 'pt-input', id: id, type: type || 'text', autocomplete: type === 'password' ? 'new-password' : 'off' });
      el.addEventListener('input', function () { f[k] = el.value; });
      return h('div', { class: 'pt-field' }, h('label', { for: id, text: label }), help ? h('p', { class: 'pt-help', text: help }) : null, el);
    };
    var role = h('select', { id: 'acc-role' }, [['editor', 'Editor: saves Drafts'], ['publisher', 'Publisher: also publishes'], ['owner', 'Owner: also manages accounts']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
    role.addEventListener('change', function () { f.role = role.value; });
    var make = h('button', { class: 'pt-btn primary', type: 'button', text: 'Make the account line' });
    make.addEventListener('click', async function () {
      if (!f.email || !f.code) { notice('bad', 'Fill in the email and the Editor code.'); return; }
      if (f.password !== f.again) { notice('bad', 'The two passwords are not the same.'); return; }
      make.disabled = true;
      var r = await api('hash', { body: { password: f.password } });
      make.disabled = false;
      if (!r.ok) { notice('bad', r.data.error); return; }
      var line = JSON.stringify({ email: f.email.trim().toLowerCase(), name: f.name.trim(), code: f.code.trim(), role: f.role, hash: r.data.hash });
      var code = h('div', { class: 'pt-code', text: line });
      out.replaceChildren(h('div', { class: 'pt-card' },
        h('h2', { text: 'Account line' }), code,
        h('div', { class: 'pt-row', style: 'margin:10px 0' }, h('button', { class: 'pt-btn small', type: 'button', text: 'Copy', onclick: function () { navigator.clipboard.writeText(line); } })),
        h('ol', null,
          h('li', { text: 'Open Vercel: the telestore-site project, Settings, Environment Variables, PORTAL_ACCOUNTS, Edit.' }),
          h('li', { text: 'To add someone, put a comma after the last } in the list and paste this line before the closing ]. To change a password, replace that person\'s line.' }),
          h('li', { text: 'Save, then redeploy the latest production deployment so the change takes effect.' }),
          h('li', { text: 'Give the person the password in person or by phone, not in a group chat.' }))));
    });
    layout('accounts',
      h('div', { class: 'pt-head' }, h('div', null, h('h1', { text: 'Accounts' }),
        h('p', { class: 'pt-sub', text: 'Accounts are kept in Vercel\'s secret settings (PORTAL_ACCOUNTS). Passwords are only kept scrambled; nobody can read them back.' }))),
      h('section', { class: 'pt-card' }, h('h2', { text: 'Who can sign in' }),
        h('div', { style: 'overflow-x:auto' }, h('table', { class: 'pt-table' },
          h('thead', null, h('tr', null, ['Code', 'Name', 'Email', 'Role'].map(function (t) { return h('th', { text: t }); }))),
          h('tbody', null, list.map(function (a) { return h('tr', null, h('td', { text: a.code }), h('td', { text: a.name }), h('td', { text: a.email }), h('td', { text: ROLE[a.role] })); })))),
        h('p', { class: 'pt-help', style: 'margin-top:10px', text: 'To remove someone, delete their line in PORTAL_ACCOUNTS and redeploy; they are signed out at once. Changing PORTAL_SECRET signs everyone out.' })),
      h('section', { class: 'pt-card' }, h('h2', { text: 'Add someone or set a new password' }),
        input('email', 'Email'), input('name', 'Name', 'text', 'Only kept in the secret settings, never on the public site or in GitHub.'),
        input('code', 'Editor code', 'text', 'Shown on their changes in GitHub instead of their name, for example E4. Use a new code for each person.'),
        h('div', { class: 'pt-field' }, h('label', { for: 'acc-role', text: 'Role' }), role),
        input('password', 'Password', 'password', 'At least 10 characters. A few random words work well.'), input('again', 'Password again', 'password'),
        make),
      out);
  }

  /* ---------- moving between screens ---------- */
  async function route() {
    if (!S.me) return;
    S.view++;   // a save that finishes after the person has moved on must not pull them back
    var parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    var a = parts[0], b = parts[1];
    try {
      if (!a) await viewHome();
      else if (a === 'products') await viewProducts();
      else if (a === 'product' && b) await viewEditor('product', b);
      else if (a === 'new' && (b === 'phone' || b === 'accessory' || b === 'slide')) await viewEditor(b, null);
      else if (a === 'slides') await viewSlides();
      else if (a === 'slide' && b) await viewEditor('slide', b);
      else if (a === 'doc' && b) await viewEditor('doc', b === 'brands' ? 'phoneBrands' : b);
      else if (a === 'launch' && can('launch')) await viewEditor('doc', 'site');
      else if (a === 'accounts' && can('accounts')) await viewAccounts();
      else location.hash = '#/';
    } catch (e) {
      if (!S.me) return;
      layout('', h('div', { class: 'pt-notice bad', text: e.message }), h('a', { class: 'pt-btn', href: '#/', text: 'Back to the overview' }));
    }
  }
  var shownHash = location.hash;
  window.addEventListener('hashchange', function () {
    if (S.dirty && !confirm('You have changes that are not saved. Leave without saving?')) { history.replaceState(null, '', shownHash); return; }
    S.dirty = false;
    shownHash = location.hash;
    route();
  });
  window.addEventListener('beforeunload', function (e) { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  async function start() {
    var r = await api('me');
    if (!r.ok) { showLogin(r.status === 401 ? '' : r.data.error); return; }
    S.me = r.data;
    var c = await api('config');
    S.config = c.ok ? c.data : {};
    shownHash = location.hash;
    route();
  }
  start();
})();
