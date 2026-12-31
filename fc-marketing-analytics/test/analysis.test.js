import test from 'node:test';
import assert from 'node:assert/strict';
import {extract,aggregateMetrics,windowFor,pace,analyze} from '../public/analysis.js';
import {period} from '../public/model.js';
import {study,financialCards,creativeView} from '../public/operations.js';
import {funnelText} from '../public/trends.js';
import {portfolio} from '../lib/vault.js';
const actions=obj=>Object.entries(obj).map(([action_type,value])=>({action_type,value:String(value)}));
test('conversão atribuída não soma aliases nem troca destino por PageView',()=>{
 const events=aggregateMetrics([extract({spend:100,actions:actions({landing_page_view:100,add_to_cart:25,purchase:6,'offsite_conversion.fb_pixel_purchase':5,omni_purchase:6})})]);
 assert.deepEqual([events.pageRate,events.landingRate,events.cartRate,events.cpp],[null,5,20,20]);
 assert.match(funnelText({events}),/Destino → compra: 5%/);
 assert.doesNotMatch(funnelText({events}),/PageView/);
});
test('zero é diferente de ausência e divisão por zero é indisponível',()=>{
 const x=aggregateMetrics([extract({actions:actions({page_view:100,purchase:0,add_to_cart:0})})]);
 assert.deepEqual([x.pageRate,x.cartRate,x.payment],[0,null,null]);
 assert.equal(aggregateMetrics([{buys:2},{}]).buys,null);
});
test('CPL ponderado e variação com amostra mínima',()=>{
 const x=aggregateMetrics([{spend:100,leads:10},{spend:300,leads:90}]);
 assert.equal(x.cpl,4);
 assert.equal(analyze(x,{cpl:3,leads:10}).flag,true);
 assert.equal(analyze(x,{cpl:3,leads:9}),null);
});
test('90 dias fechados e mês anterior bissexto',()=>{
 assert.deepEqual(period('90','2026-12-30'),['2026-07-03','2026-10-01','2026-12-29']);
 assert.equal(windowFor({frequency:'month'},'2024-02-18').length,29);
});
test('boleto terça e crédito quarta, sem inferir saldo de valor devido',()=>{
 const p={kind:'pre',frequency:'week',reset:3,reminder:2,budget:700,balance:750};
 const x=pace(p,'2026-12-29',600,700,600);
 assert.deepEqual([x.start,x.elapsed,x.days,x.safe,x.projected],['2026-12-23',6,1.5,100,700]);
 assert.equal(x.alerts.length,2);
 assert.equal(pace({...p,balance:''},'2026-12-29',600,700,600).days,null);
 const a={key:'Meta1',name:'Privado',currency:'BRL',platform:'Meta',pacing:{...x,spent:600}};
 const {dates}=financialCards([a],{Meta1:{plan:p}},'2026-12-29');
 assert.ok(dates.some(d=>d.weekday===2));assert.doesNotMatch(JSON.stringify(dates),/Privado|Meta1/);
});
test('cartão não dispara alerta de recarga',()=>{
 const x=pace({kind:'card',frequency:'month',budget:1000,balance:0,limit:900},'2026-12-11',300,300,200);
 assert.equal(x.days,null);assert.match(x.alerts.join(' '),/cartão/);
});
test('grupo controle, duração, baixa amostra e intervalo',()=>{
 const t={An:1000,Bn:1000,Ax:100,Bx:200,start:'2026-12-11',end:'2026-12-17'};
 assert.match(study(t).status,/observacional/);
 assert.equal(study(t).days,7);
 assert.match(study({...t,random:'on'}).status,/variante/);
 assert.equal(study({...t,Ax:1}).low,null);
 assert.equal(study({...t,Ax:1001}),null);
});
test('ranking escapa nomes e ordena por evento',()=>{
 const html=creativeView({currency:'BRL'},[1,3].map(n=>({ad_name:'<ad>'+n,actions:actions({purchase:n})})));
 assert.doesNotMatch(html,/<ad>/);assert.ok(html.indexOf('3 resultados')<html.indexOf('1 resultados'));
});
test('planos e aprendizados são cifrados como a carteira',()=>{
 process.env.WEB_VAULT_SECRET='x'.repeat(48);
 const obj={version:3,accounts:{Meta1:{plan:{budget:'200'},tests:[{note:'confidencial'}]}}};
 const {payload}=portfolio('seal',obj);assert.ok(!payload.includes('confidencial'));
 assert.deepEqual(portfolio('open',payload).clients,obj);
});
import {funnel} from '../public/trends.js';
test('funil de seis etapas, sem duplicar ViewContent, e atalho carrinho para pagamento',()=>{
 const events=aggregateMetrics([extract({actions:actions({page_view:1000,landing_page_view:200,view_content:900,'offsite_conversion.fb_pixel_view_content':800,omni_view_content:900,add_to_cart:400,initiate_checkout:100,add_payment_info:80,purchase:40})})]);
 assert.deepEqual([events.pageContentRate,events.contentCartRate,events.cartCheckoutRate,events.checkoutPaymentRate,events.paymentBuyRate,events.cartPaymentRate],[80,50,25,80,50,20]);
 assert.match(funnelText({events}),/Carrinho → pagamento: 20%/);
 assert.match(funnelText({events}),/PageView → conteúdo: 80%/);
 assert.doesNotMatch(funnel(events),/Destino → conteúdo/);
 assert.equal(funnel(events).match(/<svg/g).length,6);
});
test('taxas de eventos acima de 100% e falta de base',()=>{
 const x=aggregateMetrics([{landing:10,content:20,cart:0,checkout:2,payment:0}]);
 assert.equal(x.pageContentRate,null);assert.equal(x.landingContentRate,200);
 assert.equal(x.cartPaymentRate,null);assert.equal(x.checkoutPaymentRate,0);
 assert.match(funnel(x),/200%/);assert.match(funnel(x),/vários eventos/);
 assert.doesNotMatch(funnelText({events:x}),/PageView → conteúdo|Carrinho → pagamento/);
});
