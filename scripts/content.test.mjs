// Content checks and Product page details (scripts/content.mjs), run with: node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContent, loadContent, productMeta, listedProducts } from './content.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// the smallest content that passes: one phone brand, one accessory category and brand
function base() {
  return {
    site: { showSamples: true },
    store: { name: 'TeleStore' },
    phoneBrands: [{ slug: 'apple', name: 'Apple', series: [] }],
    accessoryCategories: [{ slug: 'power-banks', name: 'Power Banks', types: ['Pocket size'] }],
    accessoryBrands: [{ slug: 'anker', name: 'Anker' }],
    products: [],
    slides: []
  };
}
const phone = (over) => Object.assign({
  slug: 'iphone-17', kind: 'phone', name: 'iPhone 17', brand: 'apple', stock: 'in-stock',
  colours: [{ name: 'Black', hex: '#000000' }, { name: 'Lavender', hex: '#c8bde6' }],
  storage: ['256 GB', '512 GB'], prices: []
}, over);
const accessory = (over) => Object.assign({
  slug: 'anker-pocket-power-bank', kind: 'accessory', name: 'Pocket power bank', brand: 'anker',
  category: 'power-banks', type: 'Pocket size', stock: 'in-stock', prices: []
}, over);

test('the content in the repo passes every check', () => {
  assert.deepEqual(checkContent(loadContent(path.join(ROOT, 'content'))), []);
});

test('good content has no problems', () => {
  const c = base();
  c.products = [phone(), accessory()];
  assert.deepEqual(checkContent(c), []);
});

test('a Product with a brand that does not exist is reported', () => {
  const c = base();
  c.products = [phone({ brand: 'nokia' }), accessory({ brand: 'nokia' })];
  assert.deepEqual(checkContent(c), [
    'iphone-17: phone brand "nokia" does not exist',
    'anker-pocket-power-bank: accessory brand "nokia" does not exist'
  ]);
});

test('an accessory needs a real Accessory category and one of its types', () => {
  const c = base();
  c.products = [accessory({ category: 'toys' }), accessory({ slug: 'b', type: 'Huge' })];
  assert.deepEqual(checkContent(c), [
    'anker-pocket-power-bank: Accessory category "toys" does not exist',
    'b: type "Huge" is not one of Power Banks\'s types'
  ]);
});

test('two Products with the same address are reported', () => {
  const c = base();
  c.products = [phone(), phone()];
  assert.deepEqual(checkContent(c), ['iphone-17: two Products have this address']);
});

test('an address must be lower case letters, numbers and dashes', () => {
  const c = base();
  c.products = [phone({ slug: 'iPhone 17' })];
  assert.deepEqual(checkContent(c), ['iPhone 17: the address may only use a-z, 0-9 and dashes']);
});

test('Stock status must be one of the three', () => {
  const c = base();
  c.products = [phone({ stock: 'few left' })];
  assert.deepEqual(checkContent(c), ['iphone-17: Stock status "few left" must be in-stock, out-of-stock or pre-order']);
});

test('a price row must name a colour and storage the phone has, once each', () => {
  const c = base();
  c.products = [phone({ prices: [
    { colour: 'Black', storage: '256 GB', priceLkr: 389000 },
    { colour: 'Gold', storage: '256 GB', priceLkr: 389000 },
    { colour: 'Black', storage: '1 TB', priceLkr: 389000 },
    { colour: 'Black', storage: '256 GB', priceLkr: 390000 },
    { colour: 'Lavender', storage: '512 GB', priceLkr: -5 }
  ] })];
  assert.deepEqual(checkContent(c), [
    'iphone-17: price for Gold / 256 GB: the phone has no colour "Gold"',
    'iphone-17: price for Black / 1 TB: the phone has no storage "1 TB"',
    'iphone-17: price for Black / 256 GB is listed twice',
    'iphone-17: price for Lavender / 512 GB must be a whole number of rupees, or empty'
  ]);
});

test('Retired Products and, after launch, sample Products are left off the lists', () => {
  const c = base();
  c.products = [phone({ order: 2 }), phone({ slug: 'old', retired: true }), phone({ slug: 's', sample: true, order: 1 })];
  assert.deepEqual(listedProducts(c).map((p) => p.slug), ['s', 'iphone-17']);
  c.site.showSamples = false;
  assert.deepEqual(listedProducts(c).map((p) => p.slug), ['iphone-17']);
});

