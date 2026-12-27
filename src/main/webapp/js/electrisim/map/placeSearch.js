/**
 * Search box on the map: a city, a coast, a substation or coordinates. The words go to the public search server of
 * OpenStreetMap (Nominatim) only when the user presses Enter or the button. Its rules allow one request per second and no
 * suggestions while typing.
 */
import { el } from './mapDom.js?v=f81fa3089c';

const SERVER = 'https://nominatim.openstreetmap.org/search';
const WAIT_MS = 1100;

export const PLACE_CSS = `
.emap .emap-find{position:absolute;top:10px;left:54px;z-index:1001;width:min(300px,calc(100% - 130px));font:13px/1.4 Arial,sans-serif}
.emap .emap-find form{display:flex;background:#fff;border-radius:4px;box-shadow:0 1px 5px rgba(0,0,0,.4)}
.emap .emap-find input[type=text]{border:0;height:32px;flex:1;padding:5px 10px}
.emap .emap-find form button{border:0;border-left:1px solid #dde3e8;border-radius:0 4px 4px 0}
.emap .emap-find ul{list-style:none;margin:4px 0 0;padding:0;background:#fff;border-radius:4px;box-shadow:0 1px 5px rgba(0,0,0,.4);max-height:320px;overflow:auto}
.emap .emap-find li{border-bottom:1px solid #edf1f4;padding:7px 10px;color:#52606d;font-size:12px}
.emap .emap-find li button{display:block;width:calc(100% + 20px);margin:-7px -10px;padding:7px 10px;border:0;border-radius:0;text-align:left;white-space:normal}
.emap .emap-find li b{display:block;color:#1f2933;font-size:13px}
`;

/** "54.76, 17.55", "54.76 N 17.55 E" or "54,76; 17,55" as [lat, lng], else null. */
export function readCoordinates(text) {
    const t = text.trim().toUpperCase().replace(/°/g, ' ');
    const m = /^(-?\d+(?:[.,]\d+)?)\s*([NS])?\s*[;,\s]\s*(-?\d+(?:[.,]\d+)?)\s*([EW])?$/.exec(t);
    if (!m) return null;
    const [lat, lng] = [m[1], m[3]].map((v) => Number(v.replace(',', '.')));
    const at = [m[2] === 'S' ? -lat : lat, m[4] === 'W' ? -lng : lng];
    return Math.abs(at[0]) <= 84 && Math.abs(at[1]) <= 180 ? at : null;
}

/** Answer of the server as places: { name, detail, lat, lng, box: [[south, west], [north, east]] }. */
export function readPlaces(rows) {
    return (Array.isArray(rows) ? rows : []).map((r) => {
        const [first, ...rest] = String(r.display_name || '').split(', ');
        const box = (r.boundingbox || []).map(Number);
        return {
            name: r.name || first, detail: [String(r.type || '').replace(/_/g, ' '), ...rest.slice(-3)].filter(Boolean).join(', '), lat: Number(r.lat), lng: Number(r.lon),
            box: box.length === 4 && box.every(Number.isFinite) ? [[box[0], box[2]], [box[1], box[3]]] : null
        };
    }).filter((p) => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

export class PlaceSearch {
    /** map: MapEditor after init(); host: positioned element that holds the map. */
    constructor(map, host) {
        this.map = map;
        this.last = 0;
        this.input = el('input', { type: 'text', placeholder: 'Find a place, e.g. Ustka', 'aria-label': 'Find a place on the map', maxlength: 120, autocomplete: 'off',
            title: 'A city, a coast, a substation, or coordinates such as 54.76, 17.55. The words are sent to the search server of OpenStreetMap when you press Enter.' });
        this.list = el('ul', { style: 'display:none', 'aria-label': 'Places found' });
        const form = el('form', { role: 'search', onsubmit: (e) => { e.preventDefault(); this.search(); } }, [this.input, el('button', { type: 'submit', text: 'Find' })]);
        this.box = el('div', { class: 'emap-find leaflet-control' }, [form, this.list]);
        this.box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.clear(); this.input.blur(); } });
        L.DomEvent.disableClickPropagation(this.box);
        L.DomEvent.disableScrollPropagation(this.box);
        ['pointerdown', 'mousedown', 'touchstart'].forEach((t) => this.box.addEventListener(t, (e) => e.stopPropagation()));
        host.append(this.box);
        map.on('change', () => { this.pin?.remove(); this.pin = null; });       // something was placed there
    }

    _say(text) {
        this.list.style.display = '';
        this.list.replaceChildren(el('li', { text }));
    }

    clear() {
        this.list.style.display = 'none';
        this.list.replaceChildren();
        this.pin?.remove();
        this.pin = null;
    }

    async search() {
        const text = this.input.value.trim();
        this.clear();
        if (!text) return;
        const at = readCoordinates(text);
        if (at) {
            this.go({ name: `${at[0].toFixed(5)}°, ${at[1].toFixed(5)}°`, lat: at[0], lng: at[1], box: null });
            return;
        }
        const run = this.run = {};
        this._say('Searching…');
        const wait = this.last + WAIT_MS - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        if (this.run !== run) return;
        this.last = Date.now();
        let places;
        try {
            const url = `${SERVER}?${new URLSearchParams({ q: text, format: 'jsonv2', limit: '6', 'accept-language': 'en' })}`;
            const answer = await fetch(url, { signal: AbortSignal.timeout?.(10000) });
            if (!answer.ok) throw new Error(`answer ${answer.status}`);
            places = readPlaces(await answer.json());
        } catch (e) {
            if (this.run === run) this._say('The search server did not answer. Try again, or enter coordinates.');
            return;
        }
        if (this.run !== run) return;
        if (!places.length) {
            this._say('Nothing found. Try another spelling, or add the country.');
            return;
        }
        this.list.style.display = '';
        this.list.replaceChildren(...places.map((p) => el('li', {}, [el('button', { type: 'button', onclick: () => { this.list.style.display = 'none'; this.go(p); } }, [el('b', { text: p.name }), p.detail])])),
            el('li', { text: 'Search: © OpenStreetMap contributors' }));
        if (places.length === 1) this.go(places[0]);
    }

    /** Moves the map to a place and marks it. */
    go(p) {
        const { map } = this.map;
        if (!map) return;
        this.pin?.remove();
        const label = document.createElement('span');
        label.textContent = p.name;
        this.pin = L.circleMarker([p.lat, p.lng], { radius: 8, color: '#b3261e', weight: 3, fillColor: '#fff', fillOpacity: 0.9, interactive: false })
            .bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -8] }).addTo(map);
        if (p.box) map.fitBounds(p.box, { maxZoom: 13, padding: [20, 20] });
        else map.setView([p.lat, p.lng], Math.max(map.getZoom(), 11));
    }
}
