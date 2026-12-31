import {createHmac} from 'node:crypto';
export class SafeError extends Error {constructor(message){super(message);this.name='SafeError'}}
const fail=m=>{throw new SafeError(m)};
const idOf=x=>String(x??'').replace(/^act_/,'');
export function normalizeAccountId(input){const id=idOf(input);if(!/^\d{5,30}$/.test(id))fail('ID de conta inválido.');return 'act_'+id}
const graphVersion=()=>{const v=process.env.META_GRAPH_VERSION||'v27.0';if(!/^v\d{1,2}\.0$/.test(v))fail('Versão Graph inválida.');return v};
async function graph(path,params={},auth=process.env.META_ACCESS_TOKEN,proof=true){if(!auth)fail('Credencial Meta não configurada.');const u=new URL('https://graph.facebook.com/'+graphVersion()+'/'+path);for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));if(proof&&process.env.META_APP_SECRET)u.searchParams.set('appsecret_proof',createHmac('sha256',process.env.META_APP_SECRET).update(auth).digest('hex'));let data;try{const res=await fetch(u,{method:'GET',headers:{Authorization:'Bearer '+auth,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});data=await res.json();if(!res.ok||data.error)fail('Meta recusou a consulta (código '+(Number(data?.error?.code)||res.status)+', subcódigo '+(Number(data?.error?.error_subcode)||0)+').');}catch(e){if(e instanceof SafeError)throw e;fail('Falha de comunicação com a Meta.')}return data}
export async function audit(){const {META_APP_ID:id,META_APP_SECRET:secret,META_ACCESS_TOKEN:token}=process.env;if(!id||!secret||!token)fail('Configure META_ACCESS_TOKEN, META_APP_ID e META_APP_SECRET para auditar os escopos.');const {data}=await graph('debug_token',{input_token:token},id+'|'+secret,false);const scopes=Array.isArray(data?.scopes)?data.scopes:[];const valid=data?.is_valid===true&&String(data.app_id)===id;const readOnly=valid&&scopes.includes('ads_read')&&scopes.every(s=>['ads_read','public_profile'].includes(s));return {valid,readOnly,scopes,expires_at:data?.expires_at??null,app_verified: String(data?.app_id)===id}}
export async function requireReadOnly(){const a=await audit();if(!a.readOnly)fail('Token inválido, aplicativo divergente ou escopos não restritos à leitura; acesso bloqueado.');return a}
async function pages(path,params,max=5){let rows=[],after;for(let n=0;n<max;n++){const d=await graph(path,{...params,limit:100,...(after?{after}:{})});rows.push(...(Array.isArray(d.data)?d.data:[]));if(!d.paging?.next)return {rows,truncated:false};if(!d.paging?.cursors?.after||d.paging.cursors.after===after)return {rows,truncated:true};after=d.paging.cursors.after}return {rows,truncated:true}}
const accountFields='id,name,currency,account_status,timezone_name';
export async function accounts(){await requireReadOnly();const p=await pages('me/adaccounts',{fields:accountFields},50);return {accounts:p.rows,truncated:p.truncated,authorization:'system_user'}}
export async function accountId(input){const id=normalizeAccountId(input);const p=await accounts();if(!p.accounts.some(a=>idOf(a.id)===idOf(id)))fail(p.truncated?'Conta não encontrada na descoberta parcial; acesso bloqueado.':'Conta não atribuída ao System User; acesso bloqueado.');return id}
const moneyRaw=x=>typeof x==='string'&&/^-?\d+$/.test(x)?x: Number.isSafeInteger(x)?String(x):null;
export function financialView(a){const cap=moneyRaw(a.spend_cap),spent=moneyRaw(a.amount_spent),due=moneyRaw(a.balance);return {currency:a.currency??null,account_status:a.account_status??null,amount_due_minor:due,spend_cap_minor:cap,amount_spent_toward_cap_minor:spent,remaining_cap_minor:cap!==null&&spent!==null&&BigInt(cap)>0n?(BigInt(cap)>BigInt(spent)?BigInt(cap)-BigInt(spent):0n).toString():null,is_prepay_account:typeof a.is_prepay_account==='boolean'?a.is_prepay_account:null,prepaid_available:null,recharge_required:null,note:'balance = valor devido; limite de gasto não é saldo pré-pago. Valores financeiros em unidade monetária mínima; saldo disponível e recarga não confirmados.'}}
export async function finance(input){const id=await accountId(input);const a=await graph(id,{fields:'id,name,currency,account_status,spend_cap,amount_spent,balance'});try{const f=await graph(id,{fields:'is_prepay_account'});a.is_prepay_account=f.is_prepay_account}catch(e){if(!(e instanceof SafeError))throw e}return {id:a.id,name:a.name,...financialView(a)}}
export function range(since,until){const valid=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;if(!valid(since)||!valid(until)||since>until||(Date.parse(until)-Date.parse(since))/86400000>90)fail('Informe período válido de até 91 dias (YYYY-MM-DD).');return {since,until}}
export async function insights(input,since,until,level='account',profile=false){const period=range(since,until);const id=await accountId(input);if(!['account','campaign','ad','daily','adset'].includes(level))fail('Nível inválido.');const common='account_id,account_currency,date_start,date_stop,spend,impressions,reach,clicks,inline_link_clicks,ctr,cpc,cpm,actions,cost_per_action_type,action_values,purchase_roas';const extra=level==='adset'?',campaign_id,campaign_name,adset_id,adset_name':level==='campaign'?',campaign_id,campaign_name':level==='ad'?',campaign_id,campaign_name,ad_id,ad_name':'';const read=fields=>pages(id+'/insights',{fields,...(level==='daily'?{level:'account',time_increment:1}:{level}),time_range:JSON.stringify(period)});
const p=profile&&level==='campaign'?await profileRead(read,common+extra):await read(common+extra);
return {period,level,rows:p.rows,truncated:p.truncated,note:'Métricas da Meta; diferencie tipos de actions. Não some conversões sobrepostas nem moedas diferentes. Ausente não significa zero.'}}
export async function status(input){const id=await accountId(input);return graph(id,{fields:'id,name,currency,account_status,disable_reason,timezone_name'})}

async function profileRead(read,base){
  const visits='instagram_profile_visits',follows='instagram_profile_follow';
  try{return await read(base+','+visits+','+follows)}
  catch(e){
    if(!(e instanceof SafeError) || !e.message.includes('código 100,'))throw e;
  }
  // API versions can support only one field. Keep base data and distinguish missing from zero.
  const [basic,...parts]=await Promise.all([read(base),...[visits,follows].map(async field=>{
    try{
      const data=await read('campaign_id,'+field);
      if(!data.truncated)return new Map(data.rows.map(row=>[row.campaign_id,row[field]]));
    }catch(e){if(!(e instanceof SafeError))throw e}
    return new Map();
  })]);
  for(const row of basic.rows){
    row[visits]=parts[0].get(row.campaign_id)??null;
    row[follows]=parts[1].get(row.campaign_id)??null;
  }
  return basic;
}
