import {
  construirGrafo,
  obterPrerequisitosPendentes,
  validarMovimentacao,
  validarRemocaoSemestre,
  validarStatus,
  verificarDisponibilidade,
} from '../domain/graph.js';
import { criarSemestresPadrao, normalizarRotuloFerias } from '../domain/semestres.js';
import { carregarPlanoSalvo, salvarPlano } from './storage.js';

const MAX_SEMESTRES = 16;

function montarComponenteExterno(bruto) {
  const codigo = String(bruto?.codigo ?? '').trim().toUpperCase();
  const nome = String(bruto?.nome ?? '').trim();
  const cursoOrigem = String(bruto?.cursoOrigem ?? '').trim();
  const chNum = Number(bruto?.carga_horaria ?? bruto?.cargaHoraria);
  const cargaHoraria = Number.isFinite(chNum) && chNum > 0 ? Math.round(chNum) : 60;

  return {
    id: String(bruto.id),
    codigo,
    nome,
    nome_curto: nome,
    cursoOrigem,
    carga_horaria: cargaHoraria,
    semestre_padrao: null,
    grupo: 'OUTRO_CURSO',
    tipo: 'Disciplina de outro curso',
    prerequisitos: [],
    editavel: true,
    externa: true,
    arvore: null,
  };
}

/**
 * Estado reativo do Organizador da Graduação.
 * Mantém sincronizadas a Árvore de Dependências e a visualização por Colunas,
 * com suporte a semestres regulares extras, semestres de férias (ex.: 2026.2E)
 * e disciplinas extras cursadas em outro curso.
 */
