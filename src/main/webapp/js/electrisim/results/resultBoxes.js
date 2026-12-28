import './resultFigures.js?v=6e869c75a9';
import './resultLayout.js?v=9ded2cd127';

//-----CREATION OF RESULT CELLS for ALL ELEMENTS, INCLUDING BUS AND LINE-----
// Every element connected to the network has a cell that takes the results of the studies. It is not shown before the
// first study (resultFigures.js); its place is found when there are results (resultLayout.js, placeResults below).

// Deferred: preserve original and apply override when mxGraph is available
var originalGraphAddEdge = null;


// Helper to extract custom Electrisim shape
function getShapeElxxx(style) {
    if (!style) return null;
    var match = style.match(/shapeELXXX=([^;]+)/);
    return match ? match[1] : null;
}

// Helper to detect Bus style (including DC Bus)
function isBusStyle(style) {
    if (!style) return false;
    return style.includes('shapeELXXX=Bus') ||
        style.includes('shapeELXXX=DC Bus') ||
        style.includes('shape=mxgraph.electrical.transmission.busbar');
}

// The result cell of a bus, made when the bus is dropped onto the diagram.
function createBusResultPlaceholder(graph, busCell) {
    if (!graph || !busCell) {
        console.warn('ELXXX: Cannot create Bus result placeholder - missing graph or busCell');
        return;
    }
    if (graph._elxxxSkipPlaceholders) return;
    // The cell itself decides: configureBusAttributes rewrites the bus value and drops placeholderId.
    if (keepOneBusResultBox(graph, busCell) || cellAttr(busCell, 'placeholderId')) return;
    insertEmptyResult(graph, busCell, busCell, 'ResultBus');
}

/**
 * The result box a bus already has, linked back to the bus, or null when it has none.
 * Extra boxes on the same bus (diagrams saved by older versions) are removed.
 */
function keepOneBusResultBox(graph, busCell) {
    var model = graph.getModel ? graph.getModel() : graph.model;
    var boxes = [];
    // Last child first, the order in which dedupeResultBoxes hands them to pickResultBoxToKeep.
    for (var i = model.getChildCount(busCell) - 1; i >= 0; i--) {
        var child = model.getChildAt(busCell, i);
        if (isResultPlaceholderStyle(styleOf(model, child)) && resolveResultOwner(graph, child) === busCell) {
            boxes.push(child);
        }
    }
    if (!boxes.length) return null;
    var keep = pickResultBoxToKeep(model, boxes);
    var keepId = String(keep.id);
    var linked = busCell.value && typeof busCell.value.setAttribute === 'function'
        ? cellAttr(busCell, 'placeholderId') === keepId
        : busCell.placeholderId === keepId;
    var tagged = connectedOwnerId(styleOf(model, keep)) === String(busCell.id);
    if (boxes.length === 1 && linked && tagged) return keep;

    model.beginUpdate();
    try {
        for (var j = 0; j < boxes.length; j++) {
            if (boxes[j] !== keep) model.remove(boxes[j]);
        }
        if (!tagged) writeResultBoxStyle(model, keep, 'connectedTo', String(busCell.id));
        if (busCell.value && typeof busCell.value.setAttribute === 'function') {
            busCell.value.setAttribute('placeholderId', keepId);
        } else {
            busCell.placeholderId = keepId;
        }
    } finally {
        model.endUpdate();
    }
    return keep;
}

// Make the function globally available for app.min.js
if (typeof window !== 'undefined') {
    window.createBusResultPlaceholder = createBusResultPlaceholder;
}

// What a study takes for a cell it inserts itself. How results look: resultFigures.js; where they stand: resultLayout.js.
var RESULT_BOX_STYLE = resultFigures.look('shapeELXXX=Result');

/** A result cell for an element. It shows nothing until a study writes into it. */
function insertEmptyResult(graph, parent, owner, shape) {
    var model = graph.model;
    model.beginUpdate();
    try {
        var style = resultFigures.look('shapeELXXX=' + shape + ';connectedTo=' + owner.id);
        var cell = graph.insertVertex(parent, null, resultFigures.EMPTY_TEXT, 0, 0, 40, 22, style, true);
        if (!cell) return null;
        linkResult(model, cell, owner);
        return cell;
    } catch (err) {
        console.error('ELXXX: Error creating result cell:', err);
        return null;
    } finally {
        model.endUpdate();
    }
}

/** Element and result cell know each other: connectedTo and placeholderId in the style, placeholderId on the element. */
function linkResult(model, cell, owner) {
    var id = cell.id || String(cell.mxObjectId || '').replace('#', '');
    if (!id) return '';
    writeResultBoxStyle(model, cell, 'connectedTo', String(owner.id));
    writeResultBoxStyle(model, cell, 'placeholderId', id);
    setPlaceholderId(model, owner, id);
    return id;
}

function setPlaceholderId(model, owner, id) {
    if (owner.value && typeof owner.value.setAttribute === 'function') {
        if (id) owner.value.setAttribute('placeholderId', id);
        else owner.value.removeAttribute('placeholderId');
        model.setValue(owner, owner.value);
    } else if (id) {
        owner.placeholderId = id;
    } else {
        delete owner.placeholderId;
    }
}

function cellAttr(cell, name) {
    try {
        if (cell && cell.value && typeof cell.value.getAttribute === 'function') {
            return cell.value.getAttribute(name);
        }
    } catch (e) { /* ignore */ }
    return null;
}

function edgeModelPoints(graph, edge) {
    var view = graph && graph.view;
    var state = view && view.getState && view.getState(edge);
    if (state && state.absolutePoints && state.absolutePoints.length >= 2) {
        var sc = view.scale || 1;
        var tr = view.translate || { x: 0, y: 0 };
        var abs = [];
        for (var i = 0; i < state.absolutePoints.length; i++) {
            var p = state.absolutePoints[i];
            if (!p) continue;
            abs.push({ x: p.x / sc - tr.x, y: p.y / sc - tr.y });
        }
        if (abs.length >= 2) return abs;
    }
    var pts = [];
    function centerOf(cell) {
        if (!cell || !cell.geometry || cell.geometry.relative) return null;
        var g = cell.geometry;
        return { x: g.x + (g.width || 0) / 2, y: g.y + (g.height || 0) / 2 };
    }
    var a = centerOf(edge.source);
    var b = centerOf(edge.target);
    if (a) pts.push(a);
    var geo = edge.geometry;
    if (geo && geo.points) {
        for (var j = 0; j < geo.points.length; j++) {
            if (geo.points[j]) pts.push({ x: geo.points[j].x, y: geo.points[j].y });
        }
    }
    if (b) pts.push(b);
    return pts;
}

function connectedOwnerId(style) {
    var m = String(style || '').match(/connectedTo=([^;]+)/);
    return m ? String(m[1]).trim() : '';
}

function cellById(model, id) {
    if (!model || !model.getCell || id == null || id === '') return null;
    return model.getCell(String(id)) || null;
}

function resolveResultOwner(graph, box) {
    var model = graph.getModel ? graph.getModel() : graph.model;
    if (!model || !box) return null;
    var st = (model.getStyle && model.getStyle(box)) || box.style || '';
    var tagged = cellById(model, connectedOwnerId(st));
    if (tagged && !isResultPlaceholderStyle((model.getStyle && model.getStyle(tagged)) || tagged.style || '')) {
        return tagged;
    }
    var parent = model.getParent(box) || null;
    if (parent && parent.edge && !isLineStyle((model.getStyle && model.getStyle(parent)) || parent.style || '')) {
        var ends = [parent.source, parent.target];
        for (var i = 0; i < ends.length; i++) {
            var term = ends[i];
            if (!term || term.edge) continue;
            var termStyle = (model.getStyle && model.getStyle(term)) || term.style || '';
            if (!isBusStyle(termStyle)) return term;
        }
    }
    return parent;
}

function styleOf(model, cell) {
    if (!cell) return '';
    return (model && model.getStyle && model.getStyle(cell)) || cell.style || '';
}

function styleKeyValue(style, key) {
    var parts = String(style || '').split(';');
    var i;
    for (i = 0; i < parts.length; i++) {
        var idx = parts[i].indexOf('=');
        if (idx > 0 && parts[i].slice(0, idx) === key) return parts[i].slice(idx + 1);
    }
    return '';
}

// When each box last received new study text (session only, not saved in the file).
var resultWrittenAt = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
var resultWriteSeq = 0;

function markResultWritten(box) {
    if (resultWrittenAt && box) resultWrittenAt.set(box, ++resultWriteSeq);
}

function resultWrittenSeq(box) {
    return (resultWrittenAt && box && resultWrittenAt.get(box)) || 0;
}

function writeResultBoxStyle(model, box, key, value) {
    var st = model.getStyle(box) || '';
    var next = (typeof mxUtils !== 'undefined' && mxUtils.setStyle)
        ? mxUtils.setStyle(st, key, value)
        : st;
    if (next === st && String(st).indexOf(key + '=') < 0) {
        next = st + (st && st.charAt(st.length - 1) !== ';' ? ';' : '') + key + '=' + value;
    }
    if (model.setStyle && next !== st) model.setStyle(box, next);
    return next;
}

function resultBoxIsOpen(model, box) {
    return styleKeyValue(styleOf(model, box), 'elxxxOpen') === '1';
}

/** What the last study wrote for this cell, '' before the first one. */
function resultTextOf(model, box) {
    return resultFigures.studyText(styleOf(model, box), model.getValue(box));
}

function resultBoxPlainText(model, box) {
    var v = model.getValue(box);
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (v && v.textContent) return String(v.textContent);
    return String(v);
}

/** True for text a study has just written, whatever study it was, and not yet drawn as figures. */
function isNewlyWrittenResult(model, box) {
    return resultFigures.isStudyText(resultBoxPlainText(model, box));
}

/** Somebody moved these results by hand: they stay there, also in a diagram that is opened again. */
function resultBoxUserMoved(graph, box) {
    return !!box && styleKeyValue(styleOf(graph.getModel(), box), 'elxxxHandPos') === '1';
}

function looksLikeTransformerResult(text) {
    return /P_HV\[MW\]:|P_LV\[MW\]:/.test(text) || (/HV\s+[-\d.]+/.test(text) && /LV/.test(text));
}

