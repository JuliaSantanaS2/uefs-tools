import { normalizarTexto } from '../../../shared/dom.js';

export const CATEGORIAS_MATERIAL = [
  { id: 'todos', nome: 'Todos' },
  { id: 'prova', nome: 'Provas' },
  { id: 'atividade', nome: 'Atividades' },
  { id: 'livro', nome: 'Livros' },
  { id: 'problema_mi', nome: 'Problemas (MI)' },
  { id: 'gabarito', nome: 'Gabaritos' },
  { id: 'material', nome: 'Materiais' },
  { id: 'outro', nome: 'Outros' },
];

export const ROTULO_CATEGORIA = {
  prova: 'Prova',
  atividade: 'Atividade',
  livro: 'Livro',
  problema_mi: 'Problema MI',
  gabarito: 'Gabarito',
  material: 'Material',
  outro: 'Geral',
};

const PALAVRAS_MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para', 'com', 'a', 'o', 'as', 'os', 'à', 'ao']);
const SIGLAS_MAIUSCULAS = new Set(['MI', 'PBL', 'SD', 'SO', 'BD', 'IA', 'PDS', 'TCC', 'UCE', 'UEFS', 'ECOMP', 'PDF', 'I', 'II', 'III', 'IV', 'V']);

export function formatarNomeDisciplina(bruto) {
  const limpo = String(bruto ?? '').trim().replace(/\s+/g, ' ');
  if (!limpo) return 'Materiais Gerais';

  const palavras = limpo.split(' ');
  return palavras
    .map((palavra, idx) => {
      const upper = palavra.toUpperCase();
      if (SIGLAS_MAIUSCULAS.has(upper) || (upper === 'E' && idx === palavras.length - 1)) return upper;
      const lower = palavra.toLowerCase();
      if (idx > 0 && PALAVRAS_MINUSCULAS.has(lower)) return lower;
      if (lower.includes('-')) {
        return lower
          .split('-')
          .map((p) => (SIGLAS_MAIUSCULAS.has(p.toUpperCase()) ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1)))
          .join('-');
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function formatarTamanho(bytes) {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1).replace('.', ',')} MB`;
}

function extrairSemestre(primeiroSegmento) {
  const limpo = String(primeiroSegmento ?? '').trim();
  if (!limpo) return { rotulo: 'Geral', ordem: 0, ehGeral: true };

  const m = limpo.match(/(\d+)\s*[°º]?\s*sem/i);
  if (m) {
    const num = Number(m[1]);
    return { rotulo: `${num}º semestre`, ordem: num, ehGeral: false };
  }
  return { rotulo: formatarNomeDisciplina(limpo), ordem: 90, ehGeral: false };
}

function classificarCategoria(nome, subpasta, disciplina, mimeType = '') {
  const texto = normalizarTexto(`${subpasta} ${nome}`).replace(/[_\-./]+/g, ' ');
  const discNorm = normalizarTexto(disciplina).replace(/[_\-./]+/g, ' ');
  const ext = String(nome ?? '').split('.').pop()?.toLowerCase() ?? '';

  const ehGabarito = /\b(gabarito|resolucao|solucao|respostas?)\b/.test(texto);

  if (/\b(probl\w*|pbls?|sessao)\b/.test(texto) || (discNorm.startsWith('mi ') && /\b(problema|probl)\b/.test(texto))) {
    return { categoria: 'problema_mi', ehGabarito };
  }
  if (/\b(prova|provas|avalia\w*|exame|teste|p[1-4]|2a?\s*chamada|segunda\s*chamada|reposi\w*|final)\b/.test(texto)) {
    return { categoria: 'prova', ehGabarito };
  }
  if (/\b(lista|listas|ativid\w*|exerc\w*|tarefa|trabalho|pratica|lab\w*|quest\w*|roteiro)\b/.test(texto)) {
    return { categoria: 'atividade', ehGabarito };
  }
  if (/\b(livro|livros|bibliografia|ebook|capitulo|tenenbaum|tanenbaum|demana|stewart|halliday|sadiku|boylestad|cormen)\b/.test(texto)) {
    return { categoria: 'livro', ehGabarito };
  }
  if (
    /\b(slides?\w*|apostila|resumo|estudo|estudos|aula|aulas|nota|notas|ementa|guia|manual|referencia|material|materiais|dicas?|videos?|linn?ks?|pdfs?)\b/.test(texto) ||
    ['ppt', 'pptx', 'odp'].includes(ext) ||
    mimeType === 'application/vnd.google-apps.presentation'
  ) {
    return { categoria: 'material', ehGabarito };
  }
  if (ehGabarito) {
    return { categoria: 'gabarito', ehGabarito: true };
  }
  return { categoria: 'outro', ehGabarito: false };
}

function extrairPeriodo(nome, subpasta) {
  const texto = `${subpasta} ${nome}`;
  const m = texto.match(/\b(20\d{2}\.[12])\b/);
  return m ? m[1] : '';
}

function limparNomeExibicao(nome) {
  return String(nome ?? '').trim().replace(/\s+/g, ' ').replace(/\s+\.([a-z0-9]{2,5})$/i, '.$1');
}

/**
 * Normaliza e classifica todos os itens retornados pelo Google Drive (Apps Script),
 * padronizando nomes, semestres, disciplinas, categorias e índice de busca.
 */
export function normalizarAcervo(payload) {
  const itensBrutos = Array.isArray(payload?.itens) ? payload.itens : [];

  const itens = itensBrutos.map((raw, idx) => {
    const caminho = Array.isArray(raw.caminho)
      ? raw.caminho.map((p) => String(p ?? '').trim()).filter(Boolean)
      : [];

    const sem = extrairSemestre(caminho[0]);
    const ehGeral = caminho.length === 0;
    const disciplina = ehGeral ? 'Materiais Gerais' : formatarNomeDisciplina(caminho[1] || caminho[0]);
    const subpasta = caminho.length > 2 ? caminho.slice(2).join(' / ') : '';
    const nome = limparNomeExibicao(raw.nome || `Arquivo ${idx + 1}`);
    const { categoria, ehGabarito } = classificarCategoria(nome, subpasta, disciplina, raw.mimeType);
    const periodo = extrairPeriodo(nome, subpasta);

    const textoBusca = normalizarTexto(
      [
        nome,
        disciplina,
        sem.rotulo,
        subpasta,
        ROTULO_CATEGORIA[categoria],
        ehGabarito ? 'gabarito' : '',
        periodo,
      ]
        .filter(Boolean)
        .join(' ')
    );

    return {
      id: String(raw.id ?? `item-${idx}`),
      nome,
      mimeType: raw.mimeType ?? '',
      tamanho: Number(raw.tamanho) || 0,
      tamanhoFormatado: formatarTamanho(Number(raw.tamanho) || 0),
      modificadoEm: raw.modificadoEm ?? null,
      caminho,
      ehGeral,
      semestre: sem.rotulo,
      semestreOrdem: sem.ordem,
      disciplina,
      subpasta,
      categoria,
      categoriaNome: ROTULO_CATEGORIA[categoria] ?? 'Geral',
      ehGabarito,
      periodo,
      urlVisualizar: raw.urlVisualizar || '',
      urlPreview: raw.urlPreview || '',
      urlDownload: raw.urlDownload || '',
      textoBusca,
    };
  });

  itens.sort(
    (a, b) =>
      a.semestreOrdem - b.semestreOrdem ||
      a.disciplina.localeCompare(b.disciplina, 'pt-BR') ||
      a.subpasta.localeCompare(b.subpasta, 'pt-BR') ||
      a.nome.localeCompare(b.nome, 'pt-BR')
  );

  return {
    atualizadoEm: payload?.atualizadoEm ?? null,
    pastaRaiz: payload?.pastaRaiz ?? null,
    itens,
  };
}
