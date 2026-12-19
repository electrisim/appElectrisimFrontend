"""CIGRE European LV distribution network benchmark, Electrisim verification template.

Data from CIGRE Technical Brochure 575 (TF C6.04.02, 2014), Section 7.2: line installation data
(Tables 7.20-7.22), phase impedance matrices after Kron reduction (Tables 7.23-7.24),
MV/LV transformers (Table 7.28) and loads (Table 7.30). The MV bus is the reference (20 kV, 0 deg),
as in Table 9.9.
Lines: positive-sequence impedance from the Kron-reduced phase matrices, Z1 = mean(Zii) - mean(Zij);
capacitance neglected as in the brochure. Transformers: impedance on the 0.4 kV side,
Dyn1 (the LV side leads by 30 deg).
Reference result: Table 9.9, power flow of the European LV distribution network benchmark
(a three-phase, four-wire calculation; this model is balanced, so it is compared with the mean of the
three line-to-line voltages). Loads are constant impedance (rated at 1 pu), which reproduces Table 9.9
best, as for the CIGRE MV benchmark.
Note: the branch names in Table 9.9 (C16-C17, C15-C18) show that the result labels of buses C17 and C18
are swapped compared with the line table (C15-C17, C16-C18); this script follows the line table.
"""
import math
import pandapower as pp

# Kron-reduced phase impedance matrices [ohm/km]: (diagonal A, B, C), (off-diagonal AB, BC, CA)
KRON = {
    "UG1": ((0.287+0.167j, 0.279+0.203j, 0.287+0.167j), (0.121+0.110j, 0.121+0.110j, 0.125+0.070j)),
    "UG2": ((0.455+0.204j, 0.444+0.238j, 0.455+0.204j), (0.185+0.146j, 0.185+0.146j, 0.190+0.107j)),
    "UG3": ((1.152+0.458j, 1.134+0.477j, 1.152+0.458j), (0.321+0.390j, 0.321+0.390j, 0.330+0.359j)),
    "OH1": ((0.616+0.588j, 0.628+0.566j, 0.650+0.527j), (0.131+0.306j, 0.147+0.276j, 0.141+0.245j)),
    "OH2": ((1.457+0.728j, 1.469+0.720j, 1.490+0.704j), (0.143+0.417j, 0.159+0.405j, 0.152+0.367j)),
    "OH3": ((2.137+0.776j, 2.146+0.771j, 2.163+0.762j), (0.125+0.453j, 0.138+0.447j, 0.133+0.406j)),
}
Z1 = {k: sum(d) / 3 - sum(o) / 3 for k, (d, o) in KRON.items()}
IMAX = {"UG1": 0.40, "UG2": 0.29, "UG3": 0.15, "OH1": 0.23, "OH2": 0.12, "OH3": 0.09}

