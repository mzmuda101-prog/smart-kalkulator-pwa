/* ============================================================
   [EN] Service Worker — offline cache for Smart Kalkulator
   Caching strategy: Stale-While-Revalidate (instant z cache + odświeżenie w tle)
   Wersja: JEDNO źródło prawdy w version.js (APP_VERSION).
   ============================================================ */
var SW_FINGERPRINT = 'v1.09.91'; // [EN] auto-synced — triggers SW reinstall on bump
importScripts('version.js'); // ustawia self.APP_VERSION (np. 'v36')
const CACHE_NAME = 'matm0-calc-' + (self.APP_VERSION || 'v0');
/* [EN] Cache modeli (model-store.js) żyje poza wersją apki — activate i purge go nie ruszają.
   MODELS_CACHE/isModelsCache są w version.js. Zmiana modelu albo wersji onnxruntime-web wymaga
   podbicia MODELS_CACHE; starsze matm0-models-* activate wtedy skasuje (nie są już bieżące). */
function isStaleCache(name, current) {
    return name !== current && !isModelsCache(name);
}
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './manifest.json',
    './version.js',
    './assets/img/icon-pwa-192.png',
    './assets/img/icon-pwa-512.png',
    './assets/img/logo-mateusz-transparent.png',
    './assets/img/logo-mateusz-transparent-pod-loading.png',
    './assets/img/logo-refresh.png',
    './assets/fonts/np-markers.woff',
    './sw.js',
    './js/theme-init.js',
    './js/cache-bust.js',
    './js/vendor/decimal.js',
    './js/nf-engine.js',
    './js/nf-bridge.js',
    './js/text-flow.js',
    './js/formula-flow.js',
    './js/result-flow.js',
    './js/result-carry.js',
    './js/money-decimal.js',
    './js/math-fns.js',
    './js/numeric-eval.js',
    './js/graph-engine.js',
    './js/calc-layout-tune.js',
    './js/cursor-hint.js',
    './js/data-tables.js',
    './js/format-pl.js',
    './js/pl-fold.js',
    './js/chem-elements.js',
    './js/chem-parse.js',
    './js/chem-balance.js',
    './js/chem-ox.js',
    './js/chem-redox.js',
    './js/smart-parser.js',
    './js/color-calc.js',
    './js/online-live.js',
    './js/smart-quantity.js',
    './js/quantity-algebra.js',
    './js/synonyms.js',
    './js/math-ast.js',
    './js/math-steps.js',
    './js/math-calculus.js',
    './js/math-limits.js',
    './js/hint-rules.js',
    './js/model-store.js',
    './js/formula-ocr.js',
    './js/formula-ocr-worker.js',
    './js/formula-image.js',
    './js/wasm/formula-image.wasm',
    './js/scanner-view.js',
    './js/scanner-auto.js',
    './js/latex-to-expr.js',
    './js/formula-model.js',
    './js/formula-tree.js',
    './js/expr-to-latex.js',
    './js/step-formulas.js',
    './js/step-focus.js',
    './js/handbook.js',
    './js/step-why.js',
    './js/concepts.js',
    './js/solution-model.js',
    './js/math-complex.js',
    './js/math-matrix.js',
    './js/math-series.js',
    './js/math-ode.js',
    './js/solution-legacy.js',
    './js/solution-enrich.js',
    './js/solve-tree.js',
    './js/solve-methods.js',
    './js/solve-factor.js',
    './js/methods-limits.js',
    './js/chem-steps.js',
    './js/steps-view.js',
    './js/scroll-fade.js',
    './js/formula-keys.js',
    './js/scanner.js',
    './vendor/pdfjs/pdf.min.mjs',
    './vendor/pdfjs/pdf.worker.min.mjs',
    './vendor/mathlive/mathlive-ssr.min.mjs',
    './vendor/mathlive/mathlive-static.css',
    './vendor/mathlive/fonts/KaTeX_AMS-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Caligraphic-Bold.woff2',
    './vendor/mathlive/fonts/KaTeX_Caligraphic-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Fraktur-Bold.woff2',
    './vendor/mathlive/fonts/KaTeX_Fraktur-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Main-Bold.woff2',
    './vendor/mathlive/fonts/KaTeX_Main-BoldItalic.woff2',
    './vendor/mathlive/fonts/KaTeX_Main-Italic.woff2',
    './vendor/mathlive/fonts/KaTeX_Main-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Math-BoldItalic.woff2',
    './vendor/mathlive/fonts/KaTeX_Math-Italic.woff2',
    './vendor/mathlive/fonts/KaTeX_SansSerif-Bold.woff2',
    './vendor/mathlive/fonts/KaTeX_SansSerif-Italic.woff2',
    './vendor/mathlive/fonts/KaTeX_SansSerif-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Script-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Size1-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Size2-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Size3-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Size4-Regular.woff2',
    './vendor/mathlive/fonts/KaTeX_Typewriter-Regular.woff2',
    './js/pdfjs-polyfills.js',
    './js/pdfjs-worker.mjs',
    './js/notepad-format.js',
    './js/notepad-engine.js',
    './js/notepad-worker.js',
    './command-definitions.js',
    './js/warsztat.js',
    './js/graph-ui.js',
    './js/notepad-ui.js',
    './js/calc-display-fit.js',
    './app.js',
    './styles.css'
];

