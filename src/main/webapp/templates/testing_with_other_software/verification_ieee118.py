"""IEEE 118-bus test system for the Electrisim verification template.

Data: MATPOWER case118 (pandapower.networks.case118), converted from the IEEE Common Data
Format file ieee118cdf.txt; 100 MVA base; 138, 161 and 345 kV; 60 Hz.
Line capacitances are converted for 60 Hz so the line susceptances stay those of the data.
"""
import pandapower as pp
import pandapower.networks as pn

net = pn.case118()
net.name = "IEEE 118-bus vs IEEE CDF"
net.line["c_nf_per_km"] = net.line["c_nf_per_km"] * net.f_hz / 60.0
net.f_hz = 60.0

net.bus["name"] = ["Bus %d" % (i + 1) for i in net.bus.index]
net.ext_grid["name"] = ["Gen %d (slack)" % (net.ext_grid.bus.iloc[0] + 1)]
net.gen["name"] = ["Gen %d" % (b + 1) for b in net.gen.bus]
net.load["name"] = ["Load %d" % (b + 1) for b in net.load.bus]
net.shunt["name"] = ["Shunt %d" % (b + 1) for b in net.shunt.bus]
net.line["name"] = ["Line %d-%d" % (f + 1, t + 1) for f, t in zip(net.line.from_bus, net.line.to_bus)]
net.trafo["name"] = ["T %d-%d" % (h + 1, l + 1) for h, l in zip(net.trafo.hv_bus, net.trafo.lv_bus)]

# Branches that join buses of different base voltage but carry line charging are stored by
# pandapower as transformers with a negative no-load current. MATPOWER models the charging as
# B/2 at each end (pi model): do the same, with shunt capacitors at both ends.
for i in net.trafo.index[net.trafo.i0_percent < 0]:
    q_total = -net.trafo.at[i, "i0_percent"] / 100.0 * net.trafo.at[i, "sn_mva"]
    for side in ("hv_bus", "lv_bus"):
        b = net.trafo.at[i, side]
        pp.create_shunt(net, b, q_mvar=-q_total / 2.0, p_mw=0.0, vn_kv=net.bus.at[b, "vn_kv"],
                        name="Charging %s" % net.trafo.at[i, "name"])
    net.trafo.at[i, "i0_percent"] = 0.0
    net.trafo.at[i, "pfe_kw"] = 0.0
