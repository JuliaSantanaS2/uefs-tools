import { normalizarCurriculo } from '../domain/curriculoSchema.js';

const URL_CURRICULO_ECOMP = 'data/curriculo_ecomp_073_2023.json';
const URL_OPTATIVAS_ECOMP = 'data/optativas_ecomp.json';
const URL_OFERTA_ECOMP = 'data/horarios/disciplinas_uefs_2027_1.json';

const cachePorCurso = new Map();

/**
 * Carrega o currículo do curso informado (normalizado para suportar cursos
 * com árvore de dependências e cursos apenas com planejamento por semestres).
 */
export function carregarCurriculo(curso) {
  const cursoId = curso?.id || 'ecomp';
  const cfg = curso?.curriculo;
  const urlCurriculo = cfg?.url || (cursoId === 'ecomp' ? URL_CURRICULO_ECOMP : null);

  if (!urlCurriculo) {
    return Promise.reject(new Error(`Currículo não configurado para ${curso?.nome || cursoId}.`));
  }

  const chaveCache = `${cursoId}:${urlCurriculo}`;
  if (!cachePorCurso.has(chaveCache)) {
    const urlOptativas = cfg?.urlOptativas ?? (cursoId === 'ecomp' ? URL_OPTATIVAS_ECOMP : null);
    const urlOferta = cfg?.urlOferta ?? (cursoId === 'ecomp' ? URL_OFERTA_ECOMP : null);

    const reqCurriculo = fetch(urlCurriculo).then((resp) => {
      if (!resp.ok) throw new Error(`Falha ao carregar currículo (HTTP ${resp.status})`);
      return resp.json();
    });

    const reqOptativas = urlOptativas
      ? fetch(urlOptativas)
          .then((resp) => (resp.ok ? resp.json() : null))
          .catch(() => null)
      : Promise.resolve(null);

    const reqOferta = urlOferta
      ? fetch(urlOferta)
          .then((resp) => (resp.ok ? resp.json() : null))
          .catch(() => null)
      : Promise.resolve(null);

    const promessa = Promise.all([reqCurriculo, reqOptativas, reqOferta])
      .then(([curriculoBruto, optativasBase, oferta]) => {
        const curriculo = normalizarCurriculo(curriculoBruto, curso);
        const catalogoOptativas = montarCatalogoOptativas(optativasBase, oferta);
        return { curriculo, catalogoOptativas };
      })
      .catch((erro) => {
        cachePorCurso.delete(chaveCache);
        throw erro;
      });

    cachePorCurso.set(chaveCache, promessa);
  }

  return cachePorCurso.get(chaveCache);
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