/* [EN] Install — pre-cache assetów. NIE robimy skipWaiting() automatycznie:
   nowa wersja czeka (stan „waiting"), a strona pyta usera banerem „Odśwież".
   Pierwsza instalacja (brak aktywnego SW) aktywuje się sama. */
self.addEventListener('install', function(/** @type {ExtendableEvent} */ event) {
    console.log('[SW] Install', CACHE_NAME);
    event.waitUntil(
        caches.open(CACHE_NAME).then(function(cache) {
            return cache.addAll(ASSETS_TO_CACHE);
        })
    );
});

/* [EN] Activate event — clean old caches */
self.addEventListener('activate', function(/** @type {ExtendableEvent} */ event) {
    console.log('[SW] Activate');
    event.waitUntil(
        caches.keys().then(function(cacheNames) {
            return Promise.all(
                cacheNames.map(function(name) {
                    if (isStaleCache(name, CACHE_NAME)) {
                        console.log('[SW] Deleting old cache:', name);
                        return caches.delete(name);
                    }
                })
            );
        }).then(function() {
            /* [EN] Take control of all clients immediately */
            return self.clients.claim();
        }).then(function() {
            /* [EN] Notify all clients that a new SW is active so they can refresh */
            return self.clients.matchAll().then(function(clients) {
                clients.forEach(function(client) {
                    client.postMessage({ action: 'sw-updated' });
                });
            });
        })
    );
});

/* [EN] Stale-While-Revalidate: oddaj z cache OD RAZU (jeśli jest), a w tle
   dociągnij świeżą wersję do cache na następne wejście. Offline → cache.
   Klucze w precache są bez ?v=... (np. ./app.js), a index.html ładuje je z ?v=APP_VERSION —
   dlatego w wersjonowanym CACHE_NAME dopuszczamy fallback { ignoreSearch: true }.
   Przy wymuszonym ?_bust= najpierw sieć, a cache dopiero w razie błędu (offline). */
function staleWhileRevalidate(request, navigateFallback) {
    var forceNetwork = request.url.indexOf('_bust=') !== -1;
    return caches.open(CACHE_NAME).then(function(cache) {
        function matchCached() {
            return cache.match(request).then(function(exact) {
                if (exact) return exact;
                return cache.match(request, { ignoreSearch: true }).then(function(loose) {
                    if (loose) return loose;
                    return navigateFallback ? cache.match('./index.html') : undefined;
                });
            });
        }
        function fetchAndUpdate() {
            return fetch(request).then(function(response) {
                if (response && response.status === 200 &&
                    (response.type === 'basic' || response.type === 'cors')) {
                    cache.put(request, response.clone());
                }
                return response;
            });
        }
        if (forceNetwork) {
            return fetchAndUpdate().catch(function() {
                return matchCached().then(function(hit) { return hit || Response.error(); });
            });
        }
        return matchCached().then(function(cached) {
            var network = fetchAndUpdate().catch(function() {
                return cached || Response.error();
            });
            return cached || network;
        });
    });
}

self.addEventListener('fetch', function(/** @type {FetchEvent} */ event) {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

    /* [EN] Cross-origin (np. kursy NBP/Frankfurter, pogoda/trasy) i lokalne /api/ — czysta sieć, bez cache SW.
       Offline odrzuci, a strona obsłuży to sama (fallback w localStorage). */
    if (url.origin !== self.location.origin || url.pathname.indexOf('/api/') === 0) {
        event.respondWith(fetch(event.request));
        return;
    }

    /* [EN] Model i silnik OCR: tylko cache modeli (wypełnia go model-store.js), potem sieć;
       nigdy do cache apki — 15 MB wasm nie ma trafiać tam przy każdym wejściu. */
    if (url.pathname.indexOf('/models/') !== -1 || url.pathname.indexOf('/vendor/onnxruntime-web/') !== -1) {
        event.respondWith(
            caches.open(MODELS_CACHE).then(function(c) { return c.match(event.request); })
                .then(function(hit) { return hit || fetch(event.request); })
        );
        return;
    }

    /* [EN] Nawigacja (powłoka HTML) — SWR z fallbackiem do index.html. */
    if (event.request.mode === 'navigate') {
        event.respondWith(staleWhileRevalidate(event.request, true));
        return;
    }

    /* [EN] Assety same-origin — SWR. */
    event.respondWith(staleWhileRevalidate(event.request, false));
});

/* [EN] Message listener — allows page to trigger skipWaiting + cache purge */
self.addEventListener('message', function(/** @type {ExtendableMessageEvent} */ event) {
    if (event.data && event.data.action === 'skip-waiting') {
        console.log('[SW] Received skip-waiting — activating now');
        self.skipWaiting();
    }
    if (event.data && event.data.action === 'purge-caches') {
        console.log('[SW] Purging app caches (model zostaje)');
        event.waitUntil(
            caches.keys().then(function(names) {
                return Promise.all(names.map(function(name) {
                    if (isModelsCache(name)) return;
                    console.log('[SW] Deleting cache:', name);
                    return caches.delete(name);
                }));
            }).then(function() {
                return self.skipWaiting();
            })
        );
    }
});
