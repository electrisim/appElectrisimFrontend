# LinkedIn newsletter: copy pack (Tutorial · Harmonic assessment · 900 MW offshore wind farm)

**Do not paste this .md file into LinkedIn.** Markdown stays as plain text there.

## Easiest way

1. Open [`clipchamp/harmonic_assessment_900mw_linkedin_newsletter.html`](clipchamp/harmonic_assessment_900mw_linkedin_newsletter.html) in Chrome (double-click the file).
2. Upload the cover video `clipchamp/harmonic_assessment_900mw_tutorial.mp4` as the article cover (the same video goes to YouTube with [`HARMONIC_ASSESSMENT_900MW_SUBTITLES.srt`](HARMONIC_ASSESSMENT_900MW_SUBTITLES.srt) and the chapters in [`HARMONIC_ASSESSMENT_900MW_VIDEO_SCRIPT.md`](HARMONIC_ASSESSMENT_900MW_VIDEO_SCRIPT.md)).
3. Copy the **title** from the blue box into LinkedIn's **title** field.
4. Click **Copy article** and paste into the newsletter **body**.
5. Each `[Image N: …]` line marks a screenshot: put the cursor on it, add the image from `clipchamp/harmonic_assessment_900mw_screens/`, and delete the line. The caption under it can stay as the image caption.
6. When you publish, click **Copy announcement** for the short promo post.

UTM on links: `utm_campaign=harmonic-assessment-900mw`

Publish only after the Harmonic Assessment study (backend and frontend) is live on app.electrisim.com.

All figures come from one run of Simulate → Harmonic Assessment on the template, with default settings: generic converter data, minimum short-circuit power 10 GVA (assumed), generic sector locus, and background at 50 % of the planning level. The screenshots and the video come from the same run.

---

## Title (LinkedIn title field)

A quiet plant that amplifies: harmonic assessment of a 900 MW offshore wind farm, step by step

---

## Body (plain-text backup; use the HTML copy button when possible)

Emission inside its allocation at every order. Combined distortion at 2.6 times the planning level. Same plant, same busbar.

Offshore wind farms connect through long high-voltage cable systems. Their capacitance forms resonances with the grid and the transformers, so the harmonic risk at the point of connection (PoC) is rarely the turbines' own emission. It is the background distortion already present in the grid, amplified by those resonances.

In this tutorial we run, step by step, the full scope of a harmonic performance, resonance and harmonic stability assessment, the kind a TSO asks for with a connection application, on the 900 MW offshore wind farm template in Electrisim. The network modelling follows CIGRE TB 766 (Network modelling for harmonic studies), the stability screening follows CIGRE TB 928 (Multi-frequency stability of converter-based modern power systems), and the limits come from IEC 61000-3-6 or a grid-code requirement set. Watch the video above, or follow the steps below: every number comes from one run with the default settings.

