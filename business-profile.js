// CONFIG-1b: guest-facing business details from the branch's public RPC.
// Runs after the page scripts so a successful profile can replace their existing display;
// null, errors and a 3-second timeout leave every existing string and link untouched.
(function (root) {
  "use strict";

  var TIMEOUT_MS = 3000;
  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function language() {
    var lang = String(root.document && root.document.documentElement && root.document.documentElement.lang || "en").toLowerCase();
    return lang === "fr" || lang === "ar" ? lang : "en";
  }

  function validTime(value) {
    return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function cleanHours(value) {
    if (!Array.isArray(value)) return null;
    var byDay = new Map();
    value.forEach(function (row) {
      if (!row || !Number.isInteger(row.dow) || row.dow < 0 || row.dow > 6) return;
      if (typeof row.closed !== "boolean") return;
      if (!row.closed && (!validTime(row.opens) || !validTime(row.closes))) return;
      byDay.set(row.dow, { dow: row.dow, closed: row.closed, opens: row.closed ? null : row.opens, closes: row.closed ? null : row.closes });
    });
    return byDay.size === 7 ? WEEKDAYS.map(function (_, day) { return byDay.get(day); }) : null;
  }

  function timeLabel(value, lang) {
    var parts = value.split(":").map(Number);
    return new Intl.DateTimeFormat(lang === "fr" ? "fr-CA" : lang === "ar" ? "ar-CA" : "en-CA", {
      hour: "numeric", minute: "2-digit", timeZone: "UTC"
    }).format(new Date(Date.UTC(2026, 0, 1, parts[0], parts[1])));
  }

  function dayLabel(day, lang) {
    return new Intl.DateTimeFormat(lang === "fr" ? "fr-CA" : lang === "ar" ? "ar-CA" : "en-CA", {
      weekday: "short", timeZone: "UTC"
    }).format(new Date(Date.UTC(2026, 11, 6 + day)));
  }

  function weeklyLabel(hours, lang) {
    var groups = [];
    hours.forEach(function (row) {
      var signature = row.closed ? "closed" : row.opens + "-" + row.closes;
      var last = groups[groups.length - 1];
      if (last && last.signature === signature) last.days.push(row.dow);
      else groups.push({ signature: signature, days: [row.dow], row: row });
    });
    return groups.map(function (group) {
      var days = group.days;
      var dayText = days.length > 1 ? dayLabel(days[0], lang) + "–" + dayLabel(days[days.length - 1], lang) : dayLabel(days[0], lang);
      if (group.row.closed) return dayText + " " + (lang === "fr" ? "fermé" : lang === "ar" ? "مغلق" : "closed");
      return dayText + " " + timeLabel(group.row.opens, lang) + "–" + timeLabel(group.row.closes, lang);
    }).join(" · ");
  }

  function todayHours(hours, lang) {
    var weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", weekday: "short" }).format(new Date());
    var dow = WEEKDAYS.indexOf(weekday);
    return dow < 0 ? null : hours[dow];
  }

  function phoneLinks(phone) {
    if (typeof phone !== "string" || !/^\+[1-9]\d{6,14}$/.test(phone)) return;
    root.document.querySelectorAll("a.phone-link").forEach(function (link) {
      link.href = "tel:" + phone;
      link.textContent = phone.replace(/^(\+\d)(\d{3})(\d{3})(\d{4})$/, "$1 ($2) $3-$4");
    });
  }

  function render(hours, profile) {
    var doc = root.document;
    var lang = language();
    var weekly = doc.querySelectorAll(".footer-info span[data-i18n='hoursWeek']");
    if (hours) {
      var weeklyText = weeklyLabel(hours, lang);
      weekly.forEach(function (node) { node.textContent = weeklyText; });
      var today = todayHours(hours, lang);
      if (today) {
        var closed = today.closed;
        var openText = closed
          ? (lang === "fr" ? "Fermé aujourd’hui" : lang === "ar" ? "مغلق اليوم" : "Closed today")
          : (lang === "fr" ? "Aujourd’hui " : lang === "ar" ? "ساعات اليوم · " : "Today ")
            + timeLabel(today.opens, lang) + "–" + timeLabel(today.closes, lang);
        var hero = doc.getElementById("heroHours");
        if (hero) { hero.textContent = (lang === "fr" ? "Heures aujourd’hui · " : lang === "ar" ? "ساعات اليوم · " : "Hours today · ") + (closed ? (lang === "fr" ? "fermé" : lang === "ar" ? "مغلق" : "closed") : timeLabel(today.opens, lang) + "–" + timeLabel(today.closes, lang)); hero.hidden = false; }
        var menu = doc.getElementById("menuHours");
        if (menu) {
          menu.textContent = openText;
          menu.classList.toggle("is-open", !closed && (function () {
            var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
            var get = function (k) { return Number((parts.find(function (p) { return p.type === k; }) || {}).value); };
            var now = get("hour") * 60 + get("minute");
            var start = Number(today.opens.slice(0, 2)) * 60 + Number(today.opens.slice(3));
            var end = Number(today.closes.slice(0, 2)) * 60 + Number(today.closes.slice(3));
            return now >= start && now < end;
          })());
        }
      }
    }

    phoneLinks(profile.phone_e164);

    if (typeof profile.city === "string" && profile.city.trim()) {
      var intro = doc.querySelector(".menu-intro[data-i18n='menuIntro']");
      if (intro) {
        intro.textContent = lang === "fr"
          ? "À emporter à " + profile.city.trim() + ". Prix en CAD, avant taxes."
          : lang === "ar"
            ? "استلام من المطعم في " + profile.city.trim() + ". الأسعار بالدولار الكندي قبل الضريبة."
            : "Pickup in " + profile.city.trim() + ". Prices in CAD, before tax.";
      }
    }

    var addressParts = [profile.street_address, profile.city, profile.postal_code].filter(function (v) {
      return typeof v === "string" && v.trim();
    });
    if (addressParts.length && typeof profile.street_address === "string" && profile.street_address.trim()) {
      var address = addressParts.join(", ");
      var line = doc.getElementById("visitAddress");
      if (line) { line.textContent = address; line.hidden = false; }
      var oldCopy = doc.querySelector("#visit [data-i18n='visitText'], #visit [data-i18n='visitTextOpen']");
      if (oldCopy) oldCopy.hidden = true;
      var card = doc.querySelector(".visit-card[data-show-when='owner-facts']");
      if (card) card.hidden = false;
      var directions = doc.getElementById("visitDirections");
      if (directions) directions.href = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(address);
    }
  }

  function start() {
    var config = root.AZAL_SUPABASE;
    var branch = root.AZAL_MENU_DOC && root.AZAL_MENU_DOC.branch;
    if (!config || typeof config.url !== "string" || !config.url || typeof config.anonKey !== "string" || !config.anonKey) return;
    if (typeof branch !== "string" || !/^[a-z0-9-]{1,64}$/.test(branch)) return;
    if (typeof root.fetch !== "function" || typeof root.AbortController !== "function") return;

    var controller = new root.AbortController();
    var timer = root.setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    root.fetch(config.url.replace(/\/$/, "") + "/rest/v1/rpc/guest_business_profile", {
      method: "POST",
      headers: { apikey: config.anonKey, Authorization: "Bearer " + config.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ p_branch: branch }),
      cache: "no-store",
      signal: controller.signal
    }).then(function (response) {
      if (!response.ok) throw new Error("business profile unavailable");
      return response.json();
    }).then(function (data) {
      if (!data || typeof data !== "object" || Array.isArray(data)) return;
      // Pick only the guest contract. Never copy unknown or Management-only keys to the page.
      var profile = {
        display_name: typeof data.display_name === "string" ? data.display_name : null,
        display_name_fr: typeof data.display_name_fr === "string" ? data.display_name_fr : null,
        street_address: typeof data.street_address === "string" ? data.street_address : null,
        postal_code: typeof data.postal_code === "string" ? data.postal_code : null,
        city: typeof data.city === "string" ? data.city : null,
        phone_e164: typeof data.phone_e164 === "string" ? data.phone_e164 : null,
        tax_label: typeof data.tax_label === "string" ? data.tax_label : null,
        tax_rate: typeof data.tax_rate === "number" && Number.isFinite(data.tax_rate) ? data.tax_rate : null,
        hours: cleanHours(data.hours)
      };
      root.AZAL_BUSINESS_PROFILE = profile;
      render(profile.hours, profile);
    }).catch(function () {
      // Deliberately preserve all existing copy and links on null/error/timeout.
    }).finally(function () {
      root.clearTimeout(timer);
    });

    // The existing language switcher runs on the target first; this bubbling listener
    // reapplies the profile in the newly selected language without changing fallback copy.
    root.document.addEventListener("click", function (event) {
      var target = event.target && event.target.closest && event.target.closest("#languageToggle, [data-lang-quick]");
      if (target && root.AZAL_BUSINESS_PROFILE) render(root.AZAL_BUSINESS_PROFILE.hours, root.AZAL_BUSINESS_PROFILE);
    });
  }

  start();
})(typeof window !== "undefined" ? window : globalThis);
