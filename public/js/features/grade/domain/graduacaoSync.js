import { construirGrafo, verificarDisponibilidade } from '../../../shared/curriculoGraph.js';

/**
 * Equivalências entre os códigos da oferta semestral (SAGRES) e os componentes
 * unificados do currículo (Resolução CONSEPE 073/2023).
 */
const EQUIVALENCIA_CURRICULO = {
  FIS155: 'FIS110',
  FIS156: 'FIS110',
  FIS160: 'FIS310',
  FIS161: 'FIS310',
  TEC519: 'TEC222',
};

const TIPO_PARA_GRUPO_OPT = {
  optativa_profissionalizante: 'OPT_PROF',
  optativa_complementar: 'OPT_COMP',
  optativa_humanistica: 'OPT_HUM',
};

const INFO_NEUTRA = Object.freeze({
  statusGraduacao: null,
  ocultaPorPadrao: false,
  motivoOcultacao: '',
  faltaPrerequisito: false,
  motivoPrerequisito: '',
});

/**
 * Analisa o plano salvo no Organizador da Graduação (ecomp-tools:graduacao:v1)
 * para sincronizar opcionalmente com o Organizador de Grade Semestral:
 * - Oculta por padrão (mas exibe ao pesquisar): concluídas, cursando e categorias
 *   optativas cujas vagas já foram todas preenchidas (concluídas/cursando).
 * - Destaca em vermelho com tag "Falta pré-requisito": disciplinas ainda não feitas
 *   cujos pré-requisitos ou percentual de CH ainda não foram cumpridos.
 */
export function analisarProgressoGraduacao(curriculo, planoSalvo) {
  if (!curriculo?.componentes?.length || !planoSalvo?.status) {
    return {
      temDados: false,
      totalConcluidas: 0,
      totalCursando: 0,
      gruposCompletos: new Set(),
      avaliarDisciplina: () => INFO_NEUTRA,
    };
  }

  const componentes = curriculo.componentes;
  const extras = Array.isArray(planoSalvo.extras) ? planoSalvo.extras : [];
  const statusMap = planoSalvo.status ?? {};
  const personalizacoes = planoSalvo.personalizacoes ?? {};

  let totalConcluidas = 0;
  let totalCursando = 0;
  for (const c of [...componentes, ...extras]) {
    const st = statusMap[c.id];
    if (st === 'concluida') totalConcluidas++;
    else if (st === 'cursando') totalCursando++;
  }

  if (totalConcluidas === 0 && totalCursando === 0) {
    return {
      temDados: false,
      totalConcluidas: 0,
      totalCursando: 0,
      gruposCompletos: new Set(),
      avaliarDisciplina: () => INFO_NEUTRA,
    };
  }

  const grafo = construirGrafo(componentes);

  // Mapeia códigos personalizados escolhidos nos slots editáveis (optativas/UCE) e disciplinas extras de outro curso
  const slotPorCodigoPersonalizado = new Map();
  for (const [slotId, pers] of Object.entries(personalizacoes)) {
    const cod = String(pers?.codigo ?? '').trim().toUpperCase();
    if (cod) slotPorCodigoPersonalizado.set(cod, slotId);
  }
  for (const ext of extras) {
    const cod = String(ext?.codigo ?? '').trim().toUpperCase();
    if (cod && !slotPorCodigoPersonalizado.has(cod)) slotPorCodigoPersonalizado.set(cod, ext.id);
  }

  // Verifica quais grupos de optativas/UCE já têm TODAS as vagas concluídas ou em curso
  const slotsPorGrupo = new Map();
  for (const c of componentes) {
    if (!c.editavel) continue;
    const lista = slotsPorGrupo.get(c.grupo) ?? [];
    lista.push(c.id);
    slotsPorGrupo.set(c.grupo, lista);
  }
  const gruposCompletos = new Set();
  for (const [grupo, ids] of slotsPorGrupo.entries()) {
    if (
      ids.length > 0 &&
      ids.every((slotId) => statusMap[slotId] === 'concluida' || statusMap[slotId] === 'cursando')
    ) {
      gruposCompletos.add(grupo);
    }
  }

  const cacheAvaliacao = new Map();

  function avaliarDisciplina(disciplina) {
    if (!disciplina?.codigo) return INFO_NEUTRA;
    if (cacheAvaliacao.has(disciplina.codigo)) return cacheAvaliacao.get(disciplina.codigo);

    const codUpper = disciplina.codigo.toUpperCase();
    const codigoCurriculo = EQUIVALENCIA_CURRICULO[codUpper] ?? codUpper;
    const comp = grafo.porId.get(codigoCurriculo);
    const slotOptId = slotPorCodigoPersonalizado.get(codUpper);

    const statusDireto = comp ? statusMap[comp.id] : slotOptId ? statusMap[slotOptId] : null;

    let resultado = INFO_NEUTRA;

    if (statusDireto === 'concluida') {
      resultado = {
        statusGraduacao: 'concluida',
        ocultaPorPadrao: true,
        motivoOcultacao: 'Já concluída',
        faltaPrerequisito: false,
        motivoPrerequisito: '',
      };
    } else if (statusDireto === 'cursando') {
      resultado = {
        statusGraduacao: 'cursando',
        ocultaPorPadrao: true,
        motivoOcultacao: 'Cursando',
        faltaPrerequisito: false,
        motivoPrerequisito: '',
      };
    } else {
      const grupoOpt =
        TIPO_PARA_GRUPO_OPT[disciplina.tipo] ??
        (disciplina.tipo === 'extensao' && codUpper.startsWith('UCE') ? 'EXT' : null);

      if (grupoOpt && gruposCompletos.has(grupoOpt)) {
        resultado = {
          statusGraduacao: 'cota_completa',
          ocultaPorPadrao: true,
          motivoOcultacao: 'Cota completa',
          faltaPrerequisito: false,
          motivoPrerequisito: '',
        };
      } else if (comp) {
        const disp = verificarDisponibilidade({
          id: comp.id,
          componentes,
          statusMap,
          personalizacoes,
          grafo,
        });
        if (!disp.pode) {
          resultado = {
            statusGraduacao: 'falta_prerequisito',
            ocultaPorPadrao: false,
            motivoOcultacao: '',
            faltaPrerequisito: true,
            motivoPrerequisito: disp.motivo,
          };
        } else {
          resultado = {
            statusGraduacao: 'disponivel',
            ocultaPorPadrao: false,
            motivoOcultacao: '',
            faltaPrerequisito: false,
            motivoPrerequisito: '',
          };
        }
      }
    }

    cacheAvaliacao.set(disciplina.codigo, resultado);
    return resultado;
  }

  return {
    temDados: true,
    totalConcluidas,
    totalCursando,
    gruposCompletos,
    avaliarDisciplina,
  };
}
