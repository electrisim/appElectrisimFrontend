// variantModel.js - what a network variant changes: added, removed and edited elements of the diagram.
// The variants are stored as JSON on the diagram root cell, like the study settings, so they are part of the file.

const VARIANTS_ATTR = 'electrisim_variants';
const isResult = (style) => /(?:^|;)shapeELXXX=Result/.test(String(style || ''));

const attributesOf = (value) => Object.fromEntries([...(value?.attributes || [])].map((a) => [a.nodeName, a.nodeValue]));
const geometryText = (cell) => (cell.geometry ? mxUtils.getXml(new mxCodec().encode(cell.geometry)) : null);

/** What the diagram holds now: id -> plain data of every element, line and connection. */
export function takeSnapshot(graph) {
    const out = {};
    Object.values(graph.getModel().cells || {}).forEach((c) => {
        if (!c.vertex && !c.edge) return;
        const xml = c.value && typeof c.value === 'object' && c.value.attributes;
        out[c.id] = {
            id: c.id, edge: !!c.edge, connectable: c.connectable !== false, visible: c.visible !== false, style: c.style || '',
            tag: xml ? c.value.nodeName : null, attributes: xml ? attributesOf(c.value) : null, text: xml ? null : (c.value ?? null),
            geometry: geometryText(c), parent: c.parent?.id ?? null, source: c.source?.id ?? null, target: c.target?.id ?? null, result: isResult(c.style)
        };
    });
    return out;
}

/** A style without the outline colour: every study recolours the elements it has read. */
const lookOf = (style) => String(style || '').split(';').filter((part) => part && !part.startsWith('strokeColor=')).join(';');
const SINGLE = ['style', 'text', 'geometry', 'parent', 'source', 'target', 'visible'];

/** The changes that lead from one snapshot to the next. Result boxes count only as part of an element that comes or goes. */
export function compareSnapshots(before, after) {
    const only = (a, b) => {
        const gone = Object.values(a).filter((c) => !b[c.id] && !c.result);
        const ids = new Set(gone.map((c) => c.id));
        return [...gone, ...Object.values(a).filter((c) => !b[c.id] && c.result && ids.has(c.parent))];
    };
    const edited = [];
    Object.values(after).forEach((now) => {
        const old = before[now.id];
        if (!old || now.result) return;
        const edit = { id: now.id };
        SINGLE.forEach((key) => { if (old[key] !== now[key] && (key !== 'style' || lookOf(old.style) !== lookOf(now.style))) edit[key] = [old[key], now[key]]; });
        if (old.attributes && now.attributes) {
            const names = new Set([...Object.keys(old.attributes), ...Object.keys(now.attributes)]);
            names.forEach((n) => {
                const [a, b] = [old.attributes[n] ?? null, now.attributes[n] ?? null];
                if (a !== b) (edit.attributes ??= {})[n] = [a, b];
            });
        }
        if (Object.keys(edit).length > 1) edited.push(edit);
    });
    return { added: only(after, before), removed: only(before, after), edited };
}

export const isEmpty = (c) => !c.added.length && !c.removed.length && !c.edited.length;

/** Elements to insert, with parents before children and the ends of a line before the line. */
export function insertionOrder(records, present) {
    const known = new Set(present), waiting = [...records], out = [];
    const wanted = new Set(records.map((r) => r.id));
    while (waiting.length) {
        const i = waiting.findIndex((r) => [r.parent, r.source, r.target].every((ref) => ref == null || known.has(ref) || !wanted.has(ref)));
        const [next] = waiting.splice(Math.max(i, 0), 1);
        known.add(next.id);
        out.push(next);
    }
    return out;
}

function geometryFrom(xml) {
    if (!xml) return null;
    const doc = mxUtils.parseXml(xml);
    return new mxCodec(doc).decode(doc.documentElement);
}

function valueFrom(record) {
    if (!record.attributes) return record.text;
    const node = mxUtils.createXmlDocument().createElement(record.tag || 'object');
    Object.entries(record.attributes).forEach(([name, value]) => node.setAttribute(name, value));
    return node;
}

