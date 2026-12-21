/**
 * Funções puras para normalização de currículos de múltiplos cursos e
 * detecção de suporte à Árvore de Dependências.
 */

function normalizarListaIds(valor) {
  if (!Array.isArray(valor)) return [];
  return valor.map((item) => String(item ?? '').trim()).filter(Boolean);
}

/**
 * Indica se o currículo possui suporte à Árvore de Dependências.
 * Prioriza a flag explícita `tem_arvore` quando informada; caso contrário,
 * verifica se há componentes com coordenadas de árvore definidas.
 */
export function curriculoTemArvore(curriculo) {
  if (typeof curriculo?.tem_arvore === 'boolean') {
    return curriculo.tem_arvore;
  }
  return (
    Array.isArray(curriculo?.componentes) &&
    curriculo.componentes.some((c) => Boolean(c?.arvore && typeof c.arvore === 'object'))
  );
}

/**
 * Normaliza um currículo bruto vindo de `public/data/` para o formato
 * esperado pelo store e pelas views da Graduação.
 */
export function normalizarCurriculo(bruto, curso = null) {
  const listaBruta = Array.isArray(bruto?.componentes)
    ? bruto.componentes
    : Array.isArray(bruto?.disciplinas)
      ? bruto.disciplinas
      : [];

  const componentes = listaBruta.map((c, idx) => {
    const id = String(c?.id ?? c?.codigo ?? `COMP_${idx + 1}`).trim();
    const codigo = c?.codigo != null && String(c.codigo).trim() !== '' ? String(c.codigo).trim() : null;
    const nome = String(c?.nome ?? '').trim();
    const chNum = Number(c?.carga_horaria ?? c?.cargaHoraria);
    const cargaHoraria = Number.isFinite(chNum) && chNum > 0 ? Math.round(chNum) : 60;
    const semRaw = c?.semestre_padrao ?? c?.semestre;
    const semNum = Number(semRaw);
    const semestrePadrao = Number.isInteger(semNum) && semNum > 0 ? semNum : null;

    return {
      ...c,
      id,
      codigo,
      nome,
      nome_curto: String(c?.nome_curto ?? nome).trim(),
      carga_horaria: cargaHoraria,
      semestre_padrao: semestrePadrao,
      grupo: String(c?.grupo ?? 'OBR').trim() || 'OBR',
      prerequisitos: normalizarListaIds(c?.prerequisitos ?? c?.pre_requisitos),
      correquisitos: normalizarListaIds(c?.correquisitos),
      equivalencias: normalizarListaIds(c?.equivalencias),
      editavel: Boolean(c?.editavel),
      arvore: c?.arvore && typeof c.arvore === 'object' ? c.arvore : null,
    };
  });

  const maiorSemestre = componentes.reduce(
    (max, c) => (c.semestre_padrao != null && c.semestre_padrao > max ? c.semestre_padrao : max),
    0
  );
  const totalPadraoRaw = Number(bruto?.total_semestres_padrao);
  const totalSemestresPadrao =
    Number.isInteger(totalPadraoRaw) && totalPadraoRaw > 0
      ? totalPadraoRaw
      : maiorSemestre > 0
        ? maiorSemestre
        : 8;

  const temArvore =
    typeof bruto?.tem_arvore === 'boolean'
      ? bruto.tem_arvore
      : componentes.some((c) => Boolean(c.arvore));

  return {
    ...bruto,
    curso: String(bruto?.curso ?? curso?.nome ?? '').trim(),
    instituicao: String(bruto?.instituicao ?? 'UEFS').trim(),
    resolucao: bruto?.resolucao ? String(bruto.resolucao).trim() : '',
    ppc: bruto?.ppc ? String(bruto.ppc).trim() : '',
    curriculo: bruto?.curriculo ? String(bruto.curriculo).trim() : '',
    fonte: bruto?.fonte ? String(bruto.fonte).trim() : '',
    ano: bruto?.ano != null && String(bruto.ano).trim() !== '' ? String(bruto.ano).trim() : '',
    prerequisitos_incompletos: Boolean(bruto?.prerequisitos_incompletos),
    observacao: bruto?.observacao ? String(bruto.observacao).trim() : '',
    tem_arvore: temArvore,
    total_semestres_padrao: totalSemestresPadrao,
    componentes,
  };
}

function limparHorarioEmissao(fonte) {
  return String(fonte ?? '')
    .replace(/(\d{2}\/\d{2}\/\d{4})\s+\d{2}:\d{2}/g, '$1')
    .trim();
}

function garantirPontoFinal(texto) {
  const limpo = String(texto ?? '').trim();
  if (!limpo) return '';
  return /[.!?]$/.test(limpo) ? limpo : `${limpo}.`;
}

/**
 * Extrai metadados de origem do currículo para exibição discreta na UI e PDF,
 * evitando repetição de ano/fonte, horários de emissão e pontuação duplicada.
 */
export function extrairMetadadosCurriculo(curriculo) {
  const partes = [];
  const resolucao = String(curriculo?.resolucao ?? '').trim();
  const ppc = String(curriculo?.ppc ?? '').trim();
  const idCurriculo = String(curriculo?.curriculo ?? '').trim();
  const ano = curriculo?.ano != null ? String(curriculo.ano).trim() : '';
  const fonte = limparHorarioEmissao(curriculo?.fonte);

  if (resolucao) partes.push(resolucao);
  if (ppc && ppc !== resolucao) partes.push(ppc);
  if (idCurriculo && !resolucao.includes(idCurriculo)) {
    partes.push(`Currículo ${idCurriculo}`);
  }
  if (ano && !resolucao.includes(ano) && !idCurriculo.includes(ano) && !ppc.includes(ano)) {
    partes.push(`Ano ${ano}`);
  }
  if (fonte) {
    partes.push(`Fonte: ${fonte}`);
  }

  const resumo = partes.join(' · ');
  let aviso;
  if (curriculo?.prerequisitos_incompletos) {
    aviso =
      'Pré-requisitos e correquisitos podem estar incompletos nessa listagem; dados sujeitos a atualizações curriculares posteriores.';
  } else if (curriculo?.observacao) {
    aviso = `${garantirPontoFinal(curriculo.observacao)} Dados sujeitos a atualizações curriculares posteriores.`;
  } else {
    aviso = 'Dados curriculares sujeitos a alterações e atualizações posteriores.';
  }

  const linhaRodape = resumo ? `${garantirPontoFinal(resumo)} ${aviso}` : aviso;

  return {
    partes,
    resumo,
    aviso,
    linhaRodape,
  };
}
