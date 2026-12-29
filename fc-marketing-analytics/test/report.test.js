import test from 'node:test';
import assert from 'node:assert/strict';
import {friday,compose,buildGroups,setAction} from '../public/report.js';
const p=friday('2026-12-18');
const message=(value,spend='142.55',id='10')=>({
  campaign_name:'PROTOCOLO',campaign_id:id,spend,reach:'3200',impressions:'4600',
  actions:[{action_type:'onsite_conversion.messaging_conversation_started_7d',value},
    {action_type:'onsite_conversion.total_messaging_connection',value:100}]
});
const run=(current,previous=[],platform='Meta')=>compose(buildGroups([{current,previous,platform}]),p,'BRL');
test('semana da sexta até quinta sem incluir o dia de envio',()=>{
  assert.deepEqual(p,['2026-12-04','2026-12-11','2026-12-17']);
  assert.deepEqual(friday('2026-12-23'),p);
  assert.deepEqual(friday('2027-01-01'),['2026-12-18','2026-12-25','2026-12-31']);
});
test('nome, custo por conversa, separadores e resumo favorável',()=>{
  const text=run([message(38),{...message(72,'203.72','11'),campaign_name:'BLEFARO'}],[message(25)]);
  for(const s of ['Olá, pessoal!','11/12 a 17/12','PROTOCOLO','BLEFARO','38 conversas iniciadas','3,75 por conversa','2,83 por conversa','52% a mais','4.600','🔵','━━━'])assert.ok(text.includes(s),s);
  assert.doesNotMatch(text,/100 conversas|seguidores/);
});
test('perfil usa contagens integrais, sem assumir taxas ausentes',()=>{
  const r={campaign_id:'7',campaign_name:'Instagram',spend:'71.80',instagram_profile_visits:'1400',instagram_profile_follow:'176'};
  assert.match(run([r]),/12,57%/);
  assert.doesNotMatch(run([{...r,instagram_profile_visits:0}]),/Taxa de visitas/);
  assert.match(run([{...r,instagram_profile_follow:'0'}]),/seguidores:\* 0%/);
  assert.doesNotMatch(run([{...r,instagram_profile_follow:null}]),/Taxa de visitas/);
});
test('quedas viram um teste sugerido e zero não vira custo zero',()=>{
  const text=run([message(0)],[message(25)]);
  assert.match(text,/100% a menos/);
  assert.match(text,/próximo teste/);
  assert.doesNotMatch(text,/Custo por resultado|Infinity|NaN/);
});
test('nomes idênticos com IDs distintos não geram comparação falsa',()=>{
  assert.match(run([message(1)],[message(2,'30','55')]),/Sem uma base equivalente/);
});
test('Google Ads mantém frações de conversões e converte micros',()=>{
  const text=run([{campaign:{name:'Pesquisa',id:'1'},metrics:{costMicros:'15000000',conversions:2.5,clicks:30}}],[],'Google');
  assert.match(text,/🔴 \*GOOGLE ADS/);
  assert.match(text,/2,5 conversões/);
  assert.match(text,/6,00 por conversão/);
  assert.doesNotMatch(text,/leads|seguidores/);
});
const google={campaign:{id:'456',name:'Família',advertisingChannelType:'SEARCH'},metrics:{costMicros:'447270000',clicks:'82',impressions:'1466',conversions:35},urlClicks:'82',conversionActions:[{id:'1',name:'Clique botão WPP',count:15},{id:'2',name:'Formulário',count:20}]};
test('modelo de Pesquisa, taxa restrita ao botão de WhatsApp',()=>{
 const text=run([google],[],'Google');
 for(const x of ['👋\nSegue','🔴 *GOOGLE ADS – Família*','*Pesquisa:*','82 cliques no link','1.466 impressões','R$ 5,45','R$ 447,27','WhatsApp:* 15','18,29%'])assert.ok(text.includes(x),x);
 assert.doesNotMatch(text,/42,68%|35 conversões|pessoas/i);
});
test('sem ação inequívoca não soma nem confunde mensagens com cliques',()=>{
 const g=buildGroups([{platform:'Google',previous:[],current:[{...google,conversionActions:[...google.conversionActions,{id:'3',name:'Conversa WhatsApp',count:8}]}]}]);
 const c=g[0].items[0];
 assert.equal(c.values.whatsapp,null);
 assert.doesNotMatch(compose(g,p,'BRL'),/botão do WhatsApp/);
 setAction(c,'1');
 assert.match(compose(g,p,'BRL'),/18,29%/);
 setAction(c,'','0');
 assert.match(compose(g,p,'BRL'),/WhatsApp:\* 0%/);
 setAction(c,'','');
 assert.equal(c.values.whatsapp,null);
});
test('cliques de URL indisponíveis e visitas zero não geram taxas indevidas',()=>{
 const text=run([{...google,urlClicks:null,metrics:{...google.metrics,clicks:'0'}}],[],'Google');
 assert.doesNotMatch(text,/Taxa de conversão|cliques no link|Infinity/);
 const mixed=compose(buildGroups([{platform:'Google',current:[google],previous:[]},{platform:'Meta',current:[{campaign_name:'Perfil',instagram_profile_visits:100,instagram_profile_follow:10}],previous:[]}]),p,'BRL');
 assert.ok(mixed.indexOf('🔵')<mixed.indexOf('🔴'));
 assert.match(mixed,/seguidores:\* 10%/);
});
