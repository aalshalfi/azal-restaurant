/* Management "Bookings report" (Claude, 2026-12-07; Request #44, Decision 17 and the owner's note «في الإدارة يكون فقط تقرير حجوزات»).
   Owner-approved concept: docs/design-concepts/2026-12-07-k44-bookings-desktop.png (frame 2). Counts only: no guest names,
   phones, emails or codes, and no booking actions (those live in the Kitchen). Closing a day for online booking and the read-only
   booking settings stay here: they are booking-hours settings, not booking actions.
   Server: 0044 azal_bookings_report (Admin only); 0038 azal_host_close_day / azal_host_reopen_day.
   Shown only when table booking is live (both switches in reservation-config.js). Every value is rendered with textContent. */
(function (root) {
  "use strict";
  const S = {
    en: { title: "Bookings report", branch: "Branch", today: "Today", thisWeek: "This week", lastWeek: "Last week", thisMonth: "This month", custom: "Custom range",
      from: "From", to: "To", apply: "Show", csv: "Download CSV", bookings: "Bookings", guests: "Guests", seated: "Seated", noShows: "No-shows", cancelled: "Cancelled",
      chart: "Guests booked per day", th_day: "Day", th_avg: "Avg party", soFar: "(so far)",
      note: "Report only: counts, no guest names or phone numbers. Booking actions (seat, cancel, no-show) are in the Kitchen.",
      closeDay: "Close a day for bookings", closeShort: "Close a day", settings: "Booking settings", day: "Day", reason: "Reason (optional)", close: "Close the day", reopen: "Open again",
      closedDays: "Closed for online booking", noneClosed: "No day is closed.", closedNote: "Closed {day}.", closedWith: "Closed {day}. {n} booking(s) already stand on that day: the kitchen can see them.",
      s_seats: "Seats", s_stay: "Table time", s_step: "Times every", s_party: "Largest online party", s_lead: "Earliest booking", s_window: "Booking window", s_online: "Online booking",
      min: "{n} min", days: "{n} days", on: "On", off: "Off", settingsNote: "These come from the database. Ask the developer to change them.",
      empty: "No bookings in this period.", loading: "Loading the report…", loadError: "The report could not be loaded. Check the connection and try again.", error: "That did not save. Try again.",
      e_not_allowed: "Your account cannot do this.", e_invalid_day: "Choose today or a later day.", e_invalid_range: "Choose a range of at most 92 days." },
    fr: { title: "Rapport des réservations", branch: "Succursale", today: "Aujourd’hui", thisWeek: "Cette semaine", lastWeek: "Semaine dernière", thisMonth: "Ce mois", custom: "Période",
      from: "Du", to: "Au", apply: "Afficher", csv: "Télécharger CSV", bookings: "Réservations", guests: "Personnes", seated: "Installés", noShows: "Absents", cancelled: "Annulées",
      chart: "Personnes réservées par jour", th_day: "Jour", th_avg: "Moy. groupe", soFar: "(en cours)",
      note: "Rapport seulement : des chiffres, sans noms ni téléphones. Les actions (installer, annuler, absent) se font en cuisine.",
      closeDay: "Fermer un jour aux réservations", closeShort: "Fermer un jour", settings: "Réglages", day: "Jour", reason: "Motif (facultatif)", close: "Fermer ce jour", reopen: "Rouvrir",
      closedDays: "Fermé aux réservations en ligne", noneClosed: "Aucun jour fermé.", closedNote: "Fermé le {day}.", closedWith: "Fermé le {day}. {n} réservation(s) existent déjà ce jour-là : la cuisine les voit.",
      s_seats: "Places", s_stay: "Durée d’une table", s_step: "Heures toutes les", s_party: "Groupe max. en ligne", s_lead: "Délai minimum", s_window: "Fenêtre de réservation", s_online: "Réservation en ligne",
      min: "{n} min", days: "{n} jours", on: "Activée", off: "Désactivée", settingsNote: "Ces valeurs viennent de la base de données. Demandez au développeur pour les changer.",
      empty: "Aucune réservation sur cette période.", loading: "Chargement du rapport…", loadError: "Impossible de charger le rapport. Vérifiez la connexion et réessayez.", error: "Rien n’a été enregistré. Réessayez.",
      e_not_allowed: "Votre compte ne peut pas faire ceci.", e_invalid_day: "Choisissez aujourd’hui ou un jour suivant.", e_invalid_range: "Choisissez au plus 92 jours." },
    ar: { title: "تقرير الحجوزات", branch: "الفرع", today: "اليوم", thisWeek: "هذا الأسبوع", lastWeek: "الأسبوع الماضي", thisMonth: "هذا الشهر", custom: "فترة مخصصة",
      from: "من", to: "إلى", apply: "عرض", csv: "تنزيل CSV", bookings: "الحجوزات", guests: "الضيوف", seated: "جلسوا", noShows: "لم يحضروا", cancelled: "ملغاة",
      chart: "الضيوف المحجوزون يومياً", th_day: "اليوم", th_avg: "متوسط العدد", soFar: "(حتى الآن)",
      note: "تقرير فقط: أرقام بلا أسماء ضيوف ولا أرقام هواتف. إجراءات الحجز (الجلوس، الإلغاء، عدم الحضور) في المطبخ.",
      closeDay: "أغلق يوماً أمام الحجز", closeShort: "أغلق يوماً", settings: "إعدادات الحجز", day: "اليوم", reason: "السبب (اختياري)", close: "أغلق هذا اليوم", reopen: "افتحه من جديد",
      closedDays: "أيام مغلقة أمام الحجز عبر الموقع", noneClosed: "لا يوجد يوم مغلق.", closedNote: "أُغلق يوم {day}.", closedWith: "أُغلق يوم {day}. يوجد {n} حجز في ذلك اليوم: يراها المطبخ.",
      s_seats: "المقاعد", s_stay: "مدة الطاولة", s_step: "الأوقات كل", s_party: "أكبر عدد عبر الموقع", s_lead: "أقرب حجز", s_window: "مدى الحجز", s_online: "الحجز عبر الموقع",
      min: "{n} دقيقة", days: "{n} يوماً", on: "مفعّل", off: "متوقف", settingsNote: "هذه القيم من قاعدة البيانات. اطلب من المطوّر تغييرها.",
      empty: "لا حجوزات في هذه الفترة.", loading: "نحمّل التقرير…", loadError: "تعذّر تحميل التقرير. تحقّق من الاتصال وحاول مجدداً.", error: "لم يُحفظ شيء. حاول مجدداً.",
      e_not_allowed: "حسابك لا يملك هذه الصلاحية.", e_invalid_day: "اختر اليوم أو يوماً بعده.", e_invalid_range: "اختر فترة لا تزيد عن 92 يوماً." }
  };
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const L = (k, v) => { let s = S[lang()][k] || S.en[k] || k; for (const x in v || {}) s = s.split("{" + x + "}").join(v[x]); return s; };
  const loc = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };
  const TZ = "America/Toronto";
  const dayOnly = (d) => new Intl.DateTimeFormat(loc(), { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z"));
  // "+13435550123" -> "+1 343 555 0123" (North American numbers); other numbers stay as stored.
  const fmtPhone = (p) => { const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(String(p || "")); return m ? `+1 ${m[1]} ${m[2]} ${m[3]}` : String(p || ""); };
  const ago = (iso) => { const days = Math.round((Date.now() - Date.parse(iso)) / 864e5);
    return new Intl.RelativeTimeFormat(loc(), { numeric: "auto" }).format(-Math.max(0, days), "day"); };

  // Ranges as Toronto calendar days. Weeks start on Monday. Pure, so the Node tests can pin it.
  function addDays(d, n) { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function range(kind, today) {
    const dow = (new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7; // Monday 0
    if (kind === "today") return [today, today];
    if (kind === "thisWeek") return [addDays(today, -dow), addDays(today, 6 - dow)];
    if (kind === "lastWeek") return [addDays(today, -dow - 7), addDays(today, -dow - 1)];
    if (kind === "thisMonth") { const f = today.slice(0, 8) + "01"; const n = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0)).getUTCDate(); return [f, today.slice(0, 8) + String(n).padStart(2, "0")]; }
    return null;
  }
  function totals(days) {
    const t = { bookings: 0, guests: 0, seated: 0, no_show: 0, cancelled: 0 };
    for (const d of days || []) for (const k in t) t[k] += Number(d[k]) || 0;
    return t;
  }
  // CSV of the counts only (no names or phones exist in the report). A leading =,+,-,@ never starts a cell.
  function csv(days) {
    const cell = (v) => { let s = String(v == null ? "" : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [["day", "bookings", "guests", "seated", "no_shows", "cancelled"]].concat((days || []).map((d) => [d.day, d.bookings, d.guests, d.seated, d.no_show, d.cancelled]));
    return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  }
  const todayIn = (tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz || TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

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
      report: (branch, from, to) => call("/rest/v1/rpc/azal_bookings_report", { p_branch: branch, p_from: from, p_to: to }),
      closeDay: (branch, day, reason) => call("/rest/v1/rpc/azal_host_close_day", { p_branch: branch, p_day: day, p_reason: reason || null }),
      reopenDay: (branch, day) => call("/rest/v1/rpc/azal_host_reopen_day", { p_branch: branch, p_day: day })
    };
  }

  function live() { const c = root.AZAL_RESERVATION_CONFIG; return Boolean(c && c.bookingEnabled === true && c.goLiveAuthorized === true); }

  function panel() {
    const cfg = root.AZAL_SUPABASE || {};
    const api = createApi(root.fetch.bind(root), cfg, async () => { const s = root.AZALAuth && await root.AZALAuth.session(); if (!s || !s.access_token) throw new Error("signed_out"); return s.access_token; });
    const wrap = el("section", "admin-panel admin-bookings ab-report"); wrap.id = "adminBookings";
    const ui = { branches: [], branch: "", kind: "thisWeek", from: "", to: "", data: null, message: "", bad: false, tool: null };
    const status = el("p", "admin-note ab-status"); status.setAttribute("role", "status");
    const say = (t, bad) => { ui.message = t || ""; ui.bad = !!bad; };
    const errText = (e) => { const c = e && e.code; return S.en["e_" + c] ? L("e_" + c) : L("error"); };

    async function load(keep) {
      const kept = keep ? [ui.message, ui.bad] : null;
      say(L("loading")); render();
      try {
        if (!ui.branches.length) { const rows = await api.branches(); ui.branches = (rows || []).map((b) => b.slug); ui.branch = ui.branch || ui.branches[0] || ""; }
        if (ui.kind !== "custom") { const r = range(ui.kind, todayIn(ui.data && ui.data.timezone)); ui.from = r[0]; ui.to = r[1]; }
        ui.data = ui.branch ? await api.report(ui.branch, ui.from, ui.to) : null; if (kept) say(kept[0], kept[1]); else say("");
      } catch (e) { ui.data = null; say(e && e.code === "invalid_range" ? L("e_invalid_range") : L("loadError"), true); }
      render();
    }
    function pills() {
      const row = el("div", "ab-tabs ab-ranges"); row.setAttribute("role", "group"); row.setAttribute("aria-label", L("title"));
      for (const k of ["today", "thisWeek", "lastWeek", "thisMonth", "custom"]) {
        const b = el("button", "ab-tab", L(k)); b.type = "button"; b.dataset.range = k; b.setAttribute("aria-pressed", String(ui.kind === k));
        b.addEventListener("click", () => { if (ui.kind === k && k !== "custom") return; ui.kind = k; if (k === "custom") { render(); const f = wrap.querySelector("#abFrom"); if (f) f.focus(); } else load(); });
        row.append(b);
      }
      const dl = el("button", "ab-pill ab-csv", L("csv")); dl.type = "button"; dl.id = "abCsv"; dl.disabled = !(ui.data && (ui.data.days || []).length);
      dl.addEventListener("click", () => {
        const blob = new Blob([csv(ui.data.days)], { type: "text/csv;charset=utf-8" }); const a = el("a"); a.href = URL.createObjectURL(blob);
        a.download = "azal-bookings-" + ui.branch + "-" + ui.from + "-to-" + ui.to + ".csv"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
      row.append(dl);
      return row;
    }
    function customForm() {
      if (ui.kind !== "custom") return null;
      const f = el("form", "ab-custom"); f.noValidate = true;
      const a = el("label", "admin-report-field", L("from")); const ai = el("input"); ai.type = "date"; ai.id = "abFrom"; ai.value = ui.from; a.append(ai);
      const b = el("label", "admin-report-field", L("to")); const bi = el("input"); bi.type = "date"; bi.id = "abTo"; bi.value = ui.to; b.append(bi);
      const go = el("button", "ab-action", L("apply")); go.type = "submit"; f.append(a, b, go);
      f.addEventListener("submit", (e) => { e.preventDefault(); if (!ai.value || !bi.value) return; ui.from = ai.value; ui.to = bi.value; load(); });
      return f;
    }
    function tiles() {
      if (!ui.data) return null; const t = totals(ui.data.days); const box = el("div", "ab-kpis ab-report-kpis");
      for (const [k, v] of [["bookings", t.bookings], ["guests", t.guests], ["seated", t.seated], ["noShows", t.no_show], ["cancelled", t.cancelled]]) {
        const c = el("div", "ab-kpi"); c.dataset.k = k; c.append(el("strong", null, v), el("span", null, L(k))); box.append(c);
      }
      return box;
    }
    function chart() {
      const days = (ui.data && ui.data.days) || []; if (!days.length) return null;
      const max = Math.max(1, ...days.map((d) => Number(d.guests) || 0));
      const box = el("figure", "ab-chart"); box.append(el("figcaption", null, L("chart")));
      const bars = el("div", "ab-bars"); bars.setAttribute("role", "img"); bars.setAttribute("aria-label", L("chart") + ": " + days.map((d) => dayOnly(d.day) + " " + d.guests).join(", "));
      for (const d of days) { const col = el("div", "ab-bar"); const fill = el("i"); fill.style.height = Math.round(100 * (Number(d.guests) || 0) / max) + "%"; col.title = dayOnly(d.day) + " · " + d.guests;
        col.append(fill, el("span", null, days.length > 14 ? String(Number(d.day.slice(8))) : new Intl.DateTimeFormat(loc(), { weekday: "short", timeZone: "UTC" }).format(new Date(d.day + "T12:00:00Z")))); bars.append(col); }
      box.append(bars); return box;
    }
    function table() {
      if (!ui.data) return null; const days = ui.data.days || [];
      if (!totals(days).bookings && !totals(days).cancelled) return el("p", "admin-note ab-empty", L("empty"));
      const tb = el("table", "ab-table ab-report-table"); const head = el("tr");
      for (const k of ["th_day", "bookings", "guests", "seated", "noShows", "cancelled", "th_avg"]) { const th = el("th", null, L(k)); th.scope = "col"; head.append(th); }
      const thead = el("thead"); thead.append(head); const tbody = el("tbody");
      for (const d of days) { const tr = el("tr", "ab-day-row"); const n = Number(d.bookings) || 0;
        tr.append(el("td", "ab-rday", dayOnly(d.day) + (d.day === ui.data.today ? " " + L("soFar") : "")), el("td", null, d.bookings), el("td", null, d.guests), el("td", null, d.seated), el("td", null, d.no_show), el("td", null, d.cancelled), el("td", null, n ? (Number(d.guests) / n).toFixed(1) : "—"));
        tbody.append(tr); }
      tb.append(thead, tbody); const sc = el("div", "ab-table-wrap"); sc.append(tb); return sc;
    }
    function tools() {
      const bar = el("div", "ab-tools");
      const c = el("button", "ab-pill", L("closeShort")); c.type = "button"; c.id = "abCloseDay"; c.setAttribute("aria-expanded", String(ui.tool === "close"));
      c.addEventListener("click", () => { ui.tool = ui.tool === "close" ? null : "close"; render(); }); bar.append(c);
      const s2 = el("button", "ab-pill", L("settings")); s2.type = "button"; s2.id = "abSettings"; s2.setAttribute("aria-expanded", String(ui.tool === "settings"));
      s2.addEventListener("click", () => { ui.tool = ui.tool === "settings" ? null : "settings"; render(); }); bar.append(s2);
      return bar;
    }
    function toolPanel() {
      if (!ui.data || !ui.tool) return null;
      const box = el("div", "ab-toolpanel");
      if (ui.tool === "settings") {
        const st = ui.data.settings || {}; const dl = el("dl", "ab-settings");
        for (const [k, v] of [["s_online", st.booking_enabled ? L("on") : L("off")], ["s_seats", st.seats], ["s_stay", L("min", { n: st.dwell_minutes })], ["s_step", L("min", { n: st.step_minutes })],
          ["s_party", st.max_party], ["s_lead", L("min", { n: st.min_lead_minutes })], ["s_window", L("days", { n: st.window_days })]]) { const r = el("div"); r.append(el("dt", null, L(k)), el("dd", null, v == null ? "—" : v)); dl.append(r); }
        box.append(dl, el("p", "admin-note", L("settingsNote")));
        return box;
      }
      const form = el("form", "ab-close"); form.noValidate = true;
      const dLab = el("label", "admin-report-field", L("day")); const d = el("input"); d.type = "date"; d.id = "abCloseDate"; d.min = ui.data.today; d.value = ui.data.today; d.required = true; dLab.append(d);
      const rLab = el("label", "admin-report-field", L("reason")); const r = el("input"); r.id = "abCloseReason"; r.maxLength = 200; rLab.append(r);
      const go = el("button", "ab-action", L("close")); go.type = "submit";
      form.append(dLab, rLab, go);
      form.addEventListener("submit", async (e) => { e.preventDefault();
        try { const res = await api.closeDay(ui.branch, d.value, r.value.trim()); const n = Number(res && res.bookings_on_day) || 0;
          say(n ? L("closedWith", { day: dayOnly(d.value), n }) : L("closedNote", { day: dayOnly(d.value) }), n > 0); await load(true); }
        catch (err) { say(errText(err), true); render(); } });
      const list = el("div", "ab-closed"); list.append(el("h3", null, L("closedDays")));
      const cl = ui.data.closures || [];
      if (!cl.length) list.append(el("p", "admin-note", L("noneClosed")));
      for (const c of cl) { const row = el("div", "ab-closed-row"); row.append(el("span", null, dayOnly(c.day) + (c.reason ? " · " + c.reason : "")));
        const o = el("button", "ab-pill", L("reopen")); o.type = "button"; o.dataset.day = c.day;
        o.addEventListener("click", async () => { try { await api.reopenDay(ui.branch, c.day); say(""); await load(); } catch (err) { say(errText(err), true); render(); } });
        row.append(o); list.append(row); }
      box.append(form, list);
      return box;
    }
    function branchPicker() {
      if (ui.branches.length < 2) return null;
      const lab = el("label", "admin-report-field", L("branch")); const sel = el("select"); sel.id = "abBranch";
      for (const b of ui.branches) { const o = el("option", null, b); o.value = b; o.selected = b === ui.branch; sel.append(o); }
      sel.addEventListener("change", () => { ui.branch = sel.value; ui.data = null; load(); }); lab.append(sel); return lab;
    }
    function render() {
      status.textContent = ui.message; status.classList.toggle("admin-error", ui.bad);
      const focusId = document.activeElement && wrap.contains(document.activeElement) ? document.activeElement.id || document.activeElement.dataset.range || "" : "";
      const top = el("div", "ab-top"); top.append(pills(), tools());
      const parts = [el("h2", "ab-title", L("title")), branchPicker(), top, customForm(), toolPanel(), status, tiles(), chart(), table(), el("p", "ab-report-note", L("note"))].filter(Boolean);
      wrap.replaceChildren(...parts);
      if (focusId) { const again = wrap.querySelector("#" + CSS.escape(focusId)) || wrap.querySelector('[data-range="' + focusId + '"]'); if (again) again.focus(); }
    }
    new MutationObserver(() => { if (wrap.isConnected) render(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    render();
    if (cfg.url) load();
    return wrap;
  }

  const api = { panel, live, range, totals, csv, fmtPhone };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.AZALAdminBookings = api;
})(typeof window === "undefined" ? globalThis : window);
