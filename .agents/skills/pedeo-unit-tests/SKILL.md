---
name: pedeo-unit-tests
description: Use ao implementar, corrigir, refatorar ou revisar funcionalidades do Pedeo em orders (Go), messages ou users (TypeScript e Fastify). Identifique regras críticas, escreva testes unitários isolados e verifique regressões em conjunto com a Clean Architecture do projeto.
---

# Testes unitários do Pedeo

Leia as instruções do serviço, o contrato da funcionalidade, o código alterado e os testes existentes. Em implementação ou correção, entregue os testes das regras importantes junto com a mudança. Em uma revisão, aponte cenários descobertos, o risco e o resultado esperado, respeitando o escopo solicitado.

## Identifique o que precisa de proteção

Para cada decisão alterada, pergunte o que acontece se a condição for invertida, a entrada estiver no limite ou a mesma operação ocorrer duas vezes. Exija testes unitários para invariantes do domínio, cálculos, decisões dos casos de uso e falhas que possam causar perda de dados, acesso indevido ou efeitos duplicados. Inclua regras relevantes mesmo quando estiverem fora das camadas esperadas.

Use estes exemplos apenas quando o contrato do recurso os previr.

| Serviço | Cenário | O que verificar |
| --- | --- | --- |
| orders | Quantidade zero ou negativa | A regra rejeita o pedido e o repositório não recebe gravação |
| orders | Dois itens com quantidades e preços diferentes | O total na unidade monetária definida corresponde à soma esperada |
| messages | Reentrega de evento já processado | O provedor não recebe um segundo envio |
| messages | Falha temporária do provedor | O caso de uso segue a política de retentativa e não registra sucesso |
| users | Usuário tenta alterar perfil alheio sem permissão | A operação é negada e os dados ficam intactos |

Evite criar testes sem comportamento observável para getters triviais, configuração, registro de rotas ou respostas constantes de saúde. Verifique o contrato HTTP de `/health` com um teste de integração quando necessário. Não crie funcionalidades apenas para exercitar os exemplos.

## Resposta HTTP padrão do Pedeo

Todas as rotas da API de todos os microserviços, incluindo `GET /health` e `POST /orders`, devem retornar exatamente `{ data, metadata, error }` em toda resposta JSON de sucesso ou erro. Nunca omita uma chave. Em sucesso, coloque o resultado em `data` e use `error: null`. Em falha, use `data: null` e coloque os detalhes da falha em `error`. Reserve `metadata` para paginação e outros metadados. Use `metadata: {}` quando não houver metadados, inclusive na criação de pedidos.

Nos testes de contrato HTTP, confira as três chaves exatas, os valores nulos e o status em sucesso, repetição e erro. Verifique a paginação dentro de `metadata` quando aplicável e `{}` nas respostas sem metadados.

## Escreva os testes

1. Para cada regra crítica, cubra o caminho válido e as rejeições relevantes. Inclua valores de fronteira e falhas de dependências quando mudarem o resultado. Para bugs, reproduza a regressão em um teste que falha antes da correção e passa depois.
2. Nomeie o cenário e o resultado esperado. Organize preparação, execução e verificação. Use resultados esperados explícitos, independentes do algoritmo sob teste.
3. Exercite entidades e casos de uso reais. Injete substitutos simples pelas portas da aplicação para relógio, IDs, persistência, filas e serviços externos. Isole o estado por teste. Evite rede, banco real, Docker, esperas e dependência da ordem de execução.
4. Confira retorno, erro, estado final e efeitos observáveis, inclusive a ausência de gravação ou envio indevido. Evite acoplar as verificações a métodos privados e à ordem de chamadas sem relevância para o contrato.
5. Mantenha testes de integração separados para transporte, SQL, transações e garantias reais de concorrência. Um repositório em memória não comprova atomicidade no banco.

## Execute e verifique

- Em orders, use o pacote testing em arquivos `*_test.go` junto do código. Agrupe variações com `t.Run` quando útil. Execute `go test -count=1 ./...` dentro de `services/orders`.
- Em users e messages, siga o executor existente. Se ainda não houver um, prefira `node:test` e `node:assert/strict` no Node 24, com arquivos `*.test.ts` em `tests/`. Ao introduzir a primeira suíte, configure `npm test` para descobrir esses arquivos e verifique a resolução dos imports TypeScript. Inclua os testes na checagem de tipos sem empacotá-los na imagem de produção. Execute `npm test` e `npm run build` no serviço afetado.
- Confirme que os testes esperados foram descobertos. Uma suíte vazia ou uma compilação bem-sucedida não comprova a regra. Use cobertura para localizar decisões sem teste, sem impor um percentual arbitrário.
- Informe as regras cobertas, os comandos executados, os resultados e as lacunas restantes. Se uma regra crítica ficar sem teste, explique o impedimento e sinalize a pendência.
