// Shared site rules (assets/ts-lib.js), run with: node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const lib = createRequire(import.meta.url)('../assets/ts-lib.js');

test('a sample Product with no price shows the [PRICE] placeholder', () => {
  assert.equal(lib.priceLabel({ sample: true, prices: [] }), '[PRICE]');
});

test('a real Product with no price shows Ask for price', () => {
  assert.equal(lib.priceLabel({ prices: [] }), 'Ask for price');
  assert.equal(lib.priceLabel({ prices: [{ colour: 'Black', storage: '256 GB', priceLkr: null }] }), 'Ask for price');
});

test('one price shows as rupees with thousands commas', () => {
  assert.equal(lib.priceLabel({ prices: [{ priceLkr: 4500 }] }), 'Rs 4,500');
  assert.equal(lib.priceLabel({ prices: [{ priceLkr: 389000 }, { priceLkr: 389000 }] }), 'Rs 389,000');
});

test('several prices show the lowest as From', () => {
  const p = { prices: [
    { colour: 'Black', storage: '512 GB', priceLkr: 449000 },
    { colour: 'Black', storage: '256 GB', priceLkr: 389000 },
    { colour: 'Lavender', storage: '256 GB', priceLkr: null }
  ] };
  assert.equal(lib.priceLabel(p), 'From Rs 389,000');
  assert.equal(lib.lowestPrice(p), 389000);
});

test('the price of one colour and storage choice', () => {
  const p = { prices: [
    { colour: 'Black', storage: '256 GB', priceLkr: 389000 },
    { colour: 'Lavender', storage: '256 GB', priceLkr: 395000 }
  ] };
  assert.equal(lib.priceFor(p, { colour: 'Lavender', storage: '256 GB' }), 395000);
  assert.equal(lib.priceFor(p, { colour: 'Lavender', storage: '512 GB' }), null);
});

test('a Product page address is /product/ plus its slug', () => {
  assert.equal(lib.productHref({ slug: 'iphone-17' }), '/product/iphone-17');
});

test('a slug is made from a name: lower case, dashes, no symbols', () => {
  assert.equal(lib.slugify('iPhone 17 Pro'), 'iphone-17-pro');
  assert.equal(lib.slugify('  HONOR Magic V5 '), 'honor-magic-v5');
  assert.equal(lib.slugify('USB-C 20W (Fast) Charger!'), 'usb-c-20w-fast-charger');
  assert.equal(lib.slugify('Galaxy Z Fold8 Ultra'), 'galaxy-z-fold8-ultra');
});

const SHOP_HOURS = {
  monday: { open: '09:00', close: '19:30' }, tuesday: { open: '09:00', close: '19:30' },
  wednesday: { open: '09:00', close: '19:30' }, thursday: { open: '09:00', close: '19:30' },
  friday: { open: '09:00', close: '19:30' }, saturday: { open: '09:00', close: '19:30' },
  sunday: { open: '10:00', close: '15:00' }
};

test('opening hours group days that share the same hours, Monday first', () => {
  assert.deepEqual(lib.hoursLines(SHOP_HOURS), [
    { days: 'Monday to Saturday', short: 'Mon–Sat', time: '9:00 AM – 7:30 PM' },
    { days: 'Sunday', short: 'Sun', time: '10:00 AM – 3:00 PM' }
  ]);
});

test('a closed day shows as Closed and breaks the group', () => {
  const h = Object.assign({}, SHOP_HOURS, { wednesday: null });
  assert.deepEqual(lib.hoursLines(h).map((l) => l.short + ' ' + l.time), [
    'Mon–Tue 9:00 AM – 7:30 PM', 'Wed Closed', 'Thu–Sat 9:00 AM – 7:30 PM', 'Sun 10:00 AM – 3:00 PM'
  ]);
});

test('opening hours as minutes after midnight, keyed 0 = Sunday, for the open-now check', () => {
  const m = lib.hoursMinutes(Object.assign({}, SHOP_HOURS, { wednesday: null }));
  assert.deepEqual(m[0], [600, 900]);
  assert.deepEqual(m[1], [540, 1170]);
  assert.equal(m[3], undefined);
});

