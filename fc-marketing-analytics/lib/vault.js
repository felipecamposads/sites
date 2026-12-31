import {createCipheriv,createDecipheriv,randomBytes,createHmac} from 'node:crypto';

// Only the encrypted portfolio is stored on the operator's device.
export function portfolio(action,payload) {
  const secret=process.env.WEB_VAULT_SECRET||process.env.WEB_CLIENT_SECRET;
  if(!secret||secret.length<32) return {enabled:false};
  const key=createHmac('sha256',secret).update('fc:clients:v1:'+process.env.MCP_OAUTH_ALLOWED_SUB).digest();
  if(action==='open'){
    if(!payload)return {enabled:true,clients:[]};
    if(typeof payload!=='string'||payload.length>500000) throw Error();
    const buf=Buffer.from(payload,'base64url');
    const cipher=createDecipheriv('aes-256-gcm',key,buf.subarray(0,12));
    cipher.setAuthTag(buf.subarray(12,28));
    const plain=Buffer.concat([cipher.update(buf.subarray(28)),cipher.final()]);
    return {enabled:true,clients:JSON.parse(plain.toString())};
  }
  const ops=payload?.version===3&&payload.accounts&&typeof payload.accounts==='object'&&!Array.isArray(payload.accounts);
  if(!ops&&(!Array.isArray(payload)||payload.some(c=>!c||!Array.isArray(c.keys)||
    !c.keys.every(k=>typeof k==='string')||!/^[-a-f0-9]{36}$/.test(c.id)||
    !['name','currency','note'].every(k=>typeof c[k]==='string')||
    !(c.goal===null||Number.isFinite(c.goal)&&c.goal>=0))))throw Error();
  const data=Buffer.from(JSON.stringify(payload));
  if(data.length>360000)throw Error();
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
  const body=Buffer.concat([cipher.update(data),cipher.final()]);
  return {enabled:true,payload:Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64url')};
}
