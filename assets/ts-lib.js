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

  // whether every known price is the same
  function onePrice(p) {
    var low = lowestPrice(p);
    return low !== null && !(p.prices || []).some(function (r) { return isPrice(r.priceLkr) && r.priceLkr !== low; });
  }

  // what a card shows: 'Rs 4,500', 'From Rs 389,000' when the prices differ, 'Ask for price' when
  // there is none, and the [PRICE] placeholder for sample Products until launch day
  function priceLabel(p) {
    var low = lowestPrice(p);
    if (low === null) return p.sample ? '[PRICE]' : 'Ask for price';
    return (onePrice(p) ? '' : 'From ') + rupees(low);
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

  /* ---------- Special sale ----------
     An accessory on Special sale keeps its usual prices and has salePriceLkr beside them, so the
     old price comes back by itself after saleEndDate (the last day; empty means no end). */
  // the sale price that replaces a usual price today, or null when there is no sale
  function saleFor(p, usual, today) {
    if (p.kind !== 'accessory' || !isPrice(p.salePriceLkr) || usual === null || p.salePriceLkr >= usual) return null;
    return !p.saleEndDate || (today || colomboToday()) <= p.saleEndDate ? p.salePriceLkr : null;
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

  // line pictures for accessory Product cards without a photo: one path each, drawn on a 24px grid
  var ICONS = {
    charger: 'M7 3h10v11a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zM10 3V1M14 3V1M12 17v6M10 8l-1 3h3l-1 3',
    cable: 'M6 3v5a6 6 0 0 0 12 0V3M4 3h4M16 3h4M12 14v7',
    car: 'M9 2h6v4H9zM8 6h8l-1 9H9zM12 15v7M12.5 8.5l-1.5 2.5h2l-1.5 2.5',
    pad: 'M3 16a9 3.5 0 1 0 18 0a9 3.5 0 1 0-18 0zM8 8.5a5 5 0 0 1 8 0M10 11a2.5 2.5 0 0 1 4 0',
    buds: 'M7 6a3 3 0 0 1 3 3v6a2 2 0 0 1-4 0V9M17 6a3 3 0 0 0-3 3v6a2 2 0 0 0 4 0V9M5 9a2 2 0 0 1 2-3M19 9a2 2 0 0 0-2-3',
    speaker: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 14a4 4 0 1 0 8 0a4 4 0 1 0-8 0zM12 7h.01',
    headphones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v7H5a1 1 0 0 1-1-1zM20 14h-3v7h2a1 1 0 0 0 1-1z',
    wired: 'M4.5 5.5a2.5 2.5 0 0 1 5 0V9a2.5 2.5 0 0 1-5 0zM14.5 5.5a2.5 2.5 0 0 1 5 0V9a2.5 2.5 0 0 1-5 0zM7 11.5c0 4 5 4 5 7.5M17 11.5c0 4-5 4-5 7.5M12 19v3',
    case: 'M8 2h8a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zM9 5h2v2H9z',
    glass: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
    lens: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM6 8.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0zM6 15.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0zM14 8.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0zM16.5 15.5h.01',
    bank: 'M4 7h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM22 11v2M11.5 9l-2.5 3h4l-2.5 3',
    magnet: 'M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3zM6 7h4M14 7h4',
    watch: 'M9 2h6l1 4H8zM8 18h8l-1 4H9zM7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM12 9v3l2 1',
    band: 'M9.5 2h5v6h-5zM9.5 16h5v6h-5zM8.5 8h7a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM10.5 12h3',
    strap: 'M9 2h6v20H9zM9 6h6M12 10v.01M12 13v.01M12 16v.01'
  };

  /* ---------- Product card ----------
     Everything the tile for one Product shows, for phones and accessories alike (GLOSSARY.md:
     Product card, Default choice). ts holds the lookups: accessoryBrands, accessoryCategories,
     phoneBrands (window.TS in the browser). */
  // a swatch's name, or 'Colour 2' when the Editor left it out
  function colourLabel(c, i) { return c.name || 'Colour ' + (i + 1); }

  // the options an accessory is sold in (e.g. Type-C, Lightning), from its price rows; phones have none
  function optionsOf(p) {
    if (p.kind === 'phone') return [];
    var seen = [];
    (p.prices || []).forEach(function (r) { if (r.option && seen.indexOf(r.option) < 0) seen.push(r.option); });
    return seen;
  }

  // one choice of a Product: sel holds the picked index of each list ({ colour, storage, option });
  // left out, each is 0, which is the Default choice. Clamped to the lists the Product has.
  // today ('2026-12-14', left out: today in Sri Lanka) decides whether a Special sale is on.
  function choice(p, sel, today) {
    sel = sel || {};
    var at = function (list, i) { return Math.min(Math.max(0, i || 0), Math.max(0, list.length - 1)); };
    var colours = p.colours || [];
    var ci = at(colours, sel.colour), colour = colours[ci];
    // the photos the Product page opens with: the chosen colour's, else the Product's own
    var photos = colour && (colour.photos || []).length ? colour.photos : (p.photos || []);
    var storage = p.storage || [], si = at(storage, sel.storage);
    var options = optionsOf(p), oi = at(options, sel.option);
    // the price lookup uses the colour's real name; the Cart and WhatsApp say which swatch was picked
    var pick = { colour: colour && colour.name ? colour.name : '', storage: storage[si] || '', option: options[oi] || '' };
    // what the customer chose, for the Cart and WhatsApp: only the lists with more than one value
    // (a cable sold in one colour has no colour choice)
    var label = [colours.length > 1 ? colourLabel(colour, ci) : '', storage.length > 1 ? pick.storage : '',
      options.length > 1 ? pick.option : ''].filter(Boolean).join(' / ');
    var usual = priceFor(p, pick), sale = saleFor(p, usual, today);
    var exact = sale === null ? usual : sale;
    // a choice the shop has not priced says so; with no prices at all the usual wording is kept
    var price = exact !== null ? rupees(exact)
      : (lowestPrice(p) !== null && (pick.colour || pick.storage || pick.option) ? 'Ask for price' : priceLabel(p));
    return { colourIndex: ci, storageIndex: si, optionIndex: oi, colour: colour, options: options,
      pick: pick, label: label, priceLkr: exact, price: price,
      oldPrice: sale === null ? '' : rupees(usual), photos: photos, photo: photos[0] || '' };
  }

  function find(list, slug) { return (list || []).find(function (x) { return x.slug === slug; }) || null; }

  // the brand name a Product shows: its Phone brand's or Accessory brand's, else its slug
  function brandName(p, ts) {
    var b = find(p.kind === 'phone' ? ts.phoneBrands : ts.accessoryBrands, p.brand);
    return b ? b.name : p.brand;
  }

  // the Cart line for one choice (sel as in choice). The id carries the choice, so a card (the
  // Default choice) and an untouched Product page add the same line.
  function cartLine(p, sel, ts, today) {
    var c = choice(p, sel, today), phone = p.kind === 'phone';
    return {
      id: p.slug + (c.label ? '|' + c.label : ''),
      name: phone ? p.name : brandName(p, ts) + ' ' + p.name,
      detail: c.label || p.model || '',
      cat: phone ? 'phone' : 'accessory',
      priceLkr: c.priceLkr
    };
  }

  /* ---------- Stock status ----------
     What each Stock status (GLOSSARY.md) means to a customer: its name, and the words on the
     button that adds the Product to the Cart (addSay: the same for screen readers, with the
     Product's name). Out of stock has no button. */
  var STOCK = {
    'in-stock': { label: 'In stock', addLabel: 'Add to cart', addSay: 'Add {name} to cart' },
    'pre-order': { label: 'Pre-order', addLabel: 'Pre-order', addSay: 'Pre-order {name}' },
    'out-of-stock': { label: 'Out of stock', addLabel: '', addSay: '' }
  };
  function stockStatus(p) {
    var s = STOCK[p.stock] || STOCK['in-stock'];
    return { label: s.label, addLabel: s.addLabel, addSay: s.addSay, canAdd: !!s.addLabel, soldOut: !s.addLabel };
  }

  function productCard(p, ts, today) {
    var d = choice(p, {}, today), photo = d.photo;
    var phone = p.kind === 'phone', look = Object.assign({}, DEFAULT_LOOK, p.look || {});
    var stock = stockStatus(p), line = cartLine(p, {}, ts, today);
    var model = p.model || (p.sample && !phone ? '[MODEL]' : '');
    return {
      slug: p.slug, name: p.name, brand: p.brand, brandName: brandName(p, ts),
      category: phone ? '' : p.category, catName: phone ? '' : ((find(ts.accessoryCategories, p.category) || {}).name || ''),
      type: p.type || '', model: model,
      tagline: p.tagline || '', detail: phone ? p.tagline || '' : model, isNew: !!p.isNew, rank: look.rank,
      colors: (p.colours || []).map(function (c) { return c.hex; }),
      href: productHref(p),
      price: d.price, oldPrice: d.oldPrice, priceLkr: d.priceLkr, cart: line,
      canAdd: stock.canAdd, soldOut: stock.soldOut, addLabel: stock.addLabel,
      addSay: stock.addSay.replace('{name}', function () { return line.name; }),
      photo: photo,
      isPhone: phone && !photo && look.shape !== 'fold', isFold: phone && !photo && look.shape === 'fold', isIcon: !phone && !photo,
      icon: phone ? '' : (ICONS[p.icon] || ICONS.charger),
      three: !!look.threeCameras, back: look.back, screen: SCREENS[look.screen] || SCREENS.blue, tile: look.tile
    };
  }

  /* ---------- Highlights ----------
     The rows of accessories on the Home page (GLOSSARY.md: Highlight). The store picks them:
     salePriceLkr, hotSelling and isNew in content/products/. A row shows its first 4 in list
     order, New arrivals by newSince with the latest first, and an empty row is left out. */
  var ROW_SIZE = 4;
  function highlightRows(ts, today) {
    var all = (ts.products || []).filter(function (p) { return p.kind === 'accessory'; }).map(function (p) {
      return { p: p, card: productCard(p, ts, today) };
    });
    var row = function (key, title, list) {
      return { key: key, title: title, placeholder: false, cards: list.slice(0, ROW_SIZE).map(function (x) { return x.card; }) };
    };
    var sale = row('sale', 'Special sale', all.filter(function (x) { return x.card.oldPrice; }));
    // until launch day the empty row shows what a sale will look like
    if (!sale.cards.length && ts.site.showSamples) {
      sale.placeholder = true;
      for (var i = 0; i < ROW_SIZE; i++) sale.cards.push({ slug: 'sale-placeholder-' + (i + 1), icon: ICONS.charger });
    }
    var since = function (x) { return x.p.newSince || ''; };
    return [
      sale,
      row('hot', 'Hot selling', all.filter(function (x) { return x.p.hotSelling; })),
      row('new', 'New arrivals', all.filter(function (x) { return x.p.isNew; }).sort(function (a, b) {
        return since(a) === since(b) ? 0 : since(a) < since(b) ? 1 : -1;
      }))
    ].filter(function (r) { return r.cards.length; });
  }

  // the Product a saved Cart line is for (its id is slug|choice, see cartLine), if still listed
  function productOf(item, ts) { return find(ts.products, String(item.id).split('|')[0]); }

  // today's price for a saved Cart line ({ id, price }), so a Special sale that starts or ends is
  // followed. An accessory has one price for every choice whenever it can be on sale; anything else
  // keeps the price it was saved with.
  function cartPrice(item, ts, today) {
    if (!isPrice(item.price)) return { priceLkr: null, onSale: false };   // its choice had no price
    var p = productOf(item, ts);
    var usual = p && p.kind === 'accessory' && onePrice(p) ? lowestPrice(p) : null;
    var sale = usual === null ? null : saleFor(p, usual, today);
    if (sale !== null) return { priceLkr: sale, onSale: true };
    return { priceLkr: usual !== null ? usual : item.price, onSale: false };
  }

  // what the Cart says beside a saved line about today's Stock status: nothing when it is in stock,
  // or when its Product is no longer listed
  function cartStock(item, ts) {
    var p = productOf(item, ts);
    return p && p.stock !== 'in-stock' && STOCK[p.stock] ? STOCK[p.stock].label : '';
  }

  // the Cart as one WhatsApp message to the store
  function orderMessage(items, ts, today) {
    var lines = ['Hi TeleStore, I would like to order:'];
    items.forEach(function (it) {
      var now = cartPrice(it, ts, today), stock = cartStock(it, ts);
      lines.push('- ' + it.qty + ' x ' + it.name + (it.detail ? ' (' + it.detail + ')' : '') +
        (stock ? ', ' + stock.toLowerCase() : '') +
        (now.onSale ? ', special sale price ' + rupees(now.priceLkr) : ''));
    });
    lines.push('', 'Please send me the total bill.');
    return lines.join('\n');
  }

  /* ---------- Phone brand page ----------
     One page (PhoneBrand.dc.html) for every Phone brand with an address of its own: page in
     content/phone-brands.json. */
  // what that page shows for an address ('/samsung'): the Phone brand, its words (content/pages.json)
  // and the address of the menu link to light (its Department's)
  function phoneBrandPage(path, ts) {
    var at = String(path || '').toLowerCase().replace(/\/$/, '');
    var b = at && ts.phoneBrands.find(function (x) { return x.page === at; });
    if (!b) return null;
    var words = ts.pages[b.slug] || {};
    return {
      slug: b.slug, name: b.name, menuHref: b.slug === 'apple' ? '/iphone' : '/android',
      eyebrow: words.eyebrow || b.name + ' at TeleStore', lineupTitle: words.lineupTitle || 'Meet the ' + b.name + ' family.'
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

  var lib = { sortByPrice: sortByPrice, SCREENS: SCREENS, productCard: productCard, choice: choice, cartLine: cartLine, highlightRows: highlightRows, cartPrice: cartPrice, cartStock: cartStock, orderMessage: orderMessage, stockStatus: stockStatus, phoneBrandPage: phoneBrandPage, colourLabel: colourLabel, ICONS: ICONS, slidesShowing: slidesShowing, colomboToday: colomboToday, linkHref: linkHref, rupees: rupees, lowestPrice: lowestPrice, priceLabel: priceLabel, priceFor: priceFor,
    productHref: productHref, slugify: slugify, clock: clock, hoursLines: hoursLines, hoursMinutes: hoursMinutes };
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.TSLib = lib;
})(this);
