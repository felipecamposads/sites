import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleAccounts, googleAudit, googleInsights, googleStatus, normalizeGoogleId } from '../lib/google.js';
import { tools, call } from '../lib/tools.js';

test('Google Ads exige configuração e valida IDs',async()=>{
  delete process.env.GCP_AUDIENCE;
  delete process.env.GOOGLE_ADS_MCC_ID;
  await assert.rejects(googleAccounts(),/não configurado/);
  assert.equal(normalizeGoogleId('123-456-7890'),'1234567890');
  assert.throws(()=>normalizeGoogleId('1234567890 OR 1=1'),/inválido/);
});

test('Google Ads: OAuth, paginação, isolamento MCC e insights exclusivamente Search', async t=>{
  const mcc='1234567890',client='2345678901',second='3456789012';
  const audience='https://iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/mock/providers/mock';
  const env={GCP_AUDIENCE:audience,GCP_SERVICE_ACCOUNT_EMAIL:'mock@test.iam.gserviceaccount.com',GOOGLE_ADS_MCC_ID:mcc};
  const oidc=async aud=>{assert.equal(aud,audience);return 'mock-oidc';};
  const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  Object.assign(process.env,env);
  const fetchBefore=global.fetch;
  t.after(()=>{global.fetch=fetchBefore;for(const [k,v] of Object.entries(old))v===undefined?delete process.env[k]:process.env[k]=v;});
  const requests=[];
  global.fetch=async(url,opts)=>{
    requests.push(String(url));
    assert.equal(opts.method,'POST');
    assert.equal(opts.redirect,'error');
    if(url==='https://sts.googleapis.com/v1/token'){
      assert.equal(opts.body.get('grant_type'),'urn:ietf:params:oauth:grant-type:token-exchange');
      assert.equal(opts.body.get('audience'),audience.replace('https:',''));
      assert.equal(opts.body.get('subject_token'),'mock-oidc');
      return Response.json({access_token:'mock-sts'});
    }
    if(url.startsWith('https://iamcredentials.googleapis.com/')){
      assert.equal(opts.headers.Authorization,'Bearer mock-sts');
      assert.ok(url.endsWith('mock%40test.iam.gserviceaccount.com:generateAccessToken'));
      assert.deepEqual(JSON.parse(opts.body),{scope:['https://www.googleapis.com/auth/adwords'],lifetime:'900s'});
      return Response.json({accessToken:'mock'});
    }
    assert.equal(opts.headers['login-customer-id'],mcc);
    assert.equal(opts.headers.Authorization,'Bearer mock');
    const {query,pageToken}=JSON.parse(opts.body);
    assert.match(query,/^SELECT /);
    if(url.endsWith('/'+mcc+'/googleAds:search')){
      assert.match(query,/customer_client.manager = FALSE/);
      return Response.json(pageToken?{results:[{customerClient:{id:second,manager:false}}]}:{results:[{customerClient:{id:client,descriptiveName:'Mock',currencyCode:'BRL',status:'ENABLED'}},{customerClient:{id:'4567890123',testAccount:true}}],nextPageToken:'next'});
    }
    assert.ok(url.endsWith('/'+client+'/googleAds:search'));
    assert.match(query,/segments.date BETWEEN '2026-12-01' AND '2026-12-07'/);
    return Response.json({results:[{metrics:{costMicros:'1230000',conversions:1.5}}]});
  };
  const listed=await googleAccounts(oidc);
  assert.deepEqual(listed.accounts.map(a=>a.id),[client,second]);
  assert.equal(listed.truncated,false);
  assert.equal((await googleAudit(oidc)).discovered_accounts,2);
  assert.equal((await googleStatus(client,oidc)).prepaid_available,null);
  const result=await googleInsights(client,'2026-12-01','2026-12-07','account',oidc);
  assert.equal(result.rows[0].metrics.costMicros,'1230000');
  assert.equal(result.account.currency,'BRL');
  const start=requests.length;
  await assert.rejects(googleInsights('9999999999','2026-12-01','2026-12-07','account',oidc),/acesso bloqueado/);
  assert.ok(requests.slice(start).filter(u=>u.includes('googleads.googleapis.com')).every(u=>u.endsWith('/'+mcc+'/googleAds:search')));
  await assert.rejects(googleInsights(client,"2026-12-01' OR 1=1",'2026-12-07'),/período válido/);
  await assert.rejects(googleAccounts(async()=>{throw new Error('secret-error');}),/OIDC Vercel indisponível/);
  assert.equal(tools.filter(x=>x.name.includes('google')).length,6);
  await assert.rejects(call('update_google_campaign',{}),/inexistente/);
});
