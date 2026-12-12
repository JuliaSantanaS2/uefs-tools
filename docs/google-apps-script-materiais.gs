/**
 * Ecomp Tools — API gratuita (Google Apps Script) para o Banco de Materiais (Google Drive)
 *
 * RECURSOS:
 * - doGet: lista todos os arquivos da pasta pública 90° MATERIAIS (somente leitura) com cache de 15 min
 * - doPost: recebe contribuições (PDF/fotos + descrição + tags opcionais) em uma pasta PRIVADA de revisão
 * - aquecerCache: função opcional para colocar em um Acionador por tempo (a cada 10–15 min)
 *   para que a página carregue quase instantaneamente para todos os alunos
 *
 * COMO ATUALIZAR A IMPLANTAÇÃO SEM MUDAR A URL:
 * 1. Crie uma pasta PRIVADA no seu Google Drive (ex.: "CONTRIBUICOES - REVISAR") e copie o ID dela
 *    (o trecho após /folders/ na URL) para PASTA_CONTRIBUICOES_ID abaixo.
 * 2. Salve (Ctrl + S) no script.google.com.
 * 3. Clique em "Implantar" > "Gerenciar implantações" > ícone de lápis (Editar) > Versão: "Nova versão" > "Implantar".
 *    A URL /exec continua EXATAMENTE a mesma!
 */

var PASTA_RAIZ_ID = '14A92SiQVxZraUwainAxB_3lUc1ahRYno';

// Pasta privada de revisão onde chegam as contribuições enviadas pelo botão "Contribuir"
var PASTA_CONTRIBUICOES_ID = '1gPSSNrE-cQB-rRr92y4QL2vB8RuDzzUm';

var CACHE_CHAVE_META = 'ecomp_materiais_v2_meta';
var CACHE_TTL_SEGUNDOS = 900; // 15 minutos
var PROFUNDIDADE_MAXIMA = 6;
var MAX_BYTES_ENVIO = 15 * 1024 * 1024; // 15 MB

var EXTENSOES_ACEITAS = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
};

function doGet(e) {
  var forcarAtualizacao = e && e.parameter && e.parameter.refresh === '1';

  if (!forcarAtualizacao) {
    var emCache = lerCacheGrande(CACHE_CHAVE_META);
    if (emCache) return responderJson(emCache);
  }

  try {
    var resposta = gerarJsonAcervo();
    salvarCacheGrande(CACHE_CHAVE_META, resposta, CACHE_TTL_SEGUNDOS);
    return responderJson(resposta);
  } catch (erro) {
    return responderJson(
      JSON.stringify({
        erro: true,
        mensagem: 'Não foi possível ler a pasta do Google Drive: ' + erro.message,
      })
    );
  }
}

/**
 * Recebe contribuições (PDF/fotos) enviadas pelo botão "Contribuir" do site
 * e salva na pasta PRIVADA PASTA_CONTRIBUICOES_ID para revisão manual.
 */
function doPost(e) {
  try {
    if (!PASTA_CONTRIBUICOES_ID) {
      return responderJson(
        JSON.stringify({
          erro: true,
          mensagem: 'Envio de contribuições ainda não configurado pela moderação.',
        })
      );
    }

    var texto = e && e.postData && e.postData.contents ? e.postData.contents : '';
    var dados = JSON.parse(texto);

    if (!dados || dados.acao !== 'contribuir' || !dados.conteudoBase64) {
      return responderJson(JSON.stringify({ erro: true, mensagem: 'Envio inválido.' }));
    }

    var descricao = String(dados.descricao || '').trim().slice(0, 160);
    if (descricao.length < 3) {
      return responderJson(JSON.stringify({ erro: true, mensagem: 'Informe uma descrição do material.' }));
    }

    var nomeOrig = String(dados.nomeArquivo || 'arquivo.pdf').trim();
    var partesNome = nomeOrig.split('.');
    var ext = partesNome.length > 1 ? partesNome.pop().toLowerCase() : '';
    var mimeSeguro = EXTENSOES_ACEITAS[ext];
    if (!mimeSeguro) {
      return responderJson(
        JSON.stringify({
          erro: true,
          mensagem: 'Formato não permitido. Envie PDF, imagem (JPG, PNG, WEBP) ou documento Office.',
        })
      );
    }

    var bytes = Utilities.base64Decode(dados.conteudoBase64);
    if (bytes.length > MAX_BYTES_ENVIO) {
      return responderJson(JSON.stringify({ erro: true, mensagem: 'Arquivo excede o limite de 15 MB.' }));
    }

    var dataHoje = Utilities.formatDate(new Date(), 'America/Bahia', 'yyyy-MM-dd');
    var slugDesc = descricao.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    var prefixoDisc = dados.disciplina ? '[' + String(dados.disciplina).trim().slice(0, 40) + '] ' : '';
    var nomeFinal = '[' + dataHoje + '] ' + prefixoDisc + slugDesc + '.' + ext;

    var pastaDestino = DriveApp.getFolderById(PASTA_CONTRIBUICOES_ID);
    var blob = Utilities.newBlob(bytes, mimeSeguro, nomeFinal);
    var arquivoSalvo = pastaDestino.createFile(blob);

    var detalhes = [
      'Descrição: ' + descricao,
      dados.semestre ? 'Semestre sugerido: ' + dados.semestre : '',
      dados.disciplina ? 'Disciplina sugerida: ' + dados.disciplina : '',
      dados.categoria ? 'Tipo sugerido: ' + dados.categoria : '',
      'Arquivo original: ' + nomeOrig,
    ]
      .filter(Boolean)
      .join('\n');
    arquivoSalvo.setDescription(detalhes);

    return responderJson(
      JSON.stringify({
        ok: true,
        nomeSalvo: arquivoSalvo.getName(),
      })
    );
  } catch (erro) {
    return responderJson(
      JSON.stringify({
        erro: true,
        mensagem: 'Erro ao salvar contribuição: ' + erro.message,
      })
    );
  }
}