function cellRotation(cell) {
    var m = String((cell && cell.style) || '').match(/(?:^|;)rotation=([-\d.]+)/);
    var deg = m ? parseFloat(m[1]) : 0;
    if (!isFinite(deg)) return 0;
    deg = ((deg % 360) + 360) % 360;
    return deg;
}

/** Rotated owner footprint as drawn: same centre, swapped sides at 90/270. */
function visualOwnerSize(owner) {
    var og = owner.geometry;
    var W = og.width || 0;
    var H = og.height || 0;
    var rad = cellRotation(owner) * Math.PI / 180;
    var c = Math.abs(Math.cos(rad));
    var s = Math.abs(Math.sin(rad));
    return { w: W * c + H * s, h: W * s + H * c };
}

function absoluteResultRect(owner, box) {
    var og = owner && owner.geometry;
    var bg = box && box.geometry;
    if (!og || !bg || og.relative || owner.edge) return null;
    var cx0 = og.x + (og.width || 0) / 2;
    var cy0 = og.y + (og.height || 0) / 2;
    var rot = cellRotation(owner);
    if (box === owner) {
        var vs = visualOwnerSize(owner);
        return { x: cx0 - vs.w / 2, y: cy0 - vs.h / 2, w: vs.w, h: vs.h };
    }
    var ox = bg.offset ? bg.offset.x : 0;
    var oy = bg.offset ? bg.offset.y : 0;
    if (bg.relative) {
        var rect = {
            x: og.x + (bg.x || 0) * (og.width || 0) + ox,
            y: og.y + (bg.y || 0) * (og.height || 0) + oy,
            w: bg.width || 0,
            h: bg.height || 0
        };
        if (rot) {
            // The view turns relative children around the parent centre with the parent.
            var rad = rot * Math.PI / 180;
            var dx = rect.x + rect.w / 2 - cx0;
            var dy = rect.y + rect.h / 2 - cy0;
            rect.x = cx0 + dx * Math.cos(rad) - dy * Math.sin(rad) - rect.w / 2;
            rect.y = cy0 + dx * Math.sin(rad) + dy * Math.cos(rad) - rect.h / 2;
        }
        return rect;
    }
    return { x: bg.x + ox, y: bg.y + oy, w: bg.width || 0, h: bg.height || 0 };
}

function transformerOwnerForResult(graph, owner, box) {
    var model = graph.getModel ? graph.getModel() : graph.model;
    if (!model || !owner) return null;
    if (isTransformerStyle(styleOf(model, owner))) return owner;
    var tagged = cellById(model, connectedOwnerId((model.getStyle && model.getStyle(box)) || box.style || ''));
    if (tagged && tagged !== owner && isTransformerStyle(styleOf(model, tagged))) return tagged;
    var found = [];
    function consider(cell) {
        if (cell && found.indexOf(cell) < 0 && isTransformerStyle(styleOf(model, cell))) found.push(cell);
    }
    if (owner.edge) {
        consider(owner.source);
        consider(owner.target);
    }
    var edges = (graph.getEdges && graph.getEdges(owner)) || owner.edges || [];
    var i;
    for (i = 0; i < edges.length; i++) {
        var e = edges[i];
        if (!e) continue;
        consider(e.source === owner ? e.target : e.source);
    }
    if (!found.length) return null;
    if (found.length === 1) return found[0];
    var rect = absoluteResultRect(owner, box);
    var best = found[0];
    var bestD = Infinity;
    if (!rect) return best;
    var cx = rect.x + rect.w / 2;
    var cy = rect.y + rect.h / 2;
    for (i = 0; i < found.length; i++) {
        var g = found[i].geometry;
        if (!g || g.relative) continue;
        var dx = (g.x + (g.width || 0) / 2) - cx;
        var dy = (g.y + (g.height || 0) / 2) - cy;
        var d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = found[i]; }
    }
    return best;
}

function resultAnchorPoint(model, box) {
    var parent = model.getParent(box);
    var rect = absoluteResultRect(parent, box);
    if (rect) return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
    var g = parent && parent.geometry;
    if (g && !g.relative && !parent.edge) {
        return { x: g.x + (g.width || 0) / 2, y: g.y + (g.height || 0) / 2 };
    }
    if (parent && parent.edge) {
        function mid(cell) {
            var cg = cell && cell.geometry;
            if (!cg || cg.relative) return null;
            return { x: cg.x + (cg.width || 0) / 2, y: cg.y + (cg.height || 0) / 2 };
        }
        var a = mid(parent.source);
        var b = mid(parent.target);
        if (a && b) return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return a || b;
    }
    return null;
}

/** The element a result belongs to. Transformer results that older versions left on a bus or a lead go to the transformer. */
function resultOwner(graph, box) {
    var model = graph.getModel();
    var owner = resolveResultOwner(graph, box);
    if (!owner || isTransformerStyle(styleOf(model, owner)) || !looksLikeTransformerResult(resultTextOf(model, box))) return owner;
    return transformerOwnerForResult(graph, owner, box) || nearestTransformer(model, box) || owner;
}

function nearestTransformer(model, box) {
    var point = resultAnchorPoint(model, box);
    var best = null;
    var bestD = Infinity;
    if (!point) return null;
    allCells(model).forEach(function (cell) {
        var g = cell.geometry;
        if (cell.edge || !g || g.relative || !isTransformerStyle(styleOf(model, cell))) return;
        var dx = g.x + (g.width || 0) / 2 - point.x;
        var dy = g.y + (g.height || 0) / 2 - point.y;
        if (dx * dx + dy * dy < bestD) { bestD = dx * dx + dy * dy; best = cell; }
    });
    return best;
}

function allCells(model) {
    var out = [];
    var stack = [model.getRoot && model.getRoot()];
    while (stack.length) {
        var cell = stack.pop();
        if (!cell) continue;
        out.push(cell);
        for (var i = 0; i < model.getChildCount(cell); i++) stack.push(model.getChildAt(cell, i));
    }
    return out;
}

/**
 * A click on the results of a busbar or a symbol took hold of the busbar or the symbol first, as with any part of a group:
 * who dragged the results away moved the element. They are taken themselves.
 */
function installResultBoxGrab() {
    if (typeof mxGraphHandler === 'undefined' || mxGraphHandler.prototype._elxxxGrab) return;
    mxGraphHandler.prototype._elxxxGrab = true;
    var propagate = mxGraphHandler.prototype.isPropagateSelectionCell;
    mxGraphHandler.prototype.isPropagateSelectionCell = function (cell) {
        if (cell && !cell.edge && isResultPlaceholderStyle(styleOf(this.graph.getModel(), cell))) return false;
        return propagate.apply(this, arguments);
    };
}

/** Marks the results among the cells that a drag or the arrow keys have just moved, in the same undo step. */
function installResultBoxMoveMemory() {
    if (mxGraph.prototype._elxxxMoveMemory) return;
    mxGraph.prototype._elxxxMoveMemory = true;
    var cellsMoved = mxGraph.prototype.cellsMoved;
    mxGraph.prototype.cellsMoved = function (cells) {
        var result = cellsMoved.apply(this, arguments);
        if (!this._elxxxPlacingResults) markHandPlacedResultBoxes(this, cells);
        return result;
    };
}

function markHandPlacedResultBoxes(graph, cells) {
    var model = graph.getModel();
    (cells || []).forEach(function (cell) {
        if (cell && !cell.edge && isResultPlaceholderStyle(styleOf(model, cell))) writeResultBoxStyle(model, cell, 'elxxxHandPos', '1');
    });
}

// ----- the label

/** Has the element a name on the diagram, of its own or in a label cell of its own? */
function hasNameOnDiagram(graph, owner) {
    var model = graph.getModel();
    if (!graph.getLabel || graph.getLabel(owner)) return true;
    for (var i = 0; i < model.getChildCount(owner); i++) {
        var child = model.getChildAt(owner, i);
        if (!isResultPlaceholderStyle(styleOf(model, child)) && graph.getLabel(child)) return true;
    }
    return false;
}

/**
 * The sign for the direction in which the power of a branch runs, as a function of its sign (back: against the order of
 * the study, from the first end to the second) and, when the study says so, of the name of the sending end.
 */
function flowArrow(graph, box, owner) {
    var model = graph.getModel();
    var dx, dy;
    if (owner.edge) {
        var rect = resultBoxDrawnRect(graph, box);
        var run = rect && nearestRun(edgeModelPoints(graph, owner), rect.x + rect.w / 2, rect.y + rect.h / 2);
        if (!run) return null;
        dx = run.x2 - run.x1;
        dy = run.y2 - run.y1;
    } else if (isTransformerStyle(styleOf(model, owner)) && !/three winding/i.test(styleOf(model, owner))) {
        // From the HV to the LV winding, as the symbol is turned.
        var upright = /sym-transformer-v/.test(styleOf(model, owner));
        var turn = cellRotation(owner) * Math.PI / 180;
        var flip = function (key) { return styleKeyValue(styleOf(model, owner), key) === '1' ? -1 : 1; };
        var x = upright ? 0 : flip('flipH');
        var y = upright ? flip('flipV') : 0;
        dx = x * Math.cos(turn) - y * Math.sin(turn);
        dy = x * Math.sin(turn) + y * Math.cos(turn);
    } else {
        return null;
    }
    return function (back, sender) {
        if (sender) {
            var names = [owner.source, owner.target].map(function (end) { return end && (cellAttr(end, 'name') || graph.getLabel(end)); });
            if (names[0] === names[1] || names.indexOf(sender) < 0) return '';
            back = names[1] === sender;
        }
        var s = back ? -1 : 1;
        if (Math.abs(dy) >= Math.abs(dx)) return dy * s > 0 ? '\u2193' : '\u2191';
        return dx * s > 0 ? '\u2192' : '\u2190';
    };
}

function nearestRun(points, x, y) {
    var best = null;
    var bestD = Infinity;
    for (var i = 1; i < points.length; i++) {
        var a = points[i - 1];
        var b = points[i];
        var l2 = (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y);
        if (l2 < 1) continue;
        var t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / l2));
        var d = Math.pow(a.x + (b.x - a.x) * t - x, 2) + Math.pow(a.y + (b.y - a.y) * t - y, 2);
        if (d < bestD) { bestD = d; best = { x1: a.x, y1: a.y, x2: b.x, y2: b.y }; }
    }
    return best;
}

