const janelas = new Map();

/**
 * Rate limit simples em memória por IP + chave de ação.
 */
export function verificarRateLimit(ip, { chave = 'materiais', limitePorMinuto = 20, agora = Date.now() } = {}) {
  const max = Math.max(1, Number(limitePorMinuto) || 20);
  const k = `${chave}:${ip || 'desconhecido'}`;
  const janelaMs = 60 * 1000;

  const lista = (janelas.get(k) ?? []).filter((ts) => agora - ts < janelaMs);
  if (lista.length >= max) {
    janelas.set(k, lista);
    return { ok: false, restante: 0, limite: max };
  }

  lista.push(agora);
  janelas.set(k, lista);
  return { ok: true, restante: max - lista.length, limite: max };
}

export function obterIpRequisicao(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'local';
}
