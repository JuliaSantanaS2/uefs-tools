/**
 * Analisador e gerador de schema para formulários públicos do Google Forms.
 * Extrai `FB_PUBLIC_LOAD_DATA_` do HTML do `viewform` (usado no modo de teste
 * local ou pré-processamento) e define a categorização visual das respostas.
 */

const TIPO_GOOGLE = {
  0: 'short_text',
  1: 'paragraph',
  2: 'radio',
  3: 'dropdown',
  4: 'checkbox',
  5: 'scale',
  7: 'grid',
};

const ROTULOS_CURTOS_ECOMP = {
  // Teóricas
  1739691022: 'Disciplina avaliada',
  948988387: 'Professor(a)',
  578584415: 'Cursou outra vez?',
  113652642: 'Apresentou Plano de Ensino?',
  1153439506: 'Cumprimento da carga horária',
  1021913532: 'Pontualidade do professor',
  773274860: 'Incentivou participação?',
  1924029966: 'Esclarece dúvidas em aula?',
  1487406012: 'Didática / Metodologia',
  1346016036: 'Avaliações dentro do conteúdo?',
  2082704172: 'Tempo para fazer avaliações',
  488795371: 'Prazo de correção e entrega',
  537152543: 'Discutiu resultados das provas?',
  557676242: 'Quantidade de avaliações',
  2005357282: 'Sua participação nas aulas',
  1551022233: 'Seu esforço na disciplina',
  1513474102: 'Sua frequência às aulas',
  1247328500: 'Motivo (se frequência < 85%)',
  484879158: 'Observações / comentários',

  // PBL / Módulo Integrador
  1524682473: 'Componente PBL (MI)',
  1966724256: 'Tutor(a) do componente',
  1950339726: 'Cursou outra vez?',
  188967990: 'Enunciados claros e objetivos?',
  1759489679: 'Problemas estimularam soluções?',
  840766628: 'Tinham data de entrega?',
  850267489: 'Prazo adequado para problemas?',
  1772425129: 'Barema claro disponibilizado?',
  1059215749: 'Feedback do produto antes do próximo?',
  604995066: 'Feedback individual nas sessões?',
  1977331323: 'Feedback do grupo nas sessões?',
  1563830711: 'Pontualidade do tutor',
  1342862348: 'Tutor presente em todas as sessões?',
  1866953967: 'Sua participação nas sessões',
  1027414038: 'Seu esforço no componente',
  2095727270: 'Frequência às sessões',
  1521311979: 'Motivo (se frequência < 85%)',
  1989984345: 'Principais dificuldades',
  366620214: 'Observações / comentários',
};

const ROTULOS_CURTOS_POR_TITULO = new Map([
  ['qual disciplina voce deseja avaliar', 'Disciplina avaliada'],
  ['qual componente voce deseja avaliar', 'Componente PBL (MI)'],
  ['qual professor lecionou a disciplina', 'Professor(a)'],
  ['qual professor foi seu tutor', 'Tutor(a) do componente'],
  ['voce cursou essa disciplina alguma outra vez', 'Cursou outra vez?'],
  ['voce cursou este componente alguma outra vez', 'Cursou outra vez?'],
  ['o professor apresentou e discutiu o plano de ensino', 'Apresentou Plano de Ensino?'],
  ['o professor cumpriu a carga horaria da disciplina', 'Cumprimento da carga horária'],
  ['com relacao a pontualidade do professor', 'Pontualidade do professor'],
  ['com relacao a pontualidade do tutor', 'Pontualidade do tutor'],
  ['os enunciados (descricao) dos problemas', 'Enunciados claros e objetivos?'],
  ['os problemas contribuiram para estimular', 'Problemas estimularam soluções?'],
  ['todos os problemas continham a data de entrega', 'Tinham data de entrega?'],
  ['o prazo estipulado para o desenvolvimento', 'Prazo adequado para problemas?'],
  ['foi disponibilizado um barema', 'Barema claro disponibilizado?'],
  ['o tutor fornece feedback sobre o produto', 'Feedback do produto antes do próximo?'],
  ['o tutor fornece feedback sobre o desempenho individual', 'Feedback individual nas sessões?'],
  ['o tutor fornece feedback sobre o desempenho do grupo', 'Feedback do grupo nas sessões?'],
  ['todas as sessoes tutoriais foram realizadas com a presenca', 'Tutor presente em todas as sessões?'],
  ['o professor incentivou a participacao dos alunos', 'Incentivou participação?'],
  ['o professor responde as questoes e esclarece duvidas', 'Esclarece dúvidas em aula?'],
  ['como voce avalia as estrategias metodologicas', 'Didática / Metodologia'],
  ['o conteudo cobrado nas avaliacoes esta de acordo', 'Avaliações dentro do conteúdo?'],
  ['com relacao ao tempo destinado para a realizacao das avaliacoes', 'Tempo para fazer avaliações'],
  ['com relacao ao tempo que o professor usa para corrigir', 'Prazo de correção e entrega'],
  ['o professor discutiu', 'Discutiu resultados das provas?'],
  ['o numero de avaliacoes realizadas pelo professor', 'Quantidade de avaliações'],
  ['como voce classifica a sua participacao durante as aulas', 'Sua participação nas aulas'],
  ['como voce classifica a sua participacao durante as sessoes', 'Sua participação nas sessões'],
  ['durante a disciplina, voce considera que o seu esforco foi', 'Seu esforço na disciplina'],
  ['voce considera que o seu esforco neste componente foi', 'Seu esforço no componente'],
  ['qual o percentual das aulas que voce frequentou', 'Sua frequência às aulas'],
  ['qual o percentual de sessoes que voce frequentou', 'Frequência às sessões'],
  ['se respondeu entre 75% e 85% ou menor que 75%', 'Motivo (se frequência < 85%)'],
  ['quais foram as suas principais dificuldades', 'Principais dificuldades'],
  ['tem algum ponto que voce considera relevante', 'Observações / comentários'],
]);

