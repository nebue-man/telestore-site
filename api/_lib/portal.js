// The Content portal's server actions, free of any web framework: handle(request) -> response.
// api/portal.js connects it to Vercel; scripts/dev-server.mjs to the local preview.
// Drafts are saved on the draft branch (dev); Publish copies one item, and the photos it uses, to
// the live branch (main). Tests: scripts/portal.test.mjs
'use strict';
const auth = require('./auth.js');
const rules = require('./content-rules.js');

const COOKIE = 'ts_portal';
const LOGIN_WAIT_MS = 1500;          // every sign-in attempt takes at least this long
const MAX_UPLOAD = 3 * 1024 * 1024;  // after the browser has shrunk it; sent as base64 (x1.37) under Vercel's 4.5 MB limit
// no SVG: an SVG can carry script, which would run on the same site as the portal
const UPLOAD_TYPES = { jpg: 1, jpeg: 1, png: 1, webp: 1, gif: 1, mp4: 1 };
// what Publish may copy from the draft branch to the live one: pictures and videos, never code
// (.js, .css, .html, .json). SVG is allowed here only for the brand logos added in the repo, since
// uploads refuse it; the pages show those with <img>, where an SVG runs no script.
const PUBLISH_TYPES = Object.assign({ svg: 1 }, UPLOAD_TYPES);

class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
const fail = (status, message, extra) => { throw new HttpError(status, message, extra); };

const DOC_PATHS = Object.values(rules.DOCUMENTS);
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// checked when the email is unknown, so that takes as long as a wrong password
let dummyHash;
const dummy = () => dummyHash || (dummyHash = auth.hashPassword('not a real password'));
dummy();   // made now, so the first unknown email doesn't take longer than the rest

