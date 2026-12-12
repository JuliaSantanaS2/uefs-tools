import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { toast } from '../../../shared/toast.js';
import { formatarTamanho } from '../domain/classifier.js';
import {
  MAX_TAMANHO_ENVIO_MB,
  enviarContribuicaoMaterial,
  validarArquivoContribuicao,
} from '../data/driveService.js';

const TIPOS_OPCOES = [
  { id: '', nome: 'Opcional — escolher tipo' },
  { id: 'Prova', nome: 'Prova' },
  { id: 'Atividade', nome: 'Atividade / Lista' },
  { id: 'Livro', nome: 'Livro' },
  { id: 'Problema (MI)', nome: 'Problema (MI)' },
  { id: 'Gabarito', nome: 'Gabarito' },
  { id: 'Material', nome: 'Material de estudo' },
];

/**
 * Modal "Contribuir com o acervo":
 * Permite enviar PDF ou tirar foto direto pelo celular + descrição (e tags opcionais)
 * para uma pasta privada de revisão no Google Drive, sem banco de dados.
 */
export function abrirModalContribuir({ semestres = [], disciplinas = [] }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--contribuir';
  dialog.setAttribute('aria-labelledby', 'contrib-titulo');
  document.body.appendChild(dialog);

  let arquivoSelecionado = null;
  let previewImgUrl = '';
  let enviando = false;
  let erro = '';
  let enviado = false;

  const campos = {
    descricao: '',
    semestre: '',
    disciplina: '',
    categoria: '',
  };

  function limparPreviewImg() {
    if (previewImgUrl) {
      URL.revokeObjectURL(previewImgUrl);
      previewImgUrl = '';
    }
  }

  function definirArquivo(file) {
    if (!file) return;
    const valid = validarArquivoContribuicao(file);
    if (!valid.ok) {
      erro = valid.motivo;
      render();
      return;
    }
    erro = '';
    limparPreviewImg();
    arquivoSelecionado = file;
    if (file.type.startsWith('image/')) {
      previewImgUrl = URL.createObjectURL(file);
    }
    render();
  }

  function render() {
    if (enviado) {
      dialog.innerHTML = `
        <div class="modal__header">
          <h2 class="modal__title" id="contrib-titulo">${icone('check', 'icone-titulo')} Contribuição enviada</h2>
          <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
        </div>
        <div class="modal__body contrib-sucesso">
          <div class="contrib-sucesso__icone">${icone('check')}</div>
          <h3>Obrigado por contribuir!</h3>
          <p>Seu arquivo foi enviado para a pasta de revisão. Depois de conferido, ele será adicionado à pasta certa do acervo.</p>
          <div class="contrib-sucesso__acoes">
            <button type="button" class="btn" data-acao="enviar-outro">${icone('mais')} Enviar outro arquivo</button>
            <button type="button" class="btn btn--primary" data-acao="fechar">Fechar</button>
          </div>
        </div>`;
      return;
    }

    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="contrib-titulo">${icone('upload', 'icone-titulo')} Contribuir com o acervo</h2>
          <p class="modal__subtitle">Envie uma prova antiga, lista ou foto. O arquivo passa por revisão antes de aparecer no banco.</p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
      </div>

      <form class="modal__body contrib-form" id="form-contribuir">
        ${erro ? `<p class="contrib-erro" role="alert">${icone('alerta')} <span>${esc(erro)}</span></p>` : ''}

        <div class="contrib-upload">
          <input type="file" id="contrib-arquivo" class="sr-only"
                 accept="application/pdf,image/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt" />
          <input type="file" id="contrib-camera" class="sr-only"
                 accept="image/*" capture="environment" />

          ${
            arquivoSelecionado
              ? `<div class="contrib-file">
                  ${previewImgUrl ? `<img src="${esc(previewImgUrl)}" alt="Prévia da foto" class="contrib-file__thumb" />` : `<span class="contrib-file__ico">${icone('documento')}</span>`}
                  <div class="contrib-file__info">
                    <strong>${esc(arquivoSelecionado.name)}</strong>
                    <span>${esc(formatarTamanho(arquivoSelecionado.size) || 'Arquivo selecionado')}</span>
                  </div>
                  <button type="button" class="btn btn--sm btn--ghost" data-acao="remover-arquivo" ${enviando ? 'disabled' : ''}>${icone('x')} Trocar</button>
                </div>`
              : `<div class="contrib-drop">
                  <p class="contrib-drop__titulo">Escolha um PDF, documento ou tire uma foto da prova</p>
                  <div class="contrib-drop__botoes">
                    <button type="button" class="btn btn--sm btn--primary" data-acao="escolher-arquivo">
                      ${icone('upload')} Escolher PDF ou imagem
                    </button>
                    <button type="button" class="btn btn--sm" data-acao="tirar-foto">
                      ${icone('camera')} Tirar foto
                    </button>
                  </div>
                  <span class="contrib-drop__hint">Formatos aceitos: PDF, JPG, PNG, WEBP e Office · Máximo ${MAX_TAMANHO_ENVIO_MB} MB</span>
                </div>`
          }
        </div>

        <label class="field" for="contrib-descricao">
          <span class="field__label">Descrição do material *</span>
          <input type="text" id="contrib-descricao" class="input"
                 placeholder="Ex.: Primeira prova de Circuitos Elétricos (2025.2)"
                 value="${esc(campos.descricao)}" maxlength="160" required ${enviando ? 'disabled' : ''} />
        </label>

        <details class="contrib-opcionais" ${campos.semestre || campos.disciplina || campos.categoria ? 'open' : ''}>
          <summary>Adicionar tags (opcional — ajuda a organizar mais rápido)</summary>
          <div class="contrib-opcionais__grid">
            <label class="field" for="contrib-semestre">
              <span class="field__label">Semestre</span>
              <select id="contrib-semestre" class="select" ${enviando ? 'disabled' : ''}>
                <option value="">Opcional</option>
                ${semestres
                  .map((s) => `<option value="${esc(s)}" ${campos.semestre === s ? 'selected' : ''}>${esc(s)}</option>`)
                  .join('')}
              </select>
            </label>

            <label class="field" for="contrib-categoria">
              <span class="field__label">Tipo</span>
              <select id="contrib-categoria" class="select" ${enviando ? 'disabled' : ''}>
                ${TIPOS_OPCOES.map(
                  (t) => `<option value="${esc(t.id)}" ${campos.categoria === t.id ? 'selected' : ''}>${esc(t.nome)}</option>`
                ).join('')}
              </select>
            </label>

            <label class="field contrib-opcionais__full" for="contrib-disciplina">
              <span class="field__label">Disciplina</span>
              <input type="text" id="contrib-disciplina" class="input" list="lista-discs-contrib"
                     placeholder="Ex.: Circuitos Elétricos, Cálculo I..."
                     value="${esc(campos.disciplina)}" maxlength="100" ${enviando ? 'disabled' : ''} />
              <datalist id="lista-discs-contrib">
                ${disciplinas.map((d) => `<option value="${esc(d)}"></option>`).join('')}
              </datalist>
            </label>
          </div>
        </details>

        <div class="modal__footer contrib-rodape">
          <button type="button" class="btn btn--ghost" data-acao="fechar" ${enviando ? 'disabled' : ''}>Cancelar</button>
          <button type="submit" class="btn btn--primary" ${enviando ? 'disabled' : ''}>
            ${enviando ? 'Enviando para revisão…' : `${icone('upload')} Enviar contribuição`}
          </button>
        </div>
      </form>`;

    dialog.querySelector('#contrib-arquivo')?.addEventListener('change', (e) => {
      definirArquivo(e.target.files?.[0]);
    });
    dialog.querySelector('#contrib-camera')?.addEventListener('change', (e) => {
      definirArquivo(e.target.files?.[0]);
    });
    dialog.querySelector('#contrib-descricao')?.addEventListener('input', (e) => {
      campos.descricao = e.target.value;
    });
    dialog.querySelector('#contrib-semestre')?.addEventListener('change', (e) => {
      campos.semestre = e.target.value;
    });
    dialog.querySelector('#contrib-categoria')?.addEventListener('change', (e) => {
      campos.categoria = e.target.value;
    });
    dialog.querySelector('#contrib-disciplina')?.addEventListener('input', (e) => {
      campos.disciplina = e.target.value;
    });

    dialog.querySelector('#form-contribuir')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (enviando) return;
      if (!arquivoSelecionado) {
        erro = 'Escolha um arquivo (PDF ou foto) antes de enviar.';
        render();
        return;
      }

      enviando = true;
      erro = '';
      render();

      try {
        await enviarContribuicaoMaterial({
          arquivo: arquivoSelecionado,
          ...campos,
        });
        enviando = false;
        enviado = true;
        limparPreviewImg();
        arquivoSelecionado = null;
        toast('Contribuição enviada para revisão!', 'success');
        render();
      } catch (err) {
        enviando = false;
        erro = err.message || 'Erro ao enviar arquivo.';
        render();
      }
    });
  }

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      if (!enviando) dialog.close();
      return;
    }

    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (acao === 'escolher-arquivo') {
      dialog.querySelector('#contrib-arquivo')?.click();
    } else if (acao === 'tirar-foto') {
      dialog.querySelector('#contrib-camera')?.click();
    } else if (acao === 'remover-arquivo') {
      limparPreviewImg();
      arquivoSelecionado = null;
      erro = '';
      render();
    } else if (acao === 'enviar-outro') {
      enviado = false;
      erro = '';
      campos.descricao = '';
      render();
    }
  });

  dialog.addEventListener('close', () => {
    limparPreviewImg();
    dialog.remove();
  });

  render();
  dialog.showModal();
  return () => dialog.open && dialog.close();
}
