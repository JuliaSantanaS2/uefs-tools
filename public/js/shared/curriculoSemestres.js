/**
 * Cores oficiais dos semestres (1º ao 10º) compartilhadas entre a
 * Árvore de Dependências e a visualização por Colunas.
 */
export const CORES_SEMESTRE = {
  1: { cor: '#ef4444', texto: '#ffffff', nome: '1º semestre' },
  2: { cor: '#f97316', texto: '#ffffff', nome: '2º semestre' },
  3: { cor: '#eab308', texto: '#1e293b', nome: '3º semestre' },
  4: { cor: '#84cc16', texto: '#1e293b', nome: '4º semestre' },
  5: { cor: '#06b6d4', texto: '#0f172a', nome: '5º semestre' },
  6: { cor: '#38bdf8', texto: '#0f172a', nome: '6º semestre' },
  7: { cor: '#2563eb', texto: '#ffffff', nome: '7º semestre' },
  8: { cor: '#7c3aed', texto: '#ffffff', nome: '8º semestre' },
  9: { cor: '#c026d3', texto: '#ffffff', nome: '9º semestre' },
  10: { cor: '#f472b6', texto: '#1e293b', nome: '10º semestre' },
};

export const COR_OUTRO_CURSO = {
  cor: '#0f766e',
  texto: '#ffffff',
  nome: 'Outro curso',
};

export function corDoSemestre(semestre) {
  if (semestre == null) return COR_OUTRO_CURSO;
  return CORES_SEMESTRE[semestre] ?? {
    cor: '#475569',
    texto: '#ffffff',
    nome: `${semestre}º semestre`,
  };
}

export function corDoSemestreObj(sem) {
  if (!sem) return corDoSemestre(0);
  if (sem.tipo === 'ferias') {
    return {
      cor: '#0d9488',
      texto: '#ffffff',
      nome: sem.rotuloLongo || `${sem.rotulo} (Férias)`,
    };
  }
  return corDoSemestre(sem.numeroPadrao);
}

export function criarSemestresPadrao(total = 10) {
  const lista = [];
  for (let s = 1; s <= total; s++) {
    lista.push({
      id: String(s),
      numeroPadrao: s,
      rotulo: `${s}º SEM`,
      rotuloLongo: `${s}º semestre`,
      tipo: 'regular',
      padrao: true,
    });
  }
  return lista;
}

/**
 * Normaliza o rótulo de um semestre de férias no padrão UEFS com "E" ao final
 * (ex.: "2026.2" -> "2026.2E", "2026.2e" -> "2026.2E").
 */
export function normalizarRotuloFerias(texto) {
  const limpo = String(texto ?? '').trim().toUpperCase();
  if (!limpo) return '2026.2E';
  return limpo.endsWith('E') ? limpo : `${limpo}E`;
}

export function construirMapaOrdemSemestres(semestres) {
  return new Map(semestres.map((s, idx) => [s.id, idx]));
}

export const STATUS_DISCIPLINA = [
  { id: 'pendente', nome: 'A fazer' },
  { id: 'cursando', nome: 'Cursando (semestre atual)' },
  { id: 'concluida', nome: 'Concluída (já fiz)' },
];

export const NOME_STATUS = Object.fromEntries(STATUS_DISCIPLINA.map((s) => [s.id, s.nome]));

const GRUPOS_MI_MO_DO = new Set(['MI', 'MO', 'DO']);

export function ehMiMoDo(comp) {
  return GRUPOS_MI_MO_DO.has(comp.grupo);
}

export function cargaEfetiva(comp, personalizacoes = {}) {
  const pers = personalizacoes[comp.id];
  if (pers && Number.isFinite(pers.cargaHoraria) && pers.cargaHoraria > 0) {
    return pers.cargaHoraria;
  }
  return comp.carga_horaria;
}

/** Soma de carga horária de cada semestre listado e das disciplinas pendentes. */
export function calcularTotaisPorSemestre(componentes, alocacoes, personalizacoes, semestres) {
  const porSemestre = {};
  for (const s of semestres) porSemestre[s.id] = 0;
  let pendentes = 0;

  for (const c of componentes) {
    const ch = cargaEfetiva(c, personalizacoes);
    const semId = alocacoes[c.id];
    if (semId == null || !(semId in porSemestre)) pendentes += ch;
    else porSemestre[semId] += ch;
  }

  return { porSemestre, pendentes };
}

