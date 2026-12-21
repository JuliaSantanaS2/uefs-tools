import { normalizarDisciplinaExterna } from './normalizer.js';
import {
  carregarDisciplinasExternas,
  carregarSelecoes,
  salvarDisciplinasExternas,
  salvarSelecoes,
} from './storage.js';

/**
 * Estado da grade: no máximo UMA turma por disciplina.
 * Gerencia tanto a oferta oficial quanto disciplinas de outro curso criadas pelo usuário.
 * Toda alteração é persistida no localStorage e notifica os assinantes.
 */
export function criarStore(dados) {
  const cursoId = dados.cursoId || 'ecomp';
  const semestreId = dados.semestreId || dados.meta?.periodo || '2026.2';
  const selecao = new Map();
  const assinantes = new Set();

  // Disciplinas de outro curso (brutas para persistência + normalizadas para uso na UI)
  const externasBrutas = new Map();
  const externasPorCodigo = new Map();
  const turmasExternasPorId = new Map();

  function reindexarExternas() {
    externasPorCodigo.clear();
    turmasExternasPorId.clear();
    for (const [cod, bruta] of externasBrutas.entries()) {
      const norm = normalizarDisciplinaExterna(bruta);
      if (!norm) continue;
      externasPorCodigo.set(cod, norm);
      for (const t of norm.turmas) turmasExternasPorId.set(t.id, t);
    }
  }

  for (const bruta of carregarDisciplinasExternas(semestreId, cursoId)) {
    const norm = normalizarDisciplinaExterna(bruta);
    if (!norm || dados.disciplinasPorCodigo.has(norm.codigo)) continue;
    externasBrutas.set(norm.codigo, {
      codigo: norm.codigo,
      nome: norm.nome,
      cursoOrigem: norm.cursoOrigem,
      cargaHoraria: norm.cargaHoraria,
      turmaNumero: norm.turmas[0]?.numero ?? 'T01',
      professor: norm.turmas[0]?.professores[0] ?? '',
      horarios: (norm.turmas[0]?.horarios ?? []).map((h) => ({
        dia: h.dia,
        inicio: h.inicio,
        fim: h.fim,
        local: h.local === 'A definir' ? '' : h.local,
      })),
    });
  }
  reindexarExternas();

  for (const { codigo, numero } of carregarSelecoes(semestreId, cursoId)) {
    const disciplina =
      externasPorCodigo.get(codigo) ?? dados.disciplinasPorCodigo.get(codigo);
    const turma = disciplina?.turmas.find((t) => t.numero === numero) ?? (disciplina?.externa ? disciplina.turmas[0] : null);
    if (turma && !selecao.has(codigo)) selecao.set(codigo, turma);
  }

  function persistirENotificar({ salvarExt = false } = {}) {
    if (salvarExt) {
      salvarDisciplinasExternas([...externasBrutas.values()], semestreId, cursoId);
    }
    salvarSelecoes(
      [...selecao.values()].map((t) => ({ codigo: t.disciplina.codigo, numero: t.numero })),
      semestreId,
      cursoId
    );
    assinantes.forEach((fn) => fn());
  }

  function obterDisciplina(codigo) {
    return externasPorCodigo.get(codigo) ?? dados.disciplinasPorCodigo.get(codigo) ?? null;
  }

  function obterTurma(turmaId) {
    return turmasExternasPorId.get(turmaId) ?? dados.turmasPorId.get(turmaId) ?? null;
  }

  return {
    obterTodasDisciplinas() {
      const ext = [...externasPorCodigo.values()].sort((a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR')
      );
      return [...ext, ...dados.disciplinas];
    },
    obterDisciplina,
    obterTurma,
    obterExternaBruta(codigo) {
      const bruta = externasBrutas.get(codigo);
      if (!bruta) return null;
      return {
        ...bruta,
        horarios: bruta.horarios.map((h) => ({ ...h })),
      };
    },
    obterSelecionadas() {
      return [...selecao.values()];
    },
    turmaSelecionadaDe(codigo) {
      return selecao.get(codigo) ?? null;
    },
    estaSelecionada(turmaId) {
      const turma = obterTurma(turmaId);
      return !!turma && selecao.get(turma.disciplina.codigo)?.id === turmaId;
    },
    adicionar(turmaId) {
      const turma = obterTurma(turmaId);
      if (!turma) return { acao: 'invalida' };
      const anterior = selecao.get(turma.disciplina.codigo) ?? null;
      if (anterior?.id === turmaId) return { acao: 'ja-existe', turma };
      selecao.set(turma.disciplina.codigo, turma);
      persistirENotificar();
      return { acao: anterior ? 'trocada' : 'adicionada', turma, anterior };
    },
    remover(codigo) {
      const turma = selecao.get(codigo);
      if (!turma) return null;
      selecao.delete(codigo);
      persistirENotificar();
      return turma;
    },
    salvarExterna(formulario, { codigoOriginal = null, selecionarNaGrade = true } = {}) {
      const codigo = String(formulario?.codigo ?? '').trim().toUpperCase();
      const nome = String(formulario?.nome ?? '').trim();
      if (!codigo) return { ok: false, motivo: 'Informe o código da disciplina.' };
      if (!nome) return { ok: false, motivo: 'Informe o nome da disciplina.' };

      if (dados.disciplinasPorCodigo.has(codigo)) {
        return {
          ok: false,
          motivo: `O código ${codigo} já faz parte da lista oficial de disciplinas deste semestre.`,
        };
      }
      if (codigo !== codigoOriginal && externasBrutas.has(codigo)) {
        return {
          ok: false,
          motivo: `Você já cadastrou uma disciplina de outro curso com o código ${codigo}.`,
        };
      }

      const registro = {
        codigo,
        nome,
        cursoOrigem: String(formulario?.cursoOrigem ?? '').trim(),
        cargaHoraria: formulario?.cargaHoraria ? Number(formulario.cargaHoraria) : null,
        turmaNumero: String(formulario?.turmaNumero ?? '').trim() || 'T01',
        professor: String(formulario?.professor ?? '').trim(),
        horarios: Array.isArray(formulario?.horarios)
          ? formulario.horarios.map((h) => ({
              dia: String(h.dia ?? '').trim().toUpperCase(),
              inicio: String(h.inicio ?? '').trim(),
              fim: String(h.fim ?? '').trim(),
              local: String(h.local ?? '').trim(),
            }))
          : [],
      };

      const norm = normalizarDisciplinaExterna(registro);
      if (!norm) {
        return { ok: false, motivo: 'Não foi possível salvar os dados informados.' };
      }

      const estavaSelecionada = codigoOriginal ? selecao.has(codigoOriginal) : false;
      if (codigoOriginal && codigoOriginal !== codigo) {
        externasBrutas.delete(codigoOriginal);
        selecao.delete(codigoOriginal);
      }

      externasBrutas.set(codigo, registro);
      reindexarExternas();

      const discAtual = externasPorCodigo.get(codigo);
      const turmaAtual = discAtual.turmas[0];
      if (selecionarNaGrade || estavaSelecionada) {
        selecao.set(codigo, turmaAtual);
      }

      persistirENotificar({ salvarExt: true });
      return {
        ok: true,
        editada: Boolean(codigoOriginal),
        disciplina: discAtual,
        turma: turmaAtual,
      };
    },
    excluirExterna(codigo) {
      if (!externasBrutas.has(codigo)) return null;
      const removida = externasPorCodigo.get(codigo);
      externasBrutas.delete(codigo);
      selecao.delete(codigo);
      reindexarExternas();
      persistirENotificar({ salvarExt: true });
      return removida;
    },
    limpar() {
      if (selecao.size === 0) return;
      selecao.clear();
      persistirENotificar();
    },
    assinar(fn) {
      assinantes.add(fn);
      return () => assinantes.delete(fn);
    },
  };
}