test('a Product page title, description and preview picture', () => {
  const p = phone({
    tagline: 'The everyday iPhone, refreshed.',
    photos: ['/assets/products/iphone-17/front.jpg'],
    prices: [{ colour: 'Black', storage: '256 GB', priceLkr: 389000 }, { colour: 'Black', storage: '512 GB', priceLkr: 449000 }]
  });
  assert.deepEqual(productMeta(p, { name: 'TeleStore' }, 'https://telestore.example'), {
    title: 'iPhone 17 | TeleStore',
    description: 'The everyday iPhone, refreshed. From Rs 389,000.',
    image: 'https://telestore.example/assets/products/iphone-17/front.jpg',
    url: 'https://telestore.example/product/iphone-17'
  });
});

test('a Product page with no photo, tagline or price still has a sensible description', () => {
  const m = productMeta(accessory({ brandName: 'Anker' }), { name: 'TeleStore' }, '');
  assert.equal(m.title, 'Pocket power bank | TeleStore');
  assert.equal(m.description, 'Pocket power bank at TeleStore. Ask for price.');
  assert.equal(m.image, '');
  assert.equal(m.url, '/product/anker-pocket-power-bank');
});

test('a real phone with more than one colour must name every colour', () => {
  const c = base();
  c.products = [phone({ colours: [{ name: 'Black', hex: '#000' }, { name: '', hex: '#fff' }] }),
    phone({ slug: 's', sample: true, colours: [{ name: '', hex: '#000' }, { name: '', hex: '#fff' }] })];
  assert.deepEqual(checkContent(c), ['iphone-17: colour 2 needs a name']);
});

test('links in slide buttons and social links must be a page, a web address or whatsapp', () => {
  const c = base();
  c.slides = [{ id: 'a', ctas: [{ label: 'Go', href: 'javascript:alert(1)' }, { href: '/accessories' }, { href: 'whatsapp' }, { href: 'https://example.com' }] }];
  c.store.social = { tiktok: 'javascript:alert(1)', facebook: 'https://facebook.com/x', instagram: '' };
  assert.deepEqual(checkContent(c), [
    'slide a: button 1 must link to a page (/...), a web address (https://...) or whatsapp',
    'Store details: the tiktok link must be a web address (https://...), or empty'
  ]);
});

test('Store contact details must be plain numbers and the KOKO logo an uploaded picture, so they can never carry script', () => {
  const good = base();
  good.store = { name: 'TeleStore', phone: { display: '074 135 4166', tel: '+94741354166' }, whatsapp: '94741354166', kokoLogo: '/assets/brands/koko.png' };
  assert.deepEqual(checkContent(good), []);
  const bad = base();
  bad.store = { name: 'TeleStore',
    phone: { display: '<img src=x onerror=alert(1)>', tel: '1" onclick="alert(1)' },
    whatsapp: '947?text=hi', kokoLogo: 'x" onerror="alert(1)' };
  const problems = checkContent(bad).join('\n');
  assert.match(problems, /phone number shown/);
  assert.match(problems, /phone number to call/);
  assert.match(problems, /WhatsApp number/);
  assert.match(problems, /KOKO logo/);
  // an SVG shown with <img> runs no script, so a logo in assets/brands/ may be one
  const svg = base();
  svg.store = { name: 'TeleStore', kokoLogo: '/assets/brands/koko.svg' };
  assert.deepEqual(checkContent(svg), []);
});

test('every Phone brand address opens the Phone brand page, on Vercel and in the local preview', () => {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const addresses = read('content/phone-brands.json').map((b) => b.page).filter(Boolean);
  for (const old of ['/iphone', '/samsung', '/honor']) assert.ok(addresses.includes(old), old + ' keeps working');
  // serve.json is only for the local preview: .vercelignore keeps it off Vercel, where this test also runs
  const files = ['vercel.json', 'serve.json'].filter((f) => f === 'vercel.json' || fs.existsSync(path.join(ROOT, f)));
  for (const file of files) {
    const { rewrites } = read(file);
    for (const page of addresses) {
      assert.equal((rewrites.find((r) => r.source === page) || {}).destination, '/PhoneBrand.dc.html', page + ' in ' + file);
    }
  }
});
