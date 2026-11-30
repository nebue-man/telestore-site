/* Animated content, site-wide: a plain-JS port of React Bits <AnimatedContent /> (GSAP + ScrollTrigger).
   Every page section and footer rises into place as it scrolls into view. Card grids animate each card
   in turn, and blocks that come into view together are staggered.

   How targets are found, inside the page template (<x-dc>):
   - each top-level <section> and each <footer>;
   - a grid (display:grid, or flex with wrap) animates its cards one by one;
   - a block that holds a grid is split into its children, so the heading and the cards move separately;
   - anything else animates as one block.
   Opt out with data-ac-skip on an element (it and everything inside are left alone).

   Settings below match the component's props. Under reduced motion nothing moves. */
(function () {
  var AC = {
    distance: 60,        // px the content travels into place
    direction: 'vertical', // 'vertical' or 'horizontal'
    reverse: false,      // true: comes in from above / the left
    duration: 0.8,       // seconds
    ease: 'power3.out',
    initialOpacity: 0,
    scale: 1,            // scale it starts from
    blur: 0,             // px of blur it starts from
    stagger: 0.08,       // seconds between blocks that enter together
    threshold: 0.1       // how far into the viewport the top must be before it animates
  };
  var SKIP = '[data-ac-skip], .c-hero';  // .c-hero already has its own entrance

  if (!window.gsap || !window.ScrollTrigger) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.registerPlugin(ScrollTrigger);

  var axis = AC.direction === 'horizontal' ? 'x' : 'y';
  var sign = AC.reverse ? -1 : 1;
  var seen = new WeakSet();       // every element ever handled
  var pending = new WeakSet();    // waiting to be revealed
  var start = 'top ' + (1 - AC.threshold) * 100 + '%';

  function from() {
    var v = { opacity: AC.initialOpacity, scale: AC.scale };
    v[axis] = AC.distance * sign;
    if (AC.blur > 0) v.filter = 'blur(' + AC.blur + 'px)';
    return v;
  }
  function settled(els) { gsap.set(els, { clearProps: 'transform,opacity,filter,visibility' }); }

  function isGrid(el) {
    if (el.children.length < 2) return false;
    var cs = getComputedStyle(el);
    return cs.display.indexOf('grid') >= 0 || (cs.display.indexOf('flex') >= 0 && cs.flexWrap !== 'nowrap');
  }
  function hasGrid(el) {
    var all = el.querySelectorAll('*:not(svg *)');
    for (var i = 0; i < all.length; i++) if (isGrid(all[i]) && all[i].children.length > 2) return true;
    return false;
  }
  function visible(el) { return el.getClientRects().length > 0; }

  // Turn a block into animation targets, in page order.
  function collect(el, out, depth) {
    if (el.matches(SKIP) || !visible(el)) return;
    if (depth > 0 && isGrid(el) && el.children.length > 2) {
      Array.prototype.forEach.call(el.children, function (c) { if (!c.matches(SKIP) && visible(c)) out.push(c); });
    } else if (depth < 5 && hasGrid(el)) {
      Array.prototype.forEach.call(el.children, function (c) { collect(c, out, depth + 1); });
    } else {
      out.push(el);
    }
  }

  function reveal(batch, animate) {
    var els = batch.filter(function (el) { return pending.has(el); });
    if (!els.length) return;
    els.forEach(function (el) { pending.delete(el); });
    if (!animate) { settled(els); return; }
    var to = { opacity: 1, scale: 1, duration: AC.duration, ease: AC.ease, stagger: AC.stagger, overwrite: true,
               onComplete: function () { settled(els); } };
    to[axis] = 0;
    if (AC.blur > 0) to.filter = 'blur(0px)';
    gsap.to(els, to);
  }

  function scan() {
    var host = document.querySelector('x-dc') || document.body;
    var roots = Array.prototype.filter.call(host.querySelectorAll('section, footer'), function (s) {
      return !s.parentElement.closest('section, footer') && !s.closest(SKIP);
    });
    var targets = [];
    roots.forEach(function (r) { collect(r, targets, 0); });
    var fresh = targets.filter(function (el) { return !seen.has(el); });
    if (!fresh.length) return;
    fresh.forEach(function (el) { seen.add(el); });
    // after the first pass, new content that is already on screen just appears
    var vh = window.innerHeight;
    var hidden = scanned ? fresh.filter(function (el) { return el.getBoundingClientRect().top > vh; }) : fresh;
    if (!hidden.length) return;
    hidden.forEach(function (el) { pending.add(el); waiting.push(el); });
    gsap.set(hidden, from());
    ScrollTrigger.batch(hidden, {
      start: start,
      onEnter: function (b) { reveal(b, true); },
      onEnterBack: function (b) { reveal(b, true); },
      onLeave: function (b) { reveal(b, false); }   // scrolled past before it ran (anchor links): just show it
    });
    scanned = true;
  }

  var scanned = false, t, waiting = [];
  // at the very bottom of the page, play whatever is on screen and still waiting (a short last block
  // can sit below the point where its trigger would fire)
  function atBottom() {
    if (window.innerHeight + window.scrollY < document.documentElement.scrollHeight - 4) return;
    waiting = waiting.filter(function (el) { return pending.has(el); });
    reveal(waiting.filter(function (el) { return el.getBoundingClientRect().top < window.innerHeight; }), true);
  }
  function boot() {
    scan();
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(scan, 120); })
      .observe(document.querySelector('x-dc') || document.body, { childList: true, subtree: true });
    // filters hide and show cards: re-measure so cards that move into view still animate
    new MutationObserver(function () { ScrollTrigger.refresh(); })
      .observe(document.querySelector('x-dc') || document.body, { attributes: true, attributeFilter: ['hidden'], subtree: true });
    window.addEventListener('load', function () { ScrollTrigger.refresh(); });
    window.addEventListener('scroll', atBottom, { passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
