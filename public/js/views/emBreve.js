import { icone } from '../utils/icons.js';
import { botaoTemaHtml } from '../utils/theme.js';

/**
 * Espaço reservado para a Aplicação 2.
 * Quando for desenvolvida, substitua esta view pela implementação real
 * (ex.: views/aplicacao2.js) e atualize a rota em main.js.
 */
export function montarEmBreve(raiz) {
  const view = document.createElement('section');
  view.className = 'pagina-centro container';
  view.innerHTML = `
    <div class="pagina-centro__tema">${botaoTemaHtml()}</div>
    <div class="em-breve glass">
      <div class="em-breve__capa">
        <img src="assets/capa-em-breve.svg" alt="" class="img-tema-claro" />
        <img src="assets/capa-em-breve-escuro.svg" alt="" class="img-tema-escuro" />
      </div>
      <div class="em-breve__conteudo">
        <span class="badge badge--gold">${icone('cadeado')} Em desenvolvimento</span>
        <h1 class="em-breve__titulo">Aplicação 2 em breve</h1>
        <p class="em-breve__texto">Este espaço está reservado para uma nova ferramenta acadêmica da ECOMP · UEFS.</p>
        <div class="em-breve__acoes">
          <a href="#/" class="btn">${icone('voltar')} Voltar ao início</a>
          <a href="#/grade" class="btn btn--primary">${icone('calendario')} Abrir Organizador de Grade</a>
        </div>
      </div>
    </div>`;
  raiz.appendChild(view);
}
