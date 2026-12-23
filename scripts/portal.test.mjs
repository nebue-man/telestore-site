// Content portal server actions (api/_lib/portal.js) against an in-memory repo, run with:
// node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createPortal } = require('../api/_lib/portal.js');
const { MemoryStore } = require('../api/_lib/stores.js');
const auth = require('../api/_lib/auth.js');

const FAST = { N: 1024 };
const SECRET = 'portal-test-secret-portal-test-secret';
const ACCOUNTS = JSON.stringify([
  { email: 'owner@example.com', name: 'Owner', code: 'E1', role: 'owner', hash: auth.hashPassword('owner password 1', FAST) },
  { email: 'pub@example.com', name: 'Publisher Person', code: 'E2', role: 'publisher', hash: auth.hashPassword('pub password 12', FAST) },
  { email: 'ed@example.com', name: 'Editor Person', code: 'E3', role: 'editor', hash: auth.hashPassword('ed password 123', FAST) }
]);
const PASSWORDS = { owner: ['owner@example.com', 'owner password 1'], pub: ['pub@example.com', 'pub password 12'], ed: ['ed@example.com', 'ed password 123'] };

const j = (v) => JSON.stringify(v, null, 2) + '\n';
const iphone = { slug: 'iphone-17', kind: 'phone', name: 'iPhone 17', brand: 'apple', stock: 'in-stock', colours: [], storage: [], prices: [], order: 1 };
const charger = { slug: 'anker-gan', kind: 'accessory', name: 'GaN charger', brand: 'anker', category: 'chargers', type: 'Wall', stock: 'in-stock', prices: [], order: 2 };
function seed() {
  const files = {
    'content/site.json': j({ showSamples: true }),
    'content/store.json': j({ name: 'TeleStore' }),
    'content/pages.json': j({ home: { title: 'Hi' } }),
    'content/phone-brands.json': j([{ slug: 'apple', name: 'Apple', series: [] }]),
    'content/accessory-categories.json': j([{ slug: 'chargers', name: 'Chargers', types: ['Wall'] }]),
    'content/accessory-brands.json': j([{ slug: 'anker', name: 'Anker' }]),
    'content/products/iphone-17.json': j(iphone),
    'content/products/anker-gan.json': j(charger),
    'content/slides/welcome.json': j({ id: 'welcome', title: 'Welcome', order: 0 }),
    'index.html': '<p>site</p>'
  };
  return new MemoryStore({ main: files, dev: files });
}

async function setup() {
  const store = seed();
  const sleeps = [];
  const portal = createPortal({ store, env: { PORTAL_ACCOUNTS: ACCOUNTS, PORTAL_SECRET: SECRET }, sleep: async (ms) => { sleeps.push(ms); }, now: () => Date.parse('2026-12-14T10:00:00Z') });
  const cookies = {};
  const call = async (action, { body, as, method, header = true, query } = {}) => {
    const headers = header ? { 'x-portal': '1' } : {};
    if (as) headers.cookie = cookies[as];
    return portal.handle({ method: method || (body ? 'POST' : 'GET'), action, query: query || {}, body, headers });
  };
  for (const who of Object.keys(PASSWORDS)) {
    const r = await call('login', { body: { email: PASSWORDS[who][0], password: PASSWORDS[who][1] } });
    assert.equal(r.status, 200, 'login ' + who);
    cookies[who] = r.cookies[0].split(';')[0];
  }
  sleeps.length = 0;
  return { store, call, sleeps };
}
const read = async (store, branch, path) => { const f = await store.read(branch, path); return f && JSON.parse(f.buffer.toString('utf8')); };

test('a request without the portal header is refused', async () => {
  const { call } = await setup();
  const r = await call('save', { as: 'pub', header: false, body: { path: 'content/products/iphone-17.json', content: iphone } });
  assert.equal(r.status, 403);
});

test('signing in: a wrong password is refused, slowly, and the right one gives a session', async () => {
  const { call, sleeps } = await setup();
  const bad = await call('login', { body: { email: 'ed@example.com', password: 'wrong password' } });
  assert.equal(bad.status, 401);
  assert.ok(sleeps.some((ms) => ms >= 1000), 'every sign-in attempt waits');
  const me = await call('me', { as: 'ed' });
  assert.deepEqual(me.body, { email: 'ed@example.com', name: 'Editor Person', code: 'E3', role: 'editor' });
  const cookie = (await call('login', { body: { email: 'ed@example.com', password: 'ed password 123' } })).cookies[0];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Secure/);
});

