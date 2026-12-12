import { esc, pluralizar } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { NOME_TIPO } from '../data/normalizer.js';
import { formatarDuracao, paraHHMM } from '../domain/time.js';
import {
  DIAS_DISPONIBILIDADE,
  DURACAO_MINIMA_JANELA,
  FILTROS_SUGESTAO,
  PERIODOS_DISPONIBILIDADE,
  calcularDisponibilidadeEfetiva,
  contarSugestoesPorFiltro,
  criarDisponibilidadePadrao,
  criarFiltrosSugestaoPadrao,
  detectarPeriodosAtivos,
  faixasParaPeriodos,
  filtrarSugestoesPorDisponibilidadeECh,
  filtrarSugestoesPorTipo,
  gerarPassosHorario,
  haDisponibilidadePersonalizada,
  haFiltrosSugestaoAtivos,
  opcoesCargaHorariaSugestao,
  resumirDisponibilidade,
  sugerirDisciplinas,
} from '../domain/suggestions.js';
import {
  htmlCargaHorariaDisciplina,
  htmlCargaHorariaTurma,
  htmlHorarios,
  htmlProfessores,
  htmlTurnos,
} from './partials.js';

/**
 * Modal de sugestões para horários vagos.
 * Permite editar diretamente os dias e intervalos livres (vários de uma vez),
 * além de filtrar por carga horária e tipo de disciplina, respeitando a
 * sincronização opcional com a Graduação.
 */
