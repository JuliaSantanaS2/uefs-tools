/**
 * Validação, construção de payload `formResponse`, links pré-preenchidos
 * e submissão sequencial em lote para o Google Forms.
 */

export function valorPreenchido(pergunta, valor, outroTexto = '') {
  if (pergunta.tipo === 'checkbox') {
    if (!Array.isArray(valor) || valor.length === 0) return false;
    if (valor.includes('__other_option__') && !String(outroTexto ?? '').trim()) return false;
    return true;
  }
  if (valor === '__other_option__') {
    return Boolean(String(outroTexto ?? '').trim());
  }
  return String(valor ?? '').trim().length > 0;
}

export function perguntaAtivaNaColuna(pergunta, respostas) {
  if (!pergunta.dependeDe) return true;
  const atual = respostas?.[pergunta.dependeDe.entryId];
  return pergunta.dependeDe.valores.includes(atual);
}

/**
 * Valida uma coluna individual do formulário e retorna os campos obrigatórios faltantes.
 */
export function validarColuna(coluna, schema) {
  const faltantes = [];

  for (const p of schema.perguntas) {
    if (!perguntaAtivaNaColuna(p, coluna.respostas)) continue;
    const val = coluna.respostas[p.entryId];
    const outro = coluna.outroTextos?.[p.entryId] ?? '';

    if (p.obrigatoria && !valorPreenchido(p, val, outro)) {
      faltantes.push({
        entryId: p.entryId,
        rotulo: p.rotuloCurto || p.titulo,
        motivo: 'Resposta obrigatória não preenchida',
      });
      continue;
    }

    // Se marcou "Outro" em questão opcional, exige que o texto não esteja vazio
    if (
      ((Array.isArray(val) && val.includes('__other_option__')) || val === '__other_option__') &&
      !String(outro).trim()
    ) {
      faltantes.push({
        entryId: p.entryId,
        rotulo: p.rotuloCurto || p.titulo,
        motivo: 'Descreva a opção "Outro"',
      });
    }
  }

  return {
    valida: faltantes.length === 0,
    faltantes,
  };
}

/**
 * Monta exatamente os parâmetros `application/x-www-form-urlencoded`
 * esperados pelo endpoint `/formResponse` do Google Forms.
 */
export function montarPayloadGoogleForm(coluna, schema) {
  const params = new URLSearchParams();

  for (const p of schema.perguntas) {
    if (!perguntaAtivaNaColuna(p, coluna.respostas)) continue;
    const val = coluna.respostas[p.entryId];
    const outro = String(coluna.outroTextos?.[p.entryId] ?? '').trim();

    if (p.tipo === 'checkbox') {
      if (!Array.isArray(val) || !val.length) continue;
      for (const item of val) {
        if (item === '__other_option__') {
          if (outro) {
            params.append(`entry.${p.entryId}`, '__other_option__');
            params.append(`entry.${p.entryId}.other_option_response`, outro);
          }
        } else if (item) {
          params.append(`entry.${p.entryId}`, item);
        }
      }
      continue;
    }

    const texto = String(val ?? '').trim();
    if (!texto) continue;
    if (texto === '__other_option__') {
      if (outro) {
        params.append(`entry.${p.entryId}`, '__other_option__');
        params.append(`entry.${p.entryId}.other_option_response`, outro);
      }
    } else {
      params.append(`entry.${p.entryId}`, texto);
    }
  }

  params.set('fvv', '1');
  params.set('pageHistory', schema.pageHistory || '0');
  if (schema.fbzx) params.set('fbzx', schema.fbzx);

  return params;
}

/**
 * Gera link oficial de pré-preenchimento (`viewform?usp=pp_url&...`) caso o aluno
 * queira conferir ou revisar uma resposta específica diretamente no Google Forms.
 */
export function gerarLinkPrePreenchido(coluna, schema) {
  const base = schema.urlViewForm;
  if (!base) return '';
  const params = montarPayloadGoogleForm(coluna, schema);
  params.delete('fvv');
  params.delete('pageHistory');
  params.delete('fbzx');
  params.set('usp', 'pp_url');
  return `${base}?${params.toString()}`;
}

/**
 * Envia uma única coluna diretamente para o endpoint `formResponse` do Google Forms.
 * Usa `mode: 'no-cors'` (padrão necessário em apps estáticos no navegador sem backend)
 * com `credentials: 'omit'`.
 */
export async function enviarUmaAvaliacao(coluna, schema) {
  if (!schema.urlAction) {
    throw new Error('URL de envio (formResponse) não encontrada para este formulário.');
  }
  const params = montarPayloadGoogleForm(coluna, schema);
  await fetch(schema.urlAction, {
    method: 'POST',
    mode: 'no-cors',
    credentials: 'omit',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: params.toString(),
  });
}

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Envia em lote todas as colunas selecionadas, notificando o progresso passo a passo.
 */
export async function enviarAvaliacoesEmLote(colunas, schema, { aoProgresso } = {}) {
  const resultados = [];

  for (let i = 0; i < colunas.length; i++) {
    const col = colunas[i];
    aoProgresso?.({ indice: i, total: colunas.length, coluna: col, estado: 'enviando' });

    try {
      await enviarUmaAvaliacao(col, schema);
      resultados.push({ colId: col.id, ok: true });
      aoProgresso?.({ indice: i, total: colunas.length, coluna: col, estado: 'enviado' });
    } catch (erro) {
      const msg = erro?.message || 'Falha de conexão ao enviar.';
      resultados.push({ colId: col.id, ok: false, erro: msg });
      aoProgresso?.({ indice: i, total: colunas.length, coluna: col, estado: 'erro', erro: msg });
    }

    if (i < colunas.length - 1) {
      // Pausa curta com variação entre envios para evitar rajadas rápidas no Google Forms
      await esperar(1100 + Math.round(Math.random() * 500));
    }
  }

  return resultados;
}
