import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import {
  CORES_SEMESTRE,
  COR_OUTRO_CURSO,
  calcularTotaisPorSemestre,
  corDoSemestre,
  corDoSemestreObj,
} from '../domain/semestres.js';

/**
 * Gera o HTML do quadro por semestres (regulares + férias) + caixa de Disciplinas Pendentes.
 * Também reutilizado na exportação em PDF.
 */
export function gerarMarkupColunas(store, { interativo = true } = {}) {
  const { alocacoes, personalizacoes, semestres } = store.obterEstado();
  const componentes = store.obterComponentesResolvidos();
  const ordemOriginal = new Map(componentes.map((c, idx) => [c.id, idx]));
  const totais = calcularTotaisPorSemestre(store.componentes, alocacoes, personalizacoes, semestres);

  const porSemestre = {};
  for (const s of semestres) porSemestre[s.id] = [];
  const pendentes = [];

  for (const c of componentes) {
    if (c.semestreAlocado == null || !(c.semestreAlocado in porSemestre)) pendentes.push(c);
    else porSemestre[c.semestreAlocado].push(c);
  }

  // Em cada coluna: disciplinas do próprio semestre primeiro; de outros semestres (e de outro curso) na parte de baixo
  for (const sem of semestres) {
    porSemestre[sem.id].sort((a, b) => {
      const aProprio = !a.externa && sem.numeroPadrao != null && a.semestre_padrao === sem.numeroPadrao ? 0 : 1;
      const bProprio = !b.externa && sem.numeroPadrao != null && b.semestre_padrao === sem.numeroPadrao ? 0 : 1;
      if (aProprio !== bProprio) return aProprio - bProprio;

      const aSem = a.semestre_padrao ?? 999;
      const bSem = b.semestre_padrao ?? 999;
      if (aProprio === 1 && aSem !== bSem) {
        return aSem - bSem;
      }

      const aEdit = a.editavel ? 1 : 0;
      const bEdit = b.editavel ? 1 : 0;
      if (aEdit !== bEdit) return aEdit - bEdit;

      const cmpCodigo = String(a.codigoExibicao ?? '').localeCompare(
        String(b.codigoExibicao ?? ''),
        'pt-BR',
        { numeric: true, sensitivity: 'base' }
      );
      if (cmpCodigo !== 0) return cmpCodigo;

      return (ordemOriginal.get(a.id) ?? 0) - (ordemOriginal.get(b.id) ?? 0);
    });
  }

  pendentes.sort((a, b) => {
    const aSem = a.semestre_padrao ?? 999;
    const bSem = b.semestre_padrao ?? 999;
    if (aSem !== bSem) return aSem - bSem;
    const aEdit = a.editavel ? 1 : 0;
    const bEdit = b.editavel ? 1 : 0;
    if (aEdit !== bEdit) return aEdit - bEdit;
    return (ordemOriginal.get(a.id) ?? 0) - (ordemOriginal.get(b.id) ?? 0);
  });

  const temExtras = componentes.some((c) => c.externa);

  const colunasHtml = [];
  for (const sem of semestres) {
    const cor = corDoSemestreObj(sem);
    const itens = porSemestre[sem.id] ?? [];
    const totalCh = totais.porSemestre[sem.id] ?? 0;
    const ehExtra = !sem.padrao;
    const ehFerias = sem.tipo === 'ferias';

    colunasHtml.push(`
      <section class="sem-col ${ehFerias ? 'sem-col--ferias' : ''}" data-drop-semestre="${esc(sem.id)}" style="--sem-cor:${cor.cor};--sem-texto:${cor.texto}">
        <header class="sem-col__topo">
          <div class="sem-col__id">
            <span class="sem-col__titulo">${esc(sem.rotulo)}</span>
            ${ehFerias ? `<span class="sem-col__subtag">Férias</span>` : ''}
          </div>
          ${
            interativo
              ? `<div class="sem-col__menu">
                  <button type="button" class="sem-col__btn" data-marcar-semestre="${esc(sem.id)}" data-status="concluida" title="Marcar todas de ${esc(sem.rotulo)} como concluídas">${icone('check')}</button>
                  <button type="button" class="sem-col__btn" data-marcar-semestre="${esc(sem.id)}" data-status="cursando" title="Marcar todas de ${esc(sem.rotulo)} como cursando">${icone('relogio')}</button>
                  ${
                    ehExtra
                      ? `<button type="button" class="sem-col__btn sem-col__btn--excluir" data-remover-semestre="${esc(sem.id)}" title="Excluir ${esc(sem.rotuloLongo)}">${icone('lixeira')}</button>`
                      : ''
                  }
                </div>`
              : ''
          }
        </header>

        <div class="sem-col__corpo">
          ${
            itens.length
              ? itens.map((c) => htmlCardColuna(c, { interativo })).join('')
              : `<div class="sem-col__vazio">Arraste disciplinas aqui</div>`
          }
        </div>

        <footer class="sem-col__total" title="Carga horária total de ${esc(sem.rotuloLongo)}">${totalCh}h</footer>
      </section>`);
  }

  const legendaHtml = `
    <div class="colunas-rodape-info">
      <section class="pendentes-box" data-drop-semestre="pendente">
        <header class="pendentes-box__topo">
          <div>
            <h3 class="pendentes-box__titulo">Disciplinas pendentes</h3>
            <p class="pendentes-box__sub">Arraste para cá disciplinas que você pretende pegar depois. Disciplinas alocadas que dependem delas ficarão marcadas com alerta de pré-requisito pendente.</p>
          </div>
          <span class="badge">${pendentes.length} · ${totais.pendentes}h</span>
        </header>
        <div class="pendentes-box__lista">
          ${
            pendentes.length
              ? pendentes.map((c) => htmlCardColuna(c, { interativo })).join('')
              : `<p class="pendentes-box__vazio">Nenhuma disciplina deixada como pendente.</p>`
          }
        </div>
      </section>

      <aside class="colunas-legenda">
        <div class="colunas-legenda__grupo">
          <p class="colunas-legenda__titulo">Cor do semestre (fluxograma)</p>
          <div class="colunas-legenda__itens">
            ${Object.entries(CORES_SEMESTRE)
              .map(
                ([num, info]) =>
                  `<span class="colunas-legenda__item"><i style="background:${info.cor}"></i>${num}º sem.</span>`
              )
              .join('')}
            ${
              temExtras
                ? `<span class="colunas-legenda__item"><i style="background:${COR_OUTRO_CURSO.cor}"></i>Outro curso</span>`
                : ''
            }
          </div>
        </div>
        <div class="colunas-legenda__grupo">
          <p class="colunas-legenda__titulo">Situação</p>
          <div class="colunas-legenda__itens">
            <span class="colunas-legenda__item"><i class="caixa-status is-concluida"></i>Concluída</span>
            <span class="colunas-legenda__item"><i class="caixa-status is-cursando"></i>Cursando</span>
            <span class="colunas-legenda__item"><i class="caixa-status is-disponivel"></i>Pode pegar</span>
            <span class="colunas-legenda__item"><i class="caixa-status is-bloqueada"></i>Não pode pegar</span>
          </div>
        </div>
      </aside>
    </div>`;

  return `
    <div class="colunas-board-wrap">
      <div class="colunas-board" style="--num-cols:${semestres.length}">
        ${colunasHtml.join('')}
      </div>
    </div>
    ${legendaHtml}`;
}

