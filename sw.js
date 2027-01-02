const V = 'etincel-v507';
const STATIQUES = ['./', 'index.html', 'manifest.json', 'icone-192.png', 'icone-512.png', 'icone-ronde-192.png', 'favicon.ico', 'favicon-64.png', 'icone-apple-180.png', 'polices/caveat-600.woff2', 'logo-chargement.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(STATIQUES))); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(noms => Promise.all(noms.filter(n => n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || /script\.google\.com|googleusercontent\.com/.test(u.hostname)) return;  // les données ne sont jamais mises en cache
  const page = u.origin === location.origin && /(\/|\.html|\.pdf|\.gs|version\.json|options\.json|photos\.js|messages\.json|config\.js|Fonctionnement[^/]*\.png)$/.test(u.pathname);
  e.respondWith(page
    // La page et sa configuration : toujours la dernière version, la copie sert si le réseau manque.
    ? fetch(r).then(rep => { const c = rep.clone(); caches.open(V).then(k => k.put(r, c)); return rep; }).catch(() => caches.match(r))
    // Icônes, polices et modules (QR, PDF, Excel) : copie locale d'abord, pour un démarrage plus rapide.
    : caches.match(r).then(c => c || fetch(r).then(rep => { if (rep.ok || rep.type === 'opaque') { const k2 = rep.clone(); caches.open(V).then(k => k.put(r, k2)); } return rep; })));
});
