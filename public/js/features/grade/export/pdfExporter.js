import { esc, pluralizar } from '../../../shared/dom.js';
import {
  AGENDA_FIM,
  AGENDA_INICIO,
  AGENDA_PASSO,
  DIAS,
  NOME_DIA,
  formatarDuracao,
  paraHHMM,
} from '../domain/time.js';
import { distribuirColunas } from '../components/agenda.js';
import { rotuloCargaHorariaTurma } from '../components/partials.js';

const ID_CONTAINER = 'area-impressao';

/**
 * Monta uma folha limpa em paisagem (A4 landscape) com a agenda semanal e
 * tabela de disciplinas selecionadas, abrindo o diálogo de Salvar como PDF.
 */
export function exportarGradePdf(selecionadas, meta, conflitos, mapaConflitos) {
  removerFolhaAnterior();

  const folha = document.createElement('section');
  folha.id = ID_CONTAINER;
  folha.className = 'print-sheet';
  folha.innerHTML = montarHtmlImpressao(selecionadas, meta, conflitos, mapaConflitos);
  document.body.appendChild(folha);

  const limpar = () => {
    removerFolhaAnterior();
    window.removeEventListener('afterprint', limpar);
  };
  window.addEventListener('afterprint', limpar, { once: true });

  // Aguarda um frame para garantir o layout antes de abrir a visualização de impressão
  requestAnimationFrame(() => {
    window.print();
  });
}

function removerFolhaAnterior() {
  document.getElementById(ID_CONTAINER)?.remove();
}

export function montarHtmlImpressao(selecionadas, meta, conflitos, mapaConflitos) {
  const temDomingo = selecionadas.some((t) => t.horarios.some((h) => h.dia === 'DOM'));
  const diasVisiveis = temDomingo ? DIAS : DIAS.filter((d) => d.sigla !== 'DOM');

  const todosHorarios = selecionadas.flatMap((t) => t.horarios);
  let inicioMin = AGENDA_INICIO;
  let fimMin = 19 * 60;

  if (todosHorarios.length) {
    const menor = Math.min(...todosHorarios.map((h) => h.inicioMin));
    const maior = Math.max(...todosHorarios.map((h) => h.fimMin));
    inicioMin = Math.max(AGENDA_INICIO, Math.floor(menor / 60) * 60);
    fimMin = Math.min(AGENDA_FIM, Math.ceil(maior / 60) * 60);
    if (fimMin - inicioMin < 4 * 60) fimMin = Math.min(AGENDA_FIM, inicioMin + 4 * 60);
  }

  const totalSlots = (fimMin - inicioMin) / AGENDA_PASSO;
  const eventosPorDia = Object.fromEntries(diasVisiveis.map((d) => [d.sigla, []]));

  for (const turma of selecionadas) {
    for (const h of turma.horarios) {
      if (!(h.dia in eventosPorDia)) continue;
      const inicio = Math.max(h.inicioMin, inicioMin);
      const fim = Math.min(h.fimMin, fimMin);
      if (fim <= inicio) continue;
      eventosPorDia[h.dia].push({ turma, horario: h, inicio, fim });
    }
  }

  const rotulos = [];
  for (let i = 0; i <= totalSlots; i++) {
    const minutos = inicioMin + i * AGENDA_PASSO;
    if (minutos % 60 !== 0 && i !== 0 && i !== totalSlots) continue;
    rotulos.push(
      `<span class="print-agenda__hora" style="--i:${i}">${paraHHMM(minutos)}</span>`
    );
  }

  const cargaSemanal = selecionadas.reduce((s, t) => s + t.cargaSemanalMin, 0);
  const chInformadas = selecionadas.filter((t) => t.cargaHoraria != null);
  const chTotal = chInformadas.reduce((s, t) => s + t.cargaHoraria, 0);
  const geradoEm = new Date().toLocaleDateString('pt-BR');

  return `
    <header class="print-topo">
      <div>
        <h1 class="print-topo__titulo">Grade Semestral</h1>
        <p class="print-topo__sub">${esc(meta.curso)} · ${esc(meta.instituicao)} · ${esc(meta.periodo)}</p>
      </div>
      <div class="print-topo__meta">
        <span>${pluralizar(selecionadas.length, 'disciplina')}</span>
        <span>${formatarDuracao(cargaSemanal)}/semana</span>
        ${chTotal > 0 ? `<span>CH: ${chTotal}h${chInformadas.length < selecionadas.length ? '+' : ''}</span>` : ''}
        <span>Gerado em ${esc(geradoEm)}</span>
      </div>
    </header>

    ${
      conflitos.length
        ? `<p class="print-aviso">Atenção: ${pluralizar(conflitos.length, 'conflito de horário detectado', 'conflitos de horário detectados')} nesta grade.</p>`
        : ''
    }

    <div class="print-agenda" style="--slots:${totalSlots};--dias:${diasVisiveis.length}">
      <div class="print-agenda__canto"></div>
      ${diasVisiveis.map((d) => `<div class="print-agenda__dia">${esc(d.nome)}</div>`).join('')}
      <div class="print-agenda__horas">${rotulos.join('')}</div>
      ${diasVisiveis
        .map(
          (d) => `<div class="print-agenda__coluna">
            ${distribuirColunas(eventosPorDia[d.sigla])
              .map((ev) => htmlEventoImpressao(ev, inicioMin, mapaConflitos))
              .join('')}
          </div>`
        )
        .join('')}
    </div>

    <section class="print-resumo">
      <h2 class="print-resumo__titulo">Disciplinas selecionadas</h2>
      <table class="print-tabela">
        <thead>
          <tr>
            <th>Código</th>
            <th>Disciplina</th>
            <th>Turma</th>
            <th>Carga horária</th>
            <th>Horários e local</th>
            <th>Professor(a)</th>
          </tr>
        </thead>
        <tbody>
          ${selecionadas.map((t) => linhaResumo(t)).join('')}
        </tbody>
      </table>
    </section>
  `;
}

