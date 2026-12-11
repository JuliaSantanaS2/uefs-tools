import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { NOME_DIA, NOME_TURNO, formatarDuracao } from '../domain/time.js';

/** Fragmentos HTML reutilizados por lista, painel, modal e exportação. */

export function htmlHorarios(turma, { compacto = false } = {}) {
  if (turma.semHorario) {
    return `<p class="info-linha info-linha--aviso">${icone('relogio')} Horário a definir</p>`;
  }
  return `<ul class="horarios ${compacto ? 'horarios--compacto' : ''}">
    ${turma.horarios
      .map(
        (h) => `<li>
          <span class="horarios__dia">${esc(compacto ? h.dia : NOME_DIA[h.dia])}</span>
          <span class="horarios__hora">${esc(h.inicio)}–${esc(h.fim)}</span>
          <span class="horarios__local ${h.local === 'A definir' ? 'is-indefinido' : ''}">${icone('local')}${esc(h.local)}</span>
        </li>`
      )
      .join('')}
  </ul>`;
}

export function htmlProfessores(turma) {
  const texto = turma.professores.length ? turma.professores.join(', ') : 'Professor(a) a definir';
  return `<p class="info-linha ${turma.professores.length ? '' : 'is-indefinido'}">${icone('usuario')}<span>${esc(texto)}</span></p>`;
}

export function htmlTurnos(turnos) {
  return turnos.map((t) => `<span class="badge badge--turno badge--${t}">${NOME_TURNO[t]}</span>`).join('');
}

export function rotuloCargaHorariaTurma(turma) {
  if (turma.cargaHoraria != null) {
    return {
      texto: `${turma.cargaHoraria}h`,
      definida: true,
      titulo: `Carga horária: ${turma.cargaHoraria}h`,
    };
  }
  if (turma.cargaSemanalMin > 0) {
    const sem = `${formatarDuracao(turma.cargaSemanalMin)}/sem`;
    return {
      texto: sem,
      definida: false,
      titulo: `Carga semanal: ${sem} (carga horária total ainda não informada no JSON)`,
    };
  }
  return {
    texto: 'CH a definir',
    definida: false,
    titulo: 'Carga horária ainda não informada no JSON',
  };
}

export function rotuloCargaHorariaDisciplina(disciplina) {
  if (disciplina.cargaHoraria != null) {
    return {
      texto: `${disciplina.cargaHoraria}h`,
      definida: true,
      titulo: `Carga horária: ${disciplina.cargaHoraria}h`,
    };
  }
  const semanais = [...new Set(disciplina.turmas.map((t) => t.cargaSemanalMin).filter((m) => m > 0))].sort(
    (a, b) => a - b
  );
  if (semanais.length === 1) {
    const sem = `${formatarDuracao(semanais[0])}/sem`;
    return {
      texto: sem,
      definida: false,
      titulo: `Carga semanal: ${sem} (carga horária total ainda não informada no JSON)`,
    };
  }
  if (semanais.length > 1) {
    const faixa = `${formatarDuracao(semanais[0])}–${formatarDuracao(semanais[semanais.length - 1])}/sem`;
    return {
      texto: faixa,
      definida: false,
      titulo: `Carga semanal varia por turma: ${faixa}`,
    };
  }
  return {
    texto: 'CH a definir',
    definida: false,
    titulo: 'Carga horária ainda não informada no JSON',
  };
}

export function htmlCargaHorariaTurma(turma) {
  const { texto, definida, titulo } = rotuloCargaHorariaTurma(turma);
  return `<span class="badge badge--ch ${definida ? 'badge--ch-definida' : ''}" title="${esc(titulo)}">${icone('relogio')} ${esc(texto)}</span>`;
}

export function htmlCargaHorariaDisciplina(disciplina) {
  const { texto, definida, titulo } = rotuloCargaHorariaDisciplina(disciplina);
  return `<span class="badge badge--ch ${definida ? 'badge--ch-definida' : ''}" title="${esc(titulo)}">${icone('relogio')} ${esc(texto)}</span>`;
}
