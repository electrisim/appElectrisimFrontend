/** "Choose a commune": search over all communes of Poland, with their county, voivodeship and residents. */
import { el } from '../map/mapDom.js?v=f81fa3089c';
import { communeList, findCommunes, where } from './communeData.js?v=0e0777cfba';

export const PICKER_CSS = `
.mg-picker{position:absolute;inset:0;background:rgba(255,255,255,.96);z-index:1300;overflow:auto;padding:22px}
.mg-picker .mg-box{max-width:720px;margin:0 auto}
.mg-picker h3{font-size:18px;margin:0 0 4px}
.mg-picker .mg-search{display:flex;gap:8px;margin:12px 0;flex-wrap:wrap}
.mg-picker .mg-search input{flex:2 1 260px;height:38px;font-size:15px;padding:6px 12px}
.mg-picker .mg-search select{flex:1 1 180px;height:38px}
.mg-picker ul{list-style:none;margin:0;padding:0;border:1px solid #dde3e8;border-radius:6px;overflow:hidden}
.mg-picker li+li{border-top:1px solid #edf1f4}
.mg-picker li button{width:100%;border:0;border-radius:0;display:grid;grid-template-columns:1fr auto;gap:2px 12px;text-align:left;padding:8px 12px;height:auto}
.mg-picker li button:hover,.mg-picker li button:focus-visible{background:#eef5fc}
.mg-picker li span{color:#52606d;font-size:12px;grid-column:1}
.mg-picker li em{font-style:normal;color:#52606d;grid-column:2;grid-row:1/3;align-self:center;font-variant-numeric:tabular-nums}
`;

export class CommunePicker {
    /** actions: { choose(commune), example(), close() } */
    constructor(host, actions) {
        this.actions = actions;
        this.root = el('div', { class: 'mg-picker', style: 'display:none' });
        host.append(this.root);
    }

    async show(canClose) {
        this.root.style.display = '';
        this.root.replaceChildren(el('p', { text: 'Loading the communes of Poland…' }));
        let data;
        try {
            data = await communeList();
        } catch (e) {
            this.root.replaceChildren(el('p', { class: 'emap-message emap-error', text: e.message }), el('button', { type: 'button', text: 'Try again', onclick: () => this.show(canClose) }));
            return;
        }
        const input = el('input', { type: 'text', placeholder: 'Name of the commune, e.g. Lesznowola', 'aria-label': 'Name of the commune', autocomplete: 'off' });
        const region = el('select', { 'aria-label': 'Voivodeship' }, [el('option', { value: '', text: 'All voivodeships' }), ...data.regions.map((r) => el('option', { value: r.name, text: r.name }))]);
        const list = el('ul');
        const count = el('p', { class: 'emap-note', role: 'status' });
        const draw = () => {
            const found = findCommunes(data.communes, input.value, region.value);
            list.replaceChildren(...found.map((c) => el('li', {}, [el('button', { type: 'button', onclick: () => this.actions.choose(c) }, [
                el('b', { text: c.name }), el('span', { text: where(c) }), el('em', { text: `${c.residents.toLocaleString('en-US')} residents` })])])));
            count.textContent = found.length ? `${found.length === 60 ? 'The first 60' : found.length} of ${data.communes.length} communes` : 'No commune has this name. Try fewer letters or another voivodeship.';
        };
        input.addEventListener('input', draw);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('button')?.click(); } });
        region.addEventListener('change', draw);
        this.root.replaceChildren(el('div', { class: 'mg-box' }, [
            el('h3', { text: 'Choose a commune in Poland' }),
            el('p', { style: 'margin:0', text: 'The study then knows its residents, houses and businesses, the solar panels that are on the map, the 110 kV substations, and open land for solar farms. You can change every value.' }),
            el('div', { class: 'mg-search' }, [input, region]),
            el('div', { class: 'emap-row', style: 'margin:0 0 10px' }, [el('button', { type: 'button', text: 'Load example: Lesznowola', style: 'flex:0 0 auto', onclick: () => this.actions.example() }),
                canClose ? el('button', { type: 'button', text: 'Cancel', style: 'flex:0 0 auto', onclick: () => this.hide() }) : null]),
            count, list
        ]));
        draw();
        input.focus();
    }

    hide() {
        this.root.style.display = 'none';
    }

    get open() {
        return this.root.style.display !== 'none';
    }
}
