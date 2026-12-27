/**
 * The window shown when the editor opens without a diagram: new diagram, open a file, or one of three networks
 * that are ready to calculate. Replaces draw.io's splash dialog, which was headed "Device" and offered the two
 * buttons only.
 *
 * app.min.js creates it with new SplashDialog(ui) and shows .container at the size of .width and .height.
 */
/* global LocalFile */
// Within the free plan (FREE_TIER_MAX_BUSES), so that the first study of a newcomer runs.
export const EXAMPLES = [
    { url: 'transmission/case9.drawio', title: 'IEEE 9 bus', note: '345 kV transmission' },
    { url: 'industrial/industrial_plant_6kV_motors.drawio', title: 'Industrial plant', note: '6 kV motors and cables' },
    { url: 'renewables/islanded_microgrid.drawio', title: 'Island microgrid', note: 'Diesel, PV and battery' }
];

const STYLE = `
.eStart{box-sizing:border-box;padding:6px 10px 0;font-family:Helvetica,Arial,sans-serif;color:#1f2937;text-align:left;}
.eStart *{box-sizing:border-box;}
.eStart-head{display:flex;align-items:center;gap:12px;margin-bottom:18px;}
.eStart-head img{width:44px;height:44px;}
.eStart-head h2{margin:0;font-size:20px;font-weight:600;}
.eStart-head p{margin:2px 0 0;font-size:13px;color:#5f6368;}
.eStart button{font-family:inherit;cursor:pointer;}
.eStart button:focus-visible{outline:2px solid #1a73e8;outline-offset:2px;}
.eStart-main{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
.eStart-main button{padding:12px 10px;font-size:15px;font-weight:600;border-radius:6px;border:1px solid #1a73e8;}
.eStart-new{background:#1a73e8;color:#fff;}
.eStart-new:hover{background:#1765cc;}
.eStart-open{background:#fff;color:#1a73e8;}
.eStart-open:hover{background:#f1f6fe;}
.eStart h3{margin:20px 0 8px;font-size:13px;font-weight:600;color:#374151;}
.eStart-examples{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;}
.eStart-examples button{display:flex;flex-direction:column;padding:0;background:#fff;border:1px solid #d1d5db;border-radius:6px;overflow:hidden;text-align:left;}
.eStart-examples button:hover{border-color:#1a73e8;}
.eStart-examples button[disabled]{opacity:.55;cursor:progress;}
.eStart-examples img{width:100%;height:84px;object-fit:contain;padding:6px;border-bottom:1px solid #eef0f2;}
.eStart-examples span{display:block;padding:7px 9px 0;font-size:12.5px;font-weight:600;color:#1f2937;}
.eStart-examples small{display:block;padding:1px 9px 8px;font-size:11.5px;color:#5f6368;}
.eStart-foot{display:flex;justify-content:space-between;gap:12px;margin-top:14px;font-size:12px;color:#5f6368;}
.eStart-foot a{color:#1a56c4;text-decoration:none;}
.eStart-foot a:hover{text-decoration:underline;}
.eStart-error{margin-top:10px;font-size:12.5px;color:#b3261e;}
`;

const el = (tag, props = {}, ...children) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children);
    return e;
};
const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

export function StartDialog(ui) {
    if (!document.getElementById('eStartStyle')) {
        document.head.append(el('style', { id: 'eStartStyle', textContent: STYLE }));
    }
    const error = el('div', { className: 'eStart-error', hidden: true });
    error.setAttribute('role', 'alert');

    async function openExample(example, button) {
        button.disabled = true;
        error.hidden = true;
        try {
            const response = await fetch('templates/' + encodePath(example.url));
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const xml = await response.text();
            ui.hideDialog();
            // Opened as an unsaved copy: createFile() would first ask where to save it
            ui.fileLoaded(new LocalFile(ui, xml, example.url.split('/').pop(), true));
        } catch (e) {
            console.error('Example network not opened:', e);
            error.textContent = 'The network could not be loaded. Check your internet connection and try again.';
            error.hidden = false;
            button.disabled = false;
        }
    }

    const create = el('button', { type: 'button', className: 'eStart-new', textContent: 'New diagram…' });
    create.title = 'An empty page or one of the templates';
    create.onclick = () => {
        ui.hideDialog();
        ui.actions.get('new').funct();
    };
    const open = el('button', { type: 'button', className: 'eStart-open', textContent: 'Open a file…' });
    open.title = 'An Electrisim diagram, or a network from pandapower (.py, .json), OpenDSS (.dss), PowerFactory (.dgs), PSS/E (.raw) or MATPOWER (.m)';
    open.onclick = () => ui.actions.get('open').funct();

    const examples = el('div', { className: 'eStart-examples' });
    EXAMPLES.forEach((example) => {
        const image = el('img', { alt: '', loading: 'lazy', src: 'templates/previews/' + encodePath(example.url.replace(/\.drawio$/, '.webp')) });
        image.onerror = () => { image.style.visibility = 'hidden'; };
        const button = el('button', { type: 'button' }, image,
            el('span', { textContent: example.title }), el('small', { textContent: example.note }));
        button.onclick = () => openExample(example, button);
        examples.append(button);
    });

    const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener' });
    this.container = el('div', { className: 'eStart' },
        el('div', { className: 'eStart-head' },
            el('img', { alt: '', src: 'images/logo_Electrisim_removebg-preview.png' }),
            el('div', {}, el('h2', { textContent: 'Electrisim' }),
                el('p', { textContent: 'Draw a network, then run a study from the Simulate menu.' }))),
        el('div', { className: 'eStart-main' }, create, open),
        el('h3', { textContent: 'Or start with a network that is ready to calculate' }),
        examples,
        error,
        el('div', { className: 'eStart-foot' },
            el('span', { textContent: 'Free for networks of up to 10 buses.' }),
            el('span', {}, link('Tutorials', 'https://electrisim.com/tutorials.html'), ' · ',
                link('Documentation', 'https://electrisim.com/documentation.html'))));
    this.width = 520;
    this.height = 348;
    this.init = () => create.focus();
}

if (typeof window !== 'undefined') window.SplashDialog = StartDialog;
