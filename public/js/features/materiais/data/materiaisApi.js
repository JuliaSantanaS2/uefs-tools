import {
  ROTULOS_CATEGORIAS,
  projetarMaterialPublico,
  validarArquivoMaterial,
  validarUrlMaterial,
} from '../domain/materiaisSchema.js';

const API_BASE = '/api/materiais';

function lerArquivoBase64(arquivo) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result ?? '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.readAsDataURL(arquivo);
  });
}

function normalizarItemBanco(raw) {
  const proj = projetarMaterialPublico(raw);
  if (!proj) return null;
  const cat = proj.categoria || 'outros';
  const catNome =
    proj.status_categorizacao === 'sem_categoria'
      ? 'Sem categoria'
      : ROTULOS_CATEGORIAS[cat] || 'Outros';

  return {
    ...proj,
    nome: proj.titulo,
    categoria: cat,
    categoriaNome: catNome,
    urlVisualizar: proj.url_visualizacao,
    urlDownload: proj.url_download,
    urlPreview: proj.drive_file_id
      ? `https://drive.google.com/file/d/${proj.drive_file_id}/preview`
      : '',
  };
}

/**
 * Busca materiais diretamente no PostgreSQL (Supabase) via rota serverless,
 * sem varrer o Google Drive.
 */
export async function buscarMateriaisBanco(filtros = {}) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) {
    if (Array.isArray(v)) {
      if (v.length > 0) params.set(k, v.join(','));
    } else if (v !== undefined && v !== null && String(v).trim() !== '' && v !== 'todos') {
      params.set(k, String(v).trim());
    }
  }
  const qs = params.toString();
  const url = qs ? `${API_BASE}?${qs}` : API_BASE;

  let resp;
  try {
    resp = await fetch(url, { credentials: 'omit' });
  } catch {
    return {
      configurado: false,
      codigo: 'REDE_INDISPONIVEL',
      mensagem: 'API de materiais indisponível neste ambiente.',
      itens: [],
    };
  }

  let json;
  try {
    json = await resp.json();
  } catch {
    json = null;
  }

  if (resp.status === 503 || json?.codigo === 'CONFIGURACAO_AUSENTE') {
    return {
      configurado: false,
      codigo: 'CONFIGURACAO_AUSENTE',
      mensagem:
        json?.mensagem ||
        'Banco de Materiais aguardando configuração de Supabase e Google Drive no servidor.',
      itens: [],
    };
  }

  if (!resp.ok || json?.erro) {
    throw new Error(json?.mensagem || `Falha ao consultar materiais (HTTP ${resp.status}).`);
  }

  return {
    configurado: true,
    itens: (json?.itens ?? []).map(normalizarItemBanco).filter(Boolean),
  };
}

/**
 * Envia um único item (PDF ou Link externo) da tabela em lote para o Drive + Supabase.
 */
export async function enviarMaterialBanco(linha) {
  let bodyPayload;

  if (linha.tipo === 'link' || linha.url) {
    const validUrl = validarUrlMaterial(linha.url);
    if (!validUrl.ok) {
      throw new Error(validUrl.motivo);
    }
    bodyPayload = {
      curso_slug: linha.curso_slug || 'ecomp',
      disciplina_codigo: linha.disciplina_codigo || null,
      periodo_letivo: linha.periodo_letivo || null,
      semestre_grade: linha.semestre_grade ?? null,
      unidade: linha.unidade || null,
      categoria: linha.categoria || null,
      titulo: linha.titulo || validUrl.url,
      urlLink: validUrl.url,
    };
  } else {
    const valid = validarArquivoMaterial(linha.arquivo);
    if (!valid.ok) {
      throw new Error(valid.motivo);
    }
    const conteudoBase64 = await lerArquivoBase64(linha.arquivo);
    bodyPayload = {
      curso_slug: linha.curso_slug || 'ecomp',
      disciplina_codigo: linha.disciplina_codigo || null,
      periodo_letivo: linha.periodo_letivo || null,
      semestre_grade: linha.semestre_grade ?? null,
      unidade: linha.unidade || null,
      categoria: linha.categoria || null,
      titulo: linha.titulo || linha.arquivo.name,
      nomeArquivo: linha.arquivo.name,
      mimeType: linha.arquivo.type || 'application/pdf',
      conteudoBase64,
    };
  }

  const resp = await fetch(API_BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyPayload),
  });

  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || json?.erro) {
    const err = new Error(json?.mensagem || `Erro ao enviar arquivo (HTTP ${resp.status}).`);
    err.codigo = json?.codigo;
    throw err;
  }

  return normalizarItemBanco(json.item);
}

export async function categorizarMaterialBanco(id, dados) {
  const resp = await fetch(`${API_BASE}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || json?.erro) {
    throw new Error(json?.mensagem || `Erro ao categorizar material (HTTP ${resp.status}).`);
  }
  return normalizarItemBanco(json.item);
}

export async function reportarMaterialBanco(id, motivo = '') {
  const resp = await fetch(`${API_BASE}/${encodeURIComponent(id)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ motivo }),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || json?.erro) {
    throw new Error(json?.mensagem || `Erro ao reportar material (HTTP ${resp.status}).`);
  }
  return normalizarItemBanco(json.item);
}
