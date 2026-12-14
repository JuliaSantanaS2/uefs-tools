const URL_CURRICULO = 'data/curriculo_ecomp_073_2023.json';
const URL_OPTATIVAS = 'data/optativas_ecomp.json';
const URL_OFERTA = 'data/horarios/disciplinas_uefs_2027_1.json';

let cache = null;

/**
 * Carrega o currículo oficial (Resolução 073/2023) e monta o catálogo completo
 * de optativas/UCE combinando o catálogo do curso com as disciplinas ofertadas.
 */
export function carregarCurriculo() {
  if (!cache) {
    const reqCurriculo = fetch(URL_CURRICULO).then((resp) => {
      if (!resp.ok) throw new Error(`Falha ao carregar currículo (HTTP ${resp.status})`);
      return resp.json();
    });

    const reqOptativas = fetch(URL_OPTATIVAS)
      .then((resp) => (resp.ok ? resp.json() : null))
      .catch(() => null);

    const reqOferta = fetch(URL_OFERTA)
      .then((resp) => (resp.ok ? resp.json() : null))
      .catch(() => null);

    cache = Promise.all([reqCurriculo, reqOptativas, reqOferta])
      .then(([curriculo, optativasBase, oferta]) => {
        const catalogoOptativas = montarCatalogoOptativas(optativasBase, oferta);
        return { curriculo, catalogoOptativas };
      })
      .catch((erro) => {
        cache = null;
        throw erro;
      });
  }
  return cache;
}

export function montarCatalogoOptativas(optativasBase, oferta) {
  const porCodigo = new Map();

  for (const item of optativasBase?.optativas ?? []) {
    if (!item.codigo || !item.grupo) continue;
    porCodigo.set(item.codigo, {
      codigo: item.codigo,
      nome: item.nome,
      cargaHoraria: item.cargaHoraria ?? 60,
      grupo: item.grupo,
    });
  }

  for (const d of oferta?.disciplinas ?? []) {
    if (!d.codigo || porCodigo.has(d.codigo)) continue;
    let grupo = null;
    if (d.tipo === 'optativa_profissionalizante') grupo = 'OPT_PROF';
    else if (d.tipo === 'optativa_humanistica') grupo = 'OPT_HUM';
    else if (d.tipo === 'optativa_complementar') grupo = 'OPT_COMP';
    else if (d.tipo === 'extensao' && d.codigo.startsWith('UCE')) grupo = 'EXT';
    if (!grupo) continue;

    porCodigo.set(d.codigo, {
      codigo: d.codigo,
      nome: d.nome,
      cargaHoraria: d.carga_horaria ?? 60,
      grupo,
    });
  }

  const grupos = {
    OPT_PROF: [],
    OPT_HUM: [],
    OPT_COMP: [],
    EXT: [],
    TODAS: [],
  };

  for (const item of porCodigo.values()) {
    if (grupos[item.grupo]) grupos[item.grupo].push(item);
    grupos.TODAS.push(item);
  }

  for (const k of Object.keys(grupos)) {
    grupos[k].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  return grupos;
}
