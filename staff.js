/* AZAL kitchen orders screen (Claude, ORD-REAL step 3). Staff see PAID orders for their branch by pickup time and move
   them on: Accept -> Ready -> Handed over. Handing over completes the points (member ledger, or a guest's pending claim)
   inside staff_update_order. Reads go through the existing staff RLS (orders_read_owner_staff); writes only through
   the guarded function. Inert while window.AZAL_SUPABASE is null. */
(function (root) {
  "use strict";
  // Inside the kitchen tablet app: the compact landscape layout (owner-approved docs/design-concepts/2026-12-07-kitchen-tablet-app.png).
  try { if (root && root.AzalPrintBridge && root.document) root.document.documentElement.classList.add("is-kitchen-app"); } catch (_) { /* not a browser */ }

  const NEXT = { placed: "accept", accepted: "ready", preparing: "ready", ready: "hand_over" };
  // Timer colour (design plan, kitchen item 3): green before the promised time, amber once it has passed, red from
  // 15 minutes after it. An order with no promised time stays green.
  const LATE_RED_MS = 15 * 60000;
  function timerTone(dueMs, nowMs) { if (!Number.isFinite(dueMs)) return "ok"; const over = nowMs - dueMs; return over < 0 ? "ok" : over < LATE_RED_MS ? "warn" : "late"; }
  // Long waits read in hours or days, never as thousands of minutes: [string key, values].
  function durParts(min) { min = Math.max(0, Math.floor(Number(min) || 0)); return min < 60 ? ["age", { min }] : min < 1440 ? ["hm", { h: Math.floor(min / 60), m: min % 60 }] : ["dh", { d: Math.floor(min / 1440), h: Math.floor(min % 1440 / 60) }]; }
  const code = (order) => { const value = String(order && order.order_code != null ? order.order_code : ""); return /^\d{6}$/.test(value) ? value : ""; };
  // Two active orders sharing a 6-character code are flagged so the counter checks the pickup time.
  function createStaff({ config, fetch: fetchFn, getToken, branch }) {
    const enabled = Boolean(config && config.url && config.anonKey && fetchFn);
    const base = enabled ? String(config.url).replace(/\/+$/, "") : "";
    branch = branch || "ottawa";
    let allowedBranches = [];
    async function call(path, { method = "GET", body } = {}) {
      const token = getToken && (await getToken());
      if (!token) throw Object.assign(new Error("signed_out"), { code: "signed_out" });
      let res;
      try { res = await fetchFn(base + path, { method, headers: { apikey: config.anonKey, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); }
      catch { throw Object.assign(new Error("network"), { code: "network" }); }
      let data = null; try { data = await res.json(); } catch {}
      if (!res.ok) { const m = String((data && data.message) || "error"); throw Object.assign(new Error(m), { code: res.status === 401 ? "signed_out" : /^[a-z_]+$/.test(m) ? m : "error", status: res.status }); }
      return data;
    }
    async function fetchAllPages(query, limitCode) {
      // Stay below PostgREST's usual max-rows boundary and never treat a capped page as complete.
      const pageSize = 500, maxRows = 10000, all = [];
      for (let offset = 0; offset <= maxRows; offset += pageSize) {
        const limit = offset === maxRows ? 1 : Math.min(pageSize, maxRows - offset);
        const page = (await call("/rest/v1/orders?" + query + "&limit=" + limit + "&offset=" + offset)) || [];
        if (!Array.isArray(page)) throw Object.assign(new Error("invalid_page"), { code: "invalid_page" });
        if (offset === maxRows && page.length) throw Object.assign(new Error(limitCode), { code: limitCode });
        all.push(...page);
        if (page.length < limit) break;
      }
      return all;
    }
    return {
      enabled,
      async branches() { const list = await call("/rest/v1/rpc/azal_staff_my_branches", { method: "POST", body: {} }); allowedBranches = Array.isArray(list) ? list : []; return allowedBranches.slice(); },
      setBranch(next) { if (!allowedBranches.includes(next)) throw Object.assign(new Error("bad_branch"), { code: "bad_branch" }); branch = next; return branch; },
      currentBranch() { return branch; },
      async isStaff() { return (await call("/rest/v1/rpc/azal_staff_can_access", { method: "POST", body: { p_branch_slug: branch } })) === true; },
      // 0044: the kitchen's bookings (Request #44). Kitchen accounts only; the phone comes one booking at a time, logged.
      bookings(view) { return call("/rest/v1/rpc/azal_host_bookings", { method: "POST", body: { p_branch: branch, p_view: view } }); },
      bookingPhone(id) { return call("/rest/v1/rpc/azal_booking_phone", { method: "POST", body: { p_reservation: id } }); },
      setBooking(id, status, reason) { return call("/rest/v1/rpc/staff_set_reservation_status", { method: "POST", body: { p_reservation: id, p_status: status, p_reason: reason || null } }); },
      // 0047: Sales for today, this week or this month (totals only). Null when the server does not have 0047 yet.
      async sales(period) {
        try { return await call("/rest/v1/rpc/azal_staff_sales", { method: "POST", body: { p_branch_slug: branch, p_period: period } }); }
        catch (e) { if (e && (e.status === 404 || e.code === "PGRST202")) return null; throw e; }
      },
      async todaySummary() {
        return call("/rest/v1/rpc/azal_staff_today_summary", { method: "POST", body: { p_branch_slug: branch } });
      },
      async history() {
        const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
        const parts = (date) => Object.fromEntries(fmt.formatToParts(date).map(p => [p.type, p.value]));
        const now = parts(new Date());
        const today = now.year + "-" + now.month + "-" + now.day;
        const nextDate = new Date(Date.UTC(Number(now.year), Number(now.month) - 1, Number(now.day) + 1)).toISOString().slice(0, 10);
        const midnight = (day) => {
          const naive = Date.parse(day + "T00:00:00Z");
          const wallParts = parts(new Date(naive + 12 * 60 * 60 * 1000));
          const wall = Date.UTC(Number(wallParts.year), Number(wallParts.month) - 1, Number(wallParts.day), Number(wallParts.hour), Number(wallParts.minute), Number(wallParts.second));
          return new Date(naive - (wall - (naive + 12 * 60 * 60 * 1000))).toISOString();
        };
        const start = midnight(today), end = midnight(nextDate);
        const baseQuery = "select=id,order_code,placed_at,fulfilment_status,order_items(quantity,item_name_en_snapshot,item_name_fr_snapshot)" +
          "&branch_slug=eq." + encodeURIComponent(branch) + "&payment_status=in.(paid,refunded)" +
          "&fulfilment_status=in.(handed_over,cancelled)&placed_at=gte." + encodeURIComponent(start) +
          "&placed_at=lt." + encodeURIComponent(end) + "&order=placed_at.desc,id.desc";
        // A bounded page walk prevents PostgREST's server max-rows from silently truncating History.
        return fetchAllPages(baseQuery, "history_limit_reached");
      },
      async list() {
        // T-02: contact_phone (0010) so the kitchen can call; one fallback for a server without 0010 (400, unknown column).
        // Request #41: order_events(accepted) gives "In production" its age from the accepted time (staff may read the
        // events of their branch's orders, policy order_events_read_owner_staff); only the accept rows are returned.
        const q = (extra, itemExtra = "") => "select=id,order_code,user_id,pickup_slot,scheduled_for,customer_note,fulfilment_status,total_cents" + extra + ",order_items(quantity,item_name_en_snapshot,item_name_fr_snapshot" + itemExtra + ",order_item_options(quantity,option_name_en_snapshot,option_name_fr_snapshot)),order_events(to_status,created_at)" +
          "&order_events.to_status=eq.accepted&branch_slug=eq." + encodeURIComponent(branch) + "&payment_status=eq.paid&fulfilment_status=not.in.(handed_over,cancelled)&order=pickup_slot.asc.nullslast,placed_at.asc,id.asc";
        // 0027 adds ready_by; placed_at feeds the per-order timer. Each step back drops what an older server refuses.
        // 0029 adds the part-unavailable proposal (and the money needed to show its refund); 0028 adds asap.
        try { return await fetchAllPages(q(",contact_phone,placed_at,ready_by,asap,subtotal_cents,discount_cents,tax_rate_bps,removal_state,removal_deadline,removal_refund_cents", ",id,line_total_cents,removed_at,missing_at"), "queue_limit_reached"); }
        catch (e) { if (e.status !== 400) throw e; }
        try { return await fetchAllPages(q(",contact_phone,placed_at,ready_by,asap"), "queue_limit_reached"); }
        catch (e) { if (e.status !== 400) throw e; }
        try { return await fetchAllPages(q(",contact_phone,placed_at,ready_by"), "queue_limit_reached"); }
        catch (e) { if (e.status !== 400) throw e; }
        try { return await fetchAllPages(q(",contact_phone,placed_at"), "queue_limit_reached"); }
        catch (e) { if (e.status !== 400) throw e; }
        try { return await fetchAllPages(q(",contact_phone"), "queue_limit_reached"); }
        catch (e) { if (e.status !== 400) throw e; return fetchAllPages(q("").replace("order_code,", ""), "queue_limit_reached"); }
      },
      // 0027: pause new orders for this branch (minutes 1..1440), or resume with 0.
      async pause(minutes, reason) {
        return call("/rest/v1/rpc/azal_branch_pause_orders", { method: "POST", body: { p_branch_slug: branch, p_minutes: minutes, p_reason: reason || null } });
      },
      // Request #41: orders cancelled in the last 15 minutes stay on the board, marked, so a cancellation never makes a
      // ticket silently vanish while someone may be cooking it.
      async recentCancelled() {
        const since = new Date(Date.now() - 15 * 60000).toISOString();
        try { const list = await call("/rest/v1/orders?select=id,order_code,user_id,placed_at,ready_by,updated_at,fulfilment_status,order_items(quantity,item_name_en_snapshot,item_name_fr_snapshot)&branch_slug=eq." + encodeURIComponent(branch) + "&fulfilment_status=eq.cancelled&updated_at=gte." + encodeURIComponent(since) + "&order=updated_at.asc&limit=50");
          return (Array.isArray(list) ? list : []).filter(r => r && r.fulfilment_status === "cancelled"); }
        catch (e) { if (e.status === 400 || e.status === 404) return []; throw e; }
      },
      // 0043: the pause in force with when it started and who started it (as a role, never a name). Null on a server
      // without 0043 (the header then shows the pause without "by").
      async pauseInfo() {
        try { const r = await call("/rest/v1/rpc/azal_branch_pause_info", { method: "POST", body: { p_branch_slug: branch } }); return r && typeof r === "object" ? r : null; }
        catch (e) { if (e.status === 400 || e.status === 404) return null; throw e; }
      },
      // The branch's pause state; null on a server without 0027.
      async pauseState() {
        try { const r = await call("/rest/v1/branches?slug=eq." + encodeURIComponent(branch) + "&select=orders_paused_until,orders_paused_reason"); const x = Array.isArray(r) && r[0]; if (!(x && x.orders_paused_until && Date.parse(x.orders_paused_until) > Date.now())) return null; this.lastReason = x.orders_paused_reason || ""; return x.orders_paused_until; }
        catch (e) { if (e.status === 400 || e.status === 404) return null; throw e; }
      },
      // 0029: the kitchen marks the items it cannot make; the customer decides. Settling ends the proposals whose
      // 10 minutes have passed (a server without 0029 answers 404: nothing to settle).
      async proposeRemoval(orderId, itemIds, minutes) {
        return call("/rest/v1/rpc/azal_kitchen_propose_removal", { method: "POST", body: { p_order: orderId, p_item_ids: itemIds, p_prep_minutes: minutes } });
      },
      async settleRemovals() {
        try { return await call("/rest/v1/rpc/azal_kitchen_settle_removals", { method: "POST", body: { p_branch_slug: branch } }); }
        catch (e) { if (e.status === 404 || e.status === 400) return 0; throw e; }
      },
      // 0030 (owner, 2026-11-30 16:12): an order past the ready time the kitchen promised moves to Ready by itself.
      async settleReady() {
        try { return await call("/rest/v1/rpc/azal_kitchen_settle_ready", { method: "POST", body: { p_branch_slug: branch } }); }
        catch (e) { if (e.status === 404 || e.status === 400) return 0; throw e; }
      },
      // 0027: the ready time promised on accept.
      async setReadyBy(orderId, minutes) {
        return call("/rest/v1/rpc/azal_kitchen_set_ready_by", { method: "POST", body: { p_order: orderId, p_minutes: minutes } });
      },
      // 0046 (PRINT-APP-1 S1): the branch's print stations and today's tickets. Null on a server without 0046, so the
      // page then shows no print line at all, exactly as before.
      async printBoard() {
        try { const r = await call("/rest/v1/rpc/azal_print_board", { method: "POST", body: { p_branch: branch } }); return r && typeof r === "object" && Array.isArray(r.stations) ? r : null; }
        catch (e) { if (e.status === 400 || e.status === 404) return null; throw e; }
      },
      async reprint(orderId) { return call("/rest/v1/rpc/azal_print_reprint", { method: "POST", body: { p_order: orderId } }); },
      async printConfirm(jobId) { return call("/rest/v1/rpc/azal_print_confirm", { method: "POST", body: { p_job: jobId } }); },
      async act(orderId, action, reason) {
        if (action !== "reject" && !Object.values(NEXT).includes(action)) throw Object.assign(new Error("bad_transition"), { code: "bad_transition" });
        const body = { p_order: orderId, p_action: action };
        if (action === "reject") {
          reason = typeof reason === "string" ? reason.trim() : "";
          if (!reason) throw Object.assign(new Error("reason_required"), { code: "reason_required" });
          if (Array.from(reason).length > 500) throw Object.assign(new Error("reason_too_long"), { code: "reason_too_long" });
          body.p_reason = reason;
        }
        return call("/rest/v1/rpc/staff_update_order", { method: "POST", body });
      }
    };
  }

  const api = { createStaff, NEXT, code, timerTone, durParts };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  /* ---------- browser wiring ---------- */
  const box = document.getElementById("staffRoot");
  if (!box) return;
  const auth = root.AZALAuth;
  const st = createStaff({ config: root.AZAL_SUPABASE || {}, fetch: root.fetch && root.fetch.bind(root), getToken: async () => { try { const s = auth && (await auth.session()); return s && s.access_token; } catch { return null; } } });

  const S = {
    en: { title:"Kitchen orders", hm:"{h} h {m} min", dh:"{d} d {h} h", leftFor:"{t} left", lateFor:"Late {t}", soundFix:"Turn on sound", pauseOrders:"Pause orders", copyShow:"Select the text below and copy it.", inert:"The orders screen turns on when the site is connected to the AZAL system.", signIn:"Sign in with your staff email on the Majlis page first.", signInLink:"Go to sign-in", notStaff:"This account is not set up as staff for this branch.", empty:"No paid orders waiting. New ones appear here by themselves.", accept:"Accept", ready:"Ready", hand_over:"Hand over", reject:"Reject", reason:"Reason for rejection (shown to the customer)", confirmReject:"Confirm rejection", rejectNoRefund:"Rejecting does not refund the payment: it stays “Paid” until management handles the refund. Points used are returned.", rejectGuestNote:"Guest order: the customer cannot see this reason online. Call them.", cancelReject:"Keep order", e_reason_required:"Enter a reason for rejection.", e_reason_too_long:"The reason must be at most 500 characters.", asap:"As soon as possible", member:"Member", guest:"Guest", s_placed:"New", s_accepted:"Accepted", s_preparing:"Preparing", s_ready:"Ready for pickup", updated:"Updated {time}", updatedS:"updated {n} s ago", updatedM:"updated {n} min ago", noScheduled:"No scheduled orders. Orders for a later time appear here.", refresh:"Refresh", working:"One moment…", e_network:"Connection problem. The list will retry.", queueTooMany:"The active queue exceeds 10,000 orders. The list was not silently truncated; contact management.", e_error:"That did not work. Refresh and try again.", e_bad_transition:"That order already moved on. Refreshed.", e_order_closed:"That order is already closed. Refreshed.", e_not_staff:"This account is not staff for this branch.", signedAs:"Signed in as {email}", call:"Call", branch:"Branch", signOut:"Sign out", signingOut:"Signing out…", queue:"Queue", history:"History", scheduled:"Scheduled", stageAll:"All", stageNew:"New", stagePreparing:"Preparing", stageReady:"Ready", summary:"Today's summary", summaryUnavailable:"Today’s totals are not ready yet. The list of orders below is complete.", copySummary:"Copy summary", copied:"Summary copied. Share it manually.", copyFailed:"Could not copy the summary. You can select and copy the text.", emptyHistory:"No completed or cancelled orders today.", historyOrders:"Today’s completed and cancelled orders", historyError:"Today’s order history could not be loaded. Refresh and try again.", historyTooMany:"Today has more than 10,000 terminal orders. The list was not silently truncated; contact management.", historyLoading:"Loading today’s order history…", s_handed_over:"Handed over", s_cancelled:"Cancelled", ordersCount:"Orders", netCollectedSales:"Net collected sales", collectedCount:"Collected", cancelledCount:"Cancelled", placedCount:"New", acceptedCount:"Accepted", preparingCount:"Preparing", readyCount:"Ready", taking:"Taking orders", pausedUntil:"Paused until {time}", pause:"Pause new orders", p15:"15 min", p30:"30 min", p60:"1 hour", pDay:"Rest of today", resume:"Resume", soundOn:"Sound on", soundOff:"Turn on sound", soundHint:"Turn on sound so a new order is never missed.", waiting:"{code} has waited {min} min. Accept it now.", age:"{min} min", readyBy:"Ready by {time}", late:"Late", prep:"Ready in", e_orders_paused:"Orders are paused.", e_not_allowed:"This account cannot do that.", e_not_kitchen:"Management accounts can’t work kitchen orders. Sign in with the kitchen account.", e_invalid_minutes:"Choose a time.", e_already_accepted:"This order is accepted, so the kitchen can no longer reject it. Management can cancel it.", live:"Live", pauseBtn:"Pause", pauseNote:"Orders already placed carry on.", until:"until {time}", untilMidnight:"until midnight", minLeft:"{min} min left", rBusy:"Too busy", rStock:"Out of stock", rEquip:"Equipment", cancel:"Cancel", caughtUp:"All caught up", caughtUpNote:"New orders appear here with a chime.", stageCooking:"Cooking", partialLink:"Something is out of stock?", pickTitle:"Tap what you can’t make:", pickRefund:"Customer gets back", pickAll:"Nothing would be left: use Reject instead.", back:"Back", askCustomer:"Ask the customer", awaiting:"Waiting for customer · {min} min left", awaitingNote:"Nothing to cook yet. No answer in time cancels and refunds the order.", without:"Without:", back2:"back if they continue", awaitingGuest:"Guest: the email is not sent yet, so call them.", e_already_proposed:"The customer was already asked.", e_nothing_left:"Nothing would be left: use Reject instead.", e_invalid_items:"Mark at least one item.", e_awaiting_customer:"The customer has not answered yet.", e_discount_exceeds_remaining:"The points discount is larger than what is left: reject instead.", e_tip_exceeds_remaining:"The tip is larger than what is left: reject instead.", e_before_slot:"Too early: this is a scheduled order. Ready and Hand over open 30 minutes before its pickup time.", needAcc:"Needs acceptance", inProd:"In production", waitCust:"Waiting for customer", agedPlaced:"aged from placed time", agedAccepted:"aged from accepted time", upcoming:"{n} scheduled · enter at {times}", show:"Show", pausedLeft:"Paused · {min} min left", pausedBy:"paused by {who} at {at}", by_kitchen:"Kitchen", by_management:"Management", by_system:"the system", stale:"Connection lost", staleSub:"Last update {ago} · retrying", staleEmpty:"This list may be out of date. Check the connection; it retries by itself.", ago:"{n} min ago", agoS:"{n} s ago", soundNeeds:"Turn on sound", soundBlocked:"Sound blocked", soundUnavailable:"Sound unavailable", soundWarn:"Sound is not playing. Check the volume, silent mode, the speaker and the browser’s sound permission.", testSound:"Test sound", wakeOn:"Screen awake", wakeMay:"Screen may turn off", wakeTap:"Screen may turn off · tap to keep awake", wakeOff:"Screen awake off", wakeHint:"Screen may turn off — check tablet settings", placedAt:"Placed {time}", pickupAt:"pickup {time}", pickupAsap:"pickup ASAP", acceptedAt:"Accepted {time}", promisedAt:"promised {time}", cancelledCard:"Cancelled · do not make", cancelledStrip:"{code} was cancelled — do not make it", lateProd:"{code} is past its promised time", acceptIn:"Accept · ready in {min} min", parked:"parked", parkedNote:"Not counted as late.", needsAttention:"Needs attention", bookings:"Bookings", prPrints:"Prints when you accept", prPrinting:"Printing…", prPrinted:"Ticket printed · {time}", prPrintedThere:"Printed on kitchen tablet · {time}", prWaitLine:"Waiting for printer · {n} in line", prWaitPaper:"Waiting for paper", prCheck:"Check printer — did the ticket come out?", prYes:"Yes, it printed", prReprint:"Reprint", prReprintThere:"Reprint there", prNot:"Not printed", chipSetup:"Printer: set up", chipReady:"Printer ready", chipOffline:"Printer offline", chipPaper:"Out of paper", chipCheck:"Check printer", chipThereReady:"Printing on kitchen tablet · ready", chipThereOffline:"Printing on kitchen tablet · offline", chipTherePaper:"Printing on kitchen tablet · out of paper", bannerOffline:"Printer not connected · {n} waiting", bannerOfflineSub:"Orders still arrive. Turn the printer on or bring it closer; waiting tickets print by themselves.", bannerPaper:"Out of paper · {n} waiting", bannerPaperSub:"Put in a new roll and close the cover. The waiting ticket prints by itself.", rpTitle:"Reprint order {code}?", rpNote:"Prints one sheet with a REPRINT stamp. It is logged on the order (reprint {n}).", rpStamp:"*** REPRINT {n} · {time} ***", rpOrder:"ORDER", rpRest:"… rest of the approved ticket …", e_already_printing:"That ticket is already on its way to the printer.", e_not_printable:"This order cannot be printed now.", e_job_not_found:"That ticket was not found. Refreshed.", newOrder:"New order", inKitchen:"In the kitchen", itemsN:"{n} items", item1:"1 item", lateBy:"{min} min late", waitGuest:"waiting for guest", unavailable:"Item not available", acceptPrint:"Accept & print", pickedUp:"Picked up", tapRow:"Tap an order to see it in full or reprint. Most urgent first.", minUnit:"min", sales:"Sales", settings:"Settings", orders:"Orders", nextUp:"Next: {code} · {items} · {ago}", alertNew:"New order", openOrder:"Open order", alertNote:"The chime repeats until someone taps.", setAccount:"Account", setKitchen:"Kitchen", setPrinter:"Printer & ticket", setPrinterBtn:"Printer and ticket settings", setSound:"Sound", setSoundNote:"New orders ring until accepted.", setVersion:"App v{v} · checks for updates every hour", pToday:"Today", pWeek:"Week", pMonth:"Month", netSales:"Net sales", avgTicket:"Avg ticket", byHour:"Orders by hour", byDay:"Orders by day", topItems:"Top items", vsDay:"vs last {day}", vsWeek:"vs last week", vsMonth:"vs last month", noSales:"No collected orders yet in this period.", salesLoading:"Loading sales…" },
    fr: { title:"Commandes cuisine", hm:"{h} h {m} min", dh:"{d} j {h} h", leftFor:"encore {t}", lateFor:"En retard de {t}", soundFix:"Activer le son", pauseOrders:"Mettre en pause", copyShow:"Sélectionnez le texte ci-dessous et copiez-le.", inert:"L’écran des commandes s’active quand le site est relié au système AZAL.", signIn:"Connectez-vous d’abord avec votre courriel du personnel sur la page Majlis.", signInLink:"Aller à la connexion", notStaff:"Ce compte n’est pas configuré comme personnel de cette succursale.", empty:"Aucune commande payée en attente. Les nouvelles apparaissent ici d’elles-mêmes.", accept:"Accepter", ready:"Prête", hand_over:"Remettre", reject:"Refuser", reason:"Motif du refus (visible par le client)", confirmReject:"Confirmer le refus", rejectNoRefund:"Refuser ne rembourse pas le paiement : il reste « Payée » jusqu’à ce que la direction traite le remboursement. Les points utilisés sont rendus.", rejectGuestNote:"Commande invité : le client ne peut pas voir ce motif en ligne. Appelez-le.", cancelReject:"Garder la commande", e_reason_required:"Indiquez le motif du refus.", e_reason_too_long:"Le motif ne doit pas dépasser 500 caractères.", asap:"Dès que possible", member:"Membre", guest:"Invité", s_placed:"Nouvelle", s_accepted:"Acceptée", s_preparing:"En préparation", s_ready:"Prête à emporter", updated:"Mis à jour à {time}", updatedS:"mis à jour il y a {n} s", updatedM:"mis à jour il y a {n} min", noScheduled:"Aucune commande planifiée. Les commandes pour plus tard apparaissent ici.", refresh:"Actualiser", working:"Un instant…", e_network:"Problème de connexion. La liste va réessayer.", queueTooMany:"La file active dépasse 10 000 commandes. La liste n’a pas été tronquée silencieusement; contactez la direction.", e_error:"Ça n’a pas marché. Actualisez et réessayez.", e_bad_transition:"Cette commande a déjà avancé. Liste actualisée.", e_order_closed:"Cette commande est déjà fermée. Liste actualisée.", e_not_staff:"Ce compte ne fait pas partie du personnel de cette succursale.", signedAs:"Connecté : {email}", call:"Appeler", branch:"Succursale", signOut:"Se déconnecter", signingOut:"Déconnexion…", queue:"File", history:"Historique", scheduled:"Planifiées", stageAll:"Toutes", stageNew:"Nouvelles", stagePreparing:"En préparation", stageReady:"Prêtes", summary:"Résumé du jour", summaryUnavailable:"Les totaux du jour ne sont pas encore prêts. La liste des commandes ci-dessous est complète.", copySummary:"Copier le résumé", copied:"Résumé copié. Partagez-le manuellement.", copyFailed:"Impossible de copier le résumé. Vous pouvez sélectionner et copier le texte.", emptyHistory:"Aucune commande terminée ou annulée aujourd’hui.", historyOrders:"Commandes terminées et annulées aujourd’hui", historyError:"Impossible de charger l’historique du jour. Actualisez et réessayez.", historyTooMany:"Plus de 10 000 commandes terminées aujourd’hui. La liste n’a pas été tronquée silencieusement; contactez la direction.", historyLoading:"Chargement de l’historique du jour…", s_handed_over:"Remise", s_cancelled:"Annulée", ordersCount:"Commandes", netCollectedSales:"Ventes nettes encaissées", collectedCount:"Récupérées", cancelledCount:"Annulées", placedCount:"Nouvelles", acceptedCount:"Acceptées", preparingCount:"En préparation", readyCount:"Prêtes", taking:"Commandes ouvertes", pausedUntil:"En pause jusqu’à {time}", pause:"Mettre en pause", p15:"15 min", p30:"30 min", p60:"1 heure", pDay:"Jusqu’à ce soir", resume:"Reprendre", soundOn:"Son activé", soundOff:"Activer le son", soundHint:"Activez le son pour ne jamais manquer une commande.", waiting:"{code} attend depuis {min} min. Acceptez-la maintenant.", age:"{min} min", readyBy:"Prête à {time}", late:"En retard", prep:"Prête dans", e_orders_paused:"Les commandes sont en pause.", e_not_allowed:"Ce compte ne peut pas faire cela.", e_not_kitchen:"Les comptes de direction ne traitent pas les commandes cuisine. Connectez-vous avec le compte cuisine.", e_invalid_minutes:"Choisissez une durée.", e_already_accepted:"Cette commande est acceptée : la cuisine ne peut plus la refuser. La direction peut l’annuler.", live:"En direct", pauseBtn:"Pause", pauseNote:"Les commandes déjà passées continuent.", until:"jusqu’à {time}", untilMidnight:"jusqu’à minuit", minLeft:"encore {min} min", rBusy:"Trop occupé", rStock:"Rupture", rEquip:"Équipement", cancel:"Annuler", caughtUp:"Tout est à jour", caughtUpNote:"Les nouvelles commandes arrivent ici avec un signal sonore.", stageCooking:"En cuisine", partialLink:"Un article manque ?", pickTitle:"Touchez ce que vous ne pouvez pas préparer :", pickRefund:"Remboursé au client", pickAll:"Il ne resterait rien : refusez plutôt la commande.", back:"Retour", askCustomer:"Demander au client", awaiting:"En attente du client · encore {min} min", awaitingNote:"Rien à préparer pour l’instant. Sans réponse à temps, la commande est annulée et remboursée.", without:"Sans :", back2:"remboursés s’il continue", awaitingGuest:"Invité : le courriel n’est pas encore envoyé, appelez-le.", e_already_proposed:"Le client a déjà été consulté.", e_nothing_left:"Il ne resterait rien : refusez plutôt la commande.", e_invalid_items:"Marquez au moins un article.", e_awaiting_customer:"Le client n’a pas encore répondu.", e_discount_exceeds_remaining:"La remise en points dépasse ce qui reste : refusez plutôt.", e_tip_exceeds_remaining:"Le pourboire dépasse ce qui reste : refusez plutôt.", e_before_slot:"Trop tôt : c’est une commande planifiée. « Prête » et « Remettre » s’ouvrent 30 minutes avant l’heure de retrait.", needAcc:"À accepter", inProd:"En préparation", waitCust:"En attente du client", agedPlaced:"depuis la commande", agedAccepted:"depuis l’acceptation", upcoming:"{n} planifiée(s) · entrent à {times}", show:"Voir", pausedLeft:"En pause · encore {min} min", pausedBy:"mise en pause par {who} à {at}", by_kitchen:"la cuisine", by_management:"la direction", by_system:"le système", stale:"Connexion perdue", staleSub:"Dernière mise à jour {ago} · nouvel essai", staleEmpty:"Cette liste n’est peut-être pas à jour. Vérifiez la connexion; elle réessaie seule.", ago:"il y a {n} min", agoS:"il y a {n} s", soundNeeds:"Activer le son", soundBlocked:"Son bloqué", soundUnavailable:"Son indisponible", soundWarn:"Le son ne joue pas. Vérifiez le volume, le mode silencieux, le haut-parleur et l’autorisation du navigateur.", testSound:"Tester le son", wakeOn:"Écran éveillé", wakeMay:"L’écran peut s’éteindre", wakeTap:"L’écran peut s’éteindre · touchez pour le garder", wakeOff:"Écran éveillé désactivé", wakeHint:"L’écran peut s’éteindre — vérifiez les réglages", placedAt:"Commandée {time}", pickupAt:"retrait {time}", pickupAsap:"retrait dès que possible", acceptedAt:"Acceptée {time}", promisedAt:"promise {time}", cancelledCard:"Annulée · ne pas préparer", cancelledStrip:"{code} a été annulée — ne la préparez pas", lateProd:"{code} a dépassé l’heure promise", acceptIn:"Accepter · prête dans {min} min", parked:"en attente", parkedNote:"Pas compté en retard.", needsAttention:"À traiter", bookings:"Réservations", prPrints:"S’imprime à l’acceptation", prPrinting:"Impression…", prPrinted:"Ticket imprimé · {time}", prPrintedThere:"Imprimé sur la tablette cuisine · {time}", prWaitLine:"En attente de l’imprimante · {n} en file", prWaitPaper:"En attente de papier", prCheck:"Vérifiez l’imprimante — le ticket est-il sorti ?", prYes:"Oui, il est sorti", prReprint:"Réimprimer", prReprintThere:"Réimprimer là-bas", prNot:"Non imprimé", chipSetup:"Imprimante : à configurer", chipReady:"Imprimante prête", chipOffline:"Imprimante hors ligne", chipPaper:"Plus de papier", chipCheck:"Vérifiez l’imprimante", chipThereReady:"Impression sur la tablette cuisine · prête", chipThereOffline:"Impression sur la tablette cuisine · hors ligne", chipTherePaper:"Impression sur la tablette cuisine · plus de papier", bannerOffline:"Imprimante non connectée · {n} en attente", bannerOfflineSub:"Les commandes arrivent toujours. Allumez l’imprimante ou rapprochez-la; les tickets en attente s’impriment seuls.", bannerPaper:"Plus de papier · {n} en attente", bannerPaperSub:"Mettez un nouveau rouleau et fermez le capot. Le ticket en attente s’imprime seul.", rpTitle:"Réimprimer la commande {code} ?", rpNote:"Imprime une feuille avec la mention RÉIMPRESSION. C’est noté sur la commande (réimpression {n}).", rpStamp:"*** RÉIMPRESSION {n} · {time} ***", rpOrder:"COMMANDE", rpRest:"… reste du ticket approuvé …", e_already_printing:"Ce ticket est déjà en route vers l’imprimante.", e_not_printable:"Cette commande ne peut pas être imprimée maintenant.", e_job_not_found:"Ticket introuvable. Liste actualisée.", newOrder:"Nouvelle commande", inKitchen:"En cuisine", itemsN:"{n} articles", item1:"1 article", lateBy:"{min} min de retard", waitGuest:"attend le client", unavailable:"Article indisponible", acceptPrint:"Accepter et imprimer", pickedUp:"Récupérée", tapRow:"Touchez une commande pour la voir en entier ou la réimprimer. La plus urgente en premier.", minUnit:"min", sales:"Ventes", settings:"Réglages", orders:"Commandes", nextUp:"Ensuite : {code} · {items} · {ago}", alertNew:"Nouvelle commande", openOrder:"Ouvrir la commande", alertNote:"Le signal sonore continue jusqu’à ce que quelqu’un touche.", pToday:"Aujourd’hui", pWeek:"Semaine", pMonth:"Mois", netSales:"Ventes nettes", avgTicket:"Ticket moyen", byHour:"Commandes par heure", byDay:"Commandes par jour", topItems:"Articles les plus vendus", vsDay:"vs {day} dernier", vsWeek:"vs semaine dernière", vsMonth:"vs mois dernier", noSales:"Aucune commande récupérée pour cette période.", salesLoading:"Chargement des ventes…" },
    ar: { title:"طلبات المطبخ", hm:"{h} س {m} د", dh:"{d} يوم {h} س", leftFor:"باقي {t}", lateFor:"متأخر {t}", soundFix:"شغّل الصوت", pauseOrders:"أوقف الطلبات", copyShow:"حدّد النص أدناه وانسخه.", inert:"تعمل شاشة الطلبات حين يُربط الموقع بنظام أزال.", signIn:"سجّل الدخول أولاً ببريد الموظف من صفحة المجلس.", signInLink:"اذهب لتسجيل الدخول", notStaff:"هذا الحساب ليس حساب موظف في هذا الفرع.", empty:"لا طلبات مدفوعة تنتظر. تظهر الطلبات الجديدة هنا وحدها.", accept:"قبول", ready:"جاهز", hand_over:"تسليم", reject:"رفض", reason:"سبب الرفض (سيظهر للعميل)", confirmReject:"تأكيد الرفض", rejectNoRefund:"الرفض لا يُعيد المبلغ المدفوع: يبقى «مدفوع» إلى أن تتولى الإدارة الاسترداد. تُعاد النقاط المستخدمة.", rejectGuestNote:"طلب ضيف: لا يستطيع العميل رؤية هذا السبب على الموقع. اتصل به.", cancelReject:"إبقاء الطلب", e_reason_required:"اكتب سبب رفض الطلب.", e_reason_too_long:"يجب ألا يتجاوز السبب 500 حرف.", asap:"في أقرب وقت", member:"عضو", guest:"ضيف", s_placed:"جديد", s_accepted:"مقبول", s_preparing:"قيد التحضير", s_ready:"جاهز للاستلام", updated:"حُدّث {time}", updatedS:"حُدّث قبل {n} ث", updatedM:"حُدّث قبل {n} د", noScheduled:"لا طلبات مجدولة. تظهر هنا الطلبات لوقت لاحق.", refresh:"تحديث", working:"لحظة…", e_network:"مشكلة في الاتصال. ستُعاد المحاولة.", queueTooMany:"تجاوزت قائمة الطلبات النشطة 10,000 طلب. لم تُعرض قائمة مبتورة؛ تواصل مع الإدارة.", e_error:"لم تنجح العملية. حدّث الصفحة وحاول مرة أخرى.", e_bad_transition:"هذا الطلب تقدّم بالفعل. تم التحديث.", e_order_closed:"هذا الطلب مغلق بالفعل. تم التحديث.", e_not_staff:"هذا الحساب ليس موظفاً في هذا الفرع.", signedAs:"مسجّل باسم {email}", call:"اتصل على", branch:"الفرع", signOut:"تسجيل الخروج", signingOut:"جارٍ تسجيل الخروج…", queue:"قائمة الطلبات", history:"السجل", scheduled:"المجدولة", stageAll:"الكل", stageNew:"جديدة", stagePreparing:"قيد التحضير", stageReady:"جاهزة", summary:"ملخص اليوم", summaryUnavailable:"مجاميع اليوم غير جاهزة بعد. قائمة الطلبات أدناه كاملة.", copySummary:"نسخ الملخص", copied:"تم نسخ الملخص. أرسله يدوياً.", copyFailed:"تعذّر نسخ الملخص. يمكنك تحديد النص ونسخه.", emptyHistory:"لا توجد طلبات مكتملة أو ملغاة اليوم.", historyOrders:"طلبات اليوم المكتملة والملغاة", historyError:"تعذّر تحميل سجل طلبات اليوم. حدّث الصفحة وحاول مجدداً.", historyTooMany:"تجاوزت طلبات اليوم المكتملة والملغاة 10,000 طلب. لم تُعرض قائمة مبتورة؛ تواصل مع الإدارة.", historyLoading:"جارٍ تحميل سجل طلبات اليوم…", s_handed_over:"تم التسليم", s_cancelled:"ملغي", ordersCount:"الطلبات", netCollectedSales:"صافي المبيعات المحصّلة", collectedCount:"المستلمة", cancelledCount:"الملغاة", placedCount:"جديدة", acceptedCount:"مقبولة", preparingCount:"قيد التحضير", readyCount:"جاهزة", taking:"نستقبل الطلبات", pausedUntil:"متوقفة حتى {time}", pause:"إيقاف الطلبات الجديدة", p15:"15 دقيقة", p30:"30 دقيقة", p60:"ساعة", pDay:"بقية اليوم", resume:"استئناف", soundOn:"الصوت يعمل", soundOff:"شغّل الصوت", soundHint:"شغّل الصوت حتى لا يفوتك أي طلب.", waiting:"الطلب {code} ينتظر منذ {min} دقيقة. اقبله الآن.", age:"{min} د", readyBy:"جاهز الساعة {time}", late:"متأخر", prep:"جاهز خلال", e_orders_paused:"الطلبات متوقفة.", e_not_allowed:"هذا الحساب لا يستطيع ذلك.", e_not_kitchen:"حساب الإدارة لا يعمل على طلبات المطبخ. سجّل الدخول بحساب المطبخ.", e_invalid_minutes:"اختر مدة.", e_already_accepted:"هذا الطلب مقبول، فلم يعد بوسع المطبخ رفضه. يمكن للإدارة إلغاؤه.", live:"مباشر", pauseBtn:"إيقاف", pauseNote:"الطلبات القائمة تستمر.", until:"حتى {time}", untilMidnight:"حتى منتصف الليل", minLeft:"بقي {min} د", rBusy:"ضغط كبير", rStock:"نفد صنف", rEquip:"عطل", cancel:"إلغاء", caughtUp:"لا طلبات الآن", caughtUpNote:"تظهر الطلبات الجديدة هنا مع تنبيه صوتي.", stageCooking:"تحضير", partialLink:"هل نفد شيء؟", pickTitle:"اضغط على ما لا تستطيع تحضيره:", pickRefund:"يُعاد للعميل", pickAll:"لن يبقى شيء: ارفض الطلب بدلاً من ذلك.", back:"رجوع", askCustomer:"اسأل العميل", awaiting:"بانتظار العميل · بقي {min} د", awaitingNote:"لا شيء للتحضير بعد. إن لم يرد في الوقت يُلغى الطلب ويُعاد المبلغ.", without:"بدون:", back2:"يُعاد له إن أكمل", awaitingGuest:"ضيف: البريد لا يُرسل بعد، اتصل به.", e_already_proposed:"سُئل العميل بالفعل.", e_nothing_left:"لن يبقى شيء: ارفض الطلب بدلاً من ذلك.", e_invalid_items:"حدد صنفاً واحداً على الأقل.", e_awaiting_customer:"لم يرد العميل بعد.", e_discount_exceeds_remaining:"خصم النقاط أكبر مما يبقى: ارفض الطلب.", e_tip_exceeds_remaining:"الإكرامية أكبر مما يبقى: ارفض الطلب.", e_before_slot:"مبكر جداً: هذا طلب مجدول. يُفتح «جاهز» و«تسليم» قبل موعد الاستلام بثلاثين دقيقة.", needAcc:"بانتظار القبول", inProd:"قيد التحضير", waitCust:"بانتظار العميل", agedPlaced:"منذ وصول الطلب", agedAccepted:"منذ القبول", upcoming:"{n} مجدولة · تدخل الساعة {times}", show:"عرض", pausedLeft:"متوقفة · بقي {min} د", pausedBy:"أوقفها {who} الساعة {at}", by_kitchen:"المطبخ", by_management:"الإدارة", by_system:"النظام", stale:"انقطع الاتصال", staleSub:"آخر تحديث {ago} · نعيد المحاولة", staleEmpty:"قد لا تكون القائمة محدّثة. تحقق من الاتصال؛ تعاد المحاولة وحدها.", ago:"قبل {n} د", agoS:"قبل {n} ث", soundNeeds:"شغّل الصوت", soundBlocked:"الصوت محجوب", soundUnavailable:"الصوت غير متاح", soundWarn:"الصوت لا يعمل. تحقق من مستوى الصوت ووضع الصامت والسماعة وإذن المتصفح.", testSound:"جرّب الصوت", wakeOn:"الشاشة مستيقظة", wakeMay:"قد تنطفئ الشاشة", wakeTap:"قد تنطفئ الشاشة · اضغط لإبقائها", wakeOff:"إبقاء الشاشة متوقف", wakeHint:"قد تنطفئ الشاشة — راجع إعدادات الجهاز", placedAt:"وصل {time}", pickupAt:"الاستلام {time}", pickupAsap:"الاستلام في أقرب وقت", acceptedAt:"قُبل {time}", promisedAt:"الموعد {time}", cancelledCard:"ملغي · لا تحضّره", cancelledStrip:"الطلب {code} أُلغي — لا تحضّره", lateProd:"الطلب {code} تجاوز موعده", acceptIn:"قبول · جاهز خلال {min} د", parked:"معلّق", parkedNote:"لا يُحسب متأخراً.", needsAttention:"يحتاج انتباه", bookings:"الحجوزات", prPrints:"تُطبع عند القبول", prPrinting:"جارٍ الطباعة…", prPrinted:"طُبعت التذكرة · {time}", prPrintedThere:"طُبعت على تابلت المطبخ · {time}", prWaitLine:"بانتظار الطابعة · رقم {n} في الدور", prWaitPaper:"بانتظار الورق", prCheck:"تحقق من الطابعة — هل خرجت التذكرة؟", prYes:"نعم، طُبعت", prReprint:"إعادة الطباعة", prReprintThere:"أعد الطباعة هناك", prNot:"لم تُطبع", chipSetup:"الطابعة: إعداد", chipReady:"الطابعة جاهزة", chipOffline:"الطابعة غير متصلة", chipPaper:"نفد الورق", chipCheck:"تحقق من الطابعة", chipThereReady:"الطباعة على تابلت المطبخ · جاهزة", chipThereOffline:"الطباعة على تابلت المطبخ · غير متصلة", chipTherePaper:"الطباعة على تابلت المطبخ · نفد الورق", bannerOffline:"الطابعة غير متصلة · {n} بالانتظار", bannerOfflineSub:"الطلبات تصل كالمعتاد. شغّل الطابعة أو قرّبها؛ التذاكر المنتظرة تُطبع وحدها.", bannerPaper:"نفد الورق · {n} بالانتظار", bannerPaperSub:"ضع لفة جديدة وأغلق الغطاء. التذكرة المنتظرة تُطبع وحدها.", rpTitle:"إعادة طباعة الطلب {code}؟", rpNote:"تُطبع ورقة واحدة عليها ختم «إعادة طباعة». تُسجّل على الطلب (إعادة رقم {n}).", rpStamp:"*** إعادة طباعة {n} · {time} ***", rpOrder:"الطلب", rpRest:"… بقية التذكرة المعتمدة …", e_already_printing:"هذه التذكرة في طريقها إلى الطابعة.", e_not_printable:"لا يمكن طباعة هذا الطلب الآن.", e_job_not_found:"لم توجد التذكرة. تم التحديث.", newOrder:"طلب جديد", inKitchen:"في المطبخ", itemsN:"{n} أصناف", item1:"صنف واحد", lateBy:"متأخر {min} د", waitGuest:"بانتظار الزبون", unavailable:"صنف غير متوفر", acceptPrint:"قبول وطباعة", pickedUp:"تم الاستلام", tapRow:"اضغط على الطلب لتراه كاملاً أو لإعادة الطباعة. الأكثر استعجالاً أولاً.", minUnit:"د", sales:"المبيعات", settings:"الإعدادات", orders:"الطلبات", nextUp:"التالي: {code} · {items} · {ago}", alertNew:"طلب جديد", openOrder:"افتح الطلب", alertNote:"يستمر التنبيه حتى يضغط أحد.", pToday:"اليوم", pWeek:"الأسبوع", pMonth:"الشهر", netSales:"صافي المبيعات", avgTicket:"متوسط الطلب", byHour:"الطلبات حسب الساعة", byDay:"الطلبات حسب اليوم", topItems:"الأكثر مبيعاً", vsDay:"مقارنة بيوم {day} الماضي", vsWeek:"مقارنة بالأسبوع الماضي", vsMonth:"مقارنة بالشهر الماضي", noSales:"لا طلبات مستلمة بعد في هذه الفترة.", salesLoading:"جارٍ تحميل المبيعات…" }
  };
  const lang = () => { const l = document.documentElement.lang; return l === "fr" || l === "ar" ? l : "en"; };
  const locOf = () => ({ en: "en-CA", fr: "fr-CA", ar: "ar-CA-u-nu-latn" })[lang()];
  const L = (k, v) => { let s = S[lang()][k] || S.en[k] || k; for (const x in v || {}) s = s.replace("{" + x + "}", v[x]); return s; };
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 0023: what the kitchen must make — the size, the extras and what to leave off — under each dish.
  // Rows describe ONE dish of the line, so "Extra Sahawiq ×2" on a line of 3 means two with each.
  const optionsLine = (i) => {
    const ops = Array.isArray(i.order_item_options) ? i.order_item_options : [];
    if (!ops.length) return "";
    return '<small class="staff-options">' + ops.map(o => esc(lang() === "fr" ? o.option_name_fr_snapshot || o.option_name_en_snapshot : o.option_name_en_snapshot) + (Number(o.quantity) > 1 ? " ×" + esc(o.quantity) : "")).join(" · ") + '</small>';
  };
  const tf = (d, o) => new Intl.DateTimeFormat(locOf(), Object.assign({ hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" }, o)).format(d);
  // Same bidi rule as script.js (F-WALK-3): in Arabic every price is a left-to-right isolate.
  const money = (c) => { const s = new Intl.NumberFormat(locOf(), { style: "currency", currency: "CAD" }).format(c / 100); return lang() === "ar" ? "\u2066" + s.replace(/\u200f/g, "") + "\u2069" : s; };

  let rows = [], state = "loading", flash = "", busyId = null, lastAt = null, timer = null, email = "", signingOut = false, gen = 0, branchOptions = [], rejectId = null, rejectReason = "";
  // 0027 live service: the branch's pause, the ready time chosen per new order (default 20 min), the sound alert.
  let pausedUntil = null, pausedReason = "", pausedAt = null, pausedBy = "", pauseOpen = false, pauseReasonKey = "", audioCtx = null, lastBeep = 0;
  // Owner Decisions 11 + 12 (Request #41): sound is armed by a tap each session and its status is never shown as on
  // before a tone has actually played. sound: "off" (needs enabling) | "on" | "blocked" | "unavailable".
  let sound = "off";
  // Request #41 / Decision 10: the screen stays awake by default while the kitchen session is open.
  // wake: "pending" | "on" | "needs_tap" | "unsupported" | "off" (operator's explicit off, kept for this session).
  let wake = (() => { try { return root.sessionStorage.getItem("azal-kitchen-wake-off") === "1" ? "off" : "pending"; } catch { return "pending"; } })();
  let cancelledRows = [], lastFail = 0, upcomingOpen = false;
  // 0046 print board (null: no 0046 on the server) and the open Reprint sheet (an order id).
  let printBoard = null, reprintId = null;
  const REASONS = ["rBusy", "rStock", "rEquip"];
  let partialId = null; const partialPick = new Set();
  let openRowId = null;
  const seenNew = new Set(); // new orders already seen on the Orders screen (the app's full-screen alert skips them) // kitchen app: the in-the-kitchen row opened to its full card
  const awaiting = (r) => r.removal_state === "pending" && r.fulfilment_status === "placed";
  const prepFor = {}, seenAt = {}, PREP = [10, 15, 20, 30, 45], ESCALATE_MS = 3 * 60000;
  const ageMs = (r) => { const t = r.placed_at ? Date.parse(r.placed_at) : (seenAt[r.id] || (seenAt[r.id] = Date.now())); return Math.max(0, Date.now() - t); };
  const mins = (ms) => Math.floor(ms / 60000);
  // The time the kitchen accepted the order: the first 'accepted' order event (fetched with the list), or null.
  const acceptedAt = (r) => { const ev = (Array.isArray(r.order_events) ? r.order_events : []).filter(e => e.to_status === "accepted").map(e => Date.parse(e.created_at)).filter(Number.isFinite); return ev.length ? Math.min(...ev) : null; };
  const minutesToTorontoMidnight = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return Math.max(1, Math.min(1440, 1440 - (Number(p.hour) * 60 + Number(p.minute))));
  };
  // One short two-tone pattern through Web Audio (Decision 12: the same pattern every time, no escalation). Browsers
  // allow sound only after a tap, so "Turn on sound" unlocks it. Returns true only when the tone was scheduled on a
  // running audio context, so the status can say "Sound on" truthfully.
  let beeps = 0;
  function beep() {
    beeps++;
    if (!audioCtx) return false;
    try {
      if (audioCtx.state !== "running") return false;
      const at = audioCtx.currentTime;
      [[880, 0], [1175, 0.22]].forEach(([hz, dt]) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "square"; o.frequency.value = hz;
        g.gain.setValueAtTime(0.4, at + dt); g.gain.exponentialRampToValueAtTime(0.001, at + dt + 0.2);
        o.connect(g); g.connect(audioCtx.destination); o.start(at + dt); o.stop(at + dt + 0.21);
      });
      return true;
    } catch { return false; }
  }
  async function enableSound() {
    try { const AC = root.AudioContext || root.webkitAudioContext; if (!audioCtx) audioCtx = AC ? new AC() : null; } catch { audioCtx = null; }
    if (!audioCtx) { sound = "unavailable"; beeps++; return; }
    try { await audioCtx.resume(); } catch {}
    sound = beep() ? "on" : "blocked";
    try { audioCtx.onstatechange = () => { if (sound === "on" && audioCtx.state !== "running") { sound = "blocked"; paint(); } }; } catch {}
  }
  // Scheduled = the customer chose a later time and it has not come yet. Every order stores its promised time in
  // scheduled_for, ASAP ones too, so the asap flag (0028) decides. Without it, an order due within 26 minutes of
  // being placed is ASAP (ASAP promises placed + 20 min, rounded up to 5).
  const isScheduled = (r) => {
    if (!r.scheduled_for || Date.parse(r.scheduled_for) <= Date.now() || r.asap === true) return false;
    if (r.asap === false || !r.placed_at) return true;
    return Date.parse(r.scheduled_for) - Date.parse(r.placed_at) > 26 * 60000;
  };
  const waitingNew = () => rows.filter(r => r.fulfilment_status === "placed" && !isScheduled(r) && !awaiting(r));
  // While at least one server-confirmed order needs acceptance: the same two-tone pattern every 4.5 s, with no
  // escalation and no timer that stops it. It stops for an order only when the server no longer lists it as new.
  // After 3 minutes the order is also named in the pinned strip.
  const STALE_MS = 60000;
  const isStale = () => state === "ready" && ((lastAt && Date.now() - lastAt.getTime() > STALE_MS) || (lastFail && (!lastAt || lastFail > lastAt.getTime())));
  // Request #8 / concept: "Live · updated 4 s ago", counted each second between refreshes.
  function updatedAgo() {
    const sec = Math.max(0, Math.round((Date.now() - lastAt.getTime()) / 1000));
    return sec < 60 ? L("updatedS", { n: sec }) : L("updatedM", { n: Math.floor(sec / 60) });
  }
  function agoTick() {
    const ck = document.getElementById("staffClock"); if (ck) { const t = tf(new Date()); if (ck.textContent !== t) ck.textContent = t; }
    const el = document.getElementById("staffRefresh");
    if (el && lastAt && state === "ready" && !pausedUntil && !isStale()) el.textContent = L("live") + " · " + updatedAgo();
    if (state === "ready" && isStale() !== Boolean(box.querySelector(".staff-service.is-stale"))) paint();
  }
  // Decision 10: while the kitchen session is open the page asks the device to keep the screen awake (Screen Wake
  // Lock), whatever the sound does and through Queue, History and a pause. "Screen awake" is shown only once the
  // browser granted the lock. If the browser wants a tap first, the chip asks for one; if it has no Wake Lock at all,
  // the chip says to check the tablet's own settings. The browser drops the lock when the tab is hidden, so it is
  // asked for again on return (visibilitychange below). Sign-out releases it.
  let wakeLock = null;
  async function keepAwake(fromTap) {
    if (wake === "off" || wakeLock || document.hidden || state !== "ready" || signingOut) return;
    if (!root.navigator || !root.navigator.wakeLock) { if (wake !== "unsupported") { wake = "unsupported"; paint(); } return; }
    try {
      wakeLock = await root.navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; if (wake === "on") { wake = "pending"; paint(); } });
      wake = "on";
    } catch { wakeLock = null; wake = "needs_tap"; }
    paint();
  }
  function releaseAwake() { const w = wakeLock; wakeLock = null; if (w) { try { w.release(); } catch {} } }
  function alarmTick() {
    if (state !== "ready") return;
    if (sound === "on" && audioCtx && audioCtx.state !== "running") { sound = "blocked"; paint(); }
    const w = waitingNew(); if (!w.length || sound === "off" || sound === "unavailable") return;
    const now = Date.now();
    if (now - lastBeep >= 4500) { lastBeep = now; beep(); }
  }
  // Bookings (#44) show in the kitchen only while table booking is live (both switches in reservation-config.js).
  const rc = root.AZAL_RESERVATION_CONFIG || {};
  const bookingsUi = root.AZALKitchenBookings && st.enabled && rc.bookingEnabled && rc.goLiveAuthorized ? root.AZALKitchenBookings.create(st) : null;
  let salesPeriod = "today", sales = {}, salesLoading = false;
  let copyShown = false, today = null, historyRows = [], historyError = "", historyLoading = false, historyPromise = null, historyBranch = null, activeView = "queue", stageFilter = null;
  // T-28: identity + Sign out live behind the header profile control. It is repainted only when its own inputs change,
  // so the 20 s queue refresh never closes an open disclosure.
  const profileHost = document.getElementById("staffHeaderProfile");
  let profileKey = "";
  function paintProfile() {
    if (!profileHost) return;
    const show = Boolean(email) && (state === "ready" || state === "not_staff");
    const key = show ? [email, lang(), signingOut].join("|") : "";
    if (key === profileKey) return;
    profileKey = key;
    if (!show) { profileHost.innerHTML = ""; return; }
    profileHost.innerHTML = '<details class="staff-profile"><summary aria-label="' + esc(L("signedAs", { email })) + '"><svg class="hq-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4.2 4.4-6 8-6s6.5 1.8 8 6"/></svg></summary><div class="staff-profile-panel"><p class="staff-profile-email">' + esc(L("signedAs", { email })) + '</p><button type="button" class="button staff-profile-test" id="staffTestSoundMenu">' + esc(L("testSound")) + '</button><button type="button" class="button staff-signout" id="staffSignOut"' + (signingOut ? " disabled" : "") + '>' + esc(L(signingOut ? "signingOut" : "signOut")) + '</button></div></details>';
  }
  async function signOut() {
    if (signingOut) return;
    signingOut = true; gen++; clearInterval(timer); timer = null; rows = []; cancelledRows = []; branchOptions = []; rejectId = null; rejectReason = ""; releaseAwake(); if (bookingsUi) { bookingsUi.hide(); bookingsUi.reset(); bookingsUi.node.remove(); } paint(); // the queue disappears at once; in-flight loads are void
    try { if (auth) await auth.signOut({ scope: "local" }); } catch {}
    state = "signed_out"; paint();
    try { root.location.replace("member.html#signin"); } catch {}
  }
  if (profileHost) {
    profileHost.addEventListener("click", async (e) => { if (e.target.closest && e.target.closest("#staffSignOut")) signOut(); if (e.target.closest && e.target.closest("#staffTestSoundMenu")) { if (sound === "on") beep(); else await enableSound(); paint(); } });
    document.addEventListener("click", (e) => { const d = profileHost.querySelector("details[open]"); if (d && !d.contains(e.target)) d.open = false; });
    document.addEventListener("keydown", (e) => { const d = profileHost.querySelector("details[open]"); if (e.key === "Escape" && d) { d.open = false; d.querySelector("summary").focus(); } });
  }

  function paint() {
    document.title = L("title") + " · AZAL";
    paintProfile();
    const h = '<h1 class="staff-title">' + esc(L("title")) + '</h1>';
    if (state === "inert") { box.innerHTML = h + '<p class="staff-note">' + esc(L("inert")) + '</p>'; return; }
    if (state === "signed_out") { box.innerHTML = h + '<p class="staff-note">' + esc(L("signIn")) + '</p><p><a class="button button-gold" href="member.html#signin">' + esc(L("signInLink")) + '</a></p>'; return; }
    if (state === "not_staff") { box.innerHTML = h + '<p class="staff-note">' + esc(L("notStaff")) + '</p>'; return; }
    const branchPicker = branchOptions.length > 1 ? '<label class="staff-branch-picker"><span>' + esc(L("branch")) + '</span><select id="staffBranch">' + branchOptions.map(b => '<option value="' + esc(b) + '"' + (b === st.currentBranch() ? " selected" : "") + '>' + esc(b) + '</option>').join("") + '</select></label>' : "";
    // One status line, one button (owner-approved concepts 2026-11-30 and 2026-12-04-k1-kitchen-*.png): taking
    // orders / paused with countdown and who paused / connection lost. A stale board never reads as calm.
    const stale = isStale();
    const leftMin = pausedUntil ? Math.max(1, Math.ceil((Date.parse(pausedUntil) - Date.now()) / 60000)) : 0;
    const agoTxt = () => { const sec = lastAt ? Math.max(0, Math.round((Date.now() - lastAt.getTime()) / 1000)) : 0; return sec < 60 ? L("agoS", { n: sec }) : L("ago", { n: Math.floor(sec / 60) }); };
    const stateTxt = stale ? L("stale") : pausedUntil ? L("pausedLeft", { min: leftMin }) : L("taking");
    const sub = stale ? (lastAt ? L("staleSub", { ago: agoTxt() }) : L("e_network"))
      : pausedUntil ? [L("until", { time: tf(new Date(pausedUntil)) }), pausedBy && pausedAt ? L("pausedBy", { who: L("by_" + pausedBy), at: tf(new Date(pausedAt)) }) : "", pausedReason].filter(Boolean).join(" · ")
      : L("live") + (lastAt ? " · " + updatedAgo() : "");
    const service = '<div class="staff-service' + (pausedUntil ? " is-paused" : "") + (stale ? " is-stale" : "") + '"><span class="staff-dot" aria-hidden="true"></span>' +
      '<span class="staff-service-text"><strong class="staff-service-state">' + esc(stateTxt) + '</strong>' +
      '<button type="button" class="staff-service-sub" id="staffRefresh" title="' + esc(L("refresh")) + '">' + esc(sub) + '</button></span>' +
      (pausedUntil ? '<button type="button" class="staff-pill staff-pause" data-pause="0">' + esc(L("resume")) + '</button>'
        : '<button type="button" class="staff-pill" id="staffPauseOpen" aria-expanded="' + pauseOpen + '" aria-controls="staffPauseSheet">' + esc(L("pauseBtn")) + '</button>') + '</div>';
    const printOn = Boolean(printBoard && printBoard.stations.length);
    const pState = !printOn ? "" : (() => { const ss = printBoard.stations.map(x => x.status); return ss.includes("ready") ? "ready" : ss.includes("paper_out") || ss.includes("cover_open") ? "paper" : "offline"; })();
    const pWaiting = printOn ? (printBoard.jobs || []).filter(j => j.state === "queued").length : 0;
    const pCheck = printOn && (printBoard.jobs || []).some(j => j.state === "unconfirmed" && rows.some(r => r.id === j.order_id));
    const appNow = typeof root.AzalPrintBridge === "object" && root.AzalPrintBridge !== null;
    // Inside the app (S2) the chip is a button that opens the app's printer setup, and it shows even before the
    // first ticket so the kitchen can set the printer up. The bridge answers status() as JSON.
    let app = null; if (appNow) { try { app = JSON.parse(root.AzalPrintBridge.status()); } catch { app = {}; } }
    const appChip = (cls, key) => '<button type="button" class="staff-chip ' + cls + '" id="staffPrinter">' + esc(L(key)) + '</button>';
    const printChip = appNow && (!app.configured || !printOn) ? (!app.configured ? appChip("", "chipSetup") : app.printer === "ready" ? appChip("is-ok is-print", "chipReady") : appChip("is-bad", "chipOffline"))
      : !printOn ? "" : appNow
      ? (pCheck ? '<button type="button" class="staff-chip is-warn" id="staffPrinter">' + esc(L("chipCheck")) + '</button>'
        : pState === "ready" ? '<button type="button" class="staff-chip is-ok is-print" id="staffPrinter">' + esc(L("chipReady")) + '</button>'
        : pState === "paper" ? '<button type="button" class="staff-chip is-warn" id="staffPrinter">' + esc(L("chipPaper")) + '</button>'
        : '<button type="button" class="staff-chip is-bad" id="staffPrinter">' + esc(L("chipOffline")) + '</button>')
      : '<span class="staff-chip ' + (pState === "ready" ? "is-there" : pState === "paper" ? "is-warn" : "is-bad") + '" id="staffPrinter">' + esc(L(pState === "ready" ? "chipThereReady" : pState === "paper" ? "chipTherePaper" : "chipThereOffline")) + '</span>';
    const printBanner = printOn && pWaiting && pState !== "ready" ? '<div class="staff-print-banner staff-alertbar is-' + pState + '" role="status"><span class="staff-alertbar-text"><strong>' + esc(L(pState === "paper" ? "bannerPaper" : "bannerOffline", { n: pWaiting })) + '</strong><span>' + esc(L(pState === "paper" ? "bannerPaperSub" : "bannerOfflineSub")) + '</span></span>' + (pausedUntil ? "" : '<button type="button" class="staff-alertbar-btn" id="staffBannerPause">' + esc(L("pauseOrders")) + '</button>') + '</div>' : "";
    const rpRow = reprintId && rows.find(r => r.id === reprintId);
    const rpNo = rpRow ? (printBoard && printBoard.jobs || []).filter(j => j.order_id === rpRow.id && j.kind === "reprint").reduce((m, j) => Math.max(m, Number(j.reprint_no) || 0), 0) + 1 : 0;
    const reprintSheet = rpRow ? '<div class="staff-sheet-scrim" id="staffReprintScrim"></div><div class="staff-sheet staff-reprint-sheet" id="staffReprintSheet" role="dialog" aria-modal="true" aria-labelledby="staffReprintTitle"><span class="staff-sheet-grab" aria-hidden="true"></span>' +
      '<h2 id="staffReprintTitle">' + esc(L("rpTitle", { code: code(rpRow) || "—" })) + '</h2><p>' + esc(L("rpNote", { n: rpNo })) + '</p>' +
      '<div class="staff-reprint-preview" aria-hidden="true"><b class="staff-reprint-stamp">' + esc(L("rpStamp", { n: rpNo, time: tf(new Date()) })) + '</b><strong>AZAL</strong><small>' + esc(L("rpOrder")) + '</small><span class="staff-reprint-code">' + esc(code(rpRow) || "—") + '</span>' +
      '<ul>' + (rpRow.order_items || []).filter(i => !i.removed_at).map(i => '<li>' + esc(i.quantity) + ' × ' + esc(lang() === "fr" ? i.item_name_fr_snapshot || i.item_name_en_snapshot : i.item_name_en_snapshot) + '</li>').join("") + '</ul><em>' + esc(L("rpRest")) + '</em></div>' +
      '<div class="staff-reprint-actions"><button type="button" class="button staff-reject" id="staffReprintCancel">' + esc(L("cancel")) + '</button><button type="button" class="button button-gold is-next" id="staffReprintGo" data-id="' + esc(rpRow.id) + '"' + (busyId ? " disabled" : "") + '>' + esc(busyId === "reprint" ? L("working") : L("prReprint")) + '</button></div></div>' : "";
    // The truthful status chips (Decisions 10-12): sound and screen, plus a Test sound that changes nothing.
    const soundChip = sound === "on" ? '<button type="button" class="staff-chip is-ok" id="staffSound" aria-pressed="true">' + esc(L("soundOn")) + '</button>'
      : sound === "unavailable" ? '<span class="staff-chip is-warn" id="staffSound">' + esc(L("soundUnavailable")) + '</span>'
      : '<button type="button" class="staff-chip is-warn" id="staffSound" aria-pressed="false">' + esc(L(sound === "blocked" ? "soundBlocked" : "soundNeeds")) + '</button>';
    const wakeChip = wake === "on" ? '<button type="button" class="staff-chip is-ok" id="staffWake" aria-pressed="true" title="' + esc(L("wakeOff")) + '">' + esc(L("wakeOn")) + '</button>'
      : wake === "off" ? '<button type="button" class="staff-chip" id="staffWake" aria-pressed="false">' + esc(L("wakeOff")) + '</button>'
      : wake === "unsupported" ? '<span class="staff-chip is-warn" id="staffWake">' + esc(L("wakeHint")) + '</span>'
      : wake === "needs_tap" ? '<button type="button" class="staff-chip is-warn" id="staffWake" aria-pressed="false">' + esc(L("wakeTap")) + '</button>'
      : '<span class="staff-chip" id="staffWake">' + esc(L("wakeMay")) + '</span>';
    const chips = '<div class="staff-chips">' + soundChip + wakeChip + printChip + (sound !== "unavailable" ? '<button type="button" class="staff-chip staff-chip-link" id="staffTestSound">' + esc(L("testSound")) + '</button>' : "") + '</div>';
    const endAt = (m) => tf(new Date(Date.now() + m * 60000));
    const sheet = pauseOpen && !pausedUntil ? '<div class="staff-sheet-scrim" id="staffPauseScrim"></div><div class="staff-sheet" id="staffPauseSheet" role="dialog" aria-modal="true" aria-label="' + esc(L("pause")) + '"><span class="staff-sheet-grab" aria-hidden="true"></span>' +
      '<h2>' + esc(L("pause")) + '</h2><p>' + esc(L("pauseNote")) + '</p><div class="staff-sheet-grid">' +
      [["15","p15",15],["30","p30",30],["60","p60",60],["day","pDay",0]].map(([v, k, m]) => '<button type="button" class="staff-pause" data-pause="' + v + '">' + esc(L(k)) + '<small>' + esc(m ? L("until", { time: endAt(m) }) : L("untilMidnight")) + '</small></button>').join("") + '</div>' +
      '<div class="staff-sheet-reasons" role="group">' + REASONS.map(k => '<button type="button" class="staff-reason" data-reason="' + k + '" aria-pressed="' + (pauseReasonKey === k) + '">' + esc(L(k)) + '</button>').join("") + '</div>' +
      '<button type="button" class="staff-sheet-cancel" id="staffPauseCancel">' + esc(L("cancel")) + '</button></div>' : "";
    // The pinned strip (Request #41): new orders waiting 3+ minutes, orders past their promise, and recent
    // cancellations. It is built from the server's list on every paint, never from a dismissed toast.
    const late = waitingNew().filter(r => ageMs(r) >= ESCALATE_MS);
    const lateProd = rows.filter(r => ["accepted","preparing"].includes(r.fulfilment_status) && r.ready_by && Date.parse(r.ready_by) < Date.now());
    const strip = late.map(r => L("waiting", { code: code(r) || "—", min: mins(ageMs(r)) }))
      .concat(lateProd.map(r => L("lateProd", { code: code(r) || "—" })), cancelledRows.map(r => L("cancelledStrip", { code: code(r) || "—" })));
    const alarm = (strip.length ? '<div class="staff-alarm" role="alert"><p>' + strip.map(esc).join("<br>") + '</p><span class="staff-alarm-tag">' + esc(L("needsAttention")) + '</span></div>' : "") +
      (sound !== "on" && waitingNew().length ? '<div class="staff-sound-hint staff-alertbar is-warn" role="alert"><span>' + esc(sound === "off" ? L("soundHint") : L("soundWarn")) + '</span>' + (sound === "unavailable" ? "" : '<button type="button" class="staff-alertbar-btn" id="staffSoundFix">' + esc(L("soundFix")) + '</button>') + '</div>' : "");
    // The Pause sheet sits in the status row, so on a wide screen it opens right under the Pause button.
    const clock = appNow ? '<span class="staff-clock" id="staffClock" dir="ltr">' + esc(tf(new Date())) + '</span>' : "";
    const head = '<div class="staff-topline">' + h + service + sheet + '</div>' + chips + clock + printBanner + reprintSheet + branchPicker + alarm + '<p class="staff-flash" role="status">' + esc(flash) + '</p>';
    const scheduledRows = rows.filter(isScheduled).sort((a, b) => Date.parse(a.scheduled_for) - Date.parse(b.scheduled_for));
    const queueRows = rows.filter(r => !scheduledRows.includes(r));
    if (!["queue","bookings","history","scheduled","settings"].includes(activeView) || (activeView === "settings" && !appNow)) activeView = "queue";
    // Kitchen destinations that exist today: Queue, Bookings (#44, when table booking is live) and History. Availability
    // (#41 slice c) joins the bar when it is built, so no dead destination is ever shown. Scheduled orders live in the Queue's
    // upcoming strip (concept), which still opens their list.
    // Kitchen tablet app (owner-approved 2026-12-07, docs/design-concepts/2026-12-07-kitchen-pro.png): the bar becomes a
    // side rail with icons, a count on Orders, the day's sales under History, and Settings (the app's own setup screen).
    const ico = (d) => '<svg class="staff-rail-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
    const activeN = queueRows.filter(r => ["placed","accepted","preparing","ready"].includes(r.fulfilment_status)).length;
    const nav = '<nav class="staff-shell-nav" aria-label="' + esc(L("title")) + '">' +
      '<a href="#queue" data-staff-view="queue"' + (activeView === "queue" || activeView === "scheduled" ? ' aria-current="page"' : "") + '>' + ico('<path d="M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 9h6M9 13h6"/>') + '<span>' + esc(L(appNow ? "orders" : "queue")) + '</span>' + (appNow && activeN ? '<b class="staff-rail-n">' + activeN + '</b>' : "") + '</a>' +
      (bookingsUi ? '<a href="#bookings" data-staff-view="bookings"' + (activeView === "bookings" ? ' aria-current="page"' : "") + '>' + ico('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>') + '<span>' + esc(L("bookings")) + '</span></a>' : "") +
      '<a href="#history" data-staff-view="history"' + (activeView === "history" ? ' aria-current="page"' : "") + '>' + ico('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>') + '<span>' + esc(L(appNow ? "sales" : "history")) + '</span></a>' +
      (appNow ? '<a href="#settings" data-staff-view="settings" class="staff-rail-settings"' + (activeView === "settings" ? ' aria-current="page"' : "") + '>' + ico('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>') + '<span>' + esc(L("settings")) + '</span></a>' : "") + '</nav>';
    // Minutes waiting for a new order; the promised ready time once accepted, marked late when it has passed.
    const timerChip = (r) => {
      if (r.fulfilment_status === "placed") { const [k, v] = durParts(mins(ageMs(r))); return '<span class="staff-age' + (ageMs(r) >= ESCALATE_MS ? " is-late" : "") + '">' + esc(L(k, v)) + '</span>'; }
      if (["accepted","preparing","ready"].includes(r.fulfilment_status)) {
        // Colour by the promised time (ready_by; without it, 20 minutes after acceptance), whatever the column.
        const acc = acceptedAt(r), now = Date.now();
        const due = r.ready_by ? Date.parse(r.ready_by) : acc ? acc + 20 * 60000 : NaN;
        const tone = timerTone(due, now);
        const D = (ms) => { const [k, v] = durParts(mins(ms)); return L(k, v); };
        const label = r.fulfilment_status !== "ready" && r.ready_by ? (due > now ? L("leftFor", { t: D(due - now + 59999) }) : L("lateFor", { t: D(now - due) }))
          : acc ? D(Math.max(0, now - acc)) : r.ready_by ? L("readyBy", { time: tf(new Date(r.ready_by)) }) : "";
        return label ? '<span class="staff-age is-' + tone + '">' + esc(label) + '</span>' : "";
      }
      return "";
    };
    // 0046 (PRINT-APP-1 S1; owner-approved concept 2026-12-06-print-app-*.png): one print line per card, a Printer chip
    // and a banner when tickets wait. All of it shows only once a print station (the kitchen tablet app) has registered
    // for this branch; until then the screen is exactly as before. Inside the app (S2 bridge) the wording is "Ticket
    // printed"; in any other browser it says the ticket printed on the kitchen tablet, and Reprint prints there.
    const inApp = appNow, printing = printOn, pStatus = pState;
    const pjobs = printing && Array.isArray(printBoard.jobs) ? printBoard.jobs : [];
    const lastJob = (id) => { const js = pjobs.filter(j => j.order_id === id); return js.length ? js[js.length - 1] : null; };
    const nth = (n) => lang() === "fr" ? (n === 1 ? "1er" : n + "e") : lang() === "ar" ? String(n) : n + ((n % 10 === 1 && n % 100 !== 11) ? "st" : (n % 10 === 2 && n % 100 !== 12) ? "nd" : (n % 10 === 3 && n % 100 !== 13) ? "rd" : "th");
    const printLine = (r) => {
      if (!printing) return "";
      if (r.fulfilment_status === "placed") return '<p class="staff-print"><span>' + esc(L("prPrints")) + '</span></p>';
      const j = lastJob(r.id);
      const again = '<button type="button" class="staff-print-link" data-reprint="' + esc(r.id) + '">' + esc(L(inApp ? "prReprint" : "prReprintThere")) + '</button>';
      if (j && j.state === "printed") return '<p class="staff-print is-ok"><span>' + esc(L(inApp ? "prPrinted" : "prPrintedThere", { time: j.printed_at ? tf(new Date(j.printed_at)) : "" })) + '</span>' + again + '</p>';
      if (j && j.state === "unconfirmed") return '<div class="staff-print is-check"><p>' + esc(L("prCheck")) + '</p><div class="staff-print-ask"><button type="button" class="button staff-print-yes" data-job="' + esc(j.job_id) + '"' + (busyId ? " disabled" : "") + '>' + esc(L("prYes")) + '</button><button type="button" class="button staff-print-again" data-reprint="' + esc(r.id) + '"' + (busyId ? " disabled" : "") + '>' + esc(L("prReprint")) + '</button></div></div>';
      if (j && (j.state === "claimed" || j.state === "sent" || (j.state === "queued" && pStatus === "ready"))) return '<p class="staff-print is-busy"><span>' + esc(L("prPrinting")) + '</span></p>';
      if (j && j.state === "queued") return '<p class="staff-print is-wait"><span>' + esc(pStatus === "paper" ? L("prWaitPaper") : L("prWaitLine", { n: nth(Number(j.position) || 1) })) + '</span></p>';
      return '<p class="staff-print"><span>' + esc(L("prNot")) + '</span>' + again + '</p>';
    };
    // Decision 26: the quantity leads the line in its own column, largest; options stay under their dish.
    const itemLines = (r, nm) => (r.order_items || []).map(i => '<li' + (i.removed_at ? ' class="is-removed"' : "") + '><span class="staff-qty">' + esc(i.quantity) + '</span><span class="staff-dish">' + esc(nm(i)) + optionsLine(i) + '</span></li>').join("");
    const metaLine = (r) => {
      if (r.fulfilment_status === "placed") return L("placedAt", { time: r.placed_at ? tf(new Date(r.placed_at)) : "—" }) + " · " + (r.asap === false && r.scheduled_for ? L("pickupAt", { time: tf(new Date(r.scheduled_for)) }) : L("pickupAsap"));
      const acc = acceptedAt(r);
      return [acc ? L("acceptedAt", { time: tf(new Date(acc)) }) : "", r.ready_by ? L("promisedAt", { time: tf(new Date(r.ready_by)) }) : "", r.ready_by && r.fulfilment_status !== "ready" && Date.parse(r.ready_by) < Date.now() ? L("late") : ""].filter(Boolean).join(" · ");
    };
    const ticket = (r) => {
      const action = NEXT[r.fulfilment_status];
      const nm = (i) => lang() === "fr" ? i.item_name_fr_snapshot || i.item_name_en_snapshot : i.item_name_en_snapshot;
      const items = itemLines(r, nm);
      if (awaiting(r)) { // concept frame 2: a quiet amber card, nothing to press until the customer answers
        const left = Math.max(0, Math.ceil((Date.parse(r.removal_deadline) - Date.now()) / 60000));
        const gone = (r.order_items || []).filter(i => i.missing_at).map(i => esc(i.quantity) + '× ' + esc(nm(i))).join(", ");
        return '<article class="staff-order is-placed is-awaiting"><header><span class="staff-code">' + esc(code(r)) + '</span><span class="staff-who">' + esc(r.user_id ? L("member") : L("guest")) + '</span>' +
          '<span class="staff-age is-awaiting">' + esc(L("awaiting", { min: left })) + '</span></header>' +
          '<p class="staff-awaiting-line">' + (gone ? esc(L("without")) + ' <b>' + gone + '</b> · ' : "") + '<span dir="ltr">' + esc(money(r.removal_refund_cents)) + '</span> ' + esc(L("back2")) + '</p>' +
          '<p class="staff-awaiting-note">' + esc(L("awaitingNote")) + '</p>' +
          (!r.user_id ? '<p class="staff-awaiting-note staff-awaiting-guest">' + esc(L("awaitingGuest")) + (r.contact_phone ? ' <a class="staff-phone" dir="ltr" href="tel:' + esc(r.contact_phone) + '">' + esc(r.contact_phone) + '</a>' : "") + '</p>' : "") + '</article>';
      }
      if (partialId === r.id && r.fulfilment_status === "placed") {
        const its = r.order_items || [];
        const gone = its.filter(i => partialPick.has(i.id)).reduce((a, i) => a + (Number(i.line_total_cents) || 0), 0);
        // Same arithmetic as 0029: refund = total − (new subtotal − discount + tax on it + the unchanged tip).
        const disc = Number(r.discount_cents) || 0, bps = Number(r.tax_rate_bps) || 0, sub0 = Number(r.subtotal_cents) || 0;
        const tax = (base) => Math.floor((base * bps + 5000) / 10000);
        const tip = (Number(r.total_cents) || 0) - (sub0 - disc) - tax(sub0 - disc), sub = sub0 - gone;
        const refund = partialPick.size ? (Number(r.total_cents) || 0) - (sub - disc + tax(sub - disc) + tip) : 0;
        const all = partialPick.size === its.length;
        return '<article class="staff-order is-placed"><header><span class="staff-code">' + esc(code(r)) + '</span><span class="staff-who">' + esc(r.user_id ? L("member") : L("guest")) + '</span>' + timerChip(r) + '</header>' +
          '<p class="staff-prep">' + esc(L("pickTitle")) + '</p><ul class="staff-pick">' + its.map(i => '<li><button type="button" class="staff-pick-item" data-item="' + esc(i.id) + '" aria-pressed="' + partialPick.has(i.id) + '"><span class="box" aria-hidden="true">' + (partialPick.has(i.id) ? "✕" : "") + '</span><span class="nm">' + esc(i.quantity) + '× ' + esc(nm(i)) + '</span>' + (partialPick.has(i.id) ? '<span class="amt" dir="ltr">−' + esc(money(i.line_total_cents)) + '</span>' : "") + '</button></li>').join("") + '</ul>' +
          (all ? '<p class="staff-reject-note">' + esc(L("pickAll")) + '</p>' : '<div class="staff-pick-sum"><span>' + esc(L("pickRefund")) + '</span><b dir="ltr">' + esc(money(Math.max(0, refund))) + '</b></div>') +
          '<footer><button type="button" class="button staff-reject staff-partial-back">' + esc(L("back")) + '</button><button type="button" class="button button-gold staff-act is-next staff-partial-send" data-id="' + esc(r.id) + '"' + (!partialPick.size || all || busyId ? " disabled" : "") + '>' + esc(busyId === r.id ? L("working") : L("askCustomer")) + '</button></footer></article>';
      }
      const late = (r.fulfilment_status === "placed" && ageMs(r) >= ESCALATE_MS) || (r.ready_by && ["accepted","preparing"].includes(r.fulfilment_status) && Date.parse(r.ready_by) < Date.now());
      // Kitchen tablet app (owner-approved 2026-12-07, docs/design-concepts/2026-12-07-kitchen-simple.png): an accepted
      // order is one row (code, items, time left, print state, one button); tapping the row opens the full card.
      if (inApp && ["accepted","preparing","ready"].includes(r.fulfilment_status) && openRowId !== r.id) {
        const n = (r.order_items || []).filter(i => !i.removed_at).reduce((a, i) => a + (Number(i.quantity) || 0), 0);
        const left = r.ready_by ? Math.ceil((Date.parse(r.ready_by) - Date.now()) / 60000) : null;
        const when = r.fulfilment_status === "ready" ? L("waitGuest") : left === null ? "" : left < 0 ? L("lateBy", { min: -left }) : L("minLeft", { min: left });
        // Time used out of the promised time: the bar fills from acceptance to the ready-by time (red once late).
        const t0 = acceptedAt(r), t1 = Date.parse(r.ready_by);
        const pct = r.fulfilment_status !== "ready" && t0 && t1 > t0 ? Math.max(4, Math.min(100, Math.round((Date.now() - t0) / (t1 - t0) * 100))) : null;
        return '<article class="staff-order staff-row is-' + esc(r.fulfilment_status) + (late ? " is-overdue" : "") + '" data-open="' + esc(r.id) + '"><span class="staff-code">' + esc(code(r)) + '</span>' +
          '<span class="staff-row-info"><span>' + esc(n === 1 ? L("item1") : L("itemsN", { n })) + (when ? ' · <b>' + esc(when) + '</b>' : "") + '</span>' + (pct === null ? "" : '<span class="staff-row-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>') + printLine(r) + '</span>' +
          (action ? '<button type="button" class="button staff-act is-next" data-id="' + esc(r.id) + '" data-action="' + action + '"' + (busyId ? " disabled" : "") + '>' + esc(busyId === r.id ? L("working") : action === "hand_over" ? L("pickedUp") : L(action)) + '</button>' : "") + '</article>';
      }
      return '<article class="staff-order is-' + esc(r.fulfilment_status) + (late ? " is-overdue" : "") + '"><header><span class="staff-code">' + esc(code(r)) + '</span><span class="staff-who">' + esc(r.user_id ? L("member") : L("guest")) + '</span>' +
        (r.contact_phone ? '<a class="staff-phone" dir="ltr" href="tel:' + esc(r.contact_phone) + '" aria-label="' + esc(L("call")) + ' ' + esc(r.contact_phone) + '">' + esc(r.contact_phone) + '</a>' : "") +
        '<span class="staff-status">' + esc(L("s_" + r.fulfilment_status)) + '</span>' + timerChip(r) + '</header><ul class="staff-items">' + items + '</ul>' +
        (r.customer_note ? '<p class="staff-note-guest">“' + esc(r.customer_note) + '”</p>' : "") +
        '<p class="staff-meta">' + esc(metaLine(r)) + '</p>' +
        (r.fulfilment_status === "placed" && inApp ? '<div class="staff-prep staff-prep-chips">' + esc(L("prep")) + PREP.filter(m => m >= 15).map(m => '<button type="button" class="staff-prep-chip" data-id="' + esc(r.id) + '" data-min="' + m + '" aria-pressed="' + ((prepFor[r.id] || 20) === m) + '">' + m + '</button>').join("") + ' ' + esc(L("minUnit")) + '</div>' : "") + (r.fulfilment_status === "placed" && !inApp ? '<label class="staff-prep">' + esc(L("prep")) + ' <select class="staff-prep-select" data-id="' + esc(r.id) + '">' + PREP.map(m => '<option value="' + m + '"' + ((prepFor[r.id] || 20) === m ? " selected" : "") + '>' + esc(L("age", { min: m })) + '</option>').join("") + '</select></label>' : "") +
        '<footer style="flex-wrap:wrap"><span>' + esc(money(r.total_cents)) + '</span>' +
        (action ? (r.fulfilment_status === "placed" ? '<button type="button" class="button staff-reject" data-id="' + esc(r.id) + '"' + (busyId || rejectId ? " disabled" : "") + '>' + esc(L("reject")) + '</button>' : "") + '<button type="button" class="button button-gold staff-act' + (r.fulfilment_status === "placed" ? "" : " is-next") + '" data-id="' + esc(r.id) + '" data-action="' + action + '"' + (busyId || rejectId ? " disabled" : "") + '>' + esc(busyId === r.id ? L("working") : action === "accept" ? (inApp ? L("acceptPrint") : L("acceptIn", { min: prepFor[r.id] || 20 })) : L(action)) + '</button>' : "") + '</footer>' +
        (r.fulfilment_status === "placed" && r.removal_state === null && (r.order_items || []).length > 1 && (r.order_items || []).every(i => i.id) && rejectId !== r.id ? '<button type="button" class="staff-partial-link' + (inApp ? " button" : "") + '" data-id="' + esc(r.id) + '">' + esc(L(inApp ? "unavailable" : "partialLink")) + '</button>' : "") +
        (rejectId === r.id && r.fulfilment_status === "placed" ? '<form class="staff-reject-form" data-id="' + esc(r.id) + '"><label>' + esc(L("reason")) + '<textarea name="reason" required maxlength="500" style="display:block;max-width:100%">' + esc(rejectReason) + '</textarea></label><p class="staff-reject-note">' + esc(L("rejectNoRefund")) + '</p>' + (!r.user_id ? '<p class="staff-reject-note staff-reject-guest">' + esc(L("rejectGuestNote")) + '</p>' : "") + '<button type="submit" class="button button-gold"' + (busyId ? " disabled" : "") + '>' + esc(L("confirmReject")) + '</button><button type="button" class="button staff-reject-cancel"' + (busyId ? " disabled" : "") + '>' + esc(L("cancelReject")) + '</button></form>' : "") + printLine(r) + '</article>';
    };
    const renderOrders = (list) => {
      if (!list.length) return '<p class="staff-note">' + esc(L("empty")) + '</p>';
      const groups = new Map();
      for (const r of list) { const k = r.pickup_slot || r.scheduled_for || ""; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
      let html = "";
      for (const [slot, group] of groups) html += '<section class="staff-slot"><h2>' + (slot ? esc(tf(new Date(slot))) : esc(L("asap"))) + '</h2>' + group.map(ticket).join("") + '</section>';
      return html;
    };
    // Request #41 (owner-approved concept 2026-12-04): two populations side by side, plus the parked customer
    // decisions and the upcoming scheduled orders. Needs acceptance is aged from the placed time and In production
    // from the accepted time; each keeps a stable chronological order (no re-sorting by urgency, the pinned strip
    // carries the exceptions). On a phone the groups stack, so nothing waiting is ever behind a switch.
    const byPlaced = (a, b) => (Date.parse(a.placed_at) || 0) - (Date.parse(b.placed_at) || 0) || String(a.id).localeCompare(String(b.id));
    const byAccepted = (a, b) => (acceptedAt(a) || Date.parse(a.placed_at) || 0) - (acceptedAt(b) || Date.parse(b.placed_at) || 0) || String(a.id).localeCompare(String(b.id));
    // Kitchen app: most urgent first (soonest promised time; orders waiting for the guest go last).
    const byUrgency = (a, b) => ((a.fulfilment_status === "ready") - (b.fulfilment_status === "ready")) || (Date.parse(a.ready_by) || Infinity) - (Date.parse(b.ready_by) || Infinity) || byAccepted(a, b);
    const cancelledCard = (r) => {
      const nm = (i) => lang() === "fr" ? i.item_name_fr_snapshot || i.item_name_en_snapshot : i.item_name_en_snapshot;
      return '<article class="staff-order is-cancelled"><header><span class="staff-code">' + esc(code(r)) + '</span><span class="staff-who">' + esc(r.user_id ? L("member") : L("guest")) + '</span><span class="staff-status">' + esc(L("cancelledCard")) + '</span></header><ul class="staff-items">' + itemLines(r, nm) + '</ul></article>';
    };
    // In the app the oldest new order is shown in full; the others wait under it as one line each (concept 2026-12-07).
    const nItems = (r) => { const n = (r.order_items || []).filter(i => !i.removed_at).reduce((a, i) => a + (Number(i.quantity) || 0), 0); return n === 1 ? L("item1") : L("itemsN", { n }); };
    const nextLine = (r) => '<p class="staff-next">' + esc(L("nextUp", { code: code(r), items: nItems(r), ago: L("ago", { n: mins(ageMs(r)) }) })) + '</p>';
    const COLS = [
      ["new", inApp ? "newOrder" : "needAcc", "agedPlaced", queueRows.filter(r => r.fulfilment_status === "placed" && !awaiting(r)).sort(byPlaced), cancelledRows.filter(r => !r.ready_by)],
      ["cooking", inApp ? "inKitchen" : "inProd", "agedAccepted", queueRows.filter(r => ["accepted","preparing","ready"].includes(r.fulfilment_status)).sort(inApp ? byUrgency : byAccepted), cancelledRows.filter(r => r.ready_by)],
      ["waiting", "waitCust", "", queueRows.filter(awaiting).sort(byPlaced), []]];
    const times = scheduledRows.slice(0, 3).map(r => tf(new Date(r.scheduled_for))).join(", ") + (scheduledRows.length > 3 ? "…" : "");
    const upcoming = scheduledRows.length ? '<div class="staff-upcoming"><span>' + esc(L("upcoming", { n: scheduledRows.length, times })) + '</span><a href="#scheduled" data-staff-view="scheduled">' + esc(L("show")) + '</a></div>' : "";
    const board = '<div class="staff-board">' + COLS.map(([k, label, aged, list, gone]) => '<section class="staff-col" data-col="' + k + '"><h2>' + esc(L(label)) + '<span class="staff-col-count">' + list.length + '</span>' + (aged ? '<em>' + esc(L(aged)) + '</em>' : "") + '</h2>' +
      (k === "new" && inApp ? list.slice(0, 1).map(ticket).join("") + list.slice(1).map(nextLine).join("") : list.map(ticket).join("")) + gone.map(cancelledCard).join("") + (k === "cooking" && inApp && list.length ? '<p class="staff-row-hint">' + esc(L("tapRow")) + '</p>' : "") + (k === "waiting" ? (list.length ? '<p class="staff-parked-note">' + esc(L("parkedNote")) + '</p>' : "") + upcoming : "") + '</section>').join("") + '</div>';
    const hasBoard = queueRows.length || cancelledRows.length || scheduledRows.length;
    const empty = '<div class="staff-empty"><svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><circle cx="24" cy="24" r="15" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M6 10v10a3 3 0 0 0 3 3v15M9 10v8M12 10v10a3 3 0 0 1-3 3M42 10c-3 2-4 6-4 11h4v17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg><strong>' + esc(L("caughtUp")) + '</strong><span>' + esc(L("caughtUpNote")) + '</span></div>';
    const queue = '<section class="staff-shell-screen" id="staffScreen-queue"' + (activeView === "queue" ? "" : " hidden") + '>' + (hasBoard ? board : stale ? '<div class="staff-empty is-stale"><strong>' + esc(L("stale")) + '</strong><span>' + esc(L("staleEmpty")) + '</span></div>' : empty) + '</section>';
    const scheduled = '<section class="staff-shell-screen" id="staffScreen-scheduled"' + (activeView === "scheduled" ? "" : " hidden") + '>' + (scheduledRows.length ? renderOrders(scheduledRows) : '<p class="staff-note">' + esc(L("noScheduled")) + '</p>') + '</section>';
    const summary = today;
    const summaryText = summary ? ["AZAL · " + (summary.local_date || ""), L("netCollectedSales") + ": " + money(summary.net_collected_cents), L("ordersCount") + ": " + summary.order_count, L("placedCount") + ": " + summary.placed_count, L("acceptedCount") + ": " + summary.accepted_count, L("preparingCount") + ": " + summary.preparing_count, L("readyCount") + ": " + summary.ready_count, L("collectedCount") + ": " + summary.collected_count, L("cancelledCount") + ": " + summary.cancelled_count].join("\n") : "";
    const historyCards = historyRows.map(r => {
      const items = (r.order_items || []).map(i => '<li><strong>' + esc(i.quantity) + '×</strong> ' + esc(lang() === "fr" ? i.item_name_fr_snapshot || i.item_name_en_snapshot : i.item_name_en_snapshot) + optionsLine(i) + '</li>').join("");
      return '<article class="staff-history-order"><header><span class="staff-code">' + esc(code(r)) + '</span><span class="staff-status">' + esc(L("s_" + r.fulfilment_status)) + '</span><time>' + esc(tf(new Date(r.placed_at))) + '</time></header><ul class="staff-items">' + items + '</ul></article>';
    }).join("");
    // Kitchen tablet app (concept 2026-12-07-kitchen-pro, panel 4): Sales for today, this week and this month (0047),
    // above the day's completed list. Without 0047 on the server the app keeps the day summary below.
    const sp = sales[salesPeriod];
    const salesPanel = (() => {
      if (!appNow || (sp === null && !salesLoading)) return "";
      const seg = '<div class="staff-sales-seg" role="group">' + [["today","pToday"],["week","pWeek"],["month","pMonth"]].map(([k, l]) => '<button type="button" data-period="' + k + '" aria-pressed="' + (salesPeriod === k) + '">' + esc(L(l)) + '</button>').join("") + '</div>';
      if (!sp) return '<section class="staff-sales">' + seg + '<p class="staff-note">' + esc(L("salesLoading")) + '</p></section>';
      const from = new Date(sp.from_date + "T12:00:00Z"), dayName = new Intl.DateTimeFormat(locOf(), { weekday: "short", timeZone: "UTC" });
      const net = Number(sp.net_collected_cents) || 0, prev = Number(sp.prev_net_collected_cents) || 0;
      const pct = prev > 0 ? Math.round((net - prev) / prev * 100) : null;
      const vs = pct === null ? "" : '<em class="' + (pct >= 0 ? "is-up" : "is-down") + '">' + (pct >= 0 ? "▲ " : "▼ ") + Math.abs(pct) + "% " + esc(salesPeriod === "today" ? L("vsDay", { day: dayName.format(from) }) : L(salesPeriod === "week" ? "vsWeek" : "vsMonth")) + '</em>';
      const kpi = (l, v, cls, extra) => '<div class="staff-kpi' + (cls || "") + '"><span>' + esc(l) + '</span><b dir="ltr">' + esc(v) + '</b>' + (extra || "") + '</div>';
      const got = new Map((sp.buckets || []).map(b => [Number(b.k), Number(b.orders) || 0]));
      let keys = [];
      if (sp.bucket === "hour") { const ks = [...got.keys()]; if (ks.length) { for (let h = Math.min(...ks); h <= Math.max(...ks); h++) keys.push(h); } }
      else { const last = Math.round((Date.parse(sp.local_date + "T12:00:00Z") - from.getTime()) / 864e5); for (let d = 0; d <= last; d++) keys.push(d); }
      const max = Math.max(1, ...keys.map(k => got.get(k) || 0));
      const lab = (k) => sp.bucket === "hour" ? new Intl.DateTimeFormat(locOf(), { hour: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2000, 0, 1, k))).replace(/\s?[ap]\.?m\.?/i, "") : salesPeriod === "week" ? dayName.format(new Date(from.getTime() + k * 864e5)) : String(k + 1);
      const chart = keys.length ? '<div class="staff-bars">' + keys.map((k, i) => '<span class="staff-bar' + (i === keys.length - 1 ? " is-now" : "") + '" style="height:' + Math.max(3, Math.round((got.get(k) || 0) / max * 100)) + '%" title="' + esc(String(got.get(k) || 0)) + '"></span>').join("") + '</div><div class="staff-bar-labels">' + keys.map(k => '<span>' + esc(lab(k)) + '</span>').join("") + '</div>' : '<p class="staff-note">' + esc(L("noSales")) + '</p>';
      const tops = (sp.top_items || []).map(t => '<li><span>' + esc(lang() === "fr" ? t.fr || t.en : t.en) + '</span><b>' + esc(t.qty) + '</b></li>').join("");
      return '<section class="staff-sales">' + seg +
        '<div class="staff-kpis">' + kpi(L("netSales"), money(net), " is-main", vs) + kpi(L("collectedCount"), String(sp.collected_count)) + kpi(L("avgTicket"), sp.avg_ticket_cents == null ? "—" : money(sp.avg_ticket_cents)) + kpi(L("cancelledCount"), String(sp.cancelled_count)) + '</div>' +
        '<div class="staff-sales-row"><div class="staff-sales-card"><h3>' + esc(L(sp.bucket === "hour" ? "byHour" : "byDay")) + '</h3>' + chart + '</div>' +
        '<div class="staff-sales-card"><h3>' + esc(L("topItems")) + '</h3>' + (tops ? '<ol class="staff-tops">' + tops + '</ol>' : '<p class="staff-note">' + esc(L("noSales")) + '</p>') + '</div></div></section>';
    })();
    const historyScreen = '<section class="staff-shell-screen staff-history-screen" id="staffScreen-history"' + (activeView === "history" ? "" : " hidden") + '>' + salesPanel + '<section class="staff-summary-panel"' + (salesPanel ? " hidden" : "") + '><h2>' + esc(L("summary")) + '</h2>' +
      (summary ? '<dl class="staff-summary-grid"><div><dt>' + esc(L("netCollectedSales")) + '</dt><dd>' + esc(money(summary.net_collected_cents)) + '</dd></div>' +
        '<div><dt>' + esc(L("ordersCount")) + '</dt><dd>' + esc(summary.order_count) + '</dd></div>' +
        '<div><dt>' + esc(L("placedCount")) + '</dt><dd>' + esc(summary.placed_count) + '</dd></div>' +
        '<div><dt>' + esc(L("acceptedCount")) + '</dt><dd>' + esc(summary.accepted_count) + '</dd></div>' +
        '<div><dt>' + esc(L("preparingCount")) + '</dt><dd>' + esc(summary.preparing_count) + '</dd></div>' +
        '<div><dt>' + esc(L("readyCount")) + '</dt><dd>' + esc(summary.ready_count) + '</dd></div>' +
        '<div><dt>' + esc(L("collectedCount")) + '</dt><dd>' + esc(summary.collected_count) + '</dd></div>' +
        '<div><dt>' + esc(L("cancelledCount")) + '</dt><dd>' + esc(summary.cancelled_count) + '</dd></div></dl>' +
        '<button type="button" class="button button-gold" id="staffCopySummary">' + esc(L("copySummary")) + '</button><textarea class="staff-summary-copy" id="staffSummaryText" readonly aria-label="' + esc(L("summary")) + '"' + (copyShown ? "" : " hidden") + '>' + esc(summaryText) + '</textarea>' :
        '<p class="staff-note">' + esc(L("summaryUnavailable")) + '</p>') + '</section>' +
      '<section class="staff-history-list"><h2>' + esc(L("historyOrders")) + '</h2>' +
        (historyLoading ? '<p class="staff-note">' + esc(L("historyLoading")) + '</p>' : historyError ? '<p class="staff-note">' + esc(L(historyError === "history_limit" ? "historyTooMany" : "historyError")) + '</p>' : historyCards || '<p class="staff-note">' + esc(L("emptyHistory")) + '</p>') +
      '</section></section>';
    // A background refresh must not steal focus from the control the staff member is using (the Pause sheet, a chip).
    const a = document.activeElement, keep = a && box.contains(a) ? (a.id ? "#" + a.id : a.dataset && a.dataset.pause ? '.staff-pause[data-pause="' + a.dataset.pause + '"]' : a.dataset && a.dataset.reason ? '.staff-reason[data-reason="' + a.dataset.reason + '"]' : "") : "";
    const bookingsScreen = bookingsUi ? '<section class="staff-shell-screen staff-bookings-screen" id="staffScreen-bookings"' + (activeView === "bookings" ? "" : " hidden") + '><div id="staffBookingsMount"></div></section>' : "";
    // Kitchen tablet app Settings (owner-approved 2026-12-07, docs/design-concepts/2026-12-07-kitchen-settings-proposal.png,
    // without the language card: «اللغة إنكليزي فقط»): account with Sign out, printer and ticket (the app's own screen),
    // a sound test, and the app version.
    const settingsScreen = appNow ? '<section class="staff-shell-screen staff-settings" id="staffScreen-settings"' + (activeView === "settings" ? "" : " hidden") + '><h2 class="staff-settings-h">' + esc(L("settings")) + '</h2><div class="staff-settings-grid">' +
      '<div class="staff-set-card"><p class="staff-set-k">' + esc(L("setAccount")) + '</p><p class="staff-set-v">' + esc(email || "—") + '</p><p class="staff-set-s">' + esc(L("setKitchen") + (st.currentBranch() ? " · " + st.currentBranch() : "")) + '</p><button type="button" class="staff-set-btn is-out" id="staffSignOutApp"' + (signingOut ? " disabled" : "") + '>' + esc(L(signingOut ? "signingOut" : "signOut")) + '</button></div>' +
      '<div class="staff-set-card"><p class="staff-set-k">' + esc(L("setPrinter")) + '</p><p class="staff-set-v"><span class="staff-set-dot' + (app && app.printer === "ready" ? " is-ok" : "") + '"></span>' + esc(L(!app || !app.configured ? "chipSetup" : app.printer === "ready" ? "chipReady" : "chipOffline")) + '</p><button type="button" class="staff-set-btn is-dark" id="staffSettingsPrinter">' + esc(L("setPrinterBtn")) + '</button></div>' +
      '<div class="staff-set-card"><p class="staff-set-k">' + esc(L("setSound")) + '</p><p class="staff-set-s">' + esc(L("setSoundNote")) + '</p><button type="button" class="staff-set-btn is-out" id="staffTestSoundApp">' + esc(L("testSound")) + '</button></div>' +
      '</div>' + (app && app.version ? '<p class="staff-set-s staff-set-ver">' + esc(L("setVersion", { v: app.version })) + '</p>' : "") + '</section>' : "";
    // App: a new order arriving while Bookings or Sales is open covers the screen until someone opens it.
    const fresh = queueRows.filter(r => r.fulfilment_status === "placed" && !awaiting(r)).sort(byPlaced);
    if (activeView === "queue") fresh.forEach(r => seenNew.add(r.id));
    const unseen = appNow ? fresh.filter(r => !seenNew.has(r.id)) : [];
    const newAlert = unseen.length ? '<div class="staff-newalert" role="alertdialog" aria-modal="true" aria-labelledby="staffNewAlertCode"><div class="staff-newalert-card"><p class="staff-newalert-k">' + esc(L("alertNew")) + '</p><p class="staff-newalert-code" id="staffNewAlertCode">' + esc(code(unseen[0])) + '</p><p class="staff-newalert-meta">' + esc(nItems(unseen[0]) + " · " + metaLine(unseen[0])) + '</p><button type="button" class="button staff-newalert-open" id="staffNewAlertOpen">' + esc(L("openOrder")) + '</button><p class="staff-newalert-meta">' + esc(L("alertNote")) + '</p></div></div>' : "";
    box.innerHTML = '<div class="staff-shell-head">' + head + '</div>' + nav + '<div class="staff-shell-content">' + queue + scheduled + bookingsScreen + historyScreen + settingsScreen + '</div>' + newAlert;
    // The bookings module keeps its own node (and its open sheet, focus and shown phones) across kitchen repaints.
    if (bookingsUi) { const m = document.getElementById("staffBookingsMount"); if (m) m.appendChild(bookingsUi.node); if (activeView === "bookings") bookingsUi.show(); else bookingsUi.hide(); }
    if (keep) { const n = box.querySelector(keep); if (n) n.focus(); }
  }
  async function load(quiet) {
    if (!st.enabled) { state = "inert"; return paint(); }
    if (signingOut) return;
    // ChatGPT #67 review: every await is followed by a generation check, so a load still in flight when Sign out is
    // pressed (a 20 s refresh or a manual one) can never repaint the queue afterwards.
    const my = ++gen;
    const stale = () => my !== gen || signingOut;
    // quiet: a background refresh while History is open refreshes the queue (and its alarm) but not the history list.
    const withHistory = activeView === "history" && !quiet;
    if (withHistory) { historyLoading = true; historyError = ""; paint(); }
    try { const s = auth && (await auth.session()); if (stale()) return; email = (s && s.user && s.user.email) || ""; if (!s) { state = "signed_out"; rows = []; return paint(); } } catch {}
    try {
      if (!branchOptions.length) { branchOptions = await st.branches(); if (stale()) return; if (!branchOptions.length) { state = "not_staff"; return paint(); } st.setBranch(branchOptions[0]); }
      if (state !== "ready") { const ok = await st.isStaff(); if (stale()) return; if (!ok) { state = "not_staff"; return paint(); } }
      try { await st.settleRemovals(); } catch {}
      if (stale()) return;
      try { await st.settleReady(); } catch {}
      if (stale()) return;
      const r = await st.list(); if (stale()) return;
      let info = null; try { info = await st.pauseInfo(); } catch { info = null; }
      if (stale()) return;
      if (info) { pausedUntil = info.paused ? info.until : null; pausedReason = info.paused ? info.reason || "" : ""; pausedAt = info.paused ? info.paused_at || null : null; pausedBy = info.paused ? info.paused_by || "" : ""; }
      else { try { pausedUntil = await st.pauseState(); pausedReason = pausedUntil ? st.lastReason || "" : ""; } catch { pausedUntil = null; } pausedAt = null; pausedBy = ""; }
      if (stale()) return;
      // 0046: a print problem never blocks the queue; a failed read keeps the last board.
      let board = printBoard; try { board = await st.printBoard(); } catch {}
      if (stale()) return;
      let gone = cancelledRows; try { gone = await st.recentCancelled(); } catch {}
      if (stale()) return;
      let summary = today, past = historyRows, historyFailed = false, historyFailureCode = "";
      if (withHistory) {
        const [summaryResult, historyResult] = await Promise.allSettled([st.todaySummary(), st.history()]);
        if (stale()) return;
        summary = summaryResult.status === "fulfilled" ? summaryResult.value : null;
        past = historyResult.status === "fulfilled" ? historyResult.value : [];
        historyFailed = historyResult.status !== "fulfilled"; historyFailureCode = historyResult.status === "rejected" && historyResult.reason && historyResult.reason.code === "history_limit_reached" ? "history_limit" : historyFailed ? "load_failed" : "";
      }
      if (stale()) return;
      rows = r; if (rejectId && !rows.some((row) => row.id === rejectId && row.fulfilment_status === "placed")) { rejectId = null; rejectReason = ""; }
      cancelledRows = Array.isArray(gone) ? gone : [];
      printBoard = board; if (reprintId && !rows.some(row => row.id === reprintId)) reprintId = null;
      today = summary; historyRows = past; historyError = historyFailureCode; historyLoading = false; lastAt = new Date(); lastFail = 0; state = "ready";
      if (wake === "pending") keepAwake();
    } catch (e) {
      if (stale()) return;
      if (e.code === "signed_out") state = "signed_out"; else { flash = e.code === "queue_limit_reached" ? L("queueTooMany") : L("e_network"); if (e.code === "network" || e.code === "error" || e.status >= 500) lastFail = Date.now(); }
    }
    paint();
  }

  box.addEventListener("change", async (e) => {
    if (e.target && e.target.id === "staffBranch" && branchOptions.includes(e.target.value)) {
      try { st.setBranch(e.target.value); if (bookingsUi) { bookingsUi.hide(); bookingsUi.reset(); } rows=[]; today=null; historyRows=[]; historyError=""; state="loading"; flash=""; paint(); await load(); } catch { flash=L("e_error"); paint(); }
    }
  });
  async function loadSales(period, quiet) {
    salesLoading = true; if (!quiet) paint();
    try { sales[period] = await st.sales(period); } catch { if (!(period in sales)) sales[period] = null; }
    salesLoading = false; if (!quiet) paint();
  }
  async function loadHistory() {
    if (!st.enabled || signingOut || state !== "ready") return;
    const requestBranch = st.currentBranch();
    if (historyPromise && historyBranch === requestBranch) return historyPromise;
    const my = ++gen, stale = () => my !== gen || signingOut;
    historyLoading = true; historyError = ""; paint();
    const request = (async () => {
      const [summaryResult, historyResult] = await Promise.allSettled([st.todaySummary(), st.history()]);
      if (stale()) return;
      if (typeof root.AzalPrintBridge === "object" && root.AzalPrintBridge !== null) await loadSales(salesPeriod, true);
      if (stale()) return;
      today = summaryResult.status === "fulfilled" ? summaryResult.value : null;
      historyRows = historyResult.status === "fulfilled" ? historyResult.value : [];
      historyError = historyResult.status === "fulfilled" ? "" : historyResult.reason && historyResult.reason.code === "history_limit_reached" ? "history_limit" : "load_failed";
      historyLoading = false; paint();
    })();
    historyPromise = request; historyBranch = requestBranch;
    try { await request; } finally {
      if (historyPromise === request) { historyPromise = null; historyBranch = null; }
    }
  }
  box.addEventListener("click", async (e) => {
    const nav = e.target.closest && e.target.closest("a[data-staff-view]");
    if (nav) {
      e.preventDefault();
      activeView = nav.dataset.staffView;
      if (location.hash !== nav.getAttribute("href")) history.pushState(null,"",nav.getAttribute("href"));
      paint();
      if (activeView === "history") await loadHistory();
      return;
    }
    if (e.target.id === "staffPauseScrim") { pauseOpen = false; return paint(); }
    if (e.target.id === "staffReprintScrim") { reprintId = null; return paint(); }
    const stage = e.target.closest && e.target.closest("button[data-stage]");
    if (stage) { stageFilter = stage.dataset.stage; paint(); return; }
    // A browser that wanted a tap before granting the wake lock gets one from any tap on the kitchen screen.
    if (wake === "needs_tap" && !(e.target.closest && e.target.closest("#staffWake"))) keepAwake(true);
    const chip = e.target.closest && e.target.closest("button.staff-prep-chip");
    if (chip) { prepFor[chip.dataset.id] = Number(chip.dataset.min); return paint(); }
    const b = e.target.closest && e.target.closest("button");
    const row = !b && e.target.closest && e.target.closest("[data-open]");
    if (row) { openRowId = row.dataset.open; return paint(); }
    if (!b) {
      // Tapping an opened card's header closes it back to its row.
      const opened = openRowId && e.target.closest && e.target.closest(".staff-order header");
      if (opened) { openRowId = null; return paint(); }
      return;
    }
    if (b.id === "staffCopySummary") {
      const value = document.getElementById("staffSummaryText")?.value || "";
      try { await navigator.clipboard.writeText(value); flash = L("copied"); }
      catch { flash = L("copyShow"); copyShown = true; }
      paint(); return;
    }
    if (b.id === "staffRefresh") { flash = ""; return load(); }
    if (b.dataset && b.dataset.period && ["today","week","month"].includes(b.dataset.period)) { salesPeriod = b.dataset.period; if (!sales[salesPeriod]) { delete sales[salesPeriod]; return loadSales(salesPeriod); } return paint(); }
    if (b.id === "staffNewAlertOpen") { activeView = "queue"; try { history.replaceState(null, "", "#queue"); } catch {} paint(); return; }
    if (b.id === "staffSignOutApp") { signOut(); return; }
    if (b.id === "staffTestSoundApp") { if (sound === "on") beep(); else await enableSound(); return paint(); }
    if ((b.id === "staffPrinter" || b.id === "staffSettingsPrinter") && root.AzalPrintBridge && typeof root.AzalPrintBridge.openPrinterSettings === "function") { root.AzalPrintBridge.openPrinterSettings(); return; }
    // 0046: Reprint asks once (one sheet, numbered), then prints on the kitchen tablet; "Yes, it printed" closes a
    // ticket the printer could not confirm. Neither touches the order.
    if (b.dataset && b.dataset.reprint && !busyId) { reprintId = b.dataset.reprint; flash = ""; paint(); box.querySelector("#staffReprintGo")?.focus(); return; }
    if (b.id === "staffReprintCancel") { const id = reprintId; reprintId = null; paint(); box.querySelector('[data-reprint="' + id + '"]')?.focus(); return; }
    if (b.id === "staffReprintGo" && !busyId) {
      busyId = "reprint"; flash = ""; paint();
      try { await st.reprint(b.dataset.id); reprintId = null; }
      catch (err) { flash = L("e_" + err.code) !== "e_" + err.code ? L("e_" + err.code) : L("e_error"); reprintId = null; }
      busyId = null; return load(true);
    }
    if (b.classList.contains("staff-print-yes") && !busyId) {
      busyId = "print"; flash = ""; paint();
      try { await st.printConfirm(Number(b.dataset.job)); }
      catch (err) { flash = L("e_" + err.code) !== "e_" + err.code ? L("e_" + err.code) : L("e_error"); }
      busyId = null; return load(true);
    }
    if (b.id === "staffSound") { if (sound !== "on") await enableSound(); else beep(); return paint(); }
    if (b.id === "staffSoundFix") { await enableSound(); return paint(); }
    if (b.id === "staffBannerPause") { pauseOpen = true; pauseReasonKey = ""; paint(); box.querySelector(".staff-sheet .staff-pause")?.focus(); return; }
    if (b.id === "staffTestSound") { if (sound === "on") beep(); else await enableSound(); return paint(); }
    if (b.id === "staffWake") {
      if (wake === "on") { wake = "off"; releaseAwake(); try { root.sessionStorage.setItem("azal-kitchen-wake-off", "1"); } catch {} return paint(); }
      try { root.sessionStorage.removeItem("azal-kitchen-wake-off"); } catch {}
      wake = "pending"; return keepAwake(true);
    }
    if (b.classList.contains("staff-partial-link") && !busyId) { partialId = b.dataset.id; partialPick.clear(); rejectId = null; flash = ""; return paint(); }
    if (b.classList.contains("staff-pick-item")) { const id = b.dataset.item; if (partialPick.has(id)) partialPick.delete(id); else partialPick.add(id); return paint(); }
    if (b.classList.contains("staff-partial-back")) { partialId = null; partialPick.clear(); return paint(); }
    if (b.classList.contains("staff-partial-send") && !busyId) {
      busyId = b.dataset.id; flash = ""; paint();
      try { await st.proposeRemoval(b.dataset.id, [...partialPick], prepFor[b.dataset.id] || 20); partialId = null; partialPick.clear(); }
      catch (err) { flash = L("e_" + err.code) !== "e_" + err.code ? L("e_" + err.code) : L("e_error"); }
      busyId = null; return load();
    }
    if (b.id === "staffPauseOpen") { pauseOpen = true; pauseReasonKey = ""; paint(); box.querySelector(".staff-sheet .staff-pause")?.focus(); return; }
    if (b.id === "staffPauseCancel") { pauseOpen = false; paint(); box.querySelector("#staffPauseOpen")?.focus(); return; }
    if (b.classList.contains("staff-reason")) { pauseReasonKey = pauseReasonKey === b.dataset.reason ? "" : b.dataset.reason; return paint(); }
    if (b.classList.contains("staff-pause") && !busyId) {
      const v = b.dataset.pause, minutes = v === "day" ? minutesToTorontoMidnight() : Number(v);
      busyId = "pause"; flash = ""; paint();
      const reason = minutes && pauseReasonKey ? L(pauseReasonKey) : null;
      try { const res = await st.pause(minutes, reason); pausedUntil = res && res.orders_paused_until || null; pausedReason = pausedUntil ? (res.orders_paused_reason || "") : ""; pausedAt = null; pausedBy = ""; pauseOpen = false; }
      catch (err) { flash = L("e_" + err.code) !== "e_" + err.code ? L("e_" + err.code) : L("e_error"); }
      busyId = null; paint(); return load(true);
    }
    if (b.classList.contains("staff-reject") && !busyId) { rejectId = b.dataset.id; rejectReason = ""; flash = ""; paint(); box.querySelector(".staff-reject-form textarea").focus(); return; }
    if (b.classList.contains("staff-reject-cancel") && !busyId) { rejectId = null; rejectReason = ""; flash = ""; return paint(); }
    if (b.classList.contains("staff-act") && !busyId) {
      busyId = b.dataset.id; flash = ""; paint();
      try {
        await st.act(b.dataset.id, b.dataset.action);
        // The promise the guest sees. A server without 0027 has no ready_by: the accept already stands.
        if (b.dataset.action === "accept") { try { await st.setReadyBy(b.dataset.id, prepFor[b.dataset.id] || 20); } catch {} }
      }
      catch (err) { flash = L("e_" + err.code) !== "e_" + err.code ? L("e_" + err.code) : L("e_error"); }
      busyId = null; await load();
    }
  });
  box.addEventListener("change", (e) => { if (e.target.classList && e.target.classList.contains("staff-prep-select")) { prepFor[e.target.dataset.id] = Number(e.target.value); const btn = box.querySelector('.staff-act[data-id="' + e.target.dataset.id + '"][data-action="accept"]'); if (btn && !busyId) btn.textContent = L("acceptIn", { min: prepFor[e.target.dataset.id] }); } });
  box.addEventListener("keydown", (e) => { if (e.key === "Escape" && reprintId) { reprintId = null; paint(); return; } if (e.key === "Escape" && pauseOpen) { pauseOpen = false; paint(); box.querySelector("#staffPauseOpen")?.focus(); } });
  box.addEventListener("input", (e) => { if (e.target.name === "reason") rejectReason = e.target.value; });
  box.addEventListener("submit", async (e) => {
    if (!e.target.classList.contains("staff-reject-form")) return;
    e.preventDefault();
    if (busyId) return;
    if (!rejectReason.trim()) { flash = L("e_reason_required"); paint(); box.querySelector(".staff-reject-form textarea").focus(); return; }
    const id = e.target.dataset.id;
    busyId = id; flash = ""; paint();
    try { await st.act(id, "reject", rejectReason); rejectId = null; rejectReason = ""; }
    catch (err) { flash = L("e_" + err.code) !== "e_" + err.code ? L("e_" + err.code) : L("e_error"); }
    busyId = null; await load();
  });
  function routeFromHash() {
    const view = location.hash.slice(1).split("/")[0];
    if (["queue","bookings","history","scheduled","settings"].includes(view)) activeView = view;
    paint();
    if (activeView === "history" && state === "ready") loadHistory();
  }
  root.addEventListener("hashchange", routeFromHash);
  root.addEventListener("popstate", routeFromHash);
  if (["queue","bookings","history","scheduled","settings"].includes(location.hash.slice(1))) activeView = location.hash.slice(1);
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  load();
  // Audit 2026-12-01: a new order must reach the kitchen whichever screen is open (Queue, Scheduled or History) and
  // while the tablet's screen is dimmed or the tab is behind another one. The refresh used to stop in both cases, so
  // the alarm kept ringing for stale rows only and a new order stayed unseen until someone came back to the Queue.
  // An open Pause sheet is not repainted under the staff member's finger (and keeps its focus for Escape).
  const refreshDue = () => !busyId && !rejectId && !pauseOpen && !reprintId && state === "ready";
  if (st.enabled) timer = setInterval(() => { if (refreshDue()) load(true); }, 20000);
  // 0046: while a ticket is on its way, the print lines follow it every 5 s (the board only, not the whole queue).
  if (st.enabled) setInterval(async () => {
    if (!refreshDue() || !printBoard || !printBoard.stations.length) return;
    if (!(printBoard.jobs || []).some(j => j.state === "queued" || j.state === "claimed" || j.state === "sent")) return;
    const my = gen; let b = null; try { b = await st.printBoard(); } catch { return; }
    if (my !== gen || signingOut || !b || !refreshDue()) return;
    printBoard = b; paint();
  }, 5000);
  // Back in front: refresh at once instead of waiting for the next 20 s tick, and keep the screen awake again.
  if (st.enabled) document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (refreshDue()) load(true); if (wake === "on" || wake === "pending") { if (wake === "on" && !wakeLock) wake = "pending"; keepAwake(); } } });
  // Timers move every 30 s; the alarm checks every second (it decides itself how often to sound).
  if (st.enabled) { setInterval(() => { if (!busyId && !rejectId && !pauseOpen && !reprintId && state === "ready" && activeView === "queue") paint(); }, 30000); setInterval(alarmTick, 1000); setInterval(agoTick, 1000); }
  root.AZAL_STAFF_TEST = { alarmTick, get soundOn() { return sound === "on"; }, get sound() { return sound; }, get wake() { return wake; }, beepCount: () => beeps };
})(typeof window !== "undefined" ? window : globalThis);
