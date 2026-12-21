/**
 * Regras puras do Banco de Materiais (Drive + PostgreSQL/Supabase):
 * - Flag EXIBIR_PROFESSOR = false (oculta professor da UI e projeção pública)
 * - Categorias, unidades, validação de período letivo (AAAA.S)
 * - Validação de extensões permitidas/bloqueadas e sanitização de nomes
 * - Cálculo automático de status_categorizacao e caminho de pastas no Drive
 * - Operações puras da tabela de envio em lote
 */

export const EXIBIR_PROFESSOR = false;

export const PASTA_RAIZ_DRIVE = 'UEFS-Tools-Materiais';
export const MAX_TAMANHO_ARQUIVO_MB_PADRAO = 20;

export const CATEGORIAS_MATERIAIS = [
  { id: 'provas', nome: 'Provas' },
  { id: 'listas', nome: 'Listas' },
  { id: 'slides', nome: 'Slides' },
  { id: 'codigo', nome: 'Código' },
  { id: 'gabaritos', nome: 'Gabaritos' },
  { id: 'resumos', nome: 'Resumos' },
  { id: 'livros', nome: 'Livros' },
  { id: 'problemas', nome: 'Problemas' },
  { id: 'outros', nome: 'Outros' },
];

export const IDS_CATEGORIAS_VALIDAS = new Set(CATEGORIAS_MATERIAIS.map((c) => c.id));
export const ROTULOS_CATEGORIAS = Object.fromEntries(CATEGORIAS_MATERIAIS.map((c) => [c.id, c.nome]));

export const UNIDADES_MATERIAIS = [
  { id: '1', nome: 'Unidade 1', pasta: 'unidade-1' },
  { id: '2', nome: 'Unidade 2', pasta: 'unidade-2' },
  { id: '3', nome: 'Unidade 3', pasta: 'unidade-3' },
  { id: 'geral', nome: 'Geral', pasta: 'geral' },
];

export const IDS_UNIDADES_VALIDAS = new Set(UNIDADES_MATERIAIS.map((u) => u.id));
const PASTA_POR_UNIDADE = Object.fromEntries(UNIDADES_MATERIAIS.map((u) => [u.id, u.pasta]));

export const EXTENSOES_BLOQUEADAS = new Set([
  'exe',
  'msi',
  'bat',
  'cmd',
  'ps1',
  'sh',
  'scr',
  'com',
  'pif',
  'vbs',
  'vbe',
  'wsf',
  'wsh',
  'dll',
  'sys',
  'cpl',
  'jar',
]);

export const EXTENSOES_PERMITIDAS = new Set(['pdf']);

export function validarUrlMaterial(url) {
  const limpo = String(url ?? '').trim();
  if (!limpo) return { ok: false, motivo: 'Informe um link válido (https://...).' };
  let parsed;
  try {
    parsed = new URL(limpo);
  } catch {
    return { ok: false, motivo: 'Link inválido. Use uma URL completa (ex.: https://...).' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, motivo: 'Apenas links http:// ou https:// são permitidos.' };
  }
  return { ok: true, url: parsed.toString() };
}

const REGEX_PERIODO_LETIVO = /^20\d{2}\.[12]$/;

export function validarPeriodoLetivo(valor) {
  const limpo = String(valor ?? '').trim();
  if (!limpo) return { ok: false, valor: '', motivo: 'Informe o período letivo (ex.: 2025.2).' };
  if (!REGEX_PERIODO_LETIVO.test(limpo)) {
    return {
      ok: false,
      valor: limpo,
      motivo: 'Período letivo inválido. Use o formato AAAA.1 ou AAAA.2 (ex.: 2025.2).',
    };
  }
  return { ok: true, valor: limpo };
}

export function extrairExtensao(nomeArquivo) {
  const nome = String(nomeArquivo ?? '').trim();
  const idx = nome.lastIndexOf('.');
  if (idx <= 0 || idx === nome.length - 1) return '';
  return nome.slice(idx + 1).toLowerCase();
}

