// AZAL transactional email templates (Claude, 2026-12-01). One shell, one voice, English only.
// Pure functions: data in, { subject, html, text } out. No network, no secrets, no clock (pass `now`
// nowhere: every time shown comes from the data). Imported by the email-sender Edge Function (Deno)
// and by tests/email-templates.test.mjs (Node).
//
// Rules this file keeps:
//   * Every value from the database is escaped before it enters HTML; nothing is trusted.
//   * Every email carries AZAL and, for an order, the six-digit order code in the subject and body.
//   * Prices are CAD in en-CA format, times are Toronto time, each wrapped in <bdi> so a guest's name
//     in another script can never reorder them.
//   * Table layout with inline styles: Gmail, Outlook and Apple Mail render it the same way.
//   * A plain-text part mirrors every HTML email.

export const DEFAULT_SITE_URL = "https://aalshalfi.github.io/azal-restaurant/";
export const RESTAURANT_INBOX = "order@azalrestaurant.com";

const C = { brown: "#42220E", gold: "#CD8E2D", clay: "#914820", cream: "#F8F1E7", card: "#FFFDF9",
  line: "#EADFCE", muted: "#6F5A4A", green: "#2D6A3E", greenSoft: "#E3EEE5", amberSoft: "#FDF0D5", redSoft: "#F6DCD9" };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

export const escapeHtml = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const oneLine = (v, max = 120) => String(v == null ? "" : v).replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
const cents = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
export const money = (v) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents(v) / 100);
const valid = (v) => v != null && v !== "" && Number.isFinite(new Date(v).getTime());
export const timeOf = (v) => valid(v) ? new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Toronto" }).format(new Date(v)).replace(/\s?a\.m\./i, " AM").replace(/\s?p\.m\./i, " PM") : "";
export const dayOf = (v) => valid(v) ? new Intl.DateTimeFormat("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: "America/Toronto" }).format(new Date(v)) : "";
const sameTorontoDay = (a, b) => valid(a) && valid(b) && dayOf(a) === dayOf(b);
const code6 = (v) => { const s = String(v == null ? "" : v).replace(/\D/g, ""); return s.length === 6 ? s : ""; };
const siteBase = (v) => { const raw = String(v || DEFAULT_SITE_URL); return raw.endsWith("/") ? raw : raw + "/"; };
const link = (path, site) => {
  const raw = String(path || "");
  // Only plain site-relative paths: no scheme, no "//host", no backslashes (browsers read "\\" as "/").
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || /^[\\/]{2}/.test(raw) || raw.includes("\\")) return siteBase(site);
  const p = raw.replace(/^\/+/, "");
  return new URL(p, siteBase(site)).href;
};
const bdi = (s) => "<bdi>" + s + "</bdi>";

