// TeleStore content: reads the content/ folder, checks it, and works out what the build needs.
// The Content portal will write these same files. Tests: scripts/content.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const lib = createRequire(import.meta.url)('../assets/ts-lib.js');

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// every *.json in a folder, in file-name order
function readFolder(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => {
    const item = readJson(path.join(dir, f));
    item.__file = f;
    return item;
  });
}

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

export function loadContent(dir) {
  return {
    site: readJson(path.join(dir, 'site.json')),
    store: readJson(path.join(dir, 'store.json')),
    pages: readJson(path.join(dir, 'pages.json')),
    phoneBrands: readJson(path.join(dir, 'phone-brands.json')),
    accessoryCategories: readJson(path.join(dir, 'accessory-categories.json')),
    accessoryBrands: readJson(path.join(dir, 'accessory-brands.json')),
    products: readFolder(path.join(dir, 'products')).sort(byOrder),
    slides: readFolder(path.join(dir, 'slides')).sort(byOrder)
  };
}

const STOCK = ['in-stock', 'out-of-stock', 'pre-order'];

// every problem in the content, as one readable line each; [] when it is all good
export function checkContent(c) {
  const problems = [];
  const say = (p, msg) => problems.push(p.slug + ': ' + msg);
  const seen = new Set();
  const phoneBrand = new Set(c.phoneBrands.map((b) => b.slug));
  const accBrand = new Set(c.accessoryBrands.map((b) => b.slug));
  const cats = new Map(c.accessoryCategories.map((x) => [x.slug, x]));

  for (const p of c.products) {
    if (seen.has(p.slug)) { say(p, 'two Products have this address'); continue; }
    seen.add(p.slug);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) say(p, 'the address may only use a-z, 0-9 and dashes');
    if (p.__file && p.__file !== p.slug + '.json') say(p, 'the file must be named ' + p.slug + '.json');

    if (p.kind === 'phone') {
      if (!phoneBrand.has(p.brand)) say(p, 'phone brand "' + p.brand + '" does not exist');
    } else if (p.kind === 'accessory') {
      if (!accBrand.has(p.brand)) say(p, 'accessory brand "' + p.brand + '" does not exist');
      const cat = cats.get(p.category);
      if (!cat) say(p, 'Accessory category "' + p.category + '" does not exist');
      else if (!cat.types.includes(p.type)) say(p, 'type "' + p.type + '" is not one of ' + cat.name + '\'s types');
    } else {
      say(p, 'kind must be phone or accessory');
    }

    if (!STOCK.includes(p.stock)) say(p, 'Stock status "' + p.stock + '" must be ' + STOCK.slice(0, 2).join(', ') + ' or ' + STOCK[2]);

    // more than one colour: each needs a name, or the cart and WhatsApp can't say which was chosen
    if (!p.sample && (p.colours || []).length > 1) {
      p.colours.forEach((x, i) => { if (!x.name) say(p, 'colour ' + (i + 1) + ' needs a name'); });
    }
    const colours = new Set((p.colours || []).map((x) => x.name));
    const storage = new Set(p.storage || []);
    const rows = new Set();
    for (const r of p.prices || []) {
      const label = [r.colour, r.storage, r.option].filter(Boolean).join(' / ') || 'the Product';
      if (r.colour && !colours.has(r.colour)) { say(p, 'price for ' + label + ': the phone has no colour "' + r.colour + '"'); continue; }
      if (r.storage && !storage.has(r.storage)) { say(p, 'price for ' + label + ': the phone has no storage "' + r.storage + '"'); continue; }
      if (rows.has(label)) { say(p, 'price for ' + label + ' is listed twice'); continue; }
      rows.add(label);
      if (r.priceLkr != null && !(Number.isInteger(r.priceLkr) && r.priceLkr > 0)) say(p, 'price for ' + label + ' must be a whole number of rupees, or empty');
    }
  }
  return problems;
}

// the Products customers see in lists, in order: not Retired, and samples only until launch day
export function listedProducts(c) {
  return c.products
    .filter((p) => !p.retired && (c.site.showSamples || !p.sample))
    .sort(byOrder);
}

// the Products that get a page: every listed one, plus Retired ones so shared links keep working
export function pagedProducts(c) {
  return c.products.filter((p) => c.site.showSamples || !p.sample);
}

// what a Product page puts in its <head> for search engines and WhatsApp / Facebook link previews.
// base is the site's address ('https://...'), or '' when it is not known (local preview).
export function productMeta(p, store, base) {
  const price = lib.priceLabel(p);
  const sentence = (s) => (/[.!?]$/.test(s) ? s : s + '.');
  const lead = p.tagline ? sentence(p.tagline) : p.name + ' at ' + store.name + '.';
  const photo = (p.photos || [])[0] || ((p.colours || []).find((x) => (x.photos || []).length) || { photos: [] }).photos[0] || '';
  return {
    title: p.name + ' | ' + store.name,
    description: lead + ' ' + sentence(price),
    image: photo ? base + photo : '',
    url: base + lib.productHref(p)
  };
}
