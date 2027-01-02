// @ts-check
// Worker odczytu wzoru (moduł ES): onnxruntime-web + model FormulaNet. Nie dotyka DOM-u.
// Wiadomości: {type:'init', parts:ArrayBuffer[], singleThread?:boolean} -> {type:'ready'}; {type:'init-second', id, parts} -> {id, result}|{id, error};
// {type:'read', id, img, debug?, weakCheck?, second?} -> {id, result (+ second: odczyt Texo)}|{id, error}.
import * as ort from '../vendor/onnxruntime-web/ort.wasm.min.mjs';

/** @type {Promise<any>|null} */
let ready = null;
/** Drugi model do głosowania (Texo, models/texo-int8), ładowany osobno na prośbę strony. @type {Promise<any>|null} */
let second = null;

/** ORT zawsze tworzy współdzieloną pamięć WASM z maksimum 65536 stron (4 GB); WebKit rezerwuje to maksimum z góry,
 * więc na iPhonie start padał z „[wasm] RangeError: Out of memory” (zgłoszenie 2026-12-06, „Szczegóły”).
 * Model zajmuje stałe ~195 MB (pomiar: init + odczyty) → limit 512 MB. Tu, nie w vendor/: plik silnika siedzi w cache
 * modelu, więc łatka w nim nie dotarłaby do telefonów z pobranym modelem. Mniejsze maksimum przy imporcie jest dozwolone. */
export function capSharedWasmMemory(maxPages = 8192) {
    const Mem = WebAssembly.Memory;
    if (/** @type {any} */ (Mem).matm0Capped) return;
    const fallbacks = [maxPages, 6144, 5120].filter((v, i, a) => v <= maxPages && a.indexOf(v) === i); // 512 → 384 → 320 MB
    const Capped = /** @type {any} */ (function (/** @type {WebAssembly.MemoryDescriptor} */ d) {
        if (d && d.shared && (d.maximum || 0) > maxPages && d.initial <= maxPages) {
            let lastErr;
            for (const cap of fallbacks) {
                if (cap < d.initial) break;
                try { return new Mem({ ...d, maximum: cap }); }
                catch (err) { lastErr = err; }
            }
            throw lastErr;
        }
        return new Mem(d);
    });
    Capped.prototype = Mem.prototype;
    Capped.matm0Capped = true;
    /** @type {any} */ (WebAssembly).Memory = Capped;
}

async function init(/** @type {ArrayBuffer[]} */ parts, /** @type {boolean} */ singleThread) {
    // pliki IIFE z js/ przypinają się do globalThis, gdy nie ma window
    await Promise.all([import('./formula-image.js'), import('./latex-to-expr.js')]);
    const wasmUrl = new URL('./wasm/formula-image.wasm', import.meta.url).href;
    const base = new URL('../models/formulanet-s/', import.meta.url).href;
    const [manifest, vocab, wasmOk] = await Promise.all([
        fetch(base + 'manifest.json').then(r => r.json()),
        fetch(base + 'vocab.json').then(r => r.json()),
        /** @type {any} */ (globalThis).MATM0_FIMG.initWasm(wasmUrl),
    ]);
    if (!wasmOk) throw new Error('Silnik obrazu (formula-image.wasm) nie uruchomił się.');
    ort.env.logLevel = 'error';
    // Na iPhone/iPad (Safari/WebKit) numThreads > 1 włącza pthreads + SharedArrayBuffer + zagnieżdżone sub-workery,
    // co mocno podnosi zużycie RAM i potrafi losowo ubić workera; 1 wątek nadal korzysta z WASM SIMD128 i jest stabilny.
    const iosUa = /iPad|iPhone|iPod/.test((self.navigator && self.navigator.userAgent) || '');
    const useSingle = !!singleThread || iosUa;
    capSharedWasmMemory(useSingle ? 8192 : 16384); // iOS: 512→384→320 MB; inne: 1 GB zamiast 4 GB
    ort.env.wasm.numThreads = !useSingle && self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    // pełny adres od położenia tego modułu (działa też, gdy apka nie leży w korzeniu domeny)
    ort.env.wasm.wasmPaths = new URL('../vendor/onnxruntime-web/', import.meta.url).href;
    const buf = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
    let off = 0;
    for (const p of parts) { buf.set(new Uint8Array(p), off); off += p.byteLength; }
    parts.length = 0; // zwolnij ~59 MB buforów wejściowych przed alokacją sesji ONNX w WASM (pamięć iOS)
    const session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
    return { session, manifest, vocab };
}

