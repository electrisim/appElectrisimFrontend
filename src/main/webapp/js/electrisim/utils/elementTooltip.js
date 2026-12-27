/**
 * What is said about an element under the pointer: its name, type and size, the figures of the last study, and why it has
 * no voltage. On a small scale nobody can read that on the diagram itself.
 */
import { isOutdated, withoutVoltage } from './diagramColours.js?v=d6bb7a0208';
import { attribute, isBar, nameOf, typeOf } from './networkCells.js?v=26063fe5fe';
import { ratingOf } from './nameplates.js?v=36ea8937c1';
import { isOpenSwitch, isOutOfService } from './supply.js?v=160f2b9d6e';
import { formatKv } from './voltageLevels.js?v=a25dcbf8f5';

const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The size of an element in words, also of those whose label does not show it. */
function sizeOf(cell) {
    const get = (name) => attribute(cell, name);
    const number = (name) => Number(get(name)) || 0;
    const type = typeOf(cell);
    if (isBar(cell)) return number('vn_kv') ? [`${formatKv(number('vn_kv'))} kV`] : [];
    if (/^(?:DC )?Line(?: 1ph)?$/.test(type)) return number('length_km') ? [`${Number(number('length_km').toPrecision(4))} km${number('max_i_ka') ? `, ${Math.round(number('max_i_ka') * 1000)} A` : ''}`] : [];
    if (/^switch$/i.test(type)) return [isOpenSwitch(cell) ? 'open' : 'closed'];
    return ratingOf(type, (name) => (name === 'name' ? '' : get(name)));
}

/** The figures of the last study for an element, as they stand beside it. */
function figuresOf(graph, cell) {
    const { resultFigures } = window;
    if (!resultFigures) return '';
    const box = Object.values(graph.model.cells).find((other) => other.vertex && /shapeELXXX=Result/.test(other.style || '') &&
        ((/(?:^|;)connectedTo=([^;]*)/.exec(other.style) || [])[1] === cell.id || other.parent === cell));
    const text = box && resultFigures.studyText(box.style, box.value);
    return text ? resultFigures.labelHtml(text, {}) : '';
}

/** @returns {string} HTML */
export function elementTooltip(graph, cell) {
    const [name, type] = [nameOf(cell), typeOf(cell)];
    const lines = [`<b>${escape(name)}</b>${name.replace(/ \d+$/, '') === type ? '' : ` <span class="esimTipType">${escape(type)}</span>`}`, escape(sizeOf(cell).join(', '))].filter(Boolean);
    const figures = figuresOf(graph, cell);
    if (figures) lines.push(`<div class="esimTipFigures">${figures}</div>${isOutdated(graph) ? '<span class="esimTipType">out of date</span>' : ''}`);
    if (isOutOfService(cell)) lines.push('<span class="esimTipOut">out of service</span>');
    else if (withoutVoltage(graph).has(cell)) lines.push('<span class="esimTipOut">no voltage</span>');
    return lines.map((line) => (line.startsWith('<div') ? line : `<div>${line}</div>`)).join('');
}
