"""CIGRE European MV distribution network benchmark (TB 575), Electrisim verification template.

Source of data and reference power flow: CIGRE Task Force C6.04.02, Technical Brochure 575
"Benchmark Systems for Network Integration of Renewable and Distributed Energy Resources" (2014),
Tables 6.12-6.15 (data) and Tables 9.6-9.7 (radial base case power flow), as transcribed in the
open CIGRE-MV-PSCAD model (P. Bhattarai, R. Maharjan, BSD-3-Clause, data/cigre_mv_european_tb575.json).

The brochure's power flow uses two conventions, both reproduced here:
  * loads are constant impedance at 20 kV;
  * the transformer impedance (0.016 + j1.92 ohm on the 20 kV side) does not change with the tap:
    pandapower refers vk through the tapped LV voltage, so vk is divided by (1 + tap)^2.
Switches S1, S2, S3 are open (radial base case); taps TR1 +6.25 %, TR2 +3.125 % on the LV side.
"""
import math
import pandapower as pp

F_HZ = 50.0
W = 2 * math.pi * F_HZ
net = pp.create_empty_network(name="CIGRE MV (TB 575) vs Table 9.6", f_hz=F_HZ, sn_mva=25.0)

coords = {0: (0.0, 11.0), 1: (-4.0, 8.5), 2: (-4.0, 6.0), 3: (-4.0, 3.5), 4: (-4.0, 1.0), 5: (-4.0, -1.5),
          6: (-4.0, -4.0), 7: (0.0, -4.0), 8: (0.0, 3.5), 9: (2.0, 1.5), 10: (2.0, -0.5), 11: (-2.0, -0.5),
          12: (5.0, 8.5), 13: (5.0, 6.0), 14: (5.0, 3.5)}
bus = {}
for n in range(15):
    bus[n] = pp.create_bus(net, vn_kv=110.0 if n == 0 else 20.0, name="Bus %d" % n, geodata=coords[n])

# HV equivalent: 5000 MVA, R/X = 0.1, 110 kV, slack at 1.0 pu and 0 deg (TB 575 Table 6.14)
pp.create_ext_grid(net, bus[0], vm_pu=1.0, va_degree=0.0, s_sc_max_mva=5000.0, s_sc_min_mva=5000.0,
                   rx_max=0.1, rx_min=0.1, name="HV grid 110 kV")

# 110/20 kV, 25 MVA, Dyn1, Z = 0.016 + j1.92 ohm on 20 kV (12 %); LV on-load taps 0.625 % per step
# (name, LV bus, S [MVA], R [ohm], X [ohm], LV tap [%])
TRANSFORMERS = [
    ('TR1', 1, 25, 0.016, 1.92, 6.25),
    ('TR2', 12, 25, 0.016, 1.92, 3.125),
]
for name, lv, sn, r_ohm, x_ohm, tap_pct in TRANSFORMERS:
    zb = 20.0 ** 2 / sn
    k = 1.0 / (1.0 + tap_pct / 100.0) ** 2          # keep the ohmic impedance of the untapped base
    pp.create_transformer_from_parameters(
        net, bus[0], bus[lv], sn_mva=sn, vn_hv_kv=110.0, vn_lv_kv=20.0,
        vkr_percent=r_ohm / zb * 100 * k, vk_percent=math.hypot(r_ohm, x_ohm) / zb * 100 * k,
        pfe_kw=0.0, i0_percent=0.0, shift_degree=-30.0, tap_side="lv", tap_neutral=0, tap_min=-16,
        tap_max=16, tap_step_percent=0.625, tap_pos=int(round(tap_pct / 0.625)), tap_changer_type="Ratio",
        vector_group="Dyn1", name=name)

# Line segments (TB 575 Tables 6.12, 6.13):
# (segment, from, to, km, type, R1, X1 [ohm/km], B1 [uS/km], R0, X0 [ohm/km], B0 [uS/km])
LINES = [
    (1, 1, 2, 2.82, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (2, 2, 3, 4.42, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (3, 3, 4, 0.61, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (4, 4, 5, 0.56, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (5, 5, 6, 1.54, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (6, 6, 7, 0.24, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (7, 7, 8, 1.67, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (8, 8, 9, 0.32, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (9, 9, 10, 0.77, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (10, 10, 11, 0.33, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (11, 11, 4, 0.49, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (12, 3, 8, 1.3, 'underground', 0.501, 0.716, 47.493, 0.817, 1.598, 47.493),
    (13, 12, 13, 4.89, 'overhead', 0.51, 0.366, 3.172, 0.658, 1.611, 1.28),
    (14, 13, 14, 2.99, 'overhead', 0.51, 0.366, 3.172, 0.658, 1.611, 1.28),
    (15, 14, 8, 2.0, 'overhead', 0.51, 0.366, 3.172, 0.658, 1.611, 1.28),
]
line = {}
for seg, f, t, km, kind, r1, x1, b1, r0, x0, b0 in LINES:
    line[seg] = pp.create_line_from_parameters(
        net, bus[f], bus[t], length_km=km, r_ohm_per_km=r1, x_ohm_per_km=x1, c_nf_per_km=b1 / W * 1e3,
        max_i_ka=0.4 if kind == "underground" else 0.3, r0_ohm_per_km=r0, x0_ohm_per_km=x0,
        c0_nf_per_km=b0 / W * 1e3, type="cs" if kind == "underground" else "ol",
        name="Line %d-%d" % (f, t))

# Switches (name, line segment): S1, S2, S3 are open in the radial base case. The tie line is
# disconnected at both ends, so its charging does not count (as in the brochure's power flow).
SWITCHES = [
    ('S1', 15),
    ('S2', 6),
    ('S3', 11),
]
for name, seg in SWITCHES:
    for end, suffix in (("from_bus", "a"), ("to_bus", "b")):
        pp.create_switch(net, net.line.at[line[seg], end], line[seg], et="l", closed=False,
                         name="%s%s" % (name, suffix))

# Loads (TB 575 Table 6.15): (bus, kind, S [kVA], power factor); constant impedance at 20 kV
LOADS = [
    (1, 'Residential', 15300, 0.98),
    (1, 'Commercial', 5100, 0.95),
    (3, 'Residential', 285, 0.97),
    (3, 'Commercial', 265, 0.85),
    (4, 'Residential', 445, 0.97),
    (5, 'Residential', 750, 0.97),
    (6, 'Residential', 565, 0.97),
    (7, 'Commercial', 90, 0.85),
    (8, 'Residential', 605, 0.97),
    (9, 'Commercial', 675, 0.85),
    (10, 'Residential', 490, 0.97),
    (10, 'Commercial', 80, 0.85),
    (11, 'Residential', 340, 0.97),
    (12, 'Residential', 15300, 0.98),
    (12, 'Commercial', 5280, 0.95),
    (13, 'Commercial', 40, 0.85),
    (14, 'Residential', 215, 0.97),
    (14, 'Commercial', 390, 0.85),
]
for b, kind, s_kva, pf in LOADS:
    p = s_kva * pf / 1e3
    q = s_kva * math.sqrt(1 - pf ** 2) / 1e3
    pp.create_load(net, bus[b], p_mw=p, q_mvar=q, const_z_p_percent=100.0, const_z_q_percent=100.0,
                   name="%s %d" % (kind, b))
