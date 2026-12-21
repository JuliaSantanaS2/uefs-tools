# Regras de Git — uefs-tools

1. Sempre use commits atômicos com Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`).
2. Nunca misture infraestrutura/lint (`chore:`) com correções de bugs (`fix:`), novas funcionalidades (`feat:`) ou documentação (`docs:`) no mesmo commit.
3. Se uma tarefa gerar correções em features diferentes (ex: `grade` e `materiais`), crie um commit separado para cada escopo (`fix(grade): ...`, `fix(materiais): ...`).
4. Atualize o `CHANGELOG.md` (seção `[Não lançado]`, formato Keep a Changelog) sempre que houver nova feature, correção relevante ou mudança de arquitetura.
5. Nunca faça `git push --force` nem commite diretamente alterações que falharam no `npm run verify`.
6. **Descrição obrigatória no commit (body):** Todo commit deve incluir título **e** descrição (o corpo da mensagem, exibido como "Add a description" no Git/GitHub), separados por uma linha em branco. Na descrição, escreva um resumo objetivo do que foi feito e o porquê (sem apenas repetir o título), em 1 parágrafo curto ou em tópicos quando houver mais de uma alteração.
   - No terminal (PowerShell), envie título e descrição com dois parâmetros `-m`:
     `git commit -m "tipo(escopo): titulo curto" -m "- resumo 1`n- resumo 2"`
   - Se usar arquivo temporário com `git commit -F`, apague o arquivo logo depois para não deixá-lo solto no repositório.
   - Nunca faça commit usando apenas o título de uma linha (ex: só `git commit -m "fix: ajuste"`).
