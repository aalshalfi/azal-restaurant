/* AZAL management area (Claude, ADM-1; owner F-OWN-6/7/10/13). One sign-in door: the member page signs you in,
   and the server-held role decides what opens. Authorization is the database's job (azal_is_admin(), RLS on every
   table); this page only reads, and only shows what the signed-in account's role allows. Nothing here writes.
   Built in ADM-1: the protected shell, the role check, and a read-only overview. Orders/customers (ADM-2), points
   adjustments (ADM-3) and staff management (ADM-4) are not shown until they exist: no dead navigation.
   Inert while window.AZAL_SUPABASE is null. Every value is rendered with textContent. */
(function (root) {
  "use strict";
  const TZ = "America/Toronto";
  const publicCode = (o) => (o && o.order_code != null ? String(o.order_code) : "");

  // Start of "today" in Toronto as an ISO instant (DST-safe, no library).
  function torontoMidnight(nowMs) {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(nowMs));
    const g = (k) => Number(p.find((x) => x.type === k).value);
    for (const off of [5, 4]) { // EST, EDT
      const cand = Date.UTC(g("year"), g("month") - 1, g("day"), off, 0);
      const h = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date(cand));
      if (Number(h) === 0) return new Date(cand).toISOString();
    }
    return new Date(Date.UTC(g("year"), g("month") - 1, g("day"), 5)).toISOString();
  }

  // Today's orders summarised. Paid orders only for the kitchen counts (unpaid ones never reach the kitchen).
  function summarise(orders) {
    const s = { newPaid: 0, inKitchen: 0, ready: 0, collected: 0, cancelled: 0, unpaid: 0, salesCents: 0, byBranch: {} };
    for (const o of orders || []) {
      const b = (s.byBranch[o.branch_slug] = s.byBranch[o.branch_slug] || { orders: 0, collected: 0 });
      b.orders++;
      if (o.fulfilment_status === "cancelled") { s.cancelled++; continue; }
      if (o.payment_status !== "paid") { s.unpaid++; continue; }
      if (o.fulfilment_status === "placed") s.newPaid++;
      else if (o.fulfilment_status === "accepted" || o.fulfilment_status === "preparing") s.inKitchen++;
      else if (o.fulfilment_status === "ready") s.ready++;
      else if (o.fulfilment_status === "handed_over") { s.collected++; b.collected++; s.salesCents += Number(o.total_cents || 0); }
    }
    return s;
  }

  function createAdmin({ config, fetch: fetchFn, getSession, now }) {
    const enabled = Boolean(config && config.url && config.anonKey && fetchFn);
    const base = enabled ? String(config.url).replace(/\/+$/, "") : "";
    now = now || (() => Date.now());
    async function call(path, token, { method = "GET", body, count } = {}) {
      let res;
      const headers = { apikey: config.anonKey, Authorization: "Bearer " + token, "Content-Type": "application/json" };
      if (count) headers.Prefer = "count=exact";
      try { res = await fetchFn(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
      catch { throw Object.assign(new Error("network"), { code: "network" }); }
      if (!res.ok) throw Object.assign(new Error("http_" + res.status), { code: res.status === 401 ? "signed_out" : "error", status: res.status });
      const data = await res.json().catch(() => null);
      if (count) { const r = res.headers && res.headers.get && res.headers.get("content-range"); const n = r ? Number(String(r).split("/")[1]) : NaN; return Number.isFinite(n) ? n : (Array.isArray(data) ? data.length : 0); }
      return data;
    }
    return {
      enabled,
      // Who is this, according to the SERVER: the admin check is azal_is_admin() (user_roles), the staff branches come
      // from the caller's own staff_branch_access rows (RLS: self or admin). A client can't make itself admin here:
      // every read below is filtered again by RLS.
      async access() {
        const s = enabled && getSession ? await getSession() : null;
        if (!s || !s.access_token) return { status: "signed_out" };
        const uid = s.user && s.user.id;
        const [isAdmin, roles, branches] = await Promise.all([
          call("/rest/v1/rpc/azal_is_admin", s.access_token, { method: "POST", body: {} }),
          call("/rest/v1/user_roles?select=role&user_id=eq." + encodeURIComponent(uid), s.access_token),
          call("/rest/v1/staff_branch_access?select=branch_slug&user_id=eq." + encodeURIComponent(uid), s.access_token)
        ]);
        const roleSet = new Set((roles || []).map((r) => r.role));
        const role = isAdmin === true ? "admin" : roleSet.has("manager") ? "manager" : roleSet.has("staff") ? "staff" : "customer";
        return { status: "signed_in", role, email: s.user && s.user.email, branches: (branches || []).map((b) => b.branch_slug) };
      },
      // Read-only overview for an admin: today's orders across ALL branches (admin RLS), and the member count.
      async salesReport({ period, startDate, endDate, branchSlug = null } = {}) {
        const s = await getSession();
        if (!s || !s.access_token) throw Object.assign(new Error("signed_out"), { code: "signed_out" });
        if (!["day", "month", "year"].includes(period) || !/^\d{4}-\d{2}-\d{2}$/.test(String(startDate || "")) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(String(endDate || "")) || endDate < startDate) {
          throw Object.assign(new Error("invalid_report_period"), { code: "invalid_report_period" });
        }
        return call("/rest/v1/rpc/azal_sales_report", s.access_token, {
          method: "POST", body: { p_period: period, p_start_date: startDate, p_end_date: endDate, p_branch_slug: branchSlug }
        });
      },
      async overview() {
        const s = await getSession();
        const since = torontoMidnight(now());
        // The kitchen line on Today: is any branch paused (0027)? Asked in the same round trip as the counts, so the
        // overview is not later than before; a server without the column, or any error, gives no line.
        const [orders, members, branches] = await Promise.all([
          call("/rest/v1/orders?select=id,order_code,branch_slug,fulfilment_status,payment_status,total_cents,placed_at&placed_at=gte." + encodeURIComponent(since) + "&order=placed_at.desc&limit=1000", s.access_token),
          call("/rest/v1/memberships?select=user_id&status=eq.active&limit=1", s.access_token, { count: true }),
          call("/rest/v1/branches?select=slug,orders_paused_until", s.access_token).catch(() => null)
        ]);
        const kitchen = Array.isArray(branches) ? branches.filter((x) => x.orders_paused_until && Date.parse(x.orders_paused_until) > now()).map((x) => ({ slug: x.slug, until: x.orders_paused_until })) : null;
        return Object.assign(summarise(orders), { members, since, kitchen, truncated: (orders || []).length >= 1000 });
      },
      // A1: the server filters and pages the directory; only one bounded page and its balances cross the wire.
      async customers({ search = "", limit = 50, offset = 0 } = {}) {
        const s = await getSession();
        if (!s || !s.access_token) throw Object.assign(new Error("signed_out"), { code: "signed_out" });
        const page = await call("/rest/v1/rpc/azal_admin_customer_directory_page", s.access_token, {
          method: "POST", body: { p_search: String(search || ""), p_limit: limit, p_offset: offset }
        });
        return {
          rows: Array.isArray(page && page.rows) ? page.rows.map(p => Object.assign({}, p, {
            membership: p.membership_status ? { status: p.membership_status, joined_at: p.joined_at } : null
          })) : [],
          total: Number(page && page.total || 0),
          limit: Number(page && page.limit || limit),
          offset: Number(page && page.offset || offset)
        };
      },
      async orders({ search = "", status = "all" } = {}) {
        const s = await getSession(); let rich = null;
        if (!s || !s.access_token) throw Object.assign(new Error("signed_out"), { code: "signed_out" });
        const rows = [];
        for (let offset = 0; ; offset += 500) {
          // Order-list reads deliberately exclude every customer contact field.
          // Concept 2026-11-30 (admin): the promised ready time and a pending question to the customer label each line;
          // the list stays contact-blind (no account ids, names or phones) until one order is opened. ready_by needs 0027 and removal_state 0029; an older server answers 400 and the base list is used.
          const base = "/rest/v1/orders?select=id,order_code,branch_slug,fulfilment_status,payment_status,subtotal_cents,discount_cents,redeemed_points,tax_rate_bps,tax_cents,total_cents,placed_at,scheduled_for,pickup_slot,order_items(quantity,item_name_en_snapshot,item_name_fr_snapshot)";
          const tail = "&order=placed_at.desc,id.desc&limit=500&offset=" + offset;
          let page;
          for (const extra of rich === false ? [""] : [",ready_by,removal_state,asap", ",ready_by,removal_state", ",ready_by", ""]) {
            try { page = await call(base + extra + tail, s.access_token); rich = extra !== ""; break; }
            catch (e) { if (e.status !== 400 || extra === "") throw e; }
          }
          rows.push(...(page || []));
          if (!page || page.length < 500) break;
          if (rows.length >= 100000) throw Object.assign(new Error("result_too_large"), { code: "error" });
        }
        const term = String(search || "").trim().toLocaleLowerCase();
        return rows.filter(o => (status === "all" || o.fulfilment_status === status) &&
          (!term || [o.id, publicCode(o), o.branch_slug].some(v => String(v || "").toLocaleLowerCase().includes(term))));
      },
      async orderDetail(orderId) {
        const s = await getSession();
        if (!s || !s.access_token) throw Object.assign(new Error("signed_out"), { code: "signed_out" });
        if (!/^[0-9a-f-]{36}$/i.test(String(orderId))) throw Object.assign(new Error("not_found"), { code: "not_found" });
        const rows = await call("/rest/v1/orders?select=id,order_code,user_id,branch_slug,fulfilment_type,fulfilment_status,payment_status,subtotal_cents,discount_cents,redeemed_points,tax_rate_bps,tax_cents,total_cents,scheduled_for,pickup_slot,customer_note,guest_name,guest_email,contact_phone,placed_at,updated_at,handed_over_at,order_items(id,quantity,unit_price_cents,line_total_cents,item_name_en_snapshot,item_name_fr_snapshot,order_item_options(id,option_name_en_snapshot,option_name_fr_snapshot,quantity,unit_delta_cents,line_delta_cents)),order_events(id,actor_user_id,event_type,from_status,to_status,details,created_at)&id=eq." + encodeURIComponent(orderId) + "&order_events.order=created_at.asc,id.asc&limit=1", s.access_token);
        if (!rows || !rows.length) throw Object.assign(new Error("not_found"), { code: "not_found" });
        const order = rows[0];
        const customer = order.user_id ? await call("/rest/v1/rpc/azal_admin_customer_contact", s.access_token, {
          method: "POST", body: { p_user_id: order.user_id }
        }) : null;
        return Object.assign({}, order, { customer: customer || null });
      }
    };
  }

  const api = { createAdmin, summarise, torontoMidnight, publicCode };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  /* ---------- browser wiring ---------- */
  const rootEl = document.getElementById("adminRoot");
  if (!rootEl) return;
  const auth = root.AZALAuth;
  const adm = createAdmin({ config: root.AZAL_SUPABASE || {}, fetch: root.fetch && root.fetch.bind(root), getSession: async () => { try { return auth && (await auth.session()); } catch { return null; } } });
  // T-27 report screen calls the narrow RPC client; the server remains the authorization boundary.
  root.AZALAdminAPI = adm;

  // Scheduled = the customer chose a later time that has not come yet. Every order stores its promised time in
  // scheduled_for, ASAP ones too, so the asap flag (0028) decides, as on the kitchen screen (staff.js). Without
  // the flag, an order due within 26 minutes of being placed is ASAP (ASAP promises placed + 20 min, rounded up).
  const isScheduled = (o) => {
    if (!o || !o.scheduled_for || Date.parse(o.scheduled_for) <= Date.now() || o.asap === true) return false;
    if (o.asap === false || !o.placed_at) return true;
    return Date.parse(o.scheduled_for) - Date.parse(o.placed_at) > 26 * 60000;
  };
  const S = {"en":{"title":"Management","teamAccount":"Team account (placed while signed in as staff, a manager or the Admin; not a customer)","inert":"The management area turns on when the site is connected.","signedOut":"Sign in first on the Majlis page with your management account.","signIn":"Go to sign in","notAdmin":"This area is for AZAL management. Your account doesn’t have access.","staffGo":"Open the kitchen orders screen","signedAs":"Signed in as {email} · {role}","r_admin":"Administrator","r_manager":"Manager","r_staff":"Branch staff","r_customer":"Member","previous":"Previous","next":"Next","page":"Page {current} of {total}","managerOperations":"Branch operations","managerScope":"Only your assigned branch is available here.","overview":"Today","since":"Since midnight, all branches","k_new":"New","k_kitchen":"Cooking","k_ready":"Ready","k_collected":"Picked up","k_cancelled":"Cancelled","k_unpaid":"Unpaid (never reach the kitchen)","sales":"Collected sales today: {amount}","members":"Active Majlis members: {n}","kitchen":"Kitchen screen","branch":"{branch}: {orders} orders today, {collected} collected","signOut":"Sign out","signingOut":"Signing out…","error":"We couldn’t load the overview. Refresh to try again.","truncated":"Showing the first 1,000 orders of today.","directory":"Customer directory","customerSearch":"Search name, phone, email or member number","search":"Search","noCustomers":"No matching customers.","memberNo":"Member #","balance":"Points balance","membership":"Membership","active":"Active","suspended":"Suspended","noMembership":"No membership row","ordersTitle":"All orders","orderSearch":"Search order code or branch","allStatuses":"All statuses","placed":"Received","accepted":"Accepted","preparing":"Preparing","ready":"Ready","handed_over":"Handed over","cancelled":"Cancelled","unpaid":"Unpaid","paid":"Paid","refunded":"Refunded","voided":"Voided","noOrders":"No matching orders.","view":"View details","order":"Order","customer":"Customer","branchLabel":"Branch","payment":"Payment","fulfilment":"Fulfilment","subtotal":"Subtotal","discount":"Discount","tax":"Tax","total":"Total","items":"Items","events":"Timeline","note":"Note","guest":"Guest","back":"Close","dataError":"Could not load the directory or order history.","showing":"Showing {n} of {total}","viewSite":"View site","heroLabel":"Collected sales today","heroSub":"{orders} orders today · {collected} picked up · {members} Majlis members","unpaidNote":"{n} unpaid checkout(s) today never reached the kitchen.","kitchenOn":"Kitchen taking orders","kitchenPaused":"Kitchen paused until {time}","kitchenPausedSome":"{branches} paused until {time}","openKitchen":"Open kitchen","st_new":"New","st_waiting":"Waiting for customer","st_cooking":"Cooking","st_cookingBy":"Cooking · ready {time}","st_late":"Late · promised {time}","st_ready":"Ready","st_done":"Picked up","st_doneRefunded":"Picked up · refunded","st_refundDue":"Cancelled · refund due","st_refunded":"Cancelled · refunded","st_cancelled":"Cancelled","st_unpaid":"Not paid","member":"Member","guestShort":"Guest","pointsUsed":"Points used ({n})","discountLine":"Discount","taxLine":"Tax ({rate}%)","totalPaid":"Total paid","ev_placed":"Placed","ev_paid":"Paid","ev_payment_succeeded":"Paid","ev_accept":"Accepted","ev_ready_by_set":"Ready time set · {min} min","ev_ready":"Ready","ev_auto_ready":"Ready · automatically at the promised time","ev_hand_over":"Picked up","ev_reject":"Rejected by the kitchen · “{reason}”","ev_cancel":"Cancelled · “{reason}”","ev_admin_cancel":"Cancelled · “{reason}”","ev_refund_succeeded":"Refunded","ev_refund_due":"Refund due · sent to the payment provider","ev_partial_refund_succeeded":"Part refunded · {amount}","ev_removal_proposed":"Kitchen asked the customer: out of {items}","ev_removal_accepted":"Customer continued without the missing items","ev_removal_refused":"Customer cancelled the order","ev_removal_expired":"No answer in 10 minutes: cancelled","ev_other":"{type}"},"fr":{"title":"Gestion","inert":"L’espace de gestion s’active quand le site est connecté.","signedOut":"Connectez-vous d’abord sur la page Majlis avec votre compte de gestion.","signIn":"Aller à la connexion","notAdmin":"Cet espace est réservé à la gestion d’AZAL. Votre compte n’y a pas accès.","staffGo":"Ouvrir l’écran des commandes de cuisine","signedAs":"Connecté : {email} · {role}","r_admin":"Administrateur","r_manager":"Gestionnaire","r_staff":"Personnel de succursale","r_customer":"Membre","previous":"Précédent","next":"","page":"Page {current} sur {total}","managerOperations":"Opérations de la succursale","managerScope":"Seule votre succursale attribuée est accessible.","overview":"Aujourd’hui","since":"Depuis minuit, toutes les succursales","k_new":"Nouvelles, payées","k_kitchen":"En cuisine","k_ready":"Prêtes à emporter","k_collected":"Récupérées","k_cancelled":"Annulées","k_unpaid":"Non payées (n’arrivent jamais en cuisine)","sales":"Ventes récupérées aujourd’hui : {amount}","members":"Membres Majlis actifs : {n}","kitchen":"Écran des commandes de cuisine","branch":"{branch} : {orders} commandes aujourd’hui, {collected} récupérées","signOut":"Se déconnecter","signingOut":"Déconnexion…","error":"Impossible de charger l’aperçu. Actualisez pour réessayer.","truncated":"Les 1 000 premières commandes d’aujourd’hui sont affichées.","directory":"Répertoire des clients","customerSearch":"Rechercher par nom, téléphone, courriel ou numéro de membre","search":"Rechercher","noCustomers":"Aucun client correspondant.","memberNo":"Membre nº","balance":"Solde de points","membership":"Adhésion","active":"Active","suspended":"Suspendue","noMembership":"Aucune adhésion","ordersTitle":"Toutes les commandes","orderSearch":"Rechercher le code de commande ou la succursale","allStatuses":"Tous les statuts","placed":"Reçue","accepted":"Acceptée","preparing":"En préparation","ready":"Prête","handed_over":"Remise","cancelled":"Annulée","unpaid":"Non payée","paid":"Payée","refunded":"Remboursée","voided":"Annulée","noOrders":"Aucune commande correspondante.","view":"Voir les détails","order":"Commande","customer":"Client","branchLabel":"Succursale","payment":"Paiement","fulfilment":"État","subtotal":"Sous-total","discount":"Rabais","tax":"Taxes","total":"Total","items":"Articles","events":"Historique","note":"Note du client","guest":"Invité","back":"Fermer les détails","dataError":"Impossible de charger le répertoire ou l’historique.","showing":"Affichage de {n} sur {total}","viewSite":"Voir le site"},"ar":{"title":"الإدارة","inert":"تعمل صفحة الإدارة عند ربط الموقع.","signedOut":"سجّل دخولك أولاً من صفحة المجلس بحساب الإدارة.","signIn":"اذهب لتسجيل الدخول","notAdmin":"هذه الصفحة لإدارة أزال فقط، وحسابك لا يملك صلاحية الدخول إليها.","staffGo":"افتح شاشة طلبات المطبخ","signedAs":"مسجّل باسم {email} · {role}","r_admin":"مدير","r_manager":"مدير فرع","r_staff":"موظف فرع","r_customer":"عضو","previous":"السابق","next":"","page":"الصفحة {current} من {total}","managerOperations":"عمليات الفرع","managerScope":"يمكنك الوصول إلى فرعك المعيّن فقط.","overview":"اليوم","since":"منذ منتصف الليل، كل الفروع","k_new":"جديدة ومدفوعة","k_kitchen":"في المطبخ","k_ready":"جاهزة للاستلام","k_collected":"استُلمت","k_cancelled":"أُلغيت","k_unpaid":"غير مدفوعة (لا تصل إلى المطبخ)","sales":"مبيعات الطلبات المستلمة اليوم: {amount}","members":"أعضاء المجلس النشطون: {n}","kitchen":"شاشة طلبات المطبخ","branch":"{branch}: {orders} طلبات اليوم، استُلم منها {collected}","signOut":"تسجيل الخروج","signingOut":"جارٍ تسجيل الخروج…","error":"تعذّر تحميل الملخص. حدّث الصفحة وحاول مرة أخرى.","truncated":"نعرض أول 1,000 طلب من طلبات اليوم.","directory":"دليل العملاء","customerSearch":"ابحث بالاسم أو الهاتف أو البريد أو رقم العضوية","search":"بحث","noCustomers":"لا يوجد عملاء مطابقون.","memberNo":"رقم العضوية","balance":"رصيد النقاط","membership":"العضوية","active":"نشطة","suspended":"موقوفة","noMembership":"لا توجد عضوية","ordersTitle":"جميع الطلبات","orderSearch":"ابحث برقم الطلب أو الفرع","allStatuses":"كل الحالات","placed":"وصل الطلب","accepted":"تم القبول","preparing":"قيد التحضير","ready":"جاهز للاستلام","handed_over":"تم التسليم","cancelled":"ملغي","unpaid":"غير مدفوع","paid":"مدفوع","refunded":"مسترد","voided":"ملغي الدفع","noOrders":"لا توجد طلبات مطابقة.","view":"عرض التفاصيل","order":"الطلب","customer":"العميل","branchLabel":"الفرع","payment":"الدفع","fulfilment":"حالة التنفيذ","subtotal":"المجموع الفرعي","discount":"الخصم","tax":"الضريبة","total":"الإجمالي","items":"الأصناف","events":"سجل الأحداث","note":"ملاحظة العميل","guest":"ضيف","back":"إغلاق التفاصيل","dataError":"تعذّر تحميل دليل العملاء أو سجل الطلبات.","showing":"نعرض {n} من {total}","viewSite":"عرض الموقع"}};
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const L = (k, v) => { let s = S[lang()][k] || S.en[k] || k; for (const x in v || {}) s = s.split("{" + x + "}").join(v[x]); return s; };
  const loc = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const money = (c) => { const s = new Intl.NumberFormat(loc(), { style: "currency", currency: "CAD" }).format(Number(c || 0) / 100); return lang() === "ar" ? "⁦" + s.replace(/‏/g, "") + "⁩" : s; };
  const num = (n) => new Intl.NumberFormat(loc()).format(n);
  // Business times are Toronto times on every screen (the kitchen and the guest already show them this way),
  // whatever time zone the manager's device is set to.
  const when = (iso) => new Intl.DateTimeFormat(loc(), { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  // A member number is an identifier, not a quantity: shown exactly as on the member's card (10001, never 10,001).
  const memberNo = (n) => String(n);
  // A branch is shown by name (ottawa -> Ottawa, new-york -> New York); the slug stays the key everywhere else.
  const branchName = (slug) => String(slug || "").split(/[-_]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  root.AZALBranchName = branchName;
  const torontoDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const clock = (iso) => new Intl.DateTimeFormat(loc(), { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  // Concept 2026-11-30: a line shows only the time for today's orders, the full Toronto date and time otherwise.
  const whenShort = (iso) => (iso && torontoDay(new Date(iso)) === torontoDay(new Date()) ? clock(iso) : when(iso));
  // One colour-coded status per order, joining what the kitchen and the payment say (concept frame 2).
  function orderStatus(o) {
    const f = o.fulfilment_status, pay = o.payment_status, rb = o.ready_by && Date.parse(o.ready_by);
    if (f === "cancelled") return pay === "paid" ? ["st_refundDue", "is-red"] : pay === "refunded" ? ["st_refunded", "is-muted"] : ["st_cancelled", "is-muted"];
    if (pay !== "paid" && pay !== "refunded") return ["st_unpaid", "is-muted"];
    if (f === "handed_over") return [pay === "refunded" ? "st_doneRefunded" : "st_done", "is-muted"];
    if (f === "placed") return o.removal_state === "pending" ? ["st_waiting", "is-amber"] : ["st_new", "is-gold"];
    if (f === "accepted" || f === "preparing") return rb && rb < Date.now() ? ["st_late", "is-red", { time: clock(o.ready_by) }] : rb ? ["st_cookingBy", "is-green", { time: clock(o.ready_by) }] : ["st_cooking", "is-green"];
    if (f === "ready") return ["st_ready", "is-blue"];
    return [f || "—", "is-muted"];
  }
  const statusChip = (o) => { const [k, tone, v] = orderStatus(o); return el("span", "admin-chip " + tone, L(k, v)); };
  function eventText(ev) {
    const d = ev.details || {}, t = ev.event_type || "";
    const key = "ev_" + t;
    if (S.en[key]) return L(key, { min: d.minutes != null ? num(d.minutes) : "—", reason: d.reason || "—", amount: money(d.refund_cents || d.amount_cents || 0),
      items: (d.items || []).map((x) => (x.quantity || 1) + "× " + (x.name_en || "")).join(", ") || "—" });
    return L("ev_other", { type: t.replace(/_/g, " ") });
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const link = (href, text, cls) => { const a = el("a", cls || "text-link dark-link", text); a.href = href; return a; };

  let acc = null, ov = null, failed = false, seq = 0, signingOut = false;
  let directoryRows = [], directoryTotal = 0, directoryPage = 0, directorySearch = "", orderRows = [], detailRow = null, workspaceError = false, orderVisible = 100;
  // Sign-out ends the session (server logout + the local session key) and drops every number on this page at once,
  // then lands on the member page, signed out. A later visit here finds no session and shows the signed-out state.
  async function signOut() {
    if (signingOut) return;
    signingOut = true; seq++; ov = null; directoryRows = []; directoryTotal = 0; directoryPage = 0; orderRows = []; detailRow = null; paint();
    try { if (auth) await auth.signOut(); } catch {}
    acc = { status: "signed_out" }; directoryRows = []; orderRows = []; detailRow = null; paint();
    try { root.location.replace("member.html"); } catch {}
  }
  function workspace() {
    const wrap = el("div", "admin-workspace");
    if (workspaceError) wrap.append(el("p", "member-history-error", L("dataError")));
    const customers = el("section", "admin-panel"); customers.append(el("h2", null, L("directory")));
    const cform = el("form", "admin-filter");
    const ci = el("input", "admin-search"); ci.type = "search"; ci.value = directorySearch; ci.placeholder = L("customerSearch"); ci.setAttribute("aria-label", L("customerSearch"));
    const cb = el("button", "button button-gold", L("search")); cb.type = "submit"; cform.append(ci,cb);
    cform.addEventListener("submit", async e => {
      e.preventDefault(); cb.disabled=true; const requestSeq=seq; directorySearch=ci.value.trim(); directoryPage=0;
      try { const page=await adm.customers({search:directorySearch,limit:50,offset:0}); if(requestSeq!==seq||!acc||acc.status!=="signed_in"||acc.role!=="admin"||signingOut)return; directoryRows=page.rows; directoryTotal=page.total; workspaceError=false; }
      catch { if(requestSeq!==seq||!acc||acc.role!=="admin"||signingOut)return; workspaceError=true; }
      paint();
    });
    const shownStart = directoryTotal ? directoryPage*50+1 : 0;
    const shownEnd = directoryPage*50+directoryRows.length;
    customers.append(cform,el("p","admin-note",L("showing",{n:num(shownEnd),total:num(directoryTotal)})));
    if(!directoryRows.length) customers.append(el("p","admin-note",L("noCustomers")));
    for(const p of directoryRows){
      const card=el("article","admin-record"); card.dataset.userId=p.user_id; card.dataset.balance=String(Number(p.balance||0));
      card.append(el("strong",null,p.display_name||"—"),el("span","admin-record-meta",L("memberNo")+": "+(p.member_number==null?"—":memberNo(p.member_number))),
        el("span","admin-record-meta",(p.phone||"—")+" · "+L("balance")+": "+num(p.balance||0)),
        el("span","admin-record-meta",p.email||"—"),
        el("span","admin-record-meta",L("membership")+": "+(p.membership?L(p.membership.status):L("noMembership"))));
      customers.append(card);
    }
    const pager=el("div","admin-filter admin-pager");
    const prev=el("button","button admin-detail-button",L("previous")); prev.type="button"; prev.disabled=directoryPage===0;
    prev.addEventListener("click",async()=>{if(directoryPage===0)return;const nextPage=directoryPage-1,requestSeq=seq;try{const page=await adm.customers({search:directorySearch,limit:50,offset:nextPage*50});if(requestSeq!==seq||!acc||acc.role!=="admin"||signingOut)return;directoryPage=nextPage;directoryRows=page.rows;directoryTotal=page.total;workspaceError=false;}catch{if(requestSeq!==seq||!acc||acc.role!=="admin"||signingOut)return;workspaceError=true;}paint();});
    const next=el("button","button admin-detail-button",L("next")); next.type="button"; next.disabled=(directoryPage+1)*50>=directoryTotal;
    next.addEventListener("click",async()=>{if((directoryPage+1)*50>=directoryTotal)return;const nextPage=directoryPage+1,requestSeq=seq;try{const page=await adm.customers({search:directorySearch,limit:50,offset:nextPage*50});if(requestSeq!==seq||!acc||acc.role!=="admin"||signingOut)return;directoryPage=nextPage;directoryRows=page.rows;directoryTotal=page.total;workspaceError=false;}catch{if(requestSeq!==seq||!acc||acc.role!=="admin"||signingOut)return;workspaceError=true;}paint();});
    pager.append(prev,el("span","admin-note",L("page",{current:num(directoryPage+1),total:num(Math.max(1,Math.ceil(directoryTotal/50)))})),next);
    customers.append(pager);
    const orders=el("section","admin-panel"); orders.append(el("h2",null,L("ordersTitle")));
    const oform=el("form","admin-filter");
    const oi=el("input","admin-search"); oi.type="search"; oi.placeholder=L("orderSearch"); oi.setAttribute("aria-label",L("orderSearch"));
    const os=el("select","admin-status"); os.setAttribute("aria-label",L("allStatuses"));
    for(const [v,label] of [["all",L("allStatuses")],["placed",L("placed")],["accepted",L("accepted")],["preparing",L("preparing")],["ready",L("ready")],["handed_over",L("handed_over")],["cancelled",L("cancelled")]]){const op=el("option",null,label);op.value=v;os.append(op);}
    const ob=el("button","button button-gold",L("search")); ob.type="submit"; oform.append(oi,os,ob);
    oform.addEventListener("submit",async e=>{e.preventDefault();ob.disabled=true;const requestSeq=seq;try{const rows=await adm.orders({search:oi.value,status:os.value});if(requestSeq!==seq||!acc||acc.status!=="signed_in"||acc.role!=="admin"||signingOut)return;orderRows=rows;orderVisible=100;workspaceError=false;}catch{if(requestSeq!==seq||!acc||acc.role!=="admin"||signingOut)return;workspaceError=true;}paint();});
    {const note=el("p","admin-note admin-order-showing",L("showing",{n:num(Math.min(orderVisible,orderRows.length)),total:num(orderRows.length)}));
     // The Active / Scheduled / History tabs (admin-shell.js) rewrite this line for the tab on show, so it never counts the other tabs' orders.
     const tabOf=o=>["handed_over","cancelled"].includes(o.fulfilment_status)?"history":isScheduled(o)?"scheduled":"active";
     const per={active:0,scheduled:0,history:0};for(const o of orderRows)per[tabOf(o)]++;
     note.dataset.tpl=L("showing");for(const k in per)note.dataset[k]=String(per[k]);
     orders.append(oform,note);}
    if(!orderRows.length) orders.append(el("p","admin-note",L("noOrders")));
    for(const o of orderRows.slice(0,orderVisible)){
      const card=el("article","admin-record admin-order-row");
      card.dataset.orderCard="1"; card.dataset.orderId=o.id; card.dataset.orderCode=publicCode(o); card.dataset.status=o.fulfilment_status; card.dataset.paymentStatus=o.payment_status; card.dataset.scheduled=String(isScheduled(o));
      card.dataset.placedAt=o.placed_at||""; card.dataset.branch=o.branch_slug||""; if(o.ready_by)card.dataset.readyBy=o.ready_by; if(o.removal_state)card.dataset.removal=o.removal_state; card.dataset.totalCents=String(o.total_cents||0);
      const code=el("strong","admin-row-code"); code.append(el("span","visually-hidden",L("order")+" "),document.createTextNode(publicCode(o)));
      card.append(code,statusChip(o),
        el("span","admin-row-items",(o.order_items||[]).map(i=>i.quantity+"× "+(lang()==="fr"?i.item_name_fr_snapshot||i.item_name_en_snapshot:i.item_name_en_snapshot)).join(", ")),
        el("span","admin-record-meta admin-row-who",whenShort(o.placed_at)),
        el("span","admin-row-ready",o.ready_by?whenShort(o.ready_by):""),
        el("span","admin-row-branch",branchName(o.branch_slug)),
        el("span","admin-row-amt",money(o.total_cents)));
      const view=el("button","button admin-detail-button admin-row-open",L("view"));view.type="button";view.setAttribute("aria-label",L("view")+" · "+L("order")+" "+publicCode(o));view.addEventListener("click",async()=>{view.disabled=true;const requestSeq=seq;try{const row=await adm.orderDetail(o.id);if(requestSeq!==seq||!acc||acc.status!=="signed_in"||acc.role!=="admin"||signingOut)return;detailRow=row;workspaceError=false;}catch{if(requestSeq!==seq||!acc||acc.role!=="admin"||signingOut)return;workspaceError=true;}paint();});
      card.append(view);orders.append(card);
    }
    if(orderRows.length>orderVisible){const more=el("button","button admin-detail-button",L("more"));more.type="button";more.addEventListener("click",()=>{orderVisible+=100;paint();});orders.append(more);}
    if(detailRow){
      const d=el("section","admin-panel admin-order-detail");d.dataset.orderId=detailRow.id;d.dataset.orderCode=publicCode(detailRow);d.dataset.status=detailRow.fulfilment_status;d.dataset.paymentStatus=detailRow.payment_status;d.dataset.totalCents=String(detailRow.total_cents||0);d.dataset.redeemedPoints=String(detailRow.redeemed_points||0);
      // The close button stays the only direct child button (the shell's Back and deep links press it).
      const close=el("button","button admin-detail-button admin-detail-close",L("back"));close.type="button";close.addEventListener("click",()=>{detailRow=null;paint();});
      const head=el("div","admin-detail-head");head.append(el("h2",null,L("order")+" "+publicCode(detailRow)),statusChip(detailRow));
      d.append(close,head);
      const cust=detailRow.customer;
      d.append(el("p","admin-line admin-detail-who",L("customer")+": "+(cust?[cust.display_name,cust.member_number?"#"+cust.member_number:"",cust.phone,cust.email].filter(Boolean).join(" · "):detailRow.user_id?L("teamAccount"):[detailRow.guest_name||L("guest"),detailRow.guest_email,detailRow.contact_phone].filter(Boolean).join(" · "))+" · "+branchName(detailRow.branch_slug)+" · "+when(detailRow.placed_at)));
      const rec=el("ul","admin-receipt");
      const line=(label,amount,cls)=>{const li=el("li",cls||null);li.append(el("span",null,label),el("span","admin-receipt-amt",amount));rec.append(li);return li;};
      for(const it of detailRow.order_items||[]){line(num(it.quantity)+"× "+it.item_name_en_snapshot,money(it.line_total_cents),it.removed_at?"is-removed":null);for(const op of it.order_item_options||[])line("— "+op.option_name_en_snapshot+(Number(op.quantity)>1?" × "+num(op.quantity):""),money(op.line_delta_cents),"is-option");}
      line(L("subtotal"),money(detailRow.subtotal_cents),"is-sub");
      if(Number(detailRow.discount_cents)>0)line(Number(detailRow.redeemed_points)>0?L("pointsUsed",{n:"−"+num(detailRow.redeemed_points)}):L("discountLine"),"−"+money(detailRow.discount_cents),"is-sub");
      line(L("taxLine",{rate:Number(detailRow.tax_rate_bps||0)/100}),money(detailRow.tax_cents),"is-sub");
      line(L("totalPaid"),money(detailRow.total_cents),"is-total");
      d.append(rec);
      if(detailRow.customer_note)d.append(el("p","admin-line admin-detail-note",L("note")+": "+detailRow.customer_note));
      d.append(el("h3",null,L("events")));
      const tl=el("ol","admin-timeline");
      for(const ev of detailRow.order_events||[]){const li=el("li");li.dataset.event=ev.event_type||"";li.append(el("b",null,whenShort(ev.created_at)),el("span",null,eventText(ev)));tl.append(li);}
      d.append(tl);
      wrap.append(d);
    }
    wrap.append(customers,orders);return wrap;
  }
  function paint() {
    // The standalone admin header (no public nav, cart or footer) follows the page language too.
    const headLabel = document.querySelector(".admin-header-label"); if (headLabel) headLabel.textContent = L("title");
    const headSite = document.querySelector(".admin-header-site"); if (headSite) headSite.textContent = L("viewSite");
    const h = el("h1", "admin-title", L("title"));
    if (!adm.enabled) return rootEl.replaceChildren(h, el("p", "admin-note", L("inert")));
    if (!acc) return rootEl.replaceChildren(h, el("p", "admin-note", "…"));
    if (acc.status !== "signed_in") return rootEl.replaceChildren(h, el("p", "admin-note", L("signedOut")), link("member.html", L("signIn"), "button button-gold"));
    // T-01 / F-OWN-19: identity + sign-out on every signed-in state of this page.
    const who = el("div", "admin-who-bar");
    const out = el("button", "button admin-signout", L(signingOut ? "signingOut" : "signOut")); out.type = "button"; out.id = "adminSignOut"; out.disabled = signingOut;
    out.addEventListener("click", signOut);
    who.append(el("p", "admin-who", L("signedAs", { email: acc.email || "", role: L("r_" + acc.role) })), out);
    if (acc.role === "manager") {
      const manager = el("section", "admin-panel manager-operations"); manager.id = "managerOperations"; manager.append(el("h2", null, L("managerOperations")), el("p", "admin-note", L("managerScope")));
      return rootEl.replaceChildren(h, who, manager);
    }
    if (acc.role !== "admin") {
      const parts = [h, who, el("p", "admin-note", L("notAdmin"))];
      if (acc.role === "staff") parts.push(link("staff.html", L("staffGo"), "button button-gold"));
      return rootEl.replaceChildren(...parts);
    }
    const parts = [h, who];
    // Concept 2026-11-30 (admin, frame 1): the money first, then the day's flow; the kitchen line on top.
    const sec = el("section", "admin-panel admin-today"); sec.setAttribute("aria-labelledby", "admOverview");
    const kline = el("p", "admin-kitchen-line");
    const paused = ov && Array.isArray(ov.kitchen) ? ov.kitchen : null;
    if (paused && paused.length) { kline.classList.add("is-paused"); const until = paused.map((x) => Date.parse(x.until)).sort((x, y) => y - x)[0];
      kline.append(el("span", "admin-kitchen-dot"), el("b", null, Object.keys(ov.byBranch).length > 1 || paused.length > 1 ? L("kitchenPausedSome", { branches: paused.map((x) => branchName(x.slug)).join(", "), time: clock(new Date(until).toISOString()) }) : L("kitchenPaused", { time: clock(new Date(until).toISOString()) }))); }
    else kline.append(el("span", "admin-kitchen-dot"), el("b", null, paused ? L("kitchenOn") : L("kitchen")));
    // #44 (Decision 17): no doorway from Management into the Kitchen; the line reports the kitchen state only.
    const h2 = el("h2", "admin-today-label", L("overview")); h2.id = "admOverview";
    sec.append(kline);
    const hero = el("div", "admin-hero"); hero.append(h2, el("p", "admin-since", L("since")));
    if (failed) hero.append(el("p", "member-history-error", L("error")));
    else if (!ov) hero.append(el("p", "admin-note", "…"));
    else {
      const total = Object.values(ov.byBranch).reduce((a, x) => a + x.orders, 0);
      hero.append(el("p", "admin-hero-label", L("heroLabel")), el("p", "admin-hero-amount", money(ov.salesCents)),
        el("p", "admin-hero-sub", L("heroSub", { orders: num(total), collected: num(ov.collected), members: num(ov.members) })));
      const grid = el("dl", "admin-kpis admin-flow");
      for (const [k, v, view] of [["k_new", ov.newPaid, "active"], ["k_kitchen", ov.inKitchen, "active"], ["k_ready", ov.ready, "active"], ["k_collected", ov.collected, "history"], ["k_cancelled", ov.cancelled, "history"]]) {
        const d = el("div", "admin-kpi" + (k === "k_new" && v > 0 ? " is-hot" : "")); d.dataset.view = view; d.dataset.kpi = k; d.append(el("dt", null, L(k)), el("dd", null, num(v))); grid.append(d);
      }
      hero.append(grid);
    }
    sec.append(hero);
    if (ov && !failed) {
      const by = Object.entries(ov.byBranch);
      if (by.length) { const bl = el("div", "admin-branch-lines"); for (const [b, x] of by) bl.append(el("p", "admin-line", L("branch", { branch: branchName(b), orders: num(x.orders), collected: num(x.collected) }))); sec.append(bl); }
      if (ov.unpaid) sec.append(el("p", "admin-note", L("unpaidNote", { n: num(ov.unpaid) })));
      if (ov.truncated) sec.append(el("p", "admin-note", L("truncated")));
    }
    parts.push(sec);
    parts.push(workspace());
    rootEl.replaceChildren(...parts);
  }
  async function load() {
    const my = ++seq;
    try { acc = await adm.access(); } catch (e) { acc = { status: e.code === "signed_out" ? "signed_out" : "signed_in", role: "customer", email: "" }; }
    if (my !== seq) return;
    root.AZALAdminAccess = acc;
    if (acc.role !== "admin") ov = null;
    paint();
    if (acc.role === "admin") {
      let o = null, bad = false;
      try { o = await adm.overview(); } catch { bad = true; }
      if (my !== seq) return; // invalidated while waiting: discard
      ov = o; failed = bad;
      if (!bad) { try { const data = await Promise.all([adm.customers({search:directorySearch,limit:50,offset:0}), adm.orders()]); if (my !== seq) return; directoryRows=data[0].rows; directoryTotal=data[0].total; directoryPage=0; orderRows=data[1]; workspaceError=false; } catch { if (my !== seq) return; workspaceError=true; } }
      paint();
    }
  }
  // ChatGPT #62 review: management data never outlives the session that fetched it. On a sign-out here, a sign-out or
  // account switch in another tab (storage event on the session key), or when the page comes back into view, the
  // counts are dropped at once, in-flight answers are discarded (seq), and the role is checked again.
  function invalidate() { seq++; acc = null; ov = null; directoryRows = []; directoryTotal = 0; directoryPage = 0; orderRows = []; detailRow = null; failed = false; workspaceError = false; paint(); if (adm.enabled) load(); }
  const AUTH_KEY = "azal-auth-v1";
  root.addEventListener("storage", (e) => { if (e.key === AUTH_KEY || e.key === null) invalidate(); });
  document.addEventListener("azal:auth", (e) => { if (!e.detail || e.detail.status !== "signed_in") invalidate(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && acc && acc.role === "admin") invalidate(); });
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  if (adm.enabled) load(); else paint();
})(typeof window !== "undefined" ? window : globalThis);
