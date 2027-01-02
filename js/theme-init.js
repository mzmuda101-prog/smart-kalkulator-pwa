// @ts-check
/* [EN] Theme bootstrap — runs BEFORE CSS paint so splash/first frame doesn't flash
   light background in dark mode. External file (not inline) so CSP can stay
   script-src 'self'. Loaded synchronously in <head> before the stylesheet. */
(function () {
    try {
        var pref = localStorage.getItem('matm0_theme');
        var dark = pref === 'dark' || (pref !== 'light' &&
            window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
        if (dark) document.documentElement.setAttribute('data-theme', 'dark');
        var meta = document.getElementById('metaThemeColor');
        if (meta) meta.setAttribute('content', dark ? '#101217' : '#ffffff');
    } catch (e) {}

    // Ekran powitalny najwyżej raz na 12 h (jak w Documents i Sheet Workbench): decyzja przed pierwszym malowaniem,
    // więc przy szybkim powrocie nie mignie. Czas zapisuje hideSplash (app.js); data z przyszłości (cofnięty zegar) się nie liczy.
    try {
        var sinceSplash = Date.now() - Number(localStorage.getItem('matm0_splash_ts') || NaN);
        if (sinceSplash >= 0 && sinceSplash < 12 * 3600 * 1000) document.documentElement.setAttribute('data-no-splash', '');
    } catch (e) {}

    // Bezpiecznik na ekran ładowania (#appSplash): jeśli app.js nie dotarł (np. przerwane
    // przeładowanie PWA na iOS), po 7 s pokaż przycisk „Odśwież” zamiast kręcić kółkiem bez końca.
    setTimeout(function () {
        var el = document.getElementById('appSplash');
        if (!el || el.hidden || el.classList.contains('is-hiding')) return;
        if (el.querySelector('.app-splash-retry')) return;
        document.documentElement.removeAttribute('data-no-splash'); // apka nie wstała: ekran z przyciskiem musi być widoczny
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'app-splash-retry';
        btn.textContent = 'Odśwież aplikację';
        btn.style.cssText = 'position:fixed;bottom:22%;left:50%;transform:translateX(-50%);min-height:44px;padding:12px 24px;border:0;border-radius:999px;background:#2563eb;color:#fff;font:600 15px/1.2 -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 6px 20px rgba(37,99,235,0.3);cursor:pointer;';
        btn.addEventListener('click', function () { window.location.reload(); });
        el.appendChild(btn);
    }, 7000);
})();
