/* AZAL dish options and extras (Claude, 2026-11-29, 0023).
   A dish with option groups (a size, extra toppings, toppings to leave off, extra Sahawiq) opens a
   small sheet when it is added. The guest's choices travel to place_order as option ids and counts
   only: the server checks every choice against the dish and prices it from the database. The running
   price shown here uses the same menu figures so the guest sees what will be charged, and the cart
   and checkout show the server's figures once the order is placed.

   Cart keys: the plain database id means the dish exactly as the menu lists it, at the menu price:
   every required group at its first choice (a Quarter chicken, a Single Mandi) and nothing else. So a
   one-tap Add, a shared tray and a saved cart all keep working unchanged. A dish with other choices is
   "<dish id>~<option id>[*count].<option id>..." with the option ids sorted, so the same dish with the
   same choices is one cart line and the same dish with different choices is two.

   Add stays one tap: it adds the dish as listed. "Choose options" opens the sheet. Only a dish whose
   required choice is a pure preference at one price (which drink comes with the deal) opens the sheet
   from Add, because there is no menu version to add without asking. */
(function (root) {
  "use strict";
  const SEP = "~";
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const itemId = (key) => String(key == null ? "" : key).split(SEP)[0];

  // sel: a Map (or plain object) of option id -> count. Counts of 0 are dropped.
  function keyOf(id, sel) {
    const entries = [...(sel instanceof Map ? sel : new Map(Object.entries(sel || {})))]
      .map(([o, n]) => [String(o), Math.trunc(Number(n) || 0)]).filter(([, n]) => n > 0)
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    if (!entries.length) return String(id);
    return String(id) + SEP + entries.map(([o, n]) => (n === 1 ? o : o + "*" + n)).join(".");
  }
  function parseKey(key) {
    const [id, rest] = String(key == null ? "" : key).split(SEP);
    const sel = new Map();
    if (rest) for (const part of rest.split(".")) {
      const [o, n] = part.split("*");
      if (!UUID.test(o)) return { id, sel, ok: false };
      const c = n === undefined ? 1 : Number(n);
      if (!Number.isInteger(c) || c < 1 || c > 20) return { id, sel, ok: false };
      sel.set(o, (sel.get(o) || 0) + c);
    }
    return { id, sel, ok: true };
  }

  const groupsOf = (p) => (p && Array.isArray(p.groups) ? p.groups : []);
  const hasOptions = (p) => groupsOf(p).length > 0;
  const findChoice = (p, oid) => { for (const g of groupsOf(p)) for (const c of g.choices) if (c.id === oid) return { g, c }; return null; };
  const minOf = (g) => Math.max(g.min || 0, g.required ? 1 : 0);

  // The same rules as place_order v5, so a choice the server would refuse is caught here first.
  function validate(p, sel) {
    for (const [oid, n] of sel) {
      const f = findChoice(p, oid);
      if (!f) return { ok: false, code: "option_unavailable" };
      if (n > f.c.maxQty) return { ok: false, code: "options_too_many", group: f.g.id };
    }
    for (const g of groupsOf(p)) {
      const chosen = g.choices.reduce((s, c) => s + (sel.get(c.id) || 0), 0);
      if (chosen < minOf(g)) return { ok: false, code: "options_required", group: g.id };
      if (chosen > g.max) return { ok: false, code: "options_too_many", group: g.id };
    }
    return { ok: true };
  }
  // What a guest starts from: the first choice of every required group (a Quarter chicken, the first
  // drink), which is the dish at the price the menu shows. Everything optional starts unchosen.
  function defaults(p) {
    const sel = new Map();
    for (const g of groupsOf(p)) for (let i = 0; i < minOf(g) && i < g.choices.length; i++) sel.set(g.choices[i].id, 1);
    return sel;
  }
  const sameSel = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
  // The cart key for a choice: the plain id when it is the menu version, so one dish is one cart line.
  const canonicalKey = (p, sel) => (sameSel(sel, defaults(p)) ? String(p.id) : keyOf(p.id, sel));
  // The choices a cart line stands for, with the menu version filled in for a plain id.
  function effectiveSel(p, key) {
    const parsed = parseKey(key);
    if (!parsed.ok || !p) return new Map();
    return parsed.sel.size ? parsed.sel : defaults(p);
  }
  // Add asks first only when a required choice is a preference with no price difference (the deal's drink).
  const needsChoice = (p) => groupsOf(p).some((g) => minOf(g) > 0 && g.choices.length > 1 && g.choices.every((c) => c.deltaCents === g.choices[0].deltaCents));
  function unitCents(p, sel) {
    let c = p ? Number(p.priceCents) || 0 : 0;
    for (const [oid, n] of sel || []) { const f = findChoice(p, oid); if (f) c += n * f.c.deltaCents; }
    return c;
  }
  // A saved or shared cart line is brought in line with today's menu: options the dish no longer offers
  // are dropped, and a required group with nothing chosen gets its first choice. Every change shows in
  // the cart line before anything is ordered. Null when the line cannot be made valid.
  function normalizeKey(p, key) {
    if (!p) return null;
    const parsed = parseKey(key);
    if (!parsed.ok) return null;
    if (!hasOptions(p) || !parsed.sel.size) return String(p.id);
    const sel = new Map([...parsed.sel].filter(([oid]) => findChoice(p, oid)));
    for (const g of groupsOf(p)) {
      let chosen = g.choices.reduce((s, c) => s + (sel.get(c.id) || 0), 0);
      for (const c of g.choices) { if (chosen >= minOf(g)) break; if (!sel.has(c.id)) { sel.set(c.id, 1); chosen++; } }
    }
    for (const [oid, n] of sel) { const f = findChoice(p, oid); if (n > f.c.maxQty) sel.set(oid, f.c.maxQty); }
    return validate(p, sel).ok ? canonicalKey(p, sel) : null;
  }
  const pick = (m, lang) => (m && (m[lang] || m.en)) || "";
  // The chosen options in menu order, for the cart line: "Half · Fried Onions · Extra Sahawiq × 3".
  function describe(p, sel, lang, nf) {
    const out = [];
    for (const g of groupsOf(p)) for (const c of g.choices) {
      const n = sel.get(c.id) || 0;
      if (n) out.push(pick(c.name, lang) + (n > 1 ? " × " + (nf ? nf.format(n) : n) : ""));
    }
    return out.join(" · ");
  }
  // What place_order receives: option ids and counts, never a price.
  const toOrderOptions = (sel) => [...sel].map(([option_id, n]) => (n === 1 ? { option_id } : { option_id, quantity: n }));

  const api = { SEP, itemId, keyOf, parseKey, hasOptions, needsChoice, validate, defaults, canonicalKey, effectiveSel, unitCents, normalizeKey, describe, toOrderOptions };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.AZALOptions = api;
  if (typeof document === "undefined") return;

  /* ---------- the sheet ---------- */
  const S = {
    en: { qtyLess: "One fewer", qtyMore: "One more", qty: "Quantity", add: "Add to order · {price}", required: "Required · choose 1", chooseOne: "Choose 1 (optional)", upTo: "Choose up to {n}", upToRequired: "Required · choose {min} to {n}",
      none: "None", close: "Close", customize: "Choose options", needOne: "Please choose one: {group}.", tooMany: "That is more than this choice allows.", more: "One more {name}", less: "One less {name}" },
    fr: { qtyLess: "Un de moins", qtyMore: "Un de plus", qty: "Quantité", add: "Ajouter à la commande · {price}", required: "Obligatoire · choisissez-en 1", chooseOne: "Choisissez-en 1 (facultatif)", upTo: "Jusqu’à {n} choix", upToRequired: "Obligatoire · de {min} à {n} choix",
      none: "Aucun", close: "Fermer", customize: "Choisir les options", needOne: "Veuillez faire un choix : {group}.", tooMany: "C’est plus que ce choix ne permet.", more: "Un {name} de plus", less: "Un {name} de moins" },
    ar: { qtyLess: "واحد أقل", qtyMore: "واحد أكثر", qty: "الكمية", add: "أضف إلى الطلب · {price}", required: "مطلوب · اختر واحداً", chooseOne: "اختر واحداً (اختياري)", upTo: "اختر حتى {n}", upToRequired: "مطلوب · اختر من {min} إلى {n}",
      none: "بدون", close: "إغلاق", customize: "اختر الإضافات", needOne: "اختر من فضلك: {group}.", tooMany: "هذا أكثر مما يسمح به هذا الاختيار.", more: "زيادة {name}", less: "إنقاص {name}" },
  };
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const loc = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const L = (k, v) => { let s = S[lang()][k] || S.en[k]; for (const x in v || {}) s = s.split("{" + x + "}").join(v[x]); return s; };
  // Same bidi rule as script.js (F-WALK-3): in Arabic every price is a left-to-right isolate.
  const money = (c) => { const s = new Intl.NumberFormat(loc(), { style: "currency", currency: "CAD" }).format(c / 100); return lang() === "ar" ? "⁦" + s.replace(/‏/g, "") + "⁩" : s; };
  const plus = (c) => (c > 0 ? "+" + money(c) : c < 0 ? "−" + money(-c) : "");
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let open = null; // { wrap, product, sel, onAdd, returnTo }
  function close() {
    if (!open) return;
    const { wrap, returnTo } = open; open = null;
    wrap.remove(); document.removeEventListener("keydown", onKey, true);
    // The page behind stays still while the sheet is open (the same lock the cart and checkout use).
    if (!document.querySelector(".cart-drawer.open, .checkout-modal.open")) document.body.classList.remove("locked");
    if (returnTo && typeof returnTo.focus === "function") returnTo.focus();
  }
  function onKey(e) {
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === "Tab") { // keep focus inside the sheet
      const f = [...open.wrap.querySelectorAll("button:not([disabled]),input:not([disabled])")];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  function paint() {
    if (!open) return;
    const { wrap, product: p, sel } = open, l = lang(), nf = new Intl.NumberFormat(loc());
    const body = wrap.querySelector(".dish-options-groups"); body.replaceChildren();
    wrap.querySelector(".dish-options-title").textContent = (p.i18n && p.i18n[l] && p.i18n[l].name) || p.name;
    // SITE LOOK 2026-12: the dish's photo (or a calm placeholder until the owner's photos land) and its description.
    const media = wrap.querySelector(".dish-options-media"), imgSrc = /^https:\/\//i.test(String(p.image || "")) || /^[\w./-]+$/.test(String(p.image || "")) ? String(p.image || "") : "";
    if (media) { media.replaceChildren(); if (imgSrc) { const im = el("img"); im.alt = ""; im.addEventListener("error", () => im.replaceWith(el("span", "photo-slot"))); im.src = imgSrc; media.append(im); } else media.append(el("span", "photo-slot")); }
    const descEl = wrap.querySelector(".dish-options-desc"); if (descEl) descEl.textContent = (p.i18n && p.i18n[l] && p.i18n[l].description) || p.description || "";
    const qn = wrap.querySelector(".dish-options-qtyn"); if (qn) qn.textContent = nf.format(open.qty);
    const qm = wrap.querySelector("[data-qty='-1']"); if (qm) { qm.disabled = open.qty <= 1; qm.setAttribute("aria-label", L("qtyLess")); }
    const qp = wrap.querySelector("[data-qty='1']"); if (qp) { qp.disabled = open.qty >= 20; qp.setAttribute("aria-label", L("qtyMore")); }
    const qg = wrap.querySelector(".dish-options-qtybox"); if (qg) qg.setAttribute("aria-label", L("qty"));
    wrap.querySelector(".dish-options-close").setAttribute("aria-label", L("close"));
    groupsOf(p).forEach((g, gi) => {
      const fs = el("fieldset", "dish-options-group"); fs.dataset.group = g.id;
      const lg = el("legend", null, pick(g.name, l)); fs.append(lg);
      const chosen = g.choices.reduce((s, c) => s + (sel.get(c.id) || 0), 0);
      const single = g.max === 1;
      if (single && minOf(g) && g.choices.length <= 4) fs.classList.add("is-segments"); // SITE LOOK 2026-12: a required size reads as segments
      const rule = single ? (minOf(g) ? L("required") : L("chooseOne")) : minOf(g) ? L("upToRequired", { min: nf.format(minOf(g)), n: nf.format(g.max) }) : L("upTo", { n: nf.format(g.max) });
      fs.append(el("p", "dish-options-rule", rule));
      const name = "dopt-" + gi;
      const row = (input, label, price) => { const lab = el("label", "dish-options-choice"); lab.append(input, el("span", "dish-options-name", label)); if (price) lab.append(el("span", "dish-options-price", price)); return lab; };
      if (single) {
        if (!minOf(g)) { // an optional single choice can be left at "None": a real choice, not a dead control
          const r = el("input"); r.type = "radio"; r.name = name; r.checked = chosen === 0;
          r.addEventListener("change", () => { for (const c of g.choices) sel.delete(c.id); paint(); });
          fs.append(row(r, L("none"), ""));
        }
        for (const c of g.choices) {
          const r = el("input"); r.type = "radio"; r.name = name; r.value = c.id; r.checked = (sel.get(c.id) || 0) > 0;
          r.addEventListener("change", () => { for (const x of g.choices) sel.delete(x.id); sel.set(c.id, 1); paint(); });
          fs.append(row(r, pick(c.name, l), plus(c.deltaCents)));
        }
      } else {
        for (const c of g.choices) {
          const n = sel.get(c.id) || 0;
          if (c.maxQty > 1) { // a counted extra (Extra Sahawiq up to 10): a stepper, not a checkbox
            const wrapQ = el("div", "dish-options-choice dish-options-qty");
            wrapQ.append(el("span", "dish-options-name", pick(c.name, l)), el("span", "dish-options-price", plus(c.deltaCents)));
            const minus = el("button", "dish-options-step", "−"); minus.type = "button";
            minus.setAttribute("aria-label", L("less", { name: pick(c.name, l) })); minus.disabled = n === 0;
            const count = el("span", "dish-options-count", nf.format(n)); count.setAttribute("aria-live", "polite");
            const plusB = el("button", "dish-options-step", "+"); plusB.type = "button";
            plusB.setAttribute("aria-label", L("more", { name: pick(c.name, l) })); plusB.disabled = n >= c.maxQty || chosen >= g.max;
            minus.addEventListener("click", () => { const v = (sel.get(c.id) || 0) - 1; if (v > 0) sel.set(c.id, v); else sel.delete(c.id); paint(); focusAgain(c.id, "minus"); });
            plusB.addEventListener("click", () => { sel.set(c.id, (sel.get(c.id) || 0) + 1); paint(); focusAgain(c.id, "plus"); });
            minus.dataset.opt = c.id; minus.dataset.step = "minus"; plusB.dataset.opt = c.id; plusB.dataset.step = "plus";
            const steps = el("span", "dish-options-steps"); steps.append(minus, count, plusB); wrapQ.append(steps);
            fs.append(wrapQ);
          } else {
            const cb = el("input"); cb.type = "checkbox"; cb.value = c.id; cb.checked = n > 0;
            // A full group disables the boxes still unticked: they cannot be chosen, and they look it.
            cb.disabled = !cb.checked && chosen >= g.max;
            cb.addEventListener("change", () => { if (cb.checked) sel.set(c.id, 1); else sel.delete(c.id); paint(); focusAgain(c.id); });
            cb.dataset.opt = c.id;
            fs.append(row(cb, pick(c.name, l), plus(c.deltaCents)));
          }
        }
      }
      body.append(fs);
    });
    const v = validate(p, sel), btn = wrap.querySelector(".dish-options-add");
    btn.textContent = L("add", { price: money(unitCents(p, sel) * open.qty) });
    btn.disabled = false; // always pressable: a missing choice is explained, not silently blocked
    wrap.querySelector(".dish-options-error").textContent = "";
    btn.dataset.valid = String(v.ok);
  }
  function focusAgain(oid, step) {
    if (!open) return;
    const t = open.wrap.querySelector(step ? `[data-opt="${oid}"][data-step="${step}"]` : `input[data-opt="${oid}"]`);
    if (t && !t.disabled) t.focus(); else { const any = open.wrap.querySelector(`[data-opt="${oid}"]:not([disabled])`); if (any) any.focus(); }
  }
  function openSheet(product, { onAdd, returnTo, sel } = {}) {
    close();
    const wrap = el("div", "dish-options-backdrop");
    const sheet = el("div", "dish-options"); sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-labelledby", "dishOptionsTitle"); sheet.id = "dishOptions";
    const head = el("div", "dish-options-head");
    const h = el("h2", "dish-options-title"); h.id = "dishOptionsTitle";
    const x = el("button", "dish-options-close", "×"); x.type = "button";
    head.append(h);
    const groups = el("div", "dish-options-groups");
    const media = el("div", "dish-options-media"); media.setAttribute("aria-hidden", "true");
    const desc = el("p", "dish-options-desc");
    const scroll = el("div", "dish-options-scroll"); scroll.append(media, head, desc, groups);
    const qbox = el("div", "dish-options-qtybox"); qbox.setAttribute("role", "group");
    const qMinus = el("button", "dish-options-step", "−"); qMinus.type = "button"; qMinus.dataset.qty = "-1";
    const qPlus = el("button", "dish-options-step", "+"); qPlus.type = "button"; qPlus.dataset.qty = "1";
    const qN = el("span", "dish-options-qtyn", "1"); qN.setAttribute("aria-live", "polite");
    qbox.append(qMinus, qN, qPlus);
    const err = el("p", "dish-options-error"); err.setAttribute("role", "alert");
    const add = el("button", "button button-gold dish-options-add"); add.type = "button"; add.id = "dishOptionsAdd";
    const footRow = el("div", "dish-options-footrow"); footRow.append(qbox, add);
    const foot = el("div", "dish-options-foot"); foot.append(err, footRow);
    sheet.append(x, scroll, foot); wrap.append(sheet);
    open = { wrap, product, sel: new Map(sel || defaults(product)), onAdd, returnTo: returnTo || document.activeElement, qty: 1 };
    for (const qb of [qMinus, qPlus]) qb.addEventListener("click", () => { if (!open) return; open.qty = Math.max(1, Math.min(20, open.qty + Number(qb.dataset.qty))); paint(); qb.disabled ? add.focus() : qb.focus(); });
    x.addEventListener("click", close);
    wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
    add.addEventListener("click", () => {
      if (!open) return;
      const v = validate(open.product, open.sel);
      if (!v.ok) {
        const g = groupsOf(open.product).find((x2) => x2.id === v.group);
        err.textContent = v.code === "options_required" && g ? L("needOne", { group: pick(g.name, lang()) }) : L("tooMany");
        const fs = g && wrap.querySelector(`fieldset[data-group="${g.id}"] input, fieldset[data-group="${g.id}"] button`); if (fs) fs.focus();
        return;
      }
      const key = canonicalKey(open.product, open.sel), cb = open.onAdd, n = open.qty;
      close();
      if (typeof cb === "function") for (let i = 0; i < n; i++) cb(key);
    });
    document.body.append(wrap);
    document.body.classList.add("locked");
    document.addEventListener("keydown", onKey, true);
    paint();
    const first = sheet.querySelector("input:checked, input, button.dish-options-step"); (first || add).focus();
  }
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  root.AZALOptions.open = openSheet;
  root.AZALOptions.label = (k) => L(k);
  root.AZALOptions.close = close;
  Object.defineProperty(root.AZALOptions, "isOpen", { get: () => Boolean(open) });
})(typeof window !== "undefined" ? window : globalThis);
