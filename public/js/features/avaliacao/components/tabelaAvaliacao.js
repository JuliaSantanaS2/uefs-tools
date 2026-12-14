import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { perguntaAtivaNaColuna, validarColuna } from '../domain/submitter.js';

function tomDaOpcao(pergunta, valor) {
  if (valor === '__other_option__') return 'neutro';
  const opt = pergunta.opcoes.find((o) => o.valor === valor);
  return opt?.tom || 'neutro';
}

function rotuloCurtoValor(pergunta, valor, outroTexto = '') {
  if (valor === '__other_option__') {
    const t = String(outroTexto ?? '').trim();
    return t ? `Outro: ${t}` : 'Outro (preencher)';
  }
  if (pergunta.papel === 'disciplina') {
    return String(valor).replace(/\s*\(([A-Z0-9]+)\)\s*$/, ' ($1)');
  }
  return valor;
}

function renderTagCelula(pergunta, valor, outroTexto = '', { placeholder = 'Selecionar…' } = {}) {
  if (pergunta.tipo === 'checkbox') {
    const lista = Array.isArray(valor) ? valor : [];
    if (!lista.length) {
      return `<span class="tag-pill tag-pill--vazio">${esc(placeholder)} ${icone('chevron', 'tag-pill__chev')}</span>`;
    }
    return `
      <span class="aval-tags-wrap">
        ${lista
          .map((item) => {
            const tom = tomDaOpcao(pergunta, item);
            const rotulo = rotuloCurtoValor(pergunta, item, outroTexto);
            return `<span class="tag-pill tag-pill--${tom}">${esc(rotulo)}</span>`;
          })
          .join('')}
      </span>`;
  }

  if (pergunta.tipo === 'paragraph' || pergunta.tipo === 'short_text') {
    const txt = String(valor ?? '').trim();
    if (!txt) {
      return `<span class="tag-pill tag-pill--vazio">${esc(placeholder)}</span>`;
    }
    return `<span class="aval-cel-texto">${esc(txt)}</span>`;
  }

  const txt = String(valor ?? '').trim();
  if (!txt) {
    return `<span class="tag-pill tag-pill--vazio">${esc(placeholder)} ${icone('chevron', 'tag-pill__chev')}</span>`;
  }
  const tom = tomDaOpcao(pergunta, txt);
  const rotulo = rotuloCurtoValor(pergunta, txt, outroTexto);
  return `<span class="tag-pill tag-pill--${tom}">${esc(rotulo)} ${icone('chevron', 'tag-pill__chev')}</span>`;
}

function renderCelulaEscala(pergunta, col, valorAtual, { ehTodas = false, travada = false } = {}) {
  const min = pergunta.limites?.minLabel || '';
  const max = pergunta.limites?.maxLabel || '';
  return `
    <div class="aval-escala" role="group" aria-label="${esc(pergunta.rotuloCurto || pergunta.titulo)}">
      ${pergunta.opcoes
        .map((opt) => {
          const ativo = String(valorAtual ?? '') === opt.valor;
          return `<button type="button"
                          class="aval-escala__btn ${ativo ? 'is-ativo' : ''}"
                          ${travada ? 'disabled' : ''}
                          data-escala-alvo="${ehTodas ? '__TODAS__' : esc(col.id)}"
                          data-entry="${esc(pergunta.entryId)}"
                          data-valor="${esc(opt.valor)}"
                          aria-pressed="${ativo}">${esc(opt.valor)}</button>`;
        })
        .join('')}
      ${min || max ? `<span class="aval-escala__leg">${esc(min)} → ${esc(max)}</span>` : ''}
    </div>`;
}

function renderCelulaBulk(pergunta, store) {
  if (pergunta.papel !== 'pergunta') {
    return `<span class="aval-todas-indisponivel">Por disciplina</span>`;
  }

  const resumo = store.resumoEmTodas(pergunta.entryId, pergunta.tipo);

  if (pergunta.tipo === 'scale') {
    return renderCelulaEscala(
      pergunta,
      null,
      resumo.estado === 'uniforme' ? resumo.valor : null,
      { ehTodas: true }
    );
  }

  if (resumo.estado === 'uniforme') {
    return `
      <button type="button"
              class="aval-cel-btn aval-cel-btn--todas"
              data-abrir-popover="__TODAS__"
              data-entry="${esc(pergunta.entryId)}"
              title="Aplicar em todas as disciplinas">
        ${renderTagCelula(pergunta, resumo.valor, '', { placeholder: 'Aplicar a todas…' })}
      </button>`;
  }

  if (resumo.estado === 'misto') {
    return `
      <button type="button"
              class="aval-cel-btn aval-cel-btn--todas"
              data-abrir-popover="__TODAS__"
              data-entry="${esc(pergunta.entryId)}"
              title="Respostas diferentes entre disciplinas — clique para padronizar todas">
        <span class="tag-pill tag-pill--misto">Misto (${resumo.qtdPreenchidas}/${resumo.total}) ${icone('chevron', 'tag-pill__chev')}</span>
      </button>`;
  }

  return `
    <button type="button"
            class="aval-cel-btn aval-cel-btn--todas"
            data-abrir-popover="__TODAS__"
            data-entry="${esc(pergunta.entryId)}"
            title="Aplicar a mesma resposta em todas as colunas">
      <span class="tag-pill tag-pill--vazio">Todas… ${icone('chevron', 'tag-pill__chev')}</span>
    </button>`;
}

