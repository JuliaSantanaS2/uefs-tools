import { CURSO_PADRAO_ID, cursoTemRecurso } from './cursos.js';

/**
 * Registro central das aplicações do UEFS Tools.
 * Para adicionar uma nova aplicação: crie a pasta em js/features/<app>,
 * inclua um item aqui e registre a rota em js/main.js.
 */
export const APLICACOES = [
  {
    id: 'grade-semestral',
    recurso: 'grade',
    sempreDisponivel: true,
    titulo: 'Organizador de Grade Semestral',
    descricao:
      'Monte sua grade de Engenharia da Computação (UEFS 2026.2 e 2027.1), visualize a semana, detecte choques de horário, encontre turmas para horários vagos e exporte em PDF ou Google Agenda.',
    descricaoGenerica: (curso) =>
      `Monte sua grade de ${curso.nome}, importe ou cadastre o horário do semestre, detecte choques, encontre turmas vagas e exporte em PDF ou Google Agenda.`,
    rota: '/grade',
    status: 'ativo',
    capa: 'assets/capa-grade-semestral.svg',
    capaEscura: 'assets/capa-grade-semestral-escuro.svg',
    capaGenerica: 'assets/capa-grade-semestral-generica.svg',
    capaGenericaEscura: 'assets/capa-grade-semestral-generica-escuro.svg',
    tags: ['Grade', '2026.2 · 2027.1'],
    tagsDisponivelGenerica: ['Grade', 'Colaborativo'],
    tagsGenericas: ['Grade', 'Colaborativo'],
    destaque: 'var(--brand)',
  },
  {
    id: 'graduacao',
    recurso: 'graduacao',
    titulo: 'Organizador da Graduação',
    descricao:
      'Visualize a árvore de dependências da Engenharia da Computação (Resolução 073/2023), planeje seus semestres arrastando disciplinas com validação de pré-requisitos e exporte em PDF.',
    descricaoGenerica: (curso) =>
      cursoTemRecurso(curso, 'graduacao')
        ? `Planeje seus semestres no currículo de ${curso.nome} arrastando disciplinas com validação de pré-requisitos e exporte em PDF.`
        : `Planeje os semestres da graduação de ${curso.nome} com validação de pré-requisitos e exporte em PDF.`,
    rota: '/graduacao',
    status: 'ativo',
    capa: 'assets/capa-graduacao.svg',
    capaEscura: 'assets/capa-graduacao-escuro.svg',
    capaGenerica: 'assets/capa-graduacao-generica.svg',
    capaGenericaEscura: 'assets/capa-graduacao-generica-escuro.svg',
    tags: ['Fluxograma'],
    tagsDisponivelGenerica: ['Fluxograma'],
    tagsGenericas: ['Semestres', 'Em breve'],
    destaque: 'var(--brand)',
  },
  {
    id: 'materiais',
    recurso: 'materiais',
    titulo: 'Banco de Materiais',
    descricao:
      'Explore provas antigas, listas de exercícios, problemas de MI, gabaritos e livros com busca, filtros e visualização direta. Os arquivos vêm do Google Drive, por isso o primeiro carregamento pode levar alguns segundos — e, se puder, contribua com o acervo também.',
    descricaoGenerica: (curso) =>
      `Acervo de provas antigas, listas de exercícios, gabaritos e livros de ${curso.nome} com busca, filtros e visualização direta.`,
    rota: '/materiais',
    status: 'ativo',
    emManutencao: true,
    capa: 'assets/capa-materiais.svg',
    capaEscura: 'assets/capa-materiais-escuro.svg',
    tags: ['Provas', 'Listas', 'Livros'],
    tagsDisponivelGenerica: ['Materiais', 'Colaborativo'],
    tagsGenericas: ['Materiais', 'Em breve'],
    destaque: 'var(--brand)',
  },
  {
    id: 'avaliacao',
    recurso: 'avaliacao',
    somenteCursos: [CURSO_PADRAO_ID],
    titulo: 'Avaliação de Disciplinas',
    descricao:
      'Preencha os formulários de 2026.2 (Disciplinas Teóricas e PBL/MI) em uma planilha com tags selecionáveis, sincronize suas matérias e professores da grade e envie tudo de uma só vez.',
    rota: '/avaliacao',
    status: 'ativo',
    capa: 'assets/capa-avaliacao.svg',
    capaEscura: 'assets/capa-avaliacao-escuro.svg',
    tags: ['2026.2', 'Teóricas & MI'],
    destaque: 'var(--brand)',
  },
];

/**
 * Retorna as aplicações visíveis para o curso selecionado.
 * Os 3 cards comuns aparecem para todos os cursos; a 4ª aplicação
 * (Avaliação de Disciplinas) aparece apenas para Engenharia da Computação.
 */
export function obterAplicacoesDoCurso(curso) {
  return APLICACOES.filter((app) => {
    if (Array.isArray(app.somenteCursos) && !app.somenteCursos.includes(curso.id)) {
      return false;
    }
    return true;
  }).map((app) => {
    const ehCursoPadrao = curso.id === CURSO_PADRAO_ID;
    const temDadosOficiais = cursoTemRecurso(curso, app.recurso);
    const disponivel = temDadosOficiais || Boolean(app.sempreDisponivel);

    let tags = app.tags;
    if (!ehCursoPadrao) {
      if (disponivel) {
        tags = app.tagsDisponivelGenerica ?? app.tags;
      } else {
        tags = app.tagsGenericas ?? app.tags;
      }
    }

    return {
      ...app,
      capa: !ehCursoPadrao && app.capaGenerica ? app.capaGenerica : app.capa,
      capaEscura:
        !ehCursoPadrao && app.capaGenericaEscura ? app.capaGenericaEscura : app.capaEscura,
      disponivel,
      emAtualizacao: !disponivel,
      emManutencao: Boolean(app.emManutencao),
      descricao:
        ehCursoPadrao || !app.descricaoGenerica
          ? app.descricao
          : app.descricaoGenerica(curso),
      tags,
    };
  });
}
