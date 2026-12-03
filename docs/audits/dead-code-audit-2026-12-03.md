# Dead-code audit — 2026-12-03 (report only)

Scope: verify the 2026-12-01 finding F1.1 (`pulse.js`, `order-email.js` dead) and sweep for more.
Nothing was deleted or changed. Taken on `main` at `7d6abd4`. Author: GitHub Copilot agent (not Claude the CTO), at the owner's request.

## How I searched
1. **Root scripts, page loads:** for every `*.js` in the repo root, `grep -l "<file>.js" *.html` (all 9 pages).
2. **Root scripts, JS loads:** `grep -lE "require\(['\"]\./<name>(\.js)?['\"]\)"` over root `*.js`, `tools/*.mjs`, and `supabase/functions/*/*`. Also searched `tools` and `supabase` for relative `../<name>.js` paths: none.
3. **Name search, whole repo:** `grep -rnI` for the file name and the main identifiers across everything except `.git`, including `*.html`, `*.js`, `*.mjs`, `*.ts`, `*.sql`, `*.yml`, `*.md` and `tests/`.
4. **Behavioural coupling:** for each candidate, the events, globals and CSS classes it provides were searched for consumers.
5. **Assets:** for the 56 files under `assets/`, `docs/dishes`, `docs/fonts`, `docs/email`, searched the whole repo for the file's base name.

Limits: static text search only. Nothing was run in a browser. Dynamic references built by string concatenation would not be found.

## Result in one line
Only two root scripts are loaded by no page and required by no other script: `pulse.js` and `order-email.js`. Both are used only by tests. Every other root `.js` file is loaded by at least one page. All 56 checked asset files are referenced somewhere.

## Findings

### 1. `pulse.js` — loaded by no page (F1.1 confirmed)
- **Evidence:** zero `<script>` references in all 9 `*.html` files; zero `require`/import from other scripts. The only references outside docs are tests: `tests/pulse.test.mjs`, `tests/order-code.test.mjs:6` (a list of "shipped" scripts), `tests/member-card.test.mjs:14-19`, `tests/arabic.test.mjs:92-94`. It is not in the `site-check.yml` syntax-check list.
- **Replacement in the live code:** `track.js` (loaded by `order.html`, `member.html`, `menu.html`) is the live order-tracking view; its header says checkout mounts it right after payment. `pulse.js` describes itself as the earlier "member-only first slice".
- **Coupled leftovers, all dead while `pulse.js` is unloaded:**
  - `pulse.js:126` is the only place in the repo that dispatches `azal:order-collected`. The listener at `auth.js:729` (`quietRefresh(true)`) therefore never fires today. I did not check whether `track.js` refreshes the member card some other way, so the member-card refresh on collection may be a real gap. **Unsure; Muse or Claude should check.**
  - `styles.css` lines 678–699: 22 `.pulse*` rules for `#tablePulse`, which nothing in HTML or JS creates other than `pulse.js`.
- **What breaks if removed:** no live page. It would fail four existing tests (`pulse.test.mjs`, and the `pulse.js` reads in `order-code.test.mjs`, `member-card.test.mjs`, `arabic.test.mjs`), which would need updating. The design docs (`AZAL-RD.md:153,223,234`) describe it as current, so they would need updating too.
- **Recommendation:** **unsure.** It is unreferenced at runtime, but four tests and the member-card event wire depend on it, and the `azal:order-collected` gap above must be understood first. If the owner confirms `track.js` replaced it, remove `pulse.js`, its CSS block, its tests and the `auth.js` listener together in one reviewed change. Do not remove the file alone.

### 2. `order-email.js` — loaded by no page (F1.1 confirmed)
- **Evidence:** zero `*.html` references; zero JS `require`. Only `tests/order-email.test.mjs` requires it (plus a read of migration `0009`). Mentions elsewhere are prose only: `docs/apply-0009.md:45`, `WORKPLAN.md:79`, a comment in `0015_admin_team_access.sql:347`.
- **Replacement in the live code:** the edge function `supabase/functions/email-sender` uses `_shared/email-sender-core.mjs` and `_shared/email-templates.mjs`. Neither imports `order-email.js` (grep for `order-email`, `createSender`, `renderNewOrderEmail` in `supabase/functions` found only the function's own `createSenderHandler`). The file's own header says no transport is configured, so it is a presentation and adapter prototype.
- **What breaks if removed:** no page or function. It would fail `tests/order-email.test.mjs` (83 lines). `docs/apply-0009.md` would describe a file that no longer exists.
- **Recommendation:** **remove**, together with its test and a doc touch-up, after Muse confirms the edge function templates cover the same `NEW_ORDER` rendering (I compared only the references, not the rendered output). Treat as **unsure** until that comparison is done.

## Checked and found NOT dead
All of these are loaded by at least one page: `story-map.js` (story), `removal.js` (member, menu, order), `role-door.js` (member), `bread.js` (menu), `iftar.js` and `sharecard.js` (6 pages), `member-history.js` (member), `admin-actions.js`, `admin-bookings.js`, `admin-menu.js`, `admin-shell.js`, `admin-team.js` (admin), `menu-source.js`, `dish-options.js`, `checkout.js`, `track.js`, `reservation-config.js`, `script.js`, `auth.js`.
Server-side modules `supabase/functions/_shared/*.mjs` are imported by the edge functions. `tools/build-menu.mjs` and `tools/staging/*` are developer/CI tooling; I did not audit them for use.

## Not covered
- Unused exported functions inside live modules: not swept, because static search of ~25 modules would give many false positives (symbols reached via `root.*` globals and tests). Marked **unsure** as a whole; a real sweep needs a tool such as a coverage run.
- Unused CSS rules outside the `.pulse*` block, unused SQL functions in `supabase/migrations`, and unused i18n strings were not checked.
- Browser behaviour and CI were not run.