function renderCelulaDisciplina(pergunta, col, store, { mostrarErros = false } = {}) {
  const ativa = perguntaAtivaNaColuna(pergunta, col.respostas);
  const travada = col.statusEnvio === 'enviado';

  if (!ativa && pergunta.dependeDe) {
    return `<span class="aval-nao-aplica" title="Disponível apenas se a frequência for menor que 85%">N/A (freq. ≥ 85%)</span>`;
  }

  const val = col.respostas[pergunta.entryId];
  const outro = col.outroTextos?.[pergunta.entryId] ?? '';
  const validacao = mostrarErros ? validarColuna(col, store.schema) : null;
  const comErro = Boolean(validacao?.faltantes.some((f) => f.entryId === pergunta.entryId));

  if (pergunta.tipo === 'scale') {
    return `
      <div class="aval-cel-wrap ${comErro ? 'is-erro' : ''}" data-celula="${esc(col.id)}::${esc(pergunta.entryId)}">
        ${renderCelulaEscala(pergunta, col, val, { travada })}
      </div>`;
  }

  let dicaProf = '';
  if (pergunta.papel === 'professor' && !val && col.professoresSugeridos?.length) {
    dicaProf = `<span class="aval-cel-dica">SAGRES: ${esc(col.professoresSugeridos.join(' / '))}</span>`;
  }

  const placeholder =
    pergunta.papel === 'disciplina'
      ? 'Escolher disciplina…'
      : pergunta.papel === 'professor'
        ? 'Escolher professor(a)…'
        : 'Selecionar…';

  return `
    <div class="aval-cel-wrap ${comErro ? 'is-erro' : ''}" data-celula="${esc(col.id)}::${esc(pergunta.entryId)}">
      <button type="button"
              class="aval-cel-btn"
              ${travada ? 'disabled' : ''}
              data-abrir-popover="${esc(col.id)}"
              data-entry="${esc(pergunta.entryId)}">
        ${renderTagCelula(pergunta, val, outro, { placeholder })}
      </button>
      ${dicaProf}
    </div>`;
}

/**
 * Renderiza a planilha principal (Desktop) e a visão adaptada por abas (Mobile).
 */
