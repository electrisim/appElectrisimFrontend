/** Finding an element by its name: how well names match what is typed. No DOM: tested in Node. */

const plain = (text) => String(text == null ? '' : text).toLowerCase().replace(/[_\s]+/g, ' ').trim();

/**
 * How well a name matches: 0 it is it, 1 it begins so, 2 a word of it begins so, 3 it is somewhere in it; -1 not at all.
 * Several words may stand in any order: "bus 12" finds "12 MV Bus".
 */
export function matchOf(name, typed) {
    const [text, query] = [plain(name), plain(typed)];
    if (!query) return -1;
    if (text === query) return 0;
    if (text.startsWith(query)) return 1;
    if (text.includes(` ${query}`)) return 2;
    return query.split(' ').every((word) => text.includes(word)) ? 3 : -1;
}

/**
 * @param {Array<{ name: string, type: string }>} elements
 * @returns {Array} those that match, the best first; by the name, else by the type
 */
export function find(elements, typed) {
    const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    const rank = (element) => {
        const own = matchOf(element.name, typed);
        return own >= 0 ? own : plain(typed).length > 2 && matchOf(element.type, typed) >= 0 ? 4 : -1;
    };
    return elements.map((element) => ({ element, at: rank(element) })).filter(({ at }) => at >= 0)
        .sort((a, b) => a.at - b.at || byName.compare(a.element.name, b.element.name)).map(({ element }) => element);
}
