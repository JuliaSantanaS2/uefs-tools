import { esc, normalizarTexto } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';

let fecharAtivo = null;

export function fecharPopoverAtivo() {
  if (fecharAtivo) fecharAtivo();
}

/**
 * Abre um menu flutuante (estilo lista suspensa com tags coloridas do Google Planilhas)
 * ancorado à célula clicada na tabela. Em telas estreitas, centraliza como modal compacto.
 */
export function abrirPopoverCelula({
  ancoraEl,
  pergunta,
  valorAtual,
  outroTextoAtual = '',
  tituloEscopo = '',
  aoSelecionar,
}) {
  fecharPopoverAtivo();

  const popover = document.createElement('div');
  popover.className = 'aval-pop';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', pergunta.rotuloCurto || pergunta.titulo);

  const ehCheckbox = pergunta.tipo === 'checkbox';
  const ehTexto = pergunta.tipo === 'paragraph' || pergunta.tipo === 'short_text';
  const temBusca = !ehTexto && pergunta.opcoes.length > 8;

  let busca = '';
  let selecionados = ehCheckbox ? new Set(Array.isArray(valorAtual) ? valorAtual : []) : null;
  let radioOutroAtivo = !ehCheckbox && valorAtual === '__other_option__';
  let textoOutro = String(outroTextoAtual ?? '');
  let textoLivre = ehTexto ? String(valorAtual ?? '') : '';

  function renderConteudo() {
    if (ehTexto) {
      popover.innerHTML = `
        <div class="aval-pop__topo">
          <div>
            ${tituloEscopo ? `<span class="aval-pop__escopo">${esc(tituloEscopo)}</span>` : ''}
            <strong class="aval-pop__titulo">${esc(pergunta.rotuloCurto || pergunta.titulo)}</strong>
          </div>
          <button type="button" class="btn btn--icon btn--sm btn--ghost" data-pop-fechar aria-label="Fechar">${icone('x')}</button>
        </div>
        <div class="aval-pop__texto-box">
          ${
            pergunta.tipo === 'paragraph'
              ? `<textarea class="input aval-pop__textarea" rows="4" placeholder="Escreva aqui (opcional)..." data-pop-texto>${esc(textoLivre)}</textarea>`
              : `<input type="text" class="input" placeholder="Digite sua resposta..." value="${esc(textoLivre)}" data-pop-texto />`
          }
        </div>
        <div class="aval-pop__rodape">
          <button type="button" class="btn btn--sm btn--ghost" data-pop-limpar>Limpar</button>
          <button type="button" class="btn btn--sm btn--primary" data-pop-confirmar>${icone('check')} Salvar</button>
        </div>`;
      return;
    }

    const q = normalizarTexto(busca);
    const opcoesFiltradas = q
      ? pergunta.opcoes.filter((o) => normalizarTexto(o.valor).includes(q))
      : pergunta.opcoes;

    popover.innerHTML = `
      <div class="aval-pop__topo">
        <div>
          ${tituloEscopo ? `<span class="aval-pop__escopo">${esc(tituloEscopo)}</span>` : ''}
          <strong class="aval-pop__titulo">${esc(pergunta.rotuloCurto || pergunta.titulo)}</strong>
        </div>
        <button type="button" class="btn btn--icon btn--sm btn--ghost" data-pop-fechar aria-label="Fechar">${icone('x')}</button>
      </div>
      ${
        temBusca
          ? `<div class="aval-pop__busca">
              ${icone('busca')}
              <input type="search" class="input input--sm" placeholder="Pesquisar opção..." value="${esc(busca)}" data-pop-busca autocomplete="off" />
            </div>`
          : ''
      }
      <div class="aval-pop__lista">
        ${
          opcoesFiltradas.length
            ? opcoesFiltradas
                .map((opt) => {
                  const ativo = ehCheckbox
                    ? selecionados.has(opt.valor)
                    : valorAtual === opt.valor;
                  return `
                    <button type="button"
                            class="aval-pop__opt ${ativo ? 'is-ativo' : ''}"
                            data-pop-valor="${esc(opt.valor)}"
                            aria-pressed="${ativo}">
                      ${
                        ehCheckbox
                          ? `<span class="aval-pop__check">${ativo ? icone('check') : ''}</span>`
                          : ''
                      }
                      <span class="tag-pill tag-pill--${opt.tom || 'neutro'}">${esc(opt.valor)}</span>
                      ${!ehCheckbox && ativo ? icone('check', 'aval-pop__check-dir') : ''}
                    </button>`;
                })
                .join('')
            : `<p class="aval-pop__vazio">Nenhuma opção encontrada para "${esc(busca)}".</p>`
        }
        ${
          pergunta.temOutro
            ? `<div class="aval-pop__outro">
                <button type="button"
                        class="aval-pop__opt ${(ehCheckbox ? selecionados.has('__other_option__') : radioOutroAtivo) ? 'is-ativo' : ''}"
                        data-pop-outro-toggle>
                  ${
                    ehCheckbox
                      ? `<span class="aval-pop__check">${selecionados.has('__other_option__') ? icone('check') : ''}</span>`
                      : ''
                  }
                  <span class="tag-pill tag-pill--neutro">Outro motivo / especificar…</span>
                </button>
                ${
                  (ehCheckbox ? selecionados.has('__other_option__') : radioOutroAtivo)
                    ? `<input type="text" class="input input--sm aval-pop__outro-input"
                              placeholder="Descreva aqui..."
                              value="${esc(textoOutro)}"
                              data-pop-outro-texto maxlength="160" />`
                    : ''
                }
              </div>`
            : ''
        }
      </div>
      <div class="aval-pop__rodape">
        <button type="button" class="btn btn--sm btn--ghost" data-pop-limpar>Limpar</button>
        ${
          ehCheckbox || (pergunta.temOutro && radioOutroAtivo)
            ? `<button type="button" class="btn btn--sm btn--primary" data-pop-confirmar>${icone('check')} Aplicar</button>`
            : ''
        }
      </div>`;
  }

  function posicionar() {
    if (window.matchMedia('(max-width: 640px)').matches || !ancoraEl) {
      popover.classList.add('is-mobile-sheet');
      popover.style.width = '';
      popover.style.top = '';
      popover.style.left = '';
      return;
    }

    popover.classList.remove('is-mobile-sheet');
    const rect = ancoraEl.getBoundingClientRect();
    const popW = Math.min(360, window.innerWidth - 24);
    popover.style.width = `${popW}px`;

    const alturaReal = popover.offsetHeight || popover.getBoundingClientRect().height || 240;
    const popH = Math.min(alturaReal, window.innerHeight - 24);

    let left = rect.left;
    if (left + popW > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - popW - 12);
    }

    let top = rect.bottom + 6;
    if (top + popH > window.innerHeight - 12) {
      const acima = rect.top - popH - 6;
      top = acima >= 12 ? acima : Math.max(12, Math.min(rect.top, window.innerHeight - popH - 12));
    }

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  renderConteudo();
  document.body.appendChild(popover);
  posicionar();

  if (temBusca) popover.querySelector('[data-pop-busca]')?.focus({ preventScroll: true });
  else if (ehTexto) popover.querySelector('[data-pop-texto]')?.focus({ preventScroll: true });

  const aoClicarFora = (e) => {
    if (popover.contains(e.target) || (ancoraEl && ancoraEl.contains(e.target))) return;
    fechar();
  };
  const aoTeclar = (e) => {
    if (e.key === 'Escape') fechar();
  };
  const aoRolar = (e) => {
    if (popover.contains(e.target)) return;
    posicionar();
  };

  function fechar() {
    document.removeEventListener('pointerdown', aoClicarFora, true);
    document.removeEventListener('keydown', aoTeclar);
    window.removeEventListener('resize', posicionar);
    window.removeEventListener('scroll', aoRolar, true);
    popover.remove();
    if (fecharAtivo === fechar) fecharAtivo = null;
  }

  fecharAtivo = fechar;
  setTimeout(() => {
    document.addEventListener('pointerdown', aoClicarFora, true);
    document.addEventListener('keydown', aoTeclar);
    window.addEventListener('resize', posicionar);
    window.addEventListener('scroll', aoRolar, true);
  }, 0);

  popover.addEventListener('input', (e) => {
    if (e.target.matches('[data-pop-busca]')) {
      busca = e.target.value;
      const lista = popover.querySelector('.aval-pop__lista');
      const pos = e.target.selectionStart;
      renderConteudo();
      posicionar();
      const novaBusca = popover.querySelector('[data-pop-busca]');
      if (novaBusca) {
        novaBusca.focus({ preventScroll: true });
        novaBusca.setSelectionRange(pos, pos);
      }
      if (lista) lista.scrollTop = 0;
      return;
    }

    if (e.target.matches('[data-pop-outro-texto]')) {
      textoOutro = e.target.value;
      return;
    }

    if (e.target.matches('[data-pop-texto]')) {
      textoLivre = e.target.value;
    }
  });

  popover.addEventListener('click', (e) => {
    if (e.target.closest('[data-pop-fechar]')) {
      fechar();
      return;
    }

    if (e.target.closest('[data-pop-limpar]')) {
      aoSelecionar(ehCheckbox ? [] : '', '');
      fechar();
      return;
    }

    if (e.target.closest('[data-pop-confirmar]')) {
      if (ehTexto) {
        aoSelecionar(textoLivre.trim(), '');
      } else if (ehCheckbox) {
        aoSelecionar([...selecionados], textoOutro.trim());
      } else if (radioOutroAtivo) {
        aoSelecionar('__other_option__', textoOutro.trim());
      }
      fechar();
      return;
    }

    if (e.target.closest('[data-pop-outro-toggle]')) {
      if (ehCheckbox) {
        if (selecionados.has('__other_option__')) selecionados.delete('__other_option__');
        else selecionados.add('__other_option__');
      } else {
        radioOutroAtivo = !radioOutroAtivo;
      }
      renderConteudo();
      posicionar();
      popover.querySelector('[data-pop-outro-texto]')?.focus({ preventScroll: true });
      return;
    }

    const btnOpt = e.target.closest('[data-pop-valor]');
    if (!btnOpt) return;
    const val = btnOpt.dataset.popValor;

    if (ehCheckbox) {
      if (selecionados.has(val)) selecionados.delete(val);
      else selecionados.add(val);
      renderConteudo();
      posicionar();
    } else {
      aoSelecionar(val, '');
      fechar();
    }
  });

  return fechar;
}