export function sanitizarNomeArquivo(nomeArquivo, { sufixoUnico = '' } = {}) {
  const bruto = String(nomeArquivo ?? '').trim();
  if (!bruto) return sufixoUnico ? `arquivo-${sufixoUnico}` : 'arquivo';

  const ext = extrairExtensao(bruto);
  const baseBruta = ext ? bruto.slice(0, -(ext.length + 1)) : bruto;

  const baseLimpa = baseBruta
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 120);

  const baseFinal = baseLimpa || 'arquivo';
  const sufixoLimpo = String(sufixoUnico ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');

  const nomeComSufixo = sufixoLimpo ? `${baseFinal}-${sufixoLimpo}` : baseFinal;
  return ext ? `${nomeComSufixo}.${ext}` : nomeComSufixo;
}

export function validarArquivoMaterial(
  arquivo,
  { maxTamanhoMb = MAX_TAMANHO_ARQUIVO_MB_PADRAO } = {}
) {
  if (!arquivo) return { ok: false, motivo: 'Selecione ao menos um arquivo para enviar.' };
  const nome = String(arquivo.name ?? arquivo.nome ?? '').trim();
  const tamanhoBytes = Number(arquivo.size ?? arquivo.tamanhoBytes ?? 0);
  const ext = extrairExtensao(nome);

  if (!nome || !ext) {
    return { ok: false, motivo: 'O arquivo precisa ter um nome e uma extensão válida.' };
  }
  if (EXTENSOES_BLOQUEADAS.has(ext)) {
    return {
      ok: false,
      motivo: `Extensão .${ext} bloqueada por segurança (executáveis e scripts de sistema não são permitidos).`,
    };
  }
  if (!EXTENSOES_PERMITIDAS.has(ext)) {
    return {
      ok: false,
      motivo: `Formato .${ext} não permitido. Envie apenas arquivos PDF ou adicione um link externo.`,
    };
  }
  const maxBytes = maxTamanhoMb * 1024 * 1024;
  if (!Number.isFinite(tamanhoBytes) || tamanhoBytes <= 0) {
    return { ok: false, motivo: 'Arquivo vazio ou tamanho inválido.' };
  }
  if (tamanhoBytes > maxBytes) {
    return {
      ok: false,
      motivo: `O arquivo "${nome}" excede o limite de ${maxTamanhoMb} MB.`,
    };
  }
  return { ok: true, extensao: ext };
}

