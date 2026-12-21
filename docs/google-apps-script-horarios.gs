/**
 * UEFS Tools — API gratuita (Google Apps Script) para Horários Colaborativos (Google Drive)
 *
 * COMO CONFIGURAR:
 * 1. Crie uma pasta no seu Google Drive (ex.: "HORARIOS_UEFS") e copie o ID dela
 *    (trecho após /folders/ na URL) para PASTA_HORARIOS_ID abaixo.
 * 2. Acesse https://script.google.com > Novo projeto > cole este código.
 * 3. Clique em "Implantar" > "Nova implantação" > Tipo: "App da Web"
 *    - Executar como: Eu
 *    - Quem pode acessar: Qualquer pessoa
 * 4. Copie a URL /exec gerada e cole em:
 *    public/js/features/grade/data/horariosRemotoService.js -> ENDPOINT_HORARIOS_URL
 *
 * COMO FUNCIONA (PUBLICAÇÃO DIRETA + HISTÓRICO):
 * - Cada curso ganha automaticamente uma subpasta: HORARIOS_UEFS/<cursoId>/
 * - Cada envio ou edição cria uma nova versão imutável: <periodo>__v<N>.json
 *   (ex.: 2027.1__v1.json, 2027.1__v2.json), nunca apagando versões anteriores.
 * - doGet?curso=<id> lista os semestres disponíveis ordenados do mais atual para o mais antigo.
 * - doGet?curso=<id>&periodo=<periodo> devolve a versão mais recente daquele semestre.
 * - doPost valida formato/tamanho e salva a próxima versão automaticamente.
 *
 * OBS.: No futuro, se você migrar os metadados para um banco de dados (Supabase/Postgres/etc.),
 * os arquivos JSON brutos continuam organizados nesta mesma pasta do Drive.
 */

var PASTA_HORARIOS_ID = ''; // <-- Cole o ID da pasta HORARIOS_UEFS aqui

var CACHE_TTL_SEGUNDOS = 600; // 10 min
var MAX_BYTES_JSON = 1500000; // 1,5 MB
var REGEX_CURSO = /^[a-z0-9-]{2,48}$/;
var REGEX_PERIODO = /^(\d{4})\.([123])([A-Z]?)$/;

function doGet(e) {
  try {
    if (!PASTA_HORARIOS_ID) {
      return responderJson({ erro: true, mensagem: 'Pasta de horários não configurada.' });
    }
    var params = (e && e.parameter) || {};
    var cursoId = String(params.curso || '').trim().toLowerCase();
    var periodo = String(params.periodo || '').trim().toUpperCase();
    var refresh = params.refresh === '1';

    if (!REGEX_CURSO.test(cursoId)) {
      return responderJson({ erro: true, mensagem: 'Identificador de curso inválido.' });
    }

    if (periodo) {
      if (!REGEX_PERIODO.test(periodo)) {
        return responderJson({ erro: true, mensagem: 'Período inválido.' });
      }
      var resHorario = buscarUltimaVersao(cursoId, periodo);
      return responderJson(resHorario);
    }

    var cacheKey = 'uefs_hor_idx_' + cursoId;
    var cache = CacheService.getScriptCache();
    if (!refresh) {
      var salvo = cache.get(cacheKey);
      if (salvo) return responderTextoJson(salvo);
    }

    var semestres = listarSemestresDoCurso(cursoId);
    var jsonStr = JSON.stringify({ cursoId: cursoId, semestres: semestres });
    try {
      if (jsonStr.length < 95000) cache.put(cacheKey, jsonStr, CACHE_TTL_SEGUNDOS);
    } catch (errCache) {
      // ignora erro de cache
    }
    return responderTextoJson(jsonStr);
  } catch (erro) {
    return responderJson({
      erro: true,
      mensagem: 'Erro ao consultar horários: ' + erro.message,
    });
  }
}

