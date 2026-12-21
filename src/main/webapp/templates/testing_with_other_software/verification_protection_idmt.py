"""Radial 110/20 kV feeder with three IDMT overcurrent relays, Electrisim verification template.

Checked against a hand calculation: three-phase IEC 60909 initial short-circuit currents
(maximum, c = 1.1, transformer correction K_T) and the IEC 60255-151 standard inverse curve
t = TMS * 0.14 / ((I / Is)^0.02 - 1).
Relays (set in the Switch dialog, Protection tab): R1 at bus B (line B-C), R2 at bus A
(line A-B), R3 on the 20 kV incomer of the transformer.
"""
import pandapower as pp

net = pp.create_empty_network(name="IDMT relays vs IEC 60909 / IEC 60255-151", f_hz=50.0)
hv = pp.create_bus(net, 110.0, name="HV 110 kV", geodata=(0.0, 6.0))
a = pp.create_bus(net, 20.0, name="Bus A", geodata=(0.0, 3.0))
b = pp.create_bus(net, 20.0, name="Bus B", geodata=(0.0, 0.0))
c = pp.create_bus(net, 20.0, name="Bus C", geodata=(0.0, -3.0))

pp.create_ext_grid(net, hv, vm_pu=1.0, s_sc_max_mva=2000.0, s_sc_min_mva=1500.0, rx_max=0.1, rx_min=0.1,
                   name="Grid 110 kV (2000 MVA)")
t = pp.create_transformer_from_parameters(net, hv, a, sn_mva=25.0, vn_hv_kv=110.0, vn_lv_kv=20.0,
                                          vk_percent=12.0, vkr_percent=0.4, pfe_kw=0.0, i0_percent=0.0,
                                          shift_degree=150.0, vector_group="Dyn5", name="T1 110/20 kV")
# 20 kV XLPE cable, 240 mm2 Al: R = 0.125 ohm/km, X = 0.112 ohm/km
l1 = pp.create_line_from_parameters(net, a, b, length_km=4.0, r_ohm_per_km=0.125, x_ohm_per_km=0.112,
                                    c_nf_per_km=0.0, max_i_ka=0.42, name="Line A-B")
l2 = pp.create_line_from_parameters(net, b, c, length_km=6.0, r_ohm_per_km=0.125, x_ohm_per_km=0.112,
                                    c_nf_per_km=0.0, max_i_ka=0.42, name="Line B-C")
pp.create_load(net, b, p_mw=4.0, q_mvar=1.3, name="Load B")
pp.create_load(net, c, p_mw=3.0, q_mvar=1.0, name="Load C")

pp.create_switch(net, a, t, et="t", closed=True, type="CB", name="R3")
pp.create_switch(net, a, l1, et="l", closed=True, type="CB", name="R2")
pp.create_switch(net, b, l2, et="l", closed=True, type="CB", name="R1")
