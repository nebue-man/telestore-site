// TeleStore content for the build: reads the content/ folder and works out the Product pages.
// The rules (what makes content wrong) are shared with the Content portal: api/_lib/content-rules.js. Tests: scripts/content.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const lib = createRequire(import.meta.url)('../assets/ts-lib.js');

const rules = createRequire(import.meta.url)('../api/_lib/content-rules.js');
export const { checkContent, listedProducts, pagedProducts } = rules;

// every content file under dir, keyed by its path from the project root ('content/...')
function readFiles(dir) {
  const files = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.json')) files['content/' + path.relative(dir, full).split(path.sep).join('/')] = fs.readFileSync(full, 'utf8');
    }
  };
  walk(dir);
  return files;
}

export function loadContent(dir) {
  return rules.contentFromFiles(readFiles(dir));
}

// '2027-01-05' -> '5 January 2027'
const longDate = (iso) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));

// what a Product page puts in its <head> for search engines and WhatsApp / Facebook link previews.
// base is the site's address ('https://...'), or '' when it is not known (local preview).
// The text is fixed when the site is built, so a Special sale with a last day is worded to stay
// true after it ends. today: '2026-12-14', left out for today in Sri Lanka.
export function productMeta(p, store, base, today) {
  const sale = lib.choice(p, {}, today);
  const price = !sale.oldPrice ? lib.priceLabel(p)
    : p.saleEndDate ? sale.oldPrice + '. Special sale until ' + longDate(p.saleEndDate) + ': ' + sale.price
    : 'Special sale: ' + sale.price + ' (was ' + sale.oldPrice + ')';
  const sentence = (s) => (/[.!?]$/.test(s) ? s : s + '.');
  const lead = p.tagline ? sentence(p.tagline) : p.name + ' at ' + store.name + '.';
  // the photo the Product page opens with, as its Product card shows (assets/ts-lib.js choice)
  const photo = lib.choice(p).photo;
  return {
    title: p.name + ' | ' + store.name,
    description: lead + ' ' + sentence(price),
    image: photo ? base + photo : '',
    url: base + lib.productHref(p)
  };
}