/** What the label of a result needs to know of its element; also asked by the view (resultFigures.js). */
function resultLabelOptions(graph, box) {
    var owner = resolveResultOwner(graph, box);
    if (!owner) return { open: resultBoxIsOpen(graph.getModel(), box) };
    return {
        open: resultBoxIsOpen(graph.getModel(), box),
        withName: !!owner.edge && !hasNameOnDiagram(graph, owner),
        arrow: flowArrow(graph, box, owner)
    };
}

// ----- the place

/**
 * Writes the study text of a cell as figures: full text in the style, label, size. The place stays.
 * Returns the size, or null for a cell without results.
 */
function drawResult(graph, box) {
    var model = graph.getModel();
    var text = resultTextOf(model, box);
    if (!text) return null;
    if (isNewlyWrittenResult(model, box) && text !== resultFigures.decode(styleKeyValue(styleOf(model, box), 'elxxxFull'))) markResultWritten(box);
    writeResultBoxStyle(model, box, 'elxxxFull', resultFigures.encode(text));
    var label = resultFigures.labelHtml(text, resultLabelOptions(graph, box));
    if (model.setValue && label !== model.getValue(box)) model.setValue(box, label);
    return resultFigures.labelSize(label, resultBoxIsOpen(model, box));
}

/** Puts a result cell at a place { x, y, w, h, side } of the diagram, tied to its element. */
function putResult(graph, box, owner, place) {
    var model = graph.getModel();
    var geo = model.getGeometry(box);
    if (!geo) return;
    geo = geo.clone();
    geo.relative = true;
    geo.width = place.w;
    geo.height = place.h;
    if (owner.edge) {
        var middle = pointAlongPolyline(edgeModelPoints(graph, owner), 0.5) || { x: 0, y: 0 };
        geo.x = 0;
        geo.y = 0;
        geo.offset = new mxPoint(place.x - middle.x, place.y - middle.y);
    } else {
        var og = owner.geometry;
        var origin = parentOrigin(model, owner);
        var turn = -cellRotation(owner) * Math.PI / 180;
        // The view turns the children of a turned symbol with it, around its centre.
        var dx = place.x + place.w / 2 - origin.x - og.x - og.width / 2;
        var dy = place.y + place.h / 2 - origin.y - og.y - og.height / 2;
        // A longer busbar takes the figures at its end along.
        var ax = turn ? 0.5 : isBusStyle(styleOf(model, owner)) ? (dx > 0 ? 1 : 0) : 0.5;
        geo.x = ax;
        geo.y = 0.5;
        geo.offset = new mxPoint(
            dx * Math.cos(turn) - dy * Math.sin(turn) - place.w / 2 + (0.5 - ax) * og.width,
            dx * Math.sin(turn) + dy * Math.cos(turn) - place.h / 2);
    }
    model.setGeometry(box, geo);
    if (model.setStyle) model.setStyle(box, resultFigures.look(styleOf(model, box), place.side));
}

/**
 * What the symbols with wide margins draw of their picture: its width by its height, then left, top, right and bottom as
 * parts of it. scripts/electrical-symbols.test.js compares it with images/electrical.
 */
var SYMBOL_INK = {
    'sym-load': [50 / 64, 0.31, 0, 0.69, 0.95],
    'sym-load-dc': [49 / 64, 0.31, 0, 0.92, 0.95],
    'sym-asym-load': [50 / 64, 0.13, 0, 0.87, 0.95],
    'sym-capacitor': [100 / 160, 0.15, 0, 0.85, 0.92],
    'sym-shunt': [40 / 60, 0.22, 0, 0.78, 0.95],
    'sym-ward': [82 / 44, 0.2, 0, 0.8, 0.91],
    'sym-ext-ward': [82 / 44, 0.2, 0, 0.8, 0.91],
    'sym-ssc': [60 / 101, 0.15, 0, 0.85, 0.96],
    'sym-source-dc': [1, 0.19, 0, 0.81, 1],
    'sym-transformer-v': [60 / 90, 0.23, 0, 0.77, 1],
    'sym-3w-transformer-v': [96 / 100, 0.21, 0, 0.79, 1]
};

/** The rectangle in which an element is drawn, in model coordinates: its cell without empty margins, as it is turned. */
function drawnRect(model, cell) {
    var rect = absoluteResultRect(cell, cell);
    if (!rect) return null;
    var origin = parentOrigin(model, cell);
    var ink = SYMBOL_INK[(/image=[^;]*?(sym-[\w-]+)\.svg/.exec(styleOf(model, cell)) || [])[1]];
    if (ink) {
        // The picture keeps its proportions in the middle of the cell.
        var g = cell.geometry;
        var w = Math.min(g.width, g.height * ink[0]);
        var h = w / ink[0];
        var turn = cellRotation(cell) * Math.PI / 180;
        var x = [(ink[1] - 0.5) * w, (ink[3] - 0.5) * w];
        var y = [(ink[2] - 0.5) * h, (ink[4] - 0.5) * h];
        var xs = [];
        var ys = [];
        x.forEach(function (px) {
            y.forEach(function (py) {
                xs.push(px * Math.cos(turn) - py * Math.sin(turn));
                ys.push(px * Math.sin(turn) + py * Math.cos(turn));
            });
        });
        rect = {
            x: g.x + g.width / 2 + Math.min.apply(null, xs), y: g.y + g.height / 2 + Math.min.apply(null, ys),
            w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys)
        };
    }
    rect.x += origin.x;
    rect.y += origin.y;
    return rect;
}

/** The places where a result of this element may stand. */
function resultSpots(graph, owner, size, scene) {
    var model = graph.getModel();
    if (owner.edge) return resultLayout.alongLine(edgeModelPoints(graph, owner), size.w, size.h);
    var rect = drawnRect(model, owner);
    if (!rect) return [];
    var id = String(owner.id);
    var wires = scene.wires.filter(function (s) { return s.ends.indexOf(id) >= 0; });
    if (isBusStyle(styleOf(model, owner))) {
        var name = scene.names.filter(function (n) { return n.owner === id; })[0];
        return resultLayout.alongBar(rect, size.w, size.h, name || null, wires);
    }
    return resultLayout.besideSymbol(rect, size.w, size.h, wires);
}

/**
 * Finds the places of these results among everything else on the diagram. Results that the user dragged
 * and all others stay where they are.
 */
function placeResults(graph, boxes) {
    var model = graph.getModel();
    var labels = [];
    var moving = [];
    boxes.forEach(function (box) {
        try {
            var owner = resultOwner(graph, box);
            if (!owner || owner === box || !cellShown(model, box) || !resultTextOf(model, box)) return;
            if (model.getParent(box) !== owner && model.add) {
                if (String(owner.id) !== connectedOwnerId(styleOf(model, box))) writeResultBoxStyle(model, box, 'connectedTo', String(owner.id));
                model.add(owner, box);
            }
            var size = drawResult(graph, box);
            if (resultBoxUserMoved(graph, box)) {
                var geo = model.getGeometry(box).clone();
                geo.width = size.w;
                geo.height = size.h;
                model.setGeometry(box, geo);
                if (model.setStyle) model.setStyle(box, resultFigures.look(styleOf(model, box)));
                return;
            }
            moving.push(box);
            labels.push({ box: box, owner: owner, w: size.w, h: size.h });
        } catch (err) { /* one bad box must not drop the rest */ }
    });
    if (!labels.length) return;
    var scene = resultScene(graph);
    scene.taken = collectResultBoxes(model).filter(function (box) {
        return moving.indexOf(box) < 0 && cellShown(model, box) && resultTextOf(model, box);
    }).map(function (box) { return resultBoxDrawnRect(graph, box); }).filter(Boolean);
    labels.forEach(function (label) { label.spots = resultSpots(graph, label.owner, label, scene); });
    var places = resultLayout.place(labels, scene);
    var placed = graph._elxxxResultPlaces || (graph._elxxxResultPlaces = new WeakMap());
    labels.forEach(function (label, i) {
        if (!places[i]) return;
        putResult(graph, label.box, label.owner, places[i]);
        if (label.owner.edge) drawResult(graph, label.box); // the arrow is that of the run beside it
        placed.set(label.box, model.getGeometry(label.box));
    });
}

/**
 * Results saved by an older version, in boxes made for more text, get their places anew when a page is first shown. That
 * is written into the cells directly: opening a diagram is neither a change of the file nor a step to undo.
 */
function placeSavedResults(graph) {
    var model = graph.getModel();
    var old = collectResultBoxes(model).filter(function (box) {
        return !styleKeyValue(styleOf(model, box), resultFigures.MARK) && resultTextOf(model, box);
    });
    if (!old.length) return false;
    var quiet = Object.create(model);
    quiet.setGeometry = function (cell, geometry) { cell.setGeometry(geometry); };
    quiet.setStyle = function (cell, style) { cell.setStyle(style); };
    quiet.setValue = function (cell, value) { cell.setValue(value); };
    quiet.add = function (parent, cell) { cell.removeFromParent(); parent.insert(cell); };
    quiet.remove = function (cell) { cell.removeFromParent(); };
    var proxy = Object.create(graph);
    proxy.model = quiet;
    proxy.getModel = function () { return quiet; };
    placeResults(proxy, dedupeResultBoxes(proxy, old));
    old.forEach(function (box) { graph.view.clear(box, true); });
    return true;
}

function installSavedResults(View) {
    if (!View || View.prototype._elxxxSavedResults) return;
    View.prototype._elxxxSavedResults = true;
    var validate = View.prototype.validate;
    View.prototype.validate = function (cell) {
        validate.apply(this, arguments);
        var root = this.graph && this.graph.model && this.graph.model.root;
        if (cell || !root || this._elxxxShownRoot === root) return;
        this._elxxxShownRoot = root;
        try {
            if (placeSavedResults(this.graph)) validate.call(this);
        } catch (err) {
            console.warn('ELXXX: saved results keep their places:', err);
        }
    };
}

/** A study has written into one cell; placeResults() of all cells follows when it is done. */
function applyResultBoxPlacement(graph, box, owner) {
    if (!graph || !box || !owner || owner === box) return;
    var model = graph.getModel ? graph.getModel() : graph.model;
    if (!model || !model.getGeometry(box)) return;
    drawResult(graph, box);
}

var lastToggled = { box: null, at: 0 };

