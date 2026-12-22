# Video script: 14 verification templates, Electrisim vs published benchmarks (tutorial)

Cover video for the LinkedIn newsletter ([`clipchamp/verification_templates_linkedin_newsletter.html`](clipchamp/verification_templates_linkedin_newsletter.html)) and the YouTube channel.

| | |
|---|---|
| Video | `clipchamp/verification_templates_tutorial.mp4` (7:54, 1920 × 1080, 30 fps, H.264/AAC; not committed) |
| Subtitles | [`VERIFICATION_TEMPLATES_SUBTITLES.srt`](VERIFICATION_TEMPLATES_SUBTITLES.srt) |
| Slides | [`clipchamp/verification_templates_intro.html`](clipchamp/verification_templates_intro.html) → `_export_verification_templates_slides.mjs` → `verification_templates_0[1-9]_*.png`, `verification_templates_1[0-4]_*.png` |
| Voice | English, male: the open-source neural voice of the earlier tutorial cuts (Kokoro, voice *am_michael*, Apache 2.0, no credit needed). The spoken text alone is in [`VERIFICATION_TEMPLATES_CLIPCHAMP.txt`](VERIFICATION_TEMPLATES_CLIPCHAMP.txt) for a Clipchamp re-voice |
| Screen | The Electrisim editor in Chromium at 1920 × 1080, recorded from two runs (WSCC 9-bus with pandapower, CIGRE North American LV with OpenDSS); the result cards use the newsletter screenshots |

Every number spoken comes from the newsletter and the template result pages: WSCC 9-bus identical (71.6 MW / 27.0 Mvar slack, 6.7 / −10.9 Mvar), IEEE 14 within 0.001 pu and 0.02°, IEEE 39 within 5×10⁻⁸ pu of MATPOWER (slack 677.9 MW / 221.6 Mvar), IEEE 118 identical to PYPOWER and up to 0.017 pu from the printed 1960s solution (bus 30), CIGRE MV 0.032 % / 0.01°, CIGRE HV equal at printed precision, CIGRE LV 0.14 % (C17/C18 labels swapped), North American MV 0.06 % / 0.08 % / 0.03°, North American LV 0.033 % and 0.1 %, IEC TR 60909-4 below 0.0003 %, harmonic resonance h = 8.46 / 6.24 % / THD 7.63 % within 0.004 %, IDMT trip times 0.2340–1.2499 s to the fourth decimal, TB 671 collapse power 1.866 pu.

## YouTube chapters

```
0:00 Intro
0:22 What we will cover
0:52 Find the templates
1:20 Run the load flow
1:41 WSCC 9-bus: identical
2:03 IEEE 14 and 39-bus
2:35 IEEE 118-bus
3:03 CIGRE MV
3:30 CIGRE HV and LV
3:56 North American MV, unbalanced
4:30 North American LV, split-phase
5:07 IEC TR 60909-4 short circuit
5:30 Harmonic resonance
5:57 IDMT protection
6:17 Weak grid, CIGRE TB 671
6:41 What the benchmarks caught
7:25 Try it yourself
```

## YouTube title (suggested)

```
Don't trust your power system software. Check it: 14 benchmarks (IEEE, CIGRE, IEC) - tutorial
```

## YouTube description (suggested)

```
Electrisim now ships fourteen verification templates: benchmark networks with published or independently calculated results, built in Electrisim, with the reference numbers printed next to ours. We open the gallery, run the WSCC 9-bus load flow live, and go through the IEEE 14, 39 and 118-bus systems, the CIGRE TB 575 European and North American grids (including an unbalanced 60 Hz feeder with single-phase laterals and a 120/240 V split-phase service on the OpenDSS engine), the IEC TR 60909-4 short-circuit example, a harmonic resonance, IDMT protection and the CIGRE TB 671 weak grid example. And the six bugs the benchmarks caught in our own code.

Try it: https://app.electrisim.com/?utm_source=youtube&utm_medium=video&utm_campaign=verification-templates
Create New Diagram → Validation. The WSCC 9-bus, harmonic, protection and weak grid templates run on the free plan.

Read the full write-up in the LinkedIn newsletter: <newsletter link>

Chapters:
0:00 Intro
0:22 What we will cover
0:52 Find the templates
1:20 Run the load flow
1:41 WSCC 9-bus: identical
2:03 IEEE 14 and 39-bus
2:35 IEEE 118-bus
3:03 CIGRE MV
3:30 CIGRE HV and LV
3:56 North American MV, unbalanced
4:30 North American LV, split-phase
5:07 IEC TR 60909-4 short circuit
5:30 Harmonic resonance
5:57 IDMT protection
6:17 Weak grid, CIGRE TB 671
6:41 What the benchmarks caught
7:25 Try it yourself
```

## Pronunciation notes (for a re-voice)

