import { rotuloCargaHorariaTurma } from '../components/partials.js';

const TIMEZONE = 'America/Bahia';

const MAPA_DIA = {
  DOM: { jsDay: 0, byDay: 'SU' },
  SEG: { jsDay: 1, byDay: 'MO' },
  TER: { jsDay: 2, byDay: 'TU' },
  QUA: { jsDay: 3, byDay: 'WE' },
  QUI: { jsDay: 4, byDay: 'TH' },
  SEX: { jsDay: 5, byDay: 'FR' },
  SAB: { jsDay: 6, byDay: 'SA' },
};

/**
 * Sugere datas padrão de início e fim a partir dos metadados do semestre
 * (usa dataInicio/dataFim oficiais do JSON quando disponíveis).
 */
export function datasPadraoSemestre(metaOuPeriodo = '') {
  if (metaOuPeriodo && typeof metaOuPeriodo === 'object') {
    if (metaOuPeriodo.dataInicio && metaOuPeriodo.dataFim) {
      return { dataInicio: metaOuPeriodo.dataInicio, dataFim: metaOuPeriodo.dataFim };
    }
    metaOuPeriodo = metaOuPeriodo.periodo ?? '';
  }

  const match = String(metaOuPeriodo).match(/^(\d{4})\.([12])$/);
  const ano = match ? Number(match[1]) : new Date().getFullYear();
  const sem = match ? Number(match[2]) : new Date().getMonth() < 6 ? 1 : 2;

  if (sem === 1) {
    return { dataInicio: `${ano}-03-02`, dataFim: `${ano}-07-10` };
  }
  return { dataInicio: `${ano}-08-10`, dataFim: `${ano}-12-18` };
}

/**
 * Gera conteúdo iCalendar (.ics) RFC 5545 com recorrência semanal
 * pronto para importação no Google Agenda, Apple Calendar ou Outlook.
 */
export function gerarConteudoIcs(selecionadas, meta, { dataInicio, dataFim }) {
  const inicio = parseDataLocal(dataInicio);
  const fim = parseDataLocal(dataFim);
  if (!inicio || !fim || fim < inicio) {
    throw new Error('Informe um intervalo de datas válido (início anterior ao fim).');
  }

  const stamp = formatarUtc(new Date());
  // Fim do dia local (23:59:59 em America/Bahia, UTC-3) corresponde a +3h em UTC
  const untilUtc = formatarUtc(new Date(Date.UTC(fim.ano, fim.mes - 1, fim.dia, 23 + 3, 59, 59)));
  const nomeAgenda = `Grade ${meta?.instituicao || 'UEFS'} ${meta?.periodo || ''}`.trim();

  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ecomp Tools UEFS//Organizador de Grade//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escaparIcs(nomeAgenda)}`,
    `X-WR-TIMEZONE:${TIMEZONE}`,
    'BEGIN:VTIMEZONE',
    `TZID:${TIMEZONE}`,
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0300',
    'TZOFFSETTO:-0300',
    'TZNAME:BRT',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  let totalEventos = 0;
  let ignoradasSemHorario = 0;

  for (const turma of selecionadas) {
    if (turma.semHorario) {
      ignoradasSemHorario++;
      continue;
    }

    const d = turma.disciplina;
    const ch = rotuloCargaHorariaTurma(turma).texto;
    const professores = turma.professores.length ? turma.professores.join(', ') : 'A definir';
    const descricao = [
      `Disciplina: ${d.codigo} - ${d.nome}`,
      `Turma: ${turma.numero}`,
      `Categoria: ${d.categoria}`,
      `Carga horária: ${ch}`,
      `Professor(a): ${professores}`,
      meta?.periodo ? `Semestre: ${meta.periodo}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    for (const h of turma.horarios) {
      const infoDia = MAPA_DIA[h.dia];
      if (!infoDia) continue;

      const primeiraData = proximaDataDoDia(inicio, infoDia.jsDay);
      if (compararDatas(primeiraData, fim) > 0) continue;

      const dtStart = `${formatarDataIcs(primeiraData)}T${formatarHoraIcs(h.inicio)}`;
      const dtEnd = `${formatarDataIcs(primeiraData)}T${formatarHoraIcs(h.fim)}`;
      const uid = `${limparUid(d.codigo)}-${limparUid(turma.numero)}-${h.dia}-${h.inicio.replace(':', '')}@ecomp-tools-uefs`;

      linhas.push(
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=${TIMEZONE}:${dtStart}`,
        `DTEND;TZID=${TIMEZONE}:${dtEnd}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${infoDia.byDay};UNTIL=${untilUtc}`,
        `SUMMARY:${escaparIcs(`${d.codigo} (${turma.numero}) — ${d.nome}`)}`,
        `DESCRIPTION:${escaparIcs(descricao)}`
      );

      if (h.local && h.local !== 'A definir') {
        linhas.push(`LOCATION:${escaparIcs(h.local)}`);
      }

      linhas.push('END:VEVENT');
      totalEventos++;
    }
  }

  linhas.push('END:VCALENDAR');

  return {
    conteudo: linhas.map(dobrarLinhaIcs).join('\r\n') + '\r\n',
    totalEventos,
    ignoradasSemHorario,
  };
}

/** Gera e dispara o download do arquivo .ics no navegador. */
export function baixarGradeIcs(selecionadas, meta, opcoes) {
  const resultado = gerarConteudoIcs(selecionadas, meta, opcoes);
  if (resultado.totalEventos === 0) {
    throw new Error('Nenhuma aula com horário definido foi encontrada no período informado.');
  }

  const slugPeriodo = String(meta?.periodo || 'semestre').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  const nomeArquivo = `grade-uefs-${slugPeriodo}.ics`;

  const blob = new Blob([resultado.conteudo], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { ...resultado, nomeArquivo };
}

function parseDataLocal(texto) {
  const match = String(texto ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const ano = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (dt.getUTCFullYear() !== ano || dt.getUTCMonth() + 1 !== mes || dt.getUTCDate() !== dia) return null;
  return { ano, mes, dia };
}

function proximaDataDoDia({ ano, mes, dia }, targetJsDay) {
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  const delta = (targetJsDay - dt.getUTCDay() + 7) % 7;
  dt.setUTCDate(dt.getUTCDate() + delta);
  return { ano: dt.getUTCFullYear(), mes: dt.getUTCMonth() + 1, dia: dt.getUTCDate() };
}

function compararDatas(a, b) {
  return (a.ano - b.ano) * 10000 + (a.mes - b.mes) * 100 + (a.dia - b.dia);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatarDataIcs({ ano, mes, dia }) {
  return `${ano}${pad2(mes)}${pad2(dia)}`;
}

function formatarHoraIcs(hhmm) {
  const [h, m] = hhmm.split(':');
  return `${pad2(h)}${pad2(m)}00`;
}

function formatarUtc(dt) {
  return (
    `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}` +
    `T${pad2(dt.getUTCHours())}${pad2(dt.getUTCMinutes())}${pad2(dt.getUTCSeconds())}Z`
  );
}

function limparUid(texto) {
  return String(texto ?? '').replace(/[^a-zA-Z0-9_-]/g, '');
}

function escaparIcs(texto) {
  return String(texto ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function dobrarLinhaIcs(linha) {
  if (linha.length <= 74) return linha;
  const partes = [];
  let resto = linha;
  while (resto.length > 74) {
    partes.push(resto.slice(0, 74));
    resto = ` ${resto.slice(74)}`;
  }
  partes.push(resto);
  return partes.join('\r\n');
}