You need: a web browser and app.electrisim.com (https://app.electrisim.com/?utm_source=linkedin&utm_medium=newsletter&utm_campaign=harmonic-assessment-900mw&utm_content=tutorial_intro). Running the study needs an Electrisim subscription; the study itself takes about half a minute.

Step 1: open the template

Click Create New Diagram (or File → New), type 900 in the template search, select Offshore wind farm 900 MW and click Create. The card shows what you get: 140 buses and voltage levels from 400 kV down to 0.4 kV.

[Image 1: clipchamp/harmonic_assessment_900mw_screens/01_template.png]
Step 1: File → New, search “900”, select Offshore wind farm 900 MW, Create.

Step 2: get to know the plant

- Turbines: 60 × 15 MW on 66 kV array strings, collected at two 275/66 kV offshore substations.
- Export: two 275 kV export circuits of 100 km each, built from cable sections of 10, 1, 79 and 10 km.
- Onshore: per circuit, a 400/275/15 kV three-winding transformer, a switchable shunt reactor and a 200 Mvar STATCOM.
- PoC: a 400 kV grid-connection cable to the TSO's 400 kV substation, which is the point of connection.
- Controls: a park controller per circuit and a plant supervisory controller, so every scenario gets a realistic load flow.

[Image 2: clipchamp/harmonic_assessment_900mw_screens/02_plant_onshore.png]
Step 2: the onshore end of one export circuit. The 400 kV grid-connection cable and the export cables set the resonances.

Step 3: open the study and choose the limits

Open Simulate → Harmonic Assessment (CIGRE TB 766 / TB 928). The defaults run the full scope: every scenario, frequency scans up to 3 kHz in 5 Hz steps, refined to 0.25 Hz at every resonance.

Then choose the requirement set, the limits the plant is checked against:

- IEC/TR 61000-3-6 (generic): planning levels, with an allocation for the plant by its share of the supply capacity. This tutorial keeps it.
- Poland, regulation § 45 ust. 4: a generating module at 110 kV or above may cause at most 50 % of the planning table, and 1.5 % THD.
- Poland, PSE IRiESP: wind farms at 220 kV and above, or on the coordinated 110 kV network.
- Ireland (EirGrid) and Denmark (Energinet TR 3.2.7 method), plus Custom for the values in your connection agreement.

The box under the list explains what each set applies and names its source. The chart under it draws what the set asks for at every order: the planning level (the total allowed at the PoC), the share the background takes, and the plant emission limit, with the THD at the end. Values in the connection agreement or the TSO allocation always replace the example.

[Image 3: clipchamp/harmonic_assessment_900mw_screens/03_requirement_set.png]
Step 3: the requirement set, here the Polish § 45 regulation: what it applies, its source, and the chart of what it requires per order (the plant may use 50 % of each planning level).

Step 4: describe the grid

The grid is the part of the study you rarely have early on, so the dialog offers examples and asks for the TSO's data when you have it:

- Short-circuit power: 40 GVA maximum and 10 GVA minimum (assumed). The template's 100 MVA minimum is not credible for a 900 MW plant, so the study assumes 10 GVA and says so in the summary.
- Impedance locus (the compliance case): a generic sector between the minimum and maximum short-circuit impedance (±80° by default; ±75°, ±85° or ±89° are one click away), sectors per order band, or the TSO's loci as polygons, circles or sectors per order or frequency band. Insert example shows the format, and the chart under the fields draws the locus in the R–X plane, with a slider for the order.
- Background distortion: a fraction of the planning levels (50 % here), an illustrative HV/EHV spectrum, or the TSO's values per order.

[Image 4: clipchamp/harmonic_assessment_900mw_screens/04_grid_locus.png]
Step 4: the example TSO impedance loci and the dialog's R–X chart at order 7: the polygon for orders 5–13, with the short-circuit equivalents G1 and G2. This tutorial keeps the generic ±80° sector.

Step 5: choose the converter models

The converters are Norton equivalents, a source current behind an admittance. For the turbines the default is the CIGRE TB 928 benchmark, a grid-following converter with an LCL filter; the alternatives are an illustrative grid-forming model, a current source behind the filter capacitor, an ideal current source (for sensitivity only) and the OEM Norton table. The STATCOMs default to a generic grid-following MMC. The generic models are illustrative and not any manufacturer's data: paste or load the OEM tables (IEC 61400-21-2) when you have them.

The chart under the models shows what the choice means: the Norton conductance G = Re{Y} of each converter over frequency, with the non-passive bands (G < 0, negative damping) shaded, and the source currents per order. With the defaults the turbine converter is non-passive from about 1.3 to 2.5 kHz and the STATCOM above about 1.55 kHz: a network resonance in those bands is a stability risk, which the study screens in step 10.

[Image 5: clipchamp/harmonic_assessment_900mw_screens/05_converter_models.png]
Step 5: turbine and STATCOM models and their characteristics: the conductance over frequency with the non-passive bands shaded, and the source currents per order.

Step 6: run the study

Click Calculate. Behind the button:

- 15 operating scenarios: from rated power down to 10 % and energised at zero power; reactive power export and import; half of the turbines; half of the array strings; one export circuit out (N-1); reactors at maximum and out; STATCOMs out; partial energisation. Each has its own load flow, so the reactor steps and converter operating points follow the scenario.
- Three grid cases: maximum and minimum short-circuit power as informative cases, and the impedance locus as the compliance case.
- Frequency-dependent models (TB 766): distributed-parameter cables with skin effect, transformers with frequency-dependent resistance, and the converter Norton equivalents.
- Scans and resonance mode analysis that name the equipment forming and damping each resonance.

Step 7: read the summary

The first tab answers the three questions of the scope: does the plant meet the limits, where are its resonances, and is it stable?

The plant itself is quiet. The emission of all 60 turbines and both STATCOMs stays inside its IEC 61000-3-6 allocation at every order from the 2nd to the 50th: 0.17 % THD against an allocation of 1.75 %. The tightest order is the 4th, at 72 % of its allocation, at 10 % power. The allocation uses an assumed total supply capacity (four times the plant rating) and a background at half the planning level; the real limits come from the TSO.

The cables amplify the background. The combined distortion, the background amplified by the plant plus the plant's own emission, tells a different story. On the impedance locus the background is amplified up to 5.45 times (18th order, one export circuit out). The worst-case combined THD reaches 7.9 % against a planning level of 3 %. The yellow notes list every assumption the study had to make.

[Image 6: clipchamp/harmonic_assessment_900mw_screens/06_summary.png]
Step 7: the summary. Plant emission 0.17 % THD, combined 7.92 % THD, amplification 5.45, a 45 Mvar filter recommended.

Step 8: check compliance per order

The PoC compliance (D7) tab shows the requirement set in force, the plant emission against its limit, and the combined level against the planning level for every order. Without mitigation 22 of the 49 orders fail.

Why compliance is checked on a locus. A short-circuit equivalent (R constant, X proportional to frequency) has almost no damping at high orders. With it the amplification reaches 23.7 at the 14th order, more than four times the locus value: it bounds the problem but overstates it. A locus also contains grid impedances that a short-circuit equivalent never produces, including capacitive ones, and the low orders need exactly those. Each order takes its own worst point of the locus, so the combined THD is an envelope, not one simultaneous state of the grid.

[Image 7: clipchamp/harmonic_assessment_900mw_screens/07_compliance.png]
Step 8: compliance at the PoC, per order, against the requirement set.

Step 9: find the resonances and their root cause

The Frequency scans (D5) tab plots the impedance at the PoC for every grid case, and below it the background amplification over the locus, with and without the filter.

[Image 8: clipchamp/harmonic_assessment_900mw_screens/08_frequency_scans.png]
Step 9: impedance scans at the PoC up to 3 kHz, and the amplification over the locus.

The Resonances and root cause (D6) tab names the equipment behind every peak. At maximum short-circuit power the dominant PoC resonance sits at 1,271 Hz (order 25.4): the capacitance of the 400 kV grid-connection cable (95 % participation) against the inductance of the grid (79 %) and the grid transformer (16 %), damped mainly by the grid transformer. With one export circuit out it moves to 1,226 Hz and rises to 6.1 kΩ. At minimum short-circuit power the same cable resonates at 762 Hz (order 15.2), damped mainly by the turbine converters.

[Image 9: clipchamp/harmonic_assessment_900mw_screens/09_resonance_root_cause.png]
Step 9: resonance mode analysis. Which capacitance, which inductance, and what damps it.

Step 10: screen the harmonic stability (TB 928)

No resonance has negative net damping, but some margins are thin. The lowest damping ratio is 0.57 % at 1,225 Hz (PoC, maximum short-circuit power, one export circuit out), only 50 Hz below the band where the generic turbine converter is not passive (1,275 to 2,520 Hz). The generic STATCOM is non-passive from 1,565 Hz to 3 kHz, and 40 of the resonance cases screened lie inside a non-passive band of one of the converters. With generic converter models this is a screening result: it tells you where to look. The OEM admittances and EMT simulations decide (hold point HP3).

[Image 10: clipchamp/harmonic_assessment_900mw_screens/10_harmonic_stability.png]
Step 10: harmonic stability screening. Converter passivity, net damping and SCR.

Step 11: see which model choices change the answer

The Sensitivity (D9) tab reruns the base case with one change at a time:

- Converters as ideal current sources instead of Norton equivalents: the worst emission margin in the base case goes from +30 % to −204 %, about three times the allocation. The converter admittance damps the resonances. That is why the scope asks for the OEM's Norton equivalent (IEC 61400-21-2): a spectrum measured at the turbine terminals is not a Norton source current.
- Transformer resistance constant with frequency: the 1,271 Hz peak doubles from 4.8 to 10.8 kΩ, and the combined margin drops by 17 points.
- One lumped pi section for a 79 km export cable puts its quarter-wave resonance 10 % too low (323 Hz instead of 359 Hz). The distributed model gives 359.3 Hz against 359.4 Hz analytic.
- Cable capacitance ±10 % shifts the main resonances by about 5 %.
- Summation of 60 turbines: the IEC 61000-3-6 summation law gives 41 % of the coherent sum, and a 2,000-run Monte Carlo (95th percentile) gives 71 % of the IEC value. The IEC law is a sound design basis; the coherent sum is an upper bound.

Step 12: size the filter, and see what it cannot fix

The Mitigation and filter (D11) tab sizes a damped filter and verifies it over every scenario, grid case and tolerance:

- 45 Mvar second-order damped high-pass at the onshore 400 kV busbar, tuned to the 9th harmonic, quality factor 0.7.
- Every order from the 5th up passes: the 18th goes from −172 % to +6 % margin, the 11th from −58 % to +8 %. The 9th to 11th and the 17th to 21st keep a low margin.
- The largest amplification drops from 5.45 to 4.06, and the filter creates no new resonance.
- Tolerances (C ±5 %, L ±3 %, R ±10 %, ±2 % detuning, failed capacitor units) move the worst margin by less than half a point.
- Preliminary ratings, drawn on a single-line diagram of the filter: the main capacitor C1 0.88 µF (234 kV rms, 397 kV peak, 70 A rms), then the inductor (141.5 mH, 66 A rms) in parallel with the damping resistor (280 Ω, 25 A rms, losses up to 538 kW, 87 kW of it at 50 Hz).

[Image 11: clipchamp/harmonic_assessment_900mw_screens/11_filter.png]
Step 12: the recommended filter, its margins and its single-line diagram with the preliminary ratings of every component.

The 2nd, 3rd and 4th orders still fail, all in partial energisation: export system and offshore transformers energised, array strings open. In that state the plant looks capacitive at the 2nd harmonic and inductive at the 3rd and 4th. The 2nd is amplified by the inductive edge of the locus at minimum short-circuit power (k 3.4, the cable-grid resonance near 104 Hz); the 3rd and 4th by its capacitive edge (k 4.1 and 2.9). A C-type filter of up to 250 Mvar only moved the worst margin from −98 % to −62 %, so the study does not propose one.

These orders depend on what the grid really looks like between 100 and 200 Hz. A generic ±80° sector allows a capacitive grid at the 3rd harmonic; the TSO's loci may not. Partial energisation is also a temporary state, so the answer may be an energisation sequence rather than more equipment. Either way it is a data question (hold point HP2) before it is a filter question.

Step 13: registers and report

The last tabs hold what a reviewer asks for: the scenarios and aggregation, the verification checks, and the registers and plans (requirements, data, hold points, 16 acceptance criteria, a compliance matrix and the deliverables). Report (HTML), Compliance CSV and Results JSON export everything.

The study also states its own limits. With generic data it supports concept selection and a preliminary assessment for the connection application. It is not sufficient for detailed design, filter procurement, energisation or final compliance. Those need the TSO's limits, loci and background (HP2), the OEM's turbine and STATCOM models (HP3), as-built data before energisation (HP6) and measurements after connection (HP7).

Try it

In the editor: File → New → Offshore wind farm 900 MW, then Simulate → Harmonic Assessment (CIGRE TB 766 / TB 928). Repeat the steps with your own data: the TSO's limits, loci and background, and the OEM Norton tables of the turbine and the STATCOM, all in the same dialog.

https://app.electrisim.com/?utm_source=linkedin&utm_medium=newsletter&utm_campaign=harmonic-assessment-900mw&utm_content=try_editor

https://electrisim.com/pricing?utm_source=linkedin&utm_medium=newsletter&utm_campaign=harmonic-assessment-900mw&utm_content=subscribe

---

## Announcement post (when LinkedIn publishes the issue)

New tutorial: a full harmonic assessment of a 900 MW offshore wind farm in Electrisim, step by step (CIGRE TB 766 / TB 928).

The plant's own emission stays inside its allocation at every order, yet its cable resonances amplify the background to 7.9 % THD against a 3 % planning level. We open the template, choose the limits (IEC, or the Polish § 45 and PSE values), set the grid locus and converter models, find the resonance's root cause and size a 45 Mvar damped filter.

Video and screenshots in the article. Try it: File → New → Offshore wind farm 900 MW, then Simulate → Harmonic Assessment.

https://app.electrisim.com/?utm_source=linkedin&utm_medium=newsletter&utm_campaign=harmonic-assessment-900mw&utm_content=announce

#PowerSystems #OffshoreWind #Harmonics #PowerQuality #GridConnection #CIGRE #RenewableEnergy
