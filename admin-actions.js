/* Phase 1c — Cancel, refund (T-20) and points adjustment (T-13). Claude, 2026-11-30. Admin only, English only.
   Adds controls to two places the admin already uses:
     * the order detail: Cancel (before hand-over; refunds a paid order) or Refund (goodwill, after hand-over);
     * the opened customer: Adjust points, with the latest ledger entries and the resulting balance.
   Every action goes through one 0025 RPC, which checks the Admin role, validates and writes the audit log.
   Each form carries one request key, so a double click or a retry changes nothing twice. Refunds are TEST
   refunds and the screen says so. All text goes through textContent. */
(function (root) {
  "use strict";
  const T = {
    cancel: "Cancel order", cancelPaid: "Cancel and refund", refund: "Refund",
    reasonLabel: "Reason (the customer sees this)", reasonRefund: "Reason (kept in the order history)",
    confirmCancel: "Confirm cancellation", confirmRefund: "Confirm refund", close: "Keep the order", closeForm: "Cancel",
    testMode: "Test mode: no money moves. The refund is recorded for testing only.",
    seesCancel: "The customer will see: Cancelled. “{reason}”",
    pointsBack: "{n} redeemed points go back to the customer.",
    earnedBack: "Points earned on this order are taken back.",
    claimVoid: "A guest’s unclaimed points for this order are voided.",
    noCancel: "Handed over: cancellation is no longer possible.", closed: "Cancelled: nothing more to do.",
    refunded: "Refunded.", doneCancel: "Order {code} cancelled{paid}.", paidSuffix: " and refunded (test)",
    doneRefund: "Order {code} refunded (test).", stripeSuffix: "; the refund is on its way through Stripe (test)",
    doneRefundStripe: "Order {code}: the refund is on its way through Stripe (test). It shows as Refunded once Stripe confirms.", duplicate: " (already done: nothing changed)",
    adjust: "Adjust points", amount: "Points (use − to remove)", category: "Shown to the member as",
    note: "Internal note (not shown to the member)", confirmAdjust: "Confirm adjustment",
    preview: "Balance {from} → {to}", belowZero: "The balance cannot go below 0.",
    doneAdjust: "Saved. New balance {n}.", recent: "Latest points", none: "No points history yet.",
    cat_goodwill: "Goodwill", cat_correction: "Correction", cat_missed_points: "Missed points", cat_other: "Other",
    t_earn: "Earned", t_redeem: "Used", t_earn_reversal: "Taken back", t_redeem_refund: "Returned", t_adjustment: "Adjusted",
    e_reason_required: "Enter a reason.", e_reason_too_long: "The reason is too long (500 characters at most).",
    e_handed_over: "This order was handed over. Use Refund instead.", e_already_cancelled: "This order is already cancelled.",
    e_already_refunded: "This order is already refunded.", e_not_paid: "This order was not paid, so there is nothing to refund.",
    e_cancel_instead: "This order is not handed over yet. Cancel it instead; that refunds it too.",
    e_refund_in_progress: "A refund for this order is already on its way through Stripe. Nothing was changed.",
    e_refund_requires_provider: "This order was paid through Stripe. Refund it in Stripe; nothing was changed here.",
    e_payments_not_in_test_mode: "Test refunds are switched off on this database. Nothing was changed.",
    e_points_insufficient: "That would take the balance below 0.", e_invalid_delta: "Enter a whole number of points, not 0 (at most 100,000).",
    e_invalid_category: "Choose a category.", e_not_allowed: "Only the Admin can do this.", e_unknown_customer: "This customer no longer exists.",
    e_request_key_reused: "This form was already used for a different amount. Close it and start again.",
    e_order_not_found: "Order not found.", error: "Something went wrong. Nothing is shown as done until the server confirms it."
  };
  const L = (k, v) => { let s = T[k] || k; for (const x in v || {}) s = s.split("{" + x + "}").join(String(v[x])); return s; };
  const num = (n) => new Intl.NumberFormat("en-CA").format(Number(n || 0));
  const money = (c) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(Number(c || 0) / 100);
  const when = (iso) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", dateStyle: "medium" }).format(new Date(iso)); } catch { return ""; } };
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  // One key per opened form: 32 hex characters, which the server accepts (16–128 of [A-Za-z0-9_-]).
  function newKey() {
    const b = new Uint8Array(16);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  }
  // "+250", "-40", "−40" (typographic minus) -> integer; anything else -> null.
  function parseDelta(text) {
    const t = String(text || "").trim().replace(/−/g, "-").replace(/[\s,]/g, "");
    if (!/^[+-]?\d{1,6}$/.test(t)) return null;
    const n = Number(t); return n === 0 || Math.abs(n) > 100000 ? null : n;
  }

  function createApi(fetchFn, cfg, getToken) {
    const base = cfg && cfg.url ? String(cfg.url).replace(/\/+$/, "") : "";
    async function call(path, body) {
      const token = await getToken();
      const res = await fetchFn(base + path, { method: body ? "POST" : "GET", headers: { apikey: cfg.anonKey, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = await res.json().catch(() => null);
      if (!res.ok) { const m = String((data && (data.message || data.msg)) || "error"); throw Object.assign(new Error(m), { code: m }); }
      return data;
    }
    return {
      cancel: (order, reason, key) => call("/rest/v1/rpc/azal_admin_order_cancel", { p_order: order, p_reason: reason, p_key: key }),
      refund: (order, reason, key) => call("/rest/v1/rpc/azal_admin_order_refund", { p_order: order, p_reason: reason, p_key: key }),
      adjust: (user, delta, category, note, key) => call("/rest/v1/rpc/azal_admin_points_adjust", { p_user: user, p_delta: delta, p_category: category, p_note: note, p_key: key }),
      ledger: (user) => call("/rest/v1/points_ledger?select=id,entry_type,delta_points,reason,created_at&user_id=eq." + encodeURIComponent(user) + "&order=created_at.desc,id.desc&limit=8")
    };
  }
  const errorText = (e) => (e && T["e_" + e.code]) ? T["e_" + e.code] : T.error;
  const say = (node, text, bad) => { node.textContent = text; node.classList.toggle("admin-error", !!bad); };

  // ---------- order detail ----------
  function orderControls(detail, api, after) {
    const id = detail.dataset.orderId, code = detail.dataset.orderCode || "";
    const st = detail.dataset.status, pay = detail.dataset.paymentStatus;
    const box = el("div", "admin-actions admin-actions-order");
    const msg = el("p", "admin-note admin-actions-status"); msg.setAttribute("role", "status");
    let mode = null;
    // Open orders are cancelled (a paid one is refunded with it). A closed order that is still paid (handed over,
    // or rejected by the kitchen) can be refunded. Anything else has nothing left to do.
    if ((st === "handed_over" || st === "cancelled") && pay === "paid") mode = "refund";
    else if (pay === "refunded") box.append(el("p", "admin-note", L("refunded")));
    else if (st === "cancelled") box.append(el("p", "admin-note", L("closed")));
    else if (st === "handed_over") box.append(el("p", "admin-note", L("noCancel")));
    else mode = "cancel";
    if (!mode) { box.append(msg); return box; }
    const paid = pay === "paid";
    const open = el("button", "button admin-detail-button admin-actions-open", mode === "refund" ? L("refund") : paid ? L("cancelPaid") : L("cancel")); open.type = "button";
    open.addEventListener("click", () => {
      if (box.querySelector("form")) return;
      const key = newKey();
      const f = el("form", "admin-actions-form"); f.dataset.mode = mode;
      const lab = el("label", "admin-report-field", mode === "refund" ? L("reasonRefund") : L("reasonLabel"));
      const reason = document.createElement("textarea"); reason.name = "reason"; reason.rows = 2; reason.maxLength = 500; lab.append(reason);
      const seen = el("p", "admin-note admin-actions-preview");
      const facts = el("ul", "admin-actions-facts");
      if (paid) facts.append(el("li", "admin-actions-test", L("testMode") + " " + money(detail.dataset.totalCents)));
      const pts = Number(detail.dataset.redeemedPoints || 0);
      if (paid && pts > 0) facts.append(el("li", null, L("pointsBack", { n: num(pts) })));
      if (mode === "refund") { facts.append(el("li", null, L("earnedBack")), el("li", null, L("claimVoid"))); }
      const showPreview = () => { seen.textContent = mode === "cancel" ? L("seesCancel", { reason: reason.value.trim() || "…" }) : ""; };
      reason.addEventListener("input", showPreview); showPreview();
      const go = el("button", "button button-gold", mode === "refund" ? L("confirmRefund") : L("confirmCancel")); go.type = "submit";
      const keep = el("button", "button admin-detail-button", L("close")); keep.type = "button";
      keep.addEventListener("click", () => { f.remove(); open.hidden = false; say(msg, ""); });
      f.append(lab, seen, facts, go, keep);
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!reason.value.trim()) { say(msg, L("e_reason_required"), true); reason.focus(); return; }
        go.disabled = true; keep.disabled = true; say(msg, "…");
        try {
          const r = mode === "refund" ? await api.refund(id, reason.value, key) : await api.cancel(id, reason.value, key);
          const viaStripe = r && Number(r.refund_pending_cents) > 0;
          const text = mode === "refund" ? L(viaStripe ? "doneRefundStripe" : "doneRefund", { code })
            : L("doneCancel", { code, paid: viaStripe ? L("stripeSuffix") : r && r.payment_status === "refunded" ? L("paidSuffix") : "" });
          say(msg, text + (r && r.duplicate ? L("duplicate") : ""));
          f.remove(); open.remove(); after();
        } catch (err) { go.disabled = false; keep.disabled = false; say(msg, errorText(err), true); }
      });
      open.hidden = true; box.insertBefore(f, msg); reason.focus();
    });
    box.append(open, msg);
    return box;
  }

  // ---------- customer: points ----------
  function pointsControls(card, api, after) {
    const user = card.dataset.userId;
    let balance = Number(card.dataset.balance || 0);
    const box = el("div", "admin-actions admin-actions-points");
    const msg = el("p", "admin-note admin-actions-status"); msg.setAttribute("role", "status");
    const list = el("ul", "admin-actions-ledger"); list.setAttribute("aria-label", L("recent"));
    const loadLedger = async () => {
      try {
        const rows = await api.ledger(user);
        list.replaceChildren();
        if (!rows || !rows.length) { list.append(el("li", "admin-note", L("none"))); return; }
        for (const r of rows) {
          const sign = r.delta_points > 0 ? "+" : "−";
          const what = L("t_" + r.entry_type) + (r.entry_type === "adjustment" ? " · " + L("cat_" + r.reason) : "");
          list.append(el("li", "admin-record-meta", when(r.created_at) + " · " + what + " · " + sign + num(Math.abs(r.delta_points))));
        }
      } catch { list.replaceChildren(el("li", "admin-note", L("error"))); }
    };
    const open = el("button", "button admin-detail-button admin-actions-open", L("adjust")); open.type = "button";
    open.addEventListener("click", () => {
      if (box.querySelector("form")) return;
      const key = newKey();
      const f = el("form", "admin-actions-form"); f.dataset.mode = "adjust";
      const la = el("label", "admin-report-field", L("amount"));
      const amt = document.createElement("input"); amt.name = "delta"; amt.inputMode = "numeric"; amt.maxLength = 8; amt.dir = "ltr"; la.append(amt);
      const lc = el("label", "admin-report-field", L("category"));
      const cat = document.createElement("select"); cat.name = "category";
      for (const c of ["goodwill", "correction", "missed_points", "other"]) { const o = el("option", null, L("cat_" + c)); o.value = c; cat.append(o); }
      lc.append(cat);
      const ln = el("label", "admin-report-field", L("note"));
      const note = document.createElement("textarea"); note.name = "note"; note.rows = 2; note.maxLength = 500; ln.append(note);
      const prev = el("p", "admin-note admin-actions-preview");
      const go = el("button", "button button-gold", L("confirmAdjust")); go.type = "submit";
      const keep = el("button", "button admin-detail-button", L("closeForm")); keep.type = "button";
      keep.addEventListener("click", () => { f.remove(); open.hidden = false; say(msg, ""); });
      const showPreview = () => {
        const d = parseDelta(amt.value);
        if (d == null) { prev.textContent = ""; go.disabled = false; return; }
        const to = balance + d;
        prev.textContent = L("preview", { from: num(balance), to: num(to) }) + (to < 0 ? " · " + L("belowZero") : "");
        prev.classList.toggle("admin-error", to < 0); go.disabled = to < 0;
      };
      amt.addEventListener("input", showPreview);
      f.append(la, lc, ln, prev, go, keep);
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const d = parseDelta(amt.value);
        if (d == null) { say(msg, L("e_invalid_delta"), true); amt.focus(); return; }
        if (balance + d < 0) { say(msg, L("e_points_insufficient"), true); amt.focus(); return; }
        if (!note.value.trim()) { say(msg, L("e_reason_required"), true); note.focus(); return; }
        go.disabled = true; keep.disabled = true; say(msg, "…");
        try {
          const r = await api.adjust(user, d, cat.value, note.value, key);
          balance = Number(r && r.balance != null ? r.balance : balance + d); card.dataset.balance = String(balance);
          // The directory line "+1… · Points balance: 4,279" follows the server's new balance at once (Muse, request #2).
          for (const span of card.querySelectorAll(".admin-record-meta")) if (/balance: [\d,]+/i.test(span.textContent)) span.textContent = span.textContent.replace(/(balance: )[\d,]+/i, "$1" + num(balance));
          say(msg, L("doneAdjust", { n: num(balance) }) + (r && r.duplicate ? L("duplicate") : ""));
          f.remove(); open.hidden = false; loadLedger(); after();
        } catch (err) { go.disabled = false; keep.disabled = false; say(msg, errorText(err), true); }
      });
      open.hidden = true; box.insertBefore(f, list); amt.focus();
    });
    box.append(open, msg, el("h3", null, L("recent")), list);
    loadLedger();
    return box;
  }

  function mount(rootEl, api, opts) {
    const isAdmin = () => !!(opts && opts.isAdmin && opts.isAdmin());
    const scan = () => {
      if (!isAdmin()) return;
      for (const d of rootEl.querySelectorAll(".admin-order-detail[data-order-id]")) {
        const box = d.querySelector(".admin-actions-order");
        if (box && box.dataset.for === d.dataset.orderId + "|" + d.dataset.status + "|" + d.dataset.paymentStatus) continue;
        if (box) box.remove();
        const nb = orderControls(d, api, opts.afterOrder || (() => {})); nb.dataset.for = d.dataset.orderId + "|" + d.dataset.status + "|" + d.dataset.paymentStatus;
        const back = [...d.children].reverse().find((c) => c.tagName === "BUTTON");
        d.insertBefore(nb, back || null);
      }
      for (const card of rootEl.querySelectorAll(".admin-record[data-user-id]")) {
        const box = card.querySelector(".admin-actions-points");
        if (!card.closest(".admin-customer-detail")) { if (box) box.remove(); continue; }
        if (!box) card.append(pointsControls(card, api, opts.afterPoints || (() => {})));
      }
    };
    const mo = new MutationObserver(() => scan());
    mo.observe(rootEl, { childList: true, subtree: true });
    scan();
    return { scan, stop: () => mo.disconnect() };
  }

  root.AZALAdminActions = { mount, parseDelta, newKey, createApi, T };
  if (typeof module !== "undefined" && module.exports) { module.exports = root.AZALAdminActions; return; }
  const rootEl = document.getElementById("adminRoot");
  if (!rootEl || typeof MutationObserver !== "function") return;
  const cfg = root.AZAL_SUPABASE || {};
  if (!cfg.url) return;
  const api = createApi(root.fetch.bind(root), cfg, async () => { const s = root.AZALAuth && await root.AZALAuth.session(); if (!s || !s.access_token) throw new Error("signed_out"); return s.access_token; });
  // The server is the authority; this only avoids showing Admin-only controls to a manager.
  mount(rootEl, api, {
    isAdmin: () => !!(root.AZALAdminAccess && root.AZALAdminAccess.role === "admin"),
    afterOrder: () => { root.setTimeout(() => root.location.reload(), 1600); }
  });
})(typeof window !== "undefined" ? window : globalThis);
