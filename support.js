/*
 * TeleStore local preview runtime.
 * A small stand-in for the design canvas runtime: renders the <x-dc> template of each
 * page with the values returned by its Component's renderVals(), supporting
 * {{ path }} holes, <sc-for list as>, <sc-if value>, <sc-product-card value>, onClick/onChange handlers,
 * setState and componentDidMount / componentWillUnmount. Every template can also read the shared
 * content as {{ site.* }} (window.TS, from assets/content.js).
 */
(function () {
  'use strict';

  class DCLogic {
    constructor(props) {
      this.props = props || {};
      this.state = {};
    }
    setState(patch) {
      const next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
      this.state = Object.assign({}, this.state, next || {});
      if (this.__schedule) this.__schedule();
    }
    renderVals() { return {}; }
  }
  window.DCLogic = DCLogic;

  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  const ONLY_HOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function lookup(expr, scopes) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
    const parts = expr.split('.');
    let cur;
    let found = false;
    for (let i = scopes.length - 1; i >= 0; i--) {
      const s = scopes[i];
      if (s && Object.prototype.hasOwnProperty.call(s, parts[0])) { cur = s[parts[0]]; found = true; break; }
    }
    if (!found) return undefined;
    for (let i = 1; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function interp(str, scopes) {
    return str.replace(HOLE, (_, e) => {
      const v = lookup(e, scopes);
      return v == null || v === false ? '' : String(v);
    });
  }

  const EVENT_MAP = { onclick: 'click', onchange: 'change', oninput: 'input', onsubmit: 'submit', onmouseenter: 'mouseenter', onmouseleave: 'mouseleave', onkeydown: 'keydown', onfocus: 'focus', onblur: 'blur' };

  // The Product card (GLOSSARY.md), the same in every list: <sc-product-card value="{{ p }}">, where
  // p is a card from assets/ts-lib.js productCard. Its styles are in assets/product-card.css.
  const PRODUCT_CARD = [
    '<article class="pc">',
    '<div class="pc-art" aria-hidden="true">',
    '<sc-if value="{{ p.photo }}"><img src="{{ p.photo }}" alt="" loading="lazy"></sc-if>',
    '<sc-if value="{{ p.isIcon }}"><svg viewBox="0 0 24 24" fill="none" stroke="#2f6aa8" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="{{ p.icon }}"></path></svg></sc-if>',
    '<sc-if value="{{ p.isPhone }}"><span class="pc-drawn"><span style="position: absolute; left: 70px; top: 60px; width: 112px; height: 240px; border-radius: 26px; background: {{ p.back }}; box-shadow: inset 0 0 0 2px rgba(255,255,255,.35), 0 20px 34px rgba(15,40,80,.2); transform: rotate(-6deg)"><span style="position: absolute; left: 10px; top: 10px; width: 56px; height: 56px; border-radius: 16px; background: rgba(255,255,255,.18)"><span class="lens" style="left: 6px; top: 6px; width: 20px; height: 20px"></span><span class="lens" style="left: 6px; top: 30px; width: 20px; height: 20px"></span></span></span><span style="position: absolute; left: 170px; top: 44px; width: 126px; height: 262px; border-radius: 28px; background: #0b1019; padding: 6px; box-shadow: 0 20px 34px rgba(15,40,80,.22); transform: rotate(5deg)"><span class="big-screen" style="border-radius: 22px; background: {{ p.screen }}"></span></span></span></sc-if>',
    '<sc-if value="{{ p.isFold }}"><span class="pc-drawn"><span style="position: absolute; left: 40px; top: 70px; width: 100px; height: 230px; border-radius: 22px; background: {{ p.back }}; box-shadow: inset 0 0 0 2px rgba(255,255,255,.35), 0 20px 34px rgba(15,40,80,.2); transform: rotate(-5deg)"><span style="position: absolute; left: 10px; top: 10px; width: 30px; height: 56px; border-radius: 12px; background: rgba(255,255,255,.18)"><span class="lens" style="left: 5px; top: 5px; width: 20px; height: 20px"></span><span class="lens" style="left: 5px; top: 30px; width: 20px; height: 20px"></span></span></span><span style="position: absolute; left: 130px; top: 54px; width: 200px; height: 250px; border-radius: 24px; background: #0b1019; padding: 6px; box-shadow: 0 20px 34px rgba(15,40,80,.22)"><span class="big-screen" style="border-radius: 18px; background: {{ p.screen }}"></span><span style="position: absolute; left: 50%; top: 6px; bottom: 6px; width: 1px; background: rgba(255,255,255,.14)"></span></span></span></sc-if>',
    '</div>',
    '<p class="pc-meta"><span class="pc-brand">{{ p.brandName }}</span><span class="pc-type">{{ p.type }}</span></p>',
    '<h3 class="pc-name" aria-level="{{ p.level }}"><a class="pc-link" href="{{ p.href }}">{{ p.name }}</a></h3>',
    '<p class="pc-detail">{{ p.detail }}</p>',
    '<div class="pc-row"><span class="pc-price">{{ p.price }}<sc-if value="{{ p.oldPrice }}"> <span class="was"><span class="was-say">Old price </span><s>{{ p.oldPrice }}</s></span></sc-if></span><span class="pc-warranty">Warranty</span></div>',
    '<sc-if value="{{ p.canAdd }}"><button type="button" class="pc-add" data-cart-add data-id="{{ p.cart.id }}" data-name="{{ p.cart.name }}" data-detail="{{ p.cart.detail }}" data-cat="{{ p.cart.cat }}" data-price="{{ p.cart.priceLkr }}" aria-label="{{ p.addSay }}"><span class="add-idle"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l-1 13H7zM9 7V6a3 3 0 0 1 6 0v1"></path></svg>{{ p.addLabel }}</span><span class="add-done"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg>Added</span></button></sc-if>',
    '<sc-if value="{{ p.soldOut }}"><p class="pc-out">Out of stock</p></sc-if>',
    '</article>'
  ].join('');
  let cardTpl;
  function cardTemplate() {
    if (!cardTpl) { cardTpl = document.createElement('template'); cardTpl.innerHTML = PRODUCT_CARD; }
    return cardTpl.content.childNodes;
  }

  // Build a fresh (detached) DOM subtree from template nodes.
  function build(nodes, scopes, out) {
    for (const n of nodes) {
      if (n.nodeType === 3) {
        out.push(document.createTextNode(n.nodeValue.indexOf('{{') >= 0 ? interp(n.nodeValue, scopes) : n.nodeValue));
        continue;
      }
      if (n.nodeType !== 1) continue;
      const tag = n.localName;
      if (tag === 'sc-for') {
        const list = lookup(n.getAttribute('list').replace(HOLE, '$1'), scopes) || [];
        const as = n.getAttribute('as') || 'item';
        Array.from(list).forEach((item, i) => {
          const sc = {}; sc[as] = item; sc[as + 'Index'] = i;
          build(n.childNodes, scopes.concat([sc]), out);
        });
        continue;
      }
      if (tag === 'sc-if') {
        if (lookup(n.getAttribute('value').replace(HOLE, '$1'), scopes)) build(n.childNodes, scopes, out);
        continue;
      }
      if (tag === 'sc-product-card') {
        build(cardTemplate(), [{ p: lookup(n.getAttribute('value').replace(HOLE, '$1'), scopes) }], out);
        continue;
      }
      const el = n.namespaceURI && n.namespaceURI !== 'http://www.w3.org/1999/xhtml'
        ? document.createElementNS(n.namespaceURI, n.tagName)
        : document.createElement(tag);
      el.__h = {};
      let valueProp;
      for (const a of Array.from(n.attributes)) {
        const name = a.name;
        if (name.indexOf('hint-') === 0) continue;
        const ev = EVENT_MAP[name.toLowerCase()];
        if (ev) {
          const m = a.value.match(ONLY_HOLE);
          const fn = m ? lookup(m[1], scopes) : null;
          if (typeof fn === 'function') el.__h[ev] = fn;
          continue;
        }
        let v = a.value;
        if (v.indexOf('{{') >= 0) {
          const m = v.match(ONLY_HOLE);
          if (m) {
            const raw = lookup(m[1], scopes);
            if (raw == null || raw === false) continue;
            v = raw === true ? '' : String(raw);
          } else {
            v = interp(v, scopes);
          }
        }
        if (name === 'value' && (tag === 'select' || tag === 'input' || tag === 'textarea')) valueProp = v;
        try { el.setAttribute(name, v); } catch (e) { /* invalid attribute name */ }
      }
      const kids = [];
      build((tag === 'template' ? n.content : n).childNodes, scopes, kids);
      for (const k of kids) el.appendChild(k);
      if (valueProp !== undefined) el.__value = valueProp;
      out.push(el);
    }
    return out;
  }

  function dispatcher(e) {
    const h = e.currentTarget.__h && e.currentTarget.__h[e.type];
    if (h) h(e);
  }

  function syncHandlers(live, fresh) {
    const was = live.__h || {};
    const now = fresh.__h || {};
    for (const ev of Object.keys(now)) if (!was[ev]) live.addEventListener(ev, dispatcher);
    for (const ev of Object.keys(was)) if (!now[ev]) live.removeEventListener(ev, dispatcher);
    live.__h = now;
  }

  function adopt(fresh) {
    // first insertion of a freshly built element: wire its listeners recursively
    if (fresh.nodeType !== 1) return fresh;
    const h = fresh.__h || {};
    fresh.__h = {};
    syncHandlers(fresh, { __h: h });
    if (fresh.__value !== undefined) fresh.value = fresh.__value;
    for (const c of Array.from(fresh.childNodes)) adopt(c);
    return fresh;
  }

  // Patch a live element's children to match freshly built nodes, keeping element identity
  // where tags line up so CSS transitions and focus survive re-renders.
  function morphChildren(parent, freshList) {
    const live = Array.from(parent.childNodes);
    let i = 0;
    for (; i < freshList.length; i++) {
      const f = freshList[i];
      const l = live[i];
      if (!l) { parent.appendChild(adopt(f)); continue; }
      if (l.nodeType !== f.nodeType || (f.nodeType === 1 && (l.namespaceURI !== f.namespaceURI || l.tagName !== f.tagName))) {
        parent.replaceChild(adopt(f), l);
        continue;
      }
      if (f.nodeType === 3) {
        if (l.nodeValue !== f.nodeValue) l.nodeValue = f.nodeValue;
        continue;
      }
      if (f.nodeType !== 1) continue;
      // data-dc-keep: a script owns this element's content and state; re-renders leave it alone
      if (f.hasAttribute('data-dc-keep')) continue;
      for (const a of Array.from(l.attributes)) if (!f.hasAttribute(a.name)) l.removeAttribute(a.name);
      for (const a of Array.from(f.attributes)) if (l.getAttribute(a.name) !== a.value) l.setAttribute(a.name, a.value);
      syncHandlers(l, f);
      morphChildren(l, Array.from(f.childNodes));
      if (f.__value !== undefined && l.value !== f.__value) l.value = f.__value;
    }
    for (; i < live.length; i++) parent.removeChild(live[i]);
  }

  function boot() {
    const host = document.querySelector('x-dc');
    if (!host) return;

    let tpl = host.querySelector('template[data-dc]');
    if (!tpl) {
      tpl = document.createElement('template');
      tpl.innerHTML = host.innerHTML;
    }
    host.innerHTML = '';

    // <helmet>: move fonts and styles into <head>
    const helmet = tpl.content.querySelector('helmet');
    if (helmet) {
      for (const node of Array.from(helmet.children)) document.head.appendChild(document.importNode(node, true));
      helmet.remove();
    }
    host.style.display = 'block';

    const scriptEl = document.querySelector('script[data-dc-script]');
    let defaults = {};
    try {
      const declared = JSON.parse(scriptEl.getAttribute('data-props') || '{}');
      for (const k of Object.keys(declared)) {
        if (k.charAt(0) === '$') continue;
        if (declared[k] && Object.prototype.hasOwnProperty.call(declared[k], 'default')) defaults[k] = declared[k].default;
      }
    } catch (e) { /* no props */ }

    const Component = new Function('DCLogic', scriptEl.textContent + '\n;return Component;')(DCLogic);
    const comp = new Component(defaults);
    if (!comp.state) comp.state = {};

    let queued = false;
    function render() {
      queued = false;
      const vals = comp.renderVals() || {};
      // `site` is the shared content (assets/content.js), so any template can use {{ site.view.wa }}
      const fresh = build(tpl.content.childNodes, [{ site: window.TS || {} }, vals], []);
      morphChildren(host, fresh);
    }
    comp.__schedule = function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(render);
    };

    render();
    if (typeof comp.componentDidMount === 'function') comp.componentDidMount();
    window.addEventListener('pagehide', function () {
      if (typeof comp.componentWillUnmount === 'function') comp.componentWillUnmount();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
