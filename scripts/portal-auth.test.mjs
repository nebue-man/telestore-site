// Content portal sign-in rules (api/_lib/auth.js), run with: node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const auth = createRequire(import.meta.url)('../api/_lib/auth.js');
const FAST = { N: 1024 };   // cheap hashing so the tests run quickly; real hashes use the default cost
const DAY = 24 * 60 * 60 * 1000;
const SECRET = 'test-secret-test-secret-test-secret';

test('a password checks against its own hash and no other', () => {
  const h = auth.hashPassword('correct horse battery', FAST);
  assert.match(h, /^scrypt\$/);
  assert.equal(auth.verifyPassword('correct horse battery', h), true);
  assert.equal(auth.verifyPassword('correct horse batterY', h), false);
  assert.equal(auth.verifyPassword('', h), false);
  assert.notEqual(auth.hashPassword('correct horse battery', FAST), h, 'each hash has its own salt');
});

test('a password shorter than 10 characters is refused', () => {
  assert.throws(() => auth.hashPassword('short', FAST), /at least 10 characters/);
});

const accounts = () => auth.parseAccounts(JSON.stringify([
  { email: 'Owner@Example.com', code: 'E1', role: 'owner', hash: auth.hashPassword('owner password 1', FAST) },
  { email: 'staff@example.com', code: 'E2', role: 'editor', hash: auth.hashPassword('staff password 1', FAST) }
]));

test('accounts come from the secret settings, emails matched without caring about capitals', () => {
  const list = accounts();
  assert.equal(auth.findAccount(list, 'owner@example.com').code, 'E1');
  assert.equal(auth.findAccount(list, ' STAFF@example.com ').role, 'editor');
  assert.equal(auth.findAccount(list, 'nobody@example.com'), null);
});

test('broken account settings are reported, not ignored', () => {
  assert.throws(() => auth.parseAccounts('not json'), /PORTAL_ACCOUNTS/);
  assert.throws(() => auth.parseAccounts(JSON.stringify([{ email: 'a@b.c', code: 'E1', role: 'boss', hash: 'x' }])), /role/);
  assert.equal(auth.parseAccounts('').length, 0);
});

test('a session lasts 7 days', () => {
  const list = accounts(), now = Date.parse('2026-12-14T10:00:00Z');
  const token = auth.signSession(list[1], SECRET, now);
  assert.equal(auth.readSession(token, SECRET, list, now + 6 * DAY).code, 'E2');
  assert.equal(auth.readSession(token, SECRET, list, now + 7 * DAY + 1), null);
});

test('a changed session, a new secret, a removed account or a new password all sign the person out', () => {
  const list = accounts(), now = Date.now();
  const token = auth.signSession(list[1], SECRET, now);
  const [body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify(Object.assign(JSON.parse(Buffer.from(body, 'base64url')), { e: 'owner@example.com' }))).toString('base64url') + '.' + sig;
  assert.equal(auth.readSession(forged, SECRET, list, now), null, 'tampered');
  assert.equal(auth.readSession(token, 'another-secret-another-secret-12345', list, now), null, 'secret rotated');
  assert.equal(auth.readSession(token, SECRET, [list[0]], now), null, 'account removed');
  const newPassword = [list[0], Object.assign({}, list[1], { hash: auth.hashPassword('a new password 2', FAST) })];
  assert.equal(auth.readSession(token, SECRET, newPassword, now), null, 'password changed');
  assert.equal(auth.readSession('garbage', SECRET, list, now), null);
  assert.equal(auth.readSession('', SECRET, list, now), null);
});

test('what each role may do', () => {
  assert.equal(auth.can('editor', 'edit'), true);
  for (const action of ['publish', 'reorder', 'launch', 'accounts']) assert.equal(auth.can('editor', action), false, 'editor ' + action);
  for (const action of ['edit', 'publish', 'reorder', 'launch']) assert.equal(auth.can('publisher', action), true, 'publisher ' + action);
  assert.equal(auth.can('publisher', 'accounts'), false);
  for (const action of ['edit', 'publish', 'reorder', 'launch', 'accounts']) assert.equal(auth.can('owner', action), true, 'owner ' + action);
  assert.equal(auth.can('owner', 'fly'), false);
});
