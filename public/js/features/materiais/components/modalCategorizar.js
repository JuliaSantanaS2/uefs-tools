import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { toast } from '../../../shared/toast.js';
import {
  CATEGORIAS_MATERIAIS,
  UNIDADES_MATERIAIS,
  calcularStatusCategorizacao,
  validarPeriodoLetivo,
} from '../domain/materiaisSchema.js';
import { categorizarMaterialBanco } from '../data/materiaisApi.js';

/**
 * Modal de categorização colaborativa para classificar um material "Sem categoria"
 * ou ajustar os metadados de um material existente.
 */
export function abrirModalCategorizarMaterial({ item, aoSalvar }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--sm';
  dialog.setAttribute('aria-labelledby', 'cat-mat-titulo');
  document.body.appendChild(dialog);

  let salvando = false;
  let erro = '';

  const form = {
    titulo: item.titulo || item.nome || '',
    disciplina_codigo: item.disciplina_codigo || '',
    periodo_letivo: item.periodo_letivo || '',
    unidade: item.unidade || '',
    categoria: item.status_categorizacao === 'sem_categoria' ? '' : item.categoria || '',
  };

  function render() {
    const pronto = calcularStatusCategorizacao(form) === 'categorizado';
    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="cat-mat-titulo">${icone('editar', 'icone-titulo')} Categorizar material</h2>
          <p class="modal__subtitle">Preencha disciplina, período, unidade e categoria para organizar o acervo.</p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar" ${salvando ? 'disabled' : ''}>${icone('x')}</button>
      </div>
      <form class="modal__body contrib-form" id="form-cat-mat">
        ${erro ? `<p class="contrib-erro" role="alert">${icone('alerta')} <span>${esc(erro)}</span></p>` : ''}
        <label class="field">
          <span class="field__label">Título</span>
          <input type="text" name="titulo" class="input" value="${esc(form.titulo)}" required maxlength="160" />
        </label>
        <div class="contrib-campos">
          <label class="field">
            <span class="field__label">Disciplina (código)</span>
            <input type="text" name="disciplina_codigo" class="input" placeholder="Ex.: EXA806" value="${esc(form.disciplina_codigo)}" maxlength="16" />
          </label>
          <label class="field">
            <span class="field__label">Período letivo</span>
            <input type="text" name="periodo_letivo" class="input" placeholder="Ex.: 2025.2" value="${esc(form.periodo_letivo)}" maxlength="6" />
          </label>
          <label class="field">
            <span class="field__label">Unidade</span>
            <select name="unidade" class="select">
              <option value="">Selecionar…</option>
              ${UNIDADES_MATERIAIS.map(
                (u) => `<option value="${esc(u.id)}" ${form.unidade === u.id ? 'selected' : ''}>${esc(u.nome)}</option>`
              ).join('')}
            </select>
          </label>
          <label class="field">
            <span class="field__label">Categoria</span>
            <select name="categoria" class="select">
              <option value="">Selecionar…</option>
              ${CATEGORIAS_MATERIAIS.map(
                (c) => `<option value="${esc(c.id)}" ${form.categoria === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`
              ).join('')}
            </select>
          </label>
        </div>
        <p class="grad-modal__hint">
          Status resultante: <strong>${pronto ? 'Categorizado' : 'Sem categoria (preencha todos os 4 campos, ou escolha Livros)'}</strong>
        </p>
        <div class="modal__footer">
          <button type="button" class="btn btn--ghost" data-acao="fechar" ${salvando ? 'disabled' : ''}>Cancelar</button>
          <button type="submit" class="btn btn--primary" ${salvando ? 'disabled' : ''}>
            ${icone('check')} ${salvando ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    `;
  }

  dialog.addEventListener('input', (e) => {
    if (e.target.name && e.target.name in form) {
      form[e.target.name] = e.target.value;
    }
  });

  dialog.addEventListener('change', (e) => {
    if (e.target.name && e.target.name in form) {
      form[e.target.name] = e.target.value;
      render();
    }
  });

  dialog.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (salvando) return;

    if (form.periodo_letivo) {
      const per = validarPeriodoLetivo(form.periodo_letivo);
      if (!per.ok) {
        erro = per.motivo;
        render();
        return;
      }
    }

    salvando = true;
    erro = '';
    render();
    try {
      const atualizado = await categorizarMaterialBanco(item.id, form);
      toast('Categorização atualizada!', 'success');
      dialog.close();
      aoSalvar?.(atualizado);
    } catch (err) {
      salvando = false;
      erro = err.message || 'Não foi possível salvar.';
      render();
    }
  });

  dialog.addEventListener('click', (e) => {
    if ((e.target === dialog || e.target.closest('[data-acao="fechar"]')) && !salvando) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  render();
  dialog.showModal();
  return () => dialog.open && !salvando && dialog.close();
}
