/* TeleStore accessories: the helpers every accessory page uses.
   The accessories themselves, the Accessory categories and the Accessory brands are content:
   content/products/*.json (kind "accessory"), content/accessory-categories.json and
   content/accessory-brands.json. The build turns them into window.TS (assets/content.js), which
   must load before this file. Read by the Accessories page, the five category pages
   (Category.dc.html), the Brands page (Brands.dc.html) and the Home "Everything your phone needs" grid. */
(function () {
  'use strict';

  var TS = window.TS, lib = window.TSLib;

  // Accessory warranty period, e.g. '6-month', from Store details. While it is empty the tags
  // read "Accessory warranty".
  var WARRANTY_PERIOD = TS.store.accessoryWarrantyPeriod || '';

  // Each category: slug, name, art, gradient, description, types.
  var CATEGORIES = TS.accessoryCategories;

  // Each brand: slug, name, logo, colours (its real Brand colours, main colour first; the Brands
  // page hero shows the first behind the text and the second, if any, as a slanted block behind
  // the logo), text ('white' or 'dark', whichever is readable on the first colour) and optionally
  // watermark: 'luminance' for a logo whose mark is a dark shape inside a coloured badge (Baseus),
  // so the hero watermark shows the shape instead of the badge filled in solid.
  var BRANDS = TS.accessoryBrands;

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

  // the listed accessories in the shape these helpers use; id is the address slug (and cart id)
  var PRODUCTS = TS.products.filter(function (p) { return p.kind === 'accessory'; }).map(function (p) {
    return { id: p.slug, cat: p.category, brand: p.brand, type: p.type, name: p.name,
      model: p.model || (p.sample ? '[MODEL]' : ''), priceLkr: lib.lowestPrice(p), price: lib.priceLabel(p),
      href: lib.productHref(p), icon: p.icon, photo: lib.firstPhoto(p), home: !!p.showOnHome };
  });

  /* ---------- helpers (pure: no page access) ---------- */
  function find(list, slug) { for (var i = 0; i < list.length; i++) if (list[i].slug === slug) return list[i]; return null; }
  function category(slug) { return find(CATEGORIES, slug); }
  function brand(slug) { return find(BRANDS, slug); }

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
      price: p.price, href: p.href, icon: ICONS[p.icon] || ICONS.charger,
      // the Product's first photo; the icon is drawn until it has one
      photo: p.photo || '', noPhoto: !p.photo,
      cartName: brandName + ' ' + p.name
    };
  }

  window.TeleStoreAccessories = {
    whatsapp: TS.view.wa,
    categories: CATEGORIES, brands: BRANDS, products: PRODUCTS, icons: ICONS,
    category: category, brand: brand, sortProducts: sortProducts,
    filterProducts: filterProducts, brandsIn: brandsIn, categoriesIn: categoriesIn,
    brandFromHash: brandFromHash, categoryFromPath: categoryFromPath, warrantyTag: warrantyTag, card: card,
    textColour: textColour
  };
})();
