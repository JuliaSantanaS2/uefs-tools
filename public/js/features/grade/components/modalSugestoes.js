import { esc, pluralizar } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { NOME_TIPO } from '../data/normalizer.js';
import { formatarDuracao } from '../domain/time.js';
import {
  FILTROS_SUGESTAO,
  calcularHorariosLivres,
  contarSugestoesPorFiltro,
  filtrarSugestoesPorTipo,
  sugerirDisciplinas,
} from '../domain/suggestions.js';
import {
  htmlCargaHorariaDisciplina,
  htmlCargaHorariaTurma,
  htmlHorarios,
  htmlProfessores,
  htmlTurnos,
} from './partials.js';

const JANELA_MINIMA = 60; // só exibe janelas livres de pelo menos 1h

/**
 * Modal de sugestões para horários vagos.
 * Respeita a sincronização opcional com a Graduação (ocultando concluídas, cursando e
 * categorias optativas completas; destacando em vermelho as que ainda têm pré-requisito pendente).
 */
export function abrirModalSugestoes({ dados, store, syncGraduacao = null, aoAdicionar }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--sugestoes';
  dialog.setAttribute('aria-labelledby', 'sugestoes-titulo');
  document.body.appendChild(dialog);

  let tipoSelecionado = 'todos';

  function render() {
    const selecionadas = store.obterSelecionadas();
    const todasSugestoes = sugerirDisciplinas(dados.disciplinas, selecionadas, { syncGraduacao });
    const contagens = contarSugestoesPorFiltro(todasSugestoes);
    const sugestoes = filtrarSugestoesPorTipo(todasSugestoes, tipoSelecionado);
    const livres = calcularHorariosLivres(selecionadas).filter((d) => d.dia !== 'DOM');
    const rolagem = dialog.querySelector('.modal__body')?.scrollTop ?? 0;

    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="sugestoes-titulo">${icone('horarios', 'icone-titulo')} Sugestões para horários vagos</h2>
          <p class="modal__subtitle">
            Turmas que cabem na sua grade <strong>sem nenhum conflito</strong>.
            ${syncGraduacao ? '<span class="badge badge--uefs">Sincronizado com a Graduação</span>' : ''}
          </p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
      </div>
      <div class="modal__body">
        <h3 class="sug__secao">Seus horários livres (Seg–Sáb, 07:30–23:00)</h3>
        <div class="livres">
          ${livres
            .map((d) => {
              const janelas = d.janelas.filter((j) => j.minutos >= JANELA_MINIMA);
              return `<div class="livres__dia">
                <span class="livres__nome">${d.nome}</span>
                <span class="livres__janelas">
                  ${
                    janelas.length
                      ? janelas.map((j) => `<span class="livres__janela">${j.inicio}–${j.fim} <small>${formatarDuracao(j.minutos)}</small></span>`).join('')
                      : '<span class="livres__cheio">Sem janelas livres</span>'
                  }
                </span>
              </div>`;
            })
            .join('')}
        </div>

        <h3 class="sug__secao">Filtrar sugestões por tipo</h3>
        <div class="sug-filtros" role="group" aria-label="Filtrar sugestões por tipo de disciplina">
          ${FILTROS_SUGESTAO.map((f) => {
            const qtd = contagens[f.id] ?? 0;
            const ativo = f.id === tipoSelecionado;
            return `<button type="button" class="sug-chip ${ativo ? 'is-ativo' : ''}"
                            data-filtro-sugestao="${esc(f.id)}"
                            aria-pressed="${ativo}"
                            ${qtd === 0 && !ativo ? 'disabled' : ''}>
                      <span>${esc(f.nome)}</span>
                      <span class="sug-chip__qtd">${qtd}</span>
                    </button>`;
          }).join('')}
        </div>

        <h3 class="sug__secao">${pluralizar(sugestoes.length, 'disciplina se encaixa', 'disciplinas se encaixam')}</h3>
        ${
          sugestoes.length
            ? `<div class="sug__lista">${sugestoes.map(cardSugestao).join('')}</div>`
            : `<div class="estado-vazio">${icone('calendario')}<strong>Nenhuma turma cabe neste filtro</strong><span>Tente escolher outro tipo de disciplina ou liberar horários na grade.</span></div>`
        }
      </div>`;

    const corpo = dialog.querySelector('.modal__body');
    if (corpo) corpo.scrollTop = rolagem;
  }

  const cancelarAssinatura = store.assinar(render);

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }

    const chip = e.target.closest('[data-filtro-sugestao]');
    if (chip) {
      tipoSelecionado = chip.dataset.filtroSugestao;
      render();
      return;
    }

    const botao = e.target.closest('[data-acao="adicionar"]');
    if (botao) aoAdicionar(botao.dataset.turma);
  });

  dialog.addEventListener('close', () => {
    cancelarAssinatura();
    dialog.remove();
  });

  render();
  dialog.showModal();
  return () => dialog.open && dialog.close();
}

function cardSugestao({ disciplina, turmas, gradInfo }) {
  const faltaPrereq = Boolean(gradInfo?.faltaPrerequisito);
  return `
    <article class="sug ${faltaPrereq ? 'sug--falta-prereq' : ''}" style="--h:${disciplina.matiz}">
      <header class="sug__cabecalho">
        <span class="disc__codigo">${esc(disciplina.codigo)}</span>
        <span class="badge badge--violet">${esc(disciplina.categoria)}</span>
        ${htmlCargaHorariaDisciplina(disciplina)}
        <span class="badge">${esc(NOME_TIPO[disciplina.tipo])}</span>
        ${
          faltaPrereq
            ? `<span class="badge badge--danger" title="${esc(gradInfo.motivoPrerequisito)}">${icone('cadeado')} Falta pré-requisito</span>`
            : ''
        }
      </header>
      <h4 class="sug__nome">${esc(disciplina.nome)}</h4>
      ${faltaPrereq && gradInfo.motivoPrerequisito ? `<p class="disc__prereq-aviso">${esc(gradInfo.motivoPrerequisito)}</p>` : ''}
      <div class="sug__turmas">
        ${turmas
          .map(
            (t) => `
          <div class="sug__turma">
            <div class="turma__topo">
              <span class="turma__numero">${esc(t.numero)}</span>
              <span class="turma__turnos">${htmlTurnos(t.turnos)}${htmlCargaHorariaTurma(t)}</span>
              <button type="button" class="btn btn--sm btn--primary" data-acao="adicionar" data-turma="${esc(t.id)}">${icone('mais')} Adicionar</button>
            </div>
            ${htmlHorarios(t, { compacto: true })}
            ${htmlProfessores(t)}
          </div>`
          )
          .join('')}
      </div>
    </article>`;
}
