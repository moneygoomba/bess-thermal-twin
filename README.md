# BESS Thermal Twin

**An offline, interactive educational digital twin for battery energy storage thermal behavior.**

Explore the relationship between dispatch, heat generation, cooling, state of charge, and a transparent temperature-weighted cycling stress proxy. The dashboard turns a simplified energy-balance equation into a reproducible experiment rather than a static chart.

> Synthetic data and hypothetical model parameters only. Not a field-validated digital twin, a safety analysis, a life prediction, a cooling sizing tool, or an operating guide. No real plant data, settings, or client information.

## Try it

Open [index.html](index.html) directly in a modern browser. No installation, API, account, CDN, build tooling, or internet needed. Change ambient, resistance, power demand, thermal capacitance, or cooling conductance; switch between controlled and passive modes. Download the displayed trace as CSV.

The dashboard includes:

- Four scenario templates: desert, temperate, heatwave, and idle.
- State-of-charge-limited dispatch with a fixed nominal electrical equivalent.
- Closed-form five-minute thermal integration and an auditable energy balance.
- Seeded 48-draw sensitivity ensemble (pointwise P10–P90, not confidence limits or predictions).
- One-at-a-time parameter sensitivity and a cooling/passive counterfactual.
- Local interactive charts, a sample readout, and CSV export.

## Running the tests

Node.js 18+ is optional for validation. No third-party dependencies.

```sh
npm test
npm run benchmark
# or:
node --test test.js
node benchmark.js
```

The model is also usable as a CommonJS module:

```js
const twin = require('./model.js')
const controlled = twin.simulate(twin.PRESETS.desert)
const passive = twin.simulate(twin.PRESETS.desert, 'passive')
console.log(passive.metrics.peakTempC - controlled.metrics.peakTempC)
```

## Modeling assumptions

### Dispatch and SOC

There is one illustrative 5 MWh aggregate battery with fixed 1,000 V nominal voltage, 96% electrical efficiency, 10–90% SOC limits, and an artificial time-of-day power request. Positive power is grid discharge; negative power is charging. The solver first clips the requested grid power to the feasible SOC-energy bound. Internal battery power is approximated as grid discharge divided by fixed efficiency or grid charge magnitude multiplied by efficiency. Heat generation uses an equivalent resistance and battery-side current magnitude:

```text
I = |P_batt| × 10⁶ / V_nom
Q_gen = I² R / 1000                      [kW]
```

The current estimate and thermal model are pedagogical. Fixed electrical efficiency and I²R loss are not a jointly calibrated electrical model, and are not to be combined into a claimed real-world efficiency figure.

### Lumped RC heat balance

```text
C_th dT/dt = Q_gen - k_p (T - T_a) - k_a (T - T_c)
```

Temperature and ambient/coolant temperature are in °C, thermal capacitance C_th in kWh/°C, conductances k_p and k_a in kW/°C. k_a is zero for passive mode. Controlled mode follows hypothetical temperature hysteresis, with a fixed 22 °C coolant reference and constant effective COP of 3. The conditions are arbitrary model inputs, not suggested equipment settings.

For constant coefficients and a step of Δt hours, define total conductance K = k_p + k_a and mixed sink temperature T_s = (k_p T_a + k_a T_c) / K. Then

```text
T_eq = T_s + Q_gen / K
T(t + Δt) = T_eq + (T(t) - T_eq) exp(-K Δt / C_th)
```

For K=0, the model uses T(t + Δt) = T(t) + Q_gen Δt / C_th. Integrated sink exchange is calculated from the analytic solution, so the per-step numerical balance checks generated heat minus sink exchange against stored heat change. Passive heat exchange may be negative if ambient air is warmer than the battery. The equivalent cooling-electric energy is the modeled positive active heat exchange divided by the assumed COP; it omits pumps, controls, fans, standby, equipment cycling transients, and varying COP.

### Relative cycling stress — not predicted degradation

```text
EFC = Σ |P_batt| Δt / (2 × nominal MWh)
Relative heat stress = Σ ΔEFC × 2^((T_mid - 25) / 10)
```

This uncalibrated severity proxy weights equivalent full cycle throughput by illustrative temperature stress. The 2× per 10°C coefficient is a chosen teaching assumption, not a validated chemistry-specific aging law. The model does not predict capacity fade, remaining useful life, warranty eligibility, thermal runaway, or safe operating limits. Calendar aging, individual cells, SOC-dependent impedance, temperature-dependent parameters, cooling unit cycling, and actual vendor BMS behavior are outside scope.

### Uncertainty

The seeded ensemble varies ambient by ±2°C (uniform), resistance by ±20%, thermal capacitance by ±15%, coolant-side conductance by ±20%, independently. Its percentile band describes those chosen inputs only; no statistical claim is made about a real battery fleet. Sensitivity varies one input at a time while holding the others fixed.

Technical reference: NREL, *Battery Lifetime Analysis and Simulation Tool (BLAST) Documentation*, NREL/TP-5400-63246, [2015 report](https://www.nrel.gov/docs/fy15osti/63246.pdf), sections 2.1–2.2, for the general context of Joule heating and lumped thermal models. This is an independently implemented simplified teaching model, **not a reproduction or calibration of BLAST**.

## Reproducible benchmark

Run `node benchmark.js` on the default desert scenario (24 hours, five-minute steps, seed 2026):

| Metric | Controlled | Passive |
|---|---:|---:|
| Peak temperature | 34.241 °C | 38.736 °C |
| Temperature-weighted cycling index | 0.878 | 1.051 |
| Equivalent cooling-electric energy | 95.840 kWh | 0 kWh |
| Equivalent full cycles | 0.575 | 0.575 |

The controlled simulation reduces peak temperature by **4.496°C** and the illustrative cycling stress proxy by **16.396%** with the same battery throughput; this does **not** establish savings or useful-life improvement at any real site. For the 48 synthetic draws, the distribution of peak temperature has P10 = 32.659°C and P90 = 35.475°C. The maximum per-step balance residual is approximately 9.95 × 10⁻¹⁴ kWh (floating point error).

## Repository map

- `index.html`, `style.css`, `app.js`: self-contained interactive browser UI
- `model.js`: pure numerical solver, bounds, seeded ensemble, sensitivity
- `ui-smoke.js`: dashboard render and interaction logic smoke test (mock DOM; not browser layout QA)
- `test.js`: analytical invariants, validation, deterministic simulations, preset/model behavior
- `benchmark.js`: reproducible numerical benchmark

All charts describe synthetic experiments. Contributions welcome via issues or pull requests.
