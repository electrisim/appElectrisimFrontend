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

/**
 * The name of a copy: the next number for "Load 3", otherwise "Feeder North (2)". A number at the end of a name of one's
 * own is not counted on: "Cable 240" or "T1 110/20" mean something else.
 * @param {string} shape e.g. "Load"
 */
export function copyName(old, shape, taken) {
    if (shape && old.startsWith(shape + ' ') && /^\d+$/.test(old.slice(shape.length + 1))) return nextName(shape, taken);
    const base = old.replace(/\s*\(\d+\)$/, '');
    const used = new Set(taken);
    for (let n = 2; ; n++) if (!used.has(`${base} (${n})`)) return `${base} (${n})`;
}

/**
 * Pasted or duplicated elements had the name of the original, so that two rows of a result table could not be told
 * apart. A name that nothing else has stays: cut and paste, or a paste into another diagram.
 */
export function renameCopies(graph, cells) {
    const model = graph.getModel();
    const copies = [];
    const collect = (cell) => {
        if (/shapeELXXX=/.test(cell?.style || '') && cell.value?.getAttribute?.('name')) copies.push(cell);
        (cell?.children || []).forEach(collect);
    };
    cells.forEach(collect);
    const fresh = new Set(copies);
    const nameOf = (cell) => cell?.value?.getAttribute?.('name');
    const taken = new Set(Object.values(model.cells).filter((c) => !fresh.has(c)).map(nameOf).filter(Boolean));
    model.beginUpdate();
    try {
        for (const cell of copies) {
            const old = nameOf(cell);
            if (!taken.has(old)) { taken.add(old); continue; }
            const name = copyName(old, /shapeELXXX=([^;]+)/.exec(cell.style)?.[1], taken);
            taken.add(name);
            const value = cell.value.cloneNode(true);
            value.setAttribute('name', name);
            if (value.getAttribute('label') === old) value.setAttribute('label', name);
            model.setValue(cell, value);
            (cell.children || []).filter((c) => typeof c.value === 'string' && c.value === old).forEach((c) => model.setValue(c, name));
        }
    } finally {
        model.endUpdate();
    }
}

if (typeof window !== 'undefined') {
    window.electrisimNumberNames = numberNames;
    window.electrisimRenameCopies = renameCopies;
}