// what kind of content file a path is, or a 400 when the portal may not write there
function kindOf(p) {
  if (typeof p !== 'string') fail(400, 'No file given.');
  if (DOC_PATHS.includes(p)) return 'document';
  const m = p.match(/^content\/(products|slides)\/([^/]+)\.json$/);
  if (m && SLUG.test(m[2])) return m[1] === 'products' ? 'product' : 'slide';
  fail(400, 'The portal can only change files in content/.');
}
const idOf = (p) => p.replace(/^.*\//, '').replace(/\.json$/, '');
const text = (v) => JSON.stringify(v, null, 2) + '\n';
const parse = (f) => (f ? JSON.parse(f.buffer.toString('utf8')) : null);

// every picture or video path a piece of content uses ('/assets/...'); other files are left out
function assetsIn(value, out = new Set()) {
  if (typeof value === 'string') {
    // folders of letters, digits and dashes only, so a path can never climb out of assets/ with ..
    const ext = (value.match(/\.([a-z0-9]+)$/i) || [])[1];
    if (/^\/?assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.[a-z0-9]+$/i.test(value) && !/\.\./.test(value) &&
      ext && PUBLISH_TYPES[ext.toLowerCase()]) out.add(value.replace(/^\//, ''));
  } else if (Array.isArray(value)) value.forEach((v) => assetsIn(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => assetsIn(v, out));
  return out;
}

function cookieHeader(value, maxAge) {
  return COOKIE + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + maxAge;
}
function readCookie(header) {
  const m = String(header || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]*)'));
  return m ? m[1] : '';
}

function createPortal({ store, env, sleep, now }) {
  sleep = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  now = now || Date.now;
  const { draft: DRAFT, live: LIVE } = store.branches;

  function accounts() {
    try { return auth.parseAccounts(env.PORTAL_ACCOUNTS); } catch (e) { fail(500, e.message); }
  }
  function secret() {
    if (!env.PORTAL_SECRET || env.PORTAL_SECRET.length < 32) fail(500, 'PORTAL_SECRET must be set to at least 32 random characters.');
    return env.PORTAL_SECRET;
  }
  function who(req, action) {
    const me = auth.readSession(readCookie(req.headers.cookie), secret(), accounts(), now());
    if (!me) fail(401, 'Please sign in.');
    if (action && !auth.can(me.role, action)) fail(403, 'Your account can’t do that. Ask a Publisher.');
    return me;
  }

  // the whole content of a branch, read in three requests
  async function loadBranch(branch) {
    const files = {};
    for (const dir of ['content', rules.COLLECTIONS.products, rules.COLLECTIONS.slides]) {
      for (const f of await store.readDir(branch, dir)) if (f.path.endsWith('.json')) files[f.path] = f.text;
    }
    return files;
  }
  // the problems the content of a branch would have with one file changed (value null removes it)
  function problemsWith(files, p, value) {
    const next = Object.assign({}, files);
    if (value == null) delete next[p]; else next[p] = text(value);
    try { return rules.checkContent(rules.contentFromFiles(next)); } catch (e) { return [e.message]; }
  }

  const commitMsg = (me, verb, p) => me.code + ': ' + verb + ' ' + p;

  const actions = {
    async login(req) {
      const b = req.body || {};
      const list = accounts();
      const account = auth.findAccount(list, b.email);
      // check a password even for an unknown email, so both take the same time
      const started = Date.now();
      const ok = auth.verifyPassword(String(b.password || ''), account ? account.hash : dummy()) && !!account;
      // every attempt ends at the same time after it started, however long the check took
      await sleep(Math.max(0, LOGIN_WAIT_MS - (Date.now() - started)));
      if (!ok) fail(401, 'That email and password don’t match.');
      return { body: { ok: true }, cookies: [cookieHeader(auth.signSession(account, secret(), now()), auth.SESSION_MS / 1000)] };
    },

    async logout() {
      return { body: { ok: true }, cookies: [cookieHeader('', 0)] };
    },

    async me(req) {
      const me = who(req);
      return { body: { email: me.email, name: me.name, code: me.code, role: me.role } };
    },

    async config(req) {
      who(req);
      // assetBase: where Draft photos can be seen before they are live (the public repo's raw files)
      const assetBase = env.PORTAL_ASSET_BASE != null ? env.PORTAL_ASSET_BASE
        : env.GITHUB_REPO ? 'https://raw.githubusercontent.com/' + env.GITHUB_REPO + '/' + DRAFT : '';
      return { body: { previewUrl: env.PORTAL_PREVIEW_URL || '', liveUrl: env.PORTAL_LIVE_URL || '', draftBranch: DRAFT, liveBranch: LIVE, assetBase } };
    },

    // every item with its status: live, draft (changed since it went live), new (never live) or
    // deleted (a Draft deletion waiting to be published)
    async overview(req) {
      who(req);
      const [draft, live] = [{}, {}];
      for (const [branch, into] of [[DRAFT, draft], [LIVE, live]]) {
        for (const dir of ['content', rules.COLLECTIONS.products, rules.COLLECTIONS.slides]) {
          for (const f of await store.readDir(branch, dir)) if (f.path.endsWith('.json')) into[f.path] = f;
        }
      }
      const status = (p) => (!draft[p] ? 'deleted' : !live[p] ? 'new' : draft[p].sha === live[p].sha ? 'live' : 'draft');
      const items = (dir) => [...new Set(Object.keys(draft).concat(Object.keys(live)))].filter((p) => p.startsWith(dir + '/')).sort();
      const val = (p) => { try { return JSON.parse((draft[p] || live[p]).text); } catch (e) { return {}; } };
      return {
        body: {
          documents: DOC_PATHS.map((p) => ({ path: p, status: status(p) })),
          products: items(rules.COLLECTIONS.products).map((p) => {
            const v = val(p);
            return { path: p, slug: idOf(p), name: v.name || idOf(p), kind: v.kind, brand: v.brand, category: v.category,
              order: v.order ?? 0, retired: !!v.retired, sample: !!v.sample, stock: v.stock, status: status(p) };
          }).sort(rules.byOrder),
          slides: items(rules.COLLECTIONS.slides).map((p) => {
            const v = val(p);
            return { path: p, id: idOf(p), title: v.title || idOf(p), order: v.order ?? 0, startDate: v.startDate || '', endDate: v.endDate || '', status: status(p) };
          }).sort(rules.byOrder)
        }
      };
    },

    // one item as it is on each branch
    async item(req) {
      who(req);
      const p = req.query.path;
      kindOf(p);
      const [d, l] = await Promise.all([store.read(DRAFT, p), store.read(LIVE, p)]);
      if (!d && !l) fail(404, 'No such item.');
      return { body: { path: p, draft: parse(d), live: parse(l), draftSha: d ? d.sha : null } };
    },

    // Save draft, or with publish: true (Publishers), Save and publish
    async save(req) {
      const b = req.body || {};
      const kind = kindOf(b.path);
      const me = who(req, b.publish ? 'publish' : 'edit');
      if (b.path === rules.DOCUMENTS.site) who(req, 'launch');
      const value = b.content;
      if (value == null || typeof value !== 'object') fail(400, 'Nothing to save.');

      if (kind !== 'document') {
        const id = idOf(b.path);
        if ((kind === 'product' ? value.slug : value.id) !== id) fail(422, 'The address must stay ' + id + '.', { problems: ['the address must stay ' + id] });
        if (b.create && ((await store.read(DRAFT, b.path)) || (await store.read(LIVE, b.path)))) fail(409, 'Something already uses the address ' + id + '.');
      }
      // baseSha: the Draft the person opened; if someone saved since, don't overwrite their work
      if (b.baseSha) {
        const now = await store.read(DRAFT, b.path);
        if (now && now.sha !== b.baseSha) fail(409, 'Someone else saved this while you had it open. Copy your changes somewhere, reload the page and make them again.');
      }
      const branches = b.publish ? [DRAFT, LIVE] : [DRAFT];
      for (const branch of branches) {
        const problems = problemsWith(await loadBranch(branch), b.path, value);
        if (problems.length) fail(422, 'This can’t be saved yet.', { problems });
      }
      const change = [{ path: b.path, buffer: text(value) }];
      await store.commit(DRAFT, change, commitMsg(me, 'Draft', b.path));
      if (b.publish) await store.commit(LIVE, change.concat(await assetChanges(value)), commitMsg(me, 'Publish', b.path));
      return { body: { ok: true } };
    },

    // copy one Draft (or a Draft deletion) to the live branch, with the photos it uses
    async publish(req) {
      const b = req.body || {};
      kindOf(b.path);
      const me = who(req, 'publish');
      const d = await store.read(DRAFT, b.path);
      const value = parse(d);
      const problems = problemsWith(await loadBranch(LIVE), b.path, value);
      if (problems.length) fail(422, 'Publish what this needs first.', { problems });
      const changes = [{ path: b.path, buffer: d ? d.buffer : null }];
      if (!d && !(await store.read(LIVE, b.path))) fail(404, 'No such item.');
      await store.commit(LIVE, changes.concat(value ? await assetChanges(value) : []), commitMsg(me, d ? 'Publish' : 'Publish deletion of', b.path));
      return { body: { ok: true } };
    },

    // throw away a Draft: dev gets the live version back (a never-published item disappears)
    async discard(req) {
      const b = req.body || {};
      kindOf(b.path);
      const me = who(req, 'edit');
      const l = await store.read(LIVE, b.path);
      const problems = problemsWith(await loadBranch(DRAFT), b.path, parse(l));
      if (problems.length) fail(422, 'Other Drafts still need this. Change or discard them first.', { problems });
      await store.commit(DRAFT, [{ path: b.path, buffer: l ? l.buffer : null }], commitMsg(me, 'Discard draft of', b.path));
      return { body: { ok: true } };
    },

    // a slide can be removed (as a Draft, published like any other change); Products never are
    async delete(req) {
      const b = req.body || {};
      if (kindOf(b.path) !== 'slide') fail(400, 'Only slides can be deleted. Mark a Product Retired instead.');
      const me = who(req, 'edit');
      const problems = problemsWith(await loadBranch(DRAFT), b.path, null);
      if (problems.length) fail(422, 'This can’t be deleted yet.', { problems });
      await store.commit(DRAFT, [{ path: b.path, buffer: null }], commitMsg(me, 'Delete', b.path));
      return { body: { ok: true } };
    },

    // drag-and-drop order: only the order field changes, on both branches, so other Drafts stay Drafts
    async reorder(req) {
      const b = req.body || {};
      const me = who(req, 'reorder');
      const items = Array.isArray(b.items) ? b.items : [];
      for (const it of items) {
        if (kindOf(it.path) === 'document' || !Number.isFinite(it.order)) fail(400, 'Only Products and slides have an order.');
      }
      for (const branch of [DRAFT, LIVE]) {
        const changes = [];
        for (const it of items) {
          const f = await store.read(branch, it.path);
          if (!f) continue;
          const v = parse(f);
          if (v.order === it.order) continue;
          v.order = it.order;
          changes.push({ path: it.path, buffer: text(v) });
        }
        if (changes.length) await store.commit(branch, changes, me.code + ': Reorder ' + changes.length + ' items');
      }
      return { body: { ok: true } };
    },

    // a photo or video for a Draft; it goes live when an item that uses it is published
    async upload(req) {
      const b = req.body || {};
      const me = who(req, 'edit');
      const folder = String(b.folder || '');
      if (!/^[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(folder)) fail(400, 'Unknown folder.');
      const m = String(b.name || '').toLowerCase().match(/^(.*?)\.([a-z0-9]+)$/);
      if (!m || !UPLOAD_TYPES[m[2]]) fail(400, 'Only JPG, PNG, WebP and GIF pictures and MP4 videos can be uploaded.');
      const data = Buffer.from(String(b.data || ''), 'base64');
      if (!data.length) fail(400, 'The file is empty.');
      if (data.length > MAX_UPLOAD) fail(413, 'The file is over 3 MB, even after shrinking.');
      // a new name every time: browsers keep pictures for a long time under the same name
      const base = m[1].replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'file';
      const p = 'assets/' + folder + '/' + base + '-' + Math.random().toString(36).slice(2, 8) + '.' + (m[2] === 'jpeg' ? 'jpg' : m[2]);
      await store.commit(DRAFT, [{ path: p, buffer: data }], me.code + ': Upload ' + p);
      return { body: { path: '/' + p } };
    },

    // the accounts in the secret settings, without their passwords (Owner only)
    async accounts(req) {
      who(req, 'accounts');
      return { body: { accounts: accounts().map((a) => ({ email: a.email, name: a.name, code: a.code, role: a.role })) } };
    },

    // the Owner's helper: a password in, the line for PORTAL_ACCOUNTS out
    async hash(req) {
      who(req, 'accounts');
      try {
        return { body: { hash: auth.hashPassword(String((req.body || {}).password || '')) } };
      } catch (e) {
        fail(422, e.message);
      }
    }
  };

  // the photos and videos an item uses that the live branch doesn't have yet (or has differently)
  async function assetChanges(value) {
    const out = [];
    for (const p of assetsIn(value)) {
      const d = await store.read(DRAFT, p);
      if (!d) continue;
      const l = await store.read(LIVE, p);
      if (!l || l.sha !== d.sha) out.push({ path: p, buffer: d.buffer });
    }
    return out;
  }

  // req: { method, action, query, body, headers } -> { status, body, cookies }
  async function handle(req) {
    try {
      const fn = Object.prototype.hasOwnProperty.call(actions, req.action) && actions[req.action];
      if (!fn) fail(404, 'Unknown action.');
      const reads = ['me', 'config', 'overview', 'item', 'accounts'];
      if (reads.includes(req.action) ? req.method !== 'GET' : req.method !== 'POST') fail(405, 'Wrong method.');
      // only the portal's own pages send this header; other sites can't make a browser add it
      if (req.method === 'POST' && req.headers['x-portal'] !== '1') fail(403, 'Refused.');
      const out = await fn(req);
      return { status: 200, body: out.body, cookies: out.cookies || [] };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, body: Object.assign({ error: e.message }, e.extra || {}), cookies: [] };
      console.error('[portal]', e);
      return { status: 500, body: { error: 'Something went wrong on the server. Try again in a moment.' }, cookies: [] };
    }
  }

  return { handle };
}

module.exports = { createPortal, assetsIn };
