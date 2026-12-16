// Aktualizacja apki (activate), purge-caches w SW i purgeAppCaches w apce nie kasują cache modelu OCR.
// Uruchom: node test/sw-cache-keep.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
let fail = 0;
const ok = (n, c) => { if (!c) { fail++; console.log('  ✗', n); } };
const sorted = (a) => JSON.stringify(a.slice().sort());

/** sw.js w piaskownicy: prawdziwe version.js przez importScripts, udawane Cache Storage. */
function loadSw(names) {
  const listeners = {}, deleted = [];
  const ctx = {
    console: { log() {} }, Promise, URL,
    caches: { keys: async () => names.slice(), delete: async (n) => { deleted.push(n); return true; } },
    clients: { claim: async () => {}, matchAll: async () => [] },
    location: { origin: 'https://x' },
    addEventListener: (t, fn) => { listeners[t] = fn; },
    skipWaiting: async () => {},
  };
  ctx.self = ctx;
  ctx.importScripts = (f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const fire = async (type, ev) => { let p; listeners[type]({ ...ev, waitUntil: (x) => { p = x; } }); await p; };
  return { ctx, deleted, fire };
}

(async () => {
  const { ctx, deleted, fire } = loadSw([]);
  const cur = vm.runInContext('CACHE_NAME', ctx);
  const names = [cur, 'matm0-calc-v0', 'matm0-models-v1', 'matm0-models-v0', 'inne'];
  const isStaleCache = vm.runInContext('isStaleCache', ctx);
  ok('MODELS_CACHE z version.js', ctx.MODELS_CACHE === 'matm0-models-v1');
  ok('stara wersja apki jest kasowana', isStaleCache('matm0-calc-v1', 'matm0-calc-v2'));
  ok('bieżąca zostaje', !isStaleCache('matm0-calc-v2', 'matm0-calc-v2'));
  ok('cache modeli zostaje', !isStaleCache('matm0-models-v1', 'matm0-calc-v2'));
  ok('starszy cache modeli (po podbiciu nazwy) jest kasowany', isStaleCache('matm0-models-v0', 'matm0-calc-v2'));
  ok('obcy cache jest kasowany', isStaleCache('inne', 'matm0-calc-v2'));

  const a = loadSw(names);
  await a.fire('activate', {});
  ok('activate: kasuje stare, zostawia bieżący i model', sorted(a.deleted) === sorted(['matm0-calc-v0', 'matm0-models-v0', 'inne']));

  const p = loadSw(names);
  await p.fire('message', { data: { action: 'purge-caches' } });
  ok('purge-caches w SW: zostaje tylko model', sorted(p.deleted) === sorted(names.filter((n) => n !== 'matm0-models-v1')));

  // staleWhileRevalidate: dopasowanie z ?v=... do wpisu bez query (offline po aktualizacji) oraz ?_bust= najpierw sieć
  {
    const store = new Map([
      ['https://x/app.js', { status: 200, type: 'basic', body: 'cached-app', clone() { return this; } }],
      ['https://x/index.html', { status: 200, type: 'basic', body: 'cached-index', clone() { return this; } }],
    ]);
    const cacheObj = {
      match: async (req, opt) => {
        const u = typeof req === 'string' ? new URL(req, 'https://x/').href : req.url;
        if (store.has(u)) return store.get(u);
        if (opt && opt.ignoreSearch) {
          const clean = u.split('?')[0];
          if (store.has(clean)) return store.get(clean);
        }
        return undefined;
      },
      put: async (req, res) => { store.set(typeof req === 'string' ? req : req.url, res); },
    };
    const ctx2 = {
      console: { log() {} }, Promise, URL,
      Response: { error: () => ({ status: 0, type: 'error' }) },
      fetch: async () => { throw new Error('offline'); },
      caches: { open: async () => cacheObj, keys: async () => [], delete: async () => true },
      clients: { claim: async () => {}, matchAll: async () => [] },
      location: { origin: 'https://x' },
      addEventListener: () => {},
      skipWaiting: async () => {},
    };
    ctx2.self = ctx2;
    ctx2.importScripts = (f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx2);
    vm.createContext(ctx2);
    vm.runInContext(src, ctx2);
    const swr = vm.runInContext('staleWhileRevalidate', ctx2);
    const rOffline = await swr({ url: 'https://x/app.js?v=v1.07.83' }, false);
    ok('SWR offline: app.js?v=... trafia w ./app.js przez ignoreSearch', rOffline && rOffline.body === 'cached-app');
    const rNav = await swr({ url: 'https://x/?_sw=12345' }, true);
    ok('SWR offline: nawigacja /?_sw=... wraca do index.html', rNav && rNav.body === 'cached-index');
    const rBust = await swr({ url: 'https://x/app.js?v=v1.07.83&_bust=999' }, false);
    ok('SWR ?_bust= offline: nie zwraca undefined, ratuje się cache', rBust && rBust.body === 'cached-app');
    // Online z ?_bust= zwraca świeżą odpowiedź sieciową
    ctx2.fetch = async () => ({ status: 200, type: 'basic', body: 'fresh-net', clone() { return this; } });
    const rFresh = await swr({ url: 'https://x/app.js?v=v1.07.83&_bust=999' }, false);
    ok('SWR ?_bust= online: zwraca świeżą odpowiedź sieciową', rFresh && rFresh.body === 'fresh-net');
  }

  // precache MathLive + fonty KaTeX (.woff2) — tryb offline rysuje wzory od 1. uruchomienia
  {
    const assets = vm.runInContext('ASSETS_TO_CACHE', ctx);
    ok('ASSETS_TO_CACHE zawiera mathlive-ssr.min.mjs', assets.includes('./vendor/mathlive/mathlive-ssr.min.mjs'));
    ok('ASSETS_TO_CACHE zawiera mathlive-static.css', assets.includes('./vendor/mathlive/mathlive-static.css'));
    const fontFiles = fs.readdirSync(path.join(root, 'vendor', 'mathlive', 'fonts')).filter((f) => f.endsWith('.woff2')).sort();
    const missingFonts = fontFiles.filter((f) => !assets.includes('./vendor/mathlive/fonts/' + f));
    ok('ASSETS_TO_CACHE zawiera wszystkie fonty KaTeX (.woff2): brakuje ' + missingFonts.join(', '), missingFonts.length === 0);
    const missingFiles = assets.filter((a) => a !== './' && !fs.existsSync(path.join(root, a.replace(/^\.\//, ''))));
    ok('każdy plik w ASSETS_TO_CACHE istnieje na dysku: brakuje ' + missingFiles.join(', '), missingFiles.length === 0);
  }

  // purgeAppCaches z app.js (aktualizacja i „Wyczyść cache i przeładuj”)
  const m = fs.readFileSync(path.join(root, 'app.js'), 'utf8').match(/function purgeAppCaches\(\) \{[\s\S]*?\n {8}\}/);
  ok('app.js ma purgeAppCaches', !!m);
  if (m) {
    const del = [];
    const fake = { keys: async () => names.slice(), delete: async (n) => { del.push(n); return true; } };
    const win = { isModelsCache: ctx.isModelsCache, caches: fake };
    await new Function('window', 'caches', m[0] + '; return purgeAppCaches;')(win, fake)();
    ok('purgeAppCaches: zostaje tylko model', sorted(del) === sorted(names.filter((n) => n !== 'matm0-models-v1')));
  }

  console.log(fail ? '✗ sw-cache-keep: ' + fail : '✓ sw-cache-keep');
  process.exit(fail ? 1 : 0);
})();
