import { esc, debounce, pluralizar } from '../../shared/dom.js';
import { icone } from '../../shared/icons.js';
import { botaoTemaHtml } from '../../shared/theme.js';
import { toast } from '../../shared/toast.js';
import { confirmar } from '../../shared/confirm.js';
import { CURSOS_UEFS, CURSO_PADRAO_ID, cursoTemRecurso, obterCursoAtivo } from '../../core/cursos.js';
import { montarRecursoIndisponivel } from '../../shared/cursoEmAtualizacaoView.js';
import {
  buscarAcervoRemoto,
  lerAcervoEmCacheLocal,
  obterUrlPastaDrive,
} from './data/driveService.js';
import { buscarMateriaisBanco, reportarMaterialBanco } from './data/materiaisApi.js';
import { CATEGORIAS_MATERIAL } from './domain/classifier.js';
import {
  CATEGORIAS_MATERIAIS,
  EXIBIR_PROFESSOR,
  UNIDADES_MATERIAIS,
} from './domain/materiaisSchema.js';
import {
  agruparPorDisciplina,
  contarPorCategoria,
  criarFiltrosMateriais,
  filtrarMateriais,
  haFiltrosMateriaisAtivos,
  opcoesDisciplina,
} from './domain/filters.js';
import { abrirModalPreviewMaterial } from './components/modalPreview.js';
import { abrirModalContribuir } from './components/modalContribuir.js';
import { abrirModalCategorizarMaterial } from './components/modalCategorizar.js';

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
  let modoBanco = false;
  let avisoConfig = '';
  let atualizandoEmFundo = false;
  let desmontado = false;
  let fecharModal = null;

  const filtros = criarFiltrosMateriais(curso.id);
  const itensPorId = new Map();

  function aplicarAcervo(novoAcervo) {
    acervo = novoAcervo;
    itensPorId.clear();
    for (const item of acervo.itens) itensPorId.set(item.id, item);
  }

  async function carregar({ forcar = false } = {}) {
    if (!acervo) renderEstadoCarregando();
    else {
      atualizandoEmFundo = true;
      renderContador();
    }

    try {
      const resBanco = await buscarMateriaisBanco({
        cursos: filtros.cursos,
      });

      if (desmontado) return;

      if (resBanco.configurado) {
        modoBanco = true;
        avisoConfig = '';
        atualizandoEmFundo = false;
        aplicarAcervo({
          itens: resBanco.itens,
          pastaRaiz: { nome: 'Acervo Colaborativo', url: obterUrlPastaDrive() },
        });
        if (!view.querySelector('#mat-conteudo')) montarEstrutura();
        else atualizarOpcoesFiltros();
        renderLista();
        if (forcar) {
          toast(`Acervo atualizado (${pluralizar(acervo.itens.length, 'arquivo')})`, 'success');
        }
        return;
      }

      // Fallback para o modo legado (Drive/Apps Script) apenas em EComp quando banco ainda não está configurado
      modoBanco = false;
      avisoConfig = resBanco.mensagem || '';
    } catch (err) {
      if (desmontado) return;
      modoBanco = false;
      avisoConfig = err.message || '';
    }

    if (curso.id !== CURSO_PADRAO_ID) {
      atualizandoEmFundo = false;
      aplicarAcervo({
        itens: [],
        pastaRaiz: { nome: `Acervo · ${curso.nome}`, url: obterUrlPastaDrive() },
      });
      if (!view.querySelector('#mat-conteudo')) montarEstrutura();
      else atualizarOpcoesFiltros();
      renderLista();
      return;
    }

    try {
      const cache = !forcar ? lerAcervoEmCacheLocal() : null;
      const legado = cache ? cache.acervo : await buscarAcervoRemoto({ forcar });
      if (desmontado) return;
      atualizandoEmFundo = false;
      aplicarAcervo(legado);
      if (!view.querySelector('#mat-conteudo')) montarEstrutura();
      else atualizarOpcoesFiltros();
      renderLista();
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
            <p class="grade-topo__sub">Provas antigas, listas e materiais · ${esc(curso.nome)} · UEFS</p>
          </div>
        </div>
        <div class="grade-topo__dir">${botaoTemaHtml({ compacto: true })}</div>
      </header>
      <div class="grade-carregando">
        <div class="spinner"></div>
        <p>Carregando provas e materiais do acervo…</p>
      </div>`;
  }

  function renderErro(mensagem) {
    view.innerHTML = `
      <header class="grade-topo">
        <div class="grade-topo__esq">
          <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
          <div>
            <h1 class="grade-topo__titulo">Banco de Materiais</h1>
            <p class="grade-topo__sub">Provas antigas, listas e materiais · ${esc(curso.nome)} · UEFS</p>
          </div>
        </div>
        <div class="grade-topo__dir">${botaoTemaHtml({ compacto: true })}</div>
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
    const pastaNome = acervo?.pastaRaiz?.nome || 'Acervo';

    view.innerHTML = `
      <header class="grade-topo">
        <div class="grade-topo__esq">
          <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
          <div>
            <h1 class="grade-topo__titulo">Banco de Materiais</h1>
            <p class="grade-topo__sub">${esc(pastaNome)} · ${esc(curso.nome)} · UEFS</p>
          </div>
        </div>
        <div class="grade-topo__dir">
          ${botaoTemaHtml({ compacto: true })}
          <button type="button" class="btn" data-acao="atualizar" title="Atualizar lista de materiais">
            ${icone('atualizar')} <span class="ocultar-mobile">Atualizar</span>
          </button>
          <button type="button" class="btn btn--primary" data-acao="contribuir" title="Enviar materiais para o acervo">
            ${icone('upload')} <span>Enviar materiais</span>
          </button>
          <a href="${esc(pastaUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn--ghost" title="Abrir pasta no Google Drive">
            ${icone('externo')} <span class="ocultar-mobile">Drive</span>
          </a>
        </div>
      </header>

      <div class="mat-wrap">
        <p class="mat-aviso-colab">${icone('alerta')} <span><strong>Em manutenção:</strong> o envio de novos PDFs para o Google Drive está temporariamente indisponível enquanto ajustamos a integração de armazenamento. O envio de links e a consulta ao acervo continuam funcionando normalmente.</span></p>
        ${
          avisoConfig && !modoBanco
            ? `<p class="mat-aviso-colab">${icone('alerta')} <span>${esc(avisoConfig)}</span></p>`
            : ''
        }

        <section class="mat-filtros glass" aria-label="Filtros do acervo">
          <div class="mat-filtros__linha mat-filtros__linha--multi">
            <label class="busca mat-busca">
              ${icone('busca')}
              <span class="sr-only">Pesquisar materiais</span>
              <input type="search" id="mat-busca" class="input"
                     placeholder="Buscar por título, disciplina ou período (ex.: 2025.2)…"
                     value="${esc(filtros.busca)}" autocomplete="off" />
            </label>

            <div class="field">
              <span class="field__label">Cursos</span>
              <div class="mat-cursos-multi" id="mat-cursos-multi">
                <button type="button" class="select mat-cursos-multi__btn" id="mat-cursos-btn" aria-expanded="false">
                  <span id="mat-cursos-resumo"></span>
                </button>
                <div class="mat-cursos-multi__painel" id="mat-cursos-painel" hidden>
                  <div class="mat-cursos-multi__topo">
                    <input type="search" id="mat-cursos-busca" class="input input--sm" placeholder="Filtrar cursos…" autocomplete="off" />
                    <div class="mat-cursos-multi__atalhos">
                      <button type="button" class="btn btn--sm btn--ghost" data-acao="cursos-apenas-atual">Só ${esc(curso.nome)}</button>
                      <button type="button" class="btn btn--sm btn--ghost" data-acao="cursos-todos">Todos</button>
                    </div>
                  </div>
                  <div class="mat-cursos-multi__lista" id="mat-cursos-lista">
                    ${CURSOS_UEFS.map(
                      (c) => `
                        <label class="mat-cursos-multi__item" data-curso-nome="${esc(c.nome.toLowerCase())}">
                          <input type="checkbox" class="mat-curso-check" value="${esc(c.id)}" ${filtros.cursos.includes(c.id) ? 'checked' : ''} />
                          <span>${esc(c.nome)}</span>
                        </label>`
                    ).join('')}
                  </div>
                </div>
              </div>
            </div>

            <label class="field">
              <span class="field__label">Disciplina</span>
              <select id="mat-disciplina" class="select"></select>
            </label>

            <label class="field">
              <span class="field__label">Período</span>
              <input type="text" id="mat-periodo" class="input" placeholder="2025.2" value="${esc(filtros.periodo_letivo)}" maxlength="6" />
            </label>

            <label class="field">
              <span class="field__label">Unidade</span>
              <select id="mat-unidade" class="select">
                <option value="">Todas</option>
                ${UNIDADES_MATERIAIS.map(
                  (u) => `<option value="${esc(u.id)}" ${filtros.unidade === u.id ? 'selected' : ''}>${esc(u.nome)}</option>`
                ).join('')}
              </select>
            </label>
          </div>

          <div class="mat-filtros__abas">
            <button type="button" class="sug-chip ${filtros.status_categorizacao !== 'sem_categoria' ? 'is-ativo' : ''}" data-status-cat="todos">
              Todos
            </button>
            <button type="button" class="sug-chip sug-chip--alerta ${filtros.status_categorizacao === 'sem_categoria' ? 'is-ativo' : ''}" data-status-cat="sem_categoria" id="btn-sem-categoria">
              Sem categoria (ajude a classificar) <span class="sug-chip__qtd" id="qtd-sem-cat">0</span>
            </button>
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

        <p class="mat-aviso-colab">
          Acervo colaborativo mantido por estudantes (sem pré-aprovação). Caso algum material autoral não deva permanecer disponível, titulares podem usar <strong>Solicitar remoção</strong> no próprio arquivo.
        </p>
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

    const btnCursos = view.querySelector('#mat-cursos-btn');
    const painelCursos = view.querySelector('#mat-cursos-painel');
    const buscaCursos = view.querySelector('#mat-cursos-busca');

    function atualizarResumoCursos() {
      const elResumo = view.querySelector('#mat-cursos-resumo');
      if (!elResumo) return;
      if (!filtros.cursos.length) {
        elResumo.textContent = 'Todos os cursos';
      } else if (filtros.cursos.length === 1) {
        const achado = CURSOS_UEFS.find((c) => c.id === filtros.cursos[0]);
        elResumo.textContent = achado ? achado.nome : filtros.cursos[0];
      } else {
        elResumo.textContent = `${filtros.cursos.length} cursos selecionados`;
      }
      view.querySelectorAll('.mat-curso-check').forEach((chk) => {
        chk.checked = filtros.cursos.includes(chk.value);
      });
    }

    function aplicarSelecaoCursos() {
      atualizarResumoCursos();
      filtros.disciplina = '';
      if (modoBanco) carregar({ forcar: false });
      else {
        renderSelectDisciplinas();
        renderLista();
      }
    }

    btnCursos?.addEventListener('click', () => {
      if (!painelCursos) return;
      const abrir = painelCursos.hidden;
      painelCursos.hidden = !abrir;
      btnCursos.setAttribute('aria-expanded', String(abrir));
      if (abrir) buscaCursos?.focus();
    });

    buscaCursos?.addEventListener('input', () => {
      const q = buscaCursos.value.trim().toLowerCase();
      view.querySelectorAll('.mat-cursos-multi__item').forEach((itemEl) => {
        const nome = itemEl.dataset.cursoNome || '';
        itemEl.hidden = Boolean(q && !nome.includes(q));
      });
    });

    painelCursos?.addEventListener('change', (e) => {
      if (!e.target.classList.contains('mat-curso-check')) return;
      const selecionados = [...view.querySelectorAll('.mat-curso-check:checked')].map((c) => c.value);
      filtros.cursos = selecionados;
      aplicarSelecaoCursos();
    });

    painelCursos?.addEventListener('click', (e) => {
      const acao = e.target.closest('[data-acao]')?.dataset.acao;
      if (acao === 'cursos-apenas-atual') {
        filtros.cursos = [curso.id];
        aplicarSelecaoCursos();
      } else if (acao === 'cursos-todos') {
        filtros.cursos = [];
        aplicarSelecaoCursos();
      }
    });

    const aoClicarForaCursos = (e) => {
      const multi = view.querySelector('#mat-cursos-multi');
      if (painelCursos && !painelCursos.hidden && multi && !multi.contains(e.target)) {
        painelCursos.hidden = true;
        btnCursos?.setAttribute('aria-expanded', 'false');
      }
    };
    document.addEventListener('click', aoClicarForaCursos);

    atualizarResumoCursos();

    const selDisc = view.querySelector('#mat-disciplina');
    selDisc?.addEventListener('change', () => {
      filtros.disciplina = selDisc.value;
      renderLista();
    });

    const inputPer = view.querySelector('#mat-periodo');
    inputPer?.addEventListener(
      'input',
      debounce(() => {
        filtros.periodo_letivo = inputPer.value.trim();
        renderLista();
      }, 150)
    );

    const selUnidade = view.querySelector('#mat-unidade');
    selUnidade?.addEventListener('change', () => {
      filtros.unidade = selUnidade.value;
      renderLista();
    });

    atualizarOpcoesFiltros();
  }

  function atualizarOpcoesFiltros() {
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
    contEl.textContent = `${pluralizar(filtrados.length, 'arquivo')} em ${pluralizar(grupos.length, 'grupo')}${extra}`;
  }

  function renderLista() {
    if (!acervo) return;
    const filtrados = filtrarMateriais(acervo.itens, filtros);
    const contagens = contarPorCategoria(acervo.itens, filtros);
    const { gerais, grupos } = agruparPorDisciplina(filtrados);

    const qtdSemCat = acervo.itens.filter((i) => i.status_categorizacao === 'sem_categoria').length;
    const semCatBadge = view.querySelector('#qtd-sem-cat');
    if (semCatBadge) semCatBadge.textContent = String(qtdSemCat);

    view.querySelectorAll('[data-status-cat]').forEach((btn) => {
      const ativo = btn.dataset.statusCat === filtros.status_categorizacao;
      btn.classList.toggle('is-ativo', ativo);
    });

    const listaCategorias = modoBanco
      ? [{ id: 'todos', nome: 'Todos' }, ...CATEGORIAS_MATERIAIS]
      : CATEGORIAS_MATERIAL;

    const chipsEl = view.querySelector('#mat-chips');
    if (chipsEl) {
      chipsEl.innerHTML = listaCategorias
        .map((cat) => {
          const qtd =
            cat.id === 'todos'
              ? acervo.itens.length
              : modoBanco
                ? acervo.itens.filter((i) => i.categoria === cat.id).length
                : contagens[cat.id] ?? 0;
          const ativa = filtros.categoria === cat.id;
          return `
            <button type="button" class="sug-chip ${ativa ? 'is-ativo' : ''}"
                    data-categoria="${esc(cat.id)}"
                    aria-pressed="${ativa}"
                    ${qtd === 0 && !ativa ? 'disabled' : ''}>
              <span>${esc(cat.nome)}</span>
              <span class="sug-chip__qtd">${qtd}</span>
            </button>`;
        })
        .join('');
    }

    renderContador();

    const btnLimpar = view.querySelector('#mat-limpar');
    if (btnLimpar) btnLimpar.hidden = !haFiltrosMateriaisAtivos(filtros);

    const geraisEl = view.querySelector('#mat-gerais');
    if (geraisEl) {
      geraisEl.innerHTML = gerais.length
        ? `<section class="mat-gerais" aria-label="Materiais gerais">
            <span class="mat-gerais__label">${icone('pasta')} Geral</span>
            <div class="mat-gerais__lista">${gerais.map(htmlChipGeral).join('')}</div>
          </section>`
        : '';
    }

    const conteudoEl = view.querySelector('#mat-conteudo');
    if (!conteudoEl) return;

    if (!grupos.length && !gerais.length) {
      conteudoEl.innerHTML = `
        <div class="estado-vazio mat-vazio">
          ${icone('busca')}
          <strong>Nenhum material encontrado</strong>
          <span>Tente ajustar os filtros ou contribua enviando novos materiais para o acervo!</span>
          <button type="button" class="btn btn--primary btn--sm" data-acao="contribuir" style="margin-top:0.5rem">
            ${icone('upload')} Enviar materiais
          </button>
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
      </div>`;
  }

  function htmlCardArquivo(item) {
    const ehSemCat = item.status_categorizacao === 'sem_categoria';
    const detalhes = [
      item.periodo_letivo || item.periodo,
      item.unidade ? (item.unidade === 'geral' ? 'Geral' : `Unidade ${item.unidade}`) : '',
      item.tamanhoFormatado,
      EXIBIR_PROFESSOR && item.professor ? item.professor : '',
    ].filter(Boolean);

    return `
      <article class="mat-arq">
        <button type="button" class="mat-arq__corpo" data-acao="preview" data-id="${esc(item.id)}" title="Visualizar ${esc(item.nome)}">
          <span class="mat-arq__topo">
            <span class="mat-cat mat-cat--${esc(item.categoria)}">${esc(item.categoriaNome)}</span>
            ${ehSemCat ? '<span class="badge badge--gold">Sem categoria</span>' : ''}
            ${item.status_moderacao === 'reportado' ? '<span class="badge badge--danger">Reportado</span>' : ''}
            <span class="mat-arq__nome">${esc(item.nome)}</span>
          </span>
          ${detalhes.length ? `<span class="mat-arq__meta">${esc(detalhes.join(' · '))}</span>` : ''}
        </button>
        <div class="mat-arq__acoes">
          ${
            modoBanco
              ? `<button type="button" class="btn btn--sm btn--ghost" data-acao="categorizar" data-id="${esc(item.id)}" title="${ehSemCat ? 'Categorizar material' : 'Editar categoria'}">
                  ${icone('editar')} <span class="ocultar-mobile">${ehSemCat ? 'Categorizar' : 'Editar'}</span>
                </button>`
              : ''
          }
          <button type="button" class="btn btn--icon btn--sm" data-acao="preview" data-id="${esc(item.id)}" title="Visualizar arquivo">
            ${icone('olho')}
          </button>
          ${
            item.urlDownload
              ? `<a href="${esc(item.urlDownload)}" target="_blank" rel="noopener noreferrer" class="btn btn--icon btn--sm btn--ghost" title="Baixar arquivo">${icone('exportar')}</a>`
              : ''
          }
          ${
            modoBanco
              ? `<button type="button" class="btn btn--icon btn--sm btn--ghost" data-acao="reportar" data-id="${esc(item.id)}" title="Reportar / Solicitar remoção">${icone('alerta')}</button>`
              : ''
          }
        </div>
      </article>`;
  }

  view.addEventListener('click', async (e) => {
    const btnStatusCat = e.target.closest('[data-status-cat]');
    if (btnStatusCat) {
      filtros.status_categorizacao = btnStatusCat.dataset.statusCat;
      renderLista();
      return;
    }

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
        const discs = acervo ? opcoesDisciplina(acervo.itens).map((d) => d.valor) : [];
        if (fecharModal) fecharModal();
        fecharModal = abrirModalContribuir({
          disciplinas: discs,
          aoConcluir: () => carregar({ forcar: true }),
        });
        break;
      }
      case 'categorizar': {
        const item = itensPorId.get(alvo.dataset.id);
        if (!item) return;
        if (fecharModal) fecharModal();
        fecharModal = abrirModalCategorizarMaterial({
          item,
          aoSalvar: () => carregar({ forcar: true }),
        });
        break;
      }
      case 'reportar': {
        const item = itensPorId.get(alvo.dataset.id);
        if (!item) return;
        const ok = await confirmar({
          titulo: 'Solicitar remoção / Reportar material?',
          mensagem: `O arquivo "${item.nome}" será sinalizado para revisão por spam ou solicitação de titular autoral.`,
          textoConfirmar: 'Solicitar remoção',
          perigo: true,
        });
        if (!ok) break;
        try {
          await reportarMaterialBanco(item.id, 'Solicitação de remoção pelo usuário');
          toast('Solicitação registrada. Obrigado por avisar.', 'info');
          await carregar({ forcar: true });
        } catch (err) {
          toast(err.message || 'Não foi possível registrar o reporte.', 'warning');
        }
        break;
      }
      case 'atualizar':
      case 'recarregar':
        carregar({ forcar: true });
        break;
      case 'limpar-filtros': {
        Object.assign(filtros, criarFiltrosMateriais(curso.id));
        const input = view.querySelector('#mat-busca');
        const inputPer = view.querySelector('#mat-periodo');
        const selUn = view.querySelector('#mat-unidade');
        if (input) input.value = '';
        if (inputPer) inputPer.value = '';
        if (selUn) selUn.value = '';
        view.querySelectorAll('.mat-curso-check').forEach((chk) => {
          chk.checked = filtros.cursos.includes(chk.value);
        });
        const elResumo = view.querySelector('#mat-cursos-resumo');
        if (elResumo) elResumo.textContent = curso.nome;
        if (modoBanco) carregar({ forcar: false });
        else {
          renderSelectDisciplinas();
          renderLista();
        }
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