test('a slide shows from its start date to its end date, both days included; no dates means always', () => {
  const slides = [
    { id: 'always', startDate: '', endDate: '' },
    { id: 'december', startDate: '2026-12-01', endDate: '2026-12-31' },
    { id: 'later', startDate: '2027-01-01', endDate: '' },
    { id: 'over', startDate: '', endDate: '2026-12-13' }
  ];
  assert.deepEqual(lib.slidesShowing(slides, '2026-12-14').map((s) => s.id), ['always', 'december']);
  assert.deepEqual(lib.slidesShowing(slides, '2026-12-13').map((s) => s.id), ['always', 'december', 'over']);
  assert.deepEqual(lib.slidesShowing(slides, '2026-12-31').map((s) => s.id), ['always', 'december']);
});

test('a WhatsApp button in a slide points at the store number', () => {
  assert.equal(lib.linkHref('whatsapp', 'https://wa.me/94741354166'), 'https://wa.me/94741354166');
  assert.equal(lib.linkHref('/accessories', 'https://wa.me/1'), '/accessories');
});

test('a price row that leaves out the colour applies to every colour', () => {
  const p = { prices: [{ storage: '256 GB', priceLkr: 389000 }, { storage: '512 GB', priceLkr: 449000 }] };
  assert.equal(lib.priceFor(p, { colour: 'Blue', storage: '256 GB' }), 389000);
  assert.equal(lib.priceFor(p, { colour: 'Blue', storage: '1 TB' }), null);
});

test('an exact colour price wins over a price for every colour', () => {
  const p = { prices: [{ storage: '256 GB', priceLkr: 389000 }, { colour: 'Gold', storage: '256 GB', priceLkr: 399000 }] };
  assert.equal(lib.priceFor(p, { colour: 'Gold', storage: '256 GB' }), 399000);
  assert.equal(lib.priceFor(p, { colour: 'Black', storage: '256 GB' }), 389000);
});

test('sorting by price puts phones without a price last, ordered among themselves by rank (samples), no rank last', () => {
  const list = [
    { name: 'A', priceLkr: null, rank: 4 }, { name: 'B', priceLkr: 389000, rank: 1 },
    { name: 'C', priceLkr: 99000, rank: 2 }, { name: 'D', priceLkr: null, rank: null }
  ];
  assert.deepEqual(lib.sortByPrice(list, 'low').map((x) => x.name), ['C', 'B', 'A', 'D']);
  assert.deepEqual(lib.sortByPrice(list, 'high').map((x) => x.name), ['B', 'C', 'A', 'D']);
  assert.deepEqual(lib.sortByPrice(list, 'featured').map((x) => x.name), ['A', 'B', 'C', 'D']);
});

/* ---------- Product card (the tile that shows one Product in a list; see GLOSSARY.md) ---------- */
const TS_FIX = {
  accessoryBrands: [{ slug: 'anker', name: 'Anker' }],
  accessoryCategories: [{ slug: 'chargers-cables', name: 'Chargers & Cables' }],
  phoneBrands: [{ slug: 'apple', name: 'Apple' }]
};
const IPHONE = {
  slug: 'iphone-17', kind: 'phone', brand: 'apple', name: 'iPhone 17', storage: ['256 GB', '512 GB'],
  colours: [{ name: 'Silver', hex: '#e3e4e6', photos: [] }, { name: 'Black', hex: '#000000', photos: [] }],
  photos: ['/assets/products/iphone-17/front.webp'],
  prices: [{ storage: '256 GB', priceLkr: 389000 }, { storage: '512 GB', priceLkr: 449000 }]
};

test('a Product card for a phone with a photo shows the photo, not a drawing', () => {
  const c = lib.productCard(IPHONE, TS_FIX);
  assert.equal(c.photo, '/assets/products/iphone-17/front.webp');
  assert.equal(c.isPhone, false);
  assert.equal(c.isFold, false);
  assert.equal(c.isIcon, false);
});

