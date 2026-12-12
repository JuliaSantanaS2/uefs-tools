import { esc } from '../../../shared/dom.js';
import { CORES_SEMESTRE, corDoSemestre } from '../domain/semestres.js';

export const ARVORE_W = 1520;
export const ARVORE_H = 950;
const CARD_W = 118;
const CARD_H = 58;

/**
 * Rotas ortogonais explícitas para as conexões da Árvore de Dependências,
 * mantendo fidelidade visual ao diagrama da Resolução 073/2023 sem cruzar textos.
 */
function calcularCaminhoSeta(origem, destino) {
  const ox = origem.arvore.x;
  const oy = origem.arvore.y;
  const dx = destino.arvore.x;
  const dy = destino.arvore.y;

  const ocx = ox + CARD_W / 2;
  const ob = oy + CARD_H;
  const dcx = dx + CARD_W / 2;
  const dt = dy;

  const par = `${origem.id}->${destino.id}`;

  // Seta vermelha longa: EXA705 -> EXA813 (contorna pela esquerda e por baixo)
  if (par === 'EXA705->EXA813') {
    const midY = ob + 12;
    const targetX = dx + 26;
    return {
      cor: 'vermelha',
      d: `M ${ocx} ${ob} V ${midY} H 10 V 934 H ${dx - 12} V ${dt - 14} H ${targetX} V ${dt}`,
    };
  }

  // Seta longa: TEC497 -> TEC218 (pelo corredor central x=536)
  if (par === 'TEC497->TEC218') {
    const busY = ob + 16;
    const targetX = dx + CARD_W - 22;
    return {
      cor: 'padrao',
      d: `M ${ocx} ${ob} V ${busY} H 536 V ${dt - 18} H ${targetX} V ${dt}`,
    };
  }

  // Setas longas: TEC401 -> TEC430 e TEC513 (pelo corredor x=546 e contornando por baixo de TEC501)
  if (par === 'TEC401->TEC430' || par === 'TEC401->TEC513') {
    const busY = ob + 18;
    const branchY = 838;
    const targetX = dcx + 18;
    return {
      cor: 'padrao',
      d: `M ${ocx} ${ob} V ${busY} H 546 V 922 H 416 V ${branchY} H ${targetX} V ${dt}`,
    };
  }

  // Setas vermelhas de TEC498 -> TEC402 e TEC499
  if (par === 'TEC498->TEC402' || par === 'TEC498->TEC499') {
    const busY = ob + 12;
    const targetX = par === 'TEC498->TEC402' ? dcx + 18 : dcx + 14;
    return {
      cor: 'vermelha',
      d: `M ${ocx + 8} ${ob} V ${busY} H ${targetX} V ${dt}`,
    };
  }

  // Setas pretas de TEC401 -> TEC402 e TEC499
  if (par === 'TEC401->TEC402' || par === 'TEC401->TEC499') {
    const busY = ob + 22;
    const targetX = par === 'TEC401->TEC402' ? dcx - 10 : dcx - 14;
    return {
      cor: 'padrao',
      d: `M ${ocx - 6} ${ob} V ${busY} H ${targetX} V ${dt}`,
    };
  }

  // Setas vermelhas de TEC412 -> TEC430 e TEC513
  if (par === 'TEC412->TEC430' || par === 'TEC412->TEC513') {
    const busY = ob + 14;
    const targetX = dcx - 14;
    return {
      cor: 'vermelha',
      d: `M ${ocx} ${ob} V ${busY} H ${targetX} V ${dt}`,
    };
  }

  // EXA863 (preta) e EXA805 (vermelha) -> TEC408, EXA809, EXA810, EXA613, EXA544
  if (origem.id === 'EXA863' || origem.id === 'EXA805') {
    const ehVermelha = origem.id === 'EXA805';
    const busY = ehVermelha ? ob + 18 : ob + 28;
    const desloc = ehVermelha ? -10 : 10;
    const startX = ehVermelha ? ocx : ocx;
    const targetX = dcx + desloc;

    if (destino.id === 'TEC408') {
      const canalX = ehVermelha ? 656 : 676;
      return {
        cor: ehVermelha ? 'vermelha' : 'padrao',
        d: `M ${startX} ${ob} V ${busY} H ${canalX} V ${dt}`,
      };
    }

    if (destino.id === 'EXA544') {
      const corredorX = ehVermelha ? 1094 : 1108;
      const curvaY = ehVermelha ? dt - 18 : dt - 12;
      const entradaX = ehVermelha ? dx + 42 : dx + 68;
      return {
        cor: ehVermelha ? 'vermelha' : 'padrao',
        d: `M ${startX} ${ob} V ${busY} H ${corredorX} V ${curvaY} H ${entradaX} V ${dt}`,
      };
    }

    return {
      cor: ehVermelha ? 'vermelha' : 'padrao',
      d: `M ${startX} ${ob} V ${busY} H ${targetX} V ${dt}`,
    };
  }

  // EXA702 -> FIS310 (passa à direita de FIS110)
  if (par === 'EXA702->FIS310') {
    const targetX = dx + CARD_W - 18;
    return {
      cor: 'padrao',
      d: `M ${ocx} ${ob} V ${ob + 14} H 528 V ${dt - 16} H ${targetX} V ${dt}`,
    };
  }

  // EXA703 -> TEC217 (linha reta vertical descendo à esquerda)
  if (par === 'EXA703->TEC217') {
    const xLine = ox + 30;
    return {
      cor: 'padrao',
      d: `M ${xLine} ${ob} V ${dt}`,
    };
  }

  // EXA706 -> TEC217 e TEC218
  if (par === 'EXA706->TEC217' || par === 'EXA706->TEC218') {
    const busY = ob + 14;
    const targetX = par === 'EXA706->TEC217' ? dcx + 18 : dx + 26;
    return {
      cor: 'padrao',
      d: `M ${ocx} ${ob} V ${busY} H ${targetX} V ${dt}`,
    };
  }

  // EXA801 / EXA854 -> EXA806
  if (par === 'EXA801->EXA806' || par === 'EXA854->EXA806') {
    const targetX = par === 'EXA801->EXA806' ? dcx - 16 : dcx + 16;
    const busY = ob + 18;
    return {
      cor: 'padrao',
      d: `M ${ocx} ${ob} V ${busY} H ${targetX} V ${dt}`,
    };
  }

  // TEC503 -> TEC498 e EXA863
  if (par === 'TEC503->TEC498') {
    return { cor: 'padrao', d: `M ${ocx} ${ob} V ${dt}` };
  }
  if (par === 'TEC503->EXA863') {
    const busY = ob + 16;
    const targetX = dx + 26;
    return {
      cor: 'padrao',
      d: `M ${ocx} ${ob} V ${busY} H 872 V ${dt - 16} H ${targetX} V ${dt}`,
    };
  }

  // TEC497 -> TEC498
  if (par === 'TEC497->TEC498') {
    const busY = ob + 16;
    const targetX = dx + 24;
    return {
      cor: 'padrao',
      d: `M ${ocx} ${ob} V ${busY} H ${targetX} V ${dt}`,
    };
  }

  // EXA807 -> EXA813 (desce reto à direita)
  if (par === 'EXA807->EXA813') {
    return { cor: 'padrao', d: `M ${ocx} ${ob} V ${dt}` };
  }

  // Conexão ortogonal padrão de cima para baixo
  if (Math.abs(ocx - dcx) <= 4) {
    return { cor: 'padrao', d: `M ${dcx} ${ob} V ${dt}` };
  }
  const midY = ob + Math.max(12, Math.min(22, (dt - ob) / 2));
  return {
    cor: 'padrao',
    d: `M ${ocx} ${ob} V ${midY} H ${dcx} V ${dt}`,
  };
}

