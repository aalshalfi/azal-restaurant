/* AZAL checkout (Claude, ORD-REAL). Real orders into Supabase, paid with FAKE test cards only.
   Inert unless window.AZAL_SUPABASE has url + anonKey: the shipped preview checkout stays exactly as it is.
   Owner rule: no order without payment. A reservation needs none; an order is paid online.
   Card numbers never leave the browser: the three published test numbers map to test tokens here, and any other
   number is refused before anything is sent. The server (pay_order_test) also refuses unless payments_mode='test'.
   Prices, tax and totals are never sent: place_order prices on the server (U2). */
(function (root) {
  "use strict";

  // The cart carries real database menu ids (menu.json is generated from the seed the database is
  // loaded from), so an item id is passed through and never derived. The formula that used to build
  // one from the storefront's own numbering is gone: it only ever matched sample rows, and any real
  // menu broke it silently. A UUID is required here, so a stale cart cannot invent a dish.
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const TEST_CARDS = { "4242424242424242": "tok_test_ok", "4000000000000002": "tok_test_declined", "4000000000009995": "tok_test_insufficient" };
  const cardToToken = (raw) => TEST_CARDS[String(raw || "").replace(/[\s-]/g, "")] || null;

  // T-30: the same arithmetic as the server's azal_tip_cents (0021), used ONLY to show the guest what a
  // rate comes to before they commit. place_order recomputes it; if the two ever disagree the server wins
  // and the button states the server's total, so nothing can be charged that was not displayed.
  function tipAmount(foodCents, bps) {
    const f = Math.trunc(Number(foodCents) || 0), b = Math.trunc(Number(bps) || 0);
    if (!Number.isFinite(f) || !Number.isFinite(b) || f <= 0 || b <= 0) return 0;
    return Math.trunc((f * b + 5000) / 10000);   // half-up to the cent
  }

  const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  // T-02: the same mobile rule as profiles and 0008/0010 azal_phone(): ASCII digits, spaces, dots, dashes, brackets
  // and one leading "+"; 10 digits -> +1, 11 starting with 1 -> +, or "+" and 10-15 digits. Anything else is refused.
  function normalizePhone(raw) {
    const s = String(raw || "");
    if (!/^\s*\+?[0-9 ().-]+$/.test(s)) return null;
    const d = s.replace(/[^0-9]/g, "");
    if (/^\d{10}$/.test(d)) return "+1" + d;
    if (/^1\d{10}$/.test(d)) return "+" + d;
    if (/^\s*\+/.test(s) && /^[1-9]\d{9,14}$/.test(d)) return "+" + d;
    return null;
  }
  function validateGuest(name, email) {
    const n = String(name || "").trim(), e = String(email || "").trim().toLowerCase();
    if (n.length < 1 || n.length > 80) return { ok: false, field: "name" };
    if (e.length > 254 || !EMAIL.test(e)) return { ok: false, field: "email" };
    return { ok: true, name: n, email: e };
  }

  // Toronto wall-clock (day offset 0/1, minutes) -> ISO instant, DST-safe without a library.
  function torontoInstant(nowMs, dayOffset, minutes, tz) {
    tz = tz || "America/Toronto";
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(nowMs));
    const g = (k) => Number(p.find((x) => x.type === k).value);
    const wallUtc = Date.UTC(g("year"), g("month") - 1, g("day") + dayOffset, Math.floor(minutes / 60), minutes % 60);
    for (const off of [4, 5]) { // EDT, EST
      const cand = wallUtc + off * 3600e3;
      const q = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(cand));
      if (Number(q.find((x) => x.type === "hour").value) * 60 + Number(q.find((x) => x.type === "minute").value) === minutes) return new Date(cand).toISOString();
    }
    return null;
  }

  // P1-2 (0050): the server's pickup plan, checked before the page shows it. Anything malformed returns null and the
  // page keeps its preview rule; the server still checks the chosen time when the order is placed.
  function pickupPlanFrom(p) {
    if (!p || typeof p !== "object" || !Array.isArray(p.slots)) return null;
    const okMin = (m) => Number.isInteger(m) && m >= 0 && m < 1440;
    if (!p.slots.every(okMin)) return null;
    if (p.status === "closed") return { status: "closed", day: "today", date: null, asap: null, slots: [], opens: null };
    if (!["open", "before_open", "closed_today"].includes(p.status) || !["today", "tomorrow"].includes(p.day)) return null;
    if (typeof p.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return null;
    const asap = p.asap == null ? null : p.asap;
    if (asap !== null && !okMin(asap)) return null;
    if (asap === null && !p.slots.length) return null;
    return { status: p.status, day: p.day, date: p.date, asap, slots: p.slots.slice(), opens: okMin(p.opens) ? p.opens : null };
  }

  // Kitchen note: up to 500 characters, as the server's place_order allows (0004 note_too_long). Never cut in silence
  // (defect ledger: silent loss at encode): a longer note is refused with the same code the server would give.
  const NOTE_MAX = 500;
  function noteOf(note) {
    const t = note ? String(note).trim() : "";
    if ([...t].length > NOTE_MAX) throw Object.assign(new Error("note_too_long"), { code: "note_too_long" });
    return t || null;
  }
  // 0023: a cart key is a dish id, or "<dish id>~<option id>[*count].<option id>..." for a dish with chosen
  // options (dish-options.js). The options travel as ids and counts; place_order prices them.
  function lineOf(key, q) {
    const [id, rest] = String(key).split("~");
    if (!UUID.test(id)) return null;
    const line = { menu_item_id: id, quantity: Number(q) };
    if (rest) {
      const options = [];
      for (const part of rest.split(".")) {
        const [o, n] = part.split("*"), c = n === undefined ? 1 : Number(n);
        if (!UUID.test(o) || !Number.isInteger(c) || c < 1 || c > 20) return null;
        options.push(c === 1 ? { option_id: o } : { option_id: o, quantity: c });
      }
      line.options = options;
    }
    return line;
  }
  function buildOrder({ cart, choice, day, date, note, guest, branch, key, nowMs, redeem, phone, tipBps, tipCents }) {
    const items = [];
    for (const [id, q] of cart) { const l = lineOf(id, q); if (!l) return null; items.push(l); }
    if (!items.length) return null;
    const body = { p_branch: branch || "ottawa", p_items: items, p_pickup_at: null, p_note: noteOf(note), p_idempotency_key: key };
    if (choice !== "asap") {
      // 0050: the server's list names its date, so a list read at 23:59 still means that date after midnight.
      const at = date && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? torontoInstant(Date.parse(date + "T12:00:00Z"), 0, Number(choice))
        : torontoInstant(nowMs, day === "tomorrow" ? 1 : 0, Number(choice));
      if (!at) return null;
      body.p_pickup_at = at;
    }
    if (guest) { body.p_guest_name = guest.name; body.p_guest_email = guest.email; }
    // F-OWN-4: only sent when the member chose a reward, so a server without 0006 keeps working for everyone else.
    if (!guest && Number.isSafeInteger(redeem) && redeem > 0 && redeem % 10000 === 0) body.p_redeem_points = redeem;
    // T-02: a guest always sends a mobile (checked before this); a member sends one only when given for this order.
    if (phone) body.p_guest_phone = phone;
    // T-30: the tip travels as the CHOICE, not as money. A rate the owner has turned on, or a custom amount
    // in cents; never both, and never a total. The server computes the cents and refuses a rate it does not
    // offer, so a tampered page cannot charge a tip of its own making.
    const bps = Number.isSafeInteger(tipBps) ? tipBps : 0, cents = Number.isSafeInteger(tipCents) ? tipCents : 0;
    if (bps > 0 && cents > 0) return null;
    if (bps > 0) body.p_tip_bps = bps;
    else if (cents > 0) body.p_tip_cents = cents;
    return body;
  }

  // F-OWN-4: which rewards a member can use on this order. The server's redeem_options() is the authority; this only
  // decides what to SHOW: usable tiers (enough points, not more than the subtotal) and, if none, the next one to aim for.
  function redeemView(opts, subtotalCents) {
    const balance = opts && Number.isSafeInteger(opts.balance) && opts.balance > 0 ? opts.balance : 0;
    const stepPoints = opts && Number.isSafeInteger(opts.step_points) ? opts.step_points : 0;
    const centsPerStep = opts && Number.isSafeInteger(opts.cents_per_step) ? opts.cents_per_step : 0;
    if (stepPoints === 10000 && centsPerStep === 1000) {
      const cap = opts && Number.isSafeInteger(opts.max_steps) ? Math.min(20, Math.max(1, opts.max_steps)) : 20;
      const steps = Math.min(Math.floor(balance / stepPoints), Math.floor(Math.max(0, subtotalCents) / centsPerStep), cap);
      const usable = Array.from({ length: steps }, (_, i) => ({ points: (i + 1) * stepPoints, cents: (i + 1) * centsPerStep }));
      const nextPoints = (Math.floor(balance / stepPoints) + 1) * stepPoints;
      const next = { points: nextPoints, cents: (nextPoints / stepPoints) * centsPerStep };
      const min = balance >= stepPoints ? { points: stepPoints, cents: centsPerStep } : null;
      return { balance, usable, next, min, first: balance < stepPoints, any: true };
    }
    // Compatibility with a server still on 0006: hide its legacy 5,000-point tier immediately.
    // Until 0007 is applied, only the single 10,000-point tier is displayed; the server remains authoritative.
    const tiers = (opts && Array.isArray(opts.tiers) ? opts.tiers : [])
      .filter((t) => Number.isSafeInteger(t.points) && t.points > 0 && t.points % 10000 === 0
        && Number.isSafeInteger(t.cents) && t.cents === t.points / 10)
      .sort((a, b) => a.points - b.points).slice(0, 20);
    const usable = tiers.filter((t) => t.points <= balance && t.cents <= subtotalCents);
    const next = tiers.find((t) => t.points > balance) || null;
    const min = tiers.find((t) => t.points <= balance) || null;
    return { balance, usable, next, min, first: next !== null && next.points === 10000, any: tiers.length > 0 };
  }

  const newKey = () => {
    try { return "co-" + root.crypto.randomUUID(); } catch { return "co-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12); }
  };

  // One checkout attempt: the same idempotency key on every retry, so a double tap or a flaky network never makes two orders.
  function createCheckout({ config, fetch: fetchFn, getToken }) {
    const enabled = Boolean(config && config.url && config.anonKey && fetchFn);
    const base = enabled ? String(config.url).replace(/\/+$/, "") : "";
    let key = newKey(), order = null;

    async function rpc(name, body) {
      const token = (getToken && (await getToken())) || config.anonKey;
      let res;
      try { res = await fetchFn(base + "/rest/v1/rpc/" + name, { method: "POST", headers: { apikey: config.anonKey, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
      catch { throw Object.assign(new Error("network"), { code: "network" }); }
      let data = null; try { data = await res.json(); } catch {}
      if (!res.ok) { const m = String((data && data.message) || "error"); throw Object.assign(new Error(m), { code: /^[a-z_]+$/.test(m) ? m : "error", status: res.status }); }
      return data;
    }

    return {
      enabled,
      get order() { return order; },
      reset() { key = newKey(); order = null; },
      async options() { if (!enabled) return null; return rpc("redeem_options", {}); },
      // D30: a dish photo failed twice in this browser. Dish id and a fixed cause class only; the server keeps at
      // most one count per dish per hour (0041). A server without 0041 answers 404, which is ignored.
      async photoFailed(itemId, cause) { if (!enabled || !UUID.test(String(itemId))) return; try { await rpc("log_menu_photo_failure", { p_item: String(itemId), p_cause: cause === "offline" ? "offline" : "load_error" }); } catch {} },
      // T-30: which tips the owner offers. Null means "do not offer any": a rate the server would refuse
      // must never appear as a choice (defect ledger: dead controls styled as live).
      // P1-2 (0050): which pickup times the server accepts right now. Null when off or the server has no 0050.
      async pickupPlan(branch) { if (!enabled) return null; return pickupPlanFrom(await rpc("pickup_plan", { p_branch: branch || "ottawa" })); },
      async tipOptions() { if (!enabled) return null; return rpc("azal_tip_options", {}); },
      // T-30: the receipt, from the database. A guest must name the email the order was placed with.
      async receipt(orderId, guestEmail) {
        if (!enabled) return null;
        const body = { p_order: orderId };
        if (guestEmail) body.p_guest_email = guestEmail;
        return rpc("azal_receipt", body);
      },
      async place(args) {
        if (!enabled) throw Object.assign(new Error("disabled"), { code: "disabled" });
        if (order) return order; // already placed in this attempt: go straight to payment
        const body = buildOrder(Object.assign({}, args, { key }));
        if (!body) throw Object.assign(new Error("invalid_items"), { code: "invalid_items" });
        try { order = await rpc("place_order", body); }
        catch (e) {
          // Until the lead applies 0010, place_order has no p_guest_phone (PostgREST: 404, no matching function).
          // Retry once without it; nothing was created by the refused call. After 0010 this branch never runs.
          // T-30: a server still on place_order v3 has no tip arguments. Dropping the tip silently would
          // charge a different total than the guest chose, so it is an error with its own message.
          if (e.status === 404 && ("p_tip_bps" in body || "p_tip_cents" in body)) throw Object.assign(new Error("tip_unavailable"), { code: "tip_unavailable" });
          if (e.status === 404 && "p_guest_phone" in body) { const b2 = Object.assign({}, body); delete b2.p_guest_phone; order = await rpc("place_order", b2); }
          else throw e;
        }
        return order;
      },
      // 0023: which payment flow the server runs. A server without 0023 has no azal_payments_mode and
      // runs the fake-card test mode, so a 404 means "test".
      async paymentsMode() {
        if (!enabled) return null;
        try { const r = await rpc("azal_payments_mode", {}); return (r && r.mode) || "off"; }
        catch (e) { if (e.status === 404) return "test"; throw e; }
      },
      // Stripe Checkout (test mode): the Edge Function creates the session from the ORDER ROW and returns
      // Stripe's hosted page. Only the order id (and a guest's order email) is sent: never an amount.
      async stripeSession({ guestEmail, returnPath, lang } = {}) {
        if (!order) throw Object.assign(new Error("no_order"), { code: "no_order" });
        const token = (getToken && (await getToken())) || config.anonKey;
        const body = { order_id: order.order_id, return_path: returnPath, lang };
        if (guestEmail) body.guest_email = guestEmail;
        let res;
        try { res = await fetchFn(base + "/functions/v1/stripe-checkout", { method: "POST", headers: { apikey: config.anonKey, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
        catch { throw Object.assign(new Error("network"), { code: "network" }); }
        let data = null; try { data = await res.json(); } catch {}
        if (!res.ok || !data || typeof data.url !== "string" || !/^https:\/\/checkout\.stripe\.com\//.test(data.url)) {
          const m = String((data && data.error) || "stripe_unavailable");
          throw Object.assign(new Error(m), { code: /^[a-z_]+$/.test(m) ? m : "stripe_unavailable", status: res.status });
        }
        return data;
      },
      async pay(cardNumber, guestEmail) {
        if (!order) throw Object.assign(new Error("no_order"), { code: "no_order" });
        const tok = cardToToken(cardNumber);
        if (!tok) throw Object.assign(new Error("not_test_card"), { code: "not_test_card" }); // nothing is sent
        const body = { p_order: order.order_id, p_token: tok };
        if (guestEmail) body.p_guest_email = guestEmail;
        return rpc("pay_order_test", body);
      }
    };
  }

  // The guest's join link: the email travels in the URL FRAGMENT (never sent to any server) to member.html.
  const joinHref = (email) => "member.html#join=" + encodeURIComponent(String(email || "").trim().toLowerCase());
  const api = { NOTE_MAX, createCheckout, cardToToken, validateGuest, normalizePhone, buildOrder, pickupPlanFrom, lineOf, redeemView, tipAmount, torontoInstant, TEST_CARDS, joinHref };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  /* ---------- browser wiring ---------- */
  const cfg = root.AZAL_SUPABASE || {};
  const auth = root.AZALAuth;
  const co = createCheckout({ config: cfg, fetch: root.fetch && root.fetch.bind(root), getToken: async () => { try { const s = auth && (await auth.session()); return s && s.access_token; } catch { return null; } } });
  root.AZALCheckout = co;
  root.AZALRedeemView = redeemView; // T-23B: the member card states the next reward by the same rule
  if (co.enabled) root.AZAL_PHOTO_FAILED = (id, cause) => { co.photoFailed(id, cause); };
  if (!co.enabled) return; // inert: preview checkout unchanged
  root.AZAL_PICKUP_SOURCE = () => co.pickupPlan();

  const S = {
    en: { kicker: "TEST MODE", title: "Your order", text: "Payment is in test mode: use a test card below. No real money moves.",
      guestName: "Your name", guestEmail: "Email for your receipt and points", phone: "Mobile number (so the kitchen can call you)", phoneMember: "Mobile for this order (so the kitchen can call you)", whoTitle: "How would you like to order?", whoSignIn: "Sign in", whoJoin: "Create an account", whoGuest: "Continue as guest", whoBack: "Have an account? Sign in instead", inSignInGo: "Sign in and continue", inJoinGo: "Create account and continue", inBack: "Back", inToJoin: "New here? Create an account", inToSignIn: "Have an account? Sign in", inWelcome: "You’re signed in. Your order is just as you left it.", inSentTitle: "Check your email", inSent: "We sent a confirmation link to {email}. Open it, then sign in here: your order stays open. Or continue as a guest.", inSentPaid: "We sent a confirmation link to {email}. Open it, then sign in: this order’s points join your account when you do.", inSignInNow: "I’ve confirmed: sign in", whoGuestNote: "As a guest you pay the same and get the same pickup. Points are for members: to collect this order’s points later, join with the same email.", joinBtn: "Join & collect these points", cjEarns: "This order earns", cjPoints: "{n} points", cjTitle: "Keep them: join the Majlis", cjTitleNoPts: "Keep this order’s points: join the Majlis", cjText: "Your points, your orders and “Order again” next time. Your name and mobile are already filled in: only a password is new.", cjOffers: "Send me AZAL offers and news by email and text. Optional.", cjJoinPts: "Join & keep my {n} points", cjLater: "Not now", cjTiny: "You can turn offers off at any time in your Majlis.", e_phone: "Please check your mobile number (10 digits, or + and country code).", e_phone_required: "Please add your mobile number.", e_invalid_phone: "Please check your mobile number (10 digits, or + and country code).", signedAs: "Ordering as {email}",
      phName: "Your name", phEmail: "Email", hintEmail: "for your receipt", phPhone: "Mobile", hintPhone: "so the kitchen can call you",
      note: "Note for the kitchen (optional)", notePh: "Allergies, less spice, extra bread…",
      card: "Card number (test cards only)", cardHelp: "Test cards: 4242 4242 4242 4242 pays · 4000 0000 0000 0002 is declined · 4000 0000 0000 9995 has insufficient funds.",
      pay: "Pay {total}", payPlain: "Place order and pay", working: "One moment…",
      paid: "Paid. Ready at {time}. Pickup code {code}.",
      declined: "Card declined. Your order is kept for 15 minutes: try another test card.", insufficient: "Insufficient funds. Your order is kept for 15 minutes: try another test card.",
      e_not_test_card: "Only the test card numbers shown work here.", e_name: "Please add your name.", e_email: "Please check your email address.",
      e_slot_full: "That time just filled up. Choose another time.", e_closed: "We’re closed for orders at that time. Choose another time.", e_too_soon: "That time is too soon now. Choose another time.",
      e_item_unavailable: "Something in your order is no longer available.", e_item_gone: "{dishes}: not available right now, so we took it out of your order. Check the total and try again.", e_orders_paused: "We’re not taking orders right now. Nothing was charged. Please try again a little later.", e_rate_limited: "Too many unpaid orders. Please wait a few minutes.",
      e_payment_window_expired: "This order expired before payment. Start again.", e_payments_not_in_test_mode: "Payments are off right now. Nothing was charged.",
      e_note_too_long: "The note is too long (500 characters max).", e_network: "Connection problem. Check your connection and try again: you will not be charged twice.",
      e_error: "Something went wrong. Nothing was charged. Please try again.",
      ptsTitle: "Majlis points", ptsBalance: "You have {points} points.", ptsNone: "Don’t use points", ptsUse: "Use {points} points: {amount} off",
      ptsNext: "Your first reward, {amount} off, comes at {points} points.", ptsNextMore: "Your next reward, {amount} off, comes at {points} points.", ptsMinOrder: "Your points can take {amount} off an order of {amount} or more.",
      e_points_insufficient: "Your points balance changed. Choose again.", e_invalid_redeem: "That reward is not available. Choose again.", e_redeem_exceeds_order: "That reward is larger than this order. Choose a smaller one.", e_redeem_members_only: "Sign in to use your points.",
      tipTitle: "Tip the kitchen", tipNone: "No tip", tipRate: "{pct}% · {amount}",
      tipNoTax: "A tip is added after the tax. No HST is charged on it.",
      e_invalid_tip: "That tip is not one of the options. Choose again.",
      e_tip_exceeds_order: "That tip is larger than the order. Choose a smaller one.",
      e_tip_unavailable: "Tips are not available yet. Nothing was charged.",
      rcTitle: "Receipt", rcHst: "HST No. {number}", rcHstPending: "HST number: to be added by the restaurant.",
      rcSubtotal: "Subtotal", rcDiscount: "Points reward", rcTax: "HST {pct}% on {base}", rcTip: "Tip", rcTipRate: "Tip ({pct}%)",
      rcTotal: "Total paid", rcNoTaxOnTip: "No HST is charged on the tip.", rcOrder: "Pickup code {code}",
      rcPickup: "Ready at {time}", rcPaid: "Paid", rcUnpaid: "Not paid yet", rcQty: "× {n}",
      textStripe: "Payment is in test mode on Stripe’s secure page. Use the test card 4242 4242 4242 4242 with any future date and any CVC. No real money moves.",
      payStripe: "Continue to secure payment", payStripeTotal: "Continue to secure payment · {total}", stripeGoing: "Opening Stripe’s secure payment page…",
      stripeChecking: "Payment received by Stripe. Confirming your order…", stripePending: "Stripe is still confirming your payment. Your pickup code is {code}: this page updates when it is confirmed.",
      stripeCancelled: "Payment was not completed and nothing was charged. Your order is still in your cart.",
      e_price_changed: "A price in your order changed. Check your order and try again. Nothing was charged.",
      totalChanged: "The total for this order is now {total}. Nothing was charged. Check it, then press the button to pay it.",
      e_option_unavailable: "One of your choices for a dish is no longer offered. Remove the dish and add it again.",
      e_options_required: "A dish in your order needs a choice (such as a size). Remove it and add it again.",
      e_options_too_many: "A dish in your order has more extras than it allows. Remove it and add it again.",
      e_invalid_options: "A dish in your order has choices we could not read. Remove it and add it again.",
      e_stripe_unavailable: "The secure payment page could not be opened. Nothing was charged. Please try again.",
      e_stripe_test_key_missing: "Online payment is not set up yet. Nothing was charged.", e_payments_not_in_stripe_test_mode: "Online payment is off right now. Nothing was charged.",
      e_already_paid: "This order is already paid.", e_order_closed: "This order can no longer be paid. Start again.",
      rcUnavailable: "The receipt could not be loaded. Your order is placed: the code above is what the counter needs."  },
    fr: { kicker: "MODE TEST", title: "Votre commande", text: "Le paiement est en mode test : utilisez une carte test ci-dessous. Aucun paiement réel n’est effectué.",
      guestName: "Votre nom", guestEmail: "Courriel pour le reçu et les points", phone: "Numéro de cellulaire (pour que la cuisine puisse vous appeler)", phoneMember: "Cellulaire pour cette commande (pour que la cuisine puisse vous appeler)", whoTitle: "Comment souhaitez-vous commander\u00a0?", whoSignIn: "Se connecter", whoJoin: "Créer un compte", whoGuest: "Continuer en invité", whoBack: "Vous avez un compte\u00a0? Connectez-vous plutôt", inSignInGo: "Se connecter et continuer", inJoinGo: "Créer le compte et continuer", inBack: "Retour", inToJoin: "Nouveau\u00a0? Créer un compte", inToSignIn: "Vous avez un compte\u00a0? Se connecter", inWelcome: "Vous êtes connecté. Votre commande est telle que vous l’avez laissée.", inSentTitle: "Vérifiez vos courriels", inSent: "Nous avons envoyé un lien de confirmation à {email}. Ouvrez-le, puis connectez-vous ici\u00a0: votre commande reste ouverte. Ou continuez en invité.", inSentPaid: "Nous avons envoyé un lien de confirmation à {email}. Ouvrez-le, puis connectez-vous\u00a0: les points de cette commande s’ajouteront alors à votre compte.", inSignInNow: "J’ai confirmé\u00a0: me connecter", whoGuestNote: "En invité, vous payez le même prix et le retrait est le même. Les points sont réservés aux membres\u00a0: pour récupérer ceux de cette commande plus tard, inscrivez-vous avec le même courriel.", joinBtn: "S’inscrire et recevoir ces points", cjEarns: "Cette commande rapporte", cjPoints: "{n} points", cjTitle: "Gardez-les : rejoignez le Majlis", cjTitleNoPts: "Gardez les points de cette commande : rejoignez le Majlis", cjText: "Vos points, vos commandes et « Commander de nouveau » la prochaine fois. Votre nom et votre cellulaire sont déjà remplis : seul un mot de passe est nouveau.", cjOffers: "Envoyez-moi les offres et nouvelles d’AZAL par courriel et texto. Facultatif.", cjJoinPts: "S’inscrire et garder mes {n} points", cjLater: "Pas maintenant", cjTiny: "Vous pouvez désactiver les offres à tout moment dans votre Majlis.", e_phone: "Vérifiez votre numéro de cellulaire (10 chiffres, ou + et l’indicatif du pays).", e_phone_required: "Veuillez indiquer votre numéro de cellulaire.", e_invalid_phone: "Vérifiez votre numéro de cellulaire (10 chiffres, ou + et l’indicatif du pays).", signedAs: "Commande au nom de {email}",
      phName: "Votre nom", phEmail: "Courriel", hintEmail: "pour votre reçu", phPhone: "Cellulaire", hintPhone: "pour que la cuisine vous appelle",
      note: "Note pour la cuisine (facultatif)", notePh: "Allergies, moins épicé, plus de pain…",
      card: "Numéro de carte (cartes test seulement)", cardHelp: "Cartes test : 4242 4242 4242 4242 paie · 4000 0000 0000 0002 est refusée · 4000 0000 0000 9995 a des fonds insuffisants.",
      pay: "Payer {total}", payPlain: "Commander et payer", working: "Un instant…",
      paid: "Payé. Prêt à {time}. Code de retrait {code}.",
      declined: "Carte refusée. Votre commande est gardée 15 minutes : essayez une autre carte test.", insufficient: "Fonds insuffisants. Votre commande est gardée 15 minutes : essayez une autre carte test.",
      e_not_test_card: "Seuls les numéros de carte test indiqués fonctionnent ici.", e_name: "Veuillez indiquer votre nom.", e_email: "Veuillez vérifier votre courriel.",
      e_slot_full: "Cet horaire vient d’être complet. Choisissez un autre horaire.", e_closed: "Les commandes sont fermées à cette heure. Choisissez un autre horaire.", e_too_soon: "Cet horaire est trop proche. Choisissez un autre horaire.",
      e_item_unavailable: "Un article de votre commande n’est plus disponible.", e_item_gone: "{dishes} : plus disponible pour le moment, nous l’avons retiré de votre commande. Vérifiez le total et réessayez.", e_orders_paused: "Nous ne prenons pas de commandes pour le moment. Rien n’a été débité. Réessayez un peu plus tard.", e_rate_limited: "Trop de commandes non payées. Patientez quelques minutes.",
      e_payment_window_expired: "Cette commande a expiré avant le paiement. Recommencez.", e_payments_not_in_test_mode: "Les paiements sont désactivés pour l’instant. Rien n’a été débité.",
      e_note_too_long: "La note est trop longue (500 caractères max.).", e_network: "Problème de connexion. Vérifiez votre connexion et réessayez : vous ne serez pas débité deux fois.",
      e_error: "Un problème est survenu. Rien n’a été débité. Veuillez réessayer.",
      ptsTitle: "Points Majlis", ptsBalance: "Vous avez {points} points.", ptsNone: "Ne pas utiliser de points", ptsUse: "Utiliser {points} points : {amount} de rabais",
      ptsNext: "Votre première récompense, {amount} de rabais, arrive à {points} points.", ptsNextMore: "Votre prochaine récompense, {amount} de rabais, arrive à {points} points.", ptsMinOrder: "Vos points donnent {amount} de rabais sur une commande de {amount} ou plus.",
      e_points_insufficient: "Votre solde de points a changé. Choisissez de nouveau.", e_invalid_redeem: "Cette récompense n’est pas disponible. Choisissez de nouveau.", e_redeem_exceeds_order: "Cette récompense dépasse le montant de la commande. Choisissez-en une plus petite.", e_redeem_members_only: "Connectez-vous pour utiliser vos points.",
      tipTitle: "Pourboire pour la cuisine", tipNone: "Aucun pourboire", tipRate: "{pct}\u00a0% · {amount}",
      tipNoTax: "Le pourboire est ajouté après la taxe. Aucune TVH n’est perçue sur le pourboire.",
      e_invalid_tip: "Ce pourboire ne fait pas partie des choix. Choisissez de nouveau.",
      e_tip_exceeds_order: "Ce pourboire dépasse le montant de la commande. Choisissez-en un plus petit.",
      e_tip_unavailable: "Les pourboires ne sont pas encore offerts. Rien n’a été débité.",
      rcTitle: "Reçu", rcHst: "N\u00ba de TVH {number}", rcHstPending: "Numéro de TVH : à ajouter par le restaurant.",
      rcSubtotal: "Sous-total", rcDiscount: "Récompense en points", rcTax: "TVH {pct}\u00a0% sur {base}", rcTip: "Pourboire", rcTipRate: "Pourboire ({pct}\u00a0%)",
      rcTotal: "Total payé", rcNoTaxOnTip: "Aucune TVH n’est perçue sur le pourboire.", rcOrder: "Code de retrait {code}",
      rcPickup: "Prêt à {time}", rcPaid: "Payé", rcUnpaid: "Non payé", rcQty: "× {n}",
      textStripe: "Le paiement est en mode test sur la page sécurisée de Stripe. Utilisez la carte test 4242 4242 4242 4242, une date future et n’importe quel CVC. Aucun paiement réel n’est effectué.",
      payStripe: "Continuer vers le paiement sécurisé", payStripeTotal: "Continuer vers le paiement sécurisé · {total}", stripeGoing: "Ouverture de la page de paiement sécurisée de Stripe…",
      stripeChecking: "Paiement reçu par Stripe. Confirmation de votre commande…", stripePending: "Stripe confirme encore votre paiement. Votre code de retrait est {code} : cette page se met à jour dès la confirmation.",
      stripeCancelled: "Le paiement n’a pas été effectué et rien n’a été débité. Votre commande est toujours dans votre panier.",
      totalChanged: "Le total de cette commande est maintenant de {total}. Rien n’a été débité. Vérifiez-le, puis appuyez sur le bouton pour le payer.",
      e_price_changed: "Un prix de votre commande a changé. Vérifiez votre commande et réessayez. Rien n’a été débité.",
      e_option_unavailable: "Un de vos choix pour un plat n’est plus offert. Retirez le plat et ajoutez-le de nouveau.",
      e_options_required: "Un plat de votre commande demande un choix (par exemple une taille). Retirez-le et ajoutez-le de nouveau.",
      e_options_too_many: "Un plat de votre commande a plus de suppléments que permis. Retirez-le et ajoutez-le de nouveau.",
      e_invalid_options: "Un plat de votre commande a des choix illisibles. Retirez-le et ajoutez-le de nouveau.",
      e_stripe_unavailable: "La page de paiement sécurisée n’a pas pu s’ouvrir. Rien n’a été débité. Veuillez réessayer.",
      e_stripe_test_key_missing: "Le paiement en ligne n’est pas encore configuré. Rien n’a été débité.", e_payments_not_in_stripe_test_mode: "Le paiement en ligne est désactivé pour l’instant. Rien n’a été débité.",
      e_already_paid: "Cette commande est déjà payée.", e_order_closed: "Cette commande ne peut plus être payée. Recommencez.",
      rcUnavailable: "Le reçu n’a pas pu être chargé. Votre commande est passée\u00a0: le code ci-dessus est ce qu’il faut au comptoir."  },
    ar: { kicker: "وضع التجربة", title: "طلبك", text: "الدفع هنا تجريبي: استخدم إحدى البطاقات التجريبية أدناه، ولن تُنقل أي أموال حقيقية.",
      guestName: "اسمك", guestEmail: "البريد لإيصالك ونقاطك", phone: "رقم الجوال (ليتصل بك المطبخ عند الحاجة)", phoneMember: "رقم الجوال لهذا الطلب (ليتصل بك المطبخ عند الحاجة)", whoTitle: "كيف تحب أن تطلب؟", whoSignIn: "تسجيل الدخول", whoJoin: "إنشاء حساب", whoGuest: "المتابعة كضيف", whoBack: "لديك حساب؟ سجّل الدخول بدلاً من ذلك", inSignInGo: "سجّل الدخول وتابع", inJoinGo: "أنشئ الحساب وتابع", inBack: "رجوع", inToJoin: "جديد هنا؟ أنشئ حساباً", inToSignIn: "لديك حساب؟ سجّل الدخول", inWelcome: "دخلت إلى حسابك، وطلبك كما تركته.", inSentTitle: "افتح بريدك", inSent: "أرسلنا رابط التأكيد إلى {email}. افتحه ثم سجّل الدخول هنا، وطلبك يبقى مفتوحاً. أو تابع كضيف.", inSentPaid: "أرسلنا رابط التأكيد إلى {email}. افتحه ثم سجّل الدخول، فتُضاف نقاط هذا الطلب إلى حسابك.", inSignInNow: "أكّدت بريدي: سجّل الدخول", whoGuestNote: "كضيف تدفع السعر نفسه ويصلك الطلب بالطريقة نفسها. النقاط للأعضاء فقط، ولتحصل على نقاط هذا الطلب لاحقاً سجّل عضويتك بالبريد الإلكتروني نفسه.", joinBtn: "انضم واجمع نقاط هذا الطلب", cjEarns: "يكسبك هذا الطلب", cjPoints: "{n} نقطة", cjTitle: "احتفظ بها: انضم إلى المجلس", cjTitleNoPts: "احتفظ بنقاط هذا الطلب: انضم إلى المجلس", cjText: "نقاطك وطلباتك و«اطلب مرة أخرى» في زيارتك القادمة. اسمك ورقم جوالك معبّآن، ولا ينقص إلا كلمة مرور.", cjOffers: "أرسلوا لي عروض أزال وأخبارها بالبريد والرسائل. اختياري.", cjJoinPts: "انضم واحتفظ بـ{n} نقطة", cjLater: "ليس الآن", cjTiny: "تستطيع إيقاف العروض متى شئت من صفحة المجلس.", e_phone: "تحقّق من رقم جوالك (10 أرقام، أو + ورمز الدولة).", e_phone_required: "اكتب رقم جوالك.", e_invalid_phone: "تحقّق من رقم جوالك (10 أرقام، أو + ورمز الدولة).", signedAs: "تطلب بحسابك {email}",
      phName: "اسمك", phEmail: "البريد الإلكتروني", hintEmail: "لإيصالك", phPhone: "رقم الجوال", hintPhone: "ليتصل بك المطبخ",
      note: "ملاحظة للمطبخ (اختياري)", notePh: "حساسية، حار أقل، خبز إضافي…",
      card: "رقم البطاقة (بطاقات تجريبية فقط)", cardHelp: "بطاقات تجريبية: 4242 4242 4242 4242 تدفع · 4000 0000 0000 0002 تُرفض · 4000 0000 0000 9995 رصيدها غير كافٍ.",
      pay: "ادفع {total}", payPlain: "اطلب وادفع", working: "لحظة…",
      paid: "تم الدفع. طلبك جاهز الساعة {time}. رمز الاستلام {code}.",
      declined: "رُفضت البطاقة. نحفظ طلبك 15 دقيقة، فجرّب بطاقة تجريبية أخرى.", insufficient: "الرصيد غير كافٍ. نحفظ طلبك 15 دقيقة، فجرّب بطاقة تجريبية أخرى.",
      e_not_test_card: "تعمل هنا أرقام البطاقات التجريبية المعروضة فقط.", e_name: "اكتب اسمك.", e_email: "تحقّق من بريدك الإلكتروني.",
      e_slot_full: "امتلأ هذا الوقت للتو. اختر وقتاً آخر.", e_closed: "الطلبات مغلقة في هذا الوقت. اختر وقتاً آخر.", e_too_soon: "اقترب هذا الوقت كثيراً. اختر وقتاً آخر.",
      e_item_unavailable: "صنف في طلبك لم يعد متاحاً.", e_item_gone: "{dishes}: غير متاح الآن، فأخرجناه من طلبك. راجع المجموع وحاول مرة أخرى.", e_orders_paused: "لا نستقبل طلبات الآن، ولم يُخصم شيء. حاول بعد قليل.", e_rate_limited: "عندك طلبات كثيرة لم تُدفع بعد. انتظر بضع دقائق.",
      e_payment_window_expired: "انتهت مهلة هذا الطلب قبل الدفع. ابدأ من جديد.", e_payments_not_in_test_mode: "الدفع متوقف الآن. لم يُخصم شيء.",
      e_note_too_long: "الملاحظة أطول من 500 حرف. اختصرها قليلاً.", e_network: "مشكلة في الاتصال. تأكّد من الشبكة وحاول مرة أخرى، ولن يُخصم منك مرتين.",
      e_error: "حدث خطأ. لم يُخصم شيء. حاول مرة أخرى.",
      ptsTitle: "نقاط المجلس", ptsBalance: "رصيدك {points} نقطة.", ptsNone: "لا أريد استخدام النقاط", ptsUse: "استخدم {points} نقطة: خصم {amount}",
      ptsNext: "أول مكافأة لك خصم {amount}، تصلها عند {points} نقطة.", ptsNextMore: "مكافأتك التالية خصم {amount}، تصلها عند {points} نقطة.", ptsMinOrder: "نقاطك تخصم {amount} من أي طلب قيمته {amount} أو أكثر.",
      e_points_insufficient: "تغيّر رصيد نقاطك. اختر من جديد.", e_invalid_redeem: "هذه المكافأة غير متاحة. اختر من جديد.", e_redeem_exceeds_order: "المكافأة أكبر من قيمة هذا الطلب. اختر مكافأة أصغر.", e_redeem_members_only: "سجّل دخولك لتستخدم نقاطك.",
      tipTitle: "إكرامية للمطبخ", tipNone: "بدون إكرامية", tipRate: "{pct}% · {amount}",
      tipNoTax: "تُضاف الإكرامية بعد الضريبة، ولا تُفرض عليها ضريبة HST.",
      e_invalid_tip: "هذه الإكرامية ليست من الخيارات المتاحة. اختر من جديد.",
      e_tip_exceeds_order: "الإكرامية أكبر من قيمة الطلب. اختر مبلغاً أصغر.",
      e_tip_unavailable: "الإكرامية غير متاحة بعد، ولم يُخصم أي مبلغ.",
      rcTitle: "الإيصال", rcHst: "رقم HST: {number}", rcHstPending: "رقم HST: يضيفه المطعم لاحقاً.",
      rcSubtotal: "المجموع الفرعي", rcDiscount: "مكافأة النقاط", rcTax: "ضريبة HST {pct}% على {base}", rcTip: "الإكرامية", rcTipRate: "الإكرامية ({pct}%)",
      rcTotal: "المبلغ المدفوع", rcNoTaxOnTip: "لا تُفرض ضريبة HST على الإكرامية.", rcOrder: "رمز الاستلام {code}",
      rcPickup: "جاهز في {time}", rcPaid: "مدفوع", rcUnpaid: "غير مدفوع", rcQty: "× {n}",
      textStripe: "الدفع تجريبي على صفحة Stripe الآمنة. استخدم البطاقة التجريبية 4242 4242 4242 4242 بأي تاريخ مستقبلي وأي رمز CVC، ولن تُنقل أي أموال حقيقية.",
      payStripe: "تابع إلى الدفع الآمن", payStripeTotal: "تابع إلى الدفع الآمن · {total}", stripeGoing: "نفتح صفحة الدفع الآمنة من Stripe…",
      stripeChecking: "وصل الدفع إلى Stripe. نؤكّد طلبك الآن…", stripePending: "ما زالت Stripe تؤكّد دفعتك. رمز الاستلام {code}، وتتحدّث هذه الصفحة حين يتأكّد الدفع.",
      stripeCancelled: "لم يكتمل الدفع ولم يُخصم شيء. طلبك ما زال في سلتك.",
      totalChanged: "صار مجموع هذا الطلب {total}. لم يُخصم شيء. راجعه، ثم اضغط الزر لتدفعه.",
      e_price_changed: "تغيّر سعر في طلبك. راجع طلبك وحاول مجدداً. لم يُخصم شيء.",
      e_option_unavailable: "أحد اختياراتك لطبق لم يعد متاحاً. أزل الطبق وأضفه من جديد.",
      e_options_required: "طبق في طلبك يحتاج إلى اختيار (مثل الحجم). أزله وأضفه من جديد.",
      e_options_too_many: "طبق في طلبك فيه إضافات أكثر من المسموح. أزله وأضفه من جديد.",
      e_invalid_options: "تعذّرت قراءة اختيارات طبق في طلبك. أزله وأضفه من جديد.",
      e_stripe_unavailable: "تعذّر فتح صفحة الدفع الآمنة. لم يُخصم شيء. حاول مجدداً.",
      e_stripe_test_key_missing: "الدفع الإلكتروني لم يُجهَّز بعد. لم يُخصم شيء.", e_payments_not_in_stripe_test_mode: "الدفع الإلكتروني متوقف الآن. لم يُخصم شيء.",
      e_already_paid: "هذا الطلب مدفوع بالفعل.", e_order_closed: "لم يعد ممكناً دفع هذا الطلب. ابدأ من جديد.",
      rcUnavailable: "لم يتمكّن الإيصال من التحميل. طلبك مُسجَّل، والرمز أعلاه هو ما يحتاجه الكاونتر."  },
  };
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const locOf = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const L = (k, vars) => { let s = S[lang()][k] || S.en[k] || k; for (const v in vars || {}) s = s.split("{" + v + "}").join(vars[v]); return s.replace(/\.\./g, "."); };
  // Same bidi rule as script.js (F-WALK-3): in Arabic every price is a left-to-right isolate.
  const tg = (k) => (typeof t === "function" ? t(k) : k); // script.js's translator: the member page's own auth strings
  const money = (c) => { const s = new Intl.NumberFormat(locOf(), { style: "currency", currency: "CAD" }).format(c / 100); return lang() === "ar" ? "\u2066" + s.replace(/\u200f/g, "") + "\u2069" : s; };
  const timeOf = (iso) => new Intl.DateTimeFormat(locOf(), { hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" }).format(new Date(iso));

  // Stage 2 (staging test): every "preview / nothing is sent" line becomes the honest test-mode line, in EN and FR.
  for (const [from, to] of [["cartDisclaimer", "cartDisclaimerTest"], ["menuIntro", "menuIntroTest"]]) {
    document.querySelectorAll(`[data-i18n="${from}"]`).forEach((el) => { el.dataset.i18n = to; if (typeof t === "function" && t(to)) el.textContent = t(to); });
  }

  const modal = document.getElementById("checkoutModal");
  const panel = modal && modal.querySelector(".checkout-panel");
  const oldBtn = document.getElementById("placeDemoOrder");
  if (!panel || !oldBtn) return;
  const btn = oldBtn.cloneNode(false); // drops the preview handler
  btn.id = "placeOrder"; btn.type = "button";
  oldBtn.replaceWith(btn);

  const box = document.createElement("div");
  box.className = "checkout-live";
  // F-OWN-20 (owner 18:58): a signed-out customer is first TOLD the options: sign in, create an account, or continue
  // as a guest (with the guest's points consequence stated before the fields). Signed-in customers never see it.
  box.innerHTML = '<div id="coFields"><div class="co-sec-head"><span id="coDetailsTitle"></span><button type="button" class="co-who-back" id="coWhoBack" hidden></button></div>' +
    '<p class="co-signed" id="coSigned" hidden></p>' +
    '<div class="co-guest" id="coGuest" hidden><label for="coName" class="visually-hidden"></label><div class="co-in"><input id="coName" autocomplete="name" maxlength="80"><span class="co-in-hint" aria-hidden="true"><span class="co-in-long"></span><span class="co-in-short"></span></span></div><label for="coEmail" class="visually-hidden"></label><div class="co-in"><input id="coEmail" type="email" autocomplete="email" maxlength="254"><span class="co-in-hint" aria-hidden="true"><span class="co-in-long"></span><span class="co-in-short"></span></span></div></div>' +
    '<label for="coPhone" class="visually-hidden"></label><div class="co-in"><input id="coPhone" type="tel" dir="ltr" autocomplete="tel" maxlength="24"><span class="co-in-hint" aria-hidden="true"><span class="co-in-long"></span><span class="co-in-short"></span></span></div>' +
    '<button type="button" class="co-note-add" id="coNoteAdd" aria-controls="coNoteRow" aria-expanded="false"></button>' +
    '<div class="co-note-row" id="coNoteRow" hidden><label for="coNote"></label><textarea id="coNote" maxlength="500" rows="2"></textarea></div>' +
    '<label for="coCard"></label><input id="coCard" inputmode="numeric" autocomplete="off" maxlength="23" spellcheck="false"><p class="co-help" id="coCardHelp"></p></div>' +
    '';
  // #48 (owner-approved concept 2026-12-03): items and pickup come first (script.js), then points and tip, then the
  // details, then ONE summary, the error line, and the button (in the sticky footer) carrying the same amount.
  const extras = document.createElement("div"); extras.className = "co-extras";
  extras.innerHTML = '<section class="co-points" id="coPoints" hidden aria-labelledby="coPtsTitle"><p class="co-sec-head" id="coPtsTitle"></p>' +
    '<div class="co-pts-line"><div class="co-pts-text"><b id="coPtsUse"></b><span id="coPtsBalance"></span></div>' +
    '<div class="co-pts-steps" id="coPtsSteps"><button type="button" class="co-pts-step" id="coPtsLess">−</button><button type="button" class="co-pts-step" id="coPtsMore">+</button></div></div>' +
    '<p class="co-help" id="coPtsNext" hidden></p><p class="visually-hidden" id="coPtsLive" aria-live="polite"></p></section>' +
    '<fieldset class="co-tip" id="coTip" hidden><legend id="coTipTitle"></legend><div id="coTipChoices"></div><p class="co-help" id="coTipNoTax"></p></fieldset>';
  const foot = panel.querySelector(".co-foot") || btn.parentNode;
  const totalsEl = document.getElementById("checkoutTotals");
  const pickupEl = document.getElementById("pickup");
  if (pickupEl) pickupEl.after(extras); else foot.before(extras);
  extras.after(box);
  const errEl = document.createElement("p"); errEl.className = "co-error"; errEl.id = "coError"; errEl.setAttribute("role", "alert");
  if (totalsEl) { box.after(totalsEl); totalsEl.after(errEl); } else box.after(errEl);
  const testLine = document.createElement("p"); testLine.className = "co-testline"; btn.after(testLine);
  // T-22 / F-OWN-21 (owner): signing in and joining happen HERE, inside the sheet. Nothing navigates; the cart, the
  // pickup time and the note never leave the page. One panel serves sign-in and join (rows shown per mode).
  const authBox = document.createElement("div");
  authBox.className = "co-auth"; authBox.id = "coAuth"; authBox.hidden = true;
  authBox.innerHTML = '<p class="co-who-title" id="coAuthTitle" tabindex="-1"></p>' +
    '<form class="co-auth-form" id="coAuthForm" novalidate>' +
    '<div class="co-auth-row" id="coAuthNameRow"><label for="coAuthName"></label><input id="coAuthName" autocomplete="name" maxlength="80"></div>' +
    '<div class="co-auth-row"><label for="coAuthEmail"></label><input id="coAuthEmail" type="email" dir="ltr" autocomplete="email" maxlength="254"><p class="co-help" id="coAuthLocked" hidden></p></div>' +
    '<div class="co-auth-row" id="coAuthPhoneRow"><label for="coAuthPhone"></label><input id="coAuthPhone" type="tel" dir="ltr" autocomplete="tel" maxlength="24"></div>' +
    '<div class="co-auth-row"><label for="coAuthPassword"></label><input id="coAuthPassword" type="password" autocomplete="current-password"></div>' +
    '<p class="co-error" id="coAuthMsg" role="alert"></p>' +
    '<button type="submit" class="button button-gold co-auth-submit" id="coAuthSubmit"></button></form>' +
    '<p class="co-auth-sent" id="coAuthSent" role="status" hidden></p>' +
    '<div class="co-auth-links"><button type="button" class="co-who-back" id="coAuthSwitch"></button>' +
    '<button type="button" class="co-who-back" id="coAuthGuest" hidden></button>' +
    '<button type="button" class="co-who-back" id="coAuthBack"></button></div>';
  // Signing in happens where the details are: the panel takes their place, everything above it stays as it was.
  box.before(authBox);
  const $ = (id) => document.getElementById(id);
  const msg = $("checkoutMessage");
  let guestMode = true, busy = false, ptsOpts = null, redeem = 0;
  // D27(c): the points choice is kept for this tab and checked again against the server's options on reopen.
  // It waits in keptRedeem until the member's options are known, so the loading moment (signed out, no options yet)
  // hides the line without forgetting the choice.
  let keptRedeem = null;
  try { keptRedeem = Math.max(0, Number(root.sessionStorage.getItem("azal-co-redeem")) || 0) || null; } catch {}
  // The pickup choice too (live checkout only: the preview promises to store nothing). script.js checks it again on
  // reopen; a time that has passed is replaced by the nearest one, and the sheet says so.
  try { const k = root.sessionStorage.getItem("azal-co-pickup"); if (k && typeof pickupState !== "undefined" && pickupState.keep == null) pickupState.keep = k; } catch {}
  document.addEventListener("change", (e) => { if (e.target && e.target.name === "pickup") { try { root.sessionStorage.setItem("azal-co-pickup", e.target.value); } catch {} } });
  // T-30: tipRates stays null until the server states which rates the owner offers; while it is null the
  // section is not shown at all, so no guest is offered a tip the server would refuse.
  let tipRates = null, tipBps = 0;
  // 0023: "test" = fake test cards on this page (pay_order_test); "stripe_test" = Stripe's hosted page in test
  // mode; "off" = the server takes no payments. Until the server answers, the page keeps today's test flow.
  let payMode = "test";
  const stripeMode = () => payMode === "stripe_test";
  // Inline auth state: authMode null | "signin" | "join" | "sent" (join done, email confirmation pending);
  // authFrom "who" (the choice) | "guest" (the guest form's link) | "paid" (after a guest order); lockedEmail = that order's.
  let signedEmail = "";
  let authMode = null, authFrom = "who", lockedEmail = "", authBusy = false, sentTo = "", authGen = 0, welcome = "";
  const nf = () => new Intl.NumberFormat(locOf());
  const subtotalNow = () => { try { return cartTotals([...cart.entries()]).sub; } catch { return 0; } };
  const setRedeem = (pts, cents, keep = true) => { redeem = pts; root.AZAL_REDEEM_CENTS = cents; if (keep) { keptRedeem = null; try { root.sessionStorage.setItem("azal-co-redeem", String(pts)); } catch {} } try { if (typeof renderCart === "function") renderCart(); } catch {} };
  // Members only. Every control shown here works: unaffordable rewards are not shown as options (no dead radios), only
  // as the next goal. If the server has no redeem_options (0006 not applied) the section stays hidden.
  // D31 (owner, 2026-12-02): ONE compact line, "Use points · $10.00 / You have 14,750 · using 10,000", with − and + on
  // the same line stepping through the server's own options ($10 steps, capped by balance and by this order). Both
  // buttons say in words what they do; each is disabled at its end. Members only, and only with server options.
  function paintPoints() {
    const fs = $("coPoints"); if (!fs) return;
    if (guestMode || !ptsOpts) { fs.hidden = true; if (redeem || root.AZAL_REDEEM_CENTS) setRedeem(0, 0, false); return; }
    const v = redeemView(ptsOpts, subtotalNow());
    if (!v.any) { fs.hidden = true; if (redeem || root.AZAL_REDEEM_CENTS) setRedeem(0, 0); return; } // CX-3: never keep a hidden reward
    fs.hidden = false;
    const steps = [{ points: 0, cents: 0 }].concat(v.usable);
    if (keptRedeem != null) { redeem = keptRedeem; keptRedeem = null; }
    let at = steps.findIndex((x) => x.points === redeem);
    if (at < 0) { at = 0; setRedeem(0, 0); }
    else if ((Number(root.AZAL_REDEEM_CENTS) || 0) !== steps[at].cents) setRedeem(steps[at].points, steps[at].cents);
    const cur = steps[at], bal = nf().format(v.balance);
    fs.dataset.points = String(cur.points); fs.dataset.steps = String(steps.length - 1);
    $("coPtsTitle").textContent = L("ptsTitle");
    $("coPtsUse").textContent = cur.points ? tg("ptsUsing").replace("{amount}", money(cur.cents)) : tg("ptsUseLine");
    $("coPtsBalance").textContent = cur.points ? tg("ptsHaveUsing").replace("{points}", bal).replace("{used}", nf().format(cur.points)) : tg("ptsHave").replace("{points}", bal);
    const usable = v.usable.length > 0;
    $("coPtsSteps").hidden = !usable;
    const less = $("coPtsLess"), more = $("coPtsMore");
    const stepCents = usable ? v.usable[0].cents : 0;
    less.disabled = at === 0; more.disabled = at >= steps.length - 1;
    less.setAttribute("aria-label", tg("ptsLess").replace("{amount}", money(stepCents)));
    more.setAttribute("aria-label", tg("ptsMore").replace("{amount}", money(stepCents)));
    less.onclick = () => movePoints(steps, at - 1); more.onclick = () => movePoints(steps, at + 1);
    const nx = $("coPtsNext");
    // CX-2: enough points but an order smaller than the smallest reward: say what unlocks it (no blank box).
    const minOrder = !usable && v.min ? v.min : null;
    const showNext = minOrder || (!usable && v.next);
    nx.hidden = !showNext;
    if (minOrder) nx.textContent = L("ptsMinOrder", { amount: money(minOrder.cents) });
    else if (showNext) nx.textContent = L(v.first ? "ptsNext" : "ptsNextMore", { points: nf().format(v.next.points), amount: money(v.next.cents) });
  }
  function movePoints(steps, i) {
    if (i < 0 || i >= steps.length) return;
    if (co.order) { co.reset(); unlock(); }
    setRedeem(steps[i].points, steps[i].cents); paint();
    $("coPtsLive").textContent = $("coPtsUse").textContent;
    const b = $(i === 0 ? "coPtsMore" : i === steps.length - 1 ? "coPtsLess" : null); if (b && document.activeElement && document.activeElement.disabled) b.focus();
  }
  // T-30. The food is the subtotal less any points reward: the same base the server uses, so the amount
  // shown next to a rate is the amount that will be charged. Choosing a rate after an order has been placed
  // resets that order, exactly as choosing a reward does, because the tip is part of what was placed.
  const foodNow = () => Math.max(0, subtotalNow() - (Number(root.AZAL_REDEEM_CENTS) || 0));
  function paintTip() {
    const fs = $("coTip"); if (!fs) return;
    const rates = Array.isArray(tipRates) ? tipRates.filter((r) => Number.isSafeInteger(r) && r >= 0 && r <= 10000) : [];
    const food = foodNow();
    if (rates.length < 2 || food <= 0) { fs.hidden = true; if (tipBps) { tipBps = 0; } return; }
    fs.hidden = false;
    $("coTipTitle").textContent = L("tipTitle");
    $("coTipNoTax").textContent = L("tipNoTax");
    if (!rates.includes(tipBps)) tipBps = 0;
    const wrap = $("coTipChoices"); wrap.replaceChildren();
    for (const r of rates) {
      const id = "coTip" + r, lab = document.createElement("label"), input = document.createElement("input");
      input.type = "radio"; input.name = "coTip"; input.id = id; input.value = String(r); input.checked = tipBps === r;
      input.addEventListener("change", () => { if (co.order) { co.reset(); unlock(); } tipBps = r; paint(); });
      lab.className = "co-tip-choice"; lab.htmlFor = id;
      const amount = tipAmount(food, r);
      lab.append(input, document.createTextNode(" " + (r === 0 ? L("tipNone") : L("tipRate", { pct: nf().format(r / 100), amount: money(amount) }))));
      wrap.append(lab);
    }
  }
  async function loadTip() {
    tipRates = null;
    try { const o = await co.tipOptions(); const r = o && o.rates_bps; if (Array.isArray(r)) tipRates = r.map(Number); } catch { tipRates = null; }
    paintTip();
  }
  async function loadPoints() {
    ptsOpts = null;
    if (!guestMode) { try { ptsOpts = await co.options(); } catch { ptsOpts = null; } }
    paintPoints();
  }

  const kicker = panel.querySelector("[data-i18n='demoOnly']"), title = $("checkoutTitle");
  const intro = panel.querySelector("[data-i18n='checkoutText']"), demoNote = panel.querySelector("[data-i18n='demoPickupOnly']");

  // D28 (owner, 2026-12-02): guest first. No "How would you like to order?" wall: the details are there at once, with a
  // quiet "Have an account? Sign in instead" beside their heading. While the sign-in panel is open it takes their place.
  function paintWho() {
    if (box.hidden) return; // the success state owns the sheet until it is reopened
    const inAuth = Boolean(authMode) && authFrom !== "paid";
    $("coFields").hidden = inAuth; btn.hidden = inAuth;
    $("coDetailsTitle").textContent = tg("sheetDetails");
    $("coWhoBack").textContent = L("whoBack"); $("coWhoBack").hidden = !guestMode;
  }
  // One amount (D27b): what the button says is what the summary says, from the same figures (script.js
  // checkoutAmounts). Once the server has priced the order, its total is the one shown, in both places.
  function amountNow() {
    if (co.order && Number.isFinite(Number(co.order.total_cents))) return Number(co.order.total_cents);
    try { return checkoutAmounts().grand; } catch { return 0; }
  }
  function paintBtn() {
    btn.textContent = busy ? L(redirecting ? "stripeGoing" : "working") : tg("payTotal").replace("{total}", money(amountNow()));
  }
  // Once the server has priced the order, the summary shows the server's own figures, so summary and button agree.
  function paintServerTotals() {
    const o = co.order; if (!o || !totalsEl || !Number.isFinite(Number(o.total_cents))) return;
    const row = (k, c, cls) => '<div class="total-line' + (cls ? " " + cls : "") + '"><span>' + esc(tg(k)) + "</span><strong>" + esc(c) + "</strong></div>";
    const n = (k) => Number(o[k]) || 0;
    totalsEl.innerHTML = row("subtotal", money(n("subtotal_cents"))) + (n("discount_cents") ? row("pointsLine", "\u2212" + money(n("discount_cents")), "total-points") : "") +
      row("hst", money(n("tax_cents"))) + (n("tip_cents") ? row("tipLine", money(n("tip_cents")), "total-tip") : "") + row("total", money(n("total_cents")), "total-grand");
  }
  root.AZAL_ON_CART = () => {
    if (co.order && placedSig !== sig()) { co.reset(); unlock(); }
    if (co.order) paintServerTotals();
    paintBtn();
  };
  function syncTip() {
    const fs = $("coTip"); const cents = fs && !fs.hidden && tipBps ? tipAmount(foodNow(), tipBps) : 0;
    if ((Number(root.AZAL_TIP_CENTS) || 0) !== cents) { root.AZAL_TIP_CENTS = cents; try { if (typeof renderCart === "function") renderCart(); } catch {} }
  }
  function paint() {
    if (kicker) kicker.textContent = tg("cartKicker");
    if (title) title.textContent = tg("cartTitle");
    if (intro) intro.hidden = true;
    if (demoNote) demoNote.hidden = true;
    testLine.textContent = tg("cartDisclaimerTest");
    const noteAdd = $("coNoteAdd"), noteRow = $("coNoteRow");
    if ($("coNote").value) noteRow.hidden = false;
    noteAdd.textContent = tg("noteAdd"); noteAdd.hidden = !noteRow.hidden;
    box.querySelector("label[for=coName]").textContent = L("guestName");
    box.querySelector("label[for=coEmail]").textContent = L("guestEmail");
    box.querySelector("label[for=coPhone]").textContent = L(guestMode ? "phone" : "phoneMember");
    // #48 concept: the field says what it is inside it (the full words stay in the label for screen readers); the
    // short name stays visible on the right once the field is filled, so a filled field never loses its name.
    [["coName", "phName", "", "phName"], ["coEmail", "phEmail", "hintEmail", "phEmail"], ["coPhone", "phPhone", "hintPhone", "phPhone"]].forEach(([id, ph, long, short]) => {
      const el = $(id), wrap = el.parentNode; el.placeholder = L(ph);
      wrap.querySelector(".co-in-long").textContent = long ? L(long) : ""; wrap.querySelector(".co-in-short").textContent = L(short);
    });
    box.querySelector("label[for=coNote]").textContent = L("note");
    $("coNote").placeholder = L("notePh");
    box.querySelector("label[for=coCard]").textContent = L("card");
    // On Stripe's page the card is typed THERE: this page shows no card field at all.
    box.querySelector("label[for=coCard]").hidden = $("coCard").hidden = $("coCardHelp").hidden = stripeMode();
    $("coCard").setAttribute("aria-describedby", "coCardHelp");
    $("coCardHelp").textContent = L("cardHelp");
    paintPoints();
    paintTip();
    syncTip();
    paintBtn();
    paintWho();
    paintAuth();
    $("coSigned").textContent = guestMode ? "" : (welcome ? welcome + " " : "") + L("signedAs", { email: signedEmail });
  }
  function paintAuth() {
    authBox.hidden = !authMode;
    if (!authMode) return;
    const join = authMode === "join", sent = authMode === "sent";
    $("coAuthTitle").textContent = L(join || (sent && authFrom === "paid") ? "whoJoin" : sent ? "inSentTitle" : "whoSignIn");
    $("coAuthForm").hidden = sent;
    $("coAuthNameRow").hidden = !join; $("coAuthPhoneRow").hidden = !join;
    // Labels are set on every paint, so a language switch keeps what was typed.
    authBox.querySelector("label[for=coAuthName]").textContent = tg("authName");
    authBox.querySelector("label[for=coAuthEmail]").textContent = tg("authEmail");
    authBox.querySelector("label[for=coAuthPhone]").textContent = tg("authPhone");
    authBox.querySelector("label[for=coAuthPassword]").textContent = tg("authPassword");
    $("coAuthPassword").autocomplete = join ? "new-password" : "current-password";
    const locked = join && Boolean(lockedEmail);
    $("coAuthEmail").readOnly = locked; if (locked) $("coAuthEmail").value = lockedEmail;
    $("coAuthLocked").hidden = !locked; $("coAuthLocked").textContent = tg("authJoinLocked");
    $("coAuthSubmit").textContent = authBusy ? L("working") : L(join ? "inJoinGo" : "inSignInGo");
    $("coAuthSubmit").disabled = authBusy;
    $("coAuthSent").hidden = !sent;
    $("coAuthSent").textContent = sent ? L(authFrom === "paid" ? "inSentPaid" : "inSent", { email: sentTo }) : "";
    // Every state has a way on: switch sign-in <-> join, continue as guest (before an order), and back.
    $("coAuthSwitch").textContent = L(sent ? "inSignInNow" : join ? "inToSignIn" : "inToJoin");
    $("coAuthSwitch").hidden = authFrom === "paid" && !sent;
    $("coAuthGuest").hidden = authFrom === "paid" || !guestMode;
    $("coAuthGuest").textContent = L("whoGuest");
    $("coAuthBack").textContent = L("inBack");
  }
  // T-30 (owner, 2026-11-29): the receipt. Every figure comes from azal_receipt(), never from the page's
  // own arithmetic, and the HST registration number is printed as the law asks. If the restaurant has not
  // supplied that number yet the receipt says so plainly instead of printing anything invented.
  function receiptNode(rc) {
    const l = lang(), b = rc.branch || {}, m = rc.money || {}, o = rc.order || {}, lines = Array.isArray(rc.lines) ? rc.lines : [];
    const sec = document.createElement("section");
    sec.className = "co-receipt"; sec.id = "coReceipt";
    const h = document.createElement("h3"); h.textContent = L("rcTitle"); sec.append(h);
    const who = document.createElement("p"); who.className = "co-rc-who";
    const bname = (l === "ar" && b.name_ar) || (l === "fr" && b.name_fr) || b.name_en || "";
    who.textContent = [bname, b.address_line, b.postal_code, b.city, b.public_phone].filter(Boolean).join(" · ");
    sec.append(who);
    const hst = document.createElement("p");
    hst.className = "co-rc-hst" + (b.hst_number ? "" : " co-rc-hst-pending");
    hst.textContent = b.hst_number ? L("rcHst", { number: b.hst_number }) : L("rcHstPending");
    if (b.hst_number) hst.dir = "ltr";
    sec.append(hst);
    const ul = document.createElement("ul"); ul.className = "co-rc-lines";
    for (const it of lines) {
      const li = document.createElement("li");
      const nm = (l === "ar" && it.name_ar) || (l === "fr" && it.name_fr) || it.name_en || "";
      const q = document.createElement("span"); q.className = "co-rc-item";
      q.textContent = nm + " " + L("rcQty", { n: nf().format(Number(it.quantity) || 0) });
      // 0023: the options chosen for the dish, as the order recorded them.
      const ops = Array.isArray(it.options) ? it.options : [];
      if (ops.length) {
        const sm = document.createElement("small"); sm.className = "co-rc-options";
        sm.textContent = ops.map((x) => ((l === "ar" && x.name_ar) || (l === "fr" && x.name_fr) || x.name_en || "") + (Number(x.quantity) > 1 ? " \u00d7\u00a0" + nf().format(Number(x.quantity)) : "")).join(" \u00b7 ");
        q.append(document.createElement("br"), sm);
      }
      const amt = document.createElement("span"); amt.className = "co-rc-amount"; amt.textContent = money(Number(it.line_total_cents) || 0);
      li.append(q, amt); ul.append(li);
    }
    if (lines.length) sec.append(ul);
    const dl = document.createElement("dl"); dl.className = "co-rc-money";
    const row = (label, value, cls) => {
      const dt = document.createElement("dt"); dt.textContent = label;
      const dd = document.createElement("dd"); dd.textContent = value;
      if (cls) { dt.className = cls; dd.className = cls; }
      dl.append(dt, dd);
    };
    const pct = nf().format((Number(m.tax_rate_bps) || 0) / 100);
    row(L("rcSubtotal"), money(Number(m.subtotal_cents) || 0));
    if (Number(m.discount_cents) > 0) row(L("rcDiscount"), "\u2212" + money(Number(m.discount_cents)));
    row(L("rcTax", { pct, base: money(Number(m.taxable_cents) || 0) }), money(Number(m.tax_cents) || 0));
    if (Number(m.tip_cents) > 0) {
      row(Number(m.tip_bps) > 0 ? L("rcTipRate", { pct: nf().format(Number(m.tip_bps) / 100) }) : L("rcTip"), money(Number(m.tip_cents)));
    }
    row(L("rcTotal"), money(Number(m.total_cents) || 0), "co-rc-total");
    sec.append(dl);
    if (Number(m.tip_cents) > 0) { const n = document.createElement("p"); n.className = "co-help"; n.textContent = L("rcNoTaxOnTip"); sec.append(n); }
    const foot = document.createElement("p"); foot.className = "co-rc-foot";
    const bits = [];
    if (o.order_code != null) bits.push(L("rcOrder", { code: String(o.order_code) }));
    if (o.pickup_at) bits.push(L("rcPickup", { time: timeOf(o.pickup_at) }));
    bits.push(L(o.payment_status === "paid" ? "rcPaid" : "rcUnpaid"));
    foot.textContent = bits.join(" · ");
    sec.append(foot);
    return sec;
  }
  async function showReceipt(orderId, guestEmail) {
    const old = $("coReceipt"); if (old) old.remove();
    let rc = null, missing = false;
    try { rc = await co.receipt(orderId, guestEmail || null); }
    catch (e) { rc = null; missing = (e && e.status) === 404; }   // 404: a server without 0021 has no azal_receipt
    // A server that cannot produce a receipt yet says nothing about one: the paid confirmation and the
    // pickup code stand on their own. Only a receipt that SHOULD have come and did not is reported.
    if (!rc && missing) return;
    const node = rc && rc.money ? receiptNode(rc) : (() => { const p2 = document.createElement("p"); p2.className = "co-help co-rc-missing"; p2.id = "coReceipt"; p2.textContent = L("rcUnavailable"); return p2; })();
    if (msg) msg.after(node); else panel.append(node);
  }

  async function prepare() {
    let s = null; try { s = auth && (await auth.session()); } catch {}
    guestMode = !s; signedEmail = (s && s.user && s.user.email) || "";
    $("coGuest").hidden = !guestMode;
    $("coSigned").hidden = guestMode;
    // Members: the profile mobile (0008) is filled in; changing it here applies to this order only.
    if (s && !$("coPhone").value) { try { const st = auth && (await auth.state()); if (st && st.phone) $("coPhone").value = st.phone; } catch {} }
    paint();
    await loadPoints();
    await loadTip();
    try { const m = await co.paymentsMode(); if (m) payMode = m; } catch { /* keep the current flow */ }
    paint();
  }
  const PENDING = "azal-stripe-pending";
  let redirecting = false;
  const unlock = () => { $("coName").disabled = $("coEmail").disabled = $("coPhone").disabled = false; };
  const showError = (code) => { $("coError").textContent = L("e_" + code) === "e_" + code ? L("e_error") : L("e_" + code); };

  const sig = () => { try { return JSON.stringify([...cart.entries()].sort()) + "|" + (pickupState.choice || "") + "|" + redeem + "|" + tipBps; } catch { return ""; } };
  let placedSig = "";
  document.getElementById("checkoutButton")?.addEventListener("click", () => { if (co.order && placedSig !== sig()) { co.reset(); unlock(); } $("coError").textContent = ""; if (msg) msg.textContent = ""; prepare(); });
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  btn.addEventListener("click", async () => {
    if (busy) return;
    $("coError").textContent = "";
    let guest = null;
    if (guestMode) {
      const g = validateGuest($("coName").value, $("coEmail").value);
      if (!g.ok) { showError(g.field); $(g.field === "name" ? "coName" : "coEmail").focus(); return; }
      guest = { name: g.name, email: g.email };
    }
    const rawPhone = $("coPhone").value.trim();
    const phone = rawPhone ? normalizePhone(rawPhone) : null;
    if (guestMode && !rawPhone) { showError("phone_required"); $("coPhone").focus(); return; }
    if (rawPhone && !phone) { showError("phone"); $("coPhone").focus(); return; }
    if (!stripeMode() && !cardToToken($("coCard").value)) { showError("not_test_card"); $("coCard").focus(); return; }
    busy = true; paint();
    try {
      // script.js keeps `cart` and `pickupState` as top-level bindings shared across classic scripts.
      const c = typeof cart !== "undefined" ? cart : null;
      const oc = typeof cartForOrder === "function" ? cartForOrder() : c;
      if (typeof pickupState !== "undefined" && pickupState.pending) await pickupState.pending; // the list is still loading
      const ps = typeof pickupState !== "undefined" ? pickupState : { choice: "asap", plan: { day: "today" } };
      placedSig = sig();
      // D27(b): the amount on the button is the amount charged. If the server prices the order differently (a price
      // changed since the menu loaded), nothing is paid: the sheet shows the server's figures and asks again.
      const expected = co.order ? null : amountNow();
      await co.place({ cart: oc, choice: ps.choice || "asap", day: ps.plan && ps.plan.day, date: ps.plan && ps.plan.date, note: $("coNote").value, guest, nowMs: Date.now(), redeem: guest ? 0 : redeem, phone, tipBps });
      $("coName").disabled = $("coEmail").disabled = $("coPhone").disabled = true; // the order is tied to these details now
      // 0023: a cart with options must come back at the price the guest saw. A server still on place_order v4
      // takes the same arguments but ignores options, so it would price a Half chicken as a Quarter: stop
      // before any payment instead of charging something the guest did not choose.
      if (c && [...c.keys()].some((k) => String(k).includes("~")) && Number(co.order.subtotal_cents) !== subtotalNow()) {
        throw Object.assign(new Error("price_changed"), { code: "price_changed" });
      }
      paint();
      if (expected !== null && Number(co.order.total_cents) !== expected) {
        paintServerTotals(); $("coError").textContent = L("totalChanged", { total: money(co.order.total_cents) });
        if (typeof root.AZAL_MENU_RESYNC === "function") { try { root.AZAL_MENU_RESYNC(); } catch {} }
        return;
      }
      if (stripeMode()) {
        const sess = await co.stripeSession({ guestEmail: guest && guest.email, returnPath: root.location.pathname, lang: lang() });
        // The return trip: which order to confirm, and (for a guest) the email its receipt is read with.
        // sessionStorage only: this tab, gone when it closes. The cart stays until the payment is confirmed.
        try { root.sessionStorage.setItem(PENDING, JSON.stringify({ order_id: co.order.order_id, email: guest ? guest.email : "", code: co.order.order_code, pickup_at: co.order.pickup_at })); } catch {}
        redirecting = true; paint();
        root.location.assign(sess.url);
        return;
      }
      const r = await co.pay($("coCard").value, guest && guest.email);
      $("coCard").value = "";
      if (r.outcome === "paid") {
        showPaid(co.order, guest, phone);
      } else {
        $("coError").textContent = L(r.reason === "insufficient_funds" ? "insufficient" : "declined");
      }
    } catch (e) {
      const code = (e && e.code) || "error";
      if (["slot_full", "closed", "too_soon", "orders_paused", "payment_window_expired", "item_unavailable", "invalid_items", "idempotency_conflict", "note_too_long", "points_insufficient", "invalid_redeem", "redeem_exceeds_order", "redeem_members_only", "phone_required", "invalid_phone", "invalid_tip", "tip_exceeds_order", "tip_unavailable", "price_changed", "option_unavailable", "options_required", "options_too_many", "invalid_options", "order_closed"].includes(code)) { co.reset(); unlock(); }
      if (["invalid_tip", "tip_exceeds_order"].includes(code)) { tipBps = 0; loadTip(); }
      if (["points_insufficient", "invalid_redeem", "redeem_exceeds_order", "redeem_members_only"].includes(code)) { setRedeem(0, 0); loadPoints(); }
      showError(code);
      // The server refused a dish: re-read the branch menu, which takes it out of the tray, and say which one.
      if (code === "orders_paused" && typeof root.AZAL_MENU_RESYNC === "function") root.AZAL_MENU_RESYNC();
      if (["item_unavailable", "invalid_items"].includes(code) && typeof root.AZAL_MENU_RESYNC === "function") {
        Promise.resolve(root.AZAL_MENU_RESYNC()).then((gone) => {
          if (Array.isArray(gone) && gone.length) $("coError").textContent = L("e_item_gone", { dishes: gone.join(", ") });
        }).catch(() => {});
      }
    } finally { if (!redirecting) { busy = false; paint(); } }
  });
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  let trackStop = null, offersWanted = false, joinPhone = null;
  // The guest's offers choice, once they are a member: applied now if signed in, or kept in this browser until the
  // emailed confirmation brings them back signed in (auth.js applies it then, for that same email only).
  async function applyOffers(email, signedIn) {
    if (!offersWanted) return;
    if (signedIn && auth.setOffers) { try { await auth.setOffers(true, joinPhone ? true : null, "join_after_order"); return; } catch {} }
    try { root.localStorage.setItem("azal-offers-pending", JSON.stringify({ email: String(email || "").toLowerCase(), at: Date.now() })); } catch {}
  }
  function showPaid(o, guest, phone) {
    if (trackStop) { trackStop(); trackStop = null; }
    document.body.classList.remove("co-tracking"); const oldTrack = $("coTrack"); if (oldTrack) oldTrack.remove();
    // The guest's join pitch is the card below (it names the email), so the paid line no longer repeats it.
    if (msg) msg.textContent = L("paid", { time: timeOf(o.pickup_at), code: o.order_code != null ? String(o.order_code) : "" });
    // The persisted code in large type, so the guest can just show the phone at the counter.
    if (msg && o.order_code != null) { const big = document.createElement("span"); big.className = "co-code"; big.textContent = String(o.order_code); msg.append(big); }
    // T-02 / F-OWN-16: the join line is a real action for guests: the join form with this order's email, locked.
    // T-22: it opens the join form right here, with that email locked (no page change).
    // Owner 2026-11-30 18:20 (concept member-v2-join): joining is the marketing moment, so it is a card, not a line:
    // what this order earns, the one-step join (name and mobile already filled in), and an OPTIONAL offers box that
    // starts unticked (CASL: express consent only). "Not now" closes it; nothing is asked twice.
    root.AZAL_REDEEM_CENTS = 0; redeem = 0; tipBps = 0;
    // The receipt is fetched after the payment, so it states the paid order, tip and HST number.
    showReceipt(o.order_id, guest && guest.email);
    // 0031 (owner, 2026-11-30): the confirmation IS the tracking view. Once the server answers, the view takes the
    // place of the paid line, the code and the receipt (it carries all three, live); the join button stays.
    // A server without 0031 answers 404 and the confirmation above stays exactly as it was.
    if (msg && o.order_id && typeof root.AZALTrackMount === "function") {
      const t = document.createElement("div"); t.id = "coTrack"; t.className = "co-track"; msg.before(t);
      trackStop = root.AZALTrackMount(t, o.order_id, guest ? guest.email : null, { member: !guest, noPoints: true,
        onReady: () => { document.body.classList.add("co-tracking"); for (const n of Array.from(msg.childNodes)) if (n.nodeType === 3) n.textContent = ""; },
        fallback: () => { t.remove(); } });
    }
    try { const c = typeof cart !== "undefined" ? cart : null; c.clear(); if (typeof renderCart === "function") renderCart(); } catch {}
    co.reset(); unlock(); box.hidden = true; btn.hidden = true; const pk = $("pickup"); if (pk) pk.hidden = true; hideOrderParts(true);
  }
  function hideOrderParts(h) { const ex = panel.querySelector(".co-extras"); if (ex) ex.hidden = h; if (totalsEl) totalsEl.hidden = h; const ci = $("coItems"); if (ci) ci.hidden = h; testLine.hidden = h; }
  // 0023: back from Stripe. ?azal_pay=success|cancel&order=<id>. The page never trusts the URL for the
  // outcome: "success" only means Stripe sent the guest back, so the order is read from the database
  // (azal_receipt) until the webhook has marked it paid. The cart is cleared only then.
  async function stripeReturn() {
    let q; try { q = new URLSearchParams(root.location.search); } catch { return; }
    const state = q.get("azal_pay"), orderId = q.get("order") || "";
    if (!state) return;
    try { const u = new URL(root.location.href); u.searchParams.delete("azal_pay"); u.searchParams.delete("order"); root.history.replaceState(null, "", u.pathname + u.search + u.hash); } catch {}
    let pend = null; try { pend = JSON.parse(root.sessionStorage.getItem(PENDING) || "null"); } catch {}
    if (!pend || pend.order_id !== orderId || !UUID.test(orderId)) return; // not this tab's order: say nothing
    if (modal) { modal.classList.add("open"); document.body.classList.add("locked"); }
    box.hidden = true; btn.hidden = true; const pk = $("pickup"); if (pk) pk.hidden = true; hideOrderParts(true);
    if (state !== "success") {
      try { root.sessionStorage.removeItem(PENDING); } catch {}
      box.hidden = false; btn.hidden = false; if (pk) pk.hidden = false; hideOrderParts(false);
      $("coError").textContent = L("stripeCancelled");
      return;
    }
    if (msg) msg.textContent = L("stripeChecking");
    const guest = pend.email ? { email: pend.email } : null;
    for (let i = 0; i < 15; i++) {
      let rc = null; try { rc = await co.receipt(orderId, pend.email || null); } catch {}
      const o = rc && rc.order;
      if (o && o.payment_status === "paid") {
        try { root.sessionStorage.removeItem(PENDING); } catch {}
        showPaid({ order_id: orderId, order_code: o.order_code, pickup_at: o.pickup_at }, guest, null);
        return;
      }
      await new Promise((r) => setTimeout(r, i < 5 ? 1000 : 2000));
    }
    if (msg) msg.textContent = L("stripePending", { code: pend.code != null ? String(pend.code) : "" });
  }
  $("coWhoBack").addEventListener("click", () => openAuth("signin", "guest"));

  function openAuth(mode, from, email, known) {
    authGen++; authBusy = false; authMode = mode; authFrom = from; lockedEmail = email || ""; sentTo = "";
    $("coAuthMsg").textContent = ""; $("coAuthPassword").value = "";
    // After an order the guest already gave a name and a mobile: they are filled in, only the password is new.
    if (known) { if (known.name && !$("coAuthName").value) $("coAuthName").value = known.name; if (known.phone && !$("coAuthPhone").value) $("coAuthPhone").value = known.phone; }
    if (from === "paid" && msg) msg.after(authBox); else box.before(authBox);
    paint();
    const first = mode !== "join" ? "coAuthEmail" : !$("coAuthName").value ? "coAuthName" : !lockedEmail ? "coAuthEmail" : !$("coAuthPhone").value ? "coAuthPhone" : "coAuthPassword";
    $(first).focus();
  }
  function closeAuth() {
    authGen++; authBusy = false;
    const from = authFrom; authMode = null; lockedEmail = ""; sentTo = "";
    if (from === "paid") { const c = $("coJoinCard"); if (c) c.hidden = false; const j = $("coJoin"); if (j) j.focus(); paint(); return; }
    paint();
    $(guestMode ? "coName" : "coPhone").focus();
  }
  $("coAuthBack").addEventListener("click", closeAuth);
  $("coNoteAdd").addEventListener("click", () => { $("coNoteRow").hidden = false; $("coNoteAdd").hidden = true; $("coNoteAdd").setAttribute("aria-expanded", "true"); $("coNote").focus(); });
  $("coAuthGuest").addEventListener("click", () => { authGen++; authMode = null; authBusy = false; paint(); $("coName").focus(); });
  $("coAuthSwitch").addEventListener("click", () => {
    const em = $("coAuthEmail").value;
    if (authMode === "sent") { authMode = "signin"; lockedEmail = ""; $("coAuthEmail").value = sentTo; }
    else { authMode = authMode === "join" ? "signin" : "join"; }
    authGen++; authBusy = false; $("coAuthMsg").textContent = ""; $("coAuthEmail").value = em || $("coAuthEmail").value;
    paint(); $(authMode === "join" ? "coAuthName" : $("coAuthEmail").value ? "coAuthPassword" : "coAuthEmail").focus();
  });
  const authErr = (e) => ({ invalid_credentials: "authErrCredentials", email_not_confirmed: "authErrConfirm", already_registered: "authErrExists",
    signups_closed: "authErrClosed", weak_password: "authErrWeak", rate_limited: "authErrRate", network: "authErrNetwork",
    invalid_name: "authErrName", invalid_phone: "authErrPhone" }[e && e.code] || "authErrGeneric");
  // Signed in (either way): the sheet flips to the member state in place. Points earned as a guest are claimed first.
  async function becameMember(gen) {
    let claim = { added: 0 }; try { claim = await auth.claimGuestPoints(); } catch {}
    if (gen !== authGen) return;
    const from = authFrom;
    authMode = null; authBusy = false; lockedEmail = "";
    try { document.dispatchEvent(new CustomEvent("azal:signed-in")); } catch {} // auth.js updates the header
    if (from === "paid") {
      await applyOffers(null, true);
      if (gen !== authGen) return;
      const jc = $("coJoinCard"); if (jc) jc.remove();
      if (msg) { const p = document.createElement("p"); p.className = "co-auth-done"; p.id = "coAuthDone"; p.setAttribute("role", "status");
        p.textContent = claim.added > 0 ? tg("authClaimed").replace("{points}", nf().format(claim.added)) : L("inWelcome"); msg.append(p); }
      paint(); return;
    }
    welcome = L("inWelcome");
    await prepare();
    if (gen === authGen) $("coSigned").focus();
  }
  $("coAuthForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (authBusy) return;
    const say = (k, focusId) => { $("coAuthMsg").textContent = tg(k); if (focusId) $(focusId).focus(); };
    const join = authMode === "join";
    const email = $("coAuthEmail").value.trim(), password = $("coAuthPassword").value;
    const name = $("coAuthName").value.trim(), phone = join ? normalizePhone($("coAuthPhone").value) : null;
    if (join && (!name || name.length > 80)) return say("authErrName", "coAuthName");
    if (!email) return say("authErrMissing", "coAuthEmail");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return say("authErrInvalidEmail", "coAuthEmail");
    if (join && !phone) return say("authErrPhone", "coAuthPhone");
    if (!password) return say("authErrMissing", "coAuthPassword");
    if (join && password.length < 8) return say("authErrWeak", "coAuthPassword");
    const gen = ++authGen; authBusy = true; $("coAuthMsg").textContent = ""; paint();
    try {
      if (join) {
        const r = await auth.signUp(email, password, { name, phone });
        if (gen !== authGen) return;
        // F-OWN-14: if the project asks for email confirmation there is no session yet: say so plainly, and offer
        // sign-in right here (and the guest path) so it is never a dead end.
        if (!r.session) { if (authFrom === "paid") await applyOffers(email, false); authBusy = false; authMode = "sent"; sentTo = email; $("coAuthPassword").value = ""; paint(); $("coAuthTitle").focus(); return; }
      } else {
        await auth.signIn(email, password);
        if (gen !== authGen) return;
      }
      $("coAuthPassword").value = "";
      await becameMember(gen);
    } catch (err) {
      if (gen !== authGen) return;
      authBusy = false; paint(); say(authErr(err), "coAuthPassword");
    }
  });
  // Reopening after success shows the form again.
  document.getElementById("checkoutButton")?.addEventListener("click", () => { box.hidden = false; btn.hidden = false; const pk = $("pickup"); if (pk) pk.hidden = false; box.before(authBox); const ex = panel.querySelector(".co-extras"); if (ex) ex.hidden = false; if (totalsEl) totalsEl.hidden = false; const ci = $("coItems"); if (ci) ci.hidden = false; testLine.hidden = false; authGen++; authMode = null; authBusy = false; welcome = ""; });
  prepare().then(stripeReturn);
})(typeof window !== "undefined" ? window : globalThis);
