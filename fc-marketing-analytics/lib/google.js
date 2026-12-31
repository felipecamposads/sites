import { SafeError, range } from './meta.js';

const fail = message => { throw new SafeError(message); };
const STS_URL = 'https://sts.googleapis.com/v1/token';
const SCOPE = 'https://www.googleapis.com/auth/adwords';
const defaultOidc = async audience => (await import('@vercel/oidc')).getVercelOidcToken({audience});

export function normalizeGoogleId(value) {
  if (typeof value !== 'string' || !/^(\d{10}|\d{3}-\d{3}-\d{4})$/.test(value)) fail('ID Google Ads inválido: informe os 10 dígitos.');
  return value.replaceAll('-', '');
}

function config(getOidcToken=defaultOidc) {
  const {GCP_AUDIENCE:audience,GCP_SERVICE_ACCOUNT_EMAIL:email,GOOGLE_ADS_MCC_ID:mccValue}=process.env;
  if (!audience || !email || !mccValue) fail('Google Ads ainda não configurado no servidor.');
  if (!/^https:\/\/iam\.googleapis\.com\/projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/.test(audience) ||
      !/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(email)) fail('Configuração WIF Google inválida.');
  const mcc=normalizeGoogleId(mccValue);
  const version=process.env.GOOGLE_ADS_API_VERSION||'v26';
  if (!/^v\d{2}$/.test(version)) fail('Versão Google Ads inválida.');
  return {mcc,version,audience,email,getOidcToken};
}

async function jsonRequest(url, options, service) {
  try {
    const response = await fetch(url, {...options, redirect:'error', signal:AbortSignal.timeout(12000)});
    if (!response.ok) fail(service + ' recusou a consulta (HTTP ' + response.status + ').');
    const data = await response.json();
    if (!data || typeof data !== 'object' || data.error) fail(service + ' retornou uma resposta inválida.');
    return data;
  } catch(e) {
    if (e instanceof SafeError) throw e;
    fail('Falha de comunicação com ' + service + '.');
  }
}

async function exchange(c) {
  let oidc;
  try { oidc=await c.getOidcToken(c.audience); } catch { fail('OIDC Vercel indisponível; confirme a configuração do projeto.'); }
  if(typeof oidc!=='string'||!oidc) fail('OIDC Vercel indisponível.');
  const sts=await jsonRequest(STS_URL,{
    method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({
      grant_type:'urn:ietf:params:oauth:grant-type:token-exchange',
      audience:c.audience.replace('https:',''),
      scope:'https://www.googleapis.com/auth/cloud-platform',
      requested_token_type:'urn:ietf:params:oauth:token-type:access_token',
      subject_token_type:'urn:ietf:params:oauth:token-type:jwt',
      subject_token:oidc
    })
  },'Federação Google STS');
  if(typeof sts.access_token!=='string'||!sts.access_token) fail('Federação Google não retornou token.');
  const result=await jsonRequest('https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+encodeURIComponent(c.email)+':generateAccessToken',{
    method:'POST',headers:{Authorization:'Bearer '+sts.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({scope:[SCOPE],lifetime:'900s'})
  },'Credenciais IAM Google');
  if(typeof result.accessToken!=='string'||!result.accessToken) fail('IAM Google não retornou token.');
  return result.accessToken;
}

function accessToken(c) {
  // Reuse one token only within this server-side tool call.
  c.tokenPromise ??= exchange(c);
  return c.tokenPromise;
}

// Somente GoogleAdsService.Search; a API usa POST para consultas GAQL de leitura.
async function search(c, id, query, maxPages=5) {
  const token = await accessToken(c);
  const rows = [];
  let pageToken;
  for(let i=0;i<maxPages;i++) {
    const data = await jsonRequest('https://googleads.googleapis.com/'+c.version+'/customers/'+id+'/googleAds:search',{
      method:'POST',
      headers:{Authorization:'Bearer '+token,'login-customer-id':c.mcc,'Content-Type':'application/json'},
      body:JSON.stringify({query,...(pageToken?{pageToken}:{})})
    },'Google Ads');
    if (data.results !== undefined && !Array.isArray(data.results)) fail('Google Ads retornou resultados inválidos.');
    rows.push(...(data.results||[]));
    if (!data.nextPageToken) return {rows,truncated:false};
    if(typeof data.nextPageToken!=='string'||pageToken===data.nextPageToken) return {rows,truncated:true};
    pageToken=data.nextPageToken;
  }
  return {rows,truncated:true};
}

