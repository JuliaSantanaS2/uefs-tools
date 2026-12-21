import {
  MAX_TAMANHO_ARQUIVO_MB_PADRAO,
  montarCaminhoDrive,
  validarArquivoMaterial,
  validarPeriodoLetivo,
  validarUrlMaterial,
} from '../../public/js/features/materiais/domain/materiaisSchema.js';
import { enviarArquivoDrive, estaConfiguradoDrive } from '../_lib/driveClient.js';
import { obterIpRequisicao, verificarRateLimit } from '../_lib/rateLimit.js';
import {
  estaConfiguradoSupabase,
  inserirMaterial,
  listarMateriais,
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

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      if (!estaConfiguradoSupabase()) {
        return responderErro(
          res,
          503,
          'CONFIGURACAO_AUSENTE',
          'Banco de Materiais aguardando configuração de SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no servidor.'
        );
      }

      const urlObj = new URL(req.url, 'http://localhost');
      const filtros = Object.fromEntries(urlObj.searchParams.entries());
      const itens = await listarMateriais(filtros);
      return responderJson(res, 200, { itens });
    }

    if (req.method === 'POST') {
      const ip = obterIpRequisicao(req);
      const limite = verificarRateLimit(ip, {
        limitePorMinuto: Number(process.env.MATERIAIS_RATE_LIMIT_PER_MIN || 20),
      });
      if (!limite.ok) {
        return responderErro(
          res,
          429,
          'RATE_LIMIT',
          'Muitos envios em sequência. Aguarde um minuto e tente novamente.'
        );
      }

      if (!estaConfiguradoSupabase()) {
        return responderErro(
          res,
          503,
          'CONFIGURACAO_AUSENTE',
          'Envio indisponível: configure o Supabase nas variáveis de ambiente do servidor.'
        );
      }

      const body = await lerJsonBody(req);
      if (body.periodo_letivo) {
        const per = validarPeriodoLetivo(body.periodo_letivo);
        if (!per.ok) {
          return responderErro(res, 400, 'PERIODO_INVALIDO', per.motivo);
        }
      }

      if (body.urlLink) {
        const validUrl = validarUrlMaterial(body.urlLink);
        if (!validUrl.ok) {
          return responderErro(res, 400, 'LINK_INVALIDO', validUrl.motivo);
        }

        const criadoLink = await inserirMaterial({
          curso_slug: body.curso_slug || 'ecomp',
          disciplina_codigo: body.disciplina_codigo,
          periodo_letivo: body.periodo_letivo,
          semestre_grade: body.semestre_grade ?? null,
          categoria: body.categoria,
          unidade: body.unidade,
          titulo: String(body.titulo || validUrl.url).trim(),
          drive_file_id: null,
          url_visualizacao: validUrl.url,
          url_download: validUrl.url,
          mime_type: 'text/uri-list',
          tamanho_bytes: 0,
        });

        return responderJson(res, 201, { item: criadoLink });
      }

      if (!estaConfiguradoDrive()) {
        return responderErro(
          res,
          503,
          'CONFIGURACAO_AUSENTE',
          'Upload de PDF indisponível: configure o Google Drive API nas variáveis de ambiente do servidor.'
        );
      }

      const maxMb = Number(process.env.MATERIAIS_MAX_UPLOAD_MB || MAX_TAMANHO_ARQUIVO_MB_PADRAO);
      const buffer = Buffer.from(String(body.conteudoBase64 || ''), 'base64');

      const valid = validarArquivoMaterial(
        {
          name: body.nomeArquivo,
          size: buffer.length,
        },
        { maxTamanhoMb: maxMb }
      );
      if (!valid.ok) {
        return responderErro(res, 400, 'ARQUIVO_INVALIDO', valid.motivo);
      }

      const sufixoUnico = Math.random().toString(36).slice(2, 6);
      const caminhoDrive = montarCaminhoDrive(
        {
          curso_slug: body.curso_slug || 'ecomp',
          disciplina_codigo: body.disciplina_codigo,
          periodo_letivo: body.periodo_letivo,
          unidade: body.unidade,
          categoria: body.categoria,
          nomeArquivo: body.nomeArquivo,
        },
        { sufixoUnico }
      );

      const driveRes = await enviarArquivoDrive({
        pastas: caminhoDrive.pastas,
        nomeArquivo: caminhoDrive.nomeArquivo,
        mimeType: body.mimeType || 'application/octet-stream',
        buffer,
      });

      const criado = await inserirMaterial({
        curso_slug: body.curso_slug || 'ecomp',
        disciplina_codigo: body.disciplina_codigo,
        periodo_letivo: body.periodo_letivo,
        semestre_grade: body.semestre_grade ?? null,
        categoria: body.categoria,
        unidade: body.unidade,
        titulo: String(body.titulo || body.nomeArquivo).trim(),
        drive_file_id: driveRes.drive_file_id,
        url_visualizacao: driveRes.url_visualizacao,
        url_download: driveRes.url_download,
        mime_type: body.mimeType || 'application/octet-stream',
        tamanho_bytes: buffer.length,
      });

      return responderJson(res, 201, { item: criado });
    }

    return responderErro(res, 405, 'METODO_NAO_PERMITIDO', 'Método HTTP não suportado.');
  } catch (erro) {
    const status = erro.codigo === 'CONFIGURACAO_AUSENTE' ? 503 : 500;
    return responderErro(
      res,
      status,
      erro.codigo || 'ERRO_INTERNO',
      erro.message || 'Erro interno no serviço de materiais.'
    );
  }
}
