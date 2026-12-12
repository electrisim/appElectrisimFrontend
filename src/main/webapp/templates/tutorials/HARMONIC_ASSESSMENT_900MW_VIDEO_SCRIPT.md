# Video script: Harmonic assessment of a 900 MW offshore wind farm (tutorial)

Cover video for the LinkedIn newsletter ([`HARMONIC_ASSESSMENT_900MW_LINKEDIN_NEWSLETTER.md`](HARMONIC_ASSESSMENT_900MW_LINKEDIN_NEWSLETTER.md)) and the YouTube channel.

| | |
|---|---|
| Video | `clipchamp/harmonic_assessment_900mw_tutorial.mp4` (6:30, 1920 × 1080, 30 fps, H.264/AAC; not committed) |
| Subtitles | [`HARMONIC_ASSESSMENT_900MW_SUBTITLES.srt`](HARMONIC_ASSESSMENT_900MW_SUBTITLES.srt) |
| Slides | [`clipchamp/harmonic_assessment_900mw_intro.html`](clipchamp/harmonic_assessment_900mw_intro.html) → `_export_harmonic_assessment_slides.mjs` → `harmonic_assessment_900mw_0[1-3]_*.png` |
| Voice | English, male (neural TTS). The spoken text alone is in [`HARMONIC_ASSESSMENT_900MW_CLIPCHAMP.txt`](HARMONIC_ASSESSMENT_900MW_CLIPCHAMP.txt) for a Clipchamp re-voice |
| Screen | The Electrisim editor in Chrome at 1920 × 1080, recorded from one run with default settings (the same run as the newsletter screenshots) |

Every number spoken comes from that run: plant emission THD 0.17 % (limit 1.75 %), worst emission margin 27.5 %, combined THD 7.92 % (planning level 3 %), amplification k 5.45 (order 18), 22 orders failing, resonance 1,271 Hz, lowest net damping 0.57 % at 1,225 Hz, ideal current sources −204 %, 45 Mvar filter with k 4.06 and orders 2 to 4 still failing.

## YouTube chapters

```
0:00 Introduction
0:27 What we will do
0:45 Open the 900 MW template
1:01 The plant
1:32 Open the Harmonic Assessment study
2:00 Requirement set (TSO limits)
2:31 Grid locus, background and converter models
3:04 Run the study
3:25 Summary
3:53 Compliance per order
4:10 Frequency scans
4:26 Resonance root cause
4:42 Harmonic stability screening
5:04 Sensitivity
5:22 Damped filter
5:47 Registers and report
6:06 Try it yourself
```

## YouTube description (suggested)

```
Step-by-step harmonic assessment of a 900 MW offshore wind farm in Electrisim, following CIGRE TB 766 (network modelling for harmonic studies) and CIGRE TB 928 (harmonic stability). We open the template, choose the limits (IEC 61000-3-6, or the Polish § 45 regulation and PSE IRiESP values), set the grid impedance locus, background and converter models, run 15 scenarios, find the root cause of the resonances, screen the harmonic stability and size a damped filter.

Try it: https://app.electrisim.com/?utm_source=youtube&utm_medium=video&utm_campaign=harmonic-assessment-900mw
```

## Pronunciation notes (for a re-voice)

- “IEC” is spelled out: I E C. “61000-3-6” is read “sixty-one thousand three six”.
- “CIGRE” is read “see-gray” (written Cigré in the voice text).
- THD, PSE, TSO and OEM are spelled out.
- Numbers are read as written (“1,271 hertz”, “0.57 percent”).

## Shot list

### 0:00 · Introduction (`s01_title`)

**Screen:** Slide 1 (title): `harmonic_assessment_900mw_01_title.png`

**Voice:** Welcome to this Electrisim tutorial. Today we run a full harmonic assessment of a 900 megawatt offshore wind farm: the study a transmission system operator asks for with a connection application. The network modelling follows Cigré brochure 766, the stability screening follows brochure 928, and the limits come from I E C sixty-one thousand three six. Everything runs in your web browser, in open-source Electrisim.

### 0:27 · What we will do (`s02_agenda`)

**Screen:** Slide 2 (agenda): `harmonic_assessment_900mw_02_agenda.png`

**Voice:** Six steps. Open the template. Look at the plant. Set up the study: the limits, the grid impedance locus, the background and the converter models. Run it. Read the results: compliance, resonances and stability. And finally, the filter and the report.

### 0:45 · Open the 900 MW template (`s03_open`)

**Screen:** Start screen → Create New Diagram → search “900” → select Offshore wind farm 900 MW → Create. Close the format panel, fit the diagram.

**Voice:** Step one. Open Electrisim, click Create New Diagram, and search for 900. Select Offshore wind farm 900 megawatt. The preview shows 140 buses, from 400 kilovolt down to the turbines. Click Create.

### 1:01 · The plant (`s04_plant`)

**Screen:** Zoom tour: grid connection and export system → offshore substation and arrays → export cable chain → onshore transformer, reactor, STATCOM → 400 kV busbars and PoC → whole plant.

**Voice:** Step two, the plant. Sixty 15 megawatt turbines on 66 kilovolt arrays feed two offshore substations. Two 100 kilometre export cables at 275 kilovolt bring the power ashore. Onshore, each circuit has switchable shunt reactors, a STATCOM, and a transformer to the 400 kilovolt busbar, which connects to the grid at the point of connection. Long cables mean a lot of capacitance, and that capacitance forms resonances with the grid and the transformers.

### 1:32 · Open the Harmonic Assessment study (`s05_dialog`)

**Screen:** Simulate → Harmonic Assessment (CIGRE TB 766 / TB 928). Hover study depth, scan range, refinement step.