async function discover(c) {
  const data = await search(c,c.mcc,
    'SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code, customer_client.time_zone, customer_client.level, customer_client.status, customer_client.manager, customer_client.test_account FROM customer_client WHERE customer_client.manager = FALSE AND customer_client.level > 0',20);
  const accounts = [];
  for(const row of data.rows) {
    const a = row.customerClient;
    if(!a || !/^\d{10}$/.test(String(a.id)) || a.manager === true || a.testAccount === true || String(a.id)===c.mcc) continue;
    accounts.push({id:String(a.id),name:a.descriptiveName??null,currency:a.currencyCode??null,time_zone:a.timeZone??null,status:a.status??null,level:a.level??null});
  }
  return {accounts:[...new Map(accounts.map(a=>[a.id,a])).values()],truncated:data.truncated};
}

export async function googleAccounts(getOidcToken) {
  return {...await discover(config(getOidcToken)),platform:'google_ads',authorization:'MCC_service_account_WIF'};
}

export async function googleAudit(getOidcToken) {
  const r=await googleAccounts(getOidcToken);
  return {platform:'google_ads',connected:true,discovered_accounts:r.accounts.length,truncated:r.truncated,backend_read_only:true,google_ads_role:'needs_manual_confirmation',note:'A consulta comprova acesso à hierarquia. O papel Somente leitura deve ser confirmado na MCC; o escopo OAuth adwords não distingue leitura e escrita.'};
}

async function authorized(c,input) {
  const id=normalizeGoogleId(input);
  const data=await discover(c);
  const account=data.accounts.find(a=>a.id===id);
  if(!account) fail('Conta não encontrada na hierarquia autorizada da MCC; acesso bloqueado.');
  return account;
}

export async function googleStatus(input,getOidcToken) {
  const account=await authorized(config(getOidcToken),input);
  return {platform:'google_ads',...account,prepaid_available:null,recharge_required:null,note:'Status administrativo da conta; saldo, cobrança e necessidade de recarga não verificados.'};
}

const metrics='metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value, metrics.all_conversions';
export async function googleInsights(input,since,until,level='account',getOidcToken,report=false) {
  const period=range(since,until);
  if(!['account','campaign','ad','adset','daily'].includes(level)) fail('Nível Google Ads inválido.');
  const c=config(getOidcToken);
  const account=await authorized(c,input);
  const [from,fields]=({
    account:['customer','customer.id, customer.descriptive_name, customer.currency_code'],
    daily:['customer','segments.date'],
    campaign:['campaign','campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type'],
    adset:['ad_group','campaign.name, ad_group.id, ad_group.name'],
    ad:['ad_group_ad','campaign.name, ad_group.name, ad_group_ad.ad.id, ad_group_ad.ad.name']
  })[level];
  const p=await search(c,account.id,"SELECT "+fields+", "+metrics+" FROM "+from+" WHERE segments.date BETWEEN '"+period.since+"' AND '"+period.until+"'");
  if(report && level==='campaign' && !p.truncated && p.rows.length){
    const where=" FROM campaign WHERE segments.date BETWEEN '"+period.since+"' AND '"+period.until+"'";
    // Segmented rows are separate from spend, so costs and impressions are never duplicated.
    const [actions,links]=await Promise.allSettled([
      search(c,account.id,"SELECT campaign.id, segments.conversion_action, segments.conversion_action_name, metrics.all_conversions"+where),
      search(c,account.id,"SELECT campaign.id, segments.click_type, metrics.clicks"+where+" AND segments.click_type = 'URL_CLICKS'")
    ]);
    const byCampaign=result=>{
      if(result.status!=='fulfilled'||result.value.truncated)return null;
      return Object.groupBy(result.value.rows,r=>String(r.campaign?.id));
    };
    const conversions=byCampaign(actions),clicks=byCampaign(links);
    for(const row of p.rows){
      const key=String(row.campaign?.id);
      const values=conversions?.[key]||[];
      row.conversionActions=conversions?values.filter(x=>x.segments?.conversionAction && x.segments.conversionActionName)
        .map(x=>({id:x.segments.conversionAction,name:x.segments.conversionActionName,count:x.metrics?.allConversions??null})):null;
      const urls=clicks?.[key];
      row.urlClicks=urls?.length===1&&urls[0].segments?.clickType==='URL_CLICKS'?urls[0].metrics?.clicks??null:null;
    }
  }
  return {platform:'google_ads',account,period,level,rows:p.rows,truncated:p.truncated,note:'costMicros está em milionésimos da moeda da conta; conversions pode incluir diferentes ações e valores fracionários. Não confundir com leads nem somar moedas diferentes. Campos ausentes não significam zero. Investimento não é saldo disponível.'};
}
