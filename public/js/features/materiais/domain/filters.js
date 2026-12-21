import { normalizarTexto } from '../../../shared/dom.js';
import { CATEGORIAS_MATERIAL } from './classifier.js';

export function criarFiltrosMateriais(cursoSlug = '') {
  return {
    busca: '',
    cursos: cursoSlug ? [cursoSlug] : [],
    semestre: '',
    disciplina: '',
    periodo_letivo: '',
    unidade: '',
    categoria: 'todos',
    status_categorizacao: 'todos',
  };
}

export function haFiltrosMateriaisAtivos(f) {
  return Boolean(
    f.busca.trim() ||
      (Array.isArray(f.cursos) && f.cursos.length > 0) ||
      f.semestre ||
      f.disciplina ||
      f.periodo_letivo ||
      f.unidade ||
      (f.categoria && f.categoria !== 'todos') ||
      (f.status_categorizacao && f.status_categorizacao !== 'todos')
  );
}

export function itemPassaSemCategoria(item, f) {
  if (Array.isArray(f.cursos) && f.cursos.length > 0 && item.curso_slug) {
    if (!f.cursos.includes(item.curso_slug)) return false;
  }
  if (f.semestre && item.semestre !== f.semestre) return false;
  if (f.disciplina && item.disciplina !== f.disciplina && item.disciplina_codigo !== f.disciplina) {
    return false;
  }
  if (f.periodo_letivo && item.periodo_letivo !== f.periodo_letivo && item.periodo !== f.periodo_letivo) {
    return false;
  }
  if (f.unidade && item.unidade !== f.unidade) return false;
  if (
    f.status_categorizacao === 'sem_categoria' &&
    item.status_categorizacao !== 'sem_categoria'
  ) {
    return false;
  }
  const termo = normalizarTexto(f.busca);
  const textoBusca = item.textoBusca || normalizarTexto(`${item.nome} ${item.disciplina_codigo || ''} ${item.periodo_letivo || ''}`);
  if (termo && !termo.split(/\s+/).every((p) => textoBusca.includes(p))) return false;
  return true;
}

export function itemPassaCategoria(item, categoria) {
  if (!categoria || categoria === 'todos') return true;
  if (categoria === 'gabarito' || categoria === 'gabaritos') {
    return Boolean(item.ehGabarito) || item.categoria === 'gabarito' || item.categoria === 'gabaritos';
  }
  return item.categoria === categoria;
}

export function filtrarMateriais(itens, f) {
  return itens.filter((item) => itemPassaSemCategoria(item, f) && itemPassaCategoria(item, f.categoria));
}

export function contarPorCategoria(itens, f) {
  const base = itens.filter((item) => itemPassaSemCategoria(item, f));
  return Object.fromEntries(
    CATEGORIAS_MATERIAL.map((cat) => [
      cat.id,
      base.filter((item) => itemPassaCategoria(item, cat.id)).length,
    ])
  );
}

export function opcoesSemestre(itens) {
  const mapa = new Map();
  for (const item of itens) {
    if (item.ehGeral || !item.semestre) continue;
    const atual = mapa.get(item.semestre) ?? { valor: item.semestre, ordem: item.semestreOrdem ?? 90, qtd: 0 };
    atual.qtd++;
    mapa.set(item.semestre, atual);
  }
  return [...mapa.values()].sort((a, b) => a.ordem - b.ordem);
}

export function opcoesDisciplina(itens, semestre = '') {
  const mapa = new Map();
  for (const item of itens) {
    if (item.ehGeral) continue;
    if (semestre && item.semestre !== semestre) continue;
    const valor = item.disciplina_codigo || item.disciplina;
    if (!valor) continue;
    const atual = mapa.get(valor) ?? { valor, qtd: 0 };
    atual.qtd++;
    mapa.set(valor, atual);
  }
  return [...mapa.values()].sort((a, b) => a.valor.localeCompare(b.valor, 'pt-BR'));
}

export function agruparPorDisciplina(itens) {
  const gerais = [];
  const mapa = new Map();

  for (const item of itens) {
    if (item.ehGeral) {
      gerais.push(item);
      continue;
    }
    const disc = item.disciplina_codigo || item.disciplina || 'Sem disciplina';
    const sem = item.semestre || (item.status_categorizacao === 'sem_categoria' ? 'Sem categoria' : 'Geral');
    const ordem = item.semestreOrdem ?? 99;
    const chave = `${ordem}::${sem}::${disc}`;
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        chave,
        semestre: sem,
        semestreOrdem: ordem,
        disciplina: disc,
        itens: [],
      });
    }
    mapa.get(chave).itens.push(item);
  }

  const grupos = [...mapa.values()].sort(
    (a, b) => a.semestreOrdem - b.semestreOrdem || a.disciplina.localeCompare(b.disciplina, 'pt-BR')
  );

  return { gerais, grupos };
}
