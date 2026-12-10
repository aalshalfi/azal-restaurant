const translations = {
 en: {kAppTitle:"Kitchen sign-in",kAppSub:"Sign in once. This tablet keeps you signed in.",kAppStay:"Stays signed in on this tablet",kAppShow:"Show",kAppHide:"Hide",kAppKitchen:"Kitchen",kAppPrinterReady:"Printer ready",kAppPrinterCheck:"Printer: check settings",kAppVersion:"App {v}",tipLine:"Tip",sheetDetails:"Your details",noteAdd:"+ Add a note for the kitchen",pickupKeptGone:"The time you chose has passed, so we picked the nearest one.",ptsUseLine:"Use points",ptsUsing:"Use points · {amount}",ptsHave:"You have {points}",ptsHaveUsing:"You have {points} · using {used}",ptsLess:"Use {amount} less",ptsMore:"Use {amount} more",payTotal:"Place order and pay {total}",authForgot:"Forgot password?",authResetKicker:"Forgot password",authResetTitle:"Reset your password.",authResetIntro:"Enter your Majlis email. We send a link that lets you choose a new password.",authResetSend:"Email me a reset link",authResetSent:"Check your email. If a Majlis account uses {email}, a reset link is on its way. It works for one hour.",authBackSignIn:"Back to sign in",authNewTitle:"Choose a new password.",authNewIntro:"You opened the link from your email.",authNewPassword:"New password (8 characters or more)",authNewPassword2:"Type it again",authNewSave:"Save and sign in",authNewMismatch:"The two passwords are not the same.",authNewSaved:"Password saved. You are signed in.",authResetInvalid:"That reset link has expired or was already used. Ask for a new one below.",storyTitleA:"A Yemeni table,",storyTitleB:"far from Yemen.",memberTitleA:"Be one of",memberTitleB:"our regulars.",reserveTitleA:"Book",reserveTitleB:"a table.",storyIntroV2:"For people who miss this food, and for people about to taste it for the first time.",cook1T:"The long way",cook1:"Mandi and haneeth are never rushed.",cook2T:"One big plate",cook2:"Served to the middle of the table.",cook3T:"A calm room",cook3:"Quiet enough to talk and stay.",majlisTextV2:"In a Yemeni home the majlis is where guests are welcomed. Ours is free: points on every pickup.",memberIntroV2:"Free to join. Points on every pickup, used on a later meal.",memberExample:"Example",memberCupsLine:"One cup for every order you collect. Our first 100 members are founding members.",photoCreditsV2:"Dish photos are AZAL’s own; the home page photo is illustrative.",ariaFooterNav:"Footer",heroTextV2:"Mandi, haneeth, salta and fahsa, cooked the way they are at home.",heroOrder:"Order pickup",heroReserve:"Book a table",hoursToday:"Hours today · {hours}",hoursWeek:"Mon–Fri 11:00–21:00 · Sat 12:00–22:00 · Sun 12:00–21:00",hoursWeekFrom:"{hours}",picksTitle:"Start here",picksMore:"Full menu",pickOffer:"Special offer",pickFrom:"from {price}",pickAdd:"Add {dish}",pickChoose:"Choose options for {dish}",reorderMissing:"Not on today’s menu, so it was left out: {dishes}.",reorderChanged:"Some choices are no longer offered. Check them before you pay: {dishes}.",reorderAdded:"Added to your order: {dishes}.",reorderFailed:"We couldn’t open this order. Try again.",reorderNothing:"None of these dishes are on today’s menu.",mjHi:"Hi, {name}",mjWorth:"Your points take {amount} off today",mjUsePoints:"Use your points at checkout.",mjDetails:"Details",mjHide:"Hide details",offersTitle:"Offers from AZAL",offersEmail:"Offers by email",offersEmailSub:"New dishes and Majlis rewards",offersSms:"Offers by text",offersSmsSub:"Short and rare",offersNoPhone:"Add a mobile number first.",offersFailed:"That did not save. Try again.",offersNote:"Your choice. Turn it off at any time.",mcardPanel:"Membership card",soldOut:"Sold out",soldOutInCart:"A dish in your tray has just sold out. Remove it to continue.",goneFromTray:"Not available right now, so we took it out of your order: {dishes}.",pausedBanner:"We’re not taking orders right now. Ordering reopens at {time}.",menuLoading:"Bringing the menu…",menuUnavailable:"The menu could not be loaded. Refresh the page to try again.",
  authClaimed:"We added {points} points from your earlier orders.",
  authClaimFailed:"We couldn’t collect points from your earlier orders just now. They are kept for you.",
  authClaimRetry:"Try again",
  authErrInvalidEmail:"Please check your email address.",
  authErrMissingEmail:"Enter your email.",
  authErrCode:"That code didn’t work or has expired. Try again or send a new one.",
  authUseCode:"Sign in with an email link instead",
  authUsePassword:"Use a password instead",
  authCodeNote:"For members who already have an account. New here? Join with your name, email, mobile and a password.",
  authCodeChange:"Use another email",
  authCodeWait:"Please wait a minute before asking for another link.",
  authCodeResent:"We sent you a new link.",
  authCodeResend:"Send a new link",
  authCodeVerify:"Continue",
  authCodeLabel:"Code from the email",
  authLinkSent:"We emailed a sign-in link to {email}. Open that email on this device and tap the link. It works for a few minutes.",authCodeSent:"We emailed {email}. Enter the code below, or tap the link in the email. It works for a few minutes.",
  authLinkInvalid:"That sign-in link has expired or was already used. Ask for a new one below.",
  authCodeSend:"Email me a sign-in link",
  authCodeTitle:"Sign in or join with your email.",
  authErrGeneric:"Something went wrong. Please try again.",
  authErrNetwork:"No connection. Check your network and try again.",
  authErrRate:"Too many tries. Wait a minute and try again.",
  authErrWeak:"Choose a longer password (8 characters or more).",
  authErrClosed:"Joining isn’t open yet.",
  authErrExists:"This email already has an account. Sign in instead.",
  authErrConfirm:"Please confirm your email first, then sign in.",
  authErrCredentials:"That email and password don’t match.",
  authErrMissing:"Enter your email and a password.",
  authCheckEmail:"Check your email to confirm your account, then sign in.",
  authSignOut:"Sign out",
  authPreviewNote:"Points from your paid, collected orders appear here.",
  authSettingUp:"Setting up your account…",
  authMemberNone:"Signed in; membership is being activated",
  authMemberActive:"Member",
  authHello:"Welcome, {name}.",
  authPrivacy:"We use your email only for your Majlis account. No payment details are asked for.",
  authHaveAccount:"Already a member? Sign in",
  authNoAccount:"New here? Join Majlis",
  authPassword:"Password (8 characters or more)",
  authName:"Your name",authPhone:"Mobile number",authErrName:"Please add your name.",authErrPhone:"Please check your mobile number (10 digits, or + and country code).",authDetails:"Your details",authEdit:"Edit my details",authSave:"Save",authCancel:"Cancel",authSaved:"Saved.",authEmailChangeSent:"Saved. To change your email, open the confirmation we sent to {email}.",authProfileFailed:"Your name and mobile were not saved.",authEmailFailed:"Your email was not changed.",authJoinLocked:"This is your order’s email: the points from that order join your account when you confirm it.",authMemberNo:"Membership no.",authMemberSince:"Member since",authBarcode:"Membership barcode {number}",authCardNext:"{points} more points to {amount} off",authFounder:"Founding member",authFounderNote:"You are one of our first 100 members. Founding members earn 30% extra points on every order, for life. The bonus starts when Majlis points open in full at launch.",authNotSet:"Not added yet",authEmailLabel:"Email",authEditUnavailable:"Editing your details opens soon.",authEmail:"Email",
  authJoinTitle:"Join Majlis AZAL.",
  authSignInTitle:"Welcome back.",
  navMajlisMine:"My Majlis",
  ritualClose:"In Yemen the meal ends when the talk does, not when the plates are empty.",
  ritualJuice:"End with something cold: the mango juice.",
  ritualChai:"Finish with Adeni chai, poured hot, and take your time.",
  ritualBread:"Keep the sahawiq close: a little on the bread with every bite.",
  ritualPlatter:"Put the platter in the middle of the table; everyone eats from the same plate.",
  ritualStew:"Start with the stew while it still bubbles: tear the bread and scoop, no spoon needed.",
  ritualDraft:"Draft serving guide, to be confirmed by our kitchen.",
  ritualTitle:"Eat it the Yemeni way",
  nfText:"The link may be old or mistyped. Everything else is still here.",
  nfTitle:"This page isn’t on the menu.",
  storyMapKicker:"THE MAP",
  title_404:"Page not found · AZAL",
  title_reserve:"Book a table · AZAL",
  title_member:"Majlis · AZAL",
  title_story:"Our story · AZAL",
  title_menu:"Menu · AZAL",
  title_home:"AZAL · Yemeni kitchen",
  reserveMeanwhile:"See the menu meanwhile",
  reserveNotice:"Booking is not open yet. Nothing on this page books a table or collects your details.",
  reserveDeposit:"No deposit to book.",
  reserveHow3:"We confirm by email; the same email lets you cancel.",
  reserveHow2:"Leave your name, mobile number and email. Nothing else.",
  reserveHow1:"Choose the day, the time and how many of you are coming.",
  reserveHowTitle:"How booking will work",
  reserveSoon:"OPENING SOON",
  reserveIntro:"Come and sit with us: the majlis way, around shared plates. Online booking opens soon.",
  reserveTitle:"Book a table",
  reserveKicker:"TABLES",
  navReserve:"Reserve",
  pickupSlotsLabel:"Pickup times",
  pickupChosen:"Pickup preview: {time}.",
  pickupBeforeOpen:"We open at {time}.",pickupNone:"Pickup orders are closed today and tomorrow.",
  pickupClosedToday:"We’ve closed for orders today. Order now for pickup {day} from {time}.",
  pickupTomorrow:"tomorrow",
  pickupTz:"Times are Toronto time.",
  pickupMore:"Show more times",
  pickupLaterTomorrow:"Choose another time",
  pickupLater:"Later today",
  pickupAsap:"As soon as possible · ready about {time}",
  pickupTitle:"Pickup time",
  sufraSummary:"Not sure where to start? Pick a mood",
  skipLink:"Skip to content",
  ariaHome:"AZAL home",
  ariaCloseCart:"Close cart",
  ariaClose:"Close",
  ariaFilter:"Filter menu by category",
  ariaMainNav:"Main navigation",
  ariaOpenNav:"Open navigation",
  ariaHeroImage:"Traditional Yemeni rice and lamb feast",
  ariaYourOrder:"Your order",
  altLogo:"AZAL Restaurant",
  altLogoFooter:"AZAL \u2014 Yemeni Kitchen",
  altChai:"Illustrative Adeni chai",
  altFahsa:"Illustrative Yemeni Fahsa",
  altMandi:"Illustrative Yemeni rice and lamb dish",
  sayIt:"Say it",
  signatureMore:"See the full menu",
  sfnSummary:"Ordering for a group? Build a spread",
  sfnTitle:"How many at the table?",
  sfnIntro:"In Yemen a meal is set out to share. Pick the number of guests and we suggest a full spread from the menu. Change anything before you add it.",
  sfnGroup:"Number of guests",
  sfnGuests:"guests",
  sfnNote:"A suggestion from the example menu; portions are illustrative.",
  sfnTotal:"Spread total",
  sfnAdd:"Add the spread to my order",
  sfnAdded:"Added the spread for {n}: {count} items.",
  sfnEmpty:"Nothing left in the spread. Pick a table size to start again.",
  navHome:"Home",
  navMenu:"Menu",
  navStory:"Our story",
  navVisit:"Visit",
  navMajlis:"Majlis",
  cartButton:"Your order",
  stickyCartLabel:"View your order",
  signatureKicker:"WHERE TO BEGIN",
  signatureTitle:"Three dishes, three regions.",
  signatureIntro:"A first taste of the menu. Each dish comes from a different corner of Yemen.",
  signatureLabel:"EXAMPLE DISH",
  signatureMandi:"Lamb mandi",
  signatureMandiText:"Hadramaut · lamb and rice cooked together, slow and smoky.",
  signatureFahsa:"Fahsa",
  signatureFahsaText:"Sana’a · a meat stew that arrives sizzling in a stone pot.",
  signatureChai:"Adeni chai",
  signatureChaiText:"Aden · black tea, milk and warm spice.",
  storyTeaserLink:"Read our story",
  menuPageTitle:"The AZAL menu.",
  menuPageIntro:"A sample of Yemeni dishes, made for discovery. All dishes and prices are illustrative only.",
  storyPageKicker:"OUR STORY",
  storyPageTitle:"A Yemeni table, far from Yemen.",
  storyPageIntro:"AZAL is a Yemeni restaurant for people who miss this food, and for people about to taste it for the first time.",
  storyValuesKicker:"HOW WE COOK",
  storyValuesTitle:"Slowly, and for sharing.",
  storyValuesText:"Most of these dishes cannot be rushed. We cook them the long way, serve them on plates meant for the middle of the table, and keep the room calm enough to talk.",
  majlisKicker:"THE MAJLIS",
  majlisTitle:"A place kept for you.",
  majlisText:"In a Yemeni home, the majlis is the room where guests are welcomed. Majlis AZAL will be our membership for regulars: points on your orders, and a few things kept for our first members. It opens soon.",
  memberKicker:"MAJLIS AZAL",
  memberTitle:"Be one of our regulars.",
  memberIntro:"Majlis AZAL is free. Join with your email, earn points every time you pick up an order, and use them on a later meal.",
  memberDemo:"OPENING SOON",
  memberCardKicker:"YOUR MAJLIS",
  memberStatusLabel:"Membership",
  memberStatusValue:"Opens soon",
  memberPointsLabel:"Points",
  memberPointsValue:"—",
  memberSoonTitle:"The Majlis opens its doors soon.",memberNotice:"Sign-up is not open yet. Nothing on this page creates an account or asks for your details.",
  memberSignIn:"Sign in",
  memberJoin:"Join Majlis",
  memberDisabled:"Opens soon",
  heroBottom:"YEMENI ROOTS · CANADIAN FUTURE",
  heroEyebrow:"YEMENI KITCHEN · PICKUP & TABLES",
  heroTitle:"Slow-cooked Yemen,",
  heroTitleEm:"shared at your table.",
  heroText:"Mandi from Hadramaut, saltah from Sana’a, chai from Aden. Order ahead for pickup, or come and sit with us.",
  heroMenu:"See the menu",
  heroStory:"Our story",
  sampleNote:"PREVIEW · DISHES AND PRICES ARE EXAMPLES",
  storyKicker:"THE IDEA",
  storyTitle:"In Yemen, a guest",
  storyTitleEm:"is never served alone.",
  storyText:"Yemeni meals come on large plates in the middle of the table, and everyone reaches in. AZAL is built around that habit: dishes made to be shared, and a room where you can stay a while.",
  menuKicker:"THE MENU",
  menuHoursToday:"Today {open}–{close}",
  hoursOpen:"Open now · until {time}",
  photoSoon:"Photo coming soon",
  addDish:"Add {dish}",
  feeds:"Feeds {a}–{b}",
  drinkIncluded:"Drink included",
  priceFrom:"from",
  dishCountOne:"1 dish",
  dishCount:"{n} dishes",
  menuSectionsLabel:"Menu sections",
  menuTitle:"Made to",
  menuTitleEm:"share.",
  menuIntro:"Pickup in Ottawa. Prices in CAD, before tax.",
  demoLabel:"EXAMPLE MENU · EXAMPLE PRICES",
  searchLabel:"Search the menu",
  searchPlaceholder:"Dish or ingredient",
  catAll:"All",
  catRice:"Rice & meat",
  catTraditional:"Stews",
  catSides:"Small plates",
  catDrinks:"Drinks",
  sufraKicker:"NOT SURE WHERE TO START?",
  sufraTitle:"Pick a mood,",
  sufraTitleEm:"we’ll point the way.",
  sufraIntro:"Three easy ways into the menu.",
  sufraGroup:"Ways into the menu",
  sufraWarm:"Something warm",
  sufraWarmCopy:"Stews from the highlands",
  sufraRice:"Rice and meat",
  sufraRiceCopy:"Mandi and haneeth",
  sufraSides:"Small plates",
  sufraSidesCopy:"Bread, sahawiq, hummus",
  sufraStatusInitial:"Choose one to jump to that part of the menu.",
  sufraStatusTraditional:"Showing stews and traditional dishes.",
  sufraStatusRice:"Showing rice and meat dishes.",
  sufraStatusSides:"Showing small plates and sides.",
  visitKicker:"VISIT",
  visitTitle:"Come and eat with us.",
  visitText:"We are getting ready to open in Orléans. The street address will be posted here once confirmed.",
  visitCard:"AZAL",
  visitCardTitle:"One room,",
  visitCardTitle2:"one warm welcome.",
  locationLabel:"Where",
  toAnnounce:"Address coming soon",
  addressLabel:"Phone",
  reservePhone:"Questions, or a group larger than ten? Call us:",
  comingSoon:"Coming soon",
  hoursLabel:"Hours",
  footerTagline:"Yemeni food, made to share.",
  footerLegal:"AZAL · Yemeni restaurant",visitDirections:"Directions",visitCall:"Call",visitTextOpen:"Order ahead and pick up at the counter, or book a table.",
  photoCreditsLabel:"Photos are illustrative, not AZAL’s own. Credits:",
  cartKicker:"YOUR ORDER",
  cartTitle:"For pickup",
  subtotal:"Subtotal",hst:"HST (13%)",total:"Total",pointsLine:"Majlis points",
  cartDisclaimer:"Preview only: nothing is sent or charged.",
  cartDisclaimerTest:"Test mode: orders are real, payment uses test cards only. No real payment is made.",
  menuIntroTest:"Pickup in Ottawa. Prices in CAD, before tax. Test mode: pay with a test card; no real money moves.",
  checkoutButton:"Continue",
  demoOnly:"PREVIEW",
  checkoutTitle:"Almost there.",
  checkoutText:"This preview does not send your order to the kitchen or take payment.",
  demoPickupOnly:"Nothing you choose here is sent, stored or charged.",
  placeDemo:"See the preview",
  add:"Add",
  added:"Added",
  noResults:"No dish matches that. Try another word or show all dishes.",
  emptyCart:"Nothing here yet. The menu is a good place to start.",
  each:"each",
  removeOne:"Remove one",
  addOne:"Add one",
  thankYou:"Preview",
  demoContains:"Your order would include",
  items:"item(s)",
  notSent:"Nothing was sent to the restaurant.",
  cartLive:"Added to your order: {dish}.",
  cartLiveRemoved:"Removed from your order: {dish}.",
  menuH1:"AZAL menu",
  storyP1Title:"Where the food comes from",
  storyP1:"Yemen’s cooking changes with its land: rice and slow-roasted meat in Hadramaut, stone-pot stews in the highlands around Sana’a, spiced tea in the port of Aden, fruit from the Red Sea plain. Our menu follows that map.",
  memberFounding:"Our first 100 members will be marked as founding members.",
  memberHow1:"Join once with your email.",
  memberHow2:"Order for pickup; points are added once your order is paid and collected.",
  memberHow3:"Use your points on a later order."
 },
 fr: {kAppTitle:"Connexion cuisine",kAppSub:"Connectez-vous une fois. Cette tablette garde la session.",kAppStay:"Reste connecté sur cette tablette",kAppShow:"Afficher",kAppHide:"Masquer",kAppKitchen:"Cuisine",kAppPrinterReady:"Imprimante prête",kAppPrinterCheck:"Imprimante : vérifier",kAppVersion:"App {v}",tipLine:"Pourboire",sheetDetails:"Vos coordonnées",noteAdd:"+ Ajouter une note pour la cuisine",pickupKeptGone:"L’heure choisie est passée : nous avons pris la plus proche.",ptsUseLine:"Utiliser des points",ptsUsing:"Utiliser des points · {amount}",ptsHave:"Vous avez {points}",ptsHaveUsing:"Vous avez {points} · {used} utilisés",ptsLess:"Utiliser {amount} de moins",ptsMore:"Utiliser {amount} de plus",payTotal:"Commander et payer {total}",authForgot:"Mot de passe oublié ?",authResetKicker:"Mot de passe oublié",authResetTitle:"Réinitialisez votre mot de passe.",authResetIntro:"Entrez le courriel de votre Majlis. Nous envoyons un lien pour choisir un nouveau mot de passe.",authResetSend:"Envoyez-moi un lien",authResetSent:"Vérifiez vos courriels. Si un compte Majlis utilise {email}, un lien est en route. Il est valable une heure.",authBackSignIn:"Retour à la connexion",authNewTitle:"Choisissez un nouveau mot de passe.",authNewIntro:"Vous avez ouvert le lien reçu par courriel.",authNewPassword:"Nouveau mot de passe (8 caractères ou plus)",authNewPassword2:"Retapez-le",authNewSave:"Enregistrer et me connecter",authNewMismatch:"Les deux mots de passe ne sont pas identiques.",authNewSaved:"Mot de passe enregistré. Vous êtes connecté.",authResetInvalid:"Ce lien a expiré ou a déjà servi. Demandez-en un nouveau ci-dessous.",storyTitleA:"Une table yéménite,",storyTitleB:"loin du Yémen.",memberTitleA:"Devenez",memberTitleB:"un habitué.",reserveTitleA:"Réserver",reserveTitleB:"une table.",storyIntroV2:"Pour ceux à qui cette cuisine manque, et pour ceux qui vont la découvrir.",cook1T:"Le temps qu’il faut",cook1:"Le mandi et le haneeth ne se pressent pas.",cook2T:"Un grand plat",cook2:"Servi au centre de la table.",cook3T:"Une salle calme",cook3:"Assez calme pour parler et rester.",majlisTextV2:"Dans une maison yéménite, le majlis est la pièce où l’on reçoit. Le nôtre est gratuit : des points à chaque commande à emporter.",memberIntroV2:"Inscription gratuite. Des points à chaque commande à emporter, utilisés sur un prochain repas.",memberExample:"Exemple",memberCupsLine:"Une tasse pour chaque commande récupérée. Nos 100 premiers membres sont membres fondateurs.",photoCreditsV2:"Les photos des plats sont celles d’AZAL ; la photo de l’accueil est une illustration.",ariaFooterNav:"Pied de page",heroTextV2:"Mandi, haneeth, salta et fahsa, cuisinés comme à la maison.",heroOrder:"Commander pour emporter",heroReserve:"Réserver une table",hoursToday:"Heures aujourd’hui · {hours}",hoursWeek:"Lun–ven 11 h–21 h · sam 12 h–22 h · dim 12 h–21 h",hoursWeekFrom:"{hours}",picksTitle:"Pour commencer",picksMore:"Tout le menu",pickOffer:"Offre spéciale",pickFrom:"à partir de {price}",pickAdd:"Ajouter {dish}",pickChoose:"Choisir les options de {dish}",reorderMissing:"Pas au menu aujourd’hui, donc retiré : {dishes}.",reorderChanged:"Certains choix ne sont plus offerts. Vérifiez-les avant de payer : {dishes}.",reorderAdded:"Ajouté à votre commande : {dishes}.",reorderFailed:"Impossible d’ouvrir cette commande. Réessayez.",reorderNothing:"Aucun de ces plats n’est au menu aujourd’hui.",mjHi:"Bonjour, {name}",mjWorth:"Vos points retirent {amount} aujourd’hui",mjUsePoints:"Utilisez vos points au paiement.",mjDetails:"Détails",mjHide:"Masquer les détails",offersTitle:"Offres d’AZAL",offersEmail:"Offres par courriel",offersEmailSub:"Nouveaux plats et récompenses Majlis",offersSms:"Offres par texto",offersSmsSub:"Courtes et rares",offersNoPhone:"Ajoutez d’abord un numéro de cellulaire.",offersFailed:"Ce choix n’a pas été enregistré. Réessayez.",offersNote:"C’est votre choix. Désactivez-le à tout moment.",mcardPanel:"Carte de membre",soldOut:"Épuisé",soldOutInCart:"Un plat de votre plateau vient d’être épuisé. Retirez-le pour continuer.",goneFromTray:"Plus disponible pour le moment, nous l’avons retiré de votre commande : {dishes}.",pausedBanner:"Nous ne prenons pas de commandes pour le moment. Reprise à {time}.",menuLoading:"Chargement du menu…",menuUnavailable:"Le menu n’a pas pu être chargé. Actualisez la page pour réessayer.",
  authClaimed:"Nous avons ajouté {points} points de vos commandes précédentes.",
  authClaimFailed:"Nous n’avons pas pu récupérer les points de vos commandes précédentes pour l’instant. Ils vous sont gardés.",
  authClaimRetry:"Réessayer",
  authErrInvalidEmail:"Veuillez vérifier votre adresse courriel.",
  authErrMissingEmail:"Entrez votre courriel.",
  authErrCode:"Ce code ne fonctionne pas ou a expiré. Réessayez ou demandez-en un nouveau.",
  authUseCode:"Se connecter par un lien envoyé par courriel",
  authUsePassword:"Utiliser un mot de passe",
  authCodeNote:"Pour les membres qui ont déjà un compte. Nouveau ? Inscrivez-vous avec votre nom, votre courriel, votre cellulaire et un mot de passe.",
  authCodeChange:"Utiliser un autre courriel",
  authCodeWait:"Attendez une minute avant de demander un autre lien.",
  authCodeResent:"Nous vous avons envoyé un nouveau lien.",
  authCodeResend:"Envoyer un nouveau lien",
  authCodeVerify:"Continuer",
  authCodeLabel:"Code reçu par courriel",
  authLinkSent:"Nous avons envoyé un lien de connexion à {email}. Ouvrez ce courriel sur cet appareil et touchez le lien. Il est valable quelques minutes.",authCodeSent:"Nous avons écrit à {email}. Saisissez le code ci-dessous ou touchez le lien dans le courriel. Il est valable quelques minutes.",
  authLinkInvalid:"Ce lien de connexion a expiré ou a déjà servi. Demandez-en un nouveau ci-dessous.",
  authCodeSend:"Recevoir un lien de connexion",
  authCodeTitle:"Connectez-vous ou rejoignez-nous avec votre courriel.",
  authErrGeneric:"Un problème est survenu. Veuillez réessayer.",
  authErrNetwork:"Pas de connexion. Vérifiez votre réseau et réessayez.",
  authErrRate:"Trop d’essais. Attendez une minute et réessayez.",
  authErrWeak:"Choisissez un mot de passe plus long (8 caractères ou plus).",
  authErrClosed:"Les inscriptions ne sont pas encore ouvertes.",
  authErrExists:"Ce courriel a déjà un compte. Connectez-vous plutôt.",
  authErrConfirm:"Confirmez d’abord votre courriel, puis connectez-vous.",
  authErrCredentials:"Ce courriel et ce mot de passe ne correspondent pas.",
  authErrMissing:"Entrez votre courriel et un mot de passe.",
  authCheckEmail:"Vérifiez votre courriel pour confirmer votre compte, puis connectez-vous.",
  authSignOut:"Se déconnecter",
  authPreviewNote:"Les points de vos commandes payées et retirées apparaissent ici.",
  authSettingUp:"Préparation de votre compte…",
  authMemberNone:"Connecté ; adhésion en cours d’activation",
  authMemberActive:"Membre",
  authHello:"Bienvenue, {name}.",
  authPrivacy:"Votre courriel sert uniquement à votre compte Majlis. Aucune donnée de paiement n’est demandée.",
  authHaveAccount:"Déjà membre ? Se connecter",
  authNoAccount:"Nouveau ? Rejoindre le Majlis",
  authPassword:"Mot de passe (8 caractères ou plus)",
  authName:"Votre nom",authPhone:"Numéro de cellulaire",authErrName:"Veuillez indiquer votre nom.",authErrPhone:"Vérifiez votre numéro de cellulaire (10 chiffres, ou + et l’indicatif du pays).",authDetails:"Vos coordonnées",authEdit:"Modifier mes coordonnées",authSave:"Enregistrer",authCancel:"Annuler",authSaved:"Enregistré.",authEmailChangeSent:"Enregistré. Pour changer votre courriel, ouvrez la confirmation envoyée à {email}.",authProfileFailed:"Votre nom et votre cellulaire n’ont pas été enregistrés.",authEmailFailed:"Votre courriel n’a pas été modifié.",authJoinLocked:"C’est le courriel de votre commande : les points de cette commande rejoignent votre compte dès que vous le confirmez.",authMemberNo:"N° de membre",authMemberSince:"Membre depuis",authBarcode:"Code-barres de membre {number}",authCardNext:"Encore {points} points pour {amount} de rabais",authFounder:"Membre fondateur",authFounderNote:"Vous faites partie de nos 100 premiers membres. Les membres fondateurs reçoivent 30 % de points en plus sur chaque commande, à vie. Ce bonus commence à l’ouverture complète des points Majlis, au lancement.",authNotSet:"Pas encore ajouté",authEmailLabel:"Courriel",authEditUnavailable:"La modification de vos coordonnées ouvre bientôt.",authEmail:"Courriel",
  authJoinTitle:"Rejoignez le Majlis AZAL.",
  authSignInTitle:"Bon retour.",
  navMajlisMine:"Mon Majlis",
  ritualClose:"Au Yémen, le repas finit quand la conversation s’arrête, pas quand les plats sont vides.",
  ritualJuice:"Finissez sur une note fraîche : le jus de mangue.",
  ritualChai:"Terminez par le thé adéni, servi bien chaud, sans vous presser.",
  ritualBread:"Gardez le sahawiq à portée : un peu sur le pain à chaque bouchée.",
  ritualPlatter:"Posez le plat au centre de la table ; chacun se sert dans le même plat.",
  ritualStew:"Commencez par le ragoût encore bouillant : déchirez le pain et saucez, sans cuillère.",
  ritualDraft:"Guide de service provisoire, à confirmer par notre cuisine.",
  ritualTitle:"À la yéménite",
  nfText:"Le lien est peut-être ancien ou mal saisi. Tout le reste est toujours là.",
  nfTitle:"Cette page n’est pas au menu.",
  storyMapKicker:"LA CARTE",
  title_404:"Page introuvable · AZAL",
  title_reserve:"Réserver · AZAL",
  title_member:"Majlis · AZAL",
  title_story:"Notre histoire · AZAL",
  title_menu:"Menu · AZAL",
  title_home:"AZAL · Cuisine yéménite",
  reserveMeanwhile:"Voir le menu en attendant",
  reserveNotice:"Les réservations ne sont pas encore ouvertes. Rien sur cette page ne réserve une table ni ne recueille vos coordonnées.",
  reserveDeposit:"Aucun dépôt pour réserver.",
  reserveHow3:"Nous confirmons par courriel ; ce même courriel permet d’annuler.",
  reserveHow2:"Laissez votre nom, votre numéro mobile et votre courriel. Rien d’autre.",
  reserveHow1:"Choisissez le jour, l’heure et le nombre de personnes.",
  reserveHowTitle:"Comment réserver",
  reserveSoon:"OUVERTURE PROCHAINE",
  reserveIntro:"Venez vous asseoir avec nous, à la manière du majlis, autour de plats partagés. La réservation en ligne ouvre bientôt.",
  reserveTitle:"Réserver une table",
  reserveKicker:"RÉSERVATIONS",
  navReserve:"Réserver",
  pickupSlotsLabel:"Horaires de retrait",
  pickupChosen:"Retrait (aperçu) : {time}.",
  pickupBeforeOpen:"Nous ouvrons à {time}.",pickupNone:"Les commandes pour emporter sont fermées aujourd’hui et demain.",
  pickupClosedToday:"Les commandes sont fermées pour aujourd’hui. Commandez maintenant pour un retrait {day} dès {time}.",
  pickupTomorrow:"demain",
  pickupTz:"Heures de Toronto.",
  pickupMore:"Plus d’horaires",
  pickupLaterTomorrow:"Choisir une autre heure",
  pickupLater:"Plus tard aujourd’hui",
  pickupAsap:"Dès que possible · prêt vers {time}",
  pickupTitle:"Heure de retrait",
  sufraSummary:"Vous hésitez ? Choisissez une envie",
  skipLink:"Aller au contenu",
  ariaHome:"Accueil AZAL",
  ariaCloseCart:"Fermer la commande",
  ariaClose:"Fermer",
  ariaFilter:"Filtrer le menu par catégorie",
  ariaMainNav:"Navigation principale",
  ariaOpenNav:"Ouvrir le menu",
  ariaHeroImage:"Festin yéménite traditionnel de riz et d’agneau",
  ariaYourOrder:"Votre commande",
  altLogo:"Restaurant AZAL",
  altLogoFooter:"AZAL — Cuisine yéménite",
  altChai:"Thé adéni (photo d’illustration)",
  altFahsa:"Fahsa yéménite (photo d’illustration)",
  altMandi:"Riz et agneau yéménites (photo d’illustration)",
  sayIt:"Prononcez",
  signatureMore:"Voir tout le menu",
  sfnSummary:"Vous commandez pour un groupe ? Composez une sufra",
  sfnTitle:"Combien êtes-vous à table ?",
  sfnIntro:"Au Yémen, le repas se partage. Choisissez le nombre de convives et nous proposons une table complète tirée du menu. Modifiez ce que vous voulez avant de l’ajouter.",
  sfnGroup:"Nombre de convives",
  sfnGuests:"personnes",
  sfnNote:"Une suggestion tirée du menu d’exemple ; les portions sont indicatives.",
  sfnTotal:"Total de la sufra",
  sfnAdd:"Ajouter la sufra à ma commande",
  sfnAdded:"Sufra pour {n} ajoutée : {count} articles.",
  sfnEmpty:"Il ne reste rien dans la sufra. Choisissez un nombre de convives pour recommencer.",
  navHome:"Accueil",
  navMenu:"Menu",
  navStory:"Notre histoire",
  navVisit:"Nous trouver",
  navMajlis:"Majlis",
  cartButton:"Votre commande",
  stickyCartLabel:"Voir la commande",
  signatureKicker:"PAR OÙ COMMENCER",
  signatureTitle:"Trois plats, trois régions.",
  signatureIntro:"Un premier aperçu du menu. Chaque plat vient d’une région différente du Yémen.",
  signatureLabel:"PLAT D’EXEMPLE",
  signatureMandi:"Mandi d’agneau",
  signatureMandiText:"Hadramaout · agneau et riz cuits ensemble, lentement, au goût fumé.",
  signatureFahsa:"Fahsa",
  signatureFahsaText:"Sanaa · un ragoût de viande servi bouillant dans une marmite en pierre.",
  signatureChai:"Thé adéni",
  signatureChaiText:"Aden · thé noir, lait et épices douces.",
  storyTeaserLink:"Lire notre histoire",
  menuPageTitle:"Le menu AZAL.",
  menuPageIntro:"Un aperçu de plats yéménites. Tous les plats et prix sont donnés à titre illustratif.",
  storyPageKicker:"NOTRE HISTOIRE",
  storyPageTitle:"Une table yéménite, loin du Yémen.",
  storyPageIntro:"AZAL est un restaurant yéménite pour ceux à qui cette cuisine manque, et pour ceux qui vont la découvrir.",
  storyValuesKicker:"NOTRE FAÇON DE CUISINER",
  storyValuesTitle:"Lentement, et pour partager.",
  storyValuesText:"La plupart de ces plats ne se pressent pas. Nous les cuisinons longuement, les servons sur des plats faits pour le centre de la table, et gardons la salle assez calme pour parler.",
  majlisKicker:"LE MAJLIS",
  majlisTitle:"Une place gardée pour vous.",
  majlisText:"Dans une maison yéménite, le majlis est la pièce où l’on reçoit les invités. Majlis AZAL sera notre programme pour les habitués : des points sur vos commandes, et quelques attentions pour nos premiers membres. Ouverture prochaine.",
  memberKicker:"MAJLIS AZAL",
  memberTitle:"Devenez un habitué.",
  memberIntro:"Majlis AZAL est gratuit. Inscrivez-vous avec votre courriel, gagnez des points à chaque commande à emporter et utilisez-les sur un prochain repas.",
  memberDemo:"OUVERTURE PROCHAINE",
  memberCardKicker:"VOTRE MAJLIS",
  memberStatusLabel:"Adhésion",
  memberStatusValue:"Bientôt ouvert",
  memberPointsLabel:"Points",
  memberPointsValue:"—",
  memberSoonTitle:"Le Majlis ouvre bientôt ses portes.",memberNotice:"Les inscriptions ne sont pas encore ouvertes. Rien sur cette page ne crée de compte ni ne demande vos coordonnées.",
  memberSignIn:"Se connecter",
  memberJoin:"Rejoindre le Majlis",
  memberDisabled:"Bientôt ouvert",
  heroBottom:"RACINES YÉMÉNITES · AVENIR CANADIEN",
  heroEyebrow:"CUISINE YÉMÉNITE · À EMPORTER ET SUR PLACE",
  heroTitle:"Le Yémen, mijoté lentement,",
  heroTitleEm:"partagé à votre table.",
  heroText:"Le mandi de l’Hadramaout, la saltah de Sanaa, le thé d’Aden. Commandez à l’avance ou venez vous asseoir avec nous.",
  heroMenu:"Voir le menu",
  heroStory:"Notre histoire",
  sampleNote:"APERÇU · PLATS ET PRIX DONNÉS À TITRE D’EXEMPLE",
  storyKicker:"L’IDÉE",
  storyTitle:"Au Yémen, un invité",
  storyTitleEm:"n’est jamais servi seul.",
  storyText:"Au Yémen, les plats arrivent au centre de la table et chacun se sert. AZAL est né de cette habitude : des plats faits pour être partagés, et un lieu où l’on prend son temps.",
  menuKicker:"LE MENU",
  menuHoursToday:"Aujourd’hui {open}–{close}",
  hoursOpen:"Ouvert · jusqu’à {time}",
  photoSoon:"Photo à venir",
  addDish:"Ajouter {dish}",
  feeds:"Pour {a} à {b}",
  drinkIncluded:"Boisson incluse",
  priceFrom:"à partir de",
  dishCountOne:"1 plat",
  dishCount:"{n} plats",
  menuSectionsLabel:"Sections du menu",
  menuTitle:"Fait pour",
  menuTitleEm:"être partagé.",
  menuIntro:"À emporter à Ottawa. Prix en dollars canadiens, taxes en sus.",
  demoLabel:"MENU D’EXEMPLE · PRIX D’EXEMPLE",
  searchLabel:"Chercher dans le menu",
  searchPlaceholder:"Plat ou ingrédient",
  catAll:"Tout",
  catRice:"Riz et viande",
  catTraditional:"Ragoûts",
  catSides:"Petites assiettes",
  catDrinks:"Boissons",
  sufraKicker:"VOUS HÉSITEZ ?",
  sufraTitle:"Choisissez une envie,",
  sufraTitleEm:"on vous guide.",
  sufraIntro:"Trois façons simples d’entrer dans le menu.",
  sufraGroup:"Façons d’entrer dans le menu",
  sufraWarm:"Quelque chose de chaud",
  sufraWarmCopy:"Les ragoûts des hauts plateaux",
  sufraRice:"Riz et viande",
  sufraRiceCopy:"Mandi et haneeth",
  sufraSides:"Petites assiettes",
  sufraSidesCopy:"Pain, sahawiq, houmous",
  sufraStatusInitial:"Choisissez-en une pour aller à cette partie du menu.",
  sufraStatusTraditional:"Ragoûts et plats traditionnels affichés.",
  sufraStatusRice:"Plats de riz et de viande affichés.",
  sufraStatusSides:"Petites assiettes et accompagnements affichés.",
  visitKicker:"NOUS RENDRE VISITE",
  visitTitle:"Venez manger avec nous.",
  visitText:"Nous préparons l’ouverture à Orléans. L’adresse sera publiée ici dès qu’elle sera confirmée.",
  visitCard:"AZAL",
  visitCardTitle:"Une salle,",
  visitCardTitle2:"un accueil chaleureux.",
  locationLabel:"Où",
  toAnnounce:"Adresse à venir",
  addressLabel:"Téléphone",
  reservePhone:"Des questions, ou un groupe de plus de dix ? Appelez‑nous :",
  comingSoon:"À venir",
  hoursLabel:"Heures",
  footerTagline:"La cuisine yéménite, faite pour être partagée.",
  footerLegal:"AZAL · Restaurant yéménite",visitDirections:"Itinéraire",visitCall:"Appeler",visitTextOpen:"Commandez à l’avance et récupérez au comptoir, ou réservez une table.",
  photoCreditsLabel:"Photos d’illustration, ne provenant pas d’AZAL. Crédits :",
  cartKicker:"VOTRE COMMANDE",
  cartTitle:"À emporter",
  subtotal:"Sous-total",hst:"TVH (13 %)",total:"Total",pointsLine:"Points Majlis",
  cartDisclaimer:"Aperçu seulement : rien n’est envoyé ni facturé.",
  cartDisclaimerTest:"Mode test : les commandes sont réelles, le paiement se fait uniquement par carte test. Aucun paiement réel n’est effectué.",
  menuIntroTest:"À emporter à Ottawa. Prix en dollars canadiens, taxes en sus. Mode test : payez avec une carte test ; aucun paiement réel n’est effectué.",
  checkoutButton:"Continuer",
  demoOnly:"APERÇU",
  checkoutTitle:"Presque prêt.",
  checkoutText:"Cet aperçu n’envoie pas votre commande en cuisine et ne prélève aucun paiement.",
  demoPickupOnly:"Rien de ce que vous choisissez ici n’est envoyé, enregistré ni facturé.",
  placeDemo:"Voir l’aperçu",
  add:"Ajouter",
  added:"Ajouté",
  noResults:"Aucun plat ne correspond. Essayez un autre mot ou affichez tous les plats.",
  emptyCart:"Rien pour l’instant. Le menu est un bon point de départ.",
  each:"chacun",
  removeOne:"En retirer un",
  addOne:"En ajouter un",
  thankYou:"Aperçu",
  demoContains:"Votre commande comprendrait",
  items:"article(s)",
  notSent:"Rien n’a été envoyé au restaurant.",
  cartLive:"Ajouté à votre commande : {dish}.",
  cartLiveRemoved:"Retiré de votre commande : {dish}.",
  menuH1:"Menu AZAL",
  storyP1Title:"D’où vient cette cuisine",
  storyP1:"La cuisine du Yémen change avec ses paysages : riz et viandes rôties lentement dans l’Hadramaout, ragoûts en marmite de pierre sur les hauts plateaux autour de Sanaa, thé épicé dans le port d’Aden, fruits de la plaine de la mer Rouge. Notre menu suit cette carte.",
  memberFounding:"Nos 100 premiers membres porteront le titre de membre fondateur.",
  memberHow1:"Inscrivez-vous une fois avec votre courriel.",
  memberHow2:"Commandez à emporter ; les points sont ajoutés une fois la commande payée et retirée.",
  memberHow3:"Utilisez vos points sur une prochaine commande."
 }
,
 ar:{kAppTitle:"دخول المطبخ",kAppSub:"سجّل الدخول مرة واحدة ويبقى هذا التابلت مسجلاً.",kAppStay:"يبقى مسجلاً على هذا التابلت",kAppShow:"إظهار",kAppHide:"إخفاء",kAppKitchen:"المطبخ",kAppPrinterReady:"الطابعة جاهزة",kAppPrinterCheck:"الطابعة: راجع الإعدادات",kAppVersion:"النسخة {v}",tipLine:"إكرامية",sheetDetails:"بياناتك",noteAdd:"+ أضف ملاحظة للمطبخ",pickupKeptGone:"مضى الوقت الذي اخترته، فاخترنا أقرب وقت.",ptsUseLine:"استخدم النقاط",ptsUsing:"استخدم النقاط · {amount}",ptsHave:"رصيدك {points}",ptsHaveUsing:"رصيدك {points} · تستخدم {used}",ptsLess:"استخدم {amount} أقل",ptsMore:"استخدم {amount} أكثر",payTotal:"اطلب وادفع {total}",authForgot:"نسيت كلمة المرور؟",authResetKicker:"نسيت كلمة المرور",authResetTitle:"أعد تعيين كلمة المرور.",authResetIntro:"اكتب بريدك في المجلس، ونرسل لك رابطاً تختار به كلمة مرور جديدة.",authResetSend:"أرسل لي الرابط",authResetSent:"افتح بريدك. إن كان لـ {email} حساب في المجلس، فالرابط في طريقه إليك، وهو صالح لساعة واحدة.",authBackSignIn:"رجوع إلى تسجيل الدخول",authNewTitle:"اختر كلمة مرور جديدة.",authNewIntro:"فتحت الرابط الذي وصلك على بريدك.",authNewPassword:"كلمة المرور الجديدة (8 أحرف أو أكثر)",authNewPassword2:"اكتبها مرة أخرى",authNewSave:"احفظ وادخل",authNewMismatch:"كلمتا المرور غير متطابقتين.",authNewSaved:"حُفظت كلمة المرور، ودخلت حسابك.",authResetInvalid:"انتهت صلاحية رابط التعيين أو استُخدم من قبل. اطلب رابطاً جديداً أدناه.",storyTitleA:"سفرة يمنية،",storyTitleB:"بعيداً عن اليمن.",memberTitleA:"كُن",memberTitleB:"من أهل الدار.",reserveTitleA:"احجز",reserveTitleB:"طاولة.",storyIntroV2:"لمن اشتاق إلى هذا الطعام، ولمن يوشك أن يتذوقه أول مرة.",cook1T:"على مهل",cook1:"المندي والحنيذ لا يقبلان العجلة.",cook2T:"صحن كبير واحد",cook2:"يُقدَّم في وسط السفرة.",cook3T:"مكان هادئ",cook3:"هادئ بما يكفي للحديث والجلوس.",majlisTextV2:"في البيت اليمني، المجلس هو حيث يُستقبل الضيوف. ومجلسنا مجاني: نقاط مع كل طلب تستلمه.",memberIntroV2:"الانضمام مجاني. نقاط مع كل طلب تستلمه، تستخدمها في وجبة قادمة.",memberExample:"مثال",memberCupsLine:"فنجان مع كل طلب تستلمه. أول 100 عضو هم الأعضاء المؤسسون.",photoCreditsV2:"صور الأطباق من أزال نفسها؛ صورة الصفحة الرئيسية للتوضيح.",ariaFooterNav:"تذييل الصفحة",heroTextV2:"مندي وحنيذ وسلتة وفحسة، مطبوخة كما تُطبخ في البيت.",heroOrder:"اطلب للاستلام",heroReserve:"احجز طاولة",hoursToday:"ساعات اليوم · {hours}",hoursWeek:"الإثنين–الجمعة ‎11:00–21:00‎ · السبت ‎12:00–22:00‎ · الأحد ‎12:00–21:00‎",hoursWeekFrom:"الساعات · {hours}",picksTitle:"ابدأ من هنا",picksMore:"المنيو كاملاً",pickOffer:"عرض خاص",pickFrom:"ابتداءً من {price}",pickAdd:"أضف {dish}",pickChoose:"اختر خيارات {dish}",reorderMissing:"غير موجود في منيو اليوم، فلم نضفه: {dishes}.",reorderChanged:"بعض الاختيارات لم تعد متاحة. راجعها قبل الدفع: {dishes}.",reorderAdded:"أضفنا إلى طلبك: {dishes}.",reorderFailed:"تعذّر فتح هذا الطلب. حاول مرة أخرى.",reorderNothing:"لا شيء من هذه الأطباق في منيو اليوم.",mjHi:"أهلاً {name}",mjWorth:"نقاطك تخصم {amount} اليوم",mjUsePoints:"استخدم نقاطك عند الدفع.",mjDetails:"التفاصيل",mjHide:"إخفاء التفاصيل",offersTitle:"عروض أزال",offersEmail:"العروض بالبريد",offersEmailSub:"أطباق جديدة ومكافآت المجلس",offersSms:"العروض برسالة نصية",offersSmsSub:"قصيرة وقليلة",offersNoPhone:"أضف رقم جوالك أولاً.",offersFailed:"لم يُحفظ اختيارك. حاول مرة أخرى.",offersNote:"الاختيار لك، وتستطيع إيقافه متى شئت.",mcardPanel:"بطاقة العضوية",soldOut:"نفد",soldOutInCart:"نفد صنف في صينيتك. أزِله للمتابعة.",goneFromTray:"غير متاح الآن، فأخرجناه من طلبك: {dishes}.",pausedBanner:"لا نستقبل طلبات الآن. نعود لاستقبالها الساعة {time}.",menuLoading:"نُحضِر المنيو…",menuUnavailable:"تعذّر تحميل المنيو. حدّث الصفحة وحاول مرة أخرى.",authEditUnavailable:"تعديل بياناتك يُتاح قريباً.",authEmailLabel:"البريد الإلكتروني",authJoinLocked:"هذا بريد طلبك: تنضم نقاط ذلك الطلب إلى حسابك بمجرد تأكيده.",authMemberNo:"رقم العضوية",authMemberSince:"عضو منذ",authBarcode:"باركود العضوية {number}",authCardNext:"باقي {points} نقطة على خصم {amount}",authFounder:"عضو مؤسس",authFounderNote:"أنت من أول 100 عضو في مجلس أزال. للأعضاء المؤسسين 30% نقاط إضافية على كل طلب مدى الحياة، وتبدأ هذه الزيادة مع الافتتاح الكامل لنقاط المجلس عند الإطلاق.",authNotSet:"لم يُضف بعد",authEmailFailed:"لم يتغيّر بريدك الإلكتروني.",authProfileFailed:"لم يُحفظ اسمك ورقم جوالك.",authEmailChangeSent:"حُفظت. لتغيير بريدك افتح رسالة التأكيد التي أرسلناها إلى {email}.",authSaved:"حُفظت.",authCancel:"إلغاء",authSave:"احفظ",authEdit:"عدّل بياناتي",authDetails:"بياناتك",authErrPhone:"تحقّق من رقم جوالك (10 أرقام، أو + ورمز الدولة).",authErrName:"اكتب اسمك.",authPhone:"رقم الجوال",authName:"اسمك",menuIntroTest:"استلام من المطعم في أوتاوا. الأسعار بالدولار الكندي قبل الضريبة. الدفع الإلكتروني في وضع التجربة: ادفع ببطاقة تجريبية، ولا تُخصم أي أموال حقيقية.",cartDisclaimerTest:"وضع التجربة: الطلبات حقيقية، والدفع ببطاقات تجريبية فقط. لا يتم أي دفع حقيقي.",reservePhone:"عندك سؤال، أو أنتم أكثر من عشرة؟ اتصل بنا:",memberSoonTitle:"باب المجلس يُفتح قريباً.",authLinkInvalid:"انتهت صلاحية رابط الدخول أو استُخدم من قبل. اطلب رابطاً جديداً أدناه.",authClaimed:"أضفنا {points} إلى رصيد نقاطك من طلباتك السابقة.",authClaimFailed:"تعذّر إضافة نقاط طلباتك السابقة الآن، لكنها محفوظة لك.",authClaimRetry:"حاول مرة أخرى",authErrInvalidEmail:"تحقّق من بريدك الإلكتروني.",authErrMissingEmail:"اكتب بريدك الإلكتروني.",authErrCode:"الرمز غير صحيح أو انتهت صلاحيته. حاول مرة أخرى أو اطلب رمزاً جديداً.",authUseCode:"أو ادخل برابط يصلك على بريدك",authUsePassword:"أو ادخل بكلمة المرور",authCodeNote:"للأعضاء الذين لديهم حساب. إن كانت هذه أول مرة، فانضم باسمك وبريدك ورقم جوالك وكلمة مرور.",authCodeChange:"استخدم بريداً آخر",authCodeWait:"انتظر دقيقة قبل أن تطلب رابطاً جديداً.",authCodeResent:"أرسلنا لك رابطاً جديداً.",authCodeResend:"أرسل رابطاً جديداً",authCodeVerify:"متابعة",authCodeLabel:"الرمز الذي وصلك بالبريد",authLinkSent:"أرسلنا رابط الدخول إلى {email}. افتح الرسالة على هذا الجهاز واضغط الرابط، وهو صالح لدقائق معدودة.",authCodeSent:"راسلنا {email}. اكتب الرمز أدناه، أو اضغط الرابط في البريد، وهو صالح لدقائق معدودة.",authCodeSend:"أرسل لي رابط الدخول",authCodeTitle:"سجّل دخولك أو انضم إلينا ببريدك الإلكتروني.",authErrGeneric:"حدث خطأ. حاول مرة أخرى.",authErrNetwork:"لا يوجد اتصال بالإنترنت. تأكّد من الشبكة وحاول مرة أخرى.",authErrRate:"حاولت مرات كثيرة. انتظر دقيقة ثم أعد المحاولة.",authErrWeak:"اختر كلمة مرور أطول (8 أحرف أو أكثر).",authErrClosed:"باب الانضمام لم يُفتح بعد.",authErrExists:"لهذا البريد حساب عندنا. سجّل دخولك به.",authErrConfirm:"أكّد بريدك الإلكتروني أولاً، ثم سجّل الدخول.",authErrCredentials:"البريد أو كلمة المرور غير صحيحة.",authErrMissing:"اكتب بريدك الإلكتروني وكلمة مرور.",authCheckEmail:"افتح بريدك لتأكيد حسابك، ثم سجّل الدخول.",authSignOut:"تسجيل الخروج",authPreviewNote:"هنا تظهر نقاط كل طلب دفعته واستلمته.",authSettingUp:"نجهّز حسابك…",authMemberNone:"دخلت حسابك، وعضويتك قيد التفعيل.",authMemberActive:"عضو",authHello:"أهلاً بك يا {name}.",authPrivacy:"بريدك لحسابك في المجلس فقط، ولا نطلب منك أي بيانات دفع.",authHaveAccount:"عضو بالفعل؟ سجّل الدخول",authNoAccount:"جديد هنا؟ انضم إلى المجلس",authPassword:"كلمة المرور (8 أحرف أو أكثر)",authEmail:"البريد الإلكتروني",authJoinTitle:"انضم إلى مجلس أزال.",authSignInTitle:"أهلاً بك من جديد.",navMajlisMine:"مجلسي",ritualClose:"في اليمن تنتهي الوجبة حين ينتهي الحديث، لا حين تفرغ الصحون.",ritualJuice:"اختم بشيء بارد: عصير المانجو.",ritualChai:"واختم بالشاي العدني ساخناً، ولا تستعجل.",ritualBread:"اجعل السحاوق في متناولك: قليل منه على الخبز مع كل لقمة.",ritualPlatter:"ضع الصحن وسط السفرة، فالكل يأكل من صحن واحد.",ritualStew:"ابدأ بالمرق وهو يفور: قطّع الخبز واغرف به، ولا حاجة إلى ملعقة.",ritualDraft:"طريقة تقديم مبدئية، يعتمدها مطبخنا لاحقاً.",ritualTitle:"كُلها على أصولها اليمنية",nfText:"ربما الرابط قديم أو فيه خطأ. وبقية الموقع في مكانه.",nfTitle:"هذه الصفحة ليست في القائمة.",storyMapKicker:"الخريطة",title_404:"الصفحة غير موجودة · أزال",title_reserve:"احجز طاولة · أزال",title_member:"المجلس · أزال",title_story:"قصتنا · أزال",title_menu:"القائمة · أزال",title_home:"أزال · مطبخ يمني",reserveMeanwhile:"تصفّح القائمة إلى ذلك الحين",reserveNotice:"الحجز لم يُفتح بعد. لا شيء في هذه الصفحة يحجز طاولة أو يجمع بياناتك.",reserveDeposit:"الحجز بلا عربون.",reserveHow3:"يصلك تأكيد الحجز على بريدك، وبالبريد نفسه تستطيع الإلغاء.",reserveHow2:"اترك اسمك ورقم جوالك وبريدك، ولا شيء غير ذلك.",reserveHow1:"اختر اليوم والوقت وعدد الأشخاص.",reserveHowTitle:"كيف سيعمل الحجز",reserveSoon:"قريباً",reserveIntro:"حيّاكم في أزال: اجلسوا معنا على طريقة المجلس، حول صحون نتقاسمها. الحجز عبر الموقع قريباً.",reserveTitle:"احجز طاولة",reserveKicker:"الطاولات",navReserve:"احجز",pickupSlotsLabel:"أوقات الاستلام",pickupChosen:"وقت الاستلام في المعاينة: {time}.",pickupBeforeOpen:"نفتح الساعة {time}.",pickupNone:"طلبات الاستلام مغلقة اليوم وغداً.",pickupClosedToday:"انتهت طلبات اليوم. اطلب الآن واستلم {day} من الساعة {time}.",pickupTomorrow:"غداً",pickupTz:"الأوقات بتوقيت تورنتو.",pickupMore:"اعرض أوقاتاً أخرى",pickupLaterTomorrow:"اختر وقتاً آخر",pickupLater:"في وقت لاحق اليوم",pickupAsap:"في أقرب وقت · يجهز نحو الساعة {time}",pickupTitle:"وقت الاستلام",sufraSummary:"محتار من أين تبدأ؟ قل لنا ما تشتهي",skipLink:"انتقل إلى المحتوى",ariaHome:"الصفحة الرئيسية لأزال",ariaCloseCart:"إغلاق السلة",ariaClose:"إغلاق",ariaFilter:"تصفية القائمة حسب الصنف",ariaMainNav:"التنقل الرئيسي",ariaOpenNav:"فتح القائمة",ariaHeroImage:"وليمة يمنية تقليدية من الأرز ولحم الضأن",ariaYourOrder:"طلبك",altLogo:"مطعم أزال",altLogoFooter:"أزال — مطبخ يمني",altChai:"صورة توضيحية للشاي العدني",altFahsa:"صورة توضيحية للفحسة اليمنية",altMandi:"صورة توضيحية لطبق يمني من الأرز ولحم الضأن",sayIt:"انطقها",signatureMore:"شاهد القائمة كاملة",sfnSummary:"تطلب لمجموعة؟ جهّز سفرة",sfnTitle:"كم شخصاً على السفرة؟",sfnIntro:"في اليمن تُمدّ السفرة ليأكل منها الجميع. اختر عدد الضيوف ونقترح لك سفرة كاملة من القائمة، وغيّر فيها ما تشاء قبل أن تضيفها.",sfnGroup:"عدد الضيوف",sfnGuests:"ضيوف",sfnNote:"اقتراح من قائمة العرض؛ الكميات توضيحية.",sfnTotal:"مجموع السفرة",sfnAdd:"أضف السفرة إلى طلبي",sfnAdded:"أضفنا سفرة {n}: {count} صنف.",sfnEmpty:"السفرة فارغة. اختر عدد الضيوف لنبدأ من جديد.",navHome:"الرئيسية",navMenu:"القائمة",navStory:"قصتنا",navVisit:"زُرنا",navMajlis:"المجلس",cartButton:"طلبك",stickyCartLabel:"اعرض طلبك",signatureKicker:"من أين تبدأ",signatureTitle:"ثلاثة أطباق، ثلاث مناطق.",signatureIntro:"لمحة أولى من القائمة. كل طبق من ركن مختلف من اليمن.",signatureLabel:"طبق للعرض",signatureMandi:"مندي لحم",signatureMandiText:"حضرموت · يُطهى اللحم والأرز معًا، على مهل وبنكهة الدخان.",signatureFahsa:"فحسة",signatureFahsaText:"صنعاء · مرق لحم يصلك وهو يفور في المقلى الحجري.",signatureChai:"شاي عدني",signatureChaiText:"عدن · شاي أسود وحليب وبهارات دافئة.",storyTeaserLink:"اقرأ قصتنا",menuPageTitle:"قائمة أزال.",menuPageIntro:"مختارات من الأطباق اليمنية لتتعرّف عليها. الأطباق والأسعار كلها للتوضيح فقط.",storyPageKicker:"قصتنا",storyPageTitle:"سفرة يمنية، بعيداً عن اليمن.",storyPageIntro:"أزال مطعم يمني لمن اشتاق إلى هذا الطعام، ولمن يوشك أن يتذوقه أول مرة.",storyValuesKicker:"كيف نطبخ",storyValuesTitle:"على مهل، وللمشاركة.",storyValuesText:"أغلب هذه الأطباق لا تقبل العجلة. نطبخها على مهلها، ونقدّمها في صحون مكانها وسط السفرة، ونترك المكان هادئاً بما يكفي للحديث.",majlisKicker:"المجلس",majlisTitle:"مكان محفوظ لك.",majlisText:"في البيت اليمني، المجلس هو الغرفة التي يُستقبل فيها الضيوف. مجلس أزال سيكون عضويتنا للزبائن الدائمين: نقاط على طلباتك، وأشياء نحفظها لأوائل أعضائنا. قريباً.",memberKicker:"مجلس أزال",memberTitle:"كُن من أهل الدار.",memberIntro:"مجلس أزال مجاني: انضم ببريدك، واجمع نقاطاً مع كل طلب تستلمه، واستخدمها في وجبة قادمة.",memberDemo:"قريباً",memberCardKicker:"مجلسك",memberStatusLabel:"العضوية",memberStatusValue:"قريباً",memberPointsLabel:"النقاط",memberPointsValue:"—",memberNotice:"التسجيل غير متاح بعد. لا شيء في هذه الصفحة ينشئ حساباً أو يطلب بياناتك.",memberSignIn:"تسجيل الدخول",memberJoin:"انضم إلى المجلس",memberDisabled:"قريباً",heroBottom:"جذور يمنية · مستقبل كندي",heroEyebrow:"مطبخ يمني · استلام وطاولات",heroTitle:"طبخ يمني على مهل،",heroTitleEm:"على سفرتك.",heroText:"مندي من حضرموت، وسلتة من صنعاء، وشاي من عدن. اطلب مسبقاً للاستلام، أو تعال واجلس معنا.",heroMenu:"شاهد القائمة",heroStory:"قصتنا",sampleNote:"معاينة · الأطباق والأسعار أمثلة",storyKicker:"الفكرة",storyTitle:"في اليمن، الضيف",storyTitleEm:"لا يأكل وحده أبداً.",storyText:"تأتي الوجبات اليمنية في صحون كبيرة وسط السفرة، ويمدّ الجميع أيديهم إليها. وعلى هذه العادة قام أزال: أطباق تُتقاسم، ومكان يطيب فيه الجلوس.",menuKicker:"القائمة",menuTitle:"أطباق",menuTitleEm:"يتشاركها الجميع.",menuIntro:"استلام من المطعم في أوتاوا. الأسعار بالدولار الكندي قبل الضريبة.",demoLabel:"أطباق وأسعار للعرض فقط",searchLabel:"ابحث في القائمة",searchPlaceholder:"طبق أو مكوّن",catAll:"الكل",catRice:"أرز ولحم",catTraditional:"مرق",catSides:"مقبلات",catDrinks:"مشروبات",sufraKicker:"لا تعرف من أين تبدأ؟",sufraTitle:"قل لنا ما تشتهي،",sufraTitleEm:"ونحن ندلّك.",sufraIntro:"ثلاثة مداخل سهلة إلى القائمة.",sufraGroup:"مداخل إلى القائمة",sufraWarm:"شيء دافئ",sufraWarmCopy:"مرق من الجبال",sufraRice:"أرز ولحم",sufraRiceCopy:"مندي وحنيذ",sufraSides:"مقبلات",sufraSidesCopy:"خبز، سحاوق، حمّص",sufraStatusInitial:"اختر واحداً منها وننتقل بك إلى قسمه في القائمة.",sufraStatusTraditional:"هذه أطباق المرق والأكلات التقليدية.",sufraStatusRice:"هذه أطباق الأرز واللحم.",sufraStatusSides:"هذه المقبلات والأطباق الجانبية.",visitKicker:"زُرنا",visitTitle:"تعال وكُل معنا.",visitText:"نستعد للافتتاح في أورليان، وسننشر العنوان هنا حين يتأكد.",visitCard:"أزال",visitCardTitle:"مجلسٌ واحد،",visitCardTitle2:"وترحيبٌ دافئ.",locationLabel:"أين",toAnnounce:"العنوان قريباً",addressLabel:"الهاتف",comingSoon:"قريباً",hoursLabel:"الساعات",footerTagline:"أكل يمني، يحلو بالمشاركة.",footerLegal:"أزال · مطعم يمني",visitDirections:"الاتجاهات",visitCall:"اتصال",visitTextOpen:"اطلب مسبقاً واستلم من الكاونتر، أو احجز طاولة.",photoCreditsLabel:"الصور توضيحية وليست صور أزال. الحقوق:",cartKicker:"طلبك",cartTitle:"للاستلام",subtotal:"المجموع الفرعي",hst:"ضريبة المبيعات (13%)",pointsLine:"نقاط المجلس",total:"المجموع",cartDisclaimer:"معاينة فقط: لا يُرسل شيء ولا يُخصم شيء.",checkoutButton:"متابعة",demoOnly:"معاينة",checkoutTitle:"خطوة أخيرة.",checkoutText:"هذه معاينة فقط: لن يصل طلبك إلى المطبخ ولن يُخصم منك شيء.",demoPickupOnly:"لا شيء تختاره هنا يُرسل أو يُحفظ أو يُخصم.",placeDemo:"اعرض المعاينة",add:"أضف",added:"أُضيف",noResults:"لا يوجد طبق يطابق ذلك. جرّب كلمة أخرى أو اعرض كل الأطباق.",emptyCart:"طلبك فارغ حتى الآن. ابدأ من القائمة.",each:"للواحد",removeOne:"أزل واحداً",addOne:"أضف واحداً",thankYou:"معاينة",demoContains:"سيضم طلبك",items:"صنف",notSent:"لم يُرسل شيء إلى المطعم.",cartLive:"أُضيف إلى طلبك: {dish}.",cartLiveRemoved:"أُزيل من طلبك: {dish}.",menuH1:"قائمة أزال",storyP1Title:"من أين يأتي الطعام",storyP1:"يتغير المطبخ اليمني مع أرضه: أرز ولحم مشوي على مهل في حضرموت، ومرق في المقالي الحجرية في جبال صنعاء، وشاي بالبهارات في ميناء عدن، وفاكهة من سهل البحر الأحمر. قائمتنا تتبع هذه الخريطة.",memberFounding:"أول 100 عضو يُحسبون أعضاءً مؤسسين.",memberHow1:"انضم مرة واحدة ببريدك.",memberHow2:"اطلب واستلم، وتُضاف نقاطك بعد أن تدفع ثمن طلبك وتستلمه.",memberHow3:"استخدم نقاطك في طلب لاحق.",hoursOpen:"مفتوح الآن · حتى {time}",photoSoon:"الصورة قريباً",addDish:"أضف {dish}",feeds:"يكفي {a}–{b}",drinkIncluded:"مع مشروب",priceFrom:"من",dishCountOne:"طبق واحد",dishCount:"{n} أطباق",menuSectionsLabel:"أقسام المنيو",menuHoursToday:"اليوم {open}–{close}"}
};
// Full menu page (owner-approved concept, 2026-12-01): the real menu, 45 dishes in 7 sections, real prices.
// A page may lock its language (management is English only, owner 2026-11-29): <html data-lang-lock="en">.
// A locked page neither reads nor writes the guest's saved choice, so the public site keeps its own language.
// The kitchen tablet app is English only (owner, 2026-12-07: «اللغة إنكليزي فقط»).
// English only for now (owner, 2026-12-09): French and Arabic are frozen, not deleted. Every page is held in English
// and the language buttons stay hidden; the guest's saved choice is neither read nor overwritten, so it returns on unfreeze.
// To bring FR/AR back, set LANGS_FROZEN to false. Tests that still exercise the dormant FR/AR set window.AZAL_LANGUAGES_OPEN.
const LANGS_FROZEN=window.AZAL_LANGUAGES_OPEN!==true;
const LANG_LOCK=document.documentElement.dataset.langLock||(typeof window.AzalPrintBridge==="object"&&window.AzalPrintBridge?"en":"")||(LANGS_FROZEN?"en":"");
let language=LANG_LOCK||(()=>{try{const v=localStorage.getItem("azal-language");return v==="fr"||v==="ar"?v:"en"}catch{return "en"}})();
const t=key=>translations[language][key]||translations.en[key]||key;
// The menu's three languages now travel with the dish itself, from menu.json (generated from the
// database seed). The two parallel per-language dish tables that used to sit above are gone: they
// were a second copy of the menu, free to drift from the first.
const localizedProduct=p=>p?{...p,...((p.i18n&&(p.i18n[language]||p.i18n.en))||{})}:{name:"",description:"",type:"",say:"",story:"",tag:""};
const NEXT_LANG={en:"fr",fr:"ar",ar:"en"},LANG_BTN={en:"EN",fr:"FR",ar:"ع"},LANG_ARIA={en:"Switch to English",fr:"Passer en français",ar:"التبديل إلى العربية"};
const LOCALES={en:"en-CA",fr:"fr-CA",ar:"ar-CA-u-nu-latn"};const locale=()=>LOCALES[language]||"en-CA";
// 0027: the kitchen paused new orders. The menu stays readable, nothing can be added, and the guest is told when ordering reopens.
const pausedUntil=()=>(window.AZAL_MENU&&window.AZAL_MENU.pausedUntil)||null;
const pausedText=()=>{const u=pausedUntil();if(!u)return "";let tm="";try{tm=new Intl.DateTimeFormat(locale(),{hour:"numeric",minute:"2-digit",timeZone:"America/Toronto"}).format(new Date(u))}catch{}return t("pausedBanner").replace("{time}",tm).replace(/\.\.$/,".")};
function applyLanguage(){
 document.documentElement.lang=language;
 document.documentElement.dir=language==="ar"?"rtl":"ltr";
 if(!LANG_LOCK)try{localStorage.setItem("azal-language",language)}catch{}
 document.querySelectorAll("[data-i18n]").forEach(el=>{const key=el.dataset.i18n;if(t(key))el.textContent=t(key)});
 document.querySelectorAll("[data-i18n-placeholder]").forEach(el=>{el.placeholder=t(el.dataset.i18nPlaceholder)});
 document.querySelectorAll("[data-i18n-aria-label]").forEach(el=>{el.setAttribute("aria-label",t(el.dataset.i18nAriaLabel))});
 document.querySelectorAll("[data-i18n-alt]").forEach(el=>{el.setAttribute("alt",t(el.dataset.i18nAlt))});
 document.querySelectorAll("[data-i18n-title]").forEach(el=>{el.setAttribute("title",t(el.dataset.i18nTitle))});
 if(document.body&&document.body.dataset&&document.body.dataset.titleKey){const tt=t(document.body.dataset.titleKey);if(tt&&tt!==document.body.dataset.titleKey)document.title=tt}
 const switcher=$("languageToggle");
 if(typeof renderSufraN==="function")renderSufraN();
 if(typeof renderPickup==="function"&&typeof pickupState!=="undefined"&&pickupState.plan)renderPickup();
 const liveRegion=document.getElementById("cartStatus");if(liveRegion)liveRegion.textContent="";
 if(checkoutMessage)checkoutMessage.textContent="";if(typeof clearRitual==="function")clearRitual();
 [switcher,...document.querySelectorAll("[data-lang-quick]")].forEach(b=>{if(!b)return;const nx=NEXT_LANG[language];b.textContent=LANG_BTN[nx];b.setAttribute("aria-label",LANG_ARIA[nx]);b.setAttribute("lang",nx);b.removeAttribute("aria-pressed")})
 const active=tabs?.querySelector("button.active");
 renderProducts(active?.dataset.category||"All",search?.value||"");
 renderHomePicks();renderHeroHours();renderVisit();renderFooterHours();
 if(typeof renderMenuHours==="function")renderMenuHours();
 renderCart();
}
// The menu is the database's, not this file's. menu-source.js loads menu.json — generated by
// tools/build-menu.mjs from the same seed the database is loaded from — so the page paints instantly
// and the dishes carry their real database ids. Nothing here derives or pads an id any more.
let products = [];
// Cart keys are database ids (text), and this runs before the menu has loaded, so the saved rows are
// kept as written and pruned in pruneCart() once the menu is known. Carts saved before the menu
// moved into the database hold small integers that match no dish and are dropped there.
function loadCart(){try{const saved=JSON.parse(localStorage.getItem("azal-demo-cart-v1")||"[]");if(!Array.isArray(saved))return new Map();return new Map(saved.filter(x=>Array.isArray(x)&&String(x[0]||"").length&&Number.isInteger(Number(x[1]))&&Number(x[1])>0&&Number(x[1])<=50).map(x=>[String(x[0]),Number(x[1])]))}catch{return new Map()}}
const cart = loadCart();
function persistCart(){try{localStorage.setItem("azal-demo-cart-v1",JSON.stringify([...cart.entries()]))}catch{}}
const $ = id => document.getElementById(id);
function announce(msg){const s=document.getElementById("cartStatus");if(!s)return;s.textContent="";if(typeof setTimeout==="function")setTimeout(()=>{s.textContent=msg},50);else s.textContent=msg;}
// 0023 options: a cart key is the dish id, or "<dish id>~<options>" for a dish with chosen options
// (dish-options.js). Every lookup goes through cartItemId so a configured dish is never mistaken for an unknown one.
const OPT=window.AZALOptions||null;
const cartItemId=k=>OPT?OPT.itemId(k):String(k);
const productOf=k=>products.find(p=>p.id===cartItemId(k));
const lineSel=k=>OPT?OPT.effectiveSel(productOf(k),k):new Map();
const lineUnitCents=k=>{const p=productOf(k);return p?(OPT?OPT.unitCents(p,lineSel(k)):p.priceCents):0};
// What place_order receives: a plain id for a dish with options stands for its menu version, so it is
// sent with that version's choices spelled out (the server never guesses a size).
function cartForOrder(){return new Map([...cart.entries()].map(([k,q])=>{const p=productOf(k);if(!OPT||!p||!OPT.hasOptions(p)||OPT.parseKey(k).sel.size)return [k,q];return [OPT.keyOf(p.id,OPT.defaults(p)),q]}))}
const inCart=id=>[...cart.keys()].some(k=>cartItemId(k)===String(id));
const dishName=id=>localizedProduct(productOf(id)).name;
// F-WALK-3 (lead walk 22:05): in Arabic the bidi algorithm scrambled "24.99 CA$" into "$CA 24.99" in the sticky bar and
// cart lines. Every price is now its own left-to-right isolate (LRI ... PDI), with Intl's leading RLM removed.
const money = n => {const s=new Intl.NumberFormat(locale(),{style:"currency",currency:"CAD"}).format(n);return language==="ar"?"\u2066"+s.replace(/\u200f/g,"")+"\u2069":s};
// Dish text comes from the database (menu.json is generated from it, and staff can edit it). Every value that
// reaches innerHTML goes through escHtml, so a name such as `<img onerror=…>` is shown as text, never run.
const escHtml=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// A dish photo is a relative path or an https URL. Any other scheme (javascript:, data:, http:) is dropped.
const safeImg=u=>{const s=String(u==null?"":u).trim();return /^[a-z][a-z0-9+.-]*:/i.test(s)&&!/^https:/i.test(s)?"":s};
const productGrid=$("productGrid"), cartDrawer=$("cartDrawer"), backdrop=$("cartBackdrop"), cartItems=$("cartItems");
const cartCount=$("cartCount"), cartTotal=$("cartTotal"), checkoutButton=$("checkoutButton");
const stickyCartBar=$("stickyCartBar"),stickyCartCount=$("stickyCartCount"),stickyCartTotal=$("stickyCartTotal");
const checkoutModal=$("checkoutModal"), checkoutMessage=$("checkoutMessage");
const nav=document.querySelector(".nav"), toggle=document.querySelector(".menu-toggle");
// Mobile menu sheet (owner-approved concept, 2026-12-09): the open menu covers the screen, so the page never
// reads as part of it; under the links, today's hours, the phone and Order pickup. The foot is added on first open
// (only the phone toggle opens the menu), so the desktop header never carries it.
function setNavOpen(open){if(!nav)return;
 if(open&&typeof nav.insertAdjacentHTML==="function"&&!nav.querySelector(".nav-foot")){nav.insertAdjacentHTML("beforeend",`<div class="nav-foot"><p class="nav-hours" id="navHours" hidden></p><a class="nav-phone phone-link" dir="ltr" href="tel:+13439996199">+1 (343) 999-6199</a><a class="button nav-order" href="menu.html" data-i18n="heroOrder">${escHtml(t("heroOrder"))}</a></div>`);renderHeroHours()}
nav.classList.toggle("open",open);toggle?.setAttribute("aria-expanded",String(open));document.body?.classList?.toggle("nav-open",open)}
const search=$("menuSearch"), tabs=$("categoryTabs");
const sufraCompass=$("sufraCompass"), sufraStatus=$("sufraStatus");
let activeGuide=null; // C10: which Sufra guide (if any) is currently filtering the menu

