/**
 * Onshore substation of the Offshore Wind Farm Design (js/electrisim/owfDesign/onshore/): sizes against published substations, the layout for every kind of design,
 * its place on a plot, and sound. The drawings and files have their own test: owf-onshore-drawings.test.js.
 * Run: node scripts/owf-onshore-station.test.js
 */
'use strict';
const { load, S, C, P, V, B, L, designs, node, ring, plot, place, ok, near, end } = require('./onshore-station-designs.js');
const map = load('map/mapUtils.js');
const model = load('owfDesign/designModel.js');

// ---- sizes against published drawings ----------------------------------------------------------------------------------------------------------------------
{
    const t = S.transformerSize(300, 400);
    ok('oil pit of a 300 MVA transformer: 25.4 x 8.6 m in the permit drawing', near(t.pit.w, 25.4, 3) && near(t.pit.h, 8.6, 0.5), t.pit);
    const r = S.reactorSize(120, 400);
    ok('oil pit of a 120 Mvar reactor: 18.5 x 7.8 m, 58 to 64 m³ of oil', near(r.w, 18.5, 0.2) && near(r.h, 7.8, 0.1) && r.oil >= 58 && r.oil <= 64, r);
    const h = S.enclosed(400, 13);
    ok('hall for 13 bays of 400 kV: 57.8 x 24.25 x 13.1 m', near(h.w, 57.8, 2) && h.h === 24.25 && h.z === 13.1, h);
    const [one, two] = [S.converterSize(1000), S.converterSize(2000)];
    ok('converter buildings: 90 x 54 x 24 m for 1 GW, 160 x 80 x 27.5 m for 2 GW', one.long === 90 && one.wide === 54 && one.z === 24 && two.long === 160 && two.wide === 80 && two.z === 27.5, [one, two]);
    ok('bay widths of the guide', [[110, 8], [220, 15], [400, 22]].every(([kv, w]) => S.openAir(kv).bay === w));
    ok('widths between them for 275 kV', near(S.openAir(275).bay, 17.1, 0.1) && near(S.openAir(275).phase, 3.96, 0.01));
    ok('a width of the user leaves the clearance to the next bay', S.openAir(400, 18.5).bay === 18.5 && S.openAir(400, 5).bay === 2 * 5 + 2 * 2.9);
    ok('connections stay above the least height over ground', [[110, 3.4], [220, 4.4], [400, 5.4]].every(([kv, m]) => S.openAir(kv).low > m && S.openAir(kv).overRoad - S.TRUCK >= S.openAir(kv).clear));
    ok('places along a 400 kV bay as in the drawing', [['breaker', 24], ['ct', 30.5], ['vt', 44], ['arrester', 48]].every(([k, x]) => S.BAYS.cable.find((b) => b[0] === k)[1] === x) && S.along(24, 1) === 24);
    ok('the service road is 3 m wide at every voltage', [0.3, 0.7, 1].every((k) => near(S.along(14.5, k) - S.along(11.5, k), 3, 0.011)));
    ok('fire distances', S.fireDistance(143) === 15.2 && S.fireDistance(30) === 10 && S.fireDistance(5) === 5);
}