// ---------- building blocks (HTML) ----------
const eyebrow = (t) => `<div style="font-size:13px;letter-spacing:1.5px;text-transform:uppercase;color:${C.muted};font-weight:600;margin:0 0 10px">${t}</div>`;
const headline = (t) => `<h1 style="margin:0 0 8px;font-size:26px;line-height:1.2;color:${C.brown};font-weight:800">${t}</h1>`;
const sub = (t) => t ? `<p style="margin:0 0 22px;font-size:16px;line-height:1.5;color:${C.muted}">${t}</p>` : "";
const box = (inner, opts = {}) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 14px;border-collapse:separate"><tr><td style="padding:${opts.pad || "18px 20px"};background:${opts.bg || "#FFFFFF"};border:1px solid ${opts.border || C.line};border-radius:14px;${opts.align ? "text-align:" + opts.align + ";" : ""}">${inner}</td></tr></table>`;
const timeRow = (label, value) => box(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="font-size:15px;color:${C.muted};vertical-align:middle">${label}</td><td align="right" style="font-size:28px;font-weight:800;color:${C.brown};white-space:nowrap;vertical-align:middle">${bdi(value)}</td></tr></table>`);
const codeBox = (code, note) => box(`<div style="font-size:12px;letter-spacing:2px;color:${C.muted};font-weight:700">PICKUP CODE</div><div style="font-size:44px;line-height:1.15;letter-spacing:8px;font-weight:800;color:${C.brown};margin:6px 0 4px">${bdi(code)}</div>${note ? `<div style="font-size:13px;color:${C.muted}">${note}</div>` : ""}`, { align: "center", pad: "20px 16px" });
const readyCode = (code, line) => box(`<div style="font-size:13px;letter-spacing:2px;color:#D9EBDD;font-weight:700">SHOW THIS AT THE COUNTER</div><div style="font-size:52px;line-height:1.1;letter-spacing:8px;font-weight:800;color:#FFFFFF;margin:8px 0 6px">${bdi(code)}</div><div style="font-size:13px;letter-spacing:1px;color:#D9EBDD;font-weight:700">${line}</div>`, { align: "center", bg: C.green, border: C.green, pad: "24px 16px" });
const button = (href, label) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:6px 0 22px"><tr><td align="center" style="border-radius:10px;background:${C.clay}"><a href="${escapeHtml(href)}" style="display:block;padding:15px 18px;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px">${label}</a></td></tr></table>`;
const note = (t, bg) => box(`<div style="font-size:14px;line-height:1.5;color:${C.brown}">${t}</div>`, { bg: bg || C.cream, border: bg || C.cream });

function summary(o, opts = {}) {
  const items = Array.isArray(o.items) ? o.items : [];
  const row = (l, r, st = "") => `<tr><td style="padding:7px 0;font-size:14px;color:${C.brown};${st}">${l}</td><td align="right" style="padding:7px 0;font-size:14px;color:${C.brown};white-space:nowrap;${st}">${bdi(r)}</td></tr>`;
  const lines = items.map((it) => {
    const qty = Math.max(1, cents(it.quantity) || 1);
    const opt = (Array.isArray(it.options) ? it.options : []).map((x) => oneLine(x, 60)).filter(Boolean);
    const gone = it.missing ? "text-decoration:line-through;color:#9C8A7A;" : "";
    return `<tr><td style="padding:8px 0;font-size:14px;color:${C.brown};border-bottom:1px dashed ${C.line};${gone}">${qty}× ${escapeHtml(oneLine(it.name, 80))}${opt.length ? `<div style="font-size:12px;color:${C.muted};margin-top:2px">${escapeHtml(opt.join(" · "))}</div>` : ""}</td><td align="right" style="padding:8px 0;font-size:14px;color:${C.brown};white-space:nowrap;vertical-align:top;border-bottom:1px dashed ${C.line};${gone}">${bdi(money(it.line_total_cents))}</td></tr>`;
  }).join("");
  const totals = [
    cents(o.discount_cents) > 0 ? row("Discount", "−" + money(o.discount_cents)) : "",
    row("HST", money(o.tax_cents)),
    cents(o.tip_cents) > 0 ? row("Tip for the kitchen", money(o.tip_cents)) : "",
    row(`<strong>${opts.totalLabel || "Total paid"}</strong>`, money(o.total_cents), "font-weight:800;font-size:16px;padding-top:10px"),
  ].join("");
  return box(`<div style="font-size:16px;font-weight:800;color:${C.brown};margin:0 0 6px">Your order</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${lines}${totals}</table>`);
}

function shell({ preheader, body, site, audience = "guest" }) {
  const logo = link("assets/email/azal-logo-email.png", site);
  const foot = audience === "staff"
    ? `Automatic alert for AZAL staff. The kitchen screen is the source of truth.`
    : `AZAL · Ottawa<br>Questions about this order? Reply to this email.<br><span style="color:#9C8A7A">You received this because you ordered or booked with AZAL.</span>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>AZAL</title></head>`
    + `<body style="margin:0;padding:0;background:${C.cream};font-family:${FONT};-webkit-text-size-adjust:100%">`
    + `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader || "")}</div>`
    + `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${C.cream}"><tr><td align="center" style="padding:20px 12px 28px">`
    + `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px">`
    + `<tr><td align="center" style="padding:6px 0 18px"><img src="${escapeHtml(logo)}" width="64" height="69" alt="AZAL" style="display:block;width:64px;height:auto;border:0"></td></tr>`
    + `<tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:18px;padding:26px 22px 8px">${body}</td></tr>`
    + `<tr><td align="center" style="padding:18px 10px 0;font-size:12px;line-height:1.6;color:${C.muted}">${foot}</td></tr>`
    + `</table></td></tr></table></body></html>`;
}

// ---------- the emails ----------
function orderHead(o) {
  const code = code6(o.order_code);
  if (!code) throw new TypeError("order_code_required");
  return { code, branch: escapeHtml(oneLine(o.branch_name || "Ottawa", 40)) };
}
const itemName = (it) => oneLine((it && (it.name || it.name_en || it.name_fr)) || "Item", 80);
const trackHref = (o, site) => link(o.track_path || "order.html", site);

const TEMPLATES = {
  // 1. Customer: paid, sent to the kitchen.
  ORDER_CONFIRMED(o, site) {
    const { code, branch } = orderHead(o);
    const t = timeOf(o.pickup_at);
    const later = !o.asap && valid(o.pickup_at) && valid(o.placed_at) && !sameTorontoDay(o.pickup_at, o.placed_at);
    const when = later ? dayOf(o.pickup_at) + ", " + t : t;
    const body = eyebrow(`Order ${bdi(code)} · ${branch}`) + headline("Thank you. Your order is in.")
      + sub(o.asap ? "The kitchen usually accepts within a few minutes. We’ll email you when they do." : "We’ll have it ready for the time you chose.")
      + (t ? timeRow(o.asap ? "Ready at about" : "Pickup", escapeHtml(when)) : "")
      + codeBox(code, "Show it at the counter")
      + button(trackHref(o, site), "Track your order") + summary(o);
    return { subject: `AZAL order ${code}: we’ve got it`, preheader: `Pickup code ${code}. Track it live from this email.`, body,
      text: [`AZAL · Order ${code}`, "Thank you. Your order is in.", t ? `${o.asap ? "Ready at about" : "Pickup"}: ${when}` : "", `Pickup code: ${code}`, `Track your order: ${trackHref(o, site)}`, "", ...textSummary(o)] };
  },
  // 2. Customer: kitchen accepted, promised time.
  ORDER_ACCEPTED(o, site) {
    const { code, branch } = orderHead(o);
    const t = timeOf(o.ready_by);
    // A scheduled order shows its own slot, with the day when it is not the day it was placed.
    const sched = o.scheduled === true;
    const when = sched && valid(o.placed_at) && !sameTorontoDay(o.ready_by, o.placed_at) ? dayOf(o.ready_by) + ", " + t : t;
    const label = sched ? "Pickup" : "Ready by";
    const body = eyebrow(`Order ${bdi(code)} · ${branch}`) + headline(sched ? "The kitchen accepted your order." : "The kitchen is preparing your order.")
      + sub(sched ? "It will be ready for the time you chose." : "Your order is accepted and on the stove.")
      + (t ? timeRow(label, escapeHtml(when)) : "")
      + codeBox(code, "") + button(trackHref(o, site), "Track your order");
    const subj = t ? (sched ? `pickup ${when}` : `ready by ${t}`) : "accepted";
    return { subject: `AZAL order ${code}: ${subj}`, preheader: `The kitchen accepted your order.${t ? " " + label + " " + when + "." : ""}`, body,
      text: [`AZAL · Order ${code}`, sched ? "The kitchen accepted your order." : "The kitchen is preparing your order.", t ? `${label}: ${when}` : "", `Pickup code: ${code}`, `Track your order: ${trackHref(o, site)}`] };
  },
  // 3. Customer: ready at the counter.
  ORDER_READY(o, site) {
    const { code, branch } = orderHead(o);
    const n = (Array.isArray(o.items) ? o.items : []).reduce((s, it) => s + Math.max(1, cents(it.quantity) || 1), 0);
    const line = `${n} ITEM${n === 1 ? "" : "S"} · ${money(o.total_cents)} PAID`;
    const body = eyebrow(`Order ${bdi(code)} · ${branch}`) + headline("Ready for pickup.")
      + sub("Come to the counter and show this code. Nothing else to do.") + readyCode(code, line)
      + button(trackHref(o, site), "Open your order");
    return { subject: `AZAL order ${code} is ready`, preheader: `Show code ${code} at the counter.`, body,
      text: [`AZAL · Order ${code}`, "Ready for pickup.", `Show this code at the counter: ${code}`, line, `Your order: ${trackHref(o, site)}`] };
  },
  // 4. Customer: part of the order is unavailable; they decide within 10 minutes.
  REMOVAL_PROPOSED(o, site) {
    const { code, branch } = orderHead(o);
    const missing = (Array.isArray(o.items) ? o.items : []).filter((it) => it.missing !== false);
    const by = timeOf(o.deadline);
    const n = missing.length;
    const hasTotal = o.new_total_cents !== null && o.new_total_cents !== undefined && o.new_total_cents !== "" && Number.isFinite(Number(o.new_total_cents));
    const list = missing.map((it) => `<div style="font-size:15px;color:${C.brown};padding:3px 0"><span style="text-decoration:line-through;color:#9C8A7A">${Math.max(1, cents(it.quantity) || 1)}× ${escapeHtml(itemName(it))}</span></div>`).join("");
    const deal = box(`<div style="font-size:12px;letter-spacing:1.5px;color:#8A5A12;font-weight:700;margin-bottom:6px">NOT AVAILABLE TODAY</div>${list}`
      + `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:12px;border-top:1px solid ${C.line}"><tr><td style="padding:10px 0 4px;font-size:14px;color:${C.muted}">If you continue, we refund</td><td align="right" style="padding:10px 0 4px;font-size:16px;font-weight:800;color:${C.green}">${bdi(money(o.refund_cents))}</td></tr>`
      + (hasTotal ? `<tr><td style="padding:4px 0;font-size:14px;color:${C.muted}">New total</td><td align="right" style="padding:4px 0;font-size:16px;font-weight:800;color:${C.brown}">${bdi(money(o.new_total_cents))}</td></tr>` : "") + `</table>`, { bg: C.amberSoft, border: "#F1DDB4" });
    const body = eyebrow(`Order ${bdi(code)} · ${branch}`) + headline(n === 1 ? "One item isn’t available." : `${n} items aren’t available.`)
      + sub(`The rest of your order is fine. Please choose${by ? " by <strong style=\"color:" + C.brown + "\">" + bdi(escapeHtml(by)) + "</strong>" : ""}: continue without ${n === 1 ? "it" : "them"}, or cancel for a full refund.`)
      + deal + button(link(o.order_path || o.track_path, site), "Choose on your order page")
      + note(`No answer${by ? " by " + bdi(escapeHtml(by)) : " within 10 minutes"}? We cancel the whole order and refund it in full.`);
    return { subject: `AZAL order ${code}: please choose${by ? " by " + by : ""}`, preheader: `Part of your order is unavailable. You have 10 minutes to choose.`, body,
      text: [`AZAL · Order ${code}`, n === 1 ? "One item isn’t available." : `${n} items aren’t available.`, ...missing.map((it) => `- ${Math.max(1, cents(it.quantity) || 1)}x ${itemName(it)}`),
        `If you continue, we refund ${money(o.refund_cents)}.` + (hasTotal ? ` New total ${money(o.new_total_cents)}.` : ""), `Choose${by ? " by " + by : ""}: ${link(o.order_path || o.track_path, site)}`,
        `No answer${by ? " by " + by : " within 10 minutes"}? We cancel the whole order and refund it in full.`] };
  },
  // 5. Customer: cancelled and refunded.
  ORDER_CANCELLED(o, site) {
    const { code, branch } = orderHead(o);
    const refund = cents(o.refund_cents);
    const reason = oneLine(o.reason, 200);
    const body = eyebrow(`Order ${bdi(code)} · ${branch}`) + headline("Your order was cancelled.")
      + sub(reason ? escapeHtml(reason) : "We’re sorry we couldn’t make it this time.")
      + (refund > 0 ? box(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="font-size:15px;color:${C.brown};font-weight:700">Refunded to your card</td><td align="right" style="font-size:26px;font-weight:800;color:${C.green};white-space:nowrap">${bdi(money(refund))}</td></tr></table><div style="font-size:13px;color:${C.muted};margin-top:6px">Your bank usually shows it within 5–10 business days.</div>`, { bg: C.greenSoft, border: "#CFE2D3" }) : "")
      + button(trackHref(o, site), "View your order");
    return { subject: `AZAL order ${code} was cancelled${refund > 0 ? " and refunded" : ""}`, preheader: refund > 0 ? `${money(refund)} is on its way back to your card.` : "Your order was cancelled.", body,
      text: [`AZAL · Order ${code}`, "Your order was cancelled.", reason, refund > 0 ? `Refunded to your card: ${money(refund)}. Your bank usually shows it within 5–10 business days.` : "", `Your order: ${trackHref(o, site)}`] };
  },
  // 6. Restaurant: a new paid order.
  NEW_ORDER(o, site) {
    const { code, branch } = orderHead(o);
    const t = timeOf(o.pickup_at);
    const badge = o.asap ? `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${C.gold};color:${C.brown};font-size:12px;font-weight:800;letter-spacing:1px">ASAP</span>`
      : `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#DFE9F5;color:#24507A;font-size:12px;font-weight:800;letter-spacing:1px">SCHEDULED</span>`;
    const who = [oneLine(o.customer_name, 60), oneLine(o.customer_phone, 20)].filter(Boolean).map(escapeHtml).join(" · ");
    const cnote = oneLine(o.customer_note, 280);
    const body = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 16px"><tr><td style="background:${C.brown};border-radius:14px;padding:18px 20px"><div style="font-size:12px;letter-spacing:2px;color:#E7BD72;font-weight:700">NEW ORDER · ${branch}</div><div style="font-size:40px;letter-spacing:5px;font-weight:800;color:#FFFFFF;margin:6px 0 8px">${bdi(code)}</div>${badge}</td></tr></table>`
      + (t ? timeRow(o.asap ? "Ready at about" : "Pickup at", escapeHtml(t)) : "")
      + (who ? box(`<div style="font-size:13px;color:${C.muted}">Customer</div><div style="font-size:16px;font-weight:700;color:${C.brown};margin-top:2px">${bdi(who)}</div>`) : "")
      + (cnote ? note(`<strong>Note:</strong> ${escapeHtml(cnote)}`, C.amberSoft) : "")
      + summary(o) + button(link("staff.html", site), "Open the kitchen screen");
    return { subject: `New order ${code}${o.asap ? " · ASAP" : t ? " · pickup " + t : ""}`, preheader: `${(o.items || []).length} line(s), ${money(o.total_cents)} paid.`, body, audience: "staff",
      text: [`NEW ORDER ${code} · ${o.asap ? "ASAP" : "SCHEDULED"}`, t ? `${o.asap ? "Ready at about" : "Pickup at"}: ${t}` : "", who ? `Customer: ${who.replace(/&amp;/g, "&")}` : "", cnote ? `Note: ${cnote}` : "", "", ...textSummary(o), `Kitchen screen: ${link("staff.html", site)}`] };
  },
  // 7–10. Reservations.
  RESERVATION_CONFIRMED: (r, site) => reservation(r, site, "confirmed"),
  RESERVATION_REMINDER: (r, site) => reservation(r, site, "reminder"),
  RESERVATION_CANCELLED: (r, site) => reservation(r, site, "cancelled"),
  RESERVATION_NOTICE: (r, site) => reservation(r, site, "notice"),
};

function reservation(r, site, kind) {
  const rcode = String(r.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  if (!rcode) throw new TypeError("reservation_code_required");
  const day = dayOf(r.starts_at), t = timeOf(r.starts_at);
  const party = Math.max(1, cents(r.party_size) || 1);
  const branch = escapeHtml(oneLine(r.branch_name || "Ottawa", 40));
  const name = escapeHtml(oneLine(r.guest_name, 60));
  const facts = box(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0">`
    + `<tr><td style="padding:6px 0;font-size:14px;color:${C.muted}">Date</td><td align="right" style="padding:6px 0;font-size:16px;font-weight:700;color:${C.brown}">${bdi(escapeHtml(day))}</td></tr>`
    + `<tr><td style="padding:6px 0;font-size:14px;color:${C.muted}">Time</td><td align="right" style="padding:6px 0;font-size:22px;font-weight:800;color:${C.brown}">${bdi(escapeHtml(t))}</td></tr>`
    + `<tr><td style="padding:6px 0;font-size:14px;color:${C.muted}">Guests</td><td align="right" style="padding:6px 0;font-size:16px;font-weight:700;color:${C.brown}">${party}</td></tr>`
    + `<tr><td style="padding:10px 0 4px;font-size:14px;color:${C.muted};border-top:1px solid ${C.line}">Booking code</td><td align="right" style="padding:10px 0 4px;font-size:18px;letter-spacing:3px;font-weight:800;color:${C.brown};border-top:1px solid ${C.line}">${bdi(rcode)}</td></tr></table>`,
    kind === "cancelled" ? { bg: "#FBF7F2" } : {});
  const manage = link("reserve.html#reserveCancel", site);
  const v = {
    confirmed: { h: "Your table is booked.", s: `${name ? name + ", we" : "We"}’re looking forward to having you.`, subj: `AZAL table for ${party} · ${day}, ${t}`, btn: "Manage your booking",
      after: note("Need to cancel? Use your booking code and this email on our booking page.") },
    reminder: { h: `See you ${sameTorontoDay(r.starts_at, r.now) ? "today" : "on " + escapeHtml(day)} at ${bdi(escapeHtml(t))}.`, s: "A quick reminder of your table at AZAL.", subj: `Reminder: your AZAL table at ${t}`, btn: "Can’t make it? Cancel here", after: "" },
    cancelled: { h: "Your booking is cancelled.", s: "The table is free for someone else. We hope to see you another time.", subj: `AZAL booking ${rcode} cancelled`, btn: "Book another table", after: "" },
    notice: { h: `New booking: ${party} guest${party === 1 ? "" : "s"}.`, s: [name, escapeHtml(oneLine(r.guest_phone, 20))].filter(Boolean).join(" · "), subj: `New booking ${rcode}: ${party} · ${day}, ${t}`, btn: "", after: "" },
  }[kind];
  const body = eyebrow(`Booking · ${branch}`) + headline(v.h) + sub(v.s) + facts
    + (v.btn ? button(kind === "cancelled" ? link("reserve.html", site) : manage, v.btn) : "") + v.after;
  return { subject: v.subj, preheader: `${day}, ${t} · ${party} guest${party === 1 ? "" : "s"} · code ${rcode}`, body, audience: kind === "notice" ? "staff" : "guest",
    text: [`AZAL · ${v.h.replace(/<[^>]+>/g, "")}`, `Date: ${day}`, `Time: ${t}`, `Guests: ${party}`, `Booking code: ${rcode}`, v.btn ? `${v.btn}: ${kind === "cancelled" ? link("reserve.html", site) : manage}` : ""] };
}

function textSummary(o) {
  const items = Array.isArray(o.items) ? o.items : [];
  return [...items.map((it) => `${Math.max(1, cents(it.quantity) || 1)}x ${oneLine(it.name, 80)}${(it.options || []).length ? " (" + it.options.map((x) => oneLine(x, 60)).join(", ") + ")" : ""}  ${money(it.line_total_cents)}`),
    cents(o.discount_cents) > 0 ? `Discount: -${money(o.discount_cents)}` : "", `HST: ${money(o.tax_cents)}`,
    cents(o.tip_cents) > 0 ? `Tip: ${money(o.tip_cents)}` : "", `Total paid: ${money(o.total_cents)}`];
}

export const EMAIL_TYPES = Object.freeze(Object.keys(TEMPLATES));

export function renderEmail(type, data, { siteUrl } = {}) {
  const fn = TEMPLATES[type];
  if (!fn) throw new TypeError("unknown_email_type");
  if (!data || typeof data !== "object") throw new TypeError("invalid_payload");
  const m = fn(data, siteUrl);
  return {
    subject: oneLine(m.subject, 160),
    html: shell({ preheader: m.preheader, body: m.body, site: siteUrl, audience: m.audience }),
    text: m.text.filter((l) => l !== "" && l != null).join("\n") + "\n\n— AZAL",
  };
}
