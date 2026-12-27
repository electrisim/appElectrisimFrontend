/**
 * Electrisim navigator map.
 *
 * A mini map in the bottom-right corner of the diagram. It shows the whole network with the
 * part that is on screen framed, so users keep their bearings in big models.
 *  - Buses are bars coloured by voltage level (legend under the map; higher voltage = wider
 *    bar, so a level never depends on colour alone), lines take the colour of the buses they
 *    connect, transformers are dark dots, other equipment grey dots.
 *  - Drag the frame, or click / drag anywhere on the map, to move the view there. The mouse
 *    wheel zooms, a double click zooms to 100 % at that spot. With the map focused: arrow keys
 *    pan, + / - zoom, 0 fits the whole network.
 *  - Selected cells (also those found with Edit > Find) are pinned on the map.
 *  - Hovering names the bus or element under the pointer.
 *
 * It opens by itself when the diagram does not fit on screen (mode "auto"); when the user opens
 * or closes it (View > Navigator, Ctrl+Shift+O, the buttons on the map) that choice is kept.
 * It takes over draw.io's Outline window: same action, same shortcut.
 *
 * The map surface stays light in dark mode: the voltage colours are validated on it.
 */
(function () {
    'use strict';

    if (typeof window === 'undefined' || window.ElectrisimNavigatorMap) return;

    var LS_MODE = 'electrisimNavigatorMap';          // 'auto' | 'show' | 'hide'
    var LS_WIDTH = 'electrisimNavigatorMapWidth';
    var DEFAULT_WIDTH = 240;
    var MIN_WIDTH = 170;
    var MAX_WIDTH = 560;
    var MARGIN = 12;            // px between the panel and the scrollbars
    var PAD = 7;                // map px around the content
    var MIN_AREA_W = 380;       // smaller diagram areas only get the button
    var MIN_AREA_H = 280;
    var MAX_PINS = 400;
    var PANEL_ID = 'electrisim-navigator';
    var PILL_ID = 'electrisim-navigator-pill';
    var STYLE_ID = 'electrisim-navigator-style';
    var LABEL = 'Navigator';

    // Voltage bands. Fixed, so a band keeps its colour in every model. Colours: a categorical
    // set that passes the all-pairs colour-vision checks on the light map surface (worst CVD
    // dE 8.3, normal vision 17.2); the bar width is the second encoding.
    var BANDS = [
        { key: 'ehv', min: 300, color: '#ec4647', bar: 3.4, line: 1.5 },
        { key: 'hv', min: 200, color: '#008a17', bar: 3.0, line: 1.35 },
        { key: 'hv1', min: 100, color: '#257de0', bar: 2.6, line: 1.2 },
        { key: 'sub', min: 30, color: '#f2a600', bar: 2.3, line: 1.1 },
        { key: 'mv', min: 1, color: '#00b894', bar: 2.0, line: 1.0 },
        { key: 'lv', min: 0, color: '#64748b', bar: 1.8, line: 0.9 }
    ];
    var COLORS = {
        surface: '#f8fafc',
        edge: '#b6c0ce',
        equip: '#94a3b8',
        transformer: '#334155',
        genericFill: '#e2e8f0',
        genericStroke: '#94a3b8',
        ink: '#0f172a',
        dim: 'rgba(15,23,42,0.09)'
    };
    var BUS_TYPES = { 'Bus': 1, 'Busbar': 1, 'DC Bus': 1 };
    var TRANSFORMER_TYPES = { 'Transformer': 1, 'Three Winding Transformer': 1, 'Transformerrotation': 1 };

    // ------------------------------------------------------------------------------------
    // Pure helpers (exported for scripts/navigator-map.test.js)
    // ------------------------------------------------------------------------------------

    function parseKv(value) {
        if (value == null) return NaN;
        var n = Number(String(value).trim().replace(',', '.'));
        return isFinite(n) ? n : NaN;
    }

    function bandIndex(kv) {
        if (!(kv > 0)) return -1;
        for (var i = 0; i < BANDS.length; i++) {
            if (kv >= BANDS[i].min) return i;
        }
        return -1;
    }

    function formatKv(kv) {
        var r = Math.round(kv * 1000) / 1000;
        return String(r);
    }

    /** levels: { "<kv>": count } -> [{ band, label }] in band order, only bands that occur. */
    function legendEntries(levels) {
        var byBand = {};
        Object.keys(levels || {}).forEach(function (k) {
            var kv = parseKv(k);
            var bi = bandIndex(kv);
            if (bi < 0) return;
            (byBand[bi] = byBand[bi] || []).push(kv);
        });
        var out = [];
        for (var i = 0; i < BANDS.length; i++) {
            var list = byBand[i];
            if (!list) continue;
            list.sort(function (a, b) { return b - a; });
            var shown = list.slice(0, 3).map(formatKv).join('/');
            out.push({ band: i, color: BANDS[i].color, label: shown + (list.length > 3 ? '/…' : '') + ' kV' });
        }
        return out;
    }

    function clampWidth(w, areaWidth) {
        var max = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.floor((areaWidth || 1e9) * 0.5)));
        var n = Number(w);
        if (!isFinite(n)) n = DEFAULT_WIDTH;
        return Math.max(MIN_WIDTH, Math.min(max, Math.round(n)));
    }

    /** Map height for a map of width w showing content of size bw x bh. */
    function mapHeight(w, bw, bh, maxH) {
        var aspect = bw > 0 && bh > 0 ? bh / bw : 0.6;
        var h = (w - 2 * PAD) * aspect + 2 * PAD;
        h = Math.max(w * 0.42, Math.min(w * 1.15, h));
        if (maxH > 0) h = Math.min(h, maxH);
        return Math.max(60, Math.round(h));
    }

    /** Content bounds (model units) -> transform into a w x h map. */
    function fitTransform(bounds, w, h) {
        var bw = Math.max(bounds.width, 1);
        var bh = Math.max(bounds.height, 1);
        var k = Math.min((w - 2 * PAD) / bw, (h - 2 * PAD) / bh);
        if (!(k > 0) || !isFinite(k)) k = 1;
        // map px = o + model * k, with the content centred
        return {
            k: k,
            ox: (w - bounds.width * k) / 2 - bounds.x * k,
            oy: (h - bounds.height * k) / 2 - bounds.y * k
        };
    }

    // ------------------------------------------------------------------------------------
    // Preferences
    // ------------------------------------------------------------------------------------

    function readPref(key, fallback) {
        try {
            var v = window.localStorage.getItem(key);
            return v == null ? fallback : v;
        } catch (e) {
            return fallback;
        }
    }

    function writePref(key, value) {
        try { window.localStorage.setItem(key, String(value)); } catch (e) { /* private mode */ }
    }

    // ------------------------------------------------------------------------------------
    // Reading the diagram
    // ------------------------------------------------------------------------------------

    function elementType(style) {
        var t = style && style.shapeELXXX;
        return t ? String(t).trim() : '';
    }

    function cellAttr(cell, name) {
        var v = cell && cell.value;
        return v && typeof v === 'object' && v.getAttribute ? v.getAttribute(name) : null;
    }

    function usableColor(c) {
        if (!c || typeof c !== 'string') return null;
        var s = c.trim().toLowerCase();
        if (s === 'none' || s === 'default' || s === 'inherit' || s === 'swimlane' || s === 'indicated') return null;
        if (s === '#ffffff' || s === '#fff' || s === 'white') return null;
        return /^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(s) || /^rgba?\(/.test(s) ? s : null;
    }

    /**
     * Everything the map draws, in model units, from the cell states the graph has already
     * laid out (no geometry is recomputed).
     */
    function collect(graph) {
        var view = graph.view;
        var model = graph.getModel();
        var s = view.scale || 1;
        var tx = view.translate.x;
        var ty = view.translate.y;
        var states = view.states.getValues();
        var buses = [];
        var equip = [];
        var generic = [];
        var edges = [];
        var busBand = {};
        var levels = {};
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

        function grow(x, y, w, h) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x + w > maxX) maxX = x + w;
            if (y + h > maxY) maxY = y + h;
        }

        var i, state, cell, st, type;
        for (i = 0; i < states.length; i++) {
            state = states[i];
            cell = state.cell;
            if (!model.isVertex(cell)) continue;
            if (state.width < 0.5 && state.height < 0.5) continue;
            st = state.style || {};
            type = elementType(st);
            if (type.indexOf('Result') === 0) continue;  // result boxes are labels, not network
            var x = state.x / s - tx;
            var y = state.y / s - ty;
            var w = state.width / s;
            var h = state.height / s;
            var isText = st.shape === 'text' || (st.shape == null && usableColor(st.fillColor) == null &&
                usableColor(st.strokeColor) == null && !type);
            grow(x, y, w, h);
            if (BUS_TYPES[type]) {
                var kv = parseKv(cellAttr(cell, 'vn_kv'));
                var bi = bandIndex(kv);
                busBand[cell.id] = bi;
                if (bi >= 0) levels[formatKv(kv)] = (levels[formatKv(kv)] || 0) + 1;
                buses.push({ x: x, y: y, w: w, h: h, band: bi, kv: kv, cell: cell });
            } else if (type) {
                equip.push({ x: x, y: y, w: w, h: h, tr: !!TRANSFORMER_TYPES[type], type: type, cell: cell });
            } else if (!isText) {
                generic.push({ x: x, y: y, w: w, h: h, fill: usableColor(st.fillColor), stroke: usableColor(st.strokeColor), cell: cell });
            }
        }

        for (i = 0; i < states.length; i++) {
            state = states[i];
            cell = state.cell;
            if (!model.isEdge(cell)) continue;
            var pts = state.absolutePoints;
            if (!pts || pts.length < 2) continue;
            st = state.style || {};
            type = elementType(st);
            var flat = [];
            for (var p = 0; p < pts.length; p++) {
                if (!pts[p]) continue;
                var px = pts[p].x / s - tx;
                var py = pts[p].y / s - ty;
                flat.push(px, py);
                grow(px, py, 0, 0);
            }
            if (flat.length < 4) continue;
            var band = edgeBand(model, cell, busBand);
            edges.push({ pts: flat, band: band, line: type === 'Line' || type === 'DC Line' });
        }

        var bounds = minX <= maxX ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : null;
        return { buses: buses, equip: equip, generic: generic, edges: edges, levels: levels, bounds: bounds };
    }

    function edgeBand(model, edge, busBand) {
        var ends = [model.getTerminal(edge, true), model.getTerminal(edge, false)];
        var best = -1;
        for (var i = 0; i < ends.length; i++) {
            var t = ends[i];
            var b = -1;
            while (t != null && b < 0) {
                if (busBand[t.id] != null) b = busBand[t.id];
                t = model.getParent(t);
                if (t != null && !model.isVertex(t)) t = null;
            }
            // A transformer stub touches one bus; a line between two buses takes the higher level.
            if (b >= 0 && (best < 0 || b < best)) best = b;
        }
        return best;
    }

    // ------------------------------------------------------------------------------------
    // Drawing
    // ------------------------------------------------------------------------------------

    function bucket(map, key) {
        return map[key] || (map[key] = new Path2D());
    }

    /**
     * 1 when buses are long enough on the map to be read as bars, down to 0.4 for dense maps
     * (thousands of buses), so bars and lines thin out instead of merging into blobs.
     */
    function densityFactor(buses, k) {
        if (!buses || !buses.length) return 1;
        var lens = [];
        var step = Math.max(1, Math.floor(buses.length / 400));
        for (var i = 0; i < buses.length; i += step) lens.push(Math.max(buses[i].w, buses[i].h) * k);
        lens.sort(function (a, b) { return a - b; });
        var median = lens[Math.floor(lens.length / 2)];
        return Math.max(0.4, Math.min(1, median / 12));
    }

    function drawContent(ctx, data, T, w, h) {
        var k = T.k, ox = T.ox, oy = T.oy;
        ctx.fillStyle = COLORS.surface;
        ctx.fillRect(0, 0, w, h);
        if (!data) return;
        var i, it;
        var f = densityFactor(data.buses, k);

        // Frames and shapes that are not network elements (groups, notes, other drawings).
        for (i = 0; i < data.generic.length; i++) {
            it = data.generic[i];
            var gw = Math.max(it.w * k, 1);
            var gh = Math.max(it.h * k, 1);
            var gx = ox + it.x * k;
            var gy = oy + it.y * k;
            ctx.globalAlpha = gw * gh > 400 ? 0.45 : 0.8;
            ctx.fillStyle = it.fill || COLORS.genericFill;
            ctx.fillRect(gx, gy, gw, gh);
            if (gw > 3 && gh > 3) {
                ctx.globalAlpha = 0.9;
                ctx.strokeStyle = it.stroke || COLORS.genericStroke;
                ctx.lineWidth = 0.6;
                ctx.strokeRect(gx, gy, gw, gh);
            }
        }
        ctx.globalAlpha = 1;

        // Lines and connections, batched per colour and width.
        var paths = {};
        for (i = 0; i < data.edges.length; i++) {
            it = data.edges[i];
            var key = it.band >= 0 ? it.band + (it.line ? 'L' : 'S') : 'n';
            var path = bucket(paths, key);
            path.moveTo(ox + it.pts[0] * k, oy + it.pts[1] * k);
            for (var p = 2; p < it.pts.length; p += 2) path.lineTo(ox + it.pts[p] * k, oy + it.pts[p + 1] * k);
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        Object.keys(paths).forEach(function (key) {
            if (key === 'n') {
                ctx.strokeStyle = COLORS.edge;
                ctx.lineWidth = Math.max(0.5, 0.8 * f);
                ctx.globalAlpha = 1;
            } else {
                var band = BANDS[parseInt(key, 10)];
                var isLine = key.charAt(key.length - 1) === 'L';
                ctx.strokeStyle = band.color;
                ctx.lineWidth = Math.max(0.5, (isLine ? band.line : band.line * 0.7) * f);
                ctx.globalAlpha = isLine ? 0.75 : 0.55;
            }
            ctx.stroke(paths[key]);
        });
        ctx.globalAlpha = 1;

        // Equipment dots (transformers darker: they join the voltage levels).
        var dots = new Path2D();
        var trDots = new Path2D();
        for (i = 0; i < data.equip.length; i++) {
            it = data.equip[i];
            var size = Math.max((it.tr ? 2.4 : 1.7) * Math.max(f, 0.6), Math.min(Math.min(it.w, it.h) * k, 7));
            var cx = ox + (it.x + it.w / 2) * k;
            var cy = oy + (it.y + it.h / 2) * k;
            (it.tr ? trDots : dots).rect(cx - size / 2, cy - size / 2, size, size);
        }
        ctx.fillStyle = COLORS.equip;
        ctx.fill(dots);
        ctx.fillStyle = COLORS.transformer;
        ctx.fill(trDots);

        // Buses on top, as bars along their long side.
        var bars = {};
        for (i = 0; i < data.buses.length; i++) {
            it = data.buses[i];
            var band = it.band >= 0 ? BANDS[it.band] : null;
            var thick = Math.max(0.8, (band ? band.bar : 1.8) * f);
            var bx = ox + it.x * k;
            var by = oy + it.y * k;
            var bw2 = it.w * k;
            var bh2 = it.h * k;
            var bar = bucket(bars, it.band >= 0 ? String(it.band) : 'n');
            var minLen = 2.5 * Math.max(f, 0.6);
            if (bw2 >= bh2) {
                var len = Math.max(bw2, minLen);
                bar.rect(bx + (bw2 - len) / 2, by + bh2 / 2 - thick / 2, len, thick);
            } else {
                var len2 = Math.max(bh2, minLen);
                bar.rect(bx + bw2 / 2 - thick / 2, by + (bh2 - len2) / 2, thick, len2);
            }
        }
        Object.keys(bars).forEach(function (key) {
            ctx.fillStyle = key === 'n' ? COLORS.transformer : BANDS[parseInt(key, 10)].color;
            ctx.fill(bars[key]);
        });
    }

    // ------------------------------------------------------------------------------------
    // Styles
    // ------------------------------------------------------------------------------------

    function ensureStyles() {
        if (document.getElementById(STYLE_ID)) return;
        var css = [
            '#' + PANEL_ID + '{position:fixed;z-index:9990;box-sizing:border-box;background:#ffffff;color:#0f172a;',
            'border:1px solid #d5dce6;border-radius:10px;box-shadow:0 10px 28px rgba(15,23,42,.16),0 2px 6px rgba(15,23,42,.08);',
            'font:12px/1.35 Inter,"Segoe UI",-apple-system,BlinkMacSystemFont,Arial,sans-serif;user-select:none;-webkit-user-select:none;overflow:hidden;}',
            '#' + PANEL_ID + '.enm-dark{background:#1e293b;color:#e2e8f0;border-color:#334155;box-shadow:0 10px 28px rgba(0,0,0,.45);}',
            '#' + PANEL_ID + ' .enm-head{display:flex;align-items:center;gap:6px;height:30px;padding:0 4px 0 10px;box-sizing:border-box;}',
            '#' + PANEL_ID + ' .enm-title{font-weight:600;font-size:12px;letter-spacing:.01em;flex:1 1 auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
            '#' + PANEL_ID + ' .enm-zoom{font-variant-numeric:tabular-nums;color:#64748b;font-size:11px;min-width:34px;text-align:right;}',
            '#' + PANEL_ID + '.enm-dark .enm-zoom{color:#94a3b8;}',
            '#' + PANEL_ID + ' button{all:unset;box-sizing:border-box;width:24px;height:24px;border-radius:6px;display:inline-flex;',
            'align-items:center;justify-content:center;cursor:pointer;color:#475569;}',
            '#' + PANEL_ID + '.enm-dark button{color:#cbd5e1;}',
            '#' + PANEL_ID + ' button:hover{background:#f1f5f9;color:#0f172a;}',
            '#' + PANEL_ID + '.enm-dark button:hover{background:#334155;color:#ffffff;}',
            '#' + PANEL_ID + ' button:focus-visible{outline:2px solid #257de0;outline-offset:1px;}',
            '#' + PANEL_ID + ' svg{width:16px;height:16px;}',
            '#' + PANEL_ID + ' .enm-map{position:relative;margin:0 6px;border-radius:6px;overflow:hidden;',
            'box-shadow:inset 0 0 0 1px #e2e8f0;background:' + COLORS.surface + ';}',
            '#' + PANEL_ID + '.enm-dark .enm-map{box-shadow:inset 0 0 0 1px #475569;}',
            '#' + PANEL_ID + ' canvas{display:block;cursor:pointer;touch-action:none;}',
            '#' + PANEL_ID + ' canvas:focus-visible{outline:2px solid #257de0;outline-offset:-2px;}',
            '#' + PANEL_ID + ' canvas.enm-grab{cursor:grab;}',
            '#' + PANEL_ID + ' canvas.enm-grabbing{cursor:grabbing;}',
            '#' + PANEL_ID + ' .enm-tip{position:absolute;pointer-events:none;background:rgba(15,23,42,.92);color:#fff;',
            'font-size:11px;line-height:1.3;padding:3px 7px;border-radius:5px;max-width:calc(100% - 8px);box-sizing:border-box;',
            'overflow:hidden;display:none;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;}',
            '#' + PANEL_ID + ' .enm-legend{display:flex;flex-wrap:wrap;gap:3px 10px;padding:6px 10px 2px;font-size:11px;color:#334155;}',
            '#' + PANEL_ID + '.enm-dark .enm-legend{color:#cbd5e1;}',
            '#' + PANEL_ID + ' .enm-legend:empty{display:none;}',
            '#' + PANEL_ID + ' .enm-chip{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;}',
            '#' + PANEL_ID + ' .enm-sw{display:inline-block;width:14px;border-radius:2px;}',
            '#' + PANEL_ID + ' .enm-foot{height:6px;}',
            '#' + PANEL_ID + ' .enm-grip{position:absolute;left:0;top:0;width:14px;height:14px;cursor:nwse-resize;}',
            '#' + PANEL_ID + ' .enm-grip::before{content:"";position:absolute;left:4px;top:4px;width:6px;height:6px;',
            'border-left:1.5px solid #94a3b8;border-top:1.5px solid #94a3b8;border-top-left-radius:2px;opacity:0;transition:opacity .15s;}',
            '#' + PANEL_ID + ':hover .enm-grip::before{opacity:1;}',
            '#' + PILL_ID + '{all:unset;position:fixed;z-index:9990;box-sizing:border-box;width:34px;height:34px;border-radius:9px;',
            'display:none;align-items:center;justify-content:center;cursor:pointer;background:#ffffff;color:#334155;',
            'border:1px solid #d5dce6;box-shadow:0 4px 14px rgba(15,23,42,.14);}',
            '#' + PILL_ID + ':hover{background:#f1f5f9;color:#0f172a;}',
            '#' + PILL_ID + ':focus-visible{outline:2px solid #257de0;outline-offset:2px;}',
            '#' + PILL_ID + '.enm-dark{background:#1e293b;color:#e2e8f0;border-color:#334155;}',
            '#' + PILL_ID + ' svg{width:18px;height:18px;}',
            '@media print{#' + PANEL_ID + ',#' + PILL_ID + '{display:none !important;}}'
        ].join('');
        var st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = css;
        document.head.appendChild(st);
    }

    var ICONS = {
        // a mini map with the on-screen frame (the app's "Map" button is the geographic map editor)
        nav: '<rect x="3" y="4.5" width="18" height="15" rx="2.2"/><rect x="10.5" y="9.5" width="7" height="5.5" rx="1" fill="currentColor" fill-opacity=".18"/>',
        fit: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
        close: '<path d="M7 7l10 10M17 7L7 17"/>'
    };

    function icon(name) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" ' +
            'stroke-linejoin="round" aria-hidden="true" focusable="false">' + ICONS[name] + '</svg>';
    }

    function plainText(html) {
        if (html == null) return '';
        var s = String(html);
        if (s.indexOf('<') < 0 && s.indexOf('&') < 0) return s.trim();
        try {
            return (new DOMParser().parseFromString(s, 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
        } catch (e) {
            return s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        }
    }

    // ------------------------------------------------------------------------------------
    // The navigator
    // ------------------------------------------------------------------------------------

    function Navigator(ui) {
        this.ui = ui;
        this.graph = ui.editor.graph;
        this.mode = readPref(LS_MODE, 'auto');
        if (this.mode !== 'show' && this.mode !== 'hide') this.mode = 'auto';
        this.width = clampWidth(readPref(LS_WIDTH, DEFAULT_WIDTH));
        this.data = null;
        this.dirty = true;
        this.expanded = false;
        this.collectMs = 0;
        this.contentTimer = null;
        this.frameRequested = false;
        this.layoutKey = '';
        this.drag = null;
        this.wheelAccum = 0;
        this.wheelTime = 0;
        this.build();
        this.listen();
        this.hookAction();
        this.update();
    }

    Navigator.prototype.build = function () {
        ensureStyles();
        var self = this;
        var panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', LABEL);
        panel.style.display = 'none';
        panel.innerHTML =
            '<div class="enm-grip" title="Drag to resize"></div>' +
            '<div class="enm-head">' +
            '<span class="enm-title">Navigator</span>' +
            '<span class="enm-zoom" title="Zoom of the diagram"></span>' +
            '<button type="button" data-act="fit" title="Show the whole network" aria-label="Show the whole network">' + icon('fit') + '</button>' +
            '<button type="button" data-act="hide" title="Hide the navigator (' + shortcut() + ')" aria-label="Hide the navigator">' + icon('close') + '</button>' +
            '</div>' +
            '<div class="enm-map"><canvas tabindex="0" role="application" aria-roledescription="mini map" ' +
            'aria-label="Mini map of the diagram. Click or drag to move the view. Arrow keys pan, plus and minus zoom, 0 shows the whole network."></canvas>' +
            '<div class="enm-tip" role="status" aria-live="polite"></div></div>' +
            '<div class="enm-legend" aria-label="Voltage levels"></div>' +
            '<div class="enm-foot"></div>';
        document.body.appendChild(panel);

        var pill = document.createElement('button');
        pill.id = PILL_ID;
        pill.type = 'button';
        pill.title = 'Show the navigator: a mini map of the whole diagram (' + shortcut() + ')';
        pill.setAttribute('aria-label', 'Show the navigator');
        pill.innerHTML = icon('nav');
        document.body.appendChild(pill);

        this.panel = panel;
        this.pill = pill;
        this.canvas = panel.querySelector('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.tip = panel.querySelector('.enm-tip');
        this.legend = panel.querySelector('.enm-legend');
        this.zoomLabel = panel.querySelector('.enm-zoom');
        this.content = document.createElement('canvas');

        // evt.detail is 0 when a button is pressed from the keyboard: only then does focus move
        // into the map, so mouse users keep their diagram shortcuts (Delete, Ctrl+C, ...).
        panel.querySelector('[data-act="fit"]').addEventListener('click', function () { self.fitAll(); });
        panel.querySelector('[data-act="hide"]').addEventListener('click', function (evt) { self.setMode('hide', evt.detail === 0); });
        pill.addEventListener('click', function (evt) { self.setMode('show', evt.detail === 0); });
        panel.addEventListener('mousedown', function (evt) {
            // keep keyboard focus on the diagram; only Tab moves it into the map
            if (evt.target.tagName !== 'BUTTON') evt.preventDefault();
        });
        panel.addEventListener('pointerenter', function () { self.pointerInside = true; });
        panel.addEventListener('pointerleave', function () {
            self.pointerInside = false;
            if (self.mode === 'auto') self.update();
        });
        panel.addEventListener('focusout', function () {
            if (self.mode === 'auto') window.setTimeout(function () { self.update(); }, 0);
        });

        this.bindCanvas();
        this.bindGrip(panel.querySelector('.enm-grip'));
    };

    function shortcut() {
        return ((window.Editor && Editor.ctrlKey) || 'Ctrl') + '+Shift+O';
    }

    Navigator.prototype.listen = function () {
        var self = this;
        var graph = this.graph;
        var invalidateContent = function () { self.invalidate(); };
        var repaint = function () { self.requestFrame(); };
        var rescale = function () { self.update(); };

        graph.getModel().addListener(mxEvent.CHANGE, invalidateContent);
        graph.view.addListener(mxEvent.SCALE, rescale);
        graph.view.addListener(mxEvent.TRANSLATE, repaint);
        graph.view.addListener(mxEvent.SCALE_AND_TRANSLATE, rescale);
        graph.view.addListener(mxEvent.DOWN, invalidateContent);
        graph.view.addListener(mxEvent.UP, invalidateContent);
        graph.getSelectionModel().addListener(mxEvent.CHANGE, repaint);
        mxEvent.addListener(graph.container, 'scroll', repaint);
        window.addEventListener('resize', function () { self.update(); });

        var ui = this.ui;
        ['pageSelected', 'fileLoaded', 'darkModeChanged'].forEach(function (name) {
            if (ui.addListener) ui.addListener(name, invalidateContent);
            // The editor, not the EditorUi, reports a new page or file
            if (ui.editor && ui.editor.addListener) ui.editor.addListener(name, invalidateContent);
        });
        if (ui.editor && ui.editor.addListener) ui.editor.addListener('resetGraphView', invalidateContent);

        // Panels opening or closing (format panel, sidebar, page tabs, full screen) go through refresh().
        if (typeof ui.refresh === 'function' && !ui.refresh.__enm) {
            var refresh = ui.refresh;
            ui.refresh = function () {
                var r = refresh.apply(this, arguments);
                self.update();
                return r;
            };
            ui.refresh.__enm = true;
        }
    };

    /** View > Navigator and Ctrl+Shift+O: draw.io's Outline action, now toggling this map. */
    Navigator.prototype.hookAction = function () {
        var self = this;
        var actions = this.ui.actions;
        if (!actions || !actions.get) return;
        var action = actions.get('outline');
        if (action == null && actions.addAction) {
            action = actions.addAction('outline', function () {}, null, null, shortcut());
        }
        if (action == null) return;
        action.funct = function () { self.toggle(); };
        action.label = LABEL;
        if (action.setToggleAction) action.setToggleAction(true);
        if (action.setSelectedCallback) action.setSelectedCallback(function () { return self.expanded; });
        if (actions.outlineWindow && actions.outlineWindow.window) actions.outlineWindow.window.setVisible(false);
    };

    Navigator.prototype.toggle = function () {
        this.setMode(this.expanded ? 'hide' : 'show');
    };

    Navigator.prototype.setMode = function (mode, fromKeyboard) {
        var hadFocus = document.activeElement && this.panel.contains(document.activeElement);
        this.mode = mode;
        writePref(LS_MODE, mode);
        this.update();
        if (mode === 'show' && this.expanded && fromKeyboard) this.canvas.focus({ preventScroll: true });
        if (mode === 'hide' && hadFocus) {
            if (this.pill.style.display !== 'none') this.pill.focus({ preventScroll: true });
            else if (this.graph.container.focus) this.graph.container.focus({ preventScroll: true });
        }
    };

    Navigator.prototype.invalidate = function () {
        this.dirty = true;
        var self = this;
        if (this.contentTimer != null) return;
        // Big models take longer to read; wait for edits to settle so dragging stays smooth.
        var delay = this.collectMs > 25 ? 400 : 60;
        this.contentTimer = window.setTimeout(function () {
            self.contentTimer = null;
            self.update();
        }, delay);
    };

    /** Visibility, position and size; repaints when needed. */
    Navigator.prototype.update = function () {
        var graph = this.graph;
        var container = graph.container;
        var ui = this.ui;
        var visibleArea = container && container.offsetWidth > 0 && container.offsetHeight > 0 &&
            (!ui.diagramContainer || ui.diagramContainer.style.visibility !== 'hidden') && !ui.editor.chromeless;
        var gb = graph.view.getGraphBounds();
        var hasContent = !!(gb && (gb.width > 0 || gb.height > 0));
        var roomy = container.clientWidth >= MIN_AREA_W && container.clientHeight >= MIN_AREA_H;
        var fits = !gb || (gb.width <= container.clientWidth + 2 && gb.height <= container.clientHeight + 2);
        var expand = this.mode === 'show' ? true : this.mode === 'hide' ? false : !fits;
        // In auto mode the map does not vanish while it is being used (e.g. its fit button
        // makes everything fit); it closes once the pointer and focus have left it.
        if (this.mode === 'auto' && !expand && this.expanded &&
            (this.pointerInside || (document.activeElement && this.panel.contains(document.activeElement)))) {
            expand = true;
        }
        expand = expand && roomy && hasContent && visibleArea;

        var wasExpanded = this.expanded;
        this.expanded = expand;
        this.pill.style.display = !expand && hasContent && visibleArea ? 'inline-flex' : 'none';
        this.panel.style.display = expand ? 'block' : 'none';
        if (!expand) this.hideTip();
        if (wasExpanded !== expand && ui.actions) {
            // keeps the check mark in the View menu in step
            ui.fireEvent && ui.fireEvent(new mxEventObject('outline'));
        }
        if (!hasContent || !visibleArea) {
            return;
        }

        var dark = !!(window.Editor && Editor.isDarkMode && Editor.isDarkMode());
        this.panel.classList.toggle('enm-dark', dark);
        this.pill.classList.toggle('enm-dark', dark);

        this.place();
        if (!expand) return;

        if (this.dirty) {
            var t0 = performance.now();
            this.data = collect(graph);
            this.collectMs = performance.now() - t0;
            this.dirty = false;
            this.renderLegend();
            this.layoutKey = '';
        }
        this.layout();
        this.requestFrame();
    };

    Navigator.prototype.place = function () {
        var c = this.graph.container;
        var r = c.getBoundingClientRect();
        var sbW = Math.max(0, c.offsetWidth - c.clientWidth);
        var sbH = Math.max(0, c.offsetHeight - c.clientHeight);
        var right = Math.max(0, Math.round(window.innerWidth - r.right + sbW + MARGIN)) + 'px';
        var bottom = Math.max(0, Math.round(window.innerHeight - r.bottom + sbH + MARGIN)) + 'px';
        this.panel.style.right = right;
        this.panel.style.bottom = bottom;
        this.pill.style.right = right;
        this.pill.style.bottom = bottom;
        this.area = { width: c.clientWidth, height: c.clientHeight };
    };

    Navigator.prototype.layout = function () {
        var b = this.data && this.data.bounds;
        if (!b) return;
        var w = clampWidth(this.width, this.area.width);
        var chrome = 30 + (this.legend.childNodes.length ? this.legend.offsetHeight || 22 : 0) + 6 + 2;
        var maxH = Math.max(80, this.area.height - 2 * MARGIN - chrome);
        var mw = w - 12;
        var mh = mapHeight(mw, b.width, b.height, maxH);
        var dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
        var key = [mw, mh, dpr, b.x, b.y, b.width, b.height].join(',');
        this.panel.style.width = w + 'px';
        if (key === this.layoutKey) return;
        this.layoutKey = key;
        this.mapW = mw;
        this.mapH = mh;
        this.dpr = dpr;
        this.T = fitTransform(b, mw, mh);
        var cv = this.canvas;
        cv.style.width = mw + 'px';
        cv.style.height = mh + 'px';
        cv.width = Math.round(mw * dpr);
        cv.height = Math.round(mh * dpr);
        this.content.width = cv.width;
        this.content.height = cv.height;
        var cctx = this.content.getContext('2d');
        cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawContent(cctx, this.data, this.T, mw, mh);
    };

    Navigator.prototype.renderLegend = function () {
        var entries = legendEntries(this.data && this.data.levels);
        var html = '';
        if (entries.length > 1) {
            html = entries.map(function (e) {
                return '<span class="enm-chip"><span class="enm-sw" style="height:' + BANDS[e.band].bar.toFixed(1) +
                    'px;background:' + e.color + '"></span>' + e.label + '</span>';
            }).join('');
        }
        this.legend.innerHTML = html;
    };

    Navigator.prototype.requestFrame = function () {
        if (this.frameRequested || !this.expanded) return;
        this.frameRequested = true;
        var self = this;
        var done = false;
        var run = function () {
            if (done) return;
            done = true;
            self.frameRequested = false;
            self.paint();
        };
        window.requestAnimationFrame(run);
        window.setTimeout(run, 100);  // background tabs do not run animation frames
    };

    /** Part of the diagram on screen, in model units. */
    Navigator.prototype.viewport = function () {
        var graph = this.graph;
        var c = graph.container;
        var s = graph.view.scale;
        var t = graph.view.translate;
        if (mxUtils.hasScrollbars(c)) {
            return { x: c.scrollLeft / s - t.x, y: c.scrollTop / s - t.y, width: c.clientWidth / s, height: c.clientHeight / s };
        }
        return { x: -t.x, y: -t.y, width: c.clientWidth / s, height: c.clientHeight / s };
    };

    Navigator.prototype.paint = function () {
        if (!this.expanded || !this.T) return;
        var ctx = this.ctx;
        var w = this.mapW, h = this.mapH, T = this.T;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.drawImage(this.content, 0, 0);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        this.zoomLabel.textContent = Math.round(this.graph.view.scale * 100) + '%';

        var vp = this.viewport();
        var rx = T.ox + vp.x * T.k;
        var ry = T.oy + vp.y * T.k;
        var rw = vp.width * T.k;
        var rh = vp.height * T.k;

        // Dim what is off screen.
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.rect(rx, ry, rw, rh);
        ctx.fillStyle = COLORS.dim;
        ctx.fill('evenodd');

        this.paintSelection(ctx);

        var cx = rx + rw / 2;
        var cy = ry + rh / 2;
        var inside = rx < w && ry < h && rx + rw > 0 && ry + rh > 0;
        if (inside) {
            if (rw < 14 || rh < 14) {
                // Zoomed far in: cross hairs so the small frame is easy to find.
                ctx.save();
                ctx.strokeStyle = 'rgba(15,23,42,.35)';
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.moveTo(0, cy); ctx.lineTo(Math.max(0, cx - 9), cy);
                ctx.moveTo(Math.min(w, cx + 9), cy); ctx.lineTo(w, cy);
                ctx.moveTo(cx, 0); ctx.lineTo(cx, Math.max(0, cy - 9));
                ctx.moveTo(cx, Math.min(h, cy + 9)); ctx.lineTo(cx, h);
                ctx.stroke();
                ctx.restore();
            }
            var fx = Math.max(rx, 1), fy = Math.max(ry, 1);
            var fw = Math.min(rx + rw, w - 1) - fx, fh = Math.min(ry + rh, h - 1) - fy;
            var minSide = 6;
            if (fw < minSide) { fx = cx - minSide / 2; fw = minSide; }
            if (fh < minSide) { fy = cy - minSide / 2; fh = minSide; }
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = 'rgba(255,255,255,.9)';
            ctx.strokeRect(fx, fy, fw, fh);
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = COLORS.ink;
            ctx.strokeRect(fx, fy, fw, fh);
        } else {
            // View is off the network: an arrow on the edge points to it.
            var ax = Math.max(8, Math.min(w - 8, cx));
            var ay = Math.max(8, Math.min(h - 8, cy));
            var ang = Math.atan2(cy - h / 2, cx - w / 2);
            ctx.save();
            ctx.translate(ax, ay);
            ctx.rotate(ang);
            ctx.beginPath();
            ctx.moveTo(6, 0); ctx.lineTo(-5, -5); ctx.lineTo(-5, 5); ctx.closePath();
            ctx.fillStyle = COLORS.ink;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fill();
            ctx.restore();
        }
        this.lastRect = { x: rx, y: ry, width: rw, height: rh };
    };

    Navigator.prototype.paintSelection = function (ctx) {
        var graph = this.graph;
        var cells = graph.getSelectionCells();
        if (!cells || !cells.length) return;
        var T = this.T;
        var s = graph.view.scale, t = graph.view.translate;
        var n = Math.min(cells.length, MAX_PINS);
        ctx.save();
        for (var i = 0; i < n; i++) {
            var st = graph.view.getState(cells[i]);
            if (!st) continue;
            var x = T.ox + (st.x / s - t.x) * T.k;
            var y = T.oy + (st.y / s - t.y) * T.k;
            var w = st.width / s * T.k;
            var h = st.height / s * T.k;
            var cx = x + w / 2, cy = y + h / 2;
            if (w > 10 && h > 10) {
                ctx.lineWidth = 1.5;
                ctx.strokeStyle = COLORS.ink;
                ctx.setLineDash([3, 2]);
                ctx.strokeRect(x, y, w, h);
                ctx.setLineDash([]);
            } else {
                ctx.beginPath();
                ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
                ctx.lineWidth = 3.5;
                ctx.strokeStyle = '#ffffff';
                ctx.stroke();
                ctx.lineWidth = 1.8;
                ctx.strokeStyle = COLORS.ink;
                ctx.stroke();
            }
        }
        ctx.restore();
    };

    // ------------------------------------------------------------------------------------
    // Moving the view
    // ------------------------------------------------------------------------------------

    Navigator.prototype.toModel = function (evt) {
        var r = this.canvas.getBoundingClientRect();
        var px = evt.clientX - r.left;
        var py = evt.clientY - r.top;
        return { px: px, py: py, x: (px - this.T.ox) / this.T.k, y: (py - this.T.oy) / this.T.k };
    };

    /** Puts model point (x, y) at the top left of the screen. */
    Navigator.prototype.scrollTo = function (x, y) {
        var graph = this.graph;
        var c = graph.container;
        var s = graph.view.scale;
        var t = graph.view.translate;
        if (mxUtils.hasScrollbars(c)) {
            c.scrollLeft = Math.round((x + t.x) * s);
            c.scrollTop = Math.round((y + t.y) * s);
        } else {
            graph.view.setTranslate(-x, -y);
        }
        this.requestFrame();
    };

    Navigator.prototype.centerOn = function (x, y) {
        var vp = this.viewport();
        this.scrollTo(x - vp.width / 2, y - vp.height / 2);
    };

    Navigator.prototype.zoomStep = function (zoomIn) {
        var graph = this.graph;
        if (typeof graph.lazyZoom === 'function' && graph.isFastZoomEnabled && graph.isFastZoomEnabled()) {
            graph.lazyZoom(zoomIn, true);
        } else if (zoomIn) {
            graph.zoomIn();
        } else {
            graph.zoomOut();
        }
    };

    Navigator.prototype.fitAll = function () {
        var graph = this.graph;
        var b = this.data && this.data.bounds;
        if (!b || typeof graph.fitWindow !== 'function') {
            var a = this.ui.actions && this.ui.actions.get('fitWindow');
            if (a) a.funct();
            return;
        }
        graph.fitWindow(new mxRectangle(b.x, b.y, Math.max(b.width, 1), Math.max(b.height, 1)));
    };

    Navigator.prototype.zoomHere = function (x, y) {
        var graph = this.graph;
        if (graph.view.scale < 0.99) graph.zoomTo(1);
        this.centerOn(x, y);
    };

    Navigator.prototype.bindCanvas = function () {
        var self = this;
        var cv = this.canvas;

        cv.addEventListener('pointerdown', function (evt) {
            if (evt.button !== 0 || !self.T) return;
            evt.preventDefault();
            var m = self.toModel(evt);
            var vp = self.viewport();
            var onFrame = self.hitFrame(m.px, m.py);
            if (!onFrame) {
                self.centerOn(m.x, m.y);
                vp = self.viewport();
            }
            self.drag = { dx: m.x - vp.x, dy: m.y - vp.y, id: evt.pointerId };
            try { cv.setPointerCapture(evt.pointerId); } catch (e) { /* ignore */ }
            cv.classList.add('enm-grabbing');
            self.hideTip();
        });

        cv.addEventListener('pointermove', function (evt) {
            if (!self.T) return;
            var m = self.toModel(evt);
            if (self.drag) {
                self.scrollTo(m.x - self.drag.dx, m.y - self.drag.dy);
                return;
            }
            cv.classList.toggle('enm-grab', self.hitFrame(m.px, m.py));
            self.hover(m);
        });

        var endDrag = function (evt) {
            if (!self.drag) return;
            try { cv.releasePointerCapture(self.drag.id); } catch (e) { /* ignore */ }
            self.drag = null;
            cv.classList.remove('enm-grabbing');
        };
        cv.addEventListener('pointerup', endDrag);
        cv.addEventListener('pointercancel', endDrag);
        cv.addEventListener('pointerleave', function () { if (!self.drag) self.hideTip(); });

        cv.addEventListener('dblclick', function (evt) {
            if (!self.T) return;
            evt.preventDefault();
            var m = self.toModel(evt);
            self.zoomHere(m.x, m.y);
        });

        cv.addEventListener('wheel', function (evt) {
            evt.preventDefault();
            // Touchpads send many small deltas: one zoom step per ~60 px of scrolling.
            var now = Date.now();
            if (now - self.wheelTime > 400) self.wheelAccum = 0;
            self.wheelTime = now;
            var dy = evt.deltaMode === 1 ? evt.deltaY * 30 : evt.deltaY;
            self.wheelAccum += dy;
            if (Math.abs(self.wheelAccum) < 60 && Math.abs(dy) < 60) return;
            var zoomIn = self.wheelAccum < 0;
            self.wheelAccum = 0;
            self.zoomStep(zoomIn);
        }, { passive: false });

        cv.addEventListener('keydown', function (evt) {
            var vp = self.viewport();
            var handled = true;
            var stepX = vp.width / 4, stepY = vp.height / 4;
            switch (evt.key) {
                case 'ArrowLeft': self.scrollTo(vp.x - stepX, vp.y); break;
                case 'ArrowRight': self.scrollTo(vp.x + stepX, vp.y); break;
                case 'ArrowUp': self.scrollTo(vp.x, vp.y - stepY); break;
                case 'ArrowDown': self.scrollTo(vp.x, vp.y + stepY); break;
                case '+': case '=': self.zoomStep(true); break;
                case '-': case '_': self.zoomStep(false); break;
                case '0': case 'Home': self.fitAll(); break;
                case 'Escape': self.setMode('hide'); break;
                default: handled = false;
            }
            if (handled) {
                evt.preventDefault();
                evt.stopPropagation();
            }
        });
    };

    Navigator.prototype.hitFrame = function (px, py) {
        var r = this.lastRect;
        if (!r) return false;
        var tol = 3;
        var w = Math.max(r.width, 6), h = Math.max(r.height, 6);
        var x = r.x + r.width / 2 - w / 2, y = r.y + r.height / 2 - h / 2;
        return px >= x - tol && px <= x + w + tol && py >= y - tol && py <= y + h + tol;
    };

    Navigator.prototype.bindGrip = function (grip) {
        var self = this;
        grip.addEventListener('pointerdown', function (evt) {
            if (evt.button !== 0) return;
            evt.preventDefault();
            evt.stopPropagation();
            var startX = evt.clientX;
            var startW = clampWidth(self.width, self.area && self.area.width);
            try { grip.setPointerCapture(evt.pointerId); } catch (e) { /* ignore */ }
            var move = function (e) {
                self.width = clampWidth(startW + (startX - e.clientX), self.area && self.area.width);
                self.layout();
                self.requestFrame();
            };
            var up = function () {
                grip.removeEventListener('pointermove', move);
                grip.removeEventListener('pointerup', up);
                grip.removeEventListener('pointercancel', up);
                writePref(LS_WIDTH, self.width);
            };
            grip.addEventListener('pointermove', move);
            grip.addEventListener('pointerup', up);
            grip.addEventListener('pointercancel', up);
        });
    };

    // ------------------------------------------------------------------------------------
    // Hover
    // ------------------------------------------------------------------------------------

    Navigator.prototype.hover = function (m) {
        var data = this.data;
        if (!data) return;
        var T = this.T;
        var best = null;
        var bestD = 7;  // map px
        var i, it, d;
        for (i = 0; i < data.buses.length; i++) {
            it = data.buses[i];
            d = rectDistance(m.px, m.py, T.ox + it.x * T.k, T.oy + it.y * T.k, it.w * T.k, it.h * T.k) - 1.5;
            if (d < bestD) { bestD = d; best = it; }
        }
        for (i = 0; i < data.equip.length; i++) {
            it = data.equip[i];
            d = rectDistance(m.px, m.py, T.ox + it.x * T.k, T.oy + it.y * T.k, it.w * T.k, it.h * T.k);
            if (d < bestD) { bestD = d; best = it; }
        }
        if (!best) {
            this.hideTip();
            return;
        }
        var text = this.describe(best);
        if (!text) {
            this.hideTip();
            return;
        }
        var tip = this.tip;
        tip.textContent = text;
        tip.style.display = '-webkit-box';  // two lines at most
        var tw = tip.offsetWidth, th = tip.offsetHeight;
        var x = Math.min(Math.max(4, m.px + 12), this.mapW - tw - 4);
        var y = m.py - th - 10;
        if (y < 4) y = m.py + 14;
        tip.style.left = Math.max(4, x) + 'px';
        tip.style.top = Math.min(y, this.mapH - th - 4) + 'px';
    };

    function rectDistance(px, py, x, y, w, h) {
        var dx = Math.max(x - px, 0, px - (x + w));
        var dy = Math.max(y - py, 0, py - (y + h));
        return Math.sqrt(dx * dx + dy * dy);
    }

    Navigator.prototype.describe = function (item) {
        var cell = item.cell;
        var name = plainText(cellAttr(cell, 'name'));
        if (!name) {
            try { name = plainText(this.graph.convertValueToString(cell)); } catch (e) { name = ''; }
        }
        if (name.length > 60) name = name.substring(0, 57) + '…';
        if (item.band !== undefined && item.kv !== undefined) {
            var kv = item.kv > 0 ? ' · ' + formatKv(item.kv) + ' kV' : '';
            return (name ? name : 'Bus') + kv;
        }
        if (item.type) return name ? item.type + ': ' + name : item.type;
        return name;
    };

    Navigator.prototype.hideTip = function () {
        if (this.tip) this.tip.style.display = 'none';
    };

    // ------------------------------------------------------------------------------------
    // Start-up: wait for the editor
    // ------------------------------------------------------------------------------------

    var instance = null;

    function getUi() {
        var app = window.App;
        return app && (app._editorUi || app._instance) || null;
    }

    function start() {
        var ui = getUi();
        if (!ui || !ui.editor || !ui.editor.graph || !ui.editor.graph.container || !window.mxUtils) return false;
        if (ui.editor.chromeless && !ui.editor.editable) return true;  // viewer pages: no map
        if (!instance) {
            try {
                instance = new Navigator(ui);
            } catch (e) {
                console.warn('Electrisim navigator map could not start:', e);
            }
        }
        return true;
    }

    window.ElectrisimNavigatorMap = {
        get: function () { return instance; },
        show: function () { if (instance) instance.setMode('show'); },
        hide: function () { if (instance) instance.setMode('hide'); },
        auto: function () { if (instance) instance.setMode('auto'); },
        // for tests
        _bandIndex: bandIndex,
        _legendEntries: legendEntries,
        _clampWidth: clampWidth,
        _mapHeight: mapHeight,
        _fitTransform: fitTransform,
        _parseKv: parseKv,
        _BANDS: BANDS
    };

    if (typeof document !== 'undefined' && document.body && typeof window.setInterval === 'function') {
        if (!start()) {
            var tries = 0;
            var timer = window.setInterval(function () {
                tries++;
                if (start() || tries > 600) window.clearInterval(timer);
            }, 250);
        }
    }
})();
