export const num = v => (typeof v==='number'||typeof v==='string'&&v.trim())&&Number.isFinite(+v)?+v:null;
export const ratio = (a,b,k=1) => a!=null&&b>0?a*k/b:null;
export const sum = (rows,key) => rows.length&&rows.every(r=>r[key]!=null)
  ? rows.reduce((s,r)=>s+r[key],0):null;
export const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
export function period(mode,day) {
  const until=shift(day,-1);
  if(mode==='month'||mode==='last') {
    const start=day.slice(0,8)+'01', end=shift(start,-1), prior=end.slice(0,8)+'01';
    if(mode==='last') return [shift(prior,-1).slice(0,8)+'01',prior,end];
    if(start===day) return null;
    return [prior,start,until,Math.min(+end.slice(-2),+until.slice(-2))];
  }
  return [shift(day,-2*mode),shift(day,-mode),until];
}
export function metrics(row,platform) {
  const google=platform==='Google', m=google?row.metrics||{}:row;
  const action=type=>num(row.actions?.find(x=>x.action_type===type)?.value);
  const cost=num(google?m.costMicros:m.spend);
  const spend=cost===null?null:cost/(google?1e6:1);
  const leads=google?null:action('lead');
  const sales=google?null:action('purchase');
  return derived({
    date:google?row.segments?.date:row.date_start,spend,leads,
    clicks:num(m.clicks),impressions:num(m.impressions),reach:num(m.reach),
    conversions:google?num(m.conversions):sales,
    roas:google?ratio(num(m.conversionsValue),spend):num(row.purchase_roas?.find(x=>x.action_type==='omni_purchase')?.value??(row.purchase_roas?.length===1?row.purchase_roas[0].value:null)),
    name:google?[row.campaign?.name,row.adGroup?.name,row.adGroupAd?.ad?.name||row.adGroupAd?.ad?.id].filter(Boolean).join(' / '):
      [row.campaign_name,row.adset_name,row.ad_name].filter(Boolean).join(' / ')
  });
}
function derived(x) {
  return {...x,cpc:ratio(x.spend,x.clicks),cpm:ratio(x.spend,x.impressions,1000),
    ctr:ratio(x.clicks,x.impressions,100),cpl:ratio(x.spend,x.leads),cpa:ratio(x.spend,x.conversions)};
}
export function total(rows) {
  return derived(Object.fromEntries(['spend','clicks','impressions','leads','conversions'].map(k=>[k,sum(rows,k)])));
}
export function slice(rows,p,old=false) {
  const [prev,start,end,n]=p;
  const from=old?prev:start,to=old?(n?shift(prev,n-1):shift(start,-1)):end;
  return total(rows.filter(x=>x.date>=from&&x.date<=to));
}
export function signals(a) {
  if(a.failed) return [0,'Leitura incompleta','Atualize a conta e confira as permissões.'];
  if(a.blocked) return [1,'Conta fora do status ativo','Confira o motivo na plataforma de origem.'];
  if(a.now.spend==null) return [2,'Sem investimento informado','Confira a entrega e o período selecionado.'];
  if(a.now.spend===0&&a.old.spend>0) return [1,'Entrega sem gasto','Verifique a programação e o status das campanhas.'];
  const c=ratio(a.now.cpc,a.old.cpc);
  if(c>=1.25&&Math.min(a.now.clicks,a.old.clicks)>=30) return [3,'CPC subiu '+Math.round((c-1)*100)+'%','Compare CTR e CPM por campanha antes de revisar os criativos.'];
  if(a.now.ctr>0&&a.old.ctr>0&&a.now.ctr>=a.old.ctr*1.2&&c&&c<=1&&a.now.clicks>=30)
    return [4,'CTR maior com CPC estável ou menor','Identifique anúncios com potencial para um novo teste.'];
  return null;
}
