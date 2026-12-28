// TeleStore content rules, shared by the build (scripts/content.mjs) and the Content portal
// (api/_lib/portal.js): how the content/ files fit together, and what makes them wrong.
// Tests: scripts/content.test.mjs
'use strict';

// the single files in content/, by the name the site uses for them
const DOCUMENTS = {
  site: 'content/site.json',
  store: 'content/store.json',
  pages: 'content/pages.json',
  phoneBrands: 'content/phone-brands.json',
  accessoryCategories: 'content/accessory-categories.json',
  accessoryBrands: 'content/accessory-brands.json'
};
// the folders with one file per item
const COLLECTIONS = { products: 'content/products', slides: 'content/slides' };

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

// files: { 'content/store.json': '<text>', 'content/products/x.json': '<text>', ... } -> the content
function contentFromFiles(files) {
  const c = {};
  for (const [key, file] of Object.entries(DOCUMENTS)) {
    if (files[file] == null) throw new Error(file + ' is missing');
    c[key] = JSON.parse(files[file]);
  }
  for (const [key, dir] of Object.entries(COLLECTIONS)) {
    c[key] = Object.keys(files)
      .filter((f) => f.startsWith(dir + '/') && f.endsWith('.json') && !f.slice(dir.length + 1).includes('/'))
      .sort()
      .map((f) => Object.assign(JSON.parse(files[f]), { __file: f.slice(dir.length + 1) }))
      .sort(byOrder);
  }
  return c;
}

// '2027-01-31' is a real date; '2027-02-31' is not
function isDate(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === v;
}
const rupees = (n) => 'Rs ' + n.toLocaleString('en-US');

const STOCK = ['in-stock', 'out-of-stock', 'pre-order'];

// every problem in the content, as one readable line each; [] when it is all good
function checkContent(c) {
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
    if (!p.name) say(p, 'needs a name');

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

    // Special sale and New arrivals (GLOSSARY.md: Highlight)
    if (p.salePriceLkr != null) {
      const usual = [...new Set((p.prices || []).map((r) => r.priceLkr).filter((v) => v != null))];
      if (p.kind !== 'accessory') say(p, 'only accessories can be on Special sale');
      else if (!(Number.isInteger(p.salePriceLkr) && p.salePriceLkr > 0)) say(p, 'the sale price must be a whole number of rupees, or empty');
      else if (!usual.length) say(p, 'a Special sale needs a usual price first');
      else if (usual.length > 1) say(p, 'a Special sale needs the same usual price for every option and colour');
      else if (p.salePriceLkr >= usual[0]) say(p, 'the sale price must be lower than the usual price, ' + rupees(usual[0]));
    } else if (p.saleEndDate) {
      say(p, 'the sale has a last day but no sale price');
    }
    if (p.saleEndDate && !isDate(p.saleEndDate)) say(p, 'the last day of the sale must be a real date like 2026-12-31, or be empty');
    if (p.newSince && !isDate(p.newSince)) say(p, 'the New arrival date must be a real date like 2026-12-31, or be empty');
  }

  const slideIds = new Set();
  for (const s of c.slides) {
    const name = 'slide ' + s.id;
    if (slideIds.has(s.id)) problems.push(name + ': two slides have this id');
    slideIds.add(s.id);
    if (s.__file && s.__file !== s.id + '.json') problems.push(name + ': the file must be named ' + s.id + '.json');
    // an ad's picture is read into a canvas, so it must be on the site; its colour is one plain colour
    if (s.ad && s.ad.image) {
      if (!/^\/assets\/[A-Za-z0-9_./-]+\.(png|jpe?g|webp)$/i.test(s.ad.image) || /\.\./.test(s.ad.image)) problems.push(name + ': the ad picture must be a picture on the site, e.g. /assets/slides/ad-earbuds.webp');
      if (!/^#[0-9a-f]{6}$/i.test(s.ad.color || '')) problems.push(name + ': the ad colour must look like #bcdcf3');
      if (s.ad.scale != null && !(typeof s.ad.scale === 'number' && s.ad.scale >= 0.5 && s.ad.scale <= 1.5)) problems.push(name + ': the ad picture size must be from 0.5 to 1.5');
    }
    // only links that can't run script: a page on the site, a web address, or the WhatsApp chat
    (s.ctas || []).forEach((c, i) => {
      if (!/^(whatsapp$|\/(?!\/)|https?:\/\/)/.test(String(c.href || ''))) problems.push(name + ': button ' + (i + 1) + ' must link to a page (/...), a web address (https://...) or whatsapp');
    });
    for (const k of ['startDate', 'endDate']) {
      if (s[k] && !/^\d{4}-\d{2}-\d{2}$/.test(s[k])) problems.push(name + ': ' + k + ' must look like 2026-12-31, or be empty');
    }
  }
  // Store contact details go into links and the footer cards on every page: numbers only, and the
  // KOKO logo only a picture on the site, so none of them can carry script
  const st = c.store || {}, ph = st.phone || {};
  if (ph.display && !/^\+?[0-9][0-9 ()-]{5,20}$/.test(ph.display)) problems.push('Store details: the phone number shown must be digits and spaces, e.g. 074 135 4166');
  if (ph.tel && !/^\+?[0-9]{6,15}$/.test(ph.tel)) problems.push('Store details: the phone number to call must be digits only, with the country code, e.g. +94741354166');
  if (st.whatsapp && !/^[0-9]{6,15}$/.test(st.whatsapp)) problems.push('Store details: the WhatsApp number must be digits only, with the country code and no +, e.g. 94741354166');
  if (st.kokoLogo && !(/^\/assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|jpe?g|webp|gif|svg)$/i.test(st.kokoLogo) && !/\.\./.test(st.kokoLogo))) {
    problems.push('Store details: the KOKO logo must be a picture on the site, e.g. /assets/brands/koko.png, or empty');
  }
  for (const [k, v] of Object.entries((c.store && c.store.social) || {})) {
    if (v && !/^https?:\/\//.test(v)) problems.push('Store details: the ' + k + ' link must be a web address (https://...), or empty');
  }
  return problems;
}

// the Products customers see in lists, in order: not Retired, and samples only until launch day
function listedProducts(c) {
  return c.products.filter((p) => !p.retired && (c.site.showSamples || !p.sample)).sort(byOrder);
}

// the Products that get a page: every listed one, plus Retired ones so shared links keep working
function pagedProducts(c) {
  return c.products.filter((p) => c.site.showSamples || !p.sample);
}

module.exports = { DOCUMENTS, COLLECTIONS, byOrder, contentFromFiles, checkContent, listedProducts, pagedProducts };
