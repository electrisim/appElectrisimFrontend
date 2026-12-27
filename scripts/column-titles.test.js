/**
 * Names of data fields for the table of all elements (js/electrisim/elementPanel/columnTitles.js): every field that occurs
 * in the templates has a readable title with its unit, and titles of one kind of element do not repeat.
 * Run: node scripts/column-titles.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const WEB = path.join(__dirname, '../src/main/webapp');

async function load() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'el-titles-'));
    try {
        fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
        ['elementPanel/columnTitles.js', 'elementPanel/fields.js', 'utils/unitNames.js'].forEach((f) => {
            fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
            fs.copyFileSync(path.join(WEB, 'js/electrisim', f), path.join(dir, f));
        });
        return await import(pathToFileURL(path.join(dir, 'elementPanel/columnTitles.js')).href);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/** kind of element -> the names of its fields, from all templates */
function fieldsInTemplates() {
    const found = new Map();
    const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.(?:drawio|xml)$/.test(e.name) ? [path.join(dir, e.name)] : []));
    for (const file of files(path.join(WEB, 'templates'))) {
        const text = fs.readFileSync(file, 'utf8');
        const pages = [...text.matchAll(/<diagram[^>]*>([\s\S]*?)<\/diagram>/g)].map(([, page]) => (page.trim().startsWith('<') ? page
            : decodeURIComponent(zlib.inflateRawSync(Buffer.from(page.trim(), 'base64')).toString())));
        for (const page of pages.length ? pages : [text]) {
            for (const [, attributes, style] of page.matchAll(/<(?:object|UserObject)\s([^>]*)>\s*<mxCell[^>]*style="([^"]*)"/g)) {
                const [, type] = /shapeELXXX=([^;]*)/.exec(style) || [];
                if (!type) continue;
                const names = found.get(type) || found.set(type, new Set()).get(type);
                [...attributes.matchAll(/([\w:]+)="/g)].forEach(([, name]) => names.add(name));
            }
        }
    }
    return found;
}

(async () => {
    const { columnTitle } = await load();
    const titles = (type, ...names) => names.map((name) => columnTitle(type, name));
    assert.deepStrictEqual(titles('Transformer', 'sn_mva', 'vk_percent', 'tap_pos', 'vk0_percent', 'pfe_kw', 'vm_lower_pu'),
        ['Rated power [MVA]', 'Short-circuit uk [%]', 'Tap position', 'uk0 [%]', 'Iron losses [kW]', 'Vm lower [p.u.]'], 'as in the panel, else by its parts');
    assert.deepStrictEqual(titles('Line', 'length_km', 'r0_ohm_per_km', 'c0_nf_per_km', 'g_us_per_km', 'from_bus', 'in_service', 'endtemp_degree'),
        ['Length [km]', 'R0\u2032 [\u03a9/km]', 'C0\u2032 [nF/km]', 'G\u2032 [\u00b5S/km]', 'From busbar', 'In service', 'End temperature [\u00b0C]']);
    assert.deepStrictEqual(titles('Impedance', 'rn_ohm', 'z1_x_ohm', 'x_cvar_ohm', 'max_p_mw', 'generator_type'), ['RN [\u03a9]', 'Z1 X [\u03a9]', 'X C [\u03a9]', 'P max [MW]', 'Generator type']);
    assert.deepStrictEqual(titles('Generator', 'dyn_exc_KA', 'dyn_exc_TA', 'I_diff_a'), ['Dyn exc KA', 'Dyn exc TA', 'I diff [A]'], 'the gain KA is no current');

    const found = fieldsInTemplates();
    assert(found.size > 20 && found.get('Transformer').size > 40, 'the templates were read');
    const units = /\[(?:M?VA|kVA|MW|kW|Mvar|kvar|MWh|kV|kA|A|%|p\.u\.|\u00b0C?|\u03a9|\u03a9\/km|nF\/km|\u00b5S\/km|km|ms|s|m\/s|kW\/m\u00b2|EUR\/MWh|EUR\/MW\u00b2|\u00d7 In)\]$/;
    for (const [type, names] of found) {
        const seen = new Map();
        for (const name of names) {
            const title = columnTitle(type, name);
            assert(title && !/_|undefined/.test(title) && !/^[a-z]{3}/.test(title.replace(/^(?:cos|tan|ukr)/, '')), `${type} ${name}: ${title}`);
            if (title.includes('[')) assert(units.test(title), `${type} ${name}: ${title}`);
            assert(!/_(?:mva|mw|kv|ka|percent|ohm|km|pu)$/.test(name) || title.includes('['), `${name} has a unit: ${title}`);
            assert(!seen.has(title) || /^(?:efficiency|q_cap|kvar)/.test(name), `${type}: ${name} and ${seen.get(title)} are both "${title}"`);
            seen.set(title, name);
        }
    }
    console.log('column titles: ok');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
