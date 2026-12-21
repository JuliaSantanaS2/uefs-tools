# Arquitetura do Banco de Materiais (Google Drive + Supabase)

O Banco de Materiais separa o armazenamento de arquivos brutos da indexação e busca:

- **Google Drive**: armazena os arquivos binários em pastas organizadas por curso, disciplina, período letivo, unidade e categoria.
- **PostgreSQL (Supabase)**: armazena todos os metadados, índices de busca textual, fila colaborativa (`sem_categoria`) e moderação (`ativo` / `reportado` / `removido`).

> Pesquisas e filtros na interface consultam **exclusivamente o banco de dados** — nunca varrem o Google Drive.

## 1. Hierarquia de Pastas no Google Drive

A função pura `montarCaminhoDrive()` em `public/js/features/materiais/domain/materiaisSchema.js` define o caminho padrão:

```text
UEFS-Tools-Materiais/
  <curso_slug>/                         # ex.: ecomp/
    _sem-categoria/                     # envios rápidos sem categorização completa
    <disciplina_codigo_ou_slug>/        # ex.: EXA806/ (ou _sem-disciplina/)
      <periodo_letivo>/                 # ex.: 2025.2/ (ou _sem-periodo/)
        unidade-1/ | unidade-2/ | unidade-3/ | geral/
          <categoria>/                  # ex.: provas/, listas/, slides/, codigo/, ...
            <nome-sanitizado>
```

A coluna `drive_file_id` (única e permanente) conecta o registro no PostgreSQL ao arquivo no Drive. Quando um aluno categoriza um arquivo que estava em `_sem-categoria/`, o banco atualiza `status_categorizacao` para `'categorizado'` imediatamente e o backend move o arquivo no Drive pelo `drive_file_id` sem quebrar nenhum link.

## 2. Regras de Categorização e Moderação

- **`status_categorizacao`**: calculado automaticamente (tanto no domínio JS quanto por trigger SQL em `supabase/migrations/001_materiais.sql`):
  - `'categorizado'` quando `disciplina_codigo`, `periodo_letivo` (`AAAA.S`), `categoria` e `unidade` estiverem preenchidos;
  - `'sem_categoria'` nos demais casos.
- **`status_moderacao`**: novos envios entram imediatamente como `'ativo'` (sem fila de pré-aprovação). Qualquer pessoa pode acionar **Reportar / Solicitar remoção**, que incrementa `reportes_count`, muda para `'reportado'` e registra evento em `materiais_historico` sem apagar o arquivo.
- **`EXIBIR_PROFESSOR = false`**: o campo `professor` existe no schema do banco (nullable), mas permanece oculto na API pública e na interface enquanto a flag estiver desligada.

## 3. Segurança e Validação de Arquivos

- **Zero segredos no frontend**: `SUPABASE_SERVICE_ROLE_KEY` e credenciais da Service Account do Google ficam apenas nas variáveis de ambiente das rotas serverless (`api/materiais/`).
- **RLS no Supabase**: leitura pública permitida apenas para `status_moderacao <> 'removido'`. Escritas passam somente pela API serverless com validação de extensão, tamanho (`MATERIAIS_MAX_UPLOAD_MB`) e rate limit (`MATERIAIS_RATE_LIMIT_PER_MIN`).
- **Extensões bloqueadas**: executáveis e scripts perigosos (`.exe`, `.msi`, `.bat`, `.cmd`, `.ps1`, `.sh`, `.scr`, `.vbs`, `.com`, `.pif`, `.dll`, `.sys`).
- **Extensões permitidas**: documentos acadêmicos (`.pdf`, `.doc`, `.docx`, `.ppt`, `.pptx`, `.xls`, `.xlsx`, `.txt`, `.md`, `.csv`), imagens (`.png`, `.jpg`, `.jpeg`, `.webp`, `.heic`), compactados (`.zip`) e código-fonte (`.c`, `.cpp`, `.h`, `.hpp`, `.py`, `.java`, `.sql`, `.ipynb`, `.js`, `.ts`, `.html`, `.css`, `.json`).