test('a Product card for a phone without a photo draws the phone from its look', () => {
  const plain = lib.productCard(Object.assign({}, IPHONE, { photos: [] }), TS_FIX);
  assert.equal(plain.photo, '');
  assert.equal(plain.isPhone, true);
  assert.equal(plain.isIcon, false);
  assert.match(plain.screen, /gradient/);
  const fold = lib.productCard(Object.assign({}, IPHONE, { photos: [], look: { shape: 'fold', back: 'B', threeCameras: true } }), TS_FIX);
  assert.equal(fold.isFold, true);
  assert.equal(fold.isPhone, false);
  assert.equal(fold.back, 'B');
  assert.equal(fold.three, true);
});

const CABLE = {
  slug: 'anker-322-usbc-cable', kind: 'accessory', brand: 'anker', category: 'chargers-cables', type: 'Cables',
  name: 'USB-C Cable', model: 'A81F5', icon: 'cable', photos: [], prices: [{ priceLkr: 2500 }]
};

test('a Product card for an accessory without a photo shows its icon', () => {
  const c = lib.productCard(CABLE, TS_FIX);
  assert.equal(c.isIcon, true);
  assert.equal(c.isPhone, false);
  assert.equal(c.icon, lib.ICONS.cable);
  assert.equal(lib.productCard(Object.assign({}, CABLE, { icon: 'no-such-icon' }), TS_FIX).icon, lib.ICONS.charger);
  assert.equal(lib.productCard(Object.assign({}, CABLE, { photos: ['/a.webp'] }), TS_FIX).isIcon, false);
});

test('a Product card shows the photo its Product page opens with: the default colour first, then its own photos', () => {
  const withColour = Object.assign({}, IPHONE, {
    colours: [{ name: 'Silver', hex: '#e3e4e6', photos: ['/silver.webp'] }, { name: 'Black', hex: '#000', photos: ['/black.webp'] }]
  });
  assert.equal(lib.productCard(withColour, TS_FIX).photo, '/silver.webp');
  // only a later colour has a photo: the page opens on the default colour, drawn, so the card is too
  const laterOnly = Object.assign({}, IPHONE, { photos: [],
    colours: [{ name: 'Silver', hex: '#e3e4e6', photos: [] }, { name: 'Black', hex: '#000', photos: ['/black.webp'] }] });
  assert.equal(lib.productCard(laterOnly, TS_FIX).photo, '');
  assert.equal(lib.productCard(laterOnly, TS_FIX).isPhone, true);
});

test('a Product card shows the price of its Default choice, not the lowest From price', () => {
  const dearFirst = Object.assign({}, IPHONE, { storage: ['512 GB', '256 GB'] });
  const c = lib.productCard(dearFirst, TS_FIX);
  assert.equal(c.price, 'Rs 449,000');
  assert.equal(c.priceLkr, 449000);
  assert.equal(lib.productCard(IPHONE, TS_FIX).price, 'Rs 389,000');
});

test('a Product card says Ask for price when its Default choice has no price but others do', () => {
  const p = Object.assign({}, IPHONE, { prices: [{ storage: '512 GB', priceLkr: 449000 }] });
  const c = lib.productCard(p, TS_FIX);
  assert.equal(c.price, 'Ask for price');
  assert.equal(c.priceLkr, null);
});

test('a Product card with no prices keeps the usual wording', () => {
  assert.equal(lib.productCard(Object.assign({}, IPHONE, { prices: [] }), TS_FIX).price, 'Ask for price');
  assert.equal(lib.productCard(Object.assign({}, IPHONE, { prices: [], sample: true }), TS_FIX).price, '[PRICE]');
  assert.equal(lib.productCard(CABLE, TS_FIX).price, 'Rs 2,500');
});

test('a phone Cart line names its choice, and a card adds the same line as an untouched Product page', () => {
  assert.deepEqual(lib.cartLine(IPHONE, {}, TS_FIX),
    { id: 'iphone-17|Silver / 256 GB', name: 'iPhone 17', detail: 'Silver / 256 GB', cat: 'phone', priceLkr: 389000 });
  assert.deepEqual(lib.productCard(IPHONE, TS_FIX).cart, lib.cartLine(IPHONE, {}, TS_FIX));
  assert.deepEqual(lib.cartLine(IPHONE, { colour: 1, storage: 1 }, TS_FIX),
    { id: 'iphone-17|Black / 512 GB', name: 'iPhone 17', detail: 'Black / 512 GB', cat: 'phone', priceLkr: 449000 });
});

