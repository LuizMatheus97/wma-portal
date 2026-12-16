const CACHE_NAME = 'wma-system-v8';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './js/firebase.js',
  './js/data.js',
  './js/utils.js',
  './js/timesheet.js',
  './js/app.js'
];

// Instalação: salva os arquivos base em cache
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Ativação: limpa caches antigos quando você atualizar a versão
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            return caches.delete(cache);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Interceptação de requisições: busca na rede primeiro (ideal para Supabase)
self.addEventListener('fetch', (event) => {
  // Não faz cache de requisições de API (Supabase)
  if (event.request.url.includes('supabase.co')) {
    return;
  }

  event.request.respondWith(
    fetch(event.request)
      .then((response) => {
        // Atualiza o cache com a versão mais nova do GitHub
        if (event.request.method === 'GET' && response.status === 200) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        // Se estiver sem internet na obra, abre o visual básico do cache
        return caches.match(event.request);
      })
  );
});
