/** Étincel' : script du Sheet modèle. Les données restent dans ce Sheet ; l'écran est la page commune (URL_FRONT). */
const TABLES = {
  Evenements: ['id', 'nom', 'date', 'jours', 'feuille', 'delai', 'mention', 'mode', 'structure', 'smail', 'stel', 'conservation'],
  Participants: ['id', 'event', 'nom', 'pronoms', 'mail', 'tel', 'msg', 'appli', 'cree', 'lien', 'empreinte', 'suite', 'orga', 'pause', 'reserve'],
  Signalements: ['id', 'date', 'event', 'par', 'vise', 'viseId', 'motif', 'note', 'classe', 'eventId', 'viseEmpreinte'],
  Admins: ['cle', 'nom', 'mail', 'event', 'par', 'masque', 'tel', 'creer', 'excel'],
  Choix: ['event', 'de', 'vers', 'mail', 'tel', 'msg'],
  Refus: ['event', 'de', 'vers'],
  Bannis: ['nom', 'empreinte']
};
const VERSION = '3.6';
// Adresse « Raw » du fichier version.json publié sur GitHub. Vide = pas de vérification.
const ADRESSE_VERSION = 'https://etincel-app.github.io/version.json';
// Adresse de la page commune d'Étincel' (GitHub Pages), avec le « / » final. Ne pas modifier.
const URL_FRONT = 'https://etincel-app.github.io/';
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
  if (!props.getProperty('CLE_ADMIN')) props.setProperty('CLE_ADMIN', jeton_());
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
      courrierLien_(mail, 'Ton accès admin pour Étincel\'', lienPage_('admin=' + cle));
      Logger.log('Mail « Ton accès admin » envoyé à ' + mail + ' (quota restant aujourd\'hui : ' + MailApp.getRemainingDailyQuota() + ').');
    } else {  // pas encore publiée : l'adresse manque, on envoie la clé et la marche à suivre
      MailApp.sendEmail(mail, 'Ta clé admin pour Étincel\'',
        'Clé administrateur : ' + cle + '\n\nAprès avoir publié l\'application (Déployer > Nouveau déploiement), ' +
        'relance la fonction installer : tu recevras ton lien admin prêt à cliquer.\n\n' +
        'NE PARTAGE CETTE CLÉ AVEC PERSONNE.');
      Logger.log('Mail « Ta clé admin » (sans lien : l\'adresse /exec n\'est pas encore connue. Après avoir déployé, ouvre-la une fois dans le navigateur : le mail avec le lien partira tout seul) envoyé à ' + mail + '.');
    }
  } catch (erreur) { Logger.log('E-mail non envoyé : ' + erreur); }  // la clé reste dans le journal
  Logger.log('Fin de l\'envoi de l\'accès admin.');
}

// Version B : la page GitHub appelle ces fonctions par POST. Seules celles-ci sont accessibles.
const FONCTIONS_API = ['infosEvenement','inscrire','monProfil','signaler','enregistrerChoix','seRetirer',
  'adminListe','adminExport','adminCreer','adminDurees','adminRenommer','adminAutoriserCreation','adminAutoriserExcel','adminMode','adminSuspendre','adminEvenementsDe','refuserInvitation','mettreEnPause','adminAjouter','infosInvitation','demanderCoAdmin',
  'adminRepondre','adminRevoquer','adminSupprimerEvenement','adminRetirer','adminFiche','adminModifier',
  'adminRetirerAccord','adminModifierCoAdmin','adminSupprimerCoAdmin','adminClasser','adminNoter',
  'adminContact','adminEnvoyerLien','adminEnvoyerAcces','envoyerMonAcces','envoyerMonLien','adminPartagerLien','reserverContacts','adminStructure','adminToutSupprimer','retrouverLien','rejoindreEvenement'];
/* Après une modification, l'écran se recharge toujours : on joint tout de suite les données fraîches à la réponse,
   ce qui évite un second aller-retour. L'appli les garde quelques secondes, pour ce seul rechargement. */
const CHANGE_PROFIL_ = ['enregistrerChoix', 'mettreEnPause', 'reserverContacts', 'refuserInvitation', 'signaler'];
const CHANGE_ADMIN_ = ['adminCreer', 'adminDurees', 'adminRenommer', 'adminAutoriserCreation', 'adminAutoriserExcel', 'adminMode', 'adminSuspendre',
  'adminRepondre', 'adminRevoquer', 'adminSupprimerEvenement', 'adminRetirer', 'adminModifier', 'adminRetirerAccord', 'adminModifierCoAdmin',
  'adminSupprimerCoAdmin', 'adminClasser', 'adminNoter', 'adminStructure', 'adminToutSupprimer', 'adminAjouter'];
