"""CIGRE North American LV distribution benchmark, residential split-phase feeder (TB 575).

CIGRE Task Force C6.04.02, Technical Brochure 575 "Benchmark Systems for Network Integration of
Renewable and Distributed Energy Resources" (2014), Section 7.1: topology Table 7.3, conductor
impedances Tables 7.6 and 7.8 (Kron-reduced), transformer Table 7.15, loads Table 7.17;
power flow results Table 9.8.

Electrisim runs this network with its OpenDSS engine (Simulate -> Load Flow -> OpenDSS, 60 Hz,
load model Admittance). pandapower has no single-phase elements, so this script holds the buses
and the 12.47 kV source only; the single-phase elements are listed in TRAFOS_1PH, LINES_1PH and
LOADS_1PH and are part of the Electrisim template.

Conventions that reproduce Table 9.8:
- The 12.47 kV bus is held at its nominal voltage (stiff source).
- The 50 kVA pole transformer (7.2 kV / 120-240 V) is an Electrisim center-tapped Transformer 1ph
  (OpenDSS 3-winding model, grounded center tap). The secondary buses are split-phase: vn_kv is
  the full 0.24 kV, nodes 1 and 2 are legs A1 and A2, and the Line 1ph sections become two-leg
  lines with the self (Zs) and mutual (Zm) impedance of the Kron-reduced matrices.
- Ztr = 0.0144 + j0.0249 ohm referred to 240 V is the full-winding impedance (vk, vkr). The A1-N
  half winding sees Ztr/2 at 120 V, i.e. twice the full-winding per-unit impedance (vk_half).
- All 120 V loads are on leg A1 and leg A2 carries no load in the published solution, so each
  line section carries its current out on A1 and back on the neutral (drop = Zs * I).
- Each load is a constant impedance rated at 240 V (Table 7.17 kVA) connected A1-N, so it
  draws a quarter of its rating at 120 V: the branch currents of Table 9.8 show this. The loads
  are entered as that same impedance at 0.12 kV (a quarter of the Table 7.17 kVA).
- Table 9.8 lists nodes R11/R12 and R13/R14 the other way round from Tables 7.3/7.17; this
  script follows Tables 7.3/7.17.
"""
import math
import pandapower as pp

net = pp.create_empty_network(name="CIGRE North American LV benchmark, residential split-phase feeder (TB 575)", f_hz=60.0)
b0 = pp.create_bus(net, 12.47, name="Bus 0", geodata=(0, 0))
pp.create_ext_grid(net, b0, vm_pu=1.0, va_degree=0.0, s_sc_max_mva=1e6, rx_max=0.1, name="MV network 12.47 kV")
NODES = [f"R{i}" for i in range(1, 15)]
for i, n in enumerate(NODES):
    pp.create_bus(net, 0.24, name=f"Bus {n}", geodata=(i, -2))

# Kron-reduced self (Zs) and mutual (Zm) impedance of the split-phase conductors [ohm/km] (Tables 7.6, 7.8)
ZS = {"OH2": (0.371, 0.191), "OH3": (1.487, 0.588), "UG3": (0.587, 0.248), "UG4": (1.486, 0.589)}
ZM = {"OH2": (0.162, 0.109), "OH3": (0.395, 0.493), "UG3": (0.244, 0.163), "UG4": (0.394, 0.493)}
TOPO = [("R1", "R2", "OH2", 25), ("R2", "R3", "UG3", 25), ("R3", "R4", "UG3", 25), ("R1", "R5", "OH3", 25),
        ("R1", "R6", "OH3", 25), ("R1", "R7", "OH3", 50), ("R2", "R8", "OH3", 25), ("R2", "R9", "OH3", 25),
        ("R2", "R10", "OH3", 50), ("R3", "R11", "UG4", 17), ("R3", "R12", "UG4", 25), ("R4", "R13", "UG4", 17),
        ("R4", "R14", "UG4", 25)]
LOAD = {"R5": (6.6, .90), "R6": (4.6, .90), "R7": (6.6, .90), "R8": (4.0, .95), "R9": (2.6, .95), "R10": (4.6, .95),
        "R11": (3.3, .95), "R12": (4.6, .90), "R13": (6.6, .90), "R14": (5.3, .90)}

# Center-tapped transformer: Ztr = 0.0144 + j0.0249 ohm referred to 240 V (full winding); the
# A1-N half winding sees Ztr/2 at 120 V, which is twice the full-winding per-unit impedance.
_zb = 0.24 ** 2 / 0.050
_r, _x = 0.0144 / _zb * 100, 0.0249 / _zb * 100
TRAFOS_1PH = [dict(name="Pole transformer R0-R1", hv="Bus 0", lv="Bus R1", phase=1, sn_kva=50, vn_hv_kv=7.2,
                   vn_lv_kv=0.24, center_tap=True, vkr_percent=round(_r, 4), vk_percent=round(math.hypot(_r, _x), 4),
                   vkr_half_percent=round(2 * _r, 4), vk_half_percent=round(2 * math.hypot(_r, _x), 4))]
LINES_1PH = [dict(name=f"Line {f}-{t}", bus_from=f"Bus {f}", bus_to=f"Bus {t}", phase=1, length_km=l / 1000,
                  r_ohm_per_km=ZS[c][0], x_ohm_per_km=ZS[c][1], rm_ohm_per_km=ZM[c][0], xm_ohm_per_km=ZM[c][1],
                  c_nf_per_km=0, conductor=c) for f, t, c, l in TOPO]
# Loads on leg A1 (phase 1, wye = A1-N). A constant impedance rated S at 240 V draws S/4 at 120 V:
# entered at 0.12 kV with a quarter of the kVA.
LOADS_1PH = [dict(name=f"Load {n}", bus=f"Bus {n}", phase=1, kv=0.12, p_kw=round(s * pf / 4, 4),
                  q_kvar=round(s * math.sqrt(1 - pf * pf) / 4, 4)) for n, (s, pf) in LOAD.items()]
