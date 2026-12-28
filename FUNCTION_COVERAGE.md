# Electrisim compared with the PowerFactory function list

Compared on 23 December 2026 with the 39 modules listed on digsilent.de. "Covered": the main calculations of the module work in Electrisim. It does not mean that every option exists. "Partly": some of the main calculations are missing.

| # | Module | Status | In Electrisim | Missing |
|---|---|---|---|---|
| 1 | Load flow | Covered | AC balanced, unbalanced, probabilistic; tap and shunt control, Q limits, FACTS, VSC and DC; weather-dependent line ratings | primary control inside the load flow (the frequency study covers it over time) |
| 2 | Short circuit | Covered | IEC 60909, ANSI/IEEE C37, IEC 61363, operating point with infeed of the loads (as in G74), several faults at once, open conductors, DC to IEC 61660 and IEEE 946, OpenDSS |  |
| 3 | Sensitivities | Covered | dV/dP, dV/dQ, PTDF, LODF, factors after an outage (OTDF), tap steps, modal analysis |  |
| 4 | MV/LV feeders | Covered | voltage profile, feeders drawn straight, scaling to a measurement, coincidence, backbone |  |
| 5 | Equipment models | Partly | lines, cables, transformers, machines, converters, storage, FACTS | four-winding transformers, railway, detailed MMC, surge arresters |
| 6 | Network representation | Partly | three-phase, split-phase and single-phase (OpenDSS), DC | bays and substations as objects |
| 7 | Model management | Covered | network variants, expansion stages by date, comparison of variants, scenario comparison | merging projects of several people |
| 8 | Outage management | Covered | outage plan with N-1 check and time plan, recurring outages, remedial actions |  |
| 9 | Administration | No | user accounts only | access rights, LDAP, multi-user database |
| 10 | Diagrams | Covered | single-line diagram, map editor, colouring, navigator | overview diagrams, automatic substation drawings |
| 11 | Reports | Covered | printable study report with own texts and diagram pictures, tables, charts, CSV, dashboard | free layout of the report |
| 12 | Import of other formats | Partly | CIM (CGMES 2.4.15), PSS/E, MATPOWER, UCTE, OpenDSS, pandapower, element data from Excel | Sincal, Neplan, Integral, DGS, dynamic data (.dyr) |
| 13 | General software information | – | not a calculation function |  |
| 14 | Contingency analysis | Covered | N-1, N-2, own groups of any size, remedial actions, every hour of a day, redispatch, outage effects |  |
| 15 | Quasi-dynamic simulation | Partly | time series with profiles and batteries, own rules with a script | user-defined models |
| 16 | Network reduction | Covered | ward, extended ward, REI, loads; short-circuit strength as a table | dynamic equivalents |
| 17 | Protection | Partly | overcurrent coordination, fuses, distance zones, transformer differential, load shedding relays, current transformer saturation | relay data of the manufacturers |
| 18 | Arc flash | Covered | IEEE 1584-2018, Lee, arc energy method (DGUV 203-077), open air, DC; printed labels | EPRI method |
| 19 | Cable analysis | Covered | rating to IEC 60287 and Neher-McGrath, sizing by current, voltage and short circuit, own cable catalogue | tables of the national installation rules (copyright) |
| 20 | Harmonics and power quality | Covered | harmonic load flow, frequency scan, single-tuned, double-tuned and high-pass filters, K-factor, flickermeter, voltage sags, ripple control signal |  |
| 21 | Connection request | Covered | voltage change, flicker, harmonics, unbalance, commutation notches, ripple control, short circuit; limits of VDE-AR-N 4105 and 4110, BDEW 2008 and D-A-CH-CZ | the certificates and proofs these rules ask for |
| 22 | Transmission tools | Covered | P-V curves also after outages, Q-V curves, transfer capacity, loop flows and transit |  |
| 23 | Distribution tools | Covered | hosting capacity, open points, taps, phase balance, capacitors, batteries, regulators, backbone |  |
| 24 | Economic tools | Covered | investment comparison, best year to build, energy yield |  |
| 25 | Probabilistic analysis | Covered | Monte Carlo and quasi-Monte Carlo, correlations, measured series, probabilistic dispatch |  |
| 26 | Reliability | Covered | SAIFI, SAIDI, energy not supplied, second failures, breaker failure, switching plan, remote switches, reclosers, generation adequacy |  |
| 27 | Optimal power flow | Covered | AC and DC OPF, N-1 secure redispatch, reactive power optimisation in real steps, probabilistic dispatch |  |
| 28 | Unit commitment | Covered | start costs, ramps, reserve, batteries, storage lakes, line ratings, N-1 |  |
| 29 | State estimation | Covered | least squares, bad-data removal, unbalanced networks up to 150 buses |  |
| 30 | Stability (RMS) | Partly | ANDES: faults, controllers, ride-through; critical clearing time of every line; frequency after a loss of generation | user-defined models, FMI |
| 31 | EMT | Partly | grid-forming converter test; a general EMT study waits on the unmerged branches claude/emt-transients (backend) and claude/atp-emtp-simulation-67053f (frontend) | frequency-dependent lines, switching studies |
| 32 | Motor starting | Covered | steady-state and dynamic, five starting methods |  |
| 33 | Small-signal stability | Covered | eigenvalues, participation, converter impedance criteria |  |
| 34 | Parameter identification | Covered | any element parameter from measurements, controller constants from a step response, induction motors | parameters of full dynamic models |
| 35 | Scripting | Covered | scripts in the application (safe subset of Python) with access to all network studies; Python export of the model | other languages, access to files and other programs |
| 36 | AI approximation of load flow | Covered | neural network trained on this network, tested on unseen cases, worst cases calculated again |  |
| 37 | Interfaces (OPC, PMU, FMI) | No |  | needs a program on the user's network |
| 38 | Additional converters | Covered | CIM (CGMES 2.4.15), PSS/E, MATPOWER and UCTE export |  |
| 39 | Encryption of scripts | No | scripts are stored readable in the diagram file |  |

Covered 28, partly 7, no 3, not a calculation function 1.
