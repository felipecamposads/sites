import {webAuth,preview,previewList,previewRead} from '../lib/preview.js';
import {accounts,finance,range,insights} from '../lib/meta.js';
import {googleAccounts,googleInsights} from '../lib/google.js';
import {portfolio} from '../lib/vault.js';
import {bearer} from './session.js';

export default async function dashboard(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if(req.method!=='POST') return res.status(405).end();
  if(!process.env.WEB_ORIGIN || req.headers.origin!==process.env.WEB_ORIGIN ||
     req.headers['content-type']?.split(';')[0]!=='application/json') return res.status(403).end();
  if(!req.headers.host || new URL(process.env.WEB_ORIGIN).host!==req.headers.host ||
     !await webAuth(bearer(req))) return res.status(401).end();
  const {action,platform,id,since,until,level}=req.body||{};
  try {
    if(action==='open'||action==='seal')return res.json(portfolio(action,req.body.payload));
    if(action==='discover') {
      const results=await Promise.allSettled(preview()?previewList(bearer(req)):[accounts(),googleAccounts()]);
      return res.json(results.map((r,i)=>({platform:i?'Google':'Meta',
        ...(r.status==='fulfilled'?{accounts:r.value.accounts,truncated:r.value.truncated}:{error:true})})));
    }
    if(typeof id!=='string'||!['Google','Meta'].includes(platform)) return res.status(400).end();
    if(preview())return res.json(await previewRead(bearer(req),req.body));
    if(action==='finance'&&platform==='Meta') return res.json(await finance(id));
    if(action!=='metrics'||!['account','daily','campaign','adset','ad'].includes(level)) return res.status(400).end();
    range(since,until);
    const p=platform==='Meta'?await insights(id,since,until,level,req.body.report===true):
      await googleInsights(id,since,until,level,undefined,req.body.report===true);
    return res.json({rows:p.rows,truncated:p.truncated});
  } catch {return res.status(502).json({error:'Consulta indisponível'})}
}
