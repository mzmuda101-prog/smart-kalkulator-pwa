// @ts-check
// Strona: MATM0_OCR.read(img, {debug?, weakCheck?, second?}) -> Promise<{latex, expr?, error?, ms, img?, second?}>. Worker powstaje leniwie, raz.
// second: drugi model (Texo, models/texo-int8) czyta ten sam wycinek; nie dał się wczytać → wynik bez second, z secondError.
(function () {
    'use strict';
    /** @type {Worker|null} */ let worker = null;
    /** @type {Promise<Worker>|null} */ let starting = null;
    let seq = 0;
    // odczyt, start workera (bez okna zgody) i bezczynność po zamknięciu skanera; testy mogą je skrócić
    const T = { read: 60000, init: 60000, idle: 60000 };
    /** @type {ReturnType<typeof setTimeout>|undefined} */ let idleTimer;
    let liveWorkers = 0; // do testów: ile workerów żyje
    let active = 0; // odczyty w toku, razem ze startem workera i pobieraniem modelu (pending widzi tylko wysłane wiadomości)
    /** @type {Map<number,{resolve:(v:any)=>void,reject:(e:Error)=>void}>} */
    const pending = new Map();
    /** Worker, w którym siedzi już drugi model (nowy worker po bezczynności = wczytanie od nowa). @type {WeakMap<Worker, Promise<void>>} */
    const secondIn = new WeakMap();

    function isIos() {
        const nav = /** @type {any} */ (window.navigator) || {};
        const ua = String(nav.userAgent || '');
        return /iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && Number(nav.maxTouchPoints) > 1);
    }

    function withDetail(/** @type {any} */ err, /** @type {string} */ stage) {
        const e = err instanceof Error ? err : new Error(String(err));
        if (!/** @type {any} */ (e).detail) /** @type {any} */ (e).detail = '[' + stage + '] ' + (e.message || String(e));
        return e;
    }

    function workerDiedErr(/** @type {string} */ msg, /** @type {string} */ stage) {
        const err = withDetail(new Error(msg), stage);
        /** @type {any} */ (err).workerDied = true;
        return err;
    }

    function reset(/** @type {Error} */ err) {
        if (worker) { worker.terminate(); liveWorkers--; }
        worker = starting = null;
        pending.forEach(p => p.reject(err));
        pending.clear();
    }

    function start() {
        if (!starting) starting = (async () => {
            let parts;
            try {
                parts = await /** @type {any} */ (window).MATM0_MODELS.ensure('formulanet-s'); // może pokazać zgodę; odmowa = Error('declined')
            } catch (e) {
                throw withDetail(e, 'models');
            }
            const w = new Worker('js/formula-ocr-worker.js', { type: 'module' });
            liveWorkers++;
            /** @type {ReturnType<typeof setTimeout>|undefined} */ let t;
            try { await new Promise((resolve, reject) => {
                t = setTimeout(() => reject(withDetail(new Error('timeout'), 'init-timeout')), T.init); // zawieszony start nie blokuje kolejnych odczytów
                w.onmessage = (/** @type {MessageEvent} */ e) => {
                    if (e.data.type === 'ready') resolve(undefined);
                    else if (e.data.error) reject(withDetail(new Error(e.data.error), 'init'));
                };
                w.onerror = ev => {
                    const info = (ev && ev.message) || (ev && ev.filename ? ev.filename.split('/').pop() + ':' + ev.lineno : '') || 'worker';
                    reject(withDetail(new Error(info), 'init-onerror'));
                };
                w.postMessage({ type: 'init', parts, singleThread: isIos() }, parts); // transfer: bez kopii (pamięć iOS)
            }); } catch (e) { w.terminate(); liveWorkers--; throw e; } finally { clearTimeout(t); }
            w.onmessage = (/** @type {MessageEvent} */ e) => {
                const p = pending.get(e.data.id);
                if (!p) return;
                pending.delete(e.data.id);
                if (e.data.error) p.reject(withDetail(new Error(e.data.error), 'read')); else p.resolve(e.data.result);
            };
            w.onmessageerror = () => reset(workerDiedErr('Worker odczytu: błąd wiadomości', 'read-msgerr'));
            w.onerror = (ev) => reset(workerDiedErr((ev && ev.message) ? 'Worker odczytu: ' + ev.message : 'Worker odczytu przestał działać', 'read-onerror'));
            worker = w;
            return w;
        })().catch(err => { starting = null; throw err; });
        return starting;
    }

    /** Drugi model w danym workerze (raz): zgoda na pobranie, potem kawałki do workera. @param {Worker} w @returns {Promise<void>} */
    function loadSecond(w) {
        let p = secondIn.get(w);
        if (!p) {
            p = (async () => {
                const parts = await /** @type {any} */ (window).MATM0_MODELS.ensure('texo-int8', { ask: {
                    title: 'Dokładniejszy odczyt zdjęć',
                    text: (/** @type {string} */ mb) => 'Pobrać drugi model, który sprawdza każdy odczyt zdjęcia? ' + mb + ' MB, jednorazowo. Gdy oba modele odczytają co innego, wynik będzie do sprawdzenia. Zdjęcia nie opuszczają telefonu.',
                    no: 'Nie',
                } }); // odmowa = Error('declined'): skaner wyłącza wtedy ustawienie
                await new Promise((resolve, reject) => {
                    const id = ++seq;
                    const timer = setTimeout(() => { pending.delete(id); reject(withDetail(new Error('timeout'), 'second-timeout')); }, T.init);
                    pending.set(id, { resolve: v => { clearTimeout(timer); resolve(v); }, reject: e => { clearTimeout(timer); reject(e); } });
                    w.postMessage({ type: 'init-second', id, parts }, parts);
                });
            })();
            secondIn.set(w, p);
            p.catch(() => secondIn.delete(w)); // odmowa albo brak pamięci: następny odczyt może spróbować ponownie
        }
        return p;
    }

    /** @param {Worker} w @param {{data: Uint8ClampedArray, width: number, height: number, edge?: { y: number, h: number }}} img @param {{debug?: boolean, weakCheck?: boolean, aimY?: number, second?: boolean}} [opt] */
    function send(w, img, opt) {
        return new Promise((resolve, reject) => {
            const id = ++seq;
            const timer = setTimeout(() => reset(withDetail(new Error('timeout'), 'read-timeout')), T.read);
            pending.set(id, { resolve: v => { clearTimeout(timer); resolve(v); }, reject: e => { clearTimeout(timer); reject(e); } });
            const aimY = opt && typeof opt.aimY === 'number' && Number.isFinite(opt.aimY) ? opt.aimY : 0.5;
            try { w.postMessage({ type: 'read', id, img, debug: !!(opt && opt.debug), weakCheck: !(opt && opt.weakCheck === false), aimY, second: !!(opt && opt.second) }, [img.data.buffer]); } // np. bufor już oddany (DataCloneError)
            catch (e) { pending.delete(id); clearTimeout(timer); reject(e); }
        });
    }

    /** Worker sam wybiela tło i przycina skrawki; debug: wynik niesie też ten obraz (img).
     * Gdy worker padnie w trakcie odczytu (np. ubicie przez iOS), raz uruchamia go od nowa na zachowanej kopii wycinka.
     * @param {{data: Uint8ClampedArray, width: number, height: number, edge?: { y: number, h: number }}} img @param {{debug?: boolean, weakCheck?: boolean, aimY?: number, second?: boolean}} [opt] weakCheck (domyślnie tak): warstwa 2, słaby wycinek z pewnym odczytem → „sprawdź” */
    async function read(img, opt) {
        active++;
        try { return await readOnce(img, opt); }
        finally { active--; if (document.visibilityState === 'hidden') release(); } // skończył się już w tle
    }

    /** @type {typeof read} */
    async function readOnce(img, opt) {
        const backup = img && img.data && img.data.byteLength > 0 ? img.data.slice() : null;
        const w = await start();
        /** @type {string} */ let secondError = '';
        if (opt && opt.second) await loadSecond(w).catch((e) => { secondError = (e && e.message) || String(e); });
        // odmowa pobrania: czytamy jak dawniej; inny błąd (np. pamięć) idzie do workera z second — nasz wynik „do sprawdzenia”
        if (secondError === 'declined') opt = { ...opt, second: false };
        try {
            const r = await send(w, img, opt);
            return secondError ? { ...r, secondError } : r;
        } catch (err) {
            if (!backup || !(err && /** @type {any} */ (err).workerDied)) throw err;
            if (isIos()) await new Promise((r) => setTimeout(r, 150)); // chwila dla WebKit na zwolnienie pamięci po ubitym workerze
            const w2 = await start();
            return send(w2, { ...img, data: backup }, opt);
        }
    }

    /** Skaner otwarty: worker zostaje. */
    function keep() { clearTimeout(idleTimer); }
    /** Skaner zamknięty: po T.idle worker (model w pamięci WASM) znika; następny odczyt uruchomi go od nowa. */
    function idle() {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(function tick() {
            if (active) { idleTimer = setTimeout(tick, T.idle); return; } // trwa odczyt albo start
            if (worker) reset(new Error('idle'));
        }, T.idle);
    }
    /** Apka w tle: bezczynny worker (~195 MB) znika od razu, żeby system rzadziej ubijał apkę; odczyt w toku kończy się normalnie
     * i dopiero po nim worker znika. Następny odczyt uruchomi go od nowa z modelu zapisanego w telefonie. */
    function release() { if (worker && !active) { clearTimeout(idleTimer); reset(new Error('idle')); } }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') release(); });
    window.addEventListener('pagehide', release); // starsze iOS nie zawsze wysyła visibilitychange przy zamykaniu

    /** @type {any} */ (window).MATM0_OCR = { read, keep, idle, _workers: () => liveWorkers, _t: T };
})();
