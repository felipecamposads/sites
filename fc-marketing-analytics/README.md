# FC Marketing Analytics v0.2.0

Backend Meta Marketing API somente leitura e servidor MCP Streamable HTTP stateless.
Nenhuma operação de escrita na Meta. Não coleta dados pessoais de leads.

## Produção
No Vercel, use a pasta fc-marketing-analytics como Root Directory. Adicione somente em Production:
- META_ACCESS_TOKEN: token de System User Employee com ads_read, sem ads_management ou business_management (Secret).
- META_APP_ID: ID do aplicativo.
- META_APP_SECRET: segredo do mesmo App (Secret), para debug_token e appsecret_proof.
- META_GRAPH_VERSION: v27.0 (ajuste se necessário conforme a versão do app).

A lista de contas é descoberta por GET /me/adaccounts, com paginação. A cada consulta por ID, a conta precisa estar presente na descoberta (sem correspondência, acesso é bloqueado). A autorização passa a ser administrada pelo portfólio Meta: atribua apenas contas de clientes autorizados ao System User. Se a lista exceder o limite operacional de 5.000 registros ou a paginação for incompleta, o resultado informa truncamento e IDs não encontrados continuam bloqueados.
Não há mais senha manual de diagnóstico nem allowlist de IDs no Vercel. O endpoint legado retorna 410.
O build de Production executa um teste somente leitura e imprime apenas resultados agregados e estados de disponibilidade de dados nos logs privados do Vercel. Não imprime token, identificadores, nomes de contas, métricas ou valores financeiros. A auditoria recusa qualquer escopo além de ads_read/public_profile e exige a validação do App emissor. Se falhar, os dados continuam bloqueados pelo backend; um deploy saudável não significa integração Meta válida.

## ChatGPT OAuth
Configure um provedor OAuth 2.1/OIDC de confiança, por exemplo Auth0, com login federado (Google) ou sem senha, Authorization Code + PKCE, access tokens JWT RS256 e escopo ads:read. Restrinja a autorização ao próprio operador; não use autenticação anônima. Configure o identificador do recurso/audience como a URL exata https://fc-marketing-analytics.vercel.app/mcp, o callback fornecido pelo ChatGPT e cliente estático ou registro compatível. O provedor deve emitir o access token para essa audience e incluir o escopo.
Para Auth0, use uma API dedicada com o identificador do recurso, habilite Resource Parameter Compatibility Profile se necessário e cadastre o callback do ChatGPT no cliente. Prefira cliente estático com seu próprio acesso autorizado; não habilite registro dinâmico aberto sem necessidade.
No Vercel:
- MCP_RESOURCE_URL: https://fc-marketing-analytics.vercel.app/mcp
- MCP_OAUTH_ISSUER: issuer HTTPS exatamente igual ao claim iss.
- MCP_OAUTH_JWKS_URL: endereço JWKS HTTPS do provedor.
- MCP_OAUTH_ALLOWED_SUB: subject exato do operador autorizado (não email).

Após redeploy, adicione o MCP em ChatGPT > Plugins > + > servidor MCP personalizado > OAuth. Não use 'sem autenticação'. Informe as credenciais do cliente OAuth no painel, não o token Meta. Verifique descoberta e chamadas reais. O servidor verifica issuer, aud, sub, exp, scope, assinatura RS256; sem configuração, retorna 503; sem token válido, 401. A ferramenta audit_meta_connection verifica os escopos sem revelar segredos. A interoperabilidade do MCP é experimental até teste real de autorização.
GET /api/health é público e não mostra configurações nem dados. Nenhuma coleta agendada ou envio WhatsApp foi implementado.

## Financeiro
balance representa valor devido. amount_spent em relação a spend_cap não é saldo pré-pago. A API pode restringir is_prepay_account a ADVERTISE/MANAGE; não escalar acesso só para isso. Valores brutos em unidades mínimas da moeda; não converta universalmente por 100. prepaid_available e recharge_required são nulos até existir fonte comprovada de saldo, nunca simular recarga.
Insights retornam tipos de conversão e valores sem somar eventos sobrepostos; limites de paginação sinalizados. Relatório é rascunho, não envio automático.

## Google Ads (MCC)

1. Crie ou selecione um projeto no Google Cloud, habilite Google Ads API e solicite acesso Explorer para contas reais. Desde setembro de 2026 o acesso é vinculado ao Cloud project, sem developer token para a Google Ads API.
2. No mesmo projeto crie uma conta de serviço dedicada, sem papéis IAM desnecessários. Na MCC autorizada, Admin > Acesso e segurança > Usuários, adicione o e-mail dessa conta de serviço com papel **Somente leitura**. Confirme esse papel antes de liberar o uso.
3. Se sua política permitir, gere a chave JSON e insira o conteúdo integral como variável protegida `GOOGLE_SERVICE_ACCOUNT_JSON` (Secret, Production) na Vercel. Nunca cole a chave em chat, GitHub, logs ou código. Se a política bloquear chaves, não a desative; use um fluxo alternativo seguro.
4. Configure `GOOGLE_ADS_MCC_ID` como Config (Production), com os 10 dígitos da MCC, e opcionalmente `GOOGLE_ADS_API_VERSION` (padrão v26).
5. Após o deploy, audite com `audit_google_connection`, liste as contas via `list_google_ad_accounts` e confirme os resultados em uma conta conhecida. Nenhuma alteração é realizada no Google Ads.
   
A descoberta consulta os descendentes da MCC a cada solicitação. Contas fora da hierarquia são bloqueadas. O MCP só expõe operações GoogleAdsService.Search, com GAQL fixo e parâmetros validados. O OAuth usa o escopo adwords, que não é isoladamente um escopo de leitura: mantenha a conta de serviço restrita a Somente leitura na MCC. Saldo pré-pago e cobrança não estão implementados. Conversões devem ser interpretadas de acordo com as ações de conversão configuradas e os custos vêm em micros da moeda da conta. Não misture moedas ou presuma zeros em campos ausentes.

Referências: https://developers.google.com/google-ads/api/docs/oauth/service-accounts ; https://developers.google.com/google-ads/api/docs/api-policy/developer-token ; https://developers.google.com/google-ads/api/docs/account-management/get-account-hierarchy
