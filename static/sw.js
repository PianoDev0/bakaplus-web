const SHELL_CACHE = 'studentplus-shell-v1';
const ASSET_CACHE = 'studentplus-assets-v1';

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k !== SHELL_CACHE && k !== ASSET_CACHE)
                        .map((k) => caches.delete(k))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/__qero_proxy/')) return;

    if (url.pathname.startsWith('/_app/immutable/') || url.pathname.startsWith('/fonts/')) {
        event.respondWith(
            caches.open(ASSET_CACHE).then(async (cache) => {
                const cached = await cache.match(req);
                if (cached) return cached;
                const res = await fetch(req);
                if (res && res.ok) {
                    cache.put(req, res.clone());
                }
                return res;
            })
        );
        return;
    }

    if (req.mode === 'navigate') {
        const cachePath = url.pathname === '/dashboard' || url.pathname === '/' ? url.pathname : null;
        if (!cachePath) return;

        event.respondWith(
            caches.open(SHELL_CACHE).then(async (cache) => {
                try {
                    const res = await fetch(req);
                    if (res && res.ok) {
                        cache.put(cachePath, res.clone());
                    }
                    return res;
                } catch {
                    const exact = await cache.match(cachePath);
                    if (exact) return exact;
                    const fallback = await cache.match('/dashboard') || (await cache.match('/'));
                    if (fallback) return fallback;
                    throw new Error('offline');
                }
            })
        );
    }
});
