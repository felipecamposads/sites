import {authConfig,oauthAuth} from './auth.js';
import {range,normalizeAccountId} from './meta.js';
import {normalizeGoogleId} from './google.js';

const resource='https://fc-marketing-analytics.vercel.app/mcp';
const issuer='https://dev-my6kf3iperbft57p.us.auth0.com/';
export const preview=()=>process.env.VERCEL_ENV==='preview' &&
  process.env.WEB_ORIGIN==='https://fc-marketing-analytics-git-feat-fc-analytics-17aaf9-campos-4dad.vercel.app';
export const webConfig=()=>preview()?{issuer,resource}:authConfig();

// Only the existing MCP validates the operator, scope and JWT in preview.
// No Meta or Google service credentials are present in this environment.
async function rpc(authorization,name,args){
  if(!preview()||!/^Bearer [\w.-]{1,3800}$/.test(authorization))throw Error();
  const request=name?{method:'tools/call',params:{name,arguments:args}}:{method:'ping'};
  const r=await fetch(resource,{method:'POST',redirect:'error',cache:'no-store',
    signal:AbortSignal.timeout(30000),headers:{Authorization:authorization,'Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,...request})});
  if(!r.ok)throw Error();
  const data=await r.json();
  if(data.result?.isError && data.result.content?.[0]?.text==='Parâmetros inválidos.' && args?.report==='whatsapp'){
    const {report,...legacy}=args;
    return rpc(authorization,name,legacy);
  }
  if(data.id!==1||data.jsonrpc!=='2.0'||!data.result||data.error||data.result.isError)throw Error();
  if(!name)return true;
  return JSON.parse(data.result.content[0].text);
}
export async function webAuth(header){
  if(!preview())return oauthAuth(header);
  try{return await rpc(header)}catch{return false}
}
export function previewList(header){
  return [rpc(header,'list_ad_accounts',{}),rpc(header,'list_google_ad_accounts',{})];
}
export async function previewRead(header,{action,id,platform,level,since,until,start,previousEnd,report}){
  const meta=platform==='Meta';
  const account_id=meta?normalizeAccountId(id):normalizeGoogleId(id);
  if(action==='finance'&&meta)return rpc(header,'get_account_balance',{account_id});
  if(action!=='metrics')throw Error();
  if(level==='daily'){
    range(since,previousEnd);
    range(start,until);
    if(previousEnd>=start)throw Error();
    const name=meta?'generate_weekly_report':'get_google_account_insights';
    const read=(since,until)=>rpc(header,name,{account_id,since,until});
    const [old,now]=await Promise.all([read(since,previousEnd),read(start,until)]);
    return {periods:[old.rows,now.rows],truncated:!!(old.truncated||now.truncated)};
  }
  range(since,until);
  if(level==='account'){
    const {rows,truncated}=await rpc(header,meta?'generate_weekly_report':'get_google_account_insights',{account_id,since,until});
    return {rows,truncated};
  }
  if(level!=='campaign'&&!(level==='ad'&&meta))throw Error();
  const name=!meta?'get_google_campaign_insights':level==='ad'?'get_ad_insights':'get_campaign_insights';
  const options=report===true&&level==='campaign'?{report:'whatsapp'}:{};
  const {rows,truncated}=await rpc(header,name,{account_id,since,until,...options});
  return {rows,truncated};
}
