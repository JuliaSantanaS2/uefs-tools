import {
  construirGrafo,
  validarMovimentacao,
  validarRemocaoSemestre,
  validarStatus,
  verificarDisponibilidade,
} from '../domain/graph.js';
import { criarSemestresPadrao, normalizarRotuloFerias } from '../domain/semestres.js';
import { carregarPlanoSalvo, salvarPlano } from './storage.js';

const MAX_SEMESTRES = 16;

/**
 * Estado reativo do Organizador da Graduação.
 * Mantém sincronizadas a Árvore de Dependências e a visualização por Colunas,
 * com suporte a semestres regulares extras e semestres de férias (ex.: 2026.2E).
 */
export function criarStoreGraduacao(curriculo) {
  const componentes = curriculo.componentes;
  const grafo = construirGrafo(componentes);
  const semestresPadrao = curriculo.total_semestres_padrao ?? 10;
  const assinantes = new Set();

  const estado = criarEstadoInicial(componentes, semestresPadrao, carregarPlanoSalvo());

  function persistirENotificar() {
    salvarPlano(estado);
    assinantes.forEach((fn) => fn());
  }

  function renumerarRegularesExtras() {
    let num = semestresPadrao;
    for (const s of estado.semestres) {
      if (s.tipo === 'regular' && !s.padrao) {
        num++;
        s.numeroPadrao = num;
        s.rotulo = `${num}º SEM`;
        s.rotuloLongo = `${num}º semestre`;
      }
    }
  }

  function resolverComponente(comp) {
    const pers = estado.personalizacoes[comp.id];
    const codigo = pers?.codigo || comp.codigo || 'XXX000';
    const nome = pers?.nome || comp.nome;
    const nomeCurto = pers?.nome || comp.nome_curto || comp.nome;
    const cargaHoraria = pers?.cargaHoraria || comp.carga_horaria;
    const statusAtual = estado.status[comp.id] ?? 'pendente';
    const semId = estado.alocacoes[comp.id] ?? null;
    const semObj = semId ? estado.semestres.find((s) => s.id === semId) : null;

    const disponibilidade =
      statusAtual === 'pendente'
        ? verificarDisponibilidade({
            id: comp.id,
            componentes,
            statusMap: estado.status,
            personalizacoes: estado.personalizacoes,
            grafo,
          })
        : { pode: true, motivo: '' };

    const situacaoVisual =
      statusAtual === 'concluida'
        ? 'concluida'
        : statusAtual === 'cursando'
          ? 'cursando'
          : disponibilidade.pode
            ? 'disponivel'
            : 'bloqueada';

    return {
      ...comp,
      codigoExibicao: codigo,
      nomeExibicao: nome,
      nomeCurtoExibicao: nomeCurto,
      cargaExibicao: cargaHoraria,
      personalizada: Boolean(pers && (pers.codigo || pers.nome)),
      semestreAlocado: semId,
      semestreRotulo: semObj ? semObj.rotuloLongo || semObj.rotulo : 'Pendente',
      statusAtual,
      situacaoVisual,
      motivoBloqueio: disponibilidade.motivo,
      peso: grafo.peso(comp.id),
    };
  }

  function normalizarDestino(destino) {
    if (destino == null || destino === '' || destino === 'pendente') return null;
    return String(destino);
  }

  return {
    curriculo,
    componentes,
    grafo,
    semestresPadrao,

    obterEstado() {
      return {
        alocacoes: { ...estado.alocacoes },
        status: { ...estado.status },
        personalizacoes: { ...estado.personalizacoes },
        semestres: estado.semestres.map((s) => ({ ...s })),
        numSemestres: estado.semestres.length,
      };
    },

    obterComponentesResolvidos() {
      return componentes.map(resolverComponente);
    },

    obterComponente(id) {
      const comp = grafo.porId.get(id);
      return comp ? resolverComponente(comp) : null;
    },

    /** Retorna o conjunto de códigos já escolhidos em OUTRAS vagas editáveis. */
    obterCodigosOptativasEmUso(ignorarId = null) {
      const usados = new Set();
      for (const [slotId, pers] of Object.entries(estado.personalizacoes)) {
        if (slotId === ignorarId) continue;
        const cod = String(pers?.codigo ?? '').trim().toUpperCase();
        if (cod) usados.add(cod);
      }
      return usados;
    },

    validarMover(id, destino) {
      return validarMovimentacao({
        id,
        destino: normalizarDestino(destino),
        componentes,
        alocacoes: estado.alocacoes,
        personalizacoes: estado.personalizacoes,
        semestres: estado.semestres,
        grafo,
      });
    },

    mover(id, destino) {
      const destNorm = normalizarDestino(destino);
      const atual = estado.alocacoes[id] ?? null;
      if (atual === destNorm) return { ok: true, semAlteracao: true };

      const validacao = this.validarMover(id, destNorm);
      if (!validacao.ok) return validacao;

      estado.alocacoes[id] = destNorm;
      persistirENotificar();
      return { ok: true };
    },

    definirStatus(id, novoStatus) {
      const atual = estado.status[id] ?? 'pendente';
      if (atual === novoStatus) return { ok: true, semAlteracao: true };

      const validacao = validarStatus({
        id,
        novoStatus,
        componentes,
        statusMap: estado.status,
        personalizacoes: estado.personalizacoes,
        grafo,
      });
      if (!validacao.ok) return validacao;

      estado.status[id] = novoStatus;
      persistirENotificar();
      return { ok: true };
    },

    /** Marca todas as disciplinas alocadas em um semestre (respeitando pré-requisitos). */
    marcarSemestre(semId, novoStatus) {
      const idNorm = String(semId);
      const naColuna = componentes.filter((c) => estado.alocacoes[c.id] === idNorm);
      if (!naColuna.length) return { ok: false, motivo: 'Não há disciplinas neste semestre.' };

      const ordenadas = [...naColuna].sort((a, b) => (a.requisito_ch ? 1 : 0) - (b.requisito_ch ? 1 : 0));
      const copiaStatus = { ...estado.status };
      const bloqueadas = [];

      for (const comp of ordenadas) {
        if ((copiaStatus[comp.id] ?? 'pendente') === novoStatus) continue;
        const res = validarStatus({
          id: comp.id,
          novoStatus,
          componentes,
          statusMap: copiaStatus,
          personalizacoes: estado.personalizacoes,
          grafo,
        });
        if (res.ok) copiaStatus[comp.id] = novoStatus;
        else bloqueadas.push({ id: comp.id, motivo: res.motivo });
      }

      const houveMudanca = ordenadas.some(
        (c) => (estado.status[c.id] ?? 'pendente') !== (copiaStatus[c.id] ?? 'pendente')
      );
      if (!houveMudanca && bloqueadas.length) {
        return { ok: false, motivo: bloqueadas[0].motivo };
      }

      estado.status = copiaStatus;
      persistirENotificar();
      return { ok: true, bloqueadas };
    },

    personalizar(id, { codigo, nome, cargaHoraria }) {
      const comp = grafo.porId.get(id);
      if (!comp || !comp.editavel) return { ok: false, motivo: 'Este componente não é editável.' };

      const codLimpo = String(codigo ?? '').trim().toUpperCase();
      const nomeLimpo = String(nome ?? '').trim();
      const chNum = Number(cargaHoraria);

      if (!codLimpo && !nomeLimpo) {
        delete estado.personalizacoes[id];
        persistirENotificar();
        return { ok: true };
      }

      // Impede escolher o mesmo código de optativa em duas vagas diferentes
      if (codLimpo) {
        const emUso = this.obterCodigosOptativasEmUso(id);
        if (emUso.has(codLimpo)) {
          return {
            ok: false,
            motivo: `A disciplina ${codLimpo} já foi selecionada em outra vaga de optativa.`,
          };
        }
      }

      estado.personalizacoes[id] = {
        codigo: codLimpo || comp.codigo || '',
        nome: nomeLimpo || comp.nome,
        cargaHoraria: Number.isFinite(chNum) && chNum > 0 ? Math.round(chNum) : comp.carga_horaria,
      };

      persistirENotificar();
      return { ok: true };
    },

    /**
     * Adiciona um novo semestre regular (no final) ou um semestre de férias
     * com "E" ao final (ex.: 2026.2E), podendo inseri-lo após qualquer semestre.
     */
    adicionarSemestre({ tipo = 'regular', rotulo = '', aposSemId = null } = {}) {
      if (estado.semestres.length >= MAX_SEMESTRES) {
        return { ok: false, motivo: `Limite máximo de ${MAX_SEMESTRES} semestres atingido.` };
      }

      let novo;
      if (tipo === 'ferias') {
        const rotuloNorm = normalizarRotuloFerias(rotulo);
        const jaExiste = estado.semestres.some(
          (s) => s.tipo === 'ferias' && s.rotulo.toUpperCase() === rotuloNorm
        );
        if (jaExiste) {
          return { ok: false, motivo: `Já existe um semestre de férias chamado ${rotuloNorm}.` };
        }
        novo = {
          id: `ferias-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          numeroPadrao: null,
          rotulo: rotuloNorm,
          rotuloLongo: `${rotuloNorm} (Férias)`,
          tipo: 'ferias',
          padrao: false,
        };

        const idxApos = aposSemId ? estado.semestres.findIndex((s) => s.id === String(aposSemId)) : -1;
        if (idxApos >= 0) {
          estado.semestres.splice(idxApos + 1, 0, novo);
        } else {
          estado.semestres.push(novo);
        }
      } else {
        const proximoNum =
          semestresPadrao + estado.semestres.filter((s) => s.tipo === 'regular' && !s.padrao).length + 1;
        let novoId = String(proximoNum);
        while (estado.semestres.some((s) => s.id === novoId)) {
          novoId = `reg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
        }
        novo = {
          id: novoId,
          numeroPadrao: proximoNum,
          rotulo: `${proximoNum}º SEM`,
          rotuloLongo: `${proximoNum}º semestre`,
          tipo: 'regular',
          padrao: false,
        };
        estado.semestres.push(novo);
      }

      persistirENotificar();
      return { ok: true, semestre: { ...novo }, numSemestres: estado.semestres.length };
    },

    /** Exclui apenas semestres adicionados (regulares > 10 ou de férias). */
    removerSemestre(semId, { moverParaPendentes = false } = {}) {
      const idNorm = String(semId);
      const alvo = estado.semestres.find((s) => s.id === idNorm);
      if (!alvo) return { ok: false, motivo: 'Semestre não encontrado.' };
      if (alvo.padrao) {
        return {
          ok: false,
          motivo: `Os ${semestresPadrao} semestres padrão do fluxograma não podem ser excluídos.`,
        };
      }

      const validacao = validarRemocaoSemestre({
        semId: idNorm,
        componentes,
        alocacoes: estado.alocacoes,
        personalizacoes: estado.personalizacoes,
        semestres: estado.semestres,
        grafo,
      });
      if (!validacao.ok) return validacao;

      if (validacao.quantidade > 0 && !moverParaPendentes) {
        return {
          ok: false,
          precisaConfirmar: true,
          quantidade: validacao.quantidade,
          rotulo: alvo.rotuloLongo || alvo.rotulo,
        };
      }

      estado.alocacoes = validacao.simulado;
      estado.semestres = estado.semestres.filter((s) => s.id !== idNorm);
      renumerarRegularesExtras();
      persistirENotificar();
      return {
        ok: true,
        rotulo: alvo.rotuloLongo || alvo.rotulo,
        movidas: validacao.quantidade,
        numSemestres: estado.semestres.length,
      };
    },

    restaurarPadrao() {
      const limpo = criarEstadoInicial(componentes, semestresPadrao, null);
      estado.alocacoes = limpo.alocacoes;
      estado.status = limpo.status;
      estado.personalizacoes = limpo.personalizacoes;
      estado.semestres = limpo.semestres;
      persistirENotificar();
    },

    assinar(fn) {
      assinantes.add(fn);
      return () => assinantes.delete(fn);
    },
  };
}

