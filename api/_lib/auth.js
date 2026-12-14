// Content portal sign-in rules. Accounts live in the PORTAL_ACCOUNTS secret setting (Vercel
// environment variable) as JSON: [{ "email", "code": "E1", "role": "owner|publisher|editor", "hash" }].
// Passwords are kept only as scrypt hashes. Tests: scripts/portal-auth.test.mjs
'use strict';
const crypto = require('node:crypto');

const ROLES = ['owner', 'publisher', 'editor'];
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_PASSWORD = 10;

// 'scrypt$N$r$p$salt$hash' (salt and hash base64url)
function hashPassword(password, opts) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    throw new Error('A password must be at least ' + MIN_PASSWORD + ' characters.');
  }
  const N = (opts && opts.N) || 32768, r = 8, p = 1;
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32, { N, r, p, maxmem: 128 * N * r * 2 });
  return ['scrypt', N, r, p, salt.toString('base64url'), hash.toString('base64url')].join('$');
}

function verifyPassword(password, stored) {
  try {
    const [kind, N, r, p, salt, hash] = String(stored).split('$');
    if (kind !== 'scrypt' || typeof password !== 'string') return false;
    const want = Buffer.from(hash, 'base64url');
    const got = crypto.scryptSync(password, Buffer.from(salt, 'base64url'), want.length, { N: +N, r: +r, p: +p, maxmem: 128 * N * r * 2 });
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  } catch (e) {
    return false;
  }
}

const norm = (email) => String(email || '').trim().toLowerCase();

// the accounts from the secret setting; [] when it is not set, an error when it is broken
function parseAccounts(json) {
  if (!json) return [];
  let list;
  try { list = JSON.parse(json); } catch (e) { throw new Error('PORTAL_ACCOUNTS is not valid JSON.'); }
  if (!Array.isArray(list)) throw new Error('PORTAL_ACCOUNTS must be a list of accounts.');
  return list.map((a, i) => {
    if (!a || !a.email || !a.code || !a.hash) throw new Error('PORTAL_ACCOUNTS account ' + (i + 1) + ' needs email, code and hash.');
    if (!ROLES.includes(a.role)) throw new Error('PORTAL_ACCOUNTS account ' + (i + 1) + ': role must be owner, publisher or editor.');
    return { email: norm(a.email), name: a.name || '', code: String(a.code), role: a.role, hash: String(a.hash) };
  });
}

function findAccount(list, email) {
  const e = norm(email);
  return list.find((a) => a.email === e) || null;
}

// a short fingerprint of the password hash: a new password changes it, which ends old sessions
const fingerprint = (hash) => crypto.createHash('sha256').update(hash).digest('base64url').slice(0, 12);
const sign = (body, secret) => crypto.createHmac('sha256', secret).update(body).digest('base64url');

function signSession(account, secret, now) {
  const body = Buffer.from(JSON.stringify({ e: account.email, x: now + SESSION_MS, f: fingerprint(account.hash) })).toString('base64url');
  return body + '.' + sign(body, secret);
}

// the signed-in account, or null when the session is missing, changed, expired or no longer valid
function readSession(token, secret, accounts, now) {
  try {
    const [body, sig] = String(token || '').split('.');
    if (!body || !sig) return null;
    const want = Buffer.from(sign(body, secret)), got = Buffer.from(sig);
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
    const s = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!(s.x > now)) return null;
    const account = findAccount(accounts, s.e);
    if (!account || fingerprint(account.hash) !== s.f) return null;
    return account;
  } catch (e) {
    return null;
  }
}

// what each role may do: every Editor edits and saves Drafts; Publishers also publish, reorder and
// flip the launch switch; only the Owner works with accounts
const RIGHTS = {
  editor: ['edit'],
  publisher: ['edit', 'publish', 'reorder', 'launch'],
  owner: ['edit', 'publish', 'reorder', 'launch', 'accounts']
};
function can(role, action) { return (RIGHTS[role] || []).includes(action); }

module.exports = { hashPassword, verifyPassword, parseAccounts, findAccount, signSession, readSession, can, SESSION_MS, MIN_PASSWORD };
