import { normalizarDados } from './normalizer.js';

const URL_DADOS = 'data/horarios/disciplinas_uefs_2027_1.json';
const URL_CARGAS = 'data/cargas_horarias.json';
const URL_CURRICULO = 'data/curriculo_ecomp_073_2023.json';

let cache = null;

/**
 * Carrega e normaliza o JSON do semestre atual junto com o catálogo fixo
 * de cargas horárias e o currículo da graduação (para sincronização opcional).
 */
export function carregarDados() {
  if (!cache) {
    const reqSemestre = fetch(URL_DADOS).then((resp) => {
      if (!resp.ok) throw new Error(`Falha ao carregar disciplinas (HTTP ${resp.status})`);
      return resp.json();
    });

    const reqCargas = fetch(URL_CARGAS)
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((json) => json?.cargas_horarias ?? {})
      .catch(() => ({}));

    const reqCurriculo = fetch(URL_CURRICULO)
      .then((resp) => (resp.ok ? resp.json() : null))
      .catch(() => null);

    cache = Promise.all([reqSemestre, reqCargas, reqCurriculo])
      .then(([json, cargasHorarias, curriculo]) => {
        const dados = normalizarDados(json, cargasHorarias);
        dados.curriculo = curriculo;
        dados.turmasPorId = new Map(
          dados.disciplinas.flatMap((d) => d.turmas.map((t) => [t.id, t]))
        );
        dados.disciplinasPorCodigo = new Map(dados.disciplinas.map((d) => [d.codigo, d]));
        return dados;
      })
      .catch((erro) => {
        cache = null;
        throw erro;
      });
  }
  return cache;
}