/** Koder i dekoder Texo z jednego strumienia kawałków (podział: manifest.encoderBytes, scripts/formula-onnx/pack-texo.py). */
async function initSecond(/** @type {ArrayBuffer[]} */ parts) {
    if (!ready) throw new Error('najpierw model główny');
    await ready; // silnik i jego ustawienia (wątki, limit pamięci) już są
    const base = new URL('../models/texo-int8/', import.meta.url).href;
    const [manifest, vocab] = await Promise.all([fetch(base + 'manifest.json').then(r => r.json()), fetch(base + 'vocab.json').then(r => r.json())]);
    const buf = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
    let off = 0;
    for (const p of parts) { buf.set(new Uint8Array(p), off); off += p.byteLength; }
    parts.length = 0;
    const opt = { executionProviders: ['wasm'] };
    const enc = await ort.InferenceSession.create(buf.subarray(0, manifest.encoderBytes), opt);
    const dec = await ort.InferenceSession.create(buf.subarray(manifest.encoderBytes), opt);
    const layers = dec.inputNames.filter((/** @type {string} */ n) => /^past_key_values\.\d+\.decoder\.key$/.test(n)).length;
    return { enc, dec, manifest, vocab, layers };
}

/** Texo na tym samym wycinku co nasz model: greedy z pamięcią KV (dekoder „merged”: use_cache_branch). */
async function readSecond(/** @type {any} */ img) {
    const { enc, dec, manifest: M, vocab, layers } = await /** @type {Promise<any>} */ (second);
    const t0 = performance.now();
    const g = /** @type {any} */ (globalThis);
    // to samo przygotowanie co Texo-web (szarość, obcięcie marginesu, 384, tło 0) — nasz toTensor, trzy kanały
    const one = g.MATM0_FIMG.toTensor(img, { size: 384, mean: M.mean, std: M.std }), n = one.length;
    const x = new Float32Array(3 * n);
    x.set(one, 0); x.set(one, n); x.set(one, 2 * n);
    const h = (await enc.run({ [enc.inputNames[0]]: new ort.Tensor('float32', x, M.inputShape) }))[enc.outputNames[0]];
    /** @type {Record<string, any>} */ const past = {};
    const empty = new ort.Tensor('float32', new Float32Array(0), [1, 16, 0, 24]); // 16 głów × 24 (config dekodera Texo)
    for (let l = 0; l < layers; l++) for (const w of ['decoder', 'encoder']) for (const kv of ['key', 'value']) past[`past_key_values.${l}.${w}.${kv}`] = empty;
    /** @type {number[]} */ const ids = [];
    let tok = M.bosId, ended = false;
    for (let step = 0; step < M.maxTokens; step++) {
        const o = await dec.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from([BigInt(tok)]), [1, 1]), encoder_hidden_states: h, ...past,
            use_cache_branch: new ort.Tensor('bool', [step > 0], [1]) });
        const lg = o.logits.data, V = o.logits.dims[2];
        let best = 0;
        for (let k = 1; k < V; k++) if (lg[k] > lg[best]) best = k;
        for (let l = 0; l < layers; l++) for (const kv of ['key', 'value']) {
            past[`past_key_values.${l}.decoder.${kv}`] = o[`present.${l}.decoder.${kv}`];
            if (step === 0) past[`past_key_values.${l}.encoder.${kv}`] = o[`present.${l}.encoder.${kv}`]; // pamięć kodera liczona raz
        }
        if (best === M.eosId) { ended = true; break; }
        ids.push(best); tok = best;
    }
    // słownik Texo → zwykły LaTeX (\rarr, \infin); „~” (przerwa) zostaje, tłumacz na wejściu zamienia ją na postać naszego modelu
    const latex = ids.filter((t) => t >= M.firstTextId).map((t) => vocab[t]).join(' ')
        .replace(/\\rarr\b/g, '\\to ').replace(/\\infin\b/g, '\\infty ');
    const parsed = ended ? g.MATM0_LATEX.latexToExpr(latex) : { error: 'zapętlony odczyt' };
    return { latex, ...parsed, ms: Math.round(performance.now() - t0) };
}

