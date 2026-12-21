import { esc, pluralizar } from '../../shared/dom.js';
import { icone } from '../../shared/icons.js';
import { botaoTemaHtml } from '../../shared/theme.js';
import { toast } from '../../shared/toast.js';
import { confirmar } from '../../shared/confirm.js';
import { cursoTemRecurso, obterCursoAtivo } from '../../core/cursos.js';
import { montarRecursoIndisponivel } from '../../shared/cursoEmAtualizacaoView.js';
import { carregarBaseAvaliacao } from './data/avaliacaoService.js';
import {
  carregarAbaOficialSalva,
  carregarEscalaFonte,
  salvarAbaOficial,
  salvarEscalaFonte,
} from './data/storage.js';
import { criarStoreAvaliacao } from './data/store.js';
import { analisarSincronizacaoParaFormulario } from './domain/syncGrade.js';
import { abrirPopoverCelula, fecharPopoverAtivo } from './components/popoverSeletor.js';
import { renderTabelaAvaliacao } from './components/tabelaAvaliacao.js';
import { abrirModalConfirmarEnvio } from './components/modalConfirmarEnvio.js';
import { abrirModalLimpar } from './components/modalLimpar.js';

/**
 * View principal da aplicação de Avaliação em Lote (estilo planilha).
 */
