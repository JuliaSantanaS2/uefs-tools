import { esc, debounce, pluralizar } from '../../shared/dom.js';
import { icone } from '../../shared/icons.js';
import { botaoTemaHtml } from '../../shared/theme.js';
import { toast } from '../../shared/toast.js';
import { cursoTemRecurso, obterCursoAtivo } from '../../core/cursos.js';
import { montarRecursoIndisponivel } from '../../shared/cursoEmAtualizacaoView.js';
import {
  buscarAcervoRemoto,
  lerAcervoEmCacheLocal,
  obterUrlPastaDrive,
} from './data/driveService.js';
import { CATEGORIAS_MATERIAL } from './domain/classifier.js';
import {
  agruparPorDisciplina,
  contarPorCategoria,
  criarFiltrosMateriais,
  filtrarMateriais,
  haFiltrosMateriaisAtivos,
  opcoesDisciplina,
  opcoesSemestre,
} from './domain/filters.js';
import { abrirModalPreviewMaterial } from './components/modalPreview.js';
import { abrirModalContribuir } from './components/modalContribuir.js';

export async function montarMateriais(raiz) {
  const curso = obterCursoAtivo();
  if (!cursoTemRecurso(curso, 'materiais')) {
    montarRecursoIndisponivel(raiz, {
      curso,
      tituloFerramenta: 'Banco de Materiais',
      descricaoFerramenta: 'materiais e provas antigas',
    });
    return;
  }

  const view = document.createElement('div');
  view.className = 'mat';
  raiz.appendChild(view);

  let acervo = null;
  let atualizandoEmFundo = false;
  let desmontado = false;
  let fecharModal = null;

  const filtros = criarFiltrosMateriais();
  const itensPorId = new Map();

  function aplicarAcervo(novoAcervo) {
    acervo = novoAcervo;
    itensPorId.clear();
    for (const item of acervo.itens) itensPorId.set(item.id, item);
  }

  async function carregar({ forcar = false } = {}) {
    // 1. Se houver cache no navegador, renderiza na hora (0ms) e revalida em segundo plano se precisar
    if (!forcar) {
      const cache = lerAcervoEmCacheLocal();
      if (cache) {
        aplicarAcervo(cache.acervo);
        montarEstrutura();
        renderLista();

        if (!cache.fresco) {
          atualizandoEmFundo = true;
          renderContador();
          try {
            const atualizado = await buscarAcervoRemoto({ forcar: false });
            if (desmontado) return;
            atualizandoEmFundo = false;
            aplicarAcervo(atualizado);
            atualizarOpcoesFiltros();
            renderLista();
          } catch {
            atualizandoEmFundo = false;
            renderContador();
          }
        }
        return;
      }
    }

    // 2. Sem cache local (1ª visita) ou atualização manual forçada
    if (!acervo) {
      renderEstadoCarregando();
    } else {
      atualizandoEmFundo = true;
      renderContador();
    }

    try {
      const remoto = await buscarAcervoRemoto({ forcar });
      if (desmontado) return;
      atualizandoEmFundo = false;
      const jaMontado = Boolean(acervo && view.querySelector('#mat-conteudo'));
      aplicarAcervo(remoto);
      if (!jaMontado) montarEstrutura();
      else atualizarOpcoesFiltros();
      renderLista();
      if (forcar) {
        toast(`Acervo atualizado (${pluralizar(acervo.itens.length, 'arquivo')})`, 'success');
      }
    } catch (erro) {
      if (desmontado) return;
      atualizandoEmFundo = false;
      if (acervo) {
        renderContador();
        toast(erro.message || 'Não foi possível atualizar agora.', 'warning');
      } else {
        renderErro(erro.message || 'Não foi possível carregar os materiais agora.');
      }
    }
  }

  function renderEstadoCarregando() {
    view.innerHTML = `
      <header class="grade-topo">
        <div class="grade-topo__esq">
          <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
          <div>
            <h1 class="grade-topo__titulo">Banco de Materiais</h1>
            <p class="grade-topo__sub">Provas antigas, listas e materiais · ECOMP · UEFS</p>
          </div>
        </div>
        <div class="grade-topo__dir">
          ${botaoTemaHtml({ compacto: true })}
        </div>
      </header>
      <div class="grade-carregando">
        <div class="spinner"></div>
        <p>Carregando provas e materiais do acervo…</p>
        <p style="font-size:0.82rem;color:var(--text-muted)">Os arquivos vêm do Google Drive — na primeira vez pode demorar alguns segundos.</p>
      </div>`;
  }

  function renderErro(mensagem) {
    view.innerHTML = `
      <header class="grade-topo">
        <div class="grade-topo__esq">
          <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
          <div>
            <h1 class="grade-topo__titulo">Banco de Materiais</h1>
            <p class="grade-topo__sub">Provas antigas, listas e materiais · ECOMP · UEFS</p>
          </div>
        </div>
        <div class="grade-topo__dir">
          ${botaoTemaHtml({ compacto: true })}
        </div>
      </header>
      <div class="grade-carregando">
        ${icone('alerta')}
        <h1>Não foi possível carregar o acervo</h1>
        <p>${esc(mensagem)}</p>
        <div class="em-breve__acoes">
          <button type="button" class="btn btn--primary" data-acao="recarregar">${icone('atualizar')} Tentar novamente</button>
          <a href="${esc(obterUrlPastaDrive())}" target="_blank" rel="noopener noreferrer" class="btn">
            ${icone('externo')} Abrir pasta no Drive
          </a>
        </div>
      </div>`;
  }

  function montarEstrutura() {
    const pastaUrl = acervo?.pastaRaiz?.url || obterUrlPastaDrive();
    const pastaNome = acervo?.pastaRaiz?.nome || 'Acervo ECOMP';

    view.innerHTML = `
      <header class="grade-topo">
        <div class="grade-topo__esq">
          <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
          <div>
            <h1 class="grade-topo__titulo">Banco de Materiais</h1>
            <p class="grade-topo__sub">${esc(pastaNome)} · Engenharia de Computação · UEFS</p>
          </div>
        </div>
        <div class="grade-topo__dir">
          ${botaoTemaHtml({ compacto: true })}
          <button type="button" class="btn" data-acao="atualizar" title="Verificar arquivos novos no Drive">
            ${icone('atualizar')} <span class="ocultar-mobile">Atualizar</span>
          </button>
          <button type="button" class="btn btn--primary" data-acao="contribuir" title="Enviar prova antiga, lista ou foto para o acervo">
            ${icone('upload')} <span>Contribuir</span>
          </button>
          <a href="${esc(pastaUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn--ghost" title="Abrir pasta completa no Google Drive">
            ${icone('externo')} <span class="ocultar-mobile">Drive</span>
          </a>
        </div>
      </header>

      <div class="mat-wrap">
        <section class="mat-filtros glass" aria-label="Filtros do acervo">
          <div class="mat-filtros__linha">
            <label class="busca mat-busca">
              ${icone('busca')}
              <span class="sr-only">Pesquisar materiais</span>
              <input type="search" id="mat-busca" class="input"
                     placeholder="Buscar por prova, disciplina, lista, professor ou período (ex.: 2025.1)…"
                     value="${esc(filtros.busca)}" autocomplete="off" />
            </label>

            <label class="field">
              <span class="field__label">Semestre</span>
              <select id="mat-semestre" class="select"></select>
            </label>

            <label class="field">
              <span class="field__label">Disciplina</span>
              <select id="mat-disciplina" class="select"></select>
            </label>
          </div>

          <div class="mat-chips" id="mat-chips" role="group" aria-label="Filtrar por tipo de material"></div>

          <div class="mat-filtros__rodape">
            <span class="filtros__contador" id="mat-contador"></span>
            <button type="button" class="btn btn--sm btn--ghost" id="mat-limpar" data-acao="limpar-filtros" hidden>
              ${icone('x')} Limpar filtros
            </button>
          </div>
        </section>

        <div id="mat-gerais"></div>
        <div id="mat-conteudo" class="mat-conteudo"></div>
      </div>
    `;

    const inputBusca = view.querySelector('#mat-busca');
    inputBusca?.addEventListener(
      'input',
      debounce(() => {
        filtros.busca = inputBusca.value;
        renderLista();
      }, 150)
    );

    const selSem = view.querySelector('#mat-semestre');
    selSem?.addEventListener('change', () => {
      filtros.semestre = selSem.value;
      filtros.disciplina = '';
      renderSelectDisciplinas();
      renderLista();
    });

    const selDisc = view.querySelector('#mat-disciplina');
    selDisc?.addEventListener('change', () => {
      filtros.disciplina = selDisc.value;
      renderLista();
    });

    atualizarOpcoesFiltros();
  }

  function atualizarOpcoesFiltros() {
    const selSem = view.querySelector('#mat-semestre');
    if (selSem && acervo) {
      const semestres = opcoesSemestre(acervo.itens);
      if (filtros.semestre && !semestres.some((s) => s.valor === filtros.semestre)) {
        filtros.semestre = '';
      }
      selSem.innerHTML = `
        <option value="">Todos os semestres</option>
        ${semestres
          .map(
            (s) =>
              `<option value="${esc(s.valor)}" ${filtros.semestre === s.valor ? 'selected' : ''}>${esc(s.valor)} (${s.qtd})</option>`
          )
          .join('')}`;
    }
    renderSelectDisciplinas();
  }

  function renderSelectDisciplinas() {
    const sel = view.querySelector('#mat-disciplina');
    if (!sel || !acervo) return;
    const disciplinas = opcoesDisciplina(acervo.itens, filtros.semestre);
    if (filtros.disciplina && !disciplinas.some((d) => d.valor === filtros.disciplina)) {
      filtros.disciplina = '';
    }
    sel.innerHTML = `
      <option value="">Todas as disciplinas (${disciplinas.length})</option>
      ${disciplinas
        .map(
          (d) =>
            `<option value="${esc(d.valor)}" ${filtros.disciplina === d.valor ? 'selected' : ''}>${esc(d.valor)} (${d.qtd})</option>`
        )
        .join('')}`;
  }

  function renderContador() {
    const contEl = view.querySelector('#mat-contador');
    if (!contEl || !acervo) return;
    const filtrados = filtrarMateriais(acervo.itens, filtros);
    const { grupos } = agruparPorDisciplina(filtrados);
    const extra = atualizandoEmFundo ? ' · atualizando…' : '';
    contEl.textContent = `${pluralizar(filtrados.length, 'arquivo')} em ${pluralizar(grupos.length, 'disciplina')}${extra}`;
  }

  function renderLista() {
    if (!acervo) return;
    const filtrados = filtrarMateriais(acervo.itens, filtros);
    const contagens = contarPorCategoria(acervo.itens, filtros);
    const { gerais, grupos } = agruparPorDisciplina(filtrados);

    const chipsEl = view.querySelector('#mat-chips');
    if (chipsEl) {
      chipsEl.innerHTML = CATEGORIAS_MATERIAL.map((cat) => {
        const qtd = contagens[cat.id] ?? 0;
        const ativa = filtros.categoria === cat.id;
        return `
          <button type="button" class="sug-chip ${ativa ? 'is-ativo' : ''}"
                  data-categoria="${esc(cat.id)}"
                  aria-pressed="${ativa}"
                  ${qtd === 0 && !ativa ? 'disabled' : ''}>
            <span>${esc(cat.nome)}</span>
            <span class="sug-chip__qtd">${qtd}</span>
          </button>`;
      }).join('');
    }

    renderContador();

    const btnLimpar = view.querySelector('#mat-limpar');
    if (btnLimpar) btnLimpar.hidden = !haFiltrosMateriaisAtivos(filtros);

    const geraisEl = view.querySelector('#mat-gerais');
    if (geraisEl) {
      geraisEl.innerHTML = gerais.length
        ? `<section class="mat-gerais" aria-label="Materiais gerais">
            <span class="mat-gerais__label">${icone('pasta')} Geral</span>
            <div class="mat-gerais__lista">
              ${gerais.map(htmlChipGeral).join('')}
            </div>
          </section>`
        : '';
    }

    const conteudoEl = view.querySelector('#mat-conteudo');
    if (!conteudoEl) return;

    if (!grupos.length && !gerais.length) {
      const acervoVazio = acervo.itens.length === 0;
      conteudoEl.innerHTML = acervoVazio
        ? `<div class="estado-vazio mat-vazio">
            ${icone('pasta')}
            <strong>Acervo em construção</strong>
            <span>Os materiais do curso estão sendo organizados. Você já pode colaborar enviando provas antigas, listas ou fotos!</span>
            <button type="button" class="btn btn--primary btn--sm" data-acao="contribuir" style="margin-top:0.5rem">
              ${icone('upload')} Contribuir com o acervo
            </button>
          </div>`
        : `<div class="estado-vazio mat-vazio">
            ${icone('busca')}
            <strong>Nenhum material encontrado</strong>
            <span>Tente limpar os filtros ou buscar por outro termo.</span>
          </div>`;
      return;
    }

    conteudoEl.innerHTML = grupos
      .map(
        (g) => `
        <section class="mat-grupo glass">
          <header class="mat-grupo__topo">
            <div class="mat-grupo__titulo-wrap">
              <span class="badge badge--violet">${esc(g.semestre)}</span>
              <h2 class="mat-grupo__titulo">${esc(g.disciplina)}</h2>
            </div>
            <span class="badge">${pluralizar(g.itens.length, 'arquivo')}</span>
          </header>
          <div class="mat-arquivos">
            ${g.itens.map(htmlCardArquivo).join('')}
          </div>
        </section>`
      )
      .join('');
  }

  function htmlChipGeral(item) {
    return `
      <div class="mat-geral-card">
        <button type="button" class="mat-geral-card__info" data-acao="preview" data-id="${esc(item.id)}" title="Visualizar ${esc(item.nome)}">
          <span class="mat-cat mat-cat--${esc(item.categoria)}">${esc(item.categoriaNome)}</span>
          <strong>${esc(item.nome)}</strong>
        </button>
        <div class="mat-geral-card__acoes">
          ${
            item.urlPreview
              ? `<button type="button" class="btn btn--icon btn--sm btn--ghost" data-acao="preview" data-id="${esc(item.id)}" title="Visualizar">${icone('olho')}</button>`
              : ''
          }
          ${
            item.urlVisualizar
              ? `<a href="${esc(item.urlVisualizar)}" target="_blank" rel="noopener noreferrer" class="btn btn--icon btn--sm btn--ghost" title="Abrir no Drive">${icone('externo')}</a>`
              : ''
          }
        </div>
      </div>`;
  }

  function htmlCardArquivo(item) {
    const detalhes = [
      item.periodo,
      item.tamanhoFormatado,
      item.subpasta && item.subpasta.toLowerCase() !== item.categoriaNome.toLowerCase() ? item.subpasta : '',
    ].filter(Boolean);

    return `
      <article class="mat-arq">
        <button type="button" class="mat-arq__corpo" data-acao="preview" data-id="${esc(item.id)}" title="Visualizar ${esc(item.nome)}">
          <span class="mat-arq__topo">
            <span class="mat-cat mat-cat--${esc(item.categoria)}">${esc(item.categoriaNome)}</span>
            ${item.ehGabarito && item.categoria !== 'gabarito' ? '<span class="mat-gab-tag">Gabarito</span>' : ''}
            <span class="mat-arq__nome">${esc(item.nome)}</span>
          </span>
          ${detalhes.length ? `<span class="mat-arq__meta">${esc(detalhes.join(' · '))}</span>` : ''}
        </button>
        <div class="mat-arq__acoes">
          <button type="button" class="btn btn--icon btn--sm" data-acao="preview" data-id="${esc(item.id)}" title="Visualizar arquivo" aria-label="Visualizar ${esc(item.nome)}">
            ${icone('olho')}
          </button>
          ${
            item.urlVisualizar
              ? `<a href="${esc(item.urlVisualizar)}" target="_blank" rel="noopener noreferrer" class="btn btn--icon btn--sm btn--ghost" title="Abrir no Google Drive" aria-label="Abrir ${esc(item.nome)} no Drive">
                  ${icone('externo')}
                </a>`
              : ''
          }
          ${
            item.urlDownload
              ? `<a href="${esc(item.urlDownload)}" target="_blank" rel="noopener noreferrer" class="btn btn--icon btn--sm btn--ghost" title="Baixar arquivo" aria-label="Baixar ${esc(item.nome)}">
                  ${icone('exportar')}
                </a>`
              : ''
          }
        </div>
      </article>`;
  }

  view.addEventListener('click', (e) => {
    const btnCat = e.target.closest('[data-categoria]');
    if (btnCat) {
      filtros.categoria = btnCat.dataset.categoria;
      renderLista();
      return;
    }

    const alvo = e.target.closest('[data-acao]');
    if (!alvo) return;

    switch (alvo.dataset.acao) {
      case 'preview': {
        const item = itensPorId.get(alvo.dataset.id);
        if (!item) return;
        if (fecharModal) fecharModal();
        fecharModal = abrirModalPreviewMaterial(item);
        break;
      }
      case 'contribuir': {
        const sems = acervo ? opcoesSemestre(acervo.itens).map((s) => s.valor) : [];
        const discs = acervo ? opcoesDisciplina(acervo.itens).map((d) => d.valor) : [];
        if (fecharModal) fecharModal();
        fecharModal = abrirModalContribuir({ semestres: sems, disciplinas: discs });
        break;
      }
      case 'atualizar':
      case 'recarregar':
        carregar({ forcar: true });
        break;
      case 'limpar-filtros': {
        Object.assign(filtros, criarFiltrosMateriais());
        const input = view.querySelector('#mat-busca');
        const selSem = view.querySelector('#mat-semestre');
        if (input) input.value = '';
        if (selSem) selSem.value = '';
        renderSelectDisciplinas();
        renderLista();
        break;
      }
    }
  });

  await carregar();

  return () => {
    desmontado = true;
    if (fecharModal) fecharModal();
  };
}