// Full menu page (owner-approved concept, 2026-12-01). One list, grouped by the menu's own sections, in the
// menu's own order; the section bar jumps to a section instead of hiding the others. Each dish is a compact
// row: name, two-line description, price ("from" when a required size changes it), the photo and a round +.
// A dish with no photo yet shows a quiet placeholder, never a stock image.
const menuCategories=()=>{const c=(window.AZAL_MENU&&AZAL_MENU.categories)||[];return c.length?c:[...new Map(products.map(p=>[p.category,{slug:p.category,name:{en:p.type}}])).values()]};
const catName=c=>(c&&c.name&&(c.name[language]||c.name.en))||"";
function dishFacts(p){
 const groups=Array.isArray(p.groups)?p.groups:[];
 const req=groups.find(g=>g.required&&Array.isArray(g.choices)&&g.choices.length>1);
 if(!req)return {from:false,summary:"",feeds:""};
 const varies=req.choices.some(c=>Number(c.deltaCents)!==0);
 const en=String((req.name&&req.name.en)||"").toLowerCase();
 const pick=c=>(c.name&&(c.name[language]||c.name.en))||"";
 // "Small 2–3" / "Large 5–6": the size names carry the party size, so the badge says it without inventing it.
 const ranges=req.choices.map(c=>String((c.name&&c.name.en)||"").match(/(\d+)\s*[–-]\s*(\d+)/));
 const feeds=ranges.length>1&&ranges.every(Boolean)?t("feeds").replace("{a}",Math.min(...ranges.map(r=>+r[1]))).replace("{b}",Math.max(...ranges.map(r=>+r[2]))):"";
 const summary=en==="drink"?t("drinkIncluded"):(en==="size"&&!feeds?req.choices.map(pick).join(" · ").toLowerCase():"");
 return {from:varies,summary,feeds};
}
function noPhotoCard(){return `<span class="dish-photo-soon" role="img" aria-label="${escHtml(t("photoSoon"))}"><span class="dish-photo-soon-text" aria-hidden="true">${escHtml(t("photoSoon"))}</span></span>`}
const photoTried=new Set(),photoLogged=new Set(),photoFailed=new Set();
function photoSettled(im,ok){const box=im.closest&&im.closest(".product-image");if(!box)return;
 if(ok){box.classList.remove("is-loading");return}
 const id=im.dataset.dishPhoto||"";
 if(!photoTried.has(id)){photoTried.add(id);const u=im.getAttribute("src")||"";setTimeout(()=>{im.src=u+(u.includes("?")?"&":"?")+"retry=1"},1500);return}
 photoFailed.add(id);box.classList.remove("is-loading");box.classList.add("is-empty","is-failed");
 const tmp=document.createElement("span");tmp.innerHTML=noPhotoCard();im.replaceWith(tmp.firstElementChild);
 if(!photoLogged.has(id)&&typeof window.AZAL_PHOTO_FAILED==="function"){photoLogged.add(id);try{window.AZAL_PHOTO_FAILED(id,navigator.onLine===false?"offline":"load_error")}catch{}}}