// ---- the layout of every design -----------------------------------------------------------------------------------------------------------------------------
const inside = (r, o, d = 0.01) => r[0] >= o[0] - d && r[1] >= o[1] - d && r[2] <= o[2] + d && r[3] <= o[3] + d;
for (const [name, result, request] of designs) {
    const need = C.stationNeeds(result, request);
    const d = result.design;
    for (const kinds of [{ main: 'air', export: 'air' }, { main: 'air', export: 'gas' }, { main: 'gas', export: 'gas' }]) {
        const label = `${name}, ${kinds.main}/${kinds.export}`;
        const st = V.buildStation(result, request, place, { ...kinds, setback: 0 });
        const { layout, details } = st;
        const ids = layout.blocks.map((b) => b.id);
        ok(`${label}: every unit once`, new Set(ids).size === ids.length && ['T', 'R', 'S'].every((k) => ids.filter((i) => new RegExp(`^${k}\\d`).test(i)).length === { T: d.trafo_on ? d.n_circuits : 0, R: !d.hvdc && d.reactor_on_mvar ? d.n_circuits : 0, S: !d.hvdc && d.statcom_mvar ? d.n_circuits : 0 }[k])
            && ids.includes('V') && ids.includes('F') === !!d.filter_mvar && ids.includes('Q') === !!d.filter_reactor_mvar && ids.filter((i) => /^C\d/.test(i)).length === (d.hvdc ? d.hvdc.links : 0), ids);
        const zones = C.takenGround(layout);
        const clash = zones.flatMap((a, i) => zones.slice(i + 1).filter((b) => a.id !== b.id && !C.apart(a.rect, b.rect, -0.3)).map((b) => `${a.id}/${b.id}`));
        ok(`${label}: nothing stands in anything else`, !clash.length, clash);
        ok(`${label}: everything inside the fence`, zones.every((z) => inside(z.rect, details.fence)));
        // a reactor stands at the end of its own bay, which is shorter than those of the cables
        const between = layout.blocks.filter((b) => b.kind !== 'reactor' && layout.yards.flatMap(C.yardGround).some((r) => !C.apart(C.extent(b), r, -0.3)));
        ok(`${label}: nothing between the bays of a switchyard`, !between.length, between.map((b) => b.id));
        ok(`${label}: no block on a road`, layout.blocks.every((b) => details.roads.filter((r) => ['way', 'service'].includes(r.kind)).every((r) => C.apart(C.extent(b), r.rect, -0.3))), layout.blocks.filter((b) => details.roads.some((r) => ['way', 'service'].includes(r.kind) && !C.apart(C.extent(b), r.rect, -0.3))).map((b) => b.id));
        const main = layout.yards.find((y) => y.id === 'M') || layout.blocks.find((b) => b.id === 'M');
        const units = main.bays.filter((b) => !['coupler', 'reserve'].includes(b.kind));
        const listed = result.quantities.filter((q) => q[1] === `Bay ${need.kvGrid} kV`).reduce((s, q) => s + q[2], 0);
        // the list of quantities counts both ends of the grid circuits
        if (!d.direct && !/transformers|reactor|2 GW/.test(name)) ok(`${label}: as many bays at the grid voltage as in the quantities`, units.length === listed - d.n_grid, `${units.length} and ${listed - d.n_grid}`);
        ok(`${label}: bus coupler for a double busbar`, main.bays.some((b) => b.kind === 'coupler') === need.double);
        ok(`${label}: bays keep their distance`, layout.yards.every((y) => { const b = y.bays.filter((x) => x.side < 0).sort((p, q) => p.u - q.u); return b.every((x, i) => !i || x.u - x.w / 2 >= b[i - 1].u + b[i - 1].w / 2 - 0.02); }));
        // every unit is joined to its bay
        ok(`${label}: every unit is connected`, layout.blocks.filter((b) => /^[TRSQF]\d*$/.test(b.id)).every((b) => layout.links.some((l) => l[1] === b.id)) && [...details.links.values()].every((l) => ['air', 'cable', 'duct'].includes(l.kind)));
        const rects = layout.blocks.map((b) => [b.id, C.extent(b)]);
        const through = details.ground.concat(details.cables).filter((c) => c.pts.slice(1).some((p, i) => rects.some(([id, r]) => id !== c.to && P.crosses(c.pts[i], p, [r[0] + 1.6, r[1] + 1.6, r[2] - 1.6, r[3] - 1.6]))));
        ok(`${label}: cables go around the blocks`, !through.length || d.hvdc && through.length < 2, through.map((c) => c.id));
        ok(`${label}: cables run square`, details.ground.concat(details.cables).every((c) => c.pts.slice(1).every((p, i) => Math.min(Math.abs(p[0] - c.pts[i][0]), Math.abs(p[1] - c.pts[i][1])) < 0.06)), details.ground.concat(details.cables).filter((c) => c.pts.slice(1).some((p, i) => Math.min(Math.abs(p[0] - c.pts[i][0]), Math.abs(p[1] - c.pts[i][1])) >= 0.06)).map((c) => c.pts));
        ok(`${label}: one way out for every circuit in the ground`, details.cables.filter((c) => c.kind === 'cable').length === (d.hvdc || (need.landLine === 'overhead' && kinds.export === 'air') ? 0 : d.n_circuits) && details.cables.filter((c) => c.kind === 'grid').length === (need.gridLine === 'overhead' && kinds.main === 'air' ? 0 : need.gridCircuits), details.cables.map((c) => c.id));
        // units with oil: far enough, or a wall between them that stands on no road
        ok(`${label}: fire walls stand free`, details.walls.every((w) => layout.blocks.filter((b) => b.kind !== 'statcom').every((b) => C.apart(C.extent(b), w.rect)) && details.roads.filter((r) => r.kind === 'way').every((r) => C.apart(r.rect, w.rect))));
        ok(`${label}: no fire distance without an answer`, details.fire.every((f) => f.wall), details.fire.filter((f) => !f.wall));
        ok(`${label}: size like published stations`, st.size.ha / need.mw * 1000 > 1.2 && st.size.ha / need.mw * 1000 < (need.mw < 400 ? 24 : 12), (st.size.ha / need.mw * 1000).toFixed(1));
        ok(`${label}: no missing words`, !/undefined|NaN|null|\[object/.test(JSON.stringify([st.checks, st.equipment.map((e) => [e.name, e.rating, e.w, e.h]), V.stationReport(st), L.planLabels(st)].flat()).replace(/"moved":\w+|null[,\]]/g, '')), JSON.stringify(st.checks).match(/.{30}(undefined|NaN).{10}/)?.[0]);
        const solids = B.stationSolids(st, {});
        ok(`${label}: the 3D model is complete`, Object.entries(solids.shapes).every(([k, l]) => l.length === 18 * solids.count[k] && l.every(Number.isFinite)) && layout.blocks.every((b) => solids.owners.includes(b.id)));
        const f = details.fence;
        ok(`${label}: devices stand inside the fence`, details.devices.filter((x) => x.kind !== 'tower').every((x) => x.u > f[0] && x.u < f[2] && x.v > f[1] && x.v < f[3]));
    }
}
{
    // published stations: 6 ha for 786 MW in the open air (Sheringham Shoal and Dudgeon), up to 6.5 ha for 2 GW HVDC (Sea Link)
    const dc = V.buildStation(...designs.find((x) => x[0] === 'HVDC of 2 GW').slice(1), place, { main: 'air' });
    ok('HVDC station of 2 GW: 4.5 to 7 ha', dc.size.ha > 4.5 && dc.size.ha < 7, dc.size);
    const [, r, q] = designs.find((x) => x[0] === 'four circuits');
    const all = V.compareSwitchgear(r, q, place, {});
    ok('gas-insulated switchgear needs less ground', all.length === 4 && all[0].ha > all[2].ha && all[2].ha > all[3].ha && all.filter((x) => x.chosen).length === 1, all.map((x) => x.ha));
    const one = V.buildStation(r, q, place, { main: 'air', export: 'air' });
    const many = one.details.devices.filter((x) => x.kind === 'breaker').length;
    const bays = one.layout.yards.flatMap((y) => y.bays).filter((b) => b.kind !== 'reserve').length;
    ok('a circuit breaker for every phase of every bay', many === 3 * bays, `${many} for ${bays}`);
}

