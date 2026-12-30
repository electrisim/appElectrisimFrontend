/**
 * What stands beside the network when it is arranged: texts with the name of an element go with it, remarks stay near
 * what they are about, titles and tables keep their side of the network, and nothing ends up under it.
 */
import { facing, seenBox, terminalAt } from '../autoConnect/rules.js?v=181acf5847';
import { isNameplate } from '../utils/nameplates.js?v=36ea8937c1';
import { boxOf, isBar, kindOf, nameOf, turnOf } from '../utils/networkCells.js?v=2283694c7e';
import { portsOf } from './readNetwork.js?v=1137a5b438';

const NEAR = 90; // so far from an element a text with its name belongs to it
const ABOUT = 150; // and any remark is about it
const MARGIN = 14; // free around a remark
const STEP = 20;

const plain = (text) => String(text || '').replace(/<[^>]*>|&nbsp;/g, ' ').toLowerCase().replace(/[^a-z0-9]/g, '');
const middle = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const apart = (a, b) => Math.hypot(Math.max(a.x - b.x - b.w, b.x - a.x - a.w, 0), Math.max(a.y - b.y - b.h, b.y - a.y - a.h, 0));
const touches = (a, b, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const moved = (b, x, y) => ({ ...b, x: b.x + x, y: b.y + y });

/** The box around all boxes. */
export function around(boxes) {
    const [x, y] = ['x', 'y'].map((k) => Math.min(...boxes.map((b) => b[k])));
    return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

/** The nearest place to a box where nothing is, in steps; right of everything when there is none. */
export function freePlace(box, taken, within) {
    const isFree = (x, y) => {
        const at = moved(box, x, y);
        return !taken.some((b) => touches(at, b, MARGIN));
    };
    if (isFree(0, 0)) return { x: 0, y: 0 };
    const most = Math.ceil(Math.max(within.w, within.h) / STEP);
    for (let r = 1; r <= Math.min(most, 150); r++) {
        const ring = [];
        for (let i = -r; i <= r; i++) ring.push([i, -r], [i, r], [-r, i], [r, i]);
        ring.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
        const at = ring.map(([i, j]) => [i * STEP, j * STEP]).find(([x, y]) => {
            const b = moved(box, x, y);
            return b.y >= within.y - box.h - STEP && b.x >= within.x - STEP && b.x + b.w <= within.x + within.w + STEP && b.y + b.h <= within.y + within.h + STEP && isFree(x, y);
        });
        if (at) return { x: at[0], y: at[1] };
    }
    return { x: within.x + within.w + 2 * STEP - box.x, y: Math.max(0, within.y - box.y) };
}

/** What cells take in the diagram as it is shown now, with their texts; edges piece by piece. */
export function shownBoxes(graph, cells) {
    const { scale, translate } = graph.view;
    const inDiagram = (r) => ({ x: r.x / scale - translate.x, y: r.y / scale - translate.y, w: r.width / scale, h: r.height / scale });
    const boxes = [];
    const add = (cell) => {
        const state = graph.view.getState(cell);
        if (!state) return;
        if (cell.edge) {
            const points = (state.absolutePoints || []).filter(Boolean);
            points.slice(1).forEach((q, i) => boxes.push(inDiagram({ x: Math.min(points[i].x, q.x), y: Math.min(points[i].y, q.y), width: Math.abs(points[i].x - q.x), height: Math.abs(points[i].y - q.y) })));
        } else if (state.width > 0) {
            boxes.push(cell.geometry.relative ? inDiagram(state) : seenBox(boxOf(graph.model, cell), turnOf(cell)));
        }
        const text = state.text && state.text.boundingBox;
        if (text && text.width > 0) boxes.push(inDiagram(text));
        (cell.children || []).forEach(add);
    };
    cells.forEach(add);
    return boxes.filter((b) => Number.isFinite(b.x + b.y + b.w + b.h));
}

/** The side of an element on which a box stands. */
function sideOf(box, element) {
    const [p, q] = [middle(box), middle(element)];
    const [dx, dy] = [(p.x - q.x) / (element.w + box.w), (p.y - q.y) / (element.h + box.h)];
    return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'above' : 'below';
}

/** The sides of an element at which it has no wire. */
function freeSides(model, cell) {
    const [box, turn] = [boxOf(model, cell), turnOf(cell)];
    const taken = portsOf(cell).map((port) => ['above', '', 'below'][facing(box, port, turn) + 1] || (terminalAt(box, port, turn).x < box.x + box.w / 2 ? 'left' : 'right'));
    return ['left', 'right', 'below', 'above'].filter((side) => !taken.includes(side));
}

const ALIGN = { left: ['right', 'middle'], right: ['left', 'middle'], above: ['center', 'bottom'], below: ['center', 'top'] };

/**
 * Remembers what stands beside the network before it is arranged.
 * @param {mxCell[]} parts everything that will be arranged, wires included
 * @param {Iterable<mxCell>} groups the groups around them, which are no remarks
 * @returns {() => void} moves it, when the network is in its new place and shown there
 */
export function rememberNotes(graph, parts, groups = []) {
    const { model } = graph;
    const own = new Set([...parts, ...groups]);
    const elements = parts.filter((cell) => cell.vertex).map((cell) => ({ cell, name: plain(nameOf(cell)), was: seenBox(boxOf(model, cell), turnOf(cell)) }));
    const old = around(shownBoxes(graph, parts));
    const [names, notes] = [[], []];
    for (const cell of Object.values(model.cells)) {
        if (own.has(cell) || !cell.vertex || !cell.geometry || cell.geometry.relative || isNameplate(cell) || model.isVertex(cell.parent) || /(?:^|;)shapeELXXX=(?:FlowArrow|Result)/.test(cell.style || '')) continue;
        const boxes = shownBoxes(graph, [cell]);
        if (!boxes.length) continue;
        const box = boxOf(model, cell);
        const seen = around(boxes);
        const said = plain(graph.convertValueToString(cell));
        const isSmall = seen.w <= 320 && seen.h <= 130;
        const nearest = (list, most) => list.map((e) => [apart(seen, e.was), e]).filter(([d]) => d < most).sort((p, q) => p[0] - q[0]).map(([, e]) => e);
        const named = isSmall && kindOf(cell) === 'other' && said.length > 1
            ? nearest(elements.filter((e) => e.name.length > 1 && said.includes(e.name)), NEAR).sort((p, q) => q.name.length - p.name.length)[0] : null;
        if (named) names.push({ cell, box, of: named });
        else notes.push({ cell, box, seen, of: isSmall ? nearest(elements, ABOUT)[0] : null });
    }

    const move = (cell, x, y) => {
        if (!x && !y) return;
        const g = cell.geometry.clone();
        g.x += x;
        g.y += y;
        model.setGeometry(cell, g);
    };
    const nowOf = ({ cell }) => seenBox(boxOf(model, cell), turnOf(cell));

    const placeName = ({ cell, box, of }) => {
        const now = nowOf(of);
        const [p, q] = [middle(of.was), middle(now)];
        if (isBar(of.cell)) {
            const atLeft = middle(box).x <= p.x;
            move(cell, atLeft ? now.x - of.was.x : now.x + now.w - of.was.x - of.was.w, q.y - p.y);
            return;
        }
        const side = sideOf(box, of.was);
        const free = freeSides(model, of.cell);
        if (free.includes(side)) {
            move(cell, q.x - p.x, q.y - p.y);
            return;
        }
        const [to] = free;
        const x = to === 'left' ? now.x - 6 - box.w : to === 'right' ? now.x + now.w + 6 : q.x - box.w / 2;
        const y = to === 'above' ? now.y - 4 - box.h : to === 'below' ? now.y + now.h + 4 : q.y - box.h / 2;
        move(cell, x - box.x, y - box.y);
        graph.setCellStyles('align', ALIGN[to][0], [cell]);
        graph.setCellStyles('verticalAlign', ALIGN[to][1], [cell]);
    };

    /** Large remarks that stand together stay together. */
    const blocksOf = (list) => list.reduce((blocks, note) => {
        const near = blocks.filter((block) => block.some((other) => !note.of && !other.of && apart(note.seen, other.seen) < 30));
        return [...blocks.filter((block) => !near.includes(block)), [...near.flat(), note]];
    }, []);

    return () => {
        names.forEach(placeName);
        const taken = shownBoxes(graph, parts).concat(names.map(({ cell }) => boxOf(model, cell)));
        const now = around(taken);
        blocksOf(notes).map((block) => ({ block, box: around(block.map((n) => n.seen)) })).sort((p, q) => p.box.y - q.box.y || p.box.x - q.box.x).forEach(({ block, box }) => {
            const [{ of }] = block;
            const by = { x: 0, y: 0 };
            if (of) {
                const [p, q] = [middle(of.was), middle(nowOf(of))];
                Object.assign(by, { x: q.x - p.x, y: q.y - p.y });
            } else if (box.y + box.h <= old.y) by.y = now.y - old.y;
            else if (box.y >= old.y + old.h) by.y = now.y + now.h - old.y - old.h;
            else if (box.x >= old.x + old.w) by.x = now.x + now.w - old.x - old.w;
            else if (box.x + box.w <= old.x) by.x = now.x - old.x;
            const at = moved(box, by.x, by.y);
            const on = freePlace(at, taken, now);
            taken.push(moved(at, on.x, on.y));
            block.forEach(({ cell }) => move(cell, Math.round(by.x + on.x), Math.round(by.y + on.y)));
        });
    };
}
