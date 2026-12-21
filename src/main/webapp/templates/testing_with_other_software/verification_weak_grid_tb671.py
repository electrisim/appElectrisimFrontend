"""Weak grid connection, voltage sensitivity: Electrisim verification template.

Worked example of CIGRE Technical Brochure 671 (WG B4.62, 2016), Appendix B, Table B.1:
a 100 MW plant at a connection point with a minimum short-circuit power of 300 MVA (SCR 3)
and X/R = 5, behind an infinite bus held at 1.0 pu. Power factor 0.95 at rated output,
so 100 % output is 95 MW and 31.22 Mvar (on a 100 MVA rating), 50 % output half of that.
The four operating points of Table B.1 are four copies of the same circuit, so one load flow
gives all four connection-point voltages:
  POC 1: 100 % output, exporting reactive power   (TB 671 exact: 1.113 pu)
  POC 2: 100 % output, importing reactive power   (0.881 pu)
  POC 3:  50 % output, exporting reactive power   (1.068 pu)
  POC 4:  50 % output, importing reactive power   (0.964 pu)
Grid impedance: |Z| = 1/3 pu on 100 MVA at 110 kV (Zbase 121 ohm) = 40.333 ohm,
R = |Z|/sqrt(26) = 7.910 ohm, X = 5 R = 39.550 ohm, entered as a 1 km line without capacitance.
The line is a grid equivalent, not a conductor: its end temperature is 20 degC, so the minimum
short-circuit case of the Weak Grid Connection study sees the same R as the load flow.
"""
import math
import pandapower as pp

net = pp.create_empty_network(name="Weak grid connection, TB 671 Appendix B", f_hz=50.0)
ZB = 110.0 ** 2 / 100.0
Z = ZB / 3.0
R = Z / math.sqrt(26.0)
X = 5.0 * R
PF = 0.95
S = 100.0
grid = pp.create_bus(net, 110.0, name="Infinite bus 110 kV", geodata=(6.0, 0.0))
pp.create_ext_grid(net, grid, vm_pu=1.0, va_degree=0.0, name="Infinite bus",
                   s_sc_max_mva=1e8, s_sc_min_mva=1e8, rx_max=0.2, rx_min=0.2)
cases = [("POC 1", 1.0, +1, "100 % export"), ("POC 2", 1.0, -1, "100 % import"),
         ("POC 3", 0.5, +1, "50 % export"), ("POC 4", 0.5, -1, "50 % import")]
for i, (name, level, sign, label) in enumerate(cases):
    b = pp.create_bus(net, 110.0, name=name, geodata=(i * 4.0, -4.0))
    pp.create_line_from_parameters(net, grid, b, length_km=1.0, r_ohm_per_km=R, x_ohm_per_km=X,
                                   c_nf_per_km=0.0, max_i_ka=1.0, endtemp_degree=20.0, name=f"Grid impedance {i + 1} (SCR 3, X/R 5)")
    p = S * level * PF
    q = sign * S * level * math.sqrt(1 - PF ** 2)
    pp.create_sgen(net, b, p_mw=p, q_mvar=q, sn_mva=S, name=f"Plant {i + 1}: {label}")
