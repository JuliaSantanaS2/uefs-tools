import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { toast } from '../../../shared/toast.js';
import { confirmar } from '../../../shared/confirm.js';
import {
  extrairJsonDeTexto,
  gerarJsonModelo,
  gerarPromptIa,
  sugerirPeriodoAtual,
  validarESanitizarHorario,
  validarPeriodo,
} from '../domain/horarioSchema.js';
import { DIAS } from '../domain/time.js';
import {
  estaEndpointHorariosConfigurado,
  publicarHorarioRemoto,
} from '../data/horariosRemotoService.js';
import { carregarHorariosLocais, salvarHorarioLocal } from '../data/storage.js';

const DIAS_OPCOES = DIAS.filter((d) => d.sigla !== 'DOM');

function criarDisciplinaVazia(indice = 1) {
  return {
    codigo: `DISC${String(indice).padStart(2, '0')}`,
    nome: '',
    carga_horaria: 60,
    semestre_obrigatorio: null,
    turmas: [
      {
        numero: 'T01',
        professores: [],
        horarios: [{ dia: 'SEG', inicio: '07:30', fim: '09:30', local: '' }],
      },
    ],
  };
}

function clonarDisciplinasDePayload(payload) {
  if (!payload || !Array.isArray(payload.disciplinas)) return [criarDisciplinaVazia(1)];
  return payload.disciplinas.map((d) => ({
    codigo: String(d.codigo ?? ''),
    nome: String(d.nome ?? ''),
    tipo: d.tipo ?? 'nao_classificada',
    carga_horaria: d.carga_horaria ?? null,
    semestre_obrigatorio: d.semestre_obrigatorio ?? null,
    categoria_exibicao: d.categoria_exibicao ?? undefined,
    turmas:
      Array.isArray(d.turmas) && d.turmas.length
        ? d.turmas.map((t) => ({
            numero: String(t.numero ?? 'T01'),
            professores: Array.isArray(t.professores) ? [...t.professores] : [],
            horarios:
              Array.isArray(t.horarios) && t.horarios.length
                ? t.horarios.map((h) => ({
                    dia: String(h.dia ?? 'SEG').toUpperCase(),
                    inicio: String(h.inicio ?? '07:30'),
                    fim: String(h.fim ?? '09:30'),
                    local: h.local ?? '',
                  }))
                : [{ dia: 'SEG', inicio: '07:30', fim: '09:30', local: '' }],
          }))
        : [
            {
              numero: 'T01',
              professores: [],
              horarios: [{ dia: 'SEG', inicio: '07:30', fim: '09:30', local: '' }],
            },
          ],
  }));
}

