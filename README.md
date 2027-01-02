# TeleStore website

Static site (9 pages plus one page per Product). The content (products, slides, Store details and page
text) lives in `content/`, and a small build step turns it into what the pages read. The Content portal at
`/portal` edits those same files (see below and `docs/adr/0001-own-content-portal.md`).

## Pages and URLs

Short URLs are mapped to the page files in `vercel.json`.

| URL | File | Page |
| --- | --- | --- |
| `/` | Main.dc.html | Home |
| `/iphone`, `/samsung`, `/honor` | PhoneBrand.dc.html | One page for every Phone brand with its own address (reads the brand from the address) |
| `/android` | Android.dc.html | Android (brand picker + price sort) |
| `/accessories` | Accessories.dc.html | Accessories |
| `/accessories/chargers-cables`, `/accessories/docks`, `/accessories/car-chargers`, `/accessories/earbuds-audio`, `/accessories/bt-speakers`, `/accessories/cases-protection`, `/accessories/power-banks`, `/accessories/smart-watches` | Category.dc.html | One page for the eight Accessory categories (reads the category from the address) |
| `/brands` | Brands.dc.html | Accessories by brand; `/brands#anker` opens with Anker picked |
| `/products` | Products.dc.html | All phones: every phone, by brand and price |
| `/product` | ProductDetail.dc.html | Old sample product page (nothing links to it any more) |
| `/product/<slug>`, e.g. `/product/iphone-17` | product/<slug>.html, built from ProductPage.dc.html | One page per Product |
| `/about` | About.dc.html | About / Contact |

Category.dc.html is served one folder deep (`/accessories/<slug>`), so it links every file from the
site root (`/assets/...`, `/support.js`); Brands.dc.html, PhoneBrand.dc.html and Products.dc.html do the same so they stay alike.

Giving another Phone brand its own page: set its `page` in `content/phone-brands.json` (e.g. `"/huawei"`)
and add that address to the rewrites in `vercel.json` and `serve.json`, pointing to `/PhoneBrand.dc.html`.
Its words can go in `content/pages.json` under the brand's slug; without them the page uses the brand's name.
A test stops the deploy if a rewrite is missing. The menus and footers don't link to it by themselves: add
those links by hand.

Adding a page: create the `.dc.html` file, add a rewrite to `vercel.json` (and `serve.json` for
the local preview), and link to its
short URL (e.g. `href="/new-page"`).

## Deploy on Vercel

1. Push this folder to a GitHub repository.
2. In Vercel: **Add New → Project**, import the repository.
3. Framework preset: **Other**. Leave the output directory empty. The build command comes from
   `vercel.json` (`node --test scripts/*.test.mjs && node scripts/build.mjs`): it runs the tests, checks the
   content, and stops the deploy if anything is wrong.
4. Click **Deploy**. Each push to `main` redeploys the live site; each push to another branch (such as
   `dev`) gets its own preview address.

The site is served at `https://<project>.vercel.app`. To use your own domain later, add it
under **Project → Settings → Domains**. No file changes are needed.

`start.bat`, `start.sh` and the docs are listed in `.vercelignore`, so they are not uploaded.
`content/` and `scripts/` must stay uploaded: the build reads them.

## Preview locally

Run `start.bat` (Windows) or `./start.sh` (macOS/Linux), then open http://localhost:5173. Needs Node.js.
Both run the build first. After changing anything in `content/`, run `node scripts/build.mjs` again
(the server can keep running) and reload. Tests: `node --test scripts/*.test.mjs`. `serve.json` holds the same short-URL rewrites as
`vercel.json`; if you add a page, add its rewrite to both files.

## Content portal

`/portal` is where the Owner, Publishers and Editors change the content without GitHub accounts. Every
**Save draft** is a commit to `dev` (shown on the preview address); **Publish** copies that one item, and
the photos it uses, to `main` (the live site). Commits are made as "TeleStore portal" with the person's
Editor code (E1, E2, ...), never their name, because the repository is public.

