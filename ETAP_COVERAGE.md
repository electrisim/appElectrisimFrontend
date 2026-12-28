# Electrisim compared with the ETAP product list

Compared on 23 December 2026 with the ETAP products listed on etap.com. The Caneco and SEE product lines (installation drawings, panels, wiring harnesses) are left out. "Covered": the main calculations work in Electrisim. It does not mean that every option exists. "Partly": some of the main calculations are missing.

## Network analysis

| ETAP | Status | In Electrisim | Missing |
|---|---|---|---|
| Load flow, voltage drop, load analyzer, panel schedules | Covered | Load Flow; Load Schedule with demand, coincidence and transformer use |  |
| Unbalanced load flow, time-domain load flow | Covered | Load Flow window: unbalanced, also for every hour of a day; Time Series Simulation |  |
| DC load flow, unified AC and DC load flow | Covered | DC buses, lines, loads and sources with VSCs in Load Flow |  |
| Short circuit (ANSI, IEC 60909, IEC 61363) | Covered | Short Circuit window | check of every device against a manufacturer library |
| Unbalanced and simultaneous faults, open conductors | Covered | Short Circuit window |  |
| DC short circuit (IEC 61660, IEEE 946) | Covered | DC Short Circuit |  |
| Motor starting | Covered | Motor Starting |  |
| Harmonics, unbalanced harmonics, flickermeter | Covered | Harmonic Analysis (OpenDSS), Harmonic Assessment, filter design, Flickermeter |  |
| Contingency, reliability, voltage stability, optimal power flow, unit commitment | Covered | their own windows |  |
| Optimal capacitor placement, transformer tap optimisation | Covered | Distribution Planning |  |
| Hosting capacity, techno-economic analysis, grid code compliance | Covered | Hosting Capacity, Investment Comparison, Grid Code windows |  |
| Sustainability analysis | Covered | Greenhouse Gas Emissions | live emission data |
| State estimation, non-technical losses | Covered | State Estimation; Energy Balance and Unbilled Energy | live measurements |

## Protection and safety

| ETAP | Status | In Electrisim | Missing |
|---|---|---|---|
| Star: overcurrent coordination, sequence of operation, automatic evaluation | Covered | Protection Coordination |  |
| StarZ: distance and line protection | Partly | Distance Protection, Transformer Differential Protection | relay models of the manufacturers, line differential |
| Zone selective interlocking, energy limiting curves, settings report | Partly | Protection Coordination | interlocking between breakers, let-through curves |
| Current transformer sizing and saturation | Covered | Current Transformer Sizing and Saturation |  |
| AC arc flash, labels | Covered | Arc Flash (IEEE 1584) with printed labels; arc energy method (DGUV) |  |
| High-voltage arc flash | Covered | Arc Flash window: open air | arcs between two phases |
| DC arc flash | Covered | DC Short Circuit |  |
| Electric shock protection, PE conductor sizing (IEC 60364) | Covered | Low-Voltage Circuits, Shock Protection | IT systems |
| Load shedding, load shedding validation | Covered | Load Shedding Table; Frequency after a Loss of Generation |  |
| Lightning risk assessment (IEC 62305) | Covered | Lightning Risk: loss of human life | loss of service, heritage and economic loss |
| Ground grid systems | Covered | Grounding Grid: IEEE 80 formulas and field calculation in two-layer soil | grids that are not rectangular |

## Dynamics

| ETAP | Status | In Electrisim | Missing |
|---|---|---|---|
| Transient stability, critical clearing time | Covered | Transient Stability (ANDES), Critical Fault Clearing Time |  |
| Generator start-up | Partly | Generator Set: Start and Load Steps | start of a large power station from cold |
| User-defined dynamic models, control system diagrams | No | scripts change static data only | block diagrams, AC and DC control circuits |
| Motor and dynamic parameter estimation | Covered | Scripts & Model Fitting |  |
| Transformer inrush | Covered | Transformer Inrush Current |  |
| Electromagnetic transients, co-simulation | Partly | grid-forming converter test; a general EMT study waits on unmerged branches | co-simulation |

## Cables and lines

| ETAP | Status | In Electrisim | Missing |
|---|---|---|---|
| Cable ampacity and thermal analysis, duct banks | Covered | Cable Current Rating (IEC 60287, Neher-McGrath); daily load and overload (IEC 60853) |  |
| Cable sizing by national tables (NEC, BS 7671, AS/NZS 3008, NF C15-100, IEC 60364-5-52, ICEA) | Partly | Cable and Line Sizing with your own cable list | the tables themselves (copyright) |
| Submarine cables | Covered | Offshore Wind Farm Design, Cable Current Rating |  |
| Cable pulling | Covered | Cable Pulling Tension |  |
| Line constants, ampacity, sag and tension | Covered | Lines & Cables Design |  |
| Electromagnetic fields of underground conductors | Covered | Magnetic and Electric Field of Lines and Cables, also overhead | screens and ducts |

## Batteries and renewables

| ETAP | Status | In Electrisim | Missing |
|---|---|---|---|
| Battery sizing, battery discharge | Covered | Battery Sizing and Discharge (IEEE 485) | cell library of the manufacturers |
| Battery storage, wind, solar | Covered | BESS Studies, wind turbine and PV elements |  |
| HVDC link | Partly | VSC, back-to-back and DC line elements | line-commutated converters in detail |
| Hydrogen electrolyser | No |  | dynamic model |

## Railway

| ETAP | Status | In Electrisim | Missing |
|---|---|---|---|
| Traction power, train performance, time schedule | Partly | DC Railway Supply: trains, substations, contact line | AC railways, gradients, several routes, vehicle library |

## Model, data and reports

| ETAP | Status | In Electrisim | Missing |
|---|---|---|---|
| Single-line diagram, geospatial diagram | Covered | editor and Map Editor |  |
| Feeder schematic views | Covered | Feeder Analysis: feeders drawn straight |  |
| Scenarios, revisions, project comparison | Covered | Network Variants, Scenario Comparison |  |
| Excel exchange | Covered | Element Data in Excel (Export, Import) | new elements from a spreadsheet |
| Import of other programs | Partly | CIM, PSS/E, MATPOWER, UCTE, OpenDSS, pandapower | ArcGIS, ArcFM, Revit, older ETAP or SKM files |
| Python scripting, plots | Covered | Script | public REST interface |
| AI assistant | Covered | AI Agent |  |
| Report and compliance documents | Covered | Study Report |  |
| Switching sequence, outage planning | Covered | Switching Sequence Check, Outage Planning | work orders and approvals |

## Operation in real time

| ETAP | Status | In Electrisim | Missing |
|---|---|---|---|
| SCADA, EMS, ADMS, power management, microgrid and plant controllers, trouble calls, storm assessment, operator training | No |  | needs hardware or a live connection on site; Electrisim is a planning program |

51 entries: covered 40, partly 8, no 3.
