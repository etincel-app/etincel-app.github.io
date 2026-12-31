/** Étincel' : script du Sheet modèle. Les données restent dans ce Sheet ; l'écran est la page commune (URL_FRONT). */
const TABLES = {
  Evenements: ['id', 'nom', 'date', 'jours', 'feuille', 'delai', 'mention', 'mode', 'structure', 'smail', 'stel', 'conservation', 'max', 'champs', 'structures', 'description', 'archive', 'telperdu', 'limite'],
  Participants: ['id', 'event', 'nom', 'pronoms', 'mail', 'tel', 'msg', 'appli', 'cree', 'lien', 'empreinte', 'suite', 'orga', 'pause', 'reserve', 'statut', 'offre', 'reponses', 'contacte'],
  Signalements: ['id', 'date', 'event', 'par', 'vise', 'viseId', 'motif', 'note', 'classe', 'eventId', 'viseEmpreinte', 'parId'],
  Admins: ['cle', 'nom', 'mail', 'event', 'par', 'masque', 'tel', 'creer', 'excel'],
  Choix: ['event', 'de', 'vers', 'mail', 'tel', 'msg', 'retire'],
  Refus: ['event', 'de', 'vers'],
  Bannis: ['nom', 'empreinte'],
  'Photos participants': ['id', 'event', 'data', 'visib', 'masque', 'cree', 'v'],
  'Photos événement': ['event', 'data', 'part', 'logo', 'v'],
  'Photos admins': ['id', 'data', 'visib', 'cree', 'v']
};
const VERSION = '5.0.5';
// Adresse « Raw » du fichier version.json publié sur GitHub. Vide = pas de vérification.
const ADRESSE_VERSION = 'https://app.etincel.app/version.json';
// Adresse de la page commune d'Étincel' (GitHub Pages), avec le « / » final. Ne pas modifier.
const URL_FRONT = 'https://app.etincel.app/';
// Adresse du site de présentation (« en savoir plus », « mettre à jour »).
const URL_SITE = 'https://www.etincel.app/';
// Facultatif : à remplir seulement si l'e-mail d'accès admin n'arrive pas (ton adresse e-mail, entre apostrophes).
const MAIL_ADMIN = '';
/** Adresse /exec : celle retenue à la première ouverture du déploiement. */
function exec_() {
  return PropertiesService.getScriptProperties().getProperty('URL_EXEC') || ScriptApp.getService().getUrl();
}
/** Première ouverture de l'adresse /exec après le déploiement : on retient l'adresse et on envoie son lien admin au propriétaire (une seule fois). */
function premierAcces_() {
  try {
    const props = PropertiesService.getScriptProperties();
    const adresse = ScriptApp.getService().getUrl();
    if (!adresse || adresse.indexOf('/exec') < 0 || props.getProperty('ACCES_ENVOYE')) return;
    const cle = props.getProperty('CLE_ADMIN');
    if (!cle) return;  // installer n'a pas encore été lancé
    props.setProperty('URL_EXEC', adresse);
    props.setProperty('ACCES_ENVOYE', '1');
    envoyerAccesAdmin_(cle);
  } catch (erreur) { Logger.log('Envoi automatique du lien admin impossible : ' + erreur); }
}
/** Lien vers la page, par exemple lienPage_('p=ID'). Avec la page GitHub, l'identifiant de cet Apps Script est ajouté
 *  pour que la page commune sache à quelle base s'adresser. */
function lienPage_(requete) {
  const exec = exec_();
  if (!URL_FRONT) return exec + '?' + requete;
  const m = /\/macros\/s\/([^\/]+)\//.exec(exec);
  return URL_FRONT + '?' + (m ? 'api=' + m[1] + '&' : '') + requete;
}
const CANAUX = ['mail', 'tel', 'msg'];
const ATTENTE = 'attente:';  // demande de co-admin pas encore validée
const MESSAGERIES = ['Snapchat', 'Signal', 'Telegram', 'Discord', 'Autre'];

/** À exécuter une fois depuis l'éditeur : crée les onglets et la clé administrateur. */
function installer() {
  // Les participants sont dans une feuille par événement, créée avec l'événement.
  Object.keys(TABLES).filter(function (n) { return n !== 'Participants'; }).forEach(feuille_);
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('CLE_ADMIN')) { props.setProperty('CLE_ADMIN', jeton_()); oublierProps_(); }
  // Effacement automatique des coordonnées, chaque nuit, après la fin des Étincel'.
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'purger'; })) {
    ScriptApp.newTrigger('purger').timeBased().everyDays(1).atHour(3).create();
  }
  Logger.log('Clé administrateur : ' + props.getProperty('CLE_ADMIN'));
  Logger.log('Page admin : ADRESSE_DE_DEPLOIEMENT?admin=' + props.getProperty('CLE_ADMIN'));
  envoyerAccesAdmin_(props.getProperty('CLE_ADMIN'));
}

/** Envoie à l'adresse du compte Google son accès admin, en lien prêt à cliquer. */
function envoyerAccesAdmin_(cle) {
  try {
    let mail = '';
    try { mail = Session.getEffectiveUser().getEmail(); } catch (e1) {}
    if (!mailValide_(mail)) { try { mail = Session.getActiveUser().getEmail(); } catch (e2) {} }
    if (!mailValide_(mail)) mail = MAIL_ADMIN;
    if (!mailValide_(mail)) {
      Logger.log('E-mail non envoyé : adresse du compte introuvable. Renseigne MAIL_ADMIN en haut du fichier.');
      return;
    }
    const adresse = exec_();
    if (adresse && adresse.indexOf('/exec') > 0) {
      courrierLien_(mail, 'Ton accès admin Étincel\' est prêt', lienPage_('admin=' + cle), TEXTE_ADMIN_);
      Logger.log('Mail « Ton accès admin » envoyé à ' + mail + ' (quota restant aujourd\'hui : ' + MailApp.getRemainingDailyQuota() + ').');
    } else {  // pas encore publiée : l'adresse manque, on envoie la clé et la marche à suivre
      envoyerMail_(mail, 'Ta clé admin pour Étincel\'',
        'Clé administrateur : ' + cle + '\n\nAprès avoir publié l\'application (Déployer > Nouveau déploiement), ' +
        'relance la fonction installer : tu recevras ton lien admin prêt à cliquer.\n\n' +
        'NE PARTAGE CETTE CLÉ AVEC PERSONNE.');
      Logger.log('Mail « Ta clé admin » (sans lien : l\'adresse /exec n\'est pas encore connue. Après avoir déployé, ouvre-la une fois dans le navigateur : le mail avec le lien partira tout seul) envoyé à ' + mail + '.');
    }
  } catch (erreur) { Logger.log('E-mail non envoyé : ' + erreur); }  // la clé reste dans le journal
  Logger.log('Fin de l\'envoi de l\'accès admin.');
}

// Version B : la page GitHub appelle ces fonctions par POST. Seules celles-ci sont accessibles.
const FONCTIONS_API = ['adminOptions','infosEvenement','inscrire','adminInscrire','monProfil','signaler','enregistrerChoix','seRetirer',
  'adminListe','adminCompteurs','adminParticipants','adminMonNom','adminMaPhoto','adminEnregistrerPhoto','adminPhotoVisib','adminSupprimerPhoto','adminPhotosAdmins','adminExport','adminCreer','adminDurees','adminRenommer','adminAutoriserCreation','adminAutoriserExcel','adminMode','adminSuspendre','adminEvenementsDe','refuserInvitation','mettreEnPause','adminAjouter','infosInvitation','demanderCoAdmin',
  'adminRepondre','adminRevoquer','adminSupprimerEvenement','adminRetirer','adminFiche','adminModifier',
  'adminRetirerAccord','adminModifierCoAdmin','adminSupprimerCoAdmin','adminClasser','adminNoter',
  'adminContact','adminEnvoyerLien','adminEnvoyerAcces','envoyerMonAcces','envoyerMonLien','adminPartagerLien','reserverContacts','adminStructure','adminToutSupprimer','retrouverLien','retrouverLienTel','adminQrRegenerer','rejoindreEvenement',
  'photo','maPhoto','enregistrerPhoto','photoVisibilite','supprimerPhoto','logoEvenement','adminPhoto','adminMasquerPhoto','adminPhotoOptions','adminLogo','photosListe','adminPhotos','confirmerPlace','enregistrerReponses','modifierMonProfil','adminLimite','adminChamps','adminDupliquer','adminContacte','adminContactesRaz','adminArchiver','adminTelPerdu','adminJournal','adminChoixLimite'];
/* Après une modification, l'écran se recharge toujours : on joint tout de suite les données fraîches à la réponse,
   ce qui évite un second aller-retour. L'appli les garde quelques secondes, pour ce seul rechargement. */
const CHANGE_PROFIL_ = ['enregistrerPhoto', 'supprimerPhoto', 'enregistrerChoix', 'mettreEnPause', 'refuserInvitation', 'confirmerPlace'];
const CHANGE_ADMIN_ = ['adminQrRegenerer', 'adminPhotoOptions', 'adminLogo', 'adminCreer', 'adminDurees', 'adminRenommer', 'adminAutoriserCreation', 'adminAutoriserExcel', 'adminMode', 'adminRepondre', 'adminRevoquer', 'adminSupprimerEvenement', 'adminModifierCoAdmin',
  'adminSupprimerCoAdmin', 'adminClasser', 'adminNoter', 'adminStructure', 'adminToutSupprimer', 'adminAjouter', 'adminInscrire', 'adminEnregistrerPhoto', 'adminPhotoVisib', 'adminSupprimerPhoto', 'adminLimite', 'adminChamps', 'adminDupliquer', 'adminMonNom', 'adminArchiver', 'adminTelPerdu'];
function actualise_(q, resultat) {
  try {
    const a = q.a || [];
    if (CHANGE_PROFIL_.indexOf(q.f) >= 0 && typeof a[0] === 'string') return {f: 'monProfil', a: [a[0]], r: monProfil(a[0])};
    if (q.f === 'inscrire' && typeof resultat === 'string') return {f: 'monProfil', a: [resultat], r: monProfil(resultat)};
    if (CHANGE_ADMIN_.indexOf(q.f) >= 0 && typeof a[0] === 'string') return {f: 'adminListe', a: [a[0]], r: adminListe(a[0])};
  } catch (e) { /* sans importance : l'appli redemandera elle-même */ }
  return undefined;
}
/* ---------- Mesure de durée et mémoire de requête ---------- */
/* Chaque appel écrit une ligne « [mesure] » dans le journal d'exécution d'Apps Script (menu « Exécutions »).
   Si la propriété de script MESURE vaut 1, la ligne est aussi ajoutée dans l'onglet « Mesures » du Sheet. */
let MESURE_ = { lectures: 0, ecritures: 0, props: 0, feuilles: 0 };
let PROPS_ = null, REPERE_ = '', QUOTAS_ = null;
function props_() {
  if (!PROPS_) { MESURE_.props++; PROPS_ = PropertiesService.getScriptProperties().getProperties(); }
  return PROPS_;
}
function prop_(cle) { return props_()[cle] || ''; }
function oublierProps_() { PROPS_ = null; }
function noterMesure_(f, ms, ok) {
  try {
    const ligne = '[mesure] ' + f + ' : ' + ms + ' ms · lectures de feuille ' + MESURE_.lectures + ' · écritures ' + MESURE_.ecritures +
      ' · onglets lus ' + MESURE_.feuilles + ' · lectures de propriétés ' + MESURE_.props + (ok ? '' : ' · erreur');
    console.log(ligne);
    if (prop_('MESURE') === '1') {
      const f2 = classeur_().getSheetByName('Mesures') || classeur_().insertSheet('Mesures');
      f2.appendRow([new Date(), VERSION, f, ms, MESURE_.lectures, MESURE_.ecritures, MESURE_.props, ok ? 'ok' : 'erreur']);
    }
  } catch (e) { /* la mesure ne doit jamais gêner une demande */ }
}
function doPost(e) {
  let sortie;
  const t0 = Date.now(); let nom = '?', ok = true;
  MESURE_ = { lectures: 0, ecritures: 0, props: 0, feuilles: 0 }; MEMO = {}; PROPS_ = null; REPERE_ = ''; QUOTAS_ = null; INDICE_ = ''; NOUVEAU_ = '';
  try {
    const q = JSON.parse(e.postData.contents); nom = String(q.f);
    INDICE_ = String(q.e || '').slice(0, 80);  // indice envoyé par la page (événement de la personne) : jamais une preuve, seulement l'onglet à ouvrir en premier
    if (FONCTIONS_API.indexOf(q.f) < 0) throw new Error('Fonction inconnue.');
    sortie = {ok: true, r: globalThis[q.f].apply(null, q.a || [])};
    sortie.p = actualise_(q, sortie.r);
  } catch (erreur) { ok = false; sortie = {ok: false, e: String(erreur && erreur.message || erreur)}; }
  MEMO = null; INDICE_ = ''; NOUVEAU_ = '';
  noterMesure_(nom, Date.now() - t0, ok);
  return ContentService.createTextOutput(JSON.stringify(sortie === undefined ? {ok: true} : sortie))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  premierAcces_();
  const requete = ['e', 'p', 'admin', 'invite'].filter(function (k) { return p[k]; })
    .map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&');
  const lien = requete ? lienPage_(requete) : '';
  const corps = lien
    ? '<p style="font-family:sans-serif;font-size:18px;margin:24px">Étincel\' s\'ouvre ici : <a target="_top" href="' + lien.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '">ouvrir la page</a></p>'
    : '<p style="font-family:sans-serif;font-size:18px;margin:24px"><b>Étincel\' est prêt.</b></p>' +
      '<p style="font-family:sans-serif;font-size:16px;margin:24px">Ton lien admin vient de t\'être envoyé par e-mail : ouvre le message « Ton accès admin pour Étincel\' » et clique sur le lien (regarde aussi dans les indésirables).</p>';
  return HtmlService.createHtmlOutput(corps)
    .setTitle('Étincel\'').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- Participants ---------- */

/** Places restantes, seulement quand l'organisation a fixé une limite (sinon null : rien à afficher). */
function restantes_(ev) {
  return mode_(ev) !== 'collecte' && Math.floor(Number(ev.max)) > 0 ? Math.max(0, capacite_(ev) - places_(ev.id)) : null;
}
/** QR code régénéré : clé secrète ajoutée au lien public (vide = lien d'origine, toujours valable). */
function qrCle_(eventId) { return prop_('QRK_' + eventId); }
function qrVerifier_(eventId, q, cleAdmin) {
  const k = qrCle_(eventId);
  if (!k || q === k) return;
  if (cleAdmin && peut_(role_(cleAdmin), eventId)) return;  // l'équipe d'organisation passe toujours
  throw new Error('Ce QR code n\'est plus valable. Demande le nouveau à l\'équipe d\'organisation.');
}
function adminQrRegenerer(cle, eventId) {
  exiger_(cle, eventId);
  evenement_(eventId);
  PropertiesService.getScriptProperties().setProperty('QRK_' + eventId, jeton_().slice(0, 10));
  oublierProps_();
  return true;
}
function infosEvenement(eventId, q, cleAdmin) {
  qrVerifier_(eventId, q, cleAdmin);
  const ev = evenement_(eventId);
  return { nom: ev.nom, date: ev.date, debut: debut_(ev), fin: fin_(ev), etat: etat_(ev), mention: ev.mention, mode: mode_(ev),
    structure: structNom_(ev), structures: mode_(ev) === 'collecte' ? structures_(ev) : [], smail: ev.smail, stel: ev.stel,
    archive: ev.archive === '1', telperdu: ev.telperdu === '1', sansDate: !ev.date && mode_(ev) !== 'collecte', complet: mode_(ev) !== 'collecte' && places_(ev.id) >= capacite_(ev), restantes: restantes_(ev), champs: champs_(ev) };
}
/* ---------- Limites, liste d'attente ---------- */
const QUOTAS_DEFAUT = { mystere: 50, lumiere: 50, collecte: 100 };
// Adresse « /exec » du compteur (onglet « Quotas ») : vide = limites par défaut, inchangeables.
const URL_QUOTAS = 'https://script.google.com/macros/s/AKfycbw04UBcR4sZ98S5ODc_ecmTD-POJAoYZL81Z0BnV87sEKnpOP-VAPlQBLN-10TFTBZKow/exec';
const DELAI_OFFRE_MS = 24 * 3600 * 1000;
function hex_(octets) { return Array.prototype.map.call(octets, function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
/** Repère de cette installation (12 signes) : à donner au fondateur pour obtenir un quota plus élevé. */
function repere_() {
  if (REPERE_) return REPERE_;
  let url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) {}
  REPERE_ = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'etincel|' + url)).slice(0, 12);
  return REPERE_;
}
/** Réglages de cette installation, lus auprès du compteur (onglets Options, Tarifs, Messages) : profil, valeur de chaque option, tarifs, messages.
    Mémorisés 5 minutes ; si le compteur est injoignable, on garde les derniers réglages connus (sinon : tout permis sauf le macaron). */
const REGLAGES_DEFAUT = { profil: 'Gratuit', options: { macaron: false, photos: true, bdd_collecte: true, bdd_mystere_lumiere: false, logo: true, collecte: true, ajout: true, champs: true, dupliquer: true, mode_mystere: true, mode_lumiere: true, evenements: 999, coadmins: 99,
  places_mystere_lumiere: QUOTAS_DEFAUT.mystere, places_collecte: QUOTAS_DEFAUT.collecte }, tarifs: [], messages: [] };
