/* Flyer carousel for the Home hero.
   Markup: [data-flyers] holding [data-fly-track] (the slides), [data-fly-prev], [data-fly-next],
   [data-fly-dots] and [data-fly-pause]. Swipe and scroll work natively (scroll-snap); this adds
   the buttons, dots, arrow keys and auto-advance. Auto-advance stops on hover or focus, while the
   tab is hidden, after the pause button, and never starts under reduced motion.
   The page template can re-render, so carousels are found again whenever the DOM changes. */
(function () {
  var DELAY = 6000;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function init(root) {
    if (root.__flyers) return;
    root.__flyers = true;
    var track = root.querySelector('[data-fly-track]');
    var slides = track ? Array.prototype.slice.call(track.children) : [];
    if (slides.length < 2) return;
    var dotsBox = root.querySelector('[data-fly-dots]');
    var pauseBtn = root.querySelector('[data-fly-pause]');
    var paused = reduce, hovered = false, timer = null;

    var dots = slides.map(function (s, i) {
      s.setAttribute('aria-label', (i + 1) + ' of ' + slides.length);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fly-dot';
      b.setAttribute('aria-label', 'Show flyer ' + (i + 1));
      b.addEventListener('click', function () { go(i); });
      if (dotsBox) dotsBox.appendChild(b);
      return b;
    });

    function current() { return Math.round(track.scrollLeft / track.clientWidth); }
    function go(i) {
      var n = (i + slides.length) % slides.length;
      track.scrollTo({ left: n * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
      mark(n);
    }
    function mark(i) {
      var c = typeof i === 'number' ? i : current();
      dots.forEach(function (d, i) { d.setAttribute('aria-current', i === c ? 'true' : 'false'); });
      slides.forEach(function (s, i) { s.setAttribute('aria-hidden', i === c ? 'false' : 'true'); });
    }
    function schedule() {
      clearTimeout(timer);
      if (paused || hovered || document.hidden) return;
      timer = setTimeout(function () { go(current() + 1); schedule(); }, DELAY);
    }
    function setPaused(p) {
      paused = p;
      if (pauseBtn) {
        pauseBtn.setAttribute('aria-pressed', p ? 'true' : 'false');
        pauseBtn.setAttribute('aria-label', p ? 'Play flyers' : 'Pause flyers');
        pauseBtn.classList.toggle('is-paused', p);
      }
      schedule();
    }

    var prev = root.querySelector('[data-fly-prev]');
    var next = root.querySelector('[data-fly-next]');
    if (prev) prev.addEventListener('click', function () { go(current() - 1); schedule(); });
    if (next) next.addEventListener('click', function () { go(current() + 1); schedule(); });
    if (pauseBtn) pauseBtn.addEventListener('click', function () { setPaused(!paused); });

    var t;
    track.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(function () { mark(); }, 60); }, { passive: true });
    root.addEventListener('mouseenter', function () { hovered = true; schedule(); });
    root.addEventListener('mouseleave', function () { hovered = false; schedule(); });
    root.addEventListener('focusin', function () { hovered = true; schedule(); });
    root.addEventListener('focusout', function () { hovered = false; schedule(); });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(current() - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); go(current() + 1); }
    });
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('resize', function () { go(current()); });

    mark();
    setPaused(paused);
  }

  function scan() { Array.prototype.forEach.call(document.querySelectorAll('[data-flyers]'), init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();
