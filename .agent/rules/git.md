# Regras de Git — uefs-tools

1. Sempre use commits atômicos com Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`).
2. Nunca misture infraestrutura/lint (`chore:`) com correções de bugs (`fix:`), novas funcionalidades (`feat:`) ou documentação (`docs:`) no mesmo commit.
3. Se uma tarefa gerar correções em features diferentes (ex: `grade` e `materiais`), crie um commit separado para cada escopo (`fix(grade): ...`, `fix(materiais): ...`).
4. Atualize o `CHANGELOG.md` (seção `[Não lançado]`, formato Keep a Changelog) sempre que houver nova feature, correção relevante ou mudança de arquitetura.
5. Nunca faça `git push --force` nem commite diretamente alterações que falharam no `npm run verify`.
