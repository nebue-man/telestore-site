/* TeleStore accessory list: the one place every accessory lives.
   Read by the Accessories page, the five category pages (Category.dc.html), the Brands page
   (Brands.dc.html) and the Home "Everything your phone needs" grid.

   To add a product: copy a line in PRODUCTS and give it
     id        unique, lower-case with dashes (it is also the cart id)
     cat       an Accessory category slug from CATEGORIES
     brand     an Accessory brand slug from BRANDS
     type      one of that category's types, written exactly as in CATEGORIES
     name      the product name, without the brand (the cart shows "<Brand> <name>")
     model     the model, or '[MODEL]' until it is known
     priceLkr  the price in rupees as a plain number (4500), or null to show [PRICE]
     icon      a key of ICONS (the line picture on the card)
     home      true to also show it on the Home page (about 8 there)
   To add a brand logo: put the file in assets/brands/<slug>.svg (or .png) and set that brand's
   logo to '/assets/brands/<slug>.svg'. Until then the brand name is shown as text. */
(function () {
  'use strict';

  // Accessory warranty period, e.g. '6-month'. Empty until the store confirms it: the tags then
  // read "Accessory warranty". Set it to show "[period] warranty" everywhere at once.
  var WARRANTY_PERIOD = '';

  var CATEGORIES = [
    { slug: 'chargers-cables', name: 'Chargers & Cables', art: '/assets/icons/categories/chargers-cables.svg',
      gradient: 'linear-gradient(120deg,#e7f5ff 0%,#d0ebff 55%,#e5dbff 100%)',
      description: 'Fast wall chargers, tough cables, car chargers and wireless pads for iPhone and Android.',
      types: ['Wall chargers', 'Cables', 'Car chargers', 'Wireless chargers'] },
    { slug: 'earbuds-audio', name: 'Earbuds & Audio', art: '/assets/icons/categories/earbuds-audio.svg',
      gradient: 'linear-gradient(120deg,#fff4e6 0%,#ffe8cc 50%,#ffdeeb 100%)',
      description: 'Wireless earbuds, Bluetooth speakers, headphones and wired earphones.',
      types: ['Earbuds', 'Speakers', 'Headphones', 'Wired'] },
    { slug: 'cases-protection', name: 'Cases & Protection', art: '/assets/icons/categories/cases-protection.svg',
      gradient: 'linear-gradient(120deg,#e6fcf5 0%,#c3fae8 50%,#d0ebff 100%)',
      description: 'Cases, tempered glass screen guards and camera protectors for every popular model.',
      types: ['Cases', 'Screen guards', 'Camera protectors'] },
    { slug: 'power-banks', name: 'Power Banks', art: '/assets/icons/categories/power-banks.svg',
      gradient: 'linear-gradient(120deg,#f8f9fa 0%,#e9ecef 45%,#d3f9d8 100%)',
      description: 'Pocket power banks, high-capacity packs and magnetic chargers to keep you going all day.',
      types: ['Pocket size', 'High capacity', 'Magnetic'] },
    { slug: 'smart-watches', name: 'Smart Watches', art: '/assets/icons/categories/smart-watches.svg',
      gradient: 'linear-gradient(120deg,#edf2ff 0%,#dbe4ff 50%,#ffe3e3 100%)',
      description: 'Smart watches, fitness bands, straps and chargers for your wrist.',
      types: ['Smart watches', 'Fitness bands', 'Straps & chargers'] }
  ];

  // colours: the brand's real Brand colours from its logo and own site, main colour first. The
  // Brands page hero shows the first behind the text and the second (if any) as a slanted block
  // behind the logo. text: 'white' or 'dark', whichever is readable on the first colour.
  // The hero also shows the logo large and faint as a watermark, cut from the logo's shape; a logo
  // whose mark is a dark shape inside a coloured badge (Baseus) sets watermark: 'luminance' so the
  // shape shows through the badge instead of the badge filling in solid.
  var BRANDS = [
    { slug: 'apple',   name: 'Apple',   colours: ['#1d1d1f'],            text: 'white', logo: '/assets/brands/apple.svg' },
    { slug: 'samsung', name: 'Samsung', colours: ['#1428a0'],            text: 'white', logo: '/assets/brands/samsung.svg' },
    { slug: 'anker',   name: 'Anker',   colours: ['#00a7e1'],            text: 'dark',  logo: '/assets/brands/anker.svg' },
    { slug: 'baseus',  name: 'Baseus',  colours: ['#ffe602', '#282828'], text: 'dark',  logo: '/assets/brands/baseus.png', watermark: 'luminance' },
    { slug: 'ugreen',  name: 'UGREEN',  colours: ['#007934', '#000000'], text: 'white', logo: '/assets/brands/ugreen.png' },
    { slug: 'jbl',     name: 'JBL',     colours: ['#ff3300', '#000000'], text: 'dark',  logo: '/assets/brands/jbl.svg' },
    { slug: 'xiaomi',  name: 'Xiaomi',  colours: ['#ff6900'],            text: 'dark',  logo: '/assets/brands/xiaomi.svg' },
    { slug: 'spigen',  name: 'Spigen',  colours: ['#000000'],            text: 'white', logo: '/assets/brands/spigen.svg' },
    { slug: 'belkin',  name: 'Belkin',  colours: ['#6ffb38', '#000000'], text: 'dark',  logo: '/assets/brands/belkin.svg' },
    { slug: 'oraimo',  name: 'Oraimo',  colours: ['#81e500', '#000000'], text: 'dark',  logo: '/assets/brands/oraimo.svg' }
  ];

  // the CSS colour for a brand's text: white or the site's dark ink
  function textColour(b) { return b.text === 'white' ? '#ffffff' : '#0f1b2d'; }

  // line pictures for product cards: one path each, drawn on a 24px grid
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

  // Sample products: generic names until the store sends its real stock list.
  // P(id, cat, brand, type, name, icon, home, more): `more` sets the model and price, e.g.
  // P('anker-pocket-power-bank', ..., 'bank', true, { model: 'A1263', priceLkr: 4500 })
  var P = function (id, cat, brand, type, name, icon, home, more) {
    more = more || {};
    return { id: id, cat: cat, brand: brand, type: type, name: name,
      model: more.model || '[MODEL]', priceLkr: typeof more.priceLkr === 'number' ? more.priceLkr : null,
      icon: icon, home: !!home };
  };
  var PRODUCTS = [
    P('apple-usbc-wall-charger',     'chargers-cables',  'apple',   'Wall chargers',     'USB-C fast wall charger',     'charger'),
    P('samsung-super-fast-charger',  'chargers-cables',  'samsung', 'Wall chargers',     'Super-fast wall charger',     'charger'),
    P('anker-gan-charger',           'chargers-cables',  'anker',   'Wall chargers',     'GaN multi-port charger',      'charger', true),
    P('ugreen-usbc-cable',           'chargers-cables',  'ugreen',  'Cables',            'USB-C to USB-C cable',        'cable', true),
    P('apple-usbc-lightning-cable',  'chargers-cables',  'apple',   'Cables',            'USB-C to Lightning cable',    'cable', true),
    P('baseus-braided-usbc-cable',   'chargers-cables',  'baseus',  'Cables',            'Braided USB-C cable',         'cable'),
    P('baseus-car-charger',          'chargers-cables',  'baseus',  'Car chargers',      'Dual-port car charger',       'car', true),
    P('belkin-wireless-pad',         'chargers-cables',  'belkin',  'Wireless chargers', 'Wireless charging pad',       'pad'),
    P('anker-magnetic-wireless',     'chargers-cables',  'anker',   'Wireless chargers', 'Magnetic wireless charger',   'pad'),

    P('apple-airpods',               'earbuds-audio',    'apple',   'Earbuds',           'AirPods',                     'buds'),
    P('samsung-galaxy-buds',         'earbuds-audio',    'samsung', 'Earbuds',           'Galaxy Buds',                 'buds'),
    P('anker-wireless-earbuds',      'earbuds-audio',    'anker',   'Earbuds',           'Wireless earbuds',            'buds'),
    P('oraimo-wireless-earbuds',     'earbuds-audio',    'oraimo',  'Earbuds',           'Wireless earbuds',            'buds', true),
    P('jbl-portable-speaker',        'earbuds-audio',    'jbl',     'Speakers',          'Portable Bluetooth speaker',  'speaker'),
    P('jbl-party-speaker',           'earbuds-audio',    'jbl',     'Speakers',          'Party speaker',               'speaker'),
    P('jbl-over-ear-headphones',     'earbuds-audio',    'jbl',     'Headphones',        'Over-ear headphones',         'headphones'),
    P('oraimo-wired-earphones',      'earbuds-audio',    'oraimo',  'Wired',             'Wired earphones',             'wired'),

    P('spigen-clear-case',           'cases-protection', 'spigen',  'Cases',             'Clear case',                  'case', true),
    P('spigen-rugged-armour-case',   'cases-protection', 'spigen',  'Cases',             'Rugged armour case',          'case'),
    P('apple-silicone-case',         'cases-protection', 'apple',   'Cases',             'Silicone case',               'case'),
    P('samsung-protective-case',     'cases-protection', 'samsung', 'Cases',             'Galaxy protective case',      'case'),
    P('baseus-tempered-glass',       'cases-protection', 'baseus',  'Screen guards',     'Tempered glass screen guard', 'glass'),
    P('ugreen-privacy-guard',        'cases-protection', 'ugreen',  'Screen guards',     'Privacy screen guard',        'glass'),
    P('baseus-camera-lens-protector','cases-protection', 'baseus',  'Camera protectors', 'Camera lens protector',       'lens'),

    P('anker-pocket-power-bank',     'power-banks',      'anker',   'Pocket size',       'Pocket power bank',           'bank', true),
    P('ugreen-slim-power-bank',      'power-banks',      'ugreen',  'Pocket size',       'Slim power bank',             'bank'),
    P('xiaomi-high-capacity-bank',   'power-banks',      'xiaomi',  'High capacity',     'High-capacity power bank',    'bank'),
    P('oraimo-fast-charge-bank',     'power-banks',      'oraimo',  'High capacity',     'Fast-charge power bank',      'bank'),
    P('baseus-magnetic-power-bank',  'power-banks',      'baseus',  'Magnetic',          'Magnetic power bank',         'magnet'),
    P('anker-magnetic-power-bank',   'power-banks',      'anker',   'Magnetic',          'Magnetic power bank',         'magnet'),

    P('apple-watch',                 'smart-watches',    'apple',   'Smart watches',     'Apple Watch',                 'watch'),
    P('samsung-galaxy-watch',        'smart-watches',    'samsung', 'Smart watches',     'Galaxy Watch',                'watch'),
    P('xiaomi-redmi-watch',          'smart-watches',    'xiaomi',  'Smart watches',     'Redmi Watch',                 'watch', true),
    P('oraimo-smart-watch',          'smart-watches',    'oraimo',  'Smart watches',     'Smart watch',                 'watch'),
    P('xiaomi-smart-band',           'smart-watches',    'xiaomi',  'Fitness bands',     'Smart band',                  'band'),
    P('spigen-watch-strap',          'smart-watches',    'spigen',  'Straps & chargers', 'Watch strap',                 'strap'),
    P('belkin-watch-charging-cable', 'smart-watches',    'belkin',  'Straps & chargers', 'Watch charging cable',        'cable')
  ];

  /* ---------- helpers (pure: no page access) ---------- */
  function find(list, slug) { for (var i = 0; i < list.length; i++) if (list[i].slug === slug) return list[i]; return null; }
  function category(slug) { return find(CATEGORIES, slug); }
  function brand(slug) { return find(BRANDS, slug); }

  // "Rs 4,500", or the [PRICE] placeholder while there is no price
  function formatPrice(lkr) {
    if (typeof lkr !== 'number' || !isFinite(lkr)) return '[PRICE]';
    return 'Rs ' + Math.round(lkr).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // 'featured' keeps the list order; 'price-asc' / 'price-desc' sort by price, and items with
  // no price always go last, in their list order
  function sortProducts(list, mode) {
    var rows = list.map(function (p, i) { return { p: p, i: i }; });
    if (mode === 'price-asc' || mode === 'price-desc') {
      var dir = mode === 'price-asc' ? 1 : -1;
      rows.sort(function (a, b) {
        var x = a.p.priceLkr, y = b.p.priceLkr;
        var xn = typeof x !== 'number', yn = typeof y !== 'number';
        if (xn || yn) return xn === yn ? a.i - b.i : (xn ? 1 : -1);
        return x === y ? a.i - b.i : (x - y) * dir;
      });
    }
    return rows.map(function (r) { return r.p; });
  }

  // filters: any value of 'all' (or empty) means no filter on that field
  function filterProducts(list, f) {
    f = f || {};
    return list.filter(function (p) {
      return (!f.cat || f.cat === 'all' || p.cat === f.cat) &&
             (!f.brand || f.brand === 'all' || p.brand === f.brand) &&
             (!f.type || f.type === 'all' || p.type === f.type);
    });
  }

  // the brands (in BRANDS order) / categories (in CATEGORIES order) that have at least one product in list
  function brandsIn(list) { return BRANDS.filter(function (b) { return list.some(function (p) { return p.brand === b.slug; }); }); }
  function categoriesIn(list) { return CATEGORIES.filter(function (c) { return list.some(function (p) { return p.cat === c.slug; }); }); }

  // '#Anker' -> 'anker'; anything that is not a known brand -> null
  function brandFromHash(hash) {
    var s = String(hash || '').replace(/^#/, '').trim().toLowerCase();
    return brand(s) ? s : null;
  }

  // '/accessories/power-banks' (with or without a trailing slash) -> 'power-banks'; else null
  function categoryFromPath(path) {
    var m = String(path || '').match(/^\/accessories\/([a-z-]+)\/?$/i);
    return m && category(m[1].toLowerCase()) ? m[1].toLowerCase() : null;
  }

  function warrantyTag() { return WARRANTY_PERIOD ? WARRANTY_PERIOD + ' warranty' : 'Accessory warranty'; }

  // everything a product card shows
  function card(p) {
    var b = brand(p.brand), c = category(p.cat);
    var brandName = b ? b.name : p.brand;
    return {
      id: p.id, cat: p.cat, catName: c ? c.name : '', type: p.type,
      brandName: brandName, name: p.name, model: p.model,
      price: formatPrice(p.priceLkr), icon: ICONS[p.icon] || ICONS.charger,
      cartName: brandName + ' ' + p.name
    };
  }

  window.TeleStoreAccessories = {
    whatsapp: 'https://wa.me/94741354166',
    categories: CATEGORIES, brands: BRANDS, products: PRODUCTS, icons: ICONS,
    category: category, brand: brand, formatPrice: formatPrice, sortProducts: sortProducts,
    filterProducts: filterProducts, brandsIn: brandsIn, categoriesIn: categoriesIn,
    brandFromHash: brandFromHash, categoryFromPath: categoryFromPath, warrantyTag: warrantyTag, card: card,
    textColour: textColour
  };
})();
