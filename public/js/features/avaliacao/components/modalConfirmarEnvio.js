import { esc, pluralizar } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import {
  enviarAvaliacoesEmLote,
  gerarLinkPrePreenchido,
} from '../domain/submitter.js';

/**
 * Modal de confirmação final e acompanhamento do envio em lote para o Google Forms.
 */
export function abrirModalConfirmarEnvio({ store, aoConcluir }) {
  const colunasPendentes = store
    .obterColunas()
    .filter((c) => c.statusEnvio !== 'enviado');

  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--confirmar-aval';
  dialog.setAttribute('aria-labelledby', 'conf-aval-titulo');
  document.body.appendChild(dialog);

  let fase = 'confirmacao'; // 'confirmacao' | 'enviando' | 'concluido'
  const estados = new Map(colunasPendentes.map((c) => [c.id, { estado: 'aguardando', erro: '' }]));
  let enviando = false;

  const naoValidadas = colunasPendentes.filter((c) => !c.validada).length;

  function render() {
    const itensHtml = colunasPendentes
      .map((col, idx) => {
        const codigo = store.tituloColuna(col, idx);
        const nome = store.nomeCurtoColuna(col);
        const prof = store.qProf ? col.respostas[store.qProf.entryId] : '';
        const st = estados.get(col.id) ?? { estado: 'aguardando', erro: '' };
        const linkPre = gerarLinkPrePreenchido(col, store.schema);

        let badgeHtml = '';
        if (fase === 'confirmacao') {
          badgeHtml = col.validada
            ? `<span class="badge badge--success">${icone('check')} Validada</span>`
            : `<span class="badge badge--warning">${icone('alerta')} Pendente validar</span>`;
        } else if (st.estado === 'aguardando') {
          badgeHtml = `<span class="badge">Na fila</span>`;
        } else if (st.estado === 'enviando') {
          badgeHtml = `<span class="badge badge--uefs">Enviando…</span>`;
        } else if (st.estado === 'enviado') {
          badgeHtml = `<span class="badge badge--success">${icone('check')} Enviado</span>`;
        } else {
          badgeHtml = `<span class="badge badge--danger">${icone('alerta')} Falhou</span>`;
        }

        return `
          <li class="aval-conf-item is-${st.estado}">
            <div class="aval-conf-item__info">
              <div class="aval-conf-item__topo">
                <strong>${esc(codigo)}</strong>
                <span>${esc(nome)}</span>
              </div>
              ${prof ? `<small class="aval-conf-item__prof">Professor(a): ${esc(prof)}</small>` : ''}
              ${st.erro ? `<small class="aval-conf-item__erro">${esc(st.erro)}</small>` : ''}
            </div>
            <div class="aval-conf-item__dir">
              ${badgeHtml}
              ${
                linkPre && fase !== 'enviando'
                  ? `<a href="${esc(linkPre)}" target="_blank" rel="noopener noreferrer" class="btn btn--icon btn--sm btn--ghost" title="Conferir no Google Forms (pré-preenchido)">${icone('externo')}</a>`
                  : ''
              }
            </div>
          </li>`;
      })
      .join('');

    const totalEnviados = [...estados.values()].filter((s) => s.estado === 'enviado').length;
    const totalErros = [...estados.values()].filter((s) => s.estado === 'erro').length;

    let rodapeHtml = '';
    if (fase === 'confirmacao') {
      rodapeHtml = `
        <button type="button" class="btn btn--ghost" data-acao="fechar">Voltar e revisar</button>
        <button type="button" class="btn btn--primary" data-acao="confirmar-envio">
          ${icone('check')} Confirmar e enviar ${pluralizar(colunasPendentes.length, 'avaliação', 'avaliações')}
        </button>`;
    } else if (fase === 'enviando') {
      rodapeHtml = `<span class="aval-conf-progresso">Enviando ${totalEnviados + 1} de ${colunasPendentes.length}… não feche esta janela.</span>`;
    } else {
      rodapeHtml = `
        <a href="${esc(store.schema.urlViewForm)}" target="_blank" rel="noopener noreferrer" class="btn btn--ghost">
          ${icone('externo')} Abrir formulário
        </a>
        <button type="button" class="btn btn--primary" data-acao="fechar">Concluir</button>`;
    }

    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="conf-aval-titulo">
            ${icone(fase === 'concluido' && !totalErros ? 'check' : 'documento', 'icone-titulo')}
            ${
              fase === 'confirmacao'
                ? 'Confirmar envio em lote'
                : fase === 'enviando'
                  ? 'Enviando avaliações…'
                  : totalErros
                    ? 'Envio finalizado com pendências'
                    : 'Avaliações enviadas!'
            }
          </h2>
          <p class="modal__subtitle">${esc(store.schema.titulo)}</p>
        </div>
        ${
          fase === 'enviando'
            ? ''
            : `<button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>`
        }
      </div>

      <div class="modal__body aval-conf-body">
        ${
          fase === 'confirmacao' && naoValidadas > 0
            ? `<p class="aval-conf-aviso">${icone('alerta')} <span>Há ${pluralizar(naoValidadas, 'disciplina', 'disciplinas')} ainda sem validação explícita. Confira os nomes dos professores abaixo antes de enviar.</span></p>`
            : ''
        }
        ${
          fase === 'concluido' && !totalErros
            ? `<p class="aval-conf-sucesso">${icone('check')} <span>${pluralizar(totalEnviados, 'formulário enviado', 'formulários enviados')} de uma vez para o Google Forms.</span></p>`
            : ''
        }
        <ul class="aval-conf-lista">${itensHtml}</ul>
      </div>

      <div class="modal__footer aval-conf-footer">
        ${rodapeHtml}
      </div>`;
  }

  async function iniciarEnvio() {
    if (enviando) return;
    enviando = true;
    fase = 'enviando';
    store.validarTodasColunas();
    render();

    const resultados = await enviarAvaliacoesEmLote(colunasPendentes, store.schema, {
      aoProgresso({ coluna, estado, erro }) {
        estados.set(coluna.id, { estado, erro: erro || '' });
        if (estado === 'enviado') store.definirStatusEnvio(coluna.id, 'enviado');
        else if (estado === 'erro') store.definirStatusEnvio(coluna.id, 'erro', erro || '');
        render();
      },
    });

    fase = 'concluido';
    enviando = false;
    render();
    aoConcluir?.(resultados);
  }

  dialog.addEventListener('cancel', (e) => {
    if (enviando) e.preventDefault();
  });

  dialog.addEventListener('click', (e) => {
    if (enviando) return;
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }
    if (e.target.closest('[data-acao="confirmar-envio"]')) {
      iniciarEnvio();
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  render();
  dialog.showModal();
  return () => !enviando && dialog.open && dialog.close();
}
