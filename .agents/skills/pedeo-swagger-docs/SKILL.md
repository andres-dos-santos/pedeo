---
name: pedeo-swagger-docs
description: Use para criar, alterar, revisar ou documentar APIs HTTP do Pedeo em orders (Go), users e messages (Fastify com TypeScript). Mantenha os contratos OpenAPI, os exemplos e a interface Swagger UI alinhados às rotas e aos testes.
---

# Documentação de APIs do Pedeo

Ao implementar ou alterar uma rota, atualize o contrato no mesmo trabalho. Em revisões, identifique divergências por serviço, método, caminho e campo. Para pedidos restritos à documentação, preserve o comportamento da API. Descreva somente funcionalidades verificadas.

## Identifique a fonte do contrato

1. Leia as instruções do projeto e inventarie as rotas HTTP de cada serviço afetado, inclusive saúde, versões e prefixos. Confira schemas, autenticação, handlers, mapeamento de erros e testes. Verifique se já existe documentação gerada ou mantida manualmente.
2. Mantenha uma fonte de verdade por serviço. Preserve a versão OpenAPI existente. Para novos contratos, use OpenAPI 3.0.3 como padrão comum. Evite misturar sintaxe de versões diferentes e editar manualmente arquivos gerados.
3. Em Fastify, ao configurar Swagger, prefira gerar a especificação a partir dos schemas das rotas. Registre `@fastify/swagger` antes das rotas e use `@fastify/swagger-ui` para exibição. Verifique compatibilidade com as versões instaladas. Confira os efeitos dos schemas na validação de entrada e na serialização de saída antes de publicar.
4. Em Go, preserve o gerador existente quando compatível. Sem gerador, mantenha o contrato em `docs/openapi.yaml` dentro de orders, valide-o contra os handlers e inclua os recursos necessários no build. Na imagem scratch, prefira incorporar os arquivos no binário. Mantenha detalhes de Swagger fora do domínio e dos casos de uso.
5. Ao implementar a interface, prefira `/docs` e `/openapi.json` em desenvolvimento, salvo convenção existente. Confira o caminho real do JSON carregado pela UI. Não publique documentação interna em produção sem autorização. Evite incluir a própria UI e seus arquivos estáticos no inventário de operações de negócio.

## Resposta HTTP padrão do Pedeo

Todas as rotas da API de todos os microserviços, incluindo `GET /health` e `POST /orders`, devem retornar exatamente `{ data, metadata, error }` em toda resposta JSON de sucesso ou erro. Nunca omita uma chave. Em sucesso, coloque o resultado em `data` e use `error: null`. Em falha, use `data: null` e coloque os detalhes da falha em `error`. Reserve `metadata` para paginação e outros metadados. Use `metadata: {}` quando não houver metadados, inclusive na criação de pedidos.

No OpenAPI, declare as três propriedades como obrigatórias e use `additionalProperties: false` na raiz. Documente os tipos e valores nulos por status. Atualize exemplos e testes junto com os handlers.

## Documente cada operação

- Identifique serviço, versão da API, servidores por ambiente e finalidade. Defina tag, `operationId` único no documento, resumo orientado à ação e descrição das regras, permissões, pré-condições e efeitos observáveis.
- Registre método, caminho, parâmetros de rota, query, cabeçalhos e cookies. Indique obrigatoriedade, tipo, formato, limites, valores aceitos, padrões e exemplos válidos. Explique unidades monetárias, precisão, datas, fuso horário, paginação e ordenação quando aplicáveis.
- Para cada corpo, documente tipo de mídia, schema, campos obrigatórios e opcionais, diferença entre ausência e valor nulo, listas, objetos e exemplos completos. Reutilize componentes comuns por referência local. Não invente corpos para respostas vazias.
- Declare os esquemas de segurança e sua aplicação por operação. Marque rotas públicas que sobrescrevem a segurança global. Use apenas dados fictícios e substitutos para credenciais.
- Cubra todos os status de sucesso e erros observáveis no contrato. Para cada erro, indique causa, código estável quando existente, corpo realista e ação do cliente. Explique idempotência, conflitos, repetição segura, efeitos assíncronos e limites apenas quando implementados.
- Entregue exemplos reproduzíveis de chamada e resposta no guia do serviço. Para operações com efeitos persistentes, use ambiente de teste e dados descartáveis. Registre mudanças incompatíveis, depreciações e instruções de migração.

## Exemplo de conferência

Para `GET /health` de orders, confira a porta local no Compose e a resposta no handler. Se o serviço continuar na porta 8080, use:

```sh
curl -i http://127.0.0.1:8080/health
```

Exemplo de corpo para HTTP 200 com application/json:

```json
{"data":{"service":"orders","status":"ok"},"metadata":{},"error":null}
```

Explique que a resposta indica que o processo atende HTTP. Só afirme que banco ou fila estão disponíveis se o endpoint verificar essas dependências. Adapte o campo service e a porta para os outros serviços.

## Verifique antes de concluir

1. Compare a lista de métodos e caminhos expostos com o contrato gerado. Investigue rotas ausentes, obsoletas e diferenças de prefixo.
2. Execute o validador OpenAPI do projeto ou um compatível com a versão escolhida. Resolva referências, verifique identificadores únicos e valide exemplos contra seus schemas.
3. Compare status, cabeçalhos e corpos reais com a especificação em testes de contrato. Use `fastify.inject` ou `httptest` para testar localmente. Inclua falhas representativas quando previstas. Verifique se campos documentados são realmente enviados.
4. Quando a interface estiver configurada, teste o carregamento da UI e da especificação com a aplicação em execução. Confirme URLs, autenticação e uma leitura segura. Não execute operações destrutivas em produção.
5. Mantenha o guia do serviço atualizado com inicialização, variáveis sem segredos, comandos de geração e validação e links verificados. Registre contratos de eventos assíncronos à parte, incluindo versão, payload, produtor, consumidor e semântica de entrega.
6. Informe o que foi documentado, quais verificações passaram e quais dependem de infraestrutura indisponível. Diferencie caminhos propostos de URLs já funcionais.