function htmlCardColuna(c, { interativo }) {
  const ehExterna = Boolean(c.externa);
  const corPadrao = ehExterna ? COR_OUTRO_CURSO : corDoSemestre(c.semestre_padrao);
  const tag = interativo ? 'article' : 'div';
  const dragAttr = interativo ? 'draggable="true" tabindex="0" role="button"' : '';
  const slotNaoEscolhido = !ehExterna && c.editavel && !c.personalizada;
  const codigosPrereqPendentes = (c.prerequisitosPendentes ?? []).map((p) => p.codigo).join(', ');

  const dica = [
    `${c.codigoExibicao} — ${c.nomeExibicao} (${c.cargaExibicao}h).`,
    ehExterna ? `Outro curso${c.cursoOrigem ? `: ${c.cursoOrigem}` : ''}.` : '',
    codigosPrereqPendentes ? `Pré-requisito pendente: ${codigosPrereqPendentes}.` : '',
    c.motivoBloqueio ? `Bloqueada: ${c.motivoBloqueio}` : '',
    'Clique para editar ou arraste para outro semestre.',
  ]
    .filter(Boolean)
    .join('\n');

  const rotuloSemBadge = ehExterna ? 'EXT' : c.semestre_padrao;
  const tituloSemBadge = ehExterna
    ? c.cursoOrigem
      ? `Outro curso: ${c.cursoOrigem}`
      : 'Disciplina de outro curso'
    : `${corPadrao.nome} no fluxograma`;

  const hintTexto = ehExterna
    ? c.cursoOrigem || 'Outro curso'
    : c.editavel && interativo
      ? c.personalizada
        ? 'Editável'
        : 'Clique para escolher'
      : '';

  return `
    <${tag} class="col-card is-${c.situacaoVisual} ${slotNaoEscolhido ? 'is-editavel-vazio' : ''} ${ehExterna ? 'col-card--externa' : ''} ${c.temPrerequisitoPendente ? 'col-card--alerta-prereq' : ''}"
            data-comp-id="${esc(c.id)}" ${dragAttr}
            title="${esc(dica)}">
      <span class="col-card__sem-badge ${ehExterna ? 'col-card__sem-badge--ext' : ''}" style="background:${corPadrao.cor};color:${corPadrao.texto}" title="${esc(tituloSemBadge)}">${esc(rotuloSemBadge)}</span>
      <span class="col-card__ch">${c.cargaExibicao}h</span>
      <strong class="col-card__codigo">${esc(c.codigoExibicao)}</strong>
      <span class="col-card__nome">${esc(c.nomeCurtoExibicao)}</span>
      ${
        codigosPrereqPendentes
          ? `<span class="col-card__alerta-prereq">Pré-requisito pendente: ${esc(codigosPrereqPendentes)}</span>`
          : ''
      }
      ${hintTexto ? `<span class="col-card__edit-hint">${esc(hintTexto)}</span>` : ''}
    </${tag}>`;
}