function doPost(e) {
  try {
    if (!PASTA_HORARIOS_ID) {
      return responderJson({ erro: true, mensagem: 'Pasta de horários não configurada.' });
    }

    var bruto = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!bruto || bruto.length > MAX_BYTES_JSON) {
      return responderJson({ erro: true, mensagem: 'Arquivo vazio ou maior que o limite permitido (1,5 MB).' });
    }

    var dados = JSON.parse(bruto);
    if (!dados || dados.acao !== 'publicar') {
      return responderJson({ erro: true, mensagem: 'Ação inválida.' });
    }

    var cursoId = String(dados.cursoId || '').trim().toLowerCase();
    var periodo = String(dados.periodo || '').trim().toUpperCase();
    var nota = String(dados.nota || '').trim().slice(0, 180);
    var origem = dados.origem === 'manual' ? 'manual' : 'ia';
    var payload = dados.payload;

    if (!REGEX_CURSO.test(cursoId)) {
      return responderJson({ erro: true, mensagem: 'Identificador de curso inválido.' });
    }
    if (!REGEX_PERIODO.test(periodo)) {
      return responderJson({ erro: true, mensagem: 'Período inválido (use ex.: 2027.1 ou 2026.2E).' });
    }
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.disciplinas) || payload.disciplinas.length === 0) {
      return responderJson({ erro: true, mensagem: 'O horário precisa ter ao menos uma disciplina.' });
    }

    var totalTurmas = 0;
    for (var i = 0; i < payload.disciplinas.length; i++) {
      var d = payload.disciplinas[i];
      if (!d || !d.codigo || !d.nome || !Array.isArray(d.turmas)) continue;
      totalTurmas += d.turmas.length;
    }
    if (totalTurmas === 0) {
      return responderJson({ erro: true, mensagem: 'O horário precisa ter ao menos uma turma válida.' });
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var pastaCurso = obterOuCriarPastaCurso(cursoId);
      var versaoAtual = obterMaiorVersao(pastaCurso, periodo);
      var novaVersao = versaoAtual + 1;
      var agoraIso = new Date().toISOString();

      var registro = {
        cursoId: cursoId,
        periodo: periodo,
        versao: novaVersao,
        atualizadoEm: agoraIso,
        origem: origem,
        nota: nota,
        totalDisciplinas: payload.disciplinas.length,
        totalTurmas: totalTurmas,
        payload: payload,
      };

      var nomeArquivo = periodo + '__v' + novaVersao + '.json';
      pastaCurso.createFile(nomeArquivo, JSON.stringify(registro), MimeType.PLAIN_TEXT);

      try {
        CacheService.getScriptCache().remove('uefs_hor_idx_' + cursoId);
      } catch (errCache) {
        // ignora
      }

      return responderJson({
        ok: true,
        cursoId: cursoId,
        periodo: periodo,
        versao: novaVersao,
        atualizadoEm: agoraIso,
      });
    } finally {
      lock.releaseLock();
    }
  } catch (erro) {
    return responderJson({
      erro: true,
      mensagem: 'Não foi possível salvar o horário: ' + erro.message,
    });
  }
}

function obterPastaCursoExistente(cursoId) {
  var raiz = DriveApp.getFolderById(PASTA_HORARIOS_ID);
  var it = raiz.getFoldersByName(cursoId);
  return it.hasNext() ? it.next() : null;
}

function obterOuCriarPastaCurso(cursoId) {
  var existente = obterPastaCursoExistente(cursoId);
  if (existente) return existente;
  return DriveApp.getFolderById(PASTA_HORARIOS_ID).createFolder(cursoId);
}

function parseNomeArquivo(nome) {
  var m = String(nome || '').match(/^(\d{4}\.[123][A-Z]?)__v(\d+)\.json$/i);
  if (!m) return null;
  return { periodo: m[1].toUpperCase(), versao: Number(m[2]) };
}

function obterMaiorVersao(pastaCurso, periodo) {
  var maior = 0;
  var arquivos = pastaCurso.getFiles();
  while (arquivos.hasNext()) {
    var arq = arquivos.next();
    var info = parseNomeArquivo(arq.getName());
    if (info && info.periodo === periodo && info.versao > maior) {
      maior = info.versao;
    }
  }
  return maior;
}

