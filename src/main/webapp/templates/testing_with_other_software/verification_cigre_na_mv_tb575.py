"""CIGRE North American MV distribution network benchmark (12.47 kV, 60 Hz), Electrisim verification template.

Data from CIGRE Technical Brochure 575 (TF C6.04.02, 2014), Section 6.1: three-phase lines (Table 6.3),
single-phase lines (Table 6.4), transformers (Table 6.5), HV equivalent (Table 6.6), loads (Tables 6.7, 6.8),
tap settings (Table 9.5). Reference result: Tables 9.3 (three-phase sections) and 9.4 (single-phase sections).

The network is unbalanced: every load is single-phase (line-to-neutral, 7.2 kV) and six single-phase
laterals hang on phases A, B or C. It is solved with the OpenDSS load flow of Electrisim. This script holds
the three-phase part as a pandapower network (buses, lines with zero-sequence data, transformers, source);
the single-phase lines and loads are listed in LINES_1PH and LOADS_1PH and are drawn as Electrisim
Line 1ph and Load 1ph elements in the template.

Conventions that reproduce Tables 9.3 and 9.4:
- Base case: switches S1 (14-8), S2 (6-7) and S3 (11-4) open.
- Loads are constant impedance (OpenDSS load model "Admittance" in the Load Flow dialog).
- Transformer taps (Table 9.5) are in the rated voltages: feeder 1 115 kV -2.5 % / 12.47 kV +9.375 %,
  feeder 2 115 kV / 12.47 kV +5 %. The impedance stays at its ohmic value on the 12.47 kV side
  (0.010 + j1.24 ohm, 0.013 + j1.55 ohm) whatever the tap, so vk is given on the tapped voltage.
- The 12.47 kV side leads the 115 kV side by 30 degrees in the published results (Dyn11 in IEC notation).
- Bus 0 is held at 115 kV, 0 degrees, as printed in Table 9.3 (a very strong source).
- Lines are modelled by their positive- and zero-sequence data (transposed lines).
- Table 9.4 numbers the nodes of each single-phase lateral differently from Table 6.4; the tree is the same.
  This script follows Table 6.4.
"""
import math
import pandapower as pp

W = 2 * math.pi * 60
net = pp.create_empty_network(name="CIGRE North American MV distribution benchmark (TB 575)", f_hz=60.0)

XY = {0: (34, 6), 1: (0, 3), 2: (6, 3), 3: (16, 3), 4: (22, 3), 5: (28, 3), 6: (36, 3),
      8: (16, -14), 7: (10, -14), 9: (22, -14), 10: (28, -14), 11: (34, -14),
      12: (46, 3), 13: (54, 3), 14: (70, 3)}
b = {0: pp.create_bus(net, 115.0, name="Bus 0", geodata=XY[0])}
for n in range(1, 15):
    b[n] = pp.create_bus(net, 12.47, name=f"Bus {n}", geodata=XY[n])

pp.create_ext_grid(net, b[0], vm_pu=1.0, va_degree=0.0, name="HV source 115 kV",
                   s_sc_max_mva=1e6, s_sc_min_mva=1e6, rx_max=0.1, rx_min=0.1)

def trafo(lv, sn, kv_hv, kv_lv, r_ohm, x_ohm, name):
    zb = kv_lv ** 2 / sn
    pp.create_transformer_from_parameters(
        net, b[0], b[lv], sn_mva=sn, vn_hv_kv=kv_hv, vn_lv_kv=kv_lv,
        vk_percent=math.hypot(r_ohm, x_ohm) / zb * 100, vkr_percent=r_ohm / zb * 100,
        pfe_kw=0.0, i0_percent=0.0, shift_degree=330.0, vector_group="Dyn11", name=name)
trafo(1, 15.0, 115 * 0.975, 12.47 * 1.09375, 0.010, 1.24, "T 0-1")
trafo(12, 12.0, 115.0, 12.47 * 1.05, 0.013, 1.55, "T 0-12")

R1, X1, B1, R0, X0, B0 = 0.282, 0.703, 3.193, 0.466, 1.243, 1.826   # ohm/km, uS/km
for f, t, l in [(1, 2, 1.20), (2, 3, 1.00), (3, 4, 0.61), (4, 5, 0.56), (5, 6, 1.54), (7, 8, 1.67), (8, 9, 0.32),
                (9, 10, 0.77), (10, 11, 0.33), (3, 8, 1.30), (12, 13, 4.89), (13, 14, 2.99)]:
    pp.create_line_from_parameters(net, b[f], b[t], length_km=l, r_ohm_per_km=R1, x_ohm_per_km=X1,
                                   c_nf_per_km=B1 / W * 1e3, r0_ohm_per_km=R0, x0_ohm_per_km=X0,
                                   c0_nf_per_km=B0 / W * 1e3, max_i_ka=0.53, name=f"Line {f}-{t}")