/**
 * Opcional: adicione um Acionador por tempo (a cada 10 ou 15 minutos) chamando esta função
 * no menu "Acionadores" (relógio) do Apps Script para deixar o carregamento instantâneo.
 */
function aquecerCache() {
  var resposta = gerarJsonAcervo();
  salvarCacheGrande(CACHE_CHAVE_META, resposta, CACHE_TTL_SEGUNDOS);
}

function gerarJsonAcervo() {
  var raiz = DriveApp.getFolderById(PASTA_RAIZ_ID);
  var itens = [];
  percorrerPasta(raiz, [], 0, itens);

  return JSON.stringify({
    atualizadoEm: new Date().toISOString(),
    pastaRaiz: {
      id: raiz.getId(),
      nome: raiz.getName(),
      url: 'https://drive.google.com/drive/folders/' + raiz.getId(),
    },
    total: itens.length,
    itens: itens,
  });
}

function percorrerPasta(pasta, caminhoAtual, profundidade, saida) {
  if (profundidade > PROFUNDIDADE_MAXIMA) return;

  var arquivos = pasta.getFiles();
  while (arquivos.hasNext()) {
    try {
      var arq = arquivos.next();
      if (arq.isTrashed()) continue;
      var mime = arq.getMimeType();
      if (mime === 'application/vnd.google-apps.shortcut') continue;

      var id = arq.getId();
      var links = montarLinks(id, mime, arq.getUrl());

      saida.push({
        id: id,
        nome: arq.getName(),
        mimeType: mime,
        tamanho: arq.getSize() || 0,
        modificadoEm: arq.getLastUpdated() ? arq.getLastUpdated().toISOString() : null,
        caminho: caminhoAtual.slice(),
        urlVisualizar: links.visualizar,
        urlPreview: links.preview,
        urlDownload: links.download,
      });
    } catch (e) {}
  }

  var subpastas = pasta.getFolders();
  while (subpastas.hasNext()) {
    try {
      var sub = subpastas.next();
      if (sub.isTrashed()) continue;
      percorrerPasta(sub, caminhoAtual.concat([sub.getName()]), profundidade + 1, saida);
    } catch (e) {}
  }
}

function montarLinks(id, mime, urlPadrao) {
  if (mime === 'application/vnd.google-apps.document') {
    return {
      visualizar: urlPadrao || 'https://docs.google.com/document/d/' + id + '/view',
      preview: 'https://docs.google.com/document/d/' + id + '/preview',
      download: 'https://docs.google.com/document/d/' + id + '/export?format=pdf',
    };
  }
  if (mime === 'application/vnd.google-apps.spreadsheet') {
    return {
      visualizar: urlPadrao || 'https://docs.google.com/spreadsheets/d/' + id + '/view',
      preview: 'https://docs.google.com/spreadsheets/d/' + id + '/preview',
      download: 'https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx',
    };
  }
  if (mime === 'application/vnd.google-apps.presentation') {
    return {
      visualizar: urlPadrao || 'https://docs.google.com/presentation/d/' + id + '/view',
      preview: 'https://docs.google.com/presentation/d/' + id + '/preview',
      download: 'https://docs.google.com/presentation/d/' + id + '/export/pdf',
    };
  }
  return {
    visualizar: 'https://drive.google.com/file/d/' + id + '/view',
    preview: 'https://drive.google.com/file/d/' + id + '/preview',
    download: 'https://drive.google.com/uc?export=download&id=' + id,
  };
}

function responderJson(texto) {
  return ContentService.createTextOutput(texto).setMimeType(ContentService.MimeType.JSON);
}

/* Cache fatiado para suportar respostas acima de 100 KB no CacheService */
function salvarCacheGrande(chaveMeta, conteudo, ttl) {
  try {
    var cache = CacheService.getScriptCache();
    var bloco = 90000;
    var partes = Math.ceil(conteudo.length / bloco);
    if (partes > 12) return;
    var mapa = {};
    mapa[chaveMeta] = String(partes);
    for (var i = 0; i < partes; i++) {
      mapa[chaveMeta + '_' + i] = conteudo.slice(i * bloco, (i + 1) * bloco);
    }
    cache.putAll(mapa, ttl);
  } catch (e) {}
}

function lerCacheGrande(chaveMeta) {
  try {
    var cache = CacheService.getScriptCache();
    var qtd = Number(cache.get(chaveMeta));
    if (!qtd || qtd < 1) return null;
    var chaves = [];
    for (var i = 0; i < qtd; i++) chaves.push(chaveMeta + '_' + i);
    var blocos = cache.getAll(chaves);
    var resultado = '';
    for (var j = 0; j < qtd; j++) {
      var parte = blocos[chaveMeta + '_' + j];
      if (parte == null) return null;
      resultado += parte;
    }
    return resultado;
  } catch (e) {
    return null;
  }
}
