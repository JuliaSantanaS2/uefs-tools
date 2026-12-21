/**
 * Adaptador remoto para horários colaborativos por curso.
 *
 * Hoje aponta para o Google Apps Script (armazenando JSONs versionados no Google Drive).
 * No futuro, ao migrar os metadados para um banco de dados (ex.: Supabase/Postgres/Firebase)
 * mantendo os arquivos brutos no Drive, basta atualizar as 3 funções abaixo sem alterar a UI.
 */

// Cole aqui a URL /exec publicada a partir de docs/google-apps-script-horarios.gs
// Enquanto estiver vazia, o site salva e lê os horários apenas localmente no navegador.
const ENDPOINT_HORARIOS_URL = '';

const CHAVE_CACHE_INDICE = 'uefs-tools:horarios-remoto:indice:v1';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 min

export function estaEndpointHorariosConfigurado() {
  return Boolean(ENDPOINT_HORARIOS_URL && ENDPOINT_HORARIOS_URL.startsWith('https://'));
}

function lerCacheIndice() {
  try {
    const bruto = localStorage.getItem(CHAVE_CACHE_INDICE);
    if (!bruto) return {};
    const parsed = JSON.parse(bruto);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function salvarCacheIndice(cursoId, semestres) {
  try {
    const tudo = lerCacheIndice();
    tudo[cursoId] = { salvoEm: Date.now(), semestres };
    localStorage.setItem(CHAVE_CACHE_INDICE, JSON.stringify(tudo));
  } catch {
    // ignora quota
  }
}

/**
 * Lista metadados dos semestres publicados remotamente para um curso.
 * Retorna array de `{ periodo, versao, atualizadoEm, totalDisciplinas, totalTurmas, nota, origem }`.
 */
export async function listarSemestresRemotos(cursoId, { forcar = false } = {}) {
  if (!estaEndpointHorariosConfigurado()) return [];

  const cache = lerCacheIndice()[cursoId];
  const fresco = cache && Date.now() - Number(cache.salvoEm || 0) <= CACHE_TTL_MS;
  if (fresco && !forcar && Array.isArray(cache.semestres)) {
    return cache.semestres;
  }

  try {
    const url = `${ENDPOINT_HORARIOS_URL}?curso=${encodeURIComponent(cursoId)}${forcar ? '&refresh=1' : ''}`;
    const resp = await fetch(url, { redirect: 'follow', credentials: 'omit' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = await resp.json();
    if (json?.erro || !Array.isArray(json?.semestres)) {
      throw new Error(json?.mensagem || 'Resposta inválida ao listar horários.');
    }
    salvarCacheIndice(cursoId, json.semestres);
    return json.semestres;
  } catch {
    return Array.isArray(cache?.semestres) ? cache.semestres : [];
  }
}

/**
 * Busca a versão mais recente publicada remotamente para `(cursoId, periodo)`.
 */
export async function buscarHorarioRemoto(cursoId, periodo) {
  if (!estaEndpointHorariosConfigurado()) return null;

  const url = `${ENDPOINT_HORARIOS_URL}?curso=${encodeURIComponent(cursoId)}&periodo=${encodeURIComponent(periodo)}`;
  const resp = await fetch(url, { redirect: 'follow', credentials: 'omit' });
  if (!resp.ok) {
    throw new Error(`Falha ao carregar horário ${periodo} (HTTP ${resp.status}).`);
  }
  const json = await resp.json();
  if (json?.erro || !json?.payload) {
    throw new Error(json?.mensagem || `Horário ${periodo} não encontrado.`);
  }
  return {
    periodo: json.periodo || periodo,
    versao: Number(json.versao || 1),
    atualizadoEm: json.atualizadoEm || null,
    origem: json.origem || 'comunidade',
    nota: json.nota || '',
    payload: json.payload,
  };
}

/**
 * Publica diretamente uma nova versão (v1, v2, ...) sem sobrescrever versões anteriores.
 * Usa POST text/plain para evitar preflight CORS no Google Apps Script.
 */
export async function publicarHorarioRemoto({
  cursoId,
  periodo,
  payload,
  origem = 'ia',
  nota = '',
}) {
  if (!estaEndpointHorariosConfigurado()) {
    return {
      publicadoRemotamente: false,
      motivo: 'endpoint_nao_configurado',
    };
  }

  const body = JSON.stringify({
    acao: 'publicar',
    cursoId,
    periodo,
    origem,
    nota: String(nota ?? '').trim().slice(0, 180),
    payload,
  });

  const resp = await fetch(ENDPOINT_HORARIOS_URL, {
    method: 'POST',
    redirect: 'follow',
    credentials: 'omit',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body,
  });

  if (!resp.ok) {
    throw new Error(`Não foi possível publicar no Google Drive (HTTP ${resp.status}).`);
  }

  const json = await resp.json();
  if (json?.erro) {
    throw new Error(json.mensagem || 'Não foi possível salvar o horário no Google Drive.');
  }

  // Invalida o cache do índice para aparecer imediatamente na próxima leitura
  try {
    const tudo = lerCacheIndice();
    delete tudo[cursoId];
    localStorage.setItem(CHAVE_CACHE_INDICE, JSON.stringify(tudo));
  } catch {
    // ignora
  }

  return {
    publicadoRemotamente: true,
    versao: Number(json.versao || 1),
    atualizadoEm: json.atualizadoEm || new Date().toISOString(),
  };
}
