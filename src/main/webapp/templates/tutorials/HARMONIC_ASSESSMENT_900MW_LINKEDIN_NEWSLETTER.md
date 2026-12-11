# LinkedIn newsletter: copy pack (Harmonic assessment · 900 MW offshore wind farm)

**Do not paste this .md file into LinkedIn.** Markdown stays as plain text there.

## Easiest way

1. Open [`clipchamp/harmonic_assessment_900mw_linkedin_newsletter.html`](clipchamp/harmonic_assessment_900mw_linkedin_newsletter.html) in Chrome (double-click the file).
2. Copy the **title** from the blue box into LinkedIn's **title** field.
3. Click **Copy article** and paste into the newsletter **body**.
4. When you publish, click **Copy announcement** for the short promo post.

UTM on links: `utm_campaign=harmonic-assessment-900mw`

Publish only after the Harmonic Assessment study (backend and frontend) is live on app.electrisim.com.

All figures come from one run of Simulate → Harmonic Assessment on the template, with default settings: generic converter data, minimum short-circuit power 10 GVA (assumed), generic sector locus, and background at 50 % of the planning level.

---

## Title (LinkedIn title field)

A quiet plant that amplifies: harmonic assessment of a 900 MW offshore wind farm

---

## Body (plain-text backup; use the HTML copy button when possible)

Emission inside its allocation at every order. Combined distortion at 2.6 times the planning level. Same plant, same busbar.

Offshore wind farms connect through long high-voltage cable systems. Their capacitance forms resonances with the grid and the transformers, so the harmonic risk at the point of connection (PoC) is rarely the turbines' own emission. It is the background distortion already present in the grid, amplified by those resonances.

We ran the full scope of a harmonic performance, resonance and harmonic stability assessment, the kind a TSO asks for with a connection application, on the 900 MW offshore wind farm template in Electrisim. The network modelling follows CIGRE TB 766 (Network modelling for harmonic studies), the stability screening follows CIGRE TB 928 (Multi-frequency stability of converter-based modern power systems), and the limits come from IEC 61000-3-6. Here is what came out, and what it means for a real project.

The plant and the scope

- Plant: 60 × 15 MW turbines on 66 kV arrays, two 275/66 kV offshore transformers, two 100 km 275 kV export cables to a 400 kV grid substation, two 200 Mvar STATCOMs and switchable shunt reactors.
- 15 operating scenarios: from rated power down to 10 % and energised at zero power; reactive power export and import; half of the turbines; half of the array strings; one export circuit out (N-1); reactors at maximum and out; STATCOMs out; partial energisation. Each scenario has its own load flow, so the reactor steps and converter operating points follow the scenario.
- Three grid cases: maximum and minimum short-circuit power (40 and 10 GVA, assumed) as informative cases, and a generic impedance sector between them (±80°) as the compliance case, because the TSO's loci were not available.
- Frequency-dependent models (TB 766): distributed-parameter cables with skin effect, transformers with frequency-dependent resistance, and converters as Norton equivalents: the turbines as grid-following converters with an LCL filter (the generic TB 928 benchmark), the STATCOMs as modular multilevel converters.
- Scans up to 3 kHz, refined at every resonance, with a resonance mode analysis that names the equipment forming and damping each peak.

Finding 1: the plant itself is quiet

The emission of all 60 turbines and both STATCOMs stays inside its IEC 61000-3-6 allocation at every order from the 2nd to the 50th: 0.17 % THD against an allocation of 1.75 %. The tightest order is the 4th, at 72 % of its allocation, at 10 % power. The allocation uses an assumed total supply capacity (four times the plant rating) and a background at half the planning level; the real limits come from the TSO.

Finding 2: the cables amplify the background

The combined distortion, the background amplified by the plant plus the plant's own emission, tells a different story. On the impedance locus the background is amplified up to 5.45 times (18th order, one export circuit out). The worst-case combined THD reaches 7.9 % against a planning level of 3 %, and 22 of the 49 orders fail.

The resonance mode analysis shows where it comes from. At maximum short-circuit power the dominant PoC resonance sits at 1,271 Hz (order 25.4): the capacitance of the 400 kV grid-connection cable (95 % participation) against the inductance of the grid (79 %) and the grid transformer (16 %), damped mainly by the grid transformer. With one export circuit out it moves to 1,226 Hz and rises to 6.1 kΩ. At minimum short-circuit power the same cable resonates at 762 Hz (order 15.2), damped mainly by the turbine converters.

Why compliance is checked on a locus

A short-circuit equivalent (R constant, X proportional to frequency) has almost no damping at high orders. With it the amplification reaches 23.7 at the 14th order, more than four times the locus value: it bounds the problem but overstates it. A locus also contains grid impedances that a short-circuit equivalent never produces, including capacitive ones, and the low orders below need exactly those. Each order takes its own worst point of the locus, so the combined THD is an envelope, not one simultaneous state of the grid.

What a filter can do, and what it cannot

The study sized a damped filter and verified it over every scenario, grid case and tolerance:

