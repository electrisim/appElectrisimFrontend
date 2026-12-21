# -*- coding: utf-8 -*-
"""
Electrisim verification: IEC TR 60909-4 example network (380/110/30/10 kV), short circuit.

Reference: IEC TR 60909-4:2021 (and 2000) "Short-circuit currents in three-phase a.c.
systems - Part 4: Examples for the calculation of short-circuit currents", the 380/110/30/10 kV
test network with two network feeders, two power station units, two three-winding network
transformers, a 10 kV generator and asynchronous motors. The published initial symmetrical
short-circuit currents I"k at F1-F8 are compared with Electrisim on the result page of the
template. The same network and reference values are used in the pandapower test suite
(pandapower/test/shortcircuit/test_iec60909_4.py, BSD licence).

Run Simulate -> Short Circuit: fault 3ph, case max, frequency 50 Hz.
"""

import math
import pandapower as pp

net = pp.create_empty_network(name="IEC TR 60909-4 example network", f_hz=50.0, sn_mva=34.0)

def bus(name, kv, x, y):
    return pp.create_bus(net, vn_kv=kv, name=name, geodata=(x, y))

b1 = bus("F1 (380 kV)", 380.0, 0.0, 0.0)
b2 = bus("F2 (110 kV)", 110.0, 0.0, 4.0)
b3 = bus("F3 (110 kV)", 110.0, 6.0, 6.0)
b4 = bus("F4 (110 kV)", 110.0, 12.0, 6.0)
b5 = bus("F5 (110 kV)", 110.0, 6.0, 9.5)
b6 = bus("F6 (10 kV)", 10.0, 3.0, 13.0)
b7 = bus("F7 (10 kV)", 10.0, 3.0, 16.0)
b8 = bus("F8 (30 kV)", 30.0, 4.0, 1.5)
hg1 = bus("HG1 (21 kV)", 20.0, 15.0, 6.0)
hg2 = bus("HG2 (10.5 kV)", 10.0, 6.0, 2.5)
t5 = bus("T5 LV (10.5 kV)", 10.0, 9.0, 13.0)
t6 = bus("T6 LV (10.5 kV)", 10.0, 10.5, 13.0)
h = bus("H (30 kV)", 30.0, -4.0, 1.5)

# Network feeders Q1 (380 kV) and Q2 (110 kV)
pp.create_ext_grid(net, b1, s_sc_max_mva=38 * 380 * math.sqrt(3), s_sc_min_mva=38 * 380 * math.sqrt(3),
                   rx_max=0.1, rx_min=0.1, x0x_max=3.0, r0x0_max=0.15, name="Q1")
pp.create_ext_grid(net, b5, s_sc_max_mva=16 * 110 * math.sqrt(3), s_sc_min_mva=16 * 110 * math.sqrt(3),
                   rx_max=0.1, rx_min=0.1, x0x_max=3.3, r0x0_max=0.2, name="Q2")

# Power station unit 1: T1 with on-load tap changer, G1
t1 = pp.create_transformer_from_parameters(
    net, b4, hg1, sn_mva=150, vn_hv_kv=115.0, vn_lv_kv=21.0, vk_percent=16, vkr_percent=0.5,
    pfe_kw=0, i0_percent=0, pt_percent=12, oltc=True, vk0_percent=15.2, vkr0_percent=0.5,
    xn_ohm=22, vector_group="YNd", mag0_percent=10000, mag0_rx=0, si0_hv_partial=0.5,
    power_station_unit=True, name="T1")
pp.create_gen(net, hg1, p_mw=0.85 * 150, vm_pu=1.0, vn_kv=21, xdss_pu=0.14, rdss_ohm=0.002,
              cos_phi=0.85, sn_mva=150, pg_percent=0, power_station_trafo=t1, name="G1")

# Power station unit 2: T2 without on-load tap changer, G2
t2 = pp.create_transformer_from_parameters(
    net, b3, hg2, sn_mva=100, vn_hv_kv=120.0, vn_lv_kv=10.5, vk_percent=12, vkr_percent=0.5,
    pfe_kw=0, i0_percent=0, oltc=False, vk0_percent=12, vkr0_percent=0.5, vector_group="Yd",
    mag0_percent=10000, mag0_rx=0, si0_hv_partial=0.5, power_station_unit=True, name="T2")
pp.create_gen(net, hg2, p_mw=0.9 * 100, vm_pu=1.0, vn_kv=10.5, xdss_pu=0.16, rdss_ohm=0.005,
              cos_phi=0.9, sn_mva=100, pg_percent=7.5, power_station_trafo=t2, name="G2")

