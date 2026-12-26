# APIs do Pedeo

Execute os comandos deste guia no diretório `services`. Para iniciar com recarga automática e Swagger UI, use Docker Compose.

```sh
sh postgres/setup.sh
docker compose up --build --renew-anon-volumes
```

A opção `--renew-anon-volumes` recria os volumes anônimos de dependências Node na atualização. No Compose atual eles contêm apenas `node_modules`. Depois, use `docker compose up` normalmente. Alterações de código dispensam rebuild. Para desligar, execute `docker compose down`.

| Serviço | Swagger UI | OpenAPI 3.0.3 | Saúde |
| --- | --- | --- | --- |
| Orders | [Interface](http://localhost:8080/docs/) | [JSON](http://localhost:8080/openapi.json) | [GET /health](http://localhost:8080/health) |
| Messages | [Interface](http://localhost:8081/docs/) | [JSON](http://localhost:8081/openapi.json) | [GET /health](http://localhost:8081/health) |
| Users | [Interface](http://localhost:8082/docs/) | [JSON](http://localhost:8082/openapi.json) | [GET /health](http://localhost:8082/health) |

O Compose define `APP_ENV=development` e restringe as portas ao computador local. Qualquer outro valor ou a ausência da variável desativa a documentação. Cada processo usa `PORT` com valor padrão 8080. Fora do Docker, escolha portas diferentes ao executar os serviços em paralelo.

## PostgreSQL local

O script usa OpenSSL para gerar senhas aleatórias em `.env` e preserva arquivos existentes. Se você já tem esse arquivo, defina quatro senhas distintas em `POSTGRES_PASSWORD`, `ORDERS_PASSWORD`, `MESSAGES_PASSWORD` e `USERS_PASSWORD`.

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

## Consultar a saúde

Na interface, abra **GET /health**, selecione **Try it out** e **Execute**. A única operação de aplicação atual é pública, sem parâmetros, corpo ou efeitos colaterais. O retorno HTTP 200 em JSON confirma que o processo atende HTTP. A rota não verifica banco de dados ou filas.

```sh
curl -i http://localhost:8080/health
# {"service":"orders","status":"ok"}
curl -i http://localhost:8081/health
# {"service":"messages","status":"ok"}
curl -i http://localhost:8082/health
# {"service":"users","status":"ok"}
```

O campo `service` identifica o processo e `status` vale `ok`. Se a interface retornar 404, confira `APP_ENV` e a porta. Se a conexão for recusada, consulte `docker compose logs` e aguarde a inicialização.

## Manter os contratos

- Em Orders, edite [docs/openapi.yaml](orders/docs/openapi.yaml) com o handler. O compilador incorpora o YAML e a UI ao binário. O Air recompila quando o YAML muda.
- Em Messages e Users, declare os schemas nas rotas Fastify em `src/adapters/in/http.ts`. A especificação é gerada na inicialização. A UI consome `/docs/json` e os testes confirmam que o contrato é igual ao de `/openapi.json`.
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
