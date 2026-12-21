import { horaValida, ORDEM_DIA, paraMinutos } from './time.js';
import { normalizarCargaHoraria } from '../data/normalizer.js';

const DIAS_VALIDOS = Object.keys(ORDEM_DIA);
const REGEX_PERIODO = /^(\d{4})\.([123])([A-Z]?)$/i;

/**
 * Converte um identificador de período UEFS (ex.: "2027.1", "2026.2E")
 * em uma tupla comparável para ordenar sempre do mais atual para o mais antigo.
 */
export function parsePeriodo(periodo) {
  const texto = String(periodo ?? '').trim().toUpperCase();
  const m = texto.match(REGEX_PERIODO);
  if (!m) return null;
  const ano = Number(m[1]);
  const sem = Number(m[2]);
  const sufixo = m[3] || '';
  return {
    normalizado: `${ano}.${sem}${sufixo}`,
    ano,
    sem,
    sufixo,
    // Semestre regular fica ligeiramente acima da etapa especial? Ou especial após regular:
    // Ex.: 2026.2E ocorre depois do 2026.2 regular, então peso 1 > 0.
    extraPeso: sufixo ? 1 : 0,
  };
}

export function validarPeriodo(periodo) {
  const p = parsePeriodo(periodo);
  if (!p) return null;
  if (p.ano < 2000 || p.ano > 2100) return null;
  return p.normalizado;
}

export function compararPeriodosDesc(a, b) {
  const pa = parsePeriodo(a);
  const pb = parsePeriodo(b);
  if (pa && pb) {
    if (pa.ano !== pb.ano) return pb.ano - pa.ano;
    if (pa.sem !== pb.sem) return pb.sem - pa.sem;
    if (pa.extraPeso !== pb.extraPeso) return pb.extraPeso - pa.extraPeso;
    return pb.sufixo.localeCompare(pa.sufixo, 'pt-BR');
  }
  if (pa) return -1;
  if (pb) return 1;
  return String(b ?? '').localeCompare(String(a ?? ''), 'pt-BR');
}

export function sugerirPeriodoAtual(agora = new Date()) {
  const ano = agora.getFullYear();
  const mes = agora.getMonth() + 1;
  // A partir de novembro costuma sair a oferta do .1 do ano seguinte; junho–outubro: .2
  if (mes >= 11) return `${ano + 1}.1`;
  if (mes >= 6) return `${ano}.2`;
  return `${ano}.1`;
}

/**
 * Gera um JSON de exemplo mínimo no formato aceito pelo Organizador de Grade.
 */
export function gerarJsonModelo({ cursoNome = 'Nome do Curso', periodoSugerido = '2027.1' } = {}) {
  return {
    curso: cursoNome,
    instituicao: 'UEFS',
    periodo: periodoSugerido,
    disciplinas: [
      {
        codigo: 'EXA001',
        nome: 'Exemplo de Disciplina',
        tipo: 'nao_classificada',
        semestre_obrigatorio: 1,
        carga_horaria: 60,
        turmas: [
          {
            numero: 'T01',
            professores: ['Nome do Professor'],
            horarios: [
              {
                dia: 'SEG',
                inicio: '07:30',
                fim: '09:30',
                local: 'Sala ou módulo',
              },
              {
                dia: 'QUA',
                inicio: '07:30',
                fim: '09:30',
                local: 'Sala ou módulo',
              },
            ],
          },
        ],
      },
    ],
  };
}

/**
 * Gera um prompt pronto para colar no ChatGPT, Gemini ou Claude junto com
 * a imagem, print, PDF ou planilha do horário do semestre.
 */
export function gerarPromptIa({ cursoNome = 'meu curso', periodoSugerido = '2027.1' } = {}) {
  const modelo = JSON.stringify(gerarJsonModelo({ cursoNome, periodoSugerido }), null, 2);
  return [
    `Converta o arquivo/imagem de horários em anexo (curso: ${cursoNome}, UEFS, semestre: ${periodoSugerido}) para um JSON válido.`,
    '',
    'REGRAS OBRIGATÓRIAS:',
    '- Responda APENAS com o JSON puro (sem explicações antes ou depois).',
    '- Inclua TODAS as disciplinas e TODAS as turmas visíveis no arquivo.',
    '- Use exatamente estes nomes de dias: "SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM".',
    '- Use horários no formato 24h "HH:MM" (ex.: "07:30", "13:30", "18:30").',
    '- Se a mesma turma tiver aula em dois dias (ex.: Seg e Qua), crie um objeto em "horarios" para cada dia.',
    '- Se professor, sala/local, carga horária ou semestre não aparecerem no arquivo, use null (ou [] em "professores").',
    '- Em "tipo", use "disciplina_obrigatoria" se estiver claro que é obrigatória, "optativa_complementar" / "optativa_profissionalizante" se for optativa, ou "nao_classificada" se não informar.',
    '- Não invente disciplinas nem horários que não estejam legíveis no arquivo. Se alguma linha estiver ilegível, omita ou deixe "horarios": [].',
    '- Se o arquivo não tiver código de disciplina, crie um código curto único em maiúsculas (ex.: "DISC01").',
    '',
    'FORMATO ESPERADO (EXEMPLO):',
    modelo,
  ].join('\n');
}