# Generator G3 on the 10 kV busbar
pp.create_gen(net, b6, p_mw=0, vm_pu=1.0, vn_kv=10.5, xdss_pu=0.1, rdss_ohm=0.018, cos_phi=0.8,
              sn_mva=10, pg_percent=0, name="G3")

# Network transformers T3 and T4 (three-winding, 400/120/30 kV)
for name, lv, vg in (("T3", h, "YNyd"), ("T4", b8, "Yynd")):
    pp.create_transformer3w_from_parameters(
        net, hv_bus=b1, mv_bus=b2, lv_bus=lv, vn_hv_kv=400, vn_mv_kv=120, vn_lv_kv=30,
        sn_hv_mva=350, sn_mv_mva=350, sn_lv_mva=50, pfe_kw=0, i0_percent=0,
        vk_hv_percent=21, vkr_hv_percent=0.26, vk_mv_percent=7, vkr_mv_percent=0.16,
        vk_lv_percent=10.0, vkr_lv_percent=0.16, vk0_hv_percent=44.1, vkr0_hv_percent=0.26,
        vk0_mv_percent=6.299627, vkr0_mv_percent=0.03714286, vk0_lv_percent=6.299627,
        vkr0_lv_percent=0.03714286, vector_group=vg, tap_changer_type="Ratio", tap_max=10,
        tap_min=-10, tap_pos=0, tap_neutral=0, tap_side="hv", tap_step_percent=0.1, name=name)

# Transformers T5 and T6 (three-winding, 115/10.5/10.5 kV)
for name, lv, vg in (("T5", t5, "Yyd"), ("T6", t6, "Yynd")):
    pp.create_transformer3w_from_parameters(
        net, hv_bus=b5, mv_bus=b6, lv_bus=lv, vn_hv_kv=115.0, vn_mv_kv=10.5, vn_lv_kv=10.5,
        sn_hv_mva=31.5, sn_mv_mva=31.5, sn_lv_mva=31.5, pfe_kw=0, i0_percent=0,
        vk_hv_percent=12, vkr_hv_percent=0.5, vk_mv_percent=12, vkr_mv_percent=0.5,
        vk_lv_percent=12, vkr_lv_percent=0.5, vk0_hv_percent=12, vkr0_hv_percent=0.5,
        vk0_mv_percent=12, vkr0_mv_percent=0.5, vk0_lv_percent=12, vkr0_lv_percent=0.5,
        vector_group=vg, tap_changer_type="Ratio", tap_max=10, tap_min=-10, tap_pos=0,
        tap_neutral=0, tap_side="hv", tap_step_percent=0.1, name=name)

# Asynchronous motors on the 10 kV busbar F7: M1 5 MW, M2a/M2b 2 MW each
pp.create_motor(net, b7, pn_mech_mw=5.0, cos_phi=0.88, cos_phi_n=0.88, efficiency_n_percent=97.5,
                vn_kv=10, rx=0.1, lrc_pu=5, name="M1")
for name in ("M2a", "M2b"):
    pp.create_motor(net, b7, pn_mech_mw=2.0, cos_phi=0.89, cos_phi_n=0.89, efficiency_n_percent=96.8,
                    vn_kv=10, rx=0.1, lrc_pu=5.2, name=name)

# Overhead lines L1-L5 (110 kV) and cable L6 (10 kV)
def line(name, a, b, km, r, x, r0, x0):
    pp.create_line_from_parameters(net, a, b, length_km=km, r_ohm_per_km=r, x_ohm_per_km=x,
                                   c_nf_per_km=0, max_i_ka=1.0, r0_ohm_per_km=r0,
                                   x0_ohm_per_km=x0, c0_nf_per_km=0, g0_us_per_km=0, name=name)

line("L1", b2, b3, 20, 0.12, 0.39, 0.32, 1.26)
line("L2", b3, b4, 10, 0.12, 0.39, 0.32, 1.26)
line("L3a", b2, b5, 5, 0.12, 0.39, 0.52, 1.86)
line("L3b", b2, b5, 5, 0.12, 0.39, 0.52, 1.86)
line("L4", b5, b3, 10, 0.096, 0.388, 0.22, 1.1)
line("L5", b5, b4, 15, 0.12, 0.386, 0.22, 1.1)
line("L6", b6, b7, 1, 0.082, 0.086, 0.082, 0.086)
