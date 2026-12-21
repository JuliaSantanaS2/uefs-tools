import { CURSO_PADRAO_ID, obterCursoPorId, salvarCursoAtivo } from '../../core/cursos.js';
import { esc } from '../../shared/dom.js';
import { icone } from '../../shared/icons.js';
import { botaoTemaHtml } from '../../shared/theme.js';

/**
 * Tela exibida quando o curso selecionado ainda não possui dados carregados
 * para a ferramenta aberta (ou quando uma ferramenta é exclusiva de um curso).
 */
export function montarRecursoIndisponivel(
  raiz,
  {
    curso,
    tituloFerramenta,
    descricaoFerramenta,
    exclusivoEcomp = false,
    recarregarAoTrocar = true,
  }
) {
  const ecomp = obterCursoPorId(CURSO_PADRAO_ID);
  const view = document.createElement('div');
  view.className = 'em-atualizacao-pagina';

  const mensagem = exclusivoEcomp
    ? `A ferramenta <strong>${esc(tituloFerramenta)}</strong> está disponível atualmente apenas para <strong>${esc(ecomp.nome)}</strong>.`
    : `Os dados de <strong>${esc(descricaoFerramenta)}</strong> para <strong>${esc(curso.nome)}</strong> ainda estão sendo preparados e serão adicionados em breve.`;

  const selo = exclusivoEcomp
    ? `<span class="badge badge--violet">${icone('cadeado')} Exclusivo de Ecomp</span>`
    : `<span class="badge badge--gold">${icone('relogio')} Em atualização</span>`;

  view.innerHTML = `
    <header class="grade-topo">
      <div class="grade-topo__esq">
        <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
        <div>
          <h1 class="grade-topo__titulo">${esc(tituloFerramenta)}</h1>
          <p class="grade-topo__sub">${esc(curso.nome)} · UEFS</p>
        </div>
      </div>
      <div class="grade-topo__dir">
        ${botaoTemaHtml({ compacto: true })}
      </div>
    </header>

    <section class="em-atualizacao-wrap container">
      <div class="em-atualizacao glass">
        <span class="em-atualizacao__dot-curso" style="--cor-curso:${esc(curso.tema.dot)}" aria-hidden="true"></span>
        ${selo}
        <h2 class="em-atualizacao__titulo">${esc(curso.nome)}</h2>
        <p class="em-atualizacao__texto">${mensagem}</p>
        <div class="em-atualizacao__acoes">
          <a href="#/" class="btn btn--primary">${icone('voltar')} Voltar ao início</a>
          ${
            curso.url && !exclusivoEcomp
              ? `<a href="${esc(curso.url)}" target="_blank" rel="noopener noreferrer" class="btn">
                  ${icone('externo')} Página do curso na UEFS
                </a>`
              : ''
          }
          <button type="button" class="btn btn--outline-brand" data-acao="usar-ecomp">
            ${icone('trocar')} Ver ${esc(ecomp.nome)}
          </button>
        </div>
      </div>
    </section>
  `;

  view.querySelector('[data-acao="usar-ecomp"]')?.addEventListener('click', () => {
    salvarCursoAtivo(CURSO_PADRAO_ID);
    if (recarregarAoTrocar) {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  });

  raiz.appendChild(view);
}
