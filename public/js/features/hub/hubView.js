import { APLICACOES } from '../../core/apps.js';
import { esc } from '../../shared/dom.js';
import { icone } from '../../shared/icons.js';
import { botaoTemaHtml } from '../../shared/theme.js';
import { contarSelecoesSalvas } from '../grade/data/storage.js';
import { contarDisciplinasConcluidasSalvas } from '../graduacao/data/storage.js';

export function montarHub(raiz) {
  const contadores = {
    'grade-semestral': { qtd: contarSelecoesSalvas(), sing: 'disciplina na grade', plur: 'disciplinas na grade' },
    graduacao: { qtd: contarDisciplinasConcluidasSalvas(), sing: 'disciplina concluída', plur: 'disciplinas concluídas' },
  };

  const view = document.createElement('div');
  view.className = 'hub';
  view.innerHTML = `
    <header class="hub-topo container">
      <a href="#/" class="marca" aria-label="Ecomp Tools — início">
        <span class="marca__logo">${icone('grade')}</span>
        <span class="marca__nome">Ecomp <span class="text-accent">Tools</span></span>
      </a>
      ${botaoTemaHtml()}
    </header>

    <section class="hub-hero container">
      <h1 class="hub-hero__titulo">Tudo o que você precisa para o <span class="text-accent">semestre</span>, em um só lugar.</h1>
      <p class="hub-hero__texto">Seus dados ficam salvos apenas no seu navegador — sem cadastro, sem servidor.</p>
    </section>

    <section class="hub-secao container" aria-labelledby="titulo-biblioteca">
      <div class="hub-secao__cabecalho">
        <h2 id="titulo-biblioteca" class="hub-secao__titulo">Aplicações</h2>
      </div>
      <div class="hub-grid">
        ${APLICACOES.map((app) => cardAplicacao(app, contadores[app.id])).join('')}
      </div>
    </section>

    <footer class="hub-rodape container">
      <p><strong>Ecomp Tools</strong> · UEFS</p>
      <p class="hub-rodape__autora">
        <span>Desenvolvido por <strong>Julia Santana</strong></span>
        <a
          href="https://www.linkedin.com/in/juliasantana-dev"
          class="hub-rodape__link"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="LinkedIn de Julia Santana"
        >
          ${icone('linkedin')}
          <span>LinkedIn</span>
        </a>
      </p>
    </footer>
  `;

  raiz.appendChild(view);
}

function cardAplicacao(app, infoProgresso) {
  const ativo = app.status === 'ativo';
  const statusBadge = ativo ? '' : `<div class="app-card__status"><span class="badge badge--gold">${icone('cadeado')} Em breve</span></div>`;

  const progresso =
    ativo && infoProgresso && infoProgresso.qtd > 0
      ? `<span class="app-card__info">${icone('livro')} ${infoProgresso.qtd} ${infoProgresso.qtd === 1 ? infoProgresso.sing : infoProgresso.plur}</span>`
      : '';

  const capaHtml = app.capaEscura
    ? `<img src="${esc(app.capa)}" alt="" class="img-tema-claro" loading="lazy" />
       <img src="${esc(app.capaEscura)}" alt="" class="img-tema-escuro" loading="lazy" />`
    : `<img src="${esc(app.capa)}" alt="" loading="lazy" />`;

  return `
    <a href="#${esc(app.rota)}" id="card-${esc(app.id)}"
       class="app-card ${ativo ? '' : 'app-card--bloqueado'}"
       style="--destaque:${esc(app.destaque)}"
       aria-label="${esc(app.titulo)}${ativo ? '' : ' (em breve)'}">
      <div class="app-card__capa">
        ${capaHtml}
        ${statusBadge}
      </div>
      <div class="app-card__corpo">
        <div class="app-card__tags">${app.tags.map((t) => `<span class="badge">${esc(t)}</span>`).join('')}</div>
        <h3 class="app-card__titulo">${esc(app.titulo)}${ativo ? '' : ' <small>(Em breve)</small>'}</h3>
        <p class="app-card__descricao">${esc(app.descricao)}</p>
        <div class="app-card__rodape">
          ${progresso}
          <span class="app-card__acao">${ativo ? 'Abrir' : 'Ver detalhes'} ${icone('seta')}</span>
        </div>
      </div>
    </a>`;
}