export function criarStoreGraduacao(curriculo, cursoId = 'ecomp') {
  const componentesOficiais = curriculo.componentes;
  const semestresPadrao = curriculo.total_semestres_padrao ?? 10;
  const assinantes = new Set();

  const estado = criarEstadoInicial(componentesOficiais, semestresPadrao, carregarPlanoSalvo(cursoId));
  let todosComponentes = [...componentesOficiais, ...estado.extras];
  let grafo = construirGrafo(todosComponentes);

  function reconstruirIndices() {
    todosComponentes = [...componentesOficiais, ...estado.extras];
    grafo = construirGrafo(todosComponentes);
  }

  function persistirENotificar() {
    salvarPlano(estado, cursoId);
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
    const codigo = comp.externa ? comp.codigo : pers?.codigo || comp.codigo || 'XXX000';
    const nome = comp.externa ? comp.nome : pers?.nome || comp.nome;
    const nomeCurto = comp.externa ? comp.nome_curto || comp.nome : pers?.nome || comp.nome_curto || comp.nome;
    const cargaHoraria = comp.externa ? comp.carga_horaria : pers?.cargaHoraria || comp.carga_horaria;
    const statusAtual = estado.status[comp.id] ?? 'pendente';
    const semId = estado.alocacoes[comp.id] ?? null;
    const semObj = semId ? estado.semestres.find((s) => s.id === semId) : null;

    const disponibilidade =
      statusAtual === 'pendente'
        ? verificarDisponibilidade({
            id: comp.id,
            componentes: todosComponentes,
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

    const prerequisitosPendentes =
      semId != null
        ? obterPrerequisitosPendentes({
            id: comp.id,
            alocacoes: estado.alocacoes,
            statusMap: estado.status,
            grafo,
          })
        : [];

    return {
      ...comp,
      codigoExibicao: codigo,
      nomeExibicao: nome,
      nomeCurtoExibicao: nomeCurto,
      cargaExibicao: cargaHoraria,
      personalizada: comp.externa ? true : Boolean(pers && (pers.codigo || pers.nome)),
      semestreAlocado: semId,
      semestreRotulo: semObj ? semObj.rotuloLongo || semObj.rotulo : 'Pendente',
      statusAtual,
      situacaoVisual,
      motivoBloqueio: disponibilidade.motivo,
      prerequisitosPendentes,
      temPrerequisitoPendente: prerequisitosPendentes.length > 0,
      peso: grafo.peso(comp.id),
    };
  }

  function normalizarDestino(destino) {
    if (destino == null || destino === '' || destino === 'pendente') return null;
    return String(destino);
  }

  function codigoJaExisteNoPlano(codigoUpper, ignorarId = null) {
    for (const c of componentesOficiais) {
      if (c.id === ignorarId) continue;
      if (c.codigo && c.codigo.toUpperCase() === codigoUpper) return true;
    }
    for (const [slotId, pers] of Object.entries(estado.personalizacoes)) {
      if (slotId === ignorarId) continue;
      if (String(pers?.codigo ?? '').trim().toUpperCase() === codigoUpper) return true;
    }
    for (const ext of estado.extras) {
      if (ext.id === ignorarId) continue;
      if (ext.codigo.toUpperCase() === codigoUpper) return true;
    }
    return false;
  }

  return {
    curriculo,
    semestresPadrao,

    get componentes() {
      return todosComponentes;
    },

    get componentesOficiais() {
      return componentesOficiais;
    },

    get grafo() {
      return grafo;
    },

    obterEstado() {
      return {
        alocacoes: { ...estado.alocacoes },
        status: { ...estado.status },
        personalizacoes: { ...estado.personalizacoes },
        semestres: estado.semestres.map((s) => ({ ...s })),
        extras: estado.extras.map((e) => ({ ...e })),
        numSemestres: estado.semestres.length,
      };
    },

    obterComponentesResolvidos() {
      return todosComponentes.map(resolverComponente);
    },

    obterComponentesExtras() {
      return estado.extras.map(resolverComponente);
    },

    obterComponente(id) {
      const comp = grafo.porId.get(id);
      return comp ? resolverComponente(comp) : null;
    },

    /** Retorna o conjunto de códigos já escolhidos em OUTRAS vagas editáveis ou disciplinas extras. */
    obterCodigosOptativasEmUso(ignorarId = null) {
      const usados = new Set();
      for (const [slotId, pers] of Object.entries(estado.personalizacoes)) {
        if (slotId === ignorarId) continue;
        const cod = String(pers?.codigo ?? '').trim().toUpperCase();
        if (cod) usados.add(cod);
      }
      for (const ext of estado.extras) {
        if (ext.id === ignorarId) continue;
        if (ext.codigo) usados.add(ext.codigo.toUpperCase());
      }
      return usados;
    },

    validarMover(id, destino) {
      return validarMovimentacao({
        id,
        destino: normalizarDestino(destino),
        componentes: todosComponentes,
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
        componentes: todosComponentes,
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
      const naColuna = todosComponentes.filter((c) => estado.alocacoes[c.id] === idNorm);
      if (!naColuna.length) return { ok: false, motivo: 'Não há disciplinas neste semestre.' };

      const ordenadas = [...naColuna].sort((a, b) => (a.requisito_ch ? 1 : 0) - (b.requisito_ch ? 1 : 0));
      const copiaStatus = { ...estado.status };
      const bloqueadas = [];

      for (const comp of ordenadas) {
        if ((copiaStatus[comp.id] ?? 'pendente') === novoStatus) continue;
        const res = validarStatus({
          id: comp.id,
          novoStatus,
          componentes: todosComponentes,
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
      if (comp.externa) {
        return this.atualizarDisciplinaExterna(id, { codigo, nome, cargaHoraria });
      }

      const codLimpo = String(codigo ?? '').trim().toUpperCase();
      const nomeLimpo = String(nome ?? '').trim();
      const chNum = Number(cargaHoraria);

      if (!codLimpo && !nomeLimpo) {
        delete estado.personalizacoes[id];
        persistirENotificar();
        return { ok: true };
      }

      if (codLimpo) {
        const emUso = this.obterCodigosOptativasEmUso(id);
        if (emUso.has(codLimpo)) {
          return {
            ok: false,
            motivo: `A disciplina ${codLimpo} já foi selecionada em outra vaga.`,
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

    /** Adiciona uma disciplina cursada em outro curso ao planejamento da graduação. */
    adicionarDisciplinaExterna({
      codigo,
      nome,
      cursoOrigem = '',
      cargaHoraria = 60,
      semestreId = null,
      status = 'pendente',
    }) {
      const codLimpo = String(codigo ?? '').trim().toUpperCase();
      const nomeLimpo = String(nome ?? '').trim();
      if (!codLimpo) return { ok: false, motivo: 'Informe o código da disciplina.' };
      if (!nomeLimpo) return { ok: false, motivo: 'Informe o nome da disciplina.' };
      if (codigoJaExisteNoPlano(codLimpo)) {
        return {
          ok: false,
          motivo: `A disciplina ${codLimpo} já está cadastrada no seu planejamento.`,
        };
      }

      const destNorm = normalizarDestino(semestreId);
      const semValido = destNorm && estado.semestres.some((s) => s.id === destNorm) ? destNorm : null;
      const stValido = status === 'concluida' || status === 'cursando' ? status : 'pendente';

      let novoId = `EXT_CURSO_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      while (grafo.porId.has(novoId)) {
        novoId = `EXT_CURSO_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      }

      const nova = montarComponenteExterno({
        id: novoId,
        codigo: codLimpo,
        nome: nomeLimpo,
        cursoOrigem,
        cargaHoraria,
      });

      estado.extras.push(nova);
      estado.alocacoes[novoId] = semValido;
      estado.status[novoId] = stValido;
      reconstruirIndices();
      persistirENotificar();
      return { ok: true, componente: resolverComponente(nova) };
    },

    /** Atualiza os dados de uma disciplina de outro curso já cadastrada. */
    atualizarDisciplinaExterna(id, { codigo, nome, cursoOrigem, cargaHoraria }) {
      const idx = estado.extras.findIndex((e) => e.id === id);
      if (idx < 0) return { ok: false, motivo: 'Disciplina de outro curso não encontrada.' };

      const atual = estado.extras[idx];
      const codLimpo = String(codigo ?? atual.codigo).trim().toUpperCase();
      const nomeLimpo = String(nome ?? atual.nome).trim();
      if (!codLimpo) return { ok: false, motivo: 'Informe o código da disciplina.' };
      if (!nomeLimpo) return { ok: false, motivo: 'Informe o nome da disciplina.' };
      if (codigoJaExisteNoPlano(codLimpo, id)) {
        return {
          ok: false,
          motivo: `A disciplina ${codLimpo} já está cadastrada em outro card do planejamento.`,
        };
      }

      const chNum = Number(cargaHoraria);
      estado.extras[idx] = montarComponenteExterno({
        id,
        codigo: codLimpo,
        nome: nomeLimpo,
        cursoOrigem: cursoOrigem !== undefined ? cursoOrigem : atual.cursoOrigem,
        cargaHoraria: Number.isFinite(chNum) && chNum > 0 ? chNum : atual.carga_horaria,
      });

      reconstruirIndices();
      persistirENotificar();
      return { ok: true, componente: resolverComponente(estado.extras[idx]) };
    },

    /** Exclui permanentemente uma disciplina de outro curso do planejamento. */
    removerDisciplinaExterna(id) {
      const alvo = estado.extras.find((e) => e.id === id);
      if (!alvo) return { ok: false, motivo: 'Disciplina de outro curso não encontrada.' };

      estado.extras = estado.extras.filter((e) => e.id !== id);
      delete estado.alocacoes[id];
      delete estado.status[id];
      delete estado.personalizacoes[id];
      reconstruirIndices();
      persistirENotificar();
      return { ok: true, removida: alvo };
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
        componentes: todosComponentes,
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
      const limpo = criarEstadoInicial(componentesOficiais, semestresPadrao, null);
      estado.alocacoes = limpo.alocacoes;
      estado.status = limpo.status;
      estado.personalizacoes = limpo.personalizacoes;
      estado.semestres = limpo.semestres;
      estado.extras = limpo.extras;
      reconstruirIndices();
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

  // Restaura semestres da v2/v3 (incluindo semestres de férias) ou migra da v1 (numSemestres)
  if (Array.isArray(salvo?.semestres) && salvo.semestres.length >= semestresPadrao) {
    const idsVistos = new Set();
    const validos = [];
    for (const s of salvo.semestres) {
      if (!s || !s.id || idsVistos.has(String(s.id))) continue;
      const idStr = String(s.id);
      idsVistos.add(idStr);
      const tipo = s.tipo === 'ferias' ? 'ferias' : 'regular';
      const padrao =
        Boolean(s.padrao) &&
        tipo === 'regular' &&
        Number(s.numeroPadrao) >= 1 &&
        Number(s.numeroPadrao) <= semestresPadrao;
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
  } else if (
    salvo?.numSemestres &&
    Number.isInteger(salvo.numSemestres) &&
    salvo.numSemestres > semestresPadrao
  ) {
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
  const idsOficiais = new Set(componentes.map((c) => c.id));
  const alocacoes = {};
  const status = {};
  const personalizacoes = {};
  const extras = [];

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

  if (Array.isArray(salvo?.extras)) {
    const idsExtrasVistos = new Set();
    for (const raw of salvo.extras) {
      if (!raw || !raw.id || !raw.codigo || !raw.nome) continue;
      const extId = String(raw.id);
      if (idsOficiais.has(extId) || idsExtrasVistos.has(extId)) continue;
      idsExtrasVistos.add(extId);

      const ext = montarComponenteExterno(raw);
      if (!ext.codigo || !ext.nome) continue;
      extras.push(ext);

      const semSalvo = salvo?.alocacoes?.[extId];
      alocacoes[extId] = semSalvo != null && idsValidos.has(String(semSalvo)) ? String(semSalvo) : null;

      const stSalvo = salvo?.status?.[extId];
      status[extId] = stSalvo === 'concluida' || stSalvo === 'cursando' ? stSalvo : 'pendente';
    }
  }

  return { alocacoes, status, personalizacoes, semestres, extras };
}
