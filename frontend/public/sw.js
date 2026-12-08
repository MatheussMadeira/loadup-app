/*
 * Service worker do Loadup.
 *
 * I21: o app abre offline.
 * - Navegação (HTML): rede primeiro; sem rede, a última cópia daquela rota.
 * - /_next/static, ícones, splash e manifest: cache primeiro (nomes com hash).
 * - Na instalação, as rotas principais e os chunks que elas usam já ficam
 *   guardados.
 *
 * CSP com nonce: o HTML só vale com o cabeçalho que veio junto com ele (o
 * nonce dos <script> está nos dois). Por isso a navegação é guardada como a
 * Response inteira, corpo e cabeçalhos numa entrada só da Cache API, e
 * servida exatamente como foi guardada. Nunca se monta uma Response com HTML
 * de um lugar e cabeçalhos de outro.
 *
 * Atualização: o app registra /sw.js?v=<versão do build>, então cada deploy
 * instala um worker novo. Ele espera (waiting) até o usuário tocar em
 * "Atualizar", que manda SKIP_WAITING; o app recarrega no controllerchange.
 */

const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PAGES_CACHE_PREFIX = 'loadup-pages-';
const PAGES_CACHE = `${PAGES_CACHE_PREFIX}${VERSION}`;
// Os ícones da fase R têm os mesmos nomes dos antigos: o cache estático
// troca de versão para não servir a marca velha (o anterior é apagado no
// activate).
const STATIC_CACHE_PREFIX = 'loadup-static';
const STATIC_CACHE = `${STATIC_CACHE_PREFIX}-r1`;
const PRECACHE_ROUTES = [
  '/',
  '/login',
  '/home',
  '/train',
  '/progress',
  '/history',
  '/friends',
  '/queue',
  '/profile',
  '/training-plan',
  // Fluxo do treino sem rede: a conclusão e o modo programa também abrem
  // do cache quando a navegação cai para HTML (Next sem o RSC da rota).
  '/program',
  '/session/completed',
];
const NAVIGATION_TIMEOUT_MS = 5000;
const MAX_STATIC_ENTRIES = 400;

const NOTIFICATION_ICON = '/icons/icon-192.png';
const REST_TAG = 'rest-timer';
/** Com o app em foco, a notificação silenciosa some depois disso. */
const FOREGROUND_CLOSE_MS = 4000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ cache */

/** Chave da navegação: só o caminho (a query não muda o HTML do app). */
function pageKey(url) {
  const u = new URL(url, self.location.origin);
  return new Request(u.origin + u.pathname);
}

function isCacheable(response) {
  return (
    response &&
    response.status === 200 &&
    response.type === 'basic' &&
    !response.redirected
  );
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/splash/') ||
    url.pathname === '/manifest.webmanifest'
  );
}

/** URLs de /_next/static citadas no HTML (scripts, CSS, fontes). */
function assetsInHtml(html) {
  const found = new Set();
  const re = /(?:src|href)="(\/_next\/static\/[^"?#]+)"/g;
  let m;
  while ((m = re.exec(html))) found.add(m[1]);
  return [...found];
}

async function trimStatic(cache) {
  const keys = await cache.keys();
  const excess = keys.length - MAX_STATIC_ENTRIES;
  for (let i = 0; i < excess; i++) await cache.delete(keys[i]);
}

