(()=>{'use strict';
const T=Twin,$=id=>document.getElementById(id),num=(x,d=1)=>x.toFixed(d);
const configs=[
 ['ambientC','Mean ambient',10,45,1,' °C'],
 ['ambientSwingC','Daily ambient swing',0,12,1,' °C'],
 ['powerMW','Requested power',0,3.5,.1,' MW'],
 ['resistanceOhm','Equivalent resistance',.005,.035,.001,' Ω'],
 ['thermalKWhPerC','Thermal capacitance',12,48,1,' kWh/°C'],
 ['coolingKWPerC','Cooling conductance',0,8,.25,' kW/°C']
];
let state={...T.DEFAULTS,...T.PRESETS.desert},active=null,scheduled=0;
function controls(){
 $('sliders').replaceChildren();for(const [key,label,min,max,step,unit] of configs){
 const row=document.createElement('label');row.className='range-label';row.htmlFor='cfg-'+key;row.textContent=label;const out=document.createElement('output');out.id='out-'+key;row.append(out);
 const input=document.createElement('input');input.type='range';input.id='cfg-'+key;input.min=min;input.max=max;input.step=step;input.value=state[key];input.addEventListener('input',()=>{state[key]=Number(input.value);out.textContent=input.value+unit;queue()});
 out.textContent=input.value+unit;$('sliders').append(row,input);
 }}
function reset(){state={...T.DEFAULTS,...T.PRESETS[$('preset').value]};controls();queue()}
function card(label,value,unit,detail,cls=''){return '<article class="card"><div class="card-label">'+label+'</div><div class="value '+cls+'">'+value+' <small>'+unit+'</small></div><p>'+detail+'</p></article>'}
function render(){
 const controlled=T.simulate(state),passive=T.simulate(state,'passive'),mode=$('cooling').value,sel=mode==='controlled'?controlled:passive,other=mode==='controlled'?passive:controlled;
 const m=sel.metrics,ens=T.ensemble(state),delta=passive.metrics.peakTempC-controlled.metrics.peakTempC;
 active=sel;
 $('metrics').innerHTML=card('Peak temperature',num(m.peakTempC),'°C',num(delta,2)+' °C controlled vs passive difference','warm')+card('Cooling equivalent',num(m.coolingElectricKWh),'kWh','Idealized heat-rejection energy / COP','accent')+card('Equivalent full cycles',num(m.efc,3),'EFC',num(m.throughputMWh,2)+' MWh battery throughput')+card('Relative heat stress',num(m.thermalStress,3),'index','Temperature-weighted battery throughput');
 thermalChart(sel,other,ens);
 chart('power',sel.series,[{values:sel.series.map(x=>x.power),color:'#69d9cb',name:'Delivered MW'}],[-Math.max(1,state.powerMW*1.05),Math.max(1,state.powerMW*1.05)],'MW',{height:135,compact:true});
 chart('soc',sel.series,[{values:sel.series.map(x=>x.soc*100),color:'#efaa74',name:'SOC %'}],[0,100],'%',{height:135,compact:true});
 const sens=T.sensitivity(state),max=Math.max(.1,...sens.flatMap(x=>[Math.abs(x.low),Math.abs(x.high)]));
 const labels={ambientC:'Ambient',resistanceOhm:'Resistance',thermalKWhPerC:'Thermal mass',coolingKWPerC:'Heat rejection',powerMW:'Power demand'};
 $('sensitivity').innerHTML=sens.map(s=>{
 const l=Math.min(s.low,s.high),h=Math.max(s.low,s.high),a=Math.min(l,0),b=Math.max(h,0);
 return '<div class="sens-row"><span>'+labels[s.key]+'</span><div class="sens-track" aria-label="Change '+num(l)+' to '+num(h)+' degrees"><i class="sens-bar" style="left:'+ (50+a/max*48)+'%;width:'+(-a/max*48)+'%;background:#69d9cb"></i><i class="sens-bar" style="left:50%;width:'+(b/max*48)+'%;background:#efaa74"></i></div><span class="sens-number">'+(l>0?'+':'')+num(l)+' / '+(h>0?'+':'')+num(h)+'°</span></div>'}).join('');
 $('balance').innerHTML='<div class="balance-grid">'+[['Generated heat',num(m.heatKWh)+' kWh'],['Passive exchange',num(m.passiveKWh)+' kWh'],['Active exchange',num(m.activeKWh)+' kWh'],['Stored heat change',num(m.heatKWh-m.passiveKWh-m.activeKWh)+' kWh']].map(([l,v])=>'<div><strong>'+v+'</strong><span>'+l+'</span></div>').join('')+'</div><p>Maximum per-step numerical energy residual: <strong>'+m.maxResidualKWh.toExponential(2)+' kWh</strong> · Ensemble controlled peak P10–P90: <strong>'+num(ens.peakP10)+'–'+num(ens.peakP90)+' °C</strong> · Unserved/curtailed grid request: <strong>'+num(m.curtailedMWh,2)+' MWh</strong>.</p>';
}
function queue(){if(scheduled)cancelAnimationFrame(scheduled);scheduled=requestAnimationFrame(()=>{scheduled=0;render()})}
function thermalChart(sel,other,ens){
 const series=sel.series,values=[...series.map(x=>x.temperature),...series.map(x=>x.ambient),...other.series.map(x=>x.temperature),...ens.bands.flatMap(x=>[x.p10,x.p90])],min=Math.floor((Math.min(...values)-2)/5)*5,max=Math.ceil((Math.max(...values)+2)/5)*5;
 chart('thermal',series,[{values:series.map(x=>x.temperature),color:'#69d9cb',name:'Selected °C'},{values:other.series.map(x=>x.temperature),color:'#efaa74',dash:'7 5',name:'Comparison °C'},{values:series.map(x=>x.ambient),color:'#8fadc5',name:'Ambient °C'}],[min,max],'°C',{band:ens.bands,height:270});
}
function chart(id,series,lines,range,unit,opts={}){
 const W=800,H=opts.height||270,pad={l:51,r:17,t:14,b:30},w=W-pad.l-pad.r,h=H-pad.t-pad.b,last=series[series.length-1].t;
 const xx=t=>pad.l+t/last*w,yy=v=>pad.t+h-(v-range[0])/(range[1]-range[0])*h,points=values=>values.map((v,i)=>num(xx(series[i].t),2)+','+num(yy(v),2)).join(' ');
 let body='';const tickCount=opts.compact?2:4;
 for(let j=0;j<=tickCount;j++){const v=range[0]+j/tickCount*(range[1]-range[0]),y=yy(v);body+='<line class="grid" x1="'+pad.l+'" y1="'+y+'" x2="'+(pad.l+w)+'" y2="'+y+'"/><text x="'+(pad.l-8)+'" y="'+(y+4)+'" text-anchor="end">'+num(v,Math.abs(v)>=10?0:1)+unit+'</text>'}
 for(let x=0;x<=last;x+=6){let px=xx(x);body+='<line class="grid" x1="'+px+'" x2="'+px+'" y1="'+pad.t+'" y2="'+(pad.t+h)+'"/><text x="'+px+'" y="'+(H-9)+'" text-anchor="middle">'+x+'h</text>'}
 if(opts.band){const upper=points(opts.band.map(s=>s.p90)),lower=opts.band.map((s,i)=>num(xx(series[i].t),2)+','+num(yy(s.p10),2)).reverse().join(' ');body+='<polygon points="'+upper+' '+lower+'" fill="#69d9cb" fill-opacity=".12"/>'}
 for(const l of lines){body+='<polyline points="'+points(l.values)+'" fill="none" stroke="'+l.color+'" stroke-width="'+(opts.compact?2.5:2)+'" stroke-linejoin="round" stroke-linecap="round" '+(l.dash?'stroke-dasharray="'+l.dash+'"':'')+'/>'}
 body+='<line id="'+id+'-cursor" x1="0" x2="0" y1="'+pad.t+'" y2="'+(pad.t+h)+'" stroke="#d5eee8" stroke-width="1" visibility="hidden"/>';
 const container=$(id);container.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+id+' chart with time axis">'+body+'<rect class="tooltip-target" x="'+pad.l+'" y="'+pad.t+'" width="'+w+'" height="'+h+'" fill="transparent"/></svg><div class="chart-readout">Move over the chart to inspect values.</div>';
 const svg=container.querySelector('svg'),cursor=container.querySelector('line[id]'),rect=container.querySelector('rect.tooltip-target');
 rect.addEventListener('pointermove',ev=>{const box=svg.getBoundingClientRect(),x=(ev.clientX-box.left)/box.width*W,i=Math.max(0,Math.min(series.length-1,Math.round((x-pad.l)/w*(series.length-1)))),pos=xx(series[i].t);cursor.setAttribute('x1',pos);cursor.setAttribute('x2',pos);cursor.setAttribute('visibility','visible');container.querySelector('.chart-readout').textContent=num(series[i].t,2)+'h • '+lines.map(l=>l.name+': '+num(l.values[i],2)).join('  |  ')});
 rect.addEventListener('pointerleave',()=>cursor.setAttribute('visibility','hidden'));
}
$('preset').addEventListener('change',reset);$('reset').addEventListener('click',reset);$('cooling').addEventListener('change',queue);
$('export').addEventListener('click',()=>{if(!active)return;const header='hour,temperature_c,ambient_c,power_mw,soc,heat_kw,cooling_on,relative_stress';const rows=active.series.map(r=>[r.t,r.temperature,r.ambient,r.power,r.soc,r.heatKW,r.cooling?1:0,r.stress].map(x=>Number(x).toFixed(6)).join(','));const a=document.createElement('a'),url=URL.createObjectURL(new Blob([[header,...rows].join('\n')],{type:'text/csv'}));a.href=url;a.download='thermal-twin-synthetic.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
controls();render();
})();