| Part | File |
| --- | --- |
| Screens (sign-in, lists, editors, uploads, price grid) | `portal/index.html`, `portal/portal.js`, `portal/portal.css` |
| Server on Vercel (`/api/portal?action=...`) | `api/portal.js` |
| What each action does, who may do it | `api/_lib/portal.js`, `api/_lib/auth.js` |
| Reading and writing GitHub (or a local folder, or memory for tests) | `api/_lib/stores.js` |
| Content rules, shared with the build | `api/_lib/content-rules.js` |

Photos are made smaller in the browser before they are sent (longest side 2000 px, WebP), because Vercel
refuses requests over 4.5 MB. Pick up to 15 MB; what is sent must be under 3 MB.

### Setting it up on Vercel (once)

1. **GitHub key.** On GitHub: Settings → Developer settings → Fine-grained tokens → Generate. Repository
   access: only this repository. Permissions: **Contents: Read and write**. Copy the token.
2. **Your account.** On your computer run `node scripts/portal-hash.mjs` and answer the questions (role
   `owner`). It prints your account line.
3. **Secret settings.** Vercel → the project → Settings → Environment Variables, for Production and
   Preview:
   - `GITHUB_REPO`: `nebue-man/telestore-site`
   - `GITHUB_TOKEN`: the token from step 1
   - `PORTAL_SECRET`: 32 or more random characters (changing it later signs everyone out)
   - `PORTAL_ACCOUNTS`: `[` your account line `]`. More people are added from the portal's Accounts screen.
   - `PORTAL_PREVIEW_URL`: the `dev` preview address; `PORTAL_LIVE_URL`: the live address
4. Redeploy. Sign in at `https://<live address>/portal`.
5. Staff can only see Drafts on the preview address if previews are not behind a Vercel login:
   Settings → Deployment Protection → Vercel Authentication off (or Production only). The Drafts are in the
   public repository anyway.
6. Optional: Vercel → Firewall → a rate limit rule on `/api/portal`, on top of the portal's own wait on
   every sign-in attempt.

### The rule for code changes

Drafts live on `dev`, next to code changes. So that making code live never publishes someone's
half-finished Draft, **main keeps its own `content/` when code is merged**; only the portal's Publish
changes live content:

```
git checkout main && git pull && git merge --no-commit --no-ff dev
git restore --source=HEAD --staged --worktree -- content   # keep the live content exactly as it is
git commit && git push
```

(The first merge after the portal is added is a normal merge: `main` has no `content/` yet.) The portal
also commits to `dev` and `main`, so always `git pull` before working on either.

### Trying the portal locally

`node scripts/dev-server.mjs` serves the site and the portal at http://localhost:5173 (sign in as
`owner@localhost` or `editor@localhost`, password `local password`). Drafts are written straight into
`content/` and the site is rebuilt; the "live" copy is kept in `.portal-local/`. Nothing goes to GitHub.
Give it another folder to work on a copy: `node scripts/dev-server.mjs ../copy 5174`.

## How it works

Each page keeps its design markup in a `<template>` and its data/behaviour in the
`<script type="text/x-dc">` block (`renderVals()` returns the values used by `{{ ... }}`).
`support.js` is a small runtime that renders them (loops, conditions, clicks, sorting).
Every template can also use the shared content as `{{ site.* }}`, for example `{{ site.view.wa }}`.

The build (`scripts/build.mjs`) reads `content/`, checks it (`scripts/content.mjs`), and writes two
generated, git-ignored outputs:

- `assets/content.js`: `window.TS`, the content every page reads.
- `product/<slug>.html`: one page per Product, from `ProductPage.dc.html`, with the Product's own
  title, description and link-preview picture for WhatsApp, Facebook and search engines.

Every list of Products to buy draws the same Product card: `<sc-product-card value="{{ p }}">`, where `p` comes from
`productCard` in `assets/ts-lib.js`. Its markup is in `support.js` and its styles in `assets/product-card.css`.

