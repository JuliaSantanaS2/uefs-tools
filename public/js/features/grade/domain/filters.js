import { normalizarTexto } from '../../../shared/dom.js';

export function criarFiltrosPadrao() {
  return { busca: '', turnos: [], semestre: '', tipo: '' };
}

export function haFiltrosAtivos(f) {
  return Boolean(f.busca.trim() || f.turnos.length || f.semestre || f.tipo);
}

/** Filtros de nível de disciplina: busca, semestre (categoria curta) e tipo. */
export function disciplinaPassa(disciplina, f) {
  if (f.semestre && disciplina.categoria !== f.semestre) return false;
  if (f.tipo && disciplina.tipo !== f.tipo) return false;
  const termo = normalizarTexto(f.busca);
  if (termo && !termo.split(/\s+/).every((p) => disciplina.textoBusca.includes(p))) return false;
  return true;
}

/** Filtro de nível de turma: turno (a turma passa se tiver aula em algum turno marcado). */
export function turmaPassa(turma, f) {
  if (!f.turnos.length) return true;
  return turma.turnos.some((t) => f.turnos.includes(t));
}

/**
 * Retorna [{ disciplina, turmas, gradInfo }] contendo apenas turmas que passam nos filtros.
 * Quando `syncGraduacao` está ativo e a busca está vazia, oculta disciplinas já concluídas,
 * cursando ou de categorias optativas completas (exceto se já estiverem na grade atual).
 * Quando há termo de busca, permite encontrá-las com a tag correspondente.
 */
export function aplicarFiltros(disciplinas, f, { syncGraduacao = null, codigosSelecionados = null } = {}) {
  const temBusca = Boolean(f.busca.trim());
  const resultado = [];

  for (const disciplina of disciplinas) {
    if (!disciplinaPassa(disciplina, f)) continue;

    const gradInfo = syncGraduacao ? syncGraduacao.avaliarDisciplina(disciplina) : null;
    if (
      gradInfo?.ocultaPorPadrao &&
      !temBusca &&
      !codigosSelecionados?.has(disciplina.codigo)
    ) {
      continue;
    }

    const turmas = disciplina.turmas.filter((t) => turmaPassa(t, f));
    if (turmas.length) resultado.push({ disciplina, turmas, gradInfo });
  }
  return resultado;
}

/** Conta quantas disciplinas são ocultadas por padrão pela sincronização com a Graduação. */
export function contarOcultasPelaGraduacao(disciplinas, syncGraduacao, codigosSelecionados = null) {
  if (!syncGraduacao?.temDados) return 0;
  let qtd = 0;
  for (const d of disciplinas) {
    if (codigosSelecionados?.has(d.codigo)) continue;
    if (syncGraduacao.avaliarDisciplina(d).ocultaPorPadrao) qtd++;
  }
  return qtd;
}

/** Opções de semestre/categoria presentes nos dados, já ordenadas (1º…9º, depois optativas). */
export function opcoesDeSemestre(disciplinas) {
  const mapa = new Map();
  for (const d of disciplinas) {
    const atual = mapa.get(d.categoria) ?? { valor: d.categoria, ordem: d.categoriaOrdem, qtd: 0 };
    atual.qtd++;
    mapa.set(d.categoria, atual);
  }
  return [...mapa.values()].sort((a, b) => a.ordem - b.ordem);
}

export function contarPorTipo(disciplinas) {
  const contagem = {};
  for (const d of disciplinas) contagem[d.tipo] = (contagem[d.tipo] ?? 0) + 1;
  return contagem;
}
