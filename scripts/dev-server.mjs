// Local preview of the site and the Content portal: node scripts/dev-server.mjs [folder] [port]
// Drafts are written straight into the folder's content/ (and the site is rebuilt, so they show);
// the "live" copy is kept in <folder>/.portal-local/live. Nothing goes to GitHub.
// Without PORTAL_ACCOUNTS set, one local Owner account is made: owner@localhost / local password
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createPortal } = require('../api/_lib/portal.js');
const { LocalStore } = require('../api/_lib/stores.js');
const auth = require('../api/_lib/auth.js');

import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '..'));
const PORT = +(process.argv[3] || 5173);
const BUILD = path.join(HERE, 'build.mjs');

const build = () => {
  try { execFileSync(process.execPath, [BUILD], { cwd: ROOT, env: Object.assign({}, process.env, { TS_ROOT: ROOT }), stdio: 'inherit' }); }
  catch (e) { console.error('[portal] build failed: the preview shows the last good build'); }
};

const env = Object.assign({}, process.env);
if (!env.PORTAL_ACCOUNTS) {
  env.PORTAL_ACCOUNTS = JSON.stringify([
    { email: 'owner@localhost', name: 'Local owner', code: 'E1', role: 'owner', hash: auth.hashPassword('local password') },
    { email: 'editor@localhost', name: 'Local editor', code: 'E9', role: 'editor', hash: auth.hashPassword('local password') }
  ]);
  console.log('Portal accounts: owner@localhost and editor@localhost, password: local password');
}
env.PORTAL_SECRET = env.PORTAL_SECRET || crypto.randomBytes(32).toString('hex');
env.PORTAL_ASSET_BASE = env.PORTAL_ASSET_BASE || '';
env.PORTAL_PREVIEW_URL = env.PORTAL_PREVIEW_URL || 'http://localhost:' + PORT;

const store = new LocalStore(ROOT);
const commit = store.commit.bind(store);
store.commit = async (branch, changes, message) => {
  await commit(branch, changes, message);
  if (branch === store.branches.draft && changes.some((c) => c.path.startsWith('content/'))) build();
};
const portal = createPortal({ store, env });

const rewrites = JSON.parse(fs.readFileSync(path.join(ROOT, 'serve.json'), 'utf8')).rewrites;
function rewrite(p) {
  if (p === '/portal' || p === '/portal/') return '/portal/index.html';
  for (const r of rewrites) {
    const re = new RegExp('^' + r.source.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$');
    const m = p.match(re);
    if (m) return r.destination.replace(/:(\w+)/g, (_, k) => m.groups[k]);
  }
  return p;
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/portal') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    let body = {};
    try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch (e) { /* refused by the action */ }
    const out = await portal.handle({ method: req.method, action: url.searchParams.get('action') || '', query: Object.fromEntries(url.searchParams), body, headers: req.headers });
    res.writeHead(out.status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'set-cookie': out.cookies });
    res.end(JSON.stringify(out.body));
    return;
  }
  let rel = '';
  try { rel = decodeURIComponent(rewrite(url.pathname)); } catch (e) { /* a broken %-escape: not found */ }
  const file = path.resolve(ROOT, '.' + path.sep + rel);
  // only files inside the folder, and no hidden ones (.git, .env, .portal-local)
  const inside = rel && file.startsWith(ROOT + path.sep) && !path.relative(ROOT, file).split(path.sep).some((part) => part.startsWith('.'));
  if (!inside || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => {   // this computer only, not the shop Wi-Fi
  build();
  console.log('Site:   http://localhost:' + PORT + '\nPortal: http://localhost:' + PORT + '/portal');
});
