# Changelog

Todas as mudanças notáveis deste projeto serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/),
e este projeto adere ao [Semantic Versioning](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Alterado
- **materiais**: marcado o Banco de Materiais como **Em manutenção** no Hub e na tela do acervo devido à cota de armazenamento de contas de serviço no Google Drive pessoal (`403 storageQuotaExceeded`).
- **materiais**: ampliado o modal de envio em lote (`modal--contribuir-lote`), carregadas dinamicamente as disciplinas pesquisáveis do currículo do curso selecionado e abreviados os rótulos de unidade (`1`, `2`, `3`, `Geral`).
- **materiais**: envio de materiais restrito a **PDF ou link externo**, categoria **Livros** dispensada de período/unidade/disciplina obrigatórios (`supabase/migrations/002_materiais_livros_e_links.sql`), e corrigido o tamanho do ícone de **Prévia** na tabela de envio.

### Adicionado
- **materiais**: liberado o Banco de Materiais para todos os cursos da UEFS (`public/js/core/cursos.js`) e adicionado filtro multi-curso com checkboxes (`materiaisView.js`, `domain/filters.js`, `materiaisApi.js`, `api/_lib/supabaseAdmin.js`) permitindo consultar materiais de vários cursos simultaneamente.
- **materiais**: interface de envio múltiplo em lote (`modalContribuir.js`), categorização colaborativa (`modalCategorizar.js`), filtro/aba "Sem categoria (ajude a classificar)", filtros combinados por curso/disciplina/período/unidade/categoria (sem professor) e reporte/solicitação de remoção (`materiaisView.js`, `public/css/materiais.css`).
- **materiais**: camada serverless (`api/materiais/index.js`, `api/materiais/[id].js`, `api/_lib/supabaseAdmin.js`, `api/_lib/driveClient.js`, `api/_lib/rateLimit.js`), roteamento local em `server.js` e adaptador frontend `public/js/features/materiais/data/materiaisApi.js` com testes em `tests/unit/materiaisApi.test.js`.
- **materiais**: arquitetura híbrida Google Drive + PostgreSQL (Supabase) com migration SQL (`supabase/migrations/001_materiais.sql`), `.env.example`, documentação (`docs/materiais-drive-supabase.md`), regras puras em `public/js/features/materiais/domain/materiaisSchema.js` (`EXIBIR_PROFESSOR = false`, hierarquia do Drive, validação de arquivos/período, lote) e testes unitários em `tests/unit/materiaisSchema.test.js` integrados ao `npm run verify`.
- **graduacao**: suporte a múltiplos cursos da UEFS no Organizador da Graduação (`public/js/features/graduacao/`), exibindo **Árvore de Dependências + Planejamento por Semestres** para Engenharia da Computação e **apenas Planejamento por Semestres** para cursos sem árvore.
  - Adicionados currículos sem árvore (`tem_arvore: false`) para todos os 32 cursos restantes da UEFS em `public/data/` (18 Bacharelados e 14 Licenciaturas), além do cadastro de `Design` e `Educação Física (Bacharelado)` em `public/js/core/cursos.js` (totalizando 33 cursos com EComp).
  - Novo módulo puro `public/js/features/graduacao/domain/curriculoSchema.js` (`curriculoTemArvore`, `normalizarCurriculo`, `extrairMetadadosCurriculo`) com testes unitários em `tests/unit/curriculoSchema.test.js` e trava de cards do Hub em `tests/unit/hubCards.test.js`.
  - Isolamento de `localStorage` por curso em `public/js/shared/graduacaoStorage.js` (plano salvo e aba selecionada), preservando as chaves legadas de EComp (`ecomp-tools:graduacao:v1` e `ecomp-tools:graduacao:aba`).
  - Exibição discreta de metadados de origem do currículo (`resolucao`, `ppc`, `ano`, `fonte`) e aviso de atualização curricular no rodapé.
  - Suporte a `correquisitos`, `equivalencias` e `pre_requisitos` no schema normalizado e no modal da disciplina.
- Configuração do ESLint (`eslint.config.js`) com regras de arquitetura e mensagens instrucionais:
  - Proíbe `document`, `window` e `localStorage` dentro de `public/js/features/*/domain/**/*.js`.
  - Impede `public/js/shared/**/*.js` de importar arquivos de `features/`.
  - Impede imports cruzados entre features em `public/js/features/<nome>/`.
- Dependências de desenvolvimento `eslint`, `@eslint/js` e `globals`.
- Script de validação de dados em Node puro (`scripts/validate-data.js`) para verificar sintaxe JSON, campos obrigatórios e códigos/IDs/`entryId` duplicados em todos os arquivos de `public/data/`.
- Scripts npm `validate:data`, `lint` (`eslint public/js --max-warnings 0`) e `verify` (`npm run validate:data && npm run lint`).
- Regras permanentes para agentes em `.agent/rules/verificacao.md` e `.agent/rules/git.md`.
- Módulos compartilhados extraídos para `public/js/shared/` (`cursoEmAtualizacaoView.js`, `gradeStorage.js`, `graduacaoStorage.js`, `ofertaNormalizer.js`, `time.js`, `curriculoSemestres.js` e `curriculoGraph.js`) para eliminar acoplamento direto entre features.

### Alterado
- **graduacao**: removida a trava que impedia mover uma disciplina para "Disciplinas pendentes" quando havia dependentes alocados (`public/js/shared/curriculoGraph.js`). Agora as dependentes permanecem no semestre planejado e exibem alerta visual com o(s) código(s) do(s) pré-requisito(s) pendente(s) nas colunas, no modal e na exportação em PDF (`tests/unit/pendentesPrereq.test.js`).
- **core**: separados os cursos `Filosofia`, `Física` e `Geografia` em entradas distintas de **Bacharelado** e **Licenciatura** em `public/js/core/cursos.js` (`filosofia-bach`, `filosofia-lic`, `fisica-bach`, `fisica-lic`, `geografia-bach`, `geografia-lic`), totalizando 31 cursos.
- **hub**: removida a tag `4 ferramentas` exibida ao lado de Engenharia da Computação no seletor pesquisável de cursos (`public/js/features/hub/seletorCurso.js`).

### Corrigido
- **grade**: restaurado `public/js/features/grade/gradeView.js` a partir de `9aa08ed` mantendo apenas a migração para `shared/graduacaoStorage.js` e a limpeza de `no-useless-assignment` em `semestresDisponiveis`.
- **core**: removidas atribuições iniciais não utilizadas (`r`, `g`, `b`) em `public/js/core/cursos.js` (`no-useless-assignment`).
- **avaliacao**:
  - removidas atribuições iniciais não utilizadas (`badgeHtml`, `rodapeHtml`) em `public/js/features/avaliacao/components/modalConfirmarEnvio.js` (`no-useless-assignment`).
  - eliminados imports cruzados em `avaliacaoView.js` (passou a importar `shared/cursoEmAtualizacaoView.js`), `data/avaliacaoService.js` (passou a importar `shared/ofertaNormalizer.js`) e `domain/syncGrade.js` (passou a importar `shared/gradeStorage.js`).
- **grade**:
  - removidas atribuições iniciais não utilizadas (`json` em `data/dataService.js` e `semestresDisponiveis` em `gradeView.js`) (`no-useless-assignment`).
  - eliminados imports cruzados em `domain/graduacaoSync.js` (passou a importar `shared/curriculoGraph.js`) e `gradeView.js` (passou a importar `shared/graduacaoStorage.js`).
  - `data/storage.js`, `data/normalizer.js` e `domain/time.js` convertidos em re-exports dos módulos compartilhados em `public/js/shared/`.
- **graduacao**:
  - eliminado import cruzado em `graduacaoView.js` (passou a importar `shared/cursoEmAtualizacaoView.js`).
  - `data/storage.js`, `domain/graph.js` e `domain/semestres.js` convertidos em re-exports dos módulos compartilhados em `public/js/shared/`.
- **hub**:
  - eliminados imports cruzados em `hubView.js` (passou a importar `shared/gradeStorage.js` e `shared/graduacaoStorage.js`).
  - movido `cursoEmAtualizacaoView.js` para `public/js/shared/cursoEmAtualizacaoView.js`.
- **materiais**:
  - eliminado import cruzado em `materiaisView.js` (passou a importar `shared/cursoEmAtualizacaoView.js`).

### Removido
- Arquivo duplicado `disciplinas_uefs_2026_2.json` da raiz do repositório (mantido apenas em `public/data/horarios/disciplinas_uefs_2026_2.json`).
