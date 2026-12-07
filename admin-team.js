/* T-14 Team & Access. All mutations cross the Admin-checked Edge Function/RPC boundary.
   A6: pending named-user invites are in-portal only; no email is sent. */
(function (root) {
  "use strict";
  const cfg = root.AZAL_SUPABASE || {};
  const auth = root.AZALAuth;
  const base = cfg.url ? String(cfg.url).replace(/\/+$/, "") : "";
  const S = {
    en: {
      team:"Team & access", add:"Add team member", edit:"Edit access", name:"Full name", email:"Email", role:"Role", admin:"Admin", manager:"Manager", staff:"Staff",
      branches:"Branch access", save:"Save access", cancel:"Cancel", pending:"Pending account", revokeInvite:"Revoke invitation", renewInvite:"Renew invitation", auditBy:"by", audit_team_invite_recorded:"Invitation prepared", audit_team_invite_accepted:"Invitation accepted", audit_team_invite_revoked:"Invitation revoked", audit_team_access_granted:"Access granted", audit_team_access_revoked:"Access removed", audit_orders_account_provisioned:"Branch Orders account created", audit_orders_password_reset_requested:"Orders password reset started", audit_orders_password_reset_completed:"Orders password reset", audit_orders_password_reset_failed:"Orders password reset failed", audit_customer_anonymized:"Customer data erased", audit_branch_receipt_info_set:"Receipt details updated", auditOther:"Other change", pendingNote:"No email was sent. Access will attach after this person creates and verifies an account through the existing sign-up flow.",
      members:"Team members", lastSeen:"Last sign-in", neverSignedIn:"No sign-in recorded", noMembers:"No named team members yet.", remove:"Remove access", reason:"Reason (required)", confirm:"Confirm removal",
      orders:"Branch Orders accounts", accessHistory:"Recent access history", teamSearch:"Search name or email", teamRole:"Role", teamBranch:"Branch", teamStatus:"Status", teamAll:"All", teamActive:"Active team", teamPending:"Pending invitations", auditUnavailable:"Access history is temporarily unavailable.", provision:"Create branch Orders account", reset:"Reset password", password:"New password (16+ characters)", provisionAccount:"Create account",
      assigned:"Access saved.", removed:"Access revoked.", created:"Branch Orders account created.", resetDone:"Branch password reset.", error:"The action could not be completed. Refresh and check the current state before retrying.",
      anonymize:"Anonymize & deactivate customer", anonymizeNote:"This scrubs identifying details, disables sign-in and retires the member number. Financial/order history is retained without customer contact details.",
      confirmAnonymize:"Confirm anonymization", anonymized:"Customer anonymized and deactivated.", managerOrders:"Branch operations", noOrders:"No branch orders to display.", status:"Status", time:"Placed", pickup:"Pickup", items:"Items",
      noBranch:"No branch assigned. Ask the Admin to assign one.", passwordHint:"The password is never displayed again after saving.", emailGate:"Email sending is disabled. No invitation or notification email is sent."
    },
    fr: {
      team:"Équipe et accès", add:"Ajouter un membre", edit:"Modifier l’accès", name:"Nom complet", email:"Courriel", role:"Rôle", admin:"Admin", manager:"Gestionnaire", staff:"Personnel",
      branches:"Accès aux succursales", save:"Enregistrer l’accès", cancel:"Annuler", pending:"Compte en attente", revokeInvite:"Révoquer l’invitation", renewInvite:"Renouveler l’invitation", auditBy:"par", audit_team_invite_recorded:"Invitation préparée", audit_team_invite_accepted:"Invitation acceptée", audit_team_invite_revoked:"Invitation révoquée", audit_team_access_granted:"Accès accordé", audit_team_access_revoked:"Accès retiré", audit_orders_account_provisioned:"Compte Commandes de succursale créé", audit_orders_password_reset_requested:"Réinitialisation du mot de passe Commandes lancée", audit_orders_password_reset_completed:"Mot de passe Commandes réinitialisé", audit_orders_password_reset_failed:"Échec de la réinitialisation du mot de passe Commandes", audit_customer_anonymized:"Données client effacées", audit_branch_receipt_info_set:"Informations du reçu mises à jour", auditOther:"Autre modification", pendingNote:"Aucun courriel n’a été envoyé. L’accès sera attribué lorsque la personne aura créé et vérifié un compte avec le processus d’inscription existant.",
      members:"Membres de l’équipe", lastSeen:"Dernière connexion", neverSignedIn:"Aucune connexion enregistrée", noMembers:"Aucun membre nommé pour le moment.", remove:"Révoquer l’accès", reason:"Motif (obligatoire)", confirm:"Confirmer la révocation",
      orders:"Comptes Commandes par succursale", accessHistory:"Historique récent des accès", teamSearch:"Rechercher nom ou courriel", teamRole:"Rôle", teamBranch:"Succursale", teamStatus:"État", teamAll:"Tous", teamActive:"Équipe active", teamPending:"Invitations en attente", auditUnavailable:"L’historique des accès est temporairement indisponible.", provision:"Créer un compte Commandes", reset:"Réinitialiser le mot de passe", password:"Nouveau mot de passe (16 caractères ou plus)", provisionAccount:"Créer le compte",
      assigned:"Accès enregistré.", removed:"Accès révoqué.", created:"Compte Commandes créé.", resetDone:"Mot de passe de succursale réinitialisé.", error:"L’action n’a pas abouti. Actualisez et vérifiez l’état avant de réessayer.",
      anonymize:"Anonymiser et désactiver le client", anonymizeNote:"Les renseignements identifiants sont effacés, la connexion est désactivée et le numéro de membre est retiré. L’historique financier et des commandes est conservé sans coordonnées client.",
      confirmAnonymize:"Confirmer l’anonymisation", anonymized:"Client anonymisé et désactivé.", managerOrders:"Opérations de la succursale", noOrders:"Aucune commande de succursale à afficher.", status:"État", time:"Créée", pickup:"Ramassage", items:"Articles",
      noBranch:"Aucune succursale attribuée. Demandez à l’Admin de vous en attribuer une.", passwordHint:"Le mot de passe ne sera plus affiché après l’enregistrement.", emailGate:"L’envoi de courriels est désactivé. Aucun courriel d’invitation ou de notification n’est envoyé."
    },
    ar: {
      team:"الفريق والصلاحيات", add:"إضافة عضو للفريق", edit:"تعديل الصلاحية", name:"الاسم الكامل", email:"البريد الإلكتروني", role:"الدور", admin:"مدير النظام", manager:"مدير فرع", staff:"موظف",
      branches:"الفروع المصرّح بها", save:"حفظ الصلاحية", cancel:"إلغاء", pending:"حساب بانتظار التفعيل", revokeInvite:"إلغاء الدعوة", renewInvite:"تجديد الدعوة", auditBy:"بواسطة", audit_team_invite_recorded:"تم تجهيز دعوة", audit_team_invite_accepted:"تم قبول الدعوة", audit_team_invite_revoked:"تم إلغاء الدعوة", audit_team_access_granted:"تم منح صلاحية", audit_team_access_revoked:"تمت إزالة صلاحية", audit_orders_account_provisioned:"تم إنشاء حساب طلبات الفرع", audit_orders_password_reset_requested:"بدأت إعادة تعيين كلمة مرور الطلبات", audit_orders_password_reset_completed:"تمت إعادة تعيين كلمة مرور الطلبات", audit_orders_password_reset_failed:"فشلت إعادة تعيين كلمة مرور الطلبات", audit_customer_anonymized:"تم مسح بيانات عميل", audit_branch_receipt_info_set:"تم تحديث بيانات الإيصال", auditOther:"تغيير آخر", pendingNote:"لم يُرسل أي بريد. ستُربط الصلاحية بعد أن ينشئ الشخص حساباً ويتحقق من بريده عبر مسار التسجيل الحالي.",
      members:"أعضاء الفريق", lastSeen:"آخر تسجيل دخول", neverSignedIn:"لا يوجد تسجيل دخول مسجّل", noMembers:"لا يوجد أعضاء فريق مسجلون بعد.", remove:"إلغاء الصلاحية", reason:"السبب (مطلوب)", confirm:"تأكيد الإلغاء",
      orders:"حسابات الطلبات للفروع", accessHistory:"سجل الصلاحيات الأخير", teamSearch:"ابحث بالاسم أو البريد", teamRole:"الدور", teamBranch:"الفرع", teamStatus:"الحالة", teamAll:"الكل", teamActive:"الفريق النشط", teamPending:"دعوات معلّقة", auditUnavailable:"سجل الصلاحيات غير متاح مؤقتاً.", provision:"إنشاء حساب طلبات للفرع", reset:"إعادة تعيين كلمة المرور", password:"كلمة مرور جديدة (16 حرفاً فأكثر)", provisionAccount:"إنشاء الحساب",
      assigned:"تم حفظ الصلاحية.", removed:"تم إلغاء الصلاحية.", created:"تم إنشاء حساب الطلبات.", resetDone:"تم تغيير كلمة مرور الفرع.", error:"تعذّر إتمام الإجراء. حدّث الصفحة وتحقق من الحالة قبل إعادة المحاولة.",
      anonymize:"إخفاء هوية العميل وتعطيل حسابه", anonymizeNote:"سيتم مسح بيانات التعريف وتعطيل الدخول وإحالة رقم العضوية للتقاعد. سيبقى السجل المالي وسجل الطلبات دون بيانات تواصل شخصية.",
      confirmAnonymize:"تأكيد إخفاء الهوية", anonymized:"تم إخفاء هوية العميل وتعطيل حسابه.", managerOrders:"عمليات الفرع", noOrders:"لا توجد طلبات للفرع لعرضها.", status:"الحالة", time:"وقت الطلب", pickup:"موعد الاستلام", items:"الأصناف",
      noBranch:"لا يوجد فرع معيّن لهذا الحساب. اطلب من مدير النظام تعيين فرع.", passwordHint:"لن تظهر كلمة المرور مرة أخرى بعد الحفظ.", emailGate:"إرسال البريد معطّل. لا تُرسل رسائل دعوة أو إشعارات."
    }
  };
  const lang = () => ["en","fr","ar"].includes(document.documentElement.lang) ? document.documentElement.lang : "en";
  const L = (k) => S[lang()][k] || S.en[k];
  // Team and audit times are Toronto business times, whatever zone the admin's device uses.
  const loc = () => ({ en:"en-CA", fr:"fr-CA", ar:"ar-CA-u-nu-latn" })[lang()];
  const when = (iso) => new Intl.DateTimeFormat(loc(), { timeZone:"America/Toronto", dateStyle:"medium", timeStyle:"short" }).format(new Date(iso));
  const day = (iso) => new Intl.DateTimeFormat(loc(), { timeZone:"America/Toronto", dateStyle:"medium" }).format(new Date(iso));
  // An audit action code becomes a sentence; a code this screen does not know yet is still named, never shown raw alone.
  const auditLabel = (a) => S.en["audit_"+a] ? L("audit_"+a) : L("auditOther")+" ("+a+")";
  const el = (tag, cls, value) => { const n=document.createElement(tag); if(cls)n.className=cls; if(value!=null)n.textContent=String(value); return n; };
  const label = (text, control) => { const l=el("label","admin-team-label",text); l.append(control); return l; };
  // Owner 2026-12-07 «لازم يكون في خيار تغير كلمه السر من داخل الإدارة»; approved concept
  // docs/design-concepts/2026-12-07-admin-password-mobile.png and -desktop.png.
  const PW = {
    en: { pw:"Password", pwTitle:"New password for {name}", pwSub:"{email} · the old password stops working at once.", pwNew:"New password", pwMake:"Make one for me", pwCopy:"Copy", pwCopied:"Copied",
      pwShow:"Show", pwHide:"Hide", pwWhy:"Why", r_forgot:"Forgot it", r_left:"Someone left", r_routine:"Routine change", r_other:"Other", pwOtherPh:"Say why", pwNote:"At least 12 characters. Tell them in person. Access history keeps who, when and why, never the password.",
      pwKeep:"Keep old", pwSet:"Set password", pwDone:"{name}’s password was changed · {time}", pwShort:"Use at least 12 characters.", pwNoReason:"Choose a reason.",
      mine:"My account", mineYou:"You", mineSub:"Admin · the account you are signed in with", mineBtn:"Change my password", mineTitle:"Change my password", mineLead:"For the account you are signed in with.",
      mineCur:"Current password", mineNew2:"New password again", mineNote:"At least 12 characters. You stay signed in here.", mineCancel:"Cancel", mineSave:"Save", mineDone:"Your password was changed · {time}",
      mineWrong:"The current password is not right.", mineMismatch:"The two new passwords are not the same.", mineSame:"Choose a password different from the current one.", close:"Close" },
    fr: { pw:"Mot de passe", pwTitle:"Nouveau mot de passe pour {name}", pwSub:"{email} · l’ancien mot de passe cesse de fonctionner aussitôt.", pwNew:"Nouveau mot de passe", pwMake:"En créer un pour moi", pwCopy:"Copier", pwCopied:"Copié",
      pwShow:"Afficher", pwHide:"Masquer", pwWhy:"Pourquoi", r_forgot:"Oublié", r_left:"Départ d’une personne", r_routine:"Changement régulier", r_other:"Autre", pwOtherPh:"Précisez", pwNote:"Au moins 12 caractères. Communiquez-le en personne. L’historique garde qui, quand et pourquoi, jamais le mot de passe.",
      pwKeep:"Garder l’ancien", pwSet:"Enregistrer", pwDone:"Le mot de passe de {name} a été changé · {time}", pwShort:"Utilisez au moins 12 caractères.", pwNoReason:"Choisissez un motif.",
      mine:"Mon compte", mineYou:"Vous", mineSub:"Admin · le compte connecté", mineBtn:"Changer mon mot de passe", mineTitle:"Changer mon mot de passe", mineLead:"Pour le compte avec lequel vous êtes connecté.",
      mineCur:"Mot de passe actuel", mineNew2:"Nouveau mot de passe (encore)", mineNote:"Au moins 12 caractères. Vous restez connecté ici.", mineCancel:"Annuler", mineSave:"Enregistrer", mineDone:"Votre mot de passe a été changé · {time}",
      mineWrong:"Le mot de passe actuel est incorrect.", mineMismatch:"Les deux nouveaux mots de passe diffèrent.", mineSame:"Choisissez un mot de passe différent de l’actuel.", close:"Fermer" },
    ar: { pw:"كلمة السر", pwTitle:"كلمة سر جديدة لـ {name}", pwSub:"{email} · تتوقف كلمة السر القديمة فوراً.", pwNew:"كلمة السر الجديدة", pwMake:"اصنع واحدة لي", pwCopy:"نسخ", pwCopied:"نُسخت",
      pwShow:"إظهار", pwHide:"إخفاء", pwWhy:"السبب", r_forgot:"نسيها", r_left:"غادر أحد", r_routine:"تغيير دوري", r_other:"آخر", pwOtherPh:"اكتب السبب", pwNote:"12 حرفاً على الأقل. أخبرهم بها شخصياً. سجل الصلاحيات يحفظ من وكيف ولماذا، ولا يحفظ كلمة السر.",
      pwKeep:"إبقاء القديمة", pwSet:"تعيين كلمة السر", pwDone:"تم تغيير كلمة سر {name} · {time}", pwShort:"استخدم 12 حرفاً على الأقل.", pwNoReason:"اختر سبباً.",
      mine:"حسابي", mineYou:"أنت", mineSub:"مدير النظام · الحساب المسجَّل به الآن", mineBtn:"تغيير كلمة سري", mineTitle:"تغيير كلمة سري", mineLead:"للحساب الذي سجّلت الدخول به.",
      mineCur:"كلمة السر الحالية", mineNew2:"كلمة السر الجديدة مرة أخرى", mineNote:"12 حرفاً على الأقل. تبقى مسجّلاً هنا.", mineCancel:"إلغاء", mineSave:"حفظ", mineDone:"تم تغيير كلمة سرك · {time}",
      mineWrong:"كلمة السر الحالية غير صحيحة.", mineMismatch:"كلمتا السر الجديدتان غير متطابقتين.", mineSame:"اختر كلمة سر مختلفة عن الحالية.", close:"إغلاق" }
  };
  for (const [k,v] of [["team_password_reset_requested",["Password change started","Changement de mot de passe lancé","بدأ تغيير كلمة السر"]],["team_password_reset_completed",["Password changed","Mot de passe changé","تم تغيير كلمة السر"]],["team_password_reset_failed",["Password change failed","Échec du changement de mot de passe","فشل تغيير كلمة السر"]],["own_password_changed",["Admin changed own password","L’Admin a changé son mot de passe","غيّر المدير كلمة سره"]]]) {
    S.en["audit_"+k]=v[0]; S.fr["audit_"+k]=v[1]; S.ar["audit_"+k]=v[2];
  }
  const P = (k, vars) => String(PW[lang()][k] || PW.en[k]).replace(/\{(\w+)\}/g, (_, n) => vars && vars[n] != null ? vars[n] : "");
  const PW_MIN = 12;
  const nowTime = () => new Intl.DateTimeFormat(loc(), { timeZone:"America/Toronto", timeStyle:"short" }).format(new Date());
  // Four words and four digits from the browser's secure random source, e.g. "Tamr-Qahwa-4821-Sahn-Najm".
  const WORDS = ["Tamr","Qahwa","Sahn","Najm","Bunn","Laban","Khubz","Asal","Fanar","Ward","Hail","Zaatar","Samn","Tin","Rumman","Nakhl",
    "Bahr","Jabal","Wadi","Qamar","Shams","Ghaim","Matar","Rih","Nahr","Bustan","Dalla","Finjan","Saj","Tannur","Qidr","Majlis",
    "Sufra","Bab","Dar","Suq","Khan","Qasr","Burj","Sahil","Rimal","Nakhla","Zahr","Yasmin","Rayhan","Kamun","Filfil","Milh",
    "Sukkar","Hab","Jawz","Lawz","Fustuq","Ruzz","Adas","Hummus","Zayt","Khall","Atr","Misk","Ud","Kanz","Lulu","Marjan"];
  function makePassword() {
    const c = root.crypto || globalThis.crypto; const r = new Uint32Array(5); c.getRandomValues(r);
    const w = i => WORDS[r[i] % WORDS.length];
    return [w(0), w(1), String(1000 + r[4] % 9000), w(2), w(3)].join("-");
  }
  function pwField(id, labelText, opts) {
    const wrap = el("div","ap-field"); const l = el("label",null,labelText); l.htmlFor = id;
    const box = el("div","ap-input"); const input = document.createElement("input");
    input.id = id; input.type = opts && opts.visible ? "text" : "password"; input.autocomplete = opts && opts.current ? "current-password" : "new-password";
    input.minLength = opts && opts.current ? 1 : PW_MIN; input.maxLength = 128; input.required = true; input.spellcheck = false; input.setAttribute("autocapitalize","off");
    const t = el("button","ap-toggle", input.type === "password" ? P("pwShow") : P("pwHide")); t.type = "button"; t.setAttribute("aria-controls", id);
    t.addEventListener("click", () => { input.type = input.type === "password" ? "text" : "password"; t.textContent = input.type === "password" ? P("pwShow") : P("pwHide"); input.focus(); });
    box.append(input, t); wrap.append(l, box); return { wrap, input, toggle:t };
  }
  // One sheet at a time: a bottom sheet on phones, a side panel from 1100px (CSS). Escape and the backdrop close it.
  function openSheet(build, opener) {
    closeSheet();
    const wrap = el("div","ap-wrap"); wrap.id = "adminPwSheet";
    const back = el("div","ap-back"); back.addEventListener("click", () => closeSheet());
    const sheet = el("section","ap-sheet"); sheet.setAttribute("role","dialog"); sheet.setAttribute("aria-modal","true");
    sheet.append(el("div","ap-grab"));
    wrap.append(back, sheet); document.body.append(wrap);
    wrap._opener = opener || null;
    wrap._key = (e) => { if (e.key === "Escape") { e.preventDefault(); closeSheet(); } };
    document.addEventListener("keydown", wrap._key);
    build(sheet);
    const first = sheet.querySelector("input"); if (first) first.focus();
    return sheet;
  }
  function closeSheet() {
    const w = document.getElementById("adminPwSheet"); if (!w) return;
    document.removeEventListener("keydown", w._key); w.remove();
    if (w._opener && w._opener.isConnected) w._opener.focus();
  }
  function done(text) {
    const panel = document.getElementById("adminTeamPanel"); if (!panel) return;
    let n = panel.querySelector("#adminPwDone");
    if (!n) { n = el("p","ap-done"); n.id = "adminPwDone"; panel.querySelector("h2").after(n); }
    n.textContent = "✓ " + text; n.setAttribute("role","status");
  }
  function memberPasswordSheet(member, opener) {
    const who = member.name || member.email || "";
    openSheet(sheet => {
      const h = el("h2",null,P("pwTitle",{name:who})); h.id = "adminPwTitle"; sheet.setAttribute("aria-labelledby","adminPwTitle");
      const form = el("form","ap-form"); form.noValidate = true;
      const f = pwField("adminPwNew", P("pwNew"), { visible:true });
      const tools = el("div","ap-acts");
      const make = el("button","button admin-detail-button",P("pwMake")); make.type = "button"; make.id = "adminPwMake";
      const copy = el("button","button admin-detail-button",P("pwCopy")); copy.type = "button";
      make.addEventListener("click", () => { f.input.value = makePassword(); f.input.type = "text"; f.toggle.textContent = P("pwHide"); msg.textContent = ""; });
      copy.addEventListener("click", async () => { if (!f.input.value) return; try { await root.navigator.clipboard.writeText(f.input.value); copy.textContent = P("pwCopied"); setTimeout(() => { copy.textContent = P("pwCopy"); }, 1500); } catch { f.input.select(); } });
      tools.append(make, copy);
      const why = el("fieldset","ap-why"); why.append(el("legend",null,P("pwWhy")));
      const chips = el("div","ap-chips"); let picked = "";
      const other = document.createElement("input"); other.type = "text"; other.maxLength = 200; other.placeholder = P("pwOtherPh"); other.className = "ap-other"; other.hidden = true; other.id = "adminPwOther";
      for (const k of ["r_forgot","r_left","r_routine","r_other"]) {
        const b = el("button","ap-chip",P(k)); b.type = "button"; b.dataset.reason = k; b.setAttribute("aria-pressed","false");
        b.addEventListener("click", () => { picked = k; for (const x of chips.children) x.setAttribute("aria-pressed", String(x === b)); other.hidden = k !== "r_other"; if (k === "r_other") other.focus(); msg.textContent = ""; });
        chips.append(b);
      }
      why.append(chips, other);
      const note = el("p","ap-note",P("pwNote"));
      const msg = el("p","ap-msg"); msg.setAttribute("role","alert");
      const acts = el("div","ap-acts");
      const keep = el("button","button admin-detail-button",P("pwKeep")); keep.type = "button"; keep.addEventListener("click", () => closeSheet());
      const go = el("button","button button-gold",P("pwSet")); go.type = "submit"; go.id = "adminPwSet";
      acts.append(keep, go);
      form.append(f.wrap, tools, why, note, msg, acts);
      form.addEventListener("submit", async e => {
        e.preventDefault(); if (go.disabled) return;
        const pw = f.input.value;
        if (pw.length < PW_MIN || pw.length > 128) { msg.textContent = P("pwShort"); f.input.focus(); return; }
        const reason = picked === "r_other" ? other.value.trim() : picked ? PW.en[picked] : "";
        if (!reason) { msg.textContent = P("pwNoReason"); (picked === "r_other" ? other : chips.firstChild).focus(); return; }
        go.disabled = true; busy = true;
        try {
          await edge("team_password", { user_id: member.user_id, password: pw, reason: picked === "r_other" ? "Other: " + reason : reason });
          f.input.value = ""; closeSheet(); done(P("pwDone",{ name: who, time: nowTime() }));
          await refreshTeam(document.getElementById("adminTeamPanel")).catch(() => {});
        } catch { msg.textContent = L("error"); go.disabled = false; }
        finally { busy = false; }
      });
      sheet.append(h, el("p","ap-sub",P("pwSub",{ email: member.email || "" })), form);
    }, opener);
  }
  function ownPasswordSheet(opener) {
    openSheet(sheet => {
      const h = el("h2",null,P("mineTitle")); h.id = "adminPwTitle"; sheet.setAttribute("aria-labelledby","adminPwTitle");
      const form = el("form","ap-form"); form.noValidate = true;
      const cur = pwField("adminPwCur", P("mineCur"), { current:true }), nw = pwField("adminPwMine", P("pwNew")), again = pwField("adminPwMine2", P("mineNew2"));
      const note = el("p","ap-note",P("mineNote")), msg = el("p","ap-msg"); msg.setAttribute("role","alert");
      const acts = el("div","ap-acts");
      const cancel = el("button","button admin-detail-button",P("mineCancel")); cancel.type = "button"; cancel.addEventListener("click", () => closeSheet());
      const go = el("button","button button-gold",P("mineSave")); go.type = "submit"; go.id = "adminPwMineSave";
      acts.append(cancel, go);
      form.append(cur.wrap, nw.wrap, again.wrap, note, msg, acts);
      form.addEventListener("submit", async e => {
        e.preventDefault(); if (go.disabled) return;
        const c = cur.input.value, a = nw.input.value, b = again.input.value;
        if (!c) { msg.textContent = P("mineWrong"); cur.input.focus(); return; }
        if (a.length < PW_MIN || a.length > 128) { msg.textContent = P("pwShort"); nw.input.focus(); return; }
        if (a !== b) { msg.textContent = P("mineMismatch"); again.input.focus(); return; }
        if (a === c) { msg.textContent = P("mineSame"); nw.input.focus(); return; }
        go.disabled = true; busy = true;
        try {
          const s = await session();
          const email = s.user && s.user.email;
          // Re-check the current password first, so an unattended signed-in screen cannot change it.
          try { await auth.signIn(email, c); } catch { msg.textContent = P("mineWrong"); cur.input.focus(); go.disabled = false; return; }
          await auth.updatePassword(a);
          await request("/rest/v1/rpc/azal_admin_own_password_changed", {}).catch(() => {});
          closeSheet(); done(P("mineDone",{ time: nowTime() }));
          await refreshTeam(document.getElementById("adminTeamPanel")).catch(() => {});
        } catch { msg.textContent = L("error"); go.disabled = false; }
        finally { busy = false; }
      });
      sheet.append(h, el("p","ap-sub",P("mineLead")), form);
    }, opener);
  }
  function mineCard() {
    const card = el("article","admin-record ap-mine"); card.id = "adminPwMineCard";
    const b = el("button","button button-dark ap-mine-btn",P("mineBtn")); b.type = "button"; b.id = "adminPwMineBtn";
    b.addEventListener("click", () => ownPasswordSheet(b));
    card.append(el("strong",null,P("mineYou")), el("span","admin-record-meta",P("mineSub")), b);
    return card;
  }
  let token = "", role = "none", branches = [], lastRoot = null, busy = false, mountBusy = false, mountAgain = false;

  async function session() {
    const s = auth && await auth.session();
    if (!s || !s.access_token) throw new Error("signed_out");
    token = s.access_token;
    return s;
  }
  async function request(path, body, method="POST") {
    await session();
    const res = await root.fetch(base + path, {
      method, headers: { apikey:cfg.anonKey, Authorization:"Bearer "+token, "Content-Type":"application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await res.json().catch(()=>null);
    if (!res.ok) throw new Error(data && data.error || data && data.message || "request_failed");
    return data;
  }
  async function edge(action, payload) {
    return request("/functions/v1/admin-team-access", Object.assign({action},payload||{}));
  }
  async function detectRole() {
    const s=await session();
    const [a,r,b]=await Promise.all([
      request("/rest/v1/rpc/azal_is_admin",{}),
      request("/rest/v1/user_roles?select=role&user_id=eq."+encodeURIComponent(s.user.id),undefined,"GET"),
      request("/rest/v1/staff_branch_access?select=branch_slug&user_id=eq."+encodeURIComponent(s.user.id),undefined,"GET")
    ]);
    role=a===true?"admin":(r||[]).some(x=>x.role==="manager")?"manager":(r||[]).some(x=>x.role==="staff")?"staff":"customer";
    branches=(b||[]).map(x=>x.branch_slug);
    return role;
  }
  function status(node, text, bad=false) {
    node.textContent=text; node.classList.toggle("member-history-error",bad); node.setAttribute("role","status");
  }
  function branchChecks(list, selected=[]) {
    const box=el("fieldset","admin-team-branches"); box.append(el("legend",null,L("branches")));
    for(const b of list||[]){
      const input=document.createElement("input"); input.type="checkbox"; input.value=b.slug; input.checked=selected.includes(b.slug); input.dataset.branch=b.slug;
      const row=el("label","admin-team-branch",b.name||b.slug); row.append(input); box.append(row);
    }
    return box;
  }
  function applyTeamFilters(panel) {
    const term=(panel.querySelector("#adminTeamSearch")?.value||"").trim().toLocaleLowerCase();
    const role=panel.querySelector("#adminTeamRole")?.value||"";
    const branch=panel.querySelector("#adminTeamBranch")?.value||"";
    const state=panel.querySelector("#adminTeamStatus")?.value||"";
    const members=panel.querySelector("#adminTeamMembers"),invites=panel.querySelector("#adminTeamInvites");
    if(members)members.hidden=state==="pending";
    if(invites)invites.hidden=state==="active";
    const membersTitle=panel.querySelector("#adminTeamMembersTitle"),invitesTitle=panel.querySelector("#adminTeamInvitesTitle");
    if(membersTitle)membersTitle.hidden=state==="pending";
    if(invitesTitle)invitesTitle.hidden=state==="active";
    for(const card of panel.querySelectorAll(".admin-team-filterable")){
      const matchTerm=!term||(card.dataset.search||"").includes(term);
      const matchRole=!role||(card.dataset.role||"").split(",").includes(role);
      const matchBranch=!branch||(card.dataset.branches||"").split(",").includes(branch);
      card.hidden=!(matchTerm&&matchRole&&matchBranch);
    }
  }
  function buildTeamPanel(host) {
    const panel=el("section","admin-panel admin-team-panel"); panel.id="adminTeamPanel";
    panel.append(el("h2",null,L("team")),el("p","admin-note",L("emailGate")));
    const form=el("form","admin-team-form"); form.append(el("h3",null,L("add")));
    form.id="adminTeamAddForm";
    const name=document.createElement("input"); name.name="display_name"; name.type="text"; name.required=true; name.maxLength=80; name.autocomplete="name";
    const email=document.createElement("input"); email.name="email"; email.type="email"; email.required=true; email.maxLength=254; email.autocomplete="email";
    const roleSelect=document.createElement("select"); roleSelect.name="role";
    for(const [v,k] of [["manager","manager"],["staff","staff"]]){const o=el("option",null,L(k));o.value=v;roleSelect.append(o);}
    form.append(label(L("name"),name),label(L("email"),email),label(L("role"),roleSelect));
    let checks=branchChecks([]);
    form.append(checks);
    roleSelect.addEventListener("change",()=>{const current=form.querySelector(".admin-team-branches");if(current){current.hidden=roleSelect.value==="admin";if(roleSelect.value==="admin")for(const input of current.querySelectorAll("input[data-branch]"))input.checked=false;}});
    const reason=document.createElement("input"); reason.type="text"; reason.maxLength=500; reason.placeholder=L("reason");
    form.append(label(L("reason"),reason));
    const save=el("button","button button-gold",L("save")); save.type="submit"; form.append(save);
    const formStatus=el("p","admin-note"); form.append(formStatus);
    form.addEventListener("submit",async e=>{
      e.preventDefault(); if(busy)return; busy=true; save.disabled=true;
      try{
        const selected=[...form.querySelectorAll(".admin-team-branches input[data-branch]:checked")].map(x=>x.value);
        const result=await edge("team_assign",{email:email.value,display_name:name.value,role:roleSelect.value,branch_slugs:selected,reason:reason.value});
        status(formStatus,result.status==="pending_account"?L("pendingNote"):L("assigned"));
        await refreshTeam(panel);
      }catch{status(formStatus,L("error"),true);}
      finally{busy=false;save.disabled=false;}
    });
    panel.append(form);const membersTitle=el("h3",null,L("members"));membersTitle.id="adminTeamMembersTitle";panel.append(membersTitle);
    const filters=el("div","admin-team-filters");
    const search=document.createElement("input");search.type="search";search.id="adminTeamSearch";search.placeholder=L("teamSearch");
    const roleFilter=document.createElement("select");roleFilter.id="adminTeamRole";
    for(const [v,k] of [["", "teamAll"],["admin","admin"],["manager","manager"],["staff","staff"]]){const o=el("option",null,L(k));o.value=v;roleFilter.append(o);}
    const branchFilter=document.createElement("select");branchFilter.id="adminTeamBranch";const allBranches=el("option",null,L("teamAll"));allBranches.value="";branchFilter.append(allBranches);
    const statusFilter=document.createElement("select");statusFilter.id="adminTeamStatus";
    for(const [v,k] of [["","teamAll"],["active","teamActive"],["pending","teamPending"]]){const o=el("option",null,L(k));o.value=v;statusFilter.append(o);}
    filters.append(label(L("teamSearch"),search),label(L("teamRole"),roleFilter),label(L("teamBranch"),branchFilter),label(L("teamStatus"),statusFilter));panel.append(filters);
    for(const control of [search,roleFilter,branchFilter,statusFilter])control.addEventListener(control===search?"input":"change",()=>applyTeamFilters(panel));
    const members=el("div","admin-team-members"); members.id="adminTeamMembers"; panel.append(members);
    const mineTitle=el("h3",null,P("mine"));mineTitle.id="adminPwMineTitle";panel.append(mineTitle,mineCard());
    const invitesTitle=el("h3",null,L("teamPending"));invitesTitle.id="adminTeamInvitesTitle";panel.append(invitesTitle);
    const invites=el("div","admin-team-invites"); invites.id="adminTeamInvites"; panel.append(invites);
    panel.append(el("h3",null,L("orders")));
    const orders=el("div","admin-orders-accounts"); orders.id="adminOrdersAccounts"; panel.append(orders);
    panel.append(el("h3",null,L("accessHistory")));
    const audit=el("div","admin-team-audit");audit.id="adminTeamAudit";panel.append(audit);
    host.append(panel);
    refreshTeam(panel).catch(()=>status(formStatus,L("error"),true));
  }
  function memberCard(member) {
    const card=el("article","admin-record admin-team-member admin-team-filterable");
    card.dataset.search=((member.name||"")+" "+(member.email||"")).toLocaleLowerCase();
    card.dataset.role=(member.roles||[]).join(",");card.dataset.branches=(member.branches||[]).join(",");
    card.append(el("strong",null,member.name||member.email),el("span","admin-record-meta",member.email||""),
      el("span","admin-record-meta",(member.roles||[]).map(x=>L(x)).join(" · ")),
      el("span","admin-record-meta",(member.branches||[]).join(", ")||"—"),
      el("span","admin-record-meta",L("lastSeen")+": "+(member.last_sign_in_at?when(member.last_sign_in_at):L("neverSignedIn"))));
    if(!member.is_orders_account && !(member.roles||[]).includes("admin")){
      const edit=el("button","button admin-detail-button",L("edit")); edit.type="button";
      edit.addEventListener("click",()=>{
        const form=document.getElementById("adminTeamAddForm");if(!form)return;
        form.querySelector("[name=display_name]").value=member.name||"";
        form.querySelector("[name=email]").value=member.email||"";
        form.querySelector("[name=role]").value=(member.roles||[]).includes("manager")?"manager":"staff";
        const selected=new Set(member.branches||[]);
        for(const input of form.querySelectorAll(".admin-team-branches input[data-branch]"))input.checked=selected.has(input.value);
        form.scrollIntoView({block:"center"});form.querySelector("[name=display_name]").focus();
      });
      card.append(edit);
      const pwb=el("button","button admin-detail-button ap-pw-btn",P("pw")); pwb.type="button"; pwb.dataset.userId=member.user_id||"";
      pwb.addEventListener("click",()=>memberPasswordSheet(member,pwb));
      card.append(pwb);
      const remove=el("button","button admin-detail-button",L("remove")); remove.type="button";
      remove.addEventListener("click",()=>{
        if(card.querySelector(".admin-team-revoke"))return;
        const form=el("form","admin-team-revoke"), why=document.createElement("input");why.required=true;why.maxLength=500;why.placeholder=L("reason");
        const go=el("button","button button-gold",L("confirm"));go.type="submit";form.append(why,go);
        form.addEventListener("submit",async e=>{e.preventDefault();go.disabled=true;try{await edge("team_remove",{user_id:member.user_id,reason:why.value});status(card,L("removed"));await refreshTeam(document.getElementById("adminTeamPanel"));}catch{status(card,L("error"),true);}finally{go.disabled=false;}});
        card.append(form);
      });
      card.append(remove);
    }
    return card;
  }
  function orderAccountCard(branch, account) {
    const card=el("article","admin-record admin-orders-account");
    card.append(el("strong",null,branch.name||branch.slug),el("span","admin-record-meta",account?account.email:L("provision")));
    const form=el("form","admin-team-form");
    const email=document.createElement("input"); email.type="email"; email.required=true; email.maxLength=254; email.placeholder=L("email");
    const password=document.createElement("input"); password.type="password"; password.required=true; password.minLength=16; password.maxLength=128; password.autocomplete="new-password"; password.placeholder=L("password");
    const reason=document.createElement("input"); reason.type="text"; reason.maxLength=500; reason.placeholder=L("reason"); reason.required=!!account;
    if(!account)form.append(label(L("email"),email));
    form.append(label(L("password"),password));
    if(account)form.append(label(L("reason"),reason));
    const go=el("button","button button-gold",account?L("reset"):L("provisionAccount"));go.type="submit";form.append(go);
    const note=el("p","admin-note",L("passwordHint"));form.append(note);
    form.addEventListener("submit",async e=>{
      e.preventDefault();go.disabled=true;
      try{
        if(account)await edge("orders_reset",{branch_slug:branch.slug,password:password.value,reason:reason.value});
        else await edge("orders_provision",{branch_slug:branch.slug,email:email.value,password:password.value});
        password.value="";status(note,account?L("resetDone"):L("created"));await refreshTeam(document.getElementById("adminTeamPanel"));
      }catch{status(note,L("error"),true);}
      finally{go.disabled=false;}
    });
    card.append(form);return card;
  }
  async function refreshTeam(panel) {
    if(!panel||!panel.isConnected)return;
    const data=await request("/rest/v1/rpc/azal_admin_team_list",{});
    let auditRows=[],auditFailed=false;try{auditRows=await request("/rest/v1/rpc/azal_admin_audit_recent",{p_limit:50});}catch{auditFailed=true;}
    const branchFilter=panel.querySelector("#adminTeamBranch");branchFilter.replaceChildren();const allBranches=el("option",null,L("teamAll"));allBranches.value="";branchFilter.append(allBranches);for(const b of data.branches||[]){const o=el("option",null,b.name||b.slug);o.value=b.slug;branchFilter.append(o);}
    const members=panel.querySelector("#adminTeamMembers");members.replaceChildren();
    if(!(data.members||[]).length)members.append(el("p","admin-note",L("noMembers")));
    for(const m of data.members||[])members.append(memberCard(m));
    const invites=panel.querySelector("#adminTeamInvites");invites.replaceChildren();
    for(const i of data.invites||[]){
      const card=el("article","admin-record admin-team-filterable");card.dataset.search=(i.email||"").toLocaleLowerCase();card.dataset.role=i.role||"";card.dataset.branches=(i.branches||[]).join(",");card.append(el("strong",null,L("pending")+": "+i.email),el("span","admin-record-meta",L(i.role)+" · "+(i.branches||[]).join(", ")+" · "+day(i.expires_at)));
      const revoke=el("button","button admin-detail-button",L("revokeInvite"));revoke.type="button";
      revoke.addEventListener("click",()=>{
        if(card.querySelector("form"))return;
        const form=el("form","admin-team-revoke"),why=document.createElement("input");why.required=true;why.maxLength=500;why.placeholder=L("reason");
        const go=el("button","button button-gold",L("confirm"));go.type="submit";form.append(why,go);
        form.addEventListener("submit",async e=>{e.preventDefault();go.disabled=true;try{await edge("team_invite_revoke",{invite_id:i.id,reason:why.value});status(card,L("removed"));await refreshTeam(panel);}catch{status(card,L("error"),true);go.disabled=false;}});
        card.append(form);
      });
      const renew=el("button","button admin-detail-button",L("renewInvite"));renew.type="button";
      renew.addEventListener("click",async()=>{renew.disabled=true;try{await edge("team_assign",{email:i.email,display_name:i.name||i.email,role:i.role,branch_slugs:i.branches||[],reason:"Pending access renewed in portal"});status(card,L("pendingNote"));await refreshTeam(panel);}catch{status(card,L("error"),true);renew.disabled=false;}});
      card.append(renew,revoke);invites.append(card);
    }
    const orders=panel.querySelector("#adminOrdersAccounts");orders.replaceChildren();
    const byBranch=new Map((data.orders_accounts||[]).map(x=>[x.branch_slug,x]));
    for(const b of data.branches||[])orders.append(orderAccountCard(b,byBranch.get(b.slug)||null));
    const audit=panel.querySelector("#adminTeamAudit");audit.replaceChildren();
    for(const a of auditRows||[]){const row=el("article","admin-record admin-audit-row");const join=(...xs)=>xs.filter(Boolean).join(" · ");row.dataset.action=a.action||"";row.append(el("strong",null,auditLabel(a.action||"")));for(const line of [join(a.actor_name?L("auditBy")+" "+a.actor_name:"",a.target_type&&a.target_id?a.target_type+" "+a.target_id:""),join(a.branch_slug,a.reason),when(a.created_at)])if(line)row.append(el("span","admin-record-meta",line));audit.append(row);}
    const form=panel.querySelector(".admin-team-form");
    const old=panel.querySelector(".admin-team-branches");
    if(old){const next=branchChecks(data.branches||[]);next.hidden=panel.querySelector("[name=role]").value==="admin";old.replaceWith(next);}
  }
  async function mountManager(host) {
    if(host.dataset.loaded==="1")return;host.dataset.loaded="1";
    const own=branches;
    if(!own.length){host.append(el("p","admin-note",L("noBranch")));return;}
    const select=document.createElement("select");
    for(const slug of own){const o=el("option",null,slug);o.value=slug;select.append(o);}
    const list=el("div","admin-manager-orders");
    const load=async()=>{
      list.replaceChildren(el("p","admin-note","…"));
      try{
        const rows=await request("/rest/v1/rpc/azal_manager_branch_orders",{p_branch_slug:select.value,p_limit:50,p_offset:0});
        list.replaceChildren();
        if(!rows.length)list.append(el("p","admin-note",L("noOrders")));
        for(const o of rows){
          const card=el("article","admin-record");
          card.append(el("strong",null,o.order_code!=null?String(o.order_code):""),
            el("span","admin-record-meta",L("status")+": "+o.fulfilment_status),
            el("span","admin-record-meta",L("time")+": "+when(o.placed_at)),
            el("span","admin-record-meta",L("pickup")+": "+(o.scheduled_for?when(o.scheduled_for):"—")),
            el("span","admin-record-meta",L("items")+": "+(o.items||[]).map(x=>(x.quantity||1)+" × "+(lang()==="fr"?x.name_fr:lang()==="ar"?x.name_en:x.name_en)).join(" · ")));
          list.append(card);
        }
      }catch{status(list,L("error"),true);}
    };
    select.addEventListener("change",load);host.append(label(L("branches"),select),list);await load();
  }
  function enhanceCustomers() {
    if(role!=="admin")return;
    for(const card of document.querySelectorAll(".admin-record[data-user-id]")){
      // T-27: irreversible anonymization is available only after the customer is opened in its own detail view.
      if(!card.closest(".admin-customer-detail")){
        const oldButton=card.querySelector(".admin-customer-anonymize");if(oldButton)oldButton.remove();
        const oldForm=card.querySelector(".admin-customer-anonymize-form");if(oldForm)oldForm.remove();
        continue;
      }
      if(card.querySelector(".admin-customer-anonymize"))continue;
      const userId=card.dataset.userId;
      const button=el("button","button admin-detail-button admin-customer-anonymize",L("anonymize"));button.type="button";
      button.addEventListener("click",()=>{
        if(card.querySelector(".admin-customer-anonymize-form"))return;
        const form=el("form","admin-customer-anonymize-form");
        form.append(el("p","admin-note",L("anonymizeNote")));
        const reason=document.createElement("input");reason.type="text";reason.required=true;reason.maxLength=500;reason.placeholder=L("reason");
        const confirm=el("button","button button-gold",L("confirmAnonymize"));confirm.type="submit";form.append(reason,confirm);
        form.addEventListener("submit",async e=>{
          e.preventDefault();confirm.disabled=true;
          try{await edge("customer_anonymize",{user_id:userId,reason:reason.value});status(form,L("anonymized"));root.location.reload();}
          catch{status(form,L("error"),true);confirm.disabled=false;}
        });
        card.append(form);
      });
      card.append(button);
    }
  }
  async function mount() {
    if(mountBusy){mountAgain=true;return;} mountBusy=true;
    try{
      const rootEl=document.getElementById("adminRoot");if(!rootEl||!cfg.url||!cfg.anonKey)return;
      try{await detectRole();}catch{return;}
      if(role==="admin"){
        const host=rootEl.querySelector(".admin-workspace");
        if(host&&!host.querySelector("#adminTeamPanel"))buildTeamPanel(host);
        enhanceCustomers();
      }else if(role==="manager"){
        const host=rootEl.querySelector("#managerOperations");
        if(host)await mountManager(host);
      }
    } finally {mountBusy=false;if(mountAgain){mountAgain=false;mount();}}
  }
  function observe() {
    const rootEl=document.getElementById("adminRoot");if(!rootEl||rootEl===lastRoot)return;
    lastRoot=rootEl;
    new MutationObserver(()=>{if(!busy)mount();}).observe(rootEl,{childList:true,subtree:true});
    mount();
  }
  if(typeof module!=="undefined"&&module.exports){module.exports={makePassword,PW,PW_MIN};return;}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",observe);else observe();
  new MutationObserver(observe).observe(document.documentElement,{childList:true,subtree:true});
})(typeof window!=="undefined"?window:globalThis);