if(productGrid&&productGrid.addEventListener){productGrid.addEventListener("load",e=>{const im=e.target;if(im&&im.dataset&&im.dataset.dishPhoto!==undefined)photoSettled(im,true)},true);productGrid.addEventListener("error",e=>{const im=e.target;if(im&&im.dataset&&im.dataset.dishPhoto!==undefined)photoSettled(im,false)},true)}
function dishCard(p,paused){
 const v=localizedProduct(p),img=photoFailed.has(String(p.id))?"":safeImg(p.image),f=dishFacts(p),opts=Boolean(OPT&&OPT.hasOptions(p)&&OPT.open);
 // #48 / Decision 30: three states the guest can tell apart. Loading: the photo's own space, softly shimmering. No photo:
 // the designed AZAL card. Failed: one retry, then the same card (the catalogue still says the dish HAS a photo).
 // Owner-approved concept, 2026-12-09: a dish with no photo in the catalogue is a text-only row (gold edge, + beside
 // the price), not a "Photo coming soon" box. Special Offers cards keep the tile, without the words, so the row stays even.
 const add=paused?"":`<button class="add-button dish-add" type="button" data-add="${escHtml(p.id)}" aria-label="${escHtml(t("addDish").replace("{dish}",v.name))}"><span aria-hidden="true">+</span></button>`;
 const offer=String(p.category)==="special-offers",textOnly=!img&&!offer&&!photoFailed.has(String(p.id));
 const head=`<article class="product-card${textOnly?" no-photo":""}" data-slug="${escHtml(p.slug)}"${opts&&!paused?` data-options="${escHtml(p.id)}"`:""}${inCart(p.id)?' data-in-bag="true"':""}><div class="product-info"><h3>${escHtml(v.name)}${f.feeds?` <span class="dish-feeds">${escHtml(f.feeds)}</span>`:""}</h3><p>${escHtml(v.description)}</p><div class="product-bottom"><span class="product-price">${f.from?`<span class="price-from">${escHtml(t("priceFrom"))}</span> `:""}${money(p.price)}</span>${f.summary?`<span class="dish-choices">${escHtml(f.summary)}</span>`:""}${textOnly?add:""}</div></div>`;
 if(textOnly)return head+`</article>`;
 const photo=img?`<img src="${escHtml(img)}" alt="${escHtml(v.name)}" width="600" height="600" loading="lazy" decoding="async" data-dish-photo="${escHtml(p.id)}">`:noPhotoCard();
 return head+`<div class="product-image${img?" is-loading":" is-empty"+(offer?" is-quiet":"")}">${photo}${add}</div></article>`;
}
function renderProducts(category="All",query=""){
 if(!productGrid)return;
 if(!products.length||menuHeld){productGrid.innerHTML=`<p class="no-products">${t(AZAL_MENU&&AZAL_MENU.loaded===false&&AZAL_MENU.items.length===0&&menuLoadAttempted?"menuUnavailable":"menuLoading")}</p>`;return}
 const normalized=query.trim().toLowerCase();
 // Owner, 2026-11-30: a dish that cannot be ordered is not shown at all, not shown with a Sold out label.
 const shown=products.filter(p=>{const v=localizedProduct(p);return p.available!==false&&(!normalized||(`${p.name} ${p.description} ${p.type} ${v.name} ${v.description} ${v.type}`).toLowerCase().includes(normalized))});
 const paused=Boolean(pausedUntil());
 const cats=menuCategories();
 const groups=cats.map(c=>({c,items:shown.filter(p=>String(p.category)===String(c.slug))})).filter(g=>g.items.length);
 const count=n=>n===1?t("dishCountOne"):t("dishCount").replace("{n}",n);
 productGrid.innerHTML=(paused?`<p class="orders-paused" role="status">${escHtml(pausedText())}</p>`:"")+(groups.length?groups.map(({c,items})=>`<section class="menu-group${c.slug==="special-offers"?" menu-group-offers":""}" id="sec-${escHtml(c.slug)}" data-section="${escHtml(c.slug)}" aria-labelledby="sech-${escHtml(c.slug)}"><div class="menu-group-head"><h2 id="sech-${escHtml(c.slug)}">${escHtml(catName(c))}</h2><span>${escHtml(count(items.length))}</span></div><div class="menu-rows">${items.map(p=>dishCard(p,paused)).join("")}</div></section>`).join(""):`<p class="no-products">${t("noResults")}</p>`);
 renderSectionBar(groups.map(g=>g.c),category);
}
// The section bar: one button per section that has dishes, rendered from the menu so a section added in the
// management screen appears here with no markup change. A tap scrolls to the section; scrolling marks it.
let sectionSpy=null;
function renderSectionBar(cats,current){
 if(!tabs)return;
 const want=String(current||"").toLowerCase();
 const active=cats.some(c=>String(c.slug)===want)?want:String((cats[0]&&cats[0].slug)||"");
 tabs.innerHTML=cats.map(c=>{const n=products.filter(p=>p.available!==false&&String(p.category)===String(c.slug)).length;const on=String(c.slug)===active;return `<button type="button" data-category="${escHtml(c.slug)}" class="${on?"active":""}" aria-pressed="${on}"><span class="sec-name">${escHtml(catName(c))}</span><span class="sec-count" aria-hidden="true">${n}</span></button>`}).join("");
 if(sectionSpy){sectionSpy.disconnect();sectionSpy=null}
 if(typeof IntersectionObserver==="function"){sectionSpy=new IntersectionObserver(es=>{const top=es.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top)[0];if(top)markSection(top.target.dataset.section,false)},{rootMargin:"-140px 0px -60% 0px"});productGrid.querySelectorAll(".menu-group").forEach(g=>sectionSpy.observe(g))}
}
function markSection(slug,scroll){
 if(!tabs)return;let hit=null;
 tabs.querySelectorAll("button[data-category]").forEach(b=>{const on=b.dataset.category===slug;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));if(on)hit=b});
 // Keep the marked section visible in the horizontal bar on a phone, without moving the page.
 if(hit&&tabs.scrollWidth>tabs.clientWidth){const x=hit.offsetLeft-(tabs.clientWidth-hit.offsetWidth)/2;try{tabs.scrollTo({left:Math.max(0,x),behavior:"smooth"})}catch{tabs.scrollLeft=Math.max(0,x)}}
 if(scroll){const sec=document.getElementById("sec-"+slug);if(sec&&sec.scrollIntoView)sec.scrollIntoView({behavior:matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"})}
}
// Today's opening hours in the published form (MENU-DATA.md): Mon–Fri 11:00–21:00 · Sat 12:00–22:00 · Sun 12:00–21:00, Toronto time.
function syncHeaderHeight(){const h=document.querySelector(".site-header");if(h&&document.documentElement.style)document.documentElement.style.setProperty("--header-h",Math.round(h.getBoundingClientRect().height)+"px")}
if(document.body&&document.body.classList&&document.body.classList.contains("page-menu")){syncHeaderHeight();try{addEventListener("resize",syncHeaderHeight);addEventListener("load",syncHeaderHeight)}catch{}}
const WEEK_HOURS={0:[720,1260],1:[660,1260],2:[660,1260],3:[660,1260],4:[660,1260],5:[660,1260],6:[720,1320]};
function profileHoursFor(day){const p=window.AZAL_BUSINESS_PROFILE;return p&&Array.isArray(p.hours)&&p.hours.length===7?p.hours[day]||null:null}
function profileTime(value){return String(value).slice(0,5)}
function renderMenuHours(now=new Date()){
 const box=$("menuHours");if(!box)return;
 let day=now.getDay(),min=now.getHours()*60+now.getMinutes();
 try{const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Toronto",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);const g=k=>(parts.find(x=>x.type===k)||{}).value;day=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(g("weekday"));min=Number(g("hour"))*60+Number(g("minute"))}catch{}
 const configured=profileHoursFor(day);
 if(configured){
  if(configured.closed){box.classList.remove("is-open");box.hidden=true;return}
  const [oh,om]=configured.opens.split(":").map(Number),[ch,cm]=configured.closes.split(":").map(Number);
  const open=min>=oh*60+om&&min<ch*60+cm;
  box.hidden=false;box.classList.toggle("is-open",open);
  box.textContent=open?t("hoursOpen").replace("{time}",profileTime(configured.closes)):t("menuHoursToday").replace("{open}",profileTime(configured.opens)).replace("{close}",profileTime(configured.closes));
  return;
 }
 const [o,c]=WEEK_HOURS[day]||WEEK_HOURS[1];const open=min>=o&&min<c;
 box.classList.toggle("is-open",open);
 box.textContent=open?t("hoursOpen").replace("{time}",fmtMin(c)):t("menuHoursToday").replace("{open}",fmtMin(o)).replace("{close}",fmtMin(c));
}
function renderFooterHours(){
 const p=window.AZAL_BUSINESS_PROFILE;if(!p||!Array.isArray(p.hours)||p.hours.length!==7)return;
 const dayName=day=>new Intl.DateTimeFormat(locale(),{weekday:"short",timeZone:"UTC"}).format(new Date(Date.UTC(2026,11,6+day)));
 const groups=[];
 [1,2,3,4,5,6,0].map(d=>p.hours[d]).forEach(row=>{
  const signature=row.closed?"closed":row.opens+"-"+row.closes;
  const last=groups[groups.length-1];
  if(last&&last.signature===signature&&(last.days[last.days.length-1]+1)%7===row.dow&&row.dow!==1)last.days.push(row.dow);
  else groups.push({signature,days:[row.dow],row});
 });
 const label=groups.map(group=>{
  const first=dayName(group.days[0]),last=dayName(group.days[group.days.length-1]);
  const days=group.days.length>1?first+"–"+last:first;
  return group.row.closed?days+" —":days+" "+profileTime(group.row.opens)+"–"+profileTime(group.row.closes);
 }).join(" · ");
 document.querySelectorAll("[data-i18n='hoursWeek'],[data-i18n='hoursWeekFrom']").forEach(node=>{node.dataset.i18n="hoursWeekFrom";node.textContent=t("hoursWeekFrom").replace("{hours}",label)});
}
function renderProfilePhone(){
 const phone=window.AZAL_BUSINESS_PROFILE&&window.AZAL_BUSINESS_PROFILE.phone_e164;
 if(typeof phone!=="string"||!/^\+[1-9]\d{6,14}$/.test(phone))return;
 document.querySelectorAll("a.phone-link").forEach(link=>{
  link.href="tel:"+phone;
  link.textContent=phone.replace(/^(\+\d)(\d{3})(\d{3})(\d{4})$/,"$1 ($2) $3-$4");
 });
}
// F-CHK-2 (owner 21:58): Ontario HST 13% as its own line. Same arithmetic as the server's place_order (0004):
// cents, tax = (subtotal x 1300 + 5000) / 10000 rounded half-up, total = subtotal + tax. Sample prices are tax-exclusive.
const HST_BPS=1300;
// F-OWN-4: a Majlis points reward (cents, chosen in the live checkout) comes off before HST, as the server (0006) does.
function cartTotals(entries,discount=0){const sub=entries.reduce((s,[id,qty])=>{const p=productOf(id);return p?s+lineUnitCents(id)*qty:s},0);const disc=Math.max(0,Math.min(Number(discount)||0,sub));const tax=Math.floor(((sub-disc)*HST_BPS+5000)/10000);return {sub,disc,tax,grand:sub-disc+tax}}
const negMoney=v=>{const s=money(v);return s.startsWith("\u2066")?"\u2066\u2212"+s.slice(1):"\u2212"+s};
// #48 / Decision 26: quantity first. The stepper leads the line (logical start, so it sits on the right in Arabic),
// the dish and its options follow, the line price closes it. The tray and the checkout sheet share this one line.
function cartLine(id,qty){const p=productOf(id);if(!p)return "";const v=localizedProduct(p);const unit=lineUnitCents(id)/100;const opts=OPT?OPT.describe(p,lineSel(id),language,new Intl.NumberFormat(locale())):"";
 return `<div class="cart-row"><div class="quantity-controls"><button type="button" data-change="${escHtml(id)}" data-delta="-1" aria-label="${t("removeOne")}">−</button><span>${qty}</span><button type="button" data-change="${escHtml(id)}" data-delta="1" aria-label="${t("addOne")}">+</button></div><div class="cart-line-dish"><strong>${escHtml(v.name)}</strong>${opts?`<small class="cart-options">${escHtml(opts)}</small>`:""}${qty>1?`<small class="cart-each">${money(unit)} ${t("each")}</small>`:""}</div><span class="cart-line-price">${money(unit*qty)}</span></div>`}
// #48 / Decision 27: one set of figures for the sheet. The summary, the button and the footer all read this, so they
// can never disagree. The tip (chosen in checkout.js) is added after the tax, as the server does.
function checkoutAmounts(){const ct=cartTotals([...cart.entries()],window.AZAL_REDEEM_CENTS||0);const tip=Math.max(0,Number(window.AZAL_TIP_CENTS)||0);return {...ct,tip,grand:ct.grand+tip}}
function renderCart(){
 normalizeCart();
 const entries=[...cart.entries()], count=entries.reduce((sum,[,qty])=>sum+qty,0);
 const tt=cartTotals(entries), total=tt.sub/100;
 // One set of numbers everywhere (ChatGPT #58 CX-1): with a reward chosen, the drawer's HST and total match the sheet.
 const ct=checkoutAmounts();
 const cartTax=$("cartTax"), cartGrand=$("cartGrand"), coTotals=$("checkoutTotals");
 if(cartTax)cartTax.textContent=money(ct.tax/100);
 if(cartGrand)cartGrand.textContent=money(ct.grand/100);
 if(coTotals)coTotals.innerHTML=count?`<div class="total-line"><span>${t("subtotal")}</span><strong>${money(ct.sub/100)}</strong></div>${ct.disc?`<div class="total-line total-points"><span>${t("pointsLine")}</span><strong>${negMoney(ct.disc/100)}</strong></div>`:""}<div class="total-line"><span>${t("hst")}</span><strong>${money(ct.tax/100)}</strong></div>${ct.tip?`<div class="total-line total-tip"><span>${t("tipLine")}</span><strong>${money(ct.tip/100)}</strong></div>`:""}<div class="total-line total-grand"><span>${t("total")}</span><strong>${money(ct.grand/100)}</strong></div>`:"";
 if(cartCount)cartCount.textContent=count;
 if(cartTotal)cartTotal.textContent=money(total);
 if(stickyCartBar)stickyCartBar.hidden=count===0;
 if(stickyCartCount)stickyCartCount.textContent=count;
 if(stickyCartTotal)stickyCartTotal.textContent=money(total);
 // Ordering needs database ids the server can price. If the menu did not load, or a dish in the
 // cart has just sold out, the cart is kept and the checkout is refused with a reason.
 const paused=Boolean(pausedUntil());
 const blocked=paused||!orderingPossible()||entries.some(([id])=>{const p=productOf(id);return !p||p.available===false});
 if(checkoutButton){checkoutButton.disabled=count===0||blocked;checkoutButton.title=blocked&&count?(paused?pausedText():t(orderingPossible()?"soldOutInCart":"menuUnavailable")):""}

 const rows=entries.map(([id,qty])=>cartLine(id,qty)).join("");
 if(cartItems)cartItems.innerHTML=entries.length?rows:`<p class="empty-cart">${t("emptyCart")}</p>`;
 const coItems=$("coItems");if(coItems)coItems.innerHTML=rows;
 if(typeof window.AZAL_ON_CART==="function")try{window.AZAL_ON_CART()}catch{}
 {const ci=$("coItems");if(ci&&ci.before){let n2=document.getElementById("coTrayNotice");const note2=pausedUntil()&&count?pausedText():trayNotice;if(note2&&count){if(!n2){n2=document.createElement("p");n2.id="coTrayNotice";n2.className="tray-notice";n2.setAttribute("role","status");ci.before(n2)}n2.textContent=note2}else if(n2)n2.remove()}}
 if(cartItems&&cartItems.before){let n=document.getElementById("trayNotice");const note=pausedUntil()&&count?pausedText():trayNotice;if(note&&count){if(!n){n=document.createElement("p");n.id="trayNotice";n.className="tray-notice";cartItems.before(n)}n.textContent=note}else{if(n)n.remove();if(!count)trayNotice=""}}
 persistCart();
}
function openCart(){if(checkoutButton&&checkoutModal&&typeof checkoutButton.click==="function"&&!checkoutButton.disabled&&!checkoutModal.classList.contains("open")){checkoutButton.click();return}
 if(!cartDrawer||!backdrop)return;
 syncMenu();
cartDrawer.classList.add("open");backdrop.classList.add("open");cartDrawer.setAttribute("aria-hidden","false");document.body.classList.add("locked")}
function closeCart(){cartDrawer?.classList.remove("open");backdrop?.classList.remove("open");cartDrawer?.setAttribute("aria-hidden","true");document.body.classList.remove("locked")}
function closeModal(){checkoutModal?.classList.remove("open");document.body.classList.remove("locked")}

// Render core content first: optional controls must never prevent the menu appearing.
// The storefront can only start a checkout against database ids the server is able to price.
var menuLoadAttempted=false,menuHeld=false,trayNotice="";
const AZAL_MENU=window.AZAL_MENU||null;
const orderingPossible=()=>Boolean(AZAL_MENU&&AZAL_MENU.orderable);
// Drop cart rows the menu no longer carries: a dish the owner retired, or a cart saved back when the
// storefront numbered its own dishes. The guest keeps everything that is still on the menu.
function pruneCart(){let dropped=0;for(const id of [...cart.keys()])if(!productOf(id)){cart.delete(id);dropped++}if(dropped)persistCart();normalizeCart();return dropped}
// A line for a dish with options is kept in line with the dish: a plain add from elsewhere (a shared tray,
// Sufra for N) takes the dish's first required choices, which the cart line then shows. Nothing is hidden.
function normalizeCart(){if(!OPT||!products.length)return;for(const [k,q] of [...cart.entries()]){const p=productOf(k);if(!p)continue;const nk=OPT.normalizeKey(p,k);if(nk===k)continue;cart.delete(k);if(nk)cart.set(nk,Math.min(50,(cart.get(nk)||0)+q))}}
// Applying the menu is a synchronous seam, so the tests can hand the page a menu without a network.
function applyMenu(items){
 products=Array.isArray(items)?items:[];
 menuLoadAttempted=true;
 pruneCart();
 dropUnavailable();
 renderProducts(tabs?.querySelector("button.active")?.dataset.category||"All",search?.value||"");
 renderHomePicks();
 renderCart();
}
// menu-data.js ships the menu with the page, so the first render already has it: no fetch to wait
// for, no flash of a loading line, and the checkout is never briefly disabled on a full cart.
function primeMenuSync(){
 if(!AZAL_MENU||!window.AZAL_MENU_DOC)return false;
 AZAL_MENU.prime(window.AZAL_MENU_DOC);
 if(!AZAL_MENU.items.length)return false;
 applyMenu(AZAL_MENU.items);
 return true;
}
async function loadMenu(){
 if(!AZAL_MENU)return;
 await AZAL_MENU.load();
 applyMenu(AZAL_MENU.items);
}
// Sold out and Off are switches the kitchen flips during service (0024 adds "Sold out today"), so the page
// re-reads them as soon as it opens, when the guest comes back to the tab, every minute while it is in view,
// and when the tray opens. Before 2026-11-30 this ran only when the tray opened, so a dish paused in the
// management screen still showed an active Add button.
// A dish that stops being available leaves the tray at once, and the tray says which one, so the guest
// never reaches checkout with something the kitchen cannot make (owner, 2026-11-30).
function dropUnavailable(){const gone=[];for(const k of [...cart.keys()]){const p=productOf(k);if(p&&p.available===false){cart.delete(k);const n=localizedProduct(p).name;if(!gone.includes(n))gone.push(n)}}if(gone.length){trayNotice=t("goneFromTray").replace("{dishes}",gone.join(", "));persistCart();announce(trayNotice)}return gone}
function syncMenu(){
 if(!AZAL_MENU||!AZAL_MENU.loaded)return Promise.resolve([]);
 return AZAL_MENU.refresh().then(changed=>{const wasHeld=menuHeld;menuHeld=false;if(changed||wasHeld){products=AZAL_MENU.items;const gone=dropUnavailable();renderProducts(tabs?.querySelector("button.active")?.dataset.category||"All",search?.value||"");renderCart();return gone}return []}).catch(()=>{if(menuHeld){menuHeld=false;renderProducts(tabs?.querySelector("button.active")?.dataset.category||"All",search?.value||"")}return []});
}
// Checkout asks for this when the server refuses an item, so the tray can name what left it.
window.AZAL_MENU_RESYNC=()=>syncMenu();
// "Order again" (0032, owner-approved concept 2026-11-30): a past order's dishes go back in the tray at today's menu
// and prices. Nothing is ordered: the guest reviews the tray and pays as usual. A dish that is not on today's menu,
// or a choice the dish no longer offers, is named in the tray, never dropped silently. lines: [{menu_item_id,
// quantity, name_en, name_fr, name_ar, options:[{option_id, quantity}]}]. Returns {added, missing, changed} (names).
window.AZAL_REORDER=lines=>{
 const nm=l=>(language==="fr"?l.name_fr:language==="ar"?l.name_ar:l.name_en)||l.name_en||"";
 const added=[],missing=[],changed=[];
 for(const l of Array.isArray(lines)?lines:[]){
  const p=products.find(x=>x.id===String(l&&l.menu_item_id));const q=Math.max(1,Math.min(50,Math.trunc(Number(l&&l.quantity)||1)));
  if(!p||p.available===false){if(!missing.includes(nm(l)))missing.push(nm(l));continue}
  let key=String(p.id);
  const opts=Array.isArray(l.options)?l.options.filter(o=>o&&o.option_id):[];
  const name=localizedProduct(p).name;
  // a server before 0032 cannot say which choices each unit had: the dish goes in as the menu lists it, named for a check
  if(l.optionsUnknown&&OPT&&OPT.hasOptions(p)&&!changed.includes(name))changed.push(name);
  if(OPT&&opts.length){const sel=new Map();for(const o of opts)sel.set(String(o.option_id),(sel.get(String(o.option_id))||0)+Math.max(1,Math.trunc(Number(o.quantity)||1)));const want=OPT.keyOf(p.id,sel);const k=OPT.normalizeKey(p,want);if(!k){if(!missing.includes(nm(l)))missing.push(nm(l));continue}const kept=OPT.effectiveSel(p,k);if(![...sel].every(([o,n])=>kept.get(o)===n)&&!changed.includes(name))changed.push(name);key=k}
  cart.set(key,Math.min(50,(cart.get(key)||0)+q));if(!added.includes(name))added.push(name);
 }
 trayNotice=[missing.length?t("reorderMissing").replace("{dishes}",missing.join(", ")):"",changed.length?t("reorderChanged").replace("{dishes}",changed.join(", ")):""].filter(Boolean).join(" ");
 renderCart();
 if(added.length){announce(t("reorderAdded").replace("{dishes}",added.join(", ")));openCart()}
 return {added,missing,changed};
};
// On a deployed page the menu waits for the live branch menu before it shows any dish (at most 2.5 s, then
// the shipped menu shows and place_order stays the guard), so an unavailable dish never flashes up.
if(AZAL_MENU&&AZAL_MENU.live&&window.AZAL_MENU_DOC){menuHeld=true;if(typeof setTimeout==="function")setTimeout(()=>{if(menuHeld){menuHeld=false;renderProducts(tabs?.querySelector("button.active")?.dataset.category||"All",search?.value||"")}},2500)}
if(!primeMenuSync()){renderProducts();renderCart();loadMenu().then(syncMenu)}else syncMenu();
// Coming back to the page re-reads at once. Switching tabs fires visibilitychange; switching windows or apps
// fires only focus, and a page restored from the back/forward cache fires only pageshow (Muse's live check, 2026-11-30).
let menuSyncAt=0;const syncSoon=()=>{const now=Date.now();if(now-menuSyncAt<1500)return;menuSyncAt=now;syncMenu()};
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")syncSoon()});
window.addEventListener?.("focus",syncSoon);window.addEventListener?.("pageshow",e=>{if(e&&e.persisted)syncSoon()});
if(typeof setInterval==="function")setInterval(()=>{if(document.visibilityState!=="hidden")syncMenu()},60000);

productGrid?.addEventListener("click",e=>{const b=e.target.closest("[data-add]")||e.target.closest("[data-options]");if(!b)return;const ask=!b.dataset.add;const id=String(b.dataset.add||b.dataset.options);const item=products.find(x=>x.id===id);if(!item||item.available===false||pausedUntil())return;const put=key=>{trayNotice="";cart.set(key,(cart.get(key)||0)+1);renderCart();announce(t("cartLive").replace("{dish}",dishName(key)));const active=tabs?.querySelector("button.active");renderProducts(active?.dataset.category||"All",search?.value||"");productGrid.querySelector(`[data-add="${id}"]`)?.focus()};if(OPT&&OPT.hasOptions(item)&&typeof OPT.open==="function"&&(ask||OPT.needsChoice(item))){OPT.open(item,{onAdd:put,returnTo:b});return}put(id);});
checkoutModal?.addEventListener("click",e=>{const b=e.target.closest("#coItems [data-change]");if(!b)return;trayNotice="";const id=String(b.dataset.change),next=(cart.get(id)||0)+Number(b.dataset.delta);if(next<=0){cart.delete(id);announce(t("cartLiveRemoved").replace("{dish}",dishName(id)));}else cart.set(id,next);renderCart();const active=tabs?.querySelector("button.active");if(productGrid)renderProducts(active?.dataset.category||"All",search?.value||"");if(!cart.size){closeModal();openCart()}else{const same=checkoutModal.querySelector(`#coItems [data-change="${CSS.escape(id)}"][data-delta="${b.dataset.delta}"]`);same?.focus()}});
cartItems?.addEventListener("click",e=>{const b=e.target.closest("[data-change]");if(!b)return;trayNotice="";const id=String(b.dataset.change),next=(cart.get(id)||0)+Number(b.dataset.delta);if(next<=0){cart.delete(id);announce(t("cartLiveRemoved").replace("{dish}",dishName(id)));}else cart.set(id,next);renderCart();const active=tabs?.querySelector("button.active");renderProducts(active?.dataset.category||"All",search?.value||"")});
tabs?.addEventListener("click",e=>{const b=e.target.closest("button[data-category]");if(!b)return;if(search&&search.value){search.value="";renderProducts("All","")}markSection(b.dataset.category,true)});
search?.addEventListener("input",e=>{if(activeGuide&&e.target.value.trim()){activeGuide=null;sufraCompass?.querySelectorAll("button[data-sufra-category]").forEach(x=>{x.classList.remove("active");x.setAttribute("aria-pressed","false")});tabs?.querySelectorAll("button[data-category]").forEach(x=>{const active=x.dataset.category==="All";x.classList.toggle("active",active);x.setAttribute("aria-pressed",String(active))});if(sufraStatus)sufraStatus.textContent=t("sufraStatusInitial")}const active=tabs?.querySelector("button.active");renderProducts(active?.dataset.category||"All",e.target.value)});
sufraCompass?.addEventListener("click",e=>{
 const b=e.target.closest("button[data-sufra-category]");
 if(!b)return;
 const category=b.dataset.sufraCategory;
 activeGuide=category;
 if(search)search.value="";
 tabs?.querySelectorAll("button[data-category]").forEach(x=>{const active=x.dataset.category===category;x.classList.toggle("active",active);x.setAttribute("aria-pressed",String(active))});
 sufraCompass.querySelectorAll("button[data-sufra-category]").forEach(x=>{const active=x===b;x.classList.toggle("active",active);x.setAttribute("aria-pressed",String(active))});
 renderProducts(category,"");
 if(sufraStatus)sufraStatus.textContent=t("sufraStatus"+category);
 const guide=document.getElementById("sufra-guide");if(guide&&guide.open)guide.open=false; // F-WALK-5: close on select, dishes in view
 const reducedMotion=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 $("menu")?.scrollIntoView({behavior:reducedMotion?"auto":"smooth",block:"start"});
});

$("cartOpen")?.addEventListener("click",openCart);
 stickyCartBar?.addEventListener("click",openCart);
$("cartClose")?.addEventListener("click",closeCart);
backdrop?.addEventListener("click",closeCart);
checkoutButton?.addEventListener("click",()=>{if(checkoutModal){closeCart();pickupState.keep=pickupState.choice??pickupState.keep;pickupState.plan=null;pickupState.pending=null;pickupState.gen++;pickupState.choice=null;pickupState.showAll=false;if(checkoutMessage)checkoutMessage.textContent="";if(typeof clearRitual==="function")clearRitual();renderPickup();checkoutModal.classList.add("open");document.body.classList.add("locked")}});
$("modalClose")?.addEventListener("click",closeModal);
$("placeDemoOrder")?.addEventListener("click",()=>{const count=[...cart.values()].reduce((a,b)=>a+b,0);if(typeof ritualKeys==="function"){ritualIds=[...cart.keys()];renderRitual();}if(checkoutMessage)checkoutMessage.textContent=`${t("thankYou")}. ${t("demoContains")} ${itemsLabel(count)}. ${typeof pickupLabel==="function"?pickupLabel()+" ":""}${t("notSent")}`.replace(/\.\./g,".");/* F-WALK-1: a preview never destroys the guest's tray */renderCart();const active=tabs?.querySelector("button.active");renderProducts(active?.dataset.category||"All",search?.value||"")});
checkoutModal?.addEventListener("click",e=>{if(e.target.id==="checkoutModal")closeModal()});
toggle?.addEventListener("click",()=>setNavOpen(!nav?.classList.contains("open")));
nav?.addEventListener("click",e=>{if(e.target&&e.target.closest&&e.target.closest("a"))setNavOpen(false)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeCart();closeModal();setNavOpen(false)}});
if($("year"))$("year").textContent=new Date().getFullYear();
// #48 / Decision 27 (owner-approved concept 2026-12-03): the checkout is ONE sheet in a fixed order: the order's own
// lines, the pickup time, then (in checkout.js) points, details, one summary and the button carrying the same amount.
// The header holds the title and the ✕ side by side, so the ✕ has its own space and never sits over an input.
(function shapeSheet(){
 if(typeof document.createElement!=="function")return;
 const panel=checkoutModal&&checkoutModal.querySelector(".checkout-panel");if(!panel||panel.querySelector(".co-head"))return;
 const head=document.createElement("div");head.className="co-head";
 const titles=document.createElement("div");titles.className="co-head-titles";
 const kick=panel.querySelector(".section-kicker"),h=panel.querySelector("#checkoutTitle"),x=$("modalClose");
 if(kick)titles.append(kick);if(h)titles.append(h);head.append(titles);if(x)head.append(x);panel.prepend(head);
 const items=document.createElement("div");items.className="co-items";items.id="coItems";head.after(items);
 const pk=$("pickup");if(pk)items.after(pk);
 const foot=document.createElement("div");foot.className="co-foot";
 const btn=$("placeDemoOrder");if(btn){btn.before(foot);foot.append(btn)}
 const tot=$("checkoutTotals");if(tot)foot.before(tot);
 renderCart();
})();


[$("languageToggle"),...document.querySelectorAll("[data-lang-quick]")].forEach(b=>{if(!b)return;b.hidden=LANGS_FROZEN;b.addEventListener("click",()=>{language=NEXT_LANG[language]||"en";applyLanguage()})});
applyLanguage();

/* Sufra for N (Claude, prototype): suggest a shared spread for a table size. Illustrative only. */
function sufraSpread(n){
 const g=Math.max(1,Math.min(12,Math.round(Number(n)||0)));const half=Math.ceil(g/2);
 const lines=[["lamb-mandi",Math.ceil(half/2)],["chicken-mandi",Math.floor(half/2)],["salta",1],["fahsa",g>=6?1:0],["yemeni-rashoosh-bread",half],["hummus",g>=6?2:1],["adeni-chai",g]];
 // Keyed by slug, not by a storefront number: slugs are what the database rows carry, so a spread
 // survives the menu being reordered and silently drops a dish the owner has retired.
 return lines.filter(([,q])=>q>0).map(([slug,qty])=>{const p=products.find(x=>x.slug===slug&&x.available!==false);return p?{id:p.id,qty}:null}).filter(Boolean);
}
var sfnSize=null,sfnLines=[];const sufraN=document.getElementById("sufraN");
function renderSufraN(){
 const root=document.getElementById("sufraN");if(!root)return;
 root.querySelectorAll("button[data-sfn-size]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.sfnSize)===sfnSize)));
 const list=document.getElementById("sfnList"),foot=document.getElementById("sfnFoot");if(!list||!foot)return;
 if(!sfnSize){list.innerHTML="";foot.hidden=true;return}
 const live=sfnLines.filter(l=>l.qty>0);
 if(!live.length){list.innerHTML=`<li class="sfn-empty">${t("sfnEmpty")}</li>`;foot.hidden=true;return}
 list.innerHTML=live.map(l=>{const p=products.find(x=>x.id===String(l.id)),v=localizedProduct(p);return `<li class="sfn-line"><span class="sfn-name">${escHtml(v.name)}</span><span class="sfn-qty"><button type="button" data-sfn-change="${escHtml(l.id)}" data-delta="-1" aria-label="${t("removeOne")}: ${escHtml(v.name)}">−</button><span aria-live="off">${l.qty}</span><button type="button" data-sfn-change="${escHtml(l.id)}" data-delta="1" aria-label="${t("addOne")}: ${escHtml(v.name)}">+</button></span></li>`}).join("");
 const total=live.reduce((s,l)=>s+(products.find(p=>p.id===String(l.id))||{price:0}).price*l.qty,0);
 document.getElementById("sfnTotalValue").textContent=money(total);foot.hidden=false;
}
sufraN?.addEventListener("click",e=>{
 const size=e.target.closest("button[data-sfn-size]");
 if(size){sfnSize=Number(size.dataset.sfnSize);sfnLines=sufraSpread(sfnSize);renderSufraN();return}
 const ch=e.target.closest("button[data-sfn-change]");
 if(ch){const l=sfnLines.find(x=>x.id===Number(ch.dataset.sfnChange));if(l)l.qty=Math.max(0,Math.min(20,l.qty+Number(ch.dataset.delta)));renderSufraN();return}
 if(e.target.closest("#sfnAdd")){const live=sfnLines.filter(l=>l.qty>0);if(!live.length)return;live.forEach(l=>cart.set(l.id,(cart.get(l.id)||0)+l.qty));renderCart();const active=tabs?.querySelector("button.active");renderProducts(active?.dataset.category||"All",search?.value||"");announce(t("sfnAdded").replace("{n}",sfnSize).replace("{count}",live.reduce((a,l)=>a+l.qty,0)));}
});

/* P3 pickup-time step, INERT PREVIEW (Claude). Rules = docs/p3-pickup-ui.md defaults; no backend, nothing sent or stored. */
const PICKUP={open:660,close:1260,prep:20,step:15,last:1245,tz:"America/Toronto"};
function pickupPlan(nowMin,c){
 const first=c.open+c.prep,up=(m,s)=>Math.ceil(m/s)*s,range=(a)=>{const out=[];for(let m=a;m<=c.last;m+=c.step)out.push(m);return out};
 if(nowMin<c.open)return {status:"before_open",day:"today",asap:null,slots:range(up(first,c.step))};
 if(up(nowMin+c.prep,5)>c.last)return {status:"closed_today",day:"tomorrow",asap:null,slots:range(up(first,c.step))};
 const asap=Math.max(up(nowMin+c.prep,5),first);
 return {status:"open",day:"today",asap,slots:range(up(asap+1,c.step))};
}
function torontoMinutes(d){try{const p=new Intl.DateTimeFormat("en-CA",{timeZone:PICKUP.tz,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(d);return Number(p.find(x=>x.type==="hour").value)*60+Number(p.find(x=>x.type==="minute").value)}catch{return d.getHours()*60+d.getMinutes()}}
const oneDot=x=>x.replace(/\.\./g,".");
function fmtMin(m){return new Intl.DateTimeFormat(locale(),{hour:"numeric",minute:"2-digit",timeZone:"UTC"}).format(new Date(Date.UTC(2026,0,1,Math.floor(m/60),m%60)))}
// F-WALK-7: real plurals instead of "1 article(s)" (Arabic: one / two / 3-10 / 11+ forms).
function itemsLabel(n){if(language==="fr")return n<=1?`${n} article`:`${n} articles`;if(language==="ar"){let c="other";try{c=new Intl.PluralRules("ar").select(n)}catch{}return c==="one"?"صنف واحد":c==="two"?"صنفان":c==="few"?`${n} أصناف`:c==="many"?`${n} صنفاً`:`${n} صنف`}return n===1?"1 item":`${n} items`}
var pickupState={choice:null,showAll:false,plan:null,keep:null,pending:null,gen:0};
// P1-2 (0050): on the live site the list comes from the server (checkout.js sets AZAL_PICKUP_SOURCE to pickup_plan), so
// the page never offers a time place_order refuses (Saturday 11:30) or hides one it accepts (Saturday 21:45). Until it
// answers, nothing can be chosen. PICKUP stays only as the fallback for the preview and for a server without 0050.
function pickupLocalPlan(){return pickupPlan(torontoMinutes(new Date()),PICKUP)}
function renderPickup(){
 const box=document.getElementById("pickupOptions");if(!box)return;
 if(!pickupState.plan){
  const src=typeof window!=="undefined"&&typeof window.AZAL_PICKUP_SOURCE==="function"?window.AZAL_PICKUP_SOURCE:null;
  if(src){
   if(!pickupState.pending){
    const gen=++pickupState.gen;
    box.innerHTML="";box.setAttribute("aria-busy","true");
    pickupState.pending=Promise.resolve().then(src).catch(()=>null).then(p=>{
     if(gen!==pickupState.gen)return;
     pickupState.pending=null;pickupState.plan=p||pickupLocalPlan();box.removeAttribute("aria-busy");renderPickup();
    });
   }
   return;
  }
  pickupState.plan=pickupLocalPlan();
 }
 const plan=pickupState.plan;
 let keptGone=false;
 if(!plan.slots.length&&plan.asap===null){pickupState.choice=null;const n=document.getElementById("pickupNote");if(n)n.textContent=t("pickupNone");box.innerHTML="";return}
 if(pickupState.choice===null){const k=pickupState.keep;const ok=k==="asap"?plan.asap!==null:k!=null&&plan.slots.includes(Number(k));keptGone=k!=null&&!ok;pickupState.choice=ok?k:(plan.asap!==null?"asap":String(plan.slots[0]));if(ok&&k!=="asap"&&plan.slots.indexOf(Number(k))>=3)pickupState.showAll=true}
 const note=document.getElementById("pickupNote");
 if(note)note.textContent=oneDot(plan.status==="before_open"?t("pickupBeforeOpen").replace("{time}",fmtMin(plan.opens??PICKUP.open)):plan.status==="closed_today"?t("pickupClosedToday").replace("{day}",t("pickupTomorrow")).replace("{time}",fmtMin(plan.slots[0])):keptGone?t("pickupKeptGone"):"");
 const radio=(val,label,cls)=>`<label class="${cls}"><input type="radio" name="pickup" value="${val}"${pickupState.choice===val?" checked":""}><span>${label}</span></label>`;
 // #48 concept: the nearest time and three more as chips; "More times" shows the rest.
 const shown=pickupState.showAll?plan.slots:plan.slots.slice(0,3);
 box.innerHTML=(plan.asap!==null?radio("asap",t("pickupAsap").replace("{time}",fmtMin(plan.asap)),"pickup-asap"):"")+
  `<p class="pickup-later" id="pickupLaterLabel">${plan.asap!==null?t("pickupLater"):t("pickupLaterTomorrow")}</p><div class="pickup-slots" role="group" aria-labelledby="pickupLaterLabel">`+shown.map(m=>radio(String(m),fmtMin(m),"pickup-slot")).join("")+`</div>`+
  (!pickupState.showAll&&plan.slots.length>3?`<button type="button" class="text-link dark-link pickup-more" id="pickupMore">${t("pickupMore")}</button>`:"");
 const tz=document.getElementById("pickupTz");
 if(tz){let local="";try{local=Intl.DateTimeFormat().resolvedOptions().timeZone}catch{}tz.hidden=local===PICKUP.tz}
}
function pickupLabel(){const plan=pickupState.plan;if(!plan)return "";const v=pickupState.choice;const time=v==="asap"?fmtMin(plan.asap):fmtMin(Number(v));return t("pickupChosen").replace("{time}",(plan.day==="tomorrow"?t("pickupTomorrow")+" ":"")+time)}
// F-WALK-2 (lead walk 22:05): the chosen pickup time survives closing and reopening the sheet. Kept in memory only:
// the sheet promises "Nothing you choose here is sent, stored or charged", so the choice is not written to storage.
document.addEventListener("change",e=>{if(e.target&&e.target.name==="pickup"){pickupState.choice=e.target.value}});
document.addEventListener("click",e=>{if(e.target&&e.target.id==="pickupMore"){pickupState.showAll=true;renderPickup();document.querySelector('.pickup-slots input[type="radio"]:not(:checked)')?.focus()}});

/* "Eat it the Yemeni way" serving-ritual PREVIEW (Claude). Rules = docs/serving-ritual.md; DRAFT until the kitchen confirms. Inert. */
function ritualKeys(ids){
 // Slugs again: the ritual describes kinds of dish, so it must not depend on menu numbering.
 const slugs=new Set(ids.map(id=>{const p=products.find(x=>x.id===String(id).split("~")[0]);return p?p.slug:""}));
 const has=slug=>slugs.has(slug),out=[];
 const stew=has("fahsa")||has("salta"),platter=has("lamb-mandi")||has("chicken-mandi")||has("haneeth-lamb"),bread=has("sahawiq")||has("yemeni-rashoosh-bread"),chai=has("adeni-chai"),juice=has("mango-juice");
 if(!stew&&!platter&&!bread)return [];
 if(stew)out.push("ritualStew");
 if(platter)out.push("ritualPlatter");
 if(bread&&!stew&&out.length<2)out.push("ritualBread");
 out.push(chai?"ritualChai":juice?"ritualJuice":"ritualClose");
 return out.slice(0,3);
}
var ritualIds=[];
function renderRitual(){
 const box=document.getElementById("ritualPreview");if(!box)return;
 const keys=ritualKeys(ritualIds);
 if(!keys.length){box.hidden=true;box.innerHTML="";return}
 box.innerHTML=`<p class="ritual-title">${t("ritualTitle")}</p><ol>${keys.map(k=>`<li>${t(k)}</li>`).join("")}</ol><p class="ritual-draft">${t("ritualDraft")}</p>`;
 box.hidden=false;
}
function clearRitual(){ritualIds=[];const box=document.getElementById("ritualPreview");if(box){box.hidden=true;box.innerHTML=""}}

/* SITE LOOK 2026-12 — home "Start here" picks and today's hours (owner-approved concept, 2026-12-01).
   Function declarations only: applyLanguage() runs above this point, so nothing here may read a
   const declared further down the file. */
// Owner-provided published hours (MENU-DATA.md, 2026-11-28), by Toronto weekday (0 = Sunday), in minutes.
function hoursFor(day){return day===0?[720,1260]:day===6?[720,1320]:[660,1260]}
function renderHeroHours(){
 const el=document.getElementById("heroHours"),navEl=document.getElementById("navHours");if(!el&&!navEl)return;
 let day=new Date().getDay();
 try{const w=new Intl.DateTimeFormat("en-US",{timeZone:"America/Toronto",weekday:"short"}).format(new Date());day=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(w)}catch{}
 const configured=profileHoursFor(day);
 if(configured){
  for(const x of [el,navEl])if(x){
   if(configured.closed){x.hidden=true;continue}
   x.textContent=t("hoursToday").replace("{hours}",profileTime(configured.opens)+"–"+profileTime(configured.closes));x.hidden=false;
  }
  return;
 }
 const [o,c]=hoursFor(day<0?1:day);
 const f=m=>new Intl.DateTimeFormat(locale(),{hour:"numeric",minute:"2-digit",timeZone:"UTC"}).format(new Date(Date.UTC(2026,0,1,Math.floor(m/60),m%60)));
 const span="\u2066"+f(o)+"–"+f(c)+"\u2069";
 for(const x of [el,navEl])if(x){x.textContent=t("hoursToday").replace("{hours}",span);x.hidden=false}
}
// Visit (owner-approved concept, 2026-12-09). The street address is a real-world fact only the owner supplies: until it is
// set here, the section keeps its "address will be posted" line and the map card stays hidden. Set it to the exact
// one-line address the owner gives (e.g. number, street, city, province, postal code) and nothing else changes.
function azalAddress(){return ""}
function renderVisit(){
 const p=window.AZAL_BUSINESS_PROFILE||{};
 const parts=[p.street_address,p.city,p.postal_code].filter(v=>typeof v==="string"&&v.trim());
 const addr=(parts.length&&typeof p.street_address==="string"&&p.street_address.trim()?parts.join(", "):azalAddress()).trim();
 const line=document.getElementById("visitAddress"),card=document.querySelector(".visit-card[data-show-when='owner-facts']");
 if(!line||!card)return;
 if(!addr){line.hidden=true;card.hidden=true;return}
 line.textContent=addr;line.hidden=false;card.hidden=false;
 const txt=document.querySelector('#visit [data-i18n="visitText"],#visit [data-i18n="visitTextOpen"]');if(txt){txt.dataset.i18n="visitTextOpen";txt.textContent=t("visitTextOpen")}
 const dir=document.getElementById("visitDirections");if(dir)dir.href="https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(addr);
 renderProfilePhone();
}
function renderBusinessProfile(){
 renderFooterHours();renderProfilePhone();renderHeroHours();renderVisit();
 if(typeof renderMenuHours==="function")renderMenuHours();
}
// Real-menu slugs first (menu thread, 2026-12-01); the sample menu's slugs keep the row full until it lands.
function renderHomePicks(){
 const HOME_PICKS=["lamb-mandi-special-deal","lamb-mandi","fahsa","masoub","chicken-mandi","adeni-chai"];
 const box=document.getElementById("homePicks");if(!box)return;
 const shown=HOME_PICKS.map(s=>products.find(p=>p.slug===s&&p.available!==false)).filter(Boolean).slice(0,4);
 const section=box.closest(".picks");if(section)section.hidden=!shown.length;
 const paused=Boolean(pausedUntil());
 box.innerHTML=shown.map(p=>{const v=localizedProduct(p);const offer=/offer|deal/i.test(String(p.category)+" "+String(p.slug));
  const from=(p.groups||[]).some(g=>(g.required||g.min>0)&&(g.choices||[]).some(c=>c.deltaCents>0));
  const price=money((p.priceCents||0)/100);const img=safeImg(p.image);
  const desc=String(v.description||"").split(/(?<=[.!?])\s/)[0];
  const opts=OPT&&OPT.hasOptions(p);
  return `<article class="pick-card${offer?" pick-offer":""}"><div class="pick-img">${img?`<img src="${escHtml(img)}" alt="${escHtml(v.name)}" loading="lazy" decoding="async" data-pick-img>`:`<span class="photo-slot" aria-hidden="true"></span>`}</div><div class="pick-body">${offer?`<span class="pick-kicker">${t("pickOffer")}</span>`:""}<h3>${escHtml(v.name)}</h3><p>${escHtml(desc)}</p><div class="pick-foot"><span class="pick-price">${from?escHtml(t("pickFrom").replace("{price}",price)):price}</span>${paused?"":`<button class="pick-add" type="button" data-pick="${escHtml(p.id)}" aria-label="${escHtml(t(opts?"pickChoose":"pickAdd").replace("{dish}",v.name))}">+</button>`}</div></div></article>`}).join("");
 // A photo that fails to load falls back to the plate placeholder, never a broken-image icon.
 box.querySelectorAll("img[data-pick-img]").forEach(im=>{const swap=()=>{const s=document.createElement("span");s.className="photo-slot";s.setAttribute("aria-hidden","true");im.replaceWith(s)};if(im.complete&&im.naturalWidth===0&&im.src)swap();else im.addEventListener("error",swap,{once:true})});
}
// One quick add for every page (home picks, the story map): a dish with choices opens the sheet, a plain dish goes straight in.
function quickAdd(p,b){
 if(!p||p.available===false||pausedUntil())return;
 const put=key=>{trayNotice="";cart.set(key,(cart.get(key)||0)+1);renderCart();announce(t("cartLive").replace("{dish}",dishName(key)))};
 if(OPT&&OPT.hasOptions(p)&&typeof OPT.open==="function"){OPT.open(p,{onAdd:put,returnTo:b});return}
 put(p.id);
}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-pick]");if(!b)return;quickAdd(products.find(x=>x.id===b.dataset.pick),b)});
renderHomePicks();renderHeroHours();renderVisit();renderFooterHours();renderProfilePhone();
window.AZAL_PROFILE_READY=renderBusinessProfile;
// Desktop menu: the bag is a panel that stays open (CSS, min-width 1180px), so screen readers must see it too.
function syncBagPanel(){const d=document.getElementById("cartDrawer");if(!d||!document.body.classList.contains("page-menu"))return;const wide=window.matchMedia&&window.matchMedia("(min-width:1180px)").matches;if(wide)d.setAttribute("aria-hidden","false");else if(!d.classList.contains("open"))d.setAttribute("aria-hidden","true")}
try{const mq=window.matchMedia("(min-width:1180px)");mq.addEventListener?.("change",syncBagPanel)}catch{}
document.getElementById("cartDrawer")?.addEventListener("transitionend",syncBagPanel);
document.querySelector(".close-cart")?.addEventListener("click",()=>setTimeout(syncBagPanel,0));
syncBagPanel();
