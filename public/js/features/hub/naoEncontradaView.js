import { icone } from '../../shared/icons.js';
import { botaoTemaHtml } from '../../shared/theme.js';

export function montarNaoEncontrada(raiz) {
  const view = document.createElement('section');
  view.className = 'pagina-centro container';
  view.innerHTML = `
    <div class="pagina-centro__tema">${botaoTemaHtml()}</div>
    <div class="nao-encontrada glass">
      <p class="nao-encontrada__codigo">404</p>
      <h1>Página não encontrada</h1>
      <p class="em-breve__texto">O endereço acessado não corresponde a nenhuma página disponível.</p>
      <a href="#/" class="btn btn--primary">${icone('voltar')} Voltar ao início</a>
    </div>`;
  raiz.appendChild(view);
}
