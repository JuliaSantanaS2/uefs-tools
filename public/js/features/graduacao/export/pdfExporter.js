import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { calcularProgressoCurso } from '../domain/semestres.js';
import { gerarMarkupArvore, gerarMarkupExtrasArvore } from '../components/arvoreView.js';
import { gerarMarkupColunas } from '../components/colunasView.js';

const ID_PRINT = 'area-impressao-graduacao';

/**
 * Abre um modal simples para o usuário escolher se quer exportar em PDF
 * a Árvore de Dependências, o Planejamento por Semestres ou ambos.
 */
export function abrirModalExportarGraduacao({ store, abaAtual }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--sm';
  dialog.setAttribute('aria-labelledby', 'exp-grad-titulo');
  document.body.appendChild(dialog);

  dialog.innerHTML = `
    <div class="modal__header">
      <div>
        <h2 class="modal__title" id="exp-grad-titulo">${icone('documento', 'icone-titulo')} Exportar graduação em PDF</h2>
        <p class="modal__subtitle">Escolha o que deseja incluir na folha em paisagem (A4).</p>
      </div>
      <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
    </div>
    <div class="modal__body grad-exp-opcoes">
      <button type="button" class="grad-exp-btn ${abaAtual === 'arvore' ? 'is-sugerida' : ''}" data-modo="arvore">
        <strong>Árvore de Dependências</strong>
        <span>Diagrama completo com setas, optativas escolhidas e cores de status.</span>
      </button>
      <button type="button" class="grad-exp-btn ${abaAtual === 'colunas' ? 'is-sugerida' : ''}" data-modo="colunas">
        <strong>Planejamento por Semestres</strong>
        <span>${store.obterEstado().semestres.length} semestres planejados, totais de carga horária e pendentes.</span>
      </button>
      <button type="button" class="grad-exp-btn" data-modo="ambos">
        <strong>Completo (Árvore + Semestres)</strong>
        <span>Gera 2 páginas em paisagem com as duas visualizações sincronizadas.</span>
      </button>
      <p class="export-card__dica">Na janela de impressão, selecione <strong>Salvar como PDF</strong> e orientação <strong>Paisagem</strong>.</p>
    </div>`;

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }
    const btn = e.target.closest('[data-modo]');
    if (btn) {
      const modo = btn.dataset.modo;
      dialog.close();
      exportarGraduacaoPdf(store, modo);
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  return () => dialog.open && dialog.close();
}

export function exportarGraduacaoPdf(store, modo = 'ambos') {
  removerFolha();

  const folha = document.createElement('section');
  folha.id = ID_PRINT;
  folha.className = 'print-grad-sheet';
  folha.innerHTML = montarHtmlImpressaoGraduacao(store, modo);
  document.body.appendChild(folha);

  const limpar = () => {
    removerFolha();
    window.removeEventListener('afterprint', limpar);
  };
  window.addEventListener('afterprint', limpar, { once: true });

  requestAnimationFrame(() => window.print());
}

function removerFolha() {
  document.getElementById(ID_PRINT)?.remove();
}

export function montarHtmlImpressaoGraduacao(store, modo = 'ambos') {
  const { status, personalizacoes } = store.obterEstado();
  const componentes = store.obterComponentesResolvidos();
  const extras = componentes.filter((c) => c.externa);
  const prog = calcularProgressoCurso(store.componentes, status, personalizacoes);
  const geradoEm = new Date().toLocaleDateString('pt-BR');

  const subtituloCurso = [
    store.curriculo.curso,
    store.curriculo.instituicao,
    store.curriculo.resolucao || store.curriculo.ppc,
  ]
    .filter(Boolean)
    .join(' · ');

  const cabecalho = (subtitulo) => `
    <header class="print-topo">
      <div>
        <h1 class="print-topo__titulo">Organizador da Graduação — ${esc(subtitulo)}</h1>
        <p class="print-topo__sub">${esc(subtituloCurso)}</p>
      </div>
      <div class="print-topo__meta">
        <span>Concluídas: ${prog.chConcluida}h (${prog.pctTotal}%)</span>
        <span>Cursando: ${prog.chCursando}h</span>
        ${prog.totalMiMoDo > 0 ? `<span>MI+MO+DO: ${prog.pctMiMoDo}%</span>` : ''}
        ${prog.extrasTotal ? `<span>Outro curso: ${prog.extrasTotal} (${prog.chExtrasTotal}h)</span>` : ''}
        <span>Gerado em ${esc(geradoEm)}</span>
      </div>
    </header>`;

  const paginas = [];

  if (modo === 'arvore' || modo === 'ambos') {
    paginas.push(`
      <div class="print-grad-pagina">
        ${cabecalho('Árvore de Dependências')}
        <div class="print-arvore-box">
          ${gerarMarkupArvore(componentes, store.grafo, { interativo: false })}
        </div>
        ${gerarMarkupExtrasArvore(extras, { interativo: false })}
      </div>`);
  }

  if (modo === 'colunas' || modo === 'ambos') {
    paginas.push(`
      <div class="print-grad-pagina">
        ${cabecalho('Planejamento por Semestres')}
        <div class="print-colunas-box">
          ${gerarMarkupColunas(store, { interativo: false })}
        </div>
      </div>`);
  }

  return paginas.join('');
}