// etykieta podpunktu na początku odczytu: „(d)f(x)=…”, „(a)y=…” (zaraz po niej litera, nie operator ani prim)
const LABEL_EXPR = /^\s*\(\s*[a-z]\s*\)\s*[a-z]/i;
// wielopoziomowy numer zadania z podręcznika na początku LaTeX-a: „6 . 1 0 6 .”, „\textstyle 6 . 1 2 1 .” — szersza etykieta
const NUM_LABEL_LATEX = /^[^0-9]{0,24}\d(?:\s*\d)*(?:\s*\.\s*\d(?:\s*\d)*)+\s*\./;

/** Sam odcięty lewy kawałek: wycinek bez kolumn na prawo od ostatniej, którą stripLeftLabel wybielił.
 * @param {{data: Uint8ClampedArray, width: number, height: number}} full @param {{data: Uint8ClampedArray, width: number, height: number}} stripped */
function labelPart(full, stripped) {
    const { width: w, height: h } = full;
    let end = 0;
    for (let i = 0; i < full.data.length; i += 4) if (full.data[i] !== stripped.data[i] || full.data[i + 1] !== stripped.data[i + 1] || full.data[i + 2] !== stripped.data[i + 2]) end = Math.max(end, ((i >> 2) % w) + 1);
    const out = { data: new Uint8ClampedArray(full.data), width: w, height: h };
    for (let y = 0; y < h; y++) out.data.fill(255, (y * w + end) * 4, (y + 1) * w * 4);
    return out;
}

