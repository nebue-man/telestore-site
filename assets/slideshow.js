/* Home page Slideshow. Builds the slides in content/slides/ (window.TS.slides) into [data-slideshow].
   Crossfades every 6 s; pauses on hover, on focus inside, while the tab is hidden and after the
   pause button. Swipe, arrow keys (only while focus is inside), progress segments and arrows
   change slide. Only the active slide's video plays. Under reduced motion nothing animates and
   it starts paused. An ad (a slide with a product picture, `ad`) moves to the next ad behind the liquid
   edge of assets/liquid-drag.js and can be dragged; without WebGL2 ads crossfade like the rest.
   The page template can re-render, so the Slideshow is rebuilt if its content
   is removed. */
(function () {
  var DELAY = 6000;
  var CYCLE = 2400;          // ms between headline words on the first slide
  var SWIPE = 40;            // px
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SVG = 'http://www.w3.org/2000/svg';

  var ICONS = {
    buds: 'M7 6a3 3 0 0 1 3 3v6a2 2 0 0 1-4 0V9M17 6a3 3 0 0 0-3 3v6a2 2 0 0 0 4 0V9M5 9a2 2 0 0 1 2-3M19 9a2 2 0 0 0-2-3',
    watch: 'M9 2h6l1 4H8zM8 18h8l-1 4H9zM7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM12 9v3l2 1',
    charger: 'M7 3h10v11a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zM10 3V1M14 3V1M12 17v6M10 8l-1 3h3l-1 3',
    case: 'M8 2h8a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zM9 5h2v2H9z',
    phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
    cable: 'M6 3v5a6 6 0 0 0 12 0V3M4 3h4M16 3h4M12 14v7',
    battery: 'M4 7h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM22 11v2M11.5 9l-2.5 3h4l-2.5 3',
    chat: 'M4 20l1.4-4A8 8 0 1 1 8 18.6z',
    play: 'M8 5v14l11-7z',
    check: 'M5 12l5 5L20 7',
    truck: 'M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01',
    pin: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 12a2 2 0 1 0 0-.01',
    prev: 'M15 18l-6-6 6-6',
    next: 'M9 6l6 6-6 6'
  };
  // where the floating circles and chips sit on the first slide (percent of the visual box)
  var FLOAT_SPOTS = [
    { l: 14, t: 2, s: 116 }, { l: 64, t: 0, s: 100 }, { l: 37, t: 30, s: 136 },
    { l: 6, t: 58, s: 96 }, { l: 72, t: 53, s: 108 }
  ];
  var CHIP_SPOTS = [{ l: 36, t: 87 }, { l: 0, t: 40 }, { l: 62, t: 30 }];
  var CHIP_ICONS = ['check', 'truck', 'pin'];

  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function icon(name, size, opts) {
    opts = opts || {};
    var s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size);
    s.setAttribute('height', size);
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    var fill = opts.fill;
    s.setAttribute('fill', fill ? 'currentColor' : 'none');
    if (!fill) {
      s.setAttribute('stroke', 'currentColor');
      s.setAttribute('stroke-width', opts.stroke || 2);
      s.setAttribute('stroke-linecap', 'round');
      s.setAttribute('stroke-linejoin', 'round');
    }
    var p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', ICONS[name] || ICONS.phone);
    s.appendChild(p);
    return s;
  }
  function video(src, poster, eager) {
    var v = document.createElement('video');
    v.muted = true;                       // property, so mobile autoplay is allowed
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.setAttribute('loop', '');
    v.setAttribute('preload', eager ? 'metadata' : 'none');
    if (poster) v.poster = poster;
    v.src = src;
    return v;
  }
  function image(src, alt, eager) {
    var i = document.createElement('img');
    if (!eager) i.loading = 'lazy';
    i.decoding = 'async';
    i.alt = alt || '';
    i.src = src;
    return i;
  }

  function buildSide(side, eager) {
    var box = h('div', 'ss-visual');
    box.setAttribute('aria-hidden', side.type === 'image' && side.alt ? 'false' : 'true');
    if (side.type === 'illustration') {
      var orb = h('div', 'ss-orb');
      orb.appendChild(icon(side.name, 240, { stroke: 1 }));
      box.appendChild(orb);
    } else if (side.type === 'image' || side.type === 'video') {
      var f = h('div', 'ss-frame');
      f.appendChild(side.type === 'image' ? image(side.src, side.alt, eager) : video(side.src, side.poster, eager));
      box.appendChild(f);
    } else if (side.type === 'placeholder') {
      var ph = h('div', 'ss-frame ss-ph');
      if (side.play) { var pb = h('span', 'ss-play'); pb.appendChild(icon('play', 26, { fill: true })); ph.appendChild(pb); }
      ph.appendChild(h('strong', null, side.title));
      if (side.note) ph.appendChild(h('span', null, side.note));
      box.appendChild(ph);
    } else if (side.type === 'floating') {
      var fl = h('div', 'ss-float');
      (side.icons || []).forEach(function (name, i) {
        var spot = FLOAT_SPOTS[i % FLOAT_SPOTS.length];
        var c = h('span', 'ss-fi');
        c.style.cssText = 'left:' + spot.l + '%;top:' + spot.t + '%;width:' + spot.s + 'px;height:' + spot.s + 'px;animation-delay:' + (-i * 1.3) + 's';
        c.appendChild(icon(name, Math.round(spot.s * 0.46), { stroke: 1.5 }));
        fl.appendChild(c);
      });
      (side.chips || []).forEach(function (label, i) {
        var spot = CHIP_SPOTS[i % CHIP_SPOTS.length];
        var chip = h('span', 'ss-chip');
        chip.style.cssText = 'left:' + spot.l + '%;top:' + spot.t + '%;animation-delay:' + (-i * 2.1 - 0.6) + 's';
        chip.appendChild(icon(CHIP_ICONS[i % CHIP_ICONS.length], 16, { stroke: 2.4 }));
        chip.appendChild(document.createTextNode(label));
        fl.appendChild(chip);
      });
      box.appendChild(fl);
    }
    return box;
  }

  function buildButtons(list) {
    var ctas = h('div', 'ss-ctas');
    list.forEach(function (c) {
      var a = h('a', 'ss-btn ' + (c.style || 'light'));
      a.href = c.href;
      if (c.style === 'whatsapp') a.appendChild(icon('chat', 18, { stroke: 2.2 }));
      a.appendChild(h('span', null, c.label));
      ctas.appendChild(a);
    });
    return ctas;
  }
  function buildPill(d) {
    var pill = h('span', 'ss-pill');
    if (d.tagStyle) { pill.style.background = d.tagStyle.bg; pill.style.color = d.tagStyle.color; }
    if (d.tagIcon === 'dot') pill.appendChild(h('span', 'ss-dot'));
    if (d.tagIcon === 'play') pill.appendChild(icon('play', 12, { fill: true }));
    pill.appendChild(document.createTextNode(d.tag));
    return pill;
  }

  function isAd(d) { return !!(d.ad && d.ad.image && /^#[0-9a-f]{6}$/i.test(d.ad.color || '')); }
  function inkOf(d) { return d.ink === 'dark' ? '#0f1b2d' : '#ffffff'; }

  // an ad: a big title behind a product picture. The canvas draws both while it can; the title and
  // picture here are what search engines and screen readers get, and what shows without WebGL2.
  function buildAd(d, first) {
    var box = h('div', 'ss-ad');
    var title = h(first ? 'h1' : 'h2', 'ss-ad-title', d.title);
    title.style.setProperty('--mx', window.LiquidDrag ? window.LiquidDrag.measure(d.title) / 200 : Math.max(3.65, d.title.length * 0.6));
    box.appendChild(title);
    var img = image(d.ad.image, '', first);
    img.className = 'ss-ad-img';
    img.draggable = false;
    img.style.setProperty('--s', d.ad.scale || 1);
    box.appendChild(img);
    var say = h('div', 'ss-ad-say');
    if (d.tag) say.appendChild(buildPill(d));
    if (d.text) say.appendChild(h('p', 'ss-text', d.text));
    box.appendChild(say);
    if (d.ctas && d.ctas.length) box.appendChild(buildButtons(d.ctas));
    return box;
  }

  function buildSlide(d, i, n) {
    var first = i === 0;
    var slide = h('div', 'ss-slide ink-' + (d.ink === 'dark' ? 'dark' : 'light'));
    slide.setAttribute('role', 'group');
    slide.setAttribute('aria-roledescription', 'slide');
    slide.setAttribute('aria-label', (i + 1) + ' of ' + n);
    if (isAd(d)) {
      slide.classList.add('is-ad');
      slide.style.setProperty('--ad', d.ad.color);
      slide.appendChild(buildAd(d, first));
      return slide;
    }
    slide.style.background = d.background || '#0f1b2d';

    if (d.media && d.media.src) {
      var bg = h('div', 'ss-bg');
      var m = d.media.type === 'video' ? video(d.media.src, d.media.poster, first) : image(d.media.src, d.media.alt, first);
      m.className = 'ss-media';
      if (d.mediaOpacity != null) m.style.opacity = d.mediaOpacity;
      if (d.media.type !== 'video' && !d.media.alt) m.setAttribute('aria-hidden', 'true');
      bg.appendChild(m);
      slide.appendChild(bg);
    }

    var grid = h('div', 'ss-grid');
    var copy = h('div', 'ss-copy');
    if (d.tag) copy.appendChild(buildPill(d));
    var title = h(first ? 'h1' : 'h2', 'ss-title');
    if (d.titleCycle && d.titleCycle.length) {
      // screen readers get one stable sentence; the changing word is visual only
      title.appendChild(h('span', 'vh', d.title + ' ' + d.titleCycle[0] + '.'));
      var shown = h('span', null);
      shown.setAttribute('aria-hidden', 'true');
      shown.appendChild(document.createTextNode(d.title + ' '));
      // all words share one grid cell, so the space is always as wide as the longest and nothing jumps
      var word = h('span', 'ss-cycle');
      var words = d.titleCycle.map(function (w, k) {
        // the full stop rides with each word, so a short word has no gap before it
        var s = h('span', 'ss-cycle-word' + (k === 0 ? ' is-on' : ''));
        s.appendChild(h('span', 'ss-cycle-hl', w));
        s.appendChild(document.createTextNode('.'));
        word.appendChild(s);
        return s;
      });
      shown.appendChild(word);
      title.appendChild(shown);
      slide.__cycle = { words: words, i: 0 };
    } else {
      title.textContent = d.title;
    }
    copy.appendChild(title);
    if (d.text) copy.appendChild(h('p', 'ss-text', d.text));
    if (d.ctas && d.ctas.length) copy.appendChild(buildButtons(d.ctas));
    grid.appendChild(copy);
    if (d.side) grid.appendChild(buildSide(d.side, first));
    slide.appendChild(grid);

    if (d.badge) {
      var b = h('span', 'ss-badge');
      b.appendChild(h('b', null, d.badge.big));
      if (d.badge.small) b.appendChild(h('small', null, d.badge.small));
      slide.appendChild(b);
    }
    return slide;
  }

  function ctlButton(cls, label, iconName) {
    var b = h('button', 'ss-ctl ' + cls);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    if (iconName) b.appendChild(icon(iconName, 18, { stroke: 2.4 }));
    return b;
  }

  function init(root) {
    // the slides in content/slides/, showing today in Sri Lanka; a button href of 'whatsapp' is the store's chat
    var lib = window.TSLib, TS = window.TS || { slides: [] };
    var data = lib.slidesShowing(TS.slides, lib.colomboToday()).map(function (s) {
      return Object.assign({}, s, { ctas: (s.ctas || []).map(function (c) { return Object.assign({}, c, { href: lib.linkHref(c.href, TS.view.wa) }); }) });
    });
    if (root.__ss) root.__ss.destroy();
    root.textContent = '';
    // no slides (or none showing today): hide the panel instead of leaving an empty box
    root.hidden = !data.length;
    if (!data.length) return;
    root.tabIndex = -1;                   // lets focus park here when its slide goes away
    var ac = window.AbortController ? new AbortController() : null;
    var on = function (el, type, fn, opts) {
      opts = opts || {};
      if (ac) opts.signal = ac.signal;
      el.addEventListener(type, fn, opts);
    };
    root.style.setProperty('--ss-delay', DELAY + 'ms');

    var stage = h('div', 'ss-stage');
    var slides = data.map(function (d, i) { return buildSlide(d, i, data.length); });
    slides.forEach(function (s) { stage.appendChild(s); });
    root.appendChild(stage);

    var bar = h('div', 'ss-bar');
    var pauseBtn = ctlButton('ss-pause', 'Pause slideshow');
    var pl = icon('play', 16, { fill: true });
    pl.setAttribute('class', 'i-play');
    pauseBtn.appendChild(pl);
    var pz = document.createElementNS(SVG, 'svg');
    pz.setAttribute('viewBox', '0 0 24 24'); pz.setAttribute('width', 16); pz.setAttribute('height', 16);
    pz.setAttribute('fill', 'currentColor'); pz.setAttribute('aria-hidden', 'true'); pz.setAttribute('class', 'i-pause');
    pz.innerHTML = '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>';
    pauseBtn.appendChild(pz);
    var segBox = h('div', 'ss-segs');
    var segs = slides.map(function (s, i) {
      var b = h('button', 'ss-seg');
      b.type = 'button';
      b.setAttribute('aria-label', 'Go to slide ' + (i + 1));
      var tr = h('span', 'ss-track');
      tr.appendChild(h('span', 'ss-fill'));
      b.appendChild(tr);
      b.addEventListener('click', function () { show(i, i < idx ? -1 : 1); });
      segBox.appendChild(b);
      return b;
    });
    var arrows = h('div', 'ss-arrows');
    var prev = ctlButton('ss-prev', 'Previous slide', 'prev');
    var next = ctlButton('ss-next', 'Next slide', 'next');
    arrows.appendChild(prev);
    arrows.appendChild(next);
    bar.appendChild(pauseBtn);
    bar.appendChild(segBox);
    bar.appendChild(arrows);
    root.appendChild(bar);

    var idx = -1, paused = reduce, hovered = false, focused = false, held = false;
    var timer = null, cycleTimer = null, runningSince = null, remaining = DELAY;

    function shouldRun() { return !paused && !hovered && !focused && !held && !document.hidden; }
    function stopClock() {
      if (runningSince !== null) { remaining -= Date.now() - runningSince; runningSince = null; }
      clearTimeout(timer);
    }
    function sync() {
      stopClock();
      var run = shouldRun();
      root.classList.toggle('is-held', !run);
      if (run) {
        runningSince = Date.now();
        timer = setTimeout(function () { runningSince = null; show(idx + 1); }, Math.max(0, remaining));
      }
    }
    function resetClock() {
      stopClock();
      remaining = DELAY;
      var active = segs[idx];
      active.classList.remove('is-active');
      void active.offsetWidth;            // restart the fill animation
      active.classList.add('is-active');
      sync();
    }

    // videos play only on the active slide, and never while paused or under reduced motion
    function setVideos(slide, play) {
      Array.prototype.forEach.call(slide.querySelectorAll('video'), function (v) {
        if (play && !paused && !reduce) {
          v.muted = true;
          if (v.preload === 'none') v.preload = 'metadata';
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
        } else {
          v.pause();
        }
      });
    }
    function cycleWords(slide) {
      clearInterval(cycleTimer);
      var c = slide.__cycle;
      if (!c || reduce) return;
      cycleTimer = setInterval(function () {
        c.words[c.i].classList.remove('is-on');
        c.i = (c.i + 1) % c.words.length;
        c.words[c.i].classList.add('is-on');
      }, CYCLE);
    }

    /* the liquid edge between ads */
    var ads = data.map(function (d, i) { return isAd(d) ? i : -1; }).filter(function (i) { return i >= 0; });
    var liquid = null, place = {};
    // where the title and picture sit: beside the words on a wide screen, above them on a narrow one
    function setPlace() {
      var w = root.clientWidth;
      var p = w >= 1000 ? [0.16, 0.54, 0.8, 0.98] : w > 700 ? [0.135, 0.43, 0.8, 0.74] : [0.15, 0.43, 1, 1.15];
      place.titleY = p[0]; place.imageY = p[1]; place.titleSize = p[2]; place.imageSize = p[3];
      ['--ty', '--iy', '--ts', '--is'].forEach(function (k, n) { stage.style.setProperty(k, p[n]); });
      if (liquid) liquid.refresh();
    }
    setPlace();
    on(window, 'resize', setPlace);
    if (ads.length && window.LiquidDrag && !reduce) {
      var canvas = h('canvas', 'ss-canvas');
      canvas.setAttribute('aria-hidden', 'true');
      stage.insertBefore(canvas, stage.firstChild);
      liquid = window.LiquidDrag.create(canvas, ads.map(function (i) {
        return { title: data[i].title, image: data[i].ad.image, color: data[i].ad.color, scale: data[i].ad.scale, ink: inkOf(data[i]) };
      }), {
        place: place,
        neighbour: function (dir) { return slides.length > 1 ? ads.indexOf((idx + dir + slides.length) % slides.length) : -1; },
        canDrag: function () { return slides.length > 1 && ads.indexOf(idx) >= 0; },
        // a drag that passed the halfway point: the edge finishes on its own (moved), or it is a plain slide's turn
        onCommit: function (dir, moved) { show(idx + dir, dir, moved); },
        onHold: function (v) { held = v; sync(); },
        onMove: function (v) { stage.classList.toggle('is-moving', v); },
        onLive: function (v) { stage.classList.toggle('is-liquid', v); }
      });
      if (!liquid) canvas.remove();
    }
    // move the canvas along with the slides; between an ad and another kind of slide they crossfade
    function moveLiquid(from, to, dir) {
      var b = ads.indexOf(to);
      if (!liquid || b < 0) return;
      if (ads.indexOf(from) >= 0) liquid.go(b, dir); else liquid.rest(b);
    }

    function show(i, dir, moved) {
      var n = (i + slides.length) % slides.length;
      var old = slides[idx];
      // keep keyboard focus in the slideshow when the focused link's slide is hidden
      if (old && old !== slides[n] && old.contains(document.activeElement)) {
        root.focus({ preventScroll: true });
        focused = true;
      }
      var was = idx;
      idx = n;
      if (!moved) moveLiquid(was, n, dir || 1);
      slides.forEach(function (s, k) {
        var on = k === n;
        s.classList.toggle('is-active', on);
        s.setAttribute('aria-hidden', on ? 'false' : 'true');
        s.inert = !on;
        if (on) s.removeAttribute('inert'); else s.setAttribute('inert', '');
      });
      segs.forEach(function (b, k) {
        b.classList.toggle('is-done', k < n);
        b.classList.remove('is-active');
        if (k === n) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
      root.classList.toggle('ink-dark', slides[n].classList.contains('ink-dark'));
      if (old && old !== slides[n]) setVideos(old, false);
      setVideos(slides[n], true);
      cycleWords(slides[n]);
      resetClock();
    }
    function setPaused(p) {
      paused = p;
      pauseBtn.classList.toggle('is-paused', p);
      pauseBtn.setAttribute('aria-label', p ? 'Play slideshow' : 'Pause slideshow');
      setVideos(slides[idx], !p);
      if (p) sync(); else resetClock();
    }

    prev.addEventListener('click', function () { show(idx - 1, -1); });
    next.addEventListener('click', function () { show(idx + 1); });
    pauseBtn.addEventListener('click', function () { setPaused(!paused); });
    // hover holds it for a mouse only; a tap must not leave it stuck
    on(root, 'pointerenter', function (e) { if (e.pointerType === 'mouse') { hovered = true; sync(); } });
    on(root, 'pointerleave', function (e) { if (e.pointerType === 'mouse') { hovered = false; sync(); } });
    // keyboard focus holds the slideshow; a tap or click on a control does not
    on(root, 'focusin', function (e) {
      var kb = true;
      try { kb = e.target.matches(':focus-visible'); } catch (err) {}
      if (kb) { focused = true; sync(); }
    });
    on(root, 'focusout', function (e) {
      if (!root.contains(e.relatedTarget)) { focused = false; sync(); }
    });
    on(root, 'keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1, -1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); show(idx + 1); }
    });
    var x0 = null, y0 = null, startedOn = -1;
    on(stage, 'touchstart', function (e) {
      var t = e.changedTouches[0]; x0 = t.clientX; y0 = t.clientY; startedOn = idx;
    }, { passive: true });
    on(stage, 'touchend', function (e) {
      if (x0 === null) return;
      if (liquid && stage.classList.contains('is-liquid') && ads.indexOf(startedOn) >= 0) { x0 = y0 = null; return; }   // the drag has it
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      x0 = y0 = null;
      if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy)) show(idx + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    }, { passive: true });
    on(document, 'visibilitychange', sync);

    root.__ss = {
      destroy: function () {
        stopClock();
        clearInterval(cycleTimer);
        if (ac) ac.abort(); else document.removeEventListener('visibilitychange', sync);
        if (liquid) liquid.dispose();
        slides.forEach(function (s) { setVideos(s, false); });
        root.__ss = null;
      }
    };

    pauseBtn.classList.toggle('is-paused', paused);
    pauseBtn.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
    show(0);
  }

  function scan() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-slideshow]'), function (root) {
      if (!root.__ss || !root.querySelector('.ss-stage')) init(root);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();
