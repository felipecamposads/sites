import test from 'node:test';
import assert from 'node:assert/strict';
import {metrics,total,period,slice,signals} from '../public/model.js';
import dashboard from '../api/dashboard.js';
import session from '../api/session.js';
import {portfolio} from '../lib/vault.js';

test('separa ausência e zero, usa razão de totais',()=>{
  const a=metrics({spend:'0',clicks:'0',impressions:'100'},'Meta');
  const b=metrics({metrics:{costMicros:'2500000',clicks:2,impressions:100,conversions:0.5}},'Google');
  assert.equal(a.spend,0);
  assert.equal(b.leads,null);
  assert.equal(b.cpa,5);
  assert.equal(total([a,b]).ctr,1);
  assert.equal(total([a,{}]).spend,null);
  assert.equal(total([]).spend,null);
  assert.equal(metrics({spend:null},'Meta').spend,null);
});
test('ações Meta não se sobrepõem',()=>{
  const m=metrics({spend:12,actions:[{action_type:'lead',value:'4'},{action_type:'other',value:'4'}]},'Meta');
  assert.equal(m.cpl,3);
  assert.equal(m.conversions,null);
});
test('janelas fechadas na virada do ano e fevereiro',()=>{
  assert.deepEqual(period('last','2026-01-01'),['2025-11-01','2025-12-01','2025-12-31']);
  assert.equal(period('month','2026-01-01'),null);
  const p=period('month','2024-03-31');
  assert.equal(p[3],29);
  assert.equal(slice([{date:'2024-02-29',spend:2},{date:'2024-03-01',spend:5}],p,true).spend,2);
});
test('alertas de CPC exigem amostra',()=>{
  const a={now:{spend:30,cpc:2,clicks:29},old:{clicks:40,cpc:1}};
  assert.equal(signals(a),null);
  a.now.clicks++;
  assert.equal(signals(a)[0],3);
});
const res=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(s){this.code=s;return this},end(){}});
test('bloqueia requisições sem sessão e origens externas',async()=>{
  process.env.WEB_ORIGIN='https://example.org';
  for(const [origin,code] of [['https://example.org',401],['https://wrong.example',403]]){
    const r=res();
    await dashboard({method:'POST',headers:{origin,'content-type':'application/json'},body:{action:'discover'}},r);
    assert.equal(r.code,code);
  }
});
test('login PKCE e rejeição de callback com state divergente',async()=>{
  Object.assign(process.env,{WEB_ORIGIN:'https://example.org',WEB_CLIENT_ID:'test',MCP_OAUTH_ISSUER:'https://issuer.example/',MCP_RESOURCE_URL:'https://example.org/mcp',MCP_OAUTH_JWKS_URL:'https://issuer.example/keys',MCP_OAUTH_ALLOWED_SUB:'test'});
  const req={method:'GET',headers:{host:'example.org'},query:{action:'login'}},r=res();
  await session(req,r);
  assert.match(r.headers.Location,/code_challenge_method=S256/);
  assert.match(r.headers['Set-Cookie'],/Secure; HttpOnly/);
  await session({...req,query:{state:'wrong',code:'test'}},r);
  assert.equal(r.headers.Location,'/?login=failed');
});
test('carteira cifrada e vinculada ao operador',()=>{
  process.env.WEB_VAULT_SECRET='t'.repeat(40);
  const clients=[{id:crypto.randomUUID(),keys:[],currency:'BRL',goal:0,note:'teste',name:'Exemplo'}];
  const {payload}=portfolio('seal',clients);
  assert.deepEqual(portfolio('open',payload).clients,clients);
  process.env.MCP_OAUTH_ALLOWED_SUB='outro';
  assert.throws(()=>portfolio('open',payload));
});

test('status web não expõe credenciais e exige o domínio exato',async()=>{
  Object.assign(process.env,{WEB_ORIGIN:'https://example.org',WEB_CLIENT_ID:'test',MCP_OAUTH_ISSUER:'https://issuer.example/',MCP_RESOURCE_URL:'https://example.org/mcp',MCP_OAUTH_JWKS_URL:'https://issuer.example/keys',MCP_OAUTH_ALLOWED_SUB:'test'});
  for(const [host,configured] of [['example.org',true],['wrong.example',false],['example.org',false]]){
    if(host==='example.org'&&!configured) delete process.env.WEB_CLIENT_ID;
    const r=res();
    r.json=value=>assert.deepEqual(value,{configured});
    await session({method:'GET',headers:{host},query:{action:'status'}},r);
    assert.equal(r.code,200);
  }
});
