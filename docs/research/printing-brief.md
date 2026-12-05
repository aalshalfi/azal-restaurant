# Kitchen auto-print: technical brief (research only)

Date: 2026-12-05. Scope: Request #41, "Owner directive — kitchen auto-print on acceptance" and the owner ruling of 2026-12-05 12:03 EST. No code, no app change. Nothing here is a decision; it is the evidence for Claude's final opinion under the standing gate.

## 0. The requirement, restated

- On **server-confirmed acceptance**, ONE all-in-one ticket (kitchen + customer receipt on a single sheet) prints automatically, once.
- A reprint is stamped **REPRINT**. A printer failure must **never block** the order flow; the card shows the failure and **Reprint** is the recovery.
- **Not locked to one printer model.** The site must accept more than one 80 mm thermal receipt printer type; **Bluetooth is preferred**. The Star Micronics **TSP100 futurePRNT** on site is the first printer, not the only one.
- Today the kitchen runs the AZAL web app (a static site plus Supabase) on a tablet. The tablet's OS (Android or iPad) is **not recorded anywhere in the repo** and decides a lot below (section 5).

## 1. How this was researched, and its limits

Primary sources are the vendors' own documentation (numbered list at the end). **My page-fetch tool could not open any external site in this session**, so every vendor fact below comes from vendor-page excerpts returned by search, not from reading the full documents. Facts that rest on a thin excerpt, or on a third-party page, are marked **(confirm)**. Section 6 turns the open ones into a site checklist. Nothing was tested on hardware.

## 2. Printer families (80 mm thermal receipt class)

| Family | 80 mm models relevant here | Bluetooth? | Notes |
|---|---|---|---|
| **Star Micronics TSP100 (futurePRNT)** | TSP143IIIU (USB), TSP143IIILAN, TSP143IIIW (Wi-Fi), **TSP143IIIBI / BI2 (Bluetooth)**; current generation **TSP100IV** (TSP143IV-UE, -UEWB, etc.) [1][2][3] | Only the **BI** variants (III) and the **UEWB** variant (IV). Each III unit has **one** interface, so a USB or LAN unit has no Bluetooth. | The III Bluetooth model is **Bluetooth 2.1 with iOS MFi** [2]: classic Bluetooth, not BLE. III models are listed as discontinued by one EU distributor; IV is current [3] (secondary source, confirm). |
| **Star mC-Print3** | MCP31L / MCP31LB / MCP31C / MCP31CB / MCP31CI / MCP31CBI [4][5] | "B" models | USB, Ethernet, optional Bluetooth, CloudPRNT; the CI/CBI models add CloudPRNT over MQTT [4]. Same class, newer design. |
| **Epson TM series** | TM-m30II (-H, -S, -NT, -SL), **TM-m30III**, TM-T88VII, TM-T20 line [6][7][8] | TM-m30II **Bluetooth model: Bluetooth 3.0 (EDR)** [7]; TM-m30III has Bluetooth, Ethernet, Wi-Fi, USB options [8]; TM-T88VII listed for Epson's relay app [9] | Classic Bluetooth again. Epson's network "ePOS-Print / Server Direct Print" features depend on the model and firmware [6][10]. |
| **Bixolon** | SRP-350III, SRP-350plusIII (optional Bluetooth / WLAN), SRP-380 [11][12] | Optional on plusIII [12] | Android, iOS SDKs; a Windows-only browser "Web Print SDK" [11]. |
| **Citizen Systems** | CT-S310II (80 mm, LAN + USB standard), CT-S751 and others [13] | Model-dependent **(confirm per model)** | Android and iOS SDKs [13]. |
| **Generic ESC/POS 80 mm** (Xprinter, Munbyn, HPRT, Rongta…) | many | Often classic SPP or BLE | No vendor documentation to rely on. Only reachable through ESC/POS bytes via a generic bridge (route 8). Not researched in depth, **not recommended as a supported tier**. |

Takeaway: **the Bluetooth models of the two main families (Star TSP143IIIBI, Epson TM-m30II/III BT) are classic Bluetooth, not BLE** [2][7]. This single fact drives the rest of the brief.

## 3. Routes from a web app on a tablet to the printer

Legend: **Silent** = prints with no dialog and no user tap. **Wrapper** = needs a native app (installed on the tablet) around or beside the web app.

