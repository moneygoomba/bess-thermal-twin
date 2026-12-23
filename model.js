/* BESS thermal twin | synthetic, educational model; no field settings */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.Twin=api})(globalThis,function(){
'use strict';
const DEFAULTS={capacityMWh:5,voltageV:1000,resistanceOhm:0.016,thermalKWhPerC:24,passiveKWPerC:0.7,coolingKWPerC:3.5,cop:3,coolOnC:30,coolOffC:28,coolantC:22,ambientC:32,ambientSwingC:7,powerMW:2.1,initialSOC:0.55,initialTempC:28,minSOC:0.1,maxSOC:0.9,efficiency:0.96,dtHours:1/12,hours:24};
const PRESETS={desert:{ambientC:34,ambientSwingC:9,powerMW:2.4},temperate:{ambientC:20,ambientSwingC:6,powerMW:2.1},heatwave:{ambientC:41,ambientSwingC:6,powerMW:2.5},idle:{ambientC:30,ambientSwingC:5,powerMW:0}};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function params(input={}){const p={...DEFAULTS,...input};for(const [k,v] of Object.entries(p)){if(typeof v!=='number'||!Number.isFinite(v))throw new RangeError(k+' must be finite')}
 const positive=['capacityMWh','voltageV','thermalKWhPerC','cop','dtHours','hours','efficiency'];for(const k of positive)if(p[k]<=0)throw new RangeError(k+' must be positive');
 for(const k of ['resistanceOhm','passiveKWPerC','coolingKWPerC','ambientSwingC','powerMW'])if(p[k]<0)throw new RangeError(k+' must be nonnegative');
 if(p.efficiency>1||p.minSOC<0||p.maxSOC>1||p.minSOC>=p.maxSOC||p.initialSOC<p.minSOC||p.initialSOC>p.maxSOC||p.coolantC>=p.coolOffC||p.coolOffC>=p.coolOnC||p.hours/p.dtHours>20000)throw new RangeError('Invalid SOC, efficiency, temperature hysteresis or step count');
 return p;
}
/* Exact solution for constant Q, ambient and conductance during one step.
   integralDelta is the exact integral of (T - ambient) over dt, in degree-hours. */
function thermalStep(temp,ambient,heat,k,C,dt){
 if(k===0)return {temp:temp+heat*dt/C,integralDelta:(temp-ambient)*dt+heat*dt*dt/(2*C)};
 const x=k*dt/C, decay=Math.exp(-x), gain=-Math.expm1(-x), equilibrium=heat/k;
 return {temp:ambient+(temp-ambient)*decay+equilibrium*gain,
 integralDelta:equilibrium*dt+(temp-ambient-equilibrium)*gain*C/k};
}
function ambientAt(t,p){return p.ambientC+p.ambientSwingC*Math.sin(2*Math.PI*(t-9)/24)}
function demandAt(t,p){const h=((t%24)+24)%24;return p.powerMW*(h>=6&&h<10?-0.78:h>=16&&h<21?1:h>=11&&h<14?-0.45:0)}
function energyBound(request,soc,p,dt){
 // positive grid output, negative grid charging. Enforce SOC in energy space.
 const discharge=(soc-p.minSOC)*p.capacityMWh*p.efficiency/dt;
 const charge=(p.maxSOC-soc)*p.capacityMWh/(p.efficiency*dt);
 const power=clamp(request,-charge,discharge);
 const next=soc+(power>=0?-power/p.efficiency:-power*p.efficiency)*dt/p.capacityMWh;
 return {power,soc:clamp(next,p.minSOC,p.maxSOC)};
}
function simulate(input={},mode='controlled'){
 if(!['controlled','passive'].includes(mode))throw new RangeError('Unknown mode');
 const p=params(input);let t=0,temperature=p.initialTempC,soc=p.initialSOC,cooling=false,heatEnergy=0,passiveEnergy=0,activeEnergy=0,coolingElectric=0,throughput=0,curtailed=0,stress=0,peak=temperature,hotHours=0,maxResidual=0;
 const series=[{t,temperature,soc,ambient:ambientAt(0,p),power:0,heatKW:0,cooling:false,stress:0}];
 while(t<p.hours-1e-10){
 const dt=Math.min(p.dtHours,p.hours-t),mid=t+dt/2,ambient=ambientAt(mid,p),requested=demandAt(mid,p),bound=energyBound(requested,soc,p,dt),power=bound.power;
 if(mode==='controlled'){if(temperature>=p.coolOnC)cooling=true;else if(temperature<=p.coolOffC)cooling=false;/* hypothetical coolant-side exchange only */if(temperature<=p.coolantC)cooling=false}else cooling=false;
 // I approximation from grid-side magnitude, divided by efficiency for discharge.
 const batteryMW=power>=0?power/p.efficiency:-power*p.efficiency;
 const current=batteryMW*1e6/p.voltageV;
 const heat=current*current*p.resistanceOhm/1000;
 // Active conductance transfers heat to a hypothetical fixed-temperature coolant sink.
 const ka=cooling?p.coolingKWPerC:0,k=p.passiveKWPerC+ka, sink=k>0?(p.passiveKWPerC*ambient+ka*p.coolantC)/k:ambient, step=thermalStep(temperature,sink,heat,k,p.thermalKWhPerC,dt);
 const passiveQ=p.passiveKWPerC*(step.integralDelta+(sink-ambient)*dt),activeQ=ka*(step.integralDelta+(sink-p.coolantC)*dt);
 const prev=temperature; temperature=step.temp;soc=bound.soc;
 heatEnergy+=heat*dt;passiveEnergy+=passiveQ;activeEnergy+=activeQ;coolingElectric+=Math.max(0,activeQ)/p.cop;
 const e=batteryMW*dt;throughput+=e;curtailed+=Math.abs(requested-power)*dt;
 // Relative temperature severity, 2x per +10 C, normalized to 25 C; diagnostic only.
 const severity=Math.pow(2,((prev+temperature)/2-25)/10);stress+=severity*e/(2*p.capacityMWh);
 peak=Math.max(peak,temperature);
 if(prev>=p.coolOnC&&temperature>=p.coolOnC)hotHours+=dt;else if((prev-p.coolOnC)*(temperature-p.coolOnC)<0)hotHours+=dt*clamp((Math.max(prev,temperature)-p.coolOnC)/Math.abs(temperature-prev),0,1);
 maxResidual=Math.max(maxResidual,Math.abs(p.thermalKWhPerC*(temperature-prev)-(heat*dt-passiveQ-activeQ)));
 t+=dt;series.push({t,temperature,soc,ambient,power,heatKW:heat,cooling,stress});
 }
 return {p,mode,series,metrics:{peakTempC:peak,endTempC:temperature,endSOC:soc,heatKWh:heatEnergy,passiveKWh:passiveEnergy,activeKWh:activeEnergy,coolingElectricKWh:coolingElectric,throughputMWh:throughput,efc:throughput/(2*p.capacityMWh),thermalStress:stress,curtailedMWh:curtailed,hotHours,maxResidualKWh:maxResidual}};
}
function percentile(values,q){const s=[...values].sort((a,b)=>a-b),i=(s.length-1)*q,j=Math.floor(i);return s[j]+(s[Math.min(j+1,s.length-1)]-s[j])*(i-j)}
function rng(seed){let n=seed>>>0;return ()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}}
function ensemble(input={},count=48,seed=2026){
 if(!Number.isInteger(count)||count<2||count>250)throw new RangeError('ensemble size 2–250');
 const p=params(input),r=rng(seed),runs=[];for(let i=0;i<count;i++){runs.push(simulate({...p,ambientC:p.ambientC+(r()*4-2),resistanceOhm:p.resistanceOhm*(0.8+0.4*r()),thermalKWhPerC:p.thermalKWhPerC*(0.85+0.3*r()),coolingKWPerC:p.coolingKWPerC*(0.8+0.4*r())}))}
 const bands=runs[0].series.map((s,j)=>({t:s.t,p10:percentile(runs.map(x=>x.series[j].temperature),.1),p50:percentile(runs.map(x=>x.series[j].temperature),.5),p90:percentile(runs.map(x=>x.series[j].temperature),.9)}));
 return {count,seed,bands,peakP10:percentile(runs.map(x=>x.metrics.peakTempC),.1),peakP90:percentile(runs.map(x=>x.metrics.peakTempC),.9),stressP10:percentile(runs.map(x=>x.metrics.thermalStress),.1),stressP90:percentile(runs.map(x=>x.metrics.thermalStress),.9)};
}
function sensitivity(input={}){const p=params(input),base=simulate(p).metrics.peakTempC;return ['ambientC','resistanceOhm','thermalKWhPerC','coolingKWPerC','powerMW'].map(key=>{let delta=key==='ambientC'?2:Math.abs(p[key])*.2;const low=simulate({...p,[key]:p[key]-delta}).metrics.peakTempC,high=simulate({...p,[key]:p[key]+delta}).metrics.peakTempC;return {key,low:low-base,high:high-base,delta}})}
return {DEFAULTS,PRESETS,params,thermalStep,ambientAt,demandAt,energyBound,simulate,ensemble,sensitivity,percentile};
});
