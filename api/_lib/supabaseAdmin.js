import {
  EXIBIR_PROFESSOR,
  calcularStatusCategorizacao,
  normalizarCodigoDisciplina,
  projetarMaterialPublico,
} from '../../public/js/features/materiais/domain/materiaisSchema.js';

export function estaConfiguradoSupabase() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function configSupabase() {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '');
  if (!url || !key) {
    const err = new Error('Supabase não configurado no servidor (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
    err.codigo = 'CONFIGURACAO_AUSENTE';
    throw err;
  }
  return { url, key };
}

async function fetchSupabase(caminho, { method = 'GET', body = null, headers = {} } = {}) {
  const { url, key } = configSupabase();
  const resp = await fetch(`${url}/rest/v1/${caminho}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(`Erro Supabase (${resp.status}): ${txt || resp.statusText}`);
  }
  if (resp.status === 204) return null;
  return resp.json();
}

const COLUNAS_PUBLICAS = [
  'id',
  'curso_slug',
  'disciplina_codigo',
  'periodo_letivo',
  'semestre_grade',
  'categoria',
  'unidade',
  ...(EXIBIR_PROFESSOR ? ['professor'] : []),
  'titulo',
  'drive_file_id',
  'url_visualizacao',
  'url_download',
  'mime_type',
  'tamanho_bytes',
  'status_categorizacao',
  'status_moderacao',
  'criado_em',
  'atualizado_em',
  'ultima_categorizacao_em',
  'reportes_count',
].join(',');

export async function listarMateriais(filtros = {}) {
  const params = new URLSearchParams();
  params.set('select', COLUNAS_PUBLICAS);
  params.set('status_moderacao', 'neq.removido');
  params.set('order', 'criado_em.desc');

  if (filtros.cursos) {
    const lista = String(filtros.cursos)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (lista.length === 1) {
      params.set('curso_slug', `eq.${lista[0]}`);
    } else if (lista.length > 1) {
      params.set('curso_slug', `in.(${lista.join(',')})`);
    }
  } else if (filtros.curso_slug) {
    params.set('curso_slug', `eq.${filtros.curso_slug}`);
  }
  if (filtros.disciplina_codigo) {
    params.set('disciplina_codigo', `eq.${normalizarCodigoDisciplina(filtros.disciplina_codigo)}`);
  }
  if (filtros.periodo_letivo) params.set('periodo_letivo', `eq.${filtros.periodo_letivo}`);
  if (filtros.unidade) params.set('unidade', `eq.${filtros.unidade}`);
  if (filtros.categoria) params.set('categoria', `eq.${filtros.categoria}`);
  if (filtros.status_categorizacao) {
    params.set('status_categorizacao', `eq.${filtros.status_categorizacao}`);
  }
  if (filtros.busca) {
    const q = String(filtros.busca).trim().replace(/[*(),]/g, ' ');
    if (q) {
      params.set('or', `(titulo.ilike.*${q}*,disciplina_codigo.ilike.*${q}*)`);
    }
  }

  const limit = Math.min(200, Math.max(1, Number(filtros.limit) || 100));
  params.set('limit', String(limit));

  const rows = await fetchSupabase(`materiais?${params.toString()}`);
  return (rows ?? []).map((r) => projetarMaterialPublico(r));
}

export async function buscarMaterialPorId(id) {
  const params = new URLSearchParams({ select: COLUNAS_PUBLICAS, id: `eq.${id}` });
  const rows = await fetchSupabase(`materiais?${params.toString()}`);
  return rows?.[0] ? projetarMaterialPublico(rows[0]) : null;
}

export async function registrarHistorico(materialId, tipoEvento, detalhes = {}) {
  await fetchSupabase('materiais_historico', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: {
      material_id: materialId,
      tipo_evento: tipoEvento,
      detalhes,
    },
  });
}

export async function inserirMaterial(registro) {
  const statusCategorizacao = calcularStatusCategorizacao(registro);
  const payload = {
    curso_slug: registro.curso_slug,
    disciplina_codigo: normalizarCodigoDisciplina(registro.disciplina_codigo),
    periodo_letivo: registro.periodo_letivo || null,
    semestre_grade: registro.semestre_grade ?? null,
    categoria: registro.categoria || null,
    unidade: registro.unidade || null,
    titulo: registro.titulo,
    drive_file_id: registro.drive_file_id ?? null,
    url_visualizacao: registro.url_visualizacao,
    url_download: registro.url_download,
    mime_type: registro.mime_type,
    tamanho_bytes: registro.tamanho_bytes ?? 0,
    status_categorizacao: statusCategorizacao,
    status_moderacao: 'ativo',
  };

  const rows = await fetchSupabase('materiais', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: payload,
  });

  const criado = rows?.[0];
  if (criado?.id) {
    await registrarHistorico(criado.id, 'criacao', { status_categorizacao: statusCategorizacao });
  }
  return projetarMaterialPublico(criado);
}

export async function atualizarCategorizacao(id, dados) {
  const patch = {
    disciplina_codigo: normalizarCodigoDisciplina(dados.disciplina_codigo),
    periodo_letivo: dados.periodo_letivo || null,
    semestre_grade: dados.semestre_grade ?? null,
    categoria: dados.categoria || null,
    unidade: dados.unidade || null,
    ...(dados.titulo ? { titulo: String(dados.titulo).trim() } : {}),
  };
  patch.status_categorizacao = calcularStatusCategorizacao(patch);

  const params = new URLSearchParams({ id: `eq.${id}`, select: COLUNAS_PUBLICAS });
  const rows = await fetchSupabase(`materiais?${params.toString()}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: patch,
  });
  const atualizado = rows?.[0] ?? null;
  if (atualizado?.id) {
    await registrarHistorico(atualizado.id, 'categorizacao', patch);
  }
  return atualizado ? projetarMaterialPublico(atualizado) : null;
}

export async function reportarMaterial(id, motivo = '') {
  const atual = await buscarMaterialPorId(id);
  if (!atual) return null;

  const novoCount = Number(atual.reportes_count || 0) + 1;
  const params = new URLSearchParams({ id: `eq.${id}`, select: COLUNAS_PUBLICAS });
  const rows = await fetchSupabase(`materiais?${params.toString()}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: {
      reportes_count: novoCount,
      status_moderacao: 'reportado',
    },
  });

  const atualizado = rows?.[0] ?? null;
  if (atualizado?.id) {
    await registrarHistorico(atualizado.id, 'reporte', {
      motivo: String(motivo || '').slice(0, 300),
      reportes_count: novoCount,
    });
  }
  return atualizado ? projetarMaterialPublico(atualizado) : null;
}
