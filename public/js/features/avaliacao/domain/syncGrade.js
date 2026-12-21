import { carregarDisciplinasExternas, carregarSelecoes } from '../../../shared/gradeStorage.js';

const EQUIVALENCIA_CURRICULO = {
  FIS110: 'FIS155',
  FIS310: 'FIS160',
};

function norm(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function extrairCodigoDeOpcao(texto) {
  const m = String(texto ?? '').match(/\(([A-Z0-9]{4,10})\)\s*$/);
  return m ? m[1] : '';
}

/**
 * Faz correspondência segura entre o nome de professor da oferta (SAGRES)
 * e as opções exatas do dropdown do Google Forms (sem falsos positivos).
 */
export function casarProfessorComFormulario(nomeOferta, opcoesProfessor) {
  if (!nomeOferta || !opcoesProfessor?.length) return null;
  const alvo = norm(nomeOferta);
  if (!alvo || alvo.includes(':')) return null;

  const porNorm = new Map(opcoesProfessor.map((o) => [norm(o.valor), o.valor]));
  if (porNorm.has(alvo)) return porNorm.get(alvo);

  const palavrasAlvo = alvo.split(' ').filter((w) => w.length > 2 && !['DAS', 'DOS'].includes(w));
  const primeiroAlvo = palavrasAlvo[0];

  // Prefixo exato (ex.: "CLAUDIA PINTO PEREIRA SENA" -> "CLAUDIA PINTO PEREIRA")
  for (const o of opcoesProfessor) {
    const cand = norm(o.valor);
    if (alvo.startsWith(cand) || cand.startsWith(alvo)) {
      return o.valor;
    }
  }

  // Primeiro nome igual + ao menos 2 tokens em comum
  let melhor = null;
  let melhorQtd = 0;
  for (const o of opcoesProfessor) {
    const cand = norm(o.valor);
    const palavrasCand = cand.split(' ').filter((w) => w.length > 2 && !['DAS', 'DOS'].includes(w));
    if (!palavrasCand.length || palavrasCand[0] !== primeiroAlvo) continue;
    const comuns = palavrasAlvo.filter((w) => palavrasCand.includes(w)).length;
    if (comuns >= 2 && comuns > melhorQtd) {
      melhorQtd = comuns;
      melhor = o.valor;
    }
  }

  return melhor;
}

/**
 * Casa um código ou nome de disciplina com a lista exata de opções do formulário.
 */
export function casarDisciplinaComFormulario(codigo, nome, opcoesDisciplina) {
  if (!opcoesDisciplina?.length) return null;
  const codUpper = String(codigo ?? '').trim().toUpperCase();
  const codEquiv = EQUIVALENCIA_CURRICULO[codUpper] ?? codUpper;

  for (const o of opcoesDisciplina) {
    const codOpt = extrairCodigoDeOpcao(o.valor);
    if (codOpt && (codOpt === codUpper || codOpt === codEquiv)) {
      return o.valor;
    }
  }

  const nomeNorm = norm(nome);
  if (nomeNorm) {
    for (const o of opcoesDisciplina) {
      const semCod = norm(o.valor.replace(/\([A-Z0-9]+\)\s*$/, ''));
      if (semCod === nomeNorm) return o.valor;
    }
  }

  return null;
}

/**
 * Coleta as disciplinas atualmente selecionadas pelo estudante na Grade Semestral
 * (incluindo disciplinas cadastradas de outros cursos) e intercala automaticamente
 * com as opções exatas do formulário de avaliação.
 */
export function analisarSincronizacaoParaFormulario(schema, { oferta = null } = {}) {
  const qDisc = schema.perguntas.find((p) => p.papel === 'disciplina');
  const qProf = schema.perguntas.find((p) => p.papel === 'professor');
  const opcoesDisc = qDisc?.opcoes ?? [];
  const opcoesProf = qProf?.opcoes ?? [];

  const semestreGrade = schema?.semestre || '2026.2';
  const selecoesGrade = carregarSelecoes(semestreGrade);
  const externasGrade = carregarDisciplinasExternas(semestreGrade);

  const mapaOferta = new Map((oferta?.disciplinas ?? []).map((d) => [d.codigo, d]));
  const mapaExternas = new Map(externasGrade.map((d) => [d.codigo.toUpperCase(), d]));
  const candidatas = [];

  // Grade Semestral / Agenda (tem turma + professor exatos)
  for (const sel of selecoesGrade) {
    const cod = sel.codigo.toUpperCase();
    const discOf = mapaOferta.get(cod);
    if (discOf) {
      const turma = discOf.turmas.find((t) => t.numero === sel.numero) ?? discOf.turmas[0];
      candidatas.push({
        codigo: cod,
        nome: discOf.nome,
        turmaNumero: turma?.numero ?? sel.numero,
        professoresBrutos: turma?.professores ?? [],
        origem: 'grade',
      });
      continue;
    }
    const ext = mapaExternas.get(cod);
    if (ext) {
      candidatas.push({
        codigo: cod,
        nome: ext.nome,
        turmaNumero: ext.turmaNumero || 'T01',
        professoresBrutos: ext.professor ? [ext.professor] : [],
        origem: 'grade',
      });
    }
  }

  const compativeis = [];
  const ignoradas = [];

  for (const item of candidatas) {
    const valorDisc = casarDisciplinaComFormulario(item.codigo, item.nome, opcoesDisc);
    if (!valorDisc) {
      ignoradas.push({ codigo: item.codigo, nome: item.nome, origem: item.origem });
      continue;
    }

    const profsBrutos = item.professoresBrutos ?? [];
    const matchesProf = profsBrutos
      .map((p) => casarProfessorComFormulario(p, opcoesProf))
      .filter(Boolean);

    const valorProf = matchesProf.length === 1 ? matchesProf[0] : '';
    const professorPrecisaValidar = !valorProf || profsBrutos.length > 1;

    compativeis.push({
      codigo: extrairCodigoDeOpcao(valorDisc) || item.codigo,
      nome: item.nome,
      turmaNumero: item.turmaNumero,
      origem: item.origem,
      disciplinaOpcao: valorDisc,
      professorOpcao: valorProf,
      professoresSugeridos: profsBrutos,
      professorPrecisaValidar,
    });
  }

  return {
    temOrigemGrade: selecoesGrade.length > 0,
    totalOrigem: candidatas.length,
    compativeis,
    ignoradas,
  };
}
