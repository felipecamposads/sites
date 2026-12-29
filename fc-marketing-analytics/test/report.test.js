import test from 'node:test';
import assert from 'node:assert/strict';
import {friday,compose,buildGroups} from '../public/report.js';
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
  assert.match(text,/🟢 \*GOOGLE ADS/);
  assert.match(text,/2,5 conversões/);
  assert.match(text,/6,00 por conversão/);
  assert.doesNotMatch(text,/leads|seguidores/);
});
