-- Migration 001: Banco de Materiais (PostgreSQL / Supabase)
-- Arquitetura hibrida: Google Drive armazena os arquivos brutos (chave permanente drive_file_id)
-- e o PostgreSQL armazena metadados, categorizacao colaborativa, busca e moderacao.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

create table if not exists public.materiais (
  id uuid primary key default gen_random_uuid(),
  curso_slug text not null,
  disciplina_codigo text null,
  periodo_letivo text null check (
    periodo_letivo is null or periodo_letivo ~ '^20\d{2}\.[12]$'
  ),
  semestre_grade smallint null check (
    semestre_grade is null or (semestre_grade >= 1 and semestre_grade <= 10)
  ),
  categoria text null check (
    categoria is null or categoria in (
      'provas',
      'listas',
      'slides',
      'codigo',
      'gabaritos',
      'resumos',
      'livros',
      'problemas',
      'outros'
    )
  ),
  unidade text null check (
    unidade is null or unidade in ('1', '2', '3', 'geral')
  ),
  -- Campo opcional mantido oculto por padrao na UI (EXIBIR_PROFESSOR = false)
  professor text null,
  titulo text not null check (char_length(trim(titulo)) > 0),
  drive_file_id text not null unique,
  url_visualizacao text not null,
  url_download text not null,
  mime_type text not null,
  tamanho_bytes bigint not null check (tamanho_bytes > 0),
  status_categorizacao text not null default 'sem_categoria' check (
    status_categorizacao in ('categorizado', 'sem_categoria')
  ),
  -- Novos envios entram imediatamente como 'ativo' (sem pre-aprovacao)
  status_moderacao text not null default 'ativo' check (
    status_moderacao in ('ativo', 'reportado', 'removido')
  ),
  reportes_count integer not null default 0 check (reportes_count >= 0),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  ultima_categorizacao_em timestamptz null
);

-- Historico simples de edicoes de categorizacao e denuncias/reportes
create table if not exists public.materiais_historico (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materiais(id) on delete cascade,
  tipo_evento text not null check (tipo_evento in ('criacao', 'categorizacao', 'reporte', 'moderacao')),
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

-- Recalcula automaticamente status_categorizacao, atualizado_em e ultima_categorizacao_em
create or replace function public.fn_materiais_atualizar_metadados()
returns trigger
language plpgsql
as $$
declare
  esta_completo boolean;
begin
  esta_completo :=
    coalesce(nullif(trim(new.disciplina_codigo), ''), null) is not null
    and new.periodo_letivo is not null
    and new.categoria is not null
    and new.unidade is not null;

  if esta_completo then
    new.status_categorizacao := 'categorizado';
    if tg_op = 'INSERT'
       or old.disciplina_codigo is distinct from new.disciplina_codigo
       or old.periodo_letivo is distinct from new.periodo_letivo
       or old.categoria is distinct from new.categoria
       or old.unidade is distinct from new.unidade then
      new.ultima_categorizacao_em := now();
    end if;
  else
    new.status_categorizacao := 'sem_categoria';
  end if;

  if tg_op = 'UPDATE' then
    new.atualizado_em := now();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_materiais_metadados on public.materiais;
create trigger trg_materiais_metadados
before insert or update on public.materiais
for each row
execute function public.fn_materiais_atualizar_metadados();

-- Indices para busca textual e filtros combinados sem varrer o Google Drive
create index if not exists idx_materiais_curso_mod
  on public.materiais (curso_slug, status_moderacao);

create index if not exists idx_materiais_filtros
  on public.materiais (curso_slug, disciplina_codigo, periodo_letivo, unidade, categoria)
  where status_moderacao <> 'removido';

create index if not exists idx_materiais_sem_categoria
  on public.materiais (curso_slug, status_categorizacao, criado_em desc)
  where status_moderacao <> 'removido';

create index if not exists idx_materiais_titulo_trgm
  on public.materiais using gin (titulo gin_trgm_ops);

create index if not exists idx_materiais_historico_material
  on public.materiais_historico (material_id, criado_em desc);

-- Row Level Security (RLS)
alter table public.materiais enable row level security;
alter table public.materiais_historico enable row level security;

-- Leitura publica apenas para materiais nao removidos
drop policy if exists "materiais_leitura_publica" on public.materiais;
create policy "materiais_leitura_publica"
  on public.materiais
  for select
  to anon, authenticated
  using (status_moderacao <> 'removido');

-- Escritas sao realizadas exclusivamente pela camada serverless com service_role
-- (nenhuma policy de insert/update/delete para anon/authenticated).
