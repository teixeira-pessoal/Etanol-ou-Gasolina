/* Service worker: o app abre sem internet. Os dados não passam por aqui. */
const VERSAO = 'v2';
const CACHE = 'etanol-ou-gasolina-' + VERSAO;
const ARQUIVOS = [
  './', './index.html', './css/styles.css',
  './js/calc.js', './js/storage.js', './js/sync.js', './js/app.js',
  './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // planilha: sempre pela rede, nunca do cache
  if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('googleusercontent.com')) return;

  const mesmaOrigem = url.origin === self.location.origin;
  const fonte = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  // só os arquivos do próprio app (e as fontes) passam pelo cache
  const base = new URL('./', self.location.href).pathname;
  const doApp = mesmaOrigem && ARQUIVOS.some((a) => new URL(a, self.location.href).pathname === url.pathname || url.pathname === base);
  if (!doApp && !fonte) return;

  // cache primeiro, atualizando em segundo plano
  ev.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(req, { ignoreSearch: mesmaOrigem }).then((salvo) => {
        const rede = fetch(req).then((resp) => {
          if (resp && (resp.ok || resp.type === 'opaque')) cache.put(req, resp.clone());
          return resp;
        }).catch(() => salvo);
        return salvo || rede;
      })
    )
  );
});