function criarEstadoInicial(componentes, semestresPadrao, salvo) {
  let semestres = criarSemestresPadrao(semestresPadrao);

  // Restaura semestres da v2 (incluindo semestres de férias) ou migra da v1 (numSemestres)
  if (Array.isArray(salvo?.semestres) && salvo.semestres.length >= semestresPadrao) {
    const idsVistos = new Set();
    const validos = [];
    for (const s of salvo.semestres) {
      if (!s || !s.id || idsVistos.has(String(s.id))) continue;
      const idStr = String(s.id);
      idsVistos.add(idStr);
      const tipo = s.tipo === 'ferias' ? 'ferias' : 'regular';
      const padrao = Boolean(s.padrao) && tipo === 'regular' && Number(s.numeroPadrao) >= 1 && Number(s.numeroPadrao) <= semestresPadrao;
      validos.push({
        id: idStr,
        numeroPadrao: tipo === 'regular' ? Number(s.numeroPadrao) || null : null,
        rotulo: String(s.rotulo || (tipo === 'ferias' ? '2026.2E' : `${s.numeroPadrao}º SEM`)),
        rotuloLongo: String(s.rotuloLongo || s.rotulo || `${s.numeroPadrao}º semestre`),
        tipo,
        padrao,
      });
    }
    const temTodosPadrao = criarSemestresPadrao(semestresPadrao).every((p) =>
      validos.some((v) => v.id === p.id)
    );
    if (temTodosPadrao) semestres = validos.slice(0, MAX_SEMESTRES);
  } else if (salvo?.numSemestres && Number.isInteger(salvo.numSemestres) && salvo.numSemestres > semestresPadrao) {
    const extra = Math.min(MAX_SEMESTRES, salvo.numSemestres);
    for (let s = semestresPadrao + 1; s <= extra; s++) {
      semestres.push({
        id: String(s),
        numeroPadrao: s,
        rotulo: `${s}º SEM`,
        rotuloLongo: `${s}º semestre`,
        tipo: 'regular',
        padrao: false,
      });
    }
  }

  const idsValidos = new Set(semestres.map((s) => s.id));
  const alocacoes = {};
  const status = {};
  const personalizacoes = {};

  for (const c of componentes) {
    const semSalvo = salvo?.alocacoes?.[c.id];
    if (semSalvo === null) {
      alocacoes[c.id] = null;
    } else if (semSalvo != null && idsValidos.has(String(semSalvo))) {
      alocacoes[c.id] = String(semSalvo);
    } else {
      alocacoes[c.id] = String(c.semestre_padrao);
    }

    const stSalvo = salvo?.status?.[c.id];
    status[c.id] = stSalvo === 'concluida' || stSalvo === 'cursando' ? stSalvo : 'pendente';

    const pers = salvo?.personalizacoes?.[c.id];
    if (c.editavel && pers && typeof pers === 'object') {
      personalizacoes[c.id] = {
        codigo: String(pers.codigo ?? ''),
        nome: String(pers.nome ?? ''),
        cargaHoraria: Number(pers.cargaHoraria) || c.carga_horaria,
      };
    }
  }

  return { alocacoes, status, personalizacoes, semestres };
}
