/* Mobile PillNav: a plain-JS port of the parts of React Bits <PillNav /> this site uses
   (light theme, size sm, plain items, current page as a filled pill, no hover effect,
   collapse "auto", intro animation). Shown at 760px and below only (assets/pill-nav.css).

   Markup: <div class="pn-row" data-pill-nav data-active="/android"></div> inside the sticky
   header. data-active is the link to light; leave it empty to light none. data-dc-keep tells
   support.js to leave the row alone when the page re-renders (some pages re-render every few seconds).
   The intro plays on the first page of a visit only. The page template can re-render, so the
   nav is rebuilt if its content is removed. */
(function () {
  var ITEMS = [
    { label: 'Accessories', href: '/accessories' },
    { label: 'iPhone', href: '/iphone' },
    { label: 'Android', href: '/android' },
    { label: 'Contact', href: '/about' }
  ];
  var EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
  var INTRO_KEY = 'pn-intro-done';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var uid = 0;
  var live = [];                           // rows with a nav, so ones that leave the page get cleaned up

  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function introDue() {
    if (reduce) return false;
    try {
      if (sessionStorage.getItem(INTRO_KEY)) return false;
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch (e) { /* storage blocked: play it */ }
    return true;
  }
  function animate(el, frames, opts) {
    return el && el.animate ? el.animate(frames, opts) : null;
  }

  function init(row) {
    if (row.__pn) row.__pn.destroy();
    row.textContent = '';
    var active = row.getAttribute('data-active') || '';
    var activeItem = null;
    ITEMS.forEach(function (it) { if (it.href === active) activeItem = it; });
    var panelId = 'pn-panel-' + (++uid);
    var ac = window.AbortController ? new AbortController() : null;
    var on = function (el, type, fn) { el.addEventListener(type, fn, ac ? { signal: ac.signal } : false); };

    var nav = h('nav', 'pill-nav');
    nav.setAttribute('aria-label', 'Main');

    function link(it, cls) {
      var a = h('a', cls);
      a.href = it.href;
      // "page" when this is the page itself; "true" when it is the section (Samsung and Honor light Android)
      if (it === activeItem) a.setAttribute('aria-current', location.pathname === it.href ? 'page' : 'true');
      return a;
    }

    // expanded: one glass bar of pills
    var bar = h('div', 'pill-nav__bar pill-nav__surface');
    var list = h('ul', 'pill-nav__list');
    var slots = ITEMS.map(function (it) {
      var li = h('li', 'pill-nav__slot');
      var a = link(it, 'pill-nav__item');
      a.appendChild(h('span', 'pill-nav__face', it.label));
      li.appendChild(a);
      list.appendChild(li);
      return li;
    });
    bar.appendChild(list);
    bar.appendChild(h('span', 'pill-nav__rim'));

    // collapsed: a bar with the current page and a menu button, and a drop-down panel
    var head = h('div', 'pill-nav__head pill-nav__surface');
    head.appendChild(h('span', 'pill-nav__here', activeItem ? activeItem.label : 'Menu'));
    var toggle = h('button', 'pill-nav__toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', panelId);
    toggle.setAttribute('aria-label', 'Open menu');
    var burger = h('span', 'pill-nav__burger');
    burger.setAttribute('aria-hidden', 'true');
    burger.appendChild(h('span', 'pill-nav__line pill-nav__line--top'));
    burger.appendChild(h('span', 'pill-nav__line pill-nav__line--bottom'));
    toggle.appendChild(burger);
    head.appendChild(toggle);
    head.appendChild(h('span', 'pill-nav__rim'));

    var panel = h('div', 'pill-nav__panel pill-nav__surface');
    panel.id = panelId;
    panel.hidden = true;
    var menu = h('ul', 'pill-nav__menu');
    ITEMS.forEach(function (it) {
      var li = h('li');
      li.appendChild(link(it, 'pill-nav__row')).appendChild(document.createTextNode(it.label));
      menu.appendChild(li);
    });
    panel.appendChild(menu);
    panel.appendChild(h('span', 'pill-nav__rim'));

    // invisible copy of the pills, to know whether they fit
    var measure = h('div', 'pill-nav__measure');
    measure.setAttribute('aria-hidden', 'true');
    var mlist = h('div', 'pill-nav__list');
    ITEMS.forEach(function (it) { mlist.appendChild(h('span', 'pill-nav__item pill-nav__item--measure', it.label)); });
    measure.appendChild(mlist);

    nav.appendChild(bar);
    nav.appendChild(head);
    nav.appendChild(panel);
    nav.appendChild(measure);
    row.appendChild(nav);

    var collapsed = null, open = false, running = [];

    function stopRunning() { running.forEach(function (a) { a.onfinish = null; a.cancel(); }); running = []; }

    function setCollapsed(c) {
      if (c === collapsed) return;
      collapsed = c;
      nav.toggleAttribute('data-collapsed', c);
      bar.hidden = c;
      head.hidden = !c;
      if (!c) setOpen(false, true);
    }
    function evaluate() {
      if (!row.offsetParent && getComputedStyle(row).display === 'none') return;   // desktop
      var cs = getComputedStyle(row);
      var avail = row.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var pad = parseFloat(getComputedStyle(nav).getPropertyValue('--pn-pad')) || 3;
      var need = mlist.offsetWidth + pad * 2;
      setCollapsed(need > avail + 0.5);
    }

    function setOpen(next, instant) {
      if (next === open) return;
      open = next;
      nav.toggleAttribute('data-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      stopRunning();
      if (open) {
        panel.hidden = false;
        if (reduce || instant) return;
        var w = panel.offsetWidth, ht = panel.offsetHeight, hh = head.offsetHeight;
        var start = 'inset(0px 0px ' + Math.max(0, ht - hh) + 'px ' + Math.max(0, w - hh) + 'px round ' + hh / 2 + 'px)';
        running.push(animate(panel, [{ clipPath: start }, { clipPath: 'inset(0px 0px 0px 0px round 22px)' }], { duration: 520, easing: EASE_OUT }));
        Array.prototype.forEach.call(menu.children, function (li, i) {
          running.push(animate(li, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: 80 + i * 40, easing: EASE_OUT, fill: 'backwards' }));
        });
        running = running.filter(Boolean);
      } else {
        if (reduce || instant || panel.hidden) { panel.hidden = true; return; }
        var w2 = panel.offsetWidth, ht2 = panel.offsetHeight, hh2 = head.offsetHeight;
        var end = 'inset(0px 0px ' + Math.max(0, ht2 - hh2) + 'px ' + Math.max(0, w2 - hh2) + 'px round ' + hh2 / 2 + 'px)';
        var morph = animate(panel, [{ clipPath: 'inset(0px 0px 0px 0px round 22px)' }, { clipPath: end }], { duration: 340, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' });
        if (!morph) { panel.hidden = true; return; }
        morph.onfinish = function () { panel.hidden = true; morph.cancel(); };
        running.push(morph);
      }
    }

    on(toggle, 'click', function () { setOpen(!open); });
    on(menu, 'click', function (e) { if (e.target.closest('a')) setOpen(false, true); });
    on(document, 'pointerdown', function (e) { if (open && !nav.contains(e.target)) setOpen(false); });
    on(document, 'keydown', function (e) {
      if (open && e.key === 'Escape') { setOpen(false); toggle.focus(); }
    });
    var ro = window.ResizeObserver ? new ResizeObserver(evaluate) : null;
    if (ro) { ro.observe(row); ro.observe(mlist); } else on(window, 'resize', evaluate);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(evaluate).catch(function () {});

    evaluate();
    if (collapsed === null) setCollapsed(false);

    // intro: the bar unrolls and the pills slide in (first page of a visit only)
    if (getComputedStyle(row).display !== 'none' && introDue()) {
      var target = collapsed ? head : bar;
      var bw = target.offsetWidth, bh = target.offsetHeight;
      animate(target, [
        { clipPath: 'inset(0px ' + Math.max(0, bw - bh) + 'px 0px 0px round ' + bh / 2 + 'px)', opacity: 0.4 },
        { clipPath: 'inset(0px 0px 0px 0px round ' + bh / 2 + 'px)', opacity: 1 }
      ], { duration: 760, delay: 90, easing: EASE_OUT, fill: 'backwards' });
      if (!collapsed) slots.forEach(function (s, i) {
        animate(s, [{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 200 + i * 50, easing: EASE_OUT, fill: 'backwards' });
      });
    }

    row.__pn = {
      destroy: function () {
        stopRunning();
        if (ro) ro.disconnect();
        if (ac) ac.abort();
        row.__pn = null;
        live = live.filter(function (r) { return r !== row; });
      }
    };
    live.push(row);
  }

  function scan() {
    live.slice().forEach(function (r) { if (!r.isConnected && r.__pn) r.__pn.destroy(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pill-nav]'), function (row) {
      if (!row.__pn || !row.querySelector('.pill-nav')) init(row);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();
