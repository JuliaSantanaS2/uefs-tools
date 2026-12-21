/**
 * Persistência das escolhas, semestre ativo, disciplinas de outro curso e
 * horários colaborativos/locais por curso no localStorage.
 * Mantém as chaves legadas para Ecomp (preservando grades existentes e avaliação)
 * e isola os demais cursos em chaves próprias.
 */
const CHAVE_LEGADA_SELECOES = 'hub-apps:grade-semestral:v1';
const CHAVE_LEGADA_EXTERNAS = 'ecomp-tools:grade:externas:v1';
const CHAVE_SEMESTRE = 'ecomp-tools:grade:semestre:v1';
const VERSAO = 1;

function normalizarCursoId(cursoId) {
  const id = String(cursoId || 'ecomp').trim().toLowerCase();
  return id || 'ecomp';
}

function chavesDoSemestre(semestreId = '2026.2', cursoId = 'ecomp') {
  const cid = normalizarCursoId(cursoId);
  const id = String(semestreId || '2026.2').trim();

  if (cid === 'ecomp') {
    if (!id || id === '2026.2') {
      return {
        selecoes: CHAVE_LEGADA_SELECOES,
        externas: CHAVE_LEGADA_EXTERNAS,
      };
    }
    return {
      selecoes: `hub-apps:grade-semestral:${id}:v1`,
      externas: `ecomp-tools:grade:externas:${id}:v1`,
    };
  }

  return {
    selecoes: `uefs-tools:grade:${cid}:${id}:selecoes:v1`,
    externas: `uefs-tools:grade:${cid}:${id}:externas:v1`,
  };
}

function chaveSemestreAtivo(cursoId = 'ecomp') {
  const cid = normalizarCursoId(cursoId);
  return cid === 'ecomp' ? CHAVE_SEMESTRE : `uefs-tools:grade:${cid}:semestre:v1`;
}

function chaveHorariosLocais(cursoId = 'ecomp') {
  return `uefs-tools:grade:${normalizarCursoId(cursoId)}:horarios-locais:v1`;
}

function lerJson(chave) {
  try {
    const texto = localStorage.getItem(chave);
    if (!texto) return null;
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

export function carregarSemestreAtivo(cursoId = 'ecomp') {
  try {
    const v = localStorage.getItem(chaveSemestreAtivo(cursoId));
    return v ? v.trim() : null;
  } catch {
    return null;
  }
}

export function salvarSemestreAtivo(semestreId, cursoId = 'ecomp') {
  try {
    const chave = chaveSemestreAtivo(cursoId);
    if (!semestreId) {
      localStorage.removeItem(chave);
      return true;
    }
    localStorage.setItem(chave, String(semestreId).trim());
    return true;
  } catch {
    return false;
  }
}

export function carregarSelecoes(semestreId = '2026.2', cursoId = 'ecomp') {
  const dados = lerJson(chavesDoSemestre(semestreId, cursoId).selecoes);
  if (!dados || !Array.isArray(dados.selecoes)) return [];
  return dados.selecoes.filter(
    (s) => s && typeof s.codigo === 'string' && typeof s.numero === 'string'
  );
}

export function salvarSelecoes(selecoes, semestreId = '2026.2', cursoId = 'ecomp') {
  try {
    localStorage.setItem(
      chavesDoSemestre(semestreId, cursoId).selecoes,
      JSON.stringify({ versao: VERSAO, atualizadoEm: new Date().toISOString(), selecoes })
    );
    return true;
  } catch {
    return false;
  }
}

export function contarSelecoesSalvas(semestreId = '2026.2', cursoId = 'ecomp') {
  if (cursoId && cursoId !== 'ecomp') return 0;
  return carregarSelecoes(semestreId, cursoId).length;
}

export function carregarDisciplinasExternas(semestreId = '2026.2', cursoId = 'ecomp') {
  const dados = lerJson(chavesDoSemestre(semestreId, cursoId).externas);
  if (!dados || !Array.isArray(dados.disciplinas)) return [];
  return dados.disciplinas.filter(
    (d) => d && typeof d.codigo === 'string' && typeof d.nome === 'string'
  );
}

export function salvarDisciplinasExternas(disciplinas, semestreId = '2026.2', cursoId = 'ecomp') {
  try {
    localStorage.setItem(
      chavesDoSemestre(semestreId, cursoId).externas,
      JSON.stringify({ versao: VERSAO, atualizadoEm: new Date().toISOString(), disciplinas })
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Horários importados/editados localmente (por curso e período), usados
 * imediatamente mesmo antes de o endpoint remoto estar configurado.
 */
export function carregarHorariosLocais(cursoId = 'ecomp') {
  const dados = lerJson(chaveHorariosLocais(cursoId));
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return {};
  return dados;
}

export function salvarHorarioLocal(cursoId, periodo, registro) {
  try {
    const mapa = carregarHorariosLocais(cursoId);
    const key = String(periodo).trim().toUpperCase();
    mapa[key] = {
      periodo: key,
      versao: Number(registro.versao || 1),
      atualizadoEm: registro.atualizadoEm || new Date().toISOString(),
      origem: registro.origem || 'ia',
      nota: String(registro.nota ?? '').trim(),
      publicadoRemotamente: Boolean(registro.publicadoRemotamente),
      payload: registro.payload,
    };
    localStorage.setItem(chaveHorariosLocais(cursoId), JSON.stringify(mapa));
    return true;
  } catch {
    return false;
  }
}

export function removerHorarioLocal(cursoId, periodo) {
  try {
    const mapa = carregarHorariosLocais(cursoId);
    const key = String(periodo).trim().toUpperCase();
    if (!(key in mapa)) return false;
    delete mapa[key];
    localStorage.setItem(chaveHorariosLocais(cursoId), JSON.stringify(mapa));
    return true;
  } catch {
    return false;
  }
}

/* Seleção temporária de semestre apenas durante a sessão atual da aba */
const CHAVE_SESSAO_SEMESTRE = 'uefs-tools:grade:sessao-semestres:v1';

export function lerSemestreSessao(cursoId) {
  try {
    const mapa = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO_SEMESTRE) || '{}');
    return mapa[normalizarCursoId(cursoId)] || null;
  } catch {
    return null;
  }
}

export function salvarSemestreSessao(cursoId, periodo) {
  try {
    const mapa = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO_SEMESTRE) || '{}');
    const cid = normalizarCursoId(cursoId);
    if (!periodo) delete mapa[cid];
    else mapa[cid] = String(periodo).trim().toUpperCase();
    sessionStorage.setItem(CHAVE_SESSAO_SEMESTRE, JSON.stringify(mapa));
  } catch {
    // ignora
  }
}
