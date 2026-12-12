import { normalizarAcervo } from '../domain/classifier.js';

const PASTA_DRIVE_URL = 'https://drive.google.com/drive/folders/14A92SiQVxZraUwainAxB_3lUc1ahRYno?usp=sharing';

// Endpoint interno do serviço de leitura/envio do acervo (Google Apps Script)
const ENDPOINT_ID =
  'AKfycbwO6Hnml9seJM93rThFTJhIPngyERD5ULNKf88ytwTNGZIIR9XpKkV0HAH7RXOEjyBK';
const ENDPOINT_SERVICO = `https://script.google.com/macros/s/${ENDPOINT_ID}/exec`;

const CHAVE_CACHE = 'ecomp-tools:materiais:cache:v4';
const CACHE_FRESCO_MS = 10 * 60 * 1000; // 10 min: não precisa revalidar
const CACHE_MAX_STALE_MS = 24 * 60 * 60 * 1000; // 24 h: exibe na hora e revalida em segundo plano

export const MAX_TAMANHO_ENVIO_MB = 15;
export const EXTENSOES_PERMITIDAS = new Set([
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'heic',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'xls',
  'xlsx',
  'txt',
]);

export function obterUrlPastaDrive() {
  return PASTA_DRIVE_URL;
}

/**
 * Lê o cache salvo no navegador para renderização instantânea (0ms).
 * Retorna `{ acervo, fresco }` ou `null` se não existir / expirou após 24h.
 */
export function lerAcervoEmCacheLocal() {
  try {
    const bruto = localStorage.getItem(CHAVE_CACHE);
    if (!bruto) return null;
    const salvo = JSON.parse(bruto);
    if (!salvo?.payload || !Array.isArray(salvo.payload.itens)) return null;
    const idade = Date.now() - Number(salvo.salvoEm || 0);
    if (idade > CACHE_MAX_STALE_MS) return null;
    return {
      acervo: normalizarAcervo(salvo.payload),
      fresco: idade <= CACHE_FRESCO_MS,
    };
  } catch {
    return null;
  }
}

function salvarAcervoEmCacheLocal(payload) {
  try {
    localStorage.setItem(CHAVE_CACHE, JSON.stringify({ salvoEm: Date.now(), payload }));
  } catch {
    // Modo privado ou cota cheia
  }
}

/**
 * Busca a lista atualizada do Google Drive via GET simples (sem headers customizados,
 * evitando preflight CORS no Google Apps Script).
 */
export async function buscarAcervoRemoto({ forcar = false } = {}) {
  const url = forcar ? `${ENDPOINT_SERVICO}?refresh=1` : ENDPOINT_SERVICO;
  const resp = await fetch(url, { redirect: 'follow', credentials: 'omit' });
  if (!resp.ok) {
    throw new Error(`Falha ao consultar o acervo (HTTP ${resp.status}).`);
  }

  let json;
  try {
    json = await resp.json();
  } catch {
    throw new Error('Não foi possível interpretar os dados recebidos do servidor.');
  }

  if (json?.erro) {
    throw new Error(json.mensagem || 'Não foi possível ler os arquivos no momento.');
  }

  salvarAcervoEmCacheLocal(json);
  return normalizarAcervo(json);
}

export function validarArquivoContribuicao(arquivo) {
  if (!arquivo) return { ok: false, motivo: 'Selecione um arquivo (PDF ou foto) para enviar.' };
  const maxBytes = MAX_TAMANHO_ENVIO_MB * 1024 * 1024;
  if (arquivo.size > maxBytes) {
    return { ok: false, motivo: `O arquivo ultrapassa o limite de ${MAX_TAMANHO_ENVIO_MB} MB.` };
  }
  const ext = String(arquivo.name ?? '').split('.').pop()?.toLowerCase() ?? '';
  const mimeOk =
    arquivo.type === 'application/pdf' ||
    arquivo.type.startsWith('image/') ||
    EXTENSOES_PERMITIDAS.has(ext);
  if (!mimeOk) {
    return {
      ok: false,
      motivo: 'Formato não permitido. Envie PDF, imagem (JPG, PNG, WEBP) ou documento Office.',
    };
  }
  return { ok: true };
}

function lerArquivoComoBase64(arquivo) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result ?? '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.readAsDataURL(arquivo);
  });
}

/**
 * Envia uma contribuição (PDF ou foto + descrição + tags opcionais) para a pasta
 * privada de revisão no Google Drive via POST text/plain (sem preflight CORS).
 */
export async function enviarContribuicaoMaterial({
  arquivo,
  descricao,
  semestre = '',
  disciplina = '',
  categoria = '',
}) {
  const valid = validarArquivoContribuicao(arquivo);
  if (!valid.ok) throw new Error(valid.motivo);

  const descLimpa = String(descricao ?? '').trim();
  if (descLimpa.length < 3) {
    throw new Error('Informe uma descrição curta (ex.: Primeira prova de Circuitos).');
  }

  const conteudoBase64 = await lerArquivoComoBase64(arquivo);

  const payload = {
    acao: 'contribuir',
    nomeArquivo: arquivo.name || 'material.pdf',
    mimeType: arquivo.type || 'application/octet-stream',
    tamanho: arquivo.size || 0,
    descricao: descLimpa,
    semestre: String(semestre ?? '').trim(),
    disciplina: String(disciplina ?? '').trim(),
    categoria: String(categoria ?? '').trim(),
    conteudoBase64,
  };

  const resp = await fetch(ENDPOINT_SERVICO, {
    method: 'POST',
    redirect: 'follow',
    credentials: 'omit',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    throw new Error(
      'O envio ainda não está ativado no script do Drive. Atualize a implantação com a função doPost.'
    );
  }

  let json;
  try {
    json = await resp.json();
  } catch {
    throw new Error(
      'O script do Drive ainda está apenas em modo leitura. Atualize a implantação com a versão com doPost para receber arquivos.'
    );
  }

  if (json?.erro) {
    throw new Error(json.mensagem || 'Não foi possível salvar a contribuição.');
  }

  return json;
}
