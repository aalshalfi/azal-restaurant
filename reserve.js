/* AZAL table booking (Claude). Owner rule (07:48 via Muse): a reservation reserves a TABLE only.
   The guest gives exactly: number of people, date, time, name, mobile phone, email. No dishes, notes or payment.
   Server: 0005 (reservation_availability, reserve_table, cancel_reservation). Inert while window.AZAL_SUPABASE is null. */
(function (root) {
  "use strict";
  const TZ = "America/Toronto";
  // Plain addresses only: no spaces, markup or quote characters (matches the 0005 check).
  const EMAIL = /^[^@\s<>"'`\\(),;:]+@[^@\s<>"'`\\(),;:]+\.[^@\s<>"'`\\(),;:]+$/;

  // Same rule as the server (azal_reservation_phone): 10 digits -> +1, 11 starting with 1 -> +, or + and 10-15 digits.
  function normalizePhone(raw) {
    const s = String(raw || ""), d = s.replace(/\D/g, "");
    if (/^\d{10}$/.test(d)) return "+1" + d;
    if (/^1\d{10}$/.test(d)) return "+" + d;
    if (/^\s*\+/.test(s) && /^[1-9]\d{9,14}$/.test(d)) return "+" + d;
    return null;
  }
  function validate({ party, startsAt, name, email, phone }, maxParty) {
    if (!Number.isInteger(party) || party < 1 || party > (maxParty || 10)) return "party";
    if (!startsAt) return "time";
    if (!String(name || "").trim() || String(name).trim().length > 80) return "name";
    if (!normalizePhone(phone)) return "phone";
    const e = String(email || "").trim();
    if (e.length > 254 || !EMAIL.test(e)) return "email";
    return null;
  }
  // Toronto calendar date (YYYY-MM-DD) for an instant, plus N days.
  function torontoDate(ms, plus) {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms));
    const g = (k) => Number(p.find((x) => x.type === k).value);
    const d = new Date(Date.UTC(g("year"), g("month") - 1, g("day") + (plus || 0)));
    return d.toISOString().slice(0, 10);
  }
  const newKey = () => { try { return "rs-" + root.crypto.randomUUID(); } catch { return "rs-" + Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); } };

  function createReservations({ config, fetch: fetchFn, branch }) {
    const enabled = Boolean(config && config.url && config.anonKey && fetchFn);
    const base = enabled ? String(config.url).replace(/\/+$/, "") : "";
    branch = branch || "ottawa";
    let key = "", lastSig = "";
    async function rpc(name, body) {
      let res;
      try { res = await fetchFn(base + "/rest/v1/rpc/" + name, { method: "POST", headers: { apikey: config.anonKey, Authorization: "Bearer " + config.anonKey, "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
      catch { throw Object.assign(new Error("network"), { code: "network" }); }
      let data = null; try { data = await res.json(); } catch {}
      if (!res.ok) { const m = String((data && data.message) || "error"); throw Object.assign(new Error(m), { code: /^[a-z_]+$/.test(m) ? m : "error" }); }
      return data;
    }
    return {
      enabled,
      async availability(day, party) { return (await rpc("reservation_availability", { p_branch: branch, p_day: day, p_party: party })) || []; },
      async reserve(f) {
        const bad = validate(f);
        if (bad) throw Object.assign(new Error("invalid_" + bad), { code: "invalid_" + bad }); // nothing sent
        const body = { p_branch: branch, p_starts_at: f.startsAt, p_party: f.party, p_name: String(f.name).trim(), p_email: String(f.email).trim().toLowerCase(), p_phone: normalizePhone(f.phone) };
        const sig = JSON.stringify(body);
        if (sig !== lastSig) { key = newKey(); lastSig = sig; } // same request after a network error keeps its key: never two bookings
        const r = await rpc("reserve_table", Object.assign(body, { p_idempotency_key: key }));
        lastSig = ""; // the next booking is a new attempt
        return r;
      },
      async cancel(code, email) {
        const r = await rpc("cancel_reservation", { p_code: String(code || "").trim(), p_email: String(email || "").trim() });
        if (r && (r.status === "not_found" || r.status === "too_late")) throw Object.assign(new Error(r.status), { code: r.status });
        return r;
      }
    };
  }

  const bookingLive = (cfg, sb) => Boolean(cfg && cfg.bookingEnabled === true && cfg.goLiveAuthorized === true && sb && sb.url && sb.anonKey);
  const api = { createReservations, normalizePhone, validate, torontoDate, bookingLive };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  /* ---------- browser wiring ---------- */
  const rs = createReservations({ config: root.AZAL_SUPABASE || {}, fetch: root.fetch && root.fetch.bind(root) });
  root.AZALReservations = rs;
  const how = document.querySelector(".reserve-how");
  const cfg = root.AZAL_RESERVATION_CONFIG || {};
  // Booking has its OWN go-live gate: the shared Supabase config (also used by sign-in and ordering) is not enough.
  // The server refuses too (reservation_settings.booking_enabled), so this is defence in depth, not the only lock.
  if (!bookingLive(cfg, root.AZAL_SUPABASE) || !how) return;
  const maxParty = cfg.maxPartySize || 10;

  const S = {
    en: { kicker: "TABLES", intro: "Come and sit with us: the majlis way, around shared plates.", party: "How many people?", date: "Date", time: "Time",
      name: "Your name", phone: "Mobile phone", email: "Email", book: "Book the table", working: "One moment…",
      noSlots: "No free tables that day for this many people. Try another day.", pickTime: "Choose a time.", loading: "Loading times…",
      big: "More than {n} people? Call us and we’ll set the table.", deposit: "No deposit. Nothing to pay.",
      done: "Your table for {party} is booked for {date} at {time}.", doneCode: "Your booking code: {code}", doneKeep: "Your booking is saved under {email}. Keep this code: with that email, it lets you cancel.",
      another: "Book another table", cancelTitle: "Cancel a booking", cancelCode: "Booking code", cancelEmail: "Email used to book", cancelBtn: "Cancel the booking",
      cancelled: "Booking {code} is cancelled. The table is free for someone else.",
      e_invalid_party: "Choose how many people.", e_invalid_time: "Choose a time.", e_invalid_name: "Please add your name.", e_invalid_phone: "Please enter a mobile number with area code, like 343 555 0101.",
      e_invalid_email: "Please check your email address.", e_slot_full: "That time just filled up. Choose another time.", e_closed: "We’re closed at that time. Choose another time.",
      e_too_soon: "That time is too soon to book online. Choose a later time or call us.", e_too_far: "We take bookings up to 30 days ahead.", e_booking_closed: "Online booking is not open yet. Please call us.", e_party_too_large: "For more than {n} people, please call us.",
      e_rate_limited: "Too many bookings from this email just now. Please wait a few minutes.", e_not_found: "We couldn’t find a booking with that code and email.", e_too_late: "That booking can no longer be cancelled online. Please call us.",
      e_network: "Connection problem. Check your connection and try again: you won’t be booked twice.", e_error: "Something went wrong. Please try again." },
    fr: { kicker: "RÉSERVATIONS", intro: "Venez vous asseoir avec nous, à la manière du majlis, autour de plats partagés.", party: "Combien de personnes ?", date: "Date", time: "Heure",
      name: "Votre nom", phone: "Téléphone mobile", email: "Courriel", book: "Réserver la table", working: "Un instant…",
      noSlots: "Aucune table libre ce jour-là pour ce nombre de personnes. Essayez un autre jour.", pickTime: "Choisissez une heure.", loading: "Chargement des heures…",
      big: "Plus de {n} personnes ? Appelez-nous et nous dresserons la table.", deposit: "Aucun dépôt. Rien à payer.",
      done: "Votre table pour {party} est réservée le {date} à {time}.", doneCode: "Votre code de réservation : {code}", doneKeep: "Votre réservation est enregistrée au nom de {email}. Gardez ce code\u00a0: avec ce courriel, il permet d’annuler.",
      another: "Réserver une autre table", cancelTitle: "Annuler une réservation", cancelCode: "Code de réservation", cancelEmail: "Courriel utilisé pour réserver", cancelBtn: "Annuler la réservation",
      cancelled: "La réservation {code} est annulée. La table est libre pour quelqu’un d’autre.",
      e_invalid_party: "Choisissez le nombre de personnes.", e_invalid_time: "Choisissez une heure.", e_invalid_name: "Veuillez indiquer votre nom.", e_invalid_phone: "Entrez un numéro mobile avec l’indicatif, par exemple 343 555 0101.",
      e_invalid_email: "Veuillez vérifier votre courriel.", e_slot_full: "Cette heure vient d’être complète. Choisissez une autre heure.", e_closed: "Nous sommes fermés à cette heure. Choisissez une autre heure.",
      e_too_soon: "Cette heure est trop proche pour réserver en ligne. Choisissez plus tard ou appelez-nous.", e_too_far: "Nous prenons les réservations jusqu’à 30 jours à l’avance.", e_booking_closed: "La réservation en ligne n’est pas encore ouverte. Appelez-nous.", e_party_too_large: "Pour plus de {n} personnes, appelez-nous.",
      e_rate_limited: "Trop de réservations avec ce courriel. Patientez quelques minutes.", e_not_found: "Aucune réservation ne correspond à ce code et à ce courriel.", e_too_late: "Cette réservation ne peut plus être annulée en ligne. Appelez-nous.",
      e_network: "Problème de connexion. Vérifiez votre connexion et réessayez : vous ne serez pas réservé deux fois.", e_error: "Un problème est survenu. Veuillez réessayer." },
    ar: { kicker: "الطاولات", intro: "حيّاكم في أزال: اجلسوا معنا على طريقة المجلس، حول صحون نتقاسمها.", party: "كم شخصاً؟", date: "التاريخ", time: "الوقت",
      name: "اسمك", phone: "رقم الجوال", email: "البريد الإلكتروني", book: "احجز الطاولة", working: "لحظة…",
      noSlots: "لا طاولات متاحة ذلك اليوم لهذا العدد. جرّب يوماً آخر.", pickTime: "اختر وقتاً.", loading: "نبحث عن الأوقات المتاحة…",
      big: "أكثر من {n} أشخاص؟ اتصل بنا لنجهّز لكم السفرة.", deposit: "بلا عربون، ولا شيء تدفعه.",
      done: "حُجزت طاولتك لـ{party} يوم {date} الساعة {time}.", doneCode: "رمز حجزك: {code}", doneKeep: "حجزك محفوظ على بريدك {email}. احتفظ بالرمز، فستحتاجه مع بريدك إن أردت الإلغاء.",
      another: "احجز طاولة أخرى", cancelTitle: "إلغاء حجز", cancelCode: "رمز الحجز", cancelEmail: "البريد الذي حجزت به", cancelBtn: "ألغِ الحجز",
      cancelled: "أُلغي الحجز {code}، وصارت الطاولة متاحة لغيرك.",
      e_invalid_party: "اختر عدد الأشخاص.", e_invalid_time: "اختر وقتاً.", e_invalid_name: "اكتب اسمك.", e_invalid_phone: "اكتب رقم جوالك مع رمز المنطقة، مثل 343 555 0101.",
      e_invalid_email: "تحقّق من بريدك الإلكتروني.", e_slot_full: "امتلأ هذا الوقت للتو. اختر وقتاً آخر.", e_closed: "لسنا مفتوحين في هذا الوقت. اختر وقتاً آخر.",
      e_too_soon: "هذا الوقت قريب جداً على الحجز عبر الموقع. اختر وقتاً أبعد أو اتصل بنا.", e_too_far: "نقبل الحجوزات حتى 30 يوماً مقدماً.", e_booking_closed: "الحجز عبر الموقع غير متاح بعد. اتصل بنا.", e_party_too_large: "لأكثر من {n} أشخاص، اتصل بنا.",
      e_rate_limited: "طلبات حجز كثيرة بهذا البريد الآن. انتظر بضع دقائق.", e_not_found: "لم نجد حجزاً بهذا الرمز وهذا البريد.", e_too_late: "لم يعد ممكناً إلغاء هذا الحجز عبر الموقع. اتصل بنا.",
      e_network: "مشكلة في الاتصال. تأكّد من الشبكة وحاول مرة أخرى، ولن يتكرر حجزك.", e_error: "حدث خطأ. حاول مرة أخرى." },
  };
  // Owner-approved concept (2026-12-01 11:03 Toronto): one screen, one button; party, day and time are taps.
  Object.assign(S.en, { pageTitle: "Book a table", lead: "No deposit. We confirm by email.", howMany: "How many?", more: "7–10", day: "Day", today: "Today", lunch: "Lunch", dinner: "Dinner",
    rowGuests: "{n} people", calPrev: "Previous month", calNext: "Next month", closeSheet: "Close",
    details: "Your details", yourTable: "YOUR TABLE", guests: "Guests", depositRow: "Deposit", none: "None", pickTimeRow: "Choose a time",
    bookFor: "Book for {n} · {day}, {time}", summaryNote: "Confirmation and code by email. Cancel any time before, with the code.", full: "{time}, full",
    booked: "BOOKED", seeYou: "See you {day}, {name}.", codeLabel: "BOOKING CODE",
    doneKeep: "A confirmation with this code is on its way to {email}. For a booking made ahead, we also send a short reminder about 3 hours before.",
    cancelThis: "Cancel this booking", seeMenu: "See the menu", haveCode: "Have a code? Cancel a booking" });
  Object.assign(S.fr, { pageTitle: "Réserver une table", lead: "Aucun dépôt. Nous confirmons par courriel.", howMany: "Combien de personnes ?", more: "7–10", day: "Jour", today: "Aujourd’hui", lunch: "Midi", dinner: "Soir",
    rowGuests: "{n} personnes", calPrev: "Mois précédent", calNext: "Mois suivant", closeSheet: "Fermer",
    details: "Vos coordonnées", yourTable: "VOTRE TABLE", guests: "Personnes", depositRow: "Dépôt", none: "Aucun", pickTimeRow: "Choisissez une heure",
    bookFor: "Réserver pour {n} · {day}, {time}", summaryNote: "Confirmation et code par courriel. Annulation possible jusqu’à l’heure, avec le code.", full: "{time}, complet",
    booked: "RÉSERVÉ", seeYou: "À {day}, {name}.", codeLabel: "CODE DE RÉSERVATION",
    doneKeep: "Une confirmation avec ce code part vers {email}. Pour une réservation faite à l’avance, nous envoyons aussi un rappel environ 3 heures avant.",
    cancelThis: "Annuler cette réservation", seeMenu: "Voir le menu", haveCode: "Vous avez un code ? Annuler une réservation" });
  Object.assign(S.ar, { pageTitle: "احجز طاولة", lead: "بلا عربون، ونؤكّد الحجز بالبريد.", howMany: "كم شخصاً؟", more: "7–10", day: "اختر اليوم", today: "اليوم", lunch: "الغداء", dinner: "العشاء",
    rowGuests: "{n} أشخاص", calPrev: "الشهر السابق", calNext: "الشهر التالي", closeSheet: "إغلاق",
    details: "بياناتك", yourTable: "طاولتك", guests: "الأشخاص", depositRow: "العربون", none: "لا يوجد", pickTimeRow: "اختر وقتاً",
    bookFor: "احجز لـ{n} · {day}، {time}", summaryNote: "يصلك التأكيد والرمز بالبريد. يمكنك الإلغاء قبل الموعد بالرمز.", full: "{time}، ممتلئ",
    booked: "تم الحجز", seeYou: "نراك {day} يا {name}.", codeLabel: "رمز الحجز",
    doneKeep: "يصل تأكيد بهذا الرمز إلى {email}. وإن كان الحجز مسبقاً نرسل تذكيراً قصيراً قبل الموعد بنحو 3 ساعات.",
    cancelThis: "ألغِ هذا الحجز", seeMenu: "شاهد قائمة الطعام", haveCode: "عندك رمز؟ ألغِ حجزاً" });
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const L = (k, v) => { let s = S[lang()][k] || S.en[k] || k; for (const x in v || {}) s = s.split("{" + x + "}").join(v[x]); return s.replace(/\.\./g, "."); };
  const loc = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const fmtTime = (iso) => new Intl.DateTimeFormat(loc(), { hour: "numeric", minute: "2-digit", timeZone: TZ }).format(new Date(iso)).replace(/\.\./g, ".");
  // Short time for a chip under LUNCH / DINNER: "6:30" in English (the group says which half of the day), "18 h 30" in French.
  const fmtChip = (iso) => { const parts = new Intl.DateTimeFormat(loc(), { hour: "numeric", minute: "2-digit", timeZone: TZ }).formatToParts(new Date(iso));
    return parts.filter((p) => p.type !== "dayPeriod").map((p) => p.value).join("").replace(/[\s  .]+$/, "").trim(); };
  const fmtDate = (iso) => new Intl.DateTimeFormat(loc(), { weekday: "long", month: "long", day: "numeric", timeZone: TZ }).format(new Date(iso));
  const fmtDayShort = (iso) => new Intl.DateTimeFormat(loc(), { weekday: "short", day: "numeric", timeZone: TZ }).format(new Date(iso)).replace(/\.$/, "");
  const fmtWeekday = (iso) => new Intl.DateTimeFormat(loc(), { weekday: "long", timeZone: TZ }).format(new Date(iso));
  const noon = (day) => day + "T17:00:00Z"; // midday in Toronto: safe for naming a calendar day in any of its offsets
  const hourOf = (iso) => Number(new Intl.DateTimeFormat("en-CA", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(new Date(iso)));
  const errText = (code) => { const k = "e_" + code; return S.en[k] ? L(k, { n: maxParty }) : L("e_error"); };
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // The page turns from "how booking will work" into the booking screen. Notices that are no longer true go away.
  document.body.classList.add("booking-live");
  ["reserveNotice", "reserveSoon", "reserveDeposit"].forEach((k) => document.querySelectorAll(`[data-i18n="${k}"]`).forEach((el) => { el.hidden = true; }));
  const banner = document.querySelector(".reserve-banner"); if (banner) banner.hidden = true;
  const steps = how.querySelector(".reserve-steps"), howTitle = how.querySelector("#reserveHowTitle");
  if (steps) steps.hidden = true; if (howTitle) howTitle.hidden = true;
  const oldActions = how.querySelector(".reserve-actions"); if (oldActions) oldActions.hidden = true;
  const phoneLine = how.querySelector(".reserve-phone");
  const today = torontoDate(Date.now(), 0), windowDays = 30;
  const days = Array.from({ length: windowDays }, (_, i) => torontoDate(Date.now(), i));
  const step = cfg.slotIntervalMinutes || 30;

  const live = mk("div", "rs-live"); live.id = "reserveLive";
  const kicker = mk("div", "section-kicker"); const title = mk("h1", "rs-title"); title.id = "rsTitle"; const lead = mk("p", "rs-lead");
  const form = mk("form", "reserve-form"); form.id = "reserveForm"; form.noValidate = true;
  form.innerHTML =
    `<div class="rs-main">` +
    `<div class="rs-pickers">` +
    `<button type="button" class="rs-row" id="rsRowParty" aria-haspopup="dialog"><span class="rs-row-t"><span class="rs-row-k" id="rsRowPartyK"></span><span class="rs-row-v" id="rsRowPartyV"></span></span><span class="rs-row-chev" aria-hidden="true">›</span></button>` +
    `<button type="button" class="rs-row" id="rsRowDay" aria-haspopup="dialog"><span class="rs-row-t"><span class="rs-row-k" id="rsRowDayK"></span><span class="rs-row-v" id="rsRowDayV"></span></span><span class="rs-row-chev" aria-hidden="true">›</span></button>` +
    `<button type="button" class="rs-row" id="rsRowTime" aria-haspopup="dialog"><span class="rs-row-t"><span class="rs-row-k" id="rsRowTimeK"></span><span class="rs-row-v" id="rsRowTimeV"></span></span><span class="rs-row-chev" aria-hidden="true">›</span></button>` +
    `</div>` +
    `<fieldset class="rs-group"><legend id="rsDetailsLabel"></legend><div class="rs-fields">` +
    `<label class="visually-hidden" for="rsName"></label><input id="rsName" autocomplete="name" maxlength="80">` +
    `<label class="visually-hidden" for="rsPhone"></label><input id="rsPhone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20">` +
    `<label class="visually-hidden" for="rsEmail"></label><input id="rsEmail" type="email" autocomplete="email" maxlength="254"></div></fieldset>` +
    `<p class="rs-error" id="rsError" role="alert"></p></div>` +
    `<aside class="rs-summary" aria-labelledby="rsSumDay"><div class="rs-sum-kicker" id="rsSumKicker"></div><h2 class="rs-sum-day" id="rsSumDay"></h2>` +
    `<dl class="rs-rows"><div><dt id="rsSumTimeL"></dt><dd id="rsSumTime"></dd></div><div><dt id="rsSumGuestsL"></dt><dd id="rsSumGuests"></dd></div><div><dt id="rsSumDepL"></dt><dd id="rsSumDep"></dd></div></dl>` +
    `<button class="rs-cta" type="submit" id="rsSubmit"><span class="rs-cta-long" id="rsCtaLong"></span><span class="rs-cta-short" id="rsCtaShort"></span></button>` +
    `<p class="rs-sum-note" id="rsSumNote"></p></aside>`;
  const after = mk("div", "rs-after"); const big = mk("p", "rs-help"); big.id = "rsBig"; const codeLink = mk("a", "rs-link"); codeLink.href = "#reserveCancel"; codeLink.id = "rsHaveCode";
  big.hidden = true; after.append(big); if (phoneLine) after.append(phoneLine); after.append(codeLink);
  const done = mk("div", "reserve-done"); done.id = "reserveDone"; done.hidden = true; done.setAttribute("role", "status"); done.tabIndex = -1;
  const cancel = mk("details", "reserve-cancel"); cancel.id = "reserveCancel";
  cancel.innerHTML = `<summary id="rcTitle"></summary><form id="rcForm" novalidate><label for="rcCode"></label><input id="rcCode" autocomplete="off" maxlength="8" spellcheck="false" style="text-transform:uppercase"><label for="rcEmail"></label><input id="rcEmail" type="email" autocomplete="email" maxlength="254"><p class="rs-error" id="rcMsg" role="status"></p><button class="rs-ghost" type="submit" id="rcSubmit"></button></form>`;
  // Owner-approved collapsed form (2026-12-01): the three choices live behind their rows; a tap opens
  // that choice in a sheet — party as chips, day as a calendar month, time as the slot groups.
  const sheetWrap = mk("div", "rs-sheet-wrap"); sheetWrap.id = "rsSheetWrap"; sheetWrap.hidden = true;
  sheetWrap.innerHTML =
    `<div class="rs-sheet" role="dialog" aria-modal="true" aria-labelledby="rsSheetTitle"><div class="rs-sheet-grab" aria-hidden="true"></div>` +
    `<div class="rs-sheet-head"><h3 id="rsSheetTitle"></h3><button type="button" class="rs-sheet-x" id="rsSheetClose">×</button></div>` +
    `<fieldset class="rs-group" id="rsPanelParty"><legend id="rsPartyLabel"></legend><div class="rs-chips" id="rsParty" role="radiogroup" aria-labelledby="rsPartyLabel"></div>` +
    `<div class="rs-chips rs-more" id="rsPartyMore" role="radiogroup" aria-labelledby="rsPartyLabel" hidden></div></fieldset>` +
    `<fieldset class="rs-group" id="rsPanelDay"><legend id="rsDayLabel"></legend><div class="rs-cal">` +
    `<div class="rs-cal-head"><button type="button" class="rs-cal-nav" id="rsCalPrev">‹</button><div class="rs-cal-title" id="rsCalTitle"></div><button type="button" class="rs-cal-nav" id="rsCalNext">›</button></div>` +
    `<div class="rs-cal-dow" id="rsCalDow" aria-hidden="true"></div><div class="rs-cal-grid" id="rsCalGrid" role="radiogroup" aria-labelledby="rsDayLabel"></div></div></fieldset>` +
    `<fieldset class="rs-group rs-times" id="rsPanelTime"><legend id="rsTimeLabel"></legend><div id="rsSlots" role="radiogroup" aria-labelledby="rsTimeLabel"></div><p class="rs-help" id="rsSlotMsg" aria-live="polite"></p></fieldset></div>`;
  live.append(kicker, title, lead, form, after, done, cancel, sheetWrap);
  how.prepend(live);
  const $ = (id) => document.getElementById(id);
  let party = Math.min(2, maxParty), day = today, slots = [], grid = [], chosen = null, busy = false, booked = null, loadSeq = 0, showMore = false;
  let sheet = null, calCursor = today.slice(0, 7), sheetReturn = null;

  function radio(btn, on, i, firstFallback) { btn.type = "button"; btn.setAttribute("role", "radio"); btn.setAttribute("aria-checked", String(on)); btn.tabIndex = on || (firstFallback && i === 0) ? 0 : -1; return btn; }
  function paintParty() {
    const box = $("rsParty"), moreBox = $("rsPartyMore"); const small = Math.min(6, maxParty);
    const chips = Array.from({ length: small }, (_, i) => { const n = i + 1; const b = radio(mk("button", "rs-chip", String(n)), party === n, i, false); b.dataset.party = n; return b; });
    if (maxParty > 6) { const m = radio(mk("button", "rs-chip rs-chip-more", L("more")), party > 6, 99, false); m.dataset.party = "more"; m.setAttribute("aria-expanded", String(showMore || party > 6)); chips.push(m); }
    box.replaceChildren(...chips);
    moreBox.hidden = !(showMore || party > 6);
    moreBox.replaceChildren(...Array.from({ length: Math.max(0, maxParty - 6) }, (_, i) => { const n = i + 7; const b = radio(mk("button", "rs-chip", String(n)), party === n, i, false); b.dataset.party = n; return b; }));
  }
  function paintRows() {
    $("rsRowPartyK").textContent = L("guests"); $("rsRowPartyV").textContent = L("rowGuests", { n: party });
    $("rsRowDayK").textContent = L("day"); $("rsRowDayV").textContent = fmtDate(noon(day));
    $("rsRowTimeK").textContent = L("time"); $("rsRowTimeV").textContent = chosen ? fmtTime(chosen) : L("pickTimeRow");
  }
  const monthOf = (iso) => iso.slice(0, 7);
  const shiftMonth = (ym, delta) => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + delta, 1)); return d.toISOString().slice(0, 7); };
  function paintCalendar() {
    const [y, m] = calCursor.split("-").map(Number);
    $("rsCalTitle").textContent = new Intl.DateTimeFormat(loc(), { month: "long", year: "numeric", timeZone: TZ }).format(new Date(noon(calCursor + "-01")));
    $("rsCalDow").replaceChildren(...Array.from({ length: 7 }, (_, i) => mk("span", null,
      new Intl.DateTimeFormat(loc(), { weekday: "narrow", timeZone: TZ }).format(new Date(Date.UTC(2026, 10, 29 + i, 17))))));
    const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const total = Math.ceil((firstDow + daysInMonth) / 7) * 7;
    const startMs = Date.UTC(y, m - 1, 1) - firstDow * 86400000;
    const cells = [];
    for (let i = 0; i < total; i++) {
      const iso = new Date(startMs + i * 86400000).toISOString().slice(0, 10);
      const bookable = days.includes(iso);
      const b = mk("button", "rs-cal-d" + (iso === today ? " rs-cal-today" : "") + (iso === day ? " rs-cal-sel" : ""));
      b.type = "button"; b.textContent = String(Number(iso.slice(8)));
      if (bookable) { b.dataset.day = iso; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(iso === day)); b.setAttribute("aria-label", fmtDate(noon(iso))); b.tabIndex = iso === day ? 0 : -1; }
      else { b.disabled = true; b.classList.add("rs-cal-off"); b.setAttribute("aria-hidden", "true"); }
      cells.push(b);
    }
    $("rsCalGrid").replaceChildren(...cells);
    $("rsCalPrev").disabled = calCursor <= monthOf(today);
    $("rsCalNext").disabled = shiftMonth(calCursor, 1) + "-01" > days[days.length - 1];
    $("rsCalPrev").setAttribute("aria-label", L("calPrev")); $("rsCalNext").setAttribute("aria-label", L("calNext"));
  }
  function openSheet(name) {
    sheet = name; sheetReturn = { party: $("rsRowParty"), day: $("rsRowDay"), time: $("rsRowTime") }[name];
    $("rsPanelParty").hidden = name !== "party"; $("rsPanelDay").hidden = name !== "day"; $("rsPanelTime").hidden = name !== "time";
    $("rsSheetTitle").textContent = { party: L("howMany"), day: L("day"), time: L("time") }[name];
    $("rsSheetClose").setAttribute("aria-label", L("closeSheet"));
    if (name === "day") paintCalendar();
    $("rsSheetWrap").hidden = false; document.documentElement.classList.add("rs-sheet-open");
    const panel = { party: $("rsPanelParty"), day: $("rsPanelDay"), time: $("rsPanelTime") }[name];
    (panel.querySelector('[aria-checked="true"]:not([disabled])') || $("rsSheetClose")).focus();
  }
  function closeSheet() {
    if (!sheet) return;
    sheet = null; $("rsSheetWrap").hidden = true; document.documentElement.classList.remove("rs-sheet-open");
    if (sheetReturn) sheetReturn.focus();
  }
  function paintSlots() {
    const box = $("rsSlots"); const open = new Set(slots.map((s) => s.starts_at));
    const groups = [["lunch", grid.filter((t) => hourOf(t) < 16)], ["dinner", grid.filter((t) => hourOf(t) >= 16)]].filter(([, list]) => list.length);
    let i = 0; const firstOpen = grid.find((t) => open.has(t));
    box.replaceChildren(...groups.map(([k, list]) => {
      const g = mk("div", "rs-slot-group"); const h = mk("div", "rs-grp", L(k)); h.setAttribute("aria-hidden", "true");
      const row = mk("div", "rs-chips");
      for (const t of list) {
        const isOpen = open.has(t); const b = mk("button", "rs-slot rs-chip" + (isOpen ? "" : " rs-full"), fmtChip(t));
        b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(t === chosen));
        b.setAttribute("aria-label", isOpen ? fmtTime(t) : L("full", { time: fmtTime(t) }));
        if (!isOpen) { b.disabled = true; b.setAttribute("aria-disabled", "true"); }
        b.tabIndex = isOpen && (t === chosen || (!chosen && t === firstOpen)) ? 0 : -1; b.dataset.at = t; row.append(b); i++;
      }
      g.append(h, row); return g; }));
  }
  function paintSummary() {
    $("rsSumKicker").textContent = L("yourTable"); $("rsSumDay").textContent = fmtDate(chosen || noon(day));
    $("rsSumTimeL").textContent = L("time"); $("rsSumTime").textContent = chosen ? fmtTime(chosen) : L("pickTimeRow");
    $("rsSumGuestsL").textContent = L("guests"); $("rsSumGuests").textContent = String(party);
    $("rsSumDepL").textContent = L("depositRow"); $("rsSumDep").textContent = L("none");
    $("rsCtaShort").textContent = busy ? L("working") : L("book");
    $("rsCtaLong").textContent = busy ? L("working") : chosen ? L("bookFor", { n: party, day: fmtDayShort(chosen), time: fmtTime(chosen) }) : L("book");
    $("rsSumNote").textContent = L("summaryNote");
  }
  function paintDone() {
    if (!booked) return;
    const card = mk("div", "rs-done-card");
    const first = String(booked.name || "").trim().split(/\s+/)[0] || "";
    card.append(mk("div", "rs-done-kicker", L("booked")), mk("h2", "rs-done-main", first ? L("seeYou", { day: fmtWeekday(booked.starts_at), name: first }) : L("done", { party: booked.party_size, date: fmtDate(booked.starts_at), time: fmtTime(booked.starts_at) })));
    const dl = mk("dl", "rs-rows rs-rows-dark");
    for (const [k, v] of [["date", fmtDate(booked.starts_at)], ["time", fmtTime(booked.starts_at)], ["guests", String(booked.party_size)]]) { const r = mk("div"); r.append(mk("dt", null, L(k)), mk("dd", null, v)); dl.append(r); }
    card.append(dl, mk("div", "rs-done-kicker rs-code-label", L("codeLabel")), mk("p", "rs-code", String(booked.code)));
    const keep = mk("p", "rs-help rs-done-keep", L("doneKeep", { email: booked.email }));
    const c = mk("button", "rs-ghost", L("cancelThis")); c.type = "button"; c.id = "rsCancelThis";
    const menu = mk("a", "rs-ghost", L("seeMenu")); menu.href = "menu.html";
    const again = mk("button", "rs-link", L("another")); again.type = "button"; again.id = "rsAnother";
    done.replaceChildren(card, keep, c, menu, again);
  }
  function paint() {
    kicker.textContent = L("kicker"); title.textContent = L("pageTitle"); lead.textContent = L("lead");
    $("rsPartyLabel").textContent = L("howMany"); $("rsDayLabel").textContent = L("day"); $("rsTimeLabel").textContent = L("time"); $("rsDetailsLabel").textContent = L("details");
    for (const [id, k] of [["rsName", "name"], ["rsPhone", "phone"], ["rsEmail", "email"]]) { form.querySelector(`label[for=${id}]`).textContent = L(k); $(id).placeholder = L(k); }
    for (const [id, k] of [["rcCode", "cancelCode"], ["rcEmail", "cancelEmail"]]) cancel.querySelector(`label[for=${id}]`).textContent = L(k);
    big.textContent = L("big", { n: maxParty }); codeLink.textContent = L("haveCode");
    $("rcTitle").textContent = L("cancelTitle"); $("rcSubmit").textContent = L("cancelBtn");
    paintParty(); paintRows(); paintCalendar(); paintSlots(); paintSummary(); paintDone();
  }
  // Every start on the step grid from the first to the last bookable time; the gaps between are full.
  function buildGrid(list) {
    if (!list.length) return [];
    const ms = list.map((s) => Date.parse(s.starts_at)).sort((a, b) => a - b); const out = [];
    for (let t = ms[0]; t <= ms[ms.length - 1]; t += step * 60000) out.push(new Date(t).toISOString());
    const iso = new Set(list.map((s) => new Date(s.starts_at).toISOString()));
    return out.map((t) => iso.has(t) ? list.find((s) => new Date(s.starts_at).toISOString() === t).starts_at : t);
  }
  async function loadSlots() {
    const seq = ++loadSeq; chosen = null; slots = []; grid = []; $("rsSlotMsg").textContent = L("loading"); paint();
    try {
      const r = await rs.availability(day, party);
      if (seq !== loadSeq) return;
      slots = r || []; grid = buildGrid(slots); $("rsSlotMsg").textContent = slots.length ? "" : L("noSlots");
    } catch (e) { if (seq === loadSeq) $("rsSlotMsg").textContent = errText(e.code); }
    paint();
  }
  function arrowMove(e, list, current, set) {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }; if (!(e.key in keys) || !list.length) return false;
    e.preventDefault(); const dir = document.documentElement.dir === "rtl" && (e.key === "ArrowRight" || e.key === "ArrowLeft") ? -keys[e.key] : keys[e.key];
    const i = Math.max(0, list.indexOf(current)); set(list[(i + dir + list.length) % list.length]); return true;
  }
  $("rsParty").addEventListener("click", (e) => { const b = e.target.closest("[data-party]"); if (!b) return;
    if (b.dataset.party === "more") { showMore = true; if (party <= 6) { party = 7; loadSlots(); } else paint(); $("rsPartyMore").querySelector('[aria-checked="true"]')?.focus(); return; }
    party = Number(b.dataset.party); showMore = false; closeSheet(); loadSlots(); });
  $("rsPartyMore").addEventListener("click", (e) => { const b = e.target.closest("[data-party]"); if (!b) return; party = Number(b.dataset.party); closeSheet(); loadSlots(); });
  for (const id of ["rsParty", "rsPartyMore"]) $(id).addEventListener("keydown", (e) => { const all = Array.from({ length: maxParty }, (_, i) => i + 1);
    if (arrowMove(e, all, party, (n) => { party = n; if (n > 6) showMore = true; })) { loadSlots(); (document.querySelector(`#rsParty [data-party="${party}"], #rsPartyMore [data-party="${party}"]`))?.focus(); } });
  $("rsRowParty").addEventListener("click", () => openSheet("party"));
  $("rsRowDay").addEventListener("click", () => openSheet("day"));
  $("rsRowTime").addEventListener("click", () => openSheet("time"));
  $("rsSheetClose").addEventListener("click", closeSheet);
  $("rsSheetWrap").addEventListener("click", (e) => { if (e.target === $("rsSheetWrap")) closeSheet(); });
  // The sheet is modal: Escape closes it wherever focus is, and Tab cycles inside it (review of PR #161).
  document.addEventListener("keydown", (e) => { if (sheet && e.key === "Escape") { e.preventDefault(); closeSheet(); } });
  $("rsSheetWrap").addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || !sheet) return;
    const items = [...$("rsSheetWrap").querySelectorAll("button, [tabindex]")].filter((x) => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1], at = document.activeElement;
    if (e.shiftKey && (at === first || !items.includes(at))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (at === last || !items.includes(at))) { e.preventDefault(); first.focus(); }
  });
  $("rsCalGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (!b) return; day = b.dataset.day; calCursor = monthOf(day); closeSheet(); loadSlots(); });
  $("rsCalGrid").addEventListener("keydown", (e) => { if (arrowMove(e, days, day, (d) => { day = d; calCursor = monthOf(day); })) { loadSlots(); $("rsCalGrid").querySelector(`[data-day="${day}"]`)?.focus(); } });
  $("rsCalPrev").addEventListener("click", () => { calCursor = shiftMonth(calCursor, -1); paintCalendar(); });
  $("rsCalNext").addEventListener("click", () => { calCursor = shiftMonth(calCursor, 1); paintCalendar(); });
  $("rsSlots").addEventListener("click", (e) => { const b = e.target.closest(".rs-slot"); if (!b || b.disabled) return; chosen = b.dataset.at; $("rsError").textContent = ""; closeSheet(); paint(); });
  $("rsSlots").addEventListener("keydown", (e) => { const open = slots.map((s) => s.starts_at); if (arrowMove(e, open, chosen, (t) => { chosen = t; })) { paint(); $("rsSlots").querySelector(`[data-at="${chosen}"]`).focus(); } });
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); if (busy) return;
    const f = { party, startsAt: chosen, name: $("rsName").value, phone: $("rsPhone").value, email: $("rsEmail").value };
    const bad = validate(f, maxParty);
    if (bad) { $("rsError").textContent = errText("invalid_" + bad); const target = { party: "rsRowParty", time: "rsRowTime", name: "rsName", phone: "rsPhone", email: "rsEmail" }[bad]; $(target).focus(); return; }
    busy = true; $("rsError").textContent = ""; paint();
    try {
      const r = await rs.reserve(f);
      booked = Object.assign({ email: String(f.email).trim().toLowerCase(), name: String(f.name).trim() }, r);
      form.hidden = true; after.hidden = true; kicker.hidden = title.hidden = lead.hidden = true; done.hidden = false; busy = false; paint(); done.focus();
    } catch (err) {
      busy = false; $("rsError").textContent = errText(err.code); paint();
      if (["slot_full", "closed", "too_soon"].includes(err.code)) loadSlots();
    }
  });
  done.addEventListener("click", (e) => {
    if (e.target.id === "rsCancelThis" && booked) { cancel.open = true; $("rcCode").value = booked.code; $("rcEmail").value = booked.email; cancel.scrollIntoView({ block: "center" }); $("rcSubmit").focus(); return; }
    if (e.target.id !== "rsAnother") return;
    booked = null; done.hidden = true; form.hidden = false; after.hidden = false; kicker.hidden = title.hidden = lead.hidden = false; form.reset(); day = today; calCursor = monthOf(today); loadSlots(); $("rsRowParty").focus();
  });
  codeLink.addEventListener("click", (e) => { e.preventDefault(); cancel.open = true; cancel.scrollIntoView({ block: "center" }); $("rcCode").focus(); });
  $("rcForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = $("rcCode").value.trim().toUpperCase(), email = $("rcEmail").value.trim();
    if (!/^[A-Z0-9]{8}$/.test(code) || !EMAIL.test(email)) { $("rcMsg").textContent = errText("not_found"); return; }
    try { const r = await rs.cancel(code, email); $("rcMsg").textContent = L("cancelled", { code: r.code }); loadSlots(); }
    catch (err) { $("rcMsg").textContent = errText(err.code); }
  });
  if (location.hash === "#reserveCancel") cancel.open = true;
  new MutationObserver(() => { paint(); if (!slots.length && $("rsSlotMsg").textContent) loadSlots(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  paint(); loadSlots();
})(typeof window !== "undefined" ? window : globalThis);
