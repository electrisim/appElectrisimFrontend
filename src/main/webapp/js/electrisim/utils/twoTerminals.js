/**
 * The two busbars of a DC Line, TCSC or B2B VSC: left terminal "from", right terminal "to". The direction decides which
 * way the set power flows; it used to follow the order in which the two connections were drawn.
 */
const BUS = /(?:^|;)shapeELXXX=(?:DC )?Bus(?:;|$)/;

/** @returns {{busFrom: string, busTo: string} | {}} empty while one side is open */
export function busesByTerminal(cell, graph) {
    const edges = cell?.edges?.length ? cell.edges : graph?.getModel?.().getEdges?.(cell) || [];
    const ends = edges.map((edge) => {
        const starts = edge.source === cell;
        const at = new RegExp(`(?:^|;)${starts ? 'exit' : 'entry'}X=([-0-9.]+)`).exec(edge.style || '');
        return { bus: starts ? edge.target : edge.source, x: at ? Number(at[1]) : NaN };
    }).filter((end) => end.bus && BUS.test(end.bus.style || ''));
    if (ends.length < 2) return {};
    if (ends[0].x > ends[1].x) ends.reverse();
    const id = (end) => String(end.bus.mxObjectId || '').replace('#', '_');
    return { busFrom: id(ends[0]), busTo: id(ends[1]) };
}
