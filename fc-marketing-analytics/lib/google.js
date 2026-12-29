import { createPrivateKey, sign } from 'node:crypto';
import { SafeError, range } from './meta.js';

const fail = message => { throw new SafeError(message); };
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/adwords';
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

export function normalizeGoogleId(value) {
  if (typeof value !== 'string' || !/^(\d{10}|\d{3}-\d{3}-\d{4})$/.test(value)) fail('ID Google Ads inválido: informe os 10 dígitos.');
  return value.replaceAll('-', '');
}

function config() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw || !process.env.GOOGLE_ADS_MCC_ID) fail('Google Ads ainda não configurado no servidor.');
  const mcc = normalizeGoogleId(process.env.GOOGLE_ADS_MCC_ID);
  const version = process.env.GOOGLE_ADS_API_VERSION || 'v26';
  if (!/^v\d{2}$/.test(version)) fail('Versão Google Ads inválida.');
  let credential, key;
  try {
    credential = JSON.parse(raw);
    if (credential.type !== 'service_account' || typeof credential.client_email !== 'string' ||
        !credential.client_email.endsWith('.iam.gserviceaccount.com') ||
        typeof credential.private_key !== 'string') throw Error();
    key = createPrivateKey(credential.private_key);
    if (key.asymmetricKeyType !== 'rsa') throw Error();
  } catch { fail('Credencial Google inválida. Configure o JSON da conta de serviço.'); }
  return { mcc, version, email: credential.client_email, key };
}

let cached;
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

async function accessToken(c) {
  if (cached?.email === c.email && cached.source === process.env.GOOGLE_SERVICE_ACCOUNT_JSON && cached.expires > Date.now()+60000) return cached.token;
  const now = Math.floor(Date.now()/1000);
  const assertion = encode({alg:'RS256',typ:'JWT'}) + '.' + encode({iss:c.email,scope:SCOPE,aud:TOKEN_URL,iat:now,exp:now+3600});
  const jwt = assertion + '.' + sign('RSA-SHA256',Buffer.from(assertion),c.key).toString('base64url');
  const result = await jsonRequest(TOKEN_URL,{
    method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt})
  },'OAuth Google');
  if (typeof result.access_token !== 'string' || !result.access_token) fail('OAuth Google não retornou token.');
  cached = {email:c.email,source:process.env.GOOGLE_SERVICE_ACCOUNT_JSON,token:result.access_token,expires:Date.now()+Math.min(Number(result.expires_in)||0,3600)*1000};
  return cached.token;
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

export async function googleAccounts() {
  return {...await discover(config()),platform:'google_ads',authorization:'MCC_service_account'};
}

export async function googleAudit() {
  const r=await googleAccounts();
  return {platform:'google_ads',connected:true,discovered_accounts:r.accounts.length,truncated:r.truncated,backend_read_only:true,google_ads_role:'needs_manual_confirmation',note:'A consulta comprova acesso à hierarquia. O papel Somente leitura deve ser confirmado na MCC; o escopo OAuth adwords não distingue leitura e escrita.'};
}

async function authorized(c,input) {
  const id=normalizeGoogleId(input);
  const data=await discover(c);
  const account=data.accounts.find(a=>a.id===id);
  if(!account) fail('Conta não encontrada na hierarquia autorizada da MCC; acesso bloqueado.');
  return account;
}

export async function googleStatus(input) {
  const account=await authorized(config(),input);
  return {platform:'google_ads',...account,prepaid_available:null,recharge_required:null,note:'Status administrativo da conta; saldo, cobrança e necessidade de recarga não verificados.'};
}

const metrics='metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value, metrics.all_conversions';
export async function googleInsights(input,since,until,level='account') {
  const period=range(since,until);
  if(!['account','campaign'].includes(level)) fail('Nível Google Ads inválido.');
  const c=config();
  const account=await authorized(c,input);
  const fields=level==='campaign'?'campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type':'customer.id, customer.descriptive_name, customer.currency_code';
  const from=level==='campaign'?'campaign':'customer';
  const p=await search(c,account.id,"SELECT "+fields+", "+metrics+" FROM "+from+" WHERE segments.date BETWEEN '"+period.since+"' AND '"+period.until+"'");
  return {platform:'google_ads',account,period,level,rows:p.rows,truncated:p.truncated,note:'costMicros está em milionésimos da moeda da conta; conversions pode incluir diferentes ações e valores fracionários. Não confundir com leads nem somar moedas diferentes. Campos ausentes não significam zero. Investimento não é saldo disponível.'};
}