### R1. Web Bluetooth (the browser talks to the printer itself)
- **Coverage:** only printers exposing Bluetooth **Low Energy** GATT. The confirmed Bluetooth models above (Star III BI, Epson m30II BT) are classic Bluetooth [2][7], so they are **not reachable**. Some generic BLE-only printers are.
- **Silent:** after the first pairing prompt, which needs a user gesture; reconnecting to a previously granted device uses `getDevices()`, whose persistent permission is **behind a Chrome flag** per the WHATWG status page [14][15].
- **Platform:** Chrome/Edge on Android and desktop; **no Safari, so no iPad**; no iOS plan in Chromium [14][15].
- **HTTPS:** secure context required; no mixed-content issue (Bluetooth, not HTTP).
- **Wrapper:** no. **Verdict:** does not fit the owner's first printer. Keep only as an optional driver for BLE-only models later.

### R2. Star WebPRNT, over the network (browser JavaScript → printer's built-in web service)
- **Coverage:** Star printers with a WebPRNT-capable LAN/WLAN interface (TSP143 LAN/Cloud, mC-Print3, TSP100IV, etc.). The interface table [16] decides per model; Star's TSP143 Cloud page lists "Ethernet (WebPRNT / CloudPRNT)" [17]. **Star only.**
- **Silent:** yes. **Network:** tablet and printer on the same LAN (printer IP known/static).
- **HTTPS:** Star's manual says a site served over HTTPS in Chrome 94+, Edge or the Star browser cannot print to the printer unless TLS certificates are set on **both** the printer and the browser [18]. The AZAL site is HTTPS (GitHub Pages), so **plain-HTTP printer calls are blocked as mixed content**; the certificate setup is a per-printer, per-device chore.
- **Wrapper:** no. **Verdict:** fragile for a restaurant; and it covers one vendor.

### R3. Star webPRNT Browser (Star's own Android/iOS browser app, Bluetooth)
- **Coverage:** Google Play listing: TSP100**IV**, mC-Label2/3, mC-Print2/3, mPOP, TSP650II/700II/800II, FVP10 over Bluetooth [19]. The iOS help article lists mC-Print, mPOP, SM-L/T, TSP650II/700II/800II [20]. **The TSP100III BI is not on either list.**
- **Silent:** yes (the browser holds the Bluetooth port). **Pairing:** pair in OS Bluetooth settings, set the home URL and port name in the app [20].
- **Wrapper:** yes, in the sense that the kitchen must run inside Star's browser app instead of Chrome/Safari. **Star only.** **Verdict:** a possible Star-only fallback, **ruled out for the TSP143IIIBI** as listed.

### R4. Epson ePOS-Print / ePOS SDK for JavaScript (network)
- **Coverage:** Epson printers with ePOS-Print support (TM-i, TM-m30II-H/NT/S, newer TM-m30III and TM-T88VII per model) [6][10]. **Epson only.**
- **Silent:** yes. **Network:** same LAN, no Bluetooth or USB from the browser [21]. Supports Safari on iOS and Chrome [22].
- **HTTPS:** the printer serves plain HTTP on port 80 or HTTPS on 443 with a self-signed certificate; an HTTPS page calling plain HTTP is blocked, and the self-signed certificate is rejected unless installed on the tablet [21][23].
- **Wrapper:** no. **Verdict:** same weakness as R2.

### R5. Server-driven printing: Star CloudPRNT and Epson Server Direct Print
- **How:** the **printer polls the server** (HTTP; CloudPRNT also has an MQTT mode on newer models [4]); the server answers with the job. Epson's SDP does the same and also prints on other TM printers behind a TM-Intelligent printer [10].
- **Coverage:** CloudPRNT: Star TSP100IV, mC-Print2/3, mC-Label and a few others [24]; classic TSP100III **LAN/WLAN** models reportedly, **but not the USB or Bluetooth ones** [3] **(confirm)**. SDP: TM-i/TM-DT and TM-m30II-H/NT/S [10]. Each is **single-vendor**.
- **Silent:** yes, and **no tablet involved at all**; no pairing, no mixed content (the printer calls out to our HTTPS server), no per-tablet certificate.
- **Needs:** an Ethernet/Wi-Fi printer and an outbound-internet LAN. **No Bluetooth.**
- **Wrapper:** no. It does need a small server endpoint (a Supabase function would do), which is new infrastructure.

