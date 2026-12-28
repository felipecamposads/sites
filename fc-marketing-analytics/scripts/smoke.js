// Production-only, read-only smoke test. Logs only status, never credentials,
// IDs, account names, financial amounts or performance metrics.
import {audit,accounts,finance,insights,SafeError} from '../lib/meta.js';
const log=(step,state,extra={})=>console.log('FC_SMOKE '+JSON.stringify({step,state,...extra}));
if(process.env.VERCEL_ENV!=='production'){log('meta','skipped_non_production');process.exit(0)}
try {
 const a=await audit();
 log('token',a.readOnly?'ok':'blocked',{valid:a.valid,app_verified:a.app_verified,ads_read:a.scopes.includes('ads_read'),unexpected_scopes:a.scopes.filter(s=>!['ads_read','public_profile'].includes(s)).length});
 if(!a.readOnly)process.exit(0);
 const list=await accounts();
 log('discovery','ok',{count:list.accounts.length,truncated:list.truncated});
 if(!list.accounts.length)process.exit(0);
 const id=list.accounts[0].id;
 try{const f=await finance(id);log('finance','ok',{amount_due_available:f.amount_due_minor!==null,spend_cap_available:f.spend_cap_minor!==null,prepaid_balance_confirmed:f.prepaid_available!==null})}catch(e){log('finance','failed',{reason:e instanceof SafeError?e.message:'Falha interna'})}
 try{const until=new Date(Date.now()-86400000).toISOString().slice(0,10);const since=new Date(Date.now()-7*86400000).toISOString().slice(0,10);const i=await insights(id,since,until);log('insights','ok',{has_rows:i.rows.length>0,truncated:i.truncated})}catch(e){log('insights','failed',{reason:e instanceof SafeError?e.message:'Falha interna'})}
} catch(e){log('meta','failed',{reason:e instanceof SafeError?e.message:'Falha interna'})}
