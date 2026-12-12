import { normalizarTexto } from '../../../shared/dom.js';
import { ORDEM_DIA, calcularTurno, horaValida, paraMinutos } from '../domain/time.js';

/** Rótulos dos tipos de disciplina exibidos nos filtros e badges. */
export const TIPOS = [
  { id: 'modulo_obrigatorio', nome: 'Módulo obrigatório' },
  { id: 'modulo_integrador', nome: 'Módulo integrador (MI)' },
  { id: 'disciplina_obrigatoria', nome: 'Disciplina obrigatória' },
  { id: 'optativa_profissionalizante', nome: 'Optativa profissionalizante' },
  { id: 'optativa_humanistica', nome: 'Optativa humanística' },
  { id: 'optativa_complementar', nome: 'Optativa complementar' },
  { id: 'tcc', nome: 'TCC' },
  { id: 'extensao', nome: 'Extensão' },
  { id: 'outro_curso', nome: 'Outro curso' },
  { id: 'nao_classificada', nome: 'Não classificada' },
];
export const NOME_TIPO = Object.fromEntries(TIPOS.map((t) => [t.id, t.nome]));

const PREFIXO_OBRIGATORIA = /^obrigat[óo]ria\s+do\s+/i;

const CATEGORIAS_OPTATIVAS = {
  'optativa profissionalizante': { curta: 'Opt. Profissionalizante', ordem: 100 },
  'optativa humanistica': { curta: 'Opt. Humanística', ordem: 101 },
  'optativa complementar': { curta: 'Opt. Complementar', ordem: 102 },
};

export function encurtarCategoria(texto) {
  const original = String(texto ?? '').trim();
  const chave = normalizarTexto(original);

  if (PREFIXO_OBRIGATORIA.test(original)) {
    const curta = original.replace(PREFIXO_OBRIGATORIA, '').trim();
    const numero = parseInt(curta, 10);
    return { curta, ordem: Number.isFinite(numero) ? numero : 50 };
  }
  if (CATEGORIAS_OPTATIVAS[chave]) return CATEGORIAS_OPTATIVAS[chave];
  if (chave.startsWith('optativa ')) {
    const resto = original.slice('optativa '.length);
    return { curta: `Opt. ${resto.charAt(0).toUpperCase()}${resto.slice(1)}`, ordem: 110 };
  }
  if (!chave || chave.startsWith('nao classificada')) return { curta: 'Não classificada', ordem: 200 };
  return { curta: original, ordem: 150 };
}

/**
 * Normaliza o campo `carga_horaria` do JSON (aceita número como 60 ou texto como "60h").
 * Retorna número inteiro em horas ou null quando ainda não informado.
 */
export function normalizarCargaHoraria(valor) {
  if (typeof valor === 'number' && Number.isFinite(valor) && valor > 0) {
    return Math.round(valor);
  }
  if (typeof valor === 'string') {
    const match = valor.trim().match(/^(\d+(?:[.,]\d+)?)/);
    if (match) {
      const num = Number(match[1].replace(',', '.'));
      if (Number.isFinite(num) && num > 0) return Math.round(num);
    }
  }
  return null;
}

/**
 * Remove entradas inválidas ("0 0", "¹", "² ³", textos de cabeçalho do SAGRES com ":")
 * e nomes repetidos na mesma turma.
 */
export function limparProfessores(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set();
  const resultado = [];

  for (const bruto of lista) {
    if (typeof bruto !== 'string') continue;
    const nome = bruto.replace(/\s+/g, ' ').trim();
    if (!nomeProfessorValido(nome)) continue;
    const chave = normalizarTexto(nome);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    resultado.push(nome);
  }
  return resultado;
}

function nomeProfessorValido(nome) {
  if (nome.length < 3 || nome.includes(':')) return false;
  const letras = nome.match(/\p{L}/gu)?.length ?? 0;
  return letras >= 3;
}

function normalizarHorario(h) {
  if (!h || !horaValida(h.inicio) || !horaValida(h.fim)) return null;
  const dia = String(h.dia ?? '').trim().toUpperCase();
  if (!(dia in ORDEM_DIA)) return null;

  const inicioMin = paraMinutos(h.inicio);
  const fimMin = paraMinutos(h.fim);
  if (fimMin <= inicioMin) return null;

  const local = typeof h.local === 'string' && h.local.trim() ? h.local.trim() : 'A definir';

  return {
    dia,
    inicio: h.inicio.trim().padStart(5, '0'),
    fim: h.fim.trim().padStart(5, '0'),
    inicioMin,
    fimMin,
    local,
    turno: calcularTurno(inicioMin),
  };
}