### R6. Native vendor SDKs inside a native wrapper (StarXpand / StarPRNT, Epson ePOS SDK, Citizen, Bixolon)
- **Coverage:** one SDK per vendor, **each** covering its Bluetooth, LAN and USB models. **StarXpand** supports LAN, Bluetooth, BLE and USB; its model list includes TSP143IIIBI, TSP100IV and mC-Print3 [25]; it has native (Android, iOS) and React Native editions [26]. Epson ePOS SDK covers Android and iOS over Wi-Fi, Ethernet, Bluetooth (and USB on Android) [22]. Citizen and Bixolon ship Android and iOS SDKs [11][12][13].
- **Silent:** yes. **Pairing:** pair once in the OS (classic Bluetooth), then the app addresses the printer.
- **HTTPS / mixed content:** not a factor; the web page hands the job to native code over a JavaScript bridge, never to the printer over HTTP.
- **Wrapper:** **required.** A small AZAL "kitchen shell" app that loads the hosted kitchen page and exposes a print bridge. Android can be sideloaded; **iPad needs Apple-developer distribution** and, for Epson classic Bluetooth, Epson says its relay app exists partly so you can avoid an **MFi application** [9]. **Treat iPad as the harder case.**

### R7. Vendor relay apps (Star PassPRNT, Epson TM Print Assistant)
- **How:** the web page opens a URL scheme; the OS hands the job to the vendor's app, which prints over Bluetooth/LAN/WLAN/USB. Epson states this prints from a web app to a Bluetooth printer without embedding the ePOS SDK and avoids certificates on SSL pages [9]. Star says the OS switches between the host app and PassPRNT "one-tap" [27].
- **Coverage:** one vendor each; Star's PassPRNT page names Bluetooth and Ethernet printers and the full TSP143III series [27].
- **Silent:** **not fully**: a URL-scheme hand-off switches apps visibly and typically needs a tap or a returning to the browser **(confirm on the actual tablet)**. This is a weak fit for "prints automatically on acceptance" when no one is touching the tablet.
- **Wrapper:** an extra vendor app, not our own.

### R8. Generic Android bridge for ESC/POS (RawBT and similar)
- **How:** RawBT is an Android print service; a page triggers it with a `rawbt:` link carrying base64 ESC/POS bytes, which it prints "without a dialog" [28]; ESC/POS and "Star-compatible" printers over Bluetooth (classic and LE), USB, and network port 9100 [28]. Other apps expose a local HTTP endpoint on 127.0.0.1 [29] (third-party; browsers now ask permission before a public site reaches localhost [30] **(confirm)**).
- **Coverage:** the **broadest**: anything that speaks ESC/POS or Star bytes. **Android only.** Third-party, no vendor support or SLA, so it is a reach/fallback tier rather than the foundation.
- **Silent:** yes after setup. **Wrapper:** yes (a third-party app). **Caveat:** TSP100 futurePRNT emulation mode must be confirmed (section 6).

### R9. OS-level printing (window.print, Android Print Service, AirPrint)
- `window.print()` **always** opens the browser's print dialog; a page cannot skip it [30]. Chrome's `--kiosk-printing` flag skips it on desktop Chrome/Edge to the default printer [30] but there is **no equivalent on a tablet browser** found in the research **(confirm)**.
- Android needs a print service for thermal receipt printers (RawBT supplies one [28]). iPad uses AirPrint; **none of the thermal families researched advertised AirPrint** **(confirm)**.
- **Silent:** no. Reach: any printer with an OS driver, but with page-sized layout, no cutter control. **Verdict:** the last-resort "Reprint" path only.

### R10. Local print bridge on a PC (QZ Tray, PrintNode, and the like)
- A desktop service on a Windows/Mac/Linux PC that the page, or the cloud, talks to [30]. **Not tablet-hostable.** It would only apply if the restaurant puts a small always-on PC beside the printer. Not researched against vendor docs; **out of scope** unless the owner wants a PC in the kitchen.

## 4. Comparison table

"Printer types unlocked" counts which of the researched printer families a route can drive **with the Bluetooth models the owner prefers**.

