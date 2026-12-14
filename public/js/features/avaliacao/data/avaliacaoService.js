import { normalizarDados } from '../../grade/data/normalizer.js';

const URL_SCHEMA_TEORICAS = 'data/avaliacao_ecomp_schema.json';
const URL_SCHEMA_MI = 'data/avaliacao_mi_schema.json';
const URL_OFERTA = 'data/disciplinas_uefs_2026_2.json';
const URL_CARGAS = 'data/cargas_horarias.json';
const URL_CURRICULO = 'data/curriculo_ecomp_073_2023.json';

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

    const reqCurriculo = fetch(URL_CURRICULO)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    cacheBase = Promise.all([reqTeoricas, reqMi, reqOferta, reqCargas, reqCurriculo])
      .then(([schemaTeoricas, schemaMi, ofertaBruta, cargas, curriculo]) => {
        const oferta = ofertaBruta ? normalizarDados(ofertaBruta, cargas) : null;
        return {
          schemaOficial: schemaTeoricas,
          schemaTeoricas,
          schemaMi,
          oferta,
          curriculo,
        };
      })
      .catch((erro) => {
        cacheBase = null;
        throw erro;
      });
  }
  return cacheBase;
}
