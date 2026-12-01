# Admin / Kitchen live inspection — 2026-12-01 ~17:49 EST (published site, admin session, read-only)

## Kitchen (staff.html), window 1919×998
- Tabs: Queue · Scheduled 0 · History. Queue empty ("All caught up / New orders appear here with a chime."); Scheduled empty.
- Kitchen currently PAUSED: banner "Paused until 12:00 a.m." + "Equipment · 371 min left" + Resume button. Sound off ("Turn on sound" button present).
- History: 7 orders today (2 HANDED OVER, 5 CANCELLED). Cards show code, status, time, item names+quantities ONLY — no totals, no timers, and NO item options (order 754432 shows "1× Chicken Mandi" although the order carried Half + Sliced Almonds per the #18 live walk).
- History layout: left "Today's summary" panel + single column of cards. The summary panel is EMPTY with internal wording: "Today's summary is not available yet. It will appear after the reporting gate is completed."
- Not a multi-column board at desktop width; orders stack one per row.

## Admin (admin.html), window 1919×998
- Sidebar (verbatim): Today, Orders, Bookings, Menu, Customers, Reports, More. Sidebar ≈210px wide at 1919px viewport.
- Orders → History is a TABLE (39 of 39). Totals are CORRECT and non-zero ($36.50 for 722304, $33.50 for 754432) — the old $0.00 list defect does not reproduce in this table.
- Reports (Daily, 2026-12-01): Orders 7 · Collected orders 2 · Gross $70.00 · Refunds $70.00 · Net $0.00 · Subtotal $61.95 · Discount $0.00 · HST $8.05. Math verified: 61.95 × 13% = 8.05 ✓; 36.50 + 33.50 = 70.00 ✓.
- CONTRADICTION: Admin "Today" header says "7 orders today · 0 picked up" and status counts "Picked up 0", while History + Reports both show 2 picked-up/collected orders (both later refunded). Today appears to exclude refunded orders from its picked-up count.
- Terminology mismatch: kitchen says "HANDED OVER", admin says "Picked up" for the same state.
- Visual defect: in Orders History, PLACED and READY BY columns overlap/collide on Nov 30 rows at desktop width.
- Today also reports: "2 unpaid checkout(s) today never reached kitchen."
- Collected sales today $0.00 is net-of-refunds (consistent with Reports net $0.00) but reads as "no sales" next to "7 orders today".
