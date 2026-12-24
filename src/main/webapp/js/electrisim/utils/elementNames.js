/**
 * Names for new symbols: "Bus 1", "Bus 2", ... They all used to be called "Bus", so a message or a result
 * table with four of them could not say which one it meant.
 */

/** @param {string} base e.g. "Bus"  @param {Iterable<string>} taken the names in use */
export function nextName(base, taken) {
    let highest = 0;
    for (const name of taken) {
        const text = String(name || '').trim();
        if (text === base) highest = Math.max(highest, 1);
        else if (text.startsWith(base + ' ') && /^\d+$/.test(text.slice(base.length + 1))) {
            highest = Math.max(highest, Number(text.slice(base.length + 1)));
        }
    }
    return `${base} ${highest + 1}`;
}

/** Number the symbols just placed or lines just drawn. Names with a number of their own (composite blocks) stay. */
export function numberNames(graph, cells) {
    const model = graph.getModel();
    const fresh = new Set(cells);
    const nameOf = (cell) => cell?.value?.getAttribute?.('name');
    const taken = Object.values(model.cells).filter((c) => !fresh.has(c)).map(nameOf).filter(Boolean);
    model.beginUpdate();
    try {
        for (const cell of cells) {
            const old = nameOf(cell);
            if (old == null || /\d\s*$/.test(old)) { if (old) taken.push(old); continue; }
            const base = old.trim() && old.trim() !== '-' ? old.trim() : /shapeELXXX=([^;]+)/.exec(cell.style || '')?.[1];
            if (!base) continue;
            const name = nextName(base, taken);
            taken.push(name);
            const value = cell.value.cloneNode(true);
            value.setAttribute('name', name);
            model.setValue(cell, value);
            // the text next to the symbol
            (cell.children || []).filter((c) => typeof c.value === 'string' && c.value && c.value === old)
                .forEach((c) => model.setValue(c, name));
        }
    } finally {
        model.endUpdate();
    }
}

if (typeof window !== 'undefined') window.electrisimNumberNames = numberNames;
