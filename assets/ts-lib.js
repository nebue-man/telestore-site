/* TeleStore shared rules: used by the pages in the browser (window.TSLib) and by the build
   script in Node (require). Plain functions with no page access, so both sides agree on prices
   and addresses. Tests: scripts/ts-lib.test.mjs */
(function (root) {
  'use strict';

  // 389000 -> 'Rs 389,000'
  function rupees(lkr) {
    return 'Rs ' + Math.round(lkr).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function isPrice(v) { return typeof v === 'number' && isFinite(v); }

  // the lowest known price of a Product, or null when it has none
  function lowestPrice(p) {
    var low = null;
    (p.prices || []).forEach(function (r) {
      if (isPrice(r.priceLkr) && (low === null || r.priceLkr < low)) low = r.priceLkr;
    });
    return low;
  }

  // what a card shows: 'Rs 4,500', 'From Rs 389,000' when the prices differ, 'Ask for price' when
  // there is none, and the [PRICE] placeholder for sample Products until launch day
  function priceLabel(p) {
    var low = lowestPrice(p);
    if (low === null) return p.sample ? '[PRICE]' : 'Ask for price';
    var differ = (p.prices || []).some(function (r) { return isPrice(r.priceLkr) && r.priceLkr !== low; });
    return (differ ? 'From ' : '') + rupees(low);
  }

  // the price of one choice ({ colour, storage, option }), or null when that choice has no price.
  // A row that leaves a field out applies to every value of it (a storage price for every colour);
  // the row that names the most of the choice wins.
  function priceFor(p, pick) {
    pick = pick || {};
    var best = null, bestScore = -1;
    (p.prices || []).forEach(function (r) {
      var score = 0, fits = ['colour', 'storage', 'option'].every(function (k) {
        if (!r[k]) return true;
        if (r[k] !== (pick[k] || '')) return false;
        score++;
        return true;
      });
      if (fits && score > bestScore) { best = r; bestScore = score; }
    });
    return best && isPrice(best.priceLkr) ? best.priceLkr : null;
  }

  // 'low' / 'high' sort cards ({ priceLkr, rank }) by price; 'featured' keeps the list order.
  // Cards without a price go last, ordered among themselves by rank (the samples' stand-in for a
  // price, in the same direction), and cards with neither keep their list order at the very end.
  function sortByPrice(list, how) {
    if (how !== 'low' && how !== 'high') return list.slice();
    var dir = how === 'low' ? 1 : -1;
    var num = function (v) { return typeof v === 'number' && isFinite(v); };
    var tier = function (x) { return num(x.priceLkr) ? 0 : (num(x.rank) ? 1 : 2); };
    return list.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) {
      var ta = tier(a.x), tb = tier(b.x);
      if (ta !== tb) return ta - tb;
      if (ta === 0 && a.x.priceLkr !== b.x.priceLkr) return (a.x.priceLkr - b.x.priceLkr) * dir;
      if (ta === 1 && a.x.rank !== b.x.rank) return (a.x.rank - b.x.rank) * dir;
      return a.i - b.i;
    }).map(function (r) { return r.x; });
  }

  function productHref(p) { return '/product/' + p.slug; }

  // 'iPhone 17 Pro' -> 'iphone-17-pro'
  function slugify(name) {
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  /* ---------- opening hours ----------
     Store details keep hours per day as { open: '09:00', close: '19:30' }, or null when closed. */
  var WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  var SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  function minutes(hhmm) { var p = String(hhmm).split(':'); return (+p[0]) * 60 + (+p[1] || 0); }

  // 1170 -> '7:30 PM'
  function clock(min) {
    var h = Math.floor(min / 60), m = min % 60, ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
  }

  function dayTime(d) { return d ? clock(minutes(d.open)) + ' – ' + clock(minutes(d.close)) : 'Closed'; }

  // days in a row with the same hours become one line, Monday first:
  // [{ days: 'Monday to Saturday', short: 'Mon–Sat', time: '9:00 AM – 7:30 PM' }, ...]
  function hoursLines(hours) {
    var lines = [];
    WEEK.forEach(function (day, i) {
      var time = dayTime(hours[day]);
      var last = lines[lines.length - 1];
      if (last && last.time === time) { last.to = i; return; }
      lines.push({ from: i, to: i, time: time });
    });
    return lines.map(function (l) {
      var name = function (i) { return WEEK[i].charAt(0).toUpperCase() + WEEK[i].slice(1); };
      var one = l.from === l.to;
      return {
        days: one ? name(l.from) : name(l.from) + ' to ' + name(l.to),
        short: one ? SHORT[l.from] : SHORT[l.from] + '–' + SHORT[l.to],
        time: l.time
      };
    });
  }

  // { 0: [600, 900], 1: [540, 1170], ... }: minutes after midnight, 0 = Sunday; closed days left out
  function hoursMinutes(hours) {
    var out = {};
    WEEK.forEach(function (day, i) {
      var d = hours[day];
      if (d) out[(i + 1) % 7] = [minutes(d.open), minutes(d.close)];
    });
    return out;
  }

  /* ---------- phone cards ----------
     Until a phone has photos, the pages draw it in CSS from its look: shape ('phone' or 'fold'),
     back (a CSS gradient), screen (one of SCREENS), tile (the card background), threeCameras and
     rank (a stand-in for the price when sorting samples). */
  var SCREENS = {
    blue: 'radial-gradient(ellipse 38% 9% at 50% 47%,#bfe2ff 0%,#4f9bff 40%,rgba(30,80,220,0) 100%),linear-gradient(135deg,rgba(0,0,0,0) 30%,rgba(90,160,255,.55) 42%,rgba(0,0,0,0) 54%),linear-gradient(170deg,#05124a 0%,#0d2fb0 45%,#09228a 70%,#040c33 100%)',
    pink: 'radial-gradient(ellipse 70% 40% at 30% 25%,#e2476f 0%,rgba(226,71,111,0) 70%),radial-gradient(ellipse 60% 45% at 70% 70%,#8a4fd6 0%,rgba(138,79,214,0) 70%),linear-gradient(160deg,#2a1630 0%,#3a2150 50%,#1b1230 100%)',
    teal: 'radial-gradient(ellipse 60% 45% at 30% 30%,#46d1c0 0%,rgba(70,209,192,0) 70%),radial-gradient(ellipse 60% 45% at 70% 70%,#2f6af5 0%,rgba(47,106,245,0) 70%),linear-gradient(160deg,#08202a 0%,#0c3350 100%)',
    gold: 'radial-gradient(ellipse 60% 45% at 35% 30%,#ffcf8a 0%,rgba(255,207,138,0) 70%),radial-gradient(ellipse 60% 45% at 70% 72%,#e2476f 0%,rgba(226,71,111,0) 70%),linear-gradient(160deg,#2a1a10 0%,#3a2418 100%)',
    night: 'radial-gradient(ellipse 38% 9% at 50% 47%,#bfe2ff 0%,#4f9bff 40%,rgba(30,80,220,0) 100%),linear-gradient(170deg,#05124a 0%,#0d2fb0 45%,#09228a 70%,#040c33 100%)',
    sky: 'radial-gradient(ellipse 60% 30% at 35% 30%,rgba(255,255,255,.85) 0%,rgba(255,255,255,0) 70%),linear-gradient(180deg,#3d8ad6 0%,#7ab7ea 60%,#cfe6f8 100%)'
  };
  var DEFAULT_LOOK = { shape: 'phone', threeCameras: false, back: 'linear-gradient(160deg,#d6e3f0 0%,#8fa9c6 100%)',
    screen: 'blue', tile: 'linear-gradient(180deg,#dbe9f5,#f6f9fc)', rank: null };

  // the first photo of a Product: its own photos first, then the first colour that has one
  function firstPhoto(p) {
    if ((p.photos || []).length) return p.photos[0];
    var c = (p.colours || []).find(function (x) { return (x.photos || []).length; });
    return c ? c.photos[0] : '';
  }

  // everything a phone card or a brand page's featured slide shows
  function phoneCard(p) {
    var look = Object.assign({}, DEFAULT_LOOK, p.look || {});
    var photo = firstPhoto(p);
    return {
      slug: p.slug, name: p.name, tagline: p.tagline || '', isNew: !!p.isNew,
      price: priceLabel(p), priceLkr: lowestPrice(p), rank: look.rank,
      photo: photo, isPhone: !photo && look.shape !== 'fold', isFold: !photo && look.shape === 'fold', isAcc: false,
      three: !!look.threeCameras, back: look.back, screen: SCREENS[look.screen] || SCREENS.blue, tile: look.tile,
      colors: (p.colours || []).map(function (c) { return c.hex; }),
      href: productHref(p)
    };
  }

  /* ---------- slides ---------- */

  // the slides to show on a day ('2026-12-14'): start and end dates are both included, and an
  // empty date means no limit on that side. ISO dates compare correctly as plain text.
  function slidesShowing(slides, today) {
    return slides.filter(function (s) {
      return (!s.startDate || s.startDate <= today) && (!s.endDate || today <= s.endDate);
    });
  }

  // today's date in Sri Lanka, as '2026-12-14'
  function colomboToday() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
  }

  // a button address in the content: 'whatsapp' means the store's WhatsApp chat
  function linkHref(href, wa) { return href === 'whatsapp' ? wa : href; }

  var lib = { sortByPrice: sortByPrice, SCREENS: SCREENS, firstPhoto: firstPhoto, phoneCard: phoneCard, slidesShowing: slidesShowing, colomboToday: colomboToday, linkHref: linkHref, rupees: rupees, lowestPrice: lowestPrice, priceLabel: priceLabel, priceFor: priceFor,
    productHref: productHref, slugify: slugify, clock: clock, hoursLines: hoursLines, hoursMinutes: hoursMinutes };
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.TSLib = lib;
})(this);
