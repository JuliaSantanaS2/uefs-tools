import { esc, pluralizar } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { NOME_TIPO } from '../data/normalizer.js';
import { DIAS, NOME_TURNO } from '../domain/time.js';
import { resumoConflitosDisciplina } from '../domain/conflicts.js';
import {
  htmlCargaHorariaDisciplina,
  htmlCargaHorariaTurma,
  htmlHorarios,
  htmlProfessores,
  htmlTurnos,
} from './partials.js';

const CURTO_DIA = Object.fromEntries(DIAS.map((d) => [d.sigla, d.curto]));

/**
 * Lista de disciplinas agrupadas, com as turmas de cada uma.
 * itens: [{ disciplina, turmas, gradInfo }] (já filtrados)
 */
export function renderListaDisciplinas(container, itens, { store, expandidas }) {
  if (!itens.length) {
    container.innerHTML = `
      <div class="estado-vazio">
        ${icone('busca')}
        <strong>Nenhuma disciplina encontrada</strong>
        <span>Ajuste a busca, os filtros ou a sincronização com a Graduação.</span>
      </div>`;
    return;
  }

  const selecionadas = store.obterSelecionadas();
  container.innerHTML = itens
    .map((item) => cardDisciplina(item, { store, selecionadas, aberta: expandidas.has(item.disciplina.codigo) }))
    .join('');
}

function formatarListaConflitosCurta(disciplinas) {
  if (disciplinas.length === 1) {
    const [d] = disciplinas;
    return `<strong>${esc(d.codigo)}</strong> (${esc(d.nome)})`;
  }
  if (disciplinas.length === 2) {
    return `<strong>${esc(disciplinas[0].codigo)}</strong> e <strong>${esc(disciplinas[1].codigo)}</strong>`;
  }
  const extras = disciplinas.length - 2;
  return `<strong>${esc(disciplinas[0].codigo)}</strong>, <strong>${esc(disciplinas[1].codigo)}</strong> +${extras}`;
}

function formatarListaConflitosTexto(disciplinas) {
  return disciplinas.map((d) => `${d.codigo} (${d.nome})`).join(', ');
}

function cardDisciplina({ disciplina, turmas, gradInfo }, { store, selecionadas, aberta }) {
  const escolhida = store.turmaSelecionadaDe(disciplina.codigo);
  const ocultas = disciplina.turmas.length - turmas.length;
  const turnos = disciplina.turnos.map((t) => NOME_TURNO[t]).join(' · ') || 'Horário a definir';
  const faltaPrereq = Boolean(gradInfo?.faltaPrerequisito);
  const badgeGrad = gradInfo?.faltaPrerequisito
    ? `<span class="badge badge--danger" title="${esc(gradInfo.motivoPrerequisito)}">${icone('cadeado')} Falta pré-requisito</span>`
    : gradInfo?.ocultaPorPadrao
      ? `<span class="badge badge--grad-info">${esc(gradInfo.motivoOcultacao)}</span>`
      : '';

  const resumoConflito = resumoConflitosDisciplina(turmas, selecionadas);
  const mostrarAlertaCard = !escolhida && resumoConflito.status !== 'nenhum';
  const conflitoTotal = mostrarAlertaCard && resumoConflito.status === 'total';
  const classeCatBadge = disciplina.externa ? 'badge--gold' : 'badge--violet';
  const origemMeta =
    disciplina.externa && disciplina.cursoOrigem
      ? `${disciplina.cursoOrigem} · `
      : '';

  let badgeConflito = '';
  let avisoConflitoCard = '';
  if (mostrarAlertaCard) {
    const nomesTexto = formatarListaConflitosTexto(resumoConflito.conflitaCom);
    const nomesHtml = formatarListaConflitosCurta(resumoConflito.conflitaCom);

    if (conflitoTotal) {
      badgeConflito = `<span class="badge badge--warning" title="Conflita com ${esc(nomesTexto)}">${icone('alerta')} Conflito</span>`;
      avisoConflitoCard = `<span class="disc__conflito-aviso">${icone('alerta')}<span>Conflita com ${nomesHtml}</span></span>`;
    } else {
      badgeConflito = `<span class="badge badge--warning" title="${pluralizar(resumoConflito.turmasComChoque, 'turma conflita', 'turmas conflitam')} com ${esc(nomesTexto)} · ${pluralizar(resumoConflito.turmasLivres, 'turma livre', 'turmas livres')}">${icone('alerta')} Choque parcial</span>`;
      avisoConflitoCard = `<span class="disc__conflito-aviso">${icone('alerta')}<span>${pluralizar(resumoConflito.turmasComChoque, 'turma choca', 'turmas chocam')} com ${nomesHtml} (${pluralizar(resumoConflito.turmasLivres, 'livre', 'livres')})</span></span>`;
    }
  }

  return `
    <article class="disc ${escolhida ? 'is-selecionada' : ''} ${aberta ? 'is-aberta' : ''} ${faltaPrereq ? 'disc--falta-prereq' : ''} ${conflitoTotal ? 'disc--conflito' : ''}"
             style="--h:${disciplina.matiz}" data-codigo="${esc(disciplina.codigo)}" id="disc-${esc(disciplina.codigo)}">
      <button type="button" class="disc__cabecalho" data-acao="expandir" data-codigo="${esc(disciplina.codigo)}"
              aria-expanded="${aberta}" aria-controls="turmas-${esc(disciplina.codigo)}">
        <span class="disc__cor" aria-hidden="true"></span>
        <span class="disc__info">
          <span class="disc__linha">
            <span class="disc__codigo">${esc(disciplina.codigo)}</span>
            <span class="badge ${classeCatBadge}">${esc(disciplina.categoria)}</span>
            ${htmlCargaHorariaDisciplina(disciplina)}
            ${escolhida ? `<span class="badge badge--success">${icone('check')} ${esc(escolhida.numero)}</span>` : ''}
            ${badgeConflito}
            ${badgeGrad}
          </span>
          <span class="disc__nome">${esc(disciplina.nome)}</span>
          <span class="disc__meta">${esc(origemMeta)}${esc(NOME_TIPO[disciplina.tipo])} · ${pluralizar(disciplina.turmas.length, 'turma')} · ${esc(turnos)}</span>
          ${avisoConflitoCard}
          ${faltaPrereq && gradInfo.motivoPrerequisito ? `<span class="disc__prereq-aviso">${esc(gradInfo.motivoPrerequisito)}</span>` : ''}
        </span>
        ${icone('chevron', 'disc__chevron')}
      </button>
      ${
        aberta
          ? `<div class="disc__turmas" id="turmas-${esc(disciplina.codigo)}">
              ${turmas.map((t) => cardTurma(t, escolhida, resumoConflito.porTurma.get(t.id) ?? [])).join('')}
              ${ocultas > 0 ? `<p class="disc__ocultas">${pluralizar(ocultas, 'turma oculta', 'turmas ocultas')} pelo filtro de turno</p>` : ''}
            </div>`
          : ''
      }
    </article>`;
}

