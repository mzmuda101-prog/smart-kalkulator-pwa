// @ts-check
/* ============================================================
   [PL] Vercel Serverless Function: /api/quote?symbol=AAPL
        Cienkie, bezpieczne proxy bez kluczy API dla kursów akcji i ETF
        (Yahoo Finance v8 chart API) z cache na edge CDN (5 min).
   [EN] Strict ticker validation, GET-only, no arbitrary URL forwarding, 5s timeout.
   ============================================================ */
'use strict';

var TICKER_RE = /^[A-Z0-9.\-^=]{1,15}$/;

/**
 * @param {string} rawSymbol
 * @returns {Promise<{ symbol: string, name: string, price: number, prevClose: number | null, changePct: number | null, currency: string, exchange: string, ts: number }>}
 */
async function fetchYahooQuote(rawSymbol) {
    var symbol = String(rawSymbol || '').trim().toUpperCase();
    if (!TICKER_RE.test(symbol)) {
        var err = /** @type {Error & { status?: number }} */ (new Error('Invalid ticker symbol'));
        err.status = 400;
        throw err;
    }
    var url = 'https://query1.finance.yahoo.com/v8/finance/chart/' +
        encodeURIComponent(symbol) + '?interval=1d&range=5d';
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 5000);
    try {
        var resp = await fetch(url, {
            method: 'GET',
            signal: ctrl.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; SmartKalkulator/1.0)',
                'Accept': 'application/json',
            },
        });
        if (!resp.ok) {
            var e1 = /** @type {Error & { status?: number }} */ (new Error('Upstream HTTP ' + resp.status));
            e1.status = resp.status === 404 ? 404 : 502;
            throw e1;
        }
        var json = await resp.json();
        var result = json && json.chart && json.chart.result && json.chart.result[0];
        var meta = result && result.meta;
        if (!meta || typeof meta.regularMarketPrice !== 'number' || !isFinite(meta.regularMarketPrice)) {
            var e2 = /** @type {Error & { status?: number }} */ (new Error('Symbol not found'));
            e2.status = 404;
            throw e2;
        }
        var price = meta.regularMarketPrice;
        var prev = typeof meta.chartPreviousClose === 'number' && meta.chartPreviousClose > 0
            ? meta.chartPreviousClose
            : (typeof meta.previousClose === 'number' && meta.previousClose > 0 ? meta.previousClose : null);
        var changePct = prev != null ? ((price - prev) / prev) * 100 : null;
        return {
            symbol: meta.symbol || symbol,
            name: meta.shortName || meta.longName || meta.symbol || symbol,
            price: price,
            prevClose: prev,
            changePct: changePct,
            currency: meta.currency || 'USD',
            exchange: meta.exchangeName || '',
            ts: Date.now(),
        };
    } finally {
        clearTimeout(timer);
    }
}

/** @param {any} req @param {any} res */
async function handler(req, res) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'GET') {
        res.statusCode = 405;
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
    }
    var symbol = '';
    if (req.query && typeof req.query.symbol === 'string') {
        symbol = req.query.symbol;
    } else if (req.url) {
        try {
            symbol = new URL(req.url, 'http://localhost').searchParams.get('symbol') || '';
        } catch (_e) {
            symbol = '';
        }
    }
    try {
        var data = await fetchYahooQuote(symbol);
        res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        res.statusCode = 200;
        res.end(JSON.stringify(data));
    } catch (err) {
        var code = (err && err.status) || 502;
        res.setHeader('Cache-Control', 'no-store');
        res.statusCode = code;
        res.end(JSON.stringify({ error: (err && err.message) || 'Quote lookup failed' }));
    }
}

module.exports = handler;
module.exports.fetchYahooQuote = fetchYahooQuote;
