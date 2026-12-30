/**
 * Animated P / Q power-flow markers on the diagram after load flow (SVG overlay, not mxGraph cells).
 */
(function () {
    'use strict';

    if (typeof window === 'undefined') return;

    var FLOW_EPS = 0.001;
    var COLOR_P = '#F9A825';
    var COLOR_Q = '#1565C0';
    var OVERLAY_ID = 'electrisim-loadflow-animation-overlay';
    var LS_KEY = 'electrisimAnimatePowerFlow';
    var MOST_BRANCHES = 250;

    var active = {
        raf: null,
        graph: null,
        branches: [],
        svg: null,
        phaseP: 0,
        phaseQ: 0,
        lastTs: 0,
        visibleHandler: null,
        scrollHandler: null
    };

    function savePref(on) {
        try {
            localStorage.setItem(LS_KEY, on ? '1' : '0');
        } catch (_) { /* ignore */ }
    }

    function readPref() {
        try {
            return localStorage.getItem(LS_KEY) === '1';
        } catch (_) {
            return false;
        }
    }

    function clamp01(t) {
        return t < 0 ? 0 : (t > 1 ? 1 : t);
    }

    function scaleMag(val, maxAbs) {
        var v = Math.abs(Number(val));
        var mx = Math.abs(Number(maxAbs));
        if (!isFinite(v) || !isFinite(mx) || mx <= 0) return 0.5;
        return Math.sqrt(clamp01(v / mx));
    }

    function isLineBranch(cell) {
        return Boolean(cell && cell.style && cell.style.indexOf('shapeELXXX=Line') >= 0);
    }

    function isLineVertex(cell) {
        return isLineBranch(cell) && !cell.edge;
    }

    function cellSemanticId(c) {
        if (!c) return '';
        return String(c.mxObjectId || '').replace('#', '_');
    }

    function findBusBySemanticId(model, semanticId) {
        if (!model || !semanticId) return null;
        var root = model.getRoot && model.getRoot();
        if (!root) return null;
        var found = null;
        function visit(cell) {
            if (!cell || found) return;
            if (cellSemanticId(cell) === semanticId) {
                found = cell;
                return;
            }
            var n = cell.getChildCount ? cell.getChildCount() : 0;
            for (var i = 0; i < n; i++) visit(model.getChildAt(cell, i));
        }
        visit(root);
        return found;
    }

    function busCenter(graph, busCell) {
        if (graph && graph.view && busCell) {
            var st = graph.view.getState(busCell);
            if (st) return { x: st.x + st.width / 2, y: st.y + st.height / 2 };
        }
        if (!busCell || !busCell.geometry) return null;
        return {
            x: busCell.geometry.x + (busCell.geometry.width || 0) / 2,
            y: busCell.geometry.y + (busCell.geometry.height || 0) / 2
        };
    }

    function edgePathPoints(graph, edge) {
        var state = graph.view && graph.view.getState(edge);
        if (!state || !state.absolutePoints || state.absolutePoints.length < 2) return null;
        var pts = [];
        for (var i = 0; i < state.absolutePoints.length; i++) {
            var p = state.absolutePoints[i];
            pts.push({ x: p.x, y: p.y });
        }
        return pts;
    }

    function lineVertexPathPoints(graph, branchCell, model, dirInfo) {
        if (!dirInfo) return null;
        var fromCell = findBusBySemanticId(model, dirInfo.flowFromId);
        var toCell = findBusBySemanticId(model, dirInfo.flowToId);
        var a = busCenter(graph, fromCell);
        var b = busCenter(graph, toCell);
        if (a && b) return [a, b];
        var st = graph.view && graph.view.getState(branchCell);
        if (st) {
            return [
                { x: st.x + st.width / 2, y: st.y + st.height / 2 },
                { x: st.x + st.width / 2, y: st.y + st.height / 2 }
            ];
        }
        return null;
    }

    function branchPathPoints(graph, branchCell, model, dirInfo) {
        if (!branchCell || !graph) return null;
        if (branchCell.edge) return edgePathPoints(graph, branchCell);
        if (isLineVertex(branchCell)) return lineVertexPathPoints(graph, branchCell, model, dirInfo);
        var edges = branchCell.edges;
        if (edges && edges.length) {
            var e = edges[0];
            if (e && e.edge) return edgePathPoints(graph, e);
        }
        var st = graph.view && graph.view.getState(branchCell);
        if (st && st.absolutePoints && st.absolutePoints.length >= 2) {
            return edgePathPoints(graph, branchCell);
        }
        return lineVertexPathPoints(graph, branchCell, model, dirInfo);
    }

    function pathLength(pts) {
        var len = 0;
        for (var i = 1; i < pts.length; i++) {
            len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        }
        return len;
    }

    function pointAtDistance(pts, dist) {
        if (!pts || pts.length < 2) return null;
        var total = pathLength(pts);
        if (total <= 0) return { x: pts[0].x, y: pts[0].y, angle: 0 };
        var d = dist % total;
        if (d < 0) d += total;
        var acc = 0;
        for (var i = 1; i < pts.length; i++) {
            var dx = pts[i].x - pts[i - 1].x;
            var dy = pts[i].y - pts[i - 1].y;
            var seg = Math.hypot(dx, dy);
            if (acc + seg >= d || i === pts.length - 1) {
                var t = seg > 0 ? (d - acc) / seg : 0;
                t = Math.max(0, Math.min(1, t));
                return {
                    x: pts[i - 1].x + dx * t,
                    y: pts[i - 1].y + dy * t,
                    angle: Math.atan2(dy, dx)
                };
            }
            acc += seg;
        }
        var last = pts[pts.length - 1];
        var prev = pts[pts.length - 2];
        return {
            x: last.x,
            y: last.y,
            angle: Math.atan2(last.y - prev.y, last.x - prev.x)
        };
    }

    function reversePath(pts) {
        return pts.slice().reverse();
    }

    function resolveCell(graph, row) {
        if (typeof window.buildGraphCellLookupMap !== 'function' ||
            typeof window.resolveGraphCellForResult !== 'function') {
            return null;
        }
        try {
            var map = window.__electrisimLfAnimLookup;
            if (!map) map = window.buildGraphCellLookupMap(graph);
            return window.resolveGraphCellForResult(map, row, graph);
        } catch (_) {
            return null;
        }
    }

    function branchDrawableCell(graph, resultCell) {
        if (!resultCell) return null;
        if (resultCell.edge) return resultCell;
        if (isLineBranch(resultCell)) return resultCell;
        var edges = graph.getEdges && graph.getEdges(resultCell);
        if (edges && edges.length) return edges[0];
        return resultCell;
    }

    function isBusCell(cell) {
        var st = cell && cell.style ? String(cell.style) : '';
        return st.indexOf('shapeELXXX=Bus') >= 0 || st.indexOf('mxgraph.electrical.transmission.busbar') >= 0;
    }

    function busVnKv(cell) {
        var v = cell && cell.value;
        if (!v) return NaN;
        var raw = null;
        if (typeof v.getAttribute === 'function') raw = v.getAttribute('vn_kv');
        if ((raw === null || raw === undefined) && v.attributes) {
            for (var i = 0; i < v.attributes.length; i++) {
                if (v.attributes[i].nodeName === 'vn_kv') raw = v.attributes[i].nodeValue;
            }
        }
        var n = parseFloat(raw);
        return isFinite(n) ? n : NaN;
    }

    /** The busbar at the far end of a transformer edge (a bus child resolves to its bus). */
    function farBusOfEdge(edge, trafoCell) {
        if (!edge) return null;
        var other = edge.source === trafoCell ? edge.target : edge.source;
        if (!other || other === trafoCell) return null;
        if (isBusCell(other)) return other;
        if (other.parent && isBusCell(other.parent)) return other.parent;
        return null;
    }

    /**
     * Two-winding transformer edges with the side (HV / LV) of the busbar each one reaches.
     * Same rule as loadFlow.js getTransformerConnections: higher vn_kv is HV, otherwise the
     * first connected busbar is HV.
     */
    function trafoBusEdges(graph, trafoCell) {
        var edges = (graph.getEdges && graph.getEdges(trafoCell)) || trafoCell.edges || [];
        var found = [];
        var seen = {};
        for (var i = 0; i < edges.length; i++) {
            var bus = farBusOfEdge(edges[i], trafoCell);
            if (!bus) continue;
            var key = String(bus.id);
            if (seen[key]) continue;
            seen[key] = true;
            found.push({ edge: edges[i], bus: bus });
        }
        if (found.length < 2) return [];
        found = found.slice(0, 2);
        var vA = busVnKv(found[0].bus);
        var vB = busVnKv(found[1].bus);
        var aIsHv = !(isFinite(vA) && isFinite(vB) && vA !== vB) || vA > vB;
        found[0].isHv = aIsHv;
        found[1].isHv = !aIsHv;
        return found;
    }

    /**
     * Re-express transformer terminal results (p/q at HV and LV) in the orientation of one
     * drawn edge (source → target). One end of the edge is the transformer symbol, the other
     * a busbar: the busbar end carries that winding's terminal power, the transformer end the
     * opposite winding's (the transformer passes it through).
     */
    function orientTrafoRowToEdge(row, farBusIsHv, edgeSourceIsFarBus) {
        function num(k) {
            var v = Number(row && row[k]);
            return isFinite(v) ? v : 0;
        }
        var pBus = farBusIsHv ? num('p_hv_mw') : num('p_lv_mw');
        var pOther = farBusIsHv ? num('p_lv_mw') : num('p_hv_mw');
        var qBus = farBusIsHv ? num('q_hv_mvar') : num('q_lv_mvar');
        var qOther = farBusIsHv ? num('q_lv_mvar') : num('q_hv_mvar');
        if (edgeSourceIsFarBus) {
            return { p_from_mw: pBus, p_to_mw: pOther, q_from_mvar: qBus, q_to_mvar: qOther };
        }
        return { p_from_mw: pOther, p_to_mw: pBus, q_from_mvar: qOther, q_to_mvar: qBus };
    }

    function maxAbsFromRows(rows, keys) {
        var max = 0;
        (rows || []).forEach(function (row) {
            keys.forEach(function (k) {
                var v = Math.abs(Number(row[k]));
                if (isFinite(v) && v > max) max = v;
            });
        });
        return max;
    }

    function collectBranchSpecs(graph, dataJson) {
        if (!window.resolveBranchFlowDirection) return [];
        var model = graph.getModel();
        var lines = dataJson.lines || [];
        var trafos = dataJson.transformers || [];
        var switches = dataJson.switches || [];
        var maxP = maxAbsFromRows(lines.concat(trafos).concat(switches), ['p_from_mw', 'p_to_mw', 'p_hv_mw', 'p_lv_mw']);
        var maxQ = maxAbsFromRows(lines.concat(trafos).concat(switches), ['q_from_mvar', 'q_to_mvar', 'q_hv_mvar', 'q_lv_mvar']);

        var specs = [];

        function addRow(row, opts) {
            opts = opts || {};
            var branchCell = opts.branchCell;
            if (!branchCell) {
                var resultCell = resolveCell(graph, row);
                if (!resultCell) return;
                branchCell = branchDrawableCell(graph, resultCell);
            }
            if (!branchCell) return;

            var pDir = window.resolveBranchFlowDirection(row, branchCell, model, {
                pFromKey: opts.pFromKey || 'p_from_mw',
                pToKey: opts.pToKey || 'p_to_mw',
                getEndpointsFn: opts.getEndpointsFn
            });
            var qDir = window.resolveBranchFlowDirection(row, branchCell, model, {
                pFromKey: opts.qFromKey || 'q_from_mvar',
                pToKey: opts.qToKey || 'q_to_mvar',
                getEndpointsFn: opts.getEndpointsFn
            });

            var pMag = pDir && pDir.hasFlow ? Number(pDir.pMw) : 0;
            var qMag = 0;
            var qKind = 'inductive';
            if (qDir && qDir.hasFlow) {
                var qFrom = Number(row[opts.qFromKey || 'q_from_mvar']);
                var qTo = Number(row[opts.qToKey || 'q_to_mvar']);
                if (!isFinite(qFrom)) qFrom = 0;
                if (!isFinite(qTo)) qTo = 0;
                qMag = Math.abs(qFrom) >= Math.abs(qTo) ? Math.abs(qFrom) : Math.abs(qTo);
                qKind = reactiveKind(qFrom, qTo);
            }

            if (pMag < FLOW_EPS && qMag < FLOW_EPS) return;

            var pathFwd = branchPathPoints(graph, branchCell, model, pDir);
            if (!pathFwd || pathFwd.length < 2) return;

            specs.push({
                branchCell: branchCell,
                pathFwd: pathFwd,
                pDir: pDir,
                qDir: qDir,
                pMag: pMag,
                qMag: qMag,
                qKind: qKind,
                pScale: scaleMag(pMag, maxP),
                qScale: scaleMag(qMag, maxQ),
                pathLen: pathLength(pathFwd)
            });
        }

        lines.forEach(function (row) { addRow(row, {}); });

        trafos.forEach(function (row) {
            // A transformer is a vertex drawn with one edge per winding. The edge endpoints
            // are (transformer, busbar), not (HV bus, LV bus), so p_hv/p_lv must be mapped
            // onto each edge by which busbar it reaches; otherwise the arrows run backwards
            // whenever the edge points from the transformer to the HV busbar.
            var trafoCell = resolveCell(graph, row);
            var sides = trafoCell && !trafoCell.edge ? trafoBusEdges(graph, trafoCell) : [];
            if (sides.length === 2) {
                sides.forEach(function (s) {
                    var edgeRow = orientTrafoRowToEdge(row, s.isHv, s.edge.source !== trafoCell);
                    addRow(edgeRow, { branchCell: s.edge });
                });
                return;
            }
            addRow(row, {
                pFromKey: 'p_hv_mw',
                pToKey: 'p_lv_mw',
                qFromKey: 'q_hv_mvar',
                qToKey: 'q_lv_mvar'
            });
        });

        switches.forEach(function (row) {
            if (row.closed === false || row.closed === 'false') return;
            addRow(row, {});
        });

        return specs;
    }

    function chevronPolygon(size) {
        var h = size;
        var w = size * 1.35;
        return (w / 2) + ',0 ' + (-w / 2) + ',-' + (h / 2) + ' ' + (-w / 2) + ',' + (h / 2);
    }

    function toClientPoint(graph, x, y) {
        var c = graph.container;
        if (!c) return { x: x, y: y };
        var rect = c.getBoundingClientRect();
        return {
            x: rect.left + x - (c.scrollLeft || 0),
            y: rect.top + y - (c.scrollTop || 0)
        };
    }

    /** +Q balance: branch absorbs reactive power (inductive). −Q: branch supplies it (capacitive). */
    function reactiveKind(qFrom, qTo) {
        var balance = (Number(qFrom) || 0) + (Number(qTo) || 0);
        return balance >= 0 ? 'inductive' : 'capacitive';
    }

    function appendReactiveGlyph(g, kind, size, color) {
        if (kind !== 'inductive' && kind !== 'capacitive') return;
        var back = -(size * 1.35) / 2;
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', color);
        path.setAttribute('stroke-width', '1.6');
        path.setAttribute('stroke-linecap', 'round');
        if (kind === 'inductive') {
            var s = Math.max(2.2, size * 0.32);
            var x0 = back - s * 4.2;
            path.setAttribute('d',
                'M ' + x0 + ',0' +
                ' a ' + s + ',' + s + ' 0 1 0 ' + (s * 2) + ',0' +
                ' a ' + s + ',' + s + ' 0 1 0 ' + (s * 2) + ',0');
        } else {
            var h = Math.max(3.2, size * 0.42);
            var x1 = back - size * 0.85;
            var x2 = back - size * 0.35;
            path.setAttribute('d',
                'M ' + x1 + ',' + (-h) + ' L ' + x1 + ',' + h +
                ' M ' + x2 + ',' + (-h) + ' L ' + x2 + ',' + h);
        }
        g.appendChild(path);
    }

    function drawChevron(svg, x, y, angle, color, size, sideOffset, kind) {
        var g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        var ox = 0;
        var oy = 0;
        if (sideOffset) {
            ox = Math.cos(angle + Math.PI / 2) * sideOffset;
            oy = Math.sin(angle + Math.PI / 2) * sideOffset;
        }
        g.setAttribute('transform', 'translate(' + (x + ox) + ',' + (y + oy) + ') rotate(' + (angle * 180 / Math.PI) + ')');
        var poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        poly.setAttribute('points', chevronPolygon(size));
        poly.setAttribute('fill', color);
        poly.setAttribute('stroke', color);
        poly.setAttribute('stroke-width', '0.5');
        poly.setAttribute('opacity', '0.92');
        g.appendChild(poly);
        appendReactiveGlyph(g, kind, size, color);
        svg.appendChild(g);
    }

    function pathForDirection(pathFwd, dirInfo) {
        if (!dirInfo || !dirInfo.hasFlow) return pathFwd;
        if (dirInfo.reversed) return reversePath(pathFwd);
        return pathFwd;
    }

    function ensureOverlay() {
        var existing = document.getElementById(OVERLAY_ID);
        if (existing && existing.parentNode === document.body) return existing;
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.id = OVERLAY_ID;
        svg.setAttribute('aria-hidden', 'true');
        svg.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;overflow:hidden;z-index:2;';
        document.body.appendChild(svg);
        return svg;
    }

    function fitOverlayToDiagram(graph) {
        var svg = active.svg;
        var container = graph && graph.container;
        if (!svg || !container) return { x: 0, y: 0 };
        var rect = container.getBoundingClientRect();
        svg.style.left = rect.left + 'px';
        svg.style.top = rect.top + 'px';
        svg.style.width = Math.max(0, rect.width) + 'px';
        svg.style.height = Math.max(0, rect.height) + 'px';
        return { x: rect.left, y: rect.top };
    }

    function chevronMark(color, kind) {
        var tail = '';
        if (kind === 'inductive') {
            tail = '<path d="M2,11 a3,3 0 1 0 6,0 a3,3 0 1 0 6,0" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linecap="round"/>';
        } else if (kind === 'capacitive') {
            tail = '<path d="M6,6 L6,16 M10,6 L10,16" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linecap="round"/>';
        }
        return '<svg class="lf-mark" viewBox="0 0 44 22" aria-hidden="true">' + tail +
            '<polygon points="36,11 18,4 18,18" fill="' + color + '"/></svg>';
    }

    /** The bar at the bottom shows the switches and what the arrows mean (statusBar/statusBar.js). */
    function tell() {
        if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('electrisimLoadFlowView'));
    }

    // Also drops the arrows that wait to be drawn, so once is enough
    function removeStaticArrows(graph) {
        if (!graph || typeof window.clearFlowArrows !== 'function') return;
        window.clearFlowArrows(graph);
    }

    function setAnimationRunning(on) {
        savePref(!!on);
        if (!on) {
            if (active.raf) cancelAnimationFrame(active.raf);
            active.raf = null;
            removeOverlay();
            active.svg = null;
            removeStaticArrows(active.graph);
            tell();
            return;
        }
        if (!active.graph || !active.dataJson) return;
        active.svg = ensureOverlay();
        active.branchCache = null;
        active.lastTs = 0;
        if (!active.raf) active.raf = requestAnimationFrame(paintFrame);
        tell();
    }

    function removeOverlay() {
        var el = document.getElementById(OVERLAY_ID);
        if (el && el.parentNode) el.parentNode.removeChild(el);
    }

    function detachListeners() {
        if (active.visibleHandler) {
            document.removeEventListener('visibilitychange', active.visibleHandler);
            active.visibleHandler = null;
        }
        if (active.scrollHandler && active.graph && active.graph.container) {
            active.graph.container.removeEventListener('scroll', active.scrollHandler);
        }
        active.scrollHandler = null;
    }

    function svgPathNode(graph, cell) {
        var state = graph.view && graph.view.getState(cell);
        if (!state || !state.shape || !state.shape.node) return null;
        var node = state.shape.node;
        if (typeof node.getTotalLength === 'function') return node;
        if (node.querySelector) {
            var path = node.querySelector('path');
            if (path && typeof path.getTotalLength === 'function') return path;
        }
        return null;
    }

    function screenOf(pathNode, ctm, distance) {
        var p = pathNode.getPointAtLength(distance);
        return new DOMPoint(p.x, p.y).matrixTransform(ctm);
    }

    function terminalScreenCenter(graph, cell) {
        if (!graph || !graph.view || !cell) return null;
        var state = graph.view.getState(cell);
        if (!state) return null;
        if (state.shape && state.shape.node && state.shape.node.getBoundingClientRect) {
            var rect = state.shape.node.getBoundingClientRect();
            if (rect.width > 0 || rect.height > 0) {
                return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
            }
        }
        return toClientPoint(graph, state.x + state.width / 2, state.y + state.height / 2);
    }

    /** True when path length increases from the edge source toward the target. */
    function pathRunsSourceToTarget(graph, cell, pathNode) {
        if (!cell || !cell.source || !cell.target || !pathNode) return true;
        var src = terminalScreenCenter(graph, cell.source);
        var tgt = terminalScreenCenter(graph, cell.target);
        var ctm = pathNode.getScreenCTM();
        if (!src || !tgt || !ctm || typeof DOMPoint === 'undefined') return true;
        var len = pathNode.getTotalLength();
        if (!(len > 1)) return true;
        var a = screenOf(pathNode, ctm, 0);
        var b = screenOf(pathNode, ctm, len);
        var withFlow = Math.hypot(a.x - src.x, a.y - src.y) + Math.hypot(b.x - tgt.x, b.y - tgt.y);
        var against = Math.hypot(a.x - tgt.x, a.y - tgt.y) + Math.hypot(b.x - src.x, b.y - src.y);
        return withFlow <= against;
    }

    var stops = new WeakMap(); // path -> { d, len, points }

    /**
     * The course of a drawn path, as points at equal distances. To ask the browser for a point of a path takes long; so it
     * is asked once, until the path is drawn anew.
     */
    function courseOf(pathNode) {
        var d = pathNode.getAttribute('d');
        var known = stops.get(pathNode);
        if (known && known.d === d) return known;
        var len = pathNode.getTotalLength();
        var n = Math.max(8, Math.min(160, Math.ceil(len / 6)));
        var points = [];
        for (var i = 0; len > 1 && i <= n; i++) points.push(pathNode.getPointAtLength(len * i / n));
        known = { d: d, len: len, points: points };
        stops.set(pathNode, known);
        return known;
    }

    function pointOnCourse(course, distance, ctm) {
        var at = Math.max(0, Math.min(1, distance / course.len)) * (course.points.length - 1);
        var i = Math.min(Math.floor(at), course.points.length - 2);
        var a = course.points[i];
        var b = course.points[i + 1];
        var x = a.x + (b.x - a.x) * (at - i);
        var y = a.y + (b.y - a.y) * (at - i);
        return { x: ctm.a * x + ctm.c * y + ctm.e, y: ctm.b * x + ctm.d * y + ctm.f };
    }

    /** ctm: the matrix of the path to the screen, the same for all its arrows. */
    function screenPointOnPath(course, fraction, motionSign, ctm) {
        var len = course.len;
        if (!(len > 1)) return null;
        var f = ((fraction % 1) + 1) % 1;
        var d = f * len;
        var step = (motionSign < 0 ? -1 : 1) * Math.min(10, Math.max(4, len * 0.015));
        var d2 = d + step;
        if (d2 < 0) d2 += len;
        if (d2 > len) d2 -= len;
        if (!ctm) return null;
        var s1 = pointOnCourse(course, d, ctm);
        var s2 = pointOnCourse(course, d2, ctm);
        return {
            x: s1.x,
            y: s1.y,
            angle: Math.atan2(s2.y - s1.y, s2.x - s1.x),
            len: len
        };
    }

    /**
     * The branches that get arrows in this frame: those on the screen, and of very many those that carry most. All of a
     * large network at every frame would leave the browser no time for anything else.
     */
    function branchesOnScreen(graph, specs) {
        var c = graph.container;
        var x0 = c.scrollLeft || 0;
        var y0 = c.scrollTop || 0;
        var x1 = x0 + c.clientWidth;
        var y1 = y0 + c.clientHeight;
        var seen = specs.filter(function (spec) {
            var st = graph.view.getState(spec.branchCell);
            // A line that is a vertex runs between its busbars, beyond its own box
            if (!st || !st.absolutePoints) return true;
            return st.x <= x1 && st.x + st.width >= x0 && st.y <= y1 && st.y + st.height >= y0;
        });
        if (seen.length <= MOST_BRANCHES) return seen;
        return seen.sort(function (a, b) { return b.pScale - a.pScale; }).slice(0, MOST_BRANCHES);
    }

    function paintFrame(ts) {
        if (!active.graph || !active.svg) {
            active.raf = null;
            return;
        }
        var graph = active.graph;
        if (graph.getModel && !graph.getModel().cells) {
            stopLoadFlowPowerAnimation();
            return;
        }

        if (document.hidden) {
            active.lastTs = ts;
            active.raf = requestAnimationFrame(paintFrame);
            return;
        }

        var dt = active.lastTs ? Math.min(48, ts - active.lastTs) : 16;
        active.lastTs = ts;
        active.phaseP += dt * 0.00028;
        active.phaseQ += dt * 0.00024;

        try {
            var origin = fitOverlayToDiagram(graph);
            var scrolled = { x: graph.container.scrollLeft || 0, y: graph.container.scrollTop || 0 };
            // The arrows are put into the page together: a change of the page before each measurement lays it out each time
            var layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

            var model = graph.getModel();
            // Without any branch it is tried again, but not at every frame
            if (!active.branchCache || (!active.branchCache.length && ts - active.collected > 1000)) {
                active.collected = ts;
                active.branchCache = collectBranchSpecs(graph, active.dataJson || {});
            }

            branchesOnScreen(graph, active.branchCache).forEach(function (spec) {
                if (!model.contains(spec.branchCell)) return;
                var pathNode = svgPathNode(graph, spec.branchCell);
                var course = pathNode ? courseOf(pathNode) : null;
                var pathLen = course ? course.len : 0;
                var ctm = pathNode ? pathNode.getScreenCTM() : null;
                if (pathNode && spec.pathForward == null) {
                    spec.pathForward = pathRunsSourceToTarget(graph, spec.branchCell, pathNode);
                }

                function drawFlow(mag, scale, color, phase, reversed, side, kind) {
                    if (mag < FLOW_EPS) return;
                    var count = 3;
                    var speed = 0.12 + scale * 0.16;
                    var travel = ((phase * speed) % 1 + 1) % 1;
                    var i;
                    if (pathNode && pathLen > 8) {
                        var moveWithPath = (!reversed) === (spec.pathForward !== false);
                        count = Math.max(2, Math.min(5, Math.floor(pathLen / 80)));
                        var size = 7 + scale * 7;
                        for (i = 0; i < count; i++) {
                            var frac = (travel + i / count) % 1;
                            if (!moveWithPath) frac = 1 - frac;
                            var sp = screenPointOnPath(course, frac, moveWithPath ? 1 : -1, ctm);
                            if (sp) drawChevron(layer, sp.x - origin.x, sp.y - origin.y, sp.angle, color, size, side, kind);
                        }
                        return;
                    }
                    var fresh = branchPathPoints(graph, spec.branchCell, model, spec.pDir);
                    if (!fresh || fresh.length < 2) fresh = spec.pathFwd;
                    if (!fresh || fresh.length < 2) return;
                    var poly = reversed ? reversePath(fresh) : fresh;
                    var len = pathLength(poly);
                    if (len <= 8) return;
                    count = Math.max(2, Math.min(5, Math.floor(len / 70)));
                    for (i = 0; i < count; i++) {
                        var pt = pointAtDistance(poly, ((travel + i / count) % 1) * len);
                        if (!pt) continue;
                        drawChevron(layer, pt.x - scrolled.x, pt.y - scrolled.y, pt.angle, color, 7 + scale * 7, side, kind);
                    }
                }

                drawFlow(spec.pMag, spec.pScale, COLOR_P, active.phaseP, !!(spec.pDir && spec.pDir.reversed), -7);
                drawFlow(spec.qMag, spec.qScale, COLOR_Q, active.phaseQ, !!(spec.qDir && spec.qDir.reversed), 7, spec.qKind);
            });
            active.svg.replaceChildren(layer);
        } catch (err) {
            console.warn('Load flow animation frame skipped:', err);
        }

        active.raf = requestAnimationFrame(paintFrame);
    }

    function stopLoadFlowPowerAnimation() {
        if (active.raf) {
            cancelAnimationFrame(active.raf);
            active.raf = null;
        }
        detachListeners();
        removeOverlay();
        active.graph = null;
        active.branches = [];
        active.branchCache = null;
        active.dataJson = null;
        active.svg = null;
        try {
            delete window.__electrisimLfAnimLookup;
        } catch (_) {
            window.__electrisimLfAnimLookup = null;
        }
        tell();
    }

    function startLoadFlowPowerAnimation(graph, resultJson, animate) {
        if (!graph || !resultJson) return;
        stopLoadFlowPowerAnimation();
        var run = animate === undefined ? readPref() : !!animate;

        if (typeof window.buildGraphCellLookupMap === 'function') {
            try {
                window.__electrisimLfAnimLookup = window.buildGraphCellLookupMap(graph);
            } catch (_) { /* ignore */ }
        }

        active.graph = graph;
        active.dataJson = resultJson;
        active.phaseP = 0;
        active.phaseQ = 0;
        active.lastTs = 0;
        active.branchCache = null;
        if (typeof window.hideFlowConventionLegend === 'function') window.hideFlowConventionLegend();
        savePref(run);
        tell();

        active.visibleHandler = function () { /* next frame handles pause */ };
        document.addEventListener('visibilitychange', active.visibleHandler);

        active.scrollHandler = function () { /* paths refreshed each frame */ };
        if (graph.container) {
            graph.container.addEventListener('scroll', active.scrollHandler, { passive: true });
        }

        if (run) setAnimationRunning(true);
        else removeStaticArrows(graph);
    }

    window.loadFlowView = {
        isThere: function () { return !!(active.graph && active.dataJson); },
        isAnimated: function () { return !!active.svg; },
        animate: setAnimationRunning,
        isColoured: function () { return typeof window.readSavedColourDiagram === 'function' && window.readSavedColourDiagram(); },
        colour: function (on) { if (typeof window.setLoadFlowDiagramColour === 'function') window.setLoadFlowDiagramColour(on); },
        arrows: function () {
            return [
                { svg: chevronMark(COLOR_P), text: 'P', title: 'Active power: the arrows travel with it' },
                { svg: chevronMark(COLOR_Q, 'inductive'), text: 'Q', title: 'Reactive power; the coil: the branch absorbs it' },
                { svg: chevronMark(COLOR_Q, 'capacitive'), text: 'Q', title: 'Reactive power; the bars: the branch supplies it' }
            ];
        }
    };
    window.startLoadFlowPowerAnimation = startLoadFlowPowerAnimation;
    window.stopLoadFlowPowerAnimation = stopLoadFlowPowerAnimation;
    window.readSavedAnimatePowerFlow = readPref;
    // For scripts/loadflow-animation-trafo.test.js
    window.__electrisimLoadFlowAnimationInternals = {
        trafoBusEdges: trafoBusEdges,
        orientTrafoRowToEdge: orientTrafoRowToEdge,
        collectBranchSpecs: collectBranchSpecs,
        branchesOnScreen: branchesOnScreen
    };
})();