/**
 * Extrai um objeto JSON mesmo quando a pessoa cola a resposta inteira da IA
 * com blocos ```json ... ``` ou algum texto antes/depois.
 */
export function extrairJsonDeTexto(texto) {
  const bruto = String(texto ?? '').trim();
  if (!bruto) {
    return { ok: false, erro: 'Cole o JSON ou selecione um arquivo .json primeiro.' };
  }

  const candidatos = [bruto];

  // Tenta extrair conteúdo dentro de fence markdown
  const fence = bruto.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) candidatos.unshift(fence[1].trim());

  // Tenta recortar do primeiro { até o último }
  const first = bruto.indexOf('{');
  const last = bruto.lastIndexOf('}');
  if (first >= 0 && last > first) {
    candidatos.push(bruto.slice(first, last + 1));
  }

  for (const cand of candidatos) {
    try {
      const parsed = JSON.parse(cand);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ok: true, json: parsed };
      }
    } catch {
      // tenta o próximo candidato
    }
  }

  return {
    ok: false,
    erro: 'Não foi possível ler um JSON válido. Verifique se o texto copiado está completo (começando em { e terminando em }).',
  };
}

function normalizarDiaEntrada(diaRaw) {
  const s = String(diaRaw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

  if (DIAS_VALIDOS.includes(s)) return s;
  if (s.startsWith('SEG') || s === '2' || s === '2A') return 'SEG';
  if (s.startsWith('TER') || s === '3' || s === '3A') return 'TER';
  if (s.startsWith('QUA') || s === '4' || s === '4A') return 'QUA';
  if (s.startsWith('QUI') || s === '5' || s === '5A') return 'QUI';
  if (s.startsWith('SEX') || s === '6' || s === '6A') return 'SEX';
  if (s.startsWith('SAB') || s === '7') return 'SAB';
  if (s.startsWith('DOM') || s === '1') return 'DOM';
  return null;
}

function normalizarHoraEntrada(valor) {
  const texto = String(valor ?? '').trim();
  const match = texto.match(/^(\d{1,2})[:hH](\d{2})$/);
  if (!match) return null;
  const normal = `${match[1].padStart(2, '0')}:${match[2]}`;
  return horaValida(normal) ? normal : null;
}

const TIPOS_VALIDOS = new Set([
  'modulo_obrigatorio',
  'modulo_integrador',
  'disciplina_obrigatoria',
  'optativa_profissionalizante',
  'optativa_humanistica',
  'optativa_complementar',
  'tcc',
  'extensao',
  'outro_curso',
  'nao_classificada',
]);

/**
 * Valida e sanitiza um payload de horário no formato canônico do site.
 * Reaproveitado tanto no front-end (antes de salvar/publicar) quanto em testes.
 */
export function validarESanitizarHorario(
  bruto,
  { cursoNomeFallback = '', periodoFallback = '' } = {}
) {
  const erros = [];
  const avisos = [];

  if (!bruto || typeof bruto !== 'object') {
    return {
      ok: false,
      erros: ['Os dados do horário devem ser um objeto JSON válido.'],
      avisos: [],
      payload: null,
      resumo: null,
    };
  }

  const periodoRaw = bruto.periodo || periodoFallback;
  const periodo = validarPeriodo(periodoRaw);
  if (!periodo) {
    erros.push(
      `Período inválido ("${String(periodoRaw ?? '').trim()}"). Use o padrão UEFS, ex.: 2027.1 ou 2026.2E.`
    );
  }

  const listaBruta = Array.isArray(bruto.disciplinas) ? bruto.disciplinas : null;
  if (!listaBruta) {
    erros.push('O JSON precisa conter uma lista chamada "disciplinas".');
    return { ok: false, erros, avisos, payload: null, resumo: null };
  }

  const disciplinas = [];
  const codigosVistos = new Set();
  let totalTurmas = 0;
  let totalHorarios = 0;
  let turmasSemHorario = 0;

  listaBruta.forEach((d, idx) => {
    const label = d?.codigo || d?.nome || `#${idx + 1}`;
    if (!d || typeof d !== 'object') {
      avisos.push(`Disciplina ${label} ignorada (formato inválido).`);
      return;
    }

    const codigo = String(d.codigo ?? '').trim().toUpperCase();
    const nome = String(d.nome ?? '').trim();
    if (!codigo || !nome) {
      avisos.push(`Disciplina ${label} ignorada (código e nome são obrigatórios).`);
      return;
    }

    if (codigosVistos.has(codigo)) {
      avisos.push(`Código duplicado "${codigo}" ignorado (mantida a primeira ocorrência).`);
      return;
    }
    codigosVistos.add(codigo);

    const turmasBrutas = Array.isArray(d.turmas) ? d.turmas : [];
    const turmas = [];

    turmasBrutas.forEach((t, tIdx) => {
      if (!t || typeof t !== 'object') return;
      const numero = String(t.numero ?? '').trim() || `T${String(tIdx + 1).padStart(2, '0')}`;
      const professores = Array.isArray(t.professores)
        ? t.professores
            .map((p) => (typeof p === 'string' ? p.trim() : ''))
            .filter(Boolean)
            .slice(0, 6)
        : typeof t.professor === 'string' && t.professor.trim()
          ? [t.professor.trim()]
          : [];

      const horarios = [];
      const hBrutos = Array.isArray(t.horarios) ? t.horarios : [];
      hBrutos.forEach((h) => {
        if (!h || typeof h !== 'object') return;
        const dia = normalizarDiaEntrada(h.dia);
        const inicio = normalizarHoraEntrada(h.inicio);
        const fim = normalizarHoraEntrada(h.fim);
        if (!dia || !inicio || !fim || paraMinutos(fim) <= paraMinutos(inicio)) {
          avisos.push(`Horário inválido em ${codigo} (${numero}) foi ignorado.`);
          return;
        }
        const local = typeof h.local === 'string' && h.local.trim() ? h.local.trim() : null;
        horarios.push({ dia, inicio, fim, local });
        totalHorarios++;
      });

      if (horarios.length === 0) turmasSemHorario++;
      turmas.push({ numero, professores, horarios });
      totalTurmas++;
    });

    if (turmas.length === 0) {
      avisos.push(`Disciplina ${codigo} (${nome}) ignorada (nenhuma turma informada).`);
      return;
    }

    const tipo = TIPOS_VALIDOS.has(d.tipo) ? d.tipo : 'nao_classificada';
    const semRaw = d.semestre_obrigatorio ?? d.semestre ?? null;
    const semNum = Number.isInteger(semRaw)
      ? semRaw
      : typeof semRaw === 'string' && /^\d+$/.test(semRaw.trim())
        ? Number(semRaw.trim())
        : null;
    const semestreObrigatorio = semNum && semNum >= 1 && semNum <= 14 ? semNum : null;
    const cargaHoraria = normalizarCargaHoraria(d.carga_horaria ?? d.cargaHoraria);

    const categoriaExibicao =
      typeof d.categoria_exibicao === 'string' && d.categoria_exibicao.trim()
        ? d.categoria_exibicao.trim()
        : semestreObrigatorio
          ? `Obrigatória do ${semestreObrigatorio}º semestre`
          : undefined;

    const item = {
      codigo,
      nome,
      tipo,
      semestre_obrigatorio: semestreObrigatorio,
      carga_horaria: cargaHoraria,
      turmas,
    };
    if (categoriaExibicao) item.categoria_exibicao = categoriaExibicao;
    disciplinas.push(item);
  });

  if (disciplinas.length === 0) {
    erros.push('Nenhuma disciplina válida encontrada. Inclua ao menos uma disciplina com turma.');
  }

  if (turmasSemHorario > 0) {
    avisos.push(
      `${turmasSemHorario} turma(s) estão sem horário definido (elas continuam na lista, mas não aparecem na grade semanal).`
    );
  }

  if (erros.length > 0) {
    return { ok: false, erros, avisos, payload: null, resumo: null };
  }

  const payload = {
    curso: String(bruto.curso || cursoNomeFallback || 'Curso').trim(),
    instituicao: String(bruto.instituicao || 'UEFS').trim() || 'UEFS',
    periodo,
    data_inicio: typeof bruto.data_inicio === 'string' ? bruto.data_inicio : null,
    data_fim: typeof bruto.data_fim === 'string' ? bruto.data_fim : null,
    disciplinas,
  };

  return {
    ok: true,
    erros: [],
    avisos,
    payload,
    resumo: {
      periodo,
      totalDisciplinas: disciplinas.length,
      totalTurmas,
      totalHorarios,
      turmasSemHorario,
    },
  };
}
