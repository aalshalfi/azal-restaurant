/* Management "Bookings" (Claude, 2026-12-01). Owner-approved concept: docs/design-concepts/2026-12-01-reservations-{mobile,desktop}.png.
   Tonight's tables and guests first, then one line per booking with one action: Seat, then Done; No-show from 15 minutes after the
   time. Today / Upcoming / History. Admin or the branch's manager can close a day for online booking.
   Server: 0038 azal_host_bookings, azal_host_close_day, azal_host_reopen_day; 0005 staff_set_reservation_status.
   Shown only when table booking is live (both switches in reservation-config.js): before that there is nothing to host.
   Every value is rendered with textContent. */
(function (root) {
  "use strict";
  const S = {
    en: { title: "Bookings", branch: "Branch", today: "Today", upcoming: "Upcoming", history: "History", tonight: "TONIGHT · {day}", tablesGuests: "{t} tables · {g} guests",
      tablesGuests1: "1 table · {g} guests", busiest: "Busiest at {time}: {n} of {seats} seats", busiestShort: "Busiest", seated: "Seated", noShow: "No-show", cancelled: "Cancelled",
      confirmed: "Confirmed", completed: "Done", seat: "Seat", done: "Done", late: "{n} min late", bookedAgo: "Booked {when}", byGuest: "Cancelled",
      cancel: "Cancel", cancelAsk: "Cancel this booking? The guest gets an email.", keep: "Keep", cancelBooking: "Cancel booking", cancelChanged: "Already changed — reload",
      th_time: "Time", th_guest: "Guest", th_people: "People", th_phone: "Phone", th_code: "Code", th_status: "Status", th_day: "Day",
      closeDay: "Close a day for bookings", closeShort: "Close a day", settings: "Booking settings", day: "Day", reason: "Reason (optional)", close: "Close the day", reopen: "Open again",
      closedDays: "Closed for online booking", noneClosed: "No day is closed.", closedNote: "Closed {day}.", closedWith: "Closed {day}. {n} booking(s) already stand on that day: call them.",
      s_seats: "Seats", s_stay: "Table time", s_step: "Times every", s_party: "Largest online party", s_lead: "Earliest booking", s_window: "Booking window", s_online: "Online booking",
      min: "{n} min", days: "{n} days", on: "On", off: "Off", settingsNote: "These come from the database. Ask the developer to change them.",
      empty_today: "No bookings today.", empty_upcoming: "No bookings in the next 30 days.", empty_history: "No past bookings in the last 60 days.",
      loading: "Loading bookings…", loadError: "Bookings could not be loaded. Check the connection and try again.", error: "That did not save. Try again.",
      e_bad_transition: "That step is not possible now.", e_not_allowed: "Your account cannot do this.", e_invalid_day: "Choose today or a later day." },
    fr: { title: "Réservations", branch: "Succursale", today: "Aujourd’hui", upcoming: "À venir", history: "Historique", tonight: "CE SOIR · {day}", tablesGuests: "{t} tables · {g} personnes",
      tablesGuests1: "1 table · {g} personnes", busiest: "Pic à {time} : {n} places sur {seats}", busiestShort: "Pic", seated: "Installés", noShow: "Absents", cancelled: "Annulées",
      confirmed: "Confirmée", completed: "Terminée", seat: "Installer", done: "Terminé", late: "{n} min de retard", bookedAgo: "Réservé {when}", byGuest: "Annulée",
      cancel: "Annuler", cancelAsk: "Annuler cette réservation ? Le client reçoit un courriel.", keep: "Garder", cancelBooking: "Annuler la réservation", cancelChanged: "Déjà modifié — rechargez la liste",
      th_time: "Heure", th_guest: "Client", th_people: "Pers.", th_phone: "Téléphone", th_code: "Code", th_status: "Statut", th_day: "Jour",
      closeDay: "Fermer un jour aux réservations", closeShort: "Fermer un jour", settings: "Réglages", day: "Jour", reason: "Motif (facultatif)", close: "Fermer ce jour", reopen: "Rouvrir",
      closedDays: "Fermé aux réservations en ligne", noneClosed: "Aucun jour fermé.", closedNote: "Fermé le {day}.", closedWith: "Fermé le {day}. {n} réservation(s) existent déjà ce jour-là : appelez-les.",
      s_seats: "Places", s_stay: "Durée d’une table", s_step: "Heures toutes les", s_party: "Groupe max. en ligne", s_lead: "Délai minimum", s_window: "Fenêtre de réservation", s_online: "Réservation en ligne",
      min: "{n} min", days: "{n} jours", on: "Activée", off: "Désactivée", settingsNote: "Ces valeurs viennent de la base de données. Demandez au développeur pour les changer.",
      empty_today: "Aucune réservation aujourd’hui.", empty_upcoming: "Aucune réservation dans les 30 prochains jours.", empty_history: "Aucune réservation passée sur 60 jours.",
      loading: "Chargement des réservations…", loadError: "Impossible de charger les réservations. Vérifiez la connexion et réessayez.", error: "Rien n’a été enregistré. Réessayez.",
      e_bad_transition: "Cette étape n’est pas possible maintenant.", e_not_allowed: "Votre compte ne peut pas faire ceci.", e_invalid_day: "Choisissez aujourd’hui ou un jour suivant." },
    ar: { title: "الحجوزات", branch: "الفرع", today: "اليوم", upcoming: "القادمة", history: "السابقة", tonight: "الليلة · {day}", tablesGuests: "{t} طاولات · {g} ضيفاً",
      tablesGuests1: "طاولة واحدة · {g} ضيوف", busiest: "الذروة {time}: {n} من {seats} مقعداً", busiestShort: "الذروة", seated: "جلسوا", noShow: "لم يحضروا", cancelled: "ملغاة",
      confirmed: "مؤكَّد", completed: "انتهى", seat: "أجلِسهم", done: "انتهى", late: "متأخر {n} د", bookedAgo: "حُجز {when}", byGuest: "ملغى",
      cancel: "إلغاء", cancelAsk: "إلغاء هذا الحجز؟ سيصل الضيفَ بريد.", keep: "إبقاء", cancelBooking: "إلغاء الحجز", cancelChanged: "تغيّر هذا الحجز بالفعل — أعد تحميل القائمة",
      th_time: "الوقت", th_guest: "الضيف", th_people: "العدد", th_phone: "الهاتف", th_code: "الرمز", th_status: "الحالة", th_day: "اليوم",
      closeDay: "أغلق يوماً أمام الحجز", closeShort: "أغلق يوماً", settings: "إعدادات الحجز", day: "اليوم", reason: "السبب (اختياري)", close: "أغلق هذا اليوم", reopen: "افتحه من جديد",
      closedDays: "أيام مغلقة أمام الحجز عبر الموقع", noneClosed: "لا يوجد يوم مغلق.", closedNote: "أُغلق يوم {day}.", closedWith: "أُغلق يوم {day}. يوجد {n} حجز في ذلك اليوم: اتصل بأصحابها.",
      s_seats: "المقاعد", s_stay: "مدة الطاولة", s_step: "الأوقات كل", s_party: "أكبر عدد عبر الموقع", s_lead: "أقرب حجز", s_window: "مدى الحجز", s_online: "الحجز عبر الموقع",
      min: "{n} دقيقة", days: "{n} يوماً", on: "مفعّل", off: "متوقف", settingsNote: "هذه القيم من قاعدة البيانات. اطلب من المطوّر تغييرها.",
      empty_today: "لا حجوزات اليوم.", empty_upcoming: "لا حجوزات في الأيام الثلاثين القادمة.", empty_history: "لا حجوزات سابقة خلال 60 يوماً.",
      loading: "نحمّل الحجوزات…", loadError: "تعذّر تحميل الحجوزات. تحقّق من الاتصال وحاول مجدداً.", error: "لم يُحفظ شيء. حاول مجدداً.",
      e_bad_transition: "هذه الخطوة غير ممكنة الآن.", e_not_allowed: "حسابك لا يملك هذه الصلاحية.", e_invalid_day: "اختر اليوم أو يوماً بعده." }
  };
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const L = (k, v) => { let s = S[lang()][k] || S.en[k] || k; for (const x in v || {}) s = s.split("{" + x + "}").join(v[x]); return s; };
  const loc = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };
  const TZ = "America/Toronto";
  const fmtTime = (iso, tz) => new Intl.DateTimeFormat(loc(), { hour: "numeric", minute: "2-digit", timeZone: tz || TZ }).format(new Date(iso));
  const fmtDay = (iso, tz) => new Intl.DateTimeFormat(loc(), { weekday: "short", month: "short", day: "numeric", timeZone: tz || TZ }).format(new Date(iso));
  const dayOnly = (d) => new Intl.DateTimeFormat(loc(), { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z"));
  // "+13435550123" -> "+1 343 555 0123" (North American numbers); other numbers stay as stored.
  const fmtPhone = (p) => { const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(String(p || "")); return m ? `+1 ${m[1]} ${m[2]} ${m[3]}` : String(p || ""); };
  const ago = (iso) => { const days = Math.round((Date.now() - Date.parse(iso)) / 864e5);
    return new Intl.RelativeTimeFormat(loc(), { numeric: "auto" }).format(-Math.max(0, days), "day"); };

  // What the host can do with one line, and what it shows. Pure, so the Node tests can pin it.
  function lineState(b, nowMs) {
    const start = Date.parse(b.starts_at), late = Math.floor((nowMs - start) / 60000);
    if (b.status === "confirmed") {
      if (late >= 15) return { tone: "late", label: "late", lateMin: late, action: "no_show", alt: "seated" };
      return { tone: "confirmed", label: "confirmed", action: "seated", cancel: true };
    }
    if (b.status === "seated") return { tone: "seated", label: "seated", action: "completed" };
    if (b.status === "completed") return { tone: "done", label: "completed" };
    if (b.status === "no_show") return { tone: "no-show", label: "noShow" };
    return { tone: "cancelled", label: "byGuest" };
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
      list: (branch, view) => call("/rest/v1/rpc/azal_host_bookings", { p_branch: branch, p_view: view }),
      setStatus: (id, status) => call("/rest/v1/rpc/staff_set_reservation_status", { p_reservation: id, p_status: status }),
      closeDay: (branch, day, reason) => call("/rest/v1/rpc/azal_host_close_day", { p_branch: branch, p_day: day, p_reason: reason || null }),
      reopenDay: (branch, day) => call("/rest/v1/rpc/azal_host_reopen_day", { p_branch: branch, p_day: day })
    };
  }

  function live() { const c = root.AZAL_RESERVATION_CONFIG; return Boolean(c && c.bookingEnabled === true && c.goLiveAuthorized === true); }

  function panel(role, assigned) {
    const cfg = root.AZAL_SUPABASE || {};
    const api = createApi(root.fetch.bind(root), cfg, async () => { const s = root.AZALAuth && await root.AZALAuth.session(); if (!s || !s.access_token) throw new Error("signed_out"); return s.access_token; });
    const wrap = el("section", "admin-panel admin-bookings"); wrap.id = "adminBookings";
    const ui = { branches: (assigned || []).slice(), branch: (assigned || [])[0] || "", view: "today", data: null, busy: new Set(), confirming: new Set(), message: "", bad: false, tool: null };
    const status = el("p", "admin-note ab-status"); status.setAttribute("role", "status");
    const say = (t, bad) => { ui.message = t || ""; ui.bad = !!bad; };
    const errText = (e) => { const c = e && e.code; return S.en["e_" + c] ? L("e_" + c) : L("error"); };

    async function load(keep) {
      const kept = keep ? [ui.message, ui.bad] : null;
      say(L("loading")); render();
      try {
        if (role === "admin" && !ui.branches.length) { const rows = await api.branches(); ui.branches = (rows || []).map((b) => b.slug); ui.branch = ui.branch || ui.branches[0] || ""; }
        ui.data = ui.branch ? await api.list(ui.branch, ui.view) : null; if (kept) say(kept[0], kept[1]); else say("");
      } catch (e) { ui.data = null; say(L("loadError"), true); }
      render();
    }
    async function act(id, next) {
      if (ui.busy.has(id)) return; ui.busy.add(id); render();
      try { await api.setStatus(id, next); ui.busy.delete(id); await load(); }
      catch (e) { ui.busy.delete(id); say(errText(e), true); render(); }
    }
    // Host cancel (owner-approved design, 2026-12-01): the first tap only opens the ask inside the row;
    // nothing is sent until "Cancel booking". A row the server says already moved on stays as it is.
    async function actCancel(id) {
      if (ui.busy.has(id)) return; ui.busy.add(id); render();
      try { await api.setStatus(id, "cancelled"); ui.busy.delete(id); ui.confirming.delete(id); await load(); }
      catch (e) { ui.busy.delete(id); ui.confirming.delete(id); say(e && e.code === "bad_transition" ? L("cancelChanged") : errText(e), true); render(); }
    }

    function summary() {
      const s = ui.data && ui.data.summary, st = ui.data && ui.data.settings; if (!s) return null;
      const tz = ui.data.timezone || TZ;
      const box = el("div", "ab-kpis");
      const main = el("div", "ab-tonight");
      main.append(el("div", "ab-kicker", L("tonight", { day: dayOnly(ui.data.today).toUpperCase() })),
        el("strong", "ab-big", Number(s.tables) === 1 ? L("tablesGuests1", { g: s.guests }) : L("tablesGuests", { t: s.tables, g: s.guests })));
      if (s.busiest_at && st) {
        main.append(el("div", "ab-sub", L("busiest", { time: fmtTime(s.busiest_at, tz), n: s.busiest_seats, seats: st.seats })));
        const meter = el("div", "ab-meter"); const fill = el("i"); fill.style.width = Math.min(100, Math.round(100 * s.busiest_seats / Math.max(1, st.seats))) + "%"; meter.append(fill); main.append(meter);
      }
      box.append(main);
      for (const [k, v] of [["busiestShort", s.busiest_at && st ? fmtTime(s.busiest_at, tz) + " · " + s.busiest_seats + "/" + st.seats : "—"], ["seated", s.seated], ["noShow", s.no_show], ["cancelled", s.cancelled]]) {
        const c = el("div", "ab-kpi"); c.append(el("span", null, L(k)), el("strong", null, v)); box.append(c);
      }
      return box;
    }
    function tabs() {
      const row = el("div", "ab-tabs"); row.setAttribute("role", "group"); row.setAttribute("aria-label", L("title"));
      for (const v of ["today", "upcoming", "history"]) {
        const n = ui.data && ui.data.view === v ? (ui.data.bookings || []).filter((b) => b.status !== "cancelled").length : null;
        const b = el("button", "ab-tab", L(v) + (n != null && v !== "history" ? " " + n : "")); b.type = "button"; b.dataset.view = v; b.setAttribute("aria-pressed", String(ui.view === v));
        b.addEventListener("click", () => { if (ui.view === v) return; ui.view = v; ui.data = null; load(); }); row.append(b);
      }
      return row;
    }
    function tools() {
      const bar = el("div", "ab-tools");
      if (ui.data && ui.data.can_close) { const c = el("button", "ab-pill", L("closeShort")); c.type = "button"; c.id = "abCloseDay"; c.setAttribute("aria-expanded", String(ui.tool === "close"));
        c.addEventListener("click", () => { ui.tool = ui.tool === "close" ? null : "close"; render(); }); bar.append(c); }
      const s = el("button", "ab-pill", L("settings")); s.type = "button"; s.id = "abSettings"; s.setAttribute("aria-expanded", String(ui.tool === "settings"));
      s.addEventListener("click", () => { ui.tool = ui.tool === "settings" ? null : "settings"; render(); }); bar.append(s);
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
    function cancelButton(b) {
      const btn = el("button", "ab-action ab-cancel", L("cancel")); btn.type = "button"; btn.dataset.id = b.id;
      btn.disabled = ui.busy.has(b.id); btn.setAttribute("aria-label", L("cancel") + " · " + b.name + " · " + fmtTime(b.starts_at, ui.data.timezone));
      btn.addEventListener("click", () => { ui.confirming.add(b.id); render(); });
      return btn;
    }
    function confirmStrip(b) {
      const strip = el("div", "ab-confirm");
      strip.append(el("span", null, L("cancelAsk")));
      const keep = el("button", "ab-action ab-keep", L("keep")); keep.type = "button"; keep.disabled = ui.busy.has(b.id);
      keep.addEventListener("click", () => { ui.confirming.delete(b.id); render(); });
      const go = el("button", "ab-action ab-primary ab-do-cancel", L("cancelBooking")); go.type = "button"; go.disabled = ui.busy.has(b.id);
      go.addEventListener("click", () => actCancel(b.id));
      strip.append(keep, go);
      return strip;
    }
    function actionButton(b, st) {
      if (!st.action) return null;
      const label = st.action === "seated" ? L("seat") : st.action === "completed" ? L("done") : L("noShow");
      const btn = el("button", "ab-action" + (st.action === "seated" ? " ab-primary" : ""), label); btn.type = "button"; btn.dataset.id = b.id; btn.dataset.next = st.action;
      btn.disabled = ui.busy.has(b.id); btn.setAttribute("aria-label", label + " · " + b.name + " · " + fmtTime(b.starts_at, ui.data.timezone));
      btn.addEventListener("click", () => act(b.id, st.action));
      return btn;
    }
    function list() {
      const rows = (ui.data && ui.data.bookings) || []; const tz = ui.data && ui.data.timezone; const now = Date.now();
      if (!ui.data) return null;
      if (!rows.length) return el("p", "admin-note ab-empty", L("empty_" + ui.view));
      const showDay = ui.view !== "today";
      const table = el("table", "ab-table"); const head = el("tr");
      for (const k of [...(showDay ? ["th_day"] : []), "th_time", "th_guest", "th_people", "th_phone", "th_code", "th_status", null]) { const th = el("th", null, k ? L(k) : ""); th.scope = "col"; head.append(th); }
      const thead = el("thead"); thead.append(head); const tbody = el("tbody");
      for (const b of rows) {
        const st = lineState(b, now); const tr = el("tr", "ab-row ab-" + st.tone + (ui.confirming.has(b.id) ? " ab-confirming" : "")); tr.dataset.id = b.id;
        const time = el("td", "ab-time", fmtTime(b.starts_at, tz));
        const who = el("td", "ab-who"); const nm = el("b", null, b.name); nm.append(el("span", "ab-party-inline", " · " + b.party)); who.append(nm, el("small", "ab-meta", fmtPhone(b.phone)));
        const sub = st.tone === "late" ? L("late", { n: st.lateMin }) : st.tone === "confirmed" && b.created_at ? L("bookedAgo", { when: ago(b.created_at) }) : null;
        if (sub) who.append(el("small", "ab-hint", sub));
        const pill = el("span", "ab-pill-status ab-s-" + st.tone, st.tone === "late" ? L("late", { n: st.lateMin }) : L(st.label));
        const actCell = el("td", "ab-act"); const btn = actionButton(b, st);
        if (btn) { if (st.alt === "seated") { const s2 = actionButton(b, { action: "seated" }); s2.classList.remove("ab-primary"); actCell.append(s2); } actCell.append(btn);
          if (st.cancel) { actCell.append(cancelButton(b)); if (ui.confirming.has(b.id)) actCell.append(confirmStrip(b)); } }
        else { const m = pill.cloneNode(true); m.classList.add("ab-phone-only"); actCell.append(m); }
        const cells = [...(showDay ? [el("td", "ab-day", fmtDay(b.starts_at, tz))] : []), time, who, el("td", "ab-party", b.party), el("td", "ab-phone", fmtPhone(b.phone)), el("td", "ab-code", b.code)];
        const stCell = el("td", "ab-status-cell"); stCell.append(pill);
        tr.append(...cells, stCell, actCell); tbody.append(tr);
      }
      table.append(thead, tbody);
      const scroller = el("div", "ab-table-wrap"); scroller.append(table); return scroller;
    }
    function branchPicker() {
      if (ui.branches.length < 2) return null;
      const lab = el("label", "admin-report-field", L("branch")); const sel = el("select"); sel.id = "abBranch";
      for (const b of ui.branches) { const o = el("option", null, b); o.value = b; o.selected = b === ui.branch; sel.append(o); }
      sel.addEventListener("change", () => { ui.branch = sel.value; ui.data = null; load(); }); lab.append(sel); return lab;
    }
    function render() {
      status.textContent = ui.message; status.classList.toggle("admin-error", ui.bad);
      const card = el("div", "ab-card"); const top = el("div", "ab-top"); top.append(tabs(), tools()); card.append(top);
      const tp = toolPanel(); if (tp) card.append(tp);
      card.append(status); const l = list(); if (l) card.append(l);
      const parts = [el("h2", "ab-title", L("title")), branchPicker(), ui.view === "today" ? summary() : null, card].filter(Boolean);
      wrap.replaceChildren(...parts);
    }
    new MutationObserver(() => { if (wrap.isConnected) render(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    render();
    if (cfg.url) load();
    return wrap;
  }

  const api = { panel, lineState, live, fmtPhone };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.AZALAdminBookings = api;
})(typeof window === "undefined" ? globalThis : window);
