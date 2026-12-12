import { normalizarTexto } from '../../../shared/dom.js';
import { CATEGORIAS_MATERIAL } from './classifier.js';

export function criarFiltrosMateriais() {
  return {
    busca: '',
    semestre: '',
    disciplina: '',
    categoria: 'todos',
  };
}

export function haFiltrosMateriaisAtivos(f) {
  return Boolean(f.busca.trim() || f.semestre || f.disciplina || (f.categoria && f.categoria !== 'todos'));
}

export function itemPassaSemCategoria(item, f) {
  if (f.semestre && item.semestre !== f.semestre) return false;
  if (f.disciplina && item.disciplina !== f.disciplina) return false;
  const termo = normalizarTexto(f.busca);
  if (termo && !termo.split(/\s+/).every((p) => item.textoBusca.includes(p))) return false;
  return true;
}

export function itemPassaCategoria(item, categoria) {
  if (!categoria || categoria === 'todos') return true;
  if (categoria === 'gabarito') return item.ehGabarito || item.categoria === 'gabarito';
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
    if (item.ehGeral) continue;
    const atual = mapa.get(item.semestre) ?? { valor: item.semestre, ordem: item.semestreOrdem, qtd: 0 };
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
    const atual = mapa.get(item.disciplina) ?? { valor: item.disciplina, qtd: 0 };
    atual.qtd++;
    mapa.set(item.disciplina, atual);
  }
  return [...mapa.values()].sort((a, b) => a.valor.localeCompare(b.valor, 'pt-BR'));
}

/**
 * Separa arquivos gerais na raiz (ex.: Email - Professores) e agrupa os demais
 * por (semestre, disciplina) em ordem curricular.
 */
export function agruparPorDisciplina(itens) {
  const gerais = [];
  const mapa = new Map();

  for (const item of itens) {
    if (item.ehGeral) {
      gerais.push(item);
      continue;
    }
    const chave = `${item.semestreOrdem}::${item.semestre}::${item.disciplina}`;
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        chave,
        semestre: item.semestre,
        semestreOrdem: item.semestreOrdem,
        disciplina: item.disciplina,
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
