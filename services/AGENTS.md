# Desenvolvimento dos serviços do Pedeo

Para implementar, refatorar ou revisar código em `orders`, `messages` ou `users`, leia e aplique [pedeo-clean-architecture](../.agents/skills/pedeo-clean-architecture/SKILL.md). Use a versão deste projeto como referência para os três serviços.

- O domínio concentra as regras de negócio. A aplicação orquestra os casos de uso e define as portas que consome.
- Mantenha HTTP, persistência e mensageria nos adaptadores. Injete as dependências no ponto de entrada do serviço.
- Preserve a autonomia dos serviços. Evite importar código interno de outro serviço.
- Antes de concluir, confira a direção das dependências, teste a mudança e informe qualquer validação pendente.

## Testes unitários

Ao implementar, corrigir ou revisar código nos três serviços, aplique [pedeo-unit-tests](../.agents/skills/pedeo-unit-tests/SKILL.md). Entregue testes unitários para as regras críticas alteradas e para regressões. Verifique resultados e efeitos indevidos em cenários de sucesso, rejeição e falha. Informe lacunas de cobertura.

## Documentação HTTP

Ao criar, alterar ou revisar uma API dos três serviços, aplique [pedeo-swagger-docs](../.agents/skills/pedeo-swagger-docs/SKILL.md). Mantenha o contrato OpenAPI e os exemplos de Swagger atualizados com a implementação. Confira autenticação, parâmetros, schemas, respostas de sucesso e erro. Registre mudanças incompatíveis e verifique a documentação contra o comportamento real.
