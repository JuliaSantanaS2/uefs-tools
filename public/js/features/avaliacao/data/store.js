import {
  carregarRascunhoPorForm,
  salvarRascunhoPorForm,
} from './storage.js';
import {
  analisarSincronizacaoParaFormulario,
  extrairCodigoDeOpcao,
} from '../domain/syncGrade.js';
import {
  perguntaAtivaNaColuna,
  validarColuna,
} from '../domain/submitter.js';

/**
 * Estado reativo da tabela de avaliação em lote.
 * Cada disciplina avaliada é uma COLUNA e cada pergunta é uma LINHA,
 * com suporte a preenchimento em massa ("Aplicar a todas") e ajustes individuais.
 */
export function criarStoreAvaliacao(schema, { oferta = null, curriculo = null } = {}) {
  const assinantes = new Set();
  const qDisc = schema.perguntas.find((p) => p.papel === 'disciplina') ?? null;
  const qProf = schema.perguntas.find((p) => p.papel === 'professor') ?? null;

  const rascunho = carregarRascunhoPorForm(schema.id);
  let colunas = Array.isArray(rascunho?.colunas)
    ? rascunho.colunas.map(normalizarColunaSalva)
    : [];

  let syncInfo = analisarSincronizacaoParaFormulario(schema, { oferta, curriculo });
  let syncAplicadaAutomaticamente = false;

  // Se é o primeiro acesso neste formulário e existem disciplinas na Grade/Graduação, pré-carrega
  if (!rascunho && syncInfo.compativeis.length > 0) {
    colunas = syncInfo.compativeis.map(criarColunaDeSync);
    syncAplicadaAutomaticamente = true;
    salvar();
  } else if (!rascunho && !colunas.length) {
    // Se não há disciplinas sincronizadas, inicia com 1 coluna em branco pronta para escolher
    colunas = [criarColunaVazia()];
    salvar();
  }

  function normalizarColunaSalva(raw) {
    return {
      id: String(raw.id || gerarIdColuna()),
      origem: raw.origem || 'manual',
      turmaNumero: raw.turmaNumero || '',
      professoresSugeridos: Array.isArray(raw.professoresSugeridos) ? raw.professoresSugeridos : [],
      validada: Boolean(raw.validada),
      statusEnvio: raw.statusEnvio === 'enviado' ? 'enviado' : 'pendente',
      enviadoEm: raw.enviadoEm ?? null,
      erroEnvio: '',
      respostas: raw.respostas && typeof raw.respostas === 'object' ? { ...raw.respostas } : {},
      outroTextos:
        raw.outroTextos && typeof raw.outroTextos === 'object' ? { ...raw.outroTextos } : {},
    };
  }

  function gerarIdColuna() {
    return `col_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function criarColunaVazia({ disciplina = '', professor = '', origem = 'manual' } = {}) {
    const respostas = {};
    if (qDisc && disciplina) respostas[qDisc.entryId] = disciplina;
    if (qProf && professor) respostas[qProf.entryId] = professor;
    return {
      id: gerarIdColuna(),
      origem,
      turmaNumero: '',
      professoresSugeridos: [],
      validada: Boolean(disciplina && professor),
      statusEnvio: 'pendente',
      enviadoEm: null,
      erroEnvio: '',
      respostas,
      outroTextos: {},
    };
  }

  function criarColunaDeSync(item) {
    const respostas = {};
    if (qDisc && item.disciplinaOpcao) respostas[qDisc.entryId] = item.disciplinaOpcao;
    if (qProf && item.professorOpcao) respostas[qProf.entryId] = item.professorOpcao;
    return {
      id: gerarIdColuna(),
      origem: item.origem,
      turmaNumero: item.turmaNumero || '',
      professoresSugeridos: item.professoresSugeridos || [],
      validada: !item.professorPrecisaValidar,
      statusEnvio: 'pendente',
      enviadoEm: null,
      erroEnvio: '',
      respostas,
      outroTextos: {},
    };
  }

  function salvar() {
    salvarRascunhoPorForm(schema.id, { colunas });
  }

  function notificar({ persistir = true } = {}) {
    if (persistir) salvar();
    assinantes.forEach((fn) => fn());
  }

  function clonar(col) {
    return {
      ...col,
      professoresSugeridos: [...(col.professoresSugeridos ?? [])],
      respostas: { ...col.respostas },
      outroTextos: { ...col.outroTextos },
    };
  }

  return {
    schema,
    qDisc,
    qProf,
    foiSincronizadaAutomaticamente: syncAplicadaAutomaticamente,

    obterSyncInfo() {
      return syncInfo;
    },

    reanalisarSync() {
      syncInfo = analisarSincronizacaoParaFormulario(schema, { oferta, curriculo });
      return syncInfo;
    },

    obterColunas() {
      return colunas.map(clonar);
    },

    obterColuna(colId) {
      const col = colunas.find((c) => c.id === colId);
      return col ? clonar(col) : null;
    },

    tituloColuna(col, indice = 0) {
      const rawDisc = qDisc ? col.respostas[qDisc.entryId] : '';
      if (!rawDisc) return `Disciplina ${indice + 1}`;
      const cod = extrairCodigoDeOpcao(rawDisc);
      return cod || rawDisc;
    },

    nomeCurtoColuna(col) {
      const rawDisc = qDisc ? col.respostas[qDisc.entryId] : '';
      if (!rawDisc) return 'Escolha a disciplina';
      return rawDisc.replace(/\s*\([A-Z0-9]+\)\s*$/, '').trim();
    },

    progressoColuna(col) {
      let totalObrig = 0;
      let preenchidasObrig = 0;
      for (const p of schema.perguntas) {
        if (!p.obrigatoria || !perguntaAtivaNaColuna(p, col.respostas)) continue;
        totalObrig++;
        const v = col.respostas[p.entryId];
        const o = col.outroTextos?.[p.entryId] ?? '';
        const ok =
          p.tipo === 'checkbox'
            ? Array.isArray(v) && v.length > 0 && (!v.includes('__other_option__') || Boolean(o.trim()))
            : String(v ?? '').trim().length > 0 &&
              (v !== '__other_option__' || Boolean(o.trim()));
        if (ok) preenchidasObrig++;
      }
      const validacao = validarColuna(col, schema);
      return {
        totalObrig,
        preenchidasObrig,
        completa: validacao.valida,
        faltantes: validacao.faltantes,
      };
    },

    /** Sincroniza disciplinas da Grade Semestral / Graduação preservando respostas já feitas. */
    sincronizarComGrade({ substituirNaoEnviadas = false } = {}) {
      syncInfo = analisarSincronizacaoParaFormulario(schema, { oferta, curriculo });
      if (!syncInfo.compativeis.length) {
        return { adicionadas: 0, ignoradas: syncInfo.ignoradas.length };
      }

      const existentes = qDisc
        ? new Set(colunas.map((c) => c.respostas[qDisc.entryId]).filter(Boolean))
        : new Set();

      if (substituirNaoEnviadas) {
        const enviadas = colunas.filter((c) => c.statusEnvio === 'enviado');
        const codEnviadas = qDisc
          ? new Set(enviadas.map((c) => c.respostas[qDisc.entryId]).filter(Boolean))
          : new Set();
        const novas = syncInfo.compativeis
          .filter((item) => !codEnviadas.has(item.disciplinaOpcao))
          .map(criarColunaDeSync);
        colunas = [...enviadas, ...novas];
        notificar();
        return { adicionadas: novas.length, ignoradas: syncInfo.ignoradas.length };
      }

      // Remove coluna inicial vazia única antes de inserir as sincronizadas
      if (
        colunas.length === 1 &&
        colunas[0].origem === 'manual' &&
        !colunas[0].respostas[qDisc?.entryId] &&
        Object.keys(colunas[0].respostas).length === 0
      ) {
        colunas = [];
      }

      let adicionadas = 0;
      for (const item of syncInfo.compativeis) {
        if (existentes.has(item.disciplinaOpcao)) continue;
        colunas.push(criarColunaDeSync(item));
        existentes.add(item.disciplinaOpcao);
        adicionadas++;
      }

      if (adicionadas > 0) notificar();
      return { adicionadas, ignoradas: syncInfo.ignoradas.length };
    },

    adicionarColuna({ disciplina = '', professor = '' } = {}) {
      const nova = criarColunaVazia({ disciplina, professor, origem: 'manual' });
      colunas.push(nova);
      notificar();
      return nova.id;
    },

    duplicarColuna(colId) {
      const orig = colunas.find((c) => c.id === colId);
      if (!orig) return null;
      const copia = {
        ...clonar(orig),
        id: gerarIdColuna(),
        origem: 'manual',
        validada: false,
        statusEnvio: 'pendente',
        enviadoEm: null,
        erroEnvio: '',
      };
      if (qProf) delete copia.respostas[qProf.entryId];
      const idx = colunas.findIndex((c) => c.id === colId);
      colunas.splice(idx + 1, 0, copia);
      notificar();
      return copia.id;
    },

    removerColuna(colId) {
      const idx = colunas.findIndex((c) => c.id === colId);
      if (idx < 0) return false;
      colunas.splice(idx, 1);
      notificar();
      return true;
    },

    alternarValidacao(colId, valor = null) {
      const col = colunas.find((c) => c.id === colId);
      if (!col) return;
      col.validada = valor === null ? !col.validada : Boolean(valor);
      notificar();
    },

    validarTodasColunas() {
      let alterou = false;
      for (const col of colunas) {
        if (!col.validada) {
          col.validada = true;
          alterou = true;
        }
      }
      if (alterou) notificar();
    },

    definirResposta(colId, entryId, valor, outroTexto = undefined) {
      const col = colunas.find((c) => c.id === colId);
      if (!col) return;

      if (
        valor === null ||
        valor === '' ||
        (Array.isArray(valor) && valor.length === 0)
      ) {
        delete col.respostas[entryId];
      } else {
        col.respostas[entryId] = Array.isArray(valor) ? [...valor] : valor;
      }

      if (outroTexto !== undefined) {
        if (String(outroTexto).trim()) col.outroTextos[entryId] = outroTexto;
        else delete col.outroTextos[entryId];
      }

      if (col.statusEnvio === 'erro') {
        col.statusEnvio = 'pendente';
        col.erroEnvio = '';
      }

      if (
        (qDisc && entryId === qDisc.entryId) ||
        (qProf && entryId === qProf.entryId)
      ) {
        const temDisc = !qDisc || Boolean(col.respostas[qDisc.entryId]);
        const temProf = !qProf || Boolean(col.respostas[qProf.entryId]);
        if (temDisc && temProf) col.validada = true;
      }

      notificar();
    },

    definirOutroTexto(colId, entryId, texto) {
      const col = colunas.find((c) => c.id === colId);
      if (!col) return;
      if (String(texto ?? '').trim()) col.outroTextos[entryId] = texto;
      else delete col.outroTextos[entryId];
      notificar();
    },

    /** Aplica a resposta escolhida a TODAS as colunas pendentes/não enviadas de uma vez. */
    aplicarEmTodasColunas(entryId, valor, outroTexto = undefined) {
      let afetadas = 0;
      for (const col of colunas) {
        if (col.statusEnvio === 'enviado') continue;
        if (
          valor === null ||
          valor === '' ||
          (Array.isArray(valor) && valor.length === 0)
        ) {
          delete col.respostas[entryId];
        } else {
          col.respostas[entryId] = Array.isArray(valor) ? [...valor] : valor;
        }
        if (outroTexto !== undefined) {
          if (String(outroTexto).trim()) col.outroTextos[entryId] = outroTexto;
          else delete col.outroTextos[entryId];
        }
        if (col.statusEnvio === 'erro') {
          col.statusEnvio = 'pendente';
          col.erroEnvio = '';
        }
        afetadas++;
      }
      if (afetadas > 0) notificar();
      return afetadas;
    },

    /** Retorna um resumo agregado para exibir na coluna "Aplicar a todas". */
    resumoEmTodas(entryId, tipo) {
      const ativas = colunas.filter((c) => c.statusEnvio !== 'enviado');
      const alvo = ativas.length ? ativas : colunas;
      if (!alvo.length) return { estado: 'vazio', valor: null };

      const serializar = (col) => {
        const v = col.respostas[entryId];
        if (tipo === 'checkbox') {
          return Array.isArray(v) && v.length ? JSON.stringify([...v].sort()) : '';
        }
        return String(v ?? '');
      };

      const valores = alvo.map(serializar);
      const preenchidos = valores.filter(Boolean);
      if (!preenchidos.length) return { estado: 'vazio', valor: null };

      const primeiro = valores[0];
      const todasIguais = valores.every((v) => v === primeiro);
      if (todasIguais && primeiro) {
        return {
          estado: 'uniforme',
          valor: tipo === 'checkbox' ? [...alvo[0].respostas[entryId]] : alvo[0].respostas[entryId],
        };
      }

      const distintos = new Set(preenchidos).size;
      return {
        estado: 'misto',
        valor: null,
        qtdPreenchidas: preenchidos.length,
        total: alvo.length,
        distintos,
      };
    },

    definirStatusEnvio(colId, statusEnvio, erroEnvio = '') {
      const col = colunas.find((c) => c.id === colId);
      if (!col) return;
      col.statusEnvio = statusEnvio;
      col.erroEnvio = erroEnvio;
      if (statusEnvio === 'enviado') col.enviadoEm = new Date().toISOString();
      notificar();
    },

    reabrirParaNovoEnvio(colId = null) {
      for (const col of colunas) {
        if (colId && col.id !== colId) continue;
        col.statusEnvio = 'pendente';
        col.erroEnvio = '';
        col.enviadoEm = null;
      }
      notificar();
    },

    limparRespostas() {
      const keepDisc = qDisc?.entryId;
      const keepProf = qProf?.entryId;
      for (const col of colunas) {
        const novaResp = {};
        if (keepDisc && col.respostas[keepDisc]) novaResp[keepDisc] = col.respostas[keepDisc];
        if (keepProf && col.respostas[keepProf]) novaResp[keepProf] = col.respostas[keepProf];
        col.respostas = novaResp;
        col.outroTextos = {};
        col.statusEnvio = 'pendente';
        col.erroEnvio = '';
      }
      notificar();
    },

    assinar(fn) {
      assinantes.add(fn);
      return () => assinantes.delete(fn);
    },
  };
}
