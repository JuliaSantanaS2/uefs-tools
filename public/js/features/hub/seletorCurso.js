import {
  CURSOS_UEFS,
  CURSO_PADRAO_ID,
  filtrarCursos,
  salvarCursoAtivo,
} from '../../core/cursos.js';
import { esc } from '../../shared/dom.js';
import { icone } from '../../shared/icons.js';

/**
 * Monta o seletor pesquisável de curso ao lado do botão de tema no Hub.
 * Retorna função de limpeza para remover listeners globais.
 */
export function montarSeletorCurso(container, cursoAtual, { aoSelecionar } = {}) {
  let aberto = false;
  let indiceDestacado = -1;
  let listaFiltrada = CURSOS_UEFS;

  container.innerHTML = `
    <div class="curso-seletor" data-curso-seletor>
      <button
        type="button"
        id="btn-seletor-curso"
        class="btn curso-seletor__btn"
        aria-haspopup="listbox"
        aria-expanded="false"
        aria-controls="painel-seletor-curso"
        title="Selecionar curso (${esc(cursoAtual.nome)})"
      >
        <span class="curso-seletor__dot" style="background:${esc(cursoAtual.tema.dot)}" aria-hidden="true"></span>
        <span class="curso-seletor__nome">${esc(cursoAtual.nome)}</span>
        <span class="curso-seletor__chevron" aria-hidden="true">${icone('chevron')}</span>
      </button>

      <div id="painel-seletor-curso" class="curso-seletor__painel" hidden>
        <div class="curso-seletor__busca-wrap">
          <label class="curso-seletor__busca">
            ${icone('busca')}
            <span class="sr-only">Pesquisar curso</span>
            <input
              type="search"
              id="input-busca-curso"
              class="input input--sm curso-seletor__input"
              placeholder="Pesquisar curso…"
              autocomplete="off"
              spellcheck="false"
              aria-autocomplete="list"
              aria-controls="lista-seletor-curso"
            />
          </label>
        </div>

        <ul
          id="lista-seletor-curso"
          class="curso-seletor__lista"
          role="listbox"
          aria-label="Cursos da UEFS"
        ></ul>

        <div class="curso-seletor__rodape">
          <span>${CURSOS_UEFS.length} cursos da UEFS</span>
        </div>
      </div>
    </div>
  `;

  const raiz = container.querySelector('[data-curso-seletor]');
  const btn = container.querySelector('#btn-seletor-curso');
  const painel = container.querySelector('#painel-seletor-curso');
  const input = container.querySelector('#input-busca-curso');
  const lista = container.querySelector('#lista-seletor-curso');

  function renderLista() {
    if (listaFiltrada.length === 0) {
      lista.innerHTML = `
        <li class="curso-seletor__vazio" role="presentation">
          Nenhum curso encontrado para “${esc(input.value.trim())}”.
        </li>`;
      indiceDestacado = -1;
      return;
    }

    if (indiceDestacado >= listaFiltrada.length) {
      indiceDestacado = listaFiltrada.length - 1;
    }

    lista.innerHTML = listaFiltrada
      .map((curso, idx) => {
        const selecionado = curso.id === cursoAtual.id;
        const destacado = idx === indiceDestacado;
        const badgeDisponivel =
          curso.id === CURSO_PADRAO_ID
            ? `<span class="curso-seletor__tag">4 ferramentas</span>`
            : '';

        return `
          <li
            id="curso-opcao-${esc(curso.id)}"
            role="option"
            aria-selected="${selecionado}"
            class="curso-seletor__opcao ${selecionado ? 'is-selecionado' : ''} ${destacado ? 'is-destacado' : ''}"
            data-curso-id="${esc(curso.id)}"
          >
            <span class="curso-seletor__dot" style="background:${esc(curso.tema.dot)}" aria-hidden="true"></span>
            <span class="curso-seletor__texto">
              <span class="curso-seletor__opcao-nome">${esc(curso.nome)}</span>
              ${badgeDisponivel}
            </span>
            ${selecionado ? `<span class="curso-seletor__check" aria-hidden="true">${icone('check')}</span>` : ''}
          </li>`;
      })
      .join('');

    if (indiceDestacado >= 0) {
      const ativoEl = lista.children[indiceDestacado];
      ativoEl?.scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', ativoEl?.id ?? '');
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function abrir() {
    if (aberto) return;
    aberto = true;
    raiz.classList.add('is-aberto');
    btn.setAttribute('aria-expanded', 'true');
    painel.hidden = false;
    input.value = '';
    listaFiltrada = CURSOS_UEFS;
    indiceDestacado = Math.max(
      0,
      listaFiltrada.findIndex((c) => c.id === cursoAtual.id)
    );
    renderLista();
    requestAnimationFrame(() => {
      input.focus();
      const ativoEl = lista.children[indiceDestacado];
      ativoEl?.scrollIntoView({ block: 'center' });
    });
  }

  function fechar({ devolverFoco = false } = {}) {
    if (!aberto) return;
    aberto = false;
    raiz.classList.remove('is-aberto');
    btn.setAttribute('aria-expanded', 'false');
    painel.hidden = true;
    input.removeAttribute('aria-activedescendant');
    if (devolverFoco) btn.focus();
  }

  function escolher(cursoId) {
    fechar({ devolverFoco: false });
    if (cursoId === cursoAtual.id) {
      btn.focus();
      return;
    }
    const curso = salvarCursoAtivo(cursoId);
    aoSelecionar?.(curso);
  }

  const aoClicarBtn = () => {
    if (aberto) fechar({ devolverFoco: true });
    else abrir();
  };

  const aoDigitar = () => {
    listaFiltrada = filtrarCursos(input.value);
    indiceDestacado = listaFiltrada.length > 0 ? 0 : -1;
    renderLista();
  };

  const aoTeclarPainel = (e) => {
    if (!aberto) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        if (e.target === btn) {
          e.preventDefault();
          abrir();
        }
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      fechar({ devolverFoco: true });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (listaFiltrada.length === 0) return;
      indiceDestacado = (indiceDestacado + 1) % listaFiltrada.length;
      renderLista();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (listaFiltrada.length === 0) return;
      indiceDestacado =
        indiceDestacado <= 0 ? listaFiltrada.length - 1 : indiceDestacado - 1;
      renderLista();
    } else if (e.key === 'Enter') {
      if (e.target === input && indiceDestacado >= 0 && listaFiltrada[indiceDestacado]) {
        e.preventDefault();
        escolher(listaFiltrada[indiceDestacado].id);
      }
    }
  };

  const aoClicarLista = (e) => {
    const opcao = e.target.closest('[data-curso-id]');
    if (!opcao) return;
    escolher(opcao.dataset.cursoId);
  };

  const aoClicarFora = (e) => {
    if (!aberto) return;
    if (!raiz.contains(e.target)) fechar();
  };

  btn.addEventListener('click', aoClicarBtn);
  input.addEventListener('input', aoDigitar);
  raiz.addEventListener('keydown', aoTeclarPainel);
  lista.addEventListener('click', aoClicarLista);
  document.addEventListener('click', aoClicarFora);

  return () => {
    btn.removeEventListener('click', aoClicarBtn);
    input.removeEventListener('input', aoDigitar);
    raiz.removeEventListener('keydown', aoTeclarPainel);
    lista.removeEventListener('click', aoClicarLista);
    document.removeEventListener('click', aoClicarFora);
  };
}