function actualise_(q, resultat) {
  try {
    const a = q.a || [];
    if (CHANGE_PROFIL_.indexOf(q.f) >= 0 && typeof a[0] === 'string') return {f: 'monProfil', a: [a[0]], r: monProfil(a[0])};
    if (q.f === 'inscrire' && typeof resultat === 'string') return {f: 'monProfil', a: [resultat], r: monProfil(resultat)};
    if (CHANGE_ADMIN_.indexOf(q.f) >= 0 && typeof a[0] === 'string') return {f: 'adminListe', a: [a[0]], r: adminListe(a[0])};
  } catch (e) { /* sans importance : l'appli redemandera elle-même */ }
  return undefined;
}
function doPost(e) {
  let sortie;
  try {
    const q = JSON.parse(e.postData.contents);
    if (FONCTIONS_API.indexOf(q.f) < 0) throw new Error('Fonction inconnue.');
    sortie = {ok: true, r: globalThis[q.f].apply(null, q.a || [])};
    sortie.p = actualise_(q, sortie.r);
  } catch (erreur) { sortie = {ok: false, e: String(erreur && erreur.message || erreur)}; }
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

function infosEvenement(eventId) {
  const ev = evenement_(eventId);
  return { nom: ev.nom, date: ev.date, debut: debut_(ev), fin: fin_(ev), etat: etat_(ev), mention: ev.mention, mode: mode_(ev),
    structure: ev.structure || ev.nom, smail: ev.smail, stel: ev.stel };
}
/** « mystere » (réciprocité à l'aveugle, par défaut) ou « lumiere » (invitation visible). */
/** « collecte » : une structure recueille des coordonnées (pas de liste de participants, pas de mise en lien). */
function mode_(ev) { return ev.mode === 'lumiere' ? 'lumiere' : ev.mode === 'collecte' ? 'collecte' : 'mystere'; }

function inscrire(eventId, f) {
  let courrier = null;
  const token = verrou_(function () {
    const ev = evenement_(eventId);
    if (etat_(ev) === 'clos') throw new Error('Les inscriptions sont maintenant terminées.');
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
      if (lire_('Participants').some(function (x) { return x.event === ev.id && x.orga === moi.orga; })) {
        throw new Error('Tu participes déjà à cette Étincel\'.');
      }
    }
    moi.lien = lienPage_('p=' + moi.id);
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
      throw new Error('Ta participation ne peut pas être enregistrée. L\'équipe d\'organisation peut en parler avec toi.');
    }
    const doublon = lire_('Participants').filter(function (x) { return x.event === ev.id && memePersonne_(x, moi); })[0];
    if (doublon) {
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
    ajouter_('Participants', moi);
    if (f.admin) masquer_(f.admin, moi);
    courrier = mode_(ev) === 'collecte' ? null : { mail: moi.mail, lien: moi.lien, nom: ev.nom + ' du ' + dateFr_(ev.date) };
    return moi.id;
  });
  envoyerLien_(courrier);  // hors verrou, pour ne pas faire attendre les autres inscriptions
  return token;
}