function cardTurma(turma, escolhida, detalhesChoques) {
  const ehEscolhida = escolhida?.id === turma.id;
  const choques = ehEscolhida ? [] : detalhesChoques;
  const temChoque = choques.length > 0;

  let botao;
  if (ehEscolhida) {
    botao = `<button type="button" class="btn btn--sm btn--danger" data-acao="remover" data-codigo="${esc(turma.disciplina.codigo)}">${icone('x')} Remover</button>`;
  } else if (escolhida) {
    botao = `<button type="button" class="btn btn--sm ${temChoque ? 'btn--warning' : ''}" data-acao="adicionar" data-turma="${esc(turma.id)}" title="${temChoque ? 'Esta turma conflita com sua grade atual' : `Substitui a ${esc(escolhida.numero)} na sua grade`}">${icone(temChoque ? 'alerta' : 'trocar')} Trocar</button>`;
  } else if (temChoque) {
    botao = `<button type="button" class="btn btn--sm btn--warning" data-acao="adicionar" data-turma="${esc(turma.id)}" title="Esta turma conflita com sua grade atual">${icone('alerta')} Adicionar</button>`;
  } else {
    botao = `<button type="button" class="btn btn--sm btn--primary" data-acao="adicionar" data-turma="${esc(turma.id)}">${icone('mais')} Adicionar</button>`;
  }

  const aviso = temChoque
    ? `<p class="turma__aviso">${icone('alerta')}<span>Choca com ${choques
        .map((c) => {
          const horarios = c.encontros
            .map((e) => `${CURTO_DIA[e.dia] ?? e.dia} ${e.inicio}–${e.fim}`)
            .join(', ');
          return `<strong>${esc(c.disciplina.codigo)}</strong> ${esc(c.disciplina.nome)} <span class="turma__aviso-hora">(${esc(horarios)})</span>`;
        })
        .join('; ')}</span></p>`
    : '';

  return `
    <div class="turma ${ehEscolhida ? 'is-selecionada' : ''} ${temChoque ? 'tem-conflito' : ''}">
      <div class="turma__topo">
        <span class="turma__numero">${esc(turma.numero)}</span>
        <span class="turma__turnos">${htmlTurnos(turma.turnos)}${htmlCargaHorariaTurma(turma)}</span>
        ${botao}
      </div>
      ${htmlHorarios(turma)}
      ${htmlProfessores(turma)}
      ${
        turma.disciplina.externa
          ? `<div class="turma__acoes-ext">
              <button type="button" class="btn btn--sm btn--ghost" data-acao="editar-externa" data-codigo="${esc(turma.disciplina.codigo)}">Editar dados</button>
              <button type="button" class="btn btn--sm btn--ghost btn--danger" data-acao="excluir-externa" data-codigo="${esc(turma.disciplina.codigo)}">${icone('lixeira')} Excluir</button>
            </div>`
          : ''
      }
      ${aviso}
    </div>`;
}
