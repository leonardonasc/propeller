# Realtime do workspace

O PostgreSQL e a API NestJS continuam sendo a fonte de verdade. O navegador envia apenas sinais de alteração depois de uma operação REST concluída; os dados da tarefa ou do projeto são carregados novamente pela API autorizada. Notificações são persistidas no PostgreSQL e publicadas no Redis após a gravação. Falhas de publicação não desfazem nem bloqueiam a operação persistida.

Cada aba autenticada mantém uma conexão WebSocket compartilhada entre a central de notificações e o projeto aberto. A API valida a sessão pela rota `/users/me`; o servidor obtém o ID da conta pela sessão e inscreve o socket no canal privado dessa conta. Para um canal de projeto, o servidor valida a associação usando a sessão antes de inscrever o socket. O cliente nunca escolhe o ID do usuário do canal de notificações.

O assinante Redis é compartilhado pela instância web e acompanha os canais Redis de projetos e usuários ativos nessa instância. Reconexão do Redis, reconexão WebSocket, retorno à aba e recuperação da conexão de internet disparam ressincronização pela API. O cliente deduplica eventos publicados pela própria aba e agrupa sinais de mutações próximas. Durante uma mutação local em andamento, sinais remotos são aplicados depois que a ação otimista termina.

## Variáveis de ambiente

Configure `API_URL` e `REDIS_URL` (ou `UPSTASH_REDIS_URL`) no ambiente da aplicação web e `REDIS_URL` no backend NestJS. O URL Redis deve usar TLS (`rediss://`) quando for Upstash. Mantenha as credenciais somente em variáveis privadas, sem prefixo `NEXT_PUBLIC_`.

No desenvolvimento local, `bun dev` inicia o servidor WebSocket Node em `127.0.0.1:3002` junto com os serviços do monorepo. Ele valida a origem `http://localhost:3001` (ou `http://127.0.0.1:3001`) e usa a mesma API e Redis. `next dev` isoladamente não executa o transporte WebSocket da Vercel. Sem Redis, a API continua funcionando, mas notificações usam a consulta periódica de contingência e o realtime de projetos não fica disponível.

Em produção, a rota `/api/realtime` usa `upgradeWebSocket` em Vercel Functions Node.js. Habilite WebSockets no projeto Vercel e configure a variável Redis na aplicação web e no serviço NestJS. O Redis distribui eventos entre instâncias, pois conexões futuras não são garantidas na mesma instância de função.

## Eventos

- `project.changed`: sinais opacos para quadro, etiquetas, comentários ou membros; quem recebe busca os dados atualizados na API.
- `notifications.changed`: sinal opaco por usuário; o cliente invalida somente a query de notificações.
- `sync` e `notifications.sync`: revalidação inicial e após reconexão. Notificações perdidas enquanto offline são recuperadas do PostgreSQL pela consulta inicial ou pela revalidação.

Convites continuam vinculados às ações existentes de aceitar e recusar. Alterações lidas/não lidas são persistidas e notificadas aos outros sockets do mesmo usuário.

## Uso e testes

O cliente mantém uma conexão WebSocket por aba, além de um assinante Redis por instância web que compartilha canais ativos. Eventos de projeto fazem uma consulta autorizada ao projeto para cada aba inscrita; alterações de notificações invalidam uma consulta de lista, sem buscar dados do Kanban. Se o socket de notificações estiver indisponível, o navegador conserva temporariamente a consulta a cada 10 segundos como contingência; esse intervalo é desativado assim que o socket conecta.

Teste a distribuição Pub/Sub entre instâncias isoladas com um `REDIS_URL` de desenvolvimento:

```sh
node --experimental-strip-types --test apps/web/tests/realtime-instances.test.mjs
```

O teste cobre fan-out de projeto entre instâncias, isolamento entre projetos, deduplicação e canais privados de notificação. A autenticação da sessão e do isolamento de usuário pode ser verificada sem Redis:

```sh
node --experimental-strip-types --test apps/web/tests/realtime-auth.test.mjs
```

Para validar a sessão real, as permissões em dois projetos e WebSockets no deployment, conecte duas contas autorizadas ao mesmo projeto e confirme a atualização sem recarregar a página. Essa validação precisa de Redis configurado e contas de teste separadas.