test('an accessory Cart line is brand + name, with the model as detail when there is no choice', () => {
  assert.deepEqual(lib.productCard(CABLE, TS_FIX).cart,
    { id: 'anker-322-usbc-cable', name: 'Anker USB-C Cable', detail: 'A81F5', cat: 'accessory', priceLkr: 2500 });
  const kit = Object.assign({}, CABLE, { slug: 'xo-l99', brand: 'xo', prices: [{ option: 'Type-C', priceLkr: 1800 }, { option: 'Lightning', priceLkr: 1800 }] });
  assert.deepEqual(lib.cartLine(kit, { option: 1 }, TS_FIX),
    { id: 'xo-l99|Lightning', name: 'xo USB-C Cable', detail: 'Lightning', cat: 'accessory', priceLkr: 1800 });
});

test('a Product card carries its name, brand, Accessory category and link', () => {
  const a = lib.productCard(CABLE, TS_FIX);
  assert.equal(a.slug, 'anker-322-usbc-cable');
  assert.equal(a.name, 'USB-C Cable');
  assert.equal(a.brand, 'anker');
  assert.equal(a.brandName, 'Anker');
  assert.equal(a.category, 'chargers-cables');
  assert.equal(a.catName, 'Chargers & Cables');
  assert.equal(a.type, 'Cables');
  assert.equal(a.model, 'A81F5');
  assert.equal(a.href, '/product/anker-322-usbc-cable');
  const p = lib.productCard(Object.assign({}, IPHONE, { tagline: 'T', isNew: true, look: { rank: 3 } }), TS_FIX);
  assert.equal(p.brandName, 'Apple');
  assert.equal(p.catName, '');
  assert.equal(p.tagline, 'T');
  assert.equal(p.isNew, true);
  assert.equal(p.rank, 3);
  assert.deepEqual(p.colors, ['#e3e4e6', '#000000']);
  assert.equal(lib.productCard(Object.assign({}, CABLE, { model: '', sample: true }), TS_FIX).model, '[MODEL]');
});

test('sorting Product cards by price follows the price each card shows', () => {
  // A's lowest price is the lowest, but its Default choice costs the most
  const A = Object.assign({}, CABLE, { slug: 'a', prices: [{ option: 'Lightning', priceLkr: 3000 }, { option: 'Type-C', priceLkr: 1000 }] });
  const B = Object.assign({}, CABLE, { slug: 'b', prices: [{ priceLkr: 2000 }] });
  const cards = [A, B].map((p) => lib.productCard(p, TS_FIX));
  assert.deepEqual(lib.sortByPrice(cards, 'low').map((c) => c.slug), ['b', 'a']);
  assert.deepEqual(lib.sortByPrice(cards, 'high').map((c) => c.slug), ['a', 'b']);
  assert.deepEqual(lib.sortByPrice(cards, 'featured').map((c) => c.slug), ['a', 'b']);
});

test('a phone without a look or prices still makes a Product card', () => {
  const c = lib.productCard({ slug: 'x', kind: 'phone', brand: 'nokia', name: 'X', colours: [] }, TS_FIX);
  assert.equal(c.isPhone, true);
  assert.equal(c.brandName, 'nokia');
  assert.equal(c.price, 'Ask for price');
  assert.deepEqual(c.cart, { id: 'x', name: 'X', detail: '', cat: 'phone', priceLkr: null });
});

test('a colour, storage or option with only one value is not a choice, so the Cart line keeps the model', () => {
  const oneColour = Object.assign({}, CABLE, { colours: [{ name: 'Black', hex: '#000', photos: [] }] });
  assert.deepEqual(lib.productCard(oneColour, TS_FIX).cart,
    { id: 'anker-322-usbc-cable', name: 'Anker USB-C Cable', detail: 'A81F5', cat: 'accessory', priceLkr: 2500 });
  const kit = Object.assign({}, oneColour, { prices: [{ option: 'Type-C', priceLkr: 1800 }, { option: 'Lightning', priceLkr: 1800 }] });
  assert.equal(lib.cartLine(kit, {}, TS_FIX).detail, 'Type-C');
  // the price is still looked up with the one colour's name
  const priced = Object.assign({}, oneColour, { prices: [{ colour: 'Black', priceLkr: 900 }] });
  assert.equal(lib.productCard(priced, TS_FIX).price, 'Rs 900');
});

