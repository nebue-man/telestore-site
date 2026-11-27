# TeleStore website

Static site (9 pages). No build step: Vercel serves the files as they are.

## Pages and URLs

Short URLs are mapped to the page files in `vercel.json`.

| URL | File | Page |
| --- | --- | --- |
| `/` | Main.dc.html | Home |
| `/iphone` | iPhone.dc.html | iPhone |
| `/android` | Android.dc.html | Android (brand picker + price sort) |
| `/samsung` | Samsung.dc.html | Samsung |
| `/honor` | Honor.dc.html | Honor |
| `/accessories` | Accessories.dc.html | Accessories |
| `/products` | Products.dc.html | All products |
| `/product` | ProductDetail.dc.html | Product detail |
| `/about` | About.dc.html | About / Contact |

Adding a page: create the `.dc.html` file, add a rewrite to `vercel.json`, and link to its
short URL (e.g. `href="/new-page"`).

## Deploy on Vercel

1. Push this folder to a GitHub repository.
2. In Vercel: **Add New → Project**, import the repository.
3. Framework preset: **Other**. Leave the build command and output directory empty.
4. Click **Deploy**. Each push to the main branch redeploys the site.

The site is served at `https://<project>.vercel.app`. To use your own domain later, add it
under **Project → Settings → Domains**. No file changes are needed.

`start.bat`, `start.sh` and the docs are listed in `.vercelignore`, so they are not uploaded.

## Preview locally

Run `start.bat` (Windows) or `./start.sh` (macOS/Linux), or `npx serve -l 5173 .`, then open
http://localhost:5173. Needs Node.js. `serve.json` holds the same short-URL rewrites as
`vercel.json`; if you add a page, add its rewrite to both files.

## How it works

Each page keeps its design markup in a `<template>` and its data/behaviour in the
`<script type="text/x-dc">` block (`renderVals()` returns the values used by `{{ ... }}`).
`support.js` is a small runtime that renders them (loops, conditions, clicks, sorting).
Images are in `assets/`. Fonts load from Google Fonts.

Placeholders such as [PRICE], [MODEL NAME], [WARRANTY PERIOD] still need real values.
