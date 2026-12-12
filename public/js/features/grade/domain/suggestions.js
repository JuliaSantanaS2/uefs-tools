import { AGENDA_FIM, AGENDA_INICIO, DIAS, paraHHMM } from './time.js';
import { conflitosDaCandidata } from './conflicts.js';

const TIPOS_OPTATIVAS = new Set([
  'optativa_profissionalizante',
  'optativa_humanistica',
  'optativa_complementar',
]);

export const DIAS_DISPONIBILIDADE = DIAS.filter((d) => d.sigla !== 'DOM');
export const PASSO_DISPONIBILIDADE = 30;
export const DURACAO_MINIMA_JANELA = 60;

export const PERIODOS_DISPONIBILIDADE = [
  { id: 'manha', nome: 'Manhã', inicioMin: 7 * 60 + 30, fimMin: 12 * 60 + 30 },
  { id: 'tarde', nome: 'Tarde', inicioMin: 13 * 60 + 30, fimMin: 18 * 60 + 30 },
  { id: 'noite', nome: 'Noite', inicioMin: 18 * 60 + 30, fimMin: 23 * 60 },
];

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

export function criarDisponibilidadePadrao() {
  return Object.fromEntries(
    DIAS_DISPONIBILIDADE.map((d) => [d.sigla, { ativo: true, faixas: null }])
  );
}

export function criarFiltrosSugestaoPadrao() {
  return {
    tipo: 'todos',
    cargaHoraria: '',
    disponibilidade: criarDisponibilidadePadrao(),
  };
}

export function haDisponibilidadePersonalizada(disponibilidade) {
  if (!disponibilidade) return false;
  return DIAS_DISPONIBILIDADE.some((d) => {
    const pref = disponibilidade[d.sigla];
    return pref && (!pref.ativo || pref.faixas !== null);
  });
}