/** Opens the complete text of a result in place, or closes it. */
function toggleResultBox(graph, box) {
    if (!graph || !box) return;
    var model = graph.getModel();
    if (!resultTextOf(model, box)) return;
    // The mouse listener and the double-click handler of the editor (dialogInitializer.js) both report one double-click.
    if (lastToggled.box === box && Date.now() - lastToggled.at < 400) return;
    lastToggled = { box: box, at: Date.now() };
    model.beginUpdate();
    try {
        writeResultBoxStyle(model, box, 'elxxxOpen', resultBoxIsOpen(model, box) ? null : '1');
        placeResults(graph, [box]);
    } finally {
        model.endUpdate();
    }
}

/** A box that sits straight on a layer (old templates) belongs to no element. */
function isOrphanResultOwner(model, owner) {
    if (!owner) return false;
    var root = model.getRoot && model.getRoot();
    if (!root) return false;
    if (owner === root) return true;
    // A layer hangs off the root and has no geometry; elements always have one.
    return model.getParent(owner) === root && !owner.edge && !model.getGeometry(owner);
}

/** Of several result cells for one element, the one the latest study wrote. */
function pickResultBoxToKeep(model, list) {
    var keep = list[0];
    var highest = -1;
    list.forEach(function (box) {
        var style = styleOf(model, box);
        var rank = resultWrittenSeq(box) || (resultTextOf(model, box) ? 0.5 : 0);
        // Text not drawn yet comes from the study that is finishing now. Bare labels of old templates hold such text, too.
        if (isNewlyWrittenResult(model, box) && (styleKeyValue(style, resultFigures.MARK) || styleKeyValue(style, 'fillColor'))) rank = Infinity;
        if (rank > highest || rank === Infinity) {
            highest = rank;
            keep = box;
        }
    });
    return keep;
}

function dedupeResultBoxes(graph, boxes) {
    var model = graph.getModel();
    var groups = {};
    var order = [];
    var drop = {};
    var i;
    for (i = 0; i < boxes.length; i++) {
        var owner = resolveResultOwner(graph, boxes[i]);
        if (isOrphanResultOwner(model, owner)) {
            // Stale text from an old template; the element's own box carries the results.
            drop[String(boxes[i].id)] = boxes[i];
            continue;
        }
        owner = resultOwner(graph, boxes[i]);
        var key = owner && owner.id != null ? ('o:' + owner.id) : ('b:' + boxes[i].id);
        if (!groups[key]) {
            groups[key] = [];
            order.push(key);
        }
        groups[key].push(boxes[i]);
    }
    var k;
    for (k = 0; k < order.length; k++) {
        var list = groups[order[k]];
        if (list.length < 2) continue;
        var keep = pickResultBoxToKeep(model, list);
        var j;
        for (j = 0; j < list.length; j++) {
            if (list[j] !== keep) drop[String(list[j].id)] = list[j];
        }
    }
    var kept = [];
    for (i = 0; i < boxes.length; i++) {
        if (!drop[String(boxes[i].id)]) {
            kept.push(boxes[i]);
            continue;
        }
        try { model.remove(boxes[i]); } catch (e) { /* ignore */ }
    }
    return kept;
}

function repositionAllResultBoxes(graph) {
    if (!graph || !graph.getModel) return;
    var model = graph.getModel();
    if (!(model.getRoot && model.getRoot())) return;
    repairMalformedTransformerStyles(graph);
    if (graph.view && graph.view.validate) {
        try { graph.view.validate(); } catch (e) { /* ignore */ }
    }
    var boxes = collectResultBoxes(model);
    if (!boxes.length) return;

    graph._elxxxPlacingResults = true;
    model.beginUpdate();
    try {
        placeResults(graph, dedupeResultBoxes(graph, boxes));
    } finally {
        model.endUpdate();
        graph._elxxxPlacingResults = false;
    }
    if (graph.view && graph.view.validate) {
        try { graph.view.validate(); } catch (e2) { /* ignore */ }
    }
}

function parentOrigin(model, cell) {
    var x = 0;
    var y = 0;
    var p = model.getParent(cell);
    var guard = 0;
    while (p && guard < 12) {
        var g = model.getGeometry(p);
        if (g && !g.relative) {
            x += g.x || 0;
            y += g.y || 0;
        }
        p = model.getParent(p);
        guard++;
    }
    return { x: x, y: y };
}

function pointAlongPolyline(points, fraction) {
    if (!points || points.length < 2) return null;
    var segs = [];
    var total = 0;
    var i;
    for (i = 1; i < points.length; i++) {
        var dx = points[i].x - points[i - 1].x;
        var dy = points[i].y - points[i - 1].y;
        var len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1) continue;
        segs.push({ len: len, dx: dx, dy: dy, x: points[i - 1].x, y: points[i - 1].y, start: total });
        total += len;
    }
    if (!total) return { x: points[0].x, y: points[0].y };
    var dist = Math.max(0, Math.min(1, fraction)) * total;
    var seg = segs[segs.length - 1];
    for (i = 0; i < segs.length; i++) {
        if (dist <= segs[i].start + segs[i].len) { seg = segs[i]; break; }
    }
    var t = seg.len ? (dist - seg.start) / seg.len : 0;
    return { x: seg.x + seg.dx * t, y: seg.y + seg.dy * t };
}

function cellShown(model, cell) {
    var c = cell;
    var guard = 0;
    while (c && guard < 16) {
        if (c.visible === false) return false;
        c = model.getParent(c);
        guard++;
    }
    return true;
}

/** Model rectangle of a result box as drawn: along its line, turned with its symbol, inside groups. */
function resultBoxDrawnRect(graph, box) {
    var model = graph.getModel();
    var geo = model.getGeometry(box);
    var parent = model.getParent(box);
    if (!geo || !parent) return null;
    var w = geo.width || 0;
    var h = geo.height || 0;
    if (w < 2 || h < 2) return null;
    if (geo.relative && parent.edge) {
        var pt = pointAlongPolyline(edgeModelPoints(graph, parent), (Number(geo.x) || 0) / 2 + 0.5);
        if (!pt) return null;
        return {
            x: pt.x + (geo.offset ? geo.offset.x : 0),
            y: pt.y + (geo.offset ? geo.offset.y : 0),
            w: w,
            h: h
        };
    }
    var origin;
    if (geo.relative) {
        var rect = absoluteResultRect(parent, box);
        if (!rect) return null;
        origin = parentOrigin(model, parent);
        rect.x += origin.x;
        rect.y += origin.y;
        return rect;
    }
    origin = parentOrigin(model, box);
    return { x: origin.x + (geo.x || 0), y: origin.y + (geo.y || 0), w: w, h: h };
}

function viewLabelRect(graph, cell) {
    var view = graph.view;
    var state = view && view.getState ? view.getState(cell) : null;
    var bb = state && state.text && state.text.boundingBox;
    if (!bb || !(bb.width > 2) || !(bb.height > 2)) return null;
    var sc = view.scale || 1;
    var tr = view.translate || { x: 0, y: 0 };
    return { x: bb.x / sc - tr.x, y: bb.y / sc - tr.y, w: bb.width / sc, h: bb.height / sc };
}

function isGroupCell(model, cell, style) {
    if (/(?:^|;)(group|swimlane|table)(?:;|$)/.test(style) || /container=1/.test(style)) return true;
    var n = model.getChildCount(cell);
    var i;
    for (i = 0; i < n; i++) {
        var child = model.getChildAt(cell, i);
        if (!child || child.edge) continue;
        if (isResultPlaceholderStyle(styleOf(model, child))) continue;
        var cg = model.getGeometry(child);
        if (cg && !cg.relative) return true;
    }
    return false;
}

/**
 * What the figures should not cover, in model coordinates: symbols and busbars, names (with the id of the element they
 * name) and wires (with the ids of what they connect). Results are not included.
 */
function resultScene(graph) {
    var model = graph.getModel();
    var root = model.getRoot && model.getRoot();
    var scene = { symbols: [], names: [], wires: [] };
    allCells(model).forEach(function (cell) {
        if (cell === root || !cellShown(model, cell)) return;
        var st = styleOf(model, cell);
        if (isResultPlaceholderStyle(st)) return;
        var label = viewLabelRect(graph, cell);
        if (cell.edge) {
            var pts = edgeModelPoints(graph, cell);
            var ends = [cell.source, cell.target].map(function (end) { return end ? String(end.id) : ''; });
            for (var i = 1; i < pts.length; i++) {
                scene.wires.push({ x1: pts[i - 1].x, y1: pts[i - 1].y, x2: pts[i].x, y2: pts[i].y, ends: ends });
            }
            if (label) {
                label.owner = String(cell.id);
                scene.names.push(label);
            }
            return;
        }
        var g = model.getGeometry(cell);
        if (label) {
            // Element names are often drawn by a label child (relative, zero size) of the element.
            var host = model.getParent(cell);
            label.owner = String(g && g.relative && host && host !== root && (host.edge || model.getGeometry(host)) ? host.id : cell.id);
            scene.names.push(label);
        }
        if (!g || g.relative || isGroupCell(model, cell, st)) return;
        var rect = drawnRect(model, cell);
        if (!rect || rect.w > 2500 || rect.h > 2500) return;
        if (isBusStyle(st)) {
            // The bar is drawn along the middle of the cell.
            if (rect.w >= rect.h) {
                rect.y += rect.h / 2 - 2;
                rect.h = 4;
            } else {
                rect.x += rect.w / 2 - 2;
                rect.w = 4;
            }
        } else if (rect.w < 3 || rect.h < 3 || (st.indexOf('shapeELXXX=') < 0 && /(?:^|;)text(?:;|$)|fillColor=none/.test(st))) {
            return; // a bare text: its label counts
        }
        scene.symbols.push(rect);
    });
    return scene;
}

function collectResultBoxes(model) {
    return allCells(model).filter(function (cell) { return isResultPlaceholderStyle(styleOf(model, cell)); });
}

/**
 * Inserts a result cell with the text of a study (loadflowOpenDss.js, shortCircuit.js, …; loadFlow.js has its own).
 * @param {mxCell} parent - the element or its lead
 * @param {object} opts - connectedToId or ownerCell: the element, when parent is a lead. Its size and position options are
 *        of older versions: placeResults() finds the place.
 */