export async function montarAvaliacao(raiz) {
  const curso = obterCursoAtivo();
  if (!cursoTemRecurso(curso, 'avaliacao')) {
    montarRecursoIndisponivel(raiz, {
      curso,
      tituloFerramenta: 'Avaliação de Disciplinas',
      descricaoFerramenta: 'avaliação semestral',
      exclusivoEcomp: true,
    });
    return;
  }

  const view = document.createElement('div');
  view.className = 'aval';
  view.innerHTML = `
    <div class="grade-carregando">
      <div class="spinner"></div>
      <p>Carregando formulário de avaliação…</p>
    </div>`;
  raiz.appendChild(view);

  let base;
  try {
    base = await carregarBaseAvaliacao();
  } catch (erro) {
    view.innerHTML = `
      <div class="grade-carregando">
        ${icone('alerta')}
        <h1>Não foi possível carregar o formulário</h1>
        <p>${esc(erro.message)}</p>
        <div class="em-breve__acoes">
          <a href="#/" class="btn">${icone('voltar')} Voltar ao início</a>
          <button type="button" class="btn btn--primary" id="btn-tentar-aval">Tentar novamente</button>
        </div>
      </div>`;
    view.querySelector('#btn-tentar-aval')?.addEventListener('click', () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    return;
  }

  let abaOficial = carregarAbaOficialSalva(); // 'teoricas' | 'pbl'
  let escalaFonte = carregarEscalaFonte(); // 'normal' | 'media' | 'grande'

  const obterSchemaOficialAtivo = () =>
    abaOficial === 'pbl' ? base.schemaMi : base.schemaTeoricas;

  let schemaAtual = obterSchemaOficialAtivo();
  let store = criarStoreAvaliacao(schemaAtual, base);
  let cancelarAssinatura = null;
  let fecharModal = null;
  let mostrarErros = false;
  let abaMobile = 'todas';

  view.innerHTML = templateBase();
  aplicarEscalaFonte();

  function aplicarEscalaFonte() {
    view.dataset.fonte = escalaFonte;
    document.body.dataset.avalFonte = escalaFonte;
    view.querySelectorAll('[data-fonte-escala]').forEach((btn) => {
      const ativo = btn.dataset.fonteEscala === escalaFonte;
      btn.classList.toggle('is-ativo', ativo);
      btn.setAttribute('aria-pressed', String(ativo));
    });
  }

  const el = {
    subtitulo: view.querySelector('#aval-subtitulo'),
    bannerSemestre: view.querySelector('#aval-banner-semestre'),
    seletorForms: view.querySelector('#aval-seletor-forms'),
    syncBar: view.querySelector('#aval-sync-bar'),
    tabelaBox: view.querySelector('#aval-tabela-box'),
    resumoRodape: view.querySelector('#aval-resumo-rodape'),
    btnEnviar: view.querySelector('#btn-enviar-lote'),
    linkOriginal: view.querySelector('#aval-link-original'),
  };

  function ativarSchema(novoSchema) {
    fecharPopoverAtivo();
    schemaAtual = novoSchema;
    cancelarAssinatura?.();
    store = criarStoreAvaliacao(schemaAtual, base);
    cancelarAssinatura = store.assinar(renderTudo);
    mostrarErros = false;
    abaMobile = 'todas';
    renderTudo();
  }

  function renderTopoEInfo() {
    el.subtitulo.textContent = schemaAtual.titulo;
    if (el.linkOriginal) {
      el.linkOriginal.href = schemaAtual.urlViewForm || '#';
      el.linkOriginal.hidden = !schemaAtual.urlViewForm;
    }

    const sem = schemaAtual.semestre || base.schemaTeoricas.semestre || '2026.2';
    el.bannerSemestre.innerHTML = `
      <div class="aval-semestre-aviso">
        <span class="aval-semestre-pill">SEMESTRE ${esc(sem)}</span>
        <span class="aval-semestre-texto">
          <strong>Formulários oficiais da CPA@ECOMP para ${esc(sem)}.</strong>
          Cada semestre utiliza links próprios (Disciplinas Teóricas e PBL/MI são formulários separados).
        </span>
      </div>`;

    const syncTeor = analisarSincronizacaoParaFormulario(base.schemaTeoricas, base);
    const syncMi = analisarSincronizacaoParaFormulario(base.schemaMi, base);

    el.seletorForms.innerHTML = `
      <div class="aval-form-tabs" role="tablist" aria-label="Formulários oficiais de 2026.2">
        <button type="button" role="tab"
                class="aval-form-tab ${abaOficial === 'teoricas' ? 'is-ativo' : ''}"
                data-form-aba="teoricas"
                aria-selected="${abaOficial === 'teoricas'}">
          ${icone('livro')}
          <span>Disciplinas Teóricas</span>
          ${syncTeor.compativeis.length ? `<span class="aval-form-tab__qtd">${syncTeor.compativeis.length}</span>` : ''}
        </button>
        <button type="button" role="tab"
                class="aval-form-tab ${abaOficial === 'pbl' ? 'is-ativo' : ''}"
                data-form-aba="pbl"
                aria-selected="${abaOficial === 'pbl'}">
          ${icone('chip')}
          <span>PBL / Módulo Integrador (MI)</span>
          ${syncMi.compativeis.length ? `<span class="aval-form-tab__qtd">${syncMi.compativeis.length}</span>` : ''}
        </button>
      </div>`;

    const sync = store.reanalisarSync();
    const ignoradasTxt = sync.ignoradas.length
      ? ` · Não pertencem a este formulário (${abaOficial === 'pbl' ? 'teóricas/outros' : 'PBL/MI/estágio/outros'}): ${sync.ignoradas.map((i) => i.codigo).join(', ')}`
      : '';

    const rotuloCompat =
      abaOficial === 'pbl'
        ? pluralizar(sync.compativeis.length, 'componente PBL/MI encontrado', 'componentes PBL/MI encontrados')
        : pluralizar(sync.compativeis.length, 'disciplina compatível encontrada', 'disciplinas compatíveis encontradas');

    if (sync.compativeis.length > 0) {
      el.syncBar.innerHTML = `
        <div class="aval-sync">
          <div class="aval-sync__texto">
            ${icone('check')}
            <span>
              <strong>${rotuloCompat}</strong> na sua Grade Semestral
              <small>${esc(ignoradasTxt)}</small>
            </span>
          </div>
          <button type="button" class="btn btn--sm btn--outline-brand" data-acao="sincronizar-grade">
            ${icone('atualizar')} Sincronizar da Grade
          </button>
        </div>`;
    } else {
      el.syncBar.innerHTML = `
        <div class="aval-sync aval-sync--vazio">
          <div class="aval-sync__texto">
            ${icone('livro')}
            <span>
              Quer puxar suas matérias e ${abaOficial === 'pbl' ? 'tutores' : 'professores'} automaticamente?
              <a href="#/grade" class="sync-link">Monte sua Grade Semestral ${icone('seta')}</a> ou adicione manualmente ao lado.
            </span>
          </div>
        </div>`;
    }
  }

  function renderRodape() {
    const colunas = store.obterColunas();
    const pendentes = colunas.filter((c) => c.statusEnvio !== 'enviado');
    const enviadas = colunas.length - pendentes.length;
    const prontas = pendentes.filter((c) => store.progressoColuna(c).completa).length;
    const semValidar = pendentes.filter((c) => !c.validada).length;

    let texto;
    if (!colunas.length) {
      texto = 'Adicione ao menos uma disciplina para preencher.';
    } else if (!pendentes.length) {
      texto = `Todas as ${colunas.length} avaliações já foram enviadas!`;
    } else {
      const partes = [
        `<strong>${prontas}/${pendentes.length}</strong> ${pendentes.length === 1 ? 'disciplina completa' : 'disciplinas completas'}`,
      ];
      if (semValidar > 0) partes.push(`${semValidar} para validar professor`);
      if (enviadas > 0) partes.push(`${enviadas} já enviada(s)`);
      texto = partes.join(' · ');
    }

    el.resumoRodape.innerHTML = texto;
    el.btnEnviar.disabled = colunas.length === 0;
  }

  function renderTudo() {
    renderTopoEInfo();
    renderTabelaAvaliacao(el.tabelaBox, store, { mostrarErros, abaMobile });
    renderRodape();
  }

  function avisarJaEnviado(total) {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal modal--sm';
    dialog.setAttribute('aria-labelledby', 'aval-ja-enviado-titulo');
    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="aval-ja-enviado-titulo" style="display:flex;align-items:center;gap:0.45rem;">${icone('check', 'icone-titulo')} Formulário já enviado</h2>
          <p class="modal__subtitle">
            Você já enviou este formulário para todas as ${pluralizar(total, 'disciplina', 'disciplinas')} da tabela.
          </p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-fechar-aviso aria-label="Fechar">${icone('x')}</button>
      </div>
      <div class="modal__body">
        <p style="font-size: 0.88rem; line-height: 1.5; color: var(--text-soft);">
          Para avaliar outra matéria ou reenviar alguma coluna, adicione uma nova disciplina ou clique no ícone de reabrir na coluna desejada.
        </p>
      </div>
      <div class="modal__footer">
        <button type="button" class="btn btn--primary" data-fechar-aviso>Entendi</button>
      </div>`;

    document.body.appendChild(dialog);
    const fechar = () => dialog.close();
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('[data-fechar-aviso]')) fechar();
    });
    dialog.addEventListener('close', () => dialog.remove());
    dialog.showModal();
    dialog.querySelector('.btn--primary')?.focus();
  }

  function abrirEnvio() {
    const todas = store.obterColunas();
    if (!todas.length) {
      toast('Adicione ao menos uma disciplina antes de enviar.', 'info');
      return;
    }

    const colunas = todas.filter((c) => c.statusEnvio !== 'enviado');
    if (!colunas.length) {
      toast('Você já enviou o formulário para todas as disciplinas da tabela.', 'info', 4000);
      avisarJaEnviado(todas.length);
      return;
    }

    const invalidas = colunas
      .map((c, idx) => ({
        col: c,
        titulo: store.tituloColuna(c, idx),
        prog: store.progressoColuna(c),
      }))
      .filter((x) => !x.prog.completa);

    if (invalidas.length) {
      mostrarErros = true;
      const primeira = invalidas[0];
      abaMobile = primeira.col.id;
      renderTudo();

      const falta = primeira.prog.faltantes[0];
      toast(
        `Preencha ${falta.rotulo} em ${primeira.titulo} antes de enviar (${invalidas.length} ${invalidas.length === 1 ? 'disciplina incompleta' : 'disciplinas incompletas'}).`,
        'warning',
        5000
      );

      const celEl = view.querySelector(
        `[data-celula="${CSS.escape(`${primeira.col.id}::${falta.entryId}`)}"]`
      );
      celEl?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      return;
    }

    if (fecharModal) fecharModal();
    fecharModal = abrirModalConfirmarEnvio({
      store,
      aoConcluir(resultados) {
        const erros = resultados.filter((r) => !r.ok).length;
        if (!erros) {
          toast(`${pluralizar(resultados.length, 'avaliação enviada', 'avaliações enviadas')} com sucesso!`, 'success', 4500);
        } else {
          toast(`${resultados.length - erros} enviada(s), ${erros} falharam.`, 'warning', 4500);
        }
      },
    });
  }

  view.addEventListener('click', async (e) => {
    const btnEscala = e.target.closest('[data-escala-alvo]');
    if (btnEscala) {
      const alvo = btnEscala.dataset.escalaAlvo;
      const entryId = btnEscala.dataset.entry;
      const valor = btnEscala.dataset.valor;
      if (alvo === '__TODAS__') {
        const atual = store.resumoEmTodas(entryId, 'scale');
        const novo = atual.estado === 'uniforme' && atual.valor === valor ? '' : valor;
        store.aplicarEmTodasColunas(entryId, novo);
      } else {
        const col = store.obterColuna(alvo);
        if (!col || col.statusEnvio === 'enviado') return;
        const novo = col.respostas[entryId] === valor ? '' : valor;
        store.definirResposta(alvo, entryId, novo);
      }
      return;
    }

    const btnPop = e.target.closest('[data-abrir-popover]');
    if (btnPop) {
      const alvo = btnPop.dataset.abrirPopover;
      const entryId = btnPop.dataset.entry;
      const pergunta = schemaAtual.perguntas.find((p) => p.entryId === entryId);
      if (!pergunta) return;

      const ehTodas = alvo === '__TODAS__';
      const col = ehTodas ? null : store.obterColuna(alvo);
      if (!ehTodas && (!col || col.statusEnvio === 'enviado')) return;

      const resumoTodas = ehTodas ? store.resumoEmTodas(entryId, pergunta.tipo) : null;
      const valorAtual = ehTodas
        ? resumoTodas.estado === 'uniforme'
          ? resumoTodas.valor
          : pergunta.tipo === 'checkbox'
            ? []
            : ''
        : col.respostas[entryId];

      const outroAtual = ehTodas ? '' : col.outroTextos?.[entryId] ?? '';
      const escopo = ehTodas
        ? 'Aplicar a todas as disciplinas'
        : store.tituloColuna(col, store.obterColunas().findIndex((c) => c.id === col.id));

      abrirPopoverCelula({
        ancoraEl: btnPop,
        pergunta,
        valorAtual,
        outroTextoAtual: outroAtual,
        tituloEscopo: escopo,
        aoSelecionar(novoValor, novoOutro) {
          if (ehTodas) {
            store.aplicarEmTodasColunas(entryId, novoValor, novoOutro);
          } else {
            store.definirResposta(alvo, entryId, novoValor, novoOutro);
          }
        },
      });
      return;
    }

    const btnFonte = e.target.closest('[data-fonte-escala]');
    if (btnFonte) {
      escalaFonte = btnFonte.dataset.fonteEscala;
      salvarEscalaFonte(escalaFonte);
      aplicarEscalaFonte();
      return;
    }

    const tabForm = e.target.closest('[data-form-aba]');
    if (tabForm) {
      const novaAba = tabForm.dataset.formAba === 'pbl' ? 'pbl' : 'teoricas';
      if (novaAba !== abaOficial) {
        abaOficial = novaAba;
        salvarAbaOficial(abaOficial);
        ativarSchema(obterSchemaOficialAtivo());
      }
      return;
    }

    const tabMob = e.target.closest('[data-aval-tab]');
    if (tabMob) {
      fecharPopoverAtivo();
      abaMobile = tabMob.dataset.avalTab;
      renderTabelaAvaliacao(el.tabelaBox, store, { mostrarErros, abaMobile });
      return;
    }

    const acaoBtn = e.target.closest('[data-acao]');
    if (!acaoBtn) return;
    const { acao, col: colId } = acaoBtn.dataset;

    switch (acao) {
      case 'add-coluna': {
        const novoId = store.adicionarColuna();
        abaMobile = novoId;
        renderTudo();
        const wrap = view.querySelector('.aval-tabela-wrap');
        if (wrap) {
          wrap.scrollTo({ left: wrap.scrollWidth, behavior: 'smooth' });
        }
        break;
      }
      case 'duplicar-col': {
        const copiaId = store.duplicarColuna(colId);
        if (copiaId) {
          abaMobile = copiaId;
          toast('Coluna duplicada — selecione o outro professor', 'info');
        }
        break;
      }
      case 'remover-col': {
        const col = store.obterColuna(colId);
        if (!col) return;
        const ok = await confirmar({
          titulo: `Remover ${store.tituloColuna(col)}?`,
          mensagem: 'Esta disciplina e as respostas preenchidas nesta coluna serão removidas da tabela.',
          textoConfirmar: 'Remover',
          perigo: true,
        });
        if (ok) {
          if (abaMobile === colId) abaMobile = 'todas';
          store.removerColuna(colId);
        }
        break;
      }
      case 'toggle-validar':
        store.alternarValidacao(colId);
        break;
      case 'validar-todas':
        store.validarTodasColunas();
        toast('Todas as disciplinas marcadas como validadas', 'success', 2200);
        break;
      case 'reabrir-col':
        store.reabrirParaNovoEnvio(colId);
        toast('Coluna reaberta para edição e novo envio', 'info');
        break;
      case 'sincronizar-grade': {
        const res = store.sincronizarComGrade();
        if (res.adicionadas > 0 && res.removidas > 0) {
          toast('Tabela atualizada com as disciplinas da sua Grade Semestral', 'success');
        } else if (res.adicionadas > 0) {
          toast(`${pluralizar(res.adicionadas, 'disciplina adicionada', 'disciplinas adicionadas')} da sua Grade`, 'success');
        } else if (res.removidas > 0) {
          toast('Disciplinas fora da sua Grade Semestral foram removidas', 'info');
        } else {
          toast(
            abaOficial === 'pbl'
              ? 'A tabela já está sincronizada com seus componentes PBL/MI da Grade'
              : 'A tabela já está sincronizada com suas disciplinas da Grade',
            'info'
          );
        }
        break;
      }
      case 'limpar-respostas': {
        const escolha = await abrirModalLimpar();
        if (escolha === 'respostas') {
          mostrarErros = false;
          store.limparRespostas();
          toast('Respostas limpas', 'info');
        } else if (escolha === 'tudo') {
          mostrarErros = false;
          abaMobile = store.limparTudo();
          toast('Disciplinas e respostas limpas', 'info');
        }
        break;
      }
      case 'enviar-lote':
        abrirEnvio();
        break;
    }
  });

  cancelarAssinatura = store.assinar(renderTudo);
  renderTudo();

  if (store.foiSincronizadaAutomaticamente) {
    toast(
      `${pluralizar(store.obterColunas().length, 'disciplina sincronizada', 'disciplinas sincronizadas')} da sua Grade — confira os professores`,
      'info',
      3800
    );
  }

  return () => {
    fecharPopoverAtivo();
    delete document.body.dataset.avalFonte;
    cancelarAssinatura?.();
    if (fecharModal) fecharModal();
  };
}

function templateBase() {
  return `
    <header class="grade-topo">
      <div class="grade-topo__esq">
        <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
        <div>
          <h1 class="grade-topo__titulo">
            Avaliação de Disciplinas
            <span class="badge badge--uefs aval-topo-sem">2026.2</span>
          </h1>
          <p class="grade-topo__sub" id="aval-subtitulo">Engenharia de Computação · UEFS</p>
        </div>
      </div>
      <div class="grade-topo__dir">
        <div class="aval-fonte-ctrl" role="group" aria-label="Tamanho da letra">
          <span class="aval-fonte-ctrl__label ocultar-mobile">Fonte</span>
          <button type="button" class="aval-fonte-btn" data-fonte-escala="normal" title="Tamanho padrão" aria-pressed="true">A</button>
          <button type="button" class="aval-fonte-btn aval-fonte-btn--m" data-fonte-escala="media" title="Fonte média" aria-pressed="false">A+</button>
          <button type="button" class="aval-fonte-btn aval-fonte-btn--g" data-fonte-escala="grande" title="Fonte grande" aria-pressed="false">A++</button>
        </div>
        ${botaoTemaHtml({ compacto: true })}
        <button type="button" class="btn btn--primary" id="btn-enviar-lote" data-acao="enviar-lote">
          ${icone('check')} <span>Confirmar e enviar</span>
        </button>
      </div>
    </header>

    <div class="aval-conteudo">
      <div id="aval-banner-semestre"></div>
      <div id="aval-seletor-forms"></div>

      <div class="aval-barra">
        <div id="aval-sync-bar" class="aval-barra__sync"></div>
        <div class="aval-barra__acoes">
          <button type="button" class="btn btn--sm btn--outline-brand" data-acao="add-coluna">
            ${icone('mais')} Adicionar disciplina
          </button>
          <button type="button" class="btn btn--sm" data-acao="validar-todas" title="Marcar todas as colunas como validadas">
            ${icone('check')} <span class="ocultar-mobile">Validar todas</span>
          </button>
          <button type="button" class="btn btn--sm btn--ghost btn--danger" data-acao="limpar-respostas" title="Limpar respostas ou disciplinas">
            ${icone('lixeira')} <span class="ocultar-mobile">Limpar</span>
          </button>
        </div>
      </div>

      <div class="aval-tabela-card" id="aval-tabela-box"></div>
    </div>

    <footer class="aval-rodape">
      <div class="aval-rodape__info" id="aval-resumo-rodape"></div>
      <div class="aval-rodape__acoes">
        <a href="https://docs.google.com/forms/d/e/1FAIpQLSdMGpnK7S5yQ9-BmEwBiahcYzvALwc3RHR5Wp-n-hEa_MINQA/viewform" id="aval-link-original" target="_blank" rel="noopener noreferrer" class="btn btn--sm btn--ghost ocultar-mobile">
          ${icone('externo')} Ver formulário original
        </a>
        <button type="button" class="btn btn--primary" data-acao="enviar-lote">
          ${icone('check')} Confirmar e enviar tudo
        </button>
      </div>
    </footer>
  `;
}