- 45 Mvar second-order damped high-pass at the onshore 400 kV busbar, tuned to the 9th harmonic, quality factor 0.7.
- Every order from the 5th up passes: the 18th goes from −172 % to +6 % margin, the 11th from −58 % to +8 %. The 9th to 11th and the 17th to 21st keep a low margin.
- The largest amplification drops from 5.45 to 4.06, and the filter creates no new resonance.
- Tolerances (C ±5 %, L ±3 %, R ±10 %, ±2 % detuning, failed capacitor units) move the worst margin by less than half a point.
- Preliminary ratings: C 0.88 µF, L 141.5 mH, R 280 Ω, 70 A rms, capacitor peak voltage 397 kV, resistor losses up to 538 kW (87 kW of it at 50 Hz).

The 2nd, 3rd and 4th orders still fail, all in partial energisation: export system and offshore transformers energised, array strings open. In that state the plant looks capacitive at the 2nd harmonic and inductive at the 3rd and 4th. The 2nd is amplified by the inductive edge of the locus at minimum short-circuit power (k 3.4, the cable-grid resonance near 104 Hz); the 3rd and 4th by its capacitive edge (k 4.1 and 2.9). A C-type filter of up to 250 Mvar only moved the worst margin from −98 % to −62 %, so the study does not propose one.

These orders depend on what the grid really looks like between 100 and 200 Hz. A generic ±80° sector allows a capacitive grid at the 3rd harmonic; the TSO's loci may not. Partial energisation is also a temporary state, so the answer may be an energisation sequence rather than more equipment. Either way it is a data question (hold point HP2) before it is a filter question.

Model choices that change the answer

- Converters as ideal current sources instead of Norton equivalents: the worst emission margin in the base case goes from +30 % to −204 %, about three times the allocation. The converter admittance damps the resonances. That is why the scope asks for the OEM's Norton equivalent (IEC 61400-21-2): a spectrum measured at the turbine terminals is not a Norton source current.
- Transformer resistance constant with frequency: the 1,271 Hz peak doubles from 4.8 to 10.8 kΩ, and the combined margin drops by 17 points.
- One lumped pi section for a 79 km export cable puts its quarter-wave resonance 10 % too low (323 Hz instead of 359 Hz). The distributed model gives 359.3 Hz against 359.4 Hz analytic.
- Cable capacitance ±10 % shifts the main resonances by about 5 %.
- Summation of 60 turbines: the IEC 61000-3-6 summation law gives 41 % of the coherent sum, and a 2,000-run Monte Carlo (95th percentile) gives 71 % of the IEC value. The IEC law is a sound design basis; the coherent sum is an upper bound.

Harmonic stability screening (TB 928)

No resonance has negative net damping, but some margins are thin. The lowest damping ratio is 0.57 % at 1,225 Hz (PoC, maximum short-circuit power, one export circuit out), only 50 Hz below the band where the generic turbine converter is not passive (1,275 to 2,520 Hz). The generic STATCOM is non-passive from 1,565 Hz to 3 kHz, and 40 of the resonance cases screened lie inside a non-passive band of one of the converters. With generic converter models this is a screening result: it tells you where to look. The OEM admittances and EMT simulations decide (hold point HP3).

What generic data can support

The study states its own limits in the result. It is suitable for concept selection and as a preliminary assessment for the connection application. It is not sufficient for detailed design, filter procurement, energisation or final compliance. Those need the TSO's limits, loci and background (HP2), the OEM's turbine and STATCOM models (HP3), as-built data before energisation (HP6) and measurements after connection (HP7). Every result carries the hold points, the requirement and data registers, 16 acceptance criteria and a compliance matrix, so a reviewer can see what is shown and what is assumed.

Try it

In the editor: File → New → Offshore wind farm 900 MW, then Simulate → Harmonic Assessment (CIGRE TB 766 / TB 928). Choose the limits (the IEC 61000-3-6 allocation, the Polish § 45 regulation or PSE IRiESP values, or the Irish and Danish methods), an example impedance locus and background, and the converter models. Or enter your TSO's loci, background and limits, and the OEM Norton tables of the turbine and the STATCOM. The results open in tabs (compliance, scans, resonances, stability, sensitivity, filter, registers) and export to an HTML report, CSV and JSON.

https://app.electrisim.com/?utm_source=linkedin&utm_medium=newsletter&utm_campaign=harmonic-assessment-900mw&utm_content=try_editor

https://electrisim.com/pricing?utm_source=linkedin&utm_medium=newsletter&utm_campaign=harmonic-assessment-900mw&utm_content=subscribe

---

## Announcement post (when LinkedIn publishes the issue)

New in Electrisim: a full harmonic assessment of a converter-based plant, following CIGRE TB 766 and TB 928.

On our 900 MW offshore wind template the plant's own emission stays inside its allocation at every order, yet its cable resonances amplify the background to 7.9 % THD against a 3 % planning level. A 45 Mvar damped high-pass clears every order from the 5th up; the 2nd to 4th need the TSO's low-order impedance loci.

Try it: File → New → Offshore wind farm 900 MW, then Simulate → Harmonic Assessment.

https://app.electrisim.com/?utm_source=linkedin&utm_medium=newsletter&utm_campaign=harmonic-assessment-900mw&utm_content=announce

#PowerSystems #OffshoreWind #Harmonics #PowerQuality #GridConnection #CIGRE #RenewableEnergy
