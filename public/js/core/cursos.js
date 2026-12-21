/**
 * Registro central dos cursos da UEFS, paleta individual acessível (claro/escuro)
 * e persistência do curso selecionado no localStorage.
 */

const CHAVE_CURSO = 'uefs-tools:curso:v1';
const CHAVE_TEMA_CACHE = 'uefs-tools:curso-tema:v1';
const ID_STYLE_TEMA = 'curso-tema-css';
export const CURSO_PADRAO_ID = 'ecomp';

const EVENTO_CURSO = 'uefs-tools:curso-alterado';

const TEMA_ECOMP = {
  dot: '#004a8f',
  light: {
    brand: '#004a8f',
    hover: '#003a70',
    soft: '#ebf3fc',
    border: '#c4dcf7',
    text: '#004a8f',
    accent: '#1d6fd8',
    accentSoft: '#eff6ff',
  },
  dark: {
    brand: '#2563eb',
    hover: '#1d4ed8',
    soft: 'rgba(59, 130, 246, 0.15)',
    border: 'rgba(96, 165, 250, 0.32)',
    text: '#93c5fd',
    accent: '#60a5fa',
    accentSoft: 'rgba(59, 130, 246, 0.14)',
  },
};

/* ----------------------------- Geração de cores ----------------------------- */

function hslParaRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s /= 100;
  l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r;
  let g;
  let b;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function rgbParaHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function luminancia([r, g, b]) {
  const a = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
}

