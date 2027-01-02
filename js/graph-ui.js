// @ts-check
/* ============================================================
   [PL] Interfejs wykresów 2D, geometrii, podziałów technicznych
        oraz zoom/pan i eksportu canvasa (zakładka Komenda).
   [EN] 2D Graph, Geometry & Engineering Canvas UI (MATM0_GRAPH_UI).
   ============================================================ */
(function () {
    'use strict';

    /**
     * @typedef {Object} GraphUIDeps
     * @property {any} state
     * @property {any} numeric
     * @property {HTMLTextAreaElement | null} graphCommand
     * @property {HTMLElement | null} graphResult
     * @property {() => Promise<any>} loadFormulaLib
     * @property {() => ScrollBehavior} smoothOrAuto
     * @property {() => void} clearSwitchGraphTimer
     * @property {(len: number, count: number, ms: number, me: number, spacing: number|number[], mode: string) => any} calculatePegPositions
     * @property {(raw: string) => any} compileGraphExpression
     * @property {(val: number) => string} formatNum
     * @property {(val: number) => string} formatRawNum
     * @property {(mode: string) => string} getPlacementModeLabel
     * @property {() => string} getUnitLabel
     * @property {(ms?: number) => void} hapticTap
     * @property {() => boolean} isDarkTheme
     * @property {(val: any) => string} normalizeNumberText
     * @property {(val: any) => number[]} parseSpacingList
     * @property {(cmd: string) => void} recordRecentCommand
     * @property {(msg: string) => void} setCommandError
     * @property {(msg: string, type?: string) => void} showToast
     * @property {(cmd: string) => string} stripFunctionPrefix
     */

    /** @param {string} sel @returns {any} */
    function $(sel) { return document.querySelector(sel); }

    /** @param {GraphUIDeps} deps */
    function create(deps) {
        var STATE = deps.state;
        var _NUMERIC = deps.numeric;
        var graphCommand = /** @type {any} */ (deps.graphCommand || $("#graphCommand"));
        var graphResult = /** @type {any} */ (deps.graphResult || $("#graphResult"));
        var _loadFormulaLib = deps.loadFormulaLib;
        var _smoothOrAuto = deps.smoothOrAuto;
        var calculatePegPositions = deps.calculatePegPositions;
        var compileGraphExpression = deps.compileGraphExpression;
        var formatNum = deps.formatNum;
        var formatRawNum = deps.formatRawNum;
        var getPlacementModeLabel = deps.getPlacementModeLabel;
        var getUnitLabel = deps.getUnitLabel;
        var hapticTap = deps.hapticTap;
        var isDarkTheme = deps.isDarkTheme;
        var normalizeNumberText = deps.normalizeNumberText;
        var parseSpacingList = deps.parseSpacingList;
        var recordRecentCommand = deps.recordRecentCommand;
        var setCommandError = deps.setCommandError;
        var showToast = deps.showToast;
        var stripFunctionPrefix = deps.stripFunctionPrefix;

        var graphCommandHL = $("#graphCommandHL");
        var graphCmdModeBadge = $("#graphCmdModeBadge");
        var graphXMin = $("#graphXMin");
        var graphXMax = $("#graphXMax");
        var graphYMin = $("#graphYMin");
        var graphYMax = $("#graphYMax");
        var graphXStep = $("#graphXStep");
        var graphYStep = $("#graphYStep");
        var graphDrawBtn = $("#graphDrawBtn");
        var graphCanvas = $("#graphCanvas");
        var graphCtx = graphCanvas && graphCanvas.getContext ? graphCanvas.getContext("2d") : null;
        var komendaViewCard = $("#komendaViewCard");

    /* ============================================================
       [EN] Canvas theme tokens — engineering + graph drawing
       ============================================================ */
    var GRAPH_LABEL_PLATE = 'rgba(255, 255, 255, 0.25)';
    var GRAPH_SERIES_LIGHT = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0891b2'];
    var GRAPH_SERIES_DARK = ['#60a5fa', '#f87171', '#4ade80', '#fbbf24', '#c084fc', '#22d3ee'];
    var GRAPH_SERIES_COLORS = GRAPH_SERIES_LIGHT.slice();
    var ENGINEERING_SERIES_COLORS = ['#2563eb', '#e11d48', '#16a34a', '#d97706', '#7c3aed', '#0891b2'];
    var ENGINEERING_THEME_LIGHT = {
        warningText: '#94a3b8',
        panelBg: '#ffffff',
        helperGrid: 'rgba(226,232,240,0.7)',
        axisGuide: '#cbd5e1',
        board: '#e8d5b7',
        boardStroke: '#b8956a',
        marginFill: 'rgba(100, 116, 139, 0.3)',
        marginDash: '#94a3b8',
        marginLabel: '#d97706',
        marginWarn: 'rgba(251,191,36,0.12)',
        marginWarnStroke: '#fbbf24',
        hole: '#dc2626',
        holeStroke: '#991b1b',
        dim: '#475569',
        label: '#0f172a',
        chipText: '#1e293b',
        shadowSoft: 'rgba(0,0,0,0.06)',
        woodGrain: 'rgba(184, 149, 106, 0.25)',
        alignGuide: 'rgba(148, 163, 184, 0.4)',
        alignGuideStrong: 'rgba(148, 163, 184, 0.5)',
        holeCenter: '#fff',
        labelPlate: 'rgba(255, 255, 255, 0.55)'
    };
    var ENGINEERING_THEME_DARK = {
        warningText: '#94a3b8',
        panelBg: '#131922',
        helperGrid: 'rgba(51,65,85,0.55)',
        axisGuide: '#475569',
        board: '#7c5f3f',
        boardStroke: '#b8956a',
        marginFill: 'rgba(148, 163, 184, 0.26)',
        marginDash: '#94a3b8',
        marginLabel: '#fbbf24',
        marginWarn: 'rgba(251,191,36,0.16)',
        marginWarnStroke: '#fbbf24',
        hole: '#f87171',
        holeStroke: '#dc2626',
        dim: '#cbd5e1',
        label: '#f1f5f9',
        chipText: '#e2e8f0',
        shadowSoft: 'rgba(0,0,0,0.38)',
        woodGrain: 'rgba(232, 213, 183, 0.16)',
        alignGuide: 'rgba(148, 163, 184, 0.35)',
        alignGuideStrong: 'rgba(148, 163, 184, 0.55)',
        holeCenter: '#131922',
        labelPlate: 'rgba(19, 25, 34, 0.8)'
    };
    var ENGINEERING_THEME_COLORS = Object.assign({}, ENGINEERING_THEME_LIGHT);
    var GRAPH_THEME_DEFAULTS = {
        paper: '#f8fafc',
        grid: '#e2e8f0',
        axisText: '#64748b',
        axisStroke: '#475569',
        pointFill: '#dc2626',
        pointStroke: '#991b1b',
        pointLabel: '#0f172a',
        labelPlate: 'rgba(255,255,255,0.55)',
        alert: '#dc2626'
    };
    var GRAPH_THEME_COLORS = Object.assign({}, GRAPH_THEME_DEFAULTS);
    function refreshGraphThemeColors() { // [EN] read CSS vars with hard fallbacks (light/dark)
        var dark = typeof isDarkTheme === 'function' && isDarkTheme();
        Object.assign(ENGINEERING_THEME_COLORS, dark ? ENGINEERING_THEME_DARK : ENGINEERING_THEME_LIGHT);
        GRAPH_SERIES_COLORS = (dark ? GRAPH_SERIES_DARK : GRAPH_SERIES_LIGHT).slice();
        if (typeof window === 'undefined' || !window.getComputedStyle || !document || !document.documentElement) return;
        var rootStyles = window.getComputedStyle(document.documentElement);
        function _readVar(name, fallback) {
            var v = rootStyles.getPropertyValue(name);
            v = v ? String(v).trim() : '';
            return v || fallback;
        }
        GRAPH_THEME_COLORS.paper = _readVar('--graph-canvas-paper', dark ? '#131922' : GRAPH_THEME_DEFAULTS.paper);
        GRAPH_THEME_COLORS.grid = _readVar('--graph-canvas-grid', dark ? '#242c38' : GRAPH_THEME_DEFAULTS.grid);
        GRAPH_THEME_COLORS.axisText = _readVar('--graph-canvas-axis-text', dark ? '#94a3b8' : GRAPH_THEME_DEFAULTS.axisText);
        GRAPH_THEME_COLORS.axisStroke = _readVar('--graph-canvas-axis-stroke', dark ? '#cbd5e1' : GRAPH_THEME_DEFAULTS.axisStroke);
        GRAPH_THEME_COLORS.pointFill = _readVar('--graph-canvas-point-fill', dark ? '#f87171' : GRAPH_THEME_DEFAULTS.pointFill);
        GRAPH_THEME_COLORS.pointStroke = _readVar('--graph-canvas-point-stroke', dark ? '#dc2626' : GRAPH_THEME_DEFAULTS.pointStroke);
        GRAPH_THEME_COLORS.pointLabel = _readVar('--graph-canvas-point-label', dark ? '#f1f3f7' : GRAPH_THEME_DEFAULTS.pointLabel);
        GRAPH_THEME_COLORS.labelPlate = _readVar('--graph-canvas-label-plate', dark ? 'rgba(19,25,34,0.82)' : GRAPH_THEME_DEFAULTS.labelPlate);
        GRAPH_THEME_COLORS.alert = _readVar('--graph-canvas-alert', dark ? '#f87171' : GRAPH_THEME_DEFAULTS.alert);
        GRAPH_LABEL_PLATE = _readVar('--graph-canvas-smart-label-bg', dark ? 'rgba(19,25,34,0.7)' : GRAPH_LABEL_PLATE);
    }

    function drawEmptyCanvas(_canvas, _ctx) {
        refreshGraphThemeColors();
        var ctx = _ctx || graphCtx;
        var dims = setCanvasHiDPI(_canvas || graphCanvas, ctx);
        var w = dims.w;
        var h = dims.h;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = ENGINEERING_THEME_COLORS.warningText;
        ctx.font = lblFont('600', 16);
        ctx.textAlign = 'center';
        ctx.fillText('Nieprawidłowe dane', w / 2, h / 2);
    }

    function drawEngineeringCanvasMulti(L, ms, me, allSeries, origin, _canvas, _ctx) {
        refreshGraphThemeColors();
        var ctx = _ctx || graphCtx;
        var dims = setCanvasHiDPI(_canvas || graphCanvas, ctx);
        var W = dims.w;
        var H = dims.h;
        ctx.clearRect(0, 0, W, H);

        var PAD_L = 56, PAD_R = 36, PAD_T = 52, PAD_B = 48;
        var drawW = W - PAD_L - PAD_R;
        var unit = getUnitLabel();
        var off = origin || 0;
        var scale = drawW / Math.max(L, 1);
        function toX(pos) { return PAD_L + (pos - off) * scale; }
        function ptVal(p, axis) {
            if (p && typeof p === 'object') return axis === 'Y' ? p.y : p.x;
            return p;
        }

        // Tło
        ctx.fillStyle = ENGINEERING_THEME_COLORS.panelBg;
        ctx.fillRect(0, 0, W, H);

        // Delikatna siatka pomocnicza
        ctx.strokeStyle = ENGINEERING_THEME_COLORS.helperGrid;
        ctx.lineWidth = 1;
        var nLines = 8;
        for (var gi = 0; gi <= nLines; gi++) {
            var gx = PAD_L + (gi / nLines) * drawW;
            ctx.beginPath(); ctx.moveTo(gx, PAD_T); ctx.lineTo(gx, H - PAD_B); ctx.stroke();
        }

        // Linia bazowa (oś)
        var axisY = PAD_T + (H - PAD_T - PAD_B) / 2;
        ctx.strokeStyle = ENGINEERING_THEME_COLORS.axisGuide; ctx.lineWidth = 1; ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(PAD_L, axisY); ctx.lineTo(PAD_L + drawW, axisY); ctx.stroke();

        // Belka — wąski prostokąt z zaokrąglonymi końcami
        var beamH = 14;
        var beamY = axisY - beamH / 2;
        ctx.fillStyle = ENGINEERING_THEME_COLORS.board;
        ctx.strokeStyle = ENGINEERING_THEME_COLORS.boardStroke;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(PAD_L, beamY, drawW, beamH, 3);
        ctx.fill(); ctx.stroke();

        // Etykiety krańców pod belką
        ctx.fillStyle = ENGINEERING_THEME_COLORS.warningText;
        ctx.font = lblFont('', 10);
        ctx.textBaseline = 'top'; ctx.textAlign = 'center';
        ctx.fillText(formatNum(off), PAD_L, axisY + beamH / 2 + 4);
        ctx.fillText(formatNum(L + off) + ' ' + unit, PAD_L + drawW, axisY + beamH / 2 + 4);

        // Marginesy — półprzezroczyste strefy
        if (ms > 0) {
            var msX = toX(ms + off);
            ctx.fillStyle = ENGINEERING_THEME_COLORS.marginWarn;
            ctx.fillRect(PAD_L, beamY, msX - PAD_L, beamH);
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginWarnStroke; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
            ctx.beginPath(); ctx.moveTo(msX, PAD_T - 4); ctx.lineTo(msX, H - PAD_B + 4); ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = ENGINEERING_THEME_COLORS.marginLabel; ctx.font = 'bold 10px ' + getComputedStyle(document.body).fontFamily;
            ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
            ctx.fillText(formatNum(ms), (PAD_L + msX) / 2, beamY - 2);
        }
        if (me > 0) {
            var meX = toX(L - me + off);
            ctx.fillStyle = ENGINEERING_THEME_COLORS.marginWarn;
            ctx.fillRect(meX, beamY, PAD_L + drawW - meX, beamH);
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginWarnStroke; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
            ctx.beginPath(); ctx.moveTo(meX, PAD_T - 4); ctx.lineTo(meX, H - PAD_B + 4); ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = ENGINEERING_THEME_COLORS.marginLabel; ctx.font = 'bold 10px ' + getComputedStyle(document.body).fontFamily;
            ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
            ctx.fillText(formatNum(me), (meX + PAD_L + drawW) / 2, beamY - 2);
        }

        // Serie — każda nad/pod osią na przemian
        var DOT_R = 11;
        allSeries.forEach(function(series, si) {
            var color = ENGINEERING_SERIES_COLORS[si % ENGINEERING_SERIES_COLORS.length];
            var above = si % 2 === 0;
            var rowOffset = above ? -(DOT_R + beamH / 2 + 10) : (DOT_R + beamH / 2 + 10);
            var pts = series.points;
            var sAxis = series.axis || 'X';

            // Linie odstępów między sąsiednimi punktami (pod/nad belką)
            if (pts.length > 1) {
                var spacingY = axisY + rowOffset + (above ? -DOT_R - 8 : DOT_R + 8);
                for (var pi = 0; pi < pts.length - 1; pi++) {
                    var p1 = ptVal(pts[pi], sAxis);
                    var p2 = ptVal(pts[pi + 1], sAxis);
                    var x1 = toX(p1);
                    var x2 = toX(p2);
                    var gap = p2 - p1;
                    var midX = (x1 + x2) / 2;

                    // Linia z grotikami
                    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash([]);
                    ctx.beginPath(); ctx.moveTo(x1 + 2, spacingY); ctx.lineTo(x2 - 2, spacingY); ctx.stroke();
                    // Małe grotki
                    ctx.fillStyle = color;
                    ctx.beginPath(); ctx.moveTo(x1 + 2, spacingY); ctx.lineTo(x1 + 7, spacingY - 3); ctx.lineTo(x1 + 7, spacingY + 3); ctx.closePath(); ctx.fill();
                    ctx.beginPath(); ctx.moveTo(x2 - 2, spacingY); ctx.lineTo(x2 - 7, spacingY - 3); ctx.lineTo(x2 - 7, spacingY + 3); ctx.closePath(); ctx.fill();
                    // Etykieta odstępu
                    ctx.fillStyle = color;
                    ctx.font = lblFont('600', 9);
                    ctx.textAlign = 'center'; ctx.textBaseline = above ? 'bottom' : 'top';
                    ctx.fillText(formatNum(gap), midX, spacingY + (above ? -2 : 2));
                }
            }

            // Pionowe kreski na belkę + numerowane kółka
            pts.forEach(function(pt, pi) {
                var pVal = ptVal(pt, sAxis);
                var px = toX(pVal);
                var cy = axisY + rowOffset;

                // Pionowa kreska łącząca kółko z belką
                ctx.strokeStyle = color + '88'; ctx.lineWidth = 1.5; ctx.setLineDash([]);
                ctx.beginPath();
                ctx.moveTo(px, above ? cy + DOT_R : cy - DOT_R);
                ctx.lineTo(px, above ? axisY - beamH / 2 : axisY + beamH / 2);
                ctx.stroke();

                // Wypełnione kółko z numerem
                ctx.beginPath();
                ctx.arc(px, cy, DOT_R, 0, Math.PI * 2);
                ctx.fillStyle = color;
                ctx.fill();
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.holeCenter; ctx.lineWidth = 2;
                ctx.stroke();

                // Numer wewnątrz kółka
                ctx.fillStyle = ENGINEERING_THEME_COLORS.holeCenter;
                ctx.font = 'bold ' + (DOT_R > 9 ? '11' : '9') + 'px ' + getComputedStyle(document.body).fontFamily;
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(pi + 1, px, cy);

                // Wartość pozycji pod/nad kółkiem
                ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
                ctx.font = lblFont('600', 10);
                ctx.textAlign = 'center';
                ctx.textBaseline = above ? 'bottom' : 'top';
                ctx.fillText(formatNum(pVal) + ' ' + unit,
                    px, cy + (above ? -DOT_R - 3 : DOT_R + 3));
            });

            // Legenda — kolorowy punkt + nazwa serii
            var legendX = PAD_L + si * 110;
            ctx.beginPath(); ctx.arc(legendX + 6, 16, 5, 0, Math.PI * 2);
            ctx.fillStyle = color; ctx.fill();
            ctx.fillStyle = ENGINEERING_THEME_COLORS.chipText; ctx.font = lblFont('600', 11);
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillText(series.label || ('Seria ' + (si + 1)), legendX + 14, 16);
        });

        // Wymiar całkowitej długości — strzałka na górze
        var dimY = PAD_T - 22;
        ctx.strokeStyle = ENGINEERING_THEME_COLORS.dim; ctx.lineWidth = 1; ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(PAD_L, dimY); ctx.lineTo(PAD_L + drawW, dimY); ctx.stroke();
        drawArrow(ctx, PAD_L, dimY, 'left');
        drawArrow(ctx, PAD_L + drawW, dimY, 'right');
        ctx.fillStyle = ENGINEERING_THEME_COLORS.label; ctx.font = 'bold 12px ' + getComputedStyle(document.body).fontFamily;
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText(formatNum(L) + ' ' + unit, PAD_L + drawW / 2, dimY - 3);
    }

    function drawEngineeringCanvas(totalLength, marginStart, marginEnd, positions, count, step, origin, _canvas, _ctx) {
        refreshGraphThemeColors();
        var ctx = _ctx || graphCtx;
        var dims = setCanvasHiDPI(_canvas || graphCanvas, ctx);
        var w = dims.w;
        var h = dims.h;
        ctx.clearRect(0, 0, w, h);

        var isHorizontal = STATE.eng.axis === 'X';
        var unit = getUnitLabel();
        origin = origin || 0;

        if (isHorizontal) {
            // ================================================================
            // [EN] HORIZONTAL LAYOUT
            // ================================================================
            var boardLeft = 110;
            var boardRight = w - 50;
            var boardWidth = boardRight - boardLeft;
            var boardThickness = 70;
            var boardTop = h / 2 - boardThickness / 2;
            var boardBottom = boardTop + boardThickness;
            var boardMidY = h / 2;

            // [EN] Board shadow
            ctx.fillStyle = ENGINEERING_THEME_COLORS.shadowSoft;
            ctx.beginPath();
            ctx.roundRect(boardLeft + 3, boardTop + 3, boardWidth, boardThickness, 6);
            ctx.fill();

            // [EN] Board body
            ctx.fillStyle = ENGINEERING_THEME_COLORS.board;
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.boardStroke;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(boardLeft, boardTop, boardWidth, boardThickness, 6);
            ctx.fill();
            ctx.stroke();

            // [EN] Wood grain lines (subtle)
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.woodGrain;
            ctx.lineWidth = 0.5;
            for (var gy = boardTop + 8; gy < boardBottom; gy += 7) {
                ctx.beginPath();
                ctx.moveTo(boardLeft + 4, gy);
                ctx.lineTo(boardRight - 4, gy + ((Math.sin(gy * 0.3) * 2)));
                ctx.stroke();
            }

            // [EN] Margin shading
            if (marginStart > 0) {
                var msX = boardLeft + (marginStart / totalLength) * boardWidth;
                ctx.fillStyle = ENGINEERING_THEME_COLORS.marginFill;
                ctx.fillRect(boardLeft, boardTop, msX - boardLeft, boardThickness);
                // [EN] Margin label
                ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
                ctx.font = lblFont('600', 11);
                ctx.textAlign = 'center';
                ctx.fillText(formatNum(marginStart) + ' ' + unit, boardLeft + (msX - boardLeft) / 2, boardTop - 10);
                // [EN] Dashed line at margin end
                ctx.setLineDash([4, 3]);
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginDash;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(msX, boardTop - 15);
                ctx.lineTo(msX, boardBottom + 15);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            if (marginEnd > 0) {
                var meX = boardRight - (marginEnd / totalLength) * boardWidth;
                ctx.fillStyle = ENGINEERING_THEME_COLORS.marginFill;
                ctx.fillRect(meX, boardTop, boardRight - meX, boardThickness);
                ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
                ctx.font = lblFont('600', 11);
                ctx.textAlign = 'center';
                ctx.fillText(formatNum(marginEnd) + ' ' + unit, meX + (boardRight - meX) / 2, boardTop - 10);
                ctx.setLineDash([4, 3]);
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginDash;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(meX, boardTop - 15);
                ctx.lineTo(meX, boardBottom + 15);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            // [EN] Dimension line above board (hole positions) + total length below board (zero collision)
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.dim;
            ctx.lineWidth = 1;
            ctx.setLineDash([]);
            var dimY = boardTop - 28;
            ctx.beginPath();
            ctx.moveTo(boardLeft, dimY);
            ctx.lineTo(boardRight, dimY);
            ctx.stroke();

            var totalDimY = boardBottom + 24;
            ctx.beginPath();
            ctx.moveTo(boardLeft, boardBottom + 4);
            ctx.lineTo(boardLeft, totalDimY + 4);
            ctx.moveTo(boardRight, boardBottom + 4);
            ctx.lineTo(boardRight, totalDimY + 4);
            ctx.moveTo(boardLeft, totalDimY);
            ctx.lineTo(boardRight, totalDimY);
            ctx.stroke();
            drawArrow(ctx, boardLeft, totalDimY, 'left');
            drawArrow(ctx, boardRight, totalDimY, 'right');
            ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
            ctx.font = lblFont('700', 12);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(formatNum(totalLength) + ' ' + unit, (boardLeft + boardRight) / 2, totalDimY + 8);
            ctx.textBaseline = 'alphabetic';

            // [EN] Draw holes with smart labels
            var labelRows = [
                boardTop - 44, // Row 1 (above dimension line)
                boardTop - 62, // Row 2 (even further)
            ];
            var prevLabelEnd = [boardLeft - 999, boardLeft - 999]; // [EN] Track where last label in each row ends

            positions.forEach(function(pos, idx) {
                var localPos = pos - origin;
                var x = boardLeft + (localPos / totalLength) * boardWidth;

                // [EN] Dashed alignment line from hole to top
                ctx.setLineDash([2, 4]);
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.alignGuide;
                ctx.lineWidth = 0.8;
                ctx.beginPath();
                ctx.moveTo(x, boardMidY);
                ctx.lineTo(x, boardTop - 20);
                ctx.stroke();
                ctx.setLineDash([]);

                // [EN] Hole
                var holeRadius = 7;
                ctx.fillStyle = ENGINEERING_THEME_COLORS.hole;
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.holeStroke;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(x, boardMidY, holeRadius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                // [EN] Hole center dot
                ctx.fillStyle = ENGINEERING_THEME_COLORS.holeCenter;
                ctx.beginPath();
                ctx.arc(x, boardMidY, 1.5, 0, Math.PI * 2);
                ctx.fill();

                // [EN] Label text
                var labelText = formatNum(pos);
                ctx.font = lblFont('600', 11);
                var textWidth = ctx.measureText(labelText + ' ' + unit).width + 8;

                // [EN] Pick best row to avoid overlap
                var rowIdx = 0;
                if (x - textWidth / 2 < prevLabelEnd[0] + 4) {
                    rowIdx = 1;
                    if (x - textWidth / 2 < prevLabelEnd[1] + 4) {
                        rowIdx = 0; // [EN] Fallback — slight overlap is acceptable
                    }
                }

                var labelY = labelRows[rowIdx];
                prevLabelEnd[rowIdx] = x + textWidth / 2;

                // [EN] Label background (semi-transparent for readability)
                ctx.fillStyle = ENGINEERING_THEME_COLORS.labelPlate;
                ctx.fillRect(x - textWidth / 2 - 2, labelY - 10, textWidth + 4, 16);
                ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(labelText + ' ' + unit, x, labelY - 2);

                // [EN] Small tick on dimension line
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.dim;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x, dimY - 4);
                ctx.lineTo(x, dimY + 4);
                ctx.stroke();
            });

        } else {
            // ================================================================
            // [EN] VERTICAL LAYOUT
            // ================================================================
            var boardTopV = 55;
            var boardBottomV = h - 30;
            var boardHeightV = boardBottomV - boardTopV;
            var boardThicknessV = 70;
            var boardLeftV = w / 2 - boardThicknessV / 2;
            var boardRightV = boardLeftV + boardThicknessV;
            var boardMidX = w / 2;

            // [EN] Board shadow
            ctx.fillStyle = ENGINEERING_THEME_COLORS.shadowSoft;
            ctx.beginPath();
            ctx.roundRect(boardLeftV + 3, boardTopV + 3, boardThicknessV, boardHeightV, 6);
            ctx.fill();

            // [EN] Board body
            ctx.fillStyle = ENGINEERING_THEME_COLORS.board;
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.boardStroke;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(boardLeftV, boardTopV, boardThicknessV, boardHeightV, 6);
            ctx.fill();
            ctx.stroke();

            // [EN] Wood grain (vertical)
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.woodGrain;
            ctx.lineWidth = 0.5;
            for (var gx = boardLeftV + 8; gx < boardRightV; gx += 7) {
                ctx.beginPath();
                ctx.moveTo(gx, boardTopV + 4);
                ctx.lineTo(gx + ((Math.sin(gx * 0.3) * 2)), boardBottomV - 4);
                ctx.stroke();
            }

            // [EN] Margin shading
            if (marginStart > 0) {
                var msY = boardTopV + (marginStart / totalLength) * boardHeightV;
                ctx.fillStyle = ENGINEERING_THEME_COLORS.marginFill;
                ctx.fillRect(boardLeftV, boardTopV, boardThicknessV, msY - boardTopV);
                ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
                ctx.font = lblFont('600', 11);
                ctx.textAlign = 'right';
                ctx.fillText(formatNum(marginStart) + ' ' + unit, boardLeftV - 12, boardTopV + (msY - boardTopV) / 2 + 4);
                ctx.setLineDash([4, 3]);
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginDash;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(boardLeftV - 18, msY);
                ctx.lineTo(boardRightV + 18, msY);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            if (marginEnd > 0) {
                var meY = boardBottomV - (marginEnd / totalLength) * boardHeightV;
                ctx.fillStyle = ENGINEERING_THEME_COLORS.marginFill;
                ctx.fillRect(boardLeftV, meY, boardThicknessV, boardBottomV - meY);
                ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
                ctx.font = lblFont('600', 11);
                ctx.textAlign = 'right';
                ctx.fillText(formatNum(marginEnd) + ' ' + unit, boardLeftV - 12, meY + (boardBottomV - meY) / 2 + 4);
                ctx.setLineDash([4, 3]);
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginDash;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(boardLeftV - 18, meY);
                ctx.lineTo(boardRightV + 18, meY);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            // [EN] Dimension line to the right
            var dimX = boardRightV + 35;
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.dim;
            ctx.lineWidth = 1;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(dimX, boardTopV);
            ctx.lineTo(dimX, boardBottomV);
            ctx.stroke();
            drawArrow(ctx, dimX, boardTopV, 'up');
            drawArrow(ctx, dimX, boardBottomV, 'down');
            // [EN] Total length label above board (never collides with hole labels on the right)
            ctx.save();
            ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
            ctx.font = lblFont('700', 12);
            ctx.textAlign = 'center';
            ctx.fillText(formatNum(totalLength) + ' ' + unit, boardMidX, boardTopV - 18);
            ctx.restore();

            // [EN] Draw holes with smart labels
            var labelColsX = [
                boardRightV + 55, // Col 1
                boardRightV + 78, // Col 2
            ];
            var prevLabelBottom = [-999, -999];

            positions.forEach(function(pos, idx) {
                var localPosV = pos - origin;
                var y = boardTopV + (localPosV / totalLength) * boardHeightV;

                // [EN] Dashed alignment line
                ctx.setLineDash([2, 4]);
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.alignGuide;
                ctx.lineWidth = 0.8;
                ctx.beginPath();
                ctx.moveTo(boardMidX, y);
                ctx.lineTo(boardRightV + 20, y);
                ctx.stroke();
                ctx.setLineDash([]);

                // [EN] Hole
                var holeRadius = 7;
                ctx.fillStyle = ENGINEERING_THEME_COLORS.hole;
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.holeStroke;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(boardMidX, y, holeRadius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = ENGINEERING_THEME_COLORS.holeCenter;
                ctx.beginPath();
                ctx.arc(boardMidX, y, 1.5, 0, Math.PI * 2);
                ctx.fill();

                // [EN] Label
                var labelText = formatNum(pos);
                ctx.font = lblFont('600', 11);
                var textHeight = 14;
                var labelYCenter = y;

                var colIdx = 0;
                if (labelYCenter - textHeight / 2 < prevLabelBottom[0] + 4) {
                    colIdx = 1;
                    if (labelYCenter - textHeight / 2 < prevLabelBottom[1] + 4) {
                        colIdx = 0;
                    }
                }

                var labelX = labelColsX[colIdx];
                prevLabelBottom[colIdx] = labelYCenter + textHeight / 2;

                // [EN] Connector line from hole to label
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.alignGuideStrong;
                ctx.lineWidth = 0.5;
                ctx.beginPath();
                ctx.moveTo(boardRightV + 20, y);
                ctx.lineTo(labelX - 4, y);
                ctx.stroke();

                ctx.fillStyle = ENGINEERING_THEME_COLORS.labelPlate;
                ctx.fillRect(labelX - 4, labelYCenter - 8, ctx.measureText(labelText + ' ' + unit).width + 10, 16);
                ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(labelText + ' ' + unit, labelX + 1, labelYCenter);
            });
        }
    }

    /* [EN] Helper: draw small arrowheads */
    function drawArrow(ctx, x, y, direction) {
        ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
        ctx.beginPath();
        var s = 5;
        switch (direction) {
            case 'left':
                ctx.moveTo(x, y);
                ctx.lineTo(x + s, y - s / 2);
                ctx.lineTo(x + s, y + s / 2);
                break;
            case 'right':
                ctx.moveTo(x, y);
                ctx.lineTo(x - s, y - s / 2);
                ctx.lineTo(x - s, y + s / 2);
                break;
            case 'up':
                ctx.moveTo(x, y);
                ctx.lineTo(x - s / 2, y + s);
                ctx.lineTo(x + s / 2, y + s);
                break;
            case 'down':
                ctx.moveTo(x, y);
                ctx.lineTo(x - s / 2, y - s);
                ctx.lineTo(x + s / 2, y - s);
                break;
        }
        ctx.closePath();
        ctx.fill();
    }

    /* [EN] Polyfill roundRect if not supported */
    if (!CanvasRenderingContext2D.prototype.roundRect) {
        CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
            if (typeof r === 'number') r = { tl: r, tr: r, br: r, bl: r };
            this.beginPath();
            this.moveTo(x + r.tl, y);
            this.lineTo(x + w - r.tr, y);
            this.quadraticCurveTo(x + w, y, x + w, y + r.tr);
            this.lineTo(x + w, y + h - r.br);
            this.quadraticCurveTo(x + w, y + h, x + w - r.br, y + h);
            this.lineTo(x + r.bl, y + h);
            this.quadraticCurveTo(x, y + h, x, y + h - r.bl);
            this.lineTo(x, y + r.tl);
            this.quadraticCurveTo(x, y, x + r.tl, y);
            this.closePath();
        };
    }

    var graphCmdModeLabel = graphCmdModeBadge ? graphCmdModeBadge.querySelector('.mode-label') : null;
    var graphCmdPreviewEl = document.getElementById('graphCmdPreview');
    var _cmdPreviewTexKey = '';

    function graphModeLabelFromParsed(parsed) {
        if (!parsed || !parsed.length) return 'Tryb: pusty';
        var unk = parsed.filter(function(p) { return p.type === 'unknown'; })[0];
        if (unk) { // [EN] w trakcie pisania („sin(”, „x^”) to nie błąd — dopiero pełny, nieznany tekst
            var open = (unk.raw.match(/\(/g) || []).length - (unk.raw.match(/\)/g) || []).length;
            return open > 0 || unk.hint || /[+\-*\/^=(]\s*$/.test(unk.raw) ? 'Tryb: komenda niekompletna…' : 'Tryb: nie rozumiem tej komendy';
        }
        if (parsed.length > 1) return 'Tryb: wieloseria ' + parsed.length + '×';
        switch (parsed[0].type) {
            case 'geometry': return 'Tryb: geometria 2D';
            case 'division': return 'Tryb: podział osi';
            case 'function': {
                var k = parsed[0].spec && parsed[0].spec.kind;
                if (k === 'implicit') return 'Tryb: krzywa uwikłana';
                if (k === 'parametric') return 'Tryb: krzywa parametryczna';
                if (k === 'polar') return 'Tryb: wykres biegunowy';
                return 'Tryb: funkcja';
            }
            default: return 'Tryb: funkcja';
        }
    }

    function _cmdOpToTex(op) {
        switch (op) {
            case '<=': case '≤': return ' \\le ';
            case '>=': case '≥': return ' \\ge ';
            case '<': return ' < ';
            case '>': return ' > ';
            default: return ' = ';
        }
    }
    function _cmdExprToTex(expr) {
        var TEX = window.MATM0_TEX;
        if (!TEX || typeof TEX.exprToLatex !== 'function') return null;
        var s = String(expr || '').trim().replace(/\btheta\b|θ/gi, 'ϑ');
        if (!s) return null;
        var hadTheta = s.indexOf('ϑ') >= 0;
        var sub = s;
        var ph = '';
        if (hadTheta) {
            var cands = ['q', 'j', 'w', 'k', 'm'];
            for (var ci = 0; ci < cands.length; ci++) {
                if (!new RegExp('\\b' + cands[ci] + '\\b').test(s)) { ph = cands[ci]; break; }
            }
            if (!ph) return null;
            sub = s.replace(/ϑ/g, ph);
        }
        var tex = TEX.exprToLatex(sub);
        if (tex && hadTheta && ph) {
            tex = tex.replace(new RegExp('(^|[^a-zA-Z\\\\])' + ph + '(?![a-zA-Z])', 'g'), '$1\\theta ');
        }
        if (!tex && /^[+\-−]?(?:\d+(?:[.,]\d*)?|[.,]\d+|[a-zA-Z]|π|pi|ϑ)$/i.test(s)) {
            tex = s.replace(/,/g, '{,}').replace(/−/g, '-').replace(/\bpi\b|π/gi, '\\pi ').replace(/ϑ/g, '\\theta ');
        }
        return tex;
    }
    function _cmdDomainToTex(domExpr) {
        if (!domExpr) return '';
        var c = String(domExpr).replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/\btheta\b/gi, 'θ').trim();
        var m2 = /^(.+?)\s*(<=|<|>=|>)\s*(x|t|θ)\s*(<=|<|>=|>)\s*(.+)$/i.exec(c);
        if (m2) {
            var a = _cmdExprToTex(m2[1]), b = _cmdExprToTex(m2[5]), v = m2[3] === 'θ' ? '\\theta' : m2[3];
            if (a && b) return a + _cmdOpToTex(m2[2]) + v + _cmdOpToTex(m2[4]) + b;
        }
        var m1L = /^(x|t|θ)\s*(<=|<|>=|>)\s*(.+)$/i.exec(c);
        if (m1L) {
            var r1 = _cmdExprToTex(m1L[3]), v1 = m1L[1] === 'θ' ? '\\theta' : m1L[1];
            if (r1) return v1 + _cmdOpToTex(m1L[2]) + r1;
        }
        var m1R = /^(.+?)\s*(<=|<|>=|>)\s*(x|t|θ)$/i.exec(c);
        if (m1R) {
            var l1 = _cmdExprToTex(m1R[1]), v2 = m1R[3] === 'θ' ? '\\theta' : m1R[3];
            if (l1) return l1 + _cmdOpToTex(m1R[2]) + v2;
        }
        return '';
    }
    function _cmdItemToLatex(item) {
        if (!item || (item.type !== 'function' && item.type !== 'vertical')) return null;
        var sp = item.spec;
        if (!sp) return _cmdExprToTex(stripFunctionPrefix(item.raw));
        var tail = sp.domainExpr ? _cmdDomainToTex(sp.domainExpr) : '';
        var suffix = tail ? (',\\; ' + tail) : '';
        if (sp.kind === 'implicit') {
            var lt = _cmdExprToTex(sp.lhs), rt = _cmdExprToTex(sp.rhs);
            return (lt && rt) ? (lt + _cmdOpToTex(sp.origOp) + rt + suffix) : null;
        }
        if (sp.kind === 'parametric') {
            var xt = _cmdExprToTex(sp.xExpr), yt = _cmdExprToTex(sp.yExpr);
            return (xt && yt) ? ('\\left(' + xt + ';\\;' + yt + '\\right)' + suffix) : null;
        }
        if (sp.kind === 'polar') {
            var pt = _cmdExprToTex(sp.rRaw);
            return pt ? ('r(\\theta) = ' + pt + suffix) : null;
        }
        if (sp.kind === 'vertIneq') {
            var vx = _cmdExprToTex(sp.xExpr || String(sp.x));
            return vx ? ('x' + _cmdOpToTex(sp.ineq || '=') + vx + suffix) : null;
        }
        var bodyTex = _cmdExprToTex(sp.expr);
        if (!bodyTex) return null;
        if (sp.ineq) return 'y' + _cmdOpToTex(sp.ineq) + bodyTex + suffix;
        var prefM = /^([a-z](?:_?\d+)?\s*\(\s*x\s*\)|y)\s*=/i.exec(sp.raw || '');
        var pref = prefM ? (prefM[1].replace(/\s+/g, '') + ' = ') : '';
        return pref + bodyTex + suffix;
    }
    function updateGraphCmdPreview(parsed) {
        if (!graphCmdPreviewEl) return;
        var ok = Array.isArray(parsed) && parsed.length > 0 &&
            parsed.every(function(p) { return p.type === 'function' || p.type === 'vertical'; });
        if (!ok) {
            _cmdPreviewTexKey = '';
            graphCmdPreviewEl.hidden = true;
            graphCmdPreviewEl.replaceChildren();
            return;
        }
        var texList = parsed.map(function(p, si) {
            return { tex: _cmdItemToLatex(p), color: GRAPH_SERIES_COLORS[si % GRAPH_SERIES_COLORS.length] };
        }).filter(function(it) { return !!it.tex; });
        if (!texList.length) {
            _cmdPreviewTexKey = '';
            graphCmdPreviewEl.hidden = true;
            graphCmdPreviewEl.replaceChildren();
            return;
        }
        var key = texList.map(function(it) { return it.tex; }).join('||');
        if (key === _cmdPreviewTexKey && !graphCmdPreviewEl.hidden) return;
        _cmdPreviewTexKey = key;
        _loadFormulaLib().then(function(ml) {
            if (_cmdPreviewTexKey !== key || !graphCmdPreviewEl) return;
            var list = document.createElement('div');
            list.className = 'cmd-preview-list';
            var multi = texList.length > 1;
            texList.forEach(function(it) {
                var row = document.createElement('span');
                row.className = 'cmd-preview-item';
                if (multi) {
                    var dot = document.createElement('span');
                    dot.className = 'cmd-preview-dot';
                    dot.style.background = it.color;
                    row.appendChild(dot);
                }
                var math = document.createElement('span');
                math.className = 'cmd-preview-math';
                math.innerHTML = ml.convertLatexToMarkup(it.tex);
                row.appendChild(math);
                list.appendChild(row);
            });
            graphCmdPreviewEl.replaceChildren(list);
            graphCmdPreviewEl.hidden = false;
        }).catch(function() {
            if (graphCmdPreviewEl) graphCmdPreviewEl.hidden = true;
        });
    }

    function updateGraphCmdBadge(raw) {
        var active = false;
        var label = 'Tryb: pusty';
        var parsed = null;
        if (raw.length > 0) {
            try {
                parsed = parseCommandSeries(raw);
                active = parsed.length > 0 && !parsed.some(function(p) { return p.type === 'unknown'; });
                label = graphModeLabelFromParsed(parsed);
            } catch(e) {
                active = false;
                label = 'Tryb: komenda niekompletna…';
            }
        }
        graphCommand.classList.toggle('cmd-active', active);
        if (graphCmdModeBadge) graphCmdModeBadge.classList.toggle('cmd-active', active);
        if (graphCmdModeLabel) graphCmdModeLabel.textContent = label;
        updateGraphCmdPreview(parsed);
        refreshCmdHL();
        refreshCmdSyntaxHint();
    }

    // [PL] Live podpowiedź składni (jak w Excelu/Google Sheets): w trakcie pisania
    // pokazuje wzór komendy lub aktualnie wpisywanego parametru pod polem. Sygnatury są
    // statyczne (nasze, bezpieczne do wstrzyknięcia) — nie wstawiamy tu tekstu użytkownika.
    var graphCmdSyntaxEl = document.getElementById('graphCmdSyntax');
    var CMD_SIGNATURES = [
        { test: /^\([^;,]+\s*[;,]\s*[^)]*\)|^[xy]\s*\(\s*t\s*\)\s*=/i, head: 'parametryczna', sig: '(<b>x(t); y(t)</b>)  |  x(t)=…; y(t)=… ,, [{0<=t<=2*pi}]', desc: 'krzywa parametryczna w skali 1:1 (domyślnie t od 0 do 2π).' },
        { test: /^r(?:\s*\(\s*(?:θ|theta)\s*\))?\s*=/i, head: 'biegunowa', sig: 'r = <b>f(θ)</b> ,, [{0<=theta<=2*pi}]', desc: 'wykres biegunowy w skali 1:1 (działa θ oraz theta, domyślnie 0..2π).' },
        { test: /^[a-z](?:_?\d+)?\s*\(\s*x\s*\)\s*(<=|>=|≤|≥|<|>|=)|^y\s*(<=|>=|≤|≥|<|>|=)|^(?:tg|ctg|sin|cos|tan|sqrt|cbrt|abs|ln|log)\s*\(/i, head: 'f(x)=', sig: 'f(x)=<b>wyrażenie</b> ,, [{a<=x<=b} | dla x>=0]', desc: 'wykres funkcji, nierówności (y <= …), dziedziny i suwaków (a*sin(b*x+c)). Wiele serii oddziel ;;.' },
        { test: /^[^=<>≤≥]+\by\b[^=<>≤≥]*(<=|>=|≤|≥|<|>|=)|^[^=<>≤≥]*(<=|>=|≤|≥|<|>|=)[^=<>≤≥]*\by\b/i, head: 'uwikłana', sig: '<b>F(x, y) = 0</b>  |  x^2 + y^2 <= 25', desc: 'krzywa lub nierówność uwikłana z x i y w skali 1:1 (okręgi, elipsy, hiperbole).' },
        { test: /^x\s*(<=|>=|≤|≥|<|>)\s*/i, head: 'x < c', sig: 'x < <b>c</b> | x >= <b>c</b>', desc: 'pionowa prosta lub półpłaszczyzna z cieniowaniem.' },
        { test: /^(kamera|widok|fov|pole|stozek|sto[zż]ek)/, head: 'kamera', sig: 'kamera=<b>x;y[;z]</b> ,, kąt=<b>H[;V]</b> ,, zasięg=<b>Z</b> ,, [cel=x;y;z | azymut=A[;V] | kierunek=A[;V] | krawędźL=x;y | krawędźP=x;y] ,, [pochył=P] ,, [na=D1;D2]', desc: 'pole widzenia. z = wysokość, V = pionowy FOV. Skrót pozycyjny: kamera=x;y;z;kąt;zasięg. Kąt z optyki: ogniskowa= + matryca=.' },
        { test: /^(siatka|grid)/, head: 'siatka', sig: 'siatka=<b>WxH</b> ,, co=<b>dx x dy</b> ,, [ox= ,, oy= ,, opis=]', desc: 'siatka punktów w polu W×H (dx, dy = odstępy).' },
        { test: /^(rect|prostok[aą]t)/, head: 'prostokąt', sig: 'prostokąt=<b>WxH</b> ,, [ox= ,, oy= ,, opis=]', desc: 'prostokąt; lewy dolny róg w 0;0.' },
        { test: /^(okrag|kolo|circle|okr[aą]g|ko[lł]o)/, head: 'okrąg', sig: 'okrąg=<b>R</b> ,, [ox= ,, oy=]', desc: 'okrąg o promieniu R, środek w 0;0.' },
        { test: /^(wielokat|wielok[aą]t|poly|figura)/, head: 'wielokąt', sig: 'wielokat=<b>N;R</b>  |  wielokat=<b>x;y/x;y/…</b>', desc: 'foremny (N boków, promień R) lub nieforemny (lista wierzchołków przez /).' },
        { test: /^(trojkat|tr[oó]jk[aą]t|triangle)/, head: 'trójkąt', sig: 'trojkat=<b>x;y/x;y/x;y</b>', desc: '3 wierzchołki → boki, kąty, pole, obwód.' },
        { test: /^(pitagoras|pythagoras)/, head: 'pitagoras', sig: 'pitagoras=<b>a;b</b>', desc: 'przyprostokątne a;b → przeciwprostokątna c.' },
        { test: /^(punkt|p)\s*=/, head: 'punkt', sig: 'punkt=<b>x;y</b> ,, [opis=T ,, r=P ,, z=H]', desc: 'punkt 2D w (x;y).' },
        { test: /^x\s*\(|^[xy]\s*=\s*\d+(?:[.,]\d+)?\s*(?:\/|,,|\|)/, head: 'oś / podział', sig: '<b>x=L/N</b>  |  x=L ,, co=<b>S</b> ,, [m=A/B ,, @edges ,, u=mm]', desc: 'podział osi: L = długość, N = liczba punktów, co = odstęp.' },
    ];
    var PARAM_ALIASES = {
        hfov: 'kąt', kat: 'kąt', katxy: 'kątxy', kat_poziomy: 'kątxy', 'kąt_poziomy': 'kątxy', kat_poz: 'kątxy', 'kąt_poz': 'kątxy',
        vfov: 'kątz', katz: 'kątz', pion: 'kątz', kat_pionowy: 'kątz', 'kąt_pionowy': 'kątz', kat_pion: 'kątz', 'kąt_pion': 'kątz', fovv: 'kątz', fov_v: 'kątz',
        fov: 'kąt', fov_h: 'kąt', angle: 'kąt',
        range: 'zasięg', zasieg: 'zasięg', tilt: 'pochył', pochyl: 'pochył', pochylenie: 'pochył', spad: 'pochył', 'spąd': 'pochył',
        wys: 'z', wysokosc: 'z', 'wysokość': 'z', h: 'z', target: 'cel', patrz: 'cel', bearing: 'azymut', kompas: 'azymut', dir: 'kierunek', kat_kier: 'kierunek',
        krawedzl: 'krawędźL', 'krawędźl': 'krawędźL', lewy: 'krawędźL', lewa: 'krawędźL', brzegl: 'krawędźL', rogl: 'krawędźL', left: 'krawędźL', edgel: 'krawędźL',
        krawedzp: 'krawędźP', 'krawędźp': 'krawędźP', prawy: 'krawędźP', prawa: 'krawędźP', brzegp: 'krawędźP', rogp: 'krawędźP', right: 'krawędźP', edger: 'krawędźP',
        ognisk: 'ogniskowa', ogn: 'ogniskowa', focal: 'ogniskowa', matrica: 'matryca', sensor: 'matryca', przetwornik: 'matryca', ccd: 'matryca', cmos: 'matryca',
        label: 'opis', nazwa: 'opis', step: 'co', krok: 'co', every: 'co', odstep: 'co', co_x: 'co', margin: 'm', margines: 'm',
        przy: 'na', odl: 'na', dystans: 'na',
        x0: 'ox', od_x: 'ox', y0: 'oy', od_y: 'oy',
        unit: 'u', jednostka: 'u', dia: 'r', fi: 'r', 'ø': 'r',
        zero: 'origin', offset: 'origin', od: 'origin', start: 'ms', end: 'me',
    };
    var PARAM_SIGNATURES = {
        'cel':      { sig: 'cel=<b>x;y[;z]</b>', desc: 'wyceluj kamerę w punkt; z = wysokość celu.' },
        'azymut':   { sig: 'azymut=<b>A[;V]</b>', desc: 'A = kompas (0=płn., zgodnie z zegarem), V = pion (+ w górę).' },
        'kierunek': { sig: 'kierunek=<b>A[;V]</b>', desc: 'A = matematyczny (0=prawo, przeciwnie do zegara), V = pion (+ w górę).' },
        'krawędźL': { sig: 'krawędźL=<b>x;y</b>', desc: 'przypnij LEWY brzeg FOV do punktu (alias edgeL). Płasko: dolicza oś. Z z= i kąt=H;V: traktuje punkt jak bliski narożnik na ziemi i wylicza azymut, pochył ORAZ cel= (pokazany na rysunku).' },
        'krawędźP': { sig: 'krawędźP=<b>x;y</b>', desc: 'przypnij PRAWY brzeg FOV do punktu (alias edgeR). Płasko: dolicza oś. Z z= i kąt=H;V: traktuje punkt jak bliski narożnik na ziemi i wylicza azymut, pochył ORAZ cel= (pokazany na rysunku).' },
        'ogniskowa': { sig: 'ogniskowa=<b>mm</b>', desc: 'kąt z optyki: w parze z matryca= liczy FOV = 2·atan(wymiar/(2·f)). Bez matryca= zakłada pełną klatkę 36×24.' },
        'matryca': { sig: 'matryca=<b>W[;H]</b>', desc: 'wymiary matrycy w mm (szer.;wys.) do trybu „z ogniskowej". Alias: sensor, przetwornik.' },
        'kąt':      { sig: 'kąt=<b>H[;V]</b>', desc: 'H = poziomy FOV, V = pionowy (skrót zamiast kątZ).' },
        'kątxy':    { sig: 'kątXY=<b>H</b>', desc: 'poziomy FOV (płaszczyzna XY).' },
        'kątz':     { sig: 'kątZ=<b>V</b>', desc: 'pionowy FOV (oś Z) — potrzebny do rzutu na ziemię.' },
        'zasięg':   { sig: 'zasięg=<b>Z</b>', desc: 'zasięg widzenia (promień).' },
        'pochył':   { sig: 'pochył=<b>P</b>', desc: 'pochylenie w dół (0=poziomo, 90=prosto w dół).' },
        'na':       { sig: 'na=<b>D1[;D2;D3]</b>', desc: 'poprzeczne linie granic na podanych odległościach.' },
        'z':        { sig: 'z=<b>H</b>', desc: 'wysokość montażu nad ziemią (alias: wys, h).' },
        'co':       { sig: 'co=<b>S</b> | <b>S1;S2</b> | <b>dx x dy</b>', desc: 'odstęp: stały, naprzemienny lub siatka.' },
        'm':        { sig: 'm=<b>A/B</b>', desc: 'margines: A od początku, B od końca.' },
        'ms':       { sig: 'ms=<b>A</b>', desc: 'margines początkowy (start / dół).' },
        'me':       { sig: 'me=<b>B</b>', desc: 'margines końcowy (koniec / góra).' },
        'opis':     { sig: 'opis=<b>T</b>', desc: 'podpis serii/figury (alias: label, nazwa).' },
        'label':    { sig: 'opis=<b>T</b>', desc: 'podpis serii/figury (alias: label, nazwa).' },
        'ox':       { sig: 'ox=<b>A</b>', desc: 'przesunięcie figury w poziomie (od 0;0). Alias: x0, od_x.' },
        'oy':       { sig: 'oy=<b>B</b>', desc: 'przesunięcie figury w pionie (od 0;0). Alias: y0, od_y.' },
        'r':        { sig: 'r=<b>P</b>', desc: 'promień kółka punktu / rozmiar znacznika. Alias: dia, fi, ø.' },
        'u':        { sig: 'u=<b>mm | cm | m</b>', desc: 'jednostka pokazywana w wynikach.' },
        'origin':   { sig: 'origin=<b>Z</b>', desc: 'wartość punktu zerowego osi. Alias: zero, offset, od.' },
        '@edges':    { sig: '<b>@edges</b>', desc: 'rozmieszczenie od krańców — pierwszy i ostatni punkt na krawędziach (lub na marginesach).' },
        '@between':  { sig: '<b>@between</b>', desc: 'punkty równomiernie między krańcami (z równym odstępem od brzegów).' },
        '@centered': { sig: '<b>@centered</b>', desc: 'punkty wyśrodkowane względem środka długości (połowa odstępu od brzegów).' },
    };
    var _CMD_PIPE_PARAM_RE = /^(?:[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ_][a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ_]*\s*=|[@.]|<-|->)/;
    function _splitCmdRanges(str) {
        var s = String(str || '');
        var ranges = [];
        var m, re = /,,|\|/g, last = 0;
        while ((m = re.exec(s))) {
            var sep = m[0];
            if (sep === '|') {
                var rhs = s.slice(m.index + 1).trim();
                var lhs = s.slice(last, m.index);
                var looksParam = _CMD_PIPE_PARAM_RE.test(rhs) ||
                    (/\s$/.test(lhs) && /^\s/.test(s.slice(m.index + 1)) && /^[xy]\s*\(|^punkt|^rect|^prostok|^siatka|^kamera|^okr|^wielok|^trojk|^pitag/i.test(s.trim()));
                if (!looksParam) continue;
            }
            ranges.push([last, m.index]);
            last = m.index + sep.length;
        }
        ranges.push([last, s.length]);
        return ranges;
    }
    function _splitCmdParts(str) {
        var s = String(str || '');
        return _splitCmdRanges(s).map(function(r) { return s.slice(r[0], r[1]).trim(); }).filter(Boolean);
    }
    function _hasCmdPipe(str) {
        var s = String(str || '');
        return s.indexOf('|') !== -1 && _splitCmdRanges(s).length > 1;
    }
    // Konteksty: ten sam zapis znaczy co innego zależnie od komendy.
    // (np. w kamerze 'r' = zasięg, gdzie indziej = promień punktu).
    var PARAM_CONTEXT = {
        kamera: { r: 'zasięg', d: 'zasięg', 'długość': 'zasięg', dlugosc: 'zasięg' },
    };
    // Znajduje przedziały [start,end) rozdzielone wzorcem `re` (z zachowaniem offsetów w `text`).
    function splitRanges(text, re) {
        var ranges = [], last = 0, m;
        re.lastIndex = 0;
        while ((m = re.exec(text))) { ranges.push([last, m.index]); last = m.index + m[0].length; }
        ranges.push([last, text.length]);
        return ranges;
    }
    // Który przedział obejmuje kursor (caret); domyślnie ostatni.
    function rangeAtCaret(ranges, caret) {
        for (var i = 0; i < ranges.length; i++) {
            if (caret >= ranges[i][0] && caret <= ranges[i][1]) return { r: ranges[i], i: i };
        }
        return { r: ranges[ranges.length - 1], i: ranges.length - 1 };
    }
    // Sygnatura komendy/parametru — ŚWIADOMA KURSORA: bierze serię (;;) i parametr (,, |),
    // w którym aktualnie stoi caret, a nie zawsze ostatni.
    function cmdSyntaxFor(raw, caret) {
        if (!raw || !raw.trim()) return null;
        if (caret == null || caret < 0 || caret > raw.length) caret = raw.length;
        raw = raw.split(';;').map(function(p) { return p.replace(CMD_LEAD_RE, function(w) { return ' '.repeat(w.length); }); }).join(';;'); // [EN] jak parseCommandSeries; spacje trzymają pozycję kursora
        // 1) seria pod kursorem
        var sr = rangeAtCaret(splitRanges(raw, /;;/g), caret).r;
        var seriesText = raw.slice(sr[0], sr[1]);
        var caretInSeries = caret - sr[0];
        // 2) parametr pod kursorem w tej serii
        var segRanges = _splitCmdRanges(seriesText);
        var hit = rangeAtCaret(segRanges, caretInSeries);
        var headSeg = seriesText.slice(segRanges[0][0], segRanges[0][1]).trim().toLowerCase();
        // Komenda-głowa tej serii (do okruszka „komenda › parametr" i fallbacku).
        var cmd = null;
        for (var i = 0; i < CMD_SIGNATURES.length; i++) {
            if (CMD_SIGNATURES[i].test.test(headSeg)) { cmd = CMD_SIGNATURES[i]; break; }
        }
        // 3) caret w dalszym parametrze (nie w głowie) → sygnatura tego parametru
        if (hit.i > 0) {
            var curKey = seriesText.slice(hit.r[0], hit.r[1]).trim().toLowerCase().split('=')[0].trim();
            if (curKey) {
                // kontekst komendy potrafi przemapować (np. w kamerze r = zasięg)
                var ctx = cmd && PARAM_CONTEXT[cmd.head];
                var key = (ctx && ctx[curKey]) || PARAM_ALIASES[curKey] || curKey;
                var bc = cmd ? cmd.head + ' › ' + key : key;          // okruszek
                if (PARAM_SIGNATURES[key]) return { head: bc, sig: PARAM_SIGNATURES[key].sig, desc: PARAM_SIGNATURES[key].desc };
                // nieznany parametr — pokaż komendę z notką, żeby user wiedział, że literówka/brak
                if (cmd) return { head: cmd.head + ' › ' + curKey, sig: cmd.sig, desc: 'Parametr „' + curKey + '" — nierozpoznany lub bez osobnej podpowiedzi. ' + cmd.desc };
            }
        }
        // 4) inaczej (caret w głowie) → sygnatura komendy
        return cmd;
    }
    function refreshCmdSyntaxHint() {
        if (!graphCmdSyntaxEl) return;
        var info = null;
        try {
            var caret = (document.activeElement === graphCommand) ? graphCommand.selectionStart : null;
            info = cmdSyntaxFor(graphCommand.value, caret);
        } catch (e) { info = null; }
        if (!info) { graphCmdSyntaxEl.hidden = true; graphCmdSyntaxEl.innerHTML = ''; return; }
        // Kontekstowa legenda zapisu — tylko gdy w sygnaturze są symbole, które wymagają wyjaśnienia.
        var leg = [];
        if (/\[/.test(info.sig)) leg.push('[ ] = opcjonalne');
        if (/\|/.test(info.sig)) leg.push('| = albo');
        if (/;/.test(info.sig)) leg.push('; oddziela liczby (przecinek = ułamek)');
        graphCmdSyntaxEl.hidden = false;
        graphCmdSyntaxEl.innerHTML = '<span class="cs-head">' + info.head + '</span>'
            + '<span class="cs-sig">' + info.sig + '</span>'
            + (info.desc ? '<span class="cs-desc">' + info.desc + '</span>' : '')
            + (leg.length ? '<span class="cs-legend">' + leg.join(' · ') + '</span>' : '');
    }

    // [EN] Koloryzacja składni w polu komendy — podświetla separatory (;; serie,
    // ,, oraz | parametry) i znak =, żeby od razu było widać rozgraniczniki. Warstwa
    // .cmd-hl leży pod przezroczystą textareą; tekst budujemy jednym przebiegiem regex
    // (bez ponownego skanowania wstawionego HTML).
    // Podświetla nazwy zdefiniowanych stałych w polu komendy osobnym tokenem .cmd-const,
    // żeby było widać, że „belka"/„vat" są rozpoznane jako Twoje stałe. Działa na już
    // zescapowanym tekście serii; granice słowa odporne na polskie znaki (jak w resolverach).
    function highlightCmdConstants(escSegment) {
        var cs = STATE.constants;
        if (!cs || !cs.length) return escSegment;
        var names = cs.map(function(c) { return c.name; }).filter(Boolean)
            .sort(function(a, b) { return b.length - a.length; })
            .map(function(n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
        if (!names.length) return escSegment;
        var re = new RegExp('(^|[^\\p{L}\\p{N}_])(' + names.join('|') + ')(?![\\p{L}\\p{N}_])', 'giu');
        return escSegment.replace(re, function(_m, pre, name) {
            return pre + '<span class="cmd-const">' + name + '</span>';
        });
    }

    function refreshCmdHL() {
        if (!graphCommandHL || !graphCommand) return;
        var text = graphCommand.value;
        var esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        var parts = esc.split(/(;;)/);           // [seria0, ';;', seria1, ';;', …]
        var hasMulti = parts.length > 1;         // pas serii tylko gdy jest wiele serii
        var serIdx = 0;
        graphCommandHL.innerHTML = parts.map(function(part) {
            if (part === ';;') return '<span class="sep-series">;;</span>';
            // najpierw stałe (na czystym tekście), potem separatory — kolejność chroni przed
            // wstrzykiwaniem znaczników w już wstawione <span>.
            var usePipe = _hasCmdPipe(part);
            var inner = highlightCmdConstants(part).replace(usePipe ? /(,,|\|)/g : /(,,)/g, '<span class="sep">$1</span>');
            var cls = 'ser' + (serIdx % 6) + (hasMulti ? ' band' : '');
            serIdx++;
            return '<span class="' + cls + '">' + inner + '</span>';
        }).join('');
        graphCommandHL.scrollTop = graphCommand.scrollTop;
        graphCommandHL.scrollLeft = graphCommand.scrollLeft;
    }

    graphCommand.addEventListener('input', function() {
        setCommandError('');
        updateGraphCmdBadge(graphCommand.value.trim());
    });
    graphCommand.addEventListener('change', function() { updateGraphCmdBadge(graphCommand.value.trim()); });
    // Ruch kursora (klik, strzałki, zaznaczenie) — odśwież podpowiedź pod aktualną pozycją.
    ['keyup', 'click', 'select', 'focus'].forEach(function(ev) {
        graphCommand.addEventListener(ev, refreshCmdSyntaxHint);
    });
    graphCommand.addEventListener('scroll', function() {
        if (graphCommandHL) { graphCommandHL.scrollTop = graphCommand.scrollTop; graphCommandHL.scrollLeft = graphCommand.scrollLeft; }
    });
    refreshCmdHL();

    /* [PL] Własny uchwyt zmiany wysokości pola komendy — większy cel dotykowy niż
       natywny róg textarei. Pointer Events: jednolicie mysz / dotyk / pióro. */
    (function initCmdResize() {
        var grip = document.getElementById('graphCmdResize');
        if (!grip || !graphCommand) return;
        var startY = 0, startH = 0, active = false;
        function clampH(h) { return Math.max(60, Math.min(h, Math.round(window.innerHeight * 0.6))); }
        function onMove(e) {
            if (!active) return;
            graphCommand.style.height = clampH(startH + (e.clientY - startY)) + 'px';
            if (graphCommandHL) graphCommandHL.scrollTop = graphCommand.scrollTop;
            e.preventDefault();
        }
        function onUp(e) {
            active = false;
            grip.classList.remove('dragging');
            try { grip.releasePointerCapture(e.pointerId); } catch (_) {}
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
        }
        grip.addEventListener('pointerdown', function(e) {
            active = true;
            startY = e.clientY;
            startH = graphCommand.offsetHeight;
            grip.classList.add('dragging');
            try { grip.setPointerCapture(e.pointerId); } catch (_) {}
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onUp);
            e.preventDefault();
        });
        // A11y: strzałki góra/dół zmieniają wysokość, gdy uchwyt ma fokus.
        grip.addEventListener('keydown', function(e) {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            graphCommand.style.height = clampH(graphCommand.offsetHeight + (e.key === 'ArrowDown' ? 24 : -24)) + 'px';
            if (graphCommandHL) graphCommandHL.scrollTop = graphCommand.scrollTop;
            e.preventDefault();
        });
        // Dwuklik/dwa tapnięcia w uchwyt — reset do wysokości domyślnej.
        grip.addEventListener('dblclick', function() { graphCommand.style.height = ''; });
    })();

    /* [EN] Sign toggle buttons for margin inputs */
    document.addEventListener('click', function(e) {
        var targetEl = /** @type {Element | null} */ (e.target);
        var btn = targetEl && targetEl.closest('.sign-toggle');
        if (!btn) return;
        var targetId = btn.getAttribute('data-target');
        var input = /** @type {HTMLInputElement | null} */ (targetId ? document.getElementById(targetId) : null);
        if (!input) return;
        /* [EN] Toggle sign: tap ± to quickly swap between positive and negative */
        var raw = input.value.trim();
        if (raw === '' || raw === '-') {
            input.value = '0';
        } else if (raw.charAt(0) === '-') {
            input.value = raw.slice(1);
        } else {
            input.value = '-' + raw;
        }
        /* [EN] Trigger input event so updateEngineering() fires */
        input.dispatchEvent(new Event('input', { bubbles: true }));
        /* [EN] Refocus the input so user can keep typing */
        input.focus();
    });

    /* ============================================================
       [EN] GRAPH MODULE — functions, commands, and easy X division
       ============================================================ */
    /** @param {any} value @param {number} [fallback] @returns {number} */
    function parseGraphNumber(value, fallback) {
        var n = parseFloat(normalizeNumberText(value));
        return isFinite(n) ? n : fallback;
    }

    // [PL] Rozdziela składowe wartości (współrzędne, listy) po ';'. Średnik jest JEDYNYM
    // separatorem składowych — dzięki temu ',' jest wolny jako przecinek dziesiętny
    // (np. cel=10,5;8 → (10.5, 8); kąt=90;55 → poziom 90, pion 55).
    function splitVals(value) {
        return String(value == null ? '' : value).split(';').map(function(t) { return t.trim(); });
    }

    // [EN] Twarda sanityzacja zakresu osi — żadne pole nie może rozwalić renderu:
    // wartości skończone i ograniczone co do wielkości (±1e9), odwrócone min/max
    // automatycznie zamieniane, a rozpiętość nigdy mniejsza niż 1e-6 (żeby mianowniki
    // w worldToScreen nie eksplodowały ani nie dzieliły przez ~0). To fundament,
    // na którym opiera się cała reszta zabezpieczeń.
    var GRAPH_AXIS_LIMIT = 1e9;
    var _graphExactBounds = null;
    var _graphBoundText = null;
    function _formatBoundInput(val, span) {
        var num = Number(val);
        if (!isFinite(num) || num === 0) return '0';
        if (isFinite(span) && span > 0 && span < 1e-2) {
            var dec = Math.min(10, Math.max(6, Math.ceil(-Math.log10(span)) + 3));
            return String(parseFloat(num.toFixed(dec)));
        }
        return formatRawNum(num);
    }
    function getGraphBounds() {
        function clampAxis(v, fb) {
            if (!isFinite(v)) return fb;
            return Math.max(-GRAPH_AXIS_LIMIT, Math.min(GRAPH_AXIS_LIMIT, v));
        }
        var useExact = _graphExactBounds && _graphBoundText &&
            graphXMin.value === _graphBoundText.xMin && graphXMax.value === _graphBoundText.xMax &&
            graphYMin.value === _graphBoundText.yMin && graphYMax.value === _graphBoundText.yMax;
        var xMin = clampAxis(useExact ? _graphExactBounds.xMin : parseGraphNumber(graphXMin.value, -10), -10);
        var xMax = clampAxis(useExact ? _graphExactBounds.xMax : parseGraphNumber(graphXMax.value, 10), 10);
        var yMin = clampAxis(useExact ? _graphExactBounds.yMin : parseGraphNumber(graphYMin.value, -10), -10);
        var yMax = clampAxis(useExact ? _graphExactBounds.yMax : parseGraphNumber(graphYMax.value, 10), 10);
        if (xMin > xMax) { var tx = xMin; xMin = xMax; xMax = tx; }
        if (yMin > yMax) { var ty = yMin; yMin = yMax; yMax = ty; }
        if (xMax - xMin < 1e-6) xMax = xMin + 1e-6;
        if (yMax - yMin < 1e-6) yMax = yMin + 1e-6;
        return { xMin: xMin, xMax: xMax, yMin: yMin, yMax: yMax };
    }

    // [EN] Kadr dopasowany do chmury punktów (fit-to-content): bbox + ~12% marginesu.
    // Dla zdegenerowanych przypadków (pojedynczy punkt / zerowa rozpiętość) daje sensowne
    // okno wokół. Zwraca null, gdy brak skończonych punktów.
    function fitBoundsToPoints(points) {
        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (var i = 0; i < points.length; i++) {
            var p = points[i];
            if (!p || !isFinite(p.x) || !isFinite(p.y)) continue;
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        }
        if (!isFinite(minX)) return null;
        var spanX = maxX - minX, spanY = maxY - minY;
        var padX = spanX > 0 ? spanX * 0.12 : Math.max(1, Math.abs(maxX) * 0.5);
        var padY = spanY > 0 ? spanY * 0.12 : Math.max(1, Math.abs(maxY) * 0.5);
        return { xMin: minX - padX, xMax: maxX + padX, yMin: minY - padY, yMax: maxY + padY };
    }

    // [EN] Zrównuje skalę px/jednostkę na obu osiach (okrąg = okrąg, nie elipsa).
    // Tylko POWIĘKSZA zakres osi o większej skali — nic nie przycina.
    function equalizeGraphAspect() {
        var b = getGraphBounds();
        // [EN] Proporcje liczymy z AKTUALNEGO rozmiaru canvasa (a nie ze starych
        // GRAPH_LOGICAL_W/H sprzed poprzedniego renderu) — inaczej po zmianie rozmiaru
        // (portret/fullscreen/obrót) okrąg robi się elipsą, a stożki/prostokąty się rozciągają.
        var rect = graphCanvas.getBoundingClientRect();
        var cw = Math.round(rect.width) || GRAPH_LOGICAL_W;
        var ch = Math.round(rect.height) || GRAPH_LOGICAL_H;
        var drawW = cw - 2 * GRAPH_PAD;
        var drawH = ch - 2 * GRAPH_PAD;
        if (drawW <= 0 || drawH <= 0) return;
        var xRange = b.xMax - b.xMin;
        var yRange = b.yMax - b.yMin;
        if (xRange <= 0 || yRange <= 0) return;
        var xScale = drawW / xRange;
        var yScale = drawH / yRange;
        var target = Math.min(xScale, yScale);
        var needX = drawW / target;
        var needY = drawH / target;
        var nb = { xMin: b.xMin, xMax: b.xMax, yMin: b.yMin, yMax: b.yMax };
        var changed = false;
        if (needX > xRange + 1e-9) {
            var cx = (b.xMin + b.xMax) / 2;
            nb.xMin = cx - needX / 2;
            nb.xMax = cx + needX / 2;
            changed = true;
        }
        if (needY > yRange + 1e-9) {
            var cy = (b.yMin + b.yMax) / 2;
            nb.yMin = cy - needY / 2;
            nb.yMax = cy + needY / 2;
            changed = true;
        }
        if (changed) setGraphBounds(nb);
    }

    function graphToScreen(x, y, bounds, w, h, pad) {
        var sx = pad + ((x - bounds.xMin) / (bounds.xMax - bounds.xMin)) * (w - pad * 2);
        var sy = h - pad - ((y - bounds.yMin) / (bounds.yMax - bounds.yMin)) * (h - pad * 2);
        return { x: sx, y: sy };
    }

    function niceGridStep(range) {
        var raw = range / 8;
        var pow = Math.pow(10, Math.floor(Math.log10(raw || 1)));
        var normalized = raw / pow;
        if (normalized >= 5) return 5 * pow;
        if (normalized >= 2) return 2 * pow;
        return pow;
    }

    var GRAPH_PAD = 46;
    var GRAPH_LOGICAL_W = 900, GRAPH_LOGICAL_H = 520;
    var graphShowGrid = true;   // pasek narzędzi: siatka wł/wył (osie i liczby zostają)
    var graphPiGrid = false;    // siatka trygonometryczna (wielokrotności π/2)
    var _graphParams = {};      // suwaki parametrów: { a: { val, min, max, step, playing, dir } }
    var _graphParamRaf = 0;
    var _graphLastCompiled = [];
    var _graphSpecialPoints = [];
    var _graphTrace = null;     // aktywny trace / punkt szczególny { x, y, sx, sy, color, si, special, label, pinned }
    var _graphTracePill = $('#graphTracePill');
    var _graphSlidersEl = $('#graphSliders');
    var graphPiBtn = $('#graphPiBtn');
    var _graphExportMenu = null;

    // [EN] Etykiety wizualizacji: w viewporcie świata mają STAŁĄ wielkość na ekranie
    // (graphLabelScale=1) — zoom zmienia zakres, nie skaluje bitmapy. Flaga szczegółu
    // steruje gęstością podpisów zależnie od dostępnego miejsca (ekran/mobilka/fullscreen).
    var graphLabelScale = 1;
    var showLabelDetail = true;
    var labelDetailLevel = 1;   // 0 = mniej podpisów (wąsko), 1 = normalnie, 2 = więcej (fullscreen)
    var graphLabelGap = 2;      // wymagany luz między etykietami; większy na małym canvasie = szybsze chowanie
    function computeLabelScale() {
        // [EN] Viewport świata: zoom zmienia widoczny zakres i przerysowuje wektorowo,
        // więc 1 px logiczny = 1 px CSS. Etykiety mają STAŁĄ wielkość (graphLabelScale=1)
        // i zawsze są ostre — koniec z dzieleniem fontu przez skalę CSS.
        graphLabelScale = 1;
        var fs = (typeof isGraphFsMode !== 'undefined' && isGraphFsMode);
        var compact = !fs && (typeof window !== 'undefined') &&
            ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 620);
        // Poziom szczegółu zależy od dostępnego miejsca (ekran), nie od zoomu:
        // pełny ekran = więcej podpisów, wąsko/mobilka = mniej (mniej tłoku).
        labelDetailLevel = fs ? 2 : (compact ? 0 : 1);
        showLabelDetail = labelDetailLevel >= 1;
        // Mało miejsca (mobilka / mały canvas) → większy wymagany luz, więc etykiety
        // szybciej się chowają zamiast nachodzić. Zoom/fullscreen → mniejszy luz, więcej pokazane.
        var tiny = (GRAPH_LOGICAL_W < 430 || GRAPH_LOGICAL_H < 330);
        graphLabelGap = (!fs && (compact || tiny)) ? 7 : 2;
    }
    function lblFont(weight, px) {
        var size = Math.max(8, Math.round(px * graphLabelScale));
        return (weight ? weight + ' ' : '') + size + 'px ' + getComputedStyle(document.body).fontFamily;
    }

    // [EN] HiDPI/retina: bufor canvasa = logiczny rozmiar × skala (devicePixelRatio
    // z lekkim supersamplingiem), a kontekst skalujemy. Dzięki temu twarde piksele
    // kodu (pad, fonty, grubości linii) pozostają logiczne, a obraz jest ostry —
    // mniej pikselozy, zwłaszcza przy zoomie CSS i dużych liczbach. Limit ×3, by nie
    // tworzyć gigantycznego bufora. Zwraca logiczne wymiary do rysowania.
    function setCanvasHiDPI(canvas, ctx) {
        canvas = canvas || graphCanvas;
        ctx = ctx || graphCtx;
        // [EN] Rozmiar logiczny = realny rozmiar CSS canvasa (responsywny — wypełnia
        // kontener). Gdy element jest ukryty (rect=0), używamy ostatniego znanego /
        // domyślnego, by nie rysować do bufora 0×0.
        var rect = canvas.getBoundingClientRect();
        var logicalW = Math.round(rect.width)  || canvas._logicalW || 900;
        var logicalH = Math.round(rect.height) || canvas._logicalH || 520;
        canvas._logicalW = logicalW;
        canvas._logicalH = logicalH;
        // Trzymaj globalne wymiary rysowania w zgodzie (czytane przez funkcje rysujące).
        if (canvas === graphCanvas) { GRAPH_LOGICAL_W = logicalW; GRAPH_LOGICAL_H = logicalH; }
        // Bufor = rozmiar logiczny × DPR (ostro na retinie). Brak supersamplingu — nie
        // skalujemy już bitmapy CSS, więc nie ma potrzeby nadpróbkowania.
        var dpr = window.devicePixelRatio || 1;
        var scale = Math.min(Math.max(dpr, 1), 2.5);
        // Limit bufora: na bardzo dużych ekranach/fullscreenie nie pozwól, by bok bufora
        // przekroczył 4096 px — inaczej rośnie zużycie pamięci GPU i pojawiają się lagi.
        var maxSide = Math.max(logicalW, logicalH) * scale;
        if (maxSide > 4096) scale *= 4096 / maxSide;
        var W = Math.round(logicalW * scale);
        var H = Math.round(logicalH * scale);
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        computeLabelScale();   // skala etykiet aktualna przed każdym malowaniem canvasa
        return { w: logicalW, h: logicalH };
    }

    function drawGraphBase(bounds) {
        refreshGraphThemeColors();
        var ctx = graphCtx;
        var dims = setCanvasHiDPI(graphCanvas, ctx);
        var w = dims.w;
        var h = dims.h;
        var pad = GRAPH_PAD;
        computeLabelScale();
        resetGraphLabels();   // nowy render → czysty rejestr boksów etykiet (anty-nakładanie)
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = GRAPH_THEME_COLORS.paper;
        ctx.fillRect(0, 0, w, h);

        var xStepCustom = graphXStep ? parseFloat(graphXStep.value) : NaN;
        var yStepCustom = graphYStep ? parseFloat(graphYStep.value) : NaN;
        var GE = window.MATM0_GRAPH_ENGINE;
        var yStep = (isFinite(yStepCustom) && yStepCustom > 0) ? yStepCustom : niceGridStep(bounds.yMax - bounds.yMin);

        ctx.lineWidth = 1;
        ctx.strokeStyle = GRAPH_THEME_COLORS.grid;
        ctx.fillStyle = GRAPH_THEME_COLORS.axisText;
        ctx.font = lblFont('600', 11);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        var xTicks = (GE && graphPiGrid && !(isFinite(xStepCustom) && xStepCustom > 0))
            ? GE.computeAxisTicks(bounds.xMin, bounds.xMax, NaN, true)
            : null;
        var lastXLabelRight = -Infinity;
        if (xTicks) {
            for (var ti = 0; ti < xTicks.length; ti++) {
                var xt = xTicks[ti];
                var xts = graphToScreen(xt.val, 0, bounds, w, h, pad).x;
                if (xts < pad - 1 || xts > w - pad + 1) continue;
                if (graphShowGrid) {
                    ctx.beginPath(); ctx.moveTo(xts, pad); ctx.lineTo(xts, h - pad); ctx.stroke();
                }
                var xtw = ctx.measureText(xt.label).width;
                if (xts - xtw / 2 >= lastXLabelRight + 6) {
                    ctx.fillText(xt.label, xts, h - pad + 8);
                    lastXLabelRight = xts + xtw / 2;
                }
            }
        } else {
            var xStep = (isFinite(xStepCustom) && xStepCustom > 0) ? xStepCustom : niceGridStep(bounds.xMax - bounds.xMin);
            if ((bounds.xMax - bounds.xMin) / xStep > 120) xStep = niceGridStep(bounds.xMax - bounds.xMin);
            var xStart = Math.ceil(bounds.xMin / xStep) * xStep;
            for (var x = xStart, xIter = 0; x <= bounds.xMax + xStep * 1e-6 && xIter < 120; x += xStep, xIter++) {
                var xs = graphToScreen(x, 0, bounds, w, h, pad).x;
                if (xs < pad - 1 || xs > w - pad + 1) continue;
                if (graphShowGrid) {
                    ctx.beginPath();
                    ctx.moveTo(xs, pad);
                    ctx.lineTo(xs, h - pad);
                    ctx.stroke();
                }
                var xLbl = formatNum(Math.abs(x) < xStep * 1e-9 ? 0 : x);
                var xw = ctx.measureText(xLbl).width;
                if (xs - xw / 2 >= lastXLabelRight + 6) {
                    ctx.fillText(xLbl, xs, h - pad + 8);
                    lastXLabelRight = xs + xw / 2;
                }
            }
        }

        if ((bounds.yMax - bounds.yMin) / yStep > 120) yStep = niceGridStep(bounds.yMax - bounds.yMin);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        var yStart = Math.ceil(bounds.yMin / yStep) * yStep;
        var lastYLabelY = Infinity;
        for (var y = yStart, yIter = 0; y <= bounds.yMax + yStep * 1e-6 && yIter < 120; y += yStep, yIter++) {
            var ys = graphToScreen(0, y, bounds, w, h, pad).y;
            if (ys < pad - 1 || ys > h - pad + 1) continue;
            if (graphShowGrid) {
                ctx.beginPath();
                ctx.moveTo(pad, ys);
                ctx.lineTo(w - pad, ys);
                ctx.stroke();
            }
            if (Math.abs(lastYLabelY - ys) >= 14) {
                var yLbl = formatNum(Math.abs(y) < yStep * 1e-9 ? 0 : y);
                ctx.fillText(yLbl, pad - 8, ys);
                lastYLabelY = ys;
            }
        }

        ctx.strokeStyle = GRAPH_THEME_COLORS.axisStroke;
        ctx.lineWidth = 2;
        if (bounds.yMin <= 0 && bounds.yMax >= 0) {
            var axisY = graphToScreen(0, 0, bounds, w, h, pad).y;
            ctx.beginPath();
            ctx.moveTo(pad, axisY);
            ctx.lineTo(w - pad, axisY);
            ctx.stroke();
        }
        if (bounds.xMin <= 0 && bounds.xMax >= 0) {
            var axisX = graphToScreen(0, 0, bounds, w, h, pad).x;
            ctx.beginPath();
            ctx.moveTo(axisX, pad);
            ctx.lineTo(axisX, h - pad);
            ctx.stroke();
        }

        return pad;
    }

    function splitCommandSeries(raw) {
        return String(raw || '')
            .split(/\s*;;\s*|\n+/)
            .map(function(s) { return s.trim(); })
            .filter(Boolean);
    }

    // [EN] zapisana funkcja f: „f(2x)” → jej wzór z (2x) w miejscu x. Nagłówek „f(t) = …” to nowa definicja, a samo „f” bez nawiasu
    //      to zwykła litera (oś, parametr, opcja „u=m”) — jedno i drugie zostaje bez zmian.
    function expandFunctionCalls(text, escapedName, body) {
        var re = new RegExp('(^|[^\\p{L}\\p{N}_])' + escapedName + '\\s*\\(', 'giu'), out = '', from = 0, m;
        while ((m = re.exec(text))) {
            var start = re.lastIndex, end = start, depth = 1;
            for (; end < text.length && depth > 0; end++) { if (text[end] === '(') depth++; else if (text[end] === ')') depth--; }
            if (depth > 0) break; // niedomknięty nawias: jeszcze się pisze
            var arg = text.slice(start, end - 1);
            if (!arg.trim() || (/^\s*[a-z]\s*$/i.test(arg) && /^\s*=/.test(text.slice(end)))) continue;
            out += text.slice(from, m.index) + m[1] + '(' + window.MATM0_FNS.swapVar(window.MATM0_NUMERIC.explicitArgs(body, ['x']), 'x', '((' + arg + '))') + ')';
            from = re.lastIndex = end;
        }
        return out + text.slice(from);
    }

    // Stała może też trzymać WYRYWEK KOMENDY (np. belka = „x=120/4 ,, @edges"). W komendach
    // podstawiamy DOSŁOWNIE (bez owijania w nawias — inaczej składnia komendy by się rozsypała),
    // z tymi samymi granicami słowa odpornymi na polskie znaki. Iteracja: stała w stałej.
    function resolveCommandConstants(raw, constants) {
        if (!constants || !constants.length) return String(raw || '');
        var sorted = constants.filter(function(c) { return c && c.name && c.kind !== 'unit' && c.value != null && String(c.value) !== ''; })
            .sort(function(a, b) { return String(b.name).length - String(a.name).length; });
        if (!sorted.length) return String(raw || '');
        var result = String(raw || '');
        for (var pass = 0; pass < 5; pass++) {
            var before = result;
            sorted.forEach(function(c) {
                var val = String(c.value);
                var wrap = !/,,|;;|@|\|=|\s/.test(val) && /[+\-*/]/.test(val) && !/^\(.*\)$/.test(val) && !looksLikeCommand(val);
                var sub = wrap ? '(' + val + ')' : val;
                var escaped = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                if (window.MATM0_PARSER.isFuncConst(c)) { result = expandFunctionCalls(result, escaped, val); return; }
                var re = new RegExp('(^|[^\\p{L}\\p{N}_])(' + escaped + ')(?![\\p{L}\\p{N}_])', 'giu');
                result = result.replace(re, function(_m, pre) { return pre + sub; });
            });
            if (result === before) break;
        }
        return result;
    }

    function looksLikeCommand(s) {
        if (/,,|;;|@/.test(s) || _hasCmdPipe(s)) return true;
        try {
            return parseCommandSeries(s, true).some(function(p) { return p.type === 'geometry' || p.type === 'division'; });
        } catch (e) { return false; }
    }

    function parseCommandSeries(raw, _noConst) {
        // Rozwiń stałe-komendy PRZED podziałem na serie (stała może wstrzyknąć całą serię z „;;").
        // _noConst=true pomija rozwijanie (używane w looksLikeCommand, by uniknąć rekurencji).
        if (!_noConst) raw = resolveCommandConstants(raw, STATE.constants);
        var series = splitCommandSeries(raw);
        return [].concat.apply([], series.map(function(part) {
            var item = naturalGeometry(part.replace(CMD_LEAD_RE, ''));
            var def = window.MATM0_HINT && window.MATM0_HINT.functionDef(item); // „h(t) = sin(t)”: wykres zna tylko x; samo „x(t) = …” to połowa krzywej
            if (def && def.v !== 'x' && !/^[xy]$/i.test(def.name)) item = 'f(x)=' + def.bodyX;
            var one = parseCommandItem(item);
            return one.type === 'unknown' ? explainUnknown(item, one) : [one];
        }));
    }

    // Słowo przed wzorem jest opcjonalne: „wykres x^2-3”, „narysuj wykres funkcji y=x^2”, „plot sin(x)”.
    // „plot + x”, „wykres - x”: to nazwa w działaniu, nie polecenie; po „wykres funkcji” minus należy już do wzoru.
    var CMD_LEAD_RE = /^\s*(?:(?:na)?rysuj|plot|wykresy?)(?:(?:\s+wykresy?(?:\s+funkcj[ięe])?|\s+funkcj[ięe])(?:\s*:\s*|\s+(?![\s:*/^=]|\+\s))|(?:\s*:\s*|\s+(?![\s:*/^=]|[+\-−]\s)))(?=\S)/i;
    // Figura po polsku bez „=”: „prostokąt 100x50” → „prostokąt=100x50”, „okrąg r=50” → „okrąg=50”.
    function naturalGeometry(item) {
        return item
            .replace(/^(rect|prostok[aą]t)\s+(\d+(?:[.,]\d+)?)\s*(?:x|×|na)\s*(\d+(?:[.,]\d+)?)(?=\s*(?:$|,,|\|))/i, '$1=$2x$3')
            .replace(/^(circle|okr[aą]g|ko[lł]o)\s+(?:o\s+promieniu\s+|r\s*=?\s*)?(\d+(?:[.,]\d+)?)(?=\s*(?:$|,,|\|))/i, '$1=$2');
    }
    /** „trójkąt 3 4 5”: trzy boki; null, gdy to nie ten zapis */
    function triangleFromSides(item) {
        // goły przecinek to ułamek („3,4 5,6” = dwa boki); oddziela dopiero ze spacją albo w trzech całkowitych „3,4,5”
        var m = /^(?:triangle|tr[oó]jk[aą]t)\s+(?:o\s+bokach\s+)?(\d+(?:[.,]\d+)?)(?:\s*[;x×]\s*|,?\s+)(\d+(?:[.,]\d+)?)(?:\s*[;x×]\s*|,?\s+)(\d+(?:[.,]\d+)?)\s*$/i.exec(item)
            || /^(?:triangle|tr[oó]jk[aą]t)\s+(?:o\s+bokach\s+)?(\d+),(\d+),(\d+)\s*$/i.exec(item);
        if (!m) return null;
        var a = parseGraphNumber(m[1], 0), b = parseGraphNumber(m[2], 0), c = parseGraphNumber(m[3], 0);
        if (!(a + b > c && a + c > b && b + c > a)) {
            return { type: 'trojkat', error: 'Z boków ' + [a, b, c].map(formatNum).join(', ') + ' nie da się zbudować trójkąta: suma dwóch boków musi być większa od trzeciego.' };
        }
        var px = (b * b + c * c - a * a) / (2 * c);
        return { type: 'trojkat', vertices: [{ x: 0, y: 0 }, { x: c, y: 0 }, { x: px, y: Math.sqrt(Math.max(0, b * b - px * px)) }], ox: 0, oy: 0, label: '', oz: 0 };
    }
    var FIGURE_HINTS = [
        [/^(?:rect|prostok[aą]t)(?![a-zà-ż])/i, 'Prostokąt zapisz tak: prostokąt=100x50'],
        [/^(?:circle|okr[aą]g|ko[lł]o)(?![a-zà-ż])/i, 'Okrąg zapisz tak: okrąg=50 (50 to promień)'],
        [/^(?:triangle|tr[oó]jk[aą]t)(?![a-zà-ż])/i, 'Trójkąt zapisz bokami: trójkąt 3 4 5, albo wierzchołkami: trójkąt=0;0/4;0/0;3'],
        [/^punkt(?![a-zà-ż])/i, 'Punkt zapisz tak: punkt=10;20'],
        [/^(?:siatka|grid)(?![a-zà-ż])/i, 'Siatkę zapisz tak: siatka=400x300 ,, co=100x100'],
        [/^(?:wielok[aą]t|poly)(?![a-zà-ż])/i, 'Wielokąt zapisz tak: wielokąt=6;50 (6 boków, promień 50)'],
    ];
    /** Podział na najwyższym poziomie nawiasów; „1,5” to liczba, nie dwa kawałki. @param {string} s @param {RegExp} sepRe */
    function splitTop(s, sepRe) {
        var out = [], depth = 0, from = 0, m;
        for (var i = 0; i < s.length; i++) {
            var c = s.charAt(i);
            if ('([{'.indexOf(c) >= 0) depth++;
            else if (')]}'.indexOf(c) >= 0) depth--;
            else if (depth === 0 && (m = sepRe.exec(s.slice(i))) && !(c === ',' && /\d$/.test(s.slice(0, i)) && /^,\d/.test(s.slice(i)))) {
                out.push(s.slice(from, i)); i += m[0].length - 1; from = i + 1;
            }
        }
        return out.concat(s.slice(from)).map(function(p) { return p.trim(); }).filter(Boolean);
    }
    /** „x>0”, „x<5” → „0<x<5”; gdy warunków nie da się złożyć, ogólny wzór, a nie ich część. @param {string[]} conds @param {number[]} xs policzone granice */
    function joinBounds(conds, xs) {
        if (conds.length === 1) return conds[0];
        var lo = null, hi = null;
        for (var i = 0; i < conds.length; i++) {
            var m = /^x\s*(<=|>=|[<>≤≥])\s*([^<>=≤≥]+)$/i.exec(conds[i]);
            var side = m && { num: m[2].trim(), val: xs[i], op: /=|≤|≥/.test(m[1]) ? '<=' : '<' };
            if (side && m && /[>≥]/.test(m[1]) && !lo) lo = side;
            else if (side && m && /[<≤]/.test(m[1]) && !hi) hi = side;
            else return '0 <= x <= 5';
        }
        return lo && hi && !(lo.val >= hi.val) ? lo.num + lo.op + 'x' + hi.op + hi.num : '0 <= x <= 5';
    }
    /* Wpis, którego parser nie zna: najpierw próba dwóch wykresów („sin(x); cos(x)”, „sin(x), cos(x)”, „sin(x) i cos(x)”),
       potem podpowiedź właściwego zapisu. Wołane tylko po błędzie, więc przedziały, krzywe (x(t); y(t)) i parametry zostają nietknięte. */
    function explainUnknown(item, one) {
        var hint = function(/** @type {string} */ msg) { return [{ type: 'unknown', raw: item, error: msg, hint: true }]; };
        if (/^(?:(?:na)?rysuj|plot|wykres(?:y)?)(?:\s+wykres(?:y)?)?(?:\s+funkcj[ięe])?$/i.test(item)) return hint('Dopisz wzór, np. wykres x^2 - 3');
        var tri = triangleFromSides(item);
        if (tri) return [{ type: 'geometry', raw: item, data: tri }];
        for (var i = 0; i < FIGURE_HINTS.length; i++) {
            if (/** @type {RegExp} */ (FIGURE_HINTS[i][0]).test(item)) return hint(/** @type {string} */ (FIGURE_HINTS[i][1]));
        }
        if (/(?:^|[^a-z])t(?![a-z])/i.test(item)) return [one]; // krzywa parametryczna z błędem, nie dwa wykresy
        if (/[^\s;,|&]\s*[a-z]\(x\)\s*=/i.test(item)) return [one]; // złożenie „f(g(x)) f(x)=x^2, g(x)=x+1”
        var soft = splitTop(item, /^(?:[;,]|\s(?:i|oraz|and)\s)/i);
        var parts = soft.length > 1 ? soft : splitTop(item, /^(?:\|+|&+|,,)/);
        var hasX = function(/** @type {string} */ p) { return /(?:^|[^a-z])[xy](?![a-wz])/i.test(p); };
        if (soft.length === 1 && soft[0] !== item) return [parseCommandItem(soft[0])]; // „sin(x);”
        if (parts.length < 2 || !parts.every(hasX)) return [one];
        var parsed = parts.map(parseCommandItem);
        if (!parsed.every(function(p) { return p.type === 'function' || p.type === 'vertical'; })) return [one];
        if (parsed[0].type === 'function' && parsed.slice(1).every(function(p) { return p.type === 'vertical' && p.ineq; })) {
            return hint('Przedział zapisz w klamrach: ' + parts[0] + ' {' + joinBounds(parts.slice(1), parsed.slice(1).map(function(p) { return p.x; })) + '}');
        }
        return soft.length > 1 ? parsed : hint('Dwa wykresy rozdziel ;; albo Enterem: ' + parts.join(' ;; '));
    }

    /** @param {string} item @returns {any} */
    function parseCommandItem(item) {
            var geo = parseGeometryCommand(item);
            if (geo) return { type: 'geometry', raw: item, data: geo };

            try {
                var division = parseDivisionCommand(item);
                if (division) return { type: 'division', raw: item, data: division };
            } catch (e) {
                return { type: 'unknown', raw: item, error: (e && e.message) || 'Nieprawidłowa komenda', hint: true };
            }

            // Prosta pionowa: x = c albo półpłaszczyzna x < c / x >= c; funkcje + nierówności + dziedzina + parametry
            var GE = window.MATM0_GRAPH_ENGINE;
            if (GE && typeof GE.parseFunctionSpec === 'function') {
                var spec = GE.parseFunctionSpec(item, { constants: STATE.constants });
                if (spec) {
                    if (spec.kind === 'error') return { type: 'unknown', raw: item, error: spec.error };
                    if (spec.kind === 'vertIneq') return { type: 'vertical', raw: item, x: spec.x, ineq: spec.ineq, dashed: spec.dashed, spec: spec };
                    return { type: 'function', raw: item, data: item, spec: spec };
                }
            }

            // Prosta pionowa: x = c (np. x = 3, x = -2.5, x = pi/2) — bez x po prawej stronie
            var vertMatch = item.match(/^x\s*=\s*(.+)$/i);
            if (vertMatch && vertMatch[1].indexOf(',,') === -1 && !_hasCmdPipe(vertMatch[1])) {
                try {
                    var vfn = compileGraphExpression(vertMatch[1]);
                    var vx0 = vfn(0), vx1 = vfn(1);
                    if (isFinite(vx0) && vx0 === vx1) return { type: 'vertical', raw: item, x: vx0 };
                } catch (_ve) {}
            }

            // [EN] funkcja musi się skompilować — inaczej nie udajemy wykresu: „podziel 240 cm na 5” dawało
            //      „Tryb: funkcja”, pusty wykres i wpis w historii chipów (audyt #65)
            try {
                var fnFallback = compileGraphExpression(item);
                fnFallback(0);
            } catch (e) {
                return { type: 'unknown', raw: item, error: (e && e.message) || 'Nieprawidłowa komenda' };
            }
            return { type: 'function', raw: item, data: item };
    }

    function parsePipeCommand(command) {
        var raw = String(command || '').trim();
        if (!_hasCmdPipe(raw) && raw.indexOf(',,') === -1 && !/^(?:[xy]\s*(?:\(|[:=])|\d)/i.test(raw)) return null;

        var parts = _splitCmdParts(raw);
        var head = parts.shift() || '';
        // tylko jawny podział: z parametrami, z nazwą „(d)” albo „x=120/-3”; „120/-3” i „y=120/-3” to zwykła stała −40
        var negCount = /^(?:([xy])\s*(\([^)]*\))?\s*[:=]\s*)?(\d+(?:[.,]\d+)?)\s*\/\s*[-−]\s*\d+$/i.exec(head);
        if (negCount && (parts.length || negCount[2] || (/x/i.test(negCount[1] || '') && parseGraphNumber(negCount[3], 0) > 12))) throw new Error('Liczba części musi być dodatnia, np. x=120/4.');
        var headMatch = head.match(/^(?:([xy])\s*(?:\(\s*([^)]+)\s*\))?\s*[:=]\s*)?(-?\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?$/i);
        if (!headMatch) return null;
        // [EN] Gołe „y = 5”, „x = 3”, „5” bez /N, nazwy (d) ani parametrów ,,/| to funkcja/prosta, nie belka 1D.
        //      Ułamki typu y=1/2, x=1/2, y=-5/2 bez opcji komendy ani nazwy osi (d) też zostawiamy wykresom.
        var headLen = parseGraphNumber(headMatch[3], 0);
        if (!parts.length && !headMatch[2]) {
            if (!headMatch[4] || headLen <= 0 || Math.abs(headLen) <= 12) return null;
        }

        var config = {
            axis: (headMatch[1] || 'x').toUpperCase(),
            name: (headMatch[2] || 'd').trim(),
            length: headLen,
            count: parseInt(headMatch[4] || '0', 10),
            marginStart: 0,
            marginEnd: 0,
            mode: 'between',
            spacing: 0,
            spacings: null,
            x: 0,
            y: 0,
            r: 7,
            label: 'P',
            unit: null,
            origin: 0,
        };

        parts.forEach(function(part) {
            var p = part.trim();
            var lower = p.toLowerCase();
            var simple = (lower.normalize ? lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : lower).replace(/ł/g, 'l');
            simple = simple.replace(/^\./, '@');
            var num;

            if (/^<-\s*/.test(simple)) {
                num = parseGraphNumber(p.replace(/^<-\s*/, ''), 0);
                config.marginStart = num;
                return;
            }
            if (/^->\s*/.test(simple)) {
                num = parseGraphNumber(p.replace(/^->\s*/, ''), 0);
                config.marginEnd = num;
                return;
            }
            if (/^(m|margin|margines)\s*=/.test(simple)) {
                var marginRaw = p.split('=')[1] || '0';
                var marginParts = marginRaw.split(/[/:]/);
                config.marginStart = parseGraphNumber(marginParts[0], 0);
                config.marginEnd = parseGraphNumber(marginParts.length > 1 ? marginParts[1] : marginParts[0], config.marginStart);
                return;
            }
            if (/^(ms|start|left|dol)\s*=/.test(simple)) {
                config.marginStart = parseGraphNumber(p.split('=')[1], 0);
                return;
            }
            if (/^(me|end|right|gora)\s*=/.test(simple)) {
                config.marginEnd = parseGraphNumber(p.split('=')[1], 0);
                return;
            }
            if (simple === '@edges' || simple === '@krance' || simple === '@krawedzie') {
                config.mode = 'edges';
                return;
            }
            if (simple === '@between' || simple === '@inside' || simple === '@pole') {
                config.mode = 'between';
                return;
            }
            if (simple.indexOf('@every:') === 0) {
                config.mode = 'fixed';
                config.spacings = parseSpacingList(p.split(':').slice(1).join(':'));
                config.spacing = config.spacings[0] || 0;
                return;
            }
            if (/^(co|step|every|odstep)\s*=/.test(simple)) {
                config.mode = 'fixed';
                config.spacings = parseSpacingList(p.split('=').slice(1).join('='));
                config.spacing = config.spacings[0] || 0;
                return;
            }
            if (/^(origin|zero|offset|od)\s*=/.test(simple)) {
                config.origin = parseGraphNumber(p.split('=')[1], 0);
                return;
            }
            if (simple === '@centered' || simple === '@center' || simple === '@srodek') {
                config.origin = -config.length / 2;
                return;
            }
            if (simple.indexOf('axis=') === 0 || simple.indexOf('os=') === 0) {
                var axisVal = simple.split('=')[1];
                if (axisVal === 'x' || axisVal === 'y') config.axis = axisVal.toUpperCase();
                return;
            }
            if (simple.indexOf('y=') === 0) {
                config.y = parseGraphNumber(p.slice(2), 0);
                return;
            }
            if (simple.indexOf('x=') === 0) {
                config.x = parseGraphNumber(p.slice(2), 0);
                return;
            }
            if (simple.indexOf('r=') === 0 || simple.indexOf('dia=') === 0 || simple.indexOf('fi=') === 0 || simple.indexOf('ø=') === 0) {
                config.r = Math.max(2, parseGraphNumber(p.split('=')[1], 7));
                return;
            }
            if (simple.indexOf('u=') === 0 || simple.indexOf('unit=') === 0 || simple.indexOf('jednostka=') === 0) {
                var unit = p.split('=')[1].trim();
                if (unit === 'mm' || unit === 'cm' || unit === 'm') config.unit = unit;
                return;
            }
            if (simple.indexOf('label=') === 0 || simple.indexOf('opis=') === 0 || simple.indexOf('nazwa=') === 0) {
                config.label = p.split('=').slice(1).join('=').trim() || 'P';
            }
        });

        if (config.length <= 0) {
            throw new Error('Komenda wymaga dodatniej długości, np. x=120/4 albo x=120 | co=20.');
        }
        if (config.mode === 'fixed') {
            if (config.spacing <= 0) {
                throw new Error('Dla stałego odstępu dopisz co=20 albo @every:20.');
            }
            if (config.count <= 0) config.count = 1;
        } else if (config.count <= 0) {
            throw new Error('Dopisz liczbę punktów, np. x=120/4.');
        }
        return config;
    }

    function pointsFromPipeCommand(config) {
        /* Poprawka @every — jeśli podano stały odstęp a count=0, oblicz count automatycznie */
        if (config.mode === 'fixed' && config.spacing > 0 && config.count <= 0) {
            var usable = config.length - config.marginStart - config.marginEnd;
            config.count = Math.max(1, Math.floor(usable / config.spacing) + 1);
        }
        var placement = calculatePegPositions(
            config.length,
            config.count,
            config.marginStart,
            config.marginEnd,
            (config.spacings && config.spacings.length > 1) ? config.spacings : config.spacing,
            config.mode
        );
        if (placement.error) throw new Error(placement.error);
        return placement.positions.map(function(pos) {
            var shifted = pos + (config.origin || 0);
            if (config.axis === 'Y') {
                return { x: config.x, y: shifted, r: config.r, label: config.label };
            }
            return { x: shifted, y: config.y, r: config.r, label: config.label };
        });
    }

    function commandSummary(config, points) {
        var axisName = config.axis === 'Y' ? 'Y' : 'X';
        return 'Komenda: oś ' + axisName +
            '\nTryb: ' + getPlacementModeLabel(config.mode) +
            '\nPoczątek osi: ' + formatNum(config.origin || 0) +
            '\nDługość: ' + formatNum(config.length) +
            '\nPunkty: ' + points.length;
    }

    /* ============================================================
    [EN] GRAPH 2D — Geometry command parser
    Rozpoznaje: punkt=, rect=, siatka=
    ============================================================ */
    function _splitGeoParts(body) {
        return _splitCmdParts(body);
    }
    function parseGeometryCommand(raw) {
        var str = String(raw || '').trim();
        var lower = str.toLowerCase();

        // --- punkt=x;y | opis=... | r=... ---
        if (/^punkt\s*=/.test(lower) || (/^p\s*=/.test(lower) && str.indexOf(';') !== -1)) {
            var body = str.replace(/^[^=]+=/, '').trim();
            var parts = _splitGeoParts(body);
            var coords = splitVals(parts[0] || '');
            var x = parseGraphNumber(coords[0], NaN);
            var y = coords.length > 1 ? parseGraphNumber(coords[1], NaN) : 0;
            if (!isFinite(x) || !isFinite(y)) {
                return { type: 'punkt', error: 'Format punktu: punkt=x;y (np. punkt=10;20).' };
            }
            var label = 'P'; var r = 7; var oz = 0;
            parts.slice(1).forEach(function(p) {
                var pl = p.toLowerCase();
                if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                if (/^r=/.test(pl)) r = Math.max(2, parseGraphNumber(p.split('=')[1], 7));
                if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
            });
            return { type: 'punkt', x: x, y: y, label: label, r: r, oz: oz };
        }

        // --- rect=WxH / prostokąt=WxH | opis=... ---
        if (/^(rect|prostok[aą]t)\s*=/.test(lower)) {
            var body = str.replace(/^[^=]+=/, '').trim();
            var parts = _splitGeoParts(body);
            var dims = (parts[0] || '').toLowerCase().split('x');
            var w = parseGraphNumber(dims[0], NaN);
            var h = parseGraphNumber(dims.length > 1 ? dims[1] : dims[0], NaN);
            if (!(w > 0) || !(h > 0)) {
                return { type: 'rect', error: 'Format prostokąta: prostokąt=WxH (np. prostokąt=100x50).' };
            }
            var ox = 0; var oy = 0; var label = ''; var oz = 0;
            parts.slice(1).forEach(function(p) {
                var pl = p.toLowerCase();
                if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
            });
            return { type: 'rect', w: w, h: h, ox: ox, oy: oy, label: label, oz: oz };
        }

        // --- siatka=WxH | co=dx x dy | opis=... ---
        if (/^(siatka|grid)\s*=/.test(lower)) {
            var body = str.replace(/^[^=]+=/, '').trim();
            var parts = _splitGeoParts(body);
            var dims = (parts[0] || '').toLowerCase().split('x');
            var w = parseGraphNumber(dims[0], NaN);
            var h = parseGraphNumber(dims.length > 1 ? dims[1] : dims[0], NaN);
            if (!(w > 0) || !(h > 0)) {
                return { type: 'siatka', error: 'Format siatki: siatka=WxH ,, co=dx x dy (np. siatka=400x300 ,, co=100x100).' };
            }
            var dx = w; var dy = h; var ox = 0; var oy = 0; var oz = 0;
            var label = 'P'; var r = 7;
            parts.slice(1).forEach(function(p) {
                var pl = p.toLowerCase();
                if (/^(co|step|krok|co_x)=/.test(pl)) {
                    var coVal = p.split('=')[1].toLowerCase().split('x');
                    dx = parseGraphNumber(coVal[0], NaN);
                    dy = parseGraphNumber(coVal.length > 1 ? coVal[1] : coVal[0], NaN);
                }
                if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                if (/^(ox|x0)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                if (/^(oy|y0)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                if (/^r=/.test(pl)) r = Math.max(2, parseGraphNumber(p.split('=')[1], 7));
                if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
            });
            if (!(dx > 0) || !(dy > 0)) {
                return { type: 'siatka', error: 'Odstępy siatki (co=dx x dy) muszą być większe od zera.' };
            }
            var nxEst = Math.floor(w / dx + 1e-9) + 1, nyEst = Math.floor(h / dy + 1e-9) + 1;
            if (nxEst * nyEst > 2500) {
                return { type: 'siatka', error: 'Za dużo punktów siatki (ponad 2500) — zwiększ odstęp co=.' };
            }
            return { type: 'siatka', w: w, h: h, dx: dx, dy: dy, ox: ox, oy: oy, label: label, r: r, oz: oz };
        }

        // --- okrag=R / kolo=R / circle=R [,, ox=... ,, oy=...] ---
        if (/^(okrag|kolo|circle|okr[aą]g|ko[lł]o)\s*=/.test(lower)) {
            var body = str.replace(/^[^=]+=/, '').trim();
            var parts = _splitGeoParts(body);
            var rVal = parseGraphNumber(parts[0], NaN);
            if (!(rVal > 0)) {
                return { type: 'okrag', error: 'Format okręgu: okrąg=R (dodatni promień, np. okrąg=50).' };
            }
            var r = rVal;
            var ox = 0; var oy = 0; var label = ''; var oz = 0;
            parts.slice(1).forEach(function(p) {
                var pl = p.toLowerCase();
                if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
            });
            return { type: 'okrag', r: r, ox: ox, oy: oy, label: label, oz: oz };
        }

        // --- wielokat=N,R (foremny)  LUB  wielokat=x,y/x,y/x,y (nieforemny) ---
        if (/^(wielokat|wielok[aą]t|poly|figura)\s*=/.test(lower)) {
            var body = str.replace(/^[^=]+=/, '').trim();
            var parts = _splitGeoParts(body);
            var ox = 0; var oy = 0; var label = ''; var oz = 0;
            parts.slice(1).forEach(function(p) {
                var pl = p.toLowerCase();
                if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
            });

            // Nieforemny: lista wierzchołków rozdzielona "/" (każdy jako x,y)
            if (parts[0].indexOf('/') !== -1) {
                var vertices = parts[0].split('/').map(function(v) {
                    var c = splitVals(v);
                    return { x: parseGraphNumber(c[0], 0), y: parseGraphNumber(c[1] || '0', 0) };
                }).filter(function(v) { return isFinite(v.x) && isFinite(v.y); });
                if (vertices.length >= 2) {
                    return { type: 'wielokat', vertices: vertices, n: vertices.length, ox: ox, oy: oy, label: label, irregular: true, oz: oz };
                }
            }

            // Foremny: N boków wpisany w okrąg o promieniu R
            var mainParts = splitVals(parts[0]);
            var n = Math.max(3, Math.round(parseGraphNumber(mainParts[0], 6)));
            var r = Math.abs(parseGraphNumber(mainParts[1] || '100', 100));
            return { type: 'wielokat', n: n, r: r, ox: ox, oy: oy, label: label, oz: oz };
        }

        // --- trojkat=x,y/x,y/x,y — trójkąt z 3 wierzchołków (analiza boków, kątów, pola) ---
        if (/^(trojkat|tr[oó]jk[aą]t|triangle)\s*=/.test(lower)) {
            var body = str.replace(/^[^=]+=/, '').trim();
            var parts = _splitGeoParts(body);
            var ox = 0; var oy = 0; var label = ''; var oz = 0;
            parts.slice(1).forEach(function(p) {
                var pl = p.toLowerCase();
                if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
            });
            var verts = parts[0].split('/').map(function(v) {
                var c = splitVals(v);
                return { x: parseGraphNumber(c[0], 0), y: parseGraphNumber(c[1] || '0', 0) };
            }).filter(function(v) { return isFinite(v.x) && isFinite(v.y); });
            if (verts.length !== 3) {
                return { type: 'trojkat', error: 'Trójkąt wymaga dokładnie 3 wierzchołków (x;y/x;y/x;y).' };
            }
            return { type: 'trojkat', vertices: verts, ox: ox, oy: oy, label: label, oz: oz };
        }

        // --- pitagoras=a,b — trójkąt prostokątny z dwóch przyprostokątnych ---
        if (/^(pitagoras|pythagoras)\s*=/.test(lower)) {
            var body = str.replace(/^[^=]+=/, '').trim();
            var parts = _splitGeoParts(body);
            var ox = 0; var oy = 0; var label = ''; var oz = 0;
            parts.slice(1).forEach(function(p) {
                var pl = p.toLowerCase();
                if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
            });
            var legs = parts[0].split(/[;/]/);
            var a = Math.abs(parseGraphNumber(legs[0], 0));
            var b = Math.abs(parseGraphNumber(legs[1] || '0', 0));
            if (!(a > 0) || !(b > 0)) {
                return { type: 'trojkat', error: 'Pitagoras wymaga dwóch przyprostokątnych, np. pitagoras=3;4.' };
            }
            // Wierzchołki trójkąta prostokątnego: kąt prosty w (0,0)
            var verts = [
                { x: 0, y: 0 },
                { x: a, y: 0 },
                { x: 0, y: b },
            ];
            return { type: 'trojkat', vertices: verts, ox: ox, oy: oy, label: label, pythagoras: true, oz: oz };
        }

        // --- kamera=x,y / widok / fov / pole widzenia — stożek (wycinek) pola widzenia ---
        // Kierunek: cel=x;y[;z] (patrz w punkt), azymut=A[;V] (kompas: 0°=góra, zgodnie z zegarem),
        // kierunek=A[;V] (matematyczny: 0°=prawo, przeciwnie do zegara). Domyślnie 0° (w prawo).
        // Druga liczba V w azymut/kierunek = pion (dodatni = w górę, ujemny = w dół), analogicznie do z w cel.
        // Separator składowych = ';' (przecinek wolny na ułamki: cel=10,5;8). Skrót: kamera=x;y;z;kąt;zasięg.
        if (/^(kamera|widok|fov|pole[_ ]?widzenia|stozek|sto[zż]ek)\s*=/.test(lower)) {
            var body = str.replace(/^[^=]+=/, '').trim();
            var parts = _splitGeoParts(body);
            var posC = splitVals(parts[0].split('/')[0]);
            var ox = parseGraphNumber(posC[0], 0);
            var oy = parseGraphNumber(posC[1] || '0', 0);
            // Skrót pozycyjny: kamera=x;y;z;kąt;zasięg — wysokość (z), kąt poziomy i zasięg
            // można podać od razu w pozycji. Jawne parametry (kąt=, zasięg=, z=) i tak nadpiszą.
            function posNum(i) { return posC[i] != null && posC[i] !== '' ? posC[i] : null; }
            var oz = posNum(2) != null ? Math.abs(parseGraphNumber(posC[2], 0)) : 0;
            var fov = posNum(3) != null ? Math.abs(parseGraphNumber(posC[3], 90)) : 90;
            var range = posNum(4) != null ? Math.abs(parseGraphNumber(posC[4], 10)) : 10;
            var fovExplicit = posNum(3) != null;   // czy kąt poziomy podano jawnie (blokuje wyliczenie z ogniskowej)
            var rangeExplicit = posNum(4) != null; // czy zasięg podano jawnie (inaczej można go wziąć z krawędzi)
            var label = '', markDists = [];
            var dirRad = 0, dirMode = 'kierunek', dirValue = 0, targetTxt = null;
            var targetX = null, targetY = null; // punkt celu (do narysowania znacznika „cel")
            var fovV = 0;                 // pionowy FOV (analogicznie do poziomego `kąt`)
            var tilt = null, tiltMode = 'brak'; // pochylenie osi w dół (°), jawne lub z celu
            var dirTilt = null;           // pion z azymut=A,V / kierunek=A,V (down-positive po przeliczeniu z elewacji)
            var targetZ = 0, targetHorizDist = null; // do auto-pochylenia z celu
            var edgeX = null, edgeY = null, edgeSide = null; // krawędźL=/krawędźP= — przypnij jeden brzeg FOV do punktu
            var edgeSolvedTilt = null, edgeCelX = null, edgeCelY = null; // tryb 3D: rozwiązany pochył + wyliczony cel osi na ziemi
            var focal = 0, sensorW = 0, sensorH = 0;         // tryb „z ogniskowej": kąt z ogniskowej (mm) i matrycy (mm)
            parts.slice(1).forEach(function(p) {
                var pl = p.toLowerCase();
                var val = p.split('=').slice(1).join('=').trim();
                if (/^(k[aą]tz|katz|k[aą]t_pion|k[aą]t_pionowy|kat_pion|kat_pionowy|fovv|fov_v|vfov|pion)=/.test(pl)) {
                    fovV = Math.abs(parseGraphNumber(val, 0));
                } else if (/^(k[aą]t|kat|k[aą]txy|katxy|k[aą]t_poziomy|kat_poziomy|k[aą]t_poz|kat_poz|fov|hfov|fov_h|angle)=/.test(pl)) {
                    // kąt=H lub kąt=H;V — H = kąt poziomy, V (opcjonalnie) = kąt pionowy (jak kątZ=)
                    var kc = splitVals(val);
                    fov = Math.abs(parseGraphNumber(kc[0], 90)); fovExplicit = true;
                    if (kc[1] != null && kc[1] !== '') fovV = Math.abs(parseGraphNumber(kc[1], 0));
                } else if (/^(pochy[lł]|pochylenie|tilt|sp[aą]d|wd[oó][lł])=/.test(pl)) {
                    tilt = parseGraphNumber(val, 0); tiltMode = 'jawny';
                } else if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) {
                    oz = Math.abs(parseGraphNumber(val, 0));
                } else if (/^(na|przy|odl|dystans)=/.test(pl)) {
                    // na=5 lub na=5;10;15 — jedna lub wiele poprzecznych linii granic FOV.
                    splitVals(val).forEach(function(d) { var n = Math.abs(parseGraphNumber(d, 0)); if (n > 0) markDists.push(n); });
                } else if (/^(zasi[eę]g|zasieg|range|d[lł]ugo[sś][cć]|r)=/.test(pl)) {
                    range = Math.abs(parseGraphNumber(val, 10)); rangeExplicit = true;
                } else if (/^(ognisk\w*|focal|f_?mm|ogn)=/.test(pl)) {
                    // ogniskowa= (mm) — w parze z matryca= policzymy kąt: 2·atan(wymiar/(2·f)).
                    focal = Math.abs(parseGraphNumber(val, 0));
                } else if (/^(matryca|matrica|sensor|przetwornik|ccd|cmos)=/.test(pl)) {
                    // matryca=W lub matryca=W;H — szerokość;wysokość matrycy w mm (do trybu „z ogniskowej").
                    var mv = splitVals(val);
                    sensorW = Math.abs(parseGraphNumber(mv[0], 0));
                    if (mv[1] != null && mv[1] !== '') sensorH = Math.abs(parseGraphNumber(mv[1], 0));
                } else if (/^(kraw[eę]d[zź][_ ]?l|krawedzl|lewy|lewa|brzeg[_ ]?l|brzegl|rog[_ ]?l|rogl|edge[_ ]?l|left)=/.test(pl)) {
                    // krawędźL=x;y — przypnij LEWY brzeg FOV do punktu (oś = brzeg − kąt/2).
                    var el = splitVals(val);
                    edgeX = parseGraphNumber(el[0], 0); edgeY = parseGraphNumber(el[1] || '0', 0); edgeSide = 'L';
                } else if (/^(kraw[eę]d[zź][_ ]?p|krawedzp|prawy|prawa|brzeg[_ ]?p|brzegp|rog[_ ]?p|rogp|edge[_ ]?r|right)=/.test(pl)) {
                    // krawędźP=x;y — przypnij PRAWY brzeg FOV do punktu (oś = brzeg + kąt/2).
                    var er = splitVals(val);
                    edgeX = parseGraphNumber(er[0], 0); edgeY = parseGraphNumber(er[1] || '0', 0); edgeSide = 'P';
                } else if (/^(cel|target|patrz)=/.test(pl)) {
                    var c = splitVals(val);
                    var cx = parseGraphNumber(c[0], 0), cy = parseGraphNumber(c[1] || '0', 0);
                    if (c[2] != null && c[2] !== '') targetZ = parseGraphNumber(c[2], 0);
                    dirRad = Math.atan2(cy - oy, cx - ox); dirMode = 'cel';
                    targetX = cx; targetY = cy;
                    targetHorizDist = Math.hypot(cx - ox, cy - oy);
                    targetTxt = formatNum(cx) + '; ' + formatNum(cy) + (c[2] != null && c[2] !== '' ? '; ' + formatNum(targetZ) : '');
                } else if (/^(azymut|bearing|kompas)=/.test(pl)) {
                    // azymut=A lub azymut=A;V — A = kierunek poziomy (kompas), V = pion (dodatni = w górę)
                    var av = splitVals(val);
                    dirValue = parseGraphNumber(av[0], 0);
                    dirRad = (90 - dirValue) * Math.PI / 180; dirMode = 'azymut';
                    if (av[1] != null && av[1] !== '') dirTilt = -parseGraphNumber(av[1], 0);
                } else if (/^(kierunek|dir|kat_kier)=/.test(pl)) {
                    // kierunek=A lub kierunek=A;V — A = kierunek poziomy (matematyczny), V = pion (dodatni = w górę)
                    var kv = splitVals(val);
                    dirValue = parseGraphNumber(kv[0], 0);
                    dirRad = dirValue * Math.PI / 180; dirMode = 'kierunek';
                    if (kv[1] != null && kv[1] !== '') dirTilt = -parseGraphNumber(kv[1], 0);
                } else if (/^(label|opis|nazwa)=/.test(pl)) {
                    label = val;
                }
            });

            // Tryb „z ogniskowej": jeśli nie podano kąta jawnie, policz poziomy (i pionowy)
            // FOV z ogniskowej i wymiarów matrycy: FOV = 2·atan(wymiar / (2·ogniskowa)).
            // Bez matryca= zakładamy pełną klatkę 36×24 mm (i tak to sygnalizujemy w opisie).
            var fovFromLens = false;
            if (focal > 0 && !fovExplicit) {
                var haveSensor = sensorW > 0;
                var swMm = haveSensor ? sensorW : 36;
                var shMm = sensorH > 0 ? sensorH : (haveSensor ? 0 : 24);
                fov = 2 * Math.atan(swMm / (2 * focal)) * 180 / Math.PI;
                if (shMm > 0 && !(fovV > 0)) fovV = 2 * Math.atan(shMm / (2 * focal)) * 180 / Math.PI;
                fovFromLens = true;
            }

            if (!(fov > 0)) fov = 90;
            if (fov > 360) fov = 360;
            if (!(range > 0)) range = 10;

            // krawędźL=/krawędźP= — przypnij jeden brzeg pola widzenia do punktu na canvasie.
            // DWA tryby:
            //  • płaski (z=0 lub brak pionowego FOV): brzeg = azymut poziomy; oś = brzeg ∓ kąt/2
            //    (L: −, P: +, bo cone rozpina się symetrycznie ±kąt/2 wokół osi, CCW dodatnio).
            //  • 3D (z>0 i pionowy FOV>0): punkt to realny BLISKI narożnik pokrycia na ziemi.
            //    Mając wysokość h, poziomy H i pionowy V, rozwiązujemy azymut φ i pochył θ
            //    tak, by promień narożnika (sh=±1, sv=−1=dół) trafił dokładnie w ten punkt
            //    (2 równania = x,y; 2 niewiadome = φ,θ). Z orientacji liczymy CEL (oś na ziemi).
            // Strona: krawędźL = +uH (CCW, sh=+1), krawędźP = −uH (CW, sh=−1) — spójnie z płaskim.
            if (edgeSide && edgeX != null) {
                var sh3d = edgeSide === 'L' ? 1 : -1;
                var pose = (oz > 0 && fovV > 0) ? solveEdgePose(ox, oy, oz, fov, fovV, edgeX, edgeY, sh3d) : null;
                dirMode = 'krawędź';
                if (pose) {
                    dirRad = pose.phi;
                    dirValue = ((dirRad * 180 / Math.PI) % 360 + 360) % 360;
                    edgeSolvedTilt = pose.th * 180 / Math.PI; // pochył (w dół dodatni), °
                    if (pose.th > 1e-6) { // oś patrzy w dół → trafia w ziemię = wyliczony cel
                        edgeCelX = ox + oz * Math.cos(pose.phi) / Math.tan(pose.th);
                        edgeCelY = oy + oz * Math.sin(pose.phi) / Math.tan(pose.th);
                    }
                    if (!rangeExplicit) { // domyślny zasięg tak, by footprint (do celu) był widoczny
                        var dCel = edgeCelX != null ? Math.hypot(edgeCelX - ox, edgeCelY - oy) : Math.hypot(edgeX - ox, edgeY - oy);
                        if (dCel > 1e-9) range = dCel * 1.4;
                    }
                } else { // płaski: azymut z brzegu, oś = brzeg ∓ kąt/2
                    var halfFovR = (fov * Math.PI / 180) / 2;
                    var edgeAng = Math.atan2(edgeY - oy, edgeX - ox);
                    dirRad = edgeSide === 'L' ? edgeAng - halfFovR : edgeAng + halfFovR;
                    dirValue = ((dirRad * 180 / Math.PI) % 360 + 360) % 360;
                    if (!rangeExplicit) { var edgeDist = Math.hypot(edgeX - ox, edgeY - oy); if (edgeDist > 1e-9) range = edgeDist; }
                }
                targetX = edgeX; targetY = edgeY; // marker w przypiętym brzegu (rysowany jak „cel", podpis „brzeg L/P")
            }

            // Pochylenie osi w pionie: jawne `pochył` ma pierwszeństwo; w przeciwnym razie
            // policz je z celu na ziemi (kamera nad celem) — θ = atan(Δh / dystans poziomy).
            // Pierwszeństwo: jawny `pochył` > pion z `azymut`/`kierunek` > wyliczony z celu.
            var theta = null; // ° pod poziomem
            if (tiltMode === 'jawny') {
                theta = tilt;
            } else if (dirTilt != null) {
                theta = dirTilt; tiltMode = 'jawny';
            } else if (edgeSolvedTilt != null) {
                theta = edgeSolvedTilt; tiltMode = 'krawędź'; // pochył rozwiązany z przypiętego narożnika
            } else if (oz > 0 && targetHorizDist != null && targetHorizDist > 1e-9) {
                theta = Math.atan2(oz - targetZ, targetHorizDist) * 180 / Math.PI;
                tiltMode = 'cel';
            }

            // Czy pole widzenia w ogóle obejmuje ziemię? theta = pochylenie w dół (°),
            // dodatnie = w dół. Najbardziej „w dół" promień = theta + fovV/2. Gdy nawet on
            // jest nad horyzontem (≤ 0), kamera patrzy w niebo → ZERO pokrycia ziemi.
            // (fovV pominięty ⇒ traktujemy oś jak cienki promień: β=0.)
            var groundVanished = false;
            if (theta != null) {
                var aBottomDeg = theta + (fovV > 0 ? fovV : 0) / 2;
                if (aBottomDeg <= 1e-9) groundVanished = true;
            }

            // Footprint (rzut pola widzenia na ziemię) — gdy kamera jest podniesiona,
            // znamy pionowy FOV i choć część kadru patrzy pod horyzont. Inaczej płaski
            // wycinek (gdy brak pochylenia) albo nic (gdy patrzy w górę — groundVanished).
            var footprint = null;
            if (!groundVanished && oz > 0 && theta != null && fovV > 0 && (theta + fovV / 2) > 1e-9) {
                var fovVr = fovV * Math.PI / 180;
                var aBottom = theta * Math.PI / 180 + fovVr / 2; // najbardziej stromy promień (bliski brzeg)
                var aTop = theta * Math.PI / 180 - fovVr / 2;    // najpłytszy promień (daleki brzeg)
                var dNear = aBottom >= Math.PI / 2 ? 0 : oz / Math.tan(aBottom);
                if (!(dNear >= 0) || !isFinite(dNear)) dNear = 0;
                var dFar, farClamped = false, farHorizon = false;
                if (aTop <= 1e-6) { dFar = range; farClamped = true; farHorizon = true; } // górny promień ≥ poziom → brzeg po horyzont (cięty zasięgiem)
                else {
                    dFar = oz / Math.tan(aTop);
                    if (dFar > range) { dFar = range; farClamped = true; }    // ucięte do zasięgu sensora
                }

                // Wierny rzut na ziemię (keystone): 4 narożniki stożka widzenia rzutowane na
                // płaszczyznę z=0 pełną projekcją 3D. Bliski brzeg i daleki (gdy ogranicza go
                // pionowy kąt) wychodzą prostymi; daleki staje się łukiem tylko gdy ucina go zasięg.
                var th = theta * Math.PI / 180;
                var bh = fov * Math.PI / 360, bv = fovVr / 2;
                var fwd = [Math.cos(dirRad) * Math.cos(th), Math.sin(dirRad) * Math.cos(th), -Math.sin(th)];
                var uH = [-Math.sin(dirRad), Math.cos(dirRad), 0];          // poziomy bok (oś pozioma obrazu)
                var vUp = [fwd[1] * uH[2] - fwd[2] * uH[1],                 // oś pionowa obrazu = fwd × uH
                           fwd[2] * uH[0] - fwd[0] * uH[2],
                           fwd[0] * uH[1] - fwd[1] * uH[0]];
                function groundCorner(sh, sv) {
                    var d0 = fwd[0] + Math.tan(bh) * sh * uH[0] + Math.tan(bv) * sv * vUp[0];
                    var d1 = fwd[1] + Math.tan(bh) * sh * uH[1] + Math.tan(bv) * sv * vUp[1];
                    var d2 = fwd[2] + Math.tan(bh) * sh * uH[2] + Math.tan(bv) * sv * vUp[2];
                    var az = Math.atan2(d1, d0);
                    if (d2 >= -1e-9) {
                        // Promień ponad horyzontem nie sięga ziemi — rzut „przy horyzoncie" na
                        // zasięg. Nie może wypaść ZA kamerę: tniemy azymut do przedniej półsfery
                        // (±90° od kierunku), inaczej kadr za zenitem zawija pokrycie do tyłu.
                        var rel = Math.atan2(Math.sin(az - dirRad), Math.cos(az - dirRad));
                        if (rel > Math.PI / 2) rel = Math.PI / 2;
                        else if (rel < -Math.PI / 2) rel = -Math.PI / 2;
                        var azC = dirRad + rel;
                        return { x: ox + range * Math.cos(azC), y: oy + range * Math.sin(azC), az: azC, clamped: true };
                    }
                    var t = oz / (-d2);
                    var gx = ox + t * d0, gy = oy + t * d1;
                    if (Math.hypot(t * d0, t * d1) > range) return { x: ox + range * Math.cos(az), y: oy + range * Math.sin(az), az: az, clamped: true };
                    return { x: gx, y: gy, az: az, clamped: false };
                }
                var nA = groundCorner(-1, -1), nB = groundCorner(1, -1);    // bliski brzeg (dół kadru)
                var fA = groundCorner(-1, 1), fB = groundCorner(1, 1);      // daleki brzeg (góra kadru)
                // Daleki brzeg jako wierna krzywa rzutu: próbkujemy górną krawędź kadru (sv=+1)
                // w poprzek poziomego FOV i rzutujemy każdy promień na ziemię. Punkty obcięte
                // zasięgiem siadają na okręgu zasięgu (łuk), reszta na prawdziwej krzywej rzutu
                // (perspektywa wybrzusza brzeg). Jeden łańcuch obsługuje keystone, łuk i mieszane.
                var FAR_STEPS = 32;
                var farEdge = [];                                            // od fA (sh=-1) do fB (sh=+1)
                for (var fe = 0; fe <= FAR_STEPS; fe++) farEdge.push(groundCorner(-1 + 2 * fe / FAR_STEPS, 1));
                var farArc = fA.clamped || fB.clamped;                       // czy daleki brzeg dotyka zasięgu
                var nearWidth = Math.hypot(nB.x - nA.x, nB.y - nA.y);
                var farWidth = Math.hypot(fB.x - fA.x, fB.y - fA.y);
                // Pole — wzór Gaussa (shoelace) po wiernym wielokącie: bliski brzeg + krzywy daleki.
                var poly = [nA, nB].concat(farEdge.slice().reverse()), area2 = 0;
                for (var qi = 0; qi < poly.length; qi++) { var q1 = poly[qi], q2 = poly[(qi + 1) % poly.length]; area2 += q1.x * q2.y - q2.x * q1.y; }

                footprint = { dNear: dNear, dFar: dFar, farClamped: farClamped, farHorizon: farHorizon,
                              nA: nA, nB: nB, fA: fA, fB: fB, farEdge: farEdge, farArc: farArc, range: range,
                              nearWidth: nearWidth, farWidth: farWidth, area: Math.abs(area2) / 2 };
            }

            return { type: 'widok', ox: ox, oy: oy, fov: fov, range: range, dir: dirRad,
                     dirMode: dirMode, dirValue: dirValue, targetTxt: targetTxt, label: label, markDists: markDists,
                     targetX: targetX, targetY: targetY, edgeSide: edgeSide,
                     celCalcX: edgeCelX, celCalcY: edgeCelY, // wyliczony cel osi (3D edge) — TYLKO do rysunku/opisu
                     fovFromLens: fovFromLens, focal: focal, sensorW: sensorW, sensorH: sensorH,
                     oz: oz, fovV: fovV, tilt: theta, tiltMode: tiltMode, targetZ: targetZ,
                     footprint: footprint, groundVanished: groundVanished };
        }

        return null;
    }

    // [EN] Pomiary wielokąta z listy wierzchołków (zamknięty): boki, obwód, pole, kąty wewn.
    function analyzePolygon(pts) {
        var n = pts.length;
        var sides = [];      // długości boków (bok i = od wierzchołka i do i+1)
        var perimeter = 0;
        for (var i = 0; i < n; i++) {
            var p1 = pts[i];
            var p2 = pts[(i + 1) % n];
            var len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            sides.push(len);
            perimeter += len;
        }
        // Pole — wzór Gaussa (shoelace), wartość bezwzględna
        var area2 = 0;
        for (var i = 0; i < n; i++) {
            var p1 = pts[i];
            var p2 = pts[(i + 1) % n];
            area2 += p1.x * p2.y - p2.x * p1.y;
        }
        var area = Math.abs(area2) / 2;
        // Kąty wewnętrzne przy każdym wierzchołku
        var angles = [];
        for (var i = 0; i < n; i++) {
            var prev = pts[(i - 1 + n) % n];
            var cur = pts[i];
            var next = pts[(i + 1) % n];
            var ux = prev.x - cur.x, uy = prev.y - cur.y;
            var wx = next.x - cur.x, wy = next.y - cur.y;
            var dot = ux * wx + uy * wy;
            var mag = Math.hypot(ux, uy) * Math.hypot(wx, wy);
            var ang = mag > 0 ? Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180 / Math.PI : 0;
            angles.push(ang);
        }
        // Wykrycie kąta prostego (najbliżej 90°)
        var rightVertex = -1;
        for (var i = 0; i < n; i++) {
            if (Math.abs(angles[i] - 90) < 0.5) { rightVertex = i; break; }
        }
        return { sides: sides, perimeter: perimeter, area: area, angles: angles, rightVertex: rightVertex };
    }

    // [EN] Tekstowe podsumowanie trójkąta (boki, kąty, pole, Pitagoras)
    function describeTriangle(pts, isPythagoras) {
        if (pts.length !== 3) return 'Trójkąt wymaga 3 wierzchołków.';
        var a = analyzePolygon(pts);
        var V = ['A', 'B', 'C'];
        var sideNames = ['AB', 'BC', 'CA'];
        var lines = [];
        lines.push('Trójkąt ABC');
        lines.push('Wierzchołki: A(' + formatNum(pts[0].x) + ',' + formatNum(pts[0].y) + ') '
            + 'B(' + formatNum(pts[1].x) + ',' + formatNum(pts[1].y) + ') '
            + 'C(' + formatNum(pts[2].x) + ',' + formatNum(pts[2].y) + ')');
        lines.push('Boki: ' + sideNames.map(function(nm, i) { return nm + '=' + formatNum(a.sides[i]); }).join(', '));
        lines.push('Kąty: ' + V.map(function(v, i) {
            return v + '=' + (a.rightVertex === i ? '90' : formatNum(a.angles[i])) + '°';
        }).join(', '));
        lines.push('Obwód: ' + formatNum(a.perimeter) + '   Pole: ' + formatNum(a.area));
        if (a.rightVertex >= 0) {
            // przeciwprostokątna = bok naprzeciw kąta prostego
            var hypLen = a.sides[(a.rightVertex + 1) % 3];
            lines.push('✓ Prostokątny (kąt prosty przy ' + V[a.rightVertex] + '). Przeciwprostokątna = ' + formatNum(hypLen));
        }
        if (isPythagoras) {
            var legs = a.sides.slice().sort(function(x, y) { return x - y; });
            lines.push('Pitagoras: ' + formatNum(legs[0]) + '² + ' + formatNum(legs[1]) + '² = ' + formatNum(legs[2]) + '²');
        }
        return lines.join('\n');
    }

    // [EN] Tekstowe podsumowanie wielokąta nieforemnego (boki, obwód, pole, kąty)
    function describeIrregularPolygon(pts) {
        var n = pts.length;
        var a = analyzePolygon(pts);
        var lines = [];
        lines.push('Wielokąt nieforemny (' + n + ' wierzch.)');
        lines.push('Obwód: ' + formatNum(a.perimeter) + '   Pole: ' + formatNum(a.area));
        lines.push('Boki: ' + a.sides.map(function(s) { return formatNum(s); }).join(', '));
        lines.push('Kąty: ' + a.angles.map(function(ang) { return formatNum(ang) + '°'; }).join(', '));
        return lines.join('\n');
    }

    // [EN] Rozwiązuje orientację kamery (azymut φ, pochył θ) tak, by BLISKI narożnik kadru
    // (poziomy znak sh, pionowy sv=−1 = dół) trafił dokładnie w punkt na ziemi (ex,ey).
    // Mając wysokość h oraz poziomy/pionowy FOV (fov,fovV) to 2 równania (x,y) na 2 niewiadome.
    // Newton 2D z numerycznym Jakobianem. Zwraca null, gdy nie zbiega albo narożnik wypada
    // nad horyzont (brak realnego rozwiązania — wtedy świadomie NIE udajemy wyniku).
    // Wektory fwd/uH/vUp i znaki IDENTYCZNE jak w rzucie footprintu, więc rozwiązany narożnik
    // pokrywa się 1:1 z rysowanym narożnikiem pokrycia.
    function solveEdgePose(ox, oy, h, fov, fovV, ex, ey, sh) {
        var bh = fov * Math.PI / 360, bv = fovV * Math.PI / 360;
        var tex = ex - ox, tey = ey - oy;
        function cornerGround(phi, th) {
            var cph = Math.cos(phi), sph = Math.sin(phi), cth = Math.cos(th), sth = Math.sin(th);
            var fwd = [cph * cth, sph * cth, -sth];
            var uH = [-sph, cph, 0];
            var vUp = [fwd[1] * uH[2] - fwd[2] * uH[1], fwd[2] * uH[0] - fwd[0] * uH[2], fwd[0] * uH[1] - fwd[1] * uH[0]];
            var d0 = fwd[0] + Math.tan(bh) * sh * uH[0] - Math.tan(bv) * vUp[0]; // sv = −1 (dolny narożnik)
            var d1 = fwd[1] + Math.tan(bh) * sh * uH[1] - Math.tan(bv) * vUp[1];
            var d2 = fwd[2] + Math.tan(bh) * sh * uH[2] - Math.tan(bv) * vUp[2];
            if (d2 >= -1e-9) return null;              // promień nad horyzontem — nie dotyka ziemi
            var t = h / (-d2);
            return [t * d0, t * d1];
        }
        var horiz = Math.hypot(tex, tey) || 1e-6;
        var phi = Math.atan2(tey, tex);               // start: oś mniej-więcej ku punktowi
        var th = Math.atan2(h, horiz);
        for (var it = 0; it < 80; it++) {
            var g = cornerGround(phi, th);
            if (!g) { th += 0.05; if (th > Math.PI / 2 - 1e-4) th = Math.PI / 2 - 1e-4; continue; }
            var rx = g[0] - tex, ry = g[1] - tey;
            if (Math.abs(rx) < 1e-10 && Math.abs(ry) < 1e-10) break;
            var eps = 1e-6;
            var gp = cornerGround(phi + eps, th), gt = cornerGround(phi, th + eps);
            if (!gp || !gt) { th -= 0.02; continue; }
            var j00 = (gp[0] - g[0]) / eps, j01 = (gt[0] - g[0]) / eps;
            var j10 = (gp[1] - g[1]) / eps, j11 = (gt[1] - g[1]) / eps;
            var det = j00 * j11 - j01 * j10;
            if (Math.abs(det) < 1e-14) break;
            phi -= (j11 * rx - j01 * ry) / det;
            th -= (-j10 * rx + j00 * ry) / det;
            if (th > Math.PI / 2 - 1e-4) th = Math.PI / 2 - 1e-4;
            if (th < -Math.PI / 2 + 1e-4) th = -Math.PI / 2 + 1e-4;
        }
        var gF = cornerGround(phi, th);
        if (!gF || Math.hypot(gF[0] - tex, gF[1] - tey) > 1e-3) return null;
        return { phi: phi, th: th };
    }

    // [EN] Opis pola widzenia (stożka/wycinka) — kąt, kierunek, szerokość pokrycia, pole, łuk.
    function describeFov(geo) {
        var rad = geo.fov * Math.PI / 180;
        var dirTxt;
        if (geo.dirMode === 'cel') dirTxt = 'cel (' + geo.targetTxt + ')';
        else if (geo.dirMode === 'azymut') dirTxt = 'azymut ' + formatNum(geo.dirValue) + '°';
        else if (geo.dirMode === 'krawędź') dirTxt = 'brzeg ' + (geo.edgeSide === 'L' ? 'lewy' : 'prawy')
            + ' (' + formatNum(geo.targetX) + ', ' + formatNum(geo.targetY) + ') → oś ' + formatNum(geo.dirValue) + '°';
        else dirTxt = 'kierunek ' + formatNum(geo.dirValue) + '°';
        var lines = [];
        var fovTxt = formatNum(geo.fov) + '°';
        if (geo.fovFromLens) fovTxt += ' (z ogniskowej ' + formatNum(geo.focal) + ' mm'
            + (geo.sensorW > 0 ? ', matryca ' + formatNum(geo.sensorW) + (geo.sensorH > 0 ? '×' + formatNum(geo.sensorH) : '') + ' mm' : ', pełna klatka 36×24 mm')
            + ')';
        lines.push('Pole widzenia (poziom) ' + fovTxt + ' → ' + dirTxt);
        var mountTxt = 'Montaż: (' + formatNum(geo.ox) + ', ' + formatNum(geo.oy) + ')';
        if (geo.oz > 0) mountTxt += ' na wys. ' + formatNum(geo.oz);
        mountTxt += ', zasięg ' + formatNum(geo.range);
        lines.push(mountTxt);
        // Tryb krawędź 3D: parser rozwiązał orientację z przypiętego narożnika → pokaż wyliczony cel.
        if (geo.dirMode === 'krawędź' && geo.celCalcX != null)
            lines.push('Wyliczony cel (oś na ziemi): (' + formatNum(geo.celCalcX) + ', ' + formatNum(geo.celCalcY) + ')');

        // Pionowy opis osi (tilt jest down-positive → tekst góra/dół).
        function vAimTxt(tiltDown) {
            if (tiltDown == null) return 'poziomo (0°)';
            var e = -tiltDown; // elewacja: dodatnia = w górę
            if (Math.abs(e) < 1e-9) return 'poziomo (0°)';
            return e > 0 ? formatNum(e) + '° w górę' : formatNum(-e) + '° w dół';
        }

        // Kamera patrzy w górę / nad horyzont — pole widzenia nie sięga ziemi.
        if (geo.groundVanished) {
            lines.push('Pion: ' + vAimTxt(geo.tilt));
            lines.push('Pole widzenia nie obejmuje ziemi — brak pokrycia (kamera patrzy w górę).');
            if (geo.oz > 0 && !(geo.fovV > 0))
                lines.push('Jeśli ma obejmować grunt: zmniejsz kąt w górę albo dodaj kątZ= (pionowy FOV).');
            return lines.join('\n');
        }

        // Tryb przestrzenny: znamy pochylenie i pionowy FOV → wierny trapez na ziemi.
        if (geo.footprint) {
            var f = geo.footprint;
            var pochSrc = geo.tiltMode === 'cel' ? ' (z celu)' : '';
            lines.push('Oś pionowo: ' + vAimTxt(geo.tilt) + pochSrc + ', pionowy FOV ' + formatNum(geo.fovV) + '°');
            lines.push('Pokrycie na ziemi: od ' + formatNum(f.dNear) + ' do ' + formatNum(f.dFar)
                + (f.farClamped ? (f.farHorizon ? ' (do horyzontu, ucięte zasięgiem)' : ' (ucięte do zasięgu)') : '') + ' — głębokość ' + formatNum(f.dFar - f.dNear));
            if (f.dNear > 0) lines.push('Martwa strefa pod kamerą: 0 – ' + formatNum(f.dNear));
            lines.push('Szerokość pokrycia: bliski brzeg ' + formatNum(f.nearWidth)
                + ', daleki brzeg ' + formatNum(f.farWidth) + (f.farArc ? ' (łuk zasięgu)' : ''));
            lines.push('Pole pokrycia: ' + formatNum(f.area));
        } else {
            var tiltSet = geo.tilt != null && Math.abs(geo.tilt) > 1e-9;
            if (tiltSet) lines.push('Pion: ' + vAimTxt(geo.tilt));
            if (geo.oz > 0) {
                if (!(geo.fovV > 0))
                    lines.push('Dodaj kąt_pionowy= (lub kątZ=), by policzyć martwą strefę i rzut na ziemię.');
                else
                    lines.push('Dodaj cel= na ziemi lub pochył=, by policzyć pokrycie na ziemi.');
            } else if (tiltSet) {
                lines.push('Pochylenie podane, ale bez z= (wysokość) i kątZ= (pionowy FOV) rzut na ziemię się nie policzy — liczby niżej to płaskie uproszczenie (bez pochylenia).');
            }
            if (geo.fov < 180) {
                lines.push('Szerokość na wprost (na zasięgu): ' + formatNum(2 * geo.range * Math.tan(rad / 2)));
            }
            lines.push('Pole pokrycia' + (tiltSet ? ' (płasko)' : '') + ': ' + formatNum(0.5 * geo.range * geo.range * rad));
            lines.push('Łuk na zasięgu: ' + formatNum(geo.range * rad));
        }
        if (geo.markDists && geo.markDists.length && geo.fov < 180) {
            geo.markDists.forEach(function(md) {
                lines.push('Na odległości ' + formatNum(md) + ': szerokość ' + formatNum(2 * md * Math.tan(rad / 2)));
            });
        }
        return lines.join('\n');
    }

    function buildGeometryPoints(geo) {
        if (geo.type === 'punkt') {
            return [{ x: geo.x, y: geo.y, r: geo.r, label: geo.label }];
        }
        if (geo.type === 'rect') {
            // Cztery rogi prostokąta
            return [
                { x: geo.ox,          y: geo.oy,          r: 5, label: geo.label || 'A' },
                { x: geo.ox + geo.w,  y: geo.oy,          r: 5, label: geo.label || 'B' },
                { x: geo.ox + geo.w,  y: geo.oy + geo.h,  r: 5, label: geo.label || 'C' },
                { x: geo.ox,          y: geo.oy + geo.h,  r: 5, label: geo.label || 'D' },
            ];
        }
        if (geo.type === 'okrag') {
            // 4 punkty skrajne (tylko do dopasowania zakresu osi — nie rysowane) + środek
            /** @type {any[]} */
            var pts = [
                { x: geo.ox + geo.r, y: geo.oy, r: 0, label: '', _hidden: true },
                { x: geo.ox - geo.r, y: geo.oy, r: 0, label: '', _hidden: true },
                { x: geo.ox, y: geo.oy + geo.r, r: 0, label: '', _hidden: true },
                { x: geo.ox, y: geo.oy - geo.r, r: 0, label: '', _hidden: true },
                { x: geo.ox, y: geo.oy, r: 5, label: geo.label || 'O' },
            ];
            return pts;
        }
        if (geo.type === 'trojkat') {
            if (geo.error || !geo.vertices) return [];
            return geo.vertices.map(function(v, i) {
                return {
                    x: parseFloat((geo.ox + v.x).toFixed(6)),
                    y: parseFloat((geo.oy + v.y).toFixed(6)),
                    r: 5,
                    label: 'ABC'.charAt(i) || String.fromCharCode(65 + i),
                };
            });
        }
        if (geo.type === 'wielokat' && geo.vertices) {
            // Nieforemny — wierzchołki podane jawnie (+ ewentualne przesunięcie ox/oy)
            return geo.vertices.map(function(v, i) {
                return {
                    x: parseFloat((geo.ox + v.x).toFixed(6)),
                    y: parseFloat((geo.oy + v.y).toFixed(6)),
                    r: 5,
                    label: geo.label || String.fromCharCode(65 + (i % 26)),
                };
            });
        }
        if (geo.type === 'wielokat') {
            /** @type {any[]} */
            var wPts = [];
            for (var i = 0; i < geo.n; i++) {
                var angle = (2 * Math.PI * i) / geo.n - Math.PI / 2;
                wPts.push({
                    x: parseFloat((geo.ox + geo.r * Math.cos(angle)).toFixed(6)),
                    y: parseFloat((geo.oy + geo.r * Math.sin(angle)).toFixed(6)),
                    r: 5,
                    label: geo.label || String.fromCharCode(65 + (i % 26)),
                });
            }
            return wPts;
        }
        if (geo.type === 'siatka') {
            /** @type {any[]} */
            var sPts = [];
            if (!(geo.dx > 0) || !(geo.dy > 0)) return sPts;
            var ix = 0;
            for (var x = geo.ox; x <= geo.ox + geo.w + 1e-9 && sPts.length <= 2500; x += geo.dx) {
                var iy = 0;
                for (var y = geo.oy; y <= geo.oy + geo.h + 1e-9 && sPts.length <= 2500; y += geo.dy) {
                    sPts.push({ x: parseFloat(x.toFixed(6)), y: parseFloat(y.toFixed(6)), r: geo.r, label: geo.label || 'P', _ix: ix, _iy: iy });
                    iy++;
                }
                ix++;
            }
            return sPts;
        }
        if (geo.type === 'widok') {
            // Punkty tylko do dopasowania zakresu (wierzchołek + próbki łuku) — rysowane osobno.
            /** @type {any[]} */
            var pts = [{ x: geo.ox, y: geo.oy, r: 0, label: '', _hidden: true }];
            var half = geo.fov * Math.PI / 360;
            // Kamera patrzy w górę — brak pokrycia ziemi, do zakresu liczy się tylko kamera.
            if (geo.groundVanished) return pts;
            // Tryb przestrzenny — dopasuj zakres do narożników keystone (+ szczyt łuku gdy zasięg).
            if (geo.footprint) {
                var f = geo.footprint;
                [f.nA, f.nB, f.fA, f.fB].forEach(function(c) {
                    pts.push({ x: parseFloat(c.x.toFixed(6)), y: parseFloat(c.y.toFixed(6)), r: 0, label: '', _hidden: true });
                });
                if (f.farArc) {
                    var amid = (f.fA.az + f.fB.az) / 2;
                    pts.push({ x: parseFloat((geo.ox + f.range * Math.cos(amid)).toFixed(6)),
                               y: parseFloat((geo.oy + f.range * Math.sin(amid)).toFixed(6)),
                               r: 0, label: '', _hidden: true });
                }
                return pts;
            }
            var steps = 12;
            for (var i = 0; i <= steps; i++) {
                var a = geo.dir - half + (2 * half) * i / steps;
                pts.push({
                    x: parseFloat((geo.ox + geo.range * Math.cos(a)).toFixed(6)),
                    y: parseFloat((geo.oy + geo.range * Math.sin(a)).toFixed(6)),
                    r: 0, label: '', _hidden: true,
                });
            }
            return pts;
        }
        return [];
    }

    function drawGeometry(geos, bounds) {
        // geos = tablica obiektów { geo, points, color } (bazę maluje renderGraphScene)
        var ctx = graphCtx;
        var w = GRAPH_LOGICAL_W;
        var h = GRAPH_LOGICAL_H;
        var pad = GRAPH_PAD;
        var colors = GRAPH_SERIES_COLORS;

        geos.forEach(function(item, si) {
            var geo = item.geo;
            var points = item.points;
            var color = item.color || colors[si % colors.length];

            // Narysuj okrąg
            if (geo.type === 'okrag') {
                var center = graphToScreen(geo.ox, geo.oy, bounds, w, h, pad);
                var edgeX = graphToScreen(geo.ox + geo.r, geo.oy, bounds, w, h, pad);
                var edgeY = graphToScreen(geo.ox, geo.oy + geo.r, bounds, w, h, pad);
                // Osobny promień w pikselach dla X i Y — skale osi mogą się różnić,
                // więc koło w danych rysujemy jako elipsę na ekranie (nie ucina się w Y)
                var screenRx = Math.abs(edgeX.x - center.x);
                var screenRy = Math.abs(edgeY.y - center.y);
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.setLineDash([]);
                ctx.beginPath();
                ctx.ellipse(center.x, center.y, screenRx, screenRy, 0, 0, Math.PI * 2);
                ctx.stroke();
                // Promień — linia + etykieta
                ctx.setLineDash([4, 3]);
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(center.x, center.y);
                ctx.lineTo(center.x + screenRx, center.y);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = color;
                ctx.font = lblFont('', 11);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText('r=' + formatNum(geo.r), center.x + screenRx / 2, center.y - 4);
            }

            // Narysuj wielokąt jako zamkniętą linię
            if (geo.type === 'wielokat') {
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.setLineDash([]);
                ctx.beginPath();
                points.slice(0, geo.n).forEach(function(pt, i) {
                    var p = graphToScreen(pt.x, pt.y, bounds, w, h, pad);
                    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
                });
                ctx.closePath();
                ctx.stroke();
                // Nieforemny: podpisz długość każdego boku w jego środku
                if (geo.vertices) {
                    var poly = points.slice(0, geo.n);
                    ctx.fillStyle = color;
                    ctx.font = lblFont('600', 10);
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    poly.forEach(function(pt, i) {
                        var nx = poly[(i + 1) % poly.length];
                        var len = Math.hypot(nx.x - pt.x, nx.y - pt.y);
                        var midData = { x: (pt.x + nx.x) / 2, y: (pt.y + nx.y) / 2 };
                        var midScr = graphToScreen(midData.x, midData.y, bounds, w, h, pad);
                        ctx.fillStyle = GRAPH_THEME_COLORS.labelPlate;
                        var tw = ctx.measureText(formatNum(len)).width + 6;
                        ctx.fillRect(midScr.x - tw / 2, midScr.y - 7, tw, 14);
                        ctx.fillStyle = color;
                        ctx.fillText(formatNum(len), midScr.x, midScr.y);
                    });
                }
            }

            // Narysuj trójkąt — boki z długościami + kąty przy wierzchołkach
            if (geo.type === 'trojkat' && points.length === 3) {
                var P = points.map(function(pt) { return graphToScreen(pt.x, pt.y, bounds, w, h, pad); });
                // Wypełnienie + obrys
                ctx.fillStyle = color + '1a';
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.setLineDash([]);
                ctx.beginPath();
                ctx.moveTo(P[0].x, P[0].y);
                ctx.lineTo(P[1].x, P[1].y);
                ctx.lineTo(P[2].x, P[2].y);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                var analysis = analyzePolygon(points);
                var centroid = {
                    x: (P[0].x + P[1].x + P[2].x) / 3,
                    y: (P[0].y + P[1].y + P[2].y) / 3,
                };

                // Długości boków w środkach
                ctx.font = lblFont('600', 11);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                P.forEach(function(pScr, i) {
                    var nScr = P[(i + 1) % 3];
                    var mx = (pScr.x + nScr.x) / 2, my = (pScr.y + nScr.y) / 2;
                    var label = formatNum(analysis.sides[i]);
                    ctx.fillStyle = GRAPH_THEME_COLORS.labelPlate;
                    var tw = ctx.measureText(label).width + 6;
                    ctx.fillRect(mx - tw / 2, my - 8, tw, 16);
                    ctx.fillStyle = color;
                    ctx.fillText(label, mx, my);
                });

                // Kąty przy wierzchołkach (oraz znacznik kąta prostego)
                ctx.font = lblFont('600', 10);
                P.forEach(function(vScr, i) {
                    // przesuń etykietę kąta do środka trójkąta
                    var dx = centroid.x - vScr.x, dy = centroid.y - vScr.y;
                    var d = Math.hypot(dx, dy) || 1;
                    var lx = vScr.x + (dx / d) * 24, ly = vScr.y + (dy / d) * 24;
                    var txt = (analysis.rightVertex === i ? '90°' : formatNum(analysis.angles[i]) + '°');
                    ctx.fillStyle = GRAPH_THEME_COLORS.labelPlate;
                    var tw = ctx.measureText(txt).width + 6;
                    ctx.fillRect(lx - tw / 2, ly - 7, tw, 14);
                    ctx.fillStyle = analysis.rightVertex === i ? GRAPH_THEME_COLORS.alert : GRAPH_THEME_COLORS.axisStroke;
                    ctx.fillText(txt, lx, ly);
                });
            }

            // Narysuj prostokąt jako linię
            if (geo.type === 'rect') {
                var corners = points;
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.setLineDash([6, 3]);
                ctx.beginPath();
                var first = graphToScreen(corners[0].x, corners[0].y, bounds, w, h, pad);
                ctx.moveTo(first.x, first.y);
                [1, 2, 3, 0].forEach(function(i) {
                    var p = graphToScreen(corners[i].x, corners[i].y, bounds, w, h, pad);
                    ctx.lineTo(p.x, p.y);
                });
                ctx.closePath();
                ctx.stroke();
                ctx.setLineDash([]);
                // Wymiary — drugorzędne: anty-kolizja, znikają przy tłoku (force:false), wracają przy zoomie.
                if (showLabelDetail) {
                    var mid = graphToScreen(geo.ox + geo.w / 2, geo.oy, bounds, w, h, pad);
                    drawSmartLabel(ctx, formatNum(geo.w), mid.x, mid.y, { font: lblFont('', 11), fill: color, bg: GRAPH_LABEL_PLATE, gap: 8, key: 'rw' + item.si });
                    var midL = graphToScreen(geo.ox, geo.oy + geo.h / 2, bounds, w, h, pad);
                    drawSmartLabel(ctx, formatNum(geo.h), midL.x, midL.y, { font: lblFont('', 11), fill: color, bg: GRAPH_LABEL_PLATE, gap: 8, key: 'rh' + item.si });
                }
            }

            // Narysuj pole widzenia (stożek/wycinek)
            if (geo.type === 'widok') {
                var apex = graphToScreen(geo.ox, geo.oy, bounds, w, h, pad);
                var half = geo.fov * Math.PI / 360;
                var steps = 64;
                var axisLen = geo.range; // dokąd sięga oś kierunku (na ekranie)
                if (geo.groundVanished) {
                    // Kamera patrzy w górę — pole widzenia nie sięga ziemi. Nie rysujemy
                    // wypełnionego wycinka (byłby fałszem). Tylko krótka oś + marker „brak pokrycia".
                    // Stub ma STAŁĄ długość ekranową (zoom-niezależną), bo zakres zwija się do kamery.
                    var dTip = graphToScreen(geo.ox + Math.cos(geo.dir), geo.oy + Math.sin(geo.dir), bounds, w, h, pad);
                    var ddx = dTip.x - apex.x, ddy = dTip.y - apex.y, dlen = Math.hypot(ddx, ddy) || 1;
                    var skyEnd = { x: apex.x + ddx / dlen * 70, y: apex.y + ddy / dlen * 70 };
                    ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.strokeStyle = color + 'aa';
                    ctx.beginPath(); ctx.moveTo(apex.x, apex.y); ctx.lineTo(skyEnd.x, skyEnd.y); ctx.stroke();
                    ctx.setLineDash([]);
                    var elevUp = geo.tilt != null ? -geo.tilt : 0; // w górę dodatnia
                    var skyTxt = '↑ ' + formatNum(elevUp) + '° w górę — brak pokrycia ziemi';
                    drawSmartLabel(ctx, skyTxt, skyEnd.x, skyEnd.y, { font: lblFont('700', 10), fill: color, bg: GRAPH_LABEL_PLATE, key: 'sky' + item.si });
                } else if (geo.footprint) {
                    // Wierny keystone: bliski brzeg + boki jako proste; daleki brzeg prosty
                    // (gdy ogranicza go pionowy kąt) albo łuk zasięgu (gdy ucina go zasięg).
                    var f = geo.footprint;
                    function gs(p) { return graphToScreen(p.x, p.y, bounds, w, h, pad); }
                    var sNA = gs(f.nA), sNB = gs(f.nB), sFA = gs(f.fA), sFB = gs(f.fB);
                    ctx.beginPath();
                    ctx.moveTo(sNA.x, sNA.y);
                    ctx.lineTo(sNB.x, sNB.y);        // bliski brzeg (prosty)
                    // bok B + wierny daleki brzeg (krzywa rzutu fB→fA) + bok A; closePath domyka do nA.
                    if (f.farEdge && f.farEdge.length) {
                        for (var fi = f.farEdge.length - 1; fi >= 0; fi--) {
                            var pe = gs(f.farEdge[fi]);
                            ctx.lineTo(pe.x, pe.y);
                        }
                    } else {
                        ctx.lineTo(sFB.x, sFB.y);    // bok B (prosty)
                        ctx.lineTo(sFA.x, sFA.y);    // daleki brzeg (prosty) — awaryjnie
                    }
                    ctx.closePath();                 // bok A z powrotem do bliskiego brzegu
                    ctx.fillStyle = color + '22';
                    ctx.fill();
                    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash([]);
                    ctx.stroke();
                    // Martwa strefa pod kamerą — delikatne linie od kamery do narożników bliskiego brzegu.
                    if (f.dNear > 0) {
                        ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.strokeStyle = color + '99';
                        ctx.beginPath();
                        ctx.moveTo(apex.x, apex.y); ctx.lineTo(sNA.x, sNA.y);
                        ctx.moveTo(apex.x, apex.y); ctx.lineTo(sNB.x, sNB.y);
                        ctx.stroke();
                        ctx.setLineDash([]);
                        // Poziom 2 (z bliska) — podpis martwej strefy na bliskim brzegu.
                        if (labelDetailLevel >= 2) {
                            var nm = gs({ x: (f.nA.x + f.nB.x) / 2, y: (f.nA.y + f.nB.y) / 2 });
                            var dzTxt = 'martwa ' + formatNum(Math.round(f.dNear * 10) / 10);
                            drawSmartLabel(ctx, dzTxt, nm.x, nm.y, { font: lblFont('600', 9), fill: color, bg: GRAPH_LABEL_PLATE, key: 'dz' + item.si });
                        }
                    }
                    axisLen = f.dFar;
                } else {
                    // Wypełniony wycinek (wierzchołek → łuk → wierzchołek)
                    ctx.beginPath();
                    ctx.moveTo(apex.x, apex.y);
                    for (var i = 0; i <= steps; i++) {
                        var a = geo.dir - half + (2 * half) * i / steps;
                        var pd = graphToScreen(geo.ox + geo.range * Math.cos(a), geo.oy + geo.range * Math.sin(a), bounds, w, h, pad);
                        ctx.lineTo(pd.x, pd.y);
                    }
                    ctx.closePath();
                    ctx.fillStyle = color + '22';
                    ctx.fill();
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([]);
                    ctx.stroke();
                }
                // Oś kierunku (przerywana) — przy „w górę" już narysowana wyżej, nie dubluj.
                if (!geo.groundVanished) {
                    var axisEnd = graphToScreen(geo.ox + axisLen * Math.cos(geo.dir), geo.oy + axisLen * Math.sin(geo.dir), bounds, w, h, pad);
                    ctx.setLineDash([5, 4]);
                    ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.moveTo(apex.x, apex.y); ctx.lineTo(axisEnd.x, axisEnd.y); ctx.stroke();
                    ctx.setLineDash([]);
                }
                // Poprzeczne linie granic FOV na zadanych odległościach (na=5;10;15)
                if (!geo.groundVanished && geo.markDists && geo.markDists.length && geo.fov < 180) {
                    var uxN = Math.cos(geo.dir), uyN = Math.sin(geo.dir);  // oś
                    var pxu = -uyN, pyu = uxN;                            // prostopadła do osi
                    geo.markDists.forEach(function(md, mi) {
                        var halfW = md * Math.tan(half);
                        var cxD = geo.ox + md * uxN, cyD = geo.oy + md * uyN;
                        var mL = graphToScreen(cxD + halfW * pxu, cyD + halfW * pyu, bounds, w, h, pad);
                        var mR = graphToScreen(cxD - halfW * pxu, cyD - halfW * pyu, bounds, w, h, pad);
                        var mC = graphToScreen(cxD, cyD, bounds, w, h, pad);
                        ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash([2, 2]);
                        ctx.beginPath(); ctx.moveTo(mL.x, mL.y); ctx.lineTo(mR.x, mR.y); ctx.stroke();
                        ctx.setLineDash([]);
                        var wTxt = formatNum(2 * halfW) + ' @ ' + formatNum(md);
                        drawSmartLabel(ctx, wTxt, mC.x, mC.y, { font: lblFont('600', 10), fill: color, bg: GRAPH_LABEL_PLATE, key: 'mark' + item.si + '_' + mi });
                    });
                }
                // Etykieta kąta — drugorzędna (anty-kolizja, znika przy tłoku, wraca przy zoomie).
                // Pomijamy gdy „w górę" (brak wycinka — etykietę zastępuje znacznik nieba).
                if (!geo.groundVanished) {
                    var midA = graphToScreen(geo.ox + axisLen * 0.28 * Math.cos(geo.dir), geo.oy + axisLen * 0.28 * Math.sin(geo.dir), bounds, w, h, pad);
                    var angLabel = formatNum(geo.fov) + '°' + (geo.footprint ? '↔ ' + formatNum(geo.fovV) + '°↕' : '');
                    drawSmartLabel(ctx, angLabel, midA.x, midA.y, { font: lblFont('600', 11), fill: color, bg: GRAPH_LABEL_PLATE, key: 'ang' + item.si });
                }
                // Marker kamery (wierzchołek)
                ctx.beginPath(); ctx.arc(apex.x, apex.y, 6, 0, Math.PI * 2);
                ctx.fillStyle = color; ctx.fill();
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
                var camTxt = geo.label || 'Kamera';
                if (geo.oz > 0) camTxt += ' ↑' + formatNum(geo.oz);
                // Marker kamery — kluczowy (force:true): zawsze widoczny, odsuwany od innych.
                drawSmartLabel(ctx, camTxt, apex.x, apex.y, { font: lblFont('700', 10), fill: GRAPH_THEME_COLORS.pointLabel, bg: GRAPH_LABEL_PLATE, anchorR: 6, gap: 5, force: true, key: 'cam' + item.si });

                // Znacznik celu — żeby od razu było widać, gdzie kamera celuje (bez zgadywania z siatki).
                if (geo.targetX != null && geo.targetY != null) {
                    var tp = graphToScreen(geo.targetX, geo.targetY, bounds, w, h, pad);
                    ctx.beginPath(); ctx.arc(tp.x, tp.y, 5, 0, Math.PI * 2);
                    ctx.fillStyle = color; ctx.fill();
                    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
                    var celTxt = (geo.dirMode === 'krawędź')
                        ? ('brzeg ' + (geo.edgeSide === 'L' ? 'L' : 'P') + ' (' + formatNum(geo.targetX) + ', ' + formatNum(geo.targetY) + ')')
                        : ('cel (' + formatNum(geo.targetX) + ', ' + formatNum(geo.targetY)
                            + (geo.targetZ ? ', ' + formatNum(geo.targetZ) : '') + ')');
                    // Cel/brzeg — drugorzędny (anty-kolizja, znika przy tłoku, wraca przy zoomie).
                    drawSmartLabel(ctx, celTxt, tp.x, tp.y, { font: lblFont('600', 10), fill: color, bg: GRAPH_LABEL_PLATE, anchorR: 5, gap: 4, key: 'cel' + item.si });
                }

                // Wyliczony CEL osi (tryb krawędź 3D) — kropka + współrzędne, dokładnie jak gdy
                // cel= podano w komendzie. Liczony przez parser z orientacji, NIE wpisywany do pola.
                if (geo.celCalcX != null && geo.celCalcY != null) {
                    var cp = graphToScreen(geo.celCalcX, geo.celCalcY, bounds, w, h, pad);
                    ctx.beginPath(); ctx.arc(cp.x, cp.y, 5, 0, Math.PI * 2);
                    ctx.fillStyle = color; ctx.fill();
                    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
                    drawSmartLabel(ctx, 'cel (' + formatNum(geo.celCalcX) + ', ' + formatNum(geo.celCalcY) + ')',
                        cp.x, cp.y, { font: lblFont('600', 10), fill: color, bg: GRAPH_LABEL_PLATE, anchorR: 5, gap: 4, key: 'celc' + item.si });
                }
            }

            // Narysuj punkty
            ctx.fillStyle = color;
            ctx.strokeStyle = color === '#2563eb' ? '#1d4ed8' : color;
            ctx.lineWidth = 1.5;
            ctx.font = lblFont('700', 11);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';

            points.forEach(function(pt, idx) {
                if (pt._hidden) return;
                var p = graphToScreen(pt.x, pt.y, bounds, w, h, pad);
                if (p.x < pad - 10 || p.x > w - pad + 10 || p.y < pad - 10 || p.y > h - pad + 10) return;
                var radius = pt.r || 6;
                ctx.beginPath();
                ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
                ctx.stroke();
                ctx.fillStyle = color;
                // Dla siatki — pokaż indeks; dla trójkąta czyste A/B/C; dla reszty label+numer
                var txt;
                if (geo.type === 'siatka') {
                    txt = (pt.label || 'P') + '(' + pt._ix + ',' + pt._iy + ')';
                } else if (geo.type === 'trojkat') {
                    txt = pt.label || 'P';
                } else {
                    txt = (pt.label || 'P') + (points.length > 1 ? (idx + 1) : '');
                }
                // Podpis punktu — szuka wolnego miejsca, by nie nakładać się na inne (force=kluczowy).
                drawSmartLabel(ctx, txt, p.x, p.y, { font: lblFont('700', 10), fill: GRAPH_THEME_COLORS.pointLabel, anchorR: radius, gap: 3, force: true, key: 'pt' + item.si + '_' + idx });
                // Plakietka wysokości (oś z) — drugorzędna, pomijana gdy brak miejsca.
                if (geo.oz && showLabelDetail) {
                    drawSmartLabel(ctx, '▲z=' + formatNum(geo.oz), p.x, p.y, { font: lblFont('600', 9), fill: '#7c3aed', anchorR: radius, gap: 3, key: 'z' + item.si + '_' + idx });
                }
                // Poziom 2 (z bliska) — współrzędne, drugorzędne, pomijane przy kolizji.
                if (labelDetailLevel >= 2 && geo.type === 'punkt') {
                    drawSmartLabel(ctx, '(' + formatNum(pt.x) + ', ' + formatNum(pt.y) + ')', p.x, p.y, { font: lblFont('600', 8), fill: '#64748b', anchorR: radius, gap: 3, key: 'co' + item.si + '_' + idx });
                }
                ctx.fillStyle = color;
            });
        });
    }


    function parseDivisionCommand(command) {
        var pipe = parsePipeCommand(command);
        if (pipe) return pipe;

        var text = String(command || '').toLowerCase().replace(/,/g, '.');
        var yMatch = text.match(/\by\s*=\s*(-?\d+(?:\.\d+)?)/);
        var y = yMatch ? parseFloat(yMatch[1]) : 0;

        var fixed = text.match(/od\s+(-?\d+(?:\.\d+)?)\s+do\s+(-?\d+(?:\.\d+)?)\s+co\s+(\d+(?:\.\d+)?)/);
        if (fixed) {
            var startVal = parseFloat(fixed[1]);
            var endVal = parseFloat(fixed[2]);
            var spacingVal = parseFloat(fixed[3]);
            if (!(spacingVal > 0)) throw new Error('Odstęp po „co” musi być większy od zera.');
            if (endVal < startVal) throw new Error('Koniec przedziału („do”) nie może być mniejszy od początku („od”).');
            var countVal = Math.max(1, Math.ceil((endVal - startVal) / spacingVal));
            if (countVal > 2000) throw new Error('Za dużo punktów (ponad 2000) — zwiększ krok po „co”.');
            return {
                start: startVal,
                length: endVal - startVal,
                spacing: spacingVal,
                count: countVal,
                mode: 'fixed',
                y: y,
            };
        }

        var split = text.match(/podziel\s+(\d+(?:\.\d+)?)\s+na\s+(\d+)/);
        if (!split) return null;

        var mode = 'between';
        if (text.indexOf('kranc') !== -1 || text.indexOf('krańc') !== -1 || text.indexOf('od kraw') !== -1) mode = 'edges';
        if (text.indexOf('co ') !== -1 || text.indexOf('staly') !== -1 || text.indexOf('stały') !== -1) mode = 'fixed';

        var spacingMatch = text.match(/\bco\s+(\d+(?:\.\d+)?)/);
        return {
            start: 0,
            length: parseFloat(split[1]),
            count: parseInt(split[2], 10),
            spacing: spacingMatch ? parseFloat(spacingMatch[1]) : 0,
            mode: mode,
            y: y,
        };
    }

    function buildDivisionPoints(config) {
        if (config.axis) {
            return pointsFromPipeCommand(config);
        }
        var length = Math.abs(config.length || 0);
        var start = config.start || 0;
        var y = config.y || 0;
        var positions;

        if (config.mode === 'fixed') {
            var spacing = config.spacing || 20;
            var placement = calculatePegPositions(length, 1, 0, 0, spacing, 'fixed');
            if (placement.error) throw new Error(placement.error);
            positions = placement.positions;
        } else {
            var count = config.count || 1;
            var placement2 = calculatePegPositions(length, count, 0, 0, 0, config.mode || 'between');
            if (placement2.error) throw new Error(placement2.error);
            positions = placement2.positions;
        }

        return positions.map(function(pos) {
            return { x: start + pos, y: y };
        });
    }

    function isEngineeringCommand(parsedSeries) {
        return parsedSeries.length > 0 &&
               parsedSeries.every(function(s) { return s.type === 'division' && s.data && s.data.axis; });
    }

    function _setGraphViewToolsEnabled(enabled) {
        [graphZoomOutBtn, graphZoomInBtn, graphZoomResetBtn, graphGridBtn, graphPiBtn].forEach(function(b) {
            if (!b) return;
            b.disabled = !enabled;
            b.classList.toggle('is-disabled-mode', !enabled);
        });
    }
    function renderAsEngineering(parsedSeries) {
        _setGraphViewToolsEnabled(false);
        if (komendaViewCard) komendaViewCard.style.display = 'none';

        var cfg = parsedSeries[0].data;
        var L  = cfg.length;
        var ms = cfg.marginStart || 0;
        var me = cfg.marginEnd   || 0;
        var n  = cfg.count;
        var spacing = (cfg.spacings && cfg.spacings.length > 1) ? cfg.spacings : (cfg.spacing || 0);
        var mode   = cfg.mode || 'between';
        var origin = cfg.origin || 0;
        var unit   = cfg.unit   || STATE.eng.unit || 'cm';

        STATE.eng.axis = cfg.axis || 'X';
        STATE.eng.unit = unit;

        if (L <= 0) {
            drawEmptyCanvas();
            graphResult.textContent = 'Podaj dodatnią długość.';
            return;
        }

        var allSeries = [];
        if (parsedSeries.length > 1) {
            parsedSeries.forEach(function(item) {
                try {
                    var pts = pointsFromPipeCommand(item.data);
                    allSeries.push({ points: pts, label: item.data.label || 'P', r: item.data.r, axis: item.data.axis || 'X', unit: item.data.unit || unit, cfg: item.data });
                } catch(e) {}
            });
            drawEngineeringCanvasMulti(L, ms, me, allSeries, origin);
        } else {
            var placement = calculatePegPositions(L, n, ms, me, spacing, mode);
            if (placement.error) {
                drawEmptyCanvas();
                graphResult.textContent = placement.error;
                return;
            }
            var positions = placement.positions.map(function(p) { return p + origin; });
            drawEngineeringCanvas(L, ms, me, positions, positions.length, placement.step, origin);
        }

        if (parsedSeries.length > 1 && allSeries.length) {
            var linesMulti = [];
            allSeries.forEach(function(ser, idx) {
                var u = ser.unit || unit;
                var head = (ser.label && ser.label !== 'P' ? ser.label : ('Seria ' + (idx + 1))) + ' (' + ser.axis + '):';
                var posList = ser.points.map(function(p, pi) {
                    var v = ser.axis === 'Y' ? p.y : p.x;
                    return '  ' + (pi + 1) + ': ' + formatNum(v) + ' ' + u;
                }).join('\n');
                linesMulti.push(head + '\n' + posList);
            });
            graphResult.textContent = linesMulti.join('\n\n');
            return;
        }

        var unit2 = unit;
        var placement2 = calculatePegPositions(L, n, ms, me, spacing, mode);
        var step2 = placement2.step || 0;
        var step2Str = Array.isArray(step2) ? step2.map(function (s) { return formatNum(s); }).join('/') : formatNum(step2);
        var positions2 = (placement2.positions || []).map(function(p) { return p + origin; });
        var txt = '' + formatNum(L) + ' ' + unit2;
        if (ms > 0 || me > 0) txt += '  ↔ marginesy: ' + formatNum(ms) + '/' + formatNum(me) + ' ' + unit2;
        txt += '\nOdstęp: ' + step2Str + (Array.isArray(step2) ? ' (naprzemiennie)' : '') + ' ' + unit2;
        txt += '\n\nPozycje:\n';
        positions2.forEach(function(pos, i) {
            txt += '  ' + (i + 1) + ': ' + formatNum(pos) + ' ' + unit2 + '\n';
        });
        graphResult.textContent = txt;
    }

    // [EN] Gdy true, updateGraph NIE auto-dopasowuje zakresu osi —
    // ustawiane przy ręcznej edycji pól "Zakres widoku", żeby ich nie nadpisywać.
    var skipBoundsFit = false;
    var _graphBoundsAutoFromGeo = false;
    var GRAPH_DEFAULT_BOUNDS = { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };

    /* ============================================================
       [EN] SCENA RYSUNKU — rozdzielenie PARSOWANIA od RYSOWANIA.
       updateGraph() parsuje komendę raz i buduje `graphScene` (geometrie,
       podziały, funkcje, legenda). renderGraphScene() rysuje scenę w danym
       zakresie. Dzięki temu zoom/pan tylko przerysowują scenę w nowym
       zakresie (ostro, bez ponownego parsowania i bez auto-dopasowania),
       a dodanie nowego typu rysunku = nowy wpis sceny + gałąź renderu.
       ============================================================ */
    var graphScene = null;
    var graphHome  = null;   // zakres „domowy" (po auto-dopasowaniu) — do resetu i % zoomu
    var graphHiddenSeries = {};   // indeksy serii ukrytych klikiem w legendę
    var graphLegendEl = $('#graphLegend');

    function setGraphHome(b) {
        graphHome = { xMin: b.xMin, xMax: b.xMax, yMin: b.yMin, yMax: b.yMax, spanX: b.xMax - b.xMin };
        updateZoomLabel();
    }
    function updateZoomLabel() {
        if (typeof graphZoomLabel === 'undefined' || !graphZoomLabel) return;
        var b = getGraphBounds();
        var cur = b.xMax - b.xMin;
        var pct = (graphHome && graphHome.spanX > 0 && cur > 0) ? Math.round(graphHome.spanX / cur * 100) : 100;
        graphZoomLabel.textContent = pct + '%';
    }

    // [EN] Nagłówek „Zakres X/Y" liczony z bieżącego zakresu — odświeżany też przy zoom/pan,
    // żeby tekst pod rysunkiem zawsze zgadzał się z tym, co widać.
    function _piStepLabel(bounds) {
        var GE = window.MATM0_GRAPH_ENGINE;
        if (!GE || typeof GE.computeAxisTicks !== 'function') return 'π/2';
        var ticks = GE.computeAxisTicks(bounds.xMin, bounds.xMax, NaN, true);
        if (!ticks || ticks.length < 2) return formatNum(niceGridStep(bounds.xMax - bounds.xMin));
        var d = Math.abs(ticks[1].val - ticks[0].val);
        var ratio = d / Math.PI;
        if (Math.abs(ratio - 1) < 1e-4) return 'π';
        var den = Math.round(1 / ratio);
        if (den > 1 && Math.abs(ratio - 1 / den) < 1e-4) return 'π/' + den;
        var mul = Math.round(ratio);
        if (mul > 1 && Math.abs(ratio - mul) < 1e-4) return mul + 'π';
        return formatNum(d);
    }
    function graphRangeHeader(bounds) {
        var xStepRaw = parseFloat(graphXStep && graphXStep.value);
        var yStepRaw = parseFloat(graphYStep && graphYStep.value);
        var xsStr = (graphPiGrid && !(isFinite(xStepRaw) && xStepRaw > 0))
            ? _piStepLabel(bounds)
            : formatNum((isFinite(xStepRaw) && xStepRaw > 0) ? xStepRaw : niceGridStep(bounds.xMax - bounds.xMin));
        var ys = (isFinite(yStepRaw) && yStepRaw > 0) ? yStepRaw : niceGridStep(bounds.yMax - bounds.yMin);
        return 'Zakres X: ' + formatNum(bounds.xMin) + ' → ' + formatNum(bounds.xMax) + '   |   krok: ' + xsStr + '\n' +
               'Zakres Y: ' + formatNum(bounds.yMin) + ' → ' + formatNum(bounds.yMax) + '   |   krok: ' + formatNum(ys) + '\n';
    }
    function setGraphResultText(scene, bounds) {
        if (!scene || scene.type !== 'graph' || typeof scene.bodyText !== 'string') return;
        graphResult.textContent = graphRangeHeader(bounds) + '\n' + scene.bodyText;
    }

    /* ============================================================
       [EN] ANTY-NAKŁADANIE ETYKIET — czytelność na pierwszym miejscu.
       Każda etykieta szuka wolnego miejsca wokół swojego punktu (góra/dół/
       bok/skos). Jeśli wszędzie koliduje z już narysowaną etykietą, jest
       pomijana (opts.force=true → mimo wszystko rysuje, dla podpisów
       kluczowych). Rejestr boksów zerujemy na starcie każdego renderu.
       ============================================================ */
    var graphLabelBoxes = [];
    var graphRenderedLabels = [];   // narysowane etykiety tej klatki (do klikania): {x1,y1,x2,y2,key}
    var graphPinnedLabels = {};     // klucze etykiet „przypiętych" — rysują linię do swojej kotwicy
    function resetGraphLabels() { graphLabelBoxes = []; graphRenderedLabels = []; }
    function graphRectsOverlap(a, b, m) {
        m = m || 0;
        return !(a.x2 + m < b.x1 || a.x1 - m > b.x2 || a.y2 + m < b.y1 || a.y1 - m > b.y2);
    }
    function graphRegisterLabelBox(box) { graphLabelBoxes.push(box); }
    // Rysuje `text` blisko (ax, ay), próbując kolejnych pozycji aż znajdzie wolną.
    // opts: { font, fill, anchorR (promień markera), gap, force }. Zwraca true jeśli narysowano.
    function drawSmartLabel(ctx, text, ax, ay, opts) {
        opts = opts || {};
        if (opts.font) ctx.font = opts.font;
        var tw = ctx.measureText(text).width;
        var th = opts.lineHeight || 12;
        var r = opts.anchorR || 0;
        var gap = (opts.gap != null) ? opts.gap : 4;
        var off = r + gap;
        var candidates = [
            { dx: 0,    dy: -off, align: 'center', base: 'bottom' },
            { dx: 0,    dy:  off, align: 'center', base: 'top'    },
            { dx:  off, dy: 0,    align: 'left',   base: 'middle' },
            { dx: -off, dy: 0,    align: 'right',  base: 'middle' },
            { dx:  off, dy: -off, align: 'left',   base: 'bottom' },
            { dx: -off, dy: -off, align: 'right',  base: 'bottom' },
            { dx:  off, dy:  off, align: 'left',   base: 'top'    },
            { dx: -off, dy:  off, align: 'right',  base: 'top'    }
        ];
        function boxFor(c) {
            var cx = ax + c.dx, cy = ay + c.dy, x1, x2, y1, y2;
            if (c.align === 'center') { x1 = cx - tw / 2; x2 = cx + tw / 2; }
            else if (c.align === 'left') { x1 = cx; x2 = cx + tw; }
            else { x1 = cx - tw; x2 = cx; }
            if (c.base === 'bottom') { y1 = cy - th; y2 = cy; }
            else if (c.base === 'top') { y1 = cy; y2 = cy + th; }
            else { y1 = cy - th / 2; y2 = cy + th / 2; }
            return { x1: x1, y1: y1, x2: x2, y2: y2, cx: cx, cy: cy, c: c };
        }
        function paint(box) {
            graphLabelBoxes.push(box);
            var key = opts.key || text;
            var pinned = !!graphPinnedLabels[key];
            var accent = opts.fill || GRAPH_THEME_COLORS.axisStroke;
            var bx = box.x1 - 3, by = box.y1 - 2, bw = (box.x2 - box.x1) + 6, bh = (box.y2 - box.y1) + 4;
            // Przypięta etykieta: linia do kotwicy (pod plakietką) + kropka na kotwicy.
            if (pinned) {
                ctx.save();
                ctx.strokeStyle = accent; ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
                ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo((box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2); ctx.stroke();
                ctx.setLineDash([]);
                ctx.beginPath(); ctx.arc(ax, ay, 2.5, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill();
                ctx.restore();
            }
            if (opts.bg) {   // plakietka pod tekstem — oddziela go od linii i innych etykiet
                ctx.fillStyle = opts.bg;
                if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 3); ctx.fill(); }
                else ctx.fillRect(bx, by, bw, bh);
            }
            if (opts.fill) ctx.fillStyle = opts.fill;
            ctx.textAlign = box.c.align; ctx.textBaseline = box.c.base;
            ctx.fillText(text, box.cx, box.cy);
            if (pinned) {   // obwódka — widać, że etykieta jest zaznaczona
                ctx.save();
                ctx.strokeStyle = accent; ctx.lineWidth = 1.5;
                if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 3); ctx.stroke(); }
                else ctx.strokeRect(bx, by, bw, bh);
                ctx.restore();
            }
            // Rejestr do klikania (najświeższa klatka).
            graphRenderedLabels.push({ x1: box.x1, y1: box.y1, x2: box.x2, y2: box.y2, key: key });
        }
        for (var i = 0; i < candidates.length; i++) {
            var box = boxFor(candidates[i]);
            var hit = false;
            for (var j = 0; j < graphLabelBoxes.length; j++) {
                if (graphRectsOverlap(box, graphLabelBoxes[j], graphLabelGap)) { hit = true; break; }
            }
            if (!hit) { paint(box); return true; }
        }
        // Brak wolnego miejsca → etykieta się chowa (także „kluczowe" — gdy naprawdę
        // jest za ciasno, zwłaszcza na telefonie). force tylko delikatnie ją ratuje:
        // rysuje na pierwszej pozycji wyłącznie gdy nie nachodzi mocno na inne.
        if (opts.force) {
            var fb = boxFor(candidates[0]);
            var clash = false;
            for (var k = 0; k < graphLabelBoxes.length; k++) {
                if (graphRectsOverlap(fb, graphLabelBoxes[k], 0)) { clash = true; break; }
            }
            if (!clash) { paint(fb); return true; }
        }
        return false;
    }

    // [EN] Legenda smart jako HTML (lekki UI): zawsze czytelna, zawija się, a klik w chip
    // pokazuje/ukrywa serię (graphHiddenSeries). Nie zasłania rysunku jak legenda na canvasie.
    function renderGraphLegendDOM(legend) {
        if (!graphLegendEl) return;
        if (!legend || !legend.length) { graphLegendEl.hidden = true; graphLegendEl.textContent = ''; return; }
        graphLegendEl.hidden = false;
        graphLegendEl.textContent = '';
        legend.forEach(function(item) {
            var hidden = !!graphHiddenSeries[item.si];
            var chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'legend-chip' + (hidden ? ' is-hidden' : '');
            chip.setAttribute('aria-pressed', hidden ? 'false' : 'true');
            chip.title = hidden ? 'Pokaż serię' : 'Ukryj serię';
            var dot = document.createElement('span');
            dot.className = 'legend-dot';
            dot.style.background = item.color;
            var label = document.createElement('span');
            label.className = 'legend-text';
            label.textContent = item.text;
            chip.appendChild(dot);
            chip.appendChild(label);
            chip.addEventListener('click', function() {
                graphHiddenSeries[item.si] = !graphHiddenSeries[item.si];
                redrawGraphView();   // przerysuje canvas i odświeży stan chipów
            });
            graphLegendEl.appendChild(chip);
        });
    }

    function _graphParamValues() {
        var out = {};
        Object.keys(_graphParams).forEach(function(k) { out[k] = _graphParams[k].val; });
        return out;
    }
    function _stopGraphParamAnim() {
        if (_graphParamRaf) { cancelAnimationFrame(_graphParamRaf); _graphParamRaf = 0; }
        Object.keys(_graphParams).forEach(function(k) { _graphParams[k].playing = false; });
        if (_graphSlidersEl) {
            _graphSlidersEl.querySelectorAll('.graph-slider-play').forEach(function(b) {
                b.classList.remove('is-playing');
                b.textContent = '▶';
            });
        }
    }
    function _graphOverlayOpen() {
        var cl = document.body.classList;
        return cl.contains('notepad-open') || cl.contains('settings-open') || cl.contains('history-open') || cl.contains('help-open');
    }
    function _stepGraphParamAnim(lastTs) {
        if (document.hidden || (typeof STATE !== 'undefined' && STATE.activeTab && STATE.activeTab !== 'komenda') || _graphOverlayOpen()) {
            _stopGraphParamAnim();
            return;
        }
        var now = performance.now();
        var dt = Math.min(0.1, Math.max(0.001, (now - lastTs) / 1000));
        var anyPlaying = false;
        Object.keys(_graphParams).forEach(function(k) {
            var p = _graphParams[k];
            if (!p.playing) return;
            anyPlaying = true;
            var speed = (p.max - p.min) / 8;
            var next = p.val + p.dir * speed * dt;
            if (next >= p.max) { next = p.max; p.dir = -1; }
            else if (next <= p.min) { next = p.min; p.dir = 1; }
            p.val = Math.round(next * 100) / 100;
            if (_graphSlidersEl) {
                var row = _graphSlidersEl.querySelector('[data-param="' + k + '"]');
                if (row) {
                    var rng = row.querySelector('.graph-slider-range');
                    var vBtn = row.querySelector('.graph-slider-val');
                    if (rng) rng.value = String(p.val);
                    if (vBtn) vBtn.textContent = k + ' = ' + formatNum(p.val);
                }
            }
        });
        if (!anyPlaying) { _graphParamRaf = 0; return; }
        redrawGraphView();
        _graphParamRaf = requestAnimationFrame(function() { _stepGraphParamAnim(now); });
    }
    function _syncGraphSliders(fnCommands) {
        var names = [], seen = {};
        (fnCommands || []).forEach(function(it) {
            var ps = (it.spec && it.spec.params) || [];
            ps.forEach(function(p) { if (!seen[p]) { seen[p] = true; names.push(p); } });
        });
        Object.keys(_graphParams).forEach(function(k) { if (!seen[k]) delete _graphParams[k]; });
        names.forEach(function(k) {
            if (!_graphParams[k]) _graphParams[k] = { val: 1, min: -10, max: 10, step: 0.05, playing: false, dir: 1 };
        });
        if (!names.length) _stopGraphParamAnim();
        if (!_graphSlidersEl) return;
        if (!names.length) { _graphSlidersEl.hidden = true; _graphSlidersEl.replaceChildren(); return; }
        _graphSlidersEl.hidden = false;
        _graphSlidersEl.replaceChildren();
        names.forEach(function(k) {
            var p = _graphParams[k];
            var row = document.createElement('div');
            row.className = 'graph-slider-row';
            row.dataset.param = k;

            var playBtn = document.createElement('button');
            playBtn.type = 'button';
            playBtn.className = 'graph-slider-play no-haptic' + (p.playing ? ' is-playing' : '');
            playBtn.textContent = p.playing ? '❚❚' : '▶';
            playBtn.setAttribute('aria-label', 'Animuj parametr ' + k);
            playBtn.addEventListener('click', function() {
                p.playing = !p.playing;
                playBtn.classList.toggle('is-playing', p.playing);
                playBtn.textContent = p.playing ? '❚❚' : '▶';
                if (p.playing && !_graphParamRaf) {
                    var t0 = performance.now();
                    _graphParamRaf = requestAnimationFrame(function() { _stepGraphParamAnim(t0); });
                }
            });

            var valBtn = document.createElement('button');
            valBtn.type = 'button';
            valBtn.className = 'graph-slider-val no-haptic';
            valBtn.textContent = k + ' = ' + formatNum(p.val);
            valBtn.setAttribute('data-hint', 'Kliknij, aby wpisać wartość (np. 2,5 lub pi/2)');

            var range = document.createElement('input');
            range.type = 'range';
            range.className = 'graph-slider-range';
            range.min = String(p.min);
            range.max = String(p.max);
            range.step = String(p.step);
            range.value = String(p.val);
            range.setAttribute('aria-label', 'Wartość parametru ' + k);
            range.addEventListener('input', function() {
                if (p.playing) {
                    p.playing = false;
                    playBtn.classList.remove('is-playing');
                    playBtn.textContent = '▶';
                }
                var v = parseFloat(range.value);
                if (Math.abs(v) < 0.025) { v = 0; range.value = '0'; } // delikatny zatrzask w zerze (pozwala na ±0,05)
                p.val = v;
                valBtn.textContent = k + ' = ' + formatNum(v);
                scheduleGraphRedraw();
            });

            valBtn.addEventListener('click', function() {
                if (p.playing) {
                    p.playing = false;
                    playBtn.classList.remove('is-playing');
                    playBtn.textContent = '▶';
                }
                var inp = document.createElement('input');
                inp.type = 'text';
                inp.setAttribute('inputmode', 'decimal');
                inp.className = 'graph-slider-val';
                inp.value = String(p.val);
                inp.setAttribute('aria-label', 'Wpisz wartość parametru ' + k);
                row.replaceChild(inp, valBtn);
                inp.focus(); inp.select();
                var done = false;
                function commit() {
                    if (done) return;
                    done = true;
                    var raw = String(inp.value || '').trim().replace(/,/g, '.');
                    var GE = window.MATM0_GRAPH_ENGINE;
                    var nv = (GE && typeof GE.evalConst === 'function') ? GE.evalConst(raw) : NaN;
                    if (!isFinite(nv)) nv = parseFloat(raw);
                    if (isFinite(nv)) {
                        p.val = nv;
                        if (nv >= -10 && nv <= 10) { p.min = -10; p.max = 10; }
                        else {
                            if (nv < p.min) p.min = Math.floor(nv - 2);
                            if (nv > p.max) p.max = Math.ceil(nv + 2);
                        }
                        range.min = String(p.min);
                        range.max = String(p.max);
                        range.value = String(nv);
                    } else if (raw !== '' && typeof showToast === 'function') {
                        showToast('Wpisz liczbę lub wyrażenie, np. pi/2', '');
                    }
                    valBtn.textContent = k + ' = ' + formatNum(p.val);
                    if (inp.parentNode === row) row.replaceChild(valBtn, inp);
                    scheduleGraphRedraw();
                }
                inp.addEventListener('blur', commit);
                inp.addEventListener('keydown', function(ev) {
                    if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); }
                    else if (ev.key === 'Escape') { inp.value = String(p.val); inp.blur(); }
                });
            });

            row.append(playBtn, valBtn, range);
            _graphSlidersEl.appendChild(row);
        });
    }
    function _syncGraphTracePill() {
        if (!_graphTracePill) return;
        if (!_graphTrace || !graphScene || graphScene.type !== 'graph') {
            _graphTracePill.hidden = true;
            return;
        }
        var coords = '(' + formatNum(_graphTrace.x) + '; ' + formatNum(_graphTrace.y) + ')';
        var prefix = _graphTrace.special ? (_graphTrace.label + ' ') : '';
        _graphTracePill.textContent = prefix + coords;
        _graphTracePill.hidden = false;
    }
    function renderGraphScene(scene, bounds) {
        _graphLastCompiled = [];
        _graphSpecialPoints = [];
        if (!scene || scene.type === 'empty') { _graphTrace = null; _syncGraphTracePill(); drawGraphBase(bounds); updateZoomLabel(); return; }
        if (scene.type === 'engineering') { _graphTrace = null; _syncGraphTracePill(); if (scene.render) scene.render(); return; }

        drawGraphBase(bounds);
        var ctx = graphCtx;
        var w = GRAPH_LOGICAL_W, h = GRAPH_LOGICAL_H, pad = GRAPH_PAD;
        var GE = window.MATM0_GRAPH_ENGINE;
        var paramValues = _graphParamValues();

        // Filtr widoczności serii (klik w legendę chowa/pokazuje).
        var visibleGeos = (scene.geos || []).filter(function(g) { return !graphHiddenSeries[g.si]; });
        if (visibleGeos.length) drawGeometry(visibleGeos, bounds);

        (scene.divisions || []).forEach(function(item) {
            if (graphHiddenSeries[item.si]) return;
            var pts = item.points, color = item.color, labelPrefix = item.labelPrefix || 'P';
            pts.forEach(function(pt, idx) {
                var p = graphToScreen(pt.x, pt.y, bounds, w, h, pad);
                if (p.x < pad || p.x > w - pad || p.y < pad || p.y > h - pad) return;
                var radius = pt.r || 7;
                ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
                ctx.fillStyle = color; ctx.fill();
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
                drawSmartLabel(ctx, (pt.label || labelPrefix) + (idx + 1), p.x, p.y,
                    { font: lblFont('700', 12), fill: GRAPH_THEME_COLORS.pointLabel, anchorR: radius, gap: 4, force: true, key: 'div' + item.si + '_' + idx });
            });
        });

        var plotW = Math.max(1, w - pad * 2);
        var plotH = Math.max(1, h - pad * 2);
        var hasCurves = (scene.functions && scene.functions.length) || (scene.verticals && scene.verticals.length);
        if (hasCurves) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(pad, pad, plotW, plotH);
            ctx.clip();

            (scene.verticals || []).forEach(function(item) {
                if (graphHiddenSeries[item.si]) return;
                var vxVal = (GE && item.spec && item.spec.xExpr && typeof GE.evalConst === 'function')
                    ? GE.evalConst(item.spec.xExpr, paramValues)
                    : item.x;
                if (!isFinite(vxVal)) return;
                item.curX = vxVal;
                var vx = graphToScreen(vxVal, 0, bounds, w, h, pad).x;
                if (item.ineq) {
                    var isGt = item.ineq === '>' || item.ineq === '>=';
                    var rx = isGt ? Math.max(pad, vx) : pad;
                    var rw = isGt ? Math.max(0, (w - pad) - rx) : Math.max(0, Math.min(w - pad, vx) - pad);
                    if (rw > 0) {
                        ctx.save();
                        ctx.globalAlpha = 0.16;
                        ctx.fillStyle = item.color;
                        ctx.fillRect(rx, pad, rw, plotH);
                        ctx.restore();
                    }
                }
                if (vx < pad - 2 || vx > w - pad + 2) return;
                ctx.save();
                ctx.strokeStyle = item.color; ctx.lineWidth = 3;
                if (item.dashed) ctx.setLineDash([7, 5]);
                ctx.beginPath();
                ctx.moveTo(vx, pad);
                ctx.lineTo(vx, h - pad);
                ctx.stroke();
                ctx.restore();
            });

            var shouldBreak = _NUMERIC.graphShouldBreakSegment;
            (scene.functions || []).forEach(function(item) {
                if (graphHiddenSeries[item.si]) return;
                var comp = null;
                try {
                    if (GE && item.spec && typeof GE.compileFunctionSpec === 'function') {
                        comp = GE.compileFunctionSpec(item.spec, paramValues);
                    } else {
                        var cf = compileGraphExpression(item.cmd);
                        comp = { kind: 'fn', fn: cf, rawFn: cf, domain: null, ineq: null, dashed: false };
                    }
                } catch (e) { return; }
                if (!comp) return;

                if (comp.kind === 'parametric' || comp.kind === 'polar') {
                    var polylines = GE.sampleParametricCurve(comp.fnX, comp.fnY, comp.tMin, comp.tMax, bounds);
                    _graphLastCompiled.push({ kind: comp.kind, si: item.si, cmd: item.cmd, color: item.color, spec: item.spec || null, domain: comp.domain, fnX: comp.fnX, fnY: comp.fnY, tMin: comp.tMin, tMax: comp.tMax, polylines: polylines, paramValues: paramValues });
                    ctx.save();
                    ctx.strokeStyle = item.color; ctx.lineWidth = 3;
                    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
                    ctx.beginPath();
                    polylines.forEach(function(sg) {
                        if (!sg.length) return;
                        var p0 = graphToScreen(sg[0].x, sg[0].y, bounds, w, h, pad);
                        ctx.moveTo(p0.x, p0.y);
                        for (var pi1 = 1; pi1 < sg.length; pi1++) {
                            var p1 = graphToScreen(sg[pi1].x, sg[pi1].y, bounds, w, h, pad);
                            ctx.lineTo(p1.x, p1.y);
                        }
                    });
                    ctx.stroke();
                    ctx.restore();
                    return;
                }

                if (comp.kind === 'implicit') {
                    var imp = GE.sampleImplicitCurve(comp.fnXY, bounds, {
                        ineq: comp.ineq,
                        nx: _graphParamRaf ? 68 : 88,
                        ny: _graphParamRaf ? 48 : 60,
                    });
                    _graphLastCompiled.push({ kind: 'implicit', si: item.si, cmd: item.cmd, color: item.color, spec: item.spec || null, domain: comp.domain, fnXY: comp.fnXY, ineq: comp.ineq, dashed: comp.dashed, implicitGeom: imp, segments: imp.segments, paramValues: paramValues });
                    if (comp.ineq && (imp.rects.length || imp.polys.length)) {
                        ctx.save();
                        ctx.globalAlpha = 0.16;
                        ctx.fillStyle = item.color;
                        imp.rects.forEach(function(rc) {
                            var p1 = graphToScreen(rc[0], rc[3], bounds, w, h, pad);
                            var p2 = graphToScreen(rc[2], rc[1], bounds, w, h, pad);
                            ctx.fillRect(p1.x, p1.y, Math.max(0, p2.x - p1.x), Math.max(0, p2.y - p1.y));
                        });
                        ctx.beginPath();
                        imp.polys.forEach(function(poly) {
                            if (poly.length < 3) return;
                            var q0 = graphToScreen(poly[0][0], poly[0][1], bounds, w, h, pad);
                            ctx.moveTo(q0.x, q0.y);
                            for (var qi2 = 1; qi2 < poly.length; qi2++) {
                                var qk = graphToScreen(poly[qi2][0], poly[qi2][1], bounds, w, h, pad);
                                ctx.lineTo(qk.x, qk.y);
                            }
                            ctx.closePath();
                        });
                        ctx.fill();
                        ctx.restore();
                    }
                    if (imp.segments.length) {
                        ctx.save();
                        ctx.strokeStyle = item.color; ctx.lineWidth = 3;
                        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
                        if (comp.dashed) ctx.setLineDash([7, 5]);
                        ctx.beginPath();
                        imp.segments.forEach(function(sg) {
                            var s1 = graphToScreen(sg[0], sg[1], bounds, w, h, pad);
                            var s2 = graphToScreen(sg[2], sg[3], bounds, w, h, pad);
                            ctx.moveTo(s1.x, s1.y);
                            ctx.lineTo(s2.x, s2.y);
                        });
                        ctx.stroke();
                        ctx.restore();
                    }
                    return;
                }

                var fn = comp.fn, rawFn = comp.rawFn, domain = comp.domain, ineq = comp.ineq, dashed = comp.dashed;
                _graphLastCompiled.push({ kind: 'fn', si: item.si, cmd: item.cmd, color: item.color, spec: item.spec || null, domain: domain, fn: fn, rawFn: rawFn || fn, ineq: ineq, dashed: dashed, paramValues: paramValues });

                var samples = Math.min(2400, Math.max(320, plotW));
                var segs = [], curSeg = [];
                var prevX = 0, prevY = 0, prevPy = 0;
                var sampleXs = [];
                for (var ii = 0; ii <= samples; ii++) {
                    sampleXs.push(bounds.xMin + (ii / samples) * (bounds.xMax - bounds.xMin));
                }
                if (domain) {
                    var dLo = Math.max(bounds.xMin, domain.min), dHi = Math.min(bounds.xMax, domain.max);
                    if (isFinite(domain.min) && domain.min >= bounds.xMin && domain.min <= bounds.xMax) sampleXs.push(domain.min);
                    if (isFinite(domain.max) && domain.max >= bounds.xMin && domain.max <= bounds.xMax) sampleXs.push(domain.max);
                    if (dHi > dLo && dHi - dLo < (bounds.xMax - bounds.xMin) * 0.05) {
                        for (var ds = 1; ds < 32; ds++) sampleXs.push(dLo + (ds / 32) * (dHi - dLo));
                    }
                    sampleXs.sort(function(u, v) { return u - v; });
                }
                for (var si0 = 0; si0 < sampleXs.length; si0++) {
                    var xi = sampleXs[si0];
                    var yi;
                    try { yi = fn(xi); } catch (e2) { if (curSeg.length) { segs.push(curSeg); curSeg = []; } continue; }
                    if (!isFinite(yi) || Math.abs(yi) > 1e8) { if (curSeg.length) { segs.push(curSeg); curSeg = []; } continue; }
                    var p = graphToScreen(xi, yi, bounds, w, h, pad);
                    if (curSeg.length && shouldBreak && shouldBreak(fn, prevX, prevY, xi, yi, prevPy, p.y, plotH)) {
                        segs.push(curSeg); curSeg = [];
                    }
                    curSeg.push(p);
                    prevX = xi; prevY = yi; prevPy = p.y;
                }
                if (curSeg.length) segs.push(curSeg);

                if (ineq && segs.length) {
                    var fillY = (ineq === '>' || ineq === '>=') ? pad : (h - pad);
                    ctx.save();
                    ctx.globalAlpha = 0.16;
                    ctx.fillStyle = item.color;
                    segs.forEach(function(sg) {
                        if (sg.length < 2) return;
                        ctx.beginPath();
                        ctx.moveTo(sg[0].x, fillY);
                        for (var si2 = 0; si2 < sg.length; si2++) ctx.lineTo(sg[si2].x, sg[si2].y);
                        ctx.lineTo(sg[sg.length - 1].x, fillY);
                        ctx.closePath();
                        ctx.fill();
                    });
                    ctx.restore();
                }

                ctx.save();
                ctx.strokeStyle = item.color; ctx.lineWidth = 3;
                if (dashed) ctx.setLineDash([7, 5]);
                ctx.beginPath();
                segs.forEach(function(sg) {
                    if (!sg.length) return;
                    ctx.moveTo(sg[0].x, sg[0].y);
                    for (var si3 = 1; si3 < sg.length; si3++) ctx.lineTo(sg[si3].x, sg[si3].y);
                });
                ctx.stroke();
                ctx.restore();

                if (domain) {
                    [[domain.min, domain.minOpen, 1], [domain.max, domain.maxOpen, -1]].forEach(function(pair) {
                        var bx = pair[0], open = pair[1], sign = pair[2];
                        if (!isFinite(bx) || bx < bounds.xMin || bx > bounds.xMax || open) return;
                        try {
                            var by = (rawFn || fn)(bx);
                            if (!isFinite(by)) return;
                            var bp = graphToScreen(bx, by, bounds, w, h, pad);
                            ctx.beginPath(); ctx.arc(bp.x, bp.y, 4.2, 0, Math.PI * 2);
                            ctx.fillStyle = item.color; ctx.fill();
                            ctx.strokeStyle = GRAPH_THEME_COLORS.paper; ctx.lineWidth = 1.6; ctx.stroke();
                        } catch (_) {}
                    });
                }
            });

            // Punkty szczególne: miejsca zerowe, ekstrema, przecięcia, dziury usuwalne
            if (GE && _graphLastCompiled.length && typeof GE.findSpecialPoints === 'function') {
                _graphSpecialPoints = GE.findSpecialPoints(_graphLastCompiled, bounds, w, h, pad);
                _graphSpecialPoints.forEach(function(sp) {
                    var p = graphToScreen(sp.x, sp.y, bounds, w, h, pad);
                    if (p.x < pad - 2 || p.x > w - pad + 2 || p.y < pad - 2 || p.y > h - pad + 2) return;
                    if (sp.kind === 'hole') {
                        ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
                        ctx.fillStyle = GRAPH_THEME_COLORS.paper; ctx.fill();
                        ctx.strokeStyle = sp.color; ctx.lineWidth = 2.2; ctx.stroke();
                    } else {
                        ctx.beginPath(); ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2);
                        ctx.fillStyle = sp.color; ctx.fill();
                        ctx.strokeStyle = GRAPH_THEME_COLORS.paper; ctx.lineWidth = 1.5; ctx.stroke();
                    }
                });
            }

            // Aktywny celownik (trace) i podświetlony punkt
            if (_graphTrace) {
                var trSer = _graphLastCompiled.find(function(s) { return s.si === _graphTrace.si; });
                if (!trSer || graphHiddenSeries[_graphTrace.si]) {
                    _graphTrace = null;
                } else if (_graphTrace.pinned && _graphTrace.special) {
                    var bestMatch = null, bestD = Infinity;
                    _graphSpecialPoints.forEach(function(sp) {
                        if (sp.si !== _graphTrace.si || sp.kind !== _graphTrace.special.kind) return;
                        var d = Math.hypot(sp.x - _graphTrace.x, sp.y - _graphTrace.y);
                        if (d < bestD) { bestD = d; bestMatch = sp; }
                    });
                    if (bestMatch) {
                        _graphTrace.x = bestMatch.x;
                        _graphTrace.y = bestMatch.y;
                        _graphTrace.special = bestMatch;
                        _graphTrace.label = bestMatch.label;
                    } else {
                        _graphTrace = null;
                    }
                } else if (_graphTrace.pinned && !_graphTrace.special) {
                    if (typeof trSer.fn === 'function') {
                        try {
                            var ny = trSer.fn(_graphTrace.x);
                            if (isFinite(ny)) _graphTrace.y = ny;
                            else _graphTrace = null;
                        } catch (_) { _graphTrace = null; }
                    } else if (GE && typeof GE.probeGraphAt === 'function') {
                        var prevP = graphToScreen(_graphTrace.x, _graphTrace.y, bounds, w, h, pad);
                        var reHit = GE.probeGraphAt(prevP.x, prevP.y, [trSer], [], bounds, w, h, pad, 64);
                        if (reHit) { _graphTrace.x = reHit.x; _graphTrace.y = reHit.y; }
                        else _graphTrace = null;
                    } else {
                        _graphTrace = null;
                    }
                }
                if (_graphTrace) {
                    var trP = graphToScreen(_graphTrace.x, _graphTrace.y, bounds, w, h, pad);
                    _graphTrace.sx = trP.x;
                    _graphTrace.sy = trP.y;
                    if (trP.x >= pad && trP.x <= w - pad && trP.y >= pad && trP.y <= h - pad) {
                        ctx.save();
                        ctx.strokeStyle = GRAPH_THEME_COLORS.axisText;
                        ctx.lineWidth = 1;
                        ctx.globalAlpha = 0.55;
                        ctx.setLineDash([4, 4]);
                        ctx.beginPath();
                        ctx.moveTo(trP.x, pad); ctx.lineTo(trP.x, h - pad);
                        ctx.moveTo(pad, trP.y); ctx.lineTo(w - pad, trP.y);
                        ctx.stroke();
                        ctx.restore();

                        ctx.beginPath(); ctx.arc(trP.x, trP.y, 6, 0, Math.PI * 2);
                        ctx.fillStyle = _graphTrace.special && _graphTrace.special.kind === 'hole' ? GRAPH_THEME_COLORS.paper : (_graphTrace.color || '#2563eb');
                        ctx.fill();
                        ctx.strokeStyle = GRAPH_THEME_COLORS.paper; ctx.lineWidth = 2.2; ctx.stroke();
                    }
                }
            }
            _syncGraphTracePill();

            ctx.restore();
        } else {
            _syncGraphTracePill();
        }

        renderGraphLegendDOM(scene.legend);

        updateZoomLabel();
    }

    function updateGraph() {
        deps.clearSwitchGraphTimer();
        var command = graphCommand.value.trim();
        var bounds = getGraphBounds();
        setCommandError('');
        // Domyślnie kadr wykresu (pion na mobilce); belka 1D ustawi sobie szeroki kadr niżej.
        if (typeof graphContainer !== 'undefined' && graphContainer) graphContainer.classList.remove('scene-eng');
        // Nowa komenda = świeża widoczność serii i odpięte etykiety; legendę pokaże render.
        graphHiddenSeries = {};
        graphPinnedLabels = {};
        _graphTrace = null;
        _graphSpecialPoints = [];
        if (graphLegendEl) { graphLegendEl.hidden = true; graphLegendEl.textContent = ''; }
        if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(command);
        STATE.graph.command = command;
        STATE.graph.xMin = bounds.xMin;
        STATE.graph.xMax = bounds.xMax;
        STATE.graph.yMin = bounds.yMin;
        STATE.graph.yMax = bounds.yMax;

        if (!command) {
            _setGraphViewToolsEnabled(true);
            if (komendaViewCard) komendaViewCard.style.display = '';
            _syncGraphSliders([]);
            graphScene = { type: 'empty' };
            setGraphHome(bounds);
            drawGraphBase(bounds);
            graphResult.textContent = '';
            return;
        }

        try {
            // --- Wieloseria: wspólny parser komend ---
            var parsedSeries = parseCommandSeries(command);
            var unknownCmd = parsedSeries.filter(function(p) { return p.type === 'unknown'; })[0];
            if (unknownCmd && unknownCmd.hint) throw new Error(unknownCmd.error);
            if (unknownCmd) throw new Error('Nie rozumiem: „' + unknownCmd.raw + '” (' + unknownCmd.error + ').');

            // Inteligentny routing: podział 1D → belka drewniana
            if (isEngineeringCommand(parsedSeries)) {
                _syncGraphSliders([]);
                graphScene = { type: 'engineering', render: function() { renderAsEngineering(parsedSeries); } };
                // Szeroki, krótki kadr dla poziomej belki (przed rysowaniem — by rozmiar canvasa był poprawny).
                if (typeof graphContainer !== 'undefined' && graphContainer) graphContainer.classList.add('scene-eng');
                renderAsEngineering(parsedSeries);
                recordRecentCommand(command);
                return;
            }

            // Wykres / geometria → pokaż Zakres widoku
            _setGraphViewToolsEnabled(true);
            if (komendaViewCard) komendaViewCard.style.display = '';

            var rawSeries = parsedSeries.map(function(item) { return item.raw; });

            // Zbierz wszystkie punkty i geometrie ze wszystkich serii
            var allGeos = [];
            var resultLines = [];
            var colors = GRAPH_SERIES_COLORS;
            var hasDivision = false;
            var hasFunction = false;
            var hasProportional = false; // okrąg/wielokąt — wymaga równej skali osi
            var fnCommands = [];
            var vertLines = [];
            var fitPoints = [];          // punkty do fit-to-content (dopasowanie po pętli)

            parsedSeries.forEach(function(item, si) {
                var s = item.raw;
                var color = colors[si % colors.length];

                // 1. Geometria 2D?
                if (item.type === 'geometry') {
                    var geo = /** @type {any} */ (item.data);
                    if (geo.error) throw new Error(geo.error);
                    var pts = buildGeometryPoints(geo);
                    if (geo.type === 'okrag' || geo.type === 'wielokat' || geo.type === 'trojkat' || geo.type === 'widok') hasProportional = true;
                    allGeos.push({ geo: geo, points: pts, color: color, si: si });
                    var summary;
                    if (geo.type === 'rect') {
                        summary = 'Prostokąt ' + formatNum(geo.w) + '×' + formatNum(geo.h);
                    } else if (geo.type === 'siatka') {
                        summary = 'Siatka ' + formatNum(geo.w) + '×' + formatNum(geo.h) + ', co ' + formatNum(geo.dx) + '×' + formatNum(geo.dy) + ' (' + pts.length + ' pkt)';
                    } else if (geo.type === 'okrag') {
                        summary = 'Okrąg r=' + formatNum(geo.r) + ', środek (' + formatNum(geo.ox) + ', ' + formatNum(geo.oy) + ')';
                    } else if (geo.type === 'trojkat') {
                        summary = describeTriangle(pts, geo.pythagoras);
                    } else if (geo.type === 'wielokat' && geo.irregular) {
                        summary = describeIrregularPolygon(pts);
                    } else if (geo.type === 'wielokat') {
                        summary = 'Wielokąt foremny ' + geo.n + '-boczny, r=' + formatNum(geo.r) + ', środek (' + formatNum(geo.ox) + ', ' + formatNum(geo.oy) + ')';
                    } else if (geo.type === 'widok') {
                        summary = describeFov(geo);
                    } else {
                        summary = 'Punkt (' + formatNum(geo.x) + ', ' + formatNum(geo.y) + ')';
                    }
                    resultLines.push(summary);
                    // Zbierz punkty — fit-to-content nastąpi raz, po całej pętli.
                    for (var gi = 0; gi < pts.length; gi++) fitPoints.push(pts[gi]);
                    return;
                }

                // 2. Komenda podziału 1D?
                if (item.type === 'division') {
                    hasDivision = true;
                    var division = item.data;
                    var pts = buildDivisionPoints(division);
                    allGeos.push({ geo: { type: 'division', division: division }, points: pts, color: color, si: si });
                    resultLines.push(commandSummary(division, pts));
                    // Podziały (belka 1D w trybie wykresu) — punkty też do fit-to-content,
                    // plus zero na osi X, by oś początku była widoczna.
                    for (var di = 0; di < pts.length; di++) fitPoints.push(pts[di]);
                    if (pts.length) fitPoints.push({ x: 0, y: pts[0].y });
                    return;
                }

                // 3. Prosta pionowa x = c lub półpłaszczyzna x < c
                if (item.type === 'vertical') {
                    hasFunction = true;
                    vertLines.push({ x: item.x, ineq: item.ineq || null, dashed: !!item.dashed, spec: item.spec || null, cmd: s, color: color, si: si });
                    // krótkie „x=10/4” to prosta; podział odcinka tej długości ma zapis z nazwą osi
                    var frac = /^x\s*=\s*(\d+)\s*\/\s*(\d+)$/i.exec(s);
                    resultLines.push(item.ineq ? s : ('x = ' + formatNum(item.x) + (frac && +frac[1] > +frac[2] ? ' (podział odcinka: x(d)=' + frac[1] + '/' + frac[2] + ')' : '')));
                    return;
                }

                // 4. Funkcja matematyczna lub krzywa 2D (uwikłana, parametryczna, biegunowa)
                hasFunction = true;
                if (item.spec && (item.spec.kind === 'implicit' || item.spec.kind === 'parametric' || item.spec.kind === 'polar')) {
                    hasProportional = true;
                }
                fnCommands.push({ cmd: s, spec: item.spec || null, color: color, si: si });
            });

            // Fit-to-content: dopasuj kadr do treści OD ZERA (nie zostawiamy zakresu po
            // poprzedniej komendzie). Tylko geometria/podziały; funkcje korzystają z pól
            // „Zakres widoku" (ale po wcześniejszej geometrii wracają do domyślnego -10..10).
            if (!skipBoundsFit && fitPoints.length) {
                var fitB = fitBoundsToPoints(fitPoints);
                if (fitB) { setGraphBounds(fitB); bounds = getGraphBounds(); _graphBoundsAutoFromGeo = true; }
            } else if (!skipBoundsFit && !fitPoints.length && hasFunction && _graphBoundsAutoFromGeo) {
                setGraphBounds(GRAPH_DEFAULT_BOUNDS);
                bounds = getGraphBounds();
                _graphBoundsAutoFromGeo = false;
            }

            // Okrąg/wielokąt — zrównaj skalę osi, żeby koło było okrągłe (nie elipsa)
            if (hasProportional && !skipBoundsFit) {
                equalizeGraphAspect();
                bounds = getGraphBounds();
            }

            // Złóż scenę (parse→scene) i wyrenderuj. Zoom/pan przerysują ją
            // bez ponownego parsowania i bez auto-dopasowania zakresu.
            var geosToRender = allGeos.filter(function(item) { return item.geo.type !== 'division'; });
            var divisionsToRender = allGeos.filter(function(item) { return item.geo.type === 'division'; });

            fnCommands.forEach(function(item) {
                var sp = item.spec;
                if (sp && sp.kind === 'parametric') {
                    resultLines.push('Krzywa parametryczna: ' + sp.expr + (sp.domainExpr ? ' (' + sp.domainExpr + ')' : ' (t ∈ [0; 2π])'));
                } else if (sp && sp.kind === 'polar') {
                    resultLines.push('Krzywa biegunowa: r(θ) = ' + sp.rRaw + (sp.domainExpr ? ' (' + sp.domainExpr + ')' : ' (θ ∈ [0; 2π])'));
                } else if (sp && sp.kind === 'implicit') {
                    resultLines.push((sp.ineq ? 'Nierówność uwikłana: ' : 'Krzywa uwikłana: ') + sp.raw);
                } else {
                    var prefix = sp && sp.ineq ? ('y ' + sp.ineq + ' ') : 'f(x) = ';
                    resultLines.push(prefix + (sp ? sp.expr : stripFunctionPrefix(item.cmd)));
                }
            });

            // Zaktualizuj bieżące współrzędne dla komend z parametrami np. x = a
            _syncGraphSliders([].concat(fnCommands, vertLines));

            graphScene = {
                type: 'graph',
                proportional: hasProportional,   // okrąg/wielokąt/trójkąt/FOV — wymaga równej skali osi
                geos: geosToRender,
                divisions: divisionsToRender.map(function(item) {
                    return {
                        points: item.points,
                        color: item.color,
                        si: item.si,
                        labelPrefix: (item.geo.division && item.geo.division.label) || 'P'
                    };
                }),
                functions: fnCommands,
                verticals: vertLines,
                legend: (rawSeries.length > 1)
                    ? rawSeries.map(function(s, si) { return { text: s, color: colors[si % colors.length], si: si }; })
                    : null
            };

            bounds = getGraphBounds();
            setGraphHome(bounds);
            graphScene.bodyText = resultLines.join('\n\n') || ('Rysuję: ' + stripFunctionPrefix(command));
            renderGraphScene(graphScene, bounds);
            setGraphResultText(graphScene, bounds);
            recordRecentCommand(command);

        } catch (err) {
            _setGraphViewToolsEnabled(true);
            _syncGraphSliders([]);
            _graphTrace = null;
            _syncGraphTracePill();
            graphScene = { type: 'empty' };
            drawGraphBase(bounds);
            setCommandError(err.message || 'Nieprawidłowa komenda.');
            graphResult.textContent = 'Przykłady poprawnego zapisu:\n' +
                '  f(x)=sin(x)\n' +
                '  x^2 + y^2 = 25\n' +
                '  (2*cos(t); sin(t))\n' +
                '  r = 1 + cos(θ)\n' +
                '  a*sin(b*x + c)\n' +
                '  y <= x^2 - 1\n' +
                '  prostokąt=400x300\n' +
                '  x=120/4 ,, m=10/10 ,, @edges';
        }
    }

    // [PL] Po „Uruchom" przewiń płynnie do karty wizualizacji (QoL — od razu widać efekt).
    function scrollToGraph() {
        var card = (graphCanvas && graphCanvas.closest) ? graphCanvas.closest('.card') : null;
        var target = card || document.getElementById('graphContainer') || graphCanvas;
        if (target && target.scrollIntoView) target.scrollIntoView({ behavior: _smoothOrAuto(), block: 'start' });
    }
    graphDrawBtn.addEventListener('click', function() {
        updateGraph();
        // poczekaj na układ po narysowaniu, potem przewiń
        requestAnimationFrame(scrollToGraph);
    });
    graphCommand.addEventListener('keydown', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            // Jeśli lista podpowiedzi jest otwarta i wybrano pozycję strzałkami, wstawi ją autocomplete.
            var ac = document.getElementById('graphCommandAC');
            if (ac && ac.classList.contains('open')) {
                if (ac.querySelector('.autocomplete-item.active')) return;
                ac.classList.remove('open');
            }
            e.preventDefault(); // textarea: nie wstawiaj nowej linii, tylko uruchom
            updateGraph();
        }
    });
    [graphXMin, graphXMax, graphYMin, graphYMax, graphXStep, graphYStep].forEach(function(input) {
        if (input) input.addEventListener('input', function() {
            // [EN] Ręczna zmiana zakresu — porzuć cache dokładnych granic i wyłącz auto-fit
            _graphExactBounds = null;
            _graphBoundText = null;
            _graphBoundsAutoFromGeo = false;
            skipBoundsFit = true;
            try { updateGraph(); } finally { skipBoundsFit = false; }
        });
    });
    document.addEventListener('click', function(e) {
        var targetEl = /** @type {Element | null} */ (e.target);
        var chip = targetEl && targetEl.closest('.example-chip');
        if (!chip) return;
        var command = chip.getAttribute('data-command') || '';
        graphCommand.value = command;
        if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(command);
        updateGraph();
    });

    /* ============================================================
       [EN] Canvas Zoom & Pan — shared utilities + Komenda canvas
       ============================================================ */
    /* ============================================================
       Zoom & Pan — Komenda canvas (viewport świata)
       Zoom/pan zmieniają widoczny zakres (pola „Zakres widoku") i
       przerysowują scenę wektorowo — bez transformacji CSS bitmapy.
    ============================================================ */
    var graphContainer    = $('#graphContainer');
    var graphCanvasWrapper = $('#graphCanvasWrapper');
    var graphZoomInBtn    = $('#graphZoomInBtn');
    var graphZoomOutBtn   = $('#graphZoomOutBtn');
    var graphZoomResetBtn = $('#graphZoomResetBtn');
    var graphZoomLabel    = $('#graphZoomLabel');
    var graphFsBtn        = $('#graphFsBtn');
    var graphFsExitBtn    = $('#graphFsExitBtn');
    var isGraphFsMode     = false;

    // Limity rozpiętości zakresu — ochrona przed zoomem w nieskończoność i błędami float.
    var GRAPH_MIN_SPAN = 1e-6, GRAPH_MAX_SPAN = 1e9;
    // Czułość zoomu (im bliżej 1, tym łagodniej). Kółko/trackpad: krok na „ząbek".
    // Pinch: tłumienie surowego stosunku odległości palców (0..1, mniej = wolniej).
    var GRAPH_WHEEL_STEP = 1.06;
    var GRAPH_PINCH_SENS = 0.45;

    function graphCanvasSize() {
        var r = graphCanvas.getBoundingClientRect();
        return {
            w: Math.round(r.width)  || graphCanvas._logicalW || GRAPH_LOGICAL_W,
            h: Math.round(r.height) || graphCanvas._logicalH || GRAPH_LOGICAL_H
        };
    }
    // Piksel ekranu (logiczny, w canvasie) → współrzędne świata.
    function graphScreenToWorld(sx, sy) {
        var b = getGraphBounds(), s = graphCanvasSize(), pad = GRAPH_PAD;
        var iw = Math.max(1, s.w - pad * 2), ih = Math.max(1, s.h - pad * 2);
        return {
            x: b.xMin + ((sx - pad) / iw) * (b.xMax - b.xMin),
            y: b.yMin + (((s.h - pad) - sy) / ih) * (b.yMax - b.yMin)
        };
    }
    function setGraphBounds(b) {
        var sx = Math.abs(b.xMax - b.xMin), sy = Math.abs(b.yMax - b.yMin);
        var txMin = _formatBoundInput(b.xMin, sx);
        var txMax = _formatBoundInput(b.xMax, sx);
        var tyMin = _formatBoundInput(b.yMin, sy);
        var tyMax = _formatBoundInput(b.yMax, sy);
        graphXMin.value = txMin;
        graphXMax.value = txMax;
        graphYMin.value = tyMin;
        graphYMax.value = tyMax;
        _graphExactBounds = { xMin: b.xMin, xMax: b.xMax, yMin: b.yMin, yMax: b.yMax };
        _graphBoundText = { xMin: txMin, xMax: txMax, yMin: tyMin, yMax: tyMax };
    }
    function graphSpanOk(b) {
        var sx = b.xMax - b.xMin, sy = b.yMax - b.yMin;
        return sx > GRAPH_MIN_SPAN && sx < GRAPH_MAX_SPAN && sy > GRAPH_MIN_SPAN && sy < GRAPH_MAX_SPAN;
    }

    function redrawGraphView() {
        if (typeof STATE !== 'undefined' && STATE.activeTab && STATE.activeTab !== 'komenda') return;
        var b = getGraphBounds();
        // Bariera bezpieczeństwa: błąd w rysowaniu sceny (np. nietypowe dane) NIE może
        // wywalić interakcji ani zamrozić strony — w razie czego rysujemy samą bazę.
        try {
            renderGraphScene(graphScene, b);
            if (graphScene && graphScene.type === 'graph') setGraphResultText(graphScene, b);
        } catch (e) {
            if (window.console && console.warn) console.warn('[graph] render error:', e);
            try { drawGraphBase(b); } catch (_) {}
        }
    }

    // [EN] Koalescencja renderu do jednej klatki (requestAnimationFrame). Zoom/pan/pinch
    // potrafią wystrzelić dziesiątki zdarzeń na sekundę — bez tego każde robiłoby pełny
    // redraw i ciężka scena by lagowała. Tu wiele zmian w jednej klatce = jeden render
    // (na najświeższym zakresie). Fallback na setTimeout, gdy brak rAF.
    var _graphRedrawPending = false;
    var _graphRAF = (typeof window !== 'undefined' && window.requestAnimationFrame)
        ? window.requestAnimationFrame.bind(window)
        : function(cb) { return setTimeout(cb, 16); };
    function scheduleGraphRedraw() {
        if (_graphRedrawPending) return;
        _graphRedrawPending = true;
        _graphRAF(function() {
            _graphRedrawPending = false;
            redrawGraphView();
        });
    }

    var GraphView = {
        // factor > 1 = przybliż (mniejszy zakres) wokół punktu ekranu (sx, sy w px logicznych canvasa).
        zoomAt: function(sx, sy, factor) {
            if (graphScene && graphScene.type === 'engineering') return;
            if (!isFinite(factor) || factor <= 0) return;
            var b = getGraphBounds(), wpt = graphScreenToWorld(sx, sy);
            var nb = {
                xMin: wpt.x - (wpt.x - b.xMin) / factor,
                xMax: wpt.x + (b.xMax - wpt.x) / factor,
                yMin: wpt.y - (wpt.y - b.yMin) / factor,
                yMax: wpt.y + (b.yMax - wpt.y) / factor
            };
            if (!graphSpanOk(nb)) return;
            setGraphBounds(nb);
            scheduleGraphRedraw();
        },
        // Przesuń widok o (dxPx, dyPx) w pikselach ekranu — treść podąża za kursorem/palcem.
        panByScreen: function(dxPx, dyPx) {
            if (graphScene && graphScene.type === 'engineering') return;
            if (!isFinite(dxPx) || !isFinite(dyPx)) return;
            var b = getGraphBounds(), s = graphCanvasSize(), pad = GRAPH_PAD;
            var wx = (b.xMax - b.xMin) / Math.max(1, s.w - pad * 2);
            var wy = (b.yMax - b.yMin) / Math.max(1, s.h - pad * 2);
            var dX = -dxPx * wx, dY = dyPx * wy;
            var x1 = b.xMin + dX, x2 = b.xMax + dX, y1 = b.yMin + dY, y2 = b.yMax + dY;
            if (x1 < -GRAPH_AXIS_LIMIT) { x2 += -GRAPH_AXIS_LIMIT - x1; x1 = -GRAPH_AXIS_LIMIT; }
            if (x2 > GRAPH_AXIS_LIMIT) { x1 -= x2 - GRAPH_AXIS_LIMIT; x2 = GRAPH_AXIS_LIMIT; }
            if (y1 < -GRAPH_AXIS_LIMIT) { y2 += -GRAPH_AXIS_LIMIT - y1; y1 = -GRAPH_AXIS_LIMIT; }
            if (y2 > GRAPH_AXIS_LIMIT) { y1 -= y2 - GRAPH_AXIS_LIMIT; y2 = GRAPH_AXIS_LIMIT; }
            setGraphBounds({ xMin: x1, xMax: x2, yMin: y1, yMax: y2 });
            scheduleGraphRedraw();
        }
    };
    // Stub zgodności (dawniej skalował bitmapę przez CSS — teraz viewport renderuje świat).
    function applyGraphTransform() {}

    function graphCanvasCenter() { var s = graphCanvasSize(); return { x: s.w / 2, y: s.h / 2 }; }
    if (graphZoomInBtn)  graphZoomInBtn.addEventListener('click',  function() { var c = graphCanvasCenter(); GraphView.zoomAt(c.x, c.y, 1.25); });
    if (graphZoomOutBtn) graphZoomOutBtn.addEventListener('click', function() { var c = graphCanvasCenter(); GraphView.zoomAt(c.x, c.y, 1 / 1.25); });
    if (graphZoomResetBtn) graphZoomResetBtn.addEventListener('click', function() {
        if (graphScene && graphScene.type === 'engineering') return;
        if (graphHome) {
            var cur = getGraphBounds();
            var atHome = Math.abs(cur.xMin - graphHome.xMin) < 1e-9 && Math.abs(cur.xMax - graphHome.xMax) < 1e-9 &&
                Math.abs(cur.yMin - graphHome.yMin) < 1e-9 && Math.abs(cur.yMax - graphHome.yMax) < 1e-9;
            if (atHome && graphScene && graphScene.type === 'graph' && !graphScene.geos.length && !graphScene.divisions.length && (graphScene.functions.length || (graphScene.verticals && graphScene.verticals.length))) {
                setGraphBounds(GRAPH_DEFAULT_BOUNDS);
                setGraphHome(getGraphBounds());
                _graphBoundsAutoFromGeo = false;
            } else {
                setGraphBounds(graphHome);
            }
            redrawGraphView();
        } else {
            updateGraph();
        }
    });

    // Pasek narzędzi: siatka wł/wył + siatka π + eksport
    var graphGridBtn   = $('#graphGridBtn');
    var graphExportBtn = $('#graphExportBtn');
    if (graphGridBtn) graphGridBtn.addEventListener('click', function() {
        if (graphScene && graphScene.type === 'engineering') return;
        graphShowGrid = !graphShowGrid;
        graphGridBtn.setAttribute('aria-pressed', graphShowGrid ? 'true' : 'false');
        graphGridBtn.classList.toggle('zoom-btn-off', !graphShowGrid);
        redrawGraphView();
    });
    if (graphPiBtn) graphPiBtn.addEventListener('click', function() {
        if (graphScene && graphScene.type === 'engineering') return;
        graphPiGrid = !graphPiGrid;
        if (graphPiGrid && graphXStep && graphXStep.value.trim()) {
            graphXStep.value = '';
            if (typeof showToast === 'function') showToast('Przełączono krok X na wielokrotności π', '');
        }
        graphPiBtn.setAttribute('aria-pressed', graphPiGrid ? 'true' : 'false');
        graphPiBtn.classList.toggle('is-active', graphPiGrid);
        redrawGraphView();
    });
    function exportGraphPNG() {
        try {
            var doDownload = function(url) {
                var a = document.createElement('a');
                a.href = url;
                a.download = 'wizualizacja-' + new Date().toISOString().slice(0, 10) + '.png';
                document.body.appendChild(a); a.click(); document.body.removeChild(a);
                if (typeof showToast === 'function') showToast('Zapisano PNG', 'success');
            };
            if (graphCanvas.toBlob) {
                graphCanvas.toBlob(function(blob) {
                    if (!blob) {
                        if (typeof showToast === 'function') showToast('Nie udało się zapisać PNG', 'error');
                        return;
                    }
                    var url = URL.createObjectURL(blob);
                    doDownload(url);
                    setTimeout(function() { URL.revokeObjectURL(url); }, 4000);
                }, 'image/png');
            } else {
                doDownload(graphCanvas.toDataURL('image/png'));
            }
        } catch (e) {
            if (typeof showToast === 'function') showToast('Nie udało się zapisać PNG', 'error');
        }
    }
    function _svgExportSupported() {
        if (!graphScene || graphScene.type !== 'graph') return false;
        var hasGeos = (graphScene.geos && graphScene.geos.some(function(g) { return !graphHiddenSeries[g.si]; })) ||
            (graphScene.divisions && graphScene.divisions.some(function(d) { return !graphHiddenSeries[d.si]; }));
        var hasCurves = (_graphLastCompiled && _graphLastCompiled.length > 0) ||
            (graphScene.verticals && graphScene.verticals.some(function(v) { return !graphHiddenSeries[v.si]; }));
        return !!hasCurves && !hasGeos;
    }
    function exportGraphSVG() {
        var GE = window.MATM0_GRAPH_ENGINE;
        if (!GE || typeof GE.renderSceneToSVG !== 'function') return;
        if (!_svgExportSupported()) {
            if (typeof showToast === 'function') showToast('SVG obsługuje tylko wykresy funkcji i proste — użyj PNG.', '');
            return;
        }
        try {
            var b = getGraphBounds();
            var verticals = (graphScene.verticals || []).filter(function(v) { return !graphHiddenSeries[v.si]; })
                .map(function(v) { return v.curX != null ? Object.assign({}, v, { x: v.curX }) : v; });
            var svgScene = { type: 'graph', functions: _graphLastCompiled, verticals: verticals, specialPoints: _graphSpecialPoints };
            var svgStr = GE.renderSceneToSVG(svgScene, b, GRAPH_THEME_COLORS, {
                w: GRAPH_LOGICAL_W, h: GRAPH_LOGICAL_H, pad: GRAPH_PAD, showGrid: graphShowGrid, piGrid: graphPiGrid,
                formatTick: function(v) { return formatNum(v); }
            });
            var blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = 'wizualizacja-' + new Date().toISOString().slice(0, 10) + '.svg';
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            setTimeout(function() { URL.revokeObjectURL(url); }, 4000);
            if (typeof showToast === 'function') showToast('Zapisano SVG', 'success');
        } catch (e) {
            if (typeof showToast === 'function') showToast('Nie udało się zapisać SVG', 'error');
        }
    }
    function copyGraphImage() {
        if (!graphCanvas.toBlob || !navigator.clipboard || typeof ClipboardItem !== 'function') return;
        graphCanvas.toBlob(function(blob) {
            if (!blob) {
                if (typeof showToast === 'function') showToast('Nie udało się skopiować obrazu', 'error');
                return;
            }
            navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function() {
                if (typeof showToast === 'function') showToast('Skopiowano wykres PNG', 'success');
            }).catch(function() {
                if (typeof showToast === 'function') showToast('Brak dostępu do schowka obrazów', 'error');
            });
        }, 'image/png');
    }
    function shareGraphImage() {
        if (typeof navigator.share !== 'function' || !graphCanvas.toBlob) { exportGraphPNG(); return; }
        graphCanvas.toBlob(function(blob) {
            if (!blob) {
                if (typeof showToast === 'function') showToast('Nie udało się przygotować obrazu', 'error');
                return;
            }
            var file = new File([blob], 'wykres.png', { type: 'image/png' });
            if (navigator.canShare && !navigator.canShare({ files: [file] })) { exportGraphPNG(); return; }
            navigator.share({ files: [file], title: 'Wykres' }).catch(function(err) {
                if (!err || err.name !== 'AbortError') exportGraphPNG();
            });
        }, 'image/png');
    }
    function _hideGraphExportMenu() {
        if (_graphExportMenu) _graphExportMenu.hidden = true;
        if (graphExportBtn) graphExportBtn.setAttribute('aria-expanded', 'false');
    }
    function _toggleGraphExportMenu(anchor) {
        if (!_graphExportMenu) {
            _graphExportMenu = document.createElement('div');
            _graphExportMenu.className = 'np-ctx-menu graph-export-menu';
            _graphExportMenu.setAttribute('role', 'menu');
            _graphExportMenu.setAttribute('aria-label', 'Eksport wykresu');
            _graphExportMenu.hidden = true;
            document.body.appendChild(_graphExportMenu);
            document.addEventListener('pointerdown', function(ev) {
                if (_graphExportMenu && !_graphExportMenu.hidden && !_graphExportMenu.contains(ev.target) && ev.target !== anchor) _hideGraphExportMenu();
            });
            document.addEventListener('keydown', function(ev) {
                if (ev.key === 'Escape' && _graphExportMenu && !_graphExportMenu.hidden) _hideGraphExportMenu();
            });
        }
        if (!_graphExportMenu.hidden) { _hideGraphExportMenu(); return; }
        var svgOk = _svgExportSupported();
        var items = [
            { label: 'Pobierz PNG', fn: exportGraphPNG },
            { label: svgOk ? 'Pobierz SVG' : 'Pobierz SVG (tylko wykresy)', fn: exportGraphSVG, disabled: !svgOk },
        ];
        if (navigator.clipboard && typeof ClipboardItem === 'function') items.push({ label: 'Kopiuj obraz', fn: copyGraphImage });
        if (typeof navigator.share === 'function') items.push({ label: 'Udostępnij…', fn: shareGraphImage });
        _graphExportMenu.replaceChildren();
        items.forEach(function(it) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'np-ctx-btn';
            btn.setAttribute('role', 'menuitem');
            btn.textContent = it.label;
            if (it.disabled) {
                btn.disabled = true;
                btn.title = 'Eksport SVG działa dla wykresów funkcji; dla figur 2D i belek użyj PNG.';
            } else {
                btn.addEventListener('click', function() { _hideGraphExportMenu(); it.fn(); });
            }
            _graphExportMenu.appendChild(btn);
        });
        _graphExportMenu.hidden = false;
        anchor.setAttribute('aria-expanded', 'true');
        _graphExportMenu.style.left = '0'; _graphExportMenu.style.top = '0';
        var ar = anchor.getBoundingClientRect(), mr = _graphExportMenu.getBoundingClientRect();
        var left = Math.max(8, Math.min(ar.right - mr.width, window.innerWidth - mr.width - 8));
        var top = Math.min(ar.bottom + 6, window.innerHeight - mr.height - 8);
        _graphExportMenu.style.setProperty('--pop-origin', Math.round(ar.right - left - 12) + 'px 0px');
        _graphExportMenu.style.left = Math.round(left) + 'px';
        _graphExportMenu.style.top = Math.round(top) + 'px';
    }
    if (graphExportBtn) graphExportBtn.addEventListener('click', function() { _toggleGraphExportMenu(graphExportBtn); });

    /* Pełny ekran */
    var _graphNativeFs = false;
    var _graphFsSavedScroll = 0;
    function enterGraphFs() {
        if (!graphContainer) return;
        var panelsEl = document.getElementById('mainContent');
        _graphFsSavedScroll = panelsEl ? panelsEl.scrollTop : 0;
        document.body.classList.add('graph-fs-open');
        graphContainer.classList.add('fs-mode');
        isGraphFsMode = true;
        if (graphFsBtn) graphFsBtn.style.display = 'none';
        if (graphContainer.requestFullscreen) graphContainer.requestFullscreen().catch(function(){});
        if (screen.orientation && typeof screen.orientation.lock === 'function') {
            screen.orientation.lock('landscape').catch(function() {});
        }
        setTimeout(function() { handleCanvasResize(); }, 80);
        showToast('⛶ Pełny ekran — naciśnij ✕ żeby wyjść', '');
    }
    function exitGraphFs() {
        if (!graphContainer) return;
        document.body.classList.remove('graph-fs-open');
        graphContainer.classList.remove('fs-mode');
        isGraphFsMode = false;
        _graphNativeFs = false;
        var panelsEl = document.getElementById('mainContent');
        if (panelsEl && _graphFsSavedScroll > 0) panelsEl.scrollTop = _graphFsSavedScroll;
        if (graphFsBtn) graphFsBtn.style.display = '';
        if (document.fullscreenElement) document.exitFullscreen().catch(function(){});
        if (screen.orientation && typeof screen.orientation.unlock === 'function') {
            screen.orientation.unlock();
        }
        setTimeout(function() { handleCanvasResize(); }, 80);
    }
    document.addEventListener('fullscreenchange', function() {
        if (document.fullscreenElement === graphContainer) _graphNativeFs = true;
        else if (_graphNativeFs && isGraphFsMode) exitGraphFs();
    });
    if (graphFsBtn)     graphFsBtn.addEventListener('click',     enterGraphFs);
    if (graphFsExitBtn) graphFsExitBtn.addEventListener('click', exitGraphFs);
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && isGraphFsMode) exitGraphFs();
    });

    // [EN] Kliknięcie (bez przeciągania) w etykietę → przypnij/odepnij ją: rysuje
    // linię łączącą opis z obiektem, którego dotyczy (leader line jak w CAD). Klik w
    // puste miejsce odpina wszystko. Hit-test po `graphRenderedLabels` ostatniej klatki.
    function _graphClientToLogical(clientX, clientY) {
        var r = graphCanvas.getBoundingClientRect(), sz = graphCanvasSize();
        return {
            sx: (clientX - r.left) * (sz.w / Math.max(1, r.width)),
            sy: (clientY - r.top) * (sz.h / Math.max(1, r.height)),
            sz: sz
        };
    }
    function handleGraphTap(clientX, clientY, isTouch) {
        var lp = _graphClientToLogical(clientX, clientY);
        var x = lp.sx, y = lp.sy;
        for (var i = graphRenderedLabels.length - 1; i >= 0; i--) {
            var L = graphRenderedLabels[i];
            if (x >= L.x1 - 4 && x <= L.x2 + 4 && y >= L.y1 - 3 && y <= L.y2 + 3) {
                graphPinnedLabels[L.key] = !graphPinnedLabels[L.key];
                redrawGraphView();
                return;
            }
        }
        if (Object.keys(graphPinnedLabels).length) { graphPinnedLabels = {}; redrawGraphView(); return; }
        var GE = window.MATM0_GRAPH_ENGINE;
        if (GE && graphScene && graphScene.type === 'graph' && _graphLastCompiled.length) {
            var hit = GE.probeGraphAt(lp.sx, lp.sy, _graphLastCompiled, _graphSpecialPoints, getGraphBounds(), lp.sz.w, lp.sz.h, GRAPH_PAD, isTouch ? 28 : 22);
            if (hit) {
                var nearPinned = _graphTrace && _graphTrace.pinned && (
                    (Math.abs(_graphTrace.x - hit.x) < 1e-6 && Math.abs(_graphTrace.y - hit.y) < 1e-6) ||
                    (!_graphTrace.special && Math.hypot((_graphTrace.sx || 0) - hit.sx, (_graphTrace.sy || 0) - hit.sy) <= 16)
                );
                if (nearPinned) {
                    _graphTrace = null;
                } else {
                    _graphTrace = Object.assign({ pinned: true }, hit);
                }
                redrawGraphView();
                return;
            }
        }
        if (_graphTrace) { _graphTrace = null; redrawGraphView(); }
    }

    /* Pan — mysz (1:1 ze światem, bez tłumienia) + podgląd krzywej (trace) */
    var isGraphDragging = false;
    var gDragLastX = 0, gDragLastY = 0;
    var gDownX = 0, gDownY = 0;   // pozycja wciśnięcia — do odróżnienia kliknięcia od przeciągnięcia

    if (graphContainer) {
        graphContainer.addEventListener('mousedown', function(e) {
            if (e.button !== 0 || (graphScene && graphScene.type === 'engineering')) return;
            isGraphDragging = true;
            graphContainer.classList.add('dragging');
            gDragLastX = e.clientX; gDragLastY = e.clientY;
            gDownX = e.clientX; gDownY = e.clientY;
            e.preventDefault();
        });
        graphContainer.addEventListener('mousemove', function(e) {
            if (isGraphDragging || (graphScene && graphScene.type !== 'graph') || !_graphLastCompiled.length) return;
            if (_graphTrace && _graphTrace.pinned) return;
            var GE = window.MATM0_GRAPH_ENGINE;
            if (!GE) return;
            var lp = _graphClientToLogical(e.clientX, e.clientY);
            var hit = GE.probeGraphAt(lp.sx, lp.sy, _graphLastCompiled, _graphSpecialPoints, getGraphBounds(), lp.sz.w, lp.sz.h, GRAPH_PAD, 22);
            if (hit) {
                if (!_graphTrace || Math.abs(_graphTrace.sx - hit.sx) > 0.5 || Math.abs(_graphTrace.sy - hit.sy) > 0.5) {
                    _graphTrace = Object.assign({ pinned: false }, hit);
                    scheduleGraphRedraw();
                }
            } else if (_graphTrace && !_graphTrace.pinned) {
                _graphTrace = null;
                scheduleGraphRedraw();
            }
        });
        graphContainer.addEventListener('mouseleave', function() {
            if (_graphTrace && !_graphTrace.pinned) { _graphTrace = null; scheduleGraphRedraw(); }
        });
    }
    window.addEventListener('mousemove', function(e) {
        if (!isGraphDragging) return;
        GraphView.panByScreen(e.clientX - gDragLastX, e.clientY - gDragLastY);
        gDragLastX = e.clientX; gDragLastY = e.clientY;
    });
    window.addEventListener('mouseup', function(e) {
        if (!isGraphDragging) return;
        isGraphDragging = false;
        if (graphContainer) graphContainer.classList.remove('dragging');
        // Ledwie ruszony kursor = kliknięcie, nie przeciągnięcie.
        if (Math.abs(e.clientX - gDownX) < 5 && Math.abs(e.clientY - gDownY) < 5) handleGraphTap(e.clientX, e.clientY, false);
    });

    /* Pan + pinch — dotyk (zoom do środka palców, jednoczesny przesuw) + trace po krótkim przytrzymaniu */
    var gPinchLastDist = 0, gPinchLastMidX = 0, gPinchLastMidY = 0;
    var gWasPinch = false;   // czy gest był szczypaniem (wtedy touchend nie jest tapnięciem)
    var gTraceMode = false, gTraceTimer = 0;
    function _cancelGraphTraceTimer() { if (gTraceTimer) { clearTimeout(gTraceTimer); gTraceTimer = 0; } }

    // [EN] Martwe pasy na krawędziach canvasu (telefon): dotyk zaczęty przy brzegu
    // przewija STRONĘ (do tekstu pod wykresem) zamiast panować wykresem. Robimy to
    // ręcznie (scroll najbliższego scrollowalnego rodzica lub okna), bo touch-action:none
    // na kontenerze blokuje natywne przewijanie nad canvasem.
    var GRAPH_EDGE_BAND = 26;
    var gEdgeScroll = false, gEdgeScroller = null;
    function graphTouchInEdge(clientX, clientY) {
        var r = graphCanvas.getBoundingClientRect();
        var m = GRAPH_EDGE_BAND;
        return clientX < r.left + m || clientX > r.right - m || clientY < r.top + m || clientY > r.bottom - m;
    }
    function graphScrollParent() {
        var node = graphContainer ? graphContainer.parentElement : null;
        while (node && node !== document.body && node !== document.documentElement) {
            var s = getComputedStyle(node);
            if (/(auto|scroll)/.test(s.overflowY) && node.scrollHeight > node.clientHeight + 1) return node;
            node = node.parentElement;
        }
        return null;   // null → przewijamy oknem
    }

    if (graphContainer) {
        graphContainer.addEventListener('touchstart', function(e) {
            if (graphScene && graphScene.type === 'engineering') return;
            if (e.touches.length === 1) {
                if (e.target.closest('.fs-exit-btn')) return;
                isGraphDragging = true;
                gWasPinch = false;
                // Start przy krawędzi → ten gest przewija stronę, nie panuje wykresem.
                gEdgeScroll = !isGraphFsMode && graphTouchInEdge(e.touches[0].clientX, e.touches[0].clientY);
                gEdgeScroller = gEdgeScroll ? graphScrollParent() : null;
                graphContainer.classList.add('dragging');
                gDragLastX = e.touches[0].clientX; gDragLastY = e.touches[0].clientY;
                gDownX = e.touches[0].clientX; gDownY = e.touches[0].clientY;
                gTraceMode = false; _cancelGraphTraceTimer();
                if (!gEdgeScroll && graphScene && graphScene.type === 'graph' && _graphLastCompiled.length && window.MATM0_GRAPH_ENGINE) {
                    gTraceTimer = setTimeout(function() {
                        gTraceTimer = 0;
                        if (!isGraphDragging || gWasPinch || gEdgeScroll) return;
                        var lp = _graphClientToLogical(gDragLastX, gDragLastY);
                        var hit = window.MATM0_GRAPH_ENGINE.probeGraphAt(lp.sx, lp.sy, _graphLastCompiled, _graphSpecialPoints, getGraphBounds(), lp.sz.w, lp.sz.h, GRAPH_PAD, 32);
                        if (hit) {
                            gTraceMode = true;
                            isGraphDragging = false;
                            graphContainer.classList.remove('dragging');
                            _graphTrace = Object.assign({ pinned: false }, hit);
                            hapticTap(8);
                            scheduleGraphRedraw();
                        }
                    }, 260);
                }
                e.preventDefault();
            } else if (e.touches.length === 2) {
                _cancelGraphTraceTimer();
                gTraceMode = false;
                if (_graphTrace && !_graphTrace.pinned) { _graphTrace = null; scheduleGraphRedraw(); }
                gEdgeScroll = false;
                isGraphDragging = false;
                gWasPinch = true;
                graphContainer.classList.remove('dragging');
                var dx = e.touches[1].clientX - e.touches[0].clientX;
                var dy = e.touches[1].clientY - e.touches[0].clientY;
                gPinchLastDist = Math.sqrt(dx*dx + dy*dy);
                gPinchLastMidX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
                gPinchLastMidY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
                e.preventDefault();
            }
        }, { passive: false });

        graphContainer.addEventListener('touchmove', function(e) {
            if (e.touches.length === 1 && gTraceMode) {
                var lpT = _graphClientToLogical(e.touches[0].clientX, e.touches[0].clientY);
                var GE = window.MATM0_GRAPH_ENGINE;
                var hitT = GE ? GE.probeGraphAt(lpT.sx, lpT.sy, _graphLastCompiled, _graphSpecialPoints, getGraphBounds(), lpT.sz.w, lpT.sz.h, GRAPH_PAD, 40) : null;
                if (hitT) { _graphTrace = Object.assign({ pinned: false }, hitT); scheduleGraphRedraw(); }
                else if (_graphTrace && !_graphTrace.pinned) { _graphTrace = null; scheduleGraphRedraw(); }
                e.preventDefault();
                return;
            }
            if (e.touches.length === 1 && isGraphDragging) {
                if (Math.abs(e.touches[0].clientX - gDownX) >= 6 || Math.abs(e.touches[0].clientY - gDownY) >= 6) _cancelGraphTraceTimer();
                if (gEdgeScroll) {
                    // Pas krawędziowy → przewiń stronę (treść podąża za palcem).
                    var dyS = e.touches[0].clientY - gDragLastY;
                    if (gEdgeScroller) gEdgeScroller.scrollTop -= dyS; else window.scrollBy(0, -dyS);
                    gDragLastX = e.touches[0].clientX; gDragLastY = e.touches[0].clientY;
                    e.preventDefault();
                    return;
                }
                GraphView.panByScreen(e.touches[0].clientX - gDragLastX, e.touches[0].clientY - gDragLastY);
                gDragLastX = e.touches[0].clientX; gDragLastY = e.touches[0].clientY;
                e.preventDefault();
            } else if (e.touches.length === 2) {
                var dx = e.touches[1].clientX - e.touches[0].clientX;
                var dy = e.touches[1].clientY - e.touches[0].clientY;
                var dist = Math.sqrt(dx*dx + dy*dy);
                var midClientX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
                var midClientY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
                var r = graphCanvas.getBoundingClientRect();
                if (gPinchLastDist > 0 && dist > 0) {
                    // Tłumienie: surowy stosunek odległości palców → łagodniejszy współczynnik.
                    var ratio = dist / gPinchLastDist;
                    var factor = 1 + (ratio - 1) * GRAPH_PINCH_SENS;
                    GraphView.zoomAt(midClientX - r.left, midClientY - r.top, factor);
                }
                GraphView.panByScreen(midClientX - gPinchLastMidX, midClientY - gPinchLastMidY);
                gPinchLastDist = dist; gPinchLastMidX = midClientX; gPinchLastMidY = midClientY;
                e.preventDefault();
            }
        }, { passive: false });

        graphContainer.addEventListener('touchend', function(e) {
            if (e.target && e.target.closest && e.target.closest('.fs-exit-btn')) return;
            _cancelGraphTraceTimer();
            if (e.touches.length === 0) {
                if (gTraceMode) {
                    gTraceMode = false;
                    if (_graphTrace) { _graphTrace.pinned = true; redrawGraphView(); }
                    return;
                }
                isGraphDragging = false;
                graphContainer.classList.remove('dragging');
                gPinchLastDist = 0;
                // Tapnięcie (pojedynczy palec, bez przesunięcia, nie pinch) → klik w etykietę lub punkt trace.
                var ct = e.changedTouches && e.changedTouches[0];
                if (ct && !gWasPinch && Math.abs(ct.clientX - gDownX) < 6 && Math.abs(ct.clientY - gDownY) < 6) {
                    handleGraphTap(ct.clientX, ct.clientY, true);
                }
                gEdgeScroll = false;
            } else if (e.touches.length === 1) {
                // Z pinch wracamy do przesuwu jednym palcem.
                isGraphDragging = true;
                gEdgeScroll = false;
                gDragLastX = e.touches[0].clientX; gDragLastY = e.touches[0].clientY;
                gPinchLastDist = 0;
            }
        });
        graphContainer.addEventListener('touchcancel', function() {
            _cancelGraphTraceTimer();
            gTraceMode = false;
            isGraphDragging = false;
            gEdgeScroll = false;
            gPinchLastDist = 0;
            graphContainer.classList.remove('dragging');
        });

        /* Scroll kółkiem na desktopie — zoom do kursora */
        graphContainer.addEventListener('wheel', function(e) {
            if (graphScene && graphScene.type === 'engineering') return;
            e.preventDefault();
            var r = graphCanvas.getBoundingClientRect();
            var factor = e.deltaY < 0 ? GRAPH_WHEEL_STEP : 1 / GRAPH_WHEEL_STEP;
            GraphView.zoomAt(e.clientX - r.left, e.clientY - r.top, factor);
        }, { passive: false });
    }

    /* ============================================================
       [EN] Handle canvas resize
       ============================================================ */
    function handleCanvasResize() {
        if (STATE.activeTab !== 'komenda') return;
        // Sceny proporcjonalne (okrąg/FOV/wielokąt/trójkąt) muszą przeliczyć równą skalę
        // osi pod nowy rozmiar canvasa bez kasowania ukrytych serii i przypiętych etykiet.
        if (graphScene && graphScene.proportional) { equalizeGraphAspect(); redrawGraphView(); return; }
        if (graphScene && graphScene.type !== 'empty') redrawGraphView();
        else updateGraph();
    }

    window.addEventListener('resize', function() {
        clearTimeout(window._resizeTimer);
        window._resizeTimer = setTimeout(handleCanvasResize, 200);
    });

        function mountFsExitBtn() {
            var graphFsExitEl = $("#graphFsExitBtn");
            if (graphFsExitEl && graphContainer) graphContainer.appendChild(graphFsExitEl);
        }

        function redrawOnThemeChange() {
            if (graphScene && graphScene.type !== "empty") redrawGraphView();
            else updateGraph();
        }

        function exitFsIfActive() {
            if (isGraphFsMode) exitGraphFs();
        }

        return {
            refreshThemeColors: refreshGraphThemeColors,
            redrawOnThemeChange: redrawOnThemeChange,
            redrawView: redrawGraphView,
            updateGraph: updateGraph,
            updateCmdBadge: updateGraphCmdBadge,
            parseGraphNumber: parseGraphNumber,
            resolveCommandConstants: resolveCommandConstants,
            looksLikeCommand: looksLikeCommand,
            parseCommandSeries: parseCommandSeries,
            stopParamAnim: _stopGraphParamAnim,
            exitFs: exitGraphFs,
            exitFsIfActive: exitFsIfActive,
            mountFsExitBtn: mountFsExitBtn,
            splitCmdParts: _splitCmdParts,
            splitCmdRanges: _splitCmdRanges,
        };
    }

    /** @type {any} */ (window).MATM0_GRAPH_UI = { create: create };
})();
