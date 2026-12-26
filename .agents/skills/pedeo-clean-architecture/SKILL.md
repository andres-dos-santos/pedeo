---
name: pedeo-clean-architecture
description: Aplique Clean Architecture ao criar, alterar ou revisar código nos serviços do Pedeo. Use para orders em Go, messages e users em TypeScript com Fastify, incluindo rotas, casos de uso, eventos, persistência e testes.
---

# Clean Architecture no Pedeo

Leia as instruções do projeto e identifique o serviço dono da mudança. Examine o ponto de entrada, os testes e o contrato existente. Cada serviço possui seu domínio e seus dados. Integre serviços por contratos de API ou eventos. Evite importar código interno ou acessar tabelas de outro serviço.

## Fluxo de branches

- Use a branch compartilhada `dev` para trabalhar em Orders, Messages e Users. Se o checkout já estiver na `dev`, continue nele e sincronize com `origin/dev` quando necessário. Preserve alterações locais ao trocar de branch.
- Quando a tarefa incluir commit ou push, use `dev`. Crie uma branch específica apenas quando o usuário pedir.
- Integre `dev` na `main` quando o usuário solicitar. Valide as mudanças localmente na `dev` e mantenha o GitHub Actions restrito a pull requests com destino à `main`.

## Dependências permitidas

Use `services/orders/internal/` em Go e `services/{messages,users}/src/` em TypeScript. Crie apenas as pastas que tenham uma responsabilidade concreta.

| Diretório | Responsabilidade | Pode importar dentro do serviço |
| --- | --- | --- |
| `domain/` | Entidades, objetos de valor, invariantes e erros de negócio | Apenas o próprio domínio |
| `application/` | Casos de uso, entradas, saídas e portas de saída | Domínio e aplicação |
| `adapters/in/` | Handlers HTTP e consumidores que traduzem entradas e erros | Aplicação e domínio |
| `adapters/out/` | Implementações de persistência, mensageria e clientes externos | Aplicação e domínio |
| `main.go` ou `server.ts` na raiz do serviço | Configuração, criação e injeção das dependências, inicialização e encerramento | Todas as camadas |

Mantenha o núcleo independente de HTTP, Fastify, banco, fila, variáveis de ambiente e formatos de transporte. Use tipos próprios no núcleo. Declare cada interface perto do caso de uso consumidor. Injete implementações por construtor ou função. Evite dependências diretas entre adaptadores e interfaces sem consumidor.

## Resposta HTTP padrão do Pedeo

Todas as rotas da API de todos os microserviços, incluindo `GET /health` e `POST /orders`, devem retornar exatamente `{ data, metadata, error }` em toda resposta JSON de sucesso ou erro. Nunca omita uma chave. Em sucesso, coloque o resultado em `data` e use `error: null`. Em falha, use `data: null` e coloque os detalhes da falha em `error`. Reserve `metadata` para paginação e outros metadados. Use `metadata: {}` quando não houver metadados, inclusive na criação de pedidos.

Monte o envelope no adaptador HTTP, inclusive para erros de validação do framework e rotas de saúde. Preserve os códigos HTTP e mantenha o domínio e os casos de uso independentes desse formato.

## Implementação

1. Defina a regra e os cenários observáveis. Preserve contratos externos salvo mudança solicitada.
2. Modele invariantes no domínio. Coordene operações e limites de transação na aplicação. Se houver I/O, defina a menor porta necessária e implemente-a no adaptador de saída.
3. No adaptador de entrada, valide o formato, converta para uma entrada simples, invoque o caso de uso e traduza o resultado para o protocolo. Mantenha regras de negócio fora do handler. Uma rota puramente operacional como `GET /health` pode responder diretamente, sem criar entidades ou casos de uso artificiais.
4. Conecte as dependências na raiz. Em Go, use interfaces pequenas e propague `context.Context` nas operações de I/O. Em TypeScript, mantenha strict, use `import type` para tipos e preserve a compatibilidade entre execução direta de TypeScript no desenvolvimento e JavaScript compilado em produção.
5. Ao criar subpastas, confira os caminhos de COPY nos Dockerfiles, a inclusão dos arquivos no tsconfig e o hot reload. Preserve as portas e o significado do sinal de saúde dentro de `data`.

## Code spacing

Apply this style across Orders, Messages, and Users, including tests.

- Use one blank line between distinct steps within a function. Keep closely related statements together, such as a decoder and its configuration or a call and its immediate error check.
- Wrap long conditions or calls at logical boundaries when it improves readability. Follow `gofmt` for Go and Biome for TypeScript.

## Exemplo de revisão

Para criar um pedido, o handler traduz o JSON em uma entrada para `CreateOrder`. A entidade `Order` rejeita quantidades inválidas. O caso de uso recebe uma porta `OrderRepository` e salva o pedido válido. O adaptador de persistência conhece o driver. O domínio desconhece SQL e códigos HTTP. Teste que uma quantidade inválida impede a gravação.

## Verificação antes de concluir

- Inspecione os imports de cada camada modificada. Em revisão, indique o arquivo, a dependência indevida e como invertê-la.
- Teste regras sem rede ou banco, casos de uso com dependências falsas e adaptadores com testes de integração proporcionais à mudança. Cubra sucesso e falha.
- Em orders, execute `go test ./...` e `go build ./...`. Em cada serviço Node alterado, execute `npm ci`, `npm run build` e os testes definidos pelo projeto.
- Para alterações de infraestrutura, valide `docker compose config --quiet` em `services/` e teste os endpoints afetados quando o ambiente permitir. Informe o que foi verificado e quais testes ficaram pendentes.