/* ---------- Phone brand page ---------- */
const PHONE_BRANDS = {
  phoneBrands: [
    { slug: 'apple', name: 'Apple', page: '/iphone' },
    { slug: 'huawei', name: 'Huawei', page: '' },
    { slug: 'honor', name: 'Honor', page: '/honor' },
    { slug: 'nokia', name: 'Nokia', page: '/nokia' }
  ],
  pages: {
    apple: { eyebrow: 'Apple at TeleStore', lineupTitle: 'Meet the iPhone family.' },
    honor: { eyebrow: 'Honor at TeleStore', lineupTitle: 'Meet the HONOR family.' }
  }
};

test('the Phone brand page finds its Phone brand and words from the address', () => {
  assert.deepEqual(lib.phoneBrandPage('/iphone', PHONE_BRANDS),
    { slug: 'apple', name: 'Apple', menuHref: '/iphone', eyebrow: 'Apple at TeleStore', lineupTitle: 'Meet the iPhone family.' });
  assert.deepEqual(lib.phoneBrandPage('/honor', PHONE_BRANDS),
    { slug: 'honor', name: 'Honor', menuHref: '/android', eyebrow: 'Honor at TeleStore', lineupTitle: 'Meet the HONOR family.' });
});

test('a Phone brand address works with a trailing slash or capitals, and any other address has no Phone brand', () => {
  assert.equal(lib.phoneBrandPage('/honor/', PHONE_BRANDS).slug, 'honor');
  assert.equal(lib.phoneBrandPage('/iPhone', PHONE_BRANDS).slug, 'apple');
  for (const path of ['/PhoneBrand.dc.html', '/huawei', '/', '']) assert.equal(lib.phoneBrandPage(path, PHONE_BRANDS), null);
});

test('a Phone brand with no page text yet gets plain words with its name', () => {
  assert.deepEqual(lib.phoneBrandPage('/nokia', PHONE_BRANDS),
    { slug: 'nokia', name: 'Nokia', menuHref: '/android', eyebrow: 'Nokia at TeleStore', lineupTitle: 'Meet the Nokia family.' });
});

/* ---------- Special sale ---------- */
const SALE = Object.assign({}, CABLE, { salePriceLkr: 1900, saleEndDate: '2027-01-05' });

test('an accessory on Special sale shows and adds its sale price, with the old price beside it', () => {
  const c = lib.productCard(SALE, TS_FIX, '2027-01-05');   // the last day still counts
  assert.equal(c.price, 'Rs 1,900');
  assert.equal(c.oldPrice, 'Rs 2,500');
  assert.equal(c.priceLkr, 1900);
  assert.equal(c.cart.priceLkr, 1900);
});

test('the old price returns by itself the day after a Special sale ends', () => {
  const c = lib.productCard(SALE, TS_FIX, '2027-01-06');
  assert.equal(c.price, 'Rs 2,500');
  assert.equal(c.oldPrice, '');
  assert.equal(c.cart.priceLkr, 2500);
});

test('a Special sale with no last day keeps running', () => {
  assert.equal(lib.productCard(Object.assign({}, SALE, { saleEndDate: '' }), TS_FIX, '2030-01-01').price, 'Rs 1,900');
});

test('phones, and a choice the shop has not priced, get no sale price', () => {
  assert.equal(lib.productCard(Object.assign({}, IPHONE, { salePriceLkr: 1000 }), TS_FIX, '2027-01-01').oldPrice, '');
  const halfPriced = Object.assign({}, SALE, { colours: [{ name: 'Black' }, { name: 'White' }], prices: [{ colour: 'Black', priceLkr: 2500 }] });
  assert.equal(lib.choice(halfPriced, { colour: 1 }, '2027-01-01').price, 'Ask for price');
  assert.equal(lib.choice(halfPriced, { colour: 1 }, '2027-01-01').priceLkr, null);
});