- “CIGRE” is read “see-gray” (written Cigré in the Clipchamp text; Kokoro reads “Cigré” correctly too, but “CIGRE” in capitals as “sigger”).
- WSCC, IEC, THD, IDMT and DSS are spelled out: W S C C, I E C, T H D, I D M T, open D S S. “IEEE” is read “I triple E”.
- “Dyn11” is read “D Y N eleven”, “U1N” “U one N”, “TR 60909-4” “technical report sixty nine oh nine, part four”, “TB 575” “five seven five”, “TB 671” “six seven one”.
- Numbers are read in full (“zero point zero three two percent”, “five times ten to the minus eight per unit”).
- Fouad, MATPOWER, PYPOWER and PowerFactory are read as words.

## Shot list

### 0:00 · Intro (`s01_title`)

**Screen:** Slide 1 (title): `verification_templates_01_title.png`

**Voice:** Every power system tool says its results are right. Very few let you check. In this tutorial, I will show you fourteen verification templates in Electrisim. Each one rebuilds a published benchmark, runs it in your browser, and prints the reference result right next to ours. If something disagrees, you will see it.

### 0:22 · What we will cover (`s02_agenda`)

**Screen:** Slide 2 (agenda): `verification_templates_02_agenda.png`

**Voice:** Here is the plan. First, where to find the templates, and a live run of the W S C C nine bus system. Then the I triple E fourteen, thirty-nine and one hundred eighteen bus systems. Then the Cigré benchmark grids, including the North American feeders with single-phase and split-phase sections. Then short circuit, harmonics, protection and a weak grid. And finally, the bugs these benchmarks caught in our own code.

### 0:52 · Find the templates (`s03_gallery`)

**Screen:** Screen recording. Start screen → Create New Diagram → template gallery → Validation category. The cursor passes over IEEE 39, IEEE 118, CIGRE MV, CIGRE HV, CIGRE LV and CIGRE North American HV, then selects WSCC 9-bus vs Anderson & Fouad (the details panel shows 9 buses, 230/18/16.5/13.8 kV) → Create.

**Voice:** Open app dot electrisim dot com and click Create New Diagram. In the template gallery, choose the Validation category. You get the fourteen benchmarks, next to our earlier comparison with PowerFactory. Each card shows the size of the network and its voltage levels. Let us start with a classic: the W S C C nine bus system from Anderson and Fouad. Select it, and click Create.

### 1:20 · Run the load flow (`s04_run`)

**Screen:** Screen recording. The WSCC 9-bus diagram with the comparison panel on its page. Simulate → Load Flow → Pandapower tab (60 Hz, Newton-Raphson, as saved in the file) → Calculate. Result boxes fill in and the Network Health Dashboard opens (score 97, 319.64 MW generation, no violations).

**Voice:** The diagram opens with the comparison panel already on the page. Click Simulate, then Load Flow. The settings are stored in the file: sixty hertz, Newton Raphson. Click Calculate. A moment later, every bus shows its voltage and angle, and the network health dashboard sums up the run.

### 1:41 · WSCC 9-bus: identical (`s05_wscc`)

**Screen:** Slide 3 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_03_wscc.png`

**Voice:** And the result is identical to the book, at its printed precision. All nine bus voltages and angles match. The slack generator gives seventy-one point six megawatts and twenty-seven megavars, and the other two machines six point seven and minus ten point nine megavars. Not close. Identical.

### 2:03 · IEEE 14 and 39-bus (`s06_ieee14_39`)

**Screen:** Slide 4 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_04_ieee14_39.png`

**Voice:** The I triple E fourteen bus system agrees within one thousandth of a per unit and two hundredths of a degree, which is the rounding of the published file itself. For the thirty-nine bus New England system, we compared against MATPOWER. The largest voltage difference is five times ten to the minus eight per unit, and the slack machine delivers six hundred seventy-seven point nine megawatts and two hundred twenty-one point six megavars in both tools.

### 2:35 · IEEE 118-bus (`s07_ieee118`)

**Screen:** Slide 5 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_05_ieee118.png`

**Voice:** The one hundred eighteen bus system adds scale: fifty-four generators and one hundred eighty-six branches. Electrisim and PYPOWER land on the same solution. The original I triple E file from the nineteen sixties is a different story: its printed solution is up to seventeen thousandths of a per unit away from its own data, at bus thirty. The template shows both comparisons, side by side.

### 3:03 · CIGRE MV (`s08_cigre_mv`)

**Screen:** Slide 6 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_06_cigre_mv.png`

**Voice:** Next, the Cigré benchmark grids from Technical Brochure five seven five. The European medium voltage network matches the brochure within zero point zero three two percent, and one hundredth of a degree. The catch: the reference uses constant impedance loads. With constant power loads, the voltages come out about one percent lower. That is the model, not the solver.

### 3:30 · CIGRE HV and LV (`s09_cigre_hv_lv`)

**Screen:** Slide 7 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_07_cigre_hv_lv.png`

**Voice:** The high voltage grid reproduces Table nine point two at its printed precision. In the low voltage grid, all forty buses agree within zero point one four percent. Two buses, C seventeen and C eighteen, were first zero point four percent off. Not the solver: the brochure swaps their two labels. Even a benchmark needs checking.

### 3:56 · North American MV, unbalanced (`s10_cigre_na_mv`)

**Screen:** Slide 8 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_08_cigre_na_mv.png`

