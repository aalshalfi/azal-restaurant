/* AZAL menu source (Claude, 2026-11-29).
 *
 * The database is the menu's single source of truth. The storefront reads menu.json, which
 * tools/build-menu.mjs generates from the same seed the database is loaded from, so the page paints
 * the menu with no network round-trip: instant on a phone, and the menu never goes blank because
 * Supabase is slow or unreachable. tests/menu-source.test.mjs fails if the two ever drift.
 *
 * The ids in menu.json are the real database uuids, so the cart and place_order carry database ids.
 * Nothing is derived, mapped or padded. The old synthetic "a2a10000-…" + integer formula is gone.
 *
 * Availability can change during service, so refresh() re-reads price and availability from the database.
 * script.js calls it on load, on returning to the tab, every minute and when the tray opens. It is silent
 * on failure. place_order refuses an unavailable item server-side regardless; this keeps the page honest.
 *
 * The refresh is skipped on localhost so that running the site locally, and the browser suites in CI,
 * never read the live project. Set window.AZAL_MENU_LIVE = true to opt in locally.
 */
(function (root) {
  "use strict";
  const LANGS = ["en", "fr", "ar"];
  const pick = (map, lang) => (map && (map[lang] || map.en)) || "";

  function normalize(doc) {
    const categories = (doc.categories || []).slice().sort((a, b) => a.sortOrder - b.sortOrder);
    const byCategory = new Map(categories.map((c) => [c.slug, c]));
    const items = (doc.items || []).slice().sort((a, b) => a.sortOrder - b.sortOrder).map((raw) => {
      const category = byCategory.get(raw.category);
      const i18n = {};
      for (const lang of LANGS) i18n[lang] = {
        name: pick(raw.name, lang), description: pick(raw.description, lang),
        story: pick(raw.story, lang), tag: pick(raw.badge, lang),
        say: pick(raw.say, lang), type: category ? pick(category.name, lang) : "",
      };
      return {
        id: String(raw.id), slug: raw.slug, category: raw.category,
        priceCents: raw.priceCents, available: raw.available !== false,
        image: raw.image || "", i18n,
        // The renderer reads these flat English fields directly; i18n carries the rest.
        name: i18n.en.name, description: i18n.en.description, story: i18n.en.story,
        tag: i18n.en.tag, say: i18n.en.say, type: i18n.en.type,
        price: raw.priceCents / 100,
        // 0023: the dish's option groups (size, extras, removals), as the database holds them. The
        // storefront shows them and a running price; place_order prices them again and is the authority.
        groups: (Array.isArray(raw.options) ? raw.options : []).map((g) => ({
          id: String(g.id), name: g.name || {}, required: g.required === true,
          min: Number.isInteger(g.min) ? g.min : 0, max: Number.isInteger(g.max) ? g.max : 1,
          choices: (Array.isArray(g.choices) ? g.choices : []).filter((c) => Number.isInteger(c.deltaCents)).map((c) => ({
            id: String(c.id), name: c.name || {}, deltaCents: c.deltaCents, maxQty: Number.isInteger(c.maxQty) && c.maxQty > 0 ? c.maxQty : 1,
          })),
        })).filter((g) => g.choices.length),
      };
    });
    return { categories, items, provisionalPrices: doc.provisionalPrices !== false };
  }

  // Hand the menu in directly, with no network: used by the test harness, and by any page that ever
  // renders the menu server-side. Same state as a successful load().
  function prime(doc) {
    const n = normalize(doc || {});
    state.items = n.items; state.categories = n.categories;
    state.provisionalPrices = n.provisionalPrices; state.loaded = n.items.length > 0;
    return state;
  }

  const state = { items: [], categories: [], loaded: false, provisionalPrices: true, refreshedAt: null, pausedUntil: null, pausedReason: "" };

  const liveAllowed = () => {
    if (root.AZAL_MENU_LIVE === true) return true;
    const h = root.location && root.location.hostname;
    return !(h === "localhost" || h === "127.0.0.1" || h === "" || h === "[::1]");
  };

  async function load() {
    if (state.loaded) return state;
    // menu-data.js puts the document on the page, so the menu is ready with the first paint and the
    // storefront never races a fetch. menu.json is the fallback for a page that does not ship it.
    if (root.AZAL_MENU_DOC) { prime(root.AZAL_MENU_DOC); if (state.loaded) return state; }
    try {
      const res = await fetch("menu.json", { cache: "no-cache" });
      if (!res.ok) throw new Error("menu_http_" + res.status);
      const doc = normalize(await res.json());
      state.items = doc.items; state.categories = doc.categories;
      state.provisionalPrices = doc.provisionalPrices; state.loaded = true;
    } catch (err) {
      state.items = []; state.categories = []; state.loaded = false; state.error = String(err && err.message || err);
    }
    return state;
  }

  // Re-read price and availability for the dishes already on the page. Never adds a dish: a menu change is
  // a release, while Sold Out is a switch the kitchen flips during service. The storefront does not show a
  // dish this marks unavailable (owner, 2026-11-30: an unavailable dish is not shown at all).
  async function refresh() {
    const cfg = root.AZAL_SUPABASE;
    if (!state.loaded || !cfg || !cfg.url || !cfg.anonKey || !liveAllowed() || typeof fetch !== "function") return false;
    try {
      const base = String(cfg.url).replace(/\/+$/, "") + "/rest/v1/branch_menu_items?branch_slug=eq.ottawa&select=menu_item_id,price_cents,available";
      const headers = { apikey: cfg.anonKey, Authorization: "Bearer " + cfg.anonKey };
      // 0024 adds "Sold out today" (sold_out_until). A database without 0024 refuses the column, so ask again without it.
      // no-store: a switch flipped a moment ago must not come back from the browser cache.
      // 0027: the branch can pause new orders. Read alongside the menu; a database without 0027 refuses the
      // columns, which simply means "not paused".
      const pauseRead = fetch(String(cfg.url).replace(/\/+$/, "") + "/rest/v1/branches?slug=eq.ottawa&select=orders_paused_until,orders_paused_reason", { headers, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null);
      let res = await fetch(base + ",sold_out_until", { headers, cache: "no-store" });
      if (!res.ok) res = await fetch(base, { headers, cache: "no-store" });   // 400 without 0024; any refusal of the new column falls back too
      if (!res.ok) return false;
      const rows = await res.json();
      if (!Array.isArray(rows) || !rows.length) return false;
      const live = new Map(rows.map((r) => [String(r.menu_item_id), r]));
      let changed = false;
      for (const item of state.items) {
        const row = live.get(item.id);
        // A dish the branch has no row for cannot be ordered there (place_order refuses it), so it is not
        // offered. Before 2026-11-30 a missing row was skipped and the dish stayed orderable on the page,
        // which is how five dishes reached checkout and were refused (MUSE-REQUESTS #3).
        const paused = row && row.sold_out_until && Date.parse(row.sold_out_until) > Date.now();
        const available = Boolean(row) && row.available !== false && !paused;
        const priceCents = row && Number.isInteger(row.price_cents) ? row.price_cents : item.priceCents;
        if (available !== item.available || priceCents !== item.priceCents) changed = true;
        item.available = available; item.priceCents = priceCents; item.price = priceCents / 100;
      }
      const pause = await pauseRead;
      const row0 = Array.isArray(pause) && pause[0];
      const until = row0 && row0.orders_paused_until && Date.parse(row0.orders_paused_until) > Date.now() ? row0.orders_paused_until : null;
      if (until !== state.pausedUntil) changed = true;
      state.pausedUntil = until; state.pausedReason = until ? (row0.orders_paused_reason || "") : "";
      state.refreshedAt = Date.now();
      return changed;
    } catch { return false; }
  }

  const api = {
    LANGS, load, refresh, normalize, prime,
    get items() { return state.items; },
    get categories() { return state.categories; },
    get loaded() { return state.loaded; },
    get provisionalPrices() { return state.provisionalPrices; },
    // Ordering is only ever possible against database ids. If the menu did not load there is nothing
    // the server could price, so the storefront keeps the cart but refuses to start a checkout.
    // True when refresh() will read the live branch menu (a deployed page with Supabase configured).
    get live() { const cfg = root.AZAL_SUPABASE; return Boolean(cfg && cfg.url && cfg.anonKey && liveAllowed() && typeof fetch === "function"); },
    // 0027: while the branch has paused new orders, the ISO time it reopens; otherwise null.
    get pausedUntil() { return state.pausedUntil && Date.parse(state.pausedUntil) > Date.now() ? state.pausedUntil : null; },
    get orderable() { return state.loaded && state.items.length > 0; },
    byId(id) { return state.items.find((i) => i.id === String(id)) || null; },
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.AZAL_MENU = api;
})(typeof window === "undefined" ? globalThis : window);
