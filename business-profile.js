// CONFIG-1b: fetch and validate the branch's public business profile.
// Rendering belongs to script.js so language changes and page refreshes share one source of truth.
(function (root) {
  "use strict";

  var TIMEOUT_MS = 3000;
  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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
      root.AZAL_BUSINESS_PROFILE = {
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
      if (typeof root.AZAL_PROFILE_READY === "function") root.AZAL_PROFILE_READY();
    }).catch(function () {
      // Deliberately preserve all existing copy and links on null/error/timeout.
    }).finally(function () {
      root.clearTimeout(timer);
    });
  }

  start();
})(typeof window !== "undefined" ? window : globalThis);
