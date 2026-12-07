/* T-27: adjudicated Admin portal shell. This layer reorganizes existing server-authorized DOM; it does not grant access. */
(function (root) {
  "use strict";
  const rootEl = document.getElementById("adminRoot");
  if (!rootEl) return;
  const text = (el) => (el && el.textContent || "").trim();
  const make = (tag, cls, value) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (value != null) n.textContent = value;
    return n;
  };
  const locale = () => document.documentElement.lang === "fr" ? "fr" : document.documentElement.lang === "ar" ? "ar" : "en";
  const words = {
    en: { bookings:"Bookings",home:"Today",orders:"Orders",menu:"Menu",customers:"Customers",reports:"Reports",more:"More",daily:"Daily",monthly:"Monthly",yearly:"Yearly",run:"Run report",from:"From",to:"To",all:"All",active:"Active",scheduled:"Scheduled",history:"History",open:"Open",back:"Back to customers",collected:"Gross collected",refunds:"Refunds",netCollected:"Net collected",count:"Orders",collectedCount:"Collected orders",subtotal:"Subtotal",discount:"Discount",tax:"HST",noReport:"Choose a period and run the report.",reportError:"The report could not be loaded. Try again.",team:"Team & access",accounts:"Orders accounts",audit:"Access history",branch:"Branch",allAssignedBranches:"All assigned branches",needsAttention:"Needs you",needsNone:"Nothing is waiting on you.",n_refund:"Refund due · {code}",n_refundSub:"Cancelled · {amount} not refunded yet",n_refundAct:"Refund",n_wait:"Waiting for customer · {code}",n_waitSub:"Part of the order is out · the customer decides",n_new:"New, not accepted · {code}",n_newSub:"Waiting {min} min in the kitchen",n_late:"Late · {code}",n_lateSub:"Promised {time}",n_ready:"Ready, not picked up · {code}",n_readySub:"Placed {min} min ago",n_invite:"Invitation pending",n_view:"View",n_open:"Open",account:"Account",th_code:"Code",th_status:"Status",th_who:"Placed",th_branch:"Branch",th_total:"Total",th_items:"Items",th_ready:"Ready by",noAssignedBranch:"No assigned branch is available for this report." },
    fr: { bookings:"Réservations",home:"Accueil",orders:"Commandes",menu:"Menu",customers:"Clients",reports:"Rapports",more:"Plus",daily:"Quotidien",monthly:"Mensuel",yearly:"Annuel",run:"Afficher",from:"Du",to:"Au",all:"Toutes",active:"Actives",scheduled:"Planifiées",history:"Historique",open:"Ouvrir",back:"Retour aux clients",collected:"Total brut encaissé",refunds:"Remboursements",netCollected:"Total net encaissé",count:"Commandes",collectedCount:"Commandes encaissées",subtotal:"Sous-total",discount:"Rabais",tax:"TVH",noReport:"Choisissez une période et affichez le rapport.",reportError:"Impossible de charger le rapport. Réessayez.",team:"Équipe et accès",accounts:"Comptes de commandes",audit:"Historique d’accès",branch:"Succursales attribuées",allAssignedBranches:"Toutes les succursales attribuées",needsAttention:"À traiter",noAssignedBranch:"Aucune succursale attribuée n’est disponible pour ce rapport.",th_code:"Code",th_status:"État",th_who:"Passée",th_branch:"Succursale",th_total:"Total",th_items:"Articles",th_ready:"Prête à" },
    ar: { bookings:"الحجوزات",home:"الرئيسية",orders:"الطلبات",menu:"المنيو",customers:"العملاء",reports:"التقارير",more:"المزيد",daily:"يومي",monthly:"شهري",yearly:"سنوي",run:"عرض التقرير",from:"من",to:"إلى",all:"الكل",active:"النشطة",scheduled:"المجدولة",history:"السجل",open:"فتح",back:"العودة إلى العملاء",collected:"إجمالي المحصّل",refunds:"المبالغ المستردة",netCollected:"صافي المحصّل",count:"الطلبات",collectedCount:"الطلبات المستلمة",subtotal:"المجموع الفرعي",discount:"الخصم",tax:"ضريبة HST",noReport:"اختر الفترة ثم اعرض التقرير.",reportError:"تعذّر تحميل التقرير. حاول مرة أخرى.",team:"الفريق والصلاحيات",accounts:"حسابات الطلبات",audit:"سجل الوصول",branch:"الفروع المعيّنة",allAssignedBranches:"كل الفروع المعيّنة",needsAttention:"تحتاج إلى متابعة",noAssignedBranch:"لا يوجد فرع معيّن متاح لهذا التقرير.",th_code:"الرمز",th_status:"الحالة",th_who:"وقت الطلب",th_branch:"الفرع",th_total:"الإجمالي",th_items:"الأصناف",th_ready:"جاهز الساعة" }
  };
  const L = (key) => words[locale()][key] || words.en[key] || key;
  const cad = (cents) => new Intl.NumberFormat(locale()==="fr"?"fr-CA":locale()==="ar"?"ar-CA-u-nu-latn":"en-CA",{style:"currency",currency:"CAD"}).format(Number(cents||0)/100);
  const torontoDate = () => new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  function reportPanel(role, branches) {
    const panel = make("section","admin-panel admin-report-screen");
    panel.append(make("h2",null,L("reports")));
    const tabs = make("div","admin-report-tabs");
    const period = document.createElement("input"); period.type="hidden"; period.value="day";
    for (const p of ["day","month","year"]) {
      const b=make("button","button admin-detail-button",L(p==="day"?"daily":p==="month"?"monthly":"yearly")); b.type="button"; b.dataset.period=p;
      if(p==="day") b.setAttribute("aria-pressed","true");
      b.addEventListener("click",()=>{period.value=p;from.value=p==="day"?today:p==="month"?today.slice(0,7)+"-01":today.slice(0,4)+"-01-01";to.value=today;for(const x of tabs.querySelectorAll("button"))x.setAttribute("aria-pressed",String(x===b));});
      tabs.append(b);
    }
    const form=make("form","admin-report-form");
    const today=torontoDate();
    const from=document.createElement("input");from.type="date";from.required=true;from.value=today;
    const to=document.createElement("input");to.type="date";to.required=true;to.value=today;
    const fromLabel=make("label","admin-report-field",L("from"));fromLabel.append(from);
    const toLabel=make("label","admin-report-field",L("to"));toLabel.append(to);
    let branchSelect=null;
    if(role==="manager"){
      branchSelect=document.createElement("select");
      const allOption=document.createElement("option");allOption.value="";allOption.textContent=L("allAssignedBranches");branchSelect.append(allOption);
      for(const slug of branches||[]){const option=document.createElement("option");option.value=slug;option.textContent=slug;branchSelect.append(option);}
      const branchLabel=make("label","admin-report-field",L("branch"));branchLabel.append(branchSelect);form.append(branchLabel);
    }
    const run=make("button","button button-gold",L("run"));run.type="submit";
    const status=make("p","admin-note",role==="manager"&&!(branches||[]).length?L("noAssignedBranch"):L("noReport"));status.setAttribute("role","status");
    const results=make("div","admin-report-results");
    if(role==="manager"&&!(branches||[]).length)run.disabled=true;
    form.append(fromLabel,toLabel,run);
    form.addEventListener("submit",async e=>{
      e.preventDefault();run.disabled=true;status.textContent="…";results.replaceChildren();
      try {
        const api=root.AZALAdminAPI;
        if(!api||typeof api.salesReport!=="function")throw new Error("report_api_unavailable");
        const branch=role==="manager"?(branchSelect&&branchSelect.value||null):null;
        const data=await api.salesReport({period:period.value,startDate:from.value,endDate:to.value,branchSlug:branch});
        const totals=data&&data.totals||{}, isAdmin=data&&data.role==="admin";
        const metrics=[["order_count",L("count")],["collected_count",L("collectedCount")]];
        if(isAdmin)metrics.push(["collected_cents",L("collected")],["refunds_cents",L("refunds")]);
        metrics.push(["net_collected_cents",L("netCollected")]);
        const grid=make("dl","admin-report-kpis");
        for(const [key,label] of metrics) {
          const item=make("div","admin-kpi");const value=totals[key];
          item.append(make("dt",null,label),make("dd",null,value==null?"—":key.endsWith("_cents")?cad(value):String(value)));grid.append(item);
        }
        if(isAdmin&&Object.prototype.hasOwnProperty.call(totals,"subtotal_cents")) {
          for(const [key,label] of [["subtotal_cents",L("subtotal")],["discount_cents",L("discount")],["tax_cents",L("tax")]]) {
            const item=make("div","admin-kpi");item.append(make("dt",null,label),make("dd",null,cad(totals[key])));grid.append(item);
          }
        }
        results.append(grid);
        for(const row of data.rows||[]) {
          const card=make("article","admin-record");
          card.append(make("strong",null,String(row.period_start||"")+" · "+(row.branch_slug?(root.AZALBranchName?root.AZALBranchName(row.branch_slug):row.branch_slug):L("all"))),
            make("span","admin-record-meta",L("count")+": "+row.order_count+" · "+L("collectedCount")+": "+row.collected_count),
            make("span","admin-record-meta",L("netCollected")+": "+cad(row.net_collected_cents)));
          if(isAdmin)card.append(make("span","admin-record-meta",L("collected")+": "+cad(row.collected_cents)+" · "+L("refunds")+": "+cad(row.refunds_cents)));
          if(isAdmin&&Object.prototype.hasOwnProperty.call(row,"subtotal_cents"))card.append(make("span","admin-record-meta",L("subtotal")+": "+cad(row.subtotal_cents)+" · "+L("discount")+": "+cad(row.discount_cents)+" · "+L("tax")+": "+cad(row.tax_cents)));
          results.append(card);
        }
        status.textContent="";
      } catch { status.textContent=L("reportError"); }
      finally {run.disabled=role==="manager"&&!(branches||[]).length;}
    });
    panel.append(tabs,form,status,results);
    return panel;
  }
  // Concept 2026-11-30 (admin): who is signed in, and Sign out, live in the round badge of the header, so every
  // screen starts with its content. The badge opens a small panel holding the page's own identity bar.
  function mountBadge(who) {
    const tools=document.querySelector(".admin-header .staff-header-tools");
    if(!tools){rootEl.prepend(who);return;}
    let badge=tools.querySelector(".admin-me"),pop=tools.querySelector(".admin-me-pop");
    if(!badge){
      badge=make("button","admin-me");badge.type="button";badge.id="adminMe";badge.setAttribute("aria-expanded","false");badge.setAttribute("aria-controls","adminMePop");
      pop=make("div","admin-me-pop");pop.id="adminMePop";pop.hidden=true;
      const toggle=(open)=>{pop.hidden=!open;badge.setAttribute("aria-expanded",String(open));};
      badge.addEventListener("click",e=>{e.stopPropagation();toggle(pop.hidden);});
      document.addEventListener("click",e=>{if(!pop.hidden&&!pop.contains(e.target)&&e.target!==badge)toggle(false);});
      document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!pop.hidden){toggle(false);badge.focus();}});
      tools.append(badge,pop);
    }
    const line=text(who.querySelector(".admin-who")), email=(line.match(/[^\s]+@[^\s]+/)||[""])[0];
    const local=email.split("@")[0].replace(/[^a-z]/gi,"");
    badge.textContent=(local.slice(0,2)||"·").toUpperCase();
    badge.setAttribute("aria-label",L("account")+": "+line);
    pop.replaceChildren(who);
  }
  function build() {
    if (rootEl.querySelector(".admin-shell-layout")) return;
    const title=rootEl.querySelector(":scope > .admin-title");
    const who=rootEl.querySelector(":scope > .admin-who-bar");
    if(!title||!who)return;
    const manager=rootEl.querySelector(":scope > #managerOperations");
    const overview=rootEl.querySelector(":scope > .admin-panel[aria-labelledby='admOverview']");
    const actions=rootEl.querySelector(":scope > .admin-actions");
    const workspace=rootEl.querySelector(":scope > .admin-workspace");
    if(!manager&&!overview&&!workspace)return;
    const role=manager?"manager":"admin";
    const shell=make("div","admin-shell-layout");
    const nav=make("nav","admin-shell-nav");nav.setAttribute("aria-label",locale()==="fr"?"Navigation de gestion":locale()==="ar"?"تنقّل الإدارة":"Management navigation");
    const content=make("div","admin-shell-content");
    const hasMenu=!!(root.AZALAdminMenu&&root.AZALAdminMenu.panel);
    // Bookings (0038) appears only once table booking is live (both switches in reservation-config.js).
    // #44: Management keeps a bookings REPORT only (Admin); running bookings is the Kitchen's. A manager has no bookings screen.
    const hasBookings=role==="admin"&&!!(root.AZALAdminBookings&&root.AZALAdminBookings.panel&&root.AZALAdminBookings.live());
    const destinations=role==="admin"?["home","orders",...(hasBookings?["bookings"]:[]),...(hasMenu?["menu"]:[]),"customers","reports","more"]:["orders",...(hasBookings?["bookings"]:[]),...(hasMenu?["menu"]:[]),"reports"];
    const screens={};
    for(const id of destinations){
      const screen=make("section","admin-shell-screen");screen.id="adminScreen-"+id;screen.dataset.screen=id;
      screen.setAttribute("aria-label",L(id));screens[id]=screen;
      const link=make("a","admin-shell-link",L(id));link.href="#"+id;link.dataset.destination=id;
      if(id==="customers"&&hasBookings)link.classList.add("admin-shell-link-wide");   // on a phone, Customers moves into More (approved concept)
      nav.append(link);content.append(screen);
    }
    if(hasBookings){
      screens.bookings.append(root.AZALAdminBookings.panel());
      if(screens.customers&&screens.more){const c=make("a","admin-more-link admin-more-customers",L("customers"));c.href="#customers";screens.more.append(c);}
    }
    if(role==="admin"){
      if(overview)screens.home.append(overview);
      if(actions)screens.home.append(actions);
      if(workspace){
        const customer=workspace.querySelector(":scope > .admin-panel");
        const order=[...workspace.querySelectorAll(":scope > .admin-panel")].find(x=>/ordersTitle/.test(x.textContent)||x.querySelector("form.admin-filter select.admin-status"));
        const detail=workspace.querySelector(":scope > .admin-order-detail");
        if(customer){customer.dataset.adminScreenPart="customers";screens.customers.append(customer);}
        if(order){order.dataset.adminScreenPart="orders";screens.orders.append(order);}
        if(detail)screens.orders.append(detail);
        screens.more.append(workspace);
      }
      screens.reports.append(reportPanel(role,[]));
      if(screens.menu)screens.menu.append(root.AZALAdminMenu.panel("admin",[]));
    } else {
      screens.orders.append(manager);
      screens.reports.append(reportPanel(role,root.AZALAdminAccess&&root.AZALAdminAccess.branches||[]));
      if(screens.menu)screens.menu.append(root.AZALAdminMenu.panel("manager",root.AZALAdminAccess&&root.AZALAdminAccess.branches||[]));
    }
    const top=make("div","admin-shell-heading visually-hidden");top.append(title);
    shell.append(nav,content);
    rootEl.replaceChildren(top,shell);
    mountBadge(who);
    function activate(id, updateUrl) {
      if(!screens[id])id=destinations[0];
      for(const [key,screen] of Object.entries(screens))screen.hidden=key!==id;
      for(const a of nav.querySelectorAll("a")) {
        if(a.dataset.destination===id){a.setAttribute("aria-current","page");}
        else a.removeAttribute("aria-current");
      }
      const screenName=document.querySelector(".admin-header .admin-header-screen")||(()=>{const label=document.querySelector(".admin-header .admin-header-label");if(!label)return null;const n=make("span","admin-header-screen");label.after(n);return n;})();
      if(screenName)screenName.textContent=L(id);
      if(updateUrl&&location.hash!=="#"+id)history.pushState(null,"","#"+id);
      const h=screens[id].querySelector("h2")||title;
      if(h){if(!h.hasAttribute("tabindex"))h.setAttribute("tabindex","-1");h.focus({preventScroll:true});}
    }
    nav.addEventListener("click",e=>{const a=e.target.closest("a[data-destination]");if(!a)return;e.preventDefault();activate(a.dataset.destination,true);routeFromHash();});
    function routeFromHash(){
      const parts=location.hash.slice(1).split("/"),id=parts[0]||destinations[0],sub=parts[1]||"";
      activate(destinations.includes(id)?id:destinations[0],false);
      if(id==="orders"&&["active","scheduled","history"].includes(sub)){
        const detail=rootEl.querySelector(".admin-order-detail");
        if(detail){
          const back=detail.querySelector(":scope > button");
          if(back){root.__AZALAdminRouting=true;back.click();root.__AZALAdminRouting=false;requestAnimationFrame(routeFromHash);return;}
        }
        root.__AZALAdminOrderReturnView=sub;
        const tab=rootEl.querySelector('[data-order-view="'+sub+'"]');
        if(tab&&tab.getAttribute("aria-pressed")!=="true"){root.__AZALAdminRouting=true;tab.click();root.__AZALAdminRouting=false;}
      } else if(id==="orders"&&sub){
        const detail=rootEl.querySelector(".admin-order-detail");
        const card=[...rootEl.querySelectorAll('#adminScreen-orders [data-order-card="1"]')].find(x=>x.dataset.orderCode===sub.toUpperCase());
        if(detail){
          const current=detail.dataset.orderCode||"";
          if(current!==sub.toUpperCase()){
            const back=detail.querySelector(":scope > button");
            if(back){root.__AZALAdminRouting=true;back.click();root.__AZALAdminRouting=false;requestAnimationFrame(routeFromHash);return;}
          }
        }
        if(card&&!rootEl.querySelector(".admin-order-detail")){
          const view=card.dataset.scheduled==="true"?"scheduled":["handed_over","cancelled"].includes(card.dataset.status)?"history":"active";
          root.__AZALAdminOrderReturnView=view;
          const tab=rootEl.querySelector('[data-order-view="'+view+'"]');
          if(tab&&tab.getAttribute("aria-pressed")!=="true"){root.__AZALAdminRouting=true;tab.click();root.__AZALAdminRouting=false;}
          const button=card.querySelector("button");if(button)button.click();
        }
      } else if(id==="orders"&&!sub){
        const detail=rootEl.querySelector(".admin-order-detail");
        if(detail){
          const back=detail.querySelector(":scope > button");
          if(back){root.__AZALAdminRouting=true;back.click();root.__AZALAdminRouting=false;requestAnimationFrame(routeFromHash);return;}
        }
        root.__AZALAdminOrderReturnView="active";
        const tab=rootEl.querySelector('[data-order-view="active"]');
        if(tab&&tab.getAttribute("aria-pressed")!=="true"){root.__AZALAdminRouting=true;tab.click();root.__AZALAdminRouting=false;}
      } else if(id==="customers"&&sub){
        const card=[...rootEl.querySelectorAll('#adminScreen-customers .admin-record[data-user-id]')].find(x=>x.dataset.userId===decodeURIComponent(sub));
        const detail=rootEl.querySelector(".admin-customer-detail");
        if(card&&detail&&!detail.contains(card)){const button=card.querySelector(".admin-customer-open");if(button)button.click();}
      } else if(id==="customers"&&!sub){
        const detail=rootEl.querySelector(".admin-customer-detail");const back=detail&&detail.querySelector(":scope > button");
        if(back&&!detail.hidden)back.click();
      } else if(id==="more"&&sub){
        const moreTargets={team:"adminTeamMembersTitle","pending-invitations":"adminTeamInvitesTitle","orders-accounts":"adminOrdersAccounts","access-history":"adminTeamAudit"};
        if(sub==="pending-invitations"){
          const status=rootEl.querySelector("#adminTeamStatus");
          if(status&&status.value!=="pending"){status.value="pending";status.dispatchEvent(new Event("change",{bubbles:true}));}
        }
        const target=rootEl.querySelector("#"+(moreTargets[sub]||sub));if(target){target.scrollIntoView({block:"start"});target.setAttribute("tabindex","-1");target.focus({preventScroll:true});}
      }
    }
    if(root.__AZALAdminShellRouteHandler){root.removeEventListener("popstate",root.__AZALAdminShellRouteHandler);root.removeEventListener("hashchange",root.__AZALAdminShellRouteHandler);}
    root.__AZALAdminShellRouteHandler=routeFromHash;
    root.addEventListener("popstate",routeFromHash);
    root.addEventListener("hashchange",routeFromHash);
    const initial=location.hash.slice(1).split("/")[0];
    activate(destinations.includes(initial)?initial:destinations[0],false);
    rootEl.dataset.adminShell="1";
    requestAnimationFrame(routeFromHash);
  }
  function enhance() {
    const shell=rootEl.querySelector(".admin-shell-layout");
    if(!shell)return;
    const workspace=rootEl.querySelector(".admin-workspace");
    const more=rootEl.querySelector("#adminScreen-more");
    if(workspace&&more&&workspace.parentElement!==more)more.append(workspace);
    const customers=rootEl.querySelector("#adminScreen-customers");
    const directory=customers&&customers.querySelector(".admin-panel");
    if(directory&&!customers.querySelector(".admin-customer-detail")){
      const detail=make("section","admin-panel admin-customer-detail");detail.hidden=true;
      let detailCard=null, restoreParent=null, restoreNext=null;
      const back=make("button","button admin-detail-button",L("back"));back.type="button";
      back.addEventListener("click",()=>{
        if(detailCard&&restoreParent)restoreParent.insertBefore(detailCard,restoreNext);
        detailCard=null;restoreParent=null;restoreNext=null;
        detail.replaceChildren(back);detail.hidden=true;directory.hidden=false;
        if(location.hash!=="#customers")history.pushState(null,"","#customers");
      });
      detail.append(back);customers.append(detail);
      const openCustomer=(card)=>{
        if(card.querySelector(".admin-customer-open"))return;
        const b=make("button","button admin-detail-button admin-customer-open",L("open"));b.type="button";
        b.addEventListener("click",()=>{
          detailCard=card;restoreParent=card.parentElement;restoreNext=card.nextSibling;
          directory.hidden=true;detail.hidden=false;detail.append(card);
          history.pushState(null,"","#customers/"+encodeURIComponent(card.dataset.userId));
        });
        card.append(b);
      };
      for(const card of directory.querySelectorAll(".admin-record[data-user-id]"))openCustomer(card);
      const deepId=decodeURIComponent(location.hash.slice("#customers/".length));
      if(location.hash.startsWith("#customers/")){
        const card=[...directory.querySelectorAll(".admin-record[data-user-id]")].find(x=>x.dataset.userId===deepId);
        if(card){const button=card.querySelector(".admin-customer-open");if(button)button.click();}
      }
    }
    const orders=rootEl.querySelector("#adminScreen-orders");
    const orderPanel=orders&&orders.querySelector('[data-admin-screen-part="orders"]');
    const home=rootEl.querySelector("#adminScreen-home");
    if(orderPanel){
      if(!orderPanel.querySelector(".admin-order-tabs")){
        const form=orderPanel.querySelector("form.admin-filter");
        const tabs=make("div","admin-report-tabs admin-order-tabs");
        for(const [id,label] of [["active",L("active")],["scheduled",L("scheduled")],["history",L("history")]]){
          const b=make("button","button admin-detail-button",label);b.type="button";b.dataset.orderView=id;
          b.addEventListener("click",()=>{
            root.__AZALAdminOrderReturnView=id;
            for(const x of tabs.querySelectorAll("button"))x.setAttribute("aria-pressed",String(x===b));
            if(!root.__AZALAdminRouting&&location.hash!=="#orders/"+id)history.pushState(null,"","#orders/"+id);
            const cards=[...orderPanel.querySelectorAll(".admin-record")].filter(x=>x.dataset.orderCard==="1");
            for(const card of cards){
              const status=card.dataset.status,scheduled=card.dataset.scheduled==="true";
              card.hidden=id==="active"?(scheduled||["handed_over","cancelled"].includes(status)):id==="scheduled"?!scheduled:!["handed_over","cancelled"].includes(status);
            }
            const note=orderPanel.querySelector(".admin-order-showing");
            if(note&&note.dataset.tpl&&note.dataset[id]!=null){const fmt=v=>new Intl.NumberFormat(({en:"en-CA",fr:"fr-CA",ar:"ar-CA-u-nu-latn"})[locale()]).format(Number(v));note.textContent=note.dataset.tpl.replace("{n}",fmt(cards.filter(c=>!c.hidden).length)).replace("{total}",fmt(note.dataset[id]));}
            if(form)form.hidden=false;
          });
          tabs.append(b);
        }
        orderPanel.prepend(tabs);
      }
      // Concept frame 2: each tab says how many orders it holds.
      {const all=[...orderPanel.querySelectorAll(".admin-record[data-order-card='1']")];const n={active:0,scheduled:0,history:0};
       for(const c of all){const st=c.dataset.status,sc=c.dataset.scheduled==="true";if(["handed_over","cancelled"].includes(st))n.history++;else if(sc)n.scheduled++;else n.active++;}
       for(const id of ["active","scheduled"]){const b=orderPanel.querySelector('[data-order-view="'+id+'"]');if(!b)continue;let c=b.querySelector(".admin-tab-count");if(!c){c=make("span","admin-tab-count");b.append(c);}if(c.textContent!==String(n[id]))c.textContent=String(n[id]);}}
      const routeParts=location.hash.slice(1).split("/");
      const routeView=routeParts[0]==="orders"&&["active","scheduled","history"].includes(routeParts[1])?routeParts[1]:null;
      const initialView=routeView||root.__AZALAdminOrderReturnView||"active";
      const initialTab=orderPanel.querySelector('[data-order-view="'+initialView+'"]');
      if(initialTab&&initialTab.getAttribute("aria-pressed")!=="true"){root.__AZALAdminRouting=true;initialTab.click();root.__AZALAdminRouting=false;}
      for(const card of orderPanel.querySelectorAll(".admin-record[data-order-card='1']")){
        const button=card.querySelector("button");
        if(button&&!button.dataset.t27bHashBound){
          button.dataset.t27bHashBound="1";
          button.addEventListener("click",()=>{
            if(!root.__AZALAdminOrderReturnView){
              const selected=orderPanel.querySelector('.admin-order-tabs [aria-pressed="true"]');
              root.__AZALAdminOrderReturnView=selected&&selected.dataset.orderView||"active";
            }
            const code=card.dataset.orderCode;
            if(code&&location.hash!=="#orders/"+code)history.pushState(null,"","#orders/"+code);
          });
        }
      }
      // Concept 2026-11-30 (admin, frame 1): "Needs you" lists only what waits on a person, each with its one action:
      // a refund still owed, an order waiting on the customer's answer, a new order nobody accepted, a late order,
      // an order ready but not collected, and a pending invitation. Ordinary active orders are not alerts.
      const now=Date.now(), mins=(iso)=>Math.max(0,Math.round((now-Date.parse(iso))/60000));
      const clock=(iso)=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",hour:"numeric",minute:"2-digit"}).format(new Date(iso));
      const cards=[...orderPanel.querySelectorAll(".admin-record[data-order-card='1']")];
      const alertItems=[];
      for(const card of cards){
        const st=card.dataset.status,pay=card.dataset.paymentStatus,code=card.dataset.orderCode,href="#orders/"+code,placed=card.dataset.placedAt;
        if(st==="cancelled"&&pay==="paid")alertItems.push({type:"order",tone:"is-red",card,title:L("n_refund").replace("{code}",code),sub:L("n_refundSub").replace("{amount}",text(card.querySelector(".admin-row-amt"))),act:L("n_refundAct"),href,rank:0});
        else if(pay!=="paid")continue;
        else if(st==="placed"&&card.dataset.removal==="pending")alertItems.push({type:"order",tone:"is-amber",card,title:L("n_wait").replace("{code}",code),sub:L("n_waitSub"),act:L("n_view"),href,rank:1});
        else if(st==="placed"&&card.dataset.scheduled!=="true"&&placed&&mins(placed)>=5)alertItems.push({type:"order",tone:"is-gold",card,title:L("n_new").replace("{code}",code),sub:L("n_newSub").replace("{min}",mins(placed)),act:L("n_view"),href,rank:2});
        else if((st==="accepted"||st==="preparing")&&card.dataset.readyBy&&Date.parse(card.dataset.readyBy)<now)alertItems.push({type:"order",tone:"is-red",card,title:L("n_late").replace("{code}",code),sub:L("n_lateSub").replace("{time}",clock(card.dataset.readyBy)),act:L("n_view"),href,rank:3});
        else if(st==="ready"&&placed&&mins(placed)>=45)alertItems.push({type:"order",tone:"is-blue",card,title:L("n_ready").replace("{code}",code),sub:L("n_readySub").replace("{min}",mins(placed)),act:L("n_view"),href,rank:4});
      }
      alertItems.sort((x,y)=>x.rank-y.rank);alertItems.splice(8);
      const pendingInvites=[...rootEl.querySelectorAll("#adminTeamInvites .admin-record")];
      for(const card of pendingInvites.slice(0,8))alertItems.push({type:"invitation",tone:"is-muted",card,title:card.querySelector("strong")?.textContent||"",sub:L("n_invite"),act:L("n_open"),href:"#more/pending-invitations"});
      const renderNeeds=(panel)=>{
        const signature=JSON.stringify(alertItems.map(item=>[item.type,item.title,item.sub,item.href]));
        if(panel.dataset.signature===signature)return;
        const h=make("h2",null,L("needsAttention"));h.append(make("span","admin-needs-count",String(alertItems.length)));
        panel.replaceChildren(h);
        for(const item of alertItems){
          const link=make("a","admin-more-link admin-need "+item.tone);link.href=item.href;link.dataset.attentionType=item.type;
          const x=make("span","admin-need-text");x.append(make("b",null,item.title),make("small",null,item.sub));
          link.append(make("i","admin-need-bar"),x,make("span","admin-need-act",item.act));
          link.addEventListener("click",e=>{
            e.preventDefault();
            if(item.type==="invitation"){
              const moreNav=rootEl.querySelector('.admin-shell-link[data-destination="more"]');
              if(moreNav)moreNav.click();
            }else{
              const ordersNav=rootEl.querySelector('.admin-shell-link[data-destination="orders"]');
              if(ordersNav&&!ordersNav.hasAttribute("aria-current"))ordersNav.click();
              const view=item.card.dataset.scheduled==="true"?"scheduled":["handed_over","cancelled"].includes(item.card.dataset.status)?"history":"active";
              const tab=orderPanel.querySelector('[data-order-view="'+view+'"]');
              if(tab&&tab.getAttribute("aria-pressed")!=="true")tab.click();
            }
            history.pushState(null,"",link.href);
            if(root.__AZALAdminShellRouteHandler)root.__AZALAdminShellRouteHandler();
          });
          panel.append(link);
        }
        panel.dataset.signature=signature;
      };
      if(home){
        let panel=home.querySelector(".admin-needs-attention");
        if(alertItems.length){
          if(!panel){panel=make("section","admin-panel admin-needs-attention");home.append(panel);}
          renderNeeds(panel);
        }else if(panel)panel.remove();
        // The day's flow opens the matching order list.
        for(const k of home.querySelectorAll(".admin-flow .admin-kpi[data-view]")){
          if(k.dataset.bound)continue;k.dataset.bound="1";k.tabIndex=0;k.setAttribute("role","link");
          const go=()=>{history.pushState(null,"","#orders/"+k.dataset.view);if(root.__AZALAdminShellRouteHandler)root.__AZALAdminShellRouteHandler();};
          k.addEventListener("click",go);k.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();go();}});
        }
      }
      // Desktop (concept): the day's numbers and "Needs you" also stay on top of Orders.
      if(orders){
        let strip=orders.querySelector(":scope > .admin-orders-strip");
        const flow=home&&home.querySelector(".admin-flow"),amount=home&&home.querySelector(".admin-hero-amount");
        if(flow&&amount){
          if(!strip){strip=make("div","admin-orders-strip");orders.prepend(strip);}
          const sig=amount.textContent+"|"+flow.textContent;
          if(strip.dataset.sig!==sig){
            const money=make("div","admin-kpi is-money");money.append(make("dt",null,text(home.querySelector(".admin-hero-label"))),make("dd",null,amount.textContent));
            const dl=make("dl","admin-kpis admin-flow");dl.append(money,...[...flow.children].map(x=>{const c=x.cloneNode(true);for(const a of ["data-bound","tabindex","role","data-view"])c.removeAttribute(a);return c;}));
            strip.replaceChildren(dl);strip.dataset.sig=sig;
          }
          let needs=strip.querySelector(".admin-needs-attention");
          if(alertItems.length){if(!needs){needs=make("section","admin-needs-attention admin-needs-strip");strip.append(needs);}renderNeeds(needs);}
          else if(needs)needs.remove();
        }
      }
      // Search filters the loaded orders as you type (concept frame 2): no Search button, no status menu (the tabs
      // already split Active, Scheduled and History). Enter never reloads the page.
      const form=orderPanel.querySelector("form.admin-filter");
      if(form&&!form.dataset.live){
        form.dataset.live="1";form.classList.add("admin-filter-live");
        const input=form.querySelector(".admin-search");
        const apply=()=>{const term=(input.value||"").trim().toLowerCase();for(const card of orderPanel.querySelectorAll(".admin-record[data-order-card='1']")){const hit=!term||[card.dataset.orderCode,card.dataset.branch,text(card.querySelector(".admin-row-branch")),text(card.querySelector(".admin-row-items"))].some(v=>String(v||"").toLowerCase().includes(term));card.classList.toggle("is-filtered-out",!hit);}};
        input.addEventListener("input",apply);
        form.addEventListener("submit",e=>{e.preventDefault();e.stopImmediatePropagation();apply();},true);
      }
      if(!orderPanel.querySelector(".admin-order-head")){
        const head=make("div","admin-order-head");head.setAttribute("aria-hidden","true");
        for(const k of ["th_code","th_status","th_items","th_who","th_ready","th_branch","th_total"])head.append(make("span",null,L(k)));
        const first=orderPanel.querySelector(".admin-record[data-order-card='1']");
        if(first)first.before(head);
      }
      const orderDetail=orders&&orders.querySelector(".admin-order-detail");
      if(orderDetail){
        // Concept: the list stays; the details open beside it on a desktop and as a sheet over it on a phone.
        orderPanel.hidden=false;
        orders.classList.add("has-detail");
        if(!orders.querySelector(":scope > .admin-sheet-scrim")){const scrim=make("div","admin-sheet-scrim");scrim.addEventListener("click",()=>{const b=orderDetail.isConnected&&orders.querySelector(".admin-order-detail > button");if(b)b.click();});orders.append(scrim);}
        orderDetail.classList.add("admin-order-detail-view");
        for(const c of orderPanel.querySelectorAll(".admin-record[data-order-card='1']"))c.classList.toggle("is-open",c.dataset.orderId===orderDetail.dataset.orderId);
        const heading=orderDetail.querySelector("h2");
        const codeMatch=String(heading&&heading.textContent||"").match(/([A-Z0-9]{6})\s*$/i);
        if(codeMatch)orderDetail.dataset.orderCode=codeMatch[1].toUpperCase();
        if(heading&&!orderDetail.dataset.focused){heading.setAttribute("tabindex","-1");heading.focus({preventScroll:true});orderDetail.dataset.focused="1";}
        orderDetail.setAttribute("role","region");
        if(heading)orderDetail.setAttribute("aria-label",heading.textContent.trim());
      }else{
        orderPanel.hidden=false;
        orders.classList.remove("has-detail");
        const scrim=orders.querySelector(":scope > .admin-sheet-scrim");if(scrim)scrim.remove();
      }
      const orderClose=orderDetail&&orderDetail.querySelector(":scope > button");
      if(orderClose&&!orderClose.dataset.t27bBackBound){
        orderClose.dataset.t27bBackBound="1";
        orderClose.addEventListener("click",()=>{
          const returnView=root.__AZALAdminOrderReturnView||"active";
          if(!root.__AZALAdminRouting&&location.hash!=="#orders/"+returnView)history.replaceState(null,"","#orders/"+returnView);
        });
      }
    }
    const morePanel=more&&more.querySelector("#adminTeamPanel");
    if(morePanel&&!morePanel.querySelector(".admin-more-links")){
      const links=make("nav","admin-more-links");links.setAttribute("aria-label",L("more"));
      for(const [slug,id,label] of [["team","adminTeamMembersTitle",L("team")],["orders-accounts","adminOrdersAccounts",L("accounts")],["access-history","adminTeamAudit",L("audit")]]){
        const target=morePanel.querySelector("#"+id);if(!target)continue;
        const a=make("a","admin-more-link",label);a.href="#more/"+slug;a.addEventListener("click",e=>{e.preventDefault();history.pushState(null,"",a.href);target.scrollIntoView({behavior:"smooth",block:"start"});target.setAttribute("tabindex","-1");target.focus({preventScroll:true});});links.append(a);
      }
      morePanel.prepend(links);
    }
  }
  document.addEventListener("keydown",e=>{if(e.key!=="Escape")return;const pop=document.querySelector(".admin-me-pop");if(pop&&!pop.hidden)return;const b=rootEl.querySelector("#adminScreen-orders:not([hidden]) .admin-order-detail > button");if(b)b.click();});
  const observer=new MutationObserver(()=>{if(!rootEl.querySelector(".admin-shell-layout"))build();if(!rootEl.querySelector(".admin-shell-layout"))for(const x of document.querySelectorAll(".admin-me, .admin-me-pop"))x.remove();enhance();});
  observer.observe(rootEl,{childList:true,subtree:true});
  build();enhance();
  new MutationObserver(()=>{if(rootEl.querySelector(".admin-shell-layout")){const id=location.hash.slice(1).split("/")[0];const a=rootEl.querySelector('.admin-shell-link[data-destination="'+id+'"]');if(a&&a.getAttribute("aria-current")!=="page")a.click();}}).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
  if(typeof module!=="undefined"&&module.exports)module.exports={torontoDate,cad};
})(typeof window!=="undefined"?window:globalThis);