**Voice:** Step three, the study. Open Simulate, and choose Harmonic Assessment. The comprehensive scope runs fifteen operating scenarios: power from zero to rated, reactive power import and export, half of the turbines or strings out, one export circuit out, reactors and STATCOMs out, and partial energisation. Each scenario has its own load flow. The frequency scan goes up to 3 kilohertz, and it is refined at every resonance.

### 2:00 · Requirement set (TSO limits) (`s06_limits`)

**Screen:** Scroll to Requirement set. Select Poland § 45, hover the explanation box; show PSE IRiESP 220 kV and Ireland; back to IEC.

**Voice:** Next, the limits. The requirement set holds examples from grid codes. For a Polish connection, choose regulation paragraph 45: a generating module at 110 kilovolt or above may cause at most half of the planning table, and 1.5 percent T H D. The P S E grid code values, and the Irish and Danish methods, are here too. The box below explains each set and names its source. For this tutorial we keep the generic I E C allocation.

### 2:31 · Grid locus, background and converter models (`s07_grid`)

**Screen:** Hover short-circuit power; Locus → TSO loci → Insert example; back to generic sector. Background; turbine model → OEM table, back to TB 928 benchmark. Everything back to defaults.

**Voice:** Then the grid. Leave the short-circuit power empty to use the external grid. The compliance case is an impedance locus: a generic sector of plus and minus 80 degrees, or the T S O's own loci, which you can paste or load from a file. The background distortion is half of the planning level at every order. And the converters: the turbines use the Cigré brochure 928 benchmark, and the STATCOMs a generic modular multilevel converter. When you have the manufacturer's Norton tables, select the O E M table and paste them in.

### 3:04 · Run the study (`s08_run`)

**Screen:** Calculate. Progress window (about 30 s, shown at 3.3× speed).

**Voice:** Step four. Click Calculate. The progress window lists every step: the load flows of all scenarios, the frequency scans of each network configuration, the resonance mode analysis, compliance, sensitivity, the stability screening and the filter design. On this 900 megawatt model it takes about half a minute.

### 3:25 · Summary (`s09_summary`)

**Screen:** Results: Summary and conclusions. Point at the four tiles in turn.

**Voice:** Step five, the results. The summary tells the story. The plant itself is quiet: its emission is 0.17 percent T H D against an allocation of 1.75 percent, a margin of 27.5 percent at the tightest order. But the combined distortion at the point of connection reaches 7.9 percent against a planning level of 3 percent. The cables amplify the background up to 5.45 times.

### 3:53 · Compliance per order (`s10_compliance`)

**Screen:** Tab PoC compliance (D7): requirement-set table, chart per order, per-order table.

**Voice:** The compliance tab first states the requirement set and the converter models used. The chart shows, per harmonic order, the emission limit, the plant emission, the planning level and the combined level. The table below names the scenario and the grid case behind every worst value.

### 4:10 · Frequency scans (`s11_scans`)

**Screen:** Tab Frequency scans (D5): impedance at the PoC, amplification over the locus.

**Voice:** The frequency scans show the impedance at the point of connection. The short-circuit equivalents have sharp, undamped peaks; the locus envelope is the compliance case. Below is the background amplification, k, over the locus, with and without the filter.

### 4:26 · Resonance root cause (`s12_resonances`)

**Screen:** Tab Resonances and root cause (D6): the 1,271 Hz mode.

**Voice:** Resonances and root cause. The resonance mode analysis names the equipment behind each peak. The dominant one, at 1271 hertz, is the 400 kilovolt grid connection cable against the grid inductance, damped mainly by the grid transformer.

### 4:42 · Harmonic stability screening (`s13_stability`)

**Screen:** Tab Harmonic stability (D10): lowest net damping, non-passive bands.

**Voice:** Harmonic stability, after brochure 928. No resonance has negative net damping, but the lowest damping is only 0.57 percent at 1225 hertz, close to the band where the generic turbine converter is not passive. With generic models this is a screening result. The manufacturer's admittances decide.

### 5:04 · Sensitivity (`s14_sensitivity`)

**Screen:** Tab Sensitivity (D9): converters as ideal current sources, −204 %.

**Voice:** The sensitivity tab ranks the model choices by impact. Treat the converters as ideal current sources, and the emission margin drops from plus 30 to minus 204 percent, because the converter admittance damps the resonances. That is why the scope asks for the manufacturer's Norton equivalent.

### 5:22 · Damped filter (`s15_filter`)

**Screen:** Tab Mitigation and filter (D11): margins with the filter, k 4.06, no new resonance.

**Voice:** Step six, mitigation. The study sizes a 45 megavar second-order damped high-pass filter at the 400 kilovolt busbar, tuned to the 9th harmonic. It clears every order from the 5th up, cuts the amplification to 4.06, and creates no new resonance. The 2nd to 4th orders still fail in partial energisation: they need the T S O's low-order loci before they need more equipment.

### 5:47 · Registers and report (`s16_report`)

**Screen:** Tab Registers and plans; scroll; hover Report (HTML), Compliance CSV, Results JSON.

**Voice:** Finally, the registers: requirements, data with its class, hold points, deliverables and acceptance criteria, so a reviewer sees what is shown and what is assumed. Export it all as an HTML report, a compliance CSV, or the full results in JSON.

### 6:06 · Try it yourself (`s17_outro`)

**Screen:** Slide 3 (outro): `harmonic_assessment_900mw_03_outro.png`, fade out.

**Voice:** That is a complete harmonic assessment of a 900 megawatt offshore wind farm in Electrisim. Generic data supports concept selection and a preliminary assessment. Final compliance needs the T S O's data and the manufacturer's models, and you can enter both. Try it at app dot electrisim dot com, and read the full analysis in the newsletter.