/** Makes the changes of a variant (or takes them back). Returns the number of changes that no longer fit. */
export function applyChanges(graph, changes, forward, stash = new Map()) {
    const model = graph.getModel();
    const cellOf = (id) => (id == null ? null : model.getCell(id) || null);
    let skipped = 0;
    const insert = (records) => insertionOrder(records, Object.keys(model.cells || {})).forEach((r) => {
        if (cellOf(r.id)) { skipped++; return; }
        // The same object goes back in, so that Undo still works on it.
        const cell = stash.get(r.id) || new mxCell(null, null, null);
        cell.id = r.id;
        cell.vertex = !r.edge;
        cell.edge = r.edge;
        cell.connectable = r.connectable;
        cell.visible = r.visible;
        cell.value = valueFrom(r);
        cell.style = r.style;
        cell.geometry = geometryFrom(r.geometry);
        // Studies name an element by this identity, which the view would only give it when it draws the cell.
        mxObjectIdentity.get(cell);
        model.add(cellOf(r.parent) || graph.getDefaultParent(), cell);
        if (r.edge) {
            model.setTerminal(cell, cellOf(r.source), true);
            model.setTerminal(cell, cellOf(r.target), false);
        }
    });
    const remove = (records) => insertionOrder(records, []).reverse().forEach((r) => {
        const cell = cellOf(r.id);
        if (!cell) { if (!r.result) skipped++; return; }
        [...(cell.children || [])].filter((c) => isResult(c.style)).forEach((c) => model.remove(c));
        stash.set(r.id, cell);
        model.remove(cell);
    });
    const edit = () => changes.edited.forEach((e) => {
        const cell = cellOf(e.id);
        if (!cell) { skipped++; return; }
        // What the variant replaces is read now, so that taking it back restores exactly that.
        const swap = (pair, current) => { if (forward) pair[0] = current ?? null; return pair[forward ? 1 : 0]; };
        if (e.attributes && cell.value?.cloneNode) {
            const node = cell.value.cloneNode(true);
            Object.entries(e.attributes).forEach(([name, pair]) => {
                const value = swap(pair, node.getAttribute(name));
                if (value == null) node.removeAttribute(name); else node.setAttribute(name, value);
            });
            model.setValue(cell, node);
        }
        if (e.text) model.setValue(cell, swap(e.text, cell.value));
        if (e.style) model.setStyle(cell, swap(e.style, cell.style));
        if (e.visible) model.setVisible(cell, swap(e.visible, cell.visible !== false));
        if (e.geometry) model.setGeometry(cell, geometryFrom(swap(e.geometry, geometryText(cell))));
        if (e.source) model.setTerminal(cell, cellOf(swap(e.source, cell.source?.id)), true);
        if (e.target) model.setTerminal(cell, cellOf(swap(e.target, cell.target?.id)), false);
        if (e.parent) {
            const parent = cellOf(swap(e.parent, cell.parent?.id));
            if (parent && parent !== cell.parent) model.add(parent, cell);
        }
    });
    model.beginUpdate();
    try {
        insert(forward ? changes.added : changes.removed);
        edit();
        remove(forward ? changes.removed : changes.added);
    } finally { model.endUpdate(); }
    return skipped;
}

/** { variants: [{ id, name, date, changes }], active: [id] } of the diagram. */
export function readVariants(graph) {
    try {
        const saved = JSON.parse(graph.getModel().getRoot()?.value?.getAttribute?.(VARIANTS_ATTR) || 'null');
        if (Array.isArray(saved?.variants)) return { variants: saved.variants, active: (saved.active || []).filter((id) => saved.variants.some((v) => v.id === id)) };
    } catch (e) { /* damaged data starts empty */ }
    return { variants: [], active: [] };
}

export function writeVariants(graph, state) {
    const model = graph.getModel(), root = model.getRoot();
    const node = root.value?.cloneNode ? root.value.cloneNode(true) : mxUtils.createXmlDocument().createElement('object');
    if (state.variants.length) node.setAttribute(VARIANTS_ATTR, JSON.stringify(state)); else node.removeAttribute(VARIANTS_ATTR);
    model.setValue(root, node);
}

/** Shows the network with exactly these variants, in the order of the list. */
export function showVariants(graph, wanted, stash) {
    const model = graph.getModel(), state = readVariants(graph);
    const byId = new Map(state.variants.map((v) => [v.id, v]));
    const next = state.variants.filter((v) => wanted.includes(v.id)).map((v) => v.id);
    let same = 0;
    while (same < state.active.length && state.active[same] === next[same]) same++;
    let skipped = 0;
    model.beginUpdate();
    try {
        state.active.slice(same).reverse().forEach((id) => { applyChanges(graph, byId.get(id).changes, false, stash); });
        next.slice(same).forEach((id) => { skipped += applyChanges(graph, byId.get(id).changes, true, stash); });
        state.active = next;
        writeVariants(graph, state);
    } finally { model.endUpdate(); }
    return skipped;
}

/** Runs `task` for each list of variants and leaves the diagram exactly as it was, without steps in Undo. */
export function withEachState(graph, states, task) {
    const model = graph.getModel(), root = model.getRoot(), value = root.value;
    const events = model.eventsEnabled, stash = new Map();
    const start = readVariants(graph).active;
    model.eventsEnabled = false;
    try {
        return states.map((ids) => { showVariants(graph, ids, stash); return task(ids); });
    } finally {
        try {
            showVariants(graph, start, stash);
            root.value = value;
        } finally {
            model.eventsEnabled = events;
            graph.refresh();
        }
    }
}

/** "2 added, 1 removed, 3 changed" */
export function describeChanges(c) {
    const real = (list) => list.filter((r) => !r.result).length;
    return [[real(c.added), 'added'], [real(c.removed), 'removed'], [c.edited.length, 'changed']].filter(([n]) => n).map(([n, word]) => `${n} ${word}`).join(', ') || 'no change';
}
