# FC Marketing Analytics · MVP v01

O painel estático usa módulos ES e SVG sem dependências de runtime adicionais no navegador. A navegação e as tabelas adaptam os padrões do [shadcn/ui](https://ui.shadcn.com/examples/dashboard). A comparação por período segue o padrão de [Plausible](https://plausible.io/docs/compare-stats). Mantivemos grafite e verde do projeto. Lilás distingue Google de Meta. Os nomes acompanham as cores.

## Configuração do preview

1. Preserve as variáveis anteriores e o cliente OAuth do MCP. Use um cliente Auth0 web dedicado com autorização por código, PKCE S256, client_secret_post, audiência MCP_RESOURCE_URL, permissão ads:read e o mesmo operador autorizado. Cadastre como callback a origem HTTPS exata seguida de /api/session.
2. Defina WEB_ORIGIN sem barra final, WEB_CLIENT_ID e WEB_CLIENT_SECRET no ambiente correspondente. Para cliente público PKCE sem secret, configure WEB_VAULT_SECRET aleatório de pelo menos 32 caracteres. Prefira chave dedicada estável. Não copie segredos de produção para previews. Use credenciais e contas de teste isoladas, com WIF e perfil de leitura na MCC.
3. A carteira é local ao navegador e à origem. O servidor cifra e abre os cadastros somente após autorização. Limpar armazenamento, trocar a chave ou o operador perde acesso a esses dados. Sem chave suficiente o modo é temporário. Não há sincronização entre dispositivos. O encerramento limpa a sessão do painel, não o SSO do provedor.
4. Rode npm run build. Teste login, expiração, logout, atualização da descoberta, falha de uma plataforma, metas, relatório e teclado em 390 e 1440 px. Confronte os números com ambas as plataformas antes de promover.

## Regras do painel

Os períodos terminam ontem no calendário de São Paulo e usam datas de relatório da conta. O mês corrente compara até o dia equivalente disponível no anterior. Mês anterior compara meses completos. Dias sem linhas não são preenchidos com zero. Projeção linear sobre dias fechados, somente com todas as contas vinculadas. Contas fora de status ativo não comprovam atraso. Sem alerta de recarga sem confirmação explícita.

No painel, ordene a tabela por CPC ou CTR após filtrar uma plataforma. Compare objetivos semelhantes. Google usa conversões configuradas, Meta usa purchase e lead separadamente. O resumo local depende da API Summarizer com português. Revise o texto antes de copiar. A interface não envia mensagens.

O endpoint do painel aceita POST JSON da origem configurada, valida o JWT a cada consulta e reutiliza as verificações de acesso da Meta e do Google. Nenhuma escrita nas mídias. As consultas são limitadas a quatro simultâneas no navegador. A lista é redescoberta no login e em Atualizar. Não há coleta em segundo plano.
