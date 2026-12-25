// @ts-check
// Skaner wzoru: okno pełnoekranowe z ramką na obrazie. "Źródło" (nieruchomy obraz na canvasie albo podgląd
// z kamery albo wybrana strona PDF) daje canvas do przycięcia — ramka, przycinanie i odczyt są wspólne.
(function () {
    'use strict';
    const win = /** @type {any} */ (window);
    const MIN_W = 48, MIN_H = 24, MAX_SIDE = 2000, MAX_DISPLAY = 4096;
    const DEF = { x: 0.1, y: 0.375, w: 0.8, h: 0.25 }; // awaryjnie; właściwa ramka: defaultFrame()
    const PDF_SCALE = 2, PDF_MAX_SIDE = 3000, THUMB_SCALE = 0.3; // strona PDF: 2x, dłuższy bok <= 3000 px; miniatura 0,3x
    const DARK_MEAN = 60; // średnia jasność klatki (0..255) poniżej tego = „za ciemno”
    const PAD = 22; // połowa uchwytu: uchwyt na krawędzi obrazu nie wychodzi poza scenę
    const CORNERS = ['nw', 'ne', 'sw', 'se'];
    const DEBUG = new URLSearchParams(location.search).get('debug') === '1'; // diagnostyka odczytu tylko z ?debug=1
    const CORNER_PL = { nw: 'lewy górny', ne: 'prawy górny', sw: 'lewy dolny', se: 'prawy dolny' };

    /** @typedef {{ data: Uint8ClampedArray, width: number, height: number, edge?: { y: number, h: number } }} Img edge: przy wzorze biegnie krawędź karty (odczyt do sprawdzenia); y, h = która część wysokości ramki została */

    /** Ramka przycięta do obrazu; sw, sh = wymiary obrazu. @param {HTMLCanvasElement|OffscreenCanvas|HTMLVideoElement} src @param {{x:number,y:number,w:number,h:number}} r */
    function inSource(src, r) {
        const sw = /** @type {any} */ (src).videoWidth || src.width, sh = /** @type {any} */ (src).videoHeight || src.height; // <video>: wymiary klatki
        const x = Math.max(0, Math.round(r.x)), y = Math.max(0, Math.round(r.y));
        return { x, y, w: Math.max(1, Math.min(sw - x, Math.round(r.w))), h: Math.max(1, Math.min(sh - y, Math.round(r.h))), sw, sh };
    }

    /** Przycina canvas do prostokąta w pikselach źródła (RGBA). Dłuższy bok > 2000 px zmniejsza.
     * @param {HTMLCanvasElement|OffscreenCanvas|HTMLVideoElement} src @param {{x:number,y:number,w:number,h:number}} r @param {number} [scale] @returns {Img} */
    function cropToImage(src, r, scale = 0) {
        const { x, y, w, h } = inSource(src, r);
        const k = scale || Math.min(1, MAX_SIDE / Math.max(w, h)); // scale: wykrywanie po stuknięciu (okno zmniejszone)
        const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
        const c = document.createElement('canvas'); c.width = tw; c.height = th;
        const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, tw, th); // przezroczystość = białe tło
        ctx.drawImage(src, x, y, w, h, 0, 0, tw, th);
        const d = ctx.getImageData(0, 0, tw, th);
        return { data: d.data, width: tw, height: th };
    }

    /** Część `p` (ułamki) wycinka przy krawędzi karty. @param {Img} img @param {{x:number,y:number,w:number,h:number}} p @returns {Img} */
    function cutPart(img, p) {
        const x = Math.min(img.width - 1, Math.round(p.x * img.width)), y = Math.min(img.height - 1, Math.round(p.y * img.height)), w = Math.max(1, Math.min(img.width - x, Math.round(p.w * img.width))), h = Math.max(1, Math.min(img.height - y, Math.round(p.h * img.height)));
        const data = new Uint8ClampedArray(w * h * 4);
        for (let k = 0; k < h; k++) data.set(img.data.subarray(((y + k) * img.width + x) * 4, ((y + k) * img.width + x + w) * 4), k * w * 4);
        return { data, width: w, height: h, edge: { y: p.y, h: p.h } };
    }

    /** Wycinek `crop` ramki `r` gotowy do odczytu: jasny napis na ciemnym ekranie odwraca (w miejscu) na ciemny na jasnym,
     * a gdy przy wzorze biegnie krawędź karty, oznacza go `edge` i zostawia samą część ramki bez krawędzi.
     * @param {HTMLCanvasElement|OffscreenCanvas|HTMLVideoElement} src @param {{x:number,y:number,w:number,h:number}} r @param {Img} [crop] @returns {Img} */
    function readCrop(src, r, crop = cropToImage(src, r)) {
        const { sw, sh, ...f } = inSource(src, r); // ta sama część obrazu co w `crop`
        const ex = Math.max(0, f.x - 3 * f.h), ey = Math.max(0, f.y - 1.1 * f.h), ew = Math.min(sw, f.x + f.w + 3 * f.h) - ex, eh = Math.min(sh, f.y + 2.1 * f.h) - ey;
        const ek = Math.min(1, Math.sqrt(7e5 / (ew * eh)));
        const inPass = { x: Math.round((f.x - ex) * ek), y: Math.round((f.y - ey) * ek), w: Math.round(f.w * ek), h: Math.round(f.h * ek) };
        const part = f.w >= 8 && f.h >= 8 && ew > 0 && eh > 0 ? win.MATM0_FIMG.edgeNear(cropToImage(src, { x: ex, y: ey, w: ew, h: eh }, ek), inPass) : null;
        if (part) {
            const p = { x: (part.x - inPass.x) / inPass.w, y: (part.y - inPass.y) / inPass.h, w: part.w / inPass.w, h: part.h / inPass.h };
            crop = cutPart(crop, p);
            r = { x: f.x + p.x * f.w, y: f.y + p.y * f.h, w: p.w * f.w, h: p.h * f.h };
        }
        const x = Math.max(0, r.x - 1.1 * r.h), y = Math.max(0, r.y - 1.1 * r.h), w = r.x + r.w + 1.1 * r.h - x, h = r.y + 2.1 * r.h - y;
        const k = Math.min(1, Math.sqrt(1e6 / (w * h)));
        const box = { x: Math.round((r.x - x) * k), y: Math.round((r.y - y) * k), w: Math.round(r.w * k), h: Math.round(r.h * k) };
        if (win.MATM0_FIMG.lightOnDark(cropToImage(src, { x, y, w, h }, k), box)) {
            const d = crop.data;
            for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = 255 - d[i];
        }
        return crop;
    }

    /** @param {string} tag @param {string} [cls] @param {string} [text] */
    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    }
    const icon = (/** @type {string} */ id) => `<svg class="ui-icon" aria-hidden="true"><use href="#${id}"/></svg>`;

    /** @type {null | ReturnType<typeof build>} */ let ui = null;

    function build() {
        const dlg = /** @type {HTMLDialogElement} */ (el('dialog', 'scanner-dialog'));
        dlg.setAttribute('aria-labelledby', 'scannerTitle');
        const head = el('div', 'scanner-head');
        const title = el('h2', 'scanner-title', 'Stuknij we wzór albo ustaw ramkę'); title.id = 'scannerTitle';
        const close = /** @type {HTMLButtonElement} */ (el('button', 'scanner-close')); close.type = 'button';
        close.setAttribute('aria-label', 'Zamknij'); close.innerHTML = icon('i-x');
        // „Zgłoś”: ostatnie „Zrób” jako plik zgłoszenia (zdjęcie + dane ramki i odczytu). W nagłówku: na pasku spychał „Zrób”
        // spod kciuka do drugiego wiersza; tu widać go w każdym trybie, także po ponownym otwarciu (pewny odczyt zamyka okno)
        const report = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn scanner-report', 'Zgłoś')); report.type = 'button'; report.hidden = true;
        report.setAttribute('data-hint', 'Zapisz ostatnie zdjęcie z danymi ramki, żeby wysłać je jako zgłoszenie');
        head.append(title, report, close);

        const stage = el('div', 'scanner-stage');
        const pages = el('div', 'scanner-pages'); pages.hidden = true; pages.setAttribute('role', 'group'); pages.setAttribute('aria-label', 'Strony PDF');
        const empty = el('div', 'scanner-empty');
        const emptyText = el('p', 'scanner-empty-text', 'Wybierz zdjęcie z jednym wydrukowanym wzorem. Potem ustawisz ramkę na wzorze.');
        const emptyHint = el('p', 'scanner-empty-hint'); emptyHint.hidden = true; emptyHint.setAttribute('aria-live', 'polite');
        const emptyActions = el('div', 'scanner-empty-actions');
        const retryCamera = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn', 'Zapytaj ponownie o aparat')); retryCamera.type = 'button'; retryCamera.hidden = true;
        const pick = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn primary', 'Wybierz zdjęcie')); pick.type = 'button';
        emptyActions.append(pick, retryCamera);
        empty.append(emptyText, emptyHint, emptyActions);
        const video = /** @type {HTMLVideoElement} */ (el('video')); video.hidden = true;
        video.playsInline = true; video.muted = true; video.autoplay = true; video.setAttribute('aria-label', 'Podgląd z aparatu');
        // Podgląd na żywo rysujemy sami na canvasie (cover liczony w JS): WebKit na iOS dopasowuje warstwę wideo z kamery
        // do NIEobróconej klatki i pokazuje ją pomniejszoną na środku, niezależnie od object-fit. <video> gra pod spodem.
        const preview = document.createElement('canvas'); preview.className = 'scanner-preview'; preview.hidden = true; preview.setAttribute('aria-hidden', 'true');
        const canvas = document.createElement('canvas'); canvas.hidden = true;
        canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Wybrane zdjęcie');
        const frame = el('div', 'scanner-frame'); frame.hidden = true; frame.tabIndex = 0;
        frame.setAttribute('role', 'group');
        frame.setAttribute('aria-label', 'Ramka odczytu. Strzałki przesuwają, z Shift o więcej.');
        const scan = el('div', 'scanner-scan'); scan.setAttribute('aria-hidden', 'true'); // linia skanu w środku ramki (nie ucina uchwytów ani box-shadow)
        frame.append(scan);
        const handles = CORNERS.map((c) => {
            const h = /** @type {HTMLButtonElement} */ (el('button', 'scanner-handle')); h.type = 'button';
            h.dataset.corner = c; h.setAttribute('aria-label', 'Rozmiar ramki, ' + CORNER_PL[/** @type {'nw'} */ (c)] + ' róg');
            h.innerHTML = '<span class="scanner-knob"></span>';
            frame.append(h); return h;
        });
        const cross = el('div', 'scanner-cross'); cross.hidden = true; cross.setAttribute('aria-hidden', 'true'); // „Łap sam”: środek, pod którym aparat szuka wzoru
        const hint = el('p', 'scanner-hint'); hint.hidden = true; hint.setAttribute('aria-live', 'polite');
        const torch = /** @type {HTMLButtonElement} */ (el('button', 'scanner-torch', 'Latarka')); torch.type = 'button'; torch.hidden = true;
        torch.setAttribute('aria-pressed', 'false');
        const zoom = /** @type {HTMLButtonElement} */ (el('button', 'scanner-zoom', '1×')); zoom.type = 'button'; zoom.hidden = true;
        zoom.setAttribute('aria-label', 'Powiększenie aparatu');
        const macro = /** @type {HTMLButtonElement} */ (el('button', 'scanner-macro', 'Makro')); macro.type = 'button'; macro.hidden = true;
        macro.setAttribute('aria-pressed', 'false');
        macro.setAttribute('aria-label', 'Tryb makro do zdjęć z bliska');
        macro.setAttribute('data-hint', 'Tryb makro do zdjęć z bliska');
        const camLeft = el('div', 'scanner-cam-left'); camLeft.append(zoom, macro);
        const loupe = document.createElement('canvas'); loupe.className = 'scanner-loupe'; loupe.hidden = true; loupe.setAttribute('aria-hidden', 'true');
        // ostra warstwa PDF-u po powiększeniu (renderSharp): nad stroną, pod ramką; nie łapie dotyku
        const hints = el('div', 'scanner-hints'); hints.setAttribute('aria-hidden', 'true'); // podpowiedź: gdzie są wzory (~1 s)
        const sharp = document.createElement('canvas'); sharp.className = 'scanner-sharp'; sharp.hidden = true; sharp.setAttribute('aria-hidden', 'true');
        // „Łap sam”: karta złapanego wzoru na dole sceny (w zasięgu kciuka)
        const caught = el('div', 'scanner-caught'); caught.hidden = true; caught.setAttribute('role', 'group'); caught.setAttribute('aria-label', 'Złapany wzór');
        const caughtInk = el('div', 'scanner-caught-ink'); caughtInk.setAttribute('aria-hidden', 'true');
        const caughtNote = el('p', 'scanner-caught-note');
        const caughtAgain = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn', 'Jeszcze raz')); caughtAgain.type = 'button';
        const caughtInsert = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn primary', 'Wstaw')); caughtInsert.type = 'button';
        const caughtBar = el('div', 'scanner-caught-bar'); caughtBar.append(caughtAgain, caughtInsert);
        caught.append(caughtInk, caughtNote, caughtBar);
        stage.append(empty, video, canvas, sharp, preview, frame, hints, loupe, cross, hint, camLeft, torch, pages, caught); // podpowiedzi nad przyciemnieniem ramki

        const error = el('p', 'scanner-error'); error.hidden = true; error.setAttribute('role', 'alert');
        const errorDetail = /** @type {HTMLDetailsElement} */ (el('details', 'scanner-error-detail')); errorDetail.hidden = true;
        const errorSummary = el('summary', 'scanner-error-summary', 'Szczegóły');
        const errorCode = el('code', 'scanner-error-code');
        errorDetail.append(errorSummary, errorCode);
        /** @type {null | { box: HTMLElement, out: HTMLElement, save: HTMLButtonElement }} */ let debug = null;
        if (DEBUG) {
            const box = el('div', 'scanner-debug'); box.hidden = true;
            const out = el('pre', 'scanner-debug-out');
            const save = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn', 'Zapisz wycinek')); save.type = 'button';
            box.append(out, save); debug = { box, out, save };
        }
        const bar = el('div', 'scanner-bar');
        const again = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn', 'Zmień zdjęcie')); again.type = 'button'; again.hidden = true;
        const read = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn primary')); read.type = 'button';
        read.innerHTML = '<span class="scanner-spinner" aria-hidden="true"></span><span class="scanner-btn-label">Odczytaj</span>';
        read.disabled = true;
        const shoot = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn primary scanner-shoot', 'Zrób')); shoot.type = 'button'; shoot.hidden = true;
        const gallery = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn', 'Wybierz zdjęcie lub PDF')); gallery.type = 'button'; gallery.hidden = true;
        const otherPage = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn', 'Inna strona')); otherPage.type = 'button'; otherPage.hidden = true;
        const camera = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn', 'Aparat')); camera.type = 'button'; camera.hidden = true; // z pliku/PDF-u z powrotem do aparatu
        bar.append(gallery, camera, otherPage, again, shoot, read);
        const input = /** @type {HTMLInputElement} */ (el('input')); input.type = 'file'; input.accept = 'image/*,application/pdf'; input.hidden = true;
        dlg.append(head, stage, error, errorDetail, ...(debug ? [debug.box] : []), bar, input);
        document.body.append(dlg);
        return { caught: { box: caught, ink: caughtInk, note: caughtNote, again: caughtAgain, insert: caughtInsert }, dlg, bar, title, pages, otherPage, camera, close, stage, sharp, hints, cross, empty, emptyText, emptyHint, retryCamera, video, preview, debug, hint, zoom, macro, torch, shoot, gallery, canvas, frame, handles, loupe, error, errorDetail, errorCode, again, read, report, pick, input };
    }

    /** Sprawdza jednorazowo, że dialog zbudowany; reszta stanu żyje w open(). */
    function open(/** @type {{source?: 'camera'|'file', opener?: HTMLElement, photo?: any}} */ opts) {
        opts = opts || {};
        if (opts.photo) st.last = opts.photo; // „Pokaż zdjęcie” przy niepewnym odczycie
        if (!ui) { ui = build(); wire(ui); }
        const u = ui;
        const opener = opts.opener || /** @type {HTMLElement|null} */ (document.activeElement);
        st.opener = opener && opener !== document.body ? opener : document.querySelector('.calc-scan-btn');
        resetUi(u);
        if (win.MATM0_OCR) win.MATM0_OCR.keep();
        if (!u.dlg.open) u.dlg.showModal();
        if (st.last && opts.source !== 'camera') { // powrót do ostatniej strony PDF-u albo zdjęcia (inny wzór, szersza ramka)
            setMode(u, 'file');
            if (st.last.page) loadPdf(/** @type {File} */ (st.last.file), st.last); else loadFile(st.last.file, st.last);
            return;
        }
        if (opts.source !== 'file' && win.navigator.mediaDevices && win.navigator.mediaDevices.getUserMedia) startCamera(u);
        else showFallback(u, opts.source === 'file' ? 'Wybierz zdjęcie z jednym wydrukowanym wzorem. Potem ustawisz ramkę na wzorze.' : undefined);
    }

    /** Stan jednego otwarcia. Ramka znormalizowana (0..1) do widocznego obrazu, więc przeżywa zmianę rozmiaru okna. */
    const st = {
        /** @type {HTMLElement|null} */ opener: null,
        /** @type {{ el: HTMLCanvasElement|HTMLVideoElement, width: number, height: number, cover?: boolean, snapshot: () => HTMLCanvasElement }|null} */ source: null,
        f: { ...DEF },
        busy: false,
        /** @type {{x:number,y:number,corner:boolean}|null} */ loupe: null, // lupa nad palcem (px sceny), patrz showLoupe
        /** @type {any} */ pdf: null, // otwarty dokument PDF (żyje, dopóki okno albo wybór innego pliku go nie zwolni)
        picking: false, // na scenie lista miniatur stron
        /** @type {IntersectionObserver|null} */ thumbs: null,
        /** @type {any[]} */ tasks: [], // rendery miniatur
        /** @type {{ task: any, canvas: HTMLCanvasElement }|null} */ pickTask: null, // render wybranej strony (2x)
        token: 0, // ładowanie pliku
        readId: 0, // odczyt: wynik zastępczego odczytu jest pomijany
        /** @type {'camera'|'file'|'fallback'} */ mode: 'fallback',
        shot: false, // w trybie kamery: na scenie stoi zrobione zdjęcie, nie podgląd
        camId: 0, // start kamery: spóźniony strumień po zamknięciu/zmianie trybu jest zatrzymywany
        /** @type {MediaStream|null} */ stream: null,
        /** @type {ReturnType<typeof setInterval>|null} */ timer: null,
        /** @type {ReturnType<typeof setTimeout>|undefined} */ reReadT: undefined,
        /** @type {(() => void)|null} */ sampleTick: null,
        raf: 0, // pętla rysowania podglądu
        /** @type {{ x: number, y: number, w: number, h: number, sw: number }|null} */ drawRect: null, // cache content() dla pętli draw() (bez reflow co klatkę)
        /** @type {Array<{ canvas: HTMLCanvasElement, thumb: Float32Array, at: number }>} */ shotBuf: [], // bufor 2 ostatnich klatek do wyboru najostrzejszej przy „Zrób”
        shotBufIdx: 0,
        /** @type {number[]} */ zoomSteps: [],
        zoomIdx: 0,
        aimOnly: false, // tryb hybrydowy: lekki celownik w WASM (bez auto-OCR), odczyt po kliknięciu „Zrób”
        torchOn: false,
        hintKind: '',
        /** @type {ReturnType<typeof win.MATM0_SCAUTO.createCatcher>|null} */ catcher: null, // „Łap sam” (js/scanner-auto.js); null = wyłączone
        /** @type {{x:number,y:number,w:number,h:number}|null} */ snapRect: null, // ramka dociągnięta do wzoru (ułamki klatki)
        /** @type {{x:number,y:number}|null} */ aim: null, // punkt celownika/stuknięcia (ułamki obrazu) przekazany jako aimY do wyboru linii
        /** @type {string|null} */ singleCamId: null, // iOS: pojedynczy główny tylny obiektyw w tej sesji (bez Auto-Macro)
        /** @type {string|null} */ macroCamId: null, // iOS: fizyczny obiektyw ultraszerokokątny do ręcznego trybu Makro
        macroOn: false,
        camsScanned: false,
        manualFrame: false, // użytkownik ręcznie przesunął/zmienił rozmiar ramki — „Zrób” nie nadpisuje jej auto-dociągnięciem
        /** @type {Float32Array|null} */ thumb: null, // poprzednia miniatura do liczenia ruchu
        autoGen: 0, autoBusy: false, // znacznik pokolenia odczytu (reset/ręka/zamknięcie/restart kamery) i odczyt w toku
        touching: false, // palec trzyma ramkę/uchwyt
        fitGen: 0, // płynne dopasowanie widoku do ramki: nowy znacznik przerywa poprzednie (ręka, nowe źródło)
        camInfo: '', shotInfo: '', // ?debug=1: możliwości aparatu i źródło zdjęcia „Zrób”
        /** Ostatnie „Zrób” do „Zgłoś” (pełna klatka z u.canvas + JSON = przypadek testowy wykrywania ramki). Bez kopii obrazu
         * (do 4096 px = dziesiątki MB obok modelu OCR): kasowane, gdy na u.canvas trafia coś innego. @type {any} */ lastShot: null,
        // celowo bez applyConstraints(focusMode) w podglądzie: przełączanie trybu restartowało autofokus i Samsung M21 nie łapał ostrości (v1.06.64)
        frozen: false, caughtId: 0, blurAt: 0, // karta złapanego wzoru: podgląd stoi; znacznik karty (spóźniony rysunek); czas ostatniego sprawdzenia ostrości
        /** @type {boolean|null} */ stillSharp: null, detected: false, /** @type {any[]} */ stillBuf: [], // wynik ostrości i wykrycia wzoru liczone raz na jedną serię nieruchomych klatek
        /** @type {Array<[number, number, number, number, string]>|null} */ words: null, /** @type {Promise<void>|null} */ wordsReady: null, // słowa strony PDF w px canvasu (etykiety „(f)”)
        /** @type {ReturnType<typeof setTimeout>|undefined} */ snapT: undefined,
        /** @type {Animation|null} */ snapAnim: null,
        /** @type {File|null} */ file: null, pageNo: 0, // otwarty PDF i numer strony (do powrotu)
        /** @type {{file: Blob, page: number, view: {z:number,px:number,py:number}, f: {x:number,y:number,w:number,h:number}, shot?: any}|null} */ last: null, // powrót: ostatni PDF (page >= 1) albo zdjęcie (page 0) w tej sesji
        /** @type {Array<{x:number,y:number,w:number,h:number}>} */ hintBoxes: [], /** @type {ReturnType<typeof setTimeout>|undefined} */ hintT: undefined, hintGen: 0,
        /** @type {ReturnType<typeof setTimeout>|undefined} */ hintMorphT: undefined,
        /** @type {typeof st.last} */ restore: null,
        resetGestures: () => {}, // ustawiane w wire(): palce i pinch od zera (palec zostawiony przy zamknięciu okna nie udaje drugiego) // powrót w toku: widok i ramka do przywrócenia po renderze strony
        /** @type {any} */ page: null, // strona PDF na scenie (render przy odczycie i ostra warstwa)
        /** @type {any} */ sharpTask: null, /** @type {ReturnType<typeof setTimeout>|undefined} */ sharpT: undefined,
        /** @type {{x0:number,y0:number,x1:number,y1:number}|null} */ sharpAt: null, // fragment obrazu (ułamki) na ostrej warstwie
        view: { z: 1, px: 0, py: 0 }, // powiększenie i przesunięcie strony/zdjęcia (js/scanner-view.js)
    };

    function resetUi(/** @type {NonNullable<typeof ui>} */ u) {
        st.token++; st.readId++; st.busy = false; st.source = null; st.shot = false; st.manualFrame = false; st.aim = null; st.macroOn = false;
        leavePdf(u); stopCamera(u); setHint(u, ''); hideLoupe(u); st.resetGestures();
        u.canvas.hidden = true; u.video.hidden = true; u.frame.hidden = true; u.empty.hidden = true;
        u.emptyHint.hidden = true; u.emptyHint.textContent = ''; u.retryCamera.hidden = true;
        u.read.disabled = true; clearBusy(u);
        hideError(u); u.input.value = '';
        if (u.debug) u.debug.box.hidden = true;
        setMode(u, 'fallback'); u.empty.hidden = true;
    }

    /** Przyciski paska zależą od trybu i od tego, czy na scenie stoi zrobione zdjęcie. */
    function setMode(/** @type {NonNullable<typeof ui>} */ u, /** @type {typeof st.mode} */ mode) {
        st.mode = mode;
        const cam = mode === 'camera', live = cam && !st.shot;
        u.bar.classList.toggle('is-live', live);
        u.shoot.hidden = !live; u.gallery.hidden = !cam;
        u.again.hidden = !(mode === 'file' || (cam && st.shot));
        u.again.textContent = cam ? 'Zrób ponownie' : st.pdf ? 'Zmień plik' : 'Zmień zdjęcie';
        u.read.hidden = st.picking || !(mode === 'file' || (cam && st.shot));
        u.otherPage.hidden = !(mode === 'file' && st.pdf && st.pdf.numPages > 1 && !st.picking);
        u.camera.hidden = mode !== 'file' || !(win.navigator.mediaDevices && win.navigator.mediaDevices.getUserMedia);
        syncReport(u);
    }
    /** „Zgłoś” → (przygotowanie PNG, ~0,3 s) → „Udostępnij”: iOS otwiera arkusz tylko zaraz po stuknięciu, a PNG tylko na żądanie */
    function syncReport(/** @type {NonNullable<typeof ui>} */ u) {
        const r = st.lastShot;
        u.report.hidden = !r || st.picking;
        u.report.textContent = !r || !r.png ? 'Zgłoś' : r.ready ? 'Udostępnij' : 'Przygotowuję…';
        u.report.disabled = !!(r && r.png && !r.ready);
    }

    const reduceMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function syncReading(/** @type {NonNullable<typeof ui>} */ u) {
        u.frame.classList.toggle('is-reading', !!(st.busy || st.autoBusy));
    }
    function syncCross(/** @type {NonNullable<typeof ui>} */ u) {
        u.cross.classList.toggle('is-dim', (!!st.snapRect || st.manualFrame) && !st.frozen);
        u.cross.classList.toggle('is-gone', !!st.frozen);
    }

    function setHint(/** @type {NonNullable<typeof ui>} */ u, /** @type {string} */ text, kind = '') {
        const h = u.hint;
        if (!text) {
            clearTimeout(st.hintMorphT);
            if (st.hintMorphAnim) { try { st.hintMorphAnim.cancel(); } catch (_) {} st.hintMorphAnim = null; }
            h.style.width = h.style.transition = '';
            h.classList.remove('is-morphing', 'is-entering');
            h.textContent = ''; h.hidden = true; st.hintKind = '';
            return;
        }
        const wasHidden = h.hidden, prevText = h.textContent || '';
        st.hintKind = kind;
        if (!wasHidden && prevText === text) return; // ten sam napis co tick: bez zbędnego resetu animacji
        clearTimeout(st.hintMorphT);
        if (st.hintMorphAnim) { try { st.hintMorphAnim.cancel(); } catch (_) {} st.hintMorphAnim = null; }
        const canMorph = !wasHidden && !reduceMotion();
        const oldW = canMorph ? h.getBoundingClientRect().width : 0;
        h.style.transition = ''; h.style.width = ''; h.classList.remove('is-morphing');
        const span = el('span', 'scanner-hint-text', text);
        h.replaceChildren(span);
        h.hidden = false;
        if (wasHidden) {
            if (!reduceMotion()) { h.classList.remove('is-entering'); void h.offsetWidth; h.classList.add('is-entering'); }
            return;
        }
        if (!canMorph || !oldW) return;
        const rect = h.getBoundingClientRect(), newW = rect.width;
        if (!newW || Math.abs(newW - oldW) < 2 || rect.height > 48) return;
        const spd = parseFloat(getComputedStyle(h).getPropertyValue('--nf-speed')) || 1;
        const morphMs = Math.max(80, Math.min(800, Math.round(220 / (spd > 0 ? spd : 1))));
        // [EN] GPU clip-path reveal zamiast animacji width (0 reflow/paint w locie)
        if (newW > oldW && typeof h.animate === 'function') {
            const dw2 = ((newW - oldW) / 2).toFixed(1);
            st.hintMorphAnim = h.animate(
                [
                    { clipPath: 'inset(0 ' + dw2 + 'px 0 ' + dw2 + 'px round 999px)' },
                    { clipPath: 'inset(0 0 0 0 round 999px)' }
                ],
                { duration: morphMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', composite: 'replace' }
            );
        }
        span.classList.add('is-swap');
        st.hintMorphT = setTimeout(() => {
            if (st.hintMorphAnim) { try { st.hintMorphAnim.cancel(); } catch (_) {} st.hintMorphAnim = null; }
            span.classList.remove('is-swap');
        }, morphMs + 30);
    }

    /** Przerywa trwającą animację FLIP dociągania ramki (np. gdy ręka/klawiatura przejmuje ramkę). */
    function cancelSnap(/** @type {NonNullable<typeof ui>} */ u) {
        clearTimeout(st.snapT);
        if (st.snapAnim) { try { st.snapAnim.cancel(); } catch (_) {} st.snapAnim = null; }
        u.frame.classList.remove('is-snapping');
    }
    /** „Łap sam” od zera: nowe pokolenie odczytu (spóźniony wynik zostanie wyrzucony), bez zapamiętanej ramki i miniatury. */
    function autoReset() {
        clearTimeout(st.reReadT);
        st.autoGen++; st.snapRect = null; st.thumb = null; st.stillSharp = null; st.detected = false; st.stillBuf = [];
        hideCaught();
        if (ui) { cancelSnap(ui); syncCross(ui); syncReading(ui); }
        if (st.catcher) st.catcher.reset();
    }
    /** Ręka wygrywa: łapanie czeka, aż obraz się ruszy (retry = „locked”), a spóźniony wynik odpada. */
    function autoHandOn() {
        clearTimeout(st.reReadT);
        if (ui && OWN_HINT(st.hintKind)) setHint(ui, '');
        st.autoGen++; st.snapRect = null; st.thumb = null; st.stillSharp = null; st.detected = false; st.stillBuf = [];
        hideCaught();
        if (ui) { cancelSnap(ui); syncCross(ui); syncReading(ui); }
        if (st.catcher) st.catcher.retry();
    }
    const AUTO_TICK_MS = 300;
    const BLUR_RECHECK_MS = 450;
    const REREAD_DELAY_MS = 60; // ~2 klatki kamery 30 fps przed 2. odczytem potwierdzającym
    // nieostry podgląd: ramka dociąga się do wzoru tylko od tej ostrości (blurScore; ~Gauss sigma 2), poniżej rozlany tusz daje złe ramki
    // (zgłoszenie 2026-12-02, Samsung M21). Odczyt dalej od BLUR_MIN. shortcut: próg z tabeli przy BLUR_MIN, nie z klatek M21 — stroić na nagraniach
    const BLUR_SNAP = 40;
    const AUTO_HINTS = { move: ['Przytrzymaj nieruchomo', 'auto'], blur: ['Nieostro — odsuń trochę telefon', 'auto'], dark: ['Za ciemno — włącz światło', 'dark'] };
    const OWN_HINT = (/** @type {string} */ k) => k === 'auto' || k === 'dark' || k === 'edge' || k === 'small';

    /** Czy urządzenie to iPhone/iPad (Safari/PWA). */
    function isIos() {
        const nav = win.navigator || {};
        const ua = String(nav.userAgent || '');
        return /iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && Number(nav.maxTouchPoints) > 1);
    }

    /** Krótka podpowiedź odblokowania aparatu dopasowana do platformy (gdy system nie wyświetla już pytania). */
    function blockedCameraHint() {
        const nav = win.navigator || {};
        const ua = String(nav.userAgent || '');
        const ios = isIos();
        const standalone = !!(win.matchMedia && win.matchMedia('(display-mode: standalone)').matches) || !!nav.standalone;
        if (ios && standalone) return 'Jeśli okno zgody nie pojawia się: zamknij aplikację z paska ostatnich i otwórz ponownie, albo sprawdź Ustawienia → Safari → Aparat. Przez przycisk poniżej możesz też od razu wybrać „Zrób zdjęcie”.';
        if (ios) return 'Jeśli okno zgody nie pojawia się: stuknij ikonę w pasku adresu → Ustawienia witryny → Aparat → Pytaj lub Zezwalaj.';
        if (/Android/i.test(ua)) return 'Przeglądarka zapamiętała blokadę. Stuknij ikonę przy adresie strony → Uprawnienia → Aparat → Zezwalaj, a potem spróbuj ponownie.';
        return 'Przeglądarka zapamiętała blokadę. Kliknij ikonę przy adresie strony → Aparat → Zezwalaj, a potem spróbuj ponownie.';
    }

    /** @param {unknown} err @param {boolean} retried */
    function cameraFallbackOpts(err, retried) {
        const name = err && typeof err === 'object' && 'name' in err ? String(/** @type {any} */ (err).name) : '';
        if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
            return { msg: 'Nie wykryto aparatu na tym urządzeniu.', hint: '', retryLabel: '', checkPerm: false };
        }
        if (name === 'NotReadableError' || name === 'TrackStartError') {
            return {
                msg: 'Aparat jest teraz używany przez inną aplikację.',
                hint: 'Zamknij drugą aplikację i spróbuj ponownie.',
                retryLabel: 'Spróbuj ponownie',
                checkPerm: false,
            };
        }
        const denied = name === 'NotAllowedError' || name === 'PermissionDeniedError' || !name;
        return {
            msg: 'Nie mam dostępu do aparatu.',
            hint: retried
                ? blockedCameraHint()
                : denied
                    ? 'Jeśli odmówiono przypadkiem, stuknij „Zapytaj ponownie o aparat” albo użyj wyboru zdjęcia (możesz tam też zrobić zdjęcie).'
                    : 'Możesz spróbować ponownie albo wybrać zdjęcie z urządzenia.',
            retryLabel: 'Zapytaj ponownie o aparat',
            checkPerm: denied && !retried,
        };
    }

    /** Brak kamery albo odmowa: komunikat, opcjonalne ponowienie i wybór pliku.
     * @param {NonNullable<typeof ui>} u @param {string} [msg] @param {{ hint?: string, retryLabel?: string, checkPerm?: boolean }} [opts] */
    function showFallback(u, msg = 'Nie mam dostępu do aparatu.', opts = {}) {
        stopCamera(u); setMode(u, 'fallback');
        const my = st.camId;
        u.video.hidden = true; u.canvas.hidden = true; u.frame.hidden = true;
        u.emptyText.textContent = msg;
        u.emptyHint.textContent = opts.hint || '';
        u.emptyHint.hidden = !opts.hint;
        const canRetry = !!(opts.retryLabel && win.navigator.mediaDevices && win.navigator.mediaDevices.getUserMedia);
        u.retryCamera.textContent = opts.retryLabel || 'Zapytaj ponownie o aparat';
        u.retryCamera.hidden = !canRetry;
        u.pick.textContent = 'Wybierz zdjęcie lub PDF';
        u.empty.hidden = false; u.pick.focus();
        if (opts.checkPerm && canRetry && win.navigator.permissions && typeof win.navigator.permissions.query === 'function') {
            win.navigator.permissions.query({ name: /** @type {PermissionName} */ ('camera') }).then((res) => {
                if (my === st.camId && st.mode === 'fallback' && !u.empty.hidden && res && res.state === 'denied') {
                    u.emptyHint.textContent = blockedCameraHint();
                    u.emptyHint.hidden = false;
                }
            }).catch(() => {});
        }
    }

    function releaseShotBuf() {
        for (const s of st.shotBuf) { s.canvas.width = s.canvas.height = 0; }
        st.shotBuf = []; st.shotBufIdx = 0;
    }

    function stopCamera(/** @type {NonNullable<typeof ui>} */ u) {
        st.camId++; st.autoBusy = false; st.sampleTick = null; st.aimOnly = false; st.drawRect = null;
        releaseShotBuf();
        autoReset(); u.cross.hidden = true; syncReading(u);
        if (st.timer) { clearInterval(st.timer); st.timer = null; }
        cancelAnimationFrame(st.raf); st.raf = 0; u.preview.hidden = true; u.preview.width = u.preview.height = 0;
        if (st.stream) { st.stream.getTracks().forEach((t) => t.stop()); st.stream = null; }
        u.video.srcObject = null; u.torch.hidden = true; st.torchOn = false; u.torch.setAttribute('aria-pressed', 'false');
        u.zoom.hidden = true; st.zoomSteps = []; st.zoomIdx = 0;
        u.macro.hidden = true;
    }

    const fmtZoom = (/** @type {number} */ z) => String(z).replace('.', ',') + '×';

    /** Ustawia powiększenie aparatu (jeśli wspierane) i aktualizuje etykietę przycisku. */
    async function applyZoom(/** @type {NonNullable<typeof ui>} */ u, /** @type {number} */ idx) {
        const track = st.stream && st.stream.getVideoTracks()[0];
        const z = st.zoomSteps[idx];
        if (!track || z == null) return;
        try {
            await track.applyConstraints({ advanced: [/** @type {any} */ ({ zoom: z })] });
            st.zoomIdx = idx;
            u.zoom.textContent = fmtZoom(z);
            u.zoom.setAttribute('aria-label', 'Powiększenie aparatu: ' + fmtZoom(z));
            releaseShotBuf();
            autoReset();
        } catch { /* urządzenie odrzuciło ograniczenie zoom */ }
    }

    /** Na iOS aparat wieloobiektywowy („Back Triple / Dual Wide”, zoom.min < 0.9) sam przełącza w locie główny obiektyw <-> makro.
     * Szuka pojedynczego głównego tylnego obiektywu („Back Camera” / „Tylny aparat”), pomijając bieżące urządzenie i multi/ultra/tele/front.
     * @param {MediaDeviceInfo[]} devices @param {string} [curId] @returns {string|null} */
    function pickSingleBackCamera(devices, curId) {
        const EXCL = /triple|dual|double|doppel|dreifach|doble|ultra|tele|macro|makro|front|przedn|truedepth|desk|biurk|blat|potr[oó]jn|podw[oó]jn/i;
        const REAR = /back|rear|tyln|r[uü]ck|arri[eè]re|traser|posterior/i;
        /** @type {Array<{ id: string, len: number }>} */ const cands = [];
        for (const d of devices) {
            if (!d || d.kind !== 'videoinput' || !d.deviceId || d.deviceId === curId) continue;
            const label = (d.label || '').trim();
            if (label && EXCL.test(label)) continue;
            const caps = typeof (/** @type {any} */ (d)).getCapabilities === 'function' ? /** @type {any} */ (d).getCapabilities() : null;
            const fm = caps && Array.isArray(caps.facingMode) ? caps.facingMode : null;
            if (fm && fm.length && !fm.includes('environment')) continue;
            if (caps && caps.zoom && typeof caps.zoom.min === 'number' && caps.zoom.min < 0.9) continue;
            if (!(fm && fm.includes('environment')) && !(label && REAR.test(label))) continue;
            cands.push({ id: d.deviceId, len: label ? label.length : 999 });
        }
        if (!cands.length) return null;
        cands.sort((a, b) => a.len - b.len);
        return cands[0].id;
    }

    /** Szuka fizycznego tylnego obiektywu ultraszerokokątnego (Makro) na iOS, bez wirtualnych multi-kamer i aparatu przedniego.
     * @param {MediaDeviceInfo[]} devices @param {string} [curId] @returns {string|null} */
    function pickUltraWideCamera(devices, curId) {
        const EXCL = /triple|dual|double|doppel|dreifach|doble|tele|front|przedn|truedepth|desk|biurk|blat|potr[oó]jn|podw[oó]jn/i;
        const REAR = /back|rear|tyln|r[uü]ck|arri[eè]re|traser|posterior/i;
        const ULTRA = /ultra|macro|makro/i;
        for (const d of devices) {
            if (!d || d.kind !== 'videoinput' || !d.deviceId || d.deviceId === curId) continue;
            const label = (d.label || '').trim();
            if (!label || EXCL.test(label) || !ULTRA.test(label)) continue;
            const caps = typeof (/** @type {any} */ (d)).getCapabilities === 'function' ? /** @type {any} */ (d).getCapabilities() : null;
            const fm = caps && Array.isArray(caps.facingMode) ? caps.facingMode : null;
            if (fm && fm.length && !fm.includes('environment')) continue;
            if (!(fm && fm.includes('environment')) && !REAR.test(label)) continue;
            return d.deviceId;
        }
        return null;
    }

    async function startCamera(/** @type {NonNullable<typeof ui>} */ u, retried = false) {
        stopCamera(u); // nigdy dwóch strumieni naraz
        leavePdf(u);
        const my = st.camId;
        st.shot = false; st.source = null; hideError(u); u.empty.hidden = true; u.canvas.hidden = true; u.video.hidden = true; u.frame.hidden = true;
        setHint(u, ''); setMode(u, 'camera'); u.shoot.disabled = true;
        const md = win.navigator.mediaDevices;
        try {
            const videoReq = (/** @type {string|null} */ id) => id
                ? { deviceId: { exact: id }, width: { ideal: 1920 }, height: { ideal: 1080 } }
                : { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } };
            const openStream = async (/** @type {string|null} */ id) => {
                try { return await md.getUserMedia({ video: videoReq(id), audio: false }); }
                catch (e) {
                    if (id) {
                        if (id === st.macroCamId) { st.macroCamId = null; st.macroOn = false; }
                        if (id === st.singleCamId) st.singleCamId = null;
                        st.camsScanned = false;
                        return await openStream(null);
                    }
                    if (e && /** @type {Error} */ (e).name === 'OverconstrainedError') return await md.getUserMedia({ video: true, audio: false });
                    throw e;
                }
            };
            const wantId = isIos() ? (st.macroOn ? st.macroCamId : st.singleCamId) : null;
            let s = await openStream(wantId);
            if (my !== st.camId) { s.getTracks().forEach((t) => t.stop()); return; }
            let track = s.getVideoTracks()[0];
            let caps = track && track.getCapabilities && track.getCapabilities();
            const isVirtualMulti = (/** @type {MediaStreamTrack|undefined} */ tr, /** @type {any} */ cp) =>
                !!((cp && cp.zoom && cp.zoom.min < 0.9) || (tr && /triple|dual|potr[oó]jn|podw[oó]jn/i.test(tr.label || '')));
            if (isIos() && (!st.camsScanned || (!st.macroOn && isVirtualMulti(track, caps))) && typeof md.enumerateDevices === 'function') {
                const curId = track && track.getSettings ? track.getSettings().deviceId : '';
                try {
                    const devs = await md.enumerateDevices();
                    if (my !== st.camId) { s.getTracks().forEach((t) => t.stop()); return; }
                    st.camsScanned = true;
                    const macroId = pickUltraWideCamera(devs, curId);
                    if (macroId) st.macroCamId = macroId;
                    if (!st.macroOn && isVirtualMulti(track, caps)) {
                        const singleId = pickSingleBackCamera(devs, curId);
                        if (singleId) {
                            s.getTracks().forEach((t) => t.stop());
                            try {
                                const s2 = await md.getUserMedia({ video: videoReq(singleId), audio: false });
                                if (my !== st.camId) { s2.getTracks().forEach((t) => t.stop()); return; }
                                const t2 = s2.getVideoTracks()[0], c2 = t2 && t2.getCapabilities && t2.getCapabilities();
                                s = s2; track = t2; caps = c2;
                                if (!isVirtualMulti(t2, c2)) st.singleCamId = singleId;
                            } catch {
                                s = await openStream(null);
                                if (my !== st.camId) { s.getTracks().forEach((t) => t.stop()); return; }
                                track = s.getVideoTracks()[0];
                                caps = track && track.getCapabilities && track.getCapabilities();
                            }
                        }
                    } else if (!st.macroOn && !isVirtualMulti(track, caps) && curId && macroId) {
                        st.singleCamId = curId;
                    }
                } catch { /* zostaje bieżący strumień */ }
            }
            st.stream = s; u.video.srcObject = s;
            if (!u.video.videoWidth) { // zamknięcie w trakcie startu (srcObject = null) wysyła „emptied”, więc obietnica nie wisi
                await new Promise((ok) => { const done = () => { u.video.removeEventListener('loadedmetadata', done); u.video.removeEventListener('emptied', done); ok(null); }; u.video.addEventListener('loadedmetadata', done); u.video.addEventListener('emptied', done); });
            }
            if (my !== st.camId) return;
            await u.video.play().catch(() => {});
            if (my !== st.camId) return;
            // system zabrał kamerę (np. inna aplikacja): w trybie podglądu wznów, inaczej ignoruj
            if (track) track.addEventListener('ended', () => { if (my === st.camId && u.dlg.open && st.mode === 'camera' && !st.shot) startCamera(u); });
            u.torch.hidden = !(caps && /** @type {any} */ (caps).torch);
            u.macro.hidden = !st.macroCamId;
            u.macro.setAttribute('aria-pressed', String(st.macroOn));
            const zc = caps && /** @type {any} */ (caps).zoom;
            if (zc && typeof zc.min === 'number' && typeof zc.max === 'number' && zc.max > zc.min) {
                const steps = [1, 1.5, 2].filter((z) => z >= zc.min - 1e-6 && z <= zc.max + 1e-6);
                if (steps.length >= 2) {
                    st.zoomSteps = steps;
                    // iPhone Pro: główny obiektyw ostrzy od ~20 cm, więc start na 1,5× (przed pokazaniem podglądu) trzyma dłoń w ostrej strefie;
                    // w trybie Makro (ultraszerokokątny) zostajemy na 1×.
                    const want15 = !st.macroOn && steps.includes(1.5) && (zc.min < 0.9 || (isIos() && !!st.singleCamId));
                    const prefer = want15 ? steps.indexOf(1.5) : 0;
                    st.zoomIdx = 0;
                    u.zoom.textContent = fmtZoom(steps[0]);
                    u.zoom.setAttribute('aria-label', 'Powiększenie aparatu: ' + fmtZoom(steps[0]));
                    u.zoom.hidden = false;
                    if (steps[prefer] !== 1) await withTimeout(applyZoom(u, prefer), 600).catch(() => {});
                    if (my !== st.camId) return;
                }
            }
            const v = u.video;
            useSource(u, { el: v, width: v.videoWidth, height: v.videoHeight, cover: true, snapshot: () => u.canvas });
            const pctx2 = /** @type {CanvasRenderingContext2D} */ (u.preview.getContext('2d'));
            let lastVideoTime = -1;
            const draw = () => {
                if (my !== st.camId) return;
                st.raf = requestAnimationFrame(draw);
                if (st.frozen) return; // karta złapanego wzoru: podgląd stoi na klatce widocznej w chwili wyniku (nie koniecznie tej odczytanej)
                if (st.source?.el !== v || v.readyState < 2) return;
                syncVideo(u); // iOS potrafi zmienić wymiary (obrót) bez zdarzenia „resize”
                // Na ekranach 90/120 Hz (np. starszy Android) nie kopiujemy tej samej klatki 30 fps kilka razy i nie wołamy getBoundingClientRect co klatkę
                if (v.currentTime === lastVideoTime && !st.loupe) return;
                lastVideoTime = v.currentTime;
                const c = st.drawRect || content(u), k = u.preview.width / Math.max(1, c.sw);
                pctx2.drawImage(v, c.x * k, c.y * k, c.w * k, c.h * k);
                if (st.loupe) drawLoupe(u); // podgląd żyje: lupa razem z nim
            };
            draw();
            if (u.debug && track) {
                let devs = '';
                if (typeof md.enumerateDevices === 'function') {
                    try {
                        const list = (await md.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => d.label || '(bez nazwy)');
                        if (list.length) devs = '\nObiektywy: ' + list.join(' | ');
                    } catch { /* brak uprawnień do listy */ }
                }
                if (my !== st.camId) return;
                st.camInfo = camInfo(track, caps) + devs; st.shotInfo = ''; u.debug.out.textContent = st.camInfo; u.debug.save.hidden = true; u.debug.box.hidden = false;
            }
            // Tryb hybrydowy (domyślny, gdy model jest już na urządzeniu): lekki celownik w WASM bez auto-OCR; „Łap sam” w Ustawieniach włącza pełny automat
            let have = false;
            try { have = !!(win.MATM0_MODELS && (await win.MATM0_MODELS.status('formulanet-s')).ready); } catch { /* brak statusu = uśpione */ }
            if (my !== st.camId) return;
            const auto = have && typeof win.matm0ScannerAuto === 'function' ? !!win.matm0ScannerAuto() && !!win.MATM0_SCAUTO : false;
            st.catcher = auto ? win.MATM0_SCAUTO.createCatcher(() => performance.now()) : null;
            st.aimOnly = have && !auto && !!win.MATM0_SCAUTO;
            u.cross.hidden = !(auto || st.aimOnly);
            u.shoot.disabled = false; u.shoot.focus();
            const pctx = win.MATM0_SCAUTO.thumbCtx(64, 36); // uśrednia przy zmniejszaniu (WebKit), inaczej szum = „ruch”
            const useShotBuf = !(track && 'ImageCapture' in win && !isIos()); // bufor klatek tam, gdzie „Zrób” bierze klatkę podglądu (m.in. iOS)
            const sampleTick = () => {
                if (my !== st.camId || st.source?.el !== u.video) return;
                pctx.drawImage(u.video, 0, 0, 64, 36);
                const d = pctx.getImageData(0, 0, 64, 36).data; let sum = 0;
                for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
                const dark = sum / (d.length / 4) < DARK_MEAN;
                if (st.catcher) { autoTick(u, d, dark); return; }
                if (st.aimOnly) { aimTick(u, d, dark, useShotBuf); return; }
                if (dark) setHint(u, 'Za ciemno — włącz światło', 'dark');
                else if (st.hintKind === 'dark') setHint(u, '');
            };
            st.sampleTick = sampleTick;
            st.timer = setInterval(sampleTick, AUTO_TICK_MS);
        } catch (e) {
            if (my === st.camId) {
                const info = cameraFallbackOpts(e, retried);
                showFallback(u, info.msg, info);
            }
        }
    }

    /** Zapisuje bieżącą klatkę wideo w 2-elementowym buforze kołowym (do wyboru najostrzejszej przy „Zrób”). */
    function pushShotBuf(/** @type {HTMLVideoElement} */ v, /** @type {Float32Array} */ thumb) {
        if (!v.videoWidth || !v.videoHeight || v.readyState < 2) return;
        const k = Math.min(1, MAX_DISPLAY / Math.max(v.videoWidth, v.videoHeight));
        const w = Math.max(1, Math.round(v.videoWidth * k)), h = Math.max(1, Math.round(v.videoHeight * k));
        let slot = st.shotBuf[st.shotBufIdx];
        if (!slot) { slot = { canvas: document.createElement('canvas'), thumb, at: 0 }; st.shotBuf[st.shotBufIdx] = slot; }
        if (slot.canvas.width !== w || slot.canvas.height !== h) { slot.canvas.width = w; slot.canvas.height = h; }
        /** @type {CanvasRenderingContext2D} */ (slot.canvas.getContext('2d')).drawImage(v, 0, 0, w, h);
        slot.thumb = thumb;
        slot.at = performance.now();
        st.shotBufIdx = (st.shotBufIdx + 1) % 2;
    }

    /** Tryb ze spustem (domyślny, styl Photomath): spokojna ramka celownika bez auto-dopasowania w podglądzie —
     * tylko detekcja ciemności i cichy bufor 2 ostatnich klatek (Zero Shutter Lag); dokładne przycięcie i odczyt po „Zrób”. */
    function aimTick(/** @type {NonNullable<typeof ui>} */ u, /** @type {Uint8ClampedArray} */ data, /** @type {boolean} */ dark, /** @type {boolean} */ useShotBuf) {
        const A = win.MATM0_SCAUTO, v = u.video;
        if (st.frozen || document.hidden || !u.dlg.open || st.shot || st.touching || !u.error.hidden || !v.videoWidth) { st.thumb = null; return; }
        const th = A.lumaThumb(data), diff = st.thumb ? A.frameDiff(st.thumb, th) : 0;
        st.thumb = th;
        if (dark) { setHint(u, 'Za ciemno — włącz światło', 'dark'); return; }
        if (st.hintKind === 'dark') setHint(u, '');
        if (useShotBuf && diff < A.MOVE_BIG) pushShotBuf(v, th);
    }

    /** Jeden tick „Łap sam” (z pętli 300 ms): ruch i ostrość -> podpowiedź; gdy obraz stoi, ramka dociąga się do wzoru pod krzyżykiem,
     * a odczyt rusza dopiero przy ostrym obrazie. */
    function autoTick(u, /** @type {Uint8ClampedArray} */ data, /** @type {boolean} */ dark) {
        const A = win.MATM0_SCAUTO, v = u.video, cat = st.catcher;
        // nic nie robimy w tle, przy otwartej karcie z wynikiem (frozen) i gdy palec trzyma ramkę
        if (!cat || st.frozen || document.hidden || !u.dlg.open || st.shot || st.touching || !u.error.hidden || !v.videoWidth) { st.thumb = null; return; }
        const th = A.lumaThumb(data), diff = st.thumb ? A.frameDiff(st.thumb, th) : 0;
        st.thumb = th;
        const W = v.videoWidth, H = v.videoHeight, c = content(u);
        const cross = { x: (c.sw / 2 - c.x) / c.w, y: (c.sh / 2 - c.y) / c.h }; // krzyżyk = środek sceny, w ułamkach klatki
        const stats = win.__scannerAutoStats; // tylko testy: liczniki kosztownych kroków
        if (diff >= A.STILL_DIFF) { st.stillSharp = null; st.detected = false; st.stillBuf = []; if (st.hintKind === 'small') setHint(u, ''); } // ruch: nowa seria
        // ciężka praca tylko gdy łapacz może czytać i nic nie czyta; po „złapane”/pauzie/„locked” liczy się sam ruch
        const heavy = (cat.state === 'idle' || cat.state === 'reading') && !st.autoBusy;
        let sharp = true, blurry = false; // w ruchu ostrość nie jest liczona (podpowiedź „ruch” ma pierwszeństwo); blurry = ten tick zmierzył nieostro
        if (diff < A.STILL_DIFF && !dark && heavy) {
            // raz na serię (iPhone: ostrość dochodzi przy stojącym telefonie, więc rozmazaną klatkę sprawdzamy co ~1,5 s), z wycinka <= 512 px
            if (st.stillSharp === null || (!st.stillSharp && performance.now() - st.blurAt >= BLUR_RECHECK_MS)) {
                st.blurAt = performance.now();
                const f = st.snapRect || st.f, bw = f.w * W, bh = f.h * H;
                if (stats) stats.blur = (stats.blur || 0) + 1;
                const score = win.MATM0_FIMG.blurScore(cropToImage(v, { x: cross.x * W - bw / 2, y: cross.y * H - bh / 2, w: bw, h: bh }, Math.min(1, 512 / Math.max(bw, bh))));
                st.stillSharp = score >= win.MATM0_FIMG.BLUR_MIN;
                blurry = !st.stillSharp && score >= BLUR_SNAP;
            }
            sharp = st.stillSharp;
        }
        const t = cat.tick({ diff, sharp, dark }), h = /** @type {Record<string, string[]>} */ (AUTO_HINTS)[t.hint];
        if (h) setHint(u, h[0], h[1]); else if (OWN_HINT(st.hintKind) && st.hintKind !== 'small') setHint(u, '');
        if (!heavy || !(t.read || blurry)) return; // nigdy drugiego odczytu przy odczycie w toku
        // nieostro (słaby aparat): ramka i tak dociąga się do wzoru — widać, że aparat go „widzi”; bez odczytu, bez podpowiedzi o kadrze
        // (co 1,5 s, razem z pomiarem ostrości), a gdy obraz się wyostrzy, odczyt bierze tę ramkę
        if (t.read && st.detected && st.snapRect) { autoRead(u); return; } // ta sama nieruchoma klatka: ramka już dociągnięta, bez ponownego wykrywania
        if (stats) stats.detect = (stats.detect || 0) + 1;
        const r = detectFormulaAt(v, cross.x, cross.y); // to samo wykrywanie co stuknięcie (okno rośnie, gdy ucina wzór)
        if (!r) { if (t.read) cat.result({ error: 'brak wzoru' }); return; } // cicho: bez karty, po 3 próbach przerwa
        const px = { x: r.x * W, y: r.y * H, w: r.w * W, h: r.h * H };
        if (!t.read && (A.touchesEdge(px, W, H) || A.tooSmall(px))) return;
        if (A.touchesEdge(px, W, H)) { setHint(u, 'Wzór wychodzi poza kadr', 'edge'); cat.result({ error: 'poza kadrem' }); return; } // liczy się do przerwy jak brak wzoru
        if (A.tooSmall(px)) { st.snapRect = null; st.stillBuf = []; cat.reset(); syncCross(u); setHint(u, 'Podejdź bliżej', 'small'); return; } // za mały w px: czyści snapRect, bez pauzy 3 s (nie miga)
        if (st.hintKind === 'small') setHint(u, '');
        const rect = { x: px.x / W, y: px.y / H, w: px.w / W, h: px.h / H };
        if (!A.keepRect(st.snapRect, cross, diff, rect)) { st.snapRect = rect; st.stillBuf = []; } // hamulec: drobne drgnięcie nie przesuwa ramki; inny rozmiar/wzór → nowa ramka
        syncCross(u);
        st.f = { ...st.snapRect }; clampFrame(st.f, c); snapFrame(u); st.detected = true;
        if (t.read) autoRead(u);
    }

    /** Bufor <= 4 ostatnich wycinków ramki z tej serii nieruchomych klatek (czyszczony przy ruchu/resecie/zmianie ramki).
     * Słabe światło (średnia < DARK_MEAN + 30) i równe wymiary: średnia (tłumi szum, pomiar noise4avg), chyba że mniej ostra od najostrzejszego (przesunięcie); inaczej najostrzejszy. */
    function bestCrop(/** @type {{data:Uint8ClampedArray,width:number,height:number}} */ crop) {
        const buf = st.stillBuf, score = win.MATM0_FIMG.blurScore;
        buf.push({ img: crop, score: score(crop) }); if (buf.length > 4) buf.shift(); // ostrość liczona raz, przy wejściu do bufora
        const d = crop.data; let sum = 0, n = 0;
        for (let i = 1; i < d.length; i += 16) { sum += d[i]; n++; } // kanał G, co 4. piksel
        const same = buf.every((b) => b.img.width === crop.width && b.img.height === crop.height);
        return win.MATM0_SCAUTO.chooseCrop(buf, same && sum / n < DARK_MEAN + 30, score); // null = nic nowego do wysłania
    }

    /** Jeden odczyt ramki „Łap sam” z bieżącej (stojącej) klatki. Wynik trafia do łapacza tylko, gdy nic się od startu nie zmieniło
     * (reset/ręka/zamknięcie/restart kamery = inne `autoGen`, inny `camId`); dopiero dwa zgodne odczyty dają kartę. */
    async function autoRead(u) {
        const cat = st.catcher, r = st.snapRect, v = u.video;
        if (st.autoBusy || !cat || !r || !v.videoWidth) return;
        const gen = st.autoGen, cam = st.camId, W = v.videoWidth, H = v.videoHeight;
        st.autoBusy = true; syncReading(u);
        let res = null, err = '';
        try {
            const c = content(u), crossY = c.h > 0 ? (c.sh / 2 - c.y) / c.h : 0.5;
            const aimY = r.h > 0 ? Math.min(1, Math.max(0, (crossY - r.y) / r.h)) : 0.5;
            const px = { x: r.x * W, y: r.y * H, w: r.w * W, h: r.h * H }, crop = bestCrop(cropToImage(v, px));
            if (!crop) { st.autoBusy = false; syncReading(u); return; } // nic nowego: czekamy na następny tick
            res = await win.MATM0_OCR.read(readCrop(v, px, { ...crop, data: crop.data.slice() }), { debug: DEBUG, aimY, second: secondOn() }); // kopia: read oddaje bufor workerowi, a bufor serii musi zostać cały
            secondDeclined(res);
        } catch (e) { err = (e && /** @type {Error} */ (e).message) || 'error'; }
        st.autoBusy = false; syncReading(u);
        if (gen !== st.autoGen || cam !== st.camId || !u.dlg.open) return; // spóźniony wynik po zamknięciu/ręce/restarcie
        if (err === 'declined') { closeDlg(u); return; }
        const okRes = res && res.expr && !res.error
            ? (res.uncertain || isValidMathSyntax(res.expr) ? res : { ...res, uncertain: true, check: 'suspect' })
            : { error: err || 'brak odczytu' };
        const out = cat.result(okRes);
        if (out.caught) { showCaught(u, out.caught); return; }
        // Po 1. udanym odczycie nie czekamy na kolejny tick interwału: po ~2 klatkach kamery bierzemy świeżą klatkę do potwierdzenia.
        if (cat.state === 'reading' && !st.frozen && !st.touching && !st.shot && st.sampleTick) {
            clearTimeout(st.reReadT);
            st.reReadT = setTimeout(() => {
                if (gen !== st.autoGen || cam !== st.camId || !u.dlg.open || st.autoBusy || !st.sampleTick) return;
                st.sampleTick();
            }, REREAD_DELAY_MS);
        }
    }

    /** Odczyt rysunkiem wzoru (ten sam co przy wyniku), „?” jako okienko □ w niepewnym miejscu; bez rysunku zostaje tekst.
     * live() = czy miejsce nadal pokazuje ten odczyt (rysunek przychodzi asynchronicznie). */
    function drawInk(/** @type {HTMLElement} */ ink, /** @type {string} */ expr, /** @type {() => boolean} */ live) {
        ink.replaceChildren(); ink.classList.remove('is-text', 'is-overflow'); ink.style.fontSize = '';
        const mk = win.matm0FormulaMarkup;
        const fx = mk ? Promise.resolve(mk(expr.replace(/\?/g, '□'))).catch(() => null) : Promise.resolve(null);
        fx.then((html) => {
            if (!live()) return;
            if (html) {
                ink.innerHTML = html;
                // Długi wzór (np. log_2(4n^2+5) - 2 log_2(8n-1)) dopasuj do szerokości, a jeśli nadal szerszy — wyrównaj do początku do przewijania
                const cw = ink.clientWidth, sw = ink.scrollWidth;
                if (cw > 0 && sw > cw + 2) {
                    const base = parseFloat(getComputedStyle(ink).fontSize) || 25.6;
                    ink.style.fontSize = Math.max(15, Math.floor(base * (cw / sw))) + 'px';
                    if (ink.scrollWidth > cw + 2) ink.classList.add('is-overflow');
                }
            } else { ink.classList.add('is-text'); ink.textContent = expr; }
        });
    }

    /** Karta złapanego wzoru: podgląd stoi, ramka błyska raz, lekka wibracja; nic nie trafia do pola bez „Wstaw”. */
    function showCaught(/** @type {NonNullable<typeof ui>} */ u, /** @type {{expr:string, uncertain:boolean, cut:boolean, otherLine:boolean, check?:string}} */ c) {
        const k = u.caught, my = ++st.caughtId, unsure = c.uncertain;
        st.frozen = true; u.shoot.disabled = true; syncCross(u); // karta decyduje: „Wstaw” albo „Jeszcze raz”
        if (OWN_HINT(st.hintKind)) setHint(u, '');
        k.box.setAttribute('aria-label', 'Złapany wzór: ' + c.expr);
        drawInk(k.ink, c.expr, () => my === st.caughtId); // karta zamknięta/zastąpiona w trakcie rysowania
        k.note.textContent = unsure ? unsureText(c.cut, c.otherLine, c.check || '') : ''; k.note.hidden = !unsure;
        k.insert.textContent = 'Wstaw'; // niepewny: znaczek „?” przy wyniku zostaje po wstawieniu
        k.again.onclick = () => autoHandOn(); // „Jeszcze raz”: karta znika, podgląd wraca, ta sama nieruchoma klatka nie łapie od nowa
        k.insert.onclick = () => commitExpr(u, c.expr, unsure ? doubtOf(c) : null, needsFix(c));
        k.box.hidden = false;
        u.frame.classList.remove('is-caught'); void u.frame.offsetWidth; u.frame.classList.add('is-caught'); // błysk 240 ms (CSS; bez animacji przy reduced motion)
        if (navigator.vibrate) navigator.vibrate(15);
        k.insert.focus({ preventScroll: true });
    }
    function hideCaught() {
        const was = st.frozen; st.frozen = false; st.caughtId++;
        if (!ui) return;
        if (was) ui.shoot.disabled = false; // „Zrób” wraca po karcie
        syncCross(ui);
        ui.caught.box.hidden = true; ui.frame.classList.remove('is-caught');
    }

    const PHOTO_MS = 3000, PHOTO_MAX = 2560; // limit czasu takePhoto (stare Androidy ostrzą ~1–2 s) i dłuższy bok zdjęcia na scenie
    const withTimeout = (/** @type {Promise<any>} */ p, /** @type {number} */ ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('limit czasu')), ms))]);

    /** ?debug=1: co aparat zgłasza (sprawdzanie telefonów Mateusza). @param {MediaStreamTrack} track @param {any} caps */
    function camInfo(track, caps) {
        const c = caps || {}, s = /** @type {any} */ (track.getSettings ? track.getSettings() : {});
        const md = /** @type {any} */ (win.navigator.mediaDevices), sup = md.getSupportedConstraints ? md.getSupportedConstraints() : {};
        const rng = (/** @type {any} */ r) => (r && r.max !== undefined ? r.min + '–' + r.max : 'brak');
        return 'Aparat: ' + s.width + 'x' + s.height + (track.label ? ' (' + track.label + ')' : '')
            + ', focusMode=' + ((c.focusMode || []).join(',') || 'brak') + ' (teraz ' + (s.focusMode || '?') + ')'
            + ', pointsOfInterest=' + (sup.pointsOfInterest ? 'tak' : 'nie') + ', focusDistance=' + rng(c.focusDistance) + ', zoom=' + rng(c.zoom)
            + ', takePhoto=' + ('ImageCapture' in win ? 'tak' : 'nie');
    }

    /** Miniatura jasności fragmentu obrazu (48x48). @param {CanvasImageSource} src */
    function thumbOf(src, /** @type {number} */ sx, /** @type {number} */ sy, /** @type {number} */ sw, /** @type {number} */ sh) {
        const ctx = win.MATM0_SCAUTO.thumbCtx(48, 48);
        ctx.drawImage(src, sx, sy, sw, sh, 0, 0, 48, 48);
        return win.MATM0_SCAUTO.lumaThumb(ctx.getImageData(0, 0, 48, 48).data);
    }

    /** Android: prawdziwe zdjęcie (autofokus, pełna rozdzielczość) zamiast klatki podglądu w u.canvas. Zdjęcie ma często szersze pole
     * (4:3 zamiast 16:9, stabilizacja przycina wideo), więc szukamy środkowego wycinka o proporcjach klatki, który z nią koreluje;
     * brak zgodności, błąd albo limit czasu = zostaje klatka. @returns {Promise<boolean>} */
    async function usePhoto(/** @type {NonNullable<typeof ui>} */ u, /** @type {MediaStreamTrack} */ track) {
        const vw = u.canvas.width, vh = u.canvas.height, va = vw / vh;
        try {
            const ic = new (/** @type {any} */ (win).ImageCapture)(track);
            /** @type {any} */ let opts = {};
            try { const pc = await withTimeout(ic.getPhotoCapabilities(), 1000); if (pc && (pc.fillLightMode || []).includes('off')) opts = { fillLightMode: 'off' }; } catch { /* bez ustawień */ } // lampa błyska na kartce
            const bmp = await createImageBitmap(await withTimeout(ic.takePhoto(opts), PHOTO_MS));
            const W = bmp.width, H = bmp.height;
            const frame = thumbOf(u.canvas, 0, 0, vw, vh);
            const bw = W / H > va ? H * va : W, bh = bw / va;
            let best = { corr: -1, s: 1 };
            for (const s of [1, 0.95, 0.9, 0.85]) {
                const corr = win.MATM0_SCAUTO.thumbCorr(frame, thumbOf(bmp, (W - bw * s) / 2, (H - bh * s) / 2, bw * s, bh * s));
                if (corr > best.corr) best = { corr, s };
            }
            const info = 'takePhoto ' + W + 'x' + H + ', zgodność ' + best.corr.toFixed(2) + ', skala ' + best.s;
            if (best.corr < win.MATM0_SCAUTO.PHOTO_MATCH) { bmp.close(); st.shotInfo = 'Zdjęcie: klatka podglądu (' + info + ')'; return false; }
            const sw = bw * best.s, sh = bh * best.s, k = Math.min(1, PHOTO_MAX / Math.max(sw, sh));
            u.canvas.width = Math.max(1, Math.round(sw * k)); u.canvas.height = Math.max(1, Math.round(sh * k));
            /** @type {CanvasRenderingContext2D} */ (u.canvas.getContext('2d')).drawImage(bmp, (W - sw) / 2, (H - sh) / 2, sw, sh, 0, 0, u.canvas.width, u.canvas.height);
            bmp.close(); st.shotInfo = 'Zdjęcie: ' + info;
            return true;
        } catch (e) {
            st.shotInfo = 'Zdjęcie: klatka podglądu (' + ((e && /** @type {Error} */ (e).message) || 'błąd') + ')';
            return false;
        }
    }

    /** Zrób: klatka do canvasa, kamera stoi PRZED odczytem (pamięć iPhone'a). Gdy ramka nie była złapana ani ustawiona ręcznie,
     * dociąga ją do wzoru ze środka zdjęcia i czyta; gdy w środku pusto, zostawia stałe podświetlenia wykrytych wzorów do stuknięcia. */
    async function shoot(/** @type {NonNullable<typeof ui>} */ u) {
        const v = u.video;
        if (st.mode !== 'camera' || st.shot || st.frozen || st.source?.el !== v || !v.videoWidth) return;
        const k = Math.min(1, MAX_DISPLAY / Math.max(v.videoWidth, v.videoHeight));
        st.lastShot = null; // u.canvas dostaje nowe zdjęcie
        u.canvas.width = Math.max(1, Math.round(v.videoWidth * k)); u.canvas.height = Math.max(1, Math.round(v.videoHeight * k));
        /** @type {CanvasRenderingContext2D} */ (u.canvas.getContext('2d')).drawImage(v, 0, 0, u.canvas.width, u.canvas.height); // klatka z chwili stuknięcia (zapas)
        const f = { ...st.f }, manual = st.manualFrame, keptSnap = !!st.snapRect && st.stillSharp === true;
        const track = st.stream && st.stream.getVideoTracks()[0], my = st.camId;
        st.shotInfo = 'Zdjęcie: klatka podglądu';
        // Jeśli mamy świeże klatki z tej samej sceny w buforze (np. iOS), wybierz najostrzejszą (Zero Shutter Lag — niweluje drgnięcie palca przy kliknięciu)
        if (st.shotBuf.length && win.MATM0_FIMG && win.MATM0_SCAUTO) {
            const rPx = (/** @type {HTMLCanvasElement} */ cv) => ({ x: f.x * cv.width, y: f.y * cv.height, w: f.w * cv.width, h: f.h * cv.height });
            // „ta sama scena” = ten sam obszar ramki, nie cały kadr: przesunięty wzór albo linijka niżej prawie nie zmienia
            // miniatury całej strony, a starsza (ostrzejsza) klatka wygrywała z innym wzorem pod ramką (e2e „po przesunięciu wzoru”)
            const tc = win.MATM0_SCAUTO.thumbCtx(64, 36);
            const regionT = (/** @type {HTMLCanvasElement} */ cv) => {
                const r = rPx(cv); tc.drawImage(cv, r.x, r.y, Math.max(1, r.w), Math.max(1, r.h), 0, 0, 64, 36);
                return win.MATM0_SCAUTO.lumaThumb(tc.getImageData(0, 0, 64, 36).data);
            };
            const now = performance.now(), curT = regionT(u.canvas);
            const scoreOf = (/** @type {HTMLCanvasElement} */ cv) => {
                const r = rPx(cv);
                return win.MATM0_FIMG.blurScore(cropToImage(cv, r, Math.min(1, 512 / Math.max(r.w, r.h))));
            };
            let bestCv = u.canvas, bestScore = scoreOf(u.canvas), pickedBuf = false;
            for (const s of st.shotBuf) {
                if (now - s.at > 800 || s.canvas.width !== u.canvas.width || s.canvas.height !== u.canvas.height) continue;
                if (win.MATM0_SCAUTO.frameDiff(curT, regionT(s.canvas)) >= win.MATM0_SCAUTO.STILL_DIFF * 1.5) continue;
                const sc = scoreOf(s.canvas);
                if (sc > bestScore) { bestScore = sc; bestCv = s.canvas; pickedBuf = true; }
            }
            if (pickedBuf) {
                /** @type {CanvasRenderingContext2D} */ (u.canvas.getContext('2d')).drawImage(bestCv, 0, 0);
                st.shotInfo = 'Zdjęcie: najostrzejsza klatka z bufora';
            }
            releaseShotBuf();
        }
        // przy włączonej latarce klatka jest dobra, a zdjęcie potrafi przełączyć lampę; na iOS podgląd wideo jest ostry,
        // a 12 MP bitmapa z ImageCapture obok modelu OCR potrafi przekroczyć limit RAM i zabić worker
        if (track && 'ImageCapture' in win && !st.torchOn && !isIos()) {
            st.frozen = true; u.shoot.disabled = true; syncCross(u); setHint(u, 'Robię zdjęcie…', 'shot'); // podgląd stoi: widać, co zostanie odczytane
            await usePhoto(u, track);
            st.frozen = false;
            if (my !== st.camId || !u.dlg.open) return; // zamknięte albo restart kamery w trakcie
        }
        stopCamera(u); st.shot = true; setHint(u, ''); setMode(u, 'camera');
        const shotCam = st.camId;
        useSource(u, { el: u.canvas, width: u.canvas.width, height: u.canvas.height, snapshot: () => u.canvas }, { hints: false });
        st.f = f; layout(u); // frakcje obrazu: ten sam wycinek, choć scena pokazuje teraz całe zdjęcie
        const startRead = async () => {
            if (win.MATM0_FIMG && win.MATM0_FIMG.releaseWasm) win.MATM0_FIMG.releaseWasm(); // zwolnij bufory WASM strony przed startem workera ONNX (pamięć iOS)
            if (isIos()) {
                // Krótki oddech (60 ms, w trakcie animacji ramki), żeby WebKit na iOS zwolnił bufory wideo kamery przed alokacją ONNX
                await new Promise((r) => setTimeout(r, 60));
                if (shotCam !== st.camId || !u.dlg.open || !st.shot) return;
            }
            doRead(u, true);
        };
        const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
        // ułamki klatki (0–1); celownik = środek ramki podglądu, w nim szuka detectFormulaAt
        st.lastShot = { at: new Date().toISOString(), version: win.APP_VERSION || '', canvas: { w: u.canvas.width, h: u.canvas.height }, source: st.shotInfo, aim: { x: cx, y: cy }, frameBefore: f, manual, keptSnap, box: null, read: null, png: null, ready: false };
        syncReport(u);
        if (manual) { fitToFrame(u); startRead(); return; }
        // Na wybranej klatce (z bufora, bieżącej albo takePhoto) zawsze przeliczamy ramkę w WASM (~3 ms):
        // dopasowanie co do piksela po kliknięciu „Zrób” (bez skakania ramki w podglądzie).
        let aimPt = { x: cx, y: cy };
        let box = detectFormulaAt(u.canvas, cx, cy);
        if (!box && Math.hypot(cx - 0.5, cy - 0.5) > 0.02) {
            box = detectFormulaAt(u.canvas, 0.5, 0.5);
            if (box) aimPt = { x: 0.5, y: 0.5 };
        }
        st.lastShot.box = box;
        if (box) {
            st.f = box; st.aim = aimPt; clampFrame(st.f, content(u)); snapFrame(u); fitToFrame(u);
            startRead();
        } else if (keptSnap) {
            st.aim = aimPt;
            fitToFrame(u);
            startRead();
        } else {
            showHints(u, { persist: true });
        }
    }

    function clearBusy(/** @type {NonNullable<typeof ui>} */ u) {
        st.busy = false; u.read.removeAttribute('aria-busy'); u.read.classList.remove('is-busy'); syncReading(u);
    }

    /** Domyślna ramka: 80% x 25% sceny, na środku, przecięta z widocznym obrazem (krótki obraz dostaje cały). */
    function defaultFrame(/** @type {NonNullable<typeof ui>} */ u) {
        const s = u.stage.getBoundingClientRect(), c = content(u);
        const fw = 0.8 * s.width, fh = 0.25 * s.height;
        let x0 = (s.width - fw) / 2, x1 = x0 + fw, y0 = (s.height - fh) / 2, y1 = y0 + fh;
        if (st.source && st.source.cover) { // kamera: sama ramka 80% x 25% sceny, bez reguły „cały obraz”
            return { x: (x0 - c.x) / c.w, y: (y0 - c.y) / c.h, w: fw / c.w, h: fh / c.h };
        }
        // Obraz niższy niż ramka albo szeroki pasek (>= 1,9:1, szerszy niż każde zdjęcie) to już przycięty wzór: bierz cały, nie obcinaj.
        if (c.h <= fh || c.w / c.h >= 1.9) { x0 = c.x; x1 = c.x + c.w; y0 = c.y; y1 = c.y + c.h; }
        x0 = Math.max(x0, c.x); x1 = Math.min(x1, c.x + c.w); y0 = Math.max(y0, c.y); y1 = Math.min(y1, c.y + c.h);
        return { x: (x0 - c.x) / c.w, y: (y0 - c.y) / c.h, w: (x1 - x0) / c.w, h: (y1 - y0) / c.h };
    }

    /** Obraz przy 1x dla js/scanner-view.js (contain z marginesem PAD). */
    function viewBase(/** @type {NonNullable<typeof ui>} */ u) {
        const s = u.stage.getBoundingClientRect(), src = /** @type {NonNullable<typeof st.source>} */ (st.source);
        const k = Math.min((s.width - 2 * PAD) / src.width, (s.height - 2 * PAD) / src.height);
        return { bw: src.width * k, bh: src.height * k, sw: s.width, sh: s.height, pad: PAD };
    }
    /** Zmiana widoku (gest): nowy widok, ramka i strona przerysowane. */
    function setView(/** @type {NonNullable<typeof ui>} */ u, /** @type {{z:number,px:number,py:number}} */ v) { st.view = v; layout(u); scheduleSharp(u); }
    const zoomable = () => !!st.source && !st.source.cover && !st.picking;

    /** Prostokąt widocznego obrazu w pikselach sceny (object-fit: contain, więc z marginesami). */
    function content(/** @type {NonNullable<typeof ui>} */ u) {
        const s = u.stage.getBoundingClientRect(), src = st.source;
        if (!src) return { x: 0, y: 0, w: s.width, h: s.height, left: s.left, top: s.top, sw: s.width, sh: s.height, x0: 0, x1: 1, y0: 0, y1: 1 };
        // contain (zdjęcie): obraz w całości, z marginesami. cover (kamera): obraz większy od sceny, przycięty z boków albo z góry i dołu.
        const k = src.cover ? Math.max(s.width / src.width, s.height / src.height) : Math.min((s.width - 2 * PAD) / src.width, (s.height - 2 * PAD) / src.height);
        if (!src.cover && st.view.z !== 1) { // powiększone zdjęcie/strona: ramka tylko w widocznej części (jak przy kamerze)
            const r = win.MATM0_SCANVIEW.rectOf(st.view, viewBase(u));
            return { ...r, left: s.left, top: s.top, sw: s.width, sh: s.height,
                x0: Math.max(0, (PAD - r.x) / r.w), x1: Math.min(1, (s.width - PAD - r.x) / r.w), y0: Math.max(0, (PAD - r.y) / r.h), y1: Math.min(1, (s.height - PAD - r.y) / r.h) };
        }
        const w = src.width * k, h = src.height * k, x = (s.width - w) / 2, y = (s.height - h) / 2;
        // dozwolony zakres ramki (ułamki obrazu): cały obraz dla contain, widoczna scena z PAD dla cover
        const lim = src.cover
            ? { x0: (PAD - x) / w, x1: (s.width - PAD - x) / w, y0: (PAD - y) / h, y1: (s.height - PAD - y) / h }
            : { x0: 0, x1: 1, y0: 0, y1: 1 };
        return { x, y, w, h, left: s.left, top: s.top, sw: s.width, sh: s.height, ...lim };
    }

    /** Obrót telefonu zamienia wymiary strumienia: nowy kształt klatki, więc ramka od nowa. Wymiary zawsze bieżące z <video>. */
    function syncVideo(/** @type {NonNullable<typeof ui>} */ u) {
        const v = u.video, src = st.source;
        if (!src || src.el !== v || !v.videoWidth || (src.width === v.videoWidth && src.height === v.videoHeight)) return;
        src.width = v.videoWidth; src.height = v.videoHeight;
        autoReset(); st.manualFrame = false; st.f = defaultFrame(u); layout(u);
    }

    function layout(/** @type {NonNullable<typeof ui>} */ u) {
        const c = content(u), f = st.f;
        u.stage.classList.toggle('is-zoomable', zoomable()); // touch-action: none tylko na stronie/zdjęciu, nie na liście stron
        u.hints.querySelectorAll('.scanner-formula-hint').forEach((/** @type {any} */ d, /** @type {number} */ i) => { const b = st.hintBoxes[i]; if (b)
            Object.assign(d.style, { left: c.x + b.x * c.w - 2 + 'px', top: c.y + b.y * c.h - 2 + 'px', width: b.w * c.w + 4 + 'px', height: b.h * c.h + 4 + 'px' }); }); // obwódka obok tuszu, nie na nim
        if (st.sharpAt && !u.sharp.hidden) { const a = st.sharpAt; // ostra warstwa jedzie razem z obrazem (te same ułamki)
            Object.assign(u.sharp.style, { left: c.x + a.x0 * c.w + 'px', top: c.y + a.y0 * c.h + 'px', width: (a.x1 - a.x0) * c.w + 'px', height: (a.y1 - a.y0) * c.h + 'px' }); }
        Object.assign(/** @type {HTMLElement} */ (st.source ? st.source.el : u.canvas).style, { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px' });
        if (st.source && st.source.cover) { // podgląd = cała scena; bufor w pikselach ekranu (najwyżej 2x)
            st.drawRect = { x: c.x, y: c.y, w: c.w, h: c.h, sw: c.sw };
            Object.assign(u.preview.style, { left: '0px', top: '0px', width: c.sw + 'px', height: c.sh + 'px' });
            const dpr = Math.min(2, window.devicePixelRatio || 1), pw = Math.max(1, Math.round(c.sw * dpr)), ph = Math.max(1, Math.round(c.sh * dpr));
            if (u.preview.width !== pw || u.preview.height !== ph) { u.preview.width = pw; u.preview.height = ph; }
        }
        Object.assign(u.frame.style, { left: c.x + f.x * c.w + 'px', top: c.y + f.y * c.h + 'px', width: f.w * c.w + 'px', height: f.h * c.h + 'px' });
    }

    /** @param {{x:number,y:number,w:number,h:number}} f @param {{w:number,h:number,x0:number,x1:number,y0:number,y1:number}} c */
    function clampFrame(f, c) {
        const mw = Math.min(1, MIN_W / c.w), mh = Math.min(1, MIN_H / c.h);
        f.w = Math.min(c.x1 - c.x0, Math.max(mw, f.w)); f.h = Math.min(c.y1 - c.y0, Math.max(mh, f.h));
        f.x = Math.min(c.x1 - f.w, Math.max(c.x0, f.x)); f.y = Math.min(c.y1 - f.h, Math.max(c.y0, f.y));
    }

    /** Przesuwa narożnik (dx, dy w px sceny); przeciwległy zostaje. */
    function dragCorner(/** @type {NonNullable<typeof ui>} */ u, /** @type {string} */ corner, /** @type {typeof st.f} */ start, dx, dy) {
        const c = content(u), west = corner[1] === 'w', north = corner[0] === 'n';
        const fx = dx / c.w, fy = dy / c.h, mw = Math.min(1, MIN_W / c.w), mh = Math.min(1, MIN_H / c.h);
        let x0 = start.x, x1 = start.x + start.w, y0 = start.y, y1 = start.y + start.h;
        if (west) x0 = Math.min(x1 - mw, Math.max(c.x0, x0 + fx)); else x1 = Math.max(x0 + mw, Math.min(c.x1, x1 + fx));
        if (north) y0 = Math.min(y1 - mh, Math.max(c.y0, y0 + fy)); else y1 = Math.max(y0 + mh, Math.min(c.y1, y1 + fy));
        st.f = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        st.manualFrame = true; st.aim = null;
        cancelSnap(u); syncCross(u);
        if (st.hintBoxes.length) clearHints(u);
        if (st.hintKind === 'pick') setHint(u, '');
        layout(u);
    }

    // Lupa nad palcem (dotyk): palec zasłania róg albo środek ramki, który właśnie ustawiamy.
    // Lekkie powiększenie — chodzi o odsłonięcie, nie o zoom. st.loupe = punkt w px sceny + czy to róg.
    const LOUPE = 96, LOUPE_ZOOM = 1.4, LOUPE_LIFT = 70;
    function drawLoupe(/** @type {NonNullable<typeof ui>} */ u) {
        const L = st.loupe, src = st.source; if (!L || !src) return;
        const c = content(u), cv = u.loupe, dpr = Math.min(2, window.devicePixelRatio || 1), n = Math.round(LOUPE * dpr);
        if (cv.width !== n) { cv.width = n; cv.height = n; }
        const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')), z = LOUPE_ZOOM * dpr, half = LOUPE / 2 / LOUPE_ZOOM;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = getComputedStyle(u.stage).backgroundColor; ctx.fillRect(0, 0, n, n);
        // z px sceny do px lupy: (s − punkt) · z + środek
        ctx.setTransform(z, 0, 0, z, n / 2 - L.x * z, n / 2 - L.y * z);
        if (src.cover) { const k = u.preview.width / Math.max(1, c.sw); ctx.drawImage(u.preview, (L.x - half) * k, (L.y - half) * k, 2 * half * k, 2 * half * k, L.x - half, L.y - half, 2 * half, 2 * half); }
        else ctx.drawImage(u.canvas, c.x, c.y, c.w, c.h);
        const f = st.f, fx = c.x + f.x * c.w, fy = c.y + f.y * c.h, fw = f.w * c.w, fh = f.h * c.h;
        ctx.beginPath(); ctx.rect(L.x - half, L.y - half, 2 * half, 2 * half); ctx.rect(fx, fy, fw, fh);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)'; ctx.fill('evenodd'); // to samo przyciemnienie co wokół ramki
        ctx.lineWidth = 2 / LOUPE_ZOOM; ctx.strokeStyle = getComputedStyle(u.frame).borderTopColor; ctx.strokeRect(fx, fy, fw, fh);
        if (L.corner) { // krzyżyk dokładnie w rogu
            const a = 7 / LOUPE_ZOOM; ctx.beginPath(); ctx.moveTo(L.x - a, L.y); ctx.lineTo(L.x + a, L.y); ctx.moveTo(L.x, L.y - a); ctx.lineTo(L.x, L.y + a);
            ctx.lineWidth = 1.5 / LOUPE_ZOOM; ctx.strokeStyle = '#fff'; ctx.stroke();
        }
    }
    /** Ustawia lupę: px, py = palec w px sceny; róg ramki (gdy ciągniemy róg) jest środkiem obrazu w lupie. */
    function showLoupe(/** @type {NonNullable<typeof ui>} */ u, /** @type {number} */ px, /** @type {number} */ py, /** @type {string|null} */ corner) {
        const c = content(u), f = st.f;
        st.loupe = corner
            ? { x: c.x + (f.x + (corner[1] === 'e' ? f.w : 0)) * c.w, y: c.y + (f.y + (corner[0] === 's' ? f.h : 0)) * c.h, corner: true }
            : { x: px, y: py, corner: false };
        let lx = px - LOUPE / 2, ly = py - LOUPE_LIFT - LOUPE / 2;
        if (ly < 8) { ly = Math.max(8, py - LOUPE / 2); lx = px + LOUPE / 2 + 24 > c.sw - 8 ? px - LOUPE - 40 : px + 40; } // przy górze: obok palca
        lx = Math.min(c.sw - LOUPE - 8, Math.max(8, lx));
        Object.assign(u.loupe.style, { transform: 'translate(' + lx + 'px,' + ly + 'px)' });
        u.loupe.hidden = false;
        drawLoupe(u);
    }
    function hideLoupe(/** @type {NonNullable<typeof ui>} */ u) { st.loupe = null; u.loupe.hidden = true; }

    function moveFrame(/** @type {NonNullable<typeof ui>} */ u, /** @type {typeof st.f} */ start, dx, dy) {
        const c = content(u);
        st.f = { ...start, x: start.x + dx / c.w, y: start.y + dy / c.h };
        st.manualFrame = true; st.aim = null;
        cancelSnap(u); syncCross(u);
        if (st.hintBoxes.length) clearHints(u);
        if (st.hintKind === 'pick') setHint(u, '');
        clampFrame(st.f, c); layout(u);
    }

    const isPdf = (/** @type {File} */ f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

    /** Miniatury: odłącz obserwatora, przerwij ich rendery, zwolnij canvasy. */
    function releaseThumbs(/** @type {NonNullable<typeof ui>} */ u) {
        if (st.thumbs) { st.thumbs.disconnect(); st.thumbs = null; }
        st.tasks.forEach((t) => { try { t.cancel(); } catch {} }); st.tasks = [];
        u.pages.querySelectorAll('canvas').forEach((c) => { c.width = c.height = 0; });
        u.pages.replaceChildren(); u.pages.inert = false;
    }

    function cancelPick() {
        const t = st.pickTask; st.pickTask = null;
        if (t) { try { t.task.cancel(); } catch {} t.canvas.width = t.canvas.height = 0; }
    }

    /** Zwalnia PDF: dokument, zadania renderu, miniatury (canvasy). */
    function leavePdf(/** @type {NonNullable<typeof ui>} */ u) {
        st.restore = null; st.words = null; st.wordsReady = null; st.page = null; st.file = null; st.pageNo = 0; dropSharp(u); clearHints(u);
        cancelPick(); releaseThumbs(u);
        u.pages.hidden = true; st.picking = false;
        u.title.textContent = 'Stuknij we wzór albo ustaw ramkę';
        const d = st.pdf; st.pdf = null;
        if (d) d.loadingTask.destroy().catch(() => {});
    }

    let pdfjs = null;
    /** pdf.js ładuje się dopiero przy pierwszym PDF-ie, nie przy starcie ani otwarciu skanera. */
    function loadPdfjs() {
        // łatki przed pdf.js — bez nich PDF nie otwiera się na Safari 18 (iPad 7. gen.); worker ładuje je sam (js/pdfjs-worker.mjs)
        if (!pdfjs) pdfjs = import(/** @type {string} */ (new URL('js/pdfjs-polyfills.js', document.baseURI).href))
            .then(() => import(/** @type {string} */ (new URL('vendor/pdfjs/pdf.min.mjs', document.baseURI).href))).then((m) => {
            m.GlobalWorkerOptions.workerSrc = new URL('js/pdfjs-worker.mjs', document.baseURI).href;
            return m;
        }, (e) => { pdfjs = null; throw e; });
        return pdfjs;
    }

    /** @param {File} file */
    async function loadPdf(file, /** @type {typeof st.last} */ restore = null) {
        const u = /** @type {NonNullable<typeof ui>} */ (ui);
        const my = ++st.token;
        let doc, task;
        try {
            const lib = await loadPdfjs();
            task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, useSystemFonts: true });
            doc = await task.promise;
        } catch {
            if (task) task.destroy().catch(() => {});
            if (my === st.token) showError(u, 'Nie mogę otworzyć tego PDF-u.');
            return;
        }
        if (my !== st.token) { doc.loadingTask.destroy().catch(() => {}); return; }
        leavePdf(u); stopCamera(u); st.shot = false; st.source = null; setHint(u, ''); u.video.hidden = true; st.pdf = doc; st.file = file;
        if (restore && restore.page <= doc.numPages) { st.restore = restore; /* po leavePdf, które czyści restore */ pickPage(u, restore.page); return; } // powrót: od razu ta strona
        if (doc.numPages === 1) { pickPage(u, 1); return; }
        showPicker(u);
    }

    /** Lista miniatur: każda strona renderuje się dopiero, gdy wjedzie w widok (PDF może mieć 100+ stron). */
    function showPicker(/** @type {NonNullable<typeof ui>} */ u) {
        const doc = st.pdf; if (!doc) return;
        st.picking = true; st.source = null; st.readId++; clearBusy(u);
        u.canvas.hidden = true; u.frame.hidden = true; u.empty.hidden = true; hideError(u); u.read.disabled = true;
        u.title.textContent = 'Wybierz stronę';
        u.pages.replaceChildren();
        const frag = document.createDocumentFragment();
        for (let n = 1; n <= doc.numPages; n++) {
            const b = /** @type {HTMLButtonElement} */ (el('button', 'scanner-page')); b.type = 'button'; b.dataset.page = String(n);
            b.setAttribute('aria-label', 'Strona ' + n);
            b.append(document.createElement('canvas'), el('span', 'scanner-page-label', 'Strona ' + n));
            frag.append(b);
        }
        u.pages.append(frag); u.pages.hidden = false; u.pages.scrollTop = 0;
        setMode(u, 'file');
        st.thumbs = new IntersectionObserver((entries) => {
            for (const e of entries) if (e.isIntersecting) { st.thumbs?.unobserve(e.target); renderThumb(doc, /** @type {HTMLElement} */ (e.target)); }
        }, { root: u.pages, rootMargin: '200px' });
        u.pages.querySelectorAll('.scanner-page').forEach((b) => st.thumbs?.observe(b));
        /** @type {HTMLElement|null} */ (u.pages.firstElementChild)?.focus({ preventScroll: true });
    }

    async function renderThumb(/** @type {any} */ doc, /** @type {HTMLElement} */ btn) {
        let task;
        try {
            const page = await doc.getPage(Number(btn.dataset.page));
            if (st.pdf !== doc) return;
            const vp = page.getViewport({ scale: THUMB_SCALE }), c = /** @type {HTMLCanvasElement} */ (btn.querySelector('canvas'));
            c.width = Math.round(vp.width); c.height = Math.round(vp.height);
            task = page.render({ canvas: c, viewport: vp, background: '#fff' });
            st.tasks.push(task);
            await task.promise;
        } catch { /* anulowane przy zamknięciu albo uszkodzona strona: miniatura zostaje pusta, numer widać */ }
        finally { if (task) st.tasks = st.tasks.filter((t) => t !== task); }
    }

    /** Wybrana strona: 2x (dłuższy bok <= 3000 px) na canvasie, dalej jak zdjęcie. Jeden render naraz: lista jest inert, dopóki trwa. */
    async function pickPage(/** @type {NonNullable<typeof ui>} */ u, /** @type {number} */ n, /** @type {HTMLElement|null} */ btn = null) {
        const doc = st.pdf; if (!doc) return;
        cancelPick();
        const my = ++st.token;
        u.pages.inert = true;
        if (btn) { btn.classList.add('is-busy'); btn.setAttribute('aria-busy', 'true'); }
        const c = document.createElement('canvas'); let ok = false;
        try {
            const page = await doc.getPage(n), base = page.getViewport({ scale: 1 });
            if (my !== st.token || st.pdf !== doc) return;
            const vp = page.getViewport({ scale: Math.min(PDF_SCALE, PDF_MAX_SIDE / Math.max(base.width, base.height)) });
            c.width = Math.round(vp.width); c.height = Math.round(vp.height);
            const task = page.render({ canvas: c, viewport: vp, background: '#fff' });
            st.pickTask = { task, canvas: c };
            await task.promise;
            if (my !== st.token || st.pdf !== doc) return;
            st.lastShot = null; u.canvas.width = c.width; u.canvas.height = c.height; // strona PDF zastępuje ostatnie zdjęcie
            /** @type {CanvasRenderingContext2D} */ (u.canvas.getContext('2d')).drawImage(c, 0, 0);
            ok = true;
            page.__vp = vp; st.page = page; st.pageNo = n;
            st.words = null;
            st.wordsReady = page.getTextContent().then((/** @type {any} */ tc) => { // etykiety podpunktów do odcięcia przy stuknięciu (bez czekania)
                if (my !== st.token || st.pdf !== doc) return;
                st.words = tc.items.filter((/** @type {any} */ it) => it.str && it.str.trim()).map((/** @type {any} */ it) => {
                    const [a, b, , d, e, f] = it.transform, s0 = vp.scale, h = Math.hypot(b, d) || it.height;
                    // pdf.js: (e, f) = początek linii bazowej w punktach PDF; viewport odwraca oś y
                    const [x, y] = vp.convertToViewportPoint(e, f);
                    return /** @type {[number, number, number, number, string]} */ ([x, y - h * s0, x + (it.width || Math.abs(a) * it.str.length * 0.5) * s0, y + 0.25 * h * s0, it.str.trim()]);
                });
            }).catch(() => { st.words = null; }); // brak warstwy tekstu (skan) albo błąd: podpowiedzi i etykiety bez słów
        } catch {
            if (my === st.token && st.pdf === doc) {
                showError(u, 'Nie mogę otworzyć tego PDF-u.');
                u.pages.inert = false; if (btn) { btn.classList.remove('is-busy'); btn.removeAttribute('aria-busy'); }
            }
            return;
        } finally {
            c.width = c.height = 0;
            if (st.pickTask && st.pickTask.canvas === c) st.pickTask = null;
        }
        if (!ok) return;
        releaseThumbs(u); u.pages.hidden = true; st.picking = false;
        u.title.textContent = 'Stuknij we wzór albo ustaw ramkę';
        setMode(u, 'file');
        useSource(u, { el: u.canvas, width: u.canvas.width, height: u.canvas.height, snapshot: () => u.canvas });
    }

    /** @param {Blob} file zdjęcie z galerii albo zapamiętane do powrotu (JPEG z „Zrób”) */
    async function loadFile(file, /** @type {typeof st.last} */ restore = null) {
        if (file instanceof File && isPdf(file)) return loadPdf(file);
        const u = /** @type {NonNullable<typeof ui>} */ (ui);
        const my = ++st.token;
        let bmp;
        try {
            try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } // zdjęcia z telefonu nie leżą na boku
            catch { bmp = await createImageBitmap(file); }
        } catch {
            if (my === st.token) showError(u, 'Nie mogę otworzyć tego pliku. Wybierz zdjęcie (JPG lub PNG).');
            return;
        }
        if (my !== st.token) { bmp.close(); return; }
        const k = Math.min(1, MAX_DISPLAY / Math.max(bmp.width, bmp.height));
        st.lastShot = null; // zdjęcie z galerii zastępuje ostatnie „Zrób”
        u.canvas.width = Math.max(1, Math.round(bmp.width * k)); u.canvas.height = Math.max(1, Math.round(bmp.height * k));
        const ctx = /** @type {CanvasRenderingContext2D} */ (u.canvas.getContext('2d'));
        ctx.imageSmoothingQuality = 'high'; // WebKit: bez tego duże zdjęcie zmniejszane bez uśredniania (schodki, szum)
        ctx.drawImage(bmp, 0, 0, u.canvas.width, u.canvas.height);
        bmp.close();
        leavePdf(u); stopCamera(u); st.shot = false; setHint(u, ''); setMode(u, 'file'); u.video.hidden = true;
        st.file = file; st.restore = restore; // po leavePdf, które oba czyści
        const restoring = !!restore;
        useSource(u, { el: u.canvas, width: u.canvas.width, height: u.canvas.height, snapshot: () => u.canvas });
        if (!restoring) snapFirstFrame(u);
    }

    /** Pierwsza ramka na zdjęciu dociągnięta do wzoru przy środku (zgłoszenie 2026-12-01: domyślna ramka obejmowała nagłówek
     * i pół ułamka). Bez odczytu — czyta „Odczytaj” albo stuknięcie. Nic pod środkiem, kawałek tekstu za wąski na wzór
     * albo blok wyższy niż dwie domyślne ramki (cała karta) = zostaje domyślna. */
    function snapFirstFrame(/** @type {NonNullable<typeof ui>} */ u) {
        const c = content(u), f = st.f;
        if (c.w / c.h >= 1.9 || (f.w >= 0.999 && f.h >= 0.999)) return; // już przycięty wzór: defaultFrame bierze cały obraz
        const box = detectFormulaAt(u.canvas, f.x + f.w / 2, f.y + f.h / 2);
        if (!box || box.w * c.w < 1.6 * box.h * c.h || box.h > 2 * f.h) return;
        st.f = box; clampFrame(st.f, c); layout(u); fitToFrame(u);
    }

    /** Obszar strony PDF (ułamki obrazu) wyrenderowany w skali `scale` × viewport bazowy → canvas (białe tło). */
    function renderRegion(/** @type {any} */ page, /** @type {any} */ vp0, /** @type {{x0:number,y0:number,x1:number,y1:number}} */ r, /** @type {number} */ scale, /** @type {HTMLCanvasElement} */ out) {
        const full = page.getViewport({ scale: vp0.scale * scale, rotation: vp0.rotation }); // ten sam obrót co obraz na scenie
        const x = r.x0 * full.width, y = r.y0 * full.height;
        // przesunięcie w samym viewporcie (offsetX/Y): `transform` w render() pdf.js 6 zostawiał pusty canvas
        const vp = page.getViewport({ scale: vp0.scale * scale, rotation: vp0.rotation, offsetX: -x, offsetY: -y });
        out.width = Math.max(1, Math.round((r.x1 - r.x0) * full.width)); out.height = Math.max(1, Math.round((r.y1 - r.y0) * full.height));
        return page.render({ canvas: out, viewport: vp, background: '#fff' });
    }
    /** Po 150 ms ciszy gestu: widoczny fragment strony dorysowany w rozdzielczości ekranu × powiększenie (≤ 4096 px). */
    function scheduleSharp(/** @type {NonNullable<typeof ui>} */ u) {
        clearTimeout(st.sharpT);
        if (!st.page || st.view.z <= 1) { dropSharp(u); return; }
        st.sharpT = setTimeout(() => renderSharp(u), 150);
    }
    function dropSharp(/** @type {NonNullable<typeof ui>} */ u) {
        clearTimeout(st.sharpT);
        if (st.sharpTask) { try { st.sharpTask.cancel(); } catch {} st.sharpTask = null; }
        st.sharpAt = null; u.sharp.hidden = true; u.sharp.width = u.sharp.height = 0;
    }
    async function renderSharp(/** @type {NonNullable<typeof ui>} */ u) {
        if (!st.page || st.view.z <= 1) return;
        const c = content(u), at = { x0: Math.max(0, -c.x / c.w), y0: Math.max(0, -c.y / c.h), x1: Math.min(1, (c.sw - c.x) / c.w), y1: Math.min(1, (c.sh - c.y) / c.h) };
        const dpr = Math.min(3, window.devicePixelRatio || 1), vp0 = st.page.__vp;
        // px warstwy na px obrazu bazowego: ekran × powiększenie, bok ≤ 3072 px (dwie warstwy naraz mieszczą się w limicie iOS)
        const k = Math.min(c.w * dpr / vp0.width, 3072 / ((at.x1 - at.x0) * vp0.width), 3072 / ((at.y1 - at.y0) * vp0.height));
        if (st.sharpTask) { try { st.sharpTask.cancel(); } catch {} }
        const off = document.createElement('canvas'), page = st.page;
        try {
            st.sharpTask = renderRegion(page, vp0, at, k, off);
            await st.sharpTask.promise;
        } catch { off.width = off.height = 0; return; } // anulowane nowym gestem
        if (page !== st.page) { off.width = off.height = 0; return; }
        u.sharp.width = off.width; u.sharp.height = off.height;
        /** @type {CanvasRenderingContext2D} */ (u.sharp.getContext('2d')).drawImage(off, 0, 0);
        off.width = off.height = 0;
        st.sharpTask = null; st.sharpAt = at; u.sharp.hidden = false; layout(u);
    }

    /** Podpowiedź po pokazaniu strony/zdjęcia: obramowania wykrytych wzorów przez ~1 s (albo na stałe przy persist: po „Zrób” bez wzoru w środku). */
    function showHints(/** @type {NonNullable<typeof ui>} */ u, /** @type {{persist?: boolean}} */ opts = {}) {
        clearHints(u);
        const persist = !!opts.persist;
        const src = st.source; if (!src || src.cover) return;
        if (!persist && typeof win.matm0ScannerHints === 'function' && !win.matm0ScannerHints()) return; // wyłączone w ustawieniach (persist: zawsze po „Zrób” bez wzoru w środku)
        const token = st.readId, gen = st.hintGen;
        // PDF: po wczytaniu słów (nagłówki „Obliczyć …” odsiewane), zdjęcie: po pierwszej klatce
        Promise.all([st.wordsReady, new Promise((r) => setTimeout(r, 0))]).then(() => {
            if (st.source !== src || st.readId !== token || st.hintGen !== gen) return;
            st.hintBoxes = findHintBoxes(src);
            const cls = persist ? 'scanner-formula-hint is-persistent' : 'scanner-formula-hint';
            u.hints.replaceChildren(...st.hintBoxes.map(() => el('div', cls)));
            layout(u);
            if (persist) {
                setHint(u, st.hintBoxes.length ? 'Stuknij we wzór albo ustaw ramkę' : 'Nie widzę wzoru — ustaw ramkę ręcznie', 'pick');
                return;
            }
            const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            st.hintT = setTimeout(() => clearHints(u), still ? 1000 : 1300);
        });
    }
    /** Wzory na całym obrazie (podpowiedzi) w ułamkach obrazu: bez etykiet „(a)” i linii nagłówków z warstwy tekstu PDF-u. */
    function findHintBoxes(/** @type {NonNullable<typeof st.source>} */ src) {
        const c = src.snapshot(), k = Math.min(1, Math.sqrt(TAP_WIN_PX / (c.width * c.height)));
        const img = cropToImage(c, { x: 0, y: 0, w: c.width, h: c.height }, k);
        const needClean = !st.page || !(st.words && st.words.length); // zdjęcie i skan PDF bez tekstu: cień, kratka i kropki to nie tusz
        const prose = /^[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]{4,}[:.,]?$/; // nagłówek zadania („Obliczyć granicę”), nie wzór
        const rawBoxes = needClean && win.MATM0_FIMG.detectAllFormulas
            ? win.MATM0_FIMG.detectAllFormulas(img)
            : win.MATM0_FIMG.findAllFormulas(needClean ? win.MATM0_FIMG.cleanPaper(win.MATM0_FIMG.whitenBackground(img)) : img);
        return rawBoxes
            .filter((/** @type {any} */ r) => r.w >= 1.6 * r.h) // etykiety „(a)” i numer strony są prawie kwadratowe
            .map((/** @type {any} */ r) => ({ x: r.x / img.width, y: r.y / img.height, w: r.w / img.width, h: r.h / img.height }))
            // w linii nagłówka (słowo ≥ 4 liter, np. „Obliczyć”, „Zestaw”) i nie wyższe niż ta linia = tekst, nie wzór
            .filter((/** @type {any} */ r) => !(st.words || []).some(([, y0, , y1, t]) => {
                if (!t.split(/\s+/).some((w) => prose.test(w))) return false; // pdf.js daje całe linie albo ich kawałki
                const a = y0 / c.height, b = y1 / c.height, over = Math.min(b, r.y + r.h) - Math.max(a, r.y);
                return over >= 0.5 * r.h && r.h <= 1.6 * (b - a);
            }));
    }
    function clearHints(/** @type {NonNullable<typeof ui>} */ u) { st.hintGen++; clearTimeout(st.hintT); st.hintBoxes = []; u.hints.replaceChildren(); }

    const TAP_WIN_PX = 2_000_000; // wykrywanie w oknie wokół palca; większe okno (zdjęcie 4096 px) zmniejszane
    /** Wykrywa wzór wokół punktu (fx, fy w ułamkach obrazu) z czyszczeniem papieru; zwraca ułamki obrazu albo null. */
    function detectFormulaAt(/** @type {HTMLCanvasElement|HTMLVideoElement} */ src, /** @type {number} */ fx, /** @type {number} */ fy) {
        const W = 'videoWidth' in src ? src.videoWidth : src.width, H = 'videoHeight' in src ? src.videoHeight : src.height, px = fx * W, py = fy * H;
        // okno: ±30% szerokości, ±max(15% wysokości, 300 px) — wzór i jego sąsiedzi, nie cała strona
        const dx = 0.3 * W, dy = Math.max(0.15 * H, 300);
        let wx0 = Math.max(0, Math.floor(px - dx)), wx1 = Math.min(W, Math.ceil(px + dx));
        let wy0 = Math.max(0, Math.floor(py - dy)), wy1 = Math.min(H, Math.ceil(py + dy));
        let box = null, side = { x: false, y: false };
        // wzór dotyka brzegu okna (nie zdjęcia) = okno go ucięło (zgłoszenie 2026-12-01: stuknięcie z boku długiej granicy
        // gubiło końcowe √n) — okno rośnie w tę stronę i wykrywanie od nowa
        const needClean = !st.page || !(st.words && st.words.length); // zdjęcie i skan PDF bez tekstu: cień, kratka i kropki to nie tusz
        for (let tries = 0; tries < 4; tries++) {
            const k = Math.min(1, Math.sqrt(TAP_WIN_PX / ((wx1 - wx0) * (wy1 - wy0))));
            const img = cropToImage(src, { x: wx0, y: wy0, w: wx1 - wx0, h: wy1 - wy0 }, k);
            const tx = (px - wx0) * k, ty = (py - wy0) * k;
            const r = needClean && win.MATM0_FIMG.detectFormulaAt
                ? win.MATM0_FIMG.detectFormulaAt(img, tx, ty)
                : win.MATM0_FIMG.findFormulaAt(needClean ? win.MATM0_FIMG.cleanPaper(win.MATM0_FIMG.whitenBackground(img)) : img, tx, ty);
            if (!r) break; // większe okno nic nie dało — zostaje poprzednia ramka
            const nb = { x: wx0 + r.x / k, y: wy0 + r.y / k, w: r.w / k, h: r.h / k };
            // poszerzenie w bok nie może mocno podnieść ramki (i odwrotnie): to już sklejenie z ramką karty czy sąsiadem
            if (box && ((side.x && !side.y && nb.h > 1.5 * box.h) || (side.y && !side.x && nb.w > 1.5 * box.w))) break;
            box = nb;
            const cut = win.MATM0_FIMG.edgeCut(r, img.width, img.height);
            const grow = { l: cut.l && wx0 > 0, r: cut.r && wx1 < W, t: cut.t && wy0 > 0, b: cut.b && wy1 < H };
            if (!grow.l && !grow.r && !grow.t && !grow.b) break;
            side = { x: grow.l || grow.r, y: grow.t || grow.b };
            if (grow.l) wx0 = Math.max(0, Math.floor(wx0 - dx));
            if (grow.r) wx1 = Math.min(W, Math.ceil(wx1 + dx));
            if (grow.t) wy0 = Math.max(0, Math.floor(wy0 - dy));
            if (grow.b) wy1 = Math.min(H, Math.ceil(wy1 + dy));
        }
        if (!box) return null;
        if (st.words) box = win.MATM0_FIMG.cutLabel(box, st.words); // PDF: etykieta „(f)” z warstwy tekstu
        return { x: box.x / W, y: box.y / H, w: box.w / W, h: box.h / H };
    }
    /** Stuknięcie we wzór (spec 2026-11-30-skaner-stuknij-i-zoom): ramka obejmuje wzór pod palcem i od razu odczyt.
     * Puste miejsce = tylko podpowiedź. Nowe stuknięcie w trakcie odczytu zastępuje poprzedni (readId). */
    function tapAt(/** @type {NonNullable<typeof ui>} */ u, /** @type {number} */ cx, /** @type {number} */ cy) {
        if (!st.source || st.source.cover) return;
        const c = content(u), src = st.source.snapshot();
        const fx = (cx - c.left - c.x) / c.w, fy = (cy - c.top - c.y) / c.h;
        if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
        const box = detectFormulaAt(src, fx, fy);
        if (!box) { setHint(u, 'Tu nie ma wzoru — stuknij w sam wzór', 'tap'); return; }
        if (st.hintKind === 'tap' || st.hintKind === 'pick') setHint(u, '');
        clearHints(u);
        st.f = box; st.aim = { x: fx, y: fy };
        snapFrame(u); fitToFrame(u);
        if (st.busy) { st.readId++; clearBusy(u); } // spóźniony wynik poprzedniego stuknięcia jest pomijany w doRead
        doRead(u);
    }
    /** Ramka dojeżdża do wzoru (~200 ms) przez GPU FLIP transform (0 reflowu left/top/width/height); bez animacji przy prefers-reduced-motion. */
    function snapFrame(/** @type {NonNullable<typeof ui>} */ u) {
        const before = u.frame.getBoundingClientRect();
        layout(u);
        cancelSnap(u);
        if (reduceMotion() || before.width < 4 || before.height < 4 || typeof u.frame.animate !== 'function') {
            return;
        }
        const after = u.frame.getBoundingClientRect();
        if (after.width < 4 || after.height < 4) return;
        const dx = before.left - after.left, dy = before.top - after.top;
        const sx = before.width / after.width, sy = before.height / after.height;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
        u.frame.classList.add('is-snapping');
        u.frame.style.transformOrigin = 'top left';
        st.snapAnim = u.frame.animate(
            [
                { transform: 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')' },
                { transform: 'translate3d(0,0,0) scale(1,1)' }
            ],
            { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', composite: 'replace' }
        );
        st.snapT = setTimeout(() => { u.frame.classList.remove('is-snapping'); st.snapAnim = null; }, 220);
    }

    const FIT_MS = 300;
    /** Po dociągnięciu ramki do wzoru na zdjęciu/stronie: widok płynnie dojeżdża tak, żeby mała ramka była czytelna (jak w Photomath).
     * Startuje po dojeździe ramki (is-snapping), przybliżenie w skali logarytmicznej (równe tempo); dotyk albo kółko przerywa. */
    function fitToFrame(/** @type {NonNullable<typeof ui>} */ u) {
        if (!zoomable()) return;
        const from = st.view, to = win.MATM0_SCANVIEW.fitView(from, viewBase(u), st.f), my = ++st.fitGen;
        if (to === from) return;
        if (reduceMotion()) { setView(u, to); return; }
        const run = () => {
            if (my !== st.fitGen || !u.dlg.open) return;
            const t0 = performance.now();
            const step = (/** @type {number} */ now) => {
                if (my !== st.fitGen || !u.dlg.open) return;
                const k = Math.min(1, (now - t0) / FIT_MS), e = 1 - Math.pow(1 - k, 3);
                if (k >= 1) { setView(u, to); return; }
                st.view = { z: from.z * Math.pow(to.z / from.z, e), px: from.px + (to.px - from.px) * e, py: from.py + (to.py - from.py) * e };
                layout(u); requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        };
        if (u.frame.classList.contains('is-snapping')) setTimeout(run, 220); else run();
    }

    /** Wspólne wejście dla każdego źródła (zdjęcie, później kamera i PDF). */
    function useSource(/** @type {NonNullable<typeof ui>} */ u, /** @type {NonNullable<typeof st.source>} */ src, /** @type {{hints?: boolean}} */ opts = {}) {
        st.source = src; st.readId++; st.fitGen++; st.manualFrame = false; st.aim = null; clearBusy(u);
        hideError(u); u.empty.hidden = true; u.canvas.hidden = src.el !== u.canvas; u.video.hidden = u.preview.hidden = src.el !== u.video; u.frame.hidden = false;
        u.read.disabled = false;
        st.view = { z: 1, px: 0, py: 0 }; dropSharp(u);
        st.f = defaultFrame(u);
        const back = st.restore; st.restore = null;
        if (back && src.el === u.canvas) {
            st.view = win.MATM0_SCANVIEW.clampView(back.view, viewBase(u)); st.f = { ...back.f }; scheduleSharp(u);
            if (back.shot) { st.lastShot = { ...back.shot, png: null, ready: false }; syncReport(u); } // „Zgłoś” po powrocie do zdjęcia
        }
        layout(u);
        if (opts.hints !== false) showHints(u);
        if (st.mode !== 'camera' || st.shot) u.frame.focus({ preventScroll: true });
    }

    function hideError(/** @type {NonNullable<typeof ui>} */ u) {
        u.error.hidden = true;
        u.errorDetail.hidden = true;
        u.errorDetail.open = false;
        u.errorCode.textContent = '';
    }

    function showError(/** @type {NonNullable<typeof ui>} */ u, /** @type {string} */ msg, /** @type {string} */ detail = '') {
        u.error.classList.remove('is-unsure');
        u.error.textContent = msg; u.error.hidden = false;
        if (detail) {
            u.errorCode.textContent = detail;
            u.errorDetail.open = false;
            u.errorDetail.hidden = false;
        } else {
            u.errorDetail.hidden = true;
            u.errorDetail.open = false;
            u.errorCode.textContent = '';
        }
    }

    /** @param {string} expr @param {object} [opts] @returns {HTMLTextAreaElement|null} */
    function insertExpr(expr, opts) {
        const api = win.__matm0;
        if (api && typeof api.setCalcExpression === 'function') {
            return api.setCalcExpression(expr, opts);
        }
        const field = /** @type {HTMLTextAreaElement|null} */ (document.getElementById('calcExpr'));
        if (field) { field.value = expr; field.dispatchEvent(new Event('input', { bubbles: true })); }
        return field;
    }

    /** Sprawdza wspólnym walidatorem AST (js/math-ast.js), czy odczyt OCR ma sens składniowy.
     * @param {string} expr @returns {boolean} */
    function isValidMathSyntax(expr) {
        const ast = win.MATM0_AST;
        if (ast && typeof ast.isValidMathSyntax === 'function') return ast.isValidMathSyntax(expr);
        return true;
    }

    /** Jedno miejsce na ostrzeżenia o niepewnym odczycie (okno odczytu i karta złapanego wzoru). */
    function unsureText(/** @type {boolean} */ cut, /** @type {boolean} */ other, /** @type {string} */ check) {
        // cut: model urwał koniec (np. przy „)” na krawędzi) — nawias dopisany, ale mógł zginąć np. wykładnik
        return other ? 'Środkowego wzoru nie odczytałem — to sąsiedni, sprawdź:' : check === 'root' ? 'Odczytałem — sprawdź stopień pierwiastka:' : check === 'edge' ? 'Przy wzorze jest krawędź — sprawdź pierwszy i ostatni znak:' : check === 'weak' ? 'Obraz słaby — sprawdź odczyt:' : check === 'second' ? 'Dwa modele odczytały to różnie — sprawdź:' : check === 'retry' ? 'Odczytałem dopiero za drugim podejściem — sprawdź:' :check === 'suspect' ? 'Odczytałem, ale zapis wygląda nietypowo — sprawdź:' : cut ? 'Odczytałem, ale koniec wzoru mógł się uciąć — sprawdź:' : 'Odczytałem z niepewnym miejscem (?):';
    }
    /** @typedef {{ why: string, ok: boolean, photo: any, onPhoto?: () => void }} Doubt niepewność odczytu, przypięta w app.js do działania w polu (_calcDoubt); photo = wpis st.last, onPhoto = otwarty dymek czeka na zdjęcie */
    /** @typedef {{ expr: string, cut?: boolean, otherLine?: boolean, check?: string }} Read */
    /** Brakuje znaku albo to nie ten wzór: samo spojrzenie na wynik nie wystarczy, trzeba poprawić zapis. */
    const needsFix = (/** @type {Read} */ r) => r.expr.includes('?') || !!r.cut || !!r.otherLine;
    /** Ten sam powód co na ekranie skanera, bez wstępu i dwukropka. @param {Read} r @returns {Doubt} */
    function doubtOf(r) {
        const t = unsureText(!!r.cut, !!r.otherLine, r.check || '').replace(/^Odczytałem(?:, ale| —) /, '').replace(/:$/, '.');
        return { why: t[0].toUpperCase() + t.slice(1), ok: false, photo: null };
    }

    /** Wstawia odczyt i zamyka okno; przy zapisie do poprawienia (fix) kursor stoi na „?” albo na końcu uciętego wzoru. */
    function commitExpr(/** @type {NonNullable<typeof ui>} */ u, /** @type {string} */ expr, /** @type {Doubt|null} */ doubt = null, fix = false) {
        const field = insertExpr(expr, { doubt });
        if (u.debug && !fix) { remember(doubt); return; } // diagnostyka: okno zostaje, żeby było widać odczyt
        closeDlg(u, doubt);
        if (!fix || !field) return;
        const at = expr.indexOf('?');
        field.focus();
        if (at < 0) field.setSelectionRange(expr.length, expr.length); // ucięty koniec: kursor na końcu
        else field.setSelectionRange(at, at + 1); // zaznaczony „?” — wystarczy wpisać właściwy znak
    }

    /** Odczyt do poprawienia (needsFix): pokazujemy go i wstawiamy dopiero po stuknięciu. */
    function showUnsure(/** @type {NonNullable<typeof ui>} */ u, /** @type {Read} */ r) {
        const expr = r.expr;
        showError(u, '');
        u.error.classList.add('is-unsure');
        const text = el('span', 'scanner-error-text', unsureText(!!r.cut, !!r.otherLine, r.check || ''));
        const ink = el('span', 'scanner-error-expr'); ink.setAttribute('aria-hidden', 'true');
        text.append(ink, el('span', 'sr-only', expr)); // czytnik ekranu dostaje zapis, oko — rysunek
        u.error.append(text);
        drawInk(ink, expr, () => ink.isConnected); // nowy komunikat (showError) wymienia zawartość — spóźniony rysunek nie wraca
        const fix = /** @type {HTMLButtonElement} */ (el('button', 'scanner-btn', r.cut || r.otherLine ? 'Wstaw i sprawdź' : 'Wstaw i popraw')); fix.type = 'button';
        fix.addEventListener('click', () => commitExpr(u, expr, doubtOf(r), true));
        u.error.append(fix);
    }

    /** Zamknięcie okna ze stroną PDF albo zdjęciem na scenie: zapamiętaj plik, stronę, widok i ramkę (powrót w tej sesji).
     * Zdjęcie z „Zrób” nie ma pliku: JPEG z u.canvas (kopia canvasa do 4096 px to dziesiątki MB obok modelu OCR). */
    function remember(/** @type {Doubt|null} */ doubt = null) { // doubt: odczyt z tego zdjęcia („Pokaż zdjęcie” wraca do niego, nawet gdy później wczytano inne)
        const keep = (/** @type {NonNullable<typeof st.last>} */ last, back = true) => { if (back) st.last = last; if (doubt) { doubt.photo = last; if (doubt.onPhoto) doubt.onPhoto(); } };
        const u = ui;
        if (!u || st.picking || !st.source || st.source.el !== u.canvas) return;
        const view = { ...st.view }, f = { ...st.f };
        // dane ostatniego zgłoszenia wracają razem ze zdjęciem (bez PNG — powstaje na nowo z obrazu po powrocie)
        const shot = st.lastShot ? (({ png: _p, ready: _r, ...m }) => m)(st.lastShot) : null;
        if (st.pdf) { if (st.file && st.pageNo) keep({ file: st.file, page: st.pageNo, view, f, shot }); return; }
        if (st.file) { keep({ file: st.file, page: 0, view, f, shot }); return; }
        // okno otwarte ponownie, zanim JPEG gotowy (~0,1 s): ta sesja już nie dotyczy tego zdjęcia, ale znaczek „?” dalej je pokazuje
        u.canvas.toBlob((b) => { if (b) keep({ file: b, page: 0, view, f, shot }, !u.dlg.open); }, 'image/jpeg', 0.95);
    }
    function closeDlg(/** @type {NonNullable<typeof ui>} */ u, /** @type {Doubt|null} */ doubt = null) {
        remember(doubt); st.resetGestures();
        st.token++; st.readId++; clearBusy(u); stopCamera(u); leavePdf(u);
        if (u.dlg.open) u.dlg.close();
        const o = st.opener; if (o && o.isConnected) o.focus();
    }

    /** „Dokładniejszy odczyt” (⚙️): drugi model głosuje przy zdjęciach z aparatu i galerii, przy PDF-ie nie (decyzja Mateusza 2026-12-12). */
    const secondOn = () => !st.pdf && !!(win.matm0ScannerSecond && win.matm0ScannerSecond());
    /** „Nie” w pytaniu o pobranie drugiego modelu wyłącza ustawienie (wraca się do niego w ⚙️). @param {any} res */
    function secondDeclined(res) { if (res && res.secondError === 'declined' && win.matm0SetScannerSecond) win.matm0SetScannerSecond(false); }

    async function doRead(/** @type {NonNullable<typeof ui>} */ u, /** @type {boolean} */ checkBlur = false) {
        if (st.busy || !st.source) return;
        const my = ++st.readId;
        st.busy = true; hideError(u); syncReading(u);
        clearHints(u); if (st.hintKind === 'pick' || st.hintKind === 'tap') setHint(u, '');
        u.read.setAttribute('aria-busy', 'true'); u.read.classList.add('is-busy');
        const done = () => { if (my !== st.readId) return false; clearBusy(u); return true; }; // spóźniony odczyt nie rusza nowego stanu
        try {
            const src = st.source.snapshot(), f = st.f;
            // ramka znormalizowana do widocznego obrazu = ułamek pikseli źródła (letterboxing już odjęty w content())
            // wycinek z obrazu strony 2×; render ramki z PDF-u w 3–6× czytał się gorzej (pomiar 2026-11-30: 2× 69/69, 3× 67, 4–6× 66)
            const crop = readCrop(src, { x: f.x * src.width, y: f.y * src.height, w: f.w * src.width, h: f.h * src.height });
            const aimY = st.aim && f.h > 0 ? Math.min(1, Math.max(0, (st.aim.y - f.y) / f.h)) : 0.5;
            if (checkBlur && win.MATM0_FIMG.blurScore(crop) < win.MATM0_FIMG.BLUR_MIN) setHint(u, 'Rozmazane — odsuń trochę telefon i zrób ponownie', 'blur');
            const res = await win.MATM0_OCR.read(crop, { debug: DEBUG, aimY, second: secondOn() }); // białe tło i skrawki: w workerze
            secondDeclined(res);
            if (!done()) return;
            const badSyntax = !!(res && res.expr && !res.error && !res.uncertain && !isValidMathSyntax(res.expr));
            const eff = badSyntax ? { ...res, uncertain: true, check: 'suspect' } : res;
            noteRead(eff);
            if (u.debug) showDebug(u.debug, eff);
            if (eff && eff.expr && !eff.error && eff.uncertain && needsFix(eff)) showUnsure(u, eff); // do pola dopiero po stuknięciu
            else if (eff && eff.expr && !eff.error) commitExpr(u, eff.expr, eff.uncertain ? doubtOf(eff) : null);
            else showError(u, 'Nie odczytałem wzoru. Ustaw ramkę ciaśniej wokół jednego wzoru.');
        } catch (e) {
            if (!done()) return;
            const errObj = /** @type {any} */ (e);
            const m = errObj && errObj.message;
            const detail = String((errObj && errObj.detail) || m || e || '').slice(0, 240);
            noteRead({ failed: detail || 'błąd' });
            if (u.debug) showDebug(u.debug, { failed: detail || 'błąd' }); // panel nigdy nie zostaje z poprzednim odczytem
            if (m === 'declined') closeDlg(u);
            else if (m === 'timeout') showError(u, 'Odczyt trwa za długo. Spróbuj z mniejszą ramką.', detail);
            else showError(u, 'Nie udało się uruchomić odczytu. Sprawdź połączenie i spróbuj ponownie.', detail); // pobieranie, offline, worker, silnik
        }
    }

    /** ?debug=1: surowy LaTeX, wynik tłumacza, czas i zapis obrazu, który dostał model (po białym tle i przycięciu). */
    function showDebug(/** @type {NonNullable<NonNullable<typeof ui>['debug']>} */ d, /** @type {any} */ res) {
        d.out.textContent = (res && res.failed ? 'Odczyt nieudany: ' + res.failed
            : 'LaTeX: ' + (res && res.latex || '(pusto)') + '\n'
            + (res && res.error ? 'Tłumacz: błąd — ' + res.error : 'Tłumacz: ' + (res && res.expr || '(pusto)')) + '\n'
            + 'Czas: ' + (res && res.ms) + ' ms')
            + (st.mode === 'camera' && st.camInfo ? '\n' + st.camInfo + (st.shotInfo ? '\n' + st.shotInfo : '') : '');
        d.box.hidden = false;
        const img = res && res.img;
        d.save.hidden = !img;
        d.save.onclick = img ? () => {
            const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
            /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
            c.toBlob((b) => {
                if (!b) return;
                const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'wycinek-' + Date.now() + '.png';
                document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            }, 'image/png');
        } : null;
    }

    /** Odczyt do zgłoszenia: przy „Zrób” dopisany do klatki; na stronie PDF i zdjęciu z galerii każdy odczyt to nowe zgłoszenie
     * (obraz na scenie, ramka i miejsce stuknięcia) — „Zgłoś” działa też po stuknięciu we wzór i po powrocie do zdjęcia @param {any} res */
    function noteRead(res) {
        const u = ui, shot = st.mode === 'camera' && st.shot;
        if (!shot && u && st.source && st.source.el === u.canvas) {
            const f = st.f, aim = st.aim || { x: f.x + f.w / 2, y: f.y + f.h / 2 };
            st.lastShot = { at: new Date().toISOString(), version: win.APP_VERSION || '', canvas: { w: u.canvas.width, h: u.canvas.height },
                source: st.pdf ? 'PDF, strona ' + st.pageNo : 'Zdjęcie z galerii', aim, frameBefore: null, manual: !!st.manualFrame, keptSnap: false, box: { ...f }, read: null, png: null, ready: false };
        }
        const sd = st.lastShot;
        if (!sd || !(shot || st.source && st.source.el === (u && u.canvas))) return;
        // po „Zrób” odczyt bywa ze stuknięcia w inne miejsce albo z ręcznej ramki: zapis ramki i celownika TEGO odczytu
        // (zgłoszenie 2026-12-12: ramka z „Zrób” na pustej kratce pod wzorem, a odczyt z ułamka, w który stuknięto)
        if (shot) { sd.box = { ...st.f }; if (st.aim) sd.aim = { ...st.aim }; }
        sd.read =res && res.failed ? { failed: res.failed } : res && { latex: res.latex, expr: res.expr, error: res.error, uncertain: !!res.uncertain, check: res.check || '', cut: !!res.cut, ms: res.ms, ...(res.second ? { second: res.second.latex || res.second.error || '' } : {}) };
        sd.png = null; sd.ready = false; // nowy odczyt = nowe dane w pliku
        if (ui) syncReport(ui);
    }

    /** „Zgłoś”: JEDEN plik PNG = pełne zdjęcie z „Zrób” + pasek z danymi pod spodem + JSON w bloku tEXt „matm0”. Jeden plik,
     * bo iPhone przy „Zapisz obraz” gubił osobny .json (2026-12-06); pasek zostaje, gdyby Zdjęcia przerobiły PNG.
     * Pierwsze stuknięcie robi PNG, drugie („Udostępnij”) otwiera arkusz — iOS udostępnia tylko zaraz po stuknięciu. */
    async function reportShot(/** @type {NonNullable<typeof ui>} */ u) {
        const sd = st.lastShot;
        if (!sd) return;
        if (!sd.png) {
            const { png: _p, ready: _r, ...meta } = sd;
            sd.png = shotPng(u.canvas, meta); syncReport(u);
            await sd.png;
            sd.ready = true; if (st.lastShot === sd) syncReport(u);
            return;
        }
        const png = await sd.png;
        if (!png) return;
        const name = 'klatka-' + sd.at.replace(/[:.]/g, '-') + '.png';
        const file = new File([png], name, { type: 'image/png' });
        const nav = /** @type {any} */ (navigator);
        if (nav.canShare && nav.canShare({ files: [file] })) {
            try { await nav.share({ files: [file] }); return; } catch (e) { if (e && /** @type {Error} */ (e).name === 'AbortError') return; } // anulowane = nic; inny błąd = zwykłe pobranie
        }
        const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name;
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }

    /** „Zgłoś”: klatka + pasek z danymi (px klatki) pod spodem, JSON w bloku tEXt „matm0”. @param {HTMLCanvasElement} src @param {any} meta @returns {Promise<Blob|null>} */
    function shotPng(src, meta) {
        const W = src.width, H = src.height, px = (/** @type {any} */ r) => r ? [r.x * W, r.y * H, r.w * W, r.h * H].map(Math.round).join(',') : '—';
        const rd = meta.read || {};
        const lines = [
            `${meta.version}  ${meta.at}  ${W}x${H}  ${meta.source || ''}`,
            `celownik ${Math.round(meta.aim.x * W)},${Math.round(meta.aim.y * H)}  ramka przed ${px(meta.frameBefore)}  po ${px(meta.box)}${meta.manual ? '  (ręczna)' : ''}`,
            rd.failed ? 'błąd: ' + rd.failed : `LaTeX: ${rd.latex || ''}`,
            rd.failed ? '' : `wynik: ${rd.expr || rd.error || ''}${rd.uncertain ? '  (sprawdź ' + (rd.check || (rd.cut ? 'cut' : '')) + ')' : ''}  ${rd.ms || ''} ms`,
            ...(rd.second ? [`drugi model: ${rd.second}`] : []),
        ];
        const fs = Math.max(14, Math.round(W / 42)), lh = Math.round(fs * 1.35), sh = lh * lines.length + fs;
        const c = document.createElement('canvas'); c.width = W; c.height = H + sh;
        const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
        g.drawImage(src, 0, 0);
        g.fillStyle = '#000'; g.fillRect(0, H, W, sh);
        g.fillStyle = '#fff'; g.font = `${fs}px ui-monospace, Menlo, monospace`; g.textBaseline = 'top';
        lines.forEach((t, i) => g.fillText(t, fs / 2, H + fs / 2 + i * lh, W - fs));
        // tEXt jest w Latin-1: JSON z \uXXXX zamiast polskich znaków
        const json = JSON.stringify(meta).replace(/[\u007f-￿]/g, (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
        return new Promise((ok) => c.toBlob(async (b) => ok(b && new Blob([/** @type {BlobPart} */ (pngText(new Uint8Array(await b.arrayBuffer()), 'matm0', json))], { type: 'image/png' })), 'image/png'));
    }

    /** Wstawia blok tEXt (keyword\0tekst, ASCII) przed IEND. @param {Uint8Array} png @param {string} key @param {string} text @returns {Uint8Array} */
    function pngText(png, key, text) {
        const body = new TextEncoder().encode('tEXt' + key + '\0' + text); // ASCII: 1 bajt na znak
        let crc = -1;
        for (const byte of body) { crc ^= byte; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1)); }
        const chunk = new Uint8Array(body.length + 8), v = new DataView(chunk.buffer);
        v.setUint32(0, body.length - 4); chunk.set(body, 4); v.setUint32(chunk.length - 4, (crc ^ -1) >>> 0);
        const iend = png.length - 12; // IEND: ostatnie 12 bajtów pliku z toBlob
        if (iend < 8 || String.fromCharCode(...png.subarray(iend + 4, iend + 8)) !== 'IEND') return png; // nietypowy PNG: zostaje sam pasek
        const out = new Uint8Array(png.length + chunk.length);
        out.set(png.subarray(0, iend)); out.set(chunk, iend); out.set(png.subarray(iend), iend + chunk.length);
        return out;
    }

    function wire(/** @type {NonNullable<typeof ui>} */ u) {
        u.close.addEventListener('click', () => closeDlg(u));
        u.dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDlg(u); }); // Escape
        u.dlg.addEventListener('close', () => { remember(); st.token++; stopCamera(u); leavePdf(u); if (win.MATM0_FIMG && win.MATM0_FIMG.releaseWasm) win.MATM0_FIMG.releaseWasm(); if (win.MATM0_OCR) win.MATM0_OCR.idle(); });
        const choose = () => u.input.click();
        u.pick.addEventListener('click', choose); u.gallery.addEventListener('click', choose);
        u.retryCamera.addEventListener('click', () => startCamera(u, true));
        u.again.addEventListener('click', () => { if (st.mode === 'camera') startCamera(u); else choose(); });
        u.report.addEventListener('click', () => { reportShot(u); });
        u.shoot.addEventListener('click', () => shoot(u));
        u.otherPage.addEventListener('click', () => showPicker(u));
        u.camera.addEventListener('click', () => { st.last = null; st.token++; leavePdf(u); st.source = null; u.canvas.hidden = true; u.frame.hidden = true; startCamera(u); });
        u.pages.addEventListener('click', (e) => {
            const b = /** @type {HTMLElement} */ (e.target).closest('.scanner-page');
            if (b && !u.pages.inert) pickPage(u, Number(/** @type {HTMLElement} */ (b).dataset.page), /** @type {HTMLElement} */ (b));
        });
        u.torch.addEventListener('click', async () => {
            const track = st.stream && st.stream.getVideoTracks()[0]; if (!track) return;
            const on = !st.torchOn;
            try { await track.applyConstraints({ advanced: [/** @type {any} */ ({ torch: on })] }); st.torchOn = on; u.torch.setAttribute('aria-pressed', String(on)); } catch {}
        });
        u.zoom.addEventListener('click', () => {
            if (st.zoomSteps.length < 2) return;
            applyZoom(u, (st.zoomIdx + 1) % st.zoomSteps.length);
        });
        u.macro.addEventListener('click', () => {
            if (!st.macroCamId || st.mode !== 'camera' || st.shot || st.frozen) return;
            st.macroOn = !st.macroOn;
            u.macro.setAttribute('aria-pressed', String(st.macroOn));
            startCamera(u);
        });
        // Ukryta karta: kamera stoi (bateria, pamięć); po powrocie wraca podgląd, o ile okno nadal czeka na kadr.
        document.addEventListener('visibilitychange', () => {
            if (!u.dlg.open || st.mode !== 'camera' || st.shot) return;
            if (document.visibilityState === 'hidden') { stopCamera(u); st.source = null; u.frame.hidden = true; u.shoot.disabled = true; }
            else if (!st.stream) startCamera(u);
        });
        u.input.addEventListener('change', () => { const f = u.input.files && u.input.files[0]; if (f) { st.last = null; loadFile(f); } });
        u.read.addEventListener('click', () => doRead(u));
        new ResizeObserver(() => {
            if (!st.source) return;
            if (st.source.cover) { autoReset(); clampFrame(st.f, content(u)); } // obrót: scena ma inny kształt, ramka musi zostać w widocznej części
            else if (zoomable()) st.view = win.MATM0_SCANVIEW.clampView(st.view, viewBase(u));
            layout(u);
        }).observe(u.stage);
        u.video.addEventListener('resize', () => syncVideo(u));
        u.video.addEventListener('loadedmetadata', () => syncVideo(u));

        // Przeciąganie: ramka = przesunięcie, uchwyt = zmiana rozmiaru. touch-action: none tylko tu.
        /** @type {null | { id: number, x: number, y: number, start: typeof st.f, corner: string|null, touch: boolean }} */ let drag = null;
        u.frame.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            if (drag) return; // drugi palec na ramce = powiększanie (scena), nie nowe przeciąganie
            const h = /** @type {HTMLElement} */ (e.target).closest('.scanner-handle');
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: { ...st.f }, corner: h ? /** @type {HTMLElement} */ (h).dataset.corner || null : null, touch: e.pointerType !== 'mouse' };
            u.frame.setPointerCapture(e.pointerId);
            st.touching = true; autoHandOn();
            e.preventDefault();
            if (drag.touch) { const s = u.stage.getBoundingClientRect(); showLoupe(u, e.clientX - s.left, e.clientY - s.top, drag.corner); }
        });
        u.frame.addEventListener('pointermove', (e) => {
            if (!drag || e.pointerId !== drag.id || pinch) return; // dwa palce = powiększanie, ramka stoi
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (drag.corner) dragCorner(u, drag.corner, drag.start, dx, dy); else moveFrame(u, drag.start, dx, dy);
            if (drag.touch) { const s = u.stage.getBoundingClientRect(); showLoupe(u, e.clientX - s.left, e.clientY - s.top, drag.corner); }
        });
        const end = (/** @type {PointerEvent} */ e) => { if (drag && e.pointerId === drag.id) { drag = null; st.touching = false; hideLoupe(u); } };
        u.frame.addEventListener('pointerup', end); u.frame.addEventListener('pointercancel', end);

        // Strona/zdjęcie (spec 2026-11-30-skaner-stuknij-i-zoom): dwa palce = powiększenie z przesuwaniem (także na ramce),
        // jeden palec poza ramką = przesuwanie przy powiększeniu, krótkie stuknięcie = wzór pod palcem (tapAt), kółko = zoom.
        const V = () => win.MATM0_SCANVIEW;
        /** @type {Map<number, {x:number,y:number,t:number,sx:number,sy:number,onFrame:boolean,onHandle:boolean,multi:boolean,v0:{z:number,px:number,py:number}}>} */
        const pts = new Map();
        /** @type {null | { d0: number, mx: number, my: number, v0: {z:number,px:number,py:number} }} */ let pinch = null;
        const local = (/** @type {number} */ x, /** @type {number} */ y) => { const r = u.stage.getBoundingClientRect(); return { x: x - r.left, y: y - r.top }; };
        const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
        u.stage.addEventListener('pointerdown', (e) => {
            st.fitGen++; // ręka przejmuje widok
            if (!zoomable() || (e.button !== 0 && e.pointerType === 'mouse')) return;
            const onFrame = !!(/** @type {HTMLElement} */ (e.target).closest('.scanner-frame')), onHandle = !!(/** @type {HTMLElement} */ (e.target).closest('.scanner-handle'));
            if (st.hintKind === 'tap') setHint(u, ''); // „Tu nie ma wzoru” znika przy następnym dotknięciu
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, sx: e.clientX, sy: e.clientY, onFrame, onHandle, multi: false, v0: st.view });
            if (!onFrame) try { u.stage.setPointerCapture(e.pointerId); } catch { /* palec już puszczony */ }
            if (pts.size === 2) {
                pts.forEach((p) => { p.multi = true; });
                if (drag) { st.f = drag.start; drag = null; st.touching = false; hideLoupe(u); layout(u); } // ramka wraca na miejsce sprzed drugiego palca
                const g = two(), m = local(g.mx, g.my);
                pinch = { d0: Math.max(1, g.d), mx: m.x, my: m.y, v0: st.view };
            }
        });
        u.stage.addEventListener('pointermove', (e) => {
            const p = pts.get(e.pointerId); if (!p) return;
            p.x = e.clientX; p.y = e.clientY;
            if (pinch && pts.size >= 2) {
                const g = two(), m = local(g.mx, g.my), b = viewBase(u);
                setView(u, V().pan(V().zoomAt(pinch.v0, g.d / pinch.d0, pinch.mx, pinch.my, b), m.x - pinch.mx, m.y - pinch.my, b));
            } else if (pts.size === 1 && !p.onFrame && !p.multi && st.view.z > 1 && Math.hypot(p.x - p.sx, p.y - p.sy) >= V().TAP_PX) {
                setView(u, V().pan(p.v0, p.x - p.sx, p.y - p.sy, viewBase(u)));
            }
        });
        const lift = (/** @type {PointerEvent} */ e) => {
            const p = pts.get(e.pointerId); if (!p) return;
            pts.delete(e.pointerId);
            if (pts.size < 2) pinch = null;
            if (pts.size === 1) { const q = [...pts.values()][0]; q.sx = q.x; q.sy = q.y; q.v0 = st.view; q.multi = false; q.t = -1e9; } // po pinchu jeden palec przesuwa od nowa (i nie jest stuknięciem)
            if (e.type === 'pointerup' && !p.multi && !p.onHandle && V().classify({ x: p.sx, y: p.sy, t: p.t }, { x: e.clientX, y: e.clientY, t: e.timeStamp }) === 'tap')
                tapAt(u, e.clientX, e.clientY);
        };
        u.stage.addEventListener('pointerup', lift); u.stage.addEventListener('pointercancel', lift);
        st.resetGestures = () => { pts.clear(); pinch = null; st.touching = false; if (drag) { drag = null; hideLoupe(u); } };
        u.stage.addEventListener('wheel', (e) => {
            st.fitGen++;
            if (!zoomable()) return;
            e.preventDefault();
            const m = local(e.clientX, e.clientY), dy = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
            setView(u, V().zoomAt(st.view, Math.pow(1.15, -dy / 100), m.x, m.y, viewBase(u))); // ząbek kółka ≈ 100 → ×1,15
        }, { passive: false });

        // Klawiatura: strzałki przesuwają ramkę (uchwyt: jego narożnik) o 8 px, z Shift o 32 px.
        u.frame.addEventListener('keydown', (e) => {
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[/** @type {'ArrowLeft'} */ (e.key)];
            if (!d) return;
            e.preventDefault();
            autoHandOn();
            const step = e.shiftKey ? 32 : 8, h = /** @type {HTMLElement} */ (e.target).closest('.scanner-handle');
            const start = { ...st.f };
            if (h) dragCorner(u, /** @type {HTMLElement} */ (h).dataset.corner || 'se', start, d[0] * step, d[1] * step);
            else moveFrame(u, start, d[0] * step, d[1] * step);
        });
    }

    win.MATM0_SCANNER = {
        open, cropToImage, readCrop,
        /** Tylko do testów: ramka w ułamkach widocznego obrazu. */
        _setFrame(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) {
            if (!ui) return; st.f = { x, y, w, h }; st.manualFrame = true; st.aim = null; layout(ui);
        },
        _frame() { return { ...st.f }; },
        _view() { return { ...st.view }; },
        /** Tylko do bench:scanner-doc: wzory na całej stronie (jak podpowiedzi) i ramka po stuknięciu w punkt (ułamki obrazu). */
        async _formulas() { if (!st.source) return []; await st.wordsReady; return findHintBoxes(st.source); },
        _detectAt(/** @type {number} */ fx, /** @type {number} */ fy) { return st.source ? detectFormulaAt(st.source.snapshot(), fx, fy) : null; },
    };
})();