/** Envoie son lien personnel à la personne qui vient de s'inscrire avec un e-mail. */
function envoyerLien_(c) {
  if (!c || !mailValide_(c.mail)) return;
  try {
    courrierLien_(c.mail, 'Lien personnel pour l\'Étincel\' de ' + c.nom, c.lien);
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
  const siennes = lire_('Participants').filter(function (x) {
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
    courrierLien_(m, ouvert ? 'Rejoindre l\'Étincel\' ' + ev.nom + (ev.date ? ' du ' + dateFr_(ev.date) : '') : 'Tes Étincel\' personnelles', lien, {
      texte: ouvert ? 'Ce lien t\'inscrit à cette Étincel\' avec ton profil habituel et te donne accès à toutes tes Étincel\'.' : 'Ce lien te donne accès à toutes tes Étincel\'.'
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
      return lire_('Participants').filter(function (x) { return x.mail && x.mail.toLowerCase() === m; });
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

/** E-mail avec le lien caché derrière un texte ; version sans mise en forme en secours. */
function courrierLien_(mail, sujet, lien, o) {
  o = o || {};
  const bouton = o.bouton || 'Accès à mes étincel\'';
  const alerte = o.individuel === false ? '' : 'NE PARTAGE CE LIEN AVEC PERSONNE, IL EST INDIVIDUEL.';
  const aide = 'Si le bouton ne s\'ouvre pas, copie le lien ci-dessous dans ton navigateur.';
  const html = function (t) {
    return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  MailApp.sendEmail(mail, sujet, sujet + (o.texte ? '\n\n' + o.texte : '') + '\n\n' + bouton + ' :\n' + lien + '\n\n' + aide + '\n' + lien + (alerte ? '\n\n' + alerte : ''), {
    htmlBody: '<div style="font-family:Arial,sans-serif;font-size:16px;color:#3d1f14">' +
      '<p>' + html(sujet) + '</p>' + (o.texte ? '<p>' + html(o.texte) + '</p>' : '') + '<br>' +
      '<p><a href="' + html(lien) + '" style="display:inline-block;background:#c2410c;color:#ffffff;' +
      'text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:24px">' + html(bouton) + '</a></p><br>' +
      '<p style="font-size:14px">' + html(aide) + '</p>' +
      '<p style="font-size:13px;background:#fdf3ec;border:1px solid #e9b99a;border-radius:8px;padding:10px;word-break:break-all;user-select:all">' + html(lien) + '</p><br>' +
      (alerte ? '<p style="font-size:13px"><b>' + alerte + '</b></p>' : '') + piedCourrier_() + '</div>'
  });
}

/** Bas des e-mails : « En savoir plus sur Étincel' » avec le logo rond à droite, cliquable (seulement si la page est sur GitHub). */
function piedCourrier_() {
  if (!URL_FRONT) return '';
  const page = URL_FRONT + 'savoir-plus.html';
  return '<table role="presentation" width="100%" style="margin-top:22px;border-top:1px solid #e9b99a"><tr>' +
    '<td align="right" style="padding-top:12px"><a href="' + page + '" style="color:#a8321a;font-weight:bold;font-size:14px;text-decoration:none">En savoir plus sur Étincel\'</a></td>' +
    '<td width="56" align="right" style="padding-top:12px"><a href="' + page + '"><img src="' + URL_FRONT + 'icone-192.png" width="48" height="48" alt="" style="border-radius:50%;display:block"></a></td>' +
    '</tr></table>';
}

/** Pour envoyer par messagerie : numéro et pseudo ne sont transmis qu'à l'admin principal·e. */
function adminContact(cle, eventId, participantId) {
  const p = inscritGere_(role_(cle), eventId, participantId);
  const r = role_(cle);
  return { tel: r.principal ? p.tel : '', appli: r.principal ? p.appli : '', msg: r.principal ? p.msg : '', mail: mailValide_(p.mail) };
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
  courrierLien_(mail, 'Lien personnel pour l\'Étincel\' de ' + evenement_(eventId).nom + ' du ' + dateFr_(evenement_(eventId).date),
    lienPage_('p=' + p.id));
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
  courrierLien_(mail, 'Accès personnel co-admin pour l\'Étincel\' de ' + evenement_(eventId).nom,
    lienPage_('admin=' + a.cle));
}

/** Enregistre l'adresse d'un·e co-admin (dans toutes ses lignes). */
function definirMailAdmin_(cleCoAdmin, mail) {
  verrou_(function () {
    const f = feuille_('Admins'), col = TABLES.Admins.indexOf('mail') + 1;
    lire_('Admins').forEach(function (a, i) { if (a.cle === cleCoAdmin) f.getRange(i + 2, col).setValue("'" + mail); });
  });
}

/** Admin ou co-admin : envoie par e-mail, depuis le compte de l'Étincel', un lien d'événement ou d'invitation à l'adresse saisie. */
function adminPartagerLien(cle, mail, lien, message) {
  role_(cle);
  const m = texte_(mail, 120);
  if (!mailValide_(m)) throw new Error('Indique l\'adresse e-mail du destinataire.');
  if (String(lien).indexOf(lienPage_('x=1').split('?')[0]) !== 0) throw new Error('Ce lien ne peut pas être envoyé.');
  limite_('PL_' + cle, 15);
  courrierLien_(m, 'Invitation à une Étincel\'', String(lien).slice(0, 400),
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
  courrierLien_(mail, r.principal ? 'Ton accès admin pour Étincel\'' : 'Accès personnel co-admin pour l\'Étincel\'', lienPage_('admin=' + cle));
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
  courrierLien_(mail, 'Lien personnel pour l\'Étincel\' de ' + ev.nom + (ev.date ? ' du ' + dateFr_(ev.date) : ''), lienPage_('p=' + token));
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
  const res = { event: { id: ev.id, nom: ev.nom, date: ev.date, debut: debut_(ev), fin: fin_(ev), etat: etat, mode: mode },
                moi: { reserve: (moi.reserve || '').split(' ').filter(Boolean), nom: nomAffiche_(moi, orgas), pronoms: moi.pronoms, mail: moi.mail, tel: moi.tel, msg: moi.msg, appli: moi.appli, pause: enPause_(moi), suspendu: moi.pause === '2' },
                autres: [] };
  if (mode === 'collecte') return res;  // jamais de liste d'autres personnes
  const choix = lire_('Choix').filter(function (c) { return c.event === ev.id; });
  const refus = lire_('Refus').filter(function (c) { return c.event === ev.id; });
  lire_('Participants')
    .filter(function (x) { return x.event === ev.id && x.id !== moi.id; })
    .forEach(function (x) {
      const autre = { ref: ref_(x.id), nom: nomAffiche_(x, orgas), litLesSignalements: orgas[x.orga] === 'principal', pronoms: x.pronoms, jePartage: {}, partage: {} };
      // Avant l'ouverture : les choix sont enregistrés mais rien n'est révélé. Après la fin : seuls les noms sont visibles.
      if (etat === 'ouvert' || etat === 'attente') {
        const donne = choix.filter(function (c) { return c.de === moi.id && c.vers === x.id; })[0];
        autre.pause = enPause_(x);
        CANAUX.forEach(function (k) { autre.jePartage[k] = !!donne && donne[k] === '1'; });
        if (etat === 'ouvert') {
          const recu = choix.filter(function (c) { return c.de === x.id && c.vers === moi.id; })[0];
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
      res.autres.push(autre);
    });
  return res;
}

function signaler(token, ref, motif) {
  return verrou_(function () {
    const moi = participant_(token);
    const cible = cible_(moi, ref);
    const ev = evenement_(moi.event);
    if (!texte_(motif, 500)) throw new Error('Peux-tu décrire en quelques mots ce qui s\'est passé ?');
    ajouter_('Signalements', {
      id: jeton_(), date: new Date().toISOString(), event: ev.nom, eventId: ev.id,
      viseEmpreinte: cible.empreinte + ' ' + empreinteNom_(cible.nom),
      par: moi.nom, vise: cible.nom, viseId: cible.id, motif: texte_(motif, 500)
    });
    try {
      const vise = lire_('Signalements').pop().viseEmpreinte;
      const destinataires = [Session.getEffectiveUser().getEmail()].concat(
        lire_('Admins').filter(function (a) { return a.event === ev.id && a.mail && !recoupe_(a.masque, vise); })
          .map(function (a) { return a.mail; }));
      MailApp.sendEmail(destinataires.join(','), 'Étincel\' : nouveau signalement',
        'Un signalement a été déposé pour « ' + ev.nom + ' ». Tu peux le lire sur ta page d\'administration.');
    } catch (e) {
      Logger.log('E-mail non envoyé : ' + e);
    }
    return true;
  });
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
      if (x.id === moi.id) f.getRange(i + 2, TABLES.Participants.indexOf('reserve') + 1).setValue(texte ? "'" + texte : '');
    });
    oublierPartages_(moi.id, texte ? texte.split(' ') : []);  // un contact réservé n'est plus partagé nulle part
    return true;
  });
}

function mettreEnPause(token, oui) {
  return verrou_(function () {
    const moi = participant_(token);
    if (moi.pause === '2') throw new Error('Ta participation est suspendue par l\'équipe d\'organisation.');
    const f = feuilleEvenement_(evenement_(moi.event));
    const n = TABLES.Participants.length;
    if (f.getLastColumn() < n) f.getRange(1, f.getLastColumn() + 1, 1, n - f.getLastColumn()).setValues([TABLES.Participants.slice(f.getLastColumn())]);
    lignes_(f, 'Participants').forEach(function (x, i) {
      if (x.id === moi.id) f.getRange(i + 2, TABLES.Participants.indexOf('pause') + 1).setValue(oui ? "'1" : '');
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
    supprimer_('Choix', function (c) { return c.de === moi.id && c.vers === cible.id; });
    supprimer_('Refus', function (c) { return c.de === moi.id && c.vers === cible.id; });
    const ligne = { event: moi.event, de: moi.id, vers: cible.id };
    CANAUX.forEach(function (k) { ligne[k] = coches[k] && moi[k] && !reserve_(moi, k) ? '1' : ''; });
    if (CANAUX.some(function (k) { return ligne[k]; })) ajouter_('Choix', ligne);
    return true;
  });
}

function seRetirer(token) {
  return verrou_(function () {
    retirer_(participant_(token).id);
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
  const gens = lire_('Participants');
  const admins = lire_('Admins');
  const evenements = lire_('Evenements').filter(function (ev) { return peut_(r, ev.id); }).map(function (ev) {
    const orgas = orgas_(ev.id);
    return {
      id: ev.id, nom: ev.nom, date: ev.date, jours: ev.jours, delai: ev.delai, mention: ev.mention, mode: mode_(ev),
      structure: ev.structure || ev.nom, smail: ev.smail, stel: ev.stel, conservation: ev.conservation,
      debut: debut_(ev), fin: fin_(ev), etat: etat_(ev),
      participants: gens.filter(function (x) { return x.event === ev.id; })
        .map(function (x) {
          const o = { id: x.id, nom: nomAffiche_(x, orgas), pronoms: x.pronoms, suite: x.suite, suspendu: x.pause === '2' };
          if (mode_(ev) === 'collecte') { o.mail = x.mail; o.tel = x.tel; o.msg = x.msg; o.appli = x.appli; o.cree = x.cree; }
          return o;
        }),
      // Son propre profil, si la personne connectée participe aussi.
      monProfil: gens.filter(function (x) { return x.event === ev.id && x.orga === ref_(cle); })
        .map(function (x) { return x.id; })[0] || '',
      invitation: invitation_(ev.id),
      // Demandes reçues par le QR code co-admins, sans la clé de la personne.
      demandes: admins.filter(function (a) { return a.event === ATTENTE + ev.id; })
        .map(function (a) { return { ref: ref_(a.cle), nom: a.nom, mail: a.mail, tel: a.tel }; }),
      // La clé d'un·e co-admin n'est montrée qu'à la personne qui l'a nommé·e (et à l'admin principal·e).
      admins: admins.filter(function (a) { return a.event === ev.id; })
        .map(function (a) { return { nom: a.nom, creer: a.creer === '1', excel: a.excel === '1', mail: r.principal ? a.mail : '', tel: r.principal ? a.tel : '', cle: r.principal || a.par === cle ? a.cle : '', mailOk: mailValide_(a.mail) }; })
    };
  });
  const signalements = lire_('Signalements')
    .filter(function (s) { return !s.classe && voit_(r, s); })
    .map(function (s) {
      s.inscrit = gens.some(function (x) { return x.id === s.viseId; });
      delete s.viseEmpreinte;
      return s;
    });
  const annuaire = r.principal ? admins.filter(function (a) { return a.event.indexOf(ATTENTE) !== 0; }).map(function (a) { return a.nom; })
    .filter(function (n, i, t) { return t.indexOf(n) === i; }) : [];
  const moiMail = r.principal || lire_('Admins').some(function (a) { return a.cle === cle && mailValide_(a.mail); });
  return { version: VERSION, moiMail: moiMail, maj: r.principal ? miseAJour_(ADRESSE_VERSION) : null,
           principal: r.principal, peutCreer: r.principal || !!r.creer, peutExcel: r.principal || !!r.excel, nom: r.nom, evenements: evenements,
           signalements: signalements, annuaire: annuaire };
}

/** Admin principal·e : personnes ayant accepté d'être informées des événements ultérieurs. */
function adminExport(cle, eventId, tous) {
  const ev0 = evenement_(eventId);
  if (mode_(ev0) === 'collecte') {  // tous les contacts recueillis, pour l'équipe de l'événement
    if (!peut_(role_(cle), eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
    return lire_('Participants').filter(function (x) { return x.event === eventId; })
      .map(function (x) { return [x.nom, x.mail, x.tel, x.msg ? x.appli + ' : ' + x.msg : '']; });
  }
  const r = role_(cle);
  if (!r.principal && !(r.excel && peut_(r, eventId))) throw new Error('Cette action est confiée à l\'admin principal·e.');
  if (tous) {  // liste complète des inscrit·es (utile en amont de l'événement), avec l'accord donné ou non pour la suite
    return lire_('Participants').filter(function (x) { return x.event === eventId; })
      .map(function (x) { return [x.nom, x.suite === 'oui' ? 'Oui' : 'Non', x.mail, x.tel]; });
  }
  return lire_('Participants')
    .filter(function (x) { return x.event === eventId && x.suite === 'oui' && (x.mail || x.tel); })
    .map(function (x) { return [x.nom, x.mail, x.tel]; });
}

function adminCreer(cle, nom, date, delai, jours, mention, mode, structure, smail, stel, conservation) {
  const r = role_(cle);
  if (!r.principal && !r.creer) throw new Error('La création d\'événements est confiée à l\'admin principal·e.');
  const collecte = mode === 'collecte';
  if (!texte_(nom, 80) || !(/^\d{4}-\d{2}-\d{2}$/.test(date) || (collecte && !date))) throw new Error('Merci d\'indiquer un nom et une date.');
  const durees = collecte ? { delai: '0', jours: '365' } : durees_(delai, jours);
  const mois = Math.floor(Number(conservation));
  return verrou_(function () {
    ajouter_('Evenements', { id: jeton_().slice(0, 12), nom: texte_(nom, 80), date: collecte ? texte_(date, 10) : date,
      jours: durees.jours, delai: durees.delai, mention: collecte ? 'ephemere' : mention === 'suite' ? 'suite' : 'ephemere', mode: collecte ? 'collecte' : mode === 'lumiere' ? 'lumiere' : 'mystere',
      structure: collecte ? texte_(structure, 80) : '', smail: collecte ? texte_(smail, 120) : '', stel: collecte ? texte_(stel, 30) : '',
      conservation: collecte && mois >= 1 && mois <= 120 ? String(mois) : '',
      feuille: creerFeuilleEvenement_(texte_(nom, 80), date) });
    if (!r.principal) {  // la personne qui crée gère aussitôt son événement
      const moi = lire_('Admins').filter(function (a) { return a.cle === cle && a.event.indexOf(ATTENTE) !== 0; })[0];
      const dernier = lire_('Evenements').slice(-1)[0];
      ajouter_('Admins', { cle: cle, nom: moi.nom, mail: moi.mail, tel: moi.tel, event: dernier.id, masque: moi.masque, creer: '1' });
    }
    return true;
  });
}

/** Admin ou co-admin : délai avant ouverture et durée des prises de contact. */
function adminRenommer(cle, eventId, nom, date) {
  const r = role_(cle);
  if (!peut_(r, eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  const n = texte_(nom, 80);
  const collecte = mode_(evenement_(eventId)) === 'collecte';
  if (!n || !(/^\d{4}-\d{2}-\d{2}$/.test(date) || (collecte && !date))) throw new Error('Merci d\'indiquer un nom et une date.');
  return verrou_(function () {
    const ev = evenement_(eventId);
    if (etat_(ev) === 'clos') throw new Error('Cette Étincel\' est terminée.');
    modifier_('Evenements', eventId, 'nom', n);
    modifier_('Evenements', eventId, 'date', date);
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
      if (a.cle === cleCoAdmin) f.getRange(i + 2, TABLES.Admins.indexOf('creer') + 1).setValue(oui ? "'1" : '');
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
      if (a.cle === cleCoAdmin) f.getRange(i + 2, TABLES.Admins.indexOf('excel') + 1).setValue(oui ? "'1" : '');
    });
    return true;
  });
}
function adminMode(cle, eventId, mode) {
  const r = role_(cle);
  if (!peut_(r, eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  return verrou_(function () {
    if (etat_(evenement_(eventId)) !== 'attente') throw new Error('Le mode ne peut plus changer une fois les prises de contact ouvertes.');
    modifier_('Evenements', eventId, 'mode', mode === 'lumiere' ? 'lumiere' : 'mystere');
    return true;
  });
}
function adminDurees(cle, eventId, delai, jours) {
  const r = role_(cle);
  if (!peut_(r, eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  const durees = durees_(delai, jours);
  return verrou_(function () {
    if (etat_(evenement_(eventId)) === 'clos') throw new Error('Cette Étincel\' est terminée.');
    modifier_('Evenements', eventId, 'delai', durees.delai);
    modifier_('Evenements', eventId, 'jours', durees.jours);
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
  return hache_(PropertiesService.getScriptProperties().getProperty('CLE_ADMIN') + 'invitation' + eventId);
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
    supprimer_('Admins', function (a) { return a.event === eventId && a.cle === cleCoAdmin; });
    return true;
  });
}

function adminSupprimerEvenement(cle, eventId) {
  principal_(cle);
  return verrou_(function () {
    supprimer_('Choix', function (c) { return c.event === eventId; });
    supprimer_('Refus', function (c) { return c.event === eventId; });
    supprimer_('Admins', function (a) { return a.event === eventId || a.event === ATTENTE + eventId; });
    const f = feuilleEvenement_(evenement_(eventId));
    if (f) { classeur_().deleteSheet(f); oublierOnglets_(); }
    supprimer_('Evenements', function (x) { return x.id === eventId; });
    return true;
  });
}

/** Mode collecte : coordonnées de la structure et durée de conservation (en mois, vide = sans limite). */
function adminStructure(cle, eventId, structure, smail, stel, conservation) {
  if (!peut_(role_(cle), eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  const mois = Math.floor(Number(conservation));
  return verrou_(function () {
    modifier_('Evenements', eventId, 'structure', texte_(structure, 80));
    modifier_('Evenements', eventId, 'smail', texte_(smail, 120));
    modifier_('Evenements', eventId, 'stel', texte_(stel, 30));
    modifier_('Evenements', eventId, 'conservation', mois >= 1 && mois <= 120 ? String(mois) : '');
    return true;
  });
}
/** Mode collecte : efface tous les contacts. Le mot SUPPRIMER est exigé aussi côté serveur (double validation). */
function adminToutSupprimer(cle, eventId, confirmation) {
  if (!peut_(role_(cle), eventId)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  if (String(confirmation).trim().toUpperCase() !== 'SUPPRIMER') throw new Error('Écris le mot SUPPRIMER pour confirmer.');
  return verrou_(function () {
    if (mode_(evenement_(eventId)) !== 'collecte') throw new Error('Cette action concerne seulement le mode collecte.');
    supprimer_('Participants', function (x) { return x.event === eventId; });
    return true;
  });
}

/** Le bannissement vaut pour tous les événements. */
function adminRetirer(cle, participantId, bannir) {
  const r = role_(cle);
  return verrou_(function () {
    const cible = participant_(participantId);
    if (!peut_(r, cible.event)) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
    if (!bannir) { retirer_(cible.id); return true; }
    ajouter_('Bannis', cible);
    lire_('Participants').filter(function (x) { return memePersonne_(x, cible); })
      .forEach(function (x) { retirer_(x.id); });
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
      if (x.id === cible.id) f.getRange(i + 2, TABLES.Participants.indexOf('pause') + 1).setValue(oui ? "'2" : '');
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
  const gens = lire_('Participants');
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
    partages: lire_('Choix').filter(function (c) { return c.de === p.id; }).length };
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
    if (lire_('Participants').some(function (x) { return x.event === avant.event && x.id !== avant.id && memePersonne_(x, apres); })) {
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
    supprimer_('Admins', function (a) { return a.cle === cleCoAdmin; });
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
    let texte = cache.get('version');
    if (!texte) {
      texte = UrlFetchApp.fetch(adresse).getContentText();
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
    lire_('Evenements').filter(function (ev) { return etat_(ev) === 'clos'; }).forEach(function (ev) {
      const f = feuilleEvenement_(ev);
      if (!f) return;
      lignes_(f, 'Participants').forEach(function (x, i) {
        // E-mail et téléphone sont gardés seulement avec l'accord pour les événements ultérieurs.
        const aEffacer = x.suite === 'oui' ? ['msg'] : ['mail', 'tel', 'msg'];
        aEffacer.forEach(function (col) {
          f.getRange(i + 2, TABLES.Participants.indexOf(col) + 1).setValue('');
        });
      });
      supprimer_('Choix', function (c) { return c.event === ev.id; });
      supprimer_('Refus', function (c) { return c.event === ev.id; });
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
  });
}
function oublierPartages_(id, canaux) {
  const f = feuille_('Choix');
  lignes_(f, 'Choix').forEach(function (c, i) {
    if (c.de !== id) return;
    canaux.forEach(function (k) { f.getRange(i + 2, TABLES.Choix.indexOf(k) + 1).setValue(''); });
  });
}

/** Qui fait partie de l'équipe d'organisation d'un événement, par identifiant public. */
function orgas_(eventId) {
  const liste = {};
  lire_('Admins').filter(function (a) { return a.event === eventId; })
    .forEach(function (a) { liste[ref_(a.cle)] = 'co'; });
  liste[ref_(PropertiesService.getScriptProperties().getProperty('CLE_ADMIN'))] = 'principal';
  return liste;
}
function nomAffiche_(p, orgas) { return p.nom + (p.orga && orgas[p.orga] ? ' (ORGA)' : ''); }
/** Un·e co-admin qui participe ne doit pas non plus voir un signalement sur son profil. */
function masquer_(cle, profil) {
  const f = feuille_('Admins');
  const trace = profil.empreinte + ' ' + empreinteNom_(profil.nom);
  lignes_(f, 'Admins').forEach(function (a, i) {
    if (a.cle === cle) f.getRange(i + 2, TABLES.Admins.indexOf('masque') + 1).setValue(a.masque + ' ' + trace);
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
  if (entete < TABLES[nom].length) f.getRange(1, entete + 1, 1, TABLES[nom].length - entete).setValues([TABLES[nom].slice(entete)]);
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
  return f.getDataRange().getValues().slice(1).map(function (ligne) {
    const o = {};
    TABLES[nom].forEach(function (col, i) { o[col] = String(ligne[i] === undefined ? '' : ligne[i]); });
    return o;
  });
}
/* Mémoire le temps d'une seule demande, pour les écrans qui ne font que lire :
   ouvrir le tableur est lent, chaque onglet n'est alors lu qu'une fois. */
let MEMO = null;
function lectureSeule_(action) {
  MEMO = {};
  try { return action(); } finally { MEMO = null; }
}
function lire_(nom) {
  if (!MEMO) return lireFeuilles_(nom);
  return MEMO[nom] || (MEMO[nom] = lireFeuilles_(nom));
}
function lireFeuilles_(nom) {
  return feuilles_(nom).reduce(function (tout, f) { return tout.concat(lignes_(f, nom)); }, []);
}
function ajouter_(nom, o) {
  const f = nom === 'Participants' ? feuilleEvenement_(evenement_(o.event)) : feuille_(nom);
  if (!f) throw new Error('La feuille de cet événement a été supprimée.');
  // L'apostrophe force le texte : garde le 0 des téléphones et bloque les formules.
  f.appendRow(TABLES[nom].map(function (col) {
    return o[col] ? (col === 'lien' ? o[col] : "'" + o[col]) : '';
  }));
}
function supprimer_(nom, test) {
  feuilles_(nom).forEach(function (f) {
    const lignes = lignes_(f, nom);
    for (let i = lignes.length - 1; i >= 0; i--) if (test(lignes[i])) f.deleteRow(i + 2);
  });
}
function retirer_(id) {
  supprimer_('Choix', function (c) { return c.de === id || c.vers === id; });
  supprimer_('Refus', function (c) { return c.de === id || c.vers === id; });
  supprimer_('Participants', function (x) { return x.id === id; });
}
function evenement_(id) {
  const ev = lire_('Evenements').filter(function (x) { return x.id === id; })[0];
  if (!ev) throw new Error('Événement introuvable ou supprimé.');
  return ev;
}
function cible_(moi, ref) {
  const x = lire_('Participants').filter(function (p) {
    return p.event === moi.event && p.id !== moi.id && ref_(p.id) === ref;
  })[0];
  if (!x) throw new Error('Profil introuvable.');
  return x;
}
function participant_(id) {
  const p = lire_('Participants').filter(function (x) { return x.id === id; })[0];
  if (!p) throw new Error('Profil introuvable ou supprimé.');
  return p;
}
function plus_(date, n) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + Number(n || 0));
  return d.toISOString().slice(0, 10);
}
function debut_(ev) { return mode_(ev) === 'collecte' ? '' : plus_(ev.date, ev.delai); }
function fin_(ev) { return mode_(ev) === 'collecte' ? '' : plus_(debut_(ev), ev.jours); }
/** 'attente' (inscriptions seules), 'ouvert' (prises de contact) ou 'clos'. */
function etat_(ev) {
  if (mode_(ev) === 'collecte') return 'ouvert';  // toujours ouvert, sans date de fin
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
function modifier_(nom, id, colonne, valeur) {
  const i = lire_(nom).map(function (x) { return x.id; }).indexOf(id);
  if (i < 0) throw new Error('Ligne introuvable.');
  feuille_(nom).getRange(i + 2, TABLES[nom].indexOf(colonne) + 1).setValue(valeur ? "'" + valeur : '');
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
  const bonne = PropertiesService.getScriptProperties().getProperty('CLE_ADMIN');
  if (bonne && cle === bonne) return { principal: true, nom: '', events: [] };
  const toutes = lire_('Admins').filter(function (a) { return a.cle === cle; });
  const lignes = toutes.filter(function (a) { return a.event.indexOf(ATTENTE) !== 0; });
  if (cle && !lignes.length && toutes.length) throw new Error('Ta demande attend encore la validation d\'un·e admin.');
  if (!cle || !lignes.length) throw new Error('Cet accès est réservé à l\'équipe d\'organisation.');
  return { principal: false, creer: lignes.some(function (a) { return a.creer === '1'; }), excel: lignes.some(function (a) { return a.excel === '1'; }), nom: lignes[0].nom, masque: lignes.map(function (a) { return a.masque; }).join(' '), events: lignes.map(function (a) { return a.event; }) };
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
  try { return action(); } finally { v.releaseLock(); }
}
