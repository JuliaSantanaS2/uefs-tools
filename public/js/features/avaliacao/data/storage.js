const CHAVE_RASCUNHO = 'ecomp-tools:avaliacao:v1';
const CHAVE_MODO_OFICIAL = 'ecomp-tools:avaliacao:aba-oficial:v1';
const CHAVE_FONTE = 'ecomp-tools:avaliacao:fonte:v1';

export function carregarEscalaFonte() {
  try {
    const v = localStorage.getItem(CHAVE_FONTE);
    return v === 'media' || v === 'grande' ? v : 'normal';
  } catch {
    return 'normal';
  }
}

export function salvarEscalaFonte(escala) {
  try {
    localStorage.setItem(
      CHAVE_FONTE,
      escala === 'media' || escala === 'grande' ? escala : 'normal'
    );
  } catch {
    // ignore
  }
}

export function carregarAbaOficialSalva() {
  try {
    return localStorage.getItem(CHAVE_MODO_OFICIAL) === 'pbl' ? 'pbl' : 'teoricas';
  } catch {
    return 'teoricas';
  }
}

export function salvarAbaOficial(aba) {
  try {
    localStorage.setItem(CHAVE_MODO_OFICIAL, aba === 'pbl' ? 'pbl' : 'teoricas');
  } catch {
    // ignore
  }
}

export function carregarRascunhos() {
  try {
    const txt = localStorage.getItem(CHAVE_RASCUNHO);
    if (!txt) return {};
    const dados = JSON.parse(txt);
    return dados && typeof dados === 'object' ? dados : {};
  } catch {
    return {};
  }
}

export function carregarRascunhoPorForm(formId) {
  const todos = carregarRascunhos();
  return todos[formId] ?? null;
}

export function salvarRascunhoPorForm(formId, payload) {
  try {
    const todos = carregarRascunhos();
    todos[formId] = {
      atualizadoEm: new Date().toISOString(),
      ...payload,
    };
    localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(todos));
    return true;
  } catch {
    return false;
  }
}
