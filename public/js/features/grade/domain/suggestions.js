import { AGENDA_FIM, AGENDA_INICIO, DIAS, paraHHMM } from './time.js';
import { conflitosDaCandidata } from './conflicts.js';

const TIPOS_OPTATIVAS = new Set([
  'optativa_profissionalizante',
  'optativa_humanistica',
  'optativa_complementar',
]);

/**
 * Grupos de filtro exibidos dentro do modal de sugestões.
 * Cada item define um predicado sobre a disciplina.
 */
export const FILTROS_SUGESTAO = [
  { id: 'todos', nome: 'Todas', testar: () => true },
  {
    id: 'obrigatorias',
    nome: 'Obrigatórias',
    testar: (d) => d.semestre !== null || d.tipo === 'disciplina_obrigatoria' || d.tipo === 'modulo_obrigatorio',
  },
  {
    id: 'optativas',
    nome: 'Optativas',
    testar: (d) => TIPOS_OPTATIVAS.has(d.tipo),
  },
  {
    id: 'optativa_profissionalizante',
    nome: 'Profissionalizante',
    testar: (d) => d.tipo === 'optativa_profissionalizante',
  },
  {
    id: 'optativa_humanistica',
    nome: 'Humanística',
    testar: (d) => d.tipo === 'optativa_humanistica',
  },
  {
    id: 'optativa_complementar',
    nome: 'Complementar',
    testar: (d) => d.tipo === 'optativa_complementar',
  },
  {
    id: 'modulo_integrador',
    nome: 'Módulo Integrador (MI)',
    testar: (d) => d.tipo === 'modulo_integrador',
  },
];

export function criarFiltrosSugestaoPadrao() {
  return {
    tipo: 'todos',
    cargaHoraria: '',
    dia: '',
    turno: '',
  };
}

export function haFiltrosSugestaoAtivos(f) {
  return Boolean((f.tipo && f.tipo !== 'todos') || f.cargaHoraria || f.dia || f.turno);
}

/**
 * Retorna as cargas horárias distintas presentes nas sugestões (ex.: [30, 45, 60, 90]).
 */
export function opcoesCargaHorariaSugestao(sugestoes) {
  const set = new Set();
  for (const item of sugestoes) {
    if (item.disciplina.cargaHoraria) set.add(item.disciplina.cargaHoraria);
    for (const t of item.turmas) {
      if (t.cargaHoraria) set.add(t.cargaHoraria);
    }
  }
  return [...set].sort((a, b) => a - b);
}

/**
 * Filtra sugestões por carga horária, dia da semana e período (manhã, tarde, noite).
 * Quando dia e período são combinados (ex.: Terça + Tarde), exige que a turma tenha
 * aula nesse mesmo dia E período (não apenas em dias/períodos separados).
 */
export function filtrarSugestoesPorHorarioECh(sugestoes, { cargaHoraria = '', dia = '', turno = '' } = {}) {
  const chAlvo = cargaHoraria ? Number(cargaHoraria) : null;
  if (!chAlvo && !dia && !turno) return sugestoes;

  const resultado = [];
  for (const item of sugestoes) {
    const turmasFiltradas = item.turmas.filter((t) => {
      if (chAlvo) {
        const ch = t.cargaHoraria ?? item.disciplina.cargaHoraria;
        if (ch !== chAlvo) return false;
      }
      if (dia || turno) {
        const bateHorario = t.horarios.some(
          (h) => (!dia || h.dia === dia) && (!turno || h.turno === turno)
        );
        if (!bateHorario) return false;
      }
      return true;
    });

    if (turmasFiltradas.length) {
      resultado.push({ ...item, turmas: turmasFiltradas });
    }
  }

  return resultado;
}

export function filtrarSugestoesPorTipo(sugestoes, filtroId = 'todos') {
  const regra = FILTROS_SUGESTAO.find((f) => f.id === filtroId);
  if (!regra || regra.id === 'todos') return sugestoes;
  return sugestoes.filter((item) => regra.testar(item.disciplina));
}

export function aplicarFiltrosSugestao(sugestoes, filtros) {
  const porHorario = filtrarSugestoesPorHorarioECh(sugestoes, filtros);
  return filtrarSugestoesPorTipo(porHorario, filtros?.tipo ?? 'todos');
}

export function contarSugestoesPorFiltro(sugestoes) {
  return Object.fromEntries(
    FILTROS_SUGESTAO.map((f) => [f.id, sugestoes.filter((item) => f.testar(item.disciplina)).length])
  );
}

/**
 * Janelas livres de cada dia dentro da agenda (07:30–23:00), considerando a grade atual.
 * Retorna [{ dia, nome, janelas: [{ inicio, fim, minutos }] }]
 */
export function calcularHorariosLivres(selecionadas) {
  return DIAS.map(({ sigla, nome }) => {
    const ocupados = selecionadas
      .flatMap((t) => t.horarios)
      .filter((h) => h.dia === sigla)
      .map((h) => [Math.max(h.inicioMin, AGENDA_INICIO), Math.min(h.fimMin, AGENDA_FIM)])
      .filter(([i, f]) => f > i)
      .sort((x, y) => x[0] - y[0]);

    const janelas = [];
    let cursor = AGENDA_INICIO;
    for (const [i, f] of ocupados) {
      if (i > cursor) janelas.push(criarJanela(cursor, i));
      cursor = Math.max(cursor, f);
    }
    if (cursor < AGENDA_FIM) janelas.push(criarJanela(cursor, AGENDA_FIM));

    return { dia: sigla, nome, janelas };
  });
}

function criarJanela(inicio, fim) {
  return { inicio: paraHHMM(inicio), fim: paraHHMM(fim), minutos: fim - inicio };
}

/**
 * Sugere turmas que cabem inteiramente nos horários vagos (zero conflito).
 * Considera sempre todas as disciplinas disponíveis (independente dos filtros da lista lateral),
 * ignorando disciplinas já selecionadas na grade, turmas sem horário definido e — quando a
 * sincronização com a Graduação está ativa — disciplinas já concluídas, em curso ou de
 * categorias optativas já completas.
 */
export function sugerirDisciplinas(disciplinas, selecionadas, { syncGraduacao = null } = {}) {
  const codigosNaGrade = new Set(selecionadas.map((t) => t.disciplina.codigo));
  const sugestoes = [];

  for (const disciplina of disciplinas) {
    if (codigosNaGrade.has(disciplina.codigo)) continue;

    const gradInfo = syncGraduacao ? syncGraduacao.avaliarDisciplina(disciplina) : null;
    if (gradInfo?.ocultaPorPadrao) continue;

    const turmas = disciplina.turmas.filter(
      (t) => !t.semHorario && conflitosDaCandidata(t, selecionadas).length === 0
    );
    if (turmas.length) sugestoes.push({ disciplina, turmas, gradInfo });
  }

  return sugestoes.sort(
    (a, b) =>
      (a.gradInfo?.faltaPrerequisito ? 1 : 0) - (b.gradInfo?.faltaPrerequisito ? 1 : 0) ||
      a.disciplina.categoriaOrdem - b.disciplina.categoriaOrdem ||
      a.disciplina.nome.localeCompare(b.disciplina.nome, 'pt-BR')
  );
}