**Voice:** Half of the brochure is North American, and it is the harder half: sixty hertz, and unbalanced feeders. These run on Electrisim's open D S S engine, phase by phase. The medium voltage feeder has sixty-six single-phase line sections and one hundred thirteen single-phase loads. All forty-five line to line voltages agree within zero point zero six percent, the laterals within zero point zero eight percent, and every angle within three hundredths of a degree.

### 4:30 · North American LV, split-phase (`s11_cigre_na_lv`)

**Screen:** Screen recording. CIGRE North American LV split-phase feeder (opened from Validation). Zoom to the pole transformer. Simulate → Load Flow → OpenDSS tab → 60 Hz → Load model Admittance → Calculate. Close the dashboard, zoom to Bus R1 and double-click its result box: U1N/U2N [kV] 0.1188 / 0.1200 and the leg angles appear under U [kV] 0.239.

**Voice:** The low voltage feeder serves homes at one hundred twenty and two hundred forty volts, through the new center-tapped transformer. Open it, choose Simulate, Load Flow, and switch to the open D S S tab. Pick sixty hertz and the admittance load model, as in the brochure, and calculate. Each result box lists both legs of the service: U one N, U two N, and the voltage between them. All fourteen voltages agree within zero point zero three three percent, and all fourteen currents within zero point one percent.

### 5:07 · IEC TR 60909-4 short circuit (`s12_iec60909`)

**Screen:** Slide 9 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_09_iec60909.png`

**Voice:** For short circuit, the hardest test is the example network of the standard itself: I E C technical report sixty nine oh nine, part four. It uses almost every correction factor in the standard. Sixteen published currents at eight fault locations, and the largest deviation is below three ten-thousandths of a percent.

### 5:30 · Harmonic resonance (`s13_harmonics`)

**Screen:** Slide 10 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_10_harmonics.png`

**Voice:** There is no open harmonic benchmark with downloadable results. So physics is the benchmark. A capacitor bank next to a six-pulse drive resonates at order eight point four six. The seventh harmonic reaches six point two four percent, and the T H D seven point six three percent, all within zero point zero zero four percent of the hand calculation.

### 5:57 · IDMT protection (`s14_protection`)

**Screen:** Slide 11 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_11_protection.png`

**Voice:** The protection case chains two calculations: the fault current at each busbar, and the trip time of each relay. Three I D M T relays, six trip times from zero point two three four zero to one point two four nine nine seconds, equal to the fourth decimal.

### 6:17 · Weak grid, CIGRE TB 671 (`s15_weak_grid`)

**Screen:** Slide 12 (result card, newsletter screenshot with the key numbers, slow zoom): `verification_templates_12_weak_grid.png`

**Voice:** And the weak grid example of Cigré Technical Brochure six seven one: short circuit ratio three, X over R five. The load flow lands on all four voltages of the table, and the study finds the same short circuit ratio, the same sensitivities, and the same collapse power, one point eight six six per unit.

### 6:41 · What the benchmarks caught (`s16_caught`)

**Screen:** Slide 13 (caught): `verification_templates_13_caught.png`

**Voice:** Now the part most vendors leave out. Our first runs were not all perfect. Tracing the differences found six real issues. Imported three-winding transformers lost their taps. A unit transformer could only be given as a number, not by name. The transformer correction factor was applied twice, and so was the vector group phase shift on import. The open D S S engine built D Y N eleven transformers sixty degrees off, and single-phase transformers ignored the resistive part of their impedance. All six are fixed, for every user. A verification is not a marketing badge. It is a test that can fail.

### 7:25 · Try it yourself (`s17_outro`)

**Screen:** Slide 14 (outro): `verification_templates_14_outro.png`

**Voice:** Try it yourself. Open app dot electrisim dot com, click Create New Diagram, then Validation. The W S C C, harmonic, protection and weak grid templates run on the free plan. Change a load, run it again, and see where your intuition was wrong. The full write-up is in the LinkedIn newsletter, linked below. And tell me in the comments which benchmark you want next. Thanks for watching.

## Rebuild

1. Slides: run `node _export_verification_templates_slides.mjs` in `clipchamp/` (puppeteer-core and Chrome, as for the other tutorials).
2. Voice: one WAV per sentence from the Clipchamp text (or Kokoro: `kokoro-onnx` with `kokoro-v1.0.onnx`, voice `am_michael`, speed 1.0, en-us), 0.5 s before each scene, 0.35 s between sentences and 0.7 s after the last one.
3. Screen recordings: Playwright with a CDP screencast at 1920 × 1080 and a drawn cursor; each recorded sentence is re-timed to its voice slot (0.75× to 2.2×; the waits for the load flow are the fast parts).
4. Cut: 0.4 s cross-fades between scenes, slow 3–5 % zoom on slides and cards, loudness −16 LUFS.
