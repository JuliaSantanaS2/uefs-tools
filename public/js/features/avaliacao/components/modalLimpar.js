import { icone } from '../../../shared/icons.js';

/**
 * Diálogo para escolher entre limpar apenas as respostas das perguntas
 * ou limpar também todas as disciplinas da tabela.
 * Retorna Promise<'respostas' | 'tudo' | null>.
 */
export function abrirModalLimpar() {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal modal--sm';
    dialog.setAttribute('aria-labelledby', 'aval-limpar-titulo');
    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="aval-limpar-titulo">O que deseja limpar?</h2>
          <p class="modal__subtitle">Escolha se quer apagar só as respostas ou remover também todas as disciplinas.</p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-limpar-op="cancelar" aria-label="Fechar">${icone('x')}</button>
      </div>
      <div class="modal__body aval-limpar-opcoes">
        <button type="button" class="aval-limpar-btn" data-limpar-op="respostas">
          <strong>Limpar apenas as respostas</strong>
          <span>Mantém as disciplinas e os professores selecionados na tabela.</span>
        </button>
        <button type="button" class="aval-limpar-btn aval-limpar-btn--perigo" data-limpar-op="tudo">
          <strong>Limpar disciplinas e respostas</strong>
          <span>Remove todas as disciplinas da tabela e recomeça com uma coluna em branco.</span>
        </button>
      </div>
      <div class="modal__footer">
        <button type="button" class="btn" data-limpar-op="cancelar">Cancelar</button>
      </div>`;

    document.body.appendChild(dialog);

    let escolha = null;
    dialog.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-limpar-op]');
      if (btn) {
        const op = btn.dataset.limparOp;
        escolha = op === 'respostas' || op === 'tudo' ? op : null;
        dialog.close();
      } else if (e.target === dialog) {
        dialog.close();
      }
    });

    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(escolha);
    });

    dialog.showModal();
    dialog.querySelector('[data-limpar-op="cancelar"]')?.focus();
  });
}
