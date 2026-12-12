import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { confirmar } from '../../../shared/confirm.js';
import { normalizarDisciplinaExterna } from '../data/normalizer.js';
import { detalhesConflitosDaCandidata } from '../domain/conflicts.js';
import { DIAS, horaValida, paraMinutos } from '../domain/time.js';

const CURTO_DIA = Object.fromEntries(DIAS.map((d) => [d.sigla, d.curto]));
const PROXIMO_DIA_PAR = {
  SEG: 'QUA',
  TER: 'QUI',
  QUA: 'SEX',
  QUI: 'SEG',
  SEX: 'TER',
  SAB: 'SEG',
  DOM: 'SEG',
};

/**
 * Modal para cadastrar ou editar uma disciplina cursada em outro curso
 * no Organizador de Grade Semestral, com suporte a múltiplos horários
 * e aviso de conflito em tempo real antes de salvar.
 */
export function abrirModalOutroCurso({ store, codigoEdicao = null, aoSalvar, aoExcluir }) {
  const existente = codigoEdicao ? store.obterExternaBruta(codigoEdicao) : null;
  const editando = Boolean(existente);

  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--outro-curso';
  dialog.setAttribute('aria-labelledby', 'outro-curso-titulo');
  document.body.appendChild(dialog);

  const form = {
    codigo: existente?.codigo ?? '',
    nome: existente?.nome ?? '',
    cursoOrigem: existente?.cursoOrigem ?? '',
    cargaHoraria: existente?.cargaHoraria ?? 60,
    turmaNumero: existente?.turmaNumero ?? 'T01',
    professor: existente?.professor ?? '',
    semHorario: existente ? existente.horarios.length === 0 : false,
    horarios:
      existente && existente.horarios.length
        ? existente.horarios.map((h) => ({ ...h }))
        : [{ dia: 'TER', inicio: '13:30', fim: '15:30', local: '' }],
  };

  let mensagemErro = '';

  function lerCamposDoDom() {
    const cod = dialog.querySelector('#ext-codigo');
    if (cod) form.codigo = cod.value;
    const nome = dialog.querySelector('#ext-nome');
    if (nome) form.nome = nome.value;
    const curso = dialog.querySelector('#ext-curso');
    if (curso) form.cursoOrigem = curso.value;
    const ch = dialog.querySelector('#ext-ch');
    if (ch) form.cargaHoraria = ch.value;
    const turma = dialog.querySelector('#ext-turma');
    if (turma) form.turmaNumero = turma.value;
    const prof = dialog.querySelector('#ext-prof');
    if (prof) form.professor = prof.value;
    const semHor = dialog.querySelector('#ext-sem-horario');
    if (semHor) form.semHorario = semHor.checked;

    const linhas = dialog.querySelectorAll('[data-horario-idx]');
    if (linhas.length) {
      form.horarios = [...linhas].map((linha) => ({
        dia: linha.querySelector('[data-campo="dia"]')?.value ?? 'SEG',
        inicio: linha.querySelector('[data-campo="inicio"]')?.value ?? '',
        fim: linha.querySelector('[data-campo="fim"]')?.value ?? '',
        local: linha.querySelector('[data-campo="local"]')?.value ?? '',
      }));
    }
  }

  function calcularPreviaConflitos() {
    if (form.semHorario) return [];
    const horariosValidos = form.horarios.filter(
      (h) => horaValida(h.inicio) && horaValida(h.fim) && paraMinutos(h.fim) > paraMinutos(h.inicio)
    );
    if (!horariosValidos.length) return [];

    const temp = normalizarDisciplinaExterna({
      codigo: codigoEdicao || form.codigo.trim() || '__PREVIA__',
      nome: form.nome.trim() || 'Prévia',
      horarios: horariosValidos,
    });
    if (!temp?.turmas[0]) return [];

    const selecionadas = store
      .obterSelecionadas()
      .filter((t) => t.disciplina.codigo !== codigoEdicao);
    return detalhesConflitosDaCandidata(temp.turmas[0], selecionadas);
  }

  function atualizarPreviaConflitosDom() {
    const box = dialog.querySelector('#ext-previa-conflitos');
    if (!box) return;
    const choques = calcularPreviaConflitos();
    if (!choques.length) {
      box.innerHTML = '';
      return;
    }
    const texto = choques
      .map((c) => {
        const horas = c.encontros
          .map((e) => `${CURTO_DIA[e.dia] ?? e.dia} ${e.inicio}–${e.fim}`)
          .join(', ');
        return `<strong>${esc(c.disciplina.codigo)}</strong> (${esc(horas)})`;
      })
      .join('; ');
    box.innerHTML = `
      <p class="turma__aviso">
        ${icone('alerta')}
        <span>Atenção: este horário conflita com ${texto}. Você ainda pode salvar se quiser comparar na grade.</span>
      </p>`;
  }

  function render() {
    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="outro-curso-titulo">
            ${icone('mais', 'icone-titulo')}
            ${editando ? `Editar ${esc(existente.codigo)}` : 'Adicionar disciplina de outro curso'}
          </h2>
          <p class="modal__subtitle">
            Cadastre matérias cursadas em outros colegiados ou departamentos para montar sua grade completa.
          </p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar">${icone('x')}</button>
      </div>

      <form class="modal__body ext-form" id="form-outro-curso" novalidate>
        ${mensagemErro ? `<p class="ext-form__erro" role="alert">${icone('alerta')} <span>${esc(mensagemErro)}</span></p>` : ''}

        <div class="ext-form__linha-3">
          <label class="field" for="ext-codigo">
            <span class="field__label">Código *</span>
            <input type="text" id="ext-codigo" class="input" placeholder="Ex.: ADM101" value="${esc(form.codigo)}" maxlength="14" required autocomplete="off" />
          </label>
          <label class="field" for="ext-turma">
            <span class="field__label">Turma</span>
            <input type="text" id="ext-turma" class="input" placeholder="Ex.: T01" value="${esc(form.turmaNumero)}" maxlength="12" autocomplete="off" />
          </label>
          <label class="field" for="ext-ch">
            <span class="field__label">Carga horária (h)</span>
            <input type="number" id="ext-ch" class="input" placeholder="60" min="15" max="360" step="15" value="${esc(form.cargaHoraria ?? '')}" />
          </label>
        </div>

        <label class="field" for="ext-nome">
          <span class="field__label">Nome da disciplina *</span>
          <input type="text" id="ext-nome" class="input" placeholder="Ex.: Gestão de Projetos" value="${esc(form.nome)}" maxlength="120" required autocomplete="off" />
        </label>

        <div class="ext-form__linha-2">
          <label class="field" for="ext-curso">
            <span class="field__label">Curso de origem (opcional)</span>
            <input type="text" id="ext-curso" class="input" placeholder="Ex.: Administração, Letras, Eng. Civil…" value="${esc(form.cursoOrigem)}" maxlength="80" autocomplete="off" />
          </label>
          <label class="field" for="ext-prof">
            <span class="field__label">Professor(a) (opcional)</span>
            <input type="text" id="ext-prof" class="input" placeholder="Ex.: Prof. João Silva" value="${esc(form.professor)}" maxlength="80" autocomplete="off" />
          </label>
        </div>

        <div class="ext-horarios">
          <div class="ext-horarios__topo">
            <span class="field__label">Horários das aulas</span>
            <label class="ext-check">
              <input type="checkbox" id="ext-sem-horario" ${form.semHorario ? 'checked' : ''} />
              <span>Sem horário definido</span>
            </label>
          </div>

          ${
            form.semHorario
              ? `<p class="ext-horarios__nota">A disciplina ficará na sua lista e nas selecionadas, sem ocupar espaço na agenda semanal.</p>`
              : `<div class="ext-horarios__lista">
                  ${form.horarios
                    .map(
                      (h, idx) => `
                    <div class="ext-horario-row" data-horario-idx="${idx}">
                      <select class="select select--sm" data-campo="dia" aria-label="Dia da semana">
                        ${DIAS.map(
                          (d) => `<option value="${d.sigla}" ${h.dia === d.sigla ? 'selected' : ''}>${esc(d.nome)}</option>`
                        ).join('')}
                      </select>
                      <input type="time" class="input input--sm" data-campo="inicio" value="${esc(h.inicio)}" aria-label="Horário inicial" required />
                      <span class="ext-horario-row__ate" aria-hidden="true">às</span>
                      <input type="time" class="input input--sm" data-campo="fim" value="${esc(h.fim)}" aria-label="Horário final" required />
                      <input type="text" class="input input--sm" data-campo="local" placeholder="Sala / Local (opcional)" value="${esc(h.local ?? '')}" maxlength="60" aria-label="Local ou sala" />
                      ${
                        form.horarios.length > 1
                          ? `<button type="button" class="btn btn--icon btn--sm btn--ghost" data-acao="rm-horario" data-idx="${idx}" title="Remover horário" aria-label="Remover horário">${icone('x')}</button>`
                          : `<span class="ext-horario-row__espaco" aria-hidden="true"></span>`
                      }
                    </div>`
                    )
                    .join('')}
                </div>
                <button type="button" class="btn btn--sm btn--ghost ext-horarios__add" data-acao="add-horario">
                  ${icone('mais')} Adicionar outro horário
                </button>`
          }
        </div>

        <div id="ext-previa-conflitos"></div>
      </form>

      <div class="modal__footer ext-form__footer">
        ${
          editando
            ? `<button type="button" class="btn btn--danger" data-acao="excluir-ext">${icone('lixeira')} Excluir</button>`
            : '<span></span>'
        }
        <div class="ext-form__footer-dir">
          <button type="button" class="btn btn--ghost" data-acao="fechar">Cancelar</button>
          <button type="submit" form="form-outro-curso" class="btn btn--primary">
            ${icone(editando ? 'check' : 'mais')} ${editando ? 'Salvar alterações' : 'Adicionar à grade'}
          </button>
        </div>
      </div>`;

    atualizarPreviaConflitosDom();
  }

  dialog.addEventListener('change', (e) => {
    if (e.target.id === 'ext-sem-horario') {
      lerCamposDoDom();
      if (!form.semHorario && !form.horarios.length) {
        form.horarios = [{ dia: 'TER', inicio: '13:30', fim: '15:30', local: '' }];
      }
      mensagemErro = '';
      render();
      return;
    }

    if (e.target.closest('[data-horario-idx]')) {
      lerCamposDoDom();
      atualizarPreviaConflitosDom();
    }
  });

  dialog.addEventListener('input', (e) => {
    if (e.target.closest('[data-horario-idx]')) {
      lerCamposDoDom();
      atualizarPreviaConflitosDom();
    }
  });

  dialog.addEventListener('submit', (e) => {
    if (e.target.id !== 'form-outro-curso') return;
    e.preventDefault();
    lerCamposDoDom();

    const codigo = form.codigo.trim().toUpperCase();
    const nome = form.nome.trim();
    if (!codigo) {
      mensagemErro = 'Informe o código da disciplina (ex.: ADM101).';
      render();
      dialog.querySelector('#ext-codigo')?.focus();
      return;
    }
    if (!nome) {
      mensagemErro = 'Informe o nome da disciplina.';
      render();
      dialog.querySelector('#ext-nome')?.focus();
      return;
    }

    let horariosFinais = [];
    if (!form.semHorario) {
      if (!form.horarios.length) {
        mensagemErro = 'Adicione pelo menos um horário ou marque "Sem horário definido".';
        render();
        return;
      }
      for (const h of form.horarios) {
        if (!horaValida(h.inicio) || !horaValida(h.fim)) {
          mensagemErro = 'Preencha corretamente o horário de início e fim de todas as aulas.';
          render();
          return;
        }
        if (paraMinutos(h.fim) <= paraMinutos(h.inicio)) {
          mensagemErro = `O horário final (${h.fim}) precisa ser maior que o inicial (${h.inicio}).`;
          render();
          return;
        }
      }
      horariosFinais = form.horarios;
    }

    const res = store.salvarExterna(
      {
        codigo,
        nome,
        cursoOrigem: form.cursoOrigem,
        cargaHoraria: form.cargaHoraria ? Number(form.cargaHoraria) : null,
        turmaNumero: form.turmaNumero,
        professor: form.professor,
        horarios: horariosFinais,
      },
      { codigoOriginal: codigoEdicao, selecionarNaGrade: !editando }
    );

    if (!res.ok) {
      mensagemErro = res.motivo;
      render();
      return;
    }

    dialog.close();
    aoSalvar?.(res);
  });

  dialog.addEventListener('click', async (e) => {
    if (e.target === dialog || e.target.closest('[data-acao="fechar"]')) {
      dialog.close();
      return;
    }

    if (e.target.closest('[data-acao="add-horario"]')) {
      lerCamposDoDom();
      const ultimo = form.horarios[form.horarios.length - 1] ?? {
        dia: 'SEG',
        inicio: '13:30',
        fim: '15:30',
        local: '',
      };
      form.horarios.push({
        dia: PROXIMO_DIA_PAR[ultimo.dia] ?? 'QUI',
        inicio: ultimo.inicio || '13:30',
        fim: ultimo.fim || '15:30',
        local: ultimo.local || '',
      });
      mensagemErro = '';
      render();
      return;
    }

    const btnRm = e.target.closest('[data-acao="rm-horario"]');
    if (btnRm) {
      lerCamposDoDom();
      const idx = Number(btnRm.dataset.idx);
      if (form.horarios.length > 1) {
        form.horarios.splice(idx, 1);
        render();
      }
      return;
    }

    if (e.target.closest('[data-acao="excluir-ext"]') && editando) {
      const ok = await confirmar({
        titulo: `Excluir ${existente.codigo}?`,
        mensagem: `A disciplina "${existente.nome}" será removida permanentemente da sua lista e da grade.`,
        textoConfirmar: 'Excluir disciplina',
        perigo: true,
      });
      if (!ok) return;
      const removida = store.excluirExterna(existente.codigo);
      dialog.close();
      if (removida) aoExcluir?.(removida);
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  render();
  dialog.showModal();
  dialog.querySelector('#ext-codigo')?.focus();
  return () => dialog.open && dialog.close();
}
