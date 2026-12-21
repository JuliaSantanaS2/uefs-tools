import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'public', 'data');

const errors = [];
const checkedFiles = [];

function addError(relPath, message) {
  errors.push(`[${relPath}] ${message}`);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function collectJsonFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectJsonFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function checkDuplicates(relPath, items, getKey, label) {
  const seen = new Map();
  items.forEach((item, index) => {
    const key = getKey(item);
    if (!isNonEmptyString(key)) return;
    if (seen.has(key)) {
      addError(
        relPath,
        `${label} duplicado "${key}" (índices ${seen.get(key)} e ${index}).`
      );
    } else {
      seen.set(key, index);
    }
  });
}

function validateHorarios(relPath, data) {
  for (const field of ['curso', 'periodo', 'disciplinas']) {
    if (data[field] === undefined || data[field] === null) {
      addError(relPath, `Campo obrigatório ausente: "${field}".`);
    }
  }
  if (!Array.isArray(data.disciplinas)) {
    addError(relPath, 'O campo "disciplinas" deve ser um array.');
    return;
  }

  checkDuplicates(relPath, data.disciplinas, (d) => d?.codigo, 'Código de disciplina');

  data.disciplinas.forEach((disc, i) => {
    const prefix = `disciplinas[${i}] (${disc?.codigo || 'sem código'})`;
    if (!isNonEmptyString(disc?.codigo)) {
      addError(relPath, `${prefix}: campo obrigatório "codigo" inválido ou ausente.`);
    }
    if (!isNonEmptyString(disc?.nome)) {
      addError(relPath, `${prefix}: campo obrigatório "nome" inválido ou ausente.`);
    }
    if (!Array.isArray(disc?.turmas)) {
      addError(relPath, `${prefix}: campo obrigatório "turmas" deve ser um array.`);
      return;
    }

    disc.turmas.forEach((turma, j) => {
      if (!isNonEmptyString(turma?.numero)) {
        addError(relPath, `${prefix}.turmas[${j}]: campo obrigatório "numero" inválido ou ausente.`);
      }
      if (!Array.isArray(turma?.horarios)) {
        addError(relPath, `${prefix}.turmas[${j}]: campo obrigatório "horarios" deve ser um array.`);
      }
    });
  });
}

function validateCurriculo(relPath, data) {
  for (const field of ['curso', 'componentes']) {
    if (data[field] === undefined || data[field] === null) {
      addError(relPath, `Campo obrigatório ausente: "${field}".`);
    }
  }
  if (data.curso !== undefined && !isNonEmptyString(data.curso)) {
    addError(relPath, 'O campo "curso" deve ser uma string não vazia.');
  }
  if (data.resolucao !== undefined && data.resolucao !== null) {
    if (!isNonEmptyString(data.resolucao)) {
      addError(relPath, 'O campo "resolucao" deve ser uma string não vazia ou null.');
    } else if (
      /(RECONHECIMENTO|RENOVA[ÇC][ÃA]O|DECRETO\s+(ESTADUAL|FEDERAL|PRESIDENCIAL)|PORTARIA\s+MINISTERIAL|RECREDENCIAD[AO]|D\.O\.[EU]\.)/i.test(
        data.resolucao
      )
    ) {
      addError(
        relPath,
        'O campo "resolucao" não deve conter termos de reconhecimento/recredenciamento (mova para "reconhecimento" ou use null).'
      );
    }
  }
  if (data.total_semestres_padrao !== undefined) {
    if (
      !Number.isInteger(data.total_semestres_padrao) ||
      data.total_semestres_padrao <= 0
    ) {
      addError(
        relPath,
        'O campo "total_semestres_padrao" deve ser um inteiro positivo.'
      );
    }
  }
  if (data.tem_arvore !== undefined && typeof data.tem_arvore !== 'boolean') {
    addError(relPath, 'O campo "tem_arvore" deve ser booleano quando informado.');
  }
  if (!Array.isArray(data.componentes)) {
    addError(relPath, 'O campo "componentes" deve ser um array.');
    return;
  }
  if (data.componentes.length === 0) {
    addError(relPath, 'O campo "componentes" não pode ser vazio.');
    return;
  }

  const temArvore =
    typeof data.tem_arvore === 'boolean'
      ? data.tem_arvore
      : data.componentes.some((c) => Boolean(c?.arvore));

  checkDuplicates(
    relPath,
    data.componentes,
    (c) => c?.id ?? c?.codigo,
    'ID de componente'
  );
  checkDuplicates(
    relPath,
    data.componentes,
    (c) => c?.codigo,
    'Código de componente'
  );

  data.componentes.forEach((comp, i) => {
    const idComp = comp?.id ?? comp?.codigo;
    const prefix = `componentes[${i}] (${idComp || 'sem id'})`;
    if (!isNonEmptyString(idComp)) {
      addError(
        relPath,
        `${prefix}: campo obrigatório "id" (ou "codigo") inválido ou ausente.`
      );
    }
    if (!isNonEmptyString(comp?.nome)) {
      addError(relPath, `${prefix}: campo obrigatório "nome" inválido ou ausente.`);
    }
    if (!isPositiveNumber(comp?.carga_horaria)) {
      addError(
        relPath,
        `${prefix}: campo obrigatório "carga_horaria" deve ser um número positivo.`
      );
    }
    if (comp?.semestre_padrao !== undefined && comp?.semestre_padrao !== null) {
      if (!Number.isInteger(comp.semestre_padrao) || comp.semestre_padrao <= 0) {
        addError(
          relPath,
          `${prefix}: campo "semestre_padrao" deve ser um inteiro positivo ou null.`
        );
      } else if (
        Number.isInteger(data.total_semestres_padrao) &&
        comp.semestre_padrao > data.total_semestres_padrao
      ) {
        addError(
          relPath,
          `${prefix}: "semestre_padrao" (${comp.semestre_padrao}) excede "total_semestres_padrao" (${data.total_semestres_padrao}).`
        );
      }
    }

    const prereqs = comp?.prerequisitos ?? comp?.pre_requisitos;
    if (prereqs !== undefined && !Array.isArray(prereqs)) {
      addError(relPath, `${prefix}: "prerequisitos"/"pre_requisitos" deve ser um array.`);
    }
    if (comp?.correquisitos !== undefined && !Array.isArray(comp.correquisitos)) {
      addError(relPath, `${prefix}: "correquisitos" deve ser um array.`);
    }
    if (comp?.equivalencias !== undefined && !Array.isArray(comp.equivalencias)) {
      addError(relPath, `${prefix}: "equivalencias" deve ser um array.`);
    }

    if (temArvore && comp?.arvore !== undefined && comp?.arvore !== null) {
      if (
        typeof comp.arvore !== 'object' ||
        !isNonEmptyString(comp.arvore.secao) ||
        typeof comp.arvore.x !== 'number' ||
        typeof comp.arvore.y !== 'number'
      ) {
        addError(
          relPath,
          `${prefix}: campo "arvore" inválido (esperado { secao, x, y }).`
        );
      }
    }
  });
}

function validateOptativas(relPath, data) {
  for (const field of ['curso', 'optativas']) {
    if (data[field] === undefined || data[field] === null) {
      addError(relPath, `Campo obrigatório ausente: "${field}".`);
    }
  }
  if (!Array.isArray(data.optativas)) {
    addError(relPath, 'O campo "optativas" deve ser um array.');
    return;
  }

  checkDuplicates(relPath, data.optativas, (o) => o?.codigo, 'Código de optativa');

  data.optativas.forEach((opt, i) => {
    const prefix = `optativas[${i}] (${opt?.codigo || 'sem código'})`;
    if (!isNonEmptyString(opt?.codigo)) {
      addError(relPath, `${prefix}: campo obrigatório "codigo" inválido ou ausente.`);
    }
    if (!isNonEmptyString(opt?.nome)) {
      addError(relPath, `${prefix}: campo obrigatório "nome" inválido ou ausente.`);
    }
    if (!isPositiveNumber(opt?.cargaHoraria)) {
      addError(relPath, `${prefix}: campo obrigatório "cargaHoraria" deve ser um número positivo.`);
    }
  });
}

function validateCargasHorarias(relPath, data) {
  for (const field of ['curso', 'cargas_horarias']) {
    if (data[field] === undefined || data[field] === null) {
      addError(relPath, `Campo obrigatório ausente: "${field}".`);
    }
  }
  if (typeof data.cargas_horarias !== 'object' || Array.isArray(data.cargas_horarias)) {
    addError(relPath, 'O campo "cargas_horarias" deve ser um objeto.');
    return;
  }

  for (const [codigo, ch] of Object.entries(data.cargas_horarias)) {
    if (!isNonEmptyString(codigo)) {
      addError(relPath, 'Chave de código vazia encontrada em "cargas_horarias".');
    }
    if (!isPositiveNumber(ch)) {
      addError(relPath, `cargas_horarias["${codigo}"]: deve ser um número positivo (recebido: ${JSON.stringify(ch)}).`);
    }
  }
}

function validateAvaliacaoSchema(relPath, data) {
  for (const field of ['id', 'titulo', 'urlAction', 'perguntas']) {
    if (data[field] === undefined || data[field] === null) {
      addError(relPath, `Campo obrigatório ausente: "${field}".`);
    }
  }
  if (!Array.isArray(data.perguntas)) {
    addError(relPath, 'O campo "perguntas" deve ser um array.');
    return;
  }

  checkDuplicates(relPath, data.perguntas, (p) => p?.entryId, 'entryId de pergunta');

  data.perguntas.forEach((p, i) => {
    const prefix = `perguntas[${i}] (${p?.entryId || 'sem entryId'})`;
    if (!isNonEmptyString(p?.entryId)) {
      addError(relPath, `${prefix}: campo obrigatório "entryId" inválido ou ausente.`);
    }
    if (!isNonEmptyString(p?.titulo)) {
      addError(relPath, `${prefix}: campo obrigatório "titulo" inválido ou ausente.`);
    }
    if (!isNonEmptyString(p?.tipo)) {
      addError(relPath, `${prefix}: campo obrigatório "tipo" inválido ou ausente.`);
    }
  });
}

if (!fs.existsSync(dataDir)) {
  console.error(`Diretório não encontrado: ${dataDir}`);
  process.exit(1);
}

const files = collectJsonFiles(dataDir);
if (files.length === 0) {
  console.error('Nenhum arquivo JSON encontrado em public/data/.');
  process.exit(1);
}

for (const filePath of files) {
  const relPath = path.relative(path.join(__dirname, '..'), filePath).replaceAll('\\', '/');
  checkedFiles.push(relPath);

  let data;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    data = JSON.parse(raw);
  } catch (err) {
    addError(relPath, `JSON inválido: ${err.message}`);
    continue;
  }

  if (data === null || typeof data !== 'object') {
    addError(relPath, 'O conteúdo raiz do JSON deve ser um objeto.');
    continue;
  }

  const baseName = path.basename(filePath);
  if (relPath.includes('/horarios/') || baseName.startsWith('disciplinas_')) {
    validateHorarios(relPath, data);
  } else if (baseName.startsWith('curriculo_')) {
    validateCurriculo(relPath, data);
  } else if (baseName.startsWith('optativas_')) {
    validateOptativas(relPath, data);
  } else if (baseName === 'cargas_horarias.json') {
    validateCargasHorarias(relPath, data);
  } else if (baseName.startsWith('avaliacao_') && baseName.endsWith('_schema.json')) {
    validateAvaliacaoSchema(relPath, data);
  }
}

if (errors.length > 0) {
  console.error(`Falha na validação de dados (${errors.length} erro(s) encontrado(s)):`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`Validação concluída: ${checkedFiles.length} arquivo(s) JSON válidos em public/data/.`);
