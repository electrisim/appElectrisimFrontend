/**
 * Finds the places of the result figures on a diagram. Every label has a few spots beside its element: a symbol keeps its
 * figures next to it, a busbar near its name, a line beside its longest run. Of these it takes the one that covers the
 * least of the drawing; labels in each other's way give way in turns.
 *
 * Pure geometry in model coordinates: rectangles { x, y, w, h }, wires { x1, y1, x2, y2 }. resultBoxes.js reads the
 * diagram and writes the result into the cells.
 */
(function (root) {
    'use strict';

    var GAP = 5;            // between an element and its figures
    var CLEAR = 1.5;        // kept free around a label

    // What covering costs. A less convenient spot costs up to PREFERENCE, so a free one always wins.
    var PREFERENCE = 100;
    var ON_WIRE = 150;
    var ON_NAME = 700;
    var ON_SYMBOL = 1000;
    var ON_FIGURES = 1000;

    function common(a, b, pad) {
        var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + pad;
        var h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + pad;
        return w > 0 && h > 0 ? w * h : 0;
    }

    /** Length of a wire inside a rectangle. */
    function lengthInside(s, r) {
        var from = 0;
        var to = 1;
        var dx = s.x2 - s.x1;
        var dy = s.y2 - s.y1;
        var sides = [[-dx, s.x1 - r.x], [dx, r.x + r.w - s.x1], [-dy, s.y1 - r.y], [dy, r.y + r.h - s.y1]];
        for (var i = 0; i < 4; i++) {
            var p = sides[i][0];
            var q = sides[i][1];
            if (p === 0) {
                if (q < 0) return 0;
            } else if (p < 0) {
                from = Math.max(from, q / p);
            } else {
                to = Math.min(to, q / p);
            }
        }
        return to > from ? (to - from) * Math.sqrt(dx * dx + dy * dy) : 0;
    }

    function boundsOf(s) {
        return s.w !== undefined ? s : { x: Math.min(s.x1, s.x2), y: Math.min(s.y1, s.y2), w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1) };
    }

    /** Things of a drawing by place, so that a label is only compared with what is near. */
    function Grid(things) {
        this.size = 120;
        this.cells = new Map();
        (things || []).forEach(this.add, this);
    }

    Grid.prototype.each = function (r, pad, visit) {
        var s = this.size;
        for (var gx = Math.floor((r.x - pad) / s); gx <= Math.floor((r.x + r.w + pad) / s); gx++) {
            for (var gy = Math.floor((r.y - pad) / s); gy <= Math.floor((r.y + r.h + pad) / s); gy++) visit(gx + ':' + gy);
        }
    };

    Grid.prototype.add = function (thing) {
        var cells = this.cells;
        this.each(boundsOf(thing), 0, function (key) {
            var list = cells.get(key);
            if (list) list.push(thing);
            else cells.set(key, [thing]);
        });
    };

    Grid.prototype.near = function (r) {
        var out = new Set();
        var cells = this.cells;
        this.each(r, CLEAR, function (key) { (cells.get(key) || []).forEach(function (t) { out.add(t); }); });
        return out;
    };

    // ----- spots

    /** Beside a symbol. rect: the symbol as drawn; leads: its wires. */
    function besideSymbol(rect, w, h, leads) {
        var right = rect.x + rect.w + GAP;
        var left = rect.x - GAP - w;
        var middle = rect.y + (rect.h - h) / 2;
        var centre = rect.x + (rect.w - w) / 2;
        var foot = rect.y + rect.h;
        var spots = [
            { x: right, y: middle, side: 'right', cost: 0 },
            { x: left, y: middle, side: 'left', cost: 4 },
            { x: right, y: rect.y, side: 'right', cost: 6 },
            { x: right, y: foot - h, side: 'right', cost: 6 },
            { x: left, y: rect.y, side: 'left', cost: 9 },
            { x: left, y: foot - h, side: 'left', cost: 9 },
            { x: centre, y: foot + GAP - 2, side: 'below', cost: 14 },
            { x: centre, y: rect.y - GAP + 2 - h, side: 'above', cost: 14 },
            { x: right, y: foot, side: 'right', cost: 18 },
            { x: right, y: rect.y - h, side: 'right', cost: 18 },
            { x: left, y: foot, side: 'left', cost: 20 },
            { x: left, y: rect.y - h, side: 'left', cost: 20 }
        ];
        // At the wires, between the symbol and what it is connected to.
        (leads || []).forEach(function (s) {
            var dx = Math.abs(s.x2 - s.x1);
            var dy = Math.abs(s.y2 - s.y1);
            if (dy > h && dx < 1) {
                var y = (s.y1 + s.y2 - h) / 2;
                spots.push({ x: s.x1 + GAP, y: y, side: 'right', cost: 12 }, { x: s.x1 - GAP - w, y: y, side: 'left', cost: 13 });
            } else if (dx > w && dy < 1) {
                var x = (s.x1 + s.x2 - w) / 2;
                spots.push({ x: x, y: s.y1 - 3 - h, side: 'above', cost: 12 }, { x: x, y: s.y1 + 3, side: 'below', cost: 13 });
            }
        });
        return spots;
    }

    /**
     * Along a busbar, near its name.
     * bar: { x, y, w, h }, the longer side is its length; name: rectangle of its name or null; wires: those that meet it.
     */
    function alongBar(bar, w, h, name, wires) {
        var level = bar.w >= bar.h;
        var from = level ? bar.x : bar.y;
        var to = from + (level ? bar.w : bar.h);
        var length = level ? w : h;                 // of the label, along the bar
        var axis = level ? bar.y + bar.h / 2 : bar.x + bar.w / 2;
        var before = axis - GAP + 1 - (level ? h : w);  // above a level bar, left of an upright one
        var after = axis + GAP - 1;
        var home = name ? (level ? name.x + name.w / 2 : name.y + name.h / 2) : from;
        var nameSide = name ? (level ? name.y + name.h / 2 < axis : name.x + name.w / 2 < axis) : true;
        var starts = [from, to - length, (from + to - length) / 2];
        (wires || []).forEach(function (s) {
            var at = level ? [s.x1, s.x2] : [s.y1, s.y2];
            var across = level ? [s.y1, s.y2] : [s.x1, s.x2];
            var c = Math.abs(across[0] - axis) < Math.abs(across[1] - axis) ? at[0] : at[1];
            starts.push(c + GAP - 1, c - GAP + 1 - length);
        });
        if (name) starts.push((level ? name.x + name.w : name.y + name.h) + GAP, (level ? name.x : name.y) - GAP - length);
        var spots = [];
        starts.forEach(function (start) {
            if (to - from > length) start = Math.max(from, Math.min(to - length, start));
            var far = Math.min(PREFERENCE - 20, Math.abs(start + length / 2 - home) * 0.12);
            // Under the name first: the name on one side of the bar, the figures on the other.
            [[after, nameSide ? 0 : 5], [before, nameSide ? 5 : 0]].forEach(function (s) {
                spots.push(level
                    ? { x: start, y: s[0], side: s[0] === after ? 'below' : 'above', cost: far + s[1] }
                    : { x: s[0], y: start, side: s[0] === after ? 'right' : 'left', cost: far + s[1] });
            });
        });
        // Beyond the ends.
        var across = axis - (level ? h : w) / 2;
        [[to + GAP, 'right', 'below'], [from - GAP - length, 'left', 'above']].forEach(function (e) {
            var far = Math.min(PREFERENCE - 20, Math.abs(e[0] + length / 2 - home) * 0.12);
            spots.push(level ? { x: e[0], y: across, side: e[1], cost: far + 12 } : { x: across, y: e[0], side: e[2], cost: far + 12 });
        });
        return spots;
    }

    /** Beside a line: at the middle of its longest run first. points: its route. */
    function alongLine(points, w, h) {
        var runs = [];
        for (var i = 1; i < points.length; i++) {
            var a = points[i - 1];
            var b = points[i];
            var length = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
            if (length > 1) runs.push({ a: a, b: b, length: length, upright: Math.abs(b.y - a.y) >= Math.abs(b.x - a.x) });
        }
        runs.sort(function (p, q) { return q.length - p.length; });
        var spots = [];
        runs.slice(0, 4).forEach(function (run, order) {
            [0.5, 0.35, 0.65, 0.2, 0.8].forEach(function (t, k) {
                var x = run.a.x + (run.b.x - run.a.x) * t;
                var y = run.a.y + (run.b.y - run.a.y) * t;
                // Beside a slanted run the corner of the label must stay clear of it.
                var slope = run.upright ? Math.abs((run.b.x - run.a.x) / (run.b.y - run.a.y)) * h / 2 : Math.abs((run.b.y - run.a.y) / (run.b.x - run.a.x)) * w / 2;
                var cost = Math.min(PREFERENCE - 20, order * 12 + k * 5);
                if (run.upright) {
                    spots.push({ x: x + GAP + slope, y: y - h / 2, side: 'right', cost: cost }, { x: x - GAP - slope - w, y: y - h / 2, side: 'left', cost: cost + 2 });
                } else {
                    spots.push({ x: x - w / 2, y: y - GAP + 2 - slope - h, side: 'above', cost: cost }, { x: x - w / 2, y: y + GAP - 2 + slope, side: 'below', cost: cost + 2 });
                }
            });
        });
        return spots;
    }

    // ----- choice

    function coverCost(r, scene) {
        var cost = 0;
        scene.symbols.near(r).forEach(function (s) { var a = common(r, s, CLEAR); if (a) cost += ON_SYMBOL + a; });
        scene.names.near(r).forEach(function (n) { var a = common(r, n, CLEAR); if (a) cost += ON_NAME + a; });
        scene.wires.near(r).forEach(function (s) { var l = lengthInside(s, r); if (l) cost += ON_WIRE + 4 * l; });
        return cost;
    }

    /**
     * The best spot for every label.
     * @param {Array<{ w: number, h: number, spots: Array<{ x, y, side, cost }> }>} labels
     * @param {{ symbols: rect[], names: rect[], wires: segment[], taken?: rect[] }} drawing  taken: labels that stay
     * @returns {Array<{ x, y, w, h, side } | null>} in the order of the labels; null for a label without spots
     */
    function place(labels, drawing) {
        var scene = { symbols: new Grid(drawing.symbols), names: new Grid(drawing.names), wires: new Grid(drawing.wires) };
        (drawing.taken || []).forEach(scene.symbols.add, scene.symbols);
        var items = labels.map(function (label) {
            var spots = label.spots.map(function (s) {
                var r = { x: s.x, y: s.y, w: label.w, h: label.h, side: s.side };
                r.cost = s.cost + coverCost(r, scene);
                return r;
            }).sort(function (a, b) { return a.cost - b.cost; });
            return { spots: spots, free: spots.filter(function (s) { return s.cost < ON_WIRE; }).length, at: null };
        });
        // Labels near each other compete for the space: a grid of all spots tells who meets whom.
        var reach = new Grid();
        items.forEach(function (item) {
            if (!item.spots.length) return;
            var x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
            item.spots.forEach(function (s) {
                x1 = Math.min(x1, s.x); y1 = Math.min(y1, s.y);
                x2 = Math.max(x2, s.x + s.w); y2 = Math.max(y2, s.y + s.h);
            });
            item.zone = { x: x1, y: y1, w: x2 - x1, h: y2 - y1, item: item };
            reach.add(item.zone);
        });

        function best(item) {
            var others = [];
            reach.near(item.zone).forEach(function (z) { if (z.item !== item && z.item.at) others.push(z.item.at); });
            var chosen = null;
            var lowest = Infinity;
            for (var i = 0; i < item.spots.length && item.spots[i].cost < lowest; i++) {
                var s = item.spots[i];
                var cost = s.cost;
                for (var k = 0; k < others.length && cost < lowest; k++) {
                    var a = common(s, others[k], CLEAR);
                    if (a) cost += ON_FIGURES + a;
                }
                if (cost < lowest) { lowest = cost; chosen = s; }
            }
            item.total = lowest;
            return chosen;
        }

        // Those with the least choice first; then a few rounds in which each may take a better spot.
        var order = items.filter(function (i) { return i.spots.length; }).sort(function (a, b) { return a.free - b.free || a.spots[0].cost - b.spots[0].cost; });
        order.forEach(function (item) { item.at = best(item); });
        for (var round = 0; round < 4; round++) {
            var moved = false;
            order.forEach(function (item) {
                var was = item.at;
                item.at = best(item);
                if (item.at !== was) moved = true;
            });
            if (!moved) break;
            // A label without a free spot asks its neighbours to make room.
            order.forEach(function (item) { if (item.total >= ON_WIRE) makeRoom(item); });
        }

        function makeRoom(item) {
            var keep = item.at;
            var before = item.total;
            for (var i = 0; i < item.spots.length && item.spots[i].cost < ON_WIRE; i++) {
                var spot = item.spots[i];
                var inTheWay = [];
                reach.near(item.zone).forEach(function (z) { if (z.item !== item && z.item.at && common(spot, z.item.at, CLEAR)) inTheWay.push(z.item); });
                if (inTheWay.length !== 1) continue;
                var other = inTheWay[0];
                var had = other.at;
                var hadCost = other.total;
                item.at = spot;
                other.at = null;
                other.at = best(other);
                if (spot.cost + other.total < before + hadCost - 1) {
                    item.total = spot.cost;
                    return;
                }
                other.at = had;
                other.total = hadCost;
                item.at = keep;
            }
        }

        return items.map(function (item) { return item.at; });
    }

    root.resultLayout = { besideSymbol: besideSymbol, alongBar: alongBar, alongLine: alongLine, place: place, common: common, lengthInside: lengthInside };
})(typeof window !== 'undefined' ? window : globalThis);
