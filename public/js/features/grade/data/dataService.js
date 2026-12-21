import { CURSO_PADRAO_ID } from '../../../core/cursos.js';
import { compararPeriodosDesc } from '../domain/horarioSchema.js';
import {
  buscarHorarioRemoto,
  listarSemestresRemotos,
} from './horariosRemotoService.js';
import { normalizarDados } from './normalizer.js';
import {
  carregarHorariosLocais,
  carregarSemestreAtivo,
  lerSemestreSessao,
} from './storage.js';

export const HORARIOS_DISPONIVEIS = [
  {
    id: '2027.1',
    rotulo: '2027.1',
    url: 'data/horarios/disciplinas_uefs_2027_1.json',
  },
  {
    id: '2026.2',
    rotulo: '2026.2',
    url: 'data/horarios/disciplinas_uefs_2026_2.json',
  },
];

const URL_CARGAS = 'data/cargas_horarias.json';
const URL_CURRICULO = 'data/curriculo_ecomp_073_2023.json';

const cacheOficialPorSemestre = new Map();
let cacheCargas = null;
let cacheCurriculo = null;

function obterHorariosOficiaisDoCurso(cursoId) {
  if (cursoId === CURSO_PADRAO_ID) return HORARIOS_DISPONIVEIS;
  return [];
}

export function obterSemestrePadrao() {
  return HORARIOS_DISPONIVEIS[0].id;
}

