import { normalizarDados } from './normalizer.js';

const URL_DADOS = 'data/disciplinas_uefs_2026_2.json';
const URL_CARGAS = 'data/cargas_horarias.json';

let cache = null;

/**
 * Carrega e normaliza o JSON do semestre atual junto com o catálogo fixo
 * de cargas horárias (reaproveitado entre semestres).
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

    cache = Promise.all([reqSemestre, reqCargas])
      .then(([json, cargasHorarias]) => {
        const dados = normalizarDados(json, cargasHorarias);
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
