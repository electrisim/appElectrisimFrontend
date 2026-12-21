"""CIGRE North American HV transmission network benchmark, Electrisim verification template.

Data from CIGRE Technical Brochure 575 (TF C6.04.02, 2014), Section 5.1: Tables 5.4 (lines),
5.5 (transformers), 5.6 (loads), 5.7-5.8 (generators, reference bus) and 5.9 (shunt
capacitors). Line segment 9 has zero length (bus 6a = bus 6b), as in the base case of Table 9.1.
Per-unit line data on 100 MVA: R' and X' times Zbase (529 ohm at 230 kV, 1190.25 ohm at 345 kV),
C' = B' / Zbase / (2 pi 60 Hz).
Reference result: Table 9.1, power flow of the North American HV transmission network benchmark.
"""
import math
import pandapower as pp

net = pp.create_empty_network(name="CIGRE North American HV transmission benchmark (TB 575)", f_hz=60.0)

xy = {"1": (0, 4), "2": (8, 4), "3": (4, -6), "4": (8, -2), "5": (12, -2), "6a": (0, -2),
      "7": (2, 8), "8": (6, 8), "9": (-4, 6), "10": (12, 6), "11": (4, -10), "12": (-4, -4)}
kv = {"7": 345.0, "8": 345.0, "9": 22.0, "10": 22.0, "11": 22.0, "12": 22.0}
b = {n: pp.create_bus(net, kv.get(n, 230.0), name=f"Bus {n}", geodata=xy[n]) for n in xy}

def line(f, t, n_km, kv_, r_pu, x_pu, b_pu, name, max_i):
    zb = kv_ ** 2 / 100.0
    pp.create_line_from_parameters(net, b[f], b[t], length_km=n_km,
                                   r_ohm_per_km=r_pu * zb, x_ohm_per_km=x_pu * zb,
                                   c_nf_per_km=b_pu / zb / (2 * math.pi * 60.0) * 1e9,
                                   max_i_ka=max_i, name=name)

for f, t, l, nm in [("1", "2", 100, "Line 1-2"), ("1", "6a", 300, "Line 1-6a"), ("2", "5", 300, "Line 2-5"),
                    ("3", "4", 100, "Line 3-4 a"), ("3", "4", 100, "Line 3-4 b"), ("4", "5", 300, "Line 4-5"),
                    ("4", "6a", 300, "Line 4-6a")]:
    line(f, t, l, 230.0, 1.27e-4, 9.05e-4, 1.81e-3, nm, 0.628)   # 250 MVA at 230 kV
line("7", "8", 600, 345.0, 3.39e-5, 3.18e-4, 5.09e-3, "Line 7-8", 0.837)  # 500 MVA at 345 kV

# Leakage reactance 0.01 p.u. on 100 MVA = 10 % on 1000 MVA (0.02 p.u. = 10 % on 500 MVA); no resistance.
def trafo(hv, lv, sn, vhv, vlv, vg, shift, name):
    pp.create_transformer_from_parameters(net, b[hv], b[lv], sn_mva=sn, vn_hv_kv=vhv, vn_lv_kv=vlv,
                                          vk_percent=10.0, vkr_percent=0.0, pfe_kw=0.0, i0_percent=0.0,
                                          shift_degree=shift, vector_group=vg, name=name)
trafo("7", "1", 1000, 345, 230, "YNyn0", 0.0, "T 1-7")
trafo("8", "3", 1000, 345, 230, "YNyn0", 0.0, "T 3-8")
# Generator transformers YNd11; the brochure's power flow ignores their phase shift (Table 9.1).
trafo("1", "9", 1000, 230, 22, "YNd11", 0.0, "T 9-1")
trafo("2", "10", 1000, 230, 22, "YNd11", 0.0, "T 10-2")
trafo("3", "11", 1000, 230, 22, "YNd11", 0.0, "T 11-3")
trafo("6a", "12", 500, 230, 22, "YNd11", 0.0, "T 12-6b")

for n, p, q in [("2", 285, 200), ("3", 325, 244), ("4", 326, 244), ("5", 103, 62), ("6a", 435, 296)]:
    pp.create_load(net, b[n], p_mw=p, q_mvar=q, name=f"Load {n}")
for n, q in [("4", 160), ("5", 80), ("6a", 180)]:
    pp.create_shunt(net, b[n], q_mvar=-q, p_mw=0.0, name=f"Capacitor {n}")

pp.create_ext_grid(net, b["9"], vm_pu=1.03, va_degree=0.0, name="Gen 9 (slack)",
                   s_sc_max_mva=10000.0, s_sc_min_mva=10000.0, rx_max=0.1, rx_min=0.1)
for n, p, s in [("10", 500, 700), ("11", 200, 500), ("12", 300, 500)]:
    pp.create_gen(net, b[n], p_mw=p, vm_pu=1.03, sn_mva=s, name=f"Gen {n}")