function contraste(c1, c2) {
  const l1 = luminancia(c1);
  const l2 = luminancia(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function misturar(fg, alpha, bg) {
  return [0, 1, 2].map((i) => Math.round(fg[i] * alpha + bg[i] * (1 - alpha)));
}

function buscarLuminosidadeMinima(h, s, alvo, minContraste, inicio) {
  let l = inicio;
  while (l > 10) {
    const rgb = hslParaRgb(h, s, l);
    if (contraste(rgb, alvo) >= minContraste) return { l, rgb };
    l -= 1;
  }
  return { l, rgb: hslParaRgb(h, s, l) };
}

/**
 * Gera tokens claro e escuro com contraste WCAG AA garantido (>= 4.5:1)
 * para botões com texto branco e rótulos sobre superfícies claras/escuras.
 */
function gerarTemaCurso(h, s) {
  const branco = [255, 255, 255];
  const fundoEscuro = [15, 23, 42];

  const brandL = buscarLuminosidadeMinima(h, s, branco, 5.2, 46);
  const hoverL = buscarLuminosidadeMinima(h, s, branco, 6.4, brandL.l - 4);
  const softL = hslParaRgb(h, Math.min(s, 68), 95);
  const borderL = hslParaRgb(h, Math.min(s, 52), 84);
  const accentL = hslParaRgb(h, Math.min(s + 8, 80), Math.min(brandL.l + 8, 46));
  const accentSoftL = hslParaRgb(h, Math.min(s, 72), 96);

  const brandD = buscarLuminosidadeMinima(h, Math.min(s + 8, 72), branco, 4.7, 50);
  const hoverD = buscarLuminosidadeMinima(h, Math.min(s + 8, 72), branco, 5.8, brandD.l - 4);
  const softRgbD = hslParaRgb(h, Math.min(s + 12, 80), 60);
  const borderRgbD = hslParaRgb(h, Math.min(s + 14, 82), 68);
  const softMisturado = misturar(softRgbD, 0.16, fundoEscuro);

  let textDL = 68;
  while (textDL < 88) {
    const rgb = hslParaRgb(h, Math.min(s + 14, 82), textDL);
    if (contraste(rgb, fundoEscuro) >= 6.4 && contraste(rgb, softMisturado) >= 5.2) break;
    textDL += 1;
  }
  const textD = hslParaRgb(h, Math.min(s + 14, 82), textDL);
  const accentD = hslParaRgb(h, Math.min(s + 16, 84), Math.max(textDL - 5, 62));

  return {
    dot: rgbParaHex(hslParaRgb(h, Math.min(s + 8, 76), 44)),
    light: {
      brand: rgbParaHex(brandL.rgb),
      hover: rgbParaHex(hoverL.rgb),
      soft: rgbParaHex(softL),
      border: rgbParaHex(borderL),
      text: rgbParaHex(brandL.rgb),
      accent: rgbParaHex(accentL),
      accentSoft: rgbParaHex(accentSoftL),
    },
    dark: {
      brand: rgbParaHex(brandD.rgb),
      hover: rgbParaHex(hoverD.rgb),
      soft: `rgba(${softRgbD.join(', ')}, 0.16)`,
      border: `rgba(${borderRgbD.join(', ')}, 0.34)`,
      text: rgbParaHex(textD),
      accent: rgbParaHex(accentD),
      accentSoft: `rgba(${softRgbD.join(', ')}, 0.14)`,
    },
  };
}

/* ----------------------------- Catálogo UEFS ----------------------------- */

const RECURSOS_VAZIOS = {
  grade: false,
  graduacao: false,
  materiais: false,
  avaliacao: false,
};

function definirCurso({
  id,
  nome,
  nomeCompleto = nome,
  url,
  matiz,
  saturacao,
  tema,
  aliases = [],
  marca = 'UEFS',
  curriculo = null,
  recursos = {},
}) {
  const recursosFinais = {
    ...RECURSOS_VAZIOS,
    ...recursos,
    ...(curriculo?.url && recursos.graduacao === undefined ? { graduacao: true } : {}),
  };

  return {
    id,
    nome,
    nomeCompleto,
    url,
    marca,
    aliases,
    curriculo,
    recursos: recursosFinais,
    tema: tema ?? gerarTemaCurso(matiz, saturacao),
  };
}

export const CURSOS_UEFS = [
  definirCurso({
    id: 'administracao',
    nome: 'Administração',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=19',
    matiz: 222,
    saturacao: 58,
    aliases: ['adm', 'gestao'],
    curriculo: {
      url: 'data/curriculo_administracao_2019_1.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'agronomia',
    nome: 'Agronomia',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=21',
    matiz: 94,
    saturacao: 48,
    aliases: ['agro', 'engenharia agronomica'],
    curriculo: {
      url: 'data/curriculo_agronomia_2019_1.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'biologia-bach',
    nome: 'Ciências Biológicas (Bacharelado)',
    nomeCompleto: 'Bacharelado em Ciências Biológicas',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=59',
    matiz: 138,
    saturacao: 44,
    aliases: ['bio', 'biologia', 'bacharelado'],
    curriculo: {
      url: 'data/curriculo_ciencias_biologicas_bach_2020_1.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'biologia-lic',
    nome: 'Ciências Biológicas (Licenciatura)',
    nomeCompleto: 'Licenciatura em Ciências Biológicas',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=58',
    matiz: 116,
    saturacao: 42,
    aliases: ['bio', 'biologia', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_ciencias_biologicas_lic_2021_2.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'contabeis',
    nome: 'Ciências Contábeis',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=23',
    matiz: 204,
    saturacao: 56,
    aliases: ['contabilidade', 'cc'],
    curriculo: {
      url: 'data/curriculo_ciencias_contabeis.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'economicas',
    nome: 'Ciências Econômicas',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=24',
    matiz: 196,
    saturacao: 54,
    aliases: ['economia', 'eco'],
    curriculo: {
      url: 'data/curriculo_ciencias_economicas.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'design',
    nome: 'Design',
    nomeCompleto: 'Bacharelado em Design',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=1',
    matiz: 312,
    saturacao: 56,
    aliases: ['des', 'design grafico', 'produto'],
    curriculo: {
      url: 'data/curriculo_design.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'direito',
    nome: 'Direito',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=60',
    matiz: 346,
    saturacao: 56,
    aliases: ['dir', 'juridico'],
    curriculo: {
      url: 'data/curriculo_direito.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'educacao-fisica-bach',
    nome: 'Educação Física (Bacharelado)',
    nomeCompleto: 'Bacharelado em Educação Física',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=24',
    matiz: 162,
    saturacao: 54,
    aliases: ['ed fisica', 'edf', 'bacharelado'],
    curriculo: {
      url: 'data/curriculo_educacao_fisica_bach.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'educacao-fisica',
    nome: 'Educação Física (Licenciatura)',
    nomeCompleto: 'Licenciatura em Educação Física',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=31',
    matiz: 14,
    saturacao: 62,
    aliases: ['ed fisica', 'edf', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_educacao_fisica_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'enfermagem',
    nome: 'Enfermagem',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=52',
    matiz: 176,
    saturacao: 58,
    aliases: ['enf', 'saude'],
    curriculo: {
      url: 'data/curriculo_enfermagem.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'eng-civil',
    nome: 'Engenharia Civil',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=32',
    matiz: 215,
    saturacao: 46,
    aliases: ['civil', 'eng civil', 'daec'],
    curriculo: {
      url: 'data/curriculo_engenharia_civil.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'ecomp',
    nome: 'Engenharia da Computação',
    nomeCompleto: 'Engenharia da Computação',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=41',
    tema: TEMA_ECOMP,
    marca: 'Ecomp',
    aliases: ['ecomp', 'computacao', 'engenharia de computacao', 'eng computacao'],
    curriculo: {
      url: 'data/curriculo_ecomp_073_2023.json',
      temArvore: true,
      urlOptativas: 'data/optativas_ecomp.json',
      urlOferta: 'data/horarios/disciplinas_uefs_2027_1.json',
    },
    recursos: {
      grade: true,
      graduacao: true,
      materiais: true,
      avaliacao: true,
    },
  }),
  definirCurso({
    id: 'eng-alimentos',
    nome: 'Engenharia de Alimentos',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=42',
    matiz: 30,
    saturacao: 60,
    aliases: ['alimentos', 'eng alimentos'],
    curriculo: {
      url: 'data/curriculo_engenharia_de_alimentos.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'farmacia',
    nome: 'Farmácia',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=55',
    matiz: 184,
    saturacao: 56,
    aliases: ['farm', 'farma'],
    curriculo: {
      url: 'data/curriculo_farmacia.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'filosofia-bach',
    nome: 'Filosofia (Bacharelado)',
    nomeCompleto: 'Bacharelado em Filosofia',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=44',
    matiz: 276,
    saturacao: 48,
    aliases: ['filo', 'filosofia', 'bacharelado'],
    curriculo: {
      url: 'data/curriculo_filosofia_bach.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'filosofia-lic',
    nome: 'Filosofia (Licenciatura)',
    nomeCompleto: 'Licenciatura em Filosofia',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=44',
    matiz: 286,
    saturacao: 46,
    aliases: ['filo', 'filosofia', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_filosofia_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'fisica-bach',
    nome: 'Física (Bacharelado)',
    nomeCompleto: 'Bacharelado em Física',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=22',
    matiz: 238,
    saturacao: 60,
    aliases: ['fis', 'fisica', 'bacharelado'],
    curriculo: {
      url: 'data/curriculo_fisica_bach.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'fisica-lic',
    nome: 'Física (Licenciatura)',
    nomeCompleto: 'Licenciatura em Física',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=22',
    matiz: 224,
    saturacao: 58,
    aliases: ['fis', 'fisica', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_fisica_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'geografia-bach',
    nome: 'Geografia (Bacharelado)',
    nomeCompleto: 'Bacharelado em Geografia',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=46',
    matiz: 76,
    saturacao: 46,
    aliases: ['geo', 'geografia', 'bacharelado'],
    curriculo: {
      url: 'data/curriculo_geografia_bach.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'geografia-lic',
    nome: 'Geografia (Licenciatura)',
    nomeCompleto: 'Licenciatura em Geografia',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=46',
    matiz: 88,
    saturacao: 44,
    aliases: ['geo', 'geografia', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_geografia_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'historia',
    nome: 'História (Licenciatura)',
    nomeCompleto: 'Licenciatura em História',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=45',
    matiz: 24,
    saturacao: 50,
    aliases: ['hist', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_historia_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'letras-espanhol',
    nome: 'Letras c/ Espanhol (Licenciatura)',
    nomeCompleto: 'Licenciatura em Letras c/ Espanhol',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=30',
    matiz: 354,
    saturacao: 50,
    aliases: ['letras', 'espanhol', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_letras_espanhol_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'letras-frances',
    nome: 'Letras c/ Francês (Licenciatura)',
    nomeCompleto: 'Licenciatura em Letras c/ Francês',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=29',
    matiz: 250,
    saturacao: 54,
    aliases: ['letras', 'frances', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_letras_frances_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'letras-ingles',
    nome: 'Letras c/ Inglês (Licenciatura)',
    nomeCompleto: 'Licenciatura em Letras c/ Inglês',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=28',
    matiz: 326,
    saturacao: 52,
    aliases: ['letras', 'ingles', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_letras_ingles_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'letras-vernaculas',
    nome: 'Letras Vernáculas (Licenciatura)',
    nomeCompleto: 'Licenciatura em Letras Vernáculas',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=27',
    matiz: 312,
    saturacao: 46,
    aliases: ['letras', 'vernaculas', 'portugues', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_letras_portuguesa_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'matematica',
    nome: 'Matemática (Licenciatura)',
    nomeCompleto: 'Licenciatura em Matemática',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=57',
    matiz: 228,
    saturacao: 68,
    aliases: ['mat', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_matematica_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'medicina',
    nome: 'Medicina',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=56',
    matiz: 168,
    saturacao: 54,
    aliases: ['med', 'saude'],
    curriculo: {
      url: 'data/curriculo_medicina.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'musica',
    nome: 'Música (Licenciatura)',
    nomeCompleto: 'Licenciatura em Música',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=53',
    matiz: 288,
    saturacao: 54,
    aliases: ['mus', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_musica_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'odontologia',
    nome: 'Odontologia',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=51',
    matiz: 192,
    saturacao: 60,
    aliases: ['odonto', 'saude'],
    curriculo: {
      url: 'data/curriculo_odontologia.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'pedagogia',
    nome: 'Pedagogia (Licenciatura)',
    nomeCompleto: 'Licenciatura em Pedagogia',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=54',
    matiz: 336,
    saturacao: 52,
    aliases: ['ped', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_pedagogia_lic.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'psicologia',
    nome: 'Psicologia',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=61',
    matiz: 262,
    saturacao: 52,
    aliases: ['psico', 'psi'],
    curriculo: {
      url: 'data/curriculo_psicologia.json',
      temArvore: false,
    },
  }),
  definirCurso({
    id: 'quimica',
    nome: 'Química (Licenciatura)',
    nomeCompleto: 'Licenciatura em Química',
    url: 'https://www.uefs.br/modules/conteudo/conteudo.php?conteudo=43',
    matiz: 300,
    saturacao: 46,
    aliases: ['qui', 'licenciatura'],
    curriculo: {
      url: 'data/curriculo_quimica_lic.json',
      temArvore: false,
    },
  }),
].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

const CURSOS_POR_ID = new Map(CURSOS_UEFS.map((c) => [c.id, c]));

/* ----------------------------- Busca e utilidades ----------------------------- */

export function normalizarTextoBusca(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filtrarCursos(termo) {
  const q = normalizarTextoBusca(termo);
  if (!q) return CURSOS_UEFS;
  const termos = q.split(/\s+/).filter(Boolean);
  return CURSOS_UEFS.filter((curso) => {
    const alvo = normalizarTextoBusca(
      [curso.nome, curso.nomeCompleto, ...curso.aliases].join(' ')
    );
    return termos.every((t) => alvo.includes(t));
  });
}

export function obterCursoPorId(id) {
  return CURSOS_POR_ID.get(id) ?? CURSOS_POR_ID.get(CURSO_PADRAO_ID) ?? CURSOS_UEFS[0];
}

export function obterCursoAtivoId() {
  try {
    const salvo = localStorage.getItem(CHAVE_CURSO);
    if (salvo && CURSOS_POR_ID.has(salvo)) return salvo;
  } catch {
    // localStorage indisponível
  }
  return CURSO_PADRAO_ID;
}

export function obterCursoAtivo() {
  return obterCursoPorId(obterCursoAtivoId());
}

export function obterNomeMarca(curso = obterCursoAtivo()) {
  return curso.marca === 'Ecomp' ? 'Ecomp' : 'UEFS';
}

export function obterTituloCompletoMarca(curso = obterCursoAtivo()) {
  return `${obterNomeMarca(curso)} Tools`;
}

export function cursoTemRecurso(curso, recurso) {
  return Boolean(curso?.recursos?.[recurso]);
}

/* ----------------------------- Aplicação do tema ----------------------------- */

function gerarCssBlocoTema(tokens) {
  return [
    `--brand: ${tokens.brand}`,
    `--brand-hover: ${tokens.hover}`,
    `--brand-soft: ${tokens.soft}`,
    `--brand-border: ${tokens.border}`,
    `--brand-text: ${tokens.text}`,
    `--accent: ${tokens.accent}`,
    `--accent-soft: ${tokens.accentSoft}`,
  ].join('; ');
}

function garantirStyleTema() {
  let styleEl = document.getElementById(ID_STYLE_TEMA);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = ID_STYLE_TEMA;
    document.head.appendChild(styleEl);
  }
  return styleEl;
}

function atualizarMetaThemeColor(curso) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const escuro = document.documentElement.dataset.theme === 'dark';
  meta.setAttribute('content', escuro ? '#0f172a' : curso.tema.light.brand);
}

export function aplicarTemaCurso(curso = obterCursoAtivo(), { cachear = true } = {}) {
  const styleEl = garantirStyleTema();
  document.documentElement.dataset.curso = curso.id;

  if (curso.id === CURSO_PADRAO_ID) {
    styleEl.textContent = '';
  } else {
    styleEl.textContent =
      `:root { ${gerarCssBlocoTema(curso.tema.light)}; }\n` +
      `html[data-theme='dark'] { ${gerarCssBlocoTema(curso.tema.dark)}; }`;
  }

  atualizarMetaThemeColor(curso);

  if (cachear) {
    try {
      localStorage.setItem(
        CHAVE_TEMA_CACHE,
        JSON.stringify({ id: curso.id, light: curso.tema.light, dark: curso.tema.dark })
      );
    } catch {
      // ignora erro de quota/privacidade
    }
  }
}

export function salvarCursoAtivo(cursoId) {
  const curso = obterCursoPorId(cursoId);
  try {
    localStorage.setItem(CHAVE_CURSO, curso.id);
  } catch {
    // ignora erro de quota/privacidade
  }
  aplicarTemaCurso(curso);
  window.dispatchEvent(new CustomEvent(EVENTO_CURSO, { detail: { curso } }));
  return curso;
}

let inicializado = false;

export function iniciarCurso() {
  aplicarTemaCurso(obterCursoAtivo());
  if (inicializado) return;
  inicializado = true;

  window.addEventListener('storage', (e) => {
    if (e.key === CHAVE_CURSO) {
      const curso = obterCursoAtivo();
      aplicarTemaCurso(curso);
      window.dispatchEvent(new CustomEvent(EVENTO_CURSO, { detail: { curso } }));
    }
  });
}

export function aoMudarCurso(callback) {
  const handler = (e) => callback(e.detail?.curso ?? obterCursoAtivo());
  window.addEventListener(EVENTO_CURSO, handler);
  return () => window.removeEventListener(EVENTO_CURSO, handler);
}