function normalizarTurma(turmaBruta, disciplina, indice, idsUsados) {
  const numero = String(turmaBruta?.numero ?? '').trim() || `Turma ${indice + 1}`;

  let id = `${disciplina.codigo}::${numero}`;
  if (idsUsados.has(id)) id = `${id}#${indice}`;
  idsUsados.add(id);

  const horarios = (Array.isArray(turmaBruta?.horarios) ? turmaBruta.horarios : [])
    .map(normalizarHorario)
    .filter(Boolean)
    .sort((a, b) => ORDEM_DIA[a.dia] - ORDEM_DIA[b.dia] || a.inicioMin - b.inicioMin);

  const professores = limparProfessores(turmaBruta?.professores);

  return {
    id,
    numero,
    professores,
    horarios,
    semHorario: horarios.length === 0,
    turnos: [...new Set(horarios.map((h) => h.turno))],
    cargaHoraria: normalizarCargaHoraria(turmaBruta?.carga_horaria) ?? disciplina.cargaHoraria,
    cargaSemanalMin: horarios.reduce((soma, h) => soma + (h.fimMin - h.inicioMin), 0),
    disciplina,
  };
}

/**
 * Matiz HSL estável por código da disciplina, mapeado sobre uma paleta
 * equilibrada nos temas claro e escuro.
 */
const MATIZES_ACADEMICOS = [210, 195, 162, 228, 26, 350, 178, 250, 38, 142, 14, 202];

function corDaDisciplina(codigo) {
  let hash = 0;
  for (const c of codigo) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return MATIZES_ACADEMICOS[hash % MATIZES_ACADEMICOS.length];
}

export function normalizarDisciplina(bruta, cargasHorarias = {}) {
  const codigo = String(bruta?.codigo ?? '').trim();
  if (!codigo) return null;

  const categoria = encurtarCategoria(bruta.categoria_exibicao);
  const disciplina = {
    codigo,
    nome: String(bruta.nome ?? codigo).trim(),
    tipo: bruta.tipo && NOME_TIPO[bruta.tipo] ? bruta.tipo : 'nao_classificada',
    semestre: Number.isInteger(bruta.semestre_obrigatorio) ? bruta.semestre_obrigatorio : null,
    cargaHoraria: normalizarCargaHoraria(bruta.carga_horaria) ?? normalizarCargaHoraria(cargasHorarias[codigo]),
    categoria: categoria.curta,
    categoriaOrdem: categoria.ordem,
    situacao: bruta.situacao_curricular ?? null,
    matiz: corDaDisciplina(codigo),
    turmas: [],
  };

  const idsUsados = new Set();
  const turmasBrutas = Array.isArray(bruta.turmas) ? bruta.turmas : [];
  disciplina.turmas = turmasBrutas.map((t, i) => normalizarTurma(t, disciplina, i, idsUsados));
  disciplina.turnos = [...new Set(disciplina.turmas.flatMap((t) => t.turnos))];
  disciplina.textoBusca = normalizarTexto(
    [codigo, disciplina.nome, ...disciplina.turmas.flatMap((t) => t.professores)].join(' ')
  );

  return disciplina;
}

export function normalizarDados(json, cargasHorarias = {}) {
  const lista = Array.isArray(json?.disciplinas) ? json.disciplinas : [];
  const vistos = new Set();

  const disciplinas = lista
    .map((item) => normalizarDisciplina(item, cargasHorarias))
    .filter((d) => d && d.turmas.length > 0 && !vistos.has(d.codigo) && vistos.add(d.codigo))
    .sort((a, b) => a.categoriaOrdem - b.categoriaOrdem || a.nome.localeCompare(b.nome, 'pt-BR'));

  return {
    meta: {
      curso: json?.curso ?? 'Curso',
      instituicao: json?.instituicao ?? '',
      periodo: json?.periodo ?? '',
      dataInicio: json?.data_inicio ?? null,
      dataFim: json?.data_fim ?? null,
    },
    disciplinas,
  };
}

/**
 * Normaliza uma disciplina de outro curso criada manualmente pelo estudante
 * para o mesmo formato das disciplinas oficiais (agenda, conflitos, sugestões e exportação).
 */
export function normalizarDisciplinaExterna(bruta) {
  const codigo = String(bruta?.codigo ?? '').trim().toUpperCase();
  const nome = String(bruta?.nome ?? '').trim();
  if (!codigo || !nome) return null;

  const cursoOrigem = String(bruta?.cursoOrigem ?? '').trim();
  const turmaNumero = String(bruta?.turmaNumero ?? '').trim() || 'T01';
  const professores = bruta?.professor ? [String(bruta.professor).trim()] : [];
  const horarios = Array.isArray(bruta?.horarios) ? bruta.horarios : [];

  const disciplina = normalizarDisciplina({
    codigo,
    nome,
    tipo: 'outro_curso',
    categoria_exibicao: 'Outro curso',
    carga_horaria: bruta?.cargaHoraria ?? null,
    turmas: [
      {
        numero: turmaNumero,
        professores,
        horarios,
      },
    ],
  });

  if (!disciplina) return null;

  disciplina.externa = true;
  disciplina.cursoOrigem = cursoOrigem;
  disciplina.categoria = 'Outro curso';
  disciplina.categoriaOrdem = 0;
  disciplina.textoBusca = normalizarTexto(
    [codigo, nome, cursoOrigem, ...disciplina.turmas.flatMap((t) => t.professores), 'outro curso'].join(' ')
  );

  return disciplina;
}