function insertResultBox(graph, parent, resultString, opts) {
    if (!graph || !parent) return null;
    var style = RESULT_BOX_STYLE;
    var id = opts && opts.connectedToId;
    if (id != null && id !== '') style += ';connectedTo=' + id;
    var cell = graph.insertVertex(parent, null, resultString, 0, 0, 48, 33, style, true);
    if (!cell) return null;
    var owner = (opts && opts.ownerCell) || (id != null && id !== '' && graph.getModel && graph.getModel().getCell(String(id))) || parent;
    applyResultBoxPlacement(graph, cell, owner);
    return cell;
}

/**
 * Find existing result placeholder child of parentCell (from resultBoxes.js placeholders).
 * Used by loadFlow.js, loadflowOpenDss.js, shortCircuit.js - update in place instead of remove+insert.
 * @param {mxGraph} graph - The mxGraph instance
 * @param {mxCell} parentCell - Parent cell (vertex or edge) to search
 * @returns {mxCell|null} The placeholder cell or null
 */
function findResultPlaceholder(graph, parentCell) {
    if (!graph || !parentCell || !graph.getModel) return null;
    var model = graph.getModel();
    var childCount = model.getChildCount(parentCell);
    var isResultStyle = function(s) {
        return s && (s.indexOf('shapeELXXX=ResultBus') >= 0 || s.indexOf('shapeELXXX=Result') >= 0 || s.indexOf('shapeELXXX=ResultExternalGrid') >= 0);
    };
    var wantedOnEdge = function (style) {
        var id = connectedOwnerId(style);
        if (!id) return true;
        return id === String(parentCell.id);
    };
    for (var i = 0; i < childCount; i++) {
        var child = model.getChildAt(parentCell, i);
        if (!child || !isResultStyle(model.getStyle(child))) continue;
        var cst = model.getStyle(child) || '';
        if (parentCell.edge ? wantedOnEdge(cst) : (connectedOwnerId(cst) === '' || connectedOwnerId(cst) === String(parentCell.id))) {
            return child;
        }
    }
    // Boxes parented to the symbol are still found from the lead, but a bus box is not.
    if (parentCell.edge) {
        var ends = [parentCell.source, parentCell.target];
        for (var ei = 0; ei < ends.length; ei++) {
            var term = ends[ei];
            if (!term) continue;
            var termStyle = (model.getStyle && model.getStyle(term)) || term.style || '';
            if (isBusStyle(termStyle)) continue;
            var tn = model.getChildCount(term);
            for (var ti = 0; ti < tn; ti++) {
                var tchild = model.getChildAt(term, ti);
                if (!tchild || !isResultStyle(model.getStyle(tchild))) continue;
                var tst = model.getStyle(tchild) || '';
                var tid = connectedOwnerId(tst);
                if (!tid || tid === String(term.id)) return tchild;
            }
        }
    }
    return null;
}

/**
 * Result boxes created via createResultPlaceholder carry connectedTo=&lt;component id&gt;.
 * If placeholderId on a cell was copied from another element, getCell(placeholderId) can point
 * at the wrong box — reject unless connectedTo matches this component.
 */
function resultPlaceholderBelongsToComponent(placeholder, componentCell, model) {
    if (!placeholder || !componentCell || !model) return false;
    var st = model.getStyle(placeholder) || '';
    var isResult = st.indexOf('shapeELXXX=ResultBus') >= 0 || st.indexOf('shapeELXXX=Result') >= 0 || st.indexOf('shapeELXXX=ResultExternalGrid') >= 0;
    if (!isResult) return false;
    var m = st.match(/connectedTo=([^;]+)/);
    if (!m) return true;
    return String(m[1]).trim() === String(componentCell.id);
}

/**
 * Find result placeholder for a component with multiple edges (e.g. Transformer, Three Winding Transformer).
 * Searches by placeholderId first (most reliable), then iterates all edges.
 * @param {mxGraph} graph - The mxGraph instance
 * @param {mxCell} componentCell - The component cell (transformer, external grid, etc.)
 * @returns {mxCell|null} The placeholder cell or null
 */
function findResultPlaceholderForComponent(graph, componentCell) {
    if (!graph || !componentCell || !graph.getModel) return null;
    var model = graph.getModel();
    var placeholderId = null;
    if (componentCell.value && componentCell.value.attributes) {
        var attr = componentCell.value.attributes.getNamedItem('placeholderId');
        if (attr) placeholderId = attr.nodeValue;
    }
    if (!placeholderId && componentCell.placeholderId) placeholderId = componentCell.placeholderId;
    if (placeholderId) {
        var ph = model.getCell(placeholderId);
        if (ph && resultPlaceholderBelongsToComponent(ph, componentCell, model)) return ph;
    }
    var directCount = model.getChildCount(componentCell);
    for (var d = 0; d < directCount; d++) {
        var directChild = model.getChildAt(componentCell, d);
        if (directChild && resultPlaceholderBelongsToComponent(directChild, componentCell, model)) return directChild;
    }
    var edges = (graph.getEdges && graph.getEdges(componentCell)) || componentCell.edges || [];
    var legacy = null;
    var compId = String(componentCell.id);
    for (var i = 0; i < edges.length; i++) {
        var edge = edges[i];
        if (!edge) continue;
        var en = model.getChildCount(edge);
        var ec;
        for (ec = 0; ec < en; ec++) {
            var echild = model.getChildAt(edge, ec);
            if (!echild) continue;
            var est = model.getStyle(echild) || '';
            if (connectedOwnerId(est) === compId && resultPlaceholderBelongsToComponent(echild, componentCell, model)) {
                return echild;
            }
        }
        var found = findResultPlaceholder(graph, edge);
        if (!found) continue;
        if (resultPlaceholderBelongsToComponent(found, componentCell, model)) return found;
        var fst = model.getStyle(found) || '';
        if (!/connectedTo=/.test(fst)) legacy = legacy || found;
    }
    return legacy;
}

/**
 * Collect every result placeholder tied to a component (direct child or on incident edges
 * via connectedTo=id). Line vertices often get one placeholder per stub edge from addEdge.
 */
function findAllResultPlaceholdersForComponent(graph, componentCell) {
    var found = [];
    if (!graph || !componentCell || !graph.getModel) return found;
    var model = graph.getModel();
    var compId = String(componentCell.id);
    var isResultStyle = function(s) {
        return s && (s.indexOf('shapeELXXX=ResultBus') >= 0 || s.indexOf('shapeELXXX=Result') >= 0 || s.indexOf('shapeELXXX=ResultExternalGrid') >= 0);
    };
    var matches = function(child, isDirectChild) {
        var st = model.getStyle(child) || '';
        if (!isResultStyle(st)) return false;
        var m = st.match(/connectedTo=([^;]+)/);
        // A direct child tagged for a different element must not be overwritten or deleted.
        if (m && String(m[1]).trim() !== compId) return false;
        if (isDirectChild) return true;
        return !!m;
    };
    var scan = function(parent, isDirectScan) {
        if (!parent) return;
        var n = model.getChildCount(parent);
        for (var i = 0; i < n; i++) {
            var child = model.getChildAt(parent, i);
            if (child && matches(child, isDirectScan)) {
                found.push({ placeholder: child, parent: parent });
            }
        }
    };
    scan(componentCell, true);
    var edges = (graph.getEdges && graph.getEdges(componentCell)) || componentCell.edges || [];
    for (var ei = 0; ei < edges.length; ei++) {
        scan(edges[ei], false);
    }
    return found;
}

/**
 * Update one result box for a component and remove duplicate placeholders.
 */
function updateOrCreateSinglePlaceholder(graph, componentCell, resultString, fallbackParent, opts) {
    if (!graph || !componentCell || !graph.getModel) return null;
    var model = graph.getModel();
    var all = findAllResultPlaceholdersForComponent(graph, componentCell);
    if (all.length > 0) {
        var keep = all[0].placeholder;
        model.setValue(keep, resultString);
        for (var i = 1; i < all.length; i++) {
            try { model.remove(all[i].placeholder); } catch (err) { /* ignore */ }
        }
        applyResultBoxPlacement(graph, keep, componentCell, opts);
        return keep;
    }
    var parent = fallbackParent || componentCell;
    return insertResultBox(graph, parent, resultString, {
        width: (opts && opts.width) || 70,
        height: (opts && opts.height) || 50,
        positionX: (opts && typeof opts.positionX === 'number') ? opts.positionX : 0.5,
        positionY: (opts && typeof opts.positionY === 'number') ? opts.positionY : 0,
        offsetXDelta: (opts && opts.offsetXDelta) || 0,
        offsetYDelta: (opts && opts.offsetYDelta) || 0,
        isLine: opts && opts.isLine,
        connectedToId: componentCell.id
    });
}

function cellStyleOf(model, cell) {
    if (!cell) return '';
    if (model && model.getStyle) {
        var s = model.getStyle(cell);
        if (s) return s;
    }
    if (cell.getStyle) {
        try {
            var gs = cell.getStyle();
            if (gs) return gs;
        } catch (e) { /* ignore */ }
    }
    return cell.style || '';
}

