import {num,ratio,metrics,shift,total,sum} from './model.js';

export const dayCount=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
export const shortDate=d=>d.slice(8)+'/'+d.slice(5,7);
export const stageNames={page:'PageView',landing:'Página de destino',content:'Visualização de conteúdo',cart:'Adição ao carrinho',checkout:'Início do checkout',payment:'Dados de pagamento',buys:'Compras'};
export function extract(row,platform='Meta'){
  const x=metrics(row,platform);
  function pick(...types){
    for(const type of types){
      const value=num(row.actions?.find(a=>a.action_type===type)?.value);
      if(value!=null)return value;
    }
    return null;
  }
  return {...x,page:pick('offsite_conversion.fb_pixel_page_view','page_view'),
    landing:pick('landing_page_view','omni_landing_page_view'),
    content:pick('offsite_conversion.fb_pixel_view_content','view_content','omni_view_content'),
    cart:pick('offsite_conversion.fb_pixel_add_to_cart','add_to_cart','omni_add_to_cart'),
    checkout:pick('offsite_conversion.fb_pixel_initiate_checkout','initiate_checkout','omni_initiated_checkout'),
    payment:pick('offsite_conversion.fb_pixel_add_payment_info','add_payment_info'),
    buys:pick('offsite_conversion.fb_pixel_purchase','purchase','omni_purchase'),
    messages:pick('onsite_conversion.messaging_conversation_started_7d')};
}
export const transitions={
  pageContentRate:['page','content','PageView → conteúdo'],
  landingContentRate:['landing','content','Destino → conteúdo'],
  contentCartRate:['content','cart','Conteúdo → carrinho'],
  cartCheckoutRate:['cart','checkout','Carrinho → checkout'],
  checkoutPaymentRate:['checkout','payment','Checkout → pagamento'],
  paymentBuyRate:['payment','buys','Pagamento → compra'],
  cartPaymentRate:['cart','payment','Carrinho → pagamento']
};
export function aggregateMetrics(rows){
  const x=total(rows);
  for(const k of [...Object.keys(stageNames),'messages'])x[k]=sum(rows,k);
  for(const [key,[from,to]] of Object.entries(transitions))x[key]=ratio(x[to],x[from],100);
  return {...x,cpp:ratio(x.spend,x.buys),cartRate:ratio(x.buys,x.cart,100),
    pageRate:ratio(x.buys,x.page,100),landingRate:ratio(x.buys,x.landing,100)};
}
export function conversionAccount(a,x){
  return a.platform==='Meta'&&(/yellow\s*box|festa\s*da\s*lil|r[eé]veillon/i.test(a.name)||['content','cart','checkout','payment','buys'].some(k=>x?.[k]!=null));
}
export function windowFor(plan,today){
  const week=plan.frequency==='week',wd=new Date(today).getUTCDay();
  const start=week?shift(today,-((wd-Number(plan.reset)+7)%7)):today.slice(0,8)+'01';
  const end=week?shift(start,6):shift(shift(start,32).slice(0,8)+'01',-1);
  return {start,end,elapsed:dayCount(start,today)-1,length:dayCount(start,end)};
}
export function pace(plan,today,spent,last7,debit){
  const {start,end,elapsed,length}=windowFor(plan,today);
  const budget=num(plan.budget),daily=elapsed>0&&spent!=null?spent/elapsed:ratio(last7,7);
  const remaining=budget!=null&&spent!=null?budget-spent:null;
  const projected=daily!=null&&spent!=null?spent+daily*(length-elapsed):null;
  const target=budget==null?null:budget*elapsed/length;
  const safe=remaining==null?null:Math.max(0,remaining)/(length-elapsed);
  const balance=plan.kind==='pre'?num(plan.balance):null;
  const estimated=balance!=null&&debit!=null?Math.max(0,balance-debit):null;
  const rate=ratio(last7,7)??daily;
  const days=estimated===0?0:ratio(estimated,rate);
  const ceiling=plan.kind==='card'?num(plan.limit):null;
  const alerts=[];
  if(days!=null&&days<=2)alerts.push('Confira o saldo informado. Autonomia estimada de até 2 dias.');
  if(remaining!=null&&remaining<=0)alerts.push('Orçamento do ciclo atingido.');
  else if(projected!=null&&budget!=null&&projected>budget)alerts.push('Projeção acima do orçamento.');
  if(ceiling!=null&&Math.max(spent??0,projected??0)>=ceiling)alerts.push('Revise o teto de mídia no cartão.');
  const reminder=plan.reminder===''||plan.reminder==null?null:Number(plan.reminder);
  if(reminder!=null&&reminder===new Date(today).getUTCDay())alerts.push('Hoje é dia de conferir o boleto.');
  return {start,end,elapsed,length,daily,remaining,projected,target,safe,estimated,days,alerts};
}
export function estimate(a,b){
  if(![a.n,a.x,b.n,b.x].every(Number.isSafeInteger)||[a,b].some(g=>g.n<1||g.x<0||g.x>g.n))return null;
  const pa=a.x/a.n,pb=b.x/b.n,diff=pb-pa;
  const enough=[a,b].every(g=>Math.min(g.x,g.n-g.x)>=10);
  const se=Math.sqrt(pa*(1-pa)/a.n+pb*(1-pb)/b.n);
  return {pa,pb,diff,low:enough?diff-1.96*se:null,high:enough?diff+1.96*se:null};
}
export const delta=(v,b)=>v!=null&&b>0?(v-b)*100/b:null;
export function analyze(x,baseline){
  for(const [cost,count] of [['cpp','buys'],['cpl','leads'],['cpa','conversions'],['cpc','clicks']]){
    const change=delta(x[cost],baseline[cost]);
    if(change==null||Math.min(x[count],baseline[count])<(count==='clicks'?30:10))continue;
    return {cost,count,change,flag:Math.abs(change)>=25};
  }
  return null;
}
