# Regras de Git — uefs-tools

1. Sempre use commits atômicos com Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`).
2. Nunca misture infraestrutura/lint (`chore:`) com correções de bugs (`fix:`, `feat:`, `docs:`) no mesmo commit.
3. Se uma tarefa gerar correções em features diferentes (ex: `grade` e `materiais`), crie um commit separado para cada escopo (`fix(grade): ...`, `fix(materiais): ...`).
4. Atualize o `CHANGELOG.md` (seção `[Não lançado]`, formato Keep a Changelog) sempre que houver nova feature, correção relevante ou mudança de arquitetura, em um commit `docs:` separado.
5. Trabalhe sempre com **1 branch = 1 PR** e informe a ordem exata de merge quando houver mais de um PR.
6. Nunca faça `git push --force`, nunca faça `git push` direto na `main`, nunca execute `gh pr merge` nem commite alterações que falharam no `npm run verify`.
7. **Descrição obrigatória no commit (body):** Todo commit deve incluir título **e** descrição (o corpo da mensagem, exibido como "Add a description" no Git/GitHub), separados por uma linha em branco. Na descrição, escreva um resumo objetivo do que foi feito e o porquê (sem apenas repetir o título), em 1 parágrafo curto ou em tópicos quando houver mais de uma alteração.
   - No terminal (PowerShell), envie título e descrição com dois parâmetros `-m`:
     `git commit -m "tipo(escopo): titulo curto" -m "- resumo 1`n- resumo 2"`
   - Se usar arquivo temporário com `git commit -F`, apague o arquivo logo depois para não deixá-lo solto no repositório.
   - Nunca faça commit usando apenas o título de uma linha (ex: só `git commit -m "fix: ajuste"`).

## Fluxo obrigatório de sincronização e Pull Request

- **Proibições:** nunca faça `git push` direto na `main`, nunca use `--force` e nunca execute `gh pr merge` (o merge na `main` é feito manualmente por mim no GitHub).
- **1. Sincronizar com a `main` do GitHub (sempre antes de começar qualquer tarefa):**
  Execute no PowerShell em comandos separados (sem usar `&&`):
  1. `git status` (confirme que não há arquivos soltos ou pendentes; se houver, pare e me avise antes de mexer).
  2. `git fetch origin --prune`
  3. `git switch main`
  4. `git pull --ff-only origin main`
  *(Se a tarefa gerar mais de um PR: branches independentes nascem da `main` atualizada; branches dependentes nascem da branch anterior e usam `--base <branch-anterior>`.)*
- **2. Criar a branch e validar:**
  - Crie a branch no padrão `<tipo>/<resumo-em-kebab-case>`.
  - Rode `npm run verify` (0 erros e 0 warnings) e confira `git status` para não incluir `fontes-cursos/`, `.env` ou arquivos fora do escopo.
  - Faça commits atômicos com título e descrição usando dois `-m` no PowerShell, incluindo o `CHANGELOG.md` em um commit `docs:` separado.
- **3. Subir a branch e abrir o PR automaticamente (obrigatório):**
  - Rode `git push -u origin <branch>`.
  - Verifique a autenticação com `gh auth status`.
  - Se estiver autenticado, **execute** o comando abaixo sem me pedir confirmação e sem `--draft`:
    `gh pr create --base <main-ou-branch-anterior> --title "<titulo>" --body-file <arquivo-temporario> --assignee @me`
  - Para preservar quebras de linha no PowerShell, grave o texto em um arquivo temporário (com here-string `@' ... '@`), passe no `--body-file` e apague o arquivo temporário logo depois.
  - **Não pare no `git push` quando o `gh` estiver funcionando.** Só deixe de abrir o PR se o `gh` falhar ou não estiver logado — e, nesse caso, cole a mensagem de erro exata do terminal junto com o título e o texto prontos.
- **4. Linguagem simples no texto do PR (evite jargão técnico):**
  - No título e no corpo do PR, explique as mudanças de um jeito fácil de entender para quem usa o aplicativo.
  - Evite termos técnicos pesados (como *endpoint*, *payload*, *refatoração de domínio*, *regex*, *state*, *middleware*, *migration*) no resumo. Quando um nome técnico for indispensável (ex.: arquivo SQL ou variável de ambiente), coloque uma explicação curta do que ele faz na prática.
  - Use sempre esta estrutura no `--body` do PR:
    - `## O que mudou (em palavras simples)`: 2 a 4 linhas diretas explicando o que passa a funcionar ou o que foi corrigido.
    - `## Resumo por partes`: tópicos curtos sobre o efeito prático de cada alteração (sem narrar detalhe de código).
    - `## Como conferir`: passos simples do tipo "abra tal tela, clique em X e veja se Y acontece".
    - `## Arquivos mexidos`: lista curta apenas com os caminhos, para consulta rápida.
    - `## Testes feitos`: diga em uma frase se as verificações automáticas (`npm run verify`) passaram e o que foi testado na tela.
    - `## Ordem / Dependência`: `Independente` ou `Depende do PR #<numero> — aceite o #<numero> antes deste`.
- **5. Resposta final no chat:**
  - Depois de abrir o(s) PR(s), pare e mande o link de cada um com um resumo curto em linguagem simples.
  - Se houver 2 ou mais PRs, informe claramente a **ordem exata em que devo clicar em Merge**.
