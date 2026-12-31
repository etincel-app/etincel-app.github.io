/* Étincel' : option « Photos » (chargée seulement si options.json contient {"photos": true}).
   Ce fichier ne modifie rien tant qu'il n'est pas chargé : sans lui, l'appli est identique à avant. */
(function () {
  'use strict';
  const MAX = 45000;                // taille maximale d'une image (texte base64) : une cellule du Sheet
  const mem = {};                   // photos déjà reçues, gardées en mémoire (jamais redemandées)
  const attente = {};               // demandes en cours (un seul téléchargement même si plusieurs endroits l'affichent)
  const ICO = {
    galerie: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.500" cy="8.500" r="1.500"/><path d="M21 15l-5-5L5 21"/>',
    photo: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    masquer: '<path d="M17.940 17.940A10.070 10.070 0 0 1 12 20c-7 0-11-8-11-8a18.450 18.450 0 0 1 5.060-5.940M9.900 4.240A9.120 9.120 0 0 1 12 4c7 0 11 8 11 8a18.500 18.500 0 0 1-2.160 3.190M14.120 14.120a3 3 0 1 1-4.240-4.240"/><path d="M1 1l22 22"/>',
    voir: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    profil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'
  };
  const CSS = '.ph-rond{flex:none;box-sizing:border-box;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;' +
    'background:var(--bt) center/cover no-repeat;color:#fff;font-weight:700;border:1px solid var(--bord);transition:width .15s,height .15s;position:relative}' +
    '.ph-rond.clic{cursor:pointer}.ph-rond.flou{background:radial-gradient(circle at 35% 30%,var(--pale2),var(--bord2));color:var(--discret)}' +
    '.ph-rond.flou svg{filter:blur(2.500px);opacity:.8}.ph-rond.gris{background:#d9d4cf;color:#8a8480}.ph-rond.logo{background-color:#fff}' +
    '.ph-rond.vide{background:var(--pale);color:var(--bt);border:1.500px dashed var(--bord2)}' +
    '.ph-rond.sel{outline:3px solid var(--bt);outline-offset:2px}' +
    '.ph-rond.susp::before{content:"";position:absolute;inset:0;z-index:2;border-radius:inherit;pointer-events:none;background:linear-gradient(#fff,#fff) 36% 50%/9% 42% no-repeat,linear-gradient(#fff,#fff) 64% 50%/9% 42% no-repeat,rgba(40,30,25,.42)}' +
    '.ph-rond.filigrane::after{content:"MASQUÉE";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:2;background:rgba(40,30,25,.5);color:#fff;font:800 .4em/1 sans-serif;letter-spacing:.02em;transform:rotate(-28deg);text-shadow:0 0 2px #000,0 0 5px rgba(0,0,0,.8);pointer-events:none}' +
    '.ph-oeil{position:absolute;right:-1px;bottom:-1px;width:40%;height:40%;border-radius:50%;background:#fff;color:#8a8480;display:flex;align-items:center;justify-content:center;border:1px solid var(--bord)}' +
    '.ph-cadre{position:relative;width:240px;height:240px;margin:8px auto;background:#222;border-radius:12px;overflow:hidden;touch-action:none;cursor:grab}' +
    '.ph-cadre img{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;user-select:none;-webkit-user-drag:none;pointer-events:none}' +
    '.ph-masque{position:absolute;inset:15px;border-radius:50%;box-shadow:0 0 0 400px rgba(0,0,0,.55);border:2px solid #fff;pointer-events:none}' +
    '.ph-src{display:flex;gap:18px;align-items:flex-start;margin:8px 0}.ph-src div{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:12px;color:var(--discret)}' +
    '.ph-src .rond{margin:0}.ph-ligne{display:flex;align-items:center;gap:10px;flex:1;min-width:0}.ph-zoom{width:100%;margin:4px 0}';
  const iconeSvg = (d, t) => '<svg viewBox="0 0 24 24" width="' + t + '" height="' + t + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  let pret = false;
  function init() {
    if (pret) return; pret = true;
    Object.assign(ICONES, ICO);
    const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
  }
  const srv = (f, a) => new Promise((ok, ko) => google.script.run.withSuccessHandler(ok).withFailureHandler(ko)[f](...a));
  /* ---------- Photos des autres gardées sur le téléphone ----------
     Clé = personne + version de l'image : une photo changée ou supprimée a une autre version, l'ancienne n'est plus jamais demandée.
     La photo n'est lue ici que si le serveur vient de dire qu'elle est visible pour moi (l'indicateur de version vient de lui).
     Plafonnée (nombre, taille, 7 jours) pour ne pas encombrer le téléphone. */
  const PHC = 'etincel_phc', PHC_N = 60, PHC_SIGNES = 900000, PHC_DUREE = 7 * 864e5;
  let phc = null, phcMinuteur = 0;
  function phcCharger() {
    if (phc) return phc;
    const l = lsLire(PHC), maintenant = Date.now();
    phc = Array.isArray(l) ? l.filter(x => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string' && maintenant - x[2] < PHC_DUREE) : [];
    return phc;
  }
  function memLire(k) {
    if (mem[k] !== undefined) return mem[k];
    if (!/^[pa]:/.test(k)) return undefined;
    const x = phcCharger().find(y => y[0] === k);
    if (!x) return undefined;
    mem[k] = x[1];
    return x[1];
  }
  function memEcrire(k, d) {
    mem[k] = d;
    if (!/^[pa]:/.test(k) || !d || typeof d !== 'string') return;
    const l = phcCharger();
    if (l.some(y => y[0] === k)) return;
    l.push([k, d, Date.now()]);
    let total = l.reduce((t, y) => t + y[1].length, 0);
    while (l.length > PHC_N || total > PHC_SIGNES) total -= l.shift()[1].length;
    clearTimeout(phcMinuteur); phcMinuteur = setTimeout(() => lsEcrire(PHC, l), 800);
  }
  /** Une demande à la fois par clé : plusieurs affichages de la même image ne la téléchargent qu'une fois. */
  function unique(cle, faire) {
    const deja = memLire(cle);
    if (deja !== undefined) return Promise.resolve(deja);
    if (attente[cle]) return attente[cle];
    return (attente[cle] = faire().then(d => { memEcrire(cle, d); delete attente[cle]; return d; }, e => { delete attente[cle]; throw e; }));
  }
  const lsLire = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const lsEcrire = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* plein : sans importance */ } };

  /* ---------- Ronds ---------- */
  function initiale(nom) { return (String(nom || '?').trim().charAt(0) || '?').toUpperCase(); }
  /** Un rond : photo nette, « faux flou » (une photo existe mais n'est pas encore chargée), initiale colorée, ou rond neutre (masquée). */
  function rondPh(parent, o) {
    init();
    const t = o.taille || 48;
    const r = document.createElement('div');
    r.className = 'ph-rond';
    r.style.width = r.style.height = t + 'px';
    r.style.fontSize = Math.round(t * .42) + 'px';
    r.setAttribute('role', 'img'); r.setAttribute('aria-label', o.alt || o.nom || 'Photo');
    const etat = e => {
      r.classList.remove('flou', 'gris', 'vide', 'logo');
      r.style.backgroundImage = ''; r.textContent = '';
      if (e === 'flou') { r.classList.add('flou'); r.innerHTML = iconeSvg(ICO.profil, Math.round(t * .55)); }
      else if (e === 'gris') { r.classList.add('gris'); r.innerHTML = iconeSvg(ICO.profil, Math.round(t * .55)); }
      else if (e === 'vide') { r.classList.add('vide'); r.innerHTML = iconeSvg(ICO.galerie, Math.round(t * .45)); }
      else if (e === 'initiale') r.textContent = initiale(o.nom);
      else { r.style.backgroundImage = 'url("' + e + '")'; if (o.logo) r.classList.add('logo'); }
    };
    etat(o.etat || 'initiale');
    if (o.avant) parent.insertBefore(r, o.avant); else parent.insertBefore(r, parent.firstChild);
    r.etat = etat;
    return r;
  }
  /** Photos reçues en un seul lot (une demande pour toute la liste) : chaque rond en attente se remplit à l'arrivée. */
  const enAttente = {}, lotEnCours = {};
  function lot(fonction, args, versions, cle, ids) {
    const manque = ids.filter(id => memLire(cle(id)) === undefined && !lotEnCours[cle(id)]);
    if (!manque.length) return;
    manque.forEach(id => { lotEnCours[cle(id)] = 1; });
    srv(fonction, args(manque)).then(m => {
      manque.forEach(id => {
        const k = cle(id); delete lotEnCours[k];
        if (m && m[id]) { memEcrire(k, m[id]); (enAttente[k] || []).forEach(r => r.montrer(m[id])); delete enAttente[k]; }
      });
    }, () => manque.forEach(id => { delete lotEnCours[cle(id)]; }));
  }
  function lotParticipants(token, d) {
    if (!d.photos || !d.photos.part) return;
    const v = {}; d.autres.forEach(a => { if (a.ph) v[a.ref] = a.ph; });
    lot('photosListe', m => [token, m], v, ref => 'p:' + token + ':' + ref + ':' + v[ref], Object.keys(v));
  }
  function lotAdmin(ev) {
    const v = {}; ev.participants.forEach(p => { if (p.ph) v[p.id] = p.ph; });
    lot('adminPhotos', m => [P.admin, ev.id, m], v, id => 'a:' + ev.id + ':' + id + ':' + v[id], Object.keys(v));
  }
  /** Rond d'une personne dans la liste : sa photo arrive toute seule (floutée jusque-là) ; un appui l'agrandit ou la réduit. */
  function rondListe(parent, o) {
    const etat0 = o.phm ? 'gris' : o.ph ? 'flou' : 'initiale';
    const r = rondPh(parent, {nom: o.nom, etat: etat0, alt: o.phm ? 'Photo masquée' : o.nom});
    if (etat0 !== 'flou') return r;
    r.classList.add('clic');
    const cle = 'p:' + o.acces + ':' + o.ref + ':' + o.ph;
    let grand = false, charge = false;
    const taille = g => { const t = g ? 190 : 48; r.style.width = r.style.height = t + 'px'; };
    const montrer = d => { charge = true; r.etat(d); };
    if (memLire(cle)) montrer(mem[cle]); else { (enAttente[cle] = enAttente[cle] || []).push(r); r.montrer = montrer; }
    r.onclick = () => {
      if (!charge) {  // le lot n'est pas encore arrivé : on demande cette photo seule
        r.style.opacity = '.6';
        unique(cle, () => srv('photo', [o.acces, o.ref])).then(d => {
          r.style.opacity = '';
          if (!d) { r.etat('initiale'); r.classList.remove('clic'); return; }
          montrer(d); grand = true; taille(true);
        }, () => { r.style.opacity = ''; });
        return;
      }
      grand = !grand; taille(grand);
    };
    return r;
  }

  /* ---------- Logo de l'événement : téléchargé une seule fois, partagé par tous les affichages ---------- */
  function logo(acces, eventId, v, cb) {
    const k = 'l:' + eventId;
    if (!v) { delete mem[k]; lsEcrire('etincel_logo_' + eventId, null); return; }
    if (mem[k] && mem[k].v === v) return cb(mem[k].d);
    const c = lsLire('etincel_logo_' + eventId);
    if (c && c.v === v) { mem[k] = c; return cb(c.d); }
    unique(k + ':' + v, () => srv('logoEvenement', [acces, eventId])).then(d => {
      if (!d) return;
      mem[k] = {v, d}; lsEcrire('etincel_logo_' + eventId, {v, d}); cb(d);
    }, () => {});
  }
  function rondLogo(parent, acces, eventId, photos, taille, avant) {
    const r = rondPh(parent, {etat: 'vide', taille: taille || 48, logo: true, alt: 'Logo de l\'événement', avant});
    if (photos && photos.logoV) { r.etat('initiale'); r.textContent = ''; r.style.backgroundColor = '#fff'; logo(acces, eventId, photos.logoV, d => r.etat(d)); }
    return r;
  }
  /** À chaque lecture du profil : retient quel lien correspond à quel événement, et charge le logo une fois. */
  function noter(token, d) {
    if (!d || !d.event) return;
    const m = lsLire('etincel_ph_ev') || {};
    if (m[token] !== d.event.id) { m[token] = d.event.id; lsEcrire('etincel_ph_ev', m); }
    lotParticipants(token, d);
    const p = d.photos;
    if (p && p.logo && p.logoV) logo(token, d.event.id, p.logoV, () => {}); else logo(token, d.event.id, '', () => {});
  }
  /** Pour le PDF du QR code : le logo de l'événement (déjà en mémoire si possible), ou rien. */
  function logoPdf(acces, ev) {
    return new Promise(ok => {
      if (!ev.photos || !ev.photos.logo || !ev.photos.logoV) return ok('');
      setTimeout(() => ok(''), 4000);
      logo(acces, ev.id, ev.photos.logoV, ok);
    });
  }
  /** Dans « Mes Étincel' » : le logo déjà en mémoire, sans rien télécharger. */
  function logoEntree(parent, token, avant) {
    const m = lsLire('etincel_ph_ev') || {}, c = m[token] && lsLire('etincel_logo_' + m[token]);
    if (!c) return null;
    return rondPh(parent, {etat: c.d, taille: 40, logo: true, alt: 'Logo de l\'événement', avant});
  }
  function enteteAvecLogo(h, acces, eventId, photos, ouvrable) {
    if (!photos || !photos.logo) return null;
    init();
    if (!photos.logoV && !ouvrable) return null;
    h.style.display = 'flex'; h.style.alignItems = 'center'; h.style.gap = '10px';
    return rondLogo(h, acces, eventId, photos, 44);
  }

  /* ---------- Recadrage rond (glisser, zoom) et compression ---------- */
  function recadreur(parent, fichier, auPret) {
    const S = 240, D = 210, a = (S - D) / 2, b = a + D;
    const cadre = document.createElement('div'); cadre.className = 'ph-cadre';
    const img = document.createElement('img'); cadre.appendChild(img);
    const m = document.createElement('div'); m.className = 'ph-masque'; cadre.appendChild(m);
    const url = URL.createObjectURL(fichier);
    let iw, ih, base, z = 1, x = 0, y = 0, filtre = 'couleur';
    const sc = () => base * z;
    const borne = () => {
      const s = sc();
      x = Math.min(a, Math.max(b - iw * s, x)); y = Math.min(a, Math.max(b - ih * s, y));
      img.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
    };
    const zoomer = (nz, cx, cy) => {  // le point sous (cx, cy) reste en place
      nz = Math.min(4, Math.max(1, nz));
      const s0 = sc(), px = (cx - x) / s0, py = (cy - y) / s0;
      z = nz; const s1 = sc(); x = cx - px * s1; y = cy - py * s1; borne();
      if (curseur) curseur.value = Math.round(z * 100);
    };
    let curseur = null;
    const pts = new Map(); let d0 = 0, z0 = 1;
    cadre.onpointerdown = e => { cadre.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [p, q] = [...pts.values()]; d0 = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; z0 = z; } };
    cadre.onpointermove = e => {
      if (!pts.has(e.pointerId)) return;
      const av = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { x += e.clientX - av[0]; y += e.clientY - av[1]; borne(); }
      else if (pts.size === 2) { const [p, q] = [...pts.values()]; zoomer(z0 * Math.hypot(p[0] - q[0], p[1] - q[1]) / d0, S / 2, S / 2); }
    };
    cadre.onpointerup = cadre.onpointercancel = e => pts.delete(e.pointerId);
    cadre.addEventListener('wheel', e => { e.preventDefault(); zoomer(z * (e.deltaY < 0 ? 1.08 : .93), S / 2, S / 2); }, {passive: false});
    img.onerror = () => { URL.revokeObjectURL(url); cadre.remove(); toast('Ce format d\'image n\'est pas pris en charge. Essaie une photo JPEG ou PNG.', true); };
    img.onload = () => {
      iw = img.naturalWidth; ih = img.naturalHeight; base = Math.max(D / iw, D / ih); z = 1;
      x = (S - iw * base) / 2; y = (S - ih * base) / 2; borne();
      curseur = el('input', '', parent, {type: 'range', min: 100, max: 400, value: 100, className: 'ph-zoom'});
      curseur.setAttribute('aria-label', 'Zoom');
      curseur.oninput = () => zoomer(curseur.value / 100, S / 2, S / 2);
      auPret();
    };
    img.src = url;
    parent.appendChild(cadre);
    return {
      cadre, filtrer: k => { filtre = k; img.style.filter = k === 'nb' ? 'grayscale(1)' : k === 'sepia' ? 'sepia(1)' : ''; },
      retirer: () => { cadre.remove(); if (curseur) curseur.remove(); URL.revokeObjectURL(url); },
      /** Image finale : carrée, la plus petite qui tient dans MAX (JPEG ; PNG si la transparence compte). */
      resultat: png => {
        const s = sc(), sx = (a - x) / s, sy = (a - y) / s, sw = D / s;
        const dessin = n => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); } g.drawImage(img, sx, sy, sw, sw, 0, 0, n, n);
          if (filtre !== 'couleur') {  // à la main : « ctx.filter » n'existe pas sur Safari
            const im = g.getImageData(0, 0, n, n), q = im.data;
            for (let i = 0; i < q.length; i += 4) {
              const r = q[i], v = q[i + 1], bl = q[i + 2];
              if (filtre === 'nb') { q[i] = q[i + 1] = q[i + 2] = .299 * r + .587 * v + .114 * bl; }
              else { q[i] = Math.min(255, .393 * r + .769 * v + .189 * bl); q[i + 1] = Math.min(255, .349 * r + .686 * v + .168 * bl); q[i + 2] = Math.min(255, .272 * r + .534 * v + .131 * bl); }
            }
            g.putImageData(im, 0, 0);
          }
          return c; };
        if (png) for (const n of [256, 192, 128, 96, 64]) { const d = dessin(n).toDataURL('image/png'); if (d.length <= MAX) return d; }
        for (const n of [256, 224, 192, 160, 128, 96]) for (const q of [.7, .6, .5, .4]) { const d = dessin(n).toDataURL('image/jpeg', q); if (d.length <= MAX) return d; }
        return '';
      }
    };
  }

  /** Choix de l'image + recadrage + (visibilité) + corbeille, ✕ et ✓. Tout se déplie sur place. */
  /** Démo seulement : mention « OPTION » à la fin du libellé du logo (fonction payante, ouverte dans la démo). */
  function etiqLogo(code, parent) {
    if (code === 'logo' && typeof REGL !== 'undefined' && REGL && REGL.demo) el('span', 'OPTION', parent, {className: 'optdemo', title: 'Fonction payante, ouverte dans la démo'});
  }
  function editeur(z, o) {
    init();
    const tt = el('b', o.titre, z);
    if (/^Logo ou photo/.test(o.titre)) etiqLogo('logo', tt);
    const src = el('div', '', z, {className: 'ph-src'});
    let rec = null, vu = o.visib;
    const entree = capture => { const i = el('input', '', z, {type: 'file', accept: 'image/*', hidden: true}); if (capture) i.setAttribute('capture', 'user'); i.onchange = () => { if (i.files[0]) choisir(i.files[0]); i.remove(); }; return i; };
    [['galerie', 'Galerie', false], ['photo', 'Appareil photo', true]].forEach(([ic, lib, cap]) => {
      const w = el('div', '', src);
      rond(ic, lib, w, () => entree(cap).click());
      w.append(lib);
    });
    const zoneRec = el('div', '', z);
    let filtreCourant = 'couleur';
    const zFiltre = el('div', '', z, {hidden: true, style: 'display:none;gap:6px;margin:6px 0;flex-wrap:wrap'});  // mêmes filtres pour toutes les photos et tous les logos
    if (zFiltre) [['couleur', 'Couleur'], ['nb', 'Noir et blanc'], ['sepia', 'Sépia']].forEach(([k, lib]) => {
      const b = bouton(lib, zFiltre, () => { filtreCourant = k; [...zFiltre.children].forEach(c => c.classList.toggle('ouvert', c === b)); if (rec) rec.filtrer(k); }, k === 'couleur' ? 'ouvert' : '');
      b.style.margin = '0'; b.style.fontSize = '13px';
    });
    const choisir = f => {
      if (rec) rec.retirer(); zoneRec.textContent = '';
      if (zFiltre) { zFiltre.hidden = false; zFiltre.style.display = 'flex'; }
      rec = recadreur(zoneRec, f, () => { if (rec) rec.filtrer(filtreCourant); el('p', 'Fais glisser l\'image, pince ou utilise le curseur pour zoomer.', zoneRec, {className: 'discret', style: 'font-size:13px;margin:2px 0'}); });
    };
    let puces = null;
    if (vu !== undefined) {
      el('div', 'Qui voit ma photo ?', z, {className: 'sous'});
      puces = el('div', '', z, {className: 'tailles', style: 'display:flex;flex-wrap:wrap;gap:6px;margin:4px 0'});
      [['tous', 'Tout le monde'], ['reciproque', 'Étincelle réciproque'], ['admins', 'Admins']].forEach(([k, lib]) => {
        const p = bouton(lib, puces, () => { vu = k; [...puces.children].forEach(c => c.classList.toggle('ouvert', c === p)); }, vu === k ? 'ouvert' : '');
        p.style.margin = '0'; p.style.fontSize = '13px';
      });
      el('p', 'Les admins de l\'événement voient toujours les photos. « Étincelle réciproque » : seulement les personnes avec qui tu as un partage réciproque.', z, {className: 'discret', style: 'font-size:13px;margin:2px 0'});
    }
    const bas = el('div', '', z, {style: 'display:flex;align-items:center;justify-content:space-between;margin-top:10px'});
    const g = el('div', '', bas);
    if (o.existe) { const c = rond('poubelle', o.supprimer, g, () => demander(bas, o.questionSupp, 'Définitif, impossible à annuler.', o.surSupprimer)); c.style.margin = '0'; }
    const dr = el('div', '', bas, {style: 'display:flex;gap:8px'});
    const non = rond('croix', 'Annuler', dr, () => o.fermer()); non.style.margin = '0';
    const oui = rond('coche', 'Enregistrer', dr, () => {
      if (rec && rec.cadre.isConnected) {
        const d = rec.resultat(o.png);
        if (!d) { toast('Image trop lourde : essaie une autre photo.', true); return; }
        oui.disabled = true; o.surEnregistrer(d, vu);
      } else if (o.surVisib && vu !== o.visib) { oui.disabled = true; o.surVisib(vu); }
      else toast('Rien n\'a changé.');
    }); oui.style.margin = '0';
  }

  /* ---------- « Ma photo » (participant·e) ---------- */
  function maPhoto(parent, d, token, dansCarte) {  // dansCarte : la photo est la première ligne de la carte « Mon profil »
    if (!d.photos || !d.photos.part || d.event.etat === 'clos') return;
    init();
    const carte = dansCarte ? parent : el('div', '', parent, {className: 'carte'});
    const ligne = el('div', '', carte, {style: 'display:flex;align-items:center;gap:10px' + (dansCarte ? ';margin-bottom:12px' : '')});
    const a = d.moi.ph;
    const boite = el('div', '', ligne, {style: 'position:relative;flex:none;line-height:0'});  // porte la petite corbeille, en bas à droite du rond
    const r = rondPh(boite, {nom: d.moi.nom, etat: a ? 'flou' : 'initiale', alt: 'Ma photo'});
    r.classList.add('clic'); if (a && a.m) r.classList.add('filigrane');
    const t = el('div', '', ligne, {style: 'flex:1;min-width:0'});
    if (!dansCarte) { const n = el('b', d.moi.nom + ' ', t); el('span', '(MOI)', n, {style: 'color:#000'}); }
    el('div', a ? (dansCarte ? 'Changer ma photo de profil' : 'Ma photo de profil') : 'Ajouter ma photo de profil', t, {className: dansCarte ? '' : 'discret', style: 'font-size:' + (dansCarte ? '15px;font-weight:600' : '13px')});
    if (a && a.m) el('div', 'Masquée par l\'admin', t, {className: 'discret', style: 'font-size:12px;font-style:italic'});
    const cle = 'm:' + token;
    if (a) unique(cle, () => srv('maPhoto', [token])).then(x => { if (x) r.etat(x); }, () => {});
    const zone = el('div', '', carte, {hidden: true});
    const fermer = () => { zone.hidden = true; zone.textContent = ''; zone.className = ''; r.classList.remove('sel'); };
    if (a) {  // corbeille sur la photo : la question tient sur une ligne, ✕ et ✓ en dessous
      const corb = el('button', '', boite, {type: 'button', title: 'Supprimer ma photo'});
      corb.setAttribute('aria-label', 'Supprimer ma photo');
      corb.style.cssText = 'position:absolute;right:-4px;bottom:-4px;width:26px;height:26px;min-width:0;padding:0;margin:0;border-radius:50%;background:#fff;border:1.5px solid #e9b8b8;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,.2);cursor:pointer';
      corb.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#b91c1c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>';
      const conf = el('div', '', carte, {className: 'deplie demande', hidden: true});
      el('b', 'Supprimer ma photo ?', conf, {style: 'display:block;white-space:nowrap'});
      const bc = el('div', '', conf, {className: 'actions', style: 'justify-content:flex-end;margin:8px 0 0'});
      rond('croix', 'Annuler', bc, () => { conf.hidden = true; });
      const oui = rond('coche', 'Confirmer', bc, () => { oui.disabled = true; appel('supprimerPhoto', [token], () => { delete mem[cle]; toast('Photo supprimée.'); profil(token); }); });
      corb.onclick = e => { e.stopPropagation(); fermer(); conf.hidden = !conf.hidden; };
    }
    const ouvrir = () => {
      if (!zone.hidden) return fermer();
      zone.hidden = false; zone.className = 'deplie'; r.classList.add('sel');
      editeur(zone, {
        titre: 'Ma photo de profil', existe: !!a, visib: a ? a.v : 'tous', png: false, fermer,
        supprimer: 'Supprimer ma photo', questionSupp: 'Supprimer ma photo ?',
        surSupprimer: () => appel('supprimerPhoto', [token], () => { delete mem[cle]; toast('Photo supprimée.'); profil(token); }),
        surEnregistrer: (img, v) => appel('enregistrerPhoto', [token, img, v], () => { delete mem[cle]; toast('Photo enregistrée.'); profil(token); }),
        surVisib: v => appel('photoVisibilite', [token, v], () => { toast('Visibilité enregistrée.'); profil(token, false, null, d2 => { if (d2.moi.ph) d2.moi.ph.v = v; }); })
      });
    };
    r.onclick = ouvrir; t.style.cursor = 'pointer'; t.onclick = ouvrir;
  }

  /* ---------- Admin : sa propre photo (« Mon accès admin ») et ronds de la liste des co-admins ---------- */
  function maPhotoAdmin(parent, a, nom) {
    init();
    const carte = el('div', '', parent, {className: 'carte'});
    const ligne = el('div', '', carte, {style: 'display:flex;align-items:center;gap:10px'});
    const r = rondPh(ligne, {nom: nom || '?', etat: a ? 'flou' : 'initiale', alt: 'Ma photo'});
    r.classList.add('clic');
    const t = el('div', '', ligne, {style: 'flex:1;min-width:0'});
    el('b', a ? 'Ma photo de profil' : 'Ajouter ma photo de profil', t);
    el('div', 'Reprise quand je participe (ORGA) et affichée dans la liste des co-admins.', t, {className: 'discret', style: 'font-size:13px'});
    const cle = 'ma:' + P.admin + (a ? a.v : '');
    if (a) unique(cle, () => srv('adminMaPhoto', [P.admin])).then(x => { if (x) r.etat(x); }, () => {});
    const zone = el('div', '', carte, {hidden: true});
    const fermer = () => { zone.hidden = true; zone.textContent = ''; zone.className = ''; r.classList.remove('sel'); };
    const ouvrir = () => {
      if (!zone.hidden) return fermer();
      zone.hidden = false; zone.className = 'deplie'; r.classList.add('sel');
      editeur(zone, {
        titre: 'Ma photo de profil', existe: !!a, visib: a ? a.visib : 'tous', png: false, fermer,
        supprimer: 'Supprimer ma photo', questionSupp: 'Supprimer ma photo ?',
        surSupprimer: () => appel('adminSupprimerPhoto', [P.admin], () => { toast('Photo supprimée.'); admin(); }),
        surEnregistrer: (img, v) => appel('adminEnregistrerPhoto', [P.admin, img, v], () => { toast('Photo enregistrée.'); admin(); }),
        surVisib: v => appel('adminPhotoVisib', [P.admin, v], () => { toast('Visibilité enregistrée.'); admin(); })
      });
    };
    r.onclick = ouvrir; t.style.cursor = 'pointer'; t.onclick = ouvrir;
  }
  function rondCoAdmin(parent, nom, ref, v) {
    init();
    const r = rondPh(parent, {nom, etat: v ? 'flou' : 'initiale', taille: 36});
    if (v) unique('ca:' + ref + v, () => srv('adminPhotosAdmins', [P.admin, [ref]]).then(m => m[ref] || '')).then(x => { if (x) r.etat(x); }, () => {});
    return r;
  }

  /* ---------- Admin : ronds des participant·es et masquage ---------- */
  function rondAdmin(haut, nomP, l, o) {
    init();
    const w = document.createElement('div'); w.className = 'ph-ligne'; w.style.flex = '0 1 auto';  // largeur du contenu : les pastilles suivent le nom sans le recouvrir
    haut.insertBefore(w, nomP); w.appendChild(nomP);
    const p = o.p;
    lotAdmin(o.ev);
    const r = rondPh(w, {nom: p.nom, etat: p.phm ? 'gris' : p.ph ? 'flou' : 'initiale', alt: p.phm ? 'Photo masquée' : p.nom, avant: nomP});
    if (p.suspendu) r.classList.add('susp');
    if (p.phm) { r.classList.add('filigrane'); const oe = document.createElement('span'); oe.className = 'ph-oeil'; oe.innerHTML = iconeSvg(ICO.masquer, 12); r.appendChild(oe); }
    if (!p.ph) return;
    r.classList.add('clic');
    const cle = 'a:' + o.ev.id + ':' + p.id + ':' + p.ph;
    let charge = false;
    const montrer = d => { charge = true; r.etat(d); };
    if (memLire(cle)) montrer(mem[cle]); else { (enAttente[cle] = enAttente[cle] || []).push(r); r.montrer = montrer; }
    const zone = el('div', '', l, {hidden: true});
    const fermer = () => { zone.hidden = true; zone.textContent = ''; zone.className = ''; r.classList.remove('sel'); libererExclusif(fermer); };
    r.onclick = () => {
      if (!zone.hidden) return fermer();
      exclusif(fermer);  // comme les boutons de droite : une seule fiche ouverte à la fois
      zone.hidden = false; zone.className = 'deplie'; r.classList.add('sel'); zone.textContent = 'Un instant…';
      unique(cle, () => srv('adminPhoto', [P.admin, o.ev.id, p.id])).then(x => {
        if (zone.hidden) return;
        zone.textContent = '';
        const g = rondPh(zone, {nom: p.nom, etat: x || 'initiale', taille: 190, alt: 'Photo de ' + p.nom, avant: null});
        g.style.margin = '4px auto'; zone.appendChild(g); if (p.phm) g.classList.add('filigrane');
        el('div', p.phm ? 'Photo masquée : les autres participant·es ne reçoivent rien.' : 'Visible selon le choix de ' + p.nom + '.', zone, {className: 'discret', style: 'text-align:center'});
        const bas = el('div', '', zone, {className: 'actions'});
        rond('croix', 'Fermer', bas, fermer);
        if (!o.moi) {
          const titre = (p.phm ? 'Rétablir la photo de ' : 'Masquer la photo de ') + p.nom;
          const bm = rond(p.phm ? 'voir' : 'masquer', titre, bas, () => demander(bas, titre + ' ?',
            p.phm ? p.nom + ' sera de nouveau visible selon son choix.' : 'Les autres participant·es ne la verront plus. ' + p.nom + ' la voit toujours, avec la mention « Masquée par l\'admin ». Une nouvelle photo lève le masquage.',
            () => appel('adminMasquerPhoto', [P.admin, p.id, !p.phm], () => { toast(p.phm ? 'Photo rétablie.' : 'Photo masquée.'); (window.adminPersonnes || admin)(); })));
          bm.setAttribute('aria-label', titre);
        }
      }, () => { zone.textContent = 'Photo indisponible.'; });
    };
  }

  /* ---------- Admin : logo de l'événement, réglages, création ---------- */
  function logoAdmin(tete, carte, ev) {
    if (!ev.photos || !ev.photos.logo || ev.etat === 'clos') { if (ev.photos && ev.photos.logo) rondLogo(tete, P.admin, ev.id, ev.photos, 44); return; }
    init();
    tete.style.alignItems = 'center';
    const r = rondLogo(tete, P.admin, ev.id, ev.photos, 48);
    r.classList.add('clic');
    const zone = document.createElement('div'); zone.hidden = true;
    tete.after(zone);
    const fermer = () => { zone.hidden = true; zone.textContent = ''; zone.className = ''; r.classList.remove('sel'); };
    r.onclick = e => {
      e.stopPropagation();
      if (!zone.hidden) return fermer();
      zone.hidden = false; zone.className = 'deplie'; r.classList.add('sel');
      editeur(zone, {
        titre: 'Logo ou photo de l\'événement', existe: !!ev.photos.logoV, png: true, fermer,
        supprimer: 'Supprimer le logo', questionSupp: 'Supprimer le logo ?',
        surSupprimer: () => appel('adminLogo', [P.admin, ev.id, ''], () => { toast('Logo supprimé.'); admin(); }),
        surEnregistrer: img => appel('adminLogo', [P.admin, ev.id, img], () => { toast('Logo enregistré.'); admin(); })
      });
    };
  }
  function reglages(parent, data, ev, quoi) {
    if (!ev.photos || ev.etat === 'clos') return;
    init();
    const c = el('div', '', parent, {className: quoi ? 'sous-bloc' : 'carte'});
    if (!quoi) el('div', 'Photos', c, {className: 'sous', style: 'margin-top:0'});
    const choix = (lib, valeur, applique, aide, code) => {
      const lb = el('div', lib, c, {style: 'margin-top:8px'});
      etiqLogo(code, lb);
      const g = el('div', '', c, {className: 'tailles', style: 'display:flex;gap:6px;margin:4px 0'});
      const zv = el('div', '', c, {className: 'deplie', hidden: true});  // message si l'option n'est pas dans le profil
      [[true, 'Avec'], [false, 'Sans']].forEach(([v, t]) => { const b = bouton(t, g, () => {
        if (v && code && !optionOK(code)) { zv.hidden = !zv.hidden; if (!zv.hidden) messageOptions([code], zv); return; }
        if (v !== valeur) applique(v);
      }, v === valeur ? 'ouvert' : ''); b.style.margin = '0'; b.style.fontSize = '13px'; });
      if (aide && valeur) el('p', aide, c, {className: 'discret', style: 'font-size:13px;margin:2px 0'});
    };
    const coll = ev.mode === 'collecte';
    const nbPhotos = ev.participants.filter(p => p.ph).length;
    const enreg = (part, logo, apres) => appel('adminPhotoOptions', [P.admin, ev.id, part, logo], () => { if (apres) apres(); admin(); });
    if (!coll && quoi !== 'logo') choix('Photos de profil des participant·es', ev.photos.part, v => {
      if (!v && nbPhotos) demander(c, 'Désactiver les photos de profil ?', 'Les ' + nbPhotos + ' photo(s) déjà reçue(s) seront effacées, sans retour possible.', () => enreg(false, ev.photos.logo));
      else enreg(v, ev.photos.logo);
    }, undefined, 'photos');
    if (quoi !== 'part') choix(coll ? 'Logo de la structure' : 'Photo ou logo de l\'événement', ev.photos.logo, v => enreg(ev.photos.part, v), 'Touche le rond à côté du titre de l\'événement pour choisir l\'image.', 'logo');
    if (!coll && quoi !== 'logo') el('p', 'Sans photos, aucune place n\'est réservée dans l\'affichage.', c, {className: 'discret', style: 'font-size:13px;margin:6px 0 0'});
  }
  function creation(f) {
    init();
    const c = el('div', '', f);
    el('div', 'Photos', c, {className: 'sous'});
    const code = {part: 'photos', logo: 'logo'};
    const val = {part: optionOK('photos'), logo: optionOK('logo')};
    const groupes = {};
    [['part', 'Photos de profil des participant·es'], ['logo', 'Photo ou logo de l\'événement']].forEach(([k, lib]) => {
      const gr = groupes[k] = el('div', '', c);
      etiqLogo(code[k], el('div', lib, gr, {style: 'margin-top:6px'}));
      const g = el('div', '', gr, {className: 'tailles', style: 'display:flex;gap:6px;margin:4px 0'});
      const zv = el('div', '', gr, {className: 'deplie', hidden: true});
      const bs = [[true, 'Avec'], [false, 'Sans']].map(([v, t]) => { const b = bouton(t, g, () => { if (v && !optionOK(code[k])) { zv.hidden = !zv.hidden; if (!zv.hidden) messageOptions([code[k]], zv); return; } val[k] = v; bs.forEach(([bb, vv]) => bb.classList.toggle('ouvert', vv === v)); }, v === val[k] ? 'ouvert' : ''); b.style.margin = '0'; b.style.fontSize = '13px'; return [b, v]; });
    });
    return {el: c, valeurs: () => [val.part, val.logo], collecte: oui => { groupes.part.hidden = oui; }};
  }

  window.PH = {
    on: true, rondListe, noter, logoEntree, logoPdf, titre: enteteAvecLogo, maPhoto, maPhotoAdmin, rondCoAdmin, rondAdmin, logoAdmin, reglages, creation
  };
})();
