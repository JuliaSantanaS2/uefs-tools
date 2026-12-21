import { esc } from '../../shared/dom.js';
import { icone } from '../../shared/icons.js';
import { botaoTemaHtml } from '../../shared/theme.js';
import { toast } from '../../shared/toast.js';
import { confirmar } from '../../shared/confirm.js';
import { cursoTemRecurso, obterCursoAtivo } from '../../core/cursos.js';
import { montarRecursoIndisponivel } from '../../shared/cursoEmAtualizacaoView.js';
import { carregarCurriculo } from './data/curriculoService.js';
import { criarStoreGraduacao } from './data/store.js';
import { calcularProgressoCurso } from './domain/semestres.js';
import { ARVORE_W, renderArvoreView } from './components/arvoreView.js';
import { renderColunasView } from './components/colunasView.js';
import { abrirModalDisciplina } from './components/modalDisciplina.js';
import { abrirModalNovoSemestre } from './components/modalNovoSemestre.js';
import { abrirModalOutroCursoGrad } from './components/modalOutroCursoGrad.js';
import { abrirModalExportarGraduacao } from './export/pdfExporter.js';

const CHAVE_ABA = 'ecomp-tools:graduacao:aba';

export async function montarGraduacao(raiz) {
  const curso = obterCursoAtivo();
  if (!cursoTemRecurso(curso, 'graduacao')) {
    montarRecursoIndisponivel(raiz, {
      curso,
      tituloFerramenta: 'Organizador da Graduação',
      descricaoFerramenta: 'currículo e árvore de dependências',
    });
    return;
  }

  const view = document.createElement('div');
  view.className = 'grad';
  view.innerHTML = `
    <div class="grade-carregando">
      <div class="spinner"></div>
      <p>Carregando currículo de Engenharia de Computação…</p>
    </div>`;
  raiz.appendChild(view);

  let dados;
  try {
    dados = await carregarCurriculo();
  } catch (erro) {
    view.innerHTML = `
      <div class="grade-carregando">
        ${icone('alerta')}
        <h1>Não foi possível carregar o currículo</h1>
        <p>${esc(erro.message)}</p>
        <div class="em-breve__acoes">
          <a href="#/" class="btn">${icone('voltar')} Voltar ao início</a>
          <button type="button" class="btn btn--primary" id="btn-tentar-grad">Tentar novamente</button>
        </div>
      </div>`;
    view.querySelector('#btn-tentar-grad')?.addEventListener('click', () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    return;
  }

  const store = criarStoreGraduacao(dados.curriculo);
  let abaAtual = localStorage.getItem(CHAVE_ABA) === 'colunas' ? 'colunas' : 'arvore';
  let zoomArvore = calcularZoomAjustado();
  let fecharModal = null;

  view.innerHTML = templateBase(dados.curriculo);

  const el = {
    conteudo: view.querySelector('#grad-conteudo'),
    progresso: view.querySelector('#grad-progresso'),
    controlesArvore: view.querySelector('#grad-controles-arvore'),
    controlesColunas: view.querySelector('#grad-controles-colunas'),
    zoomLabel: view.querySelector('#grad-zoom-label'),
  };

  function calcularZoomAjustado() {
    const larguraDisp = Math.max(320, window.innerWidth - 56);
    const ideal = Math.min(1, larguraDisp / ARVORE_W);
    return Math.max(0.55, Math.round(ideal * 100) / 100);
  }

  function atualizarAbas() {
    view.querySelectorAll('[data-aba-grad]').forEach((btn) => {
      const ativa = btn.dataset.abaGrad === abaAtual;
      btn.classList.toggle('is-ativa', ativa);
      btn.setAttribute('aria-selected', String(ativa));
    });
    el.controlesArvore.hidden = abaAtual !== 'arvore';
    el.controlesColunas.hidden = abaAtual !== 'colunas';
  }

  function renderProgresso() {
    const { status, personalizacoes } = store.obterEstado();
    const p = calcularProgressoCurso(store.componentes, status, personalizacoes);
    el.progresso.innerHTML = `
      <span class="grad-stat grad-stat--concluida">
        <i class="grad-stat__dot"></i>
        <strong>${p.chConcluida}h</strong> concluídas (${p.pctTotal}%)
      </span>
      <span class="grad-stat grad-stat--cursando">
        <i class="grad-stat__dot"></i>
        <strong>${p.chCursando}h</strong> cursando
      </span>
      <span class="grad-stat">
        MI+MO+DO: <strong>${p.pctMiMoDo}%</strong>
      </span>
      <span class="grad-stat grad-stat--muted">
        ${p.concluidas}/${p.totalComponentes} componentes
      </span>
      ${
        p.extrasTotal > 0
          ? `<span class="grad-stat grad-stat--extra" title="${p.extrasConcluidas} concluída(s) · ${p.extrasCursando} cursando">
              + <strong>${p.extrasTotal}</strong> outro curso (${p.chExtrasTotal}h)
            </span>`
          : ''
      }`;
  }

  function renderCorpo() {
    atualizarAbas();
    renderProgresso();
    el.zoomLabel.textContent = `${Math.round(zoomArvore * 100)}%`;

    if (abaAtual === 'arvore') {
      renderArvoreView(el.conteudo, store, {
        zoom: zoomArvore,
        aoSelecionarCard: abrirEditor,
      });
    } else {
      renderColunasView(el.conteudo, store, {
        aoSelecionarCard: abrirEditor,
        aoMover: moverDisciplina,
        aoMarcarSemestre: marcarSemestreInteiro,
        aoRemoverSemestre: excluirSemestreExtra,
      });
    }
  }

  function abrirEditor(id) {
    if (fecharModal) fecharModal();
    fecharModal = abrirModalDisciplina({
      id,
      store,
      catalogoOptativas: dados.catalogoOptativas,
    });
  }

  function moverDisciplina(id, destino) {
    const comp = store.obterComponente(id);
    const res = store.mover(id, destino);
    if (!res.ok) {
      toast(res.motivo, 'warning', 4800);
      return;
    }
    if (!res.semAlteracao && comp) {
      const rotuloDest = destino
        ? store.obterEstado().semestres.find((s) => s.id === String(destino))?.rotuloLongo ?? destino
        : 'Disciplinas Pendentes';
      toast(`${comp.codigoExibicao} movida para ${rotuloDest}`, 'success');
    }
  }

  function marcarSemestreInteiro(semId, novoStatus) {
    const semObj = store.obterEstado().semestres.find((s) => s.id === String(semId));
    const nomeSem = semObj?.rotuloLongo ?? semId;
    const res = store.marcarSemestre(semId, novoStatus);
    if (!res.ok) {
      toast(res.motivo, 'warning', 4500);
      return;
    }
    const rotulo = novoStatus === 'concluida' ? 'concluídas' : 'em curso';
    if (res.bloqueadas?.length) {
      toast(`${nomeSem} atualizado (${res.bloqueadas.length} bloqueada(s) por pré-requisito)`, 'warning', 4200);
    } else {
      toast(`Disciplinas de ${nomeSem} marcadas como ${rotulo}`, 'success');
    }
  }

  async function excluirSemestreExtra(semId) {
    const res = store.removerSemestre(semId);
    if (res.ok) {
      toast(`${res.rotulo} excluído`, 'info');
      return;
    }
    if (res.precisaConfirmar) {
      const ok = await confirmar({
        titulo: `Excluir ${res.rotulo}?`,
        mensagem: `Há ${res.quantidade} disciplina(s) neste semestre. Ao excluí-lo, elas serão movidas para Disciplinas pendentes.`,
        textoConfirmar: 'Excluir semestre',
        perigo: true,
      });
      if (!ok) return;
      const confirmado = store.removerSemestre(semId, { moverParaPendentes: true });
      if (confirmado.ok) toast(`${confirmado.rotulo} excluído`, 'info');
      else toast(confirmado.motivo, 'warning', 4500);
      return;
    }
    toast(res.motivo, 'warning', 4800);
  }

  async function restaurarTudo() {
    const ok = await confirmar({
      titulo: 'Restaurar fluxograma padrão?',
      mensagem: 'Todas as movimentações de semestres, status, optativas escolhidas e disciplinas de outro curso serão removidas, voltando ao padrão da Resolução 073/2023.',
      textoConfirmar: 'Restaurar padrão',
      perigo: true,
    });
    if (ok) {
      store.restaurarPadrao();
      toast('Fluxograma restaurado ao padrão', 'info');
    }
  }

  view.addEventListener('click', (e) => {
    const btnAba = e.target.closest('[data-aba-grad]');
    if (btnAba) {
      abaAtual = btnAba.dataset.abaGrad;
      localStorage.setItem(CHAVE_ABA, abaAtual);
      renderCorpo();
      return;
    }

    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    switch (acao) {
      case 'zoom-menos':
        zoomArvore = Math.max(0.5, Math.round((zoomArvore - 0.1) * 100) / 100);
        renderCorpo();
        break;
      case 'zoom-mais':
        zoomArvore = Math.min(1.3, Math.round((zoomArvore + 0.1) * 100) / 100);
        renderCorpo();
        break;
      case 'zoom-ajustar':
        zoomArvore = calcularZoomAjustado();
        renderCorpo();
        break;
      case 'add-semestre':
        if (fecharModal) fecharModal();
        fecharModal = abrirModalNovoSemestre({ store });
        break;
      case 'add-outro-curso-grad':
        if (fecharModal) fecharModal();
        fecharModal = abrirModalOutroCursoGrad({ store });
        break;
      case 'restaurar':
        restaurarTudo();
        break;
      case 'exportar-pdf':
        if (fecharModal) fecharModal();
        fecharModal = abrirModalExportarGraduacao({ store, abaAtual });
        break;
    }
  });

  const cancelarAssinatura = store.assinar(renderCorpo);
  renderCorpo();

  return () => {
    cancelarAssinatura();
    if (fecharModal) fecharModal();
  };
}

function templateBase(curriculo) {
  return `
    <header class="grade-topo">
      <div class="grade-topo__esq">
        <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
        <div>
          <h1 class="grade-topo__titulo">Organizador da Graduação</h1>
          <p class="grade-topo__sub">${esc(curriculo.curso)} · ${esc(curriculo.instituicao)} · ${esc(curriculo.resolucao)}</p>
        </div>
      </div>
      <div class="grade-topo__dir">
        ${botaoTemaHtml({ compacto: true })}
        <button type="button" class="btn btn--primary" data-acao="exportar-pdf">
          ${icone('documento')} <span>Exportar PDF</span>
        </button>
      </div>
    </header>

    <div class="grad-barra">
      <div class="grad-tabs" role="tablist" aria-label="Modo de visualização">
        <button type="button" role="tab" class="grad-tab is-ativa" data-aba-grad="arvore" aria-selected="true">
          ${icone('arvore')} Árvore de Dependências
        </button>
        <button type="button" role="tab" class="grad-tab" data-aba-grad="colunas" aria-selected="false">
          ${icone('colunas')} Planejamento por Semestres
        </button>
      </div>

      <div class="grad-progresso" id="grad-progresso"></div>

      <div class="grad-ferramentas">
        <div class="grad-zoom" id="grad-controles-arvore">
          <button type="button" class="btn btn--sm btn--icon" data-acao="zoom-menos" title="Diminuir zoom">−</button>
          <button type="button" class="btn btn--sm" data-acao="zoom-ajustar" id="grad-zoom-label" title="Ajustar à tela">100%</button>
          <button type="button" class="btn btn--sm btn--icon" data-acao="zoom-mais" title="Aumentar zoom">+</button>
        </div>
        <button type="button" class="btn btn--sm btn--outline-brand" data-acao="add-outro-curso-grad" title="Adicionar disciplina cursada em outro curso">
          ${icone('mais')} <span>Outro curso</span>
        </button>
        <div class="grad-col-acoes" id="grad-controles-colunas" hidden>
          <button type="button" class="btn btn--sm" data-acao="add-semestre">${icone('mais')} Semestre</button>
        </div>
        <button type="button" class="btn btn--sm btn--ghost" data-acao="restaurar" title="Restaurar plano padrão do fluxograma">
          ${icone('trocar')} <span class="ocultar-mobile">Restaurar</span>
        </button>
      </div>
    </div>

    <div class="grad-conteudo" id="grad-conteudo"></div>

    <footer class="grad-rodape">
      <span>
        Árvore de dependências baseada no projeto de
        <a href="https://github.com/julipinto/ECOMP_dependecy_tree" target="_blank" rel="noopener noreferrer">
          Juliana Pinto (julipinto/ECOMP_dependecy_tree) ${icone('externo')}
        </a>
      </span>
    </footer>
  `;
}
