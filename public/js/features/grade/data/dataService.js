import { normalizarDados } from './normalizer.js';
import { carregarSemestreAtivo } from './storage.js';

export const HORARIOS_DISPONIVEIS = [
  {
    id: '2026.2',
    rotulo: '2026.2',
    url: 'data/horarios/disciplinas_uefs_2026_2.json',
  },
  {
    id: '2027.1',
    rotulo: '2027.1',
    url: 'data/horarios/disciplinas_uefs_2027_1.json',
  },
];

// Mantém 2026.2 como padrão até o fim da avaliação docente (16/12/2026); a partir de 17/12/2026, assume 2027.1.
const DATA_VIRADA_2027_1 = new Date('2026-12-17T00:00:00-03:00');

const URL_CARGAS = 'data/cargas_horarias.json';
const URL_CURRICULO = 'data/curriculo_ecomp_073_2023.json';

const cachePorSemestre = new Map();
let cacheCargas = null;
let cacheCurriculo = null;

export function obterSemestrePadrao(agora = new Date()) {
  return agora >= DATA_VIRADA_2027_1 ? '2027.1' : '2026.2';
}

export function obterSemestreAtivoGrade() {
  const salvo = carregarSemestreAtivo();
  if (salvo && HORARIOS_DISPONIVEIS.some((h) => h.id === salvo)) {
    return salvo;
  }
  return obterSemestrePadrao();
}

function carregarCargas() {
  if (!cacheCargas) {
    cacheCargas = fetch(URL_CARGAS)
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((json) => json?.cargas_horarias ?? {})
      .catch(() => ({}));
  }
  return cacheCargas;
}

function carregarCurriculoBase() {
  if (!cacheCurriculo) {
    cacheCurriculo = fetch(URL_CURRICULO)
      .then((resp) => (resp.ok ? resp.json() : null))
      .catch(() => null);
  }
  return cacheCurriculo;
}

/**
 * Carrega e normaliza o JSON do semestre escolhido junto com o catálogo fixo
 * de cargas horárias e o currículo da graduação (para sincronização opcional).
 */
export function carregarDados(semestreId = obterSemestreAtivoGrade()) {
  const horario =
    HORARIOS_DISPONIVEIS.find((h) => h.id === semestreId) ??
    HORARIOS_DISPONIVEIS.find((h) => h.id === obterSemestrePadrao()) ??
    HORARIOS_DISPONIVEIS[0];

  if (!cachePorSemestre.has(horario.id)) {
    const reqSemestre = fetch(horario.url).then((resp) => {
      if (!resp.ok) throw new Error(`Falha ao carregar disciplinas (HTTP ${resp.status})`);
      return resp.json();
    });

    const promise = Promise.all([reqSemestre, carregarCargas(), carregarCurriculoBase()])
      .then(([json, cargasHorarias, curriculo]) => {
        const dados = normalizarDados(json, cargasHorarias);
        dados.semestreId = horario.id;
        dados.curriculo = curriculo;
        dados.turmasPorId = new Map(
          dados.disciplinas.flatMap((d) => d.turmas.map((t) => [t.id, t]))
        );
        dados.disciplinasPorCodigo = new Map(dados.disciplinas.map((d) => [d.codigo, d]));
        return dados;
      })
      .catch((erro) => {
        cachePorSemestre.delete(horario.id);
        throw erro;
      });

    cachePorSemestre.set(horario.id, promise);
  }
  return cachePorSemestre.get(horario.id);
}
