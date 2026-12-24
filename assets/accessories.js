/* TeleStore accessories: the helpers every accessory page uses.
   The accessories themselves, the Accessory categories and the Accessory brands are content:
   content/products/*.json (kind "accessory"), content/accessory-categories.json and
   content/accessory-brands.json. The build turns them into window.TS (assets/content.js), which
   must load before this file. Read by the Accessories page, the seven category pages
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

  // the listed accessories as Product cards (assets/ts-lib.js productCard): what every card shows,
  // with home marking the ones on the Home grid
  var PRODUCTS = TS.products.filter(function (p) { return p.kind === 'accessory'; }).map(function (p) {
    return Object.assign(lib.productCard(p, TS), { home: !!p.showOnHome });
  });

  /* ---------- helpers (pure: no page access) ---------- */
  function find(list, slug) { for (var i = 0; i < list.length; i++) if (list[i].slug === slug) return list[i]; return null; }
  function category(slug) { return find(CATEGORIES, slug); }
  function brand(slug) { return find(BRANDS, slug); }

  // filters: any value of 'all' (or empty) means no filter on that field
  function filterProducts(list, f) {
    f = f || {};
    return list.filter(function (p) {
      return (!f.category || f.category === 'all' || p.category === f.category) &&
             (!f.brand || f.brand === 'all' || p.brand === f.brand) &&
             (!f.type || f.type === 'all' || p.type === f.type);
    });
  }

  // the brands (in BRANDS order) / categories (in CATEGORIES order) that have at least one product in list
  function brandsIn(list) { return BRANDS.filter(function (b) { return list.some(function (p) { return p.brand === b.slug; }); }); }
  function categoriesIn(list) { return CATEGORIES.filter(function (c) { return list.some(function (p) { return p.category === c.slug; }); }); }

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

  window.TeleStoreAccessories = {
    whatsapp: TS.view.wa,
    categories: CATEGORIES, brands: BRANDS, products: PRODUCTS,
    category: category, brand: brand,
    filterProducts: filterProducts, brandsIn: brandsIn, categoriesIn: categoriesIn,
    brandFromHash: brandFromHash, categoryFromPath: categoryFromPath, warrantyTag: warrantyTag,
    textColour: textColour
  };
})();
