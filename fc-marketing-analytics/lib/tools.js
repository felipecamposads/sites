import * as m from './meta.js';
import * as g from './google.js';
const acct={type:'string',description:'ID numérico da conta de anúncio autorizada'};
const date={type:'string',description:'YYYY-MM-DD'};
const schema=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const reportSchema=schema({account_id:acct,since:date,until:date,report:{type:'string',enum:['whatsapp'],description:'Incluir campos extras para relatório por campanha.'}},['account_id','since','until']);
const defs=[['audit_meta_connection','Verifica token, aplicativo e escopos da Meta, sem expor credenciais.',schema({}),()=>m.audit()],['list_ad_accounts','Descobre todas as contas atribuídas ao System User na Meta. Resultado truncado é sinalizado.',schema({}),()=>m.accounts()],['get_account_status','Situação da conta.',schema({account_id:acct}),a=>m.status(a.account_id)],['get_account_balance','Dados financeiros oficiais; nunca infere saldo pré-pago do balance.',schema({account_id:acct}),a=>m.finance(a.account_id)],['get_campaign_insights','Resultados no nível de campanha.',reportSchema,a=>m.insights(a.account_id,a.since,a.until,'campaign',a.report==='whatsapp')],['get_ad_insights','Resultados no nível de anúncio.',schema({account_id:acct,since:date,until:date}),a=>m.insights(a.account_id,a.since,a.until,'ad')],['generate_weekly_report','Dados consolidados da conta para redigir relatório WhatsApp sem enviar mensagem. Informe período.',schema({account_id:acct,since:date,until:date}),a=>m.insights(a.account_id,a.since,a.until)],['check_low_balance','Verifica limite de gastos e disponibilidade de saldo; recarga desconhecida se não confirmada.',schema({account_id:acct}),a=>m.finance(a.account_id)]];
defs.push(
  ['audit_google_connection','Valida acesso de leitura do backend à hierarquia Google Ads; não expõe credenciais.',schema({}),()=>g.googleAudit()],
  ['list_google_ad_accounts','Descobre dinamicamente contas reais da MCC Google Ads autorizada.',schema({}),()=>g.googleAccounts()],
  ['get_google_account_status','Status da conta Google Ads. Saldo não confirmado.',schema({account_id:acct}),a=>g.googleStatus(a.account_id)],
  ['get_google_account_insights','Investimento e métricas Google Ads por conta e período.',schema({account_id:acct,since:date,until:date}),a=>g.googleInsights(a.account_id,a.since,a.until)],
  ['get_google_campaign_insights','Investimento e métricas Google Ads por campanha e período.',reportSchema,a=>g.googleInsights(a.account_id,a.since,a.until,'campaign',undefined,a.report==='whatsapp')],
  ['generate_google_weekly_report','Dados Google Ads para redigir relatório WhatsApp, sem envio.',schema({account_id:acct,since:date,until:date}),a=>g.googleInsights(a.account_id,a.since,a.until)]
);
export const tools=defs.map(([name,description,inputSchema])=>({name,description,inputSchema,annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:true,idempotentHint:true},_meta:{securitySchemes:[{type:'oauth2',scopes:['ads:read']}]}}));
export async function call(name,args={}){const d=defs.find(x=>x[0]===name);if(!d)throw new m.SafeError('Ferramenta inexistente.');if(!args||(Object.hasOwn(args,'report')&&args.report!=='whatsapp')||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!Object.hasOwn(d[2].properties,k))||d[2].required.some(k=>typeof args[k]!=='string'))throw new m.SafeError('Parâmetros inválidos.');return d[3](args)}

