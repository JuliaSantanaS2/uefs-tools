const CHAVE_LEGADA = 'ecomp-tools:graduacao:v1';
const CHAVE_ABA_LEGADA = 'ecomp-tools:graduacao:aba';
const VERSAO = 3;

function normalizarCursoId(cursoId) {
  const id = String(cursoId || 'ecomp').trim().toLowerCase();
  return id || 'ecomp';
}

function chavePlano(cursoId = 'ecomp') {
  const cid = normalizarCursoId(cursoId);
  return cid === 'ecomp' ? CHAVE_LEGADA : `uefs-tools:graduacao:${cid}:v1`;
}

function chaveAba(cursoId = 'ecomp') {
  const cid = normalizarCursoId(cursoId);
  return cid === 'ecomp' ? CHAVE_ABA_LEGADA : `uefs-tools:graduacao:${cid}:aba`;
}

export function lerAbaGraduacao(cursoId = 'ecomp') {
  try {
    return localStorage.getItem(chaveAba(cursoId)) === 'colunas' ? 'colunas' : 'arvore';
  } catch {
    return 'arvore';
  }
}

export function salvarAbaGraduacao(aba, cursoId = 'ecomp') {
  try {
    localStorage.setItem(chaveAba(cursoId), aba === 'colunas' ? 'colunas' : 'arvore');
    return true;
  } catch {
    return false;
  }
}

export function carregarPlanoSalvo(cursoId = 'ecomp') {
  try {
    const texto = localStorage.getItem(chavePlano(cursoId));
    if (!texto) return null;
    const dados = JSON.parse(texto);
    if (!dados || typeof dados !== 'object') return null;
    return dados;
  } catch {
    return null;
  }
}

export function salvarPlano(estado, cursoId = 'ecomp') {
  try {
    localStorage.setItem(
      chavePlano(cursoId),
      JSON.stringify({
        versao: VERSAO,
        atualizadoEm: new Date().toISOString(),
        alocacoes: estado.alocacoes,
        status: estado.status,
        personalizacoes: estado.personalizacoes,
        semestres: estado.semestres,
        numSemestres: estado.semestres.length,
        extras: estado.extras ?? [],
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function contarDisciplinasConcluidasSalvas(cursoId = 'ecomp') {
  const salvo = carregarPlanoSalvo(cursoId);
  if (!salvo?.status) return 0;
  return Object.values(salvo.status).filter((s) => s === 'concluida').length;
}