| Route | Printer types unlocked (families) | Reaches Bluetooth models? | Silent | Needs | HTTPS / mixed content | Native wrapper |
|---|---|---|---|---|---|---|
| R1 Web Bluetooth | **0** of the confirmed models (BLE-only generics) | No: confirmed BT models are classic | After first pair (persist flag) | Chrome on Android only | OK | No |
| R2 Star WebPRNT (LAN) | **1**: Star LAN/WLAN | No | Yes | Same LAN | **Blocked unless TLS on printer + browser** | No |
| R3 Star webPRNT Browser | **1**: Star, but **not TSP100III BI** | Yes, listed models only | Yes | Star's browser app | OK | Star's app |
| R4 Epson ePOS JS | **1**: Epson network | No | Yes | Same LAN | **Blocked unless certificate installed** | No |
| R5 CloudPRNT / Server Direct Print | **1 each** (Star / Epson) | **No** | Yes, no tablet | LAN + internet, server endpoint | OK (printer polls out) | No |
| **R6 Native SDKs in a shell** | **4+**: Star, Epson, Citizen, Bixolon (one driver each, one app) | **Yes** | **Yes** | OS pairing | **Not applicable** | **Yes (ours)** |
| R7 Vendor relay apps | **1 each** | Yes | Not fully (confirm) | Vendor app | OK | Vendor app |
| R8 RawBT-type bridge | **Broadest**: any ESC/POS / Star-compatible | Yes (SPP + BLE) | Yes | Android only, third-party app | Mostly OK | Third-party app |
| R9 OS print / AirPrint | Any printer with an OS driver; thermal models rarely | Via OS | **No** | Dialog | OK | No |
| R10 PC bridge | Many | n/a (PC side) | Yes | A PC | Varies | PC service |

## 5. Recommended architecture for AZAL

**One design: a printer-neutral print pipeline with pluggable printer drivers, Bluetooth first, delivered through a small AZAL kitchen shell app; the fallback is server-driven network printing.** Chosen because only a native layer can talk to the classic-Bluetooth models of both main families (R1 fails, R3 and R7 are single-vendor or visible), and one shell covers four vendors (R6).

1. **Trigger (server).** Acceptance writes **one print job per order** in the database, in the same transaction as the acceptance (unique per order and kind, so a retry or a double tap cannot print twice; this is the same idempotency pattern the refund queue already uses). A job has a state (queued, sent, printed, failed, with a plain failure reason) and a `reprint` count. **Print state never feeds back into order state**: the order flow cannot wait on, or be blocked by, the printer.
2. **One printer-neutral ticket (data, not printer commands).** The ticket is built once from the order snapshot: header, order code, ready time, quantity-first items with options and per-item note, prices, HST, total, payment line, pickup code, GST/HST footer, and **REPRINT** on reprints. No ESC/POS, StarPRNT or Epson XML in this layer.
3. **A small printer-driver contract** with a handful of operations: *discover/select*, *status*, *print this ticket*, *test print*, and a *capability record* (paper width in dots, cutter, supports image raster, code pages). Each model family is **one driver**; **adding a printer model means writing or configuring a driver and a capability record, not touching the ticket, the queue or the kitchen UI.** First driver: **Star (StarXpand, with StarPRNT as the compatibility path)** [25][26]. Next drivers, in order: Epson ePOS SDK [22], then a generic ESC/POS driver. Citizen and Bixolon follow the same contract [11][12][13].
4. **Render as an image, not as printer fonts** (design inference, needs the on-site test in 6). AZAL is English, French and Arabic. Printers' built-in code pages and right-to-left handling differ per model; rendering the ticket to a monochrome raster at the printer's dot width makes the output look the same on every model and removes the per-model Arabic problem. The cost is speed and paper-width tuning per model (80 mm printers differ in 180 vs 203 dpi and printable dots [30]).
5. **Transport.** Bluetooth pairing is done once in the tablet's OS settings; the shell remembers the chosen printer. The shell loads the hosted kitchen page and exposes a narrow bridge (*print job id*, *status*). The page asks the server for the job, the shell prints it and reports the result back to the job row. A visible Print chip and per-card "Ticket printed · time" / failure line / **Reprint** button follow the approved concept (`docs/design-concepts/2026-12-05-print-kitchen-tablet.png`); the shell needs no screen of its own beyond a printer picker.
6. **Fallback route, in this order.**
   - **(a) Server-driven network printing**, when the chosen printer has LAN/Wi-Fi: **Star CloudPRNT** (printer polls our server; no tablet, no pairing, no mixed content) [24], or **Epson Server Direct Print** [10]. It fits the same job table: the printer fetches the queued job. It is single-vendor per mechanism, so it sits **behind** the driver contract as another driver, not as a new feature.
   - **(b) Last resort: system print dialog / Reprint by hand.** The card already shows the failure plainly; nothing blocks.
