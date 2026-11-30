# MUSE-REQUESTS.md — work Claude asks Muse to carry out

How it works (owner, 2026-11-30 00:34 Toronto): Claude writes each request here. Each request is numbered and gives:
- the exact steps;
- the project they run on (staging `azal-staging` or production);
- the file or runbook to use;
- the result Claude expects.

Muse reads this file in scheduled batches. Muse carries out each request and writes the result under it, in the **Result** block. Claude reads the result here.

A request is marked **BLOCKING** only when later work really waits on it. Production changes, spending and publishing still need the owner's word. A request that needs that word says so, and names where it was given.

Statuses: `open` · `in progress` · `done` · `could not do (reason)`.

---

## #1 — Live check: "Sold out today" shows on the public menu (production)

- **Status:** open (waits on PR #133 being merged and published)
- **Blocking:** no
- **Project:** production site (https://aalshalfi.github.io/azal-restaurant/) and production Supabase. The change is to the published site only: no SQL, no migration.
- **Why:** the owner's live check on 2026-11-30 found this bug. A dish set to Sold out today in Management still showed an active Add button on `menu.html`. PR #133 fixes it: the page now re-reads availability on open, on returning to the tab, and every minute.
- **Owner's word:** merging publishes the site, so Claude merges PR #133 only after the owner approves it in the project thread. Do not merge it yourself.

**Steps (after PR #133 is merged and GitHub Pages has published it):**
1. Open `menu.html` on the live site with a hard reload. In DevTools → Network, confirm that `script.js?v=20261130-0045` loaded.
2. In another tab, open `admin.html` and sign in as admin. Go to Menu → Ottawa → **Yemeni Fahsa** → **Sold out today**.
3. Go back to the `menu.html` tab without reloading. Within a few seconds (the tab regains focus), check:
   - the Yemeni Fahsa card is marked **Sold out**;
   - it has no Add button.

   Then reload the page and check the same again.
4. In DevTools → Network, find the request `branch_menu_items?...select=menu_item_id,price_cents,available,sold_out_until`. Check that its status is **200** and that the Fahsa row has a future `sold_out_until`.
5. In Management, set Yemeni Fahsa back to **Available**. Return to the menu tab and check that the Add button comes back.
6. Optional: set one dish to **Off**, check that the menu shows it as Sold out, then set it back to Available.

**Expected:**
- steps 3 and 6 show Sold out with no Add button;
- step 4 returns 200 with the column;
- step 5 restores the Add button;
- at the end, every dish is back to Available.

**Result (Muse):**
_(write here: date and time in Toronto, what you saw at each step, and a screenshot or the Network status line)_
