/**
 * Plan, drawings, DXF and 3D files of the onshore substation (js/electrisim/owfDesign/onshore/plan.js, drawing.js, files.js) and the shapes of the 3D view (utils/solidView.js).
 * Run: node scripts/owf-onshore-drawings.test.js
 */
'use strict';
const { load, P, V, L, G, F, W, designs, ring, place, ok, near, end } = require('./onshore-station-designs.js');
const view = load('utils/solidView.js');
const E = load('owfDesign/onshore/scene.js');
// an overhead line and a planned cable at the edge of the plot
const at = { ...place, lines: [{ kv: 400, cable: false, planned: false, coords: ring([[270, -700], [290, 700]]) }, { kv: 110, cable: true, planned: true, coords: ring([[-230, -700], [-240, 700]]) }] };

// ---- plan, drawings and files ------------------------------------------------------------------------------------------------------------------------------------
(async () => {
    const well = (svg) => { const open = []; for (const m of svg.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) { if (m[1]) { if (open.pop() !== m[2]) return false; } else if (!m[3]) open.push(m[2]); } return !open.length && !/NaN|undefined/.test(svg); };
    for (const [name, result, request] of designs.filter((x) => ['four circuits', 'HVDC of 2 GW', 'export at the grid voltage', 'busbars double busbars everywhere', 'overhead lines'].includes(x[0]))) {
        for (const kinds of [{ main: 'air', export: 'air' }, { main: 'gas', export: 'gas' }]) {
            const label = `${name}, ${kinds.main}`;
            const st = V.buildStation(result, request, at, { ...kinds, planting: true });
            const { svg, bounds } = L.planForMap(st);
            const corners = st.details.fence;
            const around = [[corners[0], corners[1]], [corners[2], corners[3]], [corners[0], corners[3]], [corners[2], corners[1]]].map((p) => P.toLatLng(P.onSite(p, st.pose), st.origin));
            ok(`${label}: plan for the map`, well(svg) && around.every(([a, b]) => a > bounds[0][0] && a < bounds[1][0] && b > bounds[0][1] && b < bounds[1][1]));
            for (const paper of ['auto', 'A3']) {
                const sheets = G.stationSheets(st, { paper, poland: true, meta: { project: 'Bałtyk', number: 'E-300' } });
                ok(`${label}, ${paper}: sheets`, sheets.length >= 2 && sheets.every((s, i) => s.index === i + 1 && s.total === sheets.length));
                sheets.forEach((s) => {
                    const boxes = W.textBoxes(s);
                    const off = boxes.filter(({ box: [x, y, w, h] }) => x < 19 || y < 9 || x + w > s.width - 9 || y + h > s.height - 9);
                    ok(`${label}, ${paper}, ${s.title}: text inside the frame`, !off.length, off.slice(0, 3).map((b) => b.text).join(' | '));
                    const clash = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => { const [p, q] = [a.box, b.box]; return p[0] + 0.2 < q[0] + q[2] && q[0] + 0.2 < p[0] + p[2] && p[1] + 0.2 < q[1] + q[3] && q[1] + 0.2 < p[1] + p[3]; }).map((b) => `${a.text}/${b.text}`));
                    ok(`${label}, ${paper}, ${s.title}: no text on text`, !clash.length, clash.slice(0, 3).join(' | '));
                    ok(`${label}, ${paper}, ${s.title}: complete`, !boxes.some((b) => /undefined|NaN|null/.test(b.text)) && !/NaN/.test(W.sheetToSvg(s)));
                });
                if (paper === 'auto') { const pdf = await W.sheetsToPdf(sheets, { title: 'x' }); ok(`${label}: PDF`, String.fromCharCode(...pdf.slice(0, 5)) === '%PDF-'); }
            }
            // DXF: pairs of code and value, closed entities, known layers, coordinates of the Polish grid
            const text = F.stationDxf(st, true);
            const list = text.trimEnd().split('\r\n');
            const pairs = Array.from({ length: list.length / 2 }, (_, i) => [Number(list[2 * i]), list[2 * i + 1]]);
            const count = (v) => pairs.filter(([c, x]) => c === 0 && x === v).length;
            const layers = new Set(pairs.filter(([c], i) => c === 2 && pairs[i - 1][1] === 'LAYER').map((x) => x[1]));
            ok(`${label}: DXF`, list.length % 2 === 0 && pairs.every(([c]) => Number.isInteger(c)) && count('POLYLINE') === count('SEQEND') && count('SECTION') === count('ENDSEC') && pairs[pairs.length - 1][1] === 'EOF' && /^[\x00-\x7f]*$/.test(text)
                && pairs.filter(([c]) => c === 8).every(([, l]) => layers.has(l)) && pairs.some(([c, l]) => c === 8 && l === 'POWER_LINES'));
            const xs = pairs.filter(([c], i) => c === 10 && ['VERTEX', 'CIRCLE', 'TEXT'].includes(pairs[i - 2]?.[1])).map((x) => Number(x[1]));
            ok(`${label}: DXF in the Polish grid`, xs.length > 100 && xs.every((x) => x > 429000 && x < 431000), [Math.min(...xs), Math.max(...xs)]);
            // GLB: header, lengths, indices inside the buffers, a name for every element
            const glb = F.stationGlb(st);
            const head = new DataView(glb.buffer);
            const json = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + head.getUint32(12, true))));
            const start = 28 + head.getUint32(12, true);
            ok(`${label}: GLB header`, head.getUint32(0, true) === 0x46546c67 && head.getUint32(8, true) === glb.length && json.buffers[0].byteLength === glb.length - start && json.nodes.every((n) => n.name && !/undefined/.test(n.name)));
            ok(`${label}: GLB geometry`, json.meshes.every((m) => m.primitives.every((p) => {
                const [i, v] = [json.accessors[p.indices], json.accessors[p.attributes.POSITION]];
                const w = json.bufferViews[i.bufferView];
                const data = i.componentType === 5125 ? new Uint32Array(glb.slice(start + w.byteOffset, start + w.byteOffset + 4 * i.count).buffer) : new Uint16Array(glb.slice(start + w.byteOffset, start + w.byteOffset + 2 * i.count).buffer);
                return data.reduce((a, b) => Math.max(a, b), 0) < v.count && [...v.min, ...v.max].every(Number.isFinite) && v.min[1] > -0.5 && v.max[1] < 60;
            })));
        }
    }

    // ---- views of the 3D view: north is up from above, at any angle of the station
    for (const angle of [0, 33, 90, -122, 180]) {
        const [, r, q] = designs.find((x) => x[0] === 'four circuits');
        const st = V.buildStation(r, q, place, { place: { x: 10, y: -20, angle, key: V.placeKey(place) } });
        const { yaw } = E.cameraOf(st, 'above');
        const [o, n] = [[0, 0], [0, 1]].map((p) => P.inLayout(p, st.pose));
        ok(`north is up from above, station at ${angle}°`, near(Math.sin(yaw), n[0] - o[0], 1e-9) && near(Math.cos(yaw), n[1] - o[1], 1e-9), yaw);
        ok(`north arrow, station at ${angle}°`, near(E.northTurn(yaw, st.pose) % 360, 0, 1e-9) && near(((E.northTurn(yaw - Math.PI / 2, st.pose) % 360) + 360) % 360, 90, 1e-9));
        // the sun stands in the south at noon
        const sun = E.sunOf(st, 172, 12).direction;
        ok(`sun at noon, station at ${angle}°`, near(sun[0] * (n[0] - o[0]) + sun[1] * (n[1] - o[1]), -Math.hypot(sun[0], sun[1]), 1e-6), sun);
    }

    // ---- shapes of the 3D view
    const star = [[0, 0], [4, 0], [4, 4], [2, 1], [0, 4]];
    const tri = view.triangles(star);
    const area = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0)) / 2;
    ok('triangles of a hollow outline', tri.length === 9 && near([0, 3, 6].reduce((s, i) => s + area([0, 1, 2].map((k) => star[tri[i + k]])), 0), area(star), 1e-9));
    ok('unit shapes point outwards', Object.values(view.unitShapes()).every(({ pos, idx }) => { let good = 0; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => pos.slice(idx[i + k] * 6, idx[i + k] * 6 + 6)); const u = [0, 1, 2].map((k) => b[k] - a[k]); const v = [0, 1, 2].map((k) => c[k] - a[k]); const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * a[3] + n[1] * a[4] + n[2] * a[5] >= -1e-9) good++; } return good === idx.length / 3; }));

    end('drawings of the onshore substation');
})();
