/* AZAL: when part of an order is unavailable, the customer decides (0029; concept approved by the owner,
   docs/design-concepts/2026-11-30-partial-availability.png, frame 3).
   - member.html: the signed-in member's order waiting for an answer shows a banner above the Majlis card.
   - order.html?o=<order>&t=<secret>: the page the email links to (a guest's only door). With ?o=<order> alone a
     signed-in member opens their own order, and a guest is asked for the email used for the order.
   Two choices: continue without the missing items (refunded, the kitchen goes ahead) or cancel the whole order
   (full refund). The decision is made here, never in the email. Inert while window.AZAL_SUPABASE is null. */
(function (root) {
  "use strict";
  const S = {
    en: { title: "We’re out of {n}", one: "one item", many: "{n} items", body: "Sorry, the kitchen can’t make {items} today. Everything else is ready to start.",
      newTotal: "New total", refund: "Refund to your card", yes: "Continue without it", yesMany: "Continue without them", no: "Cancel the whole order · full refund",
      within: "Please answer within {min} min", noAnswer: "If there’s no answer in time, the order is cancelled and fully refunded.",
      working: "One moment…", doneYes: "Thank you. The kitchen is preparing your order: ready at about {time}. {refund} is refunded to your card.",
      doneNo: "Your order is cancelled. The full amount is refunded to your card.", expired: "There was no answer in time, so the order was cancelled and fully refunded.",
      closed: "This order has already moved on.", nothing: "Nothing is waiting for your answer on this order.", notFound: "We couldn’t open this order. Use the link from your email.",
      email: "Email used for the order", open: "Open my order", error: "That did not work. Please try again.", order: "Order {code}", pageTitle: "Your order" },
    fr: { title: "Il nous manque {n}", one: "un article", many: "{n} articles", body: "Désolés, la cuisine ne peut pas préparer {items} aujourd’hui. Tout le reste est prêt à commencer.",
      newTotal: "Nouveau total", refund: "Remboursé sur votre carte", yes: "Continuer sans", yesMany: "Continuer sans", no: "Annuler toute la commande · remboursement complet",
      within: "Répondez d’ici {min} min", noAnswer: "Sans réponse à temps, la commande est annulée et remboursée en entier.",
      working: "Un instant…", doneYes: "Merci. La cuisine prépare votre commande : prête vers {time}. {refund} vous est remboursé.",
      doneNo: "Votre commande est annulée. Le montant complet vous est remboursé.", expired: "Sans réponse à temps, la commande a été annulée et remboursée en entier.",
      closed: "Cette commande a déjà avancé.", nothing: "Rien n’attend votre réponse pour cette commande.", notFound: "Impossible d’ouvrir cette commande. Utilisez le lien de votre courriel.",
      email: "Courriel utilisé pour la commande", open: "Ouvrir ma commande", error: "Ça n’a pas marché. Réessayez.", order: "Commande {code}", pageTitle: "Votre commande" },
    ar: { title: "نفد لدينا {n}", one: "صنف واحد", many: "{n} أصناف", body: "نعتذر، لا يستطيع المطبخ تحضير {items} اليوم. كل ما عداه جاهز للبدء.",
      newTotal: "الإجمالي الجديد", refund: "يُعاد إلى بطاقتك", yes: "أكمل بدونه", yesMany: "أكمل بدونها", no: "ألغِ الطلب كله · استرداد كامل",
      within: "أجب خلال {min} دقيقة", noAnswer: "إن لم تُجب في الوقت يُلغى الطلب ويُعاد المبلغ كاملاً.",
      working: "لحظة…", doneYes: "شكراً. المطبخ يحضّر طلبك، وسيكون جاهزاً نحو {time}. يُعاد {refund} إلى بطاقتك.",
      doneNo: "أُلغي طلبك، ويُعاد المبلغ كاملاً إلى بطاقتك.", expired: "لم يصل رد في الوقت، فأُلغي الطلب وأُعيد المبلغ كاملاً.",
      closed: "هذا الطلب تقدّم بالفعل.", nothing: "لا شيء ينتظر ردك في هذا الطلب.", notFound: "تعذّر فتح هذا الطلب. استخدم الرابط في بريدك.",
      email: "البريد المستخدم في الطلب", open: "افتح طلبي", error: "لم تنجح العملية. حاول مرة أخرى.", order: "الطلب {code}", pageTitle: "طلبك" }
  };
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function createRemoval({ config, fetch: fetchFn, getToken }) {
    const enabled = Boolean(config && config.url && config.anonKey && fetchFn);
    const base = enabled ? String(config.url).replace(/\/+$/, "") : "";
    async function call(path, body) {
      const token = getToken ? await getToken() : null;
      let res;
      try { res = await fetchFn(base + path, { method: body ? "POST" : "GET", headers: { apikey: config.anonKey, Authorization: "Bearer " + (token || config.anonKey), "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); }
      catch { throw Object.assign(new Error("network"), { code: "network" }); }
      const data = await res.json().catch(() => null);
      if (!res.ok) { const m = String((data && data.message) || ""); throw Object.assign(new Error(m || "error"), { code: /^[a-z_]+$/.test(m) ? m : "error", status: res.status }); }
      return data;
    }
    return {
      enabled,
      view: (order, secret) => call("/rest/v1/rpc/azal_order_removal", { p_order: order, p_secret: secret || null }),
      answer: (order, keep, secret) => call("/rest/v1/rpc/azal_order_removal_answer", { p_order: order, p_continue: Boolean(keep), p_secret: secret || null }),
      // The signed-in member's order waiting for an answer, if any (RLS: own orders only). A server without 0029 answers 400.
      async pendingForMember(uid) {
        try { const rows = await call("/rest/v1/orders?select=id&user_id=eq." + encodeURIComponent(uid) + "&removal_state=eq.pending&fulfilment_status=eq.placed&order=placed_at.desc&limit=1"); return Array.isArray(rows) && rows[0] ? rows[0].id : null; }
        catch (e) { if (e.status === 400) return null; throw e; }
      }
    };
  }

  const api = { createRemoval, S, UUID };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  /* ---------- browser ---------- */
  const auth = root.AZALAuth;
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const L = (k, v) => { let s = S[lang()][k] || S.en[k]; for (const x in v || {}) s = s.split("{" + x + "}").join(v[x]); return s; };
  const loc = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const money = (c) => new Intl.NumberFormat(loc(), { style: "currency", currency: "CAD" }).format((Number(c) || 0) / 100);
  const tf = (d) => new Intl.DateTimeFormat(loc(), { hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" }).format(d);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const itemName = (i) => (lang() === "fr" ? i.name_fr || i.name_en : i.name_en);
  const rm = createRemoval({ config: root.AZAL_SUPABASE || {}, fetch: root.fetch && root.fetch.bind(root), getToken: async () => { try { const s = auth && (await auth.session()); return s && s.access_token; } catch { return null; } } });
  root.AZALRemoval = rm;

  // One banner, painted into `box` for order `id` with `secret` (null for a signed-in member).
  function mount(box, id, secret) {
    let data = null, busy = false, outcome = "", err = "";
    function paint() {
      if (!data) { box.innerHTML = ""; return; }
      const items = data.items || [];
      const n = items.reduce((a, i) => a + (Number(i.quantity) || 1), 0);
      if (outcome || data.state !== "pending" || data.fulfilment_status !== "placed") {
        const msg = outcome === "yes" || data.state === "accepted" ? L("doneYes", { time: data.ready_by ? tf(new Date(data.ready_by)) : "—", refund: money(data.refund_cents) })
          : outcome === "no" || data.state === "refused" ? L("doneNo") : data.state === "expired" ? L("expired") : data.state ? L("closed") : L("nothing");
        box.innerHTML = '<div class="removal-banner is-done" role="status"><p>' + esc(msg) + '</p></div>';
        return;
      }
      const left = Math.max(1, Math.ceil((Date.parse(data.deadline) - Date.now()) / 60000));
      const names = items.map((i) => (Number(i.quantity) || 1) + "× " + itemName(i)).join(", ");
      box.innerHTML = '<section class="removal-banner" aria-labelledby="removalTitle"><span class="removal-timer">' + esc(L("within", { min: left })) + '</span>' +
        '<h2 id="removalTitle">' + esc(L("title", { n: n === 1 ? L("one") : L("many", { n }) })) + '</h2>' +
        '<p>' + L("body", { items: "<b>" + esc(names) + "</b>" }) + '</p>' +
        '<div class="removal-sum"><span>' + esc(L("newTotal")) + '</span><b dir="ltr">' + esc(money(data.new_total_cents)) + '</b></div>' +
        '<div class="removal-sum is-refund"><span>' + esc(L("refund")) + '</span><b dir="ltr">' + esc(money(data.refund_cents)) + '</b></div>' +
        '<button type="button" class="removal-yes" data-removal="yes"' + (busy ? " disabled" : "") + '>' + esc(busy ? L("working") : L(n === 1 ? "yes" : "yesMany")) + '</button>' +
        '<button type="button" class="removal-no" data-removal="no"' + (busy ? " disabled" : "") + '>' + esc(L("no")) + '</button>' +
        (err ? '<p class="removal-error" role="alert">' + esc(err) + '</p>' : "") +
        '<p class="removal-note">' + esc(L("noAnswer")) + '</p></section>';
    }
    async function load() {
      try { data = await rm.view(id, secret); err = ""; }
      catch (e) { if (e.code === "order_not_found") { box.innerHTML = '<p class="removal-banner is-done">' + esc(L("notFound")) + '</p>'; return; } err = L("error"); }
      paint();
    }
    box.addEventListener("click", async (e) => {
      const b = e.target.closest && e.target.closest("button[data-removal]");
      if (!b || busy) return;
      busy = true; err = ""; paint();
      try { data = await rm.answer(id, b.dataset.removal === "yes", secret); outcome = b.dataset.removal; }
      catch (x) { if (x.code === "already_answered" || x.code === "order_closed") { try { data = await rm.view(id, secret); } catch {} } else err = L("error"); }
      busy = false; paint();
    });
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    setInterval(() => { if (data && data.state === "pending" && !busy && !document.hidden) load(); }, 30000);
    return load();
  }
  root.AZALRemovalMount = mount;

  // order.html before 0031 (no tracking view yet): the email link opens the choice alone. track.js calls this
  // when the server has no azal_order_track; a page that still has #orderDecision runs it by itself.
  function page(box) {
    if (!rm.enabled) { box.innerHTML = '<p class="removal-banner is-done">' + esc(L("notFound")) + '</p>'; return; }
    const q = new URLSearchParams(root.location.search);
    const id = q.get("o") || "";
    const secret = q.get("t") || "";
    const head = document.getElementById("orderDecisionTitle") || document.getElementById("orderTrackTitle");
    if (head) head.textContent = L("pageTitle");
    if (!UUID.test(id)) { box.innerHTML = '<p class="removal-banner is-done">' + esc(L("notFound")) + '</p>'; return; }
    if (secret) { mount(box, id, secret); return; }
    // Signed in? A member opens their own order. Otherwise ask for the email used for the order.
    (async () => {
      const s = auth && (await auth.session().catch(() => null));
      if (s) { mount(box, id, null); return; }
      box.innerHTML = '<form class="removal-email"><label>' + esc(L("email")) + '<input type="email" name="email" required autocomplete="email"></label><button type="submit" class="removal-yes">' + esc(L("open")) + '</button></form>';
      box.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); mount(box, id, e.target.email.value.trim()); });
    })();
  }
  root.AZALRemovalPage = page;
  const decision = document.getElementById("orderDecision");
  if (decision) { page(decision); return; }
  // member.html: a banner above the Majlis card while an order waits for the member's answer.
  const anchor = document.querySelector(".member-preview");
  if (anchor && auth && rm.enabled) {
    const box = document.createElement("div"); box.className = "removal-slot"; anchor.prepend(box);
    const check = async () => { try { const s = await auth.session(); const uid = s && s.user && s.user.id; if (!uid) return; const id = await rm.pendingForMember(uid); if (id && box.dataset.order !== id) { box.dataset.order = id; mount(box, id, null); } } catch {} };
    check(); setInterval(() => { if (!document.hidden) check(); }, 30000);
  }
})(typeof window !== "undefined" ? window : globalThis);
