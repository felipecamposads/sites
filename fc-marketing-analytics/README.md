# FC Marketing Analytics

Backend Meta Marketing API somente leitura e servidor MCP Streamable HTTP stateless.
Nenhuma operação de escrita na Meta. Não coleta dados pessoais de leads.

## Produção
No Vercel, use a pasta fc-marketing-analytics como Root Directory. Adicione somente em Production:
- META_ACCESS_TOKEN: token de System User Employee com ads_read, sem ads_management ou business_management (Secret).
- META_APP_ID: ID do aplicativo.
- META_APP_SECRET: segredo do mesmo App (Secret), para debug_token e appsecret_proof.
- META_GRAPH_VERSION: v27.0 (ajuste se necessário conforme a versão do app).
- FC_DIAGNOSTIC_KEY: senha aleatória com pelo menos 32 caracteres, gerada em gerenciador de senhas (Secret).
- META_ACCOUNT_ALLOWLIST: IDs numéricos de contas explicitamente autorizadas, separados por vírgulas. Comece com duas. Vazio bloqueia consultas de clientes.
Salve as variáveis e faça Redeploy. Não use Preview com credenciais de produção.
Abra /diagnostics.html, digite apenas FC_DIAGNOSTIC_KEY, nunca o token Meta. Execute auditoria, descoberta, status, financeiro e insights. A descoberta administrativa retorna a lista visível ao token para seleção; o MCP só oferece contas na allowlist. Remova ativos desnecessários no Meta. Não compartilhe os resultados com pessoas não autorizadas.
A auditoria recusa qualquer escopo além de ads_read/public_profile. Ausência de debug_token comprovado bloqueia os dados. O ID do App precisa ser o mesmo que emitiu o token.

## ChatGPT OAuth
Antes de habilitar o MCP, configure um provedor OAuth 2.0/OIDC de confiança com Authorization Code + PKCE, access tokens JWT RS256 e escopo ads:read. Restrinja a autorização ao próprio operador; não use autenticação anônima. Configure o identificador do recurso/audience como a URL exata https://SEU-DOMINIO/mcp, o callback fornecido pelo ChatGPT e cliente estático ou registro compatível. O provedor deve emitir o access token para essa audience e incluir o escopo.
No Vercel:
- MCP_RESOURCE_URL: URL exata do MCP, incluindo /mcp.
- MCP_OAUTH_ISSUER: issuer HTTPS exatamente igual ao claim iss.
- MCP_OAUTH_JWKS_URL: endereço JWKS HTTPS do provedor.
- MCP_OAUTH_ALLOWED_SUB: subject exato do operador autorizado (não email).
Após redeploy, adicione o MCP em ChatGPT > Plugins > + > servidor MCP personalizado > OAuth. Não use 'sem autenticação'. Informe as credenciais do cliente OAuth no painel, não o token Meta. Verifique descoberta e chamadas reais. A implementação exige issuer, aud, sub, exp, scope, assinatura RS256; sem configuração, retorna 503 e sem token válido retorna 401. O MCP é experimental até teste de interoperabilidade com o provedor e ChatGPT. 
GET /api/health é público e não mostra configurações nem dados. Nenhuma coleta agendada ou envio WhatsApp foi implementado.

## Financeiro
balance representa valor devido. amount_spent em relação a spend_cap não é saldo pré-pago. A API pode restringir is_prepay_account a ADVERTISE/MANAGE; não escalar acesso só para isso. Valores brutos em unidades mínimas da moeda; não converta universalmente por 100. prepaid_available e recharge_required são nulos até existir fonte comprovada de saldo, nunca simular recarga. Limite remanescente não é dinheiro disponível.
Insights retornam tipos de conversão e valores sem somar eventos sobrepostos; limites de paginação sinalizados. Relatório é rascunho, não envio automático.
