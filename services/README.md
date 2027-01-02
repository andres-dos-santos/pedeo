# APIs do Pedeo

Execute os comandos deste guia no diretório `services`. Para iniciar com recarga automática e Swagger UI, use Docker Compose.

```sh
sh postgres/setup.sh
docker compose up --build
```

Quando o Metro estiver na porta 8081, defina `MESSAGES_HTTP_PORT=18081` em `services/.env` e use essa porta para acessar o HTTP de Messages.

As dependências Node ficam na imagem. Após alterar dependências, execute novamente `docker compose up --build`. Depois, use `docker compose up` normalmente. Alterações de código dispensam rebuild. Para desligar, execute `docker compose down`.

| Serviço | Swagger UI | OpenAPI 3.0.3 | Saúde |
| --- | --- | --- | --- |
| Orders | [Interface](http://localhost:8080/docs/) | [JSON](http://localhost:8080/openapi.json) | [GET /health](http://localhost:8080/health) |
| Messages | [Interface](http://localhost:8081/docs/) | [JSON](http://localhost:8081/openapi.json) | [GET /health](http://localhost:8081/health) |
| Users | [Interface](http://localhost:8082/docs/) | [JSON](http://localhost:8082/openapi.json) | [GET /health](http://localhost:8082/health) |
| Store | [Interface](http://localhost:8083/docs/) | [JSON](http://localhost:8083/openapi.json) | [GET /health](http://localhost:8083/health) |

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

O script usa OpenSSL para gerar senhas aleatórias em `.env` e preserva as credenciais existentes. Execute-o também em instalações anteriores para gerar `STORE_PASSWORD`.

| Serviço | Banco | Usuário |
| --- | --- | --- |
| Orders | pedeo_orders | orders_app |
| Messages | pedeo_messages | messages_app |
| Users | pedeo_users | users_app |
| Store | pedeo_store | store_app |

O Compose fornece `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` e `PGPASSWORD` a cada API. O PostgreSQL fica na rede interna em `postgres:5432`. Para abrir o banco de pedidos pelo terminal, execute

```sh
docker compose exec postgres sh -c 'PGPASSWORD="$ORDERS_PASSWORD" psql -h postgres -U orders_app -d pedeo_orders'
```

O volume `postgres_data` permanece após `docker compose down`. **O comando `docker compose down -v` apaga os dados locais.** Guarde o arquivo `.env`. O PostgreSQL executa `postgres/init.sql` apenas ao inicializar um volume vazio. Para trocar uma senha existente, altere a função no banco com `\password nome_do_usuario` no psql como administrador, atualize o arquivo e recrie os contêineres.

### Conexões das APIs

Cada processo abre um pool de até 10 conexões e verifica o acesso ao banco antes de aceitar requisições. Se a configuração estiver incompleta ou a conexão falhar, corrija a configuração e reinicie o serviço. A verificação usa um limite de 5 segundos para conexão. As conexões ociosas expiram após 30 segundos. Ao receber `SIGTERM` ou `SIGINT`, a API encerra o servidor HTTP e fecha o pool.

O Compose local usa `PGSSLMODE=disable` na rede interna de desenvolvimento. Fora do Compose, forneça as cinco variáveis de conexão listadas acima e configure TLS para o ambiente de destino. A rota `GET /health` continua verificando apenas o processo HTTP. Para inspecionar as sessões logo após a inicialização, execute

```sh
docker compose exec postgres psql -U postgres -c "SELECT datname, usename, state FROM pg_stat_activity WHERE usename IN ('orders_app', 'messages_app', 'users_app', 'store_app')"
```

### Migrações de Orders

O Compose aguarda o PostgreSQL, executa o Goose com o usuário `orders_app` e só inicia Orders se a migração terminar com sucesso. O contêiner `orders-migrate` encerra com código zero após aplicar as versões pendentes em `pedeo_orders`. O histórico fica em `goose_db_version`. Isso também funciona em volumes existentes.

Para consultar as versões ou aplicar novas migrações com o banco em execução, use

```sh
docker compose run --rm orders-migrate status
docker compose run --rm orders-migrate up
```

Crie cada nova versão em `orders/migrations/` com o próximo número e as seções `-- +goose Up` e `-- +goose Down`. Preserve as versões já aplicadas. O comando `docker compose run --rm orders-migrate down` reverte a última versão. **Reverter a versão 3 remove o endereço e o frete dos pedidos de entrega. Reverter a versão 2 apaga o outbox. Reverter a versão 1 apaga a tabela e todos os pedidos.** Use um banco descartável para testar a reversão.

A primeira versão atende à retirada com pagamento no balcão. `customer_id` é opcional para pedidos de visitantes. Os identificadores externos são UUIDs sem chaves estrangeiras entre serviços. A chave de idempotência é única por restaurante. O pedido começa em `received` e a cozinha confirma com `accepted`. O pagamento é registrado em `paid_at`.

O total em `total_cents` usa centavos de real. O campo `items` guarda uma cópia dos itens no momento do pedido, por exemplo `[{"name":"Café","quantity":1,"unit_price_cents":350}]`. O banco exige uma lista não vazia. A validação de cada item, do total calculado e das transições de estado cabe à aplicação.

## Cadastrar e consultar uma loja

Em `services/`, execute `sh postgres/setup.sh` e `docker compose up -d --build store`. O serviço `store-db-init` prepara o banco `pedeo_store` inclusive em volumes existentes. O `store-migrate` aplica as migrações antes de iniciar a API. A porta local padrão é 8083 e pode ser alterada com `STORE_HTTP_PORT` no `.env`.

Para cadastrar uma loja, use o token de acesso de uma conta autenticada no Users. Configure o mesmo `JWT_SECRET` nos dois serviços. O Store obtém o identificador do criador da sessão. O endereço de retirada pertence à loja e fica em `stores`. A tabela `store_delivery_fees` guarda um frete fixo por loja em centavos de real. O valor zero indica entrega grátis. Omitir `deliveryFeeCents` ou enviar `null` cadastra a loja para retirada.

O app carrega as lojas com `GET /stores`. A listagem é pública, ordenada por nome, e retorna `data: []` quando o catálogo está vazio. A tabela `product_groups` guarda as seções do cardápio de cada loja. O campo `position` indica a ordem de exibição, começando em 1.

Com o token do criador da loja, use `POST /stores/{storeId}/groups` com `{"name":"Pizzas","position":1}`. O retorno HTTP 201 traz o UUID do grupo em `data.id`. Use esse UUID em `POST /stores/{storeId}/groups/{groupId}/products` com `{"name":"Marguerita","priceCents":4200}`. O preço é expresso em centavos de real e a descrição é opcional. O retorno HTTP 201 inclui o produto e seu `groupId`. Um grupo fora da loja indicada ou uma loja de outra conta retorna HTTP 404.

Para popular o ambiente local com as duas lojas de demonstração e suas seções, execute o seed a partir de `services/` com o banco já migrado. O seed pode ser reaplicado.

```sh
docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U store_app -d pedeo_store < store/seeds/stores.sql
```

Os [exemplos para o REST Client](store/stores.http) encadeiam o cadastro com a consulta por ID. Para testar pelo terminal, defina `PEDEO_ACCESS_TOKEN` com o token da sua sessão e ajuste a porta se necessário.

```sh
base_url=http://127.0.0.1:8083
curl -i "$base_url/stores" \
  -H "Authorization: Bearer $PEDEO_ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Forno da Vila","address":{"street":"Rua das Flores","streetNumber":"42","neighborhood":"Centro","city":"São Paulo","state":"SP","postalCode":"01001-000"},"deliveryFeeCents":1500}'
```

O cadastro retorna HTTP 201 e o caminho de consulta no cabeçalho `Location`. A consulta pública `GET /stores/{id}` retorna HTTP 200 com o mesmo corpo. Exemplo de resposta com frete de R$ 15,00

```json
{"data":{"id":"764aae53-aaf1-439b-a204-958d7f868151","name":"Forno da Vila","address":{"street":"Rua das Flores","streetNumber":"42","addressComplement":null,"neighborhood":"Centro","city":"São Paulo","state":"SP","postalCode":"01001000"},"deliveryFeeCents":1500},"metadata":{},"error":null}
```

## Formato das respostas

**Mudança incompatível para clientes existentes.** Em todas as APIs, leia o resultado em `data` e o código de falha em `error.code`. Os códigos HTTP permanecem iguais. O campo `metadata` contém paginação e outros metadados quando disponíveis. As rotas atuais retornam `{}` nesse campo. O Swagger UI e os documentos OpenAPI preservam seus formatos próprios.

Por exemplo, repetir uma chave com dados diferentes gera HTTP 409.

```json
{"data":null,"metadata":{},"error":{"code":"idempotency_conflict","message":"This key was already used for a different order."}}
```

## Criar um pedido para retirada ou entrega

**Mudança em Orders 0.4.0.** `POST /orders/validate` agora retorna HTTP 404. Para criar um pedido, envie os itens diretamente a `POST /orders`, que valida a entrada e calcula o total.

**Mudança em Orders 0.5.0.** Mantenha `customer_name` no JSON com o nome para retirada. Se o cliente enviava `customer_id` no corpo, remova o campo para evitar HTTP 400. Para vincular a compra à conta, envie o cabeçalho `Authorization: Bearer <accessToken>` com a sessão do Users. Orders grava o ID da sessão em `customer_id`. Sem o cabeçalho, o pedido é de visitante e a coluna fica nula.

Users, Orders e Store usam o mesmo `JWT_SECRET` (mínimo de 32 bytes). Se mudar a variável no Compose, recrie os três serviços com `docker compose up -d users orders store`. Uma sessão inválida ou expirada recebe HTTP 401. Com um Bearer e sem o segredo configurado no Orders, a rota retorna HTTP 503.

Use uma chave nova por compra. Em caso de timeout ou falha, repita a mesma chave com os mesmos dados e a mesma conta, ou como visitante se o pedido original foi anônimo.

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

Para entrega, a partir de Orders 0.6.0, aplique a migração 3 e envie o endereço e o frete em `delivery`. Neste exemplo, dois cafés de R$ 3,50 e um frete de R$ 15,00 resultam em `total_cents` igual a 2200. Alterar o endereço ou o frete em um reenvio com a mesma chave retorna HTTP 409.

```sh
curl -i http://localhost:8080/orders \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: delivery-42' \
  -d '{"restaurant_id":"764aae53-aaf1-439b-a204-958d7f868151","customer_name":"Ana","items":[{"name":"Café","quantity":2,"unit_price_cents":350}],"delivery":{"street":"Rua das Flores","street_number":"12","neighborhood":"Centro","city":"São Paulo","state":"SP","postal_code":"01001000","fee_cents":1500}}'
```

O cliente ainda aguarda a confirmação da cozinha. A operação não cobra nem envia notificações. Enquanto o registro existir, repetir a compra no mesmo restaurante retorna HTTP 200 com o mesmo ID e o estado atual, sem gravar outro evento. Alterar dados ou a ordem dos itens com a mesma chave retorna HTTP 409. Outro restaurante pode usar a mesma chave de forma independente.

O endpoint calcula o total com preços enviados pelo cliente. Antes de abrir para vendas reais, valide os preços e a disponibilidade no cardápio. Consulte o Swagger para limites e erros. O teste de concorrência em `orders/tests/create-order.mjs` grava pedidos e altera estados apenas no ambiente descartável de CI.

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

A migração inicial já cria `users` com `provider`, `provider_subject` e `image_url`. Em bancos que já aplicaram a definição antiga, a tabela precisa ser recriada para adotar esse formato.

```sh
curl -i http://localhost:8082/auth/google \
  -H 'Content-Type: application/json' \
  -d '{"idToken":"GOOGLE_ID_TOKEN"}'
```

HTTP 200 (tanto primeiro login quanto logins posteriores):

```json
{"data":{"user":{"id":"00000000-0000-4000-8000-000000000001","email":"user@example.com","name":"Example"},"accessToken":"PEDEO_ACCESS_TOKEN","expiresIn":900,"tokenType":"Bearer"},"metadata":{},"error":null}
```

O primeiro login cria um UUID local. O serviço grava `google` em `provider` e o `sub` do token em `provider_subject`. Logins repetidos com essa identidade preservam o UUID e atualizam o e-mail, o nome e a foto (`image_url`) a partir do perfil do Google. A foto fica nula quando o token omite `picture`. O JWT Pedeo usa HS256, `iss=pedeo-users`, `aud=pedeo-api`, `sub` igual ao UUID local e validade de 900 segundos. O cliente deve tratar o token como credencial Bearer e manter o armazenamento seguro. Para esta etapa, não há refresh token, logout no servidor ou middleware de autorização nos outros serviços.

Erros seguem o envelope padrão: HTTP 400 para corpo inválido, 401 para ID token inválido/expirado ou e-mail não verificado, 413 para corpo maior que 16 KiB, 415 para mídia não suportada, 503 para autenticação não configurada ou chaves do Google indisponíveis, e 500 para falha interna. Não envie o token do Google em query strings nem registre tokens nos logs. Antes de expor o endpoint publicamente, configure HTTPS e limites de requisições na borda.

Veja [Swagger de Users](http://localhost:8082/docs/) para o contrato da rota.

## Solicitar autenticação por OTP (Users — desafios e relay)

Configure duas chaves independentes em `services/.env` (ou no ambiente do processo):

```dotenv
OTP_HASH_KEY=<64 caracteres hexadecimais aleatórios>
OTP_DELIVERY_KEY=<outros 64 caracteres hexadecimais aleatórios>
```

Execute `openssl rand -hex 32` separadamente para cada chave. Nunca comite os valores, use uma chave para os dois propósitos ou distribua a chave de hash para Messages. O worker de entrega de e-mail precisa somente da chave de entrega para descriptografar o OTP. O consumidor atual não necessita de nenhuma das chaves. Sem uma das chaves, a rota de OTP retorna HTTP 503; as outras rotas continuam disponíveis. Chaves informadas com formato inválido ou iguais são rejeitadas na inicialização. Mantenha as chaves estáveis durante a validade dos desafios; uma política de rotação com versões fica para uma etapa posterior.

Envie somente o e-mail do cliente:

```sh
curl -i http://localhost:8082/auth/otp/request \
  -H 'Content-Type: application/json' \
  -d '{"email":"user@example.com"}'
```

HTTP 202:

```json
{"data":{"status":"accepted","challengeId":"00000000-0000-4000-8000-000000000001","expiresAt":"2026-12-31T12:05:00.000Z"},"metadata":{},"error":null}
```

A rota valida um endereço ASCII convencional, preserva a parte local e normaliza o domínio para minúsculas. A resposta informa o identificador do desafio e a expiração, sem retornar o código, digest ou ciphertext. Não consulta contas existentes. O desafio usa um código de seis dígitos gerado por `crypto.randomInt`, com validade de cinco minutos; a API grava o desafio e o evento na mesma transação PostgreSQL. Se uma gravação falhar, a outra é revertida. Solicitações repetidas criam desafios distintos. O serviço Messages entrega o código por e-mail de forma assíncrona.

Confirme o código pela rota abaixo usando o identificador devolvido na solicitação. Envie os seis dígitos como texto para preservar zeros à esquerda.

```sh
curl -i http://localhost:8082/auth/otp/verify \
  -H 'Content-Type: application/json' \
  -d '{"challengeId":"00000000-0000-4000-8000-000000000001","code":"012345"}'
```

HTTP 200 devolve o mesmo envelope de sessão de `/auth/google`, com JWT Bearer válido por 900 segundos. A primeira confirmação cria uma identidade com `provider` igual a `email` e o endereço normalizado em `provider_subject`. As seguintes reutilizam seu UUID, inclusive quando há uma conta Google distinta com o mesmo endereço.

Cada desafio admite cinco tentativas dentro dos cinco minutos de validade. Uma confirmação bem-sucedida consome o desafio, inclusive em chamadas simultâneas. Código incorreto, desafio ausente, expirado, utilizado ou com as tentativas esgotadas recebem o mesmo HTTP 401. Corpo inválido recebe 400, corpo excessivo 413 e mídia incompatível 415. A verificação requer as chaves OTP e `JWT_SECRET` e retorna 503 quando está desabilitada. Falhas internas retornam 500. Antes da exposição pública, configure limites de solicitações por endereço e IP na borda.

O código em claro não é gravado na tabela ou outbox, retornado ao cliente ou escrito nos logs. Na verificação, o digest hexadecimal é HMAC-SHA-256 de UTF-8 `JSON.stringify(["pedeo.otp.verify.v1", challengeId, email, code])`, com a chave `OTP_HASH_KEY` decodificada de hex. Para a entrega, o código é cifrado com AES-256-GCM, IV aleatório de 12 bytes e tag de 16 bytes; IV, ciphertext e tag usam base64. A AAD é o UTF-8 de `JSON.stringify(["pedeo.otp.delivery.v1", challengeId, email, expiresAt])`, usando exatamente os valores do payload. Isso vincula o ciphertext ao desafio, endereço e validade. O worker de outbox de Users não conhece as chaves nem precisa descriptografar o evento.

A migração também estende a outbox com `expires_at`, `discarded_at` e `discard_reason`. A reversão da migração 3 é bloqueada enquanto existirem desafios, eventos v2 ou registros descartados, para evitar reativar solicitações antigas; teste o downgrade apenas em um banco descartável vazio desses dados.

## Registrar o aparelho na Home (Users)

Envie `PUT /devices` com o token da sessão Google ou OTP. A API usa o usuário autenticado para criar ou atualizar seu único aparelho. O corpo leva o UUID da instalação, os dados do celular, a permissão de notificações e o token FCM. Envie `notificationToken: null` quando a permissão for `denied` ou enquanto o token estiver pendente. Uma nova chamada com `denied` remove o token anterior.

```sh
curl -X PUT http://localhost:8082/devices \
  -H "Authorization: Bearer $PEDEO_ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"installationId":"11111111-1111-4111-8111-111111111111","platform":"ios","brand":"Apple","model":"iPhone","osVersion":"18","appVersion":"1.0.0","notificationPermission":"denied","notificationToken":null}'
```

Em sucesso, a resposta HTTP 200 é `{"data":{"registered":true},"metadata":{},"error":null}`. Uma sessão inválida ou expirada recebe 401. Uma instalação ou token que já pertença a outra conta recebe 409.

## Confirmar endereço no checkout (Users)

O botão **Confirmar endereço** chama `PUT /addresses/{id}` com a sessão Google ou OTP. O app gera um UUID para o endereço e reutiliza esse identificador ao tentar novamente. A API obtém o usuário pelo Bearer e grava em `public.addresses`, criada pela migração 7. Cada usuário pode ter vários endereços.

Exemplo para o ambiente local de testes, com um UUID de endereço descartável e um token de sessão válido.

```sh
curl -i -X PUT http://localhost:8082/addresses/11111111-1111-4111-8111-111111111111 \
  -H "Authorization: Bearer $PEDEO_ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"street":"Rua das Flores","streetNumber":"123A","neighborhood":"Centro","city":"São Paulo","state":"SP","postalCode":"01001-000"}'
```

Em sucesso, a resposta HTTP 200 é `{"data":{"id":"11111111-1111-4111-8111-111111111111"},"metadata":{},"error":null}`. Repetir o UUID na mesma conta atualiza o endereço. O CEP aceita oito dígitos com ou sem hífen e é gravado sem máscara. O campo opcional `addressComplement` aceita texto ou `null`. Quando omitido, o complemento fica nulo.

Uma requisição inválida recebe 400, uma sessão inválida ou expirada recebe 401 e um UUID indisponível para a conta recebe 409. O limite do corpo é 16 KiB (413), e o serviço aceita JSON (415 para mídia não suportada). Falhas internas recebem 500 e autenticação não configurada recebe 503.

## Worker de Users

O processo `users-worker` é independente da API Users. Atualize a API e o worker juntos ao aplicar a migração 3 e a nova topologia, para que eventos v2 só usem o relay com expiração. O Compose aguarda as migrações e a importação das definições RabbitMQ. Execute:

```sh
sh postgres/setup.sh
# Configure OTP_HASH_KEY e OTP_DELIVERY_KEY conforme explicado acima.
docker compose up --build -d users users-worker
docker compose logs -f users-worker
```

Se estiver atualizando um volume RabbitMQ já existente, reimporte as definições com `docker compose run --rm --no-deps rabbitmq-init` após o broker estar saudável. Não apague volumes ou filas.

Fora do Compose, use `npm run worker:dev` em desenvolvimento ou `npm run build && npm run worker:start` para o JavaScript compilado. O worker usa as mesmas variáveis PostgreSQL de Users e `RABBITMQ_HOST`, `RABBITMQ_DEFAULT_USER`, `RABBITMQ_DEFAULT_PASS` (porta opcional `RABBITMQ_PORT`, padrão 5672). O transporte AMQP sem TLS é para a rede interna local; não exponha a porta publicamente.

A cada segundo após um lote, o worker consulta até dez eventos pendentes e revalida cada um com `FOR UPDATE SKIP LOCKED`. Eventos OTP expirados recebem `discarded_at` e `discard_reason='expired'` sem publicação. Eventos legados `otp.requested.v1` que contêm apenas o e-mail recebem `discard_reason='legacy_otp_request'` em vez de serem confundidos com desafios válidos. O estado publicado é reservado a confirmações positivas do broker.

Para eventos válidos, publica mensagens persistentes e mandatory por canal de confirmação. A mensagem recebe TTL relativo ao tempo restante de validade do desafio. Em falha do broker, o evento fica pendente para nova tentativa, até expirar. O consumidor e o worker de entrega conferem `expires_at` novamente, inclusive imediatamente antes do envio, mesmo após o TTL do broker. O worker não registra endereços ou payloads em logs. Um evento não expirável permanentemente inválido pode atrasar os demais; política de backoff e dead-letter fica para depois.

A semântica é **at-least-once**: se o processo cair depois da confirmação do RabbitMQ e antes do commit PostgreSQL, o evento pode ser entregue novamente. O consumidor deduplica pelo `event_id` e pelo ID do desafio.

### Evento de entrega `otp.requested.v2`

| Campo | Valor |
| --- | --- |
| Exchange | `users.events` (topic, durável) |
| Routing key | `otp.requested.v2` |
| Queue | `messages.otp-requested.v2` (durável, separada da v1) |
| Content type | `application/json` |
| Message ID | UUID da outbox |

Corpo ilustrativo (valores criptográficos são placeholders, não credenciais):

```json
{"event_id":"00000000-0000-4000-8000-000000000002","event_type":"otp.requested.v2","occurred_at":"2026-12-31T12:00:00.000Z","payload":{"challenge_id":"00000000-0000-4000-8000-000000000001","email":"user@example.com","expires_at":"2026-12-31T12:05:00.000Z","delivery":{"algorithm":"A256GCM","iv":"BASE64_IV","ciphertext":"BASE64_CIPHERTEXT","tag":"BASE64_TAG"}}}
```

A fila antiga `messages.otp-requested` e os registros históricos são preservados; apenas a versão v2 é consumida. Confira apenas dados de teste pelo [painel do RabbitMQ](http://127.0.0.1:15672). `published_at` indica publicação confirmada, não envio de e-mail. Defina retenção de dados pessoais e eventos publicados/descartados antes de produção.

### Consumidor idempotente de OTP (Messages)

O Messages consome `messages.otp-requested.v2` com ACK manual e prefetch 1, usando as mesmas variáveis de conexão RabbitMQ e PostgreSQL existentes. A migração `messages/migrations/00002_otp_email_jobs.sql` cria `public.otp_email_jobs`, com chaves únicas de evento e desafio, endereço, validade, envelope cifrado e campos `sent_at` e `discarded_at` inicialmente nulos.

1. Valida o contrato v2, as propriedades AMQP e a validade absoluta do desafio.
2. Insere o job de e-mail cifrado de forma idempotente; o banco revalida a expiração.
3. Confirma a entrega ao RabbitMQ somente após persistir, detectar duplicidade ou identificar expiração.
4. Em falha de gravação, retenta após 1, 2 e 4 segundos, respeitando a validade; se esgotar as tentativas, fecha a conexão para reentrega. Uma confirmação perdida é segura graças às restrições únicas.
5. Eventos inválidos são encaminhados para a fila durável `messages.otp-requested.v2.dlq` com confirmação do broker. Somente ID válido do evento, tipo e motivo são registrados, nunca o corpo original.

O consumidor não envia e-mail nem descriptografa o código. O worker independente abaixo é responsável por essas operações. Não há novos envs para o consumidor.

### Worker de entrega de OTP (Resend)

O serviço `messages-worker` usa o mesmo banco do Messages e a API HTTPS do [Resend](https://resend.com/docs/api-reference/emails/send-email). Adicione em `services/.env`:

```dotenv
RESEND_API_KEY=re_sua_chave
RESEND_FROM_EMAIL="Pedeo <login@seu-dominio.com>"
# Reutilize a MESMA OTP_DELIVERY_KEY configurada em Users.
```

Crie uma chave com permissão de envio no Resend, verifique seu domínio e use um remetente desse domínio. Nunca comite os valores reais. A chave de hash de OTP continua exclusiva de Users; não é fornecida ao worker. Sem as duas variáveis Resend, a entrega fica desativada (consumer e API continuam funcionando); configuração parcial ou chave de entrega inválida falha na inicialização.

```sh
cd services
docker compose up -d --build
docker compose logs -f messages-worker
```

A migração `messages/migrations/00003_otp_email_delivery.sql` adiciona o contador de processamento, a próxima tentativa, o ID de mensagem retornado pelo Resend e o motivo de descarte. O worker consulta um job por segundo por instância:

1. Seleciona um job pendente com `FOR UPDATE SKIP LOCKED`, mantendo o lock apenas durante a transação de entrega (requisição HTTP limitada a 5 segundos e à validade restante).
2. Descarta jobs expirados e valida a autenticidade AES-GCM usando os dados associados do evento (desafio, e-mail e expiração). Descriptografa o código de seis dígitos somente em memória.
3. Envia um e-mail de texto em português. Usa `Idempotency-Key: pedeo/otp/<challenge_id>` para manter o mesmo identificador e payload em todas as tentativas. O Resend mantém chaves por 24 horas; o desafio expira em 5 minutos.
4. Após resposta positiva com ID do Resend, registra `sent_at` e `resend_message_id` atomicamente. `sent_at` significa aceitação pelo provedor, não entrega na caixa de entrada.
5. Falhas temporárias (rede, timeout, 429, 5xx e conflito concorrente de idempotência) resultam em backoff exponencial de 1 a 30 segundos (ou `Retry-After` maior), limitado à validade. Rejeições permanentes, envelope inválido e expiração são descartados com motivo. Não registra código, endereço ou resposta bruta do provedor nos logs.

Mantenha a mesma chave de entrega, conta Resend, remetente e template durante a vida de desafios pendentes. Uma alteração no payload com a mesma chave de idempotência pode ser recusada pelo provedor; não se gera outra chave para contornar. Se a resposta do provedor se perder ou o commit falhar, o worker retenta com a chave original enquanto o desafio estiver válido. A aceitação remota pode ser ambígua quando o desafio expira; não se envia um novo e-mail após a expiração. A confirmação de envio registra a aceitação pelo provedor. Webhooks de entrega final não fazem parte desta etapa.

Para validar localmente, solicite um OTP para um endereço de teste após configurar o Resend. Em CI, a API de e-mail é simulada, sem credenciais ou envios reais.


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
- Em Messages, Users e Store, declare os schemas nos adaptadores de entrada Fastify em `src/adapters/in/`. A especificação é gerada na inicialização. A UI consome `/docs/json` e os testes confirmam que o contrato é igual ao de `/openapi.json`.
- Inclua exemplos, parâmetros, requisitos de acesso e respostas de erro quando a operação os tiver. Verifique se os exemplos correspondem ao que a aplicação entrega.

## Testar

Com o Compose em execução, rode cada suíte no serviço correspondente.

```sh
docker compose exec -w /app/src orders go test -count=1 ./...
docker compose exec messages npm test
docker compose exec users npm test
docker compose exec store npm test
docker compose exec store node tests/store-postgres.mjs
```

Sem Docker, use Go 1.23 ou superior e Node.js 24 com npm.

```sh
(cd orders && go test -count=1 ./... && go build ./...)
(cd messages && npm ci && npm test && npm run build)
(cd users && npm ci && npm test && npm run build)
(cd store && npm ci && npm test && npm run build)
```

Cada suíte testa a regra de acesso à documentação, verifica o isolamento em produção e compara a resposta HTTP com o schema e o exemplo publicados. Os testes usam requisições em memória e dispensam servidores externos.

## Lint e formatação

Execute a partir de `services/` após instalar as dependências com `npm ci` em cada serviço Node.

```sh
sh orders/lint.sh
(cd messages && npm run lint)
(cd users && npm run lint)
(cd store && npm run lint)
```

O script Go exige formatação com `gofmt` e executa `go vet ./...`. Para aplicar a formatação, use `gofmt -w orders`. Em cada serviço Node, o Biome verifica o código TypeScript e os testes. Use `npm run lint:fix` para aplicar correções seguras ou `npm run format` para ajustar apenas a formatação.
