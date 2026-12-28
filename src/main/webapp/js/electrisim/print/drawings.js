/**
 * The pages of a diagram as SVG, as large as they are drawn, ready to be put on a sheet: images are part of it, so that a
 * print does not wait for files.
 */
import { lineWidth } from './sheet.js?v=f422c79d42';
import { diagramLegend } from '../utils/diagramColours.js?v=a9c30be429';

const EDGE = 2; // px: lines at the border keep their width

/** A graph that shows another page than the current one; without a visible place in the window. */
function graphOf(ui, page) {
    const { graph } = ui.editor;
    if (page === ui.currentPage || !page) return { graph, done: () => {} };
    const other = ui.createTemporaryGraph(graph.stylesheet);
    ui.updatePageRoot(page);
    const { getGlobalVariable } = other;
    other.getGlobalVariable = function (name) {
        if (name === 'page') return page.getName();
        if (name === 'pagenumber') return ui.pages.indexOf(page) + 1;
        return name === 'pagecount' ? ui.pages.length : getGlobalVariable.apply(this, arguments);
    };
    document.body.appendChild(other.container);
    other.model.setRoot(page.root);
    return { graph: other, done: () => other.container.remove() };
}

/** The size of the smallest texts, in px: the figures of the results, where there are some. */
function smallestText(graph) {
    const sizes = Object.values(graph.model.cells).map((cell) => graph.view.getState(cell))
        .filter((state) => state && state.text && state.text.node && state.text.value).map((state) => Number(state.style.fontSize) || 11);
    return sizes.length ? Math.min(...sizes) : 11;
}

/**
 * @returns {Promise<{ svg: SVGElement, width, height, text, legend, name } | null>} null for an empty page; text: the size
 *   of the smallest texts in px, legend: what the colours mean
 */
export async function drawingOf(ui, page) {
    const { graph, done } = graphOf(ui, page);
    try {
        const { width } = graph.getGraphBounds();
        if (!width) return null;
        const svg = graph.getSvg(null, 1, EDGE, false, false, true, true);
        await new Promise((ready) => ui.editor.convertImages(svg, ready));
        const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number);
        return { svg, width: w, height: h, text: smallestText(graph), legend: diagramLegend(graph, false), name: page ? page.getName() : '' };
    } finally {
        done();
    }
}

const images = new Map(); // image and scale -> the image with its lines as wide as they have to be

function wideImage(uri, scale) {
    const key = `${scale}|${uri}`;
    if (!images.has(key)) {
        if (images.size > 300) images.clear();
        const [, coded, data] = /^data:image\/svg\+xml(;base64|[^,]*),(.*)$/s.exec(uri) || [];
        let wide = uri;
        try {
            const text = data && (coded === ';base64' ? new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0))) : decodeURIComponent(data));
            if (text) wide = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text.replace(/(stroke-width[=:]\s*"?)([\d.]+)/g, (_, name, px) => name + lineWidth(Number(px), scale).toFixed(2)))}`;
        } catch (e) { /* not a symbol of ours */ }
        images.set(key, wide);
    }
    return images.get(key);
}

/** The content of a drawing for a sheet on which a pixel is so many mm: thin lines get wider. */
export function contentFor({ svg }, scale) {
    const copy = svg.cloneNode(true);
    if (lineWidth(1, scale) > 1.05) {
        copy.querySelectorAll('[stroke]:not([stroke="none"])').forEach((el) => {
            if (/^(?:text|g)$/.test(el.localName)) return;
            el.setAttribute('stroke-width', lineWidth(Number(el.getAttribute('stroke-width') || 1), scale).toFixed(2));
        });
        copy.querySelectorAll('image').forEach((el) => {
            const name = el.hasAttribute('href') ? 'href' : 'xlink:href';
            const uri = el.getAttribute(name) || '';
            if (uri.startsWith('data:image/svg+xml')) el.setAttribute(name, wideImage(uri, scale));
        });
    }
    return [...copy.childNodes];
}
