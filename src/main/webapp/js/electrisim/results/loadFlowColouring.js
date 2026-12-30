/**
 * Soft voltage heat map over the diagram after load flow (PowerFactory-style colouring).
 */
(function () {
    'use strict';

    if (typeof window === 'undefined') return;

    var CANVAS_ID = 'electrisim-loadflow-colour-overlay';
    var LS_KEY = 'electrisimColourDiagram';

    var active = {
        graph: null,
        dataJson: null,
        canvas: null,
        scrollHandler: null,
        cells: null,
        frame: 0
    };
    var clouds = {}; // colour -> its cloud, drawn once

    function readPref() {
        try { return localStorage.getItem(LS_KEY) === '1'; } catch (_) { return false; }
    }

    function savePref(on) {
        try { localStorage.setItem(LS_KEY, on ? '1' : '0'); } catch (_) { /* ignore */ }
    }

    function voltageRgb(vm) {
        var d = Math.abs(Number(vm) - 1);
        if (!isFinite(d)) return [160, 170, 160];
        // The colours of the busbars (utils/studyColours.js): normal up to 5 %, near the limit up to 10 %, over it beyond.
        var stops = [
            [0.03, [31, 144, 89]],
            [0.05, [150, 178, 60]],
            [0.065, [232, 150, 12]],
            [0.09, [232, 120, 12]],
            [0.105, [184, 16, 28]]
        ];
        if (d <= stops[0][0]) return stops[0][1];
        var last = stops[stops.length - 1];
        if (d >= last[0]) return last[1];
        var i;
        for (i = 1; i < stops.length; i++) {
            if (d <= stops[i][0]) {
                var lo = stops[i - 1];
                var hi = stops[i];
                var t = (d - lo[0]) / (hi[0] - lo[0]);
                return [
                    lo[1][0] + (hi[1][0] - lo[1][0]) * t,
                    lo[1][1] + (hi[1][1] - lo[1][1]) * t,
                    lo[1][2] + (hi[1][2] - lo[1][2]) * t
                ];
            }
        }
        return last[1];
    }

    function resolveCell(graph, row) {
        if (typeof window.buildGraphCellLookupMap !== 'function' ||
            typeof window.resolveGraphCellForResult !== 'function') return null;
        try {
            var map = window.__electrisimLfColourLookup;
            if (!map) map = window.buildGraphCellLookupMap(graph);
            return window.resolveGraphCellForResult(map, row, graph);
        } catch (_) {
            return null;
        }
    }

    function busViewPoint(graph, cell) {
        var state = graph.view && graph.view.getState(cell);
        if (!state) return null;
        var c = graph.container;
        return {
            x: state.x + state.width / 2 - (c.scrollLeft || 0),
            y: state.y + state.height / 2 - (c.scrollTop || 0)
        };
    }

    /** The busbars of the results with their voltage: looked up once, not at every scroll. */
    function busCells(graph, data) {
        if (!active.cells) {
            active.cells = [];
            (data.busbars || data.buses || []).forEach(function (row) {
                var vm = Number(row.vm_pu);
                var cell = isFinite(vm) && resolveCell(graph, row);
                if (cell) active.cells.push({ cell: cell, vm: vm });
            });
        }
        return active.cells;
    }

    function cloudOf(vm, radius, dpr) {
        var rgb = voltageRgb(vm).map(Math.round).join(',');
        var key = rgb + '|' + dpr;
        if (!clouds[key]) {
            var cloud = document.createElement('canvas');
            cloud.width = cloud.height = Math.ceil(2 * radius * dpr);
            var ctx = cloud.getContext('2d');
            ctx.scale(dpr, dpr);
            var g = ctx.createRadialGradient(radius, radius, radius * 0.08, radius, radius, radius);
            g.addColorStop(0, 'rgba(' + rgb + ',0.55)');
            g.addColorStop(0.55, 'rgba(' + rgb + ',0.28)');
            g.addColorStop(1, 'rgba(' + rgb + ',0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 2 * radius, 2 * radius);
            clouds[key] = cloud;
        }
        return clouds[key];
    }

    function ensureCanvas() {
        var existing = document.getElementById(CANVAS_ID);
        if (existing) return existing;
        var canvas = document.createElement('canvas');
        canvas.id = CANVAS_ID;
        canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:9984;';
        document.body.appendChild(canvas);
        return canvas;
    }

    function removeCanvas() {
        var el = document.getElementById(CANVAS_ID);
        if (el && el.parentNode) el.parentNode.removeChild(el);
    }

    function paint() {
        var graph = active.graph;
        var data = active.dataJson;
        if (!graph || !graph.container || !data) return;
        var canvas = ensureCanvas();
        active.canvas = canvas;
        var rect = graph.container.getBoundingClientRect();
        var w = Math.max(1, Math.round(rect.width));
        var h = Math.max(1, Math.round(rect.height));
        var dpr = window.devicePixelRatio || 1;
        canvas.style.left = rect.left + 'px';
        canvas.style.top = rect.top + 'px';
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        var ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        var radius = 110;
        busCells(graph, data).forEach(function (bus) {
            var pt = busViewPoint(graph, bus.cell);
            if (!pt) return;
            if (pt.x < -radius || pt.y < -radius || pt.x > w + radius || pt.y > h + radius) return;
            ctx.drawImage(cloudOf(bus.vm, radius, dpr), pt.x - radius, pt.y - radius, 2 * radius, 2 * radius);
        });
    }

    function detach() {
        if (active.scrollHandler) {
            if (active.graph && active.graph.container) {
                active.graph.container.removeEventListener('scroll', active.scrollHandler);
            }
            window.removeEventListener('resize', active.scrollHandler);
        }
        active.scrollHandler = null;
        if (active.frame) cancelAnimationFrame(active.frame);
        active.frame = 0;
    }

    function stopLoadFlowDiagramColour() {
        detach();
        removeCanvas();
        active.canvas = null;
        active.graph = null;
        active.dataJson = null;
        active.cells = null;
        try { delete window.__electrisimLfColourLookup; } catch (_) { window.__electrisimLfColourLookup = null; }
    }

    function bind(graph) {
        detach();
        active.scrollHandler = function () {
            if (active.frame) return;
            active.frame = requestAnimationFrame(function () {
                active.frame = 0;
                paint();
            });
        };
        if (graph.container) graph.container.addEventListener('scroll', active.scrollHandler, { passive: true });
        window.addEventListener('resize', active.scrollHandler);
    }

    function startLoadFlowDiagramColour(graph, resultJson, enabled) {
        var on = enabled === undefined ? readPref() : !!enabled;
        savePref(on);
        stopLoadFlowDiagramColour();
        if (!graph || !resultJson) {
            return;
        }
        active.graph = graph;
        active.dataJson = resultJson;
        if (typeof window.buildGraphCellLookupMap === 'function') {
            try { window.__electrisimLfColourLookup = window.buildGraphCellLookupMap(graph); } catch (_) { /* ignore */ }
        }
        if (!on) return;
        bind(graph);
        paint();
    }

    function setLoadFlowDiagramColour(on) {
        savePref(!!on);
        if (!on) {
            detach();
            removeCanvas();
            active.canvas = null;
            return;
        }
        if (active.graph && active.dataJson) {
            bind(active.graph);
            paint();
        }
    }

    window.startLoadFlowDiagramColour = startLoadFlowDiagramColour;
    window.stopLoadFlowDiagramColour = stopLoadFlowDiagramColour;
    window.setLoadFlowDiagramColour = setLoadFlowDiagramColour;
    window.readSavedColourDiagram = readPref;
    window.repaintLoadFlowDiagramColour = paint;
})();