LINES = {
    "R": [("R1", "R2", "UG1", 35), ("R2", "R3", "UG1", 35), ("R3", "R4", "UG1", 35), ("R4", "R5", "UG1", 35),
          ("R5", "R6", "UG1", 35), ("R6", "R7", "UG1", 35), ("R7", "R8", "UG1", 35), ("R8", "R9", "UG1", 35),
          ("R9", "R10", "UG1", 35), ("R3", "R11", "UG3", 30), ("R4", "R12", "UG3", 35), ("R12", "R13", "UG3", 35),
          ("R13", "R14", "UG3", 35), ("R14", "R15", "UG3", 30), ("R6", "R16", "UG3", 30), ("R9", "R17", "UG3", 30),
          ("R10", "R18", "UG3", 30)],
    "I": [("I1", "I2", "UG2", 200)],
    "C": [("C1", "C2", "OH1", 30), ("C2", "C3", "OH1", 30), ("C3", "C4", "OH1", 30), ("C4", "C5", "OH1", 30),
          ("C5", "C6", "OH1", 30), ("C6", "C7", "OH1", 30), ("C7", "C8", "OH1", 30), ("C8", "C9", "OH1", 30),
          ("C3", "C10", "OH2", 30), ("C10", "C11", "OH2", 30), ("C11", "C12", "OH3", 30), ("C11", "C13", "OH3", 30),
          ("C10", "C14", "OH3", 30), ("C5", "C15", "OH2", 30), ("C15", "C16", "OH2", 30), ("C15", "C17", "OH3", 30),
          ("C16", "C18", "OH3", 30), ("C8", "C19", "OH3", 30), ("C9", "C20", "OH3", 30)],
}
# Transformers (Table 7.28): impedance in ohm on the 0.4 kV side, rating in kVA
TRAFOS = [("R", 0.0032 + 0.0128j, 500), ("I", 0.0107 + 0.0427j, 150), ("C", 0.0053 + 0.0213j, 300)]
LOADS = {"R1": (200, 0.95), "R11": (15, 0.95), "R15": (52, 0.95), "R16": (55, 0.95), "R17": (35, 0.95),
         "R18": (47, 0.95), "I2": (100, 0.85), "C1": (120, 0.90), "C12": (20, 0.90), "C13": (20, 0.90),
         "C14": (25, 0.90), "C17": (25, 0.90), "C18": (8, 0.90), "C19": (16, 0.90), "C20": (8, 0.90)}

net = pp.create_empty_network(name="CIGRE LV distribution benchmark (TB 575)", f_hz=50.0)

# Simple tree layout: x across the feeders, y down the main path of each feeder
X0 = {"R": 0.0, "I": 14.0, "C": 18.0}
bus = {}
mv = pp.create_bus(net, 20.0, name="Bus 0 (MV 20 kV)", geodata=(14.0, 6.0))
for feeder, lines in LINES.items():
    children = {}
    for f, t, _, _ in lines:
        children.setdefault(f, []).append(t)
    pos, col = {}, [X0[feeder]]
    def place(n, depth):
        kids = children.get(n, [])
        if not kids:
            pos[n] = (col[0], -depth * 1.5); col[0] += 2.0; return pos[n][0]
        xs = [place(k, depth + 1) for k in kids]
        pos[n] = (xs[0], -depth * 1.5); return pos[n][0]
    place(f"{feeder}1", 0)
    for n, (x, y) in pos.items():
        bus[n] = pp.create_bus(net, 0.4, name=f"Bus {n}", geodata=(x, y))
    z, s = next((z, s) for k, z, s in TRAFOS if k == feeder)
    zb = 0.4 ** 2 / (s / 1000.0)
    pp.create_transformer_from_parameters(net, mv, bus[f"{feeder}1"], sn_mva=s / 1000.0, vn_hv_kv=20.0,
                                          vn_lv_kv=0.4, vk_percent=abs(z) / zb * 100, vkr_percent=z.real / zb * 100,
                                          pfe_kw=0.0, i0_percent=0.0, shift_degree=-30.0, vector_group="Dyn1",
                                          name=f"T {feeder}0-{feeder}1")
    for f, t, cid, l in lines:
        z1 = Z1[cid]
        pp.create_line_from_parameters(net, bus[f], bus[t], length_km=l / 1000.0, r_ohm_per_km=z1.real,
                                       x_ohm_per_km=z1.imag, c_nf_per_km=0.0, max_i_ka=IMAX[cid],
                                       name=f"Line {f}-{t}")

for n, (s_kva, pf) in LOADS.items():
    p = s_kva * pf / 1000.0
    q = s_kva * math.sqrt(1 - pf ** 2) / 1000.0
    pp.create_load(net, bus[n], p_mw=p, q_mvar=q, const_z_p_percent=100.0, const_z_q_percent=100.0,
                   name=f"Load {n}")

pp.create_ext_grid(net, mv, vm_pu=1.0, va_degree=0.0, name="MV grid 20 kV (100 MVA)",
                   s_sc_max_mva=100.0, s_sc_min_mva=100.0, rx_max=1.0, rx_min=1.0)
