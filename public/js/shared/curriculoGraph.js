import {
  calcularChAntesDoSemestre,
  calcularChBase,
  calcularChConcluida,
  construirMapaOrdemSemestres,
} from './curriculoSemestres.js';

/**
 * Constrói o grafo de dependências curriculares (pré-requisitos, dependentes,
 * cadeias transitivas e peso de cada disciplina).
 */
export function construirGrafo(componentes) {
  const porId = new Map(componentes.map((c) => [c.id, c]));
  const prerequisitosDiretos = new Map();
  const dependentesDiretos = new Map();

  for (const c of componentes) {
    prerequisitosDiretos.set(c.id, [...(c.prerequisitos ?? [])]);
    dependentesDiretos.set(c.id, []);
  }

  for (const c of componentes) {
    for (const pre of c.prerequisitos ?? []) {
      if (dependentesDiretos.has(pre)) dependentesDiretos.get(pre).push(c.id);
    }
  }

  const cacheAncestrais = new Map();
  const cacheDescendentes = new Map();

  function todosAncestrais(id) {
    if (cacheAncestrais.has(id)) return cacheAncestrais.get(id);
    const set = new Set();
    const visitar = (atual) => {
      for (const pre of prerequisitosDiretos.get(atual) ?? []) {
        if (!set.has(pre)) {
          set.add(pre);
          visitar(pre);
        }
      }
    };
    visitar(id);
    cacheAncestrais.set(id, set);
    return set;
  }

  function todosDescendentes(id) {
    if (cacheDescendentes.has(id)) return cacheDescendentes.get(id);
    const set = new Set();
    const visitar = (atual) => {
      for (const dep of dependentesDiretos.get(atual) ?? []) {
        if (!set.has(dep)) {
          set.add(dep);
          visitar(dep);
        }
      }
    };
    visitar(id);
    cacheDescendentes.set(id, set);
    return set;
  }

  function peso(id) {
    return 1 + todosDescendentes(id).size;
  }

  return {
    porId,
    prerequisitosDiretos,
    dependentesDiretos,
    todosAncestrais,
    todosDescendentes,
    peso,
  };
}

function nomeCurto(porId, id) {
  const c = porId.get(id);
  if (!c) return id;
  return c.codigo ? `${c.codigo} (${c.nome})` : c.nome;
}

function nomeSemestre(porSemId, semId) {
  const s = porSemId.get(semId);
  return s ? s.rotuloLongo || s.rotulo : String(semId);
}

/**
 * Valida se uma disciplina pode ser movida para o semestre `destino` (semId)
 * ou para Disciplinas Pendentes (`destino === null`), respeitando a ordem
 * cronológica dos semestres (incluindo semestres de férias), pré-requisitos
 * diretos, dependentes e requisitos percentuais de carga horária.
 */
export function validarMovimentacao({
  id,
  destino,
  componentes,
  alocacoes,
  personalizacoes,
  semestres,
  grafo,
}) {
  const comp = grafo.porId.get(id);
  if (!comp) return { ok: false, motivo: 'Disciplina não encontrada.' };

  const ordem = construirMapaOrdemSemestres(semestres);
  const porSemId = new Map(semestres.map((s) => [s.id, s]));
  const simulado = { ...alocacoes, [id]: destino };

  // 1. Movendo para "Disciplinas Pendentes" (null): sempre permitido;
  // dependentes alocados permanecem onde estão e recebem alerta visual.
  if (destino === null) {
    const falhaPct = verificarImpactoPercentual(componentes, simulado, personalizacoes, semestres, porSemId);
    if (falhaPct) return { ok: false, motivo: falhaPct };

    return { ok: true };
  }

  const idxDestino = ordem.get(destino);
  if (idxDestino == null) return { ok: false, motivo: 'Semestre de destino inválido.' };

  // 2. Pré-requisitos diretos precisam estar em semestres estritamente anteriores
  const prereqs = grafo.prerequisitosDiretos.get(id) ?? [];
  for (const preId of prereqs) {
    const semPre = alocacoes[preId];
    if (semPre == null) {
      return {
        ok: false,
        motivo: `Pré-requisito pendente: aloque ${nomeCurto(grafo.porId, preId)} antes de ${nomeSemestre(porSemId, destino)}.`,
      };
    }
    const idxPre = ordem.get(semPre);
    if (idxPre == null || idxPre >= idxDestino) {
      return {
        ok: false,
        motivo: `Pré-requisito não cumprido: ${nomeCurto(grafo.porId, preId)} está em ${nomeSemestre(porSemId, semPre)}. ${comp.codigo ?? comp.nome} precisa ficar em um semestre posterior.`,
      };
    }
  }

  // 3. Nenhum dependente direto pode ficar no mesmo semestre ou anterior
  const deps = grafo.dependentesDiretos.get(id) ?? [];
  for (const depId of deps) {
    const semDep = alocacoes[depId];
    if (semDep != null) {
      const idxDep = ordem.get(semDep);
      if (idxDep != null && idxDep <= idxDestino) {
        return {
          ok: false,
          motivo: `Conflito com dependente: ${nomeCurto(grafo.porId, depId)} depende de ${comp.codigo ?? comp.nome} e está em ${nomeSemestre(porSemId, semDep)}.`,
        };
      }
    }
  }

  // 4. Verifica requisito percentual da própria disciplina e impacto nas demais
  const falhaPropria = verificarRequisitoPercentualDaDisciplina(
    comp,
    destino,
    componentes,
    simulado,
    personalizacoes,
    semestres,
    porSemId
  );
  if (falhaPropria) return { ok: false, motivo: falhaPropria };

  const falhaImpacto = verificarImpactoPercentual(componentes, simulado, personalizacoes, semestres, porSemId, id);
  if (falhaImpacto) return { ok: false, motivo: falhaImpacto };

  return { ok: true };
}

