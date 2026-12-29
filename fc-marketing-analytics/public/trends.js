import {stageNames,transitions,conversionAccount,aggregateMetrics,extract,analyze,shortDate,delta} from './analysis.js';
import {shift,ratio} from './model.js';

const rateNames=Object.fromEntries(Object.entries(transitions).map(([k,v])=>[k,v[2]]));
const titles={...stageNames,...rateNames,spend:'Investimento',cpp:'Custo por compra',leads:'Leads',messages:'Conversas',cpl:'CPL',ctr:'CTR',cpc:'CPC',clicks:'Cliques',conversions:'Conversões',cpa:'CPA',pageRate:'PageView → compra',landingRate:'Destino → compra',cartRate:'Carrinho → compra'};
const format=(n,k)=>n==null?'—':n.toLocaleString('pt-BR',{maximumFractionDigits:2,...(['cpp','spend','cpc','cpl','cpa'].includes(k)?{style:'currency',currency:unit}:{})})+(/Rate$|^ctr$/.test(k)?'%':'');
let unit='BRL';
const arrow=x=>x==null?'—':(x>0?'+':'')+format(x,'ctr');
const collect=(rows,platform)=>aggregateMetrics(rows.map(r=>extract(r,platform)));
function journey(x){
  const base=x.page!=null||x.landing==null?'page':'landing';
  const rates=[base+'ContentRate','contentCartRate','cartCheckoutRate','checkoutPaymentRate','paymentBuyRate'];
  return {base,steps:[base,'content','cart','checkout','payment','buys'],rates,summary:['cartPaymentRate',base+'Rate','cartRate','cpp']};
}
export function funnel(x){
  const {base,steps,rates,summary}=journey(x);
  const above=[...rates,...summary.slice(0,3)].some(k=>x[k]>100);
  const rows=steps.map((k,i)=>{
    const rate=rates[i-1],left=i*6,right=100-left;
    const path='M'+left+' 0H'+right+'L'+(right-6)+' 48H'+(left+6)+'Z';
    const shape='<svg viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true"><path d="'+path+'"/></svg>';
    return '<div class="funnelRow'+(x[k]==null?' missing':'')+'"><div class="funnelBand">'+shape+'<b>'+format(x[k],k)+'</b></div>'+
      '<div class="funnelLabel">'+stageNames[k]+'<small>'+ (i?titles[rate]:'Entrada do funil')+'</small></div>'+
      '<strong class="'+(x[rate]>100?'warn':'')+'">'+(i?format(x[rate],rate):'')+'</strong></div>';
  }).join('');
  return '<section class="panel stack"><div class="bar"><h2>Jornada de compra</h2><small>Meta Ads · Eventos atribuídos</small></div>'+
    '<div class="funnel"><div class="funnelRow"><small>Eventos</small><small>Etapa</small><small>Taxa</small></div>'+rows+'</div>'+
    '<div class="rateTiles">'+summary.map(k=>'<div><small>'+titles[k]+'</small><strong>'+format(x[k],k)+'</strong></div>').join('')+'</div>'+
    (above?'<p class="warn">Há mais eventos em uma etapa do que na anterior. Uma pessoa pode gerar vários eventos. Confira as repetições e a atribuição na Meta.</p>':'')+
    '<small>'+(base==='landing'?'PageView indisponível. A entrada usa visualizações da página de destino. ':'')+
    'ViewContent indica visualização de produto quando o evento está configurado na página do item. A largura indica a ordem das etapas. Cada taxa divide os eventos da etapa pelos da anterior. — indica dado ausente ou base zero.</small></section>';
}
export function funnelText(c){
  if(!c.events||!['cart','checkout','payment','buys'].some(k=>c.events[k]!=null))return '';
  const x=c.events,{steps,rates,summary}=journey(x);
  const lines=['','🛒 *Jornada de compra*'];
  steps.forEach((k,i)=>{
    if(x[k]==null)return;
    const rate=rates[i-1];
    lines.push('➡️ '+titles[k]+': '+format(x[k],k)+(x[rate]!=null?' ('+titles[rate]+': '+format(x[rate],rate)+')':''));
  });
  for(const k of summary.slice(0,3))if(x[k]!=null)lines.push('✅ '+titles[k]+': '+format(x[k],k));
  if([...rates,...summary.slice(0,3)].some(k=>x[k]>100))lines.push('As taxas comparam eventos. Uma pessoa pode realizar a mesma ação mais de uma vez.');
  return lines.join('\n');
}
export function overview(rows,currency){
  unit=currency;
  const meta=rows.filter(a=>a.platform==='Meta');
  if(!meta.length||!meta.every(a=>conversionAccount(a,a.now)))return '';
  return funnel(aggregateMetrics(meta.map(a=>a.now)));
}
export function reportPanel(accounts,currency){
  unit=currency;
  return accounts.map((a,i)=>{
    const x=a.summary??collect(a.current,a.platform);
    const title=a.name.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
    return '<section class="stack"><div class="bar"><h2>'+title+'</h2><small>'+a.platform+' Ads</small></div>'+
      (conversionAccount(a,x)?funnel(x):'')+
      '<div id="review-'+i+'" class="panel stack" role="status">Comparando custos e resultados…</div>'+
      '<div id="trend-'+i+'" class="panel stack"><p role="status">Carregando evolução diária…</p></div></section>';
  }).join('');
}
function comparison(el,columns,commerce){
  const [x,prior,week,month,quarter]=columns;
  const rows=['spend','cpc','ctr','clicks',...(commerce?['buys','cpp',...journey(x).rates,...journey(x).summary.slice(0,3)]:['leads','cpl','messages','conversions','cpa'])];
  const read=analyze(x,prior);
  const headline=read?titles[read.cost]+' '+arrow(read.change)+' ante o período anterior. '+(read.flag?'Variação de pelo menos 25%. Compare públicos e anúncios antes de mudar a verba.':'Variação abaixo de 25% no custo avaliado.'):'Sem volume comparável para classificar a variação de custo.';
  const notes=[week,month,quarter].map((b,i)=>{
    const r=analyze(x,b);
    return r?titles[r.cost]+' '+arrow(r.change)+' vs. '+['7 dias','mês','90 dias'][i]:null;
  }).filter(Boolean);
  el.innerHTML='<div class="bar"><h2>Antes de compartilhar</h2><small>Uso interno</small></div><p class="'+(read?.flag?'warn':'accent')+'">'+headline+'</p><p>'+notes.join(' · ')+'</p>'+
    '<div class="scroll" tabindex="0" role="region" aria-label="Comparação de períodos"><table><thead><tr><th>Métrica</th><th>Seleção</th><th>Anterior</th><th>7 dias</th><th>Mês atual</th><th>90 dias</th></tr></thead><tbody>'+
    rows.filter(k=>columns.some(c=>c[k]!=null)).map(k=>'<tr><td>'+titles[k]+'</td>'+columns.map(c=>'<td>'+format(c[k],k)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
    '<small>Referências até ontem, com possível sobreposição. Compare custos e taxas entre janelas de duração diferente. CPL = gasto total ÷ leads. A regra de 25% exige 10 resultados ou 30 cliques em cada período e não é um teste estatístico. — indica base ausente ou incompleta.</small>';
}
function plot(el,data,commerce){
  const available=[...(commerce?['buys','content',...Object.keys(rateNames),'cartRate','pageRate','landingRate','cart','checkout','payment','landing','page','cpp']:['leads','messages','conversions','cpl']),'clicks','spend','ctr','cpc'].filter(k=>data.some(d=>d[k]!=null));
  if(!available.length){el.textContent='Sem dados diários para estes dias.';return}
  el.innerHTML='<div class="bar"><h2>Evolução diária</h2><select aria-label="Métrica da evolução">'+available.map(k=>'<option value="'+k+'">'+titles[k]+'</option>').join('')+'</select></div><div class="daily"></div><small>Até 7 dias no fim do período selecionado · Passe o cursor, toque ou use as setas. Lacunas indicam dias sem informação.</small>';
  const selector=el.querySelector('select'),box=el.querySelector('.daily');
  function draw(){
    const k=selector.value,values=data.map(d=>d[k]),max=Math.max(...values,1);
    const point=(v,i)=>[42+i*516/Math.max(1,data.length-1),140-110*v/max];
    const line=values.map((v,i)=>v==null?'':(values[i-1]==null?'M':'L')+point(v,i).join(' ')).join(' ');
    box.innerHTML='<output aria-live="polite"></output><svg viewBox="0 0 600 178" aria-hidden="true">'+
      [30,85,140].map(y=>'<path stroke="var(--border)" stroke-dasharray="4 4" d="M14 '+y+'H586"/>').join('')+
      '<path stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" fill="none" d="'+line+'"/>'+
      data.map((d,i)=>{
        const v=values[i],[x,y]=point(v,i);
        return '<g data-at="'+i+'"><text x="'+x+'" y="164">'+shortDate(d.day)+'</text>'+(v==null?'<text x="'+x+'" y="91">—</text>':'<circle cx="'+x+'" cy="'+y+'" r="5"/><text class="dv" x="'+x+'" y="'+(y-13)+'">'+v.toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:1})+'</text>')+'<rect x="'+(x-42)+'" width="84" height="178" fill="transparent"/></g>';
      }).join('')+'</svg><input aria-label="Dia da evolução" type="range" min="0" max="'+(data.length-1)+'"><details><summary>Tabela diária</summary>'+data.map((d,i)=>'<div class="bar">'+shortDate(d.day)+'<b>'+format(values[i],k)+'</b></div>').join('')+'</details>';
    const slider=box.querySelector('input');
    const show=i=>{
      const txt=shortDate(data[i].day)+' · '+titles[k]+' · '+format(values[i],k);
      box.querySelector('output').textContent=txt;
      slider.value=i;slider.setAttribute('aria-valuetext',txt);
      box.querySelectorAll('g').forEach((g,j)=>g.classList.toggle('on',i===j));
    };
    slider.oninput=()=>show(+slider.value);
    box.onpointermove=box.onclick=e=>{const g=e.target.closest('[data-at]');if(g)show(+g.dataset.at)};
    show(data.length-1);
  }
  selector.onchange=draw;draw();
}
export async function explore(accounts,p,today,read,signal){
  for(const [i,a] of accounts.entries()){
    if(signal.aborted)return;
    const el=document.querySelector('#review-'+i),graph=document.querySelector('#trend-'+i);
    if(!el||!graph)continue;
    const x=a.summary??collect(a.current,a.platform),old=a.prior??collect(a.previous,a.platform);
    const commerce=conversionAccount(a,x);
    const end=shift(today,-1);
    const load=async(from,to)=>{
      if(from>to)return {};
      if(from===p[1]&&to===p[2])return x;
      try{return await read(a,from,to)}catch{return {}}
    };
    const refs=await Promise.all([load(shift(today,-7),end),load(today.slice(0,8)+'01',end),load(shift(today,-90),end)]);
    if(signal.aborted)return;
    comparison(el,[x,old,...refs],commerce);
    const days=[];
    for(let d=shift(p[2],-6);d<=p[2];d=shift(d,1))if(d>=p[1])days.push(d);
    const data=[];
    for(let j=0;j<days.length;j+=2){
      if(signal.aborted)return;
      data.push(...await Promise.all(days.slice(j,j+2).map(async d=>({...await load(d,d),day:d}))));
    }
    if(!signal.aborted)plot(graph,data,commerce);
  }
}
