import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { toast } from '../../../shared/toast.js';
import { STATUS_DISCIPLINA } from '../domain/semestres.js';

/**
 * Modal para adicionar uma disciplina cursada em outro curso
 * diretamente no Organizador da Graduação.
 */
export function abrirModalOutroCursoGrad({ store }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--sm modal--outro-curso-grad';
  dialog.setAttribute('aria-labelledby', 'grad-outro-curso-titulo');
  document.body.appendChild(dialog);

  const { semestres } = store.obterEstado();
  const form = {
    codigo: '',
    nome: '',
    cursoOrigem: '',
    cargaHoraria: 60,
    semestreId: semestres[0]?.id ?? 'pendente',
    status: 'pendente',
  };
  let mensagemErro = '';

  function lerCampos() {
    const cod = dialog.querySelector('#gext-codigo');
    if (cod) form.codigo = cod.value;
    const nome = dialog.querySelector('#gext-nome');
    if (nome) form.nome = nome.value;
    const curso = dialog.querySelector('#gext-curso');
    if (curso) form.cursoOrigem = curso.value;
    const ch = dialog.querySelector('#gext-ch');
    if (ch) form.cargaHoraria = ch.value;
    const sem = dialog.querySelector('#gext-semestre');
    if (sem) form.semestreId = sem.value;
  }

  function render() {
    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="grad-outro-curso-titulo">${icone('mais', 'icone-titulo')} Disciplina de outro curso</h2>
          <p class="modal__subtitle">Adicione matérias cursadas em outros cursos ao seu planejamento semestral.</p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
      </div>

      <form class="modal__body grad-modal__body" id="form-outro-curso-grad" novalidate>
        ${mensagemErro ? `<p class="grad-modal__erro" role="alert">${icone('alerta')} <span>${esc(mensagemErro)}</span></p>` : ''}

        <div class="grad-modal__opt-campos">
          <label class="field" for="gext-codigo">
            <span class="field__label">Código *</span>
            <input type="text" id="gext-codigo" class="input" placeholder="Ex.: ADM101" value="${esc(form.codigo)}" maxlength="14" required autocomplete="off" />
          </label>
          <label class="field" for="gext-ch">
            <span class="field__label">Carga horária (h)</span>
            <input type="number" id="gext-ch" class="input" min="15" max="360" step="15" value="${esc(form.cargaHoraria)}" />
          </label>
        </div>

        <label class="field" for="gext-nome">
          <span class="field__label">Nome da disciplina *</span>
          <input type="text" id="gext-nome" class="input" placeholder="Ex.: Gestão de Projetos" value="${esc(form.nome)}" maxlength="120" required autocomplete="off" />
        </label>

        <label class="field" for="gext-curso">
          <span class="field__label">Curso de origem (opcional)</span>
          <input type="text" id="gext-curso" class="input" placeholder="Ex.: Administração, Letras, Eng. Civil…" value="${esc(form.cursoOrigem)}" maxlength="80" autocomplete="off" />
        </label>

        <label class="field" for="gext-semestre">
          <span class="field__label">Semestre em que pegou ou vai pegar</span>
          <select id="gext-semestre" class="select">
            ${semestres
              .map(
                (s) =>
                  `<option value="${esc(s.id)}" ${form.semestreId === s.id ? 'selected' : ''}>${esc(s.rotuloLongo || s.rotulo)}</option>`
              )
              .join('')}
            <option value="pendente" ${form.semestreId === 'pendente' ? 'selected' : ''}>Disciplina pendente (pegar depois)</option>
          </select>
        </label>

        <div class="grad-modal__bloco">
          <span class="field__label">Situação atual</span>
          <div class="status-opcoes" role="group" aria-label="Situação da disciplina">
            ${STATUS_DISCIPLINA.map((s) => {
              const modCor = s.id === 'pendente' ? 'disponivel' : s.id;
              const rotulo = s.id === 'pendente' ? 'Pode pegar' : s.nome;
              return `
                <button type="button"
                        class="status-btn status-btn--${modCor} ${form.status === s.id ? 'is-ativo' : ''}"
                        data-status-ext="${s.id}"
                        aria-pressed="${form.status === s.id}">
                  <span class="status-btn__bolinha"></span>
                  <span>${esc(rotulo)}</span>
                </button>`;
            }).join('')}
          </div>
        </div>

        <p class="grad-ext-dica">
          <strong>Dica:</strong> se essa matéria for contar como optativa da ECOMP (Profissionalizante, Complementar ou Humanística), você também pode preenchê-la clicando diretamente na vaga de optativa correspondente.
        </p>
      </form>

      <div class="modal__footer">
        <button type="button" class="btn btn--ghost" data-acao="fechar">Cancelar</button>
        <button type="submit" form="form-outro-curso-grad" class="btn btn--primary">${icone('mais')} Adicionar disciplina</button>
      </div>`;
  }

  dialog.addEventListener('submit', (e) => {
    if (e.target.id !== 'form-outro-curso-grad') return;
    e.preventDefault();
    lerCampos();

    const res = store.adicionarDisciplinaExterna({
      codigo: form.codigo,
      nome: form.nome,
      cursoOrigem: form.cursoOrigem,
      cargaHoraria: Number(form.cargaHoraria) || 60,
      semestreId: form.semestreId === 'pendente' ? null : form.semestreId,
      status: form.status,
    });

    if (!res.ok) {
      mensagemErro = res.motivo;
      render();
      return;
    }

    toast(`${res.componente.codigoExibicao} (outro curso) adicionada ao planejamento`, 'success');
    dialog.close();
  });

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }

    const btnSt = e.target.closest('[data-status-ext]');
    if (btnSt) {
      lerCampos();
      form.status = btnSt.dataset.statusExt;
      render();
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  render();
  dialog.showModal();
  dialog.querySelector('#gext-codigo')?.focus();
  return () => dialog.open && dialog.close();
}
