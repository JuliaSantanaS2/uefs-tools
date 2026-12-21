import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { toast } from '../../../shared/toast.js';
import { confirmar } from '../../../shared/confirm.js';
import { COR_OUTRO_CURSO, STATUS_DISCIPLINA, corDoSemestre } from '../domain/semestres.js';

const ROTULO_GRUPO_OPT = {
  OPT_PROF: 'Profissionalizante',
  OPT_COMP: 'Complementar',
  OPT_HUM: 'Humanística',
  EXT: 'Extensão (UCE)',
};

function normalizarBusca(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Modal de edição de disciplina da graduação:
 * - Alterar situação (A fazer / Cursando / Concluída) com checagem de pré-requisitos e % de CH
 * - Escolher semestre (regulares, férias ou Pendente) com indicação de bloqueios
 * - Para optativas/profissionalizantes/UCE: pesquisar no catálogo da UEFS (ocultando as já usadas
 *   em outras vagas) ou digitar manualmente
 */
export function abrirModalDisciplina({ id, store, catalogoOptativas }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--disc-grad';
  dialog.setAttribute('aria-labelledby', 'modal-disc-titulo');
  document.body.appendChild(dialog);

  let mensagemErro = '';
  let termoBusca = '';
  let escopoCatalogo = 'grupo'; // 'grupo' | 'todas'

  function filtrarDisponiveisNoCatalogo(lista, usadosPorOutros) {
    return lista.filter((o) => !usadosPorOutros.has(o.codigo.toUpperCase()));
  }

  function renderListaOptativas(comp, persAtual, usadosPorOutros) {
    const listaEl = dialog.querySelector('#opt-lista-resultados');
    const contEl = dialog.querySelector('#opt-contador');
    if (!listaEl || !contEl) return;

    const grupoBruto = catalogoOptativas?.[comp.grupo] ?? [];
    const todasBruto = catalogoOptativas?.TODAS ?? grupoBruto;
    const baseBruta = escopoCatalogo === 'todas' || !grupoBruto.length ? todasBruto : grupoBruto;
    const base = filtrarDisponiveisNoCatalogo(baseBruta, usadosPorOutros);
    const ocultas = baseBruta.length - base.length;

    const q = normalizarBusca(termoBusca);
    const filtradas = q
      ? base.filter((o) => normalizarBusca(`${o.codigo} ${o.nome}`).includes(q))
      : base;

    const notaOcultas = ocultas > 0 ? ` · ${ocultas} já selecionada(s) em outra vaga` : '';
    contEl.textContent = q
      ? `${filtradas.length} encontrada(s) de ${base.length} disponíveis${notaOcultas}`
      : `${base.length} disponível(is) no catálogo${notaOcultas}`;

    if (!filtradas.length) {
      listaEl.innerHTML = `<p class="opt-vazio">${
        q
          ? `Nenhuma disciplina disponível encontrada para "${esc(termoBusca)}". Você pode preencher manualmente abaixo.`
          : 'Todas as disciplinas desta categoria no catálogo já foram selecionadas em outras vagas. Você pode alternar para "Todas" ou digitar manualmente abaixo.'
      }</p>`;
      return;
    }

    listaEl.innerHTML = filtradas
      .map((o) => {
        const selecionada = persAtual.codigo === o.codigo;
        const mostrarGrupo = escopoCatalogo === 'todas' && o.grupo !== comp.grupo;
        return `
          <button type="button"
                  class="opt-item ${selecionada ? 'is-selecionada' : ''}"
                  data-escolher-opt="${esc(o.codigo)}">
            <span class="opt-item__topo">
              <strong class="opt-item__cod">${esc(o.codigo)}</strong>
              <span class="opt-item__meta">
                ${mostrarGrupo ? `<span class="opt-item__tag">${esc(ROTULO_GRUPO_OPT[o.grupo] ?? o.grupo)}</span>` : ''}
                <span class="opt-item__ch">${o.cargaHoraria}h</span>
                ${selecionada ? icone('check', 'opt-item__check') : ''}
              </span>
            </span>
            <span class="opt-item__nome">${esc(o.nome)}</span>
          </button>`;
      })
      .join('');
  }

  function render() {
    const comp = store.obterComponente(id);
    if (!comp) {
      dialog.close();
      return;
    }

    const { semestres, personalizacoes } = store.obterEstado();
    const ehExterna = Boolean(comp.externa);
    const corSem = ehExterna ? COR_OUTRO_CURSO : corDoSemestre(comp.semestre_padrao);
    const prereqs = (comp.prerequisitos ?? []).map((p) => store.obterComponente(p)).filter(Boolean);
    const dependentes = (store.grafo.dependentesDiretos.get(comp.id) ?? [])
      .map((d) => store.obterComponente(d))
      .filter(Boolean);

    const opcoesSemestre = semestres.map((s) => {
      const atual = comp.semestreAlocado === s.id;
      const valid = atual ? { ok: true } : store.validarMover(comp.id, s.id);
      const sufixoFluxo = !ehExterna && s.numeroPadrao === comp.semestre_padrao ? ' (fluxograma)' : '';
      return {
        valor: s.id,
        rotulo: `${s.rotuloLongo || s.rotulo}${sufixoFluxo}`,
        atual,
        valid,
      };
    });

    const atualPend = comp.semestreAlocado === null;
    const validPend = atualPend ? { ok: true } : store.validarMover(comp.id, null);
    opcoesSemestre.push({
      valor: 'pendente',
      rotulo: 'Disciplina pendente (pegar depois)',
      atual: atualPend,
      valid: validPend,
    });

    const usadosPorOutros = comp.editavel && !ehExterna ? store.obterCodigosOptativasEmUso(comp.id) : new Set();
    const grupoDisp = comp.editavel && !ehExterna
      ? filtrarDisponiveisNoCatalogo(catalogoOptativas?.[comp.grupo] ?? [], usadosPorOutros)
      : [];
    const todasDisp = comp.editavel && !ehExterna
      ? filtrarDisponiveisNoCatalogo(catalogoOptativas?.TODAS ?? [], usadosPorOutros)
      : [];
    const persAtual = ehExterna
      ? {
          codigo: comp.codigoExibicao,
          nome: comp.nomeExibicao,
          cursoOrigem: comp.cursoOrigem ?? '',
          cargaHoraria: comp.cargaExibicao,
        }
      : personalizacoes[comp.id] ?? { codigo: '', nome: '', cargaHoraria: comp.carga_horaria };
    const classePendenteVisual = comp.situacaoVisual === 'bloqueada' ? 'bloqueada' : 'disponivel';

    const tagTopo = ehExterna
      ? `<span class="grad-modal__sem-tag" style="background:${corSem.cor};color:${corSem.texto}">${esc(comp.cursoOrigem ? `Outro curso · ${comp.cursoOrigem}` : 'Outro curso')}</span>`
      : `<span class="grad-modal__sem-tag" style="background:${corSem.cor};color:${corSem.texto}">${comp.semestre_padrao}º sem. (fluxograma)</span>`;

    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <div class="grad-modal__tags">
            ${tagTopo}
            <span class="badge">${comp.cargaExibicao}h</span>
            ${!ehExterna && comp.peso > 1 ? `<span class="badge badge--uefs">Cadeia: ${comp.peso} disciplinas</span>` : ''}
          </div>
          <h2 class="modal__title" id="modal-disc-titulo">${esc(comp.codigoExibicao)} — ${esc(comp.nomeExibicao)}</h2>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
      </div>

      <div class="modal__body grad-modal__body">
        ${mensagemErro ? `<p class="grad-modal__erro" role="alert">${icone('alerta')} <span>${esc(mensagemErro)}</span></p>` : ''}
        ${
          comp.temPrerequisitoPendente
            ? `<p class="grad-modal__aviso" role="alert">${icone('alerta')} <span><strong>Pré-requisito pendente:</strong> ${esc(comp.prerequisitosPendentes.map((p) => p.codigo).join(', '))}. Aloque ou conclua antes de cursar esta disciplina.</span></p>`
            : ''
        }
        ${
          !mensagemErro && comp.situacaoVisual === 'bloqueada' && comp.motivoBloqueio
            ? `<p class="grad-modal__bloqueio">${icone('cadeado')} <span><strong>Não pode pegar ainda:</strong> ${esc(comp.motivoBloqueio)}</span></p>`
            : ''
        }

        <div class="grad-modal__bloco">
          <span class="field__label">Situação atual</span>
          <div class="status-opcoes" role="group" aria-label="Situação da disciplina">
            ${STATUS_DISCIPLINA.map((s) => {
              const modCor = s.id === 'pendente' ? classePendenteVisual : s.id;
              const rotuloHtml =
                s.id === 'pendente'
                  ? esc(
                      comp.situacaoVisual === 'bloqueada'
                        ? 'Não pode pegar'
                        : 'Pode pegar'
                    )
                  : s.id === 'cursando'
                    ? 'Cursando<br>(Semestre atual)'
                    : esc(s.nome);
              return `
                <button type="button"
                        class="status-btn status-btn--${modCor} ${comp.statusAtual === s.id ? 'is-ativo' : ''}"
                        data-acao="status" data-status="${s.id}"
                        aria-pressed="${comp.statusAtual === s.id}">
                  <span class="status-btn__bolinha"></span>
                  <span>${rotuloHtml}</span>
                </button>`;
            }).join('')}
          </div>
        </div>

        <div class="grad-modal__bloco">
          <label class="field" for="select-semestre-grad">
            <span class="field__label">Semestre em que pegou ou vai pegar</span>
            <select id="select-semestre-grad" class="select">
              ${opcoesSemestre
                .map(
                  (op) =>
                    `<option value="${esc(op.valor)}" ${op.atual ? 'selected' : ''}>${esc(op.rotulo)}${!op.valid.ok ? ' (bloqueado)' : ''}</option>`
                )
                .join('')}
            </select>
          </label>
        </div>

        ${
          ehExterna
            ? `
            <div class="grad-modal__bloco grad-modal__optativa">
              <span class="field__label">Dados da disciplina de outro curso</span>
              <div class="grad-modal__opt-campos">
                <label class="field">
                  <span class="field__label">Código</span>
                  <input type="text" id="opt-codigo" class="input" placeholder="Ex.: ADM101" value="${esc(persAtual.codigo)}" maxlength="14" />
                </label>
                <label class="field">
                  <span class="field__label">Carga horária (h)</span>
                  <input type="number" id="opt-ch" class="input" min="15" max="360" step="15" value="${esc(persAtual.cargaHoraria)}" />
                </label>
              </div>
              <label class="field">
                <span class="field__label">Nome da disciplina</span>
                <input type="text" id="opt-nome" class="input" placeholder="Ex.: Gestão de Projetos" value="${esc(persAtual.nome)}" maxlength="120" />
              </label>
              <label class="field">
                <span class="field__label">Curso de origem (opcional)</span>
                <input type="text" id="opt-curso-origem" class="input" placeholder="Ex.: Administração, Letras, Eng. Civil…" value="${esc(persAtual.cursoOrigem)}" maxlength="80" />
              </label>
              <div class="grad-modal__opt-acoes">
                <button type="button" class="btn btn--sm btn--primary" data-acao="salvar-ext">${icone('check')} Salvar alterações</button>
              </div>
            </div>`
            : comp.editavel
              ? `
            <div class="grad-modal__bloco grad-modal__optativa">
              <div class="opt-topo">
                <span class="field__label">Escolher disciplina optativa / UCE</span>
                ${
                  todasDisp.length > grupoDisp.length
                    ? `<div class="opt-filtros" role="group" aria-label="Filtrar catálogo">
                        <button type="button" class="opt-pill ${escopoCatalogo === 'grupo' ? 'is-ativo' : ''}" data-escopo="grupo">
                          ${esc(ROTULO_GRUPO_OPT[comp.grupo] ?? 'Categoria')} (${grupoDisp.length})
                        </button>
                        <button type="button" class="opt-pill ${escopoCatalogo === 'todas' ? 'is-ativo' : ''}" data-escopo="todas">
                          Todas (${todasDisp.length})
                        </button>
                      </div>`
                    : ''
                }
              </div>

              ${
                (catalogoOptativas?.TODAS ?? []).length
                  ? `<div class="opt-busca">
                      ${icone('busca', 'opt-busca__icone')}
                      <input type="search" id="busca-optativa" class="input opt-busca__input"
                             placeholder="Pesquisar por código ou nome (ex.: EXA620, Jogos, IA...)"
                             value="${esc(termoBusca)}" autocomplete="off" />
                    </div>
                    <span class="grad-modal__hint" id="opt-contador"></span>
                    <div class="opt-lista" id="opt-lista-resultados"></div>`
                  : ''
              }

              <div class="opt-manual-sep">Ou preencher manualmente (inclusive de outro curso)</div>
              <div class="grad-modal__opt-campos">
                <label class="field">
                  <span class="field__label">Código</span>
                  <input type="text" id="opt-codigo" class="input" placeholder="Ex.: EXA620" value="${esc(persAtual.codigo)}" maxlength="12" />
                </label>
                <label class="field">
                  <span class="field__label">Carga horária (h)</span>
                  <input type="number" id="opt-ch" class="input" min="15" max="300" step="15" value="${esc(persAtual.cargaHoraria || comp.carga_horaria)}" />
                </label>
              </div>
              <label class="field">
                <span class="field__label">Nome da disciplina</span>
                <input type="text" id="opt-nome" class="input" placeholder="Ex.: Jogos Digitais" value="${esc(persAtual.nome)}" maxlength="120" />
              </label>
              <div class="grad-modal__opt-acoes">
                ${
                  comp.personalizada
                    ? `<button type="button" class="btn btn--sm btn--ghost" data-acao="limpar-opt">Limpar escolha</button>`
                    : ''
                }
                <button type="button" class="btn btn--sm btn--primary" data-acao="salvar-opt">${icone('check')} Salvar disciplina</button>
              </div>
            </div>`
              : ''
        }

        ${
          ehExterna
            ? `<p class="grad-ext-dica">Disciplina externa ao fluxograma oficial de ECOMP — pode ser movida livremente entre semestres e conta na carga horária total da coluna escolhida.</p>`
            : `<div class="grad-modal__deps">
          ${
            comp.requisito_ch
              ? `<p class="grad-modal__req-ch">${icone('alerta')} <span><strong>Exigência:</strong> ${esc(comp.requisito_ch.descricao)}</span></p>`
              : ''
          }
          <div>
            <span class="field__label">Pré-requisitos diretos</span>
            ${
              prereqs.length
                ? `<div class="grad-modal__chips">${prereqs
                    .map(
                      (p) =>
                        `<span class="badge ${p.statusAtual === 'concluida' ? 'badge--success' : ''}">${esc(p.codigoExibicao)} · ${esc(p.nomeCurtoExibicao)} (${esc(p.semestreRotulo)})</span>`
                    )
                    .join('')}</div>`
                : `<p class="grad-modal__vazio">Nenhum pré-requisito direto.</p>`
            }
          </div>
          <div>
            <span class="field__label">Disciplinas que dependem desta</span>
            ${
              dependentes.length
                ? `<div class="grad-modal__chips">${dependentes
                    .map(
                      (d) =>
                        `<span class="badge">${esc(d.codigoExibicao)} · ${esc(d.nomeCurtoExibicao)} (${esc(d.semestreRotulo)})</span>`
                    )
                    .join('')}</div>`
                : `<p class="grad-modal__vazio">Nenhuma disciplina depende desta (pode ficar em Pendentes se desejar).</p>`
            }
          </div>
          ${
            comp.correquisitos?.length
              ? `<div>
                  <span class="field__label">Correquisitos</span>
                  <div class="grad-modal__chips">${comp.correquisitos
                    .map((c) => `<span class="badge">${esc(c)}</span>`)
                    .join('')}</div>
                </div>`
              : ''
          }
          ${
            comp.equivalencias?.length
              ? `<div>
                  <span class="field__label">Equivalências</span>
                  <div class="grad-modal__chips">${comp.equivalencias
                    .map((eq) => `<span class="badge">${esc(eq)}</span>`)
                    .join('')}</div>
                </div>`
              : ''
          }
        </div>`
        }
      </div>

      <div class="modal__footer ${ehExterna ? 'grad-modal__footer-split' : ''}">
        ${
          ehExterna
            ? `<button type="button" class="btn btn--danger" data-acao="excluir-ext-grad">${icone('lixeira')} Excluir disciplina</button>`
            : ''
        }
        <button type="button" class="btn btn--primary" data-acao="fechar">Concluir</button>
      </div>`;

    if (comp.editavel && !ehExterna) {
      renderListaOptativas(comp, persAtual, usadosPorOutros);

      const inputBusca = dialog.querySelector('#busca-optativa');
      inputBusca?.addEventListener('input', () => {
        termoBusca = inputBusca.value;
        renderListaOptativas(comp, persAtual, usadosPorOutros);
      });
    }

    const selSem = dialog.querySelector('#select-semestre-grad');
    selSem?.addEventListener('change', () => {
      const destino = selSem.value === 'pendente' ? null : selSem.value;
      const res = store.mover(id, destino);
      if (!res.ok) {
        mensagemErro = res.motivo;
        render();
      } else {
        mensagemErro = '';
        const rotuloDest = destino
          ? semestres.find((s) => s.id === destino)?.rotuloLongo ?? destino
          : 'Disciplinas pendentes';
        toast(`${comp.codigoExibicao} movida para ${rotuloDest}`, 'success');
        render();
      }
    });
  }

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }

    const btnEscopo = e.target.closest('[data-escopo]');
    if (btnEscopo) {
      escopoCatalogo = btnEscopo.dataset.escopo;
      render();
      dialog.querySelector('#busca-optativa')?.focus();
      return;
    }

    const btnOpt = e.target.closest('[data-escolher-opt]');
    if (btnOpt) {
      const codigo = btnOpt.dataset.escolherOpt;
      const todas = catalogoOptativas?.TODAS ?? [];
      const escolhida = todas.find((o) => o.codigo === codigo);
      if (escolhida) {
        const res = store.personalizar(id, {
          codigo: escolhida.codigo,
          nome: escolhida.nome,
          cargaHoraria: escolhida.cargaHoraria,
        });
        if (!res.ok) {
          mensagemErro = res.motivo;
        } else {
          mensagemErro = '';
          toast(`${escolhida.codigo} vinculada à árvore e às colunas`, 'success');
        }
        render();
      }
      return;
    }

    const alvo = e.target.closest('[data-acao]');
    if (!alvo) return;

    if (alvo.dataset.acao === 'status') {
      const res = store.definirStatus(id, alvo.dataset.status);
      if (!res.ok) mensagemErro = res.motivo;
      else mensagemErro = '';
      render();
      return;
    }

    if (alvo.dataset.acao === 'salvar-ext') {
      const codigo = dialog.querySelector('#opt-codigo')?.value ?? '';
      const nome = dialog.querySelector('#opt-nome')?.value ?? '';
      const cursoOrigem = dialog.querySelector('#opt-curso-origem')?.value ?? '';
      const cargaHoraria = dialog.querySelector('#opt-ch')?.value;
      const res = store.atualizarDisciplinaExterna(id, {
        codigo,
        nome,
        cursoOrigem,
        cargaHoraria,
      });
      if (!res.ok) {
        mensagemErro = res.motivo;
      } else {
        mensagemErro = '';
        toast('Disciplina de outro curso atualizada', 'success');
      }
      render();
      return;
    }

    if (alvo.dataset.acao === 'excluir-ext-grad') {
      const compAtual = store.obterComponente(id);
      if (!compAtual?.externa) return;
      confirmar({
        titulo: `Excluir ${compAtual.codigoExibicao}?`,
        mensagem: `A disciplina "${compAtual.nomeExibicao}" será removida do seu planejamento.`,
        textoConfirmar: 'Excluir disciplina',
        perigo: true,
      }).then((ok) => {
        if (!ok) return;
        const res = store.removerDisciplinaExterna(id);
        if (res.ok) {
          toast(`${compAtual.codigoExibicao} removida do planejamento`, 'info');
          dialog.close();
        }
      });
      return;
    }

    if (alvo.dataset.acao === 'salvar-opt') {
      const codigo = dialog.querySelector('#opt-codigo')?.value ?? '';
      const nome = dialog.querySelector('#opt-nome')?.value ?? '';
      const cargaHoraria = dialog.querySelector('#opt-ch')?.value;
      const res = store.personalizar(id, { codigo, nome, cargaHoraria });
      if (!res.ok) {
        mensagemErro = res.motivo;
      } else {
        mensagemErro = '';
        toast('Disciplina atualizada na árvore e nas colunas', 'success');
      }
      render();
      return;
    }

    if (alvo.dataset.acao === 'limpar-opt') {
      store.personalizar(id, { codigo: '', nome: '', cargaHoraria: null });
      mensagemErro = '';
      toast('Escolha removida', 'info');
      render();
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  render();
  dialog.showModal();
  return () => dialog.open && dialog.close();
}
