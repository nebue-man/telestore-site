// The Content portal's server on Vercel: /api/portal?action=... (the actions are in _lib/portal.js).
// Secret settings (Vercel → Settings → Environment Variables), see the README:
//   PORTAL_ACCOUNTS  the accounts, as JSON          PORTAL_SECRET  32+ random characters
//   GITHUB_REPO      owner/name                      GITHUB_TOKEN   Contents read/write on that repo
//   PORTAL_PREVIEW_URL, PORTAL_LIVE_URL              the addresses the portal links to
'use strict';
const { createPortal } = require('./_lib/portal.js');
const { GitHubStore } = require('./_lib/stores.js');

let portal;
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  try {
    portal = portal || createPortal({ store: new GitHubStore({ repo: process.env.GITHUB_REPO, token: process.env.GITHUB_TOKEN }), env: process.env });
  } catch (e) {
    res.status(500).json({ error: e.message });
    return;
  }
  const out = await portal.handle({
    method: req.method,
    action: String((req.query && req.query.action) || ''),
    query: req.query || {},
    body: req.body && typeof req.body === 'object' ? req.body : {},
    headers: req.headers
  });
  if (out.cookies.length) res.setHeader('Set-Cookie', out.cookies);
  res.status(out.status).json(out.body);
};
