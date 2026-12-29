import {friday,buildGroups,compose,labels,setAction} from './report.js';
import {metrics,period,shift,slice,total,ratio,signals} from './model.js';
import {extract,aggregateMetrics} from './analysis.js';
import {overview,reportPanel,explore} from './trends.js';
import {planForm,planFields,getPace,financialCards,experiments,testForm,study,creativeView} from './operations.js';
const opsKey='fc.ops.v3';
let records={},dates=[],stored=null;
const $=s=>document.querySelector(s), app=$('#app'), editor=$('#editor');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const titles=['Visão geral','Clientes','Financeiro','Campanhas','Inteligência','Relatórios'];
const paths=['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M15 21v-2a6 6 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 4 0 7 M17 14q5 1 4 7','M21 8H4a2 2 0 0 1 0-4h14v4 M2 6v12q0 2 2 2h17V8 M21 12h-6v4h6','M3 10l14-6v16L3 14z M5 15l2 6h3l-1-5 M21 9v6','M12 2Q12 12 2 12Q12 12 12 22Q12 12 22 12Q12 12 12 2 M19 2v5 M16.5 4.5h5','M5 3h10l4 4v14H5z M9 11h6 M9 15h6','M3 4h18v16H3z M9 4v16','M20 12a8 8 0 1 1-2-5l2 2 M20 3v6h-6','M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11z','M10 4H3v16h7 M9 12h12l-5-5 M21 12l-5 5','M4 12h16m-6-6 6 6-6 6'];
const icon=i=>'<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"><path d="'+paths[i]+'"/></svg>';
const brand='<div class="brand"><svg class="logo" width="30" height="30" viewBox="0 0 30 30" fill="currentColor" aria-hidden="true"><path d="M0 25 10 5h7L7 25zm10 0L20 5h7L17 25zm10 0 6-12h4l-6 12z"/></svg><span>FC Analytics</span></div>';
const btn=(id,label,i)=>'<button class="link" id="'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(i)+'<span>'+label+'</span></button>';
const mobile=matchMedia('(max-width:850px)');
let page=0, platform='', client='', mode='friday',currency='BRL',level='campaign',day,p,accounts=[],clients=[],warnings=[],generation=0,busy=false,sort='spend',dir=-1,search='',timer,report='';
let compact=mobile.matches;
const fmt=(v,k='')=>v==null?'—':v.toLocaleString('pt-BR',{maximumFractionDigits:2,...(['spend','cpc','cpl','cpm','cpa','money'].includes(k)?{style:'currency',currency}: {})})+(k==='ctr'?'%':k==='roas'?'×':'');
const money=v=>fmt(v,'money'),date=d=>d.split('-').reverse().join('/');
const change=(a,b)=>b>0&&a!=null?((a>b?'+':'')+fmt((a/b-1)*100)+'%'):'Sem base';
function toast(t){clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',3800)}
function login(unavailable=false){
  controller?.abort();
  clearTimeout(timer);
  $('#toast').textContent='';
  generation++; accounts=[];clients=[];records={};dates=[];stored=null;report="";reportGroups=[];loaded=false;vault=false;editor.close();editor.innerHTML='';
  const prompt=unavailable
    ? '<p role="status" class="notice">O login com Auth0 ainda não foi configurado neste ambiente.</p><button class="cta" id="retry">Verificar novamente</button>'
    : '<a class="cta" href="/api/session?action=login">Entrar com Auth0 '+icon(10)+'</a>';
  const reason=unavailable?null:new URLSearchParams(location.search).get('login');
  app.innerHTML='<main class="login"><div>'+brand+'<h1>Marketing<br>Analytics<span class="accent">.</span></h1><p>Investimento e desempenho das suas contas Meta Ads e Google Ads em um só lugar.</p>'+prompt+'<br><small>'+(reason==='config'?'Login web ainda não configurado neste domínio.':reason?'Acesso não autorizado. Tente entrar novamente.':'Acesso restrito · Somente leitura')+'</small></div><svg class="art" aria-hidden="true" viewBox="0 0 480 440">'+Array.from({length:44},(_,i)=>'<path d="M10 '+(390-i*3)+' C170 '+(420-i*8)+' 260 '+(135+i*6)+' 455 '+(18+i*6)+'" stroke="currentColor" opacity="'+(.35+i/75)+'" stroke-width="2" fill="none"/>').join('')+'</svg></main>';
}
async function api(action,data={},signal){
  const r=await fetch('/api/dashboard',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})});
  if(signal?.aborted)throw Error();
  if([401,403].includes(r.status)){login(r.status===403);throw Error()}
  if(!r.ok)throw Error();
  return r.json();
}
const owner=a=>clients.find(c=>c.keys.includes(a.key));
const name=a=>owner(a)?.name||a.name;
const filtered=()=>accounts.filter(a=>(!platform||a.platform===platform)&&(!client||owner(a)?.id===client||a.key===client)&&a.currency===currency);
const amount=a=>a.now.spend;
const storageKey='fc.portfolio.v1';
let aggregate=false;
let vault=false,loaded=false,controller;
async function restore(signal){
  if(loaded)return;
  const data=await api('open',{payload:localStorage.getItem(storageKey)},signal);
  if(signal.aborted)return;
  vault=data.enabled;
  clients=Array.isArray(data.clients)?data.clients:[];
  stored=localStorage.getItem(opsKey);
  if(stored&&vault){
    const state=await api('open',{payload:stored},signal);
    if(signal.aborted)return;
    if(state.clients?.version!==3)throw Error();
    records=state.clients.accounts;
  }
  loaded=true;
}
async function sync(discover=false){
  const g=++generation;
  controller?.abort();controller=new AbortController();
  const signal=controller.signal;
  busy=true;
  if(discover){
    app.innerHTML='<main role="status">Verificando contas autorizadas…</main>';
    try{
      const status=await fetch('/api/session?action=status',{signal,cache:'no-store'});
      if(!status.ok)throw Error();
      const config=await status.json();
      const {configured}=config;
      aggregate=!!config.aggregate;
      if(g!==generation)return;
      if(!configured)return login(true);
      const data=await api('discover',{},signal);
      if(g!==generation)return;
      try{await restore(signal)}
      catch{
        if(g!==generation||signal.aborted)return;
        vault=false;loaded=true;
        toast('Não foi possível abrir a carteira deste navegador. Alterações serão temporárias.');
      }
      if(g!==generation)return;
      warnings=data.filter(x=>x.error||x.truncated).map(x=>x.platform+(x.error?' indisponível':' com descoberta parcial'));
      accounts=data.flatMap(x=>(x.accounts||[]).map(a=>{
        const status=x.platform==='Meta'?a.account_status:a.status;
        return {key:x.platform+a.id,id:a.id,platform:x.platform,name:a.name||a.id,currency:a.currency||'',
          active:status===1||status==='ENABLED',blocked:status!=null&&status!==1&&status!=='ENABLED',status};
      }));
      if(!accounts.some(a=>a.currency===currency))currency=accounts[0]?.currency||'';
      if(client&&!clients.some(c=>c.id===client)&&!accounts.some(a=>a.key===client))client='';
    } catch {if(g===generation)app.innerHTML='<main>Falha na conexão. <button id="retry">Tentar novamente</button></main>';return}
  }
  day=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
  p=mode==='friday'?friday(day):period(mode,day);
  if(page===5){
    report='';reportGroups=[];
    if(!client){busy=false;render();return}
  }
  const cache=new Map();
  const read=(a,since,until)=>{
    const key=[a.key,since,until].join('|');
    if(!cache.has(key))cache.set(key,api('metrics',{id:a.id,platform:a.platform,since,until,level:'account'},signal).then(data=>{
      if(data.truncated||!Array.isArray(data.rows))throw Error();
      return aggregateMetrics(data.rows.map(x=>extract(x,a.platform)));
    }));
    return cache.get(key);
  };
  const queue=filtered();
  if(!p||!queue.length){busy=false;render();return}
  let done=0;
  render();
  const worker=async()=>{
    while(queue.length&&g===generation){
      const a=queue.shift(), params={platform:a.platform,id:a.id,since:p[0],until:p[2],start:p[1],previousEnd:p[3]?shift(p[0],p[3]-1):shift(p[1],-1),level:page===3?level:'daily'};
      a.pacing=null;a.creatives=null;a.failed=false;a.finance=null;a.rows=[];a.now={};a.old={};
      try {
        if(page===5){
          const campaigns=async(since,until)=>{
            const data=await api('metrics',{platform:a.platform,id:a.id,level:'campaign',since,until,report:true},signal);
            if(data.truncated||!Array.isArray(data.rows))throw Error();
            return data.rows;
          };
          const [current,previous,summary,prior]=await Promise.allSettled([campaigns(p[1],p[2]),campaigns(p[0],params.previousEnd),read(a,p[1],p[2]),read(a,p[0],params.previousEnd)]);
          if(g!==generation)return;
          a.summary=summary.value;a.prior=prior.value;
          if(g!==generation)return;
          a.current=current.value||[];
          a.previous=previous.value||[];
          a.failed=current.status==='rejected';
          a.missingOld=previous.status==='rejected';
        }else{
        if(page===3)params.since=p[1];
        const result=!aggregate&&page!==3&&Number(mode)>45?
          await Promise.all([api('metrics',{...params,until:params.previousEnd},signal),api('metrics',{...params,since:p[1]},signal)]).then(([b,c])=>({rows:[...b.rows,...c.rows],truncated:b.truncated||c.truncated})):
          await api('metrics',params,signal);
        if(g!==generation)return;
        if(result.truncated)throw Error();
        if(result.periods){
          const calc=rows=>aggregateMetrics(rows.map(x=>extract(x,a.platform)));
          a.old=calc(result.periods[0]);
          a.now=calc(result.periods[1]);
        }else{
        a.rows=result.rows.map(x=>extract(x,a.platform));
        if(page!==3){a.now=aggregateMetrics(a.rows.filter(x=>x.date>=p[1]));a.old=slice(a.rows,p,true)}
        }
        }
      }catch{a.failed=true}
      if(g!==generation)return;
      if(page===2&&a.platform==='Meta')try{a.finance=await api('finance',params,signal)}catch{}
      if(g!==generation)return;
      if(page===2&&records[a.key]?.plan)a.pacing=await getPace(a,records[a.key].plan,day,read);
      if(page===4&&filtered().length===1&&a.platform==='Meta')try{
        const data=await api('metrics',{...params,since:p[1],level:'ad'},signal);
        if(!data.truncated)a.creatives=data.rows;
      }catch{}
      if(g===generation&&$('#progress'))$('#progress').textContent='Consultando contas… '+(++done)+' de '+filtered().length;
    }
  };
  await Promise.all(Array.from({length:Math.min(4,queue.length)},worker));
  if(g===generation){
    busy=false;render();
    if(page===5&&$('#review-0'))explore(filtered(),p,day,read,signal).catch(()=>{
      if(!signal.aborted)toast('Não foi possível concluir a análise diária.');
    });
  }
}
function select(id,label,options,current){
  return '<select id="'+id+'" aria-label="'+label+'">'+options.map(([k,v])=>'<option value="'+esc(k)+'" '+(current===k?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
}
const card=(label,value,note)=>'<div><small>'+label+'</small><strong class="big">'+value+'</strong><small>'+note+'</small></div>';
const panel=(title,body,action='')=>'<section class="panel"><div class="bar"><h2>'+title+'</h2>'+action+'</div>'+body+'</section>';
function render(){
  app.className=compact?'compact':'';
  const rows=filtered(), currencies=[...new Set(accounts.map(a=>a.currency))];
  const eligible=accounts.filter(a=>a.currency===currency&&(!platform||platform===a.platform));
  const group=(label,items)=>items.length?'<optgroup label="'+label+'">'+items.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(a=>{
    const key=a.key||a.id;
    return '<option value="'+esc(key)+'" '+(client===key?'selected':'')+'>'+esc(a.name)+'</option>';
  }).join('')+'</optgroup>':'';
  const choices='<div class="segmented" role="group" aria-label="Plataforma">'+['','Meta','Google'].map(k=>'<button data-platform="'+k+'" aria-pressed="'+(platform===k)+'">'+(k?k+' Ads':'Todas')+'</button>').join('')+'</div>'+
    '<select id="client" aria-label="Cliente"><option value="">'+(page===5?'Selecione o cliente':'Todos os clientes')+'</option>'+
    ['Meta','Google'].map(k=>group(k+' Ads',eligible.filter(a=>a.platform===k))).join('')+
    group('Clientes vinculados',clients.filter(c=>eligible.some(a=>c.keys.includes(a.key))))+'</select>';
  const menu=titles.map((s,i)=>'<button data-page="'+i+'" title="'+s+'" aria-label="'+s+'" '+(page===i?'class="active" aria-current="page"':'')+'>'+icon(i)+'<span>'+s+'</span></button>').join('');
  const range=p?date(p[1])+' – '+date(p[2])+(page===3?'':'  ·  Comparado a '+date(p[0])+' – '+date(p[3]?shift(p[0],p[3]-1):shift(p[1],-1))):'Nenhum dia fechado neste mês.';
  app.innerHTML='<aside>'+brand+'<nav>'+menu+'</nav><footer>'+btn('theme','Alternar tema',8)+'<form method="post" action="/api/session?action=logout">'+btn('logout','Sair',9)+'</form></footer></aside><main><header class="bar"><div class="row"><button id="menu" aria-label="Alternar menu" aria-expanded="'+!compact+'">'+icon(6)+'</button><h1>'+titles[page]+'</h1></div><button class="row" id="refresh">'+icon(7)+' Atualizar</button></header><div class="filters">'+
    choices+
    select('mode','Período',[['friday','Relatório semanal · sex a qui'],['7','Últimos 7 dias'],['30','Últimos 30 dias'],['60','Últimos 60 dias'],['90','Últimos 3 meses · 90 dias'],['month','Mês atual · até ontem'],['last','Mês anterior']],mode)+
    (currencies.length>1?select('currency','Moeda',currencies.map(x=>[x,x||'Sem moeda']),currency):'')+
    (page===3?select('level','Nível',aggregate?[['campaign','Campanhas'],...(platform==='Meta'?[['ad','Anúncios']]:[])]:[['campaign','Campanhas'],['adset','Conjuntos / grupos'],['ad','Anúncios']],level):'')+'</div><div class="stack"><p>'+range+' · '+esc(currency||'Moeda ausente')+'</p>'+
    warnings.map(x=>'<p class="warn">'+x+'. Consulte novamente.</p>').join('')+
    (page===5&&!client?panel('Mensagem para WhatsApp','<p>Selecione um cliente ou uma conta para gerar o relatório. A semana fecha na quinta-feira.</p>'):busy?'<div class="panel" role="status" id="progress">Consultando contas…</div>':page===1?customers(rows):!p||!rows.length||!currency?'<p>Nenhuma conta com moeda e período disponíveis para este filtro.</p>':content(rows))+'</div></main>';
  if($('#plot'))chart(rows);
  if($('#body'))fill();
  if($('#message'))$('#message').value=report;
}
function content(rows){
  const alerts=rows.map(a=>[a,signals(a)]).filter(x=>x[1]).sort((a,b)=>a[1][0]-b[1][0]);
  const list=n=>alerts.slice(0,n).map(([a,[,title,tip]])=>'<div class="notice"><button class="plain" data-account="'+esc(a.key)+'">'+esc(a.name)+' · '+a.platform+'</button><p class="warn">'+title+'</p><p>'+tip+'</p></div>').join('')||'<p class="notice">Sem alertas pelas regras atuais.</p>';
  const partial=rows.some(a=>a.failed)?'<p class="warn">Há consultas incompletas. Atualize antes de consolidar os resultados.</p>':'';
  if(page===3)return partial+grid()+'<small>Meta usa compras para conversões e a ação lead para leads. Google usa as conversões configuradas e o valor de conversão por custo. Compare apenas objetivos equivalentes. Alcance não é somado.</small>';
  if(page===4)return partial+panel('Desempenho dos anúncios','<div id="creative">'+(rows.length!==1||rows[0].platform!=='Meta'?'<p>Selecione uma conta Meta Ads para comparar anúncios no período.</p>':rows[0].creatives?creativeView(rows[0],rows[0].creatives):'<p>Consulta de anúncios incompleta. Atualize ou reduza o período.</p>')+'</div>')+experiments(rows,records)+panel('Prioridades · '+alerts.length,list(alerts.length))+'<small>O CPC sinaliza aumento a partir de 25% com pelo menos 30 cliques em cada período. Oportunidade quando o CTR cresce 20% ou mais sem alta de CPC e há 30 cliques atuais.</small>';
  const now=total(rows.map(a=>a.now)),old=total(rows.map(a=>a.old));
  if(page===5)return reports(rows);
  if(page===2){
    const plans=financialCards(rows,records,day);dates=plans.dates;
    return partial+plans.html+finance(rows);
  }
  return partial+'<div class="kpis">'+card('Investimento',money(now.spend),change(now.spend,old.spend)+' vs. anterior')+
    ['Meta','Google'].map(k=>{const r=rows.filter(a=>a.platform===k);return card('<span class="dot '+(k==='Meta'?'accent':'alt')+'">'+k+' Ads</span>',money(total(r.map(a=>a.now)).spend),r.length+' conta(s)')}).join('')+
    card('Contas conectadas',rows.length,rows.filter(a=>a.active).length+' ativas · '+rows.filter(a=>a.failed||a.blocked).length+' pendentes')+'</div><div class="split">'+(aggregate?comparison(rows):panel('Investimento diário','<div id="plot"></div><input type="range" id="cursor" aria-label="Dia do gráfico" min="0"><output id="point"></output>','<small>Por plataforma</small>'))+
    panel('Atenção · '+alerts.length,list(3),'<button class="plain accent" data-page="4">Ver tudo →</button>')+'</div>'+overview(rows,currency)+grid()+'<small>— indica dado indisponível. Totais usam as linhas retornadas. Dias sem registros ficam em branco. CTR e CPC usam todos os cliques da plataforma.</small>';
}
function comparison(rows){
  const groups=['Meta','Google'].map(k=>({k,rows:rows.filter(a=>a.platform===k)})).filter(g=>g.rows.length);
  return panel('Investimento por período',groups.map(({k,rows})=>{
    const a=total(rows.map(r=>r.now)).spend,b=total(rows.map(r=>r.old)).spend;
    const max=Math.max(1,a,b);
    const bar=(v,label)=>'<div class="bar"><small>'+label+'</small><progress aria-label="'+k+' '+label+'" max="'+max+'" value="'+(v??0)+'" '+(v==null?'hidden':'')+'></progress><strong>'+money(v)+'</strong></div>';
    return '<div class="notice"><div class="bar"><h3>'+k+' Ads</h3><small>'+change(a,b)+'</small></div>'+bar(a,'Atual')+bar(b,'Anterior')+'</div>';
  }).join(''),'<small>Prévia via MCP</small>');
}
function chart(rows){
  const days=[];
  for(let d=p[1];d<=p[2];d=shift(d,1)) days.push(d);
  const series=['Meta','Google'].filter(k=>rows.some(a=>a.platform===k)).map(k=>({
    k,color:k==='Meta'?'var(--accent)':'var(--alt)',
    data:days.map(d=>total(rows.filter(a=>a.platform===k).map(a=>a.rows.find(x=>x.date===d)||{})).spend)
  }));
  const max=Math.max(1,...series.flatMap(s=>s.data));
  const w=Math.max(220,$('#plot').clientWidth),h=+getComputedStyle(document.body).fontSize||14;
  const x=i=>55+i*(w-78)/Math.max(1,days.length-1),y=v=>175-155*v/max;
  let svg='<svg class="chart" role="img" aria-label="Investimento por dia. Use o seletor para ouvir valores.">';
  for(let i=0;i<=4;i++){
    const v=max*i/4;
    svg+='<path stroke="var(--border)" stroke-dasharray="3 4" d="M55 '+y(v)+'H'+w+'"/><text x="0" y="'+(y(v)+4)+'">'+v.toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:1})+'</text>';
  }
  days.forEach((d,i)=>{if(i%Math.ceil(days.length/Math.max(2,Math.floor(w/68)))===0)svg+='<text text-anchor="middle" x="'+x(i)+'" y="201">'+date(d).slice(0,5)+'</text>'});
  for(const s of series){
    const line=s.data.map((v,i)=>v==null?'':(s.data[i-1]==null?'M':'L')+x(i)+' '+y(v)).join(' ');
    svg+='<path fill="none" stroke="'+s.color+'" stroke-width="2.6" stroke-linejoin="round" d="'+line+'"/>';
    s.data.forEach((v,i)=>{if(v!=null)svg+='<circle fill="'+s.color+'" cx="'+x(i)+'" cy="'+y(v)+'" r="3"/>'});
  }
  $('#plot').innerHTML=svg+'<path id="marker" stroke="var(--dim)" stroke-dasharray="4 4"/></svg>';
  const cursor=$('#cursor');
  cursor.max=days.length-1;
  const show=i=>{
    cursor.value=i;
    $('#marker').setAttribute('d','M'+x(i)+' 12 V175');
    $('#point').innerHTML=date(days[i]).slice(0,5)+' · '+series.map(s=>'<span class="dot '+(s.k==='Meta'?'accent':'alt')+'">'+s.k+' '+money(s.data[i])+'</span>').join(' · ');
    cursor.setAttribute('aria-valuetext',$('#point').textContent);
  };
  cursor.oninput=()=>show(+cursor.value);
  $('#plot').onpointermove=e=>show(Math.max(0,Math.min(days.length-1,Math.round((e.clientX-$('#plot').getBoundingClientRect().left-55)*(days.length-1)/(w-78)))));
  show(days.length-1);
}
const cols={name:'Cliente / conta',spend:'Investimento',delta:'Variação %',impressions:'Impressões',clicks:'Cliques',ctr:'CTR',cpc:'CPC',cpm:'CPM',reach:'Alcance',conversions:'Conversões',cpa:'CPA',leads:'Leads',cpl:'CPL',roas:'ROAS'};
const keys=()=>Object.keys(cols).filter(k=>page===3?k!=='delta':!['reach','conversions','cpa','roas'].includes(k));
function grid(){
  if(!keys().includes(sort))sort='spend';
  return panel(page===3?'Desempenho por conta':'Desempenho por cliente','<div class="scroll" tabindex="0" role="region" aria-label="Tabela de desempenho"><table><thead><tr>'+keys().map(k=>'<th><button data-sort="'+k+'">'+(page===3&&k==='name'?'Nome':cols[k])+'</button></th>').join('')+'</tr></thead><tbody id="body"></tbody></table></div>','<input type="search" id="search" placeholder="Buscar…" aria-label="Buscar na tabela" value="'+esc(search)+'">');
}
function fill(){
  let data=[];
  if(page===3){
    data=filtered().flatMap(a=>a.rows.map(r=>({...r,key:a.key,name:r.name||a.name,sub:a.name+' · '+a.platform})));
  }else{
    for(const [key,group] of Object.entries(Object.groupBy(filtered(),a=>owner(a)?.id||a.key))){
      const now=total(group.map(a=>a.now)),old=total(group.map(a=>a.old));
      const delta=ratio(now.spend,old.spend);
      data.push({...now,key,name:name(group[0]),sub:group.map(a=>a.platform).join(' + '),delta:delta==null?null:(delta-1)*100});
    }
  }
  for(const b of document.querySelectorAll('[data-sort]')){
    const k=b.dataset.sort;
    b.parentNode.setAttribute('aria-sort',sort!==k?'none':dir===1?'ascending':'descending');
    b.textContent=(page===3&&k==='name'?'Nome':cols[k])+(k===sort?dir===1?' ↑':' ↓':'');
  }
  data=data.filter(r=>(r.name+' '+r.sub).toLowerCase().includes(search.toLowerCase()));
  data.sort((a,b)=>a[sort]==null?b[sort]==null?0:1:b[sort]==null?-1:dir*(sort==='name'?a.name.localeCompare(b.name):a[sort]-b[sort]));
  $('#body').innerHTML=data.map(r=>'<tr><td><button class="plain" data-account="'+esc(r.key)+'">'+esc(r.name)+'</button><br><small>'+esc(r.sub)+'</small></td>'+keys().slice(1).map(k=>'<td>'+fmt(r[k],k)+'</td>').join('')+'</tr>').join('')||'<tr><td>Nenhum resultado.</td></tr>';
}
function customers(rows){
  return panel('Carteira de clientes','<p>'+(vault?'Carteira criptografada neste navegador.':'Dados temporários até sair ou recarregar.')+'</p>'+
    clients.filter(c=>(!client||c.id===client||c.keys.includes(client))&&(!platform||rows.some(a=>c.keys.includes(a.key)))).map(c=>'<div class="notice"><div class="bar"><button class="plain accent" data-account="'+c.id+'">'+esc(c.name)+'</button><button data-edit="'+c.id+'">Editar</button></div><p>'+c.keys.length+' conta(s) · Meta mensal '+esc(c.currency)+' '+fmt(c.goal)+'</p><p>'+esc(c.note)+'</p></div>').join(''),'<button class="primary" data-edit="">Novo cliente</button>')+
    ['Meta','Google'].filter(k=>!platform||platform===k).map(k=>panel(k+' Ads',rows.filter(a=>a.platform===k).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(a=>'<div class="notice"><button class="plain" data-account="'+esc(a.key)+'">'+esc(a.name)+' · '+a.platform+'</button><p>'+esc(owner(a)?.name||'Sem vínculo')+' · '+(a.active?'Ativa':a.blocked?'Revisar status':'Status indisponível')+' · '+money(amount(a))+'</p></div>').join('')||'<p>Sem contas neste filtro.</p>')).join('');
}
function edit(id){
  const c=clients.find(x=>x.id===id)||{keys:[],currency};
  editor.innerHTML='<form class="stack"><h2 id="editTitle">Dados do cliente</h2><label>Nome<input required name="name" maxlength="90" value="'+esc(c.name)+'"></label><label>Meta mensal em '+esc(c.currency)+'<input type="number" name="goal" min="0" step=".01" value="'+esc(c.goal)+'"></label><fieldset><legend>Contas disponíveis</legend>'+
    accounts.filter(a=>a.currency===c.currency&&(!owner(a)||owner(a)===c)).map(a=>'<label class="row"><input type="checkbox" name="key" value="'+esc(a.key)+'" '+(c.keys.includes(a.key)?'checked':'')+'>'+esc(a.name)+' · '+a.platform+'</label>').join('')+'</fieldset><label>Notas estratégicas<textarea name="note" maxlength="3000">'+esc(c.note)+'</textarea></label><small>'+(vault?'Dados criptografados neste navegador.':'Salvo na memória desta aba.')+'</small><div class="bar"><button type="button" id="cancel">Cancelar</button><button class="primary">Salvar cliente</button></div></form>';
  editor.showModal();
  editor.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    const f=new FormData(e.target);
    if(!f.get('name').trim())return;
    const next=structuredClone(clients);
    const item=next.find(x=>x.id===id)||{currency:c.currency};
    Object.assign(item,{name:f.get('name').trim(),goal:f.get('goal')===''?null:+f.get('goal'),keys:f.getAll('key'),note:f.get('note')});
    if(!id){item.id=crypto.randomUUID();next.push(item)}
    if(vault){
      const save=e.target.querySelector('.primary');
      save.disabled=true;
      try{
        const old=localStorage.getItem(storageKey);
        const result=await api('seal',{payload:next});
        if(!result.payload||localStorage.getItem(storageKey)!==old)throw Error();
        localStorage.setItem(storageKey,result.payload);
      }catch{
        save.disabled=false;
        save.textContent='Erro ao salvar. Tentar novamente';
        return;
      }
    }
    clients=next;
    editor.close();client='';sync();toast(vault?'Cliente salvo neste navegador':'Cliente salvo nesta aba');
  };
}
function editOps(a,plan){
  if(!a)return;
  const item=records[a.key]||{};
  editor.innerHTML='<form class="stack"><h2 id="editTitle">'+(plan?'Plano de investimento':'Registrar teste')+'</h2>'+
    (plan?planForm(a,item,day):testForm(a))+'<small role="status">'+(vault?'Dados criptografados neste navegador.':'Temporário. Os dados serão perdidos ao recarregar.')+'</small><div class="bar"><button type="button" id="cancel">Cancelar</button><button class="primary">Salvar</button></div></form>';
  const form=editor.querySelector('form'),status=form.querySelector('small[role]');
  if(plan)planFields(form);
  editor.showModal();
  form.onsubmit=async e=>{
    e.preventDefault();
    const t=Object.fromEntries(new FormData(form));
    if(!plan&&!study(t)){status.textContent='Confira as datas e se os convertidos não excedem os expostos.';return}
    const next={...records,[a.key]:{...item,...(plan?{plan:t}:{tests:[t,...(item.tests||[])]})}};
    const button=form.querySelector('.primary');
    if(vault){
      button.disabled=true;
      try{
        const result=await api('seal',{payload:{version:3,accounts:next}});
        if(!result.payload||localStorage.getItem(opsKey)!==stored||!editor.open||!form.isConnected)throw Error();
        localStorage.setItem(opsKey,result.payload);stored=result.payload;
      }catch{button.disabled=false;status.textContent='Falha ao salvar. Confira se houve edição em outra aba.';return}
    }
    records=next;editor.close();sync();toast(vault?'Salvo neste navegador.':'Salvo temporariamente nesta aba.');
  };
}
function finance(rows){
  const monthly=mode==='month'||mode==='last';
  const days=+p[2].slice(-2),length=new Date(Date.UTC(+day.slice(0,4),+day.slice(5,7),0)).getUTCDate();
  return panel('Planejado e realizado','<p>Meta mensal para todas as contas vinculadas. Projeção pela média dos dias fechados.</p>'+
    (!monthly?'<button data-month>Ver mês até ontem</button>':'')+
    clients.filter(c=>rows.some(a=>owner(a)===c)).map(c=>{
      const r=rows.filter(a=>owner(a)===c);
      const spent=r.length===c.keys.length&&monthly?total(r.map(a=>a.now)).spend:null;
      return '<div class="notice">'+esc(c.name)+'<p>Meta '+money(c.goal)+' · Realizado '+money(spent)+' · Projeção '+money(mode==='month'&&spent!=null?spent*length/days:null)+'</p></div>';
    }).join('')+(clients.length?'':'<p>Cadastre clientes para acompanhar metas.</p>'))+
    panel('Cobrança e limites','<p>Saldo pré-pago e necessidade de recarga não confirmados. Valor devido não comprova atraso.</p>'+rows.map(a=>{
      const f=a.finance;
      const minor=v=>v==null?'—':money(Number(v)/10**new Intl.NumberFormat('pt-BR',{style:'currency',currency}).resolvedOptions().maximumFractionDigits);
      return '<div class="notice">'+esc(a.name)+' · '+a.platform+' · '+money(amount(a))+' no período<p>'+(f?'Devido '+minor(f.amount_due_minor)+' · Limite '+(f.spend_cap_minor==='0'?'sem teto informado':minor(f.spend_cap_minor))+' · Restante do limite '+minor(f.remaining_cap_minor):'Dados de cobrança indisponíveis')+'</p></div>';
    }).join(''));
}
let reportGroups=[];
function reports(rows){
  const selected=clients.find(c=>c.id===client);
  if(!client||rows.some(a=>a.failed)||selected?.keys.some(k=>!accounts.some(a=>a.key===k)&&(!platform||k.startsWith(platform)))){
    return panel('Relatório incompleto','<p class="warn">Não foi possível consultar todas as contas selecionadas. Confira os vínculos e clique em Atualizar.</p>');
  }
  reportGroups=buildGroups(rows);
  const items=reportGroups.flatMap(g=>g.items);
  report=compose(reportGroups,p,currency);
  if(!report)return reportPanel(rows,currency)+panel('Mensagem para WhatsApp','<p>Sem campanhas com entrega informada neste período. Tente outra semana ou plataforma.</p>');
  const options=reportGroups.map((g,i)=>g.items.length?'<h3>'+esc(g.name)+' · '+g.platform+' Ads</h3>'+
    g.items.map((c,j)=>{
      const suffix=i+'-'+j;
      const field=(key,label,value,step='1')=>'<label>'+label+'<input autocomplete="off" inputmode="decimal" type="number" min="0" step="'+step+'" id="'+key+'-'+suffix+'" '+(value!=null?'readonly value="'+value+'"':'placeholder="Não informado"')+'></label>';
      let controls='';
      if(c.platform==='Google'){
        controls='<label>Ação de clique no botão do WhatsApp'+select('wpp-'+suffix,'Ação de WhatsApp de '+c.name,
          [['','Sem ação selecionada'],...c.actions.map(a=>[a.id,a.name+' · '+fmt(+a.count)])],c.actionId)+'</label>'+
          field('manual','Cliques no botão se não houver ação selecionada',null,'any')+
          '<small>'+(c.values.links!=null?'A taxa usa cliques no link.':'A taxa usa todos os cliques do anúncio porque não há contagem separada de cliques no link.')+' O CPC usa todos os cliques.</small>';
      }else{
        controls=(c.available.length?'<label>Resultado principal'+select('result-'+suffix,'Resultado de '+c.name,c.available.map(k=>[k,labels[k][1]]),c.primary)+'</label>':'')+
          '<div class="profile-fields">'+field('visits','Visitas ao perfil',c.values.visits)+field('follows','Novos seguidores',c.values.follows)+'</div>';
      }
      return '<fieldset class="report-fields"><legend>'+esc(c.name)+'</legend>'+controls+'</fieldset>';
    }).join(''):'').join('');
  const notes=[];
  if(rows.some(a=>a.missingOld))notes.push('Comparação parcial. Uma consulta do período anterior falhou.');
  if(rows.some(a=>!a.current.length))notes.push('Há conta sem campanhas retornadas para o período.');
  if(items.some(c=>c.platform==='Google'&&!c.actionId))
    notes.push('Google · Confira a ação do botão de WhatsApp. Conversões gerais não entram na taxa de WhatsApp.');
  if(items.some(c=>c.platform==='Meta'&&(c.values.visits==null||c.values.follows==null)))
    notes.push('Instagram · A taxa aparece quando a Meta informa quantos seguidores vieram dos anúncios e há pelo menos uma visita ao perfil.');
  return reportPanel(rows,currency)+panel('Mensagem para WhatsApp','<div class="stack"><p>'+esc(name(rows[0]))+' · '+items.length+' campanha'+(items.length===1?'':'s')+' · Revise antes de compartilhar.</p>'+
    '<details class="report-settings"><summary>Conferir Instagram, WhatsApp e resultados por campanha</summary><div class="stack"><p>Confira a métrica principal e use apenas os eventos da campanha neste período. Valores manuais valem para esta mensagem e são descartados ao atualizar ou trocar filtros. Deixe em branco o que não estiver disponível.</p>'+options+
    '<button type="button" id="regenerate">Gerar novamente e substituir o texto</button></div></details>'+
    '<textarea id="message" aria-label="Relatório editável" rows="18"></textarea><div class="row"><button id="copy" class="primary">Copiar para WhatsApp</button><button id="export">Exportar TXT</button><button id="ai">Resumo com IA local</button></div>'+
    '<small>O resumo comparativo já está incluído. A IA local é opcional. Nenhuma mensagem é enviada automaticamente.</small>'+
    notes.map(t=>'<small>'+t+'</small>').join('')+'</div>');
}
async function summarize(button){
  if(!window.Summarizer)return toast('IA local indisponível neste navegador.');
  const field=$('#message'),original=field.value;
  button.disabled=true;
  try{
    const ai=await Summarizer.create({type:'tldr',format:'plain-text',length:'short',expectedInputLanguages:['pt'],outputLanguage:'pt'});
    const summary=await ai.summarize(original);
    ai.destroy();
    if(field.value===original)field.value='Resumo para revisão\n'+summary+'\n\n'+original;
  }catch{toast('Não foi possível gerar o resumo local.')}finally{button.disabled=false}
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(!b){if(mobile.matches&&!compact&&!e.target.closest('aside')){compact=true;app.className='compact'}return}
  const d=b.dataset;
  if('platform'in d){
    platform=d.platform;level='campaign';search='';
    if(client&&!filtered().length)client='';
    return sync();
  }
  if(d.plan||d.study)return editOps(filtered().find(a=>a.key===(d.plan||d.study)),!!d.plan);
  if(b.id==='schedule'){
    if(client||platform||warnings.length||accounts.some(a=>a.currency!==currency&&records[a.key]?.plan))return toast('Para sincronizar, consulte todas as contas e plataformas.');
    if(!vault)return toast('O armazenamento seguro está indisponível.');
    if(!dates.length&&!confirm('Limpar os lembretes desta extensão?'))return;
    const timeout=setTimeout(()=>toast('Instale a extensão e recarregue o painel.'),2500);
    document.addEventListener('fc-saved',()=>{clearTimeout(timeout);toast('Lembretes sincronizados no Chrome.')},{once:true});
    document.dispatchEvent(new CustomEvent('fc-schedule',{detail:JSON.stringify(dates)}));
    return;
  }
  if(b.id==='menu'){compact=!compact;app.className=compact?'compact':'';b.setAttribute('aria-expanded',!compact);if(!compact&&mobile.matches)$('nav button').focus();return}
  if(b.id==='theme'){document.documentElement.classList.toggle('light');return}
  if(b.id==='cancel')return editor.close();
  if(b.id==='refresh'||b.id==='retry')return sync(true);
  if(b.id==='copy'){try{await navigator.clipboard.writeText($('#message').value);toast('Texto copiado')}catch{ $('#message').select();toast('Copie o texto selecionado')}return}
  if(b.id==='regenerate'){
    for(const field of document.querySelectorAll('.report-fields input')){
      if(!field.reportValidity())return;
    }
    reportGroups.forEach((g,i)=>g.items.forEach((c,j)=>{
      const get=key=>$('#'+key+'-'+i+'-'+j);
      if(c.platform==='Google'){
        setAction(c,get('wpp').value,get('manual').value);
      }else{
        const input=get('result');
        for(const key of ['visits','follows']){
          const field=get(key);
          if(!field.readOnly)c.values[key]=field.value===''?null:field.valueAsNumber;
        }
        c.primary=input?.value;
        if((!c.primary||c.primary==='clicks')&&!get('visits').readOnly&&c.values.visits!=null)c.primary='visits';
      }
    }));
    report=compose(reportGroups,p,currency);
    $('#message').value=report;
    $('#message').focus();
    toast('Relatório atualizado');
    return;
  }
  if(b.id==='ai')return summarize(b);
  if(b.id==='export'){
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([$('#message').value],{type:'text/plain;charset=utf-8'}));a.download='fc-relatorio-'+p[2]+'-v01.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return;
  }
  if('edit'in d)return edit(d.edit);
  if(d.sort){dir=sort===d.sort?-dir:-1;sort=d.sort;return fill()}
  if('month'in d)mode='month';
  else if(d.account){client=d.account;page=page===3?0:3}
  else if(d.page!=null){page=+d.page;if(page===2)mode=day.endsWith('-01')?'7':'month';if(page===5)mode='friday'}
  else return;
  if(mobile.matches)compact=true;
  search='';sync();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mobile.matches&&!compact){compact=true;app.className='compact';$('#menu').focus()}});
document.addEventListener('input',e=>{if(e.target.id==='search'){search=e.target.value;fill()}});
document.addEventListener('change',e=>{
  const v=e.target.value;
  if(e.target.dataset?.goal){
    const a=filtered().find(a=>a.key===e.target.dataset.goal);
    $('#creative').innerHTML=creativeView(a,a.creatives,v);
    $('#creative select').focus();return;
  }
  switch(e.target.id){
    case 'client':client=v;
      if(page===5){
        const account=accounts.find(a=>a.key===v);
        const chosen=clients.find(c=>c.id===v);
        currency=account?.currency||chosen?.currency||currency;
        if(account&&platform&&account.platform!==platform)platform='';
      }
      break;
    case 'platform':platform=v;if(aggregate)level='campaign';break;
    case 'currency':currency=v;client='';break;
    case 'mode':mode=v;break;
    case 'level':level=v;break;
    default:return;
  }
  sync();
});
let resize;
window.onresize=()=>{clearTimeout(resize);resize=setTimeout(()=>{if($('#plot'))chart(filtered())},120)};
window.onpageshow=e=>{if(e.persisted)location.reload()};
sync(true);