/**
 * Gera o HTML + SVG completo da Árvore de Dependências.
 * Reutilizado tanto na tela interativa quanto na exportação em PDF.
 */
export function gerarMarkupArvore(componentes, grafo, { interativo = true } = {}) {
  const daArvore = componentes.filter((c) => c.arvore);
  const porId = new Map(daArvore.map((c) => [c.id, c]));
  const prefixoId = interativo ? 'arv-' : 'print-arv-';

  // Monta todas as setas entre disciplinas
  const setas = [];
  for (const comp of daArvore) {
    for (const preId of comp.prerequisitos ?? []) {
      const origem = porId.get(preId);
      if (!origem) continue;
      const rota = calcularCaminhoSeta(origem, comp);
      setas.push({ de: origem.id, para: comp.id, ...rota });
    }
  }

  // Notas de requisito percentual (topo direito)
  const notasPercentuais = daArvore
    .filter((c) => c.requisito_ch && c.arvore?.notaY != null)
    .map((c) => {
      const x = c.arvore.x;
      const y = c.arvore.notaY;
      const notaH = c.id === 'TEC224' ? 76 : 96;
      const setaX = x + CARD_W / 2;
      return {
        id: c.id,
        x,
        y,
        w: CARD_W,
        h: notaH,
        seta: `M ${setaX} ${y + notaH} V ${c.arvore.y}`,
        texto: c.requisito_ch.descricao,
      };
    });

  const tag = interativo ? 'button' : 'div';
  const attrBtn = interativo ? 'type="button"' : '';

  return `
    <div class="arvore-canvas" style="width:${ARVORE_W}px;height:${ARVORE_H}px">
      <!-- Rótulos das seções superiores -->
      <div class="arvore-grupo-titulo" style="left:20px;top:12px;width:374px">Optativas profissionalizantes <span>· 360 horas</span></div>
      <div class="arvore-grupo-titulo arvore-grupo-titulo--col" style="left:20px;top:171px;width:118px">Opt. Complementar<span>45 horas</span></div>
      <div class="arvore-grupo-titulo arvore-grupo-titulo--col" style="left:148px;top:171px;width:118px">Opt. Humanística<span>45 horas</span></div>
      <div class="arvore-grupo-titulo arvore-grupo-titulo--col" style="left:276px;top:171px;width:118px">UCE · Extensão<span>90 horas</span></div>

      <div class="arvore-cabecalho" style="left:450px;top:14px;width:455px">
        <h2 class="arvore-cabecalho__titulo">Árvore de dependências</h2>
        <p class="arvore-cabecalho__sub">Curso de Engenharia de Computação UEFS · Resolução 073/2023</p>
        <p class="arvore-cabecalho__credito">
          Créditos da árvore: ${
            interativo
              ? `<a href="https://github.com/julipinto/ECOMP_dependecy_tree" target="_blank" rel="noopener noreferrer">Juliana Pinto (julipinto/ECOMP_dependecy_tree)</a>`
              : `Juliana Pinto (github.com/julipinto/ECOMP_dependecy_tree)`
          }
        </p>
      </div>

      <!-- Notas de requisito de percentual de carga horária -->
      ${notasPercentuais
        .map(
          (n) => `
          <div class="arvore-nota" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px">
            <span>${esc(n.texto)}</span>
          </div>`
        )
        .join('')}

      <!-- Camada SVG de setas de pré-requisitos -->
      <svg class="arvore-svg" viewBox="0 0 ${ARVORE_W} ${ARVORE_H}" width="${ARVORE_W}" height="${ARVORE_H}" aria-hidden="true">
        <defs>
          <marker id="${prefixoId}seta-padrao" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="currentColor" />
          </marker>
          <marker id="${prefixoId}seta-vermelha" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#dc2626" />
          </marker>
          <marker id="${prefixoId}seta-destaque" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#004a8f" />
          </marker>
        </defs>

        ${notasPercentuais
          .map(
            (n) =>
              `<path class="arvore-seta arvore-seta--nota" data-para="${esc(n.id)}" d="${n.seta}" marker-end="url(#${prefixoId}seta-padrao)" />`
          )
          .join('')}

        ${setas
          .map(
            (s) =>
              `<path class="arvore-seta ${s.cor === 'vermelha' ? 'arvore-seta--vermelha' : ''}"
                     data-de="${esc(s.de)}" data-para="${esc(s.para)}"
                     d="${s.d}"
                     marker-end="url(#${prefixoId}${s.cor === 'vermelha' ? 'seta-vermelha' : 'seta-padrao'})" />`
          )
          .join('')}
      </svg>

      <!-- Cards de todas as 58 disciplinas oficiais -->
      ${daArvore
        .map((c) => {
          const corSem = corDoSemestre(c.semestre_padrao);
          const ehSlotOpt = c.arvore.secao === 'optativas';
          const vazioOpt = ehSlotOpt && !c.personalizada;
          const classes = [
            'arvore-card',
            `is-${c.situacaoVisual}`,
            ehSlotOpt ? 'arvore-card--optativa' : '',
            vazioOpt ? 'is-slot-vazio' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const semestreInfo = c.semestreRotulo || 'Pendente';

          const tituloAttr = [
            `${c.codigoExibicao} — ${c.nomeExibicao}`,
            `${c.cargaExibicao}h · Planejada: ${semestreInfo}`,
            c.prerequisitos?.length ? `Pré-requisitos: ${c.prerequisitos.join(', ')}` : 'Sem pré-requisitos diretos',
            c.requisito_ch ? `Exigência: ${c.requisito_ch.descricao}` : '',
            c.motivoBloqueio ? `Bloqueada: ${c.motivoBloqueio}` : '',
          ]
            .filter(Boolean)
            .join('\n');

          return `
            <${tag} ${attrBtn}
              class="${classes}"
              data-comp-id="${esc(c.id)}"
              style="left:${c.arvore.x}px;top:${c.arvore.y}px;width:${CARD_W}px;height:${CARD_H}px"
              title="${esc(tituloAttr)}">
              <span class="arvore-card__ponto" style="background:${corSem.cor}" title="${corSem.nome} no fluxograma"></span>
              ${!ehSlotOpt ? `<span class="arvore-card__peso" title="Disciplinas na cadeia dependente">${c.peso}</span>` : ''}
              <span class="arvore-card__ch">${c.cargaExibicao}h</span>
              <span class="arvore-card__codigo">${esc(vazioOpt ? 'Escolher' : c.codigoExibicao)}</span>
              <span class="arvore-card__nome">${esc(c.nomeCurtoExibicao)}</span>
            </${tag}>`;
        })
        .join('')}

      <!-- Legenda lateral direita (1º ao 10º semestre + situação) -->
      <aside class="arvore-legenda" style="left:1310px;top:495px;width:190px">
        <div class="arvore-legenda__bloco">
          <p class="arvore-legenda__titulo">Semestre (fluxograma)</p>
          <ul class="arvore-legenda__lista">
            ${Object.entries(CORES_SEMESTRE)
              .map(
                ([num, info]) =>
                  `<li><span class="arvore-legenda__bolinha" style="background:${info.cor}"></span>${num}º semestre</li>`
              )
              .join('')}
          </ul>
        </div>
        <div class="arvore-legenda__bloco">
          <p class="arvore-legenda__titulo">Situação</p>
          <ul class="arvore-legenda__lista">
            <li><span class="arvore-legenda__caixa is-concluida"></span>Já fiz (concluída)</li>
            <li><span class="arvore-legenda__caixa is-cursando"></span>Cursando agora</li>
            <li><span class="arvore-legenda__caixa is-disponivel"></span>Pode pegar</li>
            <li><span class="arvore-legenda__caixa is-bloqueada"></span>Não pode pegar</li>
          </ul>
        </div>
      </aside>
    </div>`;
}

