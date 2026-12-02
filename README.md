# TeleStore website

Static site (11 pages). No build step: Vercel serves the files as they are.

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
| `/accessories/chargers-cables`, `/accessories/earbuds-audio`, `/accessories/cases-protection`, `/accessories/power-banks`, `/accessories/smart-watches` | Category.dc.html | One page for the five Accessory categories (reads the category from the address) |
| `/brands` | Brands.dc.html | Accessories by brand; `/brands#anker` opens with Anker picked |
| `/products` | Products.dc.html | All products |
| `/product` | ProductDetail.dc.html | Product detail |
| `/about` | About.dc.html | About / Contact |

Category.dc.html is served one folder deep (`/accessories/<slug>`), so it links every file from the
site root (`/assets/...`, `/support.js`); Brands.dc.html does the same so the two stay alike.

Adding a page: create the `.dc.html` file, add a rewrite to `vercel.json` (and `serve.json` for
the local preview), and link to its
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

## How to edit the slideshow

The big panel at the top of the Home page is the Slideshow. Its slides are listed, in order,
in **`assets/hero-slides.js`**. Each slide is one `{ ... }` block. Change the words, colours
and buttons there; the comment at the top of that file explains every field. You don't need
to touch `assets/slideshow.js` (the behaviour) or `assets/slideshow.css` (the look).

- **Add a slide:** copy one `{ ... }` block (including its trailing comma), give it a new `id`, and edit it.
  The first slide's headline is the page's main heading.
- **Remove a slide:** delete its block.
- **Picture or video behind a whole slide:** set `media`, e.g.
  `media: { type: 'image', src: 'assets/slides/offer.jpg', alt: '' }` or
  `media: { type: 'video', src: 'assets/slides/clip.mp4', poster: 'assets/slides/clip.jpg' }`.
- **Picture or video in the right-hand box:** set `side` to
  `{ type: 'image', src: 'assets/slides/news.jpg', alt: 'What the picture shows' }` or
  `{ type: 'video', src: 'assets/slides/clip.mp4', poster: 'assets/slides/clip.jpg' }`.
  The right-hand box is hidden on phones and tablets, so don't put anything there that only it says.
- **Alt text:** describe the picture in `alt` when it carries information (an offer, a price).
  Leave it `''` when it's only decoration.

Put slide files in **`assets/slides/`**. Recommended sizes:

- Images: 1600 × 1000, JPG or WebP, under 400 KB.
- Videos: MP4 (H.264), 10–20 seconds, no sound needed (they always play muted), under 5 MB,
  with a poster image (the first frame as a JPG) so something shows while the clip loads.

**Give every new or changed file a new name** (e.g. `offer-chargers-2.jpg`, not a replacement
`offer-chargers.jpg`). Pictures and videos in `assets/slides/` are kept by visitors' browsers
for a year, so a file replaced under the same name would keep showing the old version to
returning visitors. Scripts and styles (including `hero-slides.js`) are re-checked on every
visit, so text changes show up straight away.

Videos play only while their slide is showing. Under "reduce motion" the slideshow starts
paused and nothing animates; visitors can still press play or step through the slides.

## How to edit accessories

Every accessory lives in one file, `assets/accessories.js`. The Accessories page, the five
category pages, the Brands page and the Home "Everything your phone needs" grid all read it.

**Add a product:** copy a line in `PRODUCTS` and change it:

```js
//  id (unique, also the cart id)  category       brand    type           name                 icon    on Home?
P('anker-pocket-power-bank',      'power-banks', 'anker', 'Pocket size', 'Pocket power bank', 'bank', true),
```

- The category, brand and icon must be ones listed in `CATEGORIES`, `BRANDS` and `ICONS`.
- The type must be one of that category's `types`, spelled exactly the same.
- The cart shows the item as "<Brand> <name>", so leave the brand out of the name.
- `true` at the end also shows it on the Home page (keep that to about 8 products).

**Set the model and price:** add `{ model, priceLkr }` at the end of the line. The price is plain
rupees, with no commas:

```js
P('anker-pocket-power-bank', 'power-banks', 'anker', 'Pocket size', 'Pocket power bank', 'bank', true, { model: 'A1263', priceLkr: 4500 }),
```

It shows as "Rs 4,500". Until then the card shows [MODEL] and [PRICE]. Price sorting always puts
items without a price last.

**Accessory warranty:** once the store confirms the period, set `WARRANTY_PERIOD` at the top of
the file (e.g. `'6-month'`). The banner tags then read "6-month warranty" instead of
"Accessory warranty".

**Brand logos:** put the official file in `assets/brands/<slug>.svg` (or `.png`), e.g.
`assets/brands/anker.svg`, and set that brand's `logo` in `BRANDS` to `'/assets/brands/anker.svg'`.
Until then the brand name is shown as text, and the Brands page banner shows its initial on the
brand colour.

**KOKO logo:** put it in `assets/brands/koko.svg` and set `KOKO_LOGO` in `assets/foot-cards.js`
to `'/assets/brands/koko.svg'`. The footer badge shows the word KOKO until then.

**Footer cards:** the Wholesale and KOKO cards are written once, in `assets/foot-cards.js`. Each
page's footer has an empty `<div class="fc" data-foot-cards ...>` that the script fills.