/**
 * Valida se um semestre extra (regular > 10 ou de férias) pode ser excluído,
 * movendo eventuais disciplinas dele para Pendentes sem quebrar dependências.
 */
export function validarRemocaoSemestre({
  semId,
  componentes,
  alocacoes,
  personalizacoes,
  semestres,
  grafo,
}) {
  const porSemId = new Map(semestres.map((s) => [s.id, s]));
  const naColuna = componentes.filter((c) => alocacoes[c.id] === semId);
  const idsColuna = new Set(naColuna.map((c) => c.id));

  for (const comp of naColuna) {
    const depsPosteriores = [...grafo.todosDescendentes(comp.id)].filter(
      (depId) => !idsColuna.has(depId) && alocacoes[depId] != null
    );
    if (depsPosteriores.length) {
      const lista = depsPosteriores
        .slice(0, 3)
        .map((d) => `${grafo.porId.get(d)?.codigo ?? d} (${nomeSemestre(porSemId, alocacoes[d])})`)
        .join(', ');
      return {
        ok: false,
        motivo: `Não é possível excluir ${nomeSemestre(porSemId, semId)}: ${comp.codigo ?? comp.nome} é pré-requisito de ${lista}.`,
      };
    }
  }

  const semestresRestantes = semestres.filter((s) => s.id !== semId);
  const porRestantes = new Map(semestresRestantes.map((s) => [s.id, s]));
  const simulado = {};
  for (const c of componentes) {
    const sem = alocacoes[c.id];
    simulado[c.id] = sem === semId ? null : sem ?? null;
  }

  const falhaPct = verificarImpactoPercentual(
    componentes,
    simulado,
    personalizacoes,
    semestresRestantes,
    porRestantes
  );
  if (falhaPct) return { ok: false, motivo: falhaPct };

  return { ok: true, quantidade: naColuna.length, simulado };
}

function verificarRequisitoPercentualDaDisciplina(
  comp,
  semIdDestino,
  componentes,
  alocacoes,
  personalizacoes,
  semestres,
  porSemId
) {
  const req = comp.requisito_ch;
  if (!req || semIdDestino == null) return null;

  const { totalCurso, totalMiMoDo } = calcularChBase(componentes, personalizacoes);
  const { chTotal, chMiMoDo } = calcularChAntesDoSemestre(
    componentes,
    alocacoes,
    personalizacoes,
    semIdDestino,
    semestres,
    comp.id
  );

  const base = req.tipo === 'mi_mo_do' ? totalMiMoDo : totalCurso;
  const atual = req.tipo === 'mi_mo_do' ? chMiMoDo : chTotal;
  const minimo = Math.ceil((base * req.percentual) / 100);

  if (atual < minimo) {
    const pctAtual = base ? Math.floor((atual / base) * 100) : 0;
    const rotuloBase = req.tipo === 'mi_mo_do' ? 'MI+MO+DO' : 'carga horária total';
    return `${comp.codigo} exige ${req.percentual}% de ${rotuloBase} (${minimo}h). Antes de ${nomeSemestre(porSemId, semIdDestino)} há ${atual}h (${pctAtual}%).`;
  }
  return null;
}

function verificarImpactoPercentual(
  componentes,
  alocacoesSimuladas,
  personalizacoes,
  semestres,
  porSemId,
  ignorarId = null
) {
  for (const outro of componentes) {
    if (outro.id === ignorarId || !outro.requisito_ch) continue;
    const semOutro = alocacoesSimuladas[outro.id];
    if (semOutro == null) continue;
    const erro = verificarRequisitoPercentualDaDisciplina(
      outro,
      semOutro,
      componentes,
      alocacoesSimuladas,
      personalizacoes,
      semestres,
      porSemId
    );
    if (erro) return `A alteração afeta ${outro.codigo} (${nomeSemestre(porSemId, semOutro)}): ${erro}`;
  }
  return null;
}