test('signing out ends the session cookie; without a session nothing can be read', async () => {
  const { call } = await setup();
  const out = await call('logout', { as: 'ed', body: {} });
  assert.match(out.cookies[0], /Max-Age=0/);
  assert.equal((await call('overview')).status, 401);
});

test('Save draft changes only dev, under the Editor\'s code and without their name', async () => {
  const { store, call } = await setup();
  const r = await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', content: Object.assign({}, iphone, { tagline: 'New words' }) } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await read(store, 'dev', 'content/products/iphone-17.json')).tagline, 'New words');
  assert.equal((await read(store, 'main', 'content/products/iphone-17.json')).tagline, undefined);
  const msg = store.commits.at(-1).message;
  assert.match(msg, /^E3: /);
  assert.doesNotMatch(msg, /Editor Person|ed@example/);
});

test('the overview says which items are Live, Draft or New', async () => {
  const { call } = await setup();
  await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', content: Object.assign({}, iphone, { tagline: 'x' }) } });
  await call('save', { as: 'ed', body: { path: 'content/products/iphone-18.json', create: true, content: Object.assign({}, iphone, { slug: 'iphone-18', name: 'iPhone 18' }) } });
  const r = await call('overview', { as: 'ed' });
  const status = Object.fromEntries(r.body.products.map((p) => [p.slug, p.status]));
  assert.deepEqual(status, { 'iphone-17': 'draft', 'iphone-18': 'new', 'anker-gan': 'live' });
  assert.equal(r.body.products.find((p) => p.slug === 'iphone-17').name, 'iPhone 17');
  assert.equal(r.body.documents.find((d) => d.path === 'content/store.json').status, 'live');
});