function reglages_() {
  if (QUOTAS_) return QUOTAS_;  // une seule fois par demande
  let r = JSON.parse(JSON.stringify(REGLAGES_DEFAUT));
  QUOTAS_ = r;
  if (demoActif_()) {  // démo : tout est permis, y compris les options payantes
    Object.keys(r.options).forEach(function (k) { r.options[k] = typeof r.options[k] === 'boolean' ? true : (k.indexOf('places_') === 0 ? 100 : 99); });
    r.profil = 'Démo';
    return r;
  }
  if (!URL_QUOTAS) return r;
  try {
    const cache = CacheService.getScriptCache();
    let j = cache.get('REGLAGES');
    if (!j && !cache.get('REGLAGES_KO')) {
      let rep = null;
      try { rep = UrlFetchApp.fetch(URL_QUOTAS + '?quota=' + repere_(), { muteHttpExceptions: true }); } catch (e2) { rep = null; }
      if (rep && rep.getResponseCode() === 200) {
        j = rep.getContentText(); cache.put('REGLAGES', j, 300);  // 5 minutes : une option activée apparaît vite
        try { const p = PropertiesService.getScriptProperties(); if (p.getProperty('REGLAGES_DERNIERS') !== j) p.setProperty('REGLAGES_DERNIERS', j); oublierProps_(); } catch (e3) { /* sans importance */ }
      } else cache.put('REGLAGES_KO', '1', 300);  // compteur injoignable : on n'insiste pas pendant 5 minutes
    }
    if (!j) j = prop_('REGLAGES_DERNIERS');  // derniers réglages connus
    const o = JSON.parse(j || '{}');
    if (o.options) Object.keys(r.options).forEach(function (k) {
      if (typeof r.options[k] === 'boolean') { if (typeof o.options[k] === 'boolean') r.options[k] = o.options[k]; }
      else if (isFinite(Number(o.options[k])) && o.options[k] !== '' && o.options[k] !== null) r.options[k] = Math.max(0, Math.floor(Number(o.options[k])));
    });
    if (o.profil) r.profil = String(o.profil);
    if (Array.isArray(o.tarifs)) r.tarifs = o.tarifs;
    if (Array.isArray(o.messages)) r.messages = o.messages;
    if (o.commande && typeof o.commande === 'object') r.commande = { paypal: o.commande.paypal === true };  // COMMANDE : interrupteur lu dans le Sheet de gestion
  } catch (e) { Logger.log('Réglages non lus : ' + e); }  // réglages par défaut
  return r;
}
function quotas_() {
  const o = reglages_().options;
  return { mystere: o.places_mystere_lumiere, lumiere: o.places_mystere_lumiere, collecte: o.places_collecte };
}
/** Valeur d'une option (oui/non ou nombre) pour cette installation. */
function opt_(code) { return reglages_().options[code]; }
/** Arrête la demande si l'option n'est pas disponible pour cette installation. */
function exigerOption_(code) {
  if (opt_(code)) return;
  const t = reglages_().tarifs.filter(function (x) { return x.code === code; })[0];
  throw new Error('Option non disponible' + (t ? ' : ' + t.titre : '') + '. Ouvre ton profil > Options pour la demander.');
}
/** Mode autorisé ? Collecte : option « collecte ». Mystère / Lumière : colonnes « Mode mystère » / « Mode lumière » des Options ; une colonne absente (ancien Sheet) compte comme « oui », seul un « non » explicite bloque. */
function exigerMode_(mode) {
  if (mode === 'collecte') return exigerOption_('collecte');
  if (opt_(mode === 'lumiere' ? 'mode_lumiere' : 'mode_mystere') === false) throw new Error('Mode non disponible pour ton profil. Ouvre ton profil > Options pour le demander.');
}
/** Nombre d'événements ouverts en même temps : on n'en crée pas un de plus au-delà de la limite. */
function exigerPlaceEvenement_() {
  const n = lire_('Evenements').filter(function (ev) { return etat_(ev) !== 'clos'; }).length, max = opt_('evenements');
  if (n >= max) throw new Error('Limite atteinte : ' + max + ' événement' + (max > 1 ? 's' : '') + ' ouvert' + (max > 1 ? 's' : '') + ' en même temps. Ouvre ton profil > Options pour en demander plus.');
}
/** Nombre de co-admins : on n'en ajoute pas un de plus au-delà de la limite. */
function exigerPlaceCoAdmin_() {
  const vus = {};
  lire_('Admins').forEach(function (a) { if (String(a.event).indexOf(ATTENTE) !== 0) vus[a.cle] = 1; });
  const max = opt_('coadmins');
  if (Object.keys(vus).length >= max) throw new Error('Limite atteinte : ' + max + ' co-admin' + (max > 1 ? 's' : '') + ' au maximum. Ouvre ton profil > Options pour en demander plus.');
}
function quota_(ev) { return quotas_()[mode_(ev)]; }
/** Nombre de places de cette Étincel' : la limite choisie, jamais au-delà du quota. */
function capacite_(ev) {
  const q = quota_(ev), m = Math.floor(Number(ev.max)) || 0;
  return m > 0 ? Math.min(m, q) : q;
}
function erreurQuota_(ev) {
  return new Error('Limite atteinte : ' + quota_(ev) + ' personnes au maximum. Pour l\'augmenter, contacte le fondateur d\'Étincel\' en indiquant ton repère : ' + repere_() + '.');
}
function offreExpiree_(p) { return !p.offre || Date.now() - new Date(p.offre).getTime() > DELAI_OFFRE_MS; }
/** '' (inscrit·e), 'attente', 'offre' (place proposée, 24 h) ou 'expire' (délai dépassé : sorti·e de la liste). */
function statutEff_(p) {
  if (p.statut === 'offre' && offreExpiree_(p)) return 'expire';
  return p.statut === 'attente' || p.statut === 'offre' || p.statut === 'expire' ? p.statut : '';
}
function places_(eventId) {
  return participantsDe_(eventId).filter(function (x) { return x.event === eventId && (statutEff_(x) === '' || statutEff_(x) === 'offre'); }).length;
}
function enteteParticipants_(f) {
  const n = TABLES.Participants.length;
  if (f.getLastColumn() < n) f.getRange(1, f.getLastColumn() + 1, 1, n - f.getLastColumn()).setValues([TABLES.Participants.slice(f.getLastColumn())]);
}
function majParticipant_(p, colonnes) {
  const ev = evenement_(p.event), f = feuilleEvenement_(ev);
  enteteParticipants_(f);
  const i = ongletPourModifier_(ev, f).map(function (x) { return x.id; }).indexOf(p.id);
  if (i < 0) return;
  Object.keys(colonnes).forEach(function (col) {
    f.getRange(i + 2, TABLES.Participants.indexOf(col) + 1).setValue(colonnes[col] ? "'" + colonnes[col] : '');
    memoVider_('Participants');
    p[col] = colonnes[col];
  });
}
/** Après un départ, une limite augmentée ou un délai écoulé : les offres expirées sortent de la liste, les places libres vont aux suivant·es. */
function entretien_(eventId) {
  const ev = evenement_(eventId);
  if (mode_(ev) === 'collecte' || etat_(ev) === 'clos') return;
  const gens = participantsDe_(ev.id).filter(function (x) { return x.event === ev.id; });
  gens.filter(function (x) { return x.statut === 'offre' && offreExpiree_(x); }).forEach(function (x) { majParticipant_(x, { statut: 'expire', offre: '' }); });
  const cap = capacite_(ev);
  let pris = gens.filter(function (x) { return x.statut === '' || x.statut === undefined || x.statut === 'offre'; }).length;
  gens.filter(function (x) { return x.statut === 'attente'; })
    .sort(function (a, b) { return String(a.cree).localeCompare(String(b.cree)); })
    .forEach(function (x) {
      if (pris >= cap) return;
      pris++;
      majParticipant_(x, { statut: 'offre', offre: new Date().toISOString() });
      envoyerLien_({ type: 'offre', mail: x.mail, lien: lienPage_('p=' + x.id), nom: sujetEv_(ev) });
    });
}
/** La personne appuie sur « S'inscrire » : sa place proposée devient la sienne. */
function confirmerPlace(token) {
  return verrou_(function () {
    const p = participant_(token);
    if (p.statut !== 'offre') throw new Error('Aucune place n\'est proposée pour le moment.');
    if (offreExpiree_(p)) { entretien_(p.event); throw new Error('Le délai de 24 h est dépassé : ta place a été proposée à la personne suivante.'); }
    majParticipant_(p, { statut: '', offre: '' });
    return true;
  });
}
/** Admin ou co-admin : nombre maximal de participant·es et coordonnées de contact de l'organisation. */
function adminLimite(cle, eventId, max, mail, tel) {
  exiger_(cle, eventId);
  return verrou_(function () {
    const ev = evenement_(eventId);
    if (mode_(ev) === 'collecte') throw new Error('Pas de limite choisie en mode collecte.');
    const m = Math.floor(Number(max)) || 0;
    if (m < 0) throw new Error('Nombre de places non valable.');
    if (m > quota_(ev)) throw erreurQuota_(ev);
    modifierPlusieurs_('Evenements', eventId, { max: m ? String(m) : '', smail: texte_(mail, 120), stel: texte_(tel, 30) });
    entretien_(eventId);
    return true;
  });
}

/** Mystère et en lumière : nombre de choix (ou de propositions) par personne. Vide = 5 par défaut, « 0 » = sans limite. */
function limiteChoix_(ev) {
  const v = String(ev.limite === undefined ? '' : ev.limite);
  if (v === '') return 5;
  return Math.max(0, Math.floor(Number(v)) || 0);
}
function limiteEff_(ev) { return mode_(ev) !== 'collecte' ? limiteChoix_(ev) : 0; }
function adminChoixLimite(cle, eventId, n) {
  exiger_(cle, eventId);
  return verrou_(function () {
    const m = Math.floor(Number(n)) || 0;
    if (m < 0 || m > 999) throw new Error('Nombre de choix non valable.');
    modifier_('Evenements', eventId, 'limite', String(m));
    return true;
  });
}

