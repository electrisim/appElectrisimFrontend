"""Capacitor bank resonance with a 6-pulse drive, Electrisim verification template.

Checked against a closed-form calculation: the drive is an ideal harmonic current source
(I_h = I_1 / h), the grid and transformer are R + jhX, the capacitor bank is -jX_C / h, and the
harmonic voltage at the 20 kV busbar is V_h = I_h * |Z(h)| with Z(h) = (R + jhX) || (-jX_C / h).
Parallel resonance: h_r = sqrt(S_sc / Q_C).
Harmonic data of the drive (set in the Load dialog, Harmonic tab): spectrum "custom",
5th 20 %, 7th 14.29 %, 11th 9.09 %, 13th 7.69 % of the fundamental load current.
Study: Simulate -> Harmonic Analysis, orders 5,7,11,13, Neglect load shunt admittance on.
"""
import pandapower as pp

net = pp.create_empty_network(name="Capacitor bank resonance vs closed-form calculation", f_hz=50.0)
hv = pp.create_bus(net, 110.0, name="HV 110 kV", geodata=(0.0, 4.0))
mv = pp.create_bus(net, 20.0, name="MV 20 kV", geodata=(0.0, 0.0))

pp.create_ext_grid(net, hv, vm_pu=1.0, s_sc_max_mva=1500.0, s_sc_min_mva=1500.0, rx_max=0.1, rx_min=0.1,
                   name="Grid 110 kV (1500 MVA)")
pp.create_transformer_from_parameters(net, hv, mv, sn_mva=25.0, vn_hv_kv=110.0, vn_lv_kv=20.0,
                                      vk_percent=10.0, vkr_percent=0.5, pfe_kw=0.0, i0_percent=0.0,
                                      shift_degree=150.0, vector_group="Dyn5", name="T1 110/20 kV")
pp.create_load(net, mv, p_mw=4.0, q_mvar=1.5, name="Drive (6-pulse)")
# Capacitor bank 3 Mvar at 20 kV (pandapower shunt: q_mvar < 0 is capacitive)
pp.create_shunt(net, mv, q_mvar=-3.0, p_mw=0.0, vn_kv=20.0, name="Capacitor bank 3 Mvar")
