import { ORDEM_DIA, horariosSobrepoem, paraHHMM } from './time.js';

/**
 * Detecta todos os choques entre as turmas selecionadas.
 * Retorna [{ a, b, dia, inicio, fim }] onde inicio/fim é o intervalo exato de sobreposição.
 */
export function detectarConflitos(turmas) {
  const conflitos = [];
  for (let i = 0; i < turmas.length; i++) {
    for (let j = i + 1; j < turmas.length; j++) {
      const a = turmas[i];
      const b = turmas[j];
      for (const ha of a.horarios) {
        for (const hb of b.horarios) {
          if (!horariosSobrepoem(ha, hb)) continue;
          conflitos.push({
            a,
            b,
            dia: ha.dia,
            inicio: paraHHMM(Math.max(ha.inicioMin, hb.inicioMin)),
            fim: paraHHMM(Math.min(ha.fimMin, hb.fimMin)),
          });
        }
      }
    }
  }
  return conflitos;
}

/** Mapa turmaId -> Set de códigos das disciplinas com que ela conflita. */
export function mapearConflitos(conflitos) {
  const mapa = new Map();
  const registrar = (turma, outra) => {
    if (!mapa.has(turma.id)) mapa.set(turma.id, new Set());
    mapa.get(turma.id).add(outra.disciplina.codigo);
  };
  for (const { a, b } of conflitos) {
    registrar(a, b);
    registrar(b, a);
  }
  return mapa;
}

/**
 * Verifica se uma turma candidata choca com a grade atual.
 * A turma já escolhida da MESMA disciplina é ignorada (seria substituída).
 */
export function conflitosDaCandidata(turma, selecionadas) {
  const choques = [];
  for (const outra of selecionadas) {
    if (outra.disciplina.codigo === turma.disciplina.codigo) continue;
    if (turma.horarios.some((h) => outra.horarios.some((o) => horariosSobrepoem(h, o)))) {
      choques.push(outra);
    }
  }
  return choques;
}

/**
 * Detalha cada disciplina/turma da grade atual que conflita com uma turma candidata,
 * incluindo os dias e intervalos exatos de sobreposição.
 */
export function detalhesConflitosDaCandidata(turma, selecionadas) {
  const resultado = [];
  for (const outra of selecionadas) {
    if (outra.disciplina.codigo === turma.disciplina.codigo) continue;
    const encontros = [];
    for (const h of turma.horarios) {
      for (const o of outra.horarios) {
        if (!horariosSobrepoem(h, o)) continue;
        encontros.push({
          dia: h.dia,
          inicio: paraHHMM(Math.max(h.inicioMin, o.inicioMin)),
          fim: paraHHMM(Math.min(h.fimMin, o.fimMin)),
        });
      }
    }
    if (encontros.length) {
      encontros.sort(
        (x, y) =>
          (ORDEM_DIA[x.dia] ?? 9) - (ORDEM_DIA[y.dia] ?? 9) ||
          x.inicio.localeCompare(y.inicio)
      );
      resultado.push({ turma: outra, disciplina: outra.disciplina, encontros });
    }
  }
  return resultado;
}

/**
 * Avalia os choques de todas as turmas visíveis de uma disciplina contra a grade atual,
 * permitindo indicar conflitos antes mesmo de expandir o card ou adicionar a turma.
 */
export function resumoConflitosDisciplina(turmas, selecionadas) {
  const porTurma = new Map();
  if (!turmas.length || !selecionadas.length) {
    return {
      status: 'nenhum',
      totalTurmas: turmas.length,
      turmasLivres: turmas.length,
      turmasComChoque: 0,
      conflitaCom: [],
      porTurma,
    };
  }

  const mapaDisc = new Map();
  let turmasComChoque = 0;

  for (const turma of turmas) {
    const detalhes = detalhesConflitosDaCandidata(turma, selecionadas);
    porTurma.set(turma.id, detalhes);
    if (detalhes.length) {
      turmasComChoque++;
      for (const d of detalhes) {
        if (!mapaDisc.has(d.disciplina.codigo)) {
          mapaDisc.set(d.disciplina.codigo, d.disciplina);
        }
      }
    }
  }

  const turmasLivres = turmas.length - turmasComChoque;
  const status =
    turmasComChoque === 0 ? 'nenhum' : turmasLivres === 0 ? 'total' : 'parcial';

  const conflitaCom = [...mapaDisc.values()].sort((a, b) =>
    a.codigo.localeCompare(b.codigo, 'pt-BR')
  );

  return {
    status,
    totalTurmas: turmas.length,
    turmasLivres,
    turmasComChoque,
    conflitaCom,
    porTurma,
  };
}
