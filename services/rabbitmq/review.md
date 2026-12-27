# Revisão do fluxo de pedidos

Em `services/`, rode `sh postgres/setup.sh` e `docker compose up --build -d`.
O comando de build instala a nova dependência do Messages. Confira com
`docker compose ps -a` se as duas migrations e o rabbitmq-init saíram com código 0.
Eventos antigos ainda pendentes também entram no fluxo.

## Fase 4 — Publicação

Crie um pedido pelo [Swagger](http://localhost:8080/docs/). Acompanhe
`docker compose logs -f orders-worker messages`.

1. O worker busca até dez candidatos por segundo e revalida cada linha com
   `FOR UPDATE SKIP LOCKED`. A transação fica aberta durante a publicação,
   com limite de cinco segundos por tentativa. Isso simplifica a reserva e
   mantém uma conexão do banco ocupada enquanto o broker responde.
2. O worker envia JSON persistente com `event_id`, `event_type`, `occurred_at`
   e `payload`. O ID da outbox também é o MessageId AMQP.
3. O exchange `orders.events` roteia `order.created.v1` para
   `messages.order-created`.

## Fase 5 — Confirmação

Há uma publicação em voo por canal. O RabbitMQ pode devolver uma mensagem
sem rota e ainda confirmar a publicação. O worker usa mandatory, verifica
o retorno antes de aceitar a confirmação positiva e só então grava
`published_at`. Uma falha ou timeout deixa a linha pendente.
Uma confirmação indica que o broker aceitou a publicação. O consumidor
ainda pode estar offline.

## Fase 6 — Falhas para reproduzir em ambiente local isolado

| Experimento | Resultado esperado |
| --- | --- |
| Pare rabbitmq, crie um pedido e reinicie o broker | A linha fica pendente e o worker tenta novamente |
| Remova o único binding de criação e restaure com `docker compose run --rm rabbitmq-init` | O log mostra retorno 312 e o evento continua pendente até a rota voltar |
| Rode dois workers e pause um deles com a linha bloqueada | O segundo pula a linha bloqueada |
| Interrompa o worker antes do envio | A transação é revertida e outro worker pode enviar |
| Interrompa o worker após o confirm e antes do commit | O mesmo ID pode ser publicado duas vezes |
| Pare Messages e crie um pedido | A fila acumula mensagens prontas até o retorno do serviço |

## Fase 7 — Consumo

O Messages grava uma tarefa por evento. A chave primária em `event_id`
evita uma segunda tarefa se o processo cair entre o commit e o ACK.
Para verificar, compare o ID nas duas consultas abaixo.

```sh
docker compose exec postgres psql -U orders_app -d pedeo_orders -c 'SELECT id, order_id, published_at FROM order_outbox ORDER BY occurred_at DESC LIMIT 10'
docker compose exec postgres psql -U messages_app -d pedeo_messages -c 'SELECT * FROM notification_jobs ORDER BY created_at DESC LIMIT 10'
```

O consumidor processa uma entrega por vez. Após a primeira falha de escrita,
espera 1, 2 e 4 segundos entre tentativas. O contador reinicia em uma reentrega.
Quando as tentativas acabam ou o evento é inválido, o consumidor encaminha a
mensagem para `messages.order-created.dlq` e aguarda a confirmação antes do ACK.
Se a transferência falhar, o canal fecha e a original volta à fila.
O cabeçalho `x-failure` informa o motivo. Confira no [painel](http://localhost:15672).

O fluxo termina no registro da tarefa. O envio externo de notificações é uma etapa futura.
