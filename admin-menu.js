/* Phase 1b — Menu manager (T-21 launch scope). Claude, 2026-11-29.
   One screen for a branch's menu: each dish has three states (Available / Sold out today / Off), a per-branch price,
   and, for an admin, its names and descriptions in EN/FR/AR and a retire/restore switch. Photos and option groups
   come later. Every write goes through a 0024 RPC that checks the role on the server and writes the audit log;
   this file only shows what those RPCs allow. Every value is rendered with textContent. */
(function (root) {
  "use strict";
  const TZ = "America/Toronto";
  const S = {
    en: { title: "Menu", branch: "Branch", search: "Search dishes", all: "All", available: "Available", soldOut: "Sold out today",
      off: "Off", retired: "Retired", edit: "Edit", save: "Save", cancel: "Cancel", saving: "Saving…", saved: "Saved.",
      price: "Price ($)", nameEn: "Name (English)", nameFr: "Name (French)", nameAr: "Name (Arabic)", descEn: "Description (English)",
      descFr: "Description (French)", descAr: "Description (Arabic)", otherLangsKept: "The French and Arabic names guests see stay as they are.", retire: "Retire dish", restore: "Restore dish",
      backAt: "Back on sale {time}", notOnBranch: "Not on this branch's menu", loading: "Loading the menu…",
      empty: "No dishes match.", error: "That did not save. Check the connection and try again.",
      loadError: "The menu could not be loaded. Is migration 0024 applied?", stateLabel: "Availability of {name}",
      e_invalid_price: "Enter a price between $0 and $1,000.", e_invalid_name: "English and French names are required (80 characters at most).",
      e_invalid_description: "A description holds 600 characters at most.", e_not_allowed: "Your account cannot change this.",
      uncategorised: "Other", namesAdminOnly: "Names are shared by every branch; only an admin can change them.",
      retiredNote: "Retired: hidden from the menu and refused at checkout. Past orders keep their details.",
      counts: "{available} available · {sold} sold out · {off} off" },
    fr: { title: "Menu", branch: "Succursale", search: "Rechercher un plat", all: "Tous", available: "Disponible", soldOut: "Épuisé aujourd’hui",
      off: "Retiré de la vente", retired: "Archivé", edit: "Modifier", save: "Enregistrer", cancel: "Annuler", saving: "Enregistrement…", saved: "Enregistré.",
      price: "Prix ($)", nameEn: "Nom (anglais)", nameFr: "Nom (français)", nameAr: "Nom (arabe)", descEn: "Description (anglais)",
      descFr: "Description (français)", descAr: "Description (arabe)", retire: "Archiver le plat", restore: "Rétablir le plat",
      backAt: "De retour {time}", notOnBranch: "Absent du menu de cette succursale", loading: "Chargement du menu…",
      empty: "Aucun plat ne correspond.", error: "Rien n’a été enregistré. Vérifiez la connexion et réessayez.",
      loadError: "Le menu n’a pas pu être chargé. La migration 0024 est-elle appliquée ?", stateLabel: "Disponibilité de {name}",
      e_invalid_price: "Entrez un prix entre 0 $ et 1 000 $.", e_invalid_name: "Les noms anglais et français sont requis (80 caractères au plus).",
      e_invalid_description: "Une description compte 600 caractères au plus.", e_not_allowed: "Votre compte ne peut pas modifier ceci.",
      uncategorised: "Autres", namesAdminOnly: "Les noms sont communs à toutes les succursales ; seul un administrateur peut les modifier.",
      retiredNote: "Archivé : masqué du menu et refusé au paiement. Les commandes passées gardent leurs détails.",
      counts: "{available} disponibles · {sold} épuisés · {off} retirés" },
    ar: { title: "المنيو", branch: "الفرع", search: "ابحث عن طبق", all: "الكل", available: "متوفر", soldOut: "نفد اليوم",
      off: "موقوف", retired: "مؤرشف", edit: "تعديل", save: "حفظ", cancel: "إلغاء", saving: "جارٍ الحفظ…", saved: "تم الحفظ.",
      price: "السعر ($)", nameEn: "الاسم (إنجليزي)", nameFr: "الاسم (فرنسي)", nameAr: "الاسم (عربي)", descEn: "الوصف (إنجليزي)",
      descFr: "الوصف (فرنسي)", descAr: "الوصف (عربي)", retire: "أرشفة الطبق", restore: "إعادة الطبق",
      backAt: "يعود {time}", notOnBranch: "ليس في منيو هذا الفرع", loading: "جارٍ تحميل المنيو…",
      empty: "لا أطباق مطابقة.", error: "لم يُحفظ شيء. تحقق من الاتصال وحاول مجدداً.",
      loadError: "تعذّر تحميل المنيو. هل طُبّق الترحيل 0024؟", stateLabel: "توفر {name}",
      e_invalid_price: "أدخل سعراً بين 0 و1000 دولار.", e_invalid_name: "الاسمان الإنجليزي والفرنسي مطلوبان (80 حرفاً كحد أقصى).",
      e_invalid_description: "الوصف 600 حرف كحد أقصى.", e_not_allowed: "حسابك لا يملك صلاحية هذا التغيير.",
      uncategorised: "أخرى", namesAdminOnly: "الأسماء مشتركة بين كل الفروع؛ يغيّرها المدير العام فقط.",
      retiredNote: "مؤرشف: مخفي من المنيو ومرفوض عند الدفع. الطلبات السابقة تحتفظ بتفاصيلها.",
      counts: "{available} متوفر · {sold} نفد · {off} موقوف" }
  };
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const L = (k, v) => { let s = S[lang()][k] || S.en[k] || k; for (const x in v || {}) s = s.split("{" + x + "}").join(v[x]); return s; };
  const loc = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const money = (c) => { const s = new Intl.NumberFormat(loc(), { style: "currency", currency: "CAD" }).format(Number(c || 0) / 100); return lang() === "ar" ? "⁦" + s + "⁩" : s; };
  const timeOf = (iso) => new Intl.DateTimeFormat(loc(), { timeZone: TZ, weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };
  const pick = (o, base) => (o[base + "_" + lang()] || o[base + "_en"] || "");
  const branchName = (slug) => (root.AZALBranchName ? root.AZALBranchName(slug) : slug);

  // A dish's state as the guest experiences it right now.
  function stateOf(item, nowMs) {
    if (!item.active) return "retired";
    if (!item.on_branch) return "absent";
    if (!item.available) return "off";
    if (item.sold_out_until && Date.parse(item.sold_out_until) > nowMs) return "sold_out_today";
    return "available";
  }
  // "12.50" -> 1250. Refuses anything that is not a plain amount with at most two decimals.
  function toCents(text) {
    const t = String(text || "").trim().replace(",", ".");
    if (!/^\d{1,4}(\.\d{1,2})?$/.test(t)) return null;
    const [d, c = ""] = t.split(".");
    return Number(d) * 100 + Number((c + "00").slice(0, 2));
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
      branches: () => call("/rest/v1/branches?select=slug,name_en&active=eq.true&order=slug"),
      menu: (branch) => call("/rest/v1/rpc/azal_admin_menu", { p_branch_slug: branch }),
      setState: (branch, item, state) => call("/rest/v1/rpc/azal_admin_menu_set_availability", { p_branch_slug: branch, p_item: item, p_state: state }),
      update: (branch, item, cents, texts) => call("/rest/v1/rpc/azal_admin_menu_update_item", Object.assign({ p_branch_slug: branch, p_item: item, p_price_cents: cents }, texts || {})),
      setActive: (item, active) => call("/rest/v1/rpc/azal_admin_menu_set_active", { p_item: item, p_active: active })
    };
  }

  function panel(role, assigned) {
    const cfg = root.AZAL_SUPABASE || {};
    const api = createApi(root.fetch.bind(root), cfg, async () => { const s = root.AZALAuth && await root.AZALAuth.session(); if (!s || !s.access_token) throw new Error("signed_out"); return s.access_token; });
    const wrap = el("section", "admin-panel admin-menu"); wrap.id = "adminMenu";
    const ui = { branches: (assigned || []).slice(), branch: (assigned || [])[0] || "", data: null, filter: "all", term: "", editing: null, busy: new Set(), message: "" };
    const status = el("p", "admin-note admin-menu-status"); status.setAttribute("role", "status");

    function say(text, bad) { ui.message = text || ""; status.textContent = ui.message; status.classList.toggle("admin-error", !!bad); }
    function errorText(e) { const c = e && e.code; return S.en["e_" + c] ? L("e_" + c) : L("error"); }

    async function load() {
      say(L("loading"));
      try {
        if (role === "admin" && !ui.branches.length) { const rows = await api.branches(); ui.branches = (rows || []).map((b) => b.slug); ui.branch = ui.branch || ui.branches[0] || ""; }
        if (!ui.branch) { ui.data = { items: [], categories: [] }; say(""); return render(); }
        ui.data = await api.menu(ui.branch); ui.loadedAt = Date.now(); say("");
      } catch (e) { ui.data = null; say(L("loadError"), true); }
      render();
    }

    function toolbar() {
      const bar = el("div", "admin-menu-toolbar");
      if (ui.branches.length > 1) {
        const lab = el("label", "admin-report-field", L("branch")); const sel = document.createElement("select"); sel.id = "adminMenuBranch";
        for (const b of ui.branches) { const o = el("option", null, branchName(b)); o.value = b; o.selected = b === ui.branch; sel.append(o); }
        sel.addEventListener("change", () => { ui.branch = sel.value; ui.editing = null; load(); });
        lab.append(sel); bar.append(lab);
      }
      const sLab = el("label", "admin-report-field admin-menu-search", L("search")); const s = document.createElement("input"); s.type = "search"; s.id = "adminMenuSearch"; s.value = ui.term;
      s.addEventListener("input", () => { ui.term = s.value; renderList(); }); sLab.append(s); bar.append(sLab);
      return bar;
    }

    function filters(items, now) {
      const counts = { all: 0, available: 0, sold_out_today: 0, off: 0, retired: 0 };
      for (const i of items) { const st = stateOf(i, now); if (st === "absent") continue; counts.all++; counts[st]++; }
      const row = el("div", "admin-report-tabs admin-menu-filters"); row.setAttribute("role", "group");
      for (const [k, label] of [["all", L("all")], ["available", L("available")], ["sold_out_today", L("soldOut")], ["off", L("off")], ["retired", L("retired")]]) {
        const b = el("button", "button admin-detail-button", label + " " + counts[k]); b.type = "button"; b.dataset.filter = k; b.setAttribute("aria-pressed", String(ui.filter === k));
        b.addEventListener("click", () => { ui.filter = k; render(); }); row.append(b);
      }
      return row;
    }

    function stateControl(item, st) {
      const g = el("div", "admin-menu-states"); g.setAttribute("role", "group"); g.setAttribute("aria-label", L("stateLabel", { name: pick(item, "name") }));
      for (const [k, label] of [["available", L("available")], ["sold_out_today", L("soldOut")], ["off", L("off")]]) {
        // Concept: a compact On · Sold out · Off switch beside the dish; the full state stays in its accessible name.
        const b = el("button", "admin-menu-state admin-menu-state-" + k, { available: "On", sold_out_today: "Sold out", off: "Off" }[k]); b.type = "button"; b.setAttribute("aria-label", label); b.dataset.state = k; b.setAttribute("aria-pressed", String(st === k));
        b.disabled = ui.busy.has(item.id) || !item.active;
        b.addEventListener("click", async () => {
          if (st === k || ui.busy.has(item.id)) return;
          ui.busy.add(item.id); renderList(); say(L("saving"));
          try {
            const r = await api.setState(ui.branch, item.id, k);
            item.available = r.available; item.sold_out_until = r.sold_out_until; say(L("saved"));
          } catch (e) { say(errorText(e), true); }
          ui.busy.delete(item.id); render();
        });
        g.append(b);
      }
      return g;
    }

    function editor(item) {
      const f = el("form", "admin-menu-editor"); f.dataset.item = item.id;
      const field = (key, value, opts) => {
        const lab = el("label", "admin-report-field", L(key)); const inp = document.createElement(opts && opts.area ? "textarea" : "input");
        inp.name = key; inp.value = value || ""; if (opts && opts.max) inp.maxLength = opts.max; if (opts && opts.dir) inp.dir = opts.dir; if (opts && opts.mode) inp.inputMode = opts.mode;
        if (opts && opts.area) inp.rows = 2; lab.append(inp); f.append(lab); return inp;
      };
      const price = field("price", ((item.price_cents || 0) / 100).toFixed(2), { mode: "decimal", dir: "ltr", max: 8 });
      const canNames = ui.data && ui.data.can_edit_names === true;
      const texts = {};
      if (canNames) {
        // Management is English only (owner, 2026-11-29): the French and Arabic names guests see are left untouched.
        texts.p_name_en = field("nameEn", item.name_en, { max: 80 });
        texts.p_description_en = field("descEn", item.description_en, { max: 600, area: true });
        f.append(el("p", "admin-note", L("otherLangsKept")));
      } else f.append(el("p", "admin-note", L("namesAdminOnly")));
      const actions = el("div", "admin-menu-editor-actions");
      const save = el("button", "button button-gold", L("save")); save.type = "submit";
      const cancel = el("button", "button admin-detail-button", L("cancel")); cancel.type = "button";
      cancel.addEventListener("click", () => { ui.editing = null; renderList(); });
      actions.append(save, cancel);
      if (role === "admin") {
        const retire = el("button", "button admin-detail-button admin-menu-retire", item.active ? L("retire") : L("restore")); retire.type = "button";
        retire.addEventListener("click", async () => {
          retire.disabled = true; say(L("saving"));
          try { const r = await api.setActive(item.id, !item.active); item.active = r.active; ui.editing = null; say(L("saved")); }
          catch (e) { say(errorText(e), true); }
          render();
        });
        actions.append(retire);
      }
      f.append(actions);
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const cents = toCents(price.value);
        if (cents == null || cents > 100000) { say(L("e_invalid_price"), true); price.focus(); return; }
        const body = {};
        if (canNames) {
          for (const [k, inp] of Object.entries(texts)) body[k] = inp.value.trim();
          if (!body.p_name_en) { say(L("e_invalid_name"), true); texts.p_name_en.focus(); return; }
        }
        save.disabled = true; say(L("saving"));
        try {
          await api.update(ui.branch, item.id, cents, canNames ? body : null);
          item.price_cents = cents; if (canNames) for (const [k, v] of Object.entries(body)) item[k.slice(2)] = v;
          ui.editing = null; say(L("saved")); renderList();
        } catch (err) { save.disabled = false; say(errorText(err), true); }
      });
      return f;
    }

    function row(item, now) {
      const st = stateOf(item, now);
      const card = el("article", "admin-record admin-menu-item"); card.dataset.item = item.id; card.dataset.state = st;
      const head = el("div", "admin-menu-item-head");
      // Concept 2026-11-30 (admin, frame 4): the dish name opens its editor; no Edit button under every dish.
      const name = el("strong", "admin-menu-name");
      if (item.on_branch && ui.editing !== item.id) {
        const ed = el("button", "admin-menu-name-btn admin-menu-edit", pick(item, "name")); ed.type = "button"; ed.setAttribute("aria-label", L("edit") + " · " + pick(item, "name"));
        ed.addEventListener("click", () => { ui.editing = item.id; renderList(); const first = wrap.querySelector(".admin-menu-editor input"); if (first) first.focus(); });
        name.append(ed);
      } else name.textContent = pick(item, "name");
      const price = el("span", "admin-menu-price", item.on_branch ? money(item.price_cents) : "—");
      head.append(name, price); card.append(head);
      if (st === "retired") card.append(el("p", "admin-record-meta", L("retiredNote")));
      else if (st === "absent") card.append(el("p", "admin-record-meta", L("notOnBranch")));
      else {
        if (st === "sold_out_today") card.append(el("p", "admin-record-meta admin-menu-back", L("backAt", { time: timeOf(item.sold_out_until) })));
        card.append(stateControl(item, st));
      }
      if (ui.editing === item.id) card.append(editor(item));
      return card;
    }

    const listHost = el("div", "admin-menu-list");
    function renderList() {
      const now = Date.now();
      const items = (ui.data && ui.data.items) || [];
      const term = ui.term.trim().toLocaleLowerCase();
      const shown = items.filter((i) => { const st = stateOf(i, now); if (st === "absent" && role !== "admin") return false;
        if (ui.filter !== "all" && st !== ui.filter) return false;
        return !term || [i.name_en, i.name_fr, i.name_ar, i.slug].some((v) => String(v || "").toLocaleLowerCase().includes(term)); });
      const cats = new Map(((ui.data && ui.data.categories) || []).map((c) => [c.id, c]));
      const groups = new Map();
      for (const i of shown) { const k = cats.has(i.category_id) ? i.category_id : ""; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
      const order = [...groups.keys()].sort((a, b) => ((cats.get(a) || { sort_order: 1e9 }).sort_order - (cats.get(b) || { sort_order: 1e9 }).sort_order));
      const out = [];
      for (const k of order) {
        const g = el("div", "admin-menu-group"); g.append(el("h3", "admin-menu-category", cats.has(k) ? pick(cats.get(k), "name") : L("uncategorised")));
        for (const i of groups.get(k)) g.append(row(i, now));
        out.push(g);
      }
      if (!out.length && ui.data) out.push(el("p", "admin-note", L("empty")));
      listHost.replaceChildren(...out);
      const c = { available: 0, sold: 0, off: 0 };
      for (const i of items) { const st = stateOf(i, now); if (st === "available") c.available++; else if (st === "sold_out_today") c.sold++; else if (st === "off") c.off++; }
      summary.textContent = ui.data ? L("counts", { available: c.available, sold: c.sold, off: c.off }) : "";
    }
    const summary = el("p", "admin-note admin-menu-summary");
    function render() {
      const h = el("h2", null, L("title") + (ui.branch ? " · " + branchName(ui.branch) : ""));
      const parts = [h, summary, toolbar()];
      if (ui.data) parts.push(filters(ui.data.items || [], Date.now()));
      parts.push(status, listHost);
      wrap.replaceChildren(...parts);
      status.textContent = ui.message;
      renderList();
    }
    new MutationObserver(() => { if (wrap.isConnected) render(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    render();
    if (cfg.url) load();
    return wrap;
  }

  const api = { panel, stateOf, toCents };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.AZALAdminMenu = api;
})(typeof window === "undefined" ? globalThis : window);