// ---- its place -------------------------------------------------------------------------------------------------------------------------------------------------
{
    const o = [node.lat, node.lng];
    const p = P.toLatLng([300, -200], o);
    ok('metres of the site against the ellipsoid', near(1000 * map.distanceKm(...o, ...p), Math.hypot(300, 200), 0.1), 1000 * map.distanceKm(...o, ...p));
    ok('there and back', P.toSite(p, o).every((v, i) => near(v, [300, -200][i], 1e-6)) && P.inLayout(P.onSite([12, -34], { x: 5, y: 6, angle: 71 }), { x: 5, y: 6, angle: 71 }).every((v, i) => near(v, [12, -34][i], 1e-9)));
    const square = [[-100, -100], [100, -100], [100, 100], [-100, 100]];
    const fit = P.fitOnPlot(square, [150, 100], { setback: 5, toward: { down: [0, 1] } });
    ok('fits, with its lower side to the cables', fit.fits && Math.abs(fit.angle) === 180 && P.shareOutside([-80, -55, 80, 55], fit, square) === 0, fit);
    ok('turned where only that fits', (() => { const c = 0.7071; const turned = square.map(([x, y]) => [c * (x - y), c * (x + y)]); const f = P.fitOnPlot(turned, [190, 180]); return f.fits && near(Math.abs(f.angle % 90), 45, 0.5); })());
    const big = P.fitOnPlot(square, [260, 180]);
    ok('does not fit: the least outside', !big.fits && big.outside > 0.15 && big.outside < 0.35, big);
    ok('part outside', near(P.shareOutside([-50, -50, 50, 50], { x: 100, y: 0, angle: 0 }, square), 0.5, 0.03));
    const line = { pts: [[40, -300], [40, 300]], half: 20 };
    const beside = P.fitOnPlot(square, [100, 80], { avoid: [line] });
    ok('keeps out of the lane of a line', beside.fits && beside.clear && !P.touches([-50, -40, 50, 40], { ...line, pts: line.pts.map((x) => P.inLayout(x, beside)) }), beside);
    ok('says so where the line cannot be avoided', (() => { const f = P.fitOnPlot(square, [180, 180], { avoid: [line] }); return f.fits && f.clear === false; })());
    ok('stays out of a zone', (() => { const zone = { pts: [[-100, -100], [100, -100], [100, 0], [-100, 0]], half: 0, closed: true }; const f = P.fitOnPlot(square, [150, 80], { avoid: [zone] }); return f.clear && f.y > 39; })());

    // the 400 kV line over the plot: open-air switchgear gives way to a hall when it does not fit beside it
    const [, r, q] = designs.find((x) => x[0] === 'four circuits');
    const narrow = ring([[-130, -220], [130, -220], [130, 220], [-130, 220]]);
    const at = { ...place, plot: { ...plot, outline: narrow }, lines: [{ kv: 400, cable: false, planned: false, coords: ring([[90, -900], [90, 900]]) }], homes: null };
    const st = V.buildStation(r, q, at, {});
    ok('takes gas-insulated switchgear where the open-air one does not fit', [st.kinds.main, st.kinds.export].includes('gas') && st.missed.length > 0 && st.checks.some((c) => c.title === 'Switchgear' && c.status === 'review') && st.checks.find((c) => c.title === 'Power lines')?.status === 'pass', [st.kinds, st.checks.map((c) => [c.title, c.status])]);
    const forced = V.buildStation(r, q, at, { main: 'air', export: 'air' });
    ok('and says it when the user wants open-air switchgear', forced.kinds.main === 'air' && forced.checks.some((c) => c.status === 'fail' && ['Plot', 'Power lines'].includes(c.title)));
    ok('no plot: a layout all the same', (() => { const s = V.buildStation(r, q, { node, land: place.land }, {}); return s.checks[0].status === 'review' && s.size.ha > 1 && s.exits.land === 'bottom'; })());

    // what the user moves
    const base = V.buildStation(r, q, place, { main: 'air', export: 'air' });
    const moved = V.buildStation(r, q, place, { main: 'air', export: 'air', moves: { V: { du: 5, dv: -3, turn: 90 }, gone: { du: 9, dv: 9 } } });
    const [a, b] = [base, moved].map((s) => s.layout.blocks.find((x) => x.id === 'V'));
    ok('a block moves and turns', near(b.u - a.u, 5, 1e-9) && near(b.v - a.v, -3, 1e-9) && b.turn === (a.turn + 90) % 360 && moved.changes === 1);
    ok('the layout itself stays as it was', V.buildStation(r, q, place, { main: 'air', export: 'air' }).layout.blocks.find((x) => x.id === 'V').u === a.u);
    const onto = base.layout.blocks.find((x) => x.id === 'T1');
    const bad = V.buildStation(r, q, place, { main: 'air', export: 'air', moves: { V: { du: onto.u - a.u, dv: onto.v - a.v } } });
    ok('a block on another one is found', bad.checks.some((c) => c.status === 'fail' && /stand in each other/.test(c.text)));
    const pose = { x: 400, y: 10, angle: 30, key: V.placeKey(place) };
    const away = V.buildStation(r, q, place, { place: pose });
    ok('a place of the user is kept, and checked', away.own && away.pose.x === 400 && away.outside > 0 && away.checks[0].status === 'fail');
    ok('it belongs to one place of the marker', !V.buildStation(r, q, { ...place, node: { lat: node.lat + 0.001, lng: node.lng } }, { place: pose }).own);
}

