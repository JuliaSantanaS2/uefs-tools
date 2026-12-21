import { normalizarDados } from '../../../shared/ofertaNormalizer.js';

const URL_SCHEMA_TEORICAS = 'data/avaliacao_ecomp_schema.json';
const URL_SCHEMA_MI = 'data/avaliacao_mi_schema.json';
const URL_OFERTA = 'data/horarios/disciplinas_uefs_2026_2.json';
const URL_CARGAS = 'data/cargas_horarias.json';

let cacheBase = null;

export function carregarBaseAvaliacao() {
  if (!cacheBase) {
    const reqTeoricas = fetch(URL_SCHEMA_TEORICAS).then((r) => {
      if (!r.ok) throw new Error(`Falha ao carregar formulário de teóricas (HTTP ${r.status}).`);
      return r.json();
    });

    const reqMi = fetch(URL_SCHEMA_MI).then((r) => {
      if (!r.ok) throw new Error(`Falha ao carregar formulário de PBL/MI (HTTP ${r.status}).`);
      return r.json();
    });

    const reqOferta = fetch(URL_OFERTA)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    const reqCargas = fetch(URL_CARGAS)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.cargas_horarias ?? {})
      .catch(() => ({}));

    cacheBase = Promise.all([reqTeoricas, reqMi, reqOferta, reqCargas])
      .then(([schemaTeoricas, schemaMi, ofertaBruta, cargas]) => {
        const oferta = ofertaBruta ? normalizarDados(ofertaBruta, cargas) : null;
        return {
          schemaOficial: schemaTeoricas,
          schemaTeoricas,
          schemaMi,
          oferta,
        };
      })
      .catch((erro) => {
        cacheBase = null;
        throw erro;
      });
  }
  return cacheBase;
}
