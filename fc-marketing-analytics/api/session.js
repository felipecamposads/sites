import {randomBytes, createHash} from 'node:crypto';
import {webConfig,webAuth,preview} from '../lib/preview.js';

const random = () => randomBytes(32).toString('base64url');
const cookie = (name,value,ttl) =>
  '__Host-fc_'+name+'='+value+'; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age='+ttl;

export function bearer(req) {
  return 'Bearer '+(req.cookies?.['__Host-fc_session'] || '');
}

export default async function session(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const {WEB_ORIGIN:origin, WEB_CLIENT_ID:client_id, WEB_CLIENT_SECRET:secret} = process.env;
  const cfg = webConfig();
  const action = req.query.action;
  const redirect = url => {res.setHeader('Location',url); return res.status(303).end()};
  if(action==='logout' && req.method==='POST' && origin && req.headers.origin===origin) {
    res.setHeader('Set-Cookie',cookie('session','',0));
    return redirect('/');
  }
  if(req.method!=='GET') return res.status(405).end();
  const configured=!!(cfg && client_id && origin && /^https:\/\/[a-z0-9.-]+$/.test(origin) &&
     new URL(origin).host===req.headers.host);
  if(action==='status')return res.status(200).json({configured,...(preview()?{aggregate:true}:{})});
  if(!configured)return redirect('/?login=config');
  const redirect_uri = origin+'/api/session';
  try {
    if(action==='login') {
      const state=random(), verifier=random();
      res.setHeader('Set-Cookie',cookie('flow',state+'.'+verifier,600));
      const params = new URLSearchParams({client_id,redirect_uri,state,response_type:'code',
        scope:'openid ads:read',audience:cfg.resource,code_challenge_method:'S256',
        code_challenge:createHash('sha256').update(verifier).digest('base64url')});
      return redirect(new URL('/authorize?'+params,cfg.issuer).href);
    }
    const [state,code_verifier] = (req.cookies?.['__Host-fc_flow']||'').split('.');
    const {code} = req.query;
    res.setHeader('Set-Cookie',cookie('flow','',0));
    if(!state || !code_verifier || state!==req.query.state || typeof code!=='string') throw Error();
    const r=await fetch(new URL('/oauth/token',cfg.issuer),{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
      body:new URLSearchParams({client_id,code,redirect_uri,code_verifier,
        grant_type:'authorization_code',...(secret?{client_secret:secret}:{})})
    });
    if(!r.ok) throw Error();
    const {access_token:token}=await r.json();
    if(typeof token!=='string'||token.length>3800||!await webAuth('Bearer '+token)) throw Error();
    res.setHeader('Set-Cookie',[cookie('flow','',0),cookie('session',token,3600)]);
    return redirect('/');
  } catch {return redirect('/?login=failed')}
}