export function abrirModalSugestoes({ dados, store, syncGraduacao = null, aoAdicionar }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--sugestoes';
  dialog.setAttribute('aria-labelledby', 'sugestoes-titulo');
  document.body.appendChild(dialog);

  const filtros = criarFiltrosSugestaoPadrao();
  let mostrarLivres = true;
  let dispEfetivaAtual = [];

  function intervalosIguaisAosReais(faixas, reais) {
    if (faixas.length !== reais.length) return false;
    return faixas.every(
      (f, i) => f.inicioMin === reais[i].inicioMin && f.fimMin === reais[i].fimMin
    );
  }

  function render() {
    const selecionadas = store.obterSelecionadas();
    const catalogo = store.obterTodasDisciplinas ? store.obterTodasDisciplinas() : dados.disciplinas;
    const todasSugestoes = sugerirDisciplinas(catalogo, selecionadas, { syncGraduacao });
    const cargasDisponiveis = opcoesCargaHorariaSugestao(todasSugestoes);
    const dispEfetiva = calcularDisponibilidadeEfetiva(selecionadas, filtros.disponibilidade);
    dispEfetivaAtual = dispEfetiva;

    const dispPersonalizada = haDisponibilidadePersonalizada(filtros.disponibilidade);
    const resumoDisp = resumirDisponibilidade(dispEfetiva, filtros.disponibilidade);
    const periodosAtivos = detectarPeriodosAtivos(dispEfetiva);

    const aposDispECh = filtrarSugestoesPorDisponibilidadeECh(
      todasSugestoes,
      filtros,
      dispEfetiva
    );
    const contagens = contarSugestoesPorFiltro(aposDispECh);
    const sugestoes = filtrarSugestoesPorTipo(aposDispECh, filtros.tipo);
    const temFiltroAtivo = haFiltrosSugestaoAtivos(filtros);
    const rolagem = dialog.querySelector('.modal__body')?.scrollTop ?? 0;

    const segSexAtivo =
      dispEfetiva.every((d) => (d.dia === 'SAB' ? !d.ativo : d.ativo));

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
        <section class="livres-acordeao ${mostrarLivres ? 'is-aberto' : ''} ${dispPersonalizada ? 'tem-filtro' : ''}">
          <button
            type="button"
            class="livres-acordeao__btn"
            data-acao="toggle-livres"
            aria-expanded="${mostrarLivres}"
            aria-controls="sug-livres-painel"
          >
            <span class="livres-acordeao__esq">
              ${icone('relogio')}
              <span class="livres-acordeao__titulo">Dias e horários livres</span>
              <span class="livres-acordeao__meta">${esc(resumoDisp)}</span>
              ${dispPersonalizada ? '<span class="badge badge--uefs">Filtro ativo</span>' : ''}
            </span>
            <span class="livres-acordeao__dir">
              <span class="livres-acordeao__acao">${mostrarLivres ? 'Ocultar' : 'Editar'}</span>
              ${icone('chevron', 'livres-acordeao__chevron')}
            </span>
          </button>
          ${
            mostrarLivres
              ? `<div class="livres-painel" id="sug-livres-painel">
                  <div class="livres-atalhos">
                    <div class="livres-atalhos__grupo" role="group" aria-label="Atalhos de período para todos os dias ativos">
                      <span class="livres-atalhos__label">Períodos:</span>
                      ${PERIODOS_DISPONIBILIDADE.map(
                        (p) => `
                        <button
                          type="button"
                          class="livres-atalho ${periodosAtivos.has(p.id) ? 'is-ativo' : ''}"
                          data-acao="toggle-periodo"
                          data-periodo="${p.id}"
                          aria-pressed="${periodosAtivos.has(p.id)}"
                        >${esc(p.nome)}</button>`
                      ).join('')}
                    </div>
                    <div class="livres-atalhos__acoes">
                      <button
                        type="button"
                        class="livres-atalho ${segSexAtivo ? 'is-ativo' : ''}"
                        data-acao="atalho-seg-sex"
                        aria-pressed="${segSexAtivo}"
                        title="Ativar apenas Segunda a Sexta"
                      >Seg–Sex</button>
                      ${
                        dispPersonalizada
                          ? `<button type="button" class="livres-atalho livres-atalho--reset" data-acao="restaurar-disponibilidade">${icone('atualizar')} Restaurar</button>`
                          : ''
                      }
                    </div>
                  </div>
                  <p class="livres-dica">Desmarque dias ou ajuste os intervalos abaixo para filtrar várias restrições de uma vez.</p>
                  <div class="livres">
                    ${dispEfetiva.map((d) => linhaDiaDisponibilidade(d, filtros.disponibilidade[d.dia])).join('')}
                  </div>
                </div>`
              : ''
          }
        </section>

        <div class="sug__secao-topo">
          <h3 class="sug__secao">Filtrar sugestões</h3>
          <div class="sug__secao-acoes">
            <label class="sug-ch" for="sug-filtro-ch">
              <span class="sug-ch__label">Carga horária</span>
              <select id="sug-filtro-ch" class="select select--sm">
                <option value="">Todas</option>
                ${cargasDisponiveis
                  .map(
                    (ch) =>
                      `<option value="${ch}" ${filtros.cargaHoraria === String(ch) ? 'selected' : ''}>${ch}h</option>`
                  )
                  .join('')}
              </select>
            </label>
            ${
              temFiltroAtivo
                ? `<button type="button" class="btn btn--sm btn--ghost" data-acao="limpar-filtros-sug">${icone('x')} Limpar filtros</button>`
                : ''
            }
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
            : `<div class="estado-vazio">${icone('calendario')}<strong>Nenhuma turma encontrada neste filtro</strong><span>Tente ampliar os dias e horários livres, trocar a carga horária ou o tipo de disciplina.</span></div>`
        }
      </div>`;

    const corpo = dialog.querySelector('.modal__body');
    if (corpo) corpo.scrollTop = rolagem;
  }

  const cancelarAssinatura = store.assinar(render);

  dialog.addEventListener('change', (e) => {
    const target = e.target;

    if (target.id === 'sug-filtro-ch') {
      filtros.cargaHoraria = target.value;
      render();
      return;
    }

    if (target.matches('[data-disp-dia]')) {
      const diaSigla = target.dataset.dispDia;
      const pref = filtros.disponibilidade[diaSigla];
      if (!pref) return;
      pref.ativo = target.checked;
      if (pref.ativo) {
        const info = dispEfetivaAtual.find((d) => d.dia === diaSigla);
        if (pref.faixas && info && !info.efetivas.length) {
          pref.faixas = null;
        }
      }
      render();
      return;
    }

    if (target.matches('[data-disp-hora]')) {
      const campo = target.dataset.dispHora;
      const diaSigla = target.dataset.dia;
      const idx = Number(target.dataset.idx);
      const novoMin = Number(target.value);
      const diaInfo = dispEfetivaAtual.find((d) => d.dia === diaSigla);
      if (!diaInfo || !diaInfo.efetivas[idx]) return;

      const atual = diaInfo.efetivas[idx];
      const novas = diaInfo.efetivas.map((w) => ({
        inicioMin: w.inicioMin,
        fimMin: w.fimMin,
      }));
      const alvo = novas[idx];

      if (campo === 'inicio') {
        alvo.inicioMin = novoMin;
        if (alvo.fimMin - alvo.inicioMin < DURACAO_MINIMA_JANELA) {
          alvo.fimMin = Math.max(alvo.inicioMin + DURACAO_MINIMA_JANELA, atual.baseFimMin);
          if (alvo.fimMin > atual.baseFimMin) alvo.fimMin = atual.baseFimMin;
        }
      } else {
        alvo.fimMin = novoMin;
        if (alvo.fimMin - alvo.inicioMin < DURACAO_MINIMA_JANELA) {
          alvo.inicioMin = Math.min(alvo.fimMin - DURACAO_MINIMA_JANELA, atual.baseInicioMin);
          if (alvo.inicioMin < atual.baseInicioMin) alvo.inicioMin = atual.baseInicioMin;
        }
      }

      filtros.disponibilidade[diaSigla].faixas = intervalosIguaisAosReais(novas, diaInfo.reais)
        ? null
        : novas;
      render();
    }
  });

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

    const btnPeriodo = e.target.closest('[data-acao="toggle-periodo"]');
    if (btnPeriodo) {
      const id = btnPeriodo.dataset.periodo;
      const ativos = detectarPeriodosAtivos(dispEfetivaAtual);
      if (ativos.has(id)) {
        ativos.delete(id);
      } else {
        ativos.add(id);
      }
      const algumDiaAtivo = DIAS_DISPONIBILIDADE.some((d) => filtros.disponibilidade[d.sigla].ativo);
      if (!algumDiaAtivo) {
        for (const d of DIAS_DISPONIBILIDADE) filtros.disponibilidade[d.sigla].ativo = true;
      }
      const faixas = faixasParaPeriodos(ativos);
      for (const d of DIAS_DISPONIBILIDADE) {
        if (filtros.disponibilidade[d.sigla].ativo) {
          filtros.disponibilidade[d.sigla].faixas = faixas
            ? faixas.map((f) => ({ ...f }))
            : null;
        }
      }
      render();
      return;
    }

    if (e.target.closest('[data-acao="atalho-seg-sex"]')) {
      const sabAtivo = filtros.disponibilidade.SAB.ativo;
      const todosUteisAtivos = DIAS_DISPONIBILIDADE.every((d) =>
        d.sigla === 'SAB' ? true : filtros.disponibilidade[d.sigla].ativo
      );
      if (!sabAtivo && todosUteisAtivos) {
        filtros.disponibilidade.SAB.ativo = true;
      } else {
        for (const d of DIAS_DISPONIBILIDADE) {
          filtros.disponibilidade[d.sigla].ativo = d.sigla !== 'SAB';
        }
      }
      render();
      return;
    }

    if (e.target.closest('[data-acao="restaurar-disponibilidade"]')) {
      filtros.disponibilidade = criarDisponibilidadePadrao();
      render();
      return;
    }

    const btnRestaurarDia = e.target.closest('[data-acao="restaurar-dia"]');
    if (btnRestaurarDia) {
      const diaSigla = btnRestaurarDia.dataset.dia;
      if (filtros.disponibilidade[diaSigla]) {
        filtros.disponibilidade[diaSigla] = { ativo: true, faixas: null };
        render();
      }
      return;
    }

    const btnRemoverJanela = e.target.closest('[data-acao="remover-janela"]');
    if (btnRemoverJanela) {
      const diaSigla = btnRemoverJanela.dataset.dia;
      const idx = Number(btnRemoverJanela.dataset.idx);
      const diaInfo = dispEfetivaAtual.find((d) => d.dia === diaSigla);
      if (!diaInfo) return;
      const restantes = diaInfo.efetivas
        .filter((_, i) => i !== idx)
        .map((w) => ({ inicioMin: w.inicioMin, fimMin: w.fimMin }));
      if (!restantes.length) {
        filtros.disponibilidade[diaSigla] = { ativo: false, faixas: null };
      } else {
        filtros.disponibilidade[diaSigla].faixas = restantes;
      }
      render();
      return;
    }

    if (e.target.closest('[data-acao="limpar-filtros-sug"]')) {
      Object.assign(filtros, criarFiltrosSugestaoPadrao());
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

function linhaDiaDisponibilidade(dia, pref) {
  const temReais = dia.reais.length > 0;
  const temRestricaoFaixa = dia.ativo && pref?.faixas !== null;

  let conteudoJanelas;
  if (!temReais) {
    conteudoJanelas = '<span class="livres__cheio">Sem janelas livres</span>';
  } else if (!dia.ativo) {
    conteudoJanelas = '<span class="livres__desativado">Dia desativado</span>';
  } else if (!dia.efetivas.length) {
    conteudoJanelas = `
      <span class="livres__desativado">Fora do período escolhido</span>
      <button type="button" class="livres__restaurar-dia" data-acao="restaurar-dia" data-dia="${dia.dia}">Restaurar</button>`;
  } else {
    const podeRemoverJanela = dia.efetivas.length > 1;
    conteudoJanelas = `
      ${dia.efetivas
        .map((j, idx) => {
          const opcoesIni = gerarPassosHorario(
            j.baseInicioMin,
            j.baseFimMin - DURACAO_MINIMA_JANELA
          );
          const opcoesFim = gerarPassosHorario(
            j.baseInicioMin + DURACAO_MINIMA_JANELA,
            j.baseFimMin
          );
          return `
            <span class="livres__janela livres__janela--edit">
              <select class="livres__select" data-disp-hora="inicio" data-dia="${dia.dia}" data-idx="${idx}" aria-label="Horário inicial de ${esc(dia.nome)}">
                ${opcoesIni
                  .map(
                    (m) =>
                      `<option value="${m}" ${m === j.inicioMin ? 'selected' : ''}>${paraHHMM(m)}</option>`
                  )
                  .join('')}
              </select>
              <span class="livres__sep" aria-hidden="true">–</span>
              <select class="livres__select" data-disp-hora="fim" data-dia="${dia.dia}" data-idx="${idx}" aria-label="Horário final de ${esc(dia.nome)}">
                ${opcoesFim
                  .map(
                    (m) =>
                      `<option value="${m}" ${m === j.fimMin ? 'selected' : ''}>${paraHHMM(m)}</option>`
                  )
                  .join('')}
              </select>
              <small>${formatarDuracao(j.minutos)}</small>
              ${
                podeRemoverJanela
                  ? `<button type="button" class="livres__janela-rm" data-acao="remover-janela" data-dia="${dia.dia}" data-idx="${idx}" title="Ignorar esta janela" aria-label="Ignorar janela ${j.inicio}–${j.fim} em ${esc(dia.nome)}">${icone('x')}</button>`
                  : ''
              }
            </span>`;
        })
        .join('')}
      ${
        temRestricaoFaixa
          ? `<button type="button" class="livres__restaurar-dia" data-acao="restaurar-dia" data-dia="${dia.dia}" title="Restaurar horários livres de ${esc(dia.nome)}">Restaurar</button>`
          : ''
      }`;
  }

  return `
    <div class="livres__dia ${!dia.ativo || !temReais ? 'is-inativo' : ''}">
      <label class="livres__check">
        <input
          type="checkbox"
          data-disp-dia="${dia.dia}"
          ${dia.ativo && temReais ? 'checked' : ''}
          ${!temReais ? 'disabled' : ''}
        >
        <span class="livres__nome">${esc(dia.nome)}</span>
      </label>
      <span class="livres__janelas">${conteudoJanelas}</span>
    </div>`;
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