/** Gera a faixa complementar de disciplinas de outro curso abaixo da árvore. */
export function gerarMarkupExtrasArvore(extras, { interativo = true } = {}) {
  if (!extras.length) return '';
  const tag = interativo ? 'button' : 'div';
  const attrBtn = interativo ? 'type="button"' : '';

  return `
    <section class="arvore-extras" aria-label="Disciplinas de outro curso">
      <div class="arvore-extras__topo">
        <strong>Disciplinas de outro curso</strong>
        <span>${extras.length} ${extras.length === 1 ? 'disciplina' : 'disciplinas'} fora do fluxograma oficial · clique para editar</span>
      </div>
      <div class="arvore-extras__lista">
        ${extras
          .map(
            (c) => `
          <${tag} ${attrBtn} class="arvore-extra-card is-${c.situacaoVisual}" data-comp-id="${esc(c.id)}"
            title="${esc(`${c.codigoExibicao} — ${c.nomeExibicao} (${c.cargaExibicao}h) · ${c.semestreRotulo}`)}">
            <span class="arvore-extra-card__topo">
              <strong>${esc(c.codigoExibicao)}</strong>
              <span>${c.cargaExibicao}h · ${esc(c.semestreRotulo)}</span>
            </span>
            <span class="arvore-extra-card__nome">${esc(c.nomeExibicao)}</span>
            ${c.cursoOrigem ? `<span class="arvore-extra-card__origem">${esc(c.cursoOrigem)}</span>` : ''}
          </${tag}>`
          )
          .join('')}
      </div>
    </section>`;
}

