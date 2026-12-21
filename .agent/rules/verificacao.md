
# Regras de Engenharia — uefs-tools

1. Nunca considere uma tarefa concluída sem rodar `npm run verify` no terminal e obter código de saída 0.
2. Nunca use `eslint-disable` para silenciar erros. Corrija a causa raiz seguindo a mensagem do linter.
3. Arquivos dentro de `public/js/features/*/domain/` devem ser puros (sem `document`, `window` ou `localStorage`).
4. Toda alteração em `domain/` precisa vir acompanhada de teste unitário em `tests/unit/`.
5. Ao alterar qualquer arquivo em `public/data/`, rode `npm run validate:data`.