/* ---------- Champs libres ---------- */
function champs_(ev) {
  try { const c = JSON.parse(ev.champs || '[]'); return Array.isArray(c) ? c : []; } catch (e) { return []; }
}
function jsonSur_(t) { try { const o = JSON.parse(t || '[]'); return Array.isArray(o) ? o : []; } catch (e) { return []; } }
function champsValides_(c) {
  return (Array.isArray(c) ? c : []).slice(0, 12).map(function (x) {
    const k = x && x.k === 'texte' ? 'texte' : x && x.k === 'case' ? 'case' : '';
    const o = { t: texte_(x && x.t, 80), k: k };
    if (k === 'texte' && x.p) o.p = 1;  // pastille : la réponse s'affiche seule, à côté du nom
    return o;
  }).filter(function (x) { return x.t; });
}
function reponsesValides_(ev, rep) {
  rep = Array.isArray(rep) ? rep : [];
  const r = champs_(ev).map(function (c, i) {
    const v = rep[i];
    if (c.k === 'case') return v ? '1' : '';
    if (c.k === 'texte' && c.p) return String(v || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (c.k === 'texte') return String(v || '').split(/\r?\n/).slice(0, 3).join('\n').trim().slice(0, 200);
    return '';
  });
  return r.some(Boolean) ? JSON.stringify(r) : '';
}
function adminChamps(cle, eventId, champs) {
  exiger_(cle, eventId);
  if (champs && champs.length) exigerOption_('champs');
  return verrou_(function () {
    const c = champsValides_(champs);
    modifier_('Evenements', eventId, 'champs', c.length ? JSON.stringify(c) : '');
    return true;
  });
}
function enregistrerReponses(token, rep) {
  return verrou_(function () {
    const p = participant_(token);
    majParticipant_(p, { reponses: reponsesValides_(evenement_(p.event), rep) });
    return true;
  });
}

/** La personne corrige elle-même son profil : nom, coordonnées, messagerie, cadenas. Une coordonnée changée n'est plus partagée (elle choisit à nouveau). */
function modifierMonProfil(token, f) {
  f = f || {};
  return verrou_(function () {
    const avant = participant_(token);
    const ev = evenement_(avant.event);
    if (mode_(ev) === 'collecte') throw new Error('Cette collecte ne permet pas de modifier le profil ici.');
    if (etat_(ev) === 'clos') throw new Error('Cette Étincel\' est terminée : le profil ne peut plus être modifié.');
    const apres = Object.assign({}, avant, {
      nom: texte_(f.nom, 60).replace(/\(\s*orga\s*\)/gi, '').trim(), pronoms: avant.pronoms ? texte_(f.pronoms, 30) : '',
      mail: texte_(f.mail, 120), tel: texte_(f.tel, 30), msg: texte_(f.msg, 60), appli: ''
    });
    if (apres.msg) {
      if (MESSAGERIES.indexOf(f.appli) < 0) throw new Error('Peux-tu choisir ta messagerie dans la liste ?');
      apres.appli = f.appli;
    }
    if (!apres.nom) throw new Error('Merci d\'indiquer le prénom ou le pseudo que tu utilises.');
    if (apres.mail && !mailValide_(apres.mail)) throw new Error('Cette adresse e-mail ne semble pas valide.');
    if (!apres.mail && !apres.tel && !apres.msg) throw new Error('Merci de garder au moins une coordonnée.');
    apres.empreinte = empreintes_(apres).join(' ');
    if (lire_('Bannis').some(function (b) { return memePersonne_(b, apres); })) throw new Error('Ces coordonnées ne peuvent pas être enregistrées. L\'équipe d\'organisation peut en parler avec toi.');
    if (participantsDe_(avant.event).some(function (x) { return x.event === avant.event && x.id !== avant.id && memePersonne_(x, apres); })) {
      throw new Error('Ces coordonnées sont déjà utilisées par un autre profil.');
    }
    const reserve = reserveTexte_(f.reserve).split(' ').filter(function (k) { return k && apres[k]; });
    ecrireParticipant_(apres);
    majParticipant_(apres, { reserve: reserve.join(' ') });
    const changes = CANAUX.filter(function (k) { return avant[k] !== apres[k] || (k === 'msg' && avant.appli !== apres.appli) || reserve.indexOf(k) >= 0; });
    if (changes.length) oublierPartages_(avant.id, changes);
    lire_('Admins').forEach(function (a) { if (apres.orga && ref_(a.cle) === apres.orga) masquer_(a.cle, apres); });
    return true;
  });
}

/** « mystere » (réciprocité à l'aveugle, par défaut) ou « lumiere » (invitation visible). */
/** « collecte » : une structure recueille des coordonnées (pas de liste de participants, pas de mise en lien). */
function mode_(ev) { return ev.mode === 'lumiere' ? 'lumiere' : ev.mode === 'collecte' ? 'collecte' : 'mystere'; }

function inscrire(eventId, f) {
  qrVerifier_(eventId, f.q, f.ajoutPar || f.admin);
  let courrier = null;
  const token = verrou_(function () {
    const ev = evenement_(eventId);
    if (etat_(ev) === 'clos') throw new Error('Les inscriptions sont maintenant terminées.');
    if (!ev.date && mode_(ev) !== 'collecte') throw new Error('Les inscriptions ne sont pas encore ouvertes pour cette Étincel\'.');
    if (f.ajoutPar && !peut_(role_(f.ajoutPar), ev.id)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
    const moi = {
      id: jeton_(), event: ev.id, nom: texte_(f.nom, 60).replace(/\(\s*orga\s*\)/gi, '').trim(), pronoms: mode_(ev) === 'collecte' ? '' : texte_(f.pronoms, 30), mail: texte_(f.mail, 120),
      tel: texte_(f.tel, 30), msg: texte_(f.msg, 60), appli: '', cree: new Date().toISOString()
    };
    moi.suite = ev.mention === 'suite' && f.suite ? 'oui' : '';
    moi.reserve = mode_(ev) === 'collecte' ? '' : reserveTexte_(f.reserve);
    // Participation depuis la page d'admin : la clé prouve l'appartenance à l'équipe d'organisation.
    if (f.admin) {
      if (!peut_(role_(f.admin), ev.id)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
      moi.orga = ref_(f.admin);
      if (participantsDe_(ev.id).some(function (x) { return x.event === ev.id && x.orga === moi.orga; })) {
        throw new Error('Tu participes déjà à cette Étincel\'.');
      }
    }
    moi.lien = lienPage_('p=' + moi.id);
    moi.reponses = reponsesValides_(ev, f.reponses);
    if (moi.msg) {
      if (MESSAGERIES.indexOf(f.appli) < 0) throw new Error('Peux-tu choisir ta messagerie dans la liste ?');
      moi.appli = f.appli;
    }
    moi.empreinte = empreintes_(moi).join(' ');
    if (!moi.nom) throw new Error('Merci d\'indiquer le prénom ou le pseudo que tu utilises.');
    if (!moi.mail && !moi.tel && !moi.msg) throw new Error('Pour participer, merci d\'indiquer au moins une coordonnée.');
    if (mode_(ev) !== 'collecte' && !f.majeur) throw new Error('Étincel\' est réservée aux personnes majeures : pour participer, merci de confirmer que tu as 18 ans ou plus.');
    if (!f.accord) throw new Error(mode_(ev) === 'collecte' ? 'Pour envoyer tes coordonnées, merci de cocher la case.' : 'Pour participer, nous avons besoin de ton accord pour apparaître dans la liste.');
    if (lire_('Bannis').some(function (b) { return memePersonne_(b, moi); })) {
      throw new Error(f.ajoutPar ? 'Cette personne a été retirée de l\'Étincel\' : elle ne peut pas être ajoutée.' : 'Ta participation ne peut pas être enregistrée. L\'équipe d\'organisation peut en parler avec toi.');
    }
    const doublon = participantsDe_(ev.id).filter(function (x) { return x.event === ev.id && memePersonne_(x, moi); })[0];
    if (doublon) {
      if (f.ajoutPar) throw new Error('Cette personne est déjà dans la liste (mêmes coordonnées).');
      const meme = function (k) { return moi[k] && doublon[k] && String(moi[k]).toLowerCase().replace(/\s/g, '') === String(doublon[k]).toLowerCase().replace(/\s/g, ''); };
      if (meme('mail')) {
        retrouverLien(doublon.mail, ev.id);
        throw new Error('Cette adresse a déjà un profil : ton lien vient de t\'être envoyé (regarde aussi les indésirables).');
      }
      if (meme('tel')) {
        if (!doublon.mail) throw new Error('Ce numéro a déjà un profil, mais sans e-mail : demande ton lien à l\'équipe d\'organisation.');
        retrouverLien(doublon.mail, ev.id);
        throw new Error('Ce numéro a déjà un profil : ton lien vient d\'être envoyé à ' + masquerMail_(doublon.mail) + '.');
      }
      throw new Error('Ces coordonnées ont déjà un profil : utilise ton lien personnel (ou demande-le à l\'équipe d\'organisation).');
    }
    entretien_(ev.id);  // d'abord les personnes déjà en attente
    let type = 'normal';
    if (f.ajoutPar && places_(ev.id) >= capacite_(ev)) throw new Error(mode_(ev) === 'collecte' ? 'Cette collecte ne peut plus recevoir de coordonnées pour le moment.' : 'Cette Étincel\' est complète : augmente d\'abord le nombre de places dans les réglages.');
    if (!f.admin && places_(ev.id) >= capacite_(ev)) {
      if (mode_(ev) === 'collecte') throw new Error('Cette collecte ne peut plus recevoir de coordonnées pour le moment.');
      moi.statut = 'attente';
      type = 'attente';
    }
    ajouter_('Participants', moi);
    if (MEMO) { INDICE_ = ev.id; NOUVEAU_ = moi.id; }  // (seulement dans une demande de la page ; remis à zéro à la fin)
    // l'écran qui suit s'ouvre sur le bon onglet, et sans relire les choix (personne n'en a encore fait)
    if (f.admin) masquer_(f.admin, moi);
    if (mode_(ev) === 'collecte') courrier = { type: 'collecte', mail: moi.mail, lien: moi.lien, orga: structNom_(ev), contact: contact_(ev) };
    else courrier = { type: type, mail: moi.mail, lien: moi.lien, nom: sujetEv_(ev), contact: contact_(ev) };
    return moi.id;
  });
  envoyerLien_(courrier);  // hors verrou, pour ne pas faire attendre les autres inscriptions
  return token;
}

/** L'équipe d'organisation ajoute à la main une personne qui lui a donné ses coordonnées : mêmes règles qu'une inscription (accord et majorité attestés par l'admin). */
function adminInscrire(cle, eventId, f) {
  exiger_(cle, eventId);
  exigerOption_('ajout');
  inscrire(eventId, Object.assign({}, f || {}, { ajoutPar: cle, admin: '' }));
  return true;
}

/** Envoie son lien personnel à la personne qui vient de s'inscrire avec un e-mail. */
function envoyerLien_(c) {
  if (!c || !mailValide_(c.mail)) return;
  try {
    if (c.type === 'collecte') {
      courrierLien_(c.mail, c.orga + ' a bien reçu tes coordonnées', '', {
        texte: 'Tes coordonnées ont été transmises à ' + c.orga + '.' + (c.contact ? '\n\n' + c.contact : ''),
        petitLien: { texte: 'Supprimer mes coordonnées', url: c.lien } });
    } else if (c.type === 'attente') {
      courrierLien_(c.mail, 'Tu es sur liste d\'attente pour ' + c.nom,
        c.lien, { texte: 'Cette Étincel\' est complète pour le moment : tu es sur liste d\'attente. Si une place se libère, tu seras inscrit·e automatiquement et tu recevras un message.' + (c.contact ? '\nContact : ' + c.contact : '') });
    } else if (c.type === 'offre') {
      courrierLien_(c.mail, 'Bonne nouvelle : une place s\'est libérée pour ' + c.nom, c.lien,
        { texte: 'Tu peux confirmer ton inscription en accédant à ton Étincel\' sous 24 h, en appuyant sur « S\'inscrire ». Sans confirmation, la place sera proposée à la personne suivante.' });
    } else {
      courrierLien_(c.mail, 'Ton lien personnel pour ' + c.nom, c.lien,
        { texte: 'Merci pour ton inscription ! Ce lien te permet de revenir sur ta page, de modifier tes choix et de retrouver tes étincel\'.' });
    }
  } catch (erreur) { Logger.log('Lien non envoyé : ' + erreur); }  // l'inscription reste valable
}

/** « J'ai déjà participé » : envoie UN seul e-mail à l'adresse donnée, avec un lien qui inscrit la personne à l'événement en cours (avec son profil habituel) et lui montre toutes ses Étincel'. Rien n'est dit sur l'existence de l'adresse ; 3 envois par heure, par adresse et par événement. */
function retrouverLien(mail, eventId) {
  const m = texte_(mail, 120).toLowerCase();
  if (!mailValide_(m)) throw new Error('Cette adresse e-mail ne semble pas valide. Peux-tu la vérifier ?');
  const props = PropertiesService.getScriptProperties();
  const cle = 'RL_' + hache_(m + '|' + (eventId || ''));
  let recents = [];
  try { recents = JSON.parse(props.getProperty(cle) || '[]'); } catch (e) { recents = []; }
  recents = (Array.isArray(recents) ? recents : []).filter(function (t) { return Date.now() - t < 3600000; });
  if (recents.length >= 3) return true;  // au plus 3 envois par heure, par adresse et par événement
  const evs = {};
  lire_('Evenements').forEach(function (ev) { evs[ev.id] = ev; });
  const siennes = participantsHorsCollecte_().filter(function (x) {
    return x.mail && x.mail.toLowerCase() === m && x.lien && evs[x.event] && mode_(evs[x.event]) !== 'collecte';
  }).sort(function (x, y) { return String(y.cree).localeCompare(String(x.cree)); });
  if (!siennes.length) return true;
  recents.push(Date.now()); props.setProperty(cle, JSON.stringify(recents));
  const ev = eventId ? evs[eventId] : null;
  const ouvert = ev && mode_(ev) !== 'collecte' && etat_(ev) !== 'clos';
  const deja = ouvert && siennes.filter(function (x) { return x.event === ev.id; })[0];
  const src = deja || siennes[0];
  const lien = lienPage_('p=' + src.id + '&r=' + (ouvert ? ev.id : ''));
  try {
    courrierLien_(m, ouvert ? 'Rejoindre l\'Étincel\' ' + sujetEv_(ev) : 'Tes Étincel\' personnelles', lien, {
      texte: ouvert ? 'Ce lien t\'inscrit à cette Étincel\' avec ton profil habituel et te donne accès à toutes tes Étincel\'.' : 'Ce lien te donne accès à toutes tes Étincel\'.'
    });
  } catch (erreur) { Logger.log('Lien non envoyé : ' + erreur); }
  return true;
}

/** Numéro réduit à ses chiffres, forme internationale : « 06 12 34 56 78 » et « +33 6 12 34 56 78 » donnent le même résultat. */
function telNorm_(t) {
  let d = String(t || '').replace(/[^\d+]/g, '');
  if (d.indexOf('00') === 0) d = '+' + d.slice(2);
  d = d.replace(/\D/g, '');
  if (/^0\d{9}$/.test(d)) d = '33' + d.slice(1);
  return d;
}
/** « Retrouver mon lien » par numéro de téléphone : la personne reçoit toujours la même réponse (connue ou non).
    Si le numéro est connu, l'admin reçoit un e-mail avec un bouton qui renvoie le lien par WhatsApp. */
function retrouverLienTel(tel, eventId) {
  const n = telNorm_(texte_(tel, 40));
  if (n.length < 9) throw new Error('Ce numéro de téléphone ne semble pas valide. Peux-tu le vérifier ?');
  const props = PropertiesService.getScriptProperties();
  const limiter = function (cle, max, duree) {
    let r = [];
    try { r = JSON.parse(props.getProperty(cle) || '[]'); } catch (e) { r = []; }
    r = (Array.isArray(r) ? r : []).filter(function (t) { return Date.now() - t < duree; });
    if (r.length >= max) return false;
    r.push(Date.now()); props.setProperty(cle, JSON.stringify(r)); return true;
  };
  if (!limiter('RT_' + hache_(n + '|' + (eventId || '')), 3, 3600000)) return true;  // 3 demandes par heure, par numéro et par événement
  if (!limiter('RT_TOUS', 20, 3600000)) return true;  // et 20 par heure au total : l'admin n'est pas inondé
  const evs = {};
  lire_('Evenements').forEach(function (ev) { evs[ev.id] = ev; });
  const siennes = participantsHorsCollecte_().filter(function (x) {
    return x.tel && telNorm_(x.tel) === n && x.lien && evs[x.event] && mode_(evs[x.event]) !== 'collecte' && evs[x.event].telperdu === '1';
  }).sort(function (x, y) { return String(y.cree).localeCompare(String(x.cree)); });
  if (!siennes.length) return true;
  const ev = eventId ? evs[eventId] : null;
  const ouvert = ev && mode_(ev) !== 'collecte' && etat_(ev) !== 'clos';
  const src = (ouvert && siennes.filter(function (x) { return x.event === ev.id; })[0]) || siennes[0];
  const lien = lienPage_('p=' + src.id + '&r=' + (ouvert ? ev.id : ''));
  try {
    let mail = '';
    try { mail = Session.getEffectiveUser().getEmail(); } catch (e1) {}
    if (!mailValide_(mail)) mail = MAIL_ADMIN;
    if (!mailValide_(mail)) return true;
    const message = 'Voici ton lien Étincel\' : ' + lien + ' (il est personnel, ne le partage pas).';
    courrierLien_(mail, 'Une personne demande son lien Étincel\'', 'https://wa.me/' + n + '?text=' + encodeURIComponent(message), {
      texte: src.nom + ' (' + (evs[src.event] ? evs[src.event].nom : '') + ') a demandé à retrouver son lien avec le numéro ' + src.tel +
        '. Si c\'est bien elle ou lui, renvoie-lui le lien par WhatsApp avec le bouton ci-dessous.',
      bouton: 'Renvoyer par WhatsApp', individuel: false
    });
  } catch (erreur) { Logger.log('Lien non envoyé : ' + erreur); }
  return true;
}

/** Depuis le lien de l'e-mail : inscrit la personne à l'événement (si elle n'y est pas déjà) avec le profil de son inscription précédente, et renvoie la liste de toutes ses Étincel'. */
function rejoindreEvenement(token, eventId) {
  return verrou_(function () {
    const src = participant_(token);
    const m = (src.mail || '').toLowerCase();
    if (!mailValide_(m)) throw new Error('Ce lien n\'est plus valable.');
    const parMail = function () {
      return participantsHorsCollecte_().filter(function (x) { return x.mail && x.mail.toLowerCase() === m; });
    };
    let courant = token;
    if (eventId) {
      const ev = evenement_(eventId);
      if (mode_(ev) === 'collecte') throw new Error('Cette inscription ne peut pas se faire par ce lien.');
      const exist = parMail().filter(function (x) { return x.event === ev.id; })[0];
      if (exist) courant = exist.id;
      else {
        if (etat_(ev) === 'clos') throw new Error('Les inscriptions sont maintenant terminées.');
        const moi = { id: jeton_(), event: ev.id, nom: src.nom, pronoms: src.pronoms, mail: src.mail, tel: src.tel, msg: src.msg, appli: src.appli,
          reserve: src.reserve, suite: '', cree: new Date().toISOString() };
        moi.lien = lienPage_('p=' + moi.id);
        moi.empreinte = empreintes_(moi).join(' ');
        if (lire_('Bannis').some(function (b) { return memePersonne_(b, moi); })) throw new Error('Ta participation ne peut pas être enregistrée. L\'équipe d\'organisation peut en parler avec toi.');
        ajouter_('Participants', moi);
        courant = moi.id;
      }
    }
    const evs = {};
    lire_('Evenements').forEach(function (e) { evs[e.id] = e; });
    const liste = parMail().filter(function (x) { return evs[x.event] && mode_(evs[x.event]) !== 'collecte'; }).map(function (x) {
      const e = evs[x.event];
      return { id: x.id, nom: e.date ? e.nom + ' (' + dateFr_(e.date) + ')' : e.nom, moi: x.nom, debut: debut_(e), fin: fin_(e) };
    });
    return { token: courant, liste: liste };
  });
}

/** a***@gmail.com : assez pour se reconnaître, pas assez pour être deviné. */
function masquerMail_(m) {
  const i = String(m).indexOf('@');
  return i < 1 ? '***' : m.slice(0, Math.min(2, i)) + '***' + m.slice(i);
}
function dateFr_(d) { return String(d || '').split('-').reverse().join('/'); }
function mailValide_(mail) { return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(mail || ''); }

const TEXTE_ADMIN_ = { texte: 'Bienvenue dans Étincel\' ! Voici le lien vers ton espace admin. Il est personnel : garde-le pour toi.', individuel: false };
const TEXTE_COADMIN_ = { texte: 'Tu as été nommé·e co-admin de cette Étincel\'. Voici ton lien personnel pour participer à l\'organisation. Garde-le pour toi.', individuel: false };
const PIED_TEXTE_ = 'Cet événement a été généré grâce à Étincel\', toi aussi crée tes propres rencontres.';
function sujetEv_(ev) { return ev.nom + (ev.date ? ' du ' + dateFr_(ev.date) : ''); }
/** Collecte : jusqu'à 5 structures organisatrices, chacune avec nom, prénom, téléphone et e-mail (colonne « structures », en JSON). */
const MAX_STRUCTURES = 5;
function structures_(ev) {
  let l = [];
  try { l = JSON.parse(ev.structures || '[]'); } catch (e) { l = []; }
  l = (Array.isArray(l) ? l : []).map(function (x) { return { s: String(x.s || ''), p: String(x.p || ''), t: String(x.t || ''), m: String(x.m || '') }; })
    .filter(function (x) { return x.s || x.p; });
  // Événement créé avant : sa structure unique devient la première.
  if (!l.length && mode_(ev) === 'collecte' && (ev.structure || ev.stel || ev.smail)) l = [{ s: ev.structure || '', p: '', t: ev.stel || '', m: ev.smail || '' }];
  return l;
}
function noms_(liste) {
  const n = liste.map(function (x) { return x.s || x.p; });
  return n.length > 1 ? n.slice(0, -1).join(', ') + ' et ' + n[n.length - 1] : (n[0] || '');
}
/** Nom affiché de l'organisation : les structures (collecte), sinon le nom de l'événement. */
function structNom_(ev) { return (mode_(ev) === 'collecte' ? noms_(structures_(ev)) : '') || ev.nom; }
function lignesStructures_(liste) {
  return liste.map(function (x) {
    return (x.s || x.p) + ' : ' + [x.s ? x.p : '', x.t, x.m].filter(Boolean).join(' · ');
  }).join('\n');
}
function structuresValides_(entree) {
  let l = (Array.isArray(entree) ? entree : []).map(function (x) { return { s: texte_(x && x.s, 80), p: texte_(x && x.p, 40), t: texte_(x && x.t, 30), m: texte_(x && x.m, 120) }; })
    .filter(function (x) { return x.s || x.p || x.t || x.m; });
  if (!l.length) throw new Error('Indique au moins une structure organisatrice.');
  if (l.length > MAX_STRUCTURES) throw new Error('Cinq structures au maximum.');
  l.forEach(function (x, i) {
    const n = l.length > 1 ? ' (structure ' + (i + 1) + ')' : '';
    if (!x.s && !x.p) throw new Error('Indique le nom de la structure ou un prénom' + n + '.');
    if (!x.t && !x.m) throw new Error('Indique un téléphone ou un e-mail' + n + '.');
    if (x.m && !mailValide_(x.m)) throw new Error('Cette adresse e-mail ne semble pas valide' + n + '.');
    if (x.t && x.t.replace(/\D/g, '').length < 6) throw new Error('Ce numéro de téléphone ne semble pas valide' + n + '.');
  });
  return l;
}
function champsStructures_(l) { return { structure: noms_(l), structures: JSON.stringify(l), smail: l[0].m, stel: l[0].t }; }
function contact_(ev) { return mode_(ev) === 'collecte' ? lignesStructures_(structures_(ev)) : [ev.stel, ev.smail].filter(Boolean).join(' · '); }
function htmlEchappe_(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Envoi d'un e-mail par le service Gmail (plafond Gmail : 500 par jour sur un compte gmail.com, 2 000 sur Workspace),
    avec repli sur MailApp (plafond Apps Script : 100 par jour sur gmail.com) si Gmail refuse. */
function envoyerMail_(mail, sujet, brut, options) {
  if (demoActif_()) { Logger.log('Démo : e-mail non envoyé (' + sujet + ').'); return 'demo'; }
  try {
    GmailApp.sendEmail(mail, sujet, brut, options || {});
    return 'gmail';
  } catch (erreur) {
    Logger.log('Envoi par Gmail impossible (' + erreur + ') : repli sur MailApp.');
    MailApp.sendEmail(mail, sujet, brut, options || {});
    return 'mailapp';
  }
}

/** E-mail avec le lien caché derrière un texte ; version sans mise en forme en secours.
    o : texte, bouton, individuel (false = pas d'avertissement « lien personnel »), petitLien {texte, url}, sansPied. */
function courrierLien_(mail, sujet, lien, o) {
  o = o || {};
  const bouton = o.bouton || 'Accès à mes étincel\'';
  const alerte = !lien || o.individuel === false ? '' : 'Ce lien est personnel : ne le partage pas.';
  const aide = 'Si le bouton ne s\'ouvre pas, copie le lien ci-dessous dans ton navigateur.';
  const html = htmlEchappe_;
  const brut = (o.texte ? o.texte : sujet) +
    (lien ? '\n\n' + bouton + ' :\n' + lien + '\n\n' + aide + '\n' + lien : '') + (alerte ? '\n\n' + alerte : '') +
    (o.petitLien ? '\n\n' + o.petitLien.texte + ' : ' + o.petitLien.url : '') + (o.sansPied ? '' : '\n\n' + PIED_TEXTE_);
  envoyerMail_(mail, sujet, brut, {
    htmlBody: '<div style="font-family:Arial,sans-serif;font-size:16px;color:#16313a">' +
      (o.texte ? '' : '<p><b>' + html(sujet) + '</b></p>') + (o.texte ? '<p>' + html(o.texte).replace(/\n/g, '<br>') + '</p>' : '') +
      (lien ? '<br><p><a href="' + html(lien) + '" style="display:inline-block;background:#0891b2;color:#ffffff;' +
      'text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:24px">' + html(bouton) + '</a></p><br>' +
      '<p style="font-size:14px">' + html(aide) + '</p>' +
      '<p style="font-size:13px;background:#ecf8fb;border:1px solid #9fd8e5;border-radius:8px;padding:10px;word-break:break-all;user-select:all">' + html(lien) + '</p><br>' : '') +
      (alerte ? '<p style="font-size:13px"><b>' + alerte + '</b></p>' : '') +
      (o.petitLien ? '<p style="font-size:12px"><a href="' + html(o.petitLien.url) + '" style="color:#555">' + html(o.petitLien.texte) + '</a></p>' : '') +
      (o.sansPied ? '' : piedCourrier_()) + '</div>'
  });
}

/** Bas de tous les e-mails : phrase en italique, mot « Étincel' » (image manuscrite) et logo rond, tous deux cliquables vers « savoir plus ». */
function piedCourrier_() {
  if (!URL_FRONT) return '<p style="margin-top:22px;font-size:13px;font-style:italic;color:#555">' + htmlEchappe_(PIED_TEXTE_) + '</p>';
  const page = URL_SITE;
  const mot = '<a href="' + page + '" style="text-decoration:none"><img src="' + URL_FRONT + 'mot-etincel.png" height="26" alt="Étincel\'" style="vertical-align:middle;border:0;color:#0891b2;font-size:18px"></a>';
  return '<table role="presentation" width="100%" style="margin-top:22px;border-top:1px solid #9fd8e5"><tr>' +
    '<td style="padding-top:12px;font-size:13px;font-style:italic;color:#555;line-height:30px">Cet événement a été généré grâce à ' + mot + ', toi aussi crée tes propres rencontres.</td>' +
    '<td width="56" align="right" style="padding-top:12px"><a href="' + page + '"><img src="' + URL_FRONT + 'icone-192.png" width="48" height="48" alt="" style="border-radius:50%;display:block"></a></td>' +
    '</tr></table>';
}

/** Pour envoyer par messagerie : numéro et pseudo ne sont transmis qu'à l'admin principal·e. */
function adminContact(cle, eventId, participantId) {
  const p = inscritGere_(role_(cle), eventId, participantId);
  const r = role_(cle);
  // L'admin principal·e et les co-admins de l'événement voient les coordonnées pour contacter ; un·e co-admin ne voit jamais celles d'une personne qui le·la concerne (masque).
  const voit = r.principal || !recoupe_(r.masque, p.empreinte);
  return { tel: voit ? p.tel : '', appli: voit ? p.appli : '', msg: voit ? p.msg : '', mail: mailValide_(p.mail), adresse: voit && mailValide_(p.mail) ? p.mail : '' };
}

/** Collecte : marque (ou démarque) un contact comme « contacté par … le … », pour que toute l'équipe le voie. */
function adminContacte(cle, eventId, participantId, oui) {
  const r = role_(cle);
  if (!peut_(r, eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  return verrou_(function () {
    if (mode_(evenement_(eventId)) !== 'collecte') throw new Error('Réservé au mode collecte.');
    const p = participant_(participantId);
    if (p.event !== eventId) throw new Error('Contact introuvable.');
    majParticipant_(p, { contacte: oui ? (r.nom || 'l\'admin principal·e').replace(/\|/g, ' ') + '|' + new Date().toISOString().slice(0, 10) : '' });
    return true;
  });
}
function adminContactesRaz(cle, eventId) {
  exiger_(cle, eventId);
  return verrou_(function () {
    if (mode_(evenement_(eventId)) !== 'collecte') throw new Error('Réservé au mode collecte.');
    // Une seule écriture pour tous les contacts « contactés » (avant : une écriture par contact).
    const ev = evenement_(eventId), f = feuilleEvenement_(ev);
    enteteParticipants_(f);
    const col = TABLES.Participants.indexOf('contacte') + 1, cases = [];
    ongletPourModifier_(ev, f).forEach(function (x, i) { if (x.event === eventId && x.contacte) cases.push([i + 2, col]); });
    viderCellules_(f, cases);
    memoVider_('Participants');
    return true;
  });
}

/** Renvoie son lien à une personne inscrite, sans montrer son adresse. */
function adminEnvoyerLien(cle, eventId, participantId, mailSaisi) {
  const p = inscritGere_(role_(cle), eventId, participantId);
  let mail = p.mail;
  if (!mailValide_(mail)) {  // pas d'adresse connue : celle que l'admin vient de saisir, enregistrée dans la fiche
    mail = texte_(mailSaisi, 120);
    if (!mailValide_(mail)) throw new Error('Indique l\'adresse e-mail du destinataire.');
    verrou_(function () { p.mail = mail; ecrireParticipant_(p); });
  }
  limite_('EL_' + p.id, 15);
  courrierLien_(mail, 'Ton lien personnel pour ' + sujetEv_(evenement_(eventId)),
    lienPage_('p=' + p.id), { texte: 'Ce lien te permet de revenir sur ta page, de modifier tes choix et de retrouver tes étincel\'.' });
}

/** Renvoie son accès à un·e co-admin (par l'admin principal·e ou la personne qui l'a nommé·e). */
function adminEnvoyerAcces(cle, eventId, cleCoAdmin, mailSaisi) {
  const r = role_(cle);
  const a = lire_('Admins').filter(function (x) { return x.event === eventId && x.cle === cleCoAdmin; })[0];
  if (!a || !(r.principal || a.par === cle)) throw new Error('Cet envoi est réservé à la personne qui a nommé ce·tte co-admin.');
  let mail = a.mail;
  if (!mailValide_(mail)) {
    mail = texte_(mailSaisi, 120);
    if (!mailValide_(mail)) throw new Error('Indique l\'adresse e-mail du destinataire.');
    definirMailAdmin_(cleCoAdmin, mail);
  }
  limite_('EA_' + cleCoAdmin, 15);
  courrierLien_(mail, 'Ton accès co-admin pour ' + sujetEv_(evenement_(eventId)),
    lienPage_('admin=' + a.cle), TEXTE_COADMIN_);
}

/** Enregistre l'adresse d'un·e co-admin (dans toutes ses lignes). */
function definirMailAdmin_(cleCoAdmin, mail) {
  verrou_(function () {
    const f = feuille_('Admins'), col = TABLES.Admins.indexOf('mail') + 1;
    lire_('Admins').forEach(function (a, i) { if (a.cle === cleCoAdmin) { f.getRange(i + 2, col).setValue("'" + mail); memoVider_('Admins'); } });
  });
}

/** Admin ou co-admin : envoie par e-mail, depuis le compte de l'Étincel', un lien d'événement ou d'invitation à l'adresse saisie. */
function adminPartagerLien(cle, mail, lien, message) {
  role_(cle);
  const m = texte_(mail, 120);
  if (!mailValide_(m)) throw new Error('Indique l\'adresse e-mail du destinataire.');
  if (String(lien).indexOf(lienPage_('x=1').split('?')[0]) !== 0) throw new Error('Ce lien ne peut pas être envoyé.');
  limite_('PL_' + cle, 15);
  let sujet = 'Tu es invité·e à une Étincel\'';
  try {
    const q = String(lien).match(/[?&](e|invite)=([^&]+)/);
    if (q) {
      const v = decodeURIComponent(q[2]);
      const ev = lire_('Evenements').filter(function (x) { return q[1] === 'e' ? x.id === v : invitation_(x.id) === v; })[0];
      if (ev) sujet = 'Tu es invité·e à ' + sujetEv_(ev);
    }
  } catch (e3) {}
  courrierLien_(m, sujet, String(lien).slice(0, 400),
    { bouton: 'Ouvrir l\'Étincel\'', individuel: false, texte: texte_(message, 300) });
}

/** Envoie à l'admin ou au·à la co-admin son propre accès, à l'adresse de son compte (un clic, sans programme de messagerie). */
function envoyerMonAcces(cle, mailSaisi) {
  const r = role_(cle);
  let mail = '';
  if (r.principal) {
    try { mail = Session.getEffectiveUser().getEmail(); } catch (e1) {}
    if (!mailValide_(mail)) mail = MAIL_ADMIN;
  } else {
    const ligne = lire_('Admins').filter(function (a) { return a.cle === cle && mailValide_(a.mail); })[0];
    mail = ligne ? ligne.mail : '';
  }
  if (!mailValide_(mail)) {  // pas d'adresse connue : celle saisie, enregistrée pour la suite
    mail = texte_(mailSaisi, 120);
    if (!mailValide_(mail)) throw new Error('Indique ton adresse e-mail.');
    if (!r.principal) definirMailAdmin_(cle, mail);
  }
  limite_('MA_' + cle, 60);
  if (r.principal) courrierLien_(mail, 'Ton accès admin Étincel\' est prêt', lienPage_('admin=' + cle), TEXTE_ADMIN_);
  else {
    let sujet = 'Ton accès co-admin Étincel\'';
    try {
      const l = lire_('Admins').filter(function (a) { return a.cle === cle && a.event.indexOf(ATTENTE) !== 0; })[0];
      if (l) sujet = 'Ton accès co-admin pour ' + sujetEv_(evenement_(l.event));
    } catch (e2) {}
    courrierLien_(mail, sujet, lienPage_('admin=' + cle), TEXTE_COADMIN_);
  }
  return true;
}

/** Envoie à un·e participant·e son propre lien, à l'adresse de son inscription (ou à celle qu'il ou elle saisit, alors enregistrée). */
function envoyerMonLien(token, mailSaisi) {
  const p = participant_(token);
  let mail = p.mail;
  if (!mailValide_(mail)) {
    mail = texte_(mailSaisi, 120);
    if (!mailValide_(mail)) throw new Error('Indique ton adresse e-mail.');
    verrou_(function () { p.mail = mail; ecrireParticipant_(p); });
  }
  limite_('ML_' + token, 60);
  const ev = evenement_(p.event);
  courrierLien_(mail, 'Ton lien personnel pour ' + sujetEv_(ev), lienPage_('p=' + token),
    { texte: 'Ce lien te permet de revenir sur ta page, de modifier tes choix et de retrouver tes étincel\'.' });
  return true;
}

/** Un envoi toutes les « secondes » secondes par accès : évite d'épuiser le quota d'e-mails. */
function limite_(cle, secondes) {
  const props = PropertiesService.getScriptProperties();
  const k = 'LIM_' + cle.slice(0, 60);
  const dernier = Number(props.getProperty(k) || 0);
  if (Date.now() - dernier < (secondes || 60) * 1000) throw new Error('Un envoi vient d\'être fait : réessaie dans un instant.');
  props.setProperty(k, String(Date.now()));
}

/** En pause (choix de la personne, « 1 ») ou suspendue par l'équipe d'organisation (« 2 ») : plus aucun partage possible, dans les deux sens. */
function enPause_(x) { return x.pause === '1' || x.pause === '2'; }

function inscritGere_(r, eventId, participantId) {
  const p = participant_(participantId);
  if (p.event !== eventId || !peut_(r, eventId)) throw new Error('Cette personne fait partie d\'un autre événement.');
  return p;
}

function monProfil(token) {
  return lectureSeule_(function () { return monProfil_(token); });
}
function monProfil_(token) {
  const moi = participant_(token);
  const ev = evenement_(moi.event);
  const etat = etat_(ev);
  const orgas = orgas_(ev.id);
  const mode = mode_(ev);
  const res = { event: { id: ev.id, nom: ev.nom, date: ev.date, debut: debut_(ev), fin: fin_(ev), etat: etat, mode: mode, archive: ev.archive === '1', restantes: restantes_(ev), champs: champs_(ev), contact: contact_(ev), limite: limiteEff_(ev) },
                moi: { statut: statutEff_(moi), offreFin: moi.statut === 'offre' && moi.offre ? new Date(new Date(moi.offre).getTime() + DELAI_OFFRE_MS).toISOString() : '', reponses: jsonSur_(moi.reponses), reserve: (moi.reserve || '').split(' ').filter(Boolean), nom: nomAffiche_(moi, orgas), nomBrut: moi.nom, pronoms: moi.pronoms, mail: moi.mail, tel: moi.tel, msg: moi.msg, appli: moi.appli, pause: enPause_(moi), suspendu: moi.pause === '2' },
                autres: [] };
  const po = optionsPhotos_(ev), phs = po.part ? photosParticipants_(ev.id) : {};
  if (po.part || po.logo) {
    res.photos = { part: po.part, logo: po.logo, logoV: po.logo ? po.v : '' };
    if (po.part && phs[moi.id]) res.moi.ph = { v: phs[moi.id].visib || 'tous', m: phs[moi.id].masque === '1' };
  }
  if (mode === 'collecte' || res.moi.statut) return res;  // jamais de liste d'autres personnes (ni avant d'avoir une place confirmée)
  const choix = token === NOUVEAU_ ? [] : lire_('Choix').filter(function (c) { return c.event === ev.id; });  // personne qui vient de s'inscrire : aucun choix
  if (res.event.limite) res.moi.choisis = choix.filter(function (c) { return c.de === moi.id; }).length;
  const refus = mode === 'lumiere' && etat === 'ouvert' ? lire_('Refus').filter(function (c) { return c.event === ev.id; }) : [];  // lu seulement quand il sert (mode lumière, événement ouvert)
  participantsDe_(ev.id)
    .filter(function (x) { return x.event === ev.id && x.id !== moi.id && statutEff_(x) === ''; })
    .forEach(function (x) {
      const autre = { ref: ref_(x.id), nom: nomAffiche_(x, orgas), litLesSignalements: orgas[x.orga] === 'principal', pronoms: x.pronoms, reponses: jsonSur_(x.reponses), jePartage: {}, partage: {} };
      // Avant l'ouverture : les choix sont enregistrés mais rien n'est révélé. Après la fin : seuls les noms sont visibles.
      if (etat === 'ouvert' || etat === 'attente') {
        const donne = choix.filter(function (c) { return c.de === moi.id && c.vers === x.id && CANAUX.some(function (k) { return c[k] === '1'; }); })[0];  // une ligne « retirée » n'est pas un choix
        autre.pause = enPause_(x);
        CANAUX.forEach(function (k) { autre.jePartage[k] = !!donne && donne[k] === '1'; });
        if (etat === 'ouvert') {
          const recu = choix.filter(function (c) { return c.de === x.id && c.vers === moi.id && CANAUX.some(function (k) { return c[k] === '1'; }); })[0];
          CANAUX.forEach(function (k) {
            // Réciprocité : rien n'est visible tant que les deux personnes n'ont pas coché.
            // Une personne en pause ne montre plus rien.
            if (!autre.pause && donne && recu && recu[k] === '1' && x[k]) autre.partage[k] = x[k];
          });
          if (autre.partage.msg) autre.appli = x.appli;
          if (mode === 'lumiere' && !autre.pause && !enPause_(moi)) {
            const dejaRepondu = refus.some(function (r) { return r.de === moi.id && r.vers === x.id; });
            // Invitation : la personne a proposé et je n'ai pas encore répondu.
            autre.invite = !!recu && !donne && !dejaRepondu;
            // Côté proposant : en attente, sans jamais savoir si la réponse est « pas pour l'instant ».
            autre.attente = !!donne && !recu;
          }
        }
      }
      // Événement clos (terminé ou archivé) : plus aucun choix possible, mais les coordonnées des personnes en réciprocité restent consultables.
      if (etat === 'clos' && !enPause_(x)) {
        const donneC = choix.filter(function (c) { return c.de === moi.id && c.vers === x.id && CANAUX.some(function (k) { return c[k] === '1'; }); })[0];
        const recuC = choix.filter(function (c) { return c.de === x.id && c.vers === moi.id && CANAUX.some(function (k) { return c[k] === '1'; }); })[0];
        CANAUX.forEach(function (k) { if (donneC && recuC && recuC[k] === '1' && x[k]) autre.partage[k] = x[k]; });
        if (autre.partage.msg) autre.appli = x.appli;
      }
      if (po.part && phs[x.id]) {
        // Jamais de photo dans la liste : seulement un indicateur. La photo se demande seule, si elle est visible pour moi.
        if (phs[x.id].masque === '1') autre.phm = 1;
        else if (photoVisible_(phs[x.id], moi, x, etat, choix)) autre.ph = phs[x.id].v;
      }
      res.autres.push(autre);
    });
  return res;
}

function signaler(token, ref, motif) {
  // Le signalement est enregistré sous verrou ; les e-mails partent ensuite, hors verrou (ils sont lents).
  let envoi = null;
  verrou_(function () {
    const moi = participant_(token);
    const cible = cible_(moi, ref);
    const ev = evenement_(moi.event);
    if (!texte_(motif, 500)) throw new Error('Peux-tu décrire en quelques mots ce qui s\'est passé ?');
    const vise = cible.empreinte + ' ' + empreinteNom_(cible.nom);
    const motifNet = texte_(motif, 500);
    const doublon = lire_('Signalements').some(function (s) { return s.parId === moi.id && s.viseId === cible.id && s.motif === motifNet && Date.now() - new Date(s.date).getTime() < 120000; });
    if (doublon) return true;  // même signalement reçu il y a moins de 2 minutes (double clic) : rien de plus, aucun e-mail
    ajouter_('Signalements', {
      id: jeton_(), date: new Date().toISOString(), event: ev.nom, eventId: ev.id,
      viseEmpreinte: vise,
      par: moi.nom, parId: moi.id, vise: cible.nom, viseId: cible.id, motif: texte_(motif, 500)
    });
    try {
      const destinataires = [{ mail: Session.getEffectiveUser().getEmail(), cle: prop_('CLE_ADMIN') }].concat(
        lire_('Admins').filter(function (a) { return a.event === ev.id && a.mail && !recoupe_(a.masque, vise); })
          .map(function (a) { return { mail: a.mail, cle: a.cle }; }));
      envoi = { destinataires: destinataires, nom: ev.nom };
    } catch (e) { Logger.log('Destinataires non lus : ' + e); }
  });
  if (envoi) envoi.destinataires.forEach(function (d) {
    try {
      courrierLien_(d.mail, 'SIGNALEMENT · ' + envoi.nom, lienPage_('admin=' + d.cle),
        { bouton: 'Ouvrir ma page admin', individuel: false,
          texte: 'Un signalement a été déposé pour cette Étincel\'. Tu peux le lire dans ta page admin. Merci de veiller à ce que chacun·e s\'y sente en sécurité.' });
    } catch (e4) { Logger.log('E-mail non envoyé : ' + e4); }
  });
  return true;
}

/** Mode « en lumière » : « Pas pour l'instant ». Rien n'est dit à la personne qui a proposé. */
function refuserInvitation(token, ref) {
  return verrou_(function () {
    const moi = participant_(token);
    const ev = evenement_(moi.event);
    if (mode_(ev) !== 'lumiere' || etat_(ev) !== 'ouvert') throw new Error('Cette action n\'est pas disponible.');
    const cible = cible_(moi, ref);
    supprimer_('Refus', function (c) { return c.de === moi.id && c.vers === cible.id; });
    ajouter_('Refus', { event: moi.event, de: moi.id, vers: cible.id });
    return true;
  });
}
/** Pause : la personne reste dans la liste, mais plus personne ne peut partager avec elle (ni elle avec les autres). */
/** Contacts réservés aux admins : liste de canaux (mail, tel, msg), séparés par une espace. */
function reserveTexte_(liste) {
  const l = Array.isArray(liste) ? liste : [];
  return CANAUX.filter(function (k) { return l.indexOf(k) >= 0; }).join(' ');
}
function reserve_(x, k) { return String(x.reserve || '').split(' ').indexOf(k) >= 0; }

/** La personne réserve certains de ses contacts aux admins : ils ne peuvent plus être proposés aux autres participant·es. */
function reserverContacts(token, liste) {
  return verrou_(function () {
    const moi = participant_(token);
    if (mode_(evenement_(moi.event)) === 'collecte') return true;
    const texte = reserveTexte_(liste);
    const f = feuilleEvenement_(evenement_(moi.event));
    const n = TABLES.Participants.length;
    if (f.getLastColumn() < n) f.getRange(1, f.getLastColumn() + 1, 1, n - f.getLastColumn()).setValues([TABLES.Participants.slice(f.getLastColumn())]);
    lignes_(f, 'Participants').forEach(function (x, i) {
      if (x.id === moi.id) { f.getRange(i + 2, TABLES.Participants.indexOf('reserve') + 1).setValue(texte ? "'" + texte : ''); memoVider_('Participants'); }
    });
    oublierPartages_(moi.id, texte ? texte.split(' ') : []);  // un contact réservé n'est plus partagé nulle part
    return true;
  });
}

function mettreEnPause(token, oui) {
  return verrou_(function () {
    const moi = participant_(token);
    if (moi.pause === '2') throw new Error('Ta participation est suspendue par l\'équipe d\'organisation.');
    const evP = evenement_(moi.event), f = feuilleEvenement_(evP);
    const n = TABLES.Participants.length;
    if (f.getLastColumn() < n) f.getRange(1, f.getLastColumn() + 1, 1, n - f.getLastColumn()).setValues([TABLES.Participants.slice(f.getLastColumn())]);
    const lignesP = ongletPourModifier_(evP, f).slice();
    lignesP.forEach(function (x, i) {
      if (x.id === moi.id) { f.getRange(i + 2, TABLES.Participants.indexOf('pause') + 1).setValue(oui ? "'1" : ''); memoVider_('Participants'); }
    });
    return true;
  });
}
function enregistrerChoix(token, ref, coches) {
  return verrou_(function () {
    const moi = participant_(token);
    if (etat_(evenement_(moi.event)) === 'clos') throw new Error('Cette Étincel\' est terminée.');
    const cible = cible_(moi, ref);
    const proposer = CANAUX.some(function (k) { return coches[k] && moi[k] && !reserve_(moi, k); });
    if (proposer && moi.pause === '2') throw new Error('Ta participation est suspendue par l\'équipe d\'organisation.');
    if (proposer && moi.pause === '1') throw new Error('Tu es en pause : réactive les demandes pour partager.');
    if (proposer && enPause_(cible)) throw new Error('Cette personne ne souhaite pas être contactée pour l\'instant.');
    // On ne touche à une table que s'il y a vraiment une ligne à retirer (lecture gardée en mémoire, réutilisée ensuite).
    const dejaChoix = function (c) { return c.de === moi.id && c.vers === cible.id; };
    const evMoi = evenement_(moi.event), limite = limiteEff_(evMoi);
    const avant = lire_('Choix').filter(dejaChoix)[0];
    // Mode mystère : nombre de choix limité par personne. Une personne déjà choisie (même retirée) n'utilise pas une place de plus.
    // En lumière, répondre à une invitation (la personne a déjà proposé) n'est jamais refusé par la limite.
    if (limite && proposer && !avant && lire_('Choix').filter(function (c) { return c.de === moi.id; }).length >= limite
        && !(mode_(evMoi) === 'lumiere' && lire_('Choix').some(function (c) { return c.de === cible.id && c.vers === moi.id && CANAUX.some(function (k) { return c[k] === '1'; }); })))
      throw new Error('Tu as atteint la limite de ' + limite + (mode_(evMoi) === 'lumiere' ? ' propositions' : ' choix') + ' pour cette Étincel\'.');
    if (avant) supprimer_('Choix', dejaChoix);
    // « Refus » n'existe qu'en mode lumière (changer de mode n'est possible que sur un événement vide).
    if (mode_(evenement_(moi.event)) === 'lumiere' && lire_('Refus').some(dejaChoix)) supprimer_('Refus', dejaChoix);
    const ligne = { event: moi.event, de: moi.id, vers: cible.id };
    CANAUX.forEach(function (k) { ligne[k] = coches[k] && moi[k] && !reserve_(moi, k) ? '1' : ''; });
    if (CANAUX.some(function (k) { return ligne[k]; })) ajouter_('Choix', ligne);
    // Après l'ouverture, retirer un choix ne rend pas la place : on garde une ligne « retirée » (sans aucun partage).
    else if (limite && avant && etat_(evMoi) !== 'attente') { ligne.retire = '1'; ajouter_('Choix', ligne); }
    return true;
  });
}

function seRetirer(token) {
  return verrou_(function () {
    const p = participant_(token);
    retirer_(p.id, p.event);
    entretien_(p.event);
    return true;
  });
}

/* ---------- Administration ---------- */
/* Admin principal·e : la clé de l'installation, tous les droits.
   Co-admin : une clé personnelle, limitée aux événements qui lui sont confiés. */

function adminListe(cle) {
  return lectureSeule_(function () { return adminListe_(cle); });
}
function adminListe_(cle) {
  const r = role_(cle);
  const admins = lire_('Admins');
  const pAd = phAdmins_(), refPrincipal = ref_(prop_('CLE_ADMIN'));
  const evenements = lire_('Evenements').filter(function (ev) { return peut_(r, ev.id); }).map(function (ev) {
    const po = optionsPhotos_(ev);
    return {
      photos: { part: po.part, logo: po.logo, logoV: po.logo ? po.v : '' },
      max: Math.floor(Number(ev.max)) || 0, capacite: capacite_(ev), quota: quota_(ev), repere: repere_(), champs: champs_(ev),
      id: ev.id, nom: ev.nom, description: ev.description || '', date: ev.date, jours: ev.jours, delai: ev.delai, mention: ev.mention, mode: mode_(ev),
      structure: structNom_(ev), structures: mode_(ev) === 'collecte' ? structures_(ev) : [], smail: ev.smail, stel: ev.stel, conservation: ev.conservation,
      debut: debut_(ev), fin: fin_(ev), etat: etat_(ev), archive: ev.archive === '1', telperdu: ev.telperdu === '1', limite: limiteChoix_(ev),
      invitation: invitation_(ev.id), qrk: qrCle_(ev.id),
      // Demandes reçues par le QR code co-admins, sans la clé de la personne.
      demandes: admins.filter(function (a) { return a.event === ATTENTE + ev.id; })
        .map(function (a) { return { ref: ref_(a.cle), nom: a.nom, mail: a.mail, tel: a.tel }; }),
      // La clé d'un·e co-admin n'est montrée qu'à la personne qui l'a nommé·e (et à l'admin principal·e).
      admins: admins.filter(function (a) { return a.event === ev.id; })
        .map(function (a) { const rf = ref_(a.cle); return { ref: rf, phv: pAd[rf] ? pAd[rf].v : '', nom: a.nom, creer: a.creer === '1', excel: a.excel === '1', mail: r.principal ? a.mail : '', tel: r.principal ? a.tel : '', cle: r.principal || a.par === cle ? a.cle : '', mailOk: mailValide_(a.mail) }; })
    };
  });
  const signalements = lire_('Signalements')
    .filter(function (s) { return !s.classe && voit_(r, s); })
    .map(function (s) {
      const gens = participantsDe_(s.eventId);
      s.inscrit = gens.some(function (x) { return x.id === s.viseId; });
      if (!s.parId) {  // signalement d'avant cette colonne : on retrouve la personne par son nom, seulement s'il n'y en a qu'une
        const m = gens.filter(function (x) { return x.nom === s.par; });
        s.parId = m.length === 1 ? m[0].id : '';
      }
      s.parInscrit = !!s.parId && gens.some(function (x) { return x.id === s.parId; });
      delete s.viseEmpreinte;
      return s;
    });
  const annuaire = r.principal ? admins.filter(function (a) { return a.event.indexOf(ATTENTE) !== 0; }).map(function (a) { return a.nom; })
    .filter(function (n, i, t) { return t.indexOf(n) === i; }) : [];
  const moiMail = r.principal || lire_('Admins').some(function (a) { return a.cle === cle && mailValide_(a.mail); });
  return { version: VERSION, moiMail: moiMail, maj: r.principal ? miseAJour_(ADRESSE_VERSION) : null,
           principalRef: refPrincipal, principalPhv: pAd[refPrincipal] ? pAd[refPrincipal].v : '', maPhoto: pAd[ref_(cle)] ? { v: pAd[ref_(cle)].v, visib: pAd[ref_(cle)].visib } : null, principalNom: PropertiesService.getScriptProperties().getProperty('NOM_ADMIN') || '', reglages: reglagesPublics_(), principal: r.principal, peutCreer: r.principal || !!r.creer, peutExcel: r.principal || !!r.excel, nom: r.nom, evenements: evenements,
           signalements: signalements, annuaire: annuaire };
}

/* L'écran admin ne charge plus toutes les personnes d'un coup.
   adminListe : les événements seuls. adminCompteurs : les nombres affichés sur les cartes (calculés à chaque fois, jamais stockés).
   adminParticipants : la liste des personnes d'un seul événement, demandée à l'ouverture. */
/** Les compteurs de l'écran admin sont gardés 60 secondes. Toute écriture (elle passe par le verrou) change le « numéro de version » :
    les compteurs gardés avant ne sont alors plus jamais relus. Si le cache est indisponible, on calcule comme avant. */
function compteursVersion_(cache) {
  let v = cache.get('CPT_V');
  if (!v) { v = String(Date.now()); cache.put('CPT_V', v, 21600); }
  return v;
}
function compteursOublier_() {
  try { CacheService.getScriptCache().put('CPT_V', String(Date.now()) + Math.floor(Math.random() * 1000), 21600); } catch (e) { /* sans importance : le cache expire seul en 60 s */ }
}
function adminCompteurs(cle) {
  return lectureSeule_(function () {
    const r = role_(cle), sortie = {};
    let cache = null, cleCache = '';
    try {
      cache = CacheService.getScriptCache();
      cleCache = 'CPT_' + compteursVersion_(cache) + '_' + ref_(cle);  // version lue AVANT le calcul : un calcul fait pendant une écriture n'est jamais réutilisé après elle
      const gardes = cache.get(cleCache);
      if (gardes) return JSON.parse(gardes);
    } catch (e) { cache = null; }
    lire_('Evenements').filter(function (ev) { return peut_(r, ev.id); }).forEach(function (ev) {
      const gens = participantsDe_(ev.id);
      const inscrits = gens.filter(function (x) { return ['', 'offre'].indexOf(statutEff_(x)) >= 0; }).length;
      const moi = gens.filter(function (x) { return x.orga === ref_(cle); })[0];
      sortie[ev.id] = {
        inscrits: inscrits,
        attente: gens.filter(function (x) { return ['attente', 'offre'].indexOf(statutEff_(x)) >= 0; }).length,
        total: gens.length,
        restantes: restantes_(ev),
        monProfil: moi ? moi.id : ''
      };
    });
    if (cache) { try { cache.put(cleCache, JSON.stringify(sortie), 60); } catch (e) { /* trop gros ou indisponible : sans importance */ } }
    return sortie;
  });
}
function adminParticipants(cle, eventId) {
  const r = role_(cle);
  return lectureSeule_(function () {
    const ev = evenement_(eventId);
    if (!peut_(r, ev.id)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
    const gens = participantsDe_(ev.id), orgas = orgas_(ev.id);
    const po = optionsPhotos_(ev), phs = po.part ? photosParticipants_(ev.id) : {};
    const moi = gens.filter(function (x) { return x.orga === ref_(cle); })[0];
    return {
      id: ev.id,
      inscrits: gens.filter(function (x) { return ['', 'offre'].indexOf(statutEff_(x)) >= 0; }).length,
      monProfil: moi ? moi.id : '',
      participants: gens.map(function (x) {
        const o = { id: x.id, nom: nomAffiche_(x, orgas), pronoms: x.pronoms, suite: x.suite, suspendu: x.pause === '2', statut: statutEff_(x), reponses: jsonSur_(x.reponses), contacte: x.contacte ? { par: String(x.contacte).split('|')[0], date: String(x.contacte).split('|')[1] || '' } : null };
        if (o.statut === 'attente' || o.statut === 'expire') { o.cree = x.cree; }
        if (phs[x.id]) { o.ph = phs[x.id].v; if (phs[x.id].masque === '1') o.phm = 1; }
        if (mode_(ev) === 'collecte') { o.mail = x.mail; o.tel = x.tel; o.msg = x.msg; o.appli = x.appli; o.cree = x.cree; }
        return o;
      })
    };
  });
}

/** Admin principal·e : personnes ayant accepté d'être informées des événements ultérieurs. */
function adminExport(cle, eventId, tous) {
  const ev0 = evenement_(eventId);
  exigerOption_(mode_(ev0) === 'collecte' ? 'bdd_collecte' : 'bdd_mystere_lumiere');  // une option pour la collecte, une pour Mystère et Lumière
  if (mode_(ev0) === 'collecte') {  // tous les contacts recueillis, pour l'équipe de l'événement
    exiger_(cle, eventId);
    return participantsDe_(eventId).filter(function (x) { return x.event === eventId; })
      .map(function (x) { return [x.nom, x.mail, x.tel, x.msg ? x.appli + ' : ' + x.msg : ''].concat(reponsesExport_(ev0, x)); });
  }
  const r = role_(cle);
  if (!r.principal && !(r.excel && peut_(r, eventId))) throw new Error('Cette action est confiée à l\'admin principal·e.');
  if (tous) {  // liste complète des inscrit·es (utile en amont de l'événement), avec l'accord donné ou non pour la suite
    return participantsDe_(eventId).filter(function (x) { return x.event === eventId; })
      .map(function (x) { return [x.nom, x.suite === 'oui' ? 'Oui' : 'Non', x.mail, x.tel].concat(reponsesExport_(ev0, x)); });
  }
  return participantsDe_(eventId)
    .filter(function (x) { return x.event === eventId && x.suite === 'oui' && (x.mail || x.tel); })
    .map(function (x) { return [x.nom, x.mail, x.tel].concat(reponsesExport_(ev0, x)); });
}
function reponsesExport_(ev, x) {
  const r = jsonSur_(x.reponses);
  return champs_(ev).filter(function (c) { return c.k; }).map(function (c) {
    const i = champs_(ev).indexOf(c);
    return c.k === 'case' ? (r[i] ? 'Oui' : '') : (r[i] || '');
  });
}

function adminCreer(cle, nom, date, delai, jours, mention, mode, structure, smail, stel, conservation, photoPart, photoLogo) {
  const r = role_(cle);
  if (!r.principal && !r.creer) throw new Error('La création d\'événements est confiée à l\'admin principal·e.');
  const collecte = mode === 'collecte';
  exigerMode_(collecte ? 'collecte' : mode === 'lumiere' ? 'lumiere' : 'mystere');
  if (photoPart) exigerOption_('photos');
  if (photoLogo) exigerOption_('logo');
  exigerPlaceEvenement_();
  if (!texte_(nom, 80) || !(/^\d{4}-\d{2}-\d{2}$/.test(date) || (collecte && !date))) throw new Error('Merci d\'indiquer un nom et une date.');
  const sts = collecte ? structuresValides_(structure) : null;
  const durees = collecte ? { delai: '0', jours: '365' } : durees_(delai, jours);
  const mois = Math.floor(Number(conservation));
  return verrou_(function () {
    const idEv = jeton_().slice(0, 12);
    ajouter_('Evenements', { id: idEv, nom: texte_(nom, 80), date: collecte ? texte_(date, 10) : date,
      jours: durees.jours, delai: durees.delai, mention: collecte ? 'ephemere' : mention === 'suite' ? 'suite' : 'ephemere', mode: collecte ? 'collecte' : mode === 'lumiere' ? 'lumiere' : 'mystere',
      structure: collecte ? noms_(sts) : '', structures: collecte ? JSON.stringify(sts) : '', smail: collecte ? sts[0].m : '', stel: collecte ? sts[0].t : '',
      conservation: collecte && mois >= 1 && mois <= 120 ? String(mois) : '',
      feuille: creerFeuilleEvenement_(texte_(nom, 80), date) });
    if ((!collecte && photoPart) || photoLogo) ligneEv_(idEv, { part: !collecte && photoPart ? '1' : '', logo: photoLogo ? '1' : '' });
    if (!r.principal) {  // la personne qui crée gère aussitôt son événement
      const moi = lire_('Admins').filter(function (a) { return a.cle === cle && a.event.indexOf(ATTENTE) !== 0; })[0];
      const dernier = lire_('Evenements').slice(-1)[0];
      ajouter_('Admins', { cle: cle, nom: moi.nom, mail: moi.mail, tel: moi.tel, event: dernier.id, masque: moi.masque, creer: '1' });
    }
    return true;
  });
}

/** Copie d'une Étincel' : mêmes réglages, sans participant·es et sans date (les inscriptions s'ouvrent quand une date est choisie). */
function adminDupliquer(cle, eventId) {
  const r = role_(cle);
  if (!peut_(r, eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  if (!r.principal && !r.creer) throw new Error('La création d\'événements est confiée à l\'admin principal·e.');
  exigerOption_('dupliquer');
  exigerPlaceEvenement_();
  return verrou_(function () {
    const ev = evenement_(eventId);
    const idEv = jeton_().slice(0, 12);
    ajouter_('Evenements', { id: idEv, nom: ev.nom, date: '', jours: ev.jours, delai: ev.delai, mention: ev.mention, mode: ev.mode,
      structure: ev.structure, structures: ev.structures, smail: ev.smail, stel: ev.stel, conservation: ev.conservation, max: ev.max, champs: ev.champs, description: ev.description, limite: ev.limite,
      feuille: creerFeuilleEvenement_(ev.nom, '') });
    const l = lirePhotos_('Photos événement').filter(function (x) { return x.event === eventId; })[0];
    if (l) ligneEv_(idEv, { data: l.data, part: l.part, logo: l.logo });
    if (!r.principal) {
      const moi = lire_('Admins').filter(function (a) { return a.cle === cle && a.event.indexOf(ATTENTE) !== 0; })[0];
      ajouter_('Admins', { cle: cle, nom: moi.nom, mail: moi.mail, tel: moi.tel, event: idEv, masque: moi.masque, creer: '1' });
    }
    return true;
  });
}

/** Admin ou co-admin : délai avant ouverture et durée des prises de contact. */
/** Admin principal·e : son prénom ou pseudo (pré-remplit « Participer », signe « contacté par », visible des co-admins). */
function adminMonNom(cle, nom) {
  principal_(cle);
  const n = texte_(nom, 40);
  if (!n) throw new Error('Merci d\'indiquer un prénom ou un pseudo.');
  PropertiesService.getScriptProperties().setProperty('NOM_ADMIN', n); oublierProps_();
  return n;
}
function adminRenommer(cle, eventId, nom, date, description) {
  const r = role_(cle);
  if (!peut_(r, eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  const n = texte_(nom, 80);
  const collecte = mode_(evenement_(eventId)) === 'collecte';
  if (!n || !(/^\d{4}-\d{2}-\d{2}$/.test(date) || (collecte && !date))) throw new Error('Merci d\'indiquer un nom et une date.');
  return verrou_(function () {
    const ev = evenement_(eventId);
    if (etat_(ev) === 'clos') throw new Error('Cette Étincel\' est terminée.');
    const champsRenom = { nom: n, date: date, description: texte_(description, 200).replace(/\s*\n\s*/g, ' ') };
    modifierPlusieurs_('Evenements', eventId, champsRenom);
    try {  // l'onglet porte le nom et la date : on le met à jour (sans importance s'il échoue)
      const f = feuilleEvenement_(ev);
      const classeur = SpreadsheetApp.getActiveSpreadsheet();
      const base = (n + ' ' + date).replace(/[\[\]*?\/\\:']/g, ' ').slice(0, 90);
      let titre = base;
      for (let i = 2; classeur.getSheetByName(titre) && classeur.getSheetByName(titre).getSheetId() !== f.getSheetId(); i++) titre = base + ' (' + i + ')';
      if (f.getName() !== titre) f.setName(titre);
    } catch (erreur) { Logger.log('Onglet non renommé : ' + erreur); }
    return true;
  });
}
function adminAutoriserCreation(cle, cleCoAdmin, oui) {
  principal_(cle);
  return verrou_(function () {
    const f = feuille_('Admins');
    lignes_(f, 'Admins').forEach(function (a, i) {
      if (a.cle === cleCoAdmin) { f.getRange(i + 2, TABLES.Admins.indexOf('creer') + 1).setValue(oui ? "'1" : ''); memoVider_('Admins'); }
    });
    return true;
  });
}
/** L'admin principal·e autorise (ou non) un·e co-admin à télécharger l'Excel des personnes d'accord pour être recontactées. */
function adminAutoriserExcel(cle, cleCoAdmin, oui) {
  principal_(cle);
  return verrou_(function () {
    const f = feuille_('Admins'), n = TABLES.Admins.length;
    if (f.getLastColumn() < n) f.getRange(1, f.getLastColumn() + 1, 1, n - f.getLastColumn()).setValues([TABLES.Admins.slice(f.getLastColumn())]);
    lignes_(f, 'Admins').forEach(function (a, i) {
      if (a.cle === cleCoAdmin) { f.getRange(i + 2, TABLES.Admins.indexOf('excel') + 1).setValue(oui ? "'1" : ''); memoVider_('Admins'); }
    });
    return true;
  });
}
function adminMode(cle, eventId, mode) {
  const r = role_(cle);
  if (!peut_(r, eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  return verrou_(function () {
    const ev = evenement_(eventId);
    const nouveau = mode === 'lumiere' ? 'lumiere' : mode === 'collecte' ? 'collecte' : 'mystere';
    if (nouveau === mode_(ev)) return true;
    exigerMode_(nouveau);
    const inscrits = participantsDe_(eventId).filter(function (x) { return x.event === eventId; }).length;
    // Sans inscrit·e, personne n'a pu cliquer : on ne lit alors ni les choix ni les refus.
    const clics = inscrits > 0 && lire_('Choix').concat(lire_('Refus')).some(function (c) { return c.event === eventId; });
    if (inscrits > 0 && (nouveau === 'collecte' || mode_(ev) === 'collecte')) throw new Error('Le mode ne peut plus changer : des personnes sont déjà inscrites.');
    if (clics) throw new Error('Le mode ne peut plus changer : des participant·es ont déjà lancé leur étincelle.');
    if (nouveau === 'collecte') modifierPlusieurs_('Evenements', eventId, { mode: nouveau, mention: 'ephemere', delai: '0', jours: '365', max: '' });
    else modifier_('Evenements', eventId, 'mode', nouveau);
    if (nouveau === 'collecte') {
      if (classeur_().getSheetByName('Photos événement')) ligneEv_(eventId, { part: '' });
    }
    return true;
  });
}
function adminDurees(cle, eventId, delai, jours) {
  const r = role_(cle);
  if (!peut_(r, eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  const durees = durees_(delai, jours);
  return verrou_(function () {
    if (etat_(evenement_(eventId)) === 'clos') throw new Error('Cette Étincel\' est terminée.');
    modifierPlusieurs_('Evenements', eventId, { delai: durees.delai, jours: durees.jours });
    return true;
  });
}

/** existant = true : réutilise la clé d'une personne déjà co-admin (admin principal·e seulement). */
function adminAjouter(cle, eventId, nom, mail, existant, tel) {
  const r = role_(cle);
  if (!peut_(r, eventId) || (existant && !r.principal)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  const n = texte_(nom, 60);
  const adresse = texte_(mail, 120);
  const telephone = texte_(tel, 30);
  if (!existant) exigerPlaceCoAdmin_();
  if (!n) throw new Error('Merci d\'indiquer le prénom ou le pseudo de la personne.');
  if (!existant && !adresse && !telephone) throw new Error('Merci d\'indiquer son e-mail ou son téléphone, au choix : cela permet de lui masquer les signalements qui la concernent.');
  if (adresse && !mailValide_(adresse)) throw new Error('Cette adresse e-mail ne semble pas valide. Peux-tu la vérifier ?');
  if (telephone && telephone.replace(/\D/g, '').length < 6) throw new Error('Ce numéro de téléphone ne semble pas valide. Peux-tu le vérifier ?');
  return verrou_(function () {
    evenement_(eventId);
    const admins = lire_('Admins');
    const deja = admins.filter(function (a) {
      return a.nom.toLowerCase() === n.toLowerCase() && (!existant || a.event.indexOf(ATTENTE) !== 0);
    });
    if (deja.length && !existant) throw new Error('Ce nom est déjà utilisé. Peux-tu en choisir un autre ?');
    if (existant && !deja.length) throw new Error('Co-admin introuvable.');
    if (deja.some(function (a) { return a.event === eventId; })) return true;
    // Une personne nommée par un·e co-admin hérite de ses masques : pas de contournement.
    const herite = admins.filter(function (a) { return a.cle === cle; })
      .map(function (a) { return a.masque; }).join(' ');
    const propre = deja.length ? deja[0].masque
      : empreintes_({ mail: adresse, tel: telephone }).concat(empreinteNom_(n)).join(' ');
    ajouter_('Admins', {
      cle: deja.length ? deja[0].cle : jeton_(), nom: deja.length ? deja[0].nom : n,
      mail: deja.length ? deja[0].mail : adresse, tel: deja.length ? deja[0].tel : telephone, event: eventId,
      par: r.principal ? '' : cle, masque: (propre + ' ' + herite).trim()
    });
    return true;
  });
}

/* ---------- Invitation des co-admins par QR code ---------- */
/* Scanner le code ne donne aucun droit : il faut ensuite la validation d'un·e admin de l'événement. */
function invitation_(eventId) {
  return hache_(prop_('CLE_ADMIN') + 'invitation' + eventId);
}
function verifierInvitation_(eventId, code) {
  if (code !== invitation_(eventId)) throw new Error('Cette invitation n\'est pas reconnue. Peux-tu scanner à nouveau le QR code ?');
  const ev = evenement_(eventId);
  if (etat_(ev) === 'clos') throw new Error('Cette Étincel\' est terminée.');
  return ev;
}
function infosInvitation(eventId, code) {
  return { nom: verifierInvitation_(eventId, code).nom };
}
function demanderCoAdmin(eventId, code, nom, mail, tel) {
  const n = texte_(nom, 60);
  const adresse = texte_(mail, 120);
  const telephone = texte_(tel, 30);
  if (!n) throw new Error('Merci d\'indiquer ton prénom ou ton pseudo.');
  if (!adresse && !telephone) throw new Error('Merci d\'indiquer ton e-mail ou ton téléphone, au choix.');
  if (adresse && !mailValide_(adresse)) throw new Error('Cette adresse e-mail ne semble pas valide. Peux-tu la vérifier ?');
  if (telephone && telephone.replace(/\D/g, '').length < 6) throw new Error('Ce numéro de téléphone ne semble pas valide. Peux-tu le vérifier ?');
  return verrou_(function () {
    verifierInvitation_(eventId, code);
    const admins = lire_('Admins');
    if (admins.some(function (a) { return a.nom.toLowerCase() === n.toLowerCase(); })) {
      throw new Error('Ce nom est déjà utilisé. Peux-tu en choisir un autre, ou demander à un·e admin de t\'ajouter ?');
    }
    if (admins.filter(function (a) { return a.event === ATTENTE + eventId; }).length >= 10) {
      throw new Error('Plusieurs demandes attendent déjà. Peux-tu en parler à un·e admin ?');
    }
    const cle = jeton_();
    ajouter_('Admins', { cle: cle, nom: n, mail: adresse, tel: telephone, event: ATTENTE + eventId,
      masque: empreintes_({ mail: adresse, tel: telephone }).concat(empreinteNom_(n)).join(' ') });
    return cle;
  });
}
function adminRepondre(cle, eventId, ref, accepter) {
  const r = role_(cle);
  if (!peut_(r, eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  return verrou_(function () {
    const admins = lire_('Admins');
    const d = admins.filter(function (a) { return a.event === ATTENTE + eventId && ref_(a.cle) === ref; })[0];
    if (!d) throw new Error('Cette demande a déjà été traitée.');
    supprimer_('Admins', function (a) { return a.cle === d.cle && a.event === d.event; });
    if (!accepter) return true;
    exigerPlaceCoAdmin_();
    // Comme pour une nomination directe, la personne hérite des masques de qui l'accepte.
    const herite = admins.filter(function (a) { return a.cle === cle; })
      .map(function (a) { return a.masque; }).join(' ');
    ajouter_('Admins', { cle: d.cle, nom: d.nom, mail: d.mail, event: eventId,
      par: r.principal ? '' : cle, masque: (d.masque + ' ' + herite).trim() });
    return true;
  });
}

function adminRevoquer(cle, eventId, cleCoAdmin) {
  principal_(cle);
  return verrou_(function () {
    supprimerEnBloc_('Admins', function (a) { return a.event === eventId && a.cle === cleCoAdmin; });
    return true;
  });
}

function adminSupprimerEvenement(cle, eventId) {
  principal_(cle);
  return verrou_(function () {
    supprimerEnBloc_('Choix', function (c) { return c.event === eventId; });
    supprimerEnBloc_('Refus', function (c) { return c.event === eventId; });
    supprimerEnBloc_('Admins', function (a) { return a.event === eventId || a.event === ATTENTE + eventId; });
    supprimerPhotosEvenement_(eventId, true, true);
    const f = feuilleEvenement_(evenement_(eventId));
    if (f) { classeur_().deleteSheet(f); oublierOnglets_(); memoVider_(); }
    supprimer_('Evenements', function (x) { return x.id === eventId; });
    return true;
  });
}

/** Archive (ou réactive) une Étincel' à la main : inscriptions fermées, QR inactif, plus comptée parmi les ouvertes. Aucune donnée n'est effacée. */
function adminArchiver(cle, eventId, oui) {
  exiger_(cle, eventId);
  return verrou_(function () {
    if (!oui) exigerPlaceEvenement_();  // réactiver ré-occupe une place d'événement ouvert
    modifier_('Evenements', eventId, 'archive', oui ? '1' : '');
    return true;
  });
}

/** Réglage par événement : le « lien perdu par téléphone » est désactivé par défaut. */
function adminTelPerdu(cle, eventId, oui) {
  exiger_(cle, eventId);
  return verrou_(function () {
    modifier_('Evenements', eventId, 'telperdu', oui ? '1' : '');
    return true;
  });
}

/** Journal des signalements : tous (traités ou non) pour les Étincel' que la personne gère, du plus récent au plus ancien. */
function adminJournal(cle) {
  return lectureSeule_(function () {
    const r = role_(cle);
    return lire_('Signalements').filter(function (s) { return voit_(r, s); })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); })
      .map(function (s) { return { id: s.id, date: s.date, event: s.event, par: s.par, vise: s.vise, motif: s.motif, note: s.note, classe: s.classe === 'oui' }; });
  });
}

/** Mode collecte : coordonnées de la structure et durée de conservation (en mois, vide = sans limite). */
function adminStructure(cle, eventId, structures, conservation) {
  exiger_(cle, eventId);
  const sts = structuresValides_(structures);
  const mois = Math.floor(Number(conservation));
  return verrou_(function () {
    const champs = champsStructures_(sts);
    champs.conservation = mois >= 1 && mois <= 120 ? String(mois) : '';
    modifierPlusieurs_('Evenements', eventId, champs);
    return true;
  });
}
/** Mode collecte : efface tous les contacts. Le mot SUPPRIMER est exigé aussi côté serveur (double validation). */
function adminToutSupprimer(cle, eventId, confirmation) {
  exiger_(cle, eventId);
  if (String(confirmation).trim().toUpperCase() !== 'SUPPRIMER') throw new Error('Écris le mot SUPPRIMER pour confirmer.');
  return verrou_(function () {
    if (mode_(evenement_(eventId)) !== 'collecte') throw new Error('Cette action concerne seulement le mode collecte.');
    supprimer_('Participants', function (x) { return x.event === eventId; });
    supprimerPhotosEvenement_(eventId, false);
    return true;
  });
}

/** Le bannissement vaut pour tous les événements. */
function adminRetirer(cle, participantId, bannir) {
  const r = role_(cle);
  return verrou_(function () {
    const cible = participant_(participantId);
    if (!peut_(r, cible.event)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
    if (!bannir) { retirer_(cible.id, cible.event); entretien_(cible.event); return true; }
    ajouter_('Bannis', cible);
    const touches = {};
    participantsHorsCollecte_().filter(function (x) { return memePersonne_(x, cible); })
      .forEach(function (x) { touches[x.event] = true; retirer_(x.id, x.event); });
    Object.keys(touches).forEach(function (e) { try { entretien_(e); } catch (er) {} });
    return true;
  });
}

/** Suspendre (ou réactiver) une personne pour cette Étincel' seulement, par exemple après un signalement. Elle reste inscrite mais ne partage plus. */
function adminSuspendre(cle, participantId, oui) {
  const r = role_(cle);
  return verrou_(function () {
    const cible = participant_(participantId);
    if (!peut_(r, cible.event)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
    const f = feuilleEvenement_(evenement_(cible.event));
    const n = TABLES.Participants.length;
    if (f.getLastColumn() < n) f.getRange(1, f.getLastColumn() + 1, 1, n - f.getLastColumn()).setValues([TABLES.Participants.slice(f.getLastColumn())]);
    lignes_(f, 'Participants').forEach(function (x, i) {
      if (x.id === cible.id) { f.getRange(i + 2, TABLES.Participants.indexOf('pause') + 1).setValue(oui ? "'2" : ''); memoVider_('Participants'); }
    });
    return true;
  });
}

/** Les événements de cette équipe d'organisation où la même personne est inscrite (reconnue par ses coordonnées). */
function adminEvenementsDe(cle, participantId) {
  const r = role_(cle);
  const cible = participant_(participantId);
  if (!peut_(r, cible.event)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  const evenements = lire_('Evenements').filter(function (ev) { return peut_(r, ev.id); });
  const gens = participantsDesEvenements_(evenements);
  return evenements.map(function (ev) {
    const x = gens.filter(function (g) { return g.event === ev.id && (g.id === cible.id || memePersonne_(g, cible)); })[0];
    return x ? { nom: ev.nom, date: ev.date, etat: etat_(ev), suspendu: x.pause === '2', ici: ev.id === cible.event } : null;
  }).filter(function (x) { return x; });
}

/* ---------- Gestion des données (admin principal·e) ---------- */
/* On peut corriger, effacer ou retirer un accord, jamais en donner un à la place de la personne. */
/** L'admin principal·e peut tout corriger ; en mode collecte, toute l'équipe de l'événement le peut. */
function accesFiche_(cle, p) {
  const r = role_(cle);
  if (r.principal) return;
  if (mode_(evenement_(p.event)) === 'collecte' && peut_(r, p.event)) return;
  throw new Error('Cet accès est réservé à l\'admin principal·e.');
}
function adminFiche(cle, participantId) {
  const p = participant_(participantId);
  accesFiche_(cle, p);
  return { nom: p.nom, pronoms: p.pronoms, mail: p.mail, tel: p.tel, msg: p.msg, appli: p.appli, suite: p.suite,
    partages: lire_('Choix').filter(function (c) { return c.de === p.id && CANAUX.some(function (k) { return c[k] === '1'; }); }).length };
}

function adminModifier(cle, participantId, f) {
  return verrou_(function () {
    const avant = participant_(participantId);
    accesFiche_(cle, avant);
    const apres = Object.assign({}, avant, {
      nom: texte_(f.nom, 60).replace(/\(\s*orga\s*\)/gi, '').trim(), pronoms: texte_(f.pronoms, 30),
      mail: texte_(f.mail, 120), tel: texte_(f.tel, 30), msg: texte_(f.msg, 60), appli: ''
    });
    if (apres.msg) {
      if (MESSAGERIES.indexOf(f.appli) < 0) throw new Error('Peux-tu choisir la messagerie dans la liste ?');
      apres.appli = f.appli;
    }
    if (!apres.nom) throw new Error('Merci d\'indiquer un prénom ou un pseudo.');
    if (!apres.mail && !apres.tel && !apres.msg) throw new Error('Merci de garder au moins une coordonnée, ou de supprimer le profil.');
    apres.empreinte = empreintes_(apres).join(' ');
    if (participantsDe_(avant.event).some(function (x) { return x.event === avant.event && x.id !== avant.id && memePersonne_(x, apres); })) {
      throw new Error('Ces coordonnées sont déjà utilisées par un autre profil.');
    }
    ecrireParticipant_(apres);
    // Une coordonnée changée n'est plus partagée : la personne choisit à nouveau.
    const changes = CANAUX.filter(function (k) {
      return avant[k] !== apres[k] || (k === 'msg' && avant.appli !== apres.appli);
    });
    if (changes.length) oublierPartages_(avant.id, changes);
    lire_('Admins').forEach(function (a) { if (apres.orga && ref_(a.cle) === apres.orga) masquer_(a.cle, apres); });
    return true;
  });
}

function adminRetirerAccord(cle, participantId, quoi) {
  principal_(cle);
  return verrou_(function () {
    const p = participant_(participantId);
    if (quoi === 'partages') oublierPartages_(p.id, CANAUX);
    if (quoi === 'suite') ecrireParticipant_(Object.assign(p, { suite: '' }));
    return true;
  });
}

function adminModifierCoAdmin(cle, cleCoAdmin, nom, mail, tel) {
  principal_(cle);
  const n = texte_(nom, 60);
  const adresse = texte_(mail, 120);
  const telephone = texte_(tel, 30);
  if (!n || (!adresse && !telephone)) throw new Error('Merci d\'indiquer le prénom ou le pseudo, et l\'e-mail ou le téléphone.');
  return verrou_(function () {
    if (lire_('Admins').some(function (a) { return a.cle !== cleCoAdmin && a.nom.toLowerCase() === n.toLowerCase(); })) {
      throw new Error('Ce nom est déjà utilisé. Peux-tu en choisir un autre ?');
    }
    const f = feuille_('Admins');
    const trace = empreintes_({ mail: adresse, tel: telephone }).concat(empreinteNom_(n)).join(' ');
    const ecrire = function (ligne, colonne, valeur) {
      f.getRange(ligne, TABLES.Admins.indexOf(colonne) + 1).setValue("'" + valeur);
      memoVider_('Admins');
    };
    lignes_(f, 'Admins').forEach(function (a, i) {
      if (a.cle !== cleCoAdmin) return;
      ecrire(i + 2, 'nom', n);
      ecrire(i + 2, 'mail', adresse);
      ecrire(i + 2, 'tel', telephone);
      ecrire(i + 2, 'masque', a.masque + ' ' + trace);  // les anciens masques restent
    });
    return true;
  });
}

function adminSupprimerCoAdmin(cle, cleCoAdmin) {
  principal_(cle);
  return verrou_(function () {
    supprimerEnBloc_('Admins', function (a) { return a.cle === cleCoAdmin; });
    return true;
  });
}

function adminClasser(cle, signalementId) {
  const r = role_(cle);
  return verrou_(function () {
    modifierSignalement_(r, signalementId, 'classe', 'oui');
    return true;
  });
}

function adminNoter(cle, signalementId, note) {
  const r = role_(cle);
  return verrou_(function () {
    modifierSignalement_(r, signalementId, 'note', texte_(note, 1000));
    return true;
  });
}

function modifierSignalement_(r, id, colonne, valeur) {
  const s = lire_('Signalements').filter(function (x) { return x.id === id; })[0];
  if (!s || !voit_(r, s)) throw new Error('Signalement introuvable.');
  modifier_('Signalements', id, colonne, valeur);
}

/** Lit la dernière version publiée. Rien n'est téléchargé ni exécuté : simple information. */
function miseAJour_(adresse) {
  if (!adresse) return null;
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get('version_ko')) return null;  // échec récent : on n'insiste pas pendant 10 minutes
    let texte = cache.get('version');
    if (!texte) {
      try { texte = UrlFetchApp.fetch(adresse).getContentText(); }
      catch (e2) { cache.put('version_ko', '1', 600); throw e2; }
      cache.put('version', texte, 21600);  // 6 heures
    }
    const v = JSON.parse(texte);
    return plusRecente_(v.version, VERSION)
      ? { version: String(v.version), notes: texte_(v.notes, 500), lien: texte_(v.lien, 300) } : null;
  } catch (e) {
    Logger.log('Vérification de version impossible : ' + e);
    return null;
  }
}
function plusRecente_(a, b) {
  return String(a).localeCompare(String(b), 'fr', { numeric: true }) > 0;
}

/* ---------- Effacement automatique ---------- */

/** Lancé chaque nuit : efface les coordonnées et les choix des Étincel' terminées. */
function purger() {
  verrou_(function () {
    // Mode collecte : suppression des contacts plus vieux que la durée choisie (si elle est renseignée).
    lire_('Evenements').filter(function (ev) { return mode_(ev) === 'collecte' && Number(ev.conservation) > 0; }).forEach(function (ev) {
      const limite = new Date(); limite.setMonth(limite.getMonth() - Number(ev.conservation));
      supprimer_('Participants', function (x) { return x.event === ev.id && x.cree && new Date(x.cree) < limite; });
    });
    lire_('Evenements').filter(function (ev) { return etatNat_(ev) === 'clos'; }).forEach(function (ev) {
      const f = feuilleEvenement_(ev);
      if (!f) return;
      const cases = [];
      lignes_(f, 'Participants').forEach(function (x, i) {
        // E-mail et téléphone sont gardés seulement avec l'accord pour les événements ultérieurs.
        const aEffacer = (x.suite === 'oui' ? ['msg'] : ['mail', 'tel', 'msg']).concat(['reponses']);
        aEffacer.forEach(function (col) { if (x[col]) cases.push([i + 2, TABLES.Participants.indexOf(col) + 1]); });
      });
      viderCellules_(f, cases);  // un seul appel pour toutes les cellules (avant : une écriture par cellule)
      memoVider_('Participants');
      supprimer_('Choix', function (c) { return c.event === ev.id; });
      supprimer_('Refus', function (c) { return c.event === ev.id; });
      supprimerPhotosEvenement_(ev.id, false);  // fin de conservation : les photos des participant·es partent avec les coordonnées
    });
  });
}

/* ---------- Outils internes (le _ final les rend inaccessibles depuis la page) ---------- */

function ecrireParticipant_(p) {
  const f = feuilleEvenement_(evenement_(p.event));
  const i = lignes_(f, 'Participants').map(function (x) { return x.id; }).indexOf(p.id);
  if (i < 0) throw new Error('Profil introuvable ou supprimé.');
  // Colonnes voisines écrites d'un seul coup : nom → appli, puis empreinte → suite.
  [['nom', 'pronoms', 'mail', 'tel', 'msg', 'appli'], ['empreinte', 'suite']].forEach(function (bloc) {
    f.getRange(i + 2, TABLES.Participants.indexOf(bloc[0]) + 1, 1, bloc.length)
      .setValues([bloc.map(function (col) { return p[col] ? "'" + p[col] : ''; })]);
    memoVider_('Participants');
  });
}
function oublierPartages_(id, canaux) {
  const f = feuille_('Choix'), cases = [];
  lignes_(f, 'Choix').forEach(function (c, i) {
    if (c.de !== id) return;
    canaux.forEach(function (k) { if (c[k]) cases.push([i + 2, TABLES.Choix.indexOf(k) + 1]); });
  });
  viderCellules_(f, cases);
  memoVider_('Choix');
}
/** Vide plusieurs cellules d'un onglet en un seul appel. cases : [[ligne, colonne], ...] (numéros à partir de 1). */
function viderCellules_(f, cases) {
  if (!cases.length) return;
  MESURE_.ecritures++;
  const lettre = function (n) { let t = ''; while (n > 0) { const r = (n - 1) % 26; t = String.fromCharCode(65 + r) + t; n = Math.floor((n - 1) / 26); } return t; };
  const liste = cases.map(function (c) { return lettre(c[1]) + c[0]; });
  for (let i = 0; i < liste.length; i += 200) f.getRangeList(liste.slice(i, i + 200)).clearContent();
}

/** Qui fait partie de l'équipe d'organisation d'un événement, par identifiant public. */
function orgas_(eventId) {
  const liste = {};
  lire_('Admins').filter(function (a) { return a.event === eventId; })
    .forEach(function (a) { liste[ref_(a.cle)] = 'co'; });
  liste[ref_(prop_('CLE_ADMIN'))] = 'principal';
  return liste;
}
function nomAffiche_(p, orgas) { return p.nom + (p.orga && orgas[p.orga] ? ' (ORGA)' : ''); }
/** Un·e co-admin qui participe ne doit pas non plus voir un signalement sur son profil. */
function masquer_(cle, profil) {
  const f = feuille_('Admins');
  const trace = profil.empreinte + ' ' + empreinteNom_(profil.nom);
  lignes_(f, 'Admins').forEach(function (a, i) {
    if (a.cle === cle) { f.getRange(i + 2, TABLES.Admins.indexOf('masque') + 1).setValue(a.masque + ' ' + trace); memoVider_('Admins'); }
  });
}

/* Le classeur, ses onglets et les en-têtes déjà vérifiés sont gardés le temps d'une seule demande :
   chaque appel au tableur coûte cher, on ne le refait pas. */
let CLASSEUR_ = null, ONGLETS_ = null;
const VERIFIES_ = {};
function classeur_() { return CLASSEUR_ || (CLASSEUR_ = SpreadsheetApp.getActiveSpreadsheet()); }
function oublierOnglets_() { ONGLETS_ = null; }
function feuille_(nom) {
  if (VERIFIES_[nom]) return VERIFIES_[nom];
  const classeur = classeur_();
  let f = classeur.getSheetByName(nom);
  if (!f) { f = classeur.insertSheet(nom); f.appendRow(TABLES[nom]); oublierOnglets_(); }
  // Colonne ajoutée par une mise à jour : on complète l'en-tête des feuilles déjà créées.
  const entete = f.getLastColumn();
  if (entete < TABLES[nom].length) {
    f.getRange(1, entete + 1, 1, TABLES[nom].length - entete).setValues([TABLES[nom].slice(entete)]);
    // Onglets de photos d'avant la colonne « v » (version de l'image) : on la remplit une fois pour les lignes existantes.
    if (nom.indexOf('Photos ') === 0 && entete === TABLES[nom].length - 1 && f.getLastRow() > 1) migrerVersions_(f, nom);
  }
  return (VERIFIES_[nom] = f);
}
/* Les feuilles d'événement sont retrouvées par leur numéro : on peut les renommer sans risque. */
function feuilleEvenement_(ev) {
  if (!ONGLETS_) {
    ONGLETS_ = {};
    classeur_().getSheets().forEach(function (f) { ONGLETS_[String(f.getSheetId())] = f; });
  }
  return ONGLETS_[ev.feuille];
}
function creerFeuilleEvenement_(nom, date) {
  const classeur = classeur_();
  oublierOnglets_();
  const base = (nom + ' ' + date).replace(/[\[\]*?\/\\:']/g, ' ').slice(0, 90);
  let titre = base;
  for (let i = 2; classeur.getSheetByName(titre); i++) titre = base + ' (' + i + ')';
  const f = classeur.insertSheet(titre);
  f.appendRow(TABLES.Participants);
  return String(f.getSheetId());
}
/** Les feuilles à parcourir pour une table : une par événement pour les participants. */
function feuilles_(nom) {
  if (nom !== 'Participants') return [feuille_(nom)];
  return lire_('Evenements').map(feuilleEvenement_).filter(Boolean);
}
function lignes_(f, nom) {
  MESURE_.feuilles++;
  return f.getDataRange().getValues().slice(1).map(function (ligne) {
    const o = {};
    TABLES[nom].forEach(function (col, i) { o[col] = String(ligne[i] === undefined ? '' : ligne[i]); });
    return o;
  });
}
/* Mémoire le temps d'une seule demande, pour les écrans qui ne font que lire :
   ouvrir le tableur est lent, chaque onglet n'est alors lu qu'une fois. */
let MEMO = null;
let INDICE_ = '', NOUVEAU_ = '';
function lectureSeule_(action) {
  if (MEMO) return action();  // déjà dans une demande qui garde ses lectures : on ne repart pas de zéro
  MEMO = {};
  try { return action(); } finally { MEMO = null; }
}
/* Toute la demande (doPost) garde ses lectures en mémoire, écritures comprises.
   Règle de sûreté : une écriture oublie aussitôt la table qu'elle a modifiée, et l'entrée dans le verrou repart de zéro
   (une autre demande a pu écrire pendant l'attente). Rien ne reste en mémoire d'une demande à l'autre. */
function memoVider_(nom) {
  if (!MEMO) return;
  if (!nom) { MEMO = {}; return; }
  Object.keys(MEMO).forEach(function (k) {
    if (k === nom || k.indexOf(nom + '@') === 0 || (nom === 'Evenements' && k.indexOf('Participants') === 0)) delete MEMO[k];
  });
}
/** L'onglet de participants d'un événement, tel qu'il est dans le tableur (gardé le temps de la demande). */
function ongletBrut_(ev) {
  const cle = 'Participants@' + ev.id;
  if (MEMO[cle]) return MEMO[cle];
  const f = feuilleEvenement_(ev);
  MESURE_.lectures++;
  return (MEMO[cle] = f ? lignes_(f, 'Participants') : []);
}
/** L'onglet d'un événement tel qu'il est maintenant, pour repérer la ligne à modifier (réutilise la lecture déjà faite dans le verrou). */
function ongletPourModifier_(ev, f) {
  return MEMO ? ongletBrut_(ev) : lignes_(f, 'Participants');
}
/** Les participants des événements qui ne sont pas des collectes (là où on cherche une personne par son mail ou son téléphone) :
    on lit onglet par onglet, chacun une seule fois pour toute la demande, et les collectes ne sont pas ouvertes. */
function participantsHorsCollecte_() {
  if (!MEMO) return lire_('Participants');
  return lire_('Evenements').filter(function (ev) { return mode_(ev) !== 'collecte' && feuilleEvenement_(ev); })
    .reduce(function (tout, ev) { return tout.concat(ongletBrut_(ev)); }, []);
}
/** Les participants des événements donnés (même principe : un onglet par événement, lu une seule fois). */
function participantsDesEvenements_(evs) {
  if (!MEMO) return lire_('Participants');
  return evs.filter(function (ev) { return feuilleEvenement_(ev); })
    .reduce(function (tout, ev) { return tout.concat(ongletBrut_(ev)); }, []);
}
/** Les participants d'un seul événement : on ne lit que l'onglet de cet événement (au lieu de tous les événements). */
function participantsDe_(eventId) {
  const filtre = function (liste) { return liste.filter(function (x) { return x.event === eventId; }); };
  if (!MEMO) return filtre(lire_('Participants'));
  if (MEMO.Participants) return filtre(MEMO.Participants);
  const ev = lire_('Evenements').filter(function (x) { return x.id === eventId; })[0];
  return ev ? filtre(ongletBrut_(ev)) : [];  // événement inconnu : liste vide, comme avant
}
function lire_(nom) {
  if (!MEMO) return lireFeuilles_(nom);
  return MEMO[nom] || (MEMO[nom] = lireFeuilles_(nom));
}
function lireFeuilles_(nom) {
  MESURE_.lectures++;
  return feuilles_(nom).reduce(function (tout, f) { return tout.concat(lignes_(f, nom)); }, []);
}
function ajouter_(nom, o) {
  MESURE_.ecritures++;
  const f = nom === 'Participants' ? feuilleEvenement_(evenement_(o.event)) : feuille_(nom);
  if (!f) throw new Error('La feuille de cet événement a été supprimée.');
  // L'apostrophe force le texte : garde le 0 des téléphones et bloque les formules.
  f.appendRow(TABLES[nom].map(function (col) {
    return o[col] ? (col === 'lien' ? o[col] : "'" + o[col]) : '';
  }));
  // La ligne ajoutée est aussi ajoutée à la copie gardée en mémoire (même forme qu'une lecture) : la suite de la demande
  // n'a pas à relire la table. Si la copie n'existe pas, ou pour toute autre table liée, on oublie comme avant.
  const cle = nom === 'Participants' ? 'Participants@' + o.event : nom;
  if (MEMO && nom === 'Participants') {
    // Seul cet onglet change : les copies des autres onglets restent valables ; la copie « tous les onglets » est oubliée.
    delete MEMO.Participants;
    if (MEMO[cle]) {
      const ligneP = {};
      TABLES[nom].forEach(function (col) { ligneP[col] = o[col] === undefined || o[col] === null ? '' : String(o[col]); });
      MEMO[cle].push(ligneP);
    }
  } else if (MEMO && MEMO[cle]) {
    const ligne = {};
    TABLES[nom].forEach(function (col) { ligne[col] = o[col] === undefined || o[col] === null ? '' : String(o[col]); });
    const garde = MEMO[cle];
    memoVider_(nom);
    MEMO[cle] = garde; garde.push(ligne);
  } else memoVider_(nom);
}
function supprimer_(nom, test) {
  MESURE_.ecritures++;
  feuilles_(nom).forEach(function (f) {
    const lignes = lignes_(f, nom);
    for (let i = lignes.length - 1; i >= 0; i--) if (test(lignes[i])) f.deleteRow(i + 2);
  });
  memoVider_(nom);
}
/** Supprime d'un coup toutes les lignes qui répondent au test : les lignes gardées sont réécrites (même règle de texte qu'à l'ajout), puis la fin de l'onglet est coupée. */
function supprimerEnBloc_(nom, test) {
  const f = feuille_(nom), cols = TABLES[nom];
  const brut = f.getDataRange().getValues().slice(1);
  const gardees = brut.filter(function (ligne) {
    const o = {};
    cols.forEach(function (col, i) { o[col] = String(ligne[i] === undefined ? '' : ligne[i]); });
    return !test(o);
  });
  const n = brut.length - gardees.length;
  if (!n) return;
  MESURE_.ecritures++;
  if (gardees.length) {
    f.getRange(2, 1, gardees.length, cols.length).setValues(gardees.map(function (ligne) {
      return cols.map(function (col, i) { const v = ligne[i] === undefined ? '' : String(ligne[i]); return v === '' ? '' : (col === 'lien' ? v : "'" + v); });
    }));
  }
  f.deleteRows(gardees.length + 2, n);
  memoVider_(nom);
}
function retirer_(id, eventId) {
  supprimerPhotoDe_(id);
  supprimerEnBloc_('Choix', function (c) { return c.de === id || c.vers === id; });
  supprimerEnBloc_('Refus', function (c) { return c.de === id || c.vers === id; });
  if (eventId) supprimerParticipantDe_(eventId, id);  // on connaît l'événement, on ne parcourt que son onglet
  else supprimer_('Participants', function (x) { return x.id === id; });
}
function supprimerParticipantDe_(eventId, id) {
  MESURE_.ecritures++;
  const ev = lire_('Evenements').filter(function (x) { return x.id === eventId; })[0];
  const f = ev ? feuilleEvenement_(ev) : null;
  if (f) {
    const lignes = lignes_(f, 'Participants');
    for (let i = lignes.length - 1; i >= 0; i--) if (lignes[i].id === id) f.deleteRow(i + 2);
  }
  memoVider_('Participants');
}
function evenement_(id) {
  const ev = lire_('Evenements').filter(function (x) { return x.id === id; })[0];
  if (!ev) throw new Error('Événement introuvable ou supprimé.');
  return ev;
}
function cible_(moi, ref) {
  if (statutEff_(moi)) throw new Error('Ta place n\'est pas encore confirmée.');
  const x = participantsDe_(moi.event).filter(function (p) {
    return p.event === moi.event && p.id !== moi.id && statutEff_(p) === '' && ref_(p.id) === ref;
  })[0];
  if (!x) throw new Error('Profil introuvable.');
  return x;
}
function participant_(id) {
  let p = null;
  if (MEMO && !MEMO.Participants) {
    // On cherche d'onglet en onglet, du plus récent au plus ancien, et on s'arrête dès que la personne est trouvée.
    // Les onglets lus restent en mémoire pour la suite de la demande. Si rien n'est trouvé, la réponse est la même qu'avant.
    const evs = lire_('Evenements').slice().reverse();
    // Si la page a indiqué l'événement de la personne, on ouvre d'abord son onglet (vérifié : l'identifiant doit y être).
    const evIndice = INDICE_ ? evs.filter(function (x) { return x.id === INDICE_; })[0] : null;
    if (evIndice && feuilleEvenement_(evIndice)) p = ongletBrut_(evIndice).filter(function (x) { return x.id === id; })[0] || null;
    for (let i = 0; i < evs.length && !p; i++) {
      if (!feuilleEvenement_(evs[i])) continue;
      p = ongletBrut_(evs[i]).filter(function (x) { return x.id === id; })[0] || null;
    }
  } else {
    p = lire_('Participants').filter(function (x) { return x.id === id; })[0];
  }
  if (!p) throw new Error('Profil introuvable ou supprimé.');
  return p;
}
function plus_(date, n) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + Number(n || 0));
  return d.toISOString().slice(0, 10);
}
function debut_(ev) { return mode_(ev) === 'collecte' || !ev.date ? '' : plus_(ev.date, ev.delai); }
function fin_(ev) { return mode_(ev) === 'collecte' || !ev.date ? '' : plus_(debut_(ev), ev.jours); }
/** 'attente' (inscriptions seules), 'ouvert' (prises de contact) ou 'clos'. */
/** État affiché : une Étincel' archivée à la main est traitée comme terminée (inscriptions fermées, QR inactif, non comptée parmi les ouvertes). */
function etat_(ev) { return ev.archive === '1' ? 'clos' : etatNat_(ev); }
/** État selon les dates seulement (sert à la purge : archiver n'efface aucune donnée). */
function etatNat_(ev) {
  if (mode_(ev) === 'collecte') return 'ouvert';  // toujours ouvert, sans date de fin
  if (!ev.date) return 'attente';  // Étincel' dupliquée, sans date : inscriptions fermées jusqu'à ce qu'une date soit choisie
  const jour = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
  if (jour > fin_(ev)) return 'clos';
  return jour < debut_(ev) ? 'attente' : 'ouvert';
}
function durees_(delai, jours) {
  const d = Math.floor(Number(delai));
  const n = Math.floor(Number(jours));
  if (!(d >= 0 && d <= 365) || !(n >= 1 && n <= 365)) {
    throw new Error('Délai : 0 à 365 jours. Durée : 1 à 365 jours.');
  }
  return { delai: String(d), jours: String(n) };
}
/** Plusieurs colonnes d'une même ligne en une seule écriture (une lecture pour repérer la ligne, une écriture pour toutes les cases). */
function modifierPlusieurs_(nom, id, champs) {
  MESURE_.ecritures++;
  const i = (nom.indexOf('Photos ') === 0 ? photosLeger_(nom, true) : lireFeuilles_(nom)).map(function (x) { return x.id; }).indexOf(id);
  if (i < 0) throw new Error('Ligne introuvable.');
  const cols = TABLES[nom], idx = Object.keys(champs).map(function (k) { return cols.indexOf(k); });
  const a = Math.min.apply(null, idx), b = Math.max.apply(null, idx);
  const zone = feuille_(nom).getRange(i + 2, a + 1, 1, b - a + 1);
  const vals = zone.getValues()[0].map(function (v) { return v === '' || v === null || v === undefined ? '' : String(v); });
  Object.keys(champs).forEach(function (k) { vals[cols.indexOf(k) - a] = champs[k]; });
  zone.setValues([vals.map(function (v) { return v ? "'" + v : ''; })]);
  memoVider_(nom);
}
function modifier_(nom, id, colonne, valeur) {
  MESURE_.ecritures++;
  const i = (nom.indexOf('Photos ') === 0 ? photosLeger_(nom, true) : lireFeuilles_(nom)).map(function (x) { return x.id; }).indexOf(id);  // lecture fraîche : on vise une ligne précise
  if (i < 0) throw new Error('Ligne introuvable.');
  feuille_(nom).getRange(i + 2, TABLES[nom].indexOf(colonne) + 1).setValue(valeur ? "'" + valeur : '');
  memoVider_(nom);
}
/* Empreintes : une trace codée des coordonnées, qui reste après leur effacement. */
function hache_(texte) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texte)).slice(0, 22);
}
function empreintes_(p) {
  return CANAUX.map(function (k) {
    let v = String(p[k] || '').toLowerCase().replace(/\s/g, '');
    if (k === 'tel') v = v.replace(/[^\d+]/g, '').replace(/^(\+33|0033)/, '0');
    if (!v) return '';
    return k + ':' + hache_(k + (k === 'msg' ? p.appli : '') + v);
  }).filter(Boolean);
}
function empreinteNom_(nom) { return 'nom:' + hache_('nom' + String(nom).trim().toLowerCase()); }
function recoupe_(a, b) {
  const liste = String(b || '').split(' ');
  return String(a || '').split(' ').some(function (x) { return x && liste.indexOf(x) >= 0; });
}
function memePersonne_(a, b) {
  return recoupe_(a.empreinte || empreintes_(a).join(' '), b.empreinte || empreintes_(b).join(' '));
}
/** Identifiant public d'un participant : ne permet pas de retrouver son lien personnel. */
function ref_(id) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, id)).slice(0, 16);
}
function role_(cle) {
  const bonne = prop_('CLE_ADMIN');
  if (bonne && cle === bonne) return { principal: true, nom: prop_('NOM_ADMIN'), events: [] };
  const toutes = lire_('Admins').filter(function (a) { return a.cle === cle; });
  const lignes = toutes.filter(function (a) { return a.event.indexOf(ATTENTE) !== 0; });
  if (cle && !lignes.length && toutes.length) throw new Error('Ta demande attend encore la validation d\'un·e admin.');
  if (!cle || !lignes.length) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  return { principal: false, creer: lignes.some(function (a) { return a.creer === '1'; }), excel: lignes.some(function (a) { return a.excel === '1'; }), nom: lignes[0].nom, masque: lignes.map(function (a) { return a.masque; }).join(' '), events: lignes.map(function (a) { return a.event; }) };
}
/** Arrête la demande si cet accès n'est pas celui de l'équipe d'organisation de cet événement. */
function exiger_(cle, eventId) {
  if (!peut_(role_(cle), eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
}
function peut_(r, eventId) { return r.principal || r.events.indexOf(eventId) >= 0; }
/** Un·e co-admin ne voit jamais un signalement qui porte sur sa personne. */
function voit_(r, s) { return r.principal || (peut_(r, s.eventId) && !recoupe_(r.masque, s.viseEmpreinte)); }
function principal_(cle) {
  if (!role_(cle).principal) throw new Error('Cette action est confiée à l\'admin principal·e.');
}
function jeton_() { return Utilities.getUuid().replace(/-/g, ''); }
function texte_(v, max) { return String(v || '').trim().slice(0, max); }
function verrou_(action) {
  const v = LockService.getScriptLock();
  v.waitLock(20000);
  if (MEMO) MEMO = {};  // une autre demande a pu écrire pendant l'attente : on relit tout dans le verrou
  try { photosMigrer_(); return action(); } finally { compteursOublier_(); v.releaseLock(); }
}
/** Une seule fois par installation (dans le verrou) : complète les onglets de photos d'avant la colonne « v » (version de l'image). */
function photosMigrer_() {
  if (prop_('PHOTOS_V8')) return;
  ['Photos participants', 'Photos événement', 'Photos admins'].forEach(function (nom) { if (classeur_().getSheetByName(nom)) feuille_(nom); });
  PropertiesService.getScriptProperties().setProperty('PHOTOS_V8', '1');
  props_().PHOTOS_V8 = '1';
}


/* ---------- Photos ---------- */
/* Deux onglets, créés seulement à la première utilisation : « Photos participants » et « Photos événement ».
   Une photo n'est jamais envoyée dans une liste : la liste porte seulement un indicateur, la photo se demande seule
   et seulement si la personne qui la demande a le droit de la voir (contrôle ici, côté serveur). */
const PHOTO_MAX = 45000;
function lirePhotos_(nom) { return classeur_().getSheetByName(nom) ? lire_(nom) : []; }
/* Lecture légère des onglets de photos (sans les images) : tout SAUF le texte des images (colonne « data »), avec le numéro de ligne.
   Savoir qui a une photo, à quelle version et si elle est visible n'a jamais besoin de l'image elle-même ;
   l'image n'est lue (lireImages_) que pour les personnes dont on l'envoie vraiment. */
function migrerVersions_(f, nom) {
  const n = f.getLastRow() - 1, i = TABLES[nom].indexOf('data'), iv = TABLES[nom].indexOf('v');
  const d = f.getRange(2, i + 1, n, 1).getValues();
  f.getRange(2, iv + 1, n, 1).setValues(d.map(function (r) { return [r[0] ? "'" + versionImage_(String(r[0])) : '']; }));
}
function photosLeger_(nom, frais) {
  const cle = nom + '@leger';
  if (!frais && MEMO && MEMO[cle]) return MEMO[cle];
  const f = classeur_().getSheetByName(nom);
  let r = [];
  if (f) {
    if (frais) feuille_(nom);  // écriture : en-tête et versions complétés avant de viser des lignes
    const cols = TABLES[nom], iData = cols.indexOf('data'), n = f.getLastRow() - 1;
    if (n > 0) {
      MESURE_.lectures++; MESURE_.feuilles++;
      if (f.getLastColumn() < cols.length) {  // onglet d'avant la colonne « v » et lecture seule : lecture complète, version calculée
        r = lignes_(f, nom).map(function (o, i) { o.v = o.data ? versionImage_(o.data) : ''; o.data = ''; o.table = nom; o.ligne = i + 2; o.cle0 = o[cols[0]]; return o; });
      } else {
        const avant = f.getRange(2, 1, n, iData).getValues(), apres = f.getRange(2, iData + 2, n, cols.length - iData - 1).getValues();
        r = avant.map(function (a, i) {
          const o = { data: '', table: nom, ligne: i + 2, cle0: String(a[0]) };
          cols.forEach(function (c, j) { if (j < iData) o[c] = String(a[j]); else if (j > iData) o[c] = String(apres[i][j - iData - 1]); });
          return o;
        });
      }
    }
  }
  if (!frais && MEMO) MEMO[cle] = r;
  return r;
}
/** Les images (texte) des lignes légères demandées, dans le même ordre : seules ces cellules sont lues (les lignes voisines en un seul bloc).
    Contrôle : la clé de la ligne lue doit être celle attendue, sinon rien n'est renvoyé (jamais l'image d'une autre personne). */
function lireImages_(lignes) {
  const sortie = lignes.map(function () { return ''; }), parTable = {};
  lignes.forEach(function (l, k) { const s = l.src || l; (parTable[s.table] = parTable[s.table] || []).push({ s: s, k: k }); });
  Object.keys(parTable).forEach(function (nom) {
    const f = classeur_().getSheetByName(nom);
    if (!f) return;
    const iData = TABLES[nom].indexOf('data'), l = parTable[nom].sort(function (a, b) { return a.s.ligne - b.s.ligne; });
    let i = 0;
    while (i < l.length) {
      let j = i;
      while (j + 1 < l.length && l[j + 1].s.ligne === l[j].s.ligne + 1) j++;
      MESURE_.lectures++;
      const bloc = f.getRange(l[i].s.ligne, 1, j - i + 1, iData + 1).getValues();
      for (let m = i; m <= j; m++) {
        const ligne = bloc[m - i];
        if (ligne && String(ligne[0]) === l[m].s.cle0) sortie[l[m].k] = String(ligne[iData] || '');
      }
      i = j + 1;
    }
  });
  return sortie;
}
/** Suppression de lignes d'un onglet de photos sans lire les images. */
function supprimerPhotosLeger_(nom, test, enBloc) {
  if (!classeur_().getSheetByName(nom)) return;
  MESURE_.ecritures++;
  const f = feuille_(nom), l = photosLeger_(nom, true);
  if (enBloc) {
    // Les lignes à supprimer qui se suivent partent d'un seul coup (images intactes : rien n'est relu ni réécrit).
    const aSupprimer = l.filter(test).map(function (x) { return x.ligne; }).sort(function (a, b) { return b - a; });
    let i = 0;
    while (i < aSupprimer.length) {
      let j = i;
      while (j + 1 < aSupprimer.length && aSupprimer[j + 1] === aSupprimer[j] - 1) j++;
      f.deleteRows(aSupprimer[j], j - i + 1);
      i = j + 1;
    }
  } else {
    for (let i = l.length - 1; i >= 0; i--) if (test(l[i])) f.deleteRow(l[i].ligne);
  }
  memoVider_(nom);
}
function photosParticipants_(eventId) {
  const t = {};
  photosLeger_('Photos participants').forEach(function (p) { if (p.event === eventId) t[p.id] = p; });
  // Admin qui participe (ORGA) : sa photo d'admin est reprise ; une ligne sans image ne sert qu'à la masquer.
  const pa = phAdmins_();
  if (Object.keys(pa).length) participantsDe_(eventId).forEach(function (x) {
    if (x.event === eventId && x.orga && pa[x.orga]) {
      const l = t[x.id];
      t[x.id] = { id: x.id, event: eventId, data: '', v: pa[x.orga].v, src: pa[x.orga], visib: pa[x.orga].visib, masque: l ? l.masque : '', cree: pa[x.orga].cree };
    }
  });
  Object.keys(t).forEach(function (id) { if (!t[id].v) delete t[id]; });
  return t;
}
/** Photos des admins (principal·e et co-admins), une par personne, indexées par ref_(clé). */
function phAdmins_() {
  const t = {};
  photosLeger_('Photos admins').forEach(function (p) { if (p.v) t[p.id] = p; });
  return t;
}
function adminMaPhoto(cle) {
  role_(cle);
  return lectureSeule_(function () { const p = phAdmins_()[ref_(cle)]; return p ? lireImages_([p])[0] : ''; });
}
function adminEnregistrerPhoto(cle, data, visib) {
  role_(cle); data = imageValide_(data);
  return verrou_(function () {
    const ref = ref_(cle);
    supprimerPhotosLeger_('Photos admins', function (p) { return p.id === ref; });
    ajouter_('Photos admins', { id: ref, data: data, visib: visibilite_(visib), cree: new Date().toISOString().slice(0, 10), v: versionImage_(data) });
    return true;
  });
}
function adminPhotoVisib(cle, visib) {
  role_(cle);
  return verrou_(function () {
    if (!phAdmins_()[ref_(cle)]) throw new Error('Pas de photo.');
    modifier_('Photos admins', ref_(cle), 'visib', visibilite_(visib));
    return true;
  });
}
function adminSupprimerPhoto(cle) {
  role_(cle);
  return verrou_(function () {
    const ref = ref_(cle);
    supprimerPhotosLeger_('Photos admins', function (p) { return p.id === ref; });
    return true;
  });
}
/** Photos des admins pour la liste des co-admins (refs demandées). */
function adminPhotosAdmins(cle, refs) {
  role_(cle);
  return lectureSeule_(function () {
    const pa = phAdmins_(), sortie = {};
    const demandes = (refs || []).filter(function (r) { return pa[r]; }), images = lireImages_(demandes.map(function (r) { return pa[r]; }));
    demandes.forEach(function (r, k) { sortie[r] = images[k]; });
    return sortie;
  });
}
function optionsPhotos_(ev) {
  const l = photosLeger_('Photos événement').filter(function (x) { return x.event === ev.id; })[0];
  return { part: mode_(ev) !== 'collecte' && !!l && l.part === '1', logo: !!l && l.logo === '1', v: l ? l.v : '', ligne: l || null };
}
function versionImage_(d) { return d ? d.length + '-' + hache_(d.slice(0, 120) + d.slice(-120)).slice(0, 6) : ''; }
function imageValide_(d) {
  d = String(d || '');
  if (d.length > PHOTO_MAX || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(d)) throw new Error('Image non valide ou trop lourde.');
  return d;
}
function visibilite_(v) { return v === 'reciproque' || v === 'admins' ? v : 'tous'; }
/** Photo d'une personne : visible pour moi ? (non masquée ; « tous », « réciproque » = chacun·e a choisi l'autre, « admins » = jamais ici) */
function photoVisible_(ph, moi, x, etat, choix) {
  if (!ph || ph.masque === '1' || (etat !== 'ouvert' && etat !== 'attente') || ph.visib === 'admins') return false;
  if (ph.visib !== 'reciproque') return true;
  if (etat !== 'ouvert') return false;
  const a = function (de, vers) { return choix.some(function (c) { return c.de === de && c.vers === vers && CANAUX.some(function (k) { return c[k] === '1'; }); }); };
  return a(moi.id, x.id) && a(x.id, moi.id);
}
function photo(token, ref) {
  return lectureSeule_(function () {
    const moi = participant_(token), ev = evenement_(moi.event);
    if (!optionsPhotos_(ev).part) return '';
    const x = cible_(moi, ref), ph = photosParticipants_(ev.id)[x.id];
    const choix = lire_('Choix').filter(function (c) { return c.event === ev.id; });
    return photoVisible_(ph, moi, x, etat_(ev), choix) ? lireImages_([ph])[0] : '';
  });
}
function maPhoto(token) {
  return lectureSeule_(function () { const moi = participant_(token), p = photosParticipants_(moi.event)[moi.id]; return p ? lireImages_([p])[0] : ''; });
}
function enregistrerPhoto(token, data, visib) {
  data = imageValide_(data);
  return verrou_(function () {
    const moi = participant_(token), ev = evenement_(moi.event);
    if (!optionsPhotos_(ev).part) throw new Error('Les photos ne sont pas activées pour cet événement.');
    supprimerPhotoDe_(moi.id);
    // Une nouvelle photo lève le masquage : l'équipe pourra la masquer de nouveau si besoin.
    ajouter_('Photos participants', { id: moi.id, event: ev.id, data: data, visib: visibilite_(visib), masque: '', cree: new Date().toISOString().slice(0, 10), v: versionImage_(data) });
    return true;
  });
}
function photoVisibilite(token, visib) {
  return verrou_(function () {
    const moi = participant_(token);
    if (!photosParticipants_(moi.event)[moi.id]) throw new Error('Pas de photo.');
    modifier_('Photos participants', moi.id, 'visib', visibilite_(visib));
    return true;
  });
}
function supprimerPhoto(token) { return verrou_(function () { supprimerPhotoDe_(participant_(token).id); return true; }); }
function supprimerPhotoDe_(id) {
  supprimerPhotosLeger_('Photos participants', function (p) { return p.id === id; });
}
function supprimerPhotosEvenement_(eventId, aussiLogo, enBloc) {
  supprimerPhotosLeger_('Photos participants', function (p) { return p.event === eventId; }, enBloc);
  if (aussiLogo) supprimerPhotosLeger_('Photos événement', function (p) { return p.event === eventId; }, enBloc);
}
/** Logo ou photo de l'événement : demandé avec le lien personnel (participant·e) ou la clé (admin) ; l'appli le télécharge une seule fois et le garde. */
function logoEvenement(acces, eventId) {
  return lectureSeule_(function () {
    let id = eventId, p = null;
    if (eventId) {
      // On ouvre d'abord l'onglet de l'événement demandé (une seule lecture) : la plupart du temps, la personne y est.
      const evi = lire_('Evenements').filter(function (x) { return x.id === eventId; })[0];
      if (evi && feuilleEvenement_(evi)) p = ongletBrut_(evi).filter(function (x) { return x.id === acces; })[0] || null;
    }
    if (p) id = p.event;
    else {
      let equipe = false;
      try { equipe = !!eventId && peut_(role_(acces), eventId); } catch (e) { equipe = false; }
      if (!equipe) {
        try { p = participant_(acces); } catch (e) { p = null; }
        if (!p) throw new Error('Accès refusé.');
        id = p.event;
      }
    }
    const po = optionsPhotos_(evenement_(id));
    return po.logo && po.ligne ? lireImages_([po.ligne])[0] : '';
  });
}
function ligneEv_(eventId, changements) {
  const f = feuille_('Photos événement'), L = lignes_(f, 'Photos événement');
  const i = L.map(function (x) { return x.event; }).indexOf(eventId);
  const o = i < 0 ? { event: eventId, data: '', part: '', logo: '' } : L[i];
  Object.keys(changements).forEach(function (k) { o[k] = changements[k]; });
  o.v = o.data ? versionImage_(o.data) : '';
  const v = TABLES['Photos événement'].map(function (col) { return o[col] ? "'" + o[col] : ''; });
  if (i < 0) f.appendRow(v); else f.getRange(i + 2, 1, 1, v.length).setValues([v]);
  memoVider_('Photos événement');
}
function adminPhotoOptions(cle, eventId, part, logo) {
  exiger_(cle, eventId);
  if (part) exigerOption_('photos');
  if (logo) exigerOption_('logo');
  return verrou_(function () {
    if (mode_(evenement_(eventId)) === 'collecte') part = false;  // pas de photos de profil en mode collecte
    ligneEv_(eventId, { part: part ? '1' : '', logo: logo ? '1' : '' });
    if (!part) supprimerPhotosEvenement_(eventId, false);  // sans photos : celles déjà reçues sont effacées
    return true;
  });
}
/** Pour le profil de l'admin : son repère, son profil, la valeur de chaque option, les tarifs et les messages (e-mail ou règlement) à afficher. */
function reglagesPublics_() {
  const g = reglages_();
  return { repere: repere_(), profil: g.profil, options: g.options, tarifs: g.tarifs, messages: g.messages, commande: g.commande || {}, demo: demoActif_() };  // COMMANDE : interrupteur
}
/** À lancer à la main dans l'éditeur Apps Script : oublie les réglages gardés 5 min, la prochaine demande relit le Sheet de gestion. */
function rafraichirReglages() {
  const cache = CacheService.getScriptCache();
  cache.remove('REGLAGES'); cache.remove('REGLAGES_KO');
  Logger.log('Réglages oubliés : ils seront relus dans le Sheet de gestion à la prochaine utilisation.');
}
function adminOptions(cle) {
  role_(cle);  // accès vérifié
  return reglagesPublics_();
}
function adminLogo(cle, eventId, data) {
  exiger_(cle, eventId);
  if (data) exigerOption_('logo');
  data = data ? imageValide_(data) : '';
  return verrou_(function () { ligneEv_(eventId, { data: data }); return true; });
}
function adminPhoto(cle, eventId, participantId) {
  exiger_(cle, eventId);
  return lectureSeule_(function () { const p = photosParticipants_(eventId)[participantId]; return p ? lireImages_([p])[0] : ''; });
}
/** Masquer (ou rétablir) la photo d'une personne ; jamais sur sa propre photo. */
function adminMasquerPhoto(cle, participantId, oui) {
  const r = role_(cle);
  return verrou_(function () {
    const p = participant_(participantId);
    if (!peut_(r, p.event)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
    if (p.orga && p.orga === ref_(cle)) throw new Error('Tu ne peux pas masquer ta propre photo.');
    if (photosLeger_('Photos participants', true).some(function (x) { return x.id === participantId; })) modifier_('Photos participants', participantId, 'masque', oui ? '1' : '');
    else ajouter_('Photos participants', { id: participantId, event: p.event, data: '', visib: 'tous', masque: oui ? '1' : '', cree: new Date().toISOString().slice(0, 10), v: '' });
    return true;
  });
}

/** Toutes les photos visibles pour moi, en une seule demande (refs : celles que l'appli n'a pas encore). Jamais une photo non autorisée. */
function photosListe(token, refs) {
  return lectureSeule_(function () {
    const moi = participant_(token), ev = evenement_(moi.event), sortie = {};
    if (!optionsPhotos_(ev).part) return sortie;
    const phs = photosParticipants_(ev.id), etat = etat_(ev);
    const choix = lire_('Choix').filter(function (c) { return c.event === ev.id; });
    const visibles = [];
    participantsDe_(ev.id).filter(function (x) { return x.event === ev.id && x.id !== moi.id; }).forEach(function (x) {
      const r = ref_(x.id);
      if ((!refs || refs.indexOf(r) >= 0) && photoVisible_(phs[x.id], moi, x, etat, choix)) visibles.push({ r: r, ph: phs[x.id] });
    });
    const images = lireImages_(visibles.map(function (v) { return v.ph; }));
    visibles.forEach(function (v, k) { sortie[v.r] = images[k]; });
    return sortie;
  });
}
function adminPhotos(cle, eventId, ids) {
  exiger_(cle, eventId);
  return lectureSeule_(function () {
    const phs = photosParticipants_(eventId), sortie = {}, voulus = Object.keys(phs).filter(function (id) { return !ids || ids.indexOf(id) >= 0; });
    const images = lireImages_(voulus.map(function (id) { return phs[id]; }));
    voulus.forEach(function (id, k) { sortie[id] = images[k]; });
    return sortie;
  });
}

/* ---------- Démo ----------
   La Sheet de démo est une copie de ce Sheet modèle, sur laquelle on lance une seule fois « demoInstaller ».
   Elle se remet à zéro toute seule (période choisie dans la ligne DEMO du Sheet de gestion) avec de faux participants pour chaque type d'Étincel'.
   Les liens (co-admin, participant·e) ne changent jamais : seules les données sont refaites. Tout est permis, y compris les options payantes.
   Aucun e-mail ne part depuis la démo. */
const DEMO_EVENTS = [
  { id: 'demomys', mode: 'mystere', nom: 'Démo · Mystère', pid: 'demo-visiteur-mys', cle: 'mystere', label: 'Mystère' },
  { id: 'demolum', mode: 'lumiere', nom: 'Démo · En lumière', pid: 'demo-visiteur-lum', cle: 'lumiere', label: 'En lumière' },
  { id: 'democol', mode: 'collecte', nom: 'Démo · Collecte', pid: 'demo-visiteur-col', cle: 'collecte', label: 'Collecte' }
];
const DEMO_PRENOMS = ['Camille', 'Louis', 'Inès', 'Hugo', 'Léa', 'Nathan', 'Jade', 'Tom', 'Manon', 'Lucas', 'Zoé', 'Arthur', 'Clara', 'Noah', 'Eva', 'Jules', 'Sarah', 'Théo', 'Alice', 'Maël', 'Lina', 'Paul', 'Nora', 'Enzo', 'Rose', 'Axel', 'Anna', 'Yanis', 'Mila', 'Eliott'];
function demoActif_() { return prop_('DEMO') === '1'; }

/** Quantités et période, lues dans la ligne DEMO du Sheet de gestion ; valeurs par défaut si elle est injoignable. */
function demoReglages_() {
  const d = { periode: 6, mystere: 12, lumiere: 12, collecte: 15, recues: 3, bannies: 2 };
  try {
    if (URL_QUOTAS) {
      const rep = UrlFetchApp.fetch(URL_QUOTAS + '?demo=1', { muteHttpExceptions: true });
      if (rep.getResponseCode() === 200) {
        const o = JSON.parse(rep.getContentText());
        Object.keys(d).forEach(function (k) {
          const v = Math.floor(Number(o[k]));
          if (o[k] !== '' && o[k] !== null && o[k] !== undefined && isFinite(v) && v >= 0) d[k] = v;
        });
      }
    }
  } catch (e) { Logger.log('Réglages de démo non lus, valeurs par défaut : ' + e); }
  d.periode = Math.max(1, Math.min(24, d.periode));
  ['mystere', 'lumiere', 'collecte'].forEach(function (k) { d[k] = Math.min(d[k], DEMO_PRENOMS.length); });
  d.recues = Math.min(d.recues, 10); d.bannies = Math.min(d.bannies, 10);
  return d;
}

/** À lancer une seule fois par la personne qui gère la démo, après le déploiement (et la première ouverture du lien /exec). */
function demoInstaller() {
  const p = PropertiesService.getScriptProperties();
  p.setProperty('DEMO', '1'); oublierProps_();
  if (!p.getProperty('CLE_ADMIN')) { p.setProperty('CLE_ADMIN', jeton_()); oublierProps_(); }
  QUOTAS_ = null;
  demoRenouveler();
  Logger.log('Démo prête. Les liens sont dans l\'onglet « Démo » de ce Sheet.');
}

function demoLiens_() {
  const cle = prop_('DEMO_CLE');
  const l = [['Co-admin (les 3 événements)', cle ? lienPage_('admin=' + cle) : '']];
  DEMO_EVENTS.forEach(function (d) {
    l.push(['Participant·e · ' + d.label, lienPage_('p=' + d.pid)]);
    l.push(['Inscription (QR) · ' + d.label, lienPage_('e=' + d.id)]);
  });
  return l;
}

/** Programme la remise à zéro : le déclencheur suit la période de la ligne DEMO (1, 2, 4, 6, 8 ou 12 h ; au-delà, une fois par jour). */
function demoPlanifier_(heures) {
  const p = PropertiesService.getScriptProperties();
  const choix = [1, 2, 4, 6, 8, 12].filter(function (h) { return h <= heures; }).pop() || 1;
  const valeur = heures >= 24 ? 'jour' : String(choix);
  const existants = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'demoRenouveler'; });
  if (existants.length === 1 && p.getProperty('DEMO_PERIODE') === valeur) return;
  existants.forEach(function (t) { ScriptApp.deleteTrigger(t); });
  const b = ScriptApp.newTrigger('demoRenouveler').timeBased();
  if (valeur === 'jour') b.everyDays(1).create(); else b.everyHours(choix).create();
  p.setProperty('DEMO_PERIODE', valeur);
}

function demoLigne_(ev, id, nom, pronoms, pause, minutes) {
  const o = { id: id, event: ev.id, nom: nom, pronoms: mode_(ev) === 'collecte' ? '' : pronoms, mail: nom === 'Toi (visiteur·se)' ? 'visiteur@exemple.fr' : nom.toLowerCase().replace(/[^a-z]/g, '') + '@exemple.fr',
    tel: '', msg: '', appli: '', cree: new Date(Date.now() - (minutes || 0) * 60000).toISOString(), lien: lienPage_('p=' + id), pause: pause || '', reponses: '' };
  o.empreinte = empreintes_(o).join(' ');
  return TABLES.Participants.map(function (col) { return o[col] ? (col === 'lien' ? o[col] : "'" + o[col]) : ''; });
}

/** Remet la démo à zéro : mêmes événements, mêmes liens, données refaites. Se lance toute seule ; on peut aussi la lancer à la main. */
function demoRenouveler() {
  if (!demoActif_()) throw new Error('Cette fonction sert à la Sheet de démo : lance d\'abord « demoInstaller ».');
  const cfg = demoReglages_();
  const jour = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
  const ids = DEMO_EVENTS.map(function (d) { return d.id; });
  let cle = prop_('DEMO_CLE');
  if (!cle) { cle = jeton_(); PropertiesService.getScriptProperties().setProperty('DEMO_CLE', cle); oublierProps_(); }
  // Événements créés par le co-admin de démonstration : supprimés (hors verrou : la suppression prend le sien).
  lire_('Admins').filter(function (a) { return a.cle === cle && ids.indexOf(a.event) < 0 && a.event.indexOf(ATTENTE) !== 0; })
    .map(function (a) { return a.event; }).filter(function (e, i, t) { return t.indexOf(e) === i; })
    .forEach(function (e) { try { adminSupprimerEvenement(prop_('CLE_ADMIN'), e); } catch (x) { Logger.log('Événement de démo non supprimé : ' + x); } });
  verrou_(function () {
    DEMO_EVENTS.forEach(function (d) {
      const ex = lire_('Evenements').filter(function (x) { return x.id === d.id; })[0];
      if (!ex) {
        const o = { id: d.id, nom: d.nom, date: jour, jours: d.mode === 'collecte' ? '365' : '30', delai: '0', mention: 'ephemere', mode: d.mode, telperdu: '1',
          description: 'Événement de démonstration : remis à zéro automatiquement.', feuille: creerFeuilleEvenement_(d.nom, jour) };
        if (d.mode === 'collecte') Object.assign(o, champsStructures_(structuresValides_([{ s: 'Association Démo', p: '', t: '06 00 00 00 00', m: 'demo@exemple.fr' }])));
        ajouter_('Evenements', o);
      } else {
        if (d.mode !== 'collecte' && ex.date !== jour) modifier_('Evenements', d.id, 'date', jour);
        if (ex.archive) modifier_('Evenements', d.id, 'archive', '');
      }
    });
    supprimerEnBloc_('Choix', function (c) { return ids.indexOf(c.event) >= 0; });
    supprimerEnBloc_('Refus', function (c) { return ids.indexOf(c.event) >= 0; });
    supprimerEnBloc_('Signalements', function (s) { return ids.indexOf(s.eventId) >= 0; });
    supprimerEnBloc_('Bannis', function (b) { return String(b.nom).indexOf('Démo ') === 0; });
    ids.forEach(function (id) { supprimerPhotosEvenement_(id, false, true); });
    DEMO_EVENTS.forEach(function (d) {
      const ev = evenement_(d.id), f = feuilleEvenement_(ev);
      const nCol = TABLES.Participants.length;
      if (f.getLastColumn() < nCol) f.getRange(1, f.getLastColumn() + 1, 1, nCol - f.getLastColumn()).setValues([TABLES.Participants.slice(f.getLastColumn())]);
      if (f.getLastRow() > 1) f.deleteRows(2, f.getLastRow() - 1);
      const n = cfg[d.cle], collecte = d.mode === 'collecte';
      const lignes = [demoLigne_(ev, d.pid, 'Toi (visiteur·se)', '', '', 0)];
      for (let i = 0; i < n; i++) {
        lignes.push(demoLigne_(ev, 'demo-' + d.id + '-' + i, DEMO_PRENOMS[i], ['elle', 'il', 'iel'][i % 3], !collecte && i < cfg.bannies ? '2' : '', 60 + i));
      }
      f.getRange(2, 1, lignes.length, nCol).setValues(lignes);
      memoVider_('Participants');
      if (!collecte) {  // étincel' reçues : de personnes non suspendues vers la personne qui visite
        for (let k = 0; k < cfg.recues && cfg.bannies + k < n; k++) ajouter_('Choix', { event: d.id, de: 'demo-' + d.id + '-' + (cfg.bannies + k), vers: d.pid, mail: '1' });
      }
    });
    for (let i = 0; i < cfg.bannies; i++) { const nom = 'Démo banni·e ' + (i + 1); ajouter_('Bannis', { nom: nom, empreinte: empreinteNom_(nom) }); }
    // Co-admin de démonstration : mêmes lignes (donc même lien) à chaque remise à zéro ; ses ajouts éventuels disparaissent.
    supprimerEnBloc_('Admins', function (a) { return ids.indexOf(a.event) >= 0 || ids.some(function (i) { return a.event === ATTENTE + i; }); });
    ids.forEach(function (id) { ajouter_('Admins', { cle: cle, nom: 'Co-admin démo', mail: '', tel: '', event: id, par: prop_('CLE_ADMIN'), masque: '', creer: '1', excel: '1' }); });
  });
  demoPlanifier_(cfg.periode);
  // Onglet « Démo » : les liens, qui ne changent pas.
  const ss = classeur_();
  let t = ss.getSheetByName('Démo');
  if (!t) t = ss.insertSheet('Démo');
  const liens = demoLiens_();
  t.clear();
  t.getRange(1, 1, 1, 2).setValues([['Accès de la démo (ne changent jamais)', 'Lien']]).setFontWeight('bold');
  t.getRange(2, 1, liens.length, 2).setValues(liens);
  t.getRange(liens.length + 3, 1).setValue('Dernière remise à zéro : ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm') + ' · prochaine dans ' + cfg.periode + ' h au plus.');
  t.setColumnWidth(1, 260); t.setColumnWidth(2, 700);
  Logger.log('Démo remise à zéro (' + cfg.mystere + ' / ' + cfg.lumiere + ' / ' + cfg.collecte + ' personnes).');
}

/* =====================================================================================================
   COMMANDE PAR E-MAIL (PayPal), côté appli : bloc isolé. Le bouton « Commander » du profil appelle adminCommander ; la commande est
   enregistrée et les e-mails partent depuis le Sheet de gestion (interrupteur : onglet Messages, ligne « Commande PayPal automatique »).
   Pour retirer ce flux : supprime ce bloc et les lignes marquées « COMMANDE » dans ce fichier.
   ===================================================================================================== */
function adminCommander(cle, codes, email, consentement) {
  principal_(cle);
  const g = reglages_();
  if (!(g.commande && g.commande.paypal)) throw new Error('La commande automatique n\'est pas disponible pour le moment.');
  if (!URL_QUOTAS) throw new Error('Commande indisponible.');
  if (consentement !== true) throw new Error('Coche la case pour que nous puissions t\'écrire.');
  const liste = (Array.isArray(codes) ? codes : []).map(function (c) { return String(c); }).filter(function (c) { return /^[a-z0-9_]{1,40}$/.test(c); }).slice(0, 12).join(',');
  const adresse = String(email || '').trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(adresse)) throw new Error('Cette adresse e-mail ne semble pas valide.');
  if (!liste) throw new Error('Aucun choix reçu.');
  let o = null;
  try {
    const rep = UrlFetchApp.fetch(URL_QUOTAS + '?commander=1&rep=' + repere_() + '&email=' + encodeURIComponent(adresse) + '&choix=' + encodeURIComponent(liste) + '&consent=1&src=appli', { muteHttpExceptions: true });
    o = JSON.parse(rep.getContentText());
  } catch (e) { o = null; }
  if (!o) throw new Error('Le service de commande ne répond pas. Réessaie dans un instant.');
  if (!o.ok) throw new Error(o.err || 'Commande impossible.');
  return { montant: o.montant, choix: o.choix };
}
/* ===================================================================================================== FIN DU BLOC COMMANDE */
