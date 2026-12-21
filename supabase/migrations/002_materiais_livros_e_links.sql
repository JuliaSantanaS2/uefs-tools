-- Migration 002: Suporte a links externos (drive_file_id opcional) e categoria "livros" sem periodo/unidade

alter table public.materiais
  alter column drive_file_id drop not null,
  alter column tamanho_bytes set default 0;

alter table public.materiais
  drop constraint if exists materiais_tamanho_bytes_check;

alter table public.materiais
  add constraint materiais_tamanho_bytes_check check (tamanho_bytes >= 0);

create or replace function public.fn_materiais_atualizar_metadados()
returns trigger
language plpgsql
as $$
declare
  esta_completo boolean;
begin
  if new.categoria = 'livros' then
    esta_completo := true;
  else
    esta_completo :=
      coalesce(nullif(trim(new.disciplina_codigo), ''), null) is not null
      and new.periodo_letivo is not null
      and new.categoria is not null
      and new.unidade is not null;
  end if;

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
