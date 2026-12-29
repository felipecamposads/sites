import {metrics,num,ratio,shift} from './model.js';

export function friday(day){
  const lastFriday=shift(day,-((new Date(day).getUTCDay()+2)%7));
  return [shift(lastFriday,-14),shift(lastFriday,-7),shift(lastFriday,-1)];
}

export const labels={
  messages:['conversa iniciada','conversas iniciadas','conversa'],
  leads:['lead','leads','lead'],
  sales:['compra','compras','compra'],
  conversions:['conversão','conversões','conversão'],
  visits:['visita ao perfil do Instagram','visitas ao perfil do Instagram','visita'],
  follows:['novo seguidor','novos seguidores','seguidor'],
  clicks:['clique','cliques','clique']
};
const short=d=>d.slice(8)+'/'+d.slice(5,7);
const clean=s=>String(s||'').replace(/[\r\n\t]+/g,' ').trim();
const number=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:2});
const cash=(v,currency)=>v.toLocaleString('pt-BR',{style:'currency',currency}).replace(/\u00a0/g,' ');
const result=(key,v)=>number(v)+' '+labels[key][v===1?0:1];

export function campaign(raw,platform){
  const m=metrics(raw,platform),meta=platform==='Meta';
  const action=type=>num(raw.actions?.find(x=>x.action_type===type)?.value);
  const values=meta?{
    messages:action('onsite_conversion.messaging_conversation_started_7d'),
    leads:m.leads,sales:m.conversions,visits:num(raw.instagram_profile_visits),
    follows:num(raw.instagram_profile_follow),clicks:m.clicks
  }:{conversions:m.conversions,clicks:m.clicks};
  const id=meta?raw.campaign_id:raw.campaign?.id;
  return {...m,id:id==null?'':String(id),platform,values,name:clean(m.name)||'Campanha '+(id??'sem nome')};
}

export function buildGroups(accounts){
  return accounts.map(a=>{
    const previous=new Map(a.previous.map(r=>campaign(r,a.platform)).filter(c=>c.id).map(c=>[c.id,c]));
    const items=a.current.map(r=>campaign(r,a.platform))
      .filter(c=>c.spend!==0||c.impressions>0||Object.values(c.values).some(v=>v>0))
      .sort((a,b)=>(b.spend??-1)-(a.spend??-1))
      .map(c=>{
        const available=Object.keys(c.values).filter(k=>c.values[k]!=null);
        const primary=available.find(k=>k!=='clicks'&&c.values[k]>0)||available[0];
        return {...c,available,primary,old:previous.get(c.id)};
      });
    return {platform:a.platform,name:clean(a.name),items,missingOld:a.missingOld};
  });
}

function block(c,currency){
  const lines=[(c.platform==='Meta'?'🔵 *META ADS*':'🟢 *GOOGLE ADS*'),'📣 *Campanha:* '+c.name,''];
  const k=c.primary;
  if(k){
    const count=c.values[k],cost=ratio(c.spend,count);
    lines.push('✅ *Resultado:* '+result(k,count));
    if(cost!=null)lines.push('✅ *Custo por resultado:* '+cash(cost,currency)+' por '+labels[k][2]);
  }
  const {visits,follows}=c.values;
  if(visits!=null&&k!=='visits')lines.push('✅ *Visitas ao perfil do Instagram:* '+number(visits));
  if(follows!=null&&k!=='follows')lines.push('✅ *Novos seguidores:* '+number(follows));
  const rate=ratio(follows,visits,100);
  if(rate!=null)lines.push('✅ *Taxa de visitas em seguidores:* '+number(rate)+'%');
  if(c.reach!=null)lines.push('➡️ *Alcance:* '+number(c.reach));
  if(c.impressions!=null)lines.push('➡️ *Impressões:* '+number(c.impressions));
  if(c.clicks!=null&&k!=='clicks')lines.push('➡️ *Cliques:* '+number(c.clicks));
  if(c.spend!=null)lines.push('','✅ *Valor investido:* '+cash(c.spend,currency));
  return lines.join('\n');
}

function summary(items,p,currency){
  const prior=short(p[0])+' a '+short(p[3]?shift(p[0],p[3]-1):shift(p[1],-1));
  const ordered=items.slice().sort((a,b)=>(b.spend??-1)-(a.spend??-1));
  const comparable=ordered.filter(c=>c.primary&&c.old?.values[c.primary]!=null);
  const match=comparable[0];
  if(!match){
    const first=ordered.find(c=>c.primary);
    const intro=first?'A campanha '+first.name+' registrou '+result(first.primary,first.values[first.primary])+'.':'O relatório reúne a entrega das campanhas no período.';
    return intro+'\nSem uma base equivalente de '+prior+', estes dados servem de referência para a próxima comparação.';
  }
  const {primary:k,old,name}=match;
  const a=match.values[k],b=old.values[k];
  const cost=ratio(match.spend,a),before=ratio(old.spend,b);
  const delta=(x,y)=>number(Math.abs(x-y)*100/y)+'%';
  const volume=a===b?'manteve '+result(k,a):b===0?'passou de zero para '+result(k,a):
    'registrou '+result(k,a)+' ('+delta(a,b)+(a>b?' a mais':' a menos')+')';
  let lead='Em comparação com '+prior+', a campanha '+name+' '+volume+'.';
  const benefit=cost!=null&&before!=null&&cost<before;
  const expense=cost!=null&&before!=null&&cost>before;
  if(benefit){
    const line='O custo por '+labels[k][2]+' caiu '+delta(cost,before)+', de '+cash(before,currency)+' para '+cash(cost,currency)+'.';
    return (a<b?line+'\n'+lead:lead+'\n'+line);
  }
  if(expense)lead+=' O custo por '+labels[k][2]+' passou de '+cash(before,currency)+' para '+cash(cost,currency)+'.';
  if(a<b||expense||a===0){
    const ctrDown=match.ctr!=null&&old.ctr!=null&&match.ctr<old.ctr;
    const tip=ctrDown?'Como a taxa de cliques também caiu, vale testar uma nova chamada no anúncio.':
      k==='messages'?'Para o próximo teste, vale comparar duas chamadas para iniciar a conversa.':
      k==='conversions'||k==='leads'?'O próximo passo sugerido é revisar o caminho entre o clique e a conversão.':
      'Vale comparar os anúncios por público para identificar onde o investimento rende mais.';
    const gain=comparable.slice(1).find(c=>c.values[c.primary]>c.old.values[c.primary]);
    const positive=gain?'A campanha '+gain.name+' passou de '+number(gain.old.values[gain.primary])+' para '+result(gain.primary,gain.values[gain.primary])+'.\n':'';
    return positive+lead+'\n'+tip;
  }
  if(a>b&&match.spend!=null&&old.spend!=null&&match.spend<=old.spend)
    return lead+'\nO volume aumentou sem precisar ampliar o investimento.';
  return lead+'\nVale acompanhar quais anúncios sustentam esse volume no próximo período.';
}

export function compose(groups,p,currency){
  const items=groups.flatMap(g=>g.items);
  if(!items.length)return '';
  const divider='\n\n━━━━━━━━━━━━━━\n\n';
  const blocks=groups.flatMap(g=>g.items.map(c=>{
    const repeated=groups.filter(group=>group.platform===g.platform).length>1;
    return (repeated?'*'+g.name+'*\n':'')+block(c,currency);
  }));
  return 'Olá, pessoal! 👋\nSegue o relatório de *'+short(p[1])+' a '+short(p[2])+'*.\n\n'+
    '📊 *Resumo do período*\n'+summary(items,p,currency)+'\n\n'+blocks.join(divider);
}
