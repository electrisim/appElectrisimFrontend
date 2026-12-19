# -*- coding: utf-8 -*-
"""
Electrisim verification: IEEE 14-bus system, load flow.

Reference: the published solution in the IEEE Common Data Format file of the IEEE 14-bus
test case (University of Washington Power Systems Test Case Archive, "14 Bus Power Flow Test
Case", ieee14cdf.txt): final bus voltages and angles, and the slack-bus generation.

The network data is pandapower's case14() (converted from MATPOWER case14, which is built from
the same CDF file). Base 100 MVA, 60 Hz. The three tap transformers keep their off-nominal
ratios (0.978, 0.969, 0.932), bus 9 has the 19 Mvar shunt capacitor, and buses 3, 6 and 8 are
synchronous condensers. Bus kV values are those of the MATPOWER file (135 / 14 / 0.208 kV);
results are compared in per unit, so the kV labels do not change them.

Import with File -> Import from -> Device... (choose Transmission) or open the template
"IEEE 14-bus vs IEEE CDF solution" from File -> New.
Run Simulate -> Load Flow: Newton-Raphson, 60 Hz, voltage angles on.
"""

import pandapower as pp
from pandapower.networks import case14

net = case14()
net.name = "IEEE 14-bus (IEEE CDF solution)"

# Realistic voltage levels with the same per-unit impedances (see the docstring)
new_kv = {0: 132.0, 1: 132.0, 2: 132.0, 3: 132.0, 4: 132.0, 5: 33.0, 6: 33.0, 7: 11.0,
          8: 33.0, 9: 33.0, 10: 33.0, 11: 33.0, 12: 33.0, 13: 33.0}
old_kv = net.bus.vn_kv.to_dict()
for idx in net.line.index:
    k = (new_kv[int(net.line.at[idx, "from_bus"])] / old_kv[int(net.line.at[idx, "from_bus"])]) ** 2
    net.line.at[idx, "r_ohm_per_km"] *= k
    net.line.at[idx, "x_ohm_per_km"] *= k
    net.line.at[idx, "c_nf_per_km"] /= k
    net.line.at[idx, "max_i_ka"] = 1.0 if new_kv[int(net.line.at[idx, "from_bus"])] > 100 else 0.6
for idx in net.trafo.index:
    scale = 100.0 / float(net.trafo.at[idx, "sn_mva"])
    net.trafo.at[idx, "sn_mva"] = 100.0
    net.trafo.at[idx, "vk_percent"] *= scale
    net.trafo.at[idx, "vkr_percent"] *= scale
    net.trafo.at[idx, "vn_hv_kv"] = new_kv[int(net.trafo.at[idx, "hv_bus"])]
    net.trafo.at[idx, "vn_lv_kv"] = new_kv[int(net.trafo.at[idx, "lv_bus"])]
for idx, kv in new_kv.items():
    net.bus.at[idx, "vn_kv"] = kv
for idx in net.shunt.index:
    net.shunt.at[idx, "vn_kv"] = new_kv[int(net.shunt.at[idx, "bus"])]

# Classic IEEE 14-bus one-line arrangement (x to the right, y up)
coords = {
    1: (0.0, 6.0), 2: (2.5, 2.5), 3: (9.0, 1.0), 4: (8.5, 4.0), 5: (4.0, 6.5),
    6: (4.0, 10.0), 7: (11.0, 6.5), 8: (14.0, 6.5), 9: (11.0, 9.5), 10: (9.0, 11.5),
    11: (6.5, 11.5), 12: (1.5, 13.0), 13: (5.0, 14.5), 14: (10.0, 14.5),
}
for idx in net.bus.index:
    n = int(net.bus.at[idx, "name"]) if str(net.bus.at[idx, "name"]).isdigit() else idx + 1
    x, y = coords[n]
    net.bus.at[idx, "name"] = f"Bus {n}"
    net.bus.at[idx, "geo"] = {"type": "Point", "coordinates": [x, -y]}

net.ext_grid["name"] = "Gen 1 (slack)"
names = {1: "Gen 2", 2: "Syn. cond. 3", 5: "Syn. cond. 6", 7: "Syn. cond. 8"}
for idx in net.gen.index:
    net.gen.at[idx, "name"] = names.get(int(net.gen.at[idx, "bus"]), f"Gen {idx}")
for idx in net.load.index:
    net.load.at[idx, "name"] = f"Load {int(net.load.at[idx, 'bus']) + 1}"
for idx in net.line.index:
    a, b = int(net.line.at[idx, "from_bus"]) + 1, int(net.line.at[idx, "to_bus"]) + 1
    net.line.at[idx, "name"] = f"Line {a}-{b}"
for idx in net.trafo.index:
    a, b = int(net.trafo.at[idx, "hv_bus"]) + 1, int(net.trafo.at[idx, "lv_bus"]) + 1
    net.trafo.at[idx, "name"] = f"T {a}-{b}"
for idx in net.shunt.index:
    net.shunt.at[idx, "name"] = f"C {int(net.shunt.at[idx, 'bus']) + 1}"

pp.set_user_pf_options(net, algorithm="nr", calculate_voltage_angles=True, init="auto")
