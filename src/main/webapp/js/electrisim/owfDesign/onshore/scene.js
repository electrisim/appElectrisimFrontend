/** Onshore substation of the Offshore Wind Farm Design: what the 3D view shows, from where, and pictures of it for reports. */
import { SolidView } from '../../utils/solidView.js?v=0fe9951825';
import { inLayout } from './place.js?v=4950881f96';
import { pickBoxes, stationSolids } from './solids.js?v=d77d25c04e';
import { loadGround, pictureMatrix, sunAt } from './groundPicture.js?v=2a30ffb828';

/** The model for a SolidView: the station, the border of its plot and the houses around it. */
export function sceneOf(st) {
    const turned = (p) => inLayout(p, st.pose);
    const ring = st.ring ? st.ring.map(turned) : null;
    const solids = stationSolids(st, { plot: ring, houses: st.houses.map((h) => h.map(turned)) });
    // the border of the plot, and the lines on the map with both edges of their lane, as dashed bands on the ground
    const band = (p, q, color, w, aside = 0) => {
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const [a, b] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
        return Array.from({ length: Math.ceil(l / 9) }, (_, k) => { const [s, e] = [k * 9, Math.min(l, k * 9 + 5.5)]; return { pts: [[s, w], [s, -w], [e, -w], [e, w]].map(([t, x]) => [p[0] + a * t - b * (x + aside), p[1] + b * t + a * (x + aside)]), color, kind: 'border' }; });
    };
    if (ring) solids.flats.unshift(...ring.flatMap((p, i) => band(p, ring[(i + 1) % ring.length], [142, 64, 190], 0.45)));
    solids.flats.unshift(...st.power.flatMap((o) => o.pts.slice(1).flatMap((q, i) => [-o.half, 0, o.half].flatMap((d) => band(turned(o.pts[i]), turned(q), [214, 40, 104], d ? 0.35 : 0.7, d)))));
    return { solids, picks: pickBoxes(st), reach: Math.hypot(st.size.w, st.size.h) / 2 + 12 };
}

/** Direction to the sun in the axes of the layout; low: it is below the horizon and drawn just above it. */
export function sunOf(st, day, hour) {
    const { vector, height } = sunAt(st.origin[0], day, hour);
    const low = height < 4;
    const v = low ? [vector[0], vector[1], Math.sin(4 * Math.PI / 180)] : vector;
    const a = -st.pose.angle * Math.PI / 180;
    return { low, direction: [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]] };
}

/** A view of a place from a distance, turned aside from `yaw` so that no lightning mast stands in front of it. */
function clearView(st, target, dist, yaw, aside) {
    const free = (y) => Math.min(...st.details.masts.map((m) => {
        const [a, b] = [m.u - target[0], m.v - target[1]];
        const near = -(a * Math.sin(y) + b * Math.cos(y));          // from the place towards the eye
        return near < 0 || near > dist ? 9 : Math.abs(a * Math.cos(y) - b * Math.sin(y)) / Math.max(1, dist - near);
    }), 0.3);
    return { target, dist, yaw: [1, -1, 1.3, -1.3, 0.7, -0.7, 1.6, -1.6].map((k) => yaw - k * aside).reduce((p, q) => (free(q) > free(p) + 0.01 ? q : p)) };
}

/** Turn of a north arrow, clockwise in degrees, for a camera that looks along `yaw`. */
export const northTurn = (yaw, pose) => pose.angle - yaw * 180 / Math.PI;

