import { esc, debounce, pluralizar } from '../../shared/dom.js';
import { icone } from '../../shared/icons.js';
import { botaoTemaHtml } from '../../shared/theme.js';
import { toast } from '../../shared/toast.js';
import { confirmar } from '../../shared/confirm.js';
import { obterCursoAtivo } from '../../core/cursos.js';
import { carregarPlanoSalvo } from '../graduacao/data/storage.js';
import {
  carregarDadosDoCurso,
  escolherSemestreInicial,
  listarSemestresDoCurso,
} from './data/dataService.js';
import {
  removerHorarioLocal,
  salvarSemestreSessao,
} from './data/storage.js';
import { criarStore } from './data/store.js';
import { TIPOS, NOME_TIPO } from './data/normalizer.js';
import { TURNOS, NOME_DIA } from './domain/time.js';
import {
  aplicarFiltros,
  contarOcultasPelaGraduacao,
  contarPorTipo,
  criarFiltrosPadrao,
  haFiltrosAtivos,
  opcoesDeSemestre,
} from './domain/filters.js';
import { analisarProgressoGraduacao } from './domain/graduacaoSync.js';
import { detectarConflitos, mapearConflitos } from './domain/conflicts.js';
import { renderListaDisciplinas } from './components/listaDisciplinas.js';
import { renderAgenda } from './components/agenda.js';
import { renderPainelSelecionadas } from './components/painelSelecionadas.js';
import { abrirModalSugestoes } from './components/modalSugestoes.js';
import { abrirModalDetalheEvento } from './components/modalDetalheEvento.js';
import { abrirModalOutroCurso } from './components/modalOutroCurso.js';
import { abrirModalAtualizarHorario } from './components/modalAtualizarHorario.js';
import { abrirModalExportar } from './export/modalExportar.js';

const CHAVE_PAINEL = 'hub-apps:grade-semestral:painel-aberto';
const CHAVE_LATERAL = 'ecomp-tools:grade:lateral-recolhida';
const CHAVE_SYNC = 'ecomp-tools:grade:sync-graduacao';