# Single-phase laterals (Table 6.4): node 1 is the MV bus itself; nodes 2-12 are 7.2 kV single-phase buses.
SUBNETS = [(2, 1), (5, 2), (6, 3), (13, 1), (13, 2), (14, 3)]          # (MV bus, phase 1=A 2=B 3=C)
SUB_XY = {2: (0, -2), 3: (-3, -4), 4: (-3, -6), 5: (0, -4), 6: (0, -6), 9: (3, -4), 8: (2, -6),
          7: (2, -8), 10: (4, -6), 11: (4, -8), 12: (5, -5)}
SUB_DX = {(13, 1): -4, (13, 2): 4}
SUB_LINES = [(1, 2), (2, 3), (3, 4), (2, 5), (5, 6), (2, 9), (9, 8), (8, 7), (9, 10), (10, 11), (9, 12)]
SUB_LOADS = {1: (15, .90), 2: (15, .95), 3: (15, .90), 4: (15, .90), 5: (10, .95), 6: (50, .95), 7: (50, .95),
             8: (10, .95), 9: (50, .95), 10: (15, .90), 11: (10, .95), 12: (10, .95)}
PH = "ABC"
LINES_1PH, LOADS_1PH = [], []
for mv, ph in SUBNETS:
    tag = f"{mv}{PH[ph - 1]}"
    x0, y0 = XY[mv][0] + SUB_DX.get((mv, ph), 0), XY[mv][1]
    name = {1: f"Bus {mv}"}
    for nd, (dx, dy) in SUB_XY.items():
        name[nd] = f"Bus {tag}-{nd}"
        pp.create_bus(net, 7.2, name=name[nd], geodata=(x0 + dx * 1.0, y0 + dy * 1.4))
    for f, t in SUB_LINES:
        LINES_1PH.append(dict(name=f"Line {tag} {f}-{t}", bus_from=name[f], bus_to=name[t], phase=ph,
                              length_km=0.25, r_ohm_per_km=1.144, x_ohm_per_km=0.884,
                              c_nf_per_km=round(2.374 / W * 1e3, 4)))
    for nd, (kva, pf) in SUB_LOADS.items():
        LOADS_1PH.append(dict(name=f"Load {tag}-{nd}", bus=name[nd], phase=ph, kv=7.2,
                              p_kw=round(kva * pf, 3), q_kvar=round(kva * math.sqrt(1 - pf * pf), 3)))

# Loads of the three-phase sections (Table 6.7), per phase: residential + commercial/industrial, line-to-neutral.
LOAD3 = {1: ((5010, 3070), (4910, 2570), (3860, 3520), .93, .87), 2: ((100, 200), (50, 300), (200, 300), .95, .85),
         3: ((0, 80), (200, 80), (50, 80), .90, .80), 4: ((200, 0), (100, 0), (100, 0), .90, 1),
         5: ((200, 50), (0, 200), (0, 50), .95, .85), 6: ((50, 0), (100, 0), (0, 0), .95, 1),
         7: ((0, 100), (100, 100), (0, 100), .95, .95), 8: ((100, 0), (150, 0), (0, 200), .90, .90),
         9: ((100, 0), (150, 0), (100, 0), .95, 1), 10: ((150, 0), (100, 0), (250, 0), .90, 1),
         11: ((50, 150), (50, 150), (0, 150), .95, .85), 12: ((1060, 1260), (1060, 1260), (1060, 1260), .90, .87),
         13: ((0, 225), (0, 225), (0, 225), .95, .85), 14: ((0, 90), (0, 90), (0, 90), .90, .90)}
for n, (a, bb, c, pf_r, pf_c) in LOAD3.items():
    for ph, (res, com) in enumerate((a, bb, c), 1):
        p = res * pf_r + com * pf_c
        q = res * math.sqrt(1 - pf_r ** 2) + com * math.sqrt(1 - pf_c ** 2)
        if p > 0:
            LOADS_1PH.append(dict(name=f"Load {n}{PH[ph - 1]}", bus=f"Bus {n}", phase=ph, kv=7.2,
                                  p_kw=round(p, 3), q_kvar=round(q, 3)))
