// AZAL Supabase client configuration (Claude, ACCT; environments added 2026-11-29).
// Two separate Supabase projects: PRODUCTION (the live site) and STAGING (tests, rehearsals, sample data).
// Which one a page talks to is decided by where the page is served from, never by the visitor:
//   - the published site (any host not listed below) -> production;
//   - a local copy (localhost, 127.0.0.1, ::1, or a file:// page) or a listed staging host -> staging.
// While staging is not configured (both null) a local copy stays fully inert, exactly like demo mode:
// no form is shown and no request is sent. A local copy can therefore never write to production.
// Only the URL and the anon (publishable) key go here. Never put a service-role or secret key in this file.
(function (root) {
  var PRODUCTION = {
    url: "https://nrnkhnmlgkjytyryinlj.supabase.co",
    anonKey: "sb_publishable_x6N1FfiEb5kSVvDxwE5Ilw_TJWNEwhv"
  };
  // The staging project azal-staging (owner, 2026-11-29). Public URL and publishable key only.
  var STAGING = {
    url: "https://msvmrwxiatxnldqtxspw.supabase.co",
    anonKey: "sb_publishable_6_VggE_-6rXdkjZg7Q3lnw_S6QHznUM"
  };
  // Hosts that serve a staging preview of the site (for example a future preview deployment). Empty today.
  var STAGING_HOSTS = [];
  var LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1", ""];

  var loc = root.location || {};
  var host = String(loc.hostname || "").toLowerCase();
  var isStaging = loc.protocol === "file:" || LOCAL_HOSTS.indexOf(host) !== -1 || STAGING_HOSTS.indexOf(host) !== -1;
  var chosen = isStaging ? STAGING : PRODUCTION;

  // A staging config that points at the production project is a mistake; fail closed to inert.
  if (isStaging && chosen.url && chosen.url === PRODUCTION.url) chosen = { url: null, anonKey: null };

  root.AZAL_ENV = isStaging ? "staging" : "production";
  root.AZAL_SUPABASE = Object.freeze({ url: chosen.url, anonKey: chosen.anonKey });

  // A small, non-interactive marker so nobody mistakes a staging page for the live site.
  if (isStaging && chosen.url && root.document && root.document.addEventListener) {
    root.document.addEventListener("DOMContentLoaded", function () {
      var d = root.document, tag = d.createElement("div");
      tag.id = "azalEnvTag";
      tag.setAttribute("role", "note");
      tag.textContent = "STAGING · test data only";
      tag.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:2147483647;pointer-events:none;" +
        "padding:4px 8px;border-radius:4px;font:600 11px/1.2 system-ui,sans-serif;letter-spacing:.04em;" +
        "background:#914820;color:#F8F1E7;opacity:.92";
      d.body.appendChild(tag);
    });
  }
})(typeof window !== "undefined" ? window : globalThis);
