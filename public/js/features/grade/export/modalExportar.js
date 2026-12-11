import { esc, pluralizar } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { toast } from '../../../shared/toast.js';
import { formatarDuracao } from '../domain/time.js';
import { baixarGradeIcs, datasPadraoSemestre } from './icsExporter.js';
import { exportarGradePdf } from './pdfExporter.js';

const URL_GOOGLE_IMPORT = 'https://calendar.google.com/calendar/u/0/r/settings/export';

/**
 * Modal de exportação da grade: PDF (impressão em paisagem) e Google Agenda (.ics).
 */
export function abrirModalExportar({ meta, selecionadas, conflitos, mapaConflitos }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--exportar';
  dialog.setAttribute('aria-labelledby', 'exportar-titulo');
  document.body.appendChild(dialog);

  const datasPadrao = datasPadraoSemestre(meta);
  const cargaSemanal = selecionadas.reduce((s, t) => s + t.cargaSemanalMin, 0);
  const comHorario = selecionadas.filter((t) => !t.semHorario).length;
  const semHorario = selecionadas.length - comHorario;

  dialog.innerHTML = `
    <div class="modal__header">
      <div>
        <h2 class="modal__title" id="exportar-titulo">${icone('exportar', 'icone-titulo')} Exportar grade</h2>
        <p class="modal__subtitle">
          ${pluralizar(selecionadas.length, 'disciplina selecionada', 'disciplinas selecionadas')} · ${formatarDuracao(cargaSemanal)}/semana
          ${conflitos.length ? `<span class="badge badge--danger">${pluralizar(conflitos.length, 'conflito')}</span>` : ''}
        </p>
      </div>
      <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
    </div>

    <div class="modal__body">
      <div class="export-grid">
        <section class="export-card">
          <div class="export-card__topo">
            <span class="export-card__icone">${icone('documento')}</span>
            <div>
              <h3 class="export-card__titulo">PDF (Impressão)</h3>
              <p class="export-card__desc">Gera uma folha limpa em paisagem com a agenda semanal e a tabela de disciplinas, professores e salas.</p>
            </div>
          </div>
          <div class="export-card__rodape">
            <p class="export-card__dica">Na janela que abrir, escolha <strong>Salvar como PDF</strong> e orientação <strong>Paisagem</strong>.</p>
            <button type="button" class="btn btn--primary" data-acao="exportar-pdf">
              ${icone('documento')} Salvar como PDF
            </button>
          </div>
        </section>

        <section class="export-card">
          <div class="export-card__topo">
            <span class="export-card__icone">${icone('calendario')}</span>
            <div>
              <h3 class="export-card__titulo">Google Agenda (.ics)</h3>
              <p class="export-card__desc">Baixa um arquivo de calendário com todas as aulas se repetindo semanalmente durante o semestre.</p>
            </div>
          </div>

          <div class="export-datas">
            <label class="field">
              <span class="field__label">Início das aulas</span>
              <input type="date" id="ics-inicio" class="input" value="${esc(datasPadrao.dataInicio)}" />
            </label>
            <label class="field">
              <span class="field__label">Fim das aulas</span>
              <input type="date" id="ics-fim" class="input" value="${esc(datasPadrao.dataFim)}" />
            </label>
          </div>

          ${
            semHorario > 0
              ? `<p class="export-aviso">${icone('alerta')} ${pluralizar(semHorario, 'disciplina sem horário definido será ignorada', 'disciplinas sem horário definido serão ignoradas')} no arquivo .ics.</p>`
              : ''
          }

          <div class="export-card__rodape">
            <button type="button" class="btn btn--primary" data-acao="exportar-ics" ${comHorario === 0 ? 'disabled' : ''}>
              ${icone('exportar')} Baixar arquivo .ics
            </button>
          </div>

          <details class="export-passos">
            <summary>Como importar no Google Agenda</summary>
            <ol>
              <li>Clique em <strong>Baixar arquivo .ics</strong> acima.</li>
              <li>Abra as <a href="${URL_GOOGLE_IMPORT}" target="_blank" rel="noopener noreferrer" class="export-link">Configurações de importação do Google Agenda ${icone('externo')}</a>.</li>
              <li>Em <strong>Importar</strong>, selecione o arquivo <code>.ics</code> baixado, escolha a agenda e clique em <strong>Importar</strong>.</li>
            </ol>
          </details>
        </section>
      </div>
    </div>`;

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }

    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (acao === 'exportar-pdf') {
      dialog.close();
      exportarGradePdf(selecionadas, meta, conflitos, mapaConflitos);
      return;
    }

    if (acao === 'exportar-ics') {
      const dataInicio = dialog.querySelector('#ics-inicio')?.value;
      const dataFim = dialog.querySelector('#ics-fim')?.value;
      try {
        const res = baixarGradeIcs(selecionadas, meta, { dataInicio, dataFim });
        toast(`Arquivo ${res.nomeArquivo} baixado (${pluralizar(res.totalEventos, 'aula recorrente', 'aulas recorrentes')})`, 'success', 4000);
      } catch (erro) {
        toast(erro.message, 'warning', 3800);
      }
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  return () => dialog.open && dialog.close();
}