/* ---------- Highlights ---------- */
const acc = (slug, over) => Object.assign({}, CABLE, { slug, order: 1 }, over);
const rowsOf = (products, over) => lib.highlightRows(Object.assign({}, TS_FIX, { site: { showSamples: false }, products }, over), '2027-01-01')
  .map((r) => [r.title, r.cards.map((c) => c.slug)]);

test('Highlights come in three rows, and a Product can be in more than one', () => {
  assert.deepEqual(rowsOf([
    acc('plain'), acc('hot', { hotSelling: true }), acc('new', { isNew: true }),
    acc('all', { hotSelling: true, isNew: true, salePriceLkr: 2000 })
  ]), [['Special sale', ['all']], ['Hot selling', ['hot', 'all']], ['New arrivals', ['new', 'all']]]);
});

test('a row shows its first four Products, New arrivals newest first', () => {
  const five = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(rowsOf(five.map((s) => acc(s, { hotSelling: true }))), [['Hot selling', ['a', 'b', 'c', 'd']]]);
  const dates = ['', '2026-12-01', '2026-12-20', '2026-12-10', '2026-12-20'];
  assert.deepEqual(rowsOf(five.map((s, i) => acc(s, { isNew: true, newSince: dates[i] }))), [['New arrivals', ['c', 'e', 'd', 'b']]]);
});

test('phones are never Highlights, and a sale that has ended leaves its row', () => {
  assert.deepEqual(rowsOf([
    Object.assign({}, IPHONE, { isNew: true, hotSelling: true }),
    acc('ended', { salePriceLkr: 2000, saleEndDate: '2026-12-31' })
  ]), []);
});

test('an out of stock Highlight stays in its row and cannot be added to the Cart', () => {
  const [row] = lib.highlightRows(Object.assign({}, TS_FIX, { site: {}, products: [acc('gone', { hotSelling: true, stock: 'out-of-stock' }), acc('here', { hotSelling: true, stock: 'in-stock' })] }), '2027-01-01');
  assert.deepEqual(row.cards.map((c) => [c.slug, c.canAdd]), [['gone', false], ['here', true]]);
});

test('until launch day an empty Special sale row shows four placeholders; a real sale replaces them', () => {
  const samples = { site: { showSamples: true } };
  const [row] = lib.highlightRows(Object.assign({}, TS_FIX, samples, { products: [] }), '2027-01-01');
  assert.equal(row.title, 'Special sale');
  assert.equal(row.placeholder, true);
  assert.equal(row.cards.length, 4);
  assert.deepEqual(rowsOf([acc('real', { salePriceLkr: 2000 })], samples), [['Special sale', ['real']]]);
});

/* ---------- Cart prices ---------- */
test('a saved Cart line follows a Special sale starting and ending', () => {
  const ts = Object.assign({}, TS_FIX, { products: [SALE] });
  assert.deepEqual(lib.cartPrice({ id: SALE.slug, price: 2500 }, ts, '2027-01-05'), { priceLkr: 1900, onSale: true });
  assert.deepEqual(lib.cartPrice({ id: SALE.slug, price: 1900 }, ts, '2027-01-06'), { priceLkr: 2500, onSale: false });
  const kit = Object.assign({}, SALE, { prices: [{ option: 'Type-C', priceLkr: 1800 }, { option: 'Lightning', priceLkr: 1800 }], salePriceLkr: 1500 });
  assert.deepEqual(lib.cartPrice({ id: SALE.slug + '|Lightning', price: 1800 }, Object.assign({}, TS_FIX, { products: [kit] }), '2027-01-01'), { priceLkr: 1500, onSale: true });
});

test('a saved Cart line keeps its price when the Product is a phone, is gone or has no price', () => {
  const ts = Object.assign({}, TS_FIX, { products: [IPHONE, acc('no-price', { prices: [] })] });
  assert.deepEqual(lib.cartPrice({ id: 'iphone-17|Black / 512 GB', price: 449000 }, ts, '2027-01-01'), { priceLkr: 449000, onSale: false });
  assert.deepEqual(lib.cartPrice({ id: 'gone', price: 700 }, ts, '2027-01-01'), { priceLkr: 700, onSale: false });
  assert.deepEqual(lib.cartPrice({ id: 'no-price' }, ts, '2027-01-01'), { priceLkr: null, onSale: false });
});

