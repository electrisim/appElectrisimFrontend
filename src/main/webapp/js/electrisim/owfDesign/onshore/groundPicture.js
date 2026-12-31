/** Satellite pictures under the onshore substation: tiles of the same service as the map, put together on a canvas. */
import { onSite, toLatLng, toSite } from './place.js?v=4950881f96';

const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/';
export const PICTURE_CREDIT = 'Satellite picture: Esri, Maxar, Earthstar Geographics and the GIS User Community';
const SIZE = 256;

const tileX = (lng, z) => (lng + 180) / 360 * 2 ** z;
const tileY = (lat, z) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };

const image = (url, signal) => new Promise((resolve) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => resolve(i);
    i.onerror = () => resolve(null);
    signal?.addEventListener('abort', () => { i.src = ''; resolve(null); }, { once: true });
    i.src = url;
});

/** Tiles around a place: { canvas, z, x, y, n, missing }. half: metres to every side; most: tiles across. */
export async function loadGround(origin, half, z, { signal = null, most = 10 } = {}) {
    const metres = 40075016.686 * Math.cos(origin[0] * Math.PI / 180) / 2 ** z;       // of a tile
    const n = Math.min(most, Math.max(2, Math.ceil(2 * half / metres) + 1));
    const [x, y] = [Math.round(tileX(origin[1], z) - n / 2), Math.round(tileY(origin[0], z) - n / 2)];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n * SIZE;
    const c = canvas.getContext('2d');
    c.fillStyle = '#7e965c';
    c.fillRect(0, 0, canvas.width, canvas.height);
    let missing = 0;
    await Promise.all(Array.from({ length: n * n }, async (_, k) => {
        const [i, j] = [k % n, Math.floor(k / n)];
        const got = await image(`${TILES}${z}/${y + j}/${x + i}`, signal);
        if (got) c.drawImage(got, i * SIZE, j * SIZE, SIZE, SIZE);
        else missing++;
    }));
    return { canvas, z, x, y, n, missing, all: n * n };
}

/** From the axes of the layout to the picture (0 to 1), as a 3 x 3 matrix by columns for the 3D view. */
export function pictureMatrix(p, pose, origin) {
    const at = (u, v) => { const [lat, lng] = toLatLng(onSite([u, v], pose), origin); return [(tileX(lng, p.z) - p.x) / p.n, (tileY(lat, p.z) - p.y) / p.n]; };
    const [o, a, b] = [at(0, 0), at(100, 0), at(0, 100)];
    return [(a[0] - o[0]) / 100, (a[1] - o[1]) / 100, 0, (b[0] - o[0]) / 100, (b[1] - o[1]) / 100, 0, o[0], o[1], 1];
}

/** The ground the picture covers, in metres of the site: [left, bottom, right, top]. */
export function pictureBox(p, origin) {
    const lng = (x) => x / 2 ** p.z * 360 - 180;
    const lat = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** p.z))) * 180 / Math.PI;
    const [l, t] = toSite([lat(p.y), lng(p.x)], origin);
    const [r, b] = toSite([lat(p.y + p.n), lng(p.x + p.n)], origin);
    return [l, b, r, t];
}

/** Direction to the sun in the axes of the site at a solar time: [east, north, up]. day: of the year. */
export function sunAt(lat, day, hour) {
    const [f, d, h] = [lat * Math.PI / 180, 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + day) / 365), (hour - 12) * Math.PI / 12];
    const height = Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(h));
    const [east, north] = [-Math.cos(d) * Math.sin(h), Math.cos(f) * Math.sin(d) - Math.sin(f) * Math.cos(d) * Math.cos(h)];
    const l = Math.hypot(east, north) || 1;
    return { vector: [east / l * Math.cos(height), north / l * Math.cos(height), Math.sin(height)], height: height * 180 / Math.PI };
}
