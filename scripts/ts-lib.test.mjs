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

test('a phone card is drawn from its look until it has a photo', () => {
  const p = { slug: 'iphone-17', name: 'iPhone 17', tagline: 'T', isNew: true, sample: true, prices: [],
    colours: [{ name: 'Black', hex: '#000000', photos: [] }],
    look: { shape: 'fold', threeCameras: false, back: 'B', screen: 'blue', tile: 'T1', rank: 3 } };
  const drawn = lib.phoneCard(p);
  assert.equal(drawn.isFold, true);
  assert.equal(drawn.isPhone, false);
  assert.equal(drawn.photo, '');
  assert.equal(drawn.href, '/product/iphone-17');
  assert.equal(drawn.price, '[PRICE]');
  assert.deepEqual(drawn.colors, ['#000000']);
  assert.match(drawn.screen, /gradient/);

  const shot = lib.phoneCard(Object.assign({}, p, { photos: ['/assets/products/iphone-17/front.jpg'] }));
  assert.equal(shot.photo, '/assets/products/iphone-17/front.jpg');
  assert.equal(shot.isFold, false);
  assert.equal(shot.isPhone, false);
});

test('a phone without a look or price still makes a card', () => {
  const c = lib.phoneCard({ slug: 'x', name: 'X', prices: [{ colour: 'Black', storage: '128 GB', priceLkr: 99000 }], colours: [] });
  assert.equal(c.isPhone, true);
  assert.equal(c.price, 'Rs 99,000');
  assert.equal(c.priceLkr, 99000);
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