test('a Cart line saved without a price is not given the price of another choice', () => {
  const p = Object.assign({}, SALE, { colours: [{ name: 'Black' }, { name: 'White' }], prices: [{ colour: 'Black', priceLkr: 2500 }] });
  assert.deepEqual(lib.cartPrice({ id: p.slug + '|White', price: null }, Object.assign({}, TS_FIX, { products: [p] }), '2027-01-01'), { priceLkr: null, onSale: false });
});

/* ---------- Stock status ---------- */
const stockCard = (p, stock) => lib.productCard(Object.assign({}, p, { stock }), TS_FIX);

test('a Product card says whether its Product can be added to the Cart, for phones and accessories', () => {
  for (const p of [IPHONE, CABLE]) {
    assert.deepEqual([stockCard(p, 'in-stock').canAdd, stockCard(p, 'in-stock').soldOut], [true, false]);
    assert.deepEqual([stockCard(p, 'pre-order').canAdd, stockCard(p, 'pre-order').soldOut], [true, false]);
    assert.deepEqual([stockCard(p, 'out-of-stock').canAdd, stockCard(p, 'out-of-stock').soldOut], [false, true]);
  }
});

test('the button says Add to cart, or Pre-order for a Pre-order Product, and names the Product for screen readers', () => {
  const words = (stock) => { const c = stockCard(CABLE, stock); return [c.addLabel, c.addSay]; };
  const name = stockCard(CABLE, 'in-stock').cart.name;
  assert.deepEqual(words('in-stock'), ['Add to cart', 'Add ' + name + ' to cart']);
  assert.deepEqual(words('pre-order'), ['Pre-order', 'Pre-order ' + name]);
});

test('the WhatsApp order follows today\'s Stock status, and a Product no longer listed stays as it was', () => {
  const ts = Object.assign({}, TS_FIX, { products: [
    acc('ready', { stock: 'in-stock' }), acc('gone', { stock: 'out-of-stock' }),
    Object.assign({}, IPHONE, { slug: 'wait', stock: 'pre-order' }),
    Object.assign({}, SALE, { slug: 'sale-wait', stock: 'pre-order' })
  ] });
  const line = (id, name, detail, qty) => ({ id, name, detail, qty, price: 2500 });
  assert.equal(lib.orderMessage([
    line('ready', 'Anker Cable', 'A81', 2), line('gone', 'XO Charger', '', 1),
    line('wait|Black / 256GB', 'iPhone 18 Pro', 'Black / 256GB', 1), line('sale-wait', 'XO Cable', '', 1),
    line('retired', 'Old Case', '', 1)
  ], ts, '2027-01-02'), [
    'Hi TeleStore, I would like to order:',
    '- 2 x Anker Cable (A81)',
    '- 1 x XO Charger, out of stock',
    '- 1 x iPhone 18 Pro (Black / 256GB), pre-order',
    '- 1 x XO Cable, pre-order, special sale price Rs 1,900',
    '- 1 x Old Case',
    '',
    'Please send me the total bill.'
  ].join('\n'));
});

test('the Cart marks a line only when its Product is on Pre-order or Out of stock today', () => {
  const ts = Object.assign({}, TS_FIX, { products: [acc('ready', { stock: 'in-stock' }), acc('wait', { stock: 'pre-order' }), acc('gone', { stock: 'out-of-stock' })] });
  assert.deepEqual(['ready', 'wait', 'gone|Black', 'retired'].map((id) => lib.cartStock({ id }, ts)), ['', 'Pre-order', 'Out of stock', '']);
});

test('the line under the name is the model for an accessory and the tagline for a phone', () => {
  assert.equal(lib.productCard(Object.assign({}, CABLE, { model: 'A81', tagline: 'Tough' }), TS_FIX).detail, 'A81');
  assert.equal(lib.productCard(Object.assign({}, IPHONE, { model: 'X1', tagline: 'So thin' }), TS_FIX).detail, 'So thin');
  assert.equal(lib.productCard(acc('bare', { model: '', sample: false }), TS_FIX).detail, '');
});
