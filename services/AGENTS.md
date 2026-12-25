# Arquitetura dos serviços do Pedeo

Para implementar, refatorar ou revisar código em `orders`, `messages` ou `users`, leia e aplique [pedeo-clean-architecture](../.agents/skills/pedeo-clean-architecture/SKILL.md). Use a versão deste projeto como referência para os três serviços.

- O domínio concentra as regras de negócio. A aplicação orquestra os casos de uso e define as portas que consome.
- Mantenha HTTP, persistência e mensageria nos adaptadores. Injete as dependências no ponto de entrada do serviço.
- Preserve a autonomia dos serviços. Evite importar código interno de outro serviço.
- Antes de concluir, confira a direção das dependências, teste a mudança e informe qualquer validação pendente.
