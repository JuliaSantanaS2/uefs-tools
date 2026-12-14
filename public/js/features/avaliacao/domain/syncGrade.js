import { carregarDisciplinasExternas, carregarSelecoes } from '../../grade/data/storage.js';
import { carregarPlanoSalvo } from '../../graduacao/data/storage.js';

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
 * e/ou marcadas como "Cursando" no Organizador da Graduação, intercalando
 * automaticamente com as opções exatas do formulário de avaliação.
 */
export function analisarSincronizacaoParaFormulario(schema, { oferta = null, curriculo = null } = {}) {
  const qDisc = schema.perguntas.find((p) => p.papel === 'disciplina');
  const qProf = schema.perguntas.find((p) => p.papel === 'professor');
  const opcoesDisc = qDisc?.opcoes ?? [];
  const opcoesProf = qProf?.opcoes ?? [];

  const selecoesGrade = carregarSelecoes();
  const externasGrade = carregarDisciplinasExternas();
  const planoGrad = carregarPlanoSalvo();

  const mapaOferta = new Map((oferta?.disciplinas ?? []).map((d) => [d.codigo, d]));
  const mapaExternas = new Map(externasGrade.map((d) => [d.codigo.toUpperCase(), d]));
  const candidatas = [];
  const codigosVistos = new Set();

  // 1. Grade Semestral (tem turma + professor exatos)
  for (const sel of selecoesGrade) {
    const cod = sel.codigo.toUpperCase();
    const discOf = mapaOferta.get(cod);
    if (discOf) {
      const turma = discOf.turmas.find((t) => t.numero === sel.numero) ?? discOf.turmas[0];
      codigosVistos.add(cod);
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
      codigosVistos.add(cod);
      candidatas.push({
        codigo: cod,
        nome: ext.nome,
        turmaNumero: ext.turmaNumero || 'T01',
        professoresBrutos: ext.professor ? [ext.professor] : [],
        origem: 'grade',
      });
    }
  }

  // 2. Organizador da Graduação (componentes em curso que não estavam na Grade)
  if (curriculo?.componentes && planoGrad?.status) {
    const pers = planoGrad.personalizacoes ?? {};
    for (const c of curriculo.componentes) {
      if (planoGrad.status[c.id] !== 'cursando') continue;
      const p = pers[c.id];
      const cod = String(p?.codigo || c.codigo || '').trim().toUpperCase();
      const nome = String(p?.nome || c.nome || '').trim();
      if (!cod || cod === 'XXX000') continue;

      const codEquiv = EQUIVALENCIA_CURRICULO[cod] ?? cod;
      if (codigosVistos.has(cod) || codigosVistos.has(codEquiv)) continue;
      codigosVistos.add(cod);

      const discOf = mapaOferta.get(cod) ?? mapaOferta.get(codEquiv);
      const turmaUnica = discOf?.turmas?.length === 1 ? discOf.turmas[0] : null;
      candidatas.push({
        codigo: discOf?.codigo ?? cod,
        nome: discOf?.nome ?? nome,
        turmaNumero: turmaUnica?.numero ?? '',
        professoresBrutos: turmaUnica?.professores ?? [],
        origem: 'graduacao',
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
    const professorPrecisaValidar =
      !valorProf || profsBrutos.length > 1 || item.origem === 'graduacao';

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
    temOrigemGraduacao: candidatas.some((c) => c.origem === 'graduacao'),
    totalOrigem: candidatas.length,
    compativeis,
    ignoradas,
  };
}
