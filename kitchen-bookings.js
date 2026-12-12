/* Kitchen → Bookings (Claude, 2026-12-07; Request #44, Decision 17). Owner-approved concept:
   docs/design-concepts/2026-12-07-k44-bookings-{mobile,desktop}.png.
   Tonight / Tomorrow / Next 7 days in time order. One card per booking with the actions that exist: Seat, Complete,
   Cancel (needs a reason; the booking stays in history) and No-show from 15 minutes after the time. The phone shows
   only its last four digits until "Show", which the server logs. On a wide screen the selected booking opens on the right.
   Server: 0044 azal_host_bookings, azal_booking_phone, staff_set_reservation_status (kitchen accounts only).
   Mounted by staff.js into #staffBookingsMount; keeps its own node so a kitchen repaint never loses its state.
   Every value is escaped. */
(function (root) {
  "use strict";
  const S = {
    en: { tonight: "Tonight", tomorrow: "Tomorrow", week: "Next 7 days", bookings: "Bookings", guests: "Guests", seated: "Seated", late: "Late",
      guestsN: "{n} guests", guests1: "1 guest", seatedAt: "Seated {t}", completedAt: "Completed {t}", cancelledTag: "Cancelled", noShowTag: "No-show",
      inMin: "In {n} min", lateMin: "Late {n} min", confirmed: "Confirmed", notArrived: "not arrived", bookedOnline: "booked online",
      seat: "Seat", complete: "Complete", cancel: "Cancel", noShow: "No-show", noShowAt: "No-show {t}",
      phone: "Phone", show: "Show", shownAt: "shown {t}, logged",
      cancelAsk: "Cancel {name}’s {t} booking?", cancelSub: "{party} · the booking stays in history with the reason. The guest gets an email.",
      r_called: "Guest called to cancel", r_rebook: "Guest asked to rebook", r_issue: "Restaurant issue", r_other: "Other", otherPh: "Reason",
      keep: "Keep booking", cancelBooking: "Cancel booking", empty_today: "No bookings tonight.", empty_tomorrow: "No bookings tomorrow.", empty_week: "No bookings in the next 7 days.",
      loading: "Loading bookings…", loadError: "Bookings could not be loaded. Check the connection; it retries by itself.", saveError: "That did not save. Try again.",
      e_bad_transition: "That step is not possible now. The list is updated.", e_not_found: "This account cannot run bookings.", e_not_allowed: "This account cannot run bookings.",
      e_reason_required: "Choose a reason first.", booked: "Booked {d}", time: "Booking time", noShowFrom: "No-show available (15 min rule)", reason: "Reason", status: "Status",
      selectHint: "Choose a booking to see it here.", log: "Phone views are recorded with the time and this kitchen account. Management never sees names or phones.",
      e_seated: "Seated", e_completed: "Completed", e_cancelled: "Cancelled", e_no_show: "No-show", e_confirmed: "Booked online · confirmed", nowAt: "Now {t}", prepTitle: "Prep for tonight", toCome: "Guests still to come", nextB: "Next booking", largest: "Largest table", none: "None" },
    fr: { tonight: "Ce soir", tomorrow: "Demain", week: "7 prochains jours", bookings: "Réservations", guests: "Personnes", seated: "Installés", late: "En retard",
      guestsN: "{n} personnes", guests1: "1 personne", seatedAt: "Installés {t}", completedAt: "Terminée {t}", cancelledTag: "Annulée", noShowTag: "Absents",
      inMin: "Dans {n} min", lateMin: "Retard {n} min", confirmed: "Confirmée", notArrived: "pas arrivés", bookedOnline: "réservé en ligne",
      seat: "Installer", complete: "Terminer", cancel: "Annuler", noShow: "Absents", noShowAt: "Absents {t}",
      phone: "Téléphone", show: "Afficher", shownAt: "affiché {t}, enregistré",
      cancelAsk: "Annuler la réservation de {name} à {t} ?", cancelSub: "{party} · la réservation reste dans l’historique avec le motif. Le client reçoit un courriel.",
      r_called: "Le client a appelé pour annuler", r_rebook: "Le client veut changer", r_issue: "Problème du restaurant", r_other: "Autre", otherPh: "Motif",
      keep: "Garder", cancelBooking: "Annuler la réservation", empty_today: "Aucune réservation ce soir.", empty_tomorrow: "Aucune réservation demain.", empty_week: "Aucune réservation dans les 7 prochains jours.",
      loading: "Chargement des réservations…", loadError: "Impossible de charger les réservations. Nouvel essai automatique.", saveError: "Rien n’a été enregistré. Réessayez.",
      e_bad_transition: "Cette étape n’est pas possible maintenant. La liste est à jour.", e_not_found: "Ce compte ne gère pas les réservations.", e_not_allowed: "Ce compte ne gère pas les réservations.",
      e_reason_required: "Choisissez d’abord un motif.", booked: "Réservé {d}", time: "Heure réservée", noShowFrom: "Absence possible (règle des 15 min)", reason: "Motif", status: "Statut",
      selectHint: "Choisissez une réservation pour la voir ici.", log: "Chaque affichage du téléphone est enregistré avec l’heure et ce compte cuisine. La gestion ne voit ni noms ni téléphones.",
      e_seated: "Installés", e_completed: "Terminée", e_cancelled: "Annulée", e_no_show: "Absents", e_confirmed: "Réservé en ligne · confirmée", nowAt: "Maintenant {t}", prepTitle: "À préparer ce soir", toCome: "Personnes encore attendues", nextB: "Prochaine réservation", largest: "Plus grande table", none: "Aucune" },
    ar: { tonight: "الليلة", tomorrow: "غداً", week: "الأيام السبعة", bookings: "الحجوزات", guests: "الضيوف", seated: "جلسوا", late: "متأخرون",
      guestsN: "{n} ضيوف", guests1: "ضيف واحد", seatedAt: "جلسوا {t}", completedAt: "انتهى {t}", cancelledTag: "ملغى", noShowTag: "لم يحضروا",
      inMin: "بعد {n} د", lateMin: "متأخر {n} د", confirmed: "مؤكَّد", notArrived: "لم يصلوا", bookedOnline: "حُجز عبر الموقع",
      seat: "أجلِسهم", complete: "انتهى", cancel: "إلغاء", noShow: "لم يحضروا", noShowAt: "لم يحضروا {t}",
      phone: "الهاتف", show: "إظهار", shownAt: "ظهر {t}، مسجَّل",
      cancelAsk: "إلغاء حجز {name} الساعة {t}؟", cancelSub: "{party} · يبقى الحجز في السجل مع السبب. سيصل الضيفَ بريد.",
      r_called: "اتصل الضيف للإلغاء", r_rebook: "طلب الضيف موعداً آخر", r_issue: "سبب من المطعم", r_other: "سبب آخر", otherPh: "السبب",
      keep: "إبقاء الحجز", cancelBooking: "إلغاء الحجز", empty_today: "لا حجوزات الليلة.", empty_tomorrow: "لا حجوزات غداً.", empty_week: "لا حجوزات في الأيام السبعة القادمة.",
      loading: "نحمّل الحجوزات…", loadError: "تعذّر تحميل الحجوزات. سنحاول تلقائياً.", saveError: "لم يُحفظ شيء. حاول مجدداً.",
      e_bad_transition: "هذه الخطوة غير ممكنة الآن. حدّثنا القائمة.", e_not_found: "هذا الحساب لا يدير الحجوزات.", e_not_allowed: "هذا الحساب لا يدير الحجوزات.",
      e_reason_required: "اختر السبب أولاً.", booked: "حُجز {d}", time: "وقت الحجز", noShowFrom: "يمكن تسجيل عدم الحضور (قاعدة 15 دقيقة)", reason: "السبب", status: "الحالة",
      selectHint: "اختر حجزاً ليظهر هنا.", log: "كل إظهار للهاتف يُسجَّل بالوقت وحساب المطبخ. الإدارة لا ترى الأسماء ولا الهواتف.",
      e_seated: "جلسوا", e_completed: "انتهى", e_cancelled: "ملغى", e_no_show: "لم يحضروا", e_confirmed: "حُجز عبر الموقع · مؤكَّد", nowAt: "الآن {t}", prepTitle: "تجهيز الليلة", toCome: "ضيوف قادمون", nextB: "الحجز التالي", largest: "أكبر طاولة", none: "لا يوجد" }
  };
  const REASONS = ["r_called", "r_rebook", "r_issue", "r_other"];
  const NO_SHOW_MS = 15 * 60000, SOON_MS = 30 * 60000;
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const L = (k, v) => { let s = (S[lang()] && S[lang()][k]) || S.en[k] || k; for (const x in v || {}) s = s.split("{" + x + "}").join(String(v[x])); return s; };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const loc = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  // "7:00" on the card, as in the concept (the evening is obvious at a host stand); French and Arabic use 24-hour time.
  const hm = (iso, tz) => { const f = new Intl.DateTimeFormat(loc(), { hour: "numeric", minute: "2-digit", hourCycle: lang() === "en" ? "h12" : "h23", timeZone: tz });
    return f.formatToParts(new Date(iso)).filter((p) => p.type !== "dayPeriod").map((p) => p.value).join("").trim(); };
  const dayLabel = (iso, tz) => new Intl.DateTimeFormat(loc(), { weekday: "long", month: "short", day: "numeric", timeZone: tz }).format(new Date(iso));
  const fmtPhone = (p) => { const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(String(p || "")); return m ? `${m[1]} ${m[2]} ${m[3]}` : String(p || ""); };
  const party = (n) => (Number(n) === 1 ? L("guests1") : L("guestsN", { n }));
  const evAt = (b, to) => { const e = (b.events || []).filter((x) => x.to === to).pop(); return e ? e.at : null; };

  // What one booking shows and allows at time `now` (ms). Pure, so the Node tests can pin it.
  function lineState(b, now) {
    const start = Date.parse(b.starts_at);
    if (b.status === "seated") return { tone: "seated", tag: "seatedAt", at: evAt(b, "seated"), acts: ["complete"] };
    if (b.status === "completed") return { tone: "done", tag: "completedAt", at: evAt(b, "completed"), acts: [] };
    if (b.status === "cancelled") return { tone: "done", tag: "cancelledTag", reason: (((b.events || []).filter((x) => x.to === "cancelled").pop()) || {}).reason || "", acts: [] };
    if (b.status === "no_show") return { tone: "done", tag: "noShowTag", acts: [] };
    if (now >= start) return { tone: "late", tag: "lateMin", min: Math.floor((now - start) / 60000), acts: ["seat", "cancel", now >= start + NO_SHOW_MS ? "no_show" : "no_show_wait"], noShowAt: start + NO_SHOW_MS };
    if (start - now <= SOON_MS) return { tone: "next", tag: "inMin", min: Math.max(1, Math.ceil((start - now) / 60000)), acts: ["seat", "cancel"] };
    return { tone: "", tag: "confirmed", acts: ["seat", "cancel"] };
  }

  function create(api) {
    const node = document.createElement("div"); node.className = "kb";
    const st = { view: "today", data: null, loading: false, error: "", flash: "", selected: null, shown: {}, sheet: null, busy: false, timer: null, visible: false };
    const tz = () => (st.data && st.data.timezone) || "America/Toronto";
    const rows = () => (st.data && Array.isArray(st.data.bookings) ? st.data.bookings : []);

    function tagHtml(b, s) {
      const cls = { seatedAt: "tg", completedAt: "tn", cancelledTag: "tn", noShowTag: "tn", lateMin: "tr", inMin: "ta", confirmed: "tn" }[s.tag];
      const txt = s.tag === "seatedAt" || s.tag === "completedAt" ? (s.at ? L(s.tag, { t: hm(s.at, tz()) }) : L(s.tag === "seatedAt" ? "e_seated" : "e_completed"))
        : L(s.tag, { n: s.min });
      const extra = s.tag === "lateMin" ? " · " + L("notArrived") : s.tag === "cancelledTag" && s.reason ? " · " + s.reason : "";
      return '<span class="kb-tag ' + cls + '">' + esc(txt) + "</span>" + (extra ? '<span class="kb-meta-x">' + esc(extra) + "</span>" : "");
    }
    function actsHtml(b, s) {
      if (!s.acts.length) return "";
      return '<div class="kb-acts">' + s.acts.map((a) => {
        if (a === "seat") return '<button type="button" class="kb-b kb-seat" data-kb-act="seated" data-id="' + esc(b.id) + '">' + esc(L("seat")) + "</button>";
        if (a === "complete") return '<button type="button" class="kb-b kb-dark" data-kb-act="completed" data-id="' + esc(b.id) + '">' + esc(L("complete")) + "</button>";
        if (a === "cancel") return '<button type="button" class="kb-b kb-out" data-kb-cancel="' + esc(b.id) + '">' + esc(L("cancel")) + "</button>";
        if (a === "no_show") return '<button type="button" class="kb-b kb-dark" data-kb-act="no_show" data-id="' + esc(b.id) + '">' + esc(L("noShow")) + "</button>";
        return '<button type="button" class="kb-b kb-wait" disabled>' + esc(L("noShowAt", { t: hm(new Date(s.noShowAt).toISOString(), tz()) })) + "</button>";
      }).join("") + "</div>";
    }
    function phoneHtml(b) {
      const sh = st.shown[b.id];
      if (sh) return '<p class="kb-phone">' + esc(L("phone")) + " " + '<a href="tel:' + esc(sh.phone) + '">' + esc(fmtPhone(sh.phone)) + "</a> <small>· " + esc(L("shownAt", { t: hm(sh.at, tz()) })) + "</small></p>";
      return '<p class="kb-phone">' + esc(L("phone")) + " •••• " + esc(b.phone_last4 || "") + ' <button type="button" class="kb-show" data-kb-phone="' + esc(b.id) + '">' + esc(L("show")) + "</button></p>";
    }
    function card(b, now) {
      const s = lineState(b, now); const open = b.status === "confirmed" || b.status === "seated";
      return '<article class="kb-card' + (s.tone ? " is-" + s.tone : "") + (st.selected === b.id ? " is-selected" : "") + '" data-kb-select="' + esc(b.id) + '">' +
        '<div class="kb-h"><span class="kb-t">' + esc(hm(b.starts_at, tz())) + '</span><span class="kb-n">' + esc(b.name) + '</span><span class="kb-p">' + esc(party(b.party)) + "</span></div>" +
        '<div class="kb-meta">' + tagHtml(b, s) + "</div>" + (b.status === "confirmed" ? phoneHtml(b) : "") + (open ? actsHtml(b, s) : "") + "</article>";
    }
    // Kitchen tablet app (owner-approved 2026-12-07, docs/design-concepts/2026-12-07-kitchen-pro.png, panel 3): with
    // nothing selected tonight, the right side tells the kitchen what to prepare for: guests still to come, the next
    // booking and the largest table. Browsers outside the app keep the hint.
    const inApp = () => document.documentElement.classList.contains("is-kitchen-app");
    function prep(now) {
      const due = rows().filter((x) => x.status === "confirmed");
      const coming = due.filter((x) => Date.parse(x.starts_at) >= now - NO_SHOW_MS);
      const next = coming.filter((x) => Date.parse(x.starts_at) >= now)[0] || coming[0];
      const big = coming.slice().sort((x, y) => (Number(y.party) - Number(x.party)) || (Date.parse(x.starts_at) - Date.parse(y.starts_at)))[0];
      const line = (x) => x ? esc(hm(x.starts_at, tz())) + " · " + esc(party(x.party)) : esc(L("none"));
      return '<aside class="kb-detail kb-prep"><h3>' + esc(L("prepTitle")) + '</h3><p class="kb-prep-l">' + esc(L("toCome")) + '</p><p class="kb-prep-big">' + esc(coming.reduce((a, x) => a + (Number(x.party) || 0), 0)) + '</p>' +
        '<p class="kb-prep-l">' + esc(L("nextB")) + '</p><p class="kb-prep-v">' + line(next) + '</p><p class="kb-prep-l">' + esc(L("largest")) + '</p><p class="kb-prep-v">' + line(big) + '</p></aside>';
    }
    function detail(now) {
      const b = rows().find((x) => x.id === st.selected);
      if (!b && inApp() && st.view === "today") return prep(now);
      if (!b) return '<aside class="kb-detail"><p class="kb-note">' + esc(L("selectHint")) + "</p></aside>";
      const s = lineState(b, now); const start = Date.parse(b.starts_at);
      const log = [[b.created_at, L("e_confirmed")], [b.starts_at, L("time")]];
      if (b.status === "confirmed") log.push([new Date(start + NO_SHOW_MS).toISOString(), L("noShowFrom")]);
      // The booking's own "confirmed" event is already the first line (created_at): listed once, not twice.
      (b.events || []).filter((e) => e.to !== "confirmed").forEach((e) => log.push([e.at, L("e_" + e.to) + (e.reason ? " · " + e.reason : "")]));
      log.sort((x, y) => Date.parse(x[0]) - Date.parse(y[0]));
      return '<aside class="kb-detail"><h3>' + esc(hm(b.starts_at, tz())) + " · " + esc(b.name) + "</h3>" +
        '<p class="kb-sub">' + esc(party(b.party)) + " · " + esc(L("booked", { d: dayLabel(b.created_at, tz()) })) + "</p>" +
        '<div class="kb-kv"><div><span>' + esc(L("status")) + "</span>" + tagHtml(b, s) + "</div>" + (b.status === "confirmed" ? "<div>" + phoneHtml(b) + "</div>" : "") + "</div>" +
        (b.status === "confirmed" || b.status === "seated" ? actsHtml(b, s) : "") +
        '<ol class="kb-log">' + log.map(([at, t]) => "<li><b>" + esc(hm(at, tz())) + "</b>" + esc(t) + "</li>").join("") + "</ol>" +
        '<p class="kb-ann">' + esc(L("log")) + "</p></aside>";
    }
    function sheetHtml() {
      if (!st.sheet) return "";
      const b = rows().find((x) => x.id === st.sheet.id); if (!b) return "";
      const r = st.sheet.reason, other = r === "r_other";
      const ready = r && (!other || st.sheet.other.trim().length > 0);
      return '<div class="kb-scrim" data-kb-close></div><div class="kb-sheet" role="dialog" aria-modal="true" aria-labelledby="kbSheetT"><span class="kb-grab"></span>' +
        '<h2 id="kbSheetT">' + esc(L("cancelAsk", { name: b.name, t: hm(b.starts_at, tz()) })) + "</h2><p>" + esc(L("cancelSub", { party: party(b.party) })) + "</p>" +
        '<div class="kb-reasons">' + REASONS.map((k) => '<button type="button" class="kb-reason' + (r === k ? " is-on" : "") + '" data-kb-reason="' + k + '" aria-pressed="' + (r === k) + '">' + esc(L(k)) + "</button>").join("") + "</div>" +
        (other ? '<input class="kb-other" id="kbOther" maxlength="200" placeholder="' + esc(L("otherPh")) + '" value="' + esc(st.sheet.other) + '">' : "") +
        '<div class="kb-acts"><button type="button" class="kb-b kb-out" data-kb-close>' + esc(L("keep")) + '</button><button type="button" class="kb-b kb-danger" data-kb-confirm' + (ready && !st.busy ? "" : " disabled") + ">" + esc(L("cancelBooking")) + "</button></div></div>";
    }
    function paint() {
      const now = Date.now(); const list = rows(); const sum = (st.data && st.data.summary) || {};
      const pills = '<div class="kb-pills">' + [["today", "tonight"], ["tomorrow", "tomorrow"], ["week", "week"]].map(([v, k]) =>
        '<button type="button" class="kb-pill' + (st.view === v ? " is-on" : "") + '" data-kb-view="' + v + '" aria-pressed="' + (st.view === v) + '">' + esc(L(k)) + "</button>").join("") + "</div>";
      const tiles = '<div class="kb-sum"><div><b>' + esc(sum.bookings || 0) + "</b>" + esc(L("bookings")) + "</div><div><b>" + esc(sum.guests || 0) + "</b>" + esc(L("guests")) +
        "</div><div><b>" + esc(sum.seated || 0) + "</b>" + esc(L("seated")) + '</div><div class="kb-late' + (Number(sum.late) > 0 ? " is-on" : "") + '"><b>' + esc(sum.late || 0) + "</b>" + esc(L("late")) + "</div></div>";
      let body = "";
      if (st.loading && !st.data) body = '<p class="kb-note">' + esc(L("loading")) + "</p>";
      else if (st.error && !st.data) body = '<p class="kb-note is-error">' + esc(L(st.error)) + "</p>";
      else if (!list.length) body = '<p class="kb-note">' + esc(L("empty_" + st.view)) + "</p>";
      else {
        let lastDay = "", nowDrawn = !(inApp() && st.view === "today");
        for (const b of list) {
          const d = dayLabel(b.starts_at, tz());
          if (d !== lastDay) { body += '<h2 class="kb-sec">' + esc((st.view === "today" ? L("tonight") + " · " : "") + d) + "</h2>"; lastDay = d; }
          if (!nowDrawn && Date.parse(b.starts_at) > now) { body += '<p class="kb-now"><span>' + esc(L("nowAt", { t: hm(new Date(now).toISOString(), tz()) })) + "</span></p>"; nowDrawn = true; }
          body += card(b, now);
        }
      }
      const active = document.activeElement && node.contains(document.activeElement) ? document.activeElement : null;
      const focusKey = active ? (active.id || active.getAttribute("data-kb-reason") || "") : "";
      node.innerHTML = '<div class="kb-grid"><div class="kb-list">' + pills + tiles + (st.flash ? '<p class="kb-flash" role="status">' + esc(st.flash) + "</p>" : "") + body + "</div>" + detail(now) + "</div>" + sheetHtml();
      if (focusKey) { const again = node.querySelector("#" + CSS.escape(focusKey)) || node.querySelector('[data-kb-reason="' + focusKey + '"]'); if (again) { again.focus(); if (again.id === "kbOther") again.setSelectionRange(again.value.length, again.value.length); } }
    }
    async function load() {
      st.loading = true; if (!st.data) paint();
      try { st.data = await api.bookings(st.view); st.error = ""; if (st.selected && !rows().some((b) => b.id === st.selected)) st.selected = null; }
      catch (e) { st.error = e && (e.code === "not_allowed" || e.code === "not_found") ? "e_not_allowed" : "loadError"; }
      st.loading = false; if (!st.sheet || !st.busy) paint();
    }
    async function act(id, status, reason) {
      st.busy = true; st.flash = ""; paint();
      try { await api.setBooking(id, status, reason); st.sheet = null; }
      catch (e) { st.flash = L(e && S.en["e_" + e.code] ? "e_" + e.code : "saveError"); if (e && e.code === "bad_transition") st.sheet = null; }
      st.busy = false; await load();
    }
    node.addEventListener("click", async (e) => {
      const t = e.target.closest ? e.target.closest("button, [data-kb-select], [data-kb-close]") : null; if (!t) return;
      if (t.dataset.kbView) { if (st.view !== t.dataset.kbView) { st.view = t.dataset.kbView; st.data = null; st.selected = null; await load(); } return; }
      if (t.dataset.kbPhone) { try { const r = await api.bookingPhone(t.dataset.kbPhone); st.shown[t.dataset.kbPhone] = { phone: r.phone, at: r.shown_at || new Date().toISOString() }; } catch { st.flash = L("saveError"); } paint(); return; }
      if (t.dataset.kbAct) { if (!st.busy) await act(t.dataset.id, t.dataset.kbAct); return; }
      if (t.dataset.kbCancel) { st.sheet = { id: t.dataset.kbCancel, reason: "", other: "" }; paint(); const f = node.querySelector(".kb-reason"); if (f) f.focus(); return; }
      if (t.dataset.kbReason) { st.sheet.reason = t.dataset.kbReason; paint(); if (st.sheet.reason === "r_other") { const i = node.querySelector("#kbOther"); if (i) i.focus(); } return; }
      if (t.hasAttribute("data-kb-confirm")) { const s = st.sheet; if (!s || !s.reason || st.busy) return; const why = s.reason === "r_other" ? s.other.trim() : S.en[s.reason]; if (why) await act(s.id, "cancelled", why); return; }
      if (t.hasAttribute("data-kb-close")) { st.sheet = null; paint(); return; }
      if (t.dataset.kbSelect && st.selected !== t.dataset.kbSelect) { st.selected = t.dataset.kbSelect; paint(); }
    });
    node.addEventListener("input", (e) => { if (e.target.id === "kbOther" && st.sheet) { st.sheet.other = e.target.value; const c = node.querySelector("[data-kb-confirm]"); if (c) c.disabled = !e.target.value.trim() || st.busy; } });
    if (root.MutationObserver) new MutationObserver(() => { if (node.isConnected) paint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    node.addEventListener("keydown", (e) => { if (e.key === "Escape" && st.sheet) { st.sheet = null; paint(); } });
    return {
      node,
      show() { if (st.visible) return; st.visible = true; load(); clearInterval(st.timer); st.timer = setInterval(() => { if (st.visible && !st.sheet) load(); }, 60000); },
      hide() { st.visible = false; clearInterval(st.timer); },
      reset() { st.data = null; st.selected = null; st.shown = {}; st.sheet = null; st.view = "today"; st.flash = ""; node.innerHTML = ""; },
      paint
    };
  }
  root.AZALKitchenBookings = { create, lineState, S };
  if (typeof module === "object" && module.exports) module.exports = root.AZALKitchenBookings;
})(typeof window !== "undefined" ? window : globalThis);