self.onmessage = async (/** @type {MessageEvent} */ e) => {
    const m = e.data;
    try {
        if (m.type === 'init') {
            const parts = m.parts;
            m.parts = null;
            ready = init(parts, !!m.singleThread);
            await ready;
            self.postMessage({ type: 'ready' });
        } else if (m.type === 'init-second') {
            const parts = m.parts;
            m.parts = null;
            second = initSecond(parts);
            second.catch(() => { second = null; }); // np. brak pamięci: strona może spróbować ponownie
            await second;
            self.postMessage({ id: m.id, result: { ok: true } });
        } else if (m.type === 'read') {
            if (!ready) throw new Error('model nie jest wczytany');
            const { session, manifest, vocab } = await ready;
            const t0 = performance.now();
            const g = /** @type {any} */ (globalThis);
            // tu, nie na stronie: wątek główny wolny. Najpierw białe tło (na szarym tle przycinanie brało całe tło za tusz),
            // potem prostowanie całego wycinka — na przechylonym zdjęciu dwie linie zachodzą na siebie w pionie i bez wcześniejszego
            // prostowania lineCandidates skleja nagłówek ze wzorem (zgłoszenie 2026-12-01, ?debug=1).
            const cleaned = g.MATM0_FIMG.cleanPaper(g.MATM0_FIMG.inkOnWhite(g.MATM0_FIMG.whitenBackground(m.img)));
            const flat = g.MATM0_FIMG.deskew(cleaned);
            const frameAim = typeof m.aimY === 'number' && Number.isFinite(m.aimY) ? m.aimY : 0.5;
            const baseAim = m.img.edge ? Math.min(1, Math.max(0, (frameAim - m.img.edge.y) / m.img.edge.h)) : frameAim; // wycinek przy krawędzi karty bywa niższy od ramki
            // deskew zmienia wysokość płótna przy obrocie — rzutujemy aimY względem środka na nową wysokość
            const aimY = flat.angle && flat.img.height > 0
                ? Math.min(1, Math.max(0, 0.5 + (baseAim - 0.5) * (cleaned.height / flat.img.height) * Math.cos(flat.angle * Math.PI / 180)))
                : baseAim;
            const cands = g.MATM0_FIMG.lineCandidates(g.MATM0_FIMG.trimEdgeBlobs(flat.img), aimY).slice(0, 3);
            // bardzo miękki wycinek (rozmyty / mały) dostaje wyostrzenie; słabiej miękkich nie ruszamy — szum telefonu rośnie razem z krawędziami
            const blur = g.MATM0_FIMG.inkBlur(flat.angle ? cleaned : cands[0]), sharp = blur < g.MATM0_FIMG.WEAK_HARD ? g.MATM0_FIMG.SHARPEN : {};
            const readOne = async (/** @type {any} */ cand, /** @type {number} */ pad) => {
                const x = g.MATM0_FIMG.toTensor(cand, { size: manifest.inputShape[2], mean: manifest.mean, std: manifest.std, pad, ...sharp });
                const out = await session.run({ [manifest.input]: new ort.Tensor('float32', x, manifest.inputShape) });
                const ids = out[session.outputNames[0]].data;
                const latex = g.MATM0_FIMG.decodeTokens(ids, vocab, manifest.eosId);
                let ended = false;
                for (let k = 0; k < ids.length; k++) if (Number(ids[k]) === manifest.eosId) { ended = true; break; }
                // brak tokenu końca = dekoder dobił do limitu długości (zapętlenie na tekście/dwóch liniach: „0 0 0…”, „\ \ \…”)
                const parsed = ended ? g.MATM0_LATEX.latexToExpr(latex) : { error: 'zapętlony odczyt' };
                return { latex, ...parsed, ...(pad ? { retry: pad } : {}) };
            };
            // środkowa linia najpierw i do skutku: błąd/niepewny → ten sam wycinek pomniejszony (PDF 2026-11-30: dublowane
            // znaki zależą od obrazu); dopiero gdy środek nie daje wzoru — sąsiednie linie, ale wynik z nich tylko „do sprawdzenia”
            // (zgłoszenie 2026-11-30: ramka na (f) z kawałkami (e) i (g) wstawiała (e) bez pytania)
            let img = cands[0], bestIdx = 0, result = null;
            // koniec powtórek: odczyt pewny albo z dwukropkiem (zawsze „sprawdź”, a niepewny ustępuje tylko pewnemu, czyli takiemu, który dwukropek zgubił);
            // urwany czyta dalej, bo pomniejszony wycinek może odzyskać koniec
            const settled = (/** @type {{ error?: string, uncertain?: boolean, colon?: boolean, cut?: boolean }} */ r) => !r.error && (!r.uncertain || (r.colon && !r.cut));
            /** @type {string[]} */ let seen = []; // LaTeX odczytów środkowej linii (do kontroli stopnia pierwiastka)
            for (let c = 0; c < cands.length; c++) {
                // gdy cały wycinek był już prostowany, nie obracamy drugi raz; gdy nie (np. kwadrat z 2 liniami), prostujemy wybraną linię
                const cand = flat.angle ? cands[c] : g.MATM0_FIMG.deskew(cands[c]).img;
                for (const pad of c ? [0] : [0, 0.15, 0.3]) { // ponowne próby tylko na środkowej: najwyżej 3 + 2 odczyty (śmieci nie czekają 9×)
                    const r = await readOne(cand, pad);
                    if (c === 0) seen.push(r.latex);
                    if (c > 0 && !r.error) { r.uncertain = true; r.otherLine = true; }
                    if (!result || (result.error && !r.error) || (result.uncertain && !r.error && !r.uncertain)) { result = r; img = cand; bestIdx = c; }
                    if (settled(result)) break;
                }
                // fallback dla zdjęć z etykietą podpunktu po lewej („(a)”, „a)”, „8.”): po błędzie pełnej linii albo gdy
                // odczyt ma niepewny śmieć na samym początku (np. „8.” odczytane jako „? ,log_3(x-1)=2”)
                // także pewny odczyt z etykietą „(d)f(x)=…” (tłumacz bierze ją za mnożenie; kartki ćwiczeń 2026-12-14: 8 z 15 cicho złych)
                // przy dwukropku (zawsze niepewny) sam nawias na początku to jeszcze nie etykieta: „(3+15):4+7”
                const labelled = (/** @type {{ expr?: string, uncertain?: boolean, colon?: boolean }} */ r) => LABEL_EXPR.test(r.expr || '') || (r.uncertain && (r.colon ? /^\s*(?:\?|\(\w{1,2}\)(?![+\-*/^=]))/ : /^\s*(?:\?|\((?!\d+\+\d+\/))/).test(r.expr || ''));
                const badStart = result && (result.error || labelled(result));
                if (c === 0 && badStart && g.MATM0_FIMG.stripLeftLabel) {
                    const stripped = g.MATM0_FIMG.stripLeftLabel(cand, NUM_LABEL_LATEX.test(result.latex || '') ? 3 : undefined);
                    if (stripped) {
                        /** @type {string[]} */ const seenStripped = [];
                        for (const pad of [0, 0.15]) {
                            const r = await readOne(stripped, pad);
                            seenStripped.push(r.latex);
                            const accept = result.error
                                ? (!r.error && (!result || result.error || (result.uncertain && !r.uncertain)))
                                : (!r.error && (!r.uncertain || (r.colon && !labelled(r))) && !/^\s*[+*/=^]/.test(r.expr || ''));
                            if (accept) {
                                result = r; img = stripped; bestIdx = 0; seen = seenStripped;
                            }
                            if (settled(result) && (accept || !result.uncertain)) break;
                        }
                        // odcięty kawałek bywa częścią wzoru: geometria bierze też „lim x→2⁻” i „K₃₆₅ =” za etykietę (pomiar 2026-12-12:
                        // 4 z 8 cicho złych na wykładzie) — wtedy okrojony wynik tylko „do sprawdzenia”
                        if (img === stripped && g.MATM0_LATEX.isFormulaPart((await readOne(labelPart(cand, stripped), 0)).latex))
                            result = { ...result, uncertain: true, check: 'suspect' };
                    }
                }
                // ciche sklejenie numeru listy z cyfrą wzoru („1. 3x” → „1.3x”, „5. 2x²” → „5.2x²”, gdy model zgubił \ ):
                // sprawdzamy geometrię przerw wokół kropki (nigdy dla 0. ani symetrycznych ułamków dziesiętnych)
                const leadNum = c === 0 && result && !result.error && /^([1-9]\d?)[.,]\d/.exec(result.expr || '');
                if (leadNum && g.MATM0_FIMG.stripLeadingNumLabel) {
                    const stripped = g.MATM0_FIMG.stripLeadingNumLabel(cand, leadNum[1].length);
                    if (stripped) {
                        const r = await readOne(stripped, 0);
                        if (!r.error && !/^\s*[+*/=^]/.test(r.expr || '')) {
                            result = r; img = stripped; bestIdx = 0; seen = [r.latex];
                        } else {
                            // geometria potwierdziła przerwę listy po numerze, ale ponowny odczyt się potknął:
                            // nigdy nie przepuszczaj po cichu sklejonego „1.3x” — zdejmij „1.” i pokaż do sprawdzenia
                            result = { ...result, expr: result.expr.slice(leadNum[1].length + 1), uncertain: true, check: 'suspect' };
                        }
                    }
                }
                if (!result.error) break;
            }
            // ponowny odczyt bez stopnia pierwiastka, który widział wcześniejszy odczyt (∜ → sqrt) — nie jest potwierdzeniem
            if (!result.error && !result.uncertain && bestIdx === 0 && g.MATM0_LATEX.rootLost(seen.filter((l) => l !== result.latex), result.latex))
                result = { ...result, uncertain: true, check: 'root' };
            // etykiety nie udało się odciąć: „(d)f(x)” nigdy jako pewny
            if (!result.error && !result.uncertain && LABEL_EXPR.test(result.expr || '')) result = { ...result, uncertain: true, check: 'suspect' };
            // wynik dopiero z ponownej próby (pomniejszony wycinek) — przegląd workera 2026-12-13: z 75 takich 54 cicho złe
            if (!result.error && !result.uncertain && result.retry) result = { ...result, uncertain: true, check: 'retry' };
            // warstwa 2 (spec aparat-łap-sam): pewny odczyt słabego wycinka bywa cicho zły (pomiar 2026-11-30) — wtedy „sprawdź”.
            // Bez dodatkowego odczytu: drugi odczyt poprawionego obrazu nie dawał zysku (model myli się tak samo), reguła — tak.
            // Gdy prostowanie poszło przed podziałem linii, mierzymy ostrość przed obrotem (obrót dwuliniowy lekko zmiękcza ostry obraz).
            if (m.weakCheck !== false && result.expr && !result.uncertain && g.MATM0_FIMG.weakSuspect(blur, result.expr))
                result = { ...result, uncertain: true, check: 'weak' };
            // krawędź karty tuż przy wzorze (scanner.js readCrop) bywa pewną cyfrą „1”: 25+37 → 125+37 w obu modelach naraz (pomiar 2026-12-25);
            // wycinek jest już bez niej, ale mogła zabrać znak, więc odczyt zawsze do sprawdzenia
            if (m.img.edge && !result.error && !result.uncertain) result = { ...result, uncertain: true, check: 'edge' };
            result = { ...result, ms: Math.round(performance.now() - t0) };
            // drugi model (Texo) na tym samym końcowym wycinku — głosowanie, wariant B (decyzja Mateusza 2026-12-12, pomiar B0/B1):
            // zgoda zostawia nasz odczyt, jaki był (nie podnosi „sprawdź” do pewnego); różne zapisy = nasz + „sprawdź”;
            // nasz bez wyniku, Texo z wynikiem = Texo + „sprawdź”; Texo nie zadziałał (np. brak pamięci) = nasz + „sprawdź”.
            // niepewny nasz zostaje „sprawdź” bez względu na Texo — wtedy go nie pytamy (krócej na telefonie);
            // wyjątek: układ równań niepewny już w tłumaczu (askSecond) ustępuje pewnemu układowi z Texo, który ma co najmniej tyle wierszy, też jako „sprawdź”;
            // pierwszy odczyt zostaje wtedy w first (pomiary)
            const shaky = !result.error && result.askSecond && !result.otherLine;
            if (m.second && (result.error || !result.uncertain || shaky)) {
                /** @type {any} */ let s2;
                try { s2 = second ? await readSecond(img) : { error: 'brak drugiego modelu' }; }
                catch (err) { s2 = { error: String(err && /** @type {Error} */ (err).message || err) }; }
                const ok2 = !s2.error && !!s2.expr;
                const replaced = shaky && ok2 && !s2.uncertain && s2.system >= result.system;
                if (!result.error && !replaced) {
                    if (!result.uncertain && !(ok2 && g.MATM0_LATEX.sameRead(result.expr, s2.expr))) result = { ...result, uncertain: true, check: 'second' };
                } else if (ok2) result = { latex: s2.latex, expr: s2.expr, uncertain: true, check: 'second', fromSecond: true, ms: result.ms,
                    ...(s2.cut ? { cut: true } : {}), ...(replaced ? { first: { latex: result.latex, expr: result.expr } } : {}) };
                result.second = s2;
            }
            if (m.debug) self.postMessage({ id: m.id, result: { ...result, img } }, { transfer: [img.data.buffer] }); // ?debug=1: obraz, który widział model
            else self.postMessage({ id: m.id, result });
        }
    } catch (err) {
        const msg = String(err && /** @type {Error} */ (err).message || err);
        self.postMessage({ id: m && m.id, error: (m && m.type ? m.type + ': ' : '') + msg });
    }
};