export function normalizarCodigoDisciplina(codigo) {
  const limpo = String(codigo ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  return limpo || null;
}

export function calcularStatusCategorizacao({
  disciplina_codigo,
  periodo_letivo,
  categoria,
  unidade,
}) {
  const cat = String(categoria ?? '').trim();
  if (cat === 'livros') return 'categorizado';

  const discOk = Boolean(normalizarCodigoDisciplina(disciplina_codigo));
  const perOk = validarPeriodoLetivo(periodo_letivo).ok;
  const catOk = IDS_CATEGORIAS_VALIDAS.has(cat);
  const uniOk = IDS_UNIDADES_VALIDAS.has(String(unidade ?? '').trim());
  return discOk && perOk && catOk && uniOk ? 'categorizado' : 'sem_categoria';
}

/**
 * Monta a hierarquia padronizada de pastas e arquivo no Google Drive:
 * - Livros: UEFS-Tools-Materiais/<curso_slug>/[<disciplina>/]livros/<arquivo>
 * - Sem categoria: UEFS-Tools-Materiais/<curso_slug>/_sem-categoria/<arquivo>
 * - Demais: UEFS-Tools-Materiais/<curso_slug>/<disciplina>/<periodo>/<unidade>/<categoria>/<arquivo>
 */
export function montarCaminhoDrive(material, { sufixoUnico = '' } = {}) {
  const cursoSlug =
    String(material?.curso_slug ?? 'ecomp')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-') || 'ecomp';

  const nomeArquivo = sanitizarNomeArquivo(
    material?.nomeArquivo ?? material?.titulo ?? 'arquivo.pdf',
    { sufixoUnico }
  );

  const status = calcularStatusCategorizacao(material ?? {});
  if (status === 'sem_categoria') {
    const pastas = [PASTA_RAIZ_DRIVE, cursoSlug, '_sem-categoria'];
    return {
      status_categorizacao: status,
      pastas,
      nomeArquivo,
      caminhoCompleto: [...pastas, nomeArquivo].join('/'),
    };
  }

  const disc = normalizarCodigoDisciplina(material.disciplina_codigo);
  const categoria = IDS_CATEGORIAS_VALIDAS.has(String(material.categoria).trim())
    ? String(material.categoria).trim()
    : 'outros';

  if (categoria === 'livros') {
    const pastas = disc
      ? [PASTA_RAIZ_DRIVE, cursoSlug, disc, 'livros']
      : [PASTA_RAIZ_DRIVE, cursoSlug, 'livros'];
    return {
      status_categorizacao: status,
      pastas,
      nomeArquivo,
      caminhoCompleto: [...pastas, nomeArquivo].join('/'),
    };
  }

  const periodo = validarPeriodoLetivo(material.periodo_letivo).ok
    ? String(material.periodo_letivo).trim()
    : '_sem-periodo';
  const unidadePasta = PASTA_POR_UNIDADE[String(material.unidade).trim()] ?? 'geral';

  const pastas = [PASTA_RAIZ_DRIVE, cursoSlug, disc ?? '_sem-disciplina', periodo, unidadePasta, categoria];
  return {
    status_categorizacao: status,
    pastas,
    nomeArquivo,
    caminhoCompleto: [...pastas, nomeArquivo].join('/'),
  };
}

/**
 * Projeta um registro do banco para exposição pública na UI/API,
 * garantindo que `professor` fique oculto quando EXIBIR_PROFESSOR = false.
 */
export function projetarMaterialPublico(item, { exibirProfessor = EXIBIR_PROFESSOR } = {}) {
  if (!item || typeof item !== 'object') return null;
  const copia = { ...item };
  if (!exibirProfessor) {
    delete copia.professor;
  }
  return copia;
}

/* ------------------ Tabela de envio em lote (funções puras) ------------------ */

export function criarTituloPadraoArquivo(nomeArquivo) {
  const nome = String(nomeArquivo ?? '').trim();
  const ext = extrairExtensao(nome);
  const semExt = ext ? nome.slice(0, -(ext.length + 1)) : nome;
  return semExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Material sem título';
}

export function criarLinhaLote(entrada, padroes = {}, idLinha = '') {
  const ehLink = entrada?.tipo === 'link' || Boolean(entrada?.url);
  return {
    id: idLinha || `linha-${Math.random().toString(36).slice(2, 8)}`,
    marcada: true,
    tipo: ehLink ? 'link' : 'arquivo',
    arquivo: ehLink ? null : entrada,
    url: ehLink ? String(entrada.url ?? '').trim() : '',
    titulo: ehLink
      ? String(entrada.titulo ?? entrada.url ?? 'Link de material').trim()
      : criarTituloPadraoArquivo(entrada?.name ?? entrada?.nome),
    curso_slug: padroes.curso_slug ?? 'ecomp',
    disciplina_codigo: padroes.disciplina_codigo ?? '',
    periodo_letivo: padroes.periodo_letivo ?? '',
    unidade: padroes.unidade ?? '',
    categoria: padroes.categoria ?? '',
    statusEnvio: 'pendente',
    erro: '',
    resultado: null,
  };
}

/**
 * Aplica campos da barra de lote a todas as linhas ou apenas às linhas marcadas,
 * atualizando apenas os campos informados (não vazios) para preservar exceções individuais.
 */
export function aplicarEmLote(linhas, valores, { apenasMarcadas = false } = {}) {
  const campos = ['curso_slug', 'disciplina_codigo', 'periodo_letivo', 'unidade', 'categoria'];
  return linhas.map((linha) => {
    if (apenasMarcadas && !linha.marcada) return linha;
    const atualizada = { ...linha };
    for (const campo of campos) {
      const val = valores?.[campo];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        atualizada[campo] = campo === 'disciplina_codigo'
          ? normalizarCodigoDisciplina(val) ?? ''
          : String(val).trim();
      }
    }
    return atualizada;
  });
}