`assets/ts-lib.js` holds the rules the pages and the build share: price labels, opening hours,
slide dates and phone cards. Images are in `assets/`. Fonts load from Google Fonts.

Placeholders such as [PRICE], [MODEL NAME] and [WARRANTY PERIOD] still need real values.

## The content

Everything a customer reads, apart from menus, buttons and layout, is in `content/`:

| File | What it holds |
| --- | --- |
| `products/<slug>.json` | One Product each, phone or accessory. The file name is its address: `iphone-17.json` is `/product/iphone-17`, and it never changes once published. |
| `phone-brands.json` | Phone brands, their page, and their Series (shown on the Android page) |
| `accessory-categories.json`, `accessory-brands.json` | Accessory categories (with their types) and Accessory brands (logo, Brand colours) |
| `slides/<id>.json` | The Home Slideshow, one slide each, in `order` |
| `store.json` | Store details: phone, WhatsApp, stores, opening hours, warranty, KOKO logo, social links |
| `pages.json` | Page headings, intro text, About, footer text and the footer cards' wording |
| `site.json` | `showSamples`: the launch-day switch. `false` hides every sample Product. |

### A Product

```json
{
  "slug": "iphone-17", "kind": "phone", "name": "iPhone 17", "brand": "apple",
  "tagline": "The everyday iPhone, refreshed.", "description": "",
  "photos": ["/assets/products/iphone-17/front.jpg"],
  "colours": [{ "name": "Black", "hex": "#1f2329", "photos": [] }],
  "storage": ["256 GB", "512 GB"],
  "prices": [{ "colour": "Black", "storage": "256 GB", "priceLkr": 389000 }],
  "specs": { "display": "", "chip": "", "memory": "", "rearCameras": "", "frontCamera": "", "battery": "", "sim": "", "connectivity": "" },
  "extraSpecs": [{ "label": "Water resistance", "value": "IP68" }],
  "stock": "in-stock", "isNew": false, "showOnHome": true, "retired": false, "sample": false, "order": 3
}
```