/** Renderiza a Visualização 1 (Árvore de Dependências) com zoom e destaque de cadeia no hover. */
export function renderArvoreView(container, store, { zoom = 1, aoSelecionarCard }) {
  const componentes = store.obterComponentesResolvidos();
  const extras = componentes.filter((c) => c.externa);
  const larguraEscalada = Math.round(ARVORE_W * zoom);
  const alturaEscalada = Math.round(ARVORE_H * zoom);

  container.innerHTML = `
    <div class="arvore-viewport">
      <div class="arvore-stage" style="width:${larguraEscalada}px;height:${alturaEscalada}px">
        <div class="arvore-scale" style="transform:scale(${zoom})">
          ${gerarMarkupArvore(componentes, store.grafo, { interativo: true })}
        </div>
      </div>
      ${gerarMarkupExtrasArvore(extras, { interativo: true })}
    </div>`;

  const canvas = container.querySelector('.arvore-canvas');
  const extrasBox = container.querySelector('.arvore-extras');

  const limparDestaque = () => {
    canvas.classList.remove('tem-hover');
    canvas.querySelectorAll('.is-foco, .is-pre, .is-dep, .is-seta-ativa').forEach((el) => {
      el.classList.remove('is-foco', 'is-pre', 'is-dep', 'is-seta-ativa');
    });
  };

  canvas.addEventListener('pointerover', (e) => {
    const card = e.target.closest('[data-comp-id]');
    if (!card) return;
    const id = card.dataset.compId;
    const ancestrais = store.grafo.todosAncestrais(id);
    const descendentes = store.grafo.todosDescendentes(id);
    const relacionados = new Set([id, ...ancestrais, ...descendentes]);

    limparDestaque();
    canvas.classList.add('tem-hover');
    card.classList.add('is-foco');

    for (const preId of ancestrais) {
      canvas.querySelector(`[data-comp-id="${CSS.escape(preId)}"]`)?.classList.add('is-pre');
    }
    for (const depId of descendentes) {
      canvas.querySelector(`[data-comp-id="${CSS.escape(depId)}"]`)?.classList.add('is-dep');
    }
    canvas.querySelectorAll('.arvore-seta').forEach((seta) => {
      const de = seta.dataset.de;
      const para = seta.dataset.para;
      if ((de && relacionados.has(de) && relacionados.has(para)) || (!de && para === id)) {
        seta.classList.add('is-seta-ativa');
      }
    });
  });

  canvas.addEventListener('pointerout', (e) => {
    if (!e.relatedTarget || !e.relatedTarget.closest?.('[data-comp-id]')) {
      limparDestaque();
    }
  });

  canvas.addEventListener('click', (e) => {
    const card = e.target.closest('[data-comp-id]');
    if (card) aoSelecionarCard(card.dataset.compId);
  });

  extrasBox?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-comp-id]');
    if (card) aoSelecionarCard(card.dataset.compId);
  });
}
