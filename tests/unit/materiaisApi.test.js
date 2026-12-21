import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { verificarRateLimit } from '../../api/_lib/rateLimit.js';
import materiaisIndexHandler from '../../api/materiais/index.js';

function criarResMock() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) {
      this.headers[k] = v;
    },
    end(txt) {
      this.body = txt;
    },
  };
}

describe('API de Materiais (rate limit e fallback sem credenciais)', () => {
  it('aplica rate limit por IP e janela de 1 minuto', () => {
    const ip = '10.0.0.99';
    const t0 = 1_700_000_000_000;
    assert.equal(verificarRateLimit(ip, { chave: 'teste-rl', limitePorMinuto: 2, agora: t0 }).ok, true);
    assert.equal(verificarRateLimit(ip, { chave: 'teste-rl', limitePorMinuto: 2, agora: t0 + 1000 }).ok, true);
    assert.equal(verificarRateLimit(ip, { chave: 'teste-rl', limitePorMinuto: 2, agora: t0 + 2000 }).ok, false);
    // Apos 61 segundos, libera novamente
    assert.equal(verificarRateLimit(ip, { chave: 'teste-rl', limitePorMinuto: 2, agora: t0 + 61_000 }).ok, true);
  });

  it('retorna 503 CONFIGURACAO_AUSENTE no GET /api/materiais quando env nao esta definida', async () => {
    const oldUrl = process.env.SUPABASE_URL;
    const oldKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
      const req = { method: 'GET', url: '/api/materiais', headers: {} };
      const res = criarResMock();
      await materiaisIndexHandler(req, res);
      assert.equal(res.statusCode, 503);
      const parsed = JSON.parse(res.body);
      assert.equal(parsed.codigo, 'CONFIGURACAO_AUSENTE');
    } finally {
      if (oldUrl !== undefined) process.env.SUPABASE_URL = oldUrl;
      if (oldKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = oldKey;
    }
  });
});