export function renderTabelaAvaliacao(
  container,
  store,
  { mostrarErros = false, abaMobile = 'todas' } = {}
) {
  const schema = store.schema;
  const colunas = store.obterColunas();

  const winX = window.scrollX;
  const winY = window.scrollY;
  const wrapAnterior = container.querySelector('.aval-tabela-wrap');
  const tabelaTop = wrapAnterior?.scrollTop ?? 0;
  const tabelaLeft = wrapAnterior?.scrollLeft ?? 0;
  const mobTabsAnterior = container.querySelector('.aval-mob-tabs');
  const mobTabsLeft = mobTabsAnterior?.scrollLeft ?? 0;
  const alturaAnterior = container.offsetHeight;

  if (!colunas.length) {
    container.innerHTML = `
      <div class="aval-vazio">
        ${icone('documento')}
        <strong>Nenhuma disciplina adicionada ainda</strong>
        <span>Sincronize com sua Grade Semestral ou clique em "+ Adicionar disciplina" para montar a tabela.</span>
        <button type="button" class="btn btn--primary" data-acao="add-coluna">${icone('mais')} Adicionar disciplina</button>
      </div>`;
    return;
  }

  const identificacao = schema.perguntas.filter((p) => p.papel !== 'pergunta');
  const questoes = schema.perguntas.filter((p) => p.papel === 'pergunta');
  const todasPerguntas = [...identificacao, ...questoes];

  const cabecalhosCols = colunas
    .map((col, idx) => {
      const prog = store.progressoColuna(col);
      const codigo = store.tituloColuna(col, idx);
      const nomeCurto = store.nomeCurtoColuna(col);
      const enviada = col.statusEnvio === 'enviado';
      const temDiscEProf =
        (!store.qDisc || Boolean(col.respostas[store.qDisc.entryId])) &&
        (!store.qProf || Boolean(col.respostas[store.qProf.entryId]));

      let badgeStatus;
      if (enviada) {
        badgeStatus = `<span class="badge badge--success">${icone('check')} Enviado</span>`;
      } else if (col.validada && temDiscEProf) {
        badgeStatus = `<button type="button" class="aval-col-badge is-validada" data-acao="toggle-validar" data-col="${esc(col.id)}" title="Disciplina e professor validados (clique para marcar revisão)">${icone('check')} Validada</button>`;
      } else {
        badgeStatus = `<button type="button" class="aval-col-badge is-pendente" data-acao="toggle-validar" data-col="${esc(col.id)}" title="Confira disciplina e professor e clique para validar">${icone('alerta')} Validar</button>`;
      }

      return `
        <th scope="col" class="aval-th-col ${enviada ? 'is-enviada' : ''}" data-col-id="${esc(col.id)}">
          <div class="aval-col-head">
            <div class="aval-col-head__topo">
              <strong class="aval-col-head__cod">${esc(codigo)}</strong>
              ${col.turmaNumero ? `<span class="aval-col-head__turma">${esc(col.turmaNumero)}</span>` : ''}
              <div class="aval-col-head__acoes">
                ${
                  !enviada
                    ? `<button type="button" class="aval-col-ico" data-acao="duplicar-col" data-col="${esc(col.id)}" title="Duplicar disciplina (ex.: 2º professor)">${icone('copiar')}</button>`
                    : `<button type="button" class="aval-col-ico" data-acao="reabrir-col" data-col="${esc(col.id)}" title="Reabrir para novo envio">${icone('atualizar')}</button>`
                }
                <button type="button" class="aval-col-ico aval-col-ico--rm" data-acao="remover-col" data-col="${esc(col.id)}" title="Remover coluna">${icone('x')}</button>
              </div>
            </div>
            <span class="aval-col-head__nome" title="${esc(nomeCurto)}">${esc(nomeCurto)}</span>
            <div class="aval-col-head__rodape">
              ${badgeStatus}
              <span class="aval-col-head__prog ${prog.completa ? 'is-completa' : ''}">
                ${prog.preenchidasObrig}/${prog.totalObrig}
              </span>
            </div>
          </div>
        </th>`;
    })
    .join('');

  const linhasDesktop = todasPerguntas
    .map((p, idx) => {
      const ehIdent = p.papel !== 'pergunta';
      return `
        <tr class="aval-tr ${ehIdent ? 'is-identificacao' : ''}" data-entry-row="${esc(p.entryId)}">
          <th scope="row" class="aval-td-pergunta">
            <div class="aval-perg">
              <span class="aval-perg__num">${idx + 1}</span>
              <div class="aval-perg__texto">
                <span class="aval-perg__rotulo" title="${esc(p.titulo)}">
                  ${esc(p.rotuloCurto || p.titulo)}
                  ${p.obrigatoria ? '<abbr class="aval-req" title="Obrigatória">*</abbr>' : ''}
                </span>
                ${p.titulo !== p.rotuloCurto ? `<span class="aval-perg__sub">${esc(p.titulo)}</span>` : ''}
                ${p.descricao ? `<span class="aval-perg__desc">${esc(p.descricao)}</span>` : ''}
              </div>
            </div>
          </th>
          <td class="aval-td-todas">
            ${renderCelulaBulk(p, store)}
          </td>
          ${colunas
            .map(
              (col) => `
            <td class="aval-td-valor ${col.statusEnvio === 'enviado' ? 'is-enviada' : ''}">
              ${renderCelulaDisciplina(p, col, store, { mostrarErros })}
            </td>`
            )
            .join('')}
        </tr>`;
    })
    .join('');

  // Visão Mobile em abas (Todas em lote ou 1 disciplina por vez)
  const colMobile =
    abaMobile !== 'todas' ? colunas.find((c) => c.id === abaMobile) ?? colunas[0] : null;

  const tabsMobileHtml = `
    <div class="aval-mob-tabs" role="tablist" aria-label="Selecionar visão de preenchimento">
      <button type="button" role="tab" class="aval-mob-tab ${!colMobile ? 'is-ativo' : ''}" data-aval-tab="todas">
        Preencher todas (${colunas.length})
      </button>
      ${colunas
        .map((c, idx) => {
          const prog = store.progressoColuna(c);
          const cod = store.tituloColuna(c, idx);
          const ativa = colMobile?.id === c.id;
          return `
            <button type="button" role="tab" class="aval-mob-tab ${ativa ? 'is-ativo' : ''}" data-aval-tab="${esc(c.id)}">
              <span>${esc(cod)}</span>
              <small>${c.statusEnvio === 'enviado' ? '✓' : `${prog.preenchidasObrig}/${prog.totalObrig}`}</small>
            </button>`;
        })
        .join('')}
    </div>`;

  let cardsMobileHtml;
  if (!colMobile) {
    cardsMobileHtml = `
      <div class="aval-mob-banner">
        <strong>Modo em lote:</strong> o que você escolher aqui preenche automaticamente todas as ${colunas.length} disciplinas de uma vez. Depois toque na aba de cada matéria para ajustar o que for individual.
      </div>
      <div class="aval-mob-lista">
        ${questoes
          .map(
            (p, idx) => `
          <div class="aval-mob-card">
            <div class="aval-mob-card__topo">
              <span class="aval-perg__num">${identificacao.length + idx + 1}</span>
              <div class="aval-perg__texto">
                <strong class="aval-perg__rotulo">${esc(p.rotuloCurto || p.titulo)} ${p.obrigatoria ? '<abbr class="aval-req">*</abbr>' : ''}</strong>
                ${p.titulo !== p.rotuloCurto ? `<span class="aval-perg__sub">${esc(p.titulo)}</span>` : ''}
              </div>
            </div>
            <div class="aval-mob-card__campo">
              ${renderCelulaBulk(p, store)}
            </div>
          </div>`
          )
          .join('')}
      </div>`;
  } else {
    const idxCol = colunas.findIndex((c) => c.id === colMobile.id);
    const enviada = colMobile.statusEnvio === 'enviado';
    cardsMobileHtml = `
      <div class="aval-mob-col-info">
        <div>
          <strong>${esc(store.tituloColuna(colMobile, idxCol))}</strong>
          <span>${esc(store.nomeCurtoColuna(colMobile))}</span>
        </div>
        <div class="aval-mob-col-info__acoes">
          ${
            !enviada
              ? `<button type="button" class="aval-col-badge ${colMobile.validada ? 'is-validada' : 'is-pendente'}" data-acao="toggle-validar" data-col="${esc(colMobile.id)}">
                  ${icone(colMobile.validada ? 'check' : 'alerta')} ${colMobile.validada ? 'Validada' : 'Validar'}
                </button>`
              : `<span class="badge badge--success">${icone('check')} Enviado</span>`
          }
          <button type="button" class="btn btn--icon btn--sm btn--ghost btn--danger" data-acao="remover-col" data-col="${esc(colMobile.id)}" aria-label="Remover disciplina">${icone('lixeira')}</button>
        </div>
      </div>
      <div class="aval-mob-lista">
        ${todasPerguntas
          .map(
            (p, idx) => `
          <div class="aval-mob-card ${p.papel !== 'pergunta' ? 'is-identificacao' : ''}">
            <div class="aval-mob-card__topo">
              <span class="aval-perg__num">${idx + 1}</span>
              <div class="aval-perg__texto">
                <strong class="aval-perg__rotulo">${esc(p.rotuloCurto || p.titulo)} ${p.obrigatoria ? '<abbr class="aval-req">*</abbr>' : ''}</strong>
                ${p.titulo !== p.rotuloCurto ? `<span class="aval-perg__sub">${esc(p.titulo)}</span>` : ''}
              </div>
            </div>
            <div class="aval-mob-card__campo">
              ${renderCelulaDisciplina(p, colMobile, store, { mostrarErros })}
            </div>
          </div>`
          )
          .join('')}
      </div>`;
  }

  if (alturaAnterior > 0) {
    container.style.minHeight = `${alturaAnterior}px`;
  }

  container.innerHTML = `
    <div class="aval-tabela-wrap">
      <table class="aval-tabela">
        <thead>
          <tr>
            <th scope="col" class="aval-th-pergunta">Pergunta do formulário</th>
            <th scope="col" class="aval-th-todas">
              <span>Aplicar a todas</span>
              <small>Preenche todas de uma vez</small>
            </th>
            ${cabecalhosCols}
          </tr>
        </thead>
        <tbody>
          ${linhasDesktop}
        </tbody>
      </table>
    </div>
    <div class="aval-mobile-wrap">
      ${tabsMobileHtml}
      ${cardsMobileHtml}
    </div>`;

  const novoWrap = container.querySelector('.aval-tabela-wrap');
  if (novoWrap) {
    novoWrap.scrollTop = tabelaTop;
    novoWrap.scrollLeft = tabelaLeft;
  }
  const novasTabs = container.querySelector('.aval-mob-tabs');
  if (novasTabs) {
    novasTabs.scrollLeft = mobTabsLeft;
  }
  container.style.minHeight = '';
  if (window.scrollX !== winX || window.scrollY !== winY) {
    window.scrollTo(winX, winY);
  }
}