export async function montarGrade(raiz) {
  const curso = obterCursoAtivo();
  const view = document.createElement('div');
  view.className = 'grade';
  view.innerHTML = `
    <div class="grade-carregando">
      <div class="spinner"></div>
      <p>Carregando horários de ${esc(curso.nome)}…</p>
    </div>`;
  raiz.appendChild(view);

  let fecharModal = null;
  let semestresDisponiveis = [];
  try {
    semestresDisponiveis = await listarSemestresDoCurso(curso);
  } catch {
    semestresDisponiveis = [];
  }

  function recarregarComSemestre(periodo) {
    salvarSemestreSessao(curso.id, periodo);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }

  // Caso o curso ainda não tenha nenhum horário cadastrado (nem oficial, nem Drive, nem local)
  if (!semestresDisponiveis.length) {
    view.innerHTML = templateSemHorario(curso);
    view.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-acao]');
      if (!btn) return;
      const acao = btn.dataset.acao;
      if (acao === 'atualizar-horario-ia' || acao === 'atualizar-horario-manual') {
        if (fecharModal) fecharModal();
        fecharModal = abrirModalAtualizarHorario({
          curso,
          modoInicial: acao === 'atualizar-horario-manual' ? 'manual' : 'ia',
          aoPublicar: (periodo) => recarregarComSemestre(periodo),
        });
      }
    });
    return () => {
      if (fecharModal) fecharModal();
    };
  }

  const semestreAtivo = escolherSemestreInicial(curso.id, semestresDisponiveis);
  const semestreItem =
    semestresDisponiveis.find((s) => s.id === semestreAtivo) ?? semestresDisponiveis[0];

  let dados;
  try {
    dados = await carregarDadosDoCurso(curso, semestreItem);
  } catch (erro) {
    view.innerHTML = `
      <div class="grade-carregando">
        ${icone('alerta')}
        <h1>Não foi possível carregar as disciplinas</h1>
        <p>${esc(erro.message)}</p>
        <div class="em-breve__acoes">
          <a href="#/" class="btn">${icone('voltar')} Voltar ao início</a>
          <button type="button" class="btn btn--primary" id="btn-tentar-novamente">Tentar novamente</button>
        </div>
      </div>`;
    view.querySelector('#btn-tentar-novamente').addEventListener('click', () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    return;
  }

  const store = criarStore(dados);
  let syncGraduacao = analisarProgressoGraduacao(dados.curriculo, carregarPlanoSalvo());

  const estado = {
    filtros: criarFiltrosPadrao(),
    expandidas: new Set(),
    painelAberto: localStorage.getItem(CHAVE_PAINEL) !== '0',
    lateralRecolhida: localStorage.getItem(CHAVE_LATERAL) === '1',
    syncAtivo: localStorage.getItem(CHAVE_SYNC) !== '0',
    abaMobile: 'agenda',
  };

  view.innerHTML = templateBase(dados, semestreItem.id, semestresDisponiveis, curso);
  view.dataset.aba = estado.abaMobile;
  view.classList.toggle('is-lateral-recolhida', estado.lateralRecolhida);

  const el = {
    lista: view.querySelector('#lista-disciplinas'),
    contador: view.querySelector('#contador-resultados'),
    barraSync: view.querySelector('#barra-sync-grad'),
    agenda: view.querySelector('#agenda'),
    conflitos: view.querySelector('#alerta-conflitos'),
    resumo: view.querySelector('#resumo-grade'),
    painel: view.querySelector('#painel-selecionadas'),
    busca: view.querySelector('#busca'),
    semestre: view.querySelector('#filtro-semestre'),
    turno: view.querySelector('#filtro-turno'),
    tipo: view.querySelector('#filtro-tipo'),
    limparFiltros: view.querySelector('#btn-limpar-filtros'),
    contadorMobile: view.querySelector('#contador-aba-selecionadas'),
    btnExportar: view.querySelector('#btn-exportar'),
  };

  function obterSyncEfetivo() {
    return syncGraduacao.temDados && estado.syncAtivo ? syncGraduacao : null;
  }

  function atualizarSyncGraduacao() {
    syncGraduacao = analisarProgressoGraduacao(dados.curriculo, carregarPlanoSalvo());
  }

  /* ------------------------------ Renderização ------------------------------ */

  function renderBarraSync(codigosSelecionados) {
    if (!dados.curriculo) {
      el.barraSync.innerHTML = '';
      return;
    }

    if (!syncGraduacao.temDados) {
      el.barraSync.innerHTML = `
        <div class="sync-bar sync-bar--convite">
          <span>Quer ocultar matérias já feitas e ver pré-requisitos?</span>
          <a href="#/graduacao" class="sync-link">Abrir Graduação ${icone('seta')}</a>
        </div>`;
      return;
    }

    const ocultas = contarOcultasPelaGraduacao(dados.disciplinas, syncGraduacao, codigosSelecionados);
    const ativo = estado.syncAtivo;
    const detalhe = ativo
      ? `${pluralizar(ocultas, 'oculta', 'ocultas')} · pesquisa mostra todas`
      : 'Desativado · exibindo todas as disciplinas';

    el.barraSync.innerHTML = `
      <div class="sync-bar ${ativo ? 'is-ativo' : ''}">
        <button type="button" class="sync-toggle" data-acao="toggle-sync" aria-pressed="${ativo}"
                title="Quando ligado, oculta disciplinas concluídas ou em curso na Graduação e destaca falta de pré-requisito">
          <span class="sync-toggle__switch" aria-hidden="true"></span>
          <span class="sync-toggle__texto">
            <strong>Sincronizar com a Graduação</strong>
            <small>${esc(detalhe)}</small>
          </span>
        </button>
        <a href="#/graduacao" class="btn btn--icon btn--sm btn--ghost" title="Editar disciplinas na Graduação" aria-label="Abrir Organizador da Graduação">
          ${icone('arvore')}
        </a>
      </div>`;
  }

  function atualizarOpcoesFiltros(disciplinas) {
    const semestres = opcoesDeSemestre(disciplinas);
    const porTipo = contarPorTipo(disciplinas);

    const semVal = estado.filtros.semestre;
    el.semestre.innerHTML = `<option value="">Todos</option>${semestres
      .map((s) => `<option value="${esc(s.valor)}">${esc(s.valor)} (${s.qtd})</option>`)
      .join('')}`;
    el.semestre.value = semestres.some((s) => s.valor === semVal) ? semVal : '';
    estado.filtros.semestre = el.semestre.value;

    const tipoVal = estado.filtros.tipo;
    el.tipo.innerHTML = `<option value="">Todos</option>${TIPOS.filter((t) => porTipo[t.id] > 0)
      .map((t) => `<option value="${t.id}">${esc(NOME_TIPO[t.id])} (${porTipo[t.id]})</option>`)
      .join('')}`;
    el.tipo.value = porTipo[tipoVal] > 0 ? tipoVal : '';
    estado.filtros.tipo = el.tipo.value;
  }

  function renderLista() {
    const todasDisciplinas = store.obterTodasDisciplinas();
    atualizarOpcoesFiltros(todasDisciplinas);

    const selecionadas = store.obterSelecionadas();
    const codigosSelecionados = new Set(selecionadas.map((t) => t.disciplina.codigo));
    const syncEfetivo = obterSyncEfetivo();

    renderBarraSync(codigosSelecionados);

    const itens = aplicarFiltros(todasDisciplinas, estado.filtros, {
      syncGraduacao: syncEfetivo,
      codigosSelecionados,
    });
    renderListaDisciplinas(el.lista, itens, { store, expandidas: estado.expandidas });
    el.contador.textContent = `${pluralizar(itens.length, 'disciplina')} de ${todasDisciplinas.length}`;
    el.limparFiltros.hidden = !haFiltrosAtivos(estado.filtros);
  }

  function renderGrade() {
    const selecionadas = store.obterSelecionadas();
    const conflitos = detectarConflitos(selecionadas);
    const mapa = mapearConflitos(conflitos);

    renderAgenda(el.agenda, selecionadas, mapa);
    renderAlertaConflitos(el.conflitos, conflitos);
    renderPainelSelecionadas(el.painel, selecionadas, mapa, {
      aberto: estado.abaMobile === 'selecionadas' ? true : estado.painelAberto,
    });

    const semHorario = selecionadas.filter((t) => t.semHorario).length;
    el.resumo.innerHTML = `
      ${pluralizar(selecionadas.length, 'disciplina')} na grade
      ${semHorario ? ` · <span class="texto-aviso">${semHorario} sem horário definido</span>` : ''}`;

    el.contadorMobile.textContent = selecionadas.length;
    el.contadorMobile.hidden = selecionadas.length === 0;

    el.btnExportar.disabled = selecionadas.length === 0;
    el.btnExportar.title = selecionadas.length
      ? 'Exportar grade em PDF ou Google Agenda'
      : 'Adicione disciplinas à grade para exportar';
  }

  function renderTudo() {
    renderLista();
    renderGrade();
  }

  /* --------------------------------- Ações --------------------------------- */

  function adicionarTurma(turmaId) {
    const resultado = store.adicionar(turmaId);
    if (resultado.acao === 'invalida' || resultado.acao === 'ja-existe') return;

    const { turma, anterior } = resultado;
    const nome = `${turma.disciplina.codigo} ${turma.numero}`;
    const choques = detectarConflitos(store.obterSelecionadas()).filter(
      (c) => c.a.id === turma.id || c.b.id === turma.id
    );

    if (choques.length) {
      const outras = [...new Set(choques.map((c) => (c.a.id === turma.id ? c.b : c.a).disciplina.codigo))];
      toast(`${nome} adicionada, mas choca com ${outras.join(', ')}`, 'warning', 4200);
    } else if (anterior) {
      toast(`Turma trocada: ${anterior.numero} → ${turma.numero} (${turma.disciplina.codigo})`, 'success');
    } else {
      toast(`${nome} adicionada à grade`, 'success');
    }
  }

  function removerDisciplina(codigo) {
    const turma = store.remover(codigo);
    if (turma) toast(`${turma.disciplina.codigo} removida da grade`, 'info');
  }

  async function limparTudo() {
    const qtd = store.obterSelecionadas().length;
    if (!qtd) return;
    const ok = await confirmar({
      titulo: 'Limpar toda a grade?',
      mensagem: `${pluralizar(qtd, 'disciplina será removida', 'disciplinas serão removidas')}. Essa ação não pode ser desfeita.`,
      textoConfirmar: 'Limpar tudo',
      perigo: true,
    });
    if (ok) {
      store.limpar();
      toast('Grade limpa', 'info');
    }
  }

  function abrirOutroCurso(codigoEdicao = null) {
    if (fecharModal) fecharModal();
    fecharModal = abrirModalOutroCurso({
      store,
      codigoEdicao,
      aoSalvar(res) {
        const { disciplina, turma, editada } = res;
        const choques = detectarConflitos(store.obterSelecionadas()).filter(
          (c) => c.a.id === turma.id || c.b.id === turma.id
        );
        if (choques.length) {
          const outras = [
            ...new Set(choques.map((c) => (c.a.id === turma.id ? c.b : c.a).disciplina.codigo)),
          ];
          toast(
            `${disciplina.codigo} ${editada ? 'atualizada' : 'adicionada'}, mas choca com ${outras.join(', ')}`,
            'warning',
            4200
          );
        } else {
          toast(
            editada
              ? `${disciplina.codigo} atualizada`
              : `${disciplina.codigo} (outro curso) adicionada à grade`,
            'success'
          );
        }
      },
      aoExcluir(removida) {
        estado.expandidas.delete(removida.codigo);
        toast(`${removida.codigo} excluída da sua lista`, 'info');
      },
    });
  }

  async function excluirDisciplinaExterna(codigo) {
    const disc = store.obterDisciplina(codigo);
    if (!disc?.externa) return;
    const ok = await confirmar({
      titulo: `Excluir ${disc.codigo}?`,
      mensagem: `A disciplina "${disc.nome}" será removida permanentemente da sua lista e da grade.`,
      textoConfirmar: 'Excluir disciplina',
      perigo: true,
    });
    if (!ok) return;
    store.excluirExterna(codigo);
    estado.expandidas.delete(codigo);
    toast(`${disc.codigo} excluída da sua lista`, 'info');
  }

  function focarDisciplina(codigo) {
    const disciplina = store.obterDisciplina(codigo);
    if (!disciplina) return;

    if (estado.lateralRecolhida) {
      estado.lateralRecolhida = false;
      localStorage.setItem(CHAVE_LATERAL, '0');
      view.classList.remove('is-lateral-recolhida');
    }

    const codigosSel = new Set(store.obterSelecionadas().map((t) => t.disciplina.codigo));
    const visivel =
      aplicarFiltros([disciplina], estado.filtros, {
        syncGraduacao: obterSyncEfetivo(),
        codigosSelecionados: codigosSel,
      }).length > 0;
    if (!visivel) {
      estado.filtros = criarFiltrosPadrao();
      sincronizarControlesDeFiltro();
    }
    estado.expandidas.add(codigo);
    trocarAbaMobile('disciplinas');
    renderLista();

    const card = el.lista.querySelector(`#disc-${CSS.escape(codigo)}`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.remove('is-destaque');
      void card.offsetWidth;
      card.classList.add('is-destaque');
    }
  }

  function sincronizarControlesDeFiltro() {
    el.busca.value = estado.filtros.busca;
    el.semestre.value = estado.filtros.semestre;
    el.turno.value = estado.filtros.turnos[0] ?? '';
    el.tipo.value = estado.filtros.tipo;
  }

  function trocarAbaMobile(aba) {
    estado.abaMobile = aba;
    view.dataset.aba = aba;
    view.querySelectorAll('[data-aba-alvo]').forEach((b) => {
      if (!b.closest('.nav-mobile')) return;
      const ativa = b.dataset.abaAlvo === aba;
      b.classList.toggle('is-ativa', ativa);
      b.setAttribute('aria-selected', String(ativa));
    });
    if (aba === 'selecionadas') renderGrade();
  }

  function lidarCliqueEvento(codigo, turmaId) {
    if (window.matchMedia('(max-width: 960px)').matches) {
      const turma = store.obterTurma(turmaId);
      if (!turma) return;
      const conflitos = detectarConflitos(store.obterSelecionadas());
      const mapa = mapearConflitos(conflitos);
      if (fecharModal) fecharModal();
      fecharModal = abrirModalDetalheEvento({
        turma,
        choques: mapa.get(turma.id),
        aoFocar: focarDisciplina,
        aoRemover: removerDisciplina,
        aoEditar: turma.disciplina.externa ? abrirOutroCurso : null,
      });
    } else {
      focarDisciplina(codigo);
    }
  }

  /* -------------------------------- Eventos -------------------------------- */

  view.addEventListener('change', (e) => {
    const selSem = e.target.closest('[data-semestre-select]');
    if (selSem && view.contains(selSem)) {
      const novo = selSem.value;
      if (novo && novo !== semestreItem.id) {
        salvarSemestreSessao(curso.id, novo);
        toast(`Horário alterado para ${novo}`, 'info', 2500);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    }
  });

  view.addEventListener('click', (e) => {
    const btnSemestre = e.target.closest('[data-semestre-troca]');
    if (btnSemestre && view.contains(btnSemestre)) {
      const novo = btnSemestre.dataset.semestreTroca;
      if (novo && novo !== semestreItem.id) {
        salvarSemestreSessao(curso.id, novo);
        toast(`Horário alterado para ${novo}`, 'info', 2500);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
      return;
    }

    const alvo = e.target.closest('[data-acao], [data-turno], [data-aba-alvo]');
    if (!alvo || !view.contains(alvo)) return;

    if (alvo.dataset.turno) {
      const t = alvo.dataset.turno;
      const lista = estado.filtros.turnos;
      estado.filtros.turnos = lista.includes(t) ? lista.filter((x) => x !== t) : [...lista, t];
      sincronizarControlesDeFiltro();
      renderLista();
      return;
    }

    if (alvo.dataset.abaAlvo) {
      trocarAbaMobile(alvo.dataset.abaAlvo);
      return;
    }

    const { acao, codigo, turma } = alvo.dataset;
    switch (acao) {
      case 'expandir':
        estado.expandidas.has(codigo) ? estado.expandidas.delete(codigo) : estado.expandidas.add(codigo);
        renderLista();
        break;
      case 'adicionar':
        adicionarTurma(turma);
        break;
      case 'remover':
        e.stopPropagation();
        removerDisciplina(codigo);
        break;
      case 'focar':
        focarDisciplina(codigo);
        break;
      case 'evento':
        lidarCliqueEvento(codigo, turma);
        break;
      case 'limpar':
        limparTudo();
        break;
      case 'toggle-painel':
        estado.painelAberto = !estado.painelAberto;
        localStorage.setItem(CHAVE_PAINEL, estado.painelAberto ? '1' : '0');
        renderGrade();
        break;
      case 'toggle-lateral':
        estado.lateralRecolhida = !estado.lateralRecolhida;
        localStorage.setItem(CHAVE_LATERAL, estado.lateralRecolhida ? '1' : '0');
        view.classList.toggle('is-lateral-recolhida', estado.lateralRecolhida);
        break;
      case 'toggle-sync':
        estado.syncAtivo = !estado.syncAtivo;
        localStorage.setItem(CHAVE_SYNC, estado.syncAtivo ? '1' : '0');
        renderLista();
        toast(
          estado.syncAtivo
            ? 'Sincronização com a Graduação ativada'
            : 'Sincronização desativada — mostrando todas as disciplinas',
          'info'
        );
        break;
      case 'limpar-filtros':
        estado.filtros = criarFiltrosPadrao();
        sincronizarControlesDeFiltro();
        renderLista();
        break;
      case 'add-outro-curso':
        abrirOutroCurso();
        break;
      case 'atualizar-horario':
        if (fecharModal) fecharModal();
        fecharModal = abrirModalAtualizarHorario({
          curso,
          modoInicial: 'ia',
          aoPublicar: (periodo) => recarregarComSemestre(periodo),
        });
        break;
      case 'editar-horario':
        if (fecharModal) fecharModal();
        fecharModal = abrirModalAtualizarHorario({
          curso,
          periodoInicial: semestreItem.id,
          payloadInicial: dados.rawPayload,
          modoInicial: 'manual',
          podeRestaurarOficial: dados.meta.temOficial && dados.meta.fonte !== 'oficial',
          aoPublicar: (periodo) => recarregarComSemestre(periodo),
          aoRestaurarOficial: (periodo) => {
            removerHorarioLocal(curso.id, periodo);
            toast(`Horário oficial ${periodo} restaurado`, 'info', 2600);
            recarregarComSemestre(periodo);
          },
        });
        break;
      case 'editar-externa':
        e.stopPropagation();
        abrirOutroCurso(codigo);
        break;
      case 'excluir-externa':
        e.stopPropagation();
        excluirDisciplinaExterna(codigo);
        break;
      case 'sugerir':
        if (fecharModal) fecharModal();
        fecharModal = abrirModalSugestoes({
          dados,
          store,
          syncGraduacao: obterSyncEfetivo(),
          aoAdicionar: adicionarTurma,
        });
        break;
      case 'exportar': {
        const selecionadas = store.obterSelecionadas();
        if (!selecionadas.length) return;
        const conflitos = detectarConflitos(selecionadas);
        const mapaConflitos = mapearConflitos(conflitos);
        if (fecharModal) fecharModal();
        fecharModal = abrirModalExportar({
          meta: dados.meta,
          selecionadas,
          conflitos,
          mapaConflitos,
        });
        break;
      }
    }
  });

  el.busca.addEventListener(
    'input',
    debounce(() => {
      estado.filtros.busca = el.busca.value;
      renderLista();
    }, 150)
  );
  el.semestre.addEventListener('change', () => {
    estado.filtros.semestre = el.semestre.value;
    renderLista();
  });
  el.turno.addEventListener('change', () => {
    estado.filtros.turnos = el.turno.value ? [el.turno.value] : [];
    renderLista();
  });
  el.tipo.addEventListener('change', () => {
    estado.filtros.tipo = el.tipo.value;
    renderLista();
  });

  const aoMudarStorage = (e) => {
    if (
      e.key &&
      (e.key.startsWith('hub-apps:grade-semestral:') ||
        e.key.startsWith('ecomp-tools:grade:externas:') ||
        e.key.startsWith(`uefs-tools:grade:${curso.id}:`) ||
        e.key === 'ecomp-tools:grade:semestre:v1')
    ) {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else if (e.key === 'ecomp-tools:graduacao:v1') {
      atualizarSyncGraduacao();
      renderLista();
    }
  };
  window.addEventListener('storage', aoMudarStorage);

  const cancelarAssinatura = store.assinar(renderTudo);
  trocarAbaMobile(estado.abaMobile);
  renderTudo();

  function desmontar() {
    cancelarAssinatura();
    window.removeEventListener('storage', aoMudarStorage);
    if (fecharModal) fecharModal();
  }
  return desmontar;
}

/* ------------------------------- Templates ------------------------------- */

function renderSeletorSemestres(semestresDisponiveis, semestreAtivo) {
  if (semestresDisponiveis.length <= 3) {
    return `
      <div class="grade-semestre-ctrl" role="group" aria-label="Alternar horário do semestre">
        <span class="grade-semestre-ctrl__label ocultar-mobile">Horário</span>
        ${semestresDisponiveis
          .map(
            (h) => `
              <button type="button"
                      class="grade-semestre-btn ${h.id === semestreAtivo ? 'is-ativo' : ''}"
                      data-semestre-troca="${esc(h.id)}"
                      aria-pressed="${h.id === semestreAtivo}">
                ${esc(h.rotulo)}
              </button>`
          )
          .join('')}
      </div>`;
  }

  return `
    <label class="grade-semestre-select-wrap" aria-label="Alternar horário do semestre">
      <span class="grade-semestre-ctrl__label ocultar-mobile">Horário</span>
      <select class="select select--sm grade-semestre-select" data-semestre-select>
        ${semestresDisponiveis
          .map(
            (h) => `<option value="${esc(h.id)}" ${h.id === semestreAtivo ? 'selected' : ''}>${esc(h.rotulo)}</option>`
          )
          .join('')}
      </select>
    </label>`;
}

function renderSeloFonte(meta) {
  if (!meta || meta.fonte === 'oficial') return '';
  const texto =
    meta.fonte === 'comunidade'
      ? `Enviado por aluno · v${meta.versao || 1}`
      : `Salvo neste navegador · v${meta.versao || 1}`;
  const titulo = meta.nota
    ? `${texto} — ${meta.nota}`
    : `${texto}. Clique em Editar para corrigir se encontrar algum erro.`;
  return `<span class="badge badge--gold grade-fonte-badge" title="${esc(titulo)}">${esc(texto)}</span>`;
}

function templateSemHorario(curso) {
  return `
    <header class="grade-topo">
      <div class="grade-topo__esq">
        <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
        <div>
          <h1 class="grade-topo__titulo">Organizador de Grade Semestral</h1>
          <p class="grade-topo__sub">${esc(curso.nome)} · UEFS</p>
        </div>
      </div>
      <div class="grade-topo__dir">
        ${botaoTemaHtml({ compacto: true })}
        <button type="button" class="btn btn--primary" data-acao="atualizar-horario-ia">
          ${icone('upload')} <span>Atualizar horário</span>
        </button>
      </div>
    </header>

    <section class="grade-sem-dados-wrap container">
      <div class="grade-sem-dados glass">
        <span class="em-atualizacao__dot-curso" style="--cor-curso:${esc(curso.tema.dot)}" aria-hidden="true"></span>
        <span class="badge badge--violet">${icone('calendario')} Colaborativo</span>
        <h2>Nenhum horário publicado para ${esc(curso.nome)} ainda</h2>
        <p>
          Você pode inaugurar o horário deste semestre em menos de 1 minuto — copiando o prompt pronto para uma IA (ChatGPT, Gemini ou Claude) com a foto/PDF do curso, ou inserindo manualmente.
        </p>
        <div class="grade-sem-dados__acoes">
          <button type="button" class="btn btn--primary" data-acao="atualizar-horario-ia">
            ${icone('copiar')} Importar com IA / JSON
          </button>
          <button type="button" class="btn" data-acao="atualizar-horario-manual">
            ${icone('editar')} Inserir manualmente
          </button>
          ${
            curso.url
              ? `<a href="${esc(curso.url)}" target="_blank" rel="noopener noreferrer" class="btn btn--ghost">
                  ${icone('externo')} Página do curso na UEFS
                </a>`
              : ''
          }
        </div>
      </div>
    </section>
  `;
}

function templateBase(dados, semestreAtivo, semestresDisponiveis, curso) {
  const { meta, disciplinas } = dados;
  const semestres = opcoesDeSemestre(disciplinas);
  const porTipo = contarPorTipo(disciplinas);

  return `
    <header class="grade-topo">
      <div class="grade-topo__esq">
        <a href="#/" class="btn btn--icon btn--ghost" aria-label="Voltar ao início" title="Voltar ao início">${icone('voltar')}</a>
        <div>
          <h1 class="grade-topo__titulo">Organizador de Grade Semestral</h1>
          <p class="grade-topo__sub">
            ${esc(curso?.nome || meta.curso)} · ${esc(meta.instituicao || 'UEFS')} · ${esc(meta.periodo)}
            ${renderSeloFonte(meta)}
          </p>
        </div>
      </div>
      <div class="grade-topo__dir">
        ${renderSeletorSemestres(semestresDisponiveis, semestreAtivo)}
        <button type="button" class="btn btn--sm btn--ghost grade-btn-editar-hor" data-acao="editar-horario" title="Corrigir ou editar este horário">
          ${icone('editar')} <span class="ocultar-mobile">Editar</span>
        </button>
        <button type="button" class="btn btn--sm btn--outline-brand" data-acao="atualizar-horario" title="Enviar ou atualizar horário de um semestre">
          ${icone('upload')} <span class="ocultar-mobile">Horário</span>
        </button>
        ${botaoTemaHtml({ compacto: true })}
        <button type="button" class="btn" id="btn-exportar" data-acao="exportar" disabled>
          ${icone('exportar')} <span>Exportar</span>
        </button>
        <button type="button" class="btn btn--primary" id="btn-sugerir" data-acao="sugerir">
          ${icone('horarios')}
          <span class="sugerir-label-desk">Sugerir para horários vagos</span>
          <span class="sugerir-label-mob">Sugerir</span>
        </button>
      </div>
    </header>

    <div class="grade-layout">
      <aside class="grade-lateral glass" aria-label="Disciplinas disponíveis">
        <div class="grade-lateral__topo">
          <span class="grade-lateral__titulo">${icone('livro')} Disciplinas</span>
          <div class="grade-lateral__acoes">
            <button type="button" class="btn btn--sm btn--outline-brand" data-acao="add-outro-curso" title="Cadastrar disciplina de outro curso na grade">
              ${icone('mais')} <span>Outro curso</span>
            </button>
            <button type="button" class="btn btn--sm btn--ghost" data-acao="toggle-lateral" title="Recolher barra lateral">
              ${icone('painelEsq')} <span>Recolher</span>
            </button>
          </div>
        </div>

        <div class="filtros">
          <div id="barra-sync-grad"></div>

          <label class="busca">
            ${icone('busca')}
            <span class="sr-only">Buscar por nome, código ou professor</span>
            <input type="search" id="busca" class="input" placeholder="Buscar por nome, código ou professor…" autocomplete="off" />
          </label>

          <div class="filtros__linha">
            <label class="field">
              <span class="field__label">Semestre</span>
              <select id="filtro-semestre" class="select">
                <option value="">Todos</option>
                ${semestres.map((s) => `<option value="${esc(s.valor)}">${esc(s.valor)} (${s.qtd})</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span class="field__label">Turno</span>
              <select id="filtro-turno" class="select">
                <option value="">Todos</option>
                ${TURNOS.map((t) => `<option value="${t.id}">${t.nome}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span class="field__label">Tipo</span>
              <select id="filtro-tipo" class="select">
                <option value="">Todos</option>
                ${TIPOS.filter((t) => porTipo[t.id] > 0)
                  .map((t) => `<option value="${t.id}">${esc(NOME_TIPO[t.id])} (${porTipo[t.id]})</option>`)
                  .join('')}
              </select>
            </label>
          </div>

          <div class="filtros__rodape">
            <span id="contador-resultados" class="filtros__contador"></span>
            <button type="button" class="btn btn--sm btn--ghost" id="btn-limpar-filtros" data-acao="limpar-filtros" hidden>${icone('x')} Limpar filtros</button>
          </div>
        </div>
        <div class="lista" id="lista-disciplinas"></div>
      </aside>

      <section class="grade-principal" aria-labelledby="titulo-agenda">
        <div class="grade-principal__topo">
          <div class="grade-principal__esq">
            <button type="button" class="btn btn--sm btn-expandir-lateral" data-acao="toggle-lateral" title="Mostrar lista de disciplinas">
              ${icone('painelEsq')} <span>Disciplinas</span>
            </button>
            <div>
              <h2 id="titulo-agenda" class="grade-principal__titulo">${icone('calendario')} Agenda semanal</h2>
              <p class="grade-principal__resumo" id="resumo-grade"></p>
            </div>
          </div>
          <div class="grade-principal__dir">
            <button type="button" class="btn btn--sm btn-outro-curso-agenda" data-acao="add-outro-curso" title="Cadastrar disciplina de outro curso na grade">
              ${icone('mais')} <span>Outro curso</span>
            </button>
            <div class="legenda">
              ${TURNOS.map((t) => `<span class="legenda__item legenda__item--${t.id}">${t.nome}</span>`).join('')}
              <span class="legenda__item legenda__item--conflito">Conflito</span>
            </div>
          </div>
        </div>
        <div id="alerta-conflitos"></div>
        <div class="agenda-wrapper glass" id="agenda"></div>
        <section class="painel glass" id="painel-selecionadas" aria-label="Disciplinas selecionadas"></section>
      </section>
    </div>

    <nav class="nav-mobile" role="tablist" aria-label="Navegação da grade">
      <button type="button" role="tab" class="nav-mobile__btn is-ativa" data-aba-alvo="agenda" aria-selected="true">
        <span class="nav-mobile__icone">${icone('calendario')}</span>
        <span class="nav-mobile__rotulo">Horário</span>
      </button>
      <button type="button" role="tab" class="nav-mobile__btn" data-aba-alvo="disciplinas" aria-selected="false">
        <span class="nav-mobile__icone">${icone('livro')}</span>
        <span class="nav-mobile__rotulo">Disciplinas</span>
      </button>
      <button type="button" role="tab" class="nav-mobile__btn" data-aba-alvo="selecionadas" aria-selected="false">
        <span class="nav-mobile__icone">
          ${icone('check')}
          <span class="nav-mobile__badge" id="contador-aba-selecionadas" hidden>0</span>
        </span>
        <span class="nav-mobile__rotulo">Selecionadas</span>
      </button>
    </nav>
  `;
}

function renderAlertaConflitos(container, conflitos) {
  if (!conflitos.length) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = `
    <div class="alerta-conflitos" role="alert">
      <div class="alerta-conflitos__icone">${icone('alerta')}</div>
      <div class="alerta-conflitos__conteudo">
        <strong>${pluralizar(conflitos.length, 'conflito de horário detectado', 'conflitos de horário detectados')}</strong>
        <ul>
          ${conflitos
            .map(
              (c) => `<li>
                <button type="button" class="link-disc" data-acao="focar" data-codigo="${esc(c.a.disciplina.codigo)}">${esc(c.a.disciplina.codigo)} ${esc(c.a.numero)}</button>
                <span class="alerta-conflitos__nome">${esc(c.a.disciplina.nome)}</span>
                <span class="alerta-conflitos__x">×</span>
                <button type="button" class="link-disc" data-acao="focar" data-codigo="${esc(c.b.disciplina.codigo)}">${esc(c.b.disciplina.codigo)} ${esc(c.b.numero)}</button>
                <span class="alerta-conflitos__nome">${esc(c.b.disciplina.nome)}</span>
                <span class="badge badge--danger">${esc(NOME_DIA[c.dia])} ${esc(c.inicio)}–${esc(c.fim)}</span>
              </li>`
            )
            .join('')}
        </ul>
      </div>
    </div>`;
}
