import {
  montarCaminhoDrive,
  validarPeriodoLetivo,
} from '../../public/js/features/materiais/domain/materiaisSchema.js';
import { estaConfiguradoDrive, moverArquivoDrive } from '../_lib/driveClient.js';
import { obterIpRequisicao, verificarRateLimit } from '../_lib/rateLimit.js';
import {
  atualizarCategorizacao,
  buscarMaterialPorId,
  estaConfiguradoSupabase,
  reportarMaterial,
} from '../_lib/supabaseAdmin.js';

function lerJsonBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Corpo JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

function responderErro(res, status, codigo, mensagem) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ erro: true, codigo, mensagem }));
}

function responderJson(res, status, dados) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(dados));
}

function extrairId(req) {
  if (req.query?.id) return String(req.query.id);
  const urlObj = new URL(req.url, 'http://localhost');
  const partes = urlObj.pathname.split('/').filter(Boolean);
  return partes[partes.length - 1] || '';
}

export default async function handler(req, res) {
  try {
    if (!estaConfiguradoSupabase()) {
      return responderErro(
        res,
        503,
        'CONFIGURACAO_AUSENTE',
        'Supabase não configurado no servidor.'
      );
    }

    const id = extrairId(req);
    if (!id) {
      return responderErro(res, 400, 'ID_INVALIDO', 'Identificador do material não informado.');
    }

    if (req.method === 'PATCH') {
      const body = await lerJsonBody(req);
      if (body.periodo_letivo) {
        const per = validarPeriodoLetivo(body.periodo_letivo);
        if (!per.ok) {
          return responderErro(res, 400, 'PERIODO_INVALIDO', per.motivo);
        }
      }

      const atual = await buscarMaterialPorId(id);
      if (!atual) {
        return responderErro(res, 404, 'NAO_ENCONTRADO', 'Material não encontrado.');
      }

      const atualizado = await atualizarCategorizacao(id, body);
      if (
        atualizado?.drive_file_id &&
        atualizado.status_categorizacao === 'categorizado' &&
        estaConfiguradoDrive()
      ) {
        const destino = montarCaminhoDrive({
          curso_slug: atualizado.curso_slug,
          disciplina_codigo: atualizado.disciplina_codigo,
          periodo_letivo: atualizado.periodo_letivo,
          unidade: atualizado.unidade,
          categoria: atualizado.categoria,
          nomeArquivo: atualizado.titulo,
        });
        await moverArquivoDrive({
          driveFileId: atualizado.drive_file_id,
          pastasDestino: destino.pastas,
        }).catch(() => {});
      }

      return responderJson(res, 200, { item: atualizado });
    }

    if (req.method === 'POST') {
      const ip = obterIpRequisicao(req);
      const limite = verificarRateLimit(ip, { chave: 'reporte', limitePorMinuto: 15 });
      if (!limite.ok) {
        return responderErro(res, 429, 'RATE_LIMIT', 'Muitas solicitações em sequência.');
      }

      const body = await lerJsonBody(req);
      const atualizado = await reportarMaterial(id, body.motivo);
      if (!atualizado) {
        return responderErro(res, 404, 'NAO_ENCONTRADO', 'Material não encontrado.');
      }
      return responderJson(res, 200, { item: atualizado });
    }

    return responderErro(res, 405, 'METODO_NAO_PERMITIDO', 'Método HTTP não suportado.');
  } catch (erro) {
    return responderErro(
      res,
      erro.codigo === 'CONFIGURACAO_AUSENTE' ? 503 : 500,
      erro.codigo || 'ERRO_INTERNO',
      erro.message || 'Erro interno no serviço de materiais.'
    );
  }
}