function htmlEventoImpressao({ turma, horario, inicio, fim, coluna, totalColunas }, inicioMin, mapaConflitos) {
  const d = turma.disciplina;
  const emConflito = !!mapaConflitos.get(turma.id)?.size;
  const durSlots = (fim - inicio) / AGENDA_PASSO;

  return `
    <div class="print-evento ${emConflito ? 'print-evento--conflito' : ''}"
         style="--inicio:${(inicio - inicioMin) / AGENDA_PASSO};--dur:${durSlots};--col:${coluna};--cols:${totalColunas};--h:${d.matiz}">
      <span class="print-evento__codigo">${esc(d.codigo)} · ${esc(turma.numero)}</span>
      <span class="print-evento__nome">${esc(d.nome)}</span>
      <span class="print-evento__detalhe">${esc(horario.inicio)}–${esc(horario.fim)}${horario.local !== 'A definir' ? ` · ${esc(horario.local)}` : ''}</span>
    </div>`;
}

function linhaResumo(turma) {
  const d = turma.disciplina;
  const ch = rotuloCargaHorariaTurma(turma).texto;
  const horarios = turma.semHorario
    ? 'Horário a definir'
    : turma.horarios
        .map((h) => `${NOME_DIA[h.dia]} ${h.inicio}–${h.fim}${h.local !== 'A definir' ? ` (${h.local})` : ''}`)
        .join('; ');
  const profs = turma.professores.length ? turma.professores.join(', ') : 'A definir';

  return `
    <tr>
      <td><strong>${esc(d.codigo)}</strong></td>
      <td>${esc(d.nome)}</td>
      <td>${esc(turma.numero)}</td>
      <td>${esc(ch)}</td>
      <td>${esc(horarios)}</td>
      <td>${esc(profs)}</td>
    </tr>`;
}
