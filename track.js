/* AZAL: the customer follows the order live (0031; concept approved by the owner 2026-11-30,
   docs/design-concepts/2026-11-30-tracking-mobile.png and -desktop.png).
   - Right after paying, checkout.js mounts this view in the confirmation: the confirmation IS the tracking view.
   - order.html?o=<order>&t=<secret>: the same view from a kept link (a guest needs no account). With ?o=<order>
     alone a signed-in member opens their own order and a guest is asked for the order's email.
   One status line, one step bar, one time, one pickup code; the code fills the card once the order is ready.
   If the kitchen asks about a missing item (0029), the choice card appears inside the view.
   A server without 0031 answers 404: the caller's fallback runs (order.html: the choice card alone). */
(function (root) {
  "use strict";
  const S = {
    en: { order: "Order {code}", live: "Live", paid: "Paid. Waiting for the kitchen.", paidSub: "They usually accept within a few minutes.",
      cooking: "The kitchen is preparing your order.", acceptedAt: "Accepted at {time}", ready: "Ready for pickup.", readySince: "Ready since {time}",
      done: "Picked up at {time}. Thank you.", doneSub: "Enjoy your meal.", cancelled: "This order was cancelled.", refunded: "The amount is refunded to your card.",
      unpaid: "This order is not paid yet.", unpaidSub: "Nothing reaches the kitchen until it is paid.", decide: "The kitchen needs your answer.", decideSub: "One item is out. Choose below.",
      sPaid: "Paid", sAccepted: "Accepted", sCooking: "Cooking", sReady: "Ready",
      readyAbout: "Ready at about", readyBy: "Ready by", aboutMin: "about {n} min", anyMoment: "any moment now",
      code: "Pickup code", showCode: "Show it at the counter", showThis: "Show this at the counter", itemsPaid: "{n} item · {total} paid", itemsPaidMany: "{n} items · {total} paid",
      yourOrder: "Your order", details: "Details", hide: "Hide", subtotal: "Subtotal", discount: "Points discount", tax: "HST", tip: "Tip", total: "Total paid",
      removed: "taken out, refunded", keep: "This page updates by itself. Come back to it any time.", copy: "Copy link", copied: "Link copied", copyFail: "Keep this link:",
      guestNote: "The same link is yours to keep: save it or copy it now.", memberNote: "It is also in your Majlis.",
      notFound: "We couldn’t open this order. Use the link you kept, or the email used for the order.", email: "Email used for the order", open: "Open my order",
      error: "We couldn’t refresh just now. Trying again…", pageTitle: "Your order", trackLink: "Track and receipt", decideShort: "Choose below on the order page.",
      ptKicker: "Majlis AZAL", ptTitle: "Collect points from this order", ptReady: "This order earned {n} points. Sign in or create an account to add them to your points balance.", ptPending: "Points pending: they are counted when you pick up this order. Sign in or create an account to add them to your points balance.", ptSignIn: "Sign in to collect points", ptLater: "Not now" },
    fr: { order: "Commande {code}", live: "En direct", paid: "Payée. En attente de la cuisine.", paidSub: "La cuisine accepte d’habitude en quelques minutes.",
      cooking: "La cuisine prépare votre commande.", acceptedAt: "Acceptée à {time}", ready: "Prête à emporter.", readySince: "Prête depuis {time}",
      done: "Récupérée à {time}. Merci.", doneSub: "Bon appétit.", cancelled: "Cette commande a été annulée.", refunded: "Le montant est remboursé sur votre carte.",
      unpaid: "Cette commande n’est pas encore payée.", unpaidSub: "Rien n’arrive en cuisine avant le paiement.", decide: "La cuisine attend votre réponse.", decideSub: "Un article manque. Choisissez ci-dessous.",
      sPaid: "Payée", sAccepted: "Acceptée", sCooking: "En cuisine", sReady: "Prête",
      readyAbout: "Prête vers", readyBy: "Prête pour", aboutMin: "environ {n} min", anyMoment: "d’un instant à l’autre",
      code: "Code de retrait", showCode: "Montrez-le au comptoir", showThis: "Montrez ceci au comptoir", itemsPaid: "{n} article · {total} payé", itemsPaidMany: "{n} articles · {total} payés",
      yourOrder: "Votre commande", details: "Détails", hide: "Masquer", subtotal: "Sous-total", discount: "Rabais points", tax: "TVH", tip: "Pourboire", total: "Total payé",
      removed: "retiré, remboursé", keep: "Cette page se met à jour seule. Revenez-y quand vous voulez.", copy: "Copier le lien", copied: "Lien copié", copyFail: "Gardez ce lien :",
      guestNote: "Ce lien est à vous : enregistrez-le ou copiez-le maintenant.", memberNote: "Elle est aussi dans votre Majlis.",
      notFound: "Impossible d’ouvrir cette commande. Utilisez le lien gardé ou le courriel de la commande.", email: "Courriel utilisé pour la commande", open: "Ouvrir ma commande",
      error: "Actualisation impossible pour l’instant. Nouvel essai…", pageTitle: "Votre commande", trackLink: "Suivi et reçu", decideShort: "Choisissez sur la page de la commande.",
      ptKicker: "Majlis AZAL", ptTitle: "Récupérez les points de cette commande", ptReady: "Cette commande vous a rapporté {n} points. Connectez-vous ou créez un compte pour les ajouter à votre solde.", ptPending: "Points en attente : ils sont comptés quand vous récupérez cette commande. Connectez-vous ou créez un compte pour les ajouter à votre solde.", ptSignIn: "Me connecter pour récupérer les points", ptLater: "Plus tard" },
    ar: { order: "الطلب {code}", live: "مباشر", paid: "تم الدفع. بانتظار المطبخ.", paidSub: "عادةً يقبل المطبخ الطلب خلال دقائق.",
      cooking: "المطبخ يحضّر طلبك.", acceptedAt: "قُبل الساعة {time}", ready: "جاهز للاستلام.", readySince: "جاهز منذ {time}",
      done: "استُلم الساعة {time}. شكراً لك.", doneSub: "بالهناء والعافية.", cancelled: "أُلغي هذا الطلب.", refunded: "يُعاد المبلغ إلى بطاقتك.",
      unpaid: "هذا الطلب لم يُدفع بعد.", unpaidSub: "لا يصل شيء إلى المطبخ قبل الدفع.", decide: "المطبخ ينتظر ردّك.", decideSub: "نفد صنف من طلبك. اختر بالأسفل.",
      sPaid: "مدفوع", sAccepted: "مقبول", sCooking: "يُحضَّر", sReady: "جاهز",
      readyAbout: "جاهز نحو", readyBy: "جاهز الساعة", aboutMin: "نحو {n} دقيقة", anyMoment: "خلال لحظات",
      code: "رمز الاستلام", showCode: "أظهره عند الكاشير", showThis: "أظهر هذا عند الكاشير", itemsPaid: "{n} صنف · {total} مدفوع", itemsPaidMany: "{n} أصناف · {total} مدفوع",
      yourOrder: "طلبك", details: "التفاصيل", hide: "إخفاء", subtotal: "المجموع الفرعي", discount: "خصم النقاط", tax: "ضريبة HST", tip: "الإكرامية", total: "المبلغ المدفوع",
      removed: "حُذف وأُعيد ثمنه", keep: "هذه الصفحة تتحدّث وحدها. ارجع إليها متى شئت.", copy: "انسخ الرابط", copied: "نُسخ الرابط", copyFail: "احتفظ بهذا الرابط:",
      guestNote: "هذا الرابط لك: احفظه أو انسخه الآن.", memberNote: "وتجده أيضاً في صفحة المجلس.",
      notFound: "تعذّر فتح هذا الطلب. استخدم الرابط المحفوظ أو البريد المستخدم في الطلب.", email: "البريد المستخدم في الطلب", open: "افتح طلبي",
      error: "تعذّر التحديث الآن. نحاول مجدداً…", pageTitle: "طلبك", trackLink: "التتبع والإيصال", decideShort: "اختر في صفحة الطلب.",
      ptKicker: "مجلس أزال", ptTitle: "اجمع نقاط هذا الطلب", ptReady: "كسب هذا الطلب {n} نقطة. سجّل دخولك أو أنشئ حساباً لتُضاف إلى رصيد نقاطك.", ptPending: "النقاط قيد الاحتساب: تُحسب عند استلامك هذا الطلب. سجّل دخولك أو أنشئ حساباً لتُضاف إلى رصيد نقاطك.", ptSignIn: "سجّل دخولك لتجمع النقاط", ptLater: "ليس الآن" }
  };
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const CLOSED = ["handed_over", "cancelled"];

  function createTrack({ config, fetch: fetchFn, getToken }) {
    const enabled = Boolean(config && config.url && config.anonKey && fetchFn);
    const base = enabled ? String(config.url).replace(/\/+$/, "") : "";
    async function rpc(name, body) {
      const token = getToken ? await getToken() : null;
      let res;
      try { res = await fetchFn(base + "/rest/v1/rpc/" + name, { method: "POST", headers: { apikey: config.anonKey, Authorization: "Bearer " + (token || config.anonKey), "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
      catch { throw Object.assign(new Error("network"), { code: "network" }); }
      const data = await res.json().catch(() => null);
      if (!res.ok) { const m = String((data && data.message) || ""); throw Object.assign(new Error(m || "error"), { code: /^[a-z_]+$/.test(m) ? m : "error", status: res.status }); }
      return data;
    }
    return {
      enabled,
      view: (order, secret) => rpc("azal_order_track", { p_order: order, p_secret: secret || null }),
      link: (order, secret) => rpc("azal_order_track_link", { p_order: order, p_secret: secret || null })
    };
  }

  // Which step the bar is on (0..4 filled), and the headline key, from the server's row.
  function stage(d) {
    if (d.payment_status !== "paid" && d.status !== "cancelled") return { key: "unpaid", sub: "unpaidSub", filled: 0 };
    if (d.status === "cancelled") return { key: "cancelled", sub: d.payment_status === "refunded" ? "refunded" : "", filled: 0 };
    if (d.removal_state === "pending") return { key: "decide", sub: "decideSub", filled: 1, here: 0 };
    if (d.status === "placed") return { key: "paid", sub: "paidSub", filled: 1, now: 1, here: 0 };
    if (d.status === "accepted" || d.status === "preparing") return { key: "cooking", sub: "acceptedAt", filled: 2, now: 2, here: 2 };
    if (d.status === "ready") return { key: "ready", sub: "readySince", filled: 4, here: 3 };
    return { key: "done", sub: "doneSub", filled: 4, here: 3 };
  }

  const api = { createTrack, stage, S, UUID };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  /* ---------- browser ---------- */
  const auth = root.AZALAuth;
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const L = (k, v) => { let s = S[lang()][k] || S.en[k] || ""; for (const x in v || {}) s = s.split("{" + x + "}").join(v[x]); return s; };
  const loc = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const money = (c) => new Intl.NumberFormat(loc(), { style: "currency", currency: "CAD" }).format((Number(c) || 0) / 100);
  const tf = (d) => new Intl.DateTimeFormat(loc(), { hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" }).format(new Date(d));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const nm = (i) => (lang() === "fr" ? i.name_fr || i.name_en : lang() === "ar" ? i.name_ar || i.name_en : i.name_en);
  // A dish's size and extras under its name (0039), in the page's language: "Half · Sliced almonds · Extra Sahawiq × 2".
  const optLine = (i) => { const o = Array.isArray(i.options) ? i.options.filter((x) => x && (x.name_en || x.name_ar || x.name_fr)) : [];
    return o.length ? '<small class="trk-opts">' + esc(o.map((x) => nm(x) + (Number(x.quantity) > 1 ? " × " + Number(x.quantity) : "")).join(" · ")) + '</small>' : ""; };
  const tr = createTrack({ config: root.AZAL_SUPABASE || {}, fetch: root.fetch && root.fetch.bind(root), getToken: async () => { try { const s = auth && (await auth.session()); return s && s.access_token; } catch { return null; } } });
  root.AZALTrack = tr;

  /* Paints the tracking view of order `id` into `box`. `secret` is the link secret, the guest's email, or null
     for a signed-in member. opts.onReady() runs after the first good read; opts.fallback() when the server has
     no tracking (404) or the order cannot be opened, so the caller can keep what it had. opts.member hides the
     guest note. Returns a stop() function. */
  function mount(box, id, secret, opts) {
    opts = opts || {};
    let data = null, open = false, err = false, copyState = "", copyText = "", timer = null, removalBox = null, removalFor = "", first = true;
    function paint() {
      if (!data) return;
      const st = stage(data);
      // The Majlis page (concept member-v2): one short card, the state, the one time that matters, the bar, a link.
      if (opts.compact) {
        let line = "";
        if (st.key === "cooking" && data.ready_by) { const left = Math.ceil((Date.parse(data.ready_by) - Date.now()) / 60000); line = L("readyBy") + " " + tf(data.ready_by) + " · " + (left > 0 ? L("aboutMin", { n: left }) : L("anyMoment")); }
        else if (st.key === "paid" && data.pickup_at) line = L("readyAbout") + " " + tf(data.pickup_at);
        else if (st.key === "ready" && data.ready_at) line = L("readySince", { time: tf(data.ready_at) }) + (data.order_code != null ? " · " + L("code") + " " + data.order_code : "");
        else if (st.key === "decide") line = L("decideShort");
        else if (st.key === "done") line = L("doneSub");
        const head = st.key === "done" ? L("done", { time: data.handed_over_at ? tf(data.handed_over_at) : "" }) : L(st.key);
        box.innerHTML = '<div class="trk-mini" data-status="' + esc(data.status) + '"><div class="trk-mini-top"><b class="trk-state">' + esc(head) + '</b><span>' + esc(L("order", { code: data.order_code == null ? "" : data.order_code })) + '</span></div>' +
          (line ? '<p class="trk-sub">' + esc(line) + '</p>' : "") +
          (st.key === "cancelled" || st.key === "unpaid" ? "" : '<div class="trk-steps" aria-hidden="true">' + [0, 1, 2, 3].map((i) => '<span class="' + (i < st.filled ? "on" : i === st.now ? "now" : "") + '"></span>').join("") + '</div>') +
          '<a class="trk-mini-link" href="order.html?o=' + encodeURIComponent(id) + '">' + esc(L("trackLink")) + ' <span aria-hidden="true">›</span></a></div>';
        return;
      }
      const items = data.items || [];
      const kept = items.filter((i) => !i.removed);
      const n = kept.reduce((a, i) => a + (Number(i.quantity) || 1), 0);
      const branch = lang() === "fr" ? data.branch_fr || data.branch_en : data.branch_en;
      let sub = "";
      if (st.sub === "acceptedAt") sub = data.accepted_at ? L("acceptedAt", { time: tf(data.accepted_at) }) : "";
      else if (st.sub === "readySince") sub = data.ready_at ? L("readySince", { time: tf(data.ready_at) }) : "";
      else if (st.sub) sub = L(st.sub);
      const head = st.key === "done" ? L("done", { time: data.handed_over_at ? tf(data.handed_over_at) : "" }) : L(st.key);
      const bar = st.key === "cancelled" || st.key === "unpaid" ? "" :
        '<div class="trk-steps" role="img" aria-label="' + esc([L("sPaid"), L("sAccepted"), L("sCooking"), L("sReady")].slice(0, Math.max(1, st.filled)).join(" → ")) + '">' +
          [0, 1, 2, 3].map((i) => '<span class="' + (i < st.filled ? "on" : i === st.now ? "now" : "") + '"></span>').join("") + '</div>' +
        '<div class="trk-labels" aria-hidden="true">' + ["sPaid", "sAccepted", "sCooking", "sReady"].map((k, i) => '<span' + (i === st.here ? ' class="is-here"' : "") + '>' + esc(L(k)) + '</span>').join("") + '</div>';
      // The one time that matters now: the slot while waiting; the kitchen's own ready time once accepted.
      let time = "";
      if (st.key === "paid" && data.pickup_at) time = '<div class="trk-card trk-time"><span>' + esc(L("readyAbout")) + '</span><b dir="ltr">' + esc(tf(data.pickup_at)) + '</b></div>';
      if (st.key === "cooking" && data.ready_by) {
        const left = Math.ceil((Date.parse(data.ready_by) - Date.now()) / 60000);
        time = '<div class="trk-card trk-time"><span>' + esc(L("readyBy")) + ' <em class="trk-chip">' + esc(left > 0 ? L("aboutMin", { n: left }) : L("anyMoment")) + '</em></span><b dir="ltr">' + esc(tf(data.ready_by)) + '</b></div>';
      }
      const big = st.key === "ready";
      const code = data.order_code == null || st.key === "cancelled" || st.key === "unpaid" ? "" :
        '<div class="trk-card trk-code' + (big ? " is-ready" : "") + '"><small>' + esc(L(big ? "showThis" : "code")) + '</small><b dir="ltr">' + esc(data.order_code) + '</b>' +
        (big ? '<small>' + esc(L(n === 1 ? "itemsPaid" : "itemsPaidMany", { n, total: money(data.total_cents) })) + '</small>' : st.key === "done" ? "" : '<span>' + esc(L("showCode")) + '</span>') + '</div>';
      const rows = items.map((i) => '<li' + (i.removed ? ' class="is-removed"' : "") + '><span>' + esc((Number(i.quantity) || 1) + "× " + nm(i)) + optLine(i) + (i.removed ? ' <em>' + esc(L("removed")) + '</em>' : "") + '</span><span dir="ltr">' + esc(money(i.line_total_cents)) + '</span></li>').join("") +
        (data.discount_cents ? '<li><span>' + esc(L("discount")) + '</span><span dir="ltr">−' + esc(money(data.discount_cents)) + '</span></li>' : "") +
        '<li><span>' + esc(L("tax")) + '</span><span dir="ltr">' + esc(money(data.tax_cents)) + '</span></li>' +
        (data.tip_cents ? '<li><span>' + esc(L("tip")) + '</span><span dir="ltr">' + esc(money(data.tip_cents)) + '</span></li>' : "") +
        '<li class="trk-total"><span>' + esc(L("total")) + '</span><span dir="ltr">' + esc(money(data.total_cents)) + '</span></li>';
      const receipt = '<div class="trk-card trk-receipt"><button type="button" class="trk-toggle" aria-expanded="' + open + '" aria-controls="trkRows-' + esc(id) + '"><span>' + esc(L("yourOrder")) + ' · <b dir="ltr">' + esc(money(data.total_cents)) + '</b></span><span class="trk-more">' + esc(L(open ? "hide" : "details")) + '</span></button>' +
        '<ul class="trk-rows" id="trkRows-' + esc(id) + '"' + (open ? "" : " hidden") + '>' + rows + '</ul></div>';
      const keep = CLOSED.includes(data.status) ? "" :
        '<div class="trk-card trk-keep"><p>' + esc(L("keep")) + (opts.member ? " " + esc(L("memberNote")) : "") + '</p><button type="button" class="trk-copy">' + esc(copyState === "ok" ? L("copied") : L("copy")) + '</button>' +
        (copyState === "fail" && copyText ? '<p class="trk-linktext">' + esc(L("copyFail")) + ' <input readonly value="' + esc(copyText) + '" aria-label="' + esc(L("copy")) + '"></p>' : "") + '</div>';
      // #48 / Owner Decision 29: on the private tracking page, every paid guest order gets the same card: this order's
      // own points (or "pending" with no number until pickup), never a balance, never anything that depends on whether
      // the email has an account. Not on a member's view, not on the checkout confirmation (opts.noPoints).
      const gp = data.guest_points, ptKey = "azal-pts-later-" + id;
      let later = false; try { later = root.localStorage.getItem(ptKey) === "1"; } catch {}
      const ptsCard = opts.member || opts.noPoints || later || !gp || (gp.state !== "pending" && gp.state !== "ready") ? "" :
        '<section class="trk-card trk-points" aria-labelledby="trkPts-' + esc(id) + '"><p class="trk-pts-kicker">' + esc(L("ptKicker")) + '</p><h3 id="trkPts-' + esc(id) + '">' + esc(L("ptTitle")) + '</h3>' +
        '<p>' + esc(gp.state === "ready" && Number(gp.points) > 0 ? L("ptReady", { n: new Intl.NumberFormat(loc()).format(Number(gp.points)) }) : L("ptPending")) + '</p>' +
        '<div class="trk-pts-actions"><a class="trk-pts-go" href="member.html#signin">' + esc(L("ptSignIn")) + '</a><button type="button" class="trk-pts-later">' + esc(L("ptLater")) + '</button></div></section>';
      // The view keeps the removal choice node across repaints (it has its own state and polling).
      if (removalBox && removalBox.parentNode) removalBox.parentNode.removeChild(removalBox);
      box.innerHTML = '<div class="trk' + (big ? " is-ready" : "") + '" data-status="' + esc(data.status) + '">' +
        '<div class="trk-main"><div class="trk-top"><span class="trk-order">' + esc(L("order", { code: data.order_code == null ? "" : data.order_code })) + (branch ? " · " + esc(branch) : "") + '</span>' +
        (CLOSED.includes(data.status) ? "" : '<span class="trk-live"><i aria-hidden="true"></i>' + esc(L("live")) + '</span>') + '</div>' +
        '<h2 class="trk-state" tabindex="-1">' + esc(head) + '</h2>' + (sub ? '<p class="trk-sub">' + esc(sub) + '</p>' : "") + bar +
        '<div class="trk-slot"></div>' + time + (big ? "" : keep) + '</div>' +
        '<div class="trk-side">' + code + ptsCard + receipt + (big ? keep : "") + '</div>' +
        (err ? '<p class="trk-error" role="status">' + esc(L("error")) + '</p>' : "") + '</div>';
      const slot = box.querySelector(".trk-slot");
      if (data.removal_state === "pending" && data.status === "placed" && typeof root.AZALRemovalMount === "function") {
        if (!removalBox || removalFor !== id) { removalBox = document.createElement("div"); removalBox.className = "removal-slot"; removalFor = id; root.AZALRemovalMount(removalBox, id, secret); }
        slot.append(removalBox);
      } else removalBox = null;
    }
    async function load() {
      try { data = await tr.view(id, secret); err = false; }
      catch (e) {
        if (first) { stop(); if (opts.fallback) opts.fallback(e); else box.innerHTML = '<p class="removal-banner is-done">' + esc(L("notFound")) + '</p>'; return; }
        err = true;
      }
      paint();
      if (first) { first = false; if (opts.onReady) opts.onReady(data); }
      if (data && CLOSED.includes(data.status)) { stop(); if (opts.onClosed) opts.onClosed(data); }
    }
    box.addEventListener("click", async (e) => {
      const t = e.target.closest && e.target.closest("button");
      if (!t || !box.contains(t)) return;
      if (t.classList.contains("trk-toggle")) { open = !open; paint(); return; }
      if (t.classList.contains("trk-pts-later")) { try { root.localStorage.setItem("azal-pts-later-" + id, "1"); } catch {} paint(); return; }
      if (t.classList.contains("trk-copy")) {
        try {
          const r = await tr.link(id, secret);
          copyText = new URL(r.path, root.location.href).href;
          try { await root.navigator.clipboard.writeText(copyText); copyState = "ok"; } catch { copyState = "fail"; }
        } catch { copyState = "fail"; copyText = copyText || root.location.href; }
        paint();
      }
    });
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    timer = setInterval(() => { if (!document.hidden) load(); }, 20000);
    load();
    return stop;
  }
  root.AZALTrackMount = mount;

  // order.html: the kept link.
  const page = document.getElementById("orderTrack");
  if (!page) return;
  const title = document.getElementById("orderTrackTitle");
  if (title) title.textContent = L("pageTitle");
  // No tracking on this server (404) or no such order: the 0029 choice alone, with the secret already given.
  const removalOnly = (sec) => { if (typeof root.AZALRemovalMount === "function") root.AZALRemovalMount(page, id0(), sec); else page.innerHTML = '<p class="removal-banner is-done">' + esc(L("notFound")) + '</p>'; };
  const id0 = () => new URLSearchParams(root.location.search).get("o") || "";
  if (!tr.enabled) { if (typeof root.AZALRemovalPage === "function") root.AZALRemovalPage(page); else page.innerHTML = '<p class="removal-banner is-done">' + esc(L("notFound")) + '</p>'; return; }
  const q = new URLSearchParams(root.location.search);
  const id = q.get("o") || "", secret = q.get("t") || "";
  if (!UUID.test(id)) { page.innerHTML = '<p class="removal-banner is-done">' + esc(L("notFound")) + '</p>'; return; }
  if (secret) { mount(page, id, secret, { fallback: () => removalOnly(secret) }); return; }
  (async () => {
    const s = auth && (await auth.session().catch(() => null));
    if (s) { mount(page, id, null, { fallback: () => removalOnly(null), member: true }); return; }
    page.innerHTML = '<form class="removal-email"><label>' + esc(L("email")) + '<input type="email" name="email" required autocomplete="email"></label><button type="submit" class="removal-yes">' + esc(L("open")) + '</button></form>';
    page.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); const em = e.target.email.value.trim(); mount(page, id, em, { fallback: () => removalOnly(em) }); });
  })();
})(typeof window !== "undefined" ? window : globalThis);
