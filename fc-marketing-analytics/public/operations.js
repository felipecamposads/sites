import {pace,windowFor,shortDate,estimate,extract} from './analysis.js';
import {num,ratio,shift} from './model.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fmt=n=>n==null?'—':n.toLocaleString('pt-BR',{maximumFractionDigits:2});
const money=(a,n)=>n==null?'—':n.toLocaleString('pt-BR',{style:'currency',currency:a.currency});
const option=(key,label,value)=>'<option value="'+esc(key)+'" '+(String(value)===String(key)?'selected':'')+'>'+esc(label)+'</option>';
const days=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const kind={pre:'Pré-pago',post:'Pós-pago',card:'Cartão'};
const controls=(key,title,opts,v)=>'<label>'+title+'<select name="'+key+'">'+Object.entries(opts).map(([k,t])=>option(k,t,v)).join('')+'</select></label>';
const field=(key,title,v,extra='')=>'<label>'+title+'<input name="'+key+'" value="'+esc(v)+'" '+extra+'></label>';
const moneyInput='type="number" min="0" step="0.01"';
const card=(name,v)=>'<div><small>'+name+'</small><strong>'+esc(v)+'</strong></div>';
export function planForm(a,item,today){
  const p=item.plan||{};
  return '<p>'+esc(a.name)+' · '+a.platform+' · '+esc(a.currency)+'</p>'+
    controls('kind','Pagamento',kind,p.kind)+controls('frequency','Ciclo de investimento',{week:'Semanal',month:'Mensal'},p.frequency||'month')+
    field('budget','Orçamento do ciclo',p.budget,moneyInput+' required')+
    controls('reset','Início do ciclo semanal (dia do crédito)',days,p.reset??3)+
    controls('reminder','Lembrete semanal de boleto',{'':'Sem lembrete',...days},p.reminder??'')+
    field('balance','Saldo pré-pago confirmado no início do dia',p.balance,moneyInput)+
    field('asOf','Data do saldo informado',p.asOf||today,'type="date" max="'+today+'" min="'+shift(today,-90)+'"')+
    field('limit','Teto de mídia no cartão por ciclo',p.limit,moneyInput)+
    '<small>Use o saldo de abertura já com o crédito. Atualize a data e o valor após cada recarga. O teto de mídia não é o limite disponível no cartão.</small>';
}
export function planFields(form){
  const toggle=()=>{
    for(const [name,show] of Object.entries({balance:form.elements.kind.value==='pre',asOf:form.elements.kind.value==='pre',limit:form.elements.kind.value==='card',reset:form.elements.frequency.value==='week'})){
      const input=form.elements[name];input.disabled=!show;input.closest('label').hidden=!show;
    }
    form.elements.asOf.required=form.elements.balance.value!=='';
  };
  form.oninput=toggle;toggle();
}
export async function getPace(a,plan,today,read){
  if(!plan)return null;
  const {start,elapsed}=windowFor(plan,today),end=shift(today,-1);
  const spend=async d=>{
    if(d===today)return 0;
    if(!d||d<shift(today,-90)||d>today)return null;
    try{return (await read(a,d,end)).spend??null}catch{return null}
  };
  const [spent,last7,debit]=await Promise.all([spend(start),spend(shift(today,-7)),plan.kind==='pre'&&num(plan.balance)!=null?spend(plan.asOf):null]);
  return {...pace(plan,today,spent,last7,debit),spent,last7};
}
export function financialCards(rows,records,today){
  const dates=[];
  const cards=rows.map(a=>{
    const plan=records[a.key]?.plan,b=a.pacing;
    const head='<div class="bar"><h3>'+esc(a.name)+' · '+a.platform+'</h3><button data-plan="'+esc(a.key)+'">'+(plan?'Editar plano':'Definir plano')+'</button></div>';
    if(!plan||!b)return '<article class="notice">'+head+'<p>Sem orçamento por conta</p></article>';
    const cash=v=>money(a,v);
    const reminder=plan.reminder!==''&&plan.reminder!=null?Number(plan.reminder):null;
    if(reminder!=null)dates.push({weekday:reminder,reason:'boleto'});
    if(b.days!=null&&b.days<365)dates.push({date:shift(today,Math.max(0,Math.floor(b.days)-2)),reason:'saldo'});
    if(b.alerts.length)dates.push({date:today,reason:'ritmo'});
    if(b.remaining>0&&b.daily>0&&b.remaining/b.daily<=b.length-b.elapsed)dates.push({date:shift(today,Math.max(0,Math.floor(b.remaining/b.daily)-2)),reason:'ritmo'});
    const pct=ratio(b.spent,num(plan.budget),100);
    return '<article class="notice stack">'+head+'<p>'+kind[plan.kind]+' · '+(plan.frequency==='week'?'Semanal':'Mensal')+' · '+shortDate(b.start)+' a '+shortDate(b.end)+(reminder!=null?' · Boleto toda '+days[reminder].toLowerCase():'')+'</p>'+
      '<div class="bar"><strong>'+cash(b.spent)+' de '+cash(num(plan.budget))+'</strong><span>'+(pct==null?'Sem base':fmt(pct)+'% usado')+'</span></div>'+
      (pct==null?'':'<progress aria-label="Consumo do plano" value="'+Math.min(pct,100)+'" max="100"></progress>')+
      '<div class="rateTiles">'+card('Previsto até ontem',cash(b.target))+card('Média por dia',cash(b.daily))+card('Projeção do ciclo',cash(b.projected))+card('Orçamento restante',cash(b.remaining))+card('Disponível por dia',cash(b.safe))+
      (plan.kind==='pre'?card('Saldo estimado',cash(b.estimated))+card('Autonomia',b.days==null?'—':fmt(b.days)+' dias')+'<small>Base informada em '+esc(plan.asOf)+' · '+cash(num(plan.balance))+'</small>':plan.kind==='card'?card('Teto de mídia',cash(num(plan.limit))):'')+'</div>'+
      b.alerts.map(t=>'<p class="warn">'+t+'</p>').join('')+
      (b.spent==null?'<small>Leitura do ciclo indisponível.</small>':'')+'</article>';
  }).join('');
  return {dates,html:'<section class="panel stack"><h2>Ritmo por conta</h2><p>Ciclo vigente até ontem, independente do filtro de análise. Autonomia estimada pelo gasto dos últimos 7 dias ou pela média do ciclo. Confira o saldo na plataforma.</p>'+
    '<details><summary>Alertas no Chrome</summary><p>Baixe e extraia a extensão. Em chrome://extensions, ative o modo do desenvolvedor e clique em Carregar sem compactação. Escolha a pasta extraída, recarregue este painel e sincronize. Só datas e tipos de lembrete ficam na extensão. As projeções são atualizadas ao abrir o Financeiro. Refaça a sincronização após alterar planos.</p><div class="row"><a class="cta" download href="/fc-alertas-v03.zip">Baixar extensão</a><button id="schedule">Sincronizar lembretes</button></div></details>'+cards+'</section>'};
}
export function testForm(a){
  return '<p>'+esc(a.name)+' · Informe usuários únicos de grupos independentes no mesmo intervalo.</p>'+
    field('hypothesis','Hipótese','','required maxlength="250"')+field('metric','Evento de sucesso','','required maxlength="120"')+
    '<div class="profile-fields">'+field('start','Início','','type="date" required')+field('end','Fim','','type="date" required')+'</div>'+
    ['A','B'].map(g=>'<fieldset class="report-fields"><legend>'+g+(g==='A'?' · Controle':' · Variante')+'</legend>'+
    field(g,'Criativo ou grupo','','required maxlength="150"')+field(g+'n','Usuários expostos','','type="number" min="1" step="1" required')+
    field(g+'x','Usuários que converteram','','type="number" min="0" step="1" required')+field(g+'spend','Investimento em '+a.currency,'',moneyInput+' required')+'</fieldset>').join('')+
    '<label class="row"><input type="checkbox" name="random">Distribuição aleatória, sem sobreposição</label><label>Aprendizado e próximo passo<textarea required name="note" maxlength="1600"></textarea></label>';
}
export function study(t){
  const ab=estimate({n:+t.An,x:+t.Ax},{n:+t.Bn,x:+t.Bx});
  if(!ab||t.start>t.end)return null;
  const days=1+(Date.parse(t.end)-Date.parse(t.start))/86400000;
  const status=!t.random?'Comparação observacional. Sem inferência causal.':ab.low==null?'Amostra insuficiente para o intervalo aproximado.':ab.low<=0&&ab.high>=0?'Inconclusivo. O intervalo inclui zero.':ab.low>0?'Evidência favorável à variante.':'Evidência favorável ao controle.';
  return {...ab,days,status};
}
function history(a,t){
  const r=study(t);if(!r)return '';
  return '<article class="notice stack"><h3>'+esc(t.hypothesis)+'</h3><small>'+esc(a.name)+' · '+esc(t.metric)+' · '+esc(t.start)+' a '+esc(t.end)+' · '+r.days+' dias</small>'+
    ['A','B'].map(g=>'<div><b>'+g+' · '+esc(t[g])+'</b><p>'+esc(t[g+'x'])+' de '+esc(t[g+'n'])+' · '+fmt(100*r['p'+g.toLowerCase()])+'% · '+money(a,+t[g+'spend'])+'</p></div>').join('')+
    '<p>Diferença B − A de '+fmt(100*r.diff)+' p.p.'+(t.random&&r.low!=null?' · IC 95% aproximado de '+fmt(100*r.low)+' a '+fmt(100*r.high)+' p.p.':'')+'</p><b>'+r.status+'</b><p>'+esc(t.note)+'</p></article>';
}
export function experiments(rows,records){
  return '<section class="panel stack"><h2>Testes e aprendizados</h2><p>Compare controle e variante por taxa de conversão. O intervalo normal de 95% exige pelo menos 10 sucessos e 10 não conversões por grupo, amostras independentes e avaliação no prazo definido.</p>'+
    rows.map(a=>'<div class="bar"><b>'+esc(a.name)+' · '+a.platform+'</b><button data-study="'+esc(a.key)+'">Registrar teste</button></div>'+
    (records[a.key]?.tests||[]).map(t=>history(a,t)).join('')).join('')+'</section>';
}
export function creativeView(a,rows,goal){
  const data=rows.map(r=>({...extract(r,'Meta'),label:r.ad_name||r.ad_id,campaign:r.campaign_name}));
  const chosen=goal||['buys','leads','messages','clicks'].find(k=>data.some(d=>d[k]>0))||'clicks';
  const ranked=data.filter(d=>d[chosen]!=null).sort((a,b)=>b[chosen]-a[chosen]||(ratio(a.spend,a[chosen])??Infinity)-(ratio(b.spend,b[chosen])??Infinity));
  const max=Math.max(1,...ranked.map(d=>d[chosen]));
  return '<div class="bar"><h3>'+esc(a.name)+'</h3><select data-goal="'+esc(a.key)+'" aria-label="Ordenar anúncios">'+Object.entries({buys:'Compras',leads:'Leads',messages:'Conversas',clicks:'Cliques'}).map(([k,t])=>option(k,t,chosen)).join('')+'</select></div>'+
    '<p>Ordenado por volume atribuído no período. Compare custos e investimento. Um anúncio não equivale a um teste controlado.</p>'+
    (ranked.slice(0,20).map((d,i)=>'<div class="notice"><div class="bar"><b>'+(i+1)+' · '+esc(d.label)+'</b><strong>'+fmt(d[chosen])+' resultados</strong></div><progress max="'+max+'" value="'+d[chosen]+'" aria-label="Resultados"></progress><small>'+esc(d.campaign)+' · Gasto '+money(a,d.spend)+' · Custo por resultado '+money(a,ratio(d.spend,d[chosen]))+'</small></div>').join('')||'<p>Sem eventos para esta métrica.</p>')+
    '<small>'+ranked.length+' de '+data.length+' anúncios com a métrica informada. Exibição limitada aos 20 primeiros.</small>';
}
