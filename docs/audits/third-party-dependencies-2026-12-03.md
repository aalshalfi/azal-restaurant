# Third-party dependency inventory — 2026-12-03 (feeds PLT-9)

**Report only.** Nothing was changed. Basis: `origin/main` at `5fac0c5`.

**Method.** (1) Static: every `<script|link|img|iframe>` in the 9 HTML pages, every `url()`/`@import` in the CSS, every `fetch`/endpoint in the page scripts, and every external URL in `supabase/functions`. (2) Runtime probe: each page loaded in Chrome 158 (Playwright-core 1.65.2, Node 26.13, 390×844) served from a local static server, with every non-localhost request aborted (a second run answered Supabase with HTTP 503); the external hosts each page *attempted* to contact were recorded. The probe loads each page once, **signed out**, on `localhost` (which selects the staging Supabase project via `supabase-config.js`); it does not click through order, payment or sign-in flows. "Degrades/fails" for those flows comes from code reading and is labelled so.

## 1. Summary

| Dependency | Kind | Where it is used | Unreachable → |
|---|---|---|---|
| Supabase (prod project `nrnkhnmlgkjytyryinlj`, staging `msvmrwxiatxnldqtxspw`) | REST, RPC, Auth, Edge Functions | config loaded on every page except 404 / live calls on the pages in §3 | Degrades on browse pages; **fails hard for ordering, booking, sign-in, kitchen, admin** |
| Stripe Checkout (`checkout.stripe.com`; server side `api.stripe.com`) | Hosted payment redirect + webhooks/refunds | checkout (`menu`, `index`, `member`, `story`, `404` load `checkout.js`) | Card payment cannot start; nothing is charged; clear message |
| Resend (`api.resend.com`) | Transactional email, server side only | Edge function `email-sender` | Guest sees nothing; emails not delivered |
| Unsplash (`images.unsplash.com`) | Hot-linked hero photo | `index.html` hero via `styles.css:1962` | Degrades: gradient shows instead |
| GitHub Pages (`aalshalfi.github.io/azal-restaurant/`) | Hosting of the whole site | everything | Site unreachable |
| Fonts, icons, scripts, dish images, menu data | **Self-hosted** | all pages | n/a |

**There is no third-party `<script>`, `<link>`, `<iframe>`, analytics, tag manager, chat widget, map-tile or font-CDN reference in any HTML page** (static grep: zero external `src`/`href` in `*.html`; `styles.css` has one external URL). Fonts are local (`assets/fonts/*.woff2|woff`, with OFL licence files); the Yemen map on `story.html` is a hand-drawn inline SVG (`story-map.js:1–3`). `http://www.w3.org` hits are SVG namespace strings, not requests.

## 2. Per dependency

### 2.1 Supabase (database, RPC, Auth, Edge Functions)
- **Chosen by hostname** in `supabase-config.js`: localhost / `file:` / listed staging hosts → staging; any other host (including `aalshalfi.github.io`) → production. Two publishable keys are in that file (see the secret-sweep report; public by design).
- **Contacted on load** (runtime probe, signed out): home 2 requests, menu 2, member 2, story 2, reserve 1. `order.html`, `staff.html`, `admin.html`, `404.html` made **no** external request signed out (they stop at a sign-in prompt or are static).
- **Endpoints per script** (static): `menu-source.js` (`branch_menu_items`, `branches`); `auth.js` (`auth/v1/*`, `profiles`, `memberships`, `points_ledger`, RPC); `checkout.js` (RPC, `functions/v1/stripe-checkout`); `reserve.js` (RPC); `track.js`, `removal.js` (RPC; tracking polls every 20 s, `track.js:199`); `member-history.js`; `staff.js`; `admin*.js` (REST, RPC, `functions/v1/admin`); `role-door.js`.
- **If unreachable:**

| Page | Result | Degrade or fail |
|---|---|---|
| `index`, `menu`, `story`, `404` | Render fully. The dish list comes from `menu-data.js` / `menu.json` shipped with the site (`menu-source.js:74–89`); the live sold-out / pause / price refresh is skipped (`menu-source.js:94–127`) | **Degrades**: availability and prices may be stale. Probe: menu showed Mandi and 72 buttons, 0 page errors |
| `menu` checkout | Cart works locally; placing the order calls the server → `e_network` "Connection problem… you will not be charged" (`checkout.js:250`) — code reading | **Fails hard for ordering**, clean message |
| `reserve` | Form renders; slot load shows "Connection problem. Check your connection and try again: you won't be booked twice." (probe) | **Fails hard for booking**, clean message |
| `member` | Page and two forms render; `network` → `authErrNetwork` (`auth.js:270`, code reading) | **Fails hard for sign-in/join**; static content stays |
| `order` (tracking) | Email/sign-in form only; tracking and polling need RPCs | **Fails hard** |
| `staff` | Sign-in prompt; with a session a failed load shows `e_network` (`staff.js:401`) | **Fails hard** — the kitchen cannot see orders |
| `admin` | Sign-in prompt; all data via REST/RPC | **Fails hard** |

