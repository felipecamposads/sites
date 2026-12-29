import test from 'node:test';
import assert from 'node:assert/strict';
import {call} from '../lib/tools.js';
import {googleInsights} from '../lib/google.js';
const args={account_id:'123456',since:'2026-12-11',until:'2026-12-17'};
test('o relatório opt-in preserva os campos originais e a autorização da Meta',async t=>{
  Object.assign(process.env,{META_APP_ID:'123',META_APP_SECRET:'mock',META_ACCESS_TOKEN:'mock'});
  let partial=false;
  t.mock.method(globalThis,'fetch',async(u,opts)=>{
    assert.equal(opts.method,'GET');
    if(u.pathname.endsWith('/debug_token'))return Response.json({data:{app_id:'123',is_valid:true,scopes:['ads_read']}});
    if(u.pathname.endsWith('/me/adaccounts'))return Response.json({data:[{id:'act_123456'}]});
    assert.ok(u.pathname.endsWith('/act_123456/insights'));
    const fields=u.searchParams.get('fields');
    if(partial&&fields.includes('instagram_profile_follow'))return Response.json({error:{code:100}},{status:400});
    const data={campaign_id:'42',spend:'10',instagram_profile_visits:'100',instagram_profile_follow:'0'};
    return Response.json({data:[Object.fromEntries(Object.entries(data).filter(([k])=>fields.split(',').includes(k)))]});
  });
  const query=opts=>call('get_campaign_insights',{...args,...opts});
  await assert.rejects(query({report:'other'}));
  await assert.rejects(query({account_id:'234567',report:'whatsapp'}));
  assert.equal((await query({})).rows[0].instagram_profile_visits,undefined);
  assert.equal((await query({report:'whatsapp'})).rows[0].instagram_profile_follow,'0');
  partial=true;
  const result=(await query({report:'whatsapp'})).rows[0];
  assert.equal(result.spend,'10');
  assert.equal(result.instagram_profile_visits,'100');
  assert.equal(result.instagram_profile_follow,null);
});
test('Google separa cliques de URL e ações sem duplicar investimento',async t=>{
  Object.assign(process.env,{GCP_AUDIENCE:'https://iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/mock/providers/mock',GCP_SERVICE_ACCOUNT_EMAIL:'mock@test.iam.gserviceaccount.com',GOOGLE_ADS_MCC_ID:'1234567890'});
  const campaign={id:'99'};
  let fail=false;
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.startsWith('https://sts.googleapis.com/'))return Response.json({access_token:'mock'});
    if(url.startsWith('https://iamcredentials.googleapis.com/'))return Response.json({accessToken:'mock'});
    assert.ok(url.endsWith('/googleAds:search'));
    const q=JSON.parse(opts.body).query;
    if(q.includes('FROM customer_client'))return Response.json({results:[{customerClient:{id:'2345678901'}}]});
    if(q.includes('segments.conversion_action')){
      if(fail)return Response.json({error:{}},{status:400});
      return Response.json({results:['Clique WPP','Telefone'].map((name,i)=>({campaign,segments:{conversionActionName:name,conversionAction:'id'+i},metrics:{allConversions:i+15}}))});
    }
    if(q.includes('segments.click_type'))return Response.json({results:[{campaign,segments:{clickType:'URL_CLICKS'},metrics:{clicks:'82'}}]});
    return Response.json({results:[{campaign,metrics:{clicks:'88',costMicros:'447270000'}}]});
  });
  const read=async report=>(await googleInsights('2345678901',args.since,args.until,'campaign',async()=>'mock',report)).rows[0];
  assert.equal((await read(false)).urlClicks,undefined);
  const row=await read(true);
  assert.equal(row.urlClicks,'82');
  assert.equal(row.conversionActions.length,2);
  assert.equal(row.conversionActions[0].count,15);
  assert.equal(row.metrics.costMicros,'447270000');
  fail=true;
  assert.equal((await read(true)).conversionActions,null);
});
