import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { NOME_TIPO } from '../data/normalizer.js';
import { htmlCargaHorariaTurma, htmlHorarios, htmlProfessores, htmlTurnos } from './partials.js';

/**
 * Modal compacto de detalhes de uma disciplina ao tocar em um bloco da grade no mobile.
 */
export function abrirModalDetalheEvento({ turma, choques, aoFocar, aoRemover, aoEditar = null }) {
  const d = turma.disciplina;
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--sm modal--detalhe-evento';
  dialog.setAttribute('aria-labelledby', 'detalhe-ev-titulo');
  document.body.appendChild(dialog);

  const listaChoques = choques ? [...choques] : [];

  dialog.innerHTML = `
    <div class="modal__header">
      <div>
        <div class="detalhe-ev__badges">
          <span class="disc__codigo" style="--h:${d.matiz}">${esc(d.codigo)} · ${esc(turma.numero)}</span>
          <span class="badge ${d.externa ? 'badge--gold' : 'badge--violet'}">${esc(d.categoria)}</span>
          ${htmlCargaHorariaTurma(turma)}
        </div>
        <h2 class="modal__title" id="detalhe-ev-titulo">${esc(d.nome)}</h2>
        <p class="modal__subtitle">${esc(d.externa && d.cursoOrigem ? `${d.cursoOrigem} · ${NOME_TIPO[d.tipo]}` : NOME_TIPO[d.tipo])}</p>
      </div>
      <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
    </div>
    <div class="modal__body detalhe-ev__body">
      <div class="turma__turnos">${htmlTurnos(turma.turnos)}</div>
      ${htmlHorarios(turma)}
      ${htmlProfessores(turma)}
      ${
        listaChoques.length
          ? `<p class="turma__aviso">${icone('alerta')}<span>Conflito de horário com <strong>${esc(listaChoques.join(', '))}</strong></span></p>`
          : ''
      }
    </div>
    <div class="modal__footer detalhe-ev__acoes">
      <button type="button" class="btn btn--danger" data-acao="remover">${icone('lixeira')} Remover</button>
      ${aoEditar ? `<button type="button" class="btn" data-acao="editar">Editar</button>` : ''}
      <button type="button" class="btn btn--primary" data-acao="focar">${icone('livro')} Ver na lista</button>
    </div>`;

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (acao === 'remover') {
      dialog.close();
      aoRemover(d.codigo);
    } else if (acao === 'editar' && aoEditar) {
      dialog.close();
      aoEditar(d.codigo);
    } else if (acao === 'focar') {
      dialog.close();
      aoFocar(d.codigo);
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  return () => dialog.open && dialog.close();
}
