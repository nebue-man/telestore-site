# Build our own Content portal instead of using Decap or a hosted CMS

Status: accepted, 2026-12-13

## Context

Editors (the site owner and shop staff) need to add real Products, photos, prices, slides and page text
over time, with Drafts they can check on the `dev` preview before a Publisher makes them live. The site
is a static site on Vercel's free plan, its repo is public, and the staff don't have GitHub accounts.

## Decision

We build our own Content portal at `/portal`, inside the same Vercel project. It saves content as data
files in the GitHub repo using a key held only on the server. Drafts go to the `dev` branch, and Publish
copies one item at a time to `main`. Editors sign in with an email and password. For now, accounts are
kept in Vercel's secret settings (environment variables), and the Owner manages them there.

## Alternatives we rejected

- **Decap CMS with GitHub sign-in.** Every Editor would need a GitHub account, and the staff don't have one.
- **Decap CMS through DecapBridge.** Its free plan has Google sign-in, but we couldn't confirm that
  Drafts work with it, and it adds a third party between the staff and the site.
- **Decap Turbo.** Its free plan allows only one editor.
- **Sanity or another hosted CMS.** The content would leave the repo, the site would have to fetch it
  from a vendor, and we'd be bound by a free-tier limit.
- **A Google Sheet.** It's easy to break, has no image handling, and has no Drafts.

## Consequences

- The forms fit TeleStore exactly. An example is the colour × storage price grid, which off-the-shelf
  tools handle badly.
- Keeping the portal secure and working is on us, not a vendor: password hashing, slow sign-in attempts,
  and keeping the GitHub key off the client.
- Content lives as data files in the public repo. Nothing private (customer or Device records) may go in it.
- Commits are made by "TeleStore portal" with Editor codes instead of names. The list of who each code
  is stays in the secret settings.
- Managing accounts in the secret settings means a redeploy for each account change. If the team grows,
  we move accounts to a small database. The portal keeps account handling in one place so that move stays small.
