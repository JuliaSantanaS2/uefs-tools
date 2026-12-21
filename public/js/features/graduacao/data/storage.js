const CHAVE = 'ecomp-tools:graduacao:v1';
const VERSAO = 3;

export function carregarPlanoSalvo() {
  try {
    const texto = localStorage.getItem(CHAVE);
    if (!texto) return null;
    const dados = JSON.parse(texto);
    if (!dados || typeof dados !== 'object') return null;
    return dados;
  } catch {
    return null;
  }
}

export function salvarPlano(estado) {
  try {
    localStorage.setItem(
      CHAVE,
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
  if (cursoId && cursoId !== 'ecomp') return 0;
  const salvo = carregarPlanoSalvo();
  if (!salvo?.status) return 0;
  return Object.values(salvo.status).filter((s) => s === 'concluida').length;
}
