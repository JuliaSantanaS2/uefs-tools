import { obterAplicacoesDoCurso } from '../../core/apps.js';
import {
  CURSO_PADRAO_ID,
  aoMudarCurso,
  cursoTemRecurso,
  obterCursoAtivo,
  obterNomeMarca,
  obterTituloCompletoMarca,
} from '../../core/cursos.js';
import { esc } from '../../shared/dom.js';
import { icone } from '../../shared/icons.js';
import { botaoTemaHtml } from '../../shared/theme.js';
import { contarSelecoesSalvas } from '../../shared/gradeStorage.js';
import { contarDisciplinasConcluidasSalvas } from '../../shared/graduacaoStorage.js';
import { montarSeletorCurso } from './seletorCurso.js';

export function montarHub(raiz) {
  let desmontarSeletor = null;
  let desmontado = false;
  let cursoRenderizadoId = null;

  const view = document.createElement('div');
  view.className = 'hub';
  raiz.appendChild(view);

  function atualizarMetaHub(curso) {
    document.title =
      curso.id === CURSO_PADRAO_ID
        ? 'Ecomp Tools — UEFS'
        : `${curso.nome} — UEFS Tools`;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute(
        'content',
        `Ferramentas acadêmicas de ${curso.nome} da UEFS: organize sua grade semestral e planeje toda a graduação.`
      );
    }
  }

  function render(curso) {
    if (desmontado) return;
    desmontarSeletor?.();
    desmontarSeletor = null;
    cursoRenderizadoId = curso.id;

    const marcaPrefixo = obterNomeMarca(curso);
    const marcaCompleta = obterTituloCompletoMarca(curso);
    const aplicacoes = obterAplicacoesDoCurso(curso);
    const ehEcomp = curso.id === CURSO_PADRAO_ID;

    const contadores = {
      'grade-semestral': {
        qtd: ehEcomp ? contarSelecoesSalvas(undefined, curso.id) : 0,
        sing: 'disciplina na grade',
        plur: 'disciplinas na grade',
      },
      graduacao: {
        qtd: cursoTemRecurso(curso, 'graduacao') ? contarDisciplinasConcluidasSalvas(curso.id) : 0,
        sing: 'disciplina concluída',
        plur: 'disciplinas concluídas',
      },
    };

    atualizarMetaHub(curso);

    view.innerHTML = `
      <header class="hub-topo container">
        <a href="#/" class="marca" aria-label="${esc(marcaCompleta)} — início">
          <span class="marca__logo">${icone('grade')}</span>
          <span class="marca__nome">${esc(marcaPrefixo)} <span class="text-accent">Tools</span></span>
        </a>
        <div class="hub-topo__acoes">
          <div id="hub-seletor-curso"></div>
          ${botaoTemaHtml()}
        </div>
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
          ${aplicacoes.map((app) => cardAplicacao(app, contadores[app.id])).join('')}
        </div>
      </section>

      <footer class="hub-rodape container">
        <p class="hub-rodape__meta">
          <span><strong>${esc(marcaCompleta)}</strong> · UEFS</span>
          ${
            curso.url
              ? `<a
                  href="${esc(curso.url)}"
                  class="hub-rodape__curso-link"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  ${esc(curso.nome)} na UEFS ${icone('externo')}
                </a>`
              : ''
          }
        </p>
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

    const seletorEl = view.querySelector('#hub-seletor-curso');
    if (seletorEl) {
      desmontarSeletor = montarSeletorCurso(seletorEl, curso, {
        aoSelecionar: () => {
          view.querySelector('#btn-seletor-curso')?.focus();
        },
      });
    }
  }

  render(obterCursoAtivo());

  const cancelarCurso = aoMudarCurso((curso) => {
    if (curso.id === cursoRenderizadoId) return;
    render(curso);
  });

  return () => {
    desmontado = true;
    desmontarSeletor?.();
    cancelarCurso();
  };
}

function cardAplicacao(app, infoProgresso) {
  const ativo = app.status === 'ativo';
  const emAtualizacao = Boolean(app.emAtualizacao);
  const emManutencao = Boolean(app.emManutencao);

  let statusBadge = '';
  if (!ativo) {
    statusBadge = `<div class="app-card__status"><span class="badge badge--gold">${icone('cadeado')} Em breve</span></div>`;
  } else if (emManutencao) {
    statusBadge = `<div class="app-card__status"><span class="badge badge--gold">${icone('alerta')} Em manutenção</span></div>`;
  } else if (emAtualizacao) {
    statusBadge = `<div class="app-card__status"><span class="badge badge--gold">${icone('relogio')} Em atualização</span></div>`;
  }

  const progresso =
    ativo && !emAtualizacao && infoProgresso && infoProgresso.qtd > 0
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
       aria-label="${esc(app.titulo)}${emAtualizacao ? ' (em atualização)' : ativo ? '' : ' (em breve)'}">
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