function resolverRotuloCurto(entryId, titulo) {
  if (ROTULOS_CURTOS_ECOMP[entryId]) return ROTULOS_CURTOS_ECOMP[entryId];
  const n = normTxt(titulo).replace(/\s+/g, ' ');
  for (const [prefixo, rotulo] of ROTULOS_CURTOS_POR_TITULO) {
    if (n.includes(prefixo)) return rotulo;
  }
  return titulo;
}

function normTxt(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Atribui um tom visual estilo tag/pill de planilha para facilitar leitura rápida.
 */
export function classificarTomOpcao(valor) {
  const n = normTxt(valor);
  if (!n) return 'neutro';

  // Respostas claramente positivas
  if (
    n === 'sim' ||
    n === 'nenhuma' ||
    n === 'sempre' ||
    n === 'adequadas' ||
    n === 'suficiente' ||
    n === 'cumpre o horario' ||
    n.startsWith('nao, esta e a primeira vez') ||
    n.includes('acima de 95%') ||
    n.includes('antes da avaliacao seguinte') ||
    n === 'tres avaliacoes' ||
    n.startsWith('superior a tres')
  ) {
    return 'positivo';
  }

  // Intermediárias boas
  if (n === 'muitas vezes' || n.includes('entre 85% e 95%')) {
    return 'bom';
  }

  // Intermediárias / atenção
  if (
    n === 'poucas vezes' ||
    n.includes('entre 75% e 85%') ||
    n.includes('termina a aula depois') ||
    n.includes('termina a sessao depois') ||
    n.includes('inferior a tres')
  ) {
    return 'alerta';
  }

  // Negativas / críticas
  if (
    n === 'nao' ||
    n === 'nunca' ||
    n === 'inadequadas' ||
    n === 'insuficiente' ||
    n === 'chega atrasado' ||
    n.includes('antes do horario') ||
    n.includes('menos que 75%') ||
    n.includes('menor que 75%') ||
    n.includes('apos a avaliacao seguinte')
  ) {
    return 'negativo';
  }

  return 'neutro';
}

export function detectarPapelPergunta(titulo, tipo, opcoes) {
  if (tipo !== 'dropdown' && tipo !== 'radio') return 'pergunta';
  const t = normTxt(titulo);

  if (
    (t.includes('professor') || t.includes('docente') || t.includes('tutor')) &&
    (t.includes('qual professor') || t.includes('qual docente') || t.includes('lecionou') || t.includes('tutor')) &&
    opcoes.length >= 2
  ) {
    return 'professor';
  }

  if (
    (t.includes('disciplina') || t.includes('componente') || t.includes('materia')) &&
    (t.includes('qual disciplina') ||
      t.includes('deseja avaliar') ||
      t.includes('selecione a disciplina') ||
      t.includes('escolha a disciplina')) &&
    opcoes.length >= 2
  ) {
    return 'disciplina';
  }

  return 'pergunta';
}

/**
 * Extrai e normaliza um formulário público do Google Forms a partir do HTML bruto.
 */
export function extrairSchemaGoogleForm(html, urlOriginal = '') {
  const match = String(html ?? '').match(/var FB_PUBLIC_LOAD_DATA_ = (\[.*?\]);\s*<\/script>/s);
  if (!match) {
    throw new Error(
      'Não foi possível ler os campos do formulário. Verifique se o link é um Google Forms público (sem exigir login institucional).'
    );
  }

  const data = JSON.parse(match[1]);
  const info = data[1];
  const rawItems = Array.isArray(info?.[1]) ? info[1] : [];
  const titulo = String(info?.[8] ?? '').trim() || 'Formulário Google';
  const descricao = String(info?.[0] ?? '').trim();

  const actionMatch = String(html).match(/action="([^"]+formResponse[^"]*)"/);
  const fbzxMatch = String(html).match(/name="fbzx" value="([^"]+)"/);

  let urlAction = actionMatch?.[1] ?? '';
  if (!urlAction && urlOriginal) {
    urlAction = urlOriginal.replace(/\/viewform.*$/, '/formResponse');
  }
  const urlViewForm = urlAction
    ? urlAction.replace(/\/formResponse.*$/, '/viewform')
    : String(urlOriginal || '').split('?')[0];

  const formIdMatch = urlAction.match(/\/forms\/d\/e\/([^/]+)/);
  const id = formIdMatch?.[1] ?? `custom-${Date.now().toString(36)}`;

  let secaoAtual = 0;
  const secoesVistas = new Set([0]);
  const perguntas = [];
  let jaTemDisc = false;
  let jaTemProf = false;

  for (const item of rawItems) {
    const tipoNum = item?.[3];
    if (tipoNum === 8) {
      secaoAtual++;
      secoesVistas.add(secaoAtual);
      continue;
    }

    const tipoBruto = TIPO_GOOGLE[tipoNum];
    if (!tipoBruto) continue;

    const sub = Array.isArray(item?.[4]) ? item[4] : [];
    for (const campo of sub) {
      const entryId = campo?.[0];
      if (!entryId) continue;

      const tipo = tipoBruto === 'grid' ? 'radio' : tipoBruto;
      const rotuloLinha = tipoBruto === 'grid' ? String(campo?.[3] ?? '') : null;
      const tituloPergunta = rotuloLinha
        ? `${String(item?.[1] ?? '').trim()} — ${rotuloLinha}`
        : String(item?.[1] ?? '').trim();

      const opcoesBrutas = Array.isArray(campo?.[1]) ? campo[1] : [];
      let temOutro = false;
      const opcoes = [];

      for (const opt of opcoesBrutas) {
        if (opt?.[4] === 1) {
          temOutro = true;
          continue;
        }
        const valor = String(opt?.[0] ?? '').trim();
        if (!valor) continue;
        opcoes.push({
          valor,
          tom: tipo === 'scale' ? 'neutro' : classificarTomOpcao(valor),
        });
      }

      let papel = detectarPapelPergunta(tituloPergunta, tipo, opcoes);
      if (papel === 'disciplina') {
        if (jaTemDisc) papel = 'pergunta';
        else jaTemDisc = true;
      } else if (papel === 'professor') {
        if (jaTemProf) papel = 'pergunta';
        else jaTemProf = true;
      }
      const obrigatoria = Boolean(campo?.[2]);
      const limites =
        tipo === 'scale' && Array.isArray(campo?.[3])
          ? { minLabel: String(campo[3][0] ?? ''), maxLabel: String(campo[3][1] ?? '') }
          : null;

      perguntas.push({
        entryId: String(entryId),
        titulo: tituloPergunta,
        rotuloCurto: resolverRotuloCurto(entryId, tituloPergunta),
        descricao: String(item?.[2] ?? '').trim(),
        tipo,
        papel,
        obrigatoria,
        bulkSuportado: papel === 'pergunta',
        temOutro,
        limites,
        opcoes,
      });
    }
  }

  // Vincula regra condicional de frequência (< 85%) mesmo em formulários clonados com outros entryIds
  const pFreq = perguntas.find(
    (p) =>
      normTxt(p.titulo).includes('percentual das aulas que voce frequentou') ||
      normTxt(p.titulo).includes('percentual de sessoes que voce frequentou')
  );
  const pMotivo = perguntas.find((p) => normTxt(p.titulo).includes('entre 75% e 85% ou menor que 75%'));
  if (pFreq && pMotivo) {
    pMotivo.dependeDe = {
      entryId: pFreq.entryId,
      valores: ['Entre 75% e 85%', 'Menor que 75%'],
    };
  }

  if (!perguntas.length) {
    throw new Error('Nenhuma pergunta compatível encontrada neste Google Forms.');
  }

  const pageHistory = [...secoesVistas].sort((a, b) => a - b).join(',');

  return {
    id,
    titulo,
    descricao,
    urlViewForm,
    urlAction,
    fbzx: fbzxMatch?.[1] ?? '',
    pageHistory: pageHistory || '0',
    perguntas,
  };
}