/** Renderiza a Visualização 2 (Colunas) com Drag & Drop e validação de pré-requisitos em tempo real. */
export function renderColunasView(
  container,
  store,
  { aoSelecionarCard, aoMover, aoMarcarSemestre, aoRemoverSemestre }
) {
  const scrollEsq = container.querySelector('.colunas-board-wrap')?.scrollLeft ?? 0;

  const raiz = document.createElement('div');
  raiz.className = 'colunas-raiz';
  raiz.innerHTML = gerarMarkupColunas(store, { interativo: true });
  container.replaceChildren(raiz);

  const boardWrap = raiz.querySelector('.colunas-board-wrap');
  if (boardWrap) boardWrap.scrollLeft = scrollEsq;

  let arrastandoId = null;

  const limparDropEstados = () => {
    raiz.querySelectorAll('[data-drop-semestre]').forEach((zona) => {
      zona.classList.remove('is-drop-valido', 'is-drop-invalido', 'is-drop-over');
    });
    raiz.querySelectorAll('.col-card.is-arrastando').forEach((c) => c.classList.remove('is-arrastando'));
  };

  raiz.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.col-card[data-comp-id]');
    if (!card) return;
    arrastandoId = card.dataset.compId;
    card.classList.add('is-arrastando');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', arrastandoId);

    raiz.querySelectorAll('[data-drop-semestre]').forEach((zona) => {
      const raw = zona.dataset.dropSemestre;
      const destino = raw === 'pendente' ? null : raw;
      const comp = store.obterComponente(arrastandoId);
      if (comp?.semestreAlocado === destino) return;
      const res = store.validarMover(arrastandoId, destino);
      zona.classList.add(res.ok ? 'is-drop-valido' : 'is-drop-invalido');
    });
  });

  raiz.addEventListener('dragend', () => {
    arrastandoId = null;
    limparDropEstados();
  });

  raiz.addEventListener('dragover', (e) => {
    if (!arrastandoId) return;
    const zona = e.target.closest('[data-drop-semestre]');
    if (!zona) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    raiz.querySelectorAll('.is-drop-over').forEach((z) => z !== zona && z.classList.remove('is-drop-over'));
    zona.classList.add('is-drop-over');
  });

  raiz.addEventListener('dragleave', (e) => {
    const zona = e.target.closest('[data-drop-semestre]');
    if (zona && !zona.contains(e.relatedTarget)) {
      zona.classList.remove('is-drop-over');
    }
  });

  raiz.addEventListener('drop', (e) => {
    const zona = e.target.closest('[data-drop-semestre]');
    if (!zona) return;
    e.preventDefault();
    const id = arrastandoId || e.dataTransfer.getData('text/plain');
    const raw = zona.dataset.dropSemestre;
    const destino = raw === 'pendente' ? null : raw;
    limparDropEstados();
    arrastandoId = null;
    if (id) aoMover(id, destino);
  });

  raiz.addEventListener('click', (e) => {
    const btnRemover = e.target.closest('[data-remover-semestre]');
    if (btnRemover) {
      aoRemoverSemestre?.(btnRemover.dataset.removerSemestre);
      return;
    }

    const btnSem = e.target.closest('[data-marcar-semestre]');
    if (btnSem) {
      aoMarcarSemestre(btnSem.dataset.marcarSemestre, btnSem.dataset.status);
      return;
    }

    const card = e.target.closest('.col-card[data-comp-id]');
    if (card) aoSelecionarCard(card.dataset.compId);
  });

  raiz.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('.col-card[data-comp-id]');
    if (card) {
      e.preventDefault();
      aoSelecionarCard(card.dataset.compId);
    }
  });
}
