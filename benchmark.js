const T=require('./model.js');
const cfg=T.PRESETS.desert,a=T.simulate(cfg),b=T.simulate(cfg,'passive'),e=T.ensemble(cfg);
const round=(v,d=3)=>Number(v.toFixed(d));
console.log(JSON.stringify({scenario:'desert',method:'analytic per step, 5 min',durationHours:a.p.hours,controlled:{peakC:round(a.metrics.peakTempC),stress:round(a.metrics.thermalStress),coolingElectricKWh:round(a.metrics.coolingElectricKWh),efc:round(a.metrics.efc)},passive:{peakC:round(b.metrics.peakTempC),stress:round(b.metrics.thermalStress)},deltaPeakC:round(b.metrics.peakTempC-a.metrics.peakTempC),stressDecreasePct:round(100*(1-a.metrics.thermalStress/b.metrics.thermalStress)),peakP10C:round(e.peakP10),peakP90C:round(e.peakP90),ensembleDraws:e.count,seed:e.seed,maxEnergyResidualKWh:a.metrics.maxResidualKWh},null,2));