// ---- sound -----------------------------------------------------------------------------------------------------------------------------------------------------
{
    const one = [{ x: 0, y: 0, power: 100 }];
    ok('sound of one source at 100 m', near(V.soundAt(one, 100, 0), 100 - 40 - 8 - 0.2, 1e-9));
    ok('two the same: 3 dB more', near(V.soundAt([...one, ...one], 100, 0) - V.soundAt(one, 100, 0), 3.01, 0.01));
    const line = V.soundLine(one, 40);
    ok('line of 40 dB(A)', line.every((p) => near(V.soundAt(one, ...p), 40, 0.01)) && near(Math.hypot(...line[0]), 355, 15), Math.hypot(...line[0]));
    const [, r, q] = designs.find((x) => x[0] === 'four circuits');
    const [loud, quiet] = [false, true].map((x) => V.buildStation(r, q, place, { quiet: x }));
    ok('low-noise equipment is quieter at the house', loud.levels.length === 1 && loud.levels[0].level - quiet.levels[0].level > 5, [loud.levels[0].level, quiet.levels[0].level]);
}

// ---- coordinates and settings ----------------------------------------------------------------------------------------------------------------------------------
{
    ok('PUWG 1992 on its middle meridian', (() => { const [e, n] = P.surveyGrid(52, 19, true).of(52, 19); return near(e, 500000, 1e-6) && near(n, 0.9993 * 5763343.55 - 5300000, 0.5); })(), P.surveyGrid(52, 19, true).of(52, 19));
    ok('UTM and back', (() => { const g = P.surveyGrid(54.765223, 17.909269); const [e, n] = g.of(54.765223, 17.909269); const b = map.utmToLatLng(33, false, e, n); const [lat, lng] = Array.isArray(b) ? b : [b.lat, b.lng]; return g.epsg === 32633 && near(lat, 54.765223, 1e-7) && near(lng, 17.909269, 1e-7); })());
    const fresh = model.defaultSettings();
    ok('defaults', fresh.station.main === 'auto' && fresh.station.place === null && fresh.station.moves !== model.STATION_DEFAULTS.moves);
    const saved = model.mergeSettings({ station: { main: 'gas', bay_main: 18.5, place: { x: 1, y: 2, angle: 3, key: 'k' }, moves: { S1: { du: 1, dv: 2 } }, unknown: 1, quiet: 'yes' } }).station;
    ok('saved settings come back, wrong ones do not', saved.main === 'gas' && saved.bay_main === 18.5 && saved.place.angle === 3 && saved.moves.S1.dv === 2 && !('unknown' in saved) && saved.quiet === false, saved);
    const site = model.exampleSite();
    ok('the layout does not make a design out of date', model.designSignature(site, fresh) === model.designSignature(site, { ...fresh, station: saved }));
}

end(`onshore substation: ${designs.length} designs`);
