# APIs do Pedeo

Execute os comandos deste guia no diretório `services`. Para iniciar com recarga automática e Swagger UI, use Docker Compose.

```sh
docker compose up --build --renew-anon-volumes
```

A opção `--renew-anon-volumes` recria os volumes anônimos de dependências Node na atualização. No Compose atual eles contêm apenas `node_modules`. Depois, use `docker compose up` normalmente. Alterações de código dispensam rebuild. Para desligar, execute `docker compose down`.

| Serviço | Swagger UI | OpenAPI 3.0.3 | Saúde |
| --- | --- | --- | --- |
| Orders | [Interface](http://localhost:8080/docs/) | [JSON](http://localhost:8080/openapi.json) | [GET /health](http://localhost:8080/health) |
| Messages | [Interface](http://localhost:8081/docs/) | [JSON](http://localhost:8081/openapi.json) | [GET /health](http://localhost:8081/health) |
| Users | [Interface](http://localhost:8082/docs/) | [JSON](http://localhost:8082/openapi.json) | [GET /health](http://localhost:8082/health) |

O Compose define `APP_ENV=development` e restringe as portas ao computador local. Qualquer outro valor ou a ausência da variável desativa a documentação. Cada processo usa `PORT` com valor padrão 8080. Fora do Docker, escolha portas diferentes ao executar os serviços em paralelo.

## Consultar a saúde

Na interface, abra **GET /health**, selecione **Try it out** e **Execute**. O retorno HTTP 200 em JSON confirma que o processo atende HTTP. A rota não verifica banco de dados ou filas.

```sh
curl -i http://localhost:8080/health
# {"service":"orders","status":"ok"}
curl -i http://localhost:8081/health
# {"service":"messages","status":"ok"}
curl -i http://localhost:8082/health
# {"service":"users","status":"ok"}
```

O campo `service` identifica o processo e `status` vale `ok`. Se a interface retornar 404, confira `APP_ENV` e a porta. Se a conexão for recusada, consulte `docker compose logs` e aguarde a inicialização.

## Submit order items

Send a non-empty JSON array to `POST /orders`. Use a placeholder string for `productId`, a positive integer for `quantity`, and decimal amounts in currency units for `unitPrice` and `total`.

```sh
curl -i http://localhost:8080/orders \
  -H 'Content-Type: application/json' \
  -d '[{"productId":"prod-001","quantity":2,"unitPrice":12.50,"total":25.00}]'
```

A valid batch returns HTTP `200 OK` and the submitted items in the same order.

```json
[{"productId":"prod-001","quantity":2,"unitPrice":12.50,"total":25.00}]
```

The endpoint is stateless. If an item total differs from `quantity × unitPrice`, the response is HTTP `400 Bad Request` with an `error` message identifying the item.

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