function indexStudyResultRows(rows) {
    var byId = {};
    var byName = {};
    function put(map, key, row) {
        if (key == null || key === '') return;
        var s = String(key);
        map[s] = row;
        map[s.replace(/#/g, '_')] = row;
        map[s.replace(/_/g, '#')] = row;
        map[s.toLowerCase()] = row;
    }
    if (!Array.isArray(rows)) return { byId: byId, byName: byName };
    for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        if (!row) continue;
        put(byId, row.id, row);
        put(byName, row.name, row);
        put(byName, row.dialogName, row);
        put(byName, row.userFriendlyName, row);
    }
    return { byId: byId, byName: byName };
}

function matchStudyRowToBus(busCell, index) {
    if (!busCell || !index) return null;
    var id = busCell.id != null ? String(busCell.id) : '';
    var mx = busCell.mxObjectId ? String(busCell.mxObjectId) : '';
    var mxU = mx.replace(/#/g, '_');
    var dn = '';
    try {
        if (busCell.value && busCell.value.attributes && busCell.value.attributes.getNamedItem) {
            var n = busCell.value.attributes.getNamedItem('name');
            if (n && n.nodeValue) dn = String(n.nodeValue).trim();
        }
    } catch (e) { /* ignore */ }
    return index.byId[id]
        || index.byName[mx]
        || index.byName[mxU]
        || index.byName[mx.replace(/_/g, '#')]
        || (dn ? (index.byName[dn] || index.byName[dn.toLowerCase()]) : null)
        || null;
}

function busCellForPlaceholder(model, placeholder) {
    if (!model || !placeholder) return null;
    var parent = model.getParent(placeholder);
    var pst = cellStyleOf(model, parent);
    if (parent && isBusStyle(pst)) return parent;
    var st = cellStyleOf(model, placeholder);
    var m = st.match(/connectedTo=([^;]+)/);
    if (m) {
        var bid = String(m[1]).trim();
        var bus = model.getCell(bid);
        if (bus && isBusStyle(cellStyleOf(model, bus))) return bus;
        var cells = model.cells || {};
        for (var ck in cells) {
            var c = cells[ck];
            if (c && String(c.id) === bid && isBusStyle(cellStyleOf(model, c))) return c;
        }
    }
    return null;
}

function setResultPlaceholderValue(graph, placeholder, text) {
    if (!graph || !placeholder) return;
    var model = graph.model || (graph.getModel && graph.getModel());
    if (!model || !model.setValue) return;
    model.setValue(placeholder, text);
    if (graph.view && graph.view.invalidate) {
        try { graph.view.invalidate(placeholder); } catch (e) { /* ignore */ }
    }
}

/**
 * Write study values onto existing bus ResultBus/Result placeholders (resultBoxes.js).
 * Walks the diagram placeholders first so the boxes the user sees are updated.
 *
 * @param {mxGraph} graph
 * @param {Array<object>} rows - backend bus result rows ({id, name, ...})
 * @param {function(row, busCell): string} formatText
 * @returns {{updated:number, created:number}}
 */
function applyBusPlaceholderResults(graph, rows, formatText) {
    var empty = { updated: 0, created: 0 };
    if (!graph || typeof formatText !== 'function') return empty;
    var model = graph.model || (graph.getModel && graph.getModel());
    if (!model) return empty;
    var index = indexStudyResultRows(rows);
    var updated = 0;
    var created = 0;
    var busesTouched = {};

    function visit(cell) {
        if (!cell) return;
        var style = cellStyleOf(model, cell);
        if (isResultPlaceholderStyle(style)) {
            var bus = busCellForPlaceholder(model, cell);
            var row = matchStudyRowToBus(bus, index);
            if (row && bus) {
                setResultPlaceholderValue(graph, cell, formatText(row, bus));
                busesTouched[String(bus.id)] = true;
                updated++;
            }
        }
        var n = model.getChildCount(cell);
        for (var i = 0; i < n; i++) visit(model.getChildAt(cell, i));
    }
    var root = model.getRoot ? model.getRoot() : null;
    if (root) visit(root);

    if (Array.isArray(rows)) {
        for (var r = 0; r < rows.length; r++) {
            var row = rows[r];
            if (!row) continue;
            var bus = null;
            if (row.id != null) bus = model.getCell(row.id) || model.getCell(String(row.id));
            if ((!bus || !isBusStyle(cellStyleOf(model, bus))) && model.cells) {
                var wantName = row.name != null ? String(row.name).replace(/#/g, '_') : '';
                for (var ck in model.cells) {
                    var c = model.cells[ck];
                    if (!c || !isBusStyle(cellStyleOf(model, c))) continue;
                    if (row.id != null && String(c.id) === String(row.id)) { bus = c; break; }
                    var mx = c.mxObjectId ? String(c.mxObjectId).replace(/#/g, '_') : '';
                    if (wantName && mx === wantName) { bus = c; break; }
                }
            }
            if (!bus || !isBusStyle(cellStyleOf(model, bus))) continue;
            if (busesTouched[String(bus.id)]) continue;
            var ph = findResultPlaceholder(graph, bus);
            if (!ph) {
                createBusResultPlaceholder(graph, bus);
                ph = findResultPlaceholder(graph, bus);
            }
            if (ph) {
                setResultPlaceholderValue(graph, ph, formatText(row, bus));
                created++;
            }
        }
    }

    if (graph.view) {
        try {
            if (graph.view.validate) graph.view.validate();
            if (graph.view.refresh) graph.view.refresh();
        } catch (e) { /* ignore */ }
    }
    return { updated: updated, created: created };
}

if (typeof window !== 'undefined') {
    window.RESULT_BOX_STYLE = RESULT_BOX_STYLE;
    window.insertResultBox = insertResultBox;
    window.findResultPlaceholder = findResultPlaceholder;
    window.findResultPlaceholderForComponent = findResultPlaceholderForComponent;
    window.findAllResultPlaceholdersForComponent = findAllResultPlaceholdersForComponent;
    window.updateOrCreateSinglePlaceholder = updateOrCreateSinglePlaceholder;
    window.applyBusPlaceholderResults = applyBusPlaceholderResults;
    window.setResultPlaceholderValue = setResultPlaceholderValue;
    window.applyResultBoxPlacement = applyResultBoxPlacement;
    // loadFlow.js moves transformer results beside the symbol once more after repositionAllResultBoxes().
    window.placeResultBoxBesideVertex = function (graph, box) {
        var geo = graph && box && graph._elxxxResultPlaces && graph._elxxxResultPlaces.get(box);
        if (geo) graph.getModel().setGeometry(box, geo);
    };
    window.repositionAllResultBoxes = repositionAllResultBoxes;
    window.toggleResultBox = toggleResultBox;
    window.resultLabelOptions = resultLabelOptions;
}

//=============================================================================
// COMPOSITE BLOCK SUPPORT
// Creates result placeholders for component-to-bus edges in composite blocks
// (e.g. BESS AC block) where edges are imported as a group and don't trigger addEdge
//=============================================================================

function createResultPlaceholdersForCompositeBlock(graph, cells) {
    if (!graph || !cells) return;
    for (var i = 0; i < cells.length; i++) {
        var edgeCell = cells[i];
        if (!edgeCell || !edgeCell.edge) continue;
        var src = edgeCell.source, tgt = edgeCell.target;
        if (!src || !tgt) continue;
        var srcStyle = src.style || '', tgtStyle = tgt.style || '';
        var srcIsBus = isBusStyle(srcStyle);
        var tgtIsBus = isBusStyle(tgtStyle);
        if (!(srcIsBus && !tgtIsBus) && !(tgtIsBus && !srcIsBus)) continue;

        var componentCell = srcIsBus ? tgt : src;
        var componentShape = getShapeElxxx(componentCell.style || '');
        if (!componentShape || componentShape === 'Line') continue;

        var hasPlaceholder = false;
        var childCount = graph.model.getChildCount(edgeCell);
        for (var j = 0; j < childCount; j++) {
            var child = graph.model.getChildAt(edgeCell, j);
            if (child && isResultPlaceholderStyle(child.style || '')) {
                hasPlaceholder = true;
                break;
            }
        }
        if (hasPlaceholder) continue;

        if (isTransformerShape(componentShape) && componentCell.edges) {
            for (var e = 0; e < componentCell.edges.length; e++) {
                var existingEdge = componentCell.edges[e];
                if (!existingEdge) continue;
                var ec = graph.model.getChildCount(existingEdge);
                for (var k = 0; k < ec; k++) {
                    var ech = graph.model.getChildAt(existingEdge, k);
                    if (ech && isResultPlaceholderStyle(ech.style || '')) {
                        hasPlaceholder = true;
                        break;
                    }
                }
                if (hasPlaceholder) break;
            }
            if (hasPlaceholder) continue;
        }

        createResultPlaceholder(graph, edgeCell, componentCell, isSourceShape(componentShape) ? 'ResultExternalGrid' : 'Result');
    }
}

if (typeof window !== 'undefined') {
    window.createResultPlaceholdersForCompositeBlock = createResultPlaceholdersForCompositeBlock;
}

//=============================================================================
// CLONING SUPPORT - Update placeholders when cells are cloned/duplicated
// Supports: Bus, Line, and all component result placeholders
// Compatible with: loadFlow.js, loadflowOpenDss.js, shortCircuit.js
//=============================================================================

/**
 * Helper to detect if a child cell is a result placeholder.
 * Handles all styles used by different analysis types:
 * - ResultBus: Created by resultBoxes.js for initial Bus placeholders
 * - Result: Used by loadFlow.js, loadflowOpenDss.js, and shortCircuit.js
 * - ResultExternalGrid: Used for External Grid components
 */
function isResultPlaceholderStyle(style) {
    if (!style) return false;
    return style.includes('shapeELXXX=ResultBus') ||
           style.includes('shapeELXXX=Result') ||
           style.includes('shapeELXXX=ResultExternalGrid');
}

/**
 * Helper to detect if a cell is a Line element
 */
function shapeElxxxName(style) {
    var m = String(style || '').match(/(?:^|;)shapeELXXX=([^;]+)/);
    if (!m) return '';
    return m[1].indexOf('Transformerrotation') === 0 ? 'Transformer' : m[1];
}

/** Older map imports wrote `shapeELXXX=Transformerrotation=180` (missing `;`). */
function repairMalformedTransformerStyles(graph) {
    if (!graph || !graph.getModel) return 0;
    var model = graph.getModel();
    var root = model.getRoot && model.getRoot();
    if (!root) return 0;
    var fixed = 0;
    var stack = [root];
    while (stack.length) {
        var cell = stack.pop();
        var n = model.getChildCount(cell);
        for (var i = 0; i < n; i++) stack.push(model.getChildAt(cell, i));
        var st = String(model.getStyle(cell) || '');
        if (st.indexOf('shapeELXXX=Transformerrotation') >= 0) {
            var repaired = st.replace('shapeELXXX=Transformerrotation', 'shapeELXXX=Transformer;rotation');
            if (model.setStyle) model.setStyle(cell, repaired);
            else cell.style = repaired;
            fixed++;
        }
    }
    return fixed;
}

function isLineStyle(style) {
    var name = shapeElxxxName(style);
    return name === 'Line' || name === 'Line 1ph';
}

function isTransformerStyle(style) {
    return isTransformerShape(shapeElxxxName(style));
}

/**
 * Helper to detect if a shape is a Transformer (2-winding, 3-winding, or OpenDSS 1ph)
 * Transformers should only have ONE result placeholder, not one per edge
 */
function isTransformerShape(shape) {
    if (!shape) return false;
    return shape === 'Transformer' || shape === 'Three Winding Transformer' || shape === 'Transformer 1ph';
}

/** Shapes of the external grid: their results have a tag of their own (networkDataPreparation.js keeps those cells). */
function isSourceShape(shape) {
    return shape === 'External Grid' || shape === 'Source 1ph';
}

/** A copied result cell belongs to the copy of its element and is empty again. */
function resetClonedResult(model, child, owner) {
    var shape = getShapeElxxx(styleOf(model, child)) || 'Result';
    model.setStyle(child, resultFigures.look('shapeELXXX=' + shape));
    model.setValue(child, resultFigures.EMPTY_TEXT);
    linkResult(model, child, owner);
}

/** The results of a copied bus or line are among its children. */
function resetResultsOfClone(graph, clone) {
    var model = graph.model;
    var results = [];
    model.beginUpdate();
    try {
        for (var i = model.getChildCount(clone) - 1; i >= 0; i--) {
            var child = model.getChildAt(clone, i);
            var style = styleOf(model, child);
            if (isResultPlaceholderStyle(style)) results.unshift(child);
            else if (style.indexOf('shapeELXXX=FaultMarker') >= 0) model.remove(child);
        }
        results.forEach(function (child) { resetClonedResult(model, child, clone); });
        setPlaceholderId(model, clone, results.length ? styleKeyValue(styleOf(model, results[0]), 'placeholderId') : '');
        if (!results.length && isBusStyle(styleOf(model, clone))) createBusResultPlaceholder(graph, clone);
    } catch (err) {
        console.error('ELXXX: Error resetting the results of a copy:', err);
    } finally {
        model.endUpdate();
    }
}

/** The results of other copied elements are on their leads, or on the element itself after a study. */
function resetResultsOfClonedComponent(graph, clone) {
    if (!clone.edges || clone.edges.length === 0) return;
    var model = graph.model;
    var first = null;
    model.beginUpdate();
    try {
        clone.edges.concat([clone]).forEach(function (parent) {
            for (var i = 0; parent && i < model.getChildCount(parent); i++) {
                var child = model.getChildAt(parent, i);
                if (!isResultPlaceholderStyle(styleOf(model, child))) continue;
                resetClonedResult(model, child, clone);
                first = first || child;
            }
        });
        // Without one, the next lead that is drawn brings it.
        setPlaceholderId(model, clone, first ? styleKeyValue(styleOf(model, first), 'placeholderId') : '');
    } catch (err) {
        console.error('ELXXX: Error resetting the results of a copy:', err);
    } finally {
        model.endUpdate();
    }
}

/** Empties the result cells of copied elements and ties them to the copies. */
function processClonedCellsForPlaceholders(graph, cells) {
    if (!graph || !cells) return;
    cells.forEach(function (cell) {
        var style = cell && cell.style || '';
        if (isBusStyle(style) || isLineStyle(style)) resetResultsOfClone(graph, cell);
        else if (style.includes('shapeELXXX=')) resetResultsOfClonedComponent(graph, cell);
    });
    if (typeof window !== 'undefined' && window.electrisimRenameCopies) window.electrisimRenameCopies(graph, cells);
}

// Make these functions globally available
if (typeof window !== 'undefined') {
    window.isResultPlaceholderStyle = isResultPlaceholderStyle;
    window.isLineStyle = isLineStyle;
    window.isTransformerShape = isTransformerShape;
    window.processClonedCellsForPlaceholders = processClonedCellsForPlaceholders;
}

//=============================================================================
// OVERRIDE duplicateCells to handle placeholder updates for cloned cells
// Supports: Bus, Line, and all component result placeholders
//=============================================================================

// Store original duplicateCells (wait for Graph to be defined)
var _originalDuplicateCells = null;

function initDuplicateCellsOverride() {
    if (typeof Graph !== 'undefined' && Graph.prototype.duplicateCells && !_originalDuplicateCells) {
        _originalDuplicateCells = Graph.prototype.duplicateCells;
        
        Graph.prototype.duplicateCells = function(cells, append) {
            var result = _originalDuplicateCells.apply(this, arguments);
            
            // Process cloned cells for all placeholder types (Bus, Line, Components)
            if (result && result.length > 0) {
                try {
                    processClonedCellsForPlaceholders(this, result);
                } catch (err) {
                    console.error('ELXXX: Error processing cloned cells for placeholders:', err);
                }
            }
            
            return result;
        };
        
        console.log('ELXXX: duplicateCells override installed for placeholder support (Bus, Line, Components)');
    }
}

//=============================================================================
// OVERRIDE mxClipboard.paste to handle placeholder updates for pasted cells
// Supports: Bus, Line, and all component result placeholders
//=============================================================================

var _originalClipboardPaste = null;

function initClipboardPasteOverride() {
    if (typeof mxClipboard !== 'undefined' && mxClipboard.paste && !_originalClipboardPaste) {
        _originalClipboardPaste = mxClipboard.paste;
        
        mxClipboard.paste = function(graph) {
            var result = _originalClipboardPaste.apply(this, arguments);
            
            // Process pasted cells for all placeholder types (Bus, Line, Components)
            if (result && result.length > 0 && graph) {
                try {
                    processClonedCellsForPlaceholders(graph, result);
                } catch (err) {
                    console.error('ELXXX: Error processing pasted cells for placeholders:', err);
                }
            }
            
            return result;
        };
        
        console.log('ELXXX: mxClipboard.paste override installed for placeholder support (Bus, Line, Components)');
    }
}

// Initialize overrides when the page loads
if (typeof window !== 'undefined') {
    // Try to initialize immediately
    initDuplicateCellsOverride();
    initClipboardPasteOverride();
    
    // Also try after a delay (in case Graph/mxClipboard aren't defined yet)
    setTimeout(function() {
        initDuplicateCellsOverride();
        initClipboardPasteOverride();
    }, 1000);
    
    // Also try on DOMContentLoaded
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function() {
            initDuplicateCellsOverride();
            initClipboardPasteOverride();
        });
    }
}

// The result cell of an element on its lead, or of a line on the line itself.
function createResultPlaceholder(graph, parentEdge, componentCell, logicalShape) {
    if (graph && graph._elxxxSkipPlaceholders) return;
    insertEmptyResult(graph, parentEdge, componentCell, logicalShape || 'Result');
}

function applyResultBoxesHook() {
    if (typeof mxGraph === 'undefined' || typeof mxConnectionHandler === 'undefined' || originalGraphAddEdge !== null) return;
    originalGraphAddEdge = mxGraph.prototype.addEdge;
    mxGraph.prototype.addEdge = function (edge, parent, source, target, index) {
        // Prevent recursive re-entry when our own placeholder creation triggers internal addEdge calls
        if (this._elxxxInAddEdge) {
            return originalGraphAddEdge.apply(this, arguments);
        }

        this._elxxxInAddEdge = true;
        try {
            var result = originalGraphAddEdge.apply(this, arguments);

        try {
            if (!result || !source || !target) {
                return result;
            }

            var sourceStyle = source.style || '';
            var targetStyle = target.style || '';
            var edgeStyle = result.style || '';

            var sourceShape = getShapeElxxx(sourceStyle);
            var targetShape = getShapeElxxx(targetStyle);
            var edgeShape = getShapeElxxx(edgeStyle);

            // 1) Placeholders for Line elements (Bus-to-Bus edges with shapeELXXX=Line)
            // Lines created via import use insertEdge, so they go through addEdge but not the connect handler.
            var sourceIsBus = isBusStyle(sourceStyle);
            var targetIsBus = isBusStyle(targetStyle);
            var edgeIsLine = (edgeShape === 'Line' || edgeShape === 'Line 1ph');

            if (sourceIsBus && targetIsBus && edgeIsLine) {
                var lineHasPlaceholder = false;
                if (result) {
                    var lineChildCount = this.model.getChildCount(result);
                    for (var li = 0; li < lineChildCount; li++) {
                        var lineChild = this.model.getChildAt(result, li);
                        if (!lineChild) continue;
                        var lineChildStyle = this.model.getStyle(lineChild) || '';
                        if (isResultPlaceholderStyle(lineChildStyle)) {
                            lineHasPlaceholder = true;
                            break;
                        }
                    }
                }
                if (!lineHasPlaceholder) {
                    createResultPlaceholder(this, result, result);
                }
            }
            // 2) Placeholders for ALL components connected to a Bus via edges
            // This includes: External Grid, Generator, Load, Motor, Transformer, Shunt Reactor,
            // Capacitor, Static Generator, Asymmetric Static Generator, Asymmetric Load,
            // Impedance, Ward, Extended Ward, Storage, SVC, TCSC, SSC, DC Line,
            // DC Bus, Load DC, Source DC, Switch, VSC, B2B VSC, etc.
            // Switch has results in net.res_switch (p_from_mw, q_from_mvar, i_ka, loading_percent)
            else if ((sourceIsBus && !targetIsBus && targetShape) ||
                (targetIsBus && !sourceIsBus && sourceShape)) {

                var componentCell = sourceIsBus ? target : source;
                var componentShape = sourceIsBus ? targetShape : sourceShape;

                // For edge-based placeholders, check if a placeholder already exists on THIS specific edge
                var edgeHasPlaceholder = false;
                if (result) {
                    // Use model API for consistency with rest of codebase
                    var childCount = this.model.getChildCount(result);
                    for (var i = 0; i < childCount; i++) {
                        var child = this.model.getChildAt(result, i);
                        if (!child) continue;
                        var childStyle = this.model.getStyle(child) || '';
                        if (childStyle && (childStyle.includes('shapeELXXX=Result') || 
                            childStyle.includes('shapeELXXX=ResultExternalGrid'))) {
                            edgeHasPlaceholder = true;
                            break;
                        }
                    }
                }

                // Transformers and Line vertices: only ONE placeholder total (not one per stub edge)
                var componentHasAnyPlaceholder = false;
                if ((isTransformerShape(componentShape) || isLineStyle(componentCell.style || '')) && componentCell.edges) {
                    for (var e = 0; e < componentCell.edges.length; e++) {
                        var existingEdge = componentCell.edges[e];
                        if (!existingEdge) continue;
                        var edgeChildCount = this.model.getChildCount(existingEdge);
                        for (var j = 0; j < edgeChildCount; j++) {
                            var edgeChild = this.model.getChildAt(existingEdge, j);
                            if (!edgeChild) continue;
                            var edgeChildStyle = this.model.getStyle(edgeChild) || '';
                            if (edgeChildStyle && (edgeChildStyle.includes('shapeELXXX=Result') ||
                                edgeChildStyle.includes('shapeELXXX=ResultExternalGrid'))) {
                                componentHasAnyPlaceholder = true;
                                break;
                            }
                        }
                        if (componentHasAnyPlaceholder) break;
                    }
                    if (!componentHasAnyPlaceholder) {
                        var directChildCount = this.model.getChildCount(componentCell);
                        for (var dc = 0; dc < directChildCount; dc++) {
                            var directChild = this.model.getChildAt(componentCell, dc);
                            if (directChild && isResultPlaceholderStyle(this.model.getStyle(directChild) || '')) {
                                componentHasAnyPlaceholder = true;
                                break;
                            }
                        }
                    }
                }

                var singlePlaceholderShape = isTransformerShape(componentShape) || isLineStyle(componentCell.style || '');
                var shouldCreatePlaceholder = !edgeHasPlaceholder &&
                    (!singlePlaceholderShape || !componentHasAnyPlaceholder);

                if (shouldCreatePlaceholder) {
                    createResultPlaceholder(this, result, componentCell, isSourceShape(componentShape) ? 'ResultExternalGrid' : 'Result');
                }
            }           

            
        } catch (err) {
            console.error('ELXXX: Error in addEdge placeholder logic:', err);
        }

        return result;
    } finally {
        this._elxxxInAddEdge = false;
    }
};

    //=============================================================================
    // Connection Handler - Line Creation Logic
    //=============================================================================
    // This code extends mxConnectionHandler to set up Line parameters when
    // connecting two Bus objects together
    //=============================================================================

    //rysowanie linii łączącej obiekty
    //e - mxGraphModel 
    //g - mxCell - finalne połączenie z atrybutami source i target
    mxConnectionHandler.prototype.connect = function () {
        // One undo step: the connection, its values and its result box
        var model = this.graph.getModel();
        model.beginUpdate();
        try {
            return connectElectrisim.apply(this, arguments);
        } finally {
            model.endUpdate();
        }
    };
    var connectElectrisim = function (a, b, c, d) {

    //console.log('connect tutaj')
    if (null != b || this.isCreateTarget(c) || this.graph.allowDanglingEdges) {
        var e = this.graph.getModel(),
            f = !1,
            g = null;
        console.log(e)
        e.beginUpdate();
        try {
            if (null != a && null == b && !this.graph.isIgnoreTerminalEvent(c) && this.isCreateTarget(c) && (b = this.createTargetVertex(c, a), null != b)) {
                d = this.graph.getDropTarget([b], c, d);
                f = !0;
                if (null != d && this.graph.getModel().isEdge(d)) d = this.graph.getDefaultParent();
                else {
                    var k = this.graph.getView().getState(d);
                    if (null != k) {
                        var l = e.getGeometry(b);
                        l.x -= k.origin.x;
                        l.y -= k.origin.y
                    }
                }
                this.graph.addCell(b, d)
            }
            var m = this.graph.getDefaultParent();
            null != a && null != b && e.getParent(a) == e.getParent(b) && e.getParent(e.getParent(a)) != e.getRoot() && (m = e.getParent(a), null != a.geometry && a.geometry.relative && null != b.geometry && b.geometry.relative && (m = e.getParent(m)));
            var n = k = null;
            null != this.edgeState && (k = this.edgeState.cell.value, n = this.edgeState.cell.style);
            g = this.insertEdge(m, null, k, a, b, n);
            if (null != g) {
                this.graph.setConnectionConstraint(g, a, !0, this.sourceConstraint);
                this.graph.setConnectionConstraint(g, b, !1, this.constraintHandler.currentConstraint);
                null != this.edgeState && e.setGeometry(g, this.edgeState.cell.geometry);
                m = e.getParent(a);
                if (this.isInsertBefore(g, a, b, c, d)) {
                    for (l = a; null != l.parent && null != l.geometry && l.geometry.relative && l.parent != g.parent;) l = this.graph.model.getParent(l);
                    null != l && null != l.parent && l.parent == g.parent && e.add(m, g, l.parent.getIndex(l))
                }
                var p = e.getGeometry(g);
                null == p && (p = new mxGeometry, p.relative = !0, e.setGeometry(g, p));
                if (null != this.waypoints &&
                    0 < this.waypoints.length) {
                    var q = this.graph.view.scale,
                        r = this.graph.view.translate;
                    p.points = [];
                    for (a = 0; a < this.waypoints.length; a++) {
                        var t = this.waypoints[a];
                        p.points.push(new mxPoint(t.x / q - r.x, t.y / q - r.y))
                    }
                }
                if (null == b) {
                    var u = this.graph.view.translate,
                        q = this.graph.view.scale,
                        t = null != this.originalPoint ? new mxPoint(this.originalPoint.x / q - u.x, this.originalPoint.y / q - u.y) : new mxPoint(this.currentPoint.x / q - u.x, this.currentPoint.y / q - u.y);
                    t.x -= this.graph.panDx / this.graph.view.scale;
                    t.y -= this.graph.panDy / this.graph.view.scale;
                    p.setTerminalPoint(t, !1)
                }
                this.fireEvent(new mxEventObject(mxEvent.CONNECT, "cell", g, "terminal", b, "event", c, "target", d, "terminalInserted", f))
            }
        } catch (x) {
            mxLog.show(), mxLog.debug(x.message)
        } finally {
            e.endUpdate()
        }

        //ELXXX

        //g - mxCell - linia
        //e - mxGraph

        //ustaw label        
        e.setValue(g, '');

        var parametry = e.getValue(g);

        //jesli linia łączy dwa bus wtedy umożliwij wprowadzanie parametrów linii   
        //do wyszukiwania fraza ELXXX Line
        // Two endpoint patterns become a fully parameterised Line element:
        //   • Bus ↔ Bus (classic pandapower line)
        //   • Switch ↔ Switch (Bus1 → Switch1 → Line → Switch2 → Bus2 — one breaker per cable end)
        // A Bus ↔ Switch edge is just a stub (NotEditableLine) — the Switch ↔ Bus connection
        // itself carries no electrical parameters.
        var isBusEndpoint = function (cell) {
            if (!cell || !cell.style) return false;
            return cell.style.includes('shapeELXXX=Bus') ||
                cell.style.includes('shape=mxgraph.electrical.transmission.busbar');
        };
        var isSwitchEndpoint = function (cell) {
            return !!(cell && cell.style && cell.style.includes('shapeELXXX=Switch'));
        };
        var isLineConnection =
            (isBusEndpoint(g.source) && isBusEndpoint(g.target)) ||
            (isSwitchEndpoint(g.source) && isSwitchEndpoint(g.target));
        if (isLineConnection) {

            //utworzenie parametrów linii
            var listaParametry = mxUtils.createXmlDocument().createElement("object");
            //listaParametry.setAttribute("label", parametry || "");
            listaParametry.setAttribute("from_bus", g.source.mxObjectId);
            listaParametry.setAttribute("to_bus", g.target.mxObjectId);

            //INPUT
            listaParametry.setAttribute("length_km", "1");

            listaParametry.setAttribute("parallel", "1");
            listaParametry.setAttribute("df", "1");

            //możliwość wyboru z biblioteki
            listaParametry.setAttribute("parameters", true);
            // listaParametry.setAttribute("standard_type", false);
            // listaParametry.setAttribute("line_type", true);
            listaParametry.setAttribute("name", "Line");            

            //Load_flow_parameters
            listaParametry.setAttribute("Load_flow_parameters", "");
            listaParametry.setAttribute("r_ohm_per_km", "0");
            listaParametry.setAttribute("x_ohm_per_km", "0");
            listaParametry.setAttribute("c_nf_per_km", "0");
            listaParametry.setAttribute("g_us_per_km", "0");
            listaParametry.setAttribute("max_i_ka", "0");
            listaParametry.setAttribute("type", "cs");

            //Short_circuit_parameters
            listaParametry.setAttribute("Short_circuit_parameters", "");
            listaParametry.setAttribute("r0_ohm_per_km", 0.0); //w specyfikacji PandaPower jako nan
            listaParametry.setAttribute("x0_ohm_per_km", "0"); //w specyfikacji PandaPower jako nan
            listaParametry.setAttribute("c0_nf_per_km", "0"); //w specyfikacji PandaPower jako nan
            listaParametry.setAttribute("endtemp_degree", "250");

           
            //listaParametry.setAttribute("max_loading_percent", "0"); //w specyfikacji PandaPower jako nan
            //listaParametry.setAttribute("endtemp_degree", "0"); //w specyfikacji PandaPower jako nan
            //listaParametry.setAttribute("in_service", "True"); //in_service nie działa

            e.setValue(g, listaParametry)

            e.setStyle(g, g.getStyle() + ";shapeELXXX=Line")
            window.electrisimNumberNames && window.electrisimNumberNames(this.graph, [g]);

            // Create result placeholder for Line - as child of edge with relative positioning
            try {
                var lineExistingId = g.value &&
                    g.value.attributes &&
                    g.value.attributes.placeholderId &&
                    g.value.attributes.placeholderId.nodeValue;

                if (!lineExistingId) {
                    createResultPlaceholder(this.graph, g, g);
                }
            } catch (err) {
                console.error('ELXXX: Error creating placeholder for Line:', err);
            }

        }else{
            e.setStyle(g, g.getStyle() + ";shapeELXXX=NotEditableLine")
        }

        this.select && this.selectCells(g, f ? b : null)
    }
};
}

/** A diagram that was open before these scripts were loaded is drawn once more, with its results as figures. */
function showInstalledFigures() {
    var ui = (typeof App !== 'undefined' && (App._editorUi || App._instance)) || (typeof Editor !== 'undefined' && Editor.ui);
    if (ui && ui.editor && ui.editor.graph) ui.editor.graph.refresh();
}

// Apply hook when mxGraph is available
function waitForMxGraphAndApply() {
    if (typeof mxGraph !== 'undefined' && typeof mxConnectionHandler !== 'undefined') {
        applyResultBoxesHook();
        installResultBoxMoveMemory();
        installResultBoxGrab();
        if (typeof mxGraphView !== 'undefined') installSavedResults(mxGraphView);
        if (typeof Graph !== 'undefined' && resultFigures.install(Graph)) showInstalledFigures();
        return;
    }
    setTimeout(waitForMxGraphAndApply, 50);
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForMxGraphAndApply);
} else {
    waitForMxGraphAndApply();
}