- Offline and HTTP 503 gave the same visible result on every page in the probe.

### 2.2 Stripe
- The browser never loads Stripe.js. `checkout.js:199–210` calls Edge Function `stripe-checkout`, accepts only a returned `https://checkout.stripe.com/…` URL, and redirects. Server side: `_shared/stripe-core.mjs` (`api.stripe.com/v1/checkout/sessions`), `_shared/stripe-refund-core.mjs` (`/v1/refunds`), `stripe-webhook`. Secrets are read from function env (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`), not stored in the repo.
- **If unreachable** (code): `e_stripe_unavailable` "The secure payment page could not be opened. Nothing was charged." (`checkout.js:273`); the cart is kept. **Fails hard for card payment**, clean message. A slow webhook shows "Stripe is still confirming… your pickup code is {code}" (`checkout.js:266`). Refund failures leave a refund row failed/pending (audit E-L8).

### 2.3 Resend (email)
- Only `supabase/functions/_shared/email-sender-core.mjs` (`api.resend.com/emails`). No browser dependency; `order-email.js` is loaded by no page (audit E-L1). If unreachable the guest sees nothing, and confirmations/cancellations are not delivered.

### 2.4 Unsplash — **unexpected source**
- `styles.css:1962`: `.hero-v2 .hero-photo{background-image:url('https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1800&q=85'), linear-gradient(...)}`. It is the **only third-party asset** and it is the first thing on the home page.
- **If unreachable:** the declared gradient shows and text stays readable (probe: home rendered, 0 errors). **Degrades.**
- **Concerns:** a stock photo (not the restaurant's), hot-linked from a free third party with no SLA; the image can change or disappear; no licence/attribution note found in the repo's markdown (searched `*.md` for "unsplash": nothing outside audit text); it is also the biggest asset not served from the site's own host.

### 2.5 GitHub Pages (hosting) on a personal account
- The site is served from `aalshalfi.github.io/azal-restaurant/`: a **personal GitHub account, free hosting, under a path prefix**. No `CNAME` file in the repo. The URL is hard-coded in server code and emails (`supabase/functions/_shared/email-sender-core.mjs`, `email-templates.mjs`) and in dead `order-email.js`. `404.html` uses `<base href="/azal-restaurant/">`, so locally its assets 404 (12 requests in the probe — an artefact of the path, not a live fault).
- If Pages is down **everything fails**, including the kitchen and admin screens (static pages on the same host). Auth redirects and function CORS depend on the site origin (`AZAL_SITE_ORIGINS`).

## 3. Per-page matrix (runtime, signed out)

| Page | External hosts contacted on load | Hard dependencies for its job |
|---|---|---|
| `index.html` | Supabase ×2, Unsplash ×1 | Supabase (live menu refresh, optional); Stripe via checkout |
| `menu.html` | Supabase ×2 | Supabase to order; Stripe for card |
| `reserve.html` | Supabase ×1 | Supabase (slots, booking); Resend server side |
| `member.html` | Supabase ×2 | Supabase Auth + data; Stripe via checkout |
| `order.html` | none until signed in / email given | Supabase RPC |
| `story.html` | Supabase ×2 | none (static) |
| `staff.html` | none until signed in | Supabase |
| `admin.html` | none until signed in | Supabase (+ `functions/v1/admin`) |
| `404.html` | none | none |

## 4. Points for PLT-9
1. **Single points of failure with no fallback:** Supabase (ordering, booking, auth, kitchen, admin) and GitHub Pages (everything). No outage plan is in the repo (the promotion runbook draft lists it as a gap).
2. **Unsplash hero** is the one external asset; a local file would make the browse pages fully self-contained.
3. **Hard-coded hosting URL** in server code and emails ties the product to the personal Pages path; a custom domain needs changes in those files plus Auth redirect and CORS settings.
4. **Any localhost copy talks to the staging project** by design (`supabase-config.js`); worth stating in the inventory.
5. **No error telemetry** (audit E-L5): none of these failures would be seen by the team.
6. Everything else (fonts, JS, CSS, dish images, menu data, icons) is first-party: no CDN, tracker or third-party script can break or leak data.

## 5. NOT verified
Signed-in and mid-flow outages; real Stripe/Resend behaviour (no credentials by instruction); the Supabase plan, tier and region (not recorded in the repo); the live site's DNS/hosting settings; Arabic/French pages (same code paths, not probed); behaviour when a host is slow rather than down.