7. **Why this meets the owner's ruling.** The TSP100 is only "driver one". A different 80 mm model (an Epson TM-m30II/III, a Bixolon, a Citizen) is a new driver plus capability record; the ticket, job table, retry and UI do not change. Bluetooth is the primary transport.

**Honest trade-offs.** (i) It introduces a native shell app, the only new thing the restaurant must install and maintain. (ii) **iPad raises the bar** (Apple distribution, MFi/accessory rules; section 6); if the tablet is an iPad, decide between the shell and a LAN-capable printer with CloudPRNT/SDP as the *primary* route. (iii) Printing from the shell depends on the shell being open on the kitchen tablet; the CloudPRNT fallback removes that dependency but not Bluetooth.

## 6. Facts to confirm on site before building

**A. The TSP100 itself**
1. **Exact model, from the label underneath the printer** ([31]). The label shows the family "TSP100" and a **longer model number**: *TSP143IIIU* (USB), *TSP143IIILAN*, *TSP143IIIW* (Wi-Fi), *TSP143IIIBI / BI2* (Bluetooth), or *TSP143IV…* (IV) [3][31]. **Photograph both the label and the back panel.**
2. **Back panel, expected (confirm against Star's hardware manual):** a **USB-B** socket = U model; an **RJ-45 Ethernet** socket = LAN model; Wi-Fi = W model, set up through a web page in AP mode [2]; **no data socket**, power only, with a Bluetooth pairing button/LED = BI model **(confirm location)**. A USB-**A** port is a charge port, not the data interface.
3. Whether it is a **futurePRNT ECO** unit [32] and its generation (II, III or IV): the supported-software tables differ by generation [16][25].
4. **Firmware version and current emulation mode**, in the self-test printout (procedure in the hardware manual [32]). Confirm that the printer can accept the commands our driver will send (StarPRNT / Star Line / ESC/POS emulation) **(confirm)**.
5. **Paper:** roll width really 80 mm (the TSP100 also runs 58 mm with a guide [2]), printable dots, and the **real dpi** (for the raster width).

**B. The tablet and the kitchen**
6. **Which tablet:** Android or iPad; exact model and OS version. Android needs **Bluetooth 4.2+** for StarXpand's Bluetooth/BLE support [25]. This decides whether the shell is sideloaded (Android) or distributed through Apple (iPad).
7. Is the tablet **dedicated** to the kitchen, always on, plugged in, with the shell and page left open? Who restarts it?
8. **Network:** is there Wi-Fi/Ethernet at the printer's position, and does the venue's router allow printer-to-internet traffic (needed only for CloudPRNT/SDP)?
9. **Distance and walls** between tablet and printer; Bluetooth is short range.

**C. Design confirmations (need a prototype, not a question)**
10. **Arabic and French rendering** on the TSP100 using raster output; pick the dot width and check the paper-edge clipping that other 80 mm printers show [30].
11. **Reconnect behaviour** after printer power-cycle, paper-out and cover-open: does the driver report each state back so the card can say why?
12. **Print time** for a long ticket (raster is slower than text) against the acceptance flow.
13. The state of the **second printer** the owner has in mind, if any: ask for the make and model so the second driver is chosen on facts, not guesses.

## 7. Sources

Vendor and standards documentation unless marked **(secondary)**.

1. Star Micronics, TSP100 series overview (USB / LAN / WLAN / Bluetooth versions): https://starmicronics.com.au/products-solutions/thermal-printers/tsp100-receipt-printer-series/
2. Star Micronics, TSP143III Bluetooth: "Bluetooth (2.1), iOS (MFi) Virtual Serial Port": https://starmicronics.com.au/products-solutions/thermal-printers/tsp143iii-biuetooth/
3. Lexit Group, TSP100 generation comparison **(secondary)**: https://webshop.lexit.no/aktuelt/star-tsp100-serien-sammenligning
4. Star Micronics Japan, mC-Print3 (Bluetooth/USB/LAN, CloudPRNT over HTTP polling and MQTT): https://star-m.jp/eng/products/s_print/mcprint3/index.html
5. Blue Star, mC-Print3 spec sheet **(secondary)**: https://www.bluestarinc.com/hubfs/Datasheet%20PDFs/mc-print3_spec-sheet1.pdf
6. Epson, Server Direct Print (TM-Intelligent printers): http://download4.epson.biz/sec_pubs/pos/reference_en/technology/server_direct_print.html
7. Epson, TM-m30II specification sheet (Bluetooth 3.0 EDR): https://mediaserver.goepson.com/ImConvServlet/imconv/190ee4dc5fa44b0e34c5bd54b6da2416a4960861/original?assetDescr=TM-m30II_System_Device_Specification_Sheet_CPD-59200R1.pdf
8. Epson Australia, TM-m30III: https://www.epson.com.au/products/receipt-printers/mpos-receipt-printers/TM-M30III/
9. Epson Japan, TM Print Assistant (URL-scheme relay; lists TM-m30II/III, TM-T88VII; no MFi application needed): https://www.epson.jp/products/receiptprinter/develop/print.htm
10. Epson, Server Direct Print user manual and supported models: https://www.epson-biz.com/modules/pos/index.php?page=single_soft&cid=7300&scat=47&pcat=52
11. Bixolon, SRP-350III downloads (Windows Web Print SDK, Android SDK): https://www.bixolon.com/download_view.php?idx=24&s_key=sdk
12. Bixolon, SRP-350plusIII (optional Bluetooth/WLAN): https://www.bixolon.com/product_view.php?idx=146
13. Citizen Systems, CT-S310II and SDKs: https://www.citizen-systems.co.jp/en/printer/product/ct_s310_2/ and https://www.citizen-systems.com/en/support/drivers-and-tools/CT-S310II
14. MDN, Web Bluetooth API: https://developer.mozilla.org/docs/Web/API/Web_Bluetooth_API
15. WHATWG Web Bluetooth, implementation status: https://github.com/whatwg/bluetooth/blob/main/implementation-status.md
16. Star webPRNT manual, interface compatibility table: https://star-m.jp/products/s_print/sdk/webprnt/manual/en/_interfaceTable.htm
17. Star TSP143 Cloud manual **(secondary host)**: https://manuals.plus/star-micronics/tsp143-thermal-receipt-printer-manual
18. Star webPRNT manual, HTTPS requirements: https://star-m.jp/products/s_print/sdk/webprnt/manual/en/_sampleProgram.htm
19. Google Play, Star webPRNT Browser (supported printers): https://play.google.com/store/apps/details?id=com.starmicronics.starwebprntpaid&hl=en-US
20. Star Micronics help center, webPRNT Browser for iOS: https://starmicronics.com/help-center/knowledge-base/how-to-setup-webprnt-browser-for-ios/
21. Final POS, ePOS SDK for JavaScript: network only, mixed-content and certificate issues **(secondary)**: https://finalpos.com/blog/epson-epos-sdk-custom-pos
22. Epson, ePOS SDK overview (JavaScript, Android, iOS): https://download4.epson.biz/sec_pubs/pos/reference_en/technology/epson_epos_sdk.html
23. Commerce7, generating a TM-T88VII printer certificate **(secondary)**: https://documentation.commerce7.com/step-3-generating-a-printer-certificate
24. Star CloudPRNT protocol guide and supported models: https://star-m.jp/products/s_print/CloudPRNTSDK/Documentation/en/
25. Star StarXpand SDK for Native manual (interfaces, models, Bluetooth 4.2): https://star-m.jp/products/s_print/sdk/starxpand/manual/en/index.html
26. Star Micronics, StarXpand SDK (native and React Native): https://starmicronics.com/technology/starxpand-sdk
27. Star Micronics, PassPRNT: https://starmicronics.com/technology/passprnt
28. Raw Print, RawBT explainer (`rawbt:` links, Bluetooth/USB/network) **(secondary)**: https://rawprint.pro/blog/what-is-rawbt
29. rawbt-app (open-source clone with local HTTP endpoint) **(secondary)**: https://github.com/wahyuakbarwibowo/rawbt-app
30. DEV Community, silent receipt printing from a web app (dialog cannot be skipped; kiosk flag; local-host permission; 80 mm dot widths) **(secondary)**: https://dev.to/azeem_ullah/printing-receipts-silently-from-a-web-app-what-actually-works-in-2026-cm5
31. Air Point of Sale, finding a Star printer's model number on the bottom label **(secondary)**: https://help.airpointofsale.com/finding-the-model-number-of-your-printer/
32. Star futurePRNT ECO TSP100 hardware manual (ManualsLib): https://www.manualslib.com/manual/2676525/Star-Futureprnt-Eco-Tsp100.html