const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Loadup — offline</title></head>
<body style="font-family:system-ui,sans-serif;background:#0A0A0B;color:#F4F4F1;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;text-align:center;padding:24px">
<div><h1 style="font-size:22px;font-style:italic;text-transform:uppercase">Você está offline</h1>
<p style="color:#A6A6A0">Esta tela ainda não foi aberta neste aparelho. Volte para o início ou tente de novo quando a conexão voltar.</p>
<p><a href="/home" style="color:#D4FF3A;display:inline-block;min-height:44px;line-height:44px;font-weight:600">Ir para o início</a></p></div>
</body></html>`;

function offlineResponse() {
  return new Response(OFFLINE_HTML, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function handleNavigation(request) {
  const cache = await caches.open(PAGES_CACHE);
  const key = pageKey(request.url);
  // Sem RequestInit: o Chrome recusa fetch(request, init) quando o request é
  // de navegação. O timeout é uma corrida; se a rede responder depois, a
  // cópia guardada é atualizada mesmo assim.
  const network = fetch(request).then(async (response) => {
    if (isCacheable(response)) {
      // A entrada inteira é trocada de uma vez: corpo e cabeçalhos novos.
      await cache.put(key, response.clone());
    }
    return response;
  });
  try {
    return await Promise.race([
      network,
      wait(NAVIGATION_TIMEOUT_MS).then(() => {
        throw new Error('timeout');
      }),
    ]);
  } catch {
    const cached = await cache.match(key, { ignoreVary: true });
    if (cached) {
      network.catch(() => {});
      // Devolvida como foi guardada: o CSP do cabeçalho é o do mesmo HTML.
      return cached;
    }
    try {
      return await network;
    } catch {
      return offlineResponse();
    }
  }
}

async function handleStatic(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      await cache.put(request, response.clone());
      await trimStatic(cache);
    }
    return response;
  } catch {
    return Response.error();
  }
}

async function precache() {
  const pages = await caches.open(PAGES_CACHE);
  const statics = await caches.open(STATIC_CACHE);
  const assets = new Set();

  await Promise.allSettled(
    PRECACHE_ROUTES.map(async (route) => {
      const response = await fetch(route, { cache: 'no-store', credentials: 'same-origin' });
      if (!isCacheable(response)) return;
      const html = await response.clone().text();
      await pages.put(pageKey(route), response);
      assetsInHtml(html).forEach((a) => assets.add(a));
    }),
  );

  await Promise.allSettled(
    [...assets].map(async (asset) => {
      if (await statics.match(asset)) return;
      const response = await fetch(asset);
      if (isCacheable(response)) await statics.put(asset, response);
    }),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    precache().then(() => {
      // Primeira instalação (nenhum worker ativo): assume logo. Numa
      // atualização, espera o usuário tocar em "Atualizar".
      if (!self.registration.active) return self.skipWaiting();
      return undefined;
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (n) =>
                (n.startsWith(PAGES_CACHE_PREFIX) && n !== PAGES_CACHE) ||
                (n.startsWith(STATIC_CACHE_PREFIX) && n !== STATIC_CACHE),
            )
            .map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith(handleStatic(request));
  }
  // O resto (API, RSC, /api/share) segue direto para a rede.
});

/* ------------------------------------------------------------------- push */

/**
 * I10: todo push vira uma notificação visível. No iOS, push sem notificação
 * conta como violação e, depois de algumas, o Safari revoga a subscription
 * sem erro nenhum. Com o app em foco (o som do app já avisou), ela sai
 * silenciosa e é fechada em seguida.
 */
async function handlePush(data) {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const focused = clients.some((c) => c.focused);

  await self.registration.showNotification(data.title, {
    body: data.body,
    icon: NOTIFICATION_ICON,
    badge: NOTIFICATION_ICON,
    tag: REST_TAG,
    renotify: !focused,
    silent: focused,
  });

  if (focused) {
    await wait(FOREGROUND_CLOSE_MS);
    const shown = await self.registration.getNotifications({ tag: REST_TAG });
    shown.forEach((n) => n.close());
  }
}

self.addEventListener('push', (event) => {
  let data = null;
  try {
    data = event.data?.json() ?? null;
  } catch {
    data = null;
  }
  event.waitUntil(
    handlePush(
      data && data.title
        ? data
        : { title: 'Descanso encerrado!', body: 'Hora de voltar ao treino 💪' },
    ),
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  const oldSubscription = event.oldSubscription;
  if (!oldSubscription) return;

  event.waitUntil(
    self.registration.pushManager
      .subscribe(oldSubscription.options)
      .catch(() => {}),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        const existing = clients.find((c) => 'focus' in c);
        if (existing) return existing.focus();
        return self.clients.openWindow('/');
      }),
  );
});
