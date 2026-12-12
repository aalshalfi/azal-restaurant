/* AZAL accounts (Claude, ACCT). Supabase Auth + PostgREST over plain fetch: no third-party library.
   Inert unless window.AZAL_SUPABASE has both url and anonKey. Tokens live in localStorage under one key,
   the same place the official client keeps them; nothing else about the visitor is stored. */
(function (root) {
  "use strict";
  // Inside the kitchen tablet app the sign-in page shows the sign-in form only (owner, 2026-12-07: kitchen only).
  try { if (root && root.AzalPrintBridge && root.document) root.document.documentElement.classList.add("is-kitchen-app"); } catch (_) { /* not a browser */ }
  const KEY = "azal-auth-v1";

  function createAuth(opts) {
    const cfg = opts.config || {};
    const fetchFn = opts.fetch;
    const store = opts.storage;
    const now = opts.now || (() => Date.now());
    const enabled = Boolean(cfg.url && cfg.anonKey && fetchFn);
    const base = enabled ? String(cfg.url).replace(/\/+$/, "") : "";

    const read = () => { try { return JSON.parse(store.getItem(KEY) || "null"); } catch { return null; } };
    const write = (s) => { try { s ? store.setItem(KEY, JSON.stringify(s)) : store.removeItem(KEY); } catch {} };
    const LINK_TYPES = ["signup", "recovery", "email", "magiclink", "invite", "email_change"]; // GoTrue /verify types
    const toSession = (d) => d && d.access_token ? {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: now() + Math.max(0, Number(d.expires_in || 3600) - 60) * 1000,
      user: d.user ? { id: d.user.id, email: d.user.email } : null
    } : null;

    async function call(path, { method = "GET", body, token, prefer } = {}) {
      const headers = { apikey: cfg.anonKey, "Content-Type": "application/json" };
      if (token) headers.Authorization = "Bearer " + token;
      if (prefer) headers.Prefer = prefer;
      let res;
      try { res = await fetchFn(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
      catch { const e = new Error("network"); e.code = "network"; throw e; }
      let data = null;
      try { data = await res.json(); } catch {}
      if (!res.ok) {
        const msg = String((data && (data.error_description || data.msg || data.message || data.error)) || "");
        const e = new Error(msg || "error");
        e.status = res.status;
        e.code = /invalid login|invalid_grant|invalid credentials/i.test(msg) ? "invalid_credentials"
          : /not confirmed/i.test(msg) ? "email_not_confirmed"
          : /already registered|already exists/i.test(msg) ? "already_registered"
          : /signups? not allowed|signup.*disabled/i.test(msg) ? "signups_closed"
          : /password/i.test(msg) && /(short|weak|least|character)/i.test(msg) ? "weak_password"
          : /^(invalid_name|invalid_phone|signed_out|no_profile)$/.test(msg) ? msg   // our own RPC codes, passed through
          : /expired|invalid.*(token|otp)|otp.*invalid/i.test(msg) ? "code_invalid"
          : res.status === 429 || /only request this after|rate limit/i.test(msg) ? "rate_limited" : "error";
        throw e;
      }
      return data;
    }

    // Staying signed in (owner, 2026-12-07: the kitchen tablet must not ask for the password every time).
    // Only the server saying the refresh token is no good signs out. A network failure, a server error or a
    // rate limit (Wi-Fi not back yet after the tablet wakes) keeps the stored session and throws, so the next
    // try refreshes it. Concurrent callers share one refresh, so one rotation is never raced by another.
    let refreshing = null;
    async function session() {
      if (!enabled) return null;
      const s = read();
      if (!s) return null;
      if (s.expires_at > now()) return s;
      if (refreshing) return refreshing;
      refreshing = (async () => {
        try {
          const fresh = toSession(await call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh_token } }));
          write(fresh);
          return fresh;
        } catch (e) {
          const transient = e && (e.code === "network" || e.code === "rate_limited" || Number(e.status) >= 500);
          if (transient) throw Object.assign(new Error("network"), { code: "network" });
          write(null); return null;
        }
      })();
      try { return await refreshing; } finally { refreshing = null; }
    }

    return {
      enabled,
      async signIn(email, password) {
        if (!enabled) throw Object.assign(new Error("disabled"), { code: "disabled" });
        const s = toSession(await call("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } }));
        write(s);
        return s;
      },
      // F-OWN-2: name + mobile travel as user metadata; the server (0008 handle_new_user) cleans and stores them.
      async signUp(email, password, meta) {
        if (!enabled) throw Object.assign(new Error("disabled"), { code: "disabled" });
        const body = { email, password };
        if (meta && (meta.name || meta.phone)) body.data = { display_name: meta.name || null, phone: meta.phone || null };
        const d = await call("/auth/v1/signup", { method: "POST", body });
        const s = toSession(d);
        if (s) { write(s); return { session: s, confirm: false }; }
        return { session: null, confirm: true };
      },
      // Email one-time code (primary sign-in, lead ruling): one flow for new and returning members.
      async requestCode(email, redirectTo) {
        if (!enabled) throw Object.assign(new Error("disabled"), { code: "disabled" });
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "").trim())) throw Object.assign(new Error("invalid_email"), { code: "invalid_email" }); // nothing sent
        // redirect_to: the default Supabase email carries a sign-in LINK (no code) until custom SMTP lets us edit it;
        // the link returns here and adoptLink() finishes sign-in. With {{ .Token }} in the template, the code works too.
        // Lead decision 14:47: the link signs in EXISTING members only; accounts are created only by the join form
        // (name + email + mobile + password). An unknown email gets the same neutral answer as a known one, so the
        // page never reveals whether an account exists. Rate limits and network errors still surface.
        try {
          await call("/auth/v1/otp" + (redirectTo ? "?redirect_to=" + encodeURIComponent(redirectTo) : ""), { method: "POST", body: { email, create_user: false } });
        } catch (e) {
          if (e.code === "signups_closed" || /user not found|signups? not allowed|otp_disabled/i.test(String(e.message || ""))) return true;
          throw e;
        }
        return true;
      },
      // Forgot password (owner, 2026-12-01; concept docs/design-concepts/2026-12-01-password-reset-mobile.png): Supabase
      // emails a recovery link that returns to redirectTo with "#access_token=…&type=recovery". The answer is the same
      // whether or not the email has an account, so the page never reveals which emails are members.
      async requestReset(email, redirectTo) {
        if (!enabled) throw Object.assign(new Error("disabled"), { code: "disabled" });
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "").trim())) throw Object.assign(new Error("invalid_email"), { code: "invalid_email" });
        try {
          await call("/auth/v1/recover" + (redirectTo ? "?redirect_to=" + encodeURIComponent(redirectTo) : ""), { method: "POST", body: { email } });
        } catch (e) {
          if (/user not found/i.test(String(e.message || ""))) return true;
          throw e;
        }
        return true;
      },
      // The new password, set with the recovery link's session (PUT /auth/v1/user).
      async updatePassword(password) {
        const s = await session();
        if (!s) throw Object.assign(new Error("signed_out"), { code: "signed_out" });
        await call("/auth/v1/user", { method: "PUT", token: s.access_token, body: { password } });
        return true;
      },
      async verifyCode(email, token) {
        if (!enabled) throw Object.assign(new Error("disabled"), { code: "disabled" });
        const s = toSession(await call("/auth/v1/verify", { method: "POST", body: { type: "email", email, token } }));
        if (!s) throw Object.assign(new Error("no session"), { code: "code_invalid" });
        write(s);
        return s;
      },
      // Return from the emailed link: "#access_token=…&refresh_token=…&expires_in=…" (or "#error=…").
      // Our own account emails (#70, supabase/templates) link to our domain instead: "#token_hash=…&type=signup|recovery".
      // The hash is exchanged here for a session (POST /auth/v1/verify), so the link in the email never names Supabase.
      async adoptLink(hash) {
        if (!enabled) return null;
        const p = new URLSearchParams(String(hash || "").replace(/^#/, ""));
        if (p.get("error") || p.get("error_code")) return { error: "link_invalid" };
        const th = p.get("token_hash"), type = p.get("type");
        if (th) {
          if (!/^[A-Za-z0-9_-]{8,128}$/.test(th) || !LINK_TYPES.includes(type)) return { error: "link_invalid" };
          let s = null;
          try { s = toSession(await call("/auth/v1/verify", { method: "POST", body: { type, token_hash: th } })); } catch { return { error: "link_invalid" }; }
          if (!s) return { error: "link_invalid" };
          write(s);
          return { session: s, recovery: type === "recovery" };
        }
        const at = p.get("access_token"), rt = p.get("refresh_token");
        if (!at || !rt) return null;
        let user = null;
        try { user = await call("/auth/v1/user", { token: at }); } catch { return { error: "link_invalid" }; }
        const s = toSession({ access_token: at, refresh_token: rt, expires_in: p.get("expires_in"), user });
        write(s);
        return { session: s, recovery: p.get("type") === "recovery" };
      },
      // Guest points (0004): move pending claims for this verified email into the ledger.
      // { added: N, failed: false } on success (N may be 0); { added: 0, failed: true } when the call fails, so the UI can say so.
      async claimGuestPoints() {
        const s = await session();
        if (!s) return { added: 0, failed: false };
        try {
          const r = await call("/rest/v1/rpc/claim_guest_points", { method: "POST", token: s.access_token, body: {} });
          return { added: Number((r && r.points_added) || 0), failed: false };
        } catch { return { added: 0, failed: true }; }
      },
      // F-OWN-8: the member edits their own name and mobile (0008 update_my_profile validates server-side).
      async updateProfile(name, phone) {
        const s = await session();
        if (!s) throw Object.assign(new Error("signed_out"), { code: "signed_out" });
        return call("/rest/v1/rpc/update_my_profile", { method: "POST", token: s.access_token, body: { p_name: name, p_phone: phone || null } });
      },
      // Email change: Supabase Auth sends a confirmation to the new address; nothing changes until it is opened.
      async changeEmail(email, redirectTo) {
        const s = await session();
        if (!s) throw Object.assign(new Error("signed_out"), { code: "signed_out" });
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "").trim())) throw Object.assign(new Error("invalid_email"), { code: "invalid_email" });
        await call("/auth/v1/user" + (redirectTo ? "?redirect_to=" + encodeURIComponent(redirectTo) : ""), { method: "PUT", token: s.access_token, body: { email: String(email).trim() } });
        return true;
      },
      // 0032: the member's own offers consent (CASL). Only this RPC changes it, and the server records each change.
      async setOffers(email, sms, source) {
        const s = await session();
        if (!s) throw Object.assign(new Error("signed_out"), { code: "signed_out" });
        return call("/rest/v1/rpc/azal_set_offers", { method: "POST", token: s.access_token, body: { p_email: email == null ? null : Boolean(email), p_sms: sms == null ? null : Boolean(sms), p_source: source || "profile" } });
      },
      // { scope: "local" } signs out this device only (the kitchen tablet); the default keeps the old behaviour.
      async signOut(opts) {
        const s = read();
        write(null);
        const local = opts && opts.scope === "local";
        if (enabled && s) { try { await call("/auth/v1/logout" + (local ? "?scope=local" : ""), { method: "POST", token: s.access_token }); } catch {} }
      },
      session,
      async state() {
        if (!enabled) return { status: "inert" };
        let s = null;
        try { s = await session(); } catch { /* offline: shown signed out for now, the stored session is kept */ }
        if (!s) return { status: "signed_out" };
        const uid = s.user && s.user.id;
        const q = (p) => call(p, { token: s.access_token });
        let profile = null, membership = null, rows = [];
        try {
          [profile, membership, rows] = await Promise.all([
            // select=* so the 0008 phone column comes along once it exists, and nothing breaks before.
            // B4: explicit columns; one fallback for a server without 0008 (no phone column -> 400).
            // T-23: member_number (0013) first; each 400 steps down one migration, so the page works before the apply.
            // 0032 offers consent first; a server without it answers 400 and the next step down is the 0013 row.
            q("/rest/v1/profiles?select=id,display_name,phone,member_number,created_at,offers_email,offers_sms&id=eq." + encodeURIComponent(uid))
              .catch((e) => { if (e.status === 400) return q("/rest/v1/profiles?select=id,display_name,phone,member_number,created_at&id=eq." + encodeURIComponent(uid)); throw e; })
              .catch((e) => { if (e.status === 400) return q("/rest/v1/profiles?select=id,display_name,phone&id=eq." + encodeURIComponent(uid)); throw e; })
              .catch((e) => { if (e.status === 400) return q("/rest/v1/profiles?select=id,display_name&id=eq." + encodeURIComponent(uid)); throw e; }).then((r) => r[0] || null),
            q("/rest/v1/memberships?select=status,joined_at&user_id=eq." + encodeURIComponent(uid)).then((r) => r[0] || null),
            q("/rest/v1/points_ledger?select=delta_points&user_id=eq." + encodeURIComponent(uid))
          ]);
        } catch (e) {
          if (e.status === 401) { write(null); return { status: "signed_out" }; }
          return { status: "error", email: s.user && s.user.email };
        }
        if (!profile) return { status: "no_profile", email: s.user && s.user.email };
        const points = (rows || []).reduce((a, r) => a + Number(r.delta_points || 0), 0);
        return { status: "signed_in", email: s.user && s.user.email, name: profile.display_name || null, phone: profile.phone || null, hasPhoneField: "phone" in profile, memberSince: profile.created_at || null, memberNumber: Number.isSafeInteger(Number(profile.member_number)) && Number(profile.member_number) >= 10001 ? Number(profile.member_number) : null, membership: membership ? membership.status : null, points,
          hasOffers: "offers_email" in profile, offersEmail: profile.offers_email === true, offersSms: profile.offers_sms === true };
      }
    };
  }

  // Same mobile rule as reservations and 0008 azal_phone(): 10 digits -> +1, 11 starting with 1 -> +, or + and 10-15 digits.
  // Only ASCII digits, spaces, dots, dashes, brackets and ONE leading "+" are accepted (ChatGPT #60 review): letters,
  // a second "+", or non-ASCII digits make the number invalid rather than being silently dropped.
  function normalizePhone(raw) {
    const s = String(raw || "");
    if (!/^\s*\+?[0-9 ().-]+$/.test(s)) return null;
    const d = s.replace(/[^0-9]/g, "");
    if (/^\d{10}$/.test(d)) return "+1" + d;
    if (/^1\d{10}$/.test(d)) return "+" + d;
    if (/^\s*\+/.test(s) && /^[1-9]\d{9,14}$/.test(d)) return "+" + d;
    return null;
  }
  // F-OWN-2: what a new member must give. Returns the first problem field, or null.
  function signUpProblem({ name, email, phone, password }) {
    const n = String(name || "").trim();
    if (!n || n.length > 80) return "name";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "").trim())) return "email";
    if (!normalizePhone(phone)) return "phone";
    if (String(password || "").length < 8) return "password";
    return null;
  }
  // T-23 step 3: Code 39 for the membership number (digits only). Each character is 9 elements, bar/space
  // alternating from a bar; "1" = wide. Start/stop "*". Returns [{ bar, wide }] including the narrow gaps between characters.
  const C39 = { "0": "000110100", "1": "100100001", "2": "001100001", "3": "101100000", "4": "000110001", "5": "100110000",
    "6": "001110000", "7": "000100101", "8": "100100100", "9": "001100100", "*": "010010100" };
  function code39(digits) {
    const txt = String(digits);
    if (!/^\d{1,20}$/.test(txt)) return null;
    const out = [];
    ("*" + txt + "*").split("").forEach((ch, i, all) => {
      C39[ch].split("").forEach((w, k) => out.push({ bar: k % 2 === 0, wide: w === "1" }));
      if (i < all.length - 1) out.push({ bar: false, wide: false });
    });
    return out;
  }
  function code39Svg(digits, label) {
    const els = code39(digits); if (!els) return "";
    const N = 2, W = 5, Q = 20, H = 54; let x = Q, rects = "";
    for (const e of els) { const w = e.wide ? W : N; if (e.bar) rects += `<rect x="${x}" y="0" width="${w}" height="${H}"/>`; x += w; }
    const tot = x + Q;
    return `<svg class="mcard-barcode" viewBox="0 0 ${tot} ${H}" preserveAspectRatio="none" role="img" aria-label="${String(label).replace(/[&<>"]/g, "")}" shape-rendering="crispEdges" fill="#42220E">${rects}</svg>`;
  }
  const api = { createAuth, KEY, normalizePhone, signUpProblem, code39, code39Svg };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  /* ---------- browser wiring ---------- */
  const auth = createAuth({ config: root.AZAL_SUPABASE || {}, fetch: root.fetch && root.fetch.bind(root), storage: root.localStorage });
  root.AZALAuth = auth;
  if (!auth.enabled) return; // inert: the static "opens soon" page stays exactly as shipped
  document.querySelectorAll(".member-banner .demo-label").forEach((el) => { el.hidden = true; });

  const tr = (k) => (typeof t === "function" ? t(k) : k); // t() is script.js's global translator
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtPoints = (n) => new Intl.NumberFormat(document.documentElement.lang === "fr" ? "fr-CA" : "en-CA").format(n);
  // F-OWN-1 (owner): a password is the main way in; the email link stays one tap away.
  let resetSentTo = "", pwSaved = false;
  let last = null, mode = "signin", codeSentTo = "", message = "", lastSentAt = 0, editing = false, detailMsg = "";
  // T-02: a guest arriving from their order confirmation ("Join & collect these points") lands on the join form with
  // that order's email filled in and locked, so the order's pending points attach to the account they create.
  let joinEmail = "";

  function errorKey(e) {
    return { invalid_credentials: "authErrCredentials", email_not_confirmed: "authErrConfirm", already_registered: "authErrExists",
      signups_closed: "authErrClosed", weak_password: "authErrWeak", rate_limited: "authErrRate", network: "authErrNetwork",
      code_invalid: "authErrCode", invalid_name: "authErrName", invalid_phone: "authErrPhone", invalid_email: "authErrInvalidEmail" }[e && e.code] || "authErrGeneric";
  }

  function headerState(st) {
    document.querySelectorAll('.nav a[data-i18n="navMajlis"]').forEach((a) => {
      a.textContent = st && st.status === "signed_in" ? tr("navMajlisMine") : tr("navMajlis");
    });
  }

  // F-OWN-8: the member sees and edits their own name, mobile and email. Editing shows only when the server has
  // 0008 (the profile row carries a phone field); otherwise the details are shown read-only, with no dead button.
  function detailsBlock(st) {
    const v = (x) => (x ? esc(x) : `<span class="auth-unset">${esc(tr("authNotSet"))}</span>`);
    if (!editing) {
      return `<div class="auth-details"><h3 class="auth-details-title">${esc(tr("authDetails"))}</h3>` +
        `<dl class="auth-dl"><div><dt>${esc(tr("authName"))}</dt><dd>${v(st.name)}</dd></div>` +
        `<div><dt>${esc(tr("authPhone"))}</dt><dd dir="ltr">${v(st.phone)}</dd></div>` +
        `<div><dt>${esc(tr("authEmailLabel"))}</dt><dd dir="ltr">${v(st.email)}</dd></div></dl>` +
        (detailMsg ? `<p class="auth-message" role="status">${esc(detailMsg)}</p>` : "") +
        (st.hasPhoneField ? `<button class="text-link dark-link auth-switch" type="button" id="authEditDetails">${esc(tr("authEdit"))}</button>` : "") + `</div>`;
    }
    return `<form class="auth-form auth-details" id="authDetailsForm" novalidate><h3 class="auth-details-title">${esc(tr("authDetails"))}</h3>` +
      `<label for="pfName">${esc(tr("authName"))}</label><input id="pfName" name="name" autocomplete="name" maxlength="80" required value="${esc(st.name || "")}">` +
      `<label for="pfPhone">${esc(tr("authPhone"))}</label><input id="pfPhone" name="phone" type="tel" dir="ltr" autocomplete="tel" maxlength="24" value="${esc(st.phone || "")}">` +
      `<label for="pfEmail">${esc(tr("authEmailLabel"))}</label><input id="pfEmail" name="email" type="email" dir="ltr" autocomplete="email" maxlength="254" required value="${esc(st.email || "")}">` +
      `<p class="auth-message" id="pfMessage" role="status" aria-live="polite">${esc(detailMsg)}</p>` +
      `<div class="auth-links"><button class="button button-gold" type="submit" id="pfSave">${esc(tr("authSave"))}</button>` +
      `<button class="text-link dark-link auth-switch" type="button" id="authCancelDetails">${esc(tr("authCancel"))}</button></div></form>`;
  }

  // T-23 step 3 (owner 20:20, "بشكل انيق"): the membership card (number, since, barcode) now lives behind the profile
  // icon (panelCard below); the Majlis page carries the name, number and founder mark in its greeting line.
  // The points card (concept: brown, the balance large, the qahwa cups, how to use them). member-history.js fills
  // #mjCups and, behind "Details", #mjLedger. Ids kept from the earlier card so the quiet refresh patches in place.
  function pointsCard(st) {
    return `<section class="mj-points" aria-label="${esc(tr("memberPointsLabel"))}">` +
      (st.worthCents > 0 ? `<p class="mj-worth" id="mjWorth">${esc(tr("mjWorth").replace("{amount}", fmtMoney(st.worthCents)))}</p>` : "") +
      `<div class="mj-pts-row" id="authCardPoints"><strong aria-live="polite">${fmtPoints(st.points || 0)}</strong> <span>${esc(tr("memberPointsLabel"))}</span></div>` +
      `<div class="mj-cups" id="mjCups"></div>` +
      `<p class="mj-use">${esc(tr("mjUsePoints"))} <button type="button" class="mj-more" id="mjPtsToggle" aria-expanded="false" aria-controls="mjLedger" hidden>${esc(tr("mjDetails"))}</button></p>` +
      `<p class="mcard-next" id="authCardNext"${nextText(st) ? "" : " hidden"}>${esc(nextText(st))}</p>` +
      `<div class="mj-ledger" id="mjLedger" hidden></div>` +
      (showFounderNote(st) ? `<p class="auth-founder-note mj-founder-note" id="authFounderNote">${esc(tr("authFounderNote"))}</p>` : "") + `</section>`;
  }
  // Behind the profile icon: the membership card, compact (number, since, barcode for the counter).
  function panelCard(st) {
    if (!st.memberNumber) return "";
    const l = document.documentElement.lang;
    let since = "";
    try { if (st.memberSince) since = new Intl.DateTimeFormat(l === "fr" ? "fr-CA" : l === "ar" ? "ar-CA-u-nu-latn" : "en-CA", { month: "long", year: "numeric", timeZone: "America/Toronto" }).format(new Date(st.memberSince)); } catch {}
    return `<figure class="mcard mcard-panel" aria-label="${esc(tr("mcardPanel"))}">` +
      `<img class="mcard-mark" src="assets/azal-symbol.svg" alt="" aria-hidden="true">` +
      `<div class="mcard-kicker">${esc(tr("mcardPanel"))}</div>` +
      `<div class="mcard-meta"><div><span>${esc(tr("authMemberNo"))}</span> <strong><bdi dir="ltr">${st.memberNumber}</bdi></strong></div>` +
      (since ? `<div id="authMemberSince"><span>${esc(tr("authMemberSince"))}</span> <strong>${esc(since)}</strong></div>` : "") + `</div>` +
      `<div class="mcard-code">${code39Svg(st.memberNumber, tr("authBarcode").replace("{number}", st.memberNumber))}<div class="mcard-digits" dir="ltr">${st.memberNumber}</div></div></figure>`;
  }
  // 0032: the two offers switches (CASL). Shown only when the server has the columns; off until the member turns
  // one on. A text needs a mobile number, so that switch waits for one.
  let offersMsg = "";
  function offersBlock(st) {
    if (!st.hasOffers) return "";
    const sw = (id, on, title, sub, disabled) => `<label class="pf-switch" for="${id}"><span><b>${esc(tr(title))}</b><small>${esc(tr(sub))}</small></span>` +
      `<input type="checkbox" role="switch" id="${id}"${on ? " checked" : ""}${disabled ? " disabled" : ""}></label>`;
    return `<div class="pf-offers" role="group" aria-labelledby="pfOffersTitle"><h3 class="auth-details-title" id="pfOffersTitle">${esc(tr("offersTitle"))}</h3>` +
      sw("pfOffersEmail", st.offersEmail, "offersEmail", "offersEmailSub", false) +
      sw("pfOffersSms", st.offersSms, "offersSms", "offersSmsSub", !st.phone && !st.offersSms) +
      (!st.phone && !st.offersSms ? `<p class="auth-note">${esc(tr("offersNoPhone"))}</p>` : "") +
      `<p class="auth-message" id="pfOffersMsg" role="status" aria-live="polite">${esc(offersMsg)}</p>` +
      `<p class="auth-note">${esc(tr("offersNote"))}</p></div>`;
  }
  const isFounder = (st) => Number.isSafeInteger(st && st.memberNumber) && st.memberNumber >= 10001 && st.memberNumber <= 10100;
  // Owner decision 2026-12-06: the founders' +30% points promise (authFounderNote) stays hidden until its points
  // system is built (plan phase 2). The EN/FR/AR wording stays in script.js; flip this to true only when the bonus
  // is really credited. The "Founding member" mark itself promises nothing and still shows.
  const FOUNDER_BONUS_SHOWN = false;
  const showFounderNote = (st) => FOUNDER_BONUS_SHOWN && isFounder(st);

  // V-1: the next reward, from checkout's own redeemView rule applied to THIS balance (st.points, the one source).
  // Stored as numbers, formatted at paint time, so a language switch re-words it.
  const fmtMoney = (c) => { const l = document.documentElement.lang; const s = new Intl.NumberFormat(l === "fr" ? "fr-CA" : l === "ar" ? "ar-CA-u-nu-latn" : "en-CA", { style: "currency", currency: "CAD" }).format(c / 100); const t = s.replace(/ /g, "\u00a0"); return l === "ar" ? "\u2066" + t.replace(/\u200f/g, "") + "\u2069" : t; }; // the amount never splits
  const nextText = (st) => st && st.nextMore > 0 && st.nextCents > 0 ? tr("authCardNext").replace("{points}", fmtPoints(st.nextMore)).replace("{amount}", fmtMoney(st.nextCents)) : "";
  async function withNext(st) {
    if (!st || st.status !== "signed_in") return st;
    try {
      const co = root.AZALCheckout, rv = root.AZALRedeemView;
      if (co && co.options && rv) {
        const opts = await co.options();
        const v = rv(Object.assign({}, opts, { balance: Number(st.points) || 0 }), Number.MAX_SAFE_INTEGER);
        if (v && v.any && v.next && v.next.points > (Number(st.points) || 0)) { st.nextMore = v.next.points - (Number(st.points) || 0); st.nextCents = v.next.cents; }
        // Desktop concept: what the balance takes off an order today, by the same rule checkout uses (capped as there).
        if (v && Array.isArray(v.usable) && v.usable.length) st.worthCents = v.usable[v.usable.length - 1].cents;
      }
    } catch {} // no rewards info: the balance still shows, the next line stays hidden
    return st;
  }

  // F-OWN-25 (owner): "Your details" and Sign out live behind the header's profile icon, on every page. For a signed-in
  // member the icon opens this panel in place (no navigation, per F-OWN-21); for a visitor it stays the Majlis link.
  const signedIn = (st) => Boolean(st && (st.status === "signed_in" || st.status === "no_profile" || st.status === "error"));
  const icons = () => [...document.querySelectorAll(".majlis-quick")];
  const panel = document.createElement("div");
  panel.className = "profile-panel"; panel.id = "profilePanel"; panel.hidden = true; panel.tabIndex = -1;
  panel.setAttribute("role", "dialog");
  document.body.append(panel);
  let panelFrom = null;
  function renderProfile(st) {
    const on = signedIn(st);
    icons().forEach((a) => { if (on) { a.setAttribute("aria-haspopup", "dialog"); a.setAttribute("aria-controls", "profilePanel"); a.setAttribute("aria-expanded", String(!panel.hidden)); } else { a.removeAttribute("aria-haspopup"); a.removeAttribute("aria-controls"); a.removeAttribute("aria-expanded"); } });
    if (!on) { closeProfile(false); panel.replaceChildren(); return; }
    panel.setAttribute("aria-label", tr("authDetails"));
    const onMember = Boolean(document.querySelector(".member-card"));
    panel.innerHTML = (docked ? "" : `<button class="profile-close" type="button" id="profileClose" aria-label="${esc(tr("ariaClose"))}">×</button>`) +
      (st.status === "signed_in" ? detailsBlock(st) + (editing ? "" : offersBlock(st) + panelCard(st)) : `<p class="auth-hello">${esc(st.email || "")}</p>`) +
      (onMember ? "" : `<a class="text-link dark-link profile-majlis" href="member.html">${esc(tr("navMajlisMine"))}</a>`) +
      `<div class="member-actions"><button class="button member-join" type="button" id="authSignOut">${esc(tr("authSignOut"))}</button></div>`;
    if (editing && !panel.hidden) document.getElementById("pfName")?.focus();
  }
  function placePanel(from) {
    const r = from && from.getBoundingClientRect();
    panel.style.top = Math.round(r ? r.bottom + 8 : 64) + "px";
  }
  function openProfile(from) {
    panelFrom = from || null; placePanel(from); panel.hidden = false; renderProfile(last);
    (document.getElementById("pfName") && editing ? document.getElementById("pfName") : panel).focus();
  }
  function closeProfile(restore) {
    if (panel.hidden || docked) return;
    panel.hidden = true; editing = false; detailMsg = "";
    icons().forEach((a) => a.setAttribute("aria-expanded", "false"));
    if (restore !== false && panelFrom) panelFrom.focus();
  }
  document.addEventListener("click", (e) => {
    const icon = e.target && e.target.closest && e.target.closest(".majlis-quick");
    if (icon && signedIn(last) && docked) { e.preventDefault(); panel.scrollIntoView({ block: "nearest" }); panel.focus({ preventScroll: true }); return; }
    if (icon && signedIn(last)) { e.preventDefault(); panel.hidden ? openProfile(icon) : closeProfile(); return; }
    if (e.target && e.target.id === "profileClose") { closeProfile(); return; }
    // a tap outside closes it, unless the member is in the middle of editing
    if (!panel.hidden && !editing && !panel.contains(e.target) && !icon) closeProfile(false);
  }, true);
  panel.addEventListener("change", async (e) => {
    const box = e.target;
    if (!box || (box.id !== "pfOffersEmail" && box.id !== "pfOffersSms") || !last || last.status !== "signed_in") return;
    const email = box.id === "pfOffersEmail", on = box.checked, who = last.email;
    box.disabled = true; offersMsg = "";
    try {
      const r = await auth.setOffers(email ? on : null, email ? null : on, "profile");
      if (!last || last.email !== who) return;
      if (r && typeof r === "object") { last.offersEmail = r.offers_email === true; last.offersSms = r.offers_sms === true; }
    } catch { if (!last || last.email !== who) return; offersMsg = tr("offersFailed"); }
    renderProfile(last);
    document.getElementById(box.id)?.focus();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) { e.preventDefault(); closeProfile(); } });
  root.addEventListener("resize", () => { if (!panel.hidden) placePanel(panelFrom); });

  // Desktop concept (docs/design-concepts/2026-11-30-desktop-member.png): on the Majlis page, from 1000 px, the
  // details, offers and membership card stay open in the page's right column instead of a panel over the page.
  const wide = root.matchMedia ? root.matchMedia("(min-width:1000px)") : { matches: false };
  let docked = false;
  function dock() {
    const host = document.getElementById("mjSide");
    const want = Boolean(host && wide.matches && last && last.status === "signed_in");
    if (want) {
      if (panel.parentNode !== host) host.append(panel);
      if (!docked) { docked = true; editing = false; }
      panel.classList.add("is-docked"); panel.setAttribute("role", "region"); panel.style.top = ""; panel.hidden = false;
      renderProfile(last);
    } else if (docked) {
      docked = false; panel.classList.remove("is-docked"); panel.setAttribute("role", "dialog"); panel.hidden = true; document.body.append(panel);
      renderProfile(last);
    }
  }
  if (wide.addEventListener) wide.addEventListener("change", () => dock());
  function renderCard(st) {
    renderProfile(st); dock();
    try { document.dispatchEvent(new CustomEvent("azal:auth", { detail: { status: st && st.status } })); } catch {} // member-history.js listens
    const card = document.querySelector(".member-card");
    if (!card) return;
    // T-23 step 2 / F-OWN-17 (owner, twice): a signed-in member never sees the join pitch; visitors keep it.
    const banner = document.querySelector(".member-banner");
    if (banner) banner.hidden = st.status === "signed_in" || st.status === "no_profile" || st.status === "error";
    if (mode === "newpass" && st.status === "signed_out") { mode = "reset"; resetSentTo = ""; message = tr("authResetInvalid"); }
    if (mode === "newpass") {
      // The recovery link signed the member in for this one step: choose a new password, then the Majlis opens.
      if (banner) banner.hidden = true;
      document.body.classList.remove("mj");
      card.innerHTML =
        `<div class="section-kicker">${tr("memberCardKicker")}</div>` +
        `<h2 class="auth-title">${tr("authNewTitle")}</h2><p class="auth-lead">${tr("authNewIntro")}</p>` +
        `<form class="auth-form" id="authNewPass" novalidate>` +
        `<label for="authNewPw">${tr("authNewPassword")}</label><input id="authNewPw" name="password" type="password" autocomplete="new-password" minlength="8" required>` +
        `<label for="authNewPw2">${tr("authNewPassword2")}</label><input id="authNewPw2" name="password2" type="password" autocomplete="new-password" minlength="8" required>` +
        `<p class="auth-message" id="authMessage" role="status" aria-live="polite">${esc(message)}</p>` +
        `<button class="button button-gold" type="submit" id="authSubmit">${tr("authNewSave")}</button></form>` +
        `<p class="auth-note">${tr("authPrivacy")}</p>`;
      return;
    }
    document.body.classList.toggle("mj", st.status === "signed_in");
    if (st.status === "signed_in" || st.status === "no_profile" || st.status === "error") {
      const pending = st.status !== "signed_in";
      // Majlis page, concept approved 2026-11-30 18:21 Toronto (docs/design-concepts/2026-11-30-member-v2-*.png):
      // one short column with no tabs. A greeting line with the number, the order on its way (member-history.js
      // fills #mjLive, and only when there is one), the points card, then the orders. The membership card with its
      // barcode moved behind the profile icon.
      const hi = tr("mjHi").split("{name}");
      card.innerHTML =
        (pwSaved ? `<p class="auth-claimed" role="status" id="authPwSaved">${esc(tr("authNewSaved"))}</p>` : "") +
        `<p class="auth-hello mj-hi">${esc(hi[0] || "")}<b>${esc(st.name || st.email || "")}</b>${esc(hi[1] || "")}` +
        (st.memberNumber ? `<span class="mj-sep" aria-hidden="true"> · </span><span id="authMemberNo">${esc(tr("authMemberNo"))} <bdi dir="ltr">${st.memberNumber}</bdi></span>` : "") +
        (isFounder(st) ? `<span class="mj-sep" aria-hidden="true"> · </span><span class="mj-founder" id="authFounderMark">${esc(tr("authFounder"))}</span>` : "") + `</p>` +
        `<div class="mj-live" id="mjLive" hidden></div>` +
        `<div class="mj-side" id="mjSide">${pending ? "" : pointsCard(st)}</div>` +
        (pending || st.membership !== "active" ? `<div class="member-stats"><div class="member-stat"><span>${tr("memberStatusLabel")}</span><strong>${pending ? tr("authSettingUp") : tr("authMemberNone")}</strong></div></div>` : "") +
        (st.claimed ? `<p class="auth-claimed" role="status">${esc(tr("authClaimed").replace("{points}", fmtPoints(st.claimed)))}</p>` : "") +
        (st.claimFailed ? `<p class="auth-claimed auth-claim-failed" role="alert">${esc(tr("authClaimFailed"))} <button type="button" class="text-link dark-link" id="authClaimRetry">${esc(tr("authClaimRetry"))}</button></p>` : "") +
        (pending && showFounderNote(st) ? `<p class="auth-founder-note" id="authFounderNote">${esc(tr("authFounderNote"))}</p>` : "");
      try { document.dispatchEvent(new CustomEvent("azal:card-painted")); } catch {} // member-history.js re-attaches its parts
      dock();
      return;
    }
    if (mode === "reset") {
      card.innerHTML =
        `<div class="section-kicker">${tr("authResetKicker")}</div>` +
        `<h2 class="auth-title">${tr("authResetTitle")}</h2>` +
        (resetSentTo
          ? `<p class="auth-sent" role="status">${esc(tr("authResetSent").replace("{email}", resetSentTo))}</p>`
          : `<p class="auth-lead">${tr("authResetIntro")}</p>` +
            `<form class="auth-form" id="authResetRequest" novalidate>` +
            `<label for="authEmail">${tr("authEmail")}</label><input id="authEmail" name="email" type="email" autocomplete="email" required>` +
            `<p class="auth-message" id="authMessage" role="status" aria-live="polite">${esc(message)}</p>` +
            `<button class="button button-gold" type="submit" id="authSubmit">${tr("authResetSend")}</button></form>`) +
        `<div class="auth-links"><button class="text-link dark-link auth-switch" type="button" id="authUsePassword">${tr("authBackSignIn")}</button></div>` +
        `<p class="auth-note">${tr("authPrivacy")}</p>`;
      return;
    }
    if (mode === "code") {
      const step2 = Boolean(codeSentTo);
      // ChatGPT #30 review (lead-confirmed): the default Supabase email carries a sign-in LINK only. The code box is shown
      // only once the email template carries {{ .Token }} and the config says so (AZAL_SUPABASE.emailCode === true);
      // until then the copy is link-first and promises no code.
      const codeEntry = Boolean(root.AZAL_SUPABASE && root.AZAL_SUPABASE.emailCode === true);
      card.innerHTML =
        `<div class="section-kicker">${tr("memberCardKicker")}</div>` +
        `<h2 class="auth-title">${tr("authCodeTitle")}</h2>` +
        (step2 && !codeEntry
          ? `<p class="auth-sent" role="status">${esc(tr("authLinkSent").replace("{email}", codeSentTo))}</p>` +
            `<p class="auth-message" id="authMessage" role="status" aria-live="polite">${esc(message)}</p>` +
            `<div class="auth-links"><button class="text-link dark-link auth-switch" type="button" id="authResend">${tr("authCodeResend")}</button>` +
            `<button class="text-link dark-link auth-switch" type="button" id="authChangeEmail">${tr("authCodeChange")}</button></div>`
          : step2
          ? `<form class="auth-form" id="authCodeVerify" novalidate>` +
            `<p class="auth-sent">${esc(tr("authCodeSent").replace("{email}", codeSentTo))}</p>` +
            `<label for="authCode">${tr("authCodeLabel")}</label><input id="authCode" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="8" required>` +
            `<p class="auth-message" id="authMessage" role="status" aria-live="polite">${esc(message)}</p>` +
            `<button class="button button-gold" type="submit" id="authSubmit">${tr("authCodeVerify")}</button>` +
            `</form>` +
            `<div class="auth-links"><button class="text-link dark-link auth-switch" type="button" id="authResend">${tr("authCodeResend")}</button>` +
            `<button class="text-link dark-link auth-switch" type="button" id="authChangeEmail">${tr("authCodeChange")}</button></div>`
          : `<form class="auth-form" id="authCodeRequest" novalidate>` +
            `<label for="authEmail">${tr("authEmail")}</label><input id="authEmail" name="email" type="email" autocomplete="email" required>` +
            `<p class="auth-message" id="authMessage" role="status" aria-live="polite">${esc(message)}</p>` +
            `<button class="button button-gold" type="submit" id="authSubmit">${tr("authCodeSend")}</button>` +
            `</form>` +
            `<button class="text-link dark-link auth-switch" type="button" id="authUsePassword">${tr("authUsePassword")}</button>`) +
        `<p class="auth-note">${tr("authCodeNote")}</p><p class="auth-note">${tr("authPrivacy")}</p>`;
      return;
    }
    const isUp = mode === "signup";
    // Kitchen tablet app (owner-approved 2026-12-07, docs/design-concepts/2026-12-07-kitchen-login.png): a brand panel
    // (logo, Kitchen, printer state, app version) beside one sign-in form with Show password and the note that the
    // tablet stays signed in (auth.session keeps the session through network failures).
    if (!isUp && root.document.documentElement.classList.contains("is-kitchen-app")) {
      kitchenBrand(card);
      card.innerHTML =
        `<h2 class="auth-title">${tr("kAppTitle")}</h2><p class="kapp-sub">${tr("kAppSub")}</p>` +
        `<form class="auth-form" id="authForm" novalidate>` +
        `<label for="authEmail">${tr("authEmail")}</label><input id="authEmail" name="email" type="email" autocomplete="username" required>` +
        `<label for="authPassword">${tr("authPassword")}</label>` +
        `<div class="kapp-pw"><input id="authPassword" name="password" type="password" autocomplete="current-password" minlength="8" required>` +
        `<button type="button" class="kapp-show" id="kappShow" aria-controls="authPassword" aria-pressed="false">${tr("kAppShow")}</button></div>` +
        `<p class="kapp-stay"><span aria-hidden="true">✓</span>${tr("kAppStay")}</p>` +
        `<p class="auth-message" id="authMessage" role="status" aria-live="polite">${esc(message)}</p>` +
        `<button class="button button-gold" type="submit" id="authSubmit">${tr("memberSignIn")}</button>` +
        `</form>` +
        `<button class="text-link auth-forgot kapp-forgot" type="button" id="authForgot">${tr("authForgot")}</button>`;
      return;
    }
    card.innerHTML =
      // Unified pages 2026-12 (owner-approved concept): Join and Sign in are two tabs on one card. The other tab keeps
      // the id authSwitch, so the switch works exactly as the old "New here? / Already a member?" link did.
      `<div class="auth-tabs" role="group">` +
      `<button type="button" class="auth-tab${isUp ? " is-on" : ""}"${isUp ? ' aria-current="true"' : ' id="authSwitch"'}>${tr("memberJoin")}</button>` +
      `<button type="button" class="auth-tab${isUp ? "" : " is-on"}"${isUp ? ' id="authSwitch"' : ' aria-current="true"'}>${tr("memberSignIn")}</button></div>` +
      `<h2 class="auth-title">${tr(isUp ? "authJoinTitle" : "authSignInTitle")}</h2>` +
      `<form class="auth-form" id="authForm" novalidate>` +
      (isUp ? `<label for="authName">${tr("authName")}</label><input id="authName" name="name" autocomplete="name" maxlength="80" required>` : "") +
      (isUp && joinEmail
        ? `<label for="authEmail">${tr("authEmail")}</label><input id="authEmail" name="email" type="email" autocomplete="email" required readonly aria-describedby="authJoinNote" value="${esc(joinEmail)}"><p class="auth-note" id="authJoinNote">${esc(tr("authJoinLocked"))}</p>`
        : `<label for="authEmail">${tr("authEmail")}</label><input id="authEmail" name="email" type="email" autocomplete="email" required>`) +
      (isUp ? `<label for="authPhone">${tr("authPhone")}</label><input id="authPhone" name="phone" type="tel" dir="ltr" autocomplete="tel" maxlength="24" required>` : "") +
      `<div class="auth-pw-row"><label for="authPassword">${tr("authPassword")}</label>` +
      (isUp ? "" : `<button class="text-link auth-forgot" type="button" id="authForgot">${tr("authForgot")}</button>`) + `</div>` +
      `<input id="authPassword" name="password" type="password" autocomplete="${isUp ? "new-password" : "current-password"}" minlength="8" required>` +
      `<p class="auth-message" id="authMessage" role="status" aria-live="polite">${esc(message)}</p>` +
      `<button class="button button-gold" type="submit" id="authSubmit">${tr(isUp ? "memberJoin" : "memberSignIn")}</button>` +
      `</form>` +
      `<div class="auth-links"><button class="text-link dark-link auth-switch" type="button" id="authUseCode">${tr("authUseCode")}</button></div>` +
      `<p class="auth-note">${tr("authPrivacy")}</p>`;
  }

  function kitchenBrand(card) {
    const host = card.parentElement; if (!host || host.querySelector(".kapp-brand")) return;
    let st = {}; try { st = JSON.parse(root.AzalPrintBridge.status()) || {}; } catch {}
    const a = root.document.createElement("aside"); a.className = "kapp-brand";
    a.innerHTML = `<img src="assets/azal-logo-white.svg" alt="AZAL"><p class="kapp-k">${tr("kAppKitchen")}</p>` +
      `<p class="kapp-st"><span class="${st.printer === "ready" ? "is-ok" : "is-warn"}">${tr(st.printer === "ready" ? "kAppPrinterReady" : "kAppPrinterCheck")}</span>` +
      (st.version ? `<span dir="ltr">${esc(tr("kAppVersion").replace("{v}", "v" + st.version))}</span>` : "") + `</p>`;
    host.insertBefore(a, card); host.classList.add("kapp-host");
  }
  root.document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest && e.target.closest("#kappShow"); if (!b) return;
    const i = root.document.getElementById("authPassword"); if (!i) return;
    const show = i.type === "password"; i.type = show ? "text" : "password";
    b.setAttribute("aria-pressed", String(show)); b.textContent = tr(show ? "kAppHide" : "kAppShow");
  });

  // A guest who ticked "Send me offers" on the confirmation, then joined: if the account needed an email
  // confirmation first, the choice waited in this browser for that same email. It is applied once, then forgotten.
  const PENDING_OFFERS = "azal-offers-pending";
  async function applyPendingOffers(my) {
    if (!last || last.status !== "signed_in" || !last.hasOffers) return;
    let p = null; try { p = JSON.parse(root.localStorage.getItem(PENDING_OFFERS) || "null"); } catch {}
    if (!p || !p.email) return;
    if (String(p.email).toLowerCase() !== String(last.email || "").toLowerCase() || !(Date.now() - Number(p.at) < 7 * 864e5)) { try { root.localStorage.removeItem(PENDING_OFFERS); } catch {} return; }
    try {
      const r = await auth.setOffers(true, last.phone ? true : null, "join_after_order");
      try { root.localStorage.removeItem(PENDING_OFFERS); } catch {}
      if (my === rSeq && r) { last.offersEmail = r.offers_email === true; last.offersSms = r.offers_sms === true; }
    } catch {} // kept for the next visit
  }
  const here = () => { try { return root.location.origin + root.location.pathname; } catch { return undefined; } };
  let rSeq = 0, lastQuiet = 0;
  async function refresh(afterSignIn) {
    const my = ++rSeq;
    let claim = { added: 0, failed: false };
    if (afterSignIn) claim = await auth.claimGuestPoints();
    const st = await withNext(await auth.state());
    if (my !== rSeq) return; // a newer refresh, or a sign-out, owns the page now
    last = st;
    await applyPendingOffers(my);
    if (my !== rSeq) return;
    if (claim.added > 0) last.claimed = claim.added;
    if (claim.failed) last.claimFailed = true;
    headerState(last);
    renderCard(last);
  }

  document.addEventListener("click", async (e) => {
    if (e.target && e.target.id === "authSwitch") { mode = mode === "signin" ? "signup" : "signin"; message = ""; if (mode === "signin") joinEmail = ""; renderCard(last); }
    if (e.target && e.target.id === "authSignOut") { rSeq++; await auth.signOut(); message = ""; pwSaved = false; mode = "signin"; codeSentTo = ""; editing = false; detailMsg = ""; refresh(); }
    if (e.target && e.target.id === "authEditDetails") { editing = true; detailMsg = ""; renderCard(last); }
    if (e.target && e.target.id === "authCancelDetails") { editing = false; detailMsg = ""; renderCard(last); document.getElementById("authEditDetails")?.focus(); }
    if (e.target && e.target.id === "authClaimRetry") { e.target.disabled = true; message = ""; refresh(true); return; }
    if (e.target && e.target.id === "authUsePassword") { mode = "signin"; message = ""; resetSentTo = ""; renderCard(last); }
    if (e.target && e.target.id === "authForgot") { mode = "reset"; resetSentTo = ""; message = ""; renderCard(last); document.getElementById("authEmail")?.focus(); }
    if (e.target && e.target.id === "authUseCode") { mode = "code"; codeSentTo = ""; message = ""; renderCard(last); }
    if (e.target && e.target.id === "authChangeEmail") { codeSentTo = ""; message = ""; renderCard(last); }
    if (e.target && e.target.id === "authResend") {
      if (Date.now() - lastSentAt < 60000) { message = tr("authCodeWait"); const m = document.getElementById("authMessage"); if (m) m.textContent = message; return; }
      try { await auth.requestCode(codeSentTo, here()); lastSentAt = Date.now(); message = tr("authCodeResent"); } catch (err) { message = tr(errorKey(err)); }
      const m = document.getElementById("authMessage"); if (m) m.textContent = message;
    }
  });
  document.addEventListener("submit", async (e) => {
    if (e.target && e.target.id === "authCodeRequest") {
      e.preventDefault();
      const email = e.target.email.value.trim();
      const btn = document.getElementById("authSubmit");
      if (!email) { message = tr("authErrMissingEmail"); document.getElementById("authMessage").textContent = message; return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { message = tr("authErrInvalidEmail"); document.getElementById("authMessage").textContent = message; e.target.email.focus(); return; }
      btn.disabled = true;
      try { await auth.requestCode(email, here()); codeSentTo = email; lastSentAt = Date.now(); message = ""; renderCard(last); document.getElementById("authCode")?.focus(); }
      catch (err) { message = tr(errorKey(err)); const m = document.getElementById("authMessage"); if (m) m.textContent = message; btn.disabled = false; }
      return;
    }
    if (e.target && e.target.id === "authResetRequest") {
      e.preventDefault();
      const email = e.target.email.value.trim();
      const btn = document.getElementById("authSubmit");
      const say = (k) => { message = tr(k); document.getElementById("authMessage").textContent = message; };
      if (!email) { say("authErrMissingEmail"); return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say("authErrInvalidEmail"); e.target.email.focus(); return; }
      btn.disabled = true;
      try { await auth.requestReset(email, here()); resetSentTo = email; message = ""; renderCard(last); }
      catch (err) { message = tr(errorKey(err)); const m = document.getElementById("authMessage"); if (m) m.textContent = message; btn.disabled = false; }
      return;
    }
    if (e.target && e.target.id === "authNewPass") {
      e.preventDefault();
      const pw = e.target.password.value, pw2 = e.target.password2.value;
      const btn = document.getElementById("authSubmit");
      const say = (k) => { message = tr(k); document.getElementById("authMessage").textContent = message; };
      if (pw.length < 8) { say("authErrWeak"); e.target.password.focus(); return; }
      if (pw !== pw2) { say("authNewMismatch"); e.target.password2.focus(); return; }
      btn.disabled = true;
      try { await auth.updatePassword(pw); mode = "signin"; message = ""; pwSaved = true; await refresh(true); }
      catch (err) { message = tr(err && err.code === "signed_out" ? "authResetInvalid" : errorKey(err)); const m = document.getElementById("authMessage"); if (m) m.textContent = message; btn.disabled = false; }
      return;
    }
    if (e.target && e.target.id === "authCodeVerify") {
      e.preventDefault();
      const code = e.target.code.value.replace(/\s+/g, "");
      const btn = document.getElementById("authSubmit");
      if (!/^[0-9]{6,8}$/.test(code)) { message = tr("authErrCode"); document.getElementById("authMessage").textContent = message; return; }
      btn.disabled = true;
      try { await auth.verifyCode(codeSentTo, code); message = ""; codeSentTo = ""; await refresh(true); }
      catch (err) { message = tr(errorKey(err)); const m = document.getElementById("authMessage"); if (m) m.textContent = message; btn.disabled = false; }
      return;
    }
    if (e.target && e.target.id === "authDetailsForm") {
      e.preventDefault();
      // By id, never form.name (that is the form's own name attribute).
      const g = (id) => document.getElementById(id);
      const name = g("pfName").value.trim(), rawPhone = g("pfPhone").value.trim(), email = g("pfEmail").value.trim();
      const say = (k) => { detailMsg = tr(k); const m = document.getElementById("pfMessage"); if (m) m.textContent = detailMsg; };
      if (!name || name.length > 80) { say("authErrName"); g("pfName").focus(); return; }
      const phone = rawPhone ? normalizePhone(rawPhone) : null;
      if (rawPhone && !phone) { say("authErrPhone"); g("pfPhone").focus(); return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say("authErrInvalidEmail"); g("pfEmail").focus(); return; }
      const save = document.getElementById("pfSave"); save.disabled = true;
      const who = last && last.email; // if the account changes or signs out meanwhile, the answer is not shown
      // B5 (ChatGPT audit, lead-accepted): name/mobile and email are two separate outcomes, reported separately.
      const profChanged = name !== (last.name || "") || (phone || null) !== (last.phone || null);
      const emailChanged = email.toLowerCase() !== String(last.email || "").toLowerCase();
      let profOk = !profChanged, profErr = null, mailOk = !emailChanged, mailErr = null;
      if (profChanged) { try { await auth.updateProfile(name, phone); profOk = true; } catch (err) { profErr = err; } }
      if (emailChanged) { try { await auth.changeEmail(email, here()); mailOk = true; } catch (err) { mailErr = err; } }
      const s2 = await auth.session(); if (!s2 || !last || last.email !== who) return; // signed out / switched meanwhile
      const lines = [];
      if (profChanged) lines.push(profOk ? tr("authSaved") : tr("authProfileFailed") + " " + tr(errorKey(profErr)));
      if (emailChanged) lines.push(mailOk ? tr("authEmailChangeSent").replace("{email}", email) : tr("authEmailFailed") + " " + tr(errorKey(mailErr)));
      if (!lines.length) lines.push(tr("authSaved"));
      detailMsg = lines.join(" ");
      if (profOk && mailOk) { editing = false; await refresh(); document.getElementById("authEditDetails")?.focus(); }
      else { if (profOk) { await refresh(); } const m = document.getElementById("pfMessage"); if (m) m.textContent = detailMsg; const sv = document.getElementById("pfSave"); if (sv) sv.disabled = false; }
      return;
    }
    if (!e.target || e.target.id !== "authForm") return;
    e.preventDefault();
    const email = e.target.email.value.trim(), password = e.target.password.value;
    const btn = document.getElementById("authSubmit");
    const say = (k) => { message = tr(k); document.getElementById("authMessage").textContent = message; };
    if (mode === "signup") {
      const val = (id) => (document.getElementById(id) || {}).value || "";
      const bad = signUpProblem({ name: val("authName"), email, phone: val("authPhone"), password });
      if (bad) { say({ name: "authErrName", email: "authErrInvalidEmail", phone: "authErrPhone", password: "authErrWeak" }[bad]); document.getElementById({ name: "authName", email: "authEmail", phone: "authPhone", password: "authPassword" }[bad]).focus(); return; }
    }
    if (!email || !password) { say("authErrMissing"); return; }
    btn.disabled = true;
    try {
      if (mode === "signup") {
        const r = await auth.signUp(email, password, { name: document.getElementById("authName").value.trim(), phone: normalizePhone(document.getElementById("authPhone").value) });
        message = r.confirm ? tr("authCheckEmail") : "";
      } else {
        await auth.signIn(email, password);
        message = "";
      }
      await refresh(true);
    } catch (err) {
      message = tr(errorKey(err));
      const m = document.getElementById("authMessage");
      if (m) m.textContent = message;
      btn.disabled = false;
    }
  });
  // V-2 (adopted 2-0): the balance refreshes itself — on returning to the tab, and when this member's order is collected
  // (the live order card, member-history.js). It re-reads the same auth.state(); no polling loop, no new endpoint. Only the two numbers are patched in
  // place, so an open details form is never wiped; a sign-out or a different account takes the full path instead.
  async function quietRefresh(force) {
    if (!last || last.status !== "signed_in") return;
    if (!force && Date.now() - lastQuiet < 15000) return;
    lastQuiet = Date.now();
    const my = ++rSeq, who = last.email;
    let st; try { st = await withNext(await auth.state()); } catch { return; }
    if (my !== rSeq || !last || last.email !== who) return;
    if (st.status !== "signed_in" || st.email !== who) { refresh(); return; }
    const changed = Number(last.points) !== Number(st.points);
    Object.assign(last, { points: st.points, nextMore: st.nextMore || 0, nextCents: st.nextCents || 0 });
    // Lead's 21:35 finding: the page must not contradict itself — the points ledger below re-reads too.
    if (changed) { try { document.dispatchEvent(new CustomEvent("azal:points-changed")); } catch {} }
    const pe = document.querySelector("#authCardPoints strong, .member-stat-points strong");
    if (pe) pe.textContent = fmtPoints(last.points);
    const ne = document.getElementById("authCardNext");
    if (ne) { ne.textContent = nextText(last); ne.hidden = !ne.textContent; }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") quietRefresh(); });
  root.addEventListener("focus", () => quietRefresh());
  document.addEventListener("azal:order-collected", () => quietRefresh(true));
  // T-22: the checkout sheet signed someone in on this page: refresh the header (and tell the page's listeners).
  document.addEventListener("azal:signed-in", () => { refresh(); });
  document.getElementById("languageToggle")?.addEventListener("click", () => setTimeout(() => { headerState(last); renderCard(last || { status: "signed_out" }); }, 0));
  (async () => {
    const h = root.location && root.location.hash;
    const jm = h && /^#join=([^&]+)$/.exec(h);
    if (jm) {
      let e = ""; try { e = decodeURIComponent(jm[1]).trim().toLowerCase(); } catch {}
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 254) { joinEmail = e; mode = "signup"; }
      try { root.history.replaceState(null, "", root.location.pathname + root.location.search); } catch {} // the email does not stay in the address bar
    }
    // #48 / Decision 29: the tracking page's "Sign in to collect points" opens the sign-in tab (no email in the URL).
    if (h === "#signin") { mode = "signin"; try { root.history.replaceState(null, "", root.location.pathname + root.location.search); } catch {} }
    if (await takeLink(h)) return;
    refresh();
  })();
  // The emailed link (#…access_token / #token_hash / #error). Also on "hashchange": when this page is already open in the
  // tab, opening the link changes only the hash and the page does not reload (#71, owner's test: a member already signed
  // in landed on the account with no password form).
  async function takeLink(h) {
    if (!(h && /access_token=|token_hash=|error=/.test(h))) return false;
    try { root.history.replaceState(null, "", root.location.pathname + root.location.search); } catch {} // tokens never stay in the address bar
    const r = await auth.adoptLink(h);
    if (r && r.session && r.recovery) { mode = "newpass"; codeSentTo = ""; message = ""; refresh(); return true; }
    if (r && r.session) { mode = "signin"; codeSentTo = ""; message = ""; refresh(true); return true; }
    if (r && r.error) { message = tr("authLinkInvalid"); if (mode === "newpass") mode = "signin"; refresh(); return true; }
    return false;
  }
  root.addEventListener("hashchange", () => { takeLink(root.location.hash); });
})(typeof window !== "undefined" ? window : globalThis);
