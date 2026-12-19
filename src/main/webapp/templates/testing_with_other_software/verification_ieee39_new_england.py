"""IEEE 39-bus (New England) test system for the Electrisim verification template.

Data: MATPOWER case39 (pandapower.networks.case39), 100 MVA base, 345 kV, 60 Hz.
Reference: the power flow solution stored in MATPOWER's case39.m (re-solved by MATPOWER).
Line capacitances are converted for 60 Hz so the line susceptances stay those of the data.
"""
import pandapower as pp
import pandapower.networks as pn

net = pn.case39()
net.name = "IEEE 39-bus vs MATPOWER"
net.line["c_nf_per_km"] = net.line["c_nf_per_km"] * net.f_hz / 60.0
net.f_hz = 60.0

net.bus["name"] = ["Bus %d" % (i + 1) for i in net.bus.index]
net.ext_grid["name"] = ["Gen %d (slack)" % (net.ext_grid.bus.iloc[0] + 1)]
net.gen["name"] = ["Gen %d" % (b + 1) for b in net.gen.bus]
net.load["name"] = ["Load %d" % (b + 1) for b in net.load.bus]
net.line["name"] = ["Line %d-%d" % (f + 1, t + 1) for f, t in zip(net.line.from_bus, net.line.to_bus)]
net.trafo["name"] = ["T %d-%d" % (h + 1, l + 1) for h, l in zip(net.trafo.hv_bus, net.trafo.lv_bus)]
