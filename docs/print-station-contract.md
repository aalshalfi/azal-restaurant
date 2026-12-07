# Kitchen print station contract (PRINT-APP-1, server side S1, migration 0046)

This is what the Android kitchen app (step S2) must do with the server. It signs in with the kitchen account's own
session. It holds no service key. Every call is a Supabase RPC that checks the kitchen role for the branch.

## 1. Register once
`azal_print_station_register(p_branch, p_name)` returns `{station_id}`. Calling it again with the same name returns
the same id. The app keeps the id on the device.

## 2. Heartbeat every 5 seconds
`azal_print_heartbeat(p_station, p_status, p_printer)`. `p_status` is one of `ready`, `offline`, `paper_out`,
`cover_open`, `error` or `unknown`. `p_printer` is a short label such as "Star TSP143IIIBI".
It returns `{new_orders, jobs_waiting, server_time}`.
- **New-order sound (owner, 2026-12-06 21:56):** while `new_orders > 0`, the app's foreground service plays the
  two-tone alert every 4 to 5 seconds on the alarm stream. The web page does not need to be loaded for this. It stops
  when `new_orders` is 0.
- **Screen never sleeps:** this is the app's own keep-screen-on flag and needs nothing from the server.
- The kitchen page shows a station as offline once it has not reported for 45 seconds.

## 3. Print loop, one ticket at a time
1. `azal_print_claim(p_station)` returns `null` or `{job_id, kind, reprint_no, requested_at, ticket}`. The claim
   carries a 30-second lease.
2. If the printer is not reachable, call `azal_print_report(job, station, 'failed_before_send', '<reason>')`. Nothing
   came out, so the job goes back to the front of the line.
3. Immediately before sending bytes, call `azal_print_report(job, station, 'sending')`. If this call is refused
   (`not_holder`, because the lease ran out and the job was handed back), **do not print**. After this call the
   server never re-queues the job by itself.
4. If the printer confirms, call `'printed'`. If the link dropped or the result is unknown, call `'unconfirmed'`. The
   kitchen then answers "Did it come out? Yes / Reprint" on the screen.
5. If the app goes silent after step 3, the job becomes `unconfirmed` after 60 seconds. If it goes silent before step
   3, the job is re-queued after 30 seconds.

`kind = 'reprint'` tickets carry the stamp `*** REPRINT n · time ***` at the top. The `ticket` payload is
printer-neutral: code, branch, placed, accepted and ready-by times, pickup slot or ASAP, items with options in EN, FR
and AR, the order note, money lines, the phone for pickup, and the points to be earned. No card details exist on the
server, so none are printed.

## What the server guarantees (tests/sql/print-jobs-behaviour.sql, run-suites race)
- One `order` ticket per order, created in the transaction that accepts it. A retried accept adds nothing.
- Two stations never hold the same ticket (`for update skip locked`).
- A ticket whose bytes may have gone out is never printed again automatically.
- A reprint is refused while another ticket for the same order is still on its way, so a double tap prints once.
- Tickets for orders that were cancelled or handed over before printing, and tickets older than 12 hours, are closed
  as `skipped`. Opening the app after a day off does not print a backlog.
- Print state never changes an order, a payment or points.
