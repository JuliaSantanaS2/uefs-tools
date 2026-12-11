import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { toast } from '../../../shared/toast.js';
import { normalizarRotuloFerias } from '../domain/semestres.js';

/**
 * Modal para adicionar um novo semestre ao planejamento:
 * - Semestre regular extra (ex.: 11º SEM)
 * - Semestre de férias / período especial UEFS com "E" (ex.: 2026.2E),
 *   com escolha de posição entre os semestres existentes.
 */
export function abrirModalNovoSemestre({ store }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--sm modal--novo-sem';
  dialog.setAttribute('aria-labelledby', 'novo-sem-titulo');
  document.body.appendChild(dialog);

  const { semestres } = store.obterEstado();
  const proximoRegular =
    (store.semestresPadrao ?? 10) + semestres.filter((s) => s.tipo === 'regular' && !s.padrao).length + 1;

  let tipo = 'regular';
  let rotuloFerias = '2026.2E';
  let aposSemId = semestres[semestres.length - 1]?.id ?? '';
  let erro = '';

  function render() {
    const previewFerias = normalizarRotuloFerias(rotuloFerias);

    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="novo-sem-titulo">${icone('mais', 'icone-titulo')} Adicionar semestre</h2>
          <p class="modal__subtitle">Adicione um semestre regular extra ou um semestre de férias (especial).</p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
      </div>

      <form class="modal__body novo-sem__body" id="form-novo-sem">
        ${erro ? `<p class="grad-modal__erro" role="alert">${icone('alerta')} <span>${esc(erro)}</span></p>` : ''}

        <div class="novo-sem__tipos" role="radiogroup" aria-label="Tipo de semestre">
          <button type="button" class="novo-sem__card ${tipo === 'regular' ? 'is-ativo' : ''}" data-tipo="regular" aria-pressed="${tipo === 'regular'}">
            <strong>Semestre regular</strong>
            <span>Cria o ${proximoRegular}º SEM ao final do planejamento.</span>
          </button>
          <button type="button" class="novo-sem__card ${tipo === 'ferias' ? 'is-ativo' : ''}" data-tipo="ferias" aria-pressed="${tipo === 'ferias'}">
            <strong>Semestre de férias (E)</strong>
            <span>Período especial com <strong>E</strong> ao final (ex.: 2026.2E).</span>
          </button>
        </div>

        ${
          tipo === 'ferias'
            ? `
            <div class="novo-sem__ferias">
              <label class="field" for="novo-sem-rotulo">
                <span class="field__label">Período do semestre de férias</span>
                <div class="novo-sem__input-row">
                  <input type="text" id="novo-sem-rotulo" class="input"
                         value="${esc(rotuloFerias)}" placeholder="Ex.: 2026.2E" maxlength="16" autocomplete="off" />
                  <span class="novo-sem__preview" id="novo-sem-preview" title="Como aparecerá na coluna">${esc(previewFerias)}</span>
                </div>
                <span class="grad-modal__hint">O <strong>E</strong> no final (padrão UEFS para semestre especial/férias) é garantido automaticamente.</span>
              </label>

              <label class="field" for="novo-sem-posicao">
                <span class="field__label">Onde posicionar no planejamento</span>
                <select id="novo-sem-posicao" class="select">
                  ${semestres
                    .map(
                      (s, idx) =>
                        `<option value="${esc(s.id)}" ${aposSemId === s.id ? 'selected' : ''}>Após ${esc(s.rotulo)}${idx === semestres.length - 1 ? ' (no final)' : ''}</option>`
                    )
                    .join('')}
                </select>
              </label>
            </div>`
            : ''
        }

        <div class="modal__footer novo-sem__rodape">
          <button type="button" class="btn btn--ghost" data-acao="fechar">Cancelar</button>
          <button type="submit" class="btn btn--primary">${icone('mais')} Adicionar semestre</button>
        </div>
      </form>`;

    const inputRotulo = dialog.querySelector('#novo-sem-rotulo');
    const previewEl = dialog.querySelector('#novo-sem-preview');
    inputRotulo?.addEventListener('input', () => {
      rotuloFerias = inputRotulo.value;
      if (previewEl) previewEl.textContent = normalizarRotuloFerias(rotuloFerias);
    });

    const selPos = dialog.querySelector('#novo-sem-posicao');
    selPos?.addEventListener('change', () => {
      aposSemId = selPos.value;
    });

    dialog.querySelector('#form-novo-sem')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const res =
        tipo === 'ferias'
          ? store.adicionarSemestre({ tipo: 'ferias', rotulo: rotuloFerias, aposSemId })
          : store.adicionarSemestre({ tipo: 'regular' });

      if (!res.ok) {
        erro = res.motivo;
        render();
        return;
      }

      toast(
        tipo === 'ferias'
          ? `Semestre de férias ${res.semestre.rotulo} adicionado`
          : `${res.semestre.rotuloLongo} adicionado`,
        'success'
      );
      dialog.close();
    });
  }

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }
    const btnTipo = e.target.closest('[data-tipo]');
    if (btnTipo) {
      tipo = btnTipo.dataset.tipo;
      erro = '';
      render();
      if (tipo === 'ferias') {
        const inp = dialog.querySelector('#novo-sem-rotulo');
        inp?.focus();
        inp?.select();
      }
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  render();
  dialog.showModal();
  return () => dialog.open && dialog.close();
}
