/**
 * Persistência das escolhas, semestre ativo e disciplinas de outro curso no localStorage.
 * Mantém a chave legada para 2026.2 (preservando grades existentes e avaliação)
 * e isola semestres seguintes (ex.: 2027.1) em chaves próprias.
 */
const CHAVE_LEGADA_SELECOES = 'hub-apps:grade-semestral:v1';
const CHAVE_LEGADA_EXTERNAS = 'ecomp-tools:grade:externas:v1';
const CHAVE_SEMESTRE = 'ecomp-tools:grade:semestre:v1';
const VERSAO = 1;

function chavesDoSemestre(semestreId = '2026.2') {
  const id = String(semestreId || '2026.2').trim();
  if (!id || id === '2026.2') {
    return {
      selecoes: CHAVE_LEGADA_SELECOES,
      externas: CHAVE_LEGADA_EXTERNAS,
    };
  }
  return {
    selecoes: `hub-apps:grade-semestral:${id}:v1`,
    externas: `ecomp-tools:grade:externas:${id}:v1`,
  };
}

function lerJson(chave) {
  try {
    const texto = localStorage.getItem(chave);
    if (!texto) return null;
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

export function carregarSemestreAtivo() {
  try {
    const v = localStorage.getItem(CHAVE_SEMESTRE);
    return v ? v.trim() : null;
  } catch {
    return null;
  }
}

export function salvarSemestreAtivo(semestreId) {
  try {
    if (!semestreId) {
      localStorage.removeItem(CHAVE_SEMESTRE);
      return true;
    }
    localStorage.setItem(CHAVE_SEMESTRE, String(semestreId).trim());
    return true;
  } catch {
    return false;
  }
}

export function carregarSelecoes(semestreId = '2026.2') {
  const dados = lerJson(chavesDoSemestre(semestreId).selecoes);
  if (!dados || !Array.isArray(dados.selecoes)) return [];
  return dados.selecoes.filter(
    (s) => s && typeof s.codigo === 'string' && typeof s.numero === 'string'
  );
}

export function salvarSelecoes(selecoes, semestreId = '2026.2') {
  try {
    localStorage.setItem(
      chavesDoSemestre(semestreId).selecoes,
      JSON.stringify({ versao: VERSAO, atualizadoEm: new Date().toISOString(), selecoes })
    );
    return true;
  } catch {
    return false;
  }
}

export function contarSelecoesSalvas(semestreId = '2026.2', cursoId = 'ecomp') {
  if (cursoId && cursoId !== 'ecomp') return 0;
  return carregarSelecoes(semestreId).length;
}

export function carregarDisciplinasExternas(semestreId = '2026.2') {
  const dados = lerJson(chavesDoSemestre(semestreId).externas);
  if (!dados || !Array.isArray(dados.disciplinas)) return [];
  return dados.disciplinas.filter(
    (d) => d && typeof d.codigo === 'string' && typeof d.nome === 'string'
  );
}

export function salvarDisciplinasExternas(disciplinas, semestreId = '2026.2') {
  try {
    localStorage.setItem(
      chavesDoSemestre(semestreId).externas,
      JSON.stringify({ versao: VERSAO, atualizadoEm: new Date().toISOString(), disciplinas })
    );
    return true;
  } catch {
    return false;
  }
}
