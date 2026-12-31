# APIs do Pedeo

Execute os comandos deste guia no diretório `services`. Para iniciar com recarga automática e Swagger UI, use Docker Compose.

```sh
sh postgres/setup.sh
docker compose up --build
```

As dependências Node ficam na imagem. Após alterar dependências, execute novamente `docker compose up --build`. Depois, use `docker compose up` normalmente. Alterações de código dispensam rebuild. Para desligar, execute `docker compose down`.

| Serviço | Swagger UI | OpenAPI 3.0.3 | Saúde |
| --- | --- | --- | --- |
| Orders | [Interface](http://localhost:8080/docs/) | [JSON](http://localhost:8080/openapi.json) | [GET /health](http://localhost:8080/health) |
| Messages | [Interface](http://localhost:8081/docs/) | [JSON](http://localhost:8081/openapi.json) | [GET /health](http://localhost:8081/health) |
| Users | [Interface](http://localhost:8082/docs/) | [JSON](http://localhost:8082/openapi.json) | [GET /health](http://localhost:8082/health) |

O Compose define `APP_ENV=development` e restringe as portas ao computador local. Qualquer outro valor ou a ausência da variável desativa a documentação. Cada processo usa `PORT` com valor padrão 8080. Fora do Docker, escolha portas diferentes ao executar os serviços em paralelo.

## RabbitMQ local

Para iniciar apenas o RabbitMQ, execute os comandos abaixo em `services`. Se o arquivo `.env` já existir, o script adiciona somente as credenciais ausentes do RabbitMQ e mantém as senhas atuais.

```sh
sh postgres/setup.sh
docker compose up -d --wait rabbitmq
docker compose run --rm --no-deps rabbitmq-init
docker compose ps rabbitmq
```

Abra o [painel de gerenciamento](http://127.0.0.1:15672) com `RABBITMQ_DEFAULT_USER` e `RABBITMQ_DEFAULT_PASS` do arquivo `.env`. O endereço AMQP é `127.0.0.1:5672` no computador e `rabbitmq:5672` na rede do Compose. O health check verifica se o broker está em execução e se aceita conexões nas portas configuradas.

O volume `rabbitmq_data` mantém os dados após `docker compose down`. O usuário inicial é criado na primeira inicialização do volume. Alterar o arquivo `.env` depois disso não troca a senha no broker. Os workers mantêm eventos pendentes no PostgreSQL enquanto o broker está indisponível.

### Roteamento de pedidos

Ao subir a stack completa com `docker compose up --build`, o serviço `rabbitmq-init` aguarda o broker ficar saudável, importa `rabbitmq/definitions.json` pela API de gerenciamento e termina com código 0. Isso permite que o RabbitMQ crie o usuário do `.env` e o vhost `/` antes da importação. O comando que inicia apenas `rabbitmq` precisa da etapa de importação indicada acima.

No vhost `/`, o exchange durável `orders.events` (topic) encaminha mensagens com a chave `order.created.v1` para a fila clássica durável `messages.order-created`. Para conferir, abra **Queues and Streams** → **messages.order-created** → **Bindings**. A importação pode ser repetida sem duplicar o binding. Ela não remove recursos ausentes do arquivo.

## PostgreSQL local

O script usa OpenSSL para gerar senhas aleatórias em `.env` e preserva as credenciais existentes. Se você já tem esse arquivo, defina quatro senhas distintas em `POSTGRES_PASSWORD`, `ORDERS_PASSWORD`, `MESSAGES_PASSWORD` e `USERS_PASSWORD`.

| Serviço | Banco | Usuário |
| --- | --- | --- |
| Orders | pedeo_orders | orders_app |
| Messages | pedeo_messages | messages_app |
| Users | pedeo_users | users_app |

O Compose fornece `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` e `PGPASSWORD` a cada API. O PostgreSQL fica na rede interna em `postgres:5432`. Para abrir o banco de pedidos pelo terminal, execute

```sh
docker compose exec postgres sh -c 'PGPASSWORD="$ORDERS_PASSWORD" psql -h postgres -U orders_app -d pedeo_orders'
```

O volume `postgres_data` permanece após `docker compose down`. **O comando `docker compose down -v` apaga os dados locais.** Guarde o arquivo `.env`. O PostgreSQL executa `postgres/init.sql` apenas ao inicializar um volume vazio. Para trocar uma senha existente, altere a função no banco com `\password nome_do_usuario` no psql como administrador, atualize o arquivo e recrie os contêineres.

### Conexões das APIs

Cada processo abre um pool de até 10 conexões e verifica o acesso ao banco antes de aceitar requisições. Se a configuração estiver incompleta ou a conexão falhar, corrija a configuração e reinicie o serviço. A verificação usa um limite de 5 segundos para conexão. As conexões ociosas expiram após 30 segundos. Ao receber `SIGTERM` ou `SIGINT`, a API encerra o servidor HTTP e fecha o pool.

O Compose local usa `PGSSLMODE=disable` na rede interna de desenvolvimento. Fora do Compose, forneça as cinco variáveis de conexão listadas acima e configure TLS para o ambiente de destino. A rota `GET /health` continua verificando apenas o processo HTTP. Para inspecionar as sessões logo após a inicialização, execute

```sh
docker compose exec postgres psql -U postgres -c "SELECT datname, usename, state FROM pg_stat_activity WHERE usename IN ('orders_app', 'messages_app', 'users_app')"
```

### Migrações de Orders

O Compose aguarda o PostgreSQL, executa o Goose com o usuário `orders_app` e só inicia Orders se a migração terminar com sucesso. O contêiner `orders-migrate` encerra com código zero após aplicar as versões pendentes em `pedeo_orders`. O histórico fica em `goose_db_version`. Isso também funciona em volumes existentes.

Para consultar as versões ou aplicar novas migrações com o banco em execução, use

```sh
docker compose run --rm orders-migrate status
docker compose run --rm orders-migrate up
```

Crie cada nova versão em `orders/migrations/` com o próximo número e as seções `-- +goose Up` e `-- +goose Down`. Preserve as versões já aplicadas. O comando `docker compose run --rm orders-migrate down` reverte a última versão. **Reverter a versão 2 apaga o outbox. Reverter a versão 1 apaga a tabela e todos os pedidos.** Use um banco descartável para testar a reversão.

A primeira versão atende à retirada com pagamento no balcão. `customer_id` é opcional para pedidos de visitantes. Os identificadores externos são UUIDs sem chaves estrangeiras entre serviços. A chave de idempotência é única por restaurante. O pedido começa em `received` e a cozinha confirma com `accepted`. O pagamento é registrado em `paid_at`.

O total em `total_cents` usa centavos de real. O campo `items` guarda uma cópia dos itens no momento do pedido, por exemplo `[{"name":"Café","quantity":1,"unit_price_cents":350}]`. O banco exige uma lista não vazia. A validação de cada item, do total calculado e das transições de estado cabe à aplicação.

## Formato das respostas

**Mudança incompatível para clientes existentes.** Em todas as APIs, leia o resultado em `data` e o código de falha em `error.code`. Os códigos HTTP permanecem iguais. O campo `metadata` contém paginação e outros metadados quando disponíveis. As rotas atuais retornam `{}` nesse campo. O Swagger UI e os documentos OpenAPI preservam seus formatos próprios.

Por exemplo, repetir uma chave com dados diferentes gera HTTP 409.

```json
{"data":null,"metadata":{},"error":{"code":"idempotency_conflict","message":"This key was already used for a different order."}}
```

## Criar um pedido para retirada

**Mudança em Orders 0.4.0.** `POST /orders/validate` agora retorna HTTP 404. Para criar um pedido, envie os itens diretamente a `POST /orders`, que valida a entrada e calcula o total.

Use uma chave nova por compra. Em caso de timeout ou falha, repita a mesma chave com os mesmos dados.

```sh
curl -i http://localhost:8080/orders \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: pickup-42' \
  -d '{"restaurant_id":"764aae53-aaf1-439b-a204-958d7f868151","customer_name":"Ana","items":[{"name":"Café","quantity":2,"unit_price_cents":350}]}'
```

O primeiro envio retorna HTTP 201 depois que o PostgreSQL confirma a transação que grava o pedido e o evento `order.created.v1` no outbox. Se a gravação do evento falhar, a transação inteira é revertida.

```json
{"data":{"id":"56a4cf00-79bd-4df9-914a-2bd57f316052","status":"received","total_cents":700},"metadata":{},"error":null}
```

O cliente ainda aguarda a confirmação da cozinha. A operação não cobra nem envia notificações. Enquanto o registro existir, repetir a compra no mesmo restaurante retorna HTTP 200 com o mesmo ID e o estado atual, sem gravar outro evento. Alterar dados ou a ordem dos itens com a mesma chave retorna HTTP 409. Outro restaurante pode usar a mesma chave de forma independente.

O endpoint é público e calcula o total com preços enviados pelo cliente. Antes de abrir para vendas reais, valide os preços e a disponibilidade no cardápio e vincule o cliente à identidade autenticada quando aplicável. Consulte o Swagger para limites e erros. O teste de concorrência em `orders/tests/create-order.mjs` grava pedidos e altera estados apenas no ambiente descartável de CI.

### Evento `order.created.v1`

Orders grava a versão 1 em `public.order_outbox` para cada pedido criado a partir da migração 2. Cada evento tem um `id` UUID próprio, `event_type` igual a `order.created.v1` e `occurred_at` igual ao horário de criação do pedido. O `payload` é um instantâneo com `order_id`, `restaurant_id`, `status` inicial `received` e `total_cents` em centavos de real.

```json
{"order_id":"56a4cf00-79bd-4df9-914a-2bd57f316052","restaurant_id":"764aae53-aaf1-439b-a204-958d7f868151","status":"received","total_cents":700}
```

O evento fica pendente no PostgreSQL com `published_at` nulo. A entrega a consumidores depende de um publicador, ainda ausente. Pedidos anteriores à migração continuam disponíveis para reenvio idempotente e não geram eventos retroativos.

## Autenticar com Google (Users)

O cliente (mobile/web) usa o SDK do Google para obter um **ID token**, não um access token do Google. Envie o ID token à API de Users por HTTPS em produção. A API valida a assinatura pelas chaves públicas do Google, emissor, audiência, validade, subject e e-mail verificado.

Configure em `services/.env` (ou no ambiente do processo):

```dotenv
GOOGLE_CLIENT_ID=<client-id OAuth do backend>
JWT_SECRET=<segredo aleatório de pelo menos 32 bytes>
```

Use, por exemplo, `openssl rand -hex 32` para gerar o segredo localmente. Não comite credenciais. Sem uma das duas variáveis, o login retorna HTTP 503; a saúde continua disponível. No Compose, recrie Users após alterar as variáveis:

```sh
docker compose up --build -d users
```

O serviço `users-migrate` aplica as migrações do Goose em `pedeo_users` antes da inicialização de Users. Para consultar ou aplicar versões com PostgreSQL em execução:

```sh
docker compose run --rm users-migrate status
docker compose run --rm users-migrate up
```

Fora do Compose, aplique `users/migrations/` antes de disponibilizar a rota. A reversão da primeira migração apaga os usuários; teste-a apenas em um banco descartável.

```sh
curl -i http://localhost:8082/auth/google \
  -H 'Content-Type: application/json' \
  -d '{"idToken":"GOOGLE_ID_TOKEN"}'
```

HTTP 200 (tanto primeiro login quanto logins posteriores):

```json
{"data":{"user":{"id":"00000000-0000-4000-8000-000000000001","email":"user@example.com","name":"Example"},"accessToken":"PEDEO_ACCESS_TOKEN","expiresIn":900,"tokenType":"Bearer"},"metadata":{},"error":null}
```

O primeiro login cria um UUID local. Logins repetidos com o mesmo `sub` do Google devolvem o mesmo usuário e atualizam os dados de perfil por um upsert atômico. O e-mail não é chave de identidade nem é usado para vincular contas. O JWT Pedeo usa HS256, `iss=pedeo-users`, `aud=pedeo-api`, `sub` igual ao UUID local e validade de 900 segundos. O cliente deve tratar o token como credencial Bearer e manter o armazenamento seguro. Para esta etapa, não há refresh token, logout no servidor ou middleware de autorização nos outros serviços.

Erros seguem o envelope padrão: HTTP 400 para corpo inválido, 401 para ID token inválido/expirado ou e-mail não verificado, 413 para corpo maior que 16 KiB, 415 para mídia não suportada, 503 para autenticação não configurada ou chaves do Google indisponíveis, e 500 para falha interna. Não envie o token do Google em query strings nem registre tokens nos logs. Antes de expor o endpoint publicamente, configure HTTPS e limites de requisições na borda.

Veja [Swagger de Users](http://localhost:8082/docs/) para o contrato da rota.

## Solicitar autenticação por OTP (Users — fase 1)

Envie somente o e-mail do cliente:

```sh
curl -i http://localhost:8082/auth/otp/request \
  -H 'Content-Type: application/json' \
  -d '{"email":"user@example.com"}'
```

HTTP 202:

```json
{"data":{"status":"accepted"},"metadata":{},"error":null}
```

A rota valida um endereço ASCII convencional, preserva a parte local e normaliza o domínio para minúsculas. A resposta é a mesma independentemente da existência de um usuário. Ela só confirma que a solicitação foi gravada em PostgreSQL, não que um OTP ou e-mail foi enviado. Repetir a solicitação cria um novo evento. Entradas inválidas retornam HTTP 400; falhas internas retornam 500. Não há variáveis adicionais para esta fase.

A migração `users/migrations/00002_create_user_outbox.sql` é aplicada pelo mesmo `users-migrate` do Compose. Para conferir os eventos pendentes em um ambiente local de teste:

```sql
SELECT id, event_type, payload, occurred_at, published_at
FROM public.user_outbox
WHERE published_at IS NULL
ORDER BY occurred_at, id;
```

Contrato do evento:

- Produtor: Users.
- Tipo: `otp.requested.v1` (versão 1).
- Payload: `{"email":"user@example.com"}`.
- Identidade do evento: UUID gerado pelo PostgreSQL.
- Estado: pendente enquanto `published_at` for nulo. O índice parcial atende futuras consultas de polling.

Nesta fase, o worker publica solicitações de OTP; ainda não existe geração/validação do código OTP, criação de conta, consumidor de OTP ou envio de e-mail. A reversão da migração 2 apaga a outbox, mas preserva a tabela de usuários. Antes de abrir a rota para tráfego público, configure limites de requisição para evitar acúmulo de eventos e abuso, e defina retenção de dados pessoais. Os testes SQL e a chamada HTTP real no CI usam somente dados descartáveis.

## Worker de Users (relay da outbox de OTP)

O processo `users-worker` é independente da API Users. O Compose aguarda as migrações de Users e a importação das definições do RabbitMQ. Não é necessário criar filas manualmente nem configurar novas credenciais no Compose. Para executar somente Users e o worker:

```sh
sh postgres/setup.sh
docker compose up --build -d users users-worker
docker compose logs -f users-worker
```

Se estiver atualizando um volume RabbitMQ já existente, reimporte as definições sem apagar dados com `docker compose run --rm --no-deps rabbitmq-init` após o broker estar saudável.

Fora do Compose, use `npm run worker:dev` em desenvolvimento ou `npm run build && npm run worker:start` para o JavaScript compilado. O worker usa as mesmas variáveis PostgreSQL de Users e `RABBITMQ_HOST`, `RABBITMQ_DEFAULT_USER`, `RABBITMQ_DEFAULT_PASS` (porta opcional `RABBITMQ_PORT`, padrão 5672). O transporte AMQP sem TLS é para a rede interna local; não exponha a porta publicamente.

O worker consulta a tabela `user_outbox` a cada segundo após o término do lote anterior, em ordem de `occurred_at, id`, usando o índice parcial e limite de 10 eventos por consulta. Cada evento é revalidado com `FOR UPDATE SKIP LOCKED` em uma transação PostgreSQL; réplicas concorrentes não processam a mesma linha simultaneamente. A publicação usa uma conexão persistente com heartbeat, um canal de confirmação, mensagens persistentes e a flag `mandatory`. O evento continua pendente se a publicação for devolvida, rejeitada, expirar sem confirmação ou se o broker estiver indisponível. O worker tenta novamente no próximo ciclo, sem registrar o e-mail ou o payload em logs. Um lote interrompido por falha deixa os demais eventos para a próxima tentativa. Um evento permanentemente inválido no início da fila pode atrasar os demais; política de backoff e dead-letter para eventos irrecuperáveis fica para uma etapa posterior.

Somente após confirmação positiva e roteamento, o worker grava `published_at` e confirma a transação. Se o processo cair após a confirmação do broker e antes do commit, o mesmo evento pode ser entregue novamente. Portanto, a semântica é **at-least-once** (não exactly-once); o futuro consumidor deve deduplicar pelo `event_id`. O worker não autentica usuários e não envia e-mails.

### Evento `otp.requested.v1` no RabbitMQ

| Campo | Valor |
| --- | --- |
| Exchange | `users.events` (topic, durável) |
| Routing key | `otp.requested.v1` |
| Queue | `messages.otp-requested` (durável) |
| Content type | `application/json` |
| Message ID | UUID da outbox |

Corpo da mensagem:

```json
{"event_id":"00000000-0000-4000-8000-000000000001","event_type":"otp.requested.v1","occurred_at":"2026-12-31T12:00:00.000Z","payload":{"email":"user@example.com"}}
```

No desenvolvimento, abra o [painel do RabbitMQ](http://127.0.0.1:15672) e selecione **Queues and Streams → messages.otp-requested**. As mensagens ficam na fila até o futuro consumidor de Messages processá-las. O evento não é um código OTP. `published_at` indica publicação confirmada no broker, não envio de e-mail. Não use dados pessoais reais ao inspecionar a fila; defina política de retenção antes de produção.

## Consultar a saúde

Na interface, abra **GET /health**, selecione **Try it out** e **Execute**. A consulta de saúde é pública, sem parâmetros, corpo ou efeitos colaterais. O retorno HTTP 200 em JSON confirma que o processo atende HTTP. A rota não verifica banco de dados ou filas.

```sh
curl -i http://localhost:8080/health
# {"data":{"service":"orders","status":"ok"},"metadata":{},"error":null}
curl -i http://localhost:8081/health
# {"data":{"service":"messages","status":"ok"},"metadata":{},"error":null}
curl -i http://localhost:8082/health
# {"data":{"service":"users","status":"ok"},"metadata":{},"error":null}
```

O campo `data.service` identifica o processo e `data.status` vale `ok`. Se a interface retornar 404, confira `APP_ENV` e a porta. Se a conexão for recusada, consulte `docker compose logs` e aguarde a inicialização.

## Manter os contratos

- Em Orders, edite [docs/openapi.yaml](orders/docs/openapi.yaml) com o handler. O compilador incorpora o YAML e a UI ao binário. O Air recompila quando o YAML muda.
- Em Messages e Users, declare os schemas nos adaptadores de entrada Fastify em `src/adapters/in/`. A especificação é gerada na inicialização. A UI consome `/docs/json` e os testes confirmam que o contrato é igual ao de `/openapi.json`.
- Inclua exemplos, parâmetros, requisitos de acesso e respostas de erro quando a operação os tiver. Verifique se os exemplos correspondem ao que a aplicação entrega.

## Testar

Com o Compose em execução, rode cada suíte no serviço correspondente.

```sh
docker compose exec -w /app/src orders go test -count=1 ./...
docker compose exec messages npm test
docker compose exec users npm test
```

Sem Docker, use Go 1.23 ou superior e Node.js 24 com npm.

```sh
(cd orders && go test -count=1 ./... && go build ./...)
(cd messages && npm ci && npm test && npm run build)
(cd users && npm ci && npm test && npm run build)
```

Cada suíte testa a regra de acesso à documentação, verifica o isolamento em produção e compara a resposta HTTP com o schema e o exemplo publicados. Os testes usam requisições em memória e dispensam servidores externos.

## Lint e formatação

Execute a partir de `services/` após instalar as dependências com `npm ci` em cada serviço Node.

```sh
sh orders/lint.sh
(cd messages && npm run lint)
(cd users && npm run lint)
```

O script Go exige formatação com `gofmt` e executa `go vet ./...`. Para aplicar a formatação, use `gofmt -w orders`. Em cada serviço Node, o Biome verifica o código TypeScript e os testes. Use `npm run lint:fix` para aplicar correções seguras ou `npm run format` para ajustar apenas a formatação.
