import test from 'node:test';
import assert from 'node:assert/strict';
import {webAuth,previewRead,preview} from '../lib/preview.js';
import session from '../api/session.js';

test('prévia delega a autorização ao MCP e restringe leituras',async t=>{
  Object.assign(process.env,{WEB_ORIGIN:'https://fc-marketing-analytics-git-feat-fc-analytics-17aaf9-campos-4dad.vercel.app',VERCEL_ENV:'preview',WEB_CLIENT_ID:'test'});
  const auth='Bearer test.token.test';
  let allowed=false;
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://fc-marketing-analytics.vercel.app/mcp');
    assert.equal(options.headers.Authorization,auth);
    const req=JSON.parse(options.body);
    calls.push(req);
    return {ok:allowed,json:async()=>({jsonrpc:'2.0',id:1,result:{content:[{text:'{"rows":[]}'}]}})};
  });
  assert.equal(await webAuth(auth),false);
  allowed=true;
  assert.equal(await webAuth(auth),true);
  const args={action:'metrics',platform:'Google',id:'1234567890',since:'2026-01-01',previousEnd:'2026-01-07',start:'2026-01-08',until:'2026-01-14',level:'daily'};
  const r=await previewRead(auth,args);
  assert.deepEqual(r.periods,[[],[]]);
  assert.equal(calls[2].params.name,'get_google_account_insights');
  assert.equal(calls[3].params.arguments.since,args.start);
  await previewRead(auth,{...args,since:'2026-07-03',previousEnd:'2026-09-30',start:'2026-10-01',until:'2026-12-29'});
  await assert.rejects(previewRead(auth,{...args,level:'account',since:'2025-01-01'}));
  await assert.rejects(previewRead(auth,{...args,level:'write'}));
  const res={setHeader(){},status(n){this.code=n;return this},json(v){this.result=v}};
  await session({method:'GET',headers:{host:new URL(process.env.WEB_ORIGIN).host},query:{action:'status'}},res);
  assert.equal(res.result.configured,true);
  process.env.VERCEL_ENV='production';
  assert.equal(preview(),false);
});

test('prévia aceita o MCP antigo sem criar métricas',async t=>{
  Object.assign(process.env,{VERCEL_ENV:'preview',WEB_ORIGIN:'https://fc-marketing-analytics-git-feat-fc-analytics-17aaf9-campos-4dad.vercel.app'});
  const requests=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const {params}=JSON.parse(options.body);
    requests.push(params);
    const result=params.arguments.report?{isError:true,content:[{text:'Parâmetros inválidos.'}]}:{content:[{text:'{"rows":[{"campaign_id":"123"}]}'}]};
    return Response.json({jsonrpc:'2.0',id:1,result});
  });
  const r=await previewRead('Bearer test.token.test',{platform:'Meta',id:'123456',level:'campaign',action:'metrics',report:true,since:'2026-12-11',until:'2026-12-17'});
  assert.deepEqual(r.rows,[{campaign_id:'123'}]);
  assert.equal(requests.length,2);
  assert.equal(requests[0].arguments.report,'whatsapp');
  assert.equal(requests[1].arguments.report,undefined);
});
