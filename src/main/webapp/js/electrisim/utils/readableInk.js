/** Colours of texts that can be read on their ground. No DOM: tested in Node (scripts/dark-diagram.test.js). */

const NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', orange: '#ffa500', gray: '#808080', grey: '#808080' };
const ENOUGH = 4.5; // WCAG AA for small texts

/** [r, g, b] from 0 to 1, or null when it is no colour that we know. */
export function rgbOf(color) {
    const c = String(color || '').trim().toLowerCase();
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(NAMED[c] || c);
    if (hex) return (hex[1].length === 3 ? [...hex[1]].map((d) => d + d) : hex[1].match(/../g)).map((d) => parseInt(d, 16) / 255);
    const parts = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(c);
    return parts ? parts.slice(1, 4).map((d) => Math.min(255, Number(d)) / 255) : null;
}

const linear = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (rgb) => rgb.map(linear).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);

export function contrast(a, b) {
    const [high, low] = [a, b].map((c) => luminance(rgbOf(c))).sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
}

const hexOf = (rgb) => `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

/** The same colour, as much lighter or darker as it takes to read it on this ground; black and white and the greys change sides. */
export function inkOn(color, ground) {
    const [own, under] = [rgbOf(color), rgbOf(ground)];
    if (!own || !under || contrast(color, ground) >= ENOUGH) return color;
    if (Math.max(...own) - Math.min(...own) < 0.08) {
        const other = hexOf(own.map((v) => 1 - v));
        if (contrast(other, ground) >= ENOUGH) return other;
    }
    const target = luminance(under) < 0.18 ? 1 : 0; // towards white on a dark ground, else towards black
    for (let k = 0.05; k < 1; k += 0.05) {
        const mixed = hexOf(own.map((v) => v + (target - v) * k));
        if (contrast(mixed, ground) >= ENOUGH) return mixed;
    }
    return target ? '#ffffff' : '#000000';
}

/** The same for the colours inside the HTML of a label; those of its grounds stay. */
export const htmlOn = (html, ground) => String(html).replace(/((?:<font[^>]*\scolor=["']?)|(?:[;"'\s]color:\s*))(#[0-9a-f]{3,6}\b|rgba?\([^)]*\)|[a-z]+)/gi,
    (all, before, color) => (rgbOf(color) ? before + inkOn(color, ground) : all));