export function haFiltrosSugestaoAtivos(f) {
  if (!f) return false;
  return Boolean(
    (f.tipo && f.tipo !== 'todos') ||
      f.cargaHoraria ||
      haDisponibilidadePersonalizada(f.disponibilidade)
  );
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
 * Gera opções de horário em passos de 30 min dentro de [inicioMin, fimMin].
 */
export function gerarPassosHorario(inicioMin, fimMin, passo = PASSO_DISPONIBILIDADE) {
  const lista = [];
  for (let m = inicioMin; m <= fimMin; m += passo) {
    lista.push(m);
  }
  if (lista.length && lista[lista.length - 1] !== fimMin && fimMin > inicioMin) {
    lista.push(fimMin);
  }
  return lista;
}

/**
 * Interseca as janelas reais livres de um dia com as faixas desejadas pelo estudante,
 * preservando os limites (baseInicioMin/baseFimMin) da janela real que contém cada trecho.
 */
export function intersecarIntervalos(reais, faixas) {
  if (!faixas) {
    return reais
      .filter((r) => r.minutos >= DURACAO_MINIMA_JANELA)
      .map((r) => ({
        ...r,
        baseInicioMin: r.inicioMin,
        baseFimMin: r.fimMin,
      }));
  }

  const ordenadas = [...faixas]
    .filter((f) => f.fimMin > f.inicioMin)
    .sort((a, b) => a.inicioMin - b.inicioMin);

  const resultado = [];
  for (const r of reais) {
    if (r.minutos < DURACAO_MINIMA_JANELA) continue;
    for (const f of ordenadas) {
      const inicioMin = Math.max(r.inicioMin, f.inicioMin);
      const fimMin = Math.min(r.fimMin, f.fimMin);
      if (fimMin - inicioMin >= DURACAO_MINIMA_JANELA) {
        resultado.push({
          ...criarJanela(inicioMin, fimMin),
          baseInicioMin: r.inicioMin,
          baseFimMin: r.fimMin,
        });
      }
    }
  }
  return resultado;
}

/**
 * Calcula a disponibilidade efetiva (Seg–Sáb) combinando a grade atual com as
 * restrições manuais escolhidas pelo usuário no painel de horários livres.
 */
export function calcularDisponibilidadeEfetiva(selecionadas, disponibilidade) {
  const base = calcularHorariosLivres(selecionadas);
  const porDia = new Map(base.map((d) => [d.dia, d]));

  return DIAS_DISPONIBILIDADE.map(({ sigla, nome, curto }) => {
    const info = porDia.get(sigla);
    const reais = (info?.janelas ?? []).filter((j) => j.minutos >= DURACAO_MINIMA_JANELA);
    const pref = disponibilidade?.[sigla] ?? { ativo: true, faixas: null };
    const efetivas = pref.ativo ? intersecarIntervalos(reais, pref.faixas) : [];

    return {
      dia: sigla,
      nome,
      curto,
      ativo: pref.ativo,
      personalizado: !pref.ativo || pref.faixas !== null,
      reais,
      efetivas,
    };
  });
}

/**
 * Retorna quais períodos (manhã, tarde, noite) possuem ao menos 1h efetivamente livre
 * entre os dias ativos.
 */
export function detectarPeriodosAtivos(disponibilidadeEfetiva) {
  const ativos = new Set();
  for (const dia of disponibilidadeEfetiva) {
    if (!dia.ativo) continue;
    for (const p of PERIODOS_DISPONIBILIDADE) {
      const cobre = dia.efetivas.some(
        (j) => Math.min(j.fimMin, p.fimMin) - Math.max(j.inicioMin, p.inicioMin) >= DURACAO_MINIMA_JANELA
      );
      if (cobre) ativos.add(p.id);
    }
  }
  return ativos;
}

/**
 * Constrói as faixas correspondentes a um conjunto de períodos selecionados (manhã/tarde/noite),
 * unindo períodos adjacentes para evitar divisões desnecessárias.
 */
export function faixasParaPeriodos(idsPeriodos) {
  const set = new Set(idsPeriodos);
  const manha = set.has('manha');
  const tarde = set.has('tarde');
  const noite = set.has('noite');

  if ((manha && tarde && noite) || (!manha && !tarde && !noite)) return null;
  if (manha && tarde) return [{ inicioMin: 7 * 60 + 30, fimMin: 18 * 60 + 30 }];
  if (tarde && noite) return [{ inicioMin: 13 * 60 + 30, fimMin: 23 * 60 }];
  if (manha && noite) {
    return [
      { inicioMin: 7 * 60 + 30, fimMin: 12 * 60 + 30 },
      { inicioMin: 18 * 60 + 30, fimMin: 23 * 60 },
    ];
  }
  const unico = PERIODOS_DISPONIBILIDADE.find((p) => set.has(p.id));
  return unico ? [{ inicioMin: unico.inicioMin, fimMin: unico.fimMin }] : null;
}

/**
 * Verifica se TODOS os encontros de uma turma cabem dentro da disponibilidade efetiva.
 */
export function turmaCabeNaDisponibilidade(turma, disponibilidadeEfetiva) {
  if (!turma.horarios?.length) return false;
  const porDia = new Map(disponibilidadeEfetiva.map((d) => [d.dia, d]));

  return turma.horarios.every((h) => {
    const dia = porDia.get(h.dia);
    if (!dia || !dia.ativo) return false;
    return dia.efetivas.some((j) => h.inicioMin >= j.inicioMin && h.fimMin <= j.fimMin);
  });
}

/**
 * Gera resumo curto da disponibilidade para exibir no cabeçalho recolhido.
 */
export function resumirDisponibilidade(disponibilidadeEfetiva, disponibilidade) {
  if (!haDisponibilidadePersonalizada(disponibilidade)) {
    return 'Seg–Sáb · todos os horários livres';
  }

  const diasAtivos = disponibilidadeEfetiva.filter((d) => d.ativo && d.efetivas.length > 0);
  if (!diasAtivos.length) return 'Nenhum horário ativo';

  let textoDias;
  if (diasAtivos.length === DIAS_DISPONIBILIDADE.length) {
    textoDias = 'Seg–Sáb';
  } else if (
    diasAtivos.length === 5 &&
    diasAtivos.every((d) => d.dia !== 'SAB')
  ) {
    textoDias = 'Seg–Sex';
  } else {
    textoDias = diasAtivos.map((d) => d.curto).join(', ');
  }

  const temFaixaManual = diasAtivos.some((d) => disponibilidade?.[d.dia]?.faixas !== null);
  if (!temFaixaManual) return `${textoDias} · livre`;

  const faixasComuns = diasAtivos.every((d) => {
    const f0 = disponibilidade?.[diasAtivos[0].dia]?.faixas;
    const fd = disponibilidade?.[d.dia]?.faixas;
    if (!f0 || !fd || f0.length !== fd.length) return false;
    return f0.every((x, i) => x.inicioMin === fd[i].inicioMin && x.fimMin === fd[i].fimMin);
  });

  if (faixasComuns) {
    const f0 = disponibilidade[diasAtivos[0].dia].faixas;
    const textoHoras = f0.map((f) => `${paraHHMM(f.inicioMin)}–${paraHHMM(f.fimMin)}`).join(', ');
    return `${textoDias} · ${textoHoras}`;
  }

  return `${textoDias} · horários personalizados`;
}

/**
 * Filtra sugestões por carga horária e pela disponibilidade interativa (dias + intervalos).
 * Quando a disponibilidade foi personalizada, exige que TODOS os encontros da turma
 * caibam dentro dos dias e intervalos permitidos.
 */
export function filtrarSugestoesPorDisponibilidadeECh(
  sugestoes,
  { cargaHoraria = '', disponibilidade = null } = {},
  disponibilidadeEfetiva = null
) {
  const chAlvo = cargaHoraria ? Number(cargaHoraria) : null;
  const filtrarDisp = Boolean(disponibilidadeEfetiva && haDisponibilidadePersonalizada(disponibilidade));
  if (!chAlvo && !filtrarDisp) return sugestoes;

  const resultado = [];
  for (const item of sugestoes) {
    const turmasFiltradas = item.turmas.filter((t) => {
      if (chAlvo) {
        const ch = t.cargaHoraria ?? item.disciplina.cargaHoraria;
        if (ch !== chAlvo) return false;
      }
      if (filtrarDisp && !turmaCabeNaDisponibilidade(t, disponibilidadeEfetiva)) {
        return false;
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

export function aplicarFiltrosSugestao(sugestoes, filtros, disponibilidadeEfetiva = null) {
  const porDisp = filtrarSugestoesPorDisponibilidadeECh(sugestoes, filtros, disponibilidadeEfetiva);
  return filtrarSugestoesPorTipo(porDisp, filtros?.tipo ?? 'todos');
}

export function contarSugestoesPorFiltro(sugestoes) {
  return Object.fromEntries(
    FILTROS_SUGESTAO.map((f) => [f.id, sugestoes.filter((item) => f.testar(item.disciplina)).length])
  );
}

/**
 * Janelas livres de cada dia dentro da agenda (07:30–23:00), considerando a grade atual.
 * Retorna [{ dia, nome, janelas: [{ inicio, fim, inicioMin, fimMin, minutos }] }]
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

function criarJanela(inicioMin, fimMin) {
  return {
    inicio: paraHHMM(inicioMin),
    fim: paraHHMM(fimMin),
    inicioMin,
    fimMin,
    minutos: fimMin - inicioMin,
  };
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
