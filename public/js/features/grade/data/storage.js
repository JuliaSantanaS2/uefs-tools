/**
 * Persistência das escolhas e das disciplinas de outro curso do usuário no localStorage.
 * - Seleções: { versao, atualizadoEm, selecoes: [{ codigo, numero }] }
 * - Externas: { versao, atualizadoEm, disciplinas: [{ codigo, nome, cursoOrigem, cargaHoraria, turmaNumero, professor, horarios }] }
 */
const CHAVE = 'hub-apps:grade-semestral:v1';
const CHAVE_EXTERNAS = 'ecomp-tools:grade:externas:v1';
const VERSAO = 1;

function lerJson(chave) {
  try {
    const texto = localStorage.getItem(chave);
    if (!texto) return null;
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

export function carregarSelecoes() {
  const dados = lerJson(CHAVE);
  if (!dados || !Array.isArray(dados.selecoes)) return [];
  return dados.selecoes.filter(
    (s) => s && typeof s.codigo === 'string' && typeof s.numero === 'string'
  );
}

export function salvarSelecoes(selecoes) {
  try {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({ versao: VERSAO, atualizadoEm: new Date().toISOString(), selecoes })
    );
    return true;
  } catch {
    return false;
  }
}

export function contarSelecoesSalvas() {
  return carregarSelecoes().length;
}

export function carregarDisciplinasExternas() {
  const dados = lerJson(CHAVE_EXTERNAS);
  if (!dados || !Array.isArray(dados.disciplinas)) return [];
  return dados.disciplinas.filter(
    (d) => d && typeof d.codigo === 'string' && typeof d.nome === 'string'
  );
}

export function salvarDisciplinasExternas(disciplinas) {
  try {
    localStorage.setItem(
      CHAVE_EXTERNAS,
      JSON.stringify({ versao: VERSAO, atualizadoEm: new Date().toISOString(), disciplinas })
    );
    return true;
  } catch {
    return false;
  }
}