export function obterSemestreAtivoGrade() {
  const salvo = carregarSemestreAtivo(CURSO_PADRAO_ID);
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

function finalizarDados(json, { cargasHorarias, curriculo, cursoId, metaExtra }) {
  const dados = normalizarDados(json, cargasHorarias);
  dados.cursoId = cursoId;
  dados.semestreId = metaExtra.periodo;
  dados.curriculo = curriculo;
  dados.rawPayload = json;
  dados.meta = {
    ...dados.meta,
    periodo: metaExtra.periodo,
    fonte: metaExtra.fonte, // 'oficial' | 'comunidade' | 'local'
    versao: metaExtra.versao ?? null,
    atualizadoEm: metaExtra.atualizadoEm ?? null,
    nota: metaExtra.nota ?? '',
    temOficial: Boolean(metaExtra.temOficial),
    publicadoRemotamente: Boolean(metaExtra.publicadoRemotamente),
  };
  dados.turmasPorId = new Map(
    dados.disciplinas.flatMap((d) => d.turmas.map((t) => [t.id, t]))
  );
  dados.disciplinasPorCodigo = new Map(dados.disciplinas.map((d) => [d.codigo, d]));
  return dados;
}

async function carregarJsonOficial(horario) {
  if (!cacheOficialPorSemestre.has(horario.id)) {
    const req = fetch(horario.url)
      .then((resp) => {
        if (!resp.ok) throw new Error(`Falha ao carregar disciplinas (HTTP ${resp.status})`);
        return resp.json();
      })
      .catch((erro) => {
        cacheOficialPorSemestre.delete(horario.id);
        throw erro;
      });
    cacheOficialPorSemestre.set(horario.id, req);
  }
  return cacheOficialPorSemestre.get(horario.id);
}

/**
 * Lista todos os semestres disponíveis para um curso (oficiais + Drive/API + locais),
 * sempre ordenados do mais atual para o mais antigo.
 */
export async function listarSemestresDoCurso(curso, { forcarRemoto = false } = {}) {
  const mapa = new Map();

  for (const h of obterHorariosOficiaisDoCurso(curso.id)) {
    mapa.set(h.id, {
      id: h.id,
      rotulo: h.rotulo,
      fonte: 'oficial',
      temOficial: true,
      urlOficial: h.url,
      versao: null,
      atualizadoEm: null,
      nota: '',
    });
  }

  const remotos = await listarSemestresRemotos(curso.id, { forcar: forcarRemoto });
  for (const r of remotos) {
    const id = String(r.periodo || '').trim().toUpperCase();
    if (!id) continue;
    const prev = mapa.get(id);
    mapa.set(id, {
      id,
      rotulo: id,
      fonte: 'comunidade',
      temOficial: Boolean(prev?.temOficial),
      urlOficial: prev?.urlOficial ?? null,
      versao: Number(r.versao || 1),
      atualizadoEm: r.atualizadoEm || null,
      nota: r.nota || '',
      origem: r.origem || 'comunidade',
      publicadoRemotamente: true,
    });
  }

  const locais = carregarHorariosLocais(curso.id);
  for (const [periodo, reg] of Object.entries(locais)) {
    if (!reg?.payload) continue;
    const id = String(periodo).trim().toUpperCase();
    const prev = mapa.get(id);
    const localMaisNovoQueRemoto =
      !prev ||
      prev.fonte !== 'comunidade' ||
      !reg.publicadoRemotamente ||
      Number(reg.versao || 1) >= Number(prev.versao || 0);

    if (localMaisNovoQueRemoto) {
      mapa.set(id, {
        id,
        rotulo: id,
        fonte: reg.publicadoRemotamente ? 'comunidade' : 'local',
        temOficial: Boolean(prev?.temOficial),
        urlOficial: prev?.urlOficial ?? null,
        versao: Number(reg.versao || 1),
        atualizadoEm: reg.atualizadoEm || null,
        nota: reg.nota || '',
        origem: reg.origem || 'ia',
        publicadoRemotamente: Boolean(reg.publicadoRemotamente),
      });
    }
  }

  return [...mapa.values()].sort((a, b) => compararPeriodosDesc(a.id, b.id));
}

export function escolherSemestreInicial(cursoId, semestres) {
  if (!semestres.length) return null;
  const daSessao = lerSemestreSessao(cursoId);
  if (daSessao && semestres.some((s) => s.id === daSessao)) {
    return daSessao;
  }
  // Por padrão sempre abre o mais atual da lista (que já está ordenada desc)
  return semestres[0].id;
}

/**
 * Carrega os dados completos de um curso/semestre.
 */
export async function carregarDadosDoCurso(curso, semestreItem) {
  const cargasHorarias = curso.id === CURSO_PADRAO_ID ? await carregarCargas() : {};
  const curriculo = curso.id === CURSO_PADRAO_ID ? await carregarCurriculoBase() : null;

  const locais = carregarHorariosLocais(curso.id);
  const local = locais[semestreItem.id];

  let json = null;
  let metaExtra = {
    periodo: semestreItem.id,
    fonte: semestreItem.fonte,
    versao: semestreItem.versao,
    atualizadoEm: semestreItem.atualizadoEm,
    nota: semestreItem.nota,
    temOficial: semestreItem.temOficial,
    publicadoRemotamente: semestreItem.publicadoRemotamente,
  };

  if (semestreItem.fonte === 'local' && local?.payload) {
    json = local.payload;
  } else if (semestreItem.fonte === 'comunidade') {
    if (local?.payload && Number(local.versao || 1) >= Number(semestreItem.versao || 1)) {
      json = local.payload;
    } else {
      const remoto = await buscarHorarioRemoto(curso.id, semestreItem.id);
      json = remoto.payload;
      metaExtra = {
        ...metaExtra,
        versao: remoto.versao,
        atualizadoEm: remoto.atualizadoEm,
        nota: remoto.nota,
        publicadoRemotamente: true,
      };
    }
  } else if (semestreItem.urlOficial) {
    json = await carregarJsonOficial({ id: semestreItem.id, url: semestreItem.urlOficial });
  } else {
    throw new Error(`Semestre ${semestreItem.id} não encontrado.`);
  }

  return finalizarDados(json, {
    cargasHorarias,
    curriculo,
    cursoId: curso.id,
    metaExtra,
  });
}

/** Mantido por compatibilidade caso algum módulo chame diretamente. */
export async function carregarDados(semestreId = obterSemestreAtivoGrade()) {
  const horario =
    HORARIOS_DISPONIVEIS.find((h) => h.id === semestreId) ?? HORARIOS_DISPONIVEIS[0];
  const [json, cargasHorarias, curriculo] = await Promise.all([
    carregarJsonOficial(horario),
    carregarCargas(),
    carregarCurriculoBase(),
  ]);
  return finalizarDados(json, {
    cargasHorarias,
    curriculo,
    cursoId: CURSO_PADRAO_ID,
    metaExtra: {
      periodo: horario.id,
      fonte: 'oficial',
      temOficial: true,
    },
  });
}
