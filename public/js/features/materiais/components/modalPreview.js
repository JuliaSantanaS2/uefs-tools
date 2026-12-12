import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';

/**
 * Modal de pré-visualização embutida de arquivos do Google Drive (/preview).
 * Permite consultar PDFs, Google Docs e Planilhas sem sair do Ecomp Tools.
 */
export function abrirModalPreviewMaterial(item) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--preview-mat';
  dialog.setAttribute('aria-labelledby', 'preview-mat-titulo');
  document.body.appendChild(dialog);

  const caminhoTexto = [item.semestre, item.disciplina, item.subpasta].filter(Boolean).join(' › ');

  dialog.innerHTML = `
    <div class="modal__header preview-mat__topo">
      <div class="preview-mat__info">
        <div class="preview-mat__tags">
          <span class="mat-cat mat-cat--${esc(item.categoria)}">${esc(item.categoriaNome)}</span>
          ${item.ehGabarito && item.categoria !== 'gabarito' ? '<span class="mat-gab-tag">Gabarito</span>' : ''}
          ${item.periodo ? `<span class="badge">${esc(item.periodo)}</span>` : ''}
        </div>
        <h2 class="modal__title" id="preview-mat-titulo">${esc(item.nome)}</h2>
        ${caminhoTexto ? `<p class="modal__subtitle">${esc(caminhoTexto)}</p>` : ''}
      </div>
      <div class="preview-mat__acoes">
        ${
          item.urlDownload
            ? `<a href="${esc(item.urlDownload)}" target="_blank" rel="noopener noreferrer" class="btn btn--sm">
                ${icone('exportar')} <span>Baixar</span>
              </a>`
            : ''
        }
        ${
          item.urlVisualizar
            ? `<a href="${esc(item.urlVisualizar)}" target="_blank" rel="noopener noreferrer" class="btn btn--sm btn--primary">
                ${icone('externo')} <span>Abrir no Drive</span>
              </a>`
            : ''
        }
        <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
      </div>
    </div>
    <div class="preview-mat__corpo">
      ${
        item.urlPreview
          ? `<iframe class="preview-mat__frame" src="${esc(item.urlPreview)}" title="${esc(item.nome)}" allow="autoplay" loading="lazy"></iframe>`
          : `<div class="estado-vazio preview-mat__fallback">
              ${icone('documento')}
              <strong>Pré-visualização indisponível no modo de exemplo</strong>
              <span>Conecte a URL do Google Apps Script para visualizar os arquivos diretamente aqui, ou abra a pasta no Google Drive.</span>
              ${
                item.urlVisualizar
                  ? `<a href="${esc(item.urlVisualizar)}" target="_blank" rel="noopener noreferrer" class="btn btn--primary btn--sm">
                      ${icone('externo')} Abrir pasta no Google Drive
                    </a>`
                  : ''
              }
            </div>`
      }
    </div>`;

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  return () => dialog.open && dialog.close();
}
