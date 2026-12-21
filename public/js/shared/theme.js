import { icone } from './icons.js';

const CHAVE_TEMA = 'ecomp-uefs:tema';
const COR_META = {
  light: '#004a8f',
  dark: '#0f172a',
};

let inicializado = false;

export function obterTema() {
  const atual = document.documentElement.dataset.theme;
  if (atual === 'dark' || atual === 'light') return atual;
  try {
    const salvo = localStorage.getItem(CHAVE_TEMA);
    if (salvo === 'dark' || salvo === 'light') return salvo;
  } catch {
    // localStorage indisponível
  }
  return 'light';
}

export function aplicarTema(tema, { persistir = true } = {}) {
  const normalizado = tema === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = normalizado;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    if (normalizado === 'dark') {
      meta.setAttribute('content', COR_META.dark);
    } else {
      const corAtual = getComputedStyle(document.documentElement)
        .getPropertyValue('--brand')
        .trim();
      meta.setAttribute('content', corAtual || COR_META.light);
    }
  }

  if (persistir) {
    try {
      localStorage.setItem(CHAVE_TEMA, normalizado);
    } catch {
      // ignora erro de quota/privacidade
    }
  }

  sincronizarBotoesTema(normalizado);
}

export function alternarTema() {
  const proximo = obterTema() === 'dark' ? 'light' : 'dark';
  aplicarTema(proximo);
  return proximo;
}

export function iniciarTema() {
  aplicarTema(obterTema(), { persistir: false });
  if (inicializado) return;
  inicializado = true;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-toggle-tema]');
    if (!btn) return;
    alternarTema();
  });

  window.addEventListener('storage', (e) => {
    if (e.key === CHAVE_TEMA && (e.newValue === 'dark' || e.newValue === 'light')) {
      aplicarTema(e.newValue, { persistir: false });
    }
  });
}

/** Gera o HTML do botão de alternância claro/escuro. */
export function botaoTemaHtml({ compacto = false } = {}) {
  const escuro = obterTema() === 'dark';
  const classe = `btn btn-tema ${compacto ? 'btn-tema--compacto' : ''}`.trim();
  const label = escuro ? 'Mudar para tema claro' : 'Mudar para tema escuro';
  const texto = escuro ? 'Claro' : 'Escuro';

  return `
    <button type="button" class="${classe}" data-toggle-tema
            aria-pressed="${escuro}" aria-label="${label}" title="${label}">
      <span class="btn-tema__icone" aria-hidden="true">${icone(escuro ? 'sol' : 'lua')}</span>
      <span class="btn-tema__texto">${texto}</span>
    </button>`;
}

export function sincronizarBotoesTema(tema = obterTema()) {
  const escuro = tema === 'dark';
  const label = escuro ? 'Mudar para tema claro' : 'Mudar para tema escuro';
  const texto = escuro ? 'Claro' : 'Escuro';
  const svg = icone(escuro ? 'sol' : 'lua');

  document.querySelectorAll('[data-toggle-tema]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(escuro));
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    const iconeEl = btn.querySelector('.btn-tema__icone');
    const textoEl = btn.querySelector('.btn-tema__texto');
    if (iconeEl) iconeEl.innerHTML = svg;
    if (textoEl) textoEl.textContent = texto;
  });
}