- **brand** is a Phone brand slug for phones, an Accessory brand slug for accessories.
- **Accessories** also have `category` and `type` (one of that category's types), `model`, `icon` and
  `worksWith`. Their `prices` rows have just a `priceLkr`, or an `option` (e.g. a colour or size) each.
  On the category and brand pages, an accessory's card shows its first photo, or its `icon` until it has one.
- **prices**: one row per colour and storage the shop sells, in plain rupees. A missing price shows
  "Ask for price"; several prices show "From Rs …" on cards. Samples show [PRICE] until launch day.
- **heroPhotos** (optional): large official shots shown at the top after the main photo, filling the
  square frame. The top shows 3 photos at most (the colour's photo, then these).
- **detailPhotos** (optional): side, edge and close-up shots shown beside the description, after the
  colour's second photo (its close-up). 3 photos at most.
- **highlights** (optional): up to four Key facts `{ "value": "6.3\"", "label": "ProMotion display" }` shown beside the
  description. A colour's second photo (e.g. a close-up) shows there too.
- **Highlights** (accessories): the rows on the Home page, 4 Products each. `hotSelling: true` puts it in Hot selling;
  `isNew: true` with `newSince` (`"2026-12-28"`, the latest comes first) in New arrivals; `salePriceLkr`, lower than its
  usual price, in Special sale. `saleEndDate` (optional) is the sale's last day; the usual price then comes back by itself.
  While `showSamples` is on, an empty Special sale row shows placeholders. `showOnHome` is for phones only.
- **stock**: `in-stock`, `out-of-stock` or `pre-order`.
- **retired**: `true` takes it off every list but keeps its page, marked as no longer sold, so shared links still work.
- **order**: lower comes first on its page.
- **brandHero** (phones, optional): `{ "order": 0, "tagline": "…" }` puts it in the featured slides at the
  top of its brand page.
- **look** (phones): how the CSS drawing looks until the phone has photos.

The build refuses content it can't use and says what's wrong, for example an unknown brand, a
price for a colour the phone doesn't have, or two Products with the same address.

## How to edit the slideshow

Each slide is a file in **`content/slides/`**, shown in `order`. The first slide's headline is the
page's main heading.

- `tag`: the small pill above the headline; `tagStyle` `{ "bg", "color" }` recolours it; `tagIcon` `dot` or `play`
- `title`, `text`: the headline and the paragraph. `titleCycle`: words that take turns at the end of the
  first slide's headline.
- `background`: any CSS background. `ink`: `light` (white text) or `dark` (navy text).
- `media`: an optional picture or video behind the whole slide, e.g.
  `{ "type": "image", "src": "assets/slides/offer.jpg", "alt": "" }` or
  `{ "type": "video", "src": "assets/slides/clip.mp4", "poster": "assets/slides/clip.jpg" }`;
  `mediaOpacity` (0 to 1) fades it over the background.
- `side`: the right-hand box (hidden on phones and tablets, so don't put anything there that only it
  says): `illustration` (`name`: charger, phone, buds, battery, case, watch, cable), `image`, `video`,
  `placeholder` or `floating`.
- `ad`: makes the slide a product ad, `{ "image", "color", "scale" }`: a cut-out product picture on a transparent
  background (about 800 px), one plain background colour (`#bcdcf3`) and the picture's size (0.5 to 1.5, usually 1).
  The `title` is set large behind the product, so keep it to one to three words. Ads slide into each other with the
  liquid effect (`assets/liquid-drag.js`) and can be dragged; other slides crossfade. An ad ignores `titleCycle`,
  `background`, `media`, `side` and `badge`, and hides `text` on phones and tablets.
- `badge`: an optional round badge `{ "big", "small" }`.
- `ctas`: buttons `{ "label", "href", "style" }`, style `light`, `outline`, `whatsapp` or `navy`. An
  `href` of `whatsapp` opens the store's WhatsApp chat.
- `startDate`, `endDate`: `"2026-12-01"` style dates, both days included, in Sri Lanka time. Leave
  them `""` to show the slide until it's removed.
- **Alt text:** describe the picture in `alt` when it carries information (an offer, a price). Leave
  it `""` when it's only decoration.

Put slide files in **`assets/slides/`**. Recommended sizes:

- Images: 1600 × 1000, JPG or WebP, under 400 KB.
- Videos: MP4 (H.264), 10–20 seconds, no sound needed (they always play muted), under 5 MB,
  with a poster image (the first frame as a JPG) so something shows while the clip loads.

**Give every new or changed file a new name** (e.g. `offer-chargers-2.jpg`, not a replacement
`offer-chargers.jpg`). Pictures and videos in `assets/slides/` are kept by visitors' browsers
for a year, so a file replaced under the same name would keep showing the old version to
returning visitors. Scripts and styles (including the generated `content.js`) are re-checked on
every visit, so text changes show up straight away.

Videos play only while their slide is showing. Under "reduce motion" the slideshow starts
paused and nothing animates; visitors can still press play or step through the slides.

## Logos and warranty

- **Accessory brand logos:** put the official file in `assets/brands/<slug>.svg` (or `.png`) and set
  that brand's `logo` in `content/accessory-brands.json`. Until then the brand name shows as text.
- **KOKO logo:** put it in `assets/brands/koko.svg` and set `kokoLogo` in `content/store.json`.
- **Accessory warranty:** once the store confirms the period, set `accessoryWarrantyPeriod` in
  `content/store.json` (e.g. `"6-month"`). The tags then read "6-month warranty".
- **Footer cards** (Wholesale and KOKO): `assets/foot-cards.js` draws them into each page's
  `<div class="fc" data-foot-cards ...>`; their wording is in `content/pages.json` (`footCards`).