/** Camera for one of the views: 'overview', 'above', 'gate', 'bays', 'machines' or 'walk'. aspect: width by height of the picture. */
export function cameraOf(st, view, aspect = 1.7) {
    const f = st.details.fence;
    const [w, h] = [f[2] - f[0], f[3] - f[1]];
    const mid = [(f[0] + f[2]) / 2, (f[1] + f[3]) / 2, 3];
    const wide = Math.max(1, 1.5 / Math.max(0.5, aspect));
    const g = st.details.gate;
    const inward = { left: 0.5, right: -0.5, bottom: 0, top: 1 }[g.side] * Math.PI;                 // from the gate to the middle
    if (view === 'above') return { target: mid, yaw: st.pose.angle * Math.PI / 180, pitch: 1.5706, dist: 1.62 * Math.hypot(w, h) * 0.86 * wide };
    if (view === 'gate') return { target: [g.at[0] + (mid[0] - g.at[0]) * 0.35, g.at[1] + (mid[1] - g.at[1]) * 0.35, 5], yaw: Math.atan2(mid[0] - g.at[0], mid[1] - g.at[1]), pitch: 0.2, dist: 80 };
    if (view === 'bays' && st.layout.yards.length) {
        const y = st.layout.yards[0];
        const b = y.bays.find((x) => x.kind === 'trafo') || y.bays[0];
        return { ...clearView(st, [b.u, y.v + b.side * b.depth * 0.45, 5], 70, b.side < 0 ? 0 : Math.PI, b.side < 0 ? -0.5 : 0.5), pitch: 0.3 };
    }
    if (view === 'machines') {
        const t = st.layout.blocks.find((x) => x.kind === 'trafo') || st.layout.blocks.find((x) => x.kind === 'reactor') || st.layout.blocks[0];
        return { ...clearView(st, [t.u + 4, t.v, 4], 58, Math.PI, 0.65), pitch: 0.33 };
    }
    if (view === 'walk') {                      // on the road of the transformers, at the end next to the gate
        const way = st.details.roads.find((r) => r.kind === 'way' && r.stand);
        if (way) {
            const v = (way.rect[1] + way.rect[3]) / 2;
            const left = g.side === 'left' || (g.side !== 'right' && g.at[0] < mid[0]);
            return { target: [left ? way.rect[0] + 10 : way.rect[2] - 10, v, 1.7], yaw: left ? Math.PI / 2 : -Math.PI / 2, pitch: -0.02, walk: true };
        }
        const at = [g.at[0] + (g.side === 'left' ? 6 : g.side === 'right' ? -6 : 0), g.at[1] + (g.side === 'bottom' ? 6 : g.side === 'top' ? -6 : 0), 1.7];
        return { target: at, yaw: Math.atan2(mid[0] - at[0], mid[1] - at[1]), pitch: 0, walk: true };
    }
    return { target: mid, yaw: inward + 0.55, pitch: 0.56, dist: 1.02 * Math.hypot(w, h) * wide };
}

/** How far the satellite picture has to reach, in metres. */
export const pictureReach = (st) => Math.min(900, Math.max(260, ...(st.ring || []).map((p) => Math.hypot(...p) + 60), Math.hypot(st.size.w, st.size.h) / 2 + Math.hypot(st.pose.x, st.pose.y) + 60));

const pictures = new Map();
/** Satellite pictures of a station: { near, far }, kept for the next time; null where they cannot be loaded. */
export async function groundFor(st) {
    const reach = pictureReach(st);
    const key = `${st.origin.map((v) => v.toFixed(4))}|${Math.ceil(reach / 100)}`;
    if (!pictures.has(key)) {
        if (pictures.size > 3) pictures.delete(pictures.keys().next().value);
        pictures.set(key, Promise.all([loadGround(st.origin, reach, reach > 420 ? 17 : 18, { most: 10 }), loadGround(st.origin, 2600, 15, { most: 9 })]).then(([near, far]) => {
            if (near.missing > near.all / 2) { pictures.delete(key); return null; }
            return { near, far };
        }).catch(() => { pictures.delete(key); return null; }));
    }
    return pictures.get(key);
}

export function putGround(solid, got, st) {
    ['far', 'near'].forEach((k) => { if (got && got[k].missing < got[k].all / 2) solid.setPicture(k, got[k].canvas, pictureMatrix(got[k], st.pose, st.origin)); else solid.setPicture(k, null); });
}

/** Pictures of some views as canvases, for a report. Throws where there is no WebGL 2. */
export async function stationPictures(st, views, { width = 1800, height = 1000, satellite = true, day = 172, hour = 10 } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const solid = new SolidView(canvas);
    try {
        solid.setModel(sceneOf(st));
        solid.setSun(sunOf(st, day, hour).direction);
        // a report does not wait for a slow picture service
        const got = satellite ? await Promise.race([groundFor(st), new Promise((resolve) => { setTimeout(() => resolve(null), 12000); })]) : null;
        putGround(solid, got, st);
        const out = [];
        for (const v of views) { solid.camera = { walk: false, dist: 100, ...cameraOf(st, v, width / height) }; out.push(solid.picture(width, height)); }
        out.satellite = !!got;
        return out;
    } finally { solid.end(); }
}
