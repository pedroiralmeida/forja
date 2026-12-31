// Service worker da Forja: guarda a app em cache para funcionar sem internet.
// Quando mudares algum ficheiro, sobe a VERSION para os dispositivos receberem a versão nova.
const VERSION = 'forja-v1.55.4';
// Letras e ícones: não mudam de versão para versão. Têm uma cache à parte, para não se descarregarem outra vez em cada
// atualização (eram metade do que se descarregava). Se trocares o conteúdo de algum destes ficheiros, sobe o número.
const FIXED = 'forja-fixos-1';
const KEEP = 'forja-ficheiros'; // vídeos dos treinos já vistos (ver store.js): a versão da app não lhes mexe

// Todos os ficheiros da app têm de estar numa destas duas listas; se faltar algum, a app deixa de abrir sem internet
const CODE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/app.css",
  "./js/chart-live.js",
  "./js/charts.js",
  "./js/data.js",
  "./js/db.js",
  "./js/engine.js",
  "./js/main.js",
  "./js/meals.js",
  "./js/plates.js",
  "./js/protein.js",
  "./js/store.js",
  "./js/story.js",
  "./js/ui.js",
  "./js/util.js",
  "./js/view-body.js",
  "./js/view-more.js",
  "./js/view-progress.js",
  "./js/view-stock.js",
  "./js/view-today.js",
  "./js/view-workout.js"
];
const FILES = [
  "./fonts/barlow-condensed-latin-500-normal.woff2",
  "./fonts/barlow-condensed-latin-600-normal.woff2",
  "./fonts/barlow-condensed-latin-700-normal.woff2",
  "./fonts/barlow-latin-400-normal.woff2",
  "./fonts/barlow-latin-500-normal.woff2",
  "./fonts/barlow-latin-600-normal.woff2",
  "./fonts/barlow-latin-700-normal.woff2",
  "./icons/apple-touch-icon.png",
  "./icons/emoji/saluting-face.svg",
  "./icons/emoji/trophy.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

// cache: 'reload' obriga a ir buscar cada ficheiro ao servidor. Sem isto, o browser podia
// reaproveitar ficheiros antigos da sua cache HTTP (o GitHub Pages guarda-os 10 minutos)
// e a versão nova ficava com código velho.
const fresh = (u) => new Request(u, { cache: 'reload' });

async function saveFixed() {
  const cache = await caches.open(FIXED);
  await Promise.all(FILES.map(async (u) => {
    if (await cache.match(u)) return;
    const old = await caches.match(u); // na primeira vez, aproveita os que a versão anterior da app já tinha guardado
    await (old ? cache.put(u, old) : cache.add(fresh(u)));
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.all([caches.open(VERSION).then((c) => c.addAll(CODE.map(fresh))), saveFixed()]));
  // Diz de antemão ao browser que estes ficheiros estão na cache: assim vai lá buscá-los diretamente, sem ter primeiro de
  // acordar este service worker. Só o Chrome sabe fazer isto; nos outros, tudo passa pelo "fetch" mais abaixo.
  try {
    const rule = (list, cacheName) => ({
      condition: { or: list.map((u) => ({ urlPattern: new URLPattern({ pathname: new URL(u, self.location).pathname, search: '' }) })) },
      source: { cacheName },
    });
    event.addRoutes?.([rule(CODE, VERSION), rule(FILES, FIXED)])?.catch?.((e) => console.warn(e));
  } catch (e) { console.warn(e); }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![VERSION, FIXED, KEEP].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // GitHub API e afins: sempre rede
  if (url.pathname.includes('/claude/') || url.searchParams.has('rede')) return; // dados enviados pelo Claude e reparação: sempre da rede
  event.respondWith(req.mode === 'navigate' ? page(req) : file(event));
});

async function page(req) {
  return (await caches.match('./index.html', { cacheName: VERSION })) || fetch(req);
}

async function find(req, opts) {
  return (await caches.match(req, { ...opts, cacheName: VERSION })) || caches.match(req, { ...opts, cacheName: FIXED });
}

async function file(event) {
  const req = event.request;
  // Primeiro o endereço exato. Ignorar o que vem depois do "?" obriga a percorrer a cache toda, por isso só a seguir
  const hit = (await find(req)) || (await find(req, { ignoreSearch: true }));
  if (hit) return hit;
  const res = await fetch(req, { cache: 'no-cache' });
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    event.waitUntil(caches.open(VERSION).then((c) => c.put(req, copy)));
  }
  return res;
}

// Tocar na notificação do fim do descanso volta à app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./');
    })
  );
});