test('Editors cannot publish, reorder, flip the launch switch or work with accounts', async () => {
  const { call } = await setup();
  assert.equal((await call('publish', { as: 'ed', body: { path: 'content/products/iphone-17.json' } })).status, 403);
  assert.equal((await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', content: iphone, publish: true } })).status, 403);
  assert.equal((await call('reorder', { as: 'ed', body: { items: [{ path: 'content/products/iphone-17.json', order: 5 }] } })).status, 403);
  assert.equal((await call('save', { as: 'ed', body: { path: 'content/site.json', content: { showSamples: false } } })).status, 403);
  assert.equal((await call('hash', { as: 'ed', body: { password: 'some password 1' } })).status, 403);
  assert.equal((await call('hash', { as: 'pub', body: { password: 'some password 1' } })).status, 403);
});

test('Publish copies the Draft and its new photos to main', async () => {
  const { store, call } = await setup();
  const up = await call('upload', { as: 'ed', body: { folder: 'products/iphone-17', name: 'Front View.JPG', data: Buffer.from('jpegbytes').toString('base64') } });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  assert.match(up.body.path, /^\/assets\/products\/iphone-17\/front-view-[a-z0-9]+\.jpg$/);
  assert.equal(await store.read('main', up.body.path.slice(1)), null);
  await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', content: Object.assign({}, iphone, { photos: [up.body.path] }) } });
  const r = await call('publish', { as: 'pub', body: { path: 'content/products/iphone-17.json' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual((await read(store, 'main', 'content/products/iphone-17.json')).photos, [up.body.path]);
  assert.equal((await store.read('main', up.body.path.slice(1))).buffer.toString(), 'jpegbytes');
  const over = await call('overview', { as: 'pub' });
  assert.equal(over.body.products.find((p) => p.slug === 'iphone-17').status, 'live');
});

test('Save and publish writes both branches at once (Publishers only)', async () => {
  const { store, call } = await setup();
  const r = await call('save', { as: 'pub', body: { path: 'content/products/anker-gan.json', content: Object.assign({}, charger, { prices: [{ priceLkr: 4500 }] }), publish: true } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await read(store, 'main', 'content/products/anker-gan.json')).prices[0].priceLkr, 4500);
  assert.equal((await read(store, 'dev', 'content/products/anker-gan.json')).prices[0].priceLkr, 4500);
});

test('content that breaks the rules is refused with the reasons, and nothing is written', async () => {
  const { store, call } = await setup();
  const before = store.commits.length;
  const r = await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', content: Object.assign({}, iphone, { brand: 'nokia' }) } });
  assert.equal(r.status, 422);
  assert.deepEqual(r.body.problems, ['iphone-17: phone brand "nokia" does not exist']);
  assert.equal(store.commits.length, before);
});

test('a Draft that needs something not yet live cannot be published until that is', async () => {
  const { call } = await setup();
  await call('save', { as: 'ed', body: { path: 'content/accessory-brands.json', content: [{ slug: 'anker', name: 'Anker' }, { slug: 'jbl', name: 'JBL' }] } });
  await call('save', { as: 'ed', body: { path: 'content/products/anker-gan.json', content: Object.assign({}, charger, { brand: 'jbl' }) } });
  const r = await call('publish', { as: 'pub', body: { path: 'content/products/anker-gan.json' } });
  assert.equal(r.status, 422);
  assert.match(r.body.problems[0], /accessory brand "jbl" does not exist/);
  assert.equal((await call('publish', { as: 'pub', body: { path: 'content/accessory-brands.json' } })).status, 200);
  assert.equal((await call('publish', { as: 'pub', body: { path: 'content/products/anker-gan.json' } })).status, 200);
});

test('Discard draft puts the live version back on dev; a new item disappears', async () => {
  const { store, call } = await setup();
  await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', content: Object.assign({}, iphone, { tagline: 'x' }) } });
  await call('save', { as: 'ed', body: { path: 'content/products/iphone-18.json', create: true, content: Object.assign({}, iphone, { slug: 'iphone-18', name: 'iPhone 18' }) } });
  assert.equal((await call('discard', { as: 'ed', body: { path: 'content/products/iphone-17.json' } })).status, 200);
  assert.equal((await call('discard', { as: 'ed', body: { path: 'content/products/iphone-18.json' } })).status, 200);
  assert.equal((await read(store, 'dev', 'content/products/iphone-17.json')).tagline, undefined);
  assert.equal(await store.read('dev', 'content/products/iphone-18.json'), null);
});

test('a new Product cannot take an address already in use, and a live one cannot be created twice', async () => {
  const { call } = await setup();
  const r = await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', create: true, content: iphone } });
  assert.equal(r.status, 409);
  const mismatch = await call('save', { as: 'ed', body: { path: 'content/products/iphone-19.json', create: true, content: Object.assign({}, iphone, { slug: 'iphone-20' }) } });
  assert.equal(mismatch.status, 422);
});

test('only content files can be written', async () => {
  const { call } = await setup();
  for (const path of ['index.html', 'content/../index.html', 'content/products/x/y.json', 'api/portal.js', 'content/products/Bad Name.json']) {
    const r = await call('save', { as: 'pub', body: { path, content: {} } });
    assert.equal(r.status, 400, path);
  }
});

test('Reorder changes only the order, on both branches, and leaves other Draft changes alone', async () => {
  const { store, call } = await setup();
  await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', content: Object.assign({}, iphone, { tagline: 'half written' }) } });
  const r = await call('reorder', { as: 'pub', body: { items: [{ path: 'content/products/iphone-17.json', order: 9 }, { path: 'content/products/anker-gan.json', order: 1 }] } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const live = await read(store, 'main', 'content/products/iphone-17.json');
  assert.equal(live.order, 9);
  assert.equal(live.tagline, undefined, 'the Draft text did not go live');
  assert.equal((await read(store, 'dev', 'content/products/iphone-17.json')).tagline, 'half written');
  assert.equal((await read(store, 'dev', 'content/products/iphone-17.json')).order, 9);
});

test('a slide can be deleted as a Draft and the deletion published; Products are never deleted', async () => {
  const { store, call } = await setup();
  assert.equal((await call('delete', { as: 'ed', body: { path: 'content/products/iphone-17.json' } })).status, 400);
  assert.equal((await call('delete', { as: 'ed', body: { path: 'content/slides/welcome.json' } })).status, 200);
  assert.equal(await store.read('dev', 'content/slides/welcome.json'), null);
  assert.ok(await store.read('main', 'content/slides/welcome.json'));
  const over = await call('overview', { as: 'ed' });
  assert.equal(over.body.slides.find((s) => s.id === 'welcome').status, 'deleted');
  assert.equal((await call('publish', { as: 'pub', body: { path: 'content/slides/welcome.json' } })).status, 200);
  assert.equal(await store.read('main', 'content/slides/welcome.json'), null);
});

test('uploads: only pictures and short videos, of a sensible size', async () => {
  const { call } = await setup();
  const up = (name, bytes) => call('upload', { as: 'ed', body: { folder: 'slides', name, data: Buffer.alloc(bytes).toString('base64') } });
  assert.equal((await up('a.exe', 10)).status, 400);
  assert.equal((await up('a.html', 10)).status, 400);
  assert.equal((await up('big.jpg', 3 * 1024 * 1024 + 1)).status, 413);
  assert.equal((await up('ok.webp', 10)).status, 200);
  assert.equal((await call('upload', { as: 'ed', body: { folder: '../api', name: 'a.jpg', data: 'AA==' } })).status, 400);
});

test('the Owner can turn a password into the line for the secret settings', async () => {
  const { call } = await setup();
  const r = await call('hash', { as: 'owner', body: { password: 'brand new password' } });
  assert.equal(r.status, 200);
  assert.equal(auth.verifyPassword('brand new password', r.body.hash), true);
  assert.equal((await call('hash', { as: 'owner', body: { password: 'short' } })).status, 422);
  const list = await call('accounts', { as: 'owner' });
  assert.deepEqual(list.body.accounts.map((a) => a.code + ' ' + a.role), ['E1 owner', 'E2 publisher', 'E3 editor']);
  assert.ok(list.body.accounts.every((a) => !('hash' in a)), 'no password hashes leave the server');
  assert.equal((await call('accounts', { as: 'pub' })).status, 403);
});

test('SVG files can\'t be uploaded: they can carry script that would run on the site', async () => {
  const { call } = await setup();
  const r = await call('upload', { as: 'ed', body: { folder: 'brands', name: 'logo.svg', data: Buffer.from('<svg/>').toString('base64') } });
  assert.equal(r.status, 400);
});

test('Publish copies only real asset files, never a path that climbs out of assets/', async () => {
  const { store, call } = await setup();
  await store.commit('dev', [{ path: 'vercel.json', buffer: '{"hacked":true}' }], 'x');
  await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', content: Object.assign({}, iphone, { photos: ['/assets/../vercel.json', 'assets/x/../../vercel.json'] }) } });
  await call('publish', { as: 'pub', body: { path: 'content/products/iphone-17.json' } });
  assert.equal(await store.read('main', 'vercel.json'), null);
});

test('someone else\'s newer Draft is not overwritten by an older copy', async () => {
  const { call } = await setup();
  const opened = (await call('item', { as: 'ed', query: { path: 'content/products/iphone-17.json' } })).body.draftSha;
  assert.ok(opened);
  assert.equal((await call('save', { as: 'pub', body: { path: 'content/products/iphone-17.json', baseSha: opened, content: Object.assign({}, iphone, { tagline: 'first' }) } })).status, 200);
  const late = await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', baseSha: opened, content: Object.assign({}, iphone, { tagline: 'second' }) } });
  assert.equal(late.status, 409);
});

test('Discard and delete are refused when other Drafts still need the item', async () => {
  const { store, call } = await setup();
  await call('save', { as: 'ed', body: { path: 'content/accessory-brands.json', content: [{ slug: 'anker', name: 'Anker' }, { slug: 'jbl', name: 'JBL' }] } });
  await call('save', { as: 'ed', body: { path: 'content/products/anker-gan.json', content: Object.assign({}, charger, { brand: 'jbl' }) } });
  const r = await call('discard', { as: 'ed', body: { path: 'content/accessory-brands.json' } });
  assert.equal(r.status, 422);
  assert.match(r.body.problems[0], /jbl/);
  assert.equal((await read(store, 'dev', 'content/accessory-brands.json')).length, 2);
});

test('Publish copies only pictures and videos, never the site\'s own code from the draft branch', async () => {
  const { store, call } = await setup();
  await store.commit('main', [{ path: 'assets/cart.js', buffer: 'live code' }, { path: 'assets/cart.css', buffer: 'live css' }], 'x');
  await store.commit('dev', [{ path: 'assets/cart.js', buffer: 'unfinished code' }, { path: 'assets/cart.css', buffer: 'unfinished css' },
    { path: 'assets/products/iphone-17/a.webp', buffer: 'webp' }], 'x');
  await call('save', { as: 'ed', body: { path: 'content/products/iphone-17.json', content: Object.assign({}, iphone,
    { photos: ['/assets/products/iphone-17/a.webp'], tagline: '/assets/cart.js', highlights: [{ label: 'x', value: 'assets/cart.css' }] }) } });
  assert.equal((await call('publish', { as: 'pub', body: { path: 'content/products/iphone-17.json' } })).status, 200);
  assert.equal((await store.read('main', 'assets/cart.js')).buffer.toString(), 'live code');
  assert.equal((await store.read('main', 'assets/cart.css')).buffer.toString(), 'live css');
  assert.equal((await store.read('main', 'assets/products/iphone-17/a.webp')).buffer.toString(), 'webp');
});