function verificarPercentualConcluido(comp, componentes, statusMap, personalizacoes) {
  const req = comp.requisito_ch;
  if (!req) return null;

  const { totalCurso, totalMiMoDo } = calcularChBase(componentes, personalizacoes);
  const { chTotal, chMiMoDo } = calcularChConcluida(componentes, statusMap, personalizacoes, comp.id);
  const base = req.tipo === 'mi_mo_do' ? totalMiMoDo : totalCurso;
  const atual = req.tipo === 'mi_mo_do' ? chMiMoDo : chTotal;
  const minimo = Math.ceil((base * req.percentual) / 100);

  if (atual < minimo) {
    const pctAtual = base ? Math.floor((atual / base) * 100) : 0;
    const rotuloBase = req.tipo === 'mi_mo_do' ? 'MI+MO+DO' : 'carga horária total';
    return `${comp.codigo} exige ${req.percentual}% de ${rotuloBase} concluídos (${minimo}h). Concluído até agora: ${atual}h (${pctAtual}%).`;
  }
  return null;
}

/**
 * Verifica se o estudante PODE pegar a disciplina agora (verde) ou se ela
 * ainda está bloqueada (vermelho) por pré-requisitos ou percentual de CH.
 */
export function verificarDisponibilidade({ id, componentes, statusMap, personalizacoes, grafo }) {
  const comp = grafo.porId.get(id);
  if (!comp) return { pode: false, motivo: 'Disciplina não encontrada.' };

  const faltando = (grafo.prerequisitosDiretos.get(id) ?? []).filter(
    (preId) => (statusMap[preId] ?? 'pendente') !== 'concluida'
  );
  if (faltando.length) {
    const lista = faltando.map((p) => nomeCurto(grafo.porId, p)).join(', ');
    return {
      pode: false,
      motivo: `Falta concluir pré-requisito(s): ${lista}.`,
    };
  }

  const erroPct = verificarPercentualConcluido(comp, componentes, statusMap, personalizacoes);
  if (erroPct) return { pode: false, motivo: erroPct };

  return { pode: true, motivo: '' };
}

/**
 * Valida alteração de status (concluída / cursando / pendente) para impedir
 * concluir ou cursar uma disciplina bloqueada ou desmarcar pré-requisitos ativos.
 */
export function validarStatus({ id, novoStatus, componentes, statusMap, personalizacoes, grafo }) {
  const comp = grafo.porId.get(id);
  if (!comp) return { ok: false, motivo: 'Disciplina não encontrada.' };

  if (novoStatus === 'concluida' || novoStatus === 'cursando') {
    const disp = verificarDisponibilidade({ id, componentes, statusMap, personalizacoes, grafo });
    if (!disp.pode) return { ok: false, motivo: disp.motivo };
  }

  if (novoStatus === 'pendente' || novoStatus === 'cursando') {
    const dependentesAtivos = (grafo.dependentesDiretos.get(id) ?? []).filter((depId) => {
      const st = statusMap[depId] ?? 'pendente';
      return st === 'concluida' || st === 'cursando';
    });
    if (dependentesAtivos.length) {
      const lista = dependentesAtivos.map((d) => nomeCurto(grafo.porId, d)).join(', ');
      return {
        ok: false,
        motivo: `Não é possível desmarcar ${comp.codigo ?? comp.nome} enquanto ${lista} estiver concluída ou em curso.`,
      };
    }

    const statusSimulado = { ...statusMap, [id]: novoStatus };
    for (const outro of componentes) {
      if (outro.id === id || !outro.requisito_ch) continue;
      const stOutro = statusSimulado[outro.id] ?? 'pendente';
      if (stOutro !== 'concluida' && stOutro !== 'cursando') continue;
      const erroPct = verificarPercentualConcluido(outro, componentes, statusSimulado, personalizacoes);
      if (erroPct) {
        return {
          ok: false,
          motivo: `Não é possível desmarcar ${comp.codigo ?? comp.nome}: ${erroPct}`,
        };
      }
    }
  }

  return { ok: true };
}


/**
 * Retorna os pré-requisitos diretos de uma disciplina alocada que estão
 * atualmente em "Disciplinas pendentes" (sem semestre alocado e não concluídos).
 */
export function obterPrerequisitosPendentes({ id, alocacoes, statusMap = {}, grafo }) {
  if (!alocacoes || alocacoes[id] == null) return [];
  const prereqs = grafo.prerequisitosDiretos.get(id) ?? [];
  const pendentes = [];

  for (const preId of prereqs) {
    const estaPendente = alocacoes[preId] == null;
    const jaConcluida = statusMap[preId] === 'concluida';
    if (estaPendente && !jaConcluida) {
      const preComp = grafo.porId.get(preId);
      pendentes.push({
        id: preId,
        codigo: preComp?.codigo ?? preId,
        nome: preComp?.nome ?? preId,
      });
    }
  }

  return pendentes;
}