function baixarJson(nomeArquivo, objeto) {
  const blob = new Blob([JSON.stringify(objeto, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Modal de atualização / envio colaborativo de horários do semestre:
 * - Aba 1: Importar com IA (Copiar prompt + colar/enviar JSON)
 * - Aba 2: Inserir ou editar manualmente
 */
export function abrirModalAtualizarHorario({
  curso,
  periodoInicial = '',
  payloadInicial = null,
  modoInicial = 'ia', // 'ia' | 'manual'
  podeRestaurarOficial = false,
  aoPublicar,
  aoRestaurarOficial,
}) {
  const editandoExistente = Boolean(payloadInicial);
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--horario-colab';
  dialog.setAttribute('aria-labelledby', 'hor-colab-titulo');
  document.body.appendChild(dialog);

  const estado = {
    aba: editandoExistente ? modoInicial : modoInicial,
    periodo: validarPeriodo(periodoInicial) || sugerirPeriodoAtual(),
    nota: '',
    jsonTexto: payloadInicial ? JSON.stringify(payloadInicial, null, 2) : '',
    disciplinas: payloadInicial
      ? clonarDisciplinasDePayload(payloadInicial)
      : [criarDisciplinaVazia(1)],
    validacao: null,
    enviando: false,
    erroEnvio: '',
  };

  function validarTextoIa() {
    if (!estado.jsonTexto.trim()) {
      estado.validacao = null;
      return;
    }
    const extracao = extrairJsonDeTexto(estado.jsonTexto);
    if (!extracao.ok) {
      estado.validacao = { ok: false, erros: [extracao.erro], avisos: [], payload: null, resumo: null };
      return;
    }
    estado.validacao = validarESanitizarHorario(extracao.json, {
      cursoNomeFallback: curso.nome,
      periodoFallback: estado.periodo,
    });
    if (estado.validacao.ok && estado.validacao.resumo?.periodo) {
      estado.periodo = estado.validacao.resumo.periodo;
    }
  }

  function montarPayloadManual() {
    return {
      curso: curso.nome,
      instituicao: 'UEFS',
      periodo: estado.periodo,
      disciplinas: estado.disciplinas.map((d) => ({
        codigo: String(d.codigo ?? '').trim().toUpperCase(),
        nome: String(d.nome ?? '').trim(),
        tipo: d.tipo ?? 'nao_classificada',
        semestre_obrigatorio: d.semestre_obrigatorio ? Number(d.semestre_obrigatorio) : null,
        carga_horaria: d.carga_horaria ? Number(d.carga_horaria) : null,
        categoria_exibicao: d.categoria_exibicao,
        turmas: (d.turmas ?? []).map((t) => ({
          numero: String(t.numero ?? '').trim() || 'T01',
          professores: Array.isArray(t.professores)
            ? t.professores.filter((p) => p && p.trim())
            : String(t.professores ?? '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
          horarios: (t.horarios ?? [])
            .filter((h) => h.dia && h.inicio && h.fim)
            .map((h) => ({
              dia: String(h.dia).trim().toUpperCase(),
              inicio: String(h.inicio).trim(),
              fim: String(h.fim).trim(),
              local: String(h.local ?? '').trim() || null,
            })),
        })),
      })),
    };
  }

  function lerManualDoDom() {
    const periodoEl = dialog.querySelector('#hc-periodo');
    if (periodoEl) estado.periodo = periodoEl.value.trim().toUpperCase();
    const notaEl = dialog.querySelector('#hc-nota');
    if (notaEl) estado.nota = notaEl.value;

    const cards = dialog.querySelectorAll('[data-hc-disc-idx]');
    if (!cards.length) return;

    estado.disciplinas = [...cards].map((card) => {
      const idx = Number(card.dataset.hcDiscIdx);
      const base = estado.disciplinas[idx] ?? criarDisciplinaVazia(idx + 1);
      const semVal = card.querySelector('[data-disc-campo="semestre"]')?.value?.trim();
      const chVal = card.querySelector('[data-disc-campo="ch"]')?.value?.trim();
      const profVal = card.querySelector('[data-disc-campo="prof"]')?.value ?? '';

      const linhasHor = [...card.querySelectorAll('[data-hc-hor-idx]')].map((linha) => ({
        dia: linha.querySelector('[data-hor-campo="dia"]')?.value ?? 'SEG',
        inicio: linha.querySelector('[data-hor-campo="inicio"]')?.value ?? '',
        fim: linha.querySelector('[data-hor-campo="fim"]')?.value ?? '',
        local: linha.querySelector('[data-hor-campo="local"]')?.value ?? '',
      }));

      const turmasExtras = Array.isArray(base.turmas) ? base.turmas.slice(1) : [];

      return {
        ...base,
        codigo: card.querySelector('[data-disc-campo="codigo"]')?.value ?? '',
        nome: card.querySelector('[data-disc-campo="nome"]')?.value ?? '',
        carga_horaria: chVal ? Number(chVal) : null,
        semestre_obrigatorio: semVal ? Number(semVal) : null,
        turmas: [
          {
            numero: card.querySelector('[data-disc-campo="turma"]')?.value ?? 'T01',
            professores: profVal
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            horarios: linhasHor,
          },
          ...turmasExtras,
        ],
      };
    });
  }

  function obterResultadoAtivo() {
    if (estado.aba === 'ia') {
      validarTextoIa();
      return estado.validacao ?? { ok: false, erros: ['Cole o JSON gerado ou importe um arquivo .json.'], avisos: [] };
    }
    lerManualDoDom();
    return validarESanitizarHorario(montarPayloadManual(), {
      cursoNomeFallback: curso.nome,
      periodoFallback: estado.periodo,
    });
  }

  function renderValidacaoHtml(v) {
    if (!v) return '';
    if (!v.ok) {
      return `
        <div class="hc-feedback hc-feedback--erro" role="alert">
          <strong>${icone('alerta')} Ajuste antes de salvar:</strong>
          <ul>${v.erros.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
        </div>`;
    }
    const r = v.resumo;
    return `
      <div class="hc-feedback hc-feedback--ok" role="status">
        <strong>${icone('check')} Pronto para publicar:</strong>
        <span>
          ${r.totalDisciplinas} disciplina(s) · ${r.totalTurmas} turma(s) · ${r.totalHorarios} horário(s) · semestre <strong>${esc(r.periodo)}</strong>
        </span>
        ${
          v.avisos.length
            ? `<ul class="hc-avisos">${v.avisos.slice(0, 5).map((a) => `<li>${esc(a)}</li>`).join('')}${
                v.avisos.length > 5 ? `<li>…e mais ${v.avisos.length - 5} aviso(s).</li>` : ''
              }</ul>`
            : ''
        }
      </div>`;
  }

  function render() {
    const remotoAtivo = estaEndpointHorariosConfigurado();

    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 id="hor-colab-titulo" class="modal__title">
            ${editandoExistente ? 'Editar horário' : 'Atualizar horário do semestre'}
          </h2>
          <p class="modal__subtitle">
            ${esc(curso.nome)} · ${
              remotoAtivo
                ? 'Publicação direta com histórico de versões no Google Drive.'
                : 'Salvo automaticamente neste navegador (e pronto para exportar/compartilhar em .json).'
            }
          </p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-hc-acao="fechar" aria-label="Fechar">${icone('x')}</button>
      </div>

      <div class="modal__body hc-body">
        <div class="hc-meta-linha">
          <label class="field">
            <span class="field__label">Semestre</span>
            <input id="hc-periodo" class="input input--sm" value="${esc(estado.periodo)}" placeholder="2027.1" maxlength="8" />
          </label>
          <label class="field hc-meta-nota">
            <span class="field__label">Nota da atualização (opcional)</span>
            <input id="hc-nota" class="input input--sm" value="${esc(estado.nota)}" placeholder="Ex.: Tabela oficial do colegiado / correção de sala" maxlength="160" />
          </label>
        </div>

        <div class="hc-tabs" role="tablist" aria-label="Forma de atualização">
          <button type="button" role="tab" class="hc-tab ${estado.aba === 'ia' ? 'is-ativa' : ''}" data-hc-aba="ia" aria-selected="${estado.aba === 'ia'}">
            ${icone('copiar')} Importar com IA / JSON
          </button>
          <button type="button" role="tab" class="hc-tab ${estado.aba === 'manual' ? 'is-ativa' : ''}" data-hc-aba="manual" aria-selected="${estado.aba === 'manual'}">
            ${icone('editar')} Inserir / editar manualmente
          </button>
        </div>

        ${
          estado.aba === 'ia'
            ? `
              <div class="hc-ia-passos">
                <div class="hc-passo">
                  <span class="hc-passo__num">1</span>
                  <div class="hc-passo__corpo">
                    <strong>Copie o prompt e envie com o arquivo/foto do curso</strong>
                    <p>Abra ChatGPT, Gemini ou Claude, cole o prompt abaixo e anexe a imagem, print, PDF ou planilha do horário.</p>
                    <div class="hc-passo__acoes">
                      <button type="button" class="btn btn--sm btn--outline-brand" data-hc-acao="copiar-prompt">
                        ${icone('copiar')} Copiar prompt pronto
                      </button>
                      <button type="button" class="btn btn--sm" data-hc-acao="baixar-modelo">
                        ${icone('exportar')} Baixar JSON modelo
                      </button>
                    </div>
                  </div>
                </div>

                <div class="hc-passo">
                  <span class="hc-passo__num">2</span>
                  <div class="hc-passo__corpo">
                    <div class="hc-json-topo">
                      <strong>Cole o JSON gerado (ou envie um arquivo .json)</strong>
                      <label class="btn btn--sm hc-upload-label">
                        ${icone('upload')} Enviar .json
                        <input type="file" id="hc-file-json" accept=".json,application/json,text/plain" hidden />
                      </label>
                    </div>
                    <textarea id="hc-json-texto" class="input hc-textarea" spellcheck="false" placeholder='Cole aqui o JSON retornado pela IA (começando com { e terminando com })…'>${esc(estado.jsonTexto)}</textarea>
                  </div>
                </div>

                <div id="hc-validacao-box">${renderValidacaoHtml(estado.validacao)}</div>

                ${
                  estado.validacao?.ok
                    ? `<div class="hc-revisar-linha">
                        <button type="button" class="btn btn--sm btn--ghost" data-hc-acao="revisar-manual">
                          ${icone('editar')} Revisar ou editar disciplinas antes de salvar
                        </button>
                      </div>`
                    : ''
                }
              </div>
            `
            : `
              <div class="hc-manual">
                <p class="hc-manual__dica">
                  Adicione as disciplinas ofertadas neste semestre. Para várias turmas da mesma matéria, você também pode editar diretamente na aba JSON.
                </p>
                <div class="hc-disc-lista">
                  ${estado.disciplinas
                    .map((d, dIdx) => {
                      const t = d.turmas?.[0] ?? { numero: 'T01', professores: [], horarios: [] };
                      const extrasQtd = Math.max(0, (d.turmas?.length ?? 1) - 1);
                      return `
                        <div class="hc-disc-card" data-hc-disc-idx="${dIdx}">
                          ${extrasQtd > 0 ? `<p class="hc-turmas-extras">+${extrasQtd} turma(s) adicional(is) preservada(s) ao salvar</p>` : ''}
                          <div class="hc-disc-grid">
                            <label class="field">
                              <span class="field__label">Código *</span>
                              <input class="input input--sm" data-disc-campo="codigo" value="${esc(d.codigo)}" placeholder="EXA001" />
                            </label>
                            <label class="field hc-col-nome">
                              <span class="field__label">Nome da disciplina *</span>
                              <input class="input input--sm" data-disc-campo="nome" value="${esc(d.nome)}" placeholder="Cálculo I" />
                            </label>
                            <label class="field">
                              <span class="field__label">Turma</span>
                              <input class="input input--sm" data-disc-campo="turma" value="${esc(t.numero)}" placeholder="T01" />
                            </label>
                            <label class="field">
                              <span class="field__label">CH (h)</span>
                              <input class="input input--sm" type="number" min="0" step="15" data-disc-campo="ch" value="${esc(d.carga_horaria ?? '')}" placeholder="60" />
                            </label>
                            <label class="field">
                              <span class="field__label">Sem.</span>
                              <input class="input input--sm" type="number" min="1" max="14" data-disc-campo="semestre" value="${esc(d.semestre_obrigatorio ?? '')}" placeholder="1" />
                            </label>
                            <label class="field hc-col-prof">
                              <span class="field__label">Professor(es)</span>
                              <input class="input input--sm" data-disc-campo="prof" value="${esc((t.professores ?? []).join(', '))}" placeholder="Opcional (separe por vírgula)" />
                            </label>
                            <button type="button" class="btn btn--sm btn--icon btn--ghost btn--danger hc-btn-rem-disc" data-hc-acao="rem-disc" data-idx="${dIdx}" title="Remover disciplina">${icone('lixeira')}</button>
                          </div>

                          <div class="hc-hor-lista">
                            ${(t.horarios ?? [])
                              .map(
                                (h, hIdx) => `
                                  <div class="hc-hor-linha" data-hc-hor-idx="${hIdx}">
                                    <select class="select select--sm" data-hor-campo="dia" aria-label="Dia">
                                      ${DIAS_OPCOES.map(
                                        (op) => `<option value="${op.sigla}" ${op.sigla === h.dia ? 'selected' : ''}>${op.nome}</option>`
                                      ).join('')}
                                    </select>
                                    <input type="time" class="input input--sm" data-hor-campo="inicio" value="${esc(h.inicio)}" aria-label="Início" />
                                    <span class="hc-hor-sep">até</span>
                                    <input type="time" class="input input--sm" data-hor-campo="fim" value="${esc(h.fim)}" aria-label="Fim" />
                                    <input class="input input--sm" data-hor-campo="local" value="${esc(h.local ?? '')}" placeholder="Sala (opcional)" aria-label="Local" />
                                    <button type="button" class="btn btn--sm btn--icon btn--ghost" data-hc-acao="rem-hor" data-didx="${dIdx}" data-hidx="${hIdx}" title="Remover horário">${icone('x')}</button>
                                  </div>`
                              )
                              .join('')}
                            <button type="button" class="btn btn--sm btn--ghost hc-btn-add-hor" data-hc-acao="add-hor" data-didx="${dIdx}">
                              ${icone('mais')} Adicionar horário
                            </button>
                          </div>
                        </div>`;
                    })
                    .join('')}
                </div>
                <button type="button" class="btn btn--sm btn--outline-brand" data-hc-acao="add-disc">
                  ${icone('mais')} Adicionar disciplina
                </button>
              </div>
            `
        }

        ${estado.erroEnvio ? `<div class="hc-feedback hc-feedback--erro" role="alert">${esc(estado.erroEnvio)}</div>` : ''}
      </div>

      <div class="modal__footer hc-footer">
        <div class="hc-footer__esq">
          <button type="button" class="btn btn--sm btn--ghost" data-hc-acao="baixar-atual">
            ${icone('exportar')} Baixar .json
          </button>
          ${
            podeRestaurarOficial
              ? `<button type="button" class="btn btn--sm btn--ghost btn--danger" data-hc-acao="restaurar-oficial">
                  ${icone('trocar')} Restaurar oficial
                </button>`
              : ''
          }
        </div>
        <div class="hc-footer__dir">
          <button type="button" class="btn" data-hc-acao="fechar">Cancelar</button>
          <button type="button" class="btn btn--primary" data-hc-acao="salvar" ${estado.enviando ? 'disabled' : ''}>
            ${estado.enviando ? 'Publicando…' : `${icone('check')} ${remotoAtivo ? 'Salvar e publicar' : 'Salvar horário'}`}
          </button>
        </div>
      </div>
    `;
  }

  function atualizarBoxValidacao() {
    const box = dialog.querySelector('#hc-validacao-box');
    if (box) box.innerHTML = renderValidacaoHtml(estado.validacao);
  }

  async function copiarPrompt() {
    const periodoEl = dialog.querySelector('#hc-periodo');
    if (periodoEl) estado.periodo = periodoEl.value.trim().toUpperCase() || estado.periodo;
    const prompt = gerarPromptIa({
      cursoNome: curso.nome,
      periodoSugerido: validarPeriodo(estado.periodo) || sugerirPeriodoAtual(),
    });
    try {
      await navigator.clipboard.writeText(prompt);
      toast('Prompt copiado! Cole no ChatGPT, Gemini ou Claude com o arquivo do curso.', 'success', 3800);
    } catch {
      window.prompt('Copie o prompt abaixo:', prompt);
    }
  }

  async function salvarEPublicar() {
    estado.erroEnvio = '';
    const resultado = obterResultadoAtivo();
    if (!resultado.ok) {
      if (estado.aba === 'ia') {
        estado.validacao = resultado;
        atualizarBoxValidacao();
      } else {
        estado.erroEnvio = resultado.erros.join(' ');
        render();
      }
      return;
    }

    const { payload, resumo } = resultado;
    const locais = carregarHorariosLocais(curso.id);
    const versaoLocalAtual = Number(locais[resumo.periodo]?.versao || 0);

    estado.enviando = true;
    render();

    try {
      let respRemota = { publicadoRemotamente: false };
      try {
        respRemota = await publicarHorarioRemoto({
          cursoId: curso.id,
          periodo: resumo.periodo,
          payload,
          origem: estado.aba,
          nota: estado.nota,
        });
      } catch (erroRemoto) {
        // Mesmo se o Drive falhar temporariamente, salva localmente para o aluno não perder o trabalho
        toast(`Salvo no seu navegador, mas não foi possível publicar agora: ${erroRemoto.message}`, 'warning', 5000);
      }

      const versaoFinal = respRemota.publicadoRemotamente
        ? respRemota.versao
        : versaoLocalAtual + 1;

      salvarHorarioLocal(curso.id, resumo.periodo, {
        versao: versaoFinal,
        atualizadoEm: respRemota.atualizadoEm || new Date().toISOString(),
        origem: estado.aba,
        nota: estado.nota,
        publicadoRemotamente: Boolean(respRemota.publicadoRemotamente),
        payload,
      });

      if (respRemota.publicadoRemotamente) {
        toast(`Horário ${resumo.periodo} publicado para ${curso.nome} (v${versaoFinal})!`, 'success', 4000);
      } else if (!estaEndpointHorariosConfigurado()) {
        toast(`Horário ${resumo.periodo} salvo neste navegador! Use "Baixar .json" para compartilhar se quiser.`, 'success', 4200);
      }

      fechar();
      aoPublicar?.(resumo.periodo);
    } finally {
      estado.enviando = false;
    }
  }

  function fechar() {
    if (dialog.open) dialog.close();
    dialog.remove();
  }

  dialog.addEventListener('click', async (e) => {
    if (e.target === dialog) {
      fechar();
      return;
    }

    const tab = e.target.closest('[data-hc-aba]');
    if (tab) {
      const novaAba = tab.dataset.hcAba;
      if (novaAba === estado.aba) return;
      if (estado.aba === 'manual') {
        lerManualDoDom();
        estado.jsonTexto = JSON.stringify(montarPayloadManual(), null, 2);
      } else {
        const res = extrairJsonDeTexto(estado.jsonTexto);
        if (res.ok) {
          const val = validarESanitizarHorario(res.json, {
            cursoNomeFallback: curso.nome,
            periodoFallback: estado.periodo,
          });
          if (val.ok) {
            estado.disciplinas = clonarDisciplinasDePayload(val.payload);
            estado.periodo = val.resumo.periodo;
          }
        }
      }
      estado.aba = novaAba;
      estado.erroEnvio = '';
      if (estado.aba === 'ia') validarTextoIa();
      render();
      return;
    }

    const btn = e.target.closest('[data-hc-acao]');
    if (!btn) return;
    const acao = btn.dataset.hcAcao;

    switch (acao) {
      case 'fechar':
        fechar();
        break;
      case 'copiar-prompt':
        await copiarPrompt();
        break;
      case 'baixar-modelo': {
        const p = validarPeriodo(dialog.querySelector('#hc-periodo')?.value || estado.periodo) || sugerirPeriodoAtual();
        baixarJson(`modelo-horario-${curso.id}-${p}.json`, gerarJsonModelo({ cursoNome: curso.nome, periodoSugerido: p }));
        break;
      }
      case 'baixar-atual': {
        const res = obterResultadoAtivo();
        const obj = res.ok ? res.payload : gerarJsonModelo({ cursoNome: curso.nome, periodoSugerido: estado.periodo });
        baixarJson(`horario-${curso.id}-${obj.periodo || estado.periodo}.json`, obj);
        break;
      }
      case 'revisar-manual':
        if (estado.validacao?.ok) {
          estado.disciplinas = clonarDisciplinasDePayload(estado.validacao.payload);
          estado.aba = 'manual';
          render();
        }
        break;
      case 'add-disc':
        lerManualDoDom();
        estado.disciplinas.push(criarDisciplinaVazia(estado.disciplinas.length + 1));
        render();
        break;
      case 'rem-disc': {
        lerManualDoDom();
        const idx = Number(btn.dataset.idx);
        estado.disciplinas.splice(idx, 1);
        if (!estado.disciplinas.length) estado.disciplinas.push(criarDisciplinaVazia(1));
        render();
        break;
      }
      case 'add-hor': {
        lerManualDoDom();
        const dIdx = Number(btn.dataset.didx);
        estado.disciplinas[dIdx]?.turmas?.[0]?.horarios.push({
          dia: 'QUA',
          inicio: '07:30',
          fim: '09:30',
          local: '',
        });
        render();
        break;
      }
      case 'rem-hor': {
        lerManualDoDom();
        const dIdx = Number(btn.dataset.didx);
        const hIdx = Number(btn.dataset.hidx);
        const list = estado.disciplinas[dIdx]?.turmas?.[0]?.horarios;
        if (list && list.length > 1) list.splice(hIdx, 1);
        render();
        break;
      }
      case 'restaurar-oficial': {
        const ok = await confirmar({
          titulo: 'Restaurar horário oficial?',
          mensagem: `A edição salva localmente para ${estado.periodo} será removida e o site voltará a exibir o JSON oficial do repositório.`,
          textoConfirmar: 'Restaurar',
        });
        if (ok) {
          fechar();
          aoRestaurarOficial?.(estado.periodo);
        }
        break;
      }
      case 'salvar':
        await salvarEPublicar();
        break;
    }
  });

  dialog.addEventListener('input', (e) => {
    if (e.target.id === 'hc-periodo') {
      estado.periodo = e.target.value.trim().toUpperCase();
    } else if (e.target.id === 'hc-nota') {
      estado.nota = e.target.value;
    } else if (e.target.id === 'hc-json-texto') {
      estado.jsonTexto = e.target.value;
      validarTextoIa();
      atualizarBoxValidacao();
    }
  });

  dialog.addEventListener('change', async (e) => {
    if (e.target.id === 'hc-file-json') {
      const arquivo = e.target.files?.[0];
      if (!arquivo) return;
      const texto = await arquivo.text();
      estado.jsonTexto = texto;
      validarTextoIa();
      render();
    }
  });

  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    fechar();
  });

  if (estado.aba === 'ia' && estado.jsonTexto.trim()) validarTextoIa();
  render();
  dialog.showModal();
  return fechar;
}
