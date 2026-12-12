import { esc, pluralizar } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { NOME_TIPO } from '../data/normalizer.js';
import { DIAS, TURNOS, formatarDuracao } from '../domain/time.js';
import {
  FILTROS_SUGESTAO,
  calcularHorariosLivres,
  contarSugestoesPorFiltro,
  criarFiltrosSugestaoPadrao,
  filtrarSugestoesPorHorarioECh,
  filtrarSugestoesPorTipo,
  haFiltrosSugestaoAtivos,
  opcoesCargaHorariaSugestao,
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
const DIAS_FILTRO = DIAS.filter((d) => d.sigla !== 'DOM');

/**
 * Modal de sugestões para horários vagos.
 * Permite filtrar por carga horária, dia da semana, período (manhã, tarde, noite)
 * e tipo de disciplina, respeitando a sincronização opcional com a Graduação.
 */
export function abrirModalSugestoes({ dados, store, syncGraduacao = null, aoAdicionar }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--sugestoes';
  dialog.setAttribute('aria-labelledby', 'sugestoes-titulo');
  document.body.appendChild(dialog);

  const filtros = criarFiltrosSugestaoPadrao();
  let mostrarLivres = false;

  function render() {
    const selecionadas = store.obterSelecionadas();
    const todasSugestoes = sugerirDisciplinas(dados.disciplinas, selecionadas, { syncGraduacao });
    const cargasDisponiveis = opcoesCargaHorariaSugestao(todasSugestoes);
    const aposHorarioECh = filtrarSugestoesPorHorarioECh(todasSugestoes, filtros);
    const contagens = contarSugestoesPorFiltro(aposHorarioECh);
    const sugestoes = filtrarSugestoesPorTipo(aposHorarioECh, filtros.tipo);
    const livres = mostrarLivres
      ? calcularHorariosLivres(selecionadas).filter((d) => d.dia !== 'DOM')
      : [];
    const temFiltroAtivo = haFiltrosSugestaoAtivos(filtros);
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
        <section class="livres-acordeao ${mostrarLivres ? 'is-aberto' : ''}">
          <button
            type="button"
            class="livres-acordeao__btn"
            data-acao="toggle-livres"
            aria-expanded="${mostrarLivres}"
            aria-controls="sug-livres-painel"
          >
            <span class="livres-acordeao__esq">
              ${icone('relogio')}
              <span class="livres-acordeao__titulo">${mostrarLivres ? 'Ocultar meus horários livres' : 'Ver meus horários livres'}</span>
              <span class="livres-acordeao__meta">Seg–Sáb, 07:30–23:00</span>
            </span>
            ${icone('chevron', 'livres-acordeao__chevron')}
          </button>
          ${
            mostrarLivres
              ? `<div class="livres" id="sug-livres-painel">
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
                </div>`
              : ''
          }
        </section>

        <div class="sug__secao-topo">
          <h3 class="sug__secao">Filtrar sugestões</h3>
          ${
            temFiltroAtivo
              ? `<button type="button" class="btn btn--sm btn--ghost" data-acao="limpar-filtros-sug">${icone('x')} Limpar filtros</button>`
              : ''
          }
        </div>

        <div class="sug-filtros-extra">
          <label class="field" for="sug-filtro-ch">
            <span class="field__label">Carga horária</span>
            <select id="sug-filtro-ch" class="select">
              <option value="">Todas</option>
              ${cargasDisponiveis
                .map(
                  (ch) =>
                    `<option value="${ch}" ${filtros.cargaHoraria === String(ch) ? 'selected' : ''}>${ch}h</option>`
                )
                .join('')}
            </select>
          </label>

          <label class="field" for="sug-filtro-dia">
            <span class="field__label">Dia da semana</span>
            <select id="sug-filtro-dia" class="select">
              <option value="">Qualquer dia</option>
              ${DIAS_FILTRO.map(
                (d) =>
                  `<option value="${d.sigla}" ${filtros.dia === d.sigla ? 'selected' : ''}>${esc(d.nome)}</option>`
              ).join('')}
            </select>
          </label>

          <div class="field sug-periodo">
            <span class="field__label">Período</span>
            <div class="sug-periodo__opcoes" role="group" aria-label="Filtrar por período do dia">
              <button type="button" class="sug-periodo__btn ${!filtros.turno ? 'is-ativo' : ''}" data-filtro-turno="" aria-pressed="${!filtros.turno}">Todos</button>
              ${TURNOS.map(
                (t) =>
                  `<button type="button" class="sug-periodo__btn ${filtros.turno === t.id ? 'is-ativo' : ''}" data-filtro-turno="${t.id}" aria-pressed="${filtros.turno === t.id}">${esc(t.nome)}</button>`
              ).join('')}
            </div>
          </div>
        </div>

        <div class="sug-filtros" role="group" aria-label="Filtrar sugestões por tipo de disciplina">
          ${FILTROS_SUGESTAO.map((f) => {
            const qtd = contagens[f.id] ?? 0;
            const ativo = f.id === filtros.tipo;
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
            : `<div class="estado-vazio">${icone('calendario')}<strong>Nenhuma turma encontrada neste filtro</strong><span>Tente escolher outra carga horária, dia, período ou tipo de disciplina.</span></div>`
        }
      </div>`;

    dialog.querySelector('#sug-filtro-ch')?.addEventListener('change', (e) => {
      filtros.cargaHoraria = e.target.value;
      render();
    });
    dialog.querySelector('#sug-filtro-dia')?.addEventListener('change', (e) => {
      filtros.dia = e.target.value;
      render();
    });

    const corpo = dialog.querySelector('.modal__body');
    if (corpo) corpo.scrollTop = rolagem;
  }

  const cancelarAssinatura = store.assinar(render);

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }

    if (e.target.closest('[data-acao="toggle-livres"]')) {
      mostrarLivres = !mostrarLivres;
      render();
      return;
    }

    if (e.target.closest('[data-acao="limpar-filtros-sug"]')) {
      Object.assign(filtros, criarFiltrosSugestaoPadrao());
      render();
      return;
    }

    const btnTurno = e.target.closest('[data-filtro-turno]');
    if (btnTurno) {
      filtros.turno = btnTurno.dataset.filtroTurno;
      render();
      return;
    }

    const chip = e.target.closest('[data-filtro-sugestao]');
    if (chip) {
      filtros.tipo = chip.dataset.filtroSugestao;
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