/** Calcula carga horária total oficial do curso e MI+MO+DO (ignora extras de outro curso). */
export function calcularChBase(componentes, personalizacoes) {
  let totalCurso = 0;
  let totalMiMoDo = 0;
  for (const c of componentes) {
    if (c.externa) continue;
    const ch = cargaEfetiva(c, personalizacoes);
    totalCurso += ch;
    if (ehMiMoDo(c)) totalMiMoDo += ch;
  }
  return { totalCurso, totalMiMoDo };
}

/** Calcula CH oficial acumulada em todos os semestres anteriores (na ordem cronológica) ao `semIdAlvo`. */
export function calcularChAntesDoSemestre(
  componentes,
  alocacoes,
  personalizacoes,
  semIdAlvo,
  semestres,
  ignorarId = null
) {
  const ordem = construirMapaOrdemSemestres(semestres);
  const idxAlvo = ordem.get(semIdAlvo);
  if (idxAlvo == null) return { chTotal: 0, chMiMoDo: 0 };

  let chTotal = 0;
  let chMiMoDo = 0;
  for (const c of componentes) {
    if (c.externa || c.id === ignorarId) continue;
    const semId = alocacoes[c.id];
    const idx = semId != null ? ordem.get(semId) : undefined;
    if (idx != null && idx < idxAlvo) {
      const ch = cargaEfetiva(c, personalizacoes);
      chTotal += ch;
      if (ehMiMoDo(c)) chMiMoDo += ch;
    }
  }
  return { chTotal, chMiMoDo };
}

export function calcularChConcluida(componentes, statusMap, personalizacoes, ignorarId = null) {
  let chTotal = 0;
  let chMiMoDo = 0;
  for (const c of componentes) {
    if (c.externa || c.id === ignorarId) continue;
    if ((statusMap[c.id] ?? 'pendente') === 'concluida') {
      const ch = cargaEfetiva(c, personalizacoes);
      chTotal += ch;
      if (ehMiMoDo(c)) chMiMoDo += ch;
    }
  }
  return { chTotal, chMiMoDo };
}

/** Progresso geral do estudante com base nos status (concluída / cursando), separando disciplinas extras de outro curso. */
export function calcularProgressoCurso(componentes, statusMap, personalizacoes) {
  const oficiais = componentes.filter((c) => !c.externa);
  const extras = componentes.filter((c) => c.externa);
  const { totalCurso, totalMiMoDo } = calcularChBase(oficiais, personalizacoes);
  let chConcluida = 0;
  let chCursando = 0;
  let chMiMoDoConcluida = 0;
  let concluidas = 0;
  let cursando = 0;

  for (const c of oficiais) {
    const st = statusMap[c.id] ?? 'pendente';
    const ch = cargaEfetiva(c, personalizacoes);
    if (st === 'concluida') {
      chConcluida += ch;
      concluidas++;
      if (ehMiMoDo(c)) chMiMoDoConcluida += ch;
    } else if (st === 'cursando') {
      chCursando += ch;
      cursando++;
    }
  }

  let chExtrasTotal = 0;
  let chExtrasConcluidas = 0;
  let chExtrasCursando = 0;
  let extrasConcluidas = 0;
  let extrasCursando = 0;
  for (const c of extras) {
    const st = statusMap[c.id] ?? 'pendente';
    const ch = cargaEfetiva(c, personalizacoes);
    chExtrasTotal += ch;
    if (st === 'concluida') {
      chExtrasConcluidas += ch;
      extrasConcluidas++;
    } else if (st === 'cursando') {
      chExtrasCursando += ch;
      extrasCursando++;
    }
  }

  return {
    totalCurso,
    totalMiMoDo,
    chConcluida,
    chCursando,
    chMiMoDoConcluida,
    concluidas,
    cursando,
    totalComponentes: oficiais.length,
    pctTotal: totalCurso ? Math.round((chConcluida / totalCurso) * 1000) / 10 : 0,
    pctMiMoDo: totalMiMoDo ? Math.round((chMiMoDoConcluida / totalMiMoDo) * 1000) / 10 : 0,
    extrasTotal: extras.length,
    extrasConcluidas,
    extrasCursando,
    chExtrasTotal,
    chExtrasConcluidas,
    chExtrasCursando,
  };
}