function listarSemestresDoCurso(cursoId) {
  var pastaCurso = obterPastaCursoExistente(cursoId);
  if (!pastaCurso) return [];

  var maisRecentePorPeriodo = {};
  var arquivos = pastaCurso.getFiles();
  while (arquivos.hasNext()) {
    var arq = arquivos.next();
    var info = parseNomeArquivo(arq.getName());
    if (!info) continue;
    var atual = maisRecentePorPeriodo[info.periodo];
    if (!atual || info.versao > atual.versao) {
      maisRecentePorPeriodo[info.periodo] = {
        periodo: info.periodo,
        versao: info.versao,
        arquivo: arq,
      };
    }
  }

  var lista = [];
  var chaves = Object.keys(maisRecentePorPeriodo);
  for (var i = 0; i < chaves.length; i++) {
    var item = maisRecentePorPeriodo[chaves[i]];
    var meta = {
      periodo: item.periodo,
      versao: item.versao,
      atualizadoEm: item.arquivo.getLastUpdated().toISOString(),
      origem: 'comunidade',
      nota: '',
      totalDisciplinas: null,
      totalTurmas: null,
    };
    try {
      var parsed = JSON.parse(item.arquivo.getBlob().getDataAsString('UTF-8'));
      if (parsed && typeof parsed === 'object') {
        meta.atualizadoEm = parsed.atualizadoEm || meta.atualizadoEm;
        meta.origem = parsed.origem || meta.origem;
        meta.nota = parsed.nota || '';
        meta.totalDisciplinas = parsed.totalDisciplinas || (parsed.payload && parsed.payload.disciplinas ? parsed.payload.disciplinas.length : null);
        meta.totalTurmas = parsed.totalTurmas || null;
      }
    } catch (errParse) {
      // ignora metadado corrompido
    }
    lista.push(meta);
  }

  lista.sort(function (a, b) {
    return compararPeriodosDesc(a.periodo, b.periodo);
  });
  return lista;
}

function buscarUltimaVersao(cursoId, periodo) {
  var pastaCurso = obterPastaCursoExistente(cursoId);
  if (!pastaCurso) return { erro: true, mensagem: 'Nenhum horário publicado para este curso ainda.' };

  var melhor = null;
  var arquivos = pastaCurso.getFiles();
  while (arquivos.hasNext()) {
    var arq = arquivos.next();
    var info = parseNomeArquivo(arq.getName());
    if (!info || info.periodo !== periodo) continue;
    if (!melhor || info.versao > melhor.versao) {
      melhor = { versao: info.versao, arquivo: arq };
    }
  }

  if (!melhor) {
    return { erro: true, mensagem: 'Horário não encontrado para ' + periodo + '.' };
  }

  var parsed = JSON.parse(melhor.arquivo.getBlob().getDataAsString('UTF-8'));
  return {
    cursoId: cursoId,
    periodo: periodo,
    versao: parsed.versao || melhor.versao,
    atualizadoEm: parsed.atualizadoEm || melhor.arquivo.getLastUpdated().toISOString(),
    origem: parsed.origem || 'comunidade',
    nota: parsed.nota || '',
    payload: parsed.payload || parsed,
  };
}

function compararPeriodosDesc(a, b) {
  var ma = String(a || '').match(REGEX_PERIODO);
  var mb = String(b || '').match(REGEX_PERIODO);
  if (ma && mb) {
    var anoDiff = Number(mb[1]) - Number(ma[1]);
    if (anoDiff !== 0) return anoDiff;
    var semDiff = Number(mb[2]) - Number(ma[2]);
    if (semDiff !== 0) return semDiff;
    var extraA = ma[3] ? 1 : 0;
    var extraB = mb[3] ? 1 : 0;
    if (extraA !== extraB) return extraB - extraA;
    return String(mb[3] || '').localeCompare(String(ma[3] || ''));
  }
  return String(b || '').localeCompare(String(a || ''));
}

function responderJson(obj) {
  return responderTextoJson(JSON.stringify(obj));
}

function responderTextoJson(texto) {
  return ContentService.createTextOutput(texto).setMimeType(ContentService.MimeType.JSON);
}
