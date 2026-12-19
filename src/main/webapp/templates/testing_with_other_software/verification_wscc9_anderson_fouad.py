# -*- coding: utf-8 -*-
"""
Electrisim verification: WSCC 9-bus system (Anderson & Fouad), load flow.

Reference: P. M. Anderson, A. A. Fouad, "Power System Control and Stability",
2nd ed., IEEE Press / Wiley 2003, Fig. 2.18 (load-flow solution of the 9-bus system).
The same data and solution are published in many open sources, e.g. the Illinois Center
for a Smarter Electric Grid (ICSEG) test-case page "WSCC 9-Bus System".

Data on a 100 MVA base, 60 Hz. Line R, X and B are given in per unit on 230 kV and
converted here to ohm and nF (Z_base = 230^2 / 100 = 529 ohm), each line is 1 km long.
Generator transformers have no resistance: vk = X(pu) x 100 %.

Import this file with File -> Import from -> Device... (choose Transmission), or open the
ready-made template "WSCC 9-bus vs Anderson & Fouad" from File -> New.
Run Simulate -> Load Flow (Newton-Raphson, frequency 60 Hz).
"""

import math
import pandapower as pp

F_HZ = 60.0
V_KV = 230.0
Z_BASE = V_KV ** 2 / 100.0

net = pp.create_empty_network(name="WSCC 9-bus (Anderson & Fouad)", f_hz=F_HZ, sn_mva=100.0)

# Coordinates give the classic WSCC 9-bus picture (generator 1 at the bottom,
# generator 2 on the left, generator 3 on the right).
coords = {
    1: (0.0, 9.0), 2: (-9.0, -1.5), 3: (9.0, -1.5),
    4: (0.0, 5.5), 5: (-4.5, 2.5), 6: (4.5, 2.5),
    7: (-5.5, -1.5), 8: (0.0, -3.5), 9: (5.5, -1.5),
}
kv = {1: 16.5, 2: 18.0, 3: 13.8}
bus = {}
for n in range(1, 10):
    x, y = coords[n]
    bus[n] = pp.create_bus(net, vn_kv=kv.get(n, V_KV), name=f"Bus {n}",
                           geodata=(x, y))

# Generator 1 is the slack (1.040 pu, 0 deg); generators 2 and 3 are PV buses.
pp.create_ext_grid(net, bus[1], vm_pu=1.040, va_degree=0.0, name="Gen 1 (slack)",
                   s_sc_max_mva=10000, s_sc_min_mva=8000, rx_max=0.1, rx_min=0.1)
pp.create_gen(net, bus[2], p_mw=163.0, vm_pu=1.025, sn_mva=192.0, name="Gen 2")
pp.create_gen(net, bus[3], p_mw=85.0, vm_pu=1.025, sn_mva=128.0, name="Gen 3")

# Generator step-up transformers. X is given in pu on 100 MVA; each transformer is rated
# like its generator, so vk(%) = X(pu) x S_rated / 100 MVA x 100 (same ohmic impedance).
for name, hv, lv, x_pu, s_mva in (("T1", 4, 1, 0.0576, 250.0), ("T2", 7, 2, 0.0625, 200.0),
                                  ("T3", 9, 3, 0.0586, 150.0)):
    pp.create_transformer_from_parameters(
        net, hv_bus=bus[hv], lv_bus=bus[lv], sn_mva=s_mva,
        vn_hv_kv=V_KV, vn_lv_kv=kv[lv], vk_percent=x_pu * s_mva, vkr_percent=0.0,
        pfe_kw=0.0, i0_percent=0.0, shift_degree=0.0, name=name)

# Lines: (from, to, R pu, X pu, B pu total)
lines = (
    (4, 5, 0.0100, 0.0850, 0.1760),
    (4, 6, 0.0170, 0.0920, 0.1580),
    (5, 7, 0.0320, 0.1610, 0.3060),
    (6, 9, 0.0390, 0.1700, 0.3580),
    (7, 8, 0.0085, 0.0720, 0.1490),
    (8, 9, 0.0119, 0.1008, 0.2090),
)
for f, t, r, x, b in lines:
    pp.create_line_from_parameters(
        net, from_bus=bus[f], to_bus=bus[t], length_km=1.0,
        r_ohm_per_km=r * Z_BASE, x_ohm_per_km=x * Z_BASE,
        c_nf_per_km=b / (Z_BASE * 2 * math.pi * F_HZ) * 1e9,
        max_i_ka=1.0, name=f"Line {f}-{t}")

# Loads A, B, C
pp.create_load(net, bus[5], p_mw=125.0, q_mvar=50.0, name="Load A")
pp.create_load(net, bus[6], p_mw=90.0, q_mvar=30.0, name="Load B")
pp.create_load(net, bus[8], p_mw=100.0, q_mvar=35.0, name="Load C")

pp.set_user_pf_options(net, algorithm="nr", calculate_voltage_angles=True, init="auto")